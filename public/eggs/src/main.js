import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RARITY, SIZE, MUT, ZONES, TREAD, CAGE, TRAILS, SPEED_PACKS, TROLL, DAILY, DAY_LEN, NIGHT_LEN, GATE_OPEN, NIGHT_HATCH_MULT, BOT_DEFS, BOT_CFG, SKINS, PICKS, BREAK_HITS, DRAGONS, DRAGON_CFG, OFFLINE, BONUS_SPEED, BREAK_TREAD, BREAK_CAGE, BREAK_TRAILS, K, LAYOUT, BOT_TYPES, BOT_NAMES, BOT_RELOCATE, SHOP_ITEMS, COMBAT, DAILY_MUT, BREAK_CFG, BREAK_Z, BOT_CFG2, DAILY_MUT2, BREAK_LAYOUT } from './config.js';
import { ICONS } from './icons.js';
import { createModes } from './modes.js';
import { createAudio } from './audio.js';
import { loadAssets, ASSETS } from './assets.js';
import { createTffa } from './tffa.js';
import { createExtras } from './extras.js';
import { createAccount } from './account.js';
import { rand, seeded, checkerStud, M, MS, box, group, pivot, makeLabel, glow, spriteOf, WARN_TEX, makeAvatar, animateAvatar, makeMonster, animateMonster, makeEgg, makeNest, makePet, makeFence, makeTree, makeTreadmill, makeBoard, makeCloud, makeDragonStatue, makeStall, addAccessory, monsterAura, animatePet, sparkle, natureProp, natureOf, tickLiveAnims } from './art.js';

// ============================================================ helpers
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const d2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const $ = (id) => document.getElementById(id);
function wpick(ws) { const s = ws.reduce((a, b) => a + b, 0); let r = Math.random() * s; for (let i = 0; i < ws.length; i++) { r -= ws[i]; if (r <= 0) return i; } return ws.length - 1; }
function fmt(n) {
  if (!isFinite(n)) return '0'; if (n < 1000) return n < 10 && n % 1 ? n.toFixed(1) : String(Math.floor(n));
  const u = ['K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx']; let i = -1; let v = n; while (v >= 1000 && i < u.length - 1) { v /= 1000; i++; }
  return (v < 100 ? (Math.floor(v * 100) / 100).toString() : Math.floor(v).toString()) + u[i];
}
const fmtT = (s) => { s = Math.max(0, Math.ceil(s)); const m = Math.floor(s / 60); return m ? `${m}m ${s % 60}s` : `${s}s`; };
const moveSpeed = (stat) => { const L = Math.log10(Math.max(0, stat) + 1); return 12 + 2.2 * L + 2.1 * L * L; };
let T_NOW = 0;
const today = () => new Date().toISOString().slice(0, 10);

// ============================================================ state
const KEY = 'eggheist_v3';
const S = {
  money: 0, speed: 10, tread: 0, cage: 0, bonusN: 0, walkAcc: 0, sBoost: { v: 0, until: 0 }, trailOwned: [0], trail: 0,
  items: { trap: 0, bomb: 0, glove2: 0, carpet: 0 }, x2At: 0, slots: [null, null, null, null], bag: { eggs: [], pets: [] },
  index: {}, daily: { n: 0, last: '' }, boostUntil: 0, freeTread: 0, freeCage: 0, offerAt: 0,
  dragon: { pts: 0, lvl: 0 }, skinOwned: ['none'], skin: 'none', pickLvl: 0, mode: 'steal', music: true, tut: 0, sound: true, gfx: 1, last: Date.now(), seenIdx: 0, steals: 0,
};
let noSave = false; let MODES = null; let EX = null; let ORIG = null;
const NIGHT_HATCH = NIGHT_HATCH_MULT, GATE_OPEN_LEN = GATE_OPEN, HOLD_STEAL = 0.32, WILD_LIFE = 30;
const MAIN_T = { tread: TREAD.slice(), cage: CAGE.slice(), trails: TRAILS.slice() };
const PROF_KEYS = ['money', 'speed', 'tread', 'cage', 'trail', 'trailOwned', 'slots', 'bag', 'freeTread', 'freeCage', 'walkAcc', 'index', 'seenIdx', 'steals', 'hatchedAny', 'boostUntil', 'x2At'];
function applyModeTables(brk) { TREAD.splice(0, TREAD.length, ...(brk ? BREAK_TREAD : MAIN_T.tread)); CAGE.splice(0, CAGE.length, ...(brk ? BREAK_CAGE : MAIN_T.cage)); TRAILS.splice(0, TRAILS.length, ...(brk ? BREAK_TRAILS : MAIN_T.trails)); }
// ---------- map switch: Game_StealAnEgg vs Game_BreakEgg (different scenes in the original)
let breakBuilt = false;
function buildBreakMap() {
  breakBuilt = true; const B = BREAK_LAYOUT, Ux = (x) => U(-x); const g = BREAK_G;
  const plaza = { x: U(B.safeX), z0: U(B.safeZ0), z1: U(B.frontZ) };
  const pt = checkerStud(ZONES[0].grass[0], ZONES[0].grass[1], 2, 2); pt.repeat.set(plaza.x / 4, (plaza.z1 - plaza.z0) / 8); const pg = new THREE.Mesh(new THREE.PlaneGeometry(plaza.x * 2, plaza.z1 - plaza.z0), new THREE.MeshLambertMaterial({ map: pt })); pg.rotation.x = -Math.PI / 2; pg.position.set(0, 0, (plaza.z0 + plaza.z1) / 2); pg.receiveShadow = true; g.add(pg);
  const wt = checkerStud(ZONES[0].wall[0], ZONES[0].wall[1], 2, 2); wt.repeat.set(20, 2); const wm = new THREE.MeshLambertMaterial({ map: wt });
  const wall = (w, d, x, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, 16, d), wm); m.position.set(x, 8, z); g.add(m); };
  wall(plaza.x * 2 + 4, 2, 0, plaza.z0 - 1); for (const sx of [-1, 1]) { wall(2, plaza.z1 - plaza.z0, sx * (plaza.x + 1), (plaza.z0 + plaza.z1) / 2); const len = plaza.x - U(B.frontOpen); wall(len, 2, sx * (U(B.frontOpen) + len / 2), plaza.z1 + 1); }
  const edges = B.zoneEdges.map(U); const CX = U(B.corridorX);
  { const gap = new THREE.Mesh(new THREE.PlaneGeometry(U(B.frontOpen) * 2, edges[0] - plaza.z1 + 1), new THREE.MeshLambertMaterial({ color: ZONES[0].grass[0] })); gap.rotation.x = -Math.PI / 2; gap.position.set(0, 0.005, (edges[0] + plaza.z1) / 2); g.add(gap); for (const sx of [-1, 1]) wall(2, edges[0] - plaza.z1 + 2, sx * (U(B.frontOpen) + 1), (edges[0] + plaza.z1) / 2); }
  const stat = new THREE.Group();
  ZONES.forEach((q, i) => { const z0 = edges[i], z1 = edges[i + 1]; const t = checkerStud(q.grass[0], q.grass[1], 2, 2); t.repeat.set(CX / 4, (z1 - z0) / 8); const gm = new THREE.Mesh(new THREE.PlaneGeometry(CX * 2 + 4, z1 - z0), new THREE.MeshLambertMaterial({ map: t })); gm.rotation.x = -Math.PI / 2; gm.position.set(0, 0, (z0 + z1) / 2); gm.receiveShadow = true; g.add(gm);
    const zt = checkerStud(q.wall[0], q.wall[1], 2, 2); zt.repeat.set((z1 - z0) / 8, 2); const zm = new THREE.MeshLambertMaterial({ map: zt }); for (const sx of [-1, 1]) { const w = new THREE.Mesh(new THREE.BoxGeometry(2, 16, z1 - z0), zm); w.position.set(sx * (CX + 1), 8, (z0 + z1) / 2); g.add(w); }
    const rnd = seeded(500 + i); const pts = B.eggPoints[i].map(([x, z]) => [U(-x), U(z)]); const n = Math.round((z1 - z0) * 0.45);
    for (let k = 0; k < n; k++) { const x = (rnd() * 2 - 1) * (CX - 3), z = z0 + 3 + rnd() * (z1 - z0 - 6); if (pts.some(([px, pz]) => Math.hypot(px - x, pz - z) < 3.5)) continue; const p = natureProp(q.key, rnd); p.position.set(x, 0, z); p.rotation.y = rnd() * 6.28; stat.add(p); }
    const lab = makeLabel(512, 150); lab.userData.set([{ t: q.name, s: 64, c: '#ffffff' }]); lab.position.set(0, 9, z0 + 1); lab.scale.set(10, 3, 1); g.add(lab); });
  { const f = new THREE.Mesh(new THREE.BoxGeometry(CX * 2 + 4, 16, 2), wm); f.position.set(0, 8, edges[edges.length - 1] + 1); g.add(f); }
  const rnd = seeded(77); for (let i = 0; i < 60; i++) { const x = (rnd() * 2 - 1) * (plaza.x - 4), z = plaza.z0 + 4 + rnd() * (plaza.z1 - plaza.z0 - 8); if (Math.abs(x) < U(140) && z > U(-60)) continue; if ([0, 120, 200].some((bx) => Math.abs(Math.abs(x) - U(bx)) < U(40))) continue; const p = natureProp('forest', rnd); p.position.set(x, 0, z); stat.add(p); }
  g.add(bake(stat));
}
function applyMap(brk) { // swap scene geometry + layout data
  setTimeout(() => applyOrigScene());
  if (brk && !breakBuilt) buildBreakMap();
  const D = brk ? BREAK_LAYOUT : LAYOUT; const edges = D.zoneEdges.map(U);
  MAIN_G.visible = !brk; BREAK_G.visible = brk; MG.g.visible = !brk; MG.lab.visible = false;
  MAPX = U(D.corridorX); SAFEX = U(D.safeX); MAPZ0 = U(D.safeZ0); MAPZ1 = edges[edges.length - 1]; W0 = brk ? U(D.frontZ) : edges[0]; FRONT_OPEN = brk ? U(D.frontOpen) : MAPX;
  ZONES.forEach((q, i) => { q.gz0 = brk && i === 0 ? W0 : edges[i]; q.gz1 = edges[i + 1];
    if (brk) { const pts = D.eggPoints[i]; q.x = U(-pts.reduce((a, p) => a + p[0], 0) / pts.length); q.z = U(pts.reduce((a, p) => a + p[1], 0) / pts.length); q.r = U(35); q.mx = U(-D.monster[i][0]); q.mz = U(D.monster[i][1]); q.pickR = U(D.monster[i][2]); }
    else { q.x = U(LAYOUT.nest[i][0]); q.z = U(LAYOUT.nest[i][1]); q.r = U(LAYOUT.nestR); q.mx = U(LAYOUT.monster[i][0]); q.mz = U(LAYOUT.monster[i][1]); q.pickR = U(LAYOUT.pickup[i]); } });
  zoneRT.forEach((rt) => { const m = rt.monster; m.home.set(m.q.mx, 0, m.q.mz); m.pos.copy(m.home); m.state = 'sleep'; m.target = null; m.patrolOn = brk; m.pt = null; m.patrolT = rand(D === BREAK_LAYOUT ? 1.2 : 1, 3.2); if (m.egg) { m.egg = null; } m.sync(); });
  BASE_Z = U(D.baseZ); PEN_FRONT = BASE_Z + U(LAYOUT.penFront); PEN_D = PEN_FRONT - penBack(0);
  for (let i = 0; i < 25; i++) { const r2 = Math.floor(i / 5), c2 = i % 5; BOT_SLOT[i] = [U(-24) + c2 * U(12), PEN_FRONT - U(9) - r2 * U(9)]; if (!(S.slots[i] && S.slots[i].pos)) SLOT_POS[i] = BOT_SLOT[i].slice(); }
  rebuildMyPen(); BOT_PENS.forEach((p, i) => { world.remove(p.g); world.remove(p.lab); const b = BOT_DEFS[i]; const np = buildPen(b.x, b.name + '의 기지', false, 3 + (i % 4)); world.add(np.g); BOT_PENS[i] = np; b.penLabel = np.lab; if (b.tm) b.tm.position.set(b.x + U(LAYOUT.tread[0]), 0.3, BASE_Z + U(LAYOUT.tread[1])); });
  TREAD_POS.set(U(LAYOUT.tread[0]), 0, BASE_Z + U(LAYOUT.tread[1])); rebuildTread();
  tBoard.g.position.set(U(LAYOUT.treadBoard[0]), 6.2, BASE_Z + U(LAYOUT.treadBoard[1])); tBoard.title.position.set(U(LAYOUT.treadBoard[0]), 8.7, BASE_Z + U(LAYOUT.treadBoard[1]));
  cBoard.g.position.set(U(LAYOUT.cageBoard[0]), 6.2, BASE_Z + U(LAYOUT.cageBoard[1])); cBoard.title.position.set(U(LAYOUT.cageBoard[0]), 8.7, BASE_Z + U(LAYOUT.cageBoard[1])); x2Sign.position.set(TREAD_POS.x, 10, TREAD_POS.z + 3);
  const ts = brk ? D.trailShop : LAYOUT.trailShop; STALL_POS.set(U(brk ? -ts[0] : ts[0]), 0, U(ts[1])); STALL_OBJ.position.copy(STALL_POS); PICK_OBJ.visible = brk;
  buildStands(brk ? D.stands.map(([x, z, id]) => [-x, z, id]) : LAYOUT.stands);
  player.home.set(U(LAYOUT.home[0]), 0, BASE_Z + U(LAYOUT.home[1])); bots.forEach((b) => { b.home.set(b.def.x + U(LAYOUT.home[0]), 0, BASE_Z + U(LAYOUT.home[1])); b.pos.copy(b.home); if (b.carry) { scene.remove(b.carry.mesh); eggs.delete(b.carry); b.carry = null; } b.state = 'idle'; b.wait = 1; });
  player.pos.set(0, 0, brk ? U(D.spawn[1]) : 0); player.y = 0;
  eggs.forEach((e) => { if (e.state === 'loose' || e.state === 'monster') e.dispose(); });
  applyNestMode();
}
function swapProfile(toBreak) {
  S.prof = S.prof || {}; const cur = {}; PROF_KEYS.forEach((k) => (cur[k] = S[k])); S.prof[toBreak ? 'main' : 'break'] = JSON.parse(JSON.stringify(cur));
  const nx = S.prof[toBreak ? 'break' : 'main'] || { money: 0, speed: 10, tread: 0, cage: 0, trail: 0, trailOwned: [0], slots: [null, null, null, null, null, null], bag: { eggs: [], pets: [] }, freeTread: 0, freeCage: 0, walkAcc: 0, index: {}, seenIdx: 0, steals: 0, hatchedAny: false, boostUntil: 0, x2At: 0 };
  PROF_KEYS.forEach((k) => { if (nx[k] !== undefined) S[k] = nx[k]; });
  applyModeTables(toBreak); while (S.slots.length < CAGE[S.cage].slots) S.slots.push(null); S.tread = Math.min(S.tread, TREAD.length - 1); S.trail = Math.min(S.trail, TRAILS.length - 1);
}
function load() {
  if (location.hash === '#reset') { localStorage.removeItem(KEY); history.replaceState(null, '', location.pathname); }
  try { const j = JSON.parse(localStorage.getItem(KEY)); if (j) Object.assign(S, j); } catch (e) {}
  applyModeTables(S.mode === 'break'); while (S.slots.length < CAGE[S.cage].slots) S.slots.push(null);
}
function save() { if (noSave) return; S.last = Date.now(); localStorage.setItem(KEY, JSON.stringify(S)); }
load();
// ---------- asset loading (CC0 models & sounds)
{
  const ov = document.createElement('div'); ov.id = 'loading';
  ov.innerHTML = '<div style="font:900 44px Lilita One,Jua,sans-serif;color:#fff;text-shadow:0 4px 0 #15102b">알도둑 대작전</div><div style="width:min(420px,80vw);height:26px;border:4px solid #15102b;border-radius:14px;background:#2a2650;margin-top:18px;overflow:hidden"><i id="ldBar" style="display:block;height:100%;width:0;background:linear-gradient(#7dff7d,#2fb04f)"></i></div><div id="ldTxt" style="margin-top:10px;font:20px Jua,sans-serif;color:#fff">불러오는 중... 0%</div>';
  Object.assign(ov.style, { position: 'fixed', inset: 0, zIndex: 50, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', background: 'linear-gradient(#3fb6ff,#8fdcff)' });
  document.body.appendChild(ov);
  try { await loadAssets((p) => { ov.querySelector('#ldBar').style.width = Math.round(p * 100) + '%'; ov.querySelector('#ldTxt').textContent = '불러오는 중... ' + Math.round(p * 100) + '%'; }); } catch (e) { console.warn('asset load failed', e); }
  ov.remove();
}

// ============================================================ economy
const EGG = (e) => (typeof e.dragon === 'number' ? DRAGONS[e.dragon] : ZONES[e.z].eggs[e.p ?? 0]);
const income = (e) => e.ji ? Math.ceil(e.ji * [0.8, 1, 1.4, 2, 3, 4][e.s] * MUT[e.m].mult) /* orig jump mode IncomeFormula hooks: JumpConfigSO.petIncomes x sizeIncome x mutation */ : (typeof e.dragon === 'number' ? DRAGONS[e.dragon].b * DRAGON_CFG.income : e.brk ? BREAK_Z[e.z].eggs[e.p ?? 0][0] : EGG(e).b) * SIZE[e.s].mult * MUT[e.m].mult;
const hatchTime = (e) => (typeof e.dragon === 'number' ? DRAGON_CFG.hatchBase * DRAGON_CFG.hatchMult[e.r] : EGG(e).h * RARITY[e.r].hatch * ZONES[e.z].hatch) * SIZE[e.s].hatch * MUT[e.m].hatch; // original CageBase.GetHatchDurationMs
const idxKey = (e) => (typeof e.dragon === 'number' ? 'd-' + e.dragon : e.z + '-' + (e.p ?? 0));
const petName = (e) => EGG(e).n;
const eggName = (e) => [MUT[e.m].n, SIZE[e.s].n, petName(e), '알'].filter(Boolean).join(' ');
const fullPetName = (e) => [MUT[e.m].n, SIZE[e.s].n, petName(e)].filter(Boolean).join(' ');
const skinBonus = () => (((SHOP_ITEMS.find((x) => x.id === S.skin) || {}).pct || 0) / 100);
const gearPct = () => (S.gear ? (SHOP_ITEMS.find((x) => x.id === S.gear) || {}).pct || 0 : 0);
const speedMult = () => 1 + (skinBonus() * 100 + gearPct()) / 100 + (Date.now() < S.sBoost.until ? S.sBoost.v / 100 : 0); // original SpeedBonus.PlayerMultiplier (trails are NOT applied to movement)
const trailBonus = () => speedMult() - 1;
const speedBoostMul = () => (Date.now() < S.sBoost.until ? 1 + S.sBoost.v / 100 : 1);
const effStat = () => S.speed * (1 + trailBonus());
const boostOn = () => Date.now() < S.boostUntil;
const carryW = (t) => (t.carry && !t.carry.arena ? SIZE[t.carry.d.s].weight : 1); // original: move speed and chase stat are divided by the carried SizeSO.weight
const totalIncome = () => S.slots.reduce((a, c) => a + (c && c.pet ? income(c.pet) : 0), 0);

// ============================================================ audio
const AUD = createAudio(S);
const sfx = new Proxy({}, { get: (_, k) => (o) => AUD.play(k, o) });
const vib = (ms) => { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) {} };

// ============================================================ renderer / scene
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, S.gfx ? 1.5 : 1));
renderer.shadowMap.enabled = !!S.gfx; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
$('app').appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.fog = new THREE.Fog('#bfe9ff', 90, 260);
const camera = new THREE.PerspectiveCamera(60, 1, 0.5, 900);
const hemi = new THREE.HemisphereLight('#ffffff', '#7a9a5a', 1.35); scene.add(hemi);
const sun = new THREE.DirectionalLight('#fff6e0', 1.9); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 1, far: 160 }); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.04;
scene.add(sun, sun.target);
let composer = null, bloom = null;
if (S.gfx) { composer = new EffectComposer(renderer); composer.addPass(new RenderPass(scene, camera)); bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), 0.38, 0.5, 0.88); composer.addPass(bloom); composer.addPass(new OutputPass()); composer.setPixelRatio(Math.min(devicePixelRatio, 1.25)); }
const skyMat = new THREE.ShaderMaterial({ uniforms: { top: { value: new THREE.Color('#3b9cff') }, mid: { value: new THREE.Color('#9fdcff') }, bot: { value: new THREE.Color('#e8f8ff') } }, side: THREE.BackSide, depthWrite: false, fog: false,
  vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: 'uniform vec3 top; uniform vec3 mid; uniform vec3 bot; varying vec3 vP; void main(){ float h = vP.y; vec3 c = h > 0.0 ? mix(mid, top, smoothstep(0.0, 0.55, h)) : mix(mid, bot, smoothstep(0.0, -0.25, h)); gl_FragColor = vec4(c, 1.0);\n#include <colorspace_fragment>\n}' });
const sky = new THREE.Mesh(new THREE.SphereGeometry(800, 32, 16), skyMat); sky.renderOrder = -10; scene.add(sky);
const sunS = glow('#fff6c8', 160, 1); sunS.position.set(320, 330, 520); sky.add(sunS); const sunCore = glow('#ffffff', 60, 1); sunCore.position.copy(sunS.position); sky.add(sunCore);
const moonS = glow('#dfe8ff', 70, 0); moonS.position.set(-300, 340, 520); sky.add(moonS); [sunS, sunCore, moonS].forEach((o) => (o.material.fog = false));
const starPts = (() => { const g = new THREE.BufferGeometry(), p = []; for (let i = 0; i < 900; i++) { const a = Math.random() * Math.PI * 2, e = Math.random() * 1.2 + 0.08; p.push(Math.cos(a) * Math.cos(e) * 760, Math.sin(e) * 760, Math.sin(a) * Math.cos(e) * 760); } g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); const m = new THREE.Points(g, new THREE.PointsMaterial({ color: '#ffffff', size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false })); sky.add(m); return m; })();
const SKY = { day: ['#3b9cff', '#9fdcff', '#e8f8ff'], night: ['#060a2e', '#22306e', '#33427e'], space: ['#0c0630', '#3f2aa8', '#6a5cff'], spaceN: ['#05031a', '#1d1060', '#2a1f7a'] }.constructor === Object ? { day: ['#3b9cff', '#9fdcff', '#e8f8ff'], night: ['#060a2e', '#22306e', '#33427e'], space: ['#0c0630', '#3f2aa8', '#6a5cff'] } : null;
const CLOUDS = [];
const world = new THREE.Group(); scene.add(world);
const staticG = new THREE.Group(); // merged later

function bake(root) {
  root.updateMatrixWorld(true); const buckets = new Map(); const keep = [];
  root.traverse((o) => {
    if (o.isMesh && !o.isInstancedMesh && !Array.isArray(o.material) && !o.userData.dyn) {
      const g = o.geometry.clone().applyMatrix4(o.matrixWorld); if (g.index) { /* keep */ }
      const k = o.material.uuid; if (!buckets.has(k)) buckets.set(k, { m: o.material, gs: [], cast: o.castShadow }); buckets.get(k).gs.push(g);
    } else if ((o.isSprite || (o.isMesh && (Array.isArray(o.material) || o.userData.dyn)))) keep.push(o);
  });
  const out = new THREE.Group();
  for (const { m, gs, cast } of buckets.values()) { const merged = mergeGeometries(gs.map((g) => (g.index ? g.toNonIndexed() : g)), false); if (!merged) continue; const mesh = new THREE.Mesh(merged, m); mesh.castShadow = cast; mesh.receiveShadow = true; out.add(mesh); }
  keep.forEach((o) => { const w = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(); o.updateMatrixWorld(); o.matrixWorld.decompose(w, q, s); o.removeFromParent(); o.position.copy(w); o.quaternion.copy(q); o.scale.copy(s); out.add(o); });
  return out;
}

