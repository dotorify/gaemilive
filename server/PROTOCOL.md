# 객장 server

One Node process, one port (`PORT`, default 8810): static files, the market feed and the rooms.

```
npm start                                  # node server/index.mjs
PORT=8810 OPERATOR_DEVICE=<32-hex> DEMO_VISITORS=36 node server/index.mjs
```

| file | what |
|-|-|
| `index.mjs` | HTTP (static `public/`, `/gaekjang/prices`, `/anchor`, `/healthz`), WebSocket upgrade, keepalive |
| `prices.mjs` | the market feed, refreshed once a minute, cached in memory; anchor kept in `data/anchor.json` |
| `rooms.mjs` | rooms, presence, chat, 도토리(코루), tickets, 30분 예측, 편의점, 후원 모자, operator commands, 클럽 |
| `demo.mjs` | demo visitors in room 1 |
| `shared.mjs` | tables shared with the page (names, ITEMS, seats, limits, key hashing, chat filter) |
| `store.mjs` | `data/*.json` persistence (atomic, debounced 1.5 s, flushed on SIGINT/SIGTERM) |

## Environment

| var | default | |
|-|-|-|
| `PORT` | 8810 | |
| `OPERATOR_DEVICE` | (none) | the operator's browser key (localStorage `gaemi-dev`, 32 hex). That browser is the operator: its name is `BRAND`, it may use the `/` commands |
| `BRAND` | 개미라이브 | the operator's name in the room (= `G.BRAND`) |
| `DEMO_VISITORS` | 36 | demo ants in room 1 (0 = off, max 90) |
| `ROOMS` / `ROOM_CAP` | 2 / 100 | rooms × people (demo ants count; one leaves when a real ant needs the place) |
| `CHAT` | on | `off` → `hello.chat:'off'`, every line `cx off` |
| `START_COIN` | 0 | 도토리 a new browser starts with |
| `MONEY_STEP` / `MONEY_CAP` | 10 / 300 | `/money` gives this much, never above the cap |
| `IP_MAX` | 0 | >0: at most this many sockets per address (`full` with `why:'ip'`); `TRUST_PROXY=1` reads X-Forwarded-For |
| `KEY_SALT` | gaemi-gaekjang | salt for device hash / speaker key / 후원 code |
| `DATA_DIR` | `data/` | |
| `TEST_RING_MS`, `TEST_PRED_SLOT_MS`, `TEST_PRED_OPEN_MS` | | shorter clocks, for tests only |

Persisted: `data/users.json` (per hashed device: `b` balance, `i` owned-item bitmask, `l` tickets, `lp` ring ms, `first`
first visit, `code`, `hat` donor, `hostOff`), `data/chatlog.json` (last 20 lines per room), `data/pred.json` (the round
and its picks), `data/anchor.json` (KRX closes and the FX anchor pair). Raw device keys are never stored.

## HTTP

* `GET /gaekjang/prices` → 200 JSON (503 `{error:'not ready'}` before the first good refresh), `Cache-Control: max-age=20`
  ```
  { stats:   { "xyz:SMSN": {markPx, prevDayPx, oraclePx, midPx, funding, openInterest, dayNtlVlm}, "xyz:SKHX", "xyz:KR200",
               "xyz:SOXL", "BTC": {markPx, prevDayPx} },
    history: { "xyz:SMSN": [[ms, close], …60], "xyz:SKHX", "xyz:SOXL" },
    candles: { "xyz:SMSN": [[ms, o, h, l, c], …60, the minute now last], "xyz:SKHX", "xyz:SOXL" },
    anchor:  { samsungKsClose, hynixKsClose, kospiClose, kospi200Close, usdKrwAnchor, usdtKrwAnchor, usdtKrwLivePct24h },
    fxRate,  // Bithumb USDT/KRW now (= usdtKrwLive)
    cachedAt }
  ```
* `GET /anchor` → the anchor object plus `usdtKrwLive`, `updatedAt`.
* Static: `public/` (`/` → `index.html`, directories → their `index.html`), MIME by extension, ETag/304, paths resolved
  inside `public/` only (traversal → 404/403), anything that is not a URL → 400.

