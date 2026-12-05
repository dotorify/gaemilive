// 제작국: the news desk. What the 송출국 gets when it asks for 'news' (server/studio.mjs ask('news')).
// Only facts and our own data go out, never article text: 시장조치 (VI · 서킷 · 사이드카 · 거래정지, from kis.mjs) now;
// OpenDART 공시 and news keywords plug in here next (each collector returns { items: [{ kind, at, ... }] }).
const recent = [];
export function noteAlert(a){ recent.push(a); if (recent.length > 50) recent.shift(); }
export const recentAlerts = () => recent.slice();
const collectors = [];   // async () => [{ kind, at, ... }]  (공시, 키워드 … as they come)
export function addCollector(fn){ collectors.push(fn); }
export async function news(params = {}, ctx = {}){
  const items = [];
  for (const fn of collectors){ try { items.push(...(await fn(params))); } catch (e) { items.push({ kind: 'error', at: Date.now(), msg: String(e.message).slice(0, 120) }); } }
  return { at: Date.now(), items, alerts: recent.slice(-10), viToday: ctx.viToday ?? null };
}
