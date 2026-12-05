// Shared namespace for every module of the 객장 (one scene, one page).
// Each module registers its functions on G when it is evaluated, and runs its side effects in init(),
// which main.js calls in a fixed order (a → h), the same order the page is built in.
export const G = (window.G = window.G || {});
export const $ = s => document.querySelector(s);
G.$ = $;
G.T = window.THREE;

// ---- site config (change these to make it yours) ----
const secure = location.protocol === 'https:';
Object.assign(G, {
  BRAND: '개미라이브',            // the site / operator name (shown in the HUD, used as the operator's name in the room)
  COIN: '도토리',                 // the in-room currency (ends in a vowel, like the original, so 를/는 stay the same)
  HOME_URL: '/',                  // where the exit button goes
  API_BASE: '',                   // same origin: GET /gaekjang/prices, /anchor
  WS_BASE: (secure ? 'wss://' : 'ws://') + location.host,   // ws(s)://host/gaekjang/ws
  PAY_URL: '#',                   // the 커피값 송금 link (e.g. a KakaoPay link); '#' hides nothing, it just goes nowhere
  PAY_QR: '',                     // an image of the same link as a QR, for computers ('' = none)
  // 서버비 후원 (r-tip.js): KHClabs 모임통장의 안심계좌번호 (진짜 계좌번호를 가리는 공유용 번호), 숨과 같은 통장. QR: public/tip-qr.svg
  TIP: { bank: '카카오뱅크', account: '7942-38-43396', holder: '한*대' },
  IG_HANDLE: 'heangme_jinjin',    // the ad screens' "광고 문의" handle
  IG_URL: 'https://www.instagram.com/heangme_jinjin/',
  // features that are switched off for now (their buttons, panels, pop-ups and markers go away; true brings one back):
  // coffee: 커피값 · 후원 창구, game: 30분 예측, avg: 평단 입력 · 평단 층수, koru: 도토리 · 인벤토리 · 편의점 · 접속 보상 티켓,
  // corners: 뒤쪽 모서리의 24시 편의점 · 후원 전용 창구 데스크 (알바생 · 상담사), cast: 뉴스룸 화면의 3D 물개미 · 불개미
  FEATURES: { coffee: false, game: false, avg: false, koru: false, corners: false, cast: true },
});
