// The folder contents for one category. Active track glows hot; click to load.
// Collapsed by default — the wheel is primary, this is the manual fallback. Grouped by
// mood once a category has more than the implicit General.
const fmt = (s) => (s == null ? '' : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`);

// Split a leading series/track number ("17 The Great Rift") so the prefix can be dimmed
// and the core title emphasised. No leading number → the whole name is the core.
function splitName(name) {
  const m = /^(\d+[\s.\-–—)]*)(.+)$/.exec(name);
  return m ? { pfx: m[1], core: m[2] } : { pfx: '', core: name };
}

export default function TrackList({ category, tracks, activeFile, onSelect, moods = [], expanded, onToggleExpanded }) {
  const grouped = moods.length >= 2;
  const groups = grouped ? groupByMood(tracks, moods) : [{ label: null, tracks }];

  return (
    <div className="tracklist">
      <button className="tl-head" onClick={onToggleExpanded} aria-expanded={expanded} aria-label="Toggle track list">
        <span className="path" aria-hidden="true">{expanded ? '▾' : '▸'}</span>
        <span className="count">{tracks.length} {tracks.length === 1 ? 'track' : 'tracks'}</span>
      </button>
      {expanded && (
        <div className="tl-rows">
          {tracks.length === 0 && <p className="tl-empty">No files yet — drop audio into this folder.</p>}
          {groups.map((g) => (
            <div key={g.label ?? 'flat'}>
              {g.label && <p className="tl-group">{g.label}</p>}
              {g.tracks.map((t) => (
                <button
                  key={t.file}
                  className={`trk${t.file === activeFile ? ' active' : ''}`}
                  onClick={() => onSelect(t.file)}
                >
                  <span className="dot" />
                  <span className="nm">
                    {(() => { const { pfx, core } = splitName(t.name); return (<>
                      {pfx && <span className="pfx">{pfx}</span>}<span className="core">{core}</span>
                    </>); })()}
                  </span>
                  <span className="dur">{fmt(t.durationSec)}</span>
                </button>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function groupByMood(tracks, moods) {
  const byId = new Map(moods.map((m) => [m.id, m.label]));
  const order = [...moods.map((m) => m.id)];
  const out = order.map((id) => ({ label: byId.get(id), tracks: tracks.filter((t) => (t.mood || 'general') === id) }))
    .filter((g) => g.tracks.length);
  const known = new Set(order);
  const rest = tracks.filter((t) => !known.has(t.mood || 'general'));
  if (rest.length) out.push({ label: 'General', tracks: rest });
  return out;
}
