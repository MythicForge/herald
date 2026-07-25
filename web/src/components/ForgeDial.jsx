// Flat instrument dial per design-edit.md: an outer 300° volume arc, an inner segmented
// mood ring, an empty center. Volume = heat — the fill arc breathes when a board plays.
import { useCallback, useRef, useState } from 'react';
import Spectrum from './Spectrum.jsx';
import TrackList from './TrackList.jsx';
import Meter, { fmtDb } from './Meter.jsx';
import { MoodIcon } from '../icons.jsx';
import { getAnalyser, MAX_TRIM_DB } from '../audio/engine.js';

const SIZE = 280, C = SIZE / 2;      // viewBox + center
const R_VOL = 130;                   // outer volume ring radius
const R_CAT = 104;                   // inner category ring radius
const ICON_R = 19;                   // mood badge radius
const ARC_SPAN = 300;                // degrees of volume travel
const ARC_START = -240;              // 0% angle (leaves a 60° gap at the bottom)
const SEG_GAP = 8;                   // gap between category segments, degrees
const MAX_CHIPS = 8;                 // 8+ moods: cap badges, overflow opens the track list
const HEAT = ['--e0', '--e1', '--e2', '--e3']; // discrete heat ramp, flat per quartile

const rad = (d) => (d * Math.PI) / 180;
const polar = (r, deg) => ({ x: C + r * Math.cos(rad(deg)), y: C + r * Math.sin(rad(deg)) });
const arc = (r, a0, a1) => {
  const p0 = polar(r, a0), p1 = polar(r, a1);
  const large = a1 - a0 > 180 ? 1 : 0;
  return `M ${p0.x} ${p0.y} A ${r} ${r} 0 ${large} 1 ${p1.x} ${p1.y}`;
};

