import { useCallback, useRef } from 'react';
import Meter, { fmtDb } from './Meter.jsx';
import { getMasterAnalyser } from '../audio/engine.js';

// Global output level, drawn as a molten bar. Drag to set. The transport button on the
// left is the master play/pause — it crossfades every layer in/out at the engine's bus.
export default function MasterHeat({ value, onChange, playing, onToggleTransport }) {
  const barRef = useRef(null);
  const dragging = useRef(false);
  const pct = Math.round(value * 100);

  // Whole-mix metering, post-master: RMS in the bar, peak-hold tick, clip light. Text is
  // written to the DOM directly — this updates every frame and must not re-render the app.
  const rmsRef = useRef(null);
  const peakRef = useRef(null);
  const rootRef = useRef(null);
  const getNode = useCallback(() => getMasterAnalyser(), []);
  const onLevel = useCallback(({ rmsDb, peakDb, clipping }) => {
    if (rmsRef.current) rmsRef.current.textContent = `${fmtDb(rmsDb)}`;
    if (peakRef.current) peakRef.current.textContent = `${fmtDb(peakDb)}`;
    rootRef.current?.classList.toggle('clipping', !!clipping);
  }, []);

  const setFromPointer = (e) => {
    const r = barRef.current.getBoundingClientRect();
    onChange(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)));
  };

  return (
    <div className="master" ref={rootRef}>
      <div className="master-row">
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
          onPointerDown={(e) => { dragging.current = true; barRef.current.setPointerCapture(e.pointerId); setFromPointer(e); }}
          onPointerMove={(e) => dragging.current && setFromPointer(e)}
          onPointerUp={() => { dragging.current = false; }}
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

      <div className="master-row meter-row">
        <span className="lbl">Mix</span>
        <Meter getNode={getNode} onLevel={onLevel} width={520} height={12} className="wide" fill
          label="Master output level" />
        <span className="mval"><i>rms</i> <b ref={rmsRef}>−∞</b></span>
        <span className="mval"><i>peak</i> <b ref={peakRef}>−∞</b></span>
        <span className="cliplight">clip</span>
      </div>
    </div>
  );
}
