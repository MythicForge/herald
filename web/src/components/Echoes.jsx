// One-shot trigger pads. Lucide line icons, chosen per-file so a folder of
// effects reads as varied without hand-mapping every filename.
import {
  Swords, Zap, DoorOpen, Dice5, Flame, Coins, Skull, BellRing, Wind, Footprints,
} from 'lucide-react';

const ICONS = [Swords, Zap, DoorOpen, Dice5, Flame, Coins, Skull, BellRing, Wind, Footprints];
const pick = (s) => ICONS[[...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % ICONS.length];

export default function Echoes({ category, tracks, onFire }) {
  return (
    <section aria-label="Echoes, one-shot effects">
      <div className="sect-head"><h2>Echoes</h2><span className="sub">one-shot triggers</span></div>
      {tracks.length === 0 ? (
        <p className="tl-empty pad-empty">
          No one-shots yet — drop short effects into <code>{category?.folder}/</code>.
        </p>
      ) : (
        <div className="pads">
          {tracks.map((t) => {
            const Icon = pick(t.file);
            return (
              <button key={t.file} className="pad" onClick={(e) => fire(e.currentTarget, () => onFire(t.file))}>
                <span className="ico"><Icon size={28} strokeWidth={1.8} /></span>
                <span className="nm">{t.name}</span>
                <span className="ripple" />
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}

// Retrigger the strike animation, then fire the sound.
function fire(el, cb) {
  el.classList.remove('hit'); void el.offsetWidth; el.classList.add('hit');
  cb();
}
