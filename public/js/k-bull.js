// 불개미상 (불장 기원): our own design. A glossy red 불개미 lunges in from the side and bites a bronze 일개미 in the
// middle of its body (the thorax); the 일개미 rears a little with its front legs in the air. Two sculpted six-legged ants (elbowed feelers, a thin waist, a
// round gaster) on the round dark stone base with a glowing ring of ▲ marks and a plaque. Back wall (lounge.js BULL).
import { G } from './g.js';
import { BULL } from './lounge.js';
const T = window.THREE;

// smooth helpers
const ball = (r, sx = 1, sy = 1, sz = 1) => new T.SphereGeometry(r, 32, 24).scale(sx, sy, sz);
function tube(points, r0, r1, sides = 14){
  const curve = new T.CatmullRomCurve3(points.map(p => new T.Vector3(...p)));
  const segs = 24, g = new T.TubeGeometry(curve, segs, 1, sides, false), p = g.attributes.position;
  for (let i = 0; i <= segs; i++){
    const c = curve.getPointAt(i / segs), rad = r0 + (r1 - r0) * (i / segs);
    for (let j = 0; j <= sides; j++){
      const k = i * (sides + 1) + j, v = new T.Vector3(p.getX(k), p.getY(k), p.getZ(k)).sub(c).multiplyScalar(rad).add(c);
      p.setXYZ(k, v.x, v.y, v.z);
    }
  }
  g.computeVertexNormals();
  return { g, end: curve.getPointAt(1), start: curve.getPointAt(0) };
}
const BASE_H = 0.2;

// one sculpted ant, facing +x, its body centred at the origin; feet are placed in the parent's space (the base top)
// o: { mat, dark, eye, pitch (body tilt, + = nose up), bite (mandible gap), legs: [[hip x, knee lift, foot x, foot y, foot z]…] }
function sculptAnt(o){
  const g = new T.Group(), body = new T.Group(); g.add(body);
  const add = (geo, mat = o.mat, par = body) => { const m = new T.Mesh(geo, mat); m.castShadow = true; par.add(m); return m; };
  // gaster, the two-knot waist, the thorax, the head
  add(ball(0.78, 1, 0.78, 0.8).rotateZ(-0.18).translate(-1.05, -0.05, 0));
  add(ball(0.13, 1, 1.25, 1).translate(-0.22, 0.02, 0)); add(ball(0.12, 1, 1.15, 1).translate(-0.02, 0.06, 0));
  add(ball(0.5, 1.2, 0.62, 0.58).rotateZ(0.32).translate(0.42, 0.2, 0));
  add(ball(0.42, 1.02, 0.92, 0.9).translate(1.12, 0.42, 0));
  // a glossy ridge on the gaster (catches the spot light)
  add(new T.TorusGeometry(0.62, 0.025, 8, 40).scale(1, 0.8, 0.82).rotateY(Math.PI / 2).translate(-0.82, -0.04, 0), o.dark);
  for (const sd of [1, -1]){
    // eyes on the sides of the head
    add(ball(0.11, 0.9, 1.15, 0.7).translate(1.22, 0.5, sd * 0.33), o.eye);
    // mandibles: curved hooks pointing forward and down, `bite` apart
    add(tube([[1.42, 0.28, sd * 0.14], [1.68, 0.2, sd * (0.1 + o.bite)], [1.86, 0.1, sd * (0.02 + o.bite * 0.4)]], 0.07, 0.02).g, o.dark);
    // elbowed feelers: a scape up and back, then the club forward and down
    add(tube([[1.3, 0.72, sd * 0.14], [1.24, 1.12, sd * 0.3], [1.2, 1.42, sd * 0.36]], 0.045, 0.035).g, o.dark);
    add(tube([[1.2, 1.42, sd * 0.36], [1.55, 1.48, sd * 0.42], [1.86, 1.3 + (o.feel || 0), sd * 0.46]], 0.035, 0.05).g, o.dark);
  }
  body.rotation.z = o.pitch || 0;
  // legs: hip on the thorax (in body space, turned into the parent's space), a high knee, the foot where told
  body.updateMatrix();
  for (const [hx, lift, fx, fy, fz] of o.legs){
    for (const sd of [1, -1]){
      const hip = new T.Vector3(hx, 0.02, sd * 0.2).applyMatrix4(body.matrix);
      const foot = new T.Vector3(fx, fy, sd * fz);
      const knee = hip.clone().lerp(foot, 0.42); knee.y = Math.max(hip.y, foot.y) + lift; knee.z = sd * (Math.abs(foot.z) * 0.75 + 0.1);
      add(tube([hip.toArray(), knee.toArray(), foot.toArray()], 0.075, 0.04).g, o.dark, g);
      add(ball(0.06, 1.4, 0.6, 1).translate(foot.x, foot.y + 0.02, foot.z), o.dark, g);
    }
  }
  return g;
}

