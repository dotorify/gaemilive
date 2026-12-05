// HUD refresh + the render loop + 클럽 (the operator's /클럽 light-and-sound show).
import { G, $ } from './g.js';
const T = window.THREE;

/* ---------------- HUD ---------------- */
let sr, glowTarget, soxlGlowTarget, lightBase;
let lastBoard = 0, lastSec = -1, lastSr = 0, soxlSt = '', coinSt = '', lastT = 0, coinGlowTarget;

function refreshHud(){
  const vs = G.STOCKS.map(s => G.view(s)), sv = G.usView(G.SOXL);
  // 평단 chips flip red/blue as the price crosses them
  G.player.setAvg(G.player.avg); G.others.forEach(av => av.setAvg(av.avg));
  G.renderPnl();
  if (!G.avgPanel.hidden && !G.avgPrice.value) G.avgPlaceholder();
  if (vs.some(v => v.p != null) && Date.now() - lastSr > 30000){
    lastSr = Date.now();
    const parts = G.STOCKS.map((s, i) => {
      const v = vs[i];
      if (v.p == null) return '';
      return `${s.name} ${G.won(v.p)}원${v.pct != null ? ', 정규장 마감 대비 ' + G.fmtPct(v.pct) : ''}.`;
    });
    const soxl = sv.p == null ? '' : ` SOXL ${G.usd.format(sv.p)}달러${sv.pct != null ? ', 24시간 대비 ' + G.fmtPct(sv.pct) : ''}.`;
    sr.textContent = parts.join(' ') + soxl;
  }
  const both = dir => vs.every(v => v.dir === dir);
  glowTarget.set(both('up') ? '#ff4d57' : both('down') ? '#3f8cff' : '#ffb547');
  soxlGlowTarget.set(sv.dir === 'up' ? '#ff4d57' : sv.dir === 'down' ? '#3f8cff' : '#ffb547');
}

// phones upright: the view's centre moves up into the open space above the chat (f-net.js measures it)
let viewShift = 0;
function applyViewShift(){
  const w = window.innerWidth, h = window.innerHeight, c = G.camera;
  if (viewShift > 4) c.setViewOffset(w, h, 0, Math.round(viewShift), w, h); else if (c.view) c.clearViewOffset();
}
G.setViewShift = px => { if (Math.abs(px - viewShift) < 2) return; viewShift = px; applyViewShift(); };
function resize(){
  const w = window.innerWidth, h = window.innerHeight;
  G.renderer.setSize(w, h, false);
  G.camera.aspect = w / h; G.camera.fov = G.baseFov(); G.camera.updateProjectionMatrix();
  applyViewShift();
}

/* ---------------- 클럽 ---------------- */
// at: start (performance.now ms); dur ms; drop: when the track kicks in (s); 128 BPM, first beat 0.043 s after the drop
const CLUB = { at: null, dur: 17000, drop: 2.0, bpm: 128, beat0: 0.043, k: 0, fx: 0, dance: 0, pulse: 0, blast: 0, beat: -1,
  hue: 0, hueMix: 0, idle: true };
// the air-horn blasts before the drop: [start, end] in seconds, the last one held
const CLUB_HORN = [[0.091, 0.2], [0.226, 0.37], [0.401, 0.545], [0.575, 0.735], [0.765, 0.9], [0.93, 1.085], [1.114, 1.26], [1.289, 2.0]];
const CLUB_FAN = 7, CLUB_SPOTS = 10, CLUB_DOTS = 280;
const club = {};   // meshes, lights and scratch objects, filled in init()

function seeded(seed){ let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }

function glowTexture(){
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  [[0, 1], [0.22, 0.6], [0.6, 0.12], [1, 0]].forEach(([o, a]) => g.addColorStop(o, `rgba(255,255,255,${a})`));
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  return new T.CanvasTexture(c);
}
function mirrorTexture(){
  const c = document.createElement('canvas'); c.width = 384; c.height = 192;
  const x = c.getContext('2d'), rnd = seeded(11);
  for (let i = 0; i < 24; i++) for (let j = 0; j < 12; j++){
    const v = 90 + Math.floor(rnd() * 165);
    x.fillStyle = `rgb(${v},${v},${Math.min(255, v + 18)})`; x.fillRect(i * 16, j * 16, 14.5, 14.5);
  }
  return new T.CanvasTexture(c);
}

