// p-memo: the 개미 메모판 on the back wall. Anyone can stick a short note on it (40 characters, a colour); notes are only
// ever added: nobody can edit or take down their own (the operator can take one down). The board shows the latest 32 in
// the order they came (oldest top left, newest bottom right); tapping it opens a panel to write one and read them.
// Server: {t:'memo', m, c} → {t:'memo', memo} to every room (+ {t:'memook'} to the writer) or {t:'mx', why}.
import { G } from './g.js';
const T = window.THREE;

const BOARD = { w: 20, h: 6.8, y0: 4.5 };                  // on the back wall, centred over the bull (clear of its horns), under the wall band
const COLS = 8, ROWS = 4, SHOW = COLS * ROWS, MAX = 40;   // (the latest 32, as cards big enough to read)
// paper cards in four quiet stocks (ivory, blush, sage, mist), set in a serif, pinned with a brass pin
// dark papers (warm charcoal, wine, moss, slate) with cream writing: calm under the room's dim light, words stand out
const NOTE = ['#3a3328', '#3f2a2c', '#2b3528', '#26303d'];
const NOTE2 = ['#2b2620', '#2f1f21', '#20281e', '#1c242e'];   // the paper's lower edge (a soft gradient)
// each paper's accent: the inner hairline and the byline
const NOTE_LINE = ['#c9a45a', '#d98a86', '#9cbf86', '#8fb0d9'];
const NOTE_NAMES = ['아이보리', '로즈', '세이지', '미스트'];
const SERIF = '"Gowun Batang", "Nanum Myeongjo", serif';
const GOLD = '#c9a45a', INK = '#f6efe0';
// the grid grows with the number of notes: few notes → a few big cards with big words
const GRIDS = [[3, 1], [4, 2], [6, 3], [8, 4]];
const MX_TEXT = {
  wait: '들어오고 1분 뒤부터 남길 수 있어요', slow: '메모는 2분에 한 장씩 남길 수 있어요', day: '메모는 하루 5장까지 남길 수 있어요',
  long: MAX + '자까지 쓸 수 있어요', blocked: '링크·연락처·홍보·욕설은 남길 수 없어요', empty: '내용을 써 주세요',
  nodev: '이 브라우저에서는 메모를 남길 수 없어요',
};

const st = { list: [], op: false, canvas: null, tex: null, mesh: null, panel: null, color: 0, sending: false };

