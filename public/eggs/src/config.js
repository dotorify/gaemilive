// ============================================================ config
export const RARITY = [
  { n: '일반', en: 'Common', c: '#d6dde4', mult: 1, hatch: 1, sz: [35, 50, 13, 1.6, 0.35, 0.05] },
  { n: '고급', en: 'Uncommon', c: '#6ee06e', mult: 1.2, hatch: 1.2, sz: [25, 48, 19, 6, 1.9, 0.1] },
  { n: '희귀', en: 'Rare', c: '#4fb4ff', mult: 1.5, hatch: 1.5, sz: [18, 40, 30, 10, 1.8, 0.2] },
  { n: '영웅', en: 'Epic', c: '#b36bff', mult: 2, hatch: 2, sz: [13, 32, 35, 16, 3.7, 0.3] },
  { n: '전설', en: 'Legendary', c: '#ffb52e', mult: 2.75, hatch: 2.75, sz: [10, 25, 38, 21, 5.5, 0.5] },
  { n: '신화', en: 'Mythic', c: '#ff4d6d', mult: 3.75, hatch: 3.75, sz: [7, 18, 38, 28, 8.3, 0.7] },
  { n: '코스믹', en: 'Cosmic', c: '#6b7bff', mult: 5, hatch: 5, sz: [5, 12, 34, 34, 14, 1] },
  { n: '비밀', en: 'Secret', c: '#1df2d6', mult: 7, hatch: 7, sz: [3, 7, 30, 38, 20.5, 1.5] },
  { n: '영원', en: 'Eternal', c: '#ff7af0', mult: 10, hatch: 10, sz: [2, 5, 24, 39, 28, 2] },
  { n: '신성', en: 'Divine', c: '#fff36b', mult: 15, hatch: 15, sz: [1, 4, 20, 40, 32, 3] },
];
// original SizeSO values (income / hatch / carry weight); scale = midpoint of original min~max scale
export const SIZE = [
  { n: '작은', mult: 0.8, hatch: 1.1, scale: 0.625, oscale: [0.5, 0.75], weight: 1 },
  { n: '', mult: 1, hatch: 1.25, scale: 1, oscale: [0.9, 1.1], weight: 1.1 },
  { n: '큰', mult: 1.35, hatch: 1.5, scale: 1.75, oscale: [1.5, 2], weight: 1.35 },
  { n: '거대한', mult: 1.75, hatch: 2, scale: 2.75, oscale: [2.5, 3], weight: 2 },
  { n: '초거대', mult: 2.5, hatch: 3, scale: 5, oscale: [4, 6], weight: 3 },
  { n: '타이탄', mult: 3.5, hatch: 5, scale: 9.5, oscale: [9, 10], weight: 5 },
];
// order kept as ours: [normal, silver, gold, rainbow, cosmic, celestial] (original values)
export const MUT = [
  { n: '', mult: 1, hatch: 1, minR: 0, maxR: 9, limited: false },
  { n: '실버', mult: 1.25, hatch: 1.5, minR: 0, maxR: 5, limited: false, c: '#e9f0f7' },
  { n: '골드', mult: 2, hatch: 2.25, minR: 0, maxR: 5, limited: false, c: '#ffcc2e' },
  { n: '레인보우', mult: 3.5, hatch: 5, minR: 7, maxR: 9, limited: true, c: '#ff66cc' },
  { n: '코스믹', mult: 2.5, hatch: 3.5, minR: 3, maxR: 6, limited: false, c: '#7a5cff' },
  { n: '셀레스티얼', mult: 5, hatch: 7, minR: 7, maxR: 9, limited: true, c: '#fff8d6' },
];
// 12 zones (original ZoneSO / MonsterSO / MonsterCombatConfigSO / EggSO / PetSO values; our names & art). laid out along +z
export const ZONES = [
  {key:"forest",name:"숲",gz0:40,gz1:130,x:0,z:92,r:16,rec:10,monSpd:10,power:5,hatch:1,grass:["#7ed957","#6cc84a"],wall:["#9a7b5b","#8a6c4e"],sky:"#8fd8ff",pool:[25,30,28,15,2,0,0,0,0,0],mut:[94,4.5,1.2,0.7,0.3,0.05],uniq:true,bigEarly:true,mon:{name:"치킨",kind:"chicken",tint:"#ffffff",acc:"#ff5a3d",h:12,react:0.75},combat:{range:3,req:0.45,fixed:true,accel:1,start:0.3,min:0.5,max:1,cMin:0.1,cMax:0.2,cDec:0.5,fbStart:15,fbRamp:20,fbMax:1,fbPerSec:0.3,kb:5,up:0.4,maxExtra:25,buffer:4,growth:1.5,drift:0.5,corr:0.35,windup:0.1,cooldown:0.1,travelMax:1.6,cruise:20,ramp:12},eggs:[{n:"닭",r:0,h:15,b:1,model:"chick",tint:"#fff6e0",emo:"🐔"},{n:"강아지",r:0,h:15,b:2,model:"dog",tint:null,emo:"🐶"},{n:"새",r:1,h:25,b:8,model:"parrot",tint:"#6fb8ff",emo:"🐦"},{n:"부엉이",r:2,h:40,b:35,model:"parrot",tint:"#9a7650",emo:"🦉"},{n:"너구리",r:2,h:40,b:45,model:"koala",tint:"#8a8a8a",emo:"🦝"},{n:"여우",r:3,h:60,b:180,model:"fox",tint:null,emo:"🦊"},{n:"곰",r:3,h:60,b:240,model:"panda",tint:"#8a5a32",emo:"🐻"},{n:"브르 브르 파타빔",r:4,h:120,b:1800,model:"deer",tint:"#8fe07a",emo:"🦌"}],pets:["닭","새","부엉이","여우","브르 브르 파타빔","숲 신화펫","숲 코스믹펫","숲 비밀펫","숲 영원펫","숲 신성펫"]},
  {key:"lake",name:"호수",gz0:130,gz1:220,x:0,z:182,r:16,rec:900,monSpd:810,power:10,hatch:1.1,grass:["#78d6a0","#62c48c"],wall:["#6d8fb5","#5b7ea4"],sky:"#9fe6ff",pool:[28,26,25,16,4,0,1,0,0,0],mut:[94,4.5,1.2,0.7,0.3,0.05],uniq:true,bigEarly:true,mon:{name:"호수 괴물",kind:"crab",tint:null,acc:"#2a7aff",h:12,react:0.75},combat:{range:3,req:0.85,fixed:false,accel:1.25,start:0.3,min:0.82,max:1.2,cMin:0.45,cMax:0.7,cDec:0.5,fbStart:14,fbRamp:20,fbMax:1.4,fbPerSec:0.35,kb:5,up:0.4,maxExtra:45,buffer:3.5,growth:1.5,drift:0.45,corr:0.4,windup:0.1,cooldown:0.1,travelMax:1.6,cruise:20,ramp:12},eggs:[{n:"개구리",r:0,h:15,b:3,model:"caterpillar",tint:"#5fbf5f",emo:"🐸"},{n:"아기오리",r:0,h:15,b:4,model:"chick",tint:"#ffe066",emo:"🐥"},{n:"메기",r:1,h:25,b:12,model:"fish",tint:"#8a7a6a",emo:"🐟"},{n:"거북이",r:2,h:40,b:60,model:"crab",tint:"#5a9a5a",emo:"🐢"},{n:"트룰리메로 트룰리치나",r:3,h:60,b:260,model:"fish",tint:"#7fb0ff",emo:"🦈"},{n:"백조",r:3,h:60,b:320,model:"parrot",tint:"#ffffff",emo:"🦢"},{n:"아홀로틀",r:4,h:120,b:2800,model:"caterpillar",tint:"#ffb0d0",emo:"🦎"},{n:"리바이어던",r:6,h:240,b:160000,model:"fish",tint:"#3a6aff",emo:"🐉"}],pets:["개구리","메기","거북이","트룰리메로 트룰리치나","아홀로틀","호수 신화펫","리바이어던","호수 비밀펫","호수 영원펫","호수 신성펫"]},
  {key:"desert",name:"사막",gz0:220,gz1:310,x:0,z:272,r:16,rec:10000,monSpd:9000,power:15,hatch:1.35,grass:["#f2d184","#e6c06c"],wall:["#c98f4f","#b57d40"],sky:"#ffd9a0",pool:[30,25,21,15,6,2,1,0,0,0],mut:[92,5,2.2,0.7,0.8,0.05],uniq:false,bigEarly:false,mon:{name:"전갈",kind:"crab",tint:"#6a3a1a",acc:"#ff9a1f",h:11,react:0.75},combat:{range:4,req:1,fixed:false,accel:1.75,start:0.3,min:0.85,max:1.25,cMin:0.35,cMax:0.7,cDec:0.5,fbStart:13,fbRamp:22,fbMax:1.5,fbPerSec:0.4,kb:5,up:0.4,maxExtra:55,buffer:3,growth:1.5,drift:0.4,corr:0.45,windup:0.1,cooldown:0.1,travelMax:2.1,cruise:22,ramp:12},eggs:[{n:"날쥐",r:0,h:15,b:6,model:"bunny",tint:"#e0c090",emo:"🐭"},{n:"페넥여우",r:1,h:25,b:18,model:"fox",tint:"#f2d29a",emo:"🦊"},{n:"낙타",r:2,h:40,b:75,model:"giraffe",tint:"#d9a066",emo:"🐫"},{n:"톱 토비 톱 톱",r:3,h:60,b:325,model:"monkey",tint:"#e0b070",emo:"🥁"},{n:"뱀",r:4,h:120,b:3600,model:"caterpillar",tint:"#c9a040",emo:"🐍"},{n:"전갈",r:5,h:180,b:18500,model:"crab",tint:"#8a4f2a",emo:"🦂"},{n:"모래거미",r:5,h:180,b:16000,model:"bee",tint:"#a07040",emo:"🕷️"},{n:"로열 스핑크스",r:6,h:240,b:280000,model:"cat",tint:"#ffd23f",emo:"🗿"}],pets:["날쥐","페넥여우","낙타","톱 토비 톱 톱","뱀","전갈","로열 스핑크스","사막 비밀펫","사막 영원펫","사막 신성펫"]},
  {key:"jungle",name:"정글",gz0:310,gz1:400,x:0,z:362,r:17,rec:40000,monSpd:36000,power:20,hatch:1.75,grass:["#4fbf5a","#3ea84a"],wall:["#3f6b3a","#355d31"],sky:"#9ff0b0",pool:[0,0,50,32,12,5,0,1,0,0],mut:[92,5,2.2,0.7,0.8,0.05],uniq:false,bigEarly:false,mon:{name:"호랑이",kind:"tiger",tint:null,acc:"#ffb52e",h:13,react:0.75},combat:{range:5,req:1,fixed:false,accel:2.25,start:0.3,min:0.87,max:1.3,cMin:0.3,cMax:0.75,cDec:0.5,fbStart:12,fbRamp:22,fbMax:1.6,fbPerSec:0.45,kb:5,up:0.4,maxExtra:60,buffer:3,growth:1.5,drift:0.35,corr:0.5,windup:0.1,cooldown:0.1,travelMax:2.3,cruise:25,ramp:12},eggs:[{n:"침팬지",r:2,h:40,b:90,model:"monkey",tint:null,emo:"🐒"},{n:"투칸",r:2,h:40,b:110,model:"parrot",tint:"#ff9a3a",emo:"🦜"},{n:"악어",r:3,h:60,b:420,model:"caterpillar",tint:"#4a8a3a",emo:"🐊"},{n:"고릴라",r:4,h:120,b:4800,model:"monkey",tint:"#3a3a3a",emo:"🦍"},{n:"오랑구티니 아나나시니",r:4,h:120,b:5500,model:"monkey",tint:"#ff9a3a",emo:"🍍"},{n:"거미",r:5,h:180,b:22000,model:"bee",tint:"#3a2a4a",emo:"🕷️"},{n:"호랑이",r:5,h:180,b:28000,model:"tiger",tint:null,emo:"🐯"},{n:"킹 스네이크",r:7,h:300,b:3500000,model:"caterpillar",tint:"#ffd23f",emo:"🐍"}],pets:["정글 일반펫","정글 고급펫","침팬지","악어","고릴라","거미","정글 코스믹펫","킹 스네이크","정글 영원펫","정글 신성펫"]},
  {key:"snow",name:"설원",gz0:400,gz1:490,x:0,z:452,r:17,rec:170000,monSpd:153000,power:25,hatch:2.5,grass:["#f2f7ff","#e2ecf8"],wall:["#a8c4e0","#94b2d2"],sky:"#d8eeff",pool:[0,0,43,29,16,9,2,0.8,0.2,0],mut:[90,5.45,2.5,0.7,1.3,0.05],uniq:false,bigEarly:false,mon:{name:"설원 괴물",kind:"char:o",tint:"#e8f4ff",acc:"#6ad8ff",h:14,react:0.75},combat:{range:6,req:1,fixed:false,accel:2.5,start:0.3,min:0.89,max:1.35,cMin:0.25,cMax:0.75,cDec:0.5,fbStart:11,fbRamp:25,fbMax:1.7,fbPerSec:0.5,kb:5,up:0.4,maxExtra:65,buffer:3,growth:1.5,drift:0.3,corr:0.55,windup:0.1,cooldown:0.1,travelMax:2.5,cruise:28,ramp:12},eggs:[{n:"펭귄",r:2,h:40,b:140,model:"penguin",tint:null,emo:"🐧"},{n:"바다코끼리",r:3,h:60,b:600,model:"hog",tint:"#a08070",emo:"🦭"},{n:"북극곰",r:4,h:120,b:7000,model:"polar",tint:null,emo:"🐻‍❄️"},{n:"검치호랑이",r:5,h:180,b:35000,model:"tiger",tint:"#e8e0d0",emo:"🐅"},{n:"매머드",r:5,h:180,b:42000,model:"elephant",tint:"#8a5a3a",emo:"🦣"},{n:"킹 매머드",r:6,h:240,b:400000,model:"elephant",tint:"#c0d8ff",emo:"🦣"},{n:"예티",r:7,h:300,b:5000000,model:"polar",tint:"#d0e8ff",emo:"❄️"},{n:"아이스 드래곤",r:8,h:420,b:65000000,model:"lion",tint:"#9ae0ff",emo:"🐲"}],pets:["설원 일반펫","설원 고급펫","펭귄","바다코끼리","북극곰","검치호랑이","킹 매머드","예티","아이스 드래곤","설원 신성펫"]},
  {key:"volcano",name:"화산",gz0:490,gz1:580,x:0,z:542,r:17,rec:700000,monSpd:630000,power:30,hatch:3,grass:["#5a4a4a","#4a3c3c"],wall:["#3a2f2f","#2e2525"],sky:"#ffab80",pool:[0,0,38,27,20,10,0,1.2,0.3,0],mut:[90,5.45,2.5,0.7,1.3,0.05],uniq:false,bigEarly:false,mon:{name:"화산 괴물",kind:"char:g",tint:null,acc:"#ff7a1a",h:16,react:0.75},combat:{range:7,req:1,fixed:false,accel:2.5,start:0.3,min:0.89,max:1.35,cMin:0.22,cMax:0.8,cDec:0.5,fbStart:10,fbRamp:25,fbMax:1.8,fbPerSec:0.6,kb:5,up:0.4,maxExtra:70,buffer:3,growth:1.5,drift:0.25,corr:0.5,windup:0.1,cooldown:0.1,travelMax:2.5,cruise:28,ramp:12},eggs:[{n:"용암 게코",r:2,h:40,b:180,model:"caterpillar",tint:"#ff7a3a",emo:"🦎"},{n:"용암 개구리",r:3,h:60,b:850,model:"chick",tint:"#ff5a2a",emo:"🐸"},{n:"불타는 황소",r:4,h:120,b:9500,model:"cow",tint:"#ff6a3a",emo:"🐂"},{n:"용암 이구아나",r:4,h:120,b:11000,model:"caterpillar",tint:"#c0401a",emo:"🦎"},{n:"칠린 칠리",r:5,h:180,b:55000,model:"pig",tint:"#ff2a2a",emo:"🌶️"},{n:"케르베로스",r:7,h:300,b:8000000,model:"dog",tint:"#3a2020",emo:"🐕"},{n:"용암 드래곤",r:8,h:420,b:100000000,model:"lion",tint:"#ff4a1a",emo:"🐉"},{n:"피닉스",r:8,h:420,b:85000000,model:"parrot",tint:"#ff8a1a",emo:"🔥"}],pets:["화산 일반펫","화산 고급펫","용암 게코","용암 개구리","불타는 황소","칠린 칠리","화산 코스믹펫","케르베로스","용암 드래곤","화산 신성펫"]},
  {key:"ocean",name:"바다",gz0:580,gz1:670,x:0,z:632,r:18,rec:2500000,monSpd:2250000,power:35,hatch:4,grass:["#e9d9a8","#dccb94"],wall:["#2f7fb0","#286fa0"],sky:"#7fd8ff",pool:[0,0,42,0,30,18,8,1.7,0.3,0],mut:[87,7,3.8,0.7,2.2,0.08],uniq:false,bigEarly:false,mon:{name:"바다 괴물",kind:"fish",tint:"#2a6aa0",acc:"#28e0ff",h:14,react:0.75},combat:{range:8,req:1,fixed:false,accel:2.5,start:0.3,min:0.9,max:1.38,cMin:0.2,cMax:0.85,cDec:0.5,fbStart:9,fbRamp:28,fbMax:1.9,fbPerSec:0.7,kb:5,up:0.4,maxExtra:75,buffer:2.5,growth:1.5,drift:0.2,corr:0.52,windup:0.1,cooldown:0.1,travelMax:2.5,cruise:28,ramp:12},eggs:[{n:"비늘돔",r:2,h:40,b:220,model:"fish",tint:"#5ad0ff",emo:"🐠"},{n:"황새치",r:3,h:60,b:1100,model:"fish",tint:"#4a7aff",emo:"🗡️"},{n:"상어",r:4,h:120,b:15000,model:"fish",tint:"#8a9aaa",emo:"🦈"},{n:"범고래",r:5,h:180,b:80000,model:"penguin",tint:"#2a2a3a",emo:"🐋"},{n:"벨루가",r:6,h:240,b:850000,model:"fish",tint:"#f0f4ff",emo:"🐳"},{n:"고래상어",r:6,h:240,b:700000,model:"fish",tint:"#3a5a8a",emo:"🐋"},{n:"크라켄",r:7,h:300,b:15000000,model:"crab",tint:"#a03a8a",emo:"🐙"},{n:"엘 마하",r:8,h:420,b:130000000,model:"fish",tint:"#ffd23f",emo:"👑"}],pets:["바다 일반펫","바다 고급펫","비늘돔","황새치","상어","범고래","벨루가","크라켄","엘 마하","바다 신성펫"]},
  {key:"prehistoric",name:"선사시대",gz0:670,gz1:760,x:0,z:722,r:18,rec:17000000,monSpd:15300000,power:40,hatch:5,grass:["#a7b86a","#94a65a"],wall:["#7a6a4a","#6a5a3e"],sky:"#ffe0a0",pool:[0,0,35,0,31,20,11,2.5,0.5,0],mut:[87,7,3.8,0.7,2.2,0.08],uniq:false,bigEarly:false,mon:{name:"선사시대 괴물",kind:"elephant",tint:"#8a6a4a",acc:"#ffb52e",h:15,react:0.75},combat:{range:9,req:1,fixed:false,accel:2.5,start:0.3,min:0.91,max:1.41,cMin:0.18,cMax:0.9,cDec:0.5,fbStart:8,fbRamp:28,fbMax:2,fbPerSec:0.8,kb:5,up:0.4,maxExtra:80,buffer:2.5,growth:1.5,drift:0.15,corr:0.54,windup:0.1,cooldown:0.1,travelMax:2.5,cruise:28,ramp:12},eggs:[{n:"도도",r:2,h:40,b:280,model:"chick",tint:"#9a8a7a",emo:"🦤"},{n:"프테로닥틸",r:4,h:120,b:22000,model:"parrot",tint:"#8a6a4a",emo:"🦅"},{n:"안킬로사우루스",r:5,h:180,b:120000,model:"hog",tint:"#7a7a4a",emo:"🦕"},{n:"브론토",r:6,h:240,b:1500000,model:"giraffe",tint:"#6a8a5a",emo:"🦕"},{n:"트리케라톱스",r:6,h:240,b:1200000,model:"cow",tint:"#7a6a5a",emo:"🦏"},{n:"트랄랄레돈",r:7,h:300,b:32000000,model:"giraffe",tint:"#5aa0ff",emo:"🦖"},{n:"티렉스",r:7,h:300,b:25000000,model:"lion",tint:"#5a7a3a",emo:"🦖"},{n:"모사사우루스",r:8,h:420,b:180000000,model:"fish",tint:"#3a6a5a",emo:"🐊"}],pets:["선사시대 일반펫","선사시대 고급펫","도도","선사시대 영웅펫","프테로닥틸","안킬로사우루스","브론토","트랄랄레돈","모사사우루스","선사시대 신성펫"]},
  {key:"space",name:"코스믹",gz0:760,gz1:850,x:0,z:812,r:18,rec:700000000,monSpd:630000000,power:45,hatch:6.5,grass:["#3b2f7a","#30266a"],wall:["#2a2160","#221a50"],sky:"#6a5cff",pool:[0,0,0,40,29,17.2,10,3,0.7,0.1],mut:[84,8,5,0.7,3,0.1],uniq:false,bigEarly:false,mon:{name:"코스믹 괴물",kind:"char:h",tint:null,acc:"#28e0ff",h:18,react:0.75},combat:{range:10,req:1,fixed:false,accel:2.75,start:0.3,min:0.92,max:1.44,cMin:0.15,cMax:0.95,cDec:0.5,fbStart:8,fbRamp:30,fbMax:2.2,fbPerSec:0.9,kb:5,up:0.4,maxExtra:95,buffer:2,growth:1,drift:0.1,corr:0.56,windup:0.1,cooldown:0.1,travelMax:2.5,cruise:28,ramp:12},eggs:[{n:"센티피드",r:3,h:60,b:1500,model:"caterpillar",tint:"#7a5cff",emo:"🐛"},{n:"코스믹 게코",r:4,h:120,b:30000,model:"caterpillar",tint:"#28e0ff",emo:"🦎"},{n:"코스믹 고릴라",r:5,h:180,b:180000,model:"monkey",tint:"#4b2f9a",emo:"🦍"},{n:"라 바카 사투르노 사투르니타",r:6,h:240,b:2200000,model:"cow",tint:"#c0a0ff",emo:"🐄"},{n:"코스믹 드래곤",r:7,h:300,b:60000000,model:"lion",tint:"#6a4cff",emo:"🐲"},{n:"코스믹 스켈레톤 보스",r:7,h:300,b:45000000,model:"polar",tint:"#e0e0f0",emo:"💀"},{n:"이터널 루나 드래곤",r:8,h:420,b:250000000,model:"lion",tint:"#fff0a0",emo:"🌙"},{n:"유니콘",r:9,h:600,b:1000000000,model:"deer",tint:"#ffffff",emo:"🦄"}],pets:["코스믹 일반펫","코스믹 고급펫","코스믹 희귀펫","센티피드","코스믹 게코","코스믹 고릴라","라 바카 사투르노 사투르니타","코스믹 드래곤","이터널 루나 드래곤","유니콘"]},
  {key:"cherry",name:"벚꽃",gz0:850,gz1:940,x:0,z:902,r:19,rec:2500000000,monSpd:2250000000,power:45,hatch:8,grass:["#ffd6e8","#ffc6de"],wall:["#d97aa8","#c96a98"],sky:"#ffd0e8",pool:[0,0,0,40,29,17.2,10,3,0.7,0.1],mut:[84,8,5,0.7,3,0.1],uniq:false,bigEarly:false,mon:{name:"벚꽃 괴물",kind:"fox",tint:"#ffc0e0",acc:"#ff7ac8",h:14,react:0.75},combat:{range:11,req:1,fixed:false,accel:2.75,start:0.3,min:0.93,max:1.47,cMin:0.13,cMax:0.97,cDec:0.5,fbStart:7,fbRamp:31,fbMax:2.3,fbPerSec:1,kb:5,up:0.4,maxExtra:100,buffer:2,growth:1,drift:0.08,corr:0.58,windup:0.1,cooldown:0.1,travelMax:2.5,cruise:28,ramp:12},eggs:[{n:"두루미",r:3,h:60,b:4000,model:"parrot",tint:"#ffffff",emo:"🕊️"},{n:"키츠네",r:9,h:600,b:1800000000,model:"fox",tint:"#ffd0e8",emo:"🦊"},{n:"코이",r:6,h:240,b:12000000,model:"fish",tint:"#ff8a5a",emo:"🎏"},{n:"오니 타이거",r:8,h:420,b:600000000,model:"tiger",tint:"#ff5a7a",emo:"👹"},{n:"레서판다",r:5,h:180,b:450000,model:"panda",tint:"#c0502a",emo:"🐼"},{n:"도롱뇽",r:4,h:120,b:74000,model:"caterpillar",tint:"#ff9ac0",emo:"🦎"},{n:"흰올빼미",r:6,h:240,b:7500000,model:"parrot",tint:"#f4f4ff",emo:"🦉"},{n:"수사슴",r:7,h:300,b:145000000,model:"deer",tint:"#ffb0d0",emo:"🦌"}],pets:["벚꽃 일반펫","벚꽃 고급펫","벚꽃 희귀펫","두루미","도롱뇽","레서판다","코이","수사슴","오니 타이거","키츠네"]},
  {key:"titan",name:"타이탄 신전",gz0:940,gz1:1030,x:0,z:992,r:19,rec:7000000000,monSpd:6300000000,power:45,hatch:9.5,grass:["#a9a394","#9a9484"],wall:["#6a6458","#5c564c"],sky:"#ffe8b0",pool:[0,0,0,0,55,31.2,10,3,0.7,0.1],mut:[84,8,5,0.7,3,0.1],uniq:false,bigEarly:false,mon:{name:"타이탄 신전 괴물",kind:"char:m",tint:"#d9c9a0",acc:"#ffd23f",h:18,react:0.75},combat:{range:12,req:1,fixed:false,accel:3,start:0.3,min:0.94,max:1.5,cMin:0.1,cMax:1,cDec:0.5,fbStart:6,fbRamp:32,fbMax:2.4,fbPerSec:1.1,kb:5,up:0.4,maxExtra:105,buffer:2,growth:1,drift:0.05,corr:0.6,windup:0.1,cooldown:0.1,travelMax:2.5,cruise:28,ramp:12},eggs:[{n:"블레이드하이드",r:5,h:180,b:750000,model:"hog",tint:"#8a8aa0",emo:"🦔"},{n:"크러스테이시아",r:4,h:120,b:130000,model:"crab",tint:"#6a6aa0",emo:"🦀"},{n:"고릴라 킹",r:8,h:420,b:880000000,model:"monkey",tint:"#ffd23f",emo:"🦍"},{n:"만타리스",r:6,h:240,b:11000000,model:"fish",tint:"#4a4a8a",emo:"🐟"},{n:"뮤턴트 샤크",r:7,h:300,b:215000000,model:"fish",tint:"#6a3a8a",emo:"🦈"},{n:"나이트플레임",r:9,h:600,b:3000000000,model:"lion",tint:"#3a1a5a",emo:"🔥"},{n:"라이노타우르",r:6,h:240,b:17500000,model:"cow",tint:"#7a7a8a",emo:"🦏"},{n:"스파이더론",r:4,h:120,b:95000,model:"bee",tint:"#5a5a7a",emo:"🕷️"}],pets:["타이탄 신전 일반펫","타이탄 신전 고급펫","타이탄 신전 희귀펫","타이탄 신전 영웅펫","크러스테이시아","블레이드하이드","만타리스","뮤턴트 샤크","고릴라 킹","나이트플레임"]},
  {key:"angel",name:"천사의 낙원",gz0:1030,gz1:1120,x:0,z:1082,r:19,rec:20000000000,monSpd:18000000000,power:45,hatch:11,grass:["#fffbe8","#f4efd8"],wall:["#e8d9a0","#dccb8c"],sky:"#fff4c0",pool:[0,0,0,0,55,31.2,10,3,0.7,0.1],mut:[84,8,5,0.7,3,0.1],uniq:false,bigEarly:false,mon:{name:"천사 괴물",kind:"char:f",tint:"#fffbe8",acc:"#ffe14d",h:18,react:0.75},combat:{range:13,req:1,fixed:false,accel:3,start:0.3,min:0.95,max:1.53,cMin:0.07,cMax:1.03,cDec:0.5,fbStart:5,fbRamp:33,fbMax:2.5,fbPerSec:1.2,kb:5,up:0.4,maxExtra:110,buffer:2,growth:1,drift:0.03,corr:0.62,windup:0.1,cooldown:0.1,travelMax:2.5,cruise:28,ramp:12},eggs:[{n:"빛의 비둘기",r:4,h:120,b:255000,model:"chick",tint:"#ffffff",emo:"🕊️"},{n:"날개 달린 양",r:5,h:180,b:1200000,model:"cow",tint:"#ffffff",emo:"🐑"},{n:"성스러운 나방",r:6,h:240,b:16000000,model:"bee",tint:"#fff0c0",emo:"🦋"},{n:"신성한 공작",r:6,h:240,b:25000000,model:"parrot",tint:"#a0e0ff",emo:"🦚"},{n:"순수한 해파리",r:7,h:300,b:225000000,model:"fish",tint:"#e0f0ff",emo:"🪼"},{n:"켄타우로스",r:7,h:300,b:350000000,model:"deer",tint:"#f0e0c0",emo:"🏹"},{n:"페가수스",r:8,h:420,b:1300000000,model:"deer",tint:"#ffffff",emo:"🐴"},{n:"아크 엔젤",r:9,h:600,b:5000000000,model:"cat",tint:"#fff8d6",emo:"👼"}],pets:["천사의 낙원 일반펫","천사의 낙원 고급펫","천사의 낙원 희귀펫","천사의 낙원 영웅펫","빛의 비둘기","날개 달린 양","성스러운 나방","순수한 해파리","페가수스","아크 엔젤"]},
];
// treadmill levels (original TreadmillUpgradeSO: cost -> speed per step)
export const TREAD = [
  { step: 2, cost: 0 }, { step: 5, cost: 15000 }, { step: 12, cost: 250000 }, { step: 20, cost: 1000000 }, { step: 30, cost: 5000000 }, { step: 50, cost: 25000000 }, { step: 80, cost: 120000000 }, { step: 100, cost: 600000000 }, { step: 140, cost: 3000000000 }, { step: 200, cost: 15000000000 }, { step: 280, cost: 75000000000 }, { step: 380, cost: 500000000000 }, { step: 500, cost: 3000000000000 }, { step: 1000, cost: 25000000000000 }, { step: 1500, cost: 300000000000000 }, { step: 2000, cost: 1000000000000000 },
];
export const CAGE = [
  { slots: 5, cost: 0 }, { slots: 6, cost: 10000 }, { slots: 7, cost: 150000 }, { slots: 8, cost: 1000000 }, { slots: 9, cost: 5000000 }, { slots: 10, cost: 25000000 }, { slots: 11, cost: 120000000 }, { slots: 12, cost: 600000000 }, { slots: 13, cost: 3000000000 }, { slots: 14, cost: 75000000000 }, { slots: 15, cost: 500000000000 }, { slots: 16, cost: 1000000000000 }, { slots: 17, cost: 10000000000000 }, { slots: 18, cost: 300000000000000 }, { slots: 19, cost: 1000000000000000 }, { slots: 20, cost: 10000000000000000 },
];
// trails = speed multiplier (original TrailSO)
export const TRAILS = [
  { n: '기본', mult: 1, bonus: 0, cost: 0, c: '#ffffff' },
  { n: '회색 트레일', mult: 1.5, bonus: 0.5, cost: 100, c: '#c9d2e0' },
  { n: '초록 트레일', mult: 2, bonus: 1, cost: 5000, c: '#6ee06e' },
  { n: '파랑 트레일', mult: 2.5, bonus: 1.5, cost: 75000, c: '#4fb4ff' },
  { n: '보라 트레일', mult: 3, bonus: 2, cost: 300000, c: '#b36bff' },
  { n: '전설 트레일', mult: 3.5, bonus: 2.5, cost: 1500000, c: '#ffb52e' },
  { n: '신화 트레일', mult: 4, bonus: 3, cost: 8000000, c: '#ff4d6d' },
  { n: '갤럭시 트레일', mult: 5, bonus: 4, cost: 50000000, c: '#9f7bff' },
  { n: '시크릿 트레일', mult: 6, bonus: 5, cost: 200000000, c: '#1df2d6' },
  { n: '이터널 트레일', mult: 7, bonus: 6, cost: 750000000, c: '#ff7af0' },
  { n: '디바인 트레일', mult: 8.5, bonus: 7.5, cost: 4000000000, c: '#fff36b' },
  { n: '레인보우 트레일', mult: 10, bonus: 9, cost: 20000000000, c: 'rainbow' },
  { n: '멜로디 트레일', mult: 12, bonus: 11, cost: 100000000000, c: '#ff9af0' },
  { n: '스톰 트레일', mult: 15, bonus: 14, cost: 500000000000, c: '#7dd3ff' },
  { n: '프로스트 트레일', mult: 20, bonus: 19, cost: 3000000000000, c: '#e0f6ff' },
  { n: '플래시 트레일', mult: 28, bonus: 27, cost: 75000000000000, c: '#ffe14d' },
  { n: '스타라이트 트레일', mult: 40, bonus: 39, cost: 1000000000000000, c: '#fff8d6' },
];
export const SPEED_PACKS = [
  { n: '스피드 한 줌', amt: 500, cost: 3000 },
  { n: '스피드 한 봉지', amt: 15000, cost: 120000 },
  { n: '스피드 상자', amt: 400000, cost: 4e6 },
  { n: '스피드 금고', amt: 1.2e7, cost: 1.5e8 },
];
export const TROLL = [
  { id: 'trap', n: '스턴 트랩 x3', d: '밟은 봇/몬스터를 3초 기절', cost: 8000 },
  { id: 'bomb', n: '넉백 폭탄 x3', d: '던지면 주변을 날려버림', cost: 40000 },
  { id: 'glove2', n: '강철 장갑', d: '슬랩 넉백 2배', cost: 250000 },
];
// original DailyLoginSO (14 days)
export const DAILY = [
  { t: 'cash', min: 3, n: '현금', s: '+3분 수입' }, { t: 'egg', r: 4, n: '행운 알', s: '전설' }, { t: 'speedBoost', v: 30, dur: 10, n: '속도 부스트', s: '+30% 10분' }, { t: 'hatchBoost', v: 3, dur: 10, n: '부화 부스트', s: 'x3 10분' },
  { t: 'egg', r: 5, n: '행운 알', s: '신화' }, { t: 'item', id: 'slapGold', n: '황금 슬랩', s: '' }, { t: 'egg', r: 6, m: 2, n: '황금 알', s: '코스믹 + 골드', big: true }, { t: 'cash', min: 10, n: '현금', s: '+10분 수입' },
  { t: 'egg', r: 5, n: '행운 알', s: '신화' }, { t: 'speedBoost', v: 50, dur: 10, n: '속도 부스트', s: '+50% 10분' }, { t: 'hatchBoost', v: 3, dur: 30, n: '부화 부스트', s: 'x3 30분' }, { t: 'egg', r: 6, n: '행운 알', s: '코스믹' },
  { t: 'item', id: 'slapThunder', n: '번개 슬랩', s: '' }, { t: 'egg', r: 7, m: 4, n: '코스믹 알', s: '비밀 + 코스믹', big: true },
];
export const DAY_LEN = 180, NIGHT_LEN = 10, GATE_OPEN = 3, NIGHT_HATCH_MULT = 10; // original DayNightCycle
export const BASE_W = 22, BASE_D = 18; // pen size
export const PLAYER_BASE = { x: 0, z: 0 };
export const BOT_DEFS = [
  { name: 'xX_Pro_Xx', model: 'b', type: 'pro', esc: 'zigzag', trapAvoid: 0.9, zones: [4, 11], shirt: '#2f6bff', pants: '#22223a', hair: '#2a1a10', skin: '#ffd2a8', x: -30, stat: 250000, grow: 400 },
  { name: 'mintchoco', model: 'e', type: 'coward', esc: 'weave', trapAvoid: 0.6, zones: [0, 3], shirt: '#3ee6b5', pants: '#3a3a5a', hair: '#f2d06b', skin: '#f5c9a0', x: 30, stat: 1200, grow: 6 },
  { name: 'trollface99', model: 'l', type: 'troll', esc: 'straight', trapAvoid: 1, zones: [0, 5], shirt: '#ff4d6d', pants: '#1b1b1b', hair: '#111111', skin: '#e8b98f', x: -60, stat: 60000, grow: 80 },
  { name: 'oops_i_fell', model: 'k', type: 'clumsy', esc: 'straight', trapAvoid: 0.1, zones: [0, 11], shirt: '#ffb52e', pants: '#4a3b2a', hair: '#8a4f2a', skin: '#ffd9b8', x: 60, stat: 400, grow: 4 },
];
export const BOT_CFG = { stealCd: [25, 45], react: [0.5, 1.5], grab: [0.6, 1.2], panicDist: 40, trollDetect: 10, trollRelease: 15, chaseTimeout: 5, cagePerBotMax: 6 };
export const SKINS = [
  { id: 'none', n: '기본', bonus: 0, cost: 0 },
  { id: 'cape', n: '영웅 망토', bonus: 0.05, cost: 8000 },
  { id: 'wingW', n: '천사 날개', bonus: 0.12, cost: 90000 },
  { id: 'scythe', n: '그림자 낫', bonus: 0.2, cost: 1.2e6 },
  { id: 'wingD', n: '어둠의 날개', bonus: 0.35, cost: 2.5e7 },
  { id: 'jet', n: '로켓 제트팩', bonus: 0.5, cost: 4e8 },
  { id: 'crown', n: '왕관 + 오라', bonus: 0.8, cost: 6e9 },
];
export const PICKS = [
  { n: '나무 곡괭이', dmg: 1, cost: 0, c: '#a8743a' },
  { n: '돌 곡괭이', dmg: 4, cost: 1000, c: '#8a93ab' },
  { n: '철 곡괭이', dmg: 15, cost: 10000, c: '#d9dee8' },
  { n: '금 곡괭이', dmg: 60, cost: 100000, c: '#ffd23f' },
  { n: '다이아 곡괭이', dmg: 250, cost: 1000000, c: '#7df9ff' },
  { n: '딸기 곡괭이', dmg: 1000, cost: 8000000, c: '#ff5a7a' },
  { n: '용뼈 곡괭이', dmg: 4000, cost: 30000000, c: '#f0e6d0' },
  { n: '번개 곡괭이', dmg: 15000, cost: 200000000, c: '#ffe14d' },
  { n: '사탕 곡괭이', dmg: 60000, cost: 1000000000, c: '#ff9af0' },
  { n: '무지개 곡괭이', dmg: 250000, cost: 5000000000, c: '#ff66cc' },
  { n: '수정 곡괭이', dmg: 1000000, cost: 20000000000, c: '#9ae0ff' },
  { n: '악마 곡괭이', dmg: 4000000, cost: 150000000000, c: '#ff3b3b' },
  { n: '해커 곡괭이', dmg: 15000000, cost: 500000000000, c: '#35e06a' },
  { n: 'UFO 곡괭이', dmg: 60000000, cost: 2000000000000, c: '#a0a8ff' },
  { n: '비밀 곡괭이', dmg: 250000000, cost: 10000000000000, c: '#1df2d6' },
];
export const BREAK_HITS = [4, 6, 9, 14, 20, 28, 40, 56, 80, 112]; // hits per rarity (x0.9~1.1), x1.4 per zone tier
// dragon feed event (original DragonEventSO): pets & drop weights
export const DRAGONS = [
  { n: '아기 오로라 드래곤', r: 3, b: 1200, w: 40, pw: 40, model: 'lion', tint: '#9affe0' },
  { n: '드릴라 드래곤', r: 4, b: 2400, w: 25, pw: 30, model: 'lion', tint: '#c0a070' },
  { n: '엠버 드래곤', r: 5, b: 4800, w: 16, pw: 20, model: 'lion', tint: '#ff7a3a' },
  { n: '스코치드 드래곤', r: 6, b: 9600, w: 10, pw: 0, model: 'lion', tint: '#5a3a2a' },
  { n: '섀도우 드래곤', r: 7, b: 19200, w: 6.5, pw: 6.5, model: 'lion', tint: '#3a2a5a' },
  { n: '보이드 드래곤', r: 8, b: 38400, w: 2, pw: 0, model: 'lion', tint: '#1a1030' },
  { n: '아크데몬 드래곤', r: 9, b: 76800, w: 0.5, pw: 0.5, model: 'lion', tint: '#ff2a4a' },
];
export const DRAGON_CFG = { days: 14, rarityPts: [5, 8, 15, 30, 60, 100, 160, 250, 400, 600], sizeMult: [0.5, 1, 1.5, 2, 3, 5], lowerMid: 2, multMid: 0.7, lowerFar: 4, multFar: 0.4, base: 50, growth: 1.3, cap: 1500, hatchBase: 60, hatchMult: [1, 1, 1, 2, 4, 8, 16, 32, 64, 128], income: 1.5, guaranteed: { 5: 5, 10: 6 } };
export const OFFLINE = { maxSec: 4 * 3600, minSec: 60, eff: 0.1 };
export const BONUS_SPEED = { base: 2000, step: 5000, max: 52000 };
// Break-an-Egg mode has its own save profile and tables (original Break_TreadmillUpgrade / Break_CageUpgrade / Break_TrailSO; IAP-only levels excluded)
export const BREAK_TREAD = [[0, 2], [5e3, 5], [5e4, 12], [8e5, 25], [25e6, 50], [3e8, 100], [3e9, 250], [2e10, 500], [1e11, 1000], [8e11, 2500], [2e12, 5000], [1e13, 10000]].map(([cost, step]) => ({ step, cost }));
export const BREAK_CAGE = [[6, 0], [7, 1e4], [8, 1e5], [9, 2e6], [10, 5e7], [11, 3e8], [12, 1e9], [13, 1e10], [15, 5e10], [16, 3e11], [17, 1e12], [18, 1e13], [20, 5e13], [22, 2e14], [25, 8e14]].map(([slots, cost]) => ({ slots, cost }));
export const BREAK_TRAILS = [['기본', 1, 0, '#ffffff'], ['회색 트레일', 1.5, 100, '#c9d2e0'], ['초록 트레일', 2, 5e3, '#6ee06e'], ['파랑 트레일', 2.5, 1e5, '#4fb4ff'], ['보라 트레일', 3, 1e6, '#b36bff'], ['전설 트레일', 3.5, 5e6, '#ffb52e'], ['신화 트레일', 4, 6e7, '#ff4d6d'], ['갤럭시 트레일', 5, 1e9, '#9f7bff'], ['시크릿 트레일', 6, 1e10, '#1df2d6'], ['이터널 트레일', 7, 4e10, '#ff7af0'], ['디바인 트레일', 8.5, 3e11, '#fff36b'], ['레인보우 트레일', 10, 1e12, 'rainbow'], ['멜로디 트레일', 12, 5e12, '#ff9af0'], ['스톰 트레일', 15, 1.5e13, '#7dd3ff'], ['프로스트 트레일', 20, 8e13, '#e0f6ff'], ['플래시 트레일', 28, 3e14, '#ffe14d'], ['스타라이트 트레일', 40, 2e15, '#fff8d6']].map(([n, mult, cost, c]) => ({ n, mult, bonus: mult - 1, cost, c }));

