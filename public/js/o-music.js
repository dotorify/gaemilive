// o-music: the lounge's background music. Four original tracks, synthesized in the browser (WebAudio, no audio files):
// each is rendered once, offline, into a seamless loop and played quietly. It plays while the news voice is off and
// stops for the anchors (the 듣기 button) and for a club. Browsers only allow sound after a tap: the first tap or key
// anywhere starts it. The ♪ button picks a track or turns it off (remembered on this device).
import { G } from './g.js';

export const TRACKS = [
  { id: 'lofi', name: '여의도 야경', tag: '로파이 재즈' },
  { id: 'bossa', name: '보사 라운지', tag: '보사노바' },
  { id: 'house', name: '선셋 딥하우스', tag: '딥하우스' },
  { id: 'ambient', name: '새벽 앰비언트', tag: '앰비언트' },
];
const VOL = 0.32, FADE = 1.6, KEY = 'gaemi.music';

/* ================================================================================================================
   synthesis: a small toolkit on an OfflineAudioContext, then one function per track
   ================================================================================================================ */
const midi = n => 440 * Math.pow(2, (n - 69) / 12);
function rng(seed){ let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }

function kit(ctx){
  const rate = ctx.sampleRate;
  const master = ctx.createGain(); master.gain.value = 0.9;
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -18; comp.knee.value = 12; comp.ratio.value = 3; comp.attack.value = 0.01; comp.release.value = 0.25;
  master.connect(comp); comp.connect(ctx.destination);
  // a soft room: stereo noise with an exponential tail
  const irLen = Math.floor(rate * 2.8), ir = ctx.createBuffer(2, irLen, rate), r = rng(9);
  for (let ch = 0; ch < 2; ch++){
    const d = ir.getChannelData(ch);
    for (let i = 0; i < irLen; i++) d[i] = (r() * 2 - 1) * Math.pow(1 - i / irLen, 3.2) * (i < rate * 0.01 ? i / (rate * 0.01) : 1);
  }
  const verb = ctx.createConvolver(); verb.buffer = ir;
  const verbIn = ctx.createGain(); verbIn.gain.value = 0.5;
  const verbLp = ctx.createBiquadFilter(); verbLp.type = 'lowpass'; verbLp.frequency.value = 5200;
  verbIn.connect(verbLp); verbLp.connect(verb); verb.connect(master);
  const noiseBuf = ctx.createBuffer(1, rate, rate), nd = noiseBuf.getChannelData(0), nr = rng(3);
  for (let i = 0; i < nd.length; i++) nd[i] = nr() * 2 - 1;
  const panner = p => {
    if (ctx.createStereoPanner){ const s = ctx.createStereoPanner(); s.pan.value = p; s.connect(master); return s; }
    return master;
  };
  // a voice bus: dry level, pan, reverb send
  const bus = (gain, pan = 0, send = 0.2) => {
    const g = ctx.createGain(); g.gain.value = gain;
    g.connect(panner(pan));
    if (send){ const s = ctx.createGain(); s.gain.value = send; g.connect(s); s.connect(verbIn); }
    return g;
  };
  // a tempo-synced echo in front of a bus (what goes in comes out dry plus its repeats)
  const echo = (dest, time, fb = 0.32, mix = 0.25) => {
    const d = ctx.createDelay(2); d.delayTime.value = time;
    const f = ctx.createGain(); f.gain.value = fb;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2400;
    const m = ctx.createGain(); m.gain.value = mix;
    const input = ctx.createGain();
    input.connect(dest);   // dry, plus the repeats
    input.connect(d); d.connect(lp); lp.connect(f); f.connect(d); lp.connect(m); m.connect(dest);
    return input;
  };
  const env = (g, t, a, peak, dur, rel = 0.08) => {
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.setTargetAtTime(0, t + Math.max(a, dur - rel), rel / 3);
  };
  const osc = (type, hz, t, end, dest, detune = 0) => {
    const o = ctx.createOscillator(); o.type = type; o.frequency.value = hz; o.detune.value = detune;
    o.connect(dest); o.start(t); o.stop(end); return o;
  };
  const noise = (t, dur, type, hz, gain, dest, q = 0.8, attack = 0.001) => {
    const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = hz; f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    s.connect(f); f.connect(g); g.connect(dest); s.start(t, (t * 7.3) % 0.9); s.stop(t + dur + 0.02);
  };

  return {
    ctx, master, verbIn, bus, echo, noise, rate,
    // electric piano (FM: a sine modulating a sine, the bark fading fast), a little tremolo-free and warm
    ep(t, n, dur, vel, dest){
      const hz = midi(n), c = ctx.createOscillator(), m = ctx.createOscillator(), mg = ctx.createGain(), g = ctx.createGain();
      c.frequency.value = hz; m.frequency.value = hz; m.detune.value = 3;
      mg.gain.setValueAtTime(hz * 1.6 * vel, t); mg.gain.exponentialRampToValueAtTime(hz * 0.12, t + 0.5);
      m.connect(mg); mg.connect(c.frequency);
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2600;
      c.connect(lp); lp.connect(g); g.connect(dest);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.16 * vel, t + 0.006);
      g.gain.setTargetAtTime(0.06 * vel, t + 0.01, 0.35); g.gain.setTargetAtTime(0, t + dur, 0.12);
      const end = t + dur + 0.6; c.start(t); m.start(t); c.stop(end); m.stop(end);
    },
    // nylon-ish pluck: triangle + an octave sine through a closing filter, a breath of noise at the start
    pluck(t, n, vel, dest, dur = 0.9){
      const g = ctx.createGain(), lp = ctx.createBiquadFilter();
      lp.type = 'lowpass'; lp.Q.value = 0.7;
      lp.frequency.setValueAtTime(3600, t); lp.frequency.exponentialRampToValueAtTime(700, t + 0.35);
      lp.connect(g); g.connect(dest);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.2 * vel, t + 0.004); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc('triangle', midi(n), t, t + dur + 0.05, lp); osc('sine', midi(n + 12), t, t + dur + 0.05, lp);
      noise(t, 0.03, 'bandpass', 3000, 0.05 * vel, dest, 1.2);
    },
    // round bass: sine + a quiet triangle an octave up, short or held
    bass(t, n, dur, vel, dest){
      const g = ctx.createGain(), lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 700;
      lp.connect(g); g.connect(dest);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.42 * vel, t + 0.012);
      g.gain.setTargetAtTime(0.25 * vel, t + 0.03, 0.2); g.gain.setTargetAtTime(0, t + dur, 0.05);
      osc('sine', midi(n), t, t + dur + 0.3, lp);
      const g2 = ctx.createGain(); g2.gain.value = 0.18; g2.connect(lp); osc('triangle', midi(n + 12), t, t + dur + 0.3, g2);
    },
    // a warm pad: three slightly detuned saws per note through a slowly breathing lowpass
    pad(t, notes, dur, vel, dest, cut = 1100){
      const g = ctx.createGain(), lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = cut; lp.Q.value = 0.5;
      const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 0.13; lg.gain.value = cut * 0.35;
      lfo.connect(lg); lg.connect(lp.frequency); lfo.start(t); lfo.stop(t + dur + 2.5);
      lp.connect(g); g.connect(dest);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.05 * vel, t + Math.min(1.4, dur * 0.4));
      g.gain.setValueAtTime(0.05 * vel, t + dur); g.gain.linearRampToValueAtTime(0, t + dur + 1.8);
      for (const n of notes) for (const d of [-9, 0, 9]) osc('sawtooth', midi(n), t, t + dur + 2, lp, d);
    },
    // a soft piano-ish bell: sine partials that fade at their own pace
    bell(t, n, vel, dest, dur = 2.6){
      [[1, 0.2, dur], [2, 0.06, dur * 0.5], [3, 0.025, dur * 0.3], [4.2, 0.012, dur * 0.15]].forEach(([k, a, d]) => {
        const g = ctx.createGain(); g.connect(dest);
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(a * vel, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0005, t + d);
        osc('sine', midi(n) * k, t, t + d + 0.05, g);
      });
    },
    // a breathy flute-like lead with a late vibrato
    flute(t, n, dur, vel, dest){
      const g = ctx.createGain(), o = ctx.createOscillator(), v = ctx.createOscillator(), vg = ctx.createGain();
      o.type = 'sine'; o.frequency.value = midi(n);
      v.frequency.value = 5.2; vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(midi(n) * 0.006, t + Math.min(0.5, dur));
      v.connect(vg); vg.connect(o.frequency);
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3000;
      o.connect(lp); lp.connect(g); g.connect(dest);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.11 * vel, t + 0.07); g.gain.setTargetAtTime(0, t + dur, 0.09);
      noise(t, Math.min(dur, 0.25), 'bandpass', midi(n) * 2, 0.012 * vel, dest, 2, 0.04);
      o.start(t); v.start(t); o.stop(t + dur + 0.5); v.stop(t + dur + 0.5);
    },
    kick(t, vel, dest, deep = 1){
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.setValueAtTime(120 * deep, t); o.frequency.exponentialRampToValueAtTime(44, t + 0.11);
      g.gain.setValueAtTime(0.8 * vel, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
      o.connect(g); g.connect(dest); o.start(t); o.stop(t + 0.45);
    },
    snare(t, vel, dest, tone = 1300){
      noise(t, 0.2, 'bandpass', tone, 0.32 * vel, dest, 0.7);
      const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'triangle'; o.frequency.setValueAtTime(210, t); o.frequency.exponentialRampToValueAtTime(150, t + 0.08);
      g.gain.setValueAtTime(0.14 * vel, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.12); o.connect(g); g.connect(dest); o.start(t); o.stop(t + 0.14);
    },
    rim(t, vel, dest){
      noise(t, 0.035, 'bandpass', 2600, 0.22 * vel, dest, 3);
      const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = 1750;
      g.gain.setValueAtTime(0.08 * vel, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.03); o.connect(g); g.connect(dest); o.start(t); o.stop(t + 0.04);
    },
    hat(t, vel, dest, open = false){ noise(t, open ? 0.28 : 0.045, 'highpass', 8200, (open ? 0.1 : 0.12) * vel, dest, 0.6); },
    shaker(t, vel, dest){ noise(t, 0.07, 'bandpass', 6500, 0.07 * vel, dest, 1.2, 0.018); },
    clap(t, vel, dest){ [0, 0.011, 0.022].forEach(d => noise(t + d, 0.12, 'bandpass', 1600, 0.16 * vel, dest, 1.1)); },
    // dust on the record: sparse clicks and a low hiss, the whole length
    vinyl(len, dest, amount = 1){
      const b = ctx.createBuffer(1, Math.floor(rate * len), rate), d = b.getChannelData(0), r = rng(77);
      for (let i = 0; i < d.length; i++){ d[i] = (r() * 2 - 1) * 0.012 * amount; if (r() < 0.00012) d[i] += (r() < 0.5 ? -1 : 1) * (0.25 + r() * 0.5) * amount; }
      const s = ctx.createBufferSource(); s.buffer = b;
      const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 900;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 7000;
      s.connect(hp); hp.connect(lp); lp.connect(dest); s.start(0);
    },
  };
}

