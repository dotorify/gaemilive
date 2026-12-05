// a-market: market data (once a minute) + the LED board, the SOXL screen and the ticker tape (2D canvases → textures).
//
// Data: one GET of our server's /gaekjang/prices
//   { stats: { "xyz:SMSN": { markPx, prevDayPx }, "xyz:SKHX", "xyz:KR200", "xyz:SOXL", "BTC" },
//     history: { coin: [[ms, $], …] }, candles: { coin: [[ms, o, h, l, c], …] },
//     anchor: { samsungKsClose, hynixKsClose, kospiClose, kospi200Close, usdKrwAnchor, usdtKrwAnchor, usdtKrwLivePct24h },
//     fxRate, cachedAt }
// Whatever the feed hasn't brought for 90 s is fetched directly (Hyperliquid public API, our /anchor).
//   환율   = usdtKrwLive × usdKrwAnchor / usdtKrwAnchor
//   주가   = markPx × 환율 (floored to 100원), change vs. the KRX close
//   코스피 = KR200 × kospiClose / kospi200Close, change = KR200 / kospi200Close - 1
//   BTC / SOXL: dollars, change vs. 24 h ago (prevDayPx)
import { G, $ } from './g.js';

// ---------------------------------------------------------------- tables
const mkChart = o => Object.assign({ px: null, pxAt: 0, line: [], lineAt: 0, cdl: [], cdlAt: 0, shown: null }, o);
const STOCKS = [
  mkChart({ code: 'SMSN', short: '삼전', coin: 'xyz:SMSN', name: '삼성전자', pair: 'SMSN/USDC', closeKey: 'samsungKsClose', close: null }),
  mkChart({ code: 'SKHX', short: '하닉', coin: 'xyz:SKHX', name: 'SK하이닉스', pair: 'SKHX/USDC', closeKey: 'hynixKsClose', close: null }),
];
const STOCK_BY = { SMSN: STOCKS[0], SKHX: STOCKS[1] };
// SOXL: its own screen, dollars, vs. its price 24 h ago. at: last price from anywhere; feedAt: last from the feed
const SOXL = mkChart({ coin: 'xyz:SOXL', name: '디렉시온 미국 반도체 3배 ETF', pair: 'SOXL/USDC', about: 'SOXL',
  ref: null, at: 0, feedAt: 0, dirty: true });
const CHARTS = [...STOCKS, SOXL];
// the 코인장 (Bithumb, won, vs. 24 h ago): the first two on the coin board, the third on its own screen. Names follow the
// feed's keys (KRW_COINS on the server)
const COIN_NAMES = { BTC: '비트코인', ETH: '이더리움', XRP: '엑스알피', SOL: '솔라나', DOGE: '도지코인', ADA: '에이다', SUI: '수이', TRX: '트론', LINK: '체인링크',
  BCH: '비트코인 캐시', AVAX: '아발란체', DOT: '폴카닷', SHIB: '시바이누', ETC: '이더리움 클래식', USDT: '테더' };
const KC = { list: ['BTC', 'ETH', 'XRP'].map(k => mkChart({ code: k, name: COIN_NAMES[k] || k, pair: k + '/KRW', ref: null, at: 0 })), dirty: true };

const AVG_MAX = 9999999, QTY_MAX = 9999999;
const HL_INFO = 'https://api.hyperliquid.xyz/info';
const KR200 = 'xyz:KR200';
const PRICE_MS = 60000, LINE_SPAN = 3600000;
const STALE_MS = 150000;       // → "일부 지연"
const FEED_GRACE_MS = 90000;   // feed silent this long → fetch directly
const KST = 9 * 3600 * 1000;
const ROOMS = 1;

const M = { usdt: null, kr200: null, anchor: null, pricesAt: 0, anchorAt: 0, pricesFeedAt: 0, anchorFeedAt: 0, feedAt: 0, started: 0, dirty: true };
const BTC = { px: null, ref: null, pxFeedAt: 0, refFeedAt: 0 };
const STATUS_TEXT = { live: '1분마다 갱신', connecting: '연결 중', partial: '일부 지연', down: '연결 안 됨' };

const LED = '"DotGothic16", ui-monospace, Menlo, monospace';
const UI = '"IBM Plex Sans KR", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
const COL = { up: '#ff4d57', down: '#3f8cff', flat: '#c9c3b6', led: '#ffb547', live: '#3ad07a', muted: '#8f897d',
  grid: 'rgba(236,231,220,0.09)', text: '#ece7dc', panel: '#0a0c0e', ink: '#050607', rule: 'rgba(255,181,71,0.28)' };

const BW = 2600, BH = 1270, PANEL = BW / 2, HEAD = 236, FOOT = BH - 88;
const PCT_FS = 80, PCT_GAP = 26;

const nf0 = new Intl.NumberFormat('ko-KR');
const nf1 = new Intl.NumberFormat('ko-KR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const usd = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const usd0 = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });

// canvases (made in init)
let bc = null, bx = null, boardDots = null;
let soxlCanvas = null, sox = null, soxlDots = null;
let tc = null, tx = null, tickerDots = null;
let coinCanvas = null, cbx = null, coinDots = null, coin3Canvas = null, cx3 = null, coin3Dots = null;

// ---------------------------------------------------------------- small helpers
function hasOwn(o, k){ return typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k); }
// a 평단 is { s: 'SMSN' | 'SKHX', p: won }
function cleanAvg(a){
  if (!a || typeof a !== 'object' || !hasOwn(STOCK_BY, a.s)) return null;
  return Number.isInteger(a.p) && a.p >= 1e4 && a.p <= AVG_MAX ? { s: a.s, p: a.p } : null;
}
function cleanQty(q){ return Number.isInteger(q) && q >= 1 && q <= QTY_MAX ? q : null; }
function markDirty(){ M.dirty = true; }
function numOrNull(v){ const n = parseFloat(v); return isFinite(n) ? n : null; }
function posNum(v){ const n = numOrNull(v); return n != null && n > 0 ? n : null; }
function isObj(v){ return v && typeof v === 'object' && !Array.isArray(v) ? v : null; }
const validMs = t => typeof t === 'number' && isFinite(t) && t > 0;

// Hyperliquid candle object → {t,o,h,l,c,v} or null
function parseCandle(c){
  if (!c || typeof c.t !== 'number') return null;
  const o = +c.o, h = +c.h, l = +c.l, cl = +c.c, v = +c.v;
  if (!(o > 0 && h > 0 && l > 0 && cl > 0)) return null;
  return { t: c.t, o, h, l, c: cl, v: isFinite(v) ? v : 0 };
}
// [[ms, $], …] → sane points, oldest first
function parseLine(arr){
  if (!Array.isArray(arr)) return null;
  const pts = [];
  for (const q of arr){
    if (!Array.isArray(q) || !validMs(q[0])) continue;
    const y = posNum(q[1]);
    if (y != null) pts.push([q[0], y]);
  }
  pts.sort((a, b) => a[0] - b[0]);
  return pts;
}
// [[ms, o, h, l, c], …] → sane candles, oldest first, one per minute (a repeated minute keeps the later one)
function parseCandles(arr){
  if (!Array.isArray(arr)) return null;
  const byT = new Map();
  for (const q of arr){
    if (!Array.isArray(q) || !validMs(q[0])) continue;
    const o = posNum(q[1]), h = posNum(q[2]), l = posNum(q[3]), c = posNum(q[4]);
    if (o == null || h == null || l == null || c == null) continue;
    if (h < Math.max(o, c) || l > Math.min(o, c)) continue;
    const v = q.length > 5 ? numOrNull(q[5]) : null;   // (coins also bring the minute's volume)
    byT.set(q[0], v != null && v >= 0 ? [q[0], o, h, l, c, v] : [q[0], o, h, l, c]);
  }
  return [...byT.values()].sort((a, b) => a[0] - b[0]);
}

