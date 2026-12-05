// Demo visitors: fake ants in room 1 so the 객장 looks alive. They walk the aisles, sit on the benches, visit the
// 편의점, wear things, show 평단 chips, play emotes, scratch tickets, pick in the 예측 and talk like a stock floor.
// DEMO_VISITORS=0 turns them off. They count as people (the room makes way for real ones when it is full).
import { Peer, rooms, applyState, emote, say, lotShow, demoVote, predNow, sayHooks } from './rooms.mjs';
import { ADJ, NOUN, BODY_N, LOOKS, ITEMS, SEATS, ROOM, SHOP_FRONT, randHex, r2, clamp, PRED_STOCKS, LOTTO_PCT } from './shared.mjs';
import { boardPrice, pctOf } from './prices.mjs';

const N = Math.max(0, Math.min(90, parseInt(process.env.DEMO_VISITORS ?? '36', 10) || 0));
const STEP_MS = 150;
const rnd = (a, b) => a + Math.random() * (b - a);
const pickOne = a => a[(Math.random() * a.length) | 0];
const chance = p => Math.random() < p;

// ---- walking: the bean bags are in the way, so walks go round them: along the gaps between the curved rows and out
// along the lanes (the aisles from the curve's centre), round the ends of the rows to the walkway under the screens,
// and through the straight back rows by their aisles ----
import { ROW_R, ROW_PHI, AISLE_PHI, BACK_ROWS, BACK_AISLES, ARC, arcPt, phiOf, clampRoom, pushOut } from '../public/js/lounge.js';
import { STUDIO_SEATS as ALL_STUDIO_SEATS, STUDIO_OPEN, regionOf, MAIN_DOOR, STUDIO_DOOR } from '../public/js/studio.js';
const STUDIO_SEATS = STUDIO_OPEN ? ALL_STUDIO_SEATS : [];   // (the 시황룸 is 준비중: nobody goes in)
const studioTaken = new Set();
// a walk that may cross into the 시황룸: main-room part along the aisles, then the corridor
function routeAny(a, b){
  const ra = regionOf(a.x, a.z) === 'main', rb = regionOf(b.x, b.z) === 'main';
  if (ra && rb) return route(a, b);
  if (!ra && !rb) return [{ x: b.x, z: b.z }];
  if (ra) return [...route(a, MAIN_DOOR), STUDIO_DOOR, { x: b.x, z: b.z }];
  return [STUDIO_DOOR, MAIN_DOOR, ...route(MAIN_DOOR, b)];
}
// the straight back rows (as the old lounge): along the gaps between rows and the middle aisles
const GAPS = [BACK_ROWS[0] - 0.95, ...BACK_ROWS.slice(1).map((z, i) => (z + BACK_ROWS[i]) / 2), BACK_ROWS[BACK_ROWS.length - 1] + 0.95];
const MID_AISLES = BACK_AISLES.slice(1, -1);
const BENCH_Z0 = BACK_ROWS[0] - 0.7, BENCH_Z1 = BACK_ROWS[BACK_ROWS.length - 1] + 0.7;
const nearestGap = z => GAPS.reduce((a, g) => (Math.abs(g - z) < Math.abs(a - z) ? g : a), GAPS[0]);
function routeBack(a, b){
  const inA = a.z > BENCH_Z0 && a.z < BENCH_Z1, inB = b.z > BENCH_Z0 && b.z < BENCH_Z1;
  const sameSide = (a.z >= BENCH_Z1 && b.z >= BENCH_Z1) || (a.z <= BENCH_Z0 && b.z <= BENCH_Z0);
  if (!inA && !inB && sameSide) return [{ x: b.x, z: b.z }];
  const la = inA ? nearestGap(a.z) : a.z, lb = inB ? nearestGap(b.z) : b.z;
  const ax = MID_AISLES.reduce((best, x) => (Math.abs(a.x - x) + Math.abs(x - b.x) < Math.abs(a.x - best) + Math.abs(best - b.x) ? x : best), MID_AISLES[0]);
  const pts = [];
  if (inA) pts.push({ x: a.x, z: la });
  if (inA && inB && la === lb) pts.push({ x: b.x, z: lb });
  else pts.push({ x: ax, z: la }, { x: ax, z: lb }, { x: b.x, z: lb });
  pts.push({ x: b.x, z: b.z });
  return pts;
}
// the curved rows, in polar terms round ARC's centre
const RIN = ROW_R[ROW_R.length - 1] - 0.95, ROUT = ROW_R[0] + 0.95, FR = ROUT + 1.0, EDGE = ROW_PHI + 0.16;
const RINGS = [ROUT, ...ROW_R.slice(1).map((r, i) => (r + ROW_R[i]) / 2), RIN];
const LANES = [...AISLE_PHI, -EDGE, EDGE];
const pol = p => ({ r: Math.hypot(p.x - ARC.cx, p.z - ARC.cz), a: phiOf(p.x, p.z) });
const nearestRing = r => RINGS.reduce((a, g) => (Math.abs(g - r) < Math.abs(a - r) ? g : a), RINGS[0]);
const laneFor = (a0, a1) => LANES.reduce((best, l) => (Math.abs(a0 - l) + Math.abs(l - a1) < Math.abs(a0 - best) + Math.abs(best - a1) ? l : best), LANES[0]);
const arcPts = (r, a0, a1) => { const n = Math.max(1, Math.ceil(Math.abs(a1 - a0) * r / 1.2)); return Array.from({ length: n }, (_, i) => arcPt(a0 + (a1 - a0) * (i + 1) / n, r)); };
const HUB_IN = arcPt(0, RIN - 0.3), HUB_BACK = { x: ARC.cx, z: ARC.cz - 0.45 };   // out of the rows backwards: the centre lane
const SIDE = s => arcPt(s * 1.4, 12);                                              // round the rows' ends
function zoneOf(p){
  const q = pol(p);
  if (p.z < ARC.cz + 0.3 && q.r > RIN - 0.05 && q.r < ROUT + 0.05 && Math.abs(q.a) < EDGE) return 'seats';
  return p.z < ARC.cz && q.r >= ROUT ? 'front' : 'back';
}
// between two points outside the curved rows
function between(p, q){
  const zp = zoneOf(p), zq = zoneOf(q);
  if (zp === 'front' && zq === 'front'){ const a0 = pol(p).a, a1 = pol(q).a; return [arcPt(a0, FR), ...arcPts(FR, a0, a1), q]; }
  if (zp !== 'front' && zq !== 'front') return routeBack(p, q);
  const f = zp === 'front' ? p : q, s = pol(f).a >= 0 ? 1 : -1, edge = s * (EDGE + 0.12);
  const frontLeg = [arcPt(pol(f).a, FR), ...arcPts(FR, pol(f).a, edge)];
  if (zp === 'front') return [...frontLeg, SIDE(s), ...routeBack(SIDE(s), q)];
  return [...routeBack(p, SIDE(s)), ...frontLeg.slice().reverse(), q];
}
function route(a, b){
  const qa = pol(a), qb = pol(b), za = zoneOf(a), zb = zoneOf(b);
  if (za === 'seats' && zb === 'seats'){
    const ra = nearestRing(qa.r), rb = nearestRing(qb.r);
    if (ra === rb) return [arcPt(qa.a, ra), ...arcPts(ra, qa.a, qb.a), b];
    const lane = laneFor(qa.a, qb.a);
    return [arcPt(qa.a, ra), ...arcPts(ra, qa.a, lane), arcPt(lane, rb), ...arcPts(rb, lane, qb.a), { x: b.x, z: b.z }];
  }
  const pts = [];
  let from = a;
  if (za === 'seats'){
    const ring = nearestRing(qa.r), front = zb === 'front', lane = front ? laneFor(qa.a, qb.a) : 0;
    pts.push(arcPt(qa.a, ring), ...arcPts(ring, qa.a, lane), arcPt(lane, front ? ROUT + 0.3 : RIN - 0.3));
    if (!front) pts.push(HUB_BACK);
    from = pts[pts.length - 1];
  }
  let tail = [{ x: b.x, z: b.z }], to = tail[0];
  if (zb === 'seats'){
    const ring = nearestRing(qb.r), front = za === 'front', lane = front ? laneFor(qa.a, qb.a) : 0;
    tail = [arcPt(lane, front ? ROUT + 0.3 : RIN - 0.3), arcPt(lane, ring), ...arcPts(ring, lane, qb.a), { x: b.x, z: b.z }];
    if (!front) tail.unshift(HUB_BACK);
    to = tail[0];
  }
  pts.push(...between(from, to).slice(0, -1), ...tail);
  return pts.filter((p, i) => i === 0 || Math.hypot(p.x - pts[i - 1].x, p.z - pts[i - 1].z) > 0.02);
}
const STAND = [
  () => ({ x: rnd(-22, 19), z: rnd(5.6, 10.2), r: Math.PI + rnd(-0.6, 0.6) }),                       // behind the lounge
  () => { const a = pickOne([-1, 1]) * rnd(0.4, 1.0), p = arcPt(a, rnd(19.2, 21.8));    // under the side screens (not on the newsroom's set)
    return { ...p, r: Math.PI - a + rnd(-0.3, 0.3) }; },
  () => { const a = pickOne(AISLE_PHI), p = arcPt(a, rnd(RIN + 0.4, ROUT - 0.4)); return { ...p, r: Math.PI - a + rnd(-0.6, 0.6) }; },   // the lanes
];

