// 시황룸: a walk-in broadcast studio off the 객장 (a doorway left of the big board opens straight into it; a TV over
// the doorway shows the studio live).
// Two ant anchors at a desk read the market every few seconds, from the same data as the boards; the broadcast wall
// behind them shows the program (top bar, segment card, subtitles, prices, the room's chat, a 속보 crawl of real
// headlines with their sources), a price wall and a chart-analysis wall flank the set, studio cameras and lights face
// the desk and there are bean bags for the audience. Everything runs on the room clock (G.srvNow), so everyone sees and
// hears the same line at the same time. The voice (speech synthesis) is off until someone in the studio turns it on.
import { G } from './g.js';
import { buildBeanBags } from './lounge-build.js';
import * as S from './studio.js';
import { SCREENS } from './lounge.js';
import { dialogue, lineMs, breaking } from './x-script.js';
import { blockAt, CORNERS } from './sched.js';
const T = window.THREE;

const lin = h => new T.Color(h).convertSRGBToLinear();
const font = (w, px, fam) => `${w} ${px}px ${fam || G.UI}`;
const LED = '"DotGothic16", ui-monospace, monospace';
const C = { navy: '#0b1430', navy2: '#13204a', blue: '#2f5bd8', red: '#d6333d', cream: '#f6efd9', gold: '#f2c94c', up: '#ff4d57', down: '#3f8cff', flat: '#c9c3b6', text: '#eef1f8', muted: '#9aa6c4' };
const fmt = (v, d = 0) => v == null || !isFinite(v) ? '–' : v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
const sgn = (v, d = 2) => v == null ? '' : (v > 0 ? '+' : v < 0 ? '−' : '') + fmt(Math.abs(v), d);
const dirC = v => v > 0 ? C.up : v < 0 ? C.down : C.flat;
const arrow = v => v > 0 ? '▲' : v < 0 ? '▼' : '-';

/* ================================================================================================================
   market reading: plain numbers for the scripts and the walls
   ================================================================================================================ */
function kst(ms){ const d = new Date(ms + 9 * 3600e3); return { h: d.getUTCHours(), m: d.getUTCMinutes(), s: d.getUTCSeconds(), wd: d.getUTCDay() }; }
function rsi(closes, n = 14){
  if (closes.length < n + 1) return null;
  let g = 0, l = 0;
  for (let i = closes.length - n; i < closes.length; i++){ const d = closes[i] - closes[i - 1]; if (d > 0) g += d; else l -= d; }
  if (g + l === 0) return 50;
  return 100 * g / (g + l);
}
function ema(arr, n){ const k = 2 / (n + 1); let e = arr[0]; const out = [e]; for (let i = 1; i < arr.length; i++){ e = arr[i] * k + e * (1 - k); out.push(e); } return out; }
function macd(closes){
  if (closes.length < 30) return null;
  const a = ema(closes, 12), b = ema(closes, 26), m = a.map((v, i) => v - b[i]), sig = ema(m, 9);
  const h = m[m.length - 1] - sig[sig.length - 1], hp = m[m.length - 2] - sig[sig.length - 2];
  return { h, rising: h > hp };
}
// one stock's hour, in won (or dollars for SOXL)
function analyse(s, isUsd){
  const cd = s && s.cdl && s.cdl.length >= 5 ? s.cdl : null;
  const fx = isUsd ? 1 : G.M && G.M.usdt;
  if (!cd || !fx) return null;
  const closes = cd.map(c => c[4]), hi = Math.max(...cd.map(c => c[2])), lo = Math.min(...cd.map(c => c[3]));
  const first = cd[0][1], last = closes[closes.length - 1];
  const conv = v => isUsd ? v : Math.floor(v * fx / 100) * 100;
  return { hourPct: (last / first - 1) * 100, hi: conv(hi), lo: conv(lo), last: conv(last), rsi: rsi(closes), macd: macd(closes), n: cd.length };
}
function readMarket(){
  const M = G.M || {};
  const st = (G.STOCKS || []).map(s => ({ s, v: G.view(s), a: analyse(s, false) }));
  const sx = G.SOXL ? { v: G.usView(G.SOXL), a: analyse(G.SOXL, true) } : null;
  const kp = G.kospiView && G.kospiView(), fx = G.fxView && G.fxView(), btc = G.btcView && G.btcView();
  const krx = M.krx || {}, idx = krx.idx || {}, rates = krx.fx || {};
  return { sm: st[0], hy: st[1], sx, kp, kpClose: M.anchor && M.anchor.kospiClose, kq: idx.KOSDAQ, fx, btc, rates, news: M.news || [], count: G.roomCount || 0 };
}

/* ================================================================================================================
   the program: five segments of 3 minutes, a line every 7 seconds, alternating anchors
   ================================================================================================================ */
const SEG_MS = 80000;   // the template show (no 제작국): a corner of the 편성표 every 80 s (the talk itself: x-script.js)
// the corner on air at ms by the 편성표 (sched.js): the block's corners in turn, 80 s each, from the block's start
const ck = k => (k === 'predict' ? 'ants' : k);   // (the 30분 예측 game is off in the room: its corner plays 개미 여론)
const curSeg = () => prog.seg || segAt(G.srvNow ? G.srvNow() : Date.now());
function segAt(ms){
  const b = blockAt(ms), slot = Math.floor((ms - b.start) / SEG_MS), key = ck(b.seq[slot % b.seq.length]), C = CORNERS[key];
  const start = b.start + slot * SEG_MS, end = Math.min(start + SEG_MS, b.end);
  let nx = null;
  if (end < b.end){ for (let i = 1; i <= b.seq.length; i++){ const k = ck(b.seq[(slot + i) % b.seq.length]); if (k !== key){ nx = CORNERS[k].title; break; } } }
  else { const nb = blockAt(b.end + 1000); nx = CORNERS[ck(nb.seq[0])].title; }
  return { id: b.start + ':' + slot, key, title: C.title, tpl: C.tpl, block: b.title, start, end, next: nx || C.title, sub: C.brief.split(/[.:]/)[0] };
}
// the room chat, read from the log on the page (the newest last)
function recentChat(){
  const out = [];
  for (const li of document.querySelectorAll('#logList li')){
    if (li.classList.contains('tip') || li.classList.contains('note') || li.classList.contains('empty')) continue;
    const who = li.querySelector('.who'), msg = li.querySelector('.msg');
    if (who && msg) out.push({ who: who.textContent.replace(/:$/, '').trim(), msg: msg.textContent.trim().slice(0, 30) });
  }
  return out;
}
// what's on air now: segment, line number, the line, who says it
const prog = { segIdx: -1, segStart: 0, lines: null, lineIdx: -1, text: '', speaker: 0, mk: null, ms: 0 };
// 제작국 토막 (server/show.mjs → { t: 'beat', b }): Gemini's script + voice, on the room clock. They win over the template
// script while they last; the template picks up again in any gap (no PC, an error).
const beats = [];
function onBeat(b){
  if (!b || !b.id || beats.some(x => x.id === b.id) || !Array.isArray(b.lines)) return;
  beats.push(b); beats.sort((p, q) => p.at - q.at);
  while (beats.length > 8) beats.shift();
  prefetch();
}
// the voices of the next beats, loaded ahead (only for those listening): a beat starts on time instead of loading,
// then jumping to catch up with its subtitles
const pre = new Map();   // beat id → Audio
function prefetch(){
  if (!st.voice || !st.voice.on || !st.inStudio) return;
  const now = G.srvNow ? G.srvNow() : Date.now();
  for (const b of beats) if (b.end > now && !pre.has(b.id) && pre.size < 4){ const au = new Audio(b.audio); au.preload = 'auto'; try { au.load(); } catch (e) {} pre.set(b.id, au); }
  for (const id of [...pre.keys()]) if (!beats.some(b => b.id === id && b.end > now - 2000)) pre.delete(id);
}
// 속보: the 송출국 cut the show (the beat on air ends, the queued ones are gone)
function onBeatCut(m){
  for (let i = beats.length - 1; i >= 0; i--){ const b = beats[i]; if (b.at > m.at) beats.splice(i, 1); else if (b.end > m.at) b.end = m.at; }
  if (st.beatAudio){ st.beatAudio.pause(); st.beatAudio = null; st.beatAudioId = ''; }
}
// "속보입니다" at once (a short clip), then the 제작국's voice of the 속보 lines when it comes (a second or two later):
// the lines are re-timed to that voice
let brkClip = null;
function brkSting(){
  if (!st.voice || !st.voice.on || !st.inStudio) return 0;
  try { brkClip = new Audio('/audio/sokbo.wav'); brkClip.play().catch(() => {}); } catch (e) {}
  return 2400;   // (the clip: a chime and "속보입니다", 2.4 s)
}
function onBrkVoice(m){
  const b = prog.brk;
  if (!b || !b.a || b.a.id !== m.aid) return;
  const now = G.srvNow ? G.srvNow() : Date.now(), start = Math.max(now + 150, b.stingEnd || 0);
  if (Array.isArray(m.lines) && m.lines.length === b.lines.length) b.lines.forEach((l, i) => { l.t0 = start + m.lines[i].t0; l.ms = m.lines[i].ms; });
  b.end = start + (m.dur || 0) + 600; prog.brkIdx = -1;
  if (!st.voice.on || !st.inStudio) return;
  const au = new Audio(m.audio); au.preload = 'auto';
  setTimeout(() => au.play().catch(() => {}), Math.max(0, start - now));
  b.audio = au;
}
// the 제작국 has been on air lately: the browser's own voice stays off (it sounds robotic next to Gemini's), even in gaps
const studioOnAir = now => beats.some(b => now - b.end < 180000 && b.at - now < 120000);
function liveBeat(now){ for (const b of beats) if (b.at <= now && now < b.end) return b; return null; }
// the voice of the beat on air (only for those who turned 듣기 on, in sight of the screen)
function beatVoice(now){
  const b = prog.beat, want = !!(b && st.voice.on && st.inStudio && !prog.brk);
  const a = st.beatAudio;
  if (!want){ if (a){ a.pause(); st.beatAudio = null; st.beatAudioId = ''; } return; }
  if (st.beatAudioId === b.id) return;
  if (a) a.pause();
  if (window.speechSynthesis) speechSynthesis.cancel();
  const au = pre.get(b.id) || new Audio(b.audio); au.preload = 'auto'; pre.delete(b.id);
  const off = Math.max(0, (now - b.at) / 1000), seek = () => { try { if (off > 0.6) au.currentTime = Math.min(off, au.duration || off); } catch (e) {} };
  if (au.readyState >= 1) seek(); else au.addEventListener('loadedmetadata', seek, { once: true });
  au.play().catch(() => {});
  prefetch();
  st.beatAudio = au; st.beatAudioId = b.id;
}
// 속보: lines that cut in now (the corner's clock keeps running underneath; it picks up where it is once they're done)
function newsBreak(a){
  const lines = breaking(a, (a.at || Date.now()) % 100000);
  if (!lines.length) return;
  const now = G.srvNow ? G.srvNow() : Date.now();
  let t = 0; const out = [];
  for (const l of lines){ const d = lineMs(l.text); out.push({ ...l, t0: now + t, ms: d }); t += d + 300; }
  if (st.beatAudio){ st.beatAudio.pause(); st.beatAudio = null; st.beatAudioId = ''; }
  const sting = brkSting();
  if (sting) for (const l of out) l.t0 += sting;
  prog.brk = { lines: out, end: now + t + sting, a, stingEnd: now + sting }; prog.brkIdx = -1;
  if (st.voice) st.voice.said = '';
}
function onAir(now){
  if (!prog.brk){
    const b = liveBeat(now);
    if (b){
      const a = st.beatAudioId === b.id && st.beatAudio, el = a && !a.paused && a.currentTime > 0 ? a.currentTime * 1000 : now - b.at;
      let li = 0; b.lines.forEach((l, i) => { if (l.t0 <= el) li = i; });
      if (prog.beat !== b || li !== prog.beatIdx){
        const l = b.lines[li];
        prog.beat = b; prog.beatIdx = li; prog.text = l.text; prog.speaker = l.who; prog.ms = Math.max(800, l.t0 + l.ms - el);
        return true;
      }
      return false;
    }
    if (prog.beat){ prog.beat = null; prog.beatIdx = -1; prog.lineIdx = -1; }
  }
  if (prog.brk){
    if (now >= prog.brk.end){ prog.brk = null; prog.lineIdx = -1; }
    else {
      let bi = -1;
      prog.brk.lines.forEach((l, i) => { if (l.t0 <= now) bi = i; });
      if (bi !== prog.brkIdx && bi >= 0){ const l = prog.brk.lines[bi]; prog.brkIdx = bi; prog.text = l.text; prog.speaker = l.who; prog.ms = l.ms; return true; }
      return false;
    }
  }
  const sg = segAt(now), segStart = sg.start, slot = Math.floor(segStart / 1000);
  // (written again while the numbers haven't come in yet: right after you arrive the feed can be a few seconds behind)
  const thin = prog.lines && prog.thin && now - (prog.wroteAt || 0) > 1000;
  if (!prog.seg || sg.id !== prog.seg.id || !prog.lines || thin){
    prog.seg = sg; prog.segStart = segStart; prog.lineIdx = -1;
    // the whole corner's talk, written once from the numbers now (the same seed on every screen: the same words)
    const mk = readMarket();
    prog.mk = mk; prog.thin = !mk.kp || !mk.sm || !mk.btc || !(G.M && G.M.mkt && G.M.mkt.kr && G.M.mkt.kr.length); prog.wroteAt = now;
    const lines = dialogue(sg.tpl, mk, { seed: slot * 7919 + sg.key.length, chats: recentChat(), status: G.mktStatus ? G.mktStatus() : null });
    const span = sg.end - sg.start;
    let t = 0; const out = [];
    for (const l of lines){ const d = lineMs(l.text); if (t + d > span - 2500) break; out.push({ ...l, t0: t, ms: d }); t += d + 350; }
    if (span - t > 3500) out.push({ who: 0, text: `잠시 후 ${sg.next} 코너가 이어집니다.`, t0: t, ms: 3000 });
    prog.lines = out;
  }
  const el = now - segStart;
  let li = -1;
  for (let i = 0; i < prog.lines.length; i++) if (prog.lines[i].t0 <= el) li = i;
  if (li !== prog.lineIdx && li >= 0){
    const l = prog.lines[li];
    prog.lineIdx = li; prog.text = l.text; prog.speaker = l.who; prog.ms = Math.max(1200, l.t0 + l.ms - el);
    return true;
  }
  return false;
}

