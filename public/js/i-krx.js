// 시황룸 천장 조형물 (Korea Exchange lobby style): a big rounded-rectangle LED ring hanging from the ceiling with KOSPI /
// KOSDAQ, and two thinner ribbon rings under it, a little offset and tilted like a loose spiral: the slogan, and the
// posted FX rates with flags. Everything is drawn on canvases wrapped round the rings' outer walls.
import { G } from './g.js';
import { toWorld, L as STUDIO_L, STUDIO_OPEN } from './studio.js';
const T = window.THREE;

// ring shapes: half width (x), half depth (z), corner radius, height, wall thickness
const MAIN = { hx: 6.2, hz: 2.7, r: 2.2, y0: 9.3, y1: 12.3, th: 0.3 };
const RIBBONS = [
  { key: 'slogan', hx: 5.7, hz: 2.55, r: 2.0, yc: 8.62, h: 0.62, th: 0.12, dx: -0.55, dz: 0.35, ry: 0.07, rz: 0.035, rx: 0.0, speed: 0.006 },
  { key: 'fx', hx: 5.35, hz: 2.4, r: 1.9, yc: 7.78, h: 0.62, th: 0.12, dx: 0.6, dz: -0.2, ry: -0.06, rz: -0.03, rx: 0.02, speed: 0.008 },
];
const COLS = { up: '#ff8a65', down: '#6aa8ff', flat: '#e9e6df', teal: '#3fd0d4', navy: '#13206a', navyDark: '#0c1550', bezel: '#2f63e0' };

const st = { built: false, main: null, mainTex: null, mainCanvas: null, mainSig: '', ribbons: [], fxSig: '', lastCheck: 0, fontsDirty: false };

// ---- geometry -------------------------------------------------------------------------------------------------
// a rounded rectangle in the XZ plane, walked so text reads left→right from outside: along +z going +x, then
// along +x going -z, and so on. Returns points with outward normals and arc length s (closed: last = first)
function roundRect(hx, hz, r, perCorner = 18){
  const pts = [];
  const sx = hx - r, sz = hz - r;
  const corners = [   // corner centres in walking order with their start angles (atan2(z, x))
    { cx: sx, cz: sz, a0: Math.PI / 2 },
    { cx: sx, cz: -sz, a0: 0 },
    { cx: -sx, cz: -sz, a0: -Math.PI / 2 },
    { cx: -sx, cz: sz, a0: -Math.PI },
  ];
  // start at the left end of the front (+z) straight
  pts.push({ x: -sx, z: hz, nx: 0, nz: 1 });
  for (const c of corners){
    for (let i = 0; i <= perCorner; i++){
      const a = c.a0 - (Math.PI / 2) * (i / perCorner);   // clockwise in (x, z) = the walking direction
      pts.push({ x: c.cx + Math.cos(a) * r, z: c.cz + Math.sin(a) * r, nx: Math.cos(a), nz: Math.sin(a) });
    }
  }
  pts.push({ ...pts[0] });
  let s = 0;
  pts.forEach((p, i) => { if (i) s += Math.hypot(p.x - pts[i - 1].x, p.z - pts[i - 1].z); p.s = s; });
  return { pts, len: s, front: sx, back: 3 * sx + Math.PI * r + 2 * sz, sx, sz, r };
}

