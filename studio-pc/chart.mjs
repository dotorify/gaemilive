// 제작국: 차트 분석 코너. Each time the corner comes round, the next subject in turn (국장 hours: 지수 · 대형주 일봉;
// night and weekend: 비트코인 · SOXL 15분봉 too). The indicators are worked out here (이동평균, RSI, 최근 고저 대비 위치,
// 이격도, 거래량, 연속 상승·하락) so the hosts read them, never compute them; the candles go to the screen as a chart.
//   일봉: KIS 국내업종 기간별시세 FHKUP03500100 · 국내주식 기간별시세 FHKST03010100. 15분봉: the 송출국's own feed.
import { rest, kisOn } from './kis.mjs';

const KR = [['index', '0001', '코스피'], ['stock', '005930', '삼성전자'], ['stock', '000660', 'SK하이닉스'], ['index', '1001', '코스닥'],
  ['stock', '005380', '현대차'], ['stock', '373220', 'LG에너지솔루션'], ['stock', '012450', '한화에어로스페이스'], ['stock', '035420', 'NAVER']];
const NIGHT = [['feed', 'BTC', '비트코인'], ['feed', 'xyz:SOXL', 'SOXL'], ['index', '0001', '코스피'], ['feed', 'xyz:SKHX', 'SK하이닉스(추종)'], ['stock', '005930', '삼성전자']];
let turn = 0;
const cache = new Map();
const r1 = v => (v == null || !isFinite(v) ? null : Math.round(v * 10) / 10);
const r0 = v => (v == null || !isFinite(v) ? null : Math.round(v));

function kst(){ const d = new Date(Date.now() + 9 * 3600e3); return { wd: d.getUTCDay(), t: d.getUTCHours() * 60 + d.getUTCMinutes(), ymd: d.toISOString().slice(0, 10).replace(/-/g, '') }; }
function nextSubject(){
  const k = kst(), krTime = k.wd > 0 && k.wd < 6 && k.t >= 360 && k.t < 1200;
  const list = krTime || !kisOn ? (kisOn ? KR : NIGHT.filter(x => x[0] === 'feed')) : NIGHT;
  return list[turn++ % list.length];
}

async function daily(kind, code){
  const key = kind + code, c = cache.get(key);
  if (c && Date.now() - c.at < 30 * 60e3) return c.v;
  const k = kst(), from = new Date(Date.now() - 200 * 86400e3).toISOString().slice(0, 10).replace(/-/g, '');
  const j = kind === 'index'
    ? await rest('/uapi/domestic-stock/v1/quotations/inquire-daily-indexchartprice', 'FHKUP03500100', { FID_COND_MRKT_DIV_CODE: 'U', FID_INPUT_ISCD: code, FID_INPUT_DATE_1: from, FID_INPUT_DATE_2: k.ymd, FID_PERIOD_DIV_CODE: 'D' })
    : await rest('/uapi/domestic-stock/v1/quotations/inquire-daily-itemchartprice', 'FHKST03010100', { FID_COND_MRKT_DIV_CODE: 'J', FID_INPUT_ISCD: code, FID_INPUT_DATE_1: from, FID_INPUT_DATE_2: k.ymd, FID_PERIOD_DIV_CODE: 'D', FID_ORG_ADJ_PRC: '0' });
  const v = (j.output2 || []).map(r => kind === 'index'
    ? [r.stck_bsop_date, +r.bstp_nmix_oprc, +r.bstp_nmix_hgpr, +r.bstp_nmix_lwpr, +r.bstp_nmix_prpr, +r.acml_vol]
    : [r.stck_bsop_date, +r.stck_oprc, +r.stck_hgpr, +r.stck_lwpr, +r.stck_clpr, +r.acml_vol]).filter(x => x[4] > 0).reverse();   // oldest first
  cache.set(key, { at: Date.now(), v });
  return v;
}
async function fromFeed(base, sym){
  const f = await (await fetch(base.replace(/^ws/, 'http') + '/gaekjang/prices', { signal: AbortSignal.timeout(6000) })).json();
  const raw = sym === 'BTC' ? (f.coins && f.coins.BTC && f.coins.BTC.cdl) : (f.candles15 && f.candles15[sym]);
  return (raw || []).map(c => Array.isArray(c) ? [c[0], c[1], c[2], c[3], c[4], c[5] || 0] : [c.t, c.o, c.h, c.l, c.c, c.v || 0]).filter(x => x[4] > 0);
}

