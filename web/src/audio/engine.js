// Web Audio engine. Match source type to sound length (plan §05):
//   loop layers  → <audio> + MediaElementSource  (streamed, cheap to loop/seek)
//   one-shots    → decoded AudioBuffer           (zero-latency, overlap-safe)
//
// Signal:  source → categoryGain → masterGain → destination
//                        └→ analyser (tap, off the signal path)
//                                        └→ masterAnalyser (tap, whole-mix metering)

const AC = window.AudioContext || window.webkitAudioContext;

const DEFAULT_FADE = 1.2; // seconds, overridable per category via Category.fadeSec

const TRANSITION_FADE = 1.6; // seconds, master play/pause fade

// A category's fader can push past unity so a quiet ambience bed can sit over loud music
// without the GM having to pull everything else down (manual mix only — no auto-gain).
// Range is wide on purpose: measured libraries run from ~-12 LUFS (music) to ~-38 LUFS
// (ambience beds), so matching them needs more than a few dB.
export const MAX_TRIM_DB = 24;
const MAX_CAT_GAIN = 16;  // +24 dB

let ctx = null;
let master = null;
let masterAnalyser = null;
let armed = false;
let masterVol = 1;             // the GM's set master level (0..1)
let transportPlaying = true;   // master transport — false = globally faded to silence
let transportFadeUntil = 0;    // ctx.time when the current transport fade finishes
const cats = new Map();      // catId → { decks:[{el,gain},{el,gain}], active, catGain, analyser, fadeGen }
const echoCache = new Map(); // url → AudioBuffer

function ensure() {
  if (!ctx) {
    ctx = new AC();
    master = ctx.createGain();
    master.connect(ctx.destination);
    // Post-master tap: what the GM actually hears, including one-shot echoes.
    masterAnalyser = ctx.createAnalyser();
    masterAnalyser.fftSize = 2048;
    master.connect(masterAnalyser);
  }
  return ctx;
}

export function getMasterAnalyser() { return masterAnalyser; }

export function isArmed() { return armed; }

// Must be called from a user gesture (autoplay policy).
export async function arm() {
  ensure();
  if (ctx.state !== 'running') { try { await ctx.resume(); } catch { /* ignore */ } }
  armed = ctx.state === 'running';
  return armed;
}

// Master level lives here; when the transport is playing it drives master.gain directly.
// While a transport fade is in flight we leave the ramp alone (don't snap it).
export function setMaster(vol) {
  ensure();
  masterVol = clamp(vol);
  if (transportPlaying && ctx.currentTime >= transportFadeUntil) master.gain.value = masterVol;
}

export function isTransportPlaying() { return transportPlaying; }

// Master play/pause: fade master.gain between the set level (play) and 0 (pause) over
// fadeSec. Purely a master-bus fade — per-category decks keep their own state, so the
// store rule (components → dispatch → reducer) is untouched. fadeSec:0 = instant (mount).
export function setTransport(playing, fadeSec = TRANSITION_FADE) {
  ensure();
  transportPlaying = playing;
  const now = ctx.currentTime;
  const target = playing ? masterVol : 0;
  master.gain.cancelScheduledValues(now);
  master.gain.setValueAtTime(master.gain.value, now);
  if (fadeSec > 0) {
    master.gain.linearRampToValueAtTime(target, now + fadeSec);
    transportFadeUntil = now + fadeSec;
  } else {
    master.gain.setValueAtTime(target, now);
    transportFadeUntil = 0;
  }
}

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
  analyser.fftSize = 1024; // enough time-domain samples for a stable per-frame level read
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
export function syncCategory(id, url, loop, vol, playing, fadeSec = DEFAULT_FADE, trimDb = 0) {
  const c = getCat(id);
  // level always lives on catGain — deck gains only carry the fade. Trim is a fixed dB
  // offset on top of the fader so quiet source material can be matched to loud material.
  c.catGain.gain.value = Math.min(MAX_CAT_GAIN, Math.max(0, vol) * dbToGain(trimDb));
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
export const dbToGain = (db) => Math.pow(10, db / 20);
export const gainToDb = (g) => (g > 0 ? 20 * Math.log10(g) : -Infinity);
