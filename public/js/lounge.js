// The lounge layout (Upbit-lounge style): navy bean bags in rows round the curved screen wall, small round tables with
// mushroom lamps and wooden stump stools between them, potted trees along the walls and a planted bed under the screens.
// Pure data (no DOM, no THREE): the page builds it and the server's demo ants sit on the same SEATS.
// The room is a "D": a curved front wall (half a circle round ARC, as wide as the room, so it runs smoothly into the
// side walls) holding one long LED wall of screens, straight side walls behind it and the flat back wall (the ad board).
export const ARC = { cx: -1.7, cz: -3, r: 23.9 };   // cx: the room's middle; r: half the room's width
export const ROOM = { x0: -25.6, x1: 22.2, z0: ARC.cz - ARC.r, z1: 14 };   // (z0: the curve's deepest point)

// angle round the curve (0 straight ahead, + to the right) and the point at radius r there
export const phiOf = (x, z) => Math.atan2(x - ARC.cx, ARC.cz - z);
export const arcPt = (phi, r) => ({ x: ARC.cx + r * Math.sin(phi), z: ARC.cz - r * Math.cos(phi) });
// inside the room (m from the straight walls, mArc from the curve)
export function inRoom(x, z, m = 0, mArc = m){
  if (x < ROOM.x0 + m || x > ROOM.x1 - m || z > ROOM.z1 - m) return false;
  return z >= ARC.cz || Math.hypot(x - ARC.cx, z - ARC.cz) <= ARC.r - mArc;
}
// pull a point (in place) into the room
export function clampRoom(p, m = 0, mArc = m){
  p.x = Math.max(ROOM.x0 + m, Math.min(ROOM.x1 - m, p.x)); p.z = Math.min(ROOM.z1 - m, p.z);
  if (p.z < ARC.cz){
    const dx = p.x - ARC.cx, dz = p.z - ARC.cz, d = Math.hypot(dx, dz), R = ARC.r - mArc;
    if (d > R){ p.x = ARC.cx + dx / d * R; p.z = ARC.cz + dz / d * R; }
  }
  return p;
}
export const WALL_M = 0.6, ARC_M = 1.4;   // how close you get to the straight walls / the curved one (the planter, the set)

// the LED wall round the curve, left to right: 미장 (SOXL) | 국장 (삼성전자 · SK하이닉스) | the headline newsroom (the 시황
// broadcast, 16:9, taller: dead ahead) | 코인장 (two coins) | the third coin. Each: phi a0..a1, width w, bottom y0, height h
// a point on the 시장 한눈에 screen's path: s along it (0 = its left end), rr = radius from the arc's centre (the
// straight part sits rr in from the arc centre's x, like the curve does)
export function mktAt(s, rr){
  const M = SCREENS.mkt;
  if (s < M.ls) return { x: ARC.cx - rr, z: ARC.cz + (M.ls - s) };
  return arcPt(M.a0 + (s - M.ls) / SCREENS.r, rr);
}
export const SCREENS = (() => {
  const r = ARC.r - 0.25, gap = 0.35, a = len => len / r;
  const H = 9.0, Y0 = 2.0, h = 7.2, y0 = Y0 + (H - h) / 2;      // the sides are a little lower, centred on the newsroom
  const sw = H * 16 / 9, bw = h * 2600 / 1270, xw = bw / 2;
  const sihwang = { a0: -a(sw / 2), a1: a(sw / 2), w: sw, y0: Y0, h: H };
  const board = { a1: sihwang.a0 - a(gap), w: bw, y0, h }; board.a0 = board.a1 - a(bw);
  const soxl = { a1: board.a0 - a(gap), w: xw, y0, h }; soxl.a0 = soxl.a1 - a(xw);
  const coins = { a0: sihwang.a1 + a(gap), w: bw, y0, h }; coins.a1 = coins.a0 + a(bw);
  const coin3 = { a0: coins.a1 + a(gap), w: xw, y0, h }; coin3.a1 = coin3.a0 + a(xw);
  // 시장 한눈에: left of 미장, a wide screen that runs round the rest of the curve and on along the left wall (the curve
  // meets that wall tangent, so it reads as one screen). s = 0 at its left end (on the straight wall) .. w at a1
  const mkt = { a0: -Math.PI / 2, a1: soxl.a0 - a(gap), w: 10, y0, h };
  mkt.arc = r * (mkt.a1 - mkt.a0); mkt.ls = Math.max(0, mkt.w - mkt.arc);
  return { r, gap, sihwang, board, soxl, coins, coin3, mkt, left: soxl.a0, right: coin3.a1 };
})();