/* ================================================================================================================
   building the studio
   ================================================================================================================ */
function canvasTex(w, h){ const c = document.createElement('canvas'); c.width = w; c.height = h; return { c, x: c.getContext('2d'), t: G.canvasTex(c) }; }
let parent = null;   // where plane()/box() put things: the scene or the studio's own turned group
const addTo = m => (parent || G.scene).add(m);
function plane(w, h, mat, x, y, z, ry){ const m = new T.Mesh(new T.PlaneGeometry(w, h), mat); m.position.set(x, y, z); m.rotation.y = ry || 0; addTo(m); return m; }
function box(w, h, d, mat, x, y, z){ const m = new T.Mesh(new T.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); addTo(m); return m; }
function floorTexture(a, b, tiles){
  const k = canvasTex(256, 256), x = k.x;
  x.fillStyle = a; x.fillRect(0, 0, 256, 256);
  x.fillStyle = b; x.fillRect(0, 0, 128, 128); x.fillRect(128, 128, 128, 128);
  x.strokeStyle = 'rgba(255,255,255,.07)'; x.lineWidth = 2; x.strokeRect(1, 1, 254, 254); x.beginPath(); x.moveTo(128, 0); x.lineTo(128, 256); x.moveTo(0, 128); x.lineTo(256, 128); x.stroke();
  k.t.wrapS = k.t.wrapT = T.RepeatWrapping; k.t.repeat.set(tiles[0], tiles[1]);
  return k.t;
}
function glowTex(){
  const k = canvasTex(128, 128), g = k.x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.3, 'rgba(255,255,255,.45)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  k.x.fillStyle = g; k.x.fillRect(0, 0, 128, 128); return k.t;
}
// a wall along x or z with a gap (for doorways): from a to b at the fixed coordinate, facing `face` (+1/-1 on the other axis)
function wallRun(axis, fixed, a, b, h, face, mat, gaps = []){
  const parts = []; let from = a;
  for (const g of gaps.sort((p, q) => p.a - q.a)){ if (g.a > from) parts.push([from, g.a, 0, h]); parts.push([g.a, g.b, g.h, h]); from = g.b; }
  if (b > from) parts.push([from, b, 0, h]);
  for (const [p0, p1, y0, y1] of parts){
    if (y1 - y0 < 0.01) continue;
    const len = p1 - p0, mid = (p0 + p1) / 2, ym = (y0 + y1) / 2;
    if (axis === 'x') plane(len, y1 - y0, mat, mid, ym, fixed, face > 0 ? 0 : Math.PI);
    else plane(len, y1 - y0, mat, fixed, ym, mid, face > 0 ? Math.PI / 2 : -Math.PI / 2);
  }
}

const st = { screen: null, crawl: null, prices: null, chart: null, desk: null, anchors: [], tally: [], lastSec: -1, lastPrices: 0, lastChart: 0,
  inStudio: false, voice: { on: false, said: '' }, crawlSig: '', btn: null, built: false };

