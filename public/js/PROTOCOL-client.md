# 객장 room protocol: client side (as f-net.js sends / handles it)

Text frames, JSON objects with a type field `t`, except the bare keepalive strings `ping` / `pong`.

## Connect

`G.WS_BASE + '/gaekjang/ws?room=<n>&k=<pageKey>&d=<deviceKey>&v=2'`

- `room`: 1..ROOMS (starts at 1; moves to the next room on `full`).
- `k`: 32 hex chars, random per page load. A reconnect with the same k retires the old connection first.
- `d`: 32 hex chars, random per browser, kept in localStorage `gaemi-dev`. Used for the 1-minute chat wait, chat
  spacing and the 12-hex speaker key `sk` handed to others.
- `v=2`: the page knows the "other tab" notice (close 4003), so the room may let this browser's other tabs go.
- Local pages only (`file:`, localhost, 127.0.0.1, [::1]): `?ws=ws://host:port` overrides the base.

## Client -> server

| msg | fields | when |
|-|-|-|
| `ping` (raw string) | | every 25 s while connected; also on tab re-show if nothing heard for 30 s |
| `{t:'s'}` | only changed fields since last send (all of them right after `hello`): `n` name (str), `c` body color (int), `x` `z` position (2 decimals; a jump > 1.5 is sent in 1.5 steps), `r` heading (rad, 2 decimals), `s` sitting 0/1, `g` hand prop (0 none, 1 응원봉, 2 죽창, 3 가방, or item id), `b` `k` `w` wear slot item ids (0 = none), `h` hat shown 1/0, `o` shades shown 1/0, `a` 평단 `[stockSymbol, price]` or `null` | at most every 150 ms; `a` at most every 1.5 s; skipped if bufferedAmount > 64 KB |
| `{t:'e', e}` | `e`: emote id (key of EMOTES) | at most every 600 ms |
| `{t:'c', m}` | `m`: chat text, cleaned, <= 30 chars (code points) | at most every 3 s. Operator commands (`/커피 코드`, `/커피취소 코드`, `/money 코드`, `/내보내기 이름`, nickname switch) travel as ordinary `c` lines; the server interprets them. `/응원봉` `/죽창` `/가방` never go out as chat (they change `g`) |

Sent by other modules over `G.ws` (listed for completeness): `{t:'kq'}`, `{t:'tq'}`, `{t:'v', r, s, v}`,
`{t:'ls'}`, `{t:'lq'}`, `{t:'buy', i}` (g-koru), plus whatever h-hud sends for the club.

## Server -> client

| t | fields used | handling |
|-|-|-|
| `pong` (raw) | | only refreshes lastHeard (any frame does) |
| `hello` | `id` my peer id; `room` int; `peers[]` full peer states (below) plus `e` emote id + `et` emote start (server ms); `now` server ms; `count` heads; `chat` `'on'/'off'`; `chatAt` server ms when I may start chatting (default now+60 s); `canChat` bool; `sk` my 12-hex speaker key; `log[]` `{n, sk, m, t, hat:1?}` (last 20); `host` operator name string or absent; `club` object (-> G.onClub(club, true)); `code` my 후원 code (CODE_RE); `hat` 1 = I wear the 후원 모자 | rebuild peers, head count, chat state, log, host name, srvSkew = Date.now()-now; then sends full `s` |
| `tick` | `up[]` peer states / diffs; `emo[]` `{id, e, et}`; `lot[]` `{id, w}` (w 0..99, ticket result over that ant); `chat[]` `{id, m, hat:1?}` (my own id -> my bubble + log); `left[]` ids; `count` int | |
| `full` | `cap` int (default 100), `why` `'ip'` optional | try next room after 300 ms; all full -> gate, retry every 20 s +-25 % |
| `cx` | `why` one of `wait slow same long blocked off nodev cmd`; `left` ms (for wait / slow) | chat refused: toast, give the text back |
| `me` | `host` string or absent | operator name on/off for me |
| `hat` | `on` bool | 후원 모자 given / taken |
| `gift` | `code`, `bad` bool, `on` bool, `had` bool, `live` num, `miss` num | operator's /커피 result |
| `money` | `code`, `bad` bool, `got` int, `b` int balance, `live` num, `miss` num | operator's /money result |
| `gotx` | | operator note: test coin unavailable |
| `kick` | `n` name, `k` int count kicked | operator's /내보내기 result |
| `kicked` | | I was put out; the following close shows the "내보냈어요" gate |
| `koru` `pred` `pres` `voted` `vx` `bx` `lx` `tally` `tx` | (g-koru) | -> G.onKoru / onPred / onPres / onVoted / onVoteRefused / onBuyRefused / onLottoRefused / onTally / onTallyRefused |
| `club` / `clubx` | (h-hud) | -> G.onClub(m, false) / G.onClubRefused(m) |

Peer state (in `hello.peers`, `tick.up`): `id` (required), `n`, `c` int, `x`, `z`, `r`, `s` 0/1, `g`, `b`, `k`, `w`,
`hat` 1/0, `so` 1 = shades off, `a` `[s, p]` or null, `sk` 12 hex. A new ant needs `n` (str), `c` (int), `x`, `z`
(numbers); afterwards only the present fields apply. A changed `c` rebuilds the model. Positions are clamped to ROOM.

## Close codes

- `4001`: room full (same as `full` without fields).
- `4003`: another tab of this browser came in -> "다른 창에서 객장에 들어왔어요" gate, no auto-retry until the button.
  With reason `'kicked'` (or after a `{t:'kicked'}`), or code `4004`: "운영자가 잠시 내보냈어요" gate.
- anything else: keep peers 15 s, retry with backoff 1, 2, 4 .. 30 s (x0.6..1.0 jitter).
- Client closes with 1000 (leaving / hidden 2 min / full) or 4000 (dead link: nothing heard for 70 s, or 5 s after a
  re-show ping).