// ---------------------------------------------------------------- original layout (Game_StealAnEgg scene, Unity units; scaled by K in main)
export const K = 2.95 / 4.65; // our avatar height / original CharacterController height
export const LAYOUT = {
  zoneEdges: [50.4, 146.0, 292.1, 503.1, 739.0, 1064.5, 1449.4, 1878.2, 2383.6, 3028.9, 3763.0, 4633.0, 5600.0],
  nest: [[36.0, 100.6], [-32.9, 241.2], [27.3, 443.2], [-31.0, 686.4], [36.1, 979.1], [-37.4, 1354.9], [25.1, 1796.0], [-33.2, 2229.8], [35.6, 2865.7], [-22.2, 3579.1], [28.9, 4485.8], [5.0, 5458.0]],
  monster: [[57.7, 99.3], [-50.4, 246.8], [53.9, 442.5], [-52.3, 685.7], [58.2, 980.6], [-55.2, 1354.0], [45.0, 1791.3], [-51.6, 2230.4], [50.4, 2862.1], [-48.7, 3559.5], [53.6, 4472.9], [29.7, 5445.0]],
  pickup: [3, 4, 4, 4, 5, 5, 6, 7, 15, 10, 10, 10],
  board: [null, [-57.9, 233.2], [56.9, 416.1], [-56.8, 668.5], [59.0, 955.0], [-47.3, 1322.9], [45.5, 1764.1], [-48.8, 2211.7], [50.4, 2847.1], [-43.7, 3544.5], [50.4, 4451.2], [26.5, 5423.4]],
  nestR: 10.4, nestsPerZone: 5, corridorX: 75, safeX: 258.7, safeZ0: -170,
  gate: { z0: 50.4, z1: 90.4, w: 150, h: 37.8, closedY: 16, openY: -30, move: 0.5 },
  bases: [0, 120, -120, 200, -200], baseZ: -50, penW: 67.5, penFront: 29.2, penBack: -38.3, penStep: 7.5, gapW: 15,
  tread: [23.5, 44.1], treadBoard: [39.1, 47.5], cageBoard: [-15, 33.5], home: [2, -3.5], placeFwd: 2.5,
  dragon: [53.6, 32.5], trailShop: [68.5, 13.6],
  stands: [[-48, -37, 'bomb'], [-48, -52, 'springBlue'], [-48, -67, 'slapThunder'], [-70, -37, 'springRed'], [-70, -52, 'slapGold'], [50, -37, 'skin_santag'], [50, -52, 'skin_khunter'], [50, -67, 'skin_nine']],
  cam: { dist: 15, pitchDeg: 17.5 },
};
// original BotConfigSO profiles (act = steal / train / wander / idle weights)
export const BOT_TYPES = [ // original BotConfigSO.profiles: speed = log-uniform between speedZones recs; targets = stealZones; troll wander = patrolZones
  { type: 'pro', w: 10, esc: 'zigzag', trapAvoid: 0.9, speedZ: [6, 11], stealZ: [4, 11], patrolZ: null, act: [1, 0, 0, 0] },
  { type: 'coward', w: 30, esc: 'weave', trapAvoid: 0.6, speedZ: [0, 2], stealZ: [0, 3], patrolZ: null, act: [40, 35, 0, 25] },
  { type: 'troll', w: 20, esc: 'straight', trapAvoid: 1, speedZ: [3, 5], stealZ: null, patrolZ: [0, 2], act: [0, 15, 85, 0] },
  { type: 'trollTarget', w: 20, esc: 'straight', trapAvoid: 1, speedZ: [3, 5], stealZ: null, patrolZ: [0, 2], act: [0, 15, 85, 0] },
  { type: 'clumsy', w: 20, esc: 'straight', trapAvoid: 0.1, speedZ: [0, 2], stealZ: [0, 11], patrolZ: [0, 11], act: [15, 25, 40, 0] },
];
export const BOT_CFG2 = { trainDur: [7, 15], stealCd: [25, 45], panic: 40, zig: [4, 1.2], weave: [1.5, 0.6], cowardWeave: 0.5, cowardReduced: 0.3, trollFocus: 0.1, trollFocusCd: 30, trollDetect: 10, trollLose: 15, trollTimeout: 5 };
export const DAILY_MUT2 = { rarityW: [1, 2, 4, 8, 16, 32, 64, 128, 256, 512], sizeW: [1, 1, 2, 3, 4, 5], guaranteed: 3, chance: 30, jackpot: 20 };
export const BOT_NAMES = ['xX_Pro_Xx', 'mintchoco', 'trollface99', 'oops_i_fell', 'eggHunter7', 'speedy_kim', 'noob_master', 'chick_chaser', 'monster_lol', 'lucky_dino', 'yolo_runner', 'sneaky_fox', 'zzz_sleepy', 'gg_ez_win', 'dragonfeeder', 'sir_bounce'];
export const BOT_RELOCATE = 180;
// original ShopItemSO (non-IAP only; "Reward" = ad reward in the original -> free claim here)
export const SHOP_ITEMS = [
  { id: 'springBlue', cat: 'speed', n: '파랑 스프링', pct: 15, cost: 0, reward: true },
  { id: 'springRed', cat: 'speed', n: '빨강 스프링', pct: 15, cost: 5e6 },
  { id: 'skin_santag', cat: 'skin', n: '산타G', pct: 15, cost: 5e6, acc: 'cape' },
  { id: 'skin_khunter', cat: 'skin', n: 'K헌터', pct: 15, cost: 1e8, acc: 'scythe' },
  { id: 'skin_nine', cat: 'skin', n: '나인', pct: 15, cost: 0, reward: true, acc: 'wingW' },
  { id: 'bomb', cat: 'troll', n: '폭탄', d: '던져서 터뜨려요!', cost: 0, reward: true },
  { id: 'slapGold', cat: 'troll', n: '황금 슬랩', d: '골든 슬랩!', cost: 0, reward: true },
  { id: 'slapThunder', cat: 'troll', n: '번개 슬랩', d: '메가 슬랩!', cost: 0, reward: true },
];
export const COMBAT = { stun: 5, weaponKbPerPower: 1, weaponUp: 0.4, trapsPerSession: 3 };
export const DAILY_MUT = { zoneOffsetW: [15, 55, 25, 5], jackpot: 20, normalMaxR: 6, chance: 30, guaranteeAfter: 3, ratio: [0, 5, 3.5, 0.2, 1.25, 0.05] };
export const BREAK_CFG = { tierPerZone: 1.4, hpVar: [0.9, 1.1], visible: 8, lastBonus: 2, respawn: [4, 8], hitRange: 4, sizeRange: [0.6, 3], luckSizeShift: 0.1, mutChances: [[2, 9], [4, 2.5], [3, 0.5]], luckMutBoost: 2, wildLife: 30, minDropLife: 12, botTiers: [[0.45, 0, 0], [0.35, 1, 2], [0.2, 3, 5]] };
// original BreakConfigSO per zone: rarity weights + per egg [base income, luck]
export const BREAK_Z = [{"w":[50,28,15,6,1,0,0,0,0,0],"eggs":[[1,0],[1,0.2857143],[2.5,0.1428571],[6,0.7142857],[6,0.5714286],[16,0.4285714],[16,0.8571429],[39,1]]},{"w":[40,28,18,10,3,0,1,0,0,0],"eggs":[[6,0],[6,0.1428571],[15,0.4285714],[36,0.2857143],[96,1],[96,0.5714286],[234,0.7142857],[1440,0.8571429]]},{"w":[33,25,20,13,6,2,1,0,0,0],"eggs":[[39,0],[97.5,0.5714286],[234,0.1428571],[624,1],[1521,0.2857143],[3822,0.4285714],[3822,0.7142857],[9360,0.8571429]]},{"w":[0,0,55,30,10,4,0,1,0,0],"eggs":[[1440,0.07142857],[1440,0.1428571],[3840,0.4285714],[9360,0.7857143],[9360,1],[23520,0.5],[23520,0.7142857],[146400,0.8571429]]},{"w":[0,0,43,29,16,9,2,0.8,0.2,0],"eggs":[[9000,0],[24000,0.2857143],[58500,0.1428571],[147000,0.6428572],[147000,0.7142857],[360000,0.8571429],[915000,0.4285714],[2400000,1]]},{"w":[0,0,38,27,20,10,0,1.2,0.3,0],"eggs":[[57000,0.1428571],[152000,0],[370500,0.5714286],[370500,0.4285715],[931000,0.4285714],[5795000,0.7142857],[15200000,0.9285715],[15200000,1]]},{"w":[0,0,42,0,30,18,8,1.7,0.3,0],"eggs":[[360000,0],[960000,0.1428571],[2340000,0.2857143],[5880000,0.4285714],[14400000,0.6428572],[14400000,0.7142857],[36600000,0.8571429],[96000000,1]]},{"w":[0,0,35,0,31,20,11,2.5,0.5,0],"eggs":[[2220000,0],[14430000,0.5714286],[36260000,0.2857143],[88800000,0.4285714],[88800000,0.2857143],[225700000,1],[225700000,0.8571429],[592000000,0.8571429]]},{"w":[0,0,0,40,29,17.2,10,3,0.7,0.1],"eggs":[[36800000,0],[89700000,0.1428571],[225400000,0.2857143],[552000000,1],[1403000000,0.6428572],[1403000000,0.7142857],[3680000000,0.8571429],[9660000000,0.4285714]]},{"w":[0,0,0,40,29,17.2,10,3,0.7,0.1],"eggs":[[240000000,0.2857143],[63000000000,0.8571429],[3600000000,0.3571429],[24000000000,1],[1470000000,0.4285714],[585000000,0.1428571],[3600000000,0.7142857],[9150000000,0.5714286]]},{"w":[0,0,0,0,55,31.2,10,3,0.7,0.1],"eggs":[[9800000000,0.2857143],[3900000000,0.07142857],[160000000000,0.8571429],[24000000000,0.5],[61000000000,0.7142857],[420000000000,1],[24000000000,0.5714286],[3900000000,0.1428571]]},{"w":[0,0,0,0,55,31.2,10,3,0.7,0.1],"eggs":[[26000000000,0.07142857],[65000000000,0.2857143],[160000000000,0.4285714],[160000000000,0.5],[410000000000,0.6428572],[410000000000,0.7142857],[1070000000000,0.8571429],[2800000000000,1]]}];

