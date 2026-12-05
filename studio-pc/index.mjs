// 제작국 (studio-pc): the program that runs on the office PC. It dials the 송출국 (the room server) and keeps the line
// open, so nothing on this PC has to be reachable from outside. Over it, it sends:
//   · 속보 — 시장조치 detected here (kis.mjs: 한국투자증권 Open API, keys only on this PC)
//   · (next) the newsroom's script and voice, 15 s at a time, written from fresh numbers when the server asks.
// Settings: studio-pc/.env (copy .env.example). Run from the repo root:  node studio-pc/index.mjs
// Test without keys:  node studio-pc/index.mjs --test vi 005930   (also: cb 1 [코스닥] | sidecar [매수] | halt 000660 | brief)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import WebSocket from 'ws';

const HERE = path.dirname(fileURLToPath(import.meta.url));
// a tiny .env reader (KEY=value lines; real environment variables win). --ant reads .env.ant (the ant.khclabs.com
// 송출국: STUDIO_SERVER=wss://ant.khclabs.com and its STUDIO_KEY), then .env for the rest (the KIS keys)
const ENV_FILES = process.argv.includes('--ant') ? ['.env.ant', '.env'] : ['.env'];
for (const f of ENV_FILES) try {
  for (const line of fs.readFileSync(path.join(HERE, f), 'utf8').split('\n')){
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line);
    if (m && !line.trim().startsWith('#') && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
} catch (e) {}
const { startKis, kisOn, WATCH, viCountToday } = await import('./kis.mjs');
const { news, noteAlert } = await import('./news.mjs');
const { beat, beatOn, warmVoice, closeVoice, voiceOnly } = await import('./beat.mjs');
const SCRIPT_MODE = (process.env.BEAT_MODE || 'script') === 'script';
const { nextBeat, planOnce } = await import('./script.mjs');
const { startMarket } = await import('./market.mjs');
const { startFeeds, refreshFeeds } = await import('./feeds.mjs');

// --check: try the 한국투자증권 keys (token, 웹소켓 접속키, one read of each REST call), print, exit
if (process.argv.includes('--check')){
  const { kisCheck } = await import('./kis.mjs');
  if (!kisOn){ console.error('KIS_APP_KEY / KIS_APP_SECRET가 studio-pc/.env 에 없어요'); process.exit(1); }
  const r = await kisCheck();
  for (const [name, ok, msg] of r) console.log(`${ok ? '✓' : '✗'} ${name}: ${msg}`);
  process.exit(r.every(x => x[1]) ? 0 : 1);
}

const SERVER = (process.env.STUDIO_SERVER || 'ws://localhost:8810').replace(/\/+$/, '');
const KEY = process.env.STUDIO_KEY || '';
const VERSION = 'studio-pc 0.1';
if (!KEY){ console.error('[studio] STUDIO_KEY가 없어요. 객장에서 운영자로 /제작국 을 치면 키가 나와요 → studio-pc/.env 에 STUDIO_KEY=… 로 넣어 주세요'); process.exit(1); }

// ---- the line to the 송출국 (reconnects by itself; what couldn't go out waits, newest kept) ----
let ws = null, backoff = 2000, pingT = null;
const outbox = [];
function send(m){
  if (ws && ws.readyState === 1){ ws.send(JSON.stringify(m)); return true; }
  outbox.push(m); if (outbox.length > 50) outbox.shift();
  return false;
}
// the free voice (Supertonic) loads once, before the first beat is asked for
const warmUp = () => warmVoice().then(() => console.log('[beat] 음성 모델 준비됨'), e => console.warn('[beat] 음성 모델 준비 실패:', e.message));
function connect(){
  const url = `${SERVER}/gaekjang/studio?key=${encodeURIComponent(KEY)}`;
  const sock = ws = new WebSocket(url, { headers: { 'user-agent': VERSION } });
  sock.on('open', () => {
    backoff = 2000;
    console.log(`[studio] 송출국 연결됨: ${SERVER}`);
    sock.send(JSON.stringify({ t: 'hello', v: VERSION, kis: kisOn, beat: beatOn() }));
    while (outbox.length && sock.readyState === 1) sock.send(JSON.stringify(outbox.shift()));
    clearInterval(pingT); pingT = setInterval(() => { if (sock.readyState === 1) sock.send(JSON.stringify({ t: 'ping' })); }, 25e3);
  });
  sock.on('message', buf => {
    let m; try { m = JSON.parse(buf.toString()); } catch (e) { return; }
    if (m.t === 'ack' && !m.ok) console.warn('[studio] 송출국이 받지 않은 메시지:', m.id);
    if (m.t === 'ask') answer(m);   // the 송출국 asks for something: answer on the same line
  });
  sock.on('unexpected-response', (req, res) => { console.error(`[studio] 연결 거절 (${res.statusCode})${res.statusCode === 401 ? ': STUDIO_KEY를 확인해 주세요' : ''}`); });
  sock.on('close', (code) => {
    clearInterval(pingT);
    if (ws === sock) ws = null;
    if (code === 4000){   // another 제작국 took the line with the same key: don't fight it (that would flap every 2 s)
      console.warn('[studio] 다른 제작국 프로그램이 같은 키로 연결해서 밀려났어요. 다른 터미널이나 백그라운드에 같은 프로그램이 켜져 있는지 확인해 주세요. 1분 뒤 다시 시도해요');
      setTimeout(connect, 60e3); return;
    }
    console.warn(`[studio] 연결 끊김 (${code}), ${Math.round(backoff / 1000)}초 뒤 다시 연결`);
    setTimeout(connect, backoff); backoff = Math.min(60e3, backoff * 2);
  });
  sock.on('error', e => { if (!/ECONNREFUSED/.test(e.message)) console.warn('[studio]', e.message); });
}

// ---- answers to the 송출국's requests ({ t: 'ask', id, kind, params } → { t: 'reply', id, ok, data | error }) ----
const HANDLERS = {
  ping: async () => ({ pong: Date.now(), v: VERSION, kis: kisOn }),
  news: async p => news(p, { viToday: viCountToday() }),
  beat: async p => (SCRIPT_MODE ? nextBeat({ ...p, base: SERVER }) : beat({ ...p, base: SERVER })),
  voice: async p => voiceOnly(p.lines),   // (속보: the 송출국 sends the lines, we voice them now)   // the next ~20 s of the newsroom: script + voice (beat.mjs)
};
async function answer(m){
  const h = HANDLERS[m.kind];
  try {
    if (!h) throw new Error('모르는 요청: ' + m.kind);
    send({ t: 'reply', id: m.id, ok: true, data: await h(m.params || {}) });
  } catch (e) { send({ t: 'reply', id: m.id, ok: false, error: e.message }); }
}

// ---- 속보 ----
function onAlert(a){
  noteAlert(a);
  console.log(`[속보] ${a.type} ${a.name || a.market || ''} ${a.kind || (a.stage ? a.stage + '단계' : '') || ''}`.trim());
  send({ t: 'alert', id: a.id, a });
}

// --beat: make one beat here and save it (no 송출국 needed): node studio-pc/index.mjs --beat [open|chips|weather|money|ants]
const bi = process.argv.indexOf('--beat');
if (bi >= 0){
  const key = process.argv[bi + 1] || 'open', TITLE = { open: '오늘의 시황', chips: '반도체 브리핑', weather: '증시 날씨', money: '환율 · 코인', ants: '개미 여론' };
  try {
    await (await import('./market.mjs')).refreshMarket().catch(() => {});   // (국장 깊이 once, as the live program keeps it fresh)
    const tw = Date.now(); await warmVoice(); const warmMs = Date.now() - tw;   // (model load apart, so 음성 is the real per-beat time)
    const b = await beat({ seg: { key, title: TITLE[key] || key, n: 1, of: 4 }, prev: [], base: SERVER });
    for (const l of b.lines) console.log(`${(l.t0 / 1000).toFixed(1).padStart(5)}s ${l.who ? '불개미' : '물개미'}: ${l.text}`);
    const out = path.join(HERE, '.cache', `beat-${key}.${b.mime === 'audio/mpeg' ? 'mp3' : 'wav'}`); fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, Buffer.from(b.audio, 'base64'));
    console.log(`길이 ${(b.dur / 1000).toFixed(1)}초 · 대본 ${b.ms.write}ms · 음성 ${b.ms.voice}ms · ${b.model} · (모델 준비 ${warmMs}ms, 처음 한 번만)\n저장: ${out}`);
    await closeVoice(); process.exit(0);
  } catch (e) { console.error('[beat]', e.message); process.exit(1); }
}

