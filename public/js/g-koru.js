// 도토리 (in-room currency) · 미니게임 (30분 예측) · 인벤토리 · 편의점 · 후원 전용 창구 · 접속 보상 티켓 ring.
// The room (server) keeps all of it; this module only shows it and sends what I pick, buy or scratch.
import { G, $ } from './g.js';

const INV_SLOTS = 16;    // 4 × 4 squares at least (a row more as they fill up)
const INV_PAGE = 8;      // phones / short screens: 8 squares a page
const SHOP_PAGE = 8;     // …and 8 shop cards a page
const HAT_ITEM = { kind: 'hat', slot: 'w', name: '후원 모자' };   // a donor's, not sold
const SHADES_ITEM = { kind: 'shades', name: '선글라스' };        // the operator's, only while I am the operator
const PRED_STOCKS = [{ s: 'SMSN', name: '삼성전자', short: '삼전' }, { s: 'SKHX', name: 'SK하이닉스', short: '하닉' }, { s: 'SOXL', name: 'SOXL', short: 'SOXL' }];
const PRED_SLOT_MS = 30 * 60 * 1000;   // a round on the hour and the half hour (room clock)
const CONSULT_ONLY = '후원한 사람만 이용할 수 있어요';

// the current round, my picks as the room has them, what I tapped (on its way)
const pred = { cur: null, mine: null, want: null, sending: false, auto: false };
// the 후원 전용 창구's last answer, when I last asked, a refusal's reason
const consult = { r: null, asked: 0, why: '' };

// DOM (looked up in init)
let gameBtn, gameTag, predPanel, predClose, koruBtn, koruNum, invPanel, invClose, invNote;
let predLeft, predText, predRowsEl, koruBal, invTitle, shopSec, shopCardsEl, shopAllEl, invGrid;
let invPager, invPrev, invNext, invPageNo, shopPager, shopPrev, shopNext, shopPageNo;
let consultPanel, consultClose, consultLeft, consultText, consultRowsEl, consultNote;
let koruRing, ringPath, srNow, invPhone = null;
let predRowEls = [], shopCardEls = [], consultRowEls = [];
const slotEls = [];

let invPage = 0, invGoto = '', shopPage = 0;
let voteT = 0, buyT = 0, scratchT = 0, newT = 0, srNowT = 0;
let lastKq = 0, lastPh = '', newKind = '', gameLive = null;
let ringLen = 0, ringShown = -1, ringMin = -1;

const srvNow = () => Date.now() - G.srvSkew;
const invPaged = () => !!(invPhone && invPhone.matches);
const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const later = (fn, ms) => setTimeout(fn, ms);
const focusSoon = el => later(() => { try { el.focus({ preventScroll: true }); } catch (e) {} }, 0);
const send = obj => G.ws.send(JSON.stringify(obj));

