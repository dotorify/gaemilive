// The 객장 rooms: presence, state diffs, emotes, chat + log, 도토리(코루) balances, 접속 보상 티켓, 30분 예측, 편의점,
// 후원 모자 / code, operator commands and the 클럽. One process holds every room (the original ran one Durable Object).
import { clampWalk } from '../public/js/studio.js';
import { load, save } from './store.mjs';
import { showTip, tipKey } from './tips.mjs';
import { testAlert } from './alerts.mjs';
import { studioStatus, studioKey, ask } from './studio.mjs';
import { boardPrice, pricesAge, refresh as refreshPrices, onPrices } from './prices.mjs';
import { LOOKS,
  BRAND, NAMES, ADJ, NOUN, BODY_N, ITEM_BY_ID, WEAR, fitsSlot, EMOTES, ROOM, AVG_MIN, AVG_MAX, AVG_STOCKS,
  LOTTO_MAX, LOTTO_PCT, LOTTO_WIN, RING_MS, PRED_STOCKS, PRED_SLOT_MS, PRED_OPEN_MS,
  HEX32, CODE_RE, devHashOf, speakerKeyOf, codeOf, randHex, r2, clamp, wrapA, cleanChat, isBlockedText,
} from './shared.mjs';

const envInt = (k, d) => { const v = parseInt(process.env[k], 10); return Number.isFinite(v) ? v : d; };
export const ROOMS = clamp(envInt('ROOMS', 2), 1, 9);
export const CAP = clamp(envInt('ROOM_CAP', 100), 1, 1000);
const IP_MAX = envInt('IP_MAX', 0);                 // 0: no per-address limit
const START_COIN = envInt('START_COIN', 0);
const MONEY_STEP = envInt('MONEY_STEP', 10), MONEY_CAP = envInt('MONEY_CAP', 300);
const OPERATOR = (process.env.OPERATOR_DEVICE || '').toLowerCase();
const CHAT_ON = process.env.CHAT !== 'off';
const CHAT_MAX = 30, CHAT_GAP = 3000, CHAT_WAIT = 60000, SAME_MS = 30000, LOG_MAX = 20;
const TICK_MS = 100, STEP_MAX = 2, AVG_GAP = 1000, EMOTE_GAP = 400;
const CLUB_DUR = 17000, CLUB_LEAD = 1500, CLUB_AUTO_GAP = 30 * 60000;

// ---- persisted ----
const users = load('users', {});          // devHash → { b, i, l, lp, first, code, hat, hostOff, seen }
const logs = load('chatlog', {});         // room → [{ n, sk, m, t, hat }]
const predDoc = load('pred', { cur: null, picks: {} });
// the 메모판 on the back wall: notes are only ever added (nobody can edit them; the operator can take one down)
const memoDoc = load('memos', { list: [], seq: 0 });
if (!Array.isArray(memoDoc.list)) memoDoc.list = [];
const MEMO_MAX = 40, MEMO_KEEP = 500, MEMO_SEND = 60, MEMO_GAP = 120000, MEMO_DAY = 5, MEMO_COLORS = 4;
const codeIndex = new Map();              // 후원 code → devHash
// browsers with nothing to keep, not seen for 30 days, are forgotten (their 1-minute wait starts again)
for (const [h, u] of Object.entries(users)){
  if (!u || typeof u !== 'object' || (!u.b && !u.i && !u.l && !u.hat && Date.now() - (u.seen || 0) > 30 * 86400000)){ delete users[h]; continue; }
  if (u.code) codeIndex.set(u.code, h);
}

function userOf(devHash, dev){
  let u = users[devHash];
  if (!u){ u = users[devHash] = { b: START_COIN, i: 0, l: 0, lp: 0, first: Date.now(), code: codeOf(dev), hat: false, seen: Date.now() }; save('users'); }
  if (!u.code && dev){ u.code = codeOf(dev); save('users'); }
  if (u.code) codeIndex.set(u.code, devHash);
  return u;
}
const saveUsers = () => save('users');

