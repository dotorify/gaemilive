import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url));
// 제작국: one "beat" of the newsroom (about 20 s): 물개미 · 불개미 talking in 구어체 about the numbers right now, written by
// Gemini and voiced by Gemini TTS (two speakers in one take, so the turns flow). The 송출국 asks for it ({ kind: 'beat' })
// a little before the current one ends; we answer with the lines and the voice.
//   in:  { seg: { key, title, n, of }, prev: [{ who, text }], base: 'https://ant.khclabs.com' }
//   out: { seg, lines: [{ who, text, t0, ms }], dur, audio: base64 WAV, mime, model, ms: { write, voice } }
// Facts only: the prompt gets our own market feed (the 송출국's /gaekjang/prices) and the 시장조치 we saw, never article text.
import { recentAlerts } from './news.mjs';
import { krExtra, krExtraAge } from './market.mjs';
import { viCountToday } from './kis.mjs';
import { noteFacts, noteSaid, journalFacts, saidToday } from './journal.mjs';

const KEY = () => process.env.GEMINI_API_KEY || '';
const API = 'https://generativelanguage.googleapis.com/v1beta/models/';
const TEXT_MODELS = (process.env.BEAT_TEXT_MODELS || 'gemini-3.5-flash-lite,gemini-3.6-flash,gemini-3.8-flash').split(',');
const TTS_MODELS = (process.env.BEAT_TTS_MODELS || 'gemini-3.8-flash-tts,gemini-3.8-flash-lite-tts').split(',');
// voice engine: 'supertonic' (free, on this PC: Supertone's open model, voices F1/M1, 5 steps = the 빠른 설정 sample) or 'gemini'
const ENGINE = (process.env.BEAT_VOICE || 'supertonic').toLowerCase();
const ST = { model: 'open-world-group/Supertonic-3-ONNX', voice: { 0: process.env.ST_MUL || 'F1', 1: process.env.ST_BUL || 'M1' }, steps: +(process.env.ST_STEPS || 5), speed: +(process.env.ST_SPEED || 1.08) };
const VOICES = { 0: process.env.VOICE_MUL || 'Kore', 1: process.env.VOICE_BUL || 'Puck' };   // (sample B)
const NAMES = ['물개미', '불개미'];
const STYLE = { 0: '차분하고 다정한 앵커 말투, 또박또박하지만 부드럽게', 1: '밝고 장난기 있는 캐스터 말투, 리액션 크게, 살짝 빠르게' };
export const BANNED = /(사세요|파세요|매수\s*하세요|매도\s*하세요|추천\s*종목|목표\s*가|무조건|확실히\s*오|반드시\s*오|지금\s*사|담으세요|손절\s*하세요)/;

const SEG_BRIEF = {
  open: '오늘의 시황: 장 상태, 코스피·코스닥, 삼성전자·SK하이닉스',
  chips: '반도체 브리핑: 삼성전자·SK하이닉스·SOXL의 최근 흐름',
  weather: '증시 날씨: 불개미가 진행. 오른 건 맑음, 내린 건 비·천둥처럼 날씨로 비유',
  money: '환율·코인: 원/달러, 엔·유로, 비트코인, 금·유가',
  ants: '개미 여론: 객장 분위기, 버티는 개미들에게 한마디, 가벼운 농담',
};

