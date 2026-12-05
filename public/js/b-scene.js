// b-scene: renderer, camera, lights, the room, wall signs, the front-wall boards (+ glow, SOXL screen, ticker),
// the back-wall ad board (ads.json), the lounge (bean bags, tables, trees: lounge-build.js) and the click marker.
import { G, $ } from './g.js';
import { buildLounge, SEAT_TOP } from './lounge-build.js';
import { OBSTACLES, pushOut, ROOM as LROOM, ARC, SCREENS, mktAt, arcPt, inRoom, clampRoom, floorY } from './lounge.js';
import { DOOR, STUDIO_OPEN } from './studio.js';
const T = window.THREE;

// ---- constant tables (need nothing from other modules) ----
const ROOM = { ...LROOM, h: 13 };   // (one source of truth: lounge.js)
const RW = ROOM.x1 - ROOM.x0, RD = ROOM.z1 - ROOM.z0;
const RX = (ROOM.x0 + ROOM.x1) / 2, RZ = (ROOM.z0 + ROOM.z1) / 2;

// the side walls, just behind where the curve ends, at the LED wall's height: on the left the 시장 한눈에 screen
// (v-mktwall.js), on the right the 홍보 공간, 2 × 6 banner spots 1–12 (top left first, as you face it)
const AD = { z0: ARC.cz + 0.3, z1: ARC.cz + 10.3, bottom: SCREENS.board.y0, top: SCREENS.board.y0 + SCREENS.board.h, border: 0.22, cols: 2, rows: 6 };
AD.w = AD.z1 - AD.z0; AD.zc = (AD.z0 + AD.z1) / 2;
AD.h = AD.top - AD.bottom;
AD.y = (AD.top + AD.bottom) / 2;
AD.fw = AD.w - 2 * AD.border;
AD.fh = AD.h - 2 * AD.border;
AD.per = AD.cols * AD.rows;
// the two panels: the wall they hang on and the way they face (nx: +1 the left wall, facing +x; -1 the right wall)
const AD_PANELS = [{ wx: ROOM.x1, nx: -1, ry: -Math.PI / 2 }];
// a point on panel p: lx across it (+ to the right as you face it), ly up from its middle, off out from the wall
const adAt = (p, lx, ly, off) => { const P = AD_PANELS[p]; return new T.Vector3(P.wx + P.nx * off, AD.y + ly, AD.zc - P.nx * lx); };
// the offer card: a whole free row (both spots, a little inset), drawn at ppu pixels per room unit; on a lone free
// spot it is shown shrunk to fit
const AD_TEXT = { inset: 0.05, ppu: 300 };
const ADS = { every: 5 * 60 * 1000, px: 1024, inset: 0.05, cw: AD.fw / AD.cols, ch: AD.fh / AD.rows, n: AD_PANELS.length * AD.per };
AD_TEXT.w = AD.fw - 2 * AD_TEXT.inset; AD_TEXT.h = ADS.ch - 2 * AD_TEXT.inset;
const adsState = { text: null, list: [], shown: new Map(), failed: new Set(), busy: false, card: null };

const SEAT_Y = SEAT_TOP;   // bean bags: an ant sinks in this far

// a strip of the curved wall (a slice of cylinder round ARC seen from inside): phi0..phi1 (left to right), y0..y1.
// Its texture reads left to right from inside the room.
function arcGeometry(r, phi0, phi1, y0, y1, segs){
  const g = new T.CylinderGeometry(r, r, y1 - y0, segs || Math.max(8, Math.ceil((phi1 - phi0) * 48)), 1, true, Math.PI - phi1, phi1 - phi0);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i));
  g.translate(ARC.cx, (y0 + y1) / 2, ARC.cz);
  return g;
}
function arcMesh(r, phi0, phi1, y0, y1, mat, segs){
  mat.side = T.BackSide;
  const m = new T.Mesh(arcGeometry(r, phi0, phi1, y0, y1, segs), mat);
  scene.add(m); return m;
}