function build(){
  if (!S.STUDIO_OPEN){ buildCorner(); return; }
  const scene = G.scene, floors = [];
  const glow = glowTex();
  parent = null;
  // ---- the studio, built in its own frame (entrance on local x = 0), turned into place ----
  const root = new T.Group();
  const e = S.toWorld(0, 0);
  root.rotation.y = S.ROT;
  // world = R·local + t, with R the turn: t = entrance(world) − R·entrance(local) (local entrance is the origin)
  root.position.set(e.x, 0, e.z);
  scene.add(root); parent = root;
  const Sd = S.L, DOOR = S.L_DOOR, EW = Sd.x1 - 0.14;   // (the entrance wall sits a hair inside: the board's frames poke through the front wall)
  const sFloor = new T.Mesh(new T.PlaneGeometry(Sd.x1 - Sd.x0, Sd.z1 - Sd.z0), new T.MeshStandardMaterial({ map: floorTexture('#1a1f2c', '#232a3b', [8, 8]), roughness: 0.45, metalness: 0.1 }));
  sFloor.rotation.x = -Math.PI / 2; sFloor.position.set((Sd.x0 + Sd.x1) / 2, 0.002, (Sd.z0 + Sd.z1) / 2); root.add(sFloor); floors.push(sFloor);
  const setDisk = new T.Mesh(new T.CircleGeometry(5.2, 64).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ color: '#16295e', roughness: 0.35, metalness: 0.2 }));
  setDisk.position.set(S.DESK.x - 0.6, 0.008, S.DESK.z); root.add(setDisk);
  const ring = new T.Mesh(new T.RingGeometry(5.15, 5.3, 72).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: '#4c7dff', toneMapped: false }));
  ring.position.set(S.DESK.x - 0.6, 0.01, S.DESK.z); root.add(ring);
  const sWall = new T.MeshStandardMaterial({ color: '#141a2b', roughness: 0.9 });
  wallRun('x', Sd.z0, Sd.x0, Sd.x1, Sd.h, 1, sWall);
  wallRun('x', Sd.z1, Sd.x0, Sd.x1, Sd.h, -1, sWall);
  wallRun('z', Sd.x0, Sd.z0, Sd.z1, Sd.h, 1, sWall);
  wallRun('z', EW, Sd.z0, Sd.z1, Sd.h, -1, sWall, [{ a: DOOR.z0, b: DOOR.z1, h: DOOR.h }]);
  // the doorway's reveal (the gap between the two walls), so it doesn't look paper thin
  const rev = new T.MeshStandardMaterial({ color: '#3f6cff', roughness: 0.35, emissive: '#1a3bb0' });
  for (const z of [DOOR.z0 - 0.07, DOOR.z1 + 0.07]) box(0.16, DOOR.h + 0.14, 0.14, rev, EW + 0.05, (DOOR.h + 0.14) / 2, z);
  box(0.16, 0.14, DOOR.z1 - DOOR.z0 + 0.28, rev, EW + 0.05, DOOR.h + 0.07, 0);
  const ceil = plane(Sd.x1 - Sd.x0, Sd.z1 - Sd.z0, new T.MeshStandardMaterial({ color: '#0b0e16', roughness: 1 }), (Sd.x0 + Sd.x1) / 2, Sd.h, (Sd.z0 + Sd.z1) / 2);
  ceil.rotation.x = Math.PI / 2;
  const panelMat = new T.MeshStandardMaterial({ color: '#0f1424', roughness: 1 });
  for (let z = Sd.z0 + 1; z < Sd.z1 - 0.5; z += 1.6) if (z + 0.7 < DOOR.z0 - 0.8 || z + 0.7 > DOOR.z1 + 0.8) box(0.06, 1.3, 1.4, panelMat, EW - 0.04, 5.6, z + 0.7);
  // lighting truss with fixtures, and the lights
  const truss = new T.MeshStandardMaterial({ color: '#30343c', roughness: 0.5, metalness: 0.7 });
  for (const tx of [-14, -8.5, -3.5]) box(0.16, 0.16, Sd.z1 - Sd.z0 - 2, truss, tx, Sd.h - 0.9, 0);
  const fixMat = new T.MeshStandardMaterial({ color: '#1c1f25', roughness: 0.4, metalness: 0.6 });
  for (const tx of [-14, -8.5, -3.5]) for (const tz of [-8, -4.5, -1.5, 1.5, 4.5, 8]){
    const f = new T.Mesh(new T.CylinderGeometry(0.16, 0.2, 0.42, 14), fixMat);
    f.position.set(tx, Sd.h - 1.25, tz); f.rotation.z = tx > -10 ? 0.7 : 0.25; root.add(f);
    const g = new T.Sprite(new T.SpriteMaterial({ map: glow, color: '#ffe9c4', transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
    g.scale.set(0.7, 0.7, 1); g.position.copy(f.position).add(new T.Vector3(-0.15, -0.18, 0)); root.add(g);
  }
  const key = new T.SpotLight(0xfff0dc, 1.7, 26, 0.5, 0.5, 1.1); key.position.set(-8.5, Sd.h - 1.2, 0); key.target.position.set(S.DESK.x - 0.8, 1.2, S.DESK.z); root.add(key, key.target);
  const fill = new T.PointLight(0x9fb4ff, 0.9, 32, 1.2); fill.position.set(-9, Sd.h - 1.5, 0); root.add(fill);

  // ---- broadcast wall ----
  const SC = S.SCREEN;
  st.screen = canvasTex(1920, 1080);
  st.screen.t.anisotropy = 4;
  st.screenMesh = plane(SC.w, SC.h, new T.MeshBasicMaterial({ map: st.screen.t, toneMapped: false }), SC.x + 0.02, SC.y, SC.z, Math.PI / 2);
  box(0.12, SC.h + 0.3, SC.w + 0.3, new T.MeshStandardMaterial({ color: '#0a0c12', roughness: 0.4, metalness: 0.5 }), SC.x - 0.09, SC.y, SC.z);
  const sg = new T.Mesh(new T.PlaneGeometry(SC.w + 5, SC.h + 3), new T.MeshBasicMaterial({ map: glow, color: '#3a6dff', transparent: true, opacity: 0.16, blending: T.AdditiveBlending, depthWrite: false }));
  sg.position.set(SC.x - 0.16, SC.y, SC.z); sg.rotation.y = Math.PI / 2; root.add(sg);
  st.crawl = canvasTex(4096, 96);
  st.crawl.t.wrapS = T.RepeatWrapping; st.crawl.t.repeat.x = 1;
  const crawlH = SC.h * 0.075;
  st.crawlMesh = plane(SC.w, crawlH, new T.MeshBasicMaterial({ map: st.crawl.t, toneMapped: false }), SC.x + 0.035, SC.y - SC.h / 2 + crawlH / 2, SC.z, Math.PI / 2);
  st.crawlRatio = (SC.w / crawlH) / (4096 / 96);
  const onair = canvasTex(512, 160); drawOnAir(onair.x, true); onair.t.needsUpdate = true;
  st.onair = onair;
  plane(1.5, 0.47, new T.MeshBasicMaterial({ map: onair.t, toneMapped: false }), EW - 0.03, DOOR.h + 0.55, 0, -Math.PI / 2);
  // the programme posters either side of the doorway, inside
  const post = canvasTex(512, 720); drawPoster(post.x); post.t.needsUpdate = true;
  plane(1.1, 1.55, new T.MeshBasicMaterial({ map: post.t }), EW - 0.03, 2.0, -2.4, -Math.PI / 2);
  const post2 = canvasTex(512, 720); drawPoster2(post2.x); post2.t.needsUpdate = true;
  plane(1.1, 1.55, new T.MeshBasicMaterial({ map: post2.t }), EW - 0.03, 2.0, 2.4, -Math.PI / 2);

  // ---- desk, riser, anchors ----
  const D = S.DESK;
  const deskTop = new T.MeshStandardMaterial({ color: '#eef0f4', roughness: 0.35 });
  const deskBody = new T.MeshStandardMaterial({ color: '#1d2f6f', roughness: 0.45, metalness: 0.2 });
  box(D.w, 0.06, D.len, deskTop, D.x, D.h, D.z);
  box(D.w * 0.85, D.h - 0.06, D.len - 0.1, deskBody, D.x - 0.04, (D.h - 0.06) / 2, D.z);
  st.desk = canvasTex(1536, 200);
  plane(D.len - 0.3, (D.h - 0.12) * 0.82, new T.MeshBasicMaterial({ map: st.desk.t, toneMapped: false }), D.x + D.w * 0.425 + 0.005, (D.h - 0.06) / 2, D.z, Math.PI / 2);
  const paper = new T.MeshStandardMaterial({ color: '#fbfbf7', roughness: 0.8 }), mug = new T.MeshStandardMaterial({ color: '#d6333d', roughness: 0.4 });
  for (const a of S.ANCHORS_L){
    const p = box(0.32, 0.012, 0.24, paper, D.x - 0.05, D.h + 0.036, a.z + 0.1); p.rotation.y = 0.15;
    const m = new T.Mesh(new T.CylinderGeometry(0.05, 0.045, 0.11, 16), mug); m.position.set(D.x + 0.2, D.h + 0.085, a.z - 0.42); root.add(m);
  }
  box(1.5, 0.32, D.len + 0.4, new T.MeshStandardMaterial({ color: '#111a3a', roughness: 0.6 }), D.x - 1.0, 0.16, D.z);
  st.anchors = S.ANCHORS.map(a => new G.Avatar({ name: a.name, color: a.color, x: a.x, z: a.z, r: a.r }));

  // ---- cameras ----
  const camMat = new T.MeshStandardMaterial({ color: '#2a2d33', roughness: 0.45, metalness: 0.6 });
  const black = new T.MeshStandardMaterial({ color: '#0d0e10', roughness: 0.3, metalness: 0.5 });
  for (const c of S.CAMERAS){
    const g = new T.Group(); g.position.set(c.x, 0, c.z); g.rotation.y = -Math.PI / 2 + c.a; root.add(g);
    for (let i = 0; i < 3; i++){
      const a = i / 3 * Math.PI * 2, leg = new T.Mesh(new T.CylinderGeometry(0.025, 0.025, 1.45, 8), camMat);
      leg.position.set(Math.cos(a) * 0.28, 0.7, Math.sin(a) * 0.28); leg.rotation.set(Math.sin(a) * 0.2, 0, -Math.cos(a) * 0.2); g.add(leg);
    }
    const head = new T.Mesh(new T.CylinderGeometry(0.06, 0.06, 0.2, 10), camMat); head.position.y = 1.45; g.add(head);
    const body = new T.Mesh(new T.BoxGeometry(0.34, 0.36, 0.62), camMat); body.position.set(0, 1.72, 0); g.add(body);
    const lens = new T.Mesh(new T.CylinderGeometry(0.12, 0.14, 0.34, 18), black); lens.rotation.x = Math.PI / 2; lens.position.set(0, 1.72, 0.46); g.add(lens);
    const hood = new T.Mesh(new T.BoxGeometry(0.4, 0.3, 0.08), black); hood.position.set(0, 1.72, 0.66); g.add(hood);
    const vf = new T.Mesh(new T.BoxGeometry(0.26, 0.18, 0.06), black); vf.position.set(0.05, 1.98, -0.28); g.add(vf);
    const tally = new T.Mesh(new T.SphereGeometry(0.035, 10, 8), new T.MeshBasicMaterial({ color: '#ff2a2a', toneMapped: false }));
    tally.position.set(0, 1.94, 0.2); g.add(tally); st.tally.push(tally);
  }

  // ---- price wall and chart-analysis wall, on the two side walls ----
  st.prices = canvasTex(1600, 900);
  plane(9, 5.06, new T.MeshBasicMaterial({ map: st.prices.t, toneMapped: false }), -9.5, 4.0, Sd.z0 + 0.1, 0);
  box(9.3, 5.36, 0.1, camMat, -9.5, 4.0, Sd.z0 + 0.02);
  st.chart = canvasTex(1600, 900);
  plane(9, 5.06, new T.MeshBasicMaterial({ map: st.chart.t, toneMapped: false }), -9.5, 4.0, Sd.z1 - 0.1, Math.PI);
  box(9.3, 5.36, 0.1, camMat, -9.5, 4.0, Sd.z1 - 0.02);
  parent = null;

  // ---- audience bean bags (world space: they are seats) ----
  const bags = buildBeanBags(scene, S.STUDIO_SEATS, '#2a1f5c');
  st.base = G.seats.length;
  bags.userData.seatBase = st.base;
  G.seats.push(...S.STUDIO_SEATS.map((s, i) => ({ x: s.x, z: s.z, bench: st.base + i, face: s.face })));
  G.studioSeatMesh = bags;

  // ---- the TV over the doorway in the main room: a live shot of the studio ----
  buildTV(root);

  G.extraFloors = floors;
  st.built = true;
}

// 준비중 mode: the same broadcast as the headline newsroom in the middle of the main room's curved screen wall: the
// screen with its 속보 crawl, the anchor desk on a riser with the two anchors and two studio cameras in front of it.
// The set is built in a frame at the screen's middle (x along, +z out)
function buildCorner(){
  const scene = G.scene, K = S.CORNER, SC = SCREENS, A = SC.sihwang, glow = glowTex();
  const w0 = S.cornerToWorld(0, 0), grp = new T.Group();
  grp.position.set(w0.x, 0, w0.z); grp.rotation.y = K.rotY; scene.add(grp);
  grp.updateMatrixWorld();
  parent = null;
  // the screen: the curved wall's left part
  const sw = A.w, sh = A.h, y0 = A.y0;
  st.screen = canvasTex(1920, 1080); st.screen.t.anisotropy = 4;
  const FULL = !!(G.FEATURES && G.FEATURES.cast);   // (w-cast's 3D hosts fill the screen behind it: the canvas is only the overlay)
  st.screenMesh = G.arcMesh(SC.r, A.a0, A.a1, y0, y0 + sh, new T.MeshBasicMaterial({ map: st.screen.t, toneMapped: false, transparent: FULL }));
  if (FULL){
    // the one-line 시세 row under the subtitles (its own small canvas: it flips at frame rate, the big one ticks once a second)
    st.flip = canvasTex(2048, 80); st.flip.t.anisotropy = 4;
    const R = FLIP_ROW, fa0 = A.a0 + (A.a1 - A.a0) * R.x / 1920, fa1 = A.a0 + (A.a1 - A.a0) * (R.x + R.w) / 1920;
    G.arcMesh(SC.r - 0.008, fa0, fa1, y0 + sh * (1 - (R.y + R.h) / 1080), y0 + sh * (1 - R.y / 1080),
      new T.MeshBasicMaterial({ map: st.flip.t, toneMapped: false, transparent: true }));
  }
  const gHalf = (sw / 2 + 1.6) / SC.r, gMid = (A.a0 + A.a1) / 2;
  G.arcMesh(SC.r + 0.2, gMid - gHalf, gMid + gHalf, 0.05, Math.min(12.6, y0 + sh + 2.2),
    new T.MeshBasicMaterial({ map: glow, color: '#3a6dff', transparent: true, opacity: 0.16, blending: T.AdditiveBlending, depthWrite: false }));
  st.crawl = canvasTex(4096, 96); st.crawl.t.wrapS = T.RepeatWrapping;
  const crawlH = sh * 0.075;
  G.arcMesh(SC.r - 0.015, A.a0, A.a1, y0, y0 + crawlH, new T.MeshBasicMaterial({ map: st.crawl.t, toneMapped: false }));
  st.crawlRatio = (sw / crawlH) / (4096 / 96);
  parent = grp;
  // (no sign over it: the screen's own top bar says LIVE, and the wall band runs just above)
  // a round blue set floor, the desk, the riser and the anchors (facing the room, +z)
  const D = K.desk;
  const setDisk = new T.Mesh(new T.CircleGeometry(4.6, 64, 0, Math.PI).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ color: '#16295e', roughness: 0.35, metalness: 0.2 }));
  setDisk.rotation.y = Math.PI; setDisk.position.set(0, 0.008, 0.5); grp.add(setDisk);
  const ring = new T.Mesh(new T.RingGeometry(4.55, 4.7, 72, 1, 0, Math.PI).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: '#4c7dff', toneMapped: false }));
  ring.rotation.y = Math.PI; ring.position.set(0, 0.01, 0.5); grp.add(ring);
  box(D.len + 0.4, 0.32, 1.4, new T.MeshStandardMaterial({ color: '#111a3a', roughness: 0.6 }), 0, 0.16, K.anchorsDz);
  box(D.len, 0.06, D.w, new T.MeshStandardMaterial({ color: '#eef0f4', roughness: 0.35 }), 0, D.h, D.dz);
  box(D.len - 0.1, D.h - 0.06, D.w * 0.85, new T.MeshStandardMaterial({ color: '#1d2f6f', roughness: 0.45, metalness: 0.2 }), 0, (D.h - 0.06) / 2, D.dz - 0.04);
  st.desk = canvasTex(1536, 200);
  plane(D.len - 0.3, (D.h - 0.12) * 0.82, new T.MeshBasicMaterial({ map: st.desk.t, toneMapped: false }), 0, (D.h - 0.06) / 2, D.dz + D.w * 0.425 + 0.005);
  const paper = new T.MeshStandardMaterial({ color: '#fbfbf7', roughness: 0.8 }), mug = new T.MeshStandardMaterial({ color: '#d6333d', roughness: 0.4 });
  const ax = [-1.3, 1.3];
  ax.forEach(x => {
    const pp = box(0.24, 0.012, 0.32, paper, x + 0.1, D.h + 0.036, D.dz - 0.05); pp.rotation.y = 0.15;
    const m = new T.Mesh(new T.CylinderGeometry(0.05, 0.045, 0.11, 16), mug); m.position.set(x - 0.42, D.h + 0.085, D.dz + 0.2); grp.add(m);
  });
  st.anchors = S.ANCHORS_L.map((a, i) => { const w = S.cornerToWorld(ax[i], K.anchorsDz); return new G.Avatar({ name: a.name, color: a.color, look: a.look, x: w.x, z: w.z, r: K.rotY }); });
  // two studio cameras facing the desk
  const camMat = new T.MeshStandardMaterial({ color: '#2a2d33', roughness: 0.45, metalness: 0.6 });
  const black = new T.MeshStandardMaterial({ color: '#0d0e10', roughness: 0.3, metalness: 0.5 });
  for (const c of K.cams){
    const g = new T.Group(); g.position.set(c.dx, 0, c.dz); g.rotation.y = Math.PI + c.a; grp.add(g);
    for (let i = 0; i < 3; i++){
      const a = i / 3 * Math.PI * 2, leg = new T.Mesh(new T.CylinderGeometry(0.025, 0.025, 1.45, 8), camMat);
      leg.position.set(Math.cos(a) * 0.28, 0.7, Math.sin(a) * 0.28); leg.rotation.set(Math.sin(a) * 0.2, 0, -Math.cos(a) * 0.2); g.add(leg);
    }
    const body = new T.Mesh(new T.BoxGeometry(0.34, 0.36, 0.62), camMat); body.position.set(0, 1.72, 0); g.add(body);
    const lens = new T.Mesh(new T.CylinderGeometry(0.12, 0.14, 0.34, 18), black); lens.rotation.x = Math.PI / 2; lens.position.set(0, 1.72, 0.46); g.add(lens);
    const vf = new T.Mesh(new T.BoxGeometry(0.26, 0.18, 0.06), black); vf.position.set(0.05, 1.98, -0.28); g.add(vf);
    const tally = new T.Mesh(new T.SphereGeometry(0.035, 10, 8), new T.MeshBasicMaterial({ color: '#ff2a2a', toneMapped: false }));
    tally.position.set(0, 1.94, 0.2); g.add(tally); st.tally.push(tally);
  }
  // a key light on the desk
  const key = new T.SpotLight(0xfff0dc, 1.3, 16, 0.5, 0.5, 1.2); key.position.set(0, 8.5, 7); key.target.position.set(0, 1.2, D.dz); grp.add(key, key.target);
  parent = null;
  // (the price / chart pages have no board of their own here: the newsroom's 지금 시세 panel and the side screens show them)
  G.extraFloors = G.extraFloors || [];   // (the lounge terraces are already in it)
  st.built = true;
}

