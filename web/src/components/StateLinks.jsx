// Saved scene snapshots — one tap recalls tracks + volumes + play state.
import { useRef } from 'react';

export default function StateLinks({ links, onRecall, onSave, onExport, onImport }) {
  const fileRef = useRef(null);

  return (
    <section className="statelinks" aria-label="State Links, scene recall">
      <span className="sl-title">State Links</span>
      <div className="links">
        {links.map((l) => (
          <button key={l.id} className={`link${l.cool ? ' cool' : ''}`} onClick={() => onRecall(l.id)}>
            {l.label}
          </button>
        ))}
        <button className="link save" onClick={onSave}>+ Save current</button>
        <button className="link io" onClick={onExport} disabled={!links.length} title="Download all scenes as a file">Export</button>
        <button className="link io" onClick={() => fileRef.current?.click()} title="Load scenes from a file">Import</button>
        <input
          ref={fileRef} type="file" accept="application/json,.json" hidden
          onChange={(e) => { const f = e.target.files?.[0]; if (f) onImport(f); e.target.value = ''; }}
        />
      </div>
    </section>
  );
}