// chord symbol tables (MIDI note numbers; voicings already spread)
const TRACK_DEF = {
  // 78 BPM, swung: Gm9 C9 Fmaj9 Dm9 | Bbmaj9 Am7 Gm9 C7sus
  lofi(K, len, spb){
    const bars = [
      { r: 43, v: [58, 62, 65, 69] }, { r: 48, v: [58, 62, 64, 67] }, { r: 41, v: [57, 60, 64, 67] }, { r: 38, v: [57, 60, 64, 65] },
      { r: 46, v: [57, 60, 62, 65] }, { r: 45, v: [55, 60, 64, 67] }, { r: 43, v: [58, 62, 65, 69] }, { r: 48, v: [58, 62, 65, 67] },
    ];
    const swing = s => s * spb * 0.5 + (s % 2 ? spb * 0.08 : 0);   // an eighth, the off-beat pushed late
    const keys = K.bus(0.9, -0.12, 0.28), keysEcho = K.echo(keys, spb * 0.75, 0.3, 0.2);
    const drums = K.bus(0.9, 0, 0.08), bassB = K.bus(0.95, 0, 0), lead = K.bus(0.8, 0.22, 0.35), leadEcho = K.echo(lead, spb * 1.5, 0.35, 0.3);
    const dust = K.bus(0.6, 0, 0);
    K.vinyl(len, dust, 1);
    const r = rng(11), scale = [65, 67, 69, 72, 74, 77, 79];
    for (let b = 0; b < 16; b++){
      const t = b * 4 * spb, c = bars[b % 8];
      K.ep(t, c.v[0], spb * 2.4, 0.9, keys); c.v.slice(1).forEach((n, i) => K.ep(t + 0.012 * (i + 1), n, spb * 2.4, 0.85, keys));
      if (b % 2) c.v.forEach((n, i) => K.ep(t + swing(5) + 0.01 * i, n, spb * 1.2, 0.55, keys));
      K.ep(t + swing(5), c.v[3] + 12, spb * 0.8, 0.25, keysEcho);
      // bass: root, then a walk to the next root
      K.bass(t, c.r, spb * 1.6, 1, bassB); K.bass(t + swing(5), c.r + 7, spb * 0.4, 0.7, bassB);
      K.bass(t + swing(7), bars[(b + 1) % 8].r + (r() < 0.5 ? -1 : 2), spb * 0.35, 0.6, bassB);
      // drums: kick 1 and the "and" of 3, snare 2 and 4, swung hats
      K.kick(t, 0.9, drums); K.kick(t + swing(5), 0.6, drums); if (b % 4 === 3) K.kick(t + swing(7), 0.45, drums);
      K.snare(t + spb, 0.7, drums, 1100); K.snare(t + 3 * spb, 0.75, drums, 1100);
      for (let s = 0; s < 8; s++) K.hat(t + swing(s), s % 2 ? 0.45 : 0.75, drums);
      // a few lazy notes on top in the second half
      if (b >= 8 && b % 2 === 0){
        let pos = 2 + ((r() * 3) | 0);
        for (let k = 0; k < 3 + ((r() * 2) | 0) && pos < 8; k++){ K.ep(t + swing(pos), scale[(r() * scale.length) | 0], spb * 0.7, 0.45, leadEcho); pos += 1 + ((r() * 2) | 0); }
      }
    }
  },
  // 128 BPM bossa: Dm9 G13 Cmaj9 Cmaj9 | Fmaj7 Fm6 Em7 A7b9, then Dm9 G7 Em7 A7 | Dm7 G7 Cmaj9 Cmaj9
  bossa(K, len, spb){
    const bars = [
      { r: 38, v: [53, 57, 60, 64] }, { r: 43, v: [53, 57, 59, 64] }, { r: 36, v: [52, 55, 59, 62] }, { r: 36, v: [52, 55, 59, 62] },
      { r: 41, v: [52, 57, 60, 64] }, { r: 41, v: [50, 56, 60, 62] }, { r: 40, v: [50, 55, 59, 62] }, { r: 45, v: [49, 55, 58, 61] },
      { r: 38, v: [53, 57, 60, 64] }, { r: 43, v: [53, 55, 59, 62] }, { r: 40, v: [50, 55, 59, 62] }, { r: 45, v: [49, 55, 57, 61] },
      { r: 38, v: [53, 57, 60, 65] }, { r: 43, v: [53, 55, 59, 62] }, { r: 36, v: [52, 55, 59, 62] }, { r: 36, v: [52, 55, 59, 64] },
    ];
    const gtr = K.bus(0.95, -0.2, 0.22), bassB = K.bus(0.9, 0, 0.05), perc = K.bus(0.75, 0.15, 0.1), fl = K.bus(0.75, 0.25, 0.4);
    const flEcho = K.echo(fl, spb * 1.5, 0.3, 0.22);
    // the bossa comp (16 eighths over two bars) and the rim clave
    const comp = [0, 2, 3, 5, 7, 8, 10, 13], clave = [0, 3, 6, 10, 12];
    const r = rng(23);
    const tune = [[76, 74, 72, 74], [77, 76, 74, 71], [76, 72, 69, 72], [74, 76, 79, 76]];
    for (let b = 0; b < 16; b++){
      const t = b * 4 * spb, c = bars[b], e = spb / 2;
      // thumb: root on 1, fifth on 3 (a dotted feel)
      K.bass(t, c.r, spb * 1.4, 0.9, bassB); K.bass(t + 2 * spb, c.r + 7 - (c.r + 7 > 47 ? 12 : 0), spb * 1.4, 0.8, bassB);
      for (const s of comp){ if (Math.floor(s / 8) !== b % 2) continue; const at = t + (s % 8) * e; c.v.forEach((n, i) => K.pluck(at + i * 0.006, n, 0.8 - i * 0.05, gtr, 0.55)); }
      for (const s of clave){ if (Math.floor(s / 8) !== b % 2) continue; K.rim(t + (s % 8) * e, 0.7, perc); }
      for (let s = 0; s < 16; s++) K.shaker(t + s * spb / 4, s % 4 === 2 ? 0.9 : 0.5, perc);
      if (b % 4 === 0) K.kick(t, 0.35, perc, 0.8);
      // the melody: phrases in the second half, a quiet answer in the first
      if (b >= 8 || b % 4 === 1){
        const ph = tune[(b + ((r() * 2) | 0)) % 4], vel = b >= 8 ? 0.9 : 0.5;
        ph.forEach((n, i) => { if (b < 8 && i > 1) return; K.flute(t + i * spb + (i % 2 ? e : 0), n, spb * 0.9, vel, flEcho); });
      }
    }
  },
  // 118 BPM deep house: Am9 Fmaj9 Cmaj9 Em9, pads and stabs, four on the floor, kept soft
  house(K, len, spb){
    const bars = [{ r: 33, v: [55, 60, 64, 67, 71] }, { r: 29, v: [57, 60, 64, 67] }, { r: 36, v: [55, 59, 62, 64] }, { r: 40, v: [55, 59, 62, 66] }];
    const padB = K.bus(0.7, 0, 0.45), stab = K.bus(0.8, 0.18, 0.25), stabEcho = K.echo(stab, spb * 0.75, 0.38, 0.3);
    const drums = K.bus(0.85, 0, 0.06), bassB = K.bus(0.9, 0, 0), top = K.bus(0.6, -0.25, 0.1);
    const r = rng(41);
    for (let b = 0; b < 16; b++){
      const t = b * 4 * spb, c = bars[b % 4], intro = b < 2;
      K.pad(t, c.v.map(n => n - 12), 4 * spb, 1, padB, 1300);
      for (let q = 0; q < 4; q++){
        const at = t + q * spb;
        if (!intro) K.kick(at, 0.75, drums, 0.9);
        K.hat(at + spb / 2, 0.8, top, true);
        for (let s = 0; s < 4; s++) K.shaker(at + s * spb / 4, s === 2 ? 0.8 : 0.4, top);
      }
      if (!intro){ K.clap(t + spb, 0.5, drums); K.clap(t + 3 * spb, 0.5, drums); }
      // bass: off-beat plucks with a syncopated pickup
      [0.5, 1.5, 2.5, 3.25, 3.5].forEach((p, i) => K.bass(t + p * spb, c.r + (i === 3 ? 12 : 0), spb * 0.3, intro ? 0.4 : 0.85, bassB));
      // chord stabs on the "and" of 2 and the "e" of 4, through the echo
      if (b >= 4) [1.5, 3.75].forEach(p => c.v.forEach((n, i) => K.ep(t + p * spb + i * 0.004, n + 12, spb * 0.25, 0.5, stabEcho)));
      // a little top line in the second half
      if (b >= 8 && r() < 0.7) K.bell(t + (2 + ((r() * 4) | 0) / 2) * spb, c.v[(r() * c.v.length) | 0] + 24, 0.5, stabEcho, 1.6);
    }
  },
  // 64 BPM ambient: Dmaj9 Bm11 Gmaj9 Asus, two bars each; pads, a sub, slow bells in D major pentatonic
  ambient(K, len, spb){
    const bars = [{ r: 38, v: [57, 61, 64, 66, 69] }, { r: 35, v: [54, 57, 61, 64, 66] }, { r: 43, v: [54, 57, 59, 62, 66] }, { r: 45, v: [52, 57, 59, 62, 64] }];
    const padB = K.bus(0.8, 0, 0.6), sub = K.bus(0.6, 0, 0.1), bells = K.bus(0.75, 0.2, 0.55), bellEcho = K.echo(bells, spb * 1.5, 0.45, 0.35);
    const pent = [74, 76, 78, 81, 83, 86, 88], r = rng(57);
    for (let k = 0; k < 8; k++){
      const t = k * 8 * spb, c = bars[k % 4];
      K.pad(t, c.v, 8 * spb, 1.15, padB, 900);
      K.bass(t, c.r, 7.6 * spb, 0.5, sub);
      for (let i = 0; i < 5; i++){
        if (r() < 0.25) continue;
        const at = t + (i * 1.6 + r() * 0.8) * spb;
        K.bell(at, pent[(r() * pent.length) | 0] - (r() < 0.3 ? 12 : 0), 0.7, bellEcho, 3.2);
      }
    }
  },
};
const SHAPE = { lofi: { bpm: 78, bars: 16 }, bossa: { bpm: 128, bars: 16 }, house: { bpm: 118, bars: 16 }, ambient: { bpm: 64, bars: 32 } };

