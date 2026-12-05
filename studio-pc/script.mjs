// 제작국: 10분 대본 (BEAT_MODE=script, the default). Instead of writing ~20 s at a time, the writer gets the next ~10
// minutes of the 편성표 at once (corners with room to breathe: 1–3 minutes each, numbers + 해설) and writes it in one go,
// a few minutes ahead. The text is then cut into chunks of a few lines and voiced just before each is needed, so the
// 송출국 asks for "the next beat" exactly as before. Corners that read the room (개미 여론, 30분 예측) and the 정시 시황
// are written just in time with fresh numbers and chat. One big call every ~10 minutes also keeps the writer's quota low.
import { blockAt, CORNERS } from '../public/js/sched.js';
import { facts, writers, factNums, okNum, scriptNums, plain, cardsFor, supertonic, write, ENGINE_NAME, BANNED, beat as oneBeat } from './beat.mjs';
const BASE = p => p.base || process.env.STUDIO_SERVER || 'http://localhost:8810';
import { noteSaid, saidToday } from './journal.mjs';
import { chartPick } from './chart.mjs';
import { feeds } from './feeds.mjs';
import { nextTopic } from './learn.mjs';

const SPAN = +(process.env.SCRIPT_MIN || 10) * 60;   // seconds a script covers
const LOW = 240;                                      // write the next one when less than this is left (s)
const CPS = 6.3;                                      // Korean characters a second, as voiced (Supertonic, speed 1.08)
const DEPTH = { headline: 25, market: 110, sector: 80, chips: 110, flow: 75, radar: 90, weather: 55, money: 75, coin: 60, us: 110,
  ants: 60, predict: 40, alerts: 50, preopen: 110, closing: 60, review: 180, week: 180, nextweek: 120, wrap: 30, chart: 110, society: 90, ent: 80, learn: 110 };
const LIVE = new Set(['ants', 'predict']);
const PRED_ON = process.env.SHOW_PRED === '1';
const ck = k => (k === 'predict' && !PRED_ON ? 'ants' : k);
const kstHour = ms => new Date(ms + 9 * 3600e3).getUTCHours();

let queue = [];            // chunks: { seg: { key, title, block }, next, lines, live, sec, voiced?: Promise }
let pos = null;            // { start, idx } in the block
let planT = 0, writing = null, lastF = null, lastP = {};
const est = c => c.sec || c.lines.reduce((a, l) => a + l.text.length, 0) / CPS + 0.25 * c.lines.length;
const queuedSec = () => queue.reduce((a, c) => a + est(c), 0);

// the rundown for the next SPAN seconds from time t (ms)
function rundown(t){
  const out = []; let sec = 0, hour = kstHour(t);
  while (sec < SPAN){
    const b = blockAt(t);
    if (!pos || pos.start !== b.start) pos = { start: b.start, idx: 0 };
    if (kstHour(t) !== hour && sec > 0){ hour = kstHour(t); out.push({ key: 'headline', title: '정시 시황', block: b.title, sec: 30, live: true }); sec += 30; t += 30e3; continue; }
    const key = ck(b.seq[pos.idx % b.seq.length]), C = CORNERS[key], d = DEPTH[key] || 60;
    out.push({ key, title: C.title, block: b.title, brief: C.brief, sec: d, live: LIVE.has(key), blockStart: pos.idx === 0 });
    pos.idx++; sec += d; t += d * 1000;
  }
  return out;
}

