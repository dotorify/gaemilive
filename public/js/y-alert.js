// y-alert: 시장조치 속보 (server/kis.mjs → { t: 'alert', a }): VI 발동, 서킷브레이커, 사이드카, 거래정지.
// A red banner over the room, a line in the chat log, and the newsroom breaks in (물개미 · 불개미 say it in their own
// words: x-script.js breaking()). The detection runs on the 제작국 PC (studio-pc/). The operator's /속보 test and
// /제작국 status come back as { t: 'alertop' } / { t: 'studioop' }.
import { G } from './g.js';
import { alertBanner } from './x-script.js';

let banner = null, bannerT = 0;
const seen = new Set(), recent = [];   // (the newsroom crawl shows the last few: G.recentAlerts)
function build(){
  banner = document.createElement('div');
  banner.className = 'alertbanner'; banner.hidden = true; banner.setAttribute('role', 'status'); banner.setAttribute('aria-live', 'assertive');
  document.body.appendChild(banner);
}
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export function onAlert(a){
  if (!a || !a.type || seen.has(a.id)) return;
  seen.add(a.id);
  recent.push(a); if (recent.length > 12) recent.shift();
  const b = alertBanner(a);
  if (b){
    if (!banner) build();
    banner.innerHTML = `<span class="ab-tag">속보</span><span class="ab-k">${esc(b.k)}</span><b>${esc(b.b)}</b><span class="ab-s">${esc(b.s)}</span>`;
    banner.hidden = false; banner.classList.remove('out'); void banner.offsetWidth; banner.classList.add('in');
    clearTimeout(bannerT);
    bannerT = setTimeout(() => { banner.classList.add('out'); bannerT = setTimeout(() => { banner.hidden = true; }, 600); }, a.type === 'cb' ? 15000 : 9000);
    if (G.addLog) G.addLog({ note: 'op', m: `[속보] ${b.b} · ${b.s}`, t: Date.now() });
  }
  if (G.newsBreak) G.newsBreak(a);
}
export function onAlertOp(m){
  const note = t => (G.opNote ? G.opNote(t) : G.toast(t));
  if (!m.ok) return note('예) /속보 vi 005930 [동적] · /속보 cb 1 [코스닥] · /속보 sidecar [매수] · /속보 halt 000660 · /속보 brief');
  note('속보 시험을 띄웠어요' + (!m.studio ? ' (제작국 PC가 연결돼 있지 않아 실제 속보는 꺼져 있어요)' : m.kis ? '' : ' (제작국에 한국투자증권 키가 없어 실제 속보는 꺼져 있어요)'));
}
// the operator's /제작국: is the PC on the line, and its key
export function onStudioOp(m){
  const note = t => (G.opNote ? G.opNote(t) : G.toast(t));
  if (m.reply){
    if (m.error) return note(`제작국 ${m.reply}: ${m.error}`);
    const d = m.data || {};
    return note(`제작국 ${m.reply} 응답 ${m.ms}ms · ` + (m.reply === 'news' ? `항목 ${(d.items || []).length}개 · VI 오늘 ${d.viToday ?? '–'}개 · 최근 속보 ${(d.alerts || []).length}건` : JSON.stringify(d).slice(0, 120)));
  }
  const on = m.on ? `연결됨${m.kis ? ' · 속보 감지 켜짐' : ' · 한국투자증권 키 없음'}` : '연결 안 됨';
  note(`제작국 ${on} · 주소 ${location.origin.replace(/^http/, 'ws')}${m.path} · STUDIO_KEY=${m.key}`);
}
export function init(){
  Object.assign(G, { onAlert, onAlertOp, onStudioOp, recentAlerts: () => recent.slice() });
  // today's earlier 속보 (for the crawl only: no banner, no break-in for old ones)
  fetch('/gaekjang/alerts').then(r => r.json()).then(j => {
    const day = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
    for (const a of (j.alerts || [])){ if (!a.test && new Date(a.at + 9 * 3600e3).toISOString().slice(0, 10) === day && !seen.has(a.id)){ seen.add(a.id); recent.push(a); } }
  }).catch(() => {});
}
