// f-net: the shared room (WebSocket), state sync, chat bar + slash commands, toasts, chat log (fold / drag / hold),
// TIP lines, block list, peers (upsert / remove / follow-way), head count, gate (full rooms, other tab, kicked).
// Wire protocol: see PROTOCOL-client.md (kept exactly as the reference).
import { G, $ } from './g.js';
const T = window.THREE;

// ---- limits / timings (same as the server) ----
const FULL_RETRY_MS = 20000;   // every room full: look for a spot about this often
const SEND_MS = 150;           // my state at most ~7x/s, only changed fields
const STEP_MAX = 1.5;          // the server moves an ant at most 2 per message: bigger jumps go out in steps
const PING_MS = 25000;
const DEAD_MS = 70000;         // nothing heard this long -> reconnect
const HIDDEN_MS = 120000;      // background tab gives its spot back after 2 min
const SOLO_AFTER_MS = 10000;   // not in a room after this long -> "혼자 보는 중"
const AVG_GAP_MS = 1500;       // 평단 changes spaced out (server penalises < 1s)
const CHAT_MAX = 30, CHAT_GAP_MS = 3000;
const EMOTE_GAP_MS = 600;
const LOG_MAX = 20, LOG_OPEN_KEY = 'gaemi-log', LOG_POS_KEY = 'gaemi-logpos', BLOCK_KEY = 'gaemi-block';
const TIPS = ['채팅창에 차단기능을 사용하세요.', '원금이 보장되는 예금이라는 상품도 있어요.'];
const TIP_MS = 5 * 60 * 1000;
// the card's pinned line (instead of tips mixed into the talk): one at a time, every 12 s
const PINS = ['채팅에서 다른 개미의 말을 누르면 차단할 수 있어요', '뒤쪽 메모판에 한 줄 남겨 보세요 (M)', '뉴스룸 화면의 듣기를 누르면 앵커가 읽어 줘요',
  '♪ 버튼으로 라운지 음악을 고를 수 있어요', '빈자리(E)를 누르면 가까운 자리로 가서 앉아요', '원금이 보장되는 예금이라는 상품도 있어요'];
const PIN_MS = 12000, QUIET_MS = 25000;
const QUICK = ['ㅋㅋㅋ', '가즈아', '존버', '반가워요'];
// a steady colour per name (the same ant always reads the same)
const NAME_COLS = ['#f2c94c', '#7fd3a8', '#ff9fb1', '#8fb8ff', '#c9a8ff', '#ffb57a', '#6fd6e0', '#e3dc8a'];
const nameCol = n => { let h = 7; for (const ch of String(n)) h = (h * 31 + ch.codePointAt(0)) >>> 0; return NAME_COLS[h % NAME_COLS.length]; };
const WAY_LEAD = 0.6, WAY_GAIN = 0.6, WAY_SNAP = 8;
const SK_RE = /^[0-9a-f]{12}$/;
const CHAT_PH = { offline: '연결되면 쓸 수 있어요', ok: '응원 한마디' };
const CX_TEXT = {
  wait: '들어오고 1분 뒤부터 쓸 수 있어요', slow: '조금 천천히 보내 주세요', same: '같은 말은 잠시 뒤에 다시 보낼 수 있어요',
  long: '30자까지 쓸 수 있어요', blocked: '링크·연락처·홍보·욕설은 보낼 수 없어요', off: '지금은 채팅이 꺼져 있어요',
  nodev: '이 브라우저에서는 채팅을 쓸 수 없어요', cmd: "'/'로 시작하는 말은 보낼 수 없어요",
};

// ---- module state (G.ws / G.roomNo / G.blocked / G.logSel live on G only) ----
const others = new Map();                          // peer id -> Avatar
const blockedSk = new Set(), blockedNames = new Map();
const logNodes = new Map();                        // log line -> its <li>
const fullTried = new Set();                       // rooms that said "full" since we were last inside one
let wsBase = '', PAGE_KEY = '', DEVICE_KEY = '';
let myId = null, retryN = 0, paused = false, sent = null, away = false, kickedNote = false;
let retryT = 0, soloT = 0, clearT = 0, hiddenT = 0, lastHeard = 0, lastSent = 0, lastAvgSent = 0, lastEmote = 0;
let chatMode = 'on', chatAtLocal = Infinity, canChat = false, lastChatSent = 0, lastChatText = '', chatTimer = 0, toastT = 0;
let logLines = [], mySk = '', logOpen = true, logEmpty = null, blockedSig = null, tipK = -1;
let logDrag = null, logDragged = false, logPos = null, logHold = false, logHover = false, logPending = false, logWaiting = 0;
let canPlaceLog = null, phoneHud = null, lotP = null, pinText = null, chatCountEl = null, quickBtns = [], dockEl = null, placeCentre = () => {};
// DOM (looked up in init)
let bottomStack, chatLog, logList, logToggle, blockedBtn, blockedPanel, appEl, logNew;
let bottomBar, chatBar, chatInput, chatSend, toastEl, countEl, dotEl, countBox, countSr, gateEl, gateTitle, gateText, gateAgain;

// ---- keys ----
function hex32(){ const b = new Uint8Array(16); crypto.getRandomValues(b); return Array.from(b, v => v.toString(16).padStart(2, '0')).join(''); }
function deviceKey(){
  try {
    let v = localStorage.getItem('gaemi-dev');
    if (!/^[0-9a-f]{32}$/.test(v || '')){ v = hex32(); localStorage.setItem('gaemi-dev', v); }
    return v;
  } catch (e) { return hex32(); }
}
function pickWsBase(){
  // a local copy may point elsewhere: ?ws=ws://127.0.0.1:8787
  const local = location.protocol === 'file:' || /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  const q = local ? new URLSearchParams(location.search).get('ws') : null;
  return q && /^wss?:\/\/[\w.:\-\[\]]+$/.test(q) ? q : G.WS_BASE;
}

// ---- block list (this browser only, by speaker key; [sk, name], at most 300) ----
function loadBlocks(){
  try {
    const arr = JSON.parse(localStorage.getItem(BLOCK_KEY) || '[]');
    if (!Array.isArray(arr)) return;
    for (const v of arr.slice(-300)){
      const sk = typeof v === 'string' ? v : Array.isArray(v) ? v[0] : null;
      if (typeof sk !== 'string' || !SK_RE.test(sk)) continue;
      blockedSk.add(sk); blockedNames.set(sk, Array.isArray(v) && typeof v[1] === 'string' ? v[1].slice(0, 16) : '');
    }
  } catch (e) {}
}
function saveBlocks(){
  try { localStorage.setItem(BLOCK_KEY, JSON.stringify([...blockedSk].slice(-300).map(sk => [sk, blockedNames.get(sk) || '']))); } catch (e) {}
}
function isHidden(av){ return !!(av && av.sk && blockedSk.has(av.sk)); }

