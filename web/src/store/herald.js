// Herald-specific state: initial build, reducer, action creators, persistence.

import { createStore } from './store.js';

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
    categories[cat.id] = { track: first, vol: 0.7, playing: false };
  }

  let state = { libraryId: library.id, master: 0.72, categories, links: seedLinks(library, byCat) };

  // merge saved runtime state
  try {
    const saved = JSON.parse(localStorage.getItem(KEY(library.id)) || 'null');
    if (saved) {
      state = { ...state, master: saved.master ?? state.master };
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

// ---- reducer ----
function withCat(state, catId, patch) {
  return { ...state, categories: { ...state.categories, [catId]: { ...state.categories[catId], ...patch } } };
}

export function reducer(state, a) {
  switch (a.type) {
    case 'SET_MASTER': return { ...state, master: a.vol };
    case 'SET_VOL':    return withCat(state, a.cat, { vol: a.vol });
    case 'TOGGLE':     return withCat(state, a.cat, { playing: !state.categories[a.cat].playing });
    case 'SELECT':     return withCat(state, a.cat, { track: a.file, playing: true });
    case 'ECHO':       return state; // side-effect only, no state change
    case 'SAVE_LINK': {
      const snapshot = {};
      for (const id in state.categories) snapshot[id] = { ...state.categories[id] };
      const link = { id: `link-${Date.now()}`, label: a.label || 'New scene', cool: false, snapshot };
      return { ...state, links: [...state.links, link] };
    }
    case 'RECALL': {
      const link = state.links.find((l) => l.id === a.id);
      if (!link) return state;
      const categories = { ...state.categories };
      for (const id in link.snapshot) {
        if (categories[id]) categories[id] = { ...categories[id], ...link.snapshot[id] };
      }
      return { ...state, categories };
    }
    default: return state;
  }
}

// ---- action creators ----
export const actions = {
  master: (vol) => ({ type: 'SET_MASTER', vol }),
  vol: (cat, vol) => ({ type: 'SET_VOL', cat, vol }),
  toggle: (cat) => ({ type: 'TOGGLE', cat }),
  select: (cat, file) => ({ type: 'SELECT', cat, file }),
  echo: (url, vol = 1) => ({ type: 'ECHO', url, vol }),
  saveLink: (label) => ({ type: 'SAVE_LINK', label }),
  recall: (id) => ({ type: 'RECALL', id }),
};

// ---- persistence: subscribe once, write on change ----
export function attachPersistence(store) {
  return store.subscribe((state) => {
    try {
      localStorage.setItem(KEY(state.libraryId), JSON.stringify({
        master: state.master, categories: state.categories,
      }));
      localStorage.setItem(LINKS_KEY(state.libraryId), JSON.stringify(state.links));
    } catch { /* storage full / private mode — non-fatal */ }
  });
}

export { createStore };