// ---- talk ----
const won = v => Math.round(v).toLocaleString('ko-KR');
const GENERAL = [
  '오늘도 출근 완료', '물타기 할까 말까', '평단 언제 오냐', '존버는 승리한다', '다들 점심 뭐 드셨어요', '커피 한잔 하고 올게요',
  '차트 보니까 머리 아프다', '이번엔 진짜 바닥 같은데', '추매 각인가', '장투 갑니다', '외인 매수 좀 들어와라', '기관 형님들 살살요',
  '반도체 가즈아', '거래량 좀 터지네', '그냥 묻어두고 잊자', '익절은 언제나 옳다', '아 어제 팔걸', '아 어제 살걸', '이 정도면 선방이지',
  '멘탈 잡자 다들', '개미는 오늘도 버틴다', '횡보 지겹다', '변동성 장난 아니네', '전광판 보는 맛에 옴', '여기 분위기 좋네요',
  '안녕하세요 처음 와봐요', '다들 수익 나세요?', '저는 아직 파란불', '빨간불 보고 싶다', 'SOXL 3배는 무섭다', '분할매수가 답이다',
  '현금도 종목이다', '뇌동매매 금지', '오늘은 관망합니다', '물린 사람 손', '저요 ㅋㅋ', 'ㅋㅋㅋㅋ', '버티면 된다', 'HBM 얘기 또 나오네',
  '메모리 사이클 믿는다', '다음 예측 뭐 찍으세요', '예측 맞히면 도토리 줌', '편의점 랜턴 귀엽네', '왕관 산 사람 부럽다', '응원봉 흔들어',
  '앉아서 보니 편하다', '야식 땡긴다', '손절 라인 정해두세요', '실적 시즌 다가온다', '뉴스 보고 사면 늦음', '오늘 단타 두 번 털림',
  '배당이나 받자', '하닉 사길 잘했다', '삼전은 국민주지', '레버리지는 조심', '물타다 수영장 됨', '수수료만 내는 중', '그래도 우상향 믿음',
  '이 맛에 주식하지', '조용히 줍줍', '파란불도 지나간다', '도토리 모아서 망토 살 거임', '저 방금 티켓 꽝', '존버 피켓 들고 왔어요',
];
// (도토리 · 예측 · 편의점 are switched off on the page for now: the demo ants don't bring them up. FEATURES_ON=koru,game brings
// that talk back with them)
const ON = new Set((process.env.FEATURES_ON || '').split(',').map(v => v.trim()));
const OFF_TALK = [!ON.has('game') && /예측/, !ON.has('koru') && /도토리|티켓|편의점|왕관|망토|랜턴/].filter(Boolean);
for (let i = GENERAL.length - 1; i >= 0; i--) if (OFF_TALK.some(re => re.test(GENERAL[i]))) GENERAL.splice(i, 1);
const REPLIES = ['ㅇㅈ', 'ㄹㅇ', '맞아요', 'ㅋㅋㅋ 저도요', '인정합니다', '그니까요', '저도 그 생각', '화이팅입니다', 'ㅎㅎ 반가워요', '오 좋네요', '버텨봅시다'];
const GREET = ['어서오세요', '반가워요 개미님', '환영합니다 ㅎㅎ', '오 새로 오셨네'];
function kstParts(){ const d = new Date(Date.now() + 9 * 3600000); return { h: d.getUTCHours(), m: d.getUTCMinutes(), wd: d.getUTCDay() }; }
function lineNow(){
  const { h, m, wd } = kstParts(), weekend = wd === 0 || wd === 6;
  const krxOpen = !weekend && (h > 9 || h === 9) && (h < 15 || (h === 15 && m < 30));
  const pool = [];
  const sm = boardPrice('SMSN'), hy = boardPrice('SKHX'), sx = boardPrice('SOXL');
  const ps = pctOf('SMSN'), ph = pctOf('SKHX'), px = pctOf('SOXL');
  if (sm){
    pool.push('삼전 ' + won(sm) + '원 보고 있음', '삼전 ' + won(sm) + '이면 살만한가');
    if (ps != null){
      if (ps > 1) pool.push('삼전 불타네', '삼전 +' + ps.toFixed(1) + '% 가즈아', '빨간불 좋다');
      else if (ps < -1) pool.push('삼전 왜 이래요 ㅠ', '삼전 ' + ps.toFixed(1) + '% 아프다', '파란불 무섭다');
      else pool.push('삼전 오늘 잠잠하네', '삼전 보합권이네');
    }
  }
  if (hy){
    pool.push('하닉 ' + won(hy) + '원이네', '하닉 지금 들어가도 되나');
    if (ph != null){
      if (ph > 1) pool.push('하닉 기세 미쳤다', '하닉 +' + ph.toFixed(1) + '% 실화냐');
      else if (ph < -1) pool.push('하닉 조정 오는 건가', '하닉 물렸다 ㅠㅠ');
    }
  }
  if (sx){
    pool.push('SOXL $' + sx.toFixed(2) + ' 가보자');
    if (px != null && Math.abs(px) > 2) pool.push(px > 0 ? 'SOXL 3배 맛 좋다' : 'SOXL 3배로 맞으니 아프네');
  }
  if (weekend) pool.push('주말에도 전광판 보러 옴', '월요일 장 어떨까요', '주말엔 쉬어야 하는데');
  else if (krxOpen) pool.push('장중엔 집중', '점심장 조용하네', '마감까지 버티자');
  else if (h >= 22 || h < 6) pool.push('미장 보러 왔어요', '새벽에도 사람 많네', '야간선물 어때요');
  else pool.push('장 끝나고 한숨 돌림', '내일 장 기대된다', '퇴근하고 또 왔어요');
  const p = predNow();
  if (ON.has('game') && p && Date.now() < p.until) pool.push('예측 열렸다 빨리 찍어요', '이번 판 오른다에 걸었음', '저는 내린다 찍음');
  // mostly the general lines, a price line now and then; nothing said again within the last 16 lines
  for (let i = 0; i < 12; i++){
    const t = chance(0.4) && pool.length ? pickOne(pool) : pickOne(GENERAL);
    if (!recent.includes(t) || i === 11){ recent.push(t); if (recent.length > 16) recent.shift(); return t; }
  }
}
const recent = [];