/* ---------------- the board ---------------- */
function rng(seed){ let s = seed % 2147483647 || 1; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
// word wrap (Korean too: break at spaces; a word longer than the line breaks by letters); → null if it needs more than `lines`
function wrapWords(x, text, max, lines){
  const out = []; let cur = '';
  const push = w => {
    const t = cur ? cur + ' ' + w : w;
    if (x.measureText(t).width <= max){ cur = t; return; }
    if (cur){ out.push(cur); cur = ''; }
    if (x.measureText(w).width <= max){ cur = w; return; }
    for (const ch of [...w]){ if (x.measureText(cur + ch).width > max && cur){ out.push(cur); cur = ch; } else cur += ch; }
  };
  for (const w of text.split(/\s+/).filter(Boolean)) push(w);
  if (cur) out.push(cur);
  return out.length <= lines ? out : null;
}
function wrapLines(x, text, max, lines){
  const out = []; let cur = '';
  for (const ch of [...text]){
    if (x.measureText(cur + ch).width > max && cur){ out.push(cur); cur = ch.trim() ? ch : ''; if (out.length === lines) break; }
    else cur += ch;
  }
  if (out.length < lines && cur) out.push(cur);
  else if (out.length === lines && cur){ let l = out[lines - 1]; while (l && x.measureText(l + '…').width > max) l = l.slice(0, -1); out[lines - 1] = l + '…'; }
  return out;
}
const mmdd = t => { const d = new Date(t + 9 * 3600000); return (d.getUTCMonth() + 1) + '/' + d.getUTCDate(); };
function draw(){
  const c = st.canvas, x = c.getContext('2d'), W = c.width, H = c.height, UI = G.UI;
  // deep navy cloth, a soft light from the middle, a fine weave
  const bg = x.createRadialGradient(W / 2, H * 0.45, H * 0.1, W / 2, H / 2, W * 0.62);
  bg.addColorStop(0, '#1a2547'); bg.addColorStop(1, '#0b1124');
  x.fillStyle = bg; x.fillRect(0, 0, W, H);
  const r = rng(7);
  x.fillStyle = 'rgba(255,255,255,.018)'; for (let yy = 0; yy < H; yy += 6) x.fillRect(0, yy, W, 1);
  for (let i = 0; i < 5000; i++){ x.fillStyle = `rgba(0,0,0,${0.05 + r() * 0.06})`; x.fillRect(r() * W, r() * H, 2, 2); }
  // a gold hairline frame inside the edge
  x.strokeStyle = 'rgba(201,164,90,.55)'; x.lineWidth = 3; x.strokeRect(28, 28, W - 56, H - 56);
  x.strokeStyle = 'rgba(201,164,90,.22)'; x.lineWidth = 2; x.strokeRect(40, 40, W - 80, H - 80);
  // the title, centred between two rules
  const HEAD = 190, FOOT = 104;
  x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillStyle = '#ead9b0'; x.font = `700 88px ${SERIF}`; x.fillText('개미 메모판', W / 2, 92);
  const tw = x.measureText('개미 메모판').width;
  x.fillStyle = 'rgba(201,164,90,.7)';
  x.fillRect(W / 2 - tw / 2 - 420, 92, 360, 2); x.fillRect(W / 2 + tw / 2 + 60, 92, 360, 2);
  x.beginPath(); x.arc(W / 2 - tw / 2 - 40, 93, 6, 0, Math.PI * 2); x.arc(W / 2 + tw / 2 + 40, 93, 6, 0, Math.PI * 2); x.fill();
  x.fillStyle = 'rgba(234,217,176,.78)'; x.font = `500 36px ${UI}`;
  x.fillText((st.list.length ? `${st.list.length}장의 메모  ·  ` : '') + '누르면 메모를 남길 수 있어요  ·  한 번 남기면 고칠 수 없어요', W / 2, 152);
  // the footer: three short notes, each with a small gold label, between hairlines
  const NOTES = [
    ['투자 판단', '투자 결정과 그 결과는 본인의 몫이에요'],
    ['참고용 정보', '투자 자문이나 매수·매도 권유가 아니에요'],
    ['시세 출처', '국장·미장은 해외 추종 상품 원화 환산가, 코인은 원화 시세'],
  ];
  const fy = H - FOOT / 2 - 12, colW = (W - 160) / NOTES.length;
  x.fillStyle = 'rgba(201,164,90,.35)'; x.fillRect(80, H - FOOT - 6, W - 160, 2);
  NOTES.forEach(([label, text], i) => {
    const cx0 = 80 + colW * i, mid = cx0 + colW / 2;
    if (i) { x.fillStyle = 'rgba(201,164,90,.35)'; x.fillRect(cx0, fy - 18, 2, 36); }
    x.font = `700 26px ${UI}`; const lw = x.measureText(label).width + 28;
    x.font = `500 30px ${UI}`; const tw = x.measureText(text).width, total = lw + 16 + tw, sx = mid - total / 2;
    x.fillStyle = 'rgba(201,164,90,.18)'; x.strokeStyle = 'rgba(201,164,90,.6)'; x.lineWidth = 2;
    x.beginPath(); x.rect(sx, fy - 20, lw, 40); x.fill(); x.stroke();
    x.textAlign = 'center'; x.fillStyle = '#e2c27e'; x.font = `700 26px ${UI}`; x.fillText(label, sx + lw / 2, fy + 1);
    x.textAlign = 'left'; x.fillStyle = 'rgba(236,231,220,.82)'; x.font = `500 30px ${UI}`; x.fillText(text, sx + lw + 16, fy + 1);
  });
  x.textAlign = 'center';
  // the cards: the fewest columns that hold them all (big when there are few), each row centred
  const shown = st.list.slice(-SHOW), n = shown.length;
  const [cols, rows] = GRIDS.find(([c, r]) => c * r >= n) || GRIDS[GRIDS.length - 1];
  const top = HEAD + 10, areaH = H - FOOT - top - 10, cw = (W - 120) / cols, ch = areaH / rows;
  const nw = cw * 0.88, nh = Math.min(ch * 0.88, nw * 0.72), k = nh / 240;   // k: 1 on the full 8 × 4 board
  const used = Math.ceil(n / cols), y0 = top + (areaH - used * ch) / 2;
  if (!n){
    x.fillStyle = 'rgba(234,217,176,.5)'; x.font = `400 72px ${SERIF}`;
    x.fillText('첫 메모를 남겨 보세요', W / 2, (top + H - FOOT) / 2);
  }
  const newest = n ? shown[n - 1].id : -1, now = Date.now();
  shown.forEach((m, i) => {
    const col = i % cols, row = Math.floor(i / cols), inRow = Math.min(cols, n - row * cols);
    const q = rng(m.id * 9973 + 17), ci = NOTE[m.c] ? m.c : 0;
    const x0 = 60 + (cols - inRow) * cw / 2;   // (a short last row sits in the middle)
    const cx = x0 + col * cw + cw / 2 + (q() - 0.5) * 8 * k, cy = y0 + row * ch + ch / 2 + (q() - 0.5) * 6 * k, rot = (q() - 0.5) * 0.035;
    x.save(); x.translate(cx, cy); x.rotate(rot);
    x.shadowColor = 'rgba(0,0,0,.7)'; x.shadowBlur = 22 * k; x.shadowOffsetY = 10 * k;
    const pg = x.createLinearGradient(0, -nh / 2, 0, nh / 2); pg.addColorStop(0, NOTE[ci]); pg.addColorStop(1, NOTE2[ci]);
    x.fillStyle = pg; x.fillRect(-nw / 2, -nh / 2, nw, nh);
    x.shadowColor = 'transparent';
    x.globalAlpha = 0.55; x.strokeStyle = NOTE_LINE[ci]; x.lineWidth = 2 * Math.min(k, 2); x.strokeRect(-nw / 2 + 10 * k, -nh / 2 + 10 * k, nw - 20 * k, nh - 20 * k); x.globalAlpha = 1;
    x.strokeStyle = 'rgba(255,255,255,.08)'; x.lineWidth = 2; x.strokeRect(-nw / 2 + 1, -nh / 2 + 1, nw - 2, nh - 2);   // (a faint lit edge)
    // the brass pin
    const pr = Math.min(10 * k, 24), py = -nh / 2 + 18 * k;
    const pin = x.createRadialGradient(-pr * 0.3, py - pr * 0.3, 1, 0, py, pr * 1.1);
    pin.addColorStop(0, '#fff2c8'); pin.addColorStop(0.4, '#d9b46a'); pin.addColorStop(1, '#7a5a26');
    x.fillStyle = 'rgba(0,0,0,.35)'; x.beginPath(); x.arc(pr * 0.3, py + pr * 0.4, pr, 0, Math.PI * 2); x.fill();
    x.fillStyle = pin; x.beginPath(); x.arc(0, py, pr, 0, Math.PI * 2); x.fill();
    // the newest note (or one under an hour old) gets a small red NEW tab, half over the top edge
    if (m.id === newest || now - m.t < 3600000){
      const tw = 74 * Math.min(k, 1.8), th = 30 * Math.min(k, 1.8), tx = nw / 2 - tw - 18 * k;
      x.fillStyle = '#d9342b'; x.fillRect(tx, -nh / 2 - th / 2, tw, th);
      x.fillStyle = '#fff'; x.font = `700 ${Math.round(th * 0.62)}px ${UI}`; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText('NEW', tx + tw / 2, -nh / 2 + 1);
    }
    // the words: the biggest size (bold, dark ink) at which the whole note fits above the byline
    const pad = 30 * k, bf = Math.round(Math.max(20, Math.min(40, 21 * k))), textTop = -nh / 2 + 40 * k, textBot = nh / 2 - pad - bf * 1.4;
    let fs = Math.min(220, Math.floor(nh * 0.26)), lines = null;
    for (; fs >= 28; fs -= 2){
      x.font = `700 ${fs}px ${SERIF}`;
      lines = wrapWords(x, m.m, nw - pad * 2, Math.max(1, Math.floor((textBot - textTop) / (fs * 1.22))));
      if (lines) break;
    }
    if (!lines){ fs = 28; x.font = `700 ${fs}px ${SERIF}`; lines = wrapLines(x, m.m, nw - pad * 2, Math.max(1, Math.floor((textBot - textTop) / (fs * 1.22)))); }
    // centred in the space above the byline
    const blockH = lines.length * fs * 1.22, ty = textTop + Math.max(0, (textBot - textTop - blockH) / 2);
    x.fillStyle = INK; x.textAlign = 'center'; x.textBaseline = 'top'; x.font = `700 ${fs}px ${SERIF}`;
    lines.forEach((l, j) => x.fillText(l, 0, ty + j * fs * 1.22 + fs * 0.08));
    x.textAlign = 'left';
    x.fillStyle = NOTE_LINE[ci]; x.font = `700 ${bf}px ${UI}`; x.textBaseline = 'bottom';
    let who = m.n || '';
    const tail = ' · ' + mmdd(m.t).replace('/', '.');
    while (who && x.measureText('— ' + who + tail).width > nw - pad * 2) who = who.slice(0, -1);
    x.fillText('— ' + who + tail, -nw / 2 + pad, nh / 2 - pad * 0.7);
    x.restore();
  });
  st.tex.needsUpdate = true;
}
function build(){
  const { scene, ROOM, ARC } = G;
  const W = 4096, H = Math.round(W * BOARD.h / BOARD.w);
  st.canvas = document.createElement('canvas'); st.canvas.width = W; st.canvas.height = H;
  st.tex = G.canvasTex(st.canvas);
  const cx = ARC.cx, cy = BOARD.y0 + BOARD.h / 2, z = ROOM.z1;
  const frame = new T.Mesh(new T.BoxGeometry(BOARD.w + 0.36, BOARD.h + 0.36, 0.14), new T.MeshStandardMaterial({ color: '#0b0f1c', roughness: 0.5, metalness: 0.5 }));
  frame.position.set(cx, cy, z - 0.07); scene.add(frame);
  st.mesh = new T.Mesh(new T.PlaneGeometry(BOARD.w, BOARD.h), new T.MeshBasicMaterial({ map: st.tex, fog: false }));   // (no room fog: crisp from the front rows too)
  st.mesh.position.set(cx, cy, z - 0.145); st.mesh.rotation.y = Math.PI; scene.add(st.mesh);
  // a soft blue wash round it, and a warm light from the ceiling so the notes read
  const glow = new T.Mesh(new T.PlaneGeometry(BOARD.w + 3, BOARD.h + 2.4), new T.MeshBasicMaterial({ map: G.glowMat.map, color: '#3f6cff', transparent: true, opacity: 0.12, blending: T.AdditiveBlending, depthWrite: false }));
  glow.position.set(cx, cy, z - 0.02); glow.rotation.y = Math.PI; scene.add(glow);
  const spot = new T.SpotLight(0xfff1dc, 0.9, 22, 0.75, 0.6, 1.2); spot.position.set(cx, 12.6, z - 7); spot.target.position.set(cx, cy, z); scene.add(spot, spot.target);
  draw();
  G.tapTargets = G.tapTargets || [];
  G.tapTargets.push({ obj: st.mesh, tap: () => { openPanel(); return true; }, hover: () => true });
}

/* ---------------- the panel ---------------- */
function el(tag, cls, text){ const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
function buildPanel(){
  const css = document.createElement('style');
  css.textContent = `
.memo-panel{width:min(372px,calc(100vw - 32px));max-height:calc(100vh - 140px);max-height:calc(100dvh - 140px);display:flex;flex-direction:column;background:linear-gradient(180deg,rgba(18,24,44,.97),rgba(11,15,30,.97));border:1px solid rgba(201,164,90,.38);box-shadow:0 18px 48px rgba(0,0,0,.55),inset 0 0 0 1px rgba(255,255,255,.03)}
.memo-panel .avg-title{font-family:"Gowun Batang",serif;font-weight:700;font-size:19px;letter-spacing:.02em;color:#ead9b0}
.memo-panel .kp-side{color:rgba(234,217,176,.7);font-size:12px;font-weight:600}
.memo-panel .kp-text{color:rgba(232,228,218,.72);font-size:12px;line-height:1.6;padding-bottom:10px;margin-bottom:12px;border-bottom:1px solid rgba(201,164,90,.22)}
.memo-panel textarea{width:100%;box-sizing:border-box;min-height:70px;resize:none;padding:12px 14px;border:1px solid rgba(201,164,90,.28);border-radius:10px;background:rgba(243,237,224,.04);color:#f3ede0;font-family:"Gowun Batang",serif;font-size:16px;line-height:1.5;outline:none;transition:border-color .15s}
.memo-panel textarea::placeholder{color:rgba(232,228,218,.38)}
.memo-panel textarea:focus{border-color:rgba(201,164,90,.75)}
.memo-row{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:10px 0 4px}
.memo-colors{display:flex;gap:9px}
.memo-colors button{width:22px;height:22px;border-radius:50%;border:1px solid rgba(0,0,0,.25);cursor:pointer;padding:0;box-shadow:0 0 0 2px transparent;transition:box-shadow .15s}
.memo-colors button[aria-checked="true"]{box-shadow:0 0 0 2px #0e1428,0 0 0 3.5px #c9a45a}
.memo-count{font-size:11.5px;color:rgba(232,228,218,.5);font-variant-numeric:tabular-nums}
.memo-send{appearance:none;border:0;border-radius:999px;padding:8px 18px;background:linear-gradient(180deg,#e2c27e,#b48d45);color:#1c1508;font:inherit;font-size:13px;font-weight:700;letter-spacing:.04em;cursor:pointer;box-shadow:0 2px 10px rgba(201,164,90,.25)}
.memo-send:disabled{opacity:.38;cursor:default;box-shadow:none}
.memo-list{list-style:none;margin:14px 0 0;padding:2px 2px 4px;overflow:auto;display:flex;flex-direction:column;gap:9px;min-height:0}
.memo-list li{position:relative;padding:14px 16px 11px;border-radius:4px;color:#f6efe0;font-family:"Gowun Batang",serif;font-size:15.5px;line-height:1.5;word-break:break-all;box-shadow:inset 0 0 0 1px rgba(201,164,90,.28),0 6px 14px rgba(0,0,0,.35)}
.memo-list li::before{content:"";position:absolute;inset:5px;border:1px solid rgba(138,109,59,.25);border-radius:2px;pointer-events:none}
.memo-list li small{display:block;margin-top:6px;font:600 10.5px/1.3 "IBM Plex Sans KR",sans-serif;letter-spacing:.03em;color:#c9a45a}
.memo-list li button{position:absolute;top:8px;right:8px;appearance:none;border:1px solid rgba(201,164,90,.45);border-radius:999px;padding:1px 8px;background:transparent;color:#e2c27e;font:600 10.5px "IBM Plex Sans KR",sans-serif;cursor:pointer}
.memo-empty{margin:14px 0 2px;color:rgba(234,217,176,.5);font-family:"Gowun Batang",serif;font-size:13.5px;text-align:center}`;
  document.head.appendChild(css);
  const p = el('div', 'koru-panel memo-panel'); p.id = 'memoPanel'; p.setAttribute('role', 'dialog'); p.setAttribute('aria-labelledby', 'memoTitle'); p.tabIndex = -1; p.hidden = true;
  const close = el('button', 'kp-close'); close.type = 'button'; close.setAttribute('aria-label', '닫기'); close.title = '닫기';
  close.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';
  const head = el('div', 'kp-head'), title = el('p', 'avg-title', '개미 메모판'), side = el('span', 'kp-side');
  title.id = 'memoTitle'; head.append(title, side);
  const text = el('p', 'kp-text', `객장 뒤 벽에 한 줄 남겨 주세요. 남긴 메모는 고치거나 뗄 수 없어요. ${MAX}자 · 2분에 한 장 · 하루 5장`);
  const ta = el('textarea'); ta.maxLength = MAX; ta.placeholder = '오늘의 한마디, 응원, 다짐'; ta.setAttribute('aria-label', '메모 내용');
  const row = el('div', 'memo-row'), colors = el('div', 'memo-colors'), count = el('span', 'memo-count'), send = el('button', 'memo-send', '남기기');
  colors.setAttribute('role', 'radiogroup'); colors.setAttribute('aria-label', '메모 색');
  const sw = NOTE.map((c, i) => { const b = el('button'); b.type = 'button'; b.style.background = `linear-gradient(180deg, ${c}, ${NOTE2[i]})`; b.setAttribute('role', 'radio'); b.setAttribute('aria-label', NOTE_NAMES[i]); b.title = NOTE_NAMES[i]; b.addEventListener('click', () => { st.color = i; renderColors(); }); colors.appendChild(b); return b; });
  send.type = 'button';
  const right = el('div'); right.style.cssText = 'display:flex;align-items:center;gap:10px'; right.append(count, send);
  row.append(colors, right);
  const list = el('ol', 'memo-list');
  p.append(close, head, text, ta, row, list);
  document.getElementById('app').appendChild(p);
  st.panel = { p, ta, send, count, list, side, sw };
  const renderCount = () => { const n = [...ta.value].length; count.textContent = `${n}/${MAX}`; send.disabled = !ta.value.trim() || st.sending; };
  ta.addEventListener('input', renderCount);
  ta.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing){ e.preventDefault(); submit(); } e.stopPropagation(); });
  ta.addEventListener('keyup', e => e.stopPropagation());
  send.addEventListener('click', submit);
  close.addEventListener('click', closePanel);
  p.addEventListener('keydown', e => { if (e.key === 'Escape') closePanel(); });
  st.renderCount = renderCount;
  renderColors(); renderCount();
}
function renderColors(){ st.panel.sw.forEach((b, i) => b.setAttribute('aria-checked', String(i === st.color))); }
function renderList(){
  const P = st.panel; if (!P) return;
  P.side.textContent = st.list.length ? `${st.list.length}장` : '';
  P.list.textContent = '';
  const recent = st.list.slice(-30).reverse();
  if (!recent.length){ P.list.appendChild(el('p', 'memo-empty', '아직 메모가 없어요. 첫 메모를 남겨 보세요.')); return; }
  for (const m of recent){
    const li = el('li', null, m.m); li.style.background = `linear-gradient(180deg, ${NOTE[m.c] || NOTE[0]}, ${NOTE2[m.c] || NOTE2[0]})`;
    li.appendChild(el('small', null, `— ${m.n || ''} · ${mmdd(m.t).replace('/', '.')}`));
    if (st.op){ const b = el('button', null, '떼기'); b.type = 'button'; b.title = '운영자: 이 메모 떼기'; b.addEventListener('click', () => { if (G.isOpen()) G.ws.send(JSON.stringify({ t: 'mdel', id: m.id })); }); li.appendChild(b); }
    P.list.appendChild(li);
  }
}
function openPanel(){
  if (!st.panel) return;
  document.querySelectorAll('.koru-panel:not([hidden]), .avg-panel:not([hidden])').forEach(o => { if (o !== st.panel.p) o.hidden = true; });
  st.panel.p.hidden = false; renderList(); st.renderCount();
  setTimeout(() => st.panel.ta.focus(), 30);
}
function closePanel(){ if (st.panel) st.panel.p.hidden = true; }
function submit(){
  const P = st.panel, v = P.ta.value.replace(/\s+/g, ' ').trim();
  if (!v || st.sending) return;
  if (!G.isOpen()){ G.toast('연결되면 남길 수 있어요'); return; }
  st.sending = true; st.renderCount();
  G.ws.send(JSON.stringify({ t: 'memo', m: v, c: st.color }));
  clearTimeout(st.sendT); st.sendT = setTimeout(() => { st.sending = false; st.renderCount(); }, 5000);
}