// a fixed little random so every page and the server get the same jitter
function rng(seed){ let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }

// seats: rows round the curve's centre (everyone about as far from the screens), then two straight rows behind
export const ROW_R = [16.6, 14.7, 12.8, 10.9, 9.0, 7.1];       // radius from ARC's centre (front row first)
export const ROW_PHI = 1.0;                                   // the rows run from -ROW_PHI to ROW_PHI
export const AISLE_PHI = [0, -0.5, 0.5];                      // walking lanes out from the centre
export const BACK_ROWS = [-2.4, -0.5];                        // the straight rows behind (z)
export const BACK_AISLES = [ROOM.x0 + 1.9, -12.2, ARC.cx, 8.8, ROOM.x1 - 1.25];
const STEP = 1.56, AISLE_HALF = 0.72;
const LOOK_AT = { x: ARC.cx, z: ARC.cz - 12 };                 // the back rows face the middle of the screens

// the rows sit on shallow terraces, each a step up from the one in front (an amphitheatre, barely): terrace k holds
// row k, from just in front of its bean bags to just in front of the next row's. The walkways between the rows lie a
// little inside each terrace, never on an edge. floorY(x, z): how high the floor is there
export const TERRACE = { step: 0.06, phi: ROW_PHI + 0.1, lip: 0.75 };
TERRACE.edges = ROW_R.map(r => r + TERRACE.lip).concat(ROW_R[ROW_R.length - 1] - TERRACE.lip);   // outer edge of each, then the inner edge
export function floorY(x, z){
  if (z >= ARC.cz) return 0;
  const r = Math.hypot(x - ARC.cx, z - ARC.cz), E = TERRACE.edges;
  if (r > E[0] || r < E[E.length - 1] || Math.abs(phiOf(x, z)) > TERRACE.phi) return 0;
  for (let k = 0; k < ROW_R.length; k++) if (r > E[k + 1]) return (k + 1) * TERRACE.step;
  return 0;
}

export const SEATS = [];     // bean bags: { x, z, ry, face } (one ant each; face: where a seated ant looks)
export const TABLES = [];    // round side tables with a lamp: { x, z }
export const STOOLS = [];    // wooden stump stools: { x, z, h }
{
  const r = rng(20261107);
  const put = (x, z, phi, k, row) => {
    const jx = (r() - 0.5) * 0.2, jz = (r() - 0.5) * 0.2;
    if ((k + row * 2) % 4 === 3){
      if ((k + row) % 3 === 0) STOOLS.push({ x: x + jx, z: z + jz, h: 0.42 + r() * 0.06 });
      else TABLES.push({ x: x + jx, z: z + jz * 0.5 });
    } else {
      const f = phi + (r() - 0.5) * 0.12;
      SEATS.push({ x: +(x + jx).toFixed(2), z: +(z + jz).toFixed(2), ry: +(-f).toFixed(3), face: +(Math.PI - f).toFixed(3) });
    }
  };
  ROW_R.forEach((rad, row) => {
    const step = STEP / rad, half = AISLE_HALF / rad;
    let k = 0;
    for (let phi = -ROW_PHI + (row % 2) * step * 0.5; phi <= ROW_PHI + 1e-6; phi += step){
      if (AISLE_PHI.some(a => Math.abs(a - phi) < half)) continue;
      const p = arcPt(phi, rad);
      put(p.x, p.z, phi, k++, row);
    }
  });
  BACK_ROWS.forEach((z, j) => {
    const row = ROW_R.length + j;
    let k = 0;
    for (let x = ROOM.x0 + 2.6 + (j % 2) * STEP * 0.5; x <= ROOM.x1 - 2.0 + 1e-6; x += STEP){
      if (BACK_AISLES.some(a => Math.abs(a - x) < AISLE_HALF)) continue;
      put(x, z, Math.atan2(LOOK_AT.x - x, z - LOOK_AT.z), k++, row);
    }
  });
}

