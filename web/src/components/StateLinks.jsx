// Saved scene snapshots — one tap recalls tracks + volumes + play state.
export default function StateLinks({ links, onRecall, onSave }) {
  return (
    <section aria-label="State Links, scene recall">
      <div className="sect-head"><h2>State Links</h2><span className="sub">scene recall</span></div>
      <div className="links">
        {links.map((l) => (
          <button key={l.id} className={`link${l.cool ? ' cool' : ''}`} onClick={() => onRecall(l.id)}>
            {l.label}
          </button>
        ))}
        <button className="link save" onClick={onSave}>+ Save current</button>
      </div>
    </section>
  );
}