const ITEM_ICON = {
  lotto: '<svg viewBox="0 0 24 24" aria-hidden="true"><g transform="rotate(-8 12 12)"><path d="M3 6.5H21V10.4a1.6 1.6 0 0 0 0 3.2V17.5H3V13.6a1.6 1.6 0 0 0 0-3.2Z" fill="#ffd65a" stroke="#c8962a" stroke-width=".9" stroke-linejoin="round"/><path d="M8.2 7v10" stroke="#c8962a" stroke-width=".9" stroke-dasharray="1.2 1.1"/><path d="M6.3 10.7 6.62 11.56 7.54 11.6 6.82 12.17 7.06 13.05 6.3 12.55 5.54 13.05 5.78 12.17 5.06 11.6 5.98 11.56Z" fill="#e8455a"/><rect x="9.6" y="8.6" width="9.6" height="6.8" rx="1.2" fill="#c3c8d0"/><path d="M11 14.2 13.4 10.2M13.6 14.6 16.4 10M16.4 14.4 18.2 11.4" stroke="#eef0f3" stroke-width=".9" stroke-linecap="round"/></g></svg>',
  bag: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 7.6V5.9a1.4 1.4 0 0 1 1.4-1.4h3.2A1.4 1.4 0 0 1 15 5.9v1.7" fill="none" stroke="#c9a45c" stroke-width="1.5"/><rect x="2.8" y="7.6" width="18.4" height="12" rx="2.3" fill="#4a3b33" stroke="#2a211c" stroke-width="1"/><path d="M2.8 11.6h18.4" stroke="#2a211c" stroke-width="1"/><rect x="6.6" y="10.4" width="1.8" height="2.6" rx=".4" fill="#c9a45c"/><rect x="15.6" y="10.4" width="1.8" height="2.6" rx=".4" fill="#c9a45c"/></svg>',
  glow: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="8.5" r="6" fill="#ffc93c" opacity=".22"/><circle cx="15" cy="8.5" r="6" fill="#ffc93c" opacity=".22"/><rect x="7.4" y="3" width="3.2" height="11.5" rx="1.6" fill="#ffd23f" transform="rotate(-10 9 14)"/><rect x="13.4" y="3" width="3.2" height="11.5" rx="1.6" fill="#ffd23f" transform="rotate(10 15 14)"/><rect x="7.8" y="14.2" width="2.6" height="6.2" rx=".9" fill="#e4e0d6" transform="rotate(-10 9 14)"/><rect x="13.6" y="14.2" width="2.6" height="6.2" rx=".9" fill="#e4e0d6" transform="rotate(10 15 14)"/></svg>',
  spear: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5.2 20.6 17.4 5.2" stroke="#3c9a3a" stroke-width="3.4" stroke-linecap="round"/><path d="M7.9 15.9l1.9 1.5M10.9 12.1l1.9 1.5M13.9 8.3l1.9 1.5" stroke="#b4dc72" stroke-width="1.5"/><path d="M15.9 4.2 20.4 2.4 19 6.8z" fill="#d2a46e" stroke="#7a5534" stroke-width=".7" stroke-linejoin="round"/></svg>',
  shades: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10.4 11.4q1.6-1.5 3.2 0" fill="none" stroke="#9aa3ad" stroke-width="1.2" stroke-linecap="round"/><ellipse cx="6.9" cy="12.6" rx="4.4" ry="3.8" fill="#0e0f12" stroke="#9aa3ad" stroke-width="1.1"/><ellipse cx="17.1" cy="12.6" rx="4.4" ry="3.8" fill="#0e0f12" stroke="#9aa3ad" stroke-width="1.1"/><path d="M4.6 11.6l1.8-1.3M14.8 11.6l1.8-1.3" stroke="#6b737d" stroke-width="1" stroke-linecap="round"/></svg>',
  hat: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.6 15.4a8.4 7.6 0 0 1 16.8 0z" fill="#1f9a52" stroke="#8fe0ad" stroke-width="1.3" stroke-linejoin="round"/><path d="M11 7.8v7.6" stroke="#8fe0ad" stroke-width="1.1" stroke-linecap="round" fill="none"/><path d="M10.4 15.4h10.4a1.7 1.7 0 0 1 0 3.4H10.4z" fill="#1f9a52" stroke="#8fe0ad" stroke-width="1.3" stroke-linejoin="round"/><circle cx="11" cy="7.5" r="1.2" fill="#8fe0ad"/></svg>',
  jetpack: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.3 15.4 6 23l1.7-7.6zM16.3 15.4 18 23l1.7-7.6z" fill="#ff8a2a"/><path d="M5.1 15.4 6 19.6l.9-4.2zM17.1 15.4 18 19.6l.9-4.2z" fill="#fff1c4"/><path d="M3.9 12.6 2.2 15.8h1.7zM8.1 12.6l1.7 3.2H8.1zM15.9 12.6l-1.7 3.2h1.7zM20.1 12.6l1.7 3.2h-1.7z" fill="#d8343a"/><rect x="7.4" y="9.4" width="9.2" height="2.2" rx=".9" fill="#b8262c"/><rect x="3.9" y="6.6" width="4.2" height="9" rx="1.1" fill="#dfe4ea"/><rect x="15.9" y="6.6" width="4.2" height="9" rx="1.1" fill="#dfe4ea"/><path d="M3.9 7.4Q6 1.6 8.1 7.4zM15.9 7.4Q18 1.6 20.1 7.4z" fill="#d8343a"/><path d="M3.9 8.4h4.2v1.3H3.9zM15.9 8.4h4.2v1.3h-4.2z" fill="#f2f0ea"/><path d="M3.9 13.3h4.2v1H3.9zM15.9 13.3h4.2v1h-4.2z" fill="#2b2f33"/><rect x="8.8" y="6" width="6.4" height="9.6" rx="2" fill="#d8343a"/><rect x="11.2" y="6.2" width="1.6" height="9.2" rx=".8" fill="#f2f0ea"/><circle cx="12" cy="8.9" r="1.55" fill="#f2c94c" stroke="#a97a10" stroke-width=".5"/><path d="M10.9 13.4h2.2L12 11.6z" fill="#d8343a"/></svg>',
  bouquet: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7.6 11.6 5.4 9.2M16.4 11.6l2.2-2.4M12 11.2V8.4" stroke="#3fa64b" stroke-width="1.7" stroke-linecap="round"/><path d="M6.4 11.2h11.2l-4.8 10.1a.9.9 0 0 1-1.6 0z" fill="#f6c3d2" stroke="#c97f98" stroke-width=".9" stroke-linejoin="round"/><path d="M9.2 14.7h5.6" stroke="#e0453a" stroke-width="1.9" stroke-linecap="round"/><circle cx="8.3" cy="8.6" r="2.6" fill="#ff5a7a"/><circle cx="15.7" cy="8.6" r="2.6" fill="#c58bff"/><circle cx="12" cy="5.4" r="2.7" fill="#ffd54a"/><circle cx="12" cy="9.5" r="2.4" fill="#ff8fb1"/><circle cx="8.3" cy="8.6" r=".95" fill="#f2b61f"/><circle cx="15.7" cy="8.6" r=".95" fill="#f2b61f"/><circle cx="12" cy="5.4" r="1" fill="#e08a00"/><circle cx="12" cy="9.5" r=".9" fill="#f2b61f"/></svg>',
  wand: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="15.4" cy="8.6" r="7" fill="#ffd84a" opacity=".2"/><path d="M4.4 20.6 12.6 12.4" stroke="#f4f1ea" stroke-width="2.4" stroke-linecap="round"/><path d="M15.40 3.20 16.75 6.74 20.54 6.93 17.59 9.31 18.57 12.97 15.40 10.90 12.23 12.97 13.21 9.31 10.26 6.93 14.05 6.74z" fill="#ffd84a" stroke="#c98a00" stroke-width=".8" stroke-linejoin="round"/><path d="M21 15v2.6M19.7 16.3h2.6M7.6 4.2v2.2M6.5 5.3h2.2" stroke="#fff2a8" stroke-width="1.1" stroke-linecap="round"/></svg>',
  guitar: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12.6 11.4 19.4 4.6" stroke="#3b2416" stroke-width="2.3" stroke-linecap="round"/><rect x="18.4" y="1.9" width="3.8" height="3.8" rx=".9" fill="#3b2416" transform="rotate(45 20.3 3.8)"/><circle cx="8.3" cy="15.7" r="5.5" fill="#8a5a30"/><circle cx="11.9" cy="12.1" r="4" fill="#8a5a30"/><circle cx="8.3" cy="15.7" r="4.6" fill="#d9984f"/><circle cx="11.9" cy="12.1" r="3.1" fill="#d9984f"/><circle cx="10.3" cy="13.7" r="1.55" fill="#140d08"/><path d="M5.5 18.5 7.9 16.1" stroke="#3b2416" stroke-width="1.5" stroke-linecap="round"/><path d="M6.6 17.4 19.8 4.2" stroke="#efe8d6" stroke-width=".5"/></svg>',
  violin: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13.4 10.6 18.9 5.1" stroke="#2a1710" stroke-width="1.9" stroke-linecap="round"/><circle cx="19.6" cy="4.4" r="1.5" fill="none" stroke="#2a1710" stroke-width="1.2"/><circle cx="9.2" cy="14.8" r="4.6" fill="#9c4a1c" stroke="#5e2a0e" stroke-width=".8"/><circle cx="12.4" cy="11.6" r="3.4" fill="#9c4a1c" stroke="#5e2a0e" stroke-width=".8"/><circle cx="9.2" cy="14.8" r="3.8" fill="#9c4a1c"/><path d="M9.3 12.4l-.8.8M12.3 15.4l-.8.8" stroke="#2a1710" stroke-width=".9" stroke-linecap="round"/><path d="M7.4 16.6 18.4 5.6" stroke="#d9d2c0" stroke-width=".7"/><path d="M4.2 6.6 19.6 20" stroke="#4a2a18" stroke-width="1.2" stroke-linecap="round"/><path d="M5 5.6 20.2 18.8" stroke="#f4efe2" stroke-width=".7" stroke-linecap="round"/></svg>',
  lantern: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="13.6" r="8.6" fill="#ffb347" opacity=".22"/><path d="M9.7 5.1a2.3 2.3 0 0 1 4.6 0" fill="none" stroke="#7d848d" stroke-width="1.3"/><path d="M7.2 7.9 12 5l4.8 2.9z" fill="#454b52"/><rect x="6.8" y="7.6" width="10.4" height="1.7" rx=".5" fill="#5a6168"/><rect x="7.7" y="9.3" width="8.6" height="8.8" fill="#ffd27a"/><path d="M10.6 9.3v8.8M13.4 9.3v8.8" stroke="#454b52" stroke-width=".9"/><rect x="11.25" y="12" width="1.5" height="4.2" rx=".6" fill="#fff6d8"/><rect x="6.8" y="18.1" width="10.4" height="1.8" rx=".5" fill="#5a6168"/></svg>',
  rod: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18.9 4.1v9.4" stroke="#e8e8e8" stroke-width=".7"/><path d="M3.6 20.4 18.9 4.1" stroke="#5d6e80" stroke-width="1.6" stroke-linecap="round"/><path d="M3.6 20.4l2.5-2.7" stroke="#6b4428" stroke-width="2.7" stroke-linecap="round"/><circle cx="7.6" cy="17.3" r="1.7" fill="#c9ced6" stroke="#7d848d" stroke-width=".6"/><path d="M18.9 18.4l-1.8 2.7h3.6z" fill="#ff8a2a"/><ellipse cx="18.9" cy="16" rx="1.9" ry="2.9" fill="#ff8a2a"/><circle cx="19.4" cy="14.7" r=".5" fill="#111"/></svg>',
  piggy: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6.2" y="17.6" width="2.4" height="3.4" rx=".9" fill="#f07a9c"/><rect x="13.8" y="17.6" width="2.4" height="3.4" rx=".9" fill="#f07a9c"/><path d="M14.4 9.6l1.9-3 1 3.6z" fill="#f07a9c"/><ellipse cx="11.6" cy="14" rx="7.6" ry="5.6" fill="#ff9cb6"/><rect x="18.2" y="12" width="3" height="3.6" rx="1.1" fill="#f07a9c"/><circle cx="19.3" cy="13.8" r=".45" fill="#b84a6a"/><circle cx="20.3" cy="13.8" r=".45" fill="#b84a6a"/><circle cx="16.2" cy="12.2" r=".85" fill="#1b1410"/><rect x="9.2" y="8.8" width="4.2" height="1.1" rx=".55" fill="#7a2f45"/><circle cx="11.3" cy="5.3" r="2.6" fill="#f2c94c" stroke="#a97a10" stroke-width=".8"/></svg>',
  backpack: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.5 5.5a2.5 2.5 0 0 1 5 0" fill="none" stroke="#8b939c" stroke-width="1.4"/><rect x="4.8" y="5.6" width="14.4" height="15.6" rx="4.2" fill="#2c3036" stroke="#8b939c" stroke-width="1"/><path d="M7.6 10.6h8.8" stroke="#8b939c" stroke-width=".9" stroke-linecap="round"/><rect x="7.2" y="12.8" width="9.6" height="6.4" rx="2.1" fill="#3b4048" stroke="#8b939c" stroke-width=".8"/><circle cx="10" cy="16" r="1.6" fill="#f2c94c" stroke="#a97a10" stroke-width=".6"/><rect x="14.1" y="13.4" width="1" height="2.4" rx=".4" fill="#e3b341"/></svg>',
  cape: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.6 4.8h6.8l4.9 15.2a1 1 0 0 1-1 1.3H4.7a1 1 0 0 1-1-1.3z" fill="#5b2a8c" stroke="#d9b45a" stroke-width="1" stroke-linejoin="round"/><path d="M4.1 19.6h15.8" stroke="#fbf8f2" stroke-width="2.4" stroke-linecap="round"/><ellipse cx="12" cy="5.4" rx="4.9" ry="2.1" fill="#fbf8f2"/><path d="M7.2 19.2v.8M10.4 19.2v.8M13.6 19.2v.8M16.8 19.2v.8M10 4.9v.9M14 4.9v.9" stroke="#1a1a1a" stroke-width=".75" stroke-linecap="round"/><circle cx="12" cy="8.3" r="1.35" fill="#f2c94c" stroke="#a97a10" stroke-width=".5"/></svg>',
  scarf: '<svg viewBox="0 0 24 24" aria-hidden="true"><ellipse cx="12" cy="7.2" rx="7" ry="3.2" fill="none" stroke="#d33a48" stroke-width="3.1"/><ellipse cx="12" cy="7.2" rx="7" ry="3.2" fill="none" stroke="#f4f1ea" stroke-width="3.1" stroke-dasharray="1.7 1.7"/><path d="M13.8 9.8l1.4 9" stroke="#d33a48" stroke-width="3.3"/><path d="M13.8 9.8l1.4 9" stroke="#f4f1ea" stroke-width="3.3" stroke-dasharray="1.5 1.5"/><path d="M10.4 10l-1.5 7.4" stroke="#d33a48" stroke-width="3.3"/><path d="M10.4 10l-1.5 7.4" stroke="#f4f1ea" stroke-width="3.3" stroke-dasharray="1.5 1.5" stroke-dashoffset="1.5"/><path d="M14 19.2v1.6M15.2 19v1.6M16.4 18.8v1.6M7.4 17.6v1.6M8.6 17.8v1.6M9.8 18v1.6" stroke="#d33a48" stroke-width=".8" stroke-linecap="round"/></svg>',
  headset: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.8 13V11a7.2 7.2 0 0 1 14.4 0v2" fill="none" stroke="#4a515a" stroke-width="2.2"/><path d="M5.2 18.6c.5 1.9 2.4 2.8 4.9 2.8" fill="none" stroke="#4a515a" stroke-width="1.3" stroke-linecap="round"/><circle cx="10.6" cy="21.3" r="1.25" fill="#2c3036" stroke="#6b737d" stroke-width=".5"/><rect x="2.6" y="11.4" width="4.8" height="7.4" rx="2.1" fill="#1c1f23" stroke="#36e07a" stroke-width="1.2"/><rect x="16.6" y="11.4" width="4.8" height="7.4" rx="2.1" fill="#1c1f23" stroke="#36e07a" stroke-width="1.2"/></svg>',
  picket: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="11.1" y="12.5" width="1.8" height="10" rx=".6" fill="#b98a55"/><rect x="2.6" y="3" width="18.8" height="11.6" rx="1.2" fill="#fbf6ea" stroke="#c9b48c" stroke-width=".6"/><rect x="4" y="4.4" width="16" height="8.8" rx=".6" fill="none" stroke="#e8343f" stroke-width="1.2"/><text x="12" y="11.3" text-anchor="middle" font-size="6.6" font-weight="800" fill="#1d1d1f" font-family="IBM Plex Sans KR, Apple SD Gothic Neo, Malgun Gothic, sans-serif">존버</text></svg>',
  lei: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5.2 8.6c0 6.4 3 10.4 6.8 10.4s6.8-4 6.8-10.4" fill="none" stroke="#3fa64b" stroke-width="1.1"/><g><circle cx="5.3" cy="7.6" r="2.1" fill="#ff7aa8"/><circle cx="5.9" cy="12" r="2.1" fill="#ffd54a"/><circle cx="7.8" cy="15.9" r="2.1" fill="#ffffff"/><circle cx="12" cy="18.4" r="2.2" fill="#ff9a3c"/><circle cx="16.2" cy="15.9" r="2.1" fill="#c58bff"/><circle cx="18.1" cy="12" r="2.1" fill="#ff7aa8"/><circle cx="18.7" cy="7.6" r="2.1" fill="#ffd54a"/></g><g fill="#f2b61f"><circle cx="5.3" cy="7.6" r=".7"/><circle cx="5.9" cy="12" r=".7"/><circle cx="7.8" cy="15.9" r=".7"/><circle cx="12" cy="18.4" r=".75"/><circle cx="16.2" cy="15.9" r=".7"/><circle cx="18.1" cy="12" r=".7"/><circle cx="18.7" cy="7.6" r=".7"/></g></svg>',
  santa: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.8 16.4C5.5 9.4 8.9 4.6 13.4 4.4c3.3-.1 5.4 2.2 6.4 5.4l-2.3.5c-.8-1.7-1.9-2.6-3.1-2.5-.3 3.1.4 5.8 1.7 8.6z" fill="#d4262f"/><rect x="3.2" y="15.4" width="15.4" height="4" rx="2" fill="#fbf8f2"/><circle cx="19.2" cy="11" r="2.3" fill="#fbf8f2"/></svg>',
  crown: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5.6 14.4Q12 5.4 18.4 14.4z" fill="#9e1630"/><path d="M7.2 13.2Q12 2.4 16.8 13.2" fill="none" stroke="#e3b341" stroke-width="1"/><circle cx="12" cy="3.6" r="1.35" fill="#f2c14e" stroke="#a97a10" stroke-width=".5"/><path d="M4.4 16.6 3.4 8.4 5.7 13 7.8 10.7 9.9 13 12 6.6 14.1 13 16.2 10.7 18.3 13 20.6 8.4 19.6 16.6z" fill="#f2c14e" stroke="#a97a10" stroke-width=".8" stroke-linejoin="round"/><rect x="4" y="16" width="16" height="3.8" rx="1" fill="#e3b341" stroke="#a97a10" stroke-width=".8"/><ellipse cx="12" cy="17.9" rx="1.5" ry="1.25" fill="#e8344a"/><circle cx="7.6" cy="17.9" r=".85" fill="#3a74ff"/><circle cx="16.4" cy="17.9" r=".85" fill="#22c47a"/><g fill="#fbf5ea"><circle cx="3.4" cy="7.9" r="1"/><circle cx="7.8" cy="10.2" r=".85"/><circle cx="12" cy="6.1" r="1"/><circle cx="16.2" cy="10.2" r=".85"/><circle cx="20.6" cy="7.9" r="1"/></g></svg>',
  sword: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.6 15.4 20.2 3.8" stroke="#ff3a2a" stroke-width="5.2" stroke-linecap="round" opacity=".2"/><path d="M7.55 14.75 18.06 4.52 20.6 3.4 19.48 5.94 9.25 16.45z" fill="#e9edf3" stroke="#8d96a3" stroke-width=".6" stroke-linejoin="round"/><path d="M8.6 15.4 18.8 5.2" stroke="#ff4a3a" stroke-width="1" stroke-linecap="round"/><path d="M7.5 16.5 4.8 19.2" stroke="#7a1622" stroke-width="2.4" stroke-linecap="round"/><path d="M7.1 16.9l-.9.9M6.1 17.9l-.9.9" stroke="#f0c050" stroke-width=".7"/><path d="M5.6 12.8 11.2 18.4" stroke="#e3b341" stroke-width="2" stroke-linecap="round"/><circle cx="5.3" cy="12.5" r="1.2" fill="#e8344a" stroke="#a97a10" stroke-width=".55"/><circle cx="11.5" cy="18.7" r="1.2" fill="#e8344a" stroke="#a97a10" stroke-width=".55"/><circle cx="8.4" cy="15.6" r="1" fill="#e8344a"/><circle cx="4.1" cy="19.9" r="1.6" fill="#f2c14e" stroke="#a97a10" stroke-width=".55"/></svg>',
};