// 준비중: where the shut 시황룸 door sits on the back wall (between the left back corner and the tree beside the 메모판)
const BACK_DOOR_X = -19.2;
// the curved front wall, with the doorway to the 시황룸 just left of the 시황 screen
function curvedWallWithDoor(scene, wallMat, woodMat){
  const hw = DOOR.w / 2 / ARC.r, d0 = DOOR.phi - hw, d1 = DOOR.phi + hw, H = Math.PI / 2;
  const R = ARC.r;
  if (!STUDIO_OPEN){
    // 준비중: the curve stays whole, and the shut door hangs on the back wall instead (left of the 메모판, past the tree)
    arcMesh(R, -H, H, 0, ROOM.h, skinned(wallMat, R * Math.PI, ROOM.h, 0.9));
    arcMesh(R - 0.02, -H, H, 0, 1.1, skinned(woodMat, R * Math.PI, 1.1, 1));
  } else {
  arcMesh(R, -H, d0, 0, ROOM.h, skinned(wallMat, R * (d0 + H), ROOM.h, 0.9)); arcMesh(R, d1, H, 0, ROOM.h, skinned(wallMat, R * (H - d1), ROOM.h, 0.9));
  arcMesh(R, d0, d1, DOOR.h, ROOM.h, skinned(wallMat, R * (d1 - d0), ROOM.h - DOOR.h, 0.9, ROOM.h), 4);
  arcMesh(R - 0.02, -H, d0, 0, 1.1, skinned(woodMat, R * (d0 + H), 1.1, 1)); arcMesh(R - 0.02, d1, H, 0, 1.1, skinned(woodMat, R * (H - d1), 1.1, 1));
  }
  // the rest is built facing the room in the doorway's own frame (x along the wall, +z into the room)
  const dp = arcPt(DOOR.phi, ARC.r), grp = new T.Group();
  if (STUDIO_OPEN){ grp.position.set(dp.x, 0, dp.z); grp.rotation.y = -DOOR.phi; }
  else { grp.position.set(BACK_DOOR_X, 0, ROOM.z1 - 0.03); grp.rotation.y = Math.PI; }
  scene.add(grp);
  const add = m => { grp.add(m); return m; };
  const z = 0;
  // a lit blue frame round the opening, and the sign over it
  const frame = new T.MeshStandardMaterial({ color: '#3f6cff', roughness: 0.35, metalness: 0.3, emissive: '#1a3bb0' });
  const xc = 0, w = DOOR.w;
  for (const x of [-w / 2 - 0.07, w / 2 + 0.07]){ const p = new T.Mesh(new T.BoxGeometry(0.14, DOOR.h + 0.14, 0.14), frame); p.position.set(x, (DOOR.h + 0.14) / 2, z + 0.08); add(p); }
  const top = new T.Mesh(new T.BoxGeometry(w + 0.28, 0.14, 0.14), frame); top.position.set(xc, DOOR.h + 0.07, z + 0.08); add(top);
  const c = document.createElement('canvas'); c.width = 640; c.height = 240;
  const g = c.getContext('2d');
  const draw = () => {
    g.fillStyle = '#0b1430'; g.fillRect(0, 0, 640, 240);
    g.strokeStyle = '#3f6cff'; g.lineWidth = 8; g.strokeRect(4, 4, 632, 232);
    g.fillStyle = STUDIO_OPEN ? '#ff2b3a' : '#c4501f'; g.fillRect(28, 32, 196, 74);
    g.fillStyle = '#fff'; g.font = '700 48px ' + G.UI; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(STUDIO_OPEN ? 'ON AIR' : 'SOON', 126, 71);
    g.textAlign = 'left'; g.fillStyle = '#fff'; g.font = '700 78px ' + G.UI; g.fillText('시황룸', 248, 72);
    g.fillStyle = STUDIO_OPEN ? '#9fb4ff' : '#f2c94c';
    const sub = STUDIO_OPEN ? '개미 앵커의 시황 방송 ↑' : '준비중 · 지금은 맞은편 시황 스크린에서';
    let fs = 40; do { g.font = '600 ' + fs + 'px ' + G.UI; } while (g.measureText(sub).width > 580 && --fs > 24);
    g.fillText(sub, 30, 176);
    signTex.needsUpdate = true;
  };
  const signTex = canvasTex(c);
  draw();
  if (document.fonts) document.fonts.load('700 78px ' + G.UI, '시황룸 개미 앵커의 방송 ON AIR ↑').then(draw).catch(() => {});
  const sign = new T.Mesh(new T.PlaneGeometry(2.0, 0.75), new T.MeshBasicMaterial({ map: signTex, toneMapped: false }));
  sign.position.set(xc, DOOR.h + 0.62, z + 0.09); add(sign);
  // a pool of light on the floor in front of the doorway, so it reads from across the room
  const pc = document.createElement('canvas'); pc.width = pc.height = 128;
  const pg = pc.getContext('2d'), gr = pg.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); pg.fillStyle = gr; pg.fillRect(0, 0, 128, 128);
  const pool = new T.Mesh(new T.PlaneGeometry(3.2, 2.4).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: new T.CanvasTexture(pc), color: '#5a7dff', transparent: true, opacity: 0.35, blending: T.AdditiveBlending, depthWrite: false }));
  pool.position.set(xc, 0.016, z + 0.9); add(pool);
  if (!STUDIO_OPEN){
    // 준비중: two shut doors (smoked glass in dark frames) with a notice on them
    const glass = new T.MeshStandardMaterial({ color: '#1a2233', roughness: 0.25, metalness: 0.5 });
    const rail = new T.MeshStandardMaterial({ color: '#2b3142', roughness: 0.4, metalness: 0.7 });
    for (const sx of [-1, 1]){
      const d = new T.Mesh(new T.BoxGeometry(w / 2 - 0.02, DOOR.h - 0.02, 0.06), glass);
      d.position.set(xc + sx * w / 4, DOOR.h / 2, z + 0.04); add(d);
      const h = new T.Mesh(new T.BoxGeometry(0.04, 0.9, 0.05), rail); h.position.set(xc + sx * 0.09, 1.15, z + 0.1); add(h);
    }
    const nc = document.createElement('canvas'); nc.width = 512; nc.height = 360;
    const n = nc.getContext('2d');
    const drawN = () => {
      n.fillStyle = '#f6efd9'; n.fillRect(0, 0, 512, 360);
      n.fillStyle = '#c4501f'; n.fillRect(0, 0, 512, 90);
      n.fillStyle = '#fff'; n.font = '700 58px ' + G.UI; n.textAlign = 'center'; n.textBaseline = 'middle'; n.fillText('준비중', 256, 47);
      n.fillStyle = '#16181d'; n.font = '700 40px ' + G.UI; n.fillText('시황룸 오픈 예정', 256, 150);
      n.font = '500 30px ' + G.UI; n.fillText('사람이 많아지면 문이 열려요', 256, 214);
      n.fillStyle = '#3a4da8'; n.font = '600 28px ' + G.UI; n.fillText('지금은 맞은편 시황 스크린에서', 256, 290);
      nTex.needsUpdate = true;
    };
    const nTex = canvasTex(nc); drawN();
    if (document.fonts) document.fonts.load('700 58px ' + G.UI, '준비중 시황룸 오픈 예정 사람이 많아지면 문이 열려요 지금은 맞은편 시황 스크린에서').then(drawN).catch(() => {});
    const note = new T.Mesh(new T.PlaneGeometry(1.2, 0.84), new T.MeshBasicMaterial({ map: nTex, toneMapped: false }));
    note.position.set(xc, 1.7, z + 0.08); add(note);
  }
}

// ---- module state filled in by init() ----
let scene, camera, maxAniso = 1;
let TICKER;
let frameMat, glowMat;
let adCanvases = [], adTextCanvas, adTexs = [], adTextTex, adTexts = [];
const signs = [];

function canvasTex(c, repeat){
  const tex = new T.CanvasTexture(c);
  tex.encoding = T.sRGBEncoding;
  tex.anisotropy = maxAniso;
  if (repeat) tex.wrapS = tex.wrapT = T.RepeatWrapping;
  return tex;
}

const boldFont = px => '700 ' + px + 'px ' + G.UI;

// ---- the room ----
// a material whose canvas texture tiles every `period` m across a surface w wide (and every vperiod m up it)
function skinned(mat, w, h, period, vperiod){
  const m = mat.clone();
  if (mat.map){ m.map = mat.map.clone(); m.map.needsUpdate = true; m.map.repeat.set(w / period, h / (vperiod || h)); }
  return m;
}
function canvasOf(w, h, draw){ const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return c; }

