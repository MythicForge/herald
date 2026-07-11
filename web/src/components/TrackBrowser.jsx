// Unified, searchable track browser. One panel across every loop category — the fix for
// the tiny per-dial lists being unusable to search. Each row still "belongs" to its dial:
// clicking loads the track into its own category (onSelect(catId, file)), exactly as the
// dial's own list would. Live query filters by name (and mood/tag name) across all
// categories; the tag chips filter to one or more moods at a glance.
import { useEffect, useMemo, useRef, useState } from 'react';
import { MoodIcon } from '../icons.jsx';

const fmt = (s) => (s == null ? '' : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`);

function splitName(name) {
  const m = /^(\d+[\s.\-–—)]*)(.+)$/.exec(name);
  return m ? { pfx: m[1], core: m[2] } : { pfx: '', core: name };
}

// Collect every mood used across the loop categories into de-duped tag meta (id → label/
// icon/colour), plus an implicit "General" for root-level files. Preserves category order.
function collectTags(loopCats, tracksByCat) {
  const meta = new Map();
  let hasGeneral = false;
  for (const cat of loopCats) {
    for (const m of cat.moods || []) if (!meta.has(m.id)) meta.set(m.id, { id: m.id, label: m.label, icon: m.icon, colour: m.colour });
    if ((tracksByCat[cat.id] || []).some((t) => (t.mood || 'general') === 'general')) hasGeneral = true;
  }
  const tags = [...meta.values()];
  if (hasGeneral) tags.push({ id: 'general', label: 'General', icon: 'disc-3', colour: 'var(--accent)' });
  return tags;
}

export default function TrackBrowser({ loopCats, tracksByCat, activeByCat, onSelect, onClose }) {
  const [q, setQ] = useState('');
  const [tags, setTags] = useState(() => new Set()); // selected mood ids (OR filter); empty = all
  const inputRef = useRef(null);

  useEffect(() => { inputRef.current?.focus(); }, []);
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const allTags = useMemo(() => collectTags(loopCats, tracksByCat), [loopCats, tracksByCat]);
  const tagLabel = useMemo(() => new Map(allTags.map((t) => [t.id, t.label.toLowerCase()])), [allTags]);

  const needle = q.trim().toLowerCase();
  const groups = useMemo(() => loopCats.map((cat) => {
    const all = tracksByCat[cat.id] || [];
    const tracks = all.filter((t) => {
      const mood = t.mood || 'general';
      if (tags.size && !tags.has(mood)) return false;
      if (!needle) return true;
      return t.name.toLowerCase().includes(needle) || (tagLabel.get(mood) || '').includes(needle);
    });
    return { cat, tracks };
  }), [loopCats, tracksByCat, needle, tags, tagLabel]);

  const total = groups.reduce((n, g) => n + g.tracks.length, 0);
  const visible = groups.filter((g) => g.tracks.length);
  const filtering = needle || tags.size;

  const toggleTag = (id) => setTags((prev) => {
    const next = new Set(prev);
    next.has(id) ? next.delete(id) : next.add(id);
    return next;
  });

  return (
    <div className="tb-overlay browse-overlay" onPointerDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="browse-panel" role="dialog" aria-label="Track browser">
        <div className="browse-head">
          <div className="browse-search">
            <span className="browse-ico" aria-hidden="true">⌕</span>
            <input
              ref={inputRef} type="search" value={q} onChange={(e) => setQ(e.target.value)}
              placeholder="Search name or tag…" aria-label="Search tracks"
            />
            {q && <button className="browse-clear" onClick={() => setQ('')} aria-label="Clear search">×</button>}
          </div>
          <button className="browse-close" onClick={onClose} aria-label="Close">✕</button>
        </div>

        {allTags.length > 0 && (
          <div className="browse-tags" role="group" aria-label="Filter by tag">
            <button
              className={`tagchip all${tags.size === 0 ? ' on' : ''}`}
              onClick={() => setTags(new Set())} aria-pressed={tags.size === 0}
            >All</button>
            {allTags.map((t) => {
              const on = tags.has(t.id);
              return (
                <button
                  key={t.id} className={`tagchip${on ? ' on' : ''}`} style={{ '--seg': t.colour || 'var(--accent)' }}
                  onClick={() => toggleTag(t.id)} aria-pressed={on}
                >
                  <MoodIcon name={t.icon} size={14} strokeWidth={2} />
                  {t.label}
                </button>
              );
            })}
          </div>
        )}

        <div className="browse-body">
          {filtering && <p className="browse-count">{total} {total === 1 ? 'match' : 'matches'}</p>}
          {visible.length === 0 && <p className="browse-empty">No tracks match{needle ? ` “${q}”` : ' those tags'}.</p>}
          {visible.map(({ cat, tracks }) => (
            <section key={cat.id} className="browse-cat">
              <header className="browse-cat-head">
                <span className="browse-cat-name" style={{ '--seg': cat.colour || 'var(--accent)' }}>{cat.label}</span>
                <span className="browse-cat-count">{tracks.length}</span>
              </header>
              <div className="browse-rows">
                {tracks.map((t) => {
                  const on = t.file === activeByCat[cat.id];
                  const { pfx, core } = splitName(t.name);
                  const tag = allTags.find((x) => x.id === (t.mood || 'general'));
                  return (
                    <button
                      key={t.file} className={`trk${on ? ' active' : ''}`}
                      onClick={() => onSelect(cat.id, t.file)}
                    >
                      <span className="dot" />
                      <span className="nm">{pfx && <span className="pfx">{pfx}</span>}<span className="core">{core}</span></span>
                      {tag && <span className="trk-tag" style={{ '--seg': tag.colour || 'var(--accent)' }}>{tag.label}</span>}
                      <span className="dur">{fmt(t.durationSec)}</span>
                    </button>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
