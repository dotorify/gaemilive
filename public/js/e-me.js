// e-me: my ant (name, colour, what I wear), the 알바생 / 상담사 ants, walking + camera, input,
// 평단 입력 + 수익 chip, 커피값 panel, 후원 모자.
import { G, $ } from './g.js';
import { stepWalk, route, regionOf, boundsOf, pushOutStudio, WALK } from './studio.js';
import { ARC, SCREENS, arcPt, mktAt, ROOM as LROOM } from './lounge.js';
const T = window.THREE;

/* ---------------- me: a random ant name, kept in this browser ---------------- */
const ADJ = ['존버하는', '물타는', '느긋한', '설레는', '침착한', '단타치는', '졸린', '꼼꼼한', '배고픈', '조용한', '성실한', '떨리는'];
const NOUN = ['개미', '일개미', '왕개미', '불개미', '동학개미', '서학개미'];
// the room server accepts exactly these names
const NAMES = new Set(ADJ.flatMap(a => NOUN.map(n => a + ' ' + n)));
// 후원 코드: made by the room from this browser's key (no 0 O 1 I L)
const CODE_RE = /^[ABCDEFGHJKMNPQRSTUVWXYZ2-9]{6}$/;
const ME_KEY = 'gaemi-me';

const pick = arr => arr[(Math.random() * arr.length) | 0];
const freshName = () => pick(ADJ) + ' ' + pick(NOUN);
function storeMe(obj){ try { localStorage.setItem(ME_KEY, JSON.stringify(obj)); } catch (e) {} }
function saveMe(){ storeMe(me); }

// slots: g hands, b back, k neck, w head (0 = nothing). Older saves only had the hands as glow / spear / bag.
function cleanWear(saved){
  const out = { g: 0, b: 0, k: 0, w: 0 };
  const w = saved && saved.wear;
  if (w && typeof w === 'object'){
    for (const f of G.WEAR) if (G.fitsSlot(f, w[f])) out[f] = w[f];
  } else if (saved){
    out.g = saved.glow === true ? 1 : saved.spear === true ? 2 : saved.bag === true ? 3 : 0;
  }
  return out;
}
function loadMe(){
  const nBody = G.BODY.length;
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(ME_KEY) || 'null'); } catch (e) {}
  if (saved && typeof saved.name === 'string' && Number.isInteger(saved.color)){
    const m = {
      name: NAMES.has(saved.name) ? saved.name : freshName(),
      color: (saved.color % nBody + nBody) % nBody,
      avg: G.cleanAvg(saved.avg), qty: G.cleanQty(saved.qty),
      wear: cleanWear(saved),
      hat: saved.hat === true, hatOff: saved.hatOff === true, shadesOff: saved.shadesOff === true,
      code: typeof saved.code === 'string' && CODE_RE.test(saved.code) ? saved.code : null,
      look: G.LOOK_IDS.includes(saved.look) ? saved.look : null,
    };
    if (m.name !== saved.name || m.color !== saved.color) storeMe(m);
    return m;
  }
  const fresh = { name: freshName(), color: (Math.random() * nBody) | 0, avg: null, qty: null, wear: cleanWear(null),
    hat: false, hatOff: false, shadesOff: false, code: null, look: null };
  storeMe(fresh);
  return fresh;
}

/* ---------------- KORU (도토리), 접속 보상 티켓, the ring ---------------- */
// l: tickets held. The room tells me b/i/l after I walk in ({t:koru}); until then I own nothing.
const KORU = { b: 0, i: 0, l: 0, known: false, buying: 0, scratching: false };
const LOTTO_MAX = 6, LOTTO_PCT = 10, LOTTO_WIN = 1;
const LOTTO_ITEM = { kind: 'lotto', name: '접속 보상 티켓', short: '보상 티켓' };
// one ticket every 10 minutes; lp (ms) as of performance.now() = at
const RING = { every: 600000, lp: 0, at: 0, live: false, asking: false, askAt: 0, retry: 0 };

const owns = id => KORU.known && (KORU.i & (1 << id)) !== 0;
const myItem = f => { const v = me.wear[f]; return v && owns(v) ? v : 0; };
function wearMine(){
  player.setProp(myItem('g'));
  for (const f of ['b', 'k', 'w']) player.setWear(f, myItem(f));
}

let me = null, player = null, shopKeeper = null, agent = null;

/* ---------------- the 알바생's bow and the 상담사's suit ---------------- */
function addKeeperBow(ant){
  const satin = new T.MeshStandardMaterial({ color: G.lin('#ff7396'), roughness: 0.34 });
  const knotMat = new T.MeshStandardMaterial({ color: G.lin('#e8577c'), roughness: 0.4 });
  const loopGeo = side => {
    const s = new T.Shape(), p = (x, y) => [side * x, y];
    s.moveTo(...p(0.004, 0.007));
    s.bezierCurveTo(...p(0.02, 0.033), ...p(0.048, 0.041), ...p(0.057, 0.026));
    s.bezierCurveTo(...p(0.066, 0.01), ...p(0.066, -0.012), ...p(0.056, -0.026));
    s.bezierCurveTo(...p(0.046, -0.039), ...p(0.02, -0.031), ...p(0.004, -0.007));
    s.closePath();
    const g = new T.ExtrudeGeometry(s, { depth: 0.008, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.0045, bevelSegments: 3, curveSegments: 14 });
    return [g, new T.Matrix4().makeTranslation(0, 0, -0.004)];
  };
  const bow = new T.Group(), knot = new T.Mesh(G.SPH, knotMat);
  knot.scale.set(0.016, 0.021, 0.013); knot.position.z = 0.006;
  bow.add(new T.Mesh(G.bakeGeo([loopGeo(1), loopGeo(-1)]), satin), knot);
  // sits on the head ellipsoid (centre 0, 0.24, 0.03; radii 0.27, 0.25, 0.26), up on its right
  const dir = new T.Vector3(-0.62, 0.66, 0.42).normalize();
  const pos = new T.Vector3(0.27 * dir.x, 0.24 + 0.25 * dir.y, 0.03 + 0.26 * dir.z);
  const fwd = new T.Vector3(dir.x / 0.27, dir.y / 0.25, dir.z / 0.26).normalize().add(new T.Vector3(0, 0, 0.6)).normalize();
  const ax = new T.Vector3(1, 0, 0).addScaledVector(fwd, -fwd.x).normalize();
  const ay = new T.Vector3().crossVectors(fwd, ax);
  ax.applyAxisAngle(fwd, 0.38); ay.applyAxisAngle(fwd, 0.38);
  bow.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(ax, ay, fwd));
  bow.position.copy(pos).addScaledVector(fwd, 0.004);
  ant.p.acc.add(bow);
}