function prompt(secs, f){
  const now = new Date(Date.now() + 9 * 3600e3), hm = `${now.getUTCMonth() + 1}월 ${now.getUTCDate()}일 ${'일월화수목금토'[now.getUTCDay()]}요일 ${now.getUTCHours()}:${String(now.getUTCMinutes()).padStart(2, '0')}`;
  return `너는 주식 라이브 방송 '개미라이브 뉴스룸'의 메인 작가야. 앞으로 약 ${Math.round(SPAN / 60)}분 동안 나갈 대본을 한 번에 써. 두 AI 진행자가 주고받는 구어체 대화야.
- 물개미(0): 차분하고 다정한 앵커. 숫자를 정확하게 전하고, 그 숫자가 무슨 뜻인지 풀어 주는 해설 담당.
- 불개미(1): 밝고 장난기 있는 캐스터. 시청자 입장에서 묻고, 비유하고, 리액션하고, 가끔 농담.
지금: ${hm} KST.

[코너 순서] 각 코너의 목표 길이(글자 수)를 지켜. 코너마다 깊이 있게: 숫자 → 비교 → 해설 → 개미 시선 한마디.
${secs.map((s, i) => `${i + 1}. id=${i} '${s.title}'${s.chart ? ` [차트: ${s.chart.screen.title}, 데이터 '차트_${i}']` : ''}${s.topic ? ` [주제: ${s.topic.주제}, 데이터 '학습_${i}']` : ''} (${s.block} 블록${s.blockStart ? ', 블록 시작: 블록 이름과 시간대를 짧게 소개' : ''}) 약 ${Math.round(s.sec * CPS)}자: ${s.brief}`).join('\n')}

[해설 규칙] 분석하고 짚어 주는 게 핵심이야.
- 숫자의 의미를 풀어: 시가·고가·저가 대비 위치, 오른/내린 종목 비율(시장 폭), 업종 쏠림, 거래대금이 몇 종목에 몰렸는지, 누가 사고 팔았는지(수급), 1시간 전·오늘 첫 기록·최근 마감 기록과 비교. '해설용_지표'와 '일지'에 있는 계산값을 써.
- 일반적인 시장 원리 설명은 좋아 (예: "시장 폭이 이렇게 좁으면 지수보다 체감이 더 차갑게 느껴지죠", "VIX는 미국 시장의 불안 온도계라고 보면 돼요"). 단, 오늘 움직임의 원인을 단정하지 마 ("○○ 때문에 내렸다" 금지, 데이터에 없는 뉴스·사건 언급 금지).
- 전망·예측·종목 추천·매수매도 권유·목표가 절대 금지. "앞으로 오를 것" 같은 말 금지.
- 한국 증시 색: 오르면 빨간불, 내리면 파란불. 장 밖이면 국내 숫자는 '지난 거래일'로.
[숫자 규칙] 시장 데이터에 있는 숫자를 반올림만 해서 써: 지수·가격은 정수나 '5,060', '1억 350만 원'처럼, 퍼센트는 소수 첫째 자리까지('6.02%' → '6%', '1.89%' → '1.9%'). 새로 계산하지 마. 억 원이 1만을 넘으면 조로. 한 줄에 숫자는 두 개까지.
[말투] 한 줄 15~60자, 실제로 말하듯 자연스럽게. '데이터', '자료가 준비됐다', 'id', '지표 항목' 같은 제작 뒷말은 쓰지 마 ("데이터에 따르면" 대신 그냥 사실을 말해). 코너가 바뀔 때 자연스럽게 넘겨 줘. 앞에서 한 말 반복 금지.
오늘 이미 한 말(최근 것만): ${JSON.stringify(saidToday(16))}
시장 데이터: ${JSON.stringify(f)}
출력: JSON만. {"sections":[{"id":0,"lines":[{"who":0,"text":"..."},{"who":1,"text":"..."}]}, ...]} (위 코너 순서 그대로, 라이브 코너는 빼고)`;
}

// the lines of a section whose numbers aren't in the facts are dropped (and the section goes plain if too few are left)
function keepGood(lines, f){
  const nums = factNums(f);
  return lines.filter(l => scriptNums(l.text).every(n => okNum(n, nums)));
}
function chunk(sec, lines, f){
  const out = []; let cur = [], len = 0;
  for (const l of lines){
    cur.push(l); len += l.text.length;
    if (cur.length >= 5 || len >= 170){ out.push(cur); cur = []; len = 0; }
  }
  if (cur.length) out.push(cur);
  if (out.length > 1 && out[out.length - 1].length === 1){ const last = out.pop(); out[out.length - 1].push(...last); }
  return out.map(ls => ({ seg: { key: sec.key, title: sec.title, block: sec.block }, lines: ls, cards: cardsFor(ls, f) }));
}

