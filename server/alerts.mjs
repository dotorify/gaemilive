// 시장조치 속보 버스: VI · 서킷브레이커 · 사이드카 · 거래정지. The detection runs on the 제작국 PC (studio-pc/, which holds
// the 한국투자증권 keys) and arrives over its link (server/studio.mjs); the operator can also fire a test (/속보 …).
// Every event goes to every room as { t: 'alert', a } (server/index.mjs) and the last 30 are kept for /gaekjang/alerts.
const listeners = new Set(), recent = [];
const TYPES = new Set(['vi', 'cb', 'sidecar', 'halt', 'vi-brief']);
const NAMES = { '005930': '삼성전자', '000660': 'SK하이닉스' };
export function onAlert(fn){ listeners.add(fn); }
export function recentAlerts(){ return recent.slice(-30); }
const str = (v, n) => (typeof v === 'string' ? v.slice(0, n) : undefined);
const num = v => (typeof v === 'number' && isFinite(v) ? v : undefined);
// only the fields the room knows how to show (whatever the PC sends)
function clean(a){
  if (!a || !TYPES.has(a.type)) return null;
  const o = { type: a.type, code: /^\d{6}$/.test(a.code || '') ? a.code : undefined, name: str(a.name, 24), kind: str(a.kind, 8),
    market: a.market === '코스닥' ? '코스닥' : a.market ? '코스피' : undefined, stage: [1, 2, 3].includes(a.stage) ? a.stage : undefined,
    side: ['매수', '매도'].includes(a.side) ? a.side : undefined, price: num(a.price), dev: num(a.dev), count: num(a.count),
    names: Array.isArray(a.names) ? a.names.slice(0, 3).map(n => String(n).slice(0, 20)) : undefined, test: a.test ? true : undefined, src: str(a.src, 12) };
  for (const k of Object.keys(o)) if (o[k] === undefined) delete o[k];
  return o;
}
export function emit(a){
  const c = clean(a);
  if (!c) return null;
  const ev = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), at: Date.now(), ...c };
  recent.push(ev); if (recent.length > 60) recent.splice(0, recent.length - 60);
  for (const fn of listeners){ try { fn(ev); } catch (e) {} }
  return ev;
}
// the operator's test: /속보 vi 005930 [동적] | cb 1 [코스닥] | sidecar [매수] | halt 000660 | brief
export function testAlert(arg){
  const [kind, a, b] = String(arg || '').trim().split(/\s+/);
  const code = /^\d{6}$/.test(a || '') ? a : '005930', name = NAMES[code] || code;
  if (kind === 'vi') return emit({ type: 'vi', code, name, kind: b === '동적' ? '동적' : '정적', dev: b === '동적' ? 3.1 : 10.2, test: true });
  if (kind === 'cb') return emit({ type: 'cb', market: b === '코스닥' ? '코스닥' : '코스피', stage: Math.min(3, Math.max(1, parseInt(a, 10) || 1)), test: true });
  if (kind === 'sidecar') return emit({ type: 'sidecar', market: '코스피', side: a === '매수' ? '매수' : '매도', test: true });
  if (kind === 'halt') return emit({ type: 'halt', code, name, test: true });
  if (kind === 'brief') return emit({ type: 'vi-brief', count: 12, names: ['예시전자', '테스트바이오', '샘플화학'], test: true });
  return null;
}