// ---- my state out ----
const r2 = v => Math.round(v * 100) / 100;
function isOpen(){ return !!(G.ws && G.ws.readyState === 1 && myId); }
function myState(){
  const me = G.me, pl = G.player, mi = G.myItem;
  return { n: me.name, c: me.color, v: pl.look, x: r2(pl.x), z: r2(pl.z), r: r2(G.wrapA(pl.r)),
    s: pl.sitting ? 1 : 0, g: mi('g'), b: mi('b'), k: mi('k'), w: mi('w'),
    h: me.hatOff ? 0 : 1, o: me.shadesOff ? 0 : 1, a: me.avg ? [me.avg.s, me.avg.p] : null };
}
function sendState(force){
  const ws = G.ws;
  if (!isOpen() || ws.bufferedAmount > 65536) return;
  const now = performance.now();
  if (!force && now - lastSent < SEND_MS) return;
  const st = myState(), out = { t: 's' };
  if (sent){
    const dx = st.x - sent.x, dz = st.z - sent.z, d = Math.hypot(dx, dz);
    if (d > STEP_MAX){ st.x = r2(sent.x + dx * STEP_MAX / d); st.z = r2(sent.z + dz * STEP_MAX / d); }
  }
  let any = false;
  for (const k of Object.keys(st)){
    if (sent && JSON.stringify(st[k]) === JSON.stringify(sent[k])) continue;
    if (k === 'a' && sent && now - lastAvgSent < AVG_GAP_MS){ st.a = sent.a; continue; }   // goes on a later frame
    out[k] = st[k]; any = true;
  }
  if (!any) return;
  if (G.hasOwn(out, 'a')) lastAvgSent = now;
  ws.send(JSON.stringify(out)); sent = st; lastSent = now;
}
function sendEmote(id){
  const now = performance.now();
  if (!isOpen() || now - lastEmote < EMOTE_GAP_MS) return;
  lastEmote = now; G.ws.send(JSON.stringify({ t: 'e', e: id }));
}

// ---- chat ----
function cleanChatText(v){
  if (typeof v !== 'string') return '';
  const t = v.replace(/[\t\n\r\f\v]+/g, ' ')
    .replace(/[\u0000-\u001f\u007f-\u009f\u00ad\u061c\u115f\u1160\u180e\u200b-\u200f\u202a-\u202e\u2060-\u206f\u3164\ufeff\uffa0]/g, '')
    .replace(/[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefe\u{10800}-\u{10fff}\u{1e800}-\u{1efff}]/gu, '')
    .replace(/\s+/g, ' ').trim();
  return [...t].slice(0, CHAT_MAX).join('');
}
function toast(msg){
  toastEl.textContent = msg; toastEl.hidden = false;
  clearTimeout(toastT); toastT = setTimeout(() => { toastEl.hidden = true; }, 2800);
}
function chatState(){
  if (G.blocked) return 'gate';
  if (chatMode === 'off') return 'off';
  if (!isOpen()) return 'offline';
  if (!canChat) return 'off';
  if (Date.now() < chatAtLocal) return 'wait';
  return 'ok';
}
function renderChat(){
  clearTimeout(chatTimer);
  const st = chatState();
  bottomStack.hidden = st === 'gate';
  if (dockEl) dockEl.hidden = st === 'gate';
  chatLog.hidden = chatMode === 'off' || st === 'gate';   // (may sit outside the stack when moved on a PC)
  chatBar.hidden = st === 'off' || st === 'gate';
  if (chatBar.hidden) return;
  if (st === 'wait'){
    const left = chatAtLocal - Date.now();
    chatInput.placeholder = Math.ceil(left / 1000) + '초 뒤부터 쓸 수 있어요';
    chatTimer = setTimeout(renderChat, (left % 1000 || 1000) + 5);
  } else chatInput.placeholder = CHAT_PH[st] || '';
  chatInput.disabled = st !== 'ok';
  chatSend.disabled = st !== 'ok' || !chatInput.value.trim();
}
// /응원봉 /죽창 /가방: my state (g), never a chat line
const cmdOf = text => text.normalize('NFKC').replace(/\s+/g, '');
const ITEM_CMDS = { '/응원봉': 'glow', '/죽창': 'spear', '/가방': 'bag' };
// only what I bought (the room checks too); one thing per slot; a head thing takes off the 후원 모자
function toggleItem(kind, fromPanel){
  const it = G.hasOwn(G.ITEM_OF, kind) ? G.ITEM_OF[kind] : null;
  if (!it) return;
  const me = G.me;
  if (!G.KORU.known){ toast('내 아이템을 확인하는 중이에요. 잠시 뒤에 다시 해 주세요'); return; }
  if (!G.owns(it.id)){ toast(G.eun(it.name) + ' 편의점에서 ' + it.price + G.COIN + '에 살 수 있어요 (객장 뒤쪽 오른편 구석)'); return; }
  const on = me.wear[it.slot] !== it.id, verb = it.verb || G.SLOT_VERB[it.slot];
  me.wear[it.slot] = on ? it.id : 0;
  const hatOff = on && it.slot === 'w' && me.hat && !me.hatOff;
  if (hatOff) me.hatOff = true;
  G.saveMe();
  G.wearMine(); G.player.setHat(me.hat && !me.hatOff);
  sendState(true);
  toast(on ? G.eul(it.name) + ' ' + verb[0] + (hatOff ? ' (후원 모자는 벗었어요)' : fromPanel ? '' : ' 다시 치면 내려놔요')
    : G.eul(it.name) + ' ' + verb[1]);
  G.renderKoru();
}
function sendChat(){
  if (chatState() !== 'ok') return;
  const text = cleanChatText(chatInput.value);
  if (!text) return;
  const kind = ITEM_CMDS[cmdOf(text)];
  if (kind){ chatInput.value = ''; chatSend.disabled = true; toggleItem(kind); return; }
  if (Date.now() - lastChatSent < CHAT_GAP_MS){ toast('조금 천천히 보내 주세요'); return; }
  G.ws.send(JSON.stringify({ t: 'c', m: text }));
  lastChatSent = Date.now(); lastChatText = text;
  chatInput.value = ''; chatSend.disabled = true; renderChatCount();
}
// the room turned a line down: say why, give the words back
function onChatRefused(m){
  const why = typeof m.why === 'string' && G.hasOwn(CX_TEXT, m.why) ? m.why : null;
  if (!why) return;
  if (why === 'off') chatMode = 'off';
  else if (why === 'nodev') canChat = false;
  else if (why === 'wait' && Number.isFinite(m.left)) chatAtLocal = Date.now() + Math.max(0, m.left);
  if (why === 'slow' && Number.isFinite(m.left)) lastChatSent = Date.now() + m.left - CHAT_GAP_MS;
  else if (['same', 'long', 'blocked'].includes(why)) lastChatSent = 0;
  if (['wait', 'slow', 'same', 'long', 'blocked', 'cmd'].includes(why) && !chatInput.value && lastChatText) chatInput.value = lastChatText;
  toast(CX_TEXT[why]);
  renderChat();
}
function clampInput(){ const cs = [...chatInput.value]; if (cs.length > CHAT_MAX) chatInput.value = cs.slice(0, CHAT_MAX).join(''); }
// phones: keep the bar above the on-screen keyboard
function placeChatBar(){
  const vv = window.visualViewport;
  const kb = vv ? Math.max(0, window.innerHeight - vv.height - vv.offsetTop) : 0;
  bottomStack.style.bottom = kb > 60 ? (kb + 8) + 'px' : '';
  placeCentre();
}