export default function ForgeDial({ category, cat, tracks, onToggle, onVol, onTrim, onSelect, onSetMood, onToggleAdvance }) {
  const svgRef = useRef(null);
  const [expanded, setExpanded] = useState(false);
  const pct = Math.round(cat.vol * 100);
  const trim = cat.trim ?? 0;

  // Live dB readout is written straight to the DOM: it changes every frame and must not
  // drag the whole dial through a re-render 60 times a second.
  const dbRef = useRef(null);
  const shownDb = useRef(null);
  const getNode = useCallback(() => getAnalyser(category.id), [category.id]);
  const onLevel = useCallback(({ rmsDb, clipping }) => {
    const txt = clipping ? 'CLIP' : `${fmtDb(rmsDb)} dB`;
    if (txt !== shownDb.current && dbRef.current) { shownDb.current = txt; dbRef.current.textContent = txt; }
    dbRef.current?.classList.toggle('clip', !!clipping);
  }, []);
  const active = tracks.find((t) => t.file === cat.track);
  const idx = tracks.findIndex((t) => t.file === cat.track);

  // Root-level files form an implicit "General" mood, same rank as any subfolder.
  const hasGeneralTracks = tracks.some((t) => (t.mood || 'general') === 'general');
  const moods = hasGeneralTracks
    ? [...(category.moods || []), { id: 'general', label: 'General', icon: 'disc-3', colour: category.colour }]
    : (category.moods || []);
  const hasMoods = moods.length >= 2;
  const visibleMoods = hasMoods ? moods.slice(0, MAX_CHIPS) : [];
  const overflowMoods = hasMoods ? moods.slice(MAX_CHIPS) : [];
  const activeMood = moods.find((m) => m.id === cat.mood);

  // Volume arc geometry + heat colour for this fill level.
  const volAngle = ARC_START + cat.vol * ARC_SPAN;
  const handle = polar(R_VOL, volAngle);
  const step = Math.min(3, Math.max(0, Math.floor(cat.vol * 4)));
  const heat = activeMood ? activeMood.colour : `var(${HEAT[step]})`;
  const heatHot = activeMood
    ? `color-mix(in srgb, ${activeMood.colour} 70%, white)`
    : `var(${HEAT[Math.min(3, step + 1)]})`;

  // Inner ring slots: one per visible mood, plus an overflow slot if any spill over.
  const slots = [...visibleMoods];
  if (overflowMoods.length) slots.push({ overflow: true });
  const n = slots.length;

  const setFromPointer = (e) => {
    const rect = svgRef.current.getBoundingClientRect();
    const scale = SIZE / rect.width;
    const mx = (e.clientX - rect.left) * scale - C;
    const my = (e.clientY - rect.top) * scale - C;
    let rel = (Math.atan2(my, mx) * 180) / Math.PI - ARC_START;
    while (rel < 0) rel += 360;
    while (rel > 360) rel -= 360;
    if (rel > ARC_SPAN) rel = rel - ARC_SPAN < (360 - ARC_SPAN) / 2 ? ARC_SPAN : 0; // through the gap → nearer end
    onVol(rel / ARC_SPAN);
  };
  const dragging = useRef(false);
  const down = (e) => { dragging.current = true; e.currentTarget.setPointerCapture(e.pointerId); setFromPointer(e); };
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
  const style = { '--dial': 'min(340px,80vw)', '--heat': heat, '--heat-hot': heatHot };
  if (activeMood) style['--mood-glow'] = activeMood.colour;

  return (
    <div className={cls} style={style}>
      <div className="board-row">
        <div className="dialwrap">
          <svg ref={svgRef} className="dial" viewBox={`0 0 ${SIZE} ${SIZE}`} aria-hidden="true">
            {/* outer volume ring */}
            <path className="dial-track" d={arc(R_VOL, ARC_START, ARC_START + ARC_SPAN)} />
            {cat.vol > 0.001 && <path className="dial-fill" d={arc(R_VOL, ARC_START, volAngle)} />}
            {/* wide transparent hit target carries the slider role, drag + keyboard */}
            <path
              className="dial-hit" d={arc(R_VOL, ARC_START, ARC_START + ARC_SPAN)}
              role="slider" tabIndex={0} aria-label={`${category.label} volume`}
              aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}
              onPointerDown={down} onPointerMove={move} onPointerUp={up} onKeyDown={key}
            />
            <circle className="dial-handle" cx={handle.x} cy={handle.y} r={6}
              onPointerDown={down} onPointerMove={move} onPointerUp={up} />

            {/* inner category ring: segment + icon badge per mood */}
            {hasMoods && slots.map((m, i) => {
              const a0 = (i * 360) / n - 90 + SEG_GAP / 2;
              const a1 = ((i + 1) * 360) / n - 90 - SEG_GAP / 2;
              const mid = (i + 0.5) * (360 / n) - 90;
              const p = polar(R_CAT, mid);
              if (m.overflow) {
                return (
                  <g key="overflow" className="cat-badge" role="button" tabIndex={0}
                    aria-label={`${overflowMoods.length} more moods`}
                    onClick={() => setExpanded(true)}
                    onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setExpanded(true); } }}>
                    <path className="cat-seg" d={arc(R_CAT, a0, a1)} />
                    <circle cx={p.x} cy={p.y} r={ICON_R} />
                    <text x={p.x} y={p.y + 6} textAnchor="middle"
                      style={{ fill: 'var(--faint)', fontSize: 18, fontFamily: 'var(--fm)' }}>…</text>
                  </g>
                );
              }
              const on = m.id === cat.mood;
              return (
                <g key={m.id} className={`cat-badge${on ? ' on' : ''}`} style={{ '--seg': m.colour }}
                  role="button" tabIndex={0} aria-pressed={on}
                  aria-label={`${on ? 'Reroll' : 'Play'} ${m.label} mood`}
                  onClick={() => onSetMood(m.id)}
                  onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSetMood(m.id); } }}>
                  <path className={`cat-seg${on ? ' on' : ''}`} d={arc(R_CAT, a0, a1)} />
                  <circle cx={p.x} cy={p.y} r={ICON_R} />
                  <foreignObject x={p.x - 12} y={p.y - 12} width={24} height={24}>
                    <div className="bi" style={{ width: 24, height: 24, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <MoodIcon name={m.icon} size={20} strokeWidth={2} />
                    </div>
                  </foreignObject>
                </g>
              );
            })}
          </svg>

          {/* center window: the fader position in plain numbers, plus a spectrum in
              manual mode (mood mode keeps the ring's icons as the busy element) */}
          <div className="dial-center">
            <span className="dial-pct">{pct}<i>%</i></span>
            {trim !== 0 && <span className="dial-trim">{trim > 0 ? '+' : ''}{trim} dB trim</span>}
            {!hasMoods && <Spectrum catId={category.id} playing={cat.playing} />}
          </div>
        </div>

        <div className="dmeta">
          <p className="cat">{category.label}{activeMood ? ` · ${activeMood.label}` : ''}</p>
          <p className="title">{active ? active.name : '—'}</p>
          <p className="tnum">
            {tracks.length ? `track ${(idx < 0 ? 0 : idx) + 1} / ${tracks.length}` : 'empty folder'}
            {category.behaviour === 'loop' ? (cat.advance ? (activeMood ? ' · shuffling' : ' · advancing') : ' · loop') : ''}
          </p>
          {/* what this layer is actually putting into the mix, next to what it was asked for */}
          <div className="lvlrow">
            <Meter getNode={getNode} onLevel={onLevel} width={168} height={10}
              label={`${category.label} output level`} />
            <span className="lvldb" ref={dbRef}>−∞ dB</span>
          </div>

          <div className="badges">
            <div className="trim" role="group" aria-label={`${category.label} trim`}>
              {/* shift-click steps 3 dB — the full ±24 dB range is a long walk at 1 dB */}
              <button type="button" className="trimbtn" aria-label="Trim down 1 dB"
                onClick={(e) => onTrim(trim - (e.shiftKey ? 3 : 1))} disabled={trim <= -MAX_TRIM_DB}>−</button>
              <button
                type="button" className={`trimval${trim !== 0 ? ' on' : ''}`}
                onClick={() => onTrim(0)}
                title="Trim — fixed dB offset on top of the fader, for matching a quiet layer to a loud one. Click to reset; shift-click the arrows for 3 dB steps."
                aria-label={`Trim ${trim} dB, click to reset`}
              >
                {trim > 0 ? '+' : ''}{trim} dB
              </button>
              <button type="button" className="trimbtn" aria-label="Trim up 1 dB"
                onClick={(e) => onTrim(trim + (e.shiftKey ? 3 : 1))} disabled={trim >= MAX_TRIM_DB}>+</button>
            </div>
            <button
              type="button"
              className={`badge toggle${cat.advance ? ' on' : ''}`}
              onClick={onToggleAdvance}
              aria-pressed={cat.advance}
              aria-label={cat.advance ? 'Advancing to next track — click to loop this track' : 'Looping this track — click to advance to next'}
              title={cat.advance ? 'Advancing — plays through the mood, next track on end' : 'Loop — repeats this track until changed'}
            >
              {cat.advance ? 'Advance' : 'Loop'}
            </button>
          </div>
        </div>

        <div className="dcontrols">
          <button className="dbtn side" onClick={() => cycle(-1)} aria-label="Previous track"><Prev /></button>
          <button className="dbtn play" onClick={onToggle} aria-label={`${cat.playing ? 'Pause' : 'Play'} ${category.label}`}>
            {cat.playing ? <Pause /> : <Play />}
          </button>
          <button className="dbtn side" onClick={() => cycle(1)} aria-label="Next track"><Next /></button>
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
const Prev = () => <svg viewBox="0 0 24 24"><path d="M6 6h2v12H6zM20 6v12L9 12z" /></svg>;
const Next = () => <svg viewBox="0 0 24 24"><path d="M16 6h2v12h-2zM4 6l11 6L4 18z" /></svg>;