// --script: write the next ~10 minutes here and print it (no voice, nothing sent): node studio-pc/index.mjs --script
if (process.argv.includes('--script')){
  try {
    await (await import('./market.mjs')).refreshMarket().catch(() => {});
    await refreshFeeds().catch(() => {});
    const q = await planOnce({ base: SERVER });
    let last = '';
    for (const c of q){
      if (c.seg.title !== last){ console.log(`\n■ ${c.seg.block} › ${c.seg.title}`); last = c.seg.title; }
      if (c.live) console.log('   (라이브: 방송 직전에 채팅·최신 숫자로 씀)');
      else for (const l of c.lines) console.log(`   ${l.who ? '불개미' : '물개미'}: ${l.text}`);
    }
    process.exit(0);
  } catch (e) { console.error('[script]', e.message); process.exit(1); }
}

// --test: one fake 속보 (marked 시험 on screen), then exit
const ti = process.argv.indexOf('--test');
if (ti >= 0){
  const [kind, x, y] = process.argv.slice(ti + 1);
  const code = /^\d{6}$/.test(x || '') ? x : '005930', name = WATCH.get(code) || code;
  const a = kind === 'cb' ? { type: 'cb', market: y === '코스닥' ? '코스닥' : '코스피', stage: Math.min(3, Math.max(1, parseInt(x, 10) || 1)) }
    : kind === 'sidecar' ? { type: 'sidecar', market: '코스피', side: x === '매수' ? '매수' : '매도' }
    : kind === 'halt' ? { type: 'halt', code, name }
    : kind === 'brief' ? { type: 'vi-brief', count: 12, names: ['예시전자', '테스트바이오', '샘플화학'] }
    : { type: 'vi', code, name, kind: y === '동적' ? '동적' : '정적' };
  connect();
  const t = setInterval(() => { if (ws && ws.readyState === 1){ clearInterval(t); onAlert({ id: 'test-' + Date.now().toString(36), at: Date.now(), ...a, test: true }); setTimeout(() => process.exit(0), 800); } }, 200);
  setTimeout(() => { console.error('[studio] 송출국에 연결하지 못했어요'); process.exit(1); }, 15000);
} else {
  warmUp();
  connect();
  startKis(onAlert);
  startMarket((...a) => console.warn(...a));
  startFeeds();   // (사회 · 엔터 재료: 정부 보도자료 목록, Google 트렌드 검색어, KOBIS 박스오피스)   // (국장 깊이: 업종 · 수급 · 순위, for the beats)
}