// ---- chat log ----
function applyLogOpen(){ chatLog.classList.toggle('closed', !logOpen); logToggle.setAttribute('aria-expanded', String(logOpen)); }
function placeLog(left, bottom){
  if (chatLog.parentNode !== appEl){
    appEl.appendChild(chatLog);
    if (logDrag) try { logToggle.setPointerCapture(logDrag.id); } catch (e) {}   // moving it drops the capture
  }
  chatLog.classList.add('placed');
  const w = chatLog.offsetWidth, h = chatLog.offsetHeight;
  left = Math.max(8, Math.min(innerWidth - w - 8, left));
  bottom = Math.max(8, Math.min(innerHeight - h - 8, bottom));
  chatLog.style.left = left + 'px'; chatLog.style.bottom = bottom + 'px';
  return [left, bottom];
}
function unplaceLog(){
  logPos = null;
  try { localStorage.removeItem(LOG_POS_KEY); } catch (e) {}
  chatLog.classList.remove('placed'); chatLog.style.left = chatLog.style.bottom = '';
  if (chatLog.parentNode !== bottomStack) bottomStack.insertBefore(chatLog, bottomBar);
}
function applyLogPos(){
  if (!logPos || !canPlaceLog || !canPlaceLog.matches){ if (chatLog.classList.contains('placed')) unplaceLog(); return; }
  placeLog(logPos.x * innerWidth, logPos.b * innerHeight);
}
function moveLogDrag(e){
  if (!logDrag || e.pointerId !== logDrag.id) return;
  const dx = e.clientX - logDrag.sx, dy = e.clientY - logDrag.sy;
  if (!logDrag.moved && Math.hypot(dx, dy) < 5) return;
  logDrag.moved = true;
  placeLog(logDrag.left + dx, logDrag.bottom - dy);
}
function endLogDrag(e){
  if (!logDrag || e.pointerId !== logDrag.id) return;
  const moved = logDrag.moved; logDrag = null;
  window.removeEventListener('pointermove', moveLogDrag);
  window.removeEventListener('pointerup', endLogDrag);
  window.removeEventListener('pointercancel', endLogDrag);
  if (!moved) return;
  logDragged = true; setTimeout(() => { logDragged = false; }, 0);   // skip the click after a drag
  const r = chatLog.getBoundingClientRect();
  logPos = { x: r.left / innerWidth, b: (innerHeight - r.bottom) / innerHeight };
  try { localStorage.setItem(LOG_POS_KEY, JSON.stringify(logPos)); } catch (err) {}
}
// new lines wait while the log is pressed, hovered by the mouse, or a line is picked
const logFree = () => !logHold && !logHover && !G.logSel;
function logRelease(){
  if (!logHold) return;
  logHold = false;
  if (logPending) setTimeout(() => { if (logPending && logFree()) renderLog(false); }, 300);
}
// the pinned line: turns over every PIN_MS on the clock (so everyone reads the same one)
let pinK = -1;
function postTip(now){
  const k = Math.floor(now / PIN_MS);
  if (k === pinK || !pinText) return;
  pinK = k;
  pinText.classList.add('out');
  setTimeout(() => { pinText.textContent = PINS[k % PINS.length]; pinText.classList.remove('out'); }, pinText.textContent ? 350 : 0);
}
// quiet for a while: the log folds to its last two lines and fades; a new line, a hover or the box brings it back
let quietT = 0;
function wake(){
  chatLog.classList.remove('quiet');
  clearTimeout(quietT);
  quietT = setTimeout(() => {
    if (logOpen && !logHover && !logHold && !G.logSel && document.activeElement !== chatInput) chatLog.classList.add('quiet');
    else wake();
  }, QUIET_MS);
}
// the letters left and the wait before the next line (a ring round the send button)
function renderChatCount(){
  if (!chatCountEl) return;
  chatCountEl.textContent = [...chatInput.value].length + '/' + CHAT_MAX;
}
function coolLoop(){
  const now = Date.now(), st = chatState();
  let f = 0;
  if (st === 'wait') f = Math.min(1, (chatAtLocal - now) / 60000);
  else if (now - lastChatSent < CHAT_GAP_MS) f = 1 - (now - lastChatSent) / CHAT_GAP_MS;
  chatSend.classList.toggle('cool', f > 0);
  if (f > 0) chatSend.style.setProperty('--cd', f.toFixed(3));
  for (const b of quickBtns) b.disabled = st !== 'ok' || f > 0;
  requestAnimationFrame(coolLoop);
}
function sendQuick(text){
  if (chatState() !== 'ok' || Date.now() - lastChatSent < CHAT_GAP_MS) return;
  chatInput.value = text; sendChat(); renderChatCount();
}
function addLog(l){
  logLines.push(l);
  if (!l.tip) wake();
  if (logLines.length > LOG_MAX) logLines.splice(0, logLines.length - LOG_MAX);
  if (!logFree()){ logPending = true; logNew.textContent = '새 말 ' + Math.min(++logWaiting, LOG_MAX); logNew.hidden = false; return; }
  renderLog(false);
}
function logNode(l){
  let li = logNodes.get(l);
  if (li) return li;
  li = document.createElement('li');
  if (l.tip || l.note){
    li.classList.add(l.tip ? 'tip' : 'note');
    if (l.note === 'op' || l.note === 'pred') li.classList.add(l.note);
    const kind = l.tip ? 'tip' : l.note === 'op' || l.note === 'pred' ? l.note : 'hat';
    const chip = document.createElement('span'); chip.className = 'note-chip ' + kind;
    chip.textContent = { tip: '팁', pred: '예측', op: '운영', hat: '후원' }[kind];
    const msg = document.createElement('span'); msg.className = 'msg'; msg.textContent = l.m;
    li.append(chip, msg); logNodes.set(l, li);
    return li;
  }
  const mine = !!(l.me || (mySk && l.sk === mySk));
  if (mine) li.classList.add('mine'); else if (!l.sk) li.classList.add('nosk');
  if (l.n === G.BRAND) li.classList.add('host');
  if (Number.isFinite(l.t)) li.title = G.kstHM(l.t);
  const who = document.createElement('span'); who.className = 'who'; who.textContent = mine ? '나 · ' + l.n : l.n;
  if (!mine && l.n !== G.BRAND) who.style.color = nameCol(l.n);
  const msg = document.createElement('span'); msg.className = 'msg'; msg.textContent = l.m;
  if (l.hat){ const chip = document.createElement('span'); chip.className = 'sup-chip'; chip.textContent = '후원'; li.append(chip); }
  li.append(who, msg);
  if (!mine && l.sk){
    li.tabIndex = 0;
    const b = document.createElement('button'); b.type = 'button'; b.className = 'blk'; b.textContent = '차단';
    b.setAttribute('aria-label', l.n + ' 차단하기');
    b.addEventListener('click', ev => { ev.stopPropagation(); blockSk(l.sk, l.n); });
    li.appendChild(b);
    li.addEventListener('click', () => pickLine(l));
    li.addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' '){ ev.preventDefault(); pickLine(l); } });
  }
  logNodes.set(l, li);
  return li;
}
function pickLine(l){
  G.logSel = G.logSel === l ? null : l;
  if (!G.logSel){ renderLog(false); return; }
  for (const [x, li] of logNodes) li.classList.toggle('sel', x === G.logSel);
}
function renderLog(jump){
  logPending = false;
  if (logWaiting){ logWaiting = 0; logNew.hidden = true; logNew.textContent = ''; }
  const prev = logList.scrollTop, atEnd = prev + logList.clientHeight >= logList.scrollHeight - 4;
  const shown = logLines.filter(l => !(l.sk && blockedSk.has(l.sk))), keep = new Set(shown);
  for (const [l, li] of logNodes) if (!keep.has(l)){ li.remove(); logNodes.delete(l); }
  if (G.logSel && !keep.has(G.logSel)) G.logSel = null;
  if (!shown.length){
    if (!logEmpty){ logEmpty = document.createElement('li'); logEmpty.className = 'empty'; logEmpty.textContent = '아직 채팅이 없어요'; }
    if (logEmpty.parentNode !== logList) logList.appendChild(logEmpty);
  } else if (logEmpty && logEmpty.parentNode) logEmpty.remove();
  shown.forEach((l, i) => {
    const li = logNode(l);
    if (logList.children[i] !== li) logList.insertBefore(li, logList.children[i] || null);
    li.classList.toggle('sel', l === G.logSel);
  });
  logList.scrollTop = jump || atEnd || !logOpen ? logList.scrollHeight : prev;
  renderBlocked();
}
function blockSk(sk, name){
  if (!sk || blockedSk.has(sk)) return;
  blockedSk.add(sk); blockedNames.set(sk, name || ''); saveBlocks();
  others.forEach(av => { if (av.sk === sk) av.hush(); });
  G.logSel = null; renderLog(false);
  toast('차단했어요. 이 개미가 하는 말은 이제 안 보여요.');
}
function unblockSk(sk){
  if (!blockedSk.delete(sk)) return;
  blockedNames.delete(sk); saveBlocks(); renderLog(false);
  toast('차단을 풀었어요. 이제 이 개미가 하는 말이 보여요.');
}
function renderBlocked(){
  const n = blockedSk.size;
  blockedBtn.hidden = !n; blockedBtn.textContent = '차단 ' + n;
  if (!n) blockedPanel.hidden = true;
  blockedBtn.setAttribute('aria-expanded', String(!blockedPanel.hidden));
  if (blockedPanel.hidden){ blockedSig = null; return; }
  const sig = [...blockedSk].join(',');   // rebuilt only when the list changed
  if (sig === blockedSig) return;
  blockedSig = sig;
  blockedPanel.textContent = '';
  const p = document.createElement('p'); p.textContent = '차단한 개미 · 이 브라우저에서만 가려져요'; blockedPanel.appendChild(p);
  for (const sk of [...blockedSk].reverse()){
    const label = blockedNames.get(sk) || '이름 모름';
    const row = document.createElement('div'); row.className = 'blocked-row';
    const nm = document.createElement('span'); nm.textContent = label;
    const b = document.createElement('button'); b.type = 'button'; b.textContent = '풀기';
    b.setAttribute('aria-label', label + ' 차단 풀기');
    b.addEventListener('click', () => unblockSk(sk));
    row.append(nm, b); blockedPanel.appendChild(row);
  }
}

