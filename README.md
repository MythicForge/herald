# Herald

A local, air-gapped TTRPG soundboard — **forge & anvil**. Runs on one machine, plays
audio through that machine's speakers, and hands out a web remote to every phone, tablet,
and laptop on your local network. No accounts, no cloud, no internet required.

- **Music & Ambience** — looping layers on molten *forge dials* (volume = heat).
- **Echoes** — instant one-shot effect pads.
- **State Links** — save a whole scene, recall it with one tap.

---

## Quick start

```bash
npm install          # installs server + web (one time)
npm run dev          # dev mode: Vite UI + Node server, hot reload
# — or —
npm start            # build the UI, then serve everything from Node
```

Then open the URL the server prints:

```
  Player  →  http://localhost:8080            (the machine wired to speakers)
  Remotes →  http://192.168.x.x:8080          (open on any phone/tablet on the LAN)
```

On the **Player** tab, click **Arm audio** once (browsers block sound until you interact).
That tab owns the audio graph — keep it open on the device connected to your speakers.

> **Requirements:** Node 18+. That's it.

---

## Making your own library

A **library** is one self-contained world of sound — e.g. a fantasy campaign kept apart
from a sci-fi one. Each library is just a folder on disk. To make one, you create a folder,
drop in a small `library.json`, and fill category subfolders with audio. No app, no editor,
no database.

### 1. Create the folder

Add a folder under `libraries/`. Its name is what you'll recognise it by:

```
libraries/
├─ Fantasy Campaign/          ← the starter library (already here)
└─ Sci-Fi Campaign/           ← your new one
```

### 2. Add `library.json`

Inside your new folder, create `library.json`. This file lists the **categories**
(Music, Ambience, Echoes, or whatever you invent) and where their audio lives:

```json
{
  "id": "sci-fi-campaign",
  "name": "Sci-Fi Campaign",
  "categories": [
    {
      "id": "music",
      "label": "Music",
      "folder": "audio/Music",
      "colour": "#5FB6CE",
      "icon": "flame",
      "behaviour": "loop"
    },
    {
      "id": "ambience",
      "label": "Ambience",
      "folder": "audio/Ambience",
      "colour": "#8E7CFF",
      "icon": "wind",
      "behaviour": "loop",
      "duckedBy": ["music"],
      "duckDb": -6
    },
    {
      "id": "echoes",
      "label": "Echoes",
      "folder": "audio/Echoes",
      "colour": "#C4360C",
      "icon": "zap",
      "behaviour": "one-shot"
    }
  ],
  "stateLinks": []
}
```

**Field reference**

| Field | Required | What it does |
|---|---|---|
| `id` | yes | Unique id for the library. Lowercase, no spaces (e.g. `sci-fi-campaign`). |
| `name` | yes | Display name shown in the header + library switcher. |
| `categories` | yes | The list of sound groups (see below). |
| `stateLinks` | no | Pre-baked scenes. Usually left `[]` — you save these live from the app. |

**Each category**

| Field | Required | What it does |
|---|---|---|
| `id` | yes | Unique within the library (e.g. `music`). |
| `label` | yes | Shown on the dial or section header. |
| `folder` | yes | Subfolder holding this category's audio, relative to the library folder (e.g. `audio/Music`). |
| `colour` | yes | Hex accent for the dial/pad (e.g. `#F5920B`). |
| `icon` | yes | A [Lucide](https://lucide.dev/icons) icon name (e.g. `flame`, `wind`, `swords`, `zap`). |
| `behaviour` | yes | `loop` → a continuous **forge dial**; `one-shot` → an **Echo pad**. |
| `duckedBy` | no | Category ids that quiet this one while they play (e.g. Ambience ducks under Music). *(active in Heat 3)* |
| `duckDb` | no | How far to duck, in dB (e.g. `-6`). *(active in Heat 3)* |

### 3. Create the audio subfolders

Make the subfolders your categories point at, then drop audio files in:

```
libraries/Sci-Fi Campaign/
├─ library.json
└─ audio/
   ├─ Music/          long looping tracks   → forge dials
   │   ├─ Nebula Drift.mp3
   │   └─ Reactor Core.flac
   ├─ Ambience/       environmental loops   → forge dials
   │   ├─ Engine Hum.ogg
   │   └─ Rain on Hull.wav
   └─ Echoes/         short one-shot SFX     → Echo pads
       ├─ Airlock.wav
       └─ Blaster.mp3
```

**Naming = labels.** The filename (without extension) is what shows in the app.
`Nebula Drift.mp3` appears as **Nebula Drift**. Name files how you want them read.

**Supported formats:** `.mp3` `.wav` `.ogg` `.flac` `.m4a` `.aac` `.opus`.
Most browsers play MP3/WAV/OGG everywhere; FLAC/M4A support varies by browser. If a track
won't play on a controller device, re-encode it to MP3. *(Automatic conversion arrives in
Heat 4.)*

### 4. Reload

Refresh the Player tab. Herald re-scans the folders on every request, so **new files show
up on reload — no restart needed.** If you have more than one library, a switcher appears
in the header.

---

## Rules of thumb

- **One library per world.** Keep campaigns isolated; switch between them in the header.
- **Loop vs one-shot** is the key choice: looping beds (music, rain, tavern) are `loop`
  dials; stingers (sword clash, thunder, door slam) are `one-shot` pads. Keep one-shots
  short — they're pre-decoded for zero-latency firing.
- **Subfolders inside a category** are fine to organise your files; every audio file found
  under the category folder is listed.
- **Back up a library** by copying its folder. Everything it needs is inside.

---

## How it's built

Monorepo, npm workspaces:

```
herald/
├─ server/      Node + Express — scans libraries/, streams audio, serves the UI
├─ web/         React + Vite — the forge UI (dials, pads, scenes)
├─ shared/      types shared by both sides
└─ libraries/   your worlds of sound (each a self-contained folder)
```

See [`herald-build-plan.md`](./herald-build-plan.md) for the full architecture and the
phased roadmap ("heats"). This repo currently implements **Heat 0 + Heat 1** (the MVP
soundboard). Multi-device sync over WebSocket, ducking, transitions, and packaging follow
in later heats.

**Everything stays on your machine and your LAN. Herald never phones home.**