function buildClub(){
  const { scene, ROOM, RX, RZ, keyLight, boardLight } = G;
  const hemi = scene.children.find(o => o.isHemisphereLight);
  const lamps = scene.children.find(o => o.isInstancedMesh && o.material && o.material.isMeshBasicMaterial && o.material.color.getHexString() === 'fff0d6');
  Object.assign(club, {
    hemi, lamps,
    base: { hemi: hemi.intensity, sky: hemi.color.clone(), ground: hemi.groundColor.clone(), key: keyLight.intensity,
      keyCol: keyLight.color.clone(), board: boardLight.intensity, bg: scene.background.clone(), near: scene.fog.near, far: scene.fog.far,
      lamp: lamps ? lamps.material.color.clone() : null },
    BG: new T.Color('#05020b'), GROUND: new T.Color('#12041c'), LAMP: new T.Color('#140b22'), HORNCOL: new T.Color('#5a2bff'),
    WHITE: new T.Color(0xffffff),
    PAL: ['#1dff55', '#a93bff', '#2d68ff', '#ff2ccf', '#18e2ff', '#ff3a3a'].map(c => new T.Color(c)),
    c1: new T.Color(), c2: new T.Color(), q: new T.Quaternion(), up: new T.Vector3(0, 1, 0), dir: new T.Vector3(),
    m4: new T.Matrix4(), sc: new T.Vector3(), p: new T.Vector3(),
  });
  const glow = glowTexture();
  const additive = (o = {}) => new T.MeshBasicMaterial(Object.assign({ color: 0xffffff, transparent: true, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false }, o));
  // laser emitters: four along the board wall, two dimmer ones over the ad wall
  club.EM = [
    // (four along the curved screen wall, aimed in towards the seats)
    ...[[-1.25, 12.3, 0.0, 0], [-0.3, 12.55, 1.3, 1], [0.3, 12.55, 2.6, 1], [1.25, 12.3, 3.9, 0]].map(([a, y, ph, c]) => {
      const R = G.ARC.r - 0.45;
      return { p: [G.ARC.cx + R * Math.sin(a), y, G.ARC.cz - R * Math.cos(a)], yaw: -a * 0.8, pitch: -0.5, ph, c, dim: 1 };
    }),
    { p: [ROOM.x0 + 0.8, 12.3, ROOM.z1 - 0.45], yaw: Math.PI - 0.5, pitch: -0.3, ph: 4.4, c: 2, dim: 0.6 },
    { p: [ROOM.x1 - 0.8, 12.3, ROOM.z1 - 0.45], yaw: Math.PI + 0.5, pitch: -0.3, ph: 5.6, c: 3, dim: 0.6 },
  ];
  const beams = club.EM.length * CLUB_FAN;
  const beamGeo = new T.CylinderGeometry(1, 1, 1, 6, 1, true); beamGeo.translate(0, 0.5, 0);
  club.core = new T.InstancedMesh(beamGeo, additive({ opacity: 0.95 }), beams);
  club.halo = new T.InstancedMesh(beamGeo, additive({ opacity: 0.11 }), beams);
  club.flareGeo = new T.BufferGeometry();
  club.flareGeo.setAttribute('position', new T.BufferAttribute(new Float32Array(club.EM.flatMap(e => e.p)), 3));
  club.flareGeo.setAttribute('color', new T.BufferAttribute(new Float32Array(club.EM.length * 3), 3));
  club.flares = new T.Points(club.flareGeo, new T.PointsMaterial({ map: glow, size: 3.2, sizeAttenuation: true, vertexColors: true, transparent: true, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false }));
  club.spots = new T.InstancedMesh(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), additive({ map: glow }), CLUB_SPOTS);
  club.BALL = new T.Vector3(RX, 10.6, G.ARC.cz - 6);   // over the middle of the seats
  club.ball = new T.Mesh(new T.SphereGeometry(0.6, 28, 18), new T.MeshBasicMaterial({ map: mirrorTexture() }));
  club.ball.position.copy(club.BALL);
  club.rod = new T.Mesh(new T.CylinderGeometry(0.035, 0.035, ROOM.h - club.BALL.y, 6), new T.MeshBasicMaterial({ color: 0x1a1a1f }));
  club.rod.position.set(club.BALL.x, (ROOM.h + club.BALL.y) / 2, club.BALL.z);
  const rnd = seeded(5);
  club.dirs = [];
  for (let i = 0; i < CLUB_DOTS; i++){
    const y = -0.97 + rnd() * 1.3, a = rnd() * Math.PI * 2, r = Math.sqrt(Math.max(0, 1 - y * y));
    club.dirs.push([Math.cos(a) * r, y, Math.sin(a) * r]);
  }
  club.dotGeo = new T.BufferGeometry();
  club.dotGeo.setAttribute('position', new T.BufferAttribute(new Float32Array(CLUB_DOTS * 3), 3));
  club.dots = new T.Points(club.dotGeo, new T.PointsMaterial({ map: glow, size: 0.75, sizeAttenuation: true, transparent: true, opacity: 0.9, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false }));
  club.meshes = [club.core, club.halo, club.flares, club.spots, club.ball, club.rod, club.dots];
  for (const m of [club.core, club.halo]) for (let i = 0; i < beams; i++) m.setColorAt(i, club.PAL[0]);
  for (let i = 0; i < CLUB_SPOTS; i++) club.spots.setColorAt(i, club.PAL[0]);
  // r128 culls instanced meshes by the base shape at the origin: never cull these
  for (const m of club.meshes){ m.frustumCulled = false; m.visible = false; scene.add(m); }
}