// ============================================================ world (original Game_StealAnEgg layout, scaled by K)
const U = (v) => v * K;
// Unity is left-handed (+x is to the right when looking down +z); three.js is right-handed, so mirror every x coordinate of the original layout once
if (!LAYOUT._mir) { LAYOUT._mir = 1; const fx = (p) => p && (p[0] = -p[0]); LAYOUT.nest.forEach(fx); LAYOUT.monster.forEach(fx); LAYOUT.board.forEach(fx); LAYOUT.stands.forEach(fx); [LAYOUT.tread, LAYOUT.treadBoard, LAYOUT.cageBoard, LAYOUT.home, LAYOUT.dragon, LAYOUT.trailShop].forEach(fx); LAYOUT.bases = LAYOUT.bases.map((x) => -x); }
ZONES.forEach((q, i) => { q.gz0 = U(LAYOUT.zoneEdges[i]); q.gz1 = U(LAYOUT.zoneEdges[i + 1]); q.x = U(LAYOUT.nest[i][0]); q.z = U(LAYOUT.nest[i][1]); q.r = U(LAYOUT.nestR); q.mx = U(LAYOUT.monster[i][0]); q.mz = U(LAYOUT.monster[i][1]); q.pickR = U(LAYOUT.pickup[i]); });
let MAPX = U(LAYOUT.corridorX), SAFEX = U(LAYOUT.safeX), MAPZ0 = U(LAYOUT.safeZ0), MAPZ1 = ZONES[ZONES.length - 1].gz1, FRONT_OPEN = MAPX;
const MAIN_G = new THREE.Group(); world.add(MAIN_G); const BREAK_G = new THREE.Group(); BREAK_G.visible = false; world.add(BREAK_G);
const ZK = Object.fromEntries(ZONES.map((q, i) => [q.key, i]));
const rippleTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); x.fillStyle = '#4fb4ff'; x.fillRect(0, 0, 128, 128); x.strokeStyle = 'rgba(255,255,255,.55)'; x.lineWidth = 3; for (let i = 0; i < 14; i++) { x.beginPath(); x.arc(Math.random() * 128, Math.random() * 128, 6 + Math.random() * 14, 0, Math.PI * 2); x.stroke(); } const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t; })();
const WATER_MAT = new THREE.MeshLambertMaterial({ map: rippleTex, transparent: true, opacity: 0.9, emissive: '#1a5fa0', emissiveIntensity: 0.25 });
const lavaTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); x.fillStyle = '#ff6a10'; x.fillRect(0, 0, 128, 128); for (let i = 0; i < 40; i++) { x.fillStyle = Math.random() < 0.5 ? '#ffd23f' : '#c2300a'; x.fillRect(Math.random() * 128, Math.random() * 128, 6 + Math.random() * 18, 4 + Math.random() * 10); } const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t; })();
const LAVA_MAT = new THREE.MeshLambertMaterial({ map: lavaTex, emissive: '#ff5a00', emissiveIntensity: 1, emissiveMap: lavaTex });
const LAVA_SPOTS = [];
const zoneAt = (z) => ZONES.findIndex((q) => z >= q.gz0 && z < q.gz1);
const GATE = MAPX; // corridor is fully open (original has no divider walls between zones)
let W0 = ZONES[0].gz0;
{
  // base plaza (SafeZone) + zone corridor
  const plaza = { x: SAFEX, z0: MAPZ0, z1: W0 };
  { const t = checkerStud(ZONES[0].grass[0], ZONES[0].grass[1], 2, 2); const w = plaza.x * 2, h = plaza.z1 - plaza.z0; t.repeat.set(w / 8, h / 8); const gm = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshLambertMaterial({ map: t })); gm.rotation.x = -Math.PI / 2; gm.position.set(0, 0, (plaza.z0 + plaza.z1) / 2); gm.receiveShadow = true; MAIN_G.add(gm);
    const wt = checkerStud(ZONES[0].wall[0], ZONES[0].wall[1], 2, 2); const wm = new THREE.MeshLambertMaterial({ map: wt }); wt.repeat.set(h / 8, 2);
    for (const sx of [-1, 1]) { const wall = new THREE.Mesh(new THREE.BoxGeometry(2, 16, h), wm); wall.position.set(sx * (plaza.x + 1), 8, (plaza.z0 + plaza.z1) / 2); MAIN_G.add(wall); }
    const bt = checkerStud(ZONES[0].wall[0], ZONES[0].wall[1], 2, 2); bt.repeat.set(plaza.x * 2 / 8, 2); const bm = new THREE.MeshLambertMaterial({ map: bt });
    const back = new THREE.Mesh(new THREE.BoxGeometry(plaza.x * 2 + 4, 16, 2), bm); back.position.set(0, 8, plaza.z0 - 1); MAIN_G.add(back);
    for (const sx of [-1, 1]) { const len = plaza.x - MAPX; const fw = new THREE.Mesh(new THREE.BoxGeometry(len, 16, 2), bm); fw.position.set(sx * (MAPX + len / 2 + 1), 8, W0 + 1); MAIN_G.add(fw); } }
  ZONES.forEach((q) => {
    const t = checkerStud(q.grass[0], q.grass[1], 2, 2); const w = MAPX * 2 + 4, h = q.gz1 - q.gz0; t.repeat.set(w / 8, h / 8);
    const gm = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshLambertMaterial({ map: t })); gm.rotation.x = -Math.PI / 2; gm.position.set(0, 0, (q.gz0 + q.gz1) / 2); gm.receiveShadow = true; MAIN_G.add(gm);
    const wt = checkerStud(q.wall[0], q.wall[1], 2, 2); wt.repeat.set(h / 8, 16 / 8); const wm = new THREE.MeshLambertMaterial({ map: wt });
    for (const sx of [-1, 1]) { const wall = new THREE.Mesh(new THREE.BoxGeometry(2, 16, h), wm); wall.position.set(sx * (MAPX + 1), 8, (q.gz0 + q.gz1) / 2); wall.receiveShadow = true; MAIN_G.add(wall); }
  });
  { const bt = checkerStud(ZONES[11].wall[0], ZONES[11].wall[1], 2, 2); bt.repeat.set((MAPX * 2) / 8, 2); const front = new THREE.Mesh(new THREE.BoxGeometry(MAPX * 2 + 4, 16, 2), new THREE.MeshLambertMaterial({ map: bt })); front.position.set(0, 8, MAPZ1 + 1); MAIN_G.add(front); }
  // recommended-speed boards (original ZoneRecommendBoard positions; forest has none)
  ZONES.forEach((q, i) => {
    const b = LAYOUT.board[i]; const bx = b ? U(b[0]) : 0, bz = b ? U(b[1]) : q.gz0 + 2;
    if (b) staticG.add(group(box(0.5, 6, 0.5, q.wall[0], bx, 3, bz), box(7, 3.2, 0.5, q.wall[1], bx, 7, bz)));
    const lab = makeLabel(512, 150); lab.userData.set([{ t: q.name, s: 64, c: '#ffffff' }, { t: '추천 속도 ' + fmt(q.rec), s: 42, c: '#ffe14d' }]); lab.position.set(bx, b ? 7.2 : 9, bz - 0.4); lab.scale.set(b ? 7.4 : 10, b ? 2.2 : 3, 1); lab.material.depthTest = true; MAIN_G.add(lab); q.recLabel = lab;
  });
  // decor (density per zone length)
  ZONES.forEach((q, zi) => {
    const rnd = seeded(100 + zi); const n = Math.round((q.gz1 - q.gz0) * 0.55);
    for (let i = 0; i < n; i++) {
      const x = (rnd() * 2 - 1) * (MAPX - 3), z = q.gz0 + 3 + rnd() * (q.gz1 - q.gz0 - 6);
      if (Math.abs(x) < 7) continue; if (Math.hypot(x - q.x, z - q.z) < q.r + 9) continue; if (Math.hypot(x - q.mx, z - q.mz) < 9) continue; if (zi === 0 && z < U(LAYOUT.gate.z1) + 2) continue;
      const t = natureProp(q.key, rnd); t.position.set(x, 0, z); t.rotation.y = rnd() * Math.PI * 2; t.scale.multiplyScalar(0.85 + rnd() * 0.5); staticG.add(t);
    }
    if (q.key === 'lake' || q.key === 'ocean') for (let i = 0; i < (q.key === 'ocean' ? 14 : 8); i++) { const w = new THREE.Mesh(new THREE.BoxGeometry(10 + rnd() * 8, 0.25, 8 + rnd() * 8), WATER_MAT); w.position.set((rnd() < 0.5 ? -1 : 1) * (14 + rnd() * (MAPX - 22)), 0.12, q.gz0 + 10 + rnd() * (q.gz1 - q.gz0 - 20)); w.receiveShadow = true; MAIN_G.add(w); }
    if (q.key === 'volcano') for (let i = 0; i < 14; i++) { const w = new THREE.Mesh(new THREE.BoxGeometry(6 + rnd() * 8, 0.3, 5 + rnd() * 7), LAVA_MAT); w.position.set((rnd() < 0.5 ? -1 : 1) * (12 + rnd() * (MAPX - 20)), 0.12, q.gz0 + 8 + rnd() * (q.gz1 - q.gz0 - 16)); MAIN_G.add(w); LAVA_SPOTS.push(w.position.clone()); }
  });
  // base plaza decor
  const rnd = seeded(5);
  for (let i = 0; i < 70; i++) { const x = (rnd() * 2 - 1) * (SAFEX - 4), z = MAPZ0 + 4 + rnd() * (W0 - MAPZ0 - 8); if (LAYOUT.bases.some((bx) => Math.abs(x - U(bx)) < U(40) && z < U(-10))) continue; if (Math.abs(x) < U(80) && z > U(-80)) continue; const t = natureProp('forest', rnd); t.position.set(x, 0, z); t.rotation.y = rnd() * 6.28; staticG.add(t); }
  for (let i = 0; i < 160; i++) { const x = (rnd() * 2 - 1) * (SAFEX - 4), z = MAPZ0 + 4 + rnd() * (W0 - MAPZ0 - 8); if (LAYOUT.bases.some((bx) => Math.abs(x - U(bx)) < U(38) && z < U(-15))) continue; if (Math.abs(x) < U(75) && z > U(-75)) continue; const f = natureOf(['flower_redA', 'flower_yellowA', 'flower_purpleA', 'mushroom_red', 'plant_bush'][i % 5], i % 5 === 4 ? 1.4 : 0.9); if (f) { f.position.set(x, 0, z); f.rotation.y = rnd() * 6.28; staticG.add(f); } }
  // space stars
  const sq = ZONES[ZK.space]; const sg = new THREE.BufferGeometry(); const pts = []; for (let i = 0; i < 900; i++) pts.push((Math.random() * 2 - 1) * (MAPX + 10), 2 + Math.random() * 60, sq.gz0 + Math.random() * (sq.gz1 - sq.gz0));
  sg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); MAIN_G.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: '#ffffff', size: 0.6 })));
  // clouds
  const cr = seeded(9); for (let i = 0; i < 60; i++) { const c = makeCloud(cr); c.position.set((cr() * 2 - 1) * 200, 48 + cr() * 30, MAPZ0 + cr() * (MAPZ1 - MAPZ0 + 120)); c.userData.sp = 0.6 + cr() * 1.6; MAIN_G.add(c); CLOUDS.push(c); }
}
// ---------- ground detail
{
  const rnd = seeded(77); const tuftG = new THREE.BoxGeometry(0.18, 0.6, 0.18), petalG = new THREE.BoxGeometry(0.35, 0.35, 0.35);
  const spots = []; for (let i = 0; i < 7000; i++) { const z = MAPZ0 + 2 + rnd() * (Math.min(MAPZ1, ZONES[ZK.jungle].gz1) - MAPZ0); const x = (rnd() * 2 - 1) * ((z < W0 ? SAFEX : MAPX) - 2); if (z < W0 && Math.abs(x) < U(90) && z > U(-100)) continue; { const zi = zoneAt(z); const k = zi >= 0 ? ZONES[zi].key : 'forest'; if (!['forest', 'lake', 'jungle'].includes(k)) continue; } spots.push([x, z]); }
  const tuftCols = ['#4fae3a', '#3f9e33', '#5cc24a'];
  tuftCols.forEach((c, ci) => { const list = spots.filter((_, i) => i % 3 === ci); const im = new THREE.InstancedMesh(tuftG, M(c, { stud: false }), list.length * 3); const o = new THREE.Object3D(); let k = 0; list.forEach(([x, z]) => { for (let j = 0; j < 3; j++) { o.position.set(x + (j - 1) * 0.22, 0.3, z + (j % 2) * 0.2); o.rotation.set(0, rnd() * 3, (j - 1) * 0.25); o.scale.set(1, 0.6 + rnd() * 0.8, 1); o.updateMatrix(); im.setMatrixAt(k++, o.matrix); } }); MAIN_G.add(im); });
  const fl = spots.filter((_, i) => i % 5 === 0); ['#ffffff', '#ffe14d', '#ff8ac8', '#8fb8ff'].forEach((c, ci) => { const list = fl.filter((_, i) => i % 4 === ci); const im = new THREE.InstancedMesh(petalG, M(c, { stud: false, emissive: c, emissiveIntensity: 0.15 }), list.length); const o = new THREE.Object3D(); list.forEach(([x, z], i) => { o.position.set(x + 0.6, 0.55, z - 0.4); o.rotation.set(0, rnd() * 3, 0); o.scale.setScalar(1); o.updateMatrix(); im.setMatrixAt(i, o.matrix); }); MAIN_G.add(im); });
  const dq = ZONES[ZK.desert]; const peb = new THREE.InstancedMesh(new THREE.BoxGeometry(0.6, 0.3, 0.5), M('#c9a060'), 900); const o = new THREE.Object3D(); for (let i = 0; i < 900; i++) { o.position.set((rnd() * 2 - 1) * (MAPX - 2), 0.15, dq.gz0 + rnd() * (dq.gz1 - dq.gz0)); o.rotation.y = rnd() * 3; o.scale.setScalar(0.5 + rnd()); o.updateMatrix(); peb.setMatrixAt(i, o.matrix); } MAIN_G.add(peb);
}
// main gate (original MainGate: a wall body covering z 50.4~90.4, rises at night, sinks 3s into the day)
const GZ0 = U(LAYOUT.gate.z0), GZ1 = U(LAYOUT.gate.z1), GY_OPEN = U(LAYOUT.gate.openY) - U(LAYOUT.gate.h) / 2, GY_CLOSED = 0;
const MG = (() => {
  const g = new THREE.Group(); const W = U(LAYOUT.gate.w), H = U(LAYOUT.gate.h), D = GZ1 - GZ0;
  const t = checkerStud('#5b4a86', '#4c3d75', 2, 2); t.repeat.set(W / 8, H / 8); const wm = new THREE.MeshLambertMaterial({ map: t });
  const body = new THREE.Mesh(new THREE.BoxGeometry(W, H, D), wm); body.position.set(0, H / 2, 0); g.add(body);
  for (let i = -3; i <= 3; i++) g.add(box(1.4, 1.4, D + 0.4, '#ffd23f', i * W / 7, H - 1.2, 0));
  g.position.set(0, GY_OPEN, (GZ0 + GZ1) / 2); MAIN_G.add(g);
  const lab = makeLabel(360, 150); lab.position.set(0, H + 3, GZ0 - 0.5); lab.scale.set(9, 3.7, 1); lab.visible = false; MAIN_G.add(lab);
  return { g, lab, y: GY_OPEN, punch: 0, shown: -1, H };
})();
const gateClosed = () => S.mode !== 'break' && MG.y > GY_OPEN * 0.5;
const PLANETS = new THREE.Group(); MAIN_G.add(PLANETS);
const ASTEROIDS = []; { const sq = ZONES[ZK.space]; const rnd = seeded(31); for (let i = 0; i < 60; i++) { const a = box(2 + rnd() * 4, 2 + rnd() * 3, 2 + rnd() * 4, ['#5a4fa0', '#6a5fb5', '#4a3f8a'][i % 3], (rnd() * 2 - 1) * (MAPX + 20), 14 + rnd() * 30, sq.gz0 + rnd() * (sq.gz1 - sq.gz0)); a.userData.r = new THREE.Vector3(rnd(), rnd(), rnd()).multiplyScalar(0.6); a.userData.y0 = a.position.y; MAIN_G.add(a); ASTEROIDS.push(a); }
  [[-220, 120, sq.gz0 + 120, 40, '#ff9af0'], [260, 80, (sq.gz0 + sq.gz1) / 2, 26, '#7df9ff'], [40, 170, sq.gz1 + 120, 55, '#ffd23f']].forEach(([x, y, z, r, c], i) => { const p = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 2), new THREE.MeshLambertMaterial({ color: c, flatShading: true, emissive: c, emissiveIntensity: 0.25, fog: false })); p.position.set(x, y, z); PLANETS.add(p); if (i !== 1) { const ring = new THREE.Mesh(new THREE.TorusGeometry(r * 1.6, r * 0.12, 4, 40), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.5, fog: false })); ring.rotation.x = 1.2; ring.position.copy(p.position); PLANETS.add(ring); } }); }
const EMBERS = (() => { const vq = ZONES[ZK.volcano]; const g = new THREE.BufferGeometry(); const p = new Float32Array(600 * 3); for (let i = 0; i < 600; i++) { p[i * 3] = (Math.random() * 2 - 1) * MAPX; p[i * 3 + 1] = Math.random() * 20; p[i * 3 + 2] = vq.gz0 + Math.random() * (vq.gz1 - vq.gz0); } g.setAttribute('position', new THREE.BufferAttribute(p, 3)); const m = new THREE.Points(g, new THREE.PointsMaterial({ color: '#ffb020', size: 0.5, transparent: true, opacity: 0.85 })); MAIN_G.add(m); return m; })();
const FALLS = [['snow', '#ffffff', 0.55, 1.6], ['cherry', '#ffa8d4', 0.5, 1.1], ['angel', '#fff2a8', 0.4, 0.6], ['jungle', '#c8ff6a', 0.3, 0.4]].map(([k, c, sz, sp]) => { const q = ZONES[ZK[k]]; const n = 900; const g = new THREE.BufferGeometry(); const p = new Float32Array(n * 3); for (let i = 0; i < n; i++) { p[i * 3] = (Math.random() * 2 - 1) * MAPX; p[i * 3 + 1] = Math.random() * 24; p[i * 3 + 2] = q.gz0 + Math.random() * (q.gz1 - q.gz0); } g.setAttribute('position', new THREE.BufferAttribute(p, 3)); const m = new THREE.Points(g, new THREE.PointsMaterial({ color: c, size: sz, transparent: true, opacity: 0.9, depthWrite: false })); MAIN_G.add(m); return { k, m, sp }; });
// ============================================================ bases (original CageBase prefab: 5 bases at z=-50, pens grow backwards)
let BASE_Z = U(LAYOUT.baseZ), PEN_FRONT = BASE_Z + U(LAYOUT.penFront); const PEN_W = U(LAYOUT.penW);
const penVis = (lvl) => Math.min(9, Math.floor((lvl * 10) / CAGE.length));
const penBack = (lvl) => BASE_Z + U(LAYOUT.penBack - LAYOUT.penStep * penVis(lvl));
let PEN_D = PEN_FRONT - penBack(0);
const inPen = (p, cx, lvl) => Math.abs(p.x - cx) < PEN_W / 2 - 0.5 && p.z < PEN_FRONT - 0.3 && p.z > penBack(lvl) + 0.5;
// default egg spots (used for bots and for eggs placed from the bag); the player places eggs freely
const SLOT_POS = []; for (let r = 0; r < 5; r++) for (let c = 0; c < 5; c++) SLOT_POS.push([U(-24) + c * U(12), PEN_FRONT - U(9) - r * U(9)]);
const BOT_SLOT = SLOT_POS.map((p) => p.slice());
function buildPen(cx, name, mine, lvl = 0) {
  const g = new THREE.Group(); g.position.set(cx, 0, 0); const back = penBack(lvl), D = PEN_FRONT - back, zc = (PEN_FRONT + back) / 2;
  g.add(box(PEN_W, 0.3, D, mine ? '#e8e2d4' : '#dcd6c8', 0, 0.15, zc, { cast: false, unit: 1 }));
  const bf = makeFence(PEN_W); bf.position.set(0, 0, back); g.add(bf);
  for (const sx of [-1, 1]) { const f = makeFence(D); f.rotation.y = Math.PI / 2; f.position.set(sx * PEN_W / 2, 0, zc); g.add(f); }
  const gap = U(LAYOUT.gapW); for (const sx of [-1, 1]) { const len = (PEN_W - gap) / 2; const f = makeFence(len); f.position.set(sx * (gap / 2 + len / 2), 0, PEN_FRONT); g.add(f); }
  const lab = makeLabel(512, 90); lab.userData.set([{ t: name, s: 54, c: mine ? '#ffe14d' : '#ffffff' }]); lab.position.set(cx, 7, PEN_FRONT + 1); lab.scale.set(11, 1.9, 1); world.add(lab);
  return { g, lab };
}
let myPen = buildPen(0, '나의 기지', true, S.cage); world.add(myPen.g);
function rebuildMyPen() { world.remove(myPen.g); world.remove(myPen.lab); myPen = buildPen(0, '나의 기지', true, S.cage); world.add(myPen.g); if (ORIG && ORIG.main) placeOrigBases(); }
const PENS = LAYOUT.bases.map(U);
const BOT_PENS = [];
BOT_DEFS.forEach((b, i) => { b.x = PENS[i + 1]; const p = buildPen(b.x, b.name + '의 기지', false, 3 + (i % 4)); world.add(p.g); BOT_PENS.push(p); b.penLabel = p.lab; const tm = makeTreadmill(1 + Math.floor(Math.random() * 4)); tm.g.position.set(b.x + U(LAYOUT.tread[0]), 0.3, BASE_Z + U(LAYOUT.tread[1])); world.add(tm.g); b.tm = tm.g; });
// player treadmill + boards (original CageBase-relative positions)
const TREAD_POS = new THREE.Vector3(U(LAYOUT.tread[0]), 0, BASE_Z + U(LAYOUT.tread[1]));
let treadView = null;
function rebuildTread() {
  if (treadView) world.remove(treadView.g);
  treadView = makeTreadmill(S.tread); treadView.g.position.copy(TREAD_POS); treadView.g.position.y = 0.3; world.add(treadView.g);
  if (ORIG && ORIG.main) placeOrigBases();
}
rebuildTread();
const boards = [];
function addBoard(kind, x, z) {
  const b = makeBoard(6, 3); b.g.position.set(x, 6.2, z); b.g.rotation.y = Math.PI; world.add(b.g); b.kind = kind; b.mesh.userData.board = b; boards.push(b);
  const t = makeLabel(400, 70); t.position.set(x, 8.7, z); t.scale.set(6.4, 1.1, 1); world.add(t); b.title = t;
  return b;
}
const tBoard = addBoard('tread', U(LAYOUT.treadBoard[0]), BASE_Z + U(LAYOUT.treadBoard[1])); tBoard.title.userData.set([{ t: '러닝머신', s: 46 }]);
const cBoard = addBoard('cage', U(LAYOUT.cageBoard[0]), BASE_Z + U(LAYOUT.cageBoard[1])); cBoard.title.userData.set([{ t: '케이지', s: 46 }]);
const x2Sign = makeLabel(256, 80); x2Sign.position.set(TREAD_POS.x, 10, TREAD_POS.z + 3); x2Sign.scale.set(3.6, 1.1, 1); world.add(x2Sign);
function refreshBoards() {
  const n = TREAD[S.tread + 1]; const freeT = Date.now() - S.freeTread > 15 * 60e3;
  tBoard.redraw(n ? { title: `Level ${S.tread + 1} > Level ${S.tread + 2}`, cost: '$' + fmt(n.cost), free: freeT, afford: S.money >= n.cost } : { title: `Level ${S.tread + 1}`, maxed: true });
  const c = CAGE[S.cage + 1]; const freeC = Date.now() - S.freeCage > 20 * 60e3;
  cBoard.redraw(c ? { title: `${CAGE[S.cage].slots}칸 > ${c.slots}칸`, cost: '$' + fmt(c.cost), free: freeC, afford: S.money >= c.cost } : { title: `${CAGE[S.cage].slots}칸`, maxed: true });
  x2Sign.userData.set([{ t: boostOn() ? `x2 SPEED ${fmtT((S.boostUntil - Date.now()) / 1000)}` : 'x2 SPEED', s: 40, c: boostOn() ? '#7dff7d' : '#ffffff', bg: boostOn() ? '#1f7a3f' : '#ff4d6d' }]);
}
// dragon statue
const DRAGON_POS = new THREE.Vector3(U(LAYOUT.dragon[0]), 0, U(LAYOUT.dragon[1])); let dragonLab = null;
let DRAGON_OBJ = null; { const d = makeDragonStatue(); d.position.copy(DRAGON_POS); d.rotation.y = Math.PI; MAIN_G.add(d); DRAGON_OBJ = d;
  const l = makeLabel(512, 120); dragonLab = l; l.userData.set([{ t: '드래곤 먹이 이벤트', s: 46, c: '#7dffe0' }, { t: '펫을 먹이면 드래곤 알!', s: 32 }]); l.position.set(DRAGON_POS.x, 10, DRAGON_POS.z); l.scale.set(9, 2.1, 1); MAIN_G.add(l); }
const STALL_POS = new THREE.Vector3(U(LAYOUT.trailShop[0]), 0, U(LAYOUT.trailShop[1]));
const STALL_OBJ = makeStall(); STALL_OBJ.position.copy(STALL_POS); STALL_OBJ.rotation.y = Math.PI; world.add(STALL_OBJ);
const PICK_POS = new THREE.Vector3(U(-BREAK_LAYOUT.pickaxeShop[0]), 0, U(BREAK_LAYOUT.pickaxeShop[1])); const PICK_OBJ = makeStall('곡괭이 상점'); PICK_OBJ.position.copy(PICK_POS); PICK_OBJ.rotation.y = Math.PI; PICK_OBJ.visible = false; world.add(PICK_OBJ);
// shop item stands (original ShopItemStand positions; IAP-only stands omitted)
const STANDS_G = new THREE.Group(); world.add(STANDS_G); let STANDS = [];
function buildStands(list) { STANDS_G.clear(); STANDS = list.map(([x, z, id]) => { const it = SHOP_ITEMS.find((q) => q.id === id); const pos = new THREE.Vector3(U(x), 0, U(z)); const col = it.cat === 'skin' ? '#b36bff' : it.cat === 'troll' ? '#ff6b3d' : '#3f8cff';
  STANDS_G.add(group(box(3.2, 1.2, 3.2, '#c9d2e0', pos.x, 0.6, pos.z), box(2.6, 0.3, 2.6, col, pos.x, 1.35, pos.z)));
  const l = makeLabel(360, 110); l.userData.set([{ t: it.n, s: 40, c: '#ffffff' }, { t: it.reward ? '무료' : '$' + fmt(it.cost), s: 34, c: '#7dff7d' }]); l.position.set(pos.x, 4.2, pos.z); l.scale.set(4.6, 1.4, 1); STANDS_G.add(l);
  return { pos, ...it }; }); }
buildStands(LAYOUT.stands);
// bake static
MAIN_G.add(bake(staticG));

const hpLabel = makeLabel(360, 110); hpLabel.scale.set(5, 1.53, 1); hpLabel.visible = false;
// ============================================================ fx: popups, particles, chevrons
const popups = [];
function popup(text, pos, color = '#7dff7d', size = 1, icon = '') {
  const l = makeLabel(320, 90); l.userData.set([{ t: icon + text, s: 50, c: color }]); l.position.copy(pos); l.scale.multiplyScalar(size); scene.add(l);
  popups.push({ l, t: 0, vy: 2.2 + Math.random() * 0.6, vx: (Math.random() - 0.5) * 0.8 });
}
const parts = [];
const partGeo = new THREE.BoxGeometry(0.3, 0.3, 0.3);
function burst(pos, color, n = 14, sp = 6) {
  const m = new THREE.MeshBasicMaterial({ color });
  for (let i = 0; i < n; i++) { const p = new THREE.Mesh(partGeo, m); p.position.copy(pos); const a = Math.random() * Math.PI * 2; p.userData.v = new THREE.Vector3(Math.cos(a) * sp * Math.random(), 3 + Math.random() * sp, Math.sin(a) * sp * Math.random()); p.userData.t = 0; scene.add(p); parts.push(p); }
}
function dust(p) { const m = new THREE.Mesh(partGeo, new THREE.MeshBasicMaterial({ color: '#f2f2f2', transparent: true, opacity: 0.7 })); m.position.set(p.x + rand(-0.4, 0.4), 0.2, p.z + rand(-0.4, 0.4)); m.scale.setScalar(rand(0.6, 1.2)); m.userData.v = new THREE.Vector3(rand(-1, 1), rand(1, 2.5), rand(-1, 1)); m.userData.t = 0.6; scene.add(m); parts.push(m); }
function spark(p, color, h) { const m = new THREE.Mesh(partGeo, new THREE.MeshBasicMaterial({ color })); const a = Math.random() * Math.PI * 2, r = h * 0.35; m.position.set(p.x + Math.cos(a) * r, rand(1, h), p.z + Math.sin(a) * r); m.userData.v = new THREE.Vector3(0, rand(2, 5), 0); m.userData.t = 0.5; scene.add(m); parts.push(m); }
function ringDust(p, y = 0, sc = 1) { const m = new THREE.MeshBasicMaterial({ color: '#f4f0e6', transparent: true, opacity: 0.85 }); for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; const q = new THREE.Mesh(partGeo, m); q.position.set(p.x + Math.cos(a) * 0.5 * sc, y + 0.2, p.z + Math.sin(a) * 0.5 * sc); q.scale.setScalar(sc * (1 + Math.random())); q.userData.v = new THREE.Vector3(Math.cos(a) * 5 * sc, 1.5, Math.sin(a) * 5 * sc); q.userData.t = 0.65; q.userData.g = 4; scene.add(q); parts.push(q); } }
const sparks = [];
function emitSpark(pos, color, size = 1.2, vy = 1.5, life = 1) { const s = sparkle(color, size); s.position.copy(pos); scene.add(s); sparks.push({ s, t: 0, life, vy, base: size }); }
function confetti(pos, n = 40) { const cols = ['#ff4d6d', '#ffd23f', '#4fb4ff', '#6cd66c', '#b36bff', '#ffffff']; for (let i = 0; i < n; i++) { const q = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.04, 0.4), new THREE.MeshBasicMaterial({ color: cols[i % cols.length] })); q.position.copy(pos); const a = Math.random() * Math.PI * 2; q.userData.v = new THREE.Vector3(Math.cos(a) * rand(2, 7), rand(6, 13), Math.sin(a) * rand(2, 7)); q.userData.t = -0.6; q.userData.g = 14; scene.add(q); parts.push(q); } for (let i = 0; i < 10; i++) emitSpark(pos.clone().add(new THREE.Vector3(rand(-2, 2), rand(0, 3), rand(-2, 2))), cols[i % 5], rand(1.5, 3), 1, 0.9); }
function shellBurst(pos, color) { const m = M(color); for (let i = 0; i < 16; i++) { const p = new THREE.Mesh(new THREE.BoxGeometry(rand(0.3, 0.6), 0.15, rand(0.3, 0.6)), m); p.position.copy(pos); const a = Math.random() * Math.PI * 2; p.userData.v = new THREE.Vector3(Math.cos(a) * rand(2, 6), rand(5, 10), Math.sin(a) * rand(2, 6)); p.userData.t = 0; scene.add(p); parts.push(p); } }
function flyCoins(n = 3) { const tgt = document.querySelector('.bar .bi').getBoundingClientRect(); for (let i = 0; i < n; i++) { const el = document.createElement('div'); el.innerHTML = ICONS.cash; Object.assign(el.style, { position: 'fixed', width: '34px', height: '34px', left: innerWidth / 2 + rand(-60, 60) + 'px', top: innerHeight / 2 + rand(-40, 40) + 'px', zIndex: 15, pointerEvents: 'none', transition: 'all .7s cubic-bezier(.5,-0.3,.7,1)' }); document.body.appendChild(el); setTimeout(() => { el.style.left = tgt.left + 'px'; el.style.top = tgt.top + 'px'; el.style.transform = 'scale(.6)'; }, 30 + i * 90); setTimeout(() => el.remove(), 900 + i * 90); } }
const chevGeo = (() => { const s = new THREE.Shape(); s.moveTo(-0.9, -0.4); s.lineTo(0, 0.45); s.lineTo(0.9, -0.4); s.lineTo(0.9, -0.9); s.lineTo(0, -0.05); s.lineTo(-0.9, -0.9); s.closePath(); const g = new THREE.ShapeGeometry(s); g.rotateX(-Math.PI / 2); return g; })();
const chevs = Array.from({ length: 10 }, () => { const m = new THREE.Mesh(chevGeo, new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.9, depthWrite: false })); m.visible = false; scene.add(m); return m; });
let guideTarget = null;