function buildRoom(){
  // the media-studio look (after the Nasdaq / HKEX studios): a black glossy epoxy floor with fine flecks and faint 2.4 m
  // joints, blue LED lines set in the floor along the curve, navy fabric-stripe walls, a near-black ceiling
  let seed = 5;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const fc = canvasOf(512, 512, (f, w, h) => {
    f.fillStyle = '#0b0d12'; f.fillRect(0, 0, w, h);
    for (let i = 0; i < 2500; i++){ const v = 20 + rand() * 30; f.fillStyle = `rgba(${v},${v},${v + 12},.5)`; f.fillRect(rand() * w, rand() * h, 1.5, 1.5); }
    f.strokeStyle = 'rgba(70,110,200,.18)'; f.lineWidth = 2; f.strokeRect(1, 1, w - 2, h - 2);
  });
  const floorTex = canvasTex(fc, true); floorTex.repeat.set(RW / 2.4, RD / 2.4);
  const floor = new T.Mesh(new T.PlaneGeometry(RW, RD),
    new T.MeshStandardMaterial({ map: floorTex, roughness: 0.16, metalness: 0.45 }));
  floor.rotation.x = -Math.PI / 2; floor.position.set(RX, 0, RZ); scene.add(floor);
  G.floorMesh = floor;
  // the LED lines: round the inside of the rows, along the walkway under the screens and in front of the planters
  // (broken where the newsroom's set stands), each with a soft glow either side
  const inlay = new T.MeshBasicMaterial({ color: '#2f6bff', transparent: true, opacity: 0.85, toneMapped: false });
  const halo = new T.MeshBasicMaterial({ color: '#1d3fae', transparent: true, opacity: 0.18, blending: T.AdditiveBlending, depthWrite: false });
  const floorArc = (r0, r1, a0, a1, mat, y) => {
    const g = new T.RingGeometry(r0, r1, Math.ceil((a1 - a0) * 80), 1, Math.PI / 2 - a1, a1 - a0).rotateX(-Math.PI / 2);
    g.translate(ARC.cx, y, ARC.cz); scene.add(new T.Mesh(g, mat));
  };
  const setGap = 5.2 / 22.2;
  for (const [r, spans] of [[5.6, [[-1.35, 1.35]]], [18.0, [[-1.35, 1.35]]], [22.2, [[-1.35, -setGap], [setGap, 1.35]]]]){
    for (const [a0, a1] of spans){ floorArc(r, r + 0.06, a0, a1, inlay, 0.008); if (r > 10) floorArc(r - 0.35, r + 0.41, a0, a1, halo, 0.007); }
  }

  // walls, each with a low wood band
  // walls: navy fabric in 0.9 m stripes (a darker panel, a faint blue seam); the low band: dark navy with a blue line
  const wallTex = canvasTex(canvasOf(256, 256, (x, w, h) => {
    x.fillStyle = '#121c3a'; x.fillRect(0, 0, w, h); x.fillStyle = '#0a1128'; x.fillRect(0, 0, w * 0.18, h);
    x.fillStyle = 'rgba(90,130,255,.25)'; x.fillRect(w * 0.18, 0, 3, h);
  }), true);
  const bandTex = canvasTex(canvasOf(64, 64, (x, w, h) => { x.fillStyle = '#0d1226'; x.fillRect(0, 0, w, h); x.fillStyle = '#3f6cff'; x.fillRect(0, 2, w, 3); }), true);
  const wallMat = new T.MeshStandardMaterial({ map: wallTex, roughness: 0.9 });
  const woodMat = new T.MeshStandardMaterial({ map: bandTex, roughness: 0.7 });
  const up = new T.Vector3(0, 1, 0);
  // the curved front wall (with the doorway), the side walls from where the curve ends, the back wall
  curvedWallWithDoor(scene, wallMat, woodMat);
  const SD = ROOM.z1 - ARC.cz, SZ = (ROOM.z1 + ARC.cz) / 2;
  const wallDefs = [
    [SD, ROOM.x0, SZ, Math.PI / 2],
    [SD, ROOM.x1, SZ, -Math.PI / 2],
    [RW, RX, ROOM.z1, Math.PI],
  ];
  for (const [w, wx, wz, ry] of wallDefs){
    const wall = new T.Mesh(new T.PlaneGeometry(w, ROOM.h), skinned(wallMat, w, ROOM.h, 0.9));
    wall.position.set(wx, ROOM.h / 2, wz); wall.rotation.y = ry; scene.add(wall);
    const band = new T.Mesh(new T.PlaneGeometry(w, 1.1), skinned(woodMat, w, 1.1, 1));
    const nudge = new T.Vector3(0, 0, 0.02).applyAxisAngle(up, ry);
    band.position.set(wx + nudge.x, 0.55, wz + nudge.z); band.rotation.y = ry; scene.add(band);
  }
  const ceil = new T.Mesh(new T.PlaneGeometry(RW, RD), new T.MeshStandardMaterial({ color: '#07090d', roughness: 1 }));
  ceil.rotation.x = Math.PI / 2; ceil.position.set(RX, ROOM.h, RZ); scene.add(ceil);

  // ceiling lamps: rows across the straight part, rings round the curve's centre over the seats (one instanced draw)
  const flat = new T.Quaternion().setFromEuler(new T.Euler(Math.PI / 2, 0, 0)), unit = new T.Vector3(1, 1, 1), yq = new T.Quaternion();
  const spots = [];
  const cols = Math.max(1, Math.round(RW / 6.5));
  for (let i = 0; i < cols; i++) for (const lz of [0.5, 5.5, 10.5]) spots.push([ROOM.x0 + RW * (i + 0.5) / cols, lz, 0]);
  for (const r of [6.2, 11.4, 16.6, 21.0]){
    const n = Math.max(2, Math.round(2 * 1.35 * r / 6.5));
    for (let i = 0; i < n; i++){ const a = -1.35 + 2.7 * (i + 0.5) / n, p = arcPt(a, r); if (p.z < ARC.cz - 0.8) spots.push([p.x, p.z, -a]); }
  }
  const lamps = new T.InstancedMesh(new T.PlaneGeometry(3.2, 0.32), new T.MeshBasicMaterial({ color: '#fff0d6' }), spots.length);
  const mat4 = new T.Matrix4();
  spots.forEach(([x, z, a], i) => {
    yq.setFromAxisAngle(up, a).multiply(flat);
    lamps.setMatrixAt(i, mat4.compose(new T.Vector3(x, ROOM.h - 0.02, z), yq, unit));
  });
  // r128 culls instanced meshes by the base geometry at the origin: never cull
  lamps.instanceMatrix.needsUpdate = true; lamps.frustumCulled = false; scene.add(lamps);

  // pillars along the straight side walls (between the signs)
  const pilMat = new T.MeshStandardMaterial({ color: '#0f1830', roughness: 0.85 });
  const pilGeo = new T.BoxGeometry(0.5, ROOM.h, 0.3);
  for (const pz of [11.5, 13.6]) for (const px of [ROOM.x0 + 0.15, ROOM.x1 - 0.15]){   // (the ad screens take the front of the side walls)
    const p = new T.Mesh(pilGeo, pilMat); p.position.set(px, ROOM.h / 2, pz); p.rotation.y = Math.PI / 2; scene.add(p);
  }
}

