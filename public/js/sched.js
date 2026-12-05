// sched: the newsroom's 편성표, shared by the 송출국 (server/show.mjs: the AI show, beat by beat) and the rooms
// (m-studio.js: the template show when the 제작국 PC is off). Pure: no G, no DOM, so the server can import it too.
//   blockAt(ms) → { key, title, start, end, seq: [corner keys] }      the block on air at ms (KST day starts 06:00)
//   CORNERS[key] → { title, beats, tpl, brief }                         beats: ~18 s each; tpl: the template script to use
// Times follow the markets: 국장 (KST, NXT included) and 미장 (New York time, so 서머타임 moves the night blocks).

export const CORNERS = {
  headline: { title: '헤드라인', beats: 1, tpl: 'open', brief: '지금 시장 숫자 2~3개만 빠르게. 코스피·코스닥(장중이면 지금, 아니면 지난 거래일), 미장 지수나 비트코인 중 지금 시간에 맞는 것.' },
  market: { title: '오늘의 시황', beats: 3, tpl: 'open', brief: '장 상태 → 코스피·코스닥 → 시장 폭(오른 종목 수 vs 내린 종목 수) → 장 시작(시가) 대비, 오늘 고가·저가 사이 어디쯤인지.' },
  sector: { title: '업종 · 테마', beats: 2, tpl: 'open', brief: '업종 지수에서 오른 업종 상위 3개, 내린 업종 하위 3개. 이유는 말하지 말고 숫자와 순서만.' },
  chips: { title: '반도체 브리핑', beats: 3, tpl: 'chips', brief: '삼성전자·SK하이닉스 → 1시간 전 대비(일지에 있으면) → 미장 반도체 3배 SOXL과 나란히 → 오늘 범위.' },
  flow: { title: '수급', beats: 2, tpl: 'open', brief: '코스피 투자자별 순매수(외국인·기관·개인, 억 원). 누가 사고 누가 팔았는지. 장중이면 잠정치라고 말해.' },
  radar: { title: '종목 레이더', beats: 3, tpl: 'chips', brief: '거래대금 상위, 상승률 상위, 하락률 상위에서 각 1~2개. ETF·ETN·우선주는 빼고, 이유는 절대 추측하지 말고 숫자만. 특정 종목을 권하지 마.' },
  weather: { title: '증시 날씨', beats: 2, tpl: 'weather', brief: '불개미가 주로 진행. 지수·업종 등락을 날씨로 비유 (오르면 맑음, 조금 내리면 흐림·가랑비, 많이 내리면 비·천둥).' },
  money: { title: '환율 · 코인', beats: 2, tpl: 'money', brief: '원/달러, 엔, 금·유가, 비트코인 24시간.' },
  coin: { title: '코인 브리핑', beats: 2, tpl: 'money', brief: '비트코인·이더리움 등 원화 시세와 24시간 등락. 코인은 24시간 시장이라는 점.' },
  us: { title: '미장 브리핑', beats: 3, tpl: 'money', brief: '나스닥100·S&P500·VIX, 미장 상태(프리·정규·애프터), 미장 대형주 중 오른 것·내린 것. 국장 추종 상품 숫자는 추정치라고 밝혀.' },
  ants: { title: '개미 여론', beats: 3, tpl: 'ants', brief: '객장 분위기, 채팅이 있으면 1~2개를 그대로 읽고 반응, 버티는 개미에게 한마디, 가벼운 농담.' },
  predict: { title: '30분 예측', beats: 2, tpl: 'ants', brief: '객장 30분 예측 게임: 지난 회차 결과(오름/내림, 맞힌 사람 수)와 지금 회차 안내. 데이터에 있는 것만.' },
  alerts: { title: '오늘의 시장조치', beats: 2, tpl: 'open', brief: '오늘 나온 VI 건수, 서킷브레이커·사이드카·거래정지가 있었는지. 없으면 조용한 하루였다고.' },
  preopen: { title: '장 전 체크', beats: 3, tpl: 'open', brief: '오늘 국장 시작 전 체크포인트: 밤사이 미장 마감, 원/달러, 국장 추종 상품(추정치), 장 시작까지 남은 시간, NXT 프리마켓.' },
  closing: { title: '마감 카운트다운', beats: 2, tpl: 'open', brief: '15:20 동시호가, 15:30 마감까지 남은 시간, 지금 지수와 오늘 범위.' },
  review: { title: '마감 리뷰', beats: 4, tpl: 'open', brief: '오늘 성적표: 코스피·코스닥 종가와 등락, 시장 폭, 시총 상위 1등·꼴찌, 업종 1등·꼴찌, 투자자별 수급, 오늘 시장조치 건수. 마지막에 내일 예고.' },
  week: { title: '주간 결산', beats: 4, tpl: 'open', brief: '이번 주 돌아보기: 일지에 있는 이번 주 숫자(코스피·코스닥 주간 흐름), 이번 주 시장조치, 미장 주간. 데이터에 없는 건 말하지 마.' },
  nextweek: { title: '다음 주 준비', beats: 3, tpl: 'open', brief: '다음 주 출근길 체크리스트: 지난 거래일 종가, 미장 마감, 원/달러, 코인 주말 흐름. 일정은 데이터에 있는 것만.' },
  chart: { title: '차트 분석', beats: 3, tpl: 'chips', brief: '데이터의 차트 지표로 한 종목(지수)의 차트를 읽어 줘: 이동평균선 위·아래와 배열, 이격도, RSI(70 위 과열·30 아래 침체로 부르는 일반적인 기준), 최근 20봉 고점·저점 사이 위치, 거래량, 연속 상승·하락. 지표가 무슨 뜻인지 풀어 주되 매매 신호·예측으로 말하지 마.' },
  society: { title: '사회 · 생활', beats: 3, tpl: 'ants', brief: '정부 보도자료 목록에서 생활에 와닿는 소식 2~3개. 제목에 있는 내용만, 우리 말로 쉽게 풀고 부처 이름을 밝혀 ("농림축산식품부 보도자료에 따르면"). 제목에 없는 숫자·사실을 덧붙이지 마.' },
  ent: { title: '엔터 · 화제', beats: 3, tpl: 'ants', brief: '지금 많이 찾는 검색어(Google 트렌드)와 박스오피스(있으면). 검색어는 "○○가 많이 검색되고 있어요"까지만: 그 사람·일이 무슨 일인지 지어내거나 추측하지 마. 사건·사고·범죄로 보이는 검색어는 건너뛰어. 박스오피스는 순위와 관객 수.' },
  learn: { title: '개미 101', beats: 3, tpl: 'ants', brief: '주식·코인 기초 학습. 데이터의 학습 주제와 핵심만 가지고, 처음 보는 사람도 알아듣게 쉬운 비유로 풀어 줘. 불개미가 초보 질문을 던지고 물개미가 답하는 식. 오늘 시장과 연결할 거리가 있으면 시장 데이터의 숫자로 한 번 이어 줘. 무엇을 사라·팔라는 말, 수익 비법 같은 말은 절대 금지. 마지막에 오늘 배운 한 줄 정리.' },
  wrap: { title: '정리 · 예고', beats: 1, tpl: 'open', brief: '앞의 10분을 한 줄로 정리하고 다음 코너를 예고.' },
};

