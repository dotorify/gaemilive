// ============================================================ Kakao login + per-account cloud save (needs server.py; hidden when opened as a plain file)
export function createAccount(X) {
  const { S, KEY, save, toast, stopSave, isNoSave } = X;
  const box = document.querySelector('#mSet .pb'); if (!box) return {};
  const row = document.createElement('div'); row.className = 'row';
  row.innerHTML = '<div class="gr"><div class="nm">카카오 계정</div><div class="ds">확인 중…</div></div><button class="b bl" style="background:linear-gradient(#ffe94a,#f5c400);color:#15102b">…</button>';
  box.insertBefore(row, box.firstElementChild);
  const ds = row.querySelector('.ds'), btn = row.querySelector('button');
  let me = null, pushedLast = 0, busy = false;
  const api = (p, o) => fetch(p, Object.assign({ credentials: 'same-origin', cache: 'no-store' }, o));

  function render() {
    if (!me || !me.server) { ds.textContent = '로그인은 start-local로 연 게임에서만 돼요'; btn.textContent = '사용 불가'; btn.disabled = true; btn.style.opacity = 0.5; return; }
    if (!me.configured) { ds.textContent = 'kakao.env에 키가 없어요'; btn.textContent = '사용 불가'; btn.disabled = true; btn.style.opacity = 0.5; return; }
    btn.disabled = false; btn.style.opacity = 1;
    if (me.loggedIn) { ds.textContent = me.nickname + '님 · 진행 상황이 계정에 자동 저장돼요'; btn.textContent = '로그아웃'; }
    else { ds.textContent = '로그인하면 진행 상황을 계정에 저장하고 다른 브라우저에서 이어 해요'; btn.textContent = '카카오 로그인'; }
  }
  async function push(force) {
    if (!me || !me.loggedIn || busy || isNoSave()) return;
    if (!force && S.last === pushedLast) return;
    busy = true;
    try {
      save(); const { at, body } = packet(force === 'overwrite');
      const r = await api('api/save', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body });
      if (r.ok) { S.cloudUid = me.id; S.cloudAt = at; localStorage.setItem(KEY, JSON.stringify(S)); pushedLast = S.last; }
      else if (r.status === 409) { busy = false; const c = await (await api('api/save')).json(); if (c && c.at) return pull(c); } // another browser saved newer progress
      else if (r.status === 401) { me.loggedIn = false; render(); }
    } catch (e) {} finally { busy = false; }
  }
  // base = cloud version this browser last synced from; the server refuses the write if a newer one exists (unless overwrite)
  function packet(overwrite) { const at = Date.now(); const c = Object.assign({}, S, { cloudUid: me.id, cloudAt: at }); return { at, body: JSON.stringify({ at, base: S.cloudUid === me.id ? S.cloudAt || 0 : 0, overwrite: !!overwrite, save: JSON.stringify(c) }) }; }
  let pulling = false;
  function pull(cloud) { pulling = true; stopSave(); localStorage.setItem(KEY, cloud.save); toast('계정에 저장된 진행 상황을 불러와요…', '#ffe94a'); setTimeout(() => location.reload(), 700); }
  async function sync() {
    let cloud; try { cloud = await (await api('api/save')).json(); } catch (e) { return; }
    if (!cloud || !cloud.at) return push('overwrite'); // first login: upload this browser's progress
    if (S.cloudUid === me.id) { if (cloud.at > (S.cloudAt || 0)) return pull(cloud); return push(false); } // another browser saved since our last sync → take it
    const d = new Date(cloud.at).toLocaleString('ko-KR');
    if (confirm(`이 카카오 계정에 저장된 진행 상황이 있어요 (${d}).\n불러올까요?\n\n취소하면 지금 이 브라우저의 진행 상황으로 계정 저장을 덮어써요.`)) pull(cloud); else push('overwrite');
  }
  btn.onclick = async () => {
    if (!me || !me.configured) return;
    if (!me.loggedIn) { await push(true).catch(() => {}); save(); location.href = 'api/kakao/login'; return; }
    await push(true); await api('api/kakao/logout', { method: 'POST' }).catch(() => {});
    me.loggedIn = false; delete S.cloudUid; delete S.cloudAt; save(); render(); toast('로그아웃했어요', '#7dd3ff');
  };
  (async () => {
    const h = location.hash;
    if (/kakao_(login|error)/.test(h)) history.replaceState(null, '', location.pathname + location.search);
    if (h.includes('kakao_error')) { const c = decodeURIComponent(h.split('kakao_error=')[1] || ''); toast(c === 'access_denied' ? '카카오 로그인을 취소했어요' : '카카오 로그인 실패 (' + c + ')', '#ff6b6b'); }
    try { const r = await api('api/kakao/me'); me = r.ok && (r.headers.get('content-type') || '').includes('json') ? await r.json() : null; } catch (e) { me = null; }
    render();
    if (me && me.loggedIn) { if (h.includes('kakao_login')) toast(me.nickname + '님, 카카오 로그인 완료!', '#ffe94a'); await sync(); }
  })();
  setInterval(() => push(false), 30000);
  addEventListener('pagehide', () => { if (!me || !me.loggedIn || pulling || isNoSave() || S.last === pushedLast) return; save(); navigator.sendBeacon('api/save', new Blob([packet(false).body], { type: 'application/json' })); });
  return { push };
}