// ---- the ants ----
const CHEAP_HAND = ITEMS.filter(it => it.slot === 'g');
const BACK = ITEMS.filter(it => it.slot === 'b'), NECK = ITEMS.filter(it => it.slot === 'k'), HEAD = ITEMS.filter(it => it.slot === 'w');
const weighted = list => { const w = list.map(it => 1 / Math.sqrt(it.price)), sum = w.reduce((a, b) => a + b, 0); let r = Math.random() * sum; for (let i = 0; i < list.length; i++){ r -= w[i]; if (r <= 0) return list[i]; } return list[0]; };

class Ant {
  constructor(room, at){
    this.room = room;
    const donor = chance(0.07);
    const wear = { g: 0, b: 0, k: 0, w: 0 };
    if (chance(0.45)) wear.g = weighted(CHEAP_HAND).id;
    if (chance(0.14)) wear.b = weighted(BACK).id;
    if (chance(0.14)) wear.k = weighted(NECK).id;
    if (!donor && chance(0.14)) wear.w = weighted(HEAD).id;
    let items = 0;
    for (const f of ['g', 'b', 'k', 'w']) if (wear[f]) items |= 1 << wear[f];
    this.peer = new Peer({ id: 'd' + randHex(10), demo: true, sk: randHex(12), items, donor });
    this.peer.onKick = () => this.leave(true);
    this.wear = wear;
    this.name = freeName(room);
    this.color = (Math.random() * BODY_N) | 0;
    this.look = LOOKS[(Math.random() * LOOKS.length) | 0];
    this.avg = chance(0.4) ? makeAvg() : null;
    this.x = at.x; this.z = at.z; this.r = at.r ?? Math.PI; this.sitting = false; this.seat = -1;
    this.path = []; this.speed = rnd(1.5, 2.6); this.until = 0; this.next = null;
    this.gone = false;
  }
  enter(){
    this.room.join(this.peer);
    applyState(this.peer, { n: this.name, c: this.color, v: this.look, x: r2(this.x), z: r2(this.z), r: r2(this.r), s: this.sitting ? 1 : 0,
      g: this.wear.g, b: this.wear.b, k: this.wear.k, w: this.wear.w, h: 1, o: 1, a: this.avg ? [this.avg.s, this.avg.p] : null });
  }
  leave(kicked){
    if (this.gone) return;
    this.gone = true;
    if (this.seat >= 0) seatTaken.delete(this.seat);
    if (this.sseat != null) studioTaken.delete(this.sseat);
    this.peer.dead = true; this.room.leave(this.peer);
    ants.delete(this);
    if (!kicked || chance(0.7)) setTimeout(spawnOne, rnd(20000, 90000));
  }
  send(f){ if (!this.gone) applyState(this.peer, f); }
  sitAt(i){
    const s = SEATS[i];
    this.seat = i; seatTaken.add(i);
    this.x = s.x; this.z = s.z; this.r = s.face ?? Math.PI; this.sitting = true;
  }
  plan(now){
    // what next: mostly sit, sometimes stand around, now and then the 편의점
    if (this.seat >= 0){ seatTaken.delete(this.seat); this.seat = -1; }
    if (this.sseat != null){ studioTaken.delete(this.sseat); this.sseat = null; }
    const roll = Math.random();
    let goal;
    // now and then: off to the 시황룸 to watch the anchors
    if (roll >= 0.58 && roll < 0.66){
      const free = STUDIO_SEATS.map((_, i) => i).filter(i => !studioTaken.has(i));
      if (free.length){ const i = pickOne(free), se = STUDIO_SEATS[i]; studioTaken.add(i); goal = { x: se.x, z: se.z, r: se.face, sseat: i, stay: rnd(90000, 360000) }; }
    }
    if (!goal && roll < 0.58){
      const free = SEATS.map((_, i) => i).filter(i => !seatTaken.has(i) && !realNear(this.room, SEATS[i]));
      if (free.length){ const i = pickOne(free); seatTaken.add(i); goal = { x: SEATS[i].x, z: SEATS[i].z, r: SEATS[i].face ?? Math.PI, seat: i, stay: rnd(45000, 260000) }; }
    }
    if (!goal && roll > 0.94 && ON.has('corners')) goal = { x: SHOP_FRONT.x + rnd(-0.3, 0.3), z: SHOP_FRONT.z, r: 0, stay: rnd(6000, 16000) };
    if (!goal){ const g = pickOne(STAND)(); pushOut(g); goal = { ...g, stay: rnd(12000, 70000) }; }
    if (goal.sseat == null && goal.seat == null) clampRoom(goal, 0.6, 1.4);
    this.next = goal;
    this.path = routeAny({ x: this.x, z: this.z }, goal);
    if (this.sitting){ this.sitting = false; this.send({ s: 0 }); }
  }
  step(dt, now){
    if (this.path.length){
      let left = this.speed * dt;
      let moved = false;
      while (left > 0 && this.path.length){
        const w = this.path[0], dx = w.x - this.x, dz = w.z - this.z, d = Math.hypot(dx, dz);
        if (d < 1e-3){ this.path.shift(); continue; }
        this.r = Math.atan2(dx, dz);
        if (d <= left){ this.x = w.x; this.z = w.z; left -= d; this.path.shift(); }
        else { this.x += dx / d * left; this.z += dz / d * left; left = 0; }
        moved = true;
      }
      if (moved) this.send({ x: r2(this.x), z: r2(this.z), r: r2(this.r) });
      if (!this.path.length && this.next){
        const g = this.next;
        this.r = g.r;
        if (g.seat != null){ this.seat = g.seat; this.sitting = true; this.send({ s: 1, r: r2(g.r) }); }
        else if (g.sseat != null){ this.sseat = g.sseat; this.sitting = true; this.send({ s: 1, r: r2(g.r) }); }
        else this.send({ r: r2(g.r) });
        this.until = now + g.stay; this.next = null;
      }
      return;
    }
    if (now >= this.until) this.plan(now);
  }
}
const ants = new Set(), seatTaken = new Set();
function freeName(room){
  const used = new Set([...room.peers.values()].map(p => p.st && p.st.n).filter(Boolean));
  for (let i = 0; i < 30; i++){ const n = pickOne(ADJ) + ' ' + pickOne(NOUN); if (!used.has(n)) return n; }
  return pickOne(ADJ) + ' ' + pickOne(NOUN);
}
function makeAvg(){
  const s = chance(0.6) ? 'SMSN' : 'SKHX', ref = boardPrice(s) || (s === 'SMSN' ? 70000 : 200000);
  const unit = s === 'SMSN' ? 100 : 1000;
  const p = Math.round(ref * rnd(0.72, 1.35) / unit) * unit;
  return { s, p: clamp(p, 10000, 9999999) };
}
function realNear(room, pt){
  for (const p of room.peers.values()) if (!p.demo && p.st && Math.hypot(p.st.x - pt.x, p.st.z - pt.z) < 0.5) return true;
  return false;
}

