// c-looks: the six ant looks you pick at the door (A–F). Every look builds the same rig (body, head, abd, legs, arms,
// feelers, eyes, brows, frown) so walking, sitting and the emotes work for all of them; only shapes and materials differ.
//   a 마스코트 2등신 · b 증권맨 · c 이름 따라 소품 · d 진짜 개미 · e 말랑 젤리 · f 로우폴리
const T = window.THREE;

export const LOOKS = [
  { id: 'a', name: '마스코트', desc: '큰 머리 · 볼터치 · 반짝 눈' },
  { id: 'b', name: '증권맨', desc: '정장 · 넥타이 · 금테 안경' },
  { id: 'c', name: '이름 소품', desc: '불개미 띠 · 서학 모자 · 왕관 · 안전모' },
  { id: 'd', name: '진짜 개미', desc: '잘록한 허리 · 꺾인 더듬이 · 광택' },
  { id: 'e', name: '말랑 젤리', desc: '파스텔 · 유광 토이' },
  { id: 'f', name: '로우폴리', desc: '각진 면 · 보석 느낌' },
];
export const LOOK_IDS = LOOKS.map(l => l.id);
export const cleanLook = v => (typeof v === 'string' && LOOK_IDS.includes(v) ? v : 'a');

const BODY = ['#7d3a22', '#3d2c25', '#8a5a2a', '#5c2f39', '#2a2320', '#9a4328'];
const JACKET = ['#1d2748', '#3a3f4a', '#26392e', '#4a2a33', '#1f1f24', '#2d3550'];
const TIE = ['#c8323c', '#2a6fdb', '#e0a020', '#7a3fc0', '#c8323c', '#1f9a52'];
const PASTEL = ['#ff9fb1', '#8fc8ff', '#ffd36e', '#9be7b0', '#c9a7ff', '#ffb98a'];

let K = null;   // shared bits from c-ants (SPH, LIMB, eyeMat, pupilMat, BROW_GEO, FROWN_GEO)
const GEO = new Map(), MAT = new Map();
const geo = (k, make) => { let g = GEO.get(k); if (!g){ g = make(); GEO.set(k, g); } return g; };
const shared = (k, make) => { let m = MAT.get(k); if (!m){ m = make(); MAT.set(k, m); } return m; };
export function setKit(kit){ K = kit; }

function ball(r, mat, x, y, z, sx = 1, sy = 1, sz = 1, g){
  const m = new T.Mesh(g || K.SPH, mat);
  m.scale.set(r * sx, r * sy, r * sz); m.position.set(x, y, z);
  return m;
}
function limb(len, mat, k = 1, g){
  const m = new T.Mesh(g || K.LIMB, mat);
  m.scale.set(k, len, k); m.position.y = -len / 2;
  return m;
}

// 기본 신발: a rounded sneaker (white upper, red sole, a toe cap) on every foot; looks with their own shoes (B's dress
// shoes) pass M.foot and get those in the same shape
const SNEAKER = { upper: null, sole: null, cap: null };
function shoe(d, M, G2){
  if (!SNEAKER.upper){
    SNEAKER.upper = new T.MeshStandardMaterial({ color: '#f6f3ec', roughness: 0.55, metalness: 0 });
    SNEAKER.sole = new T.MeshStandardMaterial({ color: '#e0463b', roughness: 0.5, metalness: 0 });
    SNEAKER.cap = new T.MeshStandardMaterial({ color: '#ffffff', roughness: 0.35, metalness: 0 });
  }
  const own = M.foot, up = own || SNEAKER.upper, so = own ? own : SNEAKER.sole, k = d.foot / 0.07;
  const g = new T.Group(); g.position.set(0, -d.hip, (d.footZ || 0.03) + 0.015 * k);
  g.add(ball(d.foot, up, 0, 0.012 * k, 0.012 * k, 1.18, 0.78, 1.62, G2.ball));               // upper
  g.add(ball(d.foot, so, 0, -0.03 * k, 0.016 * k, 1.28, 0.3, 1.78, G2.ball));                 // sole
  if (!own) g.add(ball(d.foot * 0.62, SNEAKER.cap, 0, -0.004 * k, 0.07 * k, 1.35, 0.8, 1, G2.ball));   // toe cap
  return g;
}

