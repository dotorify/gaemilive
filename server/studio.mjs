// 제작국 링크: the PC (studio-pc/) dials in to /gaekjang/studio?key=… and keeps the socket open, so the server never
// has to reach into the office network. Over it the PC sends what it made or noticed (속보 now; scripts and voice
// next), and the server can ask it for things. One PC at a time (a new one replaces the old).
// The key: STUDIO_KEY, else one kept in the data folder (made once); the operator reads it with /제작국.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR } from './store.mjs';
import { emit } from './alerts.mjs';

export const studioKey = (() => {
  if (process.env.STUDIO_KEY) return process.env.STUDIO_KEY;
  const file = path.join(DATA_DIR, 'studio-key');
  try {
    if (fs.existsSync(file)) return fs.readFileSync(file, 'utf8').trim();
    const k = crypto.randomBytes(24).toString('base64url');
    fs.writeFileSync(file, k, { mode: 0o600 });
    return k;
  } catch (e) { return crypto.randomBytes(24).toString('base64url'); }
})();
const same = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };
export const keyOk = k => !!k && same(k, studioKey);

const link = { ws: null, since: 0, hello: null, lastAt: 0 };
export function studioStatus(){ return link.ws ? { on: true, since: link.since, lastAt: link.lastAt, kis: !!(link.hello && link.hello.kis), beat: !!(link.hello && link.hello.beat), v: link.hello && link.hello.v } : { on: false }; }
export function askStudio(m){ if (link.ws && link.ws.readyState === 1){ link.ws.send(JSON.stringify(m)); return true; } return false; }
// ask the PC for something and wait for its answer: ask('news') → Promise of its data (rejects if no PC, an error, or no answer in time)
const pending = new Map();
let askSeq = 0;
export function ask(kind, params = {}, ms = 10000){
  return new Promise((resolve, reject) => {
    if (!link.ws || link.ws.readyState !== 1) return reject(new Error('제작국 연결 없음'));
    if (pending.size >= 20) return reject(new Error('요청이 너무 많이 쌓였어요'));
    const id = 'q' + (++askSeq).toString(36);
    const t = setTimeout(() => { pending.delete(id); reject(new Error('제작국 응답 없음 (' + Math.round(ms / 1000) + '초)')); }, ms);
    pending.set(id, { resolve, reject, t });
    link.ws.send(JSON.stringify({ t: 'ask', id, kind, params }));
  });
}

export function onStudioSocket(ws){
  if (link.ws){ try { link.ws.close(4000, 'replaced'); } catch (e) {} }
  link.ws = ws; link.since = Date.now(); link.hello = null; link.lastAt = Date.now();
  console.log('[studio] 제작국 연결됨');
  let bucket = 30, bucketAt = Date.now();
  ws.on('message', data => {
    const now = Date.now();
    bucket = Math.min(30, bucket + (now - bucketAt) / 1000 * 5); bucketAt = now;   // (5 a second, bursts of 30)
    if (bucket < 1) return; bucket--;
    link.lastAt = now;
    let m; try { m = JSON.parse(data.toString()); } catch (e) { return; }
    if (!m || typeof m.t !== 'string') return;
    if (m.t === 'hello'){ link.hello = { v: String(m.v || '').slice(0, 20), kis: !!m.kis, beat: !!m.beat }; ws.send(JSON.stringify({ t: 'welcome', at: now })); return; }
    if (m.t === 'ping'){ ws.send(JSON.stringify({ t: 'pong', at: now })); return; }
    if (m.t === 'reply' && pending.has(m.id)){ const p = pending.get(m.id); pending.delete(m.id); clearTimeout(p.t); if (m.ok) p.resolve(m.data); else p.reject(new Error(String(m.error || '제작국 오류').slice(0, 200))); return; }
    if (m.t === 'alert'){ const ev = emit({ ...m.a, src: 'studio' }); ws.send(JSON.stringify({ t: 'ack', id: m.id, ok: !!ev })); return; }
  });
  const gone = () => { if (link.ws === ws){ link.ws = null; console.log('[studio] 제작국 연결 끊김'); for (const [id, p] of pending){ clearTimeout(p.t); p.reject(new Error('제작국 연결 끊김')); pending.delete(id); } } };
  ws.on('close', gone); ws.on('error', gone);
}