function clubOn(){ return CLUB.at != null && performance.now() < CLUB.at + CLUB.dur; }

// the mirror ball's dots: rays from the ball to wherever they hit the room's box
function clubDotsAt(ang){
  const { ROOM } = G, A = G.ARC, c = club.BALL, pos = club.dotGeo.attributes.position.array, ca = Math.cos(ang), sa = Math.sin(ang);
  const hit = (d, lo, hi, from) => d > 1e-4 ? (hi - from) / d : d < -1e-4 ? (lo - from) / d : 1e9;
  for (let i = 0; i < CLUB_DOTS; i++){
    const d = club.dirs[i], dx = d[0] * ca - d[2] * sa, dy = d[1], dz = d[0] * sa + d[2] * ca;
    let t = Math.min(hit(dx, ROOM.x0 + 0.06, ROOM.x1 - 0.06, c.x), hit(dy, 0.035, ROOM.h - 0.06, c.y), hit(dz, ROOM.z0 + 0.06, ROOM.z1 - 0.06, c.z));
    if (c.z + dz * t < A.cz){   // past the curve: where the ray meets the curved wall instead
      const ox = c.x - A.cx, oz = c.z - A.cz, a = dx * dx + dz * dz, b = ox * dx + oz * dz, q = ox * ox + oz * oz - (A.r - 0.06) ** 2;
      if (a > 1e-8){ const tc = (-b + Math.sqrt(Math.max(0, b * b - a * q))) / a; if (tc > 0 && tc < t) t = tc; }
    }
    pos[i * 3] = c.x + dx * t; pos[i * 3 + 1] = c.y + dy * t; pos[i * 3 + 2] = c.z + dz * t;
  }
  club.dotGeo.attributes.position.needsUpdate = true;
}

function clubBeams(t, bars){
  const spread = 0.42 + 0.42 * (0.5 + 0.5 * Math.sin(bars * Math.PI / 2));   // fans open and close over 4 bars
  const lit = CLUB.fx * (0.62 + 0.38 * CLUB.pulse) + 0.7 * CLUB.blast;
  const col = club.flareGeo.attributes.color.array, { c1, c2, PAL, WHITE, dir, q, up, p, m4, sc } = club;
  let i = 0;
  club.EM.forEach((e, n) => {
    const sweep = Math.sin(t * 0.85 + e.ph) * 0.4, tilt = Math.sin(t * 1.25 + e.ph * 1.7) * 0.13;
    c1.copy(PAL[(e.c + Math.floor(bars / 2)) % PAL.length]);
    c2.copy(c1).lerp(WHITE, 0.45).multiplyScalar(Math.min(1.4, lit * 1.1));
    col[n * 3] = c2.r; col[n * 3 + 1] = c2.g; col[n * 3 + 2] = c2.b;
    if (CLUB.blast > 0) c1.lerp(WHITE, 0.35 * CLUB.blast);
    c1.multiplyScalar(lit * e.dim);
    for (let j = 0; j < CLUB_FAN; j++){
      const yaw = e.yaw + sweep + (j / (CLUB_FAN - 1) - 0.5) * spread;
      const pitch = e.pitch + tilt + Math.sin(j * 1.9 + t * 1.6) * 0.03;
      dir.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
      q.setFromUnitVectors(up, dir); p.set(e.p[0], e.p[1], e.p[2]);
      m4.compose(p, q, sc.set(0.024, 60, 0.024)); club.core.setMatrixAt(i, m4);
      m4.compose(p, q, sc.set(0.11, 60, 0.11)); club.halo.setMatrixAt(i, m4);
      club.core.setColorAt(i, c1); club.halo.setColorAt(i, c1);
      i++;
    }
  });
  club.core.instanceMatrix.needsUpdate = club.halo.instanceMatrix.needsUpdate = true;
  club.core.instanceColor.needsUpdate = club.halo.instanceColor.needsUpdate = true;
  club.flareGeo.attributes.color.needsUpdate = true;
}

function clubFloor(t, bars){
  const { m4, p, q, sc, c1, PAL } = club;
  for (let i = 0; i < CLUB_SPOTS; i++){
    const x = G.RX + Math.sin(t * 0.33 * (1 + i * 0.12) + i * 1.9) * 13.5;
    const z = -1 + Math.sin(t * 0.27 * (1 + i * 0.1) + i * 2.7) * 10;
    const s = 5.0 + Math.sin(t * 0.9 + i) * 1.1;
    m4.compose(p.set(x, 0.03 + i * 0.002, z), q.identity(), sc.set(s, 1, s)); club.spots.setMatrixAt(i, m4);
    club.spots.setColorAt(i, c1.copy(PAL[(i + Math.floor(bars)) % PAL.length]).multiplyScalar(CLUB.fx * (0.75 + 0.55 * CLUB.pulse)));
  }
  club.spots.instanceMatrix.needsUpdate = true; club.spots.instanceColor.needsUpdate = true;
}

