// 제작국 PC: 시장조치 감지 (한국투자증권 KIS Developers Open API): VI(변동성완화장치), 서킷브레이커, 사이드카, 거래정지.
// Runs inside studio-pc/index.mjs, which sends each event to the 송출국 (ant.khclabs.com) over its link. The keys stay
// on this PC: KIS_APP_KEY + KIS_APP_SECRET (studio-pc/.env); KIS_ENV=vps for the 모의투자 server.
//   · 실시간 웹소켓: 국내주식 장운영정보 H0STMKO0 (watched big caps: VI 발동·해제, 거래정지) and 국내지수 실시간체결
//     H0UPCNT0 (코스피 0001, 코스닥 1001: the real index, for the 서킷브레이커 stage).
//   · REST, every 20 s in session: 변동성완화장치(VI) 현황 FHPST01390000 (every VI in the market: the watched ones go
//     out at once, the rest in a short 브리핑 now and then) and 종합 시황/공시(제목) FHKST01011800 (only to notice the
//     거래소's 서킷브레이커 / 사이드카 notices: titles are never sent on, the hosts say it in their own words).
import fs from 'node:fs';
import path from 'node:path';
import WebSocket from 'ws';
import { fileURLToPath } from 'node:url';

const KEY = process.env.KIS_APP_KEY || '', SECRET = process.env.KIS_APP_SECRET || '';
const VPS = process.env.KIS_ENV === 'vps';
const BASE = VPS ? 'https://openapivts.koreainvestment.com:29443' : 'https://openapi.koreainvestment.com:9443';
const WS_URL = VPS ? 'ws://ops.koreainvestment.com:31000' : 'ws://ops.koreainvestment.com:21000';
const CACHE = path.join(path.dirname(fileURLToPath(import.meta.url)), '.cache');
const TOKEN_FILE = path.join(CACHE, 'kis-token.json');
export const kisOn = !!(KEY && SECRET);
export const viCountToday = () => viToday.size;

// the big caps whose VI / 거래정지 go out at once (the 시장 한눈에 heatmap's 20)
export const WATCH = new Map([['005930', '삼성전자'], ['000660', 'SK하이닉스'], ['402340', 'SK스퀘어'], ['373220', 'LG에너지솔루션'],
  ['207940', '삼성바이오로직스'], ['009150', '삼성전기'], ['005380', '현대차'], ['105560', 'KB금융'], ['068270', '셀트리온'],
  ['032830', '삼성생명'], ['028260', '삼성물산'], ['055550', '신한지주'], ['000270', '기아'], ['006400', '삼성SDI'],
  ['012450', '한화에어로스페이스'], ['012330', '현대모비스'], ['034020', '두산에너빌리티'], ['035420', 'NAVER'],
  ['329180', 'HD현대중공업'], ['035720', '카카오']]);
const VI_KIND = { 1: '정적', 2: '동적', 3: '정적·동적' };
const CB_STAGES = [[-20, 3], [-15, 2], [-8, 1]];   // 코스피·코스닥 전일 대비 하락률 → 단계 (1분 넘게 머물면 발동)

// ---- events (handed to index.mjs, which sends them to the 송출국) ----
let sink = () => {};
const lastVi = new Map();
export function emit(a){
  if (a.type === 'vi' && !a.test){ const t = lastVi.get(a.code) || 0; if (Date.now() - t < 3 * 60e3) return null; lastVi.set(a.code, Date.now()); }   // (the socket and the poll can both see one VI)
  const ev = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), at: Date.now(), ...a };
  try { sink(ev); } catch (e) {}
  return ev;
}

// ---- KST helpers ----
function kst(ms = Date.now()){ const d = new Date(ms + 9 * 3600e3); return { y: d.getUTCFullYear(), mo: d.getUTCMonth() + 1, d: d.getUTCDate(), h: d.getUTCHours(), m: d.getUTCMinutes(), wd: d.getUTCDay() }; }
const ymd = k => `${k.y}${String(k.mo).padStart(2, '0')}${String(k.d).padStart(2, '0')}`;
// the KRX session where VI / 서킷브레이커 / 사이드카 happen (장 전 동시호가 08:30 … 시간외 단일가 18:00), weekdays
function inSession(ms){ const k = kst(ms), t = k.h * 60 + k.m; return k.wd > 0 && k.wd < 6 && t >= 510 && t < 1080; }

