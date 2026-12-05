# 객장 클론: module contract

The page is one 3D scene (three.js r128, global `THREE`, loaded from `public/vendor/three.min.js`) plus a HUD.
The reference build is a single inline script; we rebuild it as 8 ES modules that share one namespace `G`
(`public/js/g.js`). Reference sections (READ-ONLY, outside the repo): `<session>/tmp/ref/sec-*.js`, markup/CSS:
`<session>/tmp/ref/markup.html`. Our `public/index.html` is already written (same ids/classes as the reference).

| module | reference section(s) | owner |
|-|-|-|
| `a-market.js` | sec-A (market data, LED board + ticker canvases) | worker A |
| `b-scene.js`  | sec-B (renderer, room, signs, ad board, benches, seats, marker) | worker B |
| `c-ants.js`   | sec-C + sec-C2 (ant model, labels, bubbles, lot ticket, sticks/spear/bag, shop + 창구 desks, hat, shades, item look table, `class Avatar`) | worker C |
| `d-items.js`  | sec-D (`makeItemKit`, `bakeItem`, picket, `itemTpl`, `avatarSeq`) | worker D |
| `e-me.js`     | sec-E (me/player, camera, input, 평단 입력, 커피값, 후원 모자) | worker E |
| `f-net.js`    | sec-F + sec-F2 (socket, state sync, chat, toast, chat log, block list, peers, gate) | worker F |
| `g-koru.js`   | sec-G (도토리, 30분 예측, 인벤토리, 편의점, 후원 전용 창구, 접속 보상 티켓 ring) | worker G |
| `h-hud.js`    | sec-H (HUD + render loop, 클럽) | lead |
| `server/index.mjs` | infers the room protocol from the client sections | worker S |

## Module shape (mandatory)

```js
import { G, $ } from './g.js';
const T = window.THREE;
// 1) module evaluation: ONLY declarations (functions, classes, constant tables that need nothing from other modules).
function foo(){ ... }
class Avatar { ... }
// 2) register every SHARED name (see list below) that this module owns:
Object.assign(G, { foo, Avatar /* , ... */ });
// 3) every top-level statement of the reference section (building meshes, reading localStorage, DOM listeners,
//    timers, fetches, consts computed from other modules) goes in init(), in the reference order:
export function init(){ ... G.someConst = someConst; ... }
```

* main.js imports all modules first (so every shared *function* is on G before any init runs), then calls
  `init()` of a, b, c, d, e, f, g, h in that order. b-scene's `init()` returns `false` when THREE/WebGL is missing.
* Inside your own module call your own functions directly. For a name owned by ANOTHER module always go through
  `G.name` at call time (never destructure/cache at module evaluation).
* Shared values created in init (objects, meshes, DOM elements, Sets/Maps) are published with `G.name = value` as
  soon as they exist (before anything that may need them).
* Shared names that get REASSIGNED (`let` in the reference: `roomCount roomState renderer floorMesh markerT picketTex0
  avatarSeq hostName target ws roomNo blocked logSel srvSkew atShop msgAt`) must live only on G: the owner reads and
  writes `G.ws` etc. everywhere, no local copy.
* `$` comes from g.js. `T` is `window.THREE`. Config on G: `BRAND COIN HOME_URL API_BASE WS_BASE PAY_URL PAY_QR IG_HANDLE IG_URL`.
* If you discover you need a shared name that is not in the list below, use `G.name` anyway and say so in your report.

## Branding / third-party rules

* User-visible "코루라이브" → `G.BRAND` ("개미라이브"); the currency "코루" → `G.COIN` ("도토리"). Both end in a vowel
  like the originals, so particles (를/는/가) stay the same. The operator's in-room name is `G.BRAND`.
* Code identifiers (KORU, koruNum, gaemi-* localStorage keys, CSS classes) stay as they are.
* No korulive.com / api.korulive.com / KakaoPay / Instagram URLs: use `G.API_BASE + '/gaekjang/prices'`,
  `G.API_BASE + '/anchor'`, `G.WS_BASE + '/gaekjang/ws?...'`, `G.HOME_URL`, `G.PAY_URL`, `G.IG_URL`.
  Hyperliquid's public API (api.hyperliquid.xyz) is fine for the client fallbacks.
