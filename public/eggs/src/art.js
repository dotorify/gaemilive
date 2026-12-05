import * as THREE from 'three';
import { DRAGONS, RARITY, SIZE, MUT, ZONES } from './config.js';
import { ASSETS } from './assets.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

// ============================================================ art: voxel / brick style (all original)
export const rand = (a, b) => a + Math.random() * (b - a);
export function seeded(seed) { let s = (seed * 9301 + 49297) % 233280; return () => { s = (s * 9301 + 49297) % 233280; return s / 233280; }; }

// ---------- textures
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
function tex(c, rep = true) { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; } t.anisotropy = 4; return t; }
function drawStud(x, cx, cy, r, base) {
  // soft shadow, body, highlight
  x.fillStyle = 'rgba(0,0,0,0.16)'; x.beginPath(); x.arc(cx + r * 0.18, cy + r * 0.22, r * 1.02, 0, 7); x.fill();
  x.fillStyle = base; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill();
  const g = x.createLinearGradient(cx - r, cy - r, cx + r, cy + r); g.addColorStop(0, 'rgba(255,255,255,0.45)'); g.addColorStop(0.5, 'rgba(255,255,255,0.05)'); g.addColorStop(1, 'rgba(0,0,0,0.12)');
  x.fillStyle = g; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill();
}
// grayscale stud tile; tinted by material color
export const STUD = (() => {
  const [c, x] = canvas(64, 64); x.fillStyle = '#f2f2f2'; x.fillRect(0, 0, 64, 64);
  x.strokeStyle = 'rgba(0,0,0,0.10)'; x.lineWidth = 2; x.strokeRect(1, 1, 62, 62);
  drawStud(x, 32, 32, 15, '#f7f7f7'); return tex(c);
})();
export function checkerStud(c1, c2, cells = 2, studs = 2) {
  const S = 64 * studs; const [c, x] = canvas(S * cells, S * cells);
  for (let i = 0; i < cells; i++) for (let j = 0; j < cells; j++) {
    const col = (i + j) % 2 ? c2 : c1; x.fillStyle = col; x.fillRect(i * S, j * S, S, S);
    for (let a = 0; a < studs; a++) for (let b = 0; b < studs; b++) drawStud(x, i * S + a * 64 + 32, j * S + b * 64 + 32, 14, col);
  }
  return tex(c);
}
export function faceTex(kind = 0) {
  const [c, x] = canvas(64, 64); x.fillStyle = '#ffffff'; x.fillRect(0, 0, 64, 64);
  x.fillStyle = '#1b1b1b';
  if (kind === 1) { x.fillRect(16, 22, 10, 4); x.fillRect(38, 22, 10, 4); } else { x.fillRect(18, 20, 7, 12); x.fillRect(39, 20, 7, 12); }
  x.lineWidth = 4; x.strokeStyle = '#1b1b1b'; x.beginPath(); x.arc(32, 36, 11, 0.2 * Math.PI, 0.8 * Math.PI); x.stroke();
  return tex(c, false);
}

// ---------- materials
const mcache = new Map();
export function M(color, o = {}) {
  const k = color + JSON.stringify(o);
  if (!mcache.has(k)) {
    const { stud = true, ...rest } = o;
    mcache.set(k, new THREE.MeshLambertMaterial({ color, map: stud ? STUD : null, ...rest }));
  }
  return mcache.get(k);
}
export function MS(color, o = {}) { // shiny
  const k = 'S' + color + JSON.stringify(o);
  if (!mcache.has(k)) mcache.set(k, new THREE.MeshStandardMaterial({ color, map: STUD, metalness: 0.75, roughness: 0.3, ...o }));
  return mcache.get(k);
}

// ---------- box geometry with stud-scaled UVs (0.5 world unit per stud)
const gcache = new Map();
export function vgeo(w, h, d, unit = 0.5) {
  const k = [w, h, d, unit].map((v) => v.toFixed(3)).join(',');
  if (gcache.has(k)) return gcache.get(k);
  const g = new THREE.BoxGeometry(w, h, d); const uv = g.attributes.uv;
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let i = 0; i < uv.count; i++) { const f = Math.floor(i / 4); uv.setXY(i, uv.getX(i) * Math.max(1, dims[f][0] / unit), uv.getY(i) * Math.max(1, dims[f][1] / unit)); }
  gcache.set(k, g); return g;
}
export function box(w, h, d, color, x = 0, y = 0, z = 0, o = {}) {
  const m = new THREE.Mesh(vgeo(w, h, d, o.unit || 0.5), o.mat || M(color, o.m || {}));
  m.position.set(x, y, z); m.castShadow = o.cast !== false; m.receiveShadow = true; return m;
}
export function group(...ch) { const g = new THREE.Group(); ch.forEach((c) => c && g.add(c)); return g; }
export function pivot(x, y, z, ...ch) { const g = group(...ch); g.position.set(x, y, z); return g; }

// ---------- sprites
export function makeLabel(w = 256, h = 96, scale = 1 / 64) {
  const [c, x] = canvas(w, h); const t = tex(c, false);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true }));
  sp.renderOrder = 20; sp.scale.set(w * scale, h * scale, 1);
  sp.userData.set = (lines) => {
    const k = JSON.stringify(lines); if (sp.userData.k === k) return; sp.userData.k = k;
    x.clearRect(0, 0, w, h); const tot = lines.reduce((a, l) => a + (l.s || 30) * 1.12, 0); let y = (h - tot) / 2;
    for (const l of lines) {
      const s = l.s || 30; x.font = `900 ${s}px "Lilita One","Jua","Apple SD Gothic Neo","Noto Sans KR",sans-serif`; x.textAlign = 'center'; x.textBaseline = 'top'; x.lineJoin = 'round';
      if (l.bg) { const tw = x.measureText(l.t).width + s; x.fillStyle = l.bg; x.beginPath(); x.roundRect((w - tw) / 2, y - 4, tw, s * 1.1 + 6, s * 0.4); x.fill(); }
      x.lineWidth = Math.max(5, s / 4.5); x.strokeStyle = l.st || '#14102a'; x.strokeText(l.t, w / 2, y);
      x.fillStyle = l.c || '#fff'; x.fillText(l.t, w / 2, y); y += s * 1.12;
    }
    t.needsUpdate = true;
  };
  return sp;
}
const glowT = (() => { const [c, x] = canvas(64, 64); const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,.4)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return tex(c, false); })();
export function glow(color, size, op = 1) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowT, color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: op })); s.scale.setScalar(size); return s; }
// RUN! warning sign
export const RUN_TEX = (() => {
  const [c, x] = canvas(256, 230); x.lineJoin = 'round';
  const tri = (pad, col) => { x.beginPath(); x.moveTo(128, 10 + pad); x.lineTo(246 - pad, 218 - pad * 0.6); x.lineTo(10 + pad, 218 - pad * 0.6); x.closePath(); x.fillStyle = col; x.fill(); };
  x.lineWidth = 18; x.strokeStyle = '#ffffff'; tri(0, '#ff2d3d'); x.beginPath(); x.moveTo(128, 10); x.lineTo(246, 218); x.lineTo(10, 218); x.closePath(); x.stroke();
  tri(34, '#ffffff'); tri(46, '#ff2d3d');
  x.font = '900 52px "Lilita One","Arial Black",sans-serif'; x.textAlign = 'center'; x.fillStyle = '#fff'; x.strokeStyle = '#7a0010'; x.lineWidth = 6; x.strokeText('RUN!', 128, 176); x.fillText('RUN!', 128, 176);
  return tex(c, false);
})();
export const WARN_TEX = (() => {
  const [c, x] = canvas(128, 116); x.beginPath(); x.moveTo(64, 6); x.lineTo(122, 110); x.lineTo(6, 110); x.closePath(); x.fillStyle = '#ff2d3d'; x.fill(); x.lineWidth = 8; x.strokeStyle = '#fff'; x.stroke();
  x.fillStyle = '#fff'; x.fillRect(57, 34, 14, 44); x.fillRect(57, 86, 14, 14); return tex(c, false);
})();
export function spriteOf(t, w, h) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true })); s.scale.set(w, h, 1); s.renderOrder = 25; return s; }