const fmtLeft = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const refText = (s, v) => (s === 'SOXL' ? '$' + G.usd.format(v) : G.won(v) + '원');

// a round as the room sent it: numbers only, with the 기준가 of the stocks in this round
function cleanRound(c){
  if (!c || typeof c !== 'object' || ![c.id, c.at, c.until, c.end].every(Number.isFinite)) return null;
  const ref = {};
  for (const { s } of PRED_STOCKS) if (c.ref && Number.isFinite(c.ref[s]) && c.ref[s] > 0) ref[s] = c.ref[s];
  return Object.keys(ref).length ? { id: c.id, at: c.at, until: c.until, end: c.end, ref } : null;
}
const cleanPicks = p => PRED_STOCKS.map((_, i) => (Array.isArray(p) && (p[i] === 1 || p[i] === -1) ? p[i] : 0));
// wait: nothing from the room yet · none: between rounds · open: first 3 minutes · closed: waiting for the result
function predPhase(){
  if (!G.KORU.known) return 'wait';
  const c = pred.cur;
  if (!c) return 'none';
  return srvNow() < c.until ? 'open' : 'closed';
}
const nextRound = () => Math.ceil((srvNow() + 1) / PRED_SLOT_MS) * PRED_SLOT_MS;
const curPicks = () => pred.want || pred.mine || [0, 0, 0];

