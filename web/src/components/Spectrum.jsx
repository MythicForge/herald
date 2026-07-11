import { useEffect, useRef } from 'react';
import { getAnalyser } from '../audio/engine.js';

// Molten equaliser bars driven by the category's AnalyserNode.
// Falls back to a static shape when idle or reduced-motion is set.
export default function Spectrum({ catId, playing }) {
  const ref = useRef(null);

  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const bars = 13;
    const seed = Array.from({ length: bars }, () => Math.random());
    let raf;

    const draw = () => {
      const analyser = getAnalyser(catId);
      let data = null;
      if (analyser) { data = new Uint8Array(analyser.frequencyBinCount); analyser.getByteFrequencyData(data); }
      ctx.clearRect(0, 0, cv.width, cv.height);
      const w = cv.width / bars;
      const g = ctx.createLinearGradient(0, cv.height, 0, 0);
      g.addColorStop(0, '#C4360C'); g.addColorStop(0.6, '#F5920B'); g.addColorStop(1, '#FFCB3D');
      ctx.fillStyle = g;
      for (let i = 0; i < bars; i++) {
        let h;
        if (playing && data) h = (data[i * 2] / 255) * cv.height;
        else if (playing) h = (0.3 + seed[i] * 0.5) * cv.height;
        else h = (0.12 + seed[i] * 0.1) * cv.height;
        ctx.fillRect(i * w + 1, cv.height - h, w - 2, Math.max(1, h));
      }
      if (!reduce) raf = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [catId, playing]);

  return <canvas ref={ref} className="spec" width="148" height="38" />;
}