// ============================================================ avatar (blocky)
export function makeAvatar(look = {}) {
  if (ASSETS.ready && ASSETS.orig && ASSETS.orig.player) { const model = origModel(ASSETS.orig.player, 2.95); const g = new THREE.Group(); const wrap = new THREE.Group(); wrap.add(model); g.add(wrap); const av = { g, root: wrap, model, glb: true, orig: true, height: 2.95, lastT: performance.now() }; const bone = (re) => { let f = null; model.traverse((o) => { if (!f && (o.isBone || o.type === 'Object3D') && re.test(o.name)) f = o; }); return f; }; const dummy = (x, y) => { const o = new THREE.Object3D(); o.position.set(x, y, 0); g.add(o); return o; }; av.armR = bone(/hand.?r|r.?hand|righthand/i) || dummy(-0.6, 2.1); av.armL = bone(/hand.?l|l.?hand|lefthand/i) || dummy(0.6, 2.1); av.head = bone(/head/i) || dummy(0, 2.6); av.torso = dummy(0, 1.6); av.legL = dummy(0.3, 0.8); av.legR = dummy(-0.3, 0.8); av.oan = origAnims(model, ASSETS.orig.player); const hold = new THREE.Object3D(); hold.position.y = 3.2; g.add(hold); av.hold = hold; const accRoot = new THREE.Group(); accRoot.scale.setScalar(0.55); g.add(accRoot); av.accRoot = accRoot; return av; }
  if (ASSETS.ready && look.model && ASSETS.chars[look.model]) return glbAvatar(look.model);
  const { skin = '#ffd2a8', shirt = '#2f6bff', pants = '#22223a', hair = '#2a1a10', face = 0 } = look;
  const g = new THREE.Group(); const S = 0.55; const root = new THREE.Group(); root.scale.setScalar(S); g.add(root);
  const legL = pivot(-0.5, 2, 0, box(1, 2, 1, pants, 0, -1, 0)); const legR = pivot(0.5, 2, 0, box(1, 2, 1, pants, 0, -1, 0));
  legL.add(box(1.04, 0.4, 1.1, '#2b2b2b', 0, -1.8, 0.05)); legR.add(box(1.04, 0.4, 1.1, '#2b2b2b', 0, -1.8, 0.05));
  const torso = box(2, 2, 1, shirt, 0, 3, 0);
  const armL = pivot(-1.5, 3.9, 0, box(1, 2, 1, shirt, 0, -0.6, 0), box(1, 0.7, 1, skin, 0, -1.75, 0));
  const armR = pivot(1.5, 3.9, 0, box(1, 2, 1, shirt, 0, -0.6, 0), box(1, 0.7, 1, skin, 0, -1.75, 0));
  const headMats = [M(skin), M(skin), M(skin), M(skin), new THREE.MeshLambertMaterial({ color: skin, map: faceTex(face) }), M(skin)];
  const headM = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.2, 1.2), headMats); headM.castShadow = true;
  const head = pivot(0, 4.6, 0, headM, box(1.3, 0.45, 1.3, hair, 0, 0.55, -0.02), box(1.3, 0.9, 0.35, hair, 0, 0.1, -0.5));
  root.add(legL, legR, torso, armL, armR, head);
  const hold = new THREE.Object3D(); hold.position.y = 3.2; g.add(hold);
  return { g, root, head, torso, armL, armR, legL, legR, hold, height: 5.2 * S };
}
export function animateAvatar(a, t, moving, carrying, grounded = true, slap = 0, squash = 0, stunned = false) {
  if (a.orig) { const dt = stepDT(a); const role = stunned ? 'hit' : slap > 0 ? 'attack' : moving > 0.6 ? 'run' : moving > 0.15 ? 'walk' : 'idle'; if (origPlay(a, role) || origPlay(a, role === 'hit' ? 'idle' : 'idle')) a.oan.mixer.update(dt); else { a.root.position.y = Math.abs(Math.sin(t * 2)) * 0.25 * moving; a.root.rotation.z = Math.sin(t) * 0.08 * moving; a.root.rotation.x = stunned ? -1.2 : 0; } return; }
  if (a.glb) return animGLBAvatar(a, moving, carrying, grounded, slap, squash, stunned);
  const sw = Math.sin(t) * 1.0 * moving;
  if (!grounded) { a.legL.rotation.x = -0.7; a.legR.rotation.x = 0.35; }
  else { a.legL.rotation.x = sw; a.legR.rotation.x = -sw; }
  if (carrying) { a.armL.rotation.x = a.armR.rotation.x = Math.PI + Math.sin(t * 2) * 0.05 * moving; a.armL.rotation.z = 0.15; a.armR.rotation.z = -0.15; }
  else if (!grounded) { a.armL.rotation.x = a.armR.rotation.x = -2.5; a.armL.rotation.z = 0.35; a.armR.rotation.z = -0.35; }
  else { a.armL.rotation.x = -sw * 0.9; a.armR.rotation.x = sw * 0.9; a.armL.rotation.z = 0.05 * moving; a.armR.rotation.z = -0.05 * moving; }
  if (slap > 0) { a.armR.rotation.x = -Math.PI * 0.6; a.armR.rotation.z = -1.4 * Math.sin(slap * Math.PI); }
  a.root.rotation.x = (carrying ? 0.04 : 0.13) * moving;
  a.head.rotation.x = Math.sin(t * 2) * 0.05 * moving; a.head.rotation.y = moving < 0.2 ? Math.sin(t * 0.15) * 0.35 : 0;
  a.torso.scale.y = 1 + (moving < 0.2 ? Math.sin(t * 0.4) * 0.03 : 0);
  a.root.position.y = grounded ? Math.abs(Math.sin(t)) * 0.18 * moving : 0;
  const b = 0.55; a.root.scale.set(b * (1 + squash * 0.7), b * (1 - squash), b * (1 + squash * 0.7));
}