// ---- building the rows / cards / squares (once, then only updated) ----
function buildPredRow(st){
  const row = mk('div', 'pred-row'), nm = mk('div', 'pr-name'), ref = mk('span', 'pr-ref');
  nm.append(mk('b', '', st.name), ref);
  const btns = mk('div', 'pr-btns');
  btns.setAttribute('role', 'group'); btns.setAttribute('aria-label', st.name);
  const up = mk('button', 'pr-up', '▲ 오른다'), down = mk('button', 'pr-down', '▼ 내린다');
  up.type = down.type = 'button';
  up.addEventListener('click', () => pick(st.s, 1));
  down.addEventListener('click', () => pick(st.s, -1));
  btns.append(up, down); row.append(nm, btns); predRowsEl.appendChild(row);
  return { row, ref, up, down };
}
function buildShopCard(it){
  const card = mk('div', 'shop-card'), buy = mk('button', 'sc-buy');
  buy.type = 'button';
  buy.addEventListener('click', () => buyItem(it));
  card.innerHTML = ITEM_ICON[it.kind];
  card.append(mk('span', 'sc-name', it.name), mk('span', 'sc-price', it.price + G.COIN), buy);
  shopCardsEl.appendChild(card);
  return { card, buy };
}
function buildConsultRow(st){
  const row = mk('div', 'consult-row'); row.setAttribute('role', 'group');
  const top = mk('div', 'cr-top'), nm = mk('span', 'cr-name'), v = mk('span', 'cr-v'), n = mk('span', 'cr-n');
  nm.append(mk('b', '', st.name), v); top.append(nm, n);
  const bar = mk('div', 'cr-bar'); bar.setAttribute('aria-hidden', 'true');
  const bu = mk('span', 'u'), bd = mk('span', 'd'); bar.append(bu, bd);
  const pct = mk('div', 'cr-pct'), pu = mk('span', 'u'), pd = mk('span', 'd'); pct.append(pu, pd);
  row.append(top, bar, pct); consultRowsEl.appendChild(row);
  return { row, v, n, bu, bd, pu, pd, pct };
}
// at least INV_SLOTS squares; more whenever they're all taken
function addSlots(n){
  while (slotEls.length < n){
    const b = mk('button', 'inv-slot empty');
    b.type = 'button'; b.disabled = true; b.dataset.kind = '';
    b.addEventListener('click', () => {
      const k = b.dataset.kind;
      if (k === 'lotto') scratchLotto();
      else if (k === 'hat') G.toggleHat();
      else if (k === 'shades') G.toggleShades();
      else if (G.hasOwn(G.ITEM_OF, k)) G.toggleItem(k, true);
    });
    invGrid.appendChild(b); slotEls.push(b);
  }
}

// ---- rendering ----
function renderPred(){
  const c = pred.cur, ph = predPhase(), now = srvNow(), picks = curPicks();
  if (ph === 'open'){
    predText.textContent = G.kstHM(c.end) + ' 가격이 기준가보다 오를까요, 내릴까요? 자신 있는 한 종목만 골라 찍어 주세요.';
    predLeft.textContent = fmtLeft(c.until - now) + ' 남음';
  } else if (ph === 'closed'){
    predText.textContent = (pred.mine || []).some(v => v)
      ? `${G.kstHM(c.end)}에 결과가 나와요. 맞히면 1${G.COIN}예요.`
      : '이번 판 투표는 끝났어요. 다음 예측은 ' + G.kstHM(c.end) + '에 열려요.';
    predLeft.textContent = '마감';
  } else if (ph === 'none'){
    predText.textContent = '다음 예측은 ' + G.kstHM(nextRound()) + '에 열려요. 정각과 30분마다 3분 동안 찍을 수 있어요.';
    predLeft.textContent = '';
  } else {
    predText.textContent = G.isOpen() ? '예측을 불러오는 중이에요.' : '객장에 연결되면 예측할 수 있어요.';
    predLeft.textContent = '';
  }
  const show = ph === 'open' || ph === 'closed', can = ph === 'open' && G.isOpen();
  predRowsEl.hidden = !show;
  PRED_STOCKS.forEach((st, i) => {
    const r = predRowEls[i], ref = show ? c.ref[st.s] : undefined;
    r.row.hidden = ref === undefined;
    if (ref === undefined) return;
    r.ref.textContent = '기준가 ' + refText(st.s, ref);
    r.up.disabled = r.down.disabled = !can;
    r.up.setAttribute('aria-pressed', String(picks[i] === 1));
    r.down.setAttribute('aria-pressed', String(picks[i] === -1));
  });
}

function renderShop(){
  const KORU = G.KORU, unsold = [];
  G.ITEMS.forEach((it, k) => {
    const { card, buy } = shopCardEls[k], have = G.owns(it.id);
    card.hidden = have;
    if (have) return;
    unsold.push(card);
    if (KORU.buying === it.id){ buy.textContent = '사는 중…'; buy.disabled = true; }
    else { buy.textContent = '사기'; buy.disabled = !KORU.known || !G.isOpen(); }   // too little 도토리 still says 사기
    buy.setAttribute('aria-label', it.name + ' ' + it.price + G.COIN + ' ' + buy.textContent);
  });
  shopAllEl.hidden = !KORU.known || unsold.length > 0;
  if (invPaged() && unsold.length > SHOP_PAGE){
    const pages = Math.ceil(unsold.length / SHOP_PAGE);
    shopPage = Math.max(0, Math.min(pages - 1, shopPage));
    const lo = shopPage * SHOP_PAGE, hi = lo + SHOP_PAGE;
    unsold.forEach((card, k) => { if (k < lo || k >= hi) card.hidden = true; });
    shopPager.hidden = false;
    shopPageNo.textContent = (shopPage + 1) + ' / ' + pages;
    shopPageNo.setAttribute('aria-label', '편의점 ' + pages + '쪽 중 ' + (shopPage + 1) + '쪽');
    shopPrev.disabled = shopPage === 0; shopNext.disabled = shopPage >= pages - 1;
  } else shopPager.hidden = true;
  shopCardsEl.classList.toggle('paged', invPaged());
}

