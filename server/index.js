// Herald server — static UI + REST + local audio streaming over the LAN.
// Air-gapped: binds the LAN, talks to no one outside it.

import express from 'express';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { resolve, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { networkInterfaces } from 'node:os';
import { listLibraries, getLibrary, scanTracks, resolveAudioPath, exists } from './scan.js';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const PORT = process.env.PORT || 8080;
const app = express();

const MIME = {
  '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.ogg': 'audio/ogg', '.opus': 'audio/ogg',
  '.flac': 'audio/flac', '.m4a': 'audio/mp4', '.aac': 'audio/aac',
};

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
