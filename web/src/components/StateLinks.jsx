// Saved scene snapshots — one tap recalls tracks + volumes + play state.
export default function StateLinks({ links, onRecall, onSave }) {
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
      </div>
    </section>
  );
}
