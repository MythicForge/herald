// The folder contents for one category. Active track glows hot; click to load.
const fmt = (s) => (s == null ? '' : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`);

export default function TrackList({ category, tracks, activeFile, onSelect }) {
  return (
    <div className="tracklist">
      <div className="tl-head">
        <span className="path">{category.folder}/</span>
        <span className="count">{tracks.length} {tracks.length === 1 ? 'track' : 'tracks'}</span>
      </div>
      <div className="tl-rows">
        {tracks.length === 0 && <p className="tl-empty">No files yet — drop audio into this folder.</p>}
        {tracks.map((t) => (
          <button
            key={t.file}
            className={`trk${t.file === activeFile ? ' active' : ''}`}
            onClick={() => onSelect(t.file)}
          >
            <span className="dot" />
            <span className="nm">{t.name}</span>
            <span className="dur">{fmt(t.durationSec)}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
