// x-script: the newsroom's dialogue. 물개미 앵커 (0) carries the numbers in calm, friendly 구어체; 불개미 캐스터 (1) reacts,
// asks, jokes and runs the 증시 날씨. Every line is written here from our own numbers (prices, the market panel, the room's
// chat), never from article text. A segment's script is written once at its start, picked with a seeded random so every
// screen in the room says the same thing, and each line gets as long as it takes to read.
//   dialogue(key, mk, ctx) → [{ who, text }]      ctx: { seed, chats: [{ who, msg }], status: G.mktStatus() }
import { G } from './g.js';

const fmt = (v, d = 0) => v == null || !isFinite(v) ? '–' : Number(v).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
const pc = p => fmt(Math.abs(p), Math.abs(p) >= 10 ? 0 : 1) + '%';
const dir = p => p == null ? 'flat' : p > 0.2 ? 'up' : p < -0.2 ? 'down' : 'flat';
const verb = p => ({ up: `${pc(p)} 올랐어요`, down: `${pc(p)} 내렸어요`, flat: '거의 제자리예요' })[dir(p)];
const past = p => ({ up: `${pc(p)} 올랐거든요`, down: `${pc(p)} 내렸거든요`, flat: '거의 제자리였고요' })[dir(p)];
const big = p => p != null && Math.abs(p) >= 1.5;
// 은/는, 이/가 after a Korean word (or a number/latin, read roughly)
function jong(w){
  const c = String(w).trim().slice(-1), code = c.charCodeAt(0);
  if (code >= 0xac00 && code <= 0xd7a3) return (code - 0xac00) % 28 !== 0;
  return /[013678LMN]$/i.test(c);
}
const eun = w => w + (jong(w) ? '은' : '는'), iga = w => w + (jong(w) ? '이' : '가');
// weather from a move
function sky(p){
  if (p == null) return '안개';
  if (p >= 1) return '맑음'; if (p >= 0.2) return '구름 조금'; if (p > -0.2) return '흐림'; if (p > -1) return '가랑비'; if (p > -3) return '비'; return '천둥번개';
}

