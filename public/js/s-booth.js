// s-booth: two 제휴 홍보 부스 (partner kiosks) on the back wall, our own design: a glossy black cabinet with a brand plate,
// a tall body with a glowing top screen (the pitch) and a white touch screen (제휴 문의 · 인스타그램 DM), a small camera
// between them and a little ant mascot waving from the top. Tapping a kiosk opens the Instagram profile (G.IG_URL).
import { G } from './g.js';
import { KIOSKS } from './lounge.js';
const T = window.THREE;

const PITCH = [
  { label: 'PARTNER BOOTH · 제휴 부스', big: ['이 자리,', '당신의 브랜드로'], sub: '객장 제휴 · 협찬 · 팝업 부스' },
  { label: 'POP-UP BOOTH · 팝업 부스', big: ['개미들이 모이는 곳에', '브랜드를 세워 보세요'], sub: '이벤트 · 굿즈 · 신규 서비스 홍보' },
];
const MASCOT = [{ look: 'e', color: 0 }, { look: 'a', color: 5 }];   // a pink jelly ant and a brown mascot ant

function canvasOf(w, h){ const c = document.createElement('canvas'); c.width = w; c.height = h; return { c, x: c.getContext('2d'), t: G.canvasTex(c) }; }
function fitFont(x, text, weight, max, min, width){
  let fs = max; x.font = `${weight} ${fs}px ${G.UI}`;
  while (fs > min && x.measureText(text).width > width){ fs -= 2; x.font = `${weight} ${fs}px ${G.UI}`; }
  return fs;
}

// the top screen: the pitch (dark, glowing)
function drawTop(k, i){
  const { c, x } = k, W = c.width, H = c.height, P = PITCH[i];
  const g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#13204a'); g.addColorStop(1, '#070b18'); x.fillStyle = g; x.fillRect(0, 0, W, H);
  const glow = x.createRadialGradient(W * 0.8, H * 0.2, 10, W * 0.8, H * 0.2, W * 0.7); glow.addColorStop(0, 'rgba(63,108,255,.35)'); glow.addColorStop(1, 'rgba(63,108,255,0)');
  x.fillStyle = glow; x.fillRect(0, 0, W, H);
  x.strokeStyle = 'rgba(201,164,90,.7)'; x.lineWidth = 4; x.strokeRect(18, 18, W - 36, H - 36);
  x.textBaseline = 'alphabetic'; x.textAlign = 'left';
  x.fillStyle = '#e2c27e'; x.font = `700 46px ${G.UI}`; x.fillText(P.label, 60, 104);
  x.fillStyle = '#d9342b'; x.fillRect(60, 126, 90, 7);
  x.fillStyle = '#ffffff';
  const one = P.big.join(' ');
  if (fitFont(x, one, 700, 156, 60, W - 120) >= 96) x.fillText(one, 60, H * 0.64);
  else P.big.forEach((l, j) => { fitFont(x, l, 700, 96, 50, W - 120); x.fillText(l, 60, H * 0.44 + j * 104); });
  x.fillStyle = 'rgba(236,231,220,.82)'; x.font = `500 48px ${G.UI}`; x.fillText(P.sub, 60, H - 56);
  k.t.needsUpdate = true;
}
// the touch screen: how to get in touch (light, like a kiosk's UI)
function drawTouch(k){
  const { c, x } = k, W = c.width, H = c.height, handle = '@' + (G.IG_HANDLE || '');
  x.fillStyle = '#f4f3ef'; x.fillRect(0, 0, W, H);
  x.fillStyle = '#e8e6df'; x.fillRect(0, 0, W, 100);
  x.fillStyle = '#1b1d22'; x.font = `700 48px ${G.UI}`; x.textBaseline = 'middle'; x.textAlign = 'left'; x.fillText('제휴 문의', 60, 52);
  x.fillStyle = '#6b6f78'; x.font = `500 40px ${G.UI}`; x.textAlign = 'right'; x.fillText('인스타그램 DM', W - 60, 52);
  x.textAlign = 'left'; x.textBaseline = 'alphabetic';
  const bw = 600, LW = W - bw - 140;
  x.fillStyle = '#6b6f78'; x.font = `500 48px ${G.UI}`; x.fillText('제휴·협찬·부스 입점은 여기로 DM 주세요', 60, 196);
  x.fillStyle = '#111317'; fitFont(x, handle, 700, 150, 60, LW); x.fillText(handle, 56, 360);
  x.fillStyle = '#c9a45a'; const hw = Math.min(LW, x.measureText(handle).width); x.fillRect(60, 384, hw, 7);
  x.fillStyle = '#6b6f78'; x.font = `500 42px ${G.UI}`; x.fillText('광고 · 브랜드 팝업 · 이벤트 협업 모두 환영해요', 60, H - 64);
  // a button on the right
  const bx = W - bw - 60, by = H / 2 - 30;
  x.fillStyle = '#3f6cff'; x.beginPath(); (x.roundRect ? x.roundRect(bx, by, bw, 140, 70) : x.rect(bx, by, bw, 140)); x.fill();
  x.fillStyle = '#ffffff'; x.font = `700 54px ${G.UI}`; x.textAlign = 'center'; x.fillText('눌러서 DM 보내기 →', bx + bw / 2, by + 89); x.textAlign = 'left';
  k.t.needsUpdate = true;
}
// the brand plate on the cabinet
function drawPlate(k){
  const { c, x } = k, W = c.width, H = c.height;
  x.fillStyle = '#0b0d12'; x.fillRect(0, 0, W, H);
  x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillStyle = '#ffffff'; fitFont(x, G.BRAND, 700, 120, 60, W - 80); x.fillText(G.BRAND, W / 2, H * 0.46);
  x.fillStyle = '#e2c27e'; x.font = `700 40px ${G.UI}`; x.fillText('PARTNER BOOTH', W / 2, H * 0.78);
  k.t.needsUpdate = true;
}

