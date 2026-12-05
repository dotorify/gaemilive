// 객장 server: static files from public/, the market feed (/gaekjang/prices, /anchor) and the rooms (/gaekjang/ws),
// all on one port.   PORT=8810 OPERATOR_DEVICE=<32-hex gaemi-dev key> DEMO_VISITORS=36 node server/index.mjs
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { startPrices, feedJSON, getAnchor } from './prices.mjs';
import { Peer, admit, hello, onMessage, retire, startPred, ROOMS, CAP, rooms, predBrief } from './rooms.mjs';
import { startDemo, demoYield } from './demo.mjs';
import { flushAll } from './store.mjs';
import { HEX32 } from './shared.mjs';
import { handleTipHook, onTip } from './tips.mjs';
import { onAlert, recentAlerts } from './alerts.mjs';
import { onStudioSocket, keyOk } from './studio.mjs';
import { startShow, currentBeats, beatAudio, beatExt, breakIn } from './show.mjs';
import { handleEggs } from './eggs.mjs';   // 알도둑 대작전 (public/eggs/): 카카오 로그인·계정 저장

const PORT = parseInt(process.env.PORT || '8810', 10);
const PUBLIC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');
const TRUST_PROXY = process.env.TRUST_PROXY === '1';

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.map': 'application/json; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif',
  '.webp': 'image/webp', '.avif': 'image/avif', '.ico': 'image/x-icon', '.woff': 'font/woff', '.woff2': 'font/woff2',
  '.ttf': 'font/ttf', '.otf': 'font/otf', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.mp4': 'video/mp4',
  '.webm': 'video/webm', '.wasm': 'application/wasm', '.webmanifest': 'application/manifest+json',
};

function sendJSON(res, code, body, extra = {}){
  const s = typeof body === 'string' ? body : JSON.stringify(body);
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store', ...extra });
  res.end(s);
}

function serveStatic(req, res, pathname){
  let rel;
  try { rel = decodeURIComponent(pathname); } catch (e) { res.writeHead(400); return res.end('bad path'); }
  if (rel.includes('\0')) { res.writeHead(400); return res.end('bad path'); }
  let file = path.resolve(PUBLIC, '.' + path.posix.normalize('/' + rel));
  if (file !== PUBLIC && !file.startsWith(PUBLIC + path.sep)){ res.writeHead(403); return res.end('forbidden'); }
  fs.stat(file, (err, st) => {
    if (!err && st.isDirectory()){ file = path.join(file, 'index.html'); return fs.stat(file, (e2, st2) => send(e2, st2)); }
    send(err, st);
  });
  function send(err, st){
    if (err || !st.isFile()){ res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('not found'); }
    const ext = path.extname(file).toLowerCase(), type = MIME[ext] || 'application/octet-stream';
    const etag = 'W/"' + st.size.toString(16) + '-' + Math.floor(st.mtimeMs).toString(16) + '"';
    const headers = { 'Content-Type': type, 'Content-Length': st.size, ETag: etag, 'X-Content-Type-Options': 'nosniff',
      'Cache-Control': /\.(html|js|mjs|css|json)$/.test(ext) ? 'no-cache' : 'public, max-age=3600' };
    if (req.headers['if-none-match'] === etag){ res.writeHead(304, headers); return res.end(); }
    res.writeHead(200, headers);
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(file).on('error', () => res.destroy()).pipe(res);
  }
}

