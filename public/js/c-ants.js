// c-ants: the ant avatars (model, labels, bubbles, tickets, held props), the 편의점 / 후원 창구 desks,
// the 후원 모자 + 선글라스, the shop catalogue and `class Avatar`.
import { G, $ } from './g.js';
import { buildLook, setKit, cleanLook, LOOKS, LOOK_IDS } from './c-looks.js';
const T = window.THREE;

/* ---------------- ant model ---------------- */
const BODY = ['#7d3a22', '#3d2c25', '#8a5a2a', '#5c2f39', '#2a2320', '#9a4328'];
// shared geometry / materials (built in init)
let SPH, LIMB, eyeMat, pupilMat, shadowMat, SHADOW_GEO, BROW_GEO, FROWN_GEO;

function ball(r, mat, x, y, z, sx, sy, sz){
  const m = new T.Mesh(SPH, mat);
  m.scale.set(r * (sx || 1), r * (sy || 1), r * (sz || 1));
  m.position.set(x, y, z);
  return m;
}
function limb(len, mat, radius){
  const k = radius || 1, m = new T.Mesh(LIMB, mat);
  m.scale.set(k, len, k);
  m.position.y = -len / 2;
  return m;
}
// the model for one look (c-looks.js) + its floor shadow (+ my ring)
function makeAnt(look, color, name, isMe){
  const P = buildLook(look, color, name);
  const shadow = new T.Mesh(SHADOW_GEO, shadowMat);
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.012; shadow.userData.noPick = true;
  P.g.add(shadow);
  if (isMe){
    const ring = new T.Mesh(new T.RingGeometry(0.42, 0.48, 40),
      new T.MeshBasicMaterial({ color: '#ffb547', transparent: true, opacity: 0.85, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.016;
    P.g.add(ring);
  }
  return P;
}

/* ---------------- labels ---------------- */
function rrect(x, X, Y, W, H, R){
  x.beginPath(); x.moveTo(X + R, Y);
  x.arcTo(X + W, Y, X + W, Y + H, R); x.arcTo(X + W, Y + H, X, Y + H, R);
  x.arcTo(X, Y + H, X, Y, R); x.arcTo(X, Y, X + W, Y, R);
  x.closePath();
}
function nameCanvas(name, isMe){
  const UI = G.UI, c = document.createElement('canvas');
  c.width = 512; c.height = 112;
  const x = c.getContext('2d');
  x.font = '600 42px ' + UI; x.textBaseline = 'middle';
  const tw = Math.min(x.measureText(name).width, 400), badge = isMe ? 58 : 0, w = tw + 44 + badge, X = (512 - w) / 2;
  x.fillStyle = 'rgba(12,14,16,0.8)'; rrect(x, X, 18, w, 76, 38); x.fill();
  if (isMe){   // the "나" badge
    x.fillStyle = '#ffb547'; x.beginPath(); x.arc(X + 43, 56, 21, 0, Math.PI * 2); x.fill();
    x.fillStyle = '#16110a'; x.font = '700 26px ' + UI; x.textAlign = 'center'; x.fillText('나', X + 43, 57);
    x.textAlign = 'left'; x.font = '600 42px ' + UI;
  }
  x.fillStyle = '#ece7dc'; x.fillText(name, X + 22 + badge, 58, 400);
  return c;
}
// 평단 chip: red outline when the stock is above it, blue when below
function avgDir(avg){
  const s = avg && G.STOCK_BY[avg.s];
  const p = s ? G.view(s).p : null;
  return p == null ? 'flat' : G.signDir((p / avg.p - 1) * 100);
}
const floorOf = p => Math.floor(p / 1e4);   // 평단 in 만원 floors: 224,000원 → 22층
function avgLabel(avg){ return G.STOCK_BY[avg.s].short + ' ' + G.won(floorOf(avg.p)) + '층'; }
function avgCanvas(avg, dir){
  const UI = G.UI, COL = G.COL, c = document.createElement('canvas');
  c.width = 512; c.height = 96;
  const x = c.getContext('2d'), short = G.STOCK_BY[avg.s].short + ' ', price = G.won(floorOf(avg.p)) + '층';
  x.font = '700 38px ' + UI; const w1 = x.measureText(short).width;
  x.font = '600 38px ' + UI; const w2 = Math.min(x.measureText(price).width, 470 - w1);
  const w = w1 + w2 + 40, X = (512 - w) / 2, tone = dir === 'up' ? COL.up : dir === 'down' ? COL.down : null;
  x.fillStyle = 'rgba(12,14,16,0.84)'; rrect(x, X, 14, w, 68, 34); x.fill();
  x.strokeStyle = tone || 'rgba(236,231,220,0.3)'; x.lineWidth = 3; rrect(x, X + 1.5, 15.5, w - 3, 65, 32.5); x.stroke();
  x.textBaseline = 'middle';
  x.font = '700 38px ' + UI; x.fillStyle = COL.led; x.fillText(short, X + 20, 50);
  x.font = '600 38px ' + UI; x.fillStyle = tone || COL.text; x.fillText(price, X + 20 + w1, 50, w2);
  return c;
}

/* ---------------- emotes ---------------- */
const EMOTES = {
  gazua:    { label: '가즈아!',   bg: '#ff4d57', fg: '#1a0607', dur: 2.6 },
  shoulder: { label: '어깨 걸어!', bg: '#ff4d57', fg: '#1a0607', dur: 4.5 },
  clap:     { label: '짝짝짝!',   bg: '#f2c94c', fg: '#1a1206', dur: 2.4 },
};
const bubbleTex = {};
function buildBubbles(){
  for (const id in EMOTES){
    const e = EMOTES[id], c = document.createElement('canvas');
    c.width = 512; c.height = 128;
    const x = c.getContext('2d');
    x.font = '700 54px ' + G.UI;
    const w = x.measureText(e.label).width + 64, X = (512 - w) / 2;
    x.fillStyle = e.bg; rrect(x, X, 14, w, 86, 43); x.fill();
    x.beginPath(); x.moveTo(242, 98); x.lineTo(256, 120); x.lineTo(270, 98); x.fill();   // tail
    x.fillStyle = e.fg; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(e.label, 256, 59);
    if (bubbleTex[id]){ bubbleTex[id].image = c; bubbleTex[id].needsUpdate = true; }
    else bubbleTex[id] = G.canvasTex(c);
  }
}

/* ---------------- 접속 보상 티켓 (coin / 꽝 over the head) ---------------- */
const LOT_DUR = 2.6, LOT_FADE = 0.45, LOT_W = 0.96, LOT_H = 0.48, LOT_FOOT = 108;
const LOT_LIFT = LOT_H * (LOT_FOOT - 64) / 128;
const lotTex = {};
let lotMe = null;
function lotCanvas(w, c, glint){
  c = c || document.createElement('canvas');
  c.width = 256; c.height = 128;
  const x = c.getContext('2d');
  x.clearRect(0, 0, 256, 128);
  if (w > 0){ drawLotCoin(x, glint); return c; }
  x.font = '700 100px ' + G.UI; x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.lineJoin = 'round';
  x.lineWidth = 18; x.strokeStyle = 'rgba(10,12,16,0.9)'; x.strokeText('꽝', 128, LOT_FOOT, 236);
  x.fillStyle = '#5aa2ff'; x.fillText('꽝', 128, LOT_FOOT, 236);
  return c;
}
function starPath(x, cx, cy, rOut, rIn){
  x.beginPath();
  for (let i = 0; i < 10; i++){
    const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? rIn : rOut;
    x.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
  }
  x.closePath();
}
function drawLotCoin(x, glint){
  const cx = 128, R = 44, cy = LOT_FOOT - 2 - R, TAU = Math.PI * 2;
  x.beginPath(); x.arc(cx, cy, R + 6, 0, TAU); x.fillStyle = 'rgba(10,12,16,0.9)'; x.fill();
  const grad = x.createLinearGradient(cx - R, cy - R, cx + R, cy + R);
  grad.addColorStop(0, '#ffe58a'); grad.addColorStop(0.5, '#f2c94c'); grad.addColorStop(1, '#d9a628');
  x.beginPath(); x.arc(cx, cy, R, 0, TAU); x.fillStyle = grad; x.fill();
  x.lineWidth = 5; x.strokeStyle = '#a97a10'; x.stroke();
  x.beginPath(); x.arc(cx, cy, R * 0.68, 0, TAU); x.lineWidth = 4; x.stroke();
  starPath(x, cx, cy, R * 0.46, R * 0.2); x.fillStyle = '#a97a10'; x.fill();
  x.beginPath(); x.arc(cx, cy, R * 0.84, Math.PI * 1.08, Math.PI * 1.42);
  x.lineWidth = 5; x.lineCap = 'round'; x.strokeStyle = 'rgba(255,255,255,0.8)'; x.stroke();
  if (glint){
    lotTwinkle(x, cx + R * 0.86, cy - R * 0.8, 18);
    lotTwinkle(x, cx - R * 1.1, cy - R * 0.25, 11);
    lotTwinkle(x, cx + R * 1.18, cy + R * 0.3, 8);
  }
}
function lotTwinkle(x, sx, sy, r){   // four-pointed twinkle
  x.save(); x.translate(sx, sy); x.beginPath();
  for (let i = 0; i < 8; i++){ const a = i * Math.PI / 4, q = i % 2 ? r * 0.24 : r; x.lineTo(Math.cos(a) * q, Math.sin(a) * q); }
  x.closePath(); x.fillStyle = '#fffbe6'; x.shadowColor = 'rgba(255,226,120,0.95)'; x.shadowBlur = 10; x.fill();
  x.restore();
}
// one shared texture per look: '0' 꽝, '1' coin, 'g1' coin with twinkles
function lotTexFor(w, glint){
  const key = (glint ? 'g' : '') + w;
  if (!lotTex[key]) lotTex[key] = G.canvasTex(lotCanvas(w, null, glint));
  return lotTex[key];
}
// redraw after the web font arrives (mine is the #lotMe canvas over the page)
function buildLot(){
  for (const key in lotTex){
    const gl = key[0] === 'g';
    lotCanvas(+(gl ? key.slice(1) : key), lotTex[key].image, gl);
    lotTex[key].needsUpdate = true;
  }
  const pl = G.player;
  if (pl && pl.lotOn) lotCanvas(pl.lotW, lotMe, pl.lotGlint);
}

/* ---------------- chat bubble ---------------- */
const CHAT_W = 640, CHAT_H = 232, CHAT_LINE = 44;
function wrapLines(x, text, max){
  const out = [];
  let cur = '';
  for (const ch of text){
    const next = cur + ch;
    if (cur && x.measureText(next).width > max){
      const sp = cur.lastIndexOf(' ');
      if (sp > 0 && cur.length - sp < 9){ out.push(cur.slice(0, sp)); cur = cur.slice(sp + 1) + ch; }
      else { out.push(cur); cur = ch === ' ' ? '' : ch; }
    } else cur = next;
  }
  if (cur) out.push(cur);
  return out;
}
function chatCanvas(text, isMe){
  const c = document.createElement('canvas');
  c.width = CHAT_W; c.height = CHAT_H;
  const x = c.getContext('2d');
  x.font = '600 34px ' + G.UI;
  let lines = wrapLines(x, text, 560);
  if (lines.length > 3){ lines = lines.slice(0, 3); lines[2] = lines[2].slice(0, -1) + '…'; }
  const w = Math.min(CHAT_W - 16, Math.max(...lines.map(l => x.measureText(l).width)) + 44), h = lines.length * CHAT_LINE + 26;
  const X = (CHAT_W - w) / 2, Y = CHAT_H - 22 - h;
  // box + tail as one outline
  const r = 24, B = Y + h, cx = CHAT_W / 2, tip = CHAT_H - 7;
  x.beginPath();
  x.moveTo(X + r, Y);
  x.lineTo(X + w - r, Y); x.arcTo(X + w, Y, X + w, Y + r, r);
  x.lineTo(X + w, B - r); x.arcTo(X + w, B, X + w - r, B, r);
  x.lineTo(cx + 14, B); x.lineTo(cx, tip); x.lineTo(cx - 14, B);
  x.lineTo(X + r, B); x.arcTo(X, B, X, B - r, r);
  x.lineTo(X, Y + r); x.arcTo(X, Y, X + r, Y, r);
  x.closePath();
  x.fillStyle = 'rgba(236,231,220,0.97)'; x.fill();
  if (isMe){ x.strokeStyle = '#ffb547'; x.lineWidth = 4; x.lineJoin = 'round'; x.stroke(); }
  x.fillStyle = '#16140f'; x.textAlign = 'center'; x.textBaseline = 'middle';
  lines.forEach((l, i) => x.fillText(l, CHAT_W / 2, Y + 13 + CHAT_LINE / 2 + i * CHAT_LINE));
  c.boxTop = Y;   // so an emote bubble can sit on top of the box
  return c;
}

/* ---------------- 응원봉 ---------------- */
// sRGB output: colours go in linear to come out as written
const lin = c => new T.Color(c).convertSRGBToLinear();
let STICK_GEO, stickMat, haloMat, _gq, _ge;
const HOLD_FWD = 0.3, HOLD_OUT = 0.35;   // stick tipped forward / outward in the fist (rad)
function buildStickGeo(){
  const prof = [[0, -0.078], [0.022, -0.078], [0.026, -0.072]];
  for (const y of [-0.06, -0.042, -0.024, -0.006]) prof.push([0.026, y - 0.006], [0.029, y - 0.002], [0.029, y + 0.002], [0.026, y + 0.006]);
  prof.push([0.026, 0.038], [0.038, 0.044], [0.039, 0.06], [0.034, 0.066], [0.035, 0.08], [0.037, 0.24]);
  for (const y of [0.262, 0.286]) prof.push([0.0368, y - 0.006], [0.0392, y - 0.003], [0.0392, y + 0.003], [0.0366, y + 0.006]);
  prof.push([0.035, 0.31], [0.03, 0.345], [0.02, 0.365], [0, 0.372]);
  const geo = new T.LatheGeometry(prof.map(([r, y]) => new T.Vector2(r, y)), 16);
  const pos = geo.attributes.position, col = new Float32Array(pos.count * 3);
  const handle = lin('#e4e0d6'), ridge = lin('#b9b3a6'), collar = lin('#ffffff');
  const base = lin('#ffb21f'), mid = lin('#ffd84a'), tip = lin('#fff6c8'), c = new T.Color();
  for (let i = 0; i < pos.count; i++){
    const y = pos.getY(i), rad = Math.hypot(pos.getX(i), pos.getZ(i));
    if (y < 0.037) c.copy(rad > 0.0275 ? ridge : handle);
    else if (y < 0.067 || (y > 0.25 && y < 0.3 && rad > 0.0385)) c.copy(collar);
    else {
      const t = Math.min(1, (y - 0.067) / 0.3);
      c.copy(base).lerp(mid, Math.min(1, t * 2)).lerp(tip, Math.max(0, t * 2 - 1));
    }
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new T.BufferAttribute(col, 3));
  return geo;
}
// tipped forward and out, following the arm; upright when the arm goes up (가즈아). side: +1 right, -1 left
function holdStick(stick, arm, side){
  const a = arm.rotation.x, up = Math.min(1, Math.max(0, (-a - 0.7) / 1.3));
  _gq.setFromEuler(_ge.set((HOLD_FWD - a) * (1 - up) + 0.12 * up, 0, side * HOLD_OUT));
  stick.quaternion.copy(arm.quaternion).invert().multiply(_gq);   // in the body's frame whatever the arm does
}

/* ---------------- 죽창 ---------------- */
// ant units (~1.45 tall), radians
const SPEAR = {
  len: 1.5, r: 0.042, cut: 0.24,
  side: 0.38, fwd: 0.28,
  y: 0.73, z: 0.27,
  below: 0.2, belowSit: 0.06,
  up: [-0.15, 0.95, 0.25], grip1: 0.1,
};
const ARM_LEN = 0.37;
let SPEAR_GEO, spearMat, Y_UP, SPEAR_DIR, SPEAR_Q, SPEAR_UP, SPEAR_Q1, _sv, _sc;
function buildSpearGeo(){
  const L = SPEAR.len, R = SPEAR.r, CUT = SPEAR.cut, RIN = R * 0.72, slope = CUT / (2 * R);
  const cutY = z => L - CUT / 2 - slope * z;   // slanted top: tip at the back
  const nodes = [0.16, 0.37, 0.58, 0.78].map(f => f * (L - CUT));
  const prof = [[0, 0], [R * 0.9, 0], [R, 0.015]];
  for (const y of nodes) prof.push([R, y - 0.03], [R, y - 0.014], [R * 1.13, y - 0.008], [R * 1.13, y + 0.008], [R, y + 0.03]);
  prof.push([R, L]);
  const lathe = pts => new T.LatheGeometry(pts.map(([r, y]) => new T.Vector2(r, y)), 14).toNonIndexed();
  const outer = lathe(prof), inner = lathe([[0, L - CUT - 0.3], [RIN, L - CUT - 0.3], [RIN, L]]);
  const rim = new T.RingGeometry(RIN, R, 14, 1).toNonIndexed();
  rim.rotateX(-Math.PI / 2);
  const band = lin('#b4dc72'), scar = lin('#2c6e2a'), tan = lin('#d2a46e'), deep = lin('#7a5534'), wall = lin('#e4edab');
  const greens = ['#3a9638', '#43a141', '#37933a', '#41a03c', '#3d9b3b'].map(lin);
  const rimN = new T.Vector3(0, 1, slope).normalize(), c = new T.Color();
  const shade = y => {
    if (Math.min(...nodes.map(n => Math.abs(y - n))) < 0.011) return band;
    if (nodes.some(n => n - y > 0.011 && n - y < 0.02)) return scar;
    const k = nodes.filter(n => n < y).length, lo = k ? nodes[k - 1] : 0, hi = k < nodes.length ? nodes[k] : L;
    const f = Math.min(1, Math.max(0, (y - lo) / (hi - lo)));
    return c.copy(greens[k]).multiplyScalar((1.08 - 0.22 * f) * (0.92 + 0.14 * y / L));
  };
  // a sprig from the top node toward +x: a twig and three leaves
  const UP = new T.Vector3(0, 1, 0), sprig = [];
  const rotTo = d => new T.Matrix4().makeRotationFromQuaternion(new T.Quaternion().setFromUnitVectors(UP, d));
  const leafS = new T.Shape();
  leafS.moveTo(0, 0); leafS.quadraticCurveTo(0.034, 0.055, 0, 0.16); leafS.quadraticCurveTo(-0.034, 0.055, 0, 0);
  const P0 = new T.Vector3(R * 1.05, nodes[3] + 0.01, 0), D0 = new T.Vector3(0.82, 0.55, 0.12).normalize();
  const TP = P0.clone().addScaledVector(D0, 0.07);
  const twig = new T.CylinderGeometry(0.0045, 0.006, 0.07, 6).translate(0, 0.035, 0);
  twig.applyMatrix4(rotTo(D0)); twig.translate(P0.x, P0.y, P0.z);
  sprig.push([twig.toNonIndexed(), lin('#5a8f2c')]); twig.dispose();
  for (const [d, spin, hex] of [[[1, 0.35, 0.3], 0.3, '#4caf50'], [[0.85, -0.15, -0.4], 1.2, '#3f9d43'], [[0.6, 0.55, -0.15], 2.0, '#5cbf5a']]){
    const leaf = new T.ShapeGeometry(leafS, 5), p = leaf.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, 0.03 * Math.pow(p.getY(i) / 0.15, 2));   // curl
    leaf.computeVertexNormals(); leaf.rotateY(spin);
    leaf.applyMatrix4(rotTo(new T.Vector3(...d).normalize())); leaf.translate(TP.x, TP.y, TP.z);
    sprig.push([leaf.toNonIndexed(), lin(hex)]); leaf.dispose();
  }
  const parts = [
    [outer, shade],
    [inner, y => c.copy(deep).lerp(tan, Math.min(1, Math.max(0, (y - (L - CUT - 0.3)) / 0.3)))],
    [rim, () => wall],
    ...sprig.map(([g, k]) => [g, () => k]),
  ];
  let n = 0;
  for (const [g] of parts) n += g.attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3);
  let o = 0;
  for (const [g, colorAt] of parts){
    const p = g.attributes.position, q = g.attributes.normal;
    for (let i = 0; i < p.count; i++, o++){
      let y = p.getY(i);
      const atTop = g === rim || Math.abs(y - L) < 1e-6;
      const k = colorAt(y);   // colour from the height before the cut
      if (atTop) y = cutY(p.getZ(i));
      pos[o * 3] = p.getX(i); pos[o * 3 + 1] = y; pos[o * 3 + 2] = p.getZ(i);
      if (g === rim){ nor[o * 3] = rimN.x; nor[o * 3 + 1] = rimN.y; nor[o * 3 + 2] = rimN.z; }
      else { nor[o * 3] = q.getX(i); nor[o * 3 + 1] = q.getY(i); nor[o * 3 + 2] = q.getZ(i); }
      col[o * 3] = k.r; col[o * 3 + 1] = k.g; col[o * 3 + 2] = k.b;
    }
    g.dispose();
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new T.BufferAttribute(nor, 3));
  geo.setAttribute('color', new T.BufferAttribute(col, 3));
  return geo;
}
// where a one-piece arm from shoulder S meets the pole line C + t·SPEAR_DIR (lower or upper point; nearest if out of reach)
function spearGrip(S, C, high, out){
  _sv.subVectors(C, S);
  const b = SPEAR_DIR.dot(_sv), disc = b * b - (_sv.lengthSq() - ARM_LEN * ARM_LEN);
  const t = disc >= 0 ? -b + (high ? 1 : -1) * Math.sqrt(disc) : -b;
  return out.copy(SPEAR_DIR).multiplyScalar(t).add(C);
}
// point an arm (hanging along -y at rest) at P
function aimArm(arm, P){
  _sv.subVectors(P, arm.position).normalize();
  arm.rotation.set(Math.atan2(-_sv.z, -_sv.y), 0, Math.asin(Math.max(-1, Math.min(1, _sv.x))));
}

/* ---------------- 가방 ---------------- */
// case-local: handle grip at the origin, long side along z, latches on -x
const BAG = {
  w: 0.38, h: 0.27, d: 0.085, r: 0.035,
  handle: 0.05, span: 0.12, grip: 0.011,
  out: 0.25, swing: 0.45, follow: 0.2,
  cheer: 0.55, cheerTilt: 0.7,
  lapY: 0.475, lapZ: 0.28, lapTilt: 0.12,
  color: '#4a3b33', edge: '#2a211c', metal: '#c9a45c',
};
let BAG_GEO, bagMat, bagMetal, BAG_LAP_Q, _bagMid;
function roundedShape(W, H, R){
  const s = new T.Shape(), x = -W / 2, y = -H / 2;
  s.moveTo(x + R, y); s.lineTo(x + W - R, y); s.absarc(x + W - R, y + R, R, -Math.PI / 2, 0);
  s.lineTo(x + W, y + H - R); s.absarc(x + W - R, y + H - R, R, 0, Math.PI / 2);
  s.lineTo(x + R, y + H); s.absarc(x + R, y + H - R, R, Math.PI / 2, Math.PI);
  s.lineTo(x, y + R); s.absarc(x + R, y + R, R, Math.PI, Math.PI * 1.5);
  return s;
}
// merge [geometry, colour?] pairs into one geometry (vertex colours when colored)
function bakeParts(parts, colored){
  const flat = parts.map(([g, c]) => { if (!g.index) return [g, c]; const ni = g.toNonIndexed(); g.dispose(); return [ni, c]; });
  let n = 0;
  for (const [g] of flat) n += g.attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = colored ? new Float32Array(n * 3) : null;
  let o = 0;
  for (const [g, c] of flat){
    const k = g.attributes.position.count;
    pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3);
    if (col){ const v = lin(c); for (let i = 0; i < k; i++) col.set([v.r, v.g, v.b], (o + i) * 3); }
    o += k; g.dispose();
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new T.BufferAttribute(nor, 3));
  if (col) geo.setAttribute('color', new T.BufferAttribute(col, 3));
  return geo;
}
function buildBagGeo(){
  const { w, h, d, r } = BAG, bev = 0.012, top = -BAG.handle, mid = top - h / 2;
  // shell: rounded box, turned so the long side runs along z
  const shell = new T.ExtrudeGeometry(roundedShape(w - 2 * bev, h - 2 * bev, r - bev),
    { depth: d - 2 * bev, bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelSegments: 3, curveSegments: 6 });
  shell.translate(0, 0, -(d - 2 * bev) / 2); shell.rotateY(Math.PI / 2); shell.translate(0, mid, 0);
  // lid seam
  const ring = roundedShape(w + 0.006, h + 0.006, r + 0.003);
  ring.holes.push(roundedShape(w - 0.03, h - 0.03, Math.max(0.004, r - 0.015)));
  const seam = new T.ExtrudeGeometry(ring, { depth: 0.007, bevelEnabled: false, curveSegments: 6 });
  seam.translate(0, 0, -0.0035); seam.rotateY(Math.PI / 2); seam.translate(0, mid, d * 0.18);
  // handle arch
  const handle = new T.TorusGeometry(BAG.span / 2, BAG.grip, 8, 18, Math.PI);
  handle.scale(1, BAG.handle / (BAG.span / 2), 1); handle.rotateY(Math.PI / 2); handle.translate(0, top, 0);
  // stitching on both faces
  const stitch = roundedShape(w - 0.04, h - 0.04, Math.max(0.004, r - 0.02));
  stitch.holes.push(roundedShape(w - 0.046, h - 0.046, Math.max(0.004, r - 0.023)));
  const stitches = [-1, 1].map(s => {
    const g = new T.ExtrudeGeometry(stitch, { depth: 0.0012, bevelEnabled: false, curveSegments: 6 });
    g.translate(0, 0, -0.0006); g.rotateY(Math.PI / 2); g.translate(s * (d / 2 + 0.0004), mid, 0);
    return g;
  });
  const leather = [[shell, BAG.color], [seam, BAG.edge], [handle, BAG.edge], ...stitches.map(g => [g, '#8a6e58'])];
  // brass: handle fittings, latches, corner bumpers, name plate
  const box = new T.BoxGeometry(1, 1, 1), metal = [];
  for (const s of [-1, 1]){
    metal.push(box.clone().scale(0.03, 0.014, 0.024).translate(0, top + 0.004, s * BAG.span / 2));
    metal.push(box.clone().scale(0.008, 0.026, 0.042).translate(-d / 2 - 0.002, top - 0.036, s * 0.118));
    for (const t of [-1, 1]){
      const bm = new T.SphereGeometry(0.018, 10, 8);
      bm.scale(2.7, 1, 1); bm.translate(0, mid + t * (h / 2 - 0.017), s * (w / 2 - 0.017));
      metal.push(bm);
    }
  }
  metal.push(box.clone().scale(0.003, 0.022, 0.07).translate(-d / 2 - 0.0015, mid + 0.035, 0));
  const out = { leather: bakeParts(leather, true), metal: bakeParts(metal.map(g => [g]), false) };
  box.dispose();
  return out;
}
const bagLapAt = out => out.set(0, -BAG.handle - BAG.h / 2, 0).applyQuaternion(BAG_LAP_Q).negate().add(_bagMid.set(0, BAG.lapY, BAG.lapZ));
function makeBag(){
  const g = new T.Group();
  g.add(new T.Mesh(BAG_GEO.leather, bagMat), new T.Mesh(BAG_GEO.metal, bagMetal));
  return g;
}

