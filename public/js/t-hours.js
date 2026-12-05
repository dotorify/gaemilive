// t-hours: 국장 · 미장 개장 여부. Two chips at the top left ("● 국장 장중 · 15:30 마감", "● 미장 프리마켓 · 23:30 정규장"),
// and G.mktStatus() for the boards' footers and the ceiling ring.
//   국장: NXT(넥스트레이드) 프리 08:00–08:50, 정규장 09:00–15:30 (KRX + NXT 메인), NXT 애프터 15:30–20:00 (KST), weekdays minus
//         KRX holidays; a weekday Naver reports closed during the regular session counts as a holiday
//   미장: in New York time (US daylight saving is automatic): 프리 04:00–09:30, 정규장 09:30–16:00 (13:00 on early-close
//         days), 애프터 16:00–20:00; minus NYSE holidays
import { G } from './g.js';

// KRX holidays (weekdays only matter), 2026–2027
const KR_HOLI = new Set(['2026-01-01', '2026-02-16', '2026-02-17', '2026-02-18', '2026-03-02', '2026-05-01', '2026-05-05', '2026-05-25',
  '2026-06-03', '2026-08-17', '2026-09-24', '2026-09-25', '2026-10-05', '2026-10-09', '2026-12-25', '2026-12-31',
  '2027-01-01', '2027-02-08', '2027-02-09', '2027-03-01', '2027-05-05', '2027-05-13', '2027-08-16', '2027-09-14', '2027-09-15',
  '2027-09-16', '2027-10-04', '2027-10-11', '2027-12-27', '2027-12-31']);
// NYSE holidays and early closes (13:00 ET), 2026–2027
const US_HOLI = new Set(['2026-01-01', '2026-01-19', '2026-02-16', '2026-04-03', '2026-05-25', '2026-06-19', '2026-07-03', '2026-09-07',
  '2026-11-26', '2026-12-25', '2027-01-01', '2027-01-18', '2027-02-15', '2027-03-26', '2027-05-31', '2027-06-18', '2027-07-05',
  '2027-09-06', '2027-11-25', '2027-12-24']);
const US_HALF = new Set(['2026-11-27', '2026-12-24', '2027-11-26']);

const DOW = ['일', '월', '화', '수', '목', '금', '토'];
const p2 = n => String(n).padStart(2, '0');
// KST wall clock of an instant
function kst(ms){ const d = new Date(ms + 9 * 3600000); return { y: d.getUTCFullYear(), mo: d.getUTCMonth() + 1, d: d.getUTCDate(), dow: d.getUTCDay(), h: d.getUTCHours(), mi: d.getUTCMinutes() }; }
const dayKey = t => `${t.y}-${p2(t.mo)}-${p2(t.d)}`;
// New York wall clock of an instant
const NY = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', weekday: 'short', hourCycle: 'h23' });
const WD = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
function ny(ms){
  const o = {}; for (const p of NY.formatToParts(new Date(ms))) o[p.type] = p.value;
  return { y: +o.year, mo: +o.month, d: +o.day, dow: WD[o.weekday], h: +o.hour % 24, mi: +o.minute };
}