Sources (all public, no key): Hyperliquid `POST /info` (`metaAndAssetCtxs` dex `xyz`, `candleSnapshot` 1m for
xyz:SMSN/SKHX/SOXL, `allMids` + a 5m candle 24 h ago for BTC), Bithumb `public/ticker/USDT_KRW`, Naver
`m.stock.naver.com/api/stock/005930|000660/basic`, `/api/index/KOSPI|KPI200/basic`, `api.stock.naver.com/marketindex/exchange/FX_USDKRW`
(every 5 min). KRX closes: during the session (`marketStatus:'OPEN'`) the previous close (price − change), otherwise
the last close. The FX pair: whenever 하나은행 posts a new USD/KRW (`localTradedAt` changes) it is stored with Bithumb's
USDT/KRW of that moment, so the page's `usdt × usdKrwAnchor / usdtKrwAnchor` equals USD/KRW on weekdays and follows USDT
on nights and weekends. Any source failing keeps its last value.

## WebSocket `/gaekjang/ws?room=<n>&k=<page key>&d=<device key>&v=2`

Text frames: JSON with `t`, or the bare strings `ping` → `pong`. Max frame 4 KB, ~30 messages/s per socket.
The server pings every 30 s and drops a socket silent for 90 s.

Keys: `d` (32 hex) is hashed; from it come `sk` (12 hex speaker key, shown to others), the 후원 `code` (6 chars of
`ABCDEFGHJKMNPQRSTUVWXYZ2-9`), the 1-minute wait and the balances. No valid `d`: the ant may walk, but chat / picks /
buying / tickets answer `nodev` (`hello.canChat:false`).

### Joining
1. Another socket with the same `k` (the page reconnecting) is closed 4000; another socket with the same device (another
   tab, any room) is closed **4003 `elsewhere`**.
2. Room full (`count ≥ ROOM_CAP`, demo ants included unless one can leave) → `{t:'full', cap}` then close 4001.
3. `hello`, then `koru` (full). The ant becomes visible to the others once its first whole state (`n c x z`) arrives.