/* ---------------- shop catalogue ---------------- */
// id: room number / owned bit; slot g hands, b back, k neck, w head
const ITEMS = [
  { id: 3, kind: 'bag', slot: 'g', name: '가방', price: 2 },
  { id: 4, kind: 'bouquet', slot: 'g', name: '꽃다발', price: 2 },
  { id: 8, kind: 'lantern', slot: 'g', name: '랜턴', price: 2 },
  { id: 15, kind: 'santa', slot: 'w', name: '산타 모자', price: 2 },
  { id: 17, kind: 'picket', slot: 'g', name: '존버 피켓', price: 2 },
  { id: 10, kind: 'piggy', slot: 'g', name: '돼지 저금통', short: '저금통', price: 4 },
  { id: 6, kind: 'guitar', slot: 'g', name: '기타', price: 5 },
  { id: 7, kind: 'violin', slot: 'g', name: '바이올린', price: 5 },
  { id: 18, kind: 'lei', slot: 'k', name: '꽃목걸이', price: 5, verb: ['걸었어요!', '풀었어요'] },
  { id: 1, kind: 'glow', slot: 'g', name: '응원봉', price: 10 },
  { id: 2, kind: 'spear', slot: 'g', name: '죽창', price: 10 },
  { id: 5, kind: 'wand', slot: 'g', name: '요술봉', price: 10 },
  { id: 9, kind: 'rod', slot: 'g', name: '낚싯대', price: 10 },
  { id: 14, kind: 'headset', slot: 'w', name: '게이밍 헤드셋', short: '헤드셋', price: 10 },
  { id: 11, kind: 'backpack', slot: 'b', name: '검정 백팩', short: '백팩', price: 10, verb: ['멨어요!', '벗었어요'] },
  { id: 13, kind: 'scarf', slot: 'k', name: '목도리', price: 10 },
  { id: 12, kind: 'cape', slot: 'b', name: '왕실 망토', short: '망토', price: 20, verb: ['둘렀어요!', '벗었어요'] },
  { id: 16, kind: 'jetpack', slot: 'b', name: '떡상 제트팩', short: '제트팩', price: 50, verb: ['멨어요!', '벗었어요'] },
  { id: 19, kind: 'crown', slot: 'w', name: '황금 왕관', short: '왕관', price: 50 },
  { id: 20, kind: 'sword', slot: 'g', name: '상한가 검', price: 100 },
];
const ITEM_OF = {}, ITEM_BY_ID = new Map();
for (const it of ITEMS){ ITEM_OF[it.kind] = it; ITEM_BY_ID.set(it.id, it); }
const WEAR = ['g', 'b', 'k', 'w'];
const SLOT_VERB = { g: ['들었어요!', '내려놨어요'], b: ['멨어요!', '벗었어요'], k: ['둘렀어요!', '풀었어요'], w: ['썼어요!', '벗었어요'] };
const fitsSlot = (f, v) => v === 0 || (ITEM_BY_ID.has(v) && ITEM_BY_ID.get(v).slot === f);
// 을/를, 은/는 by the last syllable's 받침
const batchim = w => { const c = w.charCodeAt(w.length - 1) - 0xac00; return c >= 0 && c <= 11171 && c % 28 !== 0; };
const eul = w => w + (batchim(w) ? '을' : '를');
const eun = w => w + (batchim(w) ? '은' : '는');

