// q-pick: "어떤 개미로 들어갈까요?" — pick one of the six looks (A–F) and a colour at the door, every visit
// (the last pick is preselected). The 내 개미 button at the top opens it again later. Thumbnails are rendered live
// from the real models (c-looks.js) on a small second WebGL canvas that is thrown away when the picker closes.
import { G } from './g.js';
const T = window.THREE;

const KIND_TEXT = { 불개미: '빨간 머리띠', 서학개미: '파란 모자', 동학개미: '초록 목도리', 왕개미: '금 왕관', 일개미: '노란 안전모' };
const SWATCH = ['#7d3a22', '#3d2c25', '#8a5a2a', '#5c2f39', '#2a2320', '#9a4328'];
const SWATCH_E = ['#ff9fb1', '#8fc8ff', '#ffd36e', '#9be7b0', '#c9a7ff', '#ffb98a'];
const TW = 200, TH = 210;

let el = null, cards = [], sw = [], sel = { look: 'a', color: 0 }, thumbs = null, open = false, first = true;

function kindOf(name){
  const w = String(name || '').trim().split(/\s+/).pop();
  return KIND_TEXT[w] ? w : '';
}
function descOf(L){
  if (L.id !== 'c') return L.desc;
  const k = kindOf(G.me.name);
  return k ? `내 이름(${k})엔 ${KIND_TEXT[k]}` : '그냥 개미는 소품 없이 (이름에 불개미·서학개미… 가 있으면 소품)';
}

// one small renderer for all six thumbnails
function thumbRig(){
  if (thumbs) return thumbs;
  const canvas = document.createElement('canvas');
  const r = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
  r.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); r.setSize(TW, TH, false); r.outputEncoding = T.sRGBEncoding;
  const scene = new T.Scene();
  scene.add(new T.HemisphereLight('#c9d6ff', '#2a241c', 0.6));
  const key = new T.DirectionalLight('#fff1dc', 0.95); key.position.set(-4, 9, 7); scene.add(key);
  const rim = new T.DirectionalLight('#6f9bff', 0.6); rim.position.set(5, 4, -8); scene.add(rim);
  const cam = new T.PerspectiveCamera(30, TW / TH, 0.1, 50);
  cam.position.set(0.95, 1.45, 3.6); cam.lookAt(0, 0.82, 0);
  return (thumbs = { r, scene, cam });
}
function drawThumbs(){
  const { r, scene, cam } = thumbRig();
  for (const c of cards){
    const P = G.buildLook(c.id, sel.color, G.me.name);
    P.g.rotation.y = 0.55;   // three-quarter, facing the camera
    scene.add(P.g);
    r.render(scene, cam);
    const x = c.canvas.getContext('2d');
    x.clearRect(0, 0, c.canvas.width, c.canvas.height);
    x.drawImage(r.domElement, 0, 0, c.canvas.width, c.canvas.height);
    scene.remove(P.g); P.mats.forEach(m => m.dispose());
  }
}
function dropThumbs(){
  if (!thumbs) return;
  thumbs.r.dispose(); thumbs.r.forceContextLoss(); thumbs = null;
}

function render(){
  for (const c of cards){ const on = c.id === sel.look; c.btn.classList.toggle('on', on); c.btn.setAttribute('aria-checked', String(on)); c.desc.textContent = descOf(G.LOOKS.find(l => l.id === c.id)); }
  const pal = sel.look === 'e' ? SWATCH_E : SWATCH;
  sw.forEach((b, i) => { b.style.background = pal[i]; const on = i === sel.color; b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on)); });
}