function renderSlots(){
  const KORU = G.KORU, me = G.me, atShop = G.atShop;
  // shades (operator), the cap, what I bought (shop order), the tickets last
  const mine = (G.hostName ? [SHADES_ITEM] : []).concat(me.hat ? [HAT_ITEM] : [], G.ITEMS.filter(it => G.owns(it.id)), KORU.l > 0 ? [G.LOTTO_ITEM] : []);
  let first = 0, shown;
  if (invPaged()){
    const pages = Math.floor(mine.length / INV_PAGE) + 1;
    if (invGoto){ const k = mine.findIndex(it => it.kind === invGoto); if (k >= 0) invPage = Math.floor(k / INV_PAGE); }
    invPage = Math.max(0, Math.min(pages - 1, invPage));
    first = invPage * INV_PAGE; shown = INV_PAGE;
    addSlots(pages * INV_PAGE);
    invPager.hidden = atShop || pages < 2;
    invPageNo.textContent = (invPage + 1) + ' / ' + pages;
    invPageNo.setAttribute('aria-label', pages + '쪽 중 ' + (invPage + 1) + '쪽');
    invPrev.disabled = invPage === 0; invNext.disabled = invPage >= pages - 1;
  } else {
    const rows4 = Math.ceil(mine.length / 4) * 4;
    addSlots(rows4);
    shown = Math.max(INV_SLOTS, rows4);
    invPager.hidden = true;
  }
  invGoto = '';
  invGrid.classList.toggle('paged', invPaged());
  slotEls.forEach((b, k) => {
    b.hidden = k < first || k >= first + shown;
    const it = mine[k], kind = it ? it.kind : '';
    if (b.dataset.kind !== kind){   // rebuilt only when its content changes (keeps focus)
      b.dataset.kind = kind; b.textContent = '';
      if (it){
        const badge = it === G.LOTTO_ITEM ? mk('span', 'slot-count') : mk('span', 'slot-on', '착용');
        b.innerHTML = ITEM_ICON[it.kind];
        b.append(mk('span', 'slot-name', it.short || it.name), badge);
      }
    }
    const on = !!it && (it === HAT_ITEM ? !me.hatOff : it === SHADES_ITEM ? !me.shadesOff : G.myItem(it.slot) === it.id);
    b.className = 'inv-slot' + (it ? '' : ' empty') + (on ? ' on' : '') + (it && it.kind === newKind ? ' new' : '');
    b.disabled = !it;
    if (it === G.LOTTO_ITEM){   // not worn: a tap scratches one
      b.querySelector('.slot-count').textContent = '×' + KORU.l;
      b.removeAttribute('aria-pressed');
      b.setAttribute('aria-label', '접속 보상 티켓 ' + KORU.l + '장 · 누르면 한 장 긁어요');
      b.title = '접속 보상 티켓 ' + KORU.l + '장';
    } else if (it){
      b.setAttribute('aria-pressed', String(on));
      b.setAttribute('aria-label', it.name + (on ? ' 착용 중 · 누르면 벗어요' : ' · 누르면 착용해요'));
      b.title = it.name + (on ? ' (착용 중)' : '');
    } else {
      b.removeAttribute('aria-pressed'); b.setAttribute('aria-label', '빈 칸'); b.title = '';
    }
  });
}

function renderItems(){
  const KORU = G.KORU, atShop = G.atShop;
  koruBal.textContent = KORU.known ? KORU.b + G.COIN : '';
  // at the desk only the 편의점's cards; my squares wait for the 인벤토리 away from it
  invTitle.textContent = atShop ? '24시 편의점' : '인벤토리';
  shopSec.hidden = !atShop; invPanel.classList.toggle('at-shop', atShop);
  invGrid.hidden = atShop; invNote.hidden = atShop;
  renderShop();
  invNote.textContent = '객장에 ' + everyText() + ' 있을 때마다 접속 보상 티켓 1장(' + G.LOTTO_MAX + '장까지) · 긁으면 ' + G.LOTTO_PCT + '% 확률로 ' + G.LOTTO_WIN + G.COIN;
  renderSlots();
}

// 미니게임 is live (running border, red dot, "투표 중 m:ss") while a round takes picks, pulsing until I pick;
// my 도토리 button turns gold at the 편의점
function renderButtons(){
  const KORU = G.KORU, live = predPhase() === 'open', todo = live && !curPicks().some(v => v);
  gameBtn.classList.toggle('live', live); gameBtn.classList.toggle('hot', todo);
  gameTag.hidden = !live;
  gameTag.textContent = live ? '투표 중 ' + fmtLeft(pred.cur.until - srvNow()) : '';
  if (gameLive !== live){   // (label read out only when it changes)
    gameLive = live;
    gameBtn.setAttribute('aria-label', '미니게임: 30분 예측' + (live ? ' · 지금 투표 중' : ''));
  }
  koruNum.textContent = KORU.known ? String(KORU.b) : '–';
  koruBtn.classList.toggle('shop', G.atShop);
  koruBtn.setAttribute('aria-label', `내 ${G.COIN} ` + (KORU.known ? KORU.b + G.COIN : '') + (G.atShop ? ' · 편의점' : '') + ' · 인벤토리' + ringSays());
  koruBtn.title = `내 ${G.COIN} · 인벤토리` + ringSays();
}
function renderKoru(){
  renderButtons();
  if (!predPanel.hidden) renderPred();
  if (!invPanel.hidden) renderItems();
}

// ---- panels ----
// the 30분 예측: from 미니게임, or by itself when a round opens (auto: no focus, closes when the 3 minutes are up)
function openPred(auto){
  G.closeAvg(false); G.closeCoffee(false); closeConsult(false);
  if (!auto) closeInv(false);
  pred.auto = !!auto;
  predPanel.hidden = false; gameBtn.setAttribute('aria-expanded', 'true');
  renderKoru();
  G.dropHint();
  if (!auto) focusSoon(predPanel);
  askKoru();
}
function closePred(refocus){
  if (predPanel.hidden) return;
  predPanel.hidden = true; gameBtn.setAttribute('aria-expanded', 'false'); pred.auto = false;
  if (refocus) gameBtn.focus({ preventScroll: true });
}
// the 인벤토리: from my 도토리, or on reaching the shop's desk
function openInv(){
  if (!G.FEATURES.koru) return;
  G.closeAvg(false); G.closeCoffee(false); closePred(false); closeConsult(false);
  invPanel.hidden = false; koruBtn.setAttribute('aria-expanded', 'true');
  renderKoru();
  G.dropHint();
  focusSoon(invPanel);
  askKoru();   // fresh numbers (another tab may have bought something)
}
function closeInv(refocus){
  if (invPanel.hidden) return;
  invPanel.hidden = true; koruBtn.setAttribute('aria-expanded', 'false');
  if (refocus) koruBtn.focus({ preventScroll: true });
}
function closeKoruPanels(){ closePred(false); closeInv(false); closeConsult(false); }
// a round just opened (or I walked in during it): show the picks unless I'm busy elsewhere
function autoOpenPred(){
  if (!G.FEATURES.game) return;
  if (G.blocked || document.hidden || !predPanel.hidden || !invPanel.hidden || !G.avgPanel.hidden || !G.coffeePanel.hidden || !consultPanel.hidden) return;
  openPred(true);
}
function askKoru(){
  if (!G.isOpen() || Date.now() - lastKq < 2000) return;
  lastKq = Date.now(); send({ t: 'kq' });
}
function flipInv(d){ invPage += d; renderItems(); }
function flipShop(d){ shopPage += d; renderItems(); }
// a sideways swipe (≥ 40px) over the squares / cards turns the page (phones)
function swipeFlip(el, flip){
  let at = null;
  const opt = { passive: true };
  el.addEventListener('touchstart', e => {
    at = invPaged() && e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null;
  }, opt);
  el.addEventListener('touchend', e => {
    if (!at || !e.changedTouches.length) return;
    const t = e.changedTouches[0], dx = t.clientX - at.x, dy = t.clientY - at.y;
    at = null;
    if (Math.abs(dx) >= 40 && Math.abs(dx) > Math.abs(dy) * 1.5) flip(dx < 0 ? 1 : -1);
  }, opt);
  el.addEventListener('touchcancel', () => { at = null; }, opt);
}
const escCloses = (panel, close) => panel.addEventListener('keydown', e => { if (e.key === 'Escape'){ e.preventDefault(); close(true); } });