// (a request target that is not a URL must never take the process down)
const parseUrl = u => { try { return new URL(u || '/', 'http://x'); } catch (e) { return null; } };
const server = http.createServer((req, res) => {
  const url = parseUrl(req.url);
  if (!url){ res.writeHead(400); return res.end('bad request'); }
  const p = url.pathname;
  if (p === '/eggs' || p.startsWith('/eggs/api/')){ if (handleEggs(req, res, url)) return; }
  if (p === '/api/tip') return handleTipHook(req, res, url);   // 후원 입금 알림 (server/tips.mjs)
  if (req.method === 'OPTIONS'){ res.writeHead(204, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS' }); return res.end(); }
  if (req.method !== 'GET' && req.method !== 'HEAD'){ res.writeHead(405, { Allow: 'GET, HEAD' }); return res.end(); }
  if (p === '/gaekjang/prices'){
    const j = feedJSON();
    return j ? sendJSON(res, 200, j, { 'Cache-Control': 'public, max-age=20' }) : sendJSON(res, 503, { error: 'not ready' });
  }
  if (p === '/gaekjang/beat/now') return sendJSON(res, 200, { beats: currentBeats(), now: Date.now() }, { 'Cache-Control': 'no-store' });   // 뉴스룸 토막 (server/show.mjs)
  if (p.startsWith('/gaekjang/beat/') && /\.(wav|mp3)$/.test(p)){
    const bid = p.slice('/gaekjang/beat/'.length, -4), wav = beatAudio(bid);
    if (!wav){ res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': beatExt(bid) === 'mp3' ? 'audio/mpeg' : 'audio/wav', 'Content-Length': wav.length, 'Cache-Control': 'public, max-age=600' });
    return res.end(req.method === 'HEAD' ? undefined : wav);
  }
  if (p === '/gaekjang/alerts') return sendJSON(res, 200, { alerts: recentAlerts() }, { 'Cache-Control': 'no-store' });   // (시장조치 속보: server/alerts.mjs, 감지는 제작국 PC studio-pc/)
  if (p === '/anchor') return sendJSON(res, 200, getAnchor(), { 'Cache-Control': 'public, max-age=30' });
  if (p === '/healthz') return sendJSON(res, 200, { ok: true });
  // 지금 객장에 있는 사람 수 (데모 개미 제외). stats.khclabs.com/board가 서비스별 접속자를 모을 때 쓴다
  if (p === '/api/online') return sendJSON(res, 200, { online: rooms.reduce((n, r) => n + r.realCount(), 0), rooms: rooms.map((r) => ({ no: r.no, count: r.realCount(), capacity: CAP })) }, { 'Cache-Control': 'no-store' });
  serveStatic(req, res, p);
});

// a tip came in: every room says thank you
onTip(amount => { for (const r of rooms) r.send({ t: 'tip', amount }); });
// a 시장조치 (VI, 서킷브레이커, 사이드카, 거래정지): every room's newsroom breaks in
onAlert(a => { for (const r of rooms) r.send({ t: 'alert', a }); breakIn(a); });

// ---- the rooms ----
const wss = new WebSocketServer({ noServer: true, maxPayload: 4096, perMessageDeflate: false });
const studioWss = new WebSocketServer({ noServer: true, maxPayload: 4 * 1024 * 1024, perMessageDeflate: false });   // (room for voice clips later)
server.on('upgrade', (req, socket, head) => {
  const url = parseUrl(req.url);
  if (url && url.pathname === '/gaekjang/studio'){   // 제작국 PC (server/studio.mjs)
    if (!keyOk(url.searchParams.get('key') || req.headers['x-studio-key'])){ socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n'); socket.destroy(); return; }
    return studioWss.handleUpgrade(req, socket, head, ws => onStudioSocket(ws));
  }
  if (!url || url.pathname !== '/gaekjang/ws'){ socket.destroy(); return; }
  wss.handleUpgrade(req, socket, head, ws => onSocket(ws, req, url));
});
const hex32 = v => (typeof v === 'string' && HEX32.test(v) ? v : null);
function onSocket(ws, req, url){
  const q = url.searchParams;
  const ip = (TRUST_PROXY && String(req.headers['x-forwarded-for'] || '').split(',')[0].trim()) || req.socket.remoteAddress || '';
  const c = new Peer({ ws, dev: hex32(q.get('d')), pageKey: hex32(q.get('k')) || '', ip });
  const roomNo = parseInt(q.get('room'), 10) || 1;
  const refused = admit(c, roomNo, demoYield);
  if (refused){
    c.dead = true;
    try { ws.send(JSON.stringify(refused)); } catch (e) {}
    setTimeout(() => { try { ws.close(4001, 'full'); } catch (e) {} }, 50);
    return;
  }
  let heard = Date.now(), bucket = 40, bucketAt = Date.now();
  ws.on('message', (data, isBinary) => {
    heard = Date.now();
    if (isBinary) return;
    // up to ~30 messages a second (a burst of 40)
    const now = Date.now(); bucket = Math.min(40, bucket + (now - bucketAt) * 0.03); bucketAt = now;
    if (bucket < 1) return;
    bucket--;
    onMessage(c, data.toString());
  });
  ws.on('pong', () => { heard = Date.now(); });
  ws.on('close', () => retire(c));
  ws.on('error', () => retire(c));
  // keepalive: the page pings every 25 s; nothing for 90 s → gone
  const alive = setInterval(() => {
    if (c.dead){ clearInterval(alive); return; }
    if (Date.now() - heard > 90000){ clearInterval(alive); retire(c, 4000, 'timeout'); try { ws.terminate(); } catch (e) {} return; }
    try { ws.ping(); } catch (e) {}
  }, 30000);
  ws.on('close', () => clearInterval(alive));
  hello(c);
}

function shutdown(){
  console.log('\n[server] shutting down');
  flushAll();
  for (const c of wss.clients) try { c.close(1001, 'restart'); } catch (e) {}
  server.close(); setTimeout(() => process.exit(0), 300).unref();
}
process.on('SIGINT', shutdown);
process.on('uncaughtException', e => { console.error('[server] uncaught', e); flushAll(); });
process.on('SIGTERM', shutdown);

server.on('error', e => { console.error('[server]', e.message); process.exit(1); });
server.listen(PORT, async () => {
  console.log(`[server] http://localhost:${PORT}  rooms ${ROOMS} × ${CAP}  operator ${process.env.OPERATOR_DEVICE ? 'set' : 'not set'}`);
  try { await startPrices(); } catch (e) { console.error('[prices] first refresh failed', e); }
  startPred();
  startDemo(CAP);
  startShow({ send: m => { for (const r of rooms) r.send(m); }, viewers: () => rooms.reduce((n, r) => n + r.realCount(), 0),
    pred: () => predBrief(),
    chats: () => rooms[0].log.filter(l => l && l.m && l.n && !l.note && !l.tip && Date.now() - (l.t || 0) < 15 * 60e3).slice(-8).map(l => ({ who: String(l.n).slice(0, 12), msg: String(l.m).slice(0, 40) })) });
});
