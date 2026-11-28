<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/banner-dark.svg" />
  <source media="(prefers-color-scheme: light)" srcset="docs/media/banner-light.svg" />
  <img alt="CHRONOGLASS — Time Moves Only When You Move" src="docs/media/banner-dark.svg" width="100%" />
</picture>

<br />

<p>
  <a href="https://ereneser000-ops.github.io/CHRONOGLASS/">
    <img src="https://img.shields.io/badge/%E2%96%B6%20PLAY%20NOW%20IN%20BROWSER-LIVE%20WEBGL%20BUILD-ff1438?style=for-the-badge&labelColor=0d1017" alt="Play CHRONOGLASS in Browser" />
  </a>
</p>

<p>
  <a href="https://ereneser000-ops.github.io/CHRONOGLASS/"><img src="https://img.shields.io/badge/Live%20Demo-GitHub%20Pages-00e5ff?style=flat-square&labelColor=11131a" alt="Live Demo" /></a>
  <img src="https://img.shields.io/badge/Engine-Three.js%20WebGL-ffffff?style=flat-square&logo=threedotjs&logoColor=white&labelColor=11131a" alt="Three.js" />
  <img src="https://img.shields.io/badge/Zero--Install-%3C%201.5%20MB-ff1438?style=flat-square&labelColor=11131a" alt="Zero-Install < 1.5 MB" />
  <img src="https://img.shields.io/badge/Framerate-60%E2%80%93120%20FPS-00c896?style=flat-square&labelColor=11131a" alt="60-120 FPS" />
  <a href="./LICENSE"><img src="https://img.shields.io/badge/License-MIT-9ca3af?style=flat-square&labelColor=11131a" alt="MIT License" /></a>
</p>

</div>

**CHRONOGLASS** fuses the razor-sharp time-dilation tactics of *SUPERHOT* with the high-velocity parkour combat of *ULTRAKILL* and *Neon White* inside stark Swiss-brutalist chambers. Stand still and the world freezes to **0.04×** so you can read incoming bullet ribbons mid-air; sprint, wall-run, grapple, or slice with your Katana and reality surges to **1.00×** speed—100% procedurally generated in pure JavaScript, Three.js, and Web Audio with zero downloads.

---

## Visual Showcase

| Swiss Brutalist Menu Diorama | Slow-Mo Katana Deflection & Crystal Shatter |
| :---: | :---: |
| ![CHRONOGLASS Main Menu Diorama](docs/media/hero-menu.png) | ![CHRONOGLASS Slow-Motion Katana Combat](docs/media/action-combat.png) |

---

## Core Features

- **Movement-Coupled Time-Dilation Engine (`0.04×` – `1.00×`)** — World time scales continuously with player velocity, parkour momentum, look micro-pulses, and weapon actions, keeping mouse look razor-sharp even in near-frozen time.
- **Physical Crystal Shatter & Ballistics** — Faceted `MeshPhysicalMaterial` crystal enemies fracture into hundreds of pooled, bouncing shards (`768` shard pool + `256` slug ribbons + `24` railgun beams) on impact.
- **Katana Bullet Deflection & Mid-Air Weapon Snatch** — Slice incoming enemy projectiles back into their shooters with the **Katana**, throw spent firearms to stagger hostiles, and snatch airborne drops across **7 weapons** (*Fists, Katana, Pistol, Shotgun, Railgun, Akimbo SMG, Prism Charge*).
- **20-Chamber 3-Act Campaign & 3 Multi-Phase Bosses** — Fight through **Act I: White Gallery**, **Act II: Obsidian Tower**, and **Act III: Crimson Core**, culminating in sanctum duels against **The Warden**, **The Phantom**, and **The Architect**.
- **Kinetic Parkour Arsenal** — Chain vertical **Wall-Runs** into diagonal **Wall-Kicks**, fire the **`[E]` Kinetic Grapple** onto cyan anchor rings (or yank & disarm crystal enemies), and drop **Airborne Seismic Ground Slams**.
- **`D` → `SSS` Live Style System** — Stack airborne headshots, parries, shatters, and multikill chains to accelerate ability cooldowns and drive an adaptive, time-warped 16th-note Web Audio synth soundtrack.
- **Endless Overdrive Roguelite & Challenge Modifiers** — Draft from **12 upgrade cards** across escalating arena waves with Boss encounters every 5 waves, or enable **Katana Only**, **1.0× Hardcore**, and **Glass Cannon**.
- **1× Real-Time Cinematic Replay** — Every cleared chamber immediately plays back your entire run at full `1.0×` speed inside a `2.35:1` widescreen letterbox frame.

