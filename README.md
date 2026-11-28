<div align="center">

# CHRONOGLASS

### **TIME MOVES WHEN YOU MOVE.**

*A brutalist, time-bending 3D parkour action FPS built with procedural Three.js & WebAudio — zero installs, instant browser play.*

<p>
  <a href="https://ereneser000-ops.github.io/CHRONOGLASS/">
    <img src="https://img.shields.io/badge/%E2%96%B6%20PLAY%20NOW-LIVE%20IN%20BROWSER-ff1438?style=for-the-badge&logo=googlechrome&logoColor=white" alt="Play CHRONOGLASS Now" />
  </a>
</p>

<p>
  <img src="https://img.shields.io/badge/Engine-Three.js%20WebGL-000000?style=flat-square&logo=threedotjs&logoColor=white" alt="Three.js" />
  <img src="https://img.shields.io/badge/Performance-60%2B%20FPS-00c896?style=flat-square" alt="60+ FPS" />
  <img src="https://img.shields.io/badge/Format-No--Install%20Web%20FPS-111216?style=flat-square" alt="No-Install Web FPS" />
  <img src="https://img.shields.io/badge/Footprint-%3C%201.5%20MB%20Procedural-2b313a?style=flat-square" alt="Under 1.5 MB" />
  <a href="./LICENSE">
    <img src="https://img.shields.io/badge/License-MIT-blue?style=flat-square" alt="MIT License" />
  </a>
</p>

</div>

---

## Screenshots

| Main Menu — Swiss Brutalist Diorama | In-Game Action — Time-Dilated Combat |
| :---: | :---: |
| ![CHRONOGLASS Main Menu](docs/menu.png) | ![CHRONOGLASS In-Game Action](docs/gameplay.png) |

---

## Overview

**CHRONOGLASS** fuses the tactical slow-motion tension of *SUPERHOT* with the high-velocity parkour flow of *Neon White* and *ULTRAKILL*. Stand still and time crawls to **0.04×**, letting you read incoming bullet trajectories mid-air; sprint, wall-run, grapple, or slice and the world surges back to **1.0×** real-time.

Every surface, faceted crystal enemy, weapon model, bloom shader, and adaptive synth soundtrack is **100% procedurally generated** in pure JavaScript, Three.js, and WebAudio—loading in under a second directly in your browser.

---

## Key Features

- **20 Handcrafted Chambers Across 3 Distinct Biomes**
  - **Act I — White Gallery (`01–07`):** Sunlit brutalist concrete and alabaster halls.
  - **Act II — Obsidian Tower (`08–14`):** Vertical basalt monoliths and brushed-gold shafts.
  - **Act III — Crimson Core (`15–20`):** High-contrast energy conduits and zero-margin arenas.
- **3 Multi-Phase Boss Encounters** — Face **The Warden**, **The Phantom**, and **The Architect** (complete with destructible shield pylons and escalating attack phases).
- **Kinetic Parkour Movement** — Chain **Wall-Runs & Diagonal Wall-Kicks**, **`[E]` Kinetic Grapple** (swing from cyan anchor rings or yank & disarm enemies), **Airborne Seismic Ground Slams**, **Double Dash**, and **Power Slides**.
- **Katana Bullet Deflection & 7 Weapons** — Slice incoming slugs back at enemies with the **Katana**, or snatch mid-air **Pistol**, **Shotgun**, **Railgun**, **Akimbo SMG**, and **Prism Charge Grenades**.
- **Live Style Rank System (`D` → `SSS`)** — Stack airborne kills, parries, shatters, and multikill chains to boost movement cooldowns and intensify the adaptive WebAudio synth pulse.
- **1× Real-Time Cinematic Replay** — Watch every cleared chamber played back seamlessly at full real-time speed in 2.35:1 widescreen letterbox.
- **Endless Overdrive & Challenge Modifiers** — Test your ceiling in a roguelite wave mode with **12 upgrade cards** and Boss waves every 5 rounds, or toggle **Katana Only**, **1.0× Hardcore**, and **Glass Cannon**.

---

## Controls

| Input | Action |
| :--- | :--- |
| **`W` `A` `S` `D`** / Arrow Keys | Move *(drives time forward)* |
| **Mouse** | Look *(full responsiveness even at `0.04×` slow-mo)* |
| **Left Click (`LMB`)** | Fire / Melee / **Katana Bullet Deflect** *(hold for Akimbo SMG)* |
| **Right Click (`RMB`)** or **`F`** | Snatch Weapon / Throw Equipped Weapon |
| **`E`** | **Kinetic Grapple** *(Anchor Rings, Surfaces, or Enemy Yank & Disarm)* |
| **`Space`** | Jump / Hold along wall to **Wall-Run** + **`Space`** to **Wall-Kick** |
| **`Shift`** | Kinetic Dash *(2 charges)* |
| **`C`** or **`Ctrl`** | Slide *(grounded)* / **Seismic Ground Slam** *(airborne)* |
| **`R`** | Instant Chamber Restart |
| **`Esc`** or **`P`** | Pause Menu |

---

## Play Online or Run Locally

### Play Immediately (Recommended)
Open **[https://ereneser000-ops.github.io/CHRONOGLASS/](https://ereneser000-ops.github.io/CHRONOGLASS/)** in any modern desktop browser with WebGL support.

### Run Locally
```bash
git clone https://github.com/ereneser000-ops/CHRONOGLASS.git
cd CHRONOGLASS
node server.js
```
Then open `http://127.0.0.1:8765/` in your browser.

---

## License

Released under the **[MIT License](./LICENSE)**.