// ---- peers ----
function cleanName(v){
  const s = typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '').trim().slice(0, 16) : '';
  return s || '이름 없는 개미';
}
function num(v, a, b, d){ return typeof v === 'number' && isFinite(v) ? Math.max(a, Math.min(b, v)) : d; }
function int(v, n){ return Number.isInteger(v) ? ((v % n) + n) % n : 0; }
function avgOf(a){ return Array.isArray(a) ? G.cleanAvg({ s: a[0], p: a[1] }) : null; }
const WEAR_SLOTS = ['b', 'k', 'w'];
// a full state makes a new ant; after that only the fields that came in are applied
function upsertPeer(p){
  if (!p || typeof p !== 'object' || typeof p.id !== 'string' || p.id === myId) return null;
  const hasOwn = G.hasOwn, ROOM = G.ROOM, nBody = G.BODY.length;
  let av = others.get(p.id);
  // body colour and look are baked into the model: rebuilt in place (same avatar)
  if (av && (hasOwn(p, 'c') || hasOwn(p, 'v'))) av.setLook(hasOwn(p, 'v') ? p.v : av.look, hasOwn(p, 'c') ? int(p.c, nBody) : av.color);
  if (!av){
    if (typeof p.n !== 'string' || !Number.isInteger(p.c) || typeof p.x !== 'number' || typeof p.z !== 'number') return null;
    av = new G.Avatar({ name: cleanName(p.n), color: int(p.c, nBody), look: p.v, avg: avgOf(p.a), shadesOff: p.so === 1,
      x: num(p.x, ROOM.x0, ROOM.x1, 0), z: num(p.z, ROOM.z0, ROOM.z1, 6), r: G.wrapA(num(p.r, -10, 10, Math.PI)) });
    av.sitting = p.s === 1;
    av.setProp(p.g);
    for (const f of WEAR_SLOTS) av.setWear(f, p[f] || 0);
    av.setHat(p.hat === 1);
    av.g.userData.peerId = p.id;
    if (typeof p.sk === 'string' && SK_RE.test(p.sk)) av.sk = p.sk;
    others.set(p.id, av);
    return av;
  }
  if (hasOwn(p, 'so')) av.wearShades(p.so === 1);
  if (hasOwn(p, 'n')) av.setName(cleanName(p.n));
  if (hasOwn(p, 'a')) av.setAvg(avgOf(p.a));
  if (hasOwn(p, 'x')) av.tx = num(p.x, ROOM.x0, ROOM.x1, av.tx);
  if (hasOwn(p, 'z')) av.tz = num(p.z, ROOM.z0, ROOM.z1, av.tz);
  if (hasOwn(p, 'x') || hasOwn(p, 'z')) addWay(av);
  if (hasOwn(p, 'r')) av.tr = G.wrapA(num(p.r, -10, 10, av.tr));
  if (hasOwn(p, 's')) av.sitting = p.s === 1;
  if (hasOwn(p, 'g')) av.setProp(p.g);
  for (const f of WEAR_SLOTS) if (hasOwn(p, f)) av.setWear(f, p[f]);
  if (hasOwn(p, 'hat')) av.setHat(p.hat === 1);
  return av;
}
function removePeer(id){ const av = others.get(id); if (av){ av.dispose(); others.delete(id); } }
function clearPeers(){ for (const id of [...others.keys()]) removePeer(id); }

// ---- head count ----
function renderCount(){
  const st = G.roomState, live = st === 'live', tiny = !!(phoneHud && phoneHud.matches);
  const full = live ? (G.ROOMS > 1 ? G.roomNo + '번방 ' : '') + G.roomCount + '명 함께 보는 중'
    : st === 'solo' ? '혼자 보는 중' : st === 'full' ? '객장이 가득 찼어요' : '연결 중';
  countEl.textContent = !tiny ? full : live ? String(G.roomCount) : st === 'solo' ? '혼자' : st === 'full' ? '가득' : '';
  if (tiny) countEl.setAttribute('aria-hidden', 'true'); else countEl.removeAttribute('aria-hidden');
  countSr.textContent = tiny ? full : '';
  countBox.title = full;
  dotEl.classList.toggle('live', live);
}
function setRoom(state, count){
  const n = Number.isInteger(count) && count > 0 ? count : G.roomCount;
  if (state === G.roomState && n === G.roomCount) return;
  G.roomState = state; G.roomCount = n;
  renderCount();
}