function buildTV(root){
  const scene = G.scene, W = 3.2, H = 1.8, x = S.DOOR_X, y = 6.35, z = S.MAIN.z0 + 0.08;
  st.rt = new T.WebGLRenderTarget(768, 432, { minFilter: T.LinearFilter, magFilter: T.LinearFilter });
  st.rt.texture.encoding = T.sRGBEncoding;
  const frame = new T.Mesh(new T.BoxGeometry(W + 0.22, H + 0.22, 0.12), new T.MeshStandardMaterial({ color: '#0b0d12', roughness: 0.35, metalness: 0.6 }));
  frame.position.set(x, y, z); scene.add(frame);
  st.tv = new T.Mesh(new T.PlaneGeometry(W, H), new T.MeshBasicMaterial({ map: st.rt.texture, toneMapped: false }));
  st.tv.position.set(x, y, z + 0.065); scene.add(st.tv);
  // a strip under it: LIVE · 시황룸 중계
  const lab = canvasTex(1024, 96), lx = lab.x;
  const drawLab = () => {
    lx.fillStyle = '#0b1430'; lx.fillRect(0, 0, 1024, 96);
    lx.fillStyle = C.red; lx.fillRect(0, 0, 190, 96);
    lx.fillStyle = '#fff'; lx.font = font(700, 54); lx.textAlign = 'center'; lx.textBaseline = 'middle'; lx.fillText('LIVE', 95, 50);
    lx.textAlign = 'left'; lx.font = font(700, 50); lx.fillText('시황룸 생중계', 220, 50);
    lx.fillStyle = C.gold; lx.font = font(600, 36); lx.textAlign = 'right'; lx.fillText('들어오세요 ↓', 1000, 50);
    lab.t.needsUpdate = true;
  };
  drawLab(); st.drawTvLabel = drawLab;
  const strip = new T.Mesh(new T.PlaneGeometry(W + 0.22, (W + 0.22) * 96 / 1024), new T.MeshBasicMaterial({ map: lab.t, toneMapped: false }));
  strip.position.set(x, y - H / 2 - 0.11 - (W + 0.22) * 48 / 1024, z + 0.07); scene.add(strip);
  // the camera that feeds it, in the studio (the shot from behind the audience)
  const c = S.TV_CAM, from = S.toWorld(c.from.x, c.from.z), to = S.toWorld(c.to.x, c.to.z);
  st.tvCam = new T.PerspectiveCamera(c.fov, 16 / 9, 0.1, 80);
  st.tvCam.position.set(from.x, c.from.y, from.z); st.tvCam.lookAt(to.x, c.to.y, to.z);
  st.tvCam.updateMatrixWorld();
  st.tvFrustum = new T.Frustum(); st.tvM = new T.Matrix4(); st.tvN = 0;
}
// render the studio into the TV's texture, every other frame, only when the TV is on screen from the main room
function feedTV(){
  if (!st.tv) return;
  const cam = G.camera;
  cam.updateMatrixWorld();
  st.tvM.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
  st.tvFrustum.setFromProjectionMatrix(st.tvM);
  if (!st.tvFrustum.intersectsObject(st.tv)) return;
  if ((st.tvN = (st.tvN + 1) % 2)) return;
  const r = G.renderer, prev = r.getRenderTarget();
  r.setRenderTarget(st.rt); r.render(G.scene, st.tvCam); r.setRenderTarget(prev);
}

function drawOnAir(x, lit){
  x.fillStyle = '#1a0b0d'; x.fillRect(0, 0, 512, 160);
  x.fillStyle = lit ? '#ff2b3a' : '#5a1c22'; x.beginPath(); x.roundRect ? x.roundRect(10, 10, 492, 140, 24) : x.rect(10, 10, 492, 140); x.fill();
  x.fillStyle = lit ? '#fff4f4' : '#c99'; x.font = font(700, 92); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('ON AIR', 256, 84);
}
function drawPoster(x){
  x.fillStyle = C.navy; x.fillRect(0, 0, 512, 720);
  x.fillStyle = C.blue; x.fillRect(0, 0, 512, 120);
  x.fillStyle = '#fff'; x.font = font(700, 52); x.textAlign = 'left'; x.textBaseline = 'middle'; x.fillText(G.BRAND + ' 시황룸', 32, 62);
  x.font = font(600, 30); x.fillStyle = C.gold; x.fillText('평일 편성표', 32, 170);
  [['06:00', '새벽 미장 정리'], ['08:00', '장 전 브리핑'], ['09:00', '개장 30분'], ['09:30', '장중 순환'], ['14:30', '마감 1시간'], ['15:30', '마감 리뷰'], ['17:00', '애프터 & 환율'], ['20:00', '미장 프리뷰'], ['밤', '미장 라이브 · 심야']].forEach(([t, n], i) => {
    const y = 226 + i * 50;
    x.fillStyle = C.red; x.fillRect(32, y - 18, 6, 36);
    x.fillStyle = C.gold; x.font = font(600, 26); x.fillText(t, 52, y);
    x.fillStyle = '#fff'; x.font = font(700, 30); x.fillText(n, 150, y);
  });
  x.fillStyle = C.muted; x.font = font(500, 22); x.fillText('개미 앵커가 진행 · 투자 조언 아님', 32, 690);
}
function drawPoster2(x){
  const g = x.createLinearGradient(0, 0, 0, 720); g.addColorStop(0, '#2b0e18'); g.addColorStop(1, '#0b1430');
  x.fillStyle = g; x.fillRect(0, 0, 512, 720);
  x.fillStyle = '#ff4d57'; x.font = font(700, 120); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('▲', 256, 200);
  x.fillStyle = '#fff'; x.font = font(700, 54); x.fillText('오늘도', 256, 360); x.fillText('원칙 있는 투자', 256, 430);
  x.fillStyle = C.gold; x.font = font(600, 30); x.fillText('분할 · 손절 · 기록', 256, 520);
  x.fillStyle = C.muted; x.font = font(500, 22); x.fillText(G.BRAND + ' 시황룸', 256, 670);
}

/* ================================================================================================================
   drawing the program
   ================================================================================================================ */
