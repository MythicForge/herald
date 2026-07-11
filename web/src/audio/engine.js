// Web Audio engine. Match source type to sound length (plan §05):
//   loop layers  → <audio> + MediaElementSource  (streamed, cheap to loop/seek)
//   one-shots    → decoded AudioBuffer           (zero-latency, overlap-safe)
//
// Signal:  source → categoryGain → masterGain → destination
//                        └→ analyser (tap, off the signal path)

const AC = window.AudioContext || window.webkitAudioContext;

const DEFAULT_FADE = 1.2; // seconds, overridable per category via Category.fadeSec

let ctx = null;
let master = null;
let armed = false;
const cats = new Map();      // catId → { decks:[{el,gain},{el,gain}], active, catGain, analyser, fadeGen }
const echoCache = new Map(); // url → AudioBuffer

function ensure() {
  if (!ctx) {
    ctx = new AC();
    master = ctx.createGain();
    master.connect(ctx.destination);
  }
  return ctx;
}

export function isArmed() { return armed; }

// Must be called from a user gesture (autoplay policy).
export async function arm() {
  ensure();
  if (ctx.state !== 'running') { try { await ctx.resume(); } catch { /* ignore */ } }
  armed = ctx.state === 'running';
  return armed;
}

export function setMaster(vol) { ensure(); master.gain.value = clamp(vol); }

function makeDeck() {
  const el = new Audio();
  el.crossOrigin = 'anonymous';
  el.preload = 'auto';
  const source = ctx.createMediaElementSource(el);
  const gain = ctx.createGain();
  gain.gain.value = 0;
  source.connect(gain);
  return { el, gain };
}

// Watches the active deck for "near the end" so a mood's shuffle can advance to the
// next track through the same crossfade the engine already does for manual switches —
// back-to-back tracks overlap instead of gapping. `loop:true` (manual mode) skips this
// entirely; the <audio> element's native loop handles it. `advancing` guards against
// firing twice for one track (timeupdate fires often; ended is a fallback in case a
// throttled background tab skips straight past the near-end window).
function attachAdvanceWatcher(id, node, deck) {
  const maybeAdvance = () => {
    if (node.loop || node.advancing) return;
    if (node.decks[node.active] !== deck) return;
    const { el } = deck;
    if (!el.duration || !isFinite(el.duration)) return;
    if (el.duration - el.currentTime <= (node.fadeSec ?? DEFAULT_FADE)) {
      node.advancing = true;
      node.advanceCb?.(id);
    }
  };
  deck.el.addEventListener('timeupdate', maybeAdvance);
  deck.el.addEventListener('ended', maybeAdvance);
}

function getCat(id) {
  ensure();
  if (cats.has(id)) return cats.get(id);
  const catGain = ctx.createGain();
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 64;
  catGain.connect(master);
  catGain.connect(analyser);
  const decks = [makeDeck(), makeDeck()];
  for (const d of decks) d.gain.connect(catGain);
  const node = { decks, active: 0, catGain, analyser, fadeGen: 0, loop: true, fadeSec: DEFAULT_FADE, advancing: false, advanceCb: null };
  for (const d of decks) attachAdvanceWatcher(id, node, d);
  cats.set(id, node);
  return node;
}

export function getAnalyser(id) { return cats.get(id)?.analyser ?? null; }

// Registered once per category (by App); called when the active deck nears the end of
// a track while a mood is shuffling (loop:false). Caller decides what plays next.
export function onAdvance(id, cb) { getCat(id).advanceCb = cb; }

// Reconcile one loop category to the desired state (idempotent — safe every render).
// Track changes crossfade between two decks; same-url calls just adjust vol/play/pause.
export function syncCategory(id, url, loop, vol, playing, fadeSec = DEFAULT_FADE) {
  const c = getCat(id);
  c.catGain.gain.value = clamp(vol); // level always lives on catGain — deck gains only carry the fade
  c.loop = !!loop;
  c.fadeSec = fadeSec;

  const activeDeck = c.decks[c.active];
  const sameUrl = !url || activeDeck.el.dataset.url === url;

  if (sameUrl) {
    activeDeck.el.loop = !!loop;
    if (playing && url) {
      if (activeDeck.el.paused) activeDeck.el.play().catch(() => {});
    } else {
      for (const d of c.decks) if (!d.el.paused) d.el.pause();
    }
    return;
  }

  const idleIdx = 1 - c.active;
  const idleDeck = c.decks[idleIdx];
  idleDeck.el.src = url;
  idleDeck.el.dataset.url = url;
  idleDeck.el.loop = !!loop;
  c.active = idleIdx;
  c.advancing = false;

  const now = ctx.currentTime;
  if (!playing) {
    // new url while paused → instant swap, no fade
    c.fadeGen++;
    activeDeck.el.pause();
    activeDeck.gain.gain.cancelScheduledValues(now);
    activeDeck.gain.gain.setValueAtTime(0, now);
    idleDeck.gain.gain.cancelScheduledValues(now);
    idleDeck.gain.gain.setValueAtTime(1, now);
    return;
  }

  // new url while playing → equal-power-ish linear crossfade over fadeSec
  idleDeck.el.currentTime = 0;
  idleDeck.el.play().catch(() => {});
  const gen = ++c.fadeGen;
  activeDeck.gain.gain.cancelScheduledValues(now);
  activeDeck.gain.gain.setValueAtTime(activeDeck.gain.gain.value, now);
  activeDeck.gain.gain.linearRampToValueAtTime(0, now + fadeSec);
  idleDeck.gain.gain.cancelScheduledValues(now);
  idleDeck.gain.gain.setValueAtTime(idleDeck.gain.gain.value, now);
  idleDeck.gain.gain.linearRampToValueAtTime(1, now + fadeSec);
  setTimeout(() => {
    if (c.fadeGen !== gen) return; // superseded by a newer switch — leave it alone
    activeDeck.el.pause();
    activeDeck.el.removeAttribute('src');
    activeDeck.el.load();
    delete activeDeck.el.dataset.url;
  }, fadeSec * 1000);
}

// Fire a one-shot. Decodes once, caches, overlaps freely.
export async function fireEcho(url, vol = 1) {
  ensure();
  if (ctx.state !== 'running') return;
  let buf = echoCache.get(url);
  if (!buf) {
    try {
      const bytes = await (await fetch(url)).arrayBuffer();
      buf = await ctx.decodeAudioData(bytes);
      echoCache.set(url, buf);
    } catch { return; }
  }
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const g = ctx.createGain();
  g.gain.value = clamp(vol);
  src.connect(g);
  g.connect(master);
  src.onended = () => { src.disconnect(); g.disconnect(); };
  src.start();
}

const clamp = (v) => Math.max(0, Math.min(1, v));