// ---- server -> client ----
function onHello(m){
  const me = G.me;
  myId = typeof m.id === 'string' ? m.id : null;
  if (Number.isInteger(m.room)) G.roomNo = m.room;
  fullTried.clear();
  retryN = 0; sent = null;
  unblock();
  clearTimeout(clearT); clearTimeout(soloT);
  const here = new Set();
  if (Array.isArray(m.peers)) for (const p of m.peers){
    const av = upsertPeer(p);
    if (!av) continue;
    here.add(p.id);
    // an emote already running plays for the time it has left (et, now: server times)
    if (G.hasOwn(G.EMOTES, p.e) && Number.isFinite(p.et) && Number.isFinite(m.now)){
      const age = m.now - p.et;
      if (age >= 0 && age < G.EMOTES[p.e].dur * 1000){ av.play(p.e); av.emoteAt = performance.now() - age; av.lastEt = p.et; }
    }
  }
  for (const id of [...others.keys()]) if (!here.has(id)) removePeer(id);
  setRoom('live', Math.max(1, m.count | 0));
  chatMode = m.chat === 'off' ? 'off' : 'on';
  const skew = Number.isFinite(m.now) ? Date.now() - m.now : 0;
  G.srvSkew = skew; G.pred.sending = false; G.KORU.buying = 0;
  chatAtLocal = Number.isFinite(m.chatAt) ? m.chatAt + skew : Date.now() + 60000;
  canChat = m.canChat === true;
  mySk = typeof m.sk === 'string' && SK_RE.test(m.sk) ? m.sk : '';
  if (Array.isArray(m.log)){
    logLines = m.log.slice(-LOG_MAX).map(l => l && typeof l === 'object'
      ? { n: cleanName(l.n), sk: typeof l.sk === 'string' && SK_RE.test(l.sk) ? l.sk : '', m: cleanChatText(l.m), t: Number(l.t), hat: l.hat === 1 }
      : null).filter(l => l && l.m);
    G.logSel = null; renderLog(true);
  }
  renderChat();
  tipK = -1; postTip(Date.now());
  setHost(typeof m.host === 'string' ? cleanName(m.host) : null);
  if (m.club && typeof m.club === 'object') G.onClub(m.club, true);
  if (typeof m.code === 'string' && G.CODE_RE.test(m.code) && m.code !== me.code){ me.code = m.code; G.saveMe(); }
  const hadHat = !!me.hat;
  G.setMyHat(m.hat === 1);
  if (!hadHat && me.hat) G.thankForHat();
  sendState(true);   // whole state, also after every reconnect
}
// the operator name: the room decides; shown only on my own ant
function setHost(name){ G.hostName = name; G.player.setName(G.hostName || G.me.name); G.renderKoru(); G.consultRecheck(); }
function onMe(m){
  const on = typeof m.host === 'string';
  setHost(on ? cleanName(m.host) : null);
  lastChatSent = 0; lastChatText = '';
  toast(on ? '닉네임이 바뀌었어요: ' + G.hostName : '원래 닉네임으로 돌아왔어요.');
}
function onTick(m){
  if (Array.isArray(m.up)) for (const p of m.up) upsertPeer(p);
  if (Array.isArray(m.emo)) for (const e of m.emo){
    if (!e || typeof e.id !== 'string' || e.id === myId) continue;
    const av = others.get(e.id);
    if (!av || !G.hasOwn(G.EMOTES, e.e) || (e.et != null && e.et === av.lastEt)) continue;
    av.lastEt = e.et; av.play(e.e);
  }
  if (Array.isArray(m.lot) && G.FEATURES.koru) for (const e of m.lot){
    if (!e || typeof e.id !== 'string' || e.id === myId || !Number.isInteger(e.w) || e.w < 0 || e.w > 99) continue;
    const av = others.get(e.id);
    if (av) av.lotto(e.w);
  }
  if (Array.isArray(m.chat)) for (const c of m.chat){
    if (!c || typeof c.id !== 'string') continue;
    const text = cleanChatText(c.m);
    if (!text) continue;
    if (c.id === myId){
      G.player.say(text);
      addLog({ n: G.hostName || G.me.name, sk: mySk, m: text, t: Date.now(), me: true, hat: !!G.me.hat });
      continue;
    }
    const av = others.get(c.id);
    if (!av) continue;
    addLog({ n: av.name, sk: av.sk || '', m: text, t: Date.now(), hat: c.hat === 1 || !!(av.hat && av.hat.visible) });
    if (!isHidden(av)) av.say(text);
  }
  if (Array.isArray(m.left)) for (const id of m.left) if (typeof id === 'string') removePeer(id);
  if (Number.isInteger(m.count)) setRoom('live', Math.max(1, m.count));
}
function onMessage(data){
  lastHeard = Date.now();
  if (typeof data !== 'string' || data === 'pong') return;
  let m; try { m = JSON.parse(data); } catch (e) { return; }
  if (!m || typeof m !== 'object') return;
  switch (m.t){
    case 'tick': onTick(m); break;
    case 'hello': onHello(m); if (G.onMemoHello) G.onMemoHello(m); break;
    case 'full': roomFull(m); break;
    case 'cx': onChatRefused(m); break;
    case 'me': onMe(m); break;
    case 'hat': onHat(m); break;
    case 'gift': onGift(m); break;
    case 'koru': G.onKoru(m); break;
    case 'pred': G.onPred(m); break;
    case 'pres': G.onPres(m); break;
    case 'voted': G.onVoted(m); break;
    case 'vx': G.onVoteRefused(m); break;
    case 'bx': G.onBuyRefused(m); break;
    case 'lx': G.onLottoRefused(m); break;
    case 'tally': G.onTally(m); break;
    case 'tx': G.onTallyRefused(m); break;
    case 'gotx': opNote('지금은 시험용 ' + G.COIN + '를 줄 수 없어요. 잠시 뒤에 다시 해 주세요'); break;
    case 'money': onMoney(m); break;
    case 'kick': onKick(m); break;
    case 'kicked': kickedNote = true; break;   // the close that follows: 4003 "kicked"
    case 'club': G.onClub(m, false); break;
    case 'clubx': G.onClubRefused(m); break;
    case 'memo': G.onMemo(m); break;
    case 'memook': G.onMemoOk(m); break;
    case 'mx': G.onMemoRefused(m); break;
    case 'mdel': G.onMemoDel(m); break;
    case 'tip': G.onTip && G.onTip(m.amount); break;
    case 'tipop': G.onTipOp && G.onTipOp(m); break;
    case 'alert': G.onAlert && G.onAlert(m.a); break;
    case 'beat': G.onBeat && G.onBeat(m.b); break;
    case 'beatCut': G.onBeatCut && G.onBeatCut(m); break;
    case 'brkVoice': G.onBrkVoice && G.onBrkVoice(m); break;
    case 'alertop': G.onAlertOp && G.onAlertOp(m); break;
    case 'studioop': G.onStudioOp && G.onStudioOp(m); break;
  }
}
const opCode = v => typeof v === 'string' ? v.replace(/[^0-9A-Z]/g, '').slice(0, 12) : '';
function giveBack(){ if (!chatInput.value && lastChatText) chatInput.value = lastChatText; }
// what my /내보내기 did (operator only)
function onKick(m){
  const n = typeof m.n === 'string' ? m.n.replace(/\s+/g, ' ').trim().slice(0, 20) : '';
  const k = Number.isInteger(m.k) ? m.k : 0;
  const text = !n ? '내보낼 닉네임을 같이 적어 주세요. 예) /내보내기 떨리는 왕개미'
    : k > 0 ? n + ' · 내보냈어요' + (k > 1 ? ' (' + k + '명)' : '') + '. 다시 들어오는 건 막지 않아요'
    : n + ' · 지금 이 이름의 개미가 없어요';
  if (!k) giveBack();
  lastChatText = '';
  addLog({ note: 'op', m: text, t: Date.now() }); toast(text); renderChat();
}
// what my /money 코드 did (operator only)
function onMoney(m){
  const code = opCode(m.code), C = G.COIN;
  if (m.bad === true){
    giveBack();
    const text = code + ' · 맞는 후원 코드가 아니에요. 다시 확인해 주세요.';
    lastChatText = '';
    addLog({ note: 'op', m: text, t: Date.now() }); toast(text); renderChat();
    return;
  }
  const got = Number.isInteger(m.got) ? m.got : 0, b = Number.isInteger(m.b) ? m.b : 0, live = Number.isFinite(m.live) ? m.live : 0;
  let text = got > 0 ? code + ' · 시험용 ' + C + ' +' + got + '을 줬어요. 지금 ' + b + C + (live > 0 ? '' : ' (지금은 객장에 없어요. 들어오면 보여요)')
    : code + ' · 이미 ' + b + C + '라 더 줄 수 없어요';
  if (got > 0 && Number.isFinite(m.miss) && m.miss > 0) text += ' 방 ' + m.miss + '곳에 바로 못 알렸어요(다시 들어오면 보여요).';
  opNote(text);
}
// an operator command's result: in my log only, never back in the box
function opNote(text){
  lastChatText = '';
  addLog({ note: 'op', m: text, t: Date.now() });
  toast(text);
  renderChat();
}
function onHat(m){
  const on = m.on === true, had = !!G.me.hat;
  G.setMyHat(on);
  if (on && !had) G.thankForHat();
}
// what my /커피 or /커피취소 did (operator only)
function onGift(m){
  const code = opCode(m.code);
  const live = Number.isFinite(m.live) ? m.live : 0, miss = Number.isFinite(m.miss) ? m.miss : 0;
  let text;
  if (m.bad === true){
    text = code ? code + ' · 맞는 후원 코드가 아니에요. 다시 확인해 주세요.' : '후원 코드를 같이 적어 주세요. 예) /커피 코드';
    giveBack();
  } else if (m.on === true) text = code + (m.had === true ? ' · 이미 후원 모자를 쓰고 있어요.' : live > 0 ? ' · 후원 모자를 씌웠어요.' : ' · 후원 모자를 기억해 뒀어요. 들어오면 바로 써요.');
  else text = code + (m.had === true ? ' · 후원 모자를 벗겼어요.' : ' · 후원 모자가 없던 코드예요.');
  if (m.bad !== true && miss > 0) text += ' 방 ' + miss + '곳에 못 알렸어요. 한 번 더 쳐 주세요.';
  lastChatText = '';
  addLog({ note: 'op', m: text, t: Date.now() });
  toast(text);
  renderChat();
}

