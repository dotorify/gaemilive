// r-tip: 서버비 후원 (숨과 같은 방식). The 후원 button at the top (and the 후원 전용 창구 desk) opens a card with the Toss
// QR (computers: scan it with a phone), the account number and a copy button; on phones a "토스로 보내기" link opens
// Toss's transfer screen with the account filled in. When a deposit comes in (server/tips.mjs) every room gets
// { t: 'tip', amount }: a gold thank-you banner, a line in the chat log, and every ant on screen claps.
import { G } from './g.js';

let el = null, btn = null, status = null, banner = null, bannerT = 0;
const won = n => '₩' + Number(n).toLocaleString('ko-KR');

function build(){
  const T = G.TIP;
  el = document.createElement('div');
  el.className = 'tippick'; el.hidden = true;
  el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'tipTitle');
  el.innerHTML = `
    <div class="tp-card">
      <div class="tp-head"><p class="tp-title" id="tipTitle">서버비 후원</p>
        <button type="button" class="tp-x" aria-label="닫기" title="닫기"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div>
      <p class="tp-lead">${G.BRAND}는 작은 팀이 서버비를 내며 운영해요.<br>보내 주신 후원은 서버비로 써요. 고마워요.</p>
      <figure class="tp-qr" id="tipQr"><img src="/tip-qr.svg" width="148" height="148" alt="토스 송금 QR 코드"><figcaption>휴대폰 카메라로 찍으면 토스로 보낼 수 있어요</figcaption></figure>
      <div class="tp-account"><small>${T.bank} · ${T.holder}</small><strong>${T.account}</strong></div>
      <div class="tp-btns"><button type="button" class="tp-copy">계좌번호 복사</button><a class="tp-toss" hidden>토스로 보내기</a></div>
      <p class="tp-status" role="status">은행 앱에서 이 계좌로 보내 주세요. 들어오면 객장에 감사 인사가 떠요.</p>
    </div>`;
  status = el.querySelector('.tp-status');
  el.querySelector('.tp-x').addEventListener('click', close);
  el.querySelector('.tp-copy').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(T.bank + ' ' + T.account); status.textContent = '계좌번호를 복사했어요. 고마워요!'; }
    catch (e) { status.textContent = T.bank + ' ' + T.account; }
  });
  // phones: straight into Toss's transfer screen (the QR is for scanning off a computer screen)
  if (window.matchMedia && matchMedia('(pointer: coarse)').matches){
    el.querySelector('#tipQr').hidden = true;
    const a = el.querySelector('.tp-toss');
    a.href = 'supertoss://send?bank=' + encodeURIComponent(T.bank) + '&accountNo=' + T.account.replace(/\D/g, '');
    a.hidden = false;
  }
  // keys stay in here (walking keys must not move the ant behind); a tap outside the card closes it
  el.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape'){ e.preventDefault(); close(); } });
  el.addEventListener('keyup', e => e.stopPropagation());
  el.addEventListener('pointerdown', e => { e.stopPropagation(); if (e.target === el) close(); });
  document.getElementById('app').appendChild(el);

  banner = document.createElement('div');
  banner.className = 'tipbanner'; banner.hidden = true; banner.setAttribute('aria-live', 'polite');
  document.getElementById('app').appendChild(banner);
}

export function openTip(){
  if (!el) build();
  status.textContent = '은행 앱에서 이 계좌로 보내 주세요. 들어오면 객장에 감사 인사가 떠요.';
  el.hidden = false; btn && btn.setAttribute('aria-expanded', 'true');
  setTimeout(() => { try { el.querySelector('.tp-copy').focus({ preventScroll: true }); } catch (e) {} }, 0);
}
function close(){
  if (!el || el.hidden) return;
  el.hidden = true; btn && btn.setAttribute('aria-expanded', 'false');
  const cv = document.getElementById('scene'); if (cv) cv.focus({ preventScroll: true });
}

// a deposit came in (amount only)
export function onTip(amount){
  amount = Number(amount);
  if (!Number.isInteger(amount) || amount < 1) return;
  if (!el) build();
  banner.innerHTML = `<span class="tb-k">후원 감사합니다</span><b>${won(amount)}</b><span class="tb-s">서버비로 잘 쓸게요</span>`;
  banner.hidden = false; banner.classList.remove('out'); void banner.offsetWidth; banner.classList.add('in');
  clearTimeout(bannerT);
  bannerT = setTimeout(() => { banner.classList.add('out'); bannerT = setTimeout(() => { banner.hidden = true; }, 600); }, 6500);
  if (G.addLog){ G.addLog({ note: 'hat', m: won(amount) + ' 후원이 들어왔어요. 고마워요!', t: Date.now() }); }
  // everyone on screen claps (only here, on this screen)
  const all = [G.player, ...(G.others ? G.others.values() : [])];
  all.forEach((av, i) => { if (av && av.play) setTimeout(() => av.play('clap'), (i % 12) * 60); });
}
// the operator's /후원 · /후원키 answers
export function onTipOp(m){
  const note = t => (G.opNote ? G.opNote(t) : G.toast(t));
  if (m.bad) return note('금액을 같이 적어 주세요. 예) /후원 10000');
  if (typeof m.key === 'string') return note('후원 알림 주소: ' + location.origin + (m.path || '/api/tip') + ' · 헤더 x-tip-key: ' + m.key);
  note(won(m.amount) + ' 후원 연출을 띄웠어요' + (m.ahead > 0 ? ' (앞에 ' + m.ahead + '개 대기)' : ''));
}

export function init(){
  const right = document.querySelector('.hud-top .right');
  if (right){
    btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'pill tip-btn'; btn.title = '서버비 후원'; btn.setAttribute('aria-label', '서버비 후원'); btn.setAttribute('aria-haspopup', 'dialog');
    btn.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M7.8 9.2 9.6 15l2.4-5 2.4 5 1.8-5.8M7 12h10"/></svg><span class="btn-text">후원</span>';
    btn.addEventListener('click', e => { e.stopPropagation(); openTip(); });
    right.insertBefore(btn, right.firstChild);
  }
  Object.assign(G, { openTip, onTip, onTipOp });
}