// ---- rooms ----
class Room {
  constructor(no){
    this.no = no;
    this.peers = new Map();   // id → conn (real or demo)
    this.log = Array.isArray(logs[no]) ? logs[no].slice(-LOG_MAX) : [];
    this.pend = { up: new Map(), emo: [], lot: [], chat: [], left: [], count: false };
  }
  get count(){ return this.peers.size; }
  realCount(){ let n = 0; for (const c of this.peers.values()) if (!c.demo) n++; return n; }
  send(obj){ const s = JSON.stringify(obj); for (const c of this.peers.values()) if (!c.demo) c.sendRaw(s); }
  up(id, fields){
    const cur = this.pend.up.get(id);
    if (cur) Object.assign(cur, fields); else this.pend.up.set(id, { id, ...fields });
  }
  flush(){
    const p = this.pend;
    if (!p.up.size && !p.emo.length && !p.lot.length && !p.chat.length && !p.left.length && !p.count) return;
    const m = { t: 'tick' };
    if (p.up.size) m.up = [...p.up.values()];
    if (p.emo.length) m.emo = p.emo;
    if (p.lot.length) m.lot = p.lot;
    if (p.chat.length) m.chat = p.chat;
    if (p.left.length) m.left = p.left;
    if (p.count) m.count = this.count;
    this.pend = { up: new Map(), emo: [], lot: [], chat: [], left: [], count: false };
    this.send(m);
  }
  addLog(line){
    this.log.push(line);
    if (this.log.length > LOG_MAX) this.log.splice(0, this.log.length - LOG_MAX);
    logs[this.no] = this.log; save('chatlog');
  }
  join(c){ this.peers.set(c.id, c); c.room = this; this.pend.count = true; }
  leave(c){
    if (this.peers.get(c.id) !== c) return;
    this.peers.delete(c.id);
    this.pend.up.delete(c.id);
    if (c.st) this.pend.left.push(c.id);
    this.pend.count = true;
  }
}
export const rooms = Array.from({ length: ROOMS }, (_, i) => new Room(i + 1));
const allConns = () => rooms.flatMap(r => [...r.peers.values()].filter(c => !c.demo));
const connsOfDev = h => allConns().filter(c => c.devHash === h);
setInterval(() => { for (const r of rooms) r.flush(); }, TICK_MS);

// ---- a peer (a socket, or a demo ant made by demo.mjs) ----
let idSeq = 0;
export class Peer {
  constructor(o = {}){
    this.id = o.id || (randHex(6) + (++idSeq).toString(36));
    this.demo = !!o.demo;
    this.ws = o.ws || null;
    this.dev = o.dev || null; this.devHash = this.dev ? devHashOf(this.dev) : null;
    this.sk = o.sk || (this.dev ? speakerKeyOf(this.dev) : '');
    this.pageKey = o.pageKey || '';
    this.ip = o.ip || '';
    this.room = null;
    this.st = null;              // what the others see (null until a full state came in)
    this.raw = { h: 1, o: 1 };   // the page's own hat / shades switches
    this.items = o.items || 0;   // demo ants: what they own (real ones: their user's mask)
    this.donor = !!o.donor;      // demo ants only
    this.e = null; this.et = 0;
    this.t = {};                 // last-time stamps for rate limits
    this.lastChatText = ''; this.lastChatAt = 0;
    this.pendA = undefined; this.pendAT = 0;
    this.dead = false;
  }
  get user(){ return this.devHash ? users[this.devHash] : null; }
  get isOp(){ return !this.demo && !!OPERATOR && this.dev === OPERATOR; }
  get hostOn(){ return this.isOp && !(this.user && this.user.hostOff); }
  get owned(){ return this.demo ? this.items : (this.user ? this.user.i : 0); }
  get isDonor(){ return this.demo ? this.donor : !!(this.user && this.user.hat); }
  sendRaw(s){ if (this.ws && this.ws.readyState === 1 && this.ws.bufferedAmount < 1 << 20) this.ws.send(s); }
  send(obj){ this.sendRaw(JSON.stringify(obj)); }
  full(){
    const s = this.st;
    return { id: this.id, n: s.n, c: s.c, v: s.v, x: s.x, z: s.z, r: s.r, s: s.s, g: s.g, b: s.b, k: s.k, w: s.w, hat: s.hat, so: s.so, a: s.a, sk: this.sk || undefined };
  }
  // derived fields: the name (operator), what may be worn (owned), the cap (donor), the shades
  derive(base){
    const own = this.owned, d = { ...base };
    if (this.hostOn) d.n = BRAND;
    for (const f of WEAR) if (!(Number.isInteger(d[f]) && fitsSlot(f, d[f]) && (d[f] === 0 || (own & (1 << d[f]))))) d[f] = 0;
    d.hat = this.isDonor && this.raw.h !== 0 ? 1 : 0;
    d.so = this.raw.o === 0 ? 1 : 0;
    return d;
  }
}