const ma = (a, n) => (a.length >= n ? a.slice(-n).reduce((s, x) => s + x, 0) / n : null);
function rsi(cl, n = 14){
  if (cl.length <= n) return null;
  let g = 0, l = 0;
  for (let i = cl.length - n; i < cl.length; i++){ const d = cl[i] - cl[i - 1]; if (d > 0) g += d; else l -= d; }
  return l === 0 ? 100 : 100 - 100 / (1 + g / l);
}
function indicators(c, unit){
  const cl = c.map(x => x[4]), vol = c.map(x => x[5]), last = cl[cl.length - 1], prev = cl[cl.length - 2];
  const m5 = ma(cl, 5), m20 = ma(cl, 20), m60 = ma(cl, 60), hi20 = Math.max(...c.slice(-20).map(x => x[2])), lo20 = Math.min(...c.slice(-20).map(x => x[3]));
  let streak = 0; for (let i = cl.length - 1; i > 0; i--){ const d = Math.sign(cl[i] - cl[i - 1]); if (!d || (streak && Math.sign(streak) !== d)) break; streak += d; }
  const v20 = ma(vol.slice(0, -1), 20);
  const o = { 봉: unit, 마지막_봉_종가: last, 직전_봉_대비_퍼센트: prev ? r1((last / prev - 1) * 100) : null,
    이동평균_5: m5 && r1(m5), 이동평균_20: m20 && r1(m20), 이동평균_60: m60 && r1(m60),
    이동평균_위치: [m5, m20, m60].every(x => x == null) ? null : `종가가 ${[['5', m5], ['20', m20], ['60', m60]].filter(([, m]) => m != null).map(([n, m]) => `${n}${unit === '일봉' ? '일' : '봉'}선 ${last >= m ? '위' : '아래'}`).join(', ')}`,
    정배열_역배열: m5 && m20 && m60 ? (m5 > m20 && m20 > m60 ? '정배열 (단기선이 위)' : m5 < m20 && m20 < m60 ? '역배열 (단기선이 아래)' : '섞여 있음') : null,
    이격도_20_퍼센트: m20 ? r1((last / m20 - 1) * 100) : null,
    RSI_14: r0(rsi(cl)), 최근20봉_고가: hi20, 최근20봉_저가: lo20,
    최근20봉_범위_위치_퍼센트: hi20 > lo20 ? r0((last - lo20) / (hi20 - lo20) * 100) : null,
    거래량_20봉_평균대비_배: v20 ? r1(vol[vol.length - 1] / v20) : null,
    연속: streak ? `${Math.abs(streak)}${unit === '일봉' ? '일' : '봉'} 연속 ${streak > 0 ? '상승' : '하락'}` : null };
  for (const k of Object.keys(o)) if (o[k] == null) delete o[k];
  return o;
}

// the next 차트 분석: { 종목, 봉, 지표 } for the facts, and the candles (last 40) + moving averages for the screen
export async function chartPick(base){
  for (let tries = 0; tries < 3; tries++){
    const [kind, code, name] = nextSubject();
    try {
      const c = kind === 'feed' ? await fromFeed(base, code) : await daily(kind, code);
      if (c.length < 25) continue;
      const unit = kind === 'feed' ? '15분봉' : '일봉', ind = indicators(c, unit);
      const tail = c.slice(-40), cl = c.map(x => x[4]), mas = n => tail.map((_, i) => ma(cl.slice(0, cl.length - tail.length + i + 1), n)).map(v => (v == null ? null : +v.toFixed(2)));
      return { facts: { 종목: name, ...ind }, screen: { title: `${name} ${unit}`, unit, c: tail.map(x => [+x[1], +x[2], +x[3], +x[4]]), ma5: mas(5), ma20: mas(20), rsi: ind.RSI_14 ?? null } };
    } catch (e) { if (process.env.BEAT_DEBUG) console.warn('[chart]', name, e.message); }
  }
  return null;
}