// the blocks. seq: the corners in order, looped while the block lasts
const B = {
  dawn: { title: '새벽 미장 정리', seq: ['headline', 'us', 'chart', 'chips', 'society', 'learn', 'coin', 'preopen', 'ants', 'weather', 'wrap'] },
  pre: { title: '장 전 브리핑', seq: ['headline', 'preopen', 'us', 'money', 'radar', 'learn', 'ants', 'wrap'] },
  open30: { title: '개장 30분', seq: ['headline', 'market', 'radar', 'alerts', 'chips', 'headline', 'market', 'sector', 'ants'] },
  mid: { title: '장중 순환', seq: ['headline', 'market', 'sector', 'chips', 'flow', 'chart', 'ants', 'headline', 'radar', 'weather', 'money', 'society', 'learn', 'predict', 'wrap'] },
  lunch: { title: '점심 장', seq: ['headline', 'market', 'ent', 'learn', 'chart', 'ants', 'society', 'weather', 'chips', 'money', 'predict', 'wrap'] },
  close60: { title: '마감 1시간', seq: ['headline', 'market', 'closing', 'chips', 'radar', 'flow', 'ants', 'wrap'] },
  review: { title: '마감 리뷰', seq: ['review', 'sector', 'flow', 'chart', 'radar', 'alerts', 'chips', 'ants', 'wrap'] },
  after: { title: '애프터 & 환율', seq: ['headline', 'market', 'society', 'money', 'chart', 'learn', 'coin', 'ent', 'ants', 'weather', 'wrap'] },
  us_pre: { title: '미장 프리뷰', seq: ['headline', 'us', 'ent', 'chips', 'chart', 'learn', 'money', 'coin', 'society', 'ants', 'weather', 'wrap'] },
  us_live: { title: '미장 라이브', seq: ['headline', 'us', 'chips', 'chart', 'money', 'ants', 'coin', 'ent', 'wrap'] },
  night: { title: '심야 순환', seq: ['headline', 'us', 'chart', 'coin', 'learn', 'ent', 'money', 'ants', 'weather', 'wrap'] },
  sat_us: { title: '미장 주간 마감', seq: ['headline', 'us', 'week', 'learn', 'coin', 'ants', 'wrap'] },
  week: { title: '주간 결산', seq: ['headline', 'week', 'chart', 'sector', 'ent', 'learn', 'society', 'coin', 'ants', 'weather', 'wrap'] },
  nextweek: { title: '다음 주 준비', seq: ['headline', 'nextweek', 'chart', 'society', 'learn', 'ent', 'coin', 'ants', 'weather', 'wrap'] },
  sun_eve: { title: '월요일 전야', seq: ['headline', 'nextweek', 'us', 'learn', 'coin', 'ants', 'wrap'] },
  wk_night: { title: '주말 심야', seq: ['headline', 'week', 'chart', 'coin', 'learn', 'ent', 'us', 'ants', 'society', 'money', 'weather', 'wrap'] },
};
export const BLOCKS = B;

