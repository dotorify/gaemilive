import { G } from './g.js';
import * as A from './a-market.js';
import * as B from './b-scene.js';
import * as C from './c-ants.js';
import * as D from './d-items.js';
import * as E from './e-me.js';
import * as F from './f-net.js';
import * as Gk from './g-koru.js';
import * as H from './h-hud.js';
import * as I from './i-krx.js';
import * as K from './k-bull.js';
import * as St from './m-studio.js';
import * as Wb from './n-wallband.js';
import * as Mu from './o-music.js';
import * as Pm from './p-memo.js';
import * as Pk from './q-pick.js';
import * as Tp from './r-tip.js';
import * as Bo from './s-booth.js';
import * as Th from './t-hours.js';
import * as Mw from './v-mktwall.js';
import * as Wc from './w-cast.js';
import * as Al from './y-alert.js';

// same order as the page is built: market data → board → scene → ants → items → me → room → 도토리/panels → HUD + loop → 천장 전광판 → 황소상 → 시황룸 → 벽 시황띠 → 라운지 음악 → 메모판 → 입장 개미 고르기 → 서버비 후원 → 제휴 부스 → 장 시간 → 시장 한눈에 → 뉴스룸 3D 캐스터 → 시장조치 속보
for (const m of [A, B, C, D, E, F, Gk, H, I, K, St, Wb, Mu, Pm, Pk, Tp, Bo, Th, Mw, Wc, Al]){
  if (m.init && m.init() === false) break;   // b-scene returns false when WebGL is missing (the #fail notice shows)
}