### Client → server
| msg | rules |
|-|-|
| `{t:'s', n,c,x,z,r,s,g,b,k,w,h,o,a}` (any subset) | `n` must be one of ADJ×NOUN (else kept / a name from the device hash); `c` mod 6; `x z` clamped to the room and moved at most 2 per message; `r` wrapped; `g b k w` only owned items that fit the slot, else 0; `h` (cap shown) → `hat` = donor && h; `o` (shades shown) → `so` = 1 when `o:0`; `a` = `[SMSN|SKHX, 10000..9999999]` or null; 평단 changes closer than 1 s wait and the last one goes out after the second. Only changed fields are relayed |
| `{t:'e', e}` | `gazua` / `shoulder`, one per 400 ms |
| `{t:'c', m}` | cleaned like the page; refusals `{t:'cx', why, left?}`: `off`, `nodev`, `cmd` (starts with `/`, not the operator), `long` (>30), `wait` (+`left` ms; 1 min after the device's first visit), `slow` (+`left`; 3 s gap), `same` (same text within 30 s), `blocked` (links, phone numbers, e-mail, 카톡/텔레그램/리딩방…, swearing) |
| `{t:'kq'}` | → `koru` full (1/s) |
| `{t:'buy', i}` | `bx` `bad` / `have` / `slow` / `poor` (+`b`,`i`) or `koru` with `bought:i` |
| `{t:'lq'}` | ticket when the ring is full: `koru` `{tk:1, lp:0}`; `lx` `full` (6 held) / `early` (+`lp`) / `slow` |
| `{t:'ls'}` | scratch: `koru` `{won:0|1}` (10 % → +1), the room sees `tick.lot`; `lx none` / `slow` |
| `{t:'v', r, s, v}` | pick (one stock a round, a new pick replaces): `voted {r, p}`; `vx` `bad` / `closed` / `slow` / `nodev` |
| `{t:'tq'}` | 후원 창구 tally (donor or operator): `tally`; `tx sup` / `slow` |

### Server → client
| t | fields |
|-|-|
| `hello` | `id room count now peers[] chat canChat chatAt sk log[] host? club? code hat` — peers are full states (below) plus `e et` when an emote started < 10 s ago; `log` = last 20 `{n, sk, m, t, hat}` |
| `tick` (every 100 ms when something happened) | `up[]` (a new ant: full state; then only changed fields), `emo[] {id,e,et}`, `lot[] {id,w}`, `chat[] {id,m,hat?}` (the speaker gets its own line too), `left[]`, `count` |
| `full` | `cap`, `why:'ip'?` |
| `cx` `vx` `bx` `lx` `tx` | refusals (above) |
| `koru` | `b i l` always; `full:true lp le cur mine` (after hello, `kq`); `bought`, `tk lp`, `won`, `got` (operator's own `/money`), `gift` (someone's `/money` for me) |
| `pred` | `cur {id, at, until, end, ref{SMSN,SKHX: 원, SOXL: $}}` — to everyone, on the hour and half hour |
| `pres` | `last {id, end, ref, out{s: 1|-1|0}}`, plus `mine [got, balance, picks]` for browsers that picked; a stock missing from `out` = 무효 |
| `voted` `tally` | `{r, p}` / `{cur{id,until,end}|null, n{s:[up,down]}}` |
| `hat` | `{on}` (my 후원 모자 given/taken) |
| `me` | `{host?}` operator name on/off |
| `gift` `money` `kick` `gotx` | operator command results |
| `kicked` | then close 4003 `kicked` |
| `club` / `clubx` | `{at, dur:17000, in, why?:{label}}` to every room / `{left}` seconds |

Peer state: `{id, n, c, x, z, r, s, g, b, k, w, hat, so, a, sk}`.

### Game rules
* **도토리(코루)** per device. **접속 보상 티켓**: the ring counts time with a visible ant in any room (once per
  device), 10 min a ticket (`le`), at most 6 held; scratching: 10 % → +1.
* **30분 예측**: a round opens at :00 and :30 (server clock) with the board prices of the moment as `ref`
  (삼성전자/SK하이닉스 in 원 floored to 100 like the board, SOXL in $). Picks for the first 3 minutes. At `end` the
  prices are fetched again; up/down vs `ref` (equal → 보합 0); a right pick pays 1. A round whose end passed while the
  server was down is void. If the server starts within a round's first 3 minutes the round opens late.
* **편의점**: the page's 20 items, same ids/prices; a bought item's bit goes into `i`.
* **후원 모자**: the operator's `/커피 CODE` marks that device a donor (persisted; `hat` in hello; `hat:1` on its ant
  while it shows it; `hat:1` on its chat lines), `/커피취소 CODE` takes it back.
* **클럽**: `/클럽`, or automatically when 삼전/하닉/SOXL rise ≥ 1 % between two minute refreshes (at most every 30 min,
  `why.label` 삼전/하닉/SOXL).

### Operator commands (chat lines from `OPERATOR_DEVICE`; they skip the wait/gap rules)
| line | reply |
|-|-|
| `/커피 CODE`, `/커피취소 CODE` | `gift {code, on, had, live, miss:0}` or `{bad:true, code}`; the donor gets `hat` |
| `/money` | own balance +`MONEY_STEP` up to `MONEY_CAP`: `koru {got}` |
| `/money CODE [n]` | `money {code, got, b, live, miss:0}` or `{bad:true, code}`; the target gets `koru {gift}` |
| `/내보내기 이름` | every ant of that name in any room (demo ants too): `kicked` + close 4003 `kicked`; `kick {n, k}` |
| `/클럽` | `club` to all rooms, or `clubx {left}` |
| `/운영` (or `/닉네임`) | toggles the operator name: `me {host}` / `me {}` (default on) |
| other `/…` | `cx cmd` |

## Not known from the client (choices made here)
* How the operator name is switched in the original (the page only handles `{t:'me'}`): here `/운영`, default on.
* Exact `/money` amounts and cap, the starting balance (0), the 'same' window (30 s), the blocked-word list,
  the chat `wait` for the operator (skipped), the rate limits of `buy`/`lq`/`ls`/`tq` (the page only names `slow`).
* What "penalises 평단 changes closer than 1 s" did: here the change is delayed, not dropped.
* Which stocks enter a round (here: every one with a price), and when a round is void (stale prices > 3 min at the end).
* The auto-club trigger beyond "a stock up 1 % in a minute".
* `miss` (rooms not reached) is always 0: every room lives in this process.
