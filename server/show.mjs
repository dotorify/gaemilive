// 송출국: the newsroom's playout. While a 제작국 PC that can make beats is on the line and someone is watching, keep one
// or two ~20 s beats (물개미 · 불개미 script + voice, studio-pc/beat.mjs) queued ahead, and tell every room when each one
// starts ({ t: 'beat', b }). Rooms play the subtitles and the 3D mouths on that clock, and the voice for those who turned
// 듣기 on (GET /gaekjang/beat/<id>.wav). No PC, an error or a gap: the rooms fall back to their own template script.
// The corners follow the 편성표 (public/js/sched.js, shared with the rooms): the block on air at the beat's start time,
// its corners in order, each corner a few beats; on the hour a short 정시 시황 cuts in.
import { ask, studioStatus } from './studio.mjs';
import { blockAt, CORNERS } from '../public/js/sched.js';
import { breaking } from '../public/js/brk.js';
import { lineMsOf } from './brkms.mjs';

const PRED_ON = process.env.SHOW_PRED === '1';   // (the room's 30분 예측 game is switched off for now: its corner plays 개미 여론)
const corner = k => (k === 'predict' && !PRED_ON ? 'ants' : k);
const kstHour = ms => new Date(ms + 9 * 3600e3).getUTCHours();
const AHEAD = 2;               // beats kept ready past the one on air
const GAP = 600;               // ms between beats
const LEAD = 4000;             // ms from "go" to a beat's start (the rooms fetch the voice ahead)
let holdUntil = 0;             // (a 속보 on air: the next beat waits for it)

let send = () => {}, viewers = () => 0, chats = () => [], pred = () => null;
const beats = [];              // { id, at, end, seg, lines, dur, wav }
let inflight = false, fails = 0, pausedUntil = 0;
let pos = null, lastHour = null;   // where we are in the block: { start, seqIdx, beatNo }
const prev = [];

export function currentBeats(){
  const now = Date.now();
  return beats.filter(b => b.end > now).map(pub);
}
const clips = new Map();   // 속보 voices: id → { buf, ext }
export function beatAudio(id){ const c = clips.get(id); if (c) return c.buf; const b = beats.find(x => x.id === id); return b ? b.wav : null; }
export function beatExt(id){ const c = clips.get(id); if (c) return c.ext; const b = beats.find(x => x.id === id); return b ? b.ext || 'wav' : null; }
const pub = b => ({ id: b.id, at: b.at, end: b.end, seg: b.seg, next: b.next, lines: b.lines, dur: b.dur, cards: b.cards, chart: b.chart, audio: `/gaekjang/beat/${b.id}.${b.ext || 'wav'}` });