function clubReset(){
  const b = club.base, { scene, keyLight, boardLight } = G;
  club.hemi.intensity = b.hemi; club.hemi.color.copy(b.sky); club.hemi.groundColor.copy(b.ground);
  keyLight.intensity = b.key; keyLight.color.copy(b.keyCol); boardLight.intensity = b.board;
  scene.background.copy(b.bg); scene.fog.color.copy(b.bg); scene.fog.near = b.near; scene.fog.far = b.far;
  if (club.lamps) club.lamps.material.color.copy(b.lamp);
  for (const m of club.meshes) m.visible = false;
  CLUB.k = CLUB.fx = CLUB.dance = CLUB.pulse = CLUB.blast = 0; CLUB.beat = -1; CLUB.idle = true;
}

const ramp = (x, a, b) => Math.max(0, Math.min(1, (x - a) / (b - a)));

// every frame, after the camera. Driven by the club's own clock so every screen shows the same moment
function clubUpdate(){
  const now = performance.now();
  if (CLUB.at != null && now > CLUB.at + CLUB.dur + 700){ CLUB.at = null; clubStop(0.2); renderClubChip(); clubSleepSoon(); }
  if (CLUB.idle) return;
  if (CLUB.at == null){ clubReset(); return; }
  const { scene, keyLight, boardLight } = G, b = club.base, { c1, c2, PAL } = club;
  const tt = (now - CLUB.at) / 1000, tm = tt - CLUB.drop, end = CLUB.dur / 1000;
  let blast = 0;
  if (tt >= 0 && tm < 0.2) for (const [a, e] of CLUB_HORN) if (tt >= a && tt < e + 0.15)
    blast = Math.max(blast, (0.5 + 0.5 * Math.exp(-(tt - a) * 9)) * (tt < e ? 1 : 1 - (tt - e) / 0.15));
  CLUB.blast = blast;
  CLUB.k = tt < 0 ? 0 : (0.82 * ramp(tt, 0, 0.25) + 0.18 * ramp(tm, 0, 0.3)) * (1 - ramp(tt, end - 1.0, end + 0.6));
  CLUB.fx = ramp(tm, 0, 0.25) * (1 - ramp(tt, end - 1.0, end + 0.2));
  CLUB.dance = ramp(tm, 0, 0.6) * (1 - ramp(tt, end - 1.0, end - 0.2));
  const spb = 60 / CLUB.bpm, beat = tm >= 0 ? (tm - CLUB.beat0) / spb : -1;
  CLUB.beat = beat;
  CLUB.pulse = beat >= 0 ? Math.exp(-(beat - Math.floor(beat)) * 4.5) : 0;
  const bars = Math.max(0, beat) / 4, k = CLUB.k, rm = G.reduceMotion ? 0.3 : 1, ct = Math.max(0, Math.min(tt, end)) * rm;
  CLUB.hue = Math.floor(bars); CLUB.hueMix = Math.min(1, (bars - Math.floor(bars)) * 6);
  if (tm < 0) c1.copy(club.HORNCOL);
  else c1.copy(PAL[(CLUB.hue + 1) % PAL.length]).lerp(PAL[(CLUB.hue + 2) % PAL.length], CLUB.hueMix);
  club.hemi.intensity = b.hemi + (0.05 + 0.06 * CLUB.pulse * CLUB.fx + 0.12 * blast - b.hemi) * k;
  club.hemi.color.copy(b.sky).lerp(c1, k);
  club.hemi.groundColor.copy(b.ground).lerp(club.GROUND, k);
  boardLight.color.lerp(c1, k);
  boardLight.intensity = b.board * (1 - k) + k * (1.3 + 1.7 * CLUB.pulse * CLUB.fx + 1.4 * blast);
  keyLight.intensity = b.key * (1 - k) + k * (0.2 + 0.12 * CLUB.pulse * CLUB.fx);
  keyLight.color.copy(b.keyCol).lerp(c2.copy(PAL[(CLUB.hue + 3) % PAL.length]), k);
  if (club.lamps) club.lamps.material.color.copy(b.lamp).lerp(club.LAMP, k);
  scene.background.copy(b.bg).lerp(club.BG, k); scene.fog.color.copy(scene.background);
  scene.fog.near = b.near + (10 - b.near) * k; scene.fog.far = b.far + (40 - b.far) * k;
  const lasers = CLUB.fx > 0.003 || blast > 0;
  club.core.visible = club.halo.visible = club.flares.visible = lasers;
  if (lasers) clubBeams(ct, bars);
  club.spots.visible = CLUB.fx > 0.003;
  if (club.spots.visible) clubFloor(ct, bars);
  club.ball.visible = club.rod.visible = club.dots.visible = k > 0.05;
  if (club.ball.visible){
    club.ball.rotation.y = ct * 0.7;
    clubDotsAt(ct * 0.35);
    club.dots.material.opacity = Math.min(1, k) * (0.55 + 0.35 * CLUB.fx + 0.25 * CLUB.pulse);
  }
}