/* ---------------- desks (편의점 / 후원 전용 창구) ---------------- */
let SHOP = null, DESK2 = null;
const shopHits = [], deskHits = [];
let shopLabels = [], deskLabels = [];
const LABEL_W = 1024, LABEL_H = 224;
function labelCanvas(bg, edge, edgeW){
  const c = document.createElement('canvas');
  c.width = LABEL_W; c.height = LABEL_H;
  const x = c.getContext('2d');
  x.fillStyle = bg; x.fillRect(0, 0, LABEL_W, LABEL_H);
  x.fillStyle = edge; x.fillRect(0, 0, LABEL_W, edgeW); x.fillRect(0, LABEL_H - edgeW, LABEL_W, edgeW);
  return [c, x];
}
// "24시 편의점" in gold with a coin, on a dark strip
function shopLabelTex(){
  const [c, x] = labelCanvas('#21160f', '#c08a55', 8), W = LABEL_W, H = LABEL_H, text = '24시 편의점';
  x.font = '700 120px ' + G.UI; x.textBaseline = 'middle'; x.textAlign = 'left';
  const tw = x.measureText(text).width, cx = (W - (tw + 150)) / 2 + 58;
  x.beginPath(); x.arc(cx, H / 2, 58, 0, Math.PI * 2); x.fillStyle = '#f2c94c'; x.fill();
  x.lineWidth = 7; x.strokeStyle = '#a97a10'; x.stroke();
  x.beginPath(); x.arc(cx, H / 2, 38, 0, Math.PI * 2); x.lineWidth = 5; x.stroke();
  starPath(x, cx, H / 2, 27, 12); x.fillStyle = '#a97a10'; x.fill();
  x.fillStyle = '#f2c94c'; x.fillText(text, cx + 92, H / 2 + 6);
  return G.canvasTex(c);
}
// "후원 전용 창구" in white on navy, edged in 후원 green, with the green cap
function deskLabelTex(){
  const [c, x] = labelCanvas('#141b2b', '#1f9a52', 9), W = LABEL_W, H = LABEL_H, text = '후원 전용 창구';
  x.font = '700 104px ' + G.UI; x.textBaseline = 'middle'; x.textAlign = 'left';
  const tw = x.measureText(text).width, cx = (W - (tw + 160)) / 2 + 52, cy = H / 2 + 6;
  x.fillStyle = '#1f9a52';
  x.beginPath(); x.ellipse(cx, cy + 22, 50, 50, 0, Math.PI, 0); x.closePath(); x.fill();   // crown
  rrect(x, cx - 6, cy + 14, 72, 18, 9); x.fill();                                          // visor
  x.fillStyle = '#8fe0ad'; x.beginPath(); x.arc(cx, cy - 30, 8, 0, Math.PI * 2); x.fill();  // button
  x.fillStyle = '#ffffff'; x.fillText(text, cx + 96, cy);
  return G.canvasTex(c);
}
function relabel(list, make){
  for (const m of list){ const old = m.material.map; m.material.map = make(); m.material.needsUpdate = true; old.dispose(); }
}
function drawShopText(){ relabel(shopLabels, shopLabelTex); }
function drawDeskText(){ relabel(deskLabels, deskLabelTex); }
// an L-shaped desk of height h: arms [x0,x1,z0,z1], wood + top materials, two outside label planes [x, z, rotY]
function buildDesk(h, arms, bodyMat, topMat, labels, makeTex, hits){
  const scene = G.scene;
  for (const [ax0, ax1, az0, az1] of arms){
    const w = ax1 - ax0, l = az1 - az0, cx = (ax0 + ax1) / 2, cz = (az0 + az1) / 2;
    const b = new T.Mesh(new T.BoxGeometry(w, h, l), bodyMat); b.position.set(cx, h / 2, cz);
    const slab = new T.Mesh(new T.BoxGeometry(w + 0.1, 0.07, l + 0.1), topMat); slab.position.set(cx, h + 0.035, cz);
    scene.add(b, slab); hits.push(b, slab);
  }
  const lw = 1.7, lh = lw * LABEL_H / LABEL_W, made = [];
  for (const [px, pz, ry] of labels){
    const m = new T.Mesh(new T.PlaneGeometry(lw, lh), new T.MeshBasicMaterial({ map: makeTex() }));
    m.rotation.y = ry; m.position.set(px, h - 0.25, pz);
    scene.add(m); hits.push(m); made.push(m);
  }
  return made;
}
// in front of the 편의점 or beside it
const inShop = (x, z) => G.FEATURES.corners && x >= SHOP.x0 - 1.4 && z >= SHOP.z0 - 1.6;

