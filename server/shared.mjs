// Tables the room shares with the page (keep in step with the client's sec-C / sec-E / sec-B numbers).
import crypto from 'node:crypto';

export const BRAND = process.env.BRAND || '개미라이브';   // the operator's in-room name (G.BRAND)

// ant names: exactly the page's ADJ × NOUN
export const ADJ = ['존버하는', '물타는', '느긋한', '설레는', '침착한', '단타치는', '졸린', '꼼꼼한', '배고픈', '조용한', '성실한', '떨리는'];
export const NOUN = ['개미', '일개미', '왕개미', '불개미', '동학개미', '서학개미'];
export const NAMES = new Set(ADJ.flatMap(a => NOUN.map(n => a + ' ' + n)));
export const BODY_N = 6;   // body colours
export const LOOKS = ['a', 'b', 'c', 'd', 'e', 'f'];   // ant looks picked at the door (public/js/c-looks.js)

// the 편의점 (id: bit in the owned mask; slot g hands, b back, k neck, w head)
export const ITEMS = [
  { id: 3, kind: 'bag', slot: 'g', name: '가방', price: 2 },
  { id: 4, kind: 'bouquet', slot: 'g', name: '꽃다발', price: 2 },
  { id: 8, kind: 'lantern', slot: 'g', name: '랜턴', price: 2 },
  { id: 15, kind: 'santa', slot: 'w', name: '산타 모자', price: 2 },
  { id: 17, kind: 'picket', slot: 'g', name: '존버 피켓', price: 2 },
  { id: 10, kind: 'piggy', slot: 'g', name: '돼지 저금통', price: 4 },
  { id: 6, kind: 'guitar', slot: 'g', name: '기타', price: 5 },
  { id: 7, kind: 'violin', slot: 'g', name: '바이올린', price: 5 },
  { id: 18, kind: 'lei', slot: 'k', name: '꽃목걸이', price: 5 },
  { id: 1, kind: 'glow', slot: 'g', name: '응원봉', price: 10 },
  { id: 2, kind: 'spear', slot: 'g', name: '죽창', price: 10 },
  { id: 5, kind: 'wand', slot: 'g', name: '요술봉', price: 10 },
  { id: 9, kind: 'rod', slot: 'g', name: '낚싯대', price: 10 },
  { id: 14, kind: 'headset', slot: 'w', name: '게이밍 헤드셋', price: 10 },
  { id: 11, kind: 'backpack', slot: 'b', name: '검정 백팩', price: 10 },
  { id: 13, kind: 'scarf', slot: 'k', name: '목도리', price: 10 },
  { id: 12, kind: 'cape', slot: 'b', name: '왕실 망토', price: 20 },
  { id: 16, kind: 'jetpack', slot: 'b', name: '떡상 제트팩', price: 50 },
  { id: 19, kind: 'crown', slot: 'w', name: '황금 왕관', price: 50 },
  { id: 20, kind: 'sword', slot: 'g', name: '상한가 검', price: 100 },
];
export const ITEM_BY_ID = new Map(ITEMS.map(it => [it.id, it]));
export const WEAR = ['g', 'b', 'k', 'w'];
export const fitsSlot = (f, v) => v === 0 || (ITEM_BY_ID.has(v) && ITEM_BY_ID.get(v).slot === f);

export const EMOTES = { gazua: 2.6, shoulder: 4.5, clap: 2.4 };   // id → seconds
export const AVG_MIN = 1e4, AVG_MAX = 9999999;
export const AVG_STOCKS = new Set(['SMSN', 'SKHX']);

// the lounge's bean bags (same table as the page: public/js/lounge.js)
import { SEATS as LOUNGE_SEATS, ROOM } from '../public/js/lounge.js';
export { ROOM };   // (one source of truth: the page's lounge.js)
export const SEATS = LOUNGE_SEATS.map(s => ({ x: s.x, z: s.z, face: s.face }));
export const SHOP_FRONT = { x: (ROOM.x1 - 3.2 + ROOM.x1) / 2, z: ROOM.z1 - 2.3 - 0.75 };    // where you stand to buy (facing r 0)
export const DESK2_FRONT = { x: (ROOM.x0 + ROOM.x0 + 3.2) / 2, z: ROOM.z1 - 2.3 - 0.75 };   // …and the 후원 창구

