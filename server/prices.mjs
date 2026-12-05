// Market feed for GET /gaekjang/prices and GET /anchor, rebuilt once a minute and served from memory.
//   Hyperliquid (dex "xyz"): marks of xyz:SMSN, xyz:SKHX, xyz:KR200, xyz:SOXL + their 1-minute candles (last hour)
//   Hyperliquid allMids + a 5-minute candle 24 h ago: BTC
//   Bithumb public ticker: USDT/KRW (live rate and its 24 h change); the 코인장's coins in won (ticker + 1-minute candles)
//   Naver (m.stock.naver.com): KRX closes of 삼성전자 / SK하이닉스, KOSPI, KOSPI200, and USD/KRW (하나은행 고시)
// The anchor (closes + the USD/KRW ↔ USDT/KRW pair) is kept in data/anchor.json, so a failing source keeps its last value.
import { load, save } from './store.mjs';

const HL = 'https://api.hyperliquid.xyz/info';
const BITHUMB = 'https://api.bithumb.com/public/ticker/USDT_KRW';
const NAVER = {
  samsung: 'https://m.stock.naver.com/api/stock/005930/basic',
  hynix: 'https://m.stock.naver.com/api/stock/000660/basic',
  kospi: 'https://m.stock.naver.com/api/index/KOSPI/basic',
  kospi200: 'https://m.stock.naver.com/api/index/KPI200/basic',
  usdkrw: 'https://api.stock.naver.com/marketindex/exchange/FX_USDKRW',
};
// the ceiling ring (KRX style): KOSPI / KOSDAQ as Naver shows them, and the 하나은행 posted rates
const KRX_IDX = { KOSPI: 'https://m.stock.naver.com/api/index/KOSPI/basic', KOSDAQ: 'https://m.stock.naver.com/api/index/KOSDAQ/basic' };
const KRX_FX = ['USD', 'EUR', 'JPY', 'CNY'];
export const COINS = ['xyz:SMSN', 'xyz:SKHX', 'xyz:KR200', 'xyz:SOXL'];
// the wall band's extra names (mark and the price 24 h ago, from the same metaAndAssetCtxs call)
const WALL_COINS = ['xyz:HYUNDAI', 'xyz:XYZ100', 'xyz:SP500', 'xyz:JP225', 'xyz:NVDA', 'xyz:MU', 'xyz:TSM', 'xyz:AVGO', 'xyz:AMD', 'xyz:INTC',
  'xyz:ASML', 'xyz:SNDK', 'xyz:AAPL', 'xyz:MSFT', 'xyz:GOOGL', 'xyz:AMZN', 'xyz:META', 'xyz:TSLA', 'xyz:SOFTBANK', 'xyz:GOLD', 'xyz:SILVER', 'xyz:CL'];
const CHART_COINS = ['xyz:SMSN', 'xyz:SKHX', 'xyz:SOXL'];
// the 코인장 (the curved wall's right side): Bithumb won prices. The first three get a chart each on the big board,
// the next six are cards on the third screen (KRW_COINS, up to 9)
export const KRW_COINS = (process.env.KRW_COINS || 'BTC,ETH,XRP,SOL,DOGE,ADA,SUI,TRX,LINK').split(',').map(v => v.trim().toUpperCase()).filter(v => /^[A-Z0-9]{2,10}$/.test(v)).slice(0, 9);
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36';
const MINUTE = 60000, HOUR = 3600000;
// 시장 한눈에 (the left wall): 해외 지표 and the US heatmap from Hyperliquid (change vs. 24 h ago); weights ≈ market cap ($T)
const US_IND = [['XYZ100', '나스닥100'], ['SP500', 'S&P500'], ['VIX', 'VIX'], ['DXY', '달러인덱스'], ['GOLD', '금'], ['CL', 'WTI']];
const US_HEAT = [['NVDA', '엔비디아', 4.6], ['AAPL', '애플', 4.0], ['MSFT', '마이크로소프트', 3.9], ['GOOGL', '알파벳', 3.4], ['AMZN', '아마존', 2.5],
  ['META', '메타', 1.6], ['AVGO', '브로드컴', 1.5], ['TSM', 'TSMC', 1.4], ['TSLA', '테슬라', 1.2], ['LLY', '일라이릴리', 0.8], ['ORCL', '오라클', 0.7],
  ['NFLX', '넷플릭스', 0.5], ['AMD', 'AMD', 0.5], ['PLTR', '팔란티어', 0.45], ['MU', '마이크론', 0.45], ['COST', '코스트코', 0.42], ['ASML', 'ASML', 0.4], ['INTC', '인텔', 0.25]];