let room1 = null;
function spawnOne(){
  if (!room1 || ants.size >= N || room1.count >= room1Cap() - 2) return;
  // walks in where people do (behind the benches, by the middle) and looks for a place
  const a = new Ant(room1, { x: rnd(-0.6, 0.6), z: rnd(5, 6.2), r: Math.PI });
  ants.add(a); a.enter(); a.until = Date.now() + rnd(1000, 4000);
  if (chance(0.3)) setTimeout(() => { const o = pickOne([...ants].filter(x => x !== a)); if (o && !o.gone) say(o.peer, pickOne(GREET)); }, rnd(3000, 9000));
}
let capOf = () => 100;
const room1Cap = () => capOf();

// a real ant needs a place in a full room: one demo ant leaves for it
export function demoYield(room){
  if (room !== room1) return false;
  const a = [...ants].find(x => !x.gone);
  if (!a) return false;
  a.gone = true; if (a.seat >= 0) seatTaken.delete(a.seat); if (a.sseat != null) studioTaken.delete(a.sseat);
  a.peer.dead = true; room.leave(a.peer); ants.delete(a);
  return true;
}

export function startDemo(cap){
  if (!N) return;
  capOf = () => cap;
  room1 = rooms[0];
  // the first crowd is already in place: most on the benches, some standing about, a couple at the 편의점
  const seatIdx = SEATS.map((_, i) => i).sort(() => Math.random() - 0.5);
  for (let i = 0; i < N; i++){
    let a;
    if (i < Math.round(N * 0.62) && seatIdx.length){
      a = new Ant(room1, { x: 0, z: 6 }); a.sitAt(seatIdx.pop());
    } else {
      const g = pickOne(STAND)(); pushOut(g); a = new Ant(room1, g);
    }
    // a few start in the 시황룸's audience
    if (i >= N - 3 && STUDIO_SEATS.length){
      const k = i - (N - 3), se = STUDIO_SEATS[k * 3 % STUDIO_SEATS.length];
      studioTaken.add(k * 3 % STUDIO_SEATS.length); a.sseat = k * 3 % STUDIO_SEATS.length;
      if (a.seat >= 0){ seatTaken.delete(a.seat); a.seat = -1; }
      a.x = se.x; a.z = se.z; a.r = se.face; a.sitting = true;
    }
    ants.add(a); a.enter();
    a.until = Date.now() + rnd(5000, a.sitting ? 200000 : 50000);
  }
  // walking
  let lastT = Date.now();
  setInterval(() => {
    const now = Date.now(), dt = Math.min(0.5, (now - lastT) / 1000); lastT = now;
    for (const a of ants) if (!a.gone) a.step(dt, now);
  }, STEP_MS);
  // talk: a line every few seconds, sometimes an answer right after
  const talk = () => {
    const live = [...ants].filter(a => !a.gone);
    if (live.length){
      const a = pickOne(live);
      say(a.peer, lineNow());
      if (chance(0.22)) setTimeout(() => { const b = pickOne(live.filter(x => x !== a && !x.gone)); if (b) say(b.peer, pickOne(REPLIES)); }, rnd(2500, 6000));
    }
    setTimeout(talk, rnd(5000, 19000));
  };
  setTimeout(talk, rnd(2000, 6000));
  // emotes
  const emo = () => {
    const live = [...ants].filter(a => !a.gone);
    if (live.length){
      const a = pickOne(live), up = (pctOf('SMSN') || 0) + (pctOf('SKHX') || 0) > 0;
      emote(a.peer, chance(up ? 0.6 : 0.35) ? 'gazua' : chance(0.5) ? 'clap' : 'shoulder');
      if (chance(0.25)){ const b = pickOne(live); setTimeout(() => emote(b.peer, 'gazua'), rnd(400, 1500)); }
    }
    setTimeout(emo, rnd(9000, 32000));
  };
  setTimeout(emo, rnd(4000, 10000));
  // a ticket scratched now and then
  const lot = () => {
    const live = [...ants].filter(a => !a.gone);
    if (live.length) lotShow(pickOne(live).peer, Math.random() * 100 < LOTTO_PCT ? 1 : 0);
    setTimeout(lot, rnd(120000, 360000));
  };
  setTimeout(lot, rnd(30000, 90000));
  // people come and go
  const churn = () => {
    const live = [...ants].filter(a => !a.gone);
    if (live.length > N * 0.8 && chance(0.6)) pickOne(live).leave(false);
    else spawnOne();
    setTimeout(churn, rnd(60000, 200000));
  };
  setTimeout(churn, rnd(40000, 90000));
  // 평단 chips change once in a while
  setInterval(() => {
    const live = [...ants].filter(a => !a.gone);
    if (!live.length) return;
    const a = pickOne(live);
    a.avg = chance(0.8) ? makeAvg() : null;
    a.send({ a: a.avg ? [a.avg.s, a.avg.p] : null });
  }, 75000);
  // 예측: about half of them pick during a round's 3 minutes
  let votedRound = 0;
  setInterval(() => {
    const p = predNow();
    if (!p || p.id === votedRound || Date.now() >= p.until) return;
    votedRound = p.id;
    const stocks = PRED_STOCKS.filter(s => s in p.ref);
    for (const a of ants){
      if (!chance(0.5)) continue;
      setTimeout(() => {
        if (a.gone) return;
        const s = pickOne(stocks), pct = pctOf(s) || 0;
        demoVote(a.peer.id, s, chance(0.5 + Math.max(-0.2, Math.min(0.2, pct / 10))) ? 1 : -1);
      }, rnd(3000, 150000));
    }
  }, 5000);
  // a real ant says something: now and then someone answers
  sayHooks.add((c, text) => {
    if (c.room !== room1 || !chance(/\?|요$|ㅋ|안녕|하이|ㅎㅇ/.test(text) ? 0.45 : 0.18)) return;
    setTimeout(() => {
      const live = [...ants].filter(a => !a.gone);
      if (live.length) say(pickOne(live).peer, /안녕|하이|ㅎㅇ|처음/.test(text) ? pickOne(GREET) : pickOne(REPLIES));
    }, rnd(3000, 8000));
  });
  console.log('[demo] ' + N + ' visitors in room 1');
}
