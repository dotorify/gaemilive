// 알도둑 대작전 (public/eggs/): 카카오 로그인 + 계정별 저장. 게임 자체는 정적 파일이고, 여기는 /eggs/api/* 만 맡는다.
// 키: KAKAO_REST_KEY, KAKAO_CLIENT_SECRET (GitHub Secrets → deploy.sh → /opt/gaemi/.env). 없으면 로그인 버튼만 꺼진다.
// 저장: DATA_DIR/eggs/saves/<카카오 회원번호>.json, 로그인 세션: DATA_DIR/eggs/sessions.json
// 카카오 콘솔(앱 khclabs) REST API 키 리다이렉트 URI에 https://ant.khclabs.com/eggs/api/kakao/callback 이 있어야 한다.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const DATA = path.join(process.env.DATA_DIR || path.resolve('data'), 'eggs');
const SAVES = path.join(DATA, 'saves');
const SESS_FILE = path.join(DATA, 'sessions.json');
const BASE = '/eggs';
const SESSION_DAYS = 60;
const MAX_BODY = 4 * 1024 * 1024;
const REST = () => process.env.KAKAO_REST_KEY || '';
const SECRET = () => process.env.KAKAO_CLIENT_SECRET || '';

try { fs.mkdirSync(SAVES, { recursive: true }); } catch (e) {}
let SESS = {};
try { SESS = JSON.parse(fs.readFileSync(SESS_FILE, 'utf8')); } catch (e) {}
const STATES = new Map(); // state -> created ms
let sessTimer = null;
function saveSessions(){
  clearTimeout(sessTimer);
  sessTimer = setTimeout(() => {
    const cut = Date.now() / 1000 - SESSION_DAYS * 86400;
    for (const [k, s] of Object.entries(SESS)) if ((s.at || 0) < cut) delete SESS[k];
    const tmp = SESS_FILE + '.tmp';
    fs.writeFile(tmp, JSON.stringify(SESS), (e) => { if (!e) fs.rename(tmp, SESS_FILE, () => {}); });
  }, 200);
}

const cookie = (req, name) => { const m = (req.headers.cookie || '').match(new RegExp('(?:^|;\\s*)' + name + '=([^;]*)')); return m ? decodeURIComponent(m[1]) : null; };
const session = (req) => { const sid = cookie(req, 'eh_sid'); return sid && SESS[sid] ? [sid, SESS[sid]] : [null, null]; };
function json(res, code, body, headers = {}){ res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers }); res.end(JSON.stringify(body)); }
function redirect(res, loc, headers = {}){ res.writeHead(302, { Location: loc, 'Cache-Control': 'no-store', ...headers }); res.end(); }
function origin(req){
  const proto = (req.headers['x-forwarded-proto'] || '').split(',')[0].trim() || 'http';
  return proto + '://' + (req.headers['x-forwarded-host'] || req.headers.host);
}
const secure = (req) => origin(req).startsWith('https:') ? '; Secure' : '';
function readBody(req){
  return new Promise((ok, no) => {
    const parts = []; let n = 0;
    req.on('data', (c) => { n += c.length; if (n > MAX_BODY){ no(new Error('too_large')); req.destroy(); } else parts.push(c); });
    req.on('end', () => ok(Buffer.concat(parts).toString('utf8'))); req.on('error', no);
  });
}
async function kakao(url, form, token){
  const headers = { 'Content-Type': 'application/x-www-form-urlencoded;charset=utf-8' };
  if (token) headers.Authorization = 'Bearer ' + token;
  const r = await fetch(url, { method: form ? 'POST' : 'GET', headers, body: form ? new URLSearchParams(form) : undefined, signal: AbortSignal.timeout(10000) });
  try { return await r.json(); } catch (e) { return { error: 'http_' + r.status }; }
}
const savePath = (uid) => path.join(SAVES, String(Number(uid)) + '.json');

// returns true when the request was handled
export function handleEggs(req, res, url){
  const p = url.pathname;
  if (p === BASE){ redirect(res, BASE + '/' + url.search); return true; }   // 상대 경로(./src, ./assets)가 맞게
  if (!p.startsWith(BASE + '/api/')) return false;
  route(req, res, url, p.slice(BASE.length)).catch((e) => { try { json(res, 500, { error: 'server' }); } catch (e2) {} console.warn('[eggs]', e && e.message); });
  return true;
}