// the rig every look shares; d = dimensions, M = materials, G2 = optional geometries (low poly)
function frame(d, M, G2 = {}){
  const root = new T.Group(), body = new T.Group();
  root.add(body);
  const legs = [], arms = [], feelers = [], eyes = [], brows = [];
  for (const sd of [1, -1]){
    const leg = new T.Group(); leg.position.set(d.legX * sd, d.hip, 0);
    leg.add(limb(d.hip, M.leg, d.legK, G2.limb), shoe(d, M, G2));
    body.add(leg); legs.push(leg);
    const arm = new T.Group(); arm.position.set(d.armX * sd, d.shoulder, 0);
    arm.add(limb(d.arm, M.arm, d.armK, G2.limb), ball(d.hand, M.hand || M.arm, 0, -d.arm - 0.01, 0, 1, 1, 1, G2.ball));
    body.add(arm); arms.push(arm);
  }
  const abd = new T.Group(); abd.position.set(0, d.abdY, -0.08); body.add(abd);
  if (!d.noAbd) abd.add(ball(1, M.abd || M.body, 0, 0.05, d.abdZ, ...d.abdS, G2.ball));
  if (!d.noTorso) body.add(ball(1, M.torso || M.body, 0, d.torsoY, 0, ...d.torsoS, G2.ball));
  const head = new T.Group(); head.position.set(0, d.neck, 0); body.add(head);
  head.add(ball(1, M.head || M.body, 0, d.headY, 0.03, ...d.headS, G2.ball));
  const frown = new T.Mesh(K.FROWN_GEO, K.pupilMat);
  frown.position.set(0, d.mouthY, d.mouthZ); frown.scale.setScalar(d.faceK || 1); frown.visible = false; head.add(frown);
  for (const sd of [1, -1]){
    const e = d.eye;
    const eye = ball(e.r, M.eye || K.eyeMat, e.x * sd, e.y, e.z, ...(e.s || [1, 1, 1]), G2.eye);
    head.add(eye); eyes.push(eye);
    if (e.pupil) head.add(ball(e.pupil, K.pupilMat, (e.px || e.x) * sd, e.py || e.y, e.pz, ...(e.ps || [1, 1, 1]), G2.eye));
    if (e.hi) head.add(ball(e.hi, shared('hi', () => new T.MeshBasicMaterial({ color: '#ffffff' })), (e.x - 0.015) * sd, e.y + e.r * 0.4, e.hz));
    const brow = new T.Mesh(K.BROW_GEO, K.pupilMat);
    brow.position.set(e.x * sd, d.browY, d.browZ); brow.rotation.z = 0.5 * sd; brow.scale.setScalar(d.faceK || 1); brow.visible = false;
    head.add(brow); brows.push(brow);
    const an = new T.Group(); an.position.set(d.antX * sd, d.antY, d.antZ);
    const am = M.ant || M.body;
    if (d.straight){
      const st = limb(d.ant, am, d.antK, G2.limb); st.position.y = d.ant / 2;
      an.add(st, ball(d.tip, am, 0, d.ant + 0.01, 0, 1, 1, 1, G2.tip || G2.ball));
    } else {
      // a little bend: up, then the top third tips outward and forward (cute, like a sprout)
      const lo = d.ant * 0.62, hi = d.ant * 0.5;
      const st = limb(lo, am, d.antK, G2.limb); st.position.y = lo / 2;
      const el = new T.Group(); el.position.y = lo; el.rotation.set(0.55, 0, -0.85 * sd);
      const up = limb(hi, am, d.antK * 0.9, G2.limb); up.position.y = hi / 2;
      el.add(ball(0.045 * d.antK, am, 0, 0, 0, 1, 1, 1, G2.ball), up, ball(d.tip, am, 0, hi + 0.01, 0, 1, 1, 1, G2.tip || G2.ball));
      an.add(st, el);
    }
    head.add(an); feelers.push(an);
  }
  // hats, glasses and shop items sit on this (bigger heads scale it up)
  const acc = new T.Group(); acc.position.y = d.accY || 0; acc.scale.setScalar(d.accK || 1); head.add(acc);
  return { g: root, body, head, acc, abd, legL: legs[0], legR: legs[1], armL: arms[0], armR: arms[1], antL: feelers[0], antR: feelers[1],
    eyes, eyeY: eyes[0].scale.y, brows, frown, hip: d.hip, armLen: d.arm + 0.01, labelY: d.labelY || 2.0, mats: [] };
}

const std = (c, r = 0.42, m = 0.08, o) => new T.MeshStandardMaterial(Object.assign({ color: c, roughness: r, metalness: m }, o || {}));