const booths = [];
function openIg(){
  const url = G.IG_URL;
  if (!url || url === '#') return;
  try { window.open(url, '_blank', 'noopener'); } catch (e) {}
}

function buildKiosk(pos, i){
  const g = new T.Group(); g.position.set(pos.x, 0, pos.z); g.rotation.y = Math.PI; g.scale.setScalar(1.12);   // (built facing +z; turned to face the lounge)
  G.scene.add(g);
  const black = new T.MeshStandardMaterial({ color: '#0d0f14', roughness: 0.25, metalness: 0.35 });
  const trim = new T.MeshStandardMaterial({ color: '#1c2030', roughness: 0.4, metalness: 0.6 });
  const gold = new T.MeshStandardMaterial({ color: '#c9a45a', roughness: 0.3, metalness: 0.85 });
  const box = (w, h, d, m, x, y, z) => { const b = new T.Mesh(new T.BoxGeometry(w, h, d), m); b.position.set(x, y, z); g.add(b); return b; };
  const parts = [];
  // cabinet + plate
  parts.push(box(2.04, 0.92, 0.66, black, 0, 0.46, 0));
  box(2.08, 0.03, 0.7, gold, 0, 0.935, 0);
  const plate = canvasOf(1536, 300); drawPlate(plate);
  const pm = new T.Mesh(new T.PlaneGeometry(1.54, 0.3), new T.MeshBasicMaterial({ map: plate.t, fog: false }));
  pm.position.set(0, 0.5, 0.332); g.add(pm); parts.push(pm);
  // the tall body, set back a little, its face leaning back slightly
  const body = new T.Group(); body.position.set(0, 0.95, -0.06); body.rotation.x = -0.08; g.add(body);
  const bm = new T.Mesh(new T.BoxGeometry(1.88, 1.36, 0.42), black); bm.position.set(0, 0.68, 0); body.add(bm); parts.push(bm);
  const rimTop = new T.Mesh(new T.BoxGeometry(1.92, 0.04, 0.46), trim); rimTop.position.set(0, 1.37, 0); body.add(rimTop);
  // top screen (the pitch) and touch screen (the contact)
  const top = canvasOf(2048, 580); drawTop(top, i);
  const tm = new T.Mesh(new T.PlaneGeometry(1.7, 0.48), new T.MeshBasicMaterial({ map: top.t, fog: false, toneMapped: false }));
  tm.position.set(0, 1.04, 0.212); body.add(tm); parts.push(tm);
  const touch = canvasOf(2048, 590); drawTouch(touch);
  const um = new T.Mesh(new T.PlaneGeometry(1.54, 0.443), new T.MeshBasicMaterial({ map: touch.t, fog: false }));
  um.position.set(0, 0.36, 0.212); body.add(um); parts.push(um);
  // the camera between them, and a thin gold line round each screen
  const cam = new T.Mesh(new T.CylinderGeometry(0.045, 0.045, 0.03, 24), trim); cam.rotation.x = Math.PI / 2; cam.position.set(0, 0.7, 0.215); body.add(cam);
  const lens = new T.Mesh(new T.CircleGeometry(0.022, 20), new T.MeshStandardMaterial({ color: '#05060a', roughness: 0.05, metalness: 0.8 })); lens.position.set(0, 0.7, 0.232); body.add(lens);
  for (const [y, w, h] of [[1.04, 1.72, 0.5], [0.36, 1.56, 0.463]]){
    const f = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: '#c9a45a', transparent: true, opacity: 0.55 }));
    f.position.set(0, y, 0.209); body.add(f);
  }
  // a soft glow on the floor in front, from the screens
  const glow = new T.Mesh(new T.PlaneGeometry(3.2, 1.3), new T.MeshBasicMaterial({ map: G.glowMat.map, color: '#3f6cff', transparent: true, opacity: 0.22, blending: T.AdditiveBlending, depthWrite: false }));
  glow.rotation.x = -Math.PI / 2; glow.position.set(0, 0.015, 0.75); g.add(glow);
  // the mascot on top, waving
  if (G.buildLook){
    const M = MASCOT[i % MASCOT.length], P = G.buildLook(M.look, M.color, '');
    P.g.scale.setScalar(0.66); P.g.position.set(0.55, 1.39, -0.02); P.g.rotation.y = -0.35;   // (body space: the rim is at 1.37)
    P.armR.rotation.set(-2.7, 0, -0.35); P.armL.rotation.z = 0.25;
    P.antL.rotation.set(0.25, 0, -0.35); P.antR.rotation.set(0.25, 0, 0.35);
    body.add(P.g);
    booths.push({ P, t0: i * 1.3 });
  }
  const hits = parts.map(obj => ({ obj, tap: () => { openIg(); return true; }, hover: () => true }));
  G.tapTargets = G.tapTargets || [];
  G.tapTargets.push(...hits);
  return { top, touch, plate, i };
}