// ============================================================ eggs & nests
const eggs = new Set();
class EggObj {
  constructor(d) { this.d = d; this.mesh = makeEgg(d); scene.add(this.mesh); this.state = 'nest'; this.nest = null; this.carrier = null; this.zone = d.z; this.wob = Math.random() * 6; this.vy = 0; eggs.add(this); }
  dispose() { scene.remove(this.mesh); eggs.delete(this); }
}
function rollEgg(zi, opts = {}) {
  const q = ZONES[zi]; let r = opts.r ?? wpick(q.pool); if (opts.minR) r = Math.max(r, opts.minR);
  let cand = q.eggs.map((e, i) => [e, i]).filter(([e]) => e.r === r); if (!cand.length) { const lower = q.eggs.map((e, i) => [e, i]).filter(([e]) => e.r <= r).sort((a, b) => b[0].r - a[0].r); cand = lower.length ? lower.filter(([e]) => e.r === lower[0][0].r) : [[q.eggs[0], 0]]; }
  const [eg, p] = cand[Math.floor(Math.random() * cand.length)]; r = eg.r;
  let s = opts.s ?? wpick(RARITY[r].sz); if (q.bigEarly && !opts.s && (S.steals || 0) < 3 && Math.random() < (zi === 0 ? 0.2 : 0.8) * 0.25) s = 3 + Math.floor(Math.random() * 3);
  let m = opts.m; if (m === undefined) { const w = q.mut.map((x, k) => (r >= MUT[k].minR && r <= MUT[k].maxR ? x : 0)); w[0] = q.mut[0]; m = wpick(w); }
  return { z: zi, p, r, s, m };
}
const nestG = new THREE.Group();
const zoneRT = ZONES.map((q, zi) => {
  const nests = [];
  for (let i = 0; i < LAYOUT.nestsPerZone + 30; i++) {
    // main: 5 EggSpawnPoints within r~10.4; break: 30 BreakEggZone EggPoints (8, +2 in the last zone, are used)
    const main = i < LAYOUT.nestsPerZone; const a = (i / LAYOUT.nestsPerZone) * Math.PI * 2 + 0.3, rr = q.r * 0.72; const bp = main ? null : BREAK_LAYOUT.eggPoints[zi][i - LAYOUT.nestsPerZone];
    const pos = main ? new THREE.Vector3(q.x + Math.cos(a) * rr, 0, q.z + Math.sin(a) * rr) : new THREE.Vector3(U(-bp[0]), 0, U(bp[1]));
    const nm = makeNest(1.8); nm.position.copy(pos); nestG.add(nm); nests.push({ pos, egg: null, respawn: 0.2 + i * 0.1, first: true, mesh: nm, active: main });
  }
  return { nests, monster: null, hopT: 1.5 + Math.random() * 1.5, hop: null };
});
world.add(nestG);
// ---------- original scene geometry (asset pack = 'orig'): replaces our procedural map, pens and treadmills
ORIG = { main: null, break: null, gate: null, pens: [], treads: [] };
function origChunkGroup(list, yOff) { const g = new THREE.Group(); for (const { c, gltf } of list) { const o = gltf.scene.clone(true); const t = c.transform; o.position.fromArray(t.position); o.quaternion.fromArray(t.rotation); o.scale.fromArray(t.scale); o.traverse((m) => { if (m.isMesh) { m.receiveShadow = true; m.castShadow = false; } }); o.userData.chunk = c.name; g.add(o); } g.scale.setScalar(K); g.position.y = yOff * K; world.add(g); return g; }
function cagePiece(name) { const p = ASSETS.orig && ASSETS.orig.cage[name]; if (!p) return null; const o = p.gltf.scene.clone(true); const t = p.c.transform; o.position.fromArray(t.position); o.quaternion.fromArray(t.rotation); o.scale.fromArray(t.scale); const g = new THREE.Group(); g.add(o); g.scale.setScalar(K); return g; }
function placeOrigBases() {
  if (!ASSETS.orig || !ASSETS.orig.cage || !Object.keys(ASSETS.orig.cage).length) return;
  ORIG.pens.forEach((p) => world.remove(p)); ORIG.treads.forEach((p) => world.remove(p)); ORIG.pens = []; ORIG.treads = [];
  const yOff = (S.mode === 'break' ? 1.69 : 2.69) * K;
  PENS.forEach((x, i) => { const lvl = i === 0 ? penVis(S.cage) + 1 : 4 + (i % 4); const pen = cagePiece('pen_level' + lvl); if (pen) { pen.position.set(x, yOff, BASE_Z); world.add(pen); ORIG.pens.push(pen); }
    const tl = i === 0 ? S.tread + 1 : 2 + (i % 5); const tm = cagePiece('treadmill_level' + Math.min(16, tl)) || cagePiece('treadmill_level1'); if (tm) { tm.position.set(x, yOff, BASE_Z); world.add(tm); ORIG.treads.push(tm); } });
  myPen.g.visible = false; BOT_PENS.forEach((p) => (p.g.visible = false)); if (treadView) treadView.g.visible = false; BOT_DEFS.forEach((b) => b.tm && (b.tm.visible = false));
}
function applyOrigScene() {
  if (!ASSETS.orig || !ASSETS.orig.scenes || !ASSETS.orig.scenes.main.length) return false;
  const brk = S.mode === 'break';
  if (!ORIG.main) { ORIG.main = origChunkGroup(ASSETS.orig.scenes.main, 2.69); ORIG.main.traverse((o) => { if (o.userData.chunk === 'MainGate') ORIG.gate = o; }); if (ORIG.gate) ORIG.gate.userData.y0 = ORIG.gate.position.y; }
  if (brk && !ORIG.break && ASSETS.orig.scenes.break.length) ORIG.break = origChunkGroup(ASSETS.orig.scenes.break, 1.69);
  ORIG.main.visible = !brk; if (ORIG.break) ORIG.break.visible = brk;
  MAIN_G.visible = false; BREAK_G.visible = false; MG.g.visible = false; DRAGON_OBJ.visible = false; STALL_OBJ.visible = false; PICK_OBJ.visible = false;
  placeOrigBases(); return true;
}
setTimeout(() => { if (S.mode === 'break') applyMap(true); else applyNestMode(); applyOrigScene(); });
function nestCount(zi) { return S.mode === 'break' ? BREAK_CFG.visible + (zi === ZONES.length - 1 ? BREAK_CFG.lastBonus : 0) : LAYOUT.nestsPerZone; }
function applyNestMode() { const brk = S.mode === 'break'; zoneRT.forEach((rt, zi) => { const pick = brk ? rt.nests.slice(LAYOUT.nestsPerZone).sort(() => Math.random() - 0.5).slice(0, nestCount(zi)) : rt.nests.slice(0, LAYOUT.nestsPerZone); rt.nests.forEach((n, i) => { const act = pick.includes(n); n.mesh.visible = act && !brk; if (!act && n.egg && n.egg.state === 'nest') { n.egg.dispose(); n.egg = null; } if (act && !n.active) n.respawn = 0.2 + Math.random(); n.active = act; if (act && n.egg && n.egg.state === 'nest' && (S.mode === 'break') !== !!n.egg.d.brk) { n.egg.dispose(); n.egg = null; n.respawn = 0.1; } if (act) n.refill = true; }); }); }
// break-mode egg roll (original BreakConfigSO: zone rarity weights, per-egg luck, size 3-dice + luck shift, mutation chance list)
function rollBreakEgg(zi) {
  const Z = BREAK_Z[zi], q = ZONES[zi]; let r = wpick(Z.w); let cand = q.eggs.map((e, i) => i).filter((i) => q.eggs[i].r === r); if (!cand.length) cand = q.eggs.map((e, i) => i).filter((i) => q.eggs[i].r <= r).slice(-1); const p = cand[Math.floor(Math.random() * cand.length)]; r = q.eggs[p].r;
  const luck = Z.eggs[p][1]; const u = clamp((Math.random() + Math.random() + Math.random()) / 3 + BREAK_CFG.luckSizeShift * luck, 0, 1); const sc = lerp(BREAK_CFG.sizeRange[0], BREAK_CFG.sizeRange[1], u);
  const s = sc < 0.85 ? 0 : sc < 1.3 ? 1 : sc < 1.9 ? 2 : sc < 2.5 ? 3 : sc < 2.85 ? 4 : 5;
  const boost = 1 + clamp(luck, 0, 1) * BREAK_CFG.luckMutBoost; let roll = Math.random() * 100, m = 0; for (const [mi, ch] of BREAK_CFG.mutChances) { roll -= ch * boost; if (roll < 0) { m = mi; break; } }
  return { z: zi, p, r, s, m, brk: true };
}
function spawnInNest(zi, nest, opts) {
  let d; if (S.mode === 'break' && !(opts && opts.m !== undefined)) d = rollBreakEgg(zi);
  else { d = rollEgg(zi, opts); const q = ZONES[zi];
    if (q.uniq && !opts) for (let k = 0; k < 9 && zoneRT[zi].nests.some((n) => n !== nest && n.egg && n.egg.state === 'nest' && n.egg.d.p === d.p); k++) d = rollEgg(zi); // uniquePetInZone
  }
  const e = new EggObj(d); e.nest = nest; nest.egg = e; e.mesh.position.copy(nest.pos).setY(0.25); nest.refill = false;
  const was = nest.first; nest.first = false;
  if (!was && (e.d.m >= 2 || e.d.r >= 6)) notice(`${e.d.m >= 3 ? '🌈 ' : ''}${eggName(e.d)}이 ${ZONES[zi].name}에 나타났어요!`, MUT[e.d.m].c || RARITY[e.d.r].c);
  return e;
}
function resetAllEggs() { // original EggRegistry.ResetWorld + AssignDailyMutation
  S.dayN = (S.dayN || 0) + 1; const day = S.dayN; const jackpot = Math.random() * 100 < DAILY_MUT2.jackpot;
  eggs.forEach((e) => { if (e.state === 'loose') e.dispose(); });
  zoneRT.forEach((rt, zi) => rt.nests.forEach((n) => { if (n.egg && n.egg.state === 'nest') { n.egg.dispose(); n.egg = null; } if (!n.egg) { n.respawn = 0.1 + Math.random() * 0.3; n.refill = true; } n.first = true; }));
  if (S.mode === 'break') return;
  setTimeout(() => {
    // early big egg (days 1~3): zone by progress (day1 forest, day2+ lake), chance = ZoneSO.earlyBigEggWeight%, size >= Giant; days <= 2 also force a mutation on it
    if (day <= 3) { const zi = Math.min(day - 1, 1); const q = ZONES[zi]; if (q.bigEarly && Math.random() * 100 < (zi === 0 ? 20 : 80)) { const n = zoneRT[zi].nests.find((x) => x.active && x.egg && x.egg.state === 'nest'); if (n) { const d = { ...n.egg.d, s: 3 + Math.floor(Math.random() * 3) }; if (day <= 2) d.m = wpick(DAILY_MUT.ratio); n.egg.dispose(); const e = new EggObj(d); e.nest = n; n.egg = e; e.mesh.position.copy(n.pos).setY(0.25); } } }
    // daily mutation: reset 1 = Silver @ Lake, resets 2~3 guaranteed, then 30%
    let m, zi; if (day === 1) { m = 1; zi = ZK.lake; } else { if (day > DAILY_MUT2.guaranteed && Math.random() * 100 >= DAILY_MUT2.chance) return; m = wpick(DAILY_MUT.ratio); const cur = Math.max(0, zoneAt(player.pos.z)); zi = Math.min(ZONES.length - 1, Math.max(0, ZONES.reduce((a2, q, i) => (S.speed * speedMult() >= q.rec ? i : a2), 0), cur) + wpick(DAILY_MUT.zoneOffsetW)); }
    const cap = jackpot ? 9 : DAILY_MUT.normalMaxR; let cands = [];
    for (let k = 0; k < ZONES.length && !cands.length; k++) { const z2 = (zi + k) % ZONES.length; cands = zoneRT[z2].nests.filter((n) => n.active && n.egg && n.egg.state === 'nest' && n.egg.d.r >= MUT[m].minR && n.egg.d.r <= Math.min(MUT[m].maxR, cap)); if (cands.length) zi = z2; }
    if (!cands.length) return; const n = cands[wpick(cands.map((x) => DAILY_MUT2.rarityW[x.egg.d.r] * DAILY_MUT2.sizeW[x.egg.d.s]))];
    const d = { ...n.egg.d, m }; n.egg.dispose(); const e = new EggObj(d); e.nest = n; n.egg = e; e.mesh.position.copy(n.pos).setY(0.25);
    notice(`✨ 오늘의 변이: ${eggName(d)}이(가) ${ZONES[zi].name}에 나타났어요!${jackpot ? ' (잭팟 데이!)' : ''}`, MUT[m].c);
  }, 900);
}

// ============================================================ thieves
const thieves = [];
class Thief {
  constructor(o) {
    Object.assign(this, { pos: new THREE.Vector3(), yaw: 0, vy: 0, y: 0, carry: null, stun: 0, kb: new THREE.Vector3(), anim: 0, moving: 0, chasedBy: null, slapT: 0, slapCd: 0, trip: 0 }, o);
    this.av = makeAvatar(o.look); this.av.g.rotation.order = 'YXZ'; scene.add(this.av.g);
    const nl = makeLabel(320, 64); nl.userData.set([{ t: o.name, s: 34, c: o.isPlayer ? '#ffffff' : '#ffffff' }]); nl.position.y = 3.6; nl.scale.set(3.4, 0.68, 1); this.av.g.add(nl); this.nameL = nl;
    const st = makeLabel(160, 64); st.userData.set([{ t: '✦ ✦ ✦', s: 34, c: '#ffe14d' }]); st.position.y = 3.1; st.visible = false; st.scale.set(1.6, 0.64, 1); this.av.g.add(st); this.stars = st;
    thieves.push(this);
  }
  get grounded() { return this.y <= (this.gh || 0) + 0.001 && this.vy <= 0; }
  safe() { return this.pos.z < W0; }
}
const player = new Thief({ isPlayer: true, name: '나', look: { model: 'r', shirt: '#ffffff', pants: '#2b3a8a', hair: '#1b1b1b', skin: '#ffd2a8' }, pos: new THREE.Vector3(0, 0, 0), home: new THREE.Vector3(U(LAYOUT.home[0]), 0, BASE_Z + U(LAYOUT.home[1])) });
player.trailPts = []; setTimeout(() => scene.add(hpLabel));
const pickView = group(box(0.25, 2.4, 0.25, '#7a5226', 0, -1.2, 0), box(1.8, 0.35, 0.35, '#c9d2e0', 0, 0, 0)); pickView.position.set(0, -2.4, 0.6); pickView.rotation.x = Math.PI / 2; player.av.armR.add(pickView); pickView.visible = false; addAccessory(player.av, (SHOP_ITEMS.find((x) => x.id === S.skin) || {}).acc || 'none'); S.items.trap = COMBAT.trapsPerSession;
function rollBotProfile(b) {
  if (S.mode === 'break') { const t = BREAK_CFG.botTiers[wpick(BREAK_CFG.botTiers.map((x) => x[0]))]; b.type = 'clumsy'; b.esc = 'straight'; b.trapAvoid = 0.5; b.zones = [t[1], t[2]]; b.stealZ = [t[1], t[2]]; b.patrolZ = null; b.act = [60, 20, 20, 0]; b.stat = Math.pow(10, lerp(Math.log10(Math.max(1, ZONES[t[1]].rec)), Math.log10(Math.max(1, ZONES[t[2]].rec)), Math.random())); b.mult = 1;
    // orig BreakBotManager.RollPickaxeTier: RecommendedTier(highest zone with rec <= speed) + botPickaxeOffset[-1,0], clamped [1, last]; Vip tier prefersHighZone
    let hz = 0; ZONES.forEach((q, i) => { if (q.rec <= b.stat) hz = i; }); b.pickTier = clamp(clamp(Math.round(BREAK_CFG.tierPerZone * hz), 0, PICKS.length - 1) - (Math.random() < 0.5 ? 1 : 0), 1, PICKS.length - 1); b.highZone = t === BREAK_CFG.botTiers[2]; b.trail = 0; b.treadLv = 1; b.weapon = null; return b; }
  const P = BOT_TYPES[wpick(BOT_TYPES.map((x) => x.w))]; b.type = P.type; b.esc = P.type === 'coward' ? (Math.random() < BOT_CFG2.cowardWeave ? 'weave' : 'straight') : P.esc; b.trapAvoid = P.trapAvoid; b.zones = P.stealZ || P.patrolZ; b.stealZ = P.stealZ; b.patrolZ = P.patrolZ; b.act = P.act;
  const lo = Math.log10(Math.max(1, ZONES[P.speedZ[0]].rec)), hi = Math.log10(Math.max(1, ZONES[P.speedZ[1]].rec)); b.stat = Math.pow(10, lerp(lo, hi, Math.random()));
  // orig BotStats.Roll: trail / treadmill level ranges per profile; weapon 0.6 [SlapThunder, Bomb]; SpeedMultiplier = SpeedBonus.Multiplier(speedGear 0.5 [15,15,75]%, skin 0.5 [15,15,15,50,75,100]%)
  const R = { pro: [[8, 10], [8, 11]], coward: [[0, 2], [1, 3]], troll: [[3, 5], [5, 7]], trollTarget: [[3, 5], [5, 7]], clumsy: [[0, 2], [1, 3]] }[P.type] || [[0, 0], [1, 1]], ri = (a) => a[0] + Math.floor(Math.random() * (a[1] - a[0] + 1)), pk = (a) => a[Math.floor(Math.random() * a.length)];
  b.trail = ri(R[0]); b.treadLv = ri(R[1]); b.weapon = Math.random() < 0.6 ? pk(['slapThunder', 'bomb']) : null;
  b.mult = 1 + ((Math.random() < 0.5 ? pk([15, 15, 75]) : 0) + (Math.random() < 0.5 ? pk([15, 15, 15, 50, 75, 100]) : 0)) / 100; return b;
}
BOT_DEFS.forEach(rollBotProfile);
const bots = BOT_DEFS.map((b) => {
  const t = new Thief({ name: b.name, look: { model: b.model, shirt: b.shirt, pants: b.pants, hair: b.hair, skin: b.skin, face: b.type === 'troll' ? 1 : 0 }, pos: new THREE.Vector3(b.x + U(LAYOUT.home[0]), 0, BASE_Z + U(LAYOUT.home[1])), home: new THREE.Vector3(b.x + U(LAYOUT.home[0]), 0, BASE_Z + U(LAYOUT.home[1])), def: b, stat: b.stat, mult: b.mult, state: 'idle', wait: 1 + Math.random() * 4, target: null, pets: [], petViews: [], nextTrip: 8 + Math.random() * 8 });
  addAccessory(t.av, ['cape', 'wingW', 'scythe', 'wingD'][BOT_DEFS.indexOf(b)]);
  return t;
});
function thiefSpeed(t) { // our units
  const stat = t.isPlayer ? S.speed : t.stat, mult = t.isPlayer ? speedMult() : t.mult || 1;
  if (t.isPlayer && S.mode === 'jump') return ((15 * (S.jump && S.jump.trail ? [1.25, 1.4, 1.5, 1.65, 1.8, 2, 2.25, 2.5, 2.75, 3, 3.5, 4, 4.5, 5.25, 6, 7][S.jump.trail - 1] || 1 : 1)) / carryW(t)) * K * (flyT > 0 ? 1.75 : 1); // orig JumpModeManager.PlayerMoveSpeed = JumpConfigSO.moveSpeed 15 x TrailService (Jump_TrailSO; no jump trail owned here -> 1) x RideMultiplier
  return (moveSpeed(stat) * mult / carryW(t)) * K * (t.isPlayer ? (flyT > 0 ? 1.75 : 1) : 1.25); // bots: orig BotMover._runSpeedMultiplier 1.25
}
const chaseStat = (t) => (t.isPlayer ? S.speed * speedMult() : t.stat * (t.mult || 1)) / carryW(t); // original IChaseSpeedSource.EffectiveDataSpeed
const statOf = chaseStat;

