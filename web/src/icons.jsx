// Curated mood-sigil set — a static list (not all ~1500 Lucide icons) so the Toolbox's
// icon picker stays a tray you can scan, not a wall you have to search. Grouped the way
// a GM thinks about scenes, not alphabetically. Add more by extending a group here.
import {
  Swords, Sword, Shield, Skull, Flame, Zap, Bomb, Axe, Crosshair, Target, Siren,
  Leaf, Cloud, CloudRain, CloudLightning, Wind, Droplet, Droplets, Sun, Moon, Snowflake,
  TreePine, Mountain, Waves, Sunrise, Sunset,
  Crown, Scroll, Drama, Coins, Gem, Key, Handshake, Users, Eye, MessageCircle, BookOpen,
  Ghost, Frown, Angry, Bone, CircleOff, Rat, Worm, HeartCrack,
  Disc3, Dice5, Dice6, Trophy, Star, Heart, Compass, MapPin, Anchor, Ship, Castle,
  DoorOpen, Footprints, BellRing, Hourglass, Clock, Lightbulb, Sparkles, Wand2, Feather,
  Music, Volume2,
} from 'lucide-react';

export const ICON_GROUPS = [
  {
    label: 'Combat & danger',
    icons: [
      ['swords', Swords], ['sword', Sword], ['shield', Shield], ['skull', Skull],
      ['flame', Flame], ['zap', Zap], ['bomb', Bomb], ['axe', Axe],
      ['crosshair', Crosshair], ['target', Target], ['siren', Siren],
    ],
  },
  {
    label: 'Nature & weather',
    icons: [
      ['leaf', Leaf], ['cloud', Cloud], ['cloud-rain', CloudRain], ['cloud-lightning', CloudLightning],
      ['wind', Wind], ['droplet', Droplet], ['droplets', Droplets], ['sun', Sun], ['moon', Moon],
      ['snowflake', Snowflake], ['tree-pine', TreePine], ['mountain', Mountain], ['waves', Waves],
      ['sunrise', Sunrise], ['sunset', Sunset],
    ],
  },
  {
    label: 'Social & intrigue',
    icons: [
      ['crown', Crown], ['scroll', Scroll], ['drama', Drama], ['coins', Coins], ['gem', Gem],
      ['key', Key], ['handshake', Handshake], ['users', Users], ['eye', Eye],
      ['message-circle', MessageCircle], ['book-open', BookOpen],
    ],
  },
  {
    label: 'Death & dread',
    icons: [
      ['ghost', Ghost], ['frown', Frown], ['angry', Angry], ['bone', Bone],
      ['circle-off', CircleOff], ['rat', Rat], ['worm', Worm], ['heart-crack', HeartCrack],
    ],
  },
  {
    label: 'Misc',
    icons: [
      ['disc-3', Disc3], ['dice-5', Dice5], ['dice-6', Dice6], ['trophy', Trophy], ['star', Star],
      ['heart', Heart], ['compass', Compass], ['map-pin', MapPin], ['anchor', Anchor], ['ship', Ship],
      ['castle', Castle], ['door-open', DoorOpen], ['footprints', Footprints], ['bell-ring', BellRing],
      ['hourglass', Hourglass], ['clock', Clock], ['lightbulb', Lightbulb], ['sparkles', Sparkles],
      ['wand-2', Wand2], ['feather', Feather], ['music', Music], ['volume-2', Volume2],
    ],
  },
];

export const ICONS = Object.fromEntries(ICON_GROUPS.flatMap((g) => g.icons));

export function MoodIcon({ name, ...props }) {
  const Icon = ICONS[name] || Disc3;
  return <Icon {...props} />;
}