const defaultName = h => { const n = parseInt((h || randHex(8)).slice(0, 8), 16); return ADJ[n % ADJ.length] + ' ' + NOUN[(n >>> 8) % NOUN.length]; };
const sameV = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// apply a (partial) state from the page: checked, clamped, then only what changed goes to the room
export function applyState(c, m){
  if (!c.room) return;
  const prev = c.st, base = prev ? { ...prev.base } : null, now = Date.now();
  const b = base || { n: null, c: null, v: 'a', x: null, z: null, r: Math.PI, s: 0, g: 0, b: 0, k: 0, w: 0, a: null };
  if (typeof m.n === 'string'){ if (NAMES.has(m.n) || c.demo) b.n = m.n; else if (!b.n) b.n = defaultName(c.devHash); }
  if (m.c !== undefined && Number.isInteger(m.c)) b.c = ((m.c % BODY_N) + BODY_N) % BODY_N;
  if (typeof m.v === 'string' && LOOKS.includes(m.v)) b.v = m.v;
  const fin = v => typeof v === 'number' && isFinite(v);
  let nx = fin(m.x) ? m.x : b.x, nz = fin(m.z) ? m.z : b.z;
  if (fin(m.x) || fin(m.z)) [nx, nz] = clampWalk(nx ?? 0, nz ?? 0);   // the main room, the corridor or the 시황룸
  if (prev && nx != null && nz != null && (fin(m.x) || fin(m.z))){
    // a visible ant moves at most STEP_MAX a message
    const dx = nx - prev.base.x, dz = nz - prev.base.z, d = Math.hypot(dx, dz);
    if (d > STEP_MAX){ nx = prev.base.x + dx * STEP_MAX / d; nz = prev.base.z + dz * STEP_MAX / d; }
  }
  if (nx != null) b.x = r2(nx);
  if (nz != null) b.z = r2(nz);
  if (fin(m.r)) b.r = r2(wrapA(clamp(m.r, -10, 10)));
  if (m.s !== undefined) b.s = m.s === 1 ? 1 : 0;
  for (const f of WEAR) if (m[f] !== undefined) b[f] = Number.isInteger(m[f]) ? m[f] : 0;
  if (m.h !== undefined) c.raw.h = m.h === 0 ? 0 : 1;
  if (m.o !== undefined) c.raw.o = m.o === 0 ? 0 : 1;
  if (m.a !== undefined){
    const a = Array.isArray(m.a) && AVG_STOCKS.has(m.a[0]) && Number.isInteger(m.a[1]) && m.a[1] >= AVG_MIN && m.a[1] <= AVG_MAX ? [m.a[0], m.a[1]] : null;
    // 평단 changes closer than 1 s wait their turn (the last one wins)
    if (prev && !sameV(a, b.a) && now - (c.t.avg || 0) < AVG_GAP && !c.demo){
      c.pendA = a;
      if (!c.pendAT) c.pendAT = setTimeout(() => {
        c.pendAT = 0;
        if (c.dead || c.pendA === undefined) return;
        const v = c.pendA; c.pendA = undefined; applyState(c, { a: v });
      }, AVG_GAP - (now - (c.t.avg || 0)) + 5);
    } else { if (!sameV(a, b.a)) c.t.avg = now; b.a = a; c.pendA = undefined; }
  }
  if (b.n == null || b.c == null || b.x == null || b.z == null) return;   // not a whole ant yet
  commit(c, b);
}
// recompute the derived view and send what changed (also after the cap, the shop or the operator name changed)
export function commit(c, base){
  base = base || (c.st && c.st.base);
  if (!base || !c.room) return;
  const d = c.derive(base), st = { ...d, base: { ...base } };
  const prev = c.st;
  c.st = st;
  if (!prev){ c.room.up(c.id, c.full()); return; }
  const diff = {};
  let any = false;
  for (const k of ['n', 'c', 'v', 'x', 'z', 'r', 's', 'g', 'b', 'k', 'w', 'hat', 'so', 'a']) if (!sameV(prev[k], st[k])){ diff[k] = st[k]; any = true; }
  if (any) c.room.up(c.id, diff);
}
export function emote(c, e){
  if (!c.room || !c.st || !Object.prototype.hasOwnProperty.call(EMOTES, e)) return;
  const now = Date.now();
  if (now - (c.t.emote || 0) < EMOTE_GAP) return;
  c.t.emote = now; c.e = e; c.et = now;
  c.room.pend.emo.push({ id: c.id, e, et: now });
}
// a line said in the room (already checked)
export const sayHooks = new Set();   // (demo ants listen, to answer now and then)
export function say(c, text){
  const hat = c.isDonor ? 1 : 0;
  if (!c.demo) for (const fn of sayHooks) try { fn(c, text); } catch (e) {}
  c.room.pend.chat.push({ id: c.id, m: text, hat: hat || undefined });
  c.room.addLog({ n: c.st ? c.st.n : (c.hostOn ? BRAND : defaultName(c.devHash)), sk: c.sk, m: text, t: Date.now(), hat });
}
export function lotShow(c, w){ if (c.room && c.st) c.room.pend.lot.push({ id: c.id, w }); }