function dressAgent(ant){
  const P = ant.p, lin = G.lin, SPH = G.SPH, bakeGeo = G.bakeGeo, place = G.place, SHADES = G.SHADES;
  const mat = (hex, o) => new T.MeshStandardMaterial(Object.assign({ color: lin(hex), roughness: 0.6 }, o || {}));
  const navy = mat('#1c2740', { roughness: 0.62 }), shirt = mat('#f4f2ec', { roughness: 0.55 });
  const shoe = mat('#121316', { roughness: 0.3, metalness: 0.15 });
  const tieMat = mat('#1f9a52', { roughness: 0.4 }), gold = mat('#c9a24a', { roughness: 0.3, metalness: 0.6 });
  const Q0 = new T.Quaternion(), ONE = new T.Vector3(1, 1, 1), v3 = (x, y, z) => new T.Vector3(x, y, z);
  const eul = (x, y, z) => new T.Quaternion().setFromEuler(new T.Euler(x, y, z));

  // jacket: the thorax ellipsoid a bit bigger, painted per texel (shirt V, lapels, button, breast pocket)
  const JR = [0.203, 0.25, 0.181];
  const vHalf = y => Math.max(0, 0.085 * (y - 0.62) / 0.34);
  const lapW = y => { const t = Math.min(1, Math.max(0, (y - 0.62) / 0.28)); return 0.05 * t * t * (3 - 2 * t); };
  const W = 1024, H = 512, jc = document.createElement('canvas'); jc.width = W; jc.height = H;
  const jx = jc.getContext('2d'); jx.fillStyle = '#1c2740'; jx.fillRect(0, 0, W, H);
  const img = jx.createImageData(W / 2, H), px = img.data;
  const rgb = h => [1, 3, 5].map(i => parseInt(h.substr(i, 2), 16));
  const NAVY = rgb('#1c2740'), LAPEL = rgb('#161f35'), EDGE = rgb('#3a4b73'), SHIRT = rgb('#f4f2ec'), SHADE = rgb('#cfccc3'), DARK = rgb('#0e1322');
  for (let r = 0; r < H; r++){
    const th = Math.PI * (r + 0.5) / H, st = Math.sin(th), Y = 0.72 + Math.cos(th) * JR[1], v = vHalf(Y), lw = lapW(Y);
    for (let c = 0; c < W / 2; c++){   // front half only; the back stays navy
      const X = -Math.cos(2 * Math.PI * (c + 0.5) / W) * st * JR[0], ax = Math.abs(X), bt = Math.hypot(X, Y - 0.598);
      let col = NAVY;
      if (ax < v) col = ax > v - 0.005 ? SHADE : SHIRT;
      else if (ax < v + lw) col = ax > v + lw - 0.0035 ? EDGE : LAPEL;
      if (bt < 0.012) col = bt > 0.0085 ? EDGE : DARK;
      if (X > 0.1 && X < 0.155 && Math.abs(Y - 0.775 - (X - 0.1) * 0.1) < 0.003) col = DARK;
      const k = (r * W / 2 + c) * 4;
      px[k] = col[0]; px[k + 1] = col[1]; px[k + 2] = col[2]; px[k + 3] = 255;
    }
  }
  jx.putImageData(img, 0, 0);
  const jacket = new T.SphereGeometry(1, 48, 36); jacket.scale(JR[0], JR[1], JR[2]); jacket.translate(0, 0.72, 0);
  P.body.add(new T.Mesh(jacket, new T.MeshStandardMaterial({ map: G.canvasTex(jc), roughness: 0.62 })));

  // tie: a thin blade lying on the shirt, narrow at the knot, tucked under the V; knot + lapel pin
  const TR = JR.map(r => r + 0.0035), NI = 6, NJ = 32, pos = [], idx = [];
  const tieHalf = y => Math.min(0.013 + 0.0737 * (0.885 - y), Math.max(0, vHalf(y) - 0.0045));
  for (let j = 0; j <= NJ; j++){
    const y = 0.885 - 0.265 * j / NJ, hw = tieHalf(y);
    for (let i = 0; i <= NI; i++){
      const u = i / NI * 2 - 1, x = u * hw;
      pos.push(x, y, TR[2] * Math.sqrt(Math.max(0, 1 - (x / TR[0]) ** 2 - ((y - 0.72) / TR[1]) ** 2)) + 0.0022 * (1 - u * u));
    }
  }
  for (let j = 0; j < NJ; j++) for (let i = 0; i < NI; i++){
    const a = j * (NI + 1) + i, b = a + NI + 1;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const blade = new T.BufferGeometry();
  blade.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); blade.setIndex(idx); blade.computeVertexNormals();
  P.body.add(new T.Mesh(bakeGeo([
    [blade, new T.Matrix4()],
    [SPH, place(v3(0, 0.897, 0.131), eul(-0.6, 0, 0), v3(0.018, 0.016, 0.0095))],
    [SPH, place(v3(0.083, 0.845, 0.141), eul(0, 0.45, 0), v3(0.012, 0.012, 0.005))],
  ]), tieMat));

  // sleeves with white cuffs, trousers, black shoes
  const sleeve = bakeGeo([
    [new T.CylinderGeometry(0.057, 0.05, 0.275, 14, 1, true), place(v3(0, -0.1325, 0), Q0, ONE)],
    [new T.SphereGeometry(0.057, 14, 7, Math.PI / 14, Math.PI * 2, 0, Math.PI / 2), place(v3(0, 0.005, 0), Q0, ONE)],
  ]);
  const cuff = new T.CylinderGeometry(0.051, 0.051, 0.03, 14), leg = new T.CylinderGeometry(0.05, 0.047, 0.5, 12);
  for (const arm of [P.armL, P.armR]){
    arm.add(new T.Mesh(sleeve, navy));
    const c = new T.Mesh(cuff, shirt); c.position.y = -0.285; arm.add(c);
  }
  for (const lg of [P.legL, P.legR]){
    const tr = new T.Mesh(leg, navy); tr.position.y = -0.14; lg.add(tr);
    const sh = new T.Mesh(SPH, shoe); sh.scale.set(0.075, 0.047, 0.104); sh.position.set(0, -0.42, 0.03); lg.add(sh);
  }

  // round gold glasses where the 선글라스 sit, with faint clear lenses
  const rimAt = sd => place(v3(SHADES.x * sd, SHADES.y, SHADES.z), eul(0, SHADES.yaw * sd, 0), ONE);
  const temple = sd => {
    const A = v3(0.169 * sd, 0.268, 0.333), B = v3(0.262 * sd, 0.262, 0.07), d = B.clone().sub(A);
    const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.clone().normalize());
    return [new T.CylinderGeometry(0.0055, 0.0055, 1, 6), place(A.clone().add(B).multiplyScalar(0.5), q, v3(1, d.length(), 1))];
  };
  P.head.add(new T.Mesh(bakeGeo([
    [new T.TorusGeometry(0.07, 0.0075, 8, 32), rimAt(-1)],
    [new T.TorusGeometry(0.07, 0.0075, 8, 32), rimAt(1)],
    [new T.TorusGeometry(0.032, 0.006, 6, 16, Math.PI), place(v3(0, SHADES.y + 0.002, SHADES.z + 0.006), Q0, ONE)],
    temple(-1), temple(1),
  ]), gold));
  P.head.add(new T.Mesh(
    bakeGeo([-1, 1].map(sd => [new T.CircleGeometry(0.067, 28), place(v3(SHADES.x * sd, SHADES.y, SHADES.z - 0.001), eul(0, SHADES.yaw * sd, 0), ONE)])),
    new T.MeshStandardMaterial({ color: '#cfe6ff', roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.16, depthWrite: false })));
}

