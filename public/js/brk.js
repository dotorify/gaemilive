// brk: the 속보 lines (pure, no G), shared by the rooms (x-script.js) and the 송출국 (server/show.mjs: it has the
// 제작국 voice the same lines). Same alert + same seed → the same words everywhere. seed: (a.at % 100000).
function rng(seed){ let s = (seed >>> 0) || 1; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// 속보: a 시장조치 from the server (server/kis.mjs). Short, calm, our own words; the rule it follows, not a call.
export function breaking(a, seed){
  const R = rng(seed || 1), pick = arr => arr[Math.floor(R() * arr.length)];
  const L = [], M = t => L.push({ who: 0, text: t }), F = t => L.push({ who: 1, text: t });
  const pre = a.test ? '시험 속보예요. ' : '속보예요. ';
  switch (a.type){
    case 'vi':
      M(`${pre}${a.name}에 ${a.kind ? a.kind + ' ' : ''}VI가 걸렸어요.`);
      M(a.kind === '동적' ? '동적 VI는 아주 짧은 순간에 가격이 확 튈 때 걸려요. 지금부터 2분 동안 단일가로 거래돼요.'
        : '정적 VI는 기준 가격보다 10% 넘게 움직였을 때 걸려요. 지금부터 2분 동안은 단일가로 거래돼요.');
      F(pick(['갑자기 확 움직였네요! 이럴 땐 따라 사고 싶은 마음부터 잠깐 내려놓아요.', '2분 쉬어 가는 시간이에요. 다들 숨 한 번 고르세요.', '와, 순식간이네요. 2분 동안 차분히 지켜봐요.']));
      break;
    case 'cb': {
      const line = { 1: 8, 2: 15, 3: 20 }[a.stage] || 8;
      M(`${pre}${a.market} 서킷브레이커 ${a.stage}단계가 발동됐어요.`);
      M(a.stage === 3 ? `지수가 전날보다 ${line}% 넘게 빠져서, 오늘 ${a.market} 장은 여기서 끝나요.`
        : `지수가 전날보다 ${line}% 넘게 빠진 채로 1분이 지나서, 20분 동안 모든 매매가 멈춰요.`);
      F(pick(['와... 정말 드문 일이에요. 이럴 때일수록 침착하게요.', '다들 놀라셨죠. 일단 심호흡 한 번 하고 가요.']));
      M('멈춘 동안 불안한 마음에 휩쓸리지 마시고, 다시 열린 뒤 흐름을 차분히 보세요.');
      F('저희도 계속 지켜보다가 바로 알려 드릴게요.');
      break;
    }
    case 'sidecar':
      M(`${pre}${a.market} 사이드카가 발동됐어요.`);
      M(`선물 가격이 크게 움직여서, 프로그램 매매${a.side ? ' ' + a.side : ''} 호가가 5분 동안 멈춰요.`);
      F('사이드카는 서킷브레이커 전에 거는 안전벨트 같은 거죠?');
      M('네, 시장이 너무 급하게 움직일 때 잠깐 속도를 줄이는 장치예요.');
      break;
    case 'halt':
      M(`${pre}${a.name} 거래가 정지됐어요.`);
      M('정지 사유는 거래소 공시에서 꼭 확인해 주세요.');
      F('이유를 알기 전까지는 저희도 말을 아낄게요.');
      break;
    case 'vi-brief':
      M(`오늘 VI가 걸린 종목이 지금까지 ${a.count}개예요.`);
      if (a.names && a.names.length) M(`최근엔 ${a.names.join(', ')}에 걸렸고요.`);
      F(pick(['오늘 시장이 꽤 들썩이네요.', '여기저기서 브레이크가 걸리는 날이네요.', '변동성이 큰 날이니 다들 안전운전이요!']));
      break;
  }
  return L;
}
