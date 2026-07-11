// Walk libraries/ on disk → structured Library + Track data.
// No database: the filesystem IS the database.

import { readdir, readFile, writeFile, rename, mkdir, rmdir, stat } from 'node:fs/promises';
import { join, extname, basename, dirname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { AUDIO_EXT } from '../shared/types.js';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
export const LIBRARIES_DIR = resolve(__dirname, '..', 'libraries');

// music-metadata is optional; degrade to null duration if absent.
let parseFile = null;
try { ({ parseFile } = await import('music-metadata')); } catch { /* no durations */ }

const isAudio = (f) => AUDIO_EXT.includes(extname(f).toLowerCase());
export const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

async function dirs(path) {
  try {
    const entries = await readdir(path, { withFileTypes: true });
    return entries.filter((e) => e.isDirectory()).map((e) => e.name);
  } catch { return []; }
}

// Index every library folder → { id, name, folder, library.json }.
export async function listLibraries() {
  const out = [];
  for (const folder of await dirs(LIBRARIES_DIR)) {
    const jsonPath = join(LIBRARIES_DIR, folder, 'library.json');
    let cfg;
    try { cfg = JSON.parse(await readFile(jsonPath, 'utf8')); }
    catch { continue; } // a folder without library.json isn't a library
    const id = cfg.id || slug(folder);
    out.push({ id, name: cfg.name || folder, folder, config: { ...cfg, id } });
  }
  return out;
}

// One category's folder, discovered moods merged with library.json's — config order
// first, discovered-only folders appended with defaults. The client renders this list
// as-is; it never derives moods itself.
export async function mergedMoods(root, cat) {
  const configured = cat.moods || [];
  const discovered = await dirs(join(root, cat.folder));
  const known = new Set(configured.map((m) => m.id));
  const extra = discovered
    .filter((name) => !known.has(slug(name)))
    .map((name) => ({ id: slug(name), label: name, icon: 'disc-3', colour: cat.colour }));
  return [...configured, ...extra];
}

// Raw (un-merged) library lookup — writes read/modify this, never the discovered-mood
// merge that getLibrary() produces for the client.
export async function rawLibrary(id) {
  return (await listLibraries()).find((l) => l.id === id) || null;
}

// Atomic: write to a temp file, then rename over the target.
export async function writeConfig(lib, cfg) {
  const path = join(LIBRARIES_DIR, lib.folder, 'library.json');
  await writeFile(`${path}.tmp`, JSON.stringify(cfg, null, 2));
  await rename(`${path}.tmp`, path);
}

export async function mkdirMood(lib, relDir) {
  const full = resolveAudioPath(lib, relDir);
  if (!full) return false;
  await mkdir(full, { recursive: true });
  return true;
}

// Refuses to remove a non-empty folder (rmdir throws ENOTEMPTY — caller reports it).
export async function rmdirMood(lib, relDir) {
  const full = resolveAudioPath(lib, relDir);
  if (!full) return false;
  await rmdir(full);
  return true;
}

// Renames a file within the library, refusing escapes and overwrites.
export async function moveTrack(lib, fromRel, toRel) {
  const from = resolveAudioPath(lib, fromRel);
  const to = resolveAudioPath(lib, toRel);
  if (!from || !to) return { ok: false, error: 'Path escapes the library.' };
  if (!(await exists(from))) return { ok: false, error: 'Source track not found.' };
  if (await exists(to)) return { ok: false, error: 'A track with that name already exists there.' };
  await mkdir(dirname(to), { recursive: true });
  await rename(from, to);
  return { ok: true };
}

export async function getLibrary(id) {
  const lib = (await listLibraries()).find((l) => l.id === id) || null;
  if (!lib) return null;
  const root = join(LIBRARIES_DIR, lib.folder);
  const categories = await Promise.all((lib.config.categories || []).map(async (cat) => {
    if (cat.behaviour !== 'loop') return cat;
    return { ...cat, moods: await mergedMoods(root, cat) };
  }));
  return { ...lib, config: { ...lib.config, categories } };
}

// Scan every category folder, one level deep, → flat list of tracks.
// Root-level files form the implicit "general" mood; each subfolder is its own mood.
export async function scanTracks(lib) {
  const root = join(LIBRARIES_DIR, lib.folder);
  const tracks = [];
  for (const cat of lib.config.categories || []) {
    const catDir = join(root, cat.folder);
    tracks.push(...await scanCategoryDir(catDir, cat.id, 'general', ''));
    for (const moodDir of await dirs(catDir)) {
      tracks.push(...await scanCategoryDir(join(catDir, moodDir), cat.id, slug(moodDir), moodDir));
    }
  }
  return tracks;
}

async function scanCategoryDir(dir, categoryId, mood, prefix) {
  let files = [];
  try { files = (await readdir(dir)).filter(isAudio); } catch { /* empty/missing */ }
  const out = [];
  for (const file of files.sort((a, b) => a.localeCompare(b))) {
    let durationSec = null;
    if (parseFile) {
      try {
        const m = await parseFile(join(dir, file), { duration: true });
        durationSec = m.format.duration ? Math.round(m.format.duration) : null;
      } catch { /* keep null */ }
    }
    const relFile = prefix ? `${prefix}/${file}` : file;
    out.push({ name: basename(file, extname(file)), file: relFile, category: categoryId, mood, durationSec });
  }
  return out;
}

// Resolve a request path under a library, refusing anything that escapes it.
export function resolveAudioPath(lib, relPath) {
  const root = resolve(LIBRARIES_DIR, lib.folder);
  const full = resolve(root, relPath);
  if (full !== root && !full.startsWith(root + sep)) return null; // no ../ escape
  return full;
}

export async function exists(path) {
  try { await stat(path); return true; } catch { return false; }
}