function wrap(x, text, max){
  const out = []; let line = '';
  for (const word of text.split(' ')){
    const t = line ? line + ' ' + word : word;
    if (x.measureText(t).width > max && line){ out.push(line); line = word; } else line = t;
  }
  if (line) out.push(line);
  // a very long word still has to fit
  return out.flatMap(l => { if (x.measureText(l).width <= max) return [l]; const parts = []; let cur = ''; for (const ch of l){ if (x.measureText(cur + ch).width > max){ parts.push(cur); cur = ch; } else cur += ch; } if (cur) parts.push(cur); return parts; });
}
function rrect(x, X, Y, W, H, R){ x.beginPath(); x.moveTo(X + R, Y); x.arcTo(X + W, Y, X + W, Y + H, R); x.arcTo(X + W, Y + H, X, Y + H, R); x.arcTo(X, Y + H, X, Y, R); x.arcTo(X, Y, X + W, Y, R); x.closePath(); }
// the full-screen look (3D hosts behind): top bar, the 듣기 button, the subtitles, a small footer. The rest is see-through
const FLIP_ROW = { x: 48, y: 870, w: 1824, h: 72 };
// 차트 분석: the candles (the 제작국 sends the last 40) with the 5 · 20 moving averages, on the left of the screen
function drawTaChart(x, ch){
  const X = 48, Y = 186, Wc = 620, Hc = 470, pad = 22, top = Y + 66, bot = Y + Hc - 40, cw = Wc - pad * 2;
  x.fillStyle = 'rgba(6,10,26,.88)'; rrect(x, X, Y, Wc, Hc, 18); x.fill();
  x.textAlign = 'left'; x.textBaseline = 'middle'; x.fillStyle = '#fff'; x.font = font(700, 32); x.fillText(ch.title, X + pad, Y + 34);
  if (ch.rsi != null){ x.textAlign = 'right'; x.font = font(600, 24); x.fillStyle = ch.rsi >= 70 ? '#ff6b6b' : ch.rsi <= 30 ? '#6aa0ff' : C.muted; x.fillText(`RSI ${ch.rsi}`, X + Wc - pad, Y + 34); }
  const c = ch.c || [], all = [...c.flatMap(k => [k[1], k[2]]), ...(ch.ma5 || []), ...(ch.ma20 || [])].filter(v => v != null);
  if (!c.length || !all.length) return;
  const hi = Math.max(...all), lo = Math.min(...all), yv = v => bot - (v - lo) / ((hi - lo) || 1) * (bot - top), step = cw / c.length, bw = Math.max(3, step * 0.62);
  x.strokeStyle = 'rgba(255,255,255,.08)'; x.lineWidth = 1;
  for (let i = 0; i <= 3; i++){ const yy = top + (bot - top) * i / 3; x.beginPath(); x.moveTo(X + pad, yy); x.lineTo(X + Wc - pad, yy); x.stroke(); }
  c.forEach((k, i) => {
    const [o, h, l, cl] = k, up = cl >= o, cx = X + pad + step * (i + 0.5);
    x.strokeStyle = x.fillStyle = up ? '#e5372c' : '#3b7bff';
    x.beginPath(); x.moveTo(cx, yv(h)); x.lineTo(cx, yv(l)); x.stroke();
    const y1 = yv(Math.max(o, cl)), y2 = yv(Math.min(o, cl)); x.fillRect(cx - bw / 2, y1, bw, Math.max(2, y2 - y1));
  });
  const line = (arr, col) => { x.strokeStyle = col; x.lineWidth = 3; x.beginPath(); let on = false; (arr || []).forEach((v, i) => { if (v == null){ on = false; return; } const px = X + pad + step * (i + 0.5), py = yv(v); if (on) x.lineTo(px, py); else { x.moveTo(px, py); on = true; } }); x.stroke(); x.lineWidth = 1; };
  line(ch.ma5, '#f0c94a'); line(ch.ma20, '#c58bff');
  x.textAlign = 'left'; x.font = font(600, 22);
  x.fillStyle = '#f0c94a'; x.fillText('— 5' + (ch.unit === '일봉' ? '일' : '봉') + '선', X + pad, Y + Hc - 18);
  x.fillStyle = '#c58bff'; x.fillText('— 20' + (ch.unit === '일봉' ? '일' : '봉') + '선', X + pad + 130, Y + Hc - 18);
  x.fillStyle = C.muted; x.textAlign = 'right'; x.fillText(`${Math.round(hi).toLocaleString()} · ${Math.round(lo).toLocaleString()}`, X + Wc - pad, Y + Hc - 18);
}
// where the 사회 · 엔터 material comes from (on screen while those corners play)
function drawSource(x, key){
  const t = key === 'society' ? '출처: 정책브리핑 (각 부처 보도자료)' : key === 'ent' ? '검색어: Google 트렌드 · 박스오피스: 영화진흥위원회' : key === 'chart' ? '차트 지표는 참고용 · 매매 신호 아님' : key === 'learn' ? '개미 101 · 기초 학습 · 투자 권유 아님' : '';
  if (!t) return;
  x.font = font(600, 24); x.textAlign = 'right'; x.textBaseline = 'middle'; const w = x.measureText(t).width + 28;
  x.fillStyle = 'rgba(6,10,26,.72)'; x.fillRect(1872 - w, 124, w, 40); x.fillStyle = C.muted; x.fillText(t, 1858, 145); x.textAlign = 'left';
}
// the number a line is about (the 제작국 picks it from the facts): a card on the right while that line plays, until the next one
function drawCard(x, now){
  const b = prog.beat;
  if (!b || !b.cards || !b.cards.length || prog.brk) return;
  let c = null; for (const k of b.cards) if (k.line <= prog.beatIdx) c = k;
  if (!c) return;
  const X = 48, Y = 192, Wc = 430, Hc = 186, up = c.dir > 0, dn = c.dir < 0;   // (left: the hosts stand centre and right in the two-shot)
  x.fillStyle = 'rgba(6,10,26,.86)'; rrect(x, X, Y, Wc, Hc, 18); x.fill();
  x.fillStyle = up ? '#e5372c' : dn ? '#3b7bff' : '#8a93a8'; x.fillRect(X, Y + 18, 8, Hc - 36);
  x.textAlign = 'left'; x.textBaseline = 'middle';
  x.fillStyle = C.muted; x.font = font(600, 30); x.fillText(c.label, X + 34, Y + 44);
  x.fillStyle = '#fff'; let fs = 64; x.font = font(700, fs); while (x.measureText(c.value).width > Wc - 60 && fs > 36){ fs -= 4; x.font = font(700, fs); }
  x.fillText(c.value, X + 34, Y + 106);
  if (c.delta){ x.fillStyle = up ? '#ff5a5f' : dn ? '#6aa0ff' : C.muted; x.font = font(700, 30); x.fillText(c.delta, X + 34, Y + 154); }
}
function drawScreenFull(now){
  const { x } = st.screen, W = 1920, H = 1080, seg = prog.brk ? { title: '속보' } : prog.beat ? { title: prog.beat.seg.title, block: prog.beat.seg.block } : curSeg();
  x.clearRect(0, 0, W, H);
  const shade = x.createLinearGradient(0, 0, 0, 170); shade.addColorStop(0, 'rgba(4,8,22,.7)'); shade.addColorStop(1, 'rgba(4,8,22,0)');
  x.fillStyle = shade; x.fillRect(0, 0, W, 170);
  x.fillStyle = C.blue; x.fillRect(48, 36, 290, 78);
  x.fillStyle = '#fff'; x.font = font(700, 46); x.textAlign = 'left'; x.textBaseline = 'middle'; x.fillText(G.BRAND, 68, 76);
  const k = kst(now), clock = `${String(k.h).padStart(2, '0')}:${String(k.m).padStart(2, '0')}:${String(k.s).padStart(2, '0')} KST`;
  x.font = font(700, 44);
  const cw = x.measureText(clock).width + 48, lw = 150, segW = x.measureText(seg.title).width + 56;
  let rx = W - 48 - cw;
  x.fillStyle = C.cream; x.fillRect(rx, 36, cw, 78); x.fillStyle = '#16181d'; x.textAlign = 'center'; x.fillText(clock, rx + cw / 2, 77);
  rx -= lw; x.fillStyle = C.red; x.fillRect(rx, 36, lw, 78); x.fillStyle = '#fff'; x.fillText('LIVE', rx + lw / 2, 77);
  rx -= segW; x.fillStyle = prog.brk ? (Math.floor(now / 1000) % 2 ? '#e5372c' : '#a8261a') : '#c4501f'; x.fillRect(rx, 36, segW, 78); x.fillStyle = '#fff'; x.fillText(seg.title, rx + segW / 2, 77);
  drawListen(x);
  const blockName = prog.brk ? '' : seg.block || (prog.beat ? '' : curSeg().block);
  if (blockName){ x.font = font(600, 30); x.textAlign = 'left'; const bw = x.measureText(blockName).width + 36; x.fillStyle = 'rgba(6,10,26,.72)'; x.fillRect(48, 124, bw, 48); x.fillStyle = C.gold; x.fillText(blockName, 66, 149); }
  if (prog.beat && prog.beat.chart && !prog.brk) drawTaChart(x, prog.beat.chart); else drawCard(x, now);
  drawSource(x, prog.beat && !prog.brk ? prog.beat.seg.key : '');
  // the subtitles: who is talking, what they say, and the next corner's countdown
  const ly = 690, lh = 170;
  x.fillStyle = 'rgba(6,10,26,.84)'; x.fillRect(48, ly, W - 96, lh);
  x.fillStyle = C.red; x.fillRect(48, ly, 12, lh);
  const sp = S.ANCHORS[prog.speaker] || S.ANCHORS[0];
  x.textAlign = 'left'; x.fillStyle = C.gold; x.font = font(700, 32); x.fillText(sp.name, 90, ly + 40);
  const cs = curSeg(), segLeft = Math.max(0, cs.end - now), mm = Math.floor(segLeft / 60000), ss = Math.floor(segLeft / 1000) % 60;
  x.textAlign = 'right'; x.fillStyle = C.muted; x.font = font(600, 28);
  x.fillText(prog.beat ? `AI 생방송${prog.beat.next ? ' · 다음 코너 ' + prog.beat.next : ''}` : `다음 코너 ${cs.next} · ${mm}:${String(ss).padStart(2, '0')}`, W - 90, ly + 40); x.textAlign = 'left';
  x.fillStyle = '#fff'; x.font = font(600, 44);
  wrap(x, prog.text || '…', W - 200).slice(0, 2).forEach((l, i) => x.fillText(l, 90, ly + 96 + i * 54));
  // a dark band under the subtitles for the 시세 row and the footer (the crawl sits right below it)
  x.fillStyle = 'rgba(4,8,22,.94)'; x.fillRect(0, ly + lh + 2, W, 1000 - ly - lh - 2);
  x.fillStyle = C.muted; x.font = font(500, 22); x.textAlign = 'right';
  x.fillText(`${G.BRAND} · AI 진행자 · 음성 Supertonic · 시세·공개 데이터 기반 · 투자 조언 아님`, W - 60, 975);
  st.screen.t.needsUpdate = true;
}
// the 시세 row: a 지금 시세 tag and three slots; every 4 s the slots flip, one after another, to the next three
const FLIP_MS = 4000, FLIP_T = 420, FLIP_GAP = 130, FLIP_N = 3;
function flipItems(mk){
  const M = G.M || {}, idx = (M.krx && M.krx.idx) || {}, ind = (M.mkt && M.mkt.ind) || {};
  const out = [
    ['삼성전자', mk.sm && mk.sm.v.p != null ? fmt(mk.sm.v.p) + '원' : null, mk.sm && mk.sm.v.pct],
    ['SK하이닉스', mk.hy && mk.hy.v.p != null ? fmt(mk.hy.v.p) + '원' : null, mk.hy && mk.hy.v.pct],
    ['코스피', mk.kp ? fmt(mk.kp.v, 2) : null, mk.kp && mk.kp.pct],
    ['코스닥', idx.KOSDAQ ? fmt(idx.KOSDAQ.v, 2) : null, idx.KOSDAQ && idx.KOSDAQ.pct],
    ['원·달러', mk.fx ? fmt(mk.fx.v, 1) + '원' : null, mk.fx && mk.fx.pct],
    ['SOXL', mk.sx && mk.sx.v.p != null ? '$' + fmt(mk.sx.v.p, 2) : null, mk.sx && mk.sx.v.pct],
    ['나스닥100', ind.XYZ100 ? fmt(ind.XYZ100.px, 2) : null, ind.XYZ100 && ind.XYZ100.pct],
    ['비트코인', mk.btc ? '$' + fmt(mk.btc.v) : null, mk.btc && mk.btc.pct],
  ];
  return out.filter(r => r[1] != null);
}
function drawFlip(now){
  if (!st.flip) return false;
  const { x } = st.flip, W = 2048, H = 80, items = st.flipItems || [];
  x.clearRect(0, 0, W, H);
  x.fillStyle = C.gold; x.fillRect(0, 0, 230, H);
  x.fillStyle = '#16181d'; x.font = font(700, 34); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('지금 시세', 115, H / 2 + 1);
  const n = items.length, gi = Math.floor(now / FLIP_MS), t = now - gi * FLIP_MS, sw = (W - 246) / FLIP_N;
  let busy = false;
  for (let i = 0; i < FLIP_N; i++){
    const sx = 246 + i * sw, p = (t - i * FLIP_GAP) / FLIP_T;
    x.fillStyle = 'rgba(6,10,26,.9)'; x.fillRect(sx, 0, sw - 12, H);
    if (!n) continue;
    const cur = items[(gi * FLIP_N + i) % n], old = items[((gi - 1) * FLIP_N + i + n * 4) % n];
    let it = cur, s = 1;
    if (p >= 0 && p < 1){ busy = true; if (p < 0.5){ it = old; s = 1 - p * 2; } else s = p * 2 - 1; }
    else if (p < 0){ busy = true; it = old; }
    x.save(); x.translate(0, H / 2); x.scale(1, Math.max(0.02, s)); x.translate(0, -H / 2);
    const [name, v, pc] = it;
    x.textAlign = 'left'; x.fillStyle = C.text; x.font = font(600, 32); x.fillText(name, sx + 26, H / 2 + 1);
    x.textAlign = 'right'; x.fillStyle = dirC(pc); x.font = font(700, 30); x.fillText(pc == null ? '' : `${arrow(pc)}${fmt(Math.abs(pc), 2)}%`, sx + sw - 38, H / 2 + 1);
    x.fillStyle = '#fff'; x.font = font(700, 36); x.fillText(v, sx + sw - 190, H / 2 + 1);
    x.restore();
    if (p >= 0 && p < 1){ x.fillStyle = 'rgba(0,0,0,.55)'; x.fillRect(sx, H / 2 - 1, sw - 12, 2); }   // (the split-flap seam)
  }
  st.flip.t.needsUpdate = true;
  return busy;
}
function drawScreen(now){
  if (G.CAST_FULL) return drawScreenFull(now);
  const { x } = st.screen, W = 1920, H = 1080, seg = curSeg(), mk = prog.mk || readMarket();
  // background: deep navy with a soft grid and a light from the top
  const bg = x.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#0d1838'); bg.addColorStop(1, '#070c1d');
  x.fillStyle = bg; x.fillRect(0, 0, W, H);
  x.strokeStyle = 'rgba(90,120,220,.08)'; x.lineWidth = 2;
  for (let i = 0; i < W; i += 80){ x.beginPath(); x.moveTo(i, 0); x.lineTo(i, H); x.stroke(); }
  for (let j = 0; j < H; j += 80){ x.beginPath(); x.moveTo(0, j); x.lineTo(W, j); x.stroke(); }
  // top bar: logo · segment · LIVE · clock
  x.fillStyle = C.blue; x.fillRect(48, 36, 290, 78);
  x.fillStyle = '#fff'; x.font = font(700, 46); x.textAlign = 'left'; x.textBaseline = 'middle'; x.fillText(G.BRAND, 68, 76);
  x.fillStyle = C.text; x.font = font(600, 40); x.fillText('뉴스룸', 356, 76);
  const k = kst(now), clock = `${String(k.h).padStart(2, '0')}:${String(k.m).padStart(2, '0')}:${String(k.s).padStart(2, '0')} KST`;
  x.font = font(700, 44);
  const cw = x.measureText(clock).width + 48, lw = 150, segW = x.measureText(seg.title).width + 56;
  let rx = W - 48 - cw;
  x.fillStyle = C.cream; x.fillRect(rx, 36, cw, 78); x.fillStyle = '#16181d'; x.textAlign = 'center'; x.fillText(clock, rx + cw / 2, 77);
  rx -= lw; x.fillStyle = C.red; x.fillRect(rx, 36, lw, 78); x.fillStyle = '#fff'; x.fillText('LIVE', rx + lw / 2, 77);
  rx -= segW; x.fillStyle = '#c4501f'; x.fillRect(rx, 36, segW, 78); x.fillStyle = '#fff'; x.fillText(seg.title, rx + segW / 2, 77);
  // the 듣기 button (tap it on the screen to hear the anchors; again to stop)
  drawListen(x);
  // right: prices panel
  const px = 1380, py = 150, pw = 492, ph = 500;
  x.fillStyle = 'rgba(5,9,22,.82)'; x.fillRect(px, py, pw, ph); x.strokeStyle = 'rgba(120,150,255,.25)'; x.strokeRect(px + 1, py + 1, pw - 2, ph - 2);
  x.textAlign = 'left'; x.fillStyle = C.gold; x.font = font(600, 28); x.fillText('지금 시세', px + 26, py + 38);
  const rows = [
    ['삼성전자', mk.sm && mk.sm.v.p != null ? fmt(mk.sm.v.p) + '원' : '–', mk.sm && mk.sm.v.pct],
    ['SK하이닉스', mk.hy && mk.hy.v.p != null ? fmt(mk.hy.v.p) + '원' : '–', mk.hy && mk.hy.v.pct],
    ['SOXL', mk.sx && mk.sx.v.p != null ? '$' + fmt(mk.sx.v.p, 2) : '–', mk.sx && mk.sx.v.pct],
    ['코스피', mk.kp ? fmt(mk.kp.v, 2) : '–', mk.kp && mk.kp.pct],
    ['원·달러', mk.fx ? fmt(mk.fx.v, 1) + '원' : '–', mk.fx && mk.fx.pct],
    ['비트코인', mk.btc ? '$' + fmt(mk.btc.v) : '–', mk.btc && mk.btc.pct],
  ];
  rows.forEach(([n, v, p], i) => {
    const y = py + 92 + i * 66;
    x.fillStyle = C.text; x.font = font(600, 26); x.textAlign = 'left'; x.fillText(n, px + 22, y);
    x.font = font(700, 30); x.textAlign = 'right'; x.fillText(v, px + pw - 128, y);
    x.fillStyle = dirC(p); x.font = font(700, 25); x.fillText(p == null ? '' : `${arrow(p)}${fmt(Math.abs(p), 2)}%`, px + pw - 18, y);
  });
  x.fillStyle = C.muted; x.font = font(500, 20); x.textAlign = 'left'; x.fillText('해외 추종 상품 가격 기반 · 원화 환산 추정', px + 26, py + ph - 24);
  // left: the room's chat
  const cx = 48, cy = 150, cW = 470, cH = 500;
  x.fillStyle = 'rgba(5,9,22,.72)'; x.fillRect(cx, cy, cW, cH); x.strokeStyle = 'rgba(120,150,255,.2)'; x.strokeRect(cx + 1, cy + 1, cW - 2, cH - 2);
  x.fillStyle = C.gold; x.font = font(600, 28); x.fillText('객장 채팅', cx + 24, cy + 38);
  x.fillStyle = C.muted; x.font = font(500, 22); x.textAlign = 'right'; x.fillText(`${mk.count}명 시청 중`, cx + cW - 22, cy + 38); x.textAlign = 'left';
  const chats = recentChat().slice(-6);
  chats.forEach((c, i) => {
    const y = cy + 92 + i * 64;
    x.fillStyle = '#8fb0ff'; x.font = font(700, 24); const who = c.who.length > 9 ? c.who.slice(0, 9) + '…' : c.who; x.fillText(who, cx + 24, y);
    x.fillStyle = C.text; x.font = font(500, 26); const m = c.msg.length > 17 ? c.msg.slice(0, 17) + '…' : c.msg; x.fillText(m, cx + 24, y + 30);
  });
  // center: the 3D hosts (w-cast draws them over this box: just a frame and a LIVE tag here), or the segment card
  const mx = 560, mw = 780, CR = G.CAST_RECT;
  const segLeft = Math.max(0, seg.end - now), mm = Math.floor(segLeft / 60000), ss = Math.floor(segLeft / 1000) % 60;
  if (CR){
    x.fillStyle = '#4c7dff'; x.fillRect(CR.x - 6, CR.y - 6, CR.w + 12, CR.h + 12);
    x.fillStyle = '#081028'; x.fillRect(CR.x, CR.y, CR.w, CR.h);
  } else {
  x.textAlign = 'center';
  x.fillStyle = C.gold; x.font = font(600, 30);
  x.fillText(`다음 코너까지 ${mm}:${String(ss).padStart(2, '0')}`, mx + mw / 2, 196);
  x.fillStyle = '#fff'; x.font = font(700, 92); x.fillText(seg.title, mx + mw / 2, 290);
  x.fillStyle = C.muted; x.font = font(500, 30); x.fillText(seg.sub, mx + mw / 2, 362);
  x.fillStyle = '#8fb0ff'; x.font = font(600, 28); x.fillText(`진행 ${S.ANCHORS_L[0].name} · ${S.ANCHORS_L[1].name}`, mx + mw / 2, 412);
  // the next segments
  for (let i = 1; i <= 3; i++){
    const t0 = seg.end + (i - 1) * SEG_MS, sx = segAt(t0 + 1000), kk = kst(sx.start);
    const y = 478 + (i - 1) * 54;
    x.fillStyle = 'rgba(255,255,255,.06)'; x.fillRect(mx + 120, y - 26, mw - 240, 46);
    x.textAlign = 'left'; x.fillStyle = C.gold; x.font = font(600, 26); x.fillText(`${String(kk.h).padStart(2, '0')}:${String(kk.m).padStart(2, '0')}`, mx + 140, y);
    x.fillStyle = C.text; x.font = font(600, 28); x.fillText(sx.title, mx + 240, y);
  }
  }
  // lower third: who is talking and the subtitle
  const ly = 676, lh = 190;
  x.fillStyle = 'rgba(8,12,30,.92)'; x.fillRect(48, ly, W - 96, lh);
  x.fillStyle = C.red; x.fillRect(48, ly, 12, lh);
  const sp = S.ANCHORS[prog.speaker] || S.ANCHORS[0];
  x.textAlign = 'left'; x.fillStyle = C.gold; x.font = font(700, 32); x.fillText(sp.name, 90, ly + 44);
  if (CR){   // (the segment card's countdown, now that the hosts fill the middle)
    x.textAlign = 'right'; x.fillStyle = C.muted; x.font = font(600, 28);
    x.fillText(`다음 코너 ${seg.next} · ${mm}:${String(ss).padStart(2, '0')}`, W - 90, ly + 44); x.textAlign = 'left';
  }
  x.fillStyle = '#fff'; x.font = font(600, 44);
  const lines = wrap(x, prog.text || '…', W - 200).slice(0, 2);
  lines.forEach((l, i) => x.fillText(l, 90, ly + 104 + i * 58));
  // below the subtitles (behind the anchors): a soft city skyline and the logo
  x.fillStyle = 'rgba(70,100,200,.16)';
  for (let i = 0, bx = 40; bx < W - 40; i++){ const bw2 = 60 + (i * 37) % 70, bh = 50 + (i * 53) % 110; x.fillRect(bx, 985 - bh, bw2, bh); bx += bw2 + 10; }
  x.fillStyle = 'rgba(255,255,255,.05)'; x.font = font(700, 120); x.textAlign = 'center'; x.fillText(G.BRAND, W / 2, 930);
  // footer line
  x.fillStyle = C.muted; x.font = font(500, 22); x.textAlign = 'right';
  x.fillText(`${G.BRAND} · AI 진행자 · 음성 Supertonic · 시세·공개 데이터 기반 · 투자 조언 아님`, W - 48, 978);
  st.screen.t.needsUpdate = true;
}
const LISTEN = { x: 520, y: 36, w: 300, h: 80 };   // where the 듣기 button sits on the 1920×1080 screen
function drawListen(x){
  const on = st.voice.on, b = LISTEN;
  rrect(x, b.x, b.y, b.w, b.h, 18);
  x.fillStyle = on ? '#1f9a52' : '#f2c94c'; x.fill();
  x.lineWidth = 4; x.strokeStyle = 'rgba(255,255,255,.85)'; x.stroke();
  // a speaker, with waves when on, crossed out when off
  const ix = b.x + 46, iy = b.y + b.h / 2, col = on ? '#fff' : '#1d1604';
  x.fillStyle = col; x.strokeStyle = col; x.lineWidth = 5; x.lineCap = 'round';
  x.beginPath(); x.moveTo(ix - 18, iy - 10); x.lineTo(ix - 6, iy - 10); x.lineTo(ix + 8, iy - 22); x.lineTo(ix + 8, iy + 22); x.lineTo(ix - 6, iy + 10); x.lineTo(ix - 18, iy + 10); x.closePath(); x.fill();
  if (on){ x.beginPath(); x.arc(ix + 12, iy, 12, -0.9, 0.9); x.stroke(); x.beginPath(); x.arc(ix + 12, iy, 22, -0.9, 0.9); x.stroke(); }
  else { x.beginPath(); x.moveTo(ix + 18, iy - 10); x.lineTo(ix + 34, iy + 10); x.moveTo(ix + 34, iy - 10); x.lineTo(ix + 18, iy + 10); x.stroke(); }
  x.fillStyle = col; x.font = font(700, 40); x.textAlign = 'left'; x.textBaseline = 'middle';
  x.fillText(on ? '소리 끄기' : '듣기', b.x + 100, iy + 2);
  x.textBaseline = 'middle';
}
// a tap on the screen: on the 듣기 button → sound on/off
function tapScreen(hit){
  if (!hit.uv) return false;
  const px = hit.uv.x * 1920, py = (1 - hit.uv.y) * 1080, b = LISTEN, pad = 24;
  if (px < b.x - pad || px > b.x + b.w + pad || py < b.y - pad || py > b.y + b.h + pad) return false;
  setVoice(!st.voice.on);
  return true;
}
function overListen(hit){
  if (!hit || !hit.uv) return false;
  const px = hit.uv.x * 1920, py = (1 - hit.uv.y) * 1080, b = LISTEN;
  return px >= b.x - 24 && px <= b.x + b.w + 24 && py >= b.y - 24 && py <= b.y + b.h + 24;
}
function setVoice(on){
  st.voice.on = on;
  if (on) prefetch();
  if (!on && window.speechSynthesis) speechSynthesis.cancel();
  else { st.voice.said = ''; if (prog.text && st.inStudio && !prog.beat && !studioOnAir(G.srvNow ? G.srvNow() : Date.now())){ st.voice.said = prog.text; speak(prog.text, prog.speaker); } }
  renderVoice(); drawScreen(G.srvNow ? G.srvNow() : Date.now());
}
// the crawl under the screen: our own numbers and 속보 (no article titles). [tag, text, colour]
const pc2 = p => (p == null || !isFinite(p) ? '' : (p > 0 ? '▲' : p < 0 ? '▼' : '') + fmt(Math.abs(p), 2) + '%');
function crawlItems(){
  const M = G.M || {}, idx = (M.krx && M.krx.idx) || {}, fxr = (M.krx && M.krx.fx) || {}, mkt = M.mkt || {}, ind = mkt.ind || {};
  const st = G.mktStatus ? G.mktStatus() : null, out = [];
  const hhmm = ms => { const k = kst(ms); return `${String(k.h).padStart(2, '0')}:${String(k.m).padStart(2, '0')}`; };
  for (const a of (G.recentAlerts ? G.recentAlerts() : []).slice(-4).reverse()){
    const t = a.type === 'vi' ? `${a.name} ${a.kind ? a.kind + ' ' : ''}VI 발동` : a.type === 'cb' ? `${a.market} 서킷브레이커 ${a.stage}단계 발동`
      : a.type === 'sidecar' ? `${a.market} 사이드카 발동` : a.type === 'halt' ? `${a.name} 거래정지` : a.type === 'vi-brief' ? `오늘 VI 발동 ${a.count}종목` : '';
    if (t) out.push(['속보', `${t} (${hhmm(a.at)})${a.test ? ' · 시험' : ''}`, C.red]);
  }
  if (st && G.chipText){ out.push(['국장', G.chipText('국장', st.kr), '#1f6b4a']); out.push(['미장', G.chipText('미장', st.us), '#3a4da8']); }
  const open = st && st.kr && st.kr.state === 'open', pre = open ? '' : '지난 거래일 ';
  if (idx.KOSPI) out.push(['국장', `${pre}코스피 ${fmt(idx.KOSPI.v, 2)} ${pc2(idx.KOSPI.pct)}`, '#1f6b4a']);
  if (idx.KOSDAQ) out.push(['국장', `${pre}코스닥 ${fmt(idx.KOSDAQ.v, 2)} ${pc2(idx.KOSDAQ.pct)}`, '#1f6b4a']);
  const kh = (mkt.kr || []).filter(x => x && x.pct != null);
  if (kh.length >= 4){
    const up = kh.filter(x => x.pct > 0).length, best = kh.reduce((p, q) => (q.pct > p.pct ? q : p)), worst = kh.reduce((p, q) => (q.pct < p.pct ? q : p));
    out.push(['국장', `시총 상위 ${kh.length}종목 중 상승 ${up} · 하락 ${kh.length - up}`, '#1f6b4a']);
    out.push(['국장', `대형주 최고 ${best.n} ${pc2(best.pct)} · 최저 ${worst.n} ${pc2(worst.pct)}`, '#1f6b4a']);
  }
  if (fxr.USD) out.push(['환율', `원/달러 ${fmt(fxr.USD.v, 1)}원 ${pc2(fxr.USD.pct)}`, '#8a5a1f']);
  for (const [k, n, d] of [['XYZ100', '나스닥100', 2], ['SP500', 'S&P500', 2], ['VIX', 'VIX', 2]]) if (ind[k] && ind[k].px) out.push(['미장', `${n} ${fmt(ind[k].px, d)} ${pc2(ind[k].pct)}`, '#3a4da8']);
  const mk = readMarket();
  if (mk.btc) out.push(['코인', `비트코인 $${fmt(mk.btc.v)} ${pc2(mk.btc.pct)}`, '#6b3fa8']);
  if (!out.length) out.push(['시장', '시세를 불러오는 중이에요', '#3a4da8']);
  return out;
}
function drawCrawl(items){
  const { x } = st.crawl, W = 4096, H = 96;
  items = items || crawlItems();
  const hot = items.some(i => i[0] === '속보');
  x.fillStyle = C.cream; x.fillRect(0, 0, W, H);
  x.fillStyle = hot ? C.red : '#2f5bd8'; x.fillRect(0, 0, 210, H);
  x.fillStyle = '#fff'; x.font = font(700, 50); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(hot ? '속보' : '마켓', 105, 50);
  x.textAlign = 'left'; let px = 240;
  for (const [tag, t, col] of items){
    if (px > W - 40) break;
    x.font = font(700, 34); const tw = x.measureText(tag).width + 28;
    x.fillStyle = col; x.fillRect(px, 24, tw, 54); x.fillStyle = '#fff'; x.fillText(tag, px + 14, 52); px += tw + 16;
    x.fillStyle = '#16181d'; x.font = font(600, 44); x.fillText(t, px, 52); px += x.measureText(t).width + 56;
  }
  st.crawl.t.needsUpdate = true;
}
function drawDesk(){
  const { x } = st.desk, W = 1536, H = 200, seg = prog.brk ? { title: '속보' } : prog.beat ? prog.beat.seg : curSeg();
  const g = x.createLinearGradient(0, 0, W, 0); g.addColorStop(0, '#1b3fa8'); g.addColorStop(1, '#2a56d6');
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  x.fillStyle = '#d6333d'; x.fillRect(0, 0, W, 16); x.fillStyle = '#f6efd9'; x.fillRect(0, 22, W, 6);
  x.fillStyle = '#fff'; x.font = font(700, 84); x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(`${G.BRAND} ${seg.title}`, W / 2, 118);
  st.desk.t.needsUpdate = true;
}
function drawPrices(mk){
  if (!st.prices) return;
  if (st.prices.c.height > st.prices.c.width) return drawPricesTall(mk);
  const { x } = st.prices, W = 1600, H = 900;
  x.fillStyle = '#060a17'; x.fillRect(0, 0, W, H);
  x.fillStyle = C.gold; x.font = font(600, 44, LED); x.textAlign = 'left'; x.textBaseline = 'middle'; x.fillText('시세 현황판', 60, 70);
  x.fillStyle = C.muted; x.font = font(500, 30); x.textAlign = 'right'; x.fillText('원화 환산 · 1분 갱신', W - 60, 70);
  const items = [
    ['삼성전자', mk.sm && mk.sm.v.p, '원', mk.sm && mk.sm.v.pct, 0],
    ['SK하이닉스', mk.hy && mk.hy.v.p, '원', mk.hy && mk.hy.v.pct, 0],
    ['SOXL', mk.sx && mk.sx.v.p, '$', mk.sx && mk.sx.v.pct, 2],
    ['코스피', mk.kp && mk.kp.v, '', mk.kp && mk.kp.pct, 2],
    ['코스닥', mk.kq && mk.kq.v, '', mk.kq && mk.kq.pct, 2],
    ['원·달러', mk.fx && mk.fx.v, '원', mk.fx && mk.fx.pct, 1],
  ];
  items.forEach(([n, v, u, p, d], i) => {
    const col = i % 2, row = Math.floor(i / 2), X = 60 + col * 760, Y = 150 + row * 240;
    x.fillStyle = 'rgba(255,255,255,.04)'; x.fillRect(X, Y, 720, 210);
    x.fillStyle = C.text; x.font = font(600, 40); x.textAlign = 'left'; x.fillText(n, X + 30, Y + 52);
    x.fillStyle = dirC(p); x.font = font(400, 84, LED);
    x.fillText(v == null ? '—' : (u === '$' ? '$' : '') + fmt(v, d) + (u === '원' ? '원' : ''), X + 30, Y + 140);
    x.font = font(700, 40); x.textAlign = 'right'; x.fillText(p == null ? '' : `${arrow(p)} ${fmt(Math.abs(p), 2)}%`, X + 690, Y + 52);
  });
  st.prices.t.needsUpdate = true;
}
function drawChart(mk){
  if (!st.chart) return;
  if (st.chart.c.height > st.chart.c.width) return drawChartTall(mk);
  const { x } = st.chart, W = 1600, H = 900, it = mk.hy && mk.hy.s && mk.hy.s.cdl && mk.hy.s.cdl.length > 4 ? mk.hy : mk.sm, a = it && it.a, name = it === mk.hy ? 'SK하이닉스' : '삼성전자';
  x.fillStyle = '#060a17'; x.fillRect(0, 0, W, H);
  x.fillStyle = C.gold; x.font = font(600, 44, LED); x.textAlign = 'left'; x.textBaseline = 'middle'; x.fillText(`차트 분석 · ${name} 1분봉`, 60, 70);
  const cd = it && it.s && it.s.cdl ? it.s.cdl.slice(-60) : [];
  const fx = G.M && G.M.usdt;
  const L = 60, R = 1140, Tp = 130, B = 640;
  x.strokeStyle = 'rgba(255,255,255,.08)'; x.lineWidth = 2;
  for (let i = 0; i <= 4; i++){ const y = Tp + (B - Tp) * i / 4; x.beginPath(); x.moveTo(L, y); x.lineTo(R, y); x.stroke(); }
  if (cd.length > 4 && fx){
    const hi = Math.max(...cd.map(c => c[2])), lo = Math.min(...cd.map(c => c[3])), span = hi - lo || hi * 0.001;
    const Y = v => B - (v - lo) / span * (B - Tp), bw = (R - L) / cd.length;
    cd.forEach((c, i) => {
      const up = c[4] >= c[1], X = L + i * bw + bw / 2;
      x.strokeStyle = x.fillStyle = up ? C.up : C.down;
      x.beginPath(); x.moveTo(X, Y(c[2])); x.lineTo(X, Y(c[3])); x.stroke();
      const y0 = Y(Math.max(c[1], c[4])), y1 = Y(Math.min(c[1], c[4]));
      x.fillRect(X - bw * 0.32, y0, bw * 0.64, Math.max(2, y1 - y0));
    });
    // support / resistance (the hour's low and high) and the 20-minute average
    x.setLineDash([12, 10]); x.lineWidth = 3;
    x.strokeStyle = '#3ad07a'; x.beginPath(); x.moveTo(L, Y(lo)); x.lineTo(R, Y(lo)); x.stroke();
    x.strokeStyle = '#ffb547'; x.beginPath(); x.moveTo(L, Y(hi)); x.lineTo(R, Y(hi)); x.stroke();
    x.setLineDash([]);
    const ma = cd.map((_, i) => i < 19 ? null : cd.slice(i - 19, i + 1).reduce((s, c) => s + c[4], 0) / 20);
    x.strokeStyle = '#c9b3ff'; x.lineWidth = 3; x.beginPath(); let on = false;
    ma.forEach((v, i) => { if (v == null) return; const X = L + i * (R - L) / cd.length + (R - L) / cd.length / 2; if (!on){ x.moveTo(X, Y(v)); on = true; } else x.lineTo(X, Y(v)); });
    x.stroke();
    const won = v => fmt(Math.floor(v * fx / 100) * 100) + '원';
    x.font = font(600, 28); x.textAlign = 'left';
    x.fillStyle = '#ffb547'; x.fillText('저항 ' + won(hi), L + 10, Y(hi) - 22);
    x.fillStyle = '#3ad07a'; x.fillText('지지 ' + won(lo), L + 10, Y(lo) + 26);
  } else { x.fillStyle = C.muted; x.font = font(500, 36); x.textAlign = 'center'; x.fillText('분봉을 모으는 중이에요', (L + R) / 2, (Tp + B) / 2); }
  // the indicator panel
  const PX = 1190;
  x.textAlign = 'left';
  const rows = [
    ['RSI(14)', a && a.rsi != null ? fmt(a.rsi, 1) : '–', a && a.rsi > 70 ? '과열' : a && a.rsi < 30 ? '과매도' : '중립'],
    ['MACD', a && a.macd ? (a.macd.h > 0 ? '상승' : '하락') : '–', a && a.macd ? (a.macd.rising ? '힘 붙는 중' : '힘 빠지는 중') : ''],
    ['1시간', a ? sgn(a.hourPct) + '%' : '–', a ? (a.hourPct > 0 ? '오름' : a.hourPct < 0 ? '내림' : '보합') : ''],
  ];
  rows.forEach(([k, v, s], i) => {
    const y = 170 + i * 150;
    x.fillStyle = 'rgba(255,255,255,.04)'; x.fillRect(PX, y - 50, 350, 125);
    x.fillStyle = C.muted; x.font = font(600, 30); x.fillText(k, PX + 24, y - 12);
    x.fillStyle = C.text; x.font = font(700, 48); x.fillText(v, PX + 24, y + 40);
    x.fillStyle = C.gold; x.font = font(600, 26); x.textAlign = 'right'; x.fillText(s, PX + 330, y + 40); x.textAlign = 'left';
  });
  x.fillStyle = C.muted; x.font = font(500, 26);
  x.fillText('초록 점선 지지 · 주황 점선 저항 · 보라 20분 평균', 60, 700);
  x.fillText('보조지표는 참고용이에요 · 투자 조언 아님', 60, 745);
  st.chart.t.needsUpdate = true;
}

