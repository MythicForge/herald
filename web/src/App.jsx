import { useEffect, useMemo, useRef, useState } from 'react';
import { getLibraries, getLibrary, getTracks, trackUrl } from './api.js';
import { createStore, buildInitial, reducer, actions, attachPersistence } from './store/herald.js';
import { useStore } from './store/useStore.js';
import * as engine from './audio/engine.js';
import { isPlayer } from './role.js';
import ForgeDial from './components/ForgeDial.jsx';
import Echoes from './components/Echoes.jsx';
import MasterHeat from './components/MasterHeat.jsx';
import TrackBrowser from './components/TrackBrowser.jsx';
import StateLinks from './components/StateLinks.jsx';
import Toolbox from './toolbox/Toolbox.jsx';

export default function App() {
  const [boot, setBoot] = useState({ status: 'loading' });
  const [libs, setLibs] = useState([]);
  const [libId, setLibId] = useState(null);

  // pick the library (saved choice, else first)
  useEffect(() => {
    getLibraries().then((list) => {
      setLibs(list);
      if (!list.length) return setBoot({ status: 'empty' });
      const saved = localStorage.getItem('herald:lib');
      setLibId(list.find((l) => l.id === saved)?.id ?? list[0].id);
    }).catch((e) => setBoot({ status: 'error', error: String(e) }));
  }, []);

  // load the chosen library + its tracks, build a fresh store
  useEffect(() => {
    if (!libId) return;
    localStorage.setItem('herald:lib', libId);
    setBoot({ status: 'loading' });
    Promise.all([getLibrary(libId), getTracks(libId)])
      .then(([library, tracks]) => setBoot({ status: 'ready', library, tracks }))
      .catch((e) => setBoot({ status: 'error', error: String(e) }));
  }, [libId]);

  // Toolbox edited the library on disk — rescan; Board's useMemo rebuilds the store
  // from the new library/tracks references (no remount needed, so view/UI state holds).
  const refreshLibrary = () => Promise.all([getLibrary(libId), getTracks(libId)])
    .then(([library, tracks]) => setBoot({ status: 'ready', library, tracks }));

  if (boot.status === 'loading') return <Splash msg="Heating the forge…" />;
  if (boot.status === 'empty') return <Splash msg="No libraries found. Create one under libraries/ — see the README." />;
  if (boot.status === 'error') return <Splash msg={`Could not reach the forge. ${boot.error}`} />;

  return (
    <Board
      key={libId} library={boot.library} tracks={boot.tracks} libs={libs}
      onSwitch={setLibId} onLibraryChanged={refreshLibrary}
    />
  );
}