// ---- wall signs ----
function signCanvas(w, h, bg){
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d');
  if (bg){ x.fillStyle = bg; x.fillRect(0, 0, w, h); }
  return [c, x];
}
function centredLines(x, lines, w, h, fs, color){
  x.font = boldFont(fs); x.fillStyle = color; x.textAlign = 'center'; x.textBaseline = 'middle';
  const step = fs * 1.32, mid = (lines.length - 1) / 2;
  lines.forEach((line, i) => x.fillText(line, w / 2, h / 2 + (i - mid) * step + 4));
}
// lines centred at the largest size (<= 140) where the widest still fits
function twoLineSign(lines, w, h, color, bg){
  const [c, x] = signCanvas(w, h, bg);
  let fs = 140; x.font = boldFont(fs);
  while (fs > 40 && Math.max(...lines.map(l => x.measureText(l).width)) > w - 110){ fs -= 2; x.font = boldFont(fs); }
  centredLines(x, lines, w, h, fs, color);
  return canvasTex(c);
}
// lines centred at a given size (signs side by side share one size, from fitLines)
function linesSign(lines, w, h, color, bg, fs){
  const [c, x] = signCanvas(w, h, bg);
  centredLines(x, lines, w, h, fs, color);
  return canvasTex(c);
}
// largest size where every group fits the width (less 110) and the height (less 90)
function fitLines(groups, w, h, max){
  const m = document.createElement('canvas').getContext('2d');
  let fs = max;
  const tooBig = () => {
    m.font = boldFont(fs);
    return groups.some(g => Math.max(...g.map(l => m.measureText(l).width)) > w - 110 || ((g.length - 1) * 1.32 + 1) * fs > h - 90);
  };
  while (fs > 30 && tooBig()) fs -= 2;
  return fs;
}
// faint right-aligned text straight on the wall (no plate)
function faintNote(text, w, h){
  const [c, x] = signCanvas(w, h, null);
  let fs = Math.round(h * 0.62); x.font = boldFont(fs);
  while (fs > 20 && x.measureText(text).width > w - 16){ fs -= 2; x.font = boldFont(fs); }
  x.fillStyle = '#8a8478'; x.textAlign = 'right'; x.textBaseline = 'middle'; x.fillText(text, w - 8, h / 2 + 3);
  return canvasTex(c);
}

function buildSigns(){
  for (const s of signs){ scene.remove(s); s.material.map.dispose(); s.material.dispose(); s.geometry.dispose(); }
  signs.length = 0;
  const wallSign = (w, h, map, x, y, z, ry, extra) => {
    const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial(Object.assign({ map }, extra)));
    m.position.set(x, y, z); m.rotation.y = ry; return m;
  };

  // the back wall: the 메모판 (p-memo.js) takes the middle, its footer carries the notices

}

// ---- the side-wall ad screens ----
// the ad screens' look: near-black like the Upbit boards, each spot a dark card with a gold hairline and its number
const ADC = { bg: '#0b0c0f', card: '#121419', edge: 'rgba(255,255,255,0.06)', gold: '#c9a45a', goldSoft: 'rgba(201,164,90,0.55)',
  text: '#ffffff', sub: '#c3c8d0', dim: '#7d828c', red: '#ff4a3d' };