// current proportions (B, C, D, F start from these)
const BASE = {
  legX: 0.11, hip: 0.42, legK: 1, foot: 0.07, armX: 0.19, shoulder: 0.86, arm: 0.36, armK: 0.9, hand: 0.062,
  abdY: 0.5, abdZ: -0.24, abdS: [0.25, 0.23, 0.31], torsoY: 0.72, torsoS: [0.19, 0.24, 0.17], neck: 0.93, headY: 0.24, headS: [0.27, 0.25, 0.26],
  eye: { r: 0.075, x: 0.1, y: 0.27, z: 0.22, pupil: 0.042, pz: 0.285 }, browY: 0.365, browZ: 0.275, mouthY: 0.112, mouthZ: 0.262,
  antX: 0.08, antY: 0.45, antZ: 0.08, ant: 0.32, antK: 0.36, tip: 0.045,
};

/* ---------------- A 마스코트 2등신 (E 젤리도 같은 몸) ---------------- */
const CHIBI = {
  legX: 0.1, hip: 0.3, legK: 1.5, foot: 0.085, footZ: 0.04, armX: 0.18, shoulder: 0.6, arm: 0.25, armK: 1.35, hand: 0.075,
  abdY: 0.4, abdZ: -0.18, abdS: [0.2, 0.19, 0.24], torsoY: 0.52, torsoS: [0.19, 0.2, 0.17], neck: 0.66, headY: 0.3, headS: [0.38, 0.34, 0.35],
  eye: { r: 0.11, x: 0.14, y: 0.31, z: 0.265, s: [1, 1.12, 0.7], pupil: 0.075, px: 0.145, py: 0.3, pz: 0.322, ps: [1, 1.15, 0.6], hi: 0.024, hz: 0.37 },
  browY: 0.46, browZ: 0.33, mouthY: 0.17, mouthZ: 0.352, faceK: 1.3,
  antX: 0.12, antY: 0.58, antZ: 0.02, ant: 0.26, antK: 0.6, tip: 0.07, accY: -0.02, accK: 1.36, labelY: 1.86,
};
function chibi(mat){
  const P = frame(CHIBI, { body: mat, leg: mat, arm: mat });
  const cheek = shared('cheek', () => new T.MeshStandardMaterial({ color: '#ff8f9e', roughness: 0.8, transparent: true, opacity: 0.7 }));
  for (const sd of [1, -1]) P.head.add(ball(0.06, cheek, 0.24 * sd, 0.19, 0.26, 1, 0.6, 0.4));
  const smile = new T.Mesh(geo('smile', () => new T.TorusGeometry(0.045, 0.012, 8, 20, Math.PI)), K.pupilMat);
  smile.position.set(0, 0.2, 0.352); smile.rotation.z = Math.PI; P.head.add(smile); P.smile = smile;
  P.mats.push(mat);
  return P;
}

/* ---------------- B 증권맨 ---------------- */
function suit(ci){
  const mat = std(BODY[ci]), navy = std(JACKET[ci], 0.62, 0.04), tie = std(TIE[ci], 0.45, 0.05);
  const pants = shared('pants', () => std('#262a33', 0.7, 0.02)), shoe = shared('shoe', () => std('#141414', 0.3, 0.2)), white = shared('shirt', () => std('#f2f2ee', 0.5, 0));
  const P = frame({ ...BASE, legK: 1.5, armK: 1.6 }, { body: mat, leg: pants, foot: shoe, arm: navy, hand: mat, torso: navy });
  P.body.add(ball(0.1, white, 0, 0.83, 0.1));
  const tb = new T.Mesh(geo('tie', () => new T.BoxGeometry(0.05, 0.2, 0.02)), tie); tb.position.set(0, 0.73, 0.19); tb.rotation.x = -0.18; P.body.add(tb);
  P.body.add(ball(0.032, tie, 0, 0.845, 0.185));
  if (ci % 2 === 0){
    const rim = shared('rim', () => std('#c9a45a', 0.25, 0.9));
    for (const sd of [1, -1]){ const gl = new T.Mesh(geo('lens', () => new T.TorusGeometry(0.085, 0.011, 8, 28)), rim); gl.position.set(0.1 * sd, 0.27, 0.305); P.head.add(gl); }
    const br = new T.Mesh(geo('bridge', () => new T.BoxGeometry(0.04, 0.012, 0.012)), rim); br.position.set(0, 0.28, 0.31); P.head.add(br);
  }
  P.mats.push(mat, navy, tie);
  return P;
}