// the domestic heatmap: KOSPI's large caps from Naver (price change vs. the previous close; weight = market cap, 조원)
const KR_HEAT = [['005930', '삼성전자'], ['000660', 'SK하이닉스'], ['402340', 'SK스퀘어'], ['373220', 'LG에너지솔루션'], ['207940', '삼성바이오로직스'],
  ['009150', '삼성전기'], ['005380', '현대차'], ['105560', 'KB금융'], ['068270', '셀트리온'], ['032830', '삼성생명'], ['028260', '삼성물산'],
  ['055550', '신한지주'], ['000270', '기아'], ['006400', '삼성SDI'], ['012450', '한화에어로스페이스'], ['012330', '현대모비스'],
  ['034020', '두산에너빌리티'], ['035420', 'NAVER'], ['329180', 'HD현대중공업'], ['035720', '카카오']];

const num = v => { const x = typeof v === 'string' ? parseFloat(v.replace(/,/g, '')) : v; return typeof x === 'number' && isFinite(x) ? x : null; };
const pos = v => { const x = num(v); return x != null && x > 0 ? x : null; };

async function getJSON(url, opts = {}){
  const ac = new AbortController(), t = setTimeout(() => ac.abort(), 8000);
  try {
    const r = await fetch(url, { ...opts, signal: ac.signal, headers: { 'User-Agent': UA, Accept: 'application/json', ...(opts.headers || {}) } });
    if (!r.ok) throw new Error(url + ' HTTP ' + r.status);
    return await r.json();
  } finally { clearTimeout(t); }
}
const hl = body => getJSON(HL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

// ---- state ----
const anchor = load('anchor', {});   // { samsungKsClose, hynixKsClose, kospiClose, kospi200Close, usdKrwAnchor, usdtKrwAnchor, usdKrwAt, … }
const feed = { body: null, json: null, cachedAt: 0 };
const last = { mkt: { ind: {}, us: [], kr: [], krAt: 0, capAt: 0, caps: {} }, coins: {}, stats: {}, history: {}, candles: {}, candles15: {}, usdt: null, usdtPct: null, btcRef: null, btcRefAt: 0, naverAt: 0, newsAt: 0, news: [], wall: [], krx: { idx: {}, fx: {} } };
const listeners = new Set();
export function onPrices(fn){ listeners.add(fn); }

// ---- sources ----
async function pullMarks(){
  const d = await hl({ type: 'metaAndAssetCtxs', dex: 'xyz' });
  const uni = Array.isArray(d) && d[0] && Array.isArray(d[0].universe) ? d[0].universe : null, ctxs = Array.isArray(d) ? d[1] : null;
  if (!uni || !Array.isArray(ctxs)) throw new Error('metaAndAssetCtxs: bad shape');
  const out = {};
  for (const coin of COINS){
    const i = uni.findIndex(u => u && u.name === coin), c = i >= 0 ? ctxs[i] : null;
    if (!c || pos(c.markPx) == null) continue;
    out[coin] = { markPx: pos(c.markPx), prevDayPx: pos(c.prevDayPx), oraclePx: pos(c.oraclePx), midPx: pos(c.midPx),
      funding: num(c.funding), openInterest: num(c.openInterest), dayNtlVlm: num(c.dayNtlVlm) };
  }
  const wall = [];
  for (const coin of WALL_COINS){
    const i = uni.findIndex(u => u && u.name === coin), c = i >= 0 ? ctxs[i] : null;
    if (c && pos(c.markPx) != null) wall.push({ k: coin.slice(4), px: pos(c.markPx), ref: pos(c.prevDayPx) });
  }
  if (wall.length) last.wall = wall;
  const ctxOf = k => { const i = uni.findIndex(u => u && u.name === 'xyz:' + k); return i >= 0 ? ctxs[i] : null; };
  const chg = c => { const px = c && pos(c.markPx), ref = c && pos(c.prevDayPx); return px != null ? { px, pct: ref ? (px / ref - 1) * 100 : null } : null; };
  const ind = {}; for (const [k, n] of US_IND){ const v = chg(ctxOf(k)); if (v) ind[k] = { n, ...v }; }
  if (Object.keys(ind).length) last.mkt.ind = ind;
  const us = []; for (const [k, n, w] of US_HEAT){ const v = chg(ctxOf(k)); if (v && v.pct != null) us.push({ n, pct: +v.pct.toFixed(2), w }); }
  if (us.length) last.mkt.us = us;
  return out;
}
// the boards' 15-minute candles (the last 15 hours) with volume: [t, o, h, l, c, v]
async function pull15(coin, now){
  const d = await hl({ type: 'candleSnapshot', req: { coin, interval: '15m', startTime: now - 15 * HOUR, endTime: now } });
  if (!Array.isArray(d)) throw new Error('candleSnapshot 15m: bad shape');
  const by = new Map();
  for (const c of d){
    const t = num(c && c.t), o = pos(c.o), h = pos(c.h), l = pos(c.l), cl = pos(c.c), v = num(c.v);
    if (!t || o == null || h == null || l == null || cl == null) continue;
    by.set(t, [t, o, Math.max(h, o, cl), Math.min(l, o, cl), cl, v != null && v >= 0 ? v : 0]);
  }
  return [...by.values()].sort((a, b) => a[0] - b[0]).slice(-60);
}
// "1,131조 2,549억" → 1131.25 (조원)
const capOf = s => { const m = /([\d,]+)조(?:\s*([\d,]+)억)?/.exec(String(s || '')); return m ? +m[1].replace(/,/g, '') + (m[2] ? +m[2].replace(/,/g, '') / 10000 : 0) : null; };
async function pullKrHeat(now){
  const capsDue = now - last.mkt.capAt > 30 * MINUTE;
  const out = [];
  await Promise.all(KR_HEAT.map(async ([code, n]) => {
    try {
      const d = await getJSON(`https://m.stock.naver.com/api/stock/${code}/basic`);
      const pct = num(d && d.fluctuationsRatio);
      if (capsDue || !last.mkt.caps[code]){
        try { const i = await getJSON(`https://m.stock.naver.com/api/stock/${code}/integration`); const v = capOf(((i && i.totalInfos) || []).find(t => t.code === 'marketValue')?.value); if (v) last.mkt.caps[code] = v; } catch (e) {}
      }
      if (pct != null) out.push({ n, pct, w: last.mkt.caps[code] || 10, code });
    } catch (e) {}
  }));
  if (capsDue) last.mkt.capAt = now;
  if (out.length >= 5){ out.sort((a, b) => KR_HEAT.findIndex(q => q[0] === a.code) - KR_HEAT.findIndex(q => q[0] === b.code)); last.mkt.kr = out.map(({ code, ...r }) => r); last.mkt.krAt = now; }
}
async function pullCandles(coin, now){
  const d = await hl({ type: 'candleSnapshot', req: { coin, interval: '1m', startTime: now - HOUR, endTime: now } });
  if (!Array.isArray(d)) throw new Error('candleSnapshot: bad shape');
  const by = new Map();
  for (const c of d){
    const t = num(c && c.t), o = pos(c.o), h = pos(c.h), l = pos(c.l), cl = pos(c.c);
    if (!t || o == null || h == null || l == null || cl == null) continue;
    by.set(t, [t, o, Math.max(h, o, cl), Math.min(l, o, cl), cl]);
  }
  return [...by.values()].sort((a, b) => a[0] - b[0]);
}
async function pullBtc(now){
  const mids = await hl({ type: 'allMids' });
  const px = pos(mids && mids.BTC);
  if (now - last.btcRefAt > 10 * MINUTE){
    try {
      const t = now - 24 * HOUR;
      const d = await hl({ type: 'candleSnapshot', req: { coin: 'BTC', interval: '5m', startTime: t - 10 * MINUTE, endTime: t + MINUTE } });
      const cs = (Array.isArray(d) ? d : []).filter(c => c && c.t <= t).sort((a, b) => a.t - b.t);
      if (cs.length){ last.btcRef = pos(cs[cs.length - 1].c); last.btcRefAt = now; }
    } catch (e) {}
  }
  return px;
}
// the 코인장: price, the price 24 h ago and the last hour of 1-minute candles ([ms, o, h, l, c]) per coin
// candles [t, o, h, l, c, v] (oldest first) → one per `span` ms, on the span's boundary
function fold(cs, span){
  const out = [];
  for (const q of cs){
    const t = Math.floor(q[0] / span) * span, last = out[out.length - 1];
    if (last && last[0] === t){ last[2] = Math.max(last[2], q[2]); last[3] = Math.min(last[3], q[3]); last[4] = q[4]; last[5] += q[5]; }
    else out.push([t, q[1], q[2], q[3], q[4], q[5]]);
  }
  return out;
}
async function pullCoins(){
  const t = await getJSON('https://api.bithumb.com/public/ticker/ALL_KRW');
  const all = t && t.status === '0000' && t.data;
  if (!all) throw new Error('bithumb ALL_KRW: bad shape');
  const out = {};
  await Promise.all(KRW_COINS.map(async k => {
    const x = all[k], px = x ? pos(x.closing_price) : null;
    if (px == null) return;
    const d24 = x ? num(x.fluctate_24H) : null;
    const o = { px, ref: d24 != null && px - d24 > 0 ? px - d24 : pos(x.prev_closing_price),
      hi24: pos(x.max_price), lo24: pos(x.min_price), val24: num(x.acc_trade_value_24H), vol24: num(x.units_traded_24H) };
    try {
      // 15-minute candles: Bithumb has no 15m, so its 5m candles (200 ≈ 16 h) are folded three at a time
      const c = await getJSON(`https://api.bithumb.com/public/candlestick/${k}_KRW/5m`);   // [ms, open, close, high, low, volume]
      if (c && c.status === '0000' && Array.isArray(c.data)){
        const five = c.data.map(q => [num(q[0]), pos(q[1]), pos(q[3]), pos(q[4]), pos(q[2]), num(q[5])]).filter(q => q.every(v => v != null));
        o.cdl = fold(five, 900000).slice(-60);   // → [t, o, h, l, c, volume]
      }
    } catch (e) { if (last.coins[k] && last.coins[k].cdl) o.cdl = last.coins[k].cdl; }
    out[k] = o;
  }));
  return out;
}
async function pullUsdt(){
  const d = await getJSON(BITHUMB);
  const x = d && d.status === '0000' && d.data;
  const px = x ? pos(x.closing_price) : null;
  if (px == null) throw new Error('bithumb: bad shape');
  return { px, pct: x ? num(x.fluctate_rate_24H) : null };
}
// a KRX close: during the session the previous close (price − change), otherwise the last close itself
function krxClose(d){
  const p = pos(d && d.closePrice);
  if (p == null) return null;
  if (d.marketStatus === 'OPEN'){ const chg = num(d.compareToPreviousClosePrice); return chg != null ? p - chg : p; }
  return p;
}
async function pullNaver(){
  const keys = [['samsung', 'samsungKsClose'], ['hynix', 'hynixKsClose'], ['kospi', 'kospiClose'], ['kospi200', 'kospi200Close']];
  let changed = false;
  await Promise.all(keys.map(async ([src, key]) => {
    try { const v = krxClose(await getJSON(NAVER[src])); if (v != null && v !== anchor[key]){ anchor[key] = v; changed = true; } }
    catch (e) { console.warn('[prices] naver', src, e.message); }
  }));
  // USD/KRW: whenever 하나은행 posts a new rate, pair it with Bithumb's USDT/KRW of the moment. In between (nights,
  // weekends) the synthetic rate usdtLive × usdKrwAnchor / usdtKrwAnchor follows USDT
  try {
    const d = await getJSON(NAVER.usdkrw), x = d && (d.exchangeInfo || d.result || d);
    const v = pos(x && x.closePrice), at = x && typeof x.localTradedAt === 'string' ? x.localTradedAt : '';
    if (v != null && last.usdt != null && (at !== anchor.usdKrwAt || !anchor.usdtKrwAnchor)){
      anchor.usdKrwAnchor = v; anchor.usdtKrwAnchor = last.usdt; anchor.usdKrwAt = at; changed = true;
    }
  } catch (e) { console.warn('[prices] naver fx', e.message); }
  if (changed){ anchor.updatedAt = Date.now(); save('anchor', anchor); }
}

// KOSPI / KOSDAQ and the posted FX rates, once a minute (each failure keeps its last value)
async function pullKrx(){
  await Promise.all([
    ...Object.entries(KRX_IDX).map(async ([k, url]) => {
      try {
        const d = await getJSON(url), v = pos(d && d.closePrice);
        if (v != null) last.krx.idx[k] = { v, chg: num(d.compareToPreviousClosePrice), pct: num(d.fluctuationsRatio),
          open: d.marketStatus === 'OPEN', at: typeof d.localTradedAt === 'string' ? d.localTradedAt : '' };
      } catch (e) { console.warn('[prices] krx', k, e.message); }
    }),
    ...KRX_FX.map(async c => {
      try {
        const d = await getJSON('https://api.stock.naver.com/marketindex/exchange/FX_' + c + 'KRW'), x = d && (d.exchangeInfo || d);
        const v = pos(x && x.closePrice);
        if (v != null) last.krx.fx[c] = { v, chg: num(x.fluctuations), pct: num(x.fluctuationsRatio), unit: c === 'JPY' ? 100 : 1 };
      } catch (e) { console.warn('[prices] krx fx', c, e.message); }
    }),
  ]);
}

// headlines (titles and sources) from an RSS search: OFF unless NEWS_RSS is set. The newsroom's crawl now shows our own
// numbers and 속보 instead (Google News RSS is for personal, non-commercial use, and articles belong to their publishers)
const NEWS_RSS = process.env.NEWS_RSS === 'google' ? 'https://news.google.com/rss/search?q=' + encodeURIComponent('삼성전자 OR SK하이닉스 OR 코스피 OR 반도체 주가') + '&hl=ko&gl=KR&ceid=KR:ko' : (process.env.NEWS_RSS || '');
const unXml = t => t.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").trim();
async function pullNews(){
  const ac = new AbortController(), tm = setTimeout(() => ac.abort(), 8000);
  try {
    const r = await fetch(NEWS_RSS, { signal: ac.signal, headers: { 'User-Agent': UA } });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const xml = await r.text(), out = [], seen = new Set();
    for (const m of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)){
      const it = m[1], title = unXml((it.match(/<title>([\s\S]*?)<\/title>/) || [])[1] || '');
      let src = unXml((it.match(/<source[^>]*>([\s\S]*?)<\/source>/) || [])[1] || '');
      const at = Date.parse((it.match(/<pubDate>([\s\S]*?)<\/pubDate>/) || [])[1] || '') || 0;
      let t = title;
      if (src && t.endsWith(' - ' + src)) t = t.slice(0, -(src.length + 3));
      t = t.replace(/\s+/g, ' ').trim();
      if (!t || seen.has(t)) continue;
      seen.add(t); out.push({ t: t.slice(0, 80), src: src.slice(0, 20), at });
    }
    out.sort((a, b) => b.at - a.at);
    if (out.length) last.news = out.slice(0, 18);
  } catch (e) { console.warn('[prices] news', e.message); }
  finally { clearTimeout(tm); }
}