const KST = 9 * 3600e3, DAY = 86400e3;
// New York's offset from UTC in minutes at ms (−240 in 서머타임, −300 otherwise)
function nyOffset(ms){
  try {
    const p = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour12: false, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(new Date(ms));
    const g = t => +p.find(x => x.type === t).value;
    const asUtc = Date.UTC(g('year'), g('month') - 1, g('day'), g('hour') % 24, g('minute'));
    return Math.round((asUtc - ms) / 60000);
  } catch (e) { return -300; }
}
// 미장 정규장 09:30 ET in KST minutes of the day (23:30 in winter, 22:30 in 서머타임)
export function usOpenKst(ms){ return ((9 * 60 + 30) - nyOffset(ms) + 9 * 60 + 1440) % 1440; }

// the programming day starts at 06:00 KST (Saturday 00:00–06:00 is still Friday night's 미장)
export function blockAt(ms = Date.now(), opts = {}){
  const k = ms + KST, dayStart = Math.floor((k - 6 * 3600e3) / DAY) * DAY + 6 * 3600e3;   // KST "ms" of this programming day's 06:00
  const wd = new Date(dayStart).getUTCDay(), m = Math.floor((k - dayStart) / 60000) + 360;   // minutes since 00:00 of that day (360…1799)
  const usOpen = usOpenKst(ms), usO = usOpen < 360 ? usOpen + 1440 : usOpen;
  const at = (mm) => dayStart - 6 * 3600e3 + mm * 60000 - KST;   // KST minutes of the day → real ms
  let spans;
  const weekday = wd >= 1 && wd <= 5 && !opts.krOff;
  if (weekday) spans = [[360, 480, 'dawn'], [480, 540, 'pre'], [540, 570, 'open30'], [570, 690, 'mid'], [690, 780, 'lunch'], [780, 870, 'mid'],
    [870, 930, 'close60'], [930, 1020, 'review'], [1020, 1200, 'after'], [1200, usO, 'us_pre'], [usO, usO + 150, 'us_live'], [usO + 150, 1800, 'night']];
  else if (wd === 6) spans = [[360, 600, 'sat_us'], [600, 1320, 'week'], [1320, 1800, 'wk_night']];
  else if (wd === 0) spans = [[360, 600, 'wk_night'], [600, 1320, 'nextweek'], [1320, 1800, 'sun_eve']];
  else spans = [[360, 1200, 'week'], [1200, usO, 'us_pre'], [usO, usO + 150, 'us_live'], [usO + 150, 1800, 'night']];   // (a weekday the 국장 is shut)
  for (const [a, b, key] of spans) if (m >= a && m < b) return { key, title: B[key].title, start: at(a), end: at(b), seq: B[key].seq };
  const s = spans[spans.length - 1];
  return { key: s[2], title: B[s[2]].title, start: at(s[0]), end: at(s[1]), seq: B[s[2]].seq };
}