// ---- connecting ----
// returns null when admitted, or the refusal ({t:'full', …})
export function admit(c, roomNo, demoYield){
  const room = rooms[clamp(roomNo, 1, ROOMS) - 1] || rooms[0];
  // the same page reconnecting: its old socket goes first (quietly). Another tab of this browser: "다른 창에서" (4003)
  const old = allConns().filter(o => o !== c && ((c.pageKey && o.pageKey === c.pageKey) || (c.devHash && o.devHash === c.devHash)));
  const freed = old.filter(o => o.room === room).length;
  if (IP_MAX > 0 && c.ip){
    const same = allConns().filter(o => o.ip === c.ip && !old.includes(o)).length;
    if (same >= IP_MAX) return { t: 'full', cap: CAP, why: 'ip' };
  }
  if (room.count - freed >= CAP && !(demoYield && demoYield(room))) return { t: 'full', cap: CAP };
  for (const o of old) retire(o, o.pageKey === c.pageKey ? 4000 : 4003, o.pageKey === c.pageKey ? 'replaced' : 'elsewhere');
  room.join(c);
  if (c.devHash){ const u = userOf(c.devHash, c.dev); u.seen = Date.now(); saveUsers(); }
  return null;
}
export function retire(c, code, reason){
  if (c.dead) return;
  c.dead = true;
  clearTimeout(c.pendAT);
  if (c.room) c.room.leave(c);
  if (c.ws){ try { c.ws.close(code || 1000, reason || ''); } catch (e) { try { c.ws.terminate(); } catch (_) {} } }
}

export function hello(c){
  const now = Date.now(), u = c.user, room = c.room;
  const peers = [];
  for (const p of room.peers.values()){
    if (p === c || !p.st) continue;
    const f = p.full();
    if (p.e && now - p.et < 10000){ f.e = p.e; f.et = p.et; }
    peers.push(f);
  }
  const m = {
    t: 'hello', id: c.id, room: room.no, count: room.count, now, peers,
    chat: CHAT_ON ? 'on' : 'off', canChat: !!c.devHash, chatAt: (u ? u.first : now) + CHAT_WAIT,
    sk: c.sk || undefined, log: room.log, host: c.hostOn ? BRAND : undefined,
    code: u ? u.code : undefined, hat: u && u.hat ? 1 : 0,
    memos: memoDoc.list.slice(-MEMO_SEND), op: c.isOp ? 1 : undefined,
  };
  if (club && club.at + club.dur > now) m.club = { at: club.at, dur: club.dur, in: club.at - now };
  c.send(m);
  c.send(koruMsg(c, { full: true }));
}

// ---- 도토리(코루) ----
function predCur(){ const p = predDoc.cur; return p ? { id: p.id, at: p.at, until: p.until, end: p.end, ref: p.ref } : null; }
function koruMsg(c, extra = {}){
  const u = c.user || { b: 0, i: 0, l: 0, lp: 0 };
  const m = { t: 'koru', b: u.b, i: u.i, l: u.l };
  if (extra.full){
    m.full = true; m.lp = Math.min(RING_MS, u.lp || 0); m.le = RING_MS; m.cur = predCur();
    m.mine = c.devHash && predDoc.cur && predDoc.picks[c.devHash] ? predDoc.picks[c.devHash] : [0, 0, 0];
  }
  for (const k of Object.keys(extra)) if (k !== 'full') m[k] = extra[k];
  return m;
}
// tell every tab of a device (there is normally one) its numbers, and fix what its ant may wear
function pushKoru(devHash, extra){
  for (const o of connsOfDev(devHash)){ o.send(koruMsg(o, extra)); commit(o); }
}
const slow = (c, k, ms) => { const now = Date.now(); if (now - (c.t[k] || 0) < ms) return true; c.t[k] = now; return false; };

