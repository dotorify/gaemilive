import { ASSETS } from './assets.js';
// ============================================================ audio engine (all synthesized, original)
export function createAudio(S) {
  let ctx = null, comp, master, musicG, sfxG, ambG, noiseBuf;
  const L = { x: 0, z: 0, rx: 1, rz: 0 }; // listener pos + right vector
  function init() {
    if (ctx) return ctx;
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; }
    comp = ctx.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.2;
    master = ctx.createGain(); master.gain.value = 0.9; comp.connect(master).connect(ctx.destination);
    musicG = bus(0.42); sfxG = bus(0.9); ambG = bus(0.32);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 1.5, ctx.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    applyToggles(); return ctx;
  }
  function bus(v) { const g = ctx.createGain(); g.gain.value = v; g.connect(comp); return g; }
  function applyToggles() { if (!ctx) return; musicG.gain.value = S.sound && S.music ? 0.42 : 0; sfxG.gain.value = S.sound ? 0.9 : 0; ambG.gain.value = S.sound ? 0.32 : 0; }
  // ---------- primitives
  function out(dest, vol, pan) { const g = ctx.createGain(); g.gain.value = vol; if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(p).connect(dest); } else g.connect(dest); return g; }
  function osc(dest, type, f, t, d, v, o = {}) {
    const n = ctx.createOscillator(), g = ctx.createGain(); n.type = type; n.frequency.setValueAtTime(f, t);
    if (o.to) n.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), t + (o.slideT || d));
    if (o.vib) { const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = o.vib; lg.gain.value = o.vibAmt || 6; lfo.connect(lg).connect(n.frequency); lfo.start(t); lfo.stop(t + d + 0.05); }
    const a = o.a ?? 0.005; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    let node = n; if (o.lp) { const f2 = ctx.createBiquadFilter(); f2.type = 'lowpass'; f2.frequency.value = o.lp; n.connect(f2); node = f2; }
    node.connect(g).connect(dest); n.start(t); n.stop(t + d + 0.05);
  }
  function noise(dest, t, d, v, o = {}) {
    const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = d > 1.4; const f = ctx.createBiquadFilter(); f.type = o.type || 'lowpass'; f.frequency.setValueAtTime(o.f || 1200, t); if (o.fTo) f.frequency.exponentialRampToValueAtTime(o.fTo, t + d); f.Q.value = o.q || 0.7;
    const g = ctx.createGain(); const a = o.a ?? 0.003; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    s.connect(f).connect(g).connect(dest); s.start(t, Math.random() * 0.4); s.stop(t + d + 0.05);
  }
  // ---------- sfx library
  const LIB = {
    click: (D, t) => { osc(D, 'triangle', 900, t, 0.06, 0.25, { to: 1400 }); },
    grab: (D, t) => { osc(D, 'square', 520, t, 0.08, 0.16, { lp: 3000 }); osc(D, 'square', 780, t + 0.07, 0.12, 0.16, { lp: 3000 }); noise(D, t, 0.12, 0.12, { type: 'highpass', f: 3000 }); },
    roar: (D, t) => { osc(D, 'sawtooth', 120, t, 0.9, 0.35, { to: 60, vib: 18, vibAmt: 14, lp: 700, a: 0.05 }); osc(D, 'square', 85, t, 0.8, 0.2, { to: 45, vib: 11, lp: 400, a: 0.05 }); noise(D, t, 0.9, 0.35, { f: 600, fTo: 200, a: 0.05 }); },
    alert: (D, t) => { osc(D, 'square', 880, t, 0.1, 0.18, { lp: 2500 }); osc(D, 'square', 1320, t + 0.1, 0.16, 0.18, { lp: 2500 }); },
    hit: (D, t) => { noise(D, t, 0.25, 0.7, { f: 1800, fTo: 200 }); osc(D, 'sine', 160, t, 0.3, 0.6, { to: 50 }); },
    stomp: (D, t) => { osc(D, 'sine', 90, t, 0.35, 0.7, { to: 35 }); noise(D, t, 0.3, 0.35, { f: 300, fTo: 80 }); },
    step: (D, t) => { noise(D, t, 0.06, 0.6, { type: 'bandpass', f: 900 + Math.random() * 500, q: 1.5 }); },
    land: (D, t) => { noise(D, t, 0.14, 0.55, { f: 700, fTo: 150 }); osc(D, 'sine', 120, t, 0.12, 0.3, { to: 60 }); },
    jump: (D, t) => { osc(D, 'square', 260, t, 0.16, 0.26, { to: 620, lp: 2000 }); noise(D, t, 0.1, 0.08, { type: 'highpass', f: 2500 }); },
    place: (D, t) => { osc(D, 'triangle', 660, t, 0.1, 0.3); osc(D, 'triangle', 990, t + 0.08, 0.16, 0.3); },
    crack: (D, t) => { for (let i = 0; i < 4; i++) noise(D, t + i * 0.05, 0.07, 0.5, { type: 'bandpass', f: 2500 + i * 600, q: 3 }); osc(D, 'triangle', 300, t, 0.15, 0.3, { to: 120 }); },
    hatch: (D, t) => { [523, 659, 784, 1046, 1318].forEach((f, i) => { osc(D, 'triangle', f, t + i * 0.07, 0.22, 0.25); osc(D, 'square', f * 2, t + i * 0.07, 0.08, 0.05, { lp: 4000 }); }); noise(D, t + 0.3, 0.6, 0.12, { type: 'highpass', f: 5000, fTo: 9000 }); },
    coin: (D, t) => { osc(D, 'square', 1320, t, 0.05, 0.1, { lp: 5000 }); osc(D, 'square', 1760, t + 0.05, 0.12, 0.1, { lp: 5000 }); },
    cash: (D, t) => { noise(D, t, 0.12, 0.25, { type: 'bandpass', f: 4000, q: 2 }); osc(D, 'triangle', 1568, t + 0.05, 0.3, 0.25); osc(D, 'triangle', 2093, t + 0.12, 0.35, 0.2); },
    buy: (D, t) => { LIB.cash(D, t); },
    levelup: (D, t) => { [392, 523, 659, 784, 1046].forEach((f, i) => osc(D, 'square', f, t + i * 0.09, 0.25, 0.12, { lp: 3500 })); osc(D, 'triangle', 1046, t + 0.45, 0.6, 0.25, { vib: 6 }); },
    slap: (D, t) => { noise(D, t, 0.09, 0.8, { type: 'highpass', f: 1500, a: 0.001 }); osc(D, 'triangle', 220, t, 0.08, 0.3, { to: 120 }); },
    boom: (D, t) => { noise(D, t, 1.0, 0.9, { f: 1200, fTo: 60, a: 0.002 }); osc(D, 'sine', 70, t, 0.9, 0.8, { to: 30 }); },
    tick: (D, t) => { osc(D, 'square', 1000, t, 0.05, 0.26, { lp: 3000 }); },
    no: (D, t) => { osc(D, 'square', 180, t, 0.12, 0.15, { lp: 1200 }); osc(D, 'square', 140, t + 0.1, 0.16, 0.15, { lp: 1200 }); },
    whoosh: (D, t) => { noise(D, t, 0.35, 0.75, { type: 'bandpass', f: 400, fTo: 2500, q: 1.2, a: 0.05 }); },
    lock: (D, t) => { osc(D, 'square', 400, t, 0.06, 0.2, { lp: 2000 }); noise(D, t + 0.05, 0.08, 0.3, { type: 'bandpass', f: 2000, q: 4 }); },
    train: (D, t) => { osc(D, 'sine', 180, t, 0.1, 0.32, { to: 90 }); noise(D, t, 0.05, 0.1, { type: 'bandpass', f: 1200 }); },
    caught: (D, t) => { osc(D, 'sawtooth', 400, t, 0.5, 0.2, { to: 90, lp: 1500 }); noise(D, t, 0.3, 0.4, { f: 1500, fTo: 200 }); },
    reveal: (D, t) => { noise(D, t, 1.2, 0.4, { type: 'bandpass', f: 300, fTo: 3000, q: 2, a: 0.6 }); },
  };
  // ---------- samples (Kenney CC0)
  const pickS = (...ids) => { const l = ids.map((i) => ASSETS.sfx[i]).filter(Boolean); return l.length ? l[Math.floor(Math.random() * l.length)] : null; };
  function smp(D, buf, t, vol = 1, rate = 1) { if (!buf) return false; const s = ctx.createBufferSource(); s.buffer = buf; s.playbackRate.value = rate; const g = ctx.createGain(); g.gain.value = vol; s.connect(g).connect(D); s.start(t); return true; }
  const jg = (id) => ASSETS.jingles[id];
  const SAMPLED = {
    click: (D, t) => smp(D, pickS('click_001', 'click_003'), t, 0.7),
    step: (D, t, o) => smp(D, o.surface === 'hard' ? pickS('footstep_concrete_000', 'footstep_concrete_001', 'footstep_concrete_002') : pickS('footstep_grass_000', 'footstep_grass_001', 'footstep_grass_002', 'footstep_grass_003'), t, 0.55, 0.9 + Math.random() * 0.25),
    land: (D, t) => smp(D, pickS('impactSoft_heavy_000', 'impactSoft_heavy_001'), t, 0.9),
    slap: (D, t) => { smp(D, pickS('impactPunch_medium_000', 'impactPunch_medium_001'), t, 1); noise(D, t, 0.06, 0.3, { type: 'highpass', f: 3000 }); return true; },
    hit: (D, t) => { smp(D, pickS('impactPunch_heavy_000', 'impactPunch_heavy_001'), t, 1); osc(D, 'sine', 140, t, 0.3, 0.5, { to: 45 }); return true; },
    stomp: (D, t) => { smp(D, pickS('impactWood_heavy_000', 'impactWood_heavy_001'), t, 1, 0.45); smp(D, pickS('impactSoft_heavy_000'), t, 0.8, 0.5); osc(D, 'sine', 70, t, 0.35, 0.5, { to: 30 }); return true; },
    grab: (D, t) => { smp(D, pickS('pluck_001', 'pluck_002'), t, 0.8); smp(D, pickS('cloth1'), t + 0.02, 0.6); return true; },
    place: (D, t) => { smp(D, pickS('drop_002', 'drop_003'), t, 0.8); smp(D, pickS('impactGeneric_light_000', 'impactGeneric_light_001'), t, 0.6); return true; },
    crack: (D, t) => { smp(D, pickS('impactGlass_light_000', 'impactGlass_light_001'), t, 0.9, 1.2); smp(D, pickS('impactMining_000'), t + 0.03, 0.6, 1.4); return true; },
    mine: (D, t) => smp(D, pickS('impactMining_000', 'impactMining_001', 'impactMining_002'), t, 0.9, 0.95 + Math.random() * 0.15),
    coin: (D, t) => smp(D, pickS('chips-collide-1', 'chips-collide-3', 'chips-stack-2'), t, 0.45, 1.15),
    cash: (D, t) => { smp(D, pickS('handleCoins', 'handleCoins2'), t, 0.9); smp(D, pickS('confirmation_001'), t + 0.05, 0.6); return true; },
    buy: (D, t) => { smp(D, pickS('handleCoins', 'handleCoins2'), t, 0.6); smp(D, pickS('confirmation_002'), t + 0.05, 0.6); return true; },
    no: (D, t) => smp(D, pickS('error_004'), t, 0.8),
    tick: (D, t) => smp(D, pickS('tick_002'), t, 0.9),
    lock: (D, t) => smp(D, pickS('metalLatch', 'doorClose_1'), t, 0.55),
    train: (D, t) => { smp(D, pickS('impactGeneric_light_000', 'impactGeneric_light_001'), t, 0.45, 0.8); return true; },
    boom: (D, t) => { smp(D, pickS('impactMetal_heavy_000'), t, 1, 0.5); noise(D, t, 0.9, 0.7, { f: 1200, fTo: 60 }); osc(D, 'sine', 70, t, 0.8, 0.6, { to: 30 }); return true; },
    hatch: (D, t) => { smp(D, jg('NES12'), t, 0.8); smp(D, pickS('confirmation_002'), t, 0.4); return !!jg('NES12'); },
    levelup: (D, t) => smp(D, jg('NES13'), t, 0.8),
    caught: (D, t) => { smp(D, jg('NES04'), t, 0.7); return !!jg('NES04'); },
    roar: (D, t) => { smp(D, pickS('impactPlate_heavy_000'), t, 0.7, 0.35); return false; },
    alert: (D, t) => smp(D, pickS('bong_001'), t, 0.8, 1.1),
    whoosh: (D, t) => { smp(D, pickS('cloth3'), t, 0.8, 0.6); return false; },
    jump: (D, t) => { smp(D, pickS('cloth1'), t, 0.4, 1.4); return false; },
    reveal: (D, t) => { smp(D, pickS('maximize_006'), t, 0.6); return false; },
  };
  function play(name, o = {}) {
    if (!S.sound || !init() || (!LIB[name] && !SAMPLED[name])) return; if (!LIB[name]) LIB[name] = () => {};
    let vol = o.vol ?? 1, pan = 0;
    if (o.pos) { const dx = o.pos.x - L.x, dz = o.pos.z - L.z, d = Math.hypot(dx, dz); vol *= Math.max(0, 1 - d / (o.range || 70)) ** 1.6; if (vol < 0.02) return; pan = ((dx * L.rx + dz * L.rz) / (d || 1)) * 0.7; }
    const D = out(sfxG, vol, pan), t = ctx.currentTime + 0.005; const sp = SAMPLED[name]; let done = false; const ob = ASSETS.orig && ASSETS.orig.sfx[name]; if (ob && ob.length) { smp(D, ob[Math.floor(Math.random() * ob.length)], t, 0.9); done = true; } else if (sp && ASSETS.ready) done = sp(D, t, o) === true; if (!done) LIB[name](D, t);
  }
  // ---------- ambience
  let ambKey = null, ambNext = 0, ambBed = null;
  function startBed(key) {
    if (ambBed) { const b = ambBed; b.g.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.6); setTimeout(() => { try { b.src.stop(); } catch (e) {} }, 3000); ambBed = null; }
    const cfg = { forest: [700, 0.12, 'lowpass'], base: [700, 0.08, 'lowpass'], lake: [500, 0.22, 'lowpass'], desert: [900, 0.25, 'bandpass'], volcano: [120, 0.5, 'lowpass'], space: [300, 0.06, 'lowpass'], jungle: [800, 0.14, 'lowpass'], snow: [1400, 0.2, 'highpass'], ocean: [420, 0.32, 'lowpass'], prehistoric: [650, 0.14, 'lowpass'], cherry: [900, 0.08, 'lowpass'], titan: [240, 0.14, 'lowpass'], angel: [1600, 0.05, 'bandpass'] }[key]; if (!cfg) return;
    const src = ctx.createBufferSource(); src.buffer = noiseBuf; src.loop = true; const f = ctx.createBiquadFilter(); f.type = cfg[2]; f.frequency.value = cfg[0]; f.Q.value = 0.8; const g = ctx.createGain(); g.gain.value = 0.0001; g.gain.setTargetAtTime(cfg[1], ctx.currentTime, 0.8);
    const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = key === 'desert' ? 0.12 : 0.07; lg.gain.value = cfg[0] * 0.4; lfo.connect(lg).connect(f.frequency); lfo.start();
    src.connect(f).connect(g).connect(ambG); src.start(); ambBed = { src, g };
  }
  function ambTick(key, night) {
    const t = ctx.currentTime; if (t < ambNext) return; const D = out(ambG, 1, (Math.random() - 0.5) * 1.4);
    if ((key === 'forest' || key === 'base' || key === 'jungle' || key === 'cherry' || key === 'prehistoric' || key === 'angel') && !night) { const f = 2200 + Math.random() * 1600; for (let i = 0; i < 2 + Math.floor(Math.random() * 3); i++) osc(D, 'sine', f, t + i * 0.09, 0.07, 0.12, { to: f * 1.35 }); ambNext = t + 1.2 + Math.random() * 2.5; }
    else if ((key === 'forest' || key === 'base') && night) { for (let i = 0; i < 3; i++) osc(D, 'square', 4200, t + i * 0.05, 0.03, 0.03, { lp: 6000 }); ambNext = t + 0.8 + Math.random(); }
    else if (key === 'lake' || key === 'ocean') { osc(D, 'sine', 500 + Math.random() * 400, t, 0.12, 0.15, { to: 1400 }); ambNext = t + 0.8 + Math.random() * 2; }
    else if (key === 'volcano') { osc(D, 'sine', 70 + Math.random() * 60, t, 0.25, 0.3, { to: 140 }); noise(D, t, 0.2, 0.12, { f: 400 }); ambNext = t + 0.5 + Math.random() * 1.5; }
    else if (key === 'space' || key === 'angel') { const f = [523, 659, 784, 988, 1175][Math.floor(Math.random() * 5)]; osc(D, 'sine', f * 2, t, 1.5, 0.06, { a: 0.3, vib: 5, vibAmt: 3 }); ambNext = t + 1 + Math.random() * 2; }
    else ambNext = t + 2;
  }
  // ---------- music sequencer
  const N = (m) => 261.63 * Math.pow(2, m / 12);
  const PROG = { day: [[0, 4, 7], [7, 11, 14], [9, 12, 16], [5, 9, 12]], night: [[9, 12, 16], [5, 9, 12], [0, 4, 7], [7, 11, 14]], chase: [[9, 12, 16], [9, 12, 16], [5, 9, 12], [7, 11, 14]], pet: [[0, 4, 7], [5, 9, 12], [7, 11, 14], [5, 9, 12]] };
  const BPM = { day: 118, night: 84, chase: 158, pet: 128 };
  const MEL = [0, 2, 1, 2, 0, -1, 2, 1, 0, 2, 1, 1, 2, -1, 0, -1]; // indexes into chord tones (-1 = rest)
  let mNext = 0, mStep = 0, mState = 'day';
  function kick(D, t) { osc(D, 'sine', 150, t, 0.25, 0.9, { to: 42, slideT: 0.12 }); }
  function snare(D, t) { noise(D, t, 0.16, 0.5, { type: 'bandpass', f: 1800, q: 0.8 }); osc(D, 'triangle', 190, t, 0.1, 0.3, { to: 140 }); }
  function hat(D, t, v = 0.12) { noise(D, t, 0.04, v, { type: 'highpass', f: 7500 }); }
  function musicTick(state) {
    const t0 = ctx.currentTime; if (state !== mState) { mState = state; mNext = Math.max(mNext, t0 + 0.05); }
    const spb = 60 / BPM[mState] / 4; const D = musicG;
    while (mNext < t0 + 0.2) {
      const t = Math.max(mNext, t0); const i = mStep % 16, bar = Math.floor(mStep / 16) % 4, ch = PROG[mState][bar]; const root = ch[0] - 12;
      if (mState === 'night') {
        if (i % 8 === 0) ch.forEach((n) => osc(D, 'sine', N(n), t, spb * 14, 0.05, { a: 0.4 }));
        if (i % 4 === 0) osc(D, 'triangle', N(ch[(i / 4) % 3] + 12), t, spb * 6, 0.06, { a: 0.02, vib: 4 });
        if (i === 0) osc(D, 'sine', N(root - 12), t, spb * 16, 0.12, { a: 0.3 });
      } else {
        const chase = mState === 'chase';
        if (i % 4 === 0 || (chase && i % 4 === 2 && i % 8 === 6)) kick(D, t);
        if (i % 8 === 4) snare(D, t);
        if (i % 2 === 0 || chase) hat(D, t, i % 4 === 2 ? 0.1 : 0.06);
        if (i % 2 === 0) osc(D, chase ? 'sawtooth' : 'triangle', N(root - 12 + (i % 8 === 6 ? 7 : 0)), t, spb * 1.8, chase ? 0.1 : 0.16, { lp: chase ? 900 : 1200 });
        if (i % 4 === 0) ch.forEach((n) => osc(D, 'square', N(n), t, spb * 3, 0.018, { lp: 2200 }));
        const m = MEL[(i + bar * 3) % 16]; if (m >= 0 && (chase || i % 2 === 0 || bar % 2)) osc(D, 'square', N(ch[m] + 12), t, spb * (chase ? 0.9 : 1.6), chase ? 0.04 : 0.05, { lp: 3800, vib: chase ? 0 : 5, vibAmt: 2 });
      }
      mNext = t + spb; mStep++;
    }
  }
  // ---------- music loops (SubspaceAudio CC0)
  const MUS = {}; let musWant = null;
  function musicEl(id) { if (!ASSETS.music || !ASSETS.music[id]) return null; if (!MUS[id]) { const a = new Audio(ASSETS.music[id]); a.loop = true; a.volume = 0; a.preload = 'auto'; MUS[id] = a; } return MUS[id]; }
  function musicLoops(want, on) {
    musWant = on ? want : null; let ok = false;
    for (const id of Object.keys(ASSETS.music || {})) { const a = id === musWant ? musicEl(id) : MUS[id]; if (!a) continue; const target = id === musWant ? (id === 'chase' ? 0.5 : 0.42) : 0;
      if (target > 0 && a.paused) { a.play().catch(() => {}); } a.volume = Math.max(0, Math.min(1, a.volume + (target - a.volume) * (target > a.volume ? 0.04 : 0.08))); if (target === 0 && a.volume < 0.01 && !a.paused) a.pause(); if (id === musWant && !a.paused) ok = true; }
    return ok;
  }
  return {
    init, play, applyToggles,
    listener(x, z, rx, rz) { L.x = x; L.z = z; L.rx = rx; L.rz = rz; },
    update({ zone, night, chased, paused, mode }) {
      if (!ctx || ctx.state !== 'running') return; applyToggles();
      if (!S.sound) { if (ASSETS.ready) musicLoops(null, false); return; }
      const key = mode === 'pet' ? 'base' : zone;
      if (key !== ambKey) { ambKey = key; startBed(key); }
      ambTick(key, night);
      const want = chased ? 'chase' : mode === 'pet' ? 'pet' : zone === 'space' ? 'space' : night ? 'night' : 'day';
      const loopsOk = ASSETS.ready && musicLoops(want, !paused && S.music && S.sound);
      if (!loopsOk && !paused && S.music && !(ASSETS.ready && MUS[want])) musicTick(chased ? 'chase' : mode === 'pet' ? 'pet' : night ? 'night' : 'day');
    },
  };
}