function Board({ library, tracks, libs, onSwitch, onLibraryChanged }) {
  const { store, tracksByCat } = useMemo(() => {
    const { state, tracksByCat } = buildInitial(library, tracks);
    const store = createStore(reducer, state);
    return { store, tracksByCat };
  }, [library, tracks]);

  const [view, setView] = useState('anvil'); // 'anvil' | 'toolbox'
  const [armed, setArmed] = useState(engine.isArmed());
  const [toast, setToast] = useState('');
  const toastTimer = useRef();
  const flash = (m) => { setToast(m); clearTimeout(toastTimer.current); toastTimer.current = setTimeout(() => setToast(''), 1600); };

  const [browseOpen, setBrowseOpen] = useState(false);

  const [echoesOpen, setEchoesOpen] = useState(() => {
    const saved = localStorage.getItem('herald:echoesOpen');
    return saved !== null ? saved === '1' : window.innerWidth >= 1100;
  });
  useEffect(() => { localStorage.setItem('herald:echoesOpen', echoesOpen ? '1' : '0'); }, [echoesOpen]);

  const loopCats = library.categories.filter((c) => c.behaviour === 'loop');
  const echoCat = library.categories.find((c) => c.behaviour === 'one-shot');

  // Engine reconciliation: every state change → drive the Player's audio graph.
  useEffect(() => {
    let lastTransport = null; // fade only when the master transport actually flips
    const sync = (state, action) => {
      if (!isPlayer) return;
      engine.setMaster(state.master);
      if (state.transport !== lastTransport) {
        engine.setTransport(state.transport, lastTransport === null ? 0 : undefined);
        lastTransport = state.transport;
      }
      for (const cat of loopCats) {
        const st = state.categories[cat.id];
        // Loop mode (advance off) loops the single track natively; an advancing category
        // crossfades to the next track through the engine's end-of-track watcher instead.
        engine.syncCategory(cat.id, trackUrl(library.id, cat, st.track), !st.advance, st.vol, st.playing, cat.fadeSec, st.trim ?? 0);
      }
      if (action?.type === 'ECHO') engine.fireEcho(action.url, action.vol);
    };
    if (isPlayer) {
      for (const cat of loopCats) {
        engine.onAdvance(cat.id, () => {
          const st = store.getState().categories[cat.id];
          if (!st.advance) return; // loop mode: nothing to advance to
          // Active mood defines the pool; a manual pick advances within its own mood tag.
          const trackMood = (tracksByCat[cat.id] || []).find((t) => t.file === st.track)?.mood || 'general';
          store.dispatch(actions.trackEnded(cat.id, st.mood || trackMood, tracksByCat, st.track, st.played));
        });
      }
    }
    const unsub = store.subscribe(sync);
    const unpersist = attachPersistence(store);
    sync(store.getState()); // apply once on mount
    return () => { unsub(); unpersist(); };
  }, [store, library, loopCats, tracksByCat]);

  const arm = async () => { const ok = await engine.arm(); setArmed(ok); };

  const dispatch = (a) => store.dispatch(a);
  const fireEcho = (file) => { if (!armed) arm(); dispatch(actions.echo(trackUrl(library.id, echoCat, file), 1)); flash(`Echo · ${nameOf(echoCat, file, tracksByCat)}`); };

  return (
    <div className="wrap" onPointerDown={() => { if (!armed) arm(); }}>
      <Header
        library={library} libs={libs} onSwitch={onSwitch} view={view} onSetView={setView}
        onBrowse={() => setBrowseOpen(true)}
      />

      {view === 'toolbox' ? (
        <Toolbox libId={library.id} library={library} tracksByCat={tracksByCat} onChanged={onLibraryChanged} onFlash={flash} />
      ) : (
        <>
          <MasterHeatBound store={store} onArm={arm} />
          <StateLinksBound store={store} onFlash={flash} />

          <section aria-label="The Anvil, continuous layers">
            <div className="sect-head"><h2>The Anvil</h2><span className="sub">continuous layers</span></div>
            <div className="boards">
              {loopCats.map((cat) => (
                <DialBound key={cat.id} store={store} category={cat} tracks={tracksByCat[cat.id] || []} tracksByCat={tracksByCat} onFlash={flash} />
              ))}
            </div>
          </section>

          <aside className={`drawer${echoesOpen ? ' open' : ''}`}>
            <button className="drawer-tab" onClick={() => setEchoesOpen((v) => !v)} aria-expanded={echoesOpen}>
              {echoesOpen ? '▸' : '◂'} Echoes
            </button>
            <div className="drawer-body">
              <Echoes category={echoCat} tracks={echoCat ? (tracksByCat[echoCat.id] || []) : []} onFire={fireEcho} />
            </div>
          </aside>
        </>
      )}

      {browseOpen && (
        <TrackBrowserBound
          store={store} loopCats={loopCats} tracksByCat={tracksByCat}
          onClose={() => setBrowseOpen(false)} onFlash={flash}
        />
      )}
      <div className={`toast${toast ? ' show' : ''}`}>{toast}</div>
    </div>
  );
}

// ---- store-bound wrappers keep re-renders scoped ----
function MasterHeatBound({ store, onArm }) {
  const master = useStore(store, (s) => s.master);
  const transport = useStore(store, (s) => s.transport);
  return (
    <MasterHeat
      value={master} onChange={(v) => store.dispatch(actions.master(v))}
      playing={transport}
      onToggleTransport={() => { onArm(); store.dispatch(actions.transport(!transport)); }}
    />
  );
}

// Subscribes to the live per-category active track so the browser highlights what's loaded.
function TrackBrowserBound({ store, loopCats, tracksByCat, onClose, onFlash }) {
  const categories = useStore(store, (s) => s.categories);
  const activeByCat = {};
  for (const c of loopCats) activeByCat[c.id] = categories[c.id]?.track;
  return (
    <TrackBrowser
      loopCats={loopCats} tracksByCat={tracksByCat} activeByCat={activeByCat}
      onClose={onClose}
      onSelect={(catId, file) => {
        store.dispatch(actions.select(catId, file));
        const cat = loopCats.find((c) => c.id === catId);
        onFlash(`${cat?.label ?? catId} · ${nameOf(cat, file, tracksByCat)}`);
      }}
    />
  );
}