/* ---------------- 후원 모자 ---------------- */
const HAT = { color: '#1f9a52', seam: '#147a3e', text: '후원', textColor: '#ffffff' };
const HAT_R = [0.29, 0.2, 0.29];   // crown half-ellipsoid radii
const HAT_BACK = { u: 0.75, half: 0.052, top: 0.667, strap: 46 };   // back opening (u centre, half width, arch v) + strap px
const BUCKLE = { u: HAT_BACK.u + 0.03, w: 0.03, h: 0.04, t: 0.0065, d: 0.004 };
let HAT_CROWN, HAT_VISOR, HAT_BUTTON, HAT_BOX, hatCanvas, hatTex, hatMat, hatTopMat, hatMetal, HAT_TOP_GEO, HAT_BUCKLE_GEO;
// crown texture: u once round (0.25 front, 0.75 back), v from the top down to the band
function drawHat(){
  const x = hatCanvas.getContext('2d'), W = 2048, H = 512, STITCH = 'rgba(10,60,30,0.55)';
  x.fillStyle = HAT.color; x.fillRect(0, 0, W, H);
  // panel seams (none down the front) with stitching either side
  x.lineCap = 'round';
  for (const u of [1 / 12, 5 / 12, 7 / 12, 9 / 12, 11 / 12]){
    const px = u * W;
    x.fillStyle = HAT.seam; x.fillRect(px - 2.5, 0, 5, H);
    x.strokeStyle = STITCH; x.lineWidth = 2.5; x.setLineDash([9, 9]);
    for (const off of [-11, 11]){ x.beginPath(); x.moveTo(px + off, 0); x.lineTo(px + off, H); x.stroke(); }
  }
  x.beginPath(); x.moveTo(0, H - 16); x.lineTo(W, H - 16); x.stroke();   // band stitching
  x.setLineDash([]);
  // eyelets
  for (let k = 0; k < 6; k++){
    const cx = k / 6 * W, cy = 0.36 * H;
    for (const dx of cx === 0 ? [0, W] : [0]){
      x.fillStyle = '#3fbf70'; x.beginPath(); x.ellipse(cx + dx, cy, 15, 13, 0, 0, Math.PI * 2); x.fill();
      x.fillStyle = '#0c2a17'; x.beginPath(); x.ellipse(cx + dx, cy, 6.5, 5.5, 0, 0, Math.PI * 2); x.fill();
    }
  }
  // back opening
  const bx = HAT_BACK.u * W, bh = HAT_BACK.half * W, top = HAT_BACK.top * H, rh = 100;
  const dark = x.createLinearGradient(0, top, 0, H);
  dark.addColorStop(0, '#08100b'); dark.addColorStop(1, '#14241a');
  x.fillStyle = dark;
  x.beginPath(); x.moveTo(bx - bh, H); x.lineTo(bx - bh, top + rh);
  x.ellipse(bx, top + rh, bh, rh, 0, Math.PI, 0); x.lineTo(bx + bh, H); x.closePath(); x.fill();
  x.strokeStyle = HAT.seam; x.lineWidth = 7; x.stroke();
  // strap across it
  const sy = H - HAT_BACK.strap;
  x.fillStyle = 'rgba(0,0,0,0.35)'; x.fillRect(bx - bh - 6, sy - 4, bh * 2 + 12, 6);
  x.fillStyle = HAT.color; x.fillRect(bx - bh - 6, sy, bh * 2 + 12, HAT_BACK.strap);
  x.strokeStyle = STITCH; x.lineWidth = 2.5; x.setLineDash([8, 8]);
  for (const y of [sy + 7, H - 9]){ x.beginPath(); x.moveTo(bx - bh - 2, y); x.lineTo(bx + bh + 2, y); x.stroke(); }
  x.setLineDash([]);
  // the word on the front
  x.fillStyle = HAT.textColor; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.font = '700 132px ' + G.UI;
  x.fillText(HAT.text, 512, 362);
  hatTex.needsUpdate = true;
}
// a point on the crown at texture (u, v), pushed out by `out`; n gets the outward normal
function onCrown(u, v, out, n){
  const ph = u * Math.PI * 2, th = v * Math.PI / 2;
  const p = new T.Vector3(-HAT_R[0] * Math.cos(ph) * Math.sin(th), HAT_R[1] * Math.cos(th), HAT_R[2] * Math.sin(ph) * Math.sin(th));
  n.set(p.x / (HAT_R[0] * HAT_R[0]), p.y / (HAT_R[1] * HAT_R[1]), p.z / (HAT_R[2] * HAT_R[2])).normalize();
  return p.addScaledVector(n, out);
}
// several [geometry, matrix] pieces baked into one geometry (position + normal)
function bakeGeo(list){
  const parts = list.map(([geo, m]) => { const g = geo.index ? geo.toNonIndexed() : geo.clone(); g.applyMatrix4(m); return g; });
  let n = 0;
  for (const g of parts) n += g.attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3);
  let o = 0;
  for (const g of parts){
    pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3);
    o += g.attributes.position.count; g.dispose();
  }
  const out = new T.BufferGeometry();
  out.setAttribute('position', new T.BufferAttribute(pos, 3));
  out.setAttribute('normal', new T.BufferAttribute(nor, 3));
  return out;
}
const place = (p, q, sc) => new T.Matrix4().compose(p, q, sc);
function buildBuckleGeo(){
  const { w, h, t, d } = BUCKLE, n = new T.Vector3(), up = new T.Vector3(0, 1, 0);
  const at = onCrown(BUCKLE.u, 1 - HAT_BACK.strap / 2 / 512, 0.0035, n);
  const yAx = up.addScaledVector(n, -up.dot(n)).normalize(), xAx = new T.Vector3().crossVectors(yAx, n);
  const on = place(at, new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(xAx, yAx, n)), new T.Vector3(1, 1, 1));
  const bars = [[t, h, -(w - t) / 2, 0], [t, h, (w - t) / 2, 0], [w, t, 0, (h - t) / 2], [w, t, 0, -(h - t) / 2], [t * 0.8, h - t, 0, 0]];
  return bakeGeo(bars.map(([sx, sy, px, py]) =>
    [HAT_BOX, on.clone().multiply(place(new T.Vector3(px, py, 0), new T.Quaternion(), new T.Vector3(sx, sy, d)))]));
}
// three draws: crown, visor + button, buckle
function makeHat(){
  const g = new T.Group();
  const crown = new T.Mesh(HAT_CROWN, hatMat); crown.scale.set(...HAT_R);
  g.add(crown, new T.Mesh(HAT_TOP_GEO, hatTopMat), new T.Mesh(HAT_BUCKLE_GEO, hatMetal));
  g.position.set(0, 0.35, 0.0); g.rotation.x = -0.14;   // head-local, tipped back a touch
  return g;
}