/* ---------------- walking ---------------- */
const clampV = (v, a, b) => Math.max(a, Math.min(b, v));
function angleLerp(a, b, k){
  const d = ((b - a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
  return a + d * k;
}
// keep a facing in [-π, π)
function wrapA(a){ const t = Math.PI * 2; return ((a + Math.PI) % t + t) % t - Math.PI; }

const keys = new Set();
const SPEED = 3.2;
let camYaw = 0, camPitch = 0.2, camDist = 7.4;

// shop counter: walk round it (pushed out by the front or the side, whichever is nearer)
function offCounter(p){
  if (!G.FEATURES.corners) return;
  const S = G.SHOP, x0 = S.x0 - 0.28, z0 = S.z0 - 0.28;
  if (p.x <= x0 || p.z <= z0) return;
  if (p.z - z0 <= p.x - x0) p.z = z0; else p.x = x0;
}
// the 상담 desk, mirrored
function offDesk2(p){
  if (!G.FEATURES.corners) return;
  const D = G.DESK2, x1 = D.x1 + 0.28, z0 = D.z0 - 0.28;
  if (p.x >= x1 || p.z <= z0) return;
  if (p.z - z0 <= x1 - p.x) p.z = z0; else p.x = x1;
}
function updatePlayer(dt){
  const ROOM = G.ROOM;
  let fw = 0, sd = 0;
  if (keys.has('KeyW') || keys.has('ArrowUp')) fw += 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) fw -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) sd += 1;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) sd -= 1;
  let vx = 0, vz = 0;
  const tg = G.target;
  if (fw || sd){
    G.target = null; player.sitting = false;
    const fx = -Math.sin(camYaw), fz = -Math.cos(camYaw), rx = -fz, rz = fx;
    vx = fx * fw + rx * sd; vz = fz * fw + rz * sd;
    const l = Math.hypot(vx, vz); vx = vx / l * SPEED; vz = vz / l * SPEED;
  } else if (tg){
    const dx = tg.x - player.x, dz = tg.z - player.z, d = Math.hypot(dx, dz);
    if (d < 0.04){
      player.x = tg.x; player.z = tg.z;
      if (tg.via && tg.via.length){ const nx = tg.via.shift(); tg.x = nx.x; tg.z = nx.z; return; }   // on to the next waypoint
      if (tg.seat >= 0){ player.sitting = true; const se = G.seats[tg.seat]; player.seatFace = se && se.face != null ? se.face : Math.PI; }
      if (tg.shop){ player.r = 0; camYaw = Math.PI + 0.35; G.openInv(); }      // at the counter: face it, the shop opens
      if (tg.desk2){ player.r = 0; camYaw = Math.PI - 0.35; G.openConsult(); } // at the 상담 desk, from the other side
      G.target = null;
    } else {
      const sp = Math.min(SPEED, d / Math.max(dt, 1e-3));
      vx = dx / d * sp; vz = dz / d * sp;
    }
  }
  if (vx || vz){
    // the main room, the corridor through the doorway left of the board, the 시황룸: slide along their walls
    stepWalk(player, player.x + vx * dt, player.z + vz * dt);
    offCounter(player); offDesk2(player); G.pushOut(player); pushOutStudio(player);   // trees, plants, the studio set too
    player.r = wrapA(angleLerp(player.r, Math.atan2(vx, vz), 1 - Math.exp(-dt * 14)));
    player.speed = Math.hypot(vx, vz);
  } else player.speed = 0;
  if (player.sitting && !G.target) player.r = wrapA(angleLerp(player.r, player.seatFace ?? Math.PI, 1 - Math.exp(-dt * 10)));
}