const two = n => (n < 10 ? '0' : '') + n;
function rrPath(x, X, Y, W, H, r){ x.beginPath(); if (x.roundRect) x.roundRect(X, Y, W, H, r); else x.rect(X, Y, W, H); }
function drawAdGrid(p){
  const W = 1536, H = Math.round(W * AD.fh / AD.fw), u = W / AD.fw, c = adCanvases[p];   // u: pixels per room unit
  if (c.width !== W) c.width = W;
  if (c.height !== H) c.height = H;
  const x = c.getContext('2d');
  x.fillStyle = ADC.bg; x.fillRect(0, 0, W, H);
  const cw = W / AD.cols, ch = H / AD.rows, ins = AD_TEXT.inset * u, r = 0.06 * u;
  x.textBaseline = 'alphabetic';
  for (let j = 0; j < AD.rows; j++) for (let i = 0; i < AD.cols; i++){
    const X = i * cw + ins, Y = j * ch + ins, w = cw - 2 * ins, h = ch - 2 * ins, n = p * AD.per + j * AD.cols + i + 1;
    rrPath(x, X, Y, w, h, r); x.fillStyle = ADC.card; x.fill();
    x.strokeStyle = ADC.edge; x.lineWidth = Math.max(1, 0.012 * u); x.stroke();
    // a short gold hairline + the spot number, top left
    x.fillStyle = ADC.goldSoft; x.fillRect(X + 0.16 * u, Y + 0.17 * u, 0.22 * u, Math.max(1, 0.012 * u));
    x.font = '600 ' + Math.round(0.15 * u) + 'px ' + G.UI; x.fillStyle = ADC.gold; x.textAlign = 'left';
    x.fillText(two(n), X + 0.46 * u, Y + 0.225 * u);
    // the empty spot says so, quietly
    x.font = '500 ' + Math.round(0.17 * u) + 'px ' + G.UI; x.fillStyle = ADC.dim; x.textAlign = 'center';
    x.fillText('광고 자리 비어 있음', X + w / 2, Y + h / 2 + 0.11 * u);
  }
  x.textAlign = 'left';
}
const igHandle = () => { const h = String(G.IG_HANDLE || ''); return h.startsWith('@') ? h : '@' + h; };
// the offer: a card over one free spot. Left: a gold label, the big line (1만원 in red), the note; right: the contact,
// the handle underlined (the whole card is the link)
function drawAdText(){
  const u = AD_TEXT.ppu, W = Math.round(AD_TEXT.w * u), H = Math.round(AD_TEXT.h * u), c = adTextCanvas;
  if (c.width !== W) c.width = W;
  if (c.height !== H) c.height = H;
  const x = c.getContext('2d'); x.clearRect(0, 0, W, H);
  const pad = 0.2 * u, F = (wt, sz) => wt + ' ' + Math.round(sz * u) + 'px ' + G.UI;
  // card: a touch lighter than the empty spots, a gold hairline frame and a red bar on the left
  rrPath(x, 0, 0, W, H, 0.06 * u);
  const bg = x.createLinearGradient(0, 0, W, 0); bg.addColorStop(0, '#1a1418'); bg.addColorStop(0.55, '#15171c'); bg.addColorStop(1, '#121419');
  x.fillStyle = bg; x.fill();
  x.strokeStyle = ADC.goldSoft; x.lineWidth = Math.max(1, 0.012 * u); x.stroke();
  x.fillStyle = ADC.red; x.fillRect(0, 0.18 * u, 0.035 * u, H - 0.36 * u);
  x.textBaseline = 'alphabetic'; x.textAlign = 'left';
  // left: a gold label over the big line (1만원 in red) and the note
  const L = pad + 0.1 * u, mid = 0.53 * H;
  x.font = F(700, 0.13); x.fillStyle = ADC.gold;
  const label = '광고 모집 · 선착순';
  x.fillText(label, L, 0.3 * u);
  x.fillStyle = ADC.goldSoft; x.fillRect(L + x.measureText(label).width + 0.12 * u, 0.26 * u, 0.7 * u, Math.max(1, 0.01 * u));
  G.runs(x, [
    { t: '단돈 ', f: F(700, 0.34), c: ADC.text },
    { t: '1만원', f: F(700, 0.44), c: ADC.red },
    { t: '에 광고하세요', f: F(700, 0.34), c: ADC.text },
  ], L, mid + 0.17 * u);
  // middle: the note, after a hairline
  const nx = W * 0.47;
  x.fillStyle = 'rgba(255,255,255,0.08)'; x.fillRect(nx, 0.2 * u, Math.max(1, 0.01 * u), H - 0.4 * u);
  x.font = F(500, 0.15); x.fillStyle = ADC.sub;
  x.fillText('먼저 신청하고', nx + 0.3 * u, mid - 0.04 * u);
  x.fillText('좋은 자리를 선점하세요', nx + 0.3 * u, mid + 0.2 * u);
  // right: the contact, the handle underlined
  const R = W - pad - 0.1 * u, sx = W * 0.7;
  x.fillStyle = 'rgba(255,255,255,0.08)'; x.fillRect(sx, 0.2 * u, Math.max(1, 0.01 * u), H - 0.4 * u);
  x.textAlign = 'right';
  x.font = F(600, 0.13); x.fillStyle = ADC.dim; x.fillText('광고 문의 · 인스타그램 DM', R, 0.33 * u);
  let hf = 0.26; x.font = F(700, hf);
  const handle = igHandle();
  while (hf > 0.14 && x.measureText(handle).width > R - sx - 0.3 * u){ hf -= 0.01; x.font = F(700, hf); }
  x.fillStyle = ADC.text; x.fillText(handle, R, mid + 0.06 * u);
  const hw = x.measureText(handle).width;
  x.fillStyle = ADC.gold; x.fillRect(R - hw, mid + 0.11 * u, hw, Math.max(1, 0.016 * u));
  x.font = F(600, 0.13); x.fillStyle = ADC.gold; x.fillText('눌러서 문의하기 →', R, H - 0.13 * u);
  x.textAlign = 'left';
}
// redraw both (again once the web fonts are in)
function drawAd(){ AD_PANELS.forEach((_, p) => { drawAdGrid(p); adTexs[p].needsUpdate = true; }); drawAdText(); adTextTex.needsUpdate = true; }
function openAdLink(){
  const url = G.IG_URL;
  if (!url || url === '#') return;
  try { window.open(url, '_blank', 'noopener'); } catch (e) {}
}

