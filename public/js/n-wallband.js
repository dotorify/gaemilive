// 벽 시황띠: a blue LED band running all the way round the main room just under the ceiling (like the stock band round
// an exchange lobby), scrolling names over prices: indices, the big Korean names, US tech, commodities, FX, BTC. It takes
// over from the short ticker that sat over the board. Stocks show their 24 h change (삼성전자 / SK하이닉스 / KOSPI vs. the
// KRX close, like the board).
import { G } from './g.js';
const T = window.THREE;

const BAND = { y: 12.1, h: 1.0, inset: 0.36, r: 0.5, speed: 1.1 };   // centre height, height, off the walls, corner radius, m/s
const C = { bg0: '#1d2fa8', bg1: '#13207a', name: '#ffffff', up: '#ff7eb6', down: '#8fd0ff', flat: '#d9def7', line: 'rgba(160,190,255,.75)' };
const NAMES = {
  HYUNDAI: '현대차', XYZ100: '나스닥100', SP500: 'S&P500', JP225: '닛케이225', NVDA: '엔비디아', MU: '마이크론', TSM: 'TSMC', AVGO: '브로드컴',
  AMD: 'AMD', INTC: '인텔', ASML: 'ASML', SNDK: '샌디스크', AAPL: '애플', MSFT: '마이크로소프트', GOOGL: '알파벳', AMZN: '아마존', META: '메타',
  TSLA: '테슬라', SOFTBANK: '소프트뱅크', GOLD: '금', SILVER: '은', CL: 'WTI 원유',
};
const KRW = new Set(['HYUNDAI']);   // Korean names: shown in won

const fmt = (v, d) => v == null || !isFinite(v) ? '–' : v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
const st = { tex: null, canvas: null, page: 0, pages: 1, lastOff: 0, sig: '', R: 1, perim: 1, built: false, check: 0 };

// what the band says: [{ name, price, chg, pct }]
function items(){
  const out = [], M = G.M || {}, fx = M.usdt;
  const kp = G.kospiView && G.kospiView(), close = M.anchor && M.anchor.kospiClose;
  if (kp) out.push({ name: '코스피', price: fmt(kp.v, 2), chg: close ? kp.v - close : null, pct: kp.pct, d: 2 });
  const kq = M.krx && M.krx.idx && M.krx.idx.KOSDAQ;
  if (kq) out.push({ name: '코스닥', price: fmt(kq.v, 2), chg: kq.chg, pct: kq.pct, d: 2 });
  for (const s of G.STOCKS || []){ const v = G.view(s); if (v.p != null) out.push({ name: s.name, price: fmt(v.p, 0), chg: v.chg, pct: v.pct, d: 0 }); }
  const wall = M.wall || [];
  const byK = Object.fromEntries(wall.map(w => [w.k, w]));
  const add = k => {
    const w = byK[k]; if (!w) return;
    const krw = KRW.has(k) && fx, conv = v => krw ? Math.floor(v * fx / 100) * 100 : v;
    const px = conv(w.px), ref = w.ref ? conv(w.ref) : null, d = krw ? 0 : px >= 1000 ? 1 : 2;
    out.push({ name: NAMES[k] || k, price: (krw ? '' : '$') + fmt(px, d), chg: ref ? px - ref : null, pct: ref ? (px / ref - 1) * 100 : null, d });
  };
  add('HYUNDAI');
  if (G.SOXL){ const v = G.usView(G.SOXL); if (v.p != null) out.push({ name: 'SOXL', price: '$' + fmt(v.p, 2), chg: v.chg, pct: v.pct, d: 2 }); }
  ['XYZ100', 'SP500', 'JP225', 'NVDA', 'MU', 'TSM', 'AVGO', 'AMD', 'INTC', 'ASML', 'SNDK', 'AAPL', 'MSFT', 'GOOGL', 'AMZN', 'META', 'TSLA', 'SOFTBANK', 'GOLD', 'SILVER', 'CL'].forEach(add);
  const f = G.fxView && G.fxView(); if (f) out.push({ name: '원·달러', price: fmt(f.v, 1), chg: null, pct: f.pct, d: 1 });
  const b = G.btcView && G.btcView(); if (b) out.push({ name: '비트코인', price: '$' + fmt(b.v, 0), chg: null, pct: b.pct, d: 0 });
  return out;
}

