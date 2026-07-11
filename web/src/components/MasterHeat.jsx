import { useRef } from 'react';

// Global output level, drawn as a molten bar. Drag to set.
export default function MasterHeat({ value, onChange }) {
  const barRef = useRef(null);
  const pct = Math.round(value * 100);

  const setFromPointer = (e) => {
    const r = barRef.current.getBoundingClientRect();
    onChange(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)));
  };
  let dragging = false;

  return (
    <div className="master">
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