/* ---------------- camera: third person behind me ---------------- */
let camPos = null, camLook = null, wantPos = null, wantLook = null;
// portrait phones get a wider lens so the whole board fits from the benches
function baseFov(){ return G.camera.aspect < 0.8 ? 76 : 55; }
function updateCamera(dt){
  const camera = G.camera, ROOM = G.ROOM;
  const fov = baseFov();
  const hy = (player.sitting ? 1.25 : 1.5) + (player.fy || 0);
  wantPos.set(
    player.x + Math.sin(camYaw) * Math.cos(camPitch) * camDist,
    hy + 0.6 + Math.sin(camPitch) * camDist,
    player.z + Math.cos(camYaw) * Math.cos(camPitch) * camDist);
  // keep the camera inside the space I'm in (the corridor is narrow: it slides along it)
  const B = boundsOf(regionOf(player.x, player.z)), big = B === boundsOf('main');
  wantPos.x = clampV(wantPos.x, B.x0 + 0.3, B.x1 - 0.3);
  wantPos.z = clampV(wantPos.z, B.z0 + (big ? 0.5 : 0.15), B.z1 - (big ? 0.3 : 0.15));
  wantPos.y = clampV(wantPos.y, 0.6, (B.h || ROOM.h) - 0.4);
  if (big) G.clampRoom(wantPos, 0.3, 0.6);   // (the curved front wall)
  wantLook.set(player.x, hy + 1.75, player.z);
  const k = 1 - Math.exp(-dt * 6);
  camPos.lerp(wantPos, k); camLook.lerp(wantLook, k);
  camera.position.copy(camPos); camera.lookAt(camLook);
  if (Math.abs(camera.fov - fov) > 0.05){ camera.fov += (fov - camera.fov) * k; camera.updateProjectionMatrix(); }
}

/* ---------------- input ---------------- */
let ray = null, ndc = null, hintEl = null, hintGone = false;
function dropHint(){ if (!hintGone){ hintGone = true; hintEl.classList.add('gone'); } }

function rayFrom(cx, cy){
  const rect = G.canvas.getBoundingClientRect();
  ndc.set((cx - rect.left) / rect.width * 2 - 1, -((cy - rect.top) / rect.height) * 2 + 1);
  ray.setFromCamera(ndc, G.camera);
}
function showMarker(x, z){ G.marker.position.set(x, 0.02 + (G.floorY ? G.floorY(x, z) : 0), z); G.markerT = 1; }
function walkTo(t){
  // another space: through the doorway and the corridor, waypoint by waypoint
  const pts = route({ x: player.x, z: player.z }, t);
  if (pts.length > 1){ const end = { ...t }; t = { ...t, x: pts[0].x, z: pts[0].z, via: [...pts.slice(1, -1), end] }; }
  G.target = t; player.sitting = false; showMarker(pts[pts.length - 1].x, pts[pts.length - 1].z);
}

function tapAt(cx, cy){
  rayFrom(cx, cy);
  const floorMesh = G.floorMesh, shopHits = G.shopHits, deskHits = G.deskHits, SHOP = G.SHOP, DESK2 = G.DESK2;
  const hits = ray.intersectObjects([G.seatMesh, floorMesh, ...(G.extraFloors || []), ...(G.studioSeatMesh ? [G.studioSeatMesh] : []), ...G.adTargets(), ...shopHits, ...deskHits], false);
  const corners = G.FEATURES.corners, keeper = corners && ray.intersectObject(shopKeeper.g, true)[0], ag = corners && ray.intersectObject(agent.g, true)[0];
  if (keeper && (!hits.length || keeper.distance < hits[0].distance)) hits.unshift(keeper);
  if (ag && (!hits.length || ag.distance < hits[0].distance)) hits.unshift(ag);
  // tappable things on screens (the 시황 screen's 듣기 button) come first when they're the nearest
  const tt = G.tapTargets || [];
  if (tt.length){
    const th = ray.intersectObjects(tt.map(t => t.obj), false)[0];
    if (th && (!hits.length || th.distance <= hits[0].distance + 0.05)){
      const t = tt.find(q => q.obj === th.object);
      if (t && t.tap(th)){ dropHint(); return; }
    }
  }
  if (!hits.length) return;
  const h = hits[0], obj = h.object;
  // ad board offer → 광고 문의 link; an ad with a link → its card (no walking)
  if (G.adTexts.includes(obj)){ G.openAdLink(); dropHint(); return; }
  if (obj.userData.ad){ openAdCard(obj.userData); dropHint(); return; }
  // the 상담 corner (상담사, desk, or floor near it): walk up, then the 상담 opens
  if (corners && (h === ag || deskHits.includes(obj) || (obj === floorMesh && h.point.x < DESK2.x1 + 0.3 && h.point.z > DESK2.z0 - 0.3))){
    walkTo({ x: DESK2.front.x, z: DESK2.front.z, seat: -1, desk2: true });
    dropHint(); return;
  }
  // the shop corner: walk to the counter, then the shop opens
  if (corners && (h === keeper || shopHits.includes(obj) || (obj === floorMesh && h.point.x > SHOP.x0 - 0.3 && h.point.z > SHOP.z0 - 0.3))){
    walkTo({ x: SHOP.front.x, z: SHOP.front.z, seat: -1, shop: true });
    dropHint(); return;
  }
  if (G.studioSeatMesh && obj === G.studioSeatMesh && h.instanceId != null){
    const i = obj.userData.seatBase + h.instanceId, se = G.seats[i];
    if (se) walkTo({ x: se.x, z: se.z, seat: i });
  } else if (obj === G.seatMesh && h.instanceId != null){
    let best = -1, bd = Infinity;
    G.seats.forEach((s, i) => {
      if (s.bench !== h.instanceId) return;
      const d = Math.abs(s.x - h.point.x);
      if (d < bd){ bd = d; best = i; }
    });
    if (best >= 0){ const s = G.seats[best]; walkTo({ x: s.x, z: s.z, seat: best }); }
  } else {
    const ROOM = G.ROOM;
    const onMain = obj === floorMesh;
    const to = onMain ? G.clampRoom({ x: h.point.x, z: h.point.z, seat: -1 }, 0.6, 1.4)
      : { x: h.point.x, z: h.point.z, seat: -1 };
    if (!onMain){ const W = WALK.find(w => w.name === regionOf(to.x, to.z)) || WALK[0]; to.x = clampV(to.x, W.x0, W.x1); to.z = clampV(to.z, W.z0, W.z1); }
    G.pushOut(to); pushOutStudio(to);   // a tap on a pot or the desk: stop beside it
    walkTo(to);
  }
  dropHint();
}