/* ---------------- from the room ---------------- */
const okMemo = m => m && Number.isInteger(m.id) && typeof m.m === 'string' && Number.isFinite(m.t);
function onHello(m){
  st.list = Array.isArray(m.memos) ? m.memos.filter(okMemo) : [];
  st.op = m.op === 1;
  draw(); renderList();
}
function onMemo(m){
  if (!okMemo(m.memo) || st.list.some(x => x.id === m.memo.id)) return;
  st.list.push(m.memo); if (st.list.length > 500) st.list.shift();
  draw(); if (st.panel && !st.panel.p.hidden) renderList();
}
function onMemoOk(){
  st.sending = false; clearTimeout(st.sendT);
  st.panel.ta.value = ''; st.renderCount();
  G.toast('메모를 남겼어요. 뒤쪽 메모판에 걸렸어요');
}
function onMemoRefused(m){
  st.sending = false; clearTimeout(st.sendT); st.renderCount();
  const why = typeof m.why === 'string' && Object.prototype.hasOwnProperty.call(MX_TEXT, m.why) ? m.why : null;
  let t = why ? MX_TEXT[why] : '지금은 남길 수 없어요';
  if ((why === 'slow' || why === 'wait') && Number.isFinite(m.left)) t += ` (${Math.ceil(m.left / 1000)}초 뒤)`;
  G.toast(t);
}
function onMemoDel(m){
  const i = st.list.findIndex(x => x.id === m.id);
  if (i < 0) return;
  st.list.splice(i, 1); draw(); renderList();
}

Object.assign(G, { onMemoHello: onHello, onMemo, onMemoOk, onMemoRefused, onMemoDel, openMemo: openPanel });

export function init(){
  build(); buildPanel();
  if (document.fonts) Promise.all([document.fonts.load(`700 60px ${SERIF}`, '가나다 메모 응원 존버 가즈아 ㅇㄹ'), document.fonts.load(`700 88px ${SERIF}`, '개미 메모판')]).then(draw).catch(() => {});
}