async function route(req, res, url, p){
  const q = url.searchParams;
  if (p === '/api/kakao/me' && req.method === 'GET'){
    if (!REST()) return json(res, 200, { server: true, configured: false, loggedIn: false });
    const [, s] = session(req);
    if (!s) return json(res, 200, { server: true, configured: true, loggedIn: false });
    return json(res, 200, { server: true, configured: true, loggedIn: true, id: s.uid, nickname: s.nickname || '카카오 사용자' });
  }
  if (p === '/api/kakao/login' && req.method === 'GET'){
    if (!REST()) return redirect(res, BASE + '/#kakao_error=not_configured');
    const st = crypto.randomBytes(16).toString('base64url'), now = Date.now();
    STATES.set(st, now); for (const [k, t] of STATES) if (now - t > 600e3) STATES.delete(k);
    const u = 'https://kauth.kakao.com/oauth/authorize?' + new URLSearchParams({ response_type: 'code', client_id: REST(), redirect_uri: origin(req) + BASE + '/api/kakao/callback', state: st });
    return redirect(res, u, { 'Set-Cookie': `eh_state=${st}; Path=${BASE}; HttpOnly; SameSite=Lax; Max-Age=600${secure(req)}` });
  }
  if (p === '/api/kakao/callback' && req.method === 'GET'){
    const st = q.get('state') || '';
    const okState = st && st === cookie(req, 'eh_state') && STATES.delete(st);
    if (q.get('error')) return redirect(res, BASE + '/#kakao_error=' + encodeURIComponent(q.get('error')));
    if (!okState) return redirect(res, BASE + '/#kakao_error=state');
    const tok = await kakao('https://kauth.kakao.com/oauth/token', { grant_type: 'authorization_code', client_id: REST(), client_secret: SECRET(), redirect_uri: origin(req) + BASE + '/api/kakao/callback', code: q.get('code') || '' });
    if (!tok.access_token) return redirect(res, BASE + '/#kakao_error=' + encodeURIComponent(String(tok.error_code || tok.error || 'token')));
    const me = await kakao('https://kapi.kakao.com/v2/user/me', null, tok.access_token);
    if (!me.id) return redirect(res, BASE + '/#kakao_error=profile');
    const nick = me.kakao_account?.profile?.nickname || me.properties?.nickname || null;
    const sid = crypto.randomBytes(24).toString('base64url');
    SESS[sid] = { uid: me.id, nickname: nick, access: tok.access_token, at: Math.floor(Date.now() / 1000) }; saveSessions();
    res.writeHead(302, { Location: BASE + '/#kakao_login=1', 'Cache-Control': 'no-store', 'Set-Cookie': [
      `eh_sid=${sid}; Path=${BASE}; HttpOnly; SameSite=Lax; Max-Age=${SESSION_DAYS * 86400}${secure(req)}`,
      `eh_state=; Path=${BASE}; Max-Age=0`] });
    return res.end();
  }
  if (p === '/api/kakao/logout' && req.method === 'POST'){
    const [sid, s] = session(req);
    if (s){ kakao('https://kapi.kakao.com/v1/user/logout', {}, s.access).catch(() => {}); delete SESS[sid]; saveSessions(); }
    return json(res, 200, { ok: true }, { 'Set-Cookie': `eh_sid=; Path=${BASE}; Max-Age=0` });
  }
  if (p === '/api/save'){
    const [, s] = session(req);
    if (!s) return json(res, 401, { error: 'login' });
    const file = savePath(s.uid);
    if (req.method === 'GET'){
      try { return json(res, 200, JSON.parse(await fs.promises.readFile(file, 'utf8'))); } catch (e) { return json(res, 200, { at: 0 }); }
    }
    if (req.method === 'POST'){
      let d;
      try { d = JSON.parse(await readBody(req)); if (!Number.isFinite(+d.at) || typeof d.save !== 'string') throw 0; JSON.parse(d.save); }
      catch (e) { return json(res, e && e.message === 'too_large' ? 413 : 400, { error: 'bad' }); }
      if (!d.overwrite){
        let cur = 0; try { cur = JSON.parse(await fs.promises.readFile(file, 'utf8')).at || 0; } catch (e) {}
        if (cur > (+d.base || 0)) return json(res, 409, { error: 'stale', at: cur });
      }
      const tmp = file + '.' + process.pid + '.tmp';
      await fs.promises.writeFile(tmp, JSON.stringify({ at: +d.at, save: d.save }));
      await fs.promises.rename(tmp, file);
      s.at = Math.floor(Date.now() / 1000); saveSessions();
      return json(res, 200, { ok: true, at: +d.at });
    }
  }
  return json(res, 404, { error: 'not_found' });
}