/* ad card: name + where it goes + 이동하기. Closes on ✕, Esc, any press on the room, 8 s, or the ad going away */
let adCard, adCardName, adCardTo, adGo, adCardT = 0;
function adWhere(url){
  try {
    const u = new URL(url), host = u.hostname.replace(/^www\./, '');
    const ig = host === 'instagram.com' && /^\/([A-Za-z0-9._]+)\/?$/.exec(u.pathname);
    if (ig) return '인스타그램 @' + ig[1];
    return host + decodeURIComponent(u.pathname).replace(/\/$/, '') + (u.search ? '?…' : '');
  } catch (e) { return url; }
}
function openAdCard(d){
  const a = d.ad;
  if (!a.link) return;
  adCardName.textContent = a.name || adWhere(a.link);
  adCardTo.textContent = a.name ? adWhere(a.link) : '';
  adGo.href = a.link;
  G.adsState.card = d.key; adCard.hidden = false; G.toastEl.hidden = true;
  clearTimeout(adCardT); adCardT = setTimeout(closeAdCard, 8000);
}
function closeAdCard(){ G.adsState.card = null; clearTimeout(adCardT); adCard.hidden = true; }

const EMOTE_KEYS = { Digit1: 'gazua', Digit2: 'shoulder', Digit3: 'clap' };
const ACT_KEYS = { KeyE: 'seat', KeyF: 'front', KeyM: 'memo' };
// the dock: sit in the nearest free seat, face the screens, write a memo, go somewhere
const mid = s => (s.a0 + s.a1) / 2;
const SCREEN_AT = a => arcPt(a, ARC.r - 0.3);
const GO = {
  kr: () => ({ to: arcPt(mid(SCREENS.board), 19.4), look: SCREEN_AT(mid(SCREENS.board)), name: '국장' }),
  news: () => ({ to: arcPt(0, 17.9), look: SCREEN_AT(0), name: '뉴스룸' }),
  coin: () => ({ to: arcPt(mid(SCREENS.coins), 19.4), look: SCREEN_AT(mid(SCREENS.coins)), name: '코인장' }),
  mkt: () => ({ to: mktAt(SCREENS.mkt.w / 2, 14.6), look: mktAt(SCREENS.mkt.w / 2, ARC.r - 0.3), name: '시장 한눈에' }),
  ads: () => ({ to: { x: ARC.cx + 12, z: ARC.cz + 5.3 }, look: { x: LROOM.x1, z: ARC.cz + 5.3 }, name: '홍보 스크린' }),
  memo: () => ({ to: { x: ARC.cx, z: LROOM.z1 - 6 }, look: { x: ARC.cx, z: LROOM.z1 }, name: '메모판' }),
};
// turn the camera so it looks at (x, z) over my shoulder, from where I stand (or will stand)
function lookToward(x, z, from){
  const p = from || player;
  camYaw = Math.atan2(p.x - x, p.z - z); camPitch = 0.22;
}
function seatNearest(){
  const taken = [...G.others.values()].filter(a => a.sitting).map(a => [a.x, a.z]);
  let best = -1, bd = Infinity;
  G.seats.forEach((s, i) => {
    if (taken.some(([x, z]) => Math.hypot(x - s.x, z - s.z) < 0.45)) return;
    if (player.sitting && Math.hypot(player.x - s.x, player.z - s.z) < 0.3) return;
    const d = Math.hypot(player.x - s.x, player.z - s.z);
    if (d < bd){ bd = d; best = i; }
  });
  if (best < 0){ G.toast('지금은 빈자리가 없어요'); return; }
  const s = G.seats[best];
  walkTo({ x: s.x, z: s.z, seat: best });
  lookToward(ARC.cx, ARC.cz - ARC.r, s);
}
function goPlace(k){
  const g = GO[k] && GO[k]();
  if (!g) return;
  walkTo({ x: g.to.x, z: g.to.z, seat: -1 });
  lookToward(g.look.x, g.look.z, g.to);
  document.querySelectorAll('[data-go]').forEach(b => b.classList.toggle('on', b.dataset.go === k));
  setTimeout(() => document.querySelectorAll('[data-go]').forEach(b => b.classList.remove('on')), 2500);
  G.toast(g.name + '(으)로 가요');
}
function doAct(id, btn){
  if (id === 'seat') seatNearest();
  else if (id === 'front') lookToward(ARC.cx, ARC.cz - ARC.r);
  else if (id === 'memo'){ if (G.openMemo) G.openMemo(); }
  else if (id === 'go'){ const d = document.getElementById('dock'), on = !d.classList.contains('go-open'); d.classList.toggle('go-open', on); if (btn) btn.setAttribute('aria-expanded', String(on)); return; }
  dropHint();
}
const WALK_KEYS = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
const emoteBtns = {};
function doEmote(id){
  if (!G.hasOwn(G.EMOTES, id)) return;
  player.play(id);
  G.sendEmote(id);
  const b = emoteBtns[id];
  if (b){ b.classList.add('fired'); clearTimeout(b._t); b._t = setTimeout(() => b.classList.remove('fired'), 600); }
}