// a pot that would sit in the curve's part of the side wall: as far from the curved wall as it was from the straight one
function onCurve(t){
  if (t.z >= ARC.cz) return t;
  const wd = Math.min(t.x - ROOM.x0, ROOM.x1 - t.x), phi = phiOf(t.x, t.z), p = arcPt(phi, ARC.r - wd);
  return { ...t, x: +p.x.toFixed(2), z: +p.z.toFixed(2) };
}
// potted indoor trees (big) and bushy plants (small): { x, z, s (scale), seed }
export const TREES = [
  // flanking the side walls' ad screens (in front of and behind them), and either side of the bull on the back wall
  { x: ROOM.x0 + 0.85, z: 9.1, s: 1.45 },   // (the left wall's front end is the 시황룸 door)
  { x: ROOM.x1 - 0.8, z: -4.6, s: 1.4 }, { x: ROOM.x1 - 0.8, z: 9.1, s: 1.45 },
  { x: ARC.cx - 11.6, z: ROOM.z1 - 0.85, s: 1.3 }, { x: ARC.cx + 11.4, z: ROOM.z1 - 0.85, s: 1.3 },   // (either side of the 메모판)
].map((t, i) => ({ ...onCurve(t), seed: 101 + i * 37 }));
export const PLANTS = [
  { x: ROOM.x0 + 0.65, z: 10.4, s: 0.95 }, { x: ROOM.x1 - 0.6, z: 10.4, s: 1.0 },
  { x: ROOM.x1 - 0.6, z: -6.1, s: 0.9 },
].map((t, i) => ({ ...onCurve(t), seed: 503 + i * 29 }));
// the planted beds along the curve, under the side screens (the newsroom's set is in the middle): radius r0..r1, a0..a1
export const BEDS = [[SCREENS.mkt.a0 - 0.02, SCREENS.board.a1 + 0.01], [SCREENS.coins.a0 - 0.01, SCREENS.coin3.a1 + 0.02]]
  .map(([a0, a1]) => ({ r0: ARC.r - 1.15, r1: ARC.r - 0.3, a0, a1, h: 0.36 }));

// the golden bull on its candlestick steps (불장 기원): in the middle of the back wall under the notices (the side walls
// hold the ad screens), its long side along the wall and its plaque facing the room. ry turns it (its front is local -z)
export const BULL = { x: ARC.cx, z: ROOM.z1 - 1.5, rx: 2.35, rz: 1.2, ry: 0 };

// 제휴 홍보 부스 (s-booth.js): two kiosks on the back wall, between the statue and the trees, facing the lounge (-z)
export const KIOSKS = [{ x: ARC.cx - 6.6, z: ROOM.z1 - 1.05 }, { x: ARC.cx + 6.4, z: ROOM.z1 - 1.05 }];

// what you walk round: circles (the pots, the kiosks, and three along the statue's base)
export const OBSTACLES = [
  ...[-1.3, 0, 1.3].map(d => ({ x: BULL.x + d * Math.cos(BULL.ry), z: BULL.z - d * Math.sin(BULL.ry), r: d ? 1.3 : 1.45 })),
  ...TREES.map(t => ({ x: t.x, z: t.z, r: 0.5 * t.s + 0.28 })),
  ...PLANTS.map(t => ({ x: t.x, z: t.z, r: 0.36 * t.s + 0.25 })),
  ...KIOSKS.flatMap(k => [-0.7, 0.7].map(d => ({ x: k.x + d, z: k.z, r: 0.85 }))),   // (a wide kiosk: two circles)
];
// push a point out of every obstacle (in place); true if it moved
export function pushOut(p){
  let moved = false;
  for (const o of OBSTACLES){
    const dx = p.x - o.x, dz = p.z - o.z, d = Math.hypot(dx, dz);
    if (d < o.r){
      const k = d > 1e-4 ? o.r / d : 1;
      p.x = o.x + (d > 1e-4 ? dx : o.r) * (d > 1e-4 ? k : 1); p.z = o.z + (d > 1e-4 ? dz * k : 0);
      moved = true;
    }
  }
  return moved;
}
