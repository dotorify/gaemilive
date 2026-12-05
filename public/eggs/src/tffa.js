import * as THREE from 'three';
import { ZONES, MUT } from './config.js';
import { animatePet, natureProp, PET_MAP } from './art.js';
import { ICONS } from './icons.js';

// ============================================================ 먹이 던지기 모드 (Throw Food for Animals)
// Arena at x=1400. Lobby (pad, pen, training, stalls, bot plots, leaderboard) at z<-15, long lane with 5 biomes along +Z.
// Same API contract as createModes(): owns S.mode === 'food'.
export function createTffa(C) {
  const { scene, world, S, player, box, makeLabel, makePet, makeAvatar, animateAvatar, checkerStud, glow, toast, ribbon, popup, burst, sfx, fmt, flyCoins, cam, $, openModal, closeModals, save } = C;
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
  const mf = (v) => (v >= 1000 ? (v / 1000).toFixed(2).replace(/\.?0+$/, '') + 'km' : v >= 100 ? Math.round(v) + 'm' : (Math.round(v * 10) / 10) + 'm');
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)); const lerp = (a, b, t) => a + (b - a) * t;
  const KU = 2.95 / 4.65; const UX = (x) => -x * KU, UZ = (z) => z * KU; // original level7 coordinates (Unity is left-handed: mirror x)
  const THROW_LINE_U = 13.6, LANE_END_U = 13.6 + 1648.3;
  const LANE0 = UZ(THROW_LINE_U), LANE_W = 2 * UZ(30), Z_END = UZ(LANE_END_U);
  const A = { x: 1400, w: 2 * UZ(70), z: (UZ(-45) + Z_END + 12) / 2, d: Z_END + 12 - UZ(-45) }; const AX = A.x;

  // ---------------------------------------------------------------- config: original TFFA_Config_Asset values (numbers only)
  const CFG = {
    baseMeters: 2, powerMetersScale: 0.068, powerExponent: 1.45, repSeconds: 1, powerPerLevel: 3, startPower: 18,
    xpBase: 5, xpPerLevel: 2, xpGrowth: 1.045, xpPerRep: 1, incomeScale: 1, oddsStart: 2, oddsGrowth: 3, startPenCapacity: 5, maxPenCapacity: 13,
    penUpgradeBase: 25000, penUpgradeGrowth: 20, sellSecondsOfIncome: 40, offlineEfficiency: 0.2, offlineMaxSeconds: 10800, offlineMinSeconds: 60,
    luckCoef: 0.01566, luckExp: 1.0192, luckCap: 48.97, arcBase: 1.5, arcPerMeter: 0.1, arcMax: 12,
    flightAnchors: [[0, 1], [28.7, 1.15], [36.8, 1.7], [690, 6.5], [2200, 9]],
    petWalkMin: 2, petWalkMax: 3, walkStartDistance: 11, minDistFrac: 0.6, sweepSeconds: 1.1, maxLevelsPerRep: 2000,
    incomeTick: 0.25, popupSeconds: 1, revealMin: 6, revealMax: 8, skipSpeed: 8, rainbowCps: 0.8,
    luckBoostMul: 16, luckBoostMin: 10, incomeBoostMul: 3, incomeBoostSec: 180, trainBoostLevels: 3, freeAnimalMin: 30,
    fakeCount: 100, fakeShown: 25, botShowDistance: 90,
  };
  // 12 biomes: original luck multipliers; m0 = original lane zStart - throwLine z (13.6)
  const BIOMES = [
    { n: '숲', key: 'forest', m0: 0, luck: 1, g: ['#7ed957', '#6cc84a'] },
    { n: '호수', key: 'lake', m0: 32.08, luck: 1.4184, g: ['#7fd4ff', '#62bdf0'] },
    { n: '사막', key: 'desert', m0: 75.88, luck: 2.0118, g: ['#f4d27a', '#e8c266'] },
    { n: '정글', key: 'forest', m0: 139.21, luck: 2.8534, g: ['#3fae4a', '#2f9a3c'] },
    { n: '설원', key: 'lake', m0: 209.98, luck: 4.0472, g: ['#eef6ff', '#dbe9f7'] },
    { n: '화산', key: 'volcano', m0: 307.6, luck: 5.7405, g: ['#5a4848', '#4a3a3a'] },
    { n: '바다', key: 'lake', m0: 423.1, luck: 8.1422, g: ['#3a8fd8', '#2f7fc8'] },
    { n: '선사시대', key: 'desert', m0: 551.74, luck: 11.5486, g: ['#9bb86a', '#8aa85a'] },
    { n: '우주', key: 'space', m0: 703.36, luck: 16.3802, g: ['#3a2c8a', '#2c2070'] },
    { n: '벚꽃 동산', key: 'forest', m0: 896.98, luck: 23.2332, g: ['#ffc4dc', '#f7b0cc'] },
    { n: '거인 신전', key: 'volcano', m0: 1117.18, luck: 32.9533, g: ['#6a5040', '#5a4232'] },
    { n: '천상', key: 'space', m0: 1378.18, luck: 46.74, g: ['#f4f0ff', '#e4dcff'] },
  ];
  const NB = BIOMES.length; const M_END = 1648.3;
  const bZ0 = (i) => UZ(THROW_LINE_U + BIOMES[i].m0), bZ1 = (i) => (i < NB - 1 ? bZ0(i + 1) : Z_END);
  const FOREST_W = [40, 18, 15, 10, 8, 5, 3, 1];
  const RAR = [ // RaritySO order
    { n: '일반', c: '#cfd6e6' }, { n: '고급', c: '#7dff7d' }, { n: '희귀', c: '#4fb3ff' }, { n: '에픽', c: '#c77dff' }, { n: '전설', c: '#ffb52e' },
    { n: '신화', c: '#ff4d6d' }, { n: '코스믹', c: '#7a5cff' }, { n: '비밀', c: '#2b2b2b' }, { n: '영원', c: '#ff7ae0' }, { n: '신성', c: '#fff36b' },
  ];
  // 96 animals: [이름, rarity index, base income/s, model] — rarity & income mirror the original PetSO table, pool order kept
  const AN_RAW = [
    [['토끼', 0, 1, 'bunny'], ['다람쥐', 1, 2, 'beaver'], ['사슴', 2, 3, 'deer'], ['너구리', 3, 5, 'koala'], ['딱따구리', 4, 8, 'parrot'], ['부엉이', 5, 12, 'chick'], ['여우', 6, 18, 'fox'], ['오소리', 7, 25, 'hog']],
    [['잉어', 0, 40, 'fish'], ['메기', 1, 80, 'fish'], ['오리', 2, 120, 'chick'], ['거위', 3, 200, 'chick'], ['비버', 4, 320, 'beaver'], ['수달', 5, 480, 'beaver'], ['연어', 6, 720, 'fish'], ['물총새', 7, 1000, 'parrot']],
    [['날쥐', 0, 1500, 'bunny'], ['산토끼', 1, 3000, 'bunny'], ['미어캣', 2, 4500, 'cat'], ['낙타', 3, 7500, 'giraffe'], ['사막여우', 4, 12000, 'fox'], ['방울뱀', 6, 27000, 'caterpillar'], ['독도마뱀', 5, 18000, 'caterpillar'], ['대머리독수리', 7, 38000, 'parrot']],
    [['나무늘보', 1, 120000, 'koala'], ['여우원숭이', 0, 60000, 'monkey'], ['큰부리새', 2, 180000, 'parrot'], ['마코앵무', 3, 300000, 'parrot'], ['침팬지', 4, 480000, 'monkey'], ['오랑우탄', 5, 720000, 'monkey'], ['고릴라', 6, 1.1e6, 'monkey'], ['재규어', 7, 1.5e6, 'tiger']],
    [['북극족제비', 0, 2.5e6, 'cat'], ['펭귄', 1, 5e6, 'penguin'], ['허스키', 2, 7.5e6, 'dog'], ['순록', 3, 1.2e7, 'deer'], ['북극여우', 4, 2e7, 'fox'], ['흰올빼미', 5, 3e7, 'chick'], ['눈표범', 6, 4.5e7, 'tiger'], ['북극곰', 7, 6.2e7, 'polar']],
    [['이구아나', 0, 1e8, 'caterpillar'], ['뿔도마뱀', 1, 2e8, 'caterpillar'], ['목도리도마뱀', 2, 3e8, 'caterpillar'], ['살무사', 3, 5e8, 'caterpillar'], ['비단뱀', 4, 8e8, 'caterpillar'], ['코브라', 5, 1.2e9, 'caterpillar'], ['왕도마뱀', 6, 1.8e9, 'caterpillar'], ['악어', 7, 2.5e9, 'crab']],
    [['해마', 0, 4e9, 'fish'], ['해파리', 1, 8e9, 'fish'], ['오징어', 2, 1.2e10, 'crab'], ['문어', 3, 2e10, 'crab'], ['돌고래', 4, 3.2e10, 'fish'], ['일각고래', 5, 4.8e10, 'fish'], ['고래', 6, 7.2e10, 'fish'], ['범고래', 7, 1e11, 'penguin']],
    [['거북', 0, 1.5e11, 'crab'], ['육지거북', 1, 3e11, 'crab'], ['가시두더지', 2, 4.5e11, 'hog'], ['아르마딜로', 3, 7.5e11, 'hog'], ['에뮤', 4, 1.2e12, 'chick'], ['앨리게이터', 6, 2.7e12, 'caterpillar'], ['넓적부리황새', 5, 1.8e12, 'parrot'], ['코뿔소', 7, 3.8e12, 'elephant']],
    [['금붕어', 0, 6e12, 'fish'], ['흰동가리', 1, 1.2e13, 'fish'], ['까마귀', 2, 1.8e13, 'parrot'], ['박쥐', 3, 3e13, 'bee'], ['카멜레온', 5, 7.2e13, 'caterpillar'], ['큰박쥐', 4, 4.8e13, 'bee'], ['공작', 6, 1.1e14, 'parrot'], ['오리너구리', 7, 1.5e14, 'beaver']],
    [['비둘기', 0, 2.5e14, 'chick'], ['메추라기', 1, 5e14, 'chick'], ['판다', 7, 6.2e15, 'panda'], ['흰비둘기', 2, 7.5e14, 'chick'], ['홍관조', 3, 1.2e15, 'parrot'], ['줄다람쥐', 4, 2e15, 'beaver'], ['들토끼', 5, 3e15, 'bunny'], ['레서판다', 6, 4.5e15, 'koala']],
    [['황소', 0, 1e16, 'cow'], ['코끼리', 7, 2.5e17, 'elephant'], ['수소', 1, 2e16, 'cow'], ['물소', 2, 3e16, 'cow'], ['들소', 3, 5e16, 'cow'], ['가우르', 4, 8e16, 'cow'], ['무스', 5, 1.2e17, 'deer'], ['하마', 6, 1.8e17, 'pig']],
    [['갈매기', 4, 4e17, 'chick'], ['퍼핀', 4, 8e17, 'penguin'], ['펠리컨', 5, 1.2e18, 'chick'], ['플라밍고', 5, 2e18, 'parrot'], ['앵무새', 7, 3.2e18, 'parrot'], ['코뿔새', 7, 4.8e18, 'parrot'], ['독수리', 9, 7.2e18, 'parrot'], ['검독수리', 9, 1e19, 'parrot']],
  ];
  // visual model lookup (cube pets) — prefer the biome's tint family
  const modelFor = (b, id) => { // works with both ZONES[].eggs (model per egg) and legacy PET_MAP routing
    let best = null; ZONES.forEach((z, zi) => { (z.eggs || []).forEach((eg, p) => { if (eg && eg.model === id) { const sc = (eg.tint ? 1 : 0) + (z.key === BIOMES[b].key ? -0.5 : 0); if (!best || sc < best.sc) best = { z: zi, r: eg.r ?? 0, p, sc }; } }); if (!z.eggs && PET_MAP[z.key]) { const r = PET_MAP[z.key].indexOf(id); if (r >= 0) { const sc = (z.key === BIOMES[b].key ? -0.5 : 0) + (zi > 1 ? 0.3 : 0); if (!best || sc < best.sc) best = { z: zi, r, sc }; } } });
    if (best) return best; const SUB = { beaver: 'hog', bunny: 'hog', koala: 'panda', cat: 'fox', dog: 'fox', pig: 'hog', penguin: 'parrot', elephant: 'cow', polar: 'panda' }; return SUB[id] && SUB[id] !== id ? modelFor(b, SUB[id]) : { z: 0, r: 0, p: 0 }; };
  const ANIM = AN_RAW.map((list, b) => list.map(([n, r, inc, id], i) => ({ n, r, inc, i, vis: modelFor(b, id), oneIn: b === 0 ? 100 / FOREST_W[i] : CFG.oddsStart * Math.pow(CFG.oddsGrowth, i) })));
  // sizes: original _animalSizeOneIn / _animalSizeIncomeMul (Normal..Colossal)
  const SIZES = [
    { n: '', oneIn: 1, mul: 1, sc: 1 }, { n: '큰', oneIn: 25, mul: 2, sc: 1.2 }, { n: '더 큰', oneIn: 100, mul: 5, sc: 1.45 }, { n: '거대한', oneIn: 500, mul: 15, sc: 1.75 },
    { n: '어마어마한', oneIn: 2500, mul: 50, sc: 2.1 }, { n: '타이탄', oneIn: 10000, mul: 200, sc: 2.6 }, { n: '콜로설', oneIn: 50000, mul: 1000, sc: 3.2 },
  ];
  // variants: original _variants (Normal / Gold 1/30 x2 / Diamond(=Cosmic visual) 1/200 x5 / Rainbow 1/1500 x10)
  const VARS = [{ n: '', oneIn: 1, mul: 1, mut: 0 }, { n: '골드', oneIn: 30, mul: 2, mut: 2 }, { n: '다이아몬드', oneIn: 200, mul: 5, mut: 4 }, { n: '레인보우', oneIn: 1500, mul: 10, mut: 3 }];
  // 38 foods: original price & luckMul; color by food rarity
  const FRC = ['#cfd6e6', '#5ac85a', '#468cf0', '#a050e6', '#ff9628', '#f54678', '#3c3c46', '#fff36b', '#7af7ff', '#ff7ae0', '#5a3aff'];
  const FRN = ['커먼', '언커먼', '레어', '에픽', '레전더리', '미식', '시크릿', '디바인', '셀레스티얼', '이터널', '코스믹'];
  const FOODS = [
    ['당근', 0, 1, 0], ['사과', 15, 1.066, 0], ['바나나', 300, 1.141, 0], ['토스트', 5000, 1.221, 1], ['오렌지', 32000, 1.352, 1], ['배', 1e5, 1.45, 1], ['치즈', 3.3e5, 1.552, 2], ['식빵', 1e6, 1.658, 2],
    ['수박', 3.4e6, 1.768, 2], ['크루아상', 1.1e7, 1.882, 3], ['초콜릿', 3.4e7, 2, 3], ['버섯', 1.1e8, 2.122, 3], ['베이컨', 3.5e8, 2.248, 4], ['버거', 1.1e9, 2.378, 4], ['정강이살', 3.6e9, 2.512, 4],
    ['필레', 1.2e10, 2.65, 5], ['스테이크', 3.7e10, 2.792, 5], ['로열 스테이크', 1.2e11, 2.938, 5], ['황금 사과', 3.8e11, 3.088, 6], ['수정 멜론', 1.2e12, 3.242, 6], ['불씨 베이컨', 3.9e12, 3.4, 6],
    ['용암 스테이크', 1.2e13, 3.562, 7], ['장로 딸기', 4e13, 3.728, 7], ['불사조 필레', 1.3e14, 3.898, 7], ['별 젤리', 4.1e14, 4.072, 8], ['용의 사과', 1.3e15, 4.25, 8], ['별빛 도넛', 4.2e15, 4.432, 8],
    ['빛버섯', 1.3e16, 4.618, 8], ['선데 타워', 4.3e16, 4.808, 8], ['황금 옥수수', 1.4e17, 5.002, 9], ['칠면조 구이', 4.4e17, 5.2, 9], ['캐러멜 사과', 1.4e18, 5.402, 9], ['캔디 콘', 4.5e18, 5.608, 9],
    ['핫 사이다', 1.4e19, 5.818, 9], ['황금 호박', 4.6e19, 6.032, 9], ['유령 차우더', 1.5e20, 6.25, 10], ['오징어링', 4.7e20, 6.472, 10], ['유령 랍스터', 1.5e21, 6.698, 10],
  ].map(([n, cost, luck, fr], k) => ({ n, cost, k, luck, bonus: luck, c: FRC[fr], rn: FRN[fr] }));
  // 12 pull-up bars: original xpPerRep & price
  const BARS = [
    ['호박석 철봉', 1, 0, '#e8a33a'], ['크롬 철봉', 3, 500, '#c9d2e0'], ['흑요석 철봉', 9, 12000, '#3a3048'], ['아쿠아 네온 철봉', 27, 3e5, '#3ff0e0'], ['유령선 철봉', 81, 27648000, '#8a9ab8'], ['보라 아치 철봉', 243, 663552000, '#a050e6'],
    ['닻 철봉', 729, 15925248000, '#4a5a78'], ['등대 철봉', 2187, 382205952000, '#ff5a5a'], ['천상 철봉', 6561, 9172942848000, '#7af7ff'], ['태양 철봉', 19683, 220150628352000, '#ffb52e'], ['타이탄 철봉', 59049, 5283615080448000, '#8a5a3a'], ['신성 철봉', 177147, 126806761930752000, '#fff36b'],
  ].map(([n, xp, cost, c]) => ({ n, xp, cost, c }));
  const TIERS = [ // TFFA_Rules TIER_* (1 in N)
    { n: '', at: 0, c: '#fff' }, { n: 'LUCKY!', at: 500, c: '#7dff7d' }, { n: 'SUPER LUCKY!', at: 2000, c: '#4fb3ff' }, { n: 'INSANE LUCK!', at: 10000, c: '#c77dff' },
    { n: 'LEGENDARY LUCK!', at: 250000, c: '#ffb52e' }, { n: 'GODLY LUCK!', at: 1e7, c: '#ff4d6d' }, { n: 'IMPOSSIBLE!!', at: 1e10, c: '#ff7ae0' },
  ];
  const tierOf = (oneIn) => { let t = 0; TIERS.forEach((x, i) => { if (oneIn >= x.at) t = i; }); return t; };
  // TFFA_ThrowMeter: thresholds & luck multipliers recovered from libil2cpp (Rate / LuckMultiplier)
  const METER = [{ n: 'WEAK', from: 0, luck: 1, c: '#cfd6e6' }, { n: 'GOOD', from: 0.45, luck: 1, c: '#7dff7d' }, { n: 'EXCELLENT', from: 0.75, luck: 1.2, c: '#4fb3ff' }, { n: 'PERFECT', from: 0.92, luck: 1.5, c: '#ffd23f' }];
  const rateOf = (v) => { let r = 0; METER.forEach((m, i) => { if (v >= m.from) r = i; }); return r; };

  // ---------------------------------------------------------------- state (S.tf)
  const T0 = { ver: 2, lvl: 1, xp: 0, bar: 0, barSel: 0, food: 0, foodSel: 0, cap: CFG.startPenCapacity, animals: [], index: {}, uid: 1, luckUntil: 0, luckFreeAt: 0, incUntil: 0, incFreeAt: 0, trainFreeAt: 0, freeAt: 0, cash: 0, mainMoney: 0, swapped: false, best: { m: 0, oneIn: 1 }, throws: 0, last: 0, tut: 0, earned: 0 };
  if (!S.tf || S.tf.ver !== 2) S.tf = JSON.parse(JSON.stringify(T0)); else S.tf = Object.assign(JSON.parse(JSON.stringify(T0)), S.tf);
  const TF = S.tf;
  // TFFA_Wallet: the original keeps a separate save profile/wallet for this mode, so swap S.money while inside
  const walletIn = () => { if (TF.swapped) return; TF.mainMoney = S.money; S.money = TF.cash; TF.swapped = true; };
  const walletOut = () => { if (!TF.swapped) return; TF.cash = S.money; S.money = TF.mainMoney; TF.swapped = false; };
  if (TF.swapped && S.mode !== 'food') walletOut();
  const power = () => CFG.startPower + CFG.powerPerLevel * (TF.lvl - 1);
  // TFFA_Rules.MaxDistance: base + scale * max(0,p)^exp
  const maxMeters = (p = power()) => CFG.baseMeters + CFG.powerMetersScale * Math.pow(Math.max(0, p), CFG.powerExponent);
  // TFFA_Rules.PowerForDistance (inverse) / LuckForPower / LuckAtDistance
  const powerForDist = (d) => { const x = d - CFG.baseMeters; return x <= 0 ? 0 : Math.pow(x / Math.max(1e-6, CFG.powerMetersScale), 1 / Math.max(1e-6, CFG.powerExponent)); };
  const luckForPower = (p) => Math.min(CFG.luckCap, 1 + CFG.luckCoef * Math.pow(Math.max(0, p), CFG.luckExp));
  const luckAtDist = (d) => { const lane = Math.max(1, M_END - 1); const pCap = Math.pow((CFG.luckCap - 1) / CFG.luckCoef, 1 / CFG.luckExp); const pl = powerForDist(lane); let p = powerForDist(d); if (pl > 1e-6) p *= pCap / pl; return luckForPower(p); };
  // TFFA_Thrower.MeterBonus / DistanceFraction / EffectivePower
  const meterBonus = (v) => Math.round(clamp(v, 0, 1) * 20);
  const distFrac = (v) => 0.6 + 0.4 * clamp(meterBonus(v) / 20, 0, 1);
  // TFFA_Rules.XpToNext: max(1, round(xpBase * max(1,growth)^max(0,lv-1)))
  const xpNext = (lv = TF.lvl) => Math.max(1, Math.round(CFG.xpBase * Math.pow(Math.max(1, CFG.xpGrowth), Math.max(0, lv - 1))));
  const boostOn = () => Date.now() < TF.luckUntil;
  const incBoostOn = () => Date.now() < TF.incUntil;
  const luckMul = () => Math.max(1, FOODS[TF.foodSel].luck) * Math.max(1, boostOn() ? CFG.luckBoostMul : 1);
  const biomeAtM = (m) => { let b = 0; BIOMES.forEach((x, i) => { if (m >= x.m0) b = i; }); return b; };
  const bEnd = (b) => (b < NB - 1 ? BIOMES[b + 1].m0 : M_END);
  const mToZ = (m) => UZ(THROW_LINE_U + clamp(m, 0, M_END)); // TFFA_Rules.LandingZFor: throwLine + distance
  // landing luck: original biome luck table (smoothly blended to the next biome); distance formula coef·d^exp (cap 48.97) used as a floor
  const luckAtM = (m) => luckAtDist(m);
  const luckAtMOld = (m) => { const b = biomeAtM(m); const f = clamp((m - BIOMES[b].m0) / (bEnd(b) - BIOMES[b].m0), 0, 1); const nx = b < NB - 1 ? BIOMES[b + 1].luck : BIOMES[b].luck * 1.05; const tab = BIOMES[b].luck * Math.pow(nx / BIOMES[b].luck, f); return Math.min(CFG.luckCap, Math.max(tab, CFG.luckCoef * Math.pow(m, CFG.luckExp))); };
  const flightSec = (m) => { const a = CFG.flightAnchors; for (let k = 1; k < a.length; k++) if (m <= a[k][0]) return lerp(a[k - 1][1], a[k][1], (m - a[k - 1][0]) / (a[k][0] - a[k - 1][0])); return a[a.length - 1][1]; };
  const anOf = (a) => ANIM[a.b][a.i];
  const incomeOf = (a) => CFG.incomeScale * anOf(a).inc * SIZES[a.s].mul * VARS[a.v].mul * (incBoostOn() ? CFG.incomeBoostMul : 1);
  const nameOf = (a) => [VARS[a.v].n, SIZES[a.s].n, anOf(a).n].filter(Boolean).join(' ');
  const sellOf = (a) => Math.floor(incomeOf(a) / (incBoostOn() ? CFG.incomeBoostMul : 1) * CFG.sellSecondsOfIncome); // TFFA_Rules.SellValue
  const oneInOf = (a) => a.oneIn || 1 / outcomeP(a.b, a.i, a.s, a.v, 1); // TFFA_Rules.OutcomeOneIn (luck at catch time)
  const equipped = () => TF.animals.filter((a) => a.eq);
  const ips = () => equipped().reduce((s, a) => s + incomeOf(a), 0);

  // TFFA_Rules.Roll (disassembled): species = cumulative pick over Weights(luck); variant & size = rarest-first trials q=min(0.5, sqrt(max(1,luck))/oneIn); income = base*incomeScale*variantMul*sizeMul; oneIn = OutcomeOneIn
  // TFFA_Rules.Weights: base_i = biome weight (forest table) or 1/(oddsStart*oddsGrowth^i); x (1 + (max(1,luck)-1) * i/(n-1))
  const weights = (b, luck) => { const n = ANIM[b].length; return ANIM[b].map((_, i) => (b === 0 ? Math.max(0, FOREST_W[i]) : 1 / (CFG.oddsStart * Math.pow(CFG.oddsGrowth, i))) * (n === 1 ? 1 : 1 + (Math.max(1, luck) - 1) * i / (n - 1))); };
  // TFFA_Rules.TrialProbability: rarest tier first, q_i = min(0.5, sqrt(max(1,luck)) / oneIn_i)
  const trialQ = (oneIn, luck) => Math.min(0.5, Math.sqrt(Math.max(1, luck)) / oneIn);
  const trialP = (k, list, luck) => { let p = 1; for (let i = list.length - 1; i >= 1; i--) { const q = trialQ(list[i].oneIn, luck); if (i === k) return p * q; p *= 1 - q; } return p; };
  const trialRoll = (list, luck) => { for (let i = list.length - 1; i >= 1; i--) if (Math.random() < trialQ(list[i].oneIn, luck)) return i; return 0; };
  // TFFA_Rules.OutcomeProbability = P(rarity) * P(variant) * P(size)
  const outcomeP = (b, i, sz, v, luck) => { const w = weights(b, luck); const sum = w.reduce((x, y) => x + y, 0); return (w[i] / sum) * trialP(v, VARS, luck) * trialP(sz, SIZES, luck); };
  // TFFA_Rules.Roll
  function roll(b, luck) {
    const w = weights(b, luck); let t = Math.random() * w.reduce((x, y) => x + y, 0); let i = 0; for (; i < w.length - 1; i++) { t -= w[i]; if (t < 0) break; }
    const s = trialRoll(SIZES, luck), v = trialRoll(VARS, luck);
    const pool = ANIM[b]; return { b, i, r: pool[i].r, s, v, oneIn: 1 / outcomeP(b, i, s, v, luck) };
  }


  // ---------------------------------------------------------------- world build
  const rx = (x) => AX + x;
  const P = (x, z) => V3(rx(x), 0, z);
  const label = (lines, x, y, z, w = 8, h = 2, pw = 480, ph = 120) => { const l = makeLabel(pw, ph); l.userData.set(lines); l.position.set(rx(x), y, z); l.scale.set(w, h, 1); world.add(l); return l; };
  function plane(x, z, w, d, c1, c2, y = 0.012) { const t = checkerStud(c1, c2, 2, 2); t.repeat.set(w / 8, d / 8); const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshLambertMaterial({ map: t })); m.rotation.x = -Math.PI / 2; m.position.set(rx(x), y, z); m.receiveShadow = true; world.add(m); return m; }
  const z0 = A.z - A.d / 2, z1 = A.z + A.d / 2;
  plane(0, (z0 + LANE0) / 2, A.w, LANE0 - z0, '#c9d6e8', '#bccadf');
  BIOMES.forEach((bi, i) => {
    const BL = bZ1(i) - bZ0(i), Z0 = bZ0(i); const zc = Z0 + BL / 2; plane(0, zc, A.w, BL, bi.g[0], bi.g[1], 0.011);
    const sign = label([{ t: bi.n, s: 64, c: '#fff' }, { t: `운 x${bi.luck} · ${mf(bi.m0)}+`, s: 36, c: '#ffe14d' }], 0, 13, Z0 + 2, 14, 3.5);
    for (const sx of [-1, 1]) { const post = box(1.2, 12, 1.2, '#3a3260', sx * (LANE_W / 2 + 2), 6, Z0 + 2); post.position.x = rx(sx * (LANE_W / 2 + 2)); world.add(post); }
    const beam = box(LANE_W + 5, 1.4, 1.4, bi.g[1], 0, 11.5, Z0 + 2); beam.position.x = rx(0); world.add(beam); sign.position.y = 14.5;
    let seed = i * 977 + 13; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let k = 0; k < Math.max(8, Math.round(BL / 6)); k++) { const sx = k % 2 ? 1 : -1; const x = sx * (LANE_W / 2 + 3 + rnd() * (A.w / 2 - LANE_W / 2 - 5)); const z = Z0 + 4 + rnd() * (BL - 8); try { const t = natureProp(bi.key, rnd); t.position.set(rx(x), 0, z); t.rotation.y = rnd() * 6.28; world.add(t); } catch (e) { /* assets missing */ } }
  });
  // distance markers
  for (let m of [10, 25, 50, 100, 250, 500, 1000, 1500]) { const z = mToZ(m); const strip = box(LANE_W, 0.08, 0.5, '#ffffff', 0, 0.06, z, { cast: false }); strip.position.x = rx(0); world.add(strip); label([{ t: `${mf(m)}`, s: 44, c: '#fff' }], -LANE_W / 2 - 2, 1.4, z, 4, 1); }
  // arena walls
  { const wt = checkerStud('#8a9ab8', '#7a8aa8', 2, 2); wt.repeat.set(A.d / 8, 2); const wm = new THREE.MeshLambertMaterial({ map: wt });
    for (const sx of [-1, 1]) { const w = new THREE.Mesh(new THREE.BoxGeometry(2, 14, A.d), wm); w.position.set(rx(sx * (A.w / 2 + 1)), 7, A.z); world.add(w); const w2 = new THREE.Mesh(new THREE.BoxGeometry(A.w + 4, 14, 2), wm); w2.position.set(rx(0), 7, A.z + sx * (A.d / 2 + 1)); world.add(w2); } }
  // throw pad (TFFA_Zone_ThrowPad)
  const PAD = P(UX(0), UZ(13.6)); // TFFA_Zone_ThrowPad
  { const g = box(6, 0.5, 6, '#ff8a1f', 0, 0.25, PAD.z); g.position.x = PAD.x; world.add(g); const g2 = box(4.2, 0.6, 4.2, '#ffd23f', 0, 0.35, PAD.z); g2.position.x = PAD.x; world.add(g2);
    label([{ t: '던지기 패드', s: 54, c: '#ffd23f' }, { t: '올라가서 E', s: 34 }], UX(0), 4.5, PAD.z + 2, 5, 1.25); }
  // player pen (TFFA_Pen)
  const PEN = { x: UX(0), z: UZ(-9.5), w: UZ(14), d: UZ(14) }; // TFFA_Pen / TFFA_Zone_Plot
  plane(PEN.x, PEN.z, PEN.w, PEN.d, '#9be36b', '#8ad25a', 0.02);
  for (const [fx, fz, w, d] of [[PEN.x, PEN.z - PEN.d / 2, PEN.w, 0.6], [PEN.x, PEN.z + PEN.d / 2, PEN.w, 0.6], [PEN.x - PEN.w / 2, PEN.z, 0.6, PEN.d], [PEN.x + PEN.w / 2, PEN.z - 6, 0.6, PEN.d - 12]]) { const f = box(w, 1.6, d, '#b8865a', 0, 0.8, fz); f.position.x = rx(fx); world.add(f); }
  const penLbl = label([{ t: '나의 우리', s: 54, c: '#7dff7d' }], PEN.x, 4.2, PEN.z - PEN.d / 2, 5, 1.25);
  const SIGN = P(UX(5.5), UZ(1.3)); // TFFA_UpgradeSign
  { const b = box(2.4, 1.8, 0.3, '#3f8cff', 0, 1.6, SIGN.z); b.position.x = SIGN.x; world.add(b); }
  const signLbl = label([{ t: '' }], UX(5.5), 3.8, SIGN.z - 0.3, 3.4, 1.2, 420, 150);
  // training area (TFFA_Zone_Training)
  // original: one TFFA_TrainSpot (bar visual follows the owned tier) + TFFA_BarUpgradeSign to buy the next bar
  const TRAIN_SPOT = P(UX(-7), UZ(4.5)), TRAIN_EXIT = P(UX(-1.5), UZ(4.5)), BAR_SIGN = P(UX(-10.2), UZ(5.5));
  const BAR_POS = BARS.map(() => TRAIN_SPOT);
  let barVis = null; const barSignLbl = label([{ t: '' }], UX(-10.2), 4, BAR_SIGN.z - 0.3, 3.4, 1.2, 420, 150);
  { const b = box(2.4, 1.8, 0.3, '#ffb52e', 0, 1.6, BAR_SIGN.z); b.position.x = BAR_SIGN.x; world.add(b); }
  function buildBar() { if (barVis) world.remove(barVis); const p = TRAIN_SPOT, c = BARS[TF.bar].c; barVis = new THREE.Group(); for (const sx of [-1, 1]) { const post = box(0.5, 6, 0.5, '#555a70', 0, 3, 0); post.position.x = sx * 2.2; barVis.add(post); } barVis.add(box(4.8, 0.45, 0.45, c, 0, 6, 0)); barVis.add(box(5, 0.3, 4, '#2a2650', 0, 0.15, 0)); barVis.position.set(p.x, 0, p.z); world.add(barVis);
    setBarSign(); }
  function setBarSign() { barSignLbl.userData.set(TF.bar + 1 < BARS.length ? [{ t: BARS[TF.bar + 1].n, s: 40, c: BARS[TF.bar + 1].c }, { t: '$' + fmt(BARS[TF.bar + 1].cost), s: 36, c: S.money >= BARS[TF.bar + 1].cost ? '#7dff7d' : '#ff8a8a' }] : [{ t: BARS[TF.bar].n, s: 40 }, { t: '최대!', s: 36, c: '#ffd23f' }]); }
  const barLbls = BARS.map(() => ({ userData: { set() {} } })); buildBar();
  label([{ t: '훈련', s: 48, c: '#ffb52e' }], UX(-7), 7.6, TRAIN_SPOT.z, 3, 1);
  // stalls
  function stall(x, z, col, t1, t2) { const p = P(x, z); const base = box(4.4, 2, 2.4, col, 0, 1, z); base.position.x = p.x; world.add(base); const roof = box(5, 0.4, 3.2, '#ffffff', 0, 4.2, z); roof.position.x = p.x; world.add(roof);
    for (const sx of [-1, 1]) { const po = box(0.3, 2.2, 0.3, '#ffffff', 0, 3.1, z + 1.1); po.position.x = p.x + sx * 2.2; world.add(po); }
    label([{ t: t1, s: 56, c: col }, { t: t2, s: 32 }], x, 5.6, z, 5, 1.25); return p; }
  const FOOD_ST = stall(UX(13.5), UZ(10.5), '#ff5a8a', '먹이 가게', '좋은 먹이 = 더 좋은 운'); // TFFA_FoodStall
  const SELL_ST = stall(UX(-25), UZ(11.5), '#35c46a', '판매소', '동물을 팔아 돈 벌기'); // TFFA_SellStall
  const SHOP_ST = V3(1e6, 0, 1e6); // original: shop is a HUD popup only
  // leaderboard (TFFA_Zone_Leaderboard)
  const LB = V3(1e6, 0, 1e6); // no TFFA_Zone_Leaderboard instance in level7 (HUD popup only)
  const lbLbl = makeLabel(16, 16); lbLbl.visible = false;
  // bot plots (TFFA_BotPlot)
  // TFFA_BotPlot_2..5 at Unity x = -17, 17, 34, -34 (z -9.5); owners Mia/Kai/Zed/Leo with tiers 1/4/3/2
  const BOTDEF = [{ n: 'Mia', tier: 1, seed: 2, x: UX(-17), z: UZ(-9.5) }, { n: 'Kai', tier: 4, seed: 5, x: UX(17), z: UZ(-9.5) }, { n: 'Zed', tier: 3, seed: 4, x: UX(34), z: UZ(-9.5) }, { n: 'Leo', tier: 2, seed: 3, x: UX(-34), z: UZ(-9.5) }];
  const BOTP = BOTDEF.map((q, i) => {
    plane(q.x, q.z, UZ(14), UZ(14), '#c8e88a', '#b6d878', 0.02); label([{ t: `${q.n}의 우리`, s: 40, c: '#fff' }, { t: `티어 ${q.tier}`, s: 28, c: '#ffe14d' }], q.x, 4.5, q.z + UZ(7), 5.5, 1.7);
    const av = makeAvatar({ model: ['e', 'b', 'l', 'k'][i], shirt: ['#3ee6b5', '#2f6bff', '#ff4d6d', '#ffd23f'][i], pants: '#22223a', hair: '#1b1b1b' }); av.g.position.set(rx(q.x), 0, q.z + UZ(5)); av.g.rotation.y = Math.PI; world.add(av.g);
    // orig TFFA_BotPlot.BuildLoadout: new System.Random(seed*7919+13) (legacy Knuth subtractive generator, reproduced exactly); b = Next(0, min(NB-1, 2*tier)+1), pet = Next(0, biome.pets.Length)
    const pets = []; const SA = new Array(56).fill(0); { let mj = 161803398 - Math.abs(q.seed * 7919 + 13), mk = 1; SA[55] = mj; for (let k = 1; k < 55; k++) { const ii = (21 * k) % 55; SA[ii] = mk; mk = mj - mk; if (mk < 0) mk += 2147483647; mj = SA[ii]; } for (let r = 1; r < 5; r++) for (let k = 1; k < 56; k++) { SA[k] -= SA[1 + ((k + 30) % 55)]; if (SA[k] < 0) SA[k] += 2147483647; } }
    let inx = 0, inxp = 21; const rnd = () => { if (++inx >= 56) inx = 1; if (++inxp >= 56) inxp = 1; let r = SA[inx] - SA[inxp]; if (r === 2147483647) r--; if (r < 0) r += 2147483647; SA[inx] = r; return r * (1 / 2147483647); };
    const cnt = Math.min(10, 2 * q.tier + 3), bMax = Math.min(NB - 1, 2 * q.tier);
    for (let k = 0; k < cnt; k++) { const b = Math.floor(rnd() * (bMax + 1)); const ii = Math.floor(rnd() * ANIM[b].length); const a = { b, i: ii, r: ANIM[b][ii].r, s: 0, v: 0 };
      pets.push({ a, pos: V3(rx(q.x - UZ(5) + (k % 4) * UZ(3.3)), 0, q.z - UZ(4.5) + Math.floor(k / 4) * UZ(4)), view: null }); }
    return { q, av, pets, shown: false };
  });

  // ---------------------------------------------------------------- pen views
  const penViews = new Map(); // uid -> {p, target, t}
  function makeAnimalView(a) { const vis = anOf(a).vis; const p = makePet({ z: vis.z, r: vis.r, p: vis.p, s: 1, m: VARS[a.v].mut }); p.ownedByLoop = true; p.g.scale.multiplyScalar(SIZES[a.s].sc); return p; }
  function refreshPen() {
    const want = new Set(equipped().map((a) => a.uid));
    for (const [uid, v] of penViews) if (!want.has(uid)) { world.remove(v.p.g); penViews.delete(uid); }
    for (const a of equipped()) if (!penViews.has(a.uid)) { const p = makeAnimalView(a); const pos = randPen(); p.g.position.copy(pos); world.add(p.g); const l = makeLabel(360, 110); l.position.y = 2.4; l.scale.set(2.6 / p.g.scale.x, 0.8 / p.g.scale.x, 1); p.g.add(l); l.userData.set([{ t: nameOf(a), s: 34, c: RAR[a.r].c }, { t: `$${fmt(incomeOf(a))}/s`, s: 30, c: '#7dff7d' }]); penViews.set(a.uid, { p, a, target: randPen(), wait: Math.random() * 3 }); }
    signLbl.userData.set(TF.cap >= CFG.maxPenCapacity ? [{ t: `우리 ${equipped().length}/${TF.cap}`, s: 44 }, { t: '최대!', s: 36, c: '#ffd23f' }] : [{ t: `우리 ${equipped().length}/${TF.cap}`, s: 44 }, { t: `확장 $${fmt(penCost())}`, s: 36, c: S.money >= penCost() ? '#7dff7d' : '#ff8a8a' }]);
  }
  const randPen = () => V3(rx(PEN.x + (Math.random() - 0.5) * (PEN.w - 5)), 0, PEN.z + (Math.random() - 0.5) * (PEN.d - 5));
  const penCost = () => Math.round(CFG.penUpgradeBase * Math.pow(CFG.penUpgradeGrowth, TF.cap - CFG.startPenCapacity));

  // ---------------------------------------------------------------- DOM UI
  const css = document.createElement('style'); css.textContent = `
  #tfHud{position:fixed;inset:0;pointer-events:none;z-index:6;display:none;font-family:"Lilita One","Jua",sans-serif;color:#fff}
  #tfHud .pill{position:absolute;background:#2a2650;border:3px solid #15102b;border-radius:16px;padding:4px 12px;box-shadow:0 4px 0 #15102b;text-shadow:0 2px 0 #15102b;font-size:19px}
  #tfTop{left:50%;transform:translateX(-50%);top:calc(170px + env(safe-area-inset-top));display:flex;gap:8px;position:absolute}
  #tfTop .pill{position:static}
  #tfLv{min-width:190px} #tfLv .xb{height:10px;border-radius:6px;background:#15102b;margin-top:2px;overflow:hidden} #tfLv .xb i{display:block;height:100%;background:linear-gradient(#7dff7d,#2fb04f)}
  #tfSide{position:absolute;left:calc(12px + env(safe-area-inset-left));top:440px;display:flex;flex-direction:column;gap:10px;pointer-events:auto}
  #tfSide .tile{--s:60px} #tfSide .tile .em{font-size:0}
  #tfMeter{position:absolute;left:50%;bottom:150px;transform:translateX(-50%);width:min(520px,80vw);display:none;pointer-events:auto;text-align:center}
  #tfMeter .tr{position:relative;height:34px;border:4px solid #15102b;border-radius:18px;overflow:hidden;background:linear-gradient(90deg,#8b8fa3 0 45%,#35c46a 45% 75%,#3f8cff 75% 92%,#ffd23f 92%)}
  #tfMeter .nd{position:absolute;top:-4px;bottom:-4px;width:8px;margin-left:-4px;background:#fff;border:2px solid #15102b;border-radius:4px}
  #tfMeter .rt{font-size:30px;text-shadow:0 3px 0 #15102b;margin-bottom:4px;height:36px}
  .tfBig{font-family:inherit;font-size:30px;color:#fff;border:4px solid #15102b;border-radius:20px;padding:10px 38px;margin-top:10px;background:linear-gradient(#ff9a3d,#ff5a3d);box-shadow:0 6px 0 #15102b;text-shadow:0 2px 0 #15102b;cursor:pointer}
  #tfTrain{position:absolute;left:50%;bottom:150px;transform:translateX(-50%);display:none;pointer-events:auto;text-align:center;width:min(460px,80vw)}
  #tfTrain .xb{height:26px;border:4px solid #15102b;border-radius:14px;background:#2a2650;overflow:hidden} #tfTrain .xb i{display:block;height:100%;background:linear-gradient(#ffe46b,#ffb52e)}
  #tfRev{position:fixed;inset:0;z-index:25;display:none;pointer-events:auto;font-family:"Lilita One","Jua",sans-serif;color:#fff;text-align:center;background:radial-gradient(transparent 30%,rgba(10,8,30,.75))}
  #tfRev .odds{position:absolute;left:0;right:0;top:12%;font-size:56px;text-shadow:0 5px 0 #15102b}
  #tfRev .tier{position:absolute;left:0;right:0;top:22%;font-size:64px;text-shadow:0 5px 0 #15102b;transition:transform .15s}
  #tfRev .card{position:absolute;left:50%;bottom:9%;transform:translateX(-50%);background:rgba(42,38,80,.92);border:4px solid #15102b;border-radius:22px;padding:14px 28px;min-width:min(480px,86vw);display:none;box-shadow:0 8px 0 #15102b}
  #tfRev .nm{font-size:40px;text-shadow:0 3px 0 #15102b} #tfRev .sub{font-size:22px;margin-top:4px;font-family:Jua,sans-serif} #tfRev .new{color:#ffe14d;font-size:28px}
  #tfRev .tap{position:absolute;left:0;right:0;bottom:3%;font-size:20px;opacity:.85}
  #tfDist{position:absolute;left:50%;top:32%;transform:translateX(-50%);font-size:52px;text-shadow:0 4px 0 #15102b;display:none}
  .tfRow{display:flex;align-items:center;gap:10px;background:#fff;border:3px solid #c9d2f0;border-radius:14px;padding:8px 10px;margin-bottom:8px}
  .tfRow .sw{width:46px;height:46px;border-radius:12px;border:3px solid #15102b;flex:none} .tfRow .gr{flex:1;min-width:0} .tfRow .nm{font-size:18px} .tfRow .ds{font-size:14px;color:#6a6890}
  .tfTabs{display:flex;gap:6px;margin-bottom:8px} .tfTabs .b{flex:1}
  .tfGrid{display:grid;grid-template-columns:repeat(5,1fr);gap:6px;margin-bottom:10px} .tfGrid div{background:#fff;border:3px solid #c9d2f0;border-radius:10px;padding:6px 2px;font-size:13px;text-align:center;min-height:44px}
  .tfLbRow{display:flex;gap:8px;padding:6px 10px;border-radius:10px;margin-bottom:4px;background:#fff;font-size:17px} .tfLbRow.me{background:#ffe46b} .tfLbRow b{width:40px} .tfLbRow span{flex:1} .tfLbRow i{font-style:normal}
  @media (max-width:900px),(max-height:520px){#tfTop{top:calc(110px + env(safe-area-inset-top))} #tfTop .pill{font-size:15px} #tfLv{min-width:140px} #tfSide{top:300px} #tfSide .tile{--s:50px} .tfBig{font-size:24px;padding:8px 26px}}`;
  document.head.appendChild(css);
  const hud = document.createElement('div'); hud.id = 'tfHud';
  hud.innerHTML = `<div id="tfTop"><div class="pill" id="tfLv"></div><div class="pill" id="tfLuck"></div><div class="pill" id="tfInc"></div></div>
  <div id="tfSide"></div>
  <div id="tfMeter"><div class="rt" id="tfRate">조준!</div><div class="tr"><div class="nd" id="tfNd"></div></div><button class="tfBig" id="tfStop">던지기!</button></div>
  <div id="tfTrain"><div style="font-size:24px;text-shadow:0 3px 0 #15102b" id="tfTrT"></div><div class="xb"><i id="tfTrX"></i></div><button class="tfBig" id="tfTrExit" style="background:linear-gradient(#8b8fa3,#5d6178)">그만하기</button></div>
  <div id="tfDist"></div>`;
  document.body.appendChild(hud);
  const rev = document.createElement('div'); rev.id = 'tfRev'; rev.innerHTML = `<div class="odds"></div><div class="tier"></div><div class="card"><div class="nm"></div><div class="sub"></div></div><div class="tap">탭해서 건너뛰기</div>`; document.body.appendChild(rev);
  const sideBtns = [['tfBAn', '동물', 'bunny', '#5fd3ff,#2a9bdc', () => openPop('an')], ['tfBFood', '먹이', 'egg', '#ff8ab8,#ff4d8a', () => openPop('food')], ['tfBIdx', '도감', 'book', '#ffd23f,#ff9a1f', () => openPop('idx')], ['tfBLb', '랭킹', 'star', '#b38bff,#7a4dff', () => openPop('lb')], ['tfBShop', '행운', 'shoe', '#7dff7d,#2fb04f', () => openPop('shop')]];
  $('tfSide') || 0;
  const side = hud.querySelector('#tfSide');
  sideBtns.forEach(([id, lb, ic, g, fn]) => { const d = document.createElement('div'); d.className = 'tile pe'; d.id = id; d.style.background = `linear-gradient(${g})`; d.innerHTML = `<span class="em">${ICONS[ic] || ''}</span><span class="lb o2">${lb}</span>`; d.onclick = () => { sfx.click(); fn(); }; side.appendChild(d); });
  // modal shell (re-uses game .modal/.panel styles so openModal/closeModals work)
  const modal = document.createElement('div'); modal.className = 'modal'; modal.id = 'mTf';
  modal.innerHTML = `<div class="panel" style="width:min(680px,95vw)"><div class="ph o" id="tfPh"><span class="em" id="tfPhI"></span><span id="tfPhT"></span><button class="x" data-close>✕</button></div><div class="pb" id="tfPb"></div><div class="pf" id="tfPf" style="padding:10px;display:flex;gap:8px;justify-content:center"></div></div>`;
  document.body.appendChild(modal); modal.querySelector('[data-close]').onclick = () => closeModals();
  modal.addEventListener('click', (e) => { if (e.target === modal) closeModals(); });
  let popKind = null, anTab = 'eq', lbTab = 0;
  function shell(title, icon, grad) { $('tfPhT').textContent = title; $('tfPhI').innerHTML = ICONS[icon] || ''; $('tfPh').style.background = `linear-gradient(${grad})`; }
  function openPop(k, opt) { popKind = k; if (opt) Object.assign(popOpt, opt); renderPop(); openModal('mTf'); }
  const popOpt = {};
  const sw = (c) => `<div class="sw" style="background:${c}"></div>`;
  function renderPop() {
    const pb = $('tfPb'), pf = $('tfPf'); pf.innerHTML = ''; let h = '';
    if (popKind === 'an' || popKind === 'sell') { // TFFA_PopupAnimals
      shell(popKind === 'sell' ? '판매소' : `내 동물 (${equipped().length}/${TF.cap})`, popKind === 'sell' ? 'cash' : 'bunny', popKind === 'sell' ? '#7dff7d,#2fb04f' : '#5fd3ff,#2a9bdc');
      const list = [...TF.animals].sort((a, b) => incomeOf(b) - incomeOf(a));
      h += `<div class="ds" style="margin-bottom:8px;font-size:15px">총 수입 <b style="color:#1f9a4f">+$${fmt(ips())}/s</b> · 우리 ${equipped().length}/${TF.cap} · 보관 ${TF.animals.length - equipped().length}</div>`;
      if (!list.length) h += '<div class="tfRow"><div class="gr"><div class="nm">아직 동물이 없어요</div><div class="ds">던지기 패드에서 먹이를 던져 동물을 잡으세요!</div></div></div>';
      list.forEach((a) => { h += `<div class="tfRow">${sw(RAR[a.r].c)}<div class="gr"><div class="nm" style="color:${a.r === 6 ? '#222' : '#22204a'}">${nameOf(a)} ${a.eq ? '<span style="color:#2fb04f">● 우리</span>' : ''}</div><div class="ds">${RAR[a.r].n} · ${BIOMES[a.b].n} · 1/${fmt(oneInOf(a))} · +$${fmt(incomeOf(a))}/s</div></div>` +
        (popKind === 'an' ? (a.eq ? `<button class="b gy" data-un="${a.uid}" style="background:#8b8fa3">빼기</button>` : `<button class="b bl" data-eq="${a.uid}">우리에</button>`) : '') + `<button class="b rd" data-sell="${a.uid}">판매 $${fmt(sellOf(a))}</button></div>`; });
      pf.innerHTML = popKind === 'an' ? '<button class="b" id="tfEqBest">최고 동물 넣기</button><button class="b or" id="tfPenUp"></button>' : '<button class="b rd" id="tfSellAll">보관 중인 동물 모두 판매</button>';
    } else if (popKind === 'food') { // TFFA_PopupFood
      shell('먹이 가게', 'egg', '#ff8ab8,#ff4d8a');
      h += '<div class="ds" style="margin-bottom:8px;font-size:15px">좋은 먹이를 던질수록 귀한 동물이 와요. 한 번 사면 계속 써요.</div>';
      FOODS.forEach((f) => { const own = TF.food >= f.k; h += `<div class="tfRow">${sw(f.c)}<div class="gr"><div class="nm">${f.n} <span style="font-size:13px;color:#8a88aa">${f.rn}</span></div><div class="ds">운 x${f.bonus.toFixed(2)}</div></div>` +
        (TF.foodSel === f.k ? '<button class="b gy" disabled>사용 중</button>' : own ? `<button class="b bl" data-fsel="${f.k}">사용</button>` : f.k === TF.food + 1 ? `<button class="b" data-fbuy="${f.k}">$${fmt(f.cost)}</button>` : '<button class="b gy" disabled>잠김</button>') + '</div>'; });
    } else if (popKind === 'idx') { // TFFA_PopupIndex
      const tot = Object.keys(TF.index).length; shell(`동물 도감 ${tot}/96`, 'book', '#ffd23f,#ff9a1f');
      BIOMES.forEach((bi, b) => { h += `<div style="font-size:18px;margin:4px 0">${bi.n} <span style="font-size:13px;color:#8a88aa">운 x${bi.luck} · ${ANIM[b].filter((x) => TF.index[b + '-' + x.i]).length}/8</span></div><div class="tfGrid" style="grid-template-columns:repeat(4,1fr)">`;
        ANIM[b].forEach((x) => { const got = TF.index[b + '-' + x.i]; h += `<div style="border-color:${got ? RAR[x.r].c : '#c9d2f0'}">${got ? x.n : '???'}<br><span style="color:${RAR[x.r].c === '#2b2b2b' ? '#555' : RAR[x.r].c};text-shadow:0 1px 0 #0003">${RAR[x.r].n}</span><br><span style="color:#8a88aa">1/${fmt(x.oneIn)} · $${fmt(x.inc)}/s</span></div>`; }); h += '</div>'; });
    } else if (popKind === 'lb') { // TFFA_FakeBoard
      shell('오늘의 랭킹', 'star', '#b38bff,#7a4dff'); const cols = ['보유 동물', '보유 돈', '가장 희귀']; // orig TabTitle: Most Animals / Top Money / Luckiest Catch
      h += `<div class="tfTabs">${cols.map((c, i) => `<button class="b ${i === lbTab ? 'bl' : 'gy'}" data-lbt="${i}" style="${i === lbTab ? '' : 'background:#8b8fa3'}">${c}</button>`).join('')}</div>`;
      const rows = board(lbTab); { const me = rows.find((r) => r.me); const sh = rows.filter((r) => !r.me).slice(0, CFG.fakeShown - (me.rank <= CFG.fakeShown ? 1 : 0)); if (me.rank <= CFG.fakeShown) sh.splice(me.rank - 1, 0, me); sh.forEach((r) => (h += `<div class="tfLbRow ${r.me ? 'me' : ''}"><b>#${r.rankTxt}</b><span>${r.name}</span><i>${r.val}</i></div>`)); }
      const me = rows.find((r) => r.me); if (me.rank > CFG.fakeShown) h += `<div style="text-align:center;color:#8a88aa">⋯</div><div class="tfLbRow me"><b>#${me.rankTxt}</b><span>${me.name}</span><i>${me.val}</i></div>`;
      h += '<div class="ds" style="text-align:center;margin-top:6px;font-size:13px">매일 자정에 초기화돼요</div>';
    } else if (popKind === 'shop') { // TFFA_Shop (LuckBoost / FreeAnimal)
      shell('행운 상점', 'shoe', '#7dff7d,#2fb04f'); const now = Date.now(); const cd = (t) => Math.max(0, t - now);
      const btn = (k, at, lab, cls) => (cd(at) > 0 ? `<button class="b gy" disabled>${tfmt(cd(at) / 1000)}</button>` : `<button class="b ${cls}" data-${k}="1">${lab}</button>`);
      h += `<div class="tfRow">${sw('#7dff7d')}<div class="gr"><div class="nm">행운 x${CFG.luckBoostMul} (${CFG.luckBoostMin}분)</div><div class="ds">${boostOn() ? '남은 시간 ' + tfmt((TF.luckUntil - now) / 1000) : '모든 던지기의 운 16배 · 30분마다 무료'}</div></div>${btn('luck', TF.luckFreeAt, '받기', '')}</div>`;
      h += `<div class="tfRow">${sw('#ffd23f')}<div class="gr"><div class="nm">무료 동물</div><div class="ds">${CFG.freeAnimalMin}분마다 최고 동물과 같은 동물 한 마리</div></div>${btn('free', TF.freeAt, '받기', 'or')}</div>`;
      h += `<div class="tfRow">${sw('#35c46a')}<div class="gr"><div class="nm">수입 x${CFG.incomeBoostMul} (${CFG.incomeBoostSec / 60}분)</div><div class="ds">${incBoostOn() ? '남은 시간 ' + tfmt((TF.incUntil - now) / 1000) : '우리 동물 수입 3배 · 15분마다 무료'}</div></div>${btn('incb', TF.incFreeAt, '받기', '')}</div>`;
      h += `<div class="tfRow">${sw('#3f8cff')}<div class="gr"><div class="nm">훈련 부스트</div><div class="ds">힘 레벨 +${CFG.trainBoostLevels} · 20분마다 무료</div></div>${btn('trb', TF.trainFreeAt, '받기', 'bl')}</div>`;
    } else if (popKind === 'off') { // TFFA_PopupOffline
      shell('오프라인 수입', 'moon', '#6a7bff,#3a4adf'); h += `<div style="text-align:center;font-size:22px;padding:14px">자리를 비운 ${tfmt(popOpt.secs)} 동안<br>동물들이 <b style="color:#1f9a4f;font-size:34px">$${fmt(popOpt.amt)}</b>을 벌었어요!</div>`;
      pf.innerHTML = '<button class="b" id="tfOffOk" style="font-size:22px;padding:10px 40px">받기</button>';
    } else if (popKind === 'neweq') { // TFFA_NewEquipmentPopup
      shell('새 장비!', 'star', '#ffd23f,#ff9a1f'); h += `<div style="text-align:center;padding:14px"><div style="width:90px;height:90px;margin:0 auto;border-radius:20px;border:4px solid #15102b;background:${popOpt.c}"></div><div style="font-size:30px;margin-top:10px">${popOpt.n}</div><div style="font-size:18px;color:#6a6890">${popOpt.d}</div></div>`;
      pf.innerHTML = '<button class="b" data-close2="1" style="font-size:22px;padding:10px 40px">좋아요!</button>';
    }
    pb.innerHTML = h;
    pb.querySelectorAll('[data-eq]').forEach((b) => (b.onclick = () => { const a = TF.animals.find((x) => x.uid === +b.dataset.eq); if (equipped().length >= TF.cap) { sfx.no(); return toast('우리가 가득 찼어요! 확장하세요', '#ff8a8a'); } a.eq = true; sfx.place(); refreshPen(); renderPop(); save(); }));
    pb.querySelectorAll('[data-un]').forEach((b) => (b.onclick = () => { const a = TF.animals.find((x) => x.uid === +b.dataset.un); a.eq = false; sfx.click(); refreshPen(); renderPop(); save(); }));
    pb.querySelectorAll('[data-sell]').forEach((b) => (b.onclick = () => { const a = TF.animals.find((x) => x.uid === +b.dataset.sell); sellAnimal(a); renderPop(); }));
    pb.querySelectorAll('[data-fsel]').forEach((b) => (b.onclick = () => { TF.foodSel = +b.dataset.fsel; sfx.click(); renderPop(); save(); }));
    pb.querySelectorAll('[data-fbuy]').forEach((b) => (b.onclick = () => { const f = FOODS[+b.dataset.fbuy]; if (S.money < f.cost) { sfx.no(); return toast('돈이 부족해요', '#ff8a8a'); } S.money -= f.cost; TF.food = f.k; TF.foodSel = f.k; sfx.buy(); if (TF.tut === 3) TF.tut = 4; save(); openPop('neweq', { n: f.n, c: f.c, d: `${f.rn} 먹이 · 운 x${f.bonus.toFixed(2)}` }); }));
    pb.querySelectorAll('[data-lbt]').forEach((b) => (b.onclick = () => { lbTab = +b.dataset.lbt; sfx.click(); renderPop(); }));
    pb.querySelectorAll('[data-luck]').forEach((b) => (b.onclick = () => { TF.luckFreeAt = Date.now() + 30 * 60e3; TF.luckUntil = Math.max(Date.now(), TF.luckUntil) + CFG.luckBoostMin * 60e3; sfx.buy(); toast(`행운 x${CFG.luckBoostMul} 발동!`, '#7dff7d'); renderPop(); save(); }));
    pb.querySelectorAll('[data-incb]').forEach((b) => (b.onclick = () => { TF.incFreeAt = Date.now() + 15 * 60e3; TF.incUntil = Math.max(Date.now(), TF.incUntil) + CFG.incomeBoostSec * 1000; sfx.buy(); toast(`수입 x${CFG.incomeBoostMul}!`, '#7dff7d'); refreshPen(); renderPop(); save(); }));
    pb.querySelectorAll('[data-trb]').forEach((b) => (b.onclick = () => { TF.trainFreeAt = Date.now() + 20 * 60e3; TF.lvl += CFG.trainBoostLevels; TF.xp = 0; sfx.levelup(); toast(`힘 레벨 +${CFG.trainBoostLevels}! 최대 거리 ${mf(maxMeters())}`, '#ffd23f'); renderPop(); save(); }));
    pb.querySelectorAll('[data-free]').forEach((b) => (b.onclick = () => { TF.freeAt = Date.now() + CFG.freeAnimalMin * 60e3; closeModals(); const best = [...TF.animals].sort((x, y) => incomeOf(y) - incomeOf(x))[0]; const a = best ? { b: best.b, i: best.i, r: best.r, s: best.s, v: best.v } : roll(0, luckMul()); catchAnimal(a, true); }));
    const eb = $('tfEqBest'); if (eb) eb.onclick = () => { equipBest(); renderPop(); };
    const pu = $('tfPenUp'); if (pu) { pu.textContent = TF.cap >= CFG.maxPenCapacity ? '우리 최대' : `우리 확장 $${fmt(penCost())}`; pu.onclick = () => { upgradePen(); renderPop(); }; }
    const sa = $('tfSellAll'); if (sa) sa.onclick = () => { const l = TF.animals.filter((a) => !a.eq); if (!l.length) return toast('보관 중인 동물이 없어요'); let t = 0; l.forEach((a) => { t += sellOf(a); TF.animals.splice(TF.animals.indexOf(a), 1); }); S.money += t; sfx.cash(); flyCoins(5); toast(`${l.length}마리 판매 +$${fmt(t)}`, '#7dff7d'); save(); renderPop(); };
    const oo = $('tfOffOk'); if (oo) oo.onclick = () => { S.money += popOpt.amt; sfx.cash(); flyCoins(6); closeModals(); save(); };
    pf.querySelectorAll('[data-close2]').forEach((b) => (b.onclick = () => closeModals()));
  }
  const tfmt = (s) => { s = Math.max(0, Math.round(s)); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60; return h ? `${h}시간 ${m}분` : m ? `${m}분 ${x}초` : `${x}초`; };
  const luckCost = () => Math.max(300, Math.round(ips() * 120));
  function sellAnimal(a) { const v = sellOf(a); TF.animals.splice(TF.animals.indexOf(a), 1); S.money += v; TF.earned += v; sfx.cash(); flyCoins(3); toast(`${nameOf(a)} 판매 +$${fmt(v)}`, '#7dff7d'); refreshPen(); save(); }
  function equipBest() { const l = [...TF.animals].sort((a, b) => incomeOf(b) - incomeOf(a)); l.forEach((a, i) => (a.eq = i < TF.cap)); sfx.place(); toast('가장 좋은 동물을 우리에 넣었어요!', '#7dff7d'); refreshPen(); save(); }
  function upgradePen() { if (TF.cap >= CFG.maxPenCapacity) return; const c = penCost(); if (S.money < c) { sfx.no(); return toast('돈이 부족해요', '#ff8a8a'); } S.money -= c; TF.cap++; sfx.levelup(); burst(V3(rx(PEN.x), 2, PEN.z), '#7dff7d', 24, 8); toast(`우리 확장! ${TF.cap}칸`, '#7dff7d'); const best = TF.animals.filter((a) => !a.eq).sort((a, b) => incomeOf(b) - incomeOf(a))[0]; if (best) best.eq = true; refreshPen(); save(); }
  // fake leaderboard, seeded per day
  function board(cat) {
    // orig TFFA_FakeBoard static name lists (.cctor): 40 prefixes x 40 suffixes, concatenated without separator
    const PRE = ['Cool', 'Dark', 'Epic', 'Fast', 'Happy', 'Lucky', 'Mega', 'Ninja', 'Pixel', 'Royal', 'Super', 'Tiny', 'Wild', 'Zen', 'Blue', 'Red', 'Gold', 'Frost', 'Storm', 'Turbo', 'Sunny', 'Mighty', 'Sneaky', 'Crazy', 'Brave', 'Cosmic', 'Fuzzy', 'Jolly', 'Spicy', 'Shadow', 'Bunny', 'Panda', 'Tiger', 'Dragon', 'Cactus', 'Mango', 'Noodle', 'Rocket', 'Pumpkin', 'Wolf'];
    const SUF = ['Gamer', 'Pro', 'King', 'Master', 'Hero', 'Boss', 'Hunter', 'Rider', 'Star', 'Legend', 'Fan', 'Kid', 'Chef', 'Farmer', 'Thrower', 'Catcher', 'Keeper', 'Tamer', 'Wizard', 'Knight', 'Builder', 'Racer', 'Ace', 'Bear', 'Fox', 'Owl', 'Cat', 'Duck', 'Shark', 'Bee', 'YT', 'XD', 'Plays', 'HD', 'Zone', 'Max', 'Fury', 'Blaze', 'Bolt', 'Rex'];
    // TFFA_FakeBoard.BuildFakes (disassembled): FNV seed(day, cat), daily growth 1+0.02*(day%30), mul*(0.9+0.2*h01), 100 log-spaced values hi->lo with ±4% jitter
    const P32 = 0x01000193, mix = (x) => { x = Math.imul(x >>> 0, P32) >>> 0; x ^= x >>> 15; x = Math.imul(x, 0x85ebca77) >>> 0; x ^= x >>> 13; x = Math.imul(x, 0xc2b2ae3d) >>> 0; return (((x & 0xffffff) ^ (x >>> 16)) >>> 0) / 16777216; };
    const dk = Math.floor(Date.now() / 86400e3); const seed = Math.imul((Math.imul((0x811c9dc5 ^ dk) >>> 0, P32) ^ cat) >>> 0, P32) >>> 0;
    const [lo, hi] = [[3, 140], [5000, 4e12], [60, 8e7]][cat]; const mul = (1 + 0.02 * (dk % 30)) * (0.9 + 0.2 * mix(seed ^ 7919)); const hiV = hi * mul, loV = lo * mul; const ratio = Math.pow(Math.max(1e-9, loV / hiV), 1 / 99);
    const vals = []; for (let i = 0; i < CFG.fakeCount; i++) { let v = hiV * Math.pow(ratio, i) * (0.96 + 0.08 * mix(seed ^ i)); if (cat === 0) { const fl = Math.floor(v), fr = v - fl; v = Math.max(1, fr === 0.5 ? (fl % 2 ? fl + 1 : fl) : Math.round(v)); } vals.push(v); } vals.sort((a, b) => b - a); // Math.Round (banker's) for cat 0; Array.Sort + Reverse
    // orig BuildFakes names: weekly seed FNV(day/7, cat); h = Hash(i+1000); PRE[h%40]+SUF[(h>>8)%40]; append ((u>>20)%90+10) when (u>>16)%3==0 or the name is a duplicate (HashSet)
    const sN = Math.imul((Math.imul((0x811c9dc5 ^ Math.floor(dk / 7)) >>> 0, P32) ^ cat) >>> 0, P32) >>> 0, used = new Set();
    const rows = vals.map((v, i) => { let x = Math.imul((sN ^ (i + 1000)) >>> 0, P32) >>> 0; x = Math.imul((x ^ (x >>> 15)) >>> 0, 0x85ebca77) >>> 0; const u = Math.imul((x ^ (x >>> 13)) >>> 0, 0xc2b2ae3d) >>> 0; const hh = (u ^ (u >>> 16)) >>> 0;
      let name = PRE[hh % PRE.length] + SUF[(hh >>> 8) % SUF.length]; if ((u >>> 16) % 3 === 0 || used.has(name)) name += String(((u >>> 20) % 90) + 10); used.add(name); return { name, v }; });
    // orig TFFA_FakeBoard.UserValue: 0 = animals owned, 1 = money (DataMoney.Current), 2 = best catch = max EstimateOneIn (Weights at luck 1: sum/w[i], x max(1, variant.oneIn); size ignored)
    const estOneIn = (a) => { const w = weights(a.b, 1); const sm = w.reduce((x, y) => x + y, 0); return (sm / w[a.i]) * (a.v > 0 ? Math.max(1, VARS[a.v].oneIn) : 1); };
    const mine = cat === 0 ? TF.animals.length : cat === 1 ? S.money : TF.animals.reduce((m, a) => Math.max(m, estOneIn(a)), 0);
    let ur = vals.findIndex((v) => v < mine); ur = ur < 0 ? 101 : ur + 1; // TFFA_FakeBoard.UserRank
    const out = rows.map((r, i) => ({ ...r, rank: i + 1 })); out.splice(Math.min(ur - 1, out.length), 0, { name: '나', v: mine, me: true, rank: ur });
    out.forEach((r, i) => { if (!r.me) r.rank = i + 1; }); // orig Compose: rows are numbered by position (user row included)
    return out.map((r) => ({ ...r, rankTxt: r.rank > 100 ? '>100' : r.rank, val: cat === 0 ? fmt(Math.round(r.v)) + '마리' : cat === 1 ? '$' + fmt(r.v) : (r.v > 0 ? '1 in ' + fmt(Math.round(r.v)) : '-') })); // orig FormatRank / FormatValue
  }

  // ---------------------------------------------------------------- throw state machine (TFFA_Thrower)
  // orig TFFA_RevealSequence.CountOdds: static double[23] (.cctor InitializeArray), log-interpolated, normalised by ln(62500)
  const REV_TAB = [2, 2, 3, 4, 5, 8, 19, 29, 44, 47, 47, 47, 50, 71, 114, 202, 390, 802, 1783, 4174, 10078, 26707, 62500];
  const countOdds = (t, oneIn) => { if (t >= 1) return oneIn; t = clamp(t, 0, 1); const n = REV_TAB.length, f = t * (n - 1), i = Math.min(Math.floor(f), n - 2); const lg = Math.log(REV_TAB[i]) + (Math.log(REV_TAB[i + 1]) - Math.log(REV_TAB[i])) * (f - i); return Math.min(oneIn, Math.floor(Math.pow(oneIn, lg / 11.042921835724492) + 1e-9)); };
  const TH = { st: 'idle', t: 0, slider: 0, dir: 1, rate: 0, meters: 0, z: 0, b: 0, luck: 1, from: V3(0, 0, 0), to: V3(0, 0, 0), dur: 1, arc: 10, proj: null, animal: null, catchD: null, ripple: null, camPos: V3(0, 0, 0), camLook: V3(0, 0, 0), revT: 0, revDur: 2, tierShown: 0, beam: null };
  function beginAim() { if (TH.st !== 'idle') return; if (TF.tut === 0) TF.tut = 1; TH.st = 'aim'; TH.t = 0; TH.slider = 0; TH.dir = 1; $('tfMeter').style.display = 'block'; $('tfRate').textContent = '타이밍을 맞춰 던지세요!'; $('tfRate').style.color = '#fff'; sfx.click(); }
  function release() {
    if (TH.st !== 'aim') return; const v = TH.slider; TH.rate = rateOf(v); const R = METER[TH.rate];
    $('tfRate').textContent = R.n + '!'; $('tfRate').style.color = R.c; sfx[TH.rate >= 3 ? 'levelup' : 'whoosh']();
    TH.meters = Math.round(Math.max(maxMeters(power() + meterBonus(v)) * distFrac(v), CFG.baseMeters * 0.25) * 10) / 10; TH.z = mToZ(Math.min(TH.meters, M_END)); TH.b = biomeAtM(TH.meters);
    // original: Land() luck = LuckAtDistance(z-line) * max(1, food.luckMul); RollLuck = landingLuck * max(1, CurrentBoostMul) * foodRollBonus(off). Meter rating is cosmetic (power += MeterBonus, distance x DistanceFraction only)
    TH.luck = luckAtM(TH.meters) * Math.max(1, FOODS[TF.foodSel].luck) * Math.max(1, boostOn() ? CFG.luckBoostMul : 1);
    TH.st = 'windup'; TH.t = 0; setTimeout(() => ($('tfMeter').style.display = 'none'), 500);
  }
  function launch() {
    const f = FOODS[TH.foodK = TF.foodSel]; TH.from.set(PAD.x + 0.6, 3.2, PAD.z + 0.6); TH.to.set(PAD.x + (Math.random() - 0.5) * 14, 0.3, Math.min(TH.z, Z_END - 4));
    TH.dur = flightSec(TH.meters); TH.arc = Math.max(2.5, Math.min(CFG.arcBase + CFG.arcPerMeter * TH.meters, CFG.arcMax) * 1.6);
    const m = box(0.9, 0.9, 0.9, f.c, 0, 0, 0); const gl = glow(f.c, 3, 0.9); m.add(gl); TH.proj = m; scene.add(m); m.position.copy(TH.from);
    TH.st = 'flight'; TH.t = 0; sfx.jump(); $('tfDist').style.display = 'block';
  }
  function land() {
    scene.remove(TH.proj); const p = TH.to.clone(); sfx.land(); burst(p.clone().setY(1), FOODS[TH.foodK].c, 22, 9); C.shake && C.shake(0.25);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.6, 1.1, 40), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false })); ring.rotation.x = -Math.PI / 2; ring.position.copy(p).setY(0.08); scene.add(ring); TH.ripple = ring;
    const food = box(0.9, 0.9, 0.9, FOODS[TH.foodK].c, p.x, 0.45, p.z); scene.add(food); TH.food = food;
    TF.throws++; if (TH.meters > TF.best.m) { TF.best.m = TH.meters; }
    // TFFA_Rules.Roll + walk-in (TFFA_PetSpawn)
    TH.catchD = roll(TH.b, TH.luck); const a = TH.catchD; const pv = makeAnimalView(a); TH.animal = pv;
    const side = Math.random() < 0.5 ? -1 : 1; TH.walkDur = lerp(CFG.petWalkMin, CFG.petWalkMax, Math.random()); TH.walkFrom = V3(p.x + side * CFG.walkStartDistance * 0.8, 0, p.z - CFG.walkStartDistance * 0.6); TH.walkTo = V3(p.x + side * 1.4, 0, p.z + 0.6); pv.g.position.copy(TH.walkFrom); scene.add(pv.g);
    TH.st = 'walk'; TH.t = 0; toast(`${mf(TH.meters)}! ${BIOMES[TH.b].n}에 떨어졌어요`, '#ffe14d');
  }
  function startReveal() {
    const a = TH.catchD; TH.oneIn = oneInOf(a); $('tfDist').style.display = 'none'; TH.st = 'reveal'; TH.t = 0; TH.tierShown = 0; TH.revDur = TH.oneIn >= TIERS[1].at ? lerp(CFG.revealMin, CFG.revealMax, clamp(Math.log10(TH.oneIn / TIERS[1].at) / 7, 0, 1)) : 1.6; TH.skip = false;
    const tc = RAR[a.r].c; const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 2.4, 60, 20, 1, true), new THREE.MeshBasicMaterial({ color: tc, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
    beam.position.copy(TH.animal.g.position).setY(30); scene.add(beam); TH.beam = beam; sfx.reveal();
    rev.style.display = 'block'; rev.querySelector('.card').style.display = 'none'; rev.querySelector('.tier').textContent = ''; rev.querySelector('.tap').textContent = '탭해서 건너뛰기'; rev.querySelector('.odds').textContent = '1 in 1';
  }
  function showResult() {
    TH.st = 'result'; const a = TH.catchD; const key = a.b + '-' + a.i; const isNew = !TF.index[key]; TF.index[key] = 1; TH.isNew = isNew;
    if (TH.oneIn > TF.best.oneIn) TF.best.oneIn = TH.oneIn; const t = tierOf(TH.oneIn);
    rev.querySelector('.odds').textContent = `1 in ${fmt(TH.oneIn)}`; rev.querySelector('.tier').textContent = TIERS[t].n; rev.querySelector('.tier').style.color = TIERS[t].c;
    const card = rev.querySelector('.card'); card.style.display = 'block'; card.style.borderColor = RAR[a.r].c;
    card.querySelector('.nm').innerHTML = `<span style="color:${RAR[a.r].c === '#2b2b2b' ? '#ddd' : RAR[a.r].c}">${nameOf(a)}</span>`;
    card.querySelector('.sub').innerHTML = `${RAR[a.r].n} · +$${fmt(incomeOf(a))}/s ${isNew ? '<span class="new">· NEW!</span>' : ''}`;
    rev.querySelector('.tap').textContent = '탭해서 계속'; sfx[t >= 3 ? 'hatch' : 'coin'](); if (t >= 1) burst(TH.animal.g.position.clone().setY(2), TIERS[t].c, 30, 10);
  }
  function finishReveal() {
    rev.style.display = 'none'; rev.style.filter = ''; scene.remove(TH.beam); TH.beam = null; if (TH.food) scene.remove(TH.food); if (TH.ripple) scene.remove(TH.ripple);
    const pos = TH.animal.g.position.clone(); scene.remove(TH.animal.g); TH.animal = null; burst(pos.setY(1), '#ffffff', 14, 6);
    catchAnimal(TH.catchD, false); TH.st = 'idle'; $('tfDist').style.display = 'none';
  }
  function catchAnimal(a, free) { // TFFA_Catch → PlaceOrStoreHeld
    const an = { ...a, uid: TF.uid++, eq: false }; TF.animals.push(an); TF.index[a.b + '-' + a.i] = 1;
    if (equipped().length < TF.cap) { an.eq = true; toast(`${nameOf(an)}을(를) 우리에 넣었어요!`, '#7dff7d'); } else { const worst = equipped().sort((x, y) => incomeOf(x) - incomeOf(y))[0]; if (worst && incomeOf(worst) < incomeOf(an)) { worst.eq = false; an.eq = true; toast(`우리가 가득 차서 ${nameOf(worst)}을(를) 보관했어요`, '#ffe14d'); } else toast('우리가 가득 찼어요! 가방에 보관했어요', '#ffe14d'); }
    if (free) toast(`무료 동물: ${nameOf(an)}!`, '#ffd23f');
    if (TF.tut <= 1) TF.tut = 2; sfx.place(); refreshPen(); save();
  }
  rev.addEventListener('pointerdown', () => { if (TH.st === 'reveal') { TH.skip = true; } else if (TH.st === 'result' && TH.t > 0.35) finishReveal(); });
  $('tfStop').onclick = () => (TH.st === 'aim' ? release() : beginAim());

  // ---------------------------------------------------------------- training (TFFA_Training)
  const TR = { on: false, bar: 0, t: 0 };
  function enterTrain(i) { if (TH.st !== 'idle') return; TR.on = true; TR.bar = i; TR.t = 0; TF.barSel = i; $('tfTrain').style.display = 'block'; sfx.click(); if (TF.tut === 2) TF.tut = 3; }
  function exitTrain() { TR.on = false; $('tfTrain').style.display = 'none'; player.pos.copy(TRAIN_EXIT); save(); }
  $('tfTrExit').onclick = exitTrain;
  function rep() {
    const g = BARS[TR.bar].xp * CFG.xpPerRep; TF.xp += g; player.vy = 7; player.y += 0.01; sfx.train();
    C.popup(`+${g} XP`, V3(player.pos.x, 4.5, player.pos.z), '#7dff7d', 0.7);
    let ups = 0; while (TF.xp >= xpNext() && ups < CFG.maxLevelsPerRep) { TF.xp -= xpNext(); TF.lvl++; ups++; }
    if (ups) { sfx.levelup(); burst(V3(player.pos.x, 3, player.pos.z), '#ffd23f', 20, 8); toast(`힘 레벨 ${TF.lvl}! 최대 거리 ${mf(Math.round(maxMeters()))}`, '#ffd23f'); }
  }

  // ---------------------------------------------------------------- offline (TFFA_PopupOffline)
  function offlineCheck() {
    if (!TF.last) return; const secs = clamp((Date.now() - TF.last) / 1000, 0, CFG.offlineMaxSeconds); if (secs < CFG.offlineMinSeconds) return;
    const amt = Math.round(ips() * secs * CFG.offlineEfficiency); if (amt <= 0) return; setTimeout(() => openPop('off', { secs, amt }), 600);
  }

  // ---------------------------------------------------------------- per-frame
  let incT = 0, popT = 0, uiT = 0, wasOn = false;
  const showHud = (on) => { hud.style.display = on ? 'block' : 'none'; if (!on) { rev.style.display = 'none'; } };
  setInterval(() => { const on = S.mode === 'food'; if (!on && wasOn) { walletOut(); save(); showHud(false); if (TH.st !== 'idle') resetThrow(); if (TR.on) exitTrain(); TF.last = Date.now(); } wasOn = on; }, 250);
  function resetThrow() { [TH.proj, TH.food, TH.ripple, TH.beam].forEach((o) => o && scene.remove(o)); if (TH.animal) scene.remove(TH.animal.g); TH.animal = null; TH.beam = null; TH.st = 'idle'; $('tfMeter').style.display = 'none'; $('tfDist').style.display = 'none'; rev.style.display = 'none'; }
  const GOALS = ['던지기 패드에 올라가 먹이를 던져보세요!', '타이밍을 맞춰 던지면 더 멀리, 더 행운!', '훈련장 철봉에서 힘을 키우세요', '먹이 가게에서 더 좋은 먹이를 사세요', ''];

  const api = {
    owns: (m) => m === 'food',
    isArena() { return S.mode === 'food'; },
    bounds() { return { x0: A.x - A.w / 2 + 1, x1: A.x + A.w / 2 - 1, z0: A.z - A.d / 2 + 1, z1: A.z + A.d / 2 - 1 }; },
    ground() { return 0; }, blocked() { return false; },
    jumpVel() { return 15; }, extraJumps() { return 0; },
    hideHud: () => true,
    enter() {
      walletIn(); player.pos.set(rx(UX(0)), 0, UZ(5)); // TFFA_PlayerSpawn player.y = 0; player.vy = 0; player.yaw = 0; if (cam) cam.yaw = 0;
      ribbon('먹이 던지기', '먹이를 멀리 던져 귀한 동물을 잡으세요!', '#2fb04f'); showHud(true); wasOn = true; refreshPen(); offlineCheck(); TF.last = Date.now();
    },
    goal() { if (TH.st !== 'idle') return ''; if (TR.on) return ''; return GOALS[Math.min(TF.tut, 4)]; },
    drop() { if (TR.on) { exitTrain(); return true; } return false; },
    near: null,
    action() { if (TH.st === 'aim') return release(); const n = api.near; if (n && n.fn) n.fn(); },
    onSlap() {},
    camera() {
      if (TH.st === 'idle' || TH.st === 'aim' || TH.st === 'windup') { if (TH.st === 'idle') return null; return { pos: V3(PAD.x - 3, 7, PAD.z - 11), look: V3(PAD.x, 3, PAD.z + 30), fov: 62 }; }
      if (TH.st === 'flight') return { pos: TH.camPos, look: TH.camLook, fov: 72 };
      return { pos: TH.camPos, look: TH.camLook, fov: 55 };
    },
    update(dt, T) {
      if (hud.style.display !== 'block') showHud(true);
      const now = Date.now(); TF.last = now;
      // income (TFFA_Income)
      incT += dt; popT += dt; if (incT >= CFG.incomeTick) { const g = ips() * Math.min(incT, 1); /* TFFA_Income.Update */ S.money += g; TF.earned += g; incT = 0; }
      if (popT >= CFG.popupSeconds) { popT = 0; let k = 0; for (const v of penViews.values()) { if (k++ > 8) break; if (Math.abs(player.pos.x - v.p.g.position.x) < 60 && Math.abs(player.pos.z - v.p.g.position.z) < 70) popup(`+$${fmt(incomeOf(v.a) * CFG.popupSeconds)}`, v.p.g.position.clone().setY(3.2), '#7dff7d', 0.6); } }
      // pen animals wander
      let i = 0; for (const v of penViews.values()) { const g = v.p.g; let mv = 0; if (v.wait > 0) v.wait -= dt; else { const dx = v.target.x - g.position.x, dz = v.target.z - g.position.z, d = Math.hypot(dx, dz); if (d < 0.3) { v.target = randPen(); v.wait = 1 + Math.random() * 4; } else { const s = Math.min(d, 2 * dt); g.position.x += (dx / d) * s; g.position.z += (dz / d) * s; g.rotation.y = Math.atan2(dx, dz); mv = 1; } } animatePet(v.p, T, i++, mv); }
      // bot plots shown when near (SHOW_DISTANCE)
      BOTP.forEach((bp, k) => { const near = Math.hypot(player.pos.x - rx(bp.q.x), player.pos.z - bp.q.z) < CFG.botShowDistance; if (near !== bp.shown) { bp.shown = near; bp.pets.forEach((pp) => { if (near) { pp.view = makeAnimalView(pp.a); pp.view.g.position.copy(pp.pos); world.add(pp.view.g); } else if (pp.view) { world.remove(pp.view.g); pp.view = null; } }); }
        if (near) bp.pets.forEach((pp, j) => pp.view && animatePet(pp.view, T, j + k * 5, 0)); animateAvatar(bp.av, T * 2, 0, false, true, 0); });
      // world labels
      uiT -= dt; if (uiT <= 0) { uiT = 0.3; refreshPenSign();
        setBarSign();
        const rows = board(0); const me = rows.find((r) => r.me); lbLbl.userData.set([{ t: '보유 동물', s: 40, c: '#ffd23f' }, ...rows.slice(0, 5).map((r) => ({ t: `${r.rank}. ${r.name}  ${r.val}`, s: 28, c: r.me ? '#7dff7d' : '#fff' })), { t: `나: #${me.rank}  ${me.val}`, s: 30, c: '#7dff7d' }]);
        // HUD
        $('tfLv').innerHTML = `힘 Lv.${TF.lvl} · ${mf(Math.round(maxMeters()))}<div class="xb"><i style="width:${Math.min(100, (TF.xp / xpNext()) * 100)}%"></i></div>`;
        const lm = luckMul(); $('tfLuck').innerHTML = `🍀 운 x${lm.toFixed(2)}${boostOn() ? ` <span style="color:#7dff7d">(x${CFG.luckBoostMul} ${tfmt((TF.luckUntil - now) / 1000)})</span>` : ''}<div style="font-size:13px;color:#ffd6f0">${FOODS[TF.foodSel].n}</div>`;
        $('tfInc').innerHTML = `+$${fmt(ips())}/s${incBoostOn() ? ' <span style="color:#7dff7d">x3</span>' : ''}<div style="font-size:13px;color:#cfd6ff">우리 ${equipped().length}/${TF.cap}</div>`;
        if (TR.on) $('tfTrT').textContent = `${BARS[TR.bar].n} · 힘 Lv.${TF.lvl} · ${fmt(Math.floor(TF.xp))}/${fmt(xpNext())} XP · 힘 ${fmt(power())}`;
      }
      // proximity interactions
      api.near = null;
      if (TR.on) { player.pos.set(BAR_POS[TR.bar].x, player.pos.y, BAR_POS[TR.bar].z); player.yaw = Math.PI; TR.t += dt; $('tfTrX').style.width = Math.min(100, (TR.t / CFG.repSeconds) * 100) + '%'; if (TR.t >= Math.max(0.1, CFG.repSeconds)) { TR.t = 0; rep(); } api.near = { label: '그만', icon: 'jump', fn: exitTrain }; }
      else if (TH.st === 'idle') {
        const d = (p) => Math.hypot(player.pos.x - p.x, player.pos.z - p.z);
        if (d(PAD) < 3) api.near = { label: '던지기', icon: 'hand', fn: () => { player.pos.set(PAD.x, 0, PAD.z); beginAim(); } };
        else if (d(FOOD_ST) < 3.5) api.near = { label: '먹이', icon: 'egg', fn: () => openPop('food') };
        else if (d(SELL_ST) < 3.5) api.near = { label: '판매', icon: 'cash', fn: () => openPop('sell') };
        else if (d(SHOP_ST) < 6) api.near = { label: '상점', icon: 'shop', fn: () => openPop('shop') };
        else if (d(LB) < 8) api.near = { label: '랭킹', icon: 'star', fn: () => openPop('lb') };
        else if (d(SIGN) < 2.5) api.near = { label: '확장', icon: 'star', fn: upgradePen };
        else if (Math.abs(player.pos.x - rx(PEN.x)) < PEN.w / 2 && Math.abs(player.pos.z - PEN.z) < PEN.d / 2) api.near = { label: '동물', icon: 'bunny', fn: () => openPop('an') };
        else if (d(TRAIN_SPOT) < 3) api.near = { label: '훈련', icon: 'jump', fn: () => enterTrain(TF.bar) };
        else if (d(BAR_SIGN) < 3.2 && TF.bar + 1 < BARS.length) api.near = { label: `$${fmt(BARS[TF.bar + 1].cost)}`, icon: 'cash', fn: () => { const k = TF.bar + 1; if (S.money < BARS[k].cost) { sfx.no(); return toast('돈이 부족해요', '#ff8a8a'); } S.money -= BARS[k].cost; TF.bar = k; TF.barSel = k; buildBar(); sfx.buy(); toast(`${BARS[k].n} 철봉 구입! 1회 XP ${fmt(BARS[k].xp)}`, '#ffb52e'); save(); } };
      }
      // throw states
      if (TH.st !== 'idle') { player.pos.set(PAD.x, 0, PAD.z); player.yaw = 0; TH.t += dt; }
      { const busy = TH.st !== 'idle' && TH.st !== 'aim'; $('tfTop').style.visibility = busy ? 'hidden' : ''; side.style.visibility = busy || TR.on ? 'hidden' : ''; }
      if (TH.st === 'aim') { TH.slider += TH.dir * dt / CFG.sweepSeconds; if (TH.slider >= 1) { TH.slider = 1; TH.dir = -1; } if (TH.slider <= 0) { TH.slider = 0; TH.dir = 1; } $('tfNd').style.left = TH.slider * 100 + '%'; $('tfStop').textContent = '멈추기!'; api.near = { label: '멈추기', icon: 'hand', fn: release }; }
      else $('tfStop').textContent = '던지기!';
      if (TH.st === 'windup' && TH.t > 0.45) launch();
      if (TH.st === 'flight') {
        const u = clamp(TH.t / TH.dur, 0, 1); const p = TH.proj.position; p.lerpVectors(TH.from, TH.to, u); p.y = lerp(TH.from.y, TH.to.y, u) + Math.sin(u * Math.PI) * TH.arc; TH.proj.rotation.x += dt * 9; TH.proj.rotation.z += dt * 6;
        TH.camPos.set(p.x - 2, p.y + 5 + TH.arc * 0.1, p.z - 16); TH.camLook.copy(p);
        const curM = Math.round(TH.meters * u); $('tfDist').textContent = `${mf(curM)} · ${BIOMES[biomeAtM(curM)].n}`;
        if (u >= 1) land();
      }
      if (TH.st === 'walk' || TH.st === 'reveal' || TH.st === 'result') {
        if (TH.ripple) { const s = 1 + Math.min(TH.t, 1.2) * 9; TH.ripple.scale.setScalar(s); TH.ripple.material.opacity = Math.max(0, 0.9 - TH.t * 0.7); }
        const g = TH.animal.g;
        if (TH.st === 'walk') { const u = clamp(TH.t / TH.walkDur, 0, 1); g.position.lerpVectors(TH.walkFrom, TH.walkTo, u); g.rotation.y = Math.atan2(TH.walkTo.x - TH.walkFrom.x, TH.walkTo.z - TH.walkFrom.z); animatePet(TH.animal, T, 0, 1);
          TH.camPos.set(g.position.x + (TH.walkTo.x > TH.walkFrom.x ? -1 : 1) * 3, 4.5, g.position.z + 11); TH.camLook.set(g.position.x, 1.5, g.position.z); if (u >= 1) startReveal(); }
        else { g.rotation.y += dt * 0.8; animatePet(TH.animal, T, 0, 0); const sc = g.scale.x; TH.camPos.set(g.position.x, 2.4 + sc * 1.2, g.position.z + 5 + sc * 2.2); TH.camLook.set(g.position.x, 1 + sc * 0.6, g.position.z); if (TH.beam) TH.beam.rotation.y += dt; }
        if (TH.st === 'reveal') { // TFFA_RevealSequence.CountOdds + OnTierUp
          if (TH.skip) TH.t += dt * (CFG.skipSpeed - 1); const u = clamp(TH.t / TH.revDur, 0, 1); const cur = countOdds(u, TH.oneIn); // orig TFFA_RevealSequence.CountOdds (exact table)
          rev.querySelector('.odds').textContent = `1 in ${fmt(cur)}`; const t = tierOf(cur);
          if (t > TH.tierShown) { TH.tierShown = t; const el = rev.querySelector('.tier'); el.textContent = TIERS[t].n; el.style.color = TIERS[t].c; el.style.transform = 'scale(1.35)'; setTimeout(() => (el.style.transform = ''), 160); sfx.coin(); burst(g.position.clone().setY(2), TIERS[t].c, 12 + t * 4, 7); }
          if (TH.tierShown >= 5) rev.style.filter = `hue-rotate(${(TH.t * CFG.rainbowCps * 360) % 360}deg)`;
          if (u >= 1) { TH.t = 0; rev.style.filter = TH.tierShown >= 5 ? rev.style.filter : ''; showResult(); }
        }
      }
    },
  };
  function refreshPenSign() { signLbl.userData.set(TF.cap >= CFG.maxPenCapacity ? [{ t: `우리 ${equipped().length}/${TF.cap}`, s: 44 }, { t: '최대!', s: 36, c: '#ffd23f' }] : [{ t: `우리 ${equipped().length}/${TF.cap}`, s: 44 }, { t: `확장 $${fmt(penCost())}`, s: 36, c: S.money >= penCost() ? '#7dff7d' : '#ff8a8a' }]); }
  refreshPen();
  return api;
}