// ---- connection ----
function connect(){
  clearTimeout(retryT); retryT = 0;
  if (G.ws || paused || away) return;
  let sock;
  // v=2: this page knows the "다른 창에서 들어왔어요" notice
  try { sock = new WebSocket(wsBase + '/gaekjang/ws?room=' + G.roomNo + '&k=' + PAGE_KEY + '&d=' + DEVICE_KEY + '&v=2'); }
  catch (e) { scheduleRetry(); return; }
  G.ws = sock; lastHeard = Date.now();
  sock.onmessage = ev => {
    if (G.ws !== sock) return;
    const n = performance.now(), ts = ev.timeStamp;
    G.msgAt = ts > 0 && ts <= n && n - ts < 10000 ? ts : n;
    onMessage(ev.data);
  };
  sock.onclose = ev => { if (G.ws === sock) onClosed(ev.code, ev.reason); };
  if (G.roomState !== 'live') armSolo();
}
// let go of the socket now, without waiting for its close event
function drop(code){
  const s = G.ws; G.ws = null; myId = null; sent = null;
  if (s){ s.onmessage = s.onclose = null; try { s.close(code || 1000); } catch (e) {} }
  renderChat(); G.renderKoru();
}
function showGate(){
  G.blocked = true; gateEl.hidden = false;
  G.keys.clear(); G.target = null; G.closeAvg(false);
}
// a room is full: try the next one; when all are full, show the gate and check again now and then
function roomFull(m){
  const ROOMS = G.ROOMS;
  drop(1000);
  fullTried.add(G.roomNo);
  if (fullTried.size < ROOMS){
    for (let i = 1; i < ROOMS; i++){ const r = (G.roomNo + i - 1) % ROOMS + 1; if (!fullTried.has(r)){ G.roomNo = r; break; } }
    scheduleRetry(300);
    return;
  }
  fullTried.clear();
  gateAgain.hidden = true;
  const cap = m && Number.isInteger(m.cap) && m.cap > 0 ? m.cap : 100;
  if (m && m.why === 'ip'){
    gateTitle.textContent = '지금은 들어갈 수 없어요';
    gateText.textContent = '같은 와이파이나 회사망에서 이미 많이 들어와 있어요.\n자리가 나면 자동으로 들어가요.';
  } else if (ROOMS > 1){
    gateTitle.textContent = '객장 ' + (['', '한', '두', '세', '네'][ROOMS] || ROOMS) + ' 곳이 모두 꽉 찼어요';
    gateText.textContent = '한 곳에 최대 ' + cap + '명까지 함께 볼 수 있어요.\n자리가 나면 자동으로 들어가요.';
  } else {
    gateTitle.textContent = '객장이 꽉 찼어요';
    gateText.textContent = '최대 ' + cap + '명까지 함께 볼 수 있어요.\n자리가 나면 자동으로 들어가요.';
  }
  if (!G.blocked){ showGate(); clearPeers(); setRoom('full'); chatInput.blur(); }
  renderChat();
  G.roomNo = G.roomNo % ROOMS + 1;
  scheduleRetry(FULL_RETRY_MS * (0.75 + Math.random() * 0.5));
}
function unblock(){
  if (!G.blocked) return;
  G.blocked = false; gateEl.hidden = true; G.markDirty();
  renderChat();
}
function onClosed(code, why){
  const RING = G.RING;
  RING.lp = G.ringNow(); RING.live = false; RING.asking = false;
  G.ws = null; myId = null; sent = null;
  renderChat();
  if (code === 4001){ roomFull(null); return; }
  // put out by the operator: {t:'kicked'} then 4003 "kicked" (4004 in older servers)
  if (kickedNote || why === 'kicked' || code === 4004){ kickedNote = false; kickedOut(); return; }
  if (code === 4003){ elsewhere(); return; }
  lostRoom();
  scheduleRetry();
}
// another tab of this browser came in: stay out until "이 창에서 보기"
function elsewhere(){
  away = true; clearTimeout(retryT); retryT = 0;
  gateAgain.textContent = '이 창에서 보기';
  gateTitle.textContent = '다른 창에서 객장에 들어왔어요';
  gateText.textContent = '객장은 한 창에서만 볼 수 있어요.\n여기서 보려면 아래 버튼을 눌러 주세요.';
  gateAgain.hidden = false;
  if (!G.blocked){ showGate(); G.closeCoffee(false); G.closeKoruPanels(); chatInput.blur(); }
  clearPeers(); setRoom('connecting');
  renderChat(); G.renderKoru();
}
function kickedOut(){
  elsewhere();
  gateTitle.textContent = '운영자가 잠시 내보냈어요';
  gateText.textContent = '다시 들어오려면 아래 버튼을 눌러 주세요.';
  gateAgain.textContent = '다시 들어가기';
}
// keep the others standing for a short blip; clear them if the room doesn't come back
function lostRoom(){
  if (G.roomState === 'live') setRoom('connecting');
  armSolo();
  clearTimeout(clearT);
  clearT = setTimeout(() => { if (!isOpen()) clearPeers(); }, 15000);
}
function armSolo(){
  clearTimeout(soloT);
  soloT = setTimeout(() => { if (!isOpen() && G.roomState === 'connecting') setRoom('solo'); }, SOLO_AFTER_MS);
}
// 1s, 2s, 4s ... up to 30s, with jitter
function scheduleRetry(ms){
  clearTimeout(retryT);
  if (paused) return;
  if (ms == null){ ms = Math.min(30000, 1000 * 2 ** Math.min(retryN, 5)) * (0.6 + Math.random() * 0.4); retryN++; }
  retryT = setTimeout(connect, ms);
}
function onVisibility(){
  clearTimeout(hiddenT);
  if (document.hidden){
    hiddenT = setTimeout(() => {
      if (!document.hidden) return;
      paused = true; clearTimeout(retryT); drop(1000); clearPeers(); setRoom('connecting');
    }, HIDDEN_MS);
  } else if (paused){ paused = false; retryN = 0; connect(); }
  else if (G.ws && G.ws.readyState === 1 && Date.now() - lastHeard > 30000){
    // back from a phone's background: the socket may look open but be dead
    const before = lastHeard;
    try { G.ws.send('ping'); } catch (e) {}
    setTimeout(() => { if (G.ws && lastHeard === before){ drop(4000); lostRoom(); scheduleRetry(0); } }, 5000);
  }
}