// 접속 보상 티켓 / 예측
// (TEST_RING_MS / TEST_PRED_SLOT_MS / TEST_PRED_OPEN_MS: shorter clocks for testing only; the page assumes these numbers)
const envMs = (k, d) => { const v = parseInt(process.env[k], 10); return v >= 1000 ? v : d; };
export const LOTTO_MAX = 6, LOTTO_PCT = 10, LOTTO_WIN = 1, RING_MS = envMs('TEST_RING_MS', 10 * 60000);
export const PRED_STOCKS = ['SMSN', 'SKHX', 'SOXL'];
export const PRED_SLOT_MS = envMs('TEST_PRED_SLOT_MS', 30 * 60000), PRED_OPEN_MS = envMs('TEST_PRED_OPEN_MS', 3 * 60000);

// keys
export const HEX32 = /^[0-9a-f]{32}$/;
export const CODE_RE = /^[ABCDEFGHJKMNPQRSTUVWXYZ2-9]{6}$/;
const CODE_ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const sha = (s) => crypto.createHash('sha256').update(s).digest();
const SALT = process.env.KEY_SALT || 'gaemi-gaekjang';
export const devHashOf = d => sha(SALT + ':dev:' + d).toString('hex').slice(0, 32);
export const speakerKeyOf = d => sha(SALT + ':sk:' + d).toString('hex').slice(0, 12);
export function codeOf(d){
  const b = sha(SALT + ':code:' + d);
  let s = '';
  for (let i = 0; i < 6; i++) s += CODE_ABC[b[i] % CODE_ABC.length];
  return s;
}
export const randHex = n => crypto.randomBytes(Math.ceil(n / 2)).toString('hex').slice(0, n);

export const r2 = v => Math.round(v * 100) / 100;
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export function wrapA(a){ a = (a + Math.PI) % (2 * Math.PI); if (a < 0) a += 2 * Math.PI; return a - Math.PI; }

// what the page itself strips from chat (control, bidi, invisible, RTL scripts), then the 30-char cut is checked
export function cleanChat(v){
  if (typeof v !== 'string') return '';
  return v.replace(/[\t\n\r\f\v]+/g, ' ').replace(/[\u0000-\u001f\u007f-\u009f\u00ad\u061c\u115f\u1160\u180e\u200b-\u200f\u202a-\u202e\u2060-\u206f\u3164\ufeff\uffa0]/g, '')
    .replace(/[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefe\u{10800}-\u{10fff}\u{1e800}-\u{1efff}]/gu, '')
    .replace(/\s+/g, ' ').trim();
}
// links, contacts, promotion, swearing → 'blocked'
const BAD = [
  /https?:|www\.|\.(com|net|org|kr|io|me|ly|gg|xyz|co)\b|open\.kakao|t\.me\//i,
  /\d{2,3}[\s.\-]?\d{3,4}[\s.\-]?\d{4}/, /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i,
  /카톡|카카오톡|오픈채팅|오픈톡|텔레그램|텔레|리딩방|수익\s*보장|무료\s*추천|종목\s*추천|입장\s*코드|단톡|밴드\s*가입|문의\s*주세요/,
  /시발|씨발|씨빨|ㅅㅂ|ㅆㅂ|병신|ㅂㅅ|ㅄ|좆|존나|개새|새끼|미친놈|미친년|느금|니애미|애미|애비|븅신|지랄|꺼져|닥쳐/,
];
export const isBlockedText = t => { const n = t.normalize('NFKC').replace(/\s+/g, ''); return BAD.some(re => re.test(t) || re.test(n)); };
