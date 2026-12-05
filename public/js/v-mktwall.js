// v-mktwall: 시장 한눈에, the wide screen left of 미장 (round the curve's end and on along the left wall; b-scene.js builds it).
//   1행 국내: [주요 지표: 코스피 · 코스닥 · 원/달러 · 원/100엔] [히트맵: 코스피 시가총액 상위 20, 전일 대비]
//   2행 해외: [주요 지표: 나스닥100 · S&P500 · VIX · 달러인덱스 · 금 · WTI] [히트맵: 미국 대형주, 24시간 대비]
// Each row's header carries that market's open state (t-hours.js). Data: the feed's krx + mkt (server/prices.mjs).
import { G } from './g.js';

const C = { bg: '#0f1115', card: '#181b21', line: 'rgba(255,255,255,0.08)', text: '#ffffff', sub: '#c3c8d0', dim: '#9aa0aa',
  up: '#ff4a3d', down: '#3d82ff', flat: '#9aa0aa', gold: '#e2c27e' };
const UI = () => G.UI;
const nf = (v, d) => (v == null || !isFinite(v) ? '—' : Number(v).toLocaleString('ko-KR', { minimumFractionDigits: d, maximumFractionDigits: d }));
const pctT = p => (p == null || !isFinite(p) ? '' : (p > 0 ? '+' : p < 0 ? '−' : '') + Math.abs(p).toFixed(2) + '%');
const colOf = p => (p == null ? C.flat : p > 0.005 ? C.up : p < -0.005 ? C.down : C.flat);
function heat(p){
  if (p == null || Math.abs(p) < 0.05) return '#3a3f4a';
  const a = Math.min(1, Math.abs(p) / 4), [lo, hi] = p > 0 ? [[96, 34, 36], [222, 54, 46]] : [[30, 44, 86], [52, 114, 234]];
  const m = lo.map((v, j) => Math.round(v + (hi[j] - v) * a));
  return `rgb(${m[0]},${m[1]},${m[2]})`;
}
// a binary treemap (biggest first, split by weight along the longer side)
function tree(items, x, y, w, h, out){
  if (!items.length) return;
  if (items.length === 1){ out.push({ ...items[0], x, y, w, h }); return; }
  const tot = items.reduce((s, i) => s + i.w, 0);
  let acc = 0, k = 0;
  while (k < items.length - 1 && acc + items[k].w < tot / 2){ acc += items[k].w; k++; }
  if (k === 0){ acc = items[0].w; k = 1; }
  const f = acc / tot, a = items.slice(0, k), b = items.slice(k);
  if (w >= h){ tree(a, x, y, w * f, h, out); tree(b, x + w * f, y, w * (1 - f), h, out); }
  else { tree(a, x, y, w, h * f, out); tree(b, x, y + h * f, w, h * (1 - f), out); }
}
function rr(x, X, Y, w, h, r){ x.beginPath(); if (x.roundRect) x.roundRect(X, Y, w, h, r); else x.rect(X, Y, w, h); }

function chip(x, X, cy, text, dot){
  x.font = `600 28px ${UI()}`; const w = x.measureText(text).width + 58;
  x.fillStyle = 'rgba(255,255,255,.06)'; x.strokeStyle = 'rgba(255,255,255,.14)'; x.lineWidth = 2;
  rr(x, X, cy - 24, w, 48, 24); x.fill(); x.stroke();
  x.fillStyle = dot; x.beginPath(); x.arc(X + 24, cy, 7, 0, Math.PI * 2); x.fill();
  x.fillStyle = C.text; x.textBaseline = 'middle'; x.textAlign = 'left'; x.fillText(text, X + 42, cy + 1);
  x.textBaseline = 'alphabetic';
  return w;
}
// indicator cards in `cols` columns inside (X, Y, W, H)
function cards(x, list, X, Y, W, H, cols){
  const rows = Math.ceil(list.length / cols), gap = 16, cw = (W - gap * (cols - 1)) / cols, ch = (H - gap * (rows - 1)) / rows;
  const big = Math.min(48, ch * 0.36), small = Math.min(30, ch * 0.22);
  list.forEach(([n, v, p, d], i) => {
    const cx = X + (i % cols) * (cw + gap), cy = Y + Math.floor(i / cols) * (ch + gap);
    x.fillStyle = C.card; rr(x, cx, cy, cw, ch, 14); x.fill();
    x.fillStyle = colOf(p); x.fillRect(cx, cy + 16, 6, ch - 32);
    x.textAlign = 'left'; x.fillStyle = C.sub; x.font = `500 ${small}px ${UI()}`; x.fillText(n, cx + 26, cy + ch * 0.36);
    x.fillStyle = C.text; x.font = `600 ${big}px ${UI()}`; x.fillText(nf(v, d), cx + 26, cy + ch * 0.78);
    x.fillStyle = colOf(p); x.font = `700 ${small}px ${UI()}`; x.textAlign = 'right'; x.fillText(pctT(p), cx + cw - 20, cy + ch * 0.36);
    x.textAlign = 'left';
  });
}
function heatmap(x, items, X, Y, W, H){
  if (!items || !items.length){
    x.fillStyle = C.card; rr(x, X, Y, W, H, 12); x.fill();
    x.fillStyle = C.dim; x.font = `500 32px ${UI()}`; x.textAlign = 'center'; x.fillText('시세 받는 중…', X + W / 2, Y + H / 2); x.textAlign = 'left';
    return;
  }
  const cells = []; tree(items.slice().sort((a, b) => b.w - a.w), X, Y, W, H, cells);
  for (const q of cells){
    x.fillStyle = heat(q.pct); x.fillRect(q.x + 2, q.y + 2, q.w - 4, q.h - 4);
    if (q.w < 64 || q.h < 40) continue;
    const fs = Math.max(16, Math.min(54, Math.min(q.w / 6.5, q.h / 3.2)));
    x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.font = `700 ${Math.round(fs)}px ${UI()}`;
    let name = q.n;
    if (x.measureText(name).width > q.w - 14){ while (name.length > 2 && x.measureText(name + '…').width > q.w - 14) name = name.slice(0, -1); name += '…'; }
    x.fillText(name, q.x + q.w / 2, q.y + q.h / 2 - fs * 0.45);
    x.font = `600 ${Math.round(fs * 0.82)}px ${UI()}`; x.fillText(pctT(q.pct), q.x + q.w / 2, q.y + q.h / 2 + fs * 0.62);
    x.textAlign = 'left'; x.textBaseline = 'alphabetic';
  }
}

