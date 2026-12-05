// Builds the lounge (lounge.js has the layout): navy bean bags (the seats), white side tables with brass mushroom lamps,
// wooden stump stools, potted indoor trees and bushy plants with warm wall uplights, and a planted bed under the boards.
import { G } from './g.js';
import { SEATS, TABLES, STOOLS, TREES, PLANTS, BEDS, ROOM, ARC, arcPt, phiOf, floorY, TERRACE, ROW_R } from './lounge.js';
const T = window.THREE;

export const SEAT_TOP = 0.38;   // where a sitting ant sinks in

function rng(seed){ let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
const lin = hex => new T.Color(hex).convertSRGBToLinear();

function noiseTexture(size, base, spread, seed, fn){
  const c = document.createElement('canvas'); c.width = c.height = size;
  const x = c.getContext('2d'), img = x.createImageData(size, size), r = rng(seed);
  const [br, bg, bb] = base;
  for (let i = 0; i < size * size; i++){
    const px = i % size, py = (i / size) | 0;
    const n = fn ? fn(px, py, r) : (r() - 0.5) * spread;
    img.data[i * 4] = br + n; img.data[i * 4 + 1] = bg + n; img.data[i * 4 + 2] = bb + n; img.data[i * 4 + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  const t = G.canvasTex(c, true);
  return t;
}
function glowTexture(stops){
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  stops.forEach(([o, a]) => g.addColorStop(o, `rgba(255,255,255,${a})`));
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  return new T.CanvasTexture(c);
}
// a tall soft cone of light on a wall, brightest at the bottom
function uplightTexture(){
  const c = document.createElement('canvas'); c.width = 128; c.height = 256;
  const x = c.getContext('2d');
  for (let y = 0; y < 256; y++){
    const v = y / 255, a = Math.pow(v, 1.6) * 0.95, half = 18 + (1 - v) * 46;
    const g = x.createLinearGradient(64 - half, 0, 64 + half, 0);
    g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, `rgba(255,255,255,${a})`); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, y, 128, 1);
  }
  return new T.CanvasTexture(c);
}
const additive = (map, color, opacity) => new T.MeshBasicMaterial({ map, color, transparent: true, opacity, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false });

// ---- bean bags ------------------------------------------------------------------------------------------------
function beanBagGeometry(){
  const g = new T.SphereGeometry(1, 36, 24), p = g.attributes.position;
  for (let i = 0; i < p.count; i++){
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const ang = Math.atan2(z, x);
    // a slumped pear: flat bottom, wide body, the seat pressed in toward the front, the back left standing up
    let ny = y < 0 ? y * 0.13 : y * 0.52;
    const wob = 1 + Math.sin(ang * 5 + y * 3) * 0.025 + Math.sin(ang * 9 - y * 5) * 0.012;
    let nx = x * 0.64 * wob, nz = z * 0.62 * wob;
    if (y > 0){
      const dip = Math.exp(-(x * x) / 0.28 - ((z + 0.12) * (z + 0.12)) / 0.3) * 0.24;
      ny -= dip * Math.min(1, y * 2.4);
      ny += Math.max(0, z) * 0.2 * y;                    // backrest at +z (the ant faces -z)
      nz += Math.max(0, z) * 0.06 * y;
    }
    // squashed edges at the floor bulge out a little
    if (y < 0.15){ const k = 1 + (0.15 - Math.max(-1, y)) * 0.06; nx *= k; nz *= k; }
    p.setXYZ(i, nx, ny + 0.13, nz);
  }
  g.computeVertexNormals();
  return g;
}
export function buildBeanBags(scene, list = SEATS, hex = '#212b5c'){
  const fabric = noiseTexture(128, [235, 235, 240], 0, 7, (px, py, r) => ((px + py) % 4 < 2 ? 6 : -6) + (r() - 0.5) * 18);
  fabric.repeat.set(6, 4);
  const mat = new T.MeshStandardMaterial({ color: 0xffffff, map: fabric, roughness: 0.93, metalness: 0 });
  const bags = new T.InstancedMesh(beanBagGeometry(), mat, list.length);
  const m = new T.Matrix4(), q = new T.Quaternion(), s = new T.Vector3(1, 1, 1), up = new T.Vector3(0, 1, 0), c = new T.Color();
  const base = lin(hex), r = rng(42);
  list.forEach((st, i) => {
    q.setFromAxisAngle(up, st.ry);
    const k = 0.96 + r() * 0.08;
    s.set(k, 0.95 + r() * 0.1, k);
    bags.setMatrixAt(i, m.compose(new T.Vector3(st.x, floorY(st.x, st.z), st.z), q, s));
    bags.setColorAt(i, c.copy(base).multiplyScalar(0.88 + r() * 0.24));
  });
  bags.instanceMatrix.needsUpdate = true; bags.instanceColor.needsUpdate = true;
  bags.frustumCulled = false;
  scene.add(bags);
  // soft contact shadows under them
  const shadowTex = glowTexture([[0, 0.55], [0.6, 0.25], [1, 0]]);
  const sh = new T.InstancedMesh(new T.PlaneGeometry(1.7, 1.6).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ map: shadowTex, color: 0x000000, transparent: true, opacity: 0.5, depthWrite: false }), list.length);
  list.forEach((st, i) => sh.setMatrixAt(i, m.makeTranslation(st.x, 0.012 + floorY(st.x, st.z), st.z)));
  sh.instanceMatrix.needsUpdate = true; sh.frustumCulled = false; scene.add(sh);
  return bags;
}