function onKeyDown(e){
  if (e.metaKey || e.ctrlKey || e.altKey || G.blocked) return;
  const esc = e.key === 'Escape';
  if (!adCard.hidden && esc){ e.preventDefault(); closeAdCard(); return; }
  // 평단 / 커피값 open: keys never walk; Esc closes
  if (!avgPanel.hidden){ if (esc){ e.preventDefault(); closeAvg(true); } return; }
  if (!coffeePanel.hidden){ if (esc){ e.preventDefault(); closeCoffee(true); } return; }
  // 예측 / 인벤토리 / 상담 only have buttons, so walking still works while they're open
  if (!G.predPanel.hidden && esc){ e.preventDefault(); G.closePred(true); return; }
  if (!G.invPanel.hidden && esc){ e.preventDefault(); G.closeInv(true); return; }
  if (!G.consultPanel.hidden && esc){ e.preventDefault(); G.closeConsult(true); return; }
  if (esc && (!G.blockedPanel.hidden || G.logSel)){
    e.preventDefault(); G.blockedPanel.hidden = true; G.logSel = null; G.renderLog(false); return;
  }
  if (e.target && e.target.closest && e.target.closest('input, textarea, select')) return;
  if (EMOTE_KEYS[e.code]){ if (!e.repeat) doEmote(EMOTE_KEYS[e.code]); return; }
  if (ACT_KEYS[e.code]){ if (!e.repeat) doAct(ACT_KEYS[e.code]); return; }
  // Enter jumps into the chat box (not while a button or link has focus)
  if (e.key === 'Enter' && (e.target === document.body || e.target === G.canvas) && !G.chatBar.hidden && !G.chatInput.disabled){
    e.preventDefault(); G.chatInput.focus({ preventScroll: true }); return;
  }
  if (WALK_KEYS.includes(e.code)){
    keys.add(e.code); dropHint();
    if (e.code.startsWith('Arrow')) e.preventDefault();
  }
}

function bindPointer(){
  const canvas = G.canvas, pointers = new Map();
  let drag = null, pinchD = 0, hoverAt = 0;
  canvas.addEventListener('pointerdown', e => {
    if (!adCard.hidden) closeAdCard();
    canvas.focus({ preventScroll: true });
    try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 1) drag = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, moved: false };
    else if (pointers.size === 2){
      drag = null;
      const [a, b] = [...pointers.values()];
      pinchD = Math.hypot(a.x - b.x, a.y - b.y);
    }
  });
  canvas.addEventListener('pointermove', e => {
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2){
      const [a, b] = [...pointers.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinchD > 0 && d > 0) camDist = clampV(camDist * pinchD / d, 3, 16);
      pinchD = d; return;
    }
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    drag.x = e.clientX; drag.y = e.clientY;
    if (!drag.moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 6){ drag.moved = true; canvas.classList.add('dragging'); }
    if (drag.moved){
      camYaw -= dx * 0.006;
      camPitch = clampV(camPitch + dy * 0.004, -0.05, 0.95);
      dropHint();
    }
  });
  const endPointer = (e, cancelled) => {
    if (!pointers.has(e.pointerId)) return;
    pointers.delete(e.pointerId);
    if (drag && !drag.moved && !cancelled && pointers.size === 0) tapAt(e.clientX, e.clientY);
    if (pointers.size === 0){ drag = null; pinchD = 0; canvas.classList.remove('dragging'); }
  };
  canvas.addEventListener('pointerup', e => endPointer(e, false));
  canvas.addEventListener('pointercancel', e => endPointer(e, true));
  canvas.addEventListener('wheel', e => { e.preventDefault(); camDist = clampV(camDist * (1 + e.deltaY * 0.0012), 3, 16); }, { passive: false });
  // mouse over a linked ad (or the ad offer): a hand cursor, checked at most every 80 ms
  canvas.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse' || pointers.size) return;
    const now = performance.now(); if (now - hoverAt < 80) return; hoverAt = now;
    rayFrom(e.clientX, e.clientY);
    const tt = G.tapTargets || [], th = tt.length ? ray.intersectObjects(tt.map(t => t.obj), false)[0] : null;
    const overTap = !!(th && tt.find(q => q.obj === th.object && q.hover && q.hover(th)));
    canvas.classList.toggle('link', overTap || ray.intersectObjects(G.adTargets(), false).length > 0);
  });
  canvas.addEventListener('pointerleave', () => canvas.classList.remove('link'));
}