// ---- others' motion: walk the path their positions came in on ----
function addWay(av){
  const q = av.way || (av.way = []), last = q.length ? q[q.length - 1] : av;
  if (Math.abs(av.tx - last.x) + Math.abs(av.tz - last.z) < 0.005) return;
  q.push({ x: av.tx, z: av.tz });
  if (q.length > 32) q.splice(0, q.length - 32);
}
function followWay(av, dt){
  const q = av.way;
  if (!q || !q.length) return;
  let left = 0, px = av.x, pz = av.z;
  for (const w of q){ left += Math.hypot(w.x - px, w.z - pz); px = w.x; pz = w.z; }
  if (left > WAY_SNAP){ av.x = av.tx; av.z = av.tz; q.length = 0; return; }
  let step = Math.max(G.SPEED * Math.max(0.5, 1 + WAY_GAIN * (left - WAY_LEAD)), left / (av.sitting ? 0.12 : 0.4)) * dt;
  while (step > 0 && q.length){
    const w = q[0], d = Math.hypot(w.x - av.x, w.z - av.z);
    if (d <= step){ av.x = w.x; av.z = w.z; step -= d; q.shift(); }
    else { av.x += (w.x - av.x) / d * step; av.z += (w.z - av.z) / d * step; step = 0; }
  }
}
// my ticket result as a DOM overlay where its sprite stands over my ant
function placeLotMe(){
  const player = G.player, lotMe = G.lotMe;
  if (!player.lotOn){ if (!lotMe.hidden) lotMe.hidden = true; return; }
  const canvas = G.canvas, camera = G.camera;
  if (!lotP) lotP = new T.Vector3();
  const W = canvas.clientWidth, H = canvas.clientHeight, s = player.lotSprite, y = s.position.y, pos = player.g.position;
  camera.updateMatrixWorld();
  lotP.set(pos.x, y, pos.z).project(camera);
  const sx = (lotP.x + 1) / 2 * W, sy = (1 - lotP.y) / 2 * H;
  lotP.set(pos.x, y + s.scale.y / 2, pos.z).project(camera);
  const k = Math.max(0.01, (sy - (1 - lotP.y) / 2 * H) / 32);   // canvas is 128 x 64 CSS px before the scale
  const kx = k * (player.lotSpin || 1);
  lotMe.style.transform = 'translate(' + (sx - 64 * kx).toFixed(1) + 'px,' + (sy - 32 * k).toFixed(1) + 'px) scale(' + kx.toFixed(3) + ',' + k.toFixed(3) + ')';
  lotMe.style.opacity = player.lotOp.toFixed(2);
  if (lotMe.hidden) lotMe.hidden = false;
}
// wdt: real time since the last frame (up to 0.25 s)
function updateOthers(dt, t, wdt){
  const wrapA = G.wrapA, angleLerp = G.angleLerp;
  others.forEach(av => {
    const ox = av.x, oz = av.z;
    followWay(av, wdt);
    av.r = wrapA(angleLerp(av.r, av.tr, 1 - Math.exp(-dt * 10)));
    const sp = Math.hypot(av.x - ox, av.z - oz) / Math.max(wdt, 1e-3);
    av.speed += (sp - av.speed) * Math.min(1, dt * 8);
    av.update(dt, t);
  });
}

Object.assign(G, {
  others, isOpen, sendState, sendEmote, toast, toggleItem, addLog, renderLog, num, opNote, drop, placeLotMe, updateOthers,
  // reassigned shared values: live on G only
  ws: null, roomNo: 1, blocked: false, logSel: null,
});

