// w-cast: 물개미 · 불개미, the newsroom's two hosts, live in 3D on the curved wall's newsroom screen.
// A small studio of its own (backdrop, desk, the two ants, lights) is rendered by a second camera into a texture that
// fills the newsroom screen, just behind it (m-studio's canvas turns into a see-through overlay: top bar, subtitles, 시세 row).
//   물개미 앵커 (blue, suit and glasses): the numbers, calm.   불개미 캐스터 (red, a gold 불개미 band): the reactions, the weather.
// m-studio calls G.castSay(speaker, text) when a line goes on air; the speaker's mouth moves for about as long as the line
// takes to read, the other one turns to listen, and the camera sometimes cuts to the speaker.
import { G } from './g.js';
import { SCREENS } from './lounge.js';
import * as S from './studio.js';

const T = window.THREE;
export const CAST_RECT = { x: 0, y: 0, w: 1920, h: 1080 };   // (the whole screen: m-studio's canvas is a see-through overlay in front)
export const HOSTS = [
  { name: '물개미 앵커', look: 'b', tint: { body: '#3f7fe6', tie: '#e2c27e' }, x: -0.85, rim: '#4c8dff' },
  { name: '불개미 캐스터', look: 'c', tribe: '불개미', tint: { body: '#d63a24', tie: '#ffd36b' }, x: 0.85, rim: '#ff5a3c' },
];
const BODY0 = '7d3a22', TIE0 = 'c8323c', BAND0 = 'e23b3b';   // look colour 0's body and tie, the 불개미 band (what tint() swaps)

// recolour a rig: every material still in look colour 0 becomes the host's colour (cloned: rigs share materials)
export function tint(P, t){
  const swap = { [BODY0]: t.body, [TIE0]: t.tie, [BAND0]: t.tie };
  P.g.traverse(m => {
    if (!m.isMesh || !m.material || !m.material.color) return;
    const to = swap[m.material.color.getHexString()];
    if (!to) return;
    m.material = m.material.clone(); m.material.color.set(to);
  });
}

const st = { built: false, rt: null, scene: null, cam: null, hosts: [], shot: 'wide', shotAt: 0, speaker: -1, talkUntil: 0,
  lastRender: 0, back: null, seg: '' };

function canvasTex(w, h){ const c = document.createElement('canvas'); c.width = w; c.height = h; const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; return { c, x: c.getContext('2d'), t }; }

// the studio wall behind them: navy, a soft city, the brand big and faint, the segment's name
function drawBack(){
  const { c, x } = st.back, W = c.width, H = c.height;
  const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#13224f'); g.addColorStop(1, '#070d22'); x.fillStyle = g; x.fillRect(0, 0, W, H);
  const glow = x.createRadialGradient(W / 2, H * 0.42, 20, W / 2, H * 0.42, W * 0.5); glow.addColorStop(0, 'rgba(70,120,255,.45)'); glow.addColorStop(1, 'rgba(70,120,255,0)');
  x.fillStyle = glow; x.fillRect(0, 0, W, H);
  x.fillStyle = 'rgba(120,160,255,.16)';
  for (let i = 0, bx = 0; bx < W; i++){ const bw = 50 + (i * 37) % 80, bh = 120 + (i * 61) % 260; x.fillRect(bx, H * 0.78 - bh, bw, bh); bx += bw + 8; }
  x.fillStyle = 'rgba(255,210,120,.5)';
  for (let i = 0; i < 160; i++){ const wx = (i * 97) % W, wy = H * 0.78 - 20 - (i * 53) % 300; x.fillRect(wx, wy, 6, 8); }
  x.strokeStyle = 'rgba(90,140,255,.5)'; x.lineWidth = 6;
  for (const yy of [H * 0.12, H * 0.82]){ x.beginPath(); x.moveTo(0, yy); x.lineTo(W, yy); x.stroke(); }
  x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillStyle = 'rgba(255,255,255,.08)'; x.font = `800 260px ${G.UI}`; x.fillText(G.BRAND, W / 2, H * 0.45);
  x.fillStyle = '#ffd36b'; x.font = `700 84px ${G.UI}`; x.fillText(st.seg || '뉴스룸', W / 2, H * 0.92);
  st.back.t.needsUpdate = true;
}
// the desk's front: the brand, and each host's name plate
function deskFront(){
  const t = canvasTex(2048, 300), { x } = t;
  const g = x.createLinearGradient(0, 0, 0, 300); g.addColorStop(0, '#1d3580'); g.addColorStop(1, '#0d1a45'); x.fillStyle = g; x.fillRect(0, 0, 2048, 300);
  x.fillStyle = '#3f6cff'; x.fillRect(0, 0, 2048, 12);
  x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#fff'; x.font = `800 120px ${G.UI}`; x.fillText(G.BRAND, 1024, 160);
  t.t.needsUpdate = true; return t;
}
function plate(name, col){
  const t = canvasTex(512, 128), { x } = t;
  x.fillStyle = '#0b1430'; x.fillRect(0, 0, 512, 128); x.fillStyle = col; x.fillRect(0, 0, 16, 128);
  x.fillStyle = '#fff'; x.font = `700 58px ${G.UI}`; x.textBaseline = 'middle'; x.textAlign = 'center'; x.fillText(name, 266, 66);
  t.t.needsUpdate = true; return t;
}

