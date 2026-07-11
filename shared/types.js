// Shared shapes — client + server agree here so nothing drifts.
// Plain JSDoc typedefs; no build step, importable from both sides.

/**
 * @typedef {Object} Mood
 * @property {string} id      unique within the category, e.g. "combat"
 * @property {string} label   shown in the UI, e.g. "Combat"
 * @property {string} icon    lucide icon name, e.g. "skull"
 * @property {string} colour  hex accent, e.g. "#E5484D"
 */

/**
 * @typedef {Object} Category
 * @property {string} id            unique within a library, e.g. "music"
 * @property {string} label         shown in the UI, e.g. "Music"
 * @property {string} folder        subfolder under the library, e.g. "audio/Music"
 * @property {string} colour        hex accent, e.g. "#F5920B"
 * @property {string} icon          lucide icon name, e.g. "flame"
 * @property {"loop"|"one-shot"} behaviour  loop = a forge dial; one-shot = an Echo pad
 * @property {number}   [fadeSec]  crossfade length on track change, default 1.2s
 * @property {Mood[]}   [moods]    one level of subfolders under this category's folder
 */

/**
 * @typedef {Object} StateLink
 * @property {string} id
 * @property {string} label
 * @property {boolean} [cool]
 * @property {Object.<string, {track:string, vol:number, playing:boolean}>} snapshot
 */

/**
 * @typedef {Object} Library
 * @property {string} id
 * @property {string} name
 * @property {Category[]} categories
 * @property {StateLink[]} [stateLinks]
 */

/**
 * @typedef {Object} Track
 * @property {string} name          filename without extension
 * @property {string} file          path relative to the category folder (may include a mood subfolder, e.g. "Combat/Vulcan.mp3")
 * @property {string} category      category id it was found under
 * @property {string} mood          mood id it was found under, "general" for root files
 * @property {number|null} durationSec
 */

export const AUDIO_EXT = ['.mp3', '.wav', '.ogg', '.flac', '.m4a', '.aac', '.opus'];