export function init(){
  bottomStack = $('#bottomStack'); chatLog = $('#chatLog'); logList = $('#logList'); logToggle = $('#logToggle');
  blockedBtn = $('#blockedBtn'); blockedPanel = $('#blockedPanel'); appEl = $('#app'); logNew = $('#logNew');
  pinText = $('#chatPinText'); chatCountEl = $('#chatCount');
  bottomBar = $('#bottomBar'); chatBar = $('#chatBar'); chatInput = $('#chatInput'); chatSend = $('#chatSend'); toastEl = $('#toast');
  countEl = $('#count'); dotEl = $('#dot'); countBox = $('#countBox'); countSr = $('#countSr');
  gateEl = $('#gate'); gateTitle = $('#gateTitle'); gateText = $('#gateText'); gateAgain = $('#gateAgain');
  Object.assign(G, { chatBar, chatInput, toastEl, blockedPanel });

  wsBase = pickWsBase();
  PAGE_KEY = hex32();          // per page load: a reconnect retires my old connection first
  DEVICE_KEY = deviceKey();    // per browser (kept): 1-minute wait, chat spacing, speaker key
  loadBlocks();

  // chat bar
  chatBar.addEventListener('submit', e => { e.preventDefault(); sendChat(); });
  chatInput.addEventListener('input', e => {
    if (!e.isComposing) clampInput();   // never cut a Korean syllable mid-composition
    chatSend.disabled = chatState() !== 'ok' || !chatInput.value.trim();
    renderChatCount();
  });
  chatInput.addEventListener('compositionend', clampInput);
  chatInput.addEventListener('focus', () => { G.keys.clear(); G.target = null; G.dropHint(); wake(); });
  chatInput.addEventListener('keydown', e => {
    if (e.key === 'Escape'){ e.preventDefault(); chatInput.blur(); G.canvas.focus({ preventScroll: true }); }
  });
  if (window.visualViewport){ visualViewport.addEventListener('resize', placeChatBar); visualViewport.addEventListener('scroll', placeChatBar); }
  chatInput.addEventListener('blur', () => setTimeout(() => { placeChatBar(); if (window.scrollY) window.scrollTo(0, 0); }, 60));

  // quick lines, the send ring, the pinned line, the quiet fold
  const quick = $('#quickChips');
  quickBtns = QUICK.map(t => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.addEventListener('click', () => sendQuick(t)); quick.appendChild(b); return b; });
  renderChatCount(); requestAnimationFrame(coolLoop);
  chatLog.addEventListener('pointerenter', wake); chatLog.addEventListener('pointerdown', wake, true);
  wake();
  // hints and toasts float just above whichever is higher: the chat card or the dock
  const centre = $('#centerStack'), dock = $('#dock'), narrow = window.matchMedia ? matchMedia('(max-width:760px)') : null;
  dockEl = dock;
  // phones: the dock sits right on top of the chat card
  const liveLook = window.matchMedia ? matchMedia('(max-width:760px) and (orientation:portrait)') : null;   // (phones upright: the C layout)
  placeCentre = () => {
    const live = liveLook && liveLook.matches;
    if (narrow && narrow.matches && !bottomStack.hidden){
      const r = bottomStack.getBoundingClientRect();
      dock.style.bottom = Math.round(innerHeight - r.top + (live ? 8 : 6)) + 'px';
      // the 3D view centres on the open space above the chat (my ant stays in sight)
      if (live && chatLog.classList.contains('closed') && G.setViewShift) G.setViewShift(Math.max(0, innerHeight / 2 - (56 + r.top) / 2));
    } else dock.style.bottom = '';
    if (!live && G.setViewShift) G.setViewShift(0);
    const tops = [bottomStack, dock].filter(e => !e.hidden).map(e => e.getBoundingClientRect().top);
    const top = tops.length ? Math.min(...tops) : innerHeight - 20;
    if (Number.isFinite(top) && top > 0) centre.style.bottom = Math.round(innerHeight - top + 14) + 'px';
  };
  if (narrow && narrow.addEventListener) narrow.addEventListener('change', () => placeCentre());
  if (window.ResizeObserver){ const ro = new ResizeObserver(() => requestAnimationFrame(placeCentre)); ro.observe(bottomStack); ro.observe(dock); }
  window.addEventListener('resize', placeCentre); placeCentre();
  // chat log: open on wide screens, folded on phones (until the person chooses)
  logOpen = (() => {
    if (window.matchMedia && matchMedia('(max-width:760px) and (orientation:portrait)').matches) return false;   // (phones upright: the latest 3, folded)
    try { const v = localStorage.getItem(LOG_OPEN_KEY); if (v === '1' || v === '0') return v === '1'; } catch (e) {}
    return !(window.matchMedia && matchMedia('(max-width:560px), (max-height:520px)').matches);
  })();
  applyLogOpen();
  logToggle.addEventListener('click', () => {
    if (logDragged){ logDragged = false; return; }   // that was a drag
    logOpen = !logOpen; applyLogOpen(); requestAnimationFrame(placeCentre);
    try { localStorage.setItem(LOG_OPEN_KEY, logOpen ? '1' : '0'); } catch (e) {}
    G.logSel = null; renderLog(true);
  });
  // PC only: drag the fold tab to move the log; double-click puts it back
  canPlaceLog = null;   // (the log lives in the chat card now: it doesn't move on its own)
  try { localStorage.removeItem(LOG_POS_KEY); } catch (e) {}
  try {
    const v = JSON.parse(localStorage.getItem(LOG_POS_KEY) || 'null');
    if (v && Number.isFinite(v.x) && Number.isFinite(v.b)) logPos = { x: v.x, b: v.b };
  } catch (e) {}
  logToggle.addEventListener('pointerdown', e => {
    if (!canPlaceLog || !canPlaceLog.matches || e.button !== 0) return;
    const r = chatLog.getBoundingClientRect();
    logDrag = { id: e.pointerId, sx: e.clientX, sy: e.clientY, left: r.left, bottom: innerHeight - r.bottom, moved: false };
    try { logToggle.setPointerCapture(e.pointerId); } catch (err) {}
    window.addEventListener('pointermove', moveLogDrag);
    window.addEventListener('pointerup', endLogDrag);
    window.addEventListener('pointercancel', endLogDrag);
  });
  logToggle.addEventListener('dblclick', () => { if (canPlaceLog && canPlaceLog.matches) unplaceLog(); });
  window.addEventListener('resize', applyLogPos);
  if (canPlaceLog && canPlaceLog.addEventListener) canPlaceLog.addEventListener('change', applyLogPos);
  applyLogPos();
  if (canPlaceLog && canPlaceLog.matches) logToggle.title = '채팅 기록 접기·펴기 (끌어서 옮기기, 두 번 누르면 원래 자리)';
  // hold new lines while pressed / hovered
  chatLog.addEventListener('pointerdown', () => { logHold = true; }, true);
  window.addEventListener('pointerup', logRelease, true);
  window.addEventListener('pointercancel', logRelease, true);
  chatLog.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') logHover = true; });
  chatLog.addEventListener('pointerleave', e => {
    if (e.pointerType !== 'mouse') return;
    logHover = false; if (logPending && logFree()) renderLog(false);
  });
  setInterval(() => postTip(Date.now()), 1000);
  blockedBtn.addEventListener('click', () => { blockedPanel.hidden = !blockedPanel.hidden; renderBlocked(); });
  // a tap anywhere else lets go of the picked line
  document.addEventListener('pointerdown', e => {
    if (G.logSel && !chatLog.contains(e.target)){ G.logSel = null; renderLog(false); }
  }, true);
  renderLog(true);

  // head count (phones: just the number)
  phoneHud = window.matchMedia ? matchMedia('(max-width:560px)') : null;
  if (phoneHud && phoneHud.addEventListener) phoneHud.addEventListener('change', renderCount);

  // gate button: come back in from "다른 창" / "내보냈어요"
  gateAgain.addEventListener('click', () => {
    if (!away) return;
    away = false; gateAgain.hidden = true; paused = false;
    unblock(); retryN = 0; fullTried.clear(); connect();
  });

  // keepalive + dead-link check
  setInterval(() => {
    const ws = G.ws;
    if (!ws) return;
    if (Date.now() - lastHeard > DEAD_MS){ drop(4000); lostRoom(); scheduleRetry(); return; }
    if (ws.readyState === 1){ try { ws.send('ping'); } catch (e) {} }
  }, PING_MS);
  document.addEventListener('visibilitychange', onVisibility);
  window.addEventListener('pagehide', () => { paused = true; clearTimeout(retryT); drop(1000); });
  window.addEventListener('pageshow', e => {
    if (e.persisted){ paused = false; retryN = 0; clearPeers(); setRoom('connecting'); connect(); }
  });
  renderCount();
  renderChat();
  connect();
}