// render a track into a loop: draw it plus a tail, then fold the tail onto the start so the end runs into the start
async function render(id, rate){
  const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  if (!OAC) return null;
  const sh = SHAPE[id], spb = 60 / sh.bpm, len = sh.bars * 4 * spb, tail = 4;
  const ctx = new OAC(2, Math.ceil((len + tail) * rate), rate);
  const K = kit(ctx);
  TRACK_DEF[id](K, len + tail, spb);
  const full = await ctx.startRendering();
  const n = Math.round(len * rate), out = ctx.createBuffer(2, n, rate);
  for (let ch = 0; ch < 2; ch++){
    const src = full.getChannelData(ch), dst = out.getChannelData(ch);
    dst.set(src.subarray(0, n));
    for (let i = n; i < src.length; i++) dst[i - n] += src[i];
  }
  // every track at about the same loudness (-16 dB RMS), never past 0.95
  let sum = 0, peak = 0;
  for (let ch = 0; ch < 2; ch++){ const d = out.getChannelData(ch); for (let i = 0; i < n; i++){ sum += d[i] * d[i]; peak = Math.max(peak, Math.abs(d[i])); } }
  const rms = Math.sqrt(sum / (2 * n)), k = Math.min(0.158 / (rms || 1), 0.95 / (peak || 1));
  for (let ch = 0; ch < 2; ch++){ const d = out.getChannelData(ch); for (let i = 0; i < n; i++) d[i] *= k; }
  return out;
}