// ---- 후원 전용 창구 (donors and the operator): this round's 오른다/내린다 counts per stock ----
const canConsult = () => !!G.me.hat || !!G.hostName;
function cleanTally(m){
  const c = m && m.cur;
  const cur = c && typeof c === 'object' && [c.id, c.until, c.end].every(Number.isFinite) ? { id: c.id, until: c.until, end: c.end } : null;
  const n = {};
  if (cur && m.n && typeof m.n === 'object') for (const { s } of PRED_STOCKS){
    const v = m.n[s];
    if (Array.isArray(v) && v.length === 2 && v.every(x => Number.isInteger(x) && x >= 0)) n[s] = [v[0], v[1]];
  }
  return { cur, n };
}
const MORE_SAID = { up: '오른다가 많아요', down: '내린다가 많아요', even: '반반이에요' };
function renderConsult(){
  const r = consult.r, now = srvNow();
  const say = t => { if (consultText.textContent !== t) consultText.textContent = t; };   // live region: only on change
  consultRowsEl.hidden = true; consultNote.hidden = true; consultLeft.textContent = '';
  if (!r){
    say(consult.why ? '지금은 알아볼 수 없어요. 잠시 뒤에 다시 물어봐 주세요.' : G.isOpen() ? '알아보는 중이에요…' : '객장에 연결되면 알려 드려요.');
    return;
  }
  if (!r.cur){ say('지금은 예측 판이 없어요. 다음 예측은 ' + G.kstHM(nextRound()) + '에 열려요.'); return; }
  const open = now < r.cur.until;
  consultLeft.textContent = open ? fmtLeft(r.cur.until - now) + ' 남음' : '마감';
  say(open ? '이번 판에 지금까지 찍은 사람들이에요. 투표가 끝날 때까지 바뀌어요.'
    : now < r.cur.end ? '이번 판 투표는 끝났어요. ' + G.kstHM(r.cur.end) + '에 결과가 나와요.'
    : '이번 판은 끝났어요. 결과는 미니게임에서 볼 수 있어요.');
  consultRowsEl.hidden = false; consultNote.hidden = false;
  PRED_STOCKS.forEach((st, i) => {
    const e = consultRowEls[i], v = r.n[st.s];
    e.row.hidden = !v;
    if (!v) return;
    const t = v[0] + v[1], up = t ? Math.round(v[0] / t * 100) : 0;
    const more = !t ? '' : v[0] > v[1] ? 'up' : v[0] < v[1] ? 'down' : 'even', said = MORE_SAID[more] || '';
    e.v.textContent = said; e.v.className = 'cr-v' + (more ? ' ' + more : '');
    e.n.textContent = t ? t + '명' : '';
    e.bu.style.width = (t ? up : 0) + '%'; e.bd.style.width = (t ? 100 - up : 0) + '%';
    e.pct.classList.toggle('none', !t);
    e.pu.textContent = t ? '▲ 오른다 ' + up + '%' : '아직 찍은 사람이 없어요';
    e.pd.textContent = t ? '▼ 내린다 ' + (100 - up) + '%' : '';
    e.pu.classList.toggle('lo', more === 'down'); e.pd.classList.toggle('lo', more === 'up');   // the smaller side quieter
    e.row.setAttribute('aria-label', st.name + (t ? ' ' + t + '명, ' + said + ': 오른다 ' + up + '%, 내린다 ' + (100 - up) + '%' : ': 아직 찍은 사람이 없어요'));
  });
}
function askTally(){
  if (!G.isOpen() || !canConsult() || Date.now() - consult.asked < 1000) return;
  consult.asked = Date.now(); send({ t: 'tq' });
}
function openConsult(){
  if (!G.FEATURES.coffee){ if (G.openTip) G.openTip(); return; }   // (커피값 창구 꺼짐: 서버비 후원 카드)
  if (!canConsult()){ closeConsult(false); G.dropHint(); G.toast(CONSULT_ONLY); return; }
  G.closeAvg(false); G.closeCoffee(false); closePred(false); closeInv(false);
  consult.why = '';
  consultPanel.hidden = false;
  renderConsult(); askTally(); G.dropHint();
  focusSoon(consultPanel);
}
function closeConsult(refocus){
  if (consultPanel.hidden) return;
  consultPanel.hidden = true;
  if (refocus) G.canvas.focus({ preventScroll: true });
}
function onTally(m){ consult.r = cleanTally(m); consult.why = ''; if (!consultPanel.hidden) renderConsult(); }
function consultRefused(){ closeConsult(false); G.toast(CONSULT_ONLY); }
// no longer a donor/operator while it's open: it closes with the same words; still one: carries on
function consultRecheck(){
  if (consultPanel.hidden) return;
  if (!canConsult()) consultRefused();
  else { consult.why = ''; renderConsult(); askTally(); }
}
function onTallyRefused(m){
  if (m.why === 'slow') return;
  if (m.why === 'sup'){ if (!consultPanel.hidden) consultRefused(); return; }
  consult.why = typeof m.why === 'string' ? m.why : 'err';
  if (!consultPanel.hidden) renderConsult();
}