/* ---------------- 평단 입력 + 수익 chip ---------------- */
let avgBtn, avgPanel, avgForm, avgPrice, avgQty, avgHint, avgClear, pnlEl, pnlName, pnlVal, AVG_HINT = '';
const AVG_OVER = '평단은 1,000만 원 미만으로 입력해 주세요.';
const digitsOf = s => s.replace(/[^\d]/g, '');
function avgStock(){ const r = avgForm.querySelector('input[name="avgStock"]:checked'); return r ? r.value : 'SMSN'; }
function avgPlaceholder(){
  const v = G.view(G.STOCK_BY[avgStock()]);
  avgPrice.placeholder = v.p != null ? '예: ' + G.won(v.p) : '평단을 입력하세요';
}
function setHint(msg, err){ avgHint.textContent = msg; avgHint.classList.toggle('err', !!err); }
const typedPrice = () => +digitsOf(avgPrice.value);
const typedQty = () => +digitsOf(avgQty.value) || null;
// "+1,234,000원 (+5.67%)", or just the % without a quantity; null before the price is known
function pnlOf(avg, qty){
  const v = avg ? G.view(G.STOCK_BY[avg.s]) : null;
  if (!v || v.p == null) return null;
  const pct = (v.p / avg.p - 1) * 100, gain = (v.p - avg.p) * (qty || 0);
  const amt = (gain > 0 ? '+' : gain < 0 ? '-' : '') + G.won(Math.abs(gain)) + '원';
  return { text: qty ? amt + ' (' + G.fmtPct(pct) + ')' : G.fmtPct(pct), dir: G.signDir(pct) };
}
function renderPnl(){
  const r = pnlOf(me.avg, me.qty);
  pnlEl.hidden = !r;
  if (!r) return;
  pnlName.textContent = G.STOCK_BY[me.avg.s].short;
  if (pnlVal.textContent !== r.text) pnlVal.textContent = r.text;
  pnlVal.className = r.dir;
}
function previewHint(){
  const n = typedPrice();
  if (n > G.AVG_MAX){ setHint(AVG_OVER, true); return; }
  if (n >= 1e4){
    const a = { s: avgStock(), p: n }, q = typedQty(), r = q ? pnlOf(a, q) : null;
    setHint('이름 위에 "' + G.avgLabel(a) + '"으로 표시돼요.' + (r ? ' 지금 수익 ' + r.text : ''), false);
  } else setHint(AVG_HINT, false);
}
function openAvg(){
  closeCoffee(false); G.closeKoruPanels();
  const cur = me.avg;
  avgForm.querySelector('input[value="' + (cur ? cur.s : 'SMSN') + '"]').checked = true;
  avgPrice.value = cur ? G.won(cur.p) : '';
  avgQty.value = cur && me.qty ? G.won(me.qty) : '';
  avgClear.hidden = !cur;
  previewHint(); avgPlaceholder();
  avgPanel.hidden = false; avgBtn.setAttribute('aria-expanded', 'true');
  dropHint();
  setTimeout(() => { try { avgPrice.focus({ preventScroll: true }); } catch (e) {} }, 0);
}
function closeAvg(refocus){
  if (avgPanel.hidden) return;
  avgPanel.hidden = true; avgBtn.setAttribute('aria-expanded', 'false');
  if (refocus) avgBtn.focus({ preventScroll: true });
}
// the 평단 goes to everyone; the quantity stays in this browser
function applyMyAvg(avg, qty){
  me.avg = G.cleanAvg(avg); me.qty = me.avg ? G.cleanQty(qty) : null; saveMe();
  player.setAvg(me.avg);
  G.sendState(true);
  renderPnl();
}
// digits only, thousands separators while typing
function groupInput(input, maxDigits){
  const d = digitsOf(input.value).replace(/^0+/, '').slice(0, maxDigits);
  input.value = d ? G.won(+d) : '';
  previewHint();
}
function bindAvg(){
  avgBtn.addEventListener('click', () => (avgPanel.hidden ? openAvg() : closeAvg(false)));
  if (!G.FEATURES.avg) avgBtn.closest('.avg-wrap').style.display = 'none';
  avgForm.addEventListener('change', e => {
    if (e.target.name === 'avgStock'){ avgPlaceholder(); previewHint(); avgPrice.focus({ preventScroll: true }); }
  });
  avgPrice.addEventListener('input', () => groupInput(avgPrice, 8));
  avgQty.addEventListener('input', () => groupInput(avgQty, 7));
  avgForm.addEventListener('submit', e => {
    e.preventDefault();
    const n = typedPrice();
    let err = null;
    if (!n) err = '평단을 숫자로 입력해 주세요.';
    else if (n < 1e4) err = '층은 만 원 단위라서 10,000원 이상으로 입력해 주세요.';
    else if (n > G.AVG_MAX) err = AVG_OVER;
    if (err){ setHint(err, true); avgPrice.focus(); return; }
    applyMyAvg({ s: avgStock(), p: n }, typedQty());
    closeAvg(true);
  });
  avgClear.addEventListener('click', () => { applyMyAvg(null, null); closeAvg(true); });
}

/* ---------------- 커피값 + 후원 모자 ---------------- */
let coffeeBtn, coffeePanel, coffeeGo, coffeeHatBox, coffeeThanks, coffeeCode, coffeeCopy, coffeeMyCode, coffeeMyCodeVal, copyT = 0;
function openCoffee(){
  closeAvg(false); G.closeKoruPanels();
  coffeePanel.hidden = false; coffeeBtn.setAttribute('aria-expanded', 'true');
  dropHint();
  setTimeout(() => { try { coffeePanel.focus({ preventScroll: true }); } catch (e) {} }, 0);
}
function closeCoffee(refocus){
  if (coffeePanel.hidden) return;
  coffeePanel.hidden = true; coffeeBtn.setAttribute('aria-expanded', 'false');
  if (refocus) coffeeBtn.focus({ preventScroll: true });
}
function renderCoffee(){
  coffeeHatBox.hidden = !!me.hat; coffeeThanks.hidden = !me.hat;
  const code = CODE_RE.test(me.code || '') ? me.code : '';
  coffeeCode.textContent = code || '객장에 들어오면 나와요';
  coffeeCode.classList.toggle('none', !code);
  coffeeCopy.disabled = !code;
  coffeeMyCodeVal.textContent = code; coffeeMyCode.hidden = !code;
}
// me.hat: the room says I'm a donor; me.hatOff: I took it off in the 인벤토리
function setMyHat(on){
  on = !!on;
  if (me.hat !== on){ me.hat = on; saveMe(); }
  if (on && me.wear.w && !me.hatOff){ me.hatOff = true; saveMe(); }   // something else on the head: the cap waits
  player.setHat(on && !me.hatOff);
  renderCoffee(); G.renderKoru();
  G.consultRecheck();
}
function toggleHat(){
  if (!me.hat) return;
  me.hatOff = !me.hatOff;
  const took = !me.hatOff && me.wear.w ? G.ITEM_BY_ID.get(me.wear.w) : null;   // one thing on the head
  if (took){ me.wear.w = 0; wearMine(); }
  saveMe();
  player.setHat(!me.hatOff);
  G.sendState(true);
  G.toast(me.hatOff ? '후원 모자를 벗었어요' : '후원 모자를 썼어요!' + (took ? ' (' + G.eul(took.name) + ' 벗었어요)' : ''));
  G.renderKoru();
}
// the operator's sunglasses (only while I'm the host)
function toggleShades(){
  if (!G.hostName) return;
  me.shadesOff = !me.shadesOff; saveMe();
  player.wearShades(me.shadesOff);
  G.sendState(true);
  G.toast(me.shadesOff ? '선글라스를 벗었어요' : '선글라스를 썼어요!');
  G.renderKoru();
}
function thankForHat(){
  // just given: it replaces whatever was on the head
  if (me.wear.w){ me.wear.w = 0; me.hatOff = false; saveMe(); wearMine(); player.setHat(true); G.sendState(true); }
  G.addLog({ note: 'hat', m: '후원해 주셔서 고마워요! 내 개미에게 후원 모자를 씌워 드렸어요.', t: Date.now() });
  G.toast('후원 모자를 받았어요!');
}
async function copyCode(){
  const code = me.code;
  if (!CODE_RE.test(code || '')) return;
  let done = false;
  try { await navigator.clipboard.writeText(code); done = true; } catch (e) {}
  if (!done){   // no clipboard API: select it so a long press / Ctrl+C works
    try {
      const r = document.createRange(); r.selectNodeContents(coffeeCode);
      const sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(r);
      done = document.execCommand('copy');
    } catch (e) {}
  }
  G.toast(done ? '코드를 복사했어요: ' + code : '코드를 길게 눌러 복사해 주세요');
  if (done){
    coffeeCopy.textContent = '복사됨';
    clearTimeout(copyT); copyT = setTimeout(() => { coffeeCopy.textContent = '복사'; }, 1800);
  }
}