function onBuy(c, m){
  if (!c.devHash) return c.send({ t: 'bx', why: 'nodev' });
  const u = c.user, it = ITEM_BY_ID.get(m.i);
  if (!it) return c.send({ t: 'bx', why: 'bad', b: u.b, i: u.i });
  if (u.i & (1 << it.id)) return c.send({ t: 'bx', why: 'have', b: u.b, i: u.i });
  if (slow(c, 'buy', 500)) return c.send({ t: 'bx', why: 'slow', b: u.b, i: u.i });
  if (u.b < it.price) return c.send({ t: 'bx', why: 'poor', b: u.b, i: u.i });
  u.b -= it.price; u.i |= 1 << it.id; saveUsers();
  pushKoru(c.devHash, { bought: it.id });
}
function onLottoAsk(c){
  if (!c.devHash) return c.send({ t: 'lx', why: 'nodev' });
  const u = c.user, base = { b: u.b, i: u.i, l: u.l, lp: Math.min(RING_MS, u.lp || 0) };
  if (slow(c, 'lq', 1500)) return c.send({ t: 'lx', why: 'slow', ...base });
  if (u.l >= LOTTO_MAX) return c.send({ t: 'lx', why: 'full', ...base });
  if ((u.lp || 0) < RING_MS - 3000) return c.send({ t: 'lx', why: 'early', ...base });
  u.l++; u.lp = 0; saveUsers();
  pushKoru(c.devHash, { tk: 1, lp: 0 });
}
function onScratch(c){
  if (!c.devHash) return c.send({ t: 'lx', why: 'nodev' });
  const u = c.user;
  if (slow(c, 'ls', 800)) return c.send({ t: 'lx', why: 'slow', b: u.b, i: u.i, l: u.l });
  if (u.l < 1) return c.send({ t: 'lx', why: 'none', b: u.b, i: u.i, l: u.l });
  const w = Math.random() * 100 < LOTTO_PCT ? LOTTO_WIN : 0;
  u.l--; u.b += w; saveUsers();
  c.send(koruMsg(c, { won: w }));
  for (const o of connsOfDev(c.devHash)) if (o !== c) o.send(koruMsg(o));
  lotShow(c, w);
}
// the ring: time in the 객장 (any room, once per browser) towards the next ticket
let ringSaveN = 0;
setInterval(() => {
  const seen = new Set();
  for (const c of allConns()) if (c.devHash && c.st && !seen.has(c.devHash)){
    seen.add(c.devHash);
    const u = c.user;
    if (u && (u.lp || 0) < RING_MS){ u.lp = Math.min(RING_MS, (u.lp || 0) + 1000); }
  }
  if (seen.size && ++ringSaveN % 15 === 0) saveUsers();
}, 1000);

