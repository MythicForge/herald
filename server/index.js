// Herald server — static UI + REST + local audio streaming over the LAN.
// Air-gapped: binds the LAN, talks to no one outside it.

import express from 'express';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { resolve, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { networkInterfaces } from 'node:os';
import {
  listLibraries, getLibrary, scanTracks, resolveAudioPath, exists,
  rawLibrary, writeConfig, mkdirMood, rmdirMood, moveTrack, slug,
} from './scan.js';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const PORT = process.env.PORT || 8080;
const app = express();
app.use(express.json());

const MIME = {
  '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.ogg': 'audio/ogg', '.opus': 'audio/ogg',
  '.flac': 'audio/flac', '.m4a': 'audio/mp4', '.aac': 'audio/aac',
};

const isHexColour = (s) => typeof s === 'string' && /^#[0-9a-fA-F]{6}$/.test(s);

function validateMood(catId, m) {
  if (typeof m !== 'object' || !m) return `Category "${catId}" has a malformed mood.`;
  const allowed = ['id', 'label', 'icon', 'colour'];
  for (const k of Object.keys(m)) if (!allowed.includes(k)) return `Unknown mood field "${k}".`;
  if (typeof m.id !== 'string' || !m.id) return `A mood in "${catId}" needs a string id.`;
  if (typeof m.label !== 'string' || !m.label) return `A mood in "${catId}" needs a string label.`;
  if (m.colour !== undefined && !isHexColour(m.colour)) return `Mood "${m.id}" colour must be a hex like #RRGGBB.`;
  return null;
}

function validateCategory(c) {
  if (typeof c !== 'object' || !c) return 'Category must be an object.';
  const allowed = ['id', 'label', 'folder', 'colour', 'icon', 'behaviour', 'fadeSec', 'moods'];
  for (const k of Object.keys(c)) if (!allowed.includes(k)) return `Unknown category field "${k}".`;
  if (typeof c.id !== 'string' || !c.id) return 'Category id must be a non-empty string.';
  if (typeof c.label !== 'string' || !c.label) return 'Category label must be a non-empty string.';
  if (typeof c.folder !== 'string' || !c.folder) return 'Category folder must be a non-empty string.';
  if (c.colour !== undefined && !isHexColour(c.colour)) return `Category "${c.id}" colour must be a hex like #RRGGBB.`;
  if (c.behaviour !== undefined && !['loop', 'one-shot'].includes(c.behaviour)) return `Category "${c.id}" behaviour must be "loop" or "one-shot".`;
  if (c.moods !== undefined) {
    if (!Array.isArray(c.moods)) return `Category "${c.id}" moods must be an array.`;
    for (const m of c.moods) { const err = validateMood(c.id, m); if (err) return err; }
  }
  return null;
}

function validateLibraryPatch(body) {
  if (typeof body !== 'object' || !body) return 'Body must be an object.';
  const allowed = ['name', 'categories'];
  for (const k of Object.keys(body)) if (!allowed.includes(k)) return `Unknown field "${k}".`;
  if (body.name !== undefined && (typeof body.name !== 'string' || !body.name)) return 'name must be a non-empty string.';
  if (body.categories !== undefined) {
    if (!Array.isArray(body.categories)) return 'categories must be an array.';
    for (const c of body.categories) { const err = validateCategory(c); if (err) return err; }
  }
  return null;
}

// ---- REST ----
app.get('/api/libraries', async (_req, res) => {
  const libs = await listLibraries();
  res.json(libs.map(({ id, name }) => ({ id, name })));
});

app.get('/api/libraries/:id', async (req, res) => {
  const lib = await getLibrary(req.params.id);
  if (!lib) return res.status(404).json({ error: 'No such library.' });
  res.json(lib.config);
});

app.get('/api/libraries/:id/tracks', async (req, res) => {
  const lib = await getLibrary(req.params.id);
  if (!lib) return res.status(404).json({ error: 'No such library.' });
  res.json(await scanTracks(lib));
});

// ---- Toolbox writes (first writes — kept tiny; no upload/delete/rename-audio yet) ----

app.patch('/api/libraries/:id', async (req, res) => {
  const lib = await rawLibrary(req.params.id);
  if (!lib) return res.status(404).json({ error: 'No such library.' });
  const err = validateLibraryPatch(req.body);
  if (err) return res.status(400).json({ error: err });
  await writeConfig(lib, { ...lib.config, ...req.body });
  res.json((await getLibrary(lib.id)).config);
});

app.post('/api/libraries/:id/moods', async (req, res) => {
  const lib = await rawLibrary(req.params.id);
  if (!lib) return res.status(404).json({ error: 'No such library.' });
  const { category, label } = req.body || {};
  if (typeof category !== 'string' || !category) return res.status(400).json({ error: 'category is required.' });
  if (typeof label !== 'string' || !label.trim()) return res.status(400).json({ error: 'label is required.' });
  const cat = lib.config.categories.find((c) => c.id === category);
  if (!cat) return res.status(404).json({ error: `No category "${category}".` });
  const id = slug(label);
  if (!id) return res.status(400).json({ error: 'label must contain at least one letter or number.' });
  if ((cat.moods || []).some((m) => m.id === id)) return res.status(400).json({ error: `Mood "${label}" already exists.` });
  const ok = await mkdirMood(lib, `${cat.folder}/${id}`);
  if (!ok) return res.status(400).json({ error: 'Invalid path.' });
  const moods = [...(cat.moods || []), { id, label, icon: 'disc-3', colour: cat.colour }];
  const categories = lib.config.categories.map((c) => (c.id === category ? { ...c, moods } : c));
  await writeConfig(lib, { ...lib.config, categories });
  res.json((await getLibrary(lib.id)).config);
});

app.delete('/api/libraries/:id/moods/:mood', async (req, res) => {
  const lib = await rawLibrary(req.params.id);
  if (!lib) return res.status(404).json({ error: 'No such library.' });
  const category = req.query.category;
  if (typeof category !== 'string' || !category) return res.status(400).json({ error: 'category query param is required.' });
  const cat = lib.config.categories.find((c) => c.id === category);
  if (!cat) return res.status(404).json({ error: `No category "${category}".` });
  const mood = (cat.moods || []).find((m) => m.id === req.params.mood);
  if (!mood) return res.status(404).json({ error: 'No such mood.' });
  try {
    await rmdirMood(lib, `${cat.folder}/${mood.id}`);
  } catch (e) {
    if (e.code === 'ENOTEMPTY') return res.status(400).json({ error: 'Move or delete every track first.' });
    return res.status(400).json({ error: 'Could not remove that mood folder.' });
  }
  const moods = (cat.moods || []).filter((m) => m.id !== mood.id);
  const categories = lib.config.categories.map((c) => (c.id === category ? { ...c, moods } : c));
  await writeConfig(lib, { ...lib.config, categories });
  res.json((await getLibrary(lib.id)).config);
});

app.post('/api/libraries/:id/tracks/move', async (req, res) => {
  const lib = await rawLibrary(req.params.id);
  if (!lib) return res.status(404).json({ error: 'No such library.' });
  const { from, to } = req.body || {};
  if (typeof from !== 'string' || typeof to !== 'string' || !from || !to) {
    return res.status(400).json({ error: 'from and to are required.' });
  }
  const result = await moveTrack(lib, from, to);
  if (!result.ok) return res.status(400).json({ error: result.error });
  res.json((await getLibrary(lib.id)).config);
});

// ---- Audio streaming with Range support (seeking + looping) ----
app.get('/audio/:id/*', async (req, res) => {
  const lib = await getLibrary(req.params.id);
  if (!lib) return res.status(404).end();

  const rel = decodeURIComponent(req.params[0] || '');
  const full = resolveAudioPath(lib, rel);
  if (!full || !(await exists(full))) return res.status(404).end();

  const { size } = await stat(full);
  const type = MIME[extname(full).toLowerCase()] || 'application/octet-stream';
  const range = req.headers.range;

  if (range) {
    const m = /bytes=(\d*)-(\d*)/.exec(range) || [];
    const start = m[1] ? parseInt(m[1], 10) : 0;
    const end = m[2] ? parseInt(m[2], 10) : size - 1;
    if (start >= size || end >= size) return res.status(416).end();
    res.writeHead(206, {
      'Content-Range': `bytes ${start}-${end}/${size}`,
      'Accept-Ranges': 'bytes',
      'Content-Length': end - start + 1,
      'Content-Type': type,
    });
    return createReadStream(full, { start, end }).pipe(res);
  }

  res.writeHead(200, { 'Content-Length': size, 'Content-Type': type, 'Accept-Ranges': 'bytes' });
  createReadStream(full).pipe(res);
});

// ---- Built UI (prod). In dev, Vite serves the UI and proxies here. ----
const dist = resolve(__dirname, '..', 'web', 'dist');
app.use(express.static(dist));
app.get('*', (_req, res) => res.sendFile(resolve(dist, 'index.html')));

app.listen(PORT, '0.0.0.0', () => {
  const lan = Object.values(networkInterfaces()).flat()
    .find((n) => n && n.family === 'IPv4' && !n.internal);
  console.log(`\n  Herald server lit on port ${PORT}`);
  console.log(`  Player  →  http://localhost:${PORT}`);
  if (lan) console.log(`  Remotes →  http://${lan.address}:${PORT}   (phones/tablets on the LAN)\n`);
});