function build(){
  const W = 1600, H = Math.round(1600 * CAST_RECT.h / CAST_RECT.w);
  const RT = T.WebGLMultisampleRenderTarget || T.WebGLRenderTarget;
  st.rt = new RT(W, H, { depthBuffer: true });
  const sc = st.scene = new T.Scene(); sc.background = new T.Color('#081028');
  st.cam = new T.PerspectiveCamera(26, W / H, 0.1, 40);
  // the wall
  st.back = canvasTex(2048, 1024); drawBack();
  const back = new T.Mesh(new T.PlaneGeometry(12, 6), new T.MeshBasicMaterial({ map: st.back.t }));
  back.position.set(0, 2.1, -2.4); sc.add(back);
  // a glossy floor and the desk (a long low counter, white top, brand front)
  const floor = new T.Mesh(new T.PlaneGeometry(12, 8), new T.MeshStandardMaterial({ color: '#0e1838', roughness: 0.35, metalness: 0.3 }));
  floor.rotation.x = -Math.PI / 2; sc.add(floor);
  const front = deskFront();
  const desk = new T.Group(); desk.position.set(0, 0, 0.75); sc.add(desk);
  const DH = 0.6;   // the desk top (low: they show from the chest up)
  const body = new T.Mesh(new T.BoxGeometry(3.4, DH - 0.04, 0.7), [
    new T.MeshStandardMaterial({ color: '#13245a', roughness: 0.5 }), new T.MeshStandardMaterial({ color: '#13245a', roughness: 0.5 }),
    new T.MeshStandardMaterial({ color: '#13245a', roughness: 0.5 }), new T.MeshStandardMaterial({ color: '#13245a', roughness: 0.5 }),
    new T.MeshBasicMaterial({ map: front.t }), new T.MeshStandardMaterial({ color: '#13245a', roughness: 0.5 })]);
  body.position.y = (DH - 0.04) / 2; desk.add(body);
  const top = new T.Mesh(new T.BoxGeometry(3.6, 0.06, 0.86), new T.MeshStandardMaterial({ color: '#f1f2f6', roughness: 0.25 }));
  top.position.y = DH; desk.add(top);
  const glowStrip = new T.Mesh(new T.BoxGeometry(3.42, 0.03, 0.02), new T.MeshBasicMaterial({ color: '#4c7dff' }));
  glowStrip.position.set(0, 0.06, 0.36); desk.add(glowStrip);
  // the two hosts, behind the desk, a little turned to each other
  st.hosts = HOSTS.map((h, i) => {
    const P = G.buildLook(h.look, 0, h.tribe || h.name);
    tint(P, h.tint);
    P.g.position.set(h.x, 0, 0.05); P.g.rotation.y = i ? -0.22 : 0.22; sc.add(P.g);
    // a mouth that opens while they talk (where the frown sits, a little in front)
    const mouth = new T.Mesh(new T.SphereGeometry(0.05, 16, 10), new T.MeshBasicMaterial({ color: '#3a0e0c' }));
    mouth.position.copy(P.frown.position); mouth.position.z += 0.012; mouth.scale.set(1.25, 0.25, 0.45); P.head.add(mouth);
    // props: papers for the anchor, a gold pointer for the caster
    if (i === 0){
      const paper = new T.Mesh(new T.BoxGeometry(0.34, 0.01, 0.24), new T.MeshStandardMaterial({ color: '#fbfbf5', roughness: 0.8 }));
      paper.position.set(h.x + 0.25, DH + 0.035, 0.75); paper.rotation.y = 0.2; sc.add(paper);
    } else {
      const stick = new T.Mesh(new T.CylinderGeometry(0.012, 0.012, 0.6, 8), new T.MeshStandardMaterial({ color: '#e2c27e', roughness: 0.3, metalness: 0.8 }));
      stick.position.set(0, -P.armLen - 0.04, 0.22); stick.rotation.x = Math.PI / 2 - 0.3; P.armR.add(stick);
    }
    const pl = plate(h.name, h.rim);
    const pm = new T.Mesh(new T.PlaneGeometry(0.56, 0.14), new T.MeshBasicMaterial({ map: pl.t }));
    pm.position.set(h.x, DH + 0.1, 1.12); pm.rotation.x = -0.3; sc.add(pm);   // (a little tent card at the desk's front edge)
    // a coloured rim light from behind, theirs
    const rim = new T.PointLight(h.rim, 1.4, 5, 2); rim.position.set(h.x * 1.6, 2.4, -1.2); sc.add(rim);
    return { P, mouth, blinkAt: 2 + i * 1.7, seed: i * 2.1 };
  });
  sc.add(new T.HemisphereLight(0xcfdcff, 0x1a1c2a, 0.75));
  const key = new T.DirectionalLight(0xfff2e0, 1.15); key.position.set(-1.5, 3.5, 5); sc.add(key);
  const fill = new T.DirectionalLight(0x9fb8ff, 0.45); fill.position.set(2.5, 2, 4); sc.add(fill);
  // on the newsroom screen: a curved patch over CAST_RECT, a hair in front of the screen
  const A = SCREENS.sihwang, R = SCREENS.r, X0 = CAST_RECT.x / 1920, X1 = (CAST_RECT.x + CAST_RECT.w) / 1920;
  const a0 = A.a0 + (A.a1 - A.a0) * X0, a1 = A.a0 + (A.a1 - A.a0) * X1;
  const yT = A.y0 + A.h * (1 - CAST_RECT.y / 1080), yB = A.y0 + A.h * (1 - (CAST_RECT.y + CAST_RECT.h) / 1080);
  st.mesh = G.arcMesh(R + 0.006, a0, a1, yB, yT, new T.MeshBasicMaterial({ map: st.rt.texture, toneMapped: false, fog: false }));
  st.built = true;
  setShot('wide', 0);
}