// ---- 30분 예측 ----
export const demoPicks = new Map();   // demo ant id → picks (counted in the 창구's tally only)
function predOpen(slot){
  const ref = {};
  for (const s of PRED_STOCKS){ const v = boardPrice(s); if (v != null && v > 0) ref[s] = v; }
  if (!Object.keys(ref).length || pricesAge() > 5 * 60000){ predDoc.cur = null; save('pred'); return; }
  predDoc.cur = { id: slot, at: slot, until: slot + PRED_OPEN_MS, end: slot + PRED_SLOT_MS, ref };
  predDoc.picks = {}; demoPicks.clear(); save('pred');
  const m = { t: 'pred', cur: predCur() };
  for (const c of allConns()) c.send(m);
  console.log('[pred] open', new Date(slot).toISOString(), JSON.stringify(ref));
}
async function predSettle(){
  const cur = predDoc.cur;
  if (!cur) return;
  await refreshPrices({ marksOnly: true }).catch(() => {});
  const out = {}, fresh = pricesAge() < 3 * 60000;
  if (fresh) for (const s of Object.keys(cur.ref)){
    const v = boardPrice(s);
    if (v != null) out[s] = v > cur.ref[s] ? 1 : v < cur.ref[s] ? -1 : 0;
  }
  const last = { id: cur.id, end: cur.end, ref: cur.ref, out };
  const mineOf = new Map();
  for (const [h, picks] of Object.entries(predDoc.picks)){
    const u = users[h];
    if (!u || !Array.isArray(picks)) continue;
    let got = 0;
    PRED_STOCKS.forEach((s, i) => { if (picks[i] && out[s] === picks[i]) got = 1; });
    if (got){ u.b += got; }
    mineOf.set(h, [got, u.b, picks]);
  }
  saveUsers();
  predDoc.last = { end: cur.end, out, players: mineOf.size, winners: [...mineOf.values()].filter(v => v[0] > 0).length };   // (for the newsroom)
  predDoc.cur = null; predDoc.picks = {}; demoPicks.clear(); save('pred');
  for (const c of allConns()){
    const mine = c.devHash ? mineOf.get(c.devHash) : null;
    c.send(mine ? { t: 'pres', last, mine } : { t: 'pres', last });
    if (mine && mine[0]) commit(c);
  }
  console.log('[pred] settle', new Date(cur.id).toISOString(), JSON.stringify(out));
}
function onVote(c, m){
  if (!c.devHash) return c.send({ t: 'vx', why: 'nodev' });
  const cur = predDoc.cur, now = Date.now();
  if (!cur || m.r !== cur.id) return c.send({ t: 'vx', why: 'bad' });
  if (now >= cur.until) return c.send({ t: 'vx', why: 'closed' });
  const i = PRED_STOCKS.indexOf(m.s);
  if (i < 0 || !(m.s in cur.ref) || (m.v !== 1 && m.v !== -1)) return c.send({ t: 'vx', why: 'bad' });
  if (slow(c, 'vote', 250)) return c.send({ t: 'vx', why: 'slow' });
  const p = [0, 0, 0]; p[i] = m.v;   // one stock a round: a new pick replaces the old one
  predDoc.picks[c.devHash] = p; save('pred');
  for (const o of connsOfDev(c.devHash)) o.send({ t: 'voted', r: cur.id, p });
}
export function demoVote(id, s, v){
  const cur = predDoc.cur, i = PRED_STOCKS.indexOf(s);
  if (!cur || Date.now() >= cur.until || i < 0 || !(s in cur.ref)) return;
  const p = [0, 0, 0]; p[i] = v; demoPicks.set(id, p);
}
export const predNow = () => predDoc.cur;
// the newsroom's 30분 예측 corner: this round (votes so far) and the last result, in plain words
const PRED_NAME = { SMSN: '삼성전자', SKHX: 'SK하이닉스', SOXL: 'SOXL' };
export function predBrief(){
  const kh = ms => { const d = new Date(ms + 9 * 3600e3); return `${d.getUTCHours()}:${String(d.getUTCMinutes()).padStart(2, '0')}`; };
  const out = {}, cur = predDoc.cur, last = predDoc.last;
  if (cur){
    const n = {}; for (const s of Object.keys(cur.ref)) n[s] = [0, 0];
    for (const p of Object.values(predDoc.picks)) PRED_STOCKS.forEach((s, i) => { if (n[s] && p[i] === 1) n[s][0]++; else if (n[s] && p[i] === -1) n[s][1]++; });
    out.이번_회차 = { 투표_마감: kh(cur.until), 결과: kh(cur.end), 투표: Object.fromEntries(Object.entries(n).map(([s, v]) => [PRED_NAME[s] || s, `오름 ${v[0]}명 · 내림 ${v[1]}명`])) };
  }
  if (last && Date.now() - last.end < 40 * 60e3)
    out.지난_회차 = { 끝난_시각: kh(last.end), 결과: Object.fromEntries(Object.entries(last.out || {}).map(([s, v]) => [PRED_NAME[s] || s, v > 0 ? '올랐어요' : v < 0 ? '내렸어요' : '그대로'])), 참여: last.players, 맞힘: last.winners };
  return Object.keys(out).length ? out : null;
}
function onTally(c){
  if (!(c.isDonor || c.hostOn)) return c.send({ t: 'tx', why: 'sup' });
  if (slow(c, 'tq', 900)) return c.send({ t: 'tx', why: 'slow' });
  const cur = predDoc.cur;
  if (!cur) return c.send({ t: 'tally', cur: null, n: {} });
  const n = {};
  for (const s of Object.keys(cur.ref)) n[s] = [0, 0];
  for (const p of [...Object.values(predDoc.picks), ...demoPicks.values()]){
    PRED_STOCKS.forEach((s, i) => { if (n[s] && p[i] === 1) n[s][0]++; else if (n[s] && p[i] === -1) n[s][1]++; });
  }
  c.send({ t: 'tally', cur: { id: cur.id, until: cur.until, end: cur.end }, n });
}
// on the hour and the half hour: settle the round that ends, open the next
function schedulePred(){
  const now = Date.now(), next = Math.ceil((now + 1) / PRED_SLOT_MS) * PRED_SLOT_MS;
  setTimeout(async () => {
    try {
      if (predDoc.cur && predDoc.cur.end <= Date.now() + 1000) await predSettle();
      predOpen(next);
    } catch (e) { console.error('[pred]', e); }
    schedulePred();
  }, next - now + 50);
}
export function startPred(){
  const now = Date.now(), slot = Math.floor(now / PRED_SLOT_MS) * PRED_SLOT_MS;
  if (predDoc.cur && predDoc.cur.end <= now){ predDoc.cur = null; predDoc.picks = {}; save('pred'); }   // ended while down: void
  if (!predDoc.cur && now < slot + PRED_OPEN_MS) predOpen(slot);   // walked in during a round's 3 minutes
  schedulePred();
}

// ---- 클럽 ----
let club = null, clubAutoAt = 0;
function startClub(why){
  const now = Date.now();
  if (club && club.at + club.dur > now) return false;
  club = { at: now + CLUB_LEAD, dur: CLUB_DUR };
  const m = { t: 'club', at: club.at, dur: club.dur, in: CLUB_LEAD };
  if (why) m.why = why;
  for (const r of rooms) r.send(m);
  return true;
}
// a stock up 1% within a minute → an automatic club for everyone (at most every 30 minutes)
const lastPx = {};
onPrices(() => {
  const now = Date.now();
  for (const [s, label] of [['SMSN', '삼전'], ['SKHX', '하닉'], ['SOXL', 'SOXL']]){
    const v = boardPrice(s), p = lastPx[s];
    lastPx[s] = v != null ? { v, at: now } : p;
    if (v == null || !p || now - p.at > 100000) continue;
    if (v / p.v - 1 >= 0.01 && now - clubAutoAt > CLUB_AUTO_GAP){ if (startClub({ label })) clubAutoAt = now; break; }
  }
});

