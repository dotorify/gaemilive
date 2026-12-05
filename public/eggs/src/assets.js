import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// ============================================================ CC0 asset loader (Kenney.nl + SubspaceAudio, see CREDITS.md)
export const ASSETS = { chars: {}, pets: {}, nature: {}, sfx: {}, jingles: {}, music: {}, ready: false, orig: null };
// asset pack setting: 'cc0' (free assets, default) or 'orig' (original game models/sounds extracted from the user's own APK into ./assets-orig)
export const PACK = (() => { try { return (JSON.parse(localStorage.getItem('eggheist_v3') || '{}').pack) || 'cc0'; } catch (e) { return 'cc0'; } })();
export function origURL(p) { const e = window.__EMBED; return (e && e['orig/' + p]) || './assets-orig/' + p; }
export const CHAR_IDS = ['r', 'b', 'e', 'f', 'k', 'm', 'o', 'g', 'h', 'l'];
export const PET_IDS = ['beaver', 'bee', 'bunny', 'cat', 'caterpillar', 'chick', 'cow', 'crab', 'deer', 'dog', 'elephant', 'fish', 'fox', 'giraffe', 'hog', 'koala', 'lion', 'monkey', 'panda', 'parrot', 'penguin', 'pig', 'polar', 'tiger'];
export const NATURE_IDS = ['tree_blocks', 'tree_blocks_dark', 'tree_blocks_fall', 'tree_pineRoundA', 'tree_pineRoundC', 'tree_palm', 'tree_palmTall', 'tree_palmBend', 'cactus_short', 'cactus_tall', 'rock_largeA', 'rock_largeC', 'rock_tallA', 'rock_tallC', 'rock_smallA', 'rock_smallC', 'mushroom_red', 'mushroom_redGroup', 'mushroom_tanGroup', 'flower_redA', 'flower_yellowA', 'flower_purpleA', 'plant_bush', 'plant_bushLarge', 'lily_large', 'lily_small', 'log', 'stump_round', 'crop_pumpkin'];
export const SFX_IDS = ['footstep_grass_000', 'footstep_grass_001', 'footstep_grass_002', 'footstep_grass_003', 'footstep_concrete_000', 'footstep_concrete_001', 'footstep_concrete_002', 'impactPunch_medium_000', 'impactPunch_medium_001', 'impactPunch_heavy_000', 'impactPunch_heavy_001', 'impactMining_000', 'impactMining_001', 'impactMining_002', 'impactSoft_heavy_000', 'impactSoft_heavy_001', 'impactSoft_medium_000', 'impactPlate_heavy_000', 'impactWood_heavy_000', 'impactWood_heavy_001', 'impactMetal_heavy_000', 'impactGlass_light_000', 'impactGlass_light_001', 'impactGeneric_light_000', 'impactGeneric_light_001', 'impactBell_heavy_000', 'click_001', 'click_003', 'confirmation_001', 'confirmation_002', 'error_004', 'drop_002', 'drop_003', 'pluck_001', 'pluck_002', 'tick_002', 'select_002', 'open_002', 'switch_002', 'maximize_006', 'bong_001', 'handleCoins', 'handleCoins2', 'cloth1', 'cloth3', 'metalLatch', 'doorClose_1', 'dropLeather', 'chop', 'chips-collide-1', 'chips-collide-3', 'chips-stack-2', 'chips-handle-3', 'dice-shake-1'];
export const MUSIC_IDS = ['day', 'night', 'chase', 'space', 'pet'];
export function assetURL(path) { const e = window.__EMBED; return (e && e[path]) || './assets/' + path; }
export async function loadAssets(onProgress = () => {}) {
  const mgr = new THREE.LoadingManager();
  mgr.setURLModifier((u) => { const i = u.lastIndexOf('assets/'); if (i < 0) return u; const k = u.slice(i + 7); return (window.__EMBED && window.__EMBED[k]) || u; });
  const gl = new GLTFLoader(mgr);
  const dec = new OfflineAudioContext(2, 1, 44100);
  const tasks = [];
  const add = (fn) => tasks.push(fn);
  CHAR_IDS.forEach((id) => add(async () => { ASSETS.chars[id] = await gl.loadAsync('./assets/models/chars/character-' + id + '.glb'); }));
  PET_IDS.forEach((id) => add(async () => { ASSETS.pets[id] = await gl.loadAsync('./assets/models/pets/animal-' + id + '.glb'); }));
  NATURE_IDS.forEach((id) => add(async () => { ASSETS.nature[id] = await gl.loadAsync('./assets/models/nature/' + id + '.glb'); }));
  const audio = async (path) => { const r = await fetch(assetURL(path)); return await dec.decodeAudioData(await r.arrayBuffer()); };
  SFX_IDS.forEach((id) => add(async () => { ASSETS.sfx[id] = await audio('audio/sfx/' + id + '.ogg'); }));
  for (let i = 0; i <= 16; i++) { const id = 'NES' + String(i).padStart(2, '0'); add(async () => { ASSETS.jingles[id] = await audio('audio/jingles/jingles_' + id + '.ogg'); }); }
  MUSIC_IDS.forEach((id) => { ASSETS.music[id] = assetURL('audio/music/' + id + '.ogg'); });
  if (PACK === 'orig') { // original pack (models + sounds + music); falls back silently to cc0 when missing
    try {
      const man = await (await fetch(origURL('manifest.json'))).json(); const O = { man, monsters: [], pets: {}, dragons: [], eggs: {}, sfx: {}, music: {}, player: null, nest: null, tex: {} };
      const og = new GLTFLoader(); const tl = new THREE.TextureLoader();
      const loadEntry = async (en) => { if (!en || en.missing || !en.file) return null; const gltf = await og.loadAsync(origURL(en.file)); const parts = []; for (const p of en.parts || []) { try { parts.push(await og.loadAsync(origURL(p))); } catch (e) {} }
        if (en.texture && !en.embedded) { if (!O.tex[en.texture]) O.tex[en.texture] = await tl.loadAsync(origURL(en.texture)).then((t) => { t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; return t; }).catch(() => null); }
        return { gltf, parts, en, tex: en.texture ? O.tex[en.texture] : null }; };
      (man.monsters || []).forEach((en, i) => add(async () => { O.monsters[i] = await loadEntry(en); }));
      (man.pets || []).forEach((en) => add(async () => { O.pets[en.zone + '-' + en.egg] = await loadEntry(en); }));
      (man.dragons || []).forEach((en, i) => add(async () => { O.dragons[i] = await loadEntry(en); }));
      (man.eggs || []).forEach((en) => add(async () => { O.eggs[en.zone + '-' + en.egg] = await loadEntry(en); }));
      add(async () => { O.player = await loadEntry(man.characters && man.characters.player); });
      add(async () => { O.nest = await loadEntry(man.props && man.props.nest); });
      O.scenes = { main: [], break: [] }; O.cage = {};
      for (const k of ['main', 'break']) ((man.scenes && man.scenes[k] && man.scenes[k].chunks) || []).forEach((c) => add(async () => { O.scenes[k].push({ c, gltf: await og.loadAsync(origURL(c.file)) }); }));
      ((man.cage && man.cage.chunks) || []).forEach((c) => add(async () => { O.cage[c.name] = { c, gltf: await og.loadAsync(origURL(c.file)) }; }));
      Object.entries(man.sfx || {}).forEach(([id, list]) => add(async () => { O.sfx[id] = []; for (const p of [].concat(list)) { try { const r = await fetch(origURL(p)); O.sfx[id].push(await dec.decodeAudioData(await r.arrayBuffer())); } catch (e) {} } }));
      Object.entries(man.music || {}).forEach(([id, p]) => { O.music[id] = origURL(p); });
      ASSETS.orig = O;
    } catch (e) { console.warn('original asset pack not available', e); ASSETS.origFail = String(e); }
  }
  let done = 0; const total = tasks.length; const fails = [];
  const pool = async () => { while (tasks.length) { const t = tasks.shift(); try { await t(); } catch (e) { fails.push(String(e && e.message || e)); } done++; onProgress(done / total); } };
  await Promise.all([pool(), pool(), pool(), pool(), pool(), pool()]);
  if (ASSETS.orig) Object.assign(ASSETS.music, ASSETS.orig.music);
  ASSETS.ready = true; ASSETS.fails = fails; return ASSETS;
}