function anchorOut(){
  const a = {
    samsungKsClose: anchor.samsungKsClose ?? null, hynixKsClose: anchor.hynixKsClose ?? null,
    kospiClose: anchor.kospiClose ?? null, kospi200Close: anchor.kospi200Close ?? null,
    usdKrwAnchor: anchor.usdKrwAnchor ?? null, usdtKrwAnchor: anchor.usdtKrwAnchor ?? null,
    usdtKrwLivePct24h: last.usdtPct ?? null,
  };
  // nothing from Naver yet: at least the rate itself (so stock won prices can show)
  if (!a.usdKrwAnchor && last.usdt){ a.usdKrwAnchor = last.usdt; a.usdtKrwAnchor = last.usdt; }
  return a;
}
export function getAnchor(){ return { ...anchorOut(), usdtKrwLive: last.usdt, updatedAt: anchor.updatedAt || null }; }

// the synthetic USD → KRW rate the board uses
export function fxRate(){
  const a = anchorOut();
  if (!last.usdt) return null;
  return a.usdKrwAnchor && a.usdtKrwAnchor ? last.usdt * a.usdKrwAnchor / a.usdtKrwAnchor : last.usdt;
}
// what the board shows: SMSN / SKHX in won (floored to 100), SOXL in dollars. null when unknown
export function boardPrice(code){
  const s = last.stats['xyz:' + code];
  if (!s || !s.markPx) return null;
  if (code === 'SOXL') return Math.round(s.markPx * 100) / 100;
  const fx = fxRate();
  return fx ? Math.floor(s.markPx * fx / 100) * 100 : null;
}
export function pctOf(code){
  const s = last.stats['xyz:' + code];
  if (!s || !s.markPx) return null;
  if (code === 'SOXL') return s.prevDayPx ? (s.markPx / s.prevDayPx - 1) * 100 : null;
  const close = code === 'SMSN' ? anchor.samsungKsClose : anchor.hynixKsClose, fx = fxRate();
  return close && fx ? (s.markPx * fx / close - 1) * 100 : null;
}
export function pricesAge(){ return feed.cachedAt ? Date.now() - feed.cachedAt : Infinity; }