// ---- operator commands ----
const findCode = arg => (arg || '').toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, 12);
function opCommand(c, text){
  const t = text.normalize('NFKC').trim(), sp = t.indexOf(' ');
  const cmd = (sp < 0 ? t : t.slice(0, sp)).toLowerCase(), arg = sp < 0 ? '' : t.slice(sp + 1).trim();
  if (cmd === '/커피' || cmd === '/커피취소'){
    const on = cmd === '/커피', code = findCode(arg);
    if (!code || !CODE_RE.test(code) || !codeIndex.has(code)) return c.send({ t: 'gift', bad: true, code });
    const h = codeIndex.get(code), u = users[h], had = !!u.hat;
    u.hat = on; saveUsers();
    const live = connsOfDev(h);
    for (const o of live){ o.send({ t: 'hat', on }); commit(o); }
    return c.send({ t: 'gift', code, on, had, live: live.length, miss: 0 });
  }
  if (cmd === '/money'){
    const parts = arg.split(/\s+/).filter(Boolean);
    const code = parts[0] && !/^\d+$/.test(parts[0]) ? findCode(parts[0]) : '';
    const amt = clamp(parseInt(parts.find(p => /^\d+$/.test(p)) || MONEY_STEP, 10) || MONEY_STEP, 1, MONEY_CAP);
    if (!code){
      const u = c.user;
      if (!u) return c.send({ t: 'gotx' });
      const got = Math.max(0, Math.min(amt, MONEY_CAP - u.b));
      u.b += got; saveUsers();
      c.send(koruMsg(c, { got }));
      for (const o of connsOfDev(c.devHash)) if (o !== c) o.send(koruMsg(o));
      return;
    }
    if (!CODE_RE.test(code) || !codeIndex.has(code)) return c.send({ t: 'money', bad: true, code });
    const h = codeIndex.get(code), u = users[h];
    const got = Math.max(0, Math.min(amt, MONEY_CAP - u.b));
    u.b += got; saveUsers();
    const live = connsOfDev(h);
    if (got > 0) for (const o of live) o.send(koruMsg(o, { gift: got }));
    return c.send({ t: 'money', code, got, b: u.b, live: live.length, miss: 0 });
  }
  if (cmd === '/내보내기'){
    const n = arg.replace(/\s+/g, ' ').trim().slice(0, 20);
    if (!n) return c.send({ t: 'kick', n: '', k: 0 });
    let k = 0;
    for (const r of rooms) for (const p of [...r.peers.values()]){
      if (p === c || !p.st || p.st.n !== n) continue;
      k++;
      if (p.demo){ if (p.onKick) p.onKick(); else { r.leave(p); } continue; }
      p.send({ t: 'kicked' });
      retire(p, 4003, 'kicked');
    }
    return c.send({ t: 'kick', n, k });
  }
  if (cmd === '/후원'){
    const n = parseInt(arg.replace(/[^0-9]/g, ''), 10);
    if (!Number.isInteger(n) || n < 1 || n > 10000000) return c.send({ t: 'tipop', bad: true });
    return c.send({ t: 'tipop', amount: n, ahead: showTip(n) });
  }
  if (cmd === '/후원키') return c.send({ t: 'tipop', key: tipKey, path: '/api/tip' });
  if (cmd === '/속보'){   // 시장조치 속보 시험: /속보 vi 005930 [동적] | cb 1 [코스닥] | sidecar [매수] | halt 000660 | brief
    const ev = testAlert(arg);
    const s = studioStatus();
    return c.send({ t: 'alertop', ok: !!ev, studio: s.on, kis: !!s.kis });
  }
  if (cmd === '/제작국' && arg){   // /제작국 뉴스 · /제작국 ping: ask the PC and show what came back
    const kind = arg === '뉴스' ? 'news' : arg === '핑' ? 'ping' : arg;
    const t0 = Date.now();
    ask(kind).then(d => c.send({ t: 'studioop', reply: kind, ms: Date.now() - t0, data: d })).catch(e => c.send({ t: 'studioop', reply: kind, error: e.message }));
    return;
  }
  if (cmd === '/제작국'){ const s = studioStatus(); return c.send({ t: 'studioop', on: s.on, kis: !!s.kis, since: s.since || 0, key: studioKey, path: '/gaekjang/studio' }); }
  if (cmd === '/클럽'){
    if (!startClub(null)) return c.send({ t: 'clubx', left: Math.max(1, Math.ceil((club.at + club.dur - Date.now()) / 1000)) });
    return;
  }
  if (cmd === '/운영' || cmd === '/닉네임'){
    const u = c.user;
    if (!u) return;
    u.hostOff = !u.hostOff; saveUsers();
    c.send(c.hostOn ? { t: 'me', host: BRAND } : { t: 'me' });
    commit(c);
    return;
  }
  c.send({ t: 'cx', why: 'cmd' });
}