const kiosks = [];
function redraw(){ for (const k of kiosks){ drawTop(k.top, k.i); drawTouch(k.touch); drawPlate(k.plate); } }

// the mascots wave and bob a little
let last = 0;
function tick(t){
  requestAnimationFrame(tick);
  if (G.reduceMotion || t - last < 33) return;
  last = t;
  const s = t / 1000;
  for (const b of booths){
    const w = Math.sin(s * 3.2 + b.t0);
    b.P.armR.rotation.z = -0.35 + w * 0.35;
    b.P.body.position.y = Math.abs(Math.sin(s * 1.6 + b.t0)) * 0.03;
    b.P.antL.rotation.x = 0.25 + Math.sin(s * 2.3 + b.t0) * 0.12; b.P.antR.rotation.x = 0.25 + Math.sin(s * 2.3 + b.t0 + 0.8) * 0.12;
  }
}

export function init(){
  if (!G.scene) return;
  KIOSKS.forEach((p, i) => kiosks.push(buildKiosk(p, i)));
  requestAnimationFrame(tick);
  if (document.fonts) document.fonts.load(`700 92px ${G.UI}`, '이 자리, 당신의 브랜드로 개미들이 모이는 곳에 브랜드를 세워 보세요 @' + (G.IG_HANDLE || '') + ' PARTNER BOOTH 제휴 문의 인스타그램 DM 눌러서 보내기').then(redraw).catch(() => {});
}