// ---- side tables + mushroom lamps, stools -----------------------------------------------------------------------
function buildTables(scene){
  const n = TABLES.length, m = new T.Matrix4();
  const white = new T.MeshStandardMaterial({ color: '#f1efea', roughness: 0.45, metalness: 0.05 });
  const brass = new T.MeshStandardMaterial({ color: '#b98d4f', roughness: 0.32, metalness: 0.85 });
  const parts = [
    [new T.CylinderGeometry(0.31, 0.31, 0.035, 32), white, 0.55],
    [new T.CylinderGeometry(0.026, 0.03, 0.52, 10), white, 0.28],
    [new T.CylinderGeometry(0.17, 0.19, 0.025, 24), white, 0.0125],
    [new T.CylinderGeometry(0.06, 0.07, 0.012, 20), brass, 0.574],            // lamp foot
    [new T.CylinderGeometry(0.011, 0.011, 0.13, 8), brass, 0.64],             // lamp stem
    [new T.SphereGeometry(0.085, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.62, 1), brass, 0.7],   // the mushroom cap
  ];
  for (const [geo, mat, y] of parts){
    const im = new T.InstancedMesh(geo, mat, n);
    TABLES.forEach((t, i) => im.setMatrixAt(i, m.makeTranslation(t.x, y + floorY(t.x, t.z), t.z)));
    im.instanceMatrix.needsUpdate = true; im.frustumCulled = false; scene.add(im);
  }
  // the bulb under the cap, its glow, and a warm pool on the table top
  const bulb = new T.InstancedMesh(new T.CircleGeometry(0.07, 20).rotateX(Math.PI / 2), new T.MeshBasicMaterial({ color: '#ffe2b0', toneMapped: false }), n);
  TABLES.forEach((t, i) => bulb.setMatrixAt(i, m.makeTranslation(t.x, 0.699 + floorY(t.x, t.z), t.z)));
  bulb.instanceMatrix.needsUpdate = true; bulb.frustumCulled = false; scene.add(bulb);
  const glow = glowTexture([[0, 1], [0.25, 0.5], [0.6, 0.12], [1, 0]]);
  const pts = new T.BufferGeometry();
  pts.setAttribute('position', new T.Float32BufferAttribute(TABLES.flatMap(t => [t.x, 0.67 + floorY(t.x, t.z), t.z]), 3));
  scene.add(new T.Points(pts, new T.PointsMaterial({ map: glow, color: '#ffbf6e', size: 0.75, sizeAttenuation: true, transparent: true, opacity: 0.85, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false })));
  const pool = new T.InstancedMesh(new T.PlaneGeometry(0.62, 0.62).rotateX(-Math.PI / 2), additive(glow, '#ffb45c', 0.35), n);
  TABLES.forEach((t, i) => pool.setMatrixAt(i, m.makeTranslation(t.x, 0.569 + floorY(t.x, t.z), t.z)));
  pool.instanceMatrix.needsUpdate = true; pool.frustumCulled = false; scene.add(pool);
  const floorPool = new T.InstancedMesh(new T.PlaneGeometry(1.8, 1.8).rotateX(-Math.PI / 2), additive(glow, '#ff9d3c', 0.12), n);
  TABLES.forEach((t, i) => floorPool.setMatrixAt(i, m.makeTranslation(t.x, 0.015 + floorY(t.x, t.z), t.z)));
  floorPool.instanceMatrix.needsUpdate = true; floorPool.frustumCulled = false; scene.add(floorPool);
}
function woodTop(){
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const x = c.getContext('2d'), r = rng(9);
  x.fillStyle = '#d9b98c'; x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 22; i++){
    const rad = 8 + i * 5.6 + (r() - 0.5) * 2;
    x.strokeStyle = `rgba(${120 + r() * 30},${80 + r() * 20},${45},${0.18 + r() * 0.22})`; x.lineWidth = 1 + r() * 1.6;
    x.beginPath(); x.ellipse(128 + (r() - 0.5) * 4, 128 + (r() - 0.5) * 4, rad, rad * (0.96 + r() * 0.06), r(), 0, Math.PI * 2); x.stroke();
  }
  return G.canvasTex(c);
}
function woodSide(){
  return noiseTexture(128, [196, 160, 112], 0, 13, (px, py, r) => Math.sin(px * 0.35 + Math.sin(py * 0.05) * 3) * 10 + (r() - 0.5) * 14);
}
function buildStools(scene){
  const side = new T.MeshStandardMaterial({ map: woodSide(), roughness: 0.8 });
  const top = new T.MeshStandardMaterial({ map: woodTop(), roughness: 0.7 });
  for (const s of STOOLS){
    const geo = new T.CylinderGeometry(0.2, 0.235, s.h, 28, 1);
    // pinch the middle a little: a turned stump
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++){ const y = p.getY(i) / s.h + 0.5, k = 1 - Math.sin(y * Math.PI) * 0.12; if (Math.abs(p.getX(i)) + Math.abs(p.getZ(i)) > 1e-4){ p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } }
    geo.computeVertexNormals();
    const mesh = new T.Mesh(geo, [side, top, side]);
    mesh.position.set(s.x, s.h / 2 + floorY(s.x, s.z), s.z); scene.add(mesh);
  }
}