/* ---- club sound: synthesized once (air horn, then 15 s of a 128 BPM house loop), no audio file ---- */
const clubAudio = { ctx: null, buf: null, making: null, src: null, gain: null, pending: false, muted: false, off: null, starts: 0 };

function clubCtx(){
  if (!clubAudio.ctx){
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try { clubAudio.ctx = new AC(); } catch (e) { return null; }
  }
  return clubAudio.ctx;
}

function renderTrack(rate){
  const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  if (!OAC) return Promise.resolve(null);
  const len = 17, ctx = new OAC(2, Math.ceil(rate * len), rate);
  const out = ctx.createGain(); out.gain.value = 0.8;
  // master fade over the last second
  out.gain.setValueAtTime(0.8, len - 1.0); out.gain.linearRampToValueAtTime(0, len);
  // a short slap-back "room" for the horn
  const verb = ctx.createDelay(1); verb.delayTime.value = 0.11;
  const fb = ctx.createGain(); fb.gain.value = 0.38;
  const vlp = ctx.createBiquadFilter(); vlp.type = 'lowpass'; vlp.frequency.value = 2600;
  verb.connect(vlp); vlp.connect(fb); fb.connect(verb); vlp.connect(out);
  out.connect(ctx.destination);
  const noiseBuf = ctx.createBuffer(1, rate, rate), nd = noiseBuf.getChannelData(0);
  for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;

  // air horn: three detuned saws through a bright filter, a quick pitch scoop at each blast
  CLUB_HORN.forEach(([a, b]) => {
    const g = ctx.createGain(), f = ctx.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = 3200; f.Q.value = 2;
    g.gain.setValueAtTime(0, a); g.gain.linearRampToValueAtTime(0.22, a + 0.012); g.gain.setValueAtTime(0.22, b - 0.02); g.gain.linearRampToValueAtTime(0, b + 0.03);
    f.connect(g); g.connect(out); g.connect(verb);
    [370, 466, 554].forEach(hz => {
      const o = ctx.createOscillator(); o.type = 'sawtooth';
      o.frequency.setValueAtTime(hz * 0.86, a); o.frequency.exponentialRampToValueAtTime(hz, a + 0.05);
      o.connect(f); o.start(a); o.stop(b + 0.05);
    });
  });

  // the loop: kick on every beat, open hat off the beat, clap on 2 and 4, an off-beat bass and chord stabs
  const spb = 60 / CLUB.bpm, t0 = CLUB.drop + CLUB.beat0, end = len;
  const chords = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]];   // Am F C G (MIDI)
  const roots = [33, 29, 36, 31];
  const midi = n => 440 * Math.pow(2, (n - 69) / 12);
  const noise = (at, dur, type, hz, gain) => {
    const s = ctx.createBufferSource(); s.buffer = noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = hz;
    const g = ctx.createGain(); g.gain.setValueAtTime(gain, at); g.gain.exponentialRampToValueAtTime(0.001, at + dur);
    s.connect(f); f.connect(g); g.connect(out); s.start(at); s.stop(at + dur + 0.02);
  };
  for (let n = 0; t0 + n * spb < end; n++){
    const at = t0 + n * spb, bar = Math.floor(n / 4) % 4;
    // kick
    const ko = ctx.createOscillator(), kg = ctx.createGain();
    ko.frequency.setValueAtTime(150, at); ko.frequency.exponentialRampToValueAtTime(45, at + 0.12);
    kg.gain.setValueAtTime(0.95, at); kg.gain.exponentialRampToValueAtTime(0.001, at + 0.38);
    ko.connect(kg); kg.connect(out); ko.start(at); ko.stop(at + 0.4);
    // hats and claps
    noise(at + spb / 2, 0.07, 'highpass', 7500, 0.22);
    if (n % 4 === 1 || n % 4 === 3) noise(at, 0.16, 'bandpass', 1500, 0.35);
    // bass on the off-beat
    const bo = ctx.createOscillator(), bf = ctx.createBiquadFilter(), bg = ctx.createGain();
    bo.type = 'sawtooth'; bo.frequency.value = midi(roots[bar]) * 2;
    bf.type = 'lowpass'; bf.frequency.value = 420;
    const ba = at + spb / 2;
    bg.gain.setValueAtTime(0, ba); bg.gain.linearRampToValueAtTime(0.3, ba + 0.01); bg.gain.exponentialRampToValueAtTime(0.001, ba + spb * 0.45);
    bo.connect(bf); bf.connect(bg); bg.connect(out); bo.start(ba); bo.stop(ba + spb * 0.5);
    // chord stab on the "and" of 2 and 4
    if (n % 2 === 1){
      const sa = at + spb / 2, sg = ctx.createGain(), sf = ctx.createBiquadFilter();
      sf.type = 'lowpass'; sf.frequency.setValueAtTime(3800, sa); sf.frequency.exponentialRampToValueAtTime(900, sa + 0.22);
      sg.gain.setValueAtTime(0, sa); sg.gain.linearRampToValueAtTime(0.09, sa + 0.008); sg.gain.exponentialRampToValueAtTime(0.001, sa + 0.26);
      sf.connect(sg); sg.connect(out); sg.connect(verb);
      for (const note of chords[bar]) for (const det of [-7, 7]){
        const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = midi(note + 12); o.detune.value = det;
        o.connect(sf); o.start(sa); o.stop(sa + 0.3);
      }
    }
  }
  return ctx.startRendering().catch(() => null);
}