---

## Controls

| Input | Action |
| :--- | :--- |
| **`W` `A` `S` `D`** / Arrow Keys | Move *(drives world time forward)* |
| **Mouse** | Look *(1:1 responsiveness at any time-scale)* |
| **Left Click (`LMB`)** | Fire / Melee / **Katana Bullet Deflect** *(hold for Akimbo SMG)* |
| **Right Click (`RMB`)** or **`F`** | Snatch Airborne Weapon / Throw Equipped Weapon |
| **`E`** | **Kinetic Grapple** *(Anchor Rings, World Surfaces, or Enemy Yank & Disarm)* |
| **`Space`** | Jump · Hold along wall to **Wall-Run** + **`Space`** to **Wall-Kick** |
| **`Shift`** | Kinetic Dash *(2 charges)* |
| **`C`** or **`Ctrl`** | Power Slide *(grounded)* · **Seismic Ground Slam** *(airborne)* |
| **`R`** | Instant Chamber Restart |
| **`Esc`** or **`P`** | Pause / Settings |

---

## Technical Architecture & Local Setup

<details>
<summary><strong>Architecture &amp; Performance Engineering</strong></summary>
<br />

- **100% Procedural Asset Pipeline (`< 1.5 MB` Total):** All architectural concrete/marble/basalt/obsidian materials (`512px` Canvas2D generators), faceted humanoid crystal meshes, first-person viewmodels, UI overlays, and synth SFX/music (`AudioManager.js`) are synthesized at boot—zero external `.glb`, `.png`, or `.mp3` asset downloads.
- **Zero-GC Frame Loop:** Pre-allocated scratch `Vector3` / `Matrix4` / `Quaternion` math registers and `ObjectPool` buffers eliminate per-frame heap allocations for locked **60–120 FPS** gameplay.
- **Dual-Scene Post-Processing Pipeline:** `ACESFilmicToneMapping` world pass + isolated depth-cleared `viewmodelScene` composited through calibrated `UnrealBloomPass` (`threshold: 0.86`, `strength: 0.38`) and custom `ChronoFXShader` chromatic/vignette pulses.
- **Decoupled Vanilla ES Modules:** Clean separation across `src/core/` (EventBus, swept-capsule Physics, TimeSystem, SaveSystem), `src/gfx/`, `src/game/`, `src/world/`, `src/ui/`, and `src/audio/`.

</details>

<details>
<summary><strong>Local Development (<code>OYNA.bat</code> / Node.js)</strong></summary>
<br />

CHRONOGLASS uses native browser ES Modules and `importmap` with zero build step or `npm install` required.

```bash
# Clone the repository
git clone https://github.com/ereneser000-ops/CHRONOGLASS.git
cd CHRONOGLASS

# Option A — Cross-platform Node static server (opens http://127.0.0.1:8765/)
node server.js

# Option B — Windows one-click launcher (if running from local dev bundle)
OYNA.bat
```

</details>

---

## Contributing & License

Contributions, bug reports, and arena/card ideas are welcome—please read [CONTRIBUTING.md](./CONTRIBUTING.md) before submitting a pull request.

Released under the **[MIT License](./LICENSE)**.