/* ---------------- C 이름 따라 소품 ---------------- */
// the last word of the name picks the thing: 불개미 red band, 서학개미 blue cap, 동학개미 green scarf, 왕개미 crown, 일개미 hard hat
function tribeKind(name){
  const w = String(name || '').trim().split(/\s+/).pop();
  return ['불개미', '서학개미', '동학개미', '왕개미', '일개미'].includes(w) ? w : '';
}
function tribeThing(kind){
  const g = new T.Group();
  if (kind === '불개미'){
    const m = shared('t-red', () => std('#e23b3b', 0.55, 0));
    const b = new T.Mesh(geo('band', () => new T.TorusGeometry(0.262, 0.035, 10, 40)), m); b.rotation.x = Math.PI / 2; b.position.set(0, 0.33, 0.03); g.add(b);
    g.add(ball(0.06, m, -0.2, 0.33, -0.2, 1, 0.6, 1));
  } else if (kind === '서학개미'){
    const m = shared('t-blue', () => std('#2a4fb8', 0.55, 0));
    const cap = new T.Mesh(geo('cap', () => new T.SphereGeometry(0.275, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2)), m); cap.position.set(0, 0.3, 0.03); g.add(cap);
    const brim = new T.Mesh(geo('brim', () => new T.CylinderGeometry(0.2, 0.2, 0.025, 32, 1, false, -Math.PI / 2, Math.PI)), m);
    brim.position.set(0, 0.31, 0.2); brim.scale.set(1, 1, 0.9); g.add(brim);
    g.add(ball(0.04, shared('t-white', () => std('#ffffff', 0.5, 0)), 0, 0.45, 0.2, 1, 1, 0.4));
  } else if (kind === '왕개미'){
    const m = shared('t-gold', () => std('#e8b84a', 0.25, 0.9, { side: T.DoubleSide }));
    const cr = new T.Mesh(geo('crown', () => new T.CylinderGeometry(0.17, 0.15, 0.12, 5, 1, true)), m); cr.position.set(0, 0.52, 0.02); g.add(cr);
    for (let i = 0; i < 5; i++){ const a = i / 5 * Math.PI * 2; g.add(ball(0.03, m, Math.sin(a) * 0.17, 0.6, 0.02 + Math.cos(a) * 0.17)); }
  } else if (kind === '일개미'){
    const m = shared('t-yellow', () => std('#f2c94c', 0.4, 0.05));
    const hat = new T.Mesh(geo('hard', () => new T.SphereGeometry(0.29, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2)), m); hat.position.set(0, 0.3, 0.03); g.add(hat);
    const br = new T.Mesh(geo('hardbrim', () => new T.CylinderGeometry(0.34, 0.34, 0.025, 36)), m); br.position.set(0, 0.3, 0.03); g.add(br);
    g.add(ball(0.05, m, 0, 0.58, 0.03, 1.1, 0.5, 2.4));
  } else if (kind === '동학개미'){
    // a green scarf: lives on the body (neck), so it is returned with a flag
    const m = shared('t-green', () => std('#2f9b5c', 0.6, 0));
    const sc = new T.Mesh(geo('scarf', () => new T.TorusGeometry(0.16, 0.05, 10, 32)), m); sc.rotation.x = Math.PI / 2; sc.position.set(0, 0.88, 0.0); g.add(sc);
    const tail = ball(1, m, 0.08, 0.8, 0.14, 0.05, 0.12, 0.03); tail.rotation.z = 0.3; g.add(tail);
    g.userData.onBody = true;
  }
  return g;
}
function tribe(ci, name){
  const mat = std(BODY[ci]);
  const P = frame(BASE, { body: mat, leg: mat, arm: mat });
  const muz = std(new T.Color(BODY[ci]).lerp(new T.Color('#f3d9b8'), 0.55), 0.5, 0.02);
  P.head.add(ball(1, muz, 0, 0.17, 0.14, 0.17, 0.1, 0.12));
  P.mats.push(mat, muz);
  let thing = null;
  P.setName = n => {
    if (thing){ thing.parent.remove(thing); thing = null; }
    const kind = tribeKind(n); if (!kind) return;
    thing = tribeThing(kind); (thing.userData.onBody ? P.body : P.head).add(thing);
  };
  P.setName(name);
  return P;
}

