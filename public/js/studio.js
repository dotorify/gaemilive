// The 시황룸 (market-briefing studio) layout and where you can walk. Pure data, shared by the page and the server.
// The doorway is in the FRONT wall, left of the big board, and opens straight into the studio behind that wall (no
// corridor). The studio is about half the main room's floor: 24 wide, 18 deep. It is laid out in its own frame (L):
// the entrance at local x = 0, the broadcast wall at local x = -18, local z across (-12..12); toWorld() turns it.
import { ROOM, ARC, SCREENS, arcPt, inRoom, clampRoom, WALL_M, ARC_M } from './lounge.js';

export const MAIN = { x0: ROOM.x0, x1: ROOM.x1, z0: ROOM.z0, z1: ROOM.z1, h: 13 };
// the studio is 준비중 (closed) for now: its door stays shut and the broadcast runs on a 시황 corner in the main room
// (the front wall's left end, left of the big board). Set true to open the room (and the corner goes away).
export const STUDIO_OPEN = false;
// the 시황 corner: the headline newsroom in the middle of the curved screen wall. Its set (desk, anchors, cameras) is laid
// out in a frame at the middle of that screen: dx along the wall (+ to the right), dz out into the room (0 at the wall)
const CPHI = (SCREENS.sihwang.a0 + SCREENS.sihwang.a1) / 2;
export const CORNER = { phi: CPHI, desk: { dz: 2.2, len: 6.2, w: 1.1, h: 0.74 }, anchorsDz: 1.3,
  cams: [{ dx: -3.8, dz: 4.6, a: 0.35 }, { dx: 3.8, dz: 4.6, a: -0.35 }] };
// frame → world: the wall point, the along-wall and into-room directions; rotY turns a thing built facing +z (the room)
export function cornerToWorld(dx, dz){
  const p = arcPt(CPHI, ARC.r), tx = Math.cos(CPHI), tz = Math.sin(CPHI), ix = -Math.sin(CPHI), iz = Math.cos(CPHI);
  return { x: p.x + tx * dx + ix * dz, z: p.z + tz * dx + iz * dz };
}
CORNER.rotY = -CPHI;
// are you watching the newsroom (anywhere among the curved rows, in front of the straight back rows)?
export function nearCorner(x, z){ return z < ARC.cz - 1; }
// the doorway: in the curved wall, past the left end of the screens (facing into the room)
const DPHI = SCREENS.left - 2.6 / ARC.r, DP = arcPt(DPHI, ARC.r);
export const DOOR = { phi: DPHI, w: 2.0, h: 3.4, x0: DP.x - 1.0, x1: DP.x + 1.0, z: DP.z };   // (x0/x1: only for the closed studio's old maths)
export const DOOR_X = (DOOR.x0 + DOOR.x1) / 2;
export const CORRIDOR = { x0: DOOR.x0, x1: DOOR.x1, z0: DOOR.z, z1: DOOR.z, h: DOOR.h };   // (reopening the studio: hang it off the curve first)   // (no corridor: the doorway itself)

// the studio in its own frame
export const L = { x0: -18, x1: 0, z0: -12, z1: 12, h: 9.5 };
export const L_DOOR = { z0: -(DOOR.x1 - DOOR.x0) / 2, z1: (DOOR.x1 - DOOR.x0) / 2, h: DOOR.h };
export const ROT = -Math.PI / 2;                         // local -x (into the studio) → world -z
export function toWorld(x, z){ return { x: DOOR_X - z, z: CORRIDOR.z0 + x }; }
const c0 = toWorld(L.x0, L.z0), c1 = toWorld(L.x1, L.z1);
export const STUDIO = { x0: Math.min(c0.x, c1.x), x1: Math.max(c0.x, c1.x), z0: Math.min(c0.z, c1.z), z1: Math.max(c0.z, c1.z), h: L.h };

// the set, in the studio's frame
export const DESK = { x: -14, z: 0, w: 1.2, len: 7.2, h: 0.74 };       // anchor desk (long side across, facing the entrance)
export const ANCHORS_L = [
  { name: '물개미 앵커', color: 0, look: 'b', x: -15, z: -1.5 },
  { name: '불개미 캐스터', color: 0, look: 'c', x: -15, z: 1.5 },
];
export const SCREEN = { x: L.x0 + 0.06, z: 0, w: 14, h: 7.875, y: 5.25 };   // the broadcast wall (16:9)
export const CAMERAS = [{ x: -8.6, z: -3.8, a: 0.3 }, { x: -7.8, z: 0, a: 0 }, { x: -8.6, z: 3.8, a: -0.3 }];
// the shot the main room's TV shows (from behind the audience, over their heads)
export const TV_CAM = { from: { x: -2.4, y: 3.6, z: 0 }, to: { x: -16, y: 2.4, z: 0 }, fov: 46 };
const SEATS_L = [];
{
  const side = [2.2, 4.0, 5.8, 7.6, 9.4];   // both sides of the middle aisle
  const rows = [{ x: -5.8, zs: side.slice(0, 4) }, { x: -3.9, zs: side }, { x: -2.0, zs: side.slice(1) }];
  for (const r of rows) for (const z of r.zs) for (const sg of [-1, 1]) SEATS_L.push({ x: r.x, z: sg * z });
}