function build(){
  el = document.createElement('div');
  el.className = 'lookpick'; el.hidden = true;
  el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'lookPickTitle');
  el.innerHTML = `
    <div class="lp-card">
      <div class="lp-head"><p class="lp-title" id="lookPickTitle">어떤 개미로 들어갈까요?</p><p class="lp-sub">나중에 위쪽 <b>내 개미</b>에서 바꿀 수 있어요</p></div>
      <div class="lp-grid" role="radiogroup" aria-label="개미 모양"></div>
      <div class="lp-colors" role="radiogroup" aria-label="몸 색"><span class="lp-lbl">몸 색</span></div>
      <button type="button" class="lp-go">이 개미로 입장</button>
    </div>`;
  const grid = el.querySelector('.lp-grid'), colors = el.querySelector('.lp-colors');
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  cards = G.LOOKS.map((L, i) => {
    const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'lp-opt'; btn.setAttribute('role', 'radio');
    const canvas = document.createElement('canvas'); canvas.width = TW * dpr; canvas.height = TH * dpr; canvas.className = 'lp-thumb';
    const name = document.createElement('span'); name.className = 'lp-name'; name.innerHTML = `<b>${'ABCDEF'[i]}</b> ${L.name}`;
    const desc = document.createElement('span'); desc.className = 'lp-desc';
    btn.append(canvas, name, desc);
    btn.addEventListener('click', () => { sel.look = L.id; render(); });
    btn.addEventListener('dblclick', confirm);
    grid.appendChild(btn);
    return { id: L.id, btn, canvas, desc };
  });
  sw = SWATCH.map((c, i) => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'lp-sw'; b.setAttribute('role', 'radio'); b.setAttribute('aria-label', '색 ' + (i + 1));
    b.addEventListener('click', () => { if (sel.color === i) return; sel.color = i; render(); drawThumbs(); });
    colors.appendChild(b); return b;
  });
  el.querySelector('.lp-go').addEventListener('click', confirm);
  // keys stay in here (walking keys must not move the ant behind); Enter picks, arrows move the choice
  el.addEventListener('keydown', e => {
    e.stopPropagation();
    if (e.key === 'Enter'){ e.preventDefault(); confirm(); }
    else if (e.key === 'Escape' && !first){ e.preventDefault(); close(); }
    else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft'){
      const i = G.LOOK_IDS.indexOf(sel.look), n = G.LOOK_IDS.length;
      sel.look = G.LOOK_IDS[(i + (e.key === 'ArrowRight' ? 1 : n - 1)) % n]; render(); cards.find(c => c.id === sel.look).btn.focus();
    }
  });
  el.addEventListener('keyup', e => e.stopPropagation());
  el.addEventListener('pointerdown', e => { e.stopPropagation(); if (e.target === el && !first) close(); });
  document.getElementById('app').appendChild(el);
}

export function openPick(){
  if (!el) build();
  sel = { look: G.me.look || 'a', color: G.me.color | 0 };
  open = true; el.hidden = false; document.body.classList.add('picking');
  render();
  requestAnimationFrame(() => { drawThumbs(); cards.find(c => c.id === sel.look).btn.focus({ preventScroll: true }); });
}
function close(){
  open = false; el.hidden = true; document.body.classList.remove('picking'); first = false;
  dropThumbs();
  const cv = document.getElementById('scene'); if (cv) cv.focus({ preventScroll: true });
}
function confirm(){
  const me = G.me;
  me.look = sel.look; me.color = sel.color; G.saveMe();
  G.player.setLook(sel.look, sel.color);
  if (G.sendState) G.sendState(true);
  close();
}

export function init(){
  // 내 개미: next to the music button at the top right
  const right = document.querySelector('.hud-top .right');
  if (right){
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'pill me-btn'; b.title = '내 개미 바꾸기'; b.setAttribute('aria-label', '내 개미 바꾸기');
    b.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="13" r="6"/><path d="M9.5 7.6 7.5 3.5M14.5 7.6l2-4.1"/><circle cx="10" cy="12.5" r=".9" fill="currentColor"/><circle cx="14" cy="12.5" r=".9" fill="currentColor"/></svg><span class="btn-text">내 개미</span>';
    b.addEventListener('click', e => { e.stopPropagation(); openPick(); });
    right.insertBefore(b, right.firstChild);
  }
  G.openPick = openPick;
  G.picking = () => open;
  openPick();
}