// ---- leaves (one instanced mesh for every tree, plant and shrub) -------------------------------------------------
function leafGeometry(w, l, seg = 5){
  const sh = new T.Shape();
  sh.moveTo(0, 0); sh.quadraticCurveTo(w, l * 0.42, 0, l); sh.quadraticCurveTo(-w, l * 0.42, 0, 0);
  const g = new T.ShapeGeometry(sh, seg);
  // a slight fold down the midrib
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, Math.abs(p.getX(i)) * 0.35);
  g.computeVertexNormals();
  return g;
}
class LeafSet {
  constructor(){ this.list = []; }
  add(pos, dir, size, color, twist){ this.list.push({ pos, dir, size, color, twist }); }
  build(scene, geo){
    const im = new T.InstancedMesh(geo, new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.62, metalness: 0, side: T.DoubleSide }), this.list.length);
    const m = new T.Matrix4(), q = new T.Quaternion(), q2 = new T.Quaternion(), up = new T.Vector3(0, 1, 0), s = new T.Vector3();
    this.list.forEach((L, i) => {
      q.setFromUnitVectors(up, L.dir);
      q2.setFromAxisAngle(up, L.twist); q.multiply(q2);
      im.setMatrixAt(i, m.compose(L.pos, q, s.set(L.size, L.size, L.size)));
      im.setColorAt(i, L.color);
    });
    im.instanceMatrix.needsUpdate = true; im.instanceColor.needsUpdate = true; im.frustumCulled = false;
    scene.add(im);
    return im;
  }
}
const TREE_GREENS = ['#2f5a27', '#3b6a2c', '#4b7a33', '#2a4f23', '#567f3a'].map(lin);
function leafColor(r, list){ return list[(r() * list.length) | 0].clone().multiplyScalar(0.8 + r() * 0.35); }
function randDir(r, upBias){
  const v = new T.Vector3(r() * 2 - 1, r() * 2 - 1 + upBias, r() * 2 - 1);
  return v.lengthSq() < 1e-4 ? v.set(0, 1, 0) : v.normalize();
}

