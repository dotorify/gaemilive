// 제작국: the 국장 numbers behind the newsroom's 업종 · 수급 · 종목 레이더 · 마감 리뷰 corners, from KIS (한국투자증권
// Open API, the same keys as 속보). Refreshed in the background (every 90 s in the KRX day, every 20 min otherwise) so a
// beat never waits on it; beat.mjs reads krExtra(). Calls go one at a time with a gap (KIS counts calls per second).
//   지수 FHPUP02100000 (코스피 0001 · 코스닥 1001: 시가 · 고가 · 저가 · 오른/내린 종목 수 · 거래대금)
//   업종 FHPUP02140000 (코스피 업종 지수) · 거래대금 순위 FHPST01710000 (상위 30: 바쁜 종목, 그중 많이 오른 · 내린)
//   시장별 투자자매매동향 FHPTJ04030000 (KSP 0001 / KSQ 1001: 외국인 · 기관 · 개인 순매수, 백만 원 → 억 원)
import { rest, kisOn } from './kis.mjs';

const GAP = 1100;
const wait = ms => new Promise(r => setTimeout(r, ms));
const num = v => (v == null || v === '' ? null : Number(v));
const r2 = v => (v == null || !isFinite(v) ? null : Math.round(v * 100) / 100);
// ETF · ETN · 우선주 · 스팩 stay out of the 레이더 (we talk about companies, and never pick products)
const NOT_STOCK = /(KODEX|TIGER|RISE|ACE|KBSTAR|HANARO|SOL |PLUS|KOSEF|ARIRANG|TIMEFOLIO|WON |ETN|레버리지|인버스|선물|스팩|\d호$)/;
const isPref = n => /우[A-C]?$|우\(전환\)$/.test(n);
const SECTOR = c => /^00(0[5-9]|[12]\d|30)$/.test(c) && c !== '0027';   // 업종 (음식료 … 오락·문화), not 종합 · 규모 · 제조

let cache = { at: 0, v: null }, running = false;
export const krExtra = () => cache.v;
export const krExtraAge = () => (cache.at ? Date.now() - cache.at : Infinity);

function kstMin(ms = Date.now()){ const d = new Date(ms + 9 * 3600e3); return { wd: d.getUTCDay(), t: d.getUTCHours() * 60 + d.getUTCMinutes() }; }
const busyHours = () => { const k = kstMin(); return k.wd > 0 && k.wd < 6 && k.t >= 470 && k.t < 1215; };   // 07:50–20:15