async function clubBuffer(){
  if (clubAudio.buf) return clubAudio.buf;
  const c = clubCtx();
  if (!c) return null;
  if (!clubAudio.making) clubAudio.making = renderTrack(c.sampleRate);
  clubAudio.buf = await clubAudio.making;
  if (!clubAudio.buf) clubAudio.making = null;
  return clubAudio.buf;
}

function clubPlay(){
  const A = clubAudio, c = A.ctx;
  if (A.pending || A.src || A.muted || !clubOn() || !c || c.state !== 'running'){ renderClubChip(); return; }
  A.pending = true;
  clubBuffer().then(buf => {
    A.pending = false;
    if (!buf || A.src || A.muted || !clubOn() || c.state !== 'running'){ renderClubChip(); return; }
    const p = (performance.now() - CLUB.at) / 1000;
    if (p >= buf.duration - 0.1){ renderClubChip(); return; }
    const g = c.createGain(), s = c.createBufferSource();
    s.buffer = buf; s.connect(g); g.connect(c.destination);
    if (p < 0){ g.gain.value = 0.9; s.start(c.currentTime - p); }
    else { g.gain.setValueAtTime(0, c.currentTime); g.gain.linearRampToValueAtTime(0.9, c.currentTime + 0.08); s.start(c.currentTime, p); }
    s.onended = () => { if (A.src === s){ A.src = null; A.gain = null; renderClubChip(); } };
    A.src = s; A.gain = g; A.off = p; A.starts++;
    renderClubChip();
  });
}

function clubStop(fade){
  const A = clubAudio, s = A.src, g = A.gain, c = A.ctx;
  A.src = null; A.gain = null;
  if (!s || !c) return;
  try {
    g.gain.cancelScheduledValues(c.currentTime); g.gain.setValueAtTime(g.gain.value, c.currentTime);
    g.gain.linearRampToValueAtTime(0, c.currentTime + fade); s.stop(c.currentTime + fade + 0.02);
  } catch (e) {}
}
function clubWake(){
  const c = clubCtx();
  if (c && c.state !== 'running') c.resume().then(() => { if (clubOn()) clubPlay(); else clubSleepSoon(); renderClubChip(); }).catch(() => {});
}
function clubSleepSoon(){
  setTimeout(() => {
    const c = clubAudio.ctx;
    if (c && !clubOn() && !clubAudio.src && c.state === 'running') c.suspend().catch(() => {});
  }, 2500);
}

let clubSnd, clubSndText;
// the sound chip (only during a club): 소리 켬 · 소리 끔 (remembered) · 소리 켜기 (browser still waiting for a tap)
function renderClubChip(){
  if (!clubSnd) return;
  const show = CLUB.at != null && performance.now() < CLUB.at + CLUB.dur + 400;
  clubSnd.hidden = !show;
  if (!show) return;
  const A = clubAudio, playing = !A.muted && (!!A.src || A.pending);
  const label = A.muted ? '소리 끔' : playing ? '소리 켬' : '소리 켜기', tip = playing ? '클럽 소리 끄기' : '클럽 소리 켜기';
  clubSnd.classList.toggle('off', !playing);
  clubSndText.textContent = label;
  clubSnd.setAttribute('aria-pressed', String(playing));
  clubSnd.setAttribute('aria-label', tip); clubSnd.title = tip;
}