// ---- ads.json: [{ spot, size?, img, name?, link?, from?, until?, fit? }] ----
// "2026-12-06" (also . or / separated) → start of that day in KST (end: its end); NaN if not a real day
function adDay(s, end){
  const m = /^\s*(\d{4})\s*[-./]\s*(\d{1,2})\s*[-./]\s*(\d{1,2})\s*\.?\s*$/.exec(String(s));
  if (!m) return NaN;
  const yr = +m[1], mon = +m[2] - 1, day = +m[3], t = Date.UTC(yr, mon, day), d = new Date(t);
  if (d.getUTCFullYear() !== yr || d.getUTCMonth() !== mon || d.getUTCDate() !== day) return NaN;
  return t - G.KST + (end ? 86400000 : 0);
}
// a picture inside the ads folder ("12.jpg" → ads/12.jpg); null for anything else
function adImg(s){
  if (typeof s !== 'string') return null;
  s = s.trim().replace(/^\.\//, '');
  if (!s.includes('/')) s = 'ads/' + s;
  if (!/^ads\/./.test(s) || /\.\.|\\|\/\/|[?#%]/.test(s) || !/\.(jpe?g|png|webp|gif)$/i.test(s)) return null;
  return s.split('/').map(encodeURIComponent).join('/');
}
// an http(s) address (scheme optional); null for anything else
function adLink(s){
  if (typeof s !== 'string' || !(s = s.trim())) return null;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(s)) s = 'https://' + s;
  try {
    const url = new URL(s);
    return /^https?:$/.test(url.protocol) && /\./.test(url.hostname) ? url.href : null;
  } catch (e) { return null; }
}
const adKey = a => [a.spot, a.w, a.h, a.img, a.cover].join('|');
const cellOf = (a, i, j) => a.panel * AD.per + j * AD.cols + i;
// ads.json text → checked ads (bad ones skipped with a warning); throws if not JSON even after forgiving
// curly quotes and trailing commas
function parseAds(text){
  let data;
  try { data = JSON.parse(text); }
  catch (e) { data = JSON.parse(text.replace(/[“”„‟″]/g, '"').replace(/,(\s*[\]}])/g, '$1')); }
  const arr = Array.isArray(data) ? data
    : data && Array.isArray(data.ads) ? data.ads
    : data && typeof data === 'object' ? [data] : [];
  const out = [];
  arr.forEach((a, k) => {
    const bad = why => { console.warn('[광고] ads.json 의 ' + (k + 1) + '번째 광고: ' + why, a); };
    if (!a || typeof a !== 'object' || Array.isArray(a)) return bad('{ … } 모양이 아니에요');
    const sm = /^\s*(\d+)\s*번?\s*$/.exec(String(a.spot)), spot = sm ? +sm[1] : NaN;
    if (!(spot >= 1 && spot <= ADS.n)) return bad('spot 은 1~' + ADS.n + ' 이에요');
    let w = 1, h = 1;
    if (a.size != null && a.size !== ''){
      const m = /^\s*(\d+)\s*[x×X*]\s*(\d+)\s*$/.exec(String(a.size));
      if (!m) return bad('size 는 "2x1" 처럼 (가로 칸 수 x 세로 칸 수)');
      w = +m[1]; h = +m[2];
    }
    const panel = Math.floor((spot - 1) / AD.per), idx = (spot - 1) % AD.per, col = idx % AD.cols, row = Math.floor(idx / AD.cols);
    if (w < 1 || h < 1 || col + w > AD.cols || row + h > AD.rows) return bad('size 만큼 차지하면 판 밖으로 나가요 (1~' + ADS.n + ' 번, 2칸 × 6줄)');
    const img = adImg(a.img);
    if (!img) return bad('img 는 ads 폴더 안의 jpg·png·webp·gif 그림이에요');
    const hasLink = a.link != null && a.link !== '';
    const link = hasLink ? adLink(a.link) : null;
    if (hasLink && !link) bad('link 를 못 알아봤어요 (그림은 나오고, 눌러도 아무 일 없어요)');
    const name = typeof a.name === 'string' ? a.name.trim().slice(0, 30) : '';
    const from = a.from == null || a.from === '' ? -Infinity : adDay(a.from, false);
    const until = a.until == null || a.until === '' ? Infinity : adDay(a.until, true);
    if (Number.isNaN(from) || Number.isNaN(until)) return bad('날짜는 "2026-12-06" 처럼 써요');
    out.push({ spot, panel, col, row, w, h, img, link, name, from, until, cover: a.fit === 'cover' });
  });
  return out;
}
// show the ads that are in their days (an earlier entry keeps its spots), drop the rest, move the offer
function applyAds(warn){
  const now = G.srvNow(), taken = new Array(ADS.n).fill(false), want = new Map();
  for (const a of adsState.list){
    if (now < a.from || now >= a.until || adsState.failed.has(a.img)) continue;
    let free = true;
    for (let j = a.row; j < a.row + a.h; j++) for (let i = a.col; i < a.col + a.w; i++) if (taken[cellOf(a, i, j)]) free = false;
    if (!free){
      if (warn) console.warn('[광고] ' + a.spot + '번 자리엔 ads.json 에서 먼저 적힌 광고가 나와요', a);
      continue;
    }
    for (let j = a.row; j < a.row + a.h; j++) for (let i = a.col; i < a.col + a.w; i++) taken[cellOf(a, i, j)] = true;
    want.set(adKey(a), a);
  }
  for (const [k, m] of adsState.shown) if (!want.has(k)){
    scene.remove(m); m.geometry.dispose();
    if (m.material.map) m.material.map.dispose();
    m.material.dispose(); adsState.shown.delete(k);
  }
  for (const [k, a] of want){
    const m = adsState.shown.get(k);
    if (m) m.userData.ad = a; else adsState.shown.set(k, adMesh(a));
  }
  if (adsState.card && !(want.has(adsState.card) && want.get(adsState.card).link)) G.closeAdCard();
  placeOffer(taken);
}
// one ad's plane over its spots: hidden until its picture loads (<= 1024 px per spot across, 2048 max)
function adMesh(a){
  const gw = a.w * ADS.cw - 2 * ADS.inset, gh = a.h * ADS.ch - 2 * ADS.inset;
  const m = new T.Mesh(new T.PlaneGeometry(gw, gh), new T.MeshBasicMaterial({ color: '#0b0d0f' }));
  m.position.copy(adAt(a.panel, (a.col + a.w / 2 - AD.cols / 2) * ADS.cw, (AD.rows / 2 - (a.row + a.h / 2)) * ADS.ch, 0.225));
  m.rotation.y = AD_PANELS[a.panel].ry; m.visible = false;
  m.userData.ad = a; m.userData.key = adKey(a);
  scene.add(m);
  const im = new Image(); im.decoding = 'async';
  im.onload = () => {
    if (m.parent !== scene || !im.naturalWidth) return;   // taken down while loading
    let pw = ADS.px * a.w, ph = pw * gh / gw;
    const k = Math.min(1, 2048 / Math.max(pw, ph));
    pw = Math.round(pw * k); ph = Math.round(ph * k);
    const c = document.createElement('canvas'); c.width = pw; c.height = ph;
    const x = c.getContext('2d'); x.fillStyle = '#0b0d0f'; x.fillRect(0, 0, pw, ph);
    const iw = im.naturalWidth, ih = im.naturalHeight, f = (a.cover ? Math.max : Math.min)(pw / iw, ph / ih);
    x.imageSmoothingQuality = 'high';
    x.drawImage(im, (pw - iw * f) / 2, (ph - ih * f) / 2, iw * f, ih * f);
    m.material.map = canvasTex(c); m.material.color.set('#ffffff'); m.material.needsUpdate = true; m.visible = true;
  };
  im.onerror = () => {
    if (m.parent !== scene) return;
    console.warn('[광고] 그림을 못 불러왔어요: ' + decodeURIComponent(a.img));
    adsState.failed.add(a.img); applyAds(false);
  };
  im.src = a.img;
  return m;
}
// on each screen the offer goes to the free spot (or pair) in the lowest row that has one, nearest its middle;
// hidden on a screen that is full
function placeOffer(taken){
  const C = AD.cols, fitsOne = AD_TEXT.w <= ADS.cw - 2 * AD_TEXT.inset;
  AD_PANELS.forEach((_, p) => {
    const isFree = (i, j) => !taken[p * AD.per + j * C + i], t = adTexts[p];
    let best = null;
    for (let two = fitsOne ? 0 : 1; two >= 0 && !best; two--){
      for (let j = AD.rows - 1; j >= 0 && !best; j--){
        for (let i = 0; i + two < C; i++){
          if (!isFree(i, j) || (two && !isFree(i + 1, j))) continue;
          const d = Math.abs(i + (two ? 1 : 0.5) - C / 2);
          if (!best || d < best.d) best = { d, i, j, two };
        }
      }
    }
    t.visible = !!best;
    if (!best) return;
    const s = best.two || fitsOne ? 1 : Math.min(1, (ADS.cw - 2 * AD_TEXT.inset) / AD_TEXT.w);
    t.scale.set(s, s, 1);
    t.position.copy(adAt(p, (best.i + (best.two ? 1 : 0.5) - C / 2) * ADS.cw, (AD.rows / 2 - (best.j + 0.5)) * ADS.ch, 0.23));
  });
}
// tappable things on the ad screens: the offers (if shown) and ads that have a link
function adTargets(){
  const out = adTexts.filter(t => t.visible);
  for (const m of adsState.shown.values()) if (m.visible && m.userData.ad.link) out.push(m);
  return out;
}
async function loadAds(){
  if (adsState.busy) return;
  adsState.busy = true;
  try {
    const r = await fetch('ads.json', { cache: 'no-cache' });
    const text = r.ok ? await r.text() : r.status === 404 ? '' : null;
    if (text === null || (text === adsState.text && !adsState.failed.size)) return;   // server hiccup or unchanged
    adsState.text = text; adsState.failed.clear();   // retry pictures that failed
    let list = [];
    if (text.trim() && !/^\s*</.test(text)){   // some hosts answer a missing file with an HTML page
      try { list = parseAds(text); }
      catch (e) {
        console.warn('[광고] ads.json 을 못 읽었어요. 따옴표·쉼표·괄호를 봐 주세요 (올라가 있던 광고는 그대로): ' + e.message);
        return;
      }
    }
    adsState.list = list; applyAds(true);
  } catch (e) {} finally { adsState.busy = false; }
}