/* ---------------- D 진짜 개미 ---------------- */
function real(ci){
  const c = new T.Color(BODY[ci]).multiplyScalar(0.8);
  const mat = std(c, 0.26, 0.12), dark = std(c.clone().multiplyScalar(0.6), 0.32, 0.1);
  const eyeM = shared('d-eye', () => std('#0b0b0d', 0.1, 0.3));
  const P = frame({ ...BASE, legK: 0.75, armK: 0.7, armX: 0.16, hand: 0.05, foot: 0.06, abdY: 0.52, abdZ: -0.36, abdS: [0.23, 0.22, 0.33],
    torsoY: 0.75, torsoS: [0.15, 0.2, 0.14], headS: [0.24, 0.22, 0.25], headY: 0.22,
    eye: { r: 0.07, x: 0.17, y: 0.27, z: 0.17, s: [0.8, 1.15, 1], hi: 0.018, hz: 0.24 },
    browY: 0.36, browZ: 0.23, mouthY: 0.1, mouthZ: 0.25, antX: 0.07, antY: 0.38, antZ: 0.2, ant: 0.26, antK: 0.45, tip: 0.001, straight: true },
    { body: mat, leg: dark, arm: dark, ant: dark, eye: eyeM });
  P.body.children.find(o => o.isMesh && Math.abs(o.position.y - 0.75) < 0.01).rotation.x = -0.25;   // thorax leans forward
  P.body.add(ball(0.065, mat, 0, 0.62, -0.13));   // petiole: the thin waist
  for (const sd of [1, -1]){
    // two more pairs of thin legs out to the sides (still, just for the silhouette)
    for (const [y, z, ry] of [[0.66, -0.02, 0.35], [0.6, -0.1, -0.35]]){
      const l = new T.Group(); l.position.set(0.12 * sd, y, z); l.rotation.set(0, ry * sd, 1.1 * sd);
      l.add(limb(0.22, dark, 0.55)); const knee = new T.Group(); knee.position.y = -0.22; knee.rotation.z = -0.95 * sd; knee.add(limb(0.24, dark, 0.45)); l.add(knee);
      P.body.add(l);
    }
    const md = new T.Mesh(geo('mandible', () => new T.ConeGeometry(0.035, 0.14, 10)), dark); md.position.set(0.06 * sd, 0.07, 0.26); md.rotation.set(1.9, 0, 0.5 * sd); P.head.add(md);
  }
  // elbowed feelers: a second segment bends forward from the top of each stalk
  for (const an of [P.antL, P.antR]){
    const el = new T.Group(); el.position.y = 0.27; el.rotation.x = 1.25;
    const fu = limb(0.3, dark, 0.4); fu.position.y = 0.15; el.add(fu, ball(0.035, dark, 0, 0.31, 0, 1, 1.6, 1)); an.add(el);
  }
  P.mats.push(mat, dark);
  return P;
}

/* ---------------- F 로우폴리 ---------------- */
function lowpoly(ci){
  const G2 = {
    ball: geo('ico', () => new T.IcosahedronGeometry(1, 1)), limb: geo('cyl5', () => new T.CylinderGeometry(0.05, 0.04, 1, 5)),
    eye: geo('oct', () => new T.OctahedronGeometry(1, 0)), tip: geo('oct', () => new T.OctahedronGeometry(1, 0)),
  };
  const mat = std(BODY[ci], 0.55, 0.05, { flatShading: true });
  const eyeM = shared('f-eye', () => std('#f4f0e8', 0.5, 0, { flatShading: true }));
  const P = frame({ ...BASE, eye: { ...BASE.eye, r: 0.08, s: [1, 1, 0.6], pupil: 0.045, pz: 0.27, ps: [1, 1, 0.6] }, tip: 0.055, antK: 0.45 },
    { body: mat, leg: mat, arm: mat, eye: eyeM }, G2);
  P.mats.push(mat);
  return P;
}

// → the rig (see frame()), plus optional P.setName (C) and P.smile (A, E)
export function buildLook(look, ci, name){
  ci = ((ci | 0) % BODY.length + BODY.length) % BODY.length;
  switch (cleanLook(look)){
    case 'b': return suit(ci);
    case 'c': return tribe(ci, name);
    case 'd': return real(ci);
    case 'e': return chibi(new T.MeshPhysicalMaterial({ color: PASTEL[ci], roughness: 0.32, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.06 }));
    case 'f': return lowpoly(ci);
    default: return chibi(std(BODY[ci], 0.62, 0.02));
  }
}