/* ---------------- 선글라스 (the operator, named G.BRAND) ---------------- */
// head-local: eyes at ±0.1, 0.27, 0.22
const SHADES = { x: 0.1, y: 0.268, z: 0.346, rx: 0.086, ry: 0.074, depth: 0.012, yaw: 0.16, rim: 0.08 };
const shadesAt = (side, sc) => place(new T.Vector3(SHADES.x * side, SHADES.y, SHADES.z),
  new T.Quaternion().setFromEuler(new T.Euler(0, SHADES.yaw * side, 0)), sc);
let SHADES_LENS_GEO, SHADES_FRAME_GEO, shadesLensMat, shadesFrameMat;
function makeShades(){
  const g = new T.Group();
  g.add(new T.Mesh(SHADES_LENS_GEO, shadesLensMat), new T.Mesh(SHADES_FRAME_GEO, shadesFrameMat));
  return g;
}

/* ---------------- shop items: how held / worn, little animations ---------------- */
// arm: right arm [rotation.x, rotation.z] (sit: on a bench). No arm: held in both hands. on: what it's fixed to
const ITEM_LOOK = {
  4: { arm: [-1.0, -0.12] }, 5: { arm: [-1.0, -0.12] }, 6: {}, 7: {}, 8: { arm: [-0.55, -0.15], sit: [-1.15, -0.12] },
  9: { arm: [-0.95, -0.1] }, 10: {}, 11: { on: 'body' }, 12: { on: 'body' }, 13: { on: 'body' }, 14: { on: 'head' }, 15: { on: 'head' },
  16: { on: 'body' }, 17: { arm: [-1.75, -0.12] }, 18: { on: 'body' }, 19: { on: 'head' }, 20: { arm: [-2.85, -0.38] },
};
const ITEM_FX_AT = { lanternY: -0.2, lanternFlame: -0.034, lanternGlow: 0.58, headsetGlow: 0.28, jetNozzle: 0.7255, jetGlow: 0.38, swordLean: 0.14, sparkRise: 0.26 };
let LANTERN_FL, SWORD_UP;
const flick = (t, s) => 0.55 * Math.sin(t * 17 + s) + 0.3 * Math.sin(t * 29 + s * 1.7) + 0.15 * Math.sin(t * 47 + s * 2.3);
const ITEM_FX = {
  8(o, t, s){   // 랜턴: flame flickers about its foot, glow with it
    for (const c of o.children){
      if (c.userData.part === 'fl'){
        const a = 1 + 0.06 * Math.sin(t * 23 + s * 3), b = 1 + 0.16 * flick(t, s);
        c.scale.set(a, b, a);
        c.position.set(LANTERN_FL.x * (1 - a), LANTERN_FL.y * (1 - b), LANTERN_FL.z * (1 - a));
      } else if (c.isSprite){
        const k = ITEM_FX_AT.lanternGlow * (1 + 0.07 * flick(t + 0.05, s));
        c.scale.set(k, k, 1);
      }
    }
  },
  14(o, t, s){   // 헤드셋: lights breathe
    const k = ITEM_FX_AT.headsetGlow * (1 + 0.12 * Math.sin(t * 2.2 + s));
    for (const c of o.children) if (c.isSprite) c.scale.set(k, k, 1);
  },
  16(o, t, s){   // 제트팩: fire runs longer/shorter from the nozzles
    for (const c of o.children){
      if (c.userData.part === 'fl'){
        const b = 1 + 0.13 * flick(t * 1.7, s);
        c.scale.set(1, b, 1); c.position.set(0, ITEM_FX_AT.jetNozzle * (1 - b), 0);
      } else if (c.isSprite){
        const k = ITEM_FX_AT.jetGlow * (1 + 0.08 * flick(t * 1.7 + 0.06, s + c.position.x));
        c.scale.set(k, k, 1);
      }
    }
  },
  19(o, t, s){   // 왕관: twinkles come and go
    let i = 0;
    for (const c of o.children) if (c.isSprite){
      const u = c.userData, b = u.s0 || (u.s0 = c.scale.x);
      const k = b * (0.3 + 0.7 * Math.max(0, Math.sin(t * 2.1 + s + i * 2.4)));
      c.scale.set(k, k, 1); i++;
    }
  },
  20(o, t, s){   // 상한가 검: sparks drift up the blade, the point twinkles
    let i = 0;
    for (const c of o.children){
      if (!c.isSprite) continue;
      const u = c.userData;
      if (!u.p0){ u.p0 = c.position.clone(); u.s0 = c.scale.x; }
      if (c.material.userData.spark){
        const f = (t * 0.5 + s * 0.37 + i * 0.29) % 1, k = u.s0 * Math.sin(f * Math.PI);
        c.position.copy(u.p0).addScaledVector(SWORD_UP, f * ITEM_FX_AT.sparkRise); c.scale.set(k, k, 1);
      } else if (c.material.userData.tw){
        const k = u.s0 * (0.45 + 0.55 * Math.max(0, Math.sin(t * 2.6 + s)));
        c.scale.set(k, k, 1);
      }
      i++;
    }
  },
};

/* ---------------- Avatar ---------------- */
function spriteMat(map, opacity){
  const o = { transparent: true, depthTest: false, depthWrite: false };
  if (map) o.map = map;
  if (opacity != null) o.opacity = opacity;
  return new T.SpriteMaterial(o);
}
function addSprite(parent, mat, sx, sy, order, visible){
  const s = new T.Sprite(mat);
  s.scale.set(sx, sy, 1); s.renderOrder = order;
  if (!visible) s.visible = false;
  parent.add(s);
  return s;
}