// ============================================================ monsters
class Monster {
  // original Game.Monster: Sleep -> (scan for a thief stealing from this zone) -> Reaction(0.75s) -> Chase(ChasePacing) -> Attack -> Fetch/Carry -> Return
  constructor(zi) {
    this.zi = zi; this.q = ZONES[zi]; this.home = new THREE.Vector3(this.q.mx, 0, this.q.mz); this.pos = this.home.clone(); this.yaw = this.q.mx > 0 ? -Math.PI / 2 : Math.PI / 2;
    this.state = 'sleep'; this.t = 0; this.target = null; this.cur = 0; this.egg = null; this.anim = Math.random() * 9; this.stun = 0; this.scanT = 0;
    this.baseO = moveSpeed(this.q.monSpd); this.max = this.baseO * K; this.cb = this.q.combat; this.q.mon.zi = zi; this.v = makeMonster(this.q.mon); scene.add(this.v.g);
    this.aura = monsterAura(this.q.mon.acc); this.v.g.add(this.aura);
    this.noise = 0; this.radiusO = [2.7, 4.0, 9.5, 5.94, 7.27, 7.27, 7.27, 7.27, 14.54, 23.6, 14.54, 14.54][zi];
    this.mats = []; this.v.g.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); o.material.transparent = true; this.mats.push(o.material); } }); this.fade = 1; this.patrol = this.home.clone();
    this.reach = U(this.cb.range); this.attackCd = 0;
  }
  // target validity: still carrying an egg stolen from this zone and not in the safe zone
  valid(t) { return t && t.carry && !t.carry.arena && t.carry.zone === this.zi && !t.safe(); }
  wake(th, react) {
    if (this.stun > 0) return;
    if ((this.state === 'chase' || this.state === 'attack' || this.state === 'alert') && this.valid(this.target)) return;
    this.state = 'alert'; this.t = react ?? this.q.mon.react; this.target = th;
    if (this.egg && this.egg.state === 'monster') this.dropHeld(); else this.egg = null;
    sfx.roar({ pos: this.pos, range: 140 }); sfx.alert({ pos: this.pos, range: 140, vol: 0.6 });
  }
  dropHeld() { const e = this.egg; this.egg = null; if (!e) return; e.state = 'loose'; e.carrier = null; e.mesh.position.set(this.pos.x, 0, this.pos.z + 2); }
  moveTo(p, sp, dt) { const dx = p.x - this.pos.x, dz = p.z - this.pos.z, d = Math.hypot(dx, dz); if (d > 0.05) { const s = Math.min(d, sp * dt); this.pos.x += (dx / d) * s; this.pos.z += (dz / d) * s; this.yaw = Math.atan2(dx, dz); } this.spK = sp / Math.max(1e-6, this.max); return d; }
  gapO(t) { return Math.hypot(t.pos.x - this.pos.x, t.pos.z - this.pos.z) / K - this.radiusO - 0.7; }
  chaseAccel() { const c = this.cb; return c.accel > 0 ? c.start + (1 - c.start) * clamp((T_NOW - this.chaseStart) / c.accel, 0, 1) : 1; }
  // original MonsterCombat.ComputeChaseSpeed + ChasePacing (all in original units; returns our units)
  chaseSpeed(t, inAttack, dt) {
    const c = this.cb; if (c.fixed) return this.max * this.chaseAccel();
    const stat = chaseStat(t), pSpeed = thiefSpeed(t) / K;
    const surplus = c.req * this.q.monSpd > 0 ? Math.max(0, stat) / (c.req * this.q.monSpd) : Infinity;
    let tgt = 0; if (!inAttack) { tgt = c.range + c.buffer; if (surplus > 1) { const L = Math.log10(surplus); tgt += c.maxExtra * (1 - Math.exp(-L / Math.max(c.growth, 0.01))) + Math.max(0, T_NOW - this.chaseStart) * c.drift * L; } }
    const gap = this.gapO(t); let v;
    if (surplus >= 1) v = clamp(pSpeed + (gap - tgt) * c.corr, c.min * pSpeed, c.max * pSpeed);
    else { const def = surplus > 0 ? -Math.log10(surplus) : 1e9; v = pSpeed * (1 + lerp(c.cMin, c.cMax, clamp(def / Math.max(c.cDec, 0.01), 0, 1))); }
    v *= this.chaseAccel();
    if (!inAttack) { const a = c.fbStart + tgt, b = a + c.fbRamp; const want = 1 + (c.fbMax - 1) * clamp((gap - a) / (b - a), 0, 1); this.fb = want < this.fb ? want : Math.min(want, this.fb + c.fbPerSec * dt); v *= this.fb; }
    return v * K;
  }
  travelSpeed(distO) { const c = this.cb, mv = this.baseO; return (mv + (mv * c.travelMax - mv) * clamp((distO - c.cruise) / c.ramp, 0, 1)) * K; }
  enterChase(reset) { this.state = 'chase'; if (reset) { this.chaseStart = T_NOW; this.fb = 1; } if (this.target) this.target.chasedBy = this; }
  update(dt) {
    this.spK = 0; this.anim += dt * (2 + this.cur * 0.3); this.attackCd = Math.max(0, this.attackCd - dt);
    if (this.stun > 0) { this.stun -= dt; animateMonster(this.v, this.anim, 'stun', 0); this.v.run.visible = false; this.sync(); return; }
    const q = this.q;
    switch (this.state) {
      case 'sleep': case 'patrol': {
        if (this.patrolOn) { if (!this.pt || d2(this.pos, this.pt) < 1) { this.patrolT -= dt; if (this.patrolT <= 0) { const hw = MAPX * BREAK_LAYOUT.patrol.share, hl = (q.gz1 - q.gz0) * BREAK_LAYOUT.patrol.share / 2, zc = (q.gz0 + q.gz1) / 2; this.pt = new THREE.Vector3(rand(-hw, hw), 0, rand(zc - hl, zc + hl)); this.patrolT = rand(BREAK_LAYOUT.patrol.pause[0], BREAK_LAYOUT.patrol.pause[1]); } } else this.moveTo(this.pt, U(BREAK_LAYOUT.patrol.speed), dt); }
        this.scanT -= dt; if (this.scanT <= 0) { this.scanT = 0.2; const v = thieves.find((t) => this.valid(t)); if (v) { this.wake(v); break; } const loose = [...eggs].find((e) => e.state === 'loose' && e.zone === this.zi && d2(e.mesh.position, this.home) < (q.gz1 - q.gz0)); if (loose && S.mode !== 'break') { this.egg = loose; this.state = 'fetch'; } }
        break;
      }
      case 'alert': { this.t -= dt; if (this.target) this.yaw = Math.atan2(this.target.pos.x - this.pos.x, this.target.pos.z - this.pos.z); if (S.mode !== 'break' && !this.valid(this.target)) { this.state = 'return'; break; } if (this.t <= 0) this.enterChase(true); break; }
      case 'chase': {
        const t = this.target; if (S.mode === 'break' ? (!t || t.safe() || (t.stun > 0 && !t.carry)) : !this.valid(t)) { this.giveUp(); break; }
        if (this.gapO(t) <= this.cb.range) { this.state = 'attack'; this.t = this.cb.windup; break; }
        this.cur = this.chaseSpeed(t, false, dt); this.moveTo(t.pos, this.cur, dt);
        break;
      }
      case 'attack': {
        const t = this.target; if (!t) { this.giveUp(); break; } this.cur = this.chaseSpeed(t, true, dt); this.moveTo(t.pos, this.cur, dt); this.t -= dt;
        if (this.t <= 0 && this.attackCd <= 0) { this.attackCd = this.cb.cooldown; if (this.gapO(t) <= this.cb.range * 1.15 && (S.mode === 'break' || t.carry)) this.hit(t); else if (this.valid(t) || S.mode === 'break') this.enterChase(false); else this.giveUp(); }
        break;
      }
      case 'fetch': { const e = this.egg; if (!e || e.state !== 'loose') { this.egg = null; this.state = 'return'; break; } if (this.moveTo(e.mesh.position, this.travelSpeed(d2(this.pos, e.mesh.position) / K), dt) < Math.max(this.reach * 0.5, U(q.pickR ? LAYOUT.pickup[this.zi] : 3))) { e.state = 'monster'; e.carrier = this; this.state = 'carry'; } break; }
      case 'carry': {
        const e = this.egg; if (!e) { this.state = 'return'; break; }
        if (e.wild && e.home) { if (this.moveTo(e.home, this.travelSpeed(d2(this.pos, e.home) / K), dt) < 2) { e.state = 'loose'; e.carrier = null; e.life = Math.max(BREAK_CFG.minDropLife, e.life); e.hop = { from: e.mesh.position.clone(), to: e.home.clone(), t: 0, r0: e.mesh.rotation.y }; e.noGrab = true; this.egg = null; this.state = 'return'; } break; } // orig BreakWildPet.OnReturnedHome: hop back to its spawn spot
        const nest = e.nest && !e.nest.egg ? e.nest : zoneRT[this.zi].nests.find((n) => !n.egg && n.active);
        if (!nest) { e.dispose(); this.egg = null; this.state = 'return'; break; }
        if (this.moveTo(nest.pos, this.travelSpeed(d2(this.pos, nest.pos) / K), dt) < 2 && e.wild) { scene.remove(e.mesh); eggs.delete(e); const ne = new EggObj(e.d); ne.nest = nest; nest.egg = ne; ne.mesh.position.copy(nest.pos).setY(0.25); this.egg = null; this.state = 'return'; break; }
        if (d2(this.pos, nest.pos) < 2) { nest.egg = e; e.nest = nest; e.state = 'nest'; e.carrier = null; e.zone = this.zi; e.mesh.position.copy(nest.pos).setY(0.25); this.egg = null; this.state = 'return'; }
        break;
      }
      case 'return': { if (this.moveTo(this.home, this.travelSpeed(d2(this.pos, this.home) / K), dt) < 1) { this.state = 'sleep'; this.yaw = this.q.mx > 0 ? -Math.PI / 2 : Math.PI / 2; this.cur = 0; } break; }
    }
    if (this.egg && this.egg.state === 'monster') this.egg.mesh.position.set(this.pos.x, this.q.mon.h * 0.85, this.pos.z);
    this.stompT = (this.stompT || 0) - dt; if (this.spK > 0.4 && this.stompT <= 0) { this.stompT = 0.5; sfx.stomp({ pos: this.pos, range: 80, vol: 0.9 }); ringDust(this.pos, 0, this.q.mon.h * 0.25); const dd = d2(this.pos, player.pos); if (dd < 25) shake = Math.max(shake, 0.25 * (1 - dd / 25)); }
    this.v.run.visible = this.state === 'chase' || this.state === 'attack' || this.state === 'alert';
    this.aura.visible = this.v.run.visible; if (this.aura.visible) { this.aura.children.forEach((c, i) => c.material.opacity = 0.25 + Math.sin(this.anim * 3 + i) * 0.12); if (Math.random() < 0.5) spark(this.pos, this.q.mon.acc, this.q.mon.h); }
    this.noise = Math.max(0, this.noise - dt);
    animateMonster(this.v, this.anim, this.state === 'return' || this.state === 'fetch' || this.state === 'carry' ? 'chase' : this.state, this.spK);
    this.sync();
  }
  sync() { this.v.g.position.copy(this.pos); let dy = this.yaw - this.v.g.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); this.v.g.rotation.y += dy * 0.2; }
  giveUp() { if (this.target && this.target.chasedBy === this) this.target.chasedBy = null; this.target = null; this.state = 'return'; }
  pickPatrol() {}
  // original MonsterCombat.ResolveAttack + PlayerKnockbackReceiver.ApplyKnockback
  hit(t) {
    const dx = t.pos.x - this.pos.x, dz = t.pos.z - this.pos.z, d = Math.hypot(dx, dz) || 1;
    const P = this.q.power * this.cb.kb, k = clamp(P / 225, 0, 1); const hs = lerp(10, 150, k) * K, hgt = lerp(0.8, 2, k) * K;
    knock(t, dx / d, dz / d, hs, Math.sqrt(2 * 42 * hgt) + 4, 3); t.ragdollAir = true;
    if (t.isPlayer) { sfx.hit(); sfx.caught(); shake = 0.8; vib(200); toast('몬스터에게 잡혔어요!', '#ff6b6b'); } else sfx.hit({ pos: t.pos, range: 60 });
    if (t.carry) { const e = dropCarry(t, dx / d * 2, dz / d * 2); this.egg = e; this.state = 'fetch'; this.target = null; }
    else this.giveUp();
  }
}
zoneRT.forEach((rt, i) => (rt.monster = new Monster(i)));

function launch(t, nx, nz, power) { const k = clamp(power / 225, 0, 1); knock(t, nx, nz, lerp(10, 150, k) * K, Math.sqrt(2 * 42 * lerp(0.8, 2, k) * K) + 4, 3); }
function knock(t, nx, nz, force, up, stun) { t.kb.set(nx * force, 0, nz * force); t.vy = up; t.y = Math.max(t.y, 0.01); t.stun = stun; if (t.chasedBy && t.chasedBy.target === t && !t.carry) t.chasedBy = null; }
function dropCarry(t, ox = 0, oz = 1.6) {
  const e = t.carry; if (!e) return null; t.carry = null; e.state = 'loose'; e.carrier = null; e.mesh.position.set(t.pos.x + ox, 0, t.pos.z + oz);
  if (e.wild) { e.life = Math.max(BREAK_CFG.minDropLife, e.life); e.hop = { from: e.mesh.position.clone(), to: e.mesh.position.clone(), t: 0, r0: e.mesh.rotation.y }; e.noGrab = true; } // orig BreakWildPet.DetachToWorld
  if (t.chasedBy && t.chasedBy.target === t) { const m = t.chasedBy; m.egg = e; m.state = 'fetch'; m.target = null; t.chasedBy = null; }
  return e;
}
function pickEgg(t, e) {
  if (t.carry) return;
  if (e.state === 'nest' && e.nest) { e.nest.egg = null; e.nest.respawn = 22; }
  e.state = 'carried'; e.carrier = t; t.carry = e;
  const mon = zoneRT[e.zone].monster;
  if (mon.egg === e) { mon.egg = null; mon.wake(t, 0.25); } else mon.wake(t);
  if (t.isPlayer) { sfx.grab(); vib(40); toast(e.wild ? `${fullPetName(e.d)}을(를) 잡았어요! 기지로 데려가세요` : `${RARITY[e.d.r].n} 알을 훔쳤어요!`, RARITY[e.d.r].c); S.steals++; if (S.tut <= 1) S.tut = 2; }
}

// ============================================================ break mode (mini mode)
const eggHP = (d) => Math.ceil(PICKS[clamp(Math.round(BREAK_CFG.tierPerZone * d.z), 0, PICKS.length - 1)].dmg * BREAK_HITS[clamp(d.r, 0, BREAK_HITS.length - 1)] * rand(BREAK_CFG.hpVar[0], BREAK_CFG.hpVar[1]));
let hitCd = 0, holdHit = false;
function placeOwnedPet(p) { const i = S.slots.findIndex((c) => !c); if (i >= 0) { const pos = placeAt; placeAt = null; if (pos) SLOT_POS[i] = pos; S.slots[i] = { pet: p, pos: SLOT_POS[i].slice() }; refreshSlot(i); } else S.bag.pets.push(p); const k = idxKey(p); const isNew = !S.index[k]; S.index[k] = 1; return isNew; }
function hitEgg(e) {
  if (hitCd > 0 || player.stun > 0) return; hitCd = 0.28; player.slapT = 0.28;
  if (e.hp === undefined) { e.max = eggHP(e.d); e.hp = e.max; }
  const dmg = PICKS[S.pickLvl].dmg; e.hp -= dmg; sfx.mine(); vib(15);
  popup('-' + fmt(dmg), e.mesh.position.clone().add(new THREE.Vector3(rand(-0.6, 0.6), 2.8, 0)), '#ff5a5a', 0.9);
  e.mesh.userData.inner.scale.setScalar(0.9); setTimeout(() => e.mesh.userData.inner.scale.setScalar(1), 80);
  burst(e.mesh.position.clone().setY(1.2), eggColorOf(e.d), 4, 3);
  
  if (e.hp <= 0) {
    if (e.nest) { e.nest.egg = null; e.nest.respawn = rand(BREAK_CFG.respawn[0], BREAK_CFG.respawn[1]); }
    sfx.hatch(); breakToWild(e); if (e.d.r >= 5 || e.d.m >= 2) hatchVignette(MUT[e.d.m].c || RARITY[e.d.r].c); toast(fullPetName(e.d) + '이(가) 튀어나왔어요! 잡아서 기지로!', RARITY[e.d.r].c); save();
  }
}
// BreakWildPet: pet hops out of the broken egg, can be grabbed (player/bots), monsters fetch it back, despawns after a while
function breakToWild(e) {
  const d = e.d; const p0 = e.mesh.position.clone().setY(0); if (e.nest && e.nest.egg === e) { e.nest.egg = null; e.nest.respawn = rand(BREAK_CFG.respawn[0], BREAK_CFG.respawn[1]); } if (!e.disposed) { e.dispose(); e.disposed = true; }
  shellBurst(p0.clone().setY(1.2), eggColorOf(d)); sfx.crack({ pos: p0, range: 50 });
  const w = new EggObj(d); scene.remove(w.mesh); const pv = makePet(d); w.pv = pv; w.mesh = pv.g; w.mesh.userData.inner = pv.inner || new THREE.Group(); scene.add(w.mesh);
  w.wild = true; w.state = 'loose'; w.zone = d.z; w.life = WILD_LIFE; w.mesh.position.copy(p0);
  w.home = p0.clone(); w.hop = { from: p0.clone().setY(U(0.6)), to: p0.clone(), t: 0, r0: Math.random() * Math.PI * 2 }; w.noGrab = true; // orig BreakWildPet.Spawn: appear 0.6 above the egg, random yaw, HopTo(egg position) in place
  return w;
}
function hatchVignette(c) { const v = document.createElement('div'); Object.assign(v.style, { position: 'fixed', inset: 0, zIndex: 8, pointerEvents: 'none', background: `radial-gradient(ellipse at center, transparent 45%, ${c}cc 100%)`, transition: 'opacity 1.2s', opacity: 1 }); document.body.appendChild(v); requestAnimationFrame(() => requestAnimationFrame(() => (v.style.opacity = 0))); setTimeout(() => v.remove(), 1400); }
// ============================================================ traps / bombs
const traps = [];
function placeTrap(owner, pos) {
  const g = group(box(1.6, 0.2, 1.6, '#6b7385', 0, 0.1, 0), ...[-0.6, -0.2, 0.2, 0.6].map((x) => box(0.15, 0.4, 0.15, '#c0c8d8', x, 0.35, 0.6)), ...[-0.6, -0.2, 0.2, 0.6].map((x) => box(0.15, 0.4, 0.15, '#c0c8d8', x, 0.35, -0.6)), box(0.5, 0.15, 0.5, '#ff3d4d', 0, 0.25, 0));
  g.position.copy(pos).setY(0); scene.add(g); traps.push({ g, owner, pos: pos.clone(), t: Infinity });
}
const bombs = [];
function throwBomb(owner) {
  const g = group(box(0.9, 0.9, 0.9, '#2a2a3a'), box(0.2, 0.4, 0.2, '#c0a070', 0, 0.6, 0)); const f = glow('#ffb020', 1.2); f.position.y = 0.9; g.add(f);
  const dir = new THREE.Vector3(Math.sin(owner.yaw), 0, Math.cos(owner.yaw));
  // orig LeadBombItems.ComputeThrowVelocity: no target -> forward*12 + up*5; nearest hittable within _targetDetectRadius 8 -> vy = max(5, 1.1*sqrt(2g*max(dy,0))), t = (vy+sqrt(vy^2-2g*dy))/g (TryGetFlightTime),
  // lead the target's horizontal velocity by t when moving >= 0.5 (ClampToDetectRadius keeps the aim within 8 of the thrower); g = |gravity| * BombProjectile._extraGravityMultiplier 5
  g.position.copy(owner.pos).setY(2.5); let v = new THREE.Vector3(dir.x * U(12), U(5), dir.z * U(12)); const G = U(9.81 * 5);
  let tgt = null, bd = U(8) * U(8); for (const o of thieves) { if (o === owner || o.stun > 0) continue; const dd = (o.pos.x - owner.pos.x) ** 2 + (o.pos.z - owner.pos.z) ** 2; if (dd <= bd) { bd = dd; tgt = o; } }
  if (tgt) { const dy = (tgt.y || 0) - g.position.y, vy = Math.max(U(5), Math.sqrt(2 * G * Math.max(dy, 0)) * 1.1), disc = vy * vy - 2 * G * dy;
    if (disc >= 0 && (vy + Math.sqrt(disc)) / G > 0.01) { const t = (vy + Math.sqrt(disc)) / G; let ax = tgt.pos.x, az = tgt.pos.z; const tvx = tgt.vx || 0, tvz = tgt.vz || 0;
      if (Math.hypot(tvx, tvz) >= U(0.5)) { let px = ax + tvx * t, pz = az + tvz * t; const R = U(8), sx = ax - owner.pos.x, sz = az - owner.pos.z;
        if ((px - owner.pos.x) ** 2 + (pz - owner.pos.z) ** 2 > R * R) { const c0 = sx * sx + sz * sz - R * R; if (c0 >= 0) { px = ax; pz = az; } else { const qx = px - ax, qz = pz - az, A = qx * qx + qz * qz, Bq = 2 * (qx * sx + qz * sz), s = clamp((Math.sqrt(Math.max(0, Bq * Bq - 4 * A * c0)) - Bq) / (2 * A), 0, 1); px = ax + qx * s; pz = az + qz * s; } }
        ax = px; az = pz; }
      const hx = ax - g.position.x, hz = az - g.position.z; if (hx * hx + hz * hz >= U(0.1) ** 2) v = new THREE.Vector3(hx / t, vy, hz / t); } }
  scene.add(g); bombs.push({ g, v, owner, t: 0 });
}
function explode(pos, owner) {
  sfx.boom(); burst(pos, '#ffb020', 24, 10); burst(pos, '#3a3a3a', 12, 7); if (d2(pos, player.pos) < 30) shake = 0.6;
  for (const t of thieves) if (t !== owner && d2(t.pos, pos) < U(5) + 0.7) { const dx = t.pos.x - pos.x, dz = t.pos.z - pos.z, d = Math.hypot(dx, dz) || 1; launch(t, dx / d, dz / d, 60); if (t.carry) dropCarry(t); }
}
function slap(t) { // original SweepSlapItems
  if (t.slapCd > 0 || t.stun > 0) return; const lv = t.isPlayer ? S.items.slapLv || 0 : t.slapLv || 0; t.slapCd = 1; t.slapT = 0.3; sfx.slap({ pos: t.pos, range: 50 });
  const R = U(lv ? 10 : 7) * 0.5, P = [50, 65, 80][lv];
  setTimeout(() => { if (t.stun > 0) return; const fx = Math.sin(t.yaw), fz = Math.cos(t.yaw); let hitAny = false; const cx = t.pos.x + fx * R, cz = t.pos.z + fz * R;
    for (const o of thieves) { if (o === t || o.stun > 0) continue; if (Math.hypot(o.pos.x - cx, o.pos.z - cz) < R + 0.7) { const dx = o.pos.x - t.pos.x, dz = o.pos.z - t.pos.z, d = Math.hypot(dx, dz) || 1; launch(o, dx / d, dz / d, P); if (o.carry) dropCarry(o); hitAny = true; if (o.isPlayer) toast(`${t.name}에게 맞았어요!`, '#ff9a3d'); } }
    if (hitAny) { sfx.hit({ pos: t.pos, range: 50 }); burst(new THREE.Vector3(cx, 1.6, cz), lv === 2 ? '#7df9ff' : lv === 1 ? '#ffd23f' : '#ffffff', 10, 5); } }, 300);
}

// ============================================================ player base: cage slots
const slotViews = SLOT_POS.map(([x, z], i) => {
  const g = new THREE.Group(); g.position.set(x, 0.5, z); world.add(g);
  const lab = makeLabel(320, 120); lab.position.y = 3.6; lab.scale.set(4.4, 1.65, 1); g.add(lab);
  const lock = makeLabel(256, 70); lock.position.y = 1.0; lock.scale.set(3.2, 0.87, 1); g.add(lock);
  return { g, lab, lock, obj: null, key: null };
});
function refreshSlot(i) {
  const v = slotViews[i]; const c = i < S.slots.length ? S.slots[i] : undefined;
  const key = c === undefined ? 'L' : !c ? 'E' : c.egg ? 'egg' + JSON.stringify(c.egg) : 'pet' + JSON.stringify(c.pet);
  v.lock.visible = false; v.lock.userData.set([{ t: c === undefined ? '🔒' : '', s: 44 }]);
  { const sp = c && c.pos ? c.pos : SLOT_POS[i]; if (c && c.pos) SLOT_POS[i] = c.pos; v.g.position.set(sp[0], 0.5, sp[1]); }
  if (v.key === key) return; v.key = key;
  if (v.obj) { v.g.remove(v.obj.g); v.obj = null; }
  v.lab.visible = !!c;
  if (c && c.egg) { const m = makeEgg(c.egg); m.userData.slot = i; m.traverse((o) => (o.userData.slot = i)); v.g.add(m); v.obj = { g: m, egg: true }; }
  if (c && c.pet) { const p = makePet(c.pet); p.ownedByLoop = true; v.g.add(p.g); v.obj = p; p.g.rotation.y = Math.PI; }
}
const refreshSlots = () => SLOT_POS.forEach((_, i) => refreshSlot(i));
refreshSlots();
function placeOwnedEgg(d) {
  const i = S.slots.findIndex((c) => !c); const pos = placeAt; placeAt = null;
  if (i < 0) { S.bag.eggs.push(d); toast('케이지가 가득 찼어요! 가방에 넣었어요', '#ffb52e'); return -1; }
  const first = S.tut <= 2 && !S.hatchedAny; const tt = first ? 3 : hatchTime(d);
  if (pos) SLOT_POS[i] = pos; S.slots[i] = { egg: d, left: tt, total: tt, pos: SLOT_POS[i].slice() }; refreshSlot(i); return i;
}
function openEgg(i) {
  const c = S.slots[i]; if (!c || !c.egg || c.left > 0) return;
  const p = c.egg; S.slots[i] = { pet: p, pos: c.pos }; const k = idxKey(p); const isNew = !S.index[k]; S.index[k] = 1; S.hatchedAny = true;
  refreshSlot(i); { const v = slotViews[i]; if (v.obj) { v.obj.g.scale.setScalar(0.2); v.popT = 0; } } if (EX) EX.sayHatch(i); sfx.crack(); sfx.hatch(); vib(80); confetti(new THREE.Vector3(SLOT_POS[i][0], 2, SLOT_POS[i][1])); shellBurst(new THREE.Vector3(SLOT_POS[i][0], 1.4, SLOT_POS[i][1]), eggColorOf(p)); burst(new THREE.Vector3(SLOT_POS[i][0], 1.5, SLOT_POS[i][1]), RARITY[p.r].c, 22, 7);
  showReveal(p, isNew); if (S.tut <= 4) S.tut = 5; save();
}
function equipBest() {
  const all = [...S.bag.pets]; S.slots.forEach((c, i) => { if (c && c.pet) { all.push(c.pet); S.slots[i] = null; } });
  all.sort((a, b) => income(b) - income(a)); let k = 0;
  S.slots.forEach((c, i) => { if (!c && k < all.length) S.slots[i] = { pet: all[k++] }; });
  S.bag.pets = all.slice(k); refreshSlots(); renderPanels(); save();
}

// ============================================================ UI helpers
function toast(msg, color = '#fff') { const el = document.createElement('div'); el.className = 'tst'; el.textContent = msg; el.style.color = color; $('toast').appendChild(el); setTimeout(() => el.remove(), 2800); while ($('toast').children.length > 3) $('toast').firstChild.remove(); }
let noticeT = 0; function notice(msg, color = '#fff') { $('notice').textContent = msg; $('notice').style.color = color; noticeT = 6; }
let ribT = 0; function ribbon(t, sub, col = '') { $('ribT').textContent = t; $('ribS').innerHTML = sub; $('ribT').style.background = col; $('ribbon').classList.add('on'); ribT = 2.6; }
let paused = true;
function openModal(id) { document.querySelectorAll('.modal').forEach((m) => m.classList.remove('show')); $(id).classList.add('show'); renderPanels(); }
function closeModals() { document.querySelectorAll('.modal').forEach((m) => m.classList.remove('show')); }
const anyModal = () => !!document.querySelector('.modal.show, .exm.show') || $('reveal').classList.contains('show');
document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', closeModals));
document.addEventListener('pointerdown', (e) => { if (e.target.closest && e.target.closest('.b, .tile, .tab, .slot, #jump, .ctx, .x')) { ensureAudio(); sfx.click({ vol: 0.5 }); } }, true);
$('bShop').onclick = () => openModal('mShop'); $('bBag').onclick = () => openModal('mBag'); $('bIdx').onclick = () => { S.seenIdx = Object.keys(S.index).length; openModal('mIdx'); };
$('bEggs').onclick = () => openModal('mEggs'); $('bPets').onclick = () => openModal('mPets'); $('bDaily').onclick = () => openModal('mDaily'); $('bSet').onclick = () => openModal('mSet');
$('sndBtn').onclick = () => { S.sound = !S.sound; AUD.applyToggles(); renderPanels(); };
$('musBtn').onclick = () => { S.music = !S.music; AUD.applyToggles(); renderPanels(); };
$('gfxBtn').onclick = () => { S.gfx = S.gfx ? 0 : 1; save(); location.reload(); };
$('resetBtn').onclick = () => { if (confirm('정말 처음부터 다시 할까요?')) { noSave = true; localStorage.removeItem(KEY); location.reload(); } };
$('openAll').onclick = () => { S.slots.forEach((c, i) => { if (c && c.egg && c.left <= 0) openEgg(i); }); renderPanels(); };
$('equipBest').onclick = () => { equipBest(); toast('가장 좋은 펫을 장착했어요!', '#7dff7d'); };