// ============================================================ monsters (giant voxel)
export function makeMonster(def) {
  if (ASSETS.ready && ASSETS.orig && ASSETS.orig.monsters[def.zi]) { const o = ASSETS.orig.monsters[def.zi]; const model = origModel(o, def.h); const g = new THREE.Group(); const body = new THREE.Group(); body.add(model); g.add(body);
    const zzz = makeLabel(160, 96); zzz.userData.set([{ t: 'Z z z', s: 44, c: '#e8f0ff' }]); zzz.position.set(0, def.h + 1.4, 0); zzz.scale.multiplyScalar(1.6); g.add(zzz); const run = spriteOf(RUN_TEX, 3.2, 2.9); run.position.set(0, def.h + 2.8, 0); run.visible = false; g.add(run);
    const nm = makeLabel(320, 60); nm.userData.set([{ t: def.name, s: 34, c: '#ffd6d6' }]); nm.position.set(0, def.h + 0.6, 0); nm.scale.multiplyScalar(1.4); g.add(nm);
    const m = { g, body, model, parts: { arms: [], legs: [], eyes: [], lids: [], scale: 1 }, zzz, run, nm, glb: true, orig: true, lastT: performance.now() }; m.oan = origAnims(model, o); return m; }
  if (ASSETS.ready && def.kind) return glbMonster(def);
  const g = new THREE.Group(); const body = new THREE.Group(); g.add(body);
  const parts = { arms: [], legs: [], eyes: [], lids: [], tail: null, float: false };
  const C = def.main, A = def.acc, E = def.eye; const glowM = (c) => M(c, { emissive: c, emissiveIntensity: 0.9 });
  const eye = (x, y, z, s = 0.7) => {
    const e = box(s, s, 0.2, E, x, y, z, { mat: glowM(E) }); body.add(e); parts.eyes.push(e);
    const lid = box(s * 1.15, s * 1.15, 0.25, C, x, y, z + 0.03); lid.visible = false; body.add(lid); parts.lids.push(lid);
    body.add(box(s * 0.4, s * 0.4, 0.22, '#111', x, y, z + 0.02));
  };
  if (def.kind === 'golem') {
    for (const sx of [-1, 1]) { const l = pivot(sx * 1.3, 3, 0, box(1.6, 3, 1.6, C, 0, -1.5, 0), box(1.9, 0.6, 2, '#5a3a20', 0, -2.8, 0.1)); g.add(l); parts.legs.push(l); }
    body.add(box(5, 4.4, 3.2, C, 0, 5.2, 0), box(5.2, 0.9, 3.4, A, 0, 7.6, 0), box(1.6, 1.0, 1.6, A, -1.6, 8.3, 0.4), box(1.4, 0.8, 1.4, A, 1.4, 8.2, -0.5));
    body.add(box(2.6, 2.0, 2.2, C, 0, 8.9, 0.6), box(0.4, 1.6, 0.4, '#5a3a20', -1.0, 10.4, 0.4), box(0.4, 1.2, 0.4, '#5a3a20', 1.1, 10.2, 0.6), box(1.2, 0.4, 0.4, '#5a3a20', 1.5, 10.8, 0.6));
    eye(-0.6, 9.1, 1.75, 0.55); eye(0.6, 9.1, 1.75, 0.55); body.add(box(1.4, 0.3, 0.2, '#2a1a10', 0, 8.3, 1.75));
    for (const sx of [-1, 1]) { const a = pivot(sx * 3.2, 7.0, 0, box(1.5, 4.5, 1.5, C, 0, -2.2, 0), box(1.9, 1.3, 1.9, A, 0, 0.2, 0), box(1.7, 1.2, 1.7, '#5a3a20', 0, -4.8, 0.2)); body.add(a); parts.arms.push(a); }
  } else if (def.kind === 'frog') {
    for (const sx of [-1, 1]) {
      const l = pivot(sx * 2.6, 1.6, -0.5, box(1.6, 1.4, 3.2, C, 0, -0.4, 0), box(2, 0.4, 2, A, 0, -1.4, 1.2)); g.add(l); parts.legs.push(l);
      const a = pivot(sx * 2.4, 2.8, 2.2, box(1, 2.4, 1, C, 0, -1.2, 0), box(1.6, 0.4, 1.6, A, 0, -2.5, 0.3)); body.add(a); parts.arms.push(a);
    }
    body.add(box(6, 3.6, 5.4, C, 0, 3.6, 0), box(5, 2.2, 1, A, 0, 3.0, 2.6), box(6.2, 0.5, 5.6, '#2f7a3c', 0, 5.6, 0));
    body.add(box(6.1, 0.35, 0.3, '#7a1b2b', 0, 3.4, 2.75));
    for (const sx of [-1, 1]) { body.add(box(1.8, 1.8, 1.8, C, sx * 1.9, 6.4, 1.2)); eye(sx * 1.9, 6.5, 2.15, 1.0); }
    body.add(box(2.4, 0.6, 2.4, '#ffd23f', 0, 6.2, -0.8), box(0.5, 0.6, 0.5, '#ffd23f', -0.9, 6.8, -0.8), box(0.5, 0.6, 0.5, '#ffd23f', 0.9, 6.8, -0.8), box(0.5, 0.9, 0.5, '#ffd23f', 0, 6.9, -0.8));
  } else if (def.kind === 'scorpion') {
    body.add(box(4.2, 2.2, 6, C, 0, 2.6, 0), box(3.6, 0.6, 5.6, A, 0, 3.9, -0.2), box(3, 1.8, 1.6, C, 0, 2.8, 3.6));
    eye(-0.7, 3.4, 4.45, 0.5); eye(0.7, 3.4, 4.45, 0.5);
    for (let i = 0; i < 3; i++) for (const sx of [-1, 1]) { const l = pivot(sx * 2.1, 2.4, -1.8 + i * 1.8, box(2.6, 0.5, 0.5, A, sx * 1.2, 0, 0), box(0.5, 2.2, 0.5, A, sx * 2.4, -1.0, 0)); g.add(l); parts.legs.push(l); }
    for (const sx of [-1, 1]) { const a = pivot(sx * 2.0, 2.8, 3.6, box(0.9, 0.9, 3, C, sx * 0.4, 0, 1.6), box(1.8, 1.2, 1.6, C, sx * 0.6, 0.2, 3.6), box(0.6, 0.6, 1.4, A, sx * 1.4, 0.3, 4.6), box(0.6, 0.6, 1.2, A, sx * 0.1, 0.3, 4.7)); body.add(a); parts.arms.push(a); }
    const tail = pivot(0, 3.0, -3.0); let p = tail; const segs = [[1.6, 1.4, 1.6], [1.4, 1.3, 1.5], [1.2, 1.2, 1.4], [1.0, 1.1, 1.2], [0.9, 1, 1.1]];
    segs.forEach(([w, h, d], i) => { const s = pivot(0, 0.9, -0.6, box(w, h, d, C, 0, 0.5, 0)); s.rotation.x = -0.55; p.add(s); p = s; if (i === segs.length - 1) s.add(box(0.5, 1.4, 0.5, '#ff3b3b', 0, 1.6, 0.6, { mat: glowM('#ff3b3b') })); });
    body.add(tail); parts.tail = tail;
  } else if (def.kind === 'magma') {
    for (const sx of [-1, 1]) { const l = pivot(sx * 1.4, 3.4, 0, box(1.9, 3.4, 1.9, C, 0, -1.7, 0), box(1.7, 0.2, 0.2, A, 0, -1.2, 1.0, { mat: glowM(A) })); g.add(l); parts.legs.push(l); }
    body.add(box(5.6, 4.8, 3.4, C, 0, 6, 0), box(3.0, 2.6, 2.6, C, 0, 9.6, 0.3), box(4.4, 0.3, 0.2, A, 0, 6.4, 1.72, { mat: glowM(A) }), box(0.3, 3.2, 0.2, A, -1.2, 6, 1.72, { mat: glowM(A) }), box(0.3, 2.2, 0.2, A, 1.6, 5.4, 1.72, { mat: glowM(A) }));
    body.add(box(2.2, 1.4, 2.2, '#2a1f1c', -2.6, 8.8, 0), box(2.0, 1.6, 2.0, '#2a1f1c', 2.6, 8.9, 0), box(0.9, 1.2, 0.9, A, -2.6, 9.9, 0, { mat: glowM(A) }), box(0.8, 1.0, 0.8, A, 2.6, 10.1, 0, { mat: glowM(A) }));
    eye(-0.7, 9.9, 1.62, 0.6); eye(0.7, 9.9, 1.62, 0.6); body.add(box(1.8, 0.4, 0.2, A, 0, 8.9, 1.62, { mat: glowM(A) }));
    for (const sx of [-1, 1]) { const a = pivot(sx * 3.6, 8.0, 0, box(1.8, 4.6, 1.8, C, 0, -2.3, 0), box(2.3, 1.8, 2.3, C, 0, -5.0, 0.2), box(0.2, 3.0, 0.2, A, 0, -2.3, 0.92, { mat: glowM(A) })); body.add(a); parts.arms.push(a); }
  } else { // cyclops (floating)
    parts.float = true;
    body.add(box(6, 5.4, 5, C, 0, 6, 0), box(6.6, 0.6, 5.6, A, 0, 4.6, 0, { mat: glowM(A) }), box(4.6, 1.2, 4, C, 0, 9.2, 0));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(5.2, 0.35, 6, 32), M(A, { emissive: A, emissiveIntensity: 0.6, stud: false })); ring.rotation.x = Math.PI / 2.4; ring.position.y = 6.4; body.add(ring); parts.ring = ring;
    eye(0, 6.6, 2.55, 2.4); body.add(box(3.4, 0.4, 0.3, '#14102a', 0, 4.0, 2.55));
    for (const sx of [-1, 1]) { body.add(box(0.3, 2.4, 0.3, '#c0c8ff', sx * 1.4, 10.8, 0), box(0.8, 0.8, 0.8, A, sx * 1.4, 12.2, 0, { mat: glowM(A) })); }
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; const t = pivot(Math.cos(a) * 2.2, 3.4, Math.sin(a) * 1.8, box(0.8, 2.4, 0.8, C, 0, -1.2, 0), box(0.6, 1.6, 0.6, A, 0, -3.0, 0)); body.add(t); parts.legs.push(t); }
  }
  // ---- extra detail
  const D = new THREE.Color(C).offsetHSL(0, 0, -0.12).getStyle(), Lc = new THREE.Color(C).offsetHSL(0, 0, 0.1).getStyle();
  const brow = (y, z, w = 2.2) => { const b = box(w, 0.35, 0.3, '#1b1416', 0, y, z); b.visible = false; body.add(b); parts.brows = parts.brows || []; parts.brows.push(b); };
  if (def.kind === 'golem') {
    body.add(box(1.4, 1.4, 0.3, A, 0, 5.6, 1.65, { mat: M(A, { emissive: A, emissiveIntensity: 0.5 }) }), box(5.2, 0.4, 3.4, D, 0, 3.2, 0), box(1.2, 1.2, 1.2, Lc, -1.5, 4.4, 1.2), box(1.0, 1.0, 1.0, Lc, 1.7, 6.2, 1.2));
    parts.arms.forEach((a, i) => { for (let k = -1; k <= 1; k++) a.add(box(0.45, 0.9, 0.45, '#5a3a20', k * 0.55, -5.9, 0.5)); a.add(box(1.0, 0.8, 1.0, A, 0, -1.4, 0.6)); });
    brow(9.75, 1.78, 2.0);
  } else if (def.kind === 'frog') {
    for (let i = 0; i < 9; i++) body.add(box(0.7, 0.3, 0.7, D, (i % 3 - 1) * 1.8 + (i > 5 ? 0.5 : 0), 5.95, -1.6 + Math.floor(i / 3) * 1.4));
    body.add(box(1.0, 0.25, 2.2, '#ff6b8b', 0, 2.6, 3.1)); for (let k = -2; k <= 2; k++) body.add(box(0.3, 0.45, 0.2, '#fff', k * 1.1, 3.15, 2.78));
    brow(7.6, 2.0, 1.6);
  } else if (def.kind === 'scorpion') {
    for (let i = 0; i < 4; i++) body.add(box(4.3, 0.25, 0.3, D, 0, 3.75, -2.2 + i * 1.4));
    for (let k = -1; k <= 1; k += 2) body.add(box(0.25, 0.7, 0.25, '#fff', k * 0.5, 2.0, 4.45));
    brow(3.9, 4.48, 2.0);
  } else if (def.kind === 'magma') {
    for (const sx of [-1, 1]) { const h = box(0.6, 1.8, 0.6, '#2a1f1c', sx * 1.0, 11.6, 0.3); h.rotation.z = -sx * 0.4; body.add(h); body.add(box(0.5, 0.5, 0.5, A, sx * 1.25, 12.5, 0.3, { mat: glowM(A) })); }
    parts.arms.forEach((a) => { for (let k = -1; k <= 1; k++) a.add(box(0.4, 0.6, 0.4, A, k * 0.6, -5.9, 0.9, { mat: glowM(A) })); });
    for (let i = 0; i < 5; i++) body.add(box(0.25, 0.25 + Math.random() * 1.2, 0.2, A, -2 + i, 4.2 + Math.random() * 2.5, 1.72, { mat: glowM(A) }));
    brow(10.6, 1.64, 2.0);
  } else {
    parts.legs.forEach((t) => { for (let k = 0; k < 3; k++) t.add(box(0.25, 0.25, 0.15, '#ffd6ff', 0, -0.5 - k * 0.9, 0.42)); t.add(box(0.5, 0.5, 0.5, A, 0, -3.9, 0, { mat: glowM(A) })); });
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; body.add(box(0.5, 0.5, 0.5, '#ffffff', Math.cos(a) * 2.6, 8.4, Math.sin(a) * 2.2, { mat: glowM('#ffffff') })); }
    brow(8.2, 2.6, 3.4);
  }
  // scale to target height
  const bb = new THREE.Box3().setFromObject(g); const h = bb.max.y - bb.min.y; const s = def.h / h; g.scale.setScalar(s);
  parts.scale = s;
  const zzz = makeLabel(160, 96); zzz.userData.set([{ t: 'Z z z', s: 44, c: '#e8f0ff' }]); zzz.position.set(0, (def.h + 1.2) / s, 0); zzz.scale.multiplyScalar(1.6 / s); g.add(zzz);
  const run = spriteOf(RUN_TEX, 3.2 / s, 2.9 / s); run.position.set(0, (def.h + 2.4) / s, 0); run.visible = false; g.add(run);
  const nm = makeLabel(320, 60); nm.userData.set([{ t: def.name, s: 34, c: '#ffd6d6' }]); nm.position.set(0, (def.h + 0.4) / s, 0); nm.scale.multiplyScalar(1.4 / s); g.add(nm);
  return { g, body, parts, zzz, run, nm };
}
export function animateMonster(m, t, state, speedK) {
  if (m.orig) { const dt = stepDT(m); m.zzz.visible = state === 'sleep'; const role = state === 'sleep' ? 'sleep' : state === 'stun' ? 'hit' : state === 'attack' ? 'attack' : state === 'alert' ? 'wake' : speedK > 0.05 ? (speedK > 0.5 ? 'run' : 'walk') : 'idle'; if (origPlay(m, role) || origPlay(m, 'idle')) m.oan.mixer.update(dt); else { m.body.position.y = state === 'sleep' ? 0 : Math.abs(Math.sin(t * 6)) * 0.4 * speedK; m.body.rotation.z = Math.sin(t * 6) * 0.06 * speedK; } return; }
  if (m.glb) return animGLBMonster(m, state, speedK);
  const p = m.parts; const moving = speedK > 0.05; const sw = Math.sin(t) * 0.6 * Math.min(1, speedK);
  p.legs.forEach((l, i) => (l.rotation.x = (i % 2 ? sw : -sw)));
  if (state === 'chase' || state === 'attack') p.arms.forEach((a, i) => (a.rotation.x = -1.2 + Math.sin(t * 1.3 + i) * 0.4));
  else p.arms.forEach((a, i) => (a.rotation.x = (i % 2 ? -sw : sw) * 0.6));
  if (p.tail) p.tail.rotation.x = Math.sin(t * 0.7) * 0.15 + (state === 'chase' ? -0.2 : 0);
  if (p.ring) p.ring.rotation.z = t * 0.5;
  m.body.position.y = p.float ? 0.6 + Math.sin(t * 0.5) * 0.25 : moving ? Math.abs(Math.sin(t)) * 0.25 : Math.sin(t * 0.25) * 0.05;
  const sleep = state === 'sleep'; p.lids.forEach((l) => (l.visible = sleep)); p.eyes.forEach((e) => (e.visible = !sleep));
  if (p.brows) p.brows.forEach((b) => (b.visible = state === 'chase' || state === 'attack' || state === 'alert'));
  m.zzz.visible = sleep; if (sleep) m.zzz.position.y += Math.sin(t * 2) * 0.004;
  m.body.scale.set(1 + (sleep ? Math.sin(t * 0.6) * 0.025 : 0), 1 + (sleep ? Math.sin(t * 0.6) * 0.04 : 0), 1);
  if (state === 'stun') m.body.rotation.z = Math.sin(t * 8) * 0.06; else m.body.rotation.z = moving ? Math.sin(t) * 0.05 : 0;
}