// shots: the two of them, or one close
function setShot(kind, now){
  st.shot = kind; st.shotAt = now;
}
function aimCam(now){
  const c = st.cam, k = Math.min(1, (now - st.shotAt) / 9000);   // a slow push-in over each shot
  if (st.shot === 'wide'){ c.position.set(0, 1.08, 5.0 - k * 0.3); c.lookAt(0, 0.9, 0); }
  else {
    const h = HOSTS[st.shot === 'h0' ? 0 : 1];
    c.position.set(h.x * 0.45, 1.15, 3.1 - k * 0.2); c.lookAt(h.x, 1.04, 0);
  }
}

export function castSay(speaker, text, ms){
  if (!st.built) return;
  const now = performance.now();
  const changed = speaker !== st.speaker;
  st.speaker = speaker;
  st.talkUntil = now + (ms || Math.min(7200, 600 + (text || '').length * 140)) - 250;
  // cut: to the speaker when the turn changes (often), back to both now and then
  if (changed && Math.random() < 0.6) setShot('h' + speaker, now);
  else if (Math.random() < 0.5) setShot('wide', now);
}
export function castSeg(title){
  if (!st.built || title === st.seg) return;
  st.seg = title; drawBack();
}

function animate(now){
  const t = now / 1000, talking = now < st.talkUntil;
  st.hosts.forEach((h, i) => {
    const P = h.P, me = talking && st.speaker === i, other = 1 - i;
    // breathing, and a small sway
    P.body.position.y = Math.sin(t * 1.6 + h.seed) * 0.008;
    P.body.rotation.z = Math.sin(t * 0.7 + h.seed) * 0.02;
    // head: the speaker nods along and faces the camera; the listener turns to the speaker now and then
    const toOther = (HOSTS[other].x > HOSTS[i].x ? 1 : -1) * 0.45;
    const look = me ? 0 : (Math.sin(t * 0.35 + h.seed) > -0.2 ? toOther : 0);
    P.head.rotation.y += (look - P.head.rotation.y) * 0.08;
    P.head.rotation.x = me ? Math.sin(t * 5.2) * 0.05 : Math.sin(t * 0.9 + h.seed) * 0.02;
    P.head.rotation.z = me ? Math.sin(t * 2.1) * 0.04 : 0;
    // mouth
    const m = me ? 0.25 + 0.75 * Math.abs(Math.sin(t * 12.5 + Math.sin(t * 6.3) * 1.4)) : 0.2;
    h.mouth.scale.y += (m - h.mouth.scale.y) * 0.5;
    // blink
    if (t > h.blinkAt){ h.blinkAt = t + 2.4 + ((i + t * 7) % 3); h.blinkEnd = t + 0.12; }
    const shut = h.blinkEnd && t < h.blinkEnd;
    P.eyes.forEach(e => { e.scale.y = shut ? P.eyeY * 0.12 : P.eyeY; });
    // arms: the speaker talks with a hand; the caster waves the pointer
    const ar = me ? -0.55 - 0.35 * Math.sin(t * (i ? 3.1 : 2.2)) : -0.12;
    P.armR.rotation.x += (ar - P.armR.rotation.x) * 0.12;
    P.armR.rotation.z = me ? -0.25 : -0.08;
    P.armL.rotation.x += ((me && i === 0 ? -0.25 : -0.08) - P.armL.rotation.x) * 0.1;
    P.armL.rotation.z = 0.08;
    // feelers
    P.antL.rotation.z = Math.sin(t * 3 + h.seed) * (me ? 0.12 : 0.04);
    P.antR.rotation.z = -Math.sin(t * 3 + h.seed + 1) * (me ? 0.12 : 0.04);
  });
}