async function index(code){
  const j = await rest('/uapi/domestic-stock/v1/quotations/inquire-index-price', 'FHPUP02100000', { FID_COND_MRKT_DIV_CODE: 'U', FID_INPUT_ISCD: code });
  const o = j.output || {}, v = num(o.bstp_nmix_prpr), op = num(o.bstp_nmix_oprc);
  return { 값: r2(v), 등락률: r2(num(o.bstp_nmix_prdy_ctrt)), 전일대비_포인트: r2(num(o.bstp_nmix_prdy_vrss)), 시가: r2(op), 고가: r2(num(o.bstp_nmix_hgpr)), 저가: r2(num(o.bstp_nmix_lwpr)),
    시가대비_포인트: v != null && op ? r2(v - op) : null, 시가대비_퍼센트: v != null && op ? r2((v / op - 1) * 100) : null,
    오른_종목: num(o.ascn_issu_cnt), 내린_종목: num(o.down_issu_cnt), 보합_종목: num(o.stnr_issu_cnt), 상한가: num(o.uplm_issu_cnt), 하한가: num(o.lslm_issu_cnt),
    거래대금_억: o.acml_tr_pbmn ? Math.round(num(o.acml_tr_pbmn) / 100) : null };
}
async function sectors(){
  const j = await rest('/uapi/domestic-stock/v1/quotations/inquire-index-category-price', 'FHPUP02140000', { FID_COND_MRKT_DIV_CODE: 'U', FID_INPUT_ISCD: '0001', FID_COND_SCR_DIV_CODE: '20214', FID_MRKT_CLS_CODE: 'K', FID_BLNG_CLS_CODE: '0' });
  const rows = (j.output2 || []).filter(r => SECTOR(r.bstp_cls_code)).map(r => ({ n: r.hts_kor_isnm.trim(), p: num(r.bstp_nmix_prdy_ctrt) })).filter(r => r.p != null).sort((a, b) => b.p - a.p);
  const fmt = r => `${r.n} ${r.p > 0 ? '+' : ''}${r.p}%`;
  return { 오른_업종_상위: rows.filter(r => r.p > 0).slice(0, 3).map(fmt), 내린_업종_하위: rows.filter(r => r.p < 0).slice(-3).reverse().map(fmt), 업종_수: rows.length, 오른_업종_수: rows.filter(r => r.p > 0).length };
}
// 거래대금 상위 30 (stocks only): the 5 busiest, and among them the biggest gainers and losers (the 레이더: companies
// people are actually trading, not thin penny moves)
async function byValue(){
  const j = await rest('/uapi/domestic-stock/v1/quotations/volume-rank', 'FHPST01710000', { FID_COND_MRKT_DIV_CODE: 'J', FID_COND_SCR_DIV_CODE: '20171', FID_INPUT_ISCD: '0000', FID_DIV_CLS_CODE: '0', FID_BLNG_CLS_CODE: '3',
    FID_TRGT_CLS_CODE: '111111111', FID_TRGT_EXLS_CLS_CODE: '0000000000', FID_INPUT_PRICE_1: '', FID_INPUT_PRICE_2: '', FID_VOL_CNT: '', FID_INPUT_DATE_1: '' });
  const rows = (j.output || []).filter(r => !NOT_STOCK.test(r.hts_kor_isnm) && !isPref(r.hts_kor_isnm))
    .map(r => ({ n: r.hts_kor_isnm.trim(), p: num(r.prdy_ctrt), v: Math.round(num(r.acml_tr_pbmn) / 1e8) })).filter(r => r.p != null);
  const t = r => `${r.n} ${r.p > 0 ? '+' : ''}${r.p}%`;
  const up = rows.filter(r => r.p > 0).sort((a, b) => b.p - a.p), dn = rows.filter(r => r.p < 0).sort((a, b) => a.p - b.p);
  return { top: rows.slice(0, 5).map(r => `${t(r)} (거래대금 ${r.v.toLocaleString()}억)`), up: up.slice(0, 3).map(t), dn: dn.slice(0, 3).map(t) };
}
async function investors(mkt, code){
  const j = await rest('/uapi/domestic-stock/v1/quotations/inquire-investor-time-by-market', 'FHPTJ04030000', { fid_input_iscd: mkt, fid_input_iscd_2: code });
  const o = Array.isArray(j.output) ? j.output[0] : j.output || {};
  const e = k => (o[k] == null ? null : Math.round(num(o[k]) / 100));   // 백만 원 → 억 원
  const v = { 외국인: e('frgn_ntby_tr_pbmn'), 기관: e('orgn_ntby_tr_pbmn'), 개인: e('prsn_ntby_tr_pbmn') };
  return v.외국인 === 0 && v.기관 === 0 && v.개인 === 0 ? null : v;
}

async function refresh(){
  if (running || !kisOn) return;
  running = true;
  const v = {}, step = async (name, fn) => { try { v[name] = await fn(); } catch (e) { v[name + '_오류'] = e.message.slice(0, 60); } await wait(GAP); };
  try {
    await step('코스피_지수', () => index('0001'));
    await step('코스닥_지수', () => index('1001'));
    await step('업종', sectors);
    await step('_순위', byValue);
    if (v._순위){ v.거래대금_상위 = v._순위.top; v.거래대금상위중_많이_오른 = v._순위.up; v.거래대금상위중_많이_내린 = v._순위.dn; delete v._순위; }
    await step('코스피_순매수_억', () => investors('KSP', '0001'));
    await step('코스닥_순매수_억', () => investors('KSQ', '1001'));
    if (v.코스피_지수 || v.업종){ cache = { at: Date.now(), v }; }
  } finally { running = false; }
}
export function startMarket(log = console.log){
  if (!kisOn) return;
  const loop = async () => {
    const t0 = Date.now();
    await refresh().catch(e => log('[market]', e.message));
    setTimeout(loop, Math.max(5000, (busyHours() ? 90e3 : 20 * 60e3) - (Date.now() - t0)));
  };
  setTimeout(loop, 4000);
}
export const refreshMarket = refresh;