Object.assign(G, {
  canvasTex, ROOM, RX, RZ, ARC, floorY, arcMesh, arcGeometry, inRoom, clampRoom, buildSigns, drawAd, openAdLink, ADS, adsState, applyAds, adTargets, loadAds, SEAT_Y, OBSTACLES, pushOut,
});

export function init(){
  const fail = () => { $('#fail').hidden = false; return false; };
  if (!window.THREE) return fail();
  G.T = T;
  const canvas = $('#scene');
  G.canvas = canvas;
  let renderer;
  try {
    renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  } catch (e) { return fail(); }
  G.renderer = renderer;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputEncoding = T.sRGBEncoding;
  maxAniso = renderer.capabilities.getMaxAnisotropy();

  scene = new T.Scene();
  scene.background = new T.Color('#0b0d0f');
  scene.fog = new T.Fog('#0b0d0f', 36, 72);
  G.scene = scene;
  camera = new T.PerspectiveCamera(55, 1, 0.1, 120);
  G.camera = camera;

  scene.add(new T.HemisphereLight(0xc9d6ff, 0x2a241c, 0.42));   // (a cool sky for the navy studio)
  const keyLight = new T.DirectionalLight(0xfff1dc, 0.5);
  keyLight.position.set(4, 12, 8); scene.add(keyLight);
  const boardLight = new T.PointLight(0xffd9a0, 1.7, 36, 1.4);
  boardLight.position.set(ARC.cx, 5.5, ROOM.z0 + 4.5); scene.add(boardLight);
  G.keyLight = keyLight; G.boardLight = boardLight;

  buildRoom();

  // the curved LED wall: 미장 | 국장 | (the newsroom, from m-studio) | 코인장 | the third coin, each pair of sides on one
  // dark bezel, the newsroom on its own taller one
  const SC = SCREENS;
  TICKER = { x: 0, w: SC.board.w, h: 0.87, y: SC.board.y0 + SC.board.h + 0.91 };
  G.TICKER = TICKER;

  buildSigns();

  frameMat = new T.MeshStandardMaterial({ color: '#0e0f10', roughness: 0.4, metalness: 0.6 });
  const bz = 0.25 / SC.r, bezel = (a0, a1, s) => arcMesh(SC.r + 0.14, a0 - bz, a1 + bz, s.y0 - 0.25, s.y0 + s.h + 0.25, frameMat.clone());
  bezel(SC.soxl.a0, SC.board.a1, SC.board); bezel(SC.sihwang.a0, SC.sihwang.a1, SC.sihwang); bezel(SC.coins.a0, SC.coin3.a1, SC.coins);
  // (screens glow on their own: no room fog over them, so they stay crisp from the back rows too)
  const screen = (s, map) => arcMesh(SC.r, s.a0, s.a1, s.y0, s.y0 + s.h, new T.MeshBasicMaterial({ map, fog: false }));

  const boardTex = canvasTex(G.bc);
  G.boardTex = boardTex;
  const board = screen(SC.board, boardTex);
  G.board = board;

  // soft radial glow sprite, shared by every glow
  const gc = document.createElement('canvas'); gc.width = gc.height = 256;
  {
    const g = gc.getContext('2d'), grad = g.createRadialGradient(128, 128, 10, 128, 128, 128);
    grad.addColorStop(0, 'rgba(255,255,255,0.9)');
    grad.addColorStop(0.55, 'rgba(255,255,255,0.25)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad; g.fillRect(0, 0, 256, 256);
  }
  G.gc = gc;
  glowMat = new T.MeshBasicMaterial({ map: canvasTex(gc), color: new T.Color('#ffb547'), transparent: true, opacity: 0.45,
    blending: T.AdditiveBlending, depthWrite: false });
  G.glowMat = glowMat;
  // the glows: on the wall round the screens (curved like it), above and below the bezels
  const glowArc = (s, mat) => {
    const mid = (s.a0 + s.a1) / 2, half = (s.w / 2 + 1.2) / SC.r;
    return arcMesh(SC.r + 0.2, mid - half, mid + half, 0.05, Math.min(ROOM.h - 0.4, s.y0 + s.h + 2.2), mat);
  };
  G.glow = glowArc(SC.board, glowMat);

  // SOXL's screen: its own glow colour
  const soxlTex = canvasTex(G.soxlCanvas);
  G.soxlTex = soxlTex;
  screen(SC.soxl, soxlTex);
  // 시장 한눈에 (drawn by v-mktwall.js): left of 미장, on the same bezel
  {
    const M = SC.mkt;
    // a ribbon along the screen's path from s0 to s1, rr from the arc centre, y0..y1 (u runs left → right)
    const ribbon = (s0, s1, rr, y0, y1, mat) => {
      const n = 64, pos = [], uv = [], idx = [];
      for (let i = 0; i <= n; i++){
        const s = s0 + (s1 - s0) * i / n, p = mktAt(s, rr), u = i / n;
        pos.push(p.x, y0, p.z, p.x, y1, p.z); uv.push(u, 0, u, 1);
        if (i < n){ const k = i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
      }
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
      g.setIndex(idx); g.computeVertexNormals();
      mat.side = T.DoubleSide;
      const m = new T.Mesh(g, mat); scene.add(m); return m;
    };
    ribbon(-0.25, M.w + SC.gap + 0.3, SC.r + 0.14, M.y0 - 0.25, M.y0 + M.h + 0.25, frameMat.clone());   // its bezel, joined to 미장's
    const c = document.createElement('canvas'); c.width = 2048; c.height = Math.round(2048 * M.h / M.w);
    const tex = canvasTex(c);
    G.mktWall = { canvas: c, tex, mesh: ribbon(0, M.w, SC.r, M.y0, M.y0 + M.h, new T.MeshBasicMaterial({ map: tex, fog: false })) };
    const gm = glowMat.clone(); gm.color = new T.Color('#3f6cff'); gm.opacity = 0.3;
    ribbon(-1.2, M.w + 1.2, SC.r + 0.2, 0.05, Math.min(ROOM.h - 0.4, M.y0 + M.h + 2.2), gm);
  }
  const soxlGlowMat = glowMat.clone();
  G.soxlGlowMat = soxlGlowMat;
  glowArc(SC.soxl, soxlGlowMat);

  // 코인장: the coin board and the third coin's screen (one glow, by the first coin's direction)
  G.coinTex = canvasTex(G.coinCanvas); G.coin3Tex = canvasTex(G.coin3Canvas);
  screen(SC.coins, G.coinTex); screen(SC.coin3, G.coin3Tex);
  G.coinGlowMat = glowMat.clone();
  glowArc(SC.coins, G.coinGlowMat); glowArc(SC.coin3, G.coinGlowMat);

  // the old short ticker over the board (the wall band does its job now): kept for the HUD's maths, never shown
  const tickerTex = canvasTex(G.tc, true);
  G.tickerTex = tickerTex;
  const ticker = new T.Mesh(new T.PlaneGeometry(TICKER.w, TICKER.h), new T.MeshBasicMaterial({ map: tickerTex }));
  const tickerFrame = new T.Mesh(new T.BoxGeometry(TICKER.w + 0.3, TICKER.h + 0.24, 0.2), frameMat);
  ticker.visible = tickerFrame.visible = false;
  G.tickerMeshes = [ticker, tickerFrame];

  // the side walls: the two ad screens (frame, face, the offer, a soft glow on the wall round them)
  adTextCanvas = document.createElement('canvas');
  adTextTex = canvasTex(adTextCanvas);
  AD_PANELS.forEach((P, p) => {
    adCanvases[p] = document.createElement('canvas');
    adTexs[p] = canvasTex(adCanvases[p]);
    const put = (m, off) => { m.position.copy(adAt(p, 0, 0, off)); m.rotation.y = P.ry; scene.add(m); return m; };
    const frame = put(new T.Mesh(new T.BoxGeometry(AD.w, AD.h, 0.2), frameMat), 0.1);
    put(new T.Mesh(new T.PlaneGeometry(AD.fw, AD.fh), new T.MeshBasicMaterial({ map: adTexs[p], fog: false })), 0.21);
    const t = new T.Mesh(new T.PlaneGeometry(AD_TEXT.w, AD_TEXT.h), new T.MeshBasicMaterial({ map: adTextTex, transparent: true, depthWrite: false, fog: false }));
    t.rotation.y = P.ry; scene.add(t); adTexts[p] = t;
    put(new T.Mesh(new T.PlaneGeometry(AD.w + 2.4, AD.h + 2), new T.MeshBasicMaterial({ map: glowMat.map, color: new T.Color(G.COL.led),
      transparent: true, opacity: 0.1, blending: T.AdditiveBlending, depthWrite: false })), 0.03);
    void frame;
  });
  G.adTexts = adTexts;
  drawAd();
  placeOffer(new Array(ADS.n).fill(false));

  // the lounge: bean bags (the seats, one ant each), side tables with lamps, stools, trees, plants, the planted bed
  const lounge = buildLounge(scene);
  G.seats = lounge.seats;
  G.seatMesh = lounge.bags;

  // click marker on the floor
  const marker = new T.Mesh(new T.RingGeometry(0.26, 0.34, 40),
    new T.MeshBasicMaterial({ color: '#ffb547', transparent: true, opacity: 0, depthWrite: false }));
  marker.rotation.x = -Math.PI / 2; marker.position.y = 0.02; scene.add(marker);
  G.marker = marker;
  G.markerT = 0;
}