// the scene: the 일개미 turned three-quarters toward the lounge, the 불개미 coming in from its side (on the left, seen
// from the lounge) with its jaws clamped on the 일개미's thorax, between its legs; the 일개미 rears a little, front legs
// in the air, feelers flung back
const FIRE = { k: 0.8, x: -0.53, z: 0.19, pitch: -0.12, lowFoot: -1.15 };
const WORK = { k: 0.66, x: 0.87, z: -0.15, yaw: -0.8, pitch: 0.18 };
// the whole piece is turned a little toward the lounge's left so the bite on the thorax faces the rows
const TURN = -0.5, PIECE_K = 0.86;
function buildBite(red, redDark, bronze, bronzeDark, eye){
  const g = new T.Group();
  const fire = sculptAnt({ mat: red, dark: redDark, eye, pitch: FIRE.pitch, bite: 0.0, feel: -0.12,
    legs: [[0.62, 0.42, 0.75, FIRE.lowFoot, 0.95], [0.42, 0.5, 0.05, FIRE.lowFoot, 1.08], [0.22, 0.45, -0.95, FIRE.lowFoot, 0.95]] });
  fire.scale.setScalar(FIRE.k); fire.position.set(FIRE.x, BASE_H - FIRE.lowFoot * FIRE.k, FIRE.z);
  g.add(fire);
  const work = sculptAnt({ mat: bronze, dark: bronzeDark, eye, pitch: WORK.pitch, bite: 0.16, feel: 0.45,
    legs: [[0.62, 0.3, 1.25, -0.2, 0.95], [0.42, 0.5, 0.3, -1.0, 1.15], [0.22, 0.5, -0.65, -1.0, 1.05]] });
  work.scale.setScalar(WORK.k); work.rotation.y = WORK.yaw; work.position.set(WORK.x, BASE_H + WORK.k, WORK.z);
  g.add(work);
  return g;
}

function plaqueTexture(){
  const c = document.createElement('canvas'); c.width = 512; c.height = 300;
  const tex = G.canvasTex(c);
  const draw = () => {
    const x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, 0, 300); g.addColorStop(0, '#2c2f34'); g.addColorStop(1, '#1b1d21');
    x.fillStyle = g; x.fillRect(0, 0, 512, 300);
    x.strokeStyle = '#d9a93c'; x.lineWidth = 6; x.strokeRect(14, 14, 484, 272);
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillStyle = '#f2c94c'; x.font = `700 66px ${G.UI}`; x.fillText('불개미 출격', 256, 100);
    x.fillStyle = '#ff6b73'; x.font = `700 34px ${G.UI}`; x.fillText('▲ ▲ ▲', 256, 165);
    x.fillStyle = '#c9b27a'; x.font = `600 28px ${G.UI}`; x.fillText('일개미를 무는 불개미', 256, 222);
    tex.needsUpdate = true;
  };
  draw();
  return { tex, draw };
}
// the base's rim: a glowing strip of ▲ marks
function rimTexture(){
  const c = document.createElement('canvas'); c.width = 2048; c.height = 64;
  const x = c.getContext('2d');
  x.fillStyle = '#16181b'; x.fillRect(0, 0, 2048, 64);
  x.fillStyle = '#ff5a63';
  for (let i = 0; i < 32; i++){
    const cx = 32 + i * 64; x.beginPath(); x.moveTo(cx, 14); x.lineTo(cx + 13, 48); x.lineTo(cx - 13, 48); x.closePath(); x.fill();
  }
  return G.canvasTex(c, true);
}

