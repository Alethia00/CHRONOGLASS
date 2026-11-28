import { LEVEL_META } from '../config.js';

// Diverse non-boss arenas spanning all 3 Acts (White Gallery, Obsidian Tower, Crimson Core)
export const ROGUELITE_ARENA_INDICES = Object.freeze([
  1, 3, 4, 5,
  7, 8, 9, 10, 11, 12,
  14, 15, 16, 17, 18,
]);

function createPerimeterWalls(halfW, halfD, height = 7, mat = 'concrete') {
  const t = 1.0;
  const cy = height * 0.5;
  return [
    { pos: [0, cy, -(halfD + t * 0.5)], size: [halfW * 2 + t * 2, height, t], mat, collider: true },
    { pos: [0, cy, halfD + t * 0.5], size: [halfW * 2 + t * 2, height, t], mat, collider: true },
    { pos: [-(halfW + t * 0.5), cy, 0], size: [t, height, halfD * 2], mat, collider: true },
    { pos: [halfW + t * 0.5, cy, 0], size: [t, height, halfD * 2], mat, collider: true },
  ];
}

function createStairsZ(cx, width, zTopEdge, dirZ, topHeight, steps, treadDepth, mat = 'concrete') {
  const blocks = [];
  const stepH = topHeight / steps;
  for (let i = 1; i <= steps; i++) {
    const h = topHeight - i * stepH;
    if (h <= 0.01) continue;
    const z = zTopEdge + dirZ * (i - 0.5) * treadDepth;
    blocks.push({
      pos: [cx, h * 0.5, z],
      size: [width, h, treadDepth],
      mat,
      collider: true,
    });
  }
  return blocks;
}

function createStairsX(cz, width, xTopEdge, dirX, topHeight, steps, treadDepth, mat = 'concrete') {
  const blocks = [];
  const stepH = topHeight / steps;
  for (let i = 1; i <= steps; i++) {
    const h = topHeight - i * stepH;
    if (h <= 0.01) continue;
    const x = xTopEdge + dirX * (i - 0.5) * treadDepth;
    blocks.push({
      pos: [x, h * 0.5, cz],
      size: [treadDepth, h, width],
      mat,
      collider: true,
    });
  }
  return blocks;
}

function makeBlueprint(idx, spec) {
  const meta = LEVEL_META[idx] || {
    index: idx,
    code: String(idx + 1).padStart(2, '0'),
    act: idx < 7 ? 1 : idx < 14 ? 2 : 3,
    bossId: null,
    title: `CHAMBER ${idx + 1}`,
    subtitle: '',
    parTimes: [18, 28, 42, 65],
  };
  return {
    index: meta.index,
    code: meta.code,
    act: meta.act,
    bossId: spec.bossId !== undefined ? spec.bossId : (meta.bossId || null),
    title: meta.title,
    subtitle: meta.subtitle,
    parTimes: meta.parTimes,
    grappleAnchors: [],
    ...spec,
  };
}

// Reusable calibrated themes for Act II (Obsidian Tower) & Act III (Crimson Core)
const THEME_OBSIDIAN_TOWER = {
  bg: 0x0e1118,
  fogDensity: 0.013,
  sunPos: [20, 42, 18],
  sunColor: 0xffe4b8,
  sunIntensity: 2.15,
  fillColor: 0x5c80b8,
  groundBounce: 0x384868,
  ambientIntensity: 0.78,
};

const THEME_OBSIDIAN_NIGHT = {
  bg: 0x0b0f1a,
  fogDensity: 0.011,
  sunPos: [28, 48, -22],
  sunColor: 0xdbe9ff,
  sunIntensity: 2.25,
  fillColor: 0x6b89c4,
  groundBounce: 0x344464,
  ambientIntensity: 0.80,
};

const THEME_CRIMSON_CORE = {
  bg: 0x161218,
  fogDensity: 0.012,
  sunPos: [18, 46, 16],
  sunColor: 0xfff0f2,
  sunIntensity: 2.35,
  fillColor: 0xc24864,
  groundBounce: 0x4c2e3d,
  ambientIntensity: 0.78,
};