class Avatar {
  constructor(o){
    this.isMe = !!o.isMe; this.name = o.name;
    const seq = G.avatarSeq || 0; G.avatarSeq = seq + 1;
    this.seed = seq * 1.7;
    this.color = ((o.color | 0) % BODY.length + BODY.length) % BODY.length;
    this.look = cleanLook(o.look);
    this.g = new T.Group(); G.scene.add(this.g);
    this.p = makeAnt(this.look, this.color, o.name, this.isMe); this.g.add(this.p.g);
    this.labelMat = spriteMat(G.canvasTex(nameCanvas(o.name, this.isMe)));
    this.label = addSprite(this.g, this.labelMat, 1.64, 0.36, 10, true);
    this.chatMat = spriteMat(null, 0);
    this.chatSprite = addSprite(this.g, this.chatMat, CHAT_W * 0.0032, CHAT_H * 0.0032, 11, false);
    this.chatText = null; this.chatAt = 0; this.chatUntil = 0; this.chatBoxTop = 0;
    this.bubbleMat = spriteMat(null, 0);
    this.bubble = addSprite(this.g, this.bubbleMat, 1.36, 0.34, 12, false);
    this.avgMat = spriteMat(null);
    this.avgSprite = addSprite(this.g, this.avgMat, 1.5, 0.28, 10, false);
    this.lotMat = spriteMat(null, 0);
    this.lotSprite = addSprite(this.g, this.lotMat, LOT_W, LOT_H, 13, false);
    this.lotW = null; this.lotAt = 0; this.lotOn = false; this.lotOp = 0;
    this.avg = null; this.avgKey = '';
    this.setAvg(o.avg || null);
    this.x = o.x || 0; this.z = o.z || 0; this.r = o.r != null ? o.r : Math.PI;
    this.tx = this.x; this.tz = this.z; this.tr = this.r;
    this.sitting = false; this.speed = 0; this.phase = 0; this.emote = null; this.emoteAt = 0;
    this.glow = false; this.sticks = null;
    // prop: 0 nothing, 1 응원봉, 2 죽창, 3 가방, 4+ shop items
    this.prop = 0; this.spear = null; this.gripL = new T.Vector3(); this.gripR = new T.Vector3();
    this.bag = null;
    // per-slot shop items, their copies, two-hand rig points, 후원 모자
    this.items = { g: 0, b: 0, k: 0, w: 0 }; this.itemObj = {}; this.rigL = null; this.rigR = null; this.hatOn = false;
    this.shadesOff = !!o.shadesOff; this.shades = null;
    this.setShades(o.name === G.BRAND && !this.shadesOff);
  }
  // another look (or body colour): a new model in the same root; held things and wear are put back on
  setLook(look, color){
    look = cleanLook(look);
    if (color != null) color = ((color | 0) % BODY.length + BODY.length) % BODY.length; else color = this.color;
    if (look === this.look && color === this.color) return;
    this.look = look; this.color = color;
    const old = this.p, prop = this.prop, worn = { b: this.items.b, k: this.items.k, w: this.items.w }, hat = this.hatOn;
    this.g.remove(old.g); old.mats.forEach(m => m.dispose());
    this.p = makeAnt(look, color, this.name, this.isMe); this.g.add(this.p.g);
    this.glow = false; this.sticks = null; this.spear = null; this.bag = null; this.hat = null; this.shades = null;
    this.itemObj = {}; this.items = { g: 0, b: 0, k: 0, w: 0 }; this.rigL = this.rigR = null; this.prop = 0;
    this.setProp(prop);
    for (const f of ['b', 'k', 'w']) this.setWear(f, worn[f]);
    this.setHat(hat);
    this.setShades(this.name === G.BRAND && !this.shadesOff);
  }
  setName(name, force){
    this.setShades(name === G.BRAND && !this.shadesOff);   // the operator wears sunglasses
    if (name === this.name && !force) return;
    this.name = name;
    if (this.p.setName) this.p.setName(name);
    const old = this.labelMat.map;
    this.labelMat.map = G.canvasTex(nameCanvas(name, this.isMe)); this.labelMat.needsUpdate = true;
    old.dispose();
  }
  // redraw only when stock / price / side changes (or forced after fonts load)
  setAvg(avg, force){
    this.avg = G.FEATURES.avg ? G.cleanAvg(avg) : null;   // (평단 switched off: no floor chips over anyone)
    if (!this.avg){ this.avgSprite.visible = false; this.avgKey = ''; return; }
    const dir = avgDir(this.avg), key = this.avg.s + ':' + this.avg.p + ':' + dir;
    this.avgSprite.visible = true;
    if (key === this.avgKey && !force) return;
    this.avgKey = key;
    const old = this.avgMat.map;
    this.avgMat.map = G.canvasTex(avgCanvas(this.avg, dir)); this.avgMat.needsUpdate = true;
    if (old) old.dispose();
  }
  say(text){
    const old = this.chatMat.map, c = chatCanvas(text, this.isMe);
    this.chatMat.map = G.canvasTex(c); this.chatMat.needsUpdate = true; this.chatBoxTop = c.boxTop;
    if (old) old.dispose();
    this.chatText = text; this.lastLine = text; this.chatAt = performance.now();
    this.chatUntil = this.chatAt + Math.min(10000, 7000 + 100 * [...text].length);   // 7 s + 0.1 s per char, max 10 s
    this.chatSprite.visible = true;
    this.bubble.visible = false;   // a chat line replaces an emote bubble (the move goes on)
  }
  hush(){ this.chatSprite.visible = false; this.chatText = null; this.chatUntil = 0; }
  // a 접속 보상 티켓 result popping up on the name
  lotto(w){
    this.lotW = w; this.lotAt = performance.now(); this.lotOn = true; this.lotGlint = false; this.lotSpin = 1;
    if (this.isMe) lotCanvas(w, lotMe);
    else { this.lotMat.map = lotTexFor(w); this.lotMat.needsUpdate = true; this.lotSprite.visible = true; }
  }
  play(id){
    if (!G.hasOwn(EMOTES, id)) return;
    this.hush();
    this.emote = id; this.emoteAt = performance.now();
    this.bubbleMat.map = bubbleTex[id]; this.bubbleMat.needsUpdate = true; this.bubble.visible = true;
  }
  setGlow(on){
    on = !!on;
    if (on === this.glow) return;
    this.glow = on;
    if (on && !this.sticks){
      this.sticks = [this.p.armL, this.p.armR].map(arm => {
        const s = new T.Group(); s.position.set(0, -0.37, 0);   // through the fist
        const halo = new T.Sprite(haloMat); halo.position.y = 0.21; halo.scale.set(0.5, 0.62, 1);
        s.add(new T.Mesh(STICK_GEO, stickMat), halo); arm.add(s);
        return s;
      });
    }
    if (this.sticks) for (const s of this.sticks) s.visible = on;
  }
  wearShades(off){ this.shadesOff = !!off; this.setShades(this.name === G.BRAND && !this.shadesOff); }
  setShades(on){
    on = !!on;
    if (on && !this.shades){ this.shades = makeShades(); this.p.acc.add(this.shades); }
    if (this.shades) this.shades.visible = on;
  }
  setHat(on){ this.hatOn = !!on; this.fitWear(); }
  setProp(kind){
    kind = Number.isInteger(kind) && kind > 0 && fitsSlot('g', kind) ? kind : 0;
    this.prop = kind;
    this.setGlow(kind === 1);
    if (kind === 2 && !this.spear){ this.spear = new T.Mesh(SPEAR_GEO, spearMat); this.p.body.add(this.spear); }
    if (this.spear) this.spear.visible = kind === 2;
    if (kind === 3 && !this.bag){ this.bag = makeBag(); this.p.body.add(this.bag); }
    if (this.bag) this.bag.visible = kind === 3;
    this.showItem('g', kind >= 4 ? kind : 0);
  }
  setWear(slot, id){
    if (slot === 'b' || slot === 'k' || slot === 'w') this.showItem(slot, Number.isInteger(id) && fitsSlot(slot, id) ? id : 0);
  }
  showItem(slot, id){
    const cur = this.items[slot];
    if (cur === id) return;
    if (cur) this.itemObj[cur].visible = false;
    this.items[slot] = id;
    if (id){
      let o = this.itemObj[id];
      if (!o){
        o = this.itemObj[id] = G.itemTpl(id).obj.clone();
        (ITEM_LOOK[id].on === 'head' ? this.p.acc : this.p.body).add(o);
      }
      o.visible = true;
    }
    if (slot === 'g'){
      const tpl = id && !ITEM_LOOK[id].arm ? G.itemTpl(id) : null;
      this.rigL = tpl && tpl.l; this.rigR = tpl && tpl.r;
    }
    this.fitWear();
  }
  // 후원 모자 only with nothing on the head; the cape's collar hides under a 목도리
  fitWear(){
    const hat = this.hatOn && !this.items.w;
    if (hat && !this.hat){ this.hat = makeHat(); this.p.acc.add(this.hat); }
    if (this.hat) this.hat.visible = hat;
    const cape = this.itemObj[12];
    if (cape) for (const c of cape.children) if (c.userData.part === 'collar') c.visible = !this.items.k;
  }
  // case hangs from the right hand (or lies on the lap when sitting); cheer: 가즈아 weight 0–1
  holdBag(cheer){
    const b = this.bag, P = this.p;
    if (this.sitting && this.emote !== 'shoulder'){ bagLapAt(b.position); b.quaternion.copy(BAG_LAP_Q); return; }
    P.armR.updateMatrix();
    b.position.set(0, -P.armLen, 0).applyMatrix4(P.armR.matrix);
    const a = P.armR.rotation.x;
    b.rotation.set(Math.abs(a) < 0.8 ? a * BAG.follow : 0, 0, -BAG.cheerTilt * cheer);
  }
  // pole through both hands; during an emote (w) it moves to the right hand pointing up
  holdSpear(w){
    const sp = this.spear, P = this.p;
    sp.position.copy(this.gripR).addScaledVector(SPEAR_DIR, -(this.sitting ? SPEAR.belowSit : SPEAR.below));
    sp.quaternion.copy(SPEAR_Q);
    if (w > 0){
      P.armR.updateMatrix();
      _sc.set(0, -P.armLen, 0).applyMatrix4(P.armR.matrix).addScaledVector(SPEAR_UP, -SPEAR.grip1);
      sp.position.lerp(_sc, w); sp.quaternion.slerp(SPEAR_Q1, w);
    }
  }
  update(dt, t){
    const P = this.p, RM = G.reduceMotion, CLUB = G.CLUB;
    // the floor under me (the lounge's terraces): eased, so a step up or down is a small hop, not a jump
    const fy = G.floorY ? G.floorY(this.x, this.z) : 0;
    this.fy = this.fy == null || Math.abs(this.fy - fy) > 1 ? fy : this.fy + (fy - this.fy) * Math.min(1, dt * 14);
    this.g.position.set(this.x, this.fy, this.z);
    const ry = this.r;
    P.legL.rotation.set(0, 0, 0); P.legR.rotation.set(0, 0, 0);
    P.armL.rotation.set(0, 0, 0); P.armR.rotation.set(0, 0, 0);
    P.head.rotation.set(0, 0, 0); P.abd.rotation.set(0, 0, 0); P.body.rotation.set(0, 0, 0);
    P.antL.rotation.set(0.25, 0, -0.35); P.antR.rotation.set(0.25, 0, 0.35);
    P.brows[0].visible = P.brows[1].visible = P.frown.visible = false;
    P.eyes[0].scale.y = P.eyes[1].scale.y = P.eyeY;
    let by = 0;
    const moving = this.speed > 0.25 && !this.sitting;
    if (moving){
      this.phase += dt * this.speed * 4.2;
      const s = Math.sin(this.phase);
      P.legL.rotation.x = s * 0.65; P.legR.rotation.x = -s * 0.65;
      P.armL.rotation.x = -s * 0.5; P.armR.rotation.x = s * 0.5 * (this.prop === 3 ? BAG.swing : 1);
      by = Math.abs(Math.cos(this.phase)) * 0.045;
    } else if (!RM){
      by = Math.sin(t * 1.8 + this.seed) * 0.01;   // idle breathing
    }
    if (!RM){
      P.antL.rotation.x += Math.sin(t * 2.3 + this.seed) * 0.12;
      P.antR.rotation.x += Math.sin(t * 2.3 + this.seed + 0.8) * 0.12;
    }
    if (this.sitting){
      by = G.SEAT_Y - P.hip + 0.03;
      P.legL.rotation.x = P.legR.rotation.x = -1.45;
      P.armL.rotation.x = P.armR.rotation.x = -0.55;
      P.body.rotation.x = -0.26;   // sunk back into the bean bag, looking up a little
    }
    if (this.prop === 3 && !this.sitting) P.armR.rotation.z = -BAG.out;
    if (this.prop === 2){
      // both arms reach for the pole; it bobs a touch when walking
      const sw = moving ? Math.sin(this.phase) * 0.02 : 0, bob = moving ? Math.abs(Math.cos(this.phase)) * 0.02 : 0;
      _sc.set(sw, SPEAR.y + bob, SPEAR.z);
      spearGrip(P.armR.position, _sc, false, this.gripR); spearGrip(P.armL.position, _sc, true, this.gripL);
      aimArm(P.armR, this.gripR); aimArm(P.armL, this.gripL);
    }
    const look = this.prop >= 4 ? ITEM_LOOK[this.prop] : null;
    if (look && look.arm){
      const A = this.sitting && look.sit || look.arm;
      P.armR.rotation.x = A[0] + (moving ? Math.sin(this.phase) * 0.08 : 0); P.armR.rotation.z = A[1];
    }
    let ek = 0, ew = 0;
    if (this.emote){
      const e = (performance.now() - this.emoteAt) / 1000, dur = EMOTES[this.emote].dur;
      if (e > dur){ this.emote = null; this.bubble.visible = false; }
      else {
        const k = Math.min(1, e * 6) * Math.min(1, (dur - e) * 4);
        const mix = (a, b) => a + (b - a) * k;
        if (this.emote === 'gazua'){
          const wave = RM ? 0 : Math.sin(e * 14) * 0.15;
          P.armL.rotation.x = mix(P.armL.rotation.x, -2.85 + wave); P.armR.rotation.x = mix(P.armR.rotation.x, -2.85 - wave);
          P.armL.rotation.z = mix(P.armL.rotation.z, 0.3);
          P.armR.rotation.z = mix(P.armR.rotation.z, this.prop === 3 && !this.sitting ? -BAG.cheer : -0.3);
          if (!RM) by += Math.abs(Math.sin(e * Math.PI * 2.4)) * (this.sitting ? 0.08 : 0.32) * k;
        } else if (this.emote === 'clap'){
          // 박수: both hands come together in front of the chest, again and again
          const beat = RM ? 0.5 : 0.5 + 0.5 * Math.sin(e * Math.PI * 2 * 3.2);
          P.armL.rotation.x = mix(P.armL.rotation.x, -1.35); P.armR.rotation.x = mix(P.armR.rotation.x, -1.35);
          P.armL.rotation.z = mix(P.armL.rotation.z, -0.18 + 0.42 * beat); P.armR.rotation.z = mix(P.armR.rotation.z, 0.18 - 0.42 * beat);
          if (!RM) P.head.rotation.x += 0.06 * beat * k;
        } else {
          // 어깨 걸어: stand up on the bench, arms out over the shoulders (+x behind, -x in front)
          if (this.sitting){
            by = mix(by, 0.5);
            P.legL.rotation.x = mix(P.legL.rotation.x, 0); P.legR.rotation.x = mix(P.legR.rotation.x, 0);
          }
          P.armL.rotation.x = mix(P.armL.rotation.x, 0); P.armR.rotation.x = mix(P.armR.rotation.x, 0);
          P.armL.rotation.z = mix(P.armL.rotation.z, Math.PI / 2 + 0.06); P.armR.rotation.z = mix(P.armR.rotation.z, -(Math.PI / 2 + 0.06));
          P.armL.rotation.y = P.armR.rotation.y = 0.22 * k;
          if (!RM) P.body.rotation.z = Math.sin(Date.now() / 1000 * Math.PI * 1.2) * 0.09 * k;   // shared clock: rows sway as one
          P.brows[0].visible = P.brows[1].visible = P.frown.visible = k > 0.3;
          P.eyes[0].scale.y = P.eyes[1].scale.y = P.eyeY * (1 - 0.4 * k);
          P.antL.rotation.x -= 0.25 * k; P.antR.rotation.x -= 0.25 * k;
        }
        this.bubbleMat.opacity = k; ek = e; ew = k;
      }
    }
    // 클럽: seated ants hop on the beat; free hands go up (or a fist, every other ant)
    if (this.sitting && CLUB && CLUB.dance > 0.01 && CLUB.beat >= 0 && !this.emote && !RM){
      const k = CLUB.dance, n = Math.round(this.seed / 1.7), b = CLUB.beat + ((n * 37) % 10) * 0.006;
      const hop = Math.abs(Math.sin(Math.PI * b)), w = Math.sin(Math.PI * b * 0.5);
      by += 0.05 * hop * k;
      if (!this.prop || this.prop === 1){
        if (n % 2 === 0 || this.prop === 1){
          P.armL.rotation.x += (-2.7 + 0.2 * w - P.armL.rotation.x) * k; P.armR.rotation.x += (-2.7 - 0.2 * w - P.armR.rotation.x) * k;
          P.armL.rotation.z += (0.34 + 0.14 * w - P.armL.rotation.z) * k; P.armR.rotation.z += (-0.34 + 0.14 * w - P.armR.rotation.z) * k;
        } else {
          P.armR.rotation.x += (-2.25 - 0.55 * hop - P.armR.rotation.x) * k;
          P.armR.rotation.z += (-0.18 - P.armR.rotation.z) * k;
        }
      }
      P.head.rotation.x += 0.13 * hop * k;
    }
    if (this.glow){ holdStick(this.sticks[0], P.armL, -1); holdStick(this.sticks[1], P.armR, 1); }
    if (this.prop === 2) this.holdSpear(ew);
    if (this.prop === 3) this.holdBag(this.emote === 'gazua' && !this.sitting ? ew : 0);
    if (look){
      if (look.arm){ P.armR.updateMatrix(); this.itemObj[this.prop].position.set(0, -P.armLen, 0).applyMatrix4(P.armR.matrix); }
      else if (this.rigR){ aimArm(P.armR, this.rigR); aimArm(P.armL, this.rigL); }   // two-hand things keep the hands on them
    }
    if (!RM){
      for (const f of WEAR){ const id = this.items[f]; if (id && ITEM_FX[id]) ITEM_FX[id](this.itemObj[id], t, this.seed); }
      if (this.glow){ const k = 1 + 0.07 * Math.sin(t * 3.1 + this.seed); for (const st of this.sticks) st.children[1].scale.set(0.5 * k, 0.62 * k, 1); }
    }
    if (P.smile) P.smile.visible = !P.frown.visible;
    P.body.position.y = by;
    this.g.rotation.y = ry;
    const ly = P.labelY - 2.0;   // (a shorter look carries its name a little lower)
    by += ly;
    this.label.position.y = 2.0 + by;
    this.avgSprite.position.y = 2.25 + by;
    if (this.chatSprite.visible){
      const now = performance.now();
      if (now >= this.chatUntil) this.hush();
      else {
        this.chatMat.opacity = Math.min(1, (now - this.chatAt) / 160) * Math.min(1, (this.chatUntil - now) / 500);
        this.chatSprite.position.y = (this.avg ? 2.77 : 2.55) + by;
      }
    }
    // emote bubble: above the name, or on top of the chat box
    if (this.bubble.visible){
      const base = this.chatSprite.visible ? this.chatSprite.position.y + CHAT_H * 0.0016 - this.chatBoxTop * 0.0032 + 0.18
        : 2.45 + (this.avg ? 0.24 : 0) + by;
      this.bubble.position.y = base + ek * 0.08;
    }
    // ticket coin / 꽝 standing on the name: pops in, coin spins 1.5 turns then "띠링", drifts up as it fades
    if (this.lotOn){
      const e = (performance.now() - this.lotAt) / 1000;
      if (e > LOT_DUR){ this.lotOn = false; this.lotSprite.visible = false; }
      else {
        const k = Math.min(1, e / 0.3) - 1, out = Math.max(0, 1 - (LOT_DUR - e) / LOT_FADE);
        let pop = RM ? 1 : 0.55 + 0.45 * (1 + 2.70158 * k * k * k + 1.70158 * k * k);   // ease-out-back
        const coin = this.lotW > 0 && !RM, ts = (e - 0.1) / 0.6;
        this.lotSpin = coin && ts > 0 && ts < 1 ? Math.max(0.06, Math.abs(Math.cos(3 * Math.PI * (1 - (1 - ts) * (1 - ts))))) : 1;
        if (coin && e >= 0.7 && e < 0.95) pop *= 1 + 0.09 * Math.sin(Math.PI * (e - 0.7) / 0.25);
        const glint = coin && e >= 0.7 && e < 1.2;
        if (glint !== this.lotGlint){
          this.lotGlint = glint;
          if (this.isMe) lotCanvas(this.lotW, lotMe, glint);
          else { this.lotMat.map = lotTexFor(this.lotW, glint); this.lotMat.needsUpdate = true; }
        }
        this.lotSprite.scale.set(LOT_W * pop * this.lotSpin, LOT_H * pop, 1);
        this.lotSprite.position.y = 2.16 + by + LOT_LIFT * pop + (RM ? 0 : 0.15 * out);
        this.lotOp = Math.min(1, e * 8) * (1 - out);
        this.lotMat.opacity = this.lotOp;
      }
    }
  }
  dispose(){
    G.scene.remove(this.g);
    this.labelMat.map.dispose(); this.labelMat.dispose();
    if (this.chatMat.map) this.chatMat.map.dispose();
    this.chatMat.dispose(); this.bubbleMat.dispose(); this.lotMat.dispose();
    if (this.avgMat.map) this.avgMat.map.dispose();
    this.avgMat.dispose();
    this.p.mats.forEach(m => m.dispose());
    this.g.clear();
  }
}