// {t:'club', at (server ms), in (ms from send to start), dur, why?}
function onClub(m, fromHello){
  if (!m || !Number.isFinite(m.at)) return;
  const dur = Number.isFinite(m.dur) && m.dur >= 2000 && m.dur <= 120000 ? m.dur : 17000;
  const at = Number.isFinite(m.in) && Math.abs(m.in) <= dur + 5000
    ? (G.msgAt || performance.now()) + m.in
    : performance.now() + (m.at + (G.srvSkew || 0) - Date.now());
  if (at + dur <= performance.now()) return;
  if (CLUB.at != null && Math.abs(CLUB.at - at) < 400) return;   // the same club again (hello after a reconnect)
  clubStop(0.05);
  CLUB.at = at; CLUB.dur = dur; CLUB.idle = false;
  const c = clubCtx();
  if (c && c.state !== 'running') c.resume().then(clubPlay, () => renderClubChip()); else clubPlay();
  renderClubChip();
  if (m.why && typeof m.why.label === 'string' && m.why.label) G.toast(m.why.label.replace(/\s+/g, ' ').trim().slice(0, 8) + ' 가즈아아아아아아악');
  else if (G.hostName && !fromHello) G.opNote('클럽 시작! ' + Math.round(dur / 1000) + '초 뒤에 저절로 끝나요');
}
function onClubRefused(m){
  const left = Number.isInteger(m.left) && m.left > 0 ? m.left : 0;
  G.opNote('지금 클럽 중이에요' + (left ? ' · ' + left + '초 뒤에 끝나요' : ''));
}

/* ---------------- the loop ---------------- */
function frame(now){
  if (G.blocked){ lastT = now; requestAnimationFrame(frame); return; }   // the gate covers the room
  const raw = Math.max(0, (now - lastT) / 1000), dt = Math.min(0.05, raw); lastT = now;
  const t = now / 1000, sec = Math.floor(Date.now() / 1000);
  const { M, SOXL } = G;
  if ((M.dirty && now - lastBoard > 120) || sec !== lastSec){
    M.dirty = false; lastBoard = now;
    G.drawBoard(); G.boardTex.needsUpdate = true;
    refreshHud();
  }
  if (sec !== lastSec){
    lastSec = sec;
    G.drawTicker(); G.tickerTex.needsUpdate = true;
    G.tickerTex.repeat.x = (G.TICKER.w / G.TICKER.h) / (G.tc.width / G.tc.height);
    const sst = G.soxlStatus();
    if (SOXL.dirty || sst !== soxlSt){ SOXL.dirty = false; soxlSt = sst; G.drawSoxl(); G.soxlTex.needsUpdate = true; }
    const cst = G.coinStatus();
    if (G.KC.dirty || cst !== coinSt){
      G.KC.dirty = false; coinSt = cst; G.drawCoins(); G.coinTex.needsUpdate = true; G.coin3Tex.needsUpdate = true;
      const d = G.usView(G.KC.list[0]).dir;
      coinGlowTarget.set(d === 'up' ? '#ff4d57' : d === 'down' ? '#3f8cff' : '#ffb547');
    }
  }
  G.tickerTex.offset.x = (G.tickerTex.offset.x + dt * (G.reduceMotion ? 0.012 : 0.04)) % 1;
  G.glowMat.color.lerp(glowTarget, 1 - Math.exp(-dt * 2));
  G.soxlGlowMat.color.lerp(soxlGlowTarget, 1 - Math.exp(-dt * 2));
  G.coinGlowMat.color.lerp(coinGlowTarget, 1 - Math.exp(-dt * 2));
  G.boardLight.color.copy(lightBase).lerp(glowTarget, 0.35);

  G.updatePlayer(dt);
  G.player.update(dt, t);
  G.updateOthers(dt, t, Math.min(0.25, raw));
  G.shopKeeper.update(dt, t); G.agent.update(dt, t);
  const near = G.inShop(G.player.x, G.player.z);
  if (near !== G.atShop){ G.atShop = near; G.renderKoru(); }
  G.updateCamera(dt);
  clubUpdate(dt);
  if (G.krxUpdate) G.krxUpdate(dt, now);
  if (G.studioUpdate) G.studioUpdate(dt, now);
  if (G.wallUpdate) G.wallUpdate(dt, now);
  G.placeLotMe();
  if (G.markerT > 0){
    G.markerT = Math.max(0, G.markerT - dt * 1.4);
    G.marker.material.opacity = G.markerT * 0.9; G.marker.scale.setScalar(1 + (1 - G.markerT) * 0.4);
  }
  G.sendState(false);
  if (G.castUpdate) G.castUpdate(dt, now);
  G.renderer.render(G.scene, G.camera);
  requestAnimationFrame(frame);
}