function rng(seed){ let s = (seed >>> 0) || 1; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export function dialogue(key, mk, ctx){
  const R = rng(ctx.seed), used = new Set();
  const pick = a => { const f = a.filter(x => !used.has(x)), c = (f.length ? f : a)[Math.floor(R() * (f.length || a.length))]; used.add(c); return c; };
  const L = [], M = t => t && L.push({ who: 0, text: t }), F = t => t && L.push({ who: 1, text: t });
  const ms = ctx.status || {}, kr = ms.kr || {}, us = ms.us || {};
  const open = kr.state === 'open';
  const sm = mk.sm && mk.sm.v.p != null ? mk.sm : null, hy = mk.hy && mk.hy.v.p != null ? mk.hy : null;
  const P = G.M || {}, ind = (P.mkt && P.mkt.ind) || {}, krHeat = (P.mkt && P.mkt.kr) || [], rates = mk.rates || {};
  const kIdx = (P.krx && P.krx.idx && P.krx.idx.KOSPI) || null;   // (Naver's KOSPI: the last session's real close when the market is shut)
  switch (key){
    case 'open': {
      M(pick([`안녕하세요, ${G.BRAND} 뉴스룸 물개미입니다.`, `네, ${G.BRAND} 뉴스룸이에요. 저는 물개미고요.`, `반갑습니다, 물개미예요. ${G.BRAND} 뉴스룸 시작할게요.`]));
      F(pick(['불개미도 왔습니다! 오늘도 객장 북적북적하네요.', '안녕하세요, 불개미예요. 다들 계좌 안녕하시죠?', '불개미 출근했어요. 커피 한 잔 들고요.']));
      M('참고로 저희 둘은 AI 진행자예요. 공개된 시세와 데이터로 이야기하고, 투자 권유는 하지 않아요.');
      if (open) M(pick(['지금 국장은 장중이에요. 마감은 오후 세 시 반이고요.', '국장 지금 열려 있어요. 정규장은 세 시 반까지예요.']));
      else if (kr.state === 'pre' || kr.state === 'after') M(`지금 국장은 ${kr.word || '정규장 밖'} 시간이에요. 정규장 숫자랑은 조금 달라요.`);
      else M(`국장은 지금 쉬는 시간이에요.${kr.next ? ` 다음 장은 ${kr.next}부터예요.` : ''}`);
      F(open ? pick(['자, 다들 손가락 풀고 계시죠? 아, 매수 버튼 말고 박수요.', '장중엔 저도 심장이 좀 빨리 뛰어요.'])
        : pick(['장 닫힌 날엔 차트 대신 산책 어때요?', '쉬는 시간엔 계좌 앱 잠깐 덮어 두는 것도 방법이에요.', '그럼 오늘은 마음 편하게 숫자 구경만 해요.']));
      if (mk.kp){
        M(open ? `코스피는 ${fmt(mk.kp.v, 0)}, ${verb(mk.kp.pct)}.` : `해외 추종 상품으로 본 코스피 추정치는 ${fmt(mk.kp.v, 0)}, ${verb(mk.kp.pct)}.`);
        const d = dir(mk.kp.pct);
        F(d === 'up' ? (big(mk.kp.pct) ? pick(['오, 빨간불 잔치네요!', '이 정도면 객장 난방 안 틀어도 되겠는데요?']) : pick(['살짝이지만 오른 건 오른 거죠.', '조용히 오르는 거, 좋네요.']))
          : d === 'down' ? (big(mk.kp.pct) ? pick(['아이고, 오늘은 파란 하늘이네요.', '다들 심호흡 한 번 하고 가요.']) : pick(['살짝 숨 고르는 중이네요.', '이 정도는 커피 한 잔 값이죠, 괜찮아요.']))
          : pick(['거의 제자리네요. 다들 눈치 보는 중인가 봐요.', '오늘은 시장도 쉬엄쉬엄 가네요.']));
      }
      if (mk.kq && mk.kq.v){
        const and = { up: `${pc(mk.kq.pct)} 올랐고요.`, down: `${pc(mk.kq.pct)} 내렸고요.`, flat: '거의 제자리였고요.' }[dir(mk.kq.pct)];
        M(open ? `코스닥은 ${fmt(mk.kq.v, 0)}, ${verb(mk.kq.pct)}.` : `코스닥은 지난 거래일 ${fmt(mk.kq.v, 0)}에 마감했어요.${mk.kq.pct != null ? ' ' + and : ''}`);
        if (big(mk.kq.pct)) F(mk.kq.pct < 0 ? pick(['코스닥은 좀 아프네요.', '코스닥 쪽은 찬바람이 부네요.']) : pick(['코스닥이 신났네요!', '코스닥 쪽이 뜨겁네요.']));
      }
      if (sm) M(`삼성전자는 ${fmt(sm.v.p)}원, ${verb(sm.v.pct)}.`);
      if (hy){ F(pick(['하이닉스는요?', '하이닉스도 궁금한데요?'])); M(`SK하이닉스는 ${fmt(hy.v.p)}원이고요, ${verb(hy.v.pct)}.`); }
      if (sm && hy){
        const a = dir(sm.v.pct), b = dir(hy.v.pct);
        F(a === 'up' && b === 'up' ? '둘 다 올랐으면 반도체 형님들 오늘 기분 좋으시겠네요.'
          : a === 'down' && b === 'down' ? '반도체 둘이 사이좋게 쉬어 가네요.'
          : a !== b ? '형님 아우가 오늘은 따로 노네요.' : '둘 다 조용하네요.');
      }
      M(open ? '참고로 화면 숫자는 해외 추종 상품 기준이라 실제 체결가랑 조금 다를 수 있어요.' : '장 밖 시간 숫자는 해외 추종 상품으로 계산한 추정치예요.');
      F(pick(['그럼 반도체 얘기 조금 더 해 볼까요?', '자, 반도체 코너로 넘어가요!']));
      break;
    }
    case 'chips': {
      M(pick(['반도체 브리핑이에요. 최근 한 시간 흐름을 볼게요.', '반도체 코너예요. 한 시간 차트부터 같이 보시죠.']));
      F(pick(['저 이 코너 제일 좋아해요. 그래프가 춤추잖아요.', '차트 나오면 저는 일단 눈부터 비벼요.', '오늘 그래프는 어떤 춤을 췄을까요?']));
      const talk = (name, it) => {
        const a = it && it.a;
        if (!a){ M(`${eun(name)} 분봉이 아직 모이는 중이에요.`); return; }
        M(`${eun(name)} 최근 한 시간 동안 ${verb(a.hourPct)}. 고점은 ${fmt(a.hi)}원, 저점은 ${fmt(a.lo)}원이었어요.`);
        const r = a.rsi;
        if (r != null) F(r > 70 ? `RSI가 ${fmt(r)}이면 좀 뜨거운 거죠? 과열 주의보요!` : r < 30 ? `RSI ${fmt(r)}... 많이 눌렸네요. 바닥인지는 아무도 모르지만요.`
          : pick([`RSI는 ${fmt(r)}, 딱 중간이네요. 미지근한 물 같은?`, `RSI ${fmt(r)}이면 아직은 차분한 편이네요.`]));
        if (a.macd && R() < 0.6) M(a.macd.h > 0 ? (a.macd.rising ? 'MACD로 보면 오르는 힘이 조금씩 붙고 있어요.' : 'MACD로는 오르는 힘이 살짝 빠지는 중이고요.')
          : (a.macd.rising ? 'MACD로는 내리는 힘이 줄어드는 모습이에요.' : 'MACD는 아직 내리는 쪽에 있어요.'));
      };
      talk('삼성전자', sm);
      F(pick(['하이닉스 차트도 보여 주세요!', '그럼 하이닉스는요?']));
      talk('SK하이닉스', hy);
      if (mk.sx && mk.sx.v.p != null){
        M(`미국 반도체 3배 ETF, SOXL은 $${fmt(mk.sx.v.p, 2)}예요. 24시간 기준 ${verb(mk.sx.v.pct)}.`);
        F(dir(mk.sx.v.pct) === 'up' ? pick(['3배라서 오를 땐 신나는데, 내릴 때도 3배인 거 아시죠?', '역시 3배는 텐션부터 다르네요.'])
          : dir(mk.sx.v.pct) === 'down' ? pick(['3배 레버리지는 마음도 3배로 단단해야 해요.', '3배짜리는 롤러코스터라니까요. 안전바 꽉 잡으세요.'])
          : '3배짜리가 조용하면 그게 더 긴장돼요.');
      }
      M('보조지표는 참고만 하시고요, 방향을 약속해 주진 않아요.');
      F(pick(['맞아요, 차트는 지도지 운전기사가 아니니까요.', '네, 결국 핸들은 각자 잡는 거죠.']));
      break;
    }
    case 'weather': {
      F(pick(['자, 이번엔 제가 진행하는 증시 날씨 시간이에요!', '증시 날씨 왔습니다. 불개미 캐스터예요!']));
      M(pick(['불개미 캐스터, 오늘 객장 날씨 어때요?', '오늘 시장 하늘은 어떤가요?']));
      if (!open && kIdx && kIdx.pct != null) F(`지난 거래일 코스피 하늘은 ${sky(kIdx.pct)}였어요. ${past(kIdx.pct)}.`);
      else if (mk.kp) F(`코스피 하늘은 ${sky(mk.kp.pct)}이에요. ${verb(mk.kp.pct)}.`);
      const kh = krHeat.filter(x => x && x.pct != null);
      if (kh.length >= 4){
        const best = kh.reduce((a, b) => (b.pct > a.pct ? b : a)), worst = kh.reduce((a, b) => (b.pct < a.pct ? b : a));
        if (best.pct > 0.2) F(`${eun(best.n)} 쨍쨍${open ? '해요' : '했어요'}! ${pc(best.pct)} 올랐어요.`);
        if (worst.pct < -0.2) F(`반대로 ${worst.n} 쪽엔 ${worst.pct < -3 ? '천둥이 쳐요' : '비가 내려요'}. ${pc(worst.pct)} 내렸고요.`);
        const up = kh.filter(x => x.pct > 0).length, down = kh.filter(x => x.pct < 0).length;
        M(`${open ? '지금' : '지난 거래일'} 시가총액 큰 종목 ${kh.length}개 중에 오른 건 ${up}개, 내린 건 ${down}개${open ? '네요' : '였어요'}.`);
      }
      const ndx = ind.XYZ100, vix = ind.VIX;
      if (ndx && ndx.pct != null) F(`바다 건너 미국은요, 나스닥100이 ${sky(ndx.pct)}. ${verb(ndx.pct)}.`);
      if (vix && vix.px) F(vix.px >= 25 ? `공포지수 VIX가 ${fmt(vix.px)}까지 올라서 바람이 꽤 세요.` : `공포지수 VIX는 ${fmt(vix.px)}, 바람은 잔잔한 편이에요.`);
      if (mk.btc) F(`코인 쪽은 비트코인이 ${sky(mk.btc.pct)}이에요. ${verb(mk.btc.pct)}.`);
      M(pick(['날씨는 금방 바뀌니까 우산은 늘 챙겨 두시고요.', '맑은 날도 흐린 날도 있죠. 무리하지만 마세요.']));
      F(pick(['이상 불개미 캐스터였어요. 우산 없는 분은 제 띠라도 빌려 드릴게요!', '증시 날씨 끝! 다음 시간엔 맑음만 가져올게요. 약속은 못 하지만요.']));
      break;
    }
    case 'money': {
      M(pick(['환율이랑 코인으로 넘어가 볼게요.', '이번엔 돈의 값, 환율 이야기예요.']));
      if (mk.fx){
        M(`원·달러는 ${fmt(mk.fx.v, 0)}원이에요. 24시간 기준 ${verb(mk.fx.pct)}.`);
        F(dir(mk.fx.pct) === 'up' ? pick(['달러가 비싸지면 해외여행 계획은 잠깐 미뤄야겠네요.', '달러가 힘이 세네요. 직구 장바구니는 잠시 보류!'])
          : dir(mk.fx.pct) === 'down' ? pick(['원화가 힘을 내네요. 직구하기 좋은 날?', '원화 강세면 여행 가는 분들은 웃겠네요.'])
          : '환율은 오늘 얌전하네요.');
      }
      if (rates.JPY && rates.EUR){ M(`은행 고시 기준으로 100엔은 ${fmt(rates.JPY.v, 0)}원, 유로는 ${fmt(rates.EUR.v, 0)}원이에요.`); F(pick(['엔화 보니까 갑자기 라멘 생각나네요.', '유로 보니까 크루아상 먹고 싶어요.'])); }
      if (mk.btc){
        M(`비트코인은 $${fmt(mk.btc.v)}, 24시간 전보다 ${verb(mk.btc.pct)}.`);
        F(dir(mk.btc.pct) === 'up' ? pick(['코인은 밤에도 안 자요. 저도 못 자고요.', '비트코인 오르면 단톡방이 먼저 시끄러워지죠.'])
          : dir(mk.btc.pct) === 'down' ? pick(['코인은 24시간이라 쉬는 시간이 없어요. 마음 단단히!', '이럴 땐 차트 끄고 물 한 잔이요.'])
          : '코인도 오늘은 조용하네요. 폭풍 전야는 아니겠죠?');
      }
      const gold = ind.GOLD, oil = ind.CL;
      if (gold && oil && gold.px && oil.px){ M(`금은 온스당 $${fmt(gold.px)}, 국제유가 WTI는 $${fmt(oil.px, 1)}예요.`); F('금은 반짝, 기름은 미끌. 메모 완료!'); }
      if (mk.fx) M(mk.fx.pct > 0.3 ? '환율이 오르면 외국인 수급엔 부담이 될 수 있어요.' : mk.fx.pct < -0.3 ? '원화가 강해지면 외국인 수급엔 보통 우호적으로 읽혀요.' : '환율이 차분하면 시장도 한숨 돌리기 좋죠.');
      break;
    }
    case 'ants': {
      const n = mk.count || 0;
      M(`개미 여론 시간이에요. 지금 객장에 ${n}명이 함께 계시네요.`);
      F(n >= 30 ? `와, ${n}명이면 개미굴이 꽉 찼네요!` : n >= 10 ? `${n}명! 오붓하니 좋네요.` : '오늘은 소수 정예네요. 그래서 더 반가워요.');
      const chats = (ctx.chats || []).slice(-3);
      if (chats.length){
        for (const c of chats){
          F(`${c.who}님이 "${c.msg}"라고 하셨어요.`);
          const m = c.msg;
          M(/존버|버티|버텨/.test(m) ? '버티는 것도 전략이죠. 다만 기준은 미리 정해 두시고요.'
            : /가즈아|간다|떡상|가자/.test(m) ? '기세 좋네요! 그래도 분할 매수 잊지 마시고요.'
            : /물렸|물타|물린/.test(m) ? '물타기는 신중하게요. 물이 바다가 되면 곤란하니까요.'
            : /손절/.test(m) ? '손절도 실력이에요. 다음 기회를 지키는 거니까요.'
            : /ㅋㅋ|ㅎㅎ/.test(m) ? '웃으면 복이 온대요. 계좌에도요.'
            : /안녕|반가|처음/.test(m) ? '어서 오세요, 반가워요!'
            : /삼전|삼성/.test(m) ? pick(['삼전 이야기는 빠지면 섭하죠.', '역시 객장의 단골 주제네요.'])
            : /하닉|하이닉스/.test(m) ? '하이닉스도 오늘 객장 인기 스타네요.'
            : /월요일|내일|다음 주|담주/.test(m) ? '다음 장은 아무도 모르죠. 그래서 계획이 중요해요.'
            : /인정|맞아|ㅇㅈ/.test(m) ? pick(['인정, 저도 동의해요.', '저도 고개 끄덕이는 중이에요.'])
            : /코인|비트|이더/.test(m) ? '코인은 밤에도 깨어 있으니 체력 관리 잘하시고요.'
            : pick(['좋은 말씀이네요.', '공감해요.', '그 마음 알 것 같아요.', '맞아요, 다들 비슷한 마음이죠.', '오, 날카로운데요?']));
        }
      } else {
        F('채팅창이 조용하네요. 다들 차트 보느라 바쁘신가?');
        M('아래 채팅창에 한 줄만 남겨 주시면 저희가 읽어 드려요.');
      }
      M(pick(['오늘의 한마디. 투자는 여윳돈으로, 판단은 본인 몫이에요.', '분할 매수랑 손절 라인, 이 두 가지만 기억하셔도 반은 가요.', '수익보다 잠이 먼저예요. 밤새 차트 보지 마시고요.']));
      F(pick(['오늘도 무사히! 계좌도 마음도 따뜻하게요.', '그럼 저는 잠깐 물 마시러... 물개미 말고 진짜 물이요.', '다음 시간에도 불개미는 뜨겁게 돌아올게요!']));
      M(`${G.BRAND} 뉴스룸이었습니다. 잠시 후 다시 찾아올게요.`);
      break;
    }
  }
  return L;
}

// how long a line stays up (and the mouth moves): about as long as it takes to say it
export const lineMs = text => Math.max(2600, Math.min(8500, 1500 + String(text).length * 115));

export { breaking } from './brk.js';
// the banner over the room for an alert (null: newsroom only)
export function alertBanner(a){
  const t = a.test ? ' (시험)' : '';
  switch (a.type){
    case 'vi': return { k: 'VI 발동' + t, b: `${a.name} ${a.kind ? a.kind + ' ' : ''}VI`, s: '2분간 단일가 매매' };
    case 'cb': return { k: '서킷브레이커' + t, b: `${a.market} ${a.stage}단계 발동`, s: a.stage === 3 ? '오늘 장 종료' : '20분간 모든 매매 중단' };
    case 'sidecar': return { k: '사이드카' + t, b: `${a.market} 사이드카 발동`, s: '프로그램 매매 호가 5분 정지' };
    case 'halt': return { k: '거래정지' + t, b: `${a.name} 거래정지`, s: '사유는 거래소 공시 확인' };
  }
  return null;
}
