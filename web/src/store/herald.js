// Herald-specific state: initial build, reducer, action creators, persistence.

import { createStore } from './store.js';
import { MAX_TRIM_DB } from '../audio/engine.js';

const KEY = (libId) => `herald:state:${libId}`;
const LINKS_KEY = (libId) => `herald:links:${libId}`;

// ---- initial state from library config + track scan (+ any saved overrides) ----
export function buildInitial(library, tracks) {
  const byCat = {};
  for (const t of tracks) (byCat[t.category] ||= []).push(t);

  const categories = {};
  for (const cat of library.categories) {
    if (cat.behaviour !== 'loop') continue;
    const first = byCat[cat.id]?.[0]?.file ?? null;
    // trim: fixed dB offset on top of the fader, for matching quiet source material
    // against loud material. Manual only — the engine never moves it on its own.
    // A library can ship its own starting fader/trim per category (e.g. ambience beds
    // mastered quieter than the music folder) — the GM can still move both at runtime.
    categories[cat.id] = {
      track: first, vol: cat.defaultVol ?? 0.7, trim: cat.trim ?? 0,
      playing: false, mood: null, advance: false, played: [],
    };
  }

  let state = { libraryId: library.id, master: 0.72, transport: true, categories, links: seedLinks(library, byCat) };

  // merge saved runtime state
  try {
    const saved = JSON.parse(localStorage.getItem(KEY(library.id)) || 'null');
    if (saved) {
      state = { ...state, master: saved.master ?? state.master, transport: saved.transport ?? state.transport };
      for (const id in state.categories) {
        if (saved.categories?.[id]) {
          state.categories[id] = { ...state.categories[id], ...saved.categories[id] };
        }
      }
    }
    const savedLinks = JSON.parse(localStorage.getItem(LINKS_KEY(library.id)) || 'null');
    if (savedLinks) state.links = savedLinks;
  } catch { /* ignore corrupt storage */ }

  return { state, tracksByCat: byCat };
}

// Resolve library.json stateLinks (which reference track *names*) to file names.
function seedLinks(library, byCat) {
  return (library.stateLinks || []).map((l) => {
    const snapshot = {};
    for (const catId in l.snapshot) {
      const want = l.snapshot[catId];
      const hit = byCat[catId]?.find((t) => t.name === want.track || t.file === want.track);
      if (hit) snapshot[catId] = { track: hit.file, vol: want.vol, playing: want.playing };
    }
    return { id: l.id, label: l.label, cool: !!l.cool, snapshot };
  });
}

// Random-pick a track from one mood's pool, excluding the current track and anything
// already played this shuffle cycle. When the pool is exhausted, reshuffle (still
// avoiding an immediate repeat of the current track). Returns null if the mood has no
// tracks at all. The random pick lives here, in the action creator, so the reducer
// stays a pure function of (state, action) — Heat 2's server can roll the same way.
function pickFromMood(tracksByCat, catId, moodId, played, currentFile) {
  const pool = (tracksByCat[catId] || []).filter((t) => (t.mood || 'general') === moodId);
  if (!pool.length) return null;
  let available = pool.filter((t) => !played.includes(t.file) && t.file !== currentFile);
  let nextPlayed = played;
  if (!available.length) {
    available = pool.filter((t) => t.file !== currentFile);
    if (!available.length) available = pool; // only one track total in this mood
    nextPlayed = [];
  }
  const pick = available[Math.floor(Math.random() * available.length)];
  return { file: pick.file, played: [...nextPlayed, pick.file] };
}

// ---- reducer ----
function withCat(state, catId, patch) {
  return { ...state, categories: { ...state.categories, [catId]: { ...state.categories[catId], ...patch } } };
}