// ---- pots -------------------------------------------------------------------------------------------------------
function potGeometry(rTop, rBot, h){
  const pts = [new T.Vector2(0, 0), new T.Vector2(rBot, 0), new T.Vector2(rBot * 1.02, 0.03), new T.Vector2(rTop, h - 0.05),
    new T.Vector2(rTop + 0.025, h - 0.03), new T.Vector2(rTop + 0.02, h), new T.Vector2(rTop - 0.03, h), new T.Vector2(rTop - 0.035, h - 0.06)];
  return new T.LatheGeometry(pts, 40);
}
let potMat, soilMat, barkMat, uplightTex;
function pot(scene, x, z, rTop, rBot, h){
  const p = new T.Mesh(potGeometry(rTop, rBot, h), potMat); p.position.set(x, 0, z); scene.add(p);
  const soil = new T.Mesh(new T.CircleGeometry(rTop - 0.03, 28).rotateX(-Math.PI / 2), soilMat); soil.position.set(x, h - 0.06, z); scene.add(soil);
  const sh = new T.Mesh(new T.PlaneGeometry(rBot * 3.2, rBot * 3.2).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ map: glowTexture([[0, 0.5], [0.55, 0.22], [1, 0]]), color: 0x000000, transparent: true, opacity: 0.55, depthWrite: false }));
  sh.position.set(x, 0.011, z); scene.add(sh);
}
// a warm uplight washing the wall behind a tree (side walls and the back wall)
function wallWash(scene, x, z, h){
  let px = x, pz = z, ry = 0;
  if (z < ARC.cz){ const a = phiOf(x, z), p = arcPt(a, ARC.r - 0.03); px = p.x; pz = p.z; ry = -a; }   // on the curve
  else if (x < ROOM.x0 + 1){ px = ROOM.x0 + 0.03; ry = Math.PI / 2; }
  else if (x > ROOM.x1 - 1){ px = ROOM.x1 - 0.03; ry = -Math.PI / 2; }
  else { pz = ROOM.z1 - 0.03; ry = Math.PI; }
  const wash = new T.Mesh(new T.PlaneGeometry(2.6, h), additive(uplightTex, '#ffc27a', 0.42));
  wash.position.set(px, h / 2, pz); wash.rotation.y = ry; scene.add(wash);
  // the fixture: a small glowing disc on the floor by the pot
  const spot = new T.Mesh(new T.CircleGeometry(0.07, 16).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: '#ffe0b0', toneMapped: false }));
  spot.position.set((x + px) / 2, 0.014, (z + pz) / 2); scene.add(spot);
}