// ============================================================ eggs
const EGG_LAYERS = [[0.5, 0.2], [0.82, 0.22], [0.98, 0.24], [1.0, 0.24], [0.96, 0.22], [0.84, 0.2], [0.64, 0.18], [0.38, 0.16]];
export function eggColor(e) { return e.m === 1 ? MUT[1].c : e.m === 2 ? MUT[2].c : e.m === 4 ? '#2a1a5a' : e.m === 5 ? '#fffaf0' : RARITY[e.r].c; }
export function makeEgg(e, withFx = true) {
  const g = new THREE.Group(); const inner = new THREE.Group(); g.add(inner);
  const base = eggColor(e); const rnd = seeded(e.z * 100 + e.r * 10 + e.m + 3);
  const spot = new THREE.Color(base).offsetHSL(0.02, 0.05, e.r % 2 ? -0.2 : 0.18).getStyle();
  let y = 0;
  EGG_LAYERS.forEach(([w, h], i) => {
    let mat;
    if (e.m === 3) mat = M(new THREE.Color().setHSL(i / EGG_LAYERS.length, 0.85, 0.62).getStyle());
    else if (e.m === 1 || e.m === 2) mat = MS(base, { emissive: base, emissiveIntensity: 0.12 });
    else if (e.m === 4) mat = M(base, { emissive: '#3a1a8a', emissiveIntensity: 0.6 });
    else if (e.m === 5) mat = M(base, { emissive: '#ffe9a0', emissiveIntensity: 0.5 });
    else mat = M(base, e.r >= 4 ? { emissive: base, emissiveIntensity: 0.18 } : {});
    inner.add(box(w, h, w, null, 0, y + h / 2, 0, { mat, unit: 0.25 })); y += h;
  });
  // spots
  const nsp = 4 + Math.min(6, e.r);
  for (let i = 0; i < nsp; i++) {
    const a = rnd() * Math.PI * 2; const li = 1 + Math.floor(rnd() * 5); const w = EGG_LAYERS[li][0]; let yy = 0; for (let k = 0; k < li; k++) yy += EGG_LAYERS[k][1];
    const sc = e.m === 4 ? '#ffffff' : e.m === 5 ? '#ffcf3a' : spot;
    inner.add(box(0.16, 0.16, 0.16, null, Math.cos(a) * w * 0.49, yy + 0.1, Math.sin(a) * w * 0.49, { mat: M(sc, e.m >= 4 ? { emissive: sc, emissiveIntensity: 0.8 } : {}), unit: 0.25, cast: false }));
  }
  if (ASSETS.ready && ASSETS.orig && typeof e.dragon !== 'number') { const o = ASSETS.orig.eggs[ZONES[e.z].key + '-' + (e.p ?? 0)]; if (o) { inner.clear(); const em = origModel(o, y); inner.add(em); if (e.m) em.traverse((x) => { if (x.isMesh) { x.material = [].concat(x.material).map((q) => { const c = q.clone(); if (c.color && e.m !== 3) c.color.lerp(new THREE.Color(MUT[e.m].c), 0.55); if ('emissive' in c && c.emissive) { c.emissive.set(MUT[e.m].c); c.emissiveIntensity = 0.25; } return c; }); if (x.material.length === 1) x.material = x.material[0]; } }); } }
  g.userData.inner = inner; g.userData.h = y;
  const sc = SIZE[e.s].scale * 1.7; g.scale.setScalar(sc);
  if (withFx) {
    if (e.r >= 2 || e.m) { const gl = glow(e.m ? MUT[e.m].c : RARITY[e.r].c, 2.4 + e.r * 0.18, 0.9); gl.position.y = 0.9; g.add(gl); }
    if (e.r >= 4 || e.m >= 2) {
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.55, 16, 10, 1, true), new THREE.MeshBasicMaterial({ color: e.m >= 2 ? MUT[e.m].c : RARITY[e.r].c, transparent: true, opacity: 0.25, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      beam.position.y = 8; g.add(beam); g.userData.beam = beam;
    }
    if (e.m === 5 || e.r >= 8) { const crown = group(box(0.7, 0.18, 0.7, '#ffd23f', 0, 0, 0, { mat: MS('#ffd23f') }), ...[[-0.25, -0.25], [0.25, -0.25], [-0.25, 0.25], [0.25, 0.25]].map(([x, z]) => box(0.14, 0.2, 0.14, '#ffd23f', x, 0.18, z, { mat: MS('#ffd23f') }))); crown.position.y = y + 0.12; inner.add(crown); }
  }
  return g;
}
export function makeNest(scale = 1) {
  if (ASSETS.ready && ASSETS.orig && ASSETS.orig.nest) { const m = origModel(ASSETS.orig.nest, 0.9 * scale); const g = new THREE.Group(); g.add(m); m.scale.multiplyScalar(1); const bb = new THREE.Box3().setFromObject(g); const w = Math.max(0.01, bb.max.x - bb.min.x); g.scale.setScalar((3.2 * scale) / w * (0.9 * scale) / (0.9 * scale)); return g; }
  const g = new THREE.Group(); const rnd = seeded(7 + Math.floor(scale * 10));
  const cols = ['#c8812f', '#e09a3e', '#a96a25', '#d98b2b'];
  for (let i = 0; i < 22; i++) { const a = (i / 22) * Math.PI * 2; const r = 1.05 + rnd() * 0.12; const b = box(0.6, 0.28 + rnd() * 0.18, 0.28, cols[i % 4], Math.cos(a) * r, 0.2 + rnd() * 0.12, Math.sin(a) * r, { cast: false }); b.rotation.y = -a + rnd() * 0.5; g.add(b); }
  g.add(box(1.9, 0.14, 1.9, '#b8752a', 0, 0.08, 0, { cast: false }));
  g.scale.setScalar(scale); return g;
}

// ============================================================ pets (voxel)
const ARCH = ['quad', 'bird', 'blob', 'quad', 'quad', 'bird', 'blob', 'serpent', 'quad', 'dragon'];
export function makePet(e) {
  if (ASSETS.ready && ASSETS.orig) { const o = typeof e.dragon === 'number' ? ASSETS.orig.dragons[e.dragon] : ASSETS.orig.pets[ZONES[e.z].key + '-' + (e.p ?? 0)]; if (o) return origPet(e, o); }
  if (ASSETS.ready && (e.dragon !== undefined || (ZONES[e.z] && (ZONES[e.z].eggs || PET_MAP[ZONES[e.z].key])))) return glbPet(e);
  const z = ZONES[e.z]; const col0 = z.pal[e.r];
  const col = e.m === 1 ? MUT[1].c : e.m === 2 ? MUT[2].c : e.m === 4 ? '#3a2a8a' : e.m === 5 ? '#fff8e0' : col0;
  const mk = (c) => (e.m === 1 || e.m === 2 ? MS(c) : e.m >= 4 ? M(c, { emissive: e.m === 4 ? '#5a3aff' : '#ffe9a0', emissiveIntensity: 0.4 }) : M(c));
  const dark = new THREE.Color(col).offsetHSL(0, 0, -0.18).getStyle(); const light = new THREE.Color(col).offsetHSL(0, 0, 0.15).getStyle();
  const g = new THREE.Group(); const inner = new THREE.Group(); g.add(inner); const legs = [];
  const eyes = (y, z, gap = 0.22, s = 0.16) => { for (const sx of [-1, 1]) { inner.add(box(s, s, 0.06, '#ffffff', sx * gap, y + 0.02, z, { m: { stud: false }, cast: false }), box(s * 0.55, s * 0.6, 0.07, '#111', sx * gap, y, z + 0.01, { m: { stud: false }, cast: false })); } };
  const a = ARCH[e.r];
  const P = (c, ...args) => box(...args.slice(0, 3), null, ...args.slice(3), { mat: mk(c), unit: 0.25 });
  if (a === 'quad' || a === 'dragon') {
    inner.add(P(col, 1.0, 0.8, 1.4, 0, 0.75, 0), P(light, 0.8, 0.5, 1.2, 0, 0.6, 0.05), P(col, 0.9, 0.8, 0.8, 0, 1.35, 0.75));
    eyes(1.45, 1.16); inner.add(P(dark, 0.4, 0.25, 0.2, 0, 1.2, 1.18));
    for (const sx of [-1, 1]) inner.add(P(dark, 0.22, 0.4, 0.2, sx * 0.3, 1.9, 0.65));
    for (const [x, zz] of [[-0.35, 0.5], [0.35, 0.5], [-0.35, -0.5], [0.35, -0.5]]) { const l = pivot(x, 0.5, zz, P(dark, 0.28, 0.5, 0.28, 0, -0.25, 0)); inner.add(l); legs.push(l); }
    { const tl = P(dark, 0.2, 0.2, 0.6, 0, 0.95, -0.9); inner.add(tl); inner.userData.tail = tl; }
    if (a === 'dragon') { for (const sx of [-1, 1]) { const w = P(light, 1.2, 0.08, 0.7, sx * 1.0, 1.25, -0.1); w.rotation.z = sx * 0.4; inner.add(w); } inner.add(P('#ffd23f', 0.15, 0.4, 0.15, -0.2, 1.95, 0.9), P('#ffd23f', 0.15, 0.4, 0.15, 0.2, 1.95, 0.9)); }
  } else if (a === 'bird') {
    inner.add(P(col, 1.0, 1.0, 1.0, 0, 0.75, 0), P(light, 0.7, 0.6, 0.2, 0, 0.6, 0.5)); eyes(1.0, 0.51, 0.2);
    inner.add(P('#ffb52e', 0.3, 0.2, 0.3, 0, 0.82, 0.62)); for (const sx of [-1, 1]) { const w = P(dark, 0.15, 0.6, 0.7, sx * 0.57, 0.8, -0.05); inner.add(w); legs.push(w); inner.add(P('#ffb52e', 0.12, 0.3, 0.12, sx * 0.25, 0.15, 0)); }
    inner.add(P(dark, 0.3, 0.35, 0.15, 0, 1.4, 0));
  } else if (a === 'blob') {
    inner.add(P(col, 1.3, 1.1, 1.2, 0, 0.6, 0), P(light, 1.0, 0.25, 1.0, 0, 1.25, 0)); eyes(0.8, 0.61, 0.28, 0.2);
    for (const sx of [-1, 1]) { const l = P(dark, 0.3, 0.3, 0.3, sx * 0.4, 0.1, 0.3); inner.add(l); legs.push(l); }
  } else { // serpent
    for (let i = 0; i < 5; i++) inner.add(P(i % 2 ? col : dark, 0.55, 0.55, 0.55, Math.sin(i) * 0.35, 0.3 + (i === 4 ? 0.5 : 0), -0.8 + i * 0.45));
    inner.add(P(col, 0.7, 0.6, 0.7, Math.sin(4) * 0.35, 1.05, 1.1)); eyes(1.15, 1.46, 0.18, 0.14);
  }
  if (e.r >= 6) { const h = glow(RARITY[e.r].c, 2.6, 0.8); h.position.y = 0.9; g.add(h); }
  if (e.m >= 1) { const h = glow(MUT[e.m].c, 2.4, 0.7); h.position.y = 0.9; g.add(h); }
  if (e.m === 3) inner.userData.rainbow = true;
  g.scale.setScalar(SIZE[e.s].scale * 1.1);
  return { g, inner, legs };
}

// ============================================================ props
export function makeFence(len, color = '#e8ecf2', post = '#9aa3b5') {
  const g = new THREE.Group(); const n = Math.max(1, Math.round(len / 3));
  for (let i = 0; i <= n; i++) g.add(box(0.45, 1.6, 0.45, post, -len / 2 + (i * len) / n, 0.8, 0));
  for (let i = 0; i < n; i++) {
    const x0 = -len / 2 + (i * len) / n, w = len / n;
    g.add(box(w, 0.25, 0.25, color, x0 + w / 2, 1.45, 0, { cast: false }), box(w, 0.25, 0.25, color, x0 + w / 2, 0.25, 0, { cast: false }));
    const d1 = box(Math.hypot(w, 1.2), 0.22, 0.22, color, x0 + w / 2, 0.85, 0, { cast: false }); d1.rotation.z = Math.atan2(1.2, w); g.add(d1);
    const d2 = box(Math.hypot(w, 1.2), 0.22, 0.22, color, x0 + w / 2, 0.85, 0, { cast: false }); d2.rotation.z = -Math.atan2(1.2, w); g.add(d2);
  }
  return g;
}
export function makeTree(kind, rnd = Math.random) {
  const g = new THREE.Group();
  if (kind === 'forest') {
    const h = 3 + rnd() * 2; g.add(box(1, h, 1, '#8a5a32', 0, h / 2, 0));
    const c = ['#4fb84a', '#5cc957', '#3fa53f'][Math.floor(rnd() * 3)];
    g.add(box(4, 2, 4, c, 0, h + 0.6, 0), box(3, 1.6, 3, c, 0, h + 2.2, 0), box(1.8, 1, 1.8, c, 0, h + 3.4, 0));
  } else if (kind === 'lake') {
    const h = 3 + rnd() * 1.5; g.add(box(0.8, h, 0.8, '#7a5a3a', 0, h / 2, 0)); g.add(box(3.2, 2.4, 3.2, '#3fbf8f', 0, h + 0.8, 0), box(2.2, 1.2, 2.2, '#56d6a0', 0, h + 2.4, 0));
  } else if (kind === 'desert') {
    if (rnd() < 0.6) { const h = 2.5 + rnd() * 2; g.add(box(0.9, h, 0.9, '#4caf50', 0, h / 2, 0), box(0.7, 1.4, 0.7, '#4caf50', 0.8, h * 0.55, 0), box(0.7, 0.7, 0.7, '#4caf50', 0.8, h * 0.55 - 0.9, 0), box(0.7, 1.2, 0.7, '#4caf50', -0.8, h * 0.7, 0)); }
    else { g.add(box(2.4, 1.2, 2, '#d9a35a', 0, 0.6, 0), box(1.4, 0.8, 1.2, '#c98f4f', 0.3, 1.5, 0)); }
  } else if (kind === 'volcano') {
    if (rnd() < 0.5) { g.add(box(2.6, 1.6, 2.4, '#3a2f2f', 0, 0.8, 0), box(1.4, 1.2, 1.4, '#2a2222', -0.3, 2, 0.2), box(0.5, 0.5, 0.5, '#ff7a1a', 0.6, 1.7, 0.9, { mat: M('#ff7a1a', { emissive: '#ff5a00', emissiveIntensity: 1 }) })); }
    else { const h = 3 + rnd() * 2; g.add(box(0.7, h, 0.7, '#2a1f1f', 0, h / 2, 0), box(2, 0.4, 0.4, '#2a1f1f', 0.6, h * 0.7, 0), box(0.4, 1.2, 0.4, '#2a1f1f', 1.4, h * 0.7 + 0.5, 0)); }
  } else {
    if (rnd() < 0.5) { const c = ['#28e0ff', '#ff7af0', '#9f7bff'][Math.floor(rnd() * 3)]; const h = 2 + rnd() * 3; const cr = box(0.9, h, 0.9, c, 0, h / 2, 0, { mat: M(c, { emissive: c, emissiveIntensity: 0.6 }) }); cr.rotation.z = rnd() * 0.4 - 0.2; g.add(cr, box(1.8, 0.6, 1.8, '#4a3f8a', 0, 0.3, 0)); }
    else { g.add(box(2.2, 1.2, 2.2, '#5a4fa0', 0, 0.6, 0), box(1.2, 0.6, 1.2, '#6a5fb5', 0.2, 1.5, -0.2)); }
  }
  return g;
}
export function makeTreadmill(level) {
  const tier = level < 3 ? 0 : level < 6 ? 1 : level < 8 ? 2 : 3;
  const [frame, rail] = [['#b8743a', '#8a5226'], ['#9aa3b5', '#6b7385'], ['#ffd23f', '#e0a800'], ['#7df9ff', '#ffffff']][tier];
  const g = new THREE.Group(); const fm = tier >= 2 ? MS(frame) : M(frame);
  g.add(box(3.2, 0.8, 6, frame, 0, 0.4, 0, { mat: fm }));
  const [bc, bx] = canvas(64, 128); bx.fillStyle = '#2b2b33'; bx.fillRect(0, 0, 64, 128); bx.fillStyle = '#3d3d48'; for (let i = 0; i < 128; i += 16) bx.fillRect(0, i, 64, 6);
  const bt = tex(bc); bt.repeat.set(1, 2);
  const belt = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 5.6), new THREE.MeshLambertMaterial({ map: bt })); belt.rotation.x = -Math.PI / 2; belt.position.y = 0.82; g.add(belt);
  for (const sx of [-1, 1]) g.add(box(0.3, 2.2, 0.3, rail, sx * 1.45, 1.9, 2.4, { mat: tier >= 2 ? MS(rail) : M(rail) }), box(0.25, 0.25, 3.2, rail, sx * 1.45, 1.9, 1.0));
  g.add(box(3.2, 0.3, 0.3, rail, 0, 3.0, 2.4), box(1.8, 1.1, 0.25, '#1b1b2b', 0, 3.4, 2.5));
  if (tier >= 2) for (const sx of [-1, 1]) { const w = box(2.4, 1.4, 0.15, '#ffffff', sx * 2.6, 2.4, 2.2); w.rotation.z = sx * 0.3; g.add(w); }
  if (tier >= 1) for (const sx of [-1, 1]) g.add(glow(tier >= 3 ? '#7df9ff' : '#ffd23f', 2.2, 0.8).translateX(sx * 1.45).translateY(3.4).translateZ(2.4));
  return { g, belt: bt };
}
// upgrade board with two buttons, drawn on canvas; returns mesh + redraw(info) + hit(uv)
export function makeBoard(w = 6, h = 3) {
  const [c, x] = canvas(512, 256); const t = tex(c, false);
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, transparent: true }));
  const g = new THREE.Group(); g.add(mesh);
  g.add(box(0.4, 3, 0.4, '#3b4a8a', -w * 0.3, -h / 2 - 1.2, -0.25), box(0.4, 3, 0.4, '#3b4a8a', w * 0.3, -h / 2 - 1.2, -0.25), box(w + 0.3, h + 0.3, 0.3, '#2a3a7a', 0, 0, -0.2));
  const btns = { buy: [30, 140, 220, 96], free: [262, 140, 220, 96] };
  const redraw = ({ title, cost, free, maxed, afford }) => {
    x.clearRect(0, 0, 512, 256); const gr = x.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, '#4f6bff'); gr.addColorStop(1, '#3a3fd0'); x.fillStyle = gr; x.beginPath(); x.roundRect(4, 4, 504, 248, 26); x.fill();
    x.lineWidth = 8; x.strokeStyle = '#1b1b4a'; x.stroke();
    x.font = 'italic 900 50px "Lilita One","Arial Black",sans-serif'; x.textAlign = 'center'; x.lineJoin = 'round'; x.lineWidth = 9; x.strokeStyle = '#1b1b4a'; x.strokeText(title, 256, 86); x.fillStyle = '#fff'; x.fillText(title, 256, 86);
    if (maxed) { x.fillStyle = '#ffd23f'; x.font = '900 56px "Lilita One",sans-serif'; x.strokeText('MAX', 256, 200); x.fillText('MAX', 256, 200); t.needsUpdate = true; return; }
    const btn = ([bx, by, bw, bh], col, txt) => { x.fillStyle = '#1b1b4a'; x.beginPath(); x.roundRect(bx, by + 6, bw, bh, 18); x.fill(); x.fillStyle = col; x.beginPath(); x.roundRect(bx, by, bw, bh, 18); x.fill(); x.font = '900 44px "Lilita One","Arial Black",sans-serif'; x.lineWidth = 8; x.strokeText(txt, bx + bw / 2, by + 64); x.fillStyle = '#fff'; x.fillText(txt, bx + bw / 2, by + 64); };
    btn(btns.buy, afford ? '#35c46a' : '#7b8090', cost); btn(btns.free, free ? '#ff8a1f' : '#7b8090', free ? 'FREE' : '대기중');
    t.needsUpdate = true;
  };
  const hit = (uv) => { const px = uv.x * 512, py = (1 - uv.y) * 256; for (const [k, [bx, by, bw, bh]] of Object.entries(btns)) if (px >= bx && px <= bx + bw && py >= by && py <= by + bh) return k; return null; };
  return { g, mesh, redraw, hit };
}
export function makeCloud(rnd = Math.random) {
  const g = new THREE.Group(); const m = new THREE.MeshLambertMaterial({ color: '#ffffff', emissive: '#ffffff', emissiveIntensity: 0.35 });
  const n = 3 + Math.floor(rnd() * 3); for (let i = 0; i < n; i++) { const b = new THREE.Mesh(vgeo(6 + rnd() * 8, 2 + rnd() * 2, 5 + rnd() * 5), m); b.position.set(i * 5 - n * 2.5, rnd() * 1.5, rnd() * 3); g.add(b); }
  return g;
}
export function makeDragonStatue() {
  const g = new THREE.Group(); const C = '#38c0a8', A = '#ffd23f';
  g.add(box(9, 1, 9, '#3a2f6a', 0, 0.5, 0), box(7.6, 0.4, 7.6, '#6a4fd0', 0, 1.2, 0, { mat: M('#6a4fd0', { emissive: '#6a4fd0', emissiveIntensity: 0.4 }) }));
  g.add(box(3, 2.4, 4.4, C, 0, 3, 0), box(2, 2, 2.4, C, 0, 4.8, 2.4), box(1.4, 1, 1.2, C, 0, 4.4, 3.8), box(0.3, 0.3, 0.1, '#ffd000', -0.5, 5.2, 3.62), box(0.3, 0.3, 0.1, '#ffd000', 0.5, 5.2, 3.62));
  for (const sx of [-1, 1]) { const w = box(3.6, 0.3, 2.4, '#5fe0c8', sx * 3, 4.6, -0.4); w.rotation.z = sx * 0.5; g.add(w, box(0.3, 1, 0.3, A, sx * 0.6, 6.2, 2.2)); g.add(box(0.9, 1.6, 0.9, C, sx * 1.1, 1.9, 1.4), box(0.9, 1.6, 0.9, C, sx * 1.1, 1.9, -1.4)); }
  g.add(box(0.8, 0.8, 3, C, 0, 2.6, -3.4));
  return g;
}