function draw(){
  const W = G.mktWall.canvas.width, H = G.mktWall.canvas.height, x = G.mktWall.canvas.getContext('2d');
  const M = G.M || {}, krx = M.krx || {}, idx = krx.idx || {}, fx = krx.fx || {}, mkt = M.mkt || {}, ind = mkt.ind || {};
  const st = G.mktStatus ? G.mktStatus() : null;
  x.fillStyle = C.bg; x.fillRect(0, 0, W, H);
  // title bar
  x.textAlign = 'left'; x.fillStyle = C.text; x.font = `700 52px ${UI()}`; x.fillText('시장 한눈에', 48, 76);
  const now = new Date(Date.now() + 9 * 3600000), p2 = n => String(n).padStart(2, '0');
  x.textAlign = 'right'; x.fillStyle = C.sub; x.font = `500 30px ${UI()}`; x.fillText(`${p2(now.getUTCHours())}:${p2(now.getUTCMinutes())} KST`, W - 48, 74); x.textAlign = 'left';
  x.fillStyle = C.line; x.fillRect(0, 108, W, 2);
  const tall = H > W * 0.9, LW = tall ? W - 96 : 700, gap = 36, HX = 48 + LW + gap, HW = W - HX - 48, CH = 300;
  const row = (y0, h, title, key, name, note, list, cols, items) => {
    // header: 국내 · [● 국장 장중 · 15:30 마감] … note
    x.fillStyle = C.gold; x.font = `700 40px ${UI()}`; x.fillText(title, 48, y0 + 44);
    const tw = x.measureText(title).width;
    if (st) chip(x, 48 + tw + 22, y0 + 30, G.chipText(name, st[key]), G.MKT_COL[st[key].state]);
    x.textAlign = 'right'; x.fillStyle = C.dim; x.font = `500 26px ${UI()}`; x.fillText(note, W - 48, y0 + 42); x.textAlign = 'left';
    const top = y0 + 74, bh = h - 74;
    if (tall){ cards(x, list, 48, top, LW, CH, cols); heatmap(x, items, 48, top + CH + 22, W - 96, bh - CH - 22); }
    else { cards(x, list, 48, top, LW, bh, cols); heatmap(x, items, HX, top, HW, bh); }
  };
  const rowH = (H - 128 - 40) / 2;
  row(128, rowH, '국내', 'kr', '국장', '코스피 시가총액 상위 20 · 전일 대비', [
    ['코스피', idx.KOSPI && idx.KOSPI.v, idx.KOSPI && idx.KOSPI.pct, 2],
    ['코스닥', idx.KOSDAQ && idx.KOSDAQ.v, idx.KOSDAQ && idx.KOSDAQ.pct, 2],
    ['원/달러', fx.USD && fx.USD.v, fx.USD && fx.USD.pct, 1],
    ['원/100엔', fx.JPY && fx.JPY.v, fx.JPY && fx.JPY.pct, 2],
  ], 2, mkt.kr);
  x.fillStyle = C.line; x.fillRect(48, 128 + rowH + 18, W - 96, 2);
  const D = { XYZ100: 2, SP500: 2, VIX: 2, DXY: 2, GOLD: 1, CL: 2 };
  row(128 + rowH + 40, rowH, '해외', 'us', '미장', '미국 대형주 · 24시간 대비 (해외 추종 상품)',
    Object.keys(D).map(k => [ind[k] ? ind[k].n : k, ind[k] && ind[k].px, ind[k] && ind[k].pct, D[k]]), tall ? 3 : 2, mkt.us);
  G.mktWall.tex.needsUpdate = true;
}

let sig = '';
function tick(){
  if (!G.mktWall) return;
  const M = G.M || {}, st = G.mktStatus ? G.mktStatus() : {}, now = new Date();
  const s = [M.mktAt, JSON.stringify(M.krx && M.krx.idx), st.kr && st.kr.word + st.kr.next, st.us && st.us.word + st.us.next, now.getMinutes()].join('|');
  if (s === sig) return;
  sig = s; draw();
}
export function init(){
  if (!G.mktWall) return;
  draw();
  setInterval(tick, 5000);
  if (document.fonts) document.fonts.load(`700 52px ${G.UI}`, '시장 한눈에 국내 해외 코스피 코스닥 원/달러 나스닥100 달러인덱스 삼성전자 엔비디아').then(() => { sig = ''; tick(); }).catch(() => {});
}