async function gemini(model, body, ms = 30000){
  const r = await fetch(API + model + ':generateContent', { method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': KEY() },
    body: JSON.stringify(body), signal: AbortSignal.timeout(ms) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${model} ${r.status} ${(j.error && j.error.message || '').slice(0, 120)}`);
  return j;
}
async function firstOk(models, fn){
  let last;
  for (const m of models){ try { return await fn(m.trim()); } catch (e) { last = e; } }
  throw last || new Error('no model');
}

// the market right now, compact (from the 송출국's public feed)
export async function facts(base, p = {}){
  const out = {};
  try {
    const f = await (await fetch(base.replace(/^ws/, 'http') + '/gaekjang/prices', { signal: AbortSignal.timeout(6000) })).json();
    const idx = (f.krx && f.krx.idx) || {}, fx = (f.krx && f.krx.fx) || {}, mkt = f.mkt || {}, ind = mkt.ind || {};
    const r2 = v => (typeof v === 'number' ? Math.round(v * 100) / 100 : v);
    if (idx.KOSPI) out.코스피 = { 값: r2(idx.KOSPI.v), 등락률: r2(idx.KOSPI.pct) };
    if (idx.KOSDAQ) out.코스닥 = { 값: r2(idx.KOSDAQ.v), 등락률: r2(idx.KOSDAQ.pct) };
    if (fx.USD) out.원달러 = { 값: r2(fx.USD.v), 등락률: r2(fx.USD.pct) };
    if (fx.JPY) out.원100엔 = r2(fx.JPY.v);
    const kr = (mkt.kr || []).filter(x => x && x.pct != null);
    if (kr.length) out.시총상위 = kr.sort((a, b) => b.w - a.w).slice(0, 8).map(x => `${x.n} ${r2(x.pct)}%`);
    if (kr.length) out.상위20_상승하락 = `${kr.filter(x => x.pct > 0).length}↑ ${kr.filter(x => x.pct < 0).length}↓`;
    for (const [k, n] of [['XYZ100', '나스닥100'], ['SP500', 'S&P500'], ['VIX', 'VIX'], ['GOLD', '금'], ['CL', 'WTI']]) if (ind[k]) out[n] = { 값: r2(ind[k].px), 등락률_24h: r2(ind[k].pct) };
    const s = f.stats || {};
    for (const [k, n] of [['xyz:SMSN', '삼성전자_추종'], ['xyz:SKHX', 'SK하이닉스_추종'], ['xyz:SOXL', 'SOXL']]) if (s[k]) out[n] = { 값: r2(s[k].p ?? s[k].px), 등락률_24h: r2(s[k].pct) };
    const CN = { BTC: '비트코인', ETH: '이더리움', XRP: '리플', SOL: '솔라나', DOGE: '도지코인' };
    const coin = c => { const v = c.px ?? c.p ?? c.v, pct = c.pct != null ? c.pct : c.ref ? (v / c.ref - 1) * 100 : null; return { v, pct: r2(pct) }; };
    if (f.coins && f.coins.BTC){ const b = coin(f.coins.BTC); if (b.v) out.비트코인_원화 = { 값: b.v, 등락률_24h: b.pct, 고가_24h: f.coins.BTC.hi24, 저가_24h: f.coins.BTC.lo24 }; }
    if (f.coins) out.코인_원화_24h = Object.entries(CN).filter(([k]) => k !== 'BTC' && f.coins[k]).map(([k, n]) => { const c = coin(f.coins[k]); return c.v ? `${n} ${Number(c.v).toLocaleString()}원 ${c.pct > 0 ? '+' : ''}${c.pct}%` : null; }).filter(Boolean);
  } catch (e) { throw new Error('시세를 못 받았어요 (' + e.message + ')'); }   // (no numbers, no beat: the 송출국 falls back)
  // 국장 상태: outside the session the Korean numbers are the last session's close
  const k = new Date(Date.now() + 9 * 3600e3), t = k.getUTCHours() * 60 + k.getUTCMinutes(), wd = k.getUTCDay();
  out.국장_상태 = wd > 0 && wd < 6 && t >= 540 && t < 930 ? '정규장 진행 중 (국내 숫자는 지금 기준)' : '정규장 밖·휴장 (코스피·코스닥·국내 종목 숫자는 지난 거래일 종가 기준이니 꼭 "지난 거래일", "지난 금요일"처럼 말해)';
  const al = recentAlerts().slice(-3).map(a => `${a.type} ${a.name || a.market || ''} ${a.kind || (a.stage ? a.stage + '단계' : '')}`.trim());
  if (al.length) out.오늘_시장조치 = al;
  if (wd > 0 && wd < 6 && t >= 510) out.오늘_VI_발동_종목수 = viCountToday();
  // 국장 깊이 (KIS): 시가 · 고저 · 시장 폭 · 업종 · 순위 · 수급 (the PC refreshes it in the background)
  const kx = krExtra();
  if (kx && krExtraAge() < 6 * 3600e3){
    const { 코스피_지수, 코스닥_지수, ...rest } = kx;
    if (코스피_지수 && 코스피_지수.값) out.코스피 = { ...out.코스피, ...코스피_지수 };
    if (코스닥_지수 && 코스닥_지수.값) out.코스닥 = { ...out.코스닥, ...코스닥_지수 };
    for (const [k, v] of Object.entries(rest)) if (!k.endsWith('_오류') && v) out[k] = v;
    if (out.코스피_순매수_억 && !(wd > 0 && wd < 6 && t >= 930)) out.코스피_순매수_억.참고 = t >= 540 && t < 930 && wd > 0 && wd < 6 ? '장중 잠정치' : '지난 거래일';
  }
  // numbers for the 해설 (worked out here, so the hosts never do arithmetic on air)
  const an = {}, K = out.코스피 || {}, Q = out.코스닥 || {};
  const breadth = x => (x.오른_종목 != null && x.내린_종목 != null ? Math.round(x.내린_종목 / Math.max(1, x.오른_종목 + x.내린_종목 + (x.보합_종목 || 0)) * 1000) / 10 : null);
  if (breadth(K) != null) an.코스피_내린_종목_비율_퍼센트 = breadth(K);
  if (breadth(Q) != null) an.코스닥_내린_종목_비율_퍼센트 = breadth(Q);
  const where = x => (x.고가 && x.저가 && x.고가 > x.저가 && x.값 != null ? Math.round((x.값 - x.저가) / (x.고가 - x.저가) * 100) : null);
  if (where(K) != null) an.코스피_오늘_범위_위치_퍼센트 = where(K);   // 0 = 저가, 100 = 고가
  if (K.고가 && K.저가) an.코스피_오늘_고저_폭_퍼센트 = Math.round((K.고가 / K.저가 - 1) * 1000) / 10;
  const totVal = (K.거래대금_억 || 0) + (Q.거래대금_억 || 0);
  const top2 = (out.거래대금_상위 || []).slice(0, 2).map(x => +((x.match(/거래대금 ([\d,]+)억/) || [])[1] || '0').replace(/,/g, '')).reduce((a, b) => a + b, 0);
  if (totVal && top2) an.거래대금_상위2종목_비중_퍼센트 = Math.round(top2 / totVal * 1000) / 10;
  if (totVal) an.코스피_코스닥_거래대금_합계_억 = totVal;
  const fl = out.코스피_순매수_억;
  if (fl && fl.외국인 != null && fl.개인 != null) an.외국인과_개인_방향 = (fl.외국인 > 0) === (fl.개인 > 0) ? '같은 방향' : '반대 방향';
  if (out.업종 && out.업종.업종_수) an.오른_업종_비율_퍼센트 = Math.round(out.업종.오른_업종_수 / out.업종.업종_수 * 1000) / 10;
  if (Object.keys(an).length) out.해설용_지표 = an;
  if (p.pred) out.예측_게임 = p.pred;
  noteFacts(out);
  const jf = journalFacts(out);
  if (Object.keys(jf).length) out.일지 = jf;
  return out;
}
function kstNow(){ const d = new Date(Date.now() + 9 * 3600e3); return `${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일 ${'일월화수목금토'[d.getUTCDay()]}요일 ${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`; }

// writers in order (BEAT_WRITER=claude,gpt,gemini): each one with a key gets a try; the first good script wins
export function writers(ms = 12000){
  const tries = [];
  for (const w of WRITER_ORDER()){
    if (w === 'claude' && process.env.ANTHROPIC_API_KEY) tries.push(['claude:' + CLAUDE_MODEL, q => claudeText(q, ms)]);
    if (w === 'gpt' && process.env.OPENAI_API_KEY) tries.push(['gpt:' + OPENAI_MODEL, q => gptText(q, ms)]);
    if (w === 'gemini' && KEY()) for (const m of TEXT_MODELS) tries.push([m.trim(), async q => {
      const j = await gemini(m.trim(), { contents: [{ parts: [{ text: q }] }], generationConfig: { responseMimeType: 'application/json', temperature: 0.9 } }, ms);
      return (j.candidates?.[0]?.content?.parts || []).map(x => x.text || '').join('');
    }]);
  }
  return tries;
}
export async function write(p, f){
  const seg = p.seg || {};
  const prompt = `너는 주식 라이브 방송 '개미라이브 뉴스룸'의 작가야. 두 AI 진행자의 다음 대화 한 토막(약 20초 분량)을 써.
- 물개미(0): 차분하고 다정한 앵커. 숫자를 정확하게, 딱딱하지 않게.
- 불개미(1): 밝고 장난기 있는 캐스터. 묻고, 반응하고, 가볍게 농담.
지금: ${kstNow()} KST. 편성: ${seg.block || ''} 블록. 코너: ${seg.title || ''} (${seg.brief || SEG_BRIEF[seg.key] || ''}), 이 코너의 ${seg.n || 1}/${seg.of || 4}번째 토막.
${seg.blockStart ? `'${seg.block}' 블록이 지금 시작돼. 블록 이름과 지금 시간대를 짧게 알리고 시작해.\n` : ''}${(seg.of || 4) === 1 ? '한 토막짜리 코너야. 짧고 굵게.' : seg.n === 1 ? '코너를 여는 토막이야. 코너 이름을 자연스럽게 소개해.' : seg.n === seg.of ? '코너를 닫는 토막이야. 다음 코너로 자연스럽게 넘겨.' : '앞 대화에서 자연스럽게 이어 가.'}
규칙:
1. 아래 시장 데이터에 있는 사실만 말해. 없는 숫자·원인·뉴스를 지어내지 마. 숫자는 아라비아 숫자로, 반올림해서 짧게: 지수는 정수(5,059.69 → 5,060), 퍼센트는 소수 첫째 자리까지(6.02% → 6%, 1.89% → 1.9%), 주가·환율은 '19만 4천 원', '1,364원'처럼. 한 줄에 숫자는 두 개까지만.
2. 종목 추천, 매수·매도 권유, 목표가, 단정적인 전망은 절대 금지.
2-1. 한국 증시 색 관례: 오르면 빨간불·빨강, 내리면 파란불·파랑. (내린 날을 '붉은등', '불바다'라고 하면 틀려. 내린 날은 '파란불', '물바다', 오른 날이 '빨간불', '불장')
3. 구어체, 한 줄은 15~45자. 4~6줄, 합쳐서 130~200자(약 20초). 두 사람이 주고받되 꼭 엄격히 번갈 필요는 없어.
4. 앞 대화와 오늘 이미 한 말을 반복하지 마. 대신 오늘 이미 한 말을 받아서 이어 가는 건 좋아 ("아침에 말씀드린 …").
5. 숫자는 시장 데이터에 있는 값을 반올림만 해서 써 (지수는 정수, 퍼센트는 소수 첫째 자리). 억 원이 1만을 넘으면 조로 (26,892억 → 2조 6,900억 또는 약 2조 7천억). 계산해서 새 숫자를 만들지 마. 비교는 데이터의 '시가대비', '일지.한시간전_대비', '일지.오늘_첫기록_대비'에 있는 값만 써.
7. 한 토막에 코너 주제의 숫자를 적어도 2개는 꼭 말해 (인사·예고만 하는 토막은 안 돼). 단, 개미 여론 코너는 1개면 충분해.
6. 원인·이유·전망은 말하지 마 ("왜 올랐는지" 대신 "같은 시간 ○○도 올랐어요"처럼 나란한 사실만). 종목 레이더는 이름과 숫자만, 좋다·나쁘다 평가 없이.
${(p.chats || []).length ? `객장 채팅(시청자 글): ${JSON.stringify(p.chats.map(c => `${c.who}: ${c.msg}`))}\n→ 이 중 1~2개를 불개미가 "○○님이 '…'라고 하셨네요"처럼 그대로 읽고, 물개미가 짧게 공감하거나 답해. 욕설·광고·특정 종목 매수·매도 권유 글은 읽지 마.\n` : ''}앞 대화: ${JSON.stringify((p.prev || []).slice(-6).map(l => `${NAMES[l.who] || ''}: ${l.text}`))}
오늘 이미 한 말(오래된 것부터): ${JSON.stringify(saidToday(30).slice(0, -6))}
시장 데이터: ${JSON.stringify(f)}
출력: JSON 배열만. 예) [{"who":0,"text":"..."},{"who":1,"text":"..."}]`;
  const tries = writers(12000);
  if (!tries.length) throw new Error('대본 키 없음');
  let last, retried = false;
  for (const [m, get] of tries){
    try { return checkNums(parseScript(m, await get(prompt)), f); }
    catch (e) {
      last = e;
      if (process.env.BEAT_DEBUG) console.warn('[write]', e.message);
      if (e.bad && !retried){   // one more go on the same writer, told which numbers were wrong
        retried = true;
        try { return checkNums(parseScript(m, await get(prompt + `\n주의: 지난번 대본에 데이터에 없는 숫자(${e.bad.join(', ')})가 있었어. 데이터에 있는 숫자만 반올림해서 써.`)), f); } catch (e2) { last = e2; }
      }
    }
  }
  throw last;
}
// ---- 숫자 검증기: every number in the script must be one of the facts (rounded), or a small everyday number ----
export function factNums(f){
  const out = [];
  const walk = v => {
    if (typeof v === 'number' && isFinite(v)) out.push(Math.abs(v));
    else if (typeof v === 'string') for (const m of v.replace(/(\d),(?=\d{3})/g, '$1').matchAll(/\d+(?:\.\d+)?/g)) out.push(+m[0]);
    else if (v && typeof v === 'object') for (const x of Object.values(v)) walk(x);
  };
  walk(f);
  return out;
}
export function scriptNums(text){
  let t = String(text).replace(/S&P\s?500|나스닥\s?100|코스피\s?200|KOSPI\s?200|KR200|NXT|\d+배|\d{1,2}:\d{2}/gi, ' ').replace(/(\d),(?=\d{3})/g, '$1');
  const out = [];
  // 2조 6892억 · 1억 344만 · 19만 4천 · 2만 · 5천
  const U = { 조: 1e12, 천억: 1e11, 백억: 1e10, 억: 1e8, 천만: 1e7, 백만: 1e6, 만: 1e4, 천: 1e3 }, UN = '(조|천억|백억|억|천만|백만|만|천)';
  t = t.replace(new RegExp(`(\\d+(?:\\.\\d+)?)\\s*${UN}(?:\\s*(\\d+(?:\\.\\d+)?)\\s*${UN})?(?:\\s*(\\d+(?:\\.\\d+)?)\\s*${UN})?`, 'g'), (all, a, u1, b, u2, c, u3) => {
    let v = +a * U[u1]; if (b) v += +b * U[u2]; if (c) v += +c * U[u3];
    out.push({ v, approx: false }); return ' ';
  });
  for (const m of t.matchAll(/(\d+(?:\.\d+)?)\s*(%|퍼센트|포인트|원|달러|선|대|개|명|건|시|분|초|년|월|일|주|위|번)?/g)) out.push({ v: +m[1], unit: m[2] || '' });
  return out;
}
export function okNum(n, facts){
  const { v, unit } = n;
  if (v <= 31 && ['', '개', '명', '건', '시', '분', '초', '월', '일', '주', '위', '번', '%', '퍼센트'].includes(unit || '') && Number.isInteger(v) && !['%', '퍼센트'].includes(unit)) return true;
  if (v >= 2020 && v <= 2030 && (unit === '년' || unit === '')) return true;
  const cands = v >= 1e4 ? [v, v / 1e4, v / 1e8, v / 1e12] : [v];
  for (const b of facts){
    for (const a of cands){
      if (Math.abs(a - b) <= 0.051 || Math.abs(a - b) <= Math.abs(b) * 0.006) return true;
      if ((unit === '선' || unit === '대') && a > 0 && b >= a && b < a * (a >= 100 ? 1.25 : 1 + 1 / a + 0.001)) return true;
    }
  }
  return false;
}
function checkNums(w, f){
  const facts = factNums(f), bad = [];
  for (const l of w.lines) for (const n of scriptNums(l.text)) if (!okNum(n, facts)) bad.push(n.v);
  if (bad.length){ const e = new Error(`${w.model}: 데이터에 없는 숫자 ${bad.slice(0, 4).join(', ')}`); e.bad = bad.slice(0, 6); throw e; }
  return w;
}
export function parseScript(m, raw){
  {
    const a = raw.indexOf('['), z = raw.lastIndexOf(']');
    let lines = JSON.parse(a >= 0 && z > a ? raw.slice(a, z + 1) : raw);
    lines = (Array.isArray(lines) ? lines : []).filter(l => l && (l.who === 0 || l.who === 1) && typeof l.text === 'string')
      .map(l => ({ who: l.who, text: l.text.replace(/\s+/g, ' ').trim().slice(0, 80) })).filter(l => l.text).slice(0, 6);
    if (lines.length < 2) throw new Error(m + ': 대본이 너무 짧아요');
    if (lines.some(l => BANNED.test(l.text))) throw new Error(m + ': 금지 표현이 들어갔어요');
    return { lines, model: m };
  }
}
// Claude (Anthropic API key) and GPT (OpenAI API key): pay-as-you-go keys, not the chat subscriptions
const CLAUDE_MODEL = process.env.CLAUDE_MODEL || 'claude-haiku-5-5', OPENAI_MODEL = process.env.OPENAI_MODEL || 'gpt-5-nano';
const WRITER_ORDER = () => (process.env.BEAT_WRITER || 'claude,gpt,gemini').split(',').map(x => x.trim().toLowerCase());
async function claudeText(prompt, ms = 15000){
  const r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', signal: AbortSignal.timeout(ms),
    headers: { 'content-type': 'application/json', 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({ model: CLAUDE_MODEL, max_tokens: 12000, messages: [{ role: 'user', content: prompt }] }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`claude ${r.status} ${(j.error && j.error.message || '').slice(0, 120)}`);
  return (j.content || []).filter(c => c.type === 'text').map(c => c.text).join('');
}
async function gptText(prompt, ms = 15000){
  const r = await fetch('https://api.openai.com/v1/chat/completions', { method: 'POST', signal: AbortSignal.timeout(ms),
    headers: { 'content-type': 'application/json', authorization: 'Bearer ' + process.env.OPENAI_API_KEY },
    body: JSON.stringify({ model: OPENAI_MODEL, messages: [{ role: 'user', content: prompt }] }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`gpt ${r.status} ${(j.error && j.error.message || '').slice(0, 120)}`);
  return j.choices?.[0]?.message?.content || '';
}
async function voice(lines){
  return firstOk(TTS_MODELS, async m => {
    const j = await gemini(m, {
      contents: [{ role: 'user', parts: lines.map(l => ({ text: l.text, speechMetadata: { speaker: NAMES[l.who], style: STYLE[l.who] } })) }],
      generationConfig: { responseModalities: ['AUDIO'], speechConfig: { multiSpeakerVoiceConfig: { speakerVoiceConfigs: [0, 1].map(w => ({ speaker: NAMES[w], voiceConfig: { prebuiltVoiceConfig: { voiceName: VOICES[w] } } })) } } },
    }, 45000);
    const part = (j.candidates?.[0]?.content?.parts || []).find(x => x.inlineData);
    if (!part) throw new Error(m + ': 음성이 없어요');
    let buf = Buffer.from(part.inlineData.data, 'base64');
    const mime = part.inlineData.mimeType || '';
    if (buf.slice(0, 4).toString() !== 'RIFF'){   // raw 16-bit PCM: wrap it
      const rate = +((mime.match(/rate=(\d+)/) || [0, 24000])[1]), h = Buffer.alloc(44);
      h.write('RIFF', 0); h.writeUInt32LE(36 + buf.length, 4); h.write('WAVE', 8); h.write('fmt ', 12); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22);
      h.writeUInt32LE(rate, 24); h.writeUInt32LE(rate * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(buf.length, 40);
      buf = Buffer.concat([h, buf]);
    }
    const rate = buf.readUInt32LE(24), bytes = buf.readUInt32LE(28) || rate * 2;
    return { wav: buf, dur: Math.round((buf.length - 44) / bytes * 1000), model: m };
  });
}
// ---- Supertonic (free, local) ----
let stPipe = null; const stEmb = {};
async function stLoad(){
  if (!stPipe) stPipe = (async () => {
    const T = await import('@huggingface/transformers');
    T.env.cacheDir = path.join(HERE, '.cache', 'models');
    return T.pipeline('text-to-speech', ST.model, { dtype: { text_encoder: 'fp32', latent_denoiser: 'q8', voice_decoder: 'fp32' } });
  })().catch(e => { stPipe = null; throw e; });
  return stPipe;
}
async function stVoice(name){
  if (stEmb[name]) return stEmb[name];
  const f = path.join(HERE, '.cache', 'models', `voice-${name}.bin`);
  if (!fs.existsSync(f)){
    const r = await fetch(`https://huggingface.co/${ST.model}/resolve/main/voices/${name}.bin`, { signal: AbortSignal.timeout(20000) });
    if (!r.ok) throw new Error('목소리 파일 ' + r.status);
    fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, Buffer.from(await r.arrayBuffer()));
  }
  const b = fs.readFileSync(f);
  return (stEmb[name] = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)));
}
// how a line is read aloud (the subtitle keeps the written form)
const KO_SPELL = [[/S&P\s?500/gi, '에스앤피 오백'], [/S&P/gi, '에스앤피'], [/SK/g, '에스케이'], [/LG/g, '엘지'], [/VIX/g, '빅스'], [/SOXL/g, '속슬'], [/NXT/g, '넥스트레이드'], [/KST/g, ''], [/AI/g, '에이아이'], [/BTC/g, '비트코인'], [/WTI/g, '서부텍사스유']];
export function spoken(t){
  let s = String(t);
  for (const [re, w] of KO_SPELL) s = s.replace(re, w);
  s = s.replace(/\$\s?(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?)/g, '$1달러').replace(/(\d),(?=\d{3})/g, '$1').replace(/([\d.]+)\s?%p/g, '$1퍼센트포인트').replace(/([\d.]+)\s?%/g, '$1퍼센트')
    .replace(/(\d)\s?~\s?(\d)/g, '$1에서 $2').replace(/[↑]/g, ' 상승 ').replace(/[↓]/g, ' 하락 ').replace(/\s+/g, ' ').trim();
  return s;
}
export async function supertonic(lines){
  const tts = await stLoad(), GAP = 0.22;
  let sr = 44100; const parts = [], each = [];
  for (const l of lines){
    const a = await tts(`<ko>${spoken(l.text)}</ko>`, { speaker_embeddings: await stVoice(ST.voice[l.who]), num_inference_steps: ST.steps, speed: ST.speed });
    sr = a.sampling_rate || sr; parts.push(a.audio); each.push(a.audio.length / sr + GAP);
  }
  const n = parts.reduce((s, a) => s + a.length + Math.round(sr * GAP), 0), pcm = new Int16Array(n); let o = 0;
  for (const a of parts){ for (let i = 0; i < a.length; i++) pcm[o++] = Math.max(-1, Math.min(1, a[i])) * 32767; o += Math.round(sr * GAP); }
  // mp3 48 kbps mono: ~6 KB a second (a beat is ~110 KB instead of 1.6 MB of wav)
  const L = await import('@breezystack/lamejs'), enc = new L.Mp3Encoder(1, sr, 48), out = [];
  for (let i = 0; i < pcm.length; i += 1152){ const b = enc.encodeBuffer(pcm.subarray(i, i + 1152)); if (b.length) out.push(Buffer.from(b)); }
  out.push(Buffer.from(enc.flush()));
  let t = 0;
  const timed = lines.map((l, i) => { const ms = Math.round(each[i] * 1000), x = { ...l, t0: t, ms }; t += ms; return x; });
  return { buf: Buffer.concat(out), mime: 'audio/mpeg', dur: Math.round(n / sr * 1000), lines: timed, model: 'supertonic-3' };
}
// let the model go before the process ends (onnxruntime aborts on exit if its threads are still up)
export async function closeVoice(){ if (stPipe){ try { const t = await stPipe; await t.dispose(); } catch (e) {} stPipe = null; } }
export async function warmVoice(){ if (ENGINE === 'supertonic'){ await stLoad(); await stVoice(ST.voice[0]); await stVoice(ST.voice[1]); } }