// ---- chat ----
function onChat(c, m){
  if (!CHAT_ON) return c.send({ t: 'cx', why: 'off' });
  if (!c.devHash) return c.send({ t: 'cx', why: 'nodev' });
  if (typeof m.m !== 'string') return;
  const text = cleanChat(m.m);
  if (!text) return;
  if (text.startsWith('/') || text.startsWith('／')){
    if (c.isOp) return opCommand(c, text);
    return c.send({ t: 'cx', why: 'cmd' });
  }
  if ([...text].length > CHAT_MAX) return c.send({ t: 'cx', why: 'long' });
  const now = Date.now(), u = c.user;
  if (!c.isOp && now < u.first + CHAT_WAIT) return c.send({ t: 'cx', why: 'wait', left: u.first + CHAT_WAIT - now });
  if (now - c.lastChatAt < CHAT_GAP) return c.send({ t: 'cx', why: 'slow', left: CHAT_GAP - (now - c.lastChatAt) });
  if (text === c.lastChatText && now - c.lastChatAt < SAME_MS) return c.send({ t: 'cx', why: 'same' });
  if (isBlockedText(text)) return c.send({ t: 'cx', why: 'blocked' });
  if (!c.st) return;
  c.lastChatAt = now; c.lastChatText = text;
  say(c, text);
}

// ---- the 메모판 ----
const kstDay = t => Math.floor((t + 9 * 3600000) / 86400000);
function onMemo(c, m){
  if (!c.devHash) return c.send({ t: 'mx', why: 'nodev' });
  if (typeof m.m !== 'string') return;
  const text = cleanChat(m.m).replace(/\s+/g, ' ').trim();
  if (!text) return c.send({ t: 'mx', why: 'empty' });
  if ([...text].length > MEMO_MAX) return c.send({ t: 'mx', why: 'long' });
  const now = Date.now(), u = c.user;
  if (!c.isOp && now < u.first + CHAT_WAIT) return c.send({ t: 'mx', why: 'wait', left: u.first + CHAT_WAIT - now });
  if (!c.isOp && now - (u.memoAt || 0) < MEMO_GAP) return c.send({ t: 'mx', why: 'slow', left: MEMO_GAP - (now - u.memoAt) });
  const day = kstDay(now);
  if (!c.isOp && u.memoDay === day && (u.memoN || 0) >= MEMO_DAY) return c.send({ t: 'mx', why: 'day' });
  if (isBlockedText(text)) return c.send({ t: 'mx', why: 'blocked' });
  if (!c.st) return;
  u.memoAt = now; u.memoN = u.memoDay === day ? (u.memoN || 0) + 1 : 1; u.memoDay = day; saveUsers();
  const memo = { id: ++memoDoc.seq, n: c.hostOn ? BRAND : c.st.n, m: text, c: Number.isInteger(m.c) && m.c >= 0 && m.c < MEMO_COLORS ? m.c : 0, t: now };
  memoDoc.list.push(memo);
  if (memoDoc.list.length > MEMO_KEEP) memoDoc.list.splice(0, memoDoc.list.length - MEMO_KEEP);
  save('memos');
  for (const r of rooms) r.send({ t: 'memo', memo });
  c.send({ t: 'memook', id: memo.id });
}
function onMemoDel(c, m){
  if (!c.isOp || !Number.isInteger(m.id)) return;
  const i = memoDoc.list.findIndex(x => x.id === m.id);
  if (i < 0) return;
  memoDoc.list.splice(i, 1); save('memos');
  for (const r of rooms) r.send({ t: 'mdel', id: m.id });
}

// ---- one message from a page ----
export function onMessage(c, data){
  if (c.dead) return;
  if (data === 'ping'){ c.sendRaw('pong'); return; }
  let m; try { m = JSON.parse(data); } catch (e) { return; }
  if (!m || typeof m !== 'object') return;
  switch (m.t){
    case 's': applyState(c, m); break;
    case 'e': emote(c, m.e); break;
    case 'c': onChat(c, m); break;
    case 'kq': if (!slow(c, 'kq', 1000)) c.send(koruMsg(c, { full: true })); break;
    case 'buy': onBuy(c, m); break;
    case 'lq': onLottoAsk(c); break;
    case 'ls': onScratch(c); break;
    case 'v': onVote(c, m); break;
    case 'tq': onTally(c); break;
    case 'memo': onMemo(c, m); break;
    case 'mdel': onMemoDel(c, m); break;
  }
}