/* ================================================================================================================
   playback
   ================================================================================================================ */
const S = { ctx: null, master: null, bufs: {}, making: {}, cur: null, unlocked: false, playing: false, pref: load(), ui: null };
function load(){ try { const v = JSON.parse(localStorage.getItem(KEY) || '{}'); return { on: v.on !== false, idx: Number.isInteger(v.idx) && v.idx >= 0 && v.idx < TRACKS.length ? v.idx : 0 }; } catch (e) { return { on: true, idx: 0 }; } }
function save(){ try { localStorage.setItem(KEY, JSON.stringify(S.pref)); } catch (e) {} }
function ctxOf(){
  if (!S.ctx){
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try { S.ctx = new AC(); } catch (e) { return null; }
    S.master = S.ctx.createGain(); S.master.gain.value = 0; S.master.connect(S.ctx.destination);
  }
  return S.ctx;
}
function bufferOf(i){
  const id = TRACKS[i].id;
  if (S.bufs[id]) return Promise.resolve(S.bufs[id]);
  // (soft, filtered music: 32 kHz is plenty and renders faster)
  if (!S.making[id]) S.making[id] = render(id, 32000).then(b => { S.bufs[id] = b; return b; }, () => null);
  return S.making[id];
}
// should music be heard now? (on, allowed by a tap, tab visible, no anchor voice, no club)
function wanted(){
  const C = G.CLUB, club = C && C.at != null && performance.now() < C.at + C.dur + 300;
  return S.pref.on && S.unlocked && !document.hidden && !(G.newsVoiceOn && G.newsVoiceOn()) && !club;
}
function startTrack(i){
  const c = ctxOf(); if (!c) return;
  const tok = {};
  S.cur && fadeOutStop(S.cur, 1.2);
  S.cur = tok; tok.idx = i;
  renderUi();
  bufferOf(i).then(buf => {
    if (S.cur !== tok || !buf) return;
    const g = c.createGain(), s = c.createBufferSource();
    s.buffer = buf; s.loop = true; s.connect(g); g.connect(S.master);
    g.gain.setValueAtTime(0, c.currentTime); g.gain.linearRampToValueAtTime(1, c.currentTime + 1.2);
    s.start(c.currentTime + 0.02, (performance.now() / 1000) % buf.duration);   // (everyone lands somewhere in the loop)
    tok.src = s; tok.gain = g;
    renderUi();
    // get the next one ready in the background
    setTimeout(() => bufferOf((i + 1) % TRACKS.length), 4000);
  });
}
function fadeOutStop(tok, f){
  const c = S.ctx; if (!tok || !tok.src || !c) return;
  try { tok.gain.gain.cancelScheduledValues(c.currentTime); tok.gain.gain.setValueAtTime(tok.gain.gain.value, c.currentTime); tok.gain.gain.linearRampToValueAtTime(0, c.currentTime + f); tok.src.stop(c.currentTime + f + 0.05); } catch (e) {}
}
function setMaster(on){
  const c = S.ctx; if (!c) return;
  const g = S.master.gain, now = c.currentTime;
  g.cancelScheduledValues(now); g.setValueAtTime(g.value, now); g.linearRampToValueAtTime(on ? VOL : 0, now + FADE);
}
function tick(){
  const want = wanted();
  // (iOS: a call or a trip to the home screen leaves the context 'interrupted'/'suspended' while we still think it plays)
  if (want && S.playing && S.ctx && S.ctx.state !== 'running' && S.ctx.state !== 'closed') S.ctx.resume().catch(() => {});
  if (want === S.playing) return;
  S.playing = want;
  const c = ctxOf(); if (!c) return;
  if (want){
    if (c.state !== 'running') c.resume().catch(() => {});
    if (!S.cur || S.cur.idx !== S.pref.idx) startTrack(S.pref.idx);
    setMaster(true);
  } else {
    setMaster(false);
    clearTimeout(S.sleepT);
    S.sleepT = setTimeout(() => { if (!S.playing && S.ctx && S.ctx.state === 'running') S.ctx.suspend().catch(() => {}); }, FADE * 1000 + 400);
  }
  renderUi();
}
// iPhones put WebAudio on the ringer channel: with the silent switch on it is muted. Asking for a 'playback' session
// (iOS 17+), or playing a silent <audio> element once in a tap (older iOS), moves it to the media channel instead.
let silentEl = null;
function mediaChannel(){
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}
  if (silentEl || navigator.audioSession) return;
  try {
    // 0.1 s of silence, 8 kHz 8-bit mono WAV
    const n = 800, b = new Uint8Array(44 + n), v = new DataView(b.buffer), w = (o, t) => { for (let i = 0; i < t.length; i++) b[o + i] = t.charCodeAt(i); };
    w(0, 'RIFF'); v.setUint32(4, 36 + n, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); w(36, 'data'); v.setUint32(40, n, true); b.fill(128, 44);
    silentEl = new Audio(URL.createObjectURL(new Blob([b], { type: 'audio/wav' })));
    silentEl.setAttribute('playsinline', ''); silentEl.loop = true;
    silentEl.play().catch(() => { silentEl = null; });
  } catch (e) { silentEl = null; }
}
function unlock(){
  if (S.unlocked) return;
  const c = ctxOf(); if (!c) return;
  mediaChannel();
  // (resume right inside the tap; on iOS a resume() outside one can stay pending)
  c.resume().then(() => { if (c.state === 'running'){ S.unlocked = true; tick(); } }).catch(() => {});
  // older iOS also wants a sound started inside the tap before the context really runs
  try { const s = c.createBufferSource(); s.buffer = c.createBuffer(1, 1, 22050); s.connect(c.destination); s.start(0); } catch (e) {}
}

