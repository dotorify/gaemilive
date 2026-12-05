import * as THREE from 'three';

// ============================================================ arena mode extensions (jump / tower / pet steal)
// Systems inferred from the original's class layout (JumpCoil*, JumpXp*, TowerRevive*, TowerBoxReward*, PanelLockHouse, BotBrain roles...).
// All art, names and numbers are original.
export function extendModes(X) {
  const CPF = { t: 0, cd: 0, alt: 0, alt0: 0, last: null, mesh: null };
  CPF.btn = document.createElement('div'); CPF.btn.innerHTML = '<div style="width:74px;height:74px;border-radius:50%;border:4px solid rgba(255,255,255,.9);background:rgba(120,80,255,.35);display:grid;place-items:center;font-size:34px">🪄</div><div class="cpl" style="font:900 18px Jua,sans-serif;color:#fff;text-shadow:0 2px 0 #15102b">카펫</div>';
  Object.assign(CPF.btn.style, { position: 'fixed', right: 'calc(120px + env(safe-area-inset-right))', bottom: 'calc(250px + env(safe-area-inset-bottom))', display: 'none', flexDirection: 'column', alignItems: 'center', gap: '2px', zIndex: 6, cursor: 'pointer' });
  document.body.appendChild(CPF.btn); CPF.lab = CPF.btn.querySelector('.cpl');
  const cpfToggle = () => { if (!(X.S.items && X.S.items.carpet)) return; const m = X.S.mode; if (m !== 'jump' && m !== 'tower') return; if (CPF.t > 0) { CPF.t = 0; CPF.cd = 20; return; } if (CPF.cd > 0) return X.toast('카펫은 ' + Math.ceil(CPF.cd) + '초 후에 다시 탈 수 있어요', '#ffb52e'); if (m === 'jump' && X.player.carry) return X.toast('알을 들고는 날 수 없어요!', '#ff9a3d'); CPF.t = 8; CPF.alt0 = CPF.alt = X.player.y; X.sfx.whoosh(); };
  CPF.btn.addEventListener('pointerdown', (ev) => { ev.stopPropagation(); cpfToggle(); });
  addEventListener('keydown', (ev) => { if (ev.code === 'KeyR' && !ev.repeat) cpfToggle(); });
  const { S, player, scene, world, V3, toast, popup, burst, sfx, fmt, income, fullPetName, RARITY, ZONES, makeAvatar, animateAvatar, makeLabel, makePet, flyCoins, d2, clamp, vib } = X;
  S.jump.coils = S.jump.coils || []; S.jump.coil = S.jump.coil ?? null; S.jump.tut = S.jump.tut ?? 0; S.jump.boostLvl = S.jump.boostLvl || 0; S.jump.boostUntil = S.jump.boostUntil || 0; S.jump.freeXpAt = S.jump.freeXpAt || 0;
  S.tw.tut = S.tw.tut ?? 0; S.tw.parts = S.tw.parts || []; S.tw.wear = S.tw.wear || { hat: null, back: null, hand: null }; S.tw.boxAt = S.tw.boxAt || 0; S.tw.speedBonus = S.tw.speedBonus || 0;
  S.pm.unlocked = 10; /* original: no paid slot unlock exists (no price/unlock method in StealPet); all 10 SlotPets usable */ S.pm.album = S.pm.album || {}; S.pm.items = S.pm.items || {}; S.pm.luckUntil = S.pm.luckUntil || 0;
  const now = () => Date.now();
  const $ = (id) => document.getElementById(id);

  // ---------------------------------------------------------------- UI kit
  const css = document.createElement('style');
  css.textContent = `
  #mxHud { position:fixed; inset:0; pointer-events:none; z-index:6; font-family:"Jua",sans-serif; }
  #mxHud .mx-top { position:absolute; top:176px; left:50%; transform:translateX(-50%); display:flex; flex-direction:column; align-items:center; gap:6px; }
  .mx-bar { width:min(380px,60vw); height:30px; background:#2a2650; border:4px solid #15102b; border-radius:16px; position:relative; overflow:hidden; box-shadow:0 4px 0 #15102b; }
  .mx-bar i { position:absolute; left:0; top:0; bottom:0; background:linear-gradient(#7de3ff,#2f8fff); transition:width .25s; }
  .mx-bar b { position:absolute; inset:0; display:flex; align-items:center; justify-content:center; color:#fff; font:20px "Lilita One","Jua",sans-serif; text-shadow:0 2px 0 #15102b; }
  .mx-lv { position:absolute; left:-4px; top:-4px; bottom:-4px; width:64px; background:linear-gradient(#ffe14d,#ff9a1f); border:4px solid #15102b; border-radius:16px; display:flex; align-items:center; justify-content:center; font:20px "Lilita One",sans-serif; color:#fff; text-shadow:0 2px 0 #15102b; z-index:2; }
  .mx-chips { display:flex; gap:6px; flex-wrap:wrap; justify-content:center; }
  .mx-chip { background:#fff; border:3px solid #15102b; border-radius:12px; padding:2px 10px; font-size:17px; color:#22204a; box-shadow:0 3px 0 #15102b; }
  .mx-chip.hot { background:linear-gradient(#ff9af0,#c63fff); color:#fff; text-shadow:0 2px 0 #15102b; }
  .mx-left { position:absolute; left:18px; top:356px; display:flex; flex-direction:column; gap:10px; pointer-events:auto; }
  .mx-btn { width:72px; height:62px; border:4px solid #15102b; border-radius:18px; color:#fff; font:17px "Jua",sans-serif; text-shadow:0 2px 0 #15102b; box-shadow:0 5px 0 #15102b; cursor:pointer; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:0; }
  .mx-btn span { font-size:26px; line-height:1.05; }
  .mx-btn:active { transform:translateY(3px); box-shadow:0 2px 0 #15102b; }
  .mx-info { position:absolute; right:110px; top:260px; background:rgba(255,255,255,.95); border:4px solid #15102b; border-radius:16px; padding:8px 14px; font-size:18px; color:#22204a; box-shadow:0 4px 0 #15102b; text-align:center; display:none; }
  #mxDx { position:fixed; z-index:7; width:96px; height:96px; border-radius:50%; border:5px solid #15102b; background:radial-gradient(#fff36b,#ff9a1f); font:26px "Lilita One",sans-serif; color:#fff; text-shadow:0 3px 0 #15102b; box-shadow:0 6px 0 #15102b; cursor:pointer; display:none; }
  #mxDmg { position:fixed; inset:0; pointer-events:none; z-index:9; opacity:0; box-shadow: inset 0 0 160px 60px rgba(255,30,40,.75); transition:opacity .5s; }
  #mxStolen { position:fixed; left:50%; top:150px; transform:translateX(-50%) scale(.6); z-index:9; opacity:0; pointer-events:none; background:linear-gradient(#ff6b6b,#d61f3a); color:#fff; border:5px solid #15102b; border-radius:20px; padding:10px 22px; font:24px "Jua",sans-serif; text-shadow:0 2px 0 #15102b; box-shadow:0 6px 0 #15102b; transition:opacity .25s, transform .25s; text-align:center; }
  #mxStolen.show { opacity:1; transform:translateX(-50%) scale(1); animation: mxPing .5s ease-in-out infinite alternate; }
  @keyframes mxPing { from { transform:translateX(-50%) scale(.96); } to { transform:translateX(-50%) scale(1.06); } }
  .mx-grid { display:grid; grid-template-columns:repeat(auto-fill,minmax(120px,1fr)); gap:8px; }
  .mx-card { background:#fff; border:3px solid #c9d2f0; border-radius:14px; padding:8px; text-align:center; font-size:15px; color:#22204a; }
  .mx-card .sw { height:54px; border-radius:10px; margin-bottom:6px; border:3px solid #15102b; display:flex; align-items:center; justify-content:center; font-size:28px; }
  .mx-card.lock { filter:grayscale(1) brightness(.85); }
  .mx-tabs { display:flex; gap:6px; margin-bottom:10px; flex-wrap:wrap; }
  .mx-tabs .b { padding:6px 12px; font-size:16px; }
  .mx-tabs .b.sel { outline:4px solid #ffe14d; }
  .mx-count { font:64px "Lilita One",sans-serif; color:#ff3d4d; text-align:center; text-shadow:0 4px 0 #15102b; }
  .mx-ring { width:100%; height:14px; background:#e3e6f5; border-radius:8px; overflow:hidden; border:3px solid #15102b; }
  .mx-ring i { display:block; height:100%; background:linear-gradient(#ff6b6b,#ff3d4d); }
  `;
  document.head.appendChild(css);
  const hud = document.createElement('div'); hud.id = 'mxHud'; hud.style.display = 'none'; document.body.appendChild(hud);
  hud.innerHTML = `<div class="mx-top" id="mxTop"></div><div class="mx-left" id="mxLeft"></div><div class="mx-info" id="mxInfo"></div>`;
  const dmg = document.createElement('div'); dmg.id = 'mxDmg'; document.body.appendChild(dmg);
  const stolenEl = document.createElement('div'); stolenEl.id = 'mxStolen'; document.body.appendChild(stolenEl);
  const dxBtn = document.createElement('button'); dxBtn.id = 'mxDx'; dxBtn.textContent = '2x XP'; document.body.appendChild(dxBtn);
  let modalOpen = null;
  function modal(id, title, color, bodyHtml, foot = '') {
    let m = $(id); if (!m) { m = document.createElement('div'); m.className = 'modal'; m.id = id; document.body.appendChild(m); }
    m.innerHTML = `<div class="panel" style="width:min(640px,94vw)"><div class="ph o" style="background:${color}">${title}<button class="x" data-mxclose>✕</button></div><div class="pb" style="max-height:62vh">${bodyHtml}</div>${foot ? `<div class="pf">${foot}</div>` : ''}</div>`;
    document.querySelectorAll('.modal').forEach((x) => x.classList.remove('show')); m.classList.add('show'); modalOpen = id;
    m.querySelectorAll('[data-mxclose]').forEach((b) => (b.onclick = () => closeM(id)));
    sfx.click && sfx.click(); return m;
  }
  function closeM(id) { const m = $(id); if (m) m.classList.remove('show'); if (modalOpen === id) modalOpen = null; }
  const isOpen = (id) => $(id) && $(id).classList.contains('show');
  function leftButtons(list) { $('mxLeft').innerHTML = list.map((b, i) => `<div class="mx-btn" data-i="${i}" style="background:${b.c}"><span>${b.e}</span>${b.n}</div>`).join(''); $('mxLeft').querySelectorAll('.mx-btn').forEach((el) => (el.onclick = () => list[+el.dataset.i].fn())); }
  function flashDamage() { dmg.style.transition = 'none'; dmg.style.opacity = '1'; requestAnimationFrame(() => { dmg.style.transition = 'opacity .8s'; dmg.style.opacity = '0'; }); vib && vib(120); }

  // ---------------------------------------------------------------- shared 3D fx
  const auraGeo = new THREE.SphereGeometry(1, 20, 14);
  const glows = [];
  function levelUpGlow(target, color = '#7de3ff') { const m = new THREE.Mesh(auraGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })); scene.add(m); const ring = new THREE.Mesh(new THREE.RingGeometry(1.4, 2, 32), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false })); ring.rotation.x = -Math.PI / 2; scene.add(ring); glows.push({ m, ring, target, t: 0 }); }
  function tickGlows(dt) { for (let i = glows.length - 1; i >= 0; i--) { const g = glows[i]; g.t += dt; const p = g.target.pos || g.target; const y = (g.target.y || 0); const k = g.t / 1.2; g.m.position.set(p.x, y + 2.6, p.z); g.m.scale.setScalar(2.5 + k * 2); g.m.material.opacity = k < 0.2 ? k / 0.2 * 0.55 : Math.max(0, 0.55 * (1 - (k - 0.2) / 0.8)); g.ring.position.set(p.x, y + 0.1 + k * 4, p.z); g.ring.scale.setScalar(1 + k * 2.4); g.ring.material.opacity = Math.max(0, 0.9 * (1 - k)); if (k >= 1) { scene.remove(g.m, g.ring); glows.splice(i, 1); } } }
  // flying reward sprite (TowerEggHatchFx / JumpXpPopup absorb)
  const flyers = [];
  function rewardFly(from, lines, onArrive) { const l = makeLabel(420, 130); l.userData.set(lines); l.position.copy(from); l.scale.set(5, 1.55, 1); scene.add(l); flyers.push({ l, from: from.clone(), t: 0, onArrive }); }
  function tickFlyers(dt) { for (let i = flyers.length - 1; i >= 0; i--) { const f = flyers[i]; f.t += dt; const pop = Math.min(1, f.t / 0.25); if (f.t < 1.1) { f.l.position.set(f.from.x, f.from.y + f.t * 2.2, f.from.z); f.l.scale.set(5 * pop * (1 + Math.sin(f.t * 12) * 0.04), 1.55 * pop, 1); } else { const k = Math.min(1, (f.t - 1.1) / 0.55); const tgt = V3(player.pos.x, (player.y || 0) + 3, player.pos.z); const st = V3(f.from.x, f.from.y + 2.4, f.from.z); f.l.position.lerpVectors(st, tgt, k); f.l.position.y += Math.sin(k * Math.PI) * 3; f.l.scale.set(5 * (1 - k * 0.8), 1.55 * (1 - k * 0.8), 1); if (k >= 1) { scene.remove(f.l); flyers.splice(i, 1); if (f.onArrive) f.onArrive(); } } } }
  // guide line (JumpRoute / tutorial line)
  const lineGeo = new THREE.BufferGeometry().setFromPoints([V3(0, 0, 0), V3(0, 0, 1)]);
  const guide = new THREE.Line(lineGeo, new THREE.LineDashedMaterial({ color: '#ffe14d', dashSize: 1.2, gapSize: 0.8, depthTest: false, transparent: true })); guide.renderOrder = 5; guide.visible = false; scene.add(guide);
  const guideArrow = new THREE.Mesh(new THREE.ConeGeometry(0.8, 1.8, 4), new THREE.MeshBasicMaterial({ color: '#ffe14d', depthTest: false, transparent: true })); guideArrow.renderOrder = 6; guideArrow.visible = false; scene.add(guideArrow);
  function setGuide(to, T) { if (!to) { guide.visible = guideArrow.visible = false; return; } const a = V3(player.pos.x, (player.y || 0) + 1, player.pos.z); const b = V3(to.x, (to.y || 0) + 1, to.z); lineGeo.setFromPoints([a, b]); guide.computeLineDistances(); guide.visible = true; guideArrow.visible = true; guideArrow.position.set(b.x, b.y + 3 + Math.sin(T * 5) * 0.5, b.z); guideArrow.rotation.x = Math.PI; }

  // ================================================================ JUMP
  // Jump_CoilSO: 15 coils (multiplier, cost). Applied as a training-XP multiplier (exact use estimated).
  const COILS = [['파랑', 1.5, 1e3, '#3fb6ff'], ['하늘', 2, 1e4, '#3fe0e0'], ['빨강', 2.5, 1e5, '#ff4d4d'], ['초록', 3, 7.5e5, '#5fff7a'], ['주황', 3.5, 8e6, '#ff9a1f'], ['노랑', 4, 6e7, '#ffd23f'], ['보라', 4.5, 3.5e8, '#b36bff'], ['분홍', 5, 1.5e9, '#ff7ac8'], ['하양', 6, 5e9, '#ffffff'], ['검정', 7, 1.2e10, '#2a2a33'], ['은하', 10, 4e10, '#6a5cff'], ['진홍별', 15, 3.5e11, '#c8102e'], ['무지개', 20, 8e11, '#ff4dff', 1], ['오로라', 25, 1.8e12, '#7dffe0', 1], ['우주', 30, 4e12, '#3f2aa8', 1]].map(([n, mult, cost, tint, grad], k) => ({ id: 'c' + k, n: n + ' 코일', mult, cost, tint, grad: !!grad, bonus: 0, jumps: 0 }));
  const coilDef = () => COILS.find((c) => c.id === S.jump.coil) || null;
  const XPT = [0,2,2,6,8,11,15,20,21,23,28,31,34,38,38,40,44,47,50,54,58,62,67,72,77,82,88,94,101,107,128,137,148,158,168,181,194,208,222,238,254,273,292,312,336,359,385,411,440,472,504,540,578,617,661,705,752,803,857,914,1083,1153,1227,1306,1389,1476,1567,1662,1763,1869,1980,2099,2223,2354,2492,2640,2794,2955,3124,3300,3469,3647,3830,4025,4230,4441,4662,4891,5129,5378,5632,5901,6176,6465,6762,7070,7393,7724,8071,8431,9083,9322,9562,9806,10059,10313,10576,10842,11114,11391,11678,11966,12258,12560,12863,13175,13494,13818,14152,14482,14921,15368,15824,16300,16780,17280,17790,18315,18857,19409,19971,20556,21152,21765,22397,23039,23701,24381,25080,25799,26530,27282,28055,28849,29672,30500,31352,32234,33131,34052,34995,35965,36958,37985,39020,40090,41196,42311,43462,44641,45858,47095,48370,49666,51003,52360,53769,55201,56665,58172,59714,61300,62922,64570,66263,68005,69785,71603,73471,75380,77327,79340,81394,83479,85632,87827,90081,92392,94749,97167,99631,102159,104748,107401,110119,112889,115726,118630,121603,124646,133844,137181,140595,144088,147660,151312,155045,158876,162777,166779,170867,175061,179344,183718,188200,192761,197450,202236,207138,212139,217261,222503,227849,233320,238917,244642,250479,256466,262588,268826,275221,281736,288433,295253,302221,309355,316642,324080,331714,339463,347436,355549,363868,372354,381031,389880,398947,408190,417635,427306,437185,447275,457578,468096,478858,489865,501073,512559,524277,536229,548469,560975,573726,586751,600080,613689,627584,641768,656244,671069,686169,701627,717395,733476,749928,766731,783888,801403,819281,837585,856204,875259,894727,914582,934860,955567,976707,998285,1020339,1042844,1065805,1089229,1113213,1137642,1162581,1188072,1214087,1240634,1267719,1295382]; // JumpConfigSO.levels[].requiredXp
  const xpNeed = (l = S.jump.lvl) => XPT[Math.max(1, Math.min(299, l))];
  // original JumpXpBoost: level 0..3, each activation +1 level and resets end = now+600s; JumpTraining.XpMultiplier = 2^level * (doubleXp ? 2 : 1) * coil.XpMultiplier
  const BOOST_SEC = 600, BOOST_MAX = 3;
  const xpMul = () => Math.pow(2, S.jump.boostUntil > now() ? S.jump.boostLvl : 0) * (coilDef()?.mult || 1);
  // coil meshes on hands & feet (JumpCoilVisual)
  const coilGroup = new THREE.Group(); coilGroup.visible = false;
  const helix = (() => { const pts = []; for (let i = 0; i <= 80; i++) { const a = i / 80 * Math.PI * 2 * 4; pts.push(V3(Math.cos(a) * 0.38, i / 80 * 0.9 - 0.45, Math.sin(a) * 0.38)); } return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 120, 0.08, 6); })();
  const coilMat = new THREE.MeshStandardMaterial({ color: '#5fff7a', emissive: '#5fff7a', emissiveIntensity: 0.4, metalness: 0.5, roughness: 0.3 });
  const coilParts = [[-1, 0.5], [1, 0.5], [-0.42, 0.05], [0.42, 0.05]].map(([sx, hy]) => { const m = new THREE.Mesh(helix, coilMat); m.userData.p = [sx, hy]; coilGroup.add(m); return m; });
  let coilAttached = null;
  function syncCoilVisual(T, training) {
    const c = coilDef(); const show = S.mode === 'jump' && !!c; coilGroup.visible = show; if (!show) return;
    if (coilAttached !== player.av.g) { coilAttached = player.av.g; player.av.g.add(coilGroup); }
    const h = player.av.height || 5.2; coilParts.forEach((m) => { const [sx, hy] = m.userData.p; m.position.set(sx * h * (hy > 0.3 ? 0.27 : 0.11), h * hy, 0); m.scale.setScalar(h / 5.2 * (hy > 0.3 ? 0.9 : 1.1)); });
    const col = c.grad ? new THREE.Color().setHSL((T * 0.3) % 1, 1, 0.6) : new THREE.Color(c.tint); coilMat.color.copy(col); if (coilMat.emissive) coilMat.emissive.copy(col);
    coilMat.emissiveIntensity = training ? 0.6 + Math.abs(Math.sin(T * 8)) * 1.6 : 0.4; // training pulse
  }
  // coil shop zone pad
  const SHOP_POS = X.jStages.fieldZ ? V3(X.J.x + 39.06 * X.jStages.JK, 0, X.jStages.fieldZ(24.22)) : V3(X.J.x + 18, 0, -46); // orig JumpCoil/ShopZone (-39.06, 24.22), mirrored, base-field z
  { const pad = new THREE.Mesh(new THREE.CylinderGeometry(3, 3, 0.3, 28), new THREE.MeshLambertMaterial({ color: '#3fb6ff' })); pad.position.copy(SHOP_POS).setY(0.15); world.add(pad); const s = new THREE.Mesh(helix, new THREE.MeshStandardMaterial({ color: '#ffd23f', emissive: '#ff9a1f', emissiveIntensity: 0.6 })); s.scale.setScalar(2.2); s.position.copy(SHOP_POS).setY(2.2); world.add(s); X.coilSign = s; X.labelAt([{ t: '스프링 코일 상점', s: 40, c: '#ffe14d' }, { t: '훈련 XP UP', s: 30 }], SHOP_POS.x, 5.6, SHOP_POS.z, 6.5, 1.9); }
  let inShop = false;
  function coilPopup() {
    const rows = COILS.map((c) => { const own = S.jump.coils.includes(c.id), eq = S.jump.coil === c.id; return `<div class="row"><div class="ic" style="background:${c.tint}">🌀</div><div class="gr"><div class="nm">${c.n}</div><div class="ds">훈련 XP x${c.mult}</div></div>${eq ? '<button class="b gy" disabled>장착중</button>' : own ? `<button class="b bl" data-eq="${c.id}">장착</button>` : `<button class="b" data-buy="${c.id}">$${fmt(c.cost)}</button>`}</div>`; }).join('');
    const m = modal('mxCoil', '<span class="em">🌀</span>스프링 코일', 'linear-gradient(#3fb6ff,#2a6bdc)', rows);
    m.querySelectorAll('[data-buy]').forEach((b) => (b.onclick = () => { const c = COILS.find((x) => x.id === b.dataset.buy); if (S.money < c.cost) { sfx.no(); return toast('돈이 부족해요', '#ff6b6b'); } S.money -= c.cost; S.jump.coils.push(c.id); S.jump.coil = c.id; sfx.buy(); toast(`${c.n} 장착!`, c.tint); levelUpGlow(player, c.tint); coilPopup(); }));
    m.querySelectorAll('[data-eq]').forEach((b) => (b.onclick = () => { S.jump.coil = b.dataset.eq; sfx.click && sfx.click(); coilPopup(); }));
  }
  function gainXp(g, pos) {
    S.jump.xp += g; if (pos) xpPopup(g, pos);
    let ups = 0; while (S.jump.lvl < 300 && S.jump.xp >= xpNeed()) { S.jump.xp -= xpNeed(); S.jump.lvl++; ups++; }
    if (ups) { toast(`점프 레벨 ${S.jump.lvl}! (점프력 ${X.jumpStat().toFixed(1)})`, '#7dff7d'); levelUpGlow(player, '#7de3ff'); sfx.levelup ? sfx.levelup() : sfx.hatch(); xpPunch = 1; if (S.jump.tut === 3) S.jump.tut = 4; }
  }
  const jumpPower = () => X.jumpH(); // height used for jump velocity
  const jumpCount = () => X.jumpCount();
  // XP popups fanning out and absorbing into the player (JumpXpPopup)
  const xps = [];
  function xpPopup(g, pos) { if (xps.length > 14) return; const l = makeLabel(260, 90); l.userData.set([{ t: '+' + fmt(g) + ' XP', s: 46, c: xpMul() > 1 ? '#ff9af0' : '#7de3ff' }]); const a = (Math.random() - 0.5) * 2.2; l.position.copy(pos); l.scale.set(2.8, 1, 1); scene.add(l); xps.push({ l, o: pos.clone(), a, t: 0 }); }
  function tickXps(dt) { for (let i = xps.length - 1; i >= 0; i--) { const x = xps[i]; x.t += dt; if (x.t < 0.6) { const k = x.t / 0.6; x.l.position.set(x.o.x + Math.sin(x.a) * k * 2, x.o.y + k * 1.8, x.o.z + Math.cos(x.a) * k * 0.6); } else { const k = Math.min(1, (x.t - 0.6) / 0.35); x.l.position.lerp(V3(player.pos.x, (player.y || 0) + 2, player.pos.z), k); x.l.scale.set(2.8 * (1 - k), 1 - k, 1); if (k >= 1) { scene.remove(x.l); xps.splice(i, 1); } } } }
  // double-xp floating button (JumpDoubleXpButton)
  let dxT = 25, dxShown = 0;
  dxBtn.onclick = () => { S.jump.boostLvl = Math.min(BOOST_MAX, (S.jump.boostUntil > now() ? S.jump.boostLvl : 0) + 1); S.jump.boostUntil = now() + BOOST_SEC * 1000; dxBtn.style.display = 'none'; dxShown = 0; sfx.buy(); toast(`XP x${Math.pow(2, S.jump.boostLvl)} 부스트! (${BOOST_SEC / 60}분)`, '#ff9af0'); };
  function packPopup() {
    // orig JumpPack.MissingXpToNextStage (PickPack sizes the offer with it): XP from the current level/xp up to LevelForJumpPower(smallest recommendedJumpPower min/max above the current jump power)
    const stg = (() => { const jp = X.jumpStat(); let t = Infinity; X.jStages.forEach((s) => s.rec.forEach((v) => { if (jp < v) t = Math.min(t, v); })); if (t === Infinity) return null; let L = 1; while (L < 300 && X.jStages.jpow[L] < t) L++; let x = -S.jump.xp; for (let l = S.jump.lvl; l < L; l++) x += xpNeed(l); return { L, t, x: Math.max(0, x) }; })();
    const need = stg && stg.x > 0 ? stg.x : xpNeed() - S.jump.xp, cost = Math.ceil(need * 30 * S.jump.lvl), freeIn = Math.max(0, 10 * 60e3 - (now() - S.jump.freeXpAt)), freeAmt = Math.max(1, Math.ceil([0, 1, 2].reduce((a, k) => a + (S.jump.lvl + k < 300 ? xpNeed(S.jump.lvl + k) : 0), 0) - S.jump.xp)) /* original JumpPack.FreeXp: XP to gain jumpPackFreeLevels(3) levels */;
    const body = `<div class="row"><div class="ic">🎁</div><div class="gr"><div class="nm">무료 XP 팩</div><div class="ds">+${fmt(freeAmt)} XP · 10분마다</div></div>${freeIn > 0 ? `<button class="b gy" disabled>${Math.ceil(freeIn / 60000)}분</button>` : '<button class="b" id="mxFree">받기</button>'}</div>
      <div class="row"><div class="ic">⚡</div><div class="gr"><div class="nm">${stg && stg.x > 0 ? '다음 단계 XP 팩' : '다음 레벨 XP 팩'}</div><div class="ds">${stg && stg.x > 0 ? `점프력 ${stg.t}까지 · Lv.${S.jump.lvl} → Lv.${stg.L}` : `Lv.${S.jump.lvl} → Lv.${S.jump.lvl + 1}`} (+${fmt(need)} XP)</div></div><button class="b or" id="mxNext">$${fmt(cost)}</button></div>
      <div class="row"><div class="ic">✨</div><div class="gr"><div class="nm">XP 부스트</div><div class="ds">화면에 나타나는 2x 버튼을 눌러 최대 x${Math.pow(2, BOOST_MAX)}까지 쌓을 수 있어요</div></div></div>`;
    const m = modal('mxPack', '<span class="em">⚡</span>XP 팩', 'linear-gradient(#ffd23f,#ff9a1f)', body);
    const f = m.querySelector('#mxFree'); if (f) f.onclick = () => { S.jump.freeXpAt = now(); gainXp(freeAmt); sfx.buy(); packPopup(); };
    m.querySelector('#mxNext').onclick = () => { if (S.money < cost) { sfx.no(); return toast('돈이 부족해요', '#ff6b6b'); } S.money -= cost; gainXp(need); sfx.buy(); packPopup(); };
  }
  function jumpIndexPopup() {
    let h = ''; X.jStages.forEach((st) => { const q = ZONES[st.i]; h += `<div class="nm" style="margin:6px 0 4px">${st.name} 단계 · 추천 점프력 ${st.rec[0]}~${st.rec[1]} (Lv.${st.need})</div><div class="mx-grid">` + q.pets.map((n, r) => { const own = S.index[st.i + '-' + r]; return `<div class="mx-card ${own ? '' : 'lock'}"><div class="sw" style="background:${RARITY[r].c}">${own ? '🐾' : '?'}</div>${own ? n : '???'}<div style="color:${RARITY[r].c};text-shadow:0 1px 0 #555">${RARITY[r].n}</div></div>`; }).join('') + '</div>'; });
    modal('mxJIdx', '<span class="em">📒</span>점프 펫 도감', 'linear-gradient(#35c46a,#1f9a4f)', h);
  }
  // jump bots (JumpBotBrain / JumpBotTier)
  // orig JumpBotBrain on top of BotBrain's state machine: 0 decide, 1 idle, 2 wander, 3 train, 4 goSteal, 5 grab, 6 escape to own cage with the stolen egg. Tick is skipped while routing.
  const JS = X.jStages, JR = JS.route, JKB = JS.JK, JB_SP = 15 * JKB; // JumpModeManager.BotMoveSpeed = JumpConfigSO.moveSpeed 15 (our units)
  const jPowAt = (l) => JS.jpow[Math.max(1, Math.min(300, l))];
  const jLevelOf = (z) => { for (let i = JR.length - 1; i > 0; i--) if (z >= JR[i].front) return i; return 0; }; // JumpRoute.LevelOf
  const jReach = (jp) => { for (let i = 0; i + 1 < JR.length; i++) if (JR[i + 1].req > jp) return i; return JR.length - 1; }; // JumpRoute.HighestReachable
  const jLinkLow = (x, i) => V3(x, JR[i - 1].top, JR[i].front - JS.edge), jLinkHigh = (x, i) => V3(x, JR[i].top, JR[i].front + JS.edge); // JumpRoute.LinkLow/LinkHigh (takeoff / landing beside stage i's front)
  function jRollStartLevel() { // JumpBotBrain.RollStartLevel: RollBotTier (Weak .45 zones 1-2 / Normal .35 3-5 / Vip .2 6-9), random zone, random power in its recommendedJumpPower, first level reaching it
    const r = Math.random(), t = r < 0.45 ? [1, 2] : r < 0.8 ? [3, 5] : [6, 9]; const zn = t[0] + Math.floor(Math.random() * (t[1] - t[0] + 1)); const zi = zn < 1 ? 0 : Math.min(zn, JS.length) - 1;
    const rec = JS[zi].rec, jp = rec[0] + Math.random() * (rec[1] - rec[0]); for (let l = 1; l <= 300; l++) if (jPowAt(l) >= jp) return l; return 300;
  }
  const jBots = ['jumpy_kim', 'bunnyhop', 'skyking'].map((name, i) => { const cg = JS.cages[i % JS.cages.length]; const av = makeAvatar({ model: ['k', 'e', 'l'][i], shirt: '#fff', pants: '#333', hair: '#222' }); scene.add(av.g); const tag = makeLabel(300, 110); tag.position.y = (av.height || 5.2) + 1.4; tag.scale.set(3.4, 1.25, 1); av.g.add(tag); av.g.visible = false;
    const b = { name, av, tag, cage: cg, home: cg.home, pos: cg.home.clone(), y: 0, vy: 0, kb: V3(0, 0, 0), stun: 0, state: 0, t: 0.5 + Math.random(), lvl: jRollStartLevel(), xp: 0, trainT: 0, anim: 0, yaw: Math.PI, carry: null, egg: null, target: null, dest: null, stop: 0.1, route: [], ri: 0, routing: false, jump: null, working: false, vip: null, retarget: 0 }; av.g.position.copy(b.pos); return b; });
  JS.bots = jBots; // guardians target bots too (JumpMonster.FindTarget scans every StealVictim)
  const jCancelRoute = (b) => { b.routing = false; b.route = []; }; // JumpBotBrain.CancelRoute
  function jStartLeg(b) { // JumpBotBrain.StartLeg: walk to the next leg's takeoff (up: LinkLow, down: LinkHigh), after the last leg to the real destination
    if (b.ri < b.route.length) { const leg = b.route[b.ri]; b.dest = leg < 1 ? jLinkHigh(b.lane, -leg) : jLinkLow(b.lane, leg); b.stop = 0.1; return true; }
    b.routing = false; b.dest = b.rdest.clone(); b.stop = Math.max(0.1, b.rstop); return true;
  }
  function jMoveToward(b, dest, stop = 0.1) { // JumpBotBrain.MoveToward
    const cur = jLevelOf(b.pos.z), tgt = jLevelOf(dest.z);
    if (b.routing && tgt === b.rtl) { b.rdest = dest.clone(); b.rstop = stop; return true; }
    if (cur !== tgt) {
      if (cur < tgt) { if (b.carry) return false; if (jReach(jPowAt(b.lvl)) < tgt) return false; b.route = []; for (let i = cur + 1; i <= tgt; i++) b.route.push(i); } // a stolen egg is never carried upward
      else { b.route = []; for (let i = cur; i > tgt; i--) b.route.push(-i); }
      b.rdest = dest.clone(); b.rstop = stop; b.ri = 0; b.rtl = tgt; b.lane = JS.lane[0] + Math.random() * (JS.lane[1] - JS.lane[0]); b.routing = true; b.t += b.route.length * 8; // StateTimer += legs x 8s
      return jStartLeg(b);
    }
    jCancelRoute(b); b.dest = dest.clone(); b.stop = Math.max(0.1, stop); return true;
  }
  function jTickRoute(b) { // JumpBotBrain.TickRoute + Jump: within LinkArriveRange 2.5 of the takeoff, DOJump to the landing (height max(0,dy)+3, duration botJumpDuration 0.6 + |dy|/120)
    if (!b.routing || b.jump) return; if (b.stun > 0) return jCancelRoute(b);
    const leg = b.route[b.ri], tk = leg < 1 ? jLinkHigh(b.lane, -leg) : jLinkLow(b.lane, leg); if (d2(b.pos, tk) > 2.5 * JKB && b.dest) return;
    const land = leg < 1 ? jLinkLow(b.lane, -leg) : jLinkHigh(b.lane, leg), dy = land.y - b.y; b.dest = null; b.yaw = Math.atan2(land.x - b.pos.x, land.z - b.pos.z);
    b.jump = { from: V3(b.pos.x, b.y, b.pos.z), to: land, t: 0, dur: 0.6 + Math.abs(dy / JKB) / 120, h: Math.max(0, dy) + 3 * JKB };
  }
  function jLand(b) { const j = b.jump; b.jump = null; b.pos.set(j.to.x, 0, j.to.z); b.y = j.to.y; b.vy = 0; if (b.routing) { b.ri++; jStartLeg(b); } } // JumpBotBrain.Land
  const jClaimed = (e, b) => jBots.some((o) => o !== b && o.target === e);
  function jPickTargetEgg(b) { // JumpBotBrain.PickTargetEgg: unclaimed nest eggs on the highest reachable stage that has any, random among them
    const maxL = jReach(jPowAt(b.lvl)); let best = -1; const ok = X.jEggs.filter((e) => !jClaimed(e, b)); ok.forEach((e) => { const l = jLevelOf(e.nest.pos.z); if (l <= maxL && l > best) best = l; });
    if (best < 0) return null; const c = ok.filter((e) => jLevelOf(e.nest.pos.z) === best); return c[Math.floor(Math.random() * c.length)];
  }
  function jRetarget(b) { const e = jPickTargetEgg(b); b.target = e; if (!e) return false; if (jMoveToward(b, e.nest.pos, 1)) return true; b.target = null; return false; } // BotBrain.RetargetEgg
  function jPickTrain(b) { // JumpBotBrain.PickTrainTreadmill: botVipBarbellChance 0.4 -> random free VIP barbell (no occupant, not the player's), else own cage barbell
    if (b.vip) { b.vip.occ = null; b.vip = null; }
    if (Math.random() < 0.4) { const free = X.BARBELLS.filter((v) => v.vip && !v.occ && !(d2(player.pos, v.pos) < 2.8 && player.y < 0.5)); if (free.length) { const v = free[Math.floor(Math.random() * free.length)]; v.occ = b; b.vip = v; return v.pos; } }
    return b.cage.tm;
  }
  function jEnter(b, s) { // JumpBotBrain.Enter / ExitState + BotBrain.Enter
    jCancelRoute(b); if (b.state === 3) { b.working = false; if (b.vip) { b.vip.occ = null; b.vip = null; } }
    b.state = s; b.dest = null;
    if (s === 0) b.t = 0.5 + Math.random(); // BotConfigSO.reactionDelay 0.5~1.5
    else if (s === 1) b.t = 1 + Math.random() * 2;
    else if (s === 2) { b.t = 20; jMoveToward(b, V3(b.home.x + (Math.random() * 2 - 1) * 4, 0, b.home.z + (Math.random() * 2 - 1) * 3)); } // PickWanderPoint: random point inside own cage bounds
    else if (s === 3) { b.t = 20; b.trainPos = jPickTrain(b); if (!jMoveToward(b, b.trainPos)) b.t = 0; } // TrainWalkTimeout 20
    else if (s === 4) { b.t = 60; b.retarget = 0; if (!jRetarget(b)) b.t = 0; } // GoStealTimeout 60
    else if (s === 5) b.t = 0.6 + Math.random() * 0.6; // grabDuration
    else if (s === 6) { b.t = 90; jMoveToward(b, V3(b.home.x + (Math.random() * 2 - 1) * 3, 0, b.home.z + (Math.random() * 2 - 1) * 2)); } // EscapeTimeout 90 -> random point in own cage
  }
  const jDecide = () => { const r = Math.random() * 100; return r < 45 ? 4 : r < 80 ? 3 : r < 90 ? 2 : 1; }; // JumpBotBrain.DecideNext: botActionWeights steal 45 / train 35 / wander 10 / idle 10
  function jTick(b) { // BotBrain.Tick (JumpBotBrain.Tick returns while routing)
    if (b.routing) return; const s = b.state;
    if (s === 0) { if (b.carry) return jEnter(b, 6); if (b.t <= 0) jEnter(b, jDecide()); }
    else if (s === 1) { if (b.t <= 0) jEnter(b, 0); }
    else if (s === 2) { if (!b.dest || b.t <= 0) jEnter(b, 0); }
    else if (s === 3) {
      if (!b.working) { const d = d2(b.pos, b.trainPos); if (d <= 6 * JKB && (d <= 1.5 * JKB || !b.dest)) { b.working = true; b.dest = null; b.pos.set(b.trainPos.x, 0, b.trainPos.z); b.t = 7 + Math.random() * 8; return; } if (b.t > 0 && b.dest) return; jEnter(b, 0); } // profile.trainDuration 7~15
      else if (b.t <= 0) jEnter(b, 0);
    } else if (s === 4) {
      const e = b.target; if (b.t <= 0) { b.target = null; return jEnter(b, 0); }
      if (e && X.jEggs.includes(e)) { if (d2(b.pos, e.nest.pos) <= 3 * JKB) return jEnter(b, 5); if (b.dest) return; if (jMoveToward(b, e.nest.pos, 1)) return; b.target = null; return jEnter(b, 0); }
      b.target = null; if (b.retarget++ < 2 && jRetarget(b)) return; jEnter(b, 0); // MaxRetarget 2
    } else if (s === 5) {
      if (b.t > 0) return; const e = b.target; b.target = null;
      if (e && X.jEggs.includes(e) && d2(b.pos, e.nest.pos) <= 4 * JKB) { X.jEggs.splice(X.jEggs.indexOf(e), 1); e.nest.egg = null; e.nest.respawn = 15; b.egg = e; b.carry = e.mesh; return jEnter(b, 6); } // TryPickUpEgg within 4
      jEnter(b, 0);
    } else if (s === 6) {
      if (!b.carry) return jEnter(b, 0);
      if (d2(b.pos, b.home) < 5 && b.y < 1) { scene.remove(b.carry); b.carry = null; b.egg = null; burst(b.home.clone().setY(1), '#ffe14d', 8, 4); return jEnter(b, 0); } // inside own cage the egg becomes owned and is placed (state 7 BotPlaceEgg)
      if (b.t <= 0) return jEnter(b, 0); if (!b.dest) jMoveToward(b, V3(b.home.x, 0, b.home.z));
    }
  }
  JS.hitBot = (b, dx, dz) => { // knocked by a guardian (KnockBack toward its cage): the stolen egg drops (nest respawns), route cancelled, ragdoll, then rethink
    if (b.carry) { scene.remove(b.carry); if (b.egg) b.egg.nest.respawn = 2; b.carry = null; b.egg = null; }
    jCancelRoute(b); b.jump = null; b.dest = null; b.working = false; if (b.vip) { b.vip.occ = null; b.vip = null; } b.kb.set(dx * 25, 0, dz * 25); b.vy = Math.sqrt(2 * 42 * 4); b.y += 0.01; b.stun = 1.2; b.state = 0; b.t = 1.2;
  };
  function jBotTick(b, dt, T) {
    b.t -= dt; if (b.stun > 0) b.stun -= dt; else jTick(b); jTickRoute(b);
    // JumpBotBrain.TickTrainingXp: while working out, +GetBarbell(TreadmillLevel).xpPerInterval every intervalSeconds (1), even on a VIP barbell; levels up through XpToNext
    if (b.working) { b.trainT += dt; while (b.trainT >= 1) { b.trainT -= 1; b.xp += b.cage.xp; while (b.lvl < 300 && b.xp >= xpNeed(b.lvl)) { b.xp -= xpNeed(b.lvl); b.lvl++; } } } else b.trainT = 0;
    let mv = 0;
    if (b.jump) { const j = b.jump; j.t += dt; const k = Math.min(1, j.t / j.dur); b.pos.set(j.from.x + (j.to.x - j.from.x) * k, 0, j.from.z + (j.to.z - j.from.z) * k); b.y = j.from.y + (j.to.y - j.from.y) * k + j.h * 4 * k * (1 - k); if (k >= 1) jLand(b); }
    else {
      if (b.kb.lengthSq() > 0.01) { b.pos.x = clamp(b.pos.x + b.kb.x * dt, X.J.x - X.J.w / 2 + 1, X.J.x + X.J.w / 2 - 1); b.pos.z = clamp(b.pos.z + b.kb.z * dt, X.J.z - X.J.d / 2 + 1, X.J.z + X.J.d / 2 - 1); b.kb.multiplyScalar(Math.max(0, 1 - dt * 4)); }
      else if (b.dest && !b.working && b.stun <= 0) { const dx = b.dest.x - b.pos.x, dz = b.dest.z - b.pos.z, d = Math.hypot(dx, dz); if (d <= b.stop) b.dest = null; else { const s = Math.min(d, JB_SP * dt); b.pos.x += (dx / d) * s; b.pos.z += (dz / d) * s; b.yaw = Math.atan2(dx, dz); mv = 1; } }
      const gt = JR[jLevelOf(b.pos.z)].top; if (b.vy !== 0 || b.y > gt + 0.01) { b.vy -= 42 * dt; b.y += b.vy * dt; if (b.y <= gt) { b.y = gt; b.vy = 0; } } else b.y = gt;
    }
    if (b.tl !== b.lvl) { b.tl = b.lvl; b.tag.userData.set([{ t: b.name, s: 34 }, { t: 'Lv.' + b.lvl, s: 28, c: '#7dd3ff' }]); }
    b.anim += dt * 12; b.av.g.position.set(b.pos.x, b.y, b.pos.z); b.av.g.rotation.y = b.yaw; animateAvatar(b.av, b.anim, mv, !!b.carry, !b.jump && b.vy === 0, 0);
    if (b.working && b.av.armL) { const k = Math.sin(T * 6); b.av.armL.rotation.x = b.av.armR.rotation.x = Math.PI + k * 0.3; } // JumpLift
    b.cage.bar.position.y = b.working && !b.vip ? 2.6 + Math.sin(T * 6) * 0.9 : 0.8;
    if (b.carry) b.carry.position.set(b.pos.x, b.y + 3.1, b.pos.z);
  }
  // guardian outline (JumpMonsterOutline)
  X.jStages.forEach((st) => { const r = new THREE.Mesh(new THREE.RingGeometry(3.4, 4.2, 36), new THREE.MeshBasicMaterial({ color: '#ff3d4d', transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false })); r.rotation.x = -Math.PI / 2; r.visible = false; scene.add(r); st.outline = r; });
  const JTUT = ['알을 훔치세요 (아무 단계나)', '알을 들고 노란 기지로 가세요', '알이 케이지로 갔어요! 바벨로 가세요', '바벨 위에서 훈련해 점프 레벨을 올리세요', '훈련 끝! 바벨에서 나오세요', '더 높은 단계의 알을 훔치세요', '높은 단계 알을 기지로 가져가세요'];

  // ================================================================ TOWER
  const PARTS = {
    hat: [{ id: 'h1', n: '빨간 비니', c: '#ff4d6d', cost: 3000 }, { id: 'h2', n: '왕관', c: '#ffd23f', cost: 80000 }, { id: 'h3', n: '별빛 헤일로', c: '#bfefff', cost: 1.5e6 }],
    back: [{ id: 'k1', n: '종이 날개', c: '#ffffff', cost: 5000 }, { id: 'k2', n: '로켓 배낭', c: '#9aa3b5', cost: 120000 }, { id: 'k3', n: '불꽃 날개', c: '#ff7a1f', cost: 2e6 }],
    hand: [{ id: 'd1', n: '막대 사탕', c: '#ff9af0', cost: 2000 }, { id: 'd2', n: '번개 지팡이', c: '#7de3ff', cost: 60000 }, { id: 'd3', n: '황금 망치', c: '#ffd23f', cost: 1e6 }],
  };
  const SUBTAB = { hat: '모자', back: '등', hand: '손' };
  const allParts = Object.entries(PARTS).flatMap(([slot, l]) => l.map((p) => ({ ...p, slot })));
  const partGroup = new THREE.Group(); let partKey = '', partAttached = null;
  function buildPart(p) {
    const g = new THREE.Group(); const m = (c, e = 0) => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: e, roughness: 0.6 });
    const bx = (w, h, d, c, x, y, z, e) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m(c, e)); o.position.set(x, y, z); g.add(o); return o; };
    if (p.id === 'h1') { bx(1.5, 0.6, 1.5, p.c, 0, 0, 0); bx(0.4, 0.4, 0.4, '#fff', 0, 0.5, 0); }
    if (p.id === 'h2') { bx(1.5, 0.4, 1.5, p.c, 0, 0, 0, 0.3); for (const [x, z] of [[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6], [0.6, 0.6]]) bx(0.3, 0.6, 0.3, p.c, x, 0.4, z, 0.3); }
    if (p.id === 'h3') { const t = new THREE.Mesh(new THREE.TorusGeometry(0.8, 0.12, 8, 24), m(p.c, 1.2)); t.rotation.x = Math.PI / 2; t.position.y = 0.6; g.add(t); }
    if (p.id === 'k1' || p.id === 'k3') for (const s of [-1, 1]) { const w = bx(1.8, 1.2, 0.15, p.c, s * 1.1, 0.2, 0, p.id === 'k3' ? 0.8 : 0); w.rotation.z = s * 0.4; }
    if (p.id === 'k2') { bx(1.2, 1.4, 0.7, p.c, 0, 0, 0); for (const s of [-1, 1]) bx(0.4, 0.5, 0.4, '#ff7a1f', s * 0.35, -0.9, 0, 1); }
    if (p.id === 'd1') { bx(0.15, 1.4, 0.15, '#fff', 0, 0, 0); const c = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.15, 16), m(p.c, 0.2)); c.rotation.x = Math.PI / 2; c.position.y = 0.9; g.add(c); }
    if (p.id === 'd2') { bx(0.2, 1.8, 0.2, '#6a4a2a', 0, 0, 0); bx(0.45, 0.45, 0.45, p.c, 0, 1, 0, 1.2); }
    if (p.id === 'd3') { bx(0.2, 1.6, 0.2, '#6a4a2a', 0, 0, 0); bx(1, 0.6, 0.6, p.c, 0, 0.9, 0, 0.4); }
    g.userData.slot = p.slot; return g;
  }
  function syncParts() {
    const key = S.mode === 'tower' ? JSON.stringify(S.tw.wear) : ''; if (partAttached !== player.av.g) { partAttached = player.av.g; player.av.g.add(partGroup); partKey = '-'; }
    if (key === partKey) return; partKey = key; partGroup.clear(); if (!key) return;
    const h = player.av.height || 5.2;
    for (const [slot, id] of Object.entries(S.tw.wear)) { const p = allParts.find((x) => x.id === id); if (!p) continue; const g = buildPart(p); const k = h / 5.2; g.scale.setScalar(k); if (slot === 'hat') g.position.set(0, h + 0.15 * k, 0); if (slot === 'back') g.position.set(0, h * 0.62, -0.75 * k); if (slot === 'hand') g.position.set(h * 0.3, h * 0.42, 0.5 * k); partGroup.add(g); }
  }
  let skinTab = 'hat';
  function skinShop() {
    const tabs = Object.keys(PARTS).map((k) => `<button class="b ${k === skinTab ? 'sel bl' : ''}" data-tab="${k}">${SUBTAB[k]}</button>`).join('');
    const cards = PARTS[skinTab].map((p) => { const own = S.tw.parts.includes(p.id), eq = S.tw.wear[skinTab] === p.id; return `<div class="mx-card"><div class="sw" style="background:${p.c}">${{ hat: '🎩', back: '🪽', hand: '🪄' }[skinTab]}</div>${p.n}<div style="margin-top:6px">${eq ? '<button class="b gy" data-un="' + p.id + '">벗기</button>' : own ? `<button class="b bl" data-eq="${p.id}">착용</button>` : `<button class="b" data-buy="${p.id}">$${fmt(p.cost)}</button>`}</div></div>`; }).join('');
    const m = modal('mxSkin', '<span class="em">👕</span>타워 스킨', 'linear-gradient(#b36bff,#7a3fd6)', `<div class="mx-tabs">${tabs}</div><div class="mx-grid">${cards}</div><div class="ds" style="margin-top:8px;color:#6a6890">상자 보상과 타워 알에서도 파츠를 얻을 수 있어요</div>`);
    m.querySelectorAll('[data-tab]').forEach((b) => (b.onclick = () => { skinTab = b.dataset.tab; skinShop(); }));
    m.querySelectorAll('[data-buy]').forEach((b) => (b.onclick = () => { const p = allParts.find((x) => x.id === b.dataset.buy); if (S.money < p.cost) { sfx.no(); return toast('돈이 부족해요', '#ff6b6b'); } S.money -= p.cost; S.tw.parts.push(p.id); S.tw.wear[p.slot] = p.id; sfx.buy(); skinShop(); }));
    m.querySelectorAll('[data-eq]').forEach((b) => (b.onclick = () => { const p = allParts.find((x) => x.id === b.dataset.eq); S.tw.wear[p.slot] = p.id; skinShop(); }));
    m.querySelectorAll('[data-un]').forEach((b) => (b.onclick = () => { S.tw.wear[skinTab] = null; skinShop(); }));
  }
  // reward box zone (TowerBoxRewardZone / TowerLoot)
  const BOX_POS = X.T.tw ? X.T.tw.box : V3(X.T.x + 22, 0, X.T.z - 38); // live V3: per-map reward zone, updated by towerBuild (modes.js)
  let twVerSeen = -1;
  const boxMesh = new THREE.Group(); { const m1 = new THREE.MeshLambertMaterial({ color: '#b36bff' }), m2 = new THREE.MeshLambertMaterial({ color: '#ffd23f' }); const b1 = new THREE.Mesh(new THREE.BoxGeometry(3, 2, 2.4), m1); b1.position.y = 1; const lid = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.7, 2.6), m1); lid.position.y = 2.3; const s1 = new THREE.Mesh(new THREE.BoxGeometry(0.5, 2.8, 2.7), m2); s1.position.y = 1.35; boxMesh.add(b1, lid, s1); boxMesh.position.copy(BOX_POS); world.add(boxMesh); }
  const boxLabel = X.labelAt([], BOX_POS.x, 5, BOX_POS.z, 5, 1.5);
  let inBox = false, pendingLoot = null;
  function rollLoot() { const r = Math.random(); if (r < 0.25) { const p = allParts.filter((x) => !S.tw.parts.includes(x.id) && x.cost < 2e6)[0]; if (p) return { kind: 'Part', p, txt: `스킨 파츠: ${p.n}`, ic: '👕' }; } if (r < 0.45 && S.tw.spd < 15) return { kind: 'Speed', amt: 1, txt: '', ic: '👟' }; if (r < 0.7 && S.tw.jumpBonus < 15) return { kind: 'JumpPower', amt: 1, ic: '🦘' }; if (r < 0.78 && S.tw.extraJumps < 3) return { kind: 'JumpTimes', amt: 1, ic: '⏫' }; return { kind: 'Item', amt: Math.max(1000, Math.floor(S.money * 0.05)), ic: '💰' }; }
  // ---- original TowerLoot.Roll(egg) (disassembled): candidates = unowned parts (skins) / unowned items / non-maxed stats
  const TWC = { rarityByHeight: [0, 1, 2, 3, 4, 5], skinMinRarity: 3, skinW: 35, itemW: 35, speedPack: [0.5, 0.75, 1, 1.5, 2, 3], jumpPack: [0.5, 0.75, 1, 1.5, 2, 3], jumpTimes: 1, maxSpd: 15, maxJp: 15, maxJt: 3 };
  const TW_ITEMS = [{ id: 'springBlue', n: '파랑 스프링', cost: 0 }, { id: 'slapGold', n: '황금 슬랩', cost: 0, lv: 1 }, { id: 'slapThunder', n: '번개 슬랩', cost: 0, lv: 2 }, { id: 'springRed', n: '빨강 스프링', cost: 5e6 }];
  const itemOwned = (it) => (it.lv ? (S.items.slapLv || 0) >= it.lv : (S.gearOwned || []).includes(it.id));
  const rarityIndex = (r) => { const i = TWC.rarityByHeight.indexOf(r); return i >= 0 ? i : TWC.rarityByHeight.length - 1; };
  const skinT = (r) => { const n = TWC.rarityByHeight.length, st = Math.min(TWC.skinMinRarity, n - 1), span = n - 1 - st; if (span < 1) return 0; return clamp((rarityIndex(r) - st) / span, 0, 1); };
  // orig TowerLoot.PickByPrice<T> (shared generic @0x41d2444): list pre-sorted by price asc (CollectSkins/CollectItems List.Sort by AvatarPartData.price / ItemData.price);
  // k = Math.Round((n-1)*t) [banker's] + Random.Range(-1, 2); k<0 -> 0, k>n-1 -> n-1
  const pickByPrice = (list, t) => { const s = list.slice().sort((a, b) => a.cost - b.cost); const x = Math.fround(Math.fround(s.length - 1) * Math.fround(t)), fl = Math.floor(x); const c = x - fl === 0.5 ? (fl % 2 ? fl + 1 : fl) : Math.round(x); const k = c + (Math.floor(Math.random() * 3) - 1); return s[k < 0 ? 0 : Math.min(k, s.length - 1)]; };
  function towerLoot(r) {
    const skins = allParts.filter((p) => !S.tw.parts.includes(p.id)), items = TW_ITEMS.filter((it) => !itemOwned(it));
    const stats = []; if (S.tw.spd < TWC.maxSpd) stats.push('Speed'); if (S.tw.jumpBonus < TWC.maxJp) stats.push('JumpPower'); if (S.tw.extraJumps < TWC.maxJt) stats.push('JumpTimes');
    const sw = skins.length ? TWC.skinW : 0, iw = items.length ? TWC.itemW : 0, tot = sw + iw;
    if (tot <= 0 && !stats.length) return { kind: 'None' };
    const useSkinItem = rarityIndex(r) >= TWC.skinMinRarity ? tot > 0 : !stats.length;
    if (!useSkinItem) { const k = stats[Math.floor(Math.random() * stats.length)]; return { kind: k, amt: k === 'Speed' ? TWC.speedPack[rarityIndex(r)] : k === 'JumpPower' ? TWC.jumpPack[rarityIndex(r)] : TWC.jumpTimes }; }
    const t = skinT(r); if (tot * Math.random() < sw) return { kind: 'Part', p: pickByPrice(skins, t) };
    return { kind: 'Item', it: pickByPrice(items, t) };
  }
  const lootText = (l) => ({ Part: l.p ? `스킨 파츠: ${l.p.n}` : '', Speed: `타워 속도 +${l.amt}`, JumpPower: `점프력 +${l.amt}`, JumpTimes: '공중 점프 +1', Item: l.it ? `아이템: ${l.it.n}` : `$${fmt(l.amt)}`, None: '보상 없음' }[l.kind]);
  function applyLoot(l) { if (l.kind === 'Part') { S.tw.parts.push(l.p.id); S.tw.wear[l.p.slot] = l.p.id; } if (l.kind === 'Speed') S.tw.spd = Math.min(15, +(S.tw.spd + l.amt).toFixed(2)); if (l.kind === 'JumpPower') S.tw.jumpBonus = Math.min(15, +(S.tw.jumpBonus + l.amt).toFixed(2)); if (l.kind === 'JumpTimes') S.tw.extraJumps++; if (l.kind === 'Item') { if (l.it) { if (l.it.lv) { S.items.slapLv = Math.max(S.items.slapLv || 0, l.it.lv); S.items.glove2 = 1; } else { S.gearOwned = S.gearOwned || []; S.gearOwned.push(l.it.id); if (!S.gear) S.gear = l.it.id; } } else { S.money += l.amt; flyCoins(4); } }
    if (l.kind === 'JumpTimes') S.tw.extraJumps = Math.min(TWC.maxJt, S.tw.extraJumps);  levelUpGlow(player, '#ffd23f'); sfx.hatch(); }
  function boxPopup() {
    const cd = Math.max(0, 3 * 60e3 - (now() - S.tw.boxAt)); if (!pendingLoot) pendingLoot = rollLoot(); const l = pendingLoot;
    const m = modal('mxBox', '<span class="em">🎁</span>보상 상자', 'linear-gradient(#b36bff,#7a3fd6)', `<div style="text-align:center"><div style="font-size:80px">${l.ic}</div><div class="nm" style="font-size:26px">${lootText(l)}</div><div class="ds">${cd > 0 ? `다음 상자까지 ${Math.ceil(cd / 1000)}초` : '3분마다 무료로 열 수 있어요'}</div></div>`, cd > 0 ? '<button class="b gy" disabled style="width:100%">대기 중</button>' : '<button class="b" id="mxBoxGo" style="width:100%">받기</button>');
    const go = m.querySelector('#mxBoxGo'); if (go) go.onclick = () => { S.tw.boxAt = now(); applyLoot(l); toast('상자 보상: ' + lootText(l), '#ffd23f'); pendingLoot = null; closeM('mxBox'); };
  }
  // revive popup (TowerRevivePopup) — free revive instead of an ad
  let peakY = 0, lastSafe = null, revive = null;
  function openRevive(fromY) {
    const carry = player.carry && player.carry.arena ? player.carry : null; revive = { t: 5, carry, safe: lastSafe ? lastSafe.clone() : X.TBASE.clone() }; player.stun = 99; sfx.hit(); flashDamage();
    const m = modal('mxRevive', '<span class="em">💫</span>떨어졌어요!', 'linear-gradient(#ff6b6b,#d61f3a)', `<div style="text-align:center"><div class="ds" style="font-size:18px">${fromY.toFixed(0)}m 높이에서 떨어졌어요${carry ? '. 부활하면 알을 지킬 수 있어요' : ''}</div><div class="mx-count" id="mxRvC">5</div><div class="mx-ring"><i id="mxRvF" style="width:100%"></i></div></div>`, '<button class="b" id="mxRvGo" style="flex:1">무료 부활</button> <button class="b gy" id="mxRvNo" style="flex:1;background:#8b8fa3">괜찮아요</button>');
    m.querySelector('#mxRvGo').onclick = () => resolveRevive(true); m.querySelector('#mxRvNo').onclick = () => resolveRevive(false); m.querySelectorAll('[data-mxclose]').forEach((b) => (b.onclick = () => resolveRevive(false)));
  }
  function resolveRevive(ok) { if (!revive) return; closeM('mxRevive'); player.stun = 0; if (ok) { player.pos.set(revive.safe.x, 0, revive.safe.z); player.y = revive.safe.y + 0.05; player.vy = 0; levelUpGlow(player, '#7dff7d'); toast('부활했어요!', '#7dff7d'); } else { if (player.carry && player.carry.arena) X.dropArenaCarry(); player.pos.set(X.TBASE.x, 0, X.TBASE.z + 4); player.y = 0; } peakY = player.y; revive = null; }
  const TTUT = ['타워를 올라 둥지의 알을 훔치세요', '알을 들고 타워 기지로 내려가세요', '빈 받침대에 알을 놓으세요', '알이 다 익으면 열어서 보상을 받으세요'];

  // ================================================================ PET STEAL
  const PR = ['일반', '고급', '희귀', '에픽', '전설', '신화'];
  const slotOpen = (k) => k < S.pm.unlocked;
  const unlockCost = (k) => Math.floor(500 * Math.pow(6, k - 3));
  // locked-slot visuals for my house (DataSlotPet.isUnlockPet)
  const lockViews = X.MYH.slots.map((s, k) => { const g = new THREE.Group(); const lb = makeLabel(320, 100); lb.scale.set(3.6, 1.1, 1); lb.position.y = 2.6; g.add(lb); const bx = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.25, 3.2), new THREE.MeshLambertMaterial({ color: '#555a6e' })); bx.position.y = 0.15; g.add(bx); g.position.copy(s.pos); world.add(g); return { g, lb }; });
  function refreshLocks() { lockViews.forEach((v, k) => { v.g.visible = !slotOpen(k); if (!slotOpen(k)) v.lb.userData.set([{ t: '🔒 슬롯', s: 30 }, { t: '$' + fmt(unlockCost(k)), s: 34, c: '#7dff7d' }]); }); }
  refreshLocks();
  // collect pads in front of my slots (SlotCollect)
  X.MYH.slots.forEach((s) => { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 0.12, 20), new THREE.MeshLambertMaterial({ color: '#35c46a' })); p.position.set(s.pos.x + X.MYH.side * 2.1, 0.42, s.pos.z); world.add(p); s.collectPos = p.position.clone().setY(0); s.collectPad = p; });
  const sellValue = (p) => Math.floor(X.priceOf(p) * 0.6);
  // lock panel (PanelLockHouse) — no ads: free lock with cooldown
  const LOCK_CD = 120e3; const lockDur = () => 60e3; const LOCK_LONG = 420e3; /* original PanelLockHouse: timeLockHouse 60s (free), timeLockHouseAds 420s (ad -> free here) */
  function lockPanel() {
    const cd = Math.max(0, LOCK_CD - (now() - S.pm.lockAt)); const locked = X.MYH.lockUntil > now();
    modal('mxLock', '<span class="em">🔒</span>집 잠그기', 'linear-gradient(#ff6b6b,#d61f3a)', `<div style="text-align:center"><div style="font-size:72px">${locked ? '🔐' : '🔓'}</div><div class="nm" style="font-size:20px">${locked ? `잠김 · ${Math.ceil((X.MYH.lockUntil - now()) / 1000)}초 남음` : `${lockDur() / 1000}초 동안 아무도 펫을 훔칠 수 없어요`}</div><div class="ds">${cd > 0 ? `다시 잠그려면 ${Math.ceil(cd / 1000)}초` : '2분마다 무료'}</div></div>`, `${cd > 0 || locked ? '<button class="b gy" disabled style="flex:1">대기 중</button>' : '<button class="b" id="mxLk" style="flex:1">60초 잠그기</button><button class="b or" id="mxLk2" style="flex:1">7분 잠그기</button>'} <button class="b gy" style="flex:1;background:#8b8fa3" data-mxclose>괜찮아요</button>`);
    const b2 = $('mxLk2'); if (b2) b2.onclick = () => { S.pm.lockAt = now(); X.MYH.lockUntil = now() + LOCK_LONG; sfx.lock(); toast('집을 7분 동안 잠갔어요!', '#7dff7d'); closeM('mxLock'); };
    const b = $('mxLk'); if (b) b.onclick = () => { S.pm.lockAt = now(); X.MYH.lockUntil = now() + lockDur(); sfx.lock(); toast(`집을 ${lockDur() / 1000}초 동안 잠갔어요!`, '#7dff7d'); closeM('mxLock'); };
  }
  let albumTab = 0;
  function albumPanel() {
    const tabs = PR.map((n, r) => `<button class="b ${r === albumTab ? 'sel' : ''}" style="background:${RARITY[r].c};color:#22204a" data-r="${r}">${n}</button>`).join('');
    const PMP = X.PM_PETS; const cnt = PMP.filter((p) => S.pm.album['k' + p.k]).length;
    const cards = PMP.filter((p) => p.r === albumTab).map((p) => { const own = S.pm.album['k' + p.k]; return `<div class="mx-card ${own ? '' : 'lock'}"><div class="sw" style="background:${own ? RARITY[albumTab].c : '#444'}">${own ? '🐾' : '❔'}</div>${own ? p.n : '???'}<div class="ds">$${fmt(p.inc)}/s</div></div>`; }).join('');
    const m = modal('mxAlbum', `<span class="em">📒</span>펫 앨범 <span style="font-size:18px">${cnt}/${PMP.length}</span>`, 'linear-gradient(#ff9a3d,#ff5a3d)', `<div class="mx-tabs">${tabs}</div><div class="mx-grid">${cards}</div>`);
    m.querySelectorAll('[data-r]').forEach((b) => (b.onclick = () => { albumTab = +b.dataset.r; albumPanel(); }));
  }
  const SHOP = [
    { id: 'luck', n: '행운 클로버', d: '3분 동안 좋은 등급 펫이 더 자주 지나가요', cost: 2000, e: '🍀', timed: true },
    { id: 'lock', n: '튼튼한 자물쇠', d: '집 잠금 시간 45초 → 90초', cost: 8000, e: '🔐' },
    { id: 'glove', n: '권투 장갑', d: '슬랩 범위와 넉백이 커져요', cost: 15000, e: '🥊' },
    { id: 'magnet', n: '동전 자석', d: '집 근처에만 가도 모든 슬롯의 돈을 모아요', cost: 40000, e: '🧲' },
  ];
  function shopPanel() {
    const rows = SHOP.map((it) => { const own = it.timed ? S.pm.luckUntil > now() : S.pm.items[it.id]; return `<div class="row"><div class="ic">${it.e}</div><div class="gr"><div class="nm">${it.n}</div><div class="ds">${it.d}</div></div>${own ? `<button class="b gy" disabled>${it.timed ? Math.ceil((S.pm.luckUntil - now()) / 1000) + 's' : '보유'}</button>` : `<button class="b" data-buy="${it.id}">$${fmt(it.cost)}</button>`}</div>`; }).join('');
    const m = modal('mxPShop', '<span class="em">🛒</span>펫 상점', 'linear-gradient(#ff7ac8,#c63fff)', rows);
    m.querySelectorAll('[data-buy]').forEach((b) => (b.onclick = () => { const it = SHOP.find((x) => x.id === b.dataset.buy); if (S.money < it.cost) { sfx.no(); return toast('돈이 부족해요', '#ff6b6b'); } S.money -= it.cost; if (it.timed) S.pm.luckUntil = now() + 180e3; else S.pm.items[it.id] = 1; sfx.buy(); shopPanel(); }));
  }
  function statsHtml(p) { return `<div style="font-size:20px;color:${RARITY[p.r].c};text-shadow:0 1px 0 #15102b">${fullPetName(p)}</div><div>${RARITY[p.r].n} · +$${fmt(income(p))}/s</div><div style="color:#1f9a4f">가격 $${fmt(X.priceOf(p))}</div>`; }
  let stolenT = 0;
  function onPetStolen(p, thief) { stolenEl.innerHTML = `🚨 ${thief}이(가) 내 펫을 훔쳐가요!<div style="font-size:18px">${fullPetName(p)} · -$${fmt(income(p))}/s · 슬랩(F)으로 막으세요</div>`; stolenEl.classList.add('show'); stolenT = 3.2; sfx.alert(); }
  function onHit(by) { flashDamage(); if (player.carry && player.carry.arena) { X.dropArenaCarry(); toast(by + '에게 맞아서 펫을 떨어뜨렸어요!', '#ff6b6b'); } }
  // ---- original Mode_StealPet bot components, translated from IL2CPP: BotBrain / BotThief / BotCatcher / BotAttacker / BotWander / BotHouseLock
  const PKU = 2.95 / 4.65, U2 = (u) => u * PKU; // Unity metres -> web units (same scale as the level3 house layout)
  // per-bot inspector values; index k = ModeStealPet.botCharacters order (AI, AI_1..AI_6) = HOUSES[1 + k] (DataSaveStealPet.ApplyHouseOwners)
  const BRAIN_K = [[0.05, 0.4, 0.3], [0.05, 0.4, 0.6], [0.05, 0.4, 0.3], [0.05, 0.4, 0.3], [0.05, 0.5, 0.6], [0.1, 0.4, 0.2], [0.05, 0.6, 0.2]]; // [attack, collect, steal]
  const CATCH_CD_K = [60, 35, 35, 35, 40, 35, 50], LOCK_K = [0.05, 0.013, 0.2, 0.05, 0.1, 0.01, 0.05]; // BotCatcher.catchCooldown, BotHouseLock.lockChance
  const BRAIN = { attackChance: 0.05, collectChance: 0.4, stealChance: 0.3, decisionInterval: 3 }; // Mode_StealPet.BotBrain (AI defaults)
  const THIEF = { stealCooldown: 10, taskTimeout: 50, maxPlayerThieves: 2, playerPriorityChance: 0.65, grab: U2(2.5) }; // BotThief (+GrabDistance 2.5)
  const CATCH = { huntSearchRadius: U2(30), catchRange: U2(2.5), huntTimeout: 8, sellCountWhenFull: [1, 3], fullCheckInterval: 1, refillCatchDelay: 1.5, sellRange: U2(3), sellTimeout: 25 }; // BotCatcher
  const ATK = { searchRadius: U2(30), attackRange: U2(5), swingHold: 0.35, retargetInterval: 0.5, reload: 1 }; // BotAttacker (+slap ItemData range 5 / reload 1)
  const WANDER = { idleChanceOnArrive: 0.5, idleTime: [1, 4], jumpChance: 0.15, jumpCheckInterval: 5, jumpHeight: 1.6, jumpDuration: 0.5 }; // BotWander
  const HLOCK = { checkInterval: 30, lockDuration: 60 }; // BotHouseLock
  const BOT_SPD = 11; // BotWander.copyFromPlayer: bots copy the player's moveSpeed
  const HHX = U2(19.97), HHZ = U2(19); // House.lockAreaSize 39.93 x 38
  const inHouse = (h, p) => Math.abs(p.x - h.x) < HHX && Math.abs(p.z - h.z) < HHZ; // House.ContainsPoint
  const houseAt = (p) => X.HOUSES.find((h) => inHouse(h, p));
  const lockedOutsider = (p, home) => X.HOUSES.find((h) => h !== home && h.lockUntil > now() && inHouse(h, p)); // House.LockedOutsiderHouseAt
  const doorOf = (h) => V3(h.x + h.side * (HHX + 0.6), 0, h.z); // House.OutsidePoint (open side faces the lane)
  const waitPt = (h) => V3(h.x + h.side * U2(26.02), 0, h.z); // House.pointWaitOutside (PointWait, 26.02 m toward the lane)
  function via(b, dest) { const hb = houseAt(b.pos), hd = houseAt(dest); if (hb === hd) return dest; if (hb) return doorOf(hb); if (hd) { const dp = doorOf(hd); return d2(b.pos, dp) < 1.2 ? dest : dp; } return dest; } // NavMesh route through house doors
  function randNav(b) { for (let n = 0; n < 30; n++) { const ux = -58 + Math.random() * 145, uz = -122 + Math.random() * 244; const p = V3(X.P.x - (ux - 13.74) * PKU, 0, X.P.z + uz * PKU); if (!lockedOutsider(p, b.h)) return p; } return b.pos.clone(); } // BotWander.RandomNavPoint (30 tries, skip locked outsider houses)
  const LH = () => X.HOUSES.slice().sort((a, c) => (a.li ?? 0) - (c.li ?? 0)); // ModeStealPet.listHouse order
  const BS = (b) => { if (b.bs) return b.bs; const k = Math.max(0, X.pBots.indexOf(b)) % 7, br = BRAIN_K[k];
    return (b.bs = { k, atk: br[0], col: br[1], st: br[2], catchCd: CATCH_CD_K[k], lockChance: LOCK_K[k], mode: 0, bt: 0, // BotBrain (Mode 0 wander / 1 collect / 2 attack / 3 steal)
      ws: 0, wp: null, idleT: 0, jRoll: WANDER.jumpCheckInterval, jT: 0, ext: false, dest: null, ctl: null, hold: false, lastFree: null, // BotWander (_state 0 wander / 1 idle / 2 jump)
      ph: 0, cd: 0, tt: 0, vs: null, waitH: null, waitT: -1, tp: false, // BotThief (_phase 0 idle / 1 go to victim / 2 carry home / 3 wait outside)
      ct: null, huntT: 0, catchCdT: 0, fullT: 0, refill: 0, sellQ: [], sellT: 0, // BotCatcher
      at: null, forced: null, post: 0, rt: 0, reload: 0, lockT: 0 }); }; // BotAttacker, BotHouseLock._timer
  const botName = (b) => b.h.name.replace('의 집', '');
  const freeSlot = (h) => h.slots.findIndex((x) => !x.p && !x.res);
  // BotWander control (RequestControl / MoveTo / ReleaseControl / PickDestination)
  function pickDest(b, s) { s.ws = 0; s.jT = 0; s.wp = randNav(b); }
  function moveTo(s, p) { s.ext = true; s.dest = p; if (s.ws !== 2) s.ws = 0; }
  function request(s, who) { if (s.ctl && s.ctl !== who) return false; s.ctl = who; return true; }
  function release(b, s, who) { if (s.ctl !== who) return; s.ctl = null; s.ext = false; s.dest = null; pickDest(b, s); }
  function brainBusy(s) { return !!(s.at || s.post > 0 || s.forced) || !!(s.ct || s.sellQ.length) || s.ph !== 0; } // BotBrain.IsBusy
  // orig BotBrain.Update: every decisionInterval while idle roll Random.value -> attack / collect / steal / none
  function brainTick(b, s, dt, alive) { if (!alive) { s.mode = 0; s.bt = 0; return; } if (brainBusy(s)) { s.bt = BRAIN.decisionInterval; return; } s.bt -= dt; if (s.bt > 0) return; s.bt = BRAIN.decisionInterval; const v = Math.random(); s.mode = v < s.atk ? 2 : v < s.atk + s.col ? 1 : v < s.atk + s.col + s.st ? 3 : 0; }
  // orig BotHouseLock.Update: own house unlocked and has a pet -> every checkInterval, lockChance to lock for lockDuration (kicks the player out)
  function lockTick(b, s, dt) { const h = b.h; if (h.lockUntil > now() || !h.slots.some((x) => x.p)) return; s.lockT -= dt; if (s.lockT > 0) return; s.lockT = HLOCK.checkInterval; if (Math.random() >= s.lockChance) return; h.lockUntil = Math.max(h.lockUntil, now() + HLOCK.lockDuration * 1e3); h.lockedByBot = true; if (inHouse(h, player.pos)) { const o = doorOf(h); player.pos.x = o.x; player.pos.z = o.z; } }
  // ---- BotThief
  const heistCount = () => X.pBots.reduce((n, o) => n + (o.bs && o.bs.tp ? 1 : 0), 0); // BotThief.s_playerHeistCount
  function pickFromHouses(home, wantPlayer, allowLocked) { const L = LH(), n = L.length, st = Math.floor(Math.random() * n); for (let j = 0; j < n; j++) { const h = L[(st + j) % n]; if (h === home || !!h.mine !== wantPlayer || (h.lockUntil > now() && !allowLocked)) continue; const i = h.slots.findIndex((x) => x.p); if (i >= 0) return { h, i }; } return null; } // BotThief.PickFromHouses + FindStealablePet (first settled pet)
  function findVictim(home) { const skipPlayer = heistCount() < THIEF.maxPlayerThieves ? Math.random() >= THIEF.playerPriorityChance : true; for (let pass = 0; pass < 2; pass++) { if (!skipPlayer) { const v = pickFromHouses(home, true, pass === 1); if (v) return { v, tp: true }; } const v = pickFromHouses(home, false, pass === 1); if (v) return { v, tp: false }; } return null; } // BotThief.FindVictimSlot
  function returnPet(b) { const c = b.carry; b.carry = null; scene.remove(c.v); const h = c.from, i = c.fromI != null && !h.slots[c.fromI].p ? c.fromI : h.slots.findIndex((x) => !x.p); if (i >= 0) X.setSlotPet(h, i, c.p); } // Pet.ReturnToStolenSlot
  function thiefFinish(b, s) { s.tp = false; s.vs = null; s.waitH = null; s.ph = 0; release(b, s, 'thief'); } // BotThief.Finish (+ReleasePlayerHeistSlot)
  function thiefAbort(b, s) { if (b.carry) returnPet(b); if (s.cd <= 0) s.cd = THIEF.stealCooldown * 0.5; thiefFinish(b, s); } // BotThief.Abort
  function setAggro(h, thief) { const o = X.pBots.find((x) => x.h === h); if (o) BS(o).forced = thief; } // Pet.SetVictimAggro(true): victim owner's BotAttacker targets the thief
  function thiefTick(b, s, dt, alive) {
    if (s.cd > 0) s.cd -= dt;
    if (!alive) return thiefAbort(b, s);
    if (s.ph === 0) { // TryStartHeist (only while BotBrain.Mode == Steal and cooldown done)
      if (s.mode !== 3 || s.cd > 0 || freeSlot(b.h) < 0) return; const f = findVictim(b.h); if (!f || !request(s, 'thief')) return;
      if (f.v.h.lockUntil > now()) { s.waitH = f.v.h; s.waitT = -1; s.ph = 3; } else { s.vs = f.v; s.tp = f.tp; s.ph = 1; } s.tt = THIEF.taskTimeout; return; }
    s.tt -= dt; if (s.tt <= 0) return thiefAbort(b, s);
    if (s.ph === 1) { // TickGoToVictim
      const v = s.vs, sl = v && v.h.slots[v.i]; if (!sl || !sl.p || v.h.lockUntil > now()) return thiefAbort(b, s);
      if (d2(b.pos, sl.pos) > THIEF.grab) return moveTo(s, sl.pos);
      const p = sl.p; X.setSlotPet(v.h, v.i, null); const pv = makePet(p).g; scene.add(pv); b.carry = { p, v: pv, from: v.h, fromI: v.i }; // Steal + Pet.MarkStolenFrom
      if (v.h.mine) onPetStolen(p, botName(b)); setAggro(v.h, b); s.vs = null; s.ph = 2; s.tt = THIEF.taskTimeout; return; }
    if (s.ph === 2) { // TickCarryHome (drop happens on entering the own HouseCollider: HeldPetItems.DropInHouse -> Pet.DropIntoHouse)
      if (!b.carry) { s.cd = THIEF.stealCooldown; return thiefFinish(b, s); }
      const i = freeSlot(b.h); if (i >= 0 && inHouse(b.h, b.pos)) { const c = b.carry; b.carry = null; scene.remove(c.v); X.setSlotPet(b.h, i, c.p); s.cd = THIEF.stealCooldown; return thiefFinish(b, s); }
      return moveTo(s, i >= 0 ? b.h.slots[i].pos : V3(b.h.x, 0, b.h.z)); } // EmptySlotPos
    const wh = s.waitH; if (!wh) return thiefFinish(b, s); // TickWaitOutside (victim house locked)
    if (s.waitT >= 0) { s.waitT -= dt; if (s.waitT <= 0) thiefFinish(b, s); return; }
    const wp = waitPt(wh); if (d2(b.pos, wp) > THIEF.grab) return moveTo(s, wp);
    s.waitT = Math.random() * 2; s.ext = true; s.dest = null; // Random.Range(0, 2) then give up
  }
  // ---- BotCatcher (collects roaming lane pets into its own house; sells the cheapest when full)
  const roaming = () => X.walkers.filter((w) => !w.goal); // Pet.State == 0
  function nearestPet(b, r) { let best = null, bd = r; for (const w of roaming()) { const d = d2(w.v.position, b.pos); if (d < bd) { bd = d; best = w; } } return best; } // BotCatcher.FindNearestPet
  function collectPet(w, h, i) { w.goal = { h, i }; h.slots[i].res = w; w.v.children.forEach((c) => c.isSprite && (c.visible = false)); } // Pet.OnCollect -> MoveToTarget(slot)
  function endHunt(b, s) { s.ct = null; release(b, s, 'catch'); }
  function endSell(b, s) { s.sellQ = []; release(b, s, 'catch'); if (s.refill > 0) { s.catchCdT = 0; s.mode = 1; s.bt = BRAIN.decisionInterval; } }
  function fullCheck(b, s, dt) { // TickStartSellWhenFull + PickCheapestSlots
    s.fullT -= dt; if (s.fullT > 0) return; s.fullT = CATCH.fullCheckInterval; const h = b.h; if (freeSlot(h) >= 0 || brainBusy(s)) return; const nr = roaming().length; if (!nr) return;
    const [a, c] = CATCH.sellCountWhenFull, n = Math.min(nr, a + Math.floor(Math.random() * (c - a + 1)));
    s.sellQ = h.slots.map((x, i) => i).filter((i) => h.slots[i].p).sort((i, j) => X.priceOf(h.slots[i].p) - X.priceOf(h.slots[j].p)).slice(0, n);
    if (s.sellQ.length && request(s, 'catch')) { s.refill = 0; s.sellT = CATCH.sellTimeout; } else s.sellQ = []; }
  function catcherTick(b, s, dt, alive) {
    if (s.catchCdT > 0) s.catchCdT -= dt;
    if (!alive) { if (s.ct) endHunt(b, s); if (s.sellQ.length) endSell(b, s); return; }
    if (s.sellQ.length) { // TickSell: walk to each queued slot (sellRange) and discard its pet; refill one catch per sold pet
      if (s.ctl === 'catch') { s.sellT -= dt; while (s.sellQ.length && !b.h.slots[s.sellQ[0]].p) s.sellQ.shift();
        if (s.sellQ.length && s.sellT > 0) { const i = s.sellQ[0], sl = b.h.slots[i]; if (Math.hypot(sl.pos.x - b.pos.x, sl.pos.z - b.pos.z) > CATCH.sellRange) return moveTo(s, sl.pos);
          X.setSlotPet(b.h, i, null); popup('판매!', sl.pos.clone().setY(3), '#ffe14d'); s.refill++; s.sellQ.shift(); if (s.sellQ.length) return; } }
      return endSell(b, s); }
    if (s.ct) { if (s.mode !== 1 || s.ctl !== 'catch') { endHunt(b, s); return; } // TickHunt
      const w = s.ct; s.huntT -= dt;
      if (!X.walkers.includes(w) || w.goal || s.huntT <= 0) { endHunt(b, s); if (s.refill >= 1) { s.mode = 1; s.bt = BRAIN.decisionInterval; } return; }
      if (d2(b.pos, w.v.position) > CATCH.catchRange) return moveTo(s, w.v.position);
      const i = freeSlot(b.h); if (i >= 0) collectPet(w, b.h, i);
      if (s.refill > 0 && --s.refill !== 0) { s.catchCdT = CATCH.refillCatchDelay; endHunt(b, s); s.mode = 1; s.bt = BRAIN.decisionInterval; return; }
      s.catchCdT = s.catchCd; endHunt(b, s); return; }
    fullCheck(b, s, dt); if (s.sellQ.length || s.mode !== 1 || s.catchCdT > 0) return;
    if (freeSlot(b.h) < 0) { s.refill = 0; return; } // TickDecide
    let w; if (s.refill < 1) { w = nearestPet(b, CATCH.huntSearchRadius); if (!w) return; } else { w = nearestPet(b, Infinity); if (!w) { s.refill = 0; s.catchCdT = s.catchCd * 0.5; return; } }
    if (!request(s, 'catch')) return; s.ct = w; s.huntT = CATCH.huntTimeout + d2(b.pos, w.v.position) / Math.max(1, BOT_SPD);
  }
  // ---- BotAttacker (Mode == Attack: nearest player/bot within searchRadius; forced target = thief of its own pet)
  const aliveT = (t) => (t === 'player' ? player.stun <= 0 : t.stun <= 0); // TargetAlive
  const posT = (t) => (t === 'player' ? player.pos : t.pos);
  const carriesFrom = (t, h) => (t === 'player' ? !!(player.carry && player.carry.pet && player.carry.from === h) : !!(t.carry && t.carry.from === h));
  function validT(b, t) { return aliveT(t) && d2(b.pos, posT(t)) <= ATK.searchRadius && !lockedOutsider(posT(t), b.h); } // IsValidTarget
  function findTarget(b) { let best = null, bd = ATK.searchRadius; for (const t of ['player', ...X.pBots]) { if (t === b || !aliveT(t)) continue; const p = posT(t), d = d2(b.pos, p); if (d >= bd || lockedOutsider(p, b.h)) continue; bd = d; best = t; } return best; } // FindNearestTarget / Consider
  function swingAt(b, t) { // item Use: slap the target (player -> knockback + drops the carried pet; bot -> knocked down, its BotThief aborts)
    const p = posT(t), dx = p.x - b.pos.x, dz = p.z - b.pos.z, d = Math.hypot(dx, dz) || 1; b.slapT = 0.3; if (d2(b.pos, player.pos) < 25) sfx.slap();
    if (t === 'player') { if (player.y < 1.5) { player.kb.set((dx / d) * 13, 0, (dz / d) * 13); player.vy = 7; player.y += 0.01; player.stun = 0.9; onHit(botName(b)); } }
    else { t.kb.set((dx / d) * 13, 0, (dz / d) * 13); t.stun = 0.9; } }
  function attackerTick(b, s, dt, alive) {
    if (s.post > 0) s.post -= dt; if (s.reload > 0) s.reload -= dt;
    if (!alive) { s.post = 0; s.at = null; release(b, s, 'atk'); return; }
    if (s.post > 0) { if (s.at) { const p = posT(s.at); b.yaw = Math.atan2(p.x - b.pos.x, p.z - b.pos.z); s.hold = true; } return; } // swingHold: halt and face
    if (s.forced && !carriesFrom(s.forced, b.h)) s.forced = null; // Pet.SetVictimAggro(false) once the pet is dropped home / returned
    if (s.forced) { s.at = s.forced; if (!aliveT(s.at)) { s.at = null; release(b, s, 'atk'); return; } }
    else { if (s.mode !== 2) { if (s.at) { s.at = null; release(b, s, 'atk'); } return; }
      s.rt -= dt; if (s.at && !validT(b, s.at)) { s.at = null; s.rt = 0; } if (s.rt <= 0) { s.rt = ATK.retargetInterval; s.at = findTarget(b); }
      if (!s.at) { release(b, s, 'atk'); return; } }
    const tp = posT(s.at); if (lockedOutsider(tp, b.h)) { s.ext = true; s.dest = null; return; } // target inside a locked house: stop
    s.ctl = 'atk'; if (d2(b.pos, tp) <= ATK.attackRange) { b.yaw = Math.atan2(tp.x - b.pos.x, tp.z - b.pos.z); s.hold = true; if (s.reload <= 0) { s.reload = ATK.reload; s.post = ATK.swingHold; swingAt(b, s.at); } return; } // HoldAndFace + CanAttackNow
    moveTo(s, tp);
  }
  // ---- BotWander.Update (GuardLockedHouses, TickJump / TickIdle / TickWander, external MoveTo)
  function moverTick(b, s, dt, alive) {
    b.jy = 0; if (!alive) { s.ws = 0; s.jT = 0; return null; }
    const lh = lockedOutsider(b.pos, b.h); if (lh) { const lf = s.lastFree; b.pos.copy(lf && d2(lf, b.pos) < U2(3) && !lockedOutsider(lf, b.h) ? lf : doorOf(lh)); return null; } (s.lastFree = s.lastFree || V3(0, 0, 0)).copy(b.pos);
    if (s.ws === 2) { s.jT += dt; const t = Math.min(1, s.jT / WANDER.jumpDuration); b.jy = WANDER.jumpHeight * 4 * t * (1 - t); if (t < 1) return null; s.ws = 0; s.jT = 0; } // jump in place (HardStop)
    if (s.ws === 1) { s.idleT -= dt; if (s.idleT > 0) return null; s.ws = 0; if (!s.ext) pickDest(b, s); }
    if (s.ext) return s.hold || !s.dest ? null : via(b, s.dest);
    if (!s.wp) pickDest(b, s);
    if (d2(b.pos, s.wp) <= 0.65) { if (Math.random() < WANDER.idleChanceOnArrive) { s.ws = 1; s.idleT = WANDER.idleTime[0] + Math.random() * (WANDER.idleTime[1] - WANDER.idleTime[0]); return null; } pickDest(b, s); return via(b, s.wp); }
    s.jRoll -= dt; if (s.jRoll <= 0) { s.jRoll = WANDER.jumpCheckInterval; if (Math.random() < WANDER.jumpChance) { s.ws = 2; s.jT = 0; return null; } } // RollJump
    return via(b, s.wp);
  }
  function botDecide(b) { return BS(b).mode; } // current BotBrain.Mode
  function botTick(b, dt) { const s = BS(b), alive = b.stun <= 0; s.hold = false; brainTick(b, s, dt, alive); lockTick(b, s, dt); thiefTick(b, s, dt, alive); catcherTick(b, s, dt, alive); attackerTick(b, s, dt, alive); const tx = moverTick(b, s, dt, alive); return tx ? { tx, sp: BOT_SPD } : null; }
  botTick.aggro = setAggro; // player stole from a bot house -> owner chases the player
  // locked-house bounce (RagdollLockGuard) + magnet
  function petGuards(dt) {
    for (const h of X.HOUSES) { if (h.mine || h.lockUntil < now()) continue; if (Math.abs(player.pos.x - h.x) < 10.5 && Math.abs(player.pos.z - h.z) < 11.5 && player.stun <= 0) { const dx = player.pos.x - h.x, dz = player.pos.z - h.z; const sx = h.side; player.kb.set(sx * 16, 0, Math.sign(dz) * 2); player.vy = 8; player.y += 0.01; player.stun = 0.6; sfx.slap(); toast('잠긴 집이에요! 튕겨나갔어요', '#ff6b6b'); flashDamage(); } }
  }

  // ================================================================ per-mode HUD
  let hudMode = null;
  function buildHud(m) {
    hideWhileTraining(false); hudMode = m; hud.style.display = m ? 'block' : 'none'; $('mxTop').innerHTML = ''; $('mxInfo').style.display = 'none';
    if (m === 'jump') { $('mxTop').innerHTML = `<div class="mx-bar" id="mxXp"><div class="mx-lv" id="mxLv">1</div><i style="width:0"></i><b>0 / 0</b></div><div class="mx-chips"><div class="mx-chip" id="mxJP"></div><div class="mx-chip" id="mxJC"></div><div class="mx-chip hot" id="mxBoost" style="display:none"></div></div>`; leftButtons([{ e: '🌀', n: '코일', c: 'linear-gradient(#3fb6ff,#2a6bdc)', fn: coilPopup }, { e: '⚡', n: 'XP 팩', c: 'linear-gradient(#ffd23f,#ff9a1f)', fn: packPopup }, { e: '📒', n: '도감', c: 'linear-gradient(#35c46a,#1f9a4f)', fn: jumpIndexPopup }]); }
    else if (m === 'tower') { $('mxTop').innerHTML = `<div class="mx-chips"><div class="mx-chip" id="mxTS"></div><div class="mx-chip" id="mxTJ"></div><div class="mx-chip" id="mxTN"></div></div>`; leftButtons([{ e: '👕', n: '스킨', c: 'linear-gradient(#b36bff,#7a3fd6)', fn: skinShop }, { e: '🎁', n: '상자', c: 'linear-gradient(#ffd23f,#ff9a1f)', fn: boxPopup }]); }
    else if (m === 'pet') { $('mxTop').innerHTML = `<div class="mx-chips"><div class="mx-chip" id="mxPI"></div><div class="mx-chip" id="mxPL"></div><div class="mx-chip hot" id="mxLuck" style="display:none"></div></div>`; leftButtons([{ e: '📒', n: '앨범', c: 'linear-gradient(#ff9a3d,#ff5a3d)', fn: albumPanel }, { e: '🛒', n: '상점', c: 'linear-gradient(#ff7ac8,#c63fff)', fn: shopPanel }, { e: '🔒', n: '잠금', c: 'linear-gradient(#ff6b6b,#d61f3a)', fn: lockPanel }]); }
    else $('mxLeft').innerHTML = '';
  }
  let xpPunch = 0, hiddenHot = false;
  function hideWhileTraining(on) { if (on === hiddenHot) return; hiddenHot = on; ['hotbar', 'mxLeft'].forEach((id) => { const e = $(id); if (e) e.style.visibility = on ? 'hidden' : ''; }); }

  setInterval(() => { if (hudMode && !X.isArenaMode(S.mode)) ext.leave(); }, 250);
  const ext = {
    slotOpen, xpMul, jumpPower, coilJumps: () => (coilDef()?.jumps || 0), coilBonus: () => coilDef()?.bonus || 0, gainXp, onPetStolen, onHit, botDecide, botTick, lockPanel, statsHtml, BRAIN,
    luck: () => S.pm.luckUntil > now(), glove: () => !!S.pm.items.glove,
    enter(m) { buildHud(m); peakY = 0; lastSafe = null; if (m === 'tower' && S.tw.tut < 4) X.ribbon && 0; },
    leave() { jBots.forEach((b) => { b.av.g.visible = false; if (b.carry) b.carry.visible = false; }); buildHud(null); hideWhileTraining(false); dxBtn.style.display = 'none'; guide.visible = guideArrow.visible = false; coilGroup.visible = false; syncParts(); },
    ev(name, a) {
      if (name === 'jSteal') { if (S.jump.tut === 0) S.jump.tut = 1; if (S.jump.tut === 5 && a >= 1) S.jump.tut = 6; }
      if (name === 'jDeposit') { if (S.jump.tut === 1) { S.jump.tut = 2; setTimeout(() => { if (S.jump.tut === 2) S.jump.tut = 3; }, 2500); } if (S.jump.tut === 6) { S.jump.tut = 7; toast('점프 튜토리얼 완료!', '#7dff7d'); } }
      if (name === 'tSteal' && S.tw.tut === 0) S.tw.tut = 1;
      if (name === 'tPlace' && S.tw.tut <= 2) S.tw.tut = 3;
      if (name === 'tOpen' && S.tw.tut === 3) { S.tw.tut = 4; toast('타워 튜토리얼 완료!', '#7dff7d'); }
      if (name === 'pBuy' || name === 'pPlace') { S.pm.album[a.k !== undefined ? 'k' + a.k : a.z + '-' + a.r] = 1; }
    },
    towerLoot, towerLootText: (l) => lootText(l), towerApplyLoot: (l) => applyLoot(l),
    towerHatchFx(pos, text, color) { rewardFly(pos.clone().setY(2), [{ t: text, s: 40, c: color }], () => { levelUpGlow(player, color); }); },
    goal() {
      if (S.mode === 'jump') return S.jump.tut < 7 ? '📘 ' + JTUT[S.jump.tut] : '';
      if (S.mode === 'tower') return S.tw.tut < 4 ? '📘 ' + TTUT[S.tw.tut] : '';
      return '';
    },
    near() { // extra interactions (called only when the base mode has none)
      if (S.mode === 'pet' && !player.carry) {
        for (let k = 0; k < 10; k++) { const s = X.MYH.slots[k]; if (!slotOpen(k) && d2(player.pos, s.pos) < 2.4) return { label: '$' + fmt(unlockCost(k)), icon: 'cash', fn: () => { if (S.money < unlockCost(k)) { sfx.no(); return toast('돈이 부족해요', '#ff6b6b'); } S.money -= unlockCost(k); S.pm.unlocked = Math.max(S.pm.unlocked, k + 1); refreshLocks(); sfx.buy(); toast('새 슬롯을 열었어요!', '#7dff7d'); } }; }
        for (let k = 0; k < 10; k++) { const s = X.MYH.slots[k]; if (s.p && d2(player.pos, s.pos) < 2.2) return { label: '판매 $' + fmt(sellValue(s.p)), icon: 'cash', fn: () => { const v = sellValue(s.p); S.money += v + s.coin; s.coin = 0; X.setSlotPet(X.MYH, k, null); sfx.cash(); flyCoins(4); popup('+$' + fmt(v), s.pos.clone().setY(3), '#7dff7d'); } }; }
      }
      return null;
    },
    update(dt, T, api) {
      const m = X.isArenaMode(S.mode) ? S.mode : null; if (m !== hudMode) { if (m) { ext.enter(m); } else ext.leave(); }
      tickGlows(dt); tickFlyers(dt); tickXps(dt);
      if (stolenT > 0) { stolenT -= dt; if (stolenT <= 0) stolenEl.classList.remove('show'); }
      jBots.forEach((b) => { b.av.g.visible = m === 'jump'; if (b.carry) b.carry.visible = m === 'jump'; });
      syncParts(); syncCoilVisual(T, m === 'jump' && !!api.training);
      if (!m) { CPF.t = 0; CPF.last = null; if (CPF.mesh) CPF.mesh.visible = false; CPF.btn.style.display = 'none'; return; }
      { // ---- movement modifiers (original): HeldPetItems.carrySpeedMultiplier 0.6; Jump/TowerCarpetFlight 8s, cooldown 20s, tower fly speed 40
        const last = CPF.last; const dx = last ? player.pos.x - last.x : 0, dz = last ? player.pos.z - last.z : 0; const dd = Math.hypot(dx, dz);
        if (last && dd > 0 && dd < 5 && player.stun <= 0) {
          if (m === 'pet' && player.carry && player.carry.pet) { player.pos.x = last.x + dx * 0.6; player.pos.z = last.z + dz * 0.6; }
          if (CPF.t > 0) { const sp = m === 'tower' ? 40 : 30; const k = Math.min(sp * dt, dd * 4) / dd; player.pos.x = last.x + dx * k; player.pos.z = last.z + dz * k; }
        }
        CPF.btn.style.display = (m === 'jump' || m === 'tower') && X.S.items && X.S.items.carpet ? 'flex' : 'none'; /* carpet is an IAP item in the original */
        if (CPF.t > 0) { CPF.t -= dt; if (player.carry && player.carry.arena && m === 'jump') CPF.t = 0; CPF.alt = Math.min(CPF.alt0 + 6, CPF.alt + dt * 10); player.y = CPF.alt; player.vy = 0; if (CPF.t <= 0) { CPF.t = 0; CPF.cd = 20; } }
        else CPF.cd = Math.max(0, CPF.cd - dt);
        if (!CPF.mesh) { CPF.mesh = new THREE.Group(); for (let i = 0; i < 6; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.15, 2.6), new THREE.MeshLambertMaterial({ color: new THREE.Color().setHSL(i / 6, 0.85, 0.6) })); b.position.x = -1.1 + i * 0.45; CPF.mesh.add(b); } scene.add(CPF.mesh); }
        CPF.mesh.visible = CPF.t > 0; if (CPF.t > 0) { CPF.mesh.position.set(player.pos.x, player.y - 0.1, player.pos.z); CPF.mesh.rotation.y = player.av.g.rotation.y; CPF.mesh.children.forEach((c, i) => (c.position.y = Math.sin(T * 6 + i) * 0.08)); }
        CPF.lab.textContent = CPF.t > 0 ? Math.ceil(CPF.t) + 's' : CPF.cd > 0 ? Math.ceil(CPF.cd) + 's' : '카펫';
        CPF.last = { x: player.pos.x, z: player.pos.z };
      }
      let gTarget = null;
      if (m === 'jump') {
        hideWhileTraining(!!api.training);
        const need = xpNeed(); const xb = $('mxXp'); if (xb) { xb.querySelector('i').style.width = Math.min(100, S.jump.xp / need * 100) + '%'; xb.querySelector('b').textContent = `${fmt(Math.floor(S.jump.xp))} / ${fmt(need)} XP`; $('mxLv').textContent = S.jump.lvl; xpPunch = Math.max(0, xpPunch - dt * 2); $('mxLv').style.transform = `scale(${1 + xpPunch * 0.4})`; $('mxJP').textContent = `🦘 점프력 ${X.jumpStat().toFixed(1)}`; $('mxJC').textContent = `⏫ 점프 ${jumpCount()}회`; const bo = $('mxBoost'); const left = S.jump.boostUntil - now(); bo.style.display = left > 0 ? '' : 'none'; if (left > 0) bo.textContent = `✨ XP x${Math.pow(2, S.jump.boostLvl)} · ${Math.ceil(left / 1000)}s`; }
        // floating 2x button
        if (dxShown > 0) { dxShown -= dt; dxBtn.style.transform = `rotate(${Math.sin(T * 9) * 8}deg) scale(${0.6 + Math.min(1, dxShown / 8) * 0.4})`; if (dxShown <= 0 || isOpen('mxCoil')) { dxBtn.style.display = 'none'; dxShown = 0; } }
        else { dxT -= dt; if (dxT <= 0) { dxT = 40 + Math.random() * 30; dxShown = 10; dxBtn.style.display = 'block'; dxBtn.style.left = (25 + Math.random() * 50) + 'vw'; dxBtn.style.top = (30 + Math.random() * 30) + 'vh'; } }
        // coil shop zone
        const onShop = d2(player.pos, SHOP_POS) < 3 && player.y < 0.6; if (onShop && !inShop) coilPopup(); inShop = onShop; if (X.coilSign) X.coilSign.rotation.y += dt * 1.5;
        jBots.forEach((b) => jBotTick(b, dt, T));
        X.jStages.forEach((st) => { const mo = st.mon; st.outline.visible = mo.state === 'chase' || mo.state === 'alert'; if (st.outline.visible) { st.outline.position.set(mo.pos.x, st.top + 0.15, mo.pos.z); st.outline.material.opacity = 0.5 + Math.abs(Math.sin(T * 8)) * 0.5; } });
        // route guide
        if (player.carry && player.carry.arena) gTarget = X.JBASE;
        else if (S.jump.tut === 3 && !api.training) gTarget = X.BARBELLS[0].pos;
        else if (S.jump.tut < 7) { const reach = X.jStages.filter((s) => s.need <= S.jump.lvl + 1); const st = S.jump.tut >= 5 ? reach[Math.min(1, reach.length - 1)] : reach[0]; const n = st && st.nests.find((x) => x.egg); if (n) gTarget = n.pos; }
      } else if (m === 'tower') {
        const ts = $('mxTS'); if (ts) { ts.textContent = `👟 속도 +${S.tw.spd.toFixed(2)} / 15`; $('mxTJ').textContent = `🦘 점프력 +${Math.min(15, S.tw.jumpBonus).toFixed(2)} / 15`; $('mxTN').textContent = `⏫ ${S.tw.extraJumps + 1}단 점프`; }
        // egg info HUD
        const info = $('mxInfo'); let shown = false; S.tw.slots.forEach((c, i) => { if (c && d2(player.pos, X.TSLOT[i]) < 5) { info.innerHTML = `<div style="color:${RARITY[c.d.r].c};font-size:20px;text-shadow:0 1px 0 #15102b">${RARITY[c.d.r].n} 타워 알</div><div>${c.left > 0 ? '⏳ ' + Math.ceil(c.left) + '초' : '✅ 열 수 있어요!'}</div>`; shown = true; } }); info.style.display = shown ? 'block' : 'none';
        // floor eggs hop
        X.tEggs.forEach((e) => { e.mesh.position.y = e.nest.top + 0.2 + Math.max(0, Math.sin(T * 4 + e.nest.f * 9)) * 0.6; });
        // box zone
        const cd = Math.max(0, 3 * 60e3 - (now() - S.tw.boxAt)); boxLabel.userData.set([{ t: '보상 상자', s: 40, c: '#ffe14d' }, { t: cd > 0 ? Math.ceil(cd / 1000) + 's' : '열 수 있어요!', s: 34, c: cd > 0 ? '#fff' : '#7dff7d' }]); boxMesh.rotation.y = Math.sin(T * 2) * 0.15; boxMesh.position.set(BOX_POS.x, BOX_POS.y + (cd > 0 ? 0 : Math.abs(Math.sin(T * 4)) * 0.4), BOX_POS.z); boxLabel.position.set(BOX_POS.x, BOX_POS.y + 5, BOX_POS.z);
        if (X.T.tw && X.T.tw.ver !== twVerSeen) { twVerSeen = X.T.tw.ver; lastSafe = null; peakY = player.y; } // map rebuilt: forget old checkpoint
        const onBox = d2(player.pos, BOX_POS) < 3.2 && Math.abs(player.y - BOX_POS.y) < 3; if (onBox && !inBox) boxPopup(); inBox = onBox;
        // fall detection → revive
        if (revive) { revive.t -= dt; const c = $('mxRvC'); if (c) { c.textContent = Math.ceil(revive.t); $('mxRvF').style.width = (revive.t / 5 * 100) + '%'; } if (revive.t <= 0) resolveRevive(false); }
        else { /* original: death only when falling below map bottom - fallKillDepth; revive at last checkpoint touched */ if (player.y < (X.T.tw ? X.T.tw.killY : X.TKILLY)) openRevive(Math.max(0, peakY - player.y)); if (player.grounded) { peakY = player.y; const cp = X.TCP.find((c) => player.pos.x > c.x0 - 0.3 && player.pos.x < c.x1 + 0.3 && player.pos.z > c.z0 - 0.3 && player.pos.z < c.z1 + 0.3 && Math.abs(player.y - c.top) < 0.6); if (cp && (!lastSafe || lastSafe.distanceTo(cp.pos) > 0.5)) { lastSafe = cp.pos.clone(); if (cp.pos.y > 1) toast('체크포인트!', '#ffe14d'); } } else peakY = Math.max(peakY, player.y); }
        if (S.tw.tut === 0) { const L = X.tLand.find((l) => l.egg); if (L) gTarget = L.pos; } else if (S.tw.tut <= 2 && player.carry && player.carry.arena) gTarget = X.TBASE; else if (S.tw.tut === 3) { const i = S.tw.slots.findIndex((c) => c && c.left <= 0); if (i >= 0) gTarget = X.TSLOT[i]; }
      } else if (m === 'pet') {
        const tot = X.MYH.slots.reduce((a, s) => a + (s.p ? income(s.p) : 0), 0); const pi = $('mxPI'); if (pi) { pi.textContent = `💰 내 집 +$${fmt(tot)}/s · ${X.MYH.slots.filter((s) => s.p).length}/${S.pm.unlocked}`; const lk = X.MYH.lockUntil - now(); $('mxPL').textContent = lk > 0 ? `🔐 잠김 ${Math.ceil(lk / 1000)}s` : '🔓 열림'; const lu = $('mxLuck'); const ll = S.pm.luckUntil - now(); lu.style.display = ll > 0 ? '' : 'none'; if (ll > 0) lu.textContent = `🍀 행운 ${Math.ceil(ll / 1000)}s`; }
        // collect pads + magnet (SlotCollect / StealPetMoneyFly)
        const nearHome = Math.abs(player.pos.x - X.MYH.x) < 14 && Math.abs(player.pos.z - X.MYH.z) < 14;
        X.MYH.slots.forEach((s, k) => { if (!s.p || s.coin < 1) return; if ((s.collectPos && d2(player.pos, s.collectPos) < 1.2) || (S.pm.items.magnet && nearHome)) { S.money += s.coin; popup('+$' + fmt(s.coin), s.pos.clone().setY(3), '#7dff7d'); s.coin = 0; sfx.coin(); flyCoins(3); } if (s.collectPad) s.collectPad.material.color.set(s.coin >= 1 ? (Math.sin(T * 6) > 0 ? '#7dff7d' : '#35c46a') : '#35c46a'); });
        petGuards(dt);
        // stats panel when near a walker (UiStatsPet)
        const info = $('mxInfo'); const w = X.walkers.find((x) => d2(x.v.position, player.pos) < 4); if (w) { info.innerHTML = statsHtml(w.p); info.style.display = 'block'; } else info.style.display = 'none';
        if (player.carry && player.carry.pet) gTarget = X.MYH.slots.find((s, k) => !s.p && slotOpen(k))?.pos || null;
      }
      setGuide(gTarget, T);
    },
  };
  return ext;
}