// one wall (outer or inner) as a strip of quads with uv u along the path, v up
function wallGeo(path, y0, y1, inset, flipV){
  const { pts, len } = path, pos = [], uv = [], nor = [], idx = [];
  pts.forEach((p, i) => {
    const x = p.x - p.nx * inset, z = p.z - p.nz * inset, u = p.s / len, sgn = inset > 0 ? -1 : 1;
    pos.push(x, y0, z, x, y1, z);
    uv.push(u, flipV ? 1 : 0, u, flipV ? 0 : 1);
    nor.push(p.nx * sgn, 0, p.nz * sgn, p.nx * sgn, 0, p.nz * sgn);
    if (i){ const a = (i - 1) * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  });
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}
// a flat cap (top or bottom) between the outer wall and the inner wall
function capGeo(path, y, inset, up){
  const { pts } = path, pos = [], nor = [], idx = [];
  pts.forEach((p, i) => {
    pos.push(p.x, y, p.z, p.x - p.nx * inset, y, p.z - p.nz * inset);
    nor.push(0, up ? 1 : -1, 0, 0, up ? 1 : -1, 0);
    if (i){ const a = (i - 1) * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  });
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  return g;
}
// a ring: LED outer wall + a shell (inner wall, top and bottom caps)
function makeRing(path, y0, y1, th, screenTex, shell){
  const grp = new T.Group();
  const screen = new T.Mesh(wallGeo(path, y0, y1, 0), new T.MeshBasicMaterial({ map: screenTex, side: T.DoubleSide }));
  grp.add(screen);
  const inner = new T.Mesh(wallGeo(path, y0, y1, th), new T.MeshStandardMaterial({ color: shell.inner, roughness: 0.55, metalness: 0.25, side: T.DoubleSide }));
  const top = new T.Mesh(capGeo(path, y1, th, true), new T.MeshStandardMaterial({ color: shell.top, roughness: 0.6, metalness: 0.3, side: T.DoubleSide }));
  const bottom = new T.Mesh(capGeo(path, y0, th, false), new T.MeshStandardMaterial({ color: shell.bottom, roughness: 0.4, metalness: 0.35, side: T.DoubleSide }));
  grp.add(inner, top, bottom);
  return grp;
}
function cable(a, b){
  const d = new T.Vector3().subVectors(b, a), len = d.length();
  const m = new T.Mesh(new T.CylinderGeometry(0.012, 0.012, len, 5), cableMat || (cableMat = new T.MeshStandardMaterial({ color: '#3a3d44', roughness: 0.6, metalness: 0.5 })));
  m.position.copy(a).addScaledVector(d, 0.5);
  m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize());
  return m;
}
let cableMat = null;
// a point on a ring's path (local), by arc fraction
function pointAt(path, f){
  const target = f * path.len, pts = path.pts;
  for (let i = 1; i < pts.length; i++) if (pts[i].s >= target){
    const a = pts[i - 1], b = pts[i], k = (target - a.s) / Math.max(1e-6, b.s - a.s);
    return { x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k };
  }
  return { x: pts[0].x, z: pts[0].z };
}

// ---- drawing helpers ------------------------------------------------------------------------------------------
const font = (w, px) => `${w} ${px}px ${G.UI}`;
const fmt = (v, d) => v == null ? '–' : v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
const dirCol = d => d > 0 ? COLS.up : d < 0 ? COLS.down : COLS.flat;
function signed(v, d){ return v == null ? '' : (v > 0 ? '+' : v < 0 ? '−' : '') + fmt(Math.abs(v), d); }

// our own mark: a teal rising swoosh in a ring, then the wordmark
function drawMark(x, cx, cy, h){
  x.save();
  x.strokeStyle = COLS.teal; x.lineWidth = h * 0.12; x.lineCap = 'round'; x.lineJoin = 'round';
  x.beginPath(); x.arc(cx, cy, h * 0.42, Math.PI * 0.15, Math.PI * 1.85); x.stroke();
  x.beginPath(); x.moveTo(cx - h * 0.22, cy + h * 0.14); x.lineTo(cx - h * 0.03, cy - h * 0.04); x.lineTo(cx + h * 0.08, cy + h * 0.06); x.lineTo(cx + h * 0.36, cy - h * 0.24); x.stroke();
  x.beginPath(); x.moveTo(cx + h * 0.2, cy - h * 0.25); x.lineTo(cx + h * 0.37, cy - h * 0.25); x.lineTo(cx + h * 0.37, cy - h * 0.08); x.stroke();
  x.restore();
}
function drawLogo(x, left, cy, h){
  drawMark(x, left + h * 0.5, cy, h);
  x.fillStyle = COLS.teal; x.textBaseline = 'middle'; x.textAlign = 'left';
  x.font = font(700, Math.round(h * 0.62));
  const name = `${G.BRAND} 거래소`;
  x.fillText(name, left + h * 1.12, cy - h * 0.12);
  x.font = font(600, Math.round(h * 0.26));
  x.fillText('GAEMI LIVE EXCHANGE', left + h * 1.14, cy + h * 0.38);
  return h * 1.12 + Math.max(x.measureText('GAEMI LIVE EXCHANGE').width, (x.font = font(700, Math.round(h * 0.62)), x.measureText(name).width));
}

// ---- main ring screen -----------------------------------------------------------------------------------------
function kstStamp(){
  const d = new Date(Date.now() + 9 * 3600 * 1000);
  const p = n => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}년${p(d.getUTCMonth() + 1)}월${p(d.getUTCDate())}일 ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`;
}
function indexData(){
  const krx = (G.M && G.M.krx && G.M.krx.idx) || {};
  const out = {};
  // KOSPI: the live estimate (from the KOSPI200 perp) the ticker uses; Naver's figure when that isn't there
  const kv = G.kospiView && G.kospiView(), close = G.M && G.M.anchor && G.M.anchor.kospiClose;
  const nk = krx.KOSPI;
  if (nk && nk.open) out.KOSPI = { v: nk.v, chg: nk.chg, tag: '' };
  else if (kv && close) out.KOSPI = { v: kv.v, chg: kv.v - close, tag: '추정' };
  else if (nk) out.KOSPI = { v: nk.v, chg: nk.chg, tag: '종가' };
  const nq = krx.KOSDAQ;
  if (nq) out.KOSDAQ = { v: nq.v, chg: nq.chg, tag: nq.open ? '' : '종가' };
  return out;
}
function mainSignature(){
  const d = indexData();
  const ms = G.mktStatus && G.mktStatus().kr;
  return (ms ? ms.word : '') + kstStamp() + '|' + ['KOSPI', 'KOSDAQ'].map(k => d[k] ? fmt(d[k].v, 2) + signed(d[k].chg, 2) + d[k].tag : '-').join('|') + '|' + G.BRAND;
}
function drawFace(x, cx, faceW, H, data, stamp){
  const left = cx - faceW / 2, right = cx + faceW / 2;
  // top row: the mark at the left, the date and time at the right
  drawLogo(x, left + 40, H * 0.13, H * 0.15);
  x.fillStyle = '#f2f2f2'; x.font = font(600, Math.round(H * 0.085)); x.textAlign = 'right'; x.textBaseline = 'middle';
  x.fillText(stamp, right - 40, H * 0.12);
  // two columns: label, value, (change)
  ['KOSPI', 'KOSDAQ'].forEach((k, i) => {
    const colX = cx + (i ? 1 : -1) * faceW * 0.235, it = data[k];
    x.textAlign = 'center'; x.textBaseline = 'alphabetic';
    x.fillStyle = '#f4f4f4'; x.font = font(700, Math.round(H * 0.15));
    x.fillText(k, colX, H * 0.39);
    if (it && it.tag){
      const lw = x.measureText(k).width;
      x.font = font(600, Math.round(H * 0.058)); x.fillStyle = 'rgba(236,231,220,.6)'; x.textAlign = 'left';
      x.fillText(it.tag, colX + lw / 2 + 14, H * 0.39);
      x.textAlign = 'center';
    }
    const col = it ? dirCol(it.chg) : COLS.flat;
    x.fillStyle = col; x.font = font(600, Math.round(H * 0.215));
    x.fillText(it ? fmt(it.v, 2) : '—', colX, H * 0.64);
    x.font = font(500, Math.round(H * 0.17));
    x.fillText(it && it.chg != null ? `(${signed(it.chg, 2)})` : '', colX, H * 0.86);
  });
}
function drawMain(){
  const c = st.mainCanvas, x = c.getContext('2d'), W = c.width, H = c.height, path = st.mainPath, pxu = W / path.len;
  const g = x.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#0b0e16'); g.addColorStop(1, '#090b11');
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  // faint LED rows
  x.fillStyle = 'rgba(255,255,255,0.018)';
  for (let y = 0; y < H; y += 4) x.fillRect(0, y, W, 1);
  const data = indexData(), ms = G.mktStatus && G.mktStatus().kr, stamp = (ms ? (ms.state === 'closed' ? '장 마감  ' : '● ' + ms.word + '  ') : '') + kstStamp();
  const faceW = (2 * path.sx + Math.PI * path.r * 0.35) * pxu;   // the straight plus a bit of each corner
  drawFace(x, path.front * pxu, faceW, H, data, stamp);   // toward the back of the room (the benches)
  drawFace(x, path.back * pxu, faceW, H, data, stamp);    // toward the board
  // the short sides: just the mark, centred
  const sideA = (2 * path.sx + Math.PI * path.r / 2 + path.sz) * pxu, sideB = sideA + (Math.PI * path.r + 2 * path.sx + 2 * path.sz) * pxu;
  for (const sx of [sideA, sideB]){
    const h = H * 0.2;
    x.font = font(700, Math.round(h * 0.62));
    const w = h * 1.12 + x.measureText(`${G.BRAND} 거래소`).width;
    drawLogo(x, sx - w / 2, H * 0.5, h);
  }
  // the bezel: a thin blue line along the top and bottom edges
  x.fillStyle = COLS.bezel; x.fillRect(0, 0, W, 5); x.fillRect(0, H - 5, W, 5);
  st.mainTex.needsUpdate = true;
}

// ---- ribbons --------------------------------------------------------------------------------------------------
function flag(x, code, cx, cy, h){
  const w = h * 1.5, l = cx - w / 2, t = cy - h / 2;
  x.save();
  x.beginPath(); x.rect(l, t, w, h); x.clip();
  if (code === 'USD'){
    for (let i = 0; i < 13; i++){ x.fillStyle = i % 2 ? '#ffffff' : '#c8102e'; x.fillRect(l, t + i * h / 13, w, h / 13 + 0.5); }
    x.fillStyle = '#0a3161'; x.fillRect(l, t, w * 0.4, h * 7 / 13);
    x.fillStyle = '#fff';
    for (let r = 0; r < 4; r++) for (let q = 0; q < 5; q++){ x.beginPath(); x.arc(l + w * 0.04 + q * w * 0.078, t + h * 0.06 + r * h * 0.12, h * 0.022, 0, Math.PI * 2); x.fill(); }
  } else if (code === 'EUR'){
    x.fillStyle = '#003399'; x.fillRect(l, t, w, h);
    x.fillStyle = '#ffcc00';
    for (let i = 0; i < 12; i++){ const a = i / 12 * Math.PI * 2; x.beginPath(); x.arc(cx + Math.cos(a) * h * 0.32, cy + Math.sin(a) * h * 0.32, h * 0.045, 0, Math.PI * 2); x.fill(); }
  } else if (code === 'JPY'){
    x.fillStyle = '#ffffff'; x.fillRect(l, t, w, h);
    x.fillStyle = '#bc002d'; x.beginPath(); x.arc(cx, cy, h * 0.3, 0, Math.PI * 2); x.fill();
  } else if (code === 'CNY'){
    x.fillStyle = '#de2910'; x.fillRect(l, t, w, h);
    x.fillStyle = '#ffde00'; star(x, l + w * 0.17, t + h * 0.27, h * 0.16);
    [[0.33, 0.1], [0.4, 0.2], [0.4, 0.35], [0.33, 0.45]].forEach(([a, b]) => star(x, l + w * a, t + h * b, h * 0.05));
  }
  x.restore();
  x.strokeStyle = 'rgba(255,255,255,.35)'; x.lineWidth = 1.5; x.strokeRect(l, t, w, h);
  return w;
}
function star(x, cx, cy, r){
  x.beginPath();
  for (let i = 0; i < 10; i++){ const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.42 : r; x.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); }
  x.closePath(); x.fill();
}
// draws a run of items (each {w, draw(x0)}) end to end so it tiles seamlessly round the ring
function tile(x, W, items, gap){
  if (!items.length) return;
  const one = items.reduce((a, it) => a + it.w + gap, 0);
  const reps = Math.max(1, Math.floor(W / one));
  const extra = (W - reps * one) / (reps * items.length);
  let px = 0;
  for (let r = 0; r < reps; r++) for (const it of items){ it.draw(px + gap / 2 + extra / 2); px += it.w + gap + extra; }
}
function ribbonBg(x, W, H){
  const g = x.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, COLS.navy); g.addColorStop(1, COLS.navyDark);
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  x.fillStyle = 'rgba(120,160,255,.55)'; x.fillRect(0, 0, W, 3); x.fillRect(0, H - 3, W, 3);
}
function drawSlogan(rb){
  const c = rb.canvas, x = c.getContext('2d'), W = c.width, H = c.height;
  ribbonBg(x, W, H);
  const text = 'A Trading Floor where Every Ant Watches Together';
  x.font = font(500, Math.round(H * 0.5));
  const tw = x.measureText(text).width;
  x.font = font(700, Math.round(H * 0.42));
  const lw = H * 0.62 * 1.12 + x.measureText(`${G.BRAND} 거래소`).width;
  tile(x, W, [{ w: tw + 60 + lw, draw: x0 => {
    x.fillStyle = '#f3f5ff'; x.textAlign = 'left'; x.textBaseline = 'middle'; x.font = font(500, Math.round(H * 0.5));
    x.fillText(text, x0, H * 0.53);
    const lh = H * 0.62;
    drawMark(x, x0 + tw + 60 + lh * 0.5, H * 0.5, lh);
    x.fillStyle = '#f3f5ff'; x.font = font(700, Math.round(H * 0.42)); x.textBaseline = 'middle';
    x.fillText(`${G.BRAND} 거래소`, x0 + tw + 60 + lh * 1.12, H * 0.53);
  } }], 220);
  rb.tex.needsUpdate = true;
}
const FX_NAMES = { USD: '미국 USD', EUR: '유럽연합 EUR', JPY: '일본 JPY(100)', CNY: '중국 CNY' };
function fxSignature(){
  const fx = (G.M && G.M.krx && G.M.krx.fx) || {};
  return Object.keys(FX_NAMES).map(k => fx[k] ? fx[k].v + '/' + fx[k].chg : '-').join('|');
}
function drawFx(rb){
  const c = rb.canvas, x = c.getContext('2d'), W = c.width, H = c.height;
  ribbonBg(x, W, H);
  const fx = (G.M && G.M.krx && G.M.krx.fx) || {};
  const fs = Math.round(H * 0.46), fh = H * 0.42;
  const items = Object.keys(FX_NAMES).map(k => {
    const it = fx[k], label = `${FX_NAMES[k]} - 원화`;
    const val = it ? fmt(it.v, 2) : '—';
    const chg = it && it.chg != null ? `(${it.chg > 0 ? '▲' : it.chg < 0 ? '▼' : '-'}${fmt(Math.abs(it.chg), 2)})` : '';
    x.font = font(500, fs);
    const lw = x.measureText(label).width, vw = x.measureText(' ' + val).width, cw = x.measureText(chg).width;
    return { w: fh * 1.5 + 18 + lw + 26 + vw + cw, draw: x0 => {
      flag(x, k, x0 + fh * 0.75, H * 0.5, fh);
      x.textAlign = 'left'; x.textBaseline = 'middle'; x.font = font(500, fs);
      let px = x0 + fh * 1.5 + 18;
      x.fillStyle = '#f3f5ff'; x.fillText(label, px, H * 0.53); px += lw + 26;
      x.fillText(' ' + val, px, H * 0.53); px += vw;
      x.fillStyle = it ? dirCol(it.chg) : COLS.flat; x.fillText(chg, px, H * 0.53);
    } };
  });
  tile(x, W, items, 150);
  rb.tex.needsUpdate = true;
}

// ---- build + update -------------------------------------------------------------------------------------------
function build(){
  const { scene, ROOM, RX, RZ } = G;
  const ROOMH = STUDIO_OPEN ? STUDIO_L.h : ROOM.h;
  // hung in the 시황룸 as its centrepiece: over the audience just inside the doorway, long side across the room, so you
  // walk in under it; above everyone's line of sight to the broadcast wall. Built at full size, then scaled
  // (while the room is 준비중: over the main room's new left section, behind the 시황 corner's seats and clear of the ad
  // board, low enough to be seen when you look round)
  const SCALE = 0.62, TOP = STUDIO_OPEN ? STUDIO_L.h - 0.2 : 10.2, at = STUDIO_OPEN ? toWorld(-5.6, 0) : { x: -14, z: 10 };   // (back left: clear of the left ad screen from the seats)
  const root = new T.Group();
  root.scale.setScalar(SCALE);
  root.position.set(at.x, TOP - MAIN.y1 * SCALE, at.z);
  scene.add(root);

  // main ring
  st.mainPath = roundRect(MAIN.hx, MAIN.hz, MAIN.r);
  st.mainCanvas = document.createElement('canvas');
  st.mainCanvas.width = 6144; st.mainCanvas.height = Math.round(6144 * (MAIN.y1 - MAIN.y0) / st.mainPath.len);
  st.mainTex = G.canvasTex(st.mainCanvas);
  st.mainTex.minFilter = T.LinearMipmapLinearFilter;
  const main = makeRing(st.mainPath, MAIN.y0, MAIN.y1, MAIN.th, st.mainTex, { inner: '#c3c7cf', top: '#2b2e35', bottom: '#d9dce1' });
  root.add(main);
  // hung from the ceiling on six cables
  for (const f of [0.08, 0.25, 0.42, 0.58, 0.75, 0.92]){
    const p = pointAt(st.mainPath, f);
    root.add(cable(new T.Vector3(p.x * 0.97, MAIN.y1, p.z * 0.97), new T.Vector3(p.x * 0.97, MAIN.y1 + (ROOMH - TOP) / SCALE + 0.05, p.z * 0.97)));
  }

  // ribbons, each hung from the one above by four cables
  let above = { path: st.mainPath, y: MAIN.y0, dx: 0, dz: 0 };
  for (const R of RIBBONS){
    const path = roundRect(R.hx, R.hz, R.r);
    const canvas = document.createElement('canvas');
    canvas.width = 6144; canvas.height = Math.max(96, Math.round(6144 * R.h / path.len));
    const tex = G.canvasTex(canvas, true);
    tex.minFilter = T.LinearMipmapLinearFilter;
    const ring = makeRing(path, -R.h / 2, R.h / 2, R.th, tex, { inner: '#e4e6ea', top: '#aab0bb', bottom: '#e9ebee' });
    ring.position.set(R.dx, R.yc, R.dz);
    ring.rotation.set(R.rx, R.ry, R.rz);
    root.add(ring);
    ring.updateMatrix();
    for (const f of [0.12, 0.38, 0.62, 0.88]){
      const p = pointAt(path, f);
      const a = new T.Vector3(p.x * 0.96, R.h / 2, p.z * 0.96).applyMatrix4(ring.matrix);   // in root space
      root.add(cable(a, new T.Vector3(a.x, above.y - 0.02, a.z)));
    }
    const rb = { R, canvas, tex, ring };
    st.ribbons.push(rb);
    above = { path, y: R.yc - R.h / 2, dx: R.dx, dz: R.dz };
  }
  st.root = root;
  st.built = true;
}
function redrawAll(){
  st.mainSig = mainSignature(); drawMain();
  for (const rb of st.ribbons){ if (rb.R.key === 'slogan') drawSlogan(rb); else { st.fxSig = fxSignature(); drawFx(rb); } }
}
function krxUpdate(dt, now){
  if (!st.built) return;
  const k = G.reduceMotion ? 0.3 : 1;
  for (const rb of st.ribbons) rb.tex.offset.x = (rb.tex.offset.x + dt * rb.R.speed * k) % 1;
  if (now - st.lastCheck < 1000 && !st.fontsDirty) return;
  st.lastCheck = now;
  if (st.fontsDirty){ st.fontsDirty = false; redrawAll(); return; }
  const ms = mainSignature();
  if (ms !== st.mainSig){ st.mainSig = ms; drawMain(); }
  const fs = fxSignature();
  if (fs !== st.fxSig){ for (const rb of st.ribbons) if (rb.R.key === 'fx'){ st.fxSig = fs; drawFx(rb); } }
}

Object.assign(G, { krxUpdate });

export function init(){
  build();
  redrawAll();
  if (document.fonts){
    const B = G.BRAND;
    Promise.all([
      document.fonts.load(font(700, 100), `${B} 거래소 KOSPI KOSDAQ 추정 종가`),
      document.fonts.load(font(600, 100), '0123456789년월일:,.+−() GAEMI LIVE EXCHANGE'),
      document.fonts.load(font(500, 100), 'A Trading Floor where Every Ant Watches Together 미국 유럽연합 일본 중국 원화 USD EUR JPY CNY ▲▼'),
    ]).then(() => { st.fontsDirty = true; }).catch(() => {});
    if (document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', () => { st.fontsDirty = true; });
  }
}