export function makeStall(title = '트레일 상점') {
  const g = new THREE.Group();
  g.add(box(6, 2.2, 2.6, '#a8743a', 0, 1.1, 0), box(6.4, 0.3, 3, '#7a5226', 0, 2.35, 0));
  for (const sx of [-1, 1]) g.add(box(0.35, 4.2, 0.35, '#7a5226', sx * 2.9, 3.6, -1.1), box(0.35, 4.2, 0.35, '#7a5226', sx * 2.9, 3.6, 1.1));
  for (let i = 0; i < 6; i++) { const s = box(1.1, 0.3, 3.6, i % 2 ? '#ffffff' : '#ff3d4d', -2.75 + i * 1.1, 5.8, 0.3); s.rotation.x = -0.25; g.add(s); }
  const l = makeLabel(400, 80); l.userData.set([{ t: title, s: 52, c: '#ffffff' }]); l.position.set(0, 7.4, 0); l.scale.set(7, 1.4, 1); g.add(l);
  return g;
}

// ============================================================ accessories (skins)
export function addAccessory(av, id) {
  if (av.acc) { av.acc.forEach((o) => o.removeFromParent()); }
  av.acc = []; const root = av.accRoot || av.root; const add = (parent, o) => { parent.add(o); av.acc.push(o); };
  const wing = (col, edge, sx) => { const g = pivot(sx * 0.7, 4.2, -0.7); for (let i = 0; i < 4; i++) { const f = box(2.6 - i * 0.45, 0.5, 0.18, i % 2 ? edge : col, sx * (1.3 - i * 0.1), -i * 0.55, 0); g.add(f); } g.rotation.z = sx * 0.35; g.rotation.y = -sx * 0.4; return g; };
  if (id === 'cape') { const c = pivot(0, 4, -0.6, box(2.2, 3.4, 0.15, '#ff3d4d', 0, -1.7, 0)); c.rotation.x = 0.25; add(root, c); av.cape = c; }
  if (id === 'wingW') { add(root, wing('#ffffff', '#e8eef7', -1)); add(root, wing('#ffffff', '#e8eef7', 1)); }
  if (id === 'wingD') { add(root, wing('#1b1b2b', '#c4243a', -1)); add(root, wing('#1b1b2b', '#c4243a', 1)); }
  if (id === 'scythe') { const s = group(box(0.3, 6, 0.3, '#2a1f1f', 0, 0, 0), box(3.2, 0.5, 0.2, '#c0c8d8', -1.4, 2.9, 0, { mat: MS('#c0c8d8') }), box(0.6, 0.6, 0.22, '#c4243a', 0, 2.9, 0)); s.position.set(0.3, 3.2, -0.75); s.rotation.z = 0.6; add(root, s); }
  if (id === 'jet') { for (const sx of [-0.5, 0.5]) { add(root, box(0.8, 1.8, 0.8, '#c0c8d8', sx, 3.3, -0.9, { mat: MS('#c0c8d8') })); const f = glow('#ff9a1a', 1.6); f.position.set(sx, 2.0, -0.9); add(root, f); } }
  if (id === 'crown') { const c = group(box(1.4, 0.35, 1.4, '#ffd23f', 0, 0, 0, { mat: MS('#ffd23f') }), ...[[-0.55, -0.55], [0.55, -0.55], [-0.55, 0.55], [0.55, 0.55], [0, -0.55], [0, 0.55]].map(([x, z]) => box(0.28, 0.4, 0.28, '#ffd23f', x, 0.35, z, { mat: MS('#ffd23f') }))); c.position.y = 5.55; add(root, c); const a = glow('#fff36b', 7, 0.5); a.position.y = 3; add(root, a); }
}
export function monsterAura(color) { const g = new THREE.Group(); for (let i = 0; i < 3; i++) { const s = glow(color, 10 + i * 4, 0.35); s.position.y = 4 + i * 2; g.add(s); } g.visible = false; return g; }