function DialBound({ store, category, tracks, tracksByCat, onFlash }) {
  const cat = useStore(store, (s) => s.categories[category.id]);
  return (
    <ForgeDial
      category={category} cat={cat} tracks={tracks}
      onToggle={() => { store.dispatch(actions.toggle(category.id)); onFlash(`${category.label} · ${cat.playing ? 'paused' : 'playing'}`); }}
      onVol={(v) => store.dispatch(actions.vol(category.id, v))}
      onTrim={(db) => store.dispatch(actions.trim(category.id, db))}
      onSelect={(file) => store.dispatch(actions.select(category.id, file))}
      onToggleAdvance={() => {
        const on = !cat.advance;
        store.dispatch(actions.setAdvance(category.id, on));
        onFlash(`${category.label} · ${on ? 'advancing' : 'loop'}`);
      }}
      onSetMood={(moodId) => {
        store.dispatch(actions.setMood(category.id, moodId, tracksByCat, cat.track, cat.played));
        onFlash(`${category.label} · ${(category.moods || []).find((m) => m.id === moodId)?.label ?? moodId}`);
      }}
    />
  );
}

function StateLinksBound({ store, onFlash }) {
  const links = useStore(store, (s) => s.links);
  const libraryId = useStore(store, (s) => s.libraryId);

  const onExport = () => {
    const blob = new Blob([JSON.stringify({ herald: 'scenes', v: 1, libraryId, links }, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `herald-scenes-${libraryId}.json`;
    a.click();
    URL.revokeObjectURL(url);
    onFlash(`Exported · ${links.length} scene${links.length === 1 ? '' : 's'}`);
  };

  const onImport = (file) => {
    const reader = new FileReader();
    reader.onload = () => {
      const imported = parseScenes(reader.result);
      if (!imported) { onFlash('Import failed · not a Herald scenes file'); return; }
      store.dispatch(actions.importLinks(imported));
      onFlash(`Imported · ${imported.length} scene${imported.length === 1 ? '' : 's'}`);
    };
    reader.onerror = () => onFlash('Import failed · could not read file');
    reader.readAsText(file);
  };

  return (
    <StateLinks
      links={links}
      onRecall={(id) => { store.dispatch(actions.recall(id)); onFlash(`Recalled · ${links.find((l) => l.id === id)?.label}`); }}
      onSave={() => { const label = prompt('Name this scene', 'New scene'); if (label) { store.dispatch(actions.saveLink(label)); onFlash(`Saved · ${label}`); } }}
      onExport={onExport}
      onImport={onImport}
    />
  );
}

// Accept either the wrapped export ({ herald, links }) or a bare array. Keep only
// well-formed scenes so a malformed file can't corrupt the links list.
function parseScenes(text) {
  try {
    const data = JSON.parse(text);
    const raw = Array.isArray(data) ? data : data?.links;
    if (!Array.isArray(raw)) return null;
    const clean = raw.filter((l) => l && typeof l.id === 'string' && typeof l.label === 'string' && l.snapshot && typeof l.snapshot === 'object');
    return clean.length ? clean : null;
  } catch { return null; }
}

function Header({ library, libs, onSwitch, view, onSetView, onBrowse }) {
  return (
    <header>
      <div className="brand">
        <h1 className="mark">Herald</h1>
        <span className="tagline">forge &amp; anvil · local audio</span>
      </div>
      <span className="spacer" />
      {libs.length > 1 ? (
        <select className="pill" value={library.id} onChange={(e) => onSwitch(e.target.value)} aria-label="Library">
          {libs.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
        </select>
      ) : (
        <span className="pill">Library · <b>{library.name}</b></span>
      )}
      {view === 'anvil' && (
        <button className="toggle" onClick={onBrowse}>⌕ Tracks</button>
      )}
      <button className="toggle" onClick={() => onSetView(view === 'anvil' ? 'toolbox' : 'anvil')}>
        {view === 'anvil' ? '🛠 Toolbox' : '◂ Anvil'}
      </button>
      <ThemeToggle />
    </header>
  );
}

function ThemeToggle() {
  const flip = () => {
    const r = document.documentElement;
    const cur = r.getAttribute('data-theme') || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    r.setAttribute('data-theme', cur === 'dark' ? 'light' : 'dark');
  };
  return <button className="toggle" onClick={flip}>◑ Theme</button>;
}

function Splash({ msg }) {
  return <div className="splash"><h1 className="mark">Herald</h1><p>{msg}</p></div>;
}

function nameOf(cat, file, byCat) {
  return (byCat[cat.id] || []).find((t) => t.file === file)?.name || file;
}
