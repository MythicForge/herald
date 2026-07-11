// Thin fetch wrappers over the server REST surface.

const json = async (r) => {
  if (!r.ok) {
    const body = await r.json().catch(() => null);
    throw new Error(body?.error || `${r.status} ${r.url}`);
  }
  return r.json();
};

export const getLibraries = () => fetch('/api/libraries').then(json);
export const getLibrary = (id) => fetch(`/api/libraries/${encodeURIComponent(id)}`).then(json);
export const getTracks = (id) => fetch(`/api/libraries/${encodeURIComponent(id)}/tracks`).then(json);

// ---- Toolbox writes — every call resolves to the fresh full library config ----
const body = (data) => ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });

export const patchLibrary = (id, patch) =>
  fetch(`/api/libraries/${encodeURIComponent(id)}`, { ...body(patch), method: 'PATCH' }).then(json);

export const createMood = (id, category, label) =>
  fetch(`/api/libraries/${encodeURIComponent(id)}/moods`, body({ category, label })).then(json);

export const deleteMood = (id, moodId, category) =>
  fetch(`/api/libraries/${encodeURIComponent(id)}/moods/${encodeURIComponent(moodId)}?category=${encodeURIComponent(category)}`, { method: 'DELETE' }).then(json);

export const moveTrack = (id, from, to) =>
  fetch(`/api/libraries/${encodeURIComponent(id)}/tracks/move`, body({ from, to })).then(json);

// Build the streaming URL for one track file inside a category folder.
export function trackUrl(libId, category, file) {
  if (!file) return null;
  const rel = `${category.folder}/${file}`.split('/').map(encodeURIComponent).join('/');
  return `/audio/${encodeURIComponent(libId)}/${rel}`;
}