// ---- REST ----
let token = null;
async function getToken(){
  if (token && token.exp - Date.now() > 10 * 60e3) return token.v;
  try { const t = JSON.parse(fs.readFileSync(TOKEN_FILE, 'utf8')); if (t.base === BASE && t.exp - Date.now() > 10 * 60e3){ token = t; return t.v; } } catch (e) {}
  const r = await fetch(BASE + '/oauth2/tokenP', { method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ grant_type: 'client_credentials', appkey: KEY, appsecret: SECRET }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) throw new Error('token ' + r.status + ' ' + (j.error_description || j.msg1 || ''));
  const exp = j.access_token_token_expired ? Date.parse(j.access_token_token_expired.replace(' ', 'T') + '+09:00') : Date.now() + (j.expires_in || 86400) * 1000;
  token = { v: j.access_token, exp, base: BASE };
  try { fs.mkdirSync(CACHE, { recursive: true }); fs.writeFileSync(TOKEN_FILE, JSON.stringify(token), { mode: 0o600 }); } catch (e) {}   // (KIS: one token a day; issuing often can get the key limited)
  return token.v;
}
async function rest(apiPath, trId, params){
  const tk = await getToken();
  const r = await fetch(BASE + apiPath + '?' + new URLSearchParams(params), { headers: { 'content-type': 'application/json; charset=utf-8',
    authorization: 'Bearer ' + tk, appkey: KEY, appsecret: SECRET, tr_id: trId, custtype: 'P' }, signal: AbortSignal.timeout(8000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || (j.rt_cd && j.rt_cd !== '0')) throw new Error(trId + ' ' + r.status + ' ' + (j.msg1 || ''));
  return j;
}

// VI 현황: new 발동 rows → events (watched ones at once; the rest counted for the 브리핑)
const seenVi = new Set(), viToday = new Map();
let viDay = '', lastBrief = 0;
async function pollVi(){
  const k = kst(), day = ymd(k);
  if (day !== viDay){ viDay = day; seenVi.clear(); viToday.clear(); }
  const j = await rest('/uapi/domestic-stock/v1/quotations/inquire-vi-status', 'FHPST01390000', { FID_DIV_CLS_CODE: '0', FID_COND_SCR_DIV_CODE: '20139',
    FID_MRKT_CLS_CODE: '0', FID_INPUT_ISCD: '', FID_RANK_SORT_CLS_CODE: '0', FID_INPUT_DATE_1: day, FID_TRGT_CLS_CODE: '', FID_TRGT_EXLS_CLS_CODE: '' });
  const rows = Array.isArray(j.output) ? j.output : j.output ? [j.output] : [];
  const fresh = [];
  for (const r of rows){
    const code = r.mksc_shrn_iscd, at = r.cntg_vi_hour;
    if (!code || !at) continue;
    const key = code + at;
    viToday.set(code, r.hts_kor_isnm || code);
    if (seenVi.has(key)) continue;
    seenVi.add(key);
    fresh.push(r);
  }
  if (!booted.vi){ booted.vi = true; return; }   // (the first read is today's backlog: no alerts for it)
  for (const r of fresh){
    const code = r.mksc_shrn_iscd;
    if (!WATCH.has(code)) continue;
    const dprt = Number(r.vi_kind_code === '2' ? r.vi_dmc_dprt : r.vi_dprt);
    emit({ type: 'vi', code, name: WATCH.get(code), kind: VI_KIND[r.vi_kind_code] || '', price: Number(r.vi_prc) || null, dev: isFinite(dprt) ? dprt : null, src: 'kis' });
  }
  const others = fresh.filter(r => !WATCH.has(r.mksc_shrn_iscd));
  if (others.length && Date.now() - lastBrief > 15 * 60e3){
    lastBrief = Date.now();
    emit({ type: 'vi-brief', count: viToday.size, names: others.slice(-3).map(r => r.hts_kor_isnm).filter(Boolean), src: 'kis' });
  }
}
// 종합 시황/공시(제목): only to notice the 거래소's 서킷브레이커 / 사이드카 notices
const seenNews = new Set();
async function pollNotices(){
  const k = kst();
  const j = await rest('/uapi/domestic-stock/v1/quotations/news-title', 'FHKST01011800', { FID_NEWS_OFER_ENTP_CODE: '', FID_COND_MRKT_CLS_CODE: '',
    FID_INPUT_ISCD: '', FID_TITL_CNTT: '', FID_INPUT_DATE_1: ymd(k), FID_INPUT_HOUR_1: '', FID_RANK_SORT_CLS_CODE: '', FID_INPUT_SRNO: '' });
  const rows = Array.isArray(j.output) ? j.output : [];
  const first = !booted.news;
  booted.news = true;
  for (const r of rows){
    const id = r.cntt_usiq_srno || (r.data_tm + r.hts_pbnt_titl_cntt);
    if (seenNews.has(id)) continue;
    seenNews.add(id);
    if (first) continue;
    const t = String(r.hts_pbnt_titl_cntt || '');
    const mkt = /코스닥|KOSDAQ/i.test(t) ? '코스닥' : '코스피';
    if (/서킷\s*브레이커|Circuit\s*Breaker|매매거래\s*(?:일시)?중단/i.test(t) && !/해제|재개/.test(t)){
      const stage = /3\s*단계/.test(t) ? 3 : /2\s*단계/.test(t) ? 2 : 1;
      raiseCb(mkt, stage, 'notice');
    } else if (/사이드카|Sidecar|프로그램\s*매매\s*호가.*효력\s*(?:일시)?정지/i.test(t) && !/해제/.test(t)){
      const side = /매도/.test(t) ? '매도' : /매수/.test(t) ? '매수' : '';
      if (!fired.has('sc' + mkt + ymd(k))){ fired.add('sc' + mkt + ymd(k)); emit({ type: 'sidecar', market: mkt, side, src: 'kis' }); }
    }
  }
  if (seenNews.size > 3000) seenNews.clear();
}

// ---- 서킷브레이커 from the real index: below a stage's line for more than a minute (or the 거래소 notice) ----
const fired = new Set(), below = new Map();
function raiseCb(market, stage, how){
  const key = 'cb' + market + stage + ymd(kst());
  if (fired.has(key)) return;
  fired.add(key);
  emit({ type: 'cb', market, stage, how, src: 'kis' });
}
function onIndex(market, pct){
  if (!isFinite(pct)) return;
  for (const [line, stage] of CB_STAGES){
    const k = market + stage;
    if (pct <= line){ if (!below.has(k)) below.set(k, Date.now()); else if (Date.now() - below.get(k) >= 60e3) raiseCb(market, stage, 'index'); }
    else below.delete(k);
  }
}

// ---- the websocket: 장운영정보 (VI, 거래정지) for the watched codes, the two indices ----
const MKO = ['code', 'halt', 'haltWhy', 'mkop', 'antcMkop', 'ext', 'divi', 'stat', 'vi', 'ovtmVi', 'exch'];
const IDX = { bstp_cls_code: 0, prdy_ctrt: 9 };
const viState = new Map(), haltState = new Map();
let ws = null, wsBackoff = 5000;
// the 웹소켓 접속키: kept like the token (a day), so reconnects don't ask for a new one each time
const APPROVAL_FILE = path.join(CACHE, 'kis-approval.json');
let appr = null;
async function approval(){
  if (appr && Date.now() - appr.at < 20 * 3600e3) return appr.v;
  try { const t = JSON.parse(fs.readFileSync(APPROVAL_FILE, 'utf8')); if (t.base === BASE && Date.now() - t.at < 20 * 3600e3){ appr = t; return t.v; } } catch (e) {}
  const v = await newApproval();
  appr = { v, at: Date.now(), base: BASE };
  try { fs.mkdirSync(CACHE, { recursive: true }); fs.writeFileSync(APPROVAL_FILE, JSON.stringify(appr), { mode: 0o600 }); } catch (e) {}
  return v;
}
async function newApproval(){
  const r = await fetch(BASE + '/oauth2/Approval', { method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ grant_type: 'client_credentials', appkey: KEY, secretkey: SECRET }) });
  const j = await r.json().catch(() => ({}));
  if (!j.approval_key) throw new Error('approval ' + r.status);
  return j.approval_key;
}
function onRow(trId, f){
  if (trId === 'H0STMKO0'){
    const o = Object.fromEntries(MKO.map((k, i) => [k, f[i]]));
    const name = WATCH.get(o.code);
    if (!name) return;
    const vi = o.vi && o.vi !== 'N' && o.vi !== '0', was = viState.get(o.code);
    viState.set(o.code, vi);
    if (vi && was !== true) emit({ type: 'vi', code: o.code, name, kind: VI_KIND[o.vi] || '', src: 'kis-rt' });
    const halt = o.halt === 'Y', h0 = haltState.get(o.code);
    haltState.set(o.code, halt);
    if (halt && h0 !== true) emit({ type: 'halt', code: o.code, name, src: 'kis-rt' });
  } else if (trId === 'H0UPCNT0'){
    const code = f[IDX.bstp_cls_code], pct = Number(f[IDX.prdy_ctrt]);
    onIndex(code === '1001' ? '코스닥' : '코스피', pct);
  }
}
async function openWs(){
  if (ws || !inSession(Date.now() + 10 * 60e3)) return;
  let key;
  try { key = await approval(); } catch (e) { console.warn('[kis] ws approval:', e.message); return; }
  const sock = ws = new WebSocket(WS_URL);
  const sub = (trId, trKey) => sock.send(JSON.stringify({ header: { approval_key: key, custtype: 'P', tr_type: '1', 'content-type': 'utf-8' }, body: { input: { tr_id: trId, tr_key: trKey } } }));
  sock.on('open', () => {
    wsBackoff = 5000;
    let i = 0;
    const list = [...[...WATCH.keys()].map(c => ['H0STMKO0', c]), ['H0UPCNT0', '0001'], ['H0UPCNT0', '1001']];
    const t = setInterval(() => { if (i >= list.length || sock.readyState !== 1){ clearInterval(t); return; } sub(...list[i++]); }, 120);   // (gently: one a tick)
  });
  sock.on('message', buf => {
    const raw = buf.toString();
    if (raw[0] === '0' || raw[0] === '1'){
      const p = raw.split('|');
      if (p.length < 4) return;
      const trId = p[1], n = parseInt(p[2], 10) || 1, f = p[3].split('^'), per = Math.floor(f.length / n);
      for (let i = 0; i < n; i++) onRow(trId, f.slice(i * per, (i + 1) * per));
      return;
    }
    try { const j = JSON.parse(raw); if (j.header && j.header.tr_id === 'PINGPONG') sock.pong(raw); } catch (e) {}
  });
  const done = () => { if (ws === sock) ws = null; };
  sock.on('close', done);
  sock.on('error', e => { console.warn('[kis] ws:', e.message); done(); });
}
function closeWs(){ if (ws){ try { ws.close(); } catch (e) {} ws = null; } }

