// Thin fetch wrappers over the server REST surface.

const json = (r) => { if (!r.ok) throw new Error(`${r.status} ${r.url}`); return r.json(); };

export const getLibraries = () => fetch('/api/libraries').then(json);
export const getLibrary = (id) => fetch(`/api/libraries/${encodeURIComponent(id)}`).then(json);
export const getTracks = (id) => fetch(`/api/libraries/${encodeURIComponent(id)}/tracks`).then(json);

// Build the streaming URL for one track file inside a category folder.
export function trackUrl(libId, category, file) {
  if (!file) return null;
  const rel = `${category.folder}/${file}`.split('/').map(encodeURIComponent).join('/');
  return `/audio/${encodeURIComponent(libId)}/${rel}`;
}