let plaque = null;
export function init(){
  const { scene } = G;
  const root = new T.Group(); root.position.set(BULL.x, 0, BULL.z); root.rotation.y = BULL.ry || 0; scene.add(root);

  // round dark stone base with a glowing ▲ rim
  const stone = new T.MeshStandardMaterial({ color: '#2e3136', roughness: 0.55, metalness: 0.2 });
  const top = new T.Mesh(new T.CylinderGeometry(1, 1, BASE_H, 64).scale(BULL.rx, 1, BULL.rz), stone);
  top.position.y = BASE_H / 2; root.add(top);
  const rimTex = rimTexture(); rimTex.repeat.set(2, 1);
  const rim = new T.Mesh(new T.CylinderGeometry(1, 1, 0.07, 64, 1, true).scale(BULL.rx + 0.005, 1, BULL.rz + 0.005),
    new T.MeshBasicMaterial({ map: rimTex, toneMapped: false }));
  rim.position.y = BASE_H * 0.55; root.add(rim);

  // the two ants, turned so that from the lounge the 불개미 is on the left chasing to the right
  const piece = new T.Group(); piece.rotation.y = Math.PI + TURN; piece.scale.setScalar(PIECE_K); root.add(piece);
  const red = new T.MeshStandardMaterial({ color: '#d0121a', roughness: 0.2, metalness: 0.3, emissive: '#480202' });
  const redDark = new T.MeshStandardMaterial({ color: '#8a0a0e', roughness: 0.3, metalness: 0.45, emissive: '#1c0101' });
  const bronze = new T.MeshStandardMaterial({ color: '#a8743a', roughness: 0.3, metalness: 0.6, emissive: '#1f1203' });
  const bronzeDark = new T.MeshStandardMaterial({ color: '#4a3016', roughness: 0.35, metalness: 0.55 });
  const eye = new T.MeshStandardMaterial({ color: '#0b0b0d', roughness: 0.08, metalness: 0.4 });
  piece.add(buildBite(red, redDark, bronze, bronzeDark, eye));
  const dark = new T.MeshStandardMaterial({ color: '#3a2a14', roughness: 0.4, metalness: 0.5 });

  // plaque on a short post in front, facing the lounge (-z)
  plaque = plaqueTexture();
  const post = new T.Mesh(new T.CylinderGeometry(0.05, 0.06, 0.55, 12), dark);
  post.position.set(0, 0.275, -BULL.rz - 0.4); root.add(post);
  const plate = new T.Mesh(new T.PlaneGeometry(0.66, 0.39), new T.MeshStandardMaterial({ map: plaque.tex, roughness: 0.5, metalness: 0.3 }));
  plate.position.set(0, 0.66, -BULL.rz - 0.42);
  plate.rotation.order = 'YXZ'; plate.rotation.set(-0.6, Math.PI, 0);
  root.add(plate);
  const back = new T.Mesh(new T.BoxGeometry(0.7, 0.43, 0.03), dark);
  back.position.copy(plate.position); back.rotation.copy(plate.rotation); back.translateZ(-0.018); root.add(back);

  // contact shadow and a warm spot from the ceiling
  const sc = document.createElement('canvas'); sc.width = sc.height = 128;
  const sx = sc.getContext('2d'), sg = sx.createRadialGradient(64, 64, 0, 64, 64, 64);
  sg.addColorStop(0, 'rgba(0,0,0,.5)'); sg.addColorStop(0.7, 'rgba(0,0,0,.2)'); sg.addColorStop(1, 'rgba(0,0,0,0)');
  sx.fillStyle = sg; sx.fillRect(0, 0, 128, 128);
  const shadow = new T.Mesh(new T.PlaneGeometry(2 * BULL.rx + 1.4, 2 * BULL.rz + 1.2).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ map: new T.CanvasTexture(sc), transparent: true, depthWrite: false }));
  shadow.position.y = 0.012; root.add(shadow);
  const spot = new T.SpotLight(0xffe6c4, 1.15, 18, 0.42, 0.65, 1.2);
  root.updateMatrixWorld(true);
  spot.position.copy(root.localToWorld(new T.Vector3(-0.6, 12.6, -2.2)));   // from the ceiling, a little in front
  spot.target.position.copy(root.localToWorld(new T.Vector3(0, 1.6, 0)));
  scene.add(spot, spot.target);

  if (document.fonts) document.fonts.load(`700 66px ${G.UI}`, '불개미 출격 일개미를 무는 불개미 ▲').then(() => plaque.draw()).catch(() => {});
}