// no Gemini (no key, or the free quota is out): plain lines from the same numbers
export function plain(p, f){
  const seg = p.seg || {}, closed = !String(f.국장_상태 || '').startsWith('정규장 진행'), when = closed ? '지난 거래일 ' : '';
  const r1 = v => Math.round(v * 10) / 10, mv = x => x && x.등락률 != null ? (x.등락률 > 0.2 ? `${r1(x.등락률)}% 올랐어요` : x.등락률 < -0.2 ? `${r1(-x.등락률)}% 내렸어요` : '거의 제자리였어요') : '';
  const L = [], M = t => t && L.push({ who: 0, text: t }), F = t => t && L.push({ who: 1, text: t });
  if (seg.n === 1) M(`${seg.title || '뉴스룸'} 코너입니다.`);
  const 지수 = () => {
    if (f.코스피) M(`${when}코스피는 ${Math.round(f.코스피.값).toLocaleString()}, ${mv(f.코스피)}.`);
    if (f.코스닥) F(`${when}코스닥은 ${mv(f.코스닥)}.`);
  };
  switch (seg.key){
    case 'money': case 'coin':
      if (seg.key === 'money' && f.원달러) M(`원·달러 환율은 ${Math.round(f.원달러.값).toLocaleString()}원이에요.`);
      if (f.비트코인_원화 && f.비트코인_원화.등락률_24h != null) F(`비트코인은 24시간 동안 ${mv({ 등락률: f.비트코인_원화.등락률_24h })}.`);
      for (const x of (f.코인_원화_24h || []).slice(0, 2)){ const m = x.match(/^(\S+) ([\d,.]+)원 ([+-]?[\d.]+)%$/); if (m) M(`${m[1]}은 ${m[2]}원, ${mv({ 등락률: +m[3] })}.`); }
      break;
    case 'us':
      if (f.나스닥100) M(`나스닥100은 24시간 동안 ${mv({ 등락률: f.나스닥100.등락률_24h })}.`);
      if (f['S&P500']) F(`S&P500은 ${mv({ 등락률: f['S&P500'].등락률_24h })}.`);
      if (f.VIX) M(`VIX는 ${r1(f.VIX.값)}이에요.`);
      break;
    case 'chips': case 'radar':
      if (f.SOXL && f.SOXL.등락률_24h != null) M(`반도체 3배 상품 SOXL은 24시간 동안 ${mv({ 등락률: f.SOXL.등락률_24h })}.`);
      for (const x of (f.시총상위 || []).slice(0, 2)){ const m = x.match(/^(.+) (-?[\d.]+)%$/); if (m) (L.length % 2 ? F : M)(`${when}${m[1]}${/[가-힣]$/.test(m[1]) && (m[1].charCodeAt(m[1].length - 1) - 0xac00) % 28 ? '은' : '는'} ${mv({ 등락률: +m[2] })}.`); }
      break;
    case 'sector':
      if (f.업종 && f.업종.오른_업종_상위 && f.업종.오른_업종_상위[0]) M(`${when}제일 많이 오른 업종은 ${f.업종.오른_업종_상위[0].replace(/ ([+-]?[\d.]+)%$/, ', $1%')}예요.`);
      if (f.업종 && f.업종.내린_업종_하위 && f.업종.내린_업종_하위[0]) F(`제일 많이 내린 업종은 ${f.업종.내린_업종_하위[0].replace(/ ([+-]?[\d.]+)%$/, ', $1%')}예요.`);
      break;
    case 'flow':
      if (f.코스피_순매수_억){ const x = f.코스피_순매수_억, w = v => `${Math.abs(v).toLocaleString()}억 원 ${v > 0 ? '순매수' : '순매도'}`; M(`${when}코스피에서 외국인은 ${w(x.외국인)}, 기관은 ${w(x.기관)}예요.`); F(`개인은 ${w(x.개인)}였고요.`); }
      break;
    case 'weather':
      if (f.코스피) F(`코스피 지역은 ${f.코스피.등락률 >= 1 ? '맑음' : f.코스피.등락률 >= 0.2 ? '구름 조금' : f.코스피.등락률 > -0.2 ? '흐림' : f.코스피.등락률 > -1 ? '가랑비' : f.코스피.등락률 > -3 ? '비' : '천둥번개'}이에요.`);
      if (f.코스닥) F(`코스닥 지역은 ${f.코스닥.등락률 >= 1 ? '맑음' : f.코스닥.등락률 > -0.2 ? '흐림' : f.코스닥.등락률 > -3 ? '비' : '천둥번개'}이고요.`);
      break;
    default:
      지수();
      if (f.상위20_상승하락) M(`시총 상위 20개는 ${f.상위20_상승하락.replace('↑', '개 오르고').replace('↓', '개 내렸어요')}.`);
  }
  if (L.length < 2) F('잠시 후 다음 소식으로 이어갈게요.');
  return { lines: L.slice(0, 5), model: 'plain' };
}