/* ---------------- registration ---------------- */
Object.assign(G, {
  saveMe, CODE_RE, KORU, LOTTO_MAX, LOTTO_PCT, LOTTO_WIN, LOTTO_ITEM, RING, owns, myItem, wearMine,
  angleLerp, wrapA, keys, SPEED, updatePlayer, baseFov, updateCamera, dropHint, closeAdCard,
  avgPlaceholder, renderPnl, closeAvg, closeCoffee, setMyHat, toggleHat, toggleShades, thankForHat,
});

export function init(){
  const SHOP = G.SHOP, DESK2 = G.DESK2;
  me = loadMe(); G.me = me;
  player = new G.Avatar({ name: me.name, color: me.color, look: me.look, avg: me.avg, isMe: true, shadesOff: me.shadesOff,
    x: (Math.random() - 0.5) * 1.2, z: 5 + Math.random() * 1.2, r: Math.PI });
  G.player = player;
  G.hostName = null;   // G.BRAND while the room says I'm the operator
  wearMine();

  shopKeeper = new G.Avatar({ name: '알바생', color: 2, x: SHOP.keeper.x, z: SHOP.keeper.z, r: Math.atan2(-1, -1) });
  G.shopKeeper = shopKeeper;
  addKeeperBow(shopKeeper);
  agent = new G.Avatar({ name: '후원 전용 상담사', color: 5, x: DESK2.agent.x, z: DESK2.agent.z, r: Math.atan2(1, -1) });
  G.agent = agent;
  if (!G.FEATURES.corners){ G.scene.remove(shopKeeper.g); G.scene.remove(agent.g); }   // (corners off: no 알바생 · 상담사)
  dressAgent(agent);
  player.setHat(me.hat && !me.hatOff);
  G.target = null;

  camPos = new T.Vector3(player.x, 3.4, player.z + 6); camLook = new T.Vector3(player.x, 2.4, player.z);
  wantPos = new T.Vector3(); wantLook = new T.Vector3();

  // input
  ray = new T.Raycaster(); ndc = new T.Vector2();
  hintEl = $('#hint');
  setTimeout(dropHint, 9000);

  adCard = $('#adCard'); adCardName = $('#adCardName'); adCardTo = $('#adCardTo'); adGo = $('#adGo');
  adGo.addEventListener('click', () => { setTimeout(closeAdCard, 0); });
  $('#adCardX').addEventListener('click', closeAdCard);

  bindPointer();
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', e => keys.delete(e.code));
  document.querySelectorAll('[data-emote]').forEach(b => {
    emoteBtns[b.dataset.emote] = b;
    b.addEventListener('click', () => doEmote(b.dataset.emote));
  });
  document.querySelectorAll('[data-act]').forEach(b => b.addEventListener('click', () => doAct(b.dataset.act, b)));
  document.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => { goPlace(b.dataset.go); const d = document.getElementById('dock'); if (d.classList.contains('go-open')){ d.classList.remove('go-open'); } }));
  window.addEventListener('blur', () => keys.clear());

  // 평단
  avgBtn = $('#avgBtn'); avgPanel = $('#avgPanel'); avgForm = $('#avgForm'); avgPrice = $('#avgPrice'); avgQty = $('#avgQty');
  avgHint = $('#avgHint'); avgClear = $('#avgClear');
  pnlEl = $('#pnl'); pnlName = $('#pnlName'); pnlVal = $('#pnlVal');
  G.avgPanel = avgPanel; G.avgPrice = avgPrice;
  AVG_HINT = avgHint.textContent;
  bindAvg();

  // 커피값
  coffeeBtn = $('#coffeeBtn'); coffeePanel = $('#coffeePanel'); coffeeGo = $('#coffeeGo');
  G.coffeePanel = coffeePanel;
  coffeeGo.href = G.PAY_URL || '#';
  const qr = $('#coffeeQr'), qrImg = $('#coffeeQrImg');
  if (qr && qrImg){
    if (G.PAY_QR){ qrImg.src = G.PAY_QR; qr.hidden = false; } else qr.hidden = true;
  }
  coffeeBtn.addEventListener('click', () => (coffeePanel.hidden ? openCoffee() : closeCoffee(false)));
  if (!G.FEATURES.coffee) coffeeBtn.style.display = 'none';
  coffeeHatBox = $('#coffeeHat'); coffeeThanks = $('#coffeeThanks'); coffeeCode = $('#coffeeCode'); coffeeCopy = $('#coffeeCopy');
  coffeeMyCode = $('#coffeeMyCode'); coffeeMyCodeVal = $('#coffeeMyCodeVal');
  coffeeCopy.addEventListener('click', copyCode);
  renderCoffee();
  coffeePanel.addEventListener('keydown', e => { if (e.key === 'Escape'){ e.preventDefault(); closeCoffee(true); } });
  coffeeGo.addEventListener('click', () => closeCoffee(false));
  document.addEventListener('pointerdown', e => {
    if (!coffeePanel.hidden && !coffeePanel.contains(e.target) && !coffeeBtn.contains(e.target)) closeCoffee(false);
  });
  avgPanel.addEventListener('keydown', e => { if (e.key === 'Escape'){ e.preventDefault(); closeAvg(true); } });
  document.addEventListener('pointerdown', e => {
    if (!avgPanel.hidden && !avgPanel.contains(e.target) && !avgBtn.contains(e.target)) closeAvg(false);
  });
}
