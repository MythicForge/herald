// Walk libraries/ on disk → structured Library + Track data.
// No database: the filesystem IS the database.

import { readdir, readFile, stat } from 'node:fs/promises';
import { join, extname, basename, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { AUDIO_EXT } from '../shared/types.js';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
export const LIBRARIES_DIR = resolve(__dirname, '..', 'libraries');

// music-metadata is optional; degrade to null duration if absent.
let parseFile = null;
try { ({ parseFile } = await import('music-metadata')); } catch { /* no durations */ }

const isAudio = (f) => AUDIO_EXT.includes(extname(f).toLowerCase());
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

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

export async function getLibrary(id) {
  return (await listLibraries()).find((l) => l.id === id) || null;
}

// Scan every category folder → flat list of tracks.
export async function scanTracks(lib) {
  const root = join(LIBRARIES_DIR, lib.folder);
  const tracks = [];
  for (const cat of lib.config.categories || []) {
    const catDir = join(root, cat.folder);
    let files = [];
    try { files = (await readdir(catDir)).filter(isAudio); } catch { /* empty/missing */ }
    for (const file of files.sort((a, b) => a.localeCompare(b))) {
      let durationSec = null;
      if (parseFile) {
        try {
          const m = await parseFile(join(catDir, file), { duration: true });
          durationSec = m.format.duration ? Math.round(m.format.duration) : null;
        } catch { /* keep null */ }
      }
      tracks.push({ name: basename(file, extname(file)), file, category: cat.id, durationSec });
    }
  }
  return tracks;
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
