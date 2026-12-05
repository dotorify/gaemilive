// 서버비 후원 알림 (숨과 같은 방식). The phone logged in to the KHClabs 모임통장 forwards each deposit notification
// (MacroDroid: notification received → HTTP POST) to /api/tip with the key; we read the amount from "입금 10,000원" and
// every room shows a thank-you. Only the amount is used: the sender's name in the notification is never kept or shown.
// The operator can show one by hand (/후원 10000) and read the hook address and key (/후원키).
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR } from './store.mjs';

const MAX_AMOUNT = 10_000_000;
const MIN_AMOUNT = Math.max(1, parseInt(process.env.TIP_MIN || '1', 10) || 1);
const SHOW_MS = 9000;     // one thank-you at a time; the next waits this long
const QUEUE_MAX = 10;     // past this, a new tip is added onto the last one waiting

// the phone's key: TIP_KEY, else one kept in the data folder (made once)
export const tipKey = (() => {
  if (process.env.TIP_KEY) return process.env.TIP_KEY;
  const file = path.join(DATA_DIR, 'tip-key');
  try {
    if (fs.existsSync(file)) return fs.readFileSync(file, 'utf8').trim();
    const k = crypto.randomBytes(24).toString('base64url');
    fs.writeFileSync(file, k, { mode: 0o600 });
    return k;
  } catch (e) { return crypto.randomBytes(24).toString('base64url'); }
})();

let announce = () => {};
export function onTip(fn){ announce = fn; }

// "입금 10,000원" anywhere in the notification (not the 잔액 after it)
export function amountOf(text){
  const m = /입금\s*([\d,]+)\s*원/.exec(String(text || ''));
  const n = m ? Number(m[1].replace(/,/g, '')) : NaN;
  return Number.isInteger(n) && n > 0 && n <= MAX_AMOUNT ? n : null;
}

const waiting = [];
let busyUntil = 0, drainT = null;
function drain(){
  drainT = null;
  const next = waiting.shift();
  if (next === undefined) return;
  announce(next);
  busyUntil = Date.now() + SHOW_MS;
  if (waiting.length) drainT = setTimeout(drain, SHOW_MS);
}
// show now, or after the ones before it; → how many are ahead (0 = showing now)
export function showTip(amount){
  if (waiting.length >= QUEUE_MAX) waiting[waiting.length - 1] += amount;
  else waiting.push(amount);
  const ahead = waiting.length - 1 + (Date.now() < busyUntil ? 1 : 0);
  if (!drainT){
    if (Date.now() >= busyUntil) drain();
    else drainT = setTimeout(drain, busyUntil - Date.now());
  }
  return ahead;
}

const keyOk = got => {
  const a = Buffer.from(String(got)), b = Buffer.from(tipKey);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
};
let last = { text: '', at: 0 };

// POST /api/tip: key in the x-tip-key header (or ?key=), the notification text (or JSON {title, text, body}) as the body
export function handleTipHook(req, res, url){
  const reply = (status, body) => { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(body)); };
  if (req.method !== 'POST') return reply(405, { error: 'post' });
  if (!keyOk(req.headers['x-tip-key'] || url.searchParams.get('key') || '')) return reply(401, { error: 'key' });
  let body = '';
  req.on('data', d => { body += d; if (body.length > 4096) req.destroy(); });
  req.on('end', () => {
    let text = body;
    try { const j = JSON.parse(body); text = [j.title, j.text, j.body].filter(v => typeof v === 'string').join(' '); } catch (e) {}
    const amount = amountOf(text);
    if (!amount) return reply(200, { ok: false, reason: 'no-deposit' });
    if (amount < MIN_AMOUNT) return reply(200, { ok: false, amount, reason: 'below-min', min: MIN_AMOUNT });
    // the same notification twice within a few seconds counts once (real deposits never repeat word for word: the 잔액 changes)
    const now = Date.now();
    if (text === last.text && now - last.at < 5000) return reply(200, { ok: true, amount, duplicate: true });
    last = { text, at: now };
    reply(200, { ok: true, amount, ahead: showTip(amount) });
  });
}