/* ================================================================================================================
   the voice (speech synthesis) and its button, shown while you are in the studio
   ================================================================================================================ */
function voiceButton(){
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'pill studio-voice'; b.hidden = true;
  b.style.cssText = 'position:absolute;z-index:12;left:50%;transform:translateX(-50%);top:calc(70px + env(safe-area-inset-top,0px));appearance:none;font:inherit;font-size:13px;font-weight:700;color:var(--text);cursor:pointer;gap:8px;white-space:nowrap';
  b.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11"/></svg><span></span>';
  b.addEventListener('click', () => setVoice(false));
  document.getElementById('app').appendChild(b);
  st.btn = b;
  st.voice.on = false;   // sound starts off every visit: the 듣기 button on the screen turns it on
  renderVoice();
}
function renderVoice(){
  const b = st.btn; if (!b) return;
  b.hidden = !(st.inStudio && st.voice.on);   // only while it's on: a quick way to stop it
  b.querySelector('span').textContent = '앵커 목소리 끄기';
  b.style.borderColor = st.voice.on ? 'rgba(58,208,122,.6)' : '';
}
let voices = [];
function pickVoice(i){
  if (!voices.length && window.speechSynthesis) voices = speechSynthesis.getVoices().filter(v => /^ko/i.test(v.lang));
  return voices.length ? voices[i % voices.length] : null;
}
function speak(text, who){
  if (!window.speechSynthesis || !text) return;
  speechSynthesis.cancel();
  const said = text.replace(/\$([\d,.]+)/g, '$1달러').replace(/%/g, '퍼센트').replace(/·/g, ', ').replace(/\.\.\./g, ', ');
  const u = new SpeechSynthesisUtterance(said);
  u.lang = 'ko-KR'; u.rate = who ? 1.12 : 1.02; u.pitch = who ? 1.18 : 0.95;
  const v = pickVoice(who); if (v) u.voice = v;
  speechSynthesis.speak(u);
}