// sessions, in minutes of the local day: [start, end, state, label]
//   국장 (KST): NXT 프리 08:00–08:50 · 개장 전 08:50–09:00 · 정규장 09:00–15:30 (KRX, NXT 메인 함께) · NXT 애프터 15:30–20:00
//   미장 (뉴욕 시간): 프리 04:00–09:30 · 정규장 09:30–16:00 (조기 폐장일 13:00) · 애프터 16:00–20:00
const KR_SES = [[480, 530, 'pre', 'NXT 프리마켓'], [530, 540, 'pre', '개장 전'], [540, 930, 'open', '장중'], [930, 1200, 'after', 'NXT 애프터마켓']];
const usSes = half => [[240, 570, 'pre', '프리마켓'], [570, half ? 780 : 960, 'open', '장중'], [half ? 780 : 960, 1200, 'after', '애프터마켓']];
const CLOSED = { state: 'closed', label: '닫힘' };
const krHoliday = new Set();   // weekdays Naver said were closed during the regular session (a holiday the list missed)
function krAt(ms){
  const t = kst(ms), m = t.h * 60 + t.mi, k = dayKey(t);
  if (t.dow === 0 || t.dow === 6 || KR_HOLI.has(k) || krHoliday.has(k)) return CLOSED;
  const s = KR_SES.find(q => m >= q[0] && m < q[1]);
  return s ? { state: s[2], label: s[3] } : CLOSED;
}
function usAt(ms){
  const t = ny(ms), m = t.h * 60 + t.mi, k = dayKey(t);
  if (t.dow === 0 || t.dow === 6 || US_HOLI.has(k)) return CLOSED;
  const s = usSes(US_HALF.has(k)).find(q => m >= q[0] && m < q[1]);
  return s ? { state: s[2], label: s[3] } : CLOSED;
}
// the first moment (5-minute steps, ≤ 6 days) where pred(session) holds
function nextWhen(fn, ms, pred){
  let t = Math.floor(ms / 300000) * 300000 + 300000;
  for (let i = 0; i < 6 * 288; i++, t += 300000){ const s = fn(t); if (pred(s)) return { t, s }; }
  return null;
}
// "09:00", "내일 09:00" or "월 09:00" (KST)
function when(t, now){
  if (t == null) return '';
  const a = kst(t), b = kst(now), hm = `${p2(a.h)}:${p2(a.mi)}`;
  const days = Math.round((Date.UTC(a.y, a.mo - 1, a.d) - Date.UTC(b.y, b.mo - 1, b.d)) / 86400000);
  return days <= 0 ? hm : days === 1 ? '내일 ' + hm : DOW[a.dow] + ' ' + hm;
}
// one market's state + the line under it: what comes next
function describe(fn, now){
  const cur = fn(now), out = { state: cur.state, word: cur.label, next: '' };
  if (cur.state === 'open'){
    const e = nextWhen(fn, now, s => s.state !== 'open'); out.next = e ? when(e.t, now) + ' 마감' : '';
  } else if (cur.state === 'pre'){
    const o = nextWhen(fn, now, s => s.state === 'open'); out.next = o ? when(o.t, now) + ' 정규장' : '';
  } else if (cur.state === 'after'){
    const e = nextWhen(fn, now, s => s.state !== 'after'); out.next = e ? when(e.t, now) + ' 마감' : '';
  } else {
    const o = nextWhen(fn, now, s => s.state !== 'closed'); out.next = o ? when(o.t, now) + ' ' + (o.s.state === 'pre' ? o.s.label.replace('마켓', '') : '개장') : '';
  }
  return out;
}

let cache = { at: 0, v: null };
export function mktStatus(now = Date.now()){
  if (cache.v && Math.abs(now - cache.at) < 15000) return cache.v;
  // Naver's KOSPI status (fresh): closed during the regular session after 09:10 on a weekday → that day is a holiday
  const n = G.M && G.M.krx && G.M.krx.idx && G.M.krx.idx.KOSPI, nAt = n && Date.parse(n.at || '');
  if (n && isFinite(nAt) && now - nAt < 12 * 60000 && n.open === false){
    const t = kst(now), m = t.h * 60 + t.mi;
    if (m >= 550 && m < 900 && t.dow > 0 && t.dow < 6) krHoliday.add(dayKey(t));
  }
  const v = { kr: describe(krAt, now), us: describe(usAt, now) };
  cache = { at: now, v };
  return v;
}
// a chip's text: "국장 장중 · 15:30 마감" / "국장 NXT 애프터마켓 · 20:00 마감" / "미장 닫힘 · 월 18:00 프리"
export function chipText(name, s){ return `${name} ${s.word}` + (s.next ? ` · ${s.next}` : ''); }
// the short form (phones): "국장 NXT 프리" / "미장 애프터"
export function chipShort(name, s){ return `${name} ${s.word.replace('마켓', '')}`; }
export const STATE_COL = { open: '#3ad07a', pre: '#f2b84a', after: '#f2b84a', closed: '#8a8f99' };

let chips = null;
function render(){
  const s = mktStatus();
  for (const [key, name] of [['kr', '국장'], ['us', '미장']]){
    const c = chips[key], it = s[key], full = chipText(name, it);
    c.dot.style.background = STATE_COL[it.state];
    c.text.textContent = full;
    c.short.textContent = chipShort(name, it);
    c.el.title = full; c.el.setAttribute('aria-label', full);
    c.el.dataset.state = it.state;
  }
}
export function init(){
  const left = document.querySelector('.hud-top .left');
  if (left){
    const box = document.createElement('div'); box.className = 'mkt-hours';
    chips = {};
    for (const key of ['kr', 'us']){
      const el = document.createElement('span'); el.className = 'pill mkt-chip'; el.setAttribute('role', 'status');
      const dot = document.createElement('i'), text = document.createElement('span'), short = document.createElement('span');
      text.className = 'mk-full'; short.className = 'mk-short';
      el.append(dot, text, short); box.appendChild(el); chips[key] = { el, dot, text, short };
    }
    left.appendChild(box);
    render();
    setInterval(render, 20000);
  }
  Object.assign(G, { mktStatus, chipText, chipShort, MKT_COL: STATE_COL });
}