export function animatePet(p, T, i, moving = 0) {
  if (p.orig) { const dt = stepDT(p); if (origPlay(p, moving > 0.1 ? 'walk' : 'idle')) p.oan.mixer.update(dt); else { p.inner.position.y = Math.abs(Math.sin(T * 2.2 + i)) * 0.12; p.inner.rotation.y = Math.sin(T * 0.7 + i) * 0.25; } return; }
  if (p.glb) animGLBPet(p, T, i);
  const inner = p.inner; const ph = T * 3 + i * 1.7; const hopCycle = (T * 0.6 + i * 0.37) % 1;
  inner.position.y = hopCycle < 0.18 ? Math.sin((hopCycle / 0.18) * Math.PI) * 0.45 : Math.abs(Math.sin(ph)) * 0.06;
  inner.rotation.y = Math.sin(T * 0.5 + i) * 0.6; inner.rotation.z = Math.sin(ph) * 0.04;
  const sq = hopCycle < 0.04 || (hopCycle > 0.17 && hopCycle < 0.22) ? 0.12 : 0; inner.scale.set(1 + sq, 1 - sq, 1 + sq);
  (p.legs || []).forEach((l, k) => (l.rotation.x = Math.sin(ph * 2 + k * Math.PI) * (0.35 + moving * 0.4)));
  if (inner.userData.tail) inner.userData.tail.rotation.y = Math.sin(T * 9 + i) * 0.6;
}
export const SPARK_TEX = (() => { const [c, x] = canvas(64, 64); const g = x.createRadialGradient(32, 32, 0, 32, 32, 30); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.2, 'rgba(255,255,255,.6)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g;
  x.beginPath(); x.moveTo(32, 0); x.quadraticCurveTo(36, 28, 64, 32); x.quadraticCurveTo(36, 36, 32, 64); x.quadraticCurveTo(28, 36, 0, 32); x.quadraticCurveTo(28, 28, 32, 0); x.fill(); return tex(c, false); })();