// the look (one line, big, items packed close with a mark between them):
//  a: 나스닥식 블랙 LED (white names, red ▲ / blue ▼ changes)  b: 타임스퀘어식 앰버 도트 지퍼  c: 방송 크롤 (밝은 바탕, 색 칩)
const LOOK = (() => { const v = new URLSearchParams(location.search).get('band'); return v === 'b' || v === 'c' ? v : 'a'; })();
const LED = '"DotGothic16", ui-monospace, monospace';
const LOOKS = {
  a: { bg: ['#06080d', '#0a0e18'], dots: 0.10, rule: '#2f6bff', name: '#ffffff', price: '#dfe5f2', up: '#ff4d57', down: '#4d94ff', flat: '#c9c3b6', sep: 'rgba(90,130,255,.55)', sepCh: '●',
    nameF: H => `700 ${Math.round(H * 0.5)}px ${G.UI}`, priceF: H => `600 ${Math.round(H * 0.47)}px ${G.UI}`, chip: false },
  b: { bg: ['#020202', '#060504'], dots: 0.32, rule: '#3a2a10', name: '#ffb547', price: '#ffd27a', up: '#ff4d57', down: '#4d94ff', flat: '#ffd27a', sep: 'rgba(255,181,71,.6)', sepCh: '◆',
    nameF: H => `400 ${Math.round(H * 0.58)}px ${LED}`, priceF: H => `400 ${Math.round(H * 0.58)}px ${LED}`, chip: false },
  c: { bg: ['#fbf8f0', '#efe8d6'], dots: 0, rule: '#d6333d', name: '#14161b', price: '#2b2f38', up: '#d6333d', down: '#2f5bd8', flat: '#6b6f78', sep: 'rgba(20,22,27,.25)', sepCh: '|',
    nameF: H => `700 ${Math.round(H * 0.48)}px ${G.UI}`, priceF: H => `600 ${Math.round(H * 0.45)}px ${G.UI}`, chip: true },
};
// one page of the band: items one after another (the list again from the top if there is room), so it never looks empty
function drawPage(list, page){
  const c = st.canvas, x = c.getContext('2d'), W = c.width, H = c.height, L = LOOKS[LOOK];
  const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, L.bg[0]); g.addColorStop(1, L.bg[1]);
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  if (L.dots){ x.fillStyle = `rgba(0,0,0,${L.dots})`; for (let yy = 0; yy < H; yy += 4) x.fillRect(0, yy, W, 1); for (let xx = 0; xx < W; xx += 4) x.fillRect(xx, 0, 1, H); }
  x.fillStyle = L.rule; x.fillRect(0, 0, W, 3); x.fillRect(0, H - 3, W, 3);
  x.textBaseline = 'middle'; x.textAlign = 'left';
  if (!list.length){ x.fillStyle = L.name; x.font = L.nameF(H); x.fillText('시세를 불러오는 중', 40, H / 2); st.tex.needsUpdate = true; return; }
  const nameF = L.nameF(H), priceF = L.priceF(H), gap = H * 0.28, sepW = H * 0.9;
  const chgTxt = it => `${arrow(it.chg ?? it.pct)}${it.pct == null ? '' : fmt(Math.abs(it.pct), 2) + '%'}`;
  const widthOf = it => {
    x.font = nameF; const a = x.measureText(it.name).width;
    x.font = priceF; const b = x.measureText(it.price).width, cTxt = chgTxt(it), cw = cTxt ? x.measureText(cTxt).width + (L.chip ? H * 0.36 : 0) : 0;
    return a + gap + b + (cw ? gap + cw : 0) + sepW;
  };
  // fill the canvas starting at this page's first item; pages move on through the list
  const seq = []; let w = 0, k = (page * 7) % list.length;
  for (let n = 0; n < 400; n++){
    const it = list[(k + n) % list.length], iw = widthOf(it);
    if (w + iw > W) break;
    seq.push([it, iw]); w += iw;
  }
  st.pages = list.length;
  const extra = (W - w) / Math.max(1, seq.length);
  let px = 0;
  for (const [it, iw] of seq){
    let cx = px + sepW / 2 + extra / 2;
    const dir = it.chg ?? it.pct, col = dir > 0 ? L.up : dir < 0 ? L.down : L.flat;
    x.font = nameF; x.fillStyle = L.name; x.fillText(it.name, cx, H * 0.53); cx += x.measureText(it.name).width + gap;
    x.font = priceF; x.fillStyle = L.price; x.fillText(it.price, cx, H * 0.53); cx += x.measureText(it.price).width + gap;
    const cTxt = chgTxt(it);
    if (cTxt){
      const cw = x.measureText(cTxt).width;
      if (L.chip){
        x.fillStyle = col; const ph = H * 0.62, pw = cw + H * 0.36;
        x.beginPath(); x.roundRect ? x.roundRect(cx, (H - ph) / 2, pw, ph, ph * 0.22) : x.rect(cx, (H - ph) / 2, pw, ph); x.fill();
        x.fillStyle = '#ffffff'; x.fillText(cTxt, cx + H * 0.18, H * 0.53);
      } else { x.fillStyle = col; x.fillText(cTxt, cx, H * 0.53); }
    }
    px += iw + extra;
  }
  // the marks between items, on each boundary (the one at the end also at 0: the texture repeats)
  x.font = `700 ${Math.round(H * (L.sepCh === '|' ? 0.5 : 0.26))}px ${G.UI}`; x.fillStyle = L.sep; x.textAlign = 'center';
  let bx = 0;
  for (const [, iw] of seq){ x.fillText(L.sepCh, bx, H * 0.53); bx += iw + extra; }
  x.fillText(L.sepCh, W, H * 0.53);
  x.textAlign = 'left';
  st.tex.needsUpdate = true;
}
const arrow = v => v > 0 ? '▲' : v < 0 ? '▼' : '';

