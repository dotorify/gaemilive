// 제작국: 사회 · 엔터 코너의 재료 (기사 본문 · 언론사 제목은 쓰지 않음). Refreshed every 20 minutes in the background.
//   · 정부 보도자료 목록 (정책브리핑 브리핑룸): 제목 · 날짜 · 부처. 국가·지자체가 업무상 만든 저작물은 자유 이용
//     (저작권법 제24조의2); the hosts say what the title says, in their own words, and name the 부처 and 정책브리핑.
//   · Google 트렌드 (지금 많이 찾는 검색어, 한국): 검색어와 대략의 검색량만. 그 사람·일에 대해 사실처럼 말하지 않음.
//   · KOBIS 일별 박스오피스 (영화진흥위원회 오픈API, KOBIS_KEY 있을 때): 어제 1~5위, 관객 수.
const UA = { 'user-agent': 'Mozilla/5.0 (gaemilive studio)' };
let cache = { at: 0, v: null }, running = false;
export const feeds = () => cache.v;

const strip = s => String(s || '').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();

async function pressReleases(){
  const h = await (await fetch('https://m.korea.kr/briefing/pressReleaseList.do', { headers: UA, signal: AbortSignal.timeout(10000) })).text();
  const out = [];
  for (const m of h.matchAll(/pressReleaseView\.do\?newsId=\d+[\s\S]*?<strong>([\s\S]*?)<\/strong>[\s\S]*?<span class="source">\s*<span>([\d.]+)<\/span>\s*<span>([^<]+)<\/span>/g)){
    const title = strip(m[1]).replace(/^\((참고|설명|보도|정정)\)\s*/, '');
    if (title && !/인사|부고|채용|입찰|공고/.test(title)) out.push({ 제목: title, 부처: strip(m[3]), 날짜: m[2] });
  }
  return out.slice(0, 12);
}
async function trends(){
  const x = await (await fetch('https://trends.google.com/trending/rss?geo=KR', { headers: UA, signal: AbortSignal.timeout(10000) })).text();
  const out = [];
  for (const m of x.matchAll(/<item>[\s\S]*?<title>([^<]+)<\/title>[\s\S]*?<ht:approx_traffic>([^<]+)<\/ht:approx_traffic>/g)){
    const k = strip(m[1]);
    if (/[가-힣a-zA-Z0-9]/.test(k) && !/[\u0E00-\u0E7F\u0600-\u06FF]/.test(k)) out.push({ 검색어: k, 검색량: m[2].trim() });   // (Korean / Latin only)
  }
  return out.sort((a, b) => parseInt(b.검색량.replace(/\D/g, ''), 10) - parseInt(a.검색량.replace(/\D/g, ''), 10)).slice(0, 12);
}
async function boxOffice(){
  const key = process.env.KOBIS_KEY;
  if (!key) return null;
  const d = new Date(Date.now() + 9 * 3600e3 - 86400e3), ymd = d.toISOString().slice(0, 10).replace(/-/g, '');
  const j = await (await fetch(`https://www.kobis.or.kr/kobisopenapi/webservice/rest/boxoffice/searchDailyBoxOfficeList.json?key=${encodeURIComponent(key)}&targetDt=${ymd}`, { signal: AbortSignal.timeout(10000) })).json();
  const list = (j.boxOfficeResult && j.boxOfficeResult.dailyBoxOfficeList) || [];
  return { 날짜: `${+ymd.slice(4, 6)}월 ${+ymd.slice(6)}일`, 순위: list.slice(0, 5).map(r => ({ 순위: +r.rank, 영화: r.movieNm, 관객: +r.audiCnt, 누적관객: +r.audiAcc, 신규: r.rankOldAndNew === 'NEW' })) };
}

async function refresh(){
  if (running) return; running = true;
  const v = {};
  try {
    try { v.정부_보도자료 = await pressReleases(); } catch (e) { v.정부_보도자료_오류 = e.message.slice(0, 60); }
    try { v.많이_찾는_검색어 = await trends(); } catch (e) { v.검색어_오류 = e.message.slice(0, 60); }
    try { const b = await boxOffice(); if (b) v.박스오피스 = b; } catch (e) { v.박스오피스_오류 = e.message.slice(0, 60); }
    if (v.정부_보도자료 || v.많이_찾는_검색어) cache = { at: Date.now(), v };
  } finally { running = false; }
}
export function startFeeds(){ const loop = async () => { await refresh().catch(() => {}); setTimeout(loop, 20 * 60e3); }; setTimeout(loop, 2000); }
export const refreshFeeds = refresh;