// ---- a ficus-like indoor tree -------------------------------------------------------------------------------------
function tree(scene, leaves, t){
  const r = rng(t.seed), s = t.s, potH = 0.72 * s;
  pot(scene, t.x, t.z, 0.46 * s, 0.38 * s, potH);
  const base = new T.Vector3(t.x, potH - 0.05, t.z);
  const lean = new T.Vector3((r() - 0.5) * 0.35, 0, (r() - 0.5) * 0.35);
  const trunkH = 2.0 * s;
  const tp = [0, 0.33, 0.66, 1].map(f => new T.Vector3(
    base.x + lean.x * f + Math.sin(f * 4 + t.seed) * 0.07 * s, base.y + trunkH * f, base.z + lean.z * f + Math.cos(f * 3 + t.seed) * 0.07 * s));
  const trunk = new T.CatmullRomCurve3(tp);
  scene.add(new T.Mesh(new T.TubeGeometry(trunk, 16, 0.055 * s, 7, false), barkMat));
  const clusters = [{ c: tp[3].clone().add(new T.Vector3(0, 0.25 * s, 0)), rad: 0.62 * s }];
  const nb = 6 + ((r() * 2) | 0);
  for (let i = 0; i < nb; i++){
    const f = 0.42 + (i / nb) * 0.5 + (r() - 0.5) * 0.08;
    const start = trunk.getPoint(Math.min(0.98, f));
    const a = i * 2.4 + r() * 0.8, len = (0.55 + r() * 0.45) * s * (1.15 - f * 0.4);
    const out = new T.Vector3(Math.cos(a), 0.55 + r() * 0.5, Math.sin(a)).normalize();
    const mid = start.clone().addScaledVector(out, len * 0.55).add(new T.Vector3(0, 0.08 * s, 0));
    const end = start.clone().addScaledVector(out, len);
    scene.add(new T.Mesh(new T.TubeGeometry(new T.QuadraticBezierCurve3(start, mid, end), 6, 0.022 * s, 5, false), barkMat));
    clusters.push({ c: end.clone().add(new T.Vector3(0, 0.12 * s, 0)), rad: (0.38 + r() * 0.16) * s });
  }
  for (const cl of clusters){
    const n = Math.round(150 * (cl.rad / (0.5 * s)));
    for (let k = 0; k < n; k++){
      const d = randDir(r, 0.25), dist = Math.cbrt(r()) * cl.rad;
      const p = cl.c.clone().addScaledVector(d, dist);
      p.y -= Math.max(0, -d.y) * cl.rad * 0.35;                       // a slightly flattened, drooping crown
      const dir = d.clone().add(new T.Vector3(0, -0.35, 0)).normalize();   // leaves hang outward and down a touch
      leaves.add(p, dir, s * (0.85 + r() * 0.4), leafColor(r, TREE_GREENS), r() * Math.PI * 2);
    }
  }
  wallWash(scene, t.x, t.z, 4.6 * s);
}
// a bushy plant: long leaves fanning up and out from the pot
function plant(scene, leaves, t){
  const r = rng(t.seed), s = t.s, potH = 0.55 * s;
  pot(scene, t.x, t.z, 0.34 * s, 0.28 * s, potH);
  const c = new T.Vector3(t.x, potH - 0.04, t.z);
  const n = 70;
  for (let k = 0; k < n; k++){
    const a = r() * Math.PI * 2, tilt = 0.15 + r() * 0.95, len = (0.25 + r() * 0.55) * s;
    const dir = new T.Vector3(Math.cos(a) * Math.sin(tilt), Math.cos(tilt), Math.sin(a) * Math.sin(tilt));
    const p = c.clone().addScaledVector(dir, len);
    leaves.add(p, dir.clone().add(new T.Vector3(0, -0.2, 0)).normalize(), s * (1.1 + r() * 0.5), leafColor(r, TREE_GREENS), r() * Math.PI);
  }
}
// the bed along the front wall: a low dark planter, dense shrubs, small uplights
function bed(scene, leaves, BED){
  const { r0, r1, a0, a1, h } = BED, rm = (r0 + r1) / 2;
  const boxMat = new T.MeshStandardMaterial({ color: '#25272b', roughness: 0.7, metalness: 0.2 });
  G.arcMesh(r0, a0, a1, 0, h, boxMat);                                      // its front, facing the room
  const top = new T.RingGeometry(r0, r1, Math.ceil((a1 - a0) * 60), 1, Math.PI / 2 - a1, a1 - a0).rotateX(-Math.PI / 2);
  top.translate(ARC.cx, h + 0.002, ARC.cz);
  scene.add(new T.Mesh(top, soilMat));
  for (const a of [a0, a1]){                                                 // the two ends
    const p = arcPt(a, rm), cap = new T.Mesh(new T.PlaneGeometry(r1 - r0, h), new T.MeshStandardMaterial({ color: '#25272b', roughness: 0.7, metalness: 0.2, side: T.DoubleSide }));
    cap.position.set(p.x, h / 2, p.z); cap.rotation.y = Math.PI / 2 - a; scene.add(cap);
  }
  const r = rng(77 + Math.round((a0 + 4) * 100)), greens = ['#2c5524', '#3d6b2b', '#4f8236', '#36602a', '#5e8c3c'].map(lin);
  for (let a = a0 + 0.25 / rm; a < a1 - 0.2 / rm; a += 0.3 / rm){
    const q = arcPt(a + (r() - 0.5) * 0.2 / rm, rm + (r() - 0.5) * 0.25);
    const c = new T.Vector3(q.x, h + 0.22 + r() * 0.2, q.z), rad = 0.32 + r() * 0.18;
    for (let k = 0; k < 60; k++){
      const dd = randDir(r, 0.5), p = c.clone().addScaledVector(dd, Math.cbrt(r()) * rad);
      leaves.add(p, dd, 0.9 + r() * 0.5, leafColor(r, greens), r() * Math.PI * 2);
    }
  }
  // little warm uplights along the front of the bed, washing the bottom of the wall under the screens
  const glow = glowTexture([[0, 1], [0.3, 0.45], [1, 0]]);
  for (let a = a0 + 1.2 / r0; a < a1; a += 2.6 / r0){
    const p = arcPt(a, r0 - 0.01), w = arcPt(a, ARC.r - 0.04);
    const sp = new T.Mesh(new T.PlaneGeometry(0.5, 0.5), additive(glow, '#ffcf8a', 0.9));
    sp.position.set(p.x, h + 0.05, p.z); sp.rotation.y = -a; scene.add(sp);
    const wash = new T.Mesh(new T.PlaneGeometry(1.6, 2.4), additive(uplightTex, '#ffbf73', 0.3));
    wash.position.set(w.x, h + 1.1, w.z); wash.rotation.y = -a; scene.add(wash);
  }
}