// ---------------------------------------------------------------- fetching
// every request is abandoned after 8 s
async function getJSON(url, opts){
  const ac = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = ac ? setTimeout(() => ac.abort(), 8000) : 0;
  try {
    const res = await fetch(url, Object.assign({ cache: 'no-store' }, opts, ac ? { signal: ac.signal } : null));
    if (!res.ok) throw new Error(url + ' HTTP ' + res.status);
    return await res.json();
  } finally { clearTimeout(timer); }
}
function hlPost(body){
  return getJSON(HL_INFO, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
}
// one request of each kind in flight at a time
const busy = {};
async function once(kind, fn){
  if (busy[kind]) return;
  busy[kind] = true;
  try { await fn(); } finally { busy[kind] = false; }
}

function applyAnchor(a, live){
  const pos = v => (typeof v === 'number' && isFinite(v) && v > 0 ? v : null);
  const fxPct = a.usdtKrwLivePct24h;
  M.anchor = {
    kospiClose: pos(a.kospiClose),
    kospi200Close: pos(a.kospi200Close),
    fxPct: typeof fxPct === 'number' && isFinite(fxPct) ? fxPct : null,
  };
  const lv = pos(live) ?? pos(a.usdtKrwLive) ?? pos(a.usdtKrwAnchor);
  const usdK = pos(a.usdKrwAnchor), usdtK = pos(a.usdtKrwAnchor);
  if (lv) M.usdt = usdK && usdtK ? lv * usdK / usdtK : lv;
  for (const s of STOCKS) s.close = pos(a[s.closeKey]) ?? s.close;
  M.anchorAt = Date.now();
  markDirty();
}

// the feed; a failure, a missing part or an older copy leaves that part as it is
async function pollPrices(){
  try {
    const d = await getJSON(G.API_BASE + '/gaekjang/prices');
    const stats = isObj(d && d.stats);
    const at = stats && validMs(d.cachedAt) ? d.cachedAt : 0;
    if (!stats || (at && at < M.feedAt)) return;
    const now = Date.now();
    const stat = k => isObj(hasOwn(stats, k) ? stats[k] : null);
    const markOf = k => { const o = stat(k); return o ? posNum(o.markPx) : null; };

    let got = false;
    for (const s of STOCKS){
      const v = markOf(s.coin);
      if (v != null){ s.px = v; s.pxAt = at; got = true; }
    }
    M.kr200 = markOf(KR200) ?? M.kr200;

    const sx = stat(SOXL.coin);
    if (sx){
      const px = posNum(sx.markPx), ref = posNum(sx.prevDayPx);
      if (px != null) Object.assign(SOXL, { px, pxAt: at, at: now, feedAt: now, dirty: true });
      if (ref != null){ SOXL.ref = ref; SOXL.dirty = true; }
    }
    const b = stat('BTC');
    if (b){
      const px = posNum(b.markPx), ref = posNum(b.prevDayPx);
      if (px != null){ BTC.px = px; BTC.pxFeedAt = now; }
      if (ref != null){ BTC.ref = ref; BTC.refFeedAt = now; }
    }

    const hist = isObj(d.history);
    if (hist) for (const s of CHARTS){
      const line = parseLine(hasOwn(hist, s.coin) ? hist[s.coin] : null);
      if (line && line.length >= 2){ s.line = line; s.lineAt = now; if (s === SOXL) SOXL.dirty = true; }
    }
    const c15 = isObj(d.candles15);
    if (c15) for (const s of CHARTS){
      const cs = parseCandles(hasOwn(c15, s.coin) ? c15[s.coin] : null);
      if (cs && cs.length >= 2){ s.c15 = cs; s.c15At = now; if (s === SOXL) SOXL.dirty = true; }
    }
    const cand = isObj(d.candles);
    if (cand) for (const s of CHARTS){
      const cs = parseCandles(hasOwn(cand, s.coin) ? cand[s.coin] : null);
      if (cs && cs.length >= 2){ s.cdl = cs; s.cdlAt = now; s.lineAt = now; if (s === SOXL) SOXL.dirty = true; }
    }

    const coins = isObj(d.coins);
    if (coins){
      const keys = Object.keys(coins).filter(k => /^[A-Z0-9]{2,10}$/.test(k)).slice(0, 9);
      keys.forEach((k, i) => {
        const o = isObj(coins[k]); if (!o) return;
        let c = KC.list[i];
        if (!c || c.code !== k) c = KC.list[i] = mkChart({ code: k, name: COIN_NAMES[k] || k, pair: k + '/KRW', ref: null, at: 0 });
        const px = posNum(o.px), ref = posNum(o.ref), cs = parseCandles(o.cdl);
        if (px != null) Object.assign(c, { px, pxAt: at || now, at: now });
        if (ref != null) c.ref = ref;
        for (const f of ['hi24', 'lo24', 'val24', 'vol24']){ const v = numOrNull(o[f]); c[f] = v != null && v >= 0 ? v : null; }
        if (cs && cs.length >= 2){ c.cdl = cs; c.cdlAt = now; c.lineAt = now; }
      });
      KC.dirty = true;
    }
    const an = isObj(d.anchor);
    const okNum = v => typeof v === 'number' && v > 0;
    if (an && okNum(an.usdKrwAnchor) && okNum(an.usdtKrwAnchor)){
      applyAnchor(an, d.fxRate);
      M.anchorFeedAt = now;
    }
    if (isObj(d.krx)) M.krx = d.krx;
    if (isObj(d.mkt)){ M.mkt = d.mkt; M.mktAt = now; }
    if (Array.isArray(d.wall)) M.wall = d.wall.filter(w => w && typeof w.k === 'string' && posNum(w.px) != null);   // the wall band
    if (Array.isArray(d.news)) M.news = d.news.filter(n => n && typeof n.t === 'string').slice(0, 18);   // 시황룸 속보   // the ceiling ring's KOSPI / KOSDAQ / 고시 환율
    if (at) M.feedAt = at;
    if (got){ M.pricesAt = now; M.pricesFeedAt = now; }
    markDirty();
  } catch (e) {}
}

// fallback: Hyperliquid metaAndAssetCtxs (dex xyz) for the stocks + KR200 (kr) and/or SOXL (us)
async function pollMarks(kr, us){
  try {
    const d = await hlPost({ type: 'metaAndAssetCtxs', dex: 'xyz' });
    const meta = Array.isArray(d) ? isObj(d[0]) : null, ctxs = Array.isArray(d) ? d[1] : null;
    if (!meta || !Array.isArray(meta.universe) || !Array.isArray(ctxs)) return;
    const ctxOf = name => {
      const i = meta.universe.findIndex(u => u && u.name === name);
      return i >= 0 ? isObj(ctxs[i]) : null;
    };
    const markOf = name => { const c = ctxOf(name); return c ? posNum(c.markPx) : null; };
    if (kr){
      let got = false;
      for (const s of STOCKS){
        const v = markOf(s.coin);
        if (v != null){ s.px = v; s.pxAt = 0; got = true; }   // pxAt 0: no server time to place it on the chart
      }
      M.kr200 = markOf(KR200) ?? M.kr200;
      if (got){ M.pricesAt = Date.now(); markDirty(); }
    }
    if (us){
      const c = ctxOf(SOXL.coin);
      const px = c ? posNum(c.markPx) : null, ref = c ? posNum(c.prevDayPx) : null;
      if (px != null) Object.assign(SOXL, { px, pxAt: 0, at: Date.now(), dirty: true });
      if (ref != null){ SOXL.ref = ref; SOXL.dirty = true; }
    }
  } catch (e) {}
}
async function pollAnchor(){
  try {
    const a = await getJSON(G.API_BASE + '/anchor');
    if (isObj(a)) applyAnchor(a, null);
  } catch (e) {}
}
// fallback chart: Hyperliquid 1-minute candles for every chart the feed hasn't refreshed
async function pollLines(){
  const now = Date.now();
  const due = CHARTS.filter(s => now - s.lineAt >= FEED_GRACE_MS);
  await Promise.all(due.map(async s => {
    try {
      const d = await hlPost({ type: 'candleSnapshot', req: { coin: s.coin, interval: '1m', startTime: now - LINE_SPAN, endTime: now } });
      if (!Array.isArray(d)) return;
      const cs = d.map(parseCandle).filter(Boolean).sort((a, b) => a.t - b.t);
      s.line = cs.map(c => [c.t, c.c]);
      const cdl = parseCandles(cs.map(c => [c.t, c.o, c.h, c.l, c.c]));
      if (cdl.length >= 2){ s.cdl = cdl; s.cdlAt = Date.now(); }
      if (!s.c15At || now - s.c15At >= FEED_GRACE_MS){
        const d15 = await hlPost({ type: 'candleSnapshot', req: { coin: s.coin, interval: '15m', startTime: now - 15 * LINE_SPAN, endTime: now } });
        const c15 = Array.isArray(d15) ? parseCandles(d15.map(parseCandle).filter(Boolean).map(c => [c.t, c.o, c.h, c.l, c.c, c.v])) : null;
        if (c15 && c15.length >= 2){ s.c15 = c15.slice(-60); s.c15At = Date.now(); }
      }
      markDirty();
      if (s === SOXL) SOXL.dirty = true;
    } catch (e) {}
  }));
}
async function pollBtc(){
  try {
    const d = await hlPost({ type: 'allMids' });
    const v = isObj(d) ? posNum(d.BTC) : null;
    if (v != null){ BTC.px = v; markDirty(); }
  } catch (e) {}
}
// BTC 24 h ago: the 5-minute candle at that moment
async function pollBtcRef(){
  try {
    const t = Date.now() - 24 * 3600 * 1000;
    const d = await hlPost({ type: 'candleSnapshot', req: { coin: 'BTC', interval: '5m', startTime: t - 10 * 60000, endTime: t + 60000 } });
    const cs = Array.isArray(d) ? d.map(parseCandle).filter(c => c && c.t <= t).sort((a, b) => a.t - b.t) : [];
    if (cs.length){ BTC.ref = cs[cs.length - 1].c; markDirty(); }
  } catch (e) {}
}

// once a minute: the feed first, then the fallbacks for anything it hasn't brought for 90 s
async function pollMinute(){
  if (document.hidden) return;
  await once('prices', pollPrices);
  const now = Date.now(), stale = t => now - t >= FEED_GRACE_MS;
  const kr = stale(M.pricesFeedAt), us = stale(SOXL.feedAt);
  if (kr || us) once('marks', () => pollMarks(kr, us));
  if (stale(M.anchorFeedAt)) once('anchor', pollAnchor);
  if (CHARTS.some(s => stale(s.lineAt))) once('lines', pollLines);
  if (stale(BTC.pxFeedAt)) once('btc', pollBtc);
  if (stale(BTC.refFeedAt)) once('btcref', pollBtcRef);
}

// ---------------------------------------------------------------- views + formatting
function signDir(pct){
  if (pct == null || Math.abs(pct) < 0.005) return 'flat';
  return pct > 0 ? 'up' : 'down';
}
function floor100(v){ return Math.floor(v / 100) * 100; }
function won(v){ return nf0.format(Math.round(v)); }
function fmtPct(p){ return (p > 0 ? '+' : p < 0 ? '-' : '') + Math.abs(p).toFixed(2) + '%'; }
function arrow(d){ return d === 'up' ? '▲' : d === 'down' ? '▼' : '-'; }
function kstTime(ms){ return new Date(ms + KST).toISOString().slice(11, 19); }
function kstHM(ms){ return new Date(ms + KST).toISOString().slice(11, 16); }
function niceStep(raw){
  const p = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / p;
  return (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * p;
}

// 삼성전자/SK하이닉스: won, floored to 100원; the % uses the unfloored price
function view(s){
  const px = s.px, fx = M.usdt;
  const raw = px != null && fx != null ? px * fx : null;
  const p = raw != null ? floor100(raw) : null;
  const chg = p != null && s.close ? p - s.close : null;
  const pct = raw != null && s.close ? (raw / s.close - 1) * 100 : null;
  return { px, p, pct, chg, dir: signDir(pct) };
}
// SOXL: dollars, vs. 24 h ago
function usView(s){
  const px = s.px, pct = px != null && s.ref ? (px / s.ref - 1) * 100 : null;
  return { px, p: px, pct, chg: pct != null ? px - s.ref : null, dir: signDir(pct) };
}
function kospiView(){
  const a = M.anchor;
  if (!a || !a.kospiClose || !a.kospi200Close || M.kr200 == null) return null;
  const pct = (M.kr200 / a.kospi200Close - 1) * 100;
  return { v: M.kr200 * a.kospiClose / a.kospi200Close, pct, dir: signDir(pct) };
}
function btcView(){
  if (BTC.px == null) return null;
  const pct = BTC.ref ? (BTC.px / BTC.ref - 1) * 100 : null;
  return { v: BTC.px, pct, dir: signDir(pct) };
}
function fxView(){
  if (M.usdt == null) return null;
  const pct = M.anchor ? M.anchor.fxPct : null;
  return { v: M.usdt, pct, dir: signDir(pct) };
}

function status(){
  const now = Date.now();
  const px = now - M.pricesAt < STALE_MS, an = now - M.anchorAt < STALE_MS;
  if (px && an) return 'live';
  if (now - M.started < 9000) return 'connecting';
  return px || an ? 'partial' : 'down';
}
function soxlStatus(){
  const now = Date.now();
  if (now - SOXL.at < STALE_MS) return 'live';
  if (now - M.started < 9000) return 'connecting';
  return SOXL.px != null ? 'partial' : 'down';
}

// ---------------------------------------------------------------- drawing
function ledPattern(ctx, size, alpha){
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(0,0,0,' + alpha + ')';
  g.fillRect(0, 0, size, size);
  g.globalCompositeOperation = 'destination-out';
  g.beginPath(); g.arc(size / 2, size / 2, size * 0.37, 0, Math.PI * 2); g.fill();
  return ctx.createPattern(c, 'repeat');
}
// text runs mixing faces (LED digits + UI Hangul); returns the total width
function runs(x, parts, X, Y, align){
  let w = 0;
  for (const p of parts){ x.font = p.f; w += x.measureText(p.t).width; }
  let cx = align === 'right' ? X - w : align === 'center' ? X - w / 2 : X;
  x.textAlign = 'left';
  for (const p of parts){
    x.font = p.f; x.fillStyle = p.c; x.fillText(p.t, cx, Y);
    cx += x.measureText(p.t).width;
  }
  return w;
}

// how a panel shows money: won panels (vs. KRX close, USD note after the pair) or the dollar panel (vs. 24 h ago)
const KRW = { view, amt: won, tail: '원', since: '정규장 마감 대비', unit: '원', usdNote: true,
  pt: d => (M.usdt != null ? floor100(d * M.usdt) : null) };
const USD = { view: usView, amt: v => '$' + usd.format(v), tail: '', since: '24시간 대비', unit: '달러', usdNote: false, pt: d => d };

const COIN_M = { view: usView, amt: won, tail: '원', since: '24시간 대비', unit: '원', usdNote: false, pt: d => d };

function drawHeader(x, ox, s, st, m, v){
  x.fillStyle = COL.panel; x.fillRect(ox, 0, PANEL, HEAD);
  // name shrinks (down to 40px) so the pair stays on the panel
  x.font = '500 48px ' + UI;
  const room = PANEL - 44 - 24 - x.measureText(s.pair).width - 44;
  let nf = 64; x.font = '700 64px ' + UI;
  while (nf > 40 && x.measureText(s.name).width > room){ nf -= 2; x.font = '700 ' + nf + 'px ' + UI; }
  x.fillStyle = COL.text; x.fillText(s.name, ox + 44, 80);
  const pairX = ox + 44 + x.measureText(s.name).width + 24;
  x.font = '500 48px ' + UI; x.fillStyle = COL.muted;
  x.fillText(s.pair, pairX, 80);
  if (m.usdNote && s.px != null) x.fillText('$' + usd.format(s.px), pairX + x.measureText(s.pair).width + 26, 80);

  if (v.p == null){
    x.font = '600 48px ' + UI; x.fillStyle = COL.muted;
    x.fillText(st === 'down' ? '시세 서버에 연결할 수 없어요' : '시세 받는 중…', ox + 44, 190);
    return;
  }
  const big = [{ t: m.amt(v.p), f: '140px ' + LED, c: COL[v.dir] }];
  if (m.tail) big.push({ t: m.tail, f: '600 56px ' + UI, c: COL[v.dir] });
  const pw = runs(x, big, ox + 40, 214);
  if (v.pct == null) return;
  // change amount over its caption, the rate beside both
  const cx = ox + 40 + pw + 40, right = ox + PANEL - 28;
  const amt = arrow(v.dir) + ' ' + m.amt(Math.abs(v.chg)), pct = fmtPct(v.pct);
  let fs = 54; x.font = fs + 'px ' + LED;
  while (fs > 30 && cx + x.measureText(amt + '  ' + pct).width > right){ fs -= 2; x.font = fs + 'px ' + LED; }
  const pctX = cx + x.measureText(amt).width + PCT_GAP;
  x.fillStyle = COL[v.dir]; x.fillText(amt, cx, 170);
  x.font = '500 30px ' + UI; x.fillStyle = COL.muted; x.fillText(m.since, cx, 212);
  let pf = PCT_FS; x.font = pf + 'px ' + LED;
  while (pf > fs && pctX + x.measureText(pct).width > right){ pf -= 2; x.font = pf + 'px ' + LED; }
  x.fillStyle = COL[v.dir]; x.fillText(pct, pctX, 212);
}

// the chart's series: candles [[t,o,h,l,c]] (won panels converted + floored) or line points [[t,y]], ending at the live price
function chartSeries(s, m, v){
  const candle = s.cdl.length >= 2 && s.cdlAt >= s.lineAt;
  let all;
  if (candle){
    all = [];
    for (const q of s.cdl){
      const o = m.pt(q[1]), h = m.pt(q[2]), l = m.pt(q[3]), c = m.pt(q[4]);
      if (o != null && h != null && l != null && c != null) all.push([q[0], o, h, l, c]);
    }
    if (all.length && v.p != null && s.pxAt){
      const last = all[all.length - 1], minute = Math.floor(s.pxAt / 60000) * 60000;
      if (minute === last[0]){
        last[4] = v.p; last[2] = Math.max(last[2], v.p); last[3] = Math.min(last[3], v.p);
      } else if (minute > last[0]){
        all.push([minute, last[4], Math.max(last[4], v.p), Math.min(last[4], v.p), v.p]);
      }
    }
  } else {
    all = [];
    for (const q of s.line){ const y = m.pt(q[1]); if (y != null) all.push([q[0], y]); }
    if (all.length && v.p != null && s.pxAt && s.pxAt > all[all.length - 1][0]) all.push([s.pxAt, v.p]);
  }
  const tEnd = all.length ? all[all.length - 1][0] + (candle ? 60000 : 0) : 0, tStart = tEnd - LINE_SPAN;
  return { candle, tStart, tEnd, cs: all.filter(q => q[0] >= tStart) };
}

function drawChart(x, ox, s, st, m, v){
  const X0 = ox + 40, X1 = ox + PANEL - 220, Y0 = 306, Y1 = 1080;
  const { candle, tStart, tEnd, cs } = chartSeries(s, m, v);
  s.shown = cs.length >= 2 ? { kind: candle ? 'candle' : 'line', n: cs.length, last: cs[cs.length - 1] } : null;

  if (cs.length < 2){
    const mx = (X0 + X1) / 2, my = (Y0 + Y1) / 2;
    x.font = '600 40px ' + UI; x.fillStyle = COL.muted; x.textAlign = 'center';
    x.fillText(st === 'down' ? '시세 서버에 연결하지 못했어요' : '차트 불러오는 중…', mx, my);
    if (st === 'down'){ x.font = '500 30px ' + UI; x.fillText('잠시 후 자동으로 다시 연결해요.', mx, my + 58); }
    x.textAlign = 'left';
    return;
  }

  let hi = -Infinity, lo = Infinity;
  for (const q of cs){
    const qh = candle ? q[2] : q[1], ql = candle ? q[3] : q[1];
    if (qh > hi) hi = qh;
    if (ql < lo) lo = ql;
  }
  if (v.p != null){ hi = Math.max(hi, v.p); lo = Math.min(lo, v.p); }
  const pad = (hi - lo) * 0.12 || hi * 0.002;
  hi += pad; lo -= pad;
  const yOf = p => Y1 - (p - lo) / (hi - lo) * (Y1 - Y0);
  const xOf = t => X0 + (t - tStart) / LINE_SPAN * (X1 - X0);

  // horizontal grid + price labels (skipped near the live price tag)
  const step = niceStep((hi - lo) / 5), yNow = v.p != null ? yOf(v.p) : -999;
  x.font = '34px ' + LED; x.lineWidth = 1;
  for (let val = Math.ceil(lo / step) * step; val <= hi; val += step){
    const y = Math.round(yOf(val)) + 0.5;
    x.strokeStyle = COL.grid; x.beginPath(); x.moveTo(X0, y); x.lineTo(X1, y); x.stroke();
    if (Math.abs(y - yNow) > 40){ x.fillStyle = COL.muted; x.fillText(m.amt(val), X1 + 16, y + 12); }
  }
  x.font = '500 30px ' + UI; x.fillStyle = COL.muted;
  x.fillText('최근 1시간 · ' + (candle ? '1분봉 · ' : '') + m.unit, X0, Y0 - 22);
  x.fillStyle = COL.grid; x.fillRect(X0, Y1 + 1, X1 - X0, 1);

  // time marks every 10 minutes
  x.font = '32px ' + LED; x.textAlign = 'center';
  for (let t = Math.ceil(tStart / 600000) * 600000; t <= tEnd; t += 600000){
    const px = Math.round(xOf(t));
    x.fillStyle = COL.grid; x.fillRect(px, Y1 + 2, 2, 12);
    x.fillStyle = COL.muted; x.fillText(kstHM(t), px, Y1 + 46);
  }
  x.textAlign = 'left';

  if (candle){
    const slot = (X1 - X0) * 60000 / LINE_SPAN;
    const bodyW = Math.max(3, Math.round(slot * 0.66)), wickW = Math.max(2, Math.round(slot * 0.16));
    for (const q of cs){
      const cx = xOf(q[0] + 30000);
      x.fillStyle = q[4] > q[1] ? COL.up : q[4] < q[1] ? COL.down : COL.flat;
      const yh = yOf(q[2]), yl = yOf(q[3]);
      x.fillRect(Math.round(cx - wickW / 2), Math.round(yh), wickW, Math.max(2, Math.round(yl - yh)));
      let top = Math.min(yOf(q[1]), yOf(q[4])), bot = Math.max(yOf(q[1]), yOf(q[4]));
      if (bot - top < 4){ const mid = (top + bot) / 2; top = mid - 2; bot = mid + 2; }
      x.fillRect(Math.round(cx - bodyW / 2), Math.round(top), bodyW, Math.round(bot - top));
    }
  } else {
    const lc = COL[v.dir];
    x.beginPath();
    cs.forEach((q, i) => { const px = xOf(q[0]), py = yOf(q[1]); i ? x.lineTo(px, py) : x.moveTo(px, py); });
    x.lineJoin = 'round'; x.lineCap = 'round'; x.lineWidth = 5; x.strokeStyle = lc; x.stroke();
    x.lineTo(xOf(cs[cs.length - 1][0]), Y1); x.lineTo(xOf(cs[0][0]), Y1); x.closePath();
    x.globalAlpha = 0.12; x.fillStyle = lc; x.fill(); x.globalAlpha = 1;
    x.lineJoin = 'miter'; x.lineCap = 'butt';
  }

  // the live price: dashed line + tag on the right
  if (v.p != null){
    const yc = Math.round(yOf(v.p)) + 0.5, label = m.amt(v.p);
    x.setLineDash([12, 9]); x.strokeStyle = COL[v.dir]; x.lineWidth = 2;
    x.beginPath(); x.moveTo(X0, yc); x.lineTo(X1, yc); x.stroke(); x.setLineDash([]);
    x.font = '34px ' + LED;
    const tw = x.measureText(label).width + 20;
    x.fillStyle = COL[v.dir]; x.fillRect(X1 + 6, yc - 25, tw, 50);
    x.fillStyle = COL.ink; x.fillText(label, X1 + 16, yc + 12);
  }
}

function drawPanel(x, ox, s, st, m = KRW){
  const v = m.view(s);
  x.textAlign = 'left';
  drawHeader(x, ox, s, st, m, v);
  drawChart(x, ox, s, st, m, v);
}

// status text with a dot before it, right-aligned at `right`
function drawStatus(x, st, right, fy){
  x.textAlign = 'right'; x.font = '600 32px ' + UI;
  const label = STATUS_TEXT[st], sw = x.measureText(label).width;
  x.fillStyle = st === 'live' ? COL.live : st === 'down' ? COL.muted : COL.led;
  x.fillText(label, right, fy);
  x.beginPath(); x.arc(right - sw - 18, fy - 11, 8, 0, Math.PI * 2); x.fill();
  x.textAlign = 'left';
}

function roomLine(){
  const rs = G.roomState;
  if (rs === 'solo') return '혼자 보는 중';
  if (rs === 'live') return (ROOMS > 1 ? '지금 ' + G.roomNo + '번 객장 ' : '지금 이 객장 ') + G.roomCount + '명';
  if (rs === 'full') return '객장이 가득 찼어요';
  return '객장 연결 중';
}

function drawBoard(){
  const x = bx, st = status(), now = Date.now();
  x.textBaseline = 'alphabetic'; x.textAlign = 'left';
  STOCKS.forEach((s, i) => ubChart(x, stockDesc(s), i * PANEL, PANEL, st));
  x.fillStyle = '#17191d'; x.fillRect(PANEL - 2, 0, 4, BH - 60);
  const span = STOCKS.some(s => s.c15 && s.c15.length >= 2) ? '15분봉' : '1분봉';
  ubFoot(x, BW, '원화 환산 · ' + span + ' · 정규장 마감 대비 · ' + roomLine(), st, kstTime(now) + ' KST', mktBadge('kr', '국장'));
}

function drawSoxl(){
  const x = sox, st = soxlStatus();
  x.textBaseline = 'alphabetic'; x.textAlign = 'left';
  ubChart(x, soxlDesc(), 0, PANEL, st);
  ubFoot(x, PANEL, SOXL.name + ' · 24시간 대비', st, null, mktBadge('us', '미장'));
}

function coinStatus(){
  const now = Date.now(), at = Math.max(...KC.list.map(c => c.at));
  if (now - at < STALE_MS) return 'live';
  if (now - M.started < 9000) return 'connecting';
  return KC.list.some(c => c.px != null) ? 'partial' : 'down';
}
// ---------------------------------------------------------------- 코인장: the Upbit-lounge look (H′)
// big board: 비트 | 이더 | 리플, a chart each (thin type, MA 15, 거래량 + STOCH 14 panes, right-axis tag);
// the screen beside it: six more coins as cards with a sparkline. Grey screens, Upbit red/blue, no LED dots.
const UB = { bg: '#121418', bg2: '#0c0d10', card: '#1b1e24', line: 'rgba(255,255,255,0.08)', text: '#ffffff', sub: '#c3c8d0', dim: '#a3a9b3',
  up: '#ff4a3d', down: '#3d82ff', flat: '#b4b9c2', ma: '#ffc94a', icon: ['#f7931a', '#627eea', '#4b5563', '#14f195', '#c2a633', '#0033ad', '#4da2ff', '#ef0027', '#2a5ada'] };
const ubDir = (v, ref) => (v == null || ref == null ? 'flat' : v > ref ? 'up' : v < ref ? 'down' : 'flat');
const eok = v => (v >= 1e12 ? nf1.format(v / 1e12) + '조' : v >= 1e8 ? nf0.format(Math.round(v / 1e8)) + '억' : nf0.format(Math.round(v / 1e4)) + '만');
// small coins (1,584원 · 98.2원) keep their decimals
const cwon = v => (v >= 100 || Number.isInteger(v) ? nf0.format(Math.round(v)) : v >= 1 ? nf1.format(v) : String(parseFloat(v.toFixed(4))));
// the coin's 15-minute candles (the last 15 hours), the live price folded into the last one
const COIN_SPAN = 900000;
function coinSeries(c){
  const cs = (c.cdl || []).slice(-60).map(q => q.slice());
  if (cs.length && c.px != null && c.pxAt){
    const last = cs[cs.length - 1], slot = Math.floor(c.pxAt / COIN_SPAN) * COIN_SPAN;
    if (slot === last[0]){ last[4] = c.px; last[2] = Math.max(last[2], c.px); last[3] = Math.min(last[3], c.px); }
  }
  return cs;
}
function ubIcon(x, letter, color, X, Y, r){
  x.fillStyle = color; x.beginPath(); x.arc(X, Y, r, 0, Math.PI * 2); x.fill();
  x.fillStyle = '#fff'; x.font = '700 ' + Math.round(r * 1.05) + 'px ' + UI; x.textAlign = 'center'; x.fillText(letter, X, Y + r * 0.38); x.textAlign = 'left';
}
// what one Upbit-style chart shows: { name, code, letter, icon, px, ref, fmt, unit, stats: [[label, value, colour, fmt]], note, cs, mark }
function coinDesc(c, i){
  return { name: c.name, code: c.code, letter: c.code[0], icon: UB.icon[i % UB.icon.length], px: c.px, ref: c.ref, fmt: cwon, unit: 'KRW',
    stats: [['고가', c.hi24, UB.up, cwon], ['저가', c.lo24, UB.down, cwon], ['거래대금', c.val24, UB.text, eok]], note: '24시간', cs: coinSeries(c), mark: 10800000 };
}
function ubChart(x, d, ox, w, st){
  const L = ox + 40, Rt = ox + w - 40;
  x.fillStyle = UB.bg; x.fillRect(ox, 0, w, BH);
  // header: icon · name · code, the price (thin) + KRW, the change, then 24 h 고가 · 저가 · 거래대금
  ubIcon(x, d.letter, d.icon, L + 22, 58, 22);
  x.font = '500 46px ' + UI; x.fillStyle = UB.text; x.fillText(d.name, L + 60, 74);
  const nw = x.measureText(d.name).width; x.font = '400 34px ' + UI; x.fillStyle = UB.dim; x.fillText(d.code, L + 76 + nw, 74);
  if (d.px == null){ x.font = '500 40px ' + UI; x.fillStyle = UB.sub; x.fillText(st === 'down' ? '시세 서버에 연결할 수 없어요' : '시세 받는 중…', L, 200); return; }
  const dir = ubDir(d.px, d.ref), col = UB[dir];
  let fs = 118; x.font = '400 ' + fs + 'px ' + UI;
  while (fs > 70 && x.measureText(d.fmt(d.px)).width > w - 200){ fs -= 4; x.font = '400 ' + fs + 'px ' + UI; }
  x.fillStyle = '#fff'; x.fillText(d.fmt(d.px), L - 4, 196);
  const pw = x.measureText(d.fmt(d.px)).width; x.font = '300 34px ' + UI; x.fillStyle = UB.sub; x.fillText(d.unit, L + pw + 10, 196);
  if (d.ref != null){
    const chg = d.px - d.ref, pct = chg / d.ref * 100;
    x.font = '600 40px ' + UI; x.fillStyle = col;
    x.fillText(arrow(dir) + ' ' + d.fmt(Math.abs(chg)) + '   ' + fmtPct(pct), L, 256);
  }
  let sx = L;
  for (const [k, v, cc, f] of d.stats){
    if (v == null) continue;
    x.font = '400 28px ' + UI; x.fillStyle = UB.dim; x.fillText(k, sx, 312); sx += x.measureText(k).width + 10;
    x.font = '600 30px ' + UI; x.fillStyle = cc; const t = f(v); x.fillText(t, sx, 312); sx += x.measureText(t).width + 34;
  }
  x.font = '300 24px ' + UI; x.fillStyle = UB.dim; x.textAlign = 'right'; if (d.note && sx < Rt - x.measureText(d.note).width - 10) x.fillText(d.note, Rt, 312); x.textAlign = 'left';

  const cs = d.cs;
  if (cs.length < 2){ x.font = '500 36px ' + UI; x.fillStyle = UB.sub; x.fillText('차트 불러오는 중…', L, 640); return; }
  const X0 = L, X1 = Rt - 150, Y0 = 370, Y1 = BH - 96;
  const H1 = Y0 + (Y1 - Y0) * 0.6, V0 = H1 + 82, V1 = V0 + (Y1 - Y0) * 0.14, S0 = V1 + 54, S1 = Y1;
  const n = cs.length;
  let hi = -Infinity, lo = Infinity; for (const q of cs){ if (q[2] > hi) hi = q[2]; if (q[3] < lo) lo = q[3]; }
  hi = Math.max(hi, d.px); lo = Math.min(lo, d.px);
  const pad = (hi - lo) * 0.1 || hi * 0.002; hi += pad; lo -= pad;
  const y = p => H1 - (p - lo) / (hi - lo) * (H1 - Y0), xx = k => X0 + (k + 0.5) / n * (X1 - X0), slot = (X1 - X0) / n;
  // grid, right axis, time marks
  const stp = niceStep((hi - lo) / 5);
  x.font = '400 26px ' + UI;
  const yNow = y(d.px);
  for (let v = Math.ceil(lo / stp) * stp; v <= hi; v += stp){ const yy = Math.round(y(v)) + 0.5; x.fillStyle = UB.line; x.fillRect(X0, yy, X1 - X0, 1); if (Math.abs(yy - yNow) > 34){ x.fillStyle = UB.dim; x.fillText(d.fmt(v), X1 + 12, yy + 9); } }
  x.textAlign = 'center';
  for (let k = 0; k < n; k++){ const t = cs[k][0]; if (t % d.mark) continue; /* a mark every 3 hours */ x.fillStyle = UB.line; x.fillRect(Math.round(xx(k)), Y0, 1, S1 - Y0); x.fillStyle = UB.dim; x.fillText(kstHM(t), xx(k), H1 + 34); }
  x.textAlign = 'left';
  // candles + MA 15
  const bw = Math.max(3, slot * 0.62), ww = Math.max(2, slot * 0.12);
  for (let k = 0; k < n; k++){
    const q = cs[k]; x.fillStyle = q[4] > q[1] ? UB.up : q[4] < q[1] ? UB.down : UB.flat;
    x.fillRect(Math.round(xx(k) - ww / 2), y(q[2]), ww, Math.max(2, y(q[3]) - y(q[2])));
    let t = Math.min(y(q[1]), y(q[4])), b = Math.max(y(q[1]), y(q[4])); if (b - t < 3){ const m = (t + b) / 2; t = m - 1.5; b = m + 1.5; }
    x.fillRect(Math.round(xx(k) - bw / 2), t, bw, b - t);
  }
  x.beginPath(); let on = false;
  for (let k = 14; k < n; k++){ let sum = 0; for (let j = k - 14; j <= k; j++) sum += cs[j][4]; const yy = y(sum / 15); on ? x.lineTo(xx(k), yy) : (x.moveTo(xx(k), yy), on = true); }
  x.strokeStyle = UB.ma; x.lineWidth = 3.5; x.lineJoin = 'round'; x.stroke();
  // the live price: tag on the right axis
  const yc = y(d.px); x.setLineDash([6, 8]); x.strokeStyle = col; x.lineWidth = 1.5; x.beginPath(); x.moveTo(X0, yc); x.lineTo(X1, yc); x.stroke(); x.setLineDash([]);
  x.font = '500 26px ' + UI; const tw = x.measureText(d.fmt(d.px)).width + 18;
  x.fillStyle = col; x.beginPath(); x.roundRect ? x.roundRect(X1 + 4, yc - 18, tw, 36, 6) : x.rect(X1 + 4, yc - 18, tw, 36); x.fill();
  x.fillStyle = '#fff'; x.fillText(d.fmt(d.px), X1 + 13, yc + 9);
  // 거래량 (the minute's volume)
  x.font = '600 24px ' + UI; x.fillStyle = UB.sub; x.fillText('거래량', X0, V0 - 12);
  const vols = cs.map(q => (q.length > 5 ? q[5] : 0)), vmax = Math.max(...vols) || 1;
  for (let k = 0; k < n; k++){ const h = vols[k] / vmax * (V1 - V0); if (h < 1) continue; x.fillStyle = cs[k][4] >= cs[k][1] ? UB.up : UB.down; x.fillRect(Math.round(xx(k) - bw / 2), V1 - h, bw, h); }
  // STOCH (14)
  x.fillStyle = UB.sub; x.fillText('STOCH (14)', X0, S0 - 12);
  const ys = v => S1 - v / 100 * (S1 - S0);
  x.font = '400 22px ' + UI;
  for (const lv of [20, 80]){ x.fillStyle = 'rgba(255,255,255,0.08)'; x.fillRect(X0, Math.round(ys(lv)), X1 - X0, 1); x.fillStyle = UB.dim; x.fillText(String(lv), X1 + 12, ys(lv) + 8); }
  x.beginPath(); on = false;
  for (let k = 13; k < n; k++){
    let hh = -Infinity, ll = Infinity; for (let j = k - 13; j <= k; j++){ if (cs[j][2] > hh) hh = cs[j][2]; if (cs[j][3] < ll) ll = cs[j][3]; }
    const v = hh > ll ? (cs[k][4] - ll) / (hh - ll) * 100 : 50, yy = ys(v); on ? x.lineTo(xx(k), yy) : (x.moveTo(xx(k), yy), on = true);
  }
  x.strokeStyle = '#ffffff'; x.lineWidth = 3; x.stroke(); x.lineJoin = 'miter';
}
// footer: [market state badge] what this board is · … · status (· clock)
function ubFoot(x, w, left, st, clock, badge){
  x.fillStyle = UB.bg2; x.fillRect(0, BH - 60, w, 60); x.fillStyle = UB.line; x.fillRect(0, BH - 60, w, 2);
  let lx = 40;
  if (badge){
    x.font = '700 26px ' + UI; const bw = x.measureText(badge.text).width + 44;
    x.fillStyle = badge.col + '33'; x.strokeStyle = badge.col; x.lineWidth = 2;
    x.beginPath(); (x.roundRect ? x.roundRect(lx, BH - 49, bw, 38, 19) : x.rect(lx, BH - 49, bw, 38)); x.fill(); x.stroke();
    x.fillStyle = badge.col; x.beginPath(); x.arc(lx + 18, BH - 30, 6, 0, Math.PI * 2); x.fill();
    x.fillStyle = '#ffffff'; x.fillText(badge.text, lx + 32, BH - 21);
    lx += bw + 18;
  }
  x.font = '400 28px ' + UI; x.fillStyle = UB.sub; x.fillText(left, lx, BH - 20);
  let right = w - 40;
  if (clock){ x.textAlign = 'right'; x.font = '500 32px ' + UI; x.fillStyle = UB.text; x.fillText(clock, right, BH - 19); right -= x.measureText(clock).width + 40; x.textAlign = 'left'; }
  drawStatus(x, st, right, BH - 20);
}
// 국장 · 미장: the same look. Hyperliquid's 15-minute candles (the 1-minute ones while those are missing), the won
// boards converted at the live USDT rate and floored to 100원; the live price folded into the last candle
// the footer badge for a market: "국장 장중" / "미장 닫힘 · 23:30 개장" (t-hours.js)
function mktBadge(key, name){
  if (!G.mktStatus) return null;
  const s = G.mktStatus()[key];
  return { text: G.chipText(name, s), col: G.MKT_COL[s.state] };
}
function stockSeries(s, conv){
  const use15 = s.c15 && s.c15.length >= 2, span = use15 ? 900000 : 60000;
  const cs = [];
  for (const q of (use15 ? s.c15 : s.cdl || []).slice(-60)){
    const o = conv(q[1]), h = conv(q[2]), l = conv(q[3]), c = conv(q[4]);
    if (o != null && h != null && l != null && c != null) cs.push([q[0], o, h, l, c, q.length > 5 ? q[5] : 0]);
  }
  return { cs, span, mark: use15 ? 10800000 : 900000 };
}
function foldLive(cs, px, at, span){
  if (!cs.length || px == null || !at) return;
  const last = cs[cs.length - 1], slot = Math.floor(at / span) * span;
  if (slot === last[0]){ last[4] = px; last[2] = Math.max(last[2], px); last[3] = Math.min(last[3], px); }
  else if (slot > last[0]) cs.push([slot, last[4], Math.max(last[4], px), Math.min(last[4], px), px, 0]);
}
const STOCK_LOOK = { SMSN: { letter: '삼', icon: '#1428a0', code: '005930' }, SKHX: { letter: 'SK', icon: '#ea002c', code: '000660' } };
function hiLo(cs){ let hi = -Infinity, lo = Infinity; for (const q of cs){ if (q[2] > hi) hi = q[2]; if (q[3] < lo) lo = q[3]; } return cs.length ? [hi, lo] : [null, null]; }
function stockDesc(s){
  const v = view(s), L = STOCK_LOOK[s.code], { cs, span, mark } = stockSeries(s, KRW.pt);
  foldLive(cs, v.p, s.pxAt, span);
  const [hi, lo] = hiLo(cs), hours = span === 900000 ? '15시간' : '1시간';
  return { name: s.name, code: L.code, letter: L.letter, icon: L.icon, px: v.p, ref: s.close, fmt: won, unit: 'KRW',
    stats: [['고가', hi, UB.up, won], ['저가', lo, UB.down, won], ['정규장 마감', s.close, UB.text, won]], note: '고가·저가 ' + hours, cs, mark };
}
const usd2 = v => usd.format(v);
function soxlDesc(){
  const s = SOXL, { cs, span, mark } = stockSeries(s, d => d);
  foldLive(cs, s.px, s.pxAt, span);
  const [hi, lo] = hiLo(cs), hours = span === 900000 ? '15시간' : '1시간';
  return { name: 'SOXL', code: '반도체 3배', letter: 'S', icon: '#6d28d9', px: s.px, ref: s.ref, fmt: usd2, unit: 'USD',
    stats: [['고가', hi, UB.up, usd2], ['저가', lo, UB.down, usd2], ['24시간 전', s.ref, UB.text, usd2]], note: '고가·저가 ' + hours, cs, mark };
}
function drawCoins(){
  const st = coinStatus();
  // big board: three charts side by side
  let x = cbx;
  x.textBaseline = 'alphabetic'; x.textAlign = 'left';
  const cw = BW / 3;
  for (let i = 0; i < 3; i++){
    const c = KC.list[i];
    if (c) ubChart(x, coinDesc(c, i), i * cw, cw, st); else { x.fillStyle = UB.bg; x.fillRect(i * cw, 0, cw, BH); }
    if (i) { x.fillStyle = '#17191d'; x.fillRect(i * cw - 2, 0, 4, BH - 60); }
  }
  ubFoot(x, BW, '원화 · 15분봉 · 24시간 대비', st, null, { text: '코인장 24시간', col: '#3ad07a' });
  // the screen beside it: six cards
  x = cx3;
  x.textBaseline = 'alphabetic'; x.textAlign = 'left';
  x.fillStyle = UB.bg2; x.fillRect(0, 0, PANEL, BH);
  x.font = '500 40px ' + UI; x.fillStyle = UB.text; x.fillText('원화 마켓', 40, 70);
  x.font = '400 28px ' + UI; x.fillStyle = UB.dim; x.fillText('24시간 대비 · 거래대금 · 최근 15시간', 230, 70);
  const more = KC.list.slice(3, 9), gx = 24, gy = 104, gw = (PANEL - gx * 2 - 20) / 2, gh = (BH - 60 - gy - 24 - 40) / 3;
  more.forEach((c, k) => {
    const X = gx + (k % 2) * (gw + 20), Y = gy + Math.floor(k / 2) * (gh + 20);
    x.fillStyle = UB.card; x.beginPath(); x.roundRect ? x.roundRect(X, Y, gw, gh, 16) : x.rect(X, Y, gw, gh); x.fill();
    const L = X + 28, Rt = X + gw - 28;
    ubIcon(x, c.code[0], UB.icon[(k + 3) % UB.icon.length], L + 18, Y + 48, 18);
    x.font = '500 34px ' + UI; x.fillStyle = UB.text; x.fillText(c.name, L + 48, Y + 60);
    x.font = '400 24px ' + UI; x.fillStyle = UB.dim; x.fillText(c.code, L + 48, Y + 94);
    if (c.px == null){ x.font = '400 28px ' + UI; x.fillStyle = UB.sub; x.fillText('받는 중…', L, Y + 160); return; }
    const dir = ubDir(c.px, c.ref), col = UB[dir];
    x.textAlign = 'right'; x.font = '500 62px ' + UI; x.fillStyle = '#fff'; x.fillText(cwon(c.px), Rt, Y + 92);
    if (c.ref != null){ const chg = c.px - c.ref; x.font = '600 28px ' + UI; x.fillStyle = col; x.fillText(arrow(dir) + ' ' + cwon(Math.abs(chg)) + '  ' + fmtPct(chg / c.ref * 100), Rt, Y + 134); }
    if (c.val24 != null){ x.font = '400 24px ' + UI; x.fillStyle = UB.dim; x.fillText('거래대금 ' + eok(c.val24), Rt, Y + 170); }
    x.textAlign = 'left';
    // sparkline (the last hour)
    const cs = coinSeries(c);
    if (cs.length >= 2){
      let hi = -Infinity, lo = Infinity; for (const q of cs){ if (q[4] > hi) hi = q[4]; if (q[4] < lo) lo = q[4]; }
      const t0 = Y + 196, t1 = Y + gh - 26, sx = j => L + j / (cs.length - 1) * (Rt - L), sy = v => t1 - (v - lo) / ((hi - lo) || 1) * (t1 - t0);
      x.beginPath(); cs.forEach((q, j) => (j ? x.lineTo(sx(j), sy(q[4])) : x.moveTo(sx(j), sy(q[4]))));
      x.lineTo(Rt, t1); x.lineTo(L, t1); x.closePath();
      const ag = x.createLinearGradient(0, t0, 0, t1); ag.addColorStop(0, UB[dir] + '55'); ag.addColorStop(1, UB[dir] + '00'); x.fillStyle = ag; x.fill();
      x.beginPath(); cs.forEach((q, j) => (j ? x.lineTo(sx(j), sy(q[4])) : x.moveTo(sx(j), sy(q[4]))));
      x.strokeStyle = UB[dir] === UB.flat ? '#ffffff' : UB[dir]; x.lineWidth = 3.5; x.lineJoin = 'round'; x.stroke(); x.lineJoin = 'miter';
      if (c.ref != null && c.ref >= lo && c.ref <= hi){ x.setLineDash([4, 8]); x.strokeStyle = 'rgba(255,255,255,0.18)'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(L, sy(c.ref)); x.lineTo(Rt, sy(c.ref)); x.stroke(); x.setLineDash([]); }
    }
  });
  ubFoot(x, PANEL, '원화 시세', st);
}

function tickerParts(){
  const k = kospiView(), f = fxView(), b = btcView(), out = [];
  const label = t => ({ t, f: '600 34px ' + UI, c: COL.led });
  const muted = t => ({ t, f: '500 30px ' + UI, c: COL.muted });
  const digits = (t, c) => ({ t, f: '42px ' + LED, c: c || COL.text });
  const gap = { t: '        ', f: '42px ' + LED, c: COL.ink };
  const dash = () => digits('–', COL.muted);

  out.push(label('추정 코스피 '));
  if (k) out.push(digits(nf1.format(k.v) + ' ', COL[k.dir]), digits(arrow(k.dir) + fmtPct(k.pct), COL[k.dir]), muted(' 마감 대비'));
  else out.push(dash());

  out.push(gap, label('추정 환율 '));
  if (f){
    out.push(digits(nf1.format(f.v), COL[f.dir]), muted('원 '));
    if (f.pct != null) out.push(digits(arrow(f.dir) + fmtPct(f.pct), COL[f.dir]), muted(' 24시간'));
  } else out.push(dash());

  out.push(gap, label('비트코인 '));
  if (b){
    out.push(digits('$' + usd0.format(b.v) + ' ', COL[b.dir]));
    if (b.pct != null) out.push(digits(arrow(b.dir) + fmtPct(b.pct), COL[b.dir]), muted(' 24시간'));
  } else out.push(dash());

  out.push(gap);
  return out;
}
function drawTicker(){
  const x = tx, parts = tickerParts();
  let w = 40;
  for (const p of parts){ x.font = p.f; w += x.measureText(p.t).width; }
  w = Math.ceil(w);
  if (Math.abs(tc.width - w) > 2) tc.width = w;
  x.fillStyle = COL.ink; x.fillRect(0, 0, tc.width, tc.height);
  x.textBaseline = 'middle';
  runs(x, parts, 40, 43);
  x.textBaseline = 'alphabetic';
  x.fillStyle = tickerDots; x.fillRect(0, 0, tc.width, tc.height);
}

// ---------------------------------------------------------------- registration
Object.assign(G, { kospiView, fxView, btcView,
  $, STOCKS, STOCK_BY, SOXL, hasOwn, AVG_MAX, cleanAvg, cleanQty, KST, M, markDirty, signDir, STATUS_TEXT,
  view, usView, usd, won, fmtPct, kstHM, UI, COL, runs, BW, BH, ROOMS, drawBoard, soxlStatus, drawSoxl, drawTicker,
  KC, coinStatus, drawCoins,
});

export function init(){
  G.reduceMotion = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  M.started = Date.now();

  pollMinute();
  setInterval(pollMinute, PRICE_MS);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) pollMinute(); });

  bc = document.createElement('canvas'); bc.width = BW; bc.height = BH;
  bx = bc.getContext('2d');
  boardDots = ledPattern(bx, 5, 0.42);
  G.bc = bc; G.bx = bx;
  G.roomCount = 0; G.roomState = 'connecting';

  soxlCanvas = document.createElement('canvas'); soxlCanvas.width = PANEL; soxlCanvas.height = BH;
  sox = soxlCanvas.getContext('2d');
  soxlDots = ledPattern(sox, 5, 0.42);
  G.soxlCanvas = soxlCanvas;

  coinCanvas = document.createElement('canvas'); coinCanvas.width = BW; coinCanvas.height = BH;
  cbx = coinCanvas.getContext('2d'); coinDots = ledPattern(cbx, 5, 0.42);
  coin3Canvas = document.createElement('canvas'); coin3Canvas.width = PANEL; coin3Canvas.height = BH;
  cx3 = coin3Canvas.getContext('2d'); coin3Dots = ledPattern(cx3, 5, 0.42);
  G.coinCanvas = coinCanvas; G.coin3Canvas = coin3Canvas;

  tc = document.createElement('canvas'); tc.height = 80; tc.width = 2400;
  tx = tc.getContext('2d');
  tickerDots = ledPattern(tx, 5, 0.42);
  G.tc = tc; G.tx = tx;
}