/* ================================================================================================================
   the ♪ button and its little menu
   ================================================================================================================ */
function buildUi(){
  const right = document.querySelector('.hud-top .right'); if (!right) return;
  const wrap = document.createElement('div'); wrap.className = 'music-wrap'; wrap.style.cssText = 'position:relative;display:flex';
  const btn = document.createElement('button');
  btn.type = 'button'; btn.className = 'pill music-btn'; btn.setAttribute('aria-haspopup', 'menu'); btn.setAttribute('aria-expanded', 'false');
  btn.style.cssText = 'appearance:none;font:inherit;font-size:13px;font-weight:700;color:var(--text);cursor:pointer;gap:7px;white-space:nowrap';
  btn.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18V5.5l10-2V16"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/></svg><span class="btn-text"></span>';
  const menu = document.createElement('div');
  menu.setAttribute('role', 'menu'); menu.hidden = true;
  menu.style.cssText = 'pointer-events:auto;position:absolute;top:calc(100% + 8px);right:0;z-index:30;min-width:220px;padding:8px;border:1px solid var(--line);border-radius:16px;background:rgba(14,17,24,.94);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);box-shadow:0 12px 32px rgba(0,0,0,.45);font-size:14px';
  const head = document.createElement('p'); head.style.cssText = 'margin:4px 8px 8px;color:var(--muted);font-size:12px;font-weight:600';
  head.textContent = '라운지 음악 · 뉴스 들을 땐 잠시 멈춰요';
  menu.appendChild(head);
  const items = TRACKS.map((tr, i) => {
    const b = document.createElement('button'); b.type = 'button'; b.setAttribute('role', 'menuitemradio');
    b.style.cssText = 'display:flex;width:100%;align-items:center;justify-content:space-between;gap:12px;padding:9px 10px;border:0;border-radius:10px;background:transparent;color:var(--text);font:inherit;font-weight:700;cursor:pointer;text-align:left';
    b.innerHTML = `<span>${tr.name}</span><span style="color:var(--muted);font-size:12px;font-weight:600">${tr.tag}</span>`;
    b.addEventListener('click', () => { S.pref.idx = i; S.pref.on = true; save(); unlock(); if (S.playing) startTrack(i); tick(); renderUi(); });
    menu.appendChild(b); return b;
  });
  const off = document.createElement('button'); off.type = 'button';
  off.style.cssText = 'display:block;width:100%;margin-top:6px;padding:9px 10px;border:1px solid var(--line);border-radius:10px;background:transparent;color:var(--text);font:inherit;font-weight:700;cursor:pointer';
  off.addEventListener('click', () => { S.pref.on = !S.pref.on; save(); unlock(); tick(); renderUi(); });
  menu.appendChild(off);
  for (const ev of ['pointerdown', 'pointerup', 'click', 'wheel', 'touchstart']) menu.addEventListener(ev, e => e.stopPropagation());
  btn.addEventListener('click', e => {
    e.stopPropagation(); menu.hidden = !menu.hidden; btn.setAttribute('aria-expanded', String(!menu.hidden)); unlock();
    if (!menu.hidden){ menu.style.right = '0px'; const r = menu.getBoundingClientRect(); if (r.left < 8) menu.style.right = (r.left - 8) + 'px'; }   // (phones: keep it on screen)
  });
  document.addEventListener('pointerdown', e => { if (!menu.hidden && !wrap.contains(e.target)){ menu.hidden = true; btn.setAttribute('aria-expanded', 'false'); } });
  wrap.append(btn, menu);
  right.insertBefore(wrap, right.firstChild);
  S.ui = { btn, menu, items, off, text: btn.querySelector('.btn-text') };
  renderUi();
}
function renderUi(){
  const u = S.ui; if (!u) return;
  const tr = TRACKS[S.pref.idx], loading = S.playing && S.cur && !S.cur.src;
  const label = !S.pref.on ? '음악 꺼짐' : loading ? tr.name + ' 준비 중' : tr.name;
  u.text.textContent = label;
  u.btn.title = '라운지 음악: ' + label; u.btn.setAttribute('aria-label', u.btn.title);
  u.btn.style.color = S.pref.on ? 'var(--text)' : 'var(--muted)';
  u.items.forEach((b, i) => { const sel = S.pref.on && i === S.pref.idx; b.setAttribute('aria-checked', String(sel)); b.style.background = sel ? 'rgba(63,108,255,.22)' : 'transparent'; });
  u.off.textContent = S.pref.on ? '음악 끄기' : '음악 켜기';
}

export function init(){
  buildUi();
  for (const ev of ['pointerdown', 'pointerup', 'keydown', 'touchend', 'click']) window.addEventListener(ev, unlock, { capture: true, passive: true });
  document.addEventListener('visibilitychange', () => { if (silentEl){ if (document.hidden) silentEl.pause(); else silentEl.play().catch(() => {}); } tick(); });
  setInterval(tick, 400);
  // rendering needs no tap: get the chosen track ready while the room loads, so it can start on the first tap
  setTimeout(() => { if (S.pref.on) bufferOf(S.pref.idx); }, 2500);
  G.music = { TRACKS, state: () => ({ on: S.pref.on, idx: S.pref.idx, playing: S.playing, unlocked: S.unlocked, ready: !!(S.cur && S.cur.src), ctx: S.ctx && S.ctx.state }), render };
}