function redrawWithFonts(){
  if (!(document.fonts && document.fonts.load)) return;
  const B = G.BRAND, C = G.COIN;
  const loads = [
    ['44px "DotGothic16"'],
    ['600 42px "IBM Plex Sans KR"', '개미'],
    ['700 54px "IBM Plex Sans KR"', '삼성전자 SK하이닉스 ' + G.SOXL.name],
    ['700 54px "IBM Plex Sans KR"', '가즈아! 어깨 걸어!'],
    ['700 100px "IBM Plex Sans KR"', '+0123456789꽝'],
    ['700 132px "IBM Plex Sans KR"', (G.HAT && G.HAT.text) || '후원'],
    ['700 116px "IBM Plex Sans KR"', `${B} 객장 투자의 책임은 투자자 본인에게 있어요 이 곳이 현실이고 밖이 온라인이에요 모든 정보는 참고용이며 투자자문·매매 권유가 아니에요 투자 판단 투자 결정과 그 결과는 본인의 몫이에요 참고용 정보 투자 자문이나 매수·매도 권유가 아니에요 시세 출처 국장·미장은 해외 추종 상품 원화 환산가, 코인은 원화 시세 심지어 운영자는 물려있어요 실제 주식이 아닌 해외 코인 거래소의 추종 상품 가격이에요 ${C}`],
    ['600 36px "IBM Plex Sans KR"', G.SOXL.about + ' ' + Object.values(G.STATUS_TEXT || {}).join(' ')],
    ['500 30px "IBM Plex Sans KR"', '24시간 대비 정규장 마감 대비 최근 1시간 · 달러 원'],
    ['700 84px "IBM Plex Sans KR"', '단돈 1만원에 광고하세요'],
    ['700 120px "IBM Plex Sans KR"', '1만원'],
    ['500 56px "IBM Plex Sans KR"', '광고 자리 비어 있음 먼저 신청하고 좋은 자리를 선점하세요 0123456789'],
    ['600 40px "IBM Plex Sans KR"', '광고 모집 · 선착순 광고 문의 · 인스타그램 DM 눌러서 문의하기 →'],
    ['600 60px "IBM Plex Sans KR"', '먼저 신청하고 좋은 자리를 선점하세요 문의 인스타그램 ' + (G.IG_HANDLE || '') + ' 0123456789'],
    ['700 120px "IBM Plex Sans KR"', '24시 편의점 알바생 후원 전용 창구 상담사'],
    ['700 190px "IBM Plex Sans KR"', '존버'],
    ['300 118px "IBM Plex Sans KR"', '0123456789,.KRW 고가 저가 거래대금 거래량 원화 마켓 24시간'],
    ['500 46px "IBM Plex Sans KR"', '비트코인 이더리움 엑스알피 솔라나 도지코인 에이다 수이 트론 체인링크 STOCH'],
  ];
  Promise.all(loads.map(([f, s]) => document.fonts.load(f, s))).then(() => {
    G.markDirty(); lastSec = -1; G.SOXL.dirty = true; G.KC.dirty = true;
    G.buildSigns(); G.drawAd(); G.drawShopText(); G.drawDeskText();
    G.shopKeeper.setName(G.shopKeeper.name, true); G.agent.setName(G.agent.name, true);
    G.buildBubbles(); G.buildLot();
    if (G.picketTex0){ G.drawPicket(G.picketTex0.image); G.picketTex0.needsUpdate = true; }
    G.drawHat();
    G.player.setName(G.player.name, true); G.player.setAvg(G.player.avg, true);
    G.others.forEach(av => { av.setName(av.name, true); av.setAvg(av.avg, true); });
  }).catch(() => {});
}

Object.assign(G, { resize, CLUB, onClub, onClubRefused, refreshHud, clubOn });
G.msgAt = 0;

export function init(){
  sr = $('#sr');
  glowTarget = new T.Color('#ffb547'); soxlGlowTarget = new T.Color('#ffb547'); coinGlowTarget = new T.Color('#ffb547');
  lightBase = new T.Color('#ffd9a0');
  // a font slice landing after SOXL's screen was drawn (it isn't redrawn every second)
  if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', () => { G.SOXL.dirty = true; });
  window.addEventListener('resize', resize);
  resize();
  lastT = performance.now();

  buildClub();
  try { clubAudio.muted = localStorage.getItem('gk_club_mute') === '1'; } catch (e) {}
  ['pointerdown', 'keydown', 'touchend'].forEach(ev => window.addEventListener(ev, clubWake, { passive: true }));
  clubSnd = $('#clubSnd'); clubSndText = $('#clubSndText');
  clubSnd.addEventListener('click', () => {
    const A = clubAudio;
    if (A.src || A.pending){ A.muted = true; clubStop(0.12); }
    else {
      A.muted = false;
      const c = clubCtx();
      if (c && c.state !== 'running') c.resume().then(clubPlay).catch(() => renderClubChip()); else clubPlay();
    }
    try { localStorage.setItem('gk_club_mute', A.muted ? '1' : '0'); } catch (e) {}
    renderClubChip();
  });
  // pre-render the club track a little after load so the first blast isn't late
  setTimeout(() => { if (clubCtx()) clubBuffer(); }, 8000);

  requestAnimationFrame(frame);

  // ads on the back wall: now, every few minutes, when the tab comes back, and each minute for expiries
  G.loadAds();
  setInterval(G.loadAds, G.ADS.every);
  setInterval(() => G.applyAds(false), 60 * 1000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) G.loadAds(); });

  redrawWithFonts();
}