// ---- one refresh ----
let running = null;
// one refresh at a time; a caller during a refresh gets that one's promise
export function refresh(opts = {}){
  if (!running) running = doRefresh(opts).finally(() => { running = null; });
  return running;
}
async function doRefresh(opts){
  const now = Date.now();
  try {
    const jobs = {
      marks: pullMarks(),
      usdt: pullUsdt(),
      btc: pullBtc(now),
      coins: pullCoins(),
      krx: opts.marksOnly ? Promise.resolve(null) : pullKrx(),
      candles: opts.marksOnly ? Promise.resolve(null) : Promise.all(CHART_COINS.map(c => pullCandles(c, now).catch(() => null))),
      candles15: opts.marksOnly ? Promise.resolve(null) : Promise.all(CHART_COINS.map(c => pull15(c, now).catch(() => null))),
    };
    const [marks, usdt, btc, coins, , candles, candles15] = await Promise.all(Object.values(jobs).map(p => p.then(v => ({ ok: true, v }), e => ({ ok: false, e }))));
    if (marks.ok) Object.assign(last.stats, marks.v); else console.warn('[prices] marks', marks.e.message);
    if (usdt.ok){ last.usdt = usdt.v.px; last.usdtPct = usdt.v.pct; } else console.warn('[prices] usdt', usdt.e.message);
    if (btc.ok && btc.v) last.stats.BTC = { markPx: btc.v, prevDayPx: last.btcRef };
    if (coins.ok) Object.assign(last.coins, coins.v); else console.warn('[prices] coins', coins.e.message);
    if (candles.ok && candles.v) CHART_COINS.forEach((c, i) => {
      const cs = candles.v[i];
      if (cs && cs.length >= 2){ last.candles[c] = cs; last.history[c] = cs.map(k => [k[0], k[4]]); }
    });
    if (candles15.ok && candles15.v) CHART_COINS.forEach((c, i) => { const cs = candles15.v[i]; if (cs && cs.length >= 2) last.candles15[c] = cs; });
    if (!opts.marksOnly && now - last.mkt.krAt > 3 * MINUTE){ last.mkt.krAt = now; pullKrHeat(now).catch(e => console.warn('[prices] kr heat', e.message)); }
    // Naver: every 5 minutes (closes barely move), and right away when there is no anchor yet
    if (!opts.marksOnly && (now - last.naverAt > 5 * MINUTE || !anchor.usdKrwAnchor)){ last.naverAt = now; await pullNaver(); }
    if (NEWS_RSS && !opts.marksOnly && now - last.newsAt > 5 * MINUTE){ last.newsAt = now; if (last.news.length) pullNews(); else await pullNews(); }   // (the first time: wait for it)
    if (marks.ok || !feed.body){
      const stats = {};
      for (const k of [...COINS, 'BTC']) if (last.stats[k]) stats[k] = last.stats[k];
      if (Object.keys(stats).length){
        feed.cachedAt = Date.now();
        feed.body = { stats, coins: Object.fromEntries(KRW_COINS.filter(k => last.coins[k]).map(k => [k, last.coins[k]])), history: last.history, candles: last.candles, candles15: last.candles15, anchor: anchorOut(), fxRate: last.usdt, krx: last.krx, mkt: { ind: last.mkt.ind, us: last.mkt.us, kr: last.mkt.kr }, news: last.news, wall: last.wall, cachedAt: feed.cachedAt };
        feed.json = JSON.stringify(feed.body);
      }
    }
    for (const fn of listeners) try { fn(); } catch (e) { console.error(e); }
  } catch (e) { console.error('[prices] refresh', e); }
}
export function feedJSON(){ return feed.json; }

// resolves after the first refresh (so the rooms can open a 예측 round with real prices)
export function startPrices(){
  setInterval(() => refresh(), MINUTE);
  return refresh();
}