// the tall 시세판 (the curved wall's right end): the same two pages, stacked for a portrait panel
function priceRows(mk){
  return [
    ['삼성전자', mk.sm && mk.sm.v.p, '원', mk.sm && mk.sm.v.pct, 0],
    ['SK하이닉스', mk.hy && mk.hy.v.p, '원', mk.hy && mk.hy.v.pct, 0],
    ['SOXL', mk.sx && mk.sx.v.p, '$', mk.sx && mk.sx.v.pct, 2],
    ['코스피', mk.kp && mk.kp.v, '', mk.kp && mk.kp.pct, 2],
    ['코스닥', mk.kq && mk.kq.v, '', mk.kq && mk.kq.pct, 2],
    ['원·달러', mk.fx && mk.fx.v, '원', mk.fx && mk.fx.pct, 1],
  ];
}
function drawPricesTall(mk){
  const { x, c } = st.prices, W = c.width, H = c.height;
  x.fillStyle = '#060a17'; x.fillRect(0, 0, W, H);
  x.fillStyle = C.gold; x.font = font(600, 60, LED); x.textAlign = 'left'; x.textBaseline = 'middle'; x.fillText('시세 현황판', 50, 82);
  x.fillStyle = C.muted; x.font = font(500, 30); x.fillText('원화 환산 · 1분 갱신', 52, 140);
  const step = (H - 190) / 6;
  priceRows(mk).forEach(([n, v, u, p, d], i) => {
    const Y = 180 + i * step;
    x.fillStyle = 'rgba(255,255,255,.04)'; x.fillRect(40, Y, W - 80, step - 16);
    x.fillStyle = C.text; x.font = font(600, 44); x.textAlign = 'left'; x.fillText(n, 72, Y + 50);
    x.fillStyle = dirC(p); x.font = font(700, 42); x.textAlign = 'right'; x.fillText(p == null ? '' : `${arrow(p)} ${fmt(Math.abs(p), 2)}%`, W - 72, Y + 50);
    x.font = font(400, 92, LED); x.textAlign = 'left';
    x.fillText(v == null ? '—' : (u === '$' ? '$' : '') + fmt(v, d) + (u === '원' ? '원' : ''), 72, Y + step * 0.64);
  });
  st.prices.t.needsUpdate = true;
}
function drawChartTall(mk){
  const { x, c } = st.chart, W = c.width, H = c.height, it = mk.hy && mk.hy.s && mk.hy.s.cdl && mk.hy.s.cdl.length > 4 ? mk.hy : mk.sm, a = it && it.a, name = it === mk.hy ? 'SK하이닉스' : '삼성전자';
  x.fillStyle = '#060a17'; x.fillRect(0, 0, W, H);
  x.fillStyle = C.gold; x.font = font(600, 60, LED); x.textAlign = 'left'; x.textBaseline = 'middle'; x.fillText('차트 분석', 50, 82);
  x.fillStyle = C.text; x.font = font(600, 40); x.fillText(`${name} · 1분봉`, 52, 142);
  const cd = it && it.s && it.s.cdl ? it.s.cdl.slice(-48) : [];
  const fx = G.M && G.M.usdt;
  const L = 50, R = W - 50, Tp = 200, B = 780;
  x.strokeStyle = 'rgba(255,255,255,.08)'; x.lineWidth = 2;
  for (let i = 0; i <= 4; i++){ const y = Tp + (B - Tp) * i / 4; x.beginPath(); x.moveTo(L, y); x.lineTo(R, y); x.stroke(); }
  if (cd.length > 4 && fx){
    const hi = Math.max(...cd.map(q => q[2])), lo = Math.min(...cd.map(q => q[3])), span = hi - lo || hi * 0.001;
    const Y = v => B - (v - lo) / span * (B - Tp), bw = (R - L) / cd.length;
    cd.forEach((q, i) => {
      const up = q[4] >= q[1], X = L + i * bw + bw / 2;
      x.strokeStyle = x.fillStyle = up ? C.up : C.down;
      x.beginPath(); x.moveTo(X, Y(q[2])); x.lineTo(X, Y(q[3])); x.stroke();
      const y0 = Y(Math.max(q[1], q[4])), y1 = Y(Math.min(q[1], q[4]));
      x.fillRect(X - bw * 0.32, y0, bw * 0.64, Math.max(2, y1 - y0));
    });
    x.setLineDash([12, 10]); x.lineWidth = 3;
    x.strokeStyle = '#3ad07a'; x.beginPath(); x.moveTo(L, Y(lo)); x.lineTo(R, Y(lo)); x.stroke();
    x.strokeStyle = '#ffb547'; x.beginPath(); x.moveTo(L, Y(hi)); x.lineTo(R, Y(hi)); x.stroke();
    x.setLineDash([]);
    const ma = cd.map((_, i) => i < 19 ? null : cd.slice(i - 19, i + 1).reduce((t, q) => t + q[4], 0) / 20);
    x.strokeStyle = '#c9b3ff'; x.lineWidth = 3; x.beginPath(); let on = false;
    ma.forEach((v, i) => { if (v == null) return; const X = L + i * bw + bw / 2; if (!on){ x.moveTo(X, Y(v)); on = true; } else x.lineTo(X, Y(v)); });
    x.stroke();
    const won = v => fmt(Math.floor(v * fx / 100) * 100) + '원';
    x.font = font(600, 30); x.textAlign = 'left';
    x.fillStyle = '#ffb547'; x.fillText('저항 ' + won(hi), L + 10, Y(hi) - 24);
    x.fillStyle = '#3ad07a'; x.fillText('지지 ' + won(lo), L + 10, Y(lo) + 28);
  } else { x.fillStyle = C.muted; x.font = font(500, 36); x.textAlign = 'center'; x.fillText('분봉을 모으는 중이에요', W / 2, (Tp + B) / 2); }
  const rows = [
    ['RSI(14)', a && a.rsi != null ? fmt(a.rsi, 1) : '–', a && a.rsi > 70 ? '과열' : a && a.rsi < 30 ? '과매도' : '중립'],
    ['MACD', a && a.macd ? (a.macd.h > 0 ? '상승' : '하락') : '–', a && a.macd ? (a.macd.rising ? '힘 붙는 중' : '힘 빠지는 중') : ''],
    ['1시간', a ? sgn(a.hourPct) + '%' : '–', a ? (a.hourPct > 0 ? '오름' : a.hourPct < 0 ? '내림' : '보합') : ''],
  ];
  rows.forEach(([k, v, t], i) => {
    const y = 830 + i * 130;
    x.fillStyle = 'rgba(255,255,255,.04)'; x.fillRect(40, y, W - 80, 112);
    x.textAlign = 'left'; x.fillStyle = C.muted; x.font = font(600, 32); x.fillText(k, 72, y + 56);
    x.fillStyle = C.text; x.font = font(700, 50); x.fillText(v, 330, y + 58);
    x.fillStyle = C.gold; x.font = font(600, 32); x.textAlign = 'right'; x.fillText(t, W - 72, y + 58);
  });
  x.textAlign = 'left'; x.fillStyle = C.muted; x.font = font(500, 27);
  x.fillText('초록 점선 지지 · 주황 점선 저항 · 보라 20분 평균', 50, H - 92);
  x.fillText('보조지표는 참고용이에요 · 투자 조언 아님', 50, H - 48);
  st.chart.t.needsUpdate = true;
}
/* ================================================================================================================
   every frame (from the HUD loop)
   ================================================================================================================ */