let shopTab = 'speed';
function renderPanels() {
  $('sndBtn').textContent = S.sound ? '켜짐' : '꺼짐'; $('musBtn').textContent = S.music ? '켜짐' : '꺼짐'; $('gfxBtn').textContent = S.gfx ? '높음' : '낮음';
  // shop
  const tabs = [['speed', '속도'], ['skin', '스킨'], ['trail', '트레일'], ['troll', '트롤'], ['pick', '곡괭이'], ['base', '기지']];
  $('shopTabs').innerHTML = tabs.map(([k, n]) => `<div class="tab ${shopTab === k ? 'on' : ''}" data-tab="${k}">${n}</div>`).join('');
  $('shopTabs').querySelectorAll('[data-tab]').forEach((el) => (el.onclick = () => { shopTab = el.dataset.tab; renderPanels(); }));
  let h = '';
  const shopRow = (it) => { const own = it.cat === 'skin' ? S.skinOwned.includes(it.id) : it.cat === 'speed' ? (S.gearOwned || []).includes(it.id) : false; const eq = it.cat === 'skin' ? S.skin === it.id : S.gear === it.id; const cd = Math.max(0, 30 - (Date.now() - ((S.rewardAt || {})[it.id] || 0)) / 1000);
    const right = it.cat === 'troll' ? (cd > 0 ? `<button class="b gy" disabled>${Math.ceil(cd)}s</button>` : `<button class="b" data-buy="si_${it.id}">무료 받기</button>`) : own ? (eq ? '<button class="b gy" disabled>장착중</button>' : `<button class="b bl" data-buy="se_${it.id}">장착</button>`) : it.reward ? `<button class="b" data-buy="si_${it.id}">무료 받기</button>` : `<button class="b" data-buy="si_${it.id}" ${S.money < it.cost ? 'disabled' : ''}>$${fmt(it.cost)}</button>`;
    return row(it.cat === 'troll' ? (it.id === 'bomb' ? ICONS.bomb : ICONS.glove) : it.cat === 'skin' ? ICONS.star : ICONS.shoe, it.n, it.pct ? `이동 속도 +${it.pct}%` : it.d + (it.id === 'bomb' ? ` (보유 ${S.items.bomb})` : ''), right); };
  if (shopTab === 'speed') SHOP_ITEMS.filter((x) => x.cat === 'speed').forEach((it) => (h += shopRow(it)));
  if (shopTab === 'skin') SHOP_ITEMS.filter((x) => x.cat === 'skin').forEach((it) => (h += shopRow(it)));
  if (shopTab === 'pick') PICKS.forEach((p, i) => { h += row(ICONS.pick, p.n, '알 깨기 데미지 ' + fmt(p.dmg), i <= S.pickLvl ? '<button class="b gy" disabled>보유</button>' : i === S.pickLvl + 1 ? `<button class="b" data-buy="pk` + i + `" ` + (S.money < p.cost ? 'disabled' : '') + `>$` + fmt(p.cost) + '</button>' : '<button class="b gy" disabled>잠김</button>'); });
  if (shopTab === 'trail') TRAILS.forEach((t, i) => { const own = S.trailOwned.includes(i); h += row(`<span style="color:${t.c === 'rainbow' ? '#ff66cc' : t.c}">✦</span>`, t.n, t.mult > 1 ? `속도 x${t.mult}` : '기본 트레일', own ? (S.trail === i ? '<button class="b gy" disabled>장착중</button>' : `<button class="b bl" data-buy="te${i}">장착</button>`) : `<button class="b" data-buy="tr${i}" ${S.money < t.cost ? 'disabled' : ''}>$${fmt(t.cost)}</button>`); });
  if (shopTab === 'troll') { SHOP_ITEMS.filter((x) => x.cat === 'troll').forEach((it) => (h += shopRow(it))); h += row(ICONS.trap, '스턴 트랩', `판마다 ${COMBAT.trapsPerSession}개 지급 (남은 ${S.items.trap}개)`, ''); }
  if (shopTab === 'base') { const n = TREAD[S.tread + 1], c = CAGE[S.cage + 1]; h += row(ICONS.tread, `러닝머신 Lv.${S.tread + 1}`, `걸음당 +${fmt(TREAD[S.tread].step)}${n ? ' → +' + fmt(n.step) : ''}`, n ? `<button class="b" data-buy="tread" ${S.money < n.cost ? 'disabled' : ''}>$${fmt(n.cost)}</button>` : '<button class="b gy" disabled>MAX</button>'); h += row(ICONS.cage, `케이지 ${CAGE[S.cage].slots}칸`, c ? `${c.slots}칸으로 확장` : '최대', c ? `<button class="b" data-buy="cage" ${S.money < c.cost ? 'disabled' : ''}>$${fmt(c.cost)}</button>` : '<button class="b gy" disabled>MAX</button>'); }
  $('shopBody').innerHTML = h; $('shopBody').querySelectorAll('[data-buy]').forEach((b) => (b.onclick = () => buy(b.dataset.buy)));
  // eggs
  let eh = ''; S.slots.forEach((c, i) => { if (c && c.egg) { const p = clamp(1 - c.left / c.total, 0, 1); eh += row(ICONS.egg, eggName(c.egg), `[${RARITY[c.egg.r].n}] 예상 +$${fmt(income(c.egg))}/s`, c.left <= 0 ? `<button class="b" data-open="${i}">열기</button>` : `<button class="b or" data-skip="${i}">바로 부화 $${fmt(skipCost(c))}</button>`, `<div class="pbar"><i style="width:${p * 100}%"></i><b>${c.left <= 0 ? '준비 완료!' : fmtT(c.left)}</b></div>`); } });
  S.bag.eggs.forEach((e, i) => (eh += row(ICONS.egg, eggName(e), '가방에 있음 · 케이지 빈칸이 필요해요', `<button class="b bl" data-eplace="${i}">놓기</button>`)));
  $('eggsBody').innerHTML = eh || '<div style="text-align:center;padding:20px;color:#8a8fb0">성장 중인 알이 없어요. 몬스터 둥지에서 훔쳐오세요!</div>';
  $('eggsBody').querySelectorAll('[data-open]').forEach((b) => (b.onclick = () => { openEgg(+b.dataset.open); }));
  $('eggsBody').querySelectorAll('[data-skip]').forEach((b) => (b.onclick = () => { const c = S.slots[+b.dataset.skip]; const k = skipCost(c); if (S.money < k) return sfx.no(); S.money -= k; c.left = 0; renderPanels(); }));
  $('eggsBody').querySelectorAll('[data-eplace]').forEach((b) => (b.onclick = () => { const i = S.slots.findIndex((c) => !c); if (i < 0) return toast('빈 칸이 없어요', '#ffb52e'); const d = S.bag.eggs.splice(+b.dataset.eplace, 1)[0]; placeOwnedEgg(d); renderPanels(); }));
  // pets
  let ph = `<div class="ds" style="margin-bottom:8px;font-size:15px">총 수입 <b style="color:#1f9a4f">+$${fmt(totalIncome())}/s</b> · 케이지 ${S.slots.filter(Boolean).length}/${S.slots.length}</div>`;
  S.slots.forEach((c, i) => { if (c && c.pet) ph += row(petIcon(c.pet), fullPetName(c.pet), `[${RARITY[c.pet.r].n}] +$${fmt(income(c.pet))}/s · 케이지`, `<button class="b bl" data-unequip="${i}">가방으로</button> <button class="b rd" data-sell="s${i}">판매 $${fmt(income(c.pet) * 60)}</button>`); });
  S.bag.pets.forEach((p, i) => (ph += row(petIcon(p), fullPetName(p), `[${RARITY[p.r].n}] +$${fmt(income(p))}/s · 가방`, `<button class="b" data-equip="${i}">장착</button> <button class="b rd" data-sell="b${i}">판매 $${fmt(income(p) * 60)}</button>`)));
  $('petsBody').innerHTML = ph;
  $('petsBody').querySelectorAll('[data-unequip]').forEach((b) => (b.onclick = () => { const i = +b.dataset.unequip; S.bag.pets.push(S.slots[i].pet); S.slots[i] = null; refreshSlot(i); renderPanels(); }));
  $('petsBody').querySelectorAll('[data-equip]').forEach((b) => (b.onclick = () => { const i = S.slots.findIndex((c) => !c); if (i < 0) return toast('빈 칸이 없어요', '#ffb52e'); S.slots[i] = { pet: S.bag.pets.splice(+b.dataset.equip, 1)[0] }; refreshSlot(i); renderPanels(); }));
  $('petsBody').querySelectorAll('[data-sell]').forEach((b) => (b.onclick = () => { const k = b.dataset.sell; let p; if (k[0] === 's') { const i = +k.slice(1); p = S.slots[i].pet; S.slots[i] = null; refreshSlot(i); } else p = S.bag.pets.splice(+k.slice(1), 1)[0]; S.money += income(p) * 60; sfx.buy(); renderPanels(); }));
  // bag
  let bh = `<div class="ztitle">아이템</div>` + row(ICONS.glove, '슬랩', S.items.slapLv === 2 ? '번개 슬랩' : S.items.slapLv === 1 ? '황금 슬랩' : '기본 슬랩', '') + row(ICONS.trap, '스턴 트랩', `${S.items.trap}개`, '') + row(ICONS.bomb, '넉백 폭탄', `${S.items.bomb}개`, '');
  bh += `<div class="ztitle">알 (${S.bag.eggs.length})</div>` + (S.bag.eggs.map((e) => row(ICONS.egg, eggName(e), `[${RARITY[e.r].n}]`, '')).join('') || '<div class="ds">없음</div>');
  bh += `<div class="ztitle">펫 (${S.bag.pets.length})</div>` + (S.bag.pets.map((p) => row(petIcon(p), fullPetName(p), `[${RARITY[p.r].n}] +$${fmt(income(p))}/s`, '')).join('') || '<div class="ds">없음</div>');
  $('bagBody').innerHTML = bh;
  // index
  let ih = '', found = 0; const card = (ok, emo, n, r, sub) => `<div class="card ${ok ? '' : 'no'}"><div style="font-size:26px">${ok ? emo : '❔'}</div><div style="${ok ? 'color:' + RARITY[r].c + ';text-shadow:0 1px 0 #0004' : ''}">${ok ? n : '???'}</div><div style="font-size:11px;opacity:.8">${RARITY[r].n}${sub || ''}</div></div>`;
  ZONES.forEach((q, zi) => { ih += `<div class="ztitle">${q.name} <span style="font-size:13px;opacity:.7">추천 속도 ${fmt(q.rec)}</span></div><div class="grid">`; q.eggs.forEach((e, p) => { const ok = S.index[zi + '-' + p]; if (ok) found++; ih += card(ok, e.emo, e.n, e.r, ' · $' + fmt(e.b) + '/s'); }); ih += '</div>'; });
  ih += `<div class="ztitle">드래곤 이벤트</div><div class="grid">` + DRAGONS.map((d, k) => { const ok = S.index['d-' + k]; if (ok) found++; return card(ok, '🐲', d.n, d.r, ''); }).join('') + '</div>';
  $('idxBody').innerHTML = ih; $('idxC').textContent = `${found}/${ZONES.length * 8 + DRAGONS.length}`;
  // daily
  const can = S.daily.last !== today(); const di = S.daily.n % DAILY.length;
  $('dailyBody').innerHTML = DAILY.map((d, i) => `<div class="day ${i < di || (i === di && !can) ? 'got' : ''} ${i === di && can ? 'today' : ''}"><div>${i + 1}일</div><div class="de" style="height:40px;padding:2px 10px">${ICONS[{ cash: 'cash', speedBoost: 'shoe', hatchBoost: 'star', egg: 'egg', item: 'glove' }[d.t]]}</div><div>${d.n}<br><span style="font-size:11px">${d.s}</span></div></div>`).join('');
  $('dailyClaim').disabled = !can; $('dailyClaim').textContent = can ? '받기' : '내일 다시 와요';
  // dragon
  const need = dragonNeed(); const all = [...S.slots.map((c, i) => c && c.pet ? { p: c.pet, k: 's' + i } : null).filter(Boolean), ...S.bag.pets.map((p, i) => ({ p, k: 'b' + i }))];
  $('dragonBody').innerHTML = `<div style="text-align:center;font-size:16px">펫을 먹이면 포인트가 쌓여요. 가득 차면 <b>드래곤 알</b>(수입 x1.5)을 받아요!<br><span style="color:#1f9a8a">이벤트 종료까지 ${fmtT(dragonSeason() / 1000).replace(/^(\d+)m.*/, (m0, mm) => (mm >= 1440 ? Math.floor(mm / 1440) + '일 ' : '') + (Math.floor(mm / 60) % 24) + '시간')} · Lv.${S.dragon.lvl} · 5번째 알 신화 확정 · 10번째 알 코스믹 확정</span></div><div class="pbar" style="height:30px;margin:10px 0"><i style="width:${(S.dragon.pts / need) * 100}%;background:linear-gradient(#7dffe0,#1fc0a0)"></i><b style="line-height:24px">${fmt(S.dragon.pts)} / ${fmt(need)}</b></div>` +
    (all.map(({ p, k }) => row(petIcon(p), fullPetName(p), `+${fmt(feedPts(p))} 포인트`, `<button class="b" data-feed="${k}">먹이기</button>`)).join('') || '<div class="ds" style="text-align:center">먹일 펫이 없어요</div>');
  $('dragonBody').querySelectorAll('[data-feed]').forEach((b) => (b.onclick = () => feedDragon(b.dataset.feed)));
}
function row(icon, name, desc, right, extra = '') { return `<div class="row"><div class="ic">${icon}</div><div class="gr"><div class="nm">${name}</div><div class="ds">${desc}</div>${extra}</div><div style="display:flex;gap:6px">${right}</div></div>`; }
function petIcon(p) { return EGG(p).emo || '🐾'; }
function petIconOld(p) { const k = ['🐭', '🐰', '🐌', '🐻', '🦊', '🦌', '🧚', '🐉', '🐢', '🐲']; const z = [['🐭', '🐰', '🐌', '🐻', '🦊', '🦌', '🧚', '🌿', '🐢', '🐲'], ['🐥', '🦀', '🐸', '🦦', '🐟', '🐴', '🧜', '🐍', '🐢', '🌊'], ['🐭', '🦔', '🦎', '🦊', '🐫', '🦂', '🐱', '🪲', '🐉', '☀️'], ['🪨', '🦎', '🐷', '🦊', '🦀', '🐤', '🗿', '🐺', '🐉', '👑'], ['🐹', '🐰', '🐋', '🪼', '🐱', '🐙', '🐶', '🌑', '🦒', '🐲']]; return (z[p.z] || k)[p.r]; }
const eggColorOf = (e) => (e.m === 1 ? MUT[1].c : e.m === 2 ? MUT[2].c : RARITY[e.r].c);
const skipCost = (c) => Math.ceil(Math.max(50, income(c.egg) * c.left * 0.6));
const DRAGON_DAYS = DRAGON_CFG.days; const dragonNeed = () => Math.min(Math.floor(DRAGON_CFG.base * Math.pow(DRAGON_CFG.growth, S.dragon.lvl)), DRAGON_CFG.cap);
function dragonSeason() { if (!S.dragon.start || Date.now() - S.dragon.start > DRAGON_DAYS * 864e5) { S.dragon = { pts: 0, lvl: 0, start: Date.now() }; } return S.dragon.start + DRAGON_DAYS * 864e5 - Date.now(); }
const feedPts = (p) => { const top = ZONES.reduce((a, q, i) => (effStat() >= q.rec ? i : a), 0); const lag = top - p.z; return Math.max(1, Math.floor(DRAGON_CFG.rarityPts[p.r] * DRAGON_CFG.sizeMult[p.s] * (lag >= DRAGON_CFG.lowerFar ? DRAGON_CFG.multFar : lag >= DRAGON_CFG.lowerMid ? DRAGON_CFG.multMid : 1))); };
function feedDragon(k) {
  let p; if (k[0] === 's') { const i = +k.slice(1); p = S.slots[i].pet; S.slots[i] = null; refreshSlot(i); } else p = S.bag.pets.splice(+k.slice(1), 1)[0];
  S.dragon.pts += feedPts(p); sfx.place();
  while (S.dragon.pts >= dragonNeed()) { S.dragon.pts -= dragonNeed(); S.dragon.lvl++; const gr = DRAGON_CFG.guaranteed[S.dragon.lvl]; const k = gr !== undefined ? DRAGONS.findIndex((x) => x.r === gr) : wpick(DRAGONS.map((x) => x.w)); const r = DRAGONS[k].r; const d = { z: 0, p: 0, dragon: k, r, s: wpick(RARITY[r].sz), m: 0 }; placeOwnedEgg(d); toast(`🐉 ${DRAGONS[k].n} 알을 받았어요!`, RARITY[r].c); sfx.hatch(); }
  renderPanels(); save();
}
function buy(k) {
  const pay = (c) => { if (S.money < c) { sfx.no(); return false; } S.money -= c; sfx.buy(); return true; };
  if (k.startsWith('si_') || k.startsWith('se_')) { const it = SHOP_ITEMS.find((x) => x.id === k.slice(3)); if (!it) return; S.rewardAt = S.rewardAt || {}; S.gearOwned = S.gearOwned || [];
    if (k.startsWith('si_') && it.cat === 'troll') { if (Date.now() - (S.rewardAt[it.id] || 0) < 30e3) return sfx.no(); S.rewardAt[it.id] = Date.now(); if (it.id === 'bomb') S.items.bomb += 1; else { S.items.slapLv = Math.max(S.items.slapLv || 0, it.id === 'slapThunder' ? 2 : 1); S.items.glove2 = 1; } toast(it.n + ' 획득!', '#7dff7d'); sfx.buy(); buildHotbar(); }
    else if (k.startsWith('si_')) { if (!it.reward && !pay(it.cost)) return; if (it.cat === 'skin') { S.skinOwned.push(it.id); S.skin = it.id; addAccessory(player.av, it.acc); } else { S.gearOwned.push(it.id); S.gear = it.id; } toast(it.n + ' 장착! 이동 속도 +' + it.pct + '%', '#7dff7d'); }
    else { if (it.cat === 'skin') { S.skin = it.id; addAccessory(player.av, it.acc); } else S.gear = it.id; } }
  else if (k.startsWith('tr')) { const i = +k.slice(2); if (pay(TRAILS[i].cost)) { S.trailOwned.push(i); S.trail = i; toast(`${TRAILS[i].n} 트레일 장착!`, '#7dff7d'); } }
  else if (k.startsWith('te')) { S.trail = +k.slice(2); }
  else if (k.startsWith('kb_')) { const sk = SKINS.find((x) => x.id === k.slice(3)); if (pay(sk.cost)) { S.skinOwned.push(sk.id); S.skin = sk.id; addAccessory(player.av, sk.id); toast(sk.n + ' 장착!', '#7dff7d'); } }
  else if (k.startsWith('ke_')) { S.skin = k.slice(3); addAccessory(player.av, S.skin); }
  else if (k.startsWith('pk')) { const i = +k.slice(2); if (pay(PICKS[i].cost)) { S.pickLvl = i; toast(PICKS[i].n + ' 획득!', '#7dff7d'); buildHotbar(); } }
  else if (k.startsWith('it_')) { const id = k.slice(3); const t = TROLL.find((x) => x.id === id); if (pay(t.cost)) { if (id === 'glove2') S.items.glove2 = 1; else S.items[id] += 3; } buildHotbar(); }
  else if (k === 'tread') upgrade('tread', false);
  else if (k === 'cage') upgrade('cage', false);
  renderPanels(); save();
}
function upgrade(kind, free) {
  if (kind === 'tread') { const n = TREAD[S.tread + 1]; if (!n) return; if (free) { if (Date.now() - S.freeTread < 15 * 60e3) return sfx.no(); S.freeTread = Date.now(); } else { if (S.money < n.cost) { sfx.no(); return toast('돈이 부족해요', '#ff6b6b'); } S.money -= n.cost; } S.tread++; rebuildTread(); toast(`러닝머신 레벨 ${S.tread + 1}!`, '#7dff7d'); sfx.levelup(); burst(TREAD_POS.clone().setY(2), '#ffd23f', 20, 6); }
  else { const n = CAGE[S.cage + 1]; if (!n) return; if (free) { if (Date.now() - S.freeCage < 20 * 60e3) return sfx.no(); S.freeCage = Date.now(); } else { if (S.money < n.cost) { sfx.no(); return toast('돈이 부족해요', '#ff6b6b'); } S.money -= n.cost; } S.cage++; while (S.slots.length < n.slots) S.slots.push(null); rebuildMyPen(); refreshSlots(); toast(`케이지 ${n.slots}칸!`, '#7dff7d'); }
  sfx.buy(); refreshBoards(); save();
}
$('dailyClaim').onclick = () => {
  if (S.daily.last === today()) return; const d = DAILY[S.daily.n % DAILY.length]; S.daily.last = today(); S.daily.n++;
  const bz = Math.max(0, ZONES.reduce((a, q, i) => (effStat() >= q.rec ? i : a), 0));
  if (d.t === 'cash') S.money += totalIncome() * d.min * 60; if (d.t === 'speedBoost') S.sBoost = { v: d.v, until: Date.now() + d.dur * 60e3 }; if (d.t === 'hatchBoost') { S.ex.hatchBoostUntil = Date.now() + d.dur * 60e3; S.ex.hatchMulV = d.v; }
  if (d.t === 'egg') { const cz = Math.max(0, zoneAt(player.pos.z) >= 0 ? zoneAt(player.pos.z) : bz); let zi = cz; for (let k = 0; k < 24; k++) { const o = k === 0 ? 0 : (k % 2 ? -1 : 1) * Math.ceil(k / 2); const z2 = cz + o; if (z2 >= 0 && z2 < ZONES.length && ZONES[z2].eggs.some((e) => e.r === d.r)) { zi = z2; break; } } placeOwnedEgg(rollEgg(zi, { minR: d.r, ...(d.m !== undefined ? { m: d.m } : {}) })); } if (d.t === 'item') { S.items.slapLv = Math.max(S.items.slapLv || 0, d.id === 'slapThunder' ? 2 : 1); S.items.glove2 = 1; }
  sfx.hatch(); toast('출석 보상을 받았어요!', '#ffe14d'); renderPanels(); save();
};
// offers
function showOffer() {
  const a = Math.min(BONUS_SPEED.max, BONUS_SPEED.base + BONUS_SPEED.step * (S.bonusN || 0)), b = Math.max(150000, Math.floor(S.speed * 2)); const cost = Math.max(20000, Math.floor(totalIncome() * 600));
  $('ofA').textContent = `+${fmt(a)} 속도`; $('ofB').textContent = `+${fmt(b)} 속도`; $('ofBuy').textContent = `$${fmt(cost)}`; $('ofBuy').disabled = S.money < cost;
  $('ofFree').onclick = () => { S.speed += a; S.bonusN = (S.bonusN || 0) + 1; S.offerAt = Date.now(); toast(`속도 +${fmt(a)}!`, '#7dd3ff'); sfx.buy(); closeModals(); save(); };
  $('ofBuy').onclick = () => { if (S.money < cost) return sfx.no(); S.money -= cost; S.speed += b; toast(`속도 +${fmt(b)}!`, '#7dd3ff'); sfx.buy(); closeModals(); save(); };
  openModal('mOffer');
}

// ============================================================ reveal
const revR = new THREE.WebGLRenderer({ canvas: $('revCanvas'), alpha: true, antialias: true }); revR.outputColorSpace = THREE.SRGBColorSpace;
const revScene = new THREE.Scene(); revScene.add(new THREE.HemisphereLight('#ffffff', '#8888aa', 1.6)); const rl = new THREE.DirectionalLight('#ffffff', 1.4); rl.position.set(3, 5, 6); revScene.add(rl);
revR.setSize(320, 320, false);
const revCam = new THREE.PerspectiveCamera(35, 1, 0.1, 100); revCam.position.set(0, 2.6, 9.5); revCam.lookAt(0, 1.1, 0);
let revObj = null, revT = 0, revPet = null;
function showReveal(p, isNew) {
  if (revObj) revScene.remove(revObj); revPet = makePet(p); revPet.ownedByLoop = true; revObj = revPet.g; revPet.nextDance = 0.3; revObj.scale.multiplyScalar(1.5 / SIZE[p.s].scale); revScene.add(revObj); revT = 0;
  $('revName').textContent = fullPetName(p); $('revName').style.color = MUT[p.m].c || RARITY[p.r].c;
  $('revSub').innerHTML = `${RARITY[p.r].n} · +$${fmt(income(p))}/s${isNew ? ' · <span style="color:#ffe14d">NEW!</span>' : ''}`;
  $('rays').style.background = `repeating-conic-gradient(${RARITY[p.r].c}55 0 10deg, transparent 10deg 20deg)`;
  $('reveal').classList.add('show'); sfx.reveal();
}
$('reveal').onclick = () => { $('reveal').classList.remove('show'); renderPanels(); };