* No third-party media: no club.mp3 (synthesize the club sound with WebAudio), no ad images (ads.json ships empty `[]`).
* Write the code yourself: restructure, rename locals, drop the reference's long authoring comments (keep short
  useful ones, in English or Korean). Do NOT paste reference blocks verbatim. But keep every number that shapes the
  look and behaviour (sizes, positions, colours, fonts, timings, limits, texts shown to users) so the result is
  visually and behaviourally ~identical.

## Shared names (owner section: name[sections that use it])
F covers F+F2, C covers C+C2.

    A: $[BCEFGH] reduceMotion[CH] STOCKS[H] STOCK_BY[CE] SOXL[GH] hasOwn[CEFG] AVG_MAX[E] cleanAvg[CEF] cleanQty[E] KST[B] M[GH] markDirty[FH] signDir[CE] STATUS_TEXT[H] view[CEH] usView[H] usd[GH] won[CEGH] fmtPct[EH] kstHM[FG] UI[BCD] COL[BC] runs[B] BW[B] BH[B] bc[B] bx[CF] ROOMS[F] roomCount[F] roomState[F] drawBoard[H] soxlCanvas[B] soxlStatus[H] drawSoxl[H] tc[BH] tx[F] drawTicker[H]
    B: T[CDEFH] canvas[ACDEFGH] renderer[H] scene[CH] camera[EFH] keyLight[H] boardLight[H] canvasTex[CDE] ROOM[CEFH] RX[H] RZ[H] floorMesh[E] TICKER[H] buildSigns[H] boardTex[H] board[DH] gc[CD] glowMat[H] glow[CDFG] soxlTex[H] soxlGlowMat[H] tickerTex[H] IG_HANDLE[H] adText[E] drawAd[H] openAdLink[E] ADS[H] adsState[E] applyAds[H] adTargets[E] loadAds[H] SEAT_Y[C] seats[E] seatMesh[E] marker[EH] markerT[EH]
    C: rrect[A] BODY[EF] SPH[E] avgLabel[E] EMOTES[EF] buildBubbles[H] lotMe[F] buildLot[H] lin[DE] ITEMS[G] ITEM_OF[FG] ITEM_BY_ID[E] WEAR[EG] SLOT_VERB[F] fitsSlot[E] eul[EFG] eun[F] SHOP[E] shopHits[E] drawShopText[H] inShop[H] DESK2[E] deskHits[E] drawDeskText[H] HAT[H] drawHat[H] bakeGeo[E] place[E] SHADES[E] ITEM_FX_AT[D] Avatar[EF]
    D: picketTex0[H] drawPicket[H] itemTpl[C] avatarSeq[C]
    E: saveMe[FG] CODE_RE[F] me[FG] player[CFGH] hostName[FGH] KORU[FG] LOTTO_MAX[G] LOTTO_PCT[G] LOTTO_WIN[G] LOTTO_ITEM[G] RING[FG] owns[FG] myItem[FG] wearMine[FG] shopKeeper[H] agent[H] target[F] angleLerp[F] wrapA[F] keys[F] SPEED[F] updatePlayer[H] baseFov[H] updateCamera[H] dropHint[FG] closeAdCard[B] avgPanel[GH] avgPrice[H] avgPlaceholder[H] renderPnl[H] closeAvg[FG] coffeePanel[G] closeCoffee[FG] setMyHat[F] toggleHat[G] toggleShades[G] thankForHat[F]
    F: others[H] ws[G] roomNo[A] blocked[EGH] isOpen[G] sendState[EGH] sendEmote[E] chatBar[E] chatInput[E] toastEl[E] toast[EGH] toggleItem[G] blockedPanel[E] logSel[E] addLog[EG] renderLog[E] num[A] opNote[GH] drop[GH] placeLotMe[H] updateOthers[H]
    G: predPanel[E] invPanel[E] pred[F] srvSkew[FH] atShop[H] srvNow[B] renderKoru[EFH] closePred[E] openInv[E] closeInv[E] closeKoruPanels[EF] consultPanel[E] openConsult[E] closeConsult[E] onTally[F] consultRecheck[EF] onTallyRefused[F] onVoted[F] onVoteRefused[F] onPred[F] onPres[F] onKoru[F] onBuyRefused[F] onLottoRefused[F] ringNow[F]
    H: resize[FG] CLUB[C] msgAt[F] onClub[F] onClubRefused[F]
    total decl 768
