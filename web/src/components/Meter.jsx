import { useEffect, useRef } from 'react';

// Level meter driven by an AnalyserNode tap. Shows where a layer actually sits in the
// mix — an RMS bar (perceived loudness), a peak-hold tick, and a clip light. The fader
// says what the GM asked for; this says what the mix is doing.
//
// getNode is a function, not a node: analysers are created lazily by the engine the
// first time a category plays, so the meter has to re-ask each frame until one exists.

const MIN_DB = -54;
const MAX_DB = 6;
const PEAK_HOLD_MS = 1200;
const RELEASE_DB_PER_S = 32;   // how fast the RMS bar falls back
const PEAK_FALL_DB_PER_S = 20; // how fast a held peak drops once the hold expires
const CLIP_HOLD_MS = 1400;

const norm = (db) => Math.max(0, Math.min(1, (db - MIN_DB) / (MAX_DB - MIN_DB)));
const TICKS = [-36, -24, -12, -6, 0];

export function levelOf(analyser, buf) {
  analyser.getFloatTimeDomainData(buf);
  let sum = 0, peak = 0;
  for (let i = 0; i < buf.length; i++) {
    const v = buf[i];
    sum += v * v;
    const a = v < 0 ? -v : v;
    if (a > peak) peak = a;
  }
  const rms = Math.sqrt(sum / buf.length);
  return {
    rmsDb: rms > 0 ? 20 * Math.log10(rms) : -Infinity,
    peakDb: peak > 0 ? 20 * Math.log10(peak) : -Infinity,
    clipped: peak >= 0.999,
  };
}

// `fill` stretches the meter to its container (backing store stays `width` wide — the
// drawing is proportional, so it scales without needing a resize observer).
export default function Meter({ getNode, width = 148, height = 10, className = '', label, onLevel, fill = false }) {
  const ref = useRef(null);
  const cb = useRef(onLevel);
  cb.current = onLevel;

  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = width * dpr;
    cv.height = height * dpr;
    const ctx = cv.getContext('2d');
    ctx.scale(dpr, dpr);

    let buf = null;
    let shownDb = MIN_DB, peakDb = MIN_DB, peakAt = 0, clipAt = 0, last = performance.now();
    let raf, timer;

    const frame = (now) => {
      const dt = Math.max(0, Math.min(0.25, (now - last) / 1000));
      last = now;
      const analyser = getNode();
      let live = { rmsDb: -Infinity, peakDb: -Infinity, clipped: false };
      if (analyser) {
        if (!buf || buf.length !== analyser.fftSize) buf = new Float32Array(analyser.fftSize);
        live = levelOf(analyser, buf);
      }

      // Fast attack, slow release — makes short transients readable without flicker.
      shownDb = live.rmsDb > shownDb ? live.rmsDb : Math.max(MIN_DB, shownDb - RELEASE_DB_PER_S * dt);
      if (live.peakDb >= peakDb) { peakDb = live.peakDb; peakAt = now; }
      else if (now - peakAt > PEAK_HOLD_MS) peakDb = Math.max(MIN_DB, peakDb - PEAK_FALL_DB_PER_S * dt);
      if (live.clipped) clipAt = now;
      const clipping = now - clipAt < CLIP_HOLD_MS;
      cb.current?.({ rmsDb: shownDb, peakDb, clipping });

      const w = width, h = height, r = h / 2;
      ctx.clearRect(0, 0, w, h);

      // trough
      ctx.fillStyle = 'rgba(127,140,160,0.20)';
      round(ctx, 0, 0, w, h, r);
      ctx.fill();

      // rms bar
      const bw = norm(shownDb) * w;
      if (bw > 1) {
        const g = ctx.createLinearGradient(0, 0, w, 0);
        g.addColorStop(0, '#C4360C');
        g.addColorStop(norm(-18), '#F5920B');
        g.addColorStop(norm(-6), '#FFCB3D');
        g.addColorStop(norm(0), '#E5484D');
        g.addColorStop(1, '#E5484D');
        ctx.save();
        round(ctx, 0, 0, w, h, r);
        ctx.clip();
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, bw, h);
        ctx.restore();
      }

      // scale ticks
      ctx.fillStyle = 'rgba(127,140,160,0.45)';
      for (const t of TICKS) ctx.fillRect(Math.round(norm(t) * w), 0, 1, h);

      // peak hold
      if (peakDb > MIN_DB) {
        ctx.fillStyle = peakDb >= 0 ? '#E5484D' : '#FFE9A8';
        ctx.fillRect(Math.min(w - 2, Math.round(norm(peakDb) * w)), 0, 2, h);
      }

      // clip light
      if (clipping) {
        ctx.fillStyle = '#E5484D';
        ctx.fillRect(w - 3, 0, 3, h);
      }
    };

    // Reduced motion: still meter (it is information, not decoration), just slower.
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      timer = setInterval(() => frame(performance.now()), 125);
      frame(performance.now());
    } else {
      const loop = (t) => { frame(t); raf = requestAnimationFrame(loop); };
      raf = requestAnimationFrame(loop);
    }
    return () => { cancelAnimationFrame(raf); clearInterval(timer); };
  }, [getNode, width, height]);

  return (
    <canvas
      ref={ref} className={`meter ${className}`} style={{ width: fill ? '100%' : width, height }}
      role="img" aria-label={label || 'Output level meter'}
    />
  );
}

function round(ctx, x, y, w, h, r) {
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(x, y, w, h, r);
  else ctx.rect(x, y, w, h);
}

export const fmtDb = (db) => (db <= MIN_DB || !isFinite(db) ? '−∞' : `${db > 0 ? '+' : ''}${db.toFixed(1)}`);