// ---- the loop ----
const booted = { vi: false, news: false };
let busy = false;
async function tick(){
  if (busy) return;
  busy = true;
  try {
    if (!inSession(Date.now())){ closeWs(); booted.vi = booted.news = false; return; }
    await openWs();
    await pollVi().catch(e => console.warn('[kis] vi:', e.message));
    await pollNotices().catch(e => console.warn('[kis] notices:', e.message));
  } finally { busy = false; }
}
export function startKis(onEvent){
  if (onEvent) sink = onEvent;
  if (!kisOn){ console.log('[kis] off (KIS_APP_KEY / KIS_APP_SECRET not set in studio-pc/.env)'); return; }
  console.log(`[kis] on (${VPS ? '모의투자' : '실전'}): VI · 서킷브레이커 · 사이드카 · 거래정지`);
  tick(); setInterval(tick, 20e3);
}

// --check: are the keys good? token, the 웹소켓 접속키, and one read of each REST call for the last weekday
export async function kisCheck(){
  const out = [];
  const step = async (name, fn) => { try { out.push([name, true, await fn()]); } catch (e) { out.push([name, false, e.message]); } };
  let d = Date.now(); while ([0, 6].includes(kst(d).wd)) d -= 86400e3;
  const day = ymd(kst(d));
  await step('토큰 발급', async () => { await getToken(); return '만료 ' + new Date(token.exp + 9 * 3600e3).toISOString().slice(0, 16).replace('T', ' ') + ' KST'; });
  await step('웹소켓 접속키', async () => { await approval(); return '발급됨'; });
  await step(`VI 현황 (${day})`, async () => {
    const j = await rest('/uapi/domestic-stock/v1/quotations/inquire-vi-status', 'FHPST01390000', { FID_DIV_CLS_CODE: '0', FID_COND_SCR_DIV_CODE: '20139',
      FID_MRKT_CLS_CODE: '0', FID_INPUT_ISCD: '', FID_RANK_SORT_CLS_CODE: '0', FID_INPUT_DATE_1: day, FID_TRGT_CLS_CODE: '', FID_TRGT_EXLS_CLS_CODE: '' });
    const rows = Array.isArray(j.output) ? j.output : j.output ? [j.output] : [];
    const watched = rows.filter(r => WATCH.has(r.mksc_shrn_iscd)).map(r => `${r.hts_kor_isnm} ${VI_KIND[r.vi_kind_code] || r.vi_kind_code} ${r.cntg_vi_hour}`);
    return `${rows.length}건${rows[0] ? ` (예: ${rows[0].hts_kor_isnm} ${rows[0].cntg_vi_hour})` : ''}${watched.length ? ` · 대형주: ${watched.slice(0, 3).join(', ')}` : ''}`;
  });
  await step(`시황·공시 제목 (${day})`, async () => {
    const j = await rest('/uapi/domestic-stock/v1/quotations/news-title', 'FHKST01011800', { FID_NEWS_OFER_ENTP_CODE: '', FID_COND_MRKT_CLS_CODE: '',
      FID_INPUT_ISCD: '', FID_TITL_CNTT: '', FID_INPUT_DATE_1: day, FID_INPUT_HOUR_1: '', FID_RANK_SORT_CLS_CODE: '', FID_INPUT_SRNO: '' });
    const rows = Array.isArray(j.output) ? j.output : [];
    const hits = rows.filter(r => /서킷|사이드카|매매거래\s*(?:일시)?중단|효력\s*(?:일시)?정지/.test(r.hts_pbnt_titl_cntt || '')).length;
    return `${rows.length}건 받음 · 서킷·사이드카 관련 ${hits}건`;
  });
  return out;
}
export { rest };