// ---- picking: one stock a round (another tap replaces it); sent after the last answer (room takes one / 0.25 s) ----
function retryVote(ms){ clearTimeout(voteT); voteT = later(() => { pred.sending = false; flushVotes(); }, ms); }
function pick(s, v){
  if (predPhase() !== 'open' || !G.isOpen()) return;
  const want = [0, 0, 0];
  want[PRED_STOCKS.findIndex(x => x.s === s)] = v;
  pred.want = want;
  renderKoru(); flushVotes();
}
function flushVotes(){
  if (pred.sending || !pred.want || !pred.cur || !G.isOpen()) return;
  const mine = pred.mine || [0, 0, 0], i = pred.want.findIndex(v => v);
  if (i < 0 || pred.want.every((v, k) => v === mine[k])){ pred.want = null; renderKoru(); return; }
  pred.sending = true;
  send({ t: 'v', r: pred.cur.id, s: PRED_STOCKS[i].s, v: pred.want[i] });
  retryVote(3000);   // no answer: once more
}
function onVoted(m){
  if (!pred.cur || m.r !== pred.cur.id) return;
  pred.mine = cleanPicks(m.p);
  retryVote(270);
  renderKoru();
}
const VX_TEXT = { closed: '투표 시간이 끝났어요', nodev: '이 브라우저에서는 예측할 수 없어요', bad: '지금은 찍을 수 없어요', err: '지금은 찍을 수 없어요. 잠시 뒤에 다시 해 주세요' };
function onVoteRefused(m){
  clearTimeout(voteT);
  const why = typeof m.why === 'string' ? m.why : 'err';
  if (why === 'slow'){ voteT = later(() => { pred.sending = false; flushVotes(); }, 300); return; }   // too quick: again
  pred.sending = false; pred.want = null;
  G.toast(G.hasOwn(VX_TEXT, why) ? VX_TEXT[why] : VX_TEXT.err);
  renderKoru();
}
// a round opened (everyone gets it)
function onPred(m){
  const c = cleanRound(m.cur);
  if (!c) return;
  if (!pred.cur || pred.cur.id !== c.id){ pred.mine = null; pred.want = null; pred.sending = false; }
  pred.cur = c;
  if (G.FEATURES.game) G.addLog({ note: 'pred', m: '30분 예측 시작! 3분 안에 한 종목을 골라 오를지 내릴지 찍어 주세요 (' + G.kstHM(c.end) + ' 결과)', t: Date.now() });
  autoOpenPred();
  renderKoru();
}
// a round's result (everyone; `mine` only if I picked: [won (0/1), my balance after, my picks])
function outMark(L, s){ const o = L.out ? L.out[s] : undefined; return o === 1 ? '▲' : o === -1 ? '▼' : o === 0 ? '보합' : '무효'; }
function onPres(m){
  const L = m.last, KORU = G.KORU, COIN = G.COIN;
  if (!L || typeof L !== 'object' || !Number.isFinite(L.id) || !Number.isFinite(L.end)) return;
  if (pred.cur && pred.cur.id === L.id){ pred.cur = null; pred.mine = null; pred.want = null; pred.sending = false; }
  const mine = Array.isArray(m.mine) && m.mine.length === 3 && Number.isInteger(m.mine[0]) ? m.mine : null;
  if (mine && Number.isInteger(mine[1])) KORU.b = Math.max(0, mine[1]);
  const shown = PRED_STOCKS.filter(st => L.ref && Number.isFinite(L.ref[st.s]));
  let line = G.kstHM(L.id) + '→' + G.kstHM(L.end) + ' 결과: ' + shown.map(st => st.short + ' ' + outMark(L, st.s)).join(' · ');
  if (mine) line += ' · 나 ' + (mine[0] > 0 ? '+' + mine[0] : '0') + COIN;
  if (G.FEATURES.game) G.addLog({ note: 'pred', m: line, t: Date.now() });
  if (mine){
    const picks = cleanPicks(mine[2]), right = [], wrong = [];
    PRED_STOCKS.forEach((st, i) => {
      if (!picks[i]) return;
      const o = L.out ? L.out[st.s] : undefined;
      if (o === picks[i]) right.push(st.short); else if (o === 1 || o === -1) wrong.push(st.short);
    });
    if (G.FEATURES.game) G.toast(mine[0] > 0 ? `예측 결과 +${mine[0]}${COIN}! (${right.join('·')} 맞힘)`
      : wrong.length ? '예측 결과: 이번엔 못 맞혔어요 (' + wrong.join('·') + ')' : '예측 결과: 보합이라 이번 판은 무효예요');
  }
  renderKoru();
}
function glowNew(kind){
  newKind = kind; clearTimeout(newT);
  newT = later(() => { newKind = ''; renderKoru(); }, 3400);
}
// my 도토리 and what I own (walking in, after buying, another tab of mine, kq)
function onKoru(m){
  const KORU = G.KORU, RING = G.RING, COIN = G.COIN;
  if (!Number.isInteger(m.b) || !Number.isInteger(m.i)) return;
  KORU.b = Math.max(0, m.b); KORU.i = m.i; KORU.known = true;
  if (Number.isInteger(m.l) && m.l >= 0) KORU.l = Math.min(G.LOTTO_MAX, m.l);
  // the room's count of my time towards the next ticket
  if (m.full && Number.isInteger(m.lp)){
    if (Number.isInteger(m.le) && m.le >= 1000) RING.every = m.le;
    setRing(m.lp); RING.asking = false;
  }
  // a 접속 보상 티켓 just given: it lands in the 인벤토리 (glowing), the ring restarts
  if (m.tk === 1){
    RING.asking = false; setRing(Number.isInteger(m.lp) ? m.lp : 0);
    glowNew('lotto');
    if (invPanel.hidden && KORU.l === 1) invGoto = 'lotto';   // its square just appeared
    if (G.FEATURES.koru) G.toast('접속 보상 티켓 1장을 받았어요! 인벤토리에서 누르면 긁어요');
  }
  // one just scratched: +n / 0 over my head
  if (Number.isInteger(m.won) && m.won >= 0){
    clearTimeout(scratchT); KORU.scratching = false;
    G.player.lotto(Math.min(99, m.won));
    srSay(m.won ? `접속 보상 티켓 당첨! ${m.won}${COIN}를 받았어요` : `접속 보상 티켓 꽝, 0${COIN}예요`);
  }
  if (m.full){
    const c = cleanRound(m.cur);
    if (c && (!pred.cur || c.id >= pred.cur.id)){
      if (!pred.cur || pred.cur.id !== c.id){ pred.want = null; pred.sending = false; }
      pred.cur = c; pred.mine = m.mine !== undefined ? cleanPicks(m.mine) : pred.mine;
    } else if (!c && pred.cur && srvNow() >= pred.cur.end){ pred.cur = null; pred.mine = null; pred.want = null; }
  }
  // what the shop took back (never bought): off for good
  let dropped = false;
  for (const f of G.WEAR) if (G.me.wear[f] && !G.owns(G.me.wear[f])){ G.me.wear[f] = 0; dropped = true; }
  if (dropped) G.saveMe();
  // just bought: lands in a square (glowing), tap to wear
  const bought = G.ITEMS.find(it => it.id === m.bought);
  if (bought){
    clearTimeout(buyT); KORU.buying = 0;
    glowNew(bought.kind);
    invGoto = bought.kind;
    G.toast(G.eul(bought.name) + ' 샀어요! 인벤토리에서 누르면 착용돼요');
  }
  if (Number.isInteger(m.got)) G.opNote(m.got > 0 ? `시험용 ${COIN} +${m.got} · 지금 ${KORU.b}${COIN}` : `시험용 ${COIN}는 ${KORU.b}${COIN}까지만 받을 수 있어요`);   // operator's /money
  if (Number.isInteger(m.gift) && m.gift > 0) G.toast(`시험용 ${COIN} +${m.gift}을 받았어요 · 지금 ${KORU.b}${COIN}`);   // operator's /money with my code
  G.wearMine();
  G.sendState(true);
  if (m.full && predPhase() === 'open' && !(pred.mine || []).some(v => v)) autoOpenPred();   // walked in during its 3 minutes
  renderKoru();
}
const BX_TEXT = { have: '이미 가지고 있어요', slow: '조금 천천히 눌러 주세요', nodev: '이 브라우저에서는 살 수 없어요', bad: '지금은 살 수 없어요', err: '지금은 살 수 없어요. 잠시 뒤에 다시 해 주세요' };
function takeBalance(m){
  if (Number.isInteger(m.b) && Number.isInteger(m.i)){ G.KORU.b = Math.max(0, m.b); G.KORU.i = m.i; }
}
function onBuyRefused(m){
  clearTimeout(buyT);
  G.KORU.buying = 0;
  takeBalance(m);
  const why = typeof m.why === 'string' ? m.why : 'err';
  G.toast(why === 'poor' ? `${G.COIN}가 부족해요` : G.hasOwn(BX_TEXT, why) ? BX_TEXT[why] : BX_TEXT.err);
  renderKoru();
}
const LX_TEXT = { none: '접속 보상 티켓이 없어요', slow: '조금 천천히 눌러 주세요', nodev: '이 브라우저에서는 접속 보상 티켓을 쓸 수 없어요',
  bad: '지금은 할 수 없어요', err: '지금은 할 수 없어요. 잠시 뒤에 다시 해 주세요' };
// early / full answer my ring's ask (ring set to the room's count, silent); the rest answer a scratch or the ask
function onLottoRefused(m){
  const KORU = G.KORU, RING = G.RING;
  const why = typeof m.why === 'string' ? m.why : 'err', wasScratch = KORU.scratching;
  clearTimeout(scratchT); KORU.scratching = false;
  takeBalance(m);
  if (Number.isInteger(m.l) && m.l >= 0) KORU.l = Math.min(G.LOTTO_MAX, m.l);
  if (why === 'early' || why === 'full'){ RING.asking = false; if (Number.isInteger(m.lp)) setRing(m.lp); }
  else {
    if (RING.asking){ RING.asking = false; RING.retry = performance.now() + 5000; }
    if (wasScratch || why === 'none') G.toast(G.hasOwn(LX_TEXT, why) ? LX_TEXT[why] : LX_TEXT.err);
  }
  renderKoru();
}
// a ticket square's tap
function scratchLotto(){
  const KORU = G.KORU;
  if (!G.isOpen() || !KORU.known || KORU.scratching || KORU.l < 1) return;
  KORU.scratching = true;
  send({ t: 'ls' });
  clearTimeout(scratchT); scratchT = later(() => { KORU.scratching = false; }, 6000);
}

