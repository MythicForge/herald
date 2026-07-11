// Prep-side view: edit a library's mood taxonomy and move tracks between moods.
// First server writes (see docs/mood-wheel-and-manager-design.md §B1) — metadata +
// moving files, no upload/delete pipeline yet.
import { useState } from 'react';
import { patchLibrary, createMood, deleteMood, moveTrack } from '../api.js';
import { MoodIcon, ICON_GROUPS } from '../icons.jsx';

// Curated per docs/mood-wheel-visual-design.md — kept off the heat ramp (--e0…--e3,
// volume/loudness only) and off --quench (#5FB6CE, reserved for "cool" State Links).
const MOOD_COLOURS = [
  ['Ember red', '#E5484D'], ['Storm slate', '#5C7086'], ['Old gold', '#D9A441'],
  ['Verdigris', '#4FAE8A'], ['Royal indigo', '#5B5EA6'], ['Violet smoke', '#8E4EC6'],
  ['Blood plum', '#7A2048'], ['Bone white', '#D8CBB0'],
];

const fmt = (s) => (s == null ? '' : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`);

export default function Toolbox({ libId, library, tracksByCat, onChanged, onFlash }) {
  const loopCats = library.categories.filter((c) => c.behaviour === 'loop');
  const [selected, setSelected] = useState(loopCats[0]?.id ?? null);
  const [picker, setPicker] = useState(null); // { categoryId, moodId, field: 'icon'|'colour' }
  const [newLabel, setNewLabel] = useState('');
  const [err, setErr] = useState('');

  const cat = loopCats.find((c) => c.id === selected);
  const tracks = tracksByCat[selected] || [];

  async function run(promise, okMsg) {
    setErr('');
    try { await promise; await onChanged(); if (okMsg) onFlash(okMsg); }
    catch (e) { setErr(e.message); }
  }

  const patchMood = (categoryId, moodId, patch) => {
    const categories = library.categories.map((c) => (
      c.id !== categoryId ? c : { ...c, moods: c.moods.map((m) => (m.id === moodId ? { ...m, ...patch } : m)) }
    ));
    return run(patchLibrary(libId, { categories }));
  };

  const addMood = (categoryId) => {
    const label = newLabel.trim();
    if (!label) return;
    setNewLabel('');
    run(createMood(libId, categoryId, label), `Mood "${label}" created`);
  };

  const removeMood = (categoryId, mood) => {
    run(deleteMood(libId, mood.id, categoryId), `Deleted · ${mood.label}`);
  };

  const moveTo = (categoryId, track, moodId) => {
    const c = loopCats.find((x) => x.id === categoryId);
    const base = track.file.split('/').pop();
    const from = `${c.folder}/${track.file}`;
    const to = moodId === 'general' ? `${c.folder}/${base}` : `${c.folder}/${moodId}/${base}`;
    run(moveTrack(libId, from, to), `Moved · ${track.name}`);
  };

  return (
    <section aria-label="Toolbox, library manager" className="toolbox">
      <div className="sect-head"><h2>Toolbox</h2><span className="sub">moods &amp; tracks · {library.name}</span></div>
      {err && <p className="tb-error">{err}</p>}

      <div className="tb-panes">
        <div className="tb-tree">
          {loopCats.map((c) => (
            <div key={c.id} className="tb-cat">
              <p className="tb-cat-label">{c.label}</p>
              {(c.moods || []).length === 0 && <p className="tl-empty">No mood folders yet.</p>}
              {(c.moods || []).map((m) => (
                <MoodRow
                  key={m.id} categoryId={c.id} mood={m}
                  empty={!(tracksByCat[c.id] || []).some((t) => (t.mood || 'general') === m.id)}
                  onOpenPicker={(field) => setPicker({ categoryId: c.id, moodId: m.id, field })}
                  onRename={(label) => patchMood(c.id, m.id, { label })}
                  onDelete={() => removeMood(c.id, m)}
                />
              ))}
              <div className="tb-newmood">
                <input
                  placeholder="New mood…" value={selected === c.id ? newLabel : ''}
                  onFocus={() => setSelected(c.id)}
                  onChange={(e) => setNewLabel(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') addMood(c.id); }}
                />
                <button className="mini" onClick={() => addMood(c.id)} aria-label={`Add mood to ${c.label}`}>+</button>
              </div>
            </div>
          ))}
        </div>

        <div className="tb-table">
          <div className="tb-table-head">
            <select className="pill" value={selected ?? ''} onChange={(e) => setSelected(e.target.value)} aria-label="Category">
              {loopCats.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
            </select>
            <span className="count">{tracks.length} {tracks.length === 1 ? 'track' : 'tracks'}</span>
          </div>
          {tracks.length === 0 && <p className="tl-empty">No tracks yet — move some in from another mood.</p>}
          {tracks.map((t) => (
            <div key={t.file} className="tb-row">
              <span className="nm">{t.name}</span>
              <span className="dur">{fmt(t.durationSec)}</span>
              <select value={t.mood || 'general'} onChange={(e) => moveTo(selected, t, e.target.value)} aria-label={`Move ${t.name}`}>
                <option value="general">General</option>
                {(cat?.moods || []).map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
              </select>
            </div>
          ))}
        </div>
      </div>

      {picker?.field === 'icon' && (
        <IconPicker onPick={(name) => { patchMood(picker.categoryId, picker.moodId, { icon: name }); setPicker(null); }} onClose={() => setPicker(null)} />
      )}
      {picker?.field === 'colour' && (
        <ColourPicker onPick={(hex) => { patchMood(picker.categoryId, picker.moodId, { colour: hex }); setPicker(null); }} onClose={() => setPicker(null)} />
      )}
    </section>
  );
}

function MoodRow({ categoryId, mood, empty, onOpenPicker, onRename, onDelete }) {
  return (
    <div className="tb-mood-row">
      <button className="tb-swatch" style={{ '--sw': mood.colour }} onClick={() => onOpenPicker('colour')} aria-label={`${mood.label} colour`} />
      <button className="tb-icon-btn" onClick={() => onOpenPicker('icon')} aria-label={`${mood.label} icon`}>
        <MoodIcon name={mood.icon} size={15} strokeWidth={1.8} />
      </button>
      <input
        className="tb-mood-label" defaultValue={mood.label} key={mood.label}
        onBlur={(e) => { const v = e.target.value.trim(); if (v && v !== mood.label) onRename(v); }}
        onKeyDown={(e) => { if (e.key === 'Enter') e.target.blur(); }}
      />
      <button
        className="mini" onClick={onDelete} disabled={!empty}
        title={empty ? 'Delete this mood' : 'Move or delete every track first'}
      >✕</button>
    </div>
  );
}

function IconPicker({ onPick, onClose }) {
  return (
    <div className="tb-overlay" onClick={onClose}>
      <div className="tb-tray" onClick={(e) => e.stopPropagation()}>
        <p className="tb-tray-head">Choose a sigil</p>
        {ICON_GROUPS.map((g) => (
          <div key={g.label}>
            <p className="tl-group">{g.label}</p>
            <div className="tb-icon-grid">
              {g.icons.map(([name, Icon]) => (
                <button key={name} className="tb-icon-cell" onClick={() => onPick(name)} aria-label={name}>
                  <Icon size={17} strokeWidth={1.8} />
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function ColourPicker({ onPick, onClose }) {
  const [hex, setHex] = useState('#E5484D');
  return (
    <div className="tb-overlay" onClick={onClose}>
      <div className="tb-tray" onClick={(e) => e.stopPropagation()}>
        <p className="tb-tray-head">Choose a colour</p>
        <div className="tb-colour-grid">
          {MOOD_COLOURS.map(([name, val]) => (
            <button key={val} className="tb-colour-cell" style={{ '--sw': val }} onClick={() => onPick(val)} title={name} aria-label={name} />
          ))}
        </div>
        <div className="tb-hex-row">
          <input value={hex} onChange={(e) => setHex(e.target.value)} placeholder="#RRGGBB" />
          <button className="mini" onClick={() => /^#[0-9a-fA-F]{6}$/.test(hex) && onPick(hex)} aria-label="Use custom colour">✓</button>
        </div>
      </div>
    </div>
  );
}