async function produce(){
  inflight = true;
  const now0 = Date.now(), lastEnd0 = beats.length ? beats[beats.length - 1].end : 0, at0 = Math.max(now0 + LEAD, lastEnd0 + GAP, holdUntil);
  const blk = blockAt(at0);
  if (!pos || pos.start !== blk.start) pos = { start: blk.start, seqIdx: 0, beatNo: 0 };
  const hourly = lastHour != null && kstHour(at0) !== lastHour && !(pos.seqIdx === 0 && pos.beatNo === 0);
  const key = hourly ? 'headline' : corner(blk.seq[pos.seqIdx % blk.seq.length]), C = CORNERS[key];
  const title = hourly ? '정시 시황' : C.title, of = hourly ? 1 : C.beats;
  const seg = { key, title, n: hourly ? 1 : pos.beatNo + 1, of, block: blk.title, brief: C.brief, blockStart: !hourly && pos.seqIdx === 0 && pos.beatNo === 0 };
  // the next corner (for the screen): the one after this corner in the block
  let nextKey = null;
  for (let i = 1; i <= blk.seq.length; i++){ const k = corner(blk.seq[(pos.seqIdx + i) % blk.seq.length]); if (k !== key){ nextKey = k; break; } }
  const next = hourly ? title : seg.n < of ? null : (nextKey ? CORNERS[nextKey].title : null);
  try {
    const p = { seg, prev: prev.slice(-6), chats: key === 'ants' || key === 'predict' ? chats().slice(-5) : [] };
    if (key === 'predict') p.pred = pred();
    const d = await ask('beat', p, 45000);
    if (!d || !Array.isArray(d.lines) || !d.lines.length || typeof d.audio !== 'string') throw new Error('빈 토막');
    const wav = Buffer.from(d.audio, 'base64');
    const mp3 = wav.slice(0, 3).toString() === 'ID3' || (wav[0] === 0xff && (wav[1] & 0xe0) === 0xe0);
    if (wav.length < 1000 || wav.length > 3 * 1024 * 1024 || !(mp3 || wav.slice(0, 4).toString() === 'RIFF')) throw new Error('음성 형식이 이상해요');
    const dur = Math.max(2000, Math.min(60000, Number(d.dur) || 20000));
    const lines = d.lines.slice(0, 8).map(l => ({ who: l.who ? 1 : 0, text: String(l.text || '').slice(0, 90), t0: Math.max(0, Number(l.t0) || 0), ms: Math.max(500, Number(l.ms) || 2000) }));
    const now = Date.now(), lastEnd = beats.length ? beats[beats.length - 1].end : 0;
    const at = Math.max(now + LEAD, lastEnd + GAP, holdUntil);
    const cards = Array.isArray(d.cards) ? d.cards.slice(0, 6).map(c => ({ line: Number(c.line) | 0, label: String(c.label || '').slice(0, 16), value: String(c.value || '').slice(0, 18), delta: c.delta == null ? null : String(c.delta).slice(0, 12), dir: c.dir > 0 ? 1 : c.dir < 0 ? -1 : 0 })).filter(c => c.label && c.value) : [];
    const num = v => (typeof v === 'number' && isFinite(v) ? v : null);
    const chart = d.chart && Array.isArray(d.chart.c) && d.chart.c.length >= 10 ? { title: String(d.chart.title || '').slice(0, 24), unit: String(d.chart.unit || '').slice(0, 8),
      c: d.chart.c.slice(-60).map(x => (Array.isArray(x) ? x.slice(0, 4).map(num) : null)).filter(x => x && x.every(v => v != null)),
      ma5: (d.chart.ma5 || []).slice(-60).map(num), ma20: (d.chart.ma20 || []).slice(-60).map(num), rsi: num(d.chart.rsi) } : null;
    const ds = d.planned && d.seg && d.seg.title ? { key: String(d.seg.key || ''), title: String(d.seg.title).slice(0, 20), block: String(d.seg.block || blk.title).slice(0, 20) } : null;   // (script mode: the 제작국's own rundown)
    const b = { id: now.toString(36) + Math.random().toString(36).slice(2, 5), at, end: at + dur, seg: ds || { key, title, block: blk.title }, next: ds ? (d.next ? String(d.next).slice(0, 20) : null) : next || (nextKey ? CORNERS[nextKey].title : null), cards, chart, lines, dur, wav, ext: mp3 ? 'mp3' : 'wav' };
    beats.push(b); while (beats.length > 8) beats.shift();
    for (const l of lines) prev.push({ who: l.who, text: l.text }); while (prev.length > 12) prev.shift();
    lastHour = kstHour(at);
    if (!ds && !hourly && ++pos.beatNo >= of){ pos.beatNo = 0; pos.seqIdx = (pos.seqIdx + 1) % blk.seq.length; }
    fails = 0;
    send({ t: 'beat', b: pub(b) });
    console.log(`[show] ${b.seg.block} › ${b.seg.title} ${ds ? '(대본)' : seg.n + '/' + seg.of} ${(dur / 1000).toFixed(1)}s ${d.model || ''} (대본 ${d.ms && d.ms.write}ms · 음성 ${d.ms && d.ms.voice}ms)`);
  } catch (e) {
    fails++;
    console.warn('[show] 토막 실패:', e.message);
    if (fails >= 3){ pausedUntil = Date.now() + 2 * 60e3; fails = 0; }   // (keep trying, but gently: the rooms run their template meanwhile)
  } finally { inflight = false; }
}

function tick(){
  if (inflight || Date.now() < pausedUntil) return;
  const s = studioStatus();
  if (!s.on || !s.beat || viewers() < 1) return;
  const now = Date.now(), ahead = beats.filter(b => b.end > now).length;
  if (ahead <= AHEAD) produce();
}
// 속보: cut the beat on air and the queue, hold the next beat till the 속보 lines are done, and have the 제작국 voice
// those lines (the same words the rooms show: brk.js with the same seed). The rooms play "속보입니다" at once, then this.
export async function breakIn(a){
  const now = Date.now(), lines = breaking(a, (a.at || now) % 100000);
  if (!lines.length) return;
  let t = 0; for (const l of lines) t += lineMsOf(l.text) + 300;
  holdUntil = now + t + 2500;
  for (let i = beats.length - 1; i >= 0; i--){ const b = beats[i]; if (b.at > now) beats.splice(i, 1); else if (b.end > now) b.end = now; }
  send({ t: 'beatCut', at: now });
  const s = studioStatus();
  if (!s.on || !s.beat) return;
  try {
    const d = await ask('voice', { lines }, 12000);
    if (!d || typeof d.audio !== 'string') return;
    const buf = Buffer.from(d.audio, 'base64'), mp3 = buf.slice(0, 3).toString() === 'ID3' || (buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0);
    if (buf.length < 500 || buf.length > 3 * 1024 * 1024) return;
    const id = 'brk' + now.toString(36);
    clips.set(id, { buf, ext: mp3 ? 'mp3' : 'wav' }); while (clips.size > 6) clips.delete(clips.keys().next().value);
    holdUntil = Math.max(holdUntil, Date.now() + (Number(d.dur) || t) + 3000);
    send({ t: 'brkVoice', aid: a.id, audio: `/gaekjang/beat/${id}.${mp3 ? 'mp3' : 'wav'}`, dur: Number(d.dur) || t, lines: (d.lines || []).map(l => ({ t0: Number(l.t0) || 0, ms: Number(l.ms) || 2000 })) });
    console.log(`[show] 속보 음성 ${((Number(d.dur) || 0) / 1000).toFixed(1)}s`);
  } catch (e) { console.warn('[show] 속보 음성 실패:', e.message); }
}
export function startShow(opts){
  send = opts.send; viewers = opts.viewers; if (opts.chats) chats = opts.chats; if (opts.pred) pred = opts.pred;
  setInterval(tick, 1000);
}