// ============================================================ svg icons into HUD
{
  const put = (sel, n) => document.querySelectorAll(sel).forEach((el) => (el.innerHTML = ICONS[n]));
  put('#bSet .em', 'gear'); put('#bShop .em', 'shop'); put('#bDaily .em', 'gift'); put('#bMode .em', 'star'); $('miSteal').innerHTML = ICONS.hand; $('miBreak').innerHTML = ICONS.pick; $('miJump').innerHTML = ICONS.jump.replace(/#fff/g, '#35c46a'); $('miTower').innerHTML = ICONS.star; $('miFood').innerHTML = ICONS.egg; $('miPet').innerHTML = ICONS.bunny; document.querySelector('#mMode .ph .em').innerHTML = ICONS.star; put('#bBag .em', 'bag'); put('#bIdx .em', 'book'); put('#bEggs .em', 'egg'); put('#bPets .em', 'bunny');
  const bis = document.querySelectorAll('.bar .bi'); bis[0].innerHTML = ICONS.cash; bis[1].innerHTML = ICONS.shoe;
  $('jump').innerHTML = ICONS.jump; document.querySelector('#ctxFly .cb').innerHTML = ICONS.carpet;
  const ph = { mShop: 'shop', mEggs: 'egg', mPets: 'bunny', mBag: 'bag', mIdx: 'book', mDaily: 'gift', mDragon: 'dragon', mSet: 'gear', mOffer: 'shoe', mOff: 'moon', mIntro: 'egg' };
  for (const [id, n] of Object.entries(ph)) { const e = document.querySelector('#' + id + ' .ph .em'); if (e) e.innerHTML = ICONS[n]; }
}
let lastPh = null, lastCtx = null;
function setMode(m) {
  const wasArena = MODES && MODES.isArena(); if (MODES) MODES.drop(); if (player.carry && !player.carry.arena) dropCarry(player); const wasBreak = S.mode === 'break'; S.mode = m; closeModals(); onTread = false;
  if (wasBreak !== (m === 'break')) { swapProfile(m === 'break'); applyMap(m === 'break'); S.slots.forEach((c, i) => { if (c && c.pos) SLOT_POS[i] = c.pos; }); rebuildTread(); rebuildMyPen(); refreshSlots(); refreshBoards(); renderPanels(); }
  applyNestMode();
  if (MODES && MODES.isArena()) { MODES.enter(m); buildHotbar(); save(); return; }
  if (wasArena) { player.pos.set(0, 0, 0); player.y = 0; }
  ribbon(m === 'break' ? '알 깨기 모드' : '알 훔치기 모드', m === 'break' ? '둥지의 알을 곡괭이로 깨서 펫을 얻으세요! 너무 시끄러우면 몬스터가 깨요' : '알을 훔쳐 기지로 도망치세요!', m === 'break' ? '#ff8a1f' : '');
  buildHotbar(); save();
}
$('bMode').onclick = () => openModal('mMode');
$('modeSteal').onclick = () => setMode('steal'); $('modeBreak').onclick = () => setMode('break'); $('modeJump').onclick = () => setMode('jump'); $('modeTower').onclick = () => setMode('tower'); $('modePet').onclick = () => setMode('pet'); $('modeFood').onclick = () => setMode('food');
// ============================================================ hotbar
let selSlot = 0;
function buildHotbar() {
  const it = [[ICONS.glove, '', 'slap'], [S.items.trap ? ICONS.trap : '', S.items.trap || '', 'trap'], [S.items.bomb ? ICONS.bomb : '', S.items.bomb || '', 'bomb'], [S.mode === 'break' ? ICONS.pick : '', '', 'pick'], ['', '', '']];
  $('hotbar').innerHTML = it.map(([e, c, k], i) => `<div class="slot pe ${i === selSlot ? 'sel' : ''}" data-hb="${i}" data-k="${k}"><span class="key o2">${i + 1}</span>${e}<span class="cnt o2">${c}</span></div>`).join('');
  $('hotbar').querySelectorAll('[data-hb]').forEach((el) => el.addEventListener('pointerdown', (ev) => { ev.stopPropagation(); useHot(+el.dataset.hb); }));
}
function useHot(i) {
  selSlot = i; const k = ['slap', 'trap', 'bomb'][i];
  if (k === 'slap') { slap(player); if (MODES && S.mode === 'pet') MODES.onSlap(); }
  if (k === 'trap' && S.items.trap > 0) { const tp = player.pos.clone().add(new THREE.Vector3(Math.sin(player.yaw) * U(3), 0, Math.cos(player.yaw) * U(3))); if (player.safe() || tp.z < W0) toast('안전 구역엔 트랩을 놓을 수 없어요', '#ffb52e'); else if (traps.some((x) => x.t > 0 && d2(x.pos, tp) < U(1.5))) toast('다른 트랩과 너무 가까워요', '#ffb52e'); else { placeTrap(player, tp); S.items.trap--; sfx.place(); } }
  if (k === 'bomb' && S.items.bomb > 0 && !(player.bombCd > performance.now())) { player.bombCd = performance.now() + 3000; throwBomb(player); S.items.bomb--; sfx.jump(); }
  if (i === 3 && S.mode === 'break' && nearEgg) hitEgg(nearEgg);
  buildHotbar();
}
buildHotbar();

// ============================================================ input
const keys = {};
addEventListener('keydown', (e) => {
  if (e.repeat) return; keys[e.code] = true; if (paused || anyModal()) { if (e.code === 'Escape') { closeModals(); $('reveal').classList.remove('show'); } return; }
  if (e.code === 'Space') { jump(); e.preventDefault(); }
  if (e.code === 'KeyE') { action(); holdHit = true; } if (e.code === 'KeyR') toggleFly(); if (e.code === 'KeyQ') drop(); if (e.code === 'KeyF') useHot(0);
  if (/Digit[1-5]/.test(e.code)) useHot(+e.code.slice(5) - 1);
});
addEventListener('keyup', (e) => { keys[e.code] = false; if (e.code === 'KeyE') holdHit = false; });
const joy = { id: null, x: 0, y: 0 }; const cam = { yaw: 0, id: null, lx: 0, ly: 0, pitch: LAYOUT.cam.pitchDeg * Math.PI / 180 };
const joyEl = $('joy'), knob = $('knob');
let tapStart = null;
renderer.domElement.addEventListener('contextmenu', (e) => e.preventDefault());
renderer.domElement.addEventListener('pointerdown', (e) => {
  ensureAudio(); tapStart = { x: e.clientX, y: e.clientY, t: performance.now() };
  const r = joyEl.getBoundingClientRect(); const jc = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  const inJoy = e.pointerType === 'mouse' ? Math.hypot(e.clientX - jc.x, e.clientY - jc.y) < r.width * 0.75 : e.clientX < innerWidth * 0.45 && e.clientY > innerHeight * 0.4;
  if (joy.id === null && inJoy) { joy.id = e.pointerId; joy.cx = jc.x; joy.cy = jc.y; moveJoy(e); return; }
  if (cam.id === null) { cam.id = e.pointerId; cam.lx = e.clientX; cam.ly = e.clientY; }
});
function moveJoy(e) { const R = joyEl.getBoundingClientRect().width / 2; let dx = e.clientX - joy.cx, dy = e.clientY - joy.cy; const d = Math.hypot(dx, dy); if (d > R) { dx *= R / d; dy *= R / d; } joy.x = dx / R; joy.y = -dy / R; knob.style.transform = `translate(${dx}px,${dy}px)`; }
addEventListener('pointermove', (e) => {
  if (e.pointerId === joy.id) moveJoy(e);
  else if (e.pointerId === cam.id) { if (Math.abs(e.clientX - cam.lx) + Math.abs(e.clientY - cam.ly) > 1) lastManualLook = performance.now(); cam.yaw -= (e.clientX - cam.lx) * 0.006; cam.pitch = clamp(cam.pitch + (e.clientY - cam.ly) * 0.003, 0.15, 0.95); cam.lx = e.clientX; cam.ly = e.clientY; }
});
const endPtr = (e) => {
  if (e.pointerId === joy.id) { joy.id = null; joy.x = joy.y = 0; knob.style.transform = ''; }
  if (e.pointerId === cam.id) cam.id = null;
  if (tapStart && Math.hypot(e.clientX - tapStart.x, e.clientY - tapStart.y) < 10 && performance.now() - tapStart.t < 450 && e.target === renderer.domElement) worldTap(e.clientX, e.clientY);
  tapStart = null;
};
addEventListener('pointerup', endPtr); addEventListener('pointercancel', endPtr);
$('jump').addEventListener('pointerdown', (e) => { e.stopPropagation(); jump(); });
$('ctxSteal').addEventListener('pointerdown', (e) => { e.stopPropagation(); action(); holdHit = true; });
addEventListener('pointerup', () => (holdHit = false));
$('ctxDrop').addEventListener('pointerdown', (e) => { e.stopPropagation(); drop(); });
$('ctxFly').addEventListener('pointerdown', (e) => { e.stopPropagation(); toggleFly(); });
function ensureAudio() { const c = AUD.init(); if (c && c.state === 'suspended') c.resume(); }
const ray = new THREE.Raycaster();
function worldTap(x, y) {
  if (paused || anyModal()) return;
  ray.setFromCamera(new THREE.Vector2((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1), camera);
  const hits = ray.intersectObjects([x2Sign, ...boards.map((b) => b.mesh), ...slotViews.map((v) => v.g)], true);
  for (const h of hits) {
    if (h.object === x2Sign) { claimX2(); return; }
    if (h.object.userData.board) { const b = h.object.userData.board; const k = b.hit(h.uv); if (k) upgrade(b.kind, k === 'free'); return; }
    if (h.object.userData.slot !== undefined) { openEgg(h.object.userData.slot); return; }
  }
}
function claimX2() {
  if (boostOn()) return toast('x2 SPEED 이미 켜져 있어요', '#7dff7d');
  const wait = 30 * 60e3 - (Date.now() - S.x2At); if (wait > 0) return toast('x2 SPEED는 ' + fmtT(wait / 1000) + ' 후에 다시 받을 수 있어요', '#ffb52e');
  S.x2At = Date.now(); S.boostUntil = Date.now() + 5 * 60e3; sfx.buy(); toast('x2 SPEED 5분! 러닝머신 효율 2배', '#7dff7d'); refreshBoards(); save();
}
let flyT = 0, flyCd = 0; let carpetMesh = null;
function toggleFly() {
  if (!S.items.carpet) return;
  if (flyT > 0) { flyT = 0; return; }
  if (player.carry) return toast('알을 들고는 날 수 없어요!', '#ff9a3d');
  if (flyCd > 0) return toast('카펫은 ' + Math.ceil(flyCd) + '초 후에 다시 날 수 있어요', '#ffb52e');
  flyT = 15; sfx.whoosh(); onTread = false;
}
function jump() { if (player.stun > 0 || onTread) return; const v = MODES ? MODES.jumpVel() : 15; if (player.grounded) { player.jumpsUsed = 0; player.vy = v; player.y += 0.01; sfx.jump(); } else if ((player.jumpsUsed || 0) < (MODES ? MODES.extraJumps() : 0)) { player.jumpsUsed = (player.jumpsUsed || 0) + 1; player.vy = v * 0.9; sfx.jump(); burst(player.pos.clone().setY(player.y + 0.5), '#ffffff', 8, 3); } }
function drop() { if (MODES && MODES.drop()) { sfx.place(); return; } if (player.carry) { dropCarry(player); sfx.place(); } }
let nearEgg = null, nearReady = -1, nearDragon = false, nearStall = false, nearPlace = false, placeReq = false, placeAt = null, nearStand = null;
let stealHold = null, recenterT = 0, lastManualLook = 0;
function findPlaceSpot(sz = 1) { const rad = (c) => (c && (c.egg || c.pet) ? SIZE[(c.egg || c.pet).s].scale * 0.9 : 0); for (let ring = 0; ring < 4; ring++) for (const k of [0, 1, -1, 2, -2, 3]) { const ang = player.yaw + k * Math.PI / 3; const f = U(LAYOUT.placeFwd + ring); const x = clamp(player.pos.x + Math.sin(ang) * f, -PEN_W / 2 + 1.5, PEN_W / 2 - 1.5), z = clamp(player.pos.z + Math.cos(ang) * f, penBack(S.cage) + 1.5, PEN_FRONT - 1.5); if (!S.slots.some((c) => c && c.pos && Math.hypot(c.pos[0] - x, c.pos[1] - z) < rad(c) + sz * 0.9 + U(0.3))) return [x, z]; } return [clamp(player.pos.x, -PEN_W / 2 + 1.5, PEN_W / 2 - 1.5), clamp(player.pos.z, penBack(S.cage) + 1.5, PEN_FRONT - 1.5)]; }
function action() {
  if (paused || anyModal()) return; ensureAudio();
  if (MODES && MODES.isArena()) { MODES.action(); return; }
  if (nearEgg && !player.carry && S.mode === 'break' && !nearEgg.wild) hitEgg(nearEgg);
  else if (nearEgg && !player.carry) { stealHold = { e: nearEgg, t: 0 }; }
  else if (nearPlace) placeReq = true;
  else if (nearStand) { shopTab = nearStand.cat === 'skin' ? 'skin' : nearStand.cat === 'troll' ? 'troll' : nearStand.cat === 'pick' ? 'pick' : 'speed'; openModal('mShop'); }
  else if (nearReady >= 0) openEgg(nearReady);
  else if (nearDragon) openModal('mDragon');
  else if (nearStall) { shopTab = 'trail'; openModal('mShop'); }
}

// ============================================================ bots
function routeTo(from, to) {
  for (const q of ZONES) {
    const w = q.gz0; if ((from.z - w) * (to.z - w) >= 0) continue;
    const xc = from.x + ((to.x - from.x) * (w - from.z)) / (to.z - from.z || 1e-6);
    if (Math.abs(xc) > GATE - 2.5) { const side = to.z > from.z ? -1 : 1; const wp = new THREE.Vector3(clamp(from.x, -(GATE - 4), GATE - 4) * 0.5, 0, w + side * 3); if (d2(from, wp) < 1.5) return new THREE.Vector3(wp.x, 0, w - side * 3); return wp; }
  }
  return to;
}
// orig Game.BotBrain state machine (Think/Idle/Wander/Train/GoSteal/Grab/Escape/ReturnCage) + BotPro/BotCoward/BotClumsy/BotTroll/BotTrollTarget overrides; break mode = Mode_BreakEgg.BreakBotBrain
const OBB = { react: [0.5, 1.5], idle: [1, 3], grab: [0.6, 1.2], grabR: 3, grabChk: 4, maxRetarget: 2, cageWander: 0.3, clumsyCage: 0.5, panic: 40, panicIv: 0.2, stealCd: [25, 45], train: [7, 15], run: 1.25, trollScan: 0.25, trollDetect: 10, trollLose: 15, trollTimeout: 5, trollAtk: 3, trollRecover: 0.8, focus: 0.1, focusCd: 30, zig: [4, 1.2], weave: [1.5, 0.6],
  brk: { react: [0.5, 1.5], idle: [1.5, 4], wander: [4, 9], wanderR: 28, goEgg: 40, carry: 90, petWait: 2.5, wildR: 9, petReach: 1.5, idleCh: { coward: 0.15, troll: 0.1, clumsy: 0.3 } } };
const obRaidOK = () => S.mode === 'break' || (!isNight && !gateClosed()); // orig BotBrain.IsRaidAllowed / CanSteal (Day && !IsGateOpening)
const obOutrun = (b, i) => (b.stat * (b.mult || 1)) / (ZONES[i].combat.req * ZONES[i].monSpd) >= 1; // orig BotBrain.CanOutrun: ChasePacing.Surplus(stat*SpeedMultiplier) >= 1
const obPenPt = (cx) => new THREE.Vector3(cx + rand(-PEN_W / 2 + U(0.5) + 0.5, PEN_W / 2 - U(0.5) - 0.5), 0, rand(penBack(3) + U(0.5) + 0.5, PEN_FRONT - U(0.5) - 0.5)); // orig CageBase.RandomPointInside
function obWanderPt(b) { // orig BotBrain.PickWanderPoint / BotClumsy.PickWanderPoint / BreakBotBrain.PickWanderPoint
  const def = b.def;
  if (S.mode === 'break') { const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * U(OBB.brk.wanderR); return new THREE.Vector3(b.home.x + Math.cos(a) * r, 0, b.home.z + Math.sin(a) * r); }
  if (def.type === 'clumsy' && (!obRaidOK() || Math.random() < OBB.clumsyCage)) return obPenPt(PENS[Math.floor(Math.random() * PENS.length)]);
  const zr = def.patrolZ || def.stealZ; // patrolZones if any, else stealZones; 30% stay in own cage
  if (obRaidOK() && zr && Math.random() >= OBB.cageWander) { const q = ZONES[zr[0] + Math.floor(Math.random() * (zr[1] - zr[0] + 1))]; return new THREE.Vector3(rand(-MAPX + 3, MAPX - 3), 0, rand(q.gz0 + 3, q.gz1 - 3)); }
  return obPenPt(def.x);
}
function obNestEggs(b, zs) { const out = []; eggs.forEach((e) => { if (e.state === 'nest' && !e.wild && zs.includes(e.zone) && !bots.some((o) => o !== b && o.target === e)) out.push(e); }); return out; } // orig EggRegistry.GetNestEggs minus claimed (IsEggAvailable: not carried / not dropped)
function obPickEgg(b) { // orig BotBrain.PickTargetEgg overrides
  const def = b.def, dO = (e) => d2(e.mesh.position, b.pos) / K, rng = (r) => { const a = []; if (r) for (let i = r[0]; i <= r[1]; i++) a.push(i); return a; };
  if (def.type === 'pro') { // orig BotPro.PickTargetEgg: stealZones minus the player's zone, sort by Score, random of top 3
    let pz = 0; ZONES.forEach((q, i) => { if (q.rec <= S.speed) pz = i; }); // GameDatabaseSO.GetPlayerZoneIndex
    const c = obNestEggs(b, rng(def.stealZ)).filter((e) => e.zone !== pz); if (!c.length) return null;
    const sc = (e) => e.d.r * 10 + e.d.s * 6 + (ZONES[e.zone].rec <= b.stat ? 1000 : 0) - dO(e) * 0.002; // orig BotPro.Score
    c.sort((a, z) => sc(z) - sc(a)); return c[Math.floor(Math.random() * Math.min(3, c.length))];
  }
  // orig BotBrain.GetUnreachableNestEggs: zones >= MinTargetTier = highest outrunnable zone + UnreachableTierGap(2); none -> LowestZoneFromTier
  let hi = -1; ZONES.forEach((q, i) => { if (obOutrun(b, i)) hi = i; }); const tier = hi + 2;
  let zs = rng(def.stealZ).filter((i) => i >= tier); if (!zs.length && tier < ZONES.length) zs = [tier];
  let c = obNestEggs(b, zs);
  if (def.type === 'coward') { // orig BotCoward.PickTargetEgg: day-1 blocked Forest, Forest/Lake kept 30%, random of 5 nearest
    const day1 = (S.dayN || 1) <= 1, fo = ZK.forest ?? 0, la = ZK.lake ?? 1;
    c = c.filter((e) => !(day1 && e.zone === fo) && !((e.zone === fo || e.zone === la) && Math.random() >= 0.3)); if (!c.length) return null;
    c.sort((a, z) => dO(a) - dO(z)); return c[Math.floor(Math.random() * Math.min(5, c.length))];
  }
  return c.length ? c[Math.floor(Math.random() * c.length)] : null; // BotClumsy / base: uniform
}
const obTrollValid = (t) => t && !t.safe() && t.stun <= 0; // orig BotTroll.IsValidTarget
function obTrollFind(b) { // orig BotTroll.FindTarget/Consider + BotTrollTarget.FindTarget
  const def = b.def, foc = def.type === 'trollTarget' && b.focus && T_NOW >= (b.huntResume || 0);
  if (foc) return obTrollValid(player) ? player : null;
  let best = null, bs = -Infinity; const consider = (t, f) => { if (!obTrollValid(t)) return; const d = d2(t.pos, b.pos) / K; if (d > OBB.trollDetect) return; const s = (t.carry ? 100 : 0) + (f ? 30 : 0) - d; if (s > bs) { bs = s; best = t; } };
  for (const o of bots) if (o !== b) consider(o, o.def.type === 'coward'); // +30 focus on BotCoward
  if ((S.dayN || 1) > 1) consider(player, false); // CanTargetPlayer = !DataDay.IsFirstDay
  return best;
}
function obLateral(b, dt) { // orig BotMover.LateralStep (orig units/s): zigzag = triangle wave, phase frac(t*f+0.25), speed +-4*A*f; weave = A*2*pi*f*cos(2*pi*f*t)
  b.escT += dt; const [A, F] = b.runStyle === 'zigzag' ? OBB.zig : OBB.weave;
  if (b.runStyle === 'zigzag') return (((b.escT * F + 0.25) % 1) < 0.5 ? 1 : -1) * 4 * A * F;
  return A * 2 * Math.PI * F * Math.cos(2 * Math.PI * F * b.escT);
}
function obEnter(b, s) { // orig BotBrain.Enter / BotTroll.Enter / BotTrollTarget.Enter / BreakBotBrain.Enter
  const def = b.def, brk = S.mode === 'break';
  if (s !== 'grab' && !(brk && s === 'goEgg')) b.target = null; // ReleaseClaim
  b.state = s;
  if (s === 'think') b.wait = brk ? rand(...OBB.brk.react) : rand(...OBB.react);
  else if (s === 'idle') b.wait = brk ? rand(...OBB.brk.idle) : rand(...OBB.idle);
  else if (s === 'wander') { b.wait = brk ? rand(...OBB.brk.wander) : 20; b.wt = obWanderPt(b); }
  else if (s === 'train') { b.wait = 20; b.training = false; b.stepAcc = 0; }
  else if (s === 'go') { b.wait = 60; b.retry = 0; b.target = obRaidOK() ? obPickEgg(b) : null; if (!b.target) b.wait = 0; }
  else if (s === 'grab') b.wait = rand(...OBB.grab);
  else if (s === 'escape') { b.wait = 90; b.panicT = 0; b.escOn = false; b.escT = 0; b.cp = obPenPt(def.x); b.runStyle = def.type === 'coward' ? (Math.random() < 0.5 ? 'weave' : 'straight') : def.esc; } // BotCoward.PickEscapeStyle: Weave 50%
  else if (s === 'return') { b.wait = 20; b.cp = obPenPt(def.x); }
  else if (s === 'chase') b.wait = OBB.trollTimeout;
  else if (s === 'attack') { b.wait = OBB.trollRecover; const t = b.hunt; if (t) b.yaw = Math.atan2(t.pos.x - b.pos.x, t.pos.z - b.pos.z); if (def.type === 'trollTarget' && b.focus && T_NOW >= (b.huntResume || 0)) b.huntResume = T_NOW + OBB.focusCd;
    if (def.weapon === 'bomb') { if (!(b.bombCd > T_NOW)) { b.bombCd = T_NOW + 3; throwBomb(b); } } else { b.slapLv = def.weapon === 'slapThunder' ? 2 : 0; slap(b); } } // BotBrain.UseHeldItem (BotTroll.DefaultItem = rolled weapon or slap)
  else if (s === 'goEgg') { b.wait = OBB.brk.goEgg; b.awaitPet = false; b.pet = null; b.target = null; b.retgT = 0; }
  else if (s === 'carry') { b.wait = OBB.brk.carry; b.cp = obPenPt(def.x); }
}
function obDecide(b) { // orig DecideNext overrides
  const def = b.def, ok = obRaidOK(), w = def.act || [0, 0, 0, 0];
  const rollW = (stealOK) => { const s = stealOK && ok && def.stealZ ? w[0] : 0, tot = s + w[1] + w[2] + w[3]; if (tot <= 0) return 'idle'; let r = Math.random() * tot; if ((r -= s) < 0) return 'go'; if ((r -= w[1]) < 0) return 'train'; if ((r -= w[2]) < 0) return 'wander'; return 'idle'; }; // BotBrain.RollWeightedAction
  if (def.type === 'pro') { if (!ok) return 'train'; if (b.wanderNext) { b.wanderNext = false; return 'wander'; } if ((b.stealLeft || 0) > 0) { b.stealLeft--; return 'go'; } b.stealLeft = 1; b.wanderNext = true; return 'train'; } // BotPro: train -> wander -> steal (stealStreak 1)
  if (def.type === 'troll' || def.type === 'trollTarget') { if (ok) { const t = obTrollFind(b); if (t) { b.hunt = t; return 'chase'; } } return rollW(true); } // BotTroll (placeTraps=false)
  if (b.trainAfter) { b.trainAfter = false; return 'train'; } // BotBrain.RollPacedAction (Coward/Clumsy)
  const a = rollW(T_NOW >= (b.nextSteal || 0)); if (a === 'go') { b.trainAfter = true; b.nextSteal = T_NOW + rand(...OBB.stealCd); } return a;
}
function obTrain(b, dt, dirTo) { // orig BotBrain.Tick(Train) + DoWorkoutStep
  const def = b.def;
  if (!b.training) { const tp = new THREE.Vector3(def.x + U(LAYOUT.tread[0]), 0, BASE_Z + U(LAYOUT.tread[1])); const [x, z, d] = dirTo(tp); if (d <= U(1.5)) { b.training = true; b.stepAcc = 0; b.wait = rand(...OBB.train); return [0, 0]; } if (b.wait <= 0) { obEnter(b, 'think'); return [0, 0]; } return [x, z]; }
  b.stepAcc += dt * Math.min(moveSpeed(b.stat) * OBB.run * 0.25, 6); // steps/s = min(moveSpeed/SpeedMultiplier/StepDistance(4), 6)
  while (b.stepAcc >= 1) { b.stepAcc -= 1; b.stat += TREAD[clamp((def.treadLv || 1) - 1, 0, TREAD.length - 1)].step * TRAILS[clamp(def.trail || 0, 0, TRAILS.length - 1)].mult; } // TreadmillUpgrade.speedPerStep * trail.speedMultiplier
  if (b.wait <= 0) obEnter(b, 'think'); return [0, 0];
}
function botThink(b, dt) {
  const def = b.def;
  if (def.type === 'trollTarget') { if (player.safe()) { b.focusRolled = false; b.focus = false; } else if (!b.focusRolled) { b.focusRolled = true; b.focus = (S.dayN || 1) > 1 && Math.random() < OBB.focus; b.huntResume = 0; } } // orig BotTrollTarget.UpdateFocus
  if (b.stun > 0) return [0, 0]; // orig BotBrain.Update: no tick while stunned / knocked down
  b.wait -= dt;
  const dirTo = (p) => { const r = routeTo(b.pos, p); const dx = r.x - b.pos.x, dz = r.z - b.pos.z, d = Math.hypot(dx, dz); return [dx / (d || 1), dz / (d || 1), d2(b.pos, p)]; };
  const cageTo = (p) => (!inPen(b.pos, def.x, 6) && Math.abs(b.pos.x - def.x) > U(LAYOUT.gapW) / 2 - 1 ? new THREE.Vector3(def.x, 0, PEN_FRONT + 1.5) : p); // enter the pen through its front gap
  if (S.mode === 'break') return obBreakThink(b, dt, dirTo, cageTo);
  const isTroll = def.type === 'troll' || def.type === 'trollTarget';
  if (isTroll && (b.state === 'idle' || b.state === 'wander')) { b.scanT = (b.scanT || 0) - dt; if (b.scanT <= 0) { b.scanT = OBB.trollScan; if (obRaidOK()) { const t = obTrollFind(b); if (t) { b.hunt = t; obEnter(b, 'chase'); return [0, 0]; } } } } // orig BotTroll.ScanForTarget
  switch (b.state) {
    case 'idle': if (b.wait <= 0) obEnter(b, 'think'); return [0, 0];
    case 'wander': { if (!b.wt) b.wt = obWanderPt(b); const [x, z, d] = dirTo(b.wt); if (d < U(1) || b.wait <= 0) { obEnter(b, 'think'); return [0, 0]; } return [x, z]; }
    case 'train': return obTrain(b, dt, dirTo);
    case 'go': { // orig BotBrain.Tick(GoSteal)
      if (b.wait <= 0 || !obRaidOK()) { obEnter(b, 'think'); return [0, 0]; }
      const e = b.target; if (!e || e.state !== 'nest') { b.target = null; b.retry = (b.retry || 0) + 1; if (b.retry <= OBB.maxRetarget && (b.target = obPickEgg(b))) return [0, 0]; obEnter(b, 'think'); return [0, 0]; }
      const [x, z, d] = dirTo(e.mesh.position); if (d <= U(OBB.grabR)) { obEnter(b, 'grab'); return [0, 0]; } return [x, z]; }
    case 'grab': { // orig BotBrain.Tick(Grab): stand for grabDuration, then TryPickUpEgg within 4
      const e = b.target; if (e) b.yaw = Math.atan2(e.mesh.position.x - b.pos.x, e.mesh.position.z - b.pos.z); if (b.wait > 0) return [0, 0];
      if (obRaidOK() && e && e.state === 'nest' && d2(e.mesh.position, b.pos) <= U(OBB.grabChk)) { b.target = null; pickEgg(b, e); obEnter(b, 'escape'); } else obEnter(b, 'think'); return [0, 0]; }
    case 'escape': { // orig BotBrain.Tick(Escape) + TickPanic
      if (!b.carry) { obEnter(b, 'think'); return [0, 0]; }
      if (b.safe()) { obEnter(b, 'return'); return [0, 0]; } // stolen egg becomes owned in the safe zone -> ReturnCage
      if (b.wait <= 0) obEnter(b, 'escape');
      b.panicT -= dt; if (b.panicT <= 0) { b.panicT = OBB.panicIv; const m = b.chasedBy; const on = b.runStyle !== 'straight' && (def.type === 'pro' || (m && d2(m.pos, b.pos) / K < OBB.panic)); if (on && !b.escOn) b.escT = 0; b.escOn = on; } // BotPro.AlwaysEvade
      const [x, z] = dirTo(cageTo(b.cp));
      if (b.escOn) { const lat = obLateral(b, dt) * K * dt; b.pos.x += z * lat; b.pos.z -= x * lat; } // lateral added to the path step (BotMover.TickPath)
      return [x, z]; }
    case 'return': { // orig BotBrain.Tick(ReturnCage): place when in own cage and arrived or after 1s; timeout 20s
      if (!b.carry) { obEnter(b, 'think'); return [0, 0]; }
      const [x, z, d] = dirTo(cageTo(b.cp));
      if ((inPen(b.pos, def.x, 6) && (d < U(1) || b.wait <= 19)) || b.wait <= 0) { const e = b.carry; b.carry = null; b.chasedBy = null; eggs.delete(e); scene.remove(e.mesh); botAddPet(b, e.d); obEnter(b, 'think'); return [0, 0]; }
      return [x, z]; }
    case 'chase': { // orig BotTroll.TickChase / ShouldGiveUpChase (focused TrollTarget never gives up on the player)
      const t = b.hunt, foc = def.type === 'trollTarget' && b.focus && T_NOW >= (b.huntResume || 0), d = t ? d2(t.pos, b.pos) / K : 1e9;
      if (!obTrollValid(t) || (foc ? t !== player : (b.wait <= 0 || d > OBB.trollLose))) { b.hunt = null; obEnter(b, 'think'); return [0, 0]; }
      if (!b.safe() && d <= OBB.trollAtk) { obEnter(b, 'attack'); return [0, 0]; }
      const [x, z] = dirTo(t.pos); return [x, z]; }
    case 'attack': if (b.wait <= 0) { b.hunt = null; obEnter(b, 'think'); } return [0, 0];
    default: // Think
      if (b.state !== 'think') { obEnter(b, 'think'); return [0, 0]; }
      if (b.carry) { obEnter(b, b.safe() ? 'return' : 'escape'); return [0, 0]; }
      if (b.wait <= 0) obEnter(b, obDecide(b)); return [0, 0];
  }
}
function obBreakThink(b, dt, dirTo, cageTo) { // orig Mode_BreakEgg.BreakBotBrain
  const def = b.def, recT = (zi) => clamp(Math.round(BREAK_CFG.tierPerZone * zi), 0, PICKS.length - 1), canBreak = (zi) => recT(zi) <= (def.pickTier ?? 1) + 1; // CanBreakIn (MaxPickaxeGap 1)
  const decide = () => { // BreakBotBrain.DecideNext
    const r = Math.random(); if (b.carry) return def.type === 'clumsy' && r < 0.1 ? 'wander' : 'carry';
    const needTrain = ZONES.some((q, zi) => canBreak(zi) && !obOutrun(b, zi)); if (needTrain && r < 0.15) return 'train';
    return r < (OBB.brk.idleCh[def.type] ?? 0.05) ? 'idle' : 'goEgg'; };
  const findEgg = () => { // BreakBotBrain.FindEgg: reachable zones (CollectReachableZones, fallback first zone); Vip prefers highest zone, else nearest
    let zs = ZONES.map((q, i) => i).filter((zi) => canBreak(zi) && obOutrun(b, zi)); if (!zs.length) zs = [0]; let best = null, bz = -1, bd = Infinity;
    eggs.forEach((e) => { if (e.state !== 'nest' || e.wild || !zs.includes(e.zone) || bots.some((o) => o !== b && o.target === e)) return; const z = def.highZone ? e.zone : 0, dd = d2(e.mesh.position, b.pos); if (z > bz || (z === bz && dd < bd)) { bz = z; bd = dd; best = e; } }); return best; };
  switch (b.state) {
    case 'idle': if (b.wait <= 0) obEnter(b, 'think'); return [0, 0];
    case 'wander': { if (!b.wt) b.wt = obWanderPt(b); const [x, z, d] = dirTo(b.wt); if (d < U(1) || b.wait <= 0) { obEnter(b, 'think'); return [0, 0]; } return [x, z]; }
    case 'train': return obTrain(b, dt, dirTo);
    case 'goEgg': { // TickGoEgg / TickGoPet
      if (b.wait <= 0) { obEnter(b, 'think'); return [0, 0]; }
      if (b.pet) { const w = b.pet; if (!eggs.has(w) || w.state !== 'loose' || w.noGrab) b.pet = null; else { const [x, z, d] = dirTo(w.mesh.position); if (d <= U(OBB.brk.petReach) + 0.6) { b.pet = null; pickEgg(b, w); obEnter(b, decide()); return [0, 0]; } return [x, z]; } }
      if (b.awaitPet) { b.petWait -= dt; let w = null, wd = U(OBB.brk.wildR); eggs.forEach((o) => { if (o.wild && o.state === 'loose' && !o.noGrab && d2(o.mesh.position, b.brokenPos) <= wd) { wd = d2(o.mesh.position, b.brokenPos); w = o; } }); if (w) { b.pet = w; return [0, 0]; } if (b.petWait <= 0) obEnter(b, 'think'); return [0, 0]; }
      let e = b.target; if (e && (e.disposed || !eggs.has(e))) { b.brokenPos = e.mesh.position.clone().setY(0); b.target = null; b.awaitPet = true; b.petWait = OBB.brk.petWait; return [0, 0]; }
      if (!e) { b.retgT -= dt; if (b.retgT > 0) return [0, 0]; b.retgT = 1; e = b.target = findEgg(); if (!e) { obEnter(b, 'think'); return [0, 0]; } }
      const [x, z, d] = dirTo(e.mesh.position); if (d > U(BREAK_CFG.hitRange * 0.8) + 0.6) return [x, z]; // hitRange*0.8 + egg radius
      b.yaw = Math.atan2(e.mesh.position.x - b.pos.x, e.mesh.position.z - b.pos.z); b.hitT = (b.hitT || 0) - dt;
      if (b.hitT <= 0) { b.hitT = 0.28; b.slapT = 0.28; if (d2(b.pos, player.pos) < 30) sfx.mine({ pos: b.pos, range: 30, vol: 0.5 }); if (e.hp === undefined) { e.max = eggHP(e.d); e.hp = e.max; } e.hp -= PICKS[clamp(def.pickTier ?? 1, 0, PICKS.length - 1)].dmg; // bot pickaxe (UseHeldItem)
        if (e.hp <= 0) { b.brokenPos = e.mesh.position.clone().setY(0); breakToWild(e); b.target = null; b.awaitPet = true; b.petWait = OBB.brk.petWait; } }
      return [0, 0]; }
    case 'carry': { // TickCarryPet: to own cage, store pet (BreakBotCage.StorePet); CarryTimeout 90 -> DropPet
      if (!b.carry) { obEnter(b, 'think'); return [0, 0]; }
      if (b.wait <= 0) { dropCarry(b); obEnter(b, 'think'); return [0, 0]; }
      if (inPen(b.pos, def.x, 6)) { const e = b.carry; b.carry = null; b.chasedBy = null; eggs.delete(e); scene.remove(e.mesh); botAddPet(b, e.d); obEnter(b, 'think'); return [0, 0]; }
      const [x, z] = dirTo(cageTo(b.cp)); return [x, z]; }
    default:
      if (b.state !== 'think') { obEnter(b, 'think'); return [0, 0]; }
      if (b.wait <= 0) obEnter(b, decide()); return [0, 0];
  }
}
function botAddPet(b, d) {
  b.pets.push(d); b.pets.sort((a, c) => income(c) - income(a)); b.pets = b.pets.slice(0, 8);
  b.petViews.forEach((v) => world.remove(v)); b.petViews = b.pets.map((p, i) => { const v = makePet(p).g; v.position.set(b.def.x + BOT_SLOT[i][0], 0.5, BOT_SLOT[i][1]); v.rotation.y = Math.PI; world.add(v); return v; });
}
bots.forEach((b) => { for (let i = 0; i < 3; i++) botAddPet(b, rollEgg(b.def.zones[0] + (Math.random() < 0.3 ? 1 : 0))); });
let relocT = BOT_RELOCATE;
function reshuffleBots() { bots.forEach(() => {}); for (const b of bots) { relocOne(b); } toast('봇들이 새로 바뀌었어요', '#b9c4ff'); }
function relocateBot() { reshuffleBots(); }
function relocOne(b) { // original BotManager.Reshuffle: every bot re-rolls its profile
  if (b.carry) dropCarry(b); const used = bots.map((x) => x.name);
  b.def.name = b.name = BOT_NAMES.filter((n) => !used.includes(n))[Math.floor(Math.random() * (BOT_NAMES.length - used.length))] || b.name; rollBotProfile(b.def); b.stat = b.def.stat; b.mult = b.def.mult;
  b.nameL.userData.set([{ t: b.name, s: 34, c: '#ffffff' }]); b.pets = []; b.petViews.forEach((v) => world.remove(v)); b.petViews = []; for (let i = 0; i < 3; i++) botAddPet(b, rollEgg(b.def.zones[0]));
  b.pos.copy(b.home); b.target = null; b.hunt = null; b.trainAfter = false; b.nextSteal = 0; b.stealLeft = 0; b.wanderNext = false; b.focusRolled = false; b.training = false; b.state = 'idle'; b.wait = 2;
}

// ============================================================ thief physics
const WALLS = ZONES.map((q) => q.gz0);
function updateThief(t, dt, mx, mz) {
  t.stun = Math.max(0, t.stun - dt); t.slapCd = Math.max(0, t.slapCd - dt); t.slapT = Math.max(0, t.slapT - dt);
  let vx = 0, vz = 0;
  if (t.stun > 0) { vx = t.kb.x; vz = t.kb.z; t.kb.multiplyScalar(Math.pow(0.03, dt)); }
  else { const l = Math.hypot(mx, mz); if (l > 0.05) { const sp = thiefSpeed(t) * Math.min(1, l); vx = (mx / l) * sp; vz = (mz / l) * sp; t.yaw = Math.atan2(vx, vz); } }
  t.vx = vx; t.vz = vz; // horizontal velocity (orig LeadBombItems.GetHorizontalVelocity)
  const ox = t.pos.x, oz = t.pos.z;
  const AR = t.isPlayer && MODES && MODES.isArena(); const wx = t.pos.z < W0 + 0.6 ? SAFEX : MAPX; const B = AR ? MODES.bounds() : { x0: -wx + 1, x1: wx - 1, z0: MAPZ0 + 1, z1: MAPZ1 - 1 };
  const nx = clamp(t.pos.x + vx * dt, B.x0, B.x1), nz = clamp(t.pos.z + vz * dt, B.z0, B.z1);
  if (AR && MODES.blocked(nx, nz, t.y)) { if (!MODES.blocked(nx, oz, t.y)) t.pos.x = nx; else if (!MODES.blocked(ox, nz, t.y)) t.pos.z = nz; } else { t.pos.x = nx; t.pos.z = nz; }
  if (!AR && ((t.pos.z >= W0 - 0.6 && oz < W0 - 0.6) || (t.pos.z <= W0 + 0.6 && oz > W0 + 0.6)) && Math.abs(t.pos.x) > FRONT_OPEN - 1) t.pos.z = oz; // plaza front wall
  if (!AR && gateClosed() && t.pos.z > GZ0 - 0.7 && t.pos.z < GZ1 + 0.7 && !(oz > GZ0 - 0.7 && oz < GZ1 + 0.7)) { t.pos.z = oz; if (t.isPlayer && !(t.gateMsgT > 0)) { t.gateMsgT = 3; toast('밤에는 정문이 닫혀 있어요! 열릴 때까지 기다리세요', '#b9c4ff'); } }
  t.gateMsgT = Math.max(0, (t.gateMsgT || 0) - dt);
  if (t.isPlayer && flyT > 0) { t.y = lerp(t.y, 5, Math.min(1, dt * 4)); t.vy = 0; }
  else { const gh = AR ? MODES.ground(t.pos.x, t.pos.z, t.y) : 0; t.gh = gh; if (t.y > gh || t.vy > 0) { t.vy -= 42 * dt; t.y += t.vy * dt; if (t.y <= gh) { t.y = gh; t.vy = 0; } } else { t.y = gh; t.vy = 0; } }
  if (t.wasAir && t.grounded) { t.squash = 0.22; if (t.isPlayer || d2(t.pos, player.pos) < 40) { sfx.land({ pos: t.pos, range: 40, vol: t.isPlayer ? 1 : 0.5 }); ringDust(t.pos, t.y); } } t.wasAir = !t.grounded;
  t.stepT = (t.stepT || 0) - dt; if (t.grounded && Math.hypot(vx, vz) > 2 && t.stun <= 0 && t.stepT <= 0) { t.stepT = clamp(3.2 / Math.hypot(vx, vz), 0.16, 0.34); sfx.step({ pos: t.pos, range: 30, vol: t.isPlayer ? 0.8 : 0.4, surface: t.y > 0.2 || (t.pos.z < PEN_FRONT && t.pos.z > penBack(15) && PENS.some((cx) => Math.abs(t.pos.x - cx) < PEN_W / 2)) || (MODES && MODES.isArena()) ? 'hard' : 'grass' }); }
  const sp = Math.hypot(vx, vz); t.moving = lerp(t.moving, sp > 0.1 && t.stun <= 0 ? 1 : 0, Math.min(1, dt * 12)); t.anim += dt * (5 + sp * 0.55);
  const a = t.av; a.g.position.set(t.pos.x, t.y + (t.pos.z < PEN_FRONT && t.pos.z > penBack(15) && PENS.some((cx) => Math.abs(t.pos.x - cx) < PEN_W / 2) ? 0.3 : 0), t.pos.z);
  let dy = t.yaw - a.g.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); a.g.rotation.y += dy * Math.min(1, dt * 14);
  t.squash = Math.max(0, (t.squash || 0) - dt * 1.4); animateAvatar(a, t.anim, t.moving, !!t.carry, t.grounded, t.slapT / 0.3, t.squash, t.stun > 0.35);
  if (a.cape) a.cape.rotation.x = 0.2 + t.moving * 0.7 + Math.sin(t.anim * 2) * 0.08 * t.moving;
  if (t.isPlayer && t.moving > 0.5 && t.grounded && Math.random() < 0.25) dust(t.pos);
  { const air = t.stun > 0.3 && !t.grounded && t.kb.length() > 4; t.tumble = air ? (t.tumble || 0) + dt * 10 : t.tumble ? lerp(t.tumble, Math.round(t.tumble / 6.283) * 6.283, Math.min(1, dt * 12)) : 0; a.g.rotation.x = -(t.tumble || 0); if (!air && t.stun > 0 && t.grounded && t.kb.length() > 3 && Math.random() < 0.6) dust(t.pos); }
  a.g.rotation.z = t.stun > 0 && t.kb.length() < 3 ? Math.sin(performance.now() / 60) * 0.25 : 0; t.stars.visible = t.stun > 0 && t.kb.length() < 3;
  if (t.carry) { const e = t.carry; e.mesh.position.set(t.pos.x, a.g.position.y + 3.1, t.pos.z); e.mesh.rotation.y = a.g.rotation.y; }
  // traps
  for (const tr of traps) if (tr.t > 0 && tr.owner !== t && Math.abs(tr.pos.x - t.pos.x) < U(2.21) / 2 + 0.5 && Math.abs(tr.pos.z - t.pos.z) < U(2.12) / 2 + 0.5 && t.y < 1) { tr.t = 0; if (tr.owner && tr.owner.isPlayer) S.items.trap++; t.stun = COMBAT.stun; t.kb.set(0, 0, 0); if (t.carry) dropCarry(t); sfx.hit(); if (t.isPlayer) toast('트랩에 걸렸어요!', '#ff9a3d'); }
}

// ============================================================ treadmill
let onTread = false, treadArmed = false, treadCd = 0, stepAcc = 0;
function treadTick(dt, ix, iy) {
  treadCd = Math.max(0, treadCd - dt);
  const on = Math.abs(player.pos.x - TREAD_POS.x) < 1.4 && Math.abs(player.pos.z - TREAD_POS.z) < 2.8;
  if (!onTread && on && !player.carry && treadCd <= 0 && player.stun <= 0 && player.grounded) { onTread = true; treadArmed = false; if (S.tut === 5) S.tut = 6; }
  if (!onTread) return;
  if (Math.hypot(ix, iy) < 0.2) treadArmed = true;
  if (treadArmed && Math.hypot(ix, iy) > 0.3) { onTread = false; treadCd = 1; player.pos.set(TREAD_POS.x + 2.8, 0, TREAD_POS.z); return; }
  player.pos.set(TREAD_POS.x, 0, TREAD_POS.z); player.yaw = 0;
  const sps = Math.min(moveSpeed(S.speed) / 4, 6); stepAcc += dt * sps; treadView.belt.offset.y -= dt * sps * 0.6;
  while (stepAcc >= 1) {
    stepAcc -= 1; const st = TREAD[S.tread].step, bl = boostOn() ? 1 : 0, bm = Math.pow(2, bl), tm = TRAILS[S.trail].mult; const g = S.trail > 0 && bl > 0 ? st * bm + st * tm : st * bm * tm; S.speed += g; sfx.train({ vol: 0.5 });
    popup('+' + fmt(g), new THREE.Vector3(TREAD_POS.x + rand(-1.5, 1.5), 3.4, TREAD_POS.z + rand(-1, 1)), '#ffffff', 0.85, '👟');
  }
  player.anim += dt * 14; player.moving = 1;
}

// ============================================================ day / night
let isNight = false, phaseT = DAY_LEN, lastCount = 0, brT = 0;
function setNight(n) {
  isNight = n; phaseT = n ? NIGHT_LEN : DAY_LEN;
  if (n) { notice('🌙 밤이 됐어요! 모두 기지로 돌아가요. 부화 속도 x' + NIGHT_HATCH, '#b9c4ff'); MG.punch = 1; sfx.lock(); if (!(MODES && MODES.isArena())) thieves.forEach((t) => { if (t.carry && !t.carry.arena) { const e = t.carry; t.carry = null; t.chasedBy = null; if (e.nest && !e.nest.egg) { e.nest.egg = e; e.state = 'nest'; e.carrier = null; e.mesh.position.copy(e.nest.pos).setY(0.25); } else e.dispose(); } if (!t.isPlayer || !t.safe()) { t.pos.copy(t.home); t.y = 0; t.vy = 0; t.kb.set(0, 0, 0); t.stun = 0; } if (!t.isPlayer) { t.state = 'train'; t.wait = NIGHT_LEN + GATE_OPEN_LEN; } }); zoneRT.forEach((rt) => { const m = rt.monster; m.target = null; if (m.egg && m.egg.state === 'monster') m.dropHeld(); m.state = 'return'; }); onTread = false; }
  else { notice('🌅 정문이 열렸어요! 모든 알이 리셋됐어요', '#ffe14d'); resetAllEggs(); sfx.whoosh(); }
}

// ============================================================ offline
{
  const el = (Date.now() - S.last) / 1000;
  if (el > 60) {
    S.slots.forEach((c) => { if (c && c.egg) c.left = Math.max(0, c.left - el); });
    const sec = Math.min(el, OFFLINE.maxSec); const inc = totalIncome() * sec * OFFLINE.eff;
    if (inc > 1) { S._off = inc; $('offBody').innerHTML = `${Math.floor(sec / 60)}분 동안 펫들이<br/><b style="color:#1f9a4f;font-size:30px">$${fmt(inc)}</b><br/>를 벌었어요!`; }
  }
}
$('offOne').onclick = () => { S.money += S._off || 0; delete S._off; closeModals(); sfx.coin(); };
$('offTwo').onclick = () => { S.money += (S._off || 0) * 2; delete S._off; closeModals(); toast('오프라인 수입 2배!', '#7dff7d'); sfx.buy(); };

// ============================================================ loop
function resize() { if (composer) { composer.setSize(innerWidth, innerHeight); bloom.resolution.set(innerWidth / 2, innerHeight / 2); } $('hud').style.zoom = innerHeight > 700 ? clamp(innerHeight / 740, 1, 1.4) : 1; renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.fov = innerWidth < innerHeight ? 72 : 60; camera.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();
let lastMoneyPop = 0; const _tmpV = new THREE.Vector3();
let shake = 0, lastZone = -2, uiT = 0, saveT = 5, coinT = 0, last = performance.now(), boardT = 0;
const camPos = new THREE.Vector3(0, 10, -14);
$('startBtn').onclick = () => {
  ensureAudio(); closeModals(); paused = false;
  if (S._off) openModal('mOff'); else if (S.daily.last !== today() && S.daily.n > 0) openModal('mDaily'); else if (Date.now() - S.offerAt > 10 * 60e3 && S.tut >= 6) showOffer();
};
openModal('mIntro');

const GOALS_B = '곡괭이로 둥지의 알을 깨세요!';
const GOALS = ['알을 훔치세요!', '알을 훔치세요!', '알을 기지로 가져가세요!', '알이 부화할 때까지 기다리세요!', '알을 여세요!', '러닝머신에서 운동하세요!'];
function tick(now) {
  requestAnimationFrame(tick);
  let dt = Math.min(0.05, (now - last) / 1000); last = now; if (paused) dt = 0; const T = now / 1000; T_NOW = T;
  const modal = anyModal();

  // phase
  if (dt && S.mode === 'break') { // original BreakDayNight: day 180 / dusk 20 / night 200 / dawn 20 (visual only)
    const C = BREAK_LAYOUT.cycle, L = C.day + C.dusk + C.night + C.dawn; brT = (brT + dt) % L; const b1 = C.day, b2 = b1 + C.dusk, b3 = b2 + C.night; isNight = brT >= b1 + C.dusk / 2 && brT < b3 + C.dawn / 2; phaseT = brT < b1 ? b1 - brT : brT < b3 ? b3 - brT : L - brT; }
  else if (dt) { phaseT -= dt; if (phaseT <= 0) setNight(!isNight); const c = Math.ceil(phaseT); if (phaseT < 3.5 && c !== lastCount && c > 0) { lastCount = c; sfx.tick(); $('bigCount').textContent = c; $('bigCount').style.display = 'block'; } if (phaseT >= 3.5) $('bigCount').style.display = 'none'; }
  { const opening = !isNight && phaseT > DAY_LEN - GATE_OPEN_LEN; const want = isNight || opening ? GY_CLOSED : GY_OPEN; MG.y = want > MG.y ? Math.min(want, MG.y + (GY_CLOSED - GY_OPEN) / LAYOUT.gate.move * (dt || 0.016)) : Math.max(want, MG.y - (GY_CLOSED - GY_OPEN) / LAYOUT.gate.move * (dt || 0.016)); MG.punch = Math.max(0, MG.punch - (dt || 0.016) * 3); MG.g.position.y = MG.y; if (ORIG && ORIG.gate) ORIG.gate.position.y = ORIG.gate.userData.y0 - 46 * clamp((MG.y - GY_CLOSED) / (GY_OPEN - GY_CLOSED), 0, 1); MG.g.scale.set(1 + MG.punch * 0.06, 1 + MG.punch * 0.12, 1);
    MG.lab.visible = (isNight || opening) && S.mode !== 'break' && !(MODES && MODES.isArena()); if (MG.lab.visible) { const sec = Math.ceil(opening ? phaseT - (DAY_LEN - GATE_OPEN_LEN) : phaseT); if (sec !== MG.shown) { MG.shown = sec; MG.lab.userData.set(opening ? [{ t: '정문 열림까지', s: 34 }, { t: String(sec), s: 92, c: '#ffe14d' }] : [{ t: '🌙 정문 잠김', s: 46, c: '#b9c4ff' }, { t: fmtT(phaseT + GATE_OPEN_LEN), s: 56 }]); if (opening) MG.punch = 1; } } }
  if (dt) { relocT -= dt; if (relocT <= 0) { relocT = S.mode === 'break' ? BREAK_LAYOUT.botReshuffle : BOT_RELOCATE; relocateBot(); } }
  const nk = isNight ? 1 : 0; dayMix = lerp(dayMix, nk, Math.min(1, (dt || 0.016) * 1.2));
  hemi.intensity = lerp(1.35, 0.55, dayMix); sun.intensity = lerp(1.9, 0.5, dayMix); sun.color.set(dayMix > 0.5 ? '#9fb0ff' : '#fff6e0');

  if (false) document.body.style.background = dayMix > 0.5 ? 'linear-gradient(#0a0f3a,#25306a 60%,#3a4a8a)' : player.pos.z > 405 ? 'linear-gradient(#120a3a,#3a2a8a 60%,#6a5cff)' : 'linear-gradient(#3fb6ff 0%, #8fdcff 55%, #d9f4ff 100%)';

  tickLiveAnims(T, (g) => { const w = g.getWorldPosition(_tmpV); return Math.abs(w.x - player.pos.x) < 70 && Math.abs(w.z - player.pos.z) < 70; });
  // sky & environment
  const inZ = (k, pad = 0) => player.pos.z > ZONES[ZK[k]].gz0 - pad && player.pos.z < ZONES[ZK[k]].gz1 + pad && !(MODES && MODES.isArena());
  { const sp = inZ('space'); const base = sp ? ['#0c0630', '#3f2aa8', '#6a5cff'] : SKY.day; const ngt = SKY.night;
    skyMat.uniforms.top.value.set(base[0]).lerp(new THREE.Color(ngt[0]), dayMix); skyMat.uniforms.mid.value.set(base[1]).lerp(new THREE.Color(ngt[1]), dayMix); skyMat.uniforms.bot.value.set(base[2]).lerp(new THREE.Color(ngt[2]), dayMix);
    scene.fog.color.copy(skyMat.uniforms.mid.value); sky.position.copy(camera.position); starPts.material.opacity = Math.max(dayMix, sp ? 0.8 : 0); sunS.material.opacity = sunCore.material.opacity = 1 - dayMix; moonS.material.opacity = dayMix; }
  const dtt = dt || 0.016; CLOUDS.forEach((c) => { c.position.x += c.userData.sp * dtt; if (c.position.x > 220) c.position.x = -220; });
  PLANETS.visible = inZ('space', 120);
  rippleTex.offset.x = T * 0.03; rippleTex.offset.y = T * 0.02; lavaTex.offset.x = T * 0.04; LAVA_MAT.emissiveIntensity = 0.8 + Math.sin(T * 2) * 0.25;
  if (inZ('volcano', 20)) { const pa = EMBERS.geometry.attributes.position; for (let i = 0; i < pa.count; i++) { let y = pa.getY(i) + dtt * (1 + (i % 5) * 0.4); if (y > 22) y = 0; pa.setY(i, y); } pa.needsUpdate = true; }
  FALLS.forEach((f) => { f.m.visible = inZ(f.k, 30); if (!f.m.visible) return; const pa = f.m.geometry.attributes.position; for (let i = 0; i < pa.count; i++) { let y = pa.getY(i) - dtt * f.sp * (0.6 + (i % 7) * 0.12); if (y < 0) y = 24; pa.setY(i, y); pa.setX(i, pa.getX(i) + Math.sin(T + i) * dtt * 0.4); } pa.needsUpdate = true; });
  if (inZ('space', 60)) ASTEROIDS.forEach((a, i) => { a.rotation.x += a.userData.r.x * dtt; a.rotation.y += a.userData.r.y * dtt; a.position.y = a.userData.y0 + Math.sin(T * 0.5 + i) * 1.5; });
  for (let i = sparks.length - 1; i >= 0; i--) { const k = sparks[i]; k.t += dtt; k.s.position.y += k.vy * dtt; const f = k.t / k.life; k.s.material.opacity = f < 0.3 ? f / 0.3 : 1 - (f - 0.3) / 0.7; k.s.scale.setScalar(k.base * (0.6 + Math.sin(f * Math.PI) * 0.6)); k.s.material.rotation += dtt * 2; if (k.t >= k.life) { scene.remove(k.s); sparks.splice(i, 1); } }
  if (dt) eggs.forEach((e) => { if ((e.state === 'nest' || e.state === 'loose') && (e.d.r >= 3 || e.d.m) && Math.random() < dt * (1 + e.d.r * 0.4) && d2(e.mesh.position, player.pos) < 70) emitSpark(e.mesh.position.clone().add(new THREE.Vector3(rand(-1, 1), rand(0.5, 2.5) * SIZE[e.d.s].scale, rand(-1, 1))), e.d.m ? MUT[e.d.m].c : RARITY[e.d.r].c, rand(0.6, 1.3), 0.8, 1.1); });
  if (dt && player.carry && Math.random() < dt * 6) emitSpark(player.carry.mesh.position.clone().add(new THREE.Vector3(rand(-0.8, 0.8), rand(0.5, 2), rand(-0.8, 0.8))), '#ffffff', 0.7, 0.5, 0.7);
  if (dt && LAVA_SPOTS.length && inZ('volcano') && Math.random() < dt * 3) { const lp = LAVA_SPOTS[Math.floor(Math.random() * LAVA_SPOTS.length)]; emitSpark(lp.clone().add(new THREE.Vector3(rand(-3, 3), 0.5, rand(-2, 2))), '#ffb020', 1.6, 3, 0.8); }
  // input
  const ix = clamp((keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0) + joy.x, -1, 1);
  const iy = clamp((keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0) + joy.y, -1, 1);
  const fx = Math.sin(cam.yaw), fz = Math.cos(cam.yaw); let mx = fx * iy - fz * ix, mz = fz * iy + fx * ix;
  if (modal) mx = mz = 0;
  if (dt) treadTick(dt, ix, iy);
  if (onTread) { mx = mz = 0; }

  // player
  if (dt) {
    if (!onTread) updateThief(player, dt, mx, mz);
    else { const a = player.av; a.g.position.set(player.pos.x, 1.1, player.pos.z); a.g.rotation.y = 0; animateAvatar(a, player.anim, 1, false, true); }
    nearPlace = !!(player.carry && !player.carry.arena && inPen(player.pos, 0, S.cage));
    if (placeReq && nearPlace) {
      placeReq = false; const e = player.carry; player.carry = null; player.chasedBy = null; e.dispose(); recenterT = 0; placeAt = findPlaceSpot(SIZE[e.d.s].scale); /* original CameraRecenterOnDeliver.enable = false */
      if (e.wild) { const isNew = placeOwnedPet(e.d); sfx.place(); vib(60); showReveal(e.d, isNew); const si = S.slots.findIndex((c) => c && c.pet === e.d); if (si >= 0 && EX) EX.sayHatch(si); save(); } else {
      const i = placeOwnedEgg(e.d); sfx.place(); vib(60);
      if (i >= 0) { burst(new THREE.Vector3(SLOT_POS[i][0], 1, SLOT_POS[i][1]), RARITY[e.d.r].c, 14, 5); confetti(new THREE.Vector3(SLOT_POS[i][0], 2, SLOT_POS[i][1]), 18); } if (EX) EX.stealSuccess(e.d, i >= 0 ? S.slots[i].left : 0);
      if (S.tut <= 2) S.tut = 3; save(); }
    }
    for (const b of bots) { const [x, z] = botThink(b, dt); updateThief(b, dt, x, z); }
    zoneRT.forEach((rt, zi) => { rt.monster.update(dt); rt.nests.forEach((n) => { if (n.active && !n.egg && (S.mode === 'break' || n.refill !== false)) { n.respawn -= dt; if (n.respawn <= 0) spawnInNest(zi, n); } }); });
  }
  if (dt) { if (flyT > 0) { flyT -= dt; if (flyT <= 0 || player.carry) { flyT = 0; flyCd = 25; } } else flyCd = Math.max(0, flyCd - dt); }
  if (flyT > 0 && !carpetMesh) { carpetMesh = group(...[0, 1, 2, 3, 4, 5].map((i) => box(0.45, 0.15, 2.6, new THREE.Color().setHSL(i / 6, 0.85, 0.6).getStyle(), -1.1 + i * 0.45, 0, 0))); scene.add(carpetMesh); }
  if (carpetMesh) { carpetMesh.visible = flyT > 0; carpetMesh.position.set(player.pos.x, player.y - 0.1, player.pos.z); carpetMesh.rotation.y = player.av.g.rotation.y; carpetMesh.children.forEach((c, i) => (c.position.y = Math.sin(T * 6 + i) * 0.08)); }
  $('ctxFly').style.display = S.items.carpet && !player.carry ? 'flex' : 'none'; $('ctxFlyL').textContent = flyT > 0 ? Math.ceil(flyT) + 's' : flyCd > 0 ? Math.ceil(flyCd) + 's' : '카펫';
  if (MODES && MODES.isArena() && dt) MODES.update(dt, T);
  // traps & bombs
  for (let i = traps.length - 1; i >= 0; i--) { const tr = traps[i];  if (tr.t <= 0) { scene.remove(tr.g); traps.splice(i, 1); } }
  for (let i = bombs.length - 1; i >= 0; i--) { const b = bombs[i]; b.v.y -= U(9.81 * 5) * dt; b.g.position.addScaledVector(b.v, dt); b.g.rotation.x += dt * 4 * Math.PI; /* orig BombProjectile gravity x5, spin 360deg/s*2 */ if (b.g.position.y <= 0.4) { explode(b.g.position.clone(), b.owner); scene.remove(b.g); bombs.splice(i, 1); } }

  // eggs: wobble, hop, nearest
  nearEgg = null; let nd = 4; const hopBest = new Map();
  eggs.forEach((e) => {
    if (e.state === 'nest' || e.state === 'loose') {
      const inner = e.mesh.userData.inner; inner.rotation.z = Math.sin(T * 3 + e.wob) * 0.08;
      if (e.state === 'nest') { const b = hopBest.get(e.zone); if (!b || income(e.d) > income(b.d)) hopBest.set(e.zone, e); e.mesh.position.y = 0.25; }
      else e.mesh.position.y = 0;
      const d = d2(e.mesh.position, player.pos); if (d < nd && player.stun <= 0 && !onTread && !e.noGrab) { nd = d; nearEgg = e; }
    }
    if (e.mesh.userData.beam) e.mesh.userData.beam.material.opacity = 0.18 + Math.sin(T * 3) * 0.07;
  });
  zoneRT.forEach((rt) => { if (dt) rt.hopT -= dt; if (rt.hopT <= 0 && !rt.hop) { const c = rt.nests.filter((n) => n.active && n.egg && n.egg.state === 'nest'); if (c.length) rt.hop = { e: c[Math.floor(Math.random() * c.length)].egg, t: 0 }; rt.hopT = rand(1.5, 3); }
    if (rt.hop) { const h = rt.hop, H = 2.4 * K; h.t += dt || 0; const t = h.t; let y = 0; if (t < 0.35) y = H * Math.sin((t / 0.35) * Math.PI / 2); else if (t < 0.55) y = H * (1 - (t - 0.35) / 0.2); else if (t < 0.65) y = H * 0.12 * Math.sin(((t - 0.55) / 0.1) * Math.PI); else if (t < 0.75) y = H * 0.12 * Math.sin(((t - 0.65) / 0.1) * Math.PI); else if (t < 0.81) y = H * 0.042 * Math.sin(((t - 0.75) / 0.06) * Math.PI); else rt.hop = null; if (h.e.state === 'nest') h.e.mesh.position.y = 0.25 + y; else rt.hop = null; } });
  eggs.forEach((e) => { if (!e.wild || e.state !== 'loose') return;
    // orig BreakWildPet.HopTo: DOJump(_hopHeight 1.5, _hopDuration 0.6) + 360deg spin; interactable only after landing (OnLanded)
    if (e.hop) { e.hop.t += (dt || 0) / 0.6; const k = Math.min(1, e.hop.t); e.mesh.position.lerpVectors(e.hop.from, e.hop.to, k); e.mesh.position.y = lerp(e.hop.from.y, e.hop.to.y, k) + U(1.5) * Math.sin(k * Math.PI); e.mesh.rotation.y = (e.hop.r0 || 0) + k * Math.PI * 2;
      if (k >= 1) { ringDust(e.mesh.position, 0, 0.5); e.hop = null; e.noGrab = false; } }
    else if (!e.despawnT) { e.mesh.position.y = Math.abs(Math.sin(T * 5 + e.wob)) * 0.35; if (e.pv) animatePet(e.pv, T, e.wob); }
    // orig BreakWildPet.Update: at expireAt (wildPetLifetime 30, after a drop max(minDropLifetime 12, remaining)) disable interaction, DOScale(0, 0.3s, InBack), destroy
    if (dt) { e.life -= dt; if (e.life <= 0) { e.noGrab = true; if (!e.bs) e.bs = e.mesh.scale.clone(); e.despawnT = (e.despawnT || 0) + dt; const k = Math.min(1, e.despawnT / 0.3); e.mesh.scale.copy(e.bs).multiplyScalar(Math.max(0.001, 1 - (2.70158 * k * k * k - 1.70158 * k * k))); if (k >= 1) e.dispose(); } } });

  hitCd = Math.max(0, hitCd - (dt || 0)); if (holdHit && S.mode === 'break' && nearEgg && !nearEgg.wild && dt && !modal) hitEgg(nearEgg);
  if (stealHold) { if (!holdHit || nearEgg !== stealHold.e || player.carry || modal || player.stun > 0) stealHold = null; else { stealHold.t += dt; if (stealHold.t >= HOLD_STEAL) { pickEgg(player, stealHold.e); stealHold = null; } } }
  $('ctxSteal').style.setProperty('--hold', stealHold ? Math.min(1, stealHold.t / HOLD_STEAL) : 0);
  if (S.mode === 'break' && nearEgg && !nearEgg.wild) { if (nearEgg.hp === undefined) { nearEgg.max = eggHP(nearEgg.d); nearEgg.hp = nearEgg.max; } hpLabel.visible = true; hpLabel.position.copy(nearEgg.mesh.position).setY(nearEgg.mesh.position.y + 3.6 * SIZE[nearEgg.d.s].scale); hpLabel.userData.set([{ t: eggName(nearEgg.d), s: 28, c: RARITY[nearEgg.d.r].c }, { t: fmt(Math.max(0, nearEgg.hp)) + ' / ' + fmt(nearEgg.max), s: 34, c: '#ffffff', bg: '#2fb04f' }]); } else hpLabel.visible = false;
  pickView.visible = S.mode === 'break';
  // cage + income
  if (dt) {
    const inc = totalIncome(); if (S.tf && S.tf.swapped) S.tf.mainMoney += inc * dt; else S.money += inc * dt;
    S.slots.forEach((c, i) => { if (c && c.egg && c.left > 0) { c.left -= dt * (isNight ? NIGHT_HATCH : 1) * (EX ? EX.hatchMul() : 1); if (c.left <= 0) { c.left = 0; sfx.place(); if (S.tut === 3) S.tut = 4; } } });
    coinT -= dt; if (coinT <= 0) { coinT = 2.5; if (d2(player.pos, new THREE.Vector3(0, 0, BASE_Z)) < 70) { let any = false; S.slots.forEach((c, i) => { if (c && c.pet) { any = true; popup('+$' + fmt(income(c.pet) * 2.5), new THREE.Vector3(SLOT_POS[i][0] + rand(-0.5, 0.5), 2.6, SLOT_POS[i][1]), '#7dff7d', 0.8); } }); if (any) { sfx.coin(); if (Math.random() < 0.5) flyCoins(2); } } }
  }
  // slot labels / anims
  nearReady = -1;
  S.slots.forEach((c, i) => {
    const v = slotViews[i]; if (!c || !v.obj) return;
    if (c.egg) {
      const ready = c.left <= 0; v.lab.userData.set(ready ? [{ t: eggName(c.egg), s: 26, c: RARITY[c.egg.r].c }, { t: '열기!', s: 44, c: '#ffffff', bg: '#35c46a' }] : [{ t: eggName(c.egg), s: 26, c: RARITY[c.egg.r].c }, { t: fmtT(c.left), s: 40 }]);
      v.obj.g.userData.inner.rotation.z = ready ? Math.sin(T * 14) * 0.12 : Math.sin(T * 2 + i) * 0.03;
      if (ready && d2(player.pos, new THREE.Vector3(SLOT_POS[i][0], 0, SLOT_POS[i][1])) < 2.4 + SIZE[c.egg.s].scale * 0.9) nearReady = i;
    } else {
      v.lab.userData.set([{ t: fullPetName(c.pet), s: 26, c: MUT[c.pet.m].c || RARITY[c.pet.r].c }, { t: '$' + fmt(income(c.pet)) + '/s', s: 36, c: '#7dff7d' }]);
      animatePet(v.obj, T, i); if (v.popT !== undefined) { v.popT += dt || 0.016; const k = Math.min(1, v.popT / 0.45); v.obj.g.scale.setScalar(k < 1 ? 0.2 + 0.8 * (1 + 2.2 * Math.pow(k - 1, 3) + 1.2 * Math.pow(k - 1, 2)) : 1); if (k >= 1) v.popT = undefined; }
      if (v.obj.inner.userData.rainbow) v.obj.inner.traverse((o) => { if (o.material && o.material.color && !o.material.map) {} });
    }
  });
  if (EX) { EX.tick(dt || 0.016, T, d2(player.pos, new THREE.Vector3(0, 0, BASE_Z)) < 45 && !(MODES && MODES.isArena())); EX.setHudVisible(!(MODES && MODES.isArena())); }
  nearStand = player.carry || (MODES && MODES.isArena()) ? null : STANDS.find((st) => d2(player.pos, st.pos) < 3.2) || null;
  nearDragon = S.mode !== 'break' && d2(player.pos, DRAGON_POS) < 7; const nearPick = S.mode === 'break' && d2(player.pos, PICK_POS) < 6; if (nearPick && !nearStand) nearStand = { n: '곡괭이', cat: 'pick' }; nearStall = d2(player.pos, STALL_POS) < 6;

  // bots: labels & pen stats
  uiT -= dt || 0.016;
  if (uiT <= 0) { uiT = 0.5; if ($('mEggs').classList.contains('show')) renderPanels(); bots.forEach((b) => b.def.penLabel.userData.set([{ t: `${b.name}의 기지 · 👟${fmt(b.stat)}`, s: 44 }])); if (dragonLab && d2(player.pos, DRAGON_POS) < 60) { dragonSeason(); const f = S.dragon.pts / dragonNeed(); dragonLab.userData.set([{ t: `드래곤 먹이 이벤트 Lv.${S.dragon.lvl}`, s: 42, c: '#7dffe0' }, { t: '█'.repeat(Math.round(f * 12)) + '░'.repeat(12 - Math.round(f * 12)) + ` ${Math.floor(f * 100)}%`, s: 32, c: '#7dffe0' }]); } }
  boardT -= dt || 0.016; if (boardT <= 0) { boardT = 1; refreshBoards(); }

  // fx
  for (let i = popups.length - 1; i >= 0; i--) { const p = popups[i]; p.t += dt || 0.016; p.l.position.y += p.vy * (dt || 0.016); p.l.position.x += p.vx * (dt || 0.016); p.l.material.opacity = clamp(1.6 - p.t, 0, 1); if (p.t > 1.6) { scene.remove(p.l); p.l.material.map.dispose(); popups.splice(i, 1); } }
  for (let i = parts.length - 1; i >= 0; i--) { const p = parts[i]; p.userData.t += dt; p.userData.v.y -= (p.userData.g ?? 25) * dt; if (p.material.transparent && p.userData.g === 4) p.material.opacity = Math.max(0, 0.85 - p.userData.t); p.position.addScaledVector(p.userData.v, dt); p.rotation.x += dt * 6; if (p.position.y < 0.15) { p.position.y = 0.15; p.userData.v.multiplyScalar(0.5); } if (p.userData.t > 1.2) { scene.remove(p); parts.splice(i, 1); } }
  // trail
  if (S.trail > 0 && dt && player.moving > 0.5 && player.grounded && !onTread) { const t = TRAILS[S.trail]; const c = t.c === 'rainbow' ? new THREE.Color().setHSL((T * 0.5) % 1, 0.9, 0.6) : new THREE.Color(t.c); if (Math.random() < 0.6) { const p = new THREE.Mesh(partGeo, new THREE.MeshBasicMaterial({ color: c, transparent: true })); p.position.set(player.pos.x + rand(-0.3, 0.3), 0.3 + rand(0, 0.6), player.pos.z + rand(-0.3, 0.3)); p.userData.v = new THREE.Vector3(0, 0.5, 0); p.userData.t = 0.4; scene.add(p); parts.push(p); } }

  // guide chevrons
  guideTarget = null;
  if (S.tut <= 1) { let best = null, bd = 1e9; zoneRT[0].nests.forEach((n) => { if (n.egg && n.egg.state === 'nest') { const d = d2(n.pos, player.pos); if (d < bd) { bd = d; best = n.pos; } } }); guideTarget = best; }
  else if (S.tut === 2 && player.carry) guideTarget = new THREE.Vector3(0, 0, 0);
  else if (S.tut === 4) { const i = S.slots.findIndex((c) => c && c.egg && c.left <= 0); if (i >= 0) guideTarget = new THREE.Vector3(SLOT_POS[i][0], 0, SLOT_POS[i][1]); }
  else if (S.tut === 5) guideTarget = TREAD_POS;
  else if (player.carry) guideTarget = new THREE.Vector3(0, 0, 0);
  if (MODES && MODES.isArena()) guideTarget = null;
  if (guideTarget && !onTread) {
    const tgt = routeTo(player.pos, guideTarget); const dx = tgt.x - player.pos.x, dz = tgt.z - player.pos.z, D = Math.hypot(dx, dz); const yaw = Math.atan2(dx, dz);
    chevs.forEach((c, i) => { const s = 2.2 + i * 2.4; c.visible = s < D - 1; c.position.set(player.pos.x + (dx / D) * s, 0.12, player.pos.z + (dz / D) * s); c.rotation.y = yaw; c.material.opacity = 0.35 + 0.6 * Math.max(0, Math.sin(T * 5 - i * 0.7)); });
  } else chevs.forEach((c) => (c.visible = false));

  // HUD
  { const mt = fmt(S.money); if (mt !== $('money').textContent) { $('money').textContent = mt; if (S.money - (lastMoneyPop || 0) > Math.max(5, S.money * 0.01)) { lastMoneyPop = S.money; const bb = $('money').parentElement; bb.classList.remove('pop'); void bb.offsetWidth; bb.classList.add('pop'); } } } $('speed').textContent = fmt(S.speed);
  const bonus = trailBonus(); $('boostChip').style.display = bonus || boostOn() ? 'inline-block' : 'none'; $('boostChip').textContent = [bonus ? `(x${(1 + bonus).toFixed(bonus >= 9 ? 0 : 1)})` : '', boostOn() ? 'x2' : ''].filter(Boolean).join(' ');
  if (lastPh !== isNight) { lastPh = isNight; $('phI').innerHTML = isNight ? ICONS.sun : ICONS.moon; } $('phT').textContent = 'in ' + fmtT(phaseT);
  const ready = S.slots.filter((c) => c && c.egg && c.left <= 0).length; $('dEggs').textContent = ready; $('dEggs').classList.toggle('on', ready > 0);
  $('dPets').textContent = S.bag.pets.length; $('dPets').classList.toggle('on', S.bag.pets.length > 0);
  const newIdx = Object.keys(S.index).length - (S.seenIdx || 0); $('dIdx').textContent = newIdx; $('dIdx').classList.toggle('on', newIdx > 0);
  $('dBag').textContent = S.bag.eggs.length; $('dBag').classList.toggle('on', S.bag.eggs.length > 0);
  $('dDaily').classList.toggle('on', S.daily.last !== today());
  if (noticeT > 0) { noticeT -= dt || 0.016; if (noticeT <= 0) $('notice').textContent = ''; }
  $('goal').textContent = MODES && MODES.isArena() ? MODES.goal() : S.mode === 'break' ? (S.tut < 6 ? GOALS_B : '') : S.tut < 6 ? GOALS[Math.min(S.tut, 5)] : '';
  const zi = MODES && MODES.isArena() ? -1 : zoneAt(player.pos.z);
  if (zi !== lastZone) { lastZone = zi; if (zi >= 0) { const q = ZONES[zi]; const ok = effStat() >= q.rec; ribbon(q.name, `추천 속도 <span style="color:${ok ? '#7dff7d' : '#ff6b6b'}">${fmt(q.rec)}</span>`); } }
  if (ribT > 0) { ribT -= dt || 0.016; if (ribT <= 0) $('ribbon').classList.remove('on'); }
  const arenaNear = MODES && MODES.isArena() ? MODES.near : null; if (MODES && MODES.isArena()) { nearEgg = null; nearReady = -1; nearDragon = false; nearStall = false; }
  const ctxSteal = !!(nearEgg && !player.carry) || nearReady >= 0 || nearDragon || nearStall || nearPlace || !!nearStand || !!arenaNear;
  $('ctxSteal').style.display = ctxSteal ? 'flex' : 'none'; $('ctxStealL').textContent = arenaNear ? arenaNear.label : nearEgg && !player.carry ? (nearEgg.wild ? '잡기' : S.mode === 'break' ? '깨기' : '훔치기') : nearReady >= 0 ? '열기' : nearPlace ? '놓기' : nearDragon ? '먹이주기' : nearStand ? nearStand.n : '상점'; { const ci = arenaNear ? arenaNear.icon : nearEgg && !player.carry ? (S.mode === 'break' && !nearEgg.wild ? 'pick' : 'hand') : nearReady >= 0 ? 'egg' : nearPlace ? 'egg' : nearDragon ? 'dragon' : 'star'; if (ci !== lastCtx) { lastCtx = ci; $('ctxStealI').innerHTML = ICONS[ci]; } }
  $('ctxDrop').style.display = player.carry ? 'flex' : 'none';
  const chased = player.chasedBy && (player.chasedBy.state === 'chase' || player.chasedBy.state === 'attack');
  $('danger').style.opacity = chased ? 1 : 0;
  $('train').style.display = onTread ? 'block' : 'none';
  if (onTread) $('train').innerHTML = `👟 +${fmt(S.trail > 0 && boostOn() ? TREAD[S.tread].step * 2 + TREAD[S.tread].step * TRAILS[S.trail].mult : TREAD[S.tread].step * (boostOn() ? 2 : 1) * TRAILS[S.trail].mult)} / 걸음<div style="font-size:15px">조이스틱을 움직이면 내려와요</div>`;

  // camera
  if (recenterT > 0) { recenterT -= dt || 0.016; if (performance.now() - lastManualLook < 400) recenterT = 0; else { let dy = 0 - cam.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); cam.yaw += dy * Math.min(1, (dt || 0.016) * 3.5); cam.pitch = lerp(cam.pitch, 0.42, Math.min(1, (dt || 0.016) * 3)); } }
  const portrait = innerWidth < innerHeight; const dist = U(LAYOUT.cam.dist) * (portrait ? 1.35 : 1); const p = cam.pitch;
  const tgt = new THREE.Vector3(player.pos.x, player.av.g.position.y + 2.2, player.pos.z);
  const want = tgt.clone().add(new THREE.Vector3(-Math.sin(cam.yaw) * dist * Math.cos(p), dist * Math.sin(p), -Math.cos(cam.yaw) * dist * Math.cos(p)));
  if (!(MODES && MODES.isArena())) for (const w of WALLS) { if ((tgt.z - w) * (want.z - w) < 0) { const t = (w - tgt.z) / (want.z - tgt.z); const xc = tgt.x + (want.x - tgt.x) * t, yc = tgt.y + (want.y - tgt.y) * t; if (Math.abs(xc) > GATE - 2 || yc > 17) want.lerpVectors(tgt, want, Math.max(0.15, t - 0.12)); } }
  if (!(MODES && MODES.isArena())) for (const sx of [-1, 1]) { const mz = MAPZ0 + 1; if (want.z < mz) want.z = mz; if (Math.abs(want.x) > MAPX - 1) want.x = sx * Math.sign(want.x) * (MAPX - 1) * sx; }
  camPos.lerp(want, 1 - Math.pow(0.0005, dt || 0.016));
  camera.position.copy(camPos); if (shake > 0) { camera.position.x += rand(-1, 1) * shake; camera.position.y += rand(-1, 1) * shake; shake = Math.max(0, shake - (dt || 0.016) * 2); }
  camera.lookAt(tgt.x + Math.sin(cam.yaw) * 3, tgt.y, tgt.z + Math.cos(cam.yaw) * 3);
  { const ov = MODES && MODES.isArena() ? MODES.camera() : null; if (ov) { camera.position.copy(ov.pos); camera.lookAt(ov.look); if (ov.fov && camera.fov !== ov.fov) { camera.fov = ov.fov; camera.updateProjectionMatrix(); } } else if (camera.fov !== 60) { camera.fov = 60; camera.updateProjectionMatrix(); } }
  zoneRT.forEach((rt) => {
    const m = rt.monster; const cx = camera.position.x, cz = camera.position.z, px = player.pos.x, pz = player.pos.z;
    const vx = px - cx, vz = pz - cz, L = vx * vx + vz * vz || 1; const t = clamp(((m.pos.x - cx) * vx + (m.pos.z - cz) * vz) / L, 0, 1);
    const dd = Math.hypot(cx + vx * t - m.pos.x, cz + vz * t - m.pos.z); const block = t > 0.05 && dd < m.q.mon.h * 0.38 && d2(m.pos, player.pos) < 30;
    const f = lerp(m.fade, block ? 0.28 : 1, 0.15); if (Math.abs(f - m.fade) > 0.005) { m.fade = f; m.mats.forEach((mt) => { mt.opacity = f; mt.depthWrite = f > 0.95; }); }
  });
  sun.position.set(player.pos.x + 30, 55, player.pos.z - 20); sun.target.position.set(player.pos.x, 0, player.pos.z + 5);

  { const rx = -Math.cos(cam.yaw), rz = Math.sin(cam.yaw); AUD.listener(player.pos.x, player.pos.z, rx, rz); const zk = MODES && MODES.isArena() ? (S.mode === 'tower' ? 'lake' : 'forest') : zi >= 0 ? ZONES[zi].key : 'base'; AUD.update({ zone: zk, night: isNight, chased: !!chased, paused: paused || modal, mode: S.mode }); }
  saveT -= dt; if (saveT <= 0) { saveT = 5; save(); }
  if (composer) composer.render(); else renderer.render(scene, camera);
  if ($('reveal').classList.contains('show') && revObj) { revT += 0.016; revObj.rotation.y += 0.02; revObj.position.y = Math.sin(revT * 3) * 0.1; if (revPet) animatePet(revPet, revT, 0); revR.render(revScene, revCam); }
}
let dayMix = 0;
const MODE_CTX = { scene, world, S, player, box, group, M, MS, makeLabel, makeEgg, makeNest, makePet, makeMonster, animateMonster, makeAvatar, animateAvatar, addAccessory, checkerStud, glow, toast, ribbon, popup, burst, shellBurst, sfx, fmt, rollEgg, income, eggName, fullPetName, placeOwnedEgg, placeOwnedPet, showReveal, moveSpeed, effStat, rand, wpick, RARITY, SIZE, ZONES, SKINS, d2, clamp, lerp, vib, flyCoins, boostOn, shake: (v) => (shake = v), cam, AUD, renderer, camera, $, openModal, closeModals, save, isNightFn: () => isNight };
{ // combine arena mode plugins: each exposes the same API; the one whose isArena() is true is active
  const SUBS = [createModes(MODE_CTX), createTffa(MODE_CTX)]; const cur = () => SUBS.find((m) => m.isArena());
  MODES = {
    SUBS, get near() { const c = cur(); return c ? c.near : null; },
    bounds: () => cur()?.bounds(), ground: (x, z, y) => (cur() ? cur().ground(x, z, y) : 0), blocked: (x, z, y) => (cur() ? cur().blocked(x, z, y) : false),
    jumpVel: () => (cur() ? cur().jumpVel() : 15), extraJumps: () => (cur() ? cur().extraJumps() : 0), isArena: () => !!cur(),
    enter: (m) => cur()?.enter(m), goal: () => cur()?.goal() || '', drop: () => SUBS.some((m) => m.drop()), action: () => cur()?.action(), onSlap: () => cur()?.onSlap?.(),
    update: (dt, T) => cur()?.update(dt, T), camera: () => cur()?.camera?.(), hideHud: () => !!cur()?.hideHud?.(),
  };
}
EX = createExtras({ S, world, makeLabel, slotViews, SLOT_POS, RARITY, MUT, SIZE, ZONES, rollEgg, placeOwnedEgg, toast, sfx, fmt, eggName, fullPetName, save, isNight: () => isNight, fmtT });
createAccount({ S, KEY, save, toast, stopSave: () => { noSave = true; }, isNoSave: () => noSave });
if (MODES.isArena()) MODES.enter(S.mode);
renderPanels(); refreshBoards();
requestAnimationFrame(tick);
addEventListener('visibilitychange', () => { if (document.hidden) save(); });
addEventListener('beforeunload', save);
window.__game = { S, player, bots, zoneRT, eggs, ZONES, pickEgg, setNight, get phaseT() { return phaseT; }, set phaseT(v) { phaseT = v; }, openEgg, refreshSlots, upgrade };