async function plan(){
  const p = lastP, t0 = Date.now();
  const f = await facts(BASE(p), p); lastF = f;
  const secs = rundown(Math.max(planT, Date.now() + queuedSec() * 1000));
  planT = Date.now() + (queuedSec() + secs.reduce((a, s) => a + s.sec, 0)) * 1000;
  const fixed = secs.filter(s => !s.live);
  // the extra material only the corners in this rundown need
  for (const [i, s] of fixed.entries()) if (s.key === 'learn'){ s.topic = nextTopic(); f[`학습_${i}`] = s.topic; }
  for (const [i, s] of fixed.entries()) if (s.key === 'chart'){ s.chart = await chartPick(BASE(p)).catch(() => null); if (s.chart) f[`차트_${i}`] = s.chart.facts; }
  const fd = feeds();
  if (fd && fixed.some(s => s.key === 'society') && fd.정부_보도자료) f.정부_보도자료 = { 출처: '정책브리핑 브리핑룸 (각 부처 보도자료)', 목록: fd.정부_보도자료.slice(0, 8) };
  if (fd && fixed.some(s => s.key === 'ent')){ if (fd.많이_찾는_검색어) f.많이_찾는_검색어 = { 출처: 'Google 트렌드', 목록: fd.많이_찾는_검색어.slice(0, 10) }; if (fd.박스오피스) f.박스오피스 = { 출처: '영화진흥위원회 KOBIS', ...fd.박스오피스 }; }
  let parsed = null, model = '';
  if (fixed.length){
    for (const [m, get] of writers(90000)){
      try {
        const raw = await get(prompt(fixed, f));
        if (process.env.BEAT_DEBUG) (await import('node:fs')).writeFileSync(new URL('./.cache/last-script-raw.txt', import.meta.url), raw);
        const a = raw.indexOf('{'), z = raw.lastIndexOf('}');
        let j;
        try { j = JSON.parse(a >= 0 ? raw.slice(a, z + 1) : raw); }
        catch (e) {   // (a writer that breaks the JSON somewhere: take the sections one by one)
          j = { sections: [] };
          for (const m of raw.matchAll(/"id"\s*:\s*(\d+)\s*,\s*"lines"\s*:\s*(\[[\s\S]*?\])\s*\}/g)){ try { j.sections.push({ id: +m[1], lines: JSON.parse(m[2]) }); } catch (e2) {} }
          if (!j.sections.length) throw e;
        }
        if (Array.isArray(j.sections) && j.sections.length){ parsed = j.sections; model = m; break; }
      } catch (e) { if (process.env.BEAT_DEBUG) console.warn('[script]', m, e.message); }
    }
  }
  const items = [];
  secs.forEach(s => {
    if (s.live){ items.push({ seg: { key: s.key, title: s.title, block: s.block }, live: true, sec: s.sec, src: s }); return; }
    const i = fixed.indexOf(s), sec = parsed && parsed.find(x => +x.id === i);
    let lines = [];
    if (sec && Array.isArray(sec.lines)){
      lines = sec.lines.filter(l => l && (l.who === 0 || l.who === 1) && typeof l.text === 'string').map(l => ({ who: l.who, text: l.text.replace(/\s+/g, ' ').trim().slice(0, 90) })).filter(l => l.text && !BANNED.test(l.text));
      lines = keepGood(lines, f);
    }
    if (lines.length < (s.sec <= 40 ? 1 : 3)){
      if (['chart', 'society', 'ent', 'learn'].includes(s.key)) return;   // (no good script for these: skip the corner rather than read index numbers)
      lines = plain({ seg: { key: s.key, title: s.title, n: 1, of: 1 } }, f).lines;
    }
    const cs = chunk(s, lines, f);
    if (s.chart) for (const c of cs) c.chart = s.chart.screen;
    if (s.topic) for (const c of cs) c.cards = [{ line: 0, label: `개미 101 · ${s.topic.분야}`, value: s.topic.주제, delta: null, dir: 0 }];
    items.push(...cs);
  });
  // the next corner's name for each chunk (for the screen)
  for (let i = 0; i < items.length; i++){ const nx = items.slice(i + 1).find(x => x.seg.title !== items[i].seg.title); items[i].next = nx ? nx.seg.title : null; }
  queue.push(...items);
  console.log(`[script] ${Math.round(secs.reduce((a, s) => a + s.sec, 0) / 60)}분 대본 ${items.length}토막 · ${model || '간단 대본'} · ${((Date.now() - t0) / 1000).toFixed(1)}s (${secs.map(s => s.title).join(' › ')})`);
}

async function voiceIt(c){
  if (!c.voiced) c.voiced = (async () => {
    if (c.live){
      const s = c.src, w = await write({ ...lastP, seg: { key: s.key, title: s.title, n: 1, of: 1, block: s.block, brief: s.title === '정시 시황' ? CORNERS.headline.brief : CORNERS[s.key].brief } }, await facts(BASE(lastP), lastP)).catch(() => null);
      c.lines = w ? w.lines : plain({ seg: { key: s.key, title: s.title } }, lastF || {}).lines;
      c.cards = cardsFor(c.lines, lastF || {});
    }
    if (ENGINE_NAME !== 'supertonic') throw new Error('script mode voices with Supertonic');
    const v = await supertonic(c.lines);
    return v;
  })();
  return c.voiced;
}

// the 송출국 asks for the next beat
export async function nextBeat(p = {}){
  lastP = p;
  const t0 = Date.now();
  if (!queue.length && !writing) writing = plan().finally(() => { writing = null; });
  if (!queue.length) await writing;
  if (!queue.length) return oneBeat(p);   // (nothing written: one beat the old way)
  const c = queue.shift();
  if (queuedSec() < LOW && !writing) writing = plan().catch(e => console.warn('[script] 대본 실패:', e.message)).finally(() => { writing = null; });
  const v = await voiceIt(c);
  if (queue[0]) voiceIt(queue[0]).catch(() => {});   // (voice the next one meanwhile)
  noteSaid(c.lines);
  return { planned: true, seg: c.seg, next: c.next, chart: c.chart || null, lines: v.lines, dur: v.dur, audio: v.buf.toString('base64'), mime: v.mime, cards: c.cards || [], model: 'script', ms: { write: 0, voice: Date.now() - t0 } };
}
export const scriptQueue = () => queue.map(c => ({ seg: c.seg.title, lines: c.lines ? c.lines.length : 'live' }));
export async function planOnce(p = {}){ lastP = p; await plan(); return queue; }
