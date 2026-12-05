import * as THREE from 'three';
import { ICONS } from './icons.js';
import { origURL } from './assets.js';

// ============================================================ main-mode extras
// PetSpeechBubble, EggPackPopup + EggSpinPopup, TimedBoost(Hatch) icons, local notifications, home-screen user counts
export function createExtras(X) {
  const { S, world, makeLabel, slotViews, SLOT_POS, RARITY, MUT, SIZE, ZONES, rollEgg, placeOwnedEgg, toast, sfx, fmt, eggName, fullPetName, save, isNight, fmtT } = X;
  const $ = (id) => document.getElementById(id);
  S.ex = Object.assign({ packAt: 0, hatchBoostUntil: 0, hatchFreeAt: 0, notif: false, packs: 0 }, S.ex || {});

  // ---------- css
  const css = document.createElement('style');
  css.textContent = `
  .exm{position:fixed;inset:0;z-index:40;display:none;align-items:center;justify-content:center;background:rgba(10,8,30,.55)}
  .exm.show{display:flex}
  .exp{width:min(520px,94vw);background:#fff;border:5px solid #15102b;border-radius:26px;box-shadow:0 8px 0 #15102b;overflow:hidden;font-family:Jua,sans-serif;transform:scale(.6);opacity:0;transition:transform .25s cubic-bezier(.3,1.6,.5,1),opacity .2s}
  .exm.show .exp{transform:scale(1);opacity:1}
  .exh{position:relative;padding:12px 18px;font:900 30px 'Lilita One',Jua,sans-serif;color:#fff;text-shadow:0 3px 0 #15102b;-webkit-text-stroke:1.5px #15102b;background:linear-gradient(#ffb03d,#ff7a1f)}
  .exh .x{position:absolute;right:12px;top:10px;width:40px;height:40px;border-radius:12px;border:3px solid #15102b;background:#ff4d6d;color:#fff;font:900 22px sans-serif;box-shadow:0 3px 0 #15102b;cursor:pointer}
  .exb{padding:14px 16px;color:#2a2440}
  .exbtn{display:inline-block;padding:10px 22px;border:4px solid #15102b;border-radius:16px;font:900 22px 'Lilita One',Jua,sans-serif;color:#fff;text-shadow:0 2px 0 #15102b;box-shadow:0 4px 0 #15102b;cursor:pointer;background:linear-gradient(#7dff7d,#2fb04f)}
  .exbtn[disabled]{filter:grayscale(1) brightness(.85);cursor:default}
  .pkSlots{display:flex;gap:12px;justify-content:center;margin:6px 0 12px}
  .pkSlot{width:96px;height:110px;border:4px solid #15102b;border-radius:18px;background:radial-gradient(#fff 30%,#ffe9b0);display:flex;align-items:center;justify-content:center;position:relative;overflow:hidden}
  .pkSlot .gl{position:absolute;inset:-40%;background:repeating-conic-gradient(#ffd23f66 0 12deg,transparent 12deg 24deg);animation:pkspin 4s linear infinite}
  .pkSlot svg{width:70px;height:70px;position:relative}
  @keyframes pkspin{to{transform:rotate(360deg)}}
  .rates{display:grid;grid-template-columns:repeat(5,1fr);gap:6px;margin-bottom:12px}
  .rates div{border:3px solid #15102b;border-radius:12px;text-align:center;padding:4px 2px;font-size:14px;color:#fff;text-shadow:0 2px 0 #15102b}
  .spinWin{position:relative;height:150px;border:4px solid #15102b;border-radius:18px;background:linear-gradient(#2a2650,#3d3478);overflow:hidden;margin:6px 0 10px}
  .spinRow{position:absolute;top:18px;left:0;display:flex;gap:10px;will-change:transform}
  .spinCell{width:96px;height:110px;flex:0 0 96px;border:4px solid #15102b;border-radius:16px;display:flex;flex-direction:column;align-items:center;justify-content:center;font-size:12px;color:#fff;text-shadow:0 2px 0 #15102b;transition:transform .08s}
  .spinCell svg{width:60px;height:60px}
  .spinMark{position:absolute;left:50%;top:0;bottom:0;width:6px;margin-left:-3px;background:#ffd23f;box-shadow:0 0 12px #ffd23f;z-index:2}
  .spinRes{text-align:center;font:900 24px 'Lilita One',Jua,sans-serif;min-height:34px;text-shadow:0 2px 0 #15102b;-webkit-text-stroke:1px #15102b}
  #exBoosts{position:fixed;left:calc(12px + env(safe-area-inset-left));top:calc(var(--exTop,352px));display:flex;flex-direction:column;gap:6px;z-index:6;pointer-events:auto}
  .tbi{display:flex;align-items:center;gap:6px;padding:3px 10px 3px 4px;border:3px solid #15102b;border-radius:14px;background:#2a2650;color:#fff;font:900 16px 'Lilita One',Jua,sans-serif;box-shadow:0 3px 0 #15102b;cursor:pointer}
  .tbi svg{width:28px;height:28px}
  .tbi.on{background:linear-gradient(#5fd3ff,#2a9bdc);animation:tbp 1.2s ease-in-out infinite}
  .tbi.ready{background:linear-gradient(#ffd23f,#ff9a1f)}
  @keyframes tbp{50%{transform:scale(1.06)}}
  .uc{font:15px Jua,sans-serif;color:#2fb04f;margin:-4px 0 8px}
  .uc b{font-family:'Lilita One',Jua,sans-serif;color:#15102b}
  .uc i{display:inline-block;width:9px;height:9px;border-radius:50%;background:#35e06a;margin-right:4px;box-shadow:0 0 6px #35e06a}
  `;
  document.head.appendChild(css);
  const mk = (html) => { const d = document.createElement('div'); d.className = 'exm'; d.innerHTML = html; document.body.appendChild(d); d.addEventListener('pointerdown', (e) => e.stopPropagation()); return d; };
  const eggSvg = (c, c2 = '#ffffff') => `<svg viewBox="0 0 100 100"><path d="M50 8C30 8 16 40 16 60c0 20 15 32 34 32s34-12 34-32C84 40 70 8 50 8z" fill="${c}" stroke="#15102b" stroke-width="5"/><circle cx="38" cy="42" r="6" fill="${c2}" opacity=".7"/><circle cx="60" cy="62" r="8" fill="${c2}" opacity=".5"/><path d="M34 26c4-6 9-9 14-9" stroke="#fff" stroke-width="5" stroke-linecap="round" fill="none" opacity=".8"/></svg>`;
  const eggCol = (d) => (d.m ? MUT[d.m].c : RARITY[d.r].c);

  // ---------- timed boosts HUD (TimedBoostIcon: speed + hatch)
  const boostBox = document.createElement('div'); boostBox.id = 'exBoosts'; boostBox.style.display = 'none'; document.body.appendChild(boostBox); // original: hatch booster / egg packs are IAP-only -> not offered
  boostBox.innerHTML = `<div class="tbi" id="tbHatch">${eggSvg('#7dd3ff')}<span>부화 x2</span></div><div class="tbi" id="tbPack">${eggSvg('#ffd23f')}<span>알 팩</span></div>`;
  boostBox.addEventListener('pointerdown', (e) => e.stopPropagation());
  const HATCH_CD = 20 * 60e3, HATCH_LEN = 5 * 60e3, PACK_CD = 12 * 60e3;
  const hatchOn = () => Date.now() < S.ex.hatchBoostUntil;
  $('tbHatch').onclick = () => {
    if (hatchOn()) return toast('부화 x2가 이미 켜져 있어요', '#7dd3ff');
    const w = HATCH_CD - (Date.now() - S.ex.hatchFreeAt); if (w > 0) return toast('부화 x2는 ' + fmtT(w / 1000) + ' 후에 다시 받을 수 있어요', '#ffb52e');
    S.ex.hatchFreeAt = Date.now(); S.ex.hatchBoostUntil = Date.now() + HATCH_LEN; S.ex.hatchMulV = 2; sfx.buy(); toast('부화 속도 x2! (5분)', '#7dd3ff'); save();
  };
  $('tbPack').onclick = () => openPack();

  // ---------- egg pack (EggPackPopup: timer, rate labels, slot glows, GrantEggs)
  const packM = mk(`<div class="exp"><div class="exh">알 팩<button class="x">✕</button></div><div class="exb">
    <div style="text-align:center;font-size:17px;margin-bottom:6px">가장 먼 구역 기준 알 3개! <span id="pkTime" style="color:#ff7a1f"></span></div>
    <div class="pkSlots">${[0, 1, 2].map(() => `<div class="pkSlot"><div class="gl"></div>${eggSvg('#ffe14d')}</div>`).join('')}</div>
    <div class="rates" id="pkRates"></div>
    <div style="text-align:center"><button class="exbtn" id="pkOpen">열기</button></div></div></div>`);
  packM.querySelector('.x').onclick = () => packM.classList.remove('show');
  const bestZone = () => { let zi = 0; ZONES.forEach((q, i) => { if ((S.index && Object.keys(S.index).some((k) => +k.split('-')[0] === i)) || S.speed >= q.rec) zi = i; }); return zi; };
  function packRates(zi) { const pool = ZONES[zi].pool; const s = pool.reduce((a, b) => a + b, 0); return pool.map((w, r) => ({ r, p: w / s })).filter((x) => x.p > 0).sort((a, b) => b.r - a.r).slice(0, 5); }
  function openPack() {
    const zi = bestZone(); $('pkRates').innerHTML = packRates(zi).map((x) => `<div style="background:${RARITY[x.r].c}">${RARITY[x.r].n}<br><b>${(x.p * 100).toFixed(x.p < 0.01 ? 2 : 1)}%</b></div>`).join('');
    packM.classList.add('show'); updPack();
  }
  function updPack() { const w = PACK_CD - (Date.now() - S.ex.packAt); $('pkOpen').disabled = w > 0; $('pkTime').textContent = w > 0 ? '다음 무료 팩까지 ' + fmtT(w / 1000) : '지금 무료!'; }
  $('pkOpen').onclick = async () => {
    if (Date.now() - S.ex.packAt < PACK_CD) return sfx.no();
    S.ex.packAt = Date.now(); S.ex.packs++; packM.classList.remove('show'); save();
    const zi = bestZone(); const res = [0, 1, 2].map(() => rollEgg(zi, { minR: 1 }));
    for (const d of res) { await spin(d, zi); placeOwnedEgg(d); }
    toast('알 3개를 받았어요!', '#ffe14d'); save();
  };

  // ---------- egg spin (EggSpinPopup: cells scroll, center scale, land on result, punch, auto close)
  const spinM = mk(`<div class="exp"><div class="exh" style="background:linear-gradient(#b36bff,#7a3dff)">알 뽑기</div><div class="exb">
    <div class="spinWin"><div class="spinMark"></div><div class="spinRow" id="spRow"></div></div><div class="spinRes" id="spRes"></div>
    <div style="text-align:center;color:#888;font-size:14px">화면을 누르면 빨리 멈춰요</div></div></div>`);
  function spin(result, zi) {
    return new Promise((done) => {
      const row = $('spRow'); const N = 30, RES = 24; /* original: 30 cells, result at #25 */ const cells = [];
      row.innerHTML = '';
      for (let i = 0; i < N; i++) { const d = i === RES ? result : rollEgg(zi); const c = document.createElement('div'); c.className = 'spinCell'; c.style.background = `linear-gradient(${eggCol(d)},#2a2650)`; c.innerHTML = eggSvg(eggCol(d)) + `<span>${RARITY[d.r].n}</span>`; row.appendChild(c); cells.push(c); }
      $('spRes').textContent = ''; spinM.classList.add('show');
      const W = spinM.querySelector('.spinWin').clientWidth, step = 106; const endX = -(RES * step + 48 - W / 2) + (Math.random() * 40 - 20);
      const T0 = performance.now(); let dur = 3500, lastTick = -1, landed = false; let skip = false;
      spinM.onpointerdown = () => { if (!landed) skip = true; };
      const fr = (now) => {
        let k = Math.min(1, (now - T0) / dur); if (skip) { k = 1; }
        const e = 1 - Math.pow(1 - k, 4); const x = endX * e; row.style.transform = `translateX(${x}px)`;
        const idx = Math.floor((-x + W / 2) / step); if (idx !== lastTick) { lastTick = idx; sfx.tick(); }
        cells.forEach((c, i) => { const cx = i * step + 48 + x - W / 2; const s = 0.6 + 0.8 * Math.max(0, 1 - Math.abs(cx) / 200); /* center 1.4, edge 0.6 */ c.style.transform = `scale(${s})`; });
        if (k < 1) return requestAnimationFrame(fr);
        landed = true; const c = cells[RES]; c.animate([{ transform: 'scale(1.25)' }, { transform: 'scale(1.55)' }, { transform: 'scale(1.3)' }], { duration: 380 });
        $('spRes').textContent = eggName(result); $('spRes').style.color = eggCol(result); (result.r >= 5 ? sfx.levelup : sfx.reveal)();
        setTimeout(() => { spinM.classList.remove('show'); done(); }, 1500);
      };
      requestAnimationFrame(fr);
    });
  }

  // ---------- pet speech bubbles (PetSpeechBubble)
  const HATCH_LINES = ['안녕! 반가워!', '여기가 내 집이야?', '돈 벌어올게!']; // original: 3 hatch lines
  const IDLE_LINES = ['오늘도 열일 중!', '심심해~', '코인 냠냠', '주인님 최고!', '더 큰 알 가져와!', 'zZ...']; // original: 6 idle lines
  const bubbles = slotViews.map(() => { const l = makeLabel(560, 110); l.scale.set(5.6, 1.1, 1); l.visible = false; l.position.y = 5.2; l.renderOrder = 5; return { l, hideAt: 0, next: 15 + Math.random() * 25 }; });
  slotViews.forEach((v, i) => v.g.add(bubbles[i].l));
  let nextGlobal = 0; const MAXV = 2;
  function say(i, line, T) { const b = bubbles[i]; b.l.userData.set([{ t: line, s: 40, c: '#ffffff', bg: '#6a4fe0' }]); b.l.visible = true; b.hideAt = T + 2.5; b.pop = 0; }
  function sayHatch(i) { const T = performance.now() / 1000; say(i, HATCH_LINES[Math.floor(Math.random() * HATCH_LINES.length)], T); nextGlobal = T + 3; }
  function tickBubbles(T, near) {
    let vis = 0; bubbles.forEach((b) => { if (b.l.visible) { if (T > b.hideAt) b.l.visible = false; else { vis++; b.pop = Math.min(1, (b.pop || 0) + 0.12); const s = 0.6 + 0.4 * b.pop + Math.sin(b.pop * Math.PI) * 0.15; b.l.scale.set(5.6 * s, 1.1 * s, 1); } } });
    if (!near || T < nextGlobal || vis >= MAXV) return;
    const pets = S.slots.map((c, i) => (c && c.pet && slotViews[i].obj ? i : -1)).filter((i) => i >= 0 && T > bubbles[i].next);
    if (!pets.length) return; const i = pets[Math.floor(Math.random() * pets.length)];
    const line = IDLE_LINES[Math.floor(Math.random() * IDLE_LINES.length)];
    say(i, line, T); bubbles[i].next = T + 15 + Math.random() * 25; nextGlobal = T + 3;
  }

  // ---------- local notifications (LocalNotificationManager / Push)
  let notifTimer = null;
  function scheduleNotif() {
    clearTimeout(notifTimer); if (!S.ex.notif || !('Notification' in window) || Notification.permission !== 'granted') return;
    const waits = S.slots.filter((c) => c && c.egg && c.left > 0).map((c) => c.left); if (!waits.length) return;
    const w = Math.min(...waits) / (hatchOn() ? 2 : 1);
    notifTimer = setTimeout(() => { if (document.hidden) new Notification('알도둑 대작전', { body: '알이 부화할 준비가 됐어요! 열어보세요 🥚' }); }, w * 1000);
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) scheduleNotif(); else clearTimeout(notifTimer); });
  async function toggleNotif() {
    if (!('Notification' in window)) return toast('이 브라우저는 알림을 지원하지 않아요', '#ffb52e');
    if (!S.ex.notif) { const p = await Notification.requestPermission(); if (p !== 'granted') return toast('알림 권한이 거부됐어요', '#ff6b6b'); }
    S.ex.notif = !S.ex.notif; save(); syncNotifBtn(); toast(S.ex.notif ? '부화 알림 켜짐' : '부화 알림 꺼짐', '#7dd3ff');
  }
  let notifBtn = null;
  function syncNotifBtn() { if (notifBtn) notifBtn.textContent = S.ex.notif ? '켜짐' : '꺼짐'; }
  { const body = document.querySelector('#mSet .pb'); if (body) { const r = document.createElement('div'); r.className = 'row'; r.innerHTML = '<div class="gr"><div class="nm">부화 알림</div><div class="ds">탭을 닫아 둬도 알이 다 부화하면 알려줘요</div></div><button class="b bl">꺼짐</button>'; body.insertBefore(r, body.lastElementChild); notifBtn = r.querySelector('button'); notifBtn.onclick = toggleNotif; syncNotifBtn(); } }

  // ---------- asset pack setting (free CC0 assets vs original game models/sounds from ./assets-orig)
  { const body = document.querySelector('#mSet .pb'); if (body) { const row = document.createElement('div'); row.className = 'row'; row.innerHTML = '<div class="gr"><div class="nm">모델 · 소리</div><div class="ds">원작 에셋은 내 APK에서 추출한 개인용 팩(assets-orig)이 있을 때만 적용돼요</div></div><button class="b bl"></button>'; body.insertBefore(row, body.firstElementChild); row.style.display = 'none'; fetch(origURL('manifest.json'), { method: 'HEAD' }).then((r) => { if (r.ok) row.style.display = ''; }).catch(() => {}); const btn = row.querySelector('button'); const sync = () => (btn.textContent = (S.pack || 'cc0') === 'orig' ? '원작' : '무료 에셋'); sync();
    btn.onclick = () => { S.pack = (S.pack || 'cc0') === 'orig' ? 'cc0' : 'orig'; save(); sync(); toast('다시 불러와서 적용해요…', '#7dd3ff'); setTimeout(() => location.reload(), 600); }; } }
  // ---------- home screen user counts (UI_HomeScene: fluctuating user counts per game slot)
  const UC = { modeSteal: 502, modeBreak: 327, modeJump: 255, modeFood: 74, modePet: 113, modeTower: 86 }; // original UI_HomeScene base user counts
  const BADGE = { modeSteal: ['Top Trending', 'Most Player'], modeBreak: ['Most Player'], modeJump: ['Most Player'], modeFood: ['Top Trending'], modePet: ['Most Player'], modeTower: ['Top Trending'] }; const LIKES = { modeSteal: 620, modeBreak: 620, modeJump: 620, modeFood: 81, modePet: 62, modeTower: 72 };
  const ucEls = {};
  for (const [id, base] of Object.entries(UC)) { const b = $(id); if (!b) continue; const d = document.createElement('div'); d.className = 'uc'; b.parentElement.insertBefore(d, b); const bd = document.createElement('div'); bd.innerHTML = (BADGE[id] || []).map((x) => `<span class="bd ${x === 'Most Player' ? 'mp' : ''}">${x === 'Most Player' ? '인기' : '급상승'}</span>`).join('') + `<span style="font:12px Jua;color:#888"> 👍 ${LIKES[id]}</span>`; b.parentElement.insertBefore(bd, d); ucEls[id] = { d, base, v: base * (0.9 + Math.random() * 0.2) }; }
  function fluct() { for (const k in ucEls) { const u = ucEls[k]; const up = Math.random() < 0.52; u.v = Math.max(u.base * 0.8, Math.min(u.base * 1.25, u.v + (up ? 1 : -1) * Math.ceil(Math.random() * 3))); u.d.innerHTML = `<i></i><b>${Math.round(u.v).toLocaleString()}</b>명 플레이 중`; } }
  fluct(); setInterval(fluct, 2200);

  // ---------- steal success (StealSuccessPopup)
  const ss = document.createElement("div"); Object.assign(ss.style, { position: "fixed", left: "50%", top: "24%", transform: "translate(-50%,-50%) scale(0)", zIndex: 9, pointerEvents: "none", textAlign: "center", transition: "transform .35s cubic-bezier(.3,1.7,.5,1), opacity .4s", opacity: 0 }); document.body.appendChild(ss);
  let ssT = null;
  function stealSuccess(d, hatchSec) {
    ss.innerHTML = `<div style="font:900 54px 'Lilita One',Jua,sans-serif;color:#ffe14d;-webkit-text-stroke:3px #15102b;text-shadow:0 5px 0 #15102b">훔치기 성공!</div><div style="display:inline-flex;align-items:center;gap:10px;margin-top:4px;padding:6px 16px;border:4px solid #15102b;border-radius:18px;background:#fff;box-shadow:0 4px 0 #15102b"><div style="width:46px;height:46px">${eggSvg(eggCol(d))}</div><div style="font:22px Jua,sans-serif;color:${eggCol(d)};-webkit-text-stroke:.6px #15102b">${eggName(d)}</div>${hatchSec ? `<div style="font:18px Jua,sans-serif;color:#555">⏱ ${fmtT(hatchSec)}</div>` : ""}</div>`;
    ss.style.opacity = 1; ss.style.transform = "translate(-50%,-50%) scale(1)"; clearTimeout(ssT); ssT = setTimeout(() => { ss.style.opacity = 0; ss.style.transform = "translate(-50%,-50%) scale(.7)"; }, 1700);
  }
  // ---------- per-frame
  let hudT = 0;
  function tick(dt, T, nearBase) {
    tickBubbles(T, nearBase);
    hudT -= dt; if (hudT > 0) return; hudT = 0.5;
    { const ix = document.getElementById('bIdx'); if (ix) { const r = ix.getBoundingClientRect(); boostBox.style.setProperty('--exTop', Math.round(r.bottom + 10) + 'px'); boostBox.style.left = Math.round(r.left) + 'px'; } }
    const hb = $('tbHatch'), on = hatchOn(), w = HATCH_CD - (Date.now() - S.ex.hatchFreeAt);
    hb.className = 'tbi' + (on ? ' on' : w <= 0 ? ' ready' : ''); hb.querySelector('span').textContent = on ? '부화 x' + (S.ex.hatchMulV || 2) + ' ' + fmtT((S.ex.hatchBoostUntil - Date.now()) / 1000) : w <= 0 ? '부화 x2 무료' : '부화 x2 ' + fmtT(w / 1000);
    const pw = PACK_CD - (Date.now() - S.ex.packAt), pb = $('tbPack'); pb.className = 'tbi' + (pw <= 0 ? ' ready' : ''); pb.querySelector('span').textContent = pw <= 0 ? '알 팩 무료' : '알 팩 ' + fmtT(pw / 1000);
    if (packM.classList.contains('show')) updPack();
  }
  return { tick, stealSuccess, sayHatch, hatchMul: () => (hatchOn() ? S.ex.hatchMulV || 2 : 1), spin, openPack, setHudVisible: () => {} };
}
