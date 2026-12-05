// 제작국: 오늘의 일지. The day's numbers (a snapshot at most every 5 minutes) and what the hosts said, kept on this PC,
// so a beat can say "한 시간 전보다", "아침 첫 기록 대비" and pick up the morning's talk without repeating it. A small
// weekly file keeps each day's 마감 for the 주간 결산.
//   .cache/journal-YYYYMMDD.json  { snaps: [{ t, v: { 코스피, … } }], said: [{ t, who, text }] }
//   .cache/journal-week.json      { days: { 'YYYYMMDD': { 코스피, 코스닥, 원달러 } } }   (마감 after 15:35 KST)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '.cache');
const kstDate = (ms = Date.now()) => { const d = new Date(ms + 9 * 3600e3); return { ymd: d.toISOString().slice(0, 10).replace(/-/g, ''), wd: d.getUTCDay(), t: d.getUTCHours() * 60 + d.getUTCMinutes(), hm: `${d.getUTCHours()}:${String(d.getUTCMinutes()).padStart(2, '0')}` }; };
const read = (f, def) => { try { return JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8')); } catch (e) { return def; } };
const write = (f, v) => { try { fs.mkdirSync(DIR, { recursive: true }); fs.writeFileSync(path.join(DIR, f), JSON.stringify(v)); } catch (e) {} };

let day = null, doc = null;
function today(){
  const k = kstDate();
  if (day !== k.ymd){ day = k.ymd; doc = read(`journal-${day}.json`, { snaps: [], said: [] }); }
  return doc;
}
const save = () => write(`journal-${day}.json`, doc);

// the numbers worth comparing later (flat: name → number)
export function pickNums(f){
  const v = {}, put = (k, x) => { if (typeof x === 'number' && isFinite(x)) v[k] = x; };
  put('코스피', f.코스피 && f.코스피.값); put('코스닥', f.코스닥 && f.코스닥.값); put('원달러', f.원달러 && f.원달러.값);
  put('나스닥100', f.나스닥100 && f.나스닥100.값); put('S&P500', f['S&P500'] && f['S&P500'].값); put('비트코인', f.비트코인_원화 && f.비트코인_원화.값);
  put('삼성전자_추종', f.삼성전자_추종 && f.삼성전자_추종.값); put('SK하이닉스_추종', f.SK하이닉스_추종 && f.SK하이닉스_추종.값); put('SOXL', f.SOXL && f.SOXL.값);
  return v;
}
export function noteFacts(f){
  const d = today(), now = Date.now(), last = d.snaps[d.snaps.length - 1];
  const v = pickNums(f);
  if (!Object.keys(v).length || (last && now - last.t < 5 * 60e3)) return;
  d.snaps.push({ t: now, v }); if (d.snaps.length > 400) d.snaps.splice(0, d.snaps.length - 400);
  save();
  // the day's 마감 for the week (a weekday after the close)
  const k = kstDate(now);
  if (k.wd > 0 && k.wd < 6 && k.t >= 935 && v.코스피){
    const w = read('journal-week.json', { days: {} });
    if (!w.days[k.ymd]){ w.days[k.ymd] = { 코스피: v.코스피, 코스닥: v.코스닥, 원달러: v.원달러 }; const keys = Object.keys(w.days).sort(); for (const x of keys.slice(0, -10)) delete w.days[x]; write('journal-week.json', w); }
  }
}
export function noteSaid(lines){
  const d = today();
  for (const l of lines) d.said.push({ t: Date.now(), who: l.who, text: l.text });
  if (d.said.length > 120) d.said.splice(0, d.said.length - 120);
  save();
}
// comparisons for the facts: 1시간 전, 오늘 첫 기록, and this week's closes
export function journalFacts(f){
  const d = today(), now = Date.now(), cur = pickNums(f), out = {};
  const near = (ago) => { let best = null; for (const s of d.snaps){ const dt = Math.abs(now - ago - s.t); if (dt < 12 * 60e3 && (!best || dt < best.dt)) best = { s, dt }; } return best && best.s; };
  const diff = (a, b) => Object.fromEntries(Object.keys(a).filter(k => b[k] != null && a[k]).map(k => [k, { 그때: a[k], 지금: b[k], 변화율: Math.round((b[k] / a[k] - 1) * 10000) / 100 }]));
  const h = near(60 * 60e3);
  if (h) out.한시간전_대비 = { 시각: kstDate(h.t).hm, ...diff(h.v, cur) };
  if (d.snaps.length){ const s0 = d.snaps[0]; if (now - s0.t > 30 * 60e3) out.오늘_첫기록_대비 = { 시각: kstDate(s0.t).hm, ...diff(s0.v, cur) }; }
  const w = read('journal-week.json', { days: {} }), keys = Object.keys(w.days).sort().slice(-5);
  if (keys.length) out.최근_마감_기록 = keys.map(k => ({ 날짜: `${+k.slice(4, 6)}월 ${+k.slice(6)}일`, ...w.days[k] }));
  return out;
}
// what was said today, newest last (for "don't repeat", and to pick up a thread)
export function saidToday(n = 24){ return today().said.slice(-n).map(l => `${l.who ? '불개미' : '물개미'}(${kstDate(l.t).hm}): ${l.text}`); }