// original Game_BreakEgg scene layout (Unity units)
export const BREAK_LAYOUT = {"zoneEdges":[96,175.4,285.4,416.2,554.4,747,977.9,1234.1,1538.8,1925,2352.1,2887.8,3440],"corridorX":56,"safeX":234,"safeZ0":-125.6,"frontZ":91,"frontOpen":48,"baseZ":-10,"spawn":[0,40],"eggPoints":[[[47.4,117.7],[30.2,156.9],[-32.9,146.5],[-0.2,104.3],[-2.9,120.1],[18.3,122.7],[-29.4,133],[-49.9,151.9],[-0.8,141.7],[-19,158.2],[-41,103.6],[42.6,102.5],[41.4,140.3],[-35.1,163.8],[-31.2,116.6],[47,165],[31.5,130.2],[13.9,165.8],[17.4,107.1],[-51.4,123.8],[-2.6,157.9],[-47.2,137],[21.5,142.6],[-19.5,103.4],[-13.1,133.5],[49.7,152],[13.3,153.7],[52.5,129.7],[-51.7,164],[5.8,130.5]],[[-38,185.2],[-22.6,183.1],[0.1,184.7],[23.6,183.3],[49.2,184.5],[-47.3,203.7],[-25.8,204.4],[0.9,201.4],[22.6,202.4],[49.2,200.9],[-49.1,222.6],[-22.1,220.3],[0.8,221],[25.9,221],[46.9,220.7],[-48.9,238.7],[-23.9,240.3],[0.6,239.9],[24.1,240.1],[46.6,239.5],[-47.4,256.5],[-25.8,256.4],[-0.7,257.6],[22.3,256.6],[48.5,257.8],[-48.5,277.4],[-25.9,277.1],[-0.5,274.6],[25.3,276.6],[48.3,274.6]],[[-16.9,399.7],[18.4,337.8],[-22.9,350.3],[-27.6,322],[-6.1,308.7],[36.1,382.3],[33.9,344.5],[21.6,352.2],[44,397],[-33.8,340.4],[-2.3,366.7],[37.1,318.6],[-2.4,295.3],[-31.5,383.9],[6.5,315.5],[3.3,388.4],[-42.8,404.4],[4.9,346.5],[43.8,360.6],[-7.8,378.6],[-36.6,365.8],[-21.9,306.6],[-35.6,295],[-38.4,306.9],[42.3,300.1],[13.6,374.4],[22.3,312.6],[23,400.3],[1.2,332],[-49.8,317.4]],[[26.2,500.1],[8.4,536.2],[-15.1,459.7],[-35.4,529.1],[-2.8,433.4],[3.3,483.5],[-32.1,428],[-48.6,521.3],[23,428.3],[12.5,464.1],[9.9,498.6],[-47.7,470.1],[49,492.2],[-8.1,492.6],[-36,453],[35.7,458.4],[46.8,505.6],[28.2,519.9],[-10.9,523.3],[-45.7,483.2],[-43.7,544],[-29.6,496.1],[-46.6,443.9],[-19.8,474],[48.7,467.7],[9.4,517.9],[-33.7,510.7],[-5.5,447.2],[51.5,453.8],[22.7,450.1]],[[-35.2,617.4],[0.1,645],[-1.8,582.3],[24.4,658.8],[-43.9,588.4],[-49.9,676.8],[-38,631.3],[7.5,699.4],[-41.9,564.8],[31.1,705.8],[8.1,720.4],[24,610.4],[28,684.3],[50.2,657.3],[14.6,573.7],[0.8,736.8],[-30.7,700.6],[-15.8,718.1],[-30.3,643.1],[46.2,723.8],[-20.9,622.9],[-1.2,568.6],[-47.1,662.2],[48.2,593.3],[-8.7,693],[41.5,692.7],[-19.7,680.7],[12.3,597.1],[-23.1,575.8],[17.4,632.5]],[[6.5,965.8],[-9.6,757.3],[8.4,950.6],[-1.6,904.2],[45.9,845.6],[30.8,843.5],[27.7,901.6],[-6.1,955.6],[29.1,916.9],[-24.5,936.5],[11.9,864.8],[28.8,784.3],[23.9,934.9],[-45.9,869.1],[-8.7,888.8],[41.5,923.8],[43.5,763.9],[-22.7,834],[-38.4,769],[-1,874.1],[-20.2,792.9],[24.9,797.1],[15.4,881.8],[-4.8,810],[-31.3,817],[-24.3,915.8],[51.6,794.8],[15.2,846],[-35.3,782.4],[-51.1,805.4]],[[53.9,1156.8],[-18,1116],[19.1,1157.4],[-26.6,1188.4],[8.7,1027.3],[-9.3,1219.8],[-18.6,1009.6],[-2.7,1105.5],[-6.9,1036],[40.8,1093.1],[-33,1205.5],[-40.2,1219.6],[28.4,1054.5],[-44.2,1077.3],[-5.2,1179.4],[22.6,1210.6],[-1.8,1014.7],[-37,1106.2],[-41.1,1159.3],[47.7,1127.6],[-18.3,1079.7],[16.1,1072.8],[4.2,1046.4],[8.3,1135.1],[41.3,1213.5],[22.7,1175.5],[-41.9,1121.6],[29.6,1127.1],[10.9,1112.9],[-34.1,989.9]],[[-12,1337],[-27.6,1265],[29.7,1389.6],[50.9,1525.5],[19.1,1517.7],[-13.6,1508.1],[-47,1319],[-34.9,1371.3],[-26.4,1500.3],[-50.4,1459.1],[-27.5,1420.8],[30.4,1335.6],[15.6,1465.3],[-29.6,1449],[39.4,1248.4],[26.8,1349.3],[-3.3,1437.1],[2.9,1512.9],[4.6,1486.2],[-14.3,1366.3],[-34.4,1384.7],[34.7,1293.8],[-3.8,1458.7],[-23.7,1323.6],[-13.7,1288.6],[-3.2,1421.7],[19.2,1496.2],[45,1494.5],[52.8,1311.7],[10.8,1451.9]],[[30.7,1911.1],[-36.9,1769.5],[40.5,1661],[25.3,1597.1],[5.9,1632.3],[-35.8,1797.8],[19.6,1749.5],[-45.6,1697.3],[11.7,1820],[-38.2,1572.4],[50.8,1552.2],[-50.1,1637.9],[-2,1792.3],[2.8,1647],[-14.3,1570.5],[-33.6,1854.1],[-44.3,1654.8],[31,1840.8],[14.4,1668.3],[44.9,1588.4],[51.2,1905.1],[49.9,1642],[-9.9,1719.7],[30.6,1624.6],[12.2,1871.1],[-23.8,1602.3],[25.8,1728.4],[-32.6,1552],[-38.1,1876.9],[-44.1,1888]],[[-34.1,2214.3],[1.8,2049.9],[-9,2143.8],[10.1,2234.6],[36.9,2058.5],[41.5,2101.3],[34.8,1971.2],[-30.1,1938.8],[-13.2,2256.3],[4.5,2102],[-1.3,2213.4],[-15.3,1946.3],[37.5,2031.9],[-6.4,2271.2],[-25.3,2107.7],[-8.3,1983.4],[0.6,2182.5],[-10.5,2324.3],[-11.4,2223.7],[-13.6,2185.3],[-33.6,2161.7],[-13.9,2081.4],[-24.7,2327.1],[-25,2161.2],[-31.1,2309.1],[-2.9,2126.1],[23.2,1944.9],[5.8,2261.9],[17.8,2179.3],[13.8,2312.9]],[[18.3,2540.1],[-47.1,2585.4],[-34.9,2755.2],[38.5,2471.5],[35.1,2396.8],[33.4,2714.3],[-48.8,2599.7],[-0.6,2544.3],[31.8,2868.3],[-25.2,2719],[-3.6,2771],[40.6,2836.3],[38.1,2555.7],[26.1,2747.2],[41.4,2623.5],[-31.1,2765.6],[-14.2,2552.9],[-38.5,2419.9],[-42.5,2735.9],[-3.8,2650.3],[-34.9,2511.3],[30.6,2566.8],[-7.2,2406.1],[-7.9,2383.1],[6.5,2377.1],[5.1,2572.1],[-12.9,2520.9],[-14.6,2627.9],[-40.9,2382.2],[-36.7,2572.4]],[[-31.7,2931.4],[-15.6,2914.6],[23,2928.3],[21.4,2901.9],[-35.5,2965.9],[45.5,2969.8],[-20.8,3001.9],[19.7,3008.7],[31.5,3035.2],[-28.3,3022.8],[28.5,3056],[1.1,3041.7],[-39.7,3066.2],[14.3,3082.3],[-25.8,3089.8],[38.8,3103.2],[-28.7,3140.8],[54,3155],[-35.9,3186.7],[-7.3,3172.6],[32.3,3190.1],[22.2,3218.3],[-2.5,3234.1],[2.8,3261.3],[30.6,3281.4],[20.1,3270.5],[-3.6,3309],[35.5,3339.9],[-38.4,3331.3],[-12.4,3380.7]]],"monster":[[24.4,165,3],[-40.8,251,4],[1.8,388.3,4],[18.7,458.4,4],[0.4,736.8,5],[24.4,923.8,5],[11.9,1210.6,6],[13.9,1349.3,7],[-17.7,1854.1,15],[-4.3,2187.7,10],[20.1,2765.6,10],[10,3314,10]],"patrol":{"share":0.5,"pause":[1.2,3.2],"speed":5.25},"trailShop":[45.85,57.2],"pickaxeShop":[-41.7,60.8],"stands":[[78.5,72.2,"skin_santag"],[98.5,72.2,"skin_khunter"],[45,-37,"springBlue"],[118.5,72.2,"skin_nine"],[45,-17,"springRed"]],"cycle":{"day":180,"dusk":20,"night":200,"dawn":20},"botReshuffle":90,"wildHop":[1.5,0.6]};
