// A continuous-layer forge dial: molten volume ring, play/pause core, spectrum,
// mood wheel, and its folder's track list. Volume = heat.
import { useRef, useState } from 'react';
import Spectrum from './Spectrum.jsx';
import TrackList from './TrackList.jsx';
import { MoodIcon } from '../icons.jsx';

const SWEEP = 300;             // degrees of travel
const START = 210;             // 0% position, degrees clockwise from 12 o'clock
const GAP = 360 - SWEEP;
const MAX_CHIPS = 8;           // 8+ moods: cap chips, overflow opens the track list
// mood-icon orbit radius is driven by the CSS var --mood-r so the ring scales responsively

export default function ForgeDial({ category, cat, tracks, onToggle, onVol, onSelect, onSetMood }) {
  const ringRef = useRef(null);
  const [expanded, setExpanded] = useState(false);
  const pct = Math.round(cat.vol * 100);
  const active = tracks.find((t) => t.file === cat.track);
  const idx = tracks.findIndex((t) => t.file === cat.track);
  const stateWord = cat.playing ? 'Playing' : 'Idle';

  // Root-level files form an implicit "General" mood, same rank as any subfolder —
  // it only shows up once it actually has tracks of its own.
  const hasGeneralTracks = tracks.some((t) => (t.mood || 'general') === 'general');
  const moods = hasGeneralTracks
    ? [...(category.moods || []), { id: 'general', label: 'General', icon: 'disc-3', colour: category.colour }]
    : (category.moods || []);
  const hasMoods = moods.length >= 2; // one mood alone is nothing to pick between
  const visibleMoods = hasMoods ? moods.slice(0, MAX_CHIPS) : [];
  const overflowMoods = hasMoods ? moods.slice(MAX_CHIPS) : [];
  const activeMood = moods.find((m) => m.id === cat.mood);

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

  const cls = `board ${cat.playing ? 'playing' : 'idle'}${hasMoods ? ' has-moods' : ''}${activeMood ? ' mood-active' : ''}`;
  const style = { '--pct': pct, '--h': category.colour, '--sweep': SWEEP, '--start': START };
  if (activeMood) style['--mood-glow'] = activeMood.colour;

  return (
    <div className={cls} style={style}>
      <div className="board-row">
        <div className="knobwrap">
          <div
            ref={ringRef} className="ring" role="slider" tabIndex={0}
            aria-label={`${category.label} volume`} aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}
            onPointerDown={down} onPointerMove={move} onPointerUp={up} onKeyDown={key}
          />
          <div className="marker" />

          {hasMoods && (
            <div className="moodring">
              {visibleMoods.map((m, i) => {
                const angle = START + ((i + 0.5) * SWEEP) / (visibleMoods.length + (overflowMoods.length ? 1 : 0));
                const isActive = m.id === cat.mood;
                return (
                  <button
                    key={m.id}
                    className={`moodchip${isActive ? ' active' : ''}`}
                    style={{ '--chip': m.colour, transform: `rotate(${angle}deg) translateY(calc(var(--mood-r) * -1)) rotate(${-angle}deg)` }}
                    onClick={() => onSetMood(m.id)}
                    title={m.label}
                    aria-label={`${isActive ? 'Reroll' : 'Play'} ${m.label} mood`}
                    aria-pressed={isActive}
                  >
                    <MoodIcon name={m.icon} size={22} strokeWidth={2} />
                  </button>
                );
              })}
              {overflowMoods.length > 0 && (
                <button
                  className="moodchip overflow"
                  style={{ transform: `rotate(${START + ((visibleMoods.length + 0.5) * SWEEP) / (visibleMoods.length + 1)}deg) translateY(calc(var(--mood-r) * -1))` }}
                  onClick={() => setExpanded(true)}
                  title={`${overflowMoods.length} more moods — open the track list`}
                  aria-label="More moods"
                >
                  …
                </button>
              )}
            </div>
          )}

          <button className="core" onClick={onToggle} aria-label={`${cat.playing ? 'Pause' : 'Play'} ${category.label}`}>
            {!hasMoods && <span className="state">{stateWord} · {pct}%</span>}
            <span className="glyph">{cat.playing ? <Pause /> : <Play />}</span>
            {!hasMoods && <Spectrum catId={category.id} playing={cat.playing} />}
          </button>
        </div>

        <div className="dmeta">
          <p className="cat">{category.label}{activeMood ? ` · ${activeMood.label}` : ''}</p>
          <p className="title">{active ? active.name : '—'}</p>
          <p className="tnum">
            {tracks.length ? `track ${(idx < 0 ? 0 : idx) + 1} / ${tracks.length}` : 'empty folder'}
            {category.behaviour === 'loop' ? (activeMood ? ' · shuffling' : ' · loop') : ''}
          </p>
          <div className="badges">
            <span className="badge on">Loop</span>
          </div>
          <div className="row">
            <button className="mini" onClick={() => cycle(-1)} aria-label="Previous track">‹</button>
            <button className="mini" onClick={() => cycle(1)} aria-label="Next track">›</button>
          </div>
        </div>
      </div>

      <TrackList
        category={category} tracks={tracks} activeFile={cat.track} onSelect={onSelect}
        moods={moods} expanded={expanded} onToggleExpanded={() => setExpanded((v) => !v)}
      />
    </div>
  );
}

const Play = () => <svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z" /></svg>;
const Pause = () => <svg viewBox="0 0 24 24"><path d="M6 5h4v14H6zM14 5h4v14h-4z" /></svg>;