function castUpdate(dt, nowPerf){
  if (!st.built) return;
  // full rate while the screen can be seen well (in front of the back rows), a few frames a second otherwise
  const p = G.player, near = !p || p.z < S.MAIN.z1 - 4;
  if (!near && nowPerf - st.lastRender < 250) return;
  st.lastRender = nowPerf;
  animate(nowPerf); aimCam(nowPerf);
  const r = G.renderer, prev = r.getRenderTarget();
  r.setRenderTarget(st.rt); r.render(st.scene, st.cam); r.setRenderTarget(prev);
}

export function init(){
  if (S.STUDIO_OPEN || !G.FEATURES.cast || !G.buildLook || !G.arcMesh) return;
  build();
  // the desk ants in the room: the same two (blue and red)
  const desk = G.newsAnchors ? G.newsAnchors() : [];
  desk.forEach((av, i) => av.p && HOSTS[i] && tint(av.p, HOSTS[i].tint));
  G.CAST_FULL = CAST_RECT.w >= 1920;
  Object.assign(G, { castSay, castSeg, castUpdate, CAST_RECT, castTint: tint, CAST_HOSTS: HOSTS, castState: st });
  if (document.fonts) document.fonts.load(`700 84px ${G.UI}`, `${G.BRAND} 물개미 앵커 불개미 캐스터 뉴스룸`).then(() => { drawBack(); }).catch(() => {});
}