// subtitles: each line gets a share of the audio by its length (the voice has no per-line marks)
function timeLines(lines, dur){
  const w = lines.map(l => l.text.length + 6), tot = w.reduce((a, b) => a + b, 0);
  let t = 0;
  return lines.map((l, i) => { const ms = Math.round(dur * w[i] / tot); const o = { ...l, t0: t, ms }; t += ms; return o; });
}

// ---- 숫자 카드: the screen shows the number a line is about (built from the facts, never from the script) ----
const pctTxt = v => (v == null ? null : `${v > 0 ? '▲' : v < 0 ? '▼' : ''}${Math.abs(v).toFixed(Math.abs(v) >= 10 ? 1 : 2)}%`);
const dirOf = v => (v > 0 ? 1 : v < 0 ? -1 : 0);
const won = v => (v >= 1e8 ? `${(v / 1e8).toFixed(2)}억` : Math.round(v).toLocaleString());
const eok = v => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v) >= 10000 ? (Math.abs(v) / 10000).toFixed(1) + '조' : Math.abs(v).toLocaleString() + '억'}`;
function cardPool(f){
  const c = [], add = (keys, label, value, d) => { if (value != null) c.push({ keys, label, value: String(value), delta: pctTxt(d), dir: dirOf(d) }); };
  if (f.코스피) add(['코스피'], '코스피', (+f.코스피.값).toLocaleString(undefined, { maximumFractionDigits: 2 }), f.코스피.등락률);
  if (f.코스닥) add(['코스닥'], '코스닥', (+f.코스닥.값).toLocaleString(undefined, { maximumFractionDigits: 2 }), f.코스닥.등락률);
  if (f.원달러) add(['환율', '원·달러', '원/달러', '달러'], '원/달러', `${(+f.원달러.값).toLocaleString(undefined, { maximumFractionDigits: 1 })}원`, f.원달러.등락률);
  if (f.비트코인_원화) add(['비트코인'], '비트코인', `${won(+f.비트코인_원화.값)}원`, f.비트코인_원화.등락률_24h);
  if (f.나스닥100) add(['나스닥'], '나스닥100', (+f.나스닥100.값).toLocaleString(undefined, { maximumFractionDigits: 1 }), f.나스닥100.등락률_24h);
  if (f['S&P500']) add(['S&P', '에스앤피'], 'S&P500', (+f['S&P500'].값).toLocaleString(undefined, { maximumFractionDigits: 1 }), f['S&P500'].등락률_24h);
  if (f.SOXL) add(['SOXL', '속슬', '3배'], 'SOXL', `$${f.SOXL.값}`, f.SOXL.등락률_24h);
  for (const x of f.시총상위 || []){ const m = x.match(/^(.+) (-?[\d.]+)%$/); if (m) add([m[1], m[1].replace('SK', '')], m[1], `${+m[2] > 0 ? '+' : ''}${m[2]}%`, null); }
  for (const x of f.코인_원화_24h || []){ const m = x.match(/^(\S+) ([\d,.]+)원 ([+-]?[\d.]+)%$/); if (m) add([m[1]], m[1], `${m[2]}원`, +m[3]); }
  const fl = f.코스피_순매수_억;
  if (fl) for (const k of ['외국인', '기관', '개인']) if (fl[k] != null) c.push({ keys: [k], label: `${k} 순매수`, value: eok(fl[k]), delta: fl.참고 || null, dir: dirOf(fl[k]) });
  const up = (f.업종 && f.업종.오른_업종_상위) || [], dn = (f.업종 && f.업종.내린_업종_하위) || [];
  for (const x of [...up, ...dn]){ const m = x.match(/^(.+) ([+-]?[\d.]+)%$/); if (m) c.push({ keys: [m[1].split('·')[0]], label: m[1], value: `${m[2]}%`, delta: '업종', dir: dirOf(+m[2]) }); }
  for (const x of [...(f.거래대금_상위 || []), ...(f.거래대금상위중_많이_오른 || []), ...(f.거래대금상위중_많이_내린 || [])]){ const m = x.match(/^(.+?) ([+-]?[\d.]+)%/); if (m) c.push({ keys: [m[1]], label: m[1], value: `${m[2]}%`, delta: null, dir: dirOf(+m[2]) }); }
  if (f.코스피 && f.코스피.오른_종목 != null) c.push({ keys: ['오른 종목', '내린 종목', '종목 수'], label: '코스피 오름 · 내림', value: `${f.코스피.오른_종목} · ${f.코스피.내린_종목}`, delta: null, dir: dirOf(f.코스피.오른_종목 - f.코스피.내린_종목) });
  if (f.오늘_VI_발동_종목수 != null) c.push({ keys: ['VI', '변동성'], label: '오늘 VI 발동', value: `${f.오늘_VI_발동_종목수}종목`, delta: null, dir: 0 });
  return c;
}
// each line gets the first card whose name it mentions (one card a line, each card once)
export function cardsFor(lines, f){
  const pool = cardPool(f), used = new Set(), out = [];
  lines.forEach((l, i) => {
    const hit = pool.find(c => !used.has(c.label) && c.keys.some(k => k && l.text.includes(k)));
    if (hit){ used.add(hit.label); out.push({ line: i, label: hit.label, value: hit.value, delta: hit.delta, dir: hit.dir }); }
  });
  return out;
}

// a voice for given lines (the 속보: the 송출국 sends the words, we voice them at once)
export async function voiceOnly(lines){
  lines = (lines || []).filter(l => l && typeof l.text === 'string').slice(0, 8).map(l => ({ who: l.who ? 1 : 0, text: l.text.slice(0, 120) }));
  if (!lines.length) throw new Error('빈 대사');
  if (ENGINE === 'supertonic'){ const v = await supertonic(lines); return { audio: v.buf.toString('base64'), mime: v.mime, dur: v.dur, lines: v.lines.map(l => ({ t0: l.t0, ms: l.ms })) }; }
  const v = await voice(lines);
  return { audio: v.wav.toString('base64'), mime: 'audio/wav', dur: v.dur, lines: timeLines(lines, v.dur).map(l => ({ t0: l.t0, ms: l.ms })) };
}
export const ENGINE_NAME = ENGINE;

export const beatOn = () => ENGINE === 'supertonic' || !!KEY();
export async function beat(p = {}){
  if (!beatOn()) throw new Error('GEMINI_API_KEY 없음');
  const t0 = Date.now();
  const f = await facts(p.base || process.env.STUDIO_SERVER || 'http://localhost:8810', p);
  let w;
  try { w = await write(p, f); }
  catch (e) { if (ENGINE !== 'supertonic') throw e; w = plain(p, f); }   // (free path: the script never blocks the beat)
  const t1 = Date.now();
  noteSaid(w.lines);
  const cards = cardsFor(w.lines, f);
  if (ENGINE === 'supertonic'){
    const v = await supertonic(w.lines);
    return { seg: p.seg || null, lines: v.lines, dur: v.dur, audio: v.buf.toString('base64'), mime: v.mime, cards, model: `${w.model} + ${v.model}`, ms: { write: t1 - t0, voice: Date.now() - t1 } };
  }
  const v = await voice(w.lines);
  const t2 = Date.now();
  return { seg: p.seg || null, lines: timeLines(w.lines, v.dur), dur: v.dur, audio: v.wav.toString('base64'), mime: 'audio/wav', cards, model: `${w.model} + ${v.model}`, ms: { write: t1 - t0, voice: t2 - t1 } };
}
// the script alone (no voice): for checking the writing without spending TTS quota
export async function scriptOnly(p = {}){
  const f = await facts(p.base || process.env.STUDIO_SERVER || 'http://localhost:8810', p);
  const w = await write(p, f);
  return { ...w, cards: cardsFor(w.lines, f), facts: f };
}