// the loop round the room, walked so the text reads left to right from inside: the curved front wall left to right,
// the right wall +z, the back -x, the left wall -z. d: how far in from the walls; r: the back corners' rounding
function loopGeometry(d, r, y0, y1){
  const { ROOM, ARC } = G, x0 = ROOM.x0 + d, x1 = ROOM.x1 - d, z1 = ROOM.z1 - d, R = ARC.r - d, pts = [], seg = 8;
  const arcN = 96;
  for (let i = 0; i <= arcN; i++){ const a = -Math.PI / 2 + Math.PI * i / arcN; pts.push({ x: ARC.cx + R * Math.sin(a), z: ARC.cz - R * Math.cos(a) }); }
  const corners = [
    { cx: x1 - r, cz: z1 - r, a0: 0 },              // back-right
    { cx: x0 + r, cz: z1 - r, a0: Math.PI / 2 },    // back-left
  ];
  for (const c of corners) for (let i = 0; i <= seg; i++){ const a = c.a0 + (Math.PI / 2) * (i / seg); pts.push({ x: c.cx + Math.cos(a) * r, z: c.cz + Math.sin(a) * r }); }
  pts.push({ ...pts[0] });
  let s = 0; pts.forEach((p, i) => { if (i) s += Math.hypot(p.x - pts[i - 1].x, p.z - pts[i - 1].z); p.s = s; });
  const pos = [], uv = [], idx = [];
  pts.forEach((p, i) => {
    pos.push(p.x, y0, p.z, p.x, y1, p.z); uv.push(p.s / s, 0, p.s / s, 1);
    if (i){ const a = (i - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  });
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return { g, perim: s };
}

function build(){
  const { ROOM } = G, I = BAND.inset, y0 = BAND.y - BAND.h / 2, y1 = BAND.y + BAND.h / 2;
  const maxW = Math.min(8192, (G.renderer && G.renderer.capabilities.maxTextureSize) || 4096);
  st.canvas = document.createElement('canvas'); st.canvas.width = maxW; st.canvas.height = 128;
  st.tex = G.canvasTex(st.canvas, true);
  st.tex.wrapT = T.ClampToEdgeWrapping;
  const loop = loopGeometry(I, BAND.r, y0, y1);
  st.perim = loop.perim;
  const segLen = maxW / 128 * BAND.h;                       // metres one canvas covers at true proportions
  st.R = Math.max(1, Math.round(st.perim / segLen));      // a whole number of repeats round the loop (no seam)
  st.tex.repeat.set(st.R, 1);
  const band = new T.Mesh(loop.g, new T.MeshBasicMaterial({ map: st.tex, side: T.DoubleSide, toneMapped: false, fog: false }));   // (no fog: it reads across the room)
  G.scene.add(band);
  // a dark housing behind it and thin metal lips above and below
  const back = loopGeometry(I - 0.06, BAND.r + 0.06, y0 - 0.08, y1 + 0.08);
  G.scene.add(new T.Mesh(back.g, new T.MeshStandardMaterial({ color: '#0b0e18', roughness: 0.6, metalness: 0.4, side: T.DoubleSide })));
  const lip = new T.MeshStandardMaterial({ color: '#8f9bb8', roughness: 0.35, metalness: 0.7, side: T.DoubleSide });
  for (const [ya, yb] of [[y0 - 0.08, y0 - 0.02], [y1 + 0.02, y1 + 0.08]]){
    const l = loopGeometry(I - 0.01, BAND.r + 0.01, ya, yb);
    G.scene.add(new T.Mesh(l.g, lip));
  }
  // the short ticker over the board is replaced by the band
  (G.tickerMeshes || []).forEach(m => { m.visible = false; });
  st.built = true;
}

function wallUpdate(dt, now){
  if (!st.built) return;
  // scroll: content moves leftward along the loop at BAND.speed m/s
  const du = dt * (G.reduceMotion ? 0.3 : 1) * BAND.speed * st.R / st.perim;
  const before = st.tex.offset.x;
  st.tex.offset.x = (before + du) % 1;
  const wrapped = st.tex.offset.x < before;
  if (now - st.check > 5000 || wrapped){
    st.check = now;
    const list = items(), sig = list.map(i => i.name + i.price).join('|');
    if (wrapped && st.pages > 1) st.page = (st.page + 1) % st.pages;   // the next names once a page has gone round
    if (sig !== st.sig || wrapped){ st.sig = sig; drawPage(list, st.page); }
  }
}

Object.assign(G, { wallUpdate });

export function init(){
  build();
  drawPage(items(), 0);
  if (document.fonts) document.fonts.load(`700 60px ${G.UI}`, Object.values(NAMES).join(' ') + ' 코스피 코스닥 삼성전자 SK하이닉스 SOXL 원·달러 비트코인 0123456789$.,%▲▼')
    .then(() => { st.sig = ''; st.check = 0; }).catch(() => {});
}