// ---- 접속 보상 티켓 ring around my 도토리 button (frozen while I'm not in the 객장) ----
function ringNow(){ const R = G.RING; return Math.min(R.every, R.lp + (R.live ? performance.now() - R.at : 0)); }
function setRing(lp){
  const R = G.RING;
  R.lp = Math.max(0, Math.min(R.every, lp)); R.at = performance.now(); R.live = G.isOpen();
  drawRing();
}
function everyText(){ const e = G.RING.every; return e >= 60000 ? Math.round(e / 60000) + '분' : Math.round(e / 1000) + '초'; }
// " · 다음 접속 보상 티켓까지 4분" for the button's label
function ringSays(){
  if (!G.KORU.known) return '';
  if (G.KORU.l >= G.LOTTO_MAX) return ' · 접속 보상 티켓 ' + G.LOTTO_MAX + '장 (긁으면 다음 장을 받아요)';
  const left = G.RING.every - ringNow();
  return ' · 다음 접속 보상 티켓까지 ' + (left >= 60000 ? Math.ceil(left / 60000) + '분' : Math.max(0, Math.ceil(left / 1000)) + '초');
}
// the pill's outline as one path from the top middle, clockwise, 1px in from the outer edge
function sizeRing(){
  const w = koruBtn.offsetWidth, h = koruBtn.offsetHeight;
  if (w < 8 || h < 8) return;
  const r = (h - 2) / 2, x0 = 1 + r, x1 = Math.max(x0, w - 1 - r), cx = Math.min(x1, Math.max(x0, w / 2));
  const arc = `A${r} ${r} 0 0 1 `;
  koruRing.setAttribute('viewBox', `0 0 ${w} ${h}`);
  ringPath.setAttribute('d', `M${cx} 1H${x1}${arc}${x1} ${h - 1}H${x0}${arc}${x0} 1H${cx}`);
  ringLen = ringPath.getTotalLength ? ringPath.getTotalLength() : 0;
  ringShown = -1; drawRing();
}
// redrawn only when it grew a whole pixel
function drawRing(){
  if (!ringLen) return;
  const px = G.KORU.known ? Math.round(ringNow() / G.RING.every * ringLen) : 0;
  if (px === ringShown) return;
  ringShown = px;
  ringPath.style.strokeDasharray = px + ' ' + Math.ceil(ringLen + 1);
  ringPath.style.visibility = px > 0 ? '' : 'hidden';
}
// every 0.5 s: the ring, the minutes in the label, and asking for the ticket once full
function ringTick(){
  const R = G.RING, KORU = G.KORU;
  drawRing();
  const now = performance.now(), min = Math.ceil((R.every - ringNow()) / 60000);
  if (min !== ringMin){ ringMin = min; renderButtons(); }
  if (R.asking && now - R.askAt > 8000) R.asking = false;   // no answer: ask again
  if (R.live && G.isOpen() && KORU.known && !R.asking && KORU.l < G.LOTTO_MAX && ringNow() >= R.every && now >= R.retry){
    R.asking = true; R.askAt = now;
    send({ t: 'lq' });
  }
}
// screen readers (the number over the head is a picture); emptied first so the same words are read again
function srSay(text){ srNow.textContent = ''; clearTimeout(srNowT); srNowT = later(() => { srNow.textContent = text; }, 60); }

// a shop card's 사기 (only shown at the desk)
function buyItem(it){
  const KORU = G.KORU;
  if (G.owns(it.id)) return;
  if (!G.atShop){ G.toast('편의점(객장 뒤쪽 오른편 구석)에서 살 수 있어요'); return; }
  if (!G.isOpen() || !KORU.known || KORU.buying) return;
  if (KORU.b < it.price){ G.toast(`${G.COIN}가 부족해요`); return; }
  KORU.buying = it.id;
  send({ t: 'buy', i: it.id });
  clearTimeout(buyT); buyT = later(() => { KORU.buying = 0; renderKoru(); }, 6000);
  renderKoru();
}
// the countdown, the 3 minutes running out (an auto-opened panel goes a moment later), the 창구's refresh
function predTick(){
  const ph = predPhase();
  if (ph !== lastPh){
    lastPh = ph; renderKoru();
    if (ph === 'closed' && pred.auto) later(() => { if (pred.auto && predPhase() !== 'open') closePred(false); }, 1500);
  } else {
    if (ph === 'open') renderButtons();
    if (!predPanel.hidden && ph !== 'wait') renderPred();
  }
  if (!consultPanel.hidden){
    const c = consult.r && consult.r.cur, now = srvNow();
    const live = c && now < c.until + 4000, stale = pred.cur && (!c || c.id !== pred.cur.id);
    if (Date.now() - consult.asked > (live || stale ? 3000 : 10000)) askTally();
    renderConsult();
  }
}

Object.assign(G, {
  pred, srvNow, renderKoru, closePred, openInv, closeInv, closeKoruPanels, openConsult, closeConsult,
  onTally, consultRecheck, onTallyRefused, onVoted, onVoteRefused, onPred, onPres, onKoru, onBuyRefused, onLottoRefused, ringNow,
});

export function init(){
  G.srvSkew ??= 0;      // reassigned by f-net (welcome)
  G.atShop ??= false;   // reassigned by h-hud (near the shop's desk)

  gameBtn = $('#gameBtn'); gameTag = $('#gameTag'); predPanel = $('#predPanel'); predClose = $('#predClose');
  koruBtn = $('#koruBtn'); koruNum = $('#koruNum'); invPanel = $('#invPanel'); invClose = $('#invClose'); invNote = $('#invNote');
  predLeft = $('#predLeft'); predText = $('#predText'); predRowsEl = $('#predRows');
  koruBal = $('#koruBal'); invTitle = $('#invTitle'); shopSec = $('#shopSec'); shopCardsEl = $('#shopCards'); shopAllEl = $('#shopAll'); invGrid = $('#invGrid');
  invPager = $('#invPager'); invPrev = $('#invPrev'); invNext = $('#invNext'); invPageNo = $('#invPageNo');
  shopPager = $('#shopPager'); shopPrev = $('#shopPrev'); shopNext = $('#shopNext'); shopPageNo = $('#shopPageNo');
  invPhone = window.matchMedia ? matchMedia('(max-width:560px), (max-height:520px)') : null;
  G.predPanel = predPanel; G.invPanel = invPanel;

  predRowEls = PRED_STOCKS.map(buildPredRow);
  shopCardEls = G.ITEMS.map(buildShopCard);
  addSlots(INV_SLOTS);

  gameBtn.addEventListener('click', () => (predPanel.hidden ? openPred(false) : closePred(false)));
  if (!G.FEATURES.game) gameBtn.style.display = 'none';
  if (!G.FEATURES.koru) koruBtn.style.display = 'none';
  koruBtn.addEventListener('click', () => (invPanel.hidden ? openInv() : closeInv(false)));
  predClose.addEventListener('click', () => closePred(true));
  invClose.addEventListener('click', () => closeInv(true));
  invPrev.addEventListener('click', () => flipInv(-1));
  invNext.addEventListener('click', () => flipInv(1));
  shopPrev.addEventListener('click', () => flipShop(-1));
  shopNext.addEventListener('click', () => flipShop(1));
  swipeFlip(invGrid, flipInv);
  swipeFlip(shopCardsEl, flipShop);
  if (invPhone && invPhone.addEventListener) invPhone.addEventListener('change', () => renderItems());   // phone turned / window resized
  escCloses(predPanel, closePred);
  escCloses(invPanel, closeInv);
  document.addEventListener('pointerdown', e => {
    if (!predPanel.hidden && !predPanel.contains(e.target) && !gameBtn.contains(e.target)) closePred(false);
    if (!invPanel.hidden && !invPanel.contains(e.target) && !koruBtn.contains(e.target)) closeInv(false);
  });

  // 후원 전용 창구
  consultPanel = $('#consultPanel'); consultClose = $('#consultClose'); consultLeft = $('#consultLeft'); consultText = $('#consultText');
  consultRowsEl = $('#consultRows'); consultNote = $('#consultNote');
  G.consultPanel = consultPanel;
  consultRowEls = PRED_STOCKS.map(buildConsultRow);
  consultClose.addEventListener('click', () => closeConsult(true));
  escCloses(consultPanel, closeConsult);
  document.addEventListener('pointerdown', e => { if (!consultPanel.hidden && !consultPanel.contains(e.target)) closeConsult(false); });

  // ticket ring
  koruRing = $('#koruRing'); ringPath = koruRing.querySelector('path');
  if (window.ResizeObserver) new ResizeObserver(sizeRing).observe(koruBtn);
  addEventListener('resize', sizeRing);
  setInterval(ringTick, 500);
  srNow = $('#srNow');

  setInterval(predTick, 500);
  renderButtons();
}