let crawlX = 0;
function studioUpdate(dt, nowPerf){
  if (!st.built) return;
  const now = G.srvNow ? G.srvNow() : Date.now();
  const p = G.player;
  const inside = !!p && (S.STUDIO_OPEN ? S.regionOf(p.x, p.z) === 'studio' : S.nearCorner(p.x, p.z));
  if (inside !== st.inStudio){ st.inStudio = inside; renderVoice(); if (!inside && window.speechSynthesis) speechSynthesis.cancel(); }
  const changed = onAir(now);
  beatVoice(now);
  if (changed){
    if (G.castSay && prog.text){ G.castSay(prog.speaker, prog.text, prog.ms); G.castSeg(prog.brk ? '속보' : prog.beat ? prog.beat.seg.title : curSeg().title); }
    const sp = st.anchors[prog.speaker];
    if (sp && prog.text) sp.say(prog.text.length > 44 ? prog.text.slice(0, 43) + '…' : prog.text);
    if (sp && prog.text && Math.random() < 0.18) sp.play(prog.mk && prog.mk.sm && prog.mk.sm.v.pct > 0 ? 'gazua' : 'shoulder');
    drawDesk();
    if (!prog.beat && !studioOnAir(now) && st.inStudio && st.voice.on && prog.text && st.voice.said !== prog.text){ st.voice.said = prog.text; speak(prog.text, prog.speaker); }
  }
  const sec = Math.floor(now / 1000);
  if (sec !== st.lastSec){
    st.lastSec = sec;
    // the side walls only while someone is in the studio; the screen every second there, every 2 s for the TV
    const near = p && (S.STUDIO_OPEN ? S.regionOf(p.x, p.z) !== 'main' : p.z < S.MAIN.z1 - 6);   // (the curved wall: seen from almost anywhere)
    if (near || sec % 2 === 0) drawScreen(now);
    if (st.flip){ st.flipItems = flipItems(readMarket()); st.flipDirty = true; }
    if (st.cornerBoard){   // one board: 12 s of prices, then 12 s of the chart
      if (near && nowPerf - st.lastPrices > 3000){ st.lastPrices = nowPerf; (Math.floor(sec / 12) % 2 ? drawChart : drawPrices)(prog.mk || readMarket()); }
    } else {
      if (near && nowPerf - st.lastPrices > 3000){ st.lastPrices = nowPerf; drawPrices(prog.mk || readMarket()); }
      if (near && nowPerf - st.lastChart > 15000){ st.lastChart = nowPerf; drawChart(prog.mk || readMarket()); }
    }
    if (sec % 5 === 0){ const items = crawlItems(), sig = items.map(i => i[1]).join('|'); if (sig !== st.crawlSig){ st.crawlSig = sig; drawCrawl(items); } }
  }
  if (st.flip){ const tf = now % FLIP_MS; if (st.flipDirty || tf < FLIP_T + FLIP_GAP * FLIP_N + 40){ st.flipDirty = false; drawFlip(now); } }
  for (const av of st.anchors){ av.update(dt, nowPerf / 1000); av.g.position.y = 0.32; }
  if (S.STUDIO_OPEN && p && S.regionOf(p.x, p.z) === 'main') feedTV();
  crawlX = (crawlX + dt * 0.035) % 1;
  st.crawl.t.offset.x = crawlX; st.crawl.t.repeat.x = st.crawlRatio > 1 ? 1 : st.crawlRatio;
}

Object.assign(G, { onBeat, onBeatCut, onBrkVoice, newsBreak, newsPreview: (key, seed) => dialogue(key, readMarket(), { seed: seed || 1, chats: recentChat(), status: G.mktStatus ? G.mktStatus() : null }), newsAnchors: () => st.anchors, studioUpdate, newsVoiceOn: () => st.voice.on && st.inStudio });   // (o-music stays quiet while the anchors speak)
// things on screen you can tap (e-me asks these first): the 듣기 button
G.tapTargets = G.tapTargets || [];

export function init(){
  build();
  if (st.screenMesh) G.tapTargets.push({ obj: st.screenMesh, tap: tapScreen, hover: overListen });
  voiceButton();
  onAir(G.srvNow ? G.srvNow() : Date.now());
  fetch('/gaekjang/beat/now').then(r => r.json()).then(j => (j.beats || []).forEach(onBeat)).catch(() => {});
  drawScreen(Date.now()); drawCrawl(); drawDesk();
  const mk = readMarket(); drawPrices(mk); drawChart(mk);
  if (document.fonts) document.fonts.load(font(700, 90), `${G.BRAND} 시황룸 오늘의 시황 반도체 브리핑 환율 코인 실시간 헤드라인 개미 여론 ON AIR 속보`)
    .then(() => { drawScreen(Date.now()); drawCrawl(); drawDesk(); const m2 = readMarket(); drawPrices(m2); drawChart(m2); st.anchors.forEach(a => a.setName(a.name, true)); st.drawTvLabel && st.drawTvLabel(); })
    .catch(() => {});
  if (window.speechSynthesis) speechSynthesis.onvoiceschanged = () => { voices = []; };
}
