// Tiny JSON persistence: one file per name under data/, written atomically and debounced.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const DATA_DIR = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(ROOT, 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });

const docs = new Map();   // name → { value, timer }
const WRITE_MS = 1500;

export function load(name, fallback){
  if (docs.has(name)) return docs.get(name).value;
  let value = fallback;
  try {
    const raw = fs.readFileSync(path.join(DATA_DIR, name + '.json'), 'utf8');
    const v = JSON.parse(raw);
    if (v && typeof v === 'object') value = v;
  } catch (e) {}
  docs.set(name, { value, timer: null });
  return value;
}

function writeNow(name){
  const d = docs.get(name);
  if (!d) return;
  clearTimeout(d.timer); d.timer = null;
  const file = path.join(DATA_DIR, name + '.json'), tmp = file + '.tmp';
  try {
    fs.writeFileSync(tmp, JSON.stringify(d.value));
    fs.renameSync(tmp, file);
  } catch (e) { console.error('[store] write failed', name, e.message); }
}

// mark a document dirty: it goes to disk within WRITE_MS
export function save(name, value){
  let d = docs.get(name);
  if (!d){ d = { value, timer: null }; docs.set(name, d); }
  if (value !== undefined) d.value = value;
  if (!d.timer) d.timer = setTimeout(() => writeNow(name), WRITE_MS);
}

export function flushAll(){ for (const name of docs.keys()) if (docs.get(name).timer) writeNow(name); }
