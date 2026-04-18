# LABYRINTH OF AZATHOR

A single-file Doom-style raycasting FPS, hand-built in HTML5 Canvas 2D.
Three chapters, fifteen levels, six demonic bosses, four weapons of war.

> The Royal Division sent seven men before you.
> None returned.

---

## Quick start

Just open `index.html` in any modern browser. No build step, no
dependencies, no server required.

If you prefer, you can serve the folder with a static server:

```sh
python -m http.server 8000
# then visit http://localhost:8000
```

A modern browser is required — Chrome, Firefox, Edge, or Safari (recent
versions). The game uses Canvas 2D, Web Audio, Pointer Lock, and
LocalStorage.

---

## Controls

| Action               | Key                            |
| -------------------- | ------------------------------ |
| Move                 | `W A S D` (or arrow keys)      |
| Look                 | Mouse                          |
| Sprint / Shield      | `Shift` (sprint while moving, shield while still) |
| Fire                 | `Space` or left click          |
| Weapon select        | `1` `2` `3` `4`                |
| Cycle weapons        | `Q` / `E`                      |
| Tracker (toggle)     | `Tab` — shows path to nearest enemy or to exit |
| Full-screen map      | `M`                            |
| Quicksave            | `F5`                           |
| Quickload            | `F9`                           |
| Pause / Menu         | `Esc`                          |

### Cheats (type on main menu)

- `CHEAT`  — unlocks all 15 levels and all weapons
- `GUN`    — enables unlimited ammo for the rest of the session
- `HEALTH` — toggles invincibility (god mode); type again to turn off

---

## Game features

- **15 hand-designed levels** across three themed chapters: The
  Labyrinth (stone/brick), The Abyss (metal/void), and The Infernal
  Court (hell).
- **6 boss fights** — each with a unique sprite, scripted arena, and
  oversized HP bar.
- **4 weapons** — Pistol (precise), Shotgun (close-range pellets),
  Plasma Rifle (rapid energy), Rocket Launcher (splash + wall destruction).
- **8-directional sprite enemies** with z-buffer wall occlusion,
  distance darkening, hurt flash, and death fade — all composited onto
  an offscreen canvas so transparent PNG edges stay clean.
- **Procedural maze generation** (recursive backtracker) plus carved
  rooms and a guaranteed boss arena near the exit.
- **Destructible walls** — rockets crack walls on first hit, blow them
  open on second.
- **Ten-track procedural soundtrack** and full SFX engine driven by
  Web Audio oscillators (no audio samples — every sound is synthesised).
- **Difficulty levels**: Easy, Normal, Hard, Nightmare — affects enemy
  HP, damage, speed, and projectile speed.
- **Achievement system** with toast notifications (boss kills, kill
  milestones, accuracy, no-damage runs, speedruns, etc.).
- **Per-level statistics** — kills, accuracy, time, damage taken; plus
  best-time tracking with a NEW BEST badge.
- **Quicksave / quickload** at any time during play (`F5` / `F9`).
- **Auto-pause** on focus loss / tab hidden — never get hammered while
  alt-tabbed.
- **Configurable** brightness, FOV (60–110°), mouse sensitivity, hit
  markers, damage numbers, and FPS counter.

---

## File layout

```
index.html               Loads scripts in dependency order
js/
  constants.js           STATE enum, WEAPONS, ENEMY_TYPES
  audio.js               Web Audio SFX + procedural music
  textures.js            Procedural wall/floor textures, decals
  campaign.js            CAMPAIGN[15] level data + story text
  maze.js                Maze generation, entity spawning, BFS pathfinding
  combat.js              Fire, damage, projectiles, explosions
  sprites.js             Bitmap sprite loader, billboard compositing
  polish.js              Difficulty, achievements, toasts, hit markers,
                         damage numbers, splash, confirm dialog,
                         quicksave, FPS counter, brightness
  render.js              Raycaster (DDA), HUD, minimap, full-screen map
  ui.js                  All menu / screen draw functions
  game.js                Save system, input, main loop — boots the app
sprites/                 96 PNG enemy sprites (12 types × 8 directions)
```

---

## Save data

All progress is stored in `localStorage` under the key
`labyrinth_of_azathor_v2` (and `labyrinth_quicksave_v1` for quicksaves).
Use the **RESET SAVE** menu option (or open browser devtools and clear
LocalStorage) to wipe it.

The save is forward-compatible — new fields added in updates are merged
in with default values, so old saves keep working.

---

## Credits

- **Code & design** — Opus Games
- **Art** — every sprite hand-pixelled, every wall procedurally generated
- **Music & SFX** — Web Audio oscillators, zero samples
- **Engine** — DDA raycaster, recursive-backtracker mazes, sprite z-buffer
- **Special thanks** — id Software, John Carmack, John Romero
- **In memory of** — every marine who could not find the exit

---

## License

Source is released under the **MIT License**. Sprite assets generated
via [PixelLab](https://pixellab.ai) — see their license for terms.

```
Copyright (c) 2026 Opus Games

Permission is hereby granted, free of charge, to any person obtaining
a copy of this software and associated documentation files (the
"Software"), to deal in the Software without restriction, including
without limitation the rights to use, copy, modify, merge, publish,
distribute, sublicense, and/or sell copies of the Software, and to
permit persons to whom the Software is furnished to do so, subject to
the following conditions:

The above copyright notice and this permission notice shall be
included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED. IN NO EVENT SHALL THE AUTHORS BE LIABLE FOR ANY
CLAIM, DAMAGES OR OTHER LIABILITY ARISING FROM, OUT OF OR IN
CONNECTION WITH THE SOFTWARE.
```