export function sparkle(color, size) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: SPARK_TEX, color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); s.scale.setScalar(size); return s; }

// ============================================================ CC0 GLB models (Kenney Blocky Characters / Cube Pets / Nature Kit)
// ---- original pack helpers (Unity left-handed exports are mirrored on x unless the converter already fixed handedness)
function origModel(o, h) { if (!o) return null; const root = new THREE.Group(); const sc = SkeletonUtils.clone(o.gltf.scene); root.add(sc); for (const p of o.parts) root.add(SkeletonUtils.clone(p.scene));
  root.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; if (o.tex) { const mats = [].concat(m.material).map((x) => { const c = x.clone(); if (!c.map) { c.map = o.tex; c.needsUpdate = true; } return c; }); m.material = Array.isArray(m.material) ? mats : mats[0]; } } });
  if (o.en.mirrored !== false) root.scale.x *= -1; const wrap = new THREE.Group(); wrap.add(root); fitHeight(wrap, h); return wrap; }
function origAnims(obj, o) { const clips = (o && o.gltf.animations) || []; if (!clips.length) return null; const mixer = new THREE.AnimationMixer(obj); const actions = {}; clips.forEach((c) => (actions[c.name] = mixer.clipAction(c))); const role = (o.en && o.en.role) || {}; return { mixer, actions, role }; }
function origPlay(x, role, fade = 0.2) { const an = x.oan; if (!an) return false; const name = an.role[role] || Object.keys(an.actions).find((k) => k.toLowerCase().includes(role)); const act = name && an.actions[name]; if (!act) return false; if (x.curAct !== act) { if (x.curAct) x.curAct.fadeOut(fade); act.reset().fadeIn(fade).play(); x.curAct = act; } return true; }
function cloneGLB(gltf) { const sc = gltf.scene.clone(true); sc.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); return sc; }
function fitHeight(obj, h) { obj.updateMatrixWorld(true); const bb = new THREE.Box3().setFromObject(obj); const k = h / Math.max(0.01, bb.max.y - bb.min.y); obj.scale.multiplyScalar(k); obj.position.y -= bb.min.y * k; return k; }
function mkMixer(model, clips) { const mixer = new THREE.AnimationMixer(model); const actions = {}; clips.forEach((c) => (actions[c.name] = mixer.clipAction(c))); return { mixer, actions }; }
function playClip(o, name, fade = 0.2, once = false) {
  if (o.cur === name || !o.actions[name]) return; const a = o.actions[name]; a.reset(); a.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity); a.clampWhenFinished = once; a.enabled = true; a.setEffectiveWeight(1);
  if (o.cur && o.actions[o.cur]) a.crossFadeFrom(o.actions[o.cur], fade, false); a.play(); o.cur = name;
}
const stepDT = (o) => { const now = performance.now(); const dt = Math.min(0.05, (now - (o.lastT || now)) / 1000); o.lastT = now; return dt; };
export function glbAvatar(id) {
  const gltf = ASSETS.chars[id]; const model = cloneGLB(gltf); const g = new THREE.Group(); const wrap = new THREE.Group(); wrap.add(model); g.add(wrap);
  fitHeight(model, 2.95); const nd = (n) => model.getObjectByName(n);
  const av = { g, root: wrap, model, head: nd('head'), torso: nd('torso'), armL: nd('arm-left'), armR: nd('arm-right'), legL: nd('leg-left'), legR: nd('leg-right'), glb: true, height: 2.95, lastT: performance.now() };
  Object.assign(av, mkMixer(model, gltf.animations)); playClip(av, 'idle', 0);
  const hold = new THREE.Object3D(); hold.position.y = 3.2; g.add(hold); av.hold = hold;
  const accRoot = new THREE.Group(); accRoot.scale.setScalar(0.55); accRoot.position.set(0, -0.15, 0.05); g.add(accRoot); av.accRoot = accRoot;
  return av;
}
function animGLBAvatar(a, moving, carrying, grounded, slap, squash, stunned) {
  const dt = stepDT(a);
  const clip = stunned ? 'die' : slap > 0 ? 'attack-melee-right' : moving > 0.6 ? 'sprint' : moving > 0.15 ? 'walk' : 'idle';
  playClip(a, clip, clip === 'die' ? 0.1 : 0.18, clip === 'die' || clip === 'attack-melee-right');
  a.mixer.timeScale = clip === 'sprint' || clip === 'walk' ? 0.75 + moving * 0.6 : 1; a.mixer.update(dt);
  if (!grounded && !stunned) { if (a.legL) a.legL.rotation.x = -0.6; if (a.legR) a.legR.rotation.x = 0.4; if (!carrying && a.armL) { a.armL.rotation.x = -2.6; a.armR.rotation.x = -2.6; } }
  if (carrying && !stunned && a.armL) { a.armL.rotation.set(Math.PI, 0, 0); a.armR.rotation.set(Math.PI, 0, 0); }
  a.root.scale.set(1 + squash * 0.7, 1 - squash, 1 + squash * 0.7);
}
export const PET_MAP = { forest: ['bunny', 'hog', 'beaver', 'fox', 'deer', 'koala', 'cat', 'monkey', 'panda', 'tiger'], lake: ['chick', 'fish', 'crab', 'penguin', 'parrot', 'polar', 'dog', 'cow', 'elephant', 'giraffe'], desert: ['caterpillar', 'bee', 'pig', 'fox', 'giraffe', 'lion', 'cat', 'monkey', 'elephant', 'tiger'], volcano: ['hog', 'pig', 'bee', 'dog', 'lion', 'parrot', 'monkey', 'tiger', 'polar', 'elephant'], space: ['bunny', 'cat', 'penguin', 'koala', 'panda', 'fish', 'dog', 'monkey', 'giraffe', 'elephant'] };
const ZONE_TINT = { forest: null, lake: null, desert: '#fff0cc', volcano: '#ffc0a0', space: '#d8c8ff' };
export const LIVE_ANIM = new Set();
function origPet(e, o) { const model = origModel(o, 1.25); const g = new THREE.Group(); const inner = new THREE.Group(); inner.add(model); g.add(inner);
  if (e.r >= 6) { const h = glow(RARITY[e.r].c, 2.6, 0.8); h.position.y = 0.9; g.add(h); } if (e.m >= 1) { const h = glow(MUT[e.m].c, 2.4, 0.7); h.position.y = 0.9; g.add(h); }
  if (e.m === 1 || e.m === 2) model.traverse((x) => { if (x.isMesh) { x.material = [].concat(x.material).map((q) => { const c = q.clone(); if (c.color) c.color.set(e.m === 1 ? '#e4ecf6' : '#ffd34a'); if ('metalness' in c) { c.metalness = 0.8; c.roughness = 0.3; } return c; }); if (x.material.length === 1) x.material = x.material[0]; } });
  g.scale.setScalar(SIZE[e.s].scale); const p = { g, inner, model, glb: true, orig: true, lastT: performance.now(), legs: [] }; p.oan = origAnims(model, o); return p; }