export const ARENA_BLUEPRINTS = [
  // =========================================================================
  // ACT I — WHITE GALLERY (Indices 0..6, culminating in 07 THE WARDEN)
  // =========================================================================

  // 01: THE ATRIUM
  makeBlueprint(0, {
    theme: {
      bg: 0xeae5dc,
      fogDensity: 0.012,
      sunPos: [22, 38, 16],
      sunColor: 0xffefd6,
      sunIntensity: 2.55,
      fillColor: 0x84a5d6,
      groundBounce: 0x8ea4c6,
      ambientIntensity: 0.74,
    },
    playerSpawn: { pos: [0, 0, 10.5], yaw: 0, startWeapon: 'FISTS' },
    grappleAnchors: [
      [-6.5, 4.6, -2.5],
      [6.5, 4.6, -2.5],
    ],
    blocks: [
      { pos: [0, -0.5, 0], size: [28, 1, 28], mat: 'alabaster', collider: true },
      ...createPerimeterWalls(14, 14, 7.5, 'concrete'),
      // Central stepped dais (0.4m steps)
      { pos: [0, 0.2, 0], size: [8, 0.4, 8], mat: 'marble', collider: true },
      { pos: [0, 0.6, 0], size: [5, 0.4, 5], mat: 'alabaster', collider: true },
      // Symmetrical Brutalist pillars
      { pos: [-7.5, 3.25, -7.5], size: [1.6, 6.5, 1.6], mat: 'concrete', collider: true },
      { pos: [7.5, 3.25, -7.5], size: [1.6, 6.5, 1.6], mat: 'concrete', collider: true },
      { pos: [-7.5, 3.25, 7.5], size: [1.6, 6.5, 1.6], mat: 'concrete', collider: true },
      { pos: [7.5, 3.25, 7.5], size: [1.6, 6.5, 1.6], mat: 'concrete', collider: true },
      // Overhead skylight frame + accent strips
      { pos: [0, 6.6, -7.5], size: [16.6, 0.8, 1.2], mat: 'alabaster', collider: true },
      { pos: [0, 6.6, 7.5], size: [16.6, 0.8, 1.2], mat: 'alabaster', collider: true },
      { pos: [0, 4.8, -13.92], size: [10, 0.16, 0.1], mat: 'gold', collider: false },
      { pos: [0, 0.81, 0], size: [4.8, 0.02, 4.8], mat: 'marble', collider: false },
      // Gallery architectural wall relief ribs (non-colliding)
      { pos: [-7.5, 3.7, -13.92], size: [0.32, 6.8, 0.14], mat: 'dark', collider: false },
      { pos: [7.5, 3.7, -13.92], size: [0.32, 6.8, 0.14], mat: 'dark', collider: false },
      { pos: [-13.92, 3.7, -7.5], size: [0.14, 6.8, 0.32], mat: 'dark', collider: false },
      { pos: [-13.92, 3.7, 7.5], size: [0.14, 6.8, 0.32], mat: 'dark', collider: false },
      { pos: [13.92, 3.7, -7.5], size: [0.14, 6.8, 0.32], mat: 'dark', collider: false },
      { pos: [13.92, 3.7, 7.5], size: [0.14, 6.8, 0.32], mat: 'dark', collider: false },
    ],
    pickups: [
      { weaponId: 'PISTOL', pos: [-10.5, 0, 3.5], ammo: 4 },
    ],
    waves: [
      [
        { archetype: 'STRIKER', pos: [0, 0.8, 0], yaw: 0 },
        { archetype: 'STRIKER', pos: [-4.5, 0, -8.5], yaw: 0 },
        { archetype: 'STRIKER', pos: [4.5, 0, -8.5], yaw: 0 },
      ],
    ],
    rogueliteSpawns: [
      [0, 0.8, 0], [-4.5, 0, -8.5], [4.5, 0, -8.5],
      [-10.5, 0, -4], [10.5, 0, -4], [-10.5, 0, 4], [10.5, 0, 4], [0, 0, -10.5],
    ],
  }),

  // 02: SUBWAY CORRIDOR
  makeBlueprint(1, {
    theme: { bg: 0xd9dfe6, fogDensity: 0.018, sunPos: [12, 34, 24], sunColor: 0xf4f8ff },
    playerSpawn: { pos: [0, 0, 16.5], yaw: 0, startWeapon: 'PISTOL' },
    grappleAnchors: [
      [0, 4.6, 4.0],
      [0, 4.6, -8.0],
    ],
    blocks: [
      { pos: [0, -0.5, 0], size: [18, 1, 40], mat: 'concrete', collider: true },
      ...createPerimeterWalls(9, 20, 6.8, 'concrete'),
      // Side boarding platforms (0.4m step-up) — clean outer walls for wall-running
      { pos: [-6.5, 0.2, 0], size: [5.0, 0.4, 38], mat: 'alabaster', collider: true },
      { pos: [6.5, 0.2, 0], size: [5.0, 0.4, 38], mat: 'alabaster', collider: true },
      // Rhythmic concrete pillars
      { pos: [-4.5, 3.4, -12], size: [1.0, 6.0, 1.0], mat: 'dark', collider: true },
      { pos: [4.5, 3.4, -12], size: [1.0, 6.0, 1.0], mat: 'dark', collider: true },
      { pos: [-4.5, 3.4, -4], size: [1.0, 6.0, 1.0], mat: 'dark', collider: true },
      { pos: [4.5, 3.4, -4], size: [1.0, 6.0, 1.0], mat: 'dark', collider: true },
      { pos: [-4.5, 3.4, 4], size: [1.0, 6.0, 1.0], mat: 'dark', collider: true },
      { pos: [4.5, 3.4, 4], size: [1.0, 6.0, 1.0], mat: 'dark', collider: true },
      { pos: [-4.5, 3.4, 12], size: [1.0, 6.0, 1.0], mat: 'dark', collider: true },
      { pos: [4.5, 3.4, 12], size: [1.0, 6.0, 1.0], mat: 'dark', collider: true },
      // Low central transit barriers
      { pos: [0, 0.55, -2], size: [1.8, 1.1, 1.1], mat: 'dark', collider: true },
      { pos: [0, 0.55, 8], size: [1.8, 1.1, 1.1], mat: 'dark', collider: true },
      // Overhead concrete ribs + cyan light strips
      { pos: [0, 6.0, -12], size: [18, 0.8, 0.9], mat: 'concrete', collider: true },
      { pos: [0, 6.0, -4], size: [18, 0.8, 0.9], mat: 'concrete', collider: true },
      { pos: [0, 6.0, 4], size: [18, 0.8, 0.9], mat: 'concrete', collider: true },
      { pos: [0, 6.0, 12], size: [18, 0.8, 0.9], mat: 'concrete', collider: true },
      { pos: [-4.05, 0.41, 0], size: [0.14, 0.02, 37.5], mat: 'cyan', collider: false },
      { pos: [4.05, 0.41, 0], size: [0.14, 0.02, 37.5], mat: 'cyan', collider: false },
    ],
    pickups: [
      { weaponId: 'SHOTGUN', pos: [-7.0, 0.4, 8], ammo: 2 },
      { weaponId: 'KATANA', pos: [7.0, 0.4, 0], ammo: 0 },
    ],
    waves: [
      [
        { archetype: 'STRIKER', pos: [-7.0, 0.4, -4], yaw: 0 },
        { archetype: 'STRIKER', pos: [7.0, 0.4, -8], yaw: 0 },
        { archetype: 'BREACHER', pos: [0, 0, -6], yaw: 0 },
        { archetype: 'STRIKER', pos: [0, 0, -15], yaw: 0 },
      ],
      [
        { archetype: 'RUSHER', pos: [-2.2, 0, -15], yaw: 0 },
        { archetype: 'RUSHER', pos: [2.2, 0, -15], yaw: 0 },
        { archetype: 'BREACHER', pos: [-7.0, 0.4, 0], yaw: 0 },
        { archetype: 'ENFORCER', pos: [0, 0, -10], yaw: 0 },
      ],
    ],
    rogueliteSpawns: [
      [-7.0, 0.4, -4], [7.0, 0.4, -4], [-7.0, 0.4, -12], [7.0, 0.4, -12],
      [0, 0, -6], [0, 0, -14], [-2.0, 0, -10], [2.0, 0, 2],
    ],
  }),

  // 03: KATANA DOJO
  makeBlueprint(2, {
    theme: {
      bg: 0xefe5d8,
      fogDensity: 0.011,
      sunPos: [26, 36, 14],
      sunColor: 0xffe4c2,
      sunIntensity: 2.6,
      fillColor: 0x7e9ec9,
      groundBounce: 0x899cb8,
      ambientIntensity: 0.72,
    },
    playerSpawn: { pos: [0, 0, 10], yaw: 0, startWeapon: 'KATANA' },
    grappleAnchors: [
      [-7.5, 4.6, -6.5],
      [7.5, 4.6, -6.5],
    ],
    blocks: [
      { pos: [0, -0.5, 0], size: [26, 1, 26], mat: 'alabaster', collider: true },
      ...createPerimeterWalls(13, 13, 6.8, 'alabaster'),
      // Central raised marble mat (0.36m step-up)
      { pos: [0, 0.18, 0], size: [12, 0.36, 12], mat: 'marble', collider: true },
      // 4 obsidian shoji-monolith cover blocks
      { pos: [-8.5, 1.2, -3.5], size: [1.8, 2.4, 1.8], mat: 'dark', collider: true },
      { pos: [8.5, 1.2, -3.5], size: [1.8, 2.4, 1.8], mat: 'dark', collider: true },
      { pos: [-8.5, 1.2, 3.5], size: [1.8, 2.4, 1.8], mat: 'dark', collider: true },
      { pos: [8.5, 1.2, 3.5], size: [1.8, 2.4, 1.8], mat: 'dark', collider: true },
      // Crimson dojo wall monolith + dark architectural frame + gold floor inlay (non-colliding)
      { pos: [0, 2.8, -12.8], size: [5.5, 5.6, 0.3], mat: 'crimson', collider: false },
      { pos: [-2.95, 2.85, -12.82], size: [0.36, 5.8, 0.36], mat: 'dark', collider: false },
      { pos: [2.95, 2.85, -12.82], size: [0.36, 5.8, 0.36], mat: 'dark', collider: false },
      { pos: [0, 5.72, -12.82], size: [6.26, 0.34, 0.38], mat: 'dark', collider: false },
      { pos: [0, 0.37, 0], size: [11.6, 0.02, 0.16], mat: 'gold', collider: false },
      { pos: [0, 0.37, 0], size: [0.16, 0.02, 11.6], mat: 'gold', collider: false },
      // Shoji rhythmic wall battens along east & west walls (non-colliding)
      { pos: [-12.92, 3.3, -6.5], size: [0.14, 6.2, 0.24], mat: 'dark', collider: false },
      { pos: [-12.92, 3.3, 0.0], size: [0.14, 6.2, 0.24], mat: 'dark', collider: false },
      { pos: [-12.92, 3.3, 6.5], size: [0.14, 6.2, 0.24], mat: 'dark', collider: false },
      { pos: [12.92, 3.3, -6.5], size: [0.14, 6.2, 0.24], mat: 'dark', collider: false },
      { pos: [12.92, 3.3, 0.0], size: [0.14, 6.2, 0.24], mat: 'dark', collider: false },
      { pos: [12.92, 3.3, 6.5], size: [0.14, 6.2, 0.24], mat: 'dark', collider: false },
    ],
    pickups: [
      { weaponId: 'KATANA', pos: [-9.5, 0, 0], ammo: 0 },
    ],
    waves: [
      [
        { archetype: 'STRIKER', pos: [-6, 0, -8], yaw: 0 },
        { archetype: 'STRIKER', pos: [-2.2, 0.36, -4], yaw: 0 },
        { archetype: 'STRIKER', pos: [2.2, 0.36, -4], yaw: 0 },
        { archetype: 'STRIKER', pos: [6, 0, -8], yaw: 0 },
        { archetype: 'BREACHER', pos: [0, 0, -10], yaw: 0 },
      ],
      [
        { archetype: 'RUSHER', pos: [-9.5, 0, -9], yaw: 0 },
        { archetype: 'RUSHER', pos: [9.5, 0, -9], yaw: 0 },
        { archetype: 'STRIKER', pos: [-3.5, 0.36, -3.5], yaw: 0 },
        { archetype: 'STRIKER', pos: [3.5, 0.36, -3.5], yaw: 0 },
        { archetype: 'SNIPER', pos: [0, 0, -10.5], yaw: 0 },
      ],
    ],
    rogueliteSpawns: [
      [-6, 0, -8], [6, 0, -8], [-2.5, 0.36, -3.5], [2.5, 0.36, -3.5],
      [-9.5, 0, -9], [9.5, 0, -9], [-10.5, 0, 0], [10.5, 0, 0], [0, 0, -10.5],
    ],
  }),

  // 04: GLASS BRIDGE (Introduces TWIN SMGS + Grapple Anchor Rings)
  makeBlueprint(3, {
    theme: { bg: 0xebeef4, fogDensity: 0.014, sunPos: [-18, 42, 22], sunColor: 0xf7fbff },
    playerSpawn: { pos: [0, 2.0, 14.5], yaw: 0, startWeapon: 'PISTOL' },
    grappleAnchors: [
      [-7.5, 5.4, 0],
      [7.5, 5.4, 0],
      [0, 5.8, -8.5],
    ],
    blocks: [
      { pos: [0, -0.5, 0], size: [28, 1, 36], mat: 'dark', collider: true },
      ...createPerimeterWalls(14, 18, 9.0, 'concrete'),
      // South & North elevated decks (y = 2.0)
      { pos: [0, 1.0, 14.0], size: [28, 2.0, 8.0], mat: 'concrete', collider: true },
      { pos: [0, 1.0, -14.0], size: [28, 2.0, 8.0], mat: 'concrete', collider: true },
      // Central suspended glass bridge (y = 2.0)
      { pos: [0, 1.85, 0], size: [5.6, 0.3, 20.0], mat: 'glass', collider: true },
      { pos: [-2.65, 2.3, 0], size: [0.25, 0.6, 19.6], mat: 'glass', collider: true },
      { pos: [2.65, 2.3, 0], size: [0.25, 0.6, 19.6], mat: 'glass', collider: true },
      // Wide flanking stairs (0.4m steps) connecting decks & lower court
      ...createStairsZ(-10.5, 4.0, 10.0, -1, 2.0, 5, 1.0, 'alabaster'),
      ...createStairsZ(10.5, 4.0, 10.0, -1, 2.0, 5, 1.0, 'alabaster'),
      ...createStairsZ(-10.5, 4.0, -10.0, 1, 2.0, 5, 1.0, 'alabaster'),
      ...createStairsZ(10.5, 4.0, -10.0, 1, 2.0, 5, 1.0, 'alabaster'),
      // Lower court cover blocks & elevated wall-run slabs
      { pos: [-7.0, 1.4, 0], size: [1.6, 2.8, 1.6], mat: 'concrete', collider: true },
      { pos: [7.0, 1.4, 0], size: [1.6, 2.8, 1.6], mat: 'concrete', collider: true },
      { pos: [0, 0.02, 0], size: [1.0, 0.04, 18.0], mat: 'crimson', collider: false },
    ],
    pickups: [
      { weaponId: 'SMG', pos: [0, 2.0, 6.5], ammo: 24 },
      { weaponId: 'KATANA', pos: [0, 2.0, 1.5], ammo: 0 },
      { weaponId: 'RAILGUN', pos: [-10.5, 0, 0], ammo: 2 },
      { weaponId: 'SHOTGUN', pos: [10.5, 0, 0], ammo: 2 },
    ],
    waves: [
      [
        { archetype: 'STRIKER', pos: [-1.2, 2.0, -4.0], yaw: 0 },
        { archetype: 'STRIKER', pos: [1.2, 2.0, -6.5], yaw: 0 },
        { archetype: 'BREACHER', pos: [-10.0, 0, -2.5], yaw: 0 },
        { archetype: 'BREACHER', pos: [10.0, 0, -2.5], yaw: 0 },
        { archetype: 'SNIPER', pos: [0, 2.0, -14.5], yaw: 0 },
      ],
      [
        { archetype: 'ENFORCER', pos: [0, 2.0, -12.5], yaw: 0 },
        { archetype: 'RUSHER', pos: [-5.5, 0, 3.0], yaw: 0 },
        { archetype: 'RUSHER', pos: [5.5, 0, 3.0], yaw: 0 },
        { archetype: 'STRIKER', pos: [-10.0, 0, -3.0], yaw: 0 },
        { archetype: 'SNIPER', pos: [8.0, 2.0, -14.5], yaw: 0 },
      ],
    ],
    rogueliteSpawns: [
      [0, 2.0, -4.0], [0, 2.0, -13.5], [-8.0, 2.0, -13.5], [8.0, 2.0, -13.5],
      [-10.5, 0, -2.5], [10.5, 0, -2.5], [-10.5, 0, 2.5], [10.5, 0, 2.5],
      [-4.5, 0, 0], [4.5, 0, 0],
    ],
  }),

  // 05: BRUTALIST GALLERY (Main Menu Scenic Diorama target)
  makeBlueprint(4, {
    theme: {
      bg: 0xe8e3da,
      fogDensity: 0.012,
      sunPos: [22, 44, -10],
      sunColor: 0xfff1dc,
      sunIntensity: 2.55,
      fillColor: 0x82a1d1,
      groundBounce: 0x8ea3c2,
      ambientIntensity: 0.74,
    },
    playerSpawn: { pos: [0, 0, 11.5], yaw: 0, startWeapon: 'SHOTGUN' },
    grappleAnchors: [
      [-9.0, 5.4, -4.0],
      [9.0, 5.4, -4.0],
      [0, 5.6, 2.0],
    ],
    blocks: [
      { pos: [0, -0.5, 0], size: [30, 1, 30], mat: 'alabaster', collider: true },
      ...createPerimeterWalls(15, 15, 8.5, 'concrete'),
      // Elevated marble balconies (y = 2.0)
      { pos: [-11.5, 1.0, -2.0], size: [7.0, 2.0, 22.0], mat: 'marble', collider: true },
      { pos: [11.5, 1.0, -2.0], size: [7.0, 2.0, 22.0], mat: 'marble', collider: true },
      { pos: [0, 1.0, -11.5], size: [16.0, 2.0, 5.0], mat: 'marble', collider: true },
      // South stairs up to balconies (0.4m steps)
      ...createStairsZ(-11.5, 5.0, 9.0, 1, 2.0, 5, 1.0, 'concrete'),
      ...createStairsZ(11.5, 5.0, 9.0, 1, 2.0, 5, 1.0, 'concrete'),
      // Gallery sculptural plinths on ground floor
      { pos: [-4.2, 0.9, 1.0], size: [1.8, 1.8, 1.8], mat: 'dark', collider: true },
      { pos: [4.2, 0.9, 1.0], size: [1.8, 1.8, 1.8], mat: 'dark', collider: true },
      { pos: [0, 1.1, -4.5], size: [2.4, 2.2, 1.6], mat: 'concrete', collider: true },
      // Gold museum accents
      { pos: [-8.02, 2.0, -2.0], size: [0.06, 0.14, 21.8], mat: 'gold', collider: false },
      { pos: [8.02, 2.0, -2.0], size: [0.06, 0.14, 21.8], mat: 'gold', collider: false },
    ],
    pickups: [
      { weaponId: 'SMG', pos: [-4.5, 0, 6.0], ammo: 24 },
      { weaponId: 'KATANA', pos: [4.5, 0, 6.0], ammo: 0 },
      { weaponId: 'RAILGUN', pos: [0, 2.0, -11.5], ammo: 2 },
    ],
    waves: [
      [
        { archetype: 'BREACHER', pos: [-11.5, 2.0, -2.0], yaw: 0 },
        { archetype: 'BREACHER', pos: [11.5, 2.0, -2.0], yaw: 0 },
        { archetype: 'STRIKER', pos: [-4.0, 0, -7.0], yaw: 0 },
        { archetype: 'STRIKER', pos: [4.0, 0, -7.0], yaw: 0 },
        { archetype: 'RUSHER', pos: [0, 0, -7.0], yaw: 0 },
      ],
      [
        { archetype: 'ENFORCER', pos: [0, 2.0, -11.5], yaw: 0 },
        { archetype: 'BREACHER', pos: [-11.5, 2.0, 3.0], yaw: 0 },
        { archetype: 'BREACHER', pos: [11.5, 2.0, 3.0], yaw: 0 },
        { archetype: 'RUSHER', pos: [-6.0, 0, -3.0], yaw: 0 },
        { archetype: 'RUSHER', pos: [6.0, 0, -3.0], yaw: 0 },
        { archetype: 'SNIPER', pos: [-11.5, 2.0, -10.0], yaw: 0 },
      ],
    ],
    rogueliteSpawns: [
      [-11.5, 2.0, -2.0], [11.5, 2.0, -2.0], [-11.5, 2.0, 3.0], [11.5, 2.0, 3.0],
      [0, 2.0, -11.5], [-4.5, 0, -6.5], [4.5, 0, -6.5], [0, 0, 2.0], [-6.0, 0, -2.0], [6.0, 0, -2.0],
    ],
  }),

  // 06: SERVER VAULT (Introduces PRISM CHARGE / GRENADE)
  makeBlueprint(5, {
    theme: { bg: 0xcfd6e0, fogDensity: 0.019, sunPos: [14, 38, 20], sunColor: 0xe8f6ff },
    playerSpawn: { pos: [-3.5, 0, 14.0], yaw: 0, startWeapon: 'RAILGUN' },
    grappleAnchors: [
      [-3.5, 5.2, -5.0],
      [3.5, 5.2, -5.0],
      [0, 5.2, 6.0],
    ],
    blocks: [
      { pos: [0, -0.5, 0], size: [28, 1, 34], mat: 'dark', collider: true },
      ...createPerimeterWalls(14, 17, 7.5, 'concrete'),
      // Server monoliths arranged in 3x3 grid leaving crisp sniper & wall-run aisles
      { pos: [-7.0, 2.2, -8.5], size: [2.2, 4.4, 4.4], mat: 'dark', collider: true },
      { pos: [0.0, 2.2, -8.5], size: [2.2, 4.4, 4.4], mat: 'dark', collider: true },
      { pos: [7.0, 2.2, -8.5], size: [2.2, 4.4, 4.4], mat: 'dark', collider: true },
      { pos: [-7.0, 2.2, -1.5], size: [2.2, 4.4, 4.4], mat: 'dark', collider: true },
      { pos: [0.0, 2.2, -1.5], size: [2.2, 4.4, 4.4], mat: 'dark', collider: true },
      { pos: [7.0, 2.2, -1.5], size: [2.2, 4.4, 4.4], mat: 'dark', collider: true },
      { pos: [-7.0, 2.2, 5.5], size: [2.2, 4.4, 4.4], mat: 'dark', collider: true },
      { pos: [0.0, 2.2, 5.5], size: [2.2, 4.4, 4.4], mat: 'dark', collider: true },
      { pos: [7.0, 2.2, 5.5], size: [2.2, 4.4, 4.4], mat: 'dark', collider: true },
      // Cyan server rack light strips
      { pos: [-7.0, 2.2, 7.75], size: [0.16, 3.6, 0.06], mat: 'cyan', collider: false },
      { pos: [0.0, 2.2, 7.75], size: [0.16, 3.6, 0.06], mat: 'cyan', collider: false },
      { pos: [7.0, 2.2, 7.75], size: [0.16, 3.6, 0.06], mat: 'cyan', collider: false },
      { pos: [-7.0, 2.2, 0.75], size: [0.16, 3.6, 0.06], mat: 'cyan', collider: false },
      { pos: [0.0, 2.2, 0.75], size: [0.16, 3.6, 0.06], mat: 'cyan', collider: false },
      { pos: [7.0, 2.2, 0.75], size: [0.16, 3.6, 0.06], mat: 'cyan', collider: false },
    ],
    pickups: [
      { weaponId: 'GRENADE', pos: [-3.5, 0, 9.5], ammo: 2 },
      { weaponId: 'SMG', pos: [3.5, 0, 11.0], ammo: 24 },
      { weaponId: 'KATANA', pos: [-3.5, 0, 2.0], ammo: 0 },
      { weaponId: 'SHOTGUN', pos: [11.0, 0, 2.0], ammo: 2 },
    ],
    waves: [
      [
        { archetype: 'SNIPER', pos: [-3.5, 0, -13.5], yaw: 0 },
        { archetype: 'SNIPER', pos: [3.5, 0, -13.5], yaw: 0 },
        { archetype: 'ENFORCER', pos: [-11.0, 0, -5.0], yaw: 0 },
        { archetype: 'ENFORCER', pos: [11.0, 0, -5.0], yaw: 0 },
        { archetype: 'RUSHER', pos: [-3.5, 0, -5.0], yaw: 0 },
        { archetype: 'RUSHER', pos: [3.5, 0, -5.0], yaw: 0 },
      ],
      [
        { archetype: 'SNIPER', pos: [-11.0, 0, -13.5], yaw: 0 },
        { archetype: 'SNIPER', pos: [11.0, 0, -13.5], yaw: 0 },
        { archetype: 'BREACHER', pos: [-3.5, 0, -5.0], yaw: 0 },
        { archetype: 'BREACHER', pos: [3.5, 0, -5.0], yaw: 0 },
        { archetype: 'ENFORCER', pos: [-3.5, 0, -11.0], yaw: 0 },
        { archetype: 'ENFORCER', pos: [3.5, 0, -11.0], yaw: 0 },
      ],
    ],
    rogueliteSpawns: [
      [-11.0, 0, -13.5], [-3.5, 0, -13.5], [3.5, 0, -13.5], [11.0, 0, -13.5],
      [-11.0, 0, -5.0], [-3.5, 0, -5.0], [3.5, 0, -5.0], [11.0, 0, -5.0],
      [-11.0, 0, 2.0], [11.0, 0, 2.0],
    ],
  }),

  // 07: THE WARDEN (Act I Boss Arena — White Gallery Courtyard)
  makeBlueprint(6, {
    bossId: 'WARDEN',
    bossSpawn: { pos: [0, 0, -9.5], yaw: 0 },
    theme: {
      bg: 0xf4f0e8,
      fogDensity: 0.010,
      sunPos: [28, 48, 22],
      sunColor: 0xfff5e0,
      sunIntensity: 2.6,
      fillColor: 0x84a5d6,
      groundBounce: 0x8ea4c6,
      ambientIntensity: 0.76,
    },
    playerSpawn: { pos: [0, 0, 14.0], yaw: 0, startWeapon: 'SMG' },
    grappleAnchors: [
      [-10.0, 5.8, -6.0],
      [10.0, 5.8, -6.0],
      [-10.0, 5.8, 6.0],
      [10.0, 5.8, 6.0],
    ],
    blocks: [
      { pos: [0, -0.5, 0], size: [36, 1, 36], mat: 'alabaster', collider: true },
      ...createPerimeterWalls(18, 18, 8.5, 'concrete'),
      // Wide flat marble battle inlay for expanding shockwave rings
      { pos: [0, 0.015, 0], size: [18.0, 0.03, 18.0], mat: 'marble', collider: false },
      { pos: [0, 0.02, -9.5], size: [5.5, 0.02, 5.5], mat: 'gold', collider: false },
      // 4 symmetrical outer colonnade pillars (cover vs shotgun barrages)
      { pos: [-10.5, 3.5, -8.5], size: [1.8, 7.0, 1.8], mat: 'concrete', collider: true },
      { pos: [10.5, 3.5, -8.5], size: [1.8, 7.0, 1.8], mat: 'concrete', collider: true },
      { pos: [-10.5, 3.5, 8.5], size: [1.8, 7.0, 1.8], mat: 'concrete', collider: true },
      { pos: [10.5, 3.5, 8.5], size: [1.8, 7.0, 1.8], mat: 'concrete', collider: true },
      // Side elevated observation ledges (0.4m steps)
      { pos: [-15.0, 0.2, 0], size: [5.0, 0.4, 14.0], mat: 'marble', collider: true },
      { pos: [15.0, 0.2, 0], size: [5.0, 0.4, 14.0], mat: 'marble', collider: true },
      // Decorative gold boss sanctum stripes
      { pos: [0, 5.5, -17.92], size: [12.0, 0.2, 0.1], mat: 'gold', collider: false },
    ],
    pickups: [
      { weaponId: 'KATANA', pos: [4.5, 0, 10.5], ammo: 0 },
      { weaponId: 'SHOTGUN', pos: [-4.5, 0, 10.5], ammo: 2 },
      { weaponId: 'GRENADE', pos: [-14.5, 0.4, 0], ammo: 2 },
      { weaponId: 'RAILGUN', pos: [14.5, 0.4, 0], ammo: 2 },
    ],
    waves: [
      [
        { archetype: 'STRIKER', pos: [-8.5, 0, -13.5], yaw: 0 },
        { archetype: 'STRIKER', pos: [8.5, 0, -13.5], yaw: 0 },
      ],
    ],
    rogueliteSpawns: [
      [-13.5, 0.4, 0], [13.5, 0.4, 0], [-8.5, 0, -13.5], [8.5, 0, -13.5],
      [0, 0, -13.5], [-6.5, 0, 4.0], [6.5, 0, 4.0],
    ],
  }),

  // =========================================================================
  // ACT II — OBSIDIAN TOWER (Indices 7..13, culminating in 14 THE PHANTOM)
  // =========================================================================

  // 08: BASALT FOYER (Act II Intro — Wall-run monoliths + Crystal Drones)
  makeBlueprint(7, {
    theme: THEME_OBSIDIAN_TOWER,
    playerSpawn: { pos: [0, 0, 13.5], yaw: 0, startWeapon: 'SMG' },
    grappleAnchors: [
      [-8.5, 5.4, 2.0],
      [8.5, 5.4, 2.0],
      [0, 5.8, -8.5],
    ],
    blocks: [
      { pos: [0, -0.5, 0], size: [30, 1, 32], mat: 'obsidian', collider: true },
      ...createPerimeterWalls(15, 16, 9.0, 'basalt'),
      // North raised obsidian mezzanine (y = 2.0) + wide stairs (0.4m steps)
      { pos: [0, 1.0, -12.0], size: [22.0, 2.0, 6.0], mat: 'basalt', collider: true },
      ...createStairsZ(-7.5, 4.2, -9.0, 1, 2.0, 5, 1.0, 'basalt'),
      ...createStairsZ(7.5, 4.2, -9.0, 1, 2.0, 5, 1.0, 'basalt'),
      // Flanking vertical basalt wall-run panels
      { pos: [-10.0, 2.8, 2.5], size: [1.2, 5.6, 11.0], mat: 'basalt', collider: true },
      { pos: [10.0, 2.8, 2.5], size: [1.2, 5.6, 11.0], mat: 'basalt', collider: true },
      // Central low obsidian plinth
      { pos: [0, 0.55, 2.0], size: [4.0, 1.1, 2.2], mat: 'basalt', collider: true },
      // Gilded floor & wall accents
      { pos: [0, 0.015, 0], size: [0.22, 0.03, 28.0], mat: 'gold', collider: false },
      { pos: [-9.36, 2.8, 2.5], size: [0.06, 0.14, 10.6], mat: 'gold', collider: false },
      { pos: [9.36, 2.8, 2.5], size: [0.06, 0.14, 10.6], mat: 'gold', collider: false },
    ],
    pickups: [
      { weaponId: 'KATANA', pos: [-5.5, 0, 8.5], ammo: 0 },
      { weaponId: 'GRENADE', pos: [5.5, 0, 8.5], ammo: 2 },
      { weaponId: 'RAILGUN', pos: [0, 2.0, -12.0], ammo: 2 },
    ],
    waves: [
      [
        { archetype: 'DRONE', pos: [-5.0, 0, -2.0], yaw: 0 },
        { archetype: 'DRONE', pos: [5.0, 0, -2.0], yaw: 0 },
        { archetype: 'STRIKER', pos: [-4.5, 2.0, -12.0], yaw: 0 },
        { archetype: 'STRIKER', pos: [4.5, 2.0, -12.0], yaw: 0 },
        { archetype: 'RUSHER', pos: [0, 0, -4.5], yaw: 0 },
      ],
      [
        { archetype: 'DRONE', pos: [0, 0, -5.5], yaw: 0 },
        { archetype: 'ENFORCER', pos: [-4.0, 0, -2.5], yaw: 0 },
        { archetype: 'ENFORCER', pos: [4.0, 0, -2.5], yaw: 0 },
        { archetype: 'BREACHER', pos: [-12.5, 0, 1.0], yaw: 0 },
        { archetype: 'BREACHER', pos: [12.5, 0, 1.0], yaw: 0 },
      ],
    ],
    rogueliteSpawns: [
      [-5.0, 0, -2.0], [5.0, 0, -2.0], [-4.5, 2.0, -12.0], [4.5, 2.0, -12.0],
      [-12.5, 0, 1.0], [12.5, 0, 1.0], [0, 0, -5.5], [0, 2.0, -12.0],
    ],
  }),

  // 09: OBSIDIAN CANYON (Wall-run canyon & Grapple Ring gauntlet)
  makeBlueprint(8, {
    theme: THEME_OBSIDIAN_TOWER,
    playerSpawn: { pos: [0, 2.0, 17.5], yaw: 0, startWeapon: 'KATANA' },
    grappleAnchors: [
      [-6.5, 5.8, 7.0],
      [6.5, 5.8, -1.0],
      [-6.5, 5.8, -9.0],
      [0, 6.2, -14.0],
    ],
    blocks: [
      { pos: [0, -0.5, 0], size: [26, 1, 42], mat: 'obsidian', collider: true },
      ...createPerimeterWalls(13, 21, 10.5, 'basalt'),
      // South & North elevated canyon terminals (y = 2.0)
      { pos: [0, 1.0, 16.5], size: [26.0, 2.0, 7.0], mat: 'basalt', collider: true },
      { pos: [0, 1.0, -16.5], size: [26.0, 2.0, 7.0], mat: 'basalt', collider: true },
      // Center elevated basalt island (y = 2.0) + wide stairs (0.4m steps)
      { pos: [0, 1.0, 0], size: [8.0, 2.0, 10.0], mat: 'basalt', collider: true },
      ...createStairsZ(0, 4.4, 5.0, 1, 2.0, 5, 1.0, 'basalt'),
      ...createStairsZ(0, 4.4, -5.0, -1, 2.0, 5, 1.0, 'basalt'),
      ...createStairsZ(-9.5, 4.0, 13.0, -1, 2.0, 5, 1.0, 'basalt'),
      ...createStairsZ(9.5, 4.0, -13.0, 1, 2.0, 5, 1.0, 'basalt'),
      // Tall parallel wall-run basalt fins lining the canyon
      { pos: [-7.8, 3.8, 0], size: [1.1, 7.6, 16.0], mat: 'basalt', collider: true },
      { pos: [7.8, 3.8, 0], size: [1.1, 7.6, 16.0], mat: 'basalt', collider: true },
      // Cyan & gold vertical speed guide rails
      { pos: [-7.2, 3.4, 0], size: [0.06, 0.16, 15.6], mat: 'cyan', collider: false },
      { pos: [7.2, 3.4, 0], size: [0.06, 0.16, 15.6], mat: 'cyan', collider: false },
      { pos: [0, 2.02, 0], size: [7.6, 0.03, 0.18], mat: 'gold', collider: false },
    ],
    pickups: [
      { weaponId: 'SMG', pos: [0, 2.0, 14.0], ammo: 24 },
      { weaponId: 'SHOTGUN', pos: [0, 2.0, 0], ammo: 2 },
      { weaponId: 'GRENADE', pos: [-10.5, 0, 0], ammo: 2 },
      { weaponId: 'RAILGUN', pos: [10.5, 0, 0], ammo: 2 },
    ],
    waves: [
      [
        { archetype: 'DRONE', pos: [-3.5, 0, -1.5], yaw: 0 },
        { archetype: 'DRONE', pos: [3.5, 0, -1.5], yaw: 0 },
        { archetype: 'SNIPER', pos: [-5.5, 2.0, -17.0], yaw: 0 },
        { archetype: 'SNIPER', pos: [5.5, 2.0, -17.0], yaw: 0 },
        { archetype: 'RUSHER', pos: [0, 2.0, -2.5], yaw: 0 },
      ],
      [
        { archetype: 'DRONE', pos: [0, 0, -8.5], yaw: 0 },
        { archetype: 'BREACHER', pos: [-10.5, 0, -4.0], yaw: 0 },
        { archetype: 'BREACHER', pos: [10.5, 0, -4.0], yaw: 0 },
        { archetype: 'ENFORCER', pos: [0, 2.0, -15.5], yaw: 0 },
        { archetype: 'RUSHER', pos: [-3.0, 0, -10.5], yaw: 0 },
        { archetype: 'RUSHER', pos: [3.0, 0, -10.5], yaw: 0 },
      ],
    ],
    rogueliteSpawns: [
      [0, 2.0, 0], [-5.5, 2.0, -16.5], [5.5, 2.0, -16.5], [-10.5, 0, -2.0],
      [10.5, 0, -2.0], [-3.5, 0, -10.5], [3.5, 0, -10.5], [0, 2.0, -15.5],
    ],
  }),

  // 10: DRONE GALLERY (Hovering Drone squadrons & multi-balcony crossfire)
  makeBlueprint(9, {
    theme: THEME_OBSIDIAN_TOWER,
    playerSpawn: { pos: [0, 0, 12.5], yaw: 0, startWeapon: 'SMG' },
    grappleAnchors: [
      [-9.5, 5.6, -3.5],
      [9.5, 5.6, -3.5],
      [0, 6.0, -9.0],
      [0, 5.6, 4.5],
    ],
    blocks: [
      { pos: [0, -0.5, 0], size: [32, 1, 32], mat: 'obsidian', collider: true },
      ...createPerimeterWalls(16, 16, 9.5, 'basalt'),
      // Wraparound dark basalt upper galleries (y = 2.0)
      { pos: [-12.5, 1.0, -2.0], size: [6.0, 2.0, 22.0], mat: 'basalt', collider: true },
      { pos: [12.5, 1.0, -2.0], size: [6.0, 2.0, 22.0], mat: 'basalt', collider: true },
      { pos: [0, 1.0, -12.5], size: [19.0, 2.0, 6.0], mat: 'basalt', collider: true },
      ...createStairsZ(-12.5, 4.5, 9.0, 1, 2.0, 5, 1.0, 'basalt'),
      ...createStairsZ(12.5, 4.5, 9.0, 1, 2.0, 5, 1.0, 'basalt'),
      // 4 interior obsidian drone pylons
      { pos: [-5.2, 2.5, -4.5], size: [1.5, 5.0, 1.5], mat: 'basalt', collider: true },
      { pos: [5.2, 2.5, -4.5], size: [1.5, 5.0, 1.5], mat: 'basalt', collider: true },
      { pos: [-5.2, 2.5, 4.5], size: [1.5, 5.0, 1.5], mat: 'basalt', collider: true },
      { pos: [5.2, 2.5, 4.5], size: [1.5, 5.0, 1.5], mat: 'basalt', collider: true },
      // Gold balcony edge strips
      { pos: [-9.46, 2.0, -2.0], size: [0.08, 0.12, 21.8], mat: 'gold', collider: false },
      { pos: [9.46, 2.0, -2.0], size: [0.08, 0.12, 21.8], mat: 'gold', collider: false },
    ],
    pickups: [
      { weaponId: 'KATANA', pos: [-4.5, 0, 9.0], ammo: 0 },
      { weaponId: 'GRENADE', pos: [4.5, 0, 9.0], ammo: 2 },
      { weaponId: 'RAILGUN', pos: [0, 2.0, -12.5], ammo: 2 },
    ],
    waves: [
      [
        { archetype: 'DRONE', pos: [-6.0, 0, -1.0], yaw: 0 },
        { archetype: 'DRONE', pos: [6.0, 0, -1.0], yaw: 0 },
        { archetype: 'DRONE', pos: [0, 0, -6.5], yaw: 0 },
        { archetype: 'STRIKER', pos: [-12.5, 2.0, -3.5], yaw: 0 },
        { archetype: 'STRIKER', pos: [12.5, 2.0, -3.5], yaw: 0 },
      ],
      [
        { archetype: 'DRONE', pos: [-3.5, 0, -8.0], yaw: 0 },
        { archetype: 'DRONE', pos: [3.5, 0, -8.0], yaw: 0 },
        { archetype: 'ENFORCER', pos: [0, 0, -3.5], yaw: 0 },
        { archetype: 'BREACHER', pos: [-12.5, 2.0, 3.0], yaw: 0 },
        { archetype: 'BREACHER', pos: [12.5, 2.0, 3.0], yaw: 0 },
        { archetype: 'SNIPER', pos: [0, 2.0, -12.5], yaw: 0 },
      ],
    ],
    rogueliteSpawns: [
      [-6.0, 0, -1.0], [6.0, 0, -1.0], [0, 0, -6.5], [-12.5, 2.0, -3.5],
      [12.5, 2.0, -3.5], [0, 2.0, -12.5], [-3.0, 0, 0], [3.0, 0, 0],
    ],
  }),

  // 11: GILDED ATRIUM (Introduces HEAVY GUNNER)
  makeBlueprint(10, {
    theme: THEME_OBSIDIAN_TOWER,
    playerSpawn: { pos: [0, 0, 14.0], yaw: 0, startWeapon: 'SHOTGUN' },
    grappleAnchors: [
      [-9.5, 5.8, -5.5],
      [9.5, 5.8, -5.5],
      [-9.5, 5.8, 5.5],
      [9.5, 5.8, 5.5],
    ],
    blocks: [
      { pos: [0, -0.5, 0], size: [34, 1, 34], mat: 'obsidian', collider: true },
      ...createPerimeterWalls(17, 17, 9.5, 'basalt'),
      // Central stepped gilded obsidian dais (0.4m steps)
      { pos: [0, 0.2, 0], size: [10.0, 0.4, 10.0], mat: 'basalt', collider: true },
      { pos: [0, 0.6, 0], size: [6.4, 0.4, 6.4], mat: 'obsidian', collider: true },
      { pos: [0, 0.82, 0], size: [6.0, 0.03, 0.2], mat: 'gold', collider: false },
      { pos: [0, 0.82, 0], size: [0.2, 0.03, 6.0], mat: 'gold', collider: false },
      // Elevated north & side basalt catwalks (y = 2.0) + 0.4m stairs
      { pos: [0, 1.0, -13.5], size: [22.0, 2.0, 5.5], mat: 'basalt', collider: true },
      ...createStairsX(-13.5, 4.0, -11.0, -1, 2.0, 5, 1.0, 'basalt'),
      ...createStairsX(-13.5, 4.0, 11.0, 1, 2.0, 5, 1.0, 'basalt'),
      // 4 thick gilded cover piers
      { pos: [-8.5, 1.8, -4.5], size: [2.2, 3.6, 2.2], mat: 'basalt', collider: true },
      { pos: [8.5, 1.8, -4.5], size: [2.2, 3.6, 2.2], mat: 'basalt', collider: true },
      { pos: [-8.5, 1.8, 6.5], size: [2.2, 3.6, 2.2], mat: 'basalt', collider: true },
      { pos: [8.5, 1.8, 6.5], size: [2.2, 3.6, 2.2], mat: 'basalt', collider: true },
    ],
    pickups: [
      { weaponId: 'GRENADE', pos: [-4.5, 0, 10.0], ammo: 2 },
      { weaponId: 'SMG', pos: [4.5, 0, 10.0], ammo: 24 },
      { weaponId: 'KATANA', pos: [0, 0.8, 0], ammo: 0 },
      { weaponId: 'RAILGUN', pos: [0, 2.0, -13.5], ammo: 2 },
    ],
    waves: [
      [
        { archetype: 'HEAVY', pos: [0, 0.8, 0], yaw: 0 },
        { archetype: 'DRONE', pos: [-6.5, 0, -7.5], yaw: 0 },
        { archetype: 'DRONE', pos: [6.5, 0, -7.5], yaw: 0 },
        { archetype: 'STRIKER', pos: [-5.5, 2.0, -13.5], yaw: 0 },
        { archetype: 'STRIKER', pos: [5.5, 2.0, -13.5], yaw: 0 },
      ],
      [
        { archetype: 'HEAVY', pos: [-5.0, 2.0, -13.5], yaw: 0 },
        { archetype: 'HEAVY', pos: [5.0, 2.0, -13.5], yaw: 0 },
        { archetype: 'RUSHER', pos: [-12.0, 0, 0], yaw: 0 },
        { archetype: 'RUSHER', pos: [12.0, 0, 0], yaw: 0 },
        { archetype: 'DRONE', pos: [0, 0, -4.0], yaw: 0 },
      ],
    ],
    rogueliteSpawns: [
      [0, 0.8, 0], [-5.5, 2.0, -13.5], [5.5, 2.0, -13.5], [-12.0, 0, 0],
      [12.0, 0, 0], [-6.5, 0, -7.5], [6.5, 0, -7.5], [-12.0, 0, -7.5], [12.0, 0, -7.5],
    ],
  }),

  // 12: ROOFTOP HELIPAD (Act II Night Obsidian Helipad)
  makeBlueprint(11, {
    theme: THEME_OBSIDIAN_NIGHT,
    playerSpawn: { pos: [0, 0, 13.5], yaw: 0, startWeapon: 'KATANA' },
    grappleAnchors: [
      [-8.5, 5.4, 0],
      [8.5, 5.4, 0],
      [0, 5.8, -9.5],
    ],
    blocks: [
      { pos: [0, -0.5, 0], size: [34, 1, 34], mat: 'obsidian', collider: true },
      ...createPerimeterWalls(17, 17, 3.2, 'basalt'),
      // Central helipad slab (0.4m step-up) + Gold H markings
      { pos: [0, 0.2, 0], size: [14.0, 0.4, 14.0], mat: 'basalt', collider: true },
      { pos: [-2.4, 0.41, 0], size: [0.55, 0.02, 6.0], mat: 'gold', collider: false },
      { pos: [2.4, 0.41, 0], size: [0.55, 0.02, 6.0], mat: 'gold', collider: false },
      { pos: [0, 0.41, 0], size: [4.8, 0.02, 0.55], mat: 'gold', collider: false },
      // North sniper catwalk (y = 2.0) + side stairs (0.4m steps)
      { pos: [0, 1.0, -13.5], size: [22.0, 2.0, 5.0], mat: 'basalt', collider: true },
      ...createStairsX(-13.5, 4.0, -11.0, -1, 2.0, 5, 1.0, 'basalt'),
      ...createStairsX(-13.5, 4.0, 11.0, 1, 2.0, 5, 1.0, 'basalt'),
      // Rooftop basalt HVAC cover blocks
      { pos: [-11.5, 0.9, 2.0], size: [2.6, 1.8, 3.6], mat: 'basalt', collider: true },
      { pos: [11.5, 0.9, 2.0], size: [2.6, 1.8, 3.6], mat: 'basalt', collider: true },
      // Glass windbreak accents along catwalk front edge
      { pos: [-6.5, 2.35, -11.1], size: [5.0, 0.7, 0.2], mat: 'glass', collider: true },
      { pos: [6.5, 2.35, -11.1], size: [5.0, 0.7, 0.2], mat: 'glass', collider: true },
    ],
    pickups: [
      { weaponId: 'RAILGUN', pos: [-13.5, 0, 8.0], ammo: 2 },
      { weaponId: 'SMG', pos: [13.5, 0, 8.0], ammo: 24 },
      { weaponId: 'GRENADE', pos: [0, 0.4, 4.5], ammo: 2 },
    ],
    waves: [
      [
        { archetype: 'ENFORCER', pos: [-4.0, 0.4, -3.5], yaw: 0 },
        { archetype: 'ENFORCER', pos: [4.0, 0.4, -3.5], yaw: 0 },
        { archetype: 'SNIPER', pos: [-7.0, 2.0, -13.5], yaw: 0 },
        { archetype: 'SNIPER', pos: [7.0, 2.0, -13.5], yaw: 0 },
        { archetype: 'DRONE', pos: [0, 0.4, -2.5], yaw: 0 },
      ],
      [
        { archetype: 'HEAVY', pos: [0, 0.4, -4.0], yaw: 0 },
        { archetype: 'DRONE', pos: [-8.5, 0, -5.5], yaw: 0 },
        { archetype: 'DRONE', pos: [8.5, 0, -5.5], yaw: 0 },
        { archetype: 'SNIPER', pos: [-9.0, 2.0, -13.5], yaw: 0 },
        { archetype: 'SNIPER', pos: [9.0, 2.0, -13.5], yaw: 0 },
        { archetype: 'RUSHER', pos: [-14.0, 0, 3.0], yaw: 0 },
        { archetype: 'RUSHER', pos: [14.0, 0, 3.0], yaw: 0 },
      ],
    ],
    rogueliteSpawns: [
      [-4.0, 0.4, -3.5], [4.0, 0.4, -3.5], [0, 0.4, 0],
      [-7.0, 2.0, -13.5], [7.0, 2.0, -13.5], [0, 2.0, -13.5],
      [-11.5, 0, -4.5], [11.5, 0, -4.5], [-14.0, 0, 3.0], [14.0, 0, 3.0],
    ],
  }),

  // 13: PENTHOUSE SPIRE (Vertical grapple ascent into panoramic spire)
  makeBlueprint(12, {
    theme: THEME_OBSIDIAN_NIGHT,
    playerSpawn: { pos: [0, 0, 15.0], yaw: 0, startWeapon: 'SMG' },
    grappleAnchors: [
      [-9.0, 5.2, 5.5],
      [9.0, 5.2, 5.5],
      [-8.0, 7.0, -6.5],
      [8.0, 7.0, -6.5],
      [0, 7.2, -11.5],
    ],
    blocks: [
      { pos: [0, -0.5, 0], size: [32, 1, 36], mat: 'obsidian', collider: true },
      // Panoramic glass north wall + tall obsidian basalt spire walls
      { pos: [0, 5.25, -18.5], size: [34, 10.5, 1], mat: 'glass', collider: true },
      { pos: [0, 5.25, 18.5], size: [34, 10.5, 1], mat: 'basalt', collider: true },
      { pos: [-16.5, 5.25, 0], size: [1, 10.5, 36], mat: 'basalt', collider: true },
      { pos: [16.5, 5.25, 0], size: [1, 10.5, 36], mat: 'basalt', collider: true },
      // Tier 1 flanking terraces (y = 2.0) + 0.4m stairs
      { pos: [-11.5, 1.0, 1.0], size: [8.0, 2.0, 14.0], mat: 'basalt', collider: true },
      { pos: [11.5, 1.0, 1.0], size: [8.0, 2.0, 14.0], mat: 'basalt', collider: true },
      ...createStairsZ(-11.5, 4.5, 8.0, 1, 2.0, 5, 1.0, 'basalt'),
      ...createStairsZ(11.5, 4.5, 8.0, 1, 2.0, 5, 1.0, 'basalt'),
      // Tier 2 north penthouse deck (y = 4.0) + ascending 0.4m stairs from Tier 1 (z=-6.0 -> -9.75)
      { pos: [0, 2.0, -13.5], size: [26.0, 4.0, 7.5], mat: 'basalt', collider: true },
      { pos: [-11.5, 1.2, -6.47], size: [4.5, 2.4, 0.94], mat: 'basalt', collider: true },
      { pos: [-11.5, 1.4, -7.41], size: [4.5, 2.8, 0.94], mat: 'basalt', collider: true },
      { pos: [-11.5, 1.6, -8.35], size: [4.5, 3.2, 0.94], mat: 'basalt', collider: true },
      { pos: [-11.5, 1.8, -9.29], size: [4.5, 3.6, 0.94], mat: 'basalt', collider: true },
      { pos: [11.5, 1.2, -6.47], size: [4.5, 2.4, 0.94], mat: 'basalt', collider: true },
      { pos: [11.5, 1.4, -7.41], size: [4.5, 2.8, 0.94], mat: 'basalt', collider: true },
      { pos: [11.5, 1.6, -8.35], size: [4.5, 3.2, 0.94], mat: 'basalt', collider: true },
      { pos: [11.5, 1.8, -9.29], size: [4.5, 3.6, 0.94], mat: 'basalt', collider: true },
      // Ground lounge basalt cover dividers
      { pos: [0, 0.6, 5.0], size: [5.5, 1.2, 1.4], mat: 'basalt', collider: true },
      { pos: [0, 0.6, -3.5], size: [5.5, 1.2, 1.4], mat: 'basalt', collider: true },
      // Gold horizontal tier accents
      { pos: [0, 4.02, -9.76], size: [25.5, 0.14, 0.08], mat: 'gold', collider: false },
    ],
    pickups: [
      { weaponId: 'KATANA', pos: [-4.5, 0, 10.5], ammo: 0 },
      { weaponId: 'GRENADE', pos: [4.5, 0, 10.5], ammo: 2 },
      { weaponId: 'SHOTGUN', pos: [-11.5, 2.0, 1.0], ammo: 2 },
      { weaponId: 'RAILGUN', pos: [11.5, 2.0, 1.0], ammo: 2 },
    ],
    waves: [
      [
        { archetype: 'HEAVY', pos: [0, 4.0, -13.0], yaw: 0 },
        { archetype: 'DRONE', pos: [-5.5, 0, -2.0], yaw: 0 },
        { archetype: 'DRONE', pos: [5.5, 0, -2.0], yaw: 0 },
        { archetype: 'BREACHER', pos: [-11.5, 2.0, -1.0], yaw: 0 },
        { archetype: 'BREACHER', pos: [11.5, 2.0, -1.0], yaw: 0 },
      ],
      [
        { archetype: 'HEAVY', pos: [-6.5, 4.0, -13.0], yaw: 0 },
        { archetype: 'SNIPER', pos: [6.5, 4.0, -13.0], yaw: 0 },
        { archetype: 'ENFORCER', pos: [-3.5, 0, 0.5], yaw: 0 },
        { archetype: 'ENFORCER', pos: [3.5, 0, 0.5], yaw: 0 },
        { archetype: 'RUSHER', pos: [-5.0, 0, -7.0], yaw: 0 },
        { archetype: 'RUSHER', pos: [5.0, 0, -7.0], yaw: 0 },
        { archetype: 'DRONE', pos: [0, 0, 0], yaw: 0 },
      ],
    ],
    rogueliteSpawns: [
      [0, 4.0, -13.0], [-6.5, 4.0, -13.0], [6.5, 4.0, -13.0],
      [-11.5, 2.0, 1.0], [11.5, 2.0, 1.0], [-5.0, 0, -2.0], [5.0, 0, -2.0], [0, 0, 1.0],
    ],
  }),

  // 14: THE PHANTOM (Act II Boss Arena — Obsidian Blade Duelist Sanctum)
  makeBlueprint(13, {
    bossId: 'PHANTOM',
    bossSpawn: { pos: [0, 0, -10.0], yaw: 0 },
    theme: THEME_OBSIDIAN_NIGHT,
    playerSpawn: { pos: [0, 0, 13.5], yaw: 0, startWeapon: 'KATANA' },
    grappleAnchors: [
      [-10.5, 5.8, -6.5],
      [10.5, 5.8, -6.5],
      [-10.5, 5.8, 6.5],
      [10.5, 5.8, 6.5],
    ],
    blocks: [
      { pos: [0, -0.5, 0], size: [36, 1, 36], mat: 'obsidian', collider: true },
      ...createPerimeterWalls(18, 18, 9.5, 'basalt'),
      // Duelist crimson & gold obsidian floor inlay
      { pos: [0, 0.015, 0], size: [16.0, 0.03, 0.22], mat: 'crimson', collider: false },
      { pos: [0, 0.015, 0], size: [0.22, 0.03, 16.0], mat: 'crimson', collider: false },
      { pos: [0, 0.02, 0], size: [12.0, 0.02, 12.0], mat: 'basalt', collider: false },
      // Crisp gold architectural floor frame inlays for spatial depth & dark-weapon readability
      { pos: [0, 0.028, -6.08], size: [12.28, 0.022, 0.14], mat: 'edgeStripGold', collider: false },
      { pos: [0, 0.028, 6.08], size: [12.28, 0.022, 0.14], mat: 'edgeStripGold', collider: false },
      { pos: [-6.08, 0.028, 0], size: [0.14, 0.022, 12.04], mat: 'edgeStripGold', collider: false },
      { pos: [6.08, 0.028, 0], size: [0.14, 0.022, 12.04], mat: 'edgeStripGold', collider: false },
      { pos: [0, 0.02, -14.2], size: [28.5, 0.02, 0.11], mat: 'edgeStripGold', collider: false },
      { pos: [0, 0.02, 14.2], size: [28.5, 0.02, 0.11], mat: 'edgeStripGold', collider: false },
      { pos: [-14.2, 0.02, 0], size: [0.11, 0.02, 28.3], mat: 'edgeStripGold', collider: false },
      { pos: [14.2, 0.02, 0], size: [0.11, 0.02, 28.3], mat: 'edgeStripGold', collider: false },
      // 4 tall obsidian duel monoliths (wall-runnable & clean sightline cover)
      { pos: [-9.5, 3.8, -9.5], size: [2.0, 7.6, 2.0], mat: 'basalt', collider: true },
      { pos: [9.5, 3.8, -9.5], size: [2.0, 7.6, 2.0], mat: 'basalt', collider: true },
      { pos: [-9.5, 3.8, 9.5], size: [2.0, 7.6, 2.0], mat: 'basalt', collider: true },
      { pos: [9.5, 3.8, 9.5], size: [2.0, 7.6, 2.0], mat: 'basalt', collider: true },
      // Vertical glowing crimson monolith accents
      { pos: [-9.5, 3.8, -8.46], size: [0.16, 6.8, 0.06], mat: 'crimson', collider: false },
      { pos: [9.5, 3.8, -8.46], size: [0.16, 6.8, 0.06], mat: 'crimson', collider: false },
      { pos: [0, 4.5, -17.92], size: [6.5, 6.5, 0.14], mat: 'crimson', collider: false },
    ],
    pickups: [
      { weaponId: 'SMG', pos: [-5.5, 0, 10.0], ammo: 24 },
      { weaponId: 'SHOTGUN', pos: [5.5, 0, 10.0], ammo: 2 },
      { weaponId: 'GRENADE', pos: [-13.5, 0, 0], ammo: 2 },
      { weaponId: 'RAILGUN', pos: [13.5, 0, 0], ammo: 2 },
    ],
    waves: [
      [
        { archetype: 'DRONE', pos: [-7.5, 0, -12.5], yaw: 0 },
        { archetype: 'DRONE', pos: [7.5, 0, -12.5], yaw: 0 },
      ],
    ],
    rogueliteSpawns: [
      [-13.5, 0, 0], [13.5, 0, 0], [-7.5, 0, -12.5], [7.5, 0, -12.5],
      [0, 0, -13.5], [-5.5, 0, 4.0], [5.5, 0, 4.0],
    ],
  }),

  // =========================================================================
  // ACT III — CRIMSON CORE (Indices 14..19, culminating in 20 THE ARCHITECT)
  // =========================================================================

  // 15: CONDUIT BREACH (Act III Intro — Stark monoliths & crimson conduits)
  makeBlueprint(14, {
    theme: THEME_CRIMSON_CORE,
    playerSpawn: { pos: [0, 0, 15.5], yaw: 0, startWeapon: 'SMG' },
    grappleAnchors: [
      [-8.0, 5.6, 3.0],
      [8.0, 5.6, 3.0],
      [0, 5.8, -9.0],
    ],
    blocks: [
      { pos: [0, -0.5, 0], size: [30, 1, 38], mat: 'obsidian', collider: true },
      ...createPerimeterWalls(15, 19, 9.0, 'monolith'),
      // North monolith power deck (y = 2.0) + 0.4m stairs
      { pos: [0, 1.0, -14.5], size: [24.0, 2.0, 6.5], mat: 'monolith', collider: true },
      ...createStairsZ(-8.5, 4.2, -11.25, 1, 2.0, 5, 1.0, 'monolith'),
      ...createStairsZ(8.5, 4.2, -11.25, 1, 2.0, 5, 1.0, 'monolith'),
      // Twin flanking conduit-lined monolith walls
      { pos: [-7.5, 2.8, 0], size: [1.8, 5.6, 12.0], mat: 'monolith', collider: true },
      { pos: [7.5, 2.8, 0], size: [1.8, 5.6, 12.0], mat: 'monolith', collider: true },
      // Glowing crimson conduit floor channels & wall veins
      { pos: [0, 0.02, 1.0], size: [0.45, 0.04, 28.0], mat: 'conduit', collider: false },
      { pos: [-6.56, 2.8, 0], size: [0.08, 0.24, 11.4], mat: 'conduit', collider: false },
      { pos: [6.56, 2.8, 0], size: [0.08, 0.24, 11.4], mat: 'conduit', collider: false },
      { pos: [0, 5.5, -18.92], size: [14.0, 0.32, 0.12], mat: 'conduit', collider: false },
    ],
    pickups: [
      { weaponId: 'GRENADE', pos: [-4.0, 0, 11.0], ammo: 2 },
      { weaponId: 'KATANA', pos: [4.0, 0, 11.0], ammo: 0 },
      { weaponId: 'RAILGUN', pos: [0, 2.0, -14.5], ammo: 2 },
    ],
    waves: [
      [
        { archetype: 'HEAVY', pos: [0, 0, -2.5], yaw: 0 },
        { archetype: 'DRONE', pos: [-4.5, 0, -5.0], yaw: 0 },
        { archetype: 'DRONE', pos: [4.5, 0, -5.0], yaw: 0 },
        { archetype: 'ENFORCER', pos: [-11.5, 0, -2.0], yaw: 0 },
        { archetype: 'ENFORCER', pos: [11.5, 0, -2.0], yaw: 0 },
      ],
      [
        { archetype: 'HEAVY', pos: [-5.5, 2.0, -14.5], yaw: 0 },
        { archetype: 'HEAVY', pos: [5.5, 2.0, -14.5], yaw: 0 },
        { archetype: 'RUSHER', pos: [-3.5, 0, -7.0], yaw: 0 },
        { archetype: 'RUSHER', pos: [3.5, 0, -7.0], yaw: 0 },
        { archetype: 'SNIPER', pos: [0, 2.0, -15.5], yaw: 0 },
        { archetype: 'DRONE', pos: [0, 0, 2.5], yaw: 0 },
      ],
    ],
    rogueliteSpawns: [
      [0, 0, -2.5], [-4.5, 0, -5.0], [4.5, 0, -5.0], [-11.5, 0, -2.0], [11.5, 0, -2.0],
      [-5.5, 2.0, -14.5], [5.5, 2.0, -14.5], [0, 2.0, -14.5],
    ],
  }),

  // 16: REACTOR CATWALK (Suspended prism bridges over crimson void floor)
  makeBlueprint(15, {
    theme: THEME_CRIMSON_CORE,
    playerSpawn: { pos: [0, 2.4, 15.5], yaw: 0, startWeapon: 'RAILGUN' },
    grappleAnchors: [
      [-9.0, 6.2, 4.0],
      [9.0, 6.2, 4.0],
      [-9.0, 6.2, -6.0],
      [9.0, 6.2, -6.0],
      [0, 6.6, -12.0],
    ],
    blocks: [
      { pos: [0, -0.5, 0], size: [32, 1, 38], mat: 'obsidian', collider: true },
      ...createPerimeterWalls(16, 19, 10.0, 'monolith'),
      // South & North reactor decks (y = 2.4)
      { pos: [0, 1.2, 15.0], size: [32.0, 2.4, 7.0], mat: 'monolith', collider: true },
      { pos: [0, 1.2, -15.0], size: [32.0, 2.4, 7.0], mat: 'monolith', collider: true },
      // Twin suspended glass & monolith bridges (y = 2.4)
      { pos: [-5.5, 2.25, 0], size: [4.2, 0.3, 23.0], mat: 'glass', collider: true },
      { pos: [5.5, 2.25, 0], size: [4.2, 0.3, 23.0], mat: 'glass', collider: true },
      { pos: [0, 2.25, 0], size: [7.0, 0.3, 5.2], mat: 'monolith', collider: true },
      // 6-step stairs (0.4m each) linking lower crimson floor & decks
      ...createStairsZ(-12.5, 4.0, 11.5, -1, 2.4, 6, 1.0, 'monolith'),
      ...createStairsZ(12.5, 4.0, 11.5, -1, 2.4, 6, 1.0, 'monolith'),
      ...createStairsZ(-12.5, 4.0, -11.5, 1, 2.4, 6, 1.0, 'monolith'),
      ...createStairsZ(12.5, 4.0, -11.5, 1, 2.4, 6, 1.0, 'monolith'),
      // Glowing crimson reactor core channels underneath
      { pos: [0, 0.02, 0], size: [1.6, 0.04, 22.0], mat: 'conduit', collider: false },
      { pos: [-5.5, 0.02, 0], size: [0.35, 0.04, 22.0], mat: 'conduit', collider: false },
      { pos: [5.5, 0.02, 0], size: [0.35, 0.04, 22.0], mat: 'conduit', collider: false },
    ],
    pickups: [
      { weaponId: 'SMG', pos: [-5.5, 2.4, 8.0], ammo: 24 },
      { weaponId: 'GRENADE', pos: [5.5, 2.4, 8.0], ammo: 2 },
      { weaponId: 'KATANA', pos: [0, 2.4, 0], ammo: 0 },
      { weaponId: 'SHOTGUN', pos: [0, 0, 0], ammo: 2 },
    ],
    waves: [
      [
        { archetype: 'DRONE', pos: [-5.5, 2.4, -3.0], yaw: 0 },
        { archetype: 'DRONE', pos: [5.5, 2.4, -3.0], yaw: 0 },
        { archetype: 'SNIPER', pos: [-8.0, 2.4, -15.5], yaw: 0 },
        { archetype: 'SNIPER', pos: [8.0, 2.4, -15.5], yaw: 0 },
        { archetype: 'HEAVY', pos: [0, 2.4, -14.0], yaw: 0 },
      ],
      [
        { archetype: 'ENFORCER', pos: [-5.5, 2.4, -8.0], yaw: 0 },
        { archetype: 'ENFORCER', pos: [5.5, 2.4, -8.0], yaw: 0 },
        { archetype: 'HEAVY', pos: [0, 0, -4.5], yaw: 0 },
        { archetype: 'DRONE', pos: [0, 2.4, 2.0], yaw: 0 },
        { archetype: 'RUSHER', pos: [-5.5, 2.4, -12.5], yaw: 0 },
        { archetype: 'RUSHER', pos: [5.5, 2.4, -12.5], yaw: 0 },
      ],
    ],
    rogueliteSpawns: [
      [-5.5, 2.4, -3.0], [5.5, 2.4, -3.0], [0, 2.4, 0], [-8.0, 2.4, -15.0],
      [8.0, 2.4, -15.0], [0, 2.4, -14.0], [0, 0, -4.5], [-10.0, 0, 0], [10.0, 0, 0],
    ],
  }),

  // 17: PRISM FOUNDRY (Heavy crossfire · Slam & Prism Charge arena)
  makeBlueprint(16, {
    theme: THEME_CRIMSON_CORE,
    playerSpawn: { pos: [0, 0, 14.0], yaw: 0, startWeapon: 'GRENADE' },
    grappleAnchors: [
      [-9.5, 5.8, -5.0],
      [9.5, 5.8, -5.0],
      [-9.5, 5.8, 5.0],
      [9.5, 5.8, 5.0],
      [0, 6.2, 0],
    ],
    blocks: [
      { pos: [0, -0.5, 0], size: [34, 1, 34], mat: 'obsidian', collider: true },
      ...createPerimeterWalls(17, 17, 9.5, 'monolith'),
      // 4 monolith furnace piers banded with crimson conduits
      { pos: [-6.5, 3.5, -6.5], size: [2.4, 7.0, 2.4], mat: 'monolith', collider: true },
      { pos: [6.5, 3.5, -6.5], size: [2.4, 7.0, 2.4], mat: 'monolith', collider: true },
      { pos: [-6.5, 3.5, 6.5], size: [2.4, 7.0, 2.4], mat: 'monolith', collider: true },
      { pos: [6.5, 3.5, 6.5], size: [2.4, 7.0, 2.4], mat: 'monolith', collider: true },
      { pos: [-6.5, 3.5, -5.26], size: [0.22, 6.2, 0.06], mat: 'conduit', collider: false },
      { pos: [6.5, 3.5, -5.26], size: [0.22, 6.2, 0.06], mat: 'conduit', collider: false },
      { pos: [-6.5, 3.5, 7.74], size: [0.22, 6.2, 0.06], mat: 'conduit', collider: false },
      { pos: [6.5, 3.5, 7.74], size: [0.22, 6.2, 0.06], mat: 'conduit', collider: false },
      // Elevated side foundry catwalks (y = 2.0) + 0.4m stairs
      { pos: [-14.0, 1.0, 0], size: [5.5, 2.0, 18.0], mat: 'monolith', collider: true },
      { pos: [14.0, 1.0, 0], size: [5.5, 2.0, 18.0], mat: 'monolith', collider: true },
      ...createStairsZ(-14.0, 4.2, 9.0, 1, 2.0, 5, 1.0, 'monolith'),
      ...createStairsZ(14.0, 4.2, 9.0, 1, 2.0, 5, 1.0, 'monolith'),
      // Central crimson prism hearth inlay
      { pos: [0, 0.02, 0], size: [6.0, 0.04, 6.0], mat: 'conduit', collider: false },
    ],
    pickups: [
      { weaponId: 'SMG', pos: [-3.8, 0, 10.5], ammo: 24 },
      { weaponId: 'KATANA', pos: [3.8, 0, 10.5], ammo: 0 },
      { weaponId: 'GRENADE', pos: [-14.0, 2.0, 0], ammo: 2 },
      { weaponId: 'RAILGUN', pos: [14.0, 2.0, 0], ammo: 2 },
    ],
    waves: [
      [
        { archetype: 'HEAVY', pos: [-3.0, 0, -4.5], yaw: 0 },
        { archetype: 'HEAVY', pos: [3.0, 0, -4.5], yaw: 0 },
        { archetype: 'BREACHER', pos: [-14.0, 2.0, -3.5], yaw: 0 },
        { archetype: 'BREACHER', pos: [14.0, 2.0, -3.5], yaw: 0 },
        { archetype: 'DRONE', pos: [0, 0, -8.5], yaw: 0 },
      ],
      [
        { archetype: 'ENFORCER', pos: [-4.5, 0, -11.0], yaw: 0 },
        { archetype: 'ENFORCER', pos: [4.5, 0, -11.0], yaw: 0 },
        { archetype: 'HEAVY', pos: [0, 0, -12.5], yaw: 0 },
        { archetype: 'DRONE', pos: [-10.0, 0, -1.0], yaw: 0 },
        { archetype: 'DRONE', pos: [10.0, 0, -1.0], yaw: 0 },
        { archetype: 'RUSHER', pos: [-11.0, 0, -9.5], yaw: 0 },
        { archetype: 'RUSHER', pos: [11.0, 0, -9.5], yaw: 0 },
      ],
    ],
    rogueliteSpawns: [
      [0, 0, -4.5], [-14.0, 2.0, -3.5], [14.0, 2.0, -3.5], [-4.5, 0, -11.0],
      [4.5, 0, -11.0], [-10.5, 0, 0], [10.5, 0, 0], [0, 0, -13.0],
    ],
  }),

  // 18: NEURAL MATRIX (Sniper sightlines & Drone swarm monolith grid)
  makeBlueprint(17, {
    theme: THEME_CRIMSON_CORE,
    playerSpawn: { pos: [0, 0, 16.0], yaw: 0, startWeapon: 'KATANA' },
    grappleAnchors: [
      [-6.0, 5.8, 6.0],
      [6.0, 5.8, 6.0],
      [-6.0, 5.8, -6.0],
      [6.0, 5.8, -6.0],
    ],
    blocks: [
      { pos: [0, -0.5, 0], size: [34, 1, 38], mat: 'obsidian', collider: true },
      ...createPerimeterWalls(17, 19, 9.5, 'monolith'),
      // 3x3 tall stark monolith matrix nodes with crimson conduit cores
      { pos: [-9.0, 3.0, -9.0], size: [2.4, 6.0, 2.4], mat: 'monolith', collider: true },
      { pos: [0.0, 3.0, -9.0], size: [2.4, 6.0, 2.4], mat: 'monolith', collider: true },
      { pos: [9.0, 3.0, -9.0], size: [2.4, 6.0, 2.4], mat: 'monolith', collider: true },
      { pos: [-9.0, 3.0, 0.0], size: [2.4, 6.0, 2.4], mat: 'monolith', collider: true },
      { pos: [0.0, 3.0, 0.0], size: [2.4, 6.0, 2.4], mat: 'monolith', collider: true },
      { pos: [9.0, 3.0, 0.0], size: [2.4, 6.0, 2.4], mat: 'monolith', collider: true },
      { pos: [-9.0, 3.0, 9.0], size: [2.4, 6.0, 2.4], mat: 'monolith', collider: true },
      { pos: [0.0, 3.0, 9.0], size: [2.4, 6.0, 2.4], mat: 'monolith', collider: true },
      { pos: [9.0, 3.0, 9.0], size: [2.4, 6.0, 2.4], mat: 'monolith', collider: true },
      // Elevated north sniper bridge (y = 2.4) + 0.4m stairs
      { pos: [0, 1.2, -16.0], size: [22.0, 2.4, 4.5], mat: 'monolith', collider: true },
      ...createStairsX(-16.0, 3.8, -11.0, -1, 2.4, 6, 1.0, 'monolith'),
      ...createStairsX(-16.0, 3.8, 11.0, 1, 2.4, 6, 1.0, 'monolith'),
      // Matrix floor conduit grid
      { pos: [-4.5, 0.02, 0], size: [0.18, 0.03, 32.0], mat: 'conduit', collider: false },
      { pos: [4.5, 0.02, 0], size: [0.18, 0.03, 32.0], mat: 'conduit', collider: false },
      { pos: [0, 0.02, -4.5], size: [30.0, 0.03, 0.18], mat: 'conduit', collider: false },
      { pos: [0, 0.02, 4.5], size: [30.0, 0.03, 0.18], mat: 'conduit', collider: false },
    ],
    pickups: [
      { weaponId: 'SMG', pos: [-4.5, 0, 13.0], ammo: 24 },
      { weaponId: 'GRENADE', pos: [4.5, 0, 13.0], ammo: 2 },
      { weaponId: 'RAILGUN', pos: [-4.5, 0, 4.5], ammo: 2 },
      { weaponId: 'SHOTGUN', pos: [4.5, 0, 4.5], ammo: 2 },
    ],
    waves: [
      [
        { archetype: 'DRONE', pos: [-4.5, 0, -4.5], yaw: 0 },
        { archetype: 'DRONE', pos: [4.5, 0, -4.5], yaw: 0 },
        { archetype: 'DRONE', pos: [0, 0, -12.0], yaw: 0 },
        { archetype: 'SNIPER', pos: [-6.5, 2.4, -16.0], yaw: 0 },
        { archetype: 'SNIPER', pos: [6.5, 2.4, -16.0], yaw: 0 },
        { archetype: 'RUSHER', pos: [-4.5, 0, 0], yaw: 0 },
      ],
      [
        { archetype: 'HEAVY', pos: [-4.5, 0, -4.5], yaw: 0 },
        { archetype: 'HEAVY', pos: [4.5, 0, -4.5], yaw: 0 },
        { archetype: 'SNIPER', pos: [-8.0, 2.4, -16.0], yaw: 0 },
        { archetype: 'SNIPER', pos: [8.0, 2.4, -16.0], yaw: 0 },
        { archetype: 'DRONE', pos: [-13.5, 0, -4.5], yaw: 0 },
        { archetype: 'DRONE', pos: [13.5, 0, -4.5], yaw: 0 },
        { archetype: 'ENFORCER', pos: [0, 0, -13.0], yaw: 0 },
      ],
    ],
    rogueliteSpawns: [
      [-4.5, 0, -4.5], [4.5, 0, -4.5], [-4.5, 0, 4.5], [4.5, 0, 4.5],
      [-6.5, 2.4, -16.0], [6.5, 2.4, -16.0], [-13.5, 0, -4.5], [13.5, 0, -4.5],
    ],
  }),

  // 19: THE GAUNTLET (3-Wave Elite Monolith Convergence)
  makeBlueprint(18, {
    theme: THEME_CRIMSON_CORE,
    playerSpawn: { pos: [0, 0, 17.5], yaw: 0, startWeapon: 'SMG' },
    grappleAnchors: [
      [-10.5, 6.4, 5.0],
      [10.5, 6.4, 5.0],
      [-10.5, 6.4, -9.0],
      [10.5, 6.4, -9.0],
    ],
    blocks: [
      { pos: [0, -0.5, 0], size: [38, 1, 42], mat: 'obsidian', collider: true },
      ...createPerimeterWalls(19, 21, 10.5, 'monolith'),
      // Towering central crimson-split monolith
      { pos: [0, 5.2, -4.0], size: [4.0, 10.4, 4.0], mat: 'monolith', collider: true },
      { pos: [0, 5.2, -1.94], size: [0.38, 9.8, 0.08], mat: 'conduit', collider: false },
      { pos: [0, 5.2, -6.06], size: [0.38, 9.8, 0.08], mat: 'conduit', collider: false },
      // Stepped central altar (0.4m steps)
      { pos: [0, 0.2, 3.0], size: [10.0, 0.4, 6.0], mat: 'monolith', collider: true },
      { pos: [0, 0.6, 3.0], size: [6.0, 0.4, 3.6], mat: 'obsidian', collider: true },
      // Twin elevated side galleries (y = 2.4) + 6-step stairs (0.4m each)
      { pos: [-14.5, 1.2, -3.0], size: [7.0, 2.4, 24.0], mat: 'monolith', collider: true },
      { pos: [14.5, 1.2, -3.0], size: [7.0, 2.4, 24.0], mat: 'monolith', collider: true },
      ...createStairsZ(-14.5, 6.0, 9.0, 1, 2.4, 6, 1.0, 'monolith'),
      ...createStairsZ(14.5, 6.0, 9.0, 1, 2.4, 6, 1.0, 'monolith'),
      // 4 inner crimson-banded obelisks
      { pos: [-8.0, 3.0, 2.0], size: [1.8, 6.0, 1.8], mat: 'dark', collider: true },
      { pos: [8.0, 3.0, 2.0], size: [1.8, 6.0, 1.8], mat: 'dark', collider: true },
      { pos: [-8.0, 3.0, -10.0], size: [1.8, 6.0, 1.8], mat: 'dark', collider: true },
      { pos: [8.0, 3.0, -10.0], size: [1.8, 6.0, 1.8], mat: 'dark', collider: true },
    ],
    pickups: [
      { weaponId: 'KATANA', pos: [0, 0, 12.0], ammo: 0 },
      { weaponId: 'GRENADE', pos: [-6.5, 0, 10.5], ammo: 2 },
      { weaponId: 'RAILGUN', pos: [6.5, 0, 10.5], ammo: 2 },
      { weaponId: 'SHOTGUN', pos: [0, 0, -13.0], ammo: 2 },
    ],
    waves: [
      [
        { archetype: 'HEAVY', pos: [0, 0.8, 3.0], yaw: 0 },
        { archetype: 'DRONE', pos: [-5.5, 0, 1.0], yaw: 0 },
        { archetype: 'DRONE', pos: [5.5, 0, 1.0], yaw: 0 },
        { archetype: 'RUSHER', pos: [-10.0, 0, -4.0], yaw: 0 },
        { archetype: 'RUSHER', pos: [10.0, 0, -4.0], yaw: 0 },
        { archetype: 'BREACHER', pos: [0, 0, -10.0], yaw: 0 },
      ],
      [
        { archetype: 'ENFORCER', pos: [-4.5, 0, -4.0], yaw: 0 },
        { archetype: 'ENFORCER', pos: [4.5, 0, -4.0], yaw: 0 },
        { archetype: 'HEAVY', pos: [-14.5, 2.4, -2.0], yaw: 0 },
        { archetype: 'HEAVY', pos: [14.5, 2.4, -2.0], yaw: 0 },
        { archetype: 'SNIPER', pos: [-14.5, 2.4, -12.0], yaw: 0 },
        { archetype: 'SNIPER', pos: [14.5, 2.4, -12.0], yaw: 0 },
        { archetype: 'DRONE', pos: [-5.0, 0, -13.5], yaw: 0 },
        { archetype: 'DRONE', pos: [5.0, 0, -13.5], yaw: 0 },
      ],
      [
        { archetype: 'HEAVY', pos: [-5.5, 0, -1.5], yaw: 0 },
        { archetype: 'HEAVY', pos: [5.5, 0, -1.5], yaw: 0 },
        { archetype: 'ENFORCER', pos: [0, 0, -12.0], yaw: 0 },
        { archetype: 'SNIPER', pos: [-14.5, 2.4, -13.0], yaw: 0 },
        { archetype: 'SNIPER', pos: [14.5, 2.4, -13.0], yaw: 0 },
        { archetype: 'DRONE', pos: [-10.0, 0, 5.0], yaw: 0 },
        { archetype: 'DRONE', pos: [10.0, 0, 5.0], yaw: 0 },
        { archetype: 'RUSHER', pos: [0, 0, -16.5], yaw: 0 },
        { archetype: 'BREACHER', pos: [-14.5, 2.4, 4.0], yaw: 0 },
        { archetype: 'BREACHER', pos: [14.5, 2.4, 4.0], yaw: 0 },
      ],
    ],
    rogueliteSpawns: [
      [-5.5, 0, 3.0], [5.5, 0, 3.0], [0, 0.8, 3.0], [-4.5, 0, -4.0], [4.5, 0, -4.0],
      [-14.5, 2.4, -2.0], [14.5, 2.4, -2.0], [-14.5, 2.4, -12.0], [14.5, 2.4, -12.0],
      [-5.5, 0, -13.5], [5.5, 0, -13.5], [0, 0, -16.5],
    ],
  }),

  // 20: THE ARCHITECT (Act III Final Boss Sanctum — The Crimson Core)
  makeBlueprint(19, {
    bossId: 'ARCHITECT',
    bossSpawn: { pos: [0, 3.2, -2.0], yaw: 0 },
    theme: THEME_CRIMSON_CORE,
    playerSpawn: { pos: [0, 0, 16.5], yaw: 0, startWeapon: 'SMG' },
    grappleAnchors: [
      [-11.5, 6.8, -8.5],
      [11.5, 6.8, -8.5],
      [-13.0, 6.8, 2.0],
      [13.0, 6.8, 2.0],
      [-10.0, 6.8, 11.5],
      [10.0, 6.8, 11.5],
    ],
    blocks: [
      { pos: [0, -0.5, 0], size: [40, 1, 40], mat: 'obsidian', collider: true },
      ...createPerimeterWalls(20, 20, 12.0, 'monolith'),
      // Radiant crimson sanctum floor conduit cross
      { pos: [0, 0.02, -2.0], size: [26.0, 0.03, 0.35], mat: 'conduit', collider: false },
      { pos: [0, 0.02, -2.0], size: [0.35, 0.03, 26.0], mat: 'conduit', collider: false },
      { pos: [0, 0.02, -2.0], size: [6.0, 0.04, 6.0], mat: 'conduit', collider: false },
      // Crisp crimson-amber architectural sanctum floor inlays (core border, pylon-ring frame & outer perimeter)
      { pos: [0, 0.032, -5.18], size: [6.5, 0.024, 0.14], mat: 'edgeStripCrimsonAmber', collider: false },
      { pos: [0, 0.032, 1.18], size: [6.5, 0.024, 0.14], mat: 'edgeStripCrimsonAmber', collider: false },
      { pos: [-3.18, 0.032, -2.0], size: [0.14, 0.024, 6.24], mat: 'edgeStripCrimsonAmber', collider: false },
      { pos: [3.18, 0.032, -2.0], size: [0.14, 0.024, 6.24], mat: 'edgeStripCrimsonAmber', collider: false },
      { pos: [0, 0.022, -12.5], size: [21.2, 0.02, 0.12], mat: 'edgeStripCrimsonAmber', collider: false },
      { pos: [0, 0.022, 8.5], size: [21.2, 0.02, 0.12], mat: 'edgeStripCrimsonAmber', collider: false },
      { pos: [-10.5, 0.022, -2.0], size: [0.12, 0.02, 20.9], mat: 'edgeStripCrimsonAmber', collider: false },
      { pos: [10.5, 0.022, -2.0], size: [0.12, 0.02, 20.9], mat: 'edgeStripCrimsonAmber', collider: false },
      { pos: [0, 0.02, -17.6], size: [35.3, 0.02, 0.10], mat: 'edgeStripCrimsonAmber', collider: false },
      { pos: [0, 0.02, 17.6], size: [35.3, 0.02, 0.10], mat: 'edgeStripCrimsonAmber', collider: false },
      { pos: [-17.6, 0.02, 0], size: [0.10, 0.02, 35.1], mat: 'edgeStripCrimsonAmber', collider: false },
      { pos: [17.6, 0.02, 0], size: [0.10, 0.02, 35.1], mat: 'edgeStripCrimsonAmber', collider: false },
      // 4 Outer cover monoliths (radius ~14.8m — clear of Architect's 3 Phase-2 Pylons at r=10.5m)
      { pos: [-13.8, 2.0, -13.8], size: [2.4, 4.0, 2.4], mat: 'monolith', collider: true },
      { pos: [13.8, 2.0, -13.8], size: [2.4, 4.0, 2.4], mat: 'monolith', collider: true },
      { pos: [-13.8, 2.0, 11.8], size: [2.4, 4.0, 2.4], mat: 'monolith', collider: true },
      { pos: [13.8, 2.0, 11.8], size: [2.4, 4.0, 2.4], mat: 'monolith', collider: true },
      // Low jumpable laser-cover monolith barriers around outer ring
      { pos: [-15.5, 1.1, -2.0], size: [1.6, 2.2, 4.2], mat: 'monolith', collider: true },
      { pos: [15.5, 1.1, -2.0], size: [1.6, 2.2, 4.2], mat: 'monolith', collider: true },
      { pos: [0, 1.1, -16.8], size: [4.8, 2.2, 1.6], mat: 'monolith', collider: true },
      // Monumental vertical crimson conduit wall columns (non-colliding)
      { pos: [-10.0, 6.0, -19.9], size: [0.32, 11.0, 0.14], mat: 'conduit', collider: false },
      { pos: [0.0, 6.0, -19.9], size: [0.46, 11.0, 0.14], mat: 'conduit', collider: false },
      { pos: [10.0, 6.0, -19.9], size: [0.32, 11.0, 0.14], mat: 'conduit', collider: false },
      { pos: [-19.9, 6.0, -2.0], size: [0.14, 11.0, 0.36], mat: 'conduit', collider: false },
      { pos: [19.9, 6.0, -2.0], size: [0.14, 11.0, 0.36], mat: 'conduit', collider: false },
    ],
    pickups: [
      { weaponId: 'KATANA', pos: [-4.5, 0, 13.5], ammo: 0 },
      { weaponId: 'RAILGUN', pos: [4.5, 0, 13.5], ammo: 2 },
      { weaponId: 'GRENADE', pos: [-12.5, 0, 2.0], ammo: 2 },
      { weaponId: 'SHOTGUN', pos: [12.5, 0, 2.0], ammo: 2 },
      { weaponId: 'SMG', pos: [0, 0, -14.0], ammo: 24 },
    ],
    waves: [
      [
        { archetype: 'DRONE', pos: [-8.5, 0, -10.5], yaw: 0 },
        { archetype: 'DRONE', pos: [8.5, 0, -10.5], yaw: 0 },
      ],
    ],
    rogueliteSpawns: [
      [-12.0, 0, 2.0], [12.0, 0, 2.0], [-8.5, 0, -10.5], [8.5, 0, -10.5],
      [0, 0, -14.0], [-7.5, 0, 9.0], [7.5, 0, 9.0],
    ],
  }),
];