Object.assign(G, {
  rrect, BODY, LOOKS, LOOK_IDS, cleanLook, buildLook, avgLabel, EMOTES, buildBubbles, buildLot, lin, ITEMS, ITEM_OF, ITEM_BY_ID, WEAR, SLOT_VERB, fitsSlot,
  eul, eun, shopHits, drawShopText, inShop, deskHits, drawDeskText, HAT, drawHat, bakeGeo, place, SHADES, ITEM_FX_AT, Avatar,
});

// side effects, in the reference order
export function init(){
  const canvasTex = G.canvasTex, gc = G.gc, ROOM = G.ROOM;

  // ant parts
  SPH = G.SPH = new T.SphereGeometry(1, 24, 16);
  LIMB = new T.CylinderGeometry(0.045, 0.038, 1, 8);
  eyeMat = new T.MeshStandardMaterial({ color: '#f4f0e8', roughness: 0.3 });
  pupilMat = new T.MeshStandardMaterial({ color: '#0d0c0b', roughness: 0.2 });
  shadowMat = new T.MeshBasicMaterial({ map: canvasTex(gc), color: '#000000', transparent: true, opacity: 0.55, depthWrite: false });
  SHADOW_GEO = new T.PlaneGeometry(1.1, 1.1);
  BROW_GEO = new T.BoxGeometry(0.12, 0.03, 0.03);
  FROWN_GEO = new T.TorusGeometry(0.048, 0.012, 6, 16, Math.PI);
  setKit({ SPH, LIMB, eyeMat, pupilMat, BROW_GEO, FROWN_GEO });

  buildBubbles();

  lotMe = G.lotMe = $('#lotMe');
  lotTexFor(0); lotTexFor(1); lotTexFor(1, true);

  // 응원봉
  STICK_GEO = buildStickGeo();
  stickMat = new T.MeshBasicMaterial({ vertexColors: true });
  haloMat = new T.SpriteMaterial({ map: canvasTex(gc), color: lin('#ffc93c'), transparent: true, opacity: 0.55, blending: T.AdditiveBlending, depthWrite: false });
  _gq = new T.Quaternion(); _ge = new T.Euler();

  // 죽창 (two-sided so the hollow shows through the cut)
  SPEAR_GEO = buildSpearGeo();
  spearMat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.34, metalness: 0.05, side: T.DoubleSide });
  Y_UP = new T.Vector3(0, 1, 0);
  SPEAR_DIR = new T.Vector3(Math.sin(SPEAR.side) * Math.cos(SPEAR.fwd), Math.cos(SPEAR.side) * Math.cos(SPEAR.fwd), Math.sin(SPEAR.fwd)).normalize();
  SPEAR_Q = new T.Quaternion().setFromUnitVectors(Y_UP, SPEAR_DIR);
  SPEAR_UP = new T.Vector3(...SPEAR.up).normalize();
  SPEAR_Q1 = new T.Quaternion().setFromUnitVectors(Y_UP, SPEAR_UP);
  _sv = new T.Vector3(); _sc = new T.Vector3();

  // 가방 (lap pose: long side across, latches up, handle toward the knees, tipped down)
  BAG_GEO = buildBagGeo();
  bagMat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.06 });
  bagMetal = new T.MeshStandardMaterial({ color: lin(BAG.metal), roughness: 0.32, metalness: 0.45 });
  BAG_LAP_Q = new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(
    new T.Vector3(0, -1, 0), new T.Vector3(0, 0, 1), new T.Vector3(-1, 0, 0)))
    .premultiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), BAG.lapTilt));
  _bagMid = new T.Vector3();

  // 24시 편의점: L-desk in the back right corner, the 알바생 behind it
  SHOP = G.SHOP = { x0: ROOM.x1 - 3.2, z0: ROOM.z1 - 2.3, d: 0.75, h: 0.95 };
  SHOP.front = { x: (SHOP.x0 + ROOM.x1) / 2, z: SHOP.z0 - 0.75 };
  SHOP.keeper = { x: ROOM.x1 - 1.2, z: ROOM.z1 - 0.75 };
  if (G.FEATURES.corners){
    const { x0, z0, d, h } = SHOP, X1 = ROOM.x1, Z1 = ROOM.z1;
    shopLabels = buildDesk(h,
      [[x0, X1, z0, z0 + d], [x0, x0 + d, z0 + d, Z1]],
      new T.MeshStandardMaterial({ color: '#5b3b27', roughness: 0.62 }),
      new T.MeshStandardMaterial({ color: '#c08a55', roughness: 0.45 }),
      [[(x0 + X1) / 2, z0 - 0.004, Math.PI], [x0 - 0.004, (z0 + Z1) / 2, -Math.PI / 2]],
      shopLabelTex, shopHits);
  }

  // 후원 전용 창구: the mirrored L in the back left corner, the 상담사 behind it
  DESK2 = G.DESK2 = { x1: ROOM.x0 + 3.2, z0: ROOM.z1 - 2.3, d: 0.75, h: 0.95 };
  DESK2.front = { x: (ROOM.x0 + DESK2.x1) / 2, z: DESK2.z0 - 0.75 };
  DESK2.agent = { x: ROOM.x0 + 1.2, z: ROOM.z1 - 0.75 };
  if (G.FEATURES.corners){
    const { x1, z0, d, h } = DESK2, X0 = ROOM.x0, Z1 = ROOM.z1;
    deskLabels = buildDesk(h,
      [[X0, x1, z0, z0 + d], [x1 - d, x1, z0 + d, Z1]],
      new T.MeshStandardMaterial({ color: '#22304a', roughness: 0.6 }),
      new T.MeshStandardMaterial({ color: '#e9e5dc', roughness: 0.35 }),
      [[(X0 + x1) / 2, z0 - 0.004, Math.PI], [x1 + 0.004, (z0 + Z1) / 2, Math.PI / 2]],
      deskLabelTex, deskHits);
  }

  // 후원 모자
  HAT_CROWN = new T.SphereGeometry(1, 40, 16, 0, Math.PI * 2, 0, Math.PI / 2);
  HAT_VISOR = new T.CylinderGeometry(1, 1, 1, 28, 1, false, -Math.PI / 2, Math.PI);
  HAT_BUTTON = new T.SphereGeometry(1, 12, 8);
  HAT_BOX = new T.BoxGeometry(1, 1, 1);
  hatCanvas = document.createElement('canvas'); hatCanvas.width = 2048; hatCanvas.height = 512;
  hatTex = canvasTex(hatCanvas);
  drawHat();
  hatMat = new T.MeshStandardMaterial({ map: hatTex, roughness: 0.78 });
  hatTopMat = new T.MeshStandardMaterial({ color: lin(HAT.color), roughness: 0.78 });
  hatMetal = new T.MeshStandardMaterial({ color: lin('#d6dbe2'), metalness: 0.6, roughness: 0.32 });
  HAT_TOP_GEO = bakeGeo([
    [HAT_VISOR, place(new T.Vector3(0, 0.006, 0.2), new T.Quaternion().setFromEuler(new T.Euler(0.16, 0, 0)), new T.Vector3(0.21, 0.022, 0.25))],
    [HAT_BUTTON, place(new T.Vector3(0, HAT_R[1], 0), new T.Quaternion(), new T.Vector3(0.028, 0.02, 0.028))],
  ]);
  HAT_BUCKLE_GEO = buildBuckleGeo();

  // 선글라스: two round lenses, rims and the bridge
  SHADES_LENS_GEO = bakeGeo([-1, 1].map(side => [SPH, shadesAt(side, new T.Vector3(SHADES.rx, SHADES.ry, SHADES.depth))]));
  SHADES_FRAME_GEO = bakeGeo([
    ...[-1, 1].map(side => [new T.TorusGeometry(1, SHADES.rim, 8, 40), shadesAt(side, new T.Vector3(SHADES.rx, SHADES.ry, SHADES.rx))]),
    [new T.TorusGeometry(0.022, 0.0075, 6, 14, Math.PI), place(new T.Vector3(0, SHADES.y + 0.01, SHADES.z + 0.012), new T.Quaternion(), new T.Vector3(1, 1, 1))],
  ]);
  shadesLensMat = new T.MeshStandardMaterial({ color: lin('#0e0f12'), roughness: 0.12, metalness: 0.55 });
  shadesFrameMat = new T.MeshStandardMaterial({ color: lin('#141518'), roughness: 0.4, metalness: 0.3 });

  // item FX anchors
  LANTERN_FL = new T.Vector3(0, ITEM_FX_AT.lanternY + ITEM_FX_AT.lanternFlame, 0);
  SWORD_UP = new T.Vector3(-Math.sin(ITEM_FX_AT.swordLean), Math.cos(ITEM_FX_AT.swordLean), 0);
}
