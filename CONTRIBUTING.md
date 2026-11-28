# Contributing to CHRONOGLASS

Thank you for your interest in contributing to **CHRONOGLASS**! The project is intentionally engineered as a zero-dependency, fast-loading procedural WebGL FPS.

## Architectural Principles

To keep the game running at a locked **60–120 FPS** in any modern desktop browser with a `< 5 MB` footprint, please preserve these invariants:

1. **Zero External Asset Bloat** — All textures, geometry, shaders, and audio are generated procedurally via Three.js, Canvas 2D, and Web Audio API (`src/gfx/`, `src/audio/`). Do not commit large binary textures, `.glb` models, or audio files.
2. **Zero Hot-Loop Heap Allocations** — Reuse pre-allocated scratch vectors/matrices (`Vector3`, `Matrix4`, `Quaternion`, `Color`) and `ObjectPool` instances inside per-frame `update()` paths.
3. **Relative Browser Paths Only** — Keep `index.html` import maps and ES module imports strictly relative (`./src/...`, `./vendor/...`) so builds run identically from root domains, subpaths (GitHub Pages), and local static servers.
4. **DOM HUD Guarding** — Only mutate HUD DOM nodes when underlying state (`ammo`, `styleRank`, `bossHp`, cooldowns) actually changes.

## Local Development

```bash
# 1. Clone the repository
git clone https://github.com/ereneser000-ops/CHRONOGLASS.git
cd CHRONOGLASS

# 2. Start the zero-dependency local dev server (defaults to http://127.0.0.1:8765/)
node server.js
```

## Pre-PR Verification

Before opening a pull request:

1. Run Node's syntax checker across modified modules:
   ```bash
   node --check src/main.js
   ```
2. Verify zero console errors and zero `NaN` transforms via `window.__CHRONO_DEBUG__.getDiagnostics()` in browser DevTools.
3. Confirm both Campaign and Endless Overdrive modes boot cleanly.

## License

By contributing to CHRONOGLASS, you agree that your contributions will be licensed under the [MIT License](./LICENSE).
