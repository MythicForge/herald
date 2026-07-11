// A continuous-layer forge dial: molten volume ring, play/pause core, spectrum,
// and its folder's track list. Volume = heat.
import { useRef } from 'react';
import Spectrum from './Spectrum.jsx';
import TrackList from './TrackList.jsx';

const SWEEP = 300;             // degrees of travel
const START = 210;             // 0% position, degrees clockwise from 12 o'clock
const GAP = 360 - SWEEP;

export default function ForgeDial({ category, cat, tracks, ducked, onToggle, onVol, onSelect }) {
  const ringRef = useRef(null);
  const pct = Math.round(cat.vol * 100);
  const active = tracks.find((t) => t.file === cat.track);
  const idx = tracks.findIndex((t) => t.file === cat.track);
  const stateWord = cat.playing ? (ducked ? 'Ducked' : 'Playing') : 'Idle';

  const setFromPointer = (e) => {
    const r = ringRef.current.getBoundingClientRect();
    let deg = Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2)) * 180 / Math.PI + 90;
    if (deg < 0) deg += 360;
    let rel = deg - START;
    if (rel < 0) rel += 360;
    if (rel <= SWEEP) onVol(rel / SWEEP);
    else onVol(rel - SWEEP < GAP / 2 ? 1 : 0); // dragging through the gap pins at the nearer end
  };
  const dragging = useRef(false);
  const down = (e) => { dragging.current = true; ringRef.current.setPointerCapture(e.pointerId); setFromPointer(e); };
  const move = (e) => { if (dragging.current) setFromPointer(e); };
  const up = () => { dragging.current = false; };
  const key = (e) => {
    if (e.key === 'ArrowUp' || e.key === 'ArrowRight') { e.preventDefault(); onVol(Math.min(1, cat.vol + 0.02)); }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') { e.preventDefault(); onVol(Math.max(0, cat.vol - 0.02)); }
  };

  const cycle = (d) => {
    if (!tracks.length) return;
    const next = ((idx < 0 ? 0 : idx) + d + tracks.length) % tracks.length;
    onSelect(tracks[next].file);
  };

  const cls = `board ${cat.playing ? (ducked ? 'ducked playing' : 'playing') : 'idle'}`;
  return (
    <div className={cls} style={{ '--pct': pct, '--h': category.colour, '--sweep': SWEEP, '--start': START }}>
      <div className="board-row">
        <div className="knobwrap">
          <div
            ref={ringRef} className="ring" role="slider" tabIndex={0}
            aria-label={`${category.label} volume`} aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}
            onPointerDown={down} onPointerMove={move} onPointerUp={up} onKeyDown={key}
          />
          <div className="marker" />
          <button className="core" onClick={onToggle} aria-label={`${cat.playing ? 'Pause' : 'Play'} ${category.label}`}>
            <span className="state">{stateWord} · {pct}%</span>
            <span className="glyph">{cat.playing ? <Pause /> : <Play />}</span>
            <Spectrum catId={category.id} playing={cat.playing} />
          </button>
        </div>

        <div className="dmeta">
          <p className="cat">{category.label}</p>
          <p className="title">{active ? active.name : '—'}</p>
          <p className="tnum">
            {tracks.length ? `track ${(idx < 0 ? 0 : idx) + 1} / ${tracks.length}` : 'empty folder'}
            {category.behaviour === 'loop' ? ' · loop' : ''}
          </p>
          <div className="badges">
            <span className="badge on">Loop</span>
            {ducked && <span className="badge duck">Ducked{category.duckDb ? ` ${category.duckDb}dB` : ''}</span>}
          </div>
          <div className="row">
            <button className="mini" onClick={() => cycle(-1)} aria-label="Previous track">‹</button>
            <button className="mini" onClick={() => cycle(1)} aria-label="Next track">›</button>
          </div>
        </div>
      </div>

      <TrackList category={category} tracks={tracks} activeFile={cat.track} onSelect={onSelect} />
    </div>
  );
}

const Play = () => <svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z" /></svg>;
const Pause = () => <svg viewBox="0 0 24 24"><path d="M6 5h4v14H6zM14 5h4v14h-4z" /></svg>;