export function reducer(state, a) {
  switch (a.type) {
    case 'SET_MASTER': return { ...state, master: a.vol };
    case 'SET_TRANSPORT': return { ...state, transport: a.playing };
    case 'SET_VOL':    return withCat(state, a.cat, { vol: a.vol });
    case 'SET_TRIM':   return withCat(state, a.cat, { trim: a.db });
    case 'TOGGLE':     return withCat(state, a.cat, { playing: !state.categories[a.cat].playing });
    case 'SELECT':     return withCat(state, a.cat, { track: a.file, playing: true, mood: null, advance: false });
    case 'SET_MOOD':   return withCat(state, a.cat, { mood: a.mood, track: a.file, playing: true, advance: true, played: a.played });
    case 'SET_ADVANCE':return withCat(state, a.cat, { advance: a.on });
    case 'TRACK_ENDED':return withCat(state, a.cat, { track: a.file, playing: true, played: a.played });
    case 'ECHO':       return state; // side-effect only, no state change
    case 'SAVE_LINK': {
      const snapshot = {};
      for (const id in state.categories) snapshot[id] = { ...state.categories[id] };
      const link = { id: `link-${Date.now()}`, label: a.label || 'New scene', cool: false, snapshot };
      return { ...state, links: [...state.links, link] };
    }
    case 'IMPORT_LINKS': {
      // Merge imported scenes: same id replaces, new id appends. Lets a user re-import
      // an updated file without duplicating, and move scenes between devices safely.
      const byId = new Map(state.links.map((l) => [l.id, l]));
      for (const l of a.links) byId.set(l.id, l);
      return { ...state, links: [...byId.values()] };
    }
    case 'RECALL': {
      const link = state.links.find((l) => l.id === a.id);
      if (!link) return state;
      const categories = { ...state.categories };
      for (const id in link.snapshot) {
        // Legacy scenes saved before per-category advance lack the field → default OFF (loop).
        // Legacy scenes also predate per-category trim → default 0 dB.
        if (categories[id]) categories[id] = {
          ...categories[id], ...link.snapshot[id],
          advance: link.snapshot[id].advance ?? false,
          trim: link.snapshot[id].trim ?? 0,
        };
      }
      return { ...state, categories };
    }
    default: return state;
  }
}

// ---- action creators ----
export const actions = {
  master: (vol) => ({ type: 'SET_MASTER', vol }),
  transport: (playing) => ({ type: 'SET_TRANSPORT', playing }),
  vol: (cat, vol) => ({ type: 'SET_VOL', cat, vol }),
  trim: (cat, db) => ({ type: 'SET_TRIM', cat, db: Math.max(-MAX_TRIM_DB, Math.min(MAX_TRIM_DB, db)) }),
  toggle: (cat) => ({ type: 'TOGGLE', cat }),
  select: (cat, file) => ({ type: 'SELECT', cat, file }),
  setAdvance: (cat, on) => ({ type: 'SET_ADVANCE', cat, on }),
  echo: (url, vol = 1) => ({ type: 'ECHO', url, vol }),
  saveLink: (label) => ({ type: 'SAVE_LINK', label }),
  recall: (id) => ({ type: 'RECALL', id }),
  importLinks: (links) => ({ type: 'IMPORT_LINKS', links }),
  // Tapping a mood chip: picks a random track from that mood (or re-rolls if it's
  // already active). No-op if the mood turns out to have no tracks.
  setMood: (cat, moodId, tracksByCat, currentTrack, played) => {
    const pick = pickFromMood(tracksByCat, cat, moodId, played, currentTrack);
    if (!pick) return { type: 'NOOP' };
    return { type: 'SET_MOOD', cat, mood: moodId, file: pick.file, played: pick.played };
  },
  // Fired by the engine's end-of-track watcher whenever a category is advancing. With an
  // active mood the pool is that mood; a manually-picked track (mood: null) advances within
  // its own mood tag instead. Loop mode (advance off) never reaches here — the engine loops
  // those natively. `moodId` is the already-resolved pool the caller wants to shuffle.
  trackEnded: (cat, moodId, tracksByCat, currentTrack, played) => {
    if (!moodId) return { type: 'NOOP' };
    const pick = pickFromMood(tracksByCat, cat, moodId, played, currentTrack);
    if (!pick) return { type: 'NOOP' };
    return { type: 'TRACK_ENDED', cat, file: pick.file, played: pick.played };
  },
};

// ---- persistence: subscribe once, write on change ----
export function attachPersistence(store) {
  return store.subscribe((state) => {
    try {
      localStorage.setItem(KEY(state.libraryId), JSON.stringify({
        master: state.master, transport: state.transport, categories: state.categories,
      }));
      localStorage.setItem(LINKS_KEY(state.libraryId), JSON.stringify(state.links));
    } catch { /* storage full / private mode — non-fatal */ }
  });
}

export { createStore };