export function glbPet(e) {
  const key = ZONES[e.z].key; const eg = typeof e.dragon === 'number' ? DRAGONS[e.dragon] : ZONES[e.z].eggs && ZONES[e.z].eggs[e.p ?? 0]; const id = eg ? eg.model : PET_MAP[key][e.r]; const gltf = ASSETS.pets[id] || ASSETS.pets.bunny; const model = cloneGLB(gltf); fitHeight(model, 1.25);
  const mats = []; const tint = eg ? eg.tint : ZONE_TINT[key];
  model.traverse((o) => { if (!o.isMesh) return; const m = o.material.clone(); if (tint) m.color.set(tint);
    if (e.m === 1) { m.color.set('#e4ecf6'); m.metalness = 0.85; m.roughness = 0.25; } else if (e.m === 2) { m.color.set('#ffd34a'); m.metalness = 0.85; m.roughness = 0.25; }
    else if (e.m === 4) { m.color.set('#6a4cff'); if (m.emissive) { m.emissive.set('#3a1aa0'); m.emissiveIntensity = 0.7; } } else if (e.m === 5) { m.color.set('#fffbe8'); if (m.emissive) { m.emissive.set('#ffd86a'); m.emissiveIntensity = 0.45; } }
    if (key === 'space' && !e.m) { if (m.emissive) { m.emissive.set('#2a1a70'); m.emissiveIntensity = 0.35; } } if (key === 'volcano' && !e.m) { if (m.emissive) { m.emissive.set('#5a1800'); m.emissiveIntensity = 0.3; } }
    o.material = m; mats.push(m); });
  const g = new THREE.Group(); const inner = new THREE.Group(); inner.add(model); g.add(inner);
  if (e.r >= 6) { const h = glow(RARITY[e.r].c, 2.6, 0.8); h.position.y = 0.9; g.add(h); }
  if (e.m >= 1) { const h = glow(MUT[e.m].c, 2.4, 0.7); h.position.y = 0.9; g.add(h); }
  if (e.r >= 8) { const crown = group(box(0.7, 0.18, 0.7, '#ffd23f', 0, 0, 0, { mat: MS('#ffd23f') }), ...[[-0.25, -0.25], [0.25, -0.25], [-0.25, 0.25], [0.25, 0.25]].map(([x, z]) => box(0.14, 0.2, 0.14, '#ffd23f', x, 0.18, z, { mat: MS('#ffd23f') }))); crown.position.y = 1.4; inner.add(crown); }
  g.scale.setScalar(SIZE[e.s].scale * 1.1);
  const p = { g, inner, legs: [], glb: true, mats, rainbow: e.m === 3, lastT: performance.now(), nextDance: 3 + Math.random() * 8 };
  Object.assign(p, mkMixer(model, gltf.animations)); playClip(p, 'idle', 0); p.actions.idle && (p.actions.idle.time = Math.random() * 2);
  LIVE_ANIM.add(p); return p;
}
function animGLBPet(p, T, i) {
  const dt = stepDT(p); p.nextDance -= dt;
  if (p.nextDance <= 0) { const c = ['dance', 'gesture-positive', 'eat'][Math.floor(Math.random() * 3)]; playClip(p, c, 0.2); p.danceT = 2.2; p.nextDance = 6 + Math.random() * 10; }
  if (p.danceT > 0) { p.danceT -= dt; if (p.danceT <= 0) playClip(p, 'idle', 0.3); }
  p.mixer.update(dt);
  if (p.rainbow) p.mats.forEach((m) => m.color.setHSL((T * 0.25) % 1, 0.8, 0.65));
}
export function tickLiveAnims(T, near) { LIVE_ANIM.forEach((p) => { if (!p.g.parent) { p.orphan = (p.orphan || 0) + 1; if (p.orphan > 600) LIVE_ANIM.delete(p); return; } p.orphan = 0; if (near && !near(p.g)) return; if (p.glb && !p.ownedByLoop) animGLBPet(p, T, 0); }); }
const MON_MODEL = { golem: ['char', 'o'], frog: ['pet', 'crab'], scorpion: ['pet', 'lion'], magma: ['char', 'g'], cyclops: ['char', 'h'], chicken: ['pet', 'chick'] };
const monModel = (k) => MON_MODEL[k] || (k.startsWith('char:') ? ['char', k.slice(5)] : ['pet', k]);
function glbMonster(def) {
  const [kind, id] = monModel(def.kind); const gltf = kind === 'char' ? ASSETS.chars[id] : ASSETS.pets[id]; const model = cloneGLB(gltf); fitHeight(model, def.h);
  model.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); if (def.tint) o.material.color.multiply(new THREE.Color(def.tint)); if (kind === 'char' && def.acc) { if (o.material.emissive) { o.material.emissive.set(def.acc); o.material.emissiveIntensity = 0.12; } } } });
  const g = new THREE.Group(); const body = new THREE.Group(); body.add(model); g.add(body);
  const zzz = makeLabel(160, 96); zzz.userData.set([{ t: 'Z z z', s: 44, c: '#e8f0ff' }]); zzz.position.set(0, def.h + 1.4, 0); zzz.scale.multiplyScalar(1.6); g.add(zzz);
  const run = spriteOf(RUN_TEX, 3.2, 2.9); run.position.set(0, def.h + 2.8, 0); run.visible = false; g.add(run);
  const nm = makeLabel(320, 60); nm.userData.set([{ t: def.name, s: 34, c: '#ffd6d6' }]); nm.position.set(0, def.h + 0.6, 0); nm.scale.multiplyScalar(1.4); g.add(nm);
  const m = { g, body, model, parts: { arms: [], legs: [], eyes: [], lids: [], scale: 1 }, zzz, run, nm, glb: true, kind, lastT: performance.now() };
  Object.assign(m, mkMixer(model, gltf.animations)); playClip(m, kind === 'char' ? 'sit' : 'static', 0); return m;
}
function animGLBMonster(m, state, spK) {
  const dt = stepDT(m); const ch = m.kind === 'char';
  let clip; if (state === 'sleep') clip = ch ? 'sit' : 'static'; else if (state === 'stun') clip = ch ? 'die' : 'gesture-negative'; else if (state === 'attack') clip = ch ? 'attack-melee-right' : 'eat'; else if (state === 'alert') clip = ch ? 'emote-no' : 'gesture-negative'; else if (spK > 0.05) clip = spK > 0.6 ? (ch ? 'sprint' : 'run') : 'walk'; else clip = 'idle';
  playClip(m, clip, 0.25, clip === 'die' || clip === 'attack-melee-right');
  m.mixer.timeScale = clip === 'walk' || clip === 'sprint' || clip === 'run' ? Math.max(0.5, Math.min(1.4, spK * 1.1)) : clip === 'sit' ? 0.4 : 1; m.mixer.update(dt);
  m.zzz.visible = state === 'sleep'; if (state === 'sleep') m.body.scale.set(1 + Math.sin(performance.now() / 900) * 0.02, 1 + Math.sin(performance.now() / 900) * 0.03, 1); else m.body.scale.set(1, 1, 1);
}
const NAT = {
  forest: [['tree_blocks', 7, 6], ['tree_blocks_dark', 7, 4], ['tree_blocks_fall', 7, 2], ['tree_pineRoundA', 7.5, 2], ['mushroom_redGroup', 1.6, 1.4], ['plant_bushLarge', 2.2, 2], ['stump_round', 1.2, 0.6], ['log', 1.3, 0.6], ['crop_pumpkin', 1.2, 0.5]],
  lake: [['tree_palm', 8, 3], ['tree_palmTall', 9, 2], ['tree_blocks', 6.5, 2], ['plant_bush', 2, 2], ['mushroom_tanGroup', 1.4, 1]],
  desert: [['cactus_tall', 5, 3], ['cactus_short', 3, 3], ['tree_palmBend', 7, 1.5], ['rock_largeA', 3.5, 1.5], ['rock_smallC', 1.6, 2]],
  jungle: [['tree_palmTall', 10, 3], ['tree_palmBend', 8, 2], ['tree_blocks_dark', 8, 3], ['plant_bushLarge', 2.6, 4], ['plant_bush', 2, 3], ['mushroom_redGroup', 1.4, 1]],
  snow: [['tree_pineRoundA', 8, 4, '#dff0ff'], ['tree_pineRoundC', 8, 3, '#e8f6ff'], ['rock_largeA', 3.5, 2, '#e0ecf8'], ['rock_smallC', 1.6, 2, '#f0f6ff'], ['stump_round', 1.2, 0.6, '#c0d0e0']],
  ocean: [['tree_palm', 8, 3], ['tree_palmTall', 9, 2], ['rock_largeC', 3, 2, '#a0b8c8'], ['lily_large', 0.5, 2], ['rock_smallA', 1.5, 2, '#c8d8e0']],
  prehistoric: [['tree_palmBend', 9, 3], ['plant_bushLarge', 3, 4, '#8aa050'], ['rock_tallA', 6, 2, '#9a8a6a'], ['log', 1.4, 1.5], ['mushroom_tanGroup', 1.6, 1]],
  space: [['rock_tallA', 6, 2, '#6a5cff'], ['rock_tallC', 6, 2, '#28e0ff'], ['rock_largeA', 3, 2, '#7a5cff'], ['rock_smallC', 1.6, 2, '#9fb0ff']],
  cherry: [['tree_blocks', 7, 4, '#ffb0d8'], ['tree_blocks_fall', 7, 2, '#ff9ac8'], ['flower_redA', 1, 3], ['flower_purpleA', 1, 3], ['plant_bush', 2, 2, '#ffc0e0']],
  titan: [['rock_tallA', 9, 3, '#b0a890'], ['rock_tallC', 8, 3, '#a09880'], ['rock_largeC', 4, 2, '#8a8270'], ['stump_round', 1.4, 1, '#7a7260']],
  angel: [['tree_blocks', 7, 3, '#fffbe0'], ['tree_pineRoundA', 7, 2, '#fff4c0'], ['flower_yellowA', 1, 3], ['plant_bushLarge', 2.4, 3, '#fffde8'], ['rock_largeA', 3, 1, '#fff8e0']],
  volcano: [['rock_tallA', 7, 3, '#5a3a35'], ['rock_tallC', 7, 2, '#4a2e2a'], ['rock_largeC', 4, 2, '#52342e'], ['stump_round', 1.4, 1, '#2a1f1f']],
};
export function natureProp(key, rnd = Math.random) {
  const list = NAT[key]; if (!ASSETS.ready || !list) return makeTree(key, rnd);
  const tot = list.reduce((a, b) => a + b[2], 0); let r = rnd() * tot; let pick = list[0]; for (const it of list) { r -= it[2]; if (r <= 0) { pick = it; break; } }
  const gltf = ASSETS.nature[pick[0]]; if (!gltf) return makeTree(key, rnd);
  const o = cloneGLB(gltf); fitHeight(o, pick[1] * (0.8 + rnd() * 0.5)); if (pick[3]) o.traverse((q) => { if (q.isMesh) { q.material = q.material.clone(); q.material.color.multiply(new THREE.Color(pick[3])).multiplyScalar(2.2); } });
  const gg = new THREE.Group(); gg.add(o); return gg;
}
export function natureOf(id, h) { const gltf = ASSETS.nature[id]; if (!gltf) return null; const o = cloneGLB(gltf); fitHeight(o, h); const gg = new THREE.Group(); gg.add(o); return gg; }