// ---- in world coordinates ----
export const ANCHORS = ANCHORS_L.map(a => ({ ...a, ...toWorld(a.x, a.z), r: Math.PI / 2 + ROT }));
// audience bean bags, facing the desk: ry turns the bag, face is where a seated ant looks
export const STUDIO_SEATS = SEATS_L.map(s => ({ ...toWorld(s.x, s.z), ry: Math.PI / 2 + ROT, face: -Math.PI / 2 + ROT }));
export const STUDIO_OBST = STUDIO_OPEN ? [
  ...[-2.9, -1.45, 0, 1.45, 2.9].map(dz => ({ ...toWorld(DESK.x, DESK.z + dz), r: 0.82 })),
  ...CAMERAS.map(c => ({ ...toWorld(c.x, c.z), r: 0.55 })),
] : [   // the 시황 corner's desk and cameras
  ...[-2.45, -1.2, 0, 1.2, 2.45].map(dx => ({ ...cornerToWorld(dx, CORNER.desk.dz), r: 0.78 })),
  ...CORNER.cams.map(c => ({ ...cornerToWorld(c.dx, c.dz), r: 0.55 })),
];

// where people can stand (an ant keeps this far from walls)
const M = 0.6, MC = 0.45;
export const WALK = [
  { name: 'main', x0: MAIN.x0 + M, x1: MAIN.x1 - M, z0: MAIN.z0 + ARC_M, z1: MAIN.z1 - M, arc: true },
].concat(STUDIO_OPEN ? [
  { name: 'door', x0: DOOR.x0 + MC, x1: DOOR.x1 - MC, z0: MAIN.z0 - 1.2, z1: MAIN.z0 + 1.6 },   // through the doorway
  { name: 'studio', x0: STUDIO.x0 + M, x1: STUDIO.x1 - M, z0: STUDIO.z0 + M, z1: STUDIO.z1 - M },
] : []);
const inside = (r, x, z) => x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1 && (!r.arc || inRoom(x, z, WALL_M, ARC_M));
export function walkable(x, z){ return WALK.some(r => inside(r, x, z)); }
// which space a point is in (for the camera and the HUD): main, corridor or studio
export function regionOf(x, z){ return !STUDIO_OPEN || inRoom(x, z, -0.3) ? 'main' : 'studio'; }
export function boundsOf(region){ return region === 'studio' ? STUDIO : MAIN; }

// a step from p to q: taken whole if it lands somewhere walkable, else slid along x or z, else not taken
export function stepWalk(p, qx, qz){
  if (walkable(qx, qz)){ p.x = qx; p.z = qz; return true; }
  if (walkable(qx, p.z)){ p.x = qx; return true; }
  if (walkable(p.x, qz)){ p.z = qz; return true; }
  return false;
}
// the server's check on a reported position: inside a walkable space (a little slack), else pulled into the main room
export function clampWalk(x, z){
  const slack = 0.6;
  if (WALK.some(r => x >= r.x0 - slack && x <= r.x1 + slack && z >= r.z0 - slack && z <= r.z1 + slack && (!r.arc || inRoom(x, z, WALL_M - slack, ARC_M - slack)))) return [x, z];
  const p = clampRoom({ x, z }, WALL_M, ARC_M);
  return [p.x, p.z];
}
// the two ends of the corridor, and waypoints from a to b through them when they are in different spaces
export const MAIN_DOOR = { x: DOOR_X, z: DOOR.z + 1.0 };
export const STUDIO_DOOR = { x: DOOR_X, z: DOOR.z - 1.0 };
export function route(a, b){
  const ra = regionOf(a.x, a.z), rb = regionOf(b.x, b.z);
  if (ra === rb) return [b];
  return ra === 'main' ? [MAIN_DOOR, STUDIO_DOOR, b] : [STUDIO_DOOR, MAIN_DOOR, b];
}
export function pushOutStudio(p){
  for (const o of STUDIO_OBST){
    const dx = p.x - o.x, dz = p.z - o.z, d = Math.hypot(dx, dz);
    if (d < o.r){ if (d < 1e-4){ p.x = o.x + o.r; } else { p.x = o.x + dx / d * o.r; p.z = o.z + dz / d * o.r; } }
  }
}