// ---- the terraces: a deep charcoal-navy carpet on each, dark brushed-metal risers and a thin warm step light under
// every nosing (with a soft spill on the step below); the ends are closed the same way
function terraces(scene){
  const E = TERRACE.edges, A = TERRACE.phi, H = TERRACE.step, n = ROW_R.length;
  const carpetTex = noiseTexture(256, [30, 35, 52], 0, 31, (px, py, r) => ((px >> 3) + (py >> 3)) % 2 ? 3 : -3 + (r() - 0.5) * 16);
  carpetTex.repeat.set(1, 1);
  const carpet = new T.MeshStandardMaterial({ map: carpetTex, roughness: 1, metalness: 0 });
  const metal = new T.MeshStandardMaterial({ color: '#1b2233', roughness: 0.35, metalness: 0.65, side: T.DoubleSide });
  const lamp = new T.MeshBasicMaterial({ color: '#ffd9a8', toneMapped: false, side: T.DoubleSide });
  const spill = additive(glowTexture([[0, 0.9], [1, 0]]), '#ffc98a', 0.22);
  spill.side = T.DoubleSide;
  const ring = (r0, r1, y, mat, worldUv) => {
    const g = new T.RingGeometry(r0, r1, 140, 2, Math.PI / 2 - A, 2 * A).rotateX(-Math.PI / 2);
    if (worldUv){ const p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 1.6, p.getZ(i) / 1.6); }
    g.translate(ARC.cx, y, ARC.cz); const m = new T.Mesh(g, mat); scene.add(m); return m;
  };
  const wall = (r, y0, y1, mat) => {
    const g = new T.CylinderGeometry(r, r, y1 - y0, 140, 1, true, Math.PI - A, 2 * A);
    g.translate(ARC.cx, (y0 + y1) / 2, ARC.cz); scene.add(new T.Mesh(g, mat));
  };
  const tops = [];
  for (let k = 0; k < n; k++){
    const y = (k + 1) * H, rOut = E[k], rIn = E[k + 1];
    tops.push(ring(rIn, rOut, y, carpet, true));
    wall(rOut, y - H, y, metal);                                     // the riser in front
    wall(rOut + 0.004, y - 0.022, y - 0.01, lamp);                   // its step light, just under the nosing
    ring(rOut, rOut + 0.32, y - H + 0.004, spill);                   // and the light on the step below
    for (const a of [-A, A]){                                        // the two ends
      const p0 = arcPt(a, rIn), p1 = arcPt(a, rOut), len = rOut - rIn, mid = arcPt(a, (rIn + rOut) / 2);
      const cap = new T.Mesh(new T.PlaneGeometry(len, y), metal);
      cap.position.set(mid.x, y / 2, mid.z); cap.rotation.y = Math.PI / 2 - a; scene.add(cap);
      const strip = new T.Mesh(new T.PlaneGeometry(len, 0.012), lamp);
      strip.position.set(mid.x + Math.cos(a) * 0.004 * Math.sign(a), y - 0.016, mid.z + Math.sin(a) * 0.004 * Math.sign(a)); strip.rotation.y = Math.PI / 2 - a; scene.add(strip);
      void p0; void p1;
    }
  }
  // the back of the top terrace, down to the floor
  wall(E[n], 0, n * H, metal);
  wall(E[n] - 0.004, n * H - 0.022, n * H - 0.01, lamp);
  // you can tap them to walk there
  G.extraFloors = (G.extraFloors || []).concat(tops);
}

export function buildLounge(scene){
  potMat = new T.MeshStandardMaterial({ color: '#d7cfc0', map: noiseTexture(128, [235, 235, 235], 26, 3), roughness: 0.88 });
  soilMat = new T.MeshStandardMaterial({ color: '#2a2018', roughness: 1 });
  barkMat = new T.MeshStandardMaterial({ color: '#6a5a48', roughness: 0.9 });
  uplightTex = uplightTexture();

  terraces(scene);
  const bags = buildBeanBags(scene);
  buildTables(scene);
  buildStools(scene);
  const treeLeaves = new LeafSet(), plantLeaves = new LeafSet(), shrubLeaves = new LeafSet();
  TREES.forEach(t => tree(scene, treeLeaves, t));
  PLANTS.forEach(t => plant(scene, plantLeaves, t));
  BEDS.forEach(b => bed(scene, shrubLeaves, b));
  treeLeaves.build(scene, leafGeometry(0.06, 0.17));
  plantLeaves.build(scene, leafGeometry(0.045, 0.36, 6));
  shrubLeaves.build(scene, leafGeometry(0.055, 0.15));
  return { bags, seats: SEATS.map((s, i) => ({ x: s.x, z: s.z, face: s.face, bench: i })) };
}
