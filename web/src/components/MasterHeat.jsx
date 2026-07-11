import { useRef } from 'react';

// Global output level, drawn as a molten bar. Drag to set. The transport button on the
// left is the master play/pause — it crossfades every layer in/out at the engine's bus.
export default function MasterHeat({ value, onChange, playing, onToggleTransport }) {
  const barRef = useRef(null);
  const pct = Math.round(value * 100);

  const setFromPointer = (e) => {
    const r = barRef.current.getBoundingClientRect();
    onChange(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)));
  };
  let dragging = false;

  return (
    <div className="master">
      <button
        className={`transport${playing ? ' playing' : ''}`}
        onClick={onToggleTransport}
        aria-label={playing ? 'Pause all (fade out)' : 'Play all (fade in)'}
        aria-pressed={playing}
      >
        {playing
          ? <svg viewBox="0 0 24 24"><path d="M6 5h4v14H6zM14 5h4v14h-4z" /></svg>
          : <svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z" /></svg>}
      </button>
      <span className="lbl">Master Volume</span>
      <div
        ref={barRef} className="heatbar" style={{ '--m': `${pct}%` }}
        role="slider" tabIndex={0} aria-label="Master volume" aria-valuenow={pct}
        onPointerDown={(e) => { dragging = true; barRef.current.setPointerCapture(e.pointerId); setFromPointer(e); }}
        onPointerMove={(e) => dragging && setFromPointer(e)}
        onPointerUp={() => { dragging = false; }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { e.preventDefault(); onChange(Math.min(1, value + 0.02)); }
          if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { e.preventDefault(); onChange(Math.max(0, value - 0.02)); }
        }}
      >
        <div className="fill" />
        <div className="knob" />
      </div>
      <span className="val">{pct}%</span>
    </div>
  );
}
