import * as THREE from 'three';
import { ENEMY_ARCHETYPES, PALETTE, WEAPONS } from '../config.js';
import { bus } from '../core/EventBus.js';

let _nextEnemyId = 1;

function wrapAngle(a) {
  let r = a;
  while (r > Math.PI) r -= Math.PI * 2;
  while (r < -Math.PI) r += Math.PI * 2;
  return r;
}

// Procedural faceted loft helper: connects rings of 2D/3D points into a sharp non-indexed BufferGeometry
function buildLoftedFacetGeometry(rings, closeBottom = true, closeTop = true) {
  const verts = [];
  const pushTri = (a, b, c) => {
    verts.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
  };

  for (let r = 0; r < rings.length - 1; r++) {
    const ringA = rings[r];
    const ringB = rings[r + 1];
    const n = ringA.length;
    for (let i = 0; i < n; i++) {
      const next = (i + 1) % n;
      const a0 = ringA[i];
      const a1 = ringA[next];
      const b0 = ringB[i];
      const b1 = ringB[next];
      pushTri(a0, a1, b1);
      pushTri(a0, b1, b0);
    }
  }

  if (closeBottom && rings.length > 0) {
    const bot = rings[0];
    const center = [0, 0, 0];
    for (let i = 0; i < bot.length; i++) {
      center[0] += bot[i][0];
      center[1] += bot[i][1];
      center[2] += bot[i][2];
    }
    center[0] /= bot.length;
    center[1] /= bot.length;
    center[2] /= bot.length;
    for (let i = 0; i < bot.length; i++) {
      const next = (i + 1) % bot.length;
      pushTri(center, bot[next], bot[i]);
    }
  }

  if (closeTop && rings.length > 0) {
    const top = rings[rings.length - 1];
    const center = [0, 0, 0];
    for (let i = 0; i < top.length; i++) {
      center[0] += top[i][0];
      center[1] += top[i][1];
      center[2] += top[i][2];
    }
    center[0] /= top.length;
    center[1] /= top.length;
    center[2] /= top.length;
    for (let i = 0; i < top.length; i++) {
      const next = (i + 1) % top.length;
      pushTri(center, top[i], top[next]);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.computeVertexNormals();
  return geo;
}

// Sculpted V-tapered crystalline ribcage / chest (local origin at waist/lower chest, extending up to neck)
function createFacetedChestGeometry() {
  // 8-point cross sections: front-center, front-right, right, back-right, back-center, back-left, left, front-left
  const makeRing = (y, rx, frontZ, backZ, chestCrest = 0, backCrest = 0) => [
    [0, y, frontZ + chestCrest],
    [rx * 0.72, y, frontZ * 0.74],
    [rx, y, 0.01],
    [rx * 0.70, y, -backZ * 0.76],
    [0, y, -(backZ + backCrest)],
    [-rx * 0.70, y, -backZ * 0.76],
    [-rx, y, 0.01],
    [-rx * 0.72, y, frontZ * 0.74],
  ];

  const rings = [
    makeRing(-0.24, 0.135, 0.095, 0.085, 0.015, 0.01),  // tapered waist
    makeRing(-0.08, 0.175, 0.125, 0.105, 0.03, 0.015),  // lower ribcage
    makeRing(0.11, 0.255, 0.155, 0.125, 0.055, 0.025),  // broad faceted sternum
    makeRing(0.24, 0.275, 0.135, 0.115, 0.03, 0.035),   // sharp shoulder ridge
    makeRing(0.30, 0.125, 0.085, 0.085, 0.01, 0.01),    // trapezius / collar neck base
  ];
  return buildLoftedFacetGeometry(rings, true, true);
}

// Angular faceted pelvis / hip block
function createFacetedPelvisGeometry() {
  const makeRing = (y, rx, fz, bz) => [
    [0, y, fz],
    [rx * 0.8, y, fz * 0.6],
    [rx, y, 0],
    [rx * 0.75, y, -bz * 0.65],
    [0, y, -bz],
    [-rx * 0.75, y, -bz * 0.65],
    [-rx, y, 0],
    [-rx * 0.8, y, fz * 0.6],
  ];
  const rings = [
    makeRing(-0.12, 0.055, 0.06, 0.055),
    makeRing(0.0, 0.185, 0.115, 0.105),
    makeRing(0.10, 0.145, 0.10, 0.092),
  ];
  return buildLoftedFacetGeometry(rings, true, true);
}

// Chiseled multi-faceted polygonal humanoid head / skull (facing +Z)
function createFacetedSkullGeometry() {
  const makeRing = (y, rx, frontZ, backZ, cheekBoost = 0) => [
    [0, y, frontZ],
    [rx * 0.68, y, frontZ * 0.65 + cheekBoost],
    [rx, y, -0.01],
    [rx * 0.72, y, -backZ * 0.72],
    [0, y, -backZ],
    [-rx * 0.72, y, -backZ * 0.72],
    [-rx, y, -0.01],
    [-rx * 0.68, y, frontZ * 0.65 + cheekBoost],
  ];

  const rings = [
    makeRing(-0.155, 0.042, 0.085, 0.04, 0),       // sharp chin point
    makeRing(-0.085, 0.095, 0.118, 0.095, 0.008),  // angular jawline
    makeRing(-0.005, 0.128, 0.135, 0.125, 0.018),  // chiseled cheekbones
    makeRing(0.068, 0.132, 0.142, 0.140, 0.012),   // sharp brow ridge
    makeRing(0.145, 0.112, 0.105, 0.132, 0),       // cranial temple facets
    makeRing(0.195, 0.052, 0.048, 0.068, 0),       // faceted crown apex
  ];
  return buildLoftedFacetGeometry(rings, true, true);
}

// Sculpted tapered hexagonal limb segment (top at y=0, bottom at y=-length)
function createFacetedLimbSegmentGeometry(topRx, topRz, midRx, midRz, botRx, botRz, length, sides = 6) {
  const makeRing = (y, rx, rz, frontBias = 0) => {
    const pts = [];
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2;
      const x = Math.sin(a) * rx;
      const z = Math.cos(a) * rz + (Math.cos(a) > 0 ? frontBias : 0);
      pts.push([x, y, z]);
    }
    return pts;
  };

  const rings = [
    makeRing(-length, botRx, botRz, 0.004),
    makeRing(-length * 0.42, midRx, midRz, 0.012),
    makeRing(0, topRx, topRz, 0.006),
  ];
  return buildLoftedFacetGeometry(rings, true, true);
}

// Flared angular pauldron plate for shoulders
function createPauldronGeometry() {
  const rings = [
    [
      [0, -0.09, 0.085],
      [0.105, -0.08, 0.045],
      [0.12, -0.07, -0.045],
      [0, -0.09, -0.085],
      [-0.075, -0.06, -0.055],
      [-0.075, -0.06, 0.055],
    ],
    [
      [0, 0.01, 0.11],
      [0.13, 0.02, 0.055],
      [0.135, 0.02, -0.055],
      [0, 0.01, -0.11],
      [-0.075, 0.02, -0.065],
      [-0.075, 0.02, 0.065],
    ],
    [
      [0, 0.09, 0.055],
      [0.065, 0.095, 0.025],
      [0.065, 0.095, -0.025],
      [0, 0.09, -0.055],
      [-0.055, 0.08, -0.035],
      [-0.055, 0.08, 0.035],
    ],
  ];
  return buildLoftedFacetGeometry(rings, true, true);
}

// Beveled 6-sided hexagonal crystal riot shield plate (faces +Z)
function createHexShieldPlateGeometry(radius = 0.56, aspectY = 1.24, depth = 0.07) {
  const verts = [];
  const pushTri = (a, b, c) => {
    verts.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
  };

  const outerF = [];
  const outerB = [];
  const innerF = [];
  const innerB = [];
  const sides = 6;
  for (let i = 0; i < sides; i++) {
    // Pointed top & bottom hex orientation
    const a = (i / sides) * Math.PI * 2;
    const x = Math.sin(a) * radius;
    const y = Math.cos(a) * radius * aspectY;
    outerF.push([x, y, depth * 0.35]);
    outerB.push([x, y, -depth * 0.35]);
    innerF.push([x * 0.72, y * 0.72, depth * 0.85]);
    innerB.push([x * 0.72, y * 0.72, -depth * 0.65]);
  }
  const centerF = [0, 0, depth * 1.15];
  const centerB = [0, 0, -depth * 0.75];

  for (let i = 0; i < sides; i++) {
    const n = (i + 1) % sides;
    // Front crystal pyramid & bevel
    pushTri(centerF, innerF[i], innerF[n]);
    pushTri(innerF[i], outerF[i], outerF[n]);
    pushTri(innerF[i], outerF[n], innerF[n]);
    // Back bevel
    pushTri(centerB, innerB[n], innerB[i]);
    pushTri(innerB[i], outerB[n], outerB[i]);
    pushTri(innerB[i], innerB[n], outerB[n]);
    // Outer chamfer edge
    pushTri(outerF[i], outerB[i], outerB[n]);
    pushTri(outerF[i], outerB[n], outerF[n]);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.computeVertexNormals();
  return geo;
}

// Glowing hexagonal perimeter border frame for Enforcer shield
function createHexShieldRimGeometry(outerR = 0.59, innerR = 0.525, aspectY = 1.24, depth = 0.085) {
  const verts = [];
  const pushTri = (a, b, c) => {
    verts.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
  };
  const sides = 6;
  const oF = [];
  const oB = [];
  const iF = [];
  const iB = [];
  const hz = depth * 0.5;

  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * Math.PI * 2;
    const sx = Math.sin(a);
    const cy = Math.cos(a) * aspectY;
    oF.push([sx * outerR, cy * outerR, hz]);
    oB.push([sx * outerR, cy * outerR, -hz]);
    iF.push([sx * innerR, cy * innerR, hz]);
    iB.push([sx * innerR, cy * innerR, -hz]);
  }

  for (let i = 0; i < sides; i++) {
    const n = (i + 1) % sides;
    // Front ring face
    pushTri(iF[i], oF[i], oF[n]);
    pushTri(iF[i], oF[n], iF[n]);
    // Back ring face
    pushTri(iB[i], oB[n], oB[i]);
    pushTri(iB[i], iB[n], oB[n]);
    // Outer rim edge
    pushTri(oF[i], oB[i], oB[n]);
    pushTri(oF[i], oB[n], oF[n]);
    // Inner rim edge
    pushTri(iF[i], iB[n], iB[i]);
    pushTri(iF[i], iF[n], iB[n]);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.computeVertexNormals();
  return geo;
}

// Tapered flowing energy ribbon for Blade Rusher
function createEnergyRibbonGeometry(length = 1.05, width = 0.085, segments = 6) {
  const verts = [];
  const pushTri = (a, b, c) => {
    verts.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
  };
  for (let i = 0; i < segments; i++) {
    const t0 = i / segments;
    const t1 = (i + 1) / segments;
    const z0 = -t0 * length;
    const z1 = -t1 * length;
    const w0 = width * (1 - t0 * 0.88);
    const w1 = width * (1 - t1 * 0.88);
    const y0 = -t0 * t0 * 0.16;
    const y1 = -t1 * t1 * 0.16;
    const a0 = [-w0, y0, z0];
    const b0 = [w0, y0, z0];
    const a1 = [-w1, y1, z1];
    const b1 = [w1, y1, z1];
    pushTri(a0, b0, b1);
    pushTri(a0, b1, a1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.computeVertexNormals();
  return geo;
}

// Crossed 3-fin star flare for muzzle telegraph charge
function createStarFlareGeometry(size = 0.24) {
  const verts = [];
  const pushQuad = (ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz) => {
    verts.push(ax, ay, az, bx, by, bz, cx, cy, cz);
    verts.push(ax, ay, az, cx, cy, cz, dx, dy, dz);
  };
  const s = size;
  const w = size * 0.18;
  // Horizontal diamond spike
  pushQuad(-s, 0, 0, 0, -w, 0, s, 0, 0, 0, w, 0);
  // Vertical diamond spike
  pushQuad(0, -s, 0, w, 0, 0, 0, s, 0, -w, 0, 0);
  // Diagonal +45 spike
  const d = s * 0.62;
  const dw = w * 0.72;
  pushQuad(-d, -d, 0, dw, -dw, 0, d, d, 0, -dw, dw, 0);
  // Diagonal -45 spike
  pushQuad(-d, d, 0, -dw, -dw, 0, d, -d, 0, dw, dw, 0);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.computeVertexNormals();
  return geo;
}

export class EnemyManager {
  constructor(scene, physics, materials, projectileSystem, timeSystem) {
    this.scene = scene;
    this.physics = physics;
    this.materials = materials;
    this.projectileSystem = projectileSystem;
    this.timeSystem = timeSystem;

    this.enemies = [];
    this.bossManager = null;
    this._projectileSpeedMult = 1.0;
    this.modifiers = {
      shatterNova: false,
    };
    this._dropWeaponCallback = null;

    this.enemyGroup = new THREE.Group();
    this.enemyGroup.name = 'EnemyCrystalGroup';
    if (this.scene) {
      this.scene.add(this.enemyGroup);
    }

    // Shared sculpted faceted crystalline humanoid geometries (zero-GC, instanced geometry reuse)
    this._chestGeo = createFacetedChestGeometry();
    this._pelvisGeo = createFacetedPelvisGeometry();
    this._headGeo = createFacetedSkullGeometry();
    this._neckGeo = createFacetedLimbSegmentGeometry(0.058, 0.055, 0.054, 0.052, 0.065, 0.062, 0.11, 6);
    this._pauldronGeo = createPauldronGeometry();
    this._upperArmGeo = createFacetedLimbSegmentGeometry(0.068, 0.066, 0.060, 0.058, 0.048, 0.048, 0.27, 6);
    this._forearmGeo = createFacetedLimbSegmentGeometry(0.052, 0.050, 0.055, 0.052, 0.036, 0.038, 0.25, 6);
    this._jointGeo = new THREE.OctahedronGeometry(0.056, 0);
    this._thighGeo = createFacetedLimbSegmentGeometry(0.088, 0.090, 0.076, 0.080, 0.058, 0.060, 0.37, 6);
    this._shinGeo = createFacetedLimbSegmentGeometry(0.062, 0.064, 0.058, 0.062, 0.042, 0.046, 0.38, 6);
    this._footGeo = createFacetedLimbSegmentGeometry(0.044, 0.055, 0.052, 0.095, 0.048, 0.115, 0.07, 6);

    // Internal glowing crystal core & vein spine
    this._coreGemGeo = new THREE.OctahedronGeometry(0.115, 0);
    this._coreGemGeo.scale(0.68, 1.55, 0.62);
    this._veinGeo = new THREE.OctahedronGeometry(0.035, 0);
    this._veinGeo.scale(0.45, 3.6, 0.45);

    // Archetype silhouette accent geometries
    this._shieldGeo = createHexShieldPlateGeometry(0.56, 1.24, 0.075);
    this._shieldRimGeo = createHexShieldRimGeometry(0.595, 0.525, 1.24, 0.085);
    this._crestGeo = new THREE.ConeGeometry(0.06, 0.22, 4);
    this._finGeo = new THREE.ConeGeometry(0.036, 0.28, 4);
    this._ribbonGeo = createEnergyRibbonGeometry(1.12, 0.078, 6);

    // V3 Drone & Heavy Gunner geometries
    this._droneEyeGeo = new THREE.OctahedronGeometry(0.36, 0);
    this._droneRingGeo = new THREE.TorusGeometry(0.62, 0.044, 6, 8);
    this._droneInnerRingGeo = new THREE.TorusGeometry(0.46, 0.024, 5, 8);
    this._heavyArmorGeo = new THREE.CylinderGeometry(0.32, 0.26, 0.44, 6);

    // Telegraph muzzle-charge geometries
    this._chargeOrbGeo = new THREE.IcosahedronGeometry(0.095, 0);
    this._chargeStarGeo = createStarFlareGeometry(0.28);
    this._chargeRingGeo = new THREE.RingGeometry(0.11, 0.145, 12);

    this._laserGeo = new THREE.CylinderGeometry(0.012, 0.012, 1, 5);
    this._laserGeo.rotateX(Math.PI * 0.5);
    this._laserGeo.translate(0, 0, 0.5);
    this._unitBoxGeo = new THREE.BoxGeometry(1, 1, 1);

    // Shared auxiliary materials
    this._obsidianMat =
      this.materials && typeof this.materials.createObsidianWeaponMaterial === 'function'
        ? this.materials.createObsidianWeaponMaterial(PALETTE.gold)
        : new THREE.MeshStandardMaterial({
            color: PALETTE.obsidian,
            roughness: 0.26,
            metalness: 0.78,
            flatShading: true,
          });

    this._titaniumMat =
      this.materials && this.materials.brushedTitanium
        ? this.materials.brushedTitanium
        : new THREE.MeshStandardMaterial({
            color: 0x626a78,
            roughness: 0.30,
            metalness: 0.88,
            flatShading: true,
          });

    this._coreGlowMat = new THREE.MeshBasicMaterial({
      color: 0xff627a,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });

    this._visorMat = new THREE.MeshBasicMaterial({
      color: 0xff2a44,
      toneMapped: false,
    });

    this._shieldRimMat = new THREE.MeshBasicMaterial({
      color: PALETTE.cyan,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });

    this._katanaEdgeMat = new THREE.MeshBasicMaterial({
      color: PALETTE.cyan,
      toneMapped: false,
    });

    this._rusherRibbonMat = new THREE.MeshBasicMaterial({
      color: 0xff2b55,
      transparent: true,
      opacity: 0.62,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
      toneMapped: false,
    });

    this._chargeOuterMat = new THREE.MeshBasicMaterial({
      color: 0xff4c12,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
      toneMapped: false,
    });

    this._chargeCoreMat = new THREE.MeshBasicMaterial({
      color: 0xfff4cc,
      transparent: true,
      opacity: 0.98,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });

    this._laserMat =
      this.materials && this.materials.laserBeam
        ? this.materials.laserBeam
        : new THREE.MeshBasicMaterial({
            color: PALETTE.crimson,
            transparent: true,
            opacity: 0.85,
            depthWrite: false,
          });

    // Zero-GC scratch vectors and structs
    this._eyeA = new THREE.Vector3();
    this._eyeB = new THREE.Vector3();
    this._toPlayer = new THREE.Vector3();
    this._moveDir = new THREE.Vector3();
    this._strafeDir = new THREE.Vector3();
    this._muzzlePos = new THREE.Vector3();
    this._aimDir = new THREE.Vector3();
    this._hitDir = new THREE.Vector3();
    this._shieldCenter = new THREE.Vector3();
    this._fwd = new THREE.Vector3();
    this._segDir = new THREE.Vector3();
    this._dropPos = new THREE.Vector3();
    this._dropVel = new THREE.Vector3();
    this._novaPos = new THREE.Vector3();
    this._novaDir = new THREE.Vector3();
    this._enemyCenter = new THREE.Vector3();
    this._rayOrigin = new THREE.Vector3();
    this._rayDir = new THREE.Vector3();
    this._hitPoint = { x: 0, y: 0, z: 0 };
    this._rayHit = {
      hit: false,
      distance: 0,
      point: { x: 0, y: 0, z: 0 },
      normal: { x: 0, y: 0, z: 0 },
      collider: null,
    };

    this._eventPos = new THREE.Vector3();
    this._eventDir = new THREE.Vector3();
    this._lastPlayerPos = new THREE.Vector3();
    this._yankDir = new THREE.Vector3();
    this._animClock = 0;
  }

  setModifiers(mods) {
    if (!mods) return;
    this.modifiers.shatterNova = Boolean(mods.shatterNova);
  }

  setBossManager(bossManager) {
    this.bossManager = bossManager || null;
    if (this.bossManager && typeof this.bossManager.setProjectileSpeedMult === 'function') {
      this.bossManager.setProjectileSpeedMult(this._projectileSpeedMult);
    }
  }

  setProjectileSpeedMult(mult) {
    const val = Number(mult);
    this._projectileSpeedMult = Number.isFinite(val) ? Math.max(0.25, Math.min(3.0, val)) : 1.0;
    if (this.bossManager && typeof this.bossManager.setProjectileSpeedMult === 'function') {
      this.bossManager.setProjectileSpeedMult(this._projectileSpeedMult);
    }
  }

  setDropWeaponCallback(fn) {
    this._dropWeaponCallback = typeof fn === 'function' ? fn : null;
  }

  _createCrystalMat() {
    if (this.materials && typeof this.materials.createCrystalMaterial === 'function') {
      return this.materials.createCrystalMaterial();
    }
    return new THREE.MeshStandardMaterial({
      color: PALETTE.crimson,
      emissive: PALETTE.crimsonDark,
      emissiveIntensity: 0.32,
      roughness: 0.12,
      metalness: 0.15,
      flatShading: true,
    });
  }

  _createShieldMat() {
    if (this.materials && typeof this.materials.createShieldMaterial === 'function') {
      return this.materials.createShieldMaterial(PALETTE.shieldBlue);
    }
    return new THREE.MeshStandardMaterial({
      color: PALETTE.shieldBlue,
      emissive: PALETTE.shieldBlue,
      emissiveIntensity: 0.35,
      roughness: 0.12,
      metalness: 0.1,
      transparent: true,
      opacity: 0.56,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
  }

  _setCrystalState(mat, flash, telegraph) {
    if (this.materials && typeof this.materials.setCrystalState === 'function') {
      this.materials.setCrystalState(mat, flash, telegraph);
    } else if (mat) {
      mat.emissiveIntensity = 0.32 + flash * 2.2 + telegraph * 1.4;
    }
  }

  _buildMuzzleChargeGroup() {
    const group = new THREE.Group();
    group.visible = false;

    const orb = new THREE.Mesh(this._chargeOrbGeo, this._chargeCoreMat);
    const starA = new THREE.Mesh(this._chargeStarGeo, this._chargeOuterMat);
    const starB = new THREE.Mesh(this._chargeStarGeo, this._chargeOuterMat);
    starB.rotation.y = Math.PI * 0.5;
    const ring = new THREE.Mesh(this._chargeRingGeo, this._chargeOuterMat);
    ring.position.z = 0.02;

    group.add(orb, starA, starB, ring);
    group.userData = { orb, starA, starB, ring };
    return group;
  }

  _buildHeldWeaponMesh(weaponId, includeMuzzleCharge = false) {
    const g = new THREE.Group();
    let muzzleZ = 0.36;

    if (weaponId === 'KATANA') {
      const hilt = new THREE.Mesh(this._unitBoxGeo, this._obsidianMat);
      hilt.scale.set(0.036, 0.044, 0.24);
      hilt.position.set(0, 0, 0.06);
      const tsuba = new THREE.Mesh(this._unitBoxGeo, this._titaniumMat);
      tsuba.scale.set(0.068, 0.075, 0.016);
      tsuba.position.set(0, 0, 0.18);
      const spine = new THREE.Mesh(this._unitBoxGeo, this._obsidianMat);
      spine.scale.set(0.015, 0.034, 0.84);
      spine.position.set(0, 0.012, 0.60);
      const edge = new THREE.Mesh(this._unitBoxGeo, this._katanaEdgeMat);
      edge.scale.set(0.008, 0.012, 0.86);
      edge.position.set(0, -0.008, 0.61);
      g.add(hilt, tsuba, spine, edge);
      muzzleZ = 0.96;
    } else if (weaponId === 'SHOTGUN') {
      const receiver = new THREE.Mesh(this._unitBoxGeo, this._obsidianMat);
      receiver.scale.set(0.082, 0.092, 0.30);
      receiver.position.set(0, 0.01, 0.15);
      const barrelTop = new THREE.Mesh(this._unitBoxGeo, this._titaniumMat);
      barrelTop.scale.set(0.042, 0.034, 0.44);
      barrelTop.position.set(0, 0.036, 0.46);
      const magTube = new THREE.Mesh(this._unitBoxGeo, this._obsidianMat);
      magTube.scale.set(0.036, 0.030, 0.38);
      magTube.position.set(0, -0.004, 0.42);
      const pump = new THREE.Mesh(this._unitBoxGeo, this._obsidianMat);
      pump.scale.set(0.062, 0.048, 0.18);
      pump.position.set(0, -0.014, 0.40);
      g.add(receiver, barrelTop, magTube, pump);
      muzzleZ = 0.70;
    } else if (weaponId === 'RAILGUN') {
      const chassis = new THREE.Mesh(this._unitBoxGeo, this._obsidianMat);
      chassis.scale.set(0.095, 0.105, 0.36);
      chassis.position.set(0, 0.01, 0.18);
      const railL = new THREE.Mesh(this._unitBoxGeo, this._titaniumMat);
      railL.scale.set(0.022, 0.038, 0.62);
      railL.position.set(-0.036, 0.022, 0.56);
      const railR = new THREE.Mesh(this._unitBoxGeo, this._titaniumMat);
      railR.scale.set(0.022, 0.038, 0.62);
      railR.position.set(0.036, 0.022, 0.56);
      const plasma = new THREE.Mesh(this._unitBoxGeo, this._katanaEdgeMat);
      plasma.scale.set(0.014, 0.016, 0.58);
      plasma.position.set(0, 0.022, 0.55);
      g.add(chassis, railL, railR, plasma);
      muzzleZ = 0.89;
    } else if (weaponId === 'SMG') {
      const receiver = new THREE.Mesh(this._unitBoxGeo, this._obsidianMat);
      receiver.scale.set(0.11, 0.11, 0.38);
      receiver.position.set(0, 0.01, 0.18);
      const barrelL = new THREE.Mesh(this._unitBoxGeo, this._titaniumMat);
      barrelL.scale.set(0.032, 0.032, 0.42);
      barrelL.position.set(-0.034, 0.028, 0.48);
      const barrelR = new THREE.Mesh(this._unitBoxGeo, this._titaniumMat);
      barrelR.scale.set(0.032, 0.032, 0.42);
      barrelR.position.set(0.034, 0.028, 0.48);
      const drum = new THREE.Mesh(this._unitBoxGeo, this._obsidianMat);
      drum.scale.set(0.12, 0.12, 0.10);
      drum.position.set(0, -0.055, 0.24);
      const rail = new THREE.Mesh(this._unitBoxGeo, this._katanaEdgeMat);
      rail.scale.set(0.022, 0.014, 0.34);
      rail.position.set(0, 0.072, 0.28);
      g.add(receiver, barrelL, barrelR, drum, rail);
      muzzleZ = 0.72;
    } else {
      // PISTOL
      const slide = new THREE.Mesh(this._unitBoxGeo, this._obsidianMat);
      slide.scale.set(0.052, 0.058, 0.28);
      slide.position.set(0, 0.032, 0.15);
      const barrel = new THREE.Mesh(this._unitBoxGeo, this._titaniumMat);
      barrel.scale.set(0.028, 0.028, 0.08);
      barrel.position.set(0, 0.034, 0.30);
      const grip = new THREE.Mesh(this._unitBoxGeo, this._obsidianMat);
      grip.scale.set(0.044, 0.125, 0.062);
      grip.position.set(0, -0.045, 0.06);
      grip.rotation.x = -0.22;
      g.add(slide, barrel, grip);
      muzzleZ = 0.36;
    }

    let muzzleCharge = null;
    if (includeMuzzleCharge) {
      muzzleCharge = this._buildMuzzleChargeGroup();
      muzzleCharge.position.set(0, 0.03, muzzleZ);
      g.add(muzzleCharge);
    }

    return { group: g, muzzleCharge };
  }

  _buildArticulatedArm(side, mat, isWeaponArm, pauldronScale = 1.0) {
    // side: +1 = left (+X), -1 = right (-X)
    const arm = new THREE.Group();
    arm.position.set(side * 0.31, 1.32, 0);

    // Angular faceted shoulder pauldron
    const pauldron = new THREE.Mesh(this._pauldronGeo, mat);
    pauldron.scale.set(side * pauldronScale, pauldronScale, pauldronScale);
    pauldron.position.set(side * 0.02, 0.03, 0);
    pauldron.castShadow = true;
    arm.add(pauldron);

    // Upper arm tapered faceted prism
    const upper = new THREE.Mesh(this._upperArmGeo, mat);
    upper.position.set(side * 0.02, -0.02, 0);
    upper.rotation.x = isWeaponArm ? -0.35 : -0.10;
    upper.castShadow = true;
    arm.add(upper);

    // Sharp elbow crystal facet joint
    const elbow = new THREE.Mesh(this._jointGeo, mat);
    elbow.position.set(side * 0.02, isWeaponArm ? -0.24 : -0.27, isWeaponArm ? 0.09 : 0.03);
    elbow.scale.set(0.95, 1.05, 1.15);
    elbow.castShadow = true;
    arm.add(elbow);

    // Tapered forearm
    const forearm = new THREE.Mesh(this._forearmGeo, mat);
    forearm.position.copy(elbow.position);
    forearm.rotation.x = isWeaponArm ? -Math.PI * 0.48 : -0.28;
    forearm.castShadow = true;
    arm.add(forearm);

    return arm;
  }

  _buildArticulatedLeg(side, mat) {
    const leg = new THREE.Group();
    leg.position.set(side * 0.135, 0.78, 0);

    const thigh = new THREE.Mesh(this._thighGeo, mat);
    thigh.position.set(0, 0, 0);
    thigh.castShadow = true;
    leg.add(thigh);

    // Sharp forward-angled knee crystal facet
    const knee = new THREE.Mesh(this._jointGeo, mat);
    knee.position.set(0, -0.36, 0.035);
    knee.scale.set(0.95, 1.15, 1.25);
    knee.castShadow = true;
    leg.add(knee);

    const shin = new THREE.Mesh(this._shinGeo, mat);
    shin.position.set(0, -0.37, -0.01);
    shin.castShadow = true;
    leg.add(shin);

    const foot = new THREE.Mesh(this._footGeo, mat);
    foot.position.set(0, -0.71, 0.045);
    foot.castShadow = true;
    leg.add(foot);

    return leg;
  }

  _buildDroneMesh(arch, mat) {
    const root = new THREE.Group();
    root.scale.setScalar(arch.scale);

    // Center visual assembly at y=0.48 so capsule [0..0.96] wraps the floating eye cleanly
    const eyeGroup = new THREE.Group();
    eyeGroup.position.set(0, 0.48, 0);

    const eyeCore = new THREE.Mesh(this._droneEyeGeo, mat);
    eyeCore.scale.set(1.0, 1.18, 1.0);
    eyeCore.castShadow = true;
    eyeGroup.add(eyeCore);

    // Bright glowing front optic lens
    const iris = new THREE.Mesh(this._unitBoxGeo, this._visorMat);
    iris.scale.set(0.24, 0.10, 0.14);
    iris.position.set(0, 0.02, 0.30);
    eyeGroup.add(iris);

    // Outer rotating titanium stabilizer ring + 4 crystal fins
    const droneRing = new THREE.Group();
    const ringMesh = new THREE.Mesh(this._droneRingGeo, this._titaniumMat);
    ringMesh.rotation.x = Math.PI * 0.5;
    ringMesh.castShadow = true;
    droneRing.add(ringMesh);
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2;
      const fin = new THREE.Mesh(this._finGeo, mat);
      fin.position.set(Math.cos(a) * 0.62, 0, Math.sin(a) * 0.62);
      fin.rotation.z = Math.PI * 0.5;
      fin.rotation.y = -a;
      fin.scale.set(0.9, 1.05, 0.9);
      droneRing.add(fin);
    }
    eyeGroup.add(droneRing);

    // Inner counter-rotating crimson gyro ring
    const droneInnerRing = new THREE.Mesh(this._droneInnerRingGeo, this._coreGlowMat);
    droneInnerRing.rotation.x = Math.PI * 0.32;
    eyeGroup.add(droneInnerRing);

    // Bottom muzzle charge emitter
    const muzzleCharge = this._buildMuzzleChargeGroup();
    muzzleCharge.position.set(0, -0.18, 0.42);
    eyeGroup.add(muzzleCharge);

    root.add(eyeGroup);

    return {
      root,
      torso: eyeGroup,
      head: eyeGroup,
      armL: null,
      armR: null,
      legL: null,
      legR: null,
      droneRing,
      droneInnerRing,
      weaponMesh: null,
      weaponMeshL: null,
      muzzleCharge,
      ribbons: [],
      shieldMesh: null,
      laserLine: null,
    };
  }

  _buildEnemyMesh(arch, mat, shieldMat) {
    if (arch.flying || arch.id === 'DRONE') {
      return this._buildDroneMesh(arch, mat);
    }

    const root = new THREE.Group();
    root.scale.setScalar(arch.scale);

    const isBreacher = arch.id === 'BREACHER';
    const isEnforcer = arch.id === 'ENFORCER';
    const isSniper = arch.id === 'SNIPER';
    const isRusher = arch.id === 'RUSHER';
    const isStriker = arch.id === 'STRIKER';
    const isHeavy = arch.id === 'HEAVY';

    // Faceted pelvis at waist
    const pelvis = new THREE.Mesh(this._pelvisGeo, mat);
    pelvis.position.set(0, 0.80, 0);
    pelvis.castShadow = true;
    pelvis.receiveShadow = true;
    root.add(pelvis);

    // Tapered V-shaped faceted chest group (preserves e.torso.rotation.x animations!)
    const torso = new THREE.Group();
    torso.position.set(0, 1.14, 0);

    const chestMesh = new THREE.Mesh(this._chestGeo, mat);
    if (isHeavy) {
      chestMesh.scale.set(1.28, 1.08, 1.24);
    } else if (isBreacher) {
      chestMesh.scale.set(1.16, 1.04, 1.14);
    } else if (isSniper) {
      chestMesh.scale.set(0.88, 1.04, 0.90);
    } else if (isRusher) {
      chestMesh.scale.set(0.94, 1.02, 0.96);
    }
    chestMesh.castShadow = true;
    chestMesh.receiveShadow = true;
    torso.add(chestMesh);

    // Bright glowing internal crystal core & diagonal chest veins
    const coreGem = new THREE.Mesh(this._coreGemGeo, this._coreGlowMat);
    coreGem.position.set(0, 0.06, isHeavy ? 0.18 : 0.13);
    torso.add(coreGem);

    const veinL = new THREE.Mesh(this._veinGeo, this._coreGlowMat);
    veinL.position.set(0.11, 0.10, 0.125);
    veinL.rotation.z = -0.48;
    const veinR = new THREE.Mesh(this._veinGeo, this._coreGlowMat);
    veinR.position.set(-0.11, 0.10, 0.125);
    veinR.rotation.z = 0.48;
    torso.add(veinL, veinR);

    // Neck prism
    const neck = new THREE.Mesh(this._neckGeo, mat);
    neck.position.set(0, 0.36, 0);
    torso.add(neck);

    // Archetype torso silhouette details
    const ribbons = [];
    if (isStriker) {
      // Sleek sharp collar fins flanking neck
      const collarL = new THREE.Mesh(this._finGeo, mat);
      collarL.position.set(0.16, 0.29, -0.02);
      collarL.rotation.set(-0.22, 0, -0.45);
      const collarR = new THREE.Mesh(this._finGeo, mat);
      collarR.position.set(-0.16, 0.29, -0.02);
      collarR.rotation.set(-0.22, 0, 0.45);
      torso.add(collarL, collarR);
    } else if (isHeavy) {
      // Armored obsidian breastplate harness & twin oversized shoulder armor stacks
      const plate = new THREE.Mesh(this._heavyArmorGeo, this._obsidianMat);
      plate.position.set(0, 0.04, 0.04);
      plate.scale.set(1.06, 0.96, 0.68);
      plate.castShadow = true;
      torso.add(plate);

      const heavyL = new THREE.Mesh(this._pauldronGeo, this._obsidianMat);
      heavyL.position.set(0.28, 0.28, 0);
      heavyL.scale.set(1.48, 1.32, 1.38);
      heavyL.rotation.z = -0.22;
      const heavyR = new THREE.Mesh(this._pauldronGeo, this._obsidianMat);
      heavyR.position.set(-0.28, 0.28, 0);
      heavyR.scale.set(-1.48, 1.32, 1.38);
      heavyR.rotation.z = 0.22;
      torso.add(heavyL, heavyR);
    } else if (isBreacher) {
      // Heavy flared juggernaut back/collar armor ridge
      const juggL = new THREE.Mesh(this._pauldronGeo, mat);
      juggL.position.set(0.24, 0.26, -0.02);
      juggL.scale.set(1.25, 1.15, 1.2);
      juggL.rotation.z = -0.25;
      const juggR = new THREE.Mesh(this._pauldronGeo, mat);
      juggR.position.set(-0.24, 0.26, -0.02);
      juggR.scale.set(-1.25, 1.15, 1.2);
      juggR.rotation.z = 0.25;
      torso.add(juggL, juggR);
    } else if (isSniper) {
      // Twin angled shoulder antenna fins
      const antL = new THREE.Mesh(this._finGeo, this._titaniumMat);
      antL.position.set(0.18, 0.36, -0.06);
      antL.scale.set(0.65, 1.55, 0.65);
      antL.rotation.set(-0.35, 0, -0.28);
      const antR = new THREE.Mesh(this._finGeo, this._titaniumMat);
      antR.position.set(-0.18, 0.36, -0.06);
      antR.scale.set(0.65, 1.55, 0.65);
      antR.rotation.set(-0.35, 0, 0.28);
      torso.add(antL, antR);
    } else if (isRusher) {
      // Dual glowing energy ribbon trails streaming from shoulders
      const ribL = new THREE.Mesh(this._ribbonGeo, this._rusherRibbonMat);
      ribL.position.set(0.22, 0.24, -0.10);
      ribL.rotation.set(0.12, 0.16, 0.2);
      const ribR = new THREE.Mesh(this._ribbonGeo, this._rusherRibbonMat);
      ribR.position.set(-0.22, 0.24, -0.10);
      ribR.rotation.set(0.12, -0.16, -0.2);
      torso.add(ribL, ribR);
      ribbons.push(ribL, ribR);
    }

    root.add(torso);

    // Chiseled multi-faceted polygonal head/skull group
    const head = new THREE.Group();
    head.position.set(0, 1.57, 0.01);

    const skullMesh = new THREE.Mesh(this._headGeo, mat);
    if (isSniper) {
      skullMesh.scale.set(0.90, 1.06, 1.08);
    } else if (isEnforcer || isBreacher || isHeavy) {
      skullMesh.scale.set(1.08, 1.04, 1.06);
    }
    skullMesh.castShadow = true;
    head.add(skullMesh);

    if (isSniper || isHeavy) {
      // Unmistakable glowing horizontal visor slit
      const visor = new THREE.Mesh(this._unitBoxGeo, this._visorMat);
      visor.scale.set(isHeavy ? 0.24 : 0.21, isHeavy ? 0.036 : 0.028, 0.055);
      visor.position.set(0, 0.036, 0.125);
      head.add(visor);
    }
    if (isRusher) {
      // Aggressive forward-raked head crest
      const crest = new THREE.Mesh(this._crestGeo, mat);
      crest.position.set(0, 0.17, 0.04);
      crest.rotation.x = 0.68;
      crest.scale.set(0.75, 1.45, 1.25);
      head.add(crest);
    } else if (isEnforcer || isHeavy) {
      // Heavy armored crown crest
      const crest = new THREE.Mesh(this._crestGeo, isHeavy ? this._obsidianMat : mat);
      crest.position.set(0, 0.18, -0.01);
      crest.rotation.x = -0.18;
      crest.scale.set(1.22, 1.12, 1.45);
      head.add(crest);
    }
    root.add(head);

    // Articulated arms with distinct shoulder pauldrons & joints
    const pauldronScale = isHeavy ? 1.52 : isBreacher ? 1.38 : isEnforcer ? 1.22 : isSniper ? 0.85 : 1.0;
    const armL = this._buildArticulatedArm(1, mat, isRusher, pauldronScale);
    const armR = this._buildArticulatedArm(-1, mat, true, pauldronScale);

    // Ranged enemies get a muzzle-charge telegraph assembly at the weapon tip
    const isRanged = arch.lungeSpeed === 0;
    const heldR = this._buildHeldWeaponMesh(arch.weapon, isRanged);
    const weaponMesh = heldR.group;
    weaponMesh.position.set(-0.02, -0.25, 0.34);
    armR.add(weaponMesh);

    let weaponMeshL = null;
    if (isRusher) {
      // Dual energy katanas on Blade Rusher!
      const heldL = this._buildHeldWeaponMesh('KATANA', false);
      weaponMeshL = heldL.group;
      weaponMeshL.position.set(0.02, -0.25, 0.34);
      armL.add(weaponMeshL);
    }

    root.add(armL, armR);

    // Articulated legs pivoting from hip sockets
    const legL = this._buildArticulatedLeg(1, mat);
    const legR = this._buildArticulatedLeg(-1, mat);
    root.add(legL, legR);

    // ENFORCER beveled hexagonal crystal riot shield + glowing cyan hex rim
    let shieldMesh = null;
    if (arch.hasShield) {
      shieldMesh = new THREE.Group();
      shieldMesh.position.set(0.10, 1.08, 0.48);
      const plate = new THREE.Mesh(this._shieldGeo, shieldMat);
      const rim = new THREE.Mesh(this._shieldRimGeo, this._shieldRimMat);
      shieldMesh.add(plate, rim);
      root.add(shieldMesh);
    }

    // SNIPER crisp laser sight
    let laserLine = null;
    if (arch.hasLaser) {
      laserLine = new THREE.Mesh(this._laserGeo, this._laserMat);
      laserLine.position.set(-0.33, 1.32, 0.56);
      laserLine.visible = false;
      root.add(laserLine);
    }

    return {
      root,
      torso,
      head,
      armL,
      armR,
      legL,
      legR,
      droneRing: null,
      droneInnerRing: null,
      weaponMesh,
      weaponMeshL,
      muzzleCharge: heldR.muzzleCharge,
      ribbons,
      shieldMesh,
      laserLine,
    };
  }

  _updateMuzzleCharge(enemy, realDt) {
    const mc = enemy.muzzleCharge;
    if (!mc) return;

    if (
      !enemy.alive ||
      !enemy.hasWeapon ||
      enemy.stunTimer > 0 ||
      enemy.state !== 'TELEGRAPH' ||
      enemy.telegraphTimer > 0.35 ||
      enemy.telegraphTimer <= 0
    ) {
      mc.visible = false;
      return;
    }

    mc.visible = true;
    const t = Math.max(0, Math.min(1, 1 - enemy.telegraphTimer / 0.35));
    const ease = t * t;
    const pulse = 0.86 + 0.14 * Math.sin(this._animClock * 48.0 + enemy.id);
    const s = (0.28 + ease * 1.38) * pulse;
    mc.scale.setScalar(s);

    const parts = mc.userData;
    if (parts) {
      parts.starA.rotation.z += (realDt || 0.016) * 14.0;
      parts.starB.rotation.z -= (realDt || 0.016) * 11.0;
      const coreScale = 0.45 + ease * 1.15;
      parts.orb.scale.setScalar(coreScale);
      const ringScale = 1.65 - t * 0.95;
      parts.ring.scale.setScalar(Math.max(0.35, ringScale));
    }
  }

  spawnEnemy(archetypeId, pos, yaw = 0) {
    const arch = ENEMY_ARCHETYPES[archetypeId] || ENEMY_ARCHETYPES.STRIKER;
    const mat = this._createCrystalMat();
    const shieldMat = arch.hasShield ? this._createShieldMat() : null;
    const rig = this._buildEnemyMesh(arch, mat, shieldMat);

    const px = Array.isArray(pos) ? pos[0] : (pos && pos.x) || 0;
    const rawPy = Array.isArray(pos) ? pos[1] : (pos && pos.y) || 0;
    const pz = Array.isArray(pos) ? pos[2] : (pos && pos.z) || 0;

    const isFlying = Boolean(arch.flying);
    const hoverH = arch.hoverHeight || 2.3;
    const py = isFlying ? rawPy + hoverH : rawPy;

    rig.root.position.set(px, py, pz);
    rig.root.rotation.y = yaw;
    this.enemyGroup.add(rig.root);

    const enemy = {
      id: _nextEnemyId++,
      archetypeId: arch.id,
      arch,
      alive: true,
      hasWeapon: true,
      isFlying,
      hoverBaseY: py,
      isAirborneLaunched: false,
      hp: arch.hp,
      maxHp: arch.hp,
      hasShield: arch.hasShield,
      shieldHp: arch.shieldHp,
      pos: new THREE.Vector3(px, py, pz),
      vel: new THREE.Vector3(),
      yaw,
      targetYaw: yaw,
      capsuleHeight: (isFlying ? 0.96 : 1.75) * arch.scale,
      capsuleRadius: (isFlying ? 0.48 : 0.42) * arch.scale,
      state: 'CHASE',
      fireCooldown: 0.45 + Math.random() * 0.65,
      telegraphTimer: 0,
      burstRemaining: 0,
      burstTimer: 0,
      burstIndex: 0,
      burstTotal: 1,
      stunTimer: 0,
      lungeTimer: 0,
      flashTimer: 0,
      shieldFlashTimer: 0,
      walkPhase: Math.random() * Math.PI * 2,
      strafeSign: Math.random() < 0.5 ? -1 : 1,
      strafeSwapTimer: 1.2 + Math.random() * 1.4,
      lungeDir: new THREE.Vector3(0, 0, 1),
      group: rig.root,
      mat,
      shieldMat,
      torso: rig.torso,
      head: rig.head,
      armL: rig.armL,
      armR: rig.armR,
      legL: rig.legL,
      legR: rig.legR,
      droneRing: rig.droneRing,
      droneInnerRing: rig.droneInnerRing,
      weaponMesh: rig.weaponMesh,
      weaponMeshL: rig.weaponMeshL,
      muzzleCharge: rig.muzzleCharge,
      ribbons: rig.ribbons,
      shieldMesh: rig.shieldMesh,
      laserLine: rig.laserLine,
    };

    this.enemies.push(enemy);
    return enemy;
  }

  _removeEnemy(enemy) {
    enemy.alive = false;
    if (enemy.muzzleCharge) enemy.muzzleCharge.visible = false;
    if (enemy.group && enemy.group.parent === this.enemyGroup) {
      this.enemyGroup.remove(enemy.group);
    }
    const idx = this.enemies.indexOf(enemy);
    if (idx !== -1) {
      this.enemies[idx] = this.enemies[this.enemies.length - 1];
      this.enemies.pop();
    }
  }

  _popEnemyWeapon(enemy, impulseDir) {
    if (!enemy.hasWeapon || !enemy.arch.weapon) return;
    enemy.hasWeapon = false;
    if (enemy.weaponMesh) {
      enemy.weaponMesh.visible = false;
    }
    if (enemy.weaponMeshL) {
      enemy.weaponMeshL.visible = false;
    }
    if (enemy.muzzleCharge) {
      enemy.muzzleCharge.visible = false;
    }

    if (!this._dropWeaponCallback) return;

    const scale = enemy.arch.scale;
    this._dropPos.set(enemy.pos.x, enemy.pos.y + 1.25 * scale, enemy.pos.z);

    if (impulseDir) {
      this._dropVel.set(impulseDir.x || 0, 0, impulseDir.z || 0);
      const lSq = this._dropVel.lengthSq();
      if (lSq > 1e-8) {
        this._dropVel.multiplyScalar(1 / Math.sqrt(lSq));
      } else {
        this._dropVel.set(Math.sin(enemy.yaw), 0, Math.cos(enemy.yaw));
      }
      this._dropVel.multiplyScalar(6.5);
      this._dropVel.y = 4.8;
    } else {
      this._dropVel.set((Math.random() - 0.5) * 3.0, 4.5, (Math.random() - 0.5) * 3.0);
    }

    const spec = WEAPONS[enemy.arch.weapon];
    const ammo = spec && spec.maxAmmo > 0 ? spec.maxAmmo : 0;
    this._dropWeaponCallback(enemy.arch.weapon, this._dropPos, this._dropVel, ammo);
  }

  killEnemy(enemy, hitDir, meta = null) {
    if (!enemy || !enemy.alive) return;

    const scale = enemy.arch.scale;
    const centerY = enemy.isFlying ? enemy.pos.y + 0.48 * scale : enemy.pos.y + 1.05 * scale;
    this._eventPos.set(enemy.pos.x, centerY, enemy.pos.z);

    if (hitDir) {
      this._eventDir.set(hitDir.x || 0, hitDir.y || 0, hitDir.z || 0);
      const lSq = this._eventDir.lengthSq();
      if (lSq > 1e-8) {
        this._eventDir.multiplyScalar(1 / Math.sqrt(lSq));
      } else {
        this._eventDir.set(0, 0.25, 1).normalize();
      }
    } else {
      this._eventDir.set(0, 0.35, 1).normalize();
    }

    const isHeadshot = Boolean(meta && meta.headshot);
    const isAirborne = Boolean(
      (meta && meta.airborne) || enemy.isFlying || enemy.pos.y > 0.35 || enemy.isAirborneLaunched
    );
    const isDeflected = Boolean(meta && meta.isDeflected);

    bus.emit('enemy:shattered', {
      archetypeId: enemy.archetypeId,
      position: this._eventPos,
      direction: this._eventDir,
      headshot: isHeadshot,
      airborne: isAirborne,
      isDeflected,
    });

    bus.emit('shatter:spawn', {
      position: this._eventPos,
      direction: this._eventDir,
      count: isHeadshot ? 44 : 36,
      color: PALETTE.crimson,
      speed: 11.5,
      scale: 0.16,
    });

    bus.emit('hitstop:trigger', { duration: isHeadshot ? 0.042 : 0.032 });
    bus.emit('postfx:pulse', { type: 'kill', intensity: 0.72 });

    // Pop weapon toward incoming hit reverse / upward
    this._hitDir.copy(this._eventDir).multiplyScalar(-0.4);
    this._popEnemyWeapon(enemy, this._hitDir);

    if (this.modifiers.shatterNova && this.projectileSystem) {
      this._novaPos.set(enemy.pos.x, centerY, enemy.pos.z);
      const radialCount = 5;
      for (let i = 0; i < radialCount; i++) {
        const angle = (i / radialCount) * Math.PI * 2;
        this._novaDir.set(Math.cos(angle), 0.04, Math.sin(angle)).normalize();
        this.projectileSystem.spawnBullet({
          origin: this._novaPos,
          dir: this._novaDir,
          speed: 26.0,
          isPlayerOwned: true,
          isDeflected: true,
          damage: 2,
          radius: 0.16,
          bounces: 0,
          color: i % 2 === 0 ? PALETTE.cyan : PALETTE.crimson,
          maxAge: 1.8,
          pierce: false,
        });
      }
    }

    this._removeEnemy(enemy);
  }

  _fireBurstShot(enemy, playerEyePos, burstIndex = 0, burstTotal = 1) {
    if (!this.projectileSystem || !enemy.hasWeapon) return;
    const arch = enemy.arch;
    const scale = arch.scale;
    const fwdX = Math.sin(enemy.yaw);
    const fwdZ = Math.cos(enemy.yaw);

    if (enemy.isFlying) {
      this._muzzlePos.set(
        enemy.pos.x + fwdX * (0.42 * scale),
        enemy.pos.y + 0.34 * scale,
        enemy.pos.z + fwdZ * (0.42 * scale)
      );
    } else {
      this._muzzlePos.set(
        enemy.pos.x + fwdX * (0.58 * scale) - fwdZ * (0.28 * scale),
        enemy.pos.y + 1.32 * scale,
        enemy.pos.z + fwdZ * (0.58 * scale) + fwdX * (0.28 * scale)
      );
    }

    this._aimDir.subVectors(playerEyePos, this._muzzlePos);
    const aimLenSq = this._aimDir.lengthSq();
    if (aimLenSq > 1e-8) {
      this._aimDir.multiplyScalar(1 / Math.sqrt(aimLenSq));
    } else {
      this._aimDir.set(fwdX, 0, fwdZ);
    }

    // HEAVY 7-round horizontal suppressive fan sweep
    if (arch.id === 'HEAVY' && burstTotal > 1) {
      const sweepOffset = ((burstIndex / Math.max(1, burstTotal - 1)) - 0.5) * 0.24;
      const rightX = Math.cos(enemy.yaw);
      const rightZ = -Math.sin(enemy.yaw);
      this._aimDir.x += rightX * sweepOffset + (Math.random() - 0.5) * arch.spread * 0.6;
      this._aimDir.y += (Math.random() - 0.5) * arch.spread * 0.35;
      this._aimDir.z += rightZ * sweepOffset + (Math.random() - 0.5) * arch.spread * 0.6;
      const jLenSq = this._aimDir.lengthSq();
      if (jLenSq > 1e-8) this._aimDir.multiplyScalar(1 / Math.sqrt(jLenSq));
    } else if (arch.spread > 0) {
      this._aimDir.x += (Math.random() - 0.5) * arch.spread;
      this._aimDir.y += (Math.random() - 0.5) * arch.spread * 0.5;
      this._aimDir.z += (Math.random() - 0.5) * arch.spread;
      const jLenSq = this._aimDir.lengthSq();
      if (jLenSq > 1e-8) this._aimDir.multiplyScalar(1 / Math.sqrt(jLenSq));
    }

    const bulletSpeed = (arch.bulletSpeed || 28.0) * this._projectileSpeedMult;
    this.projectileSystem.spawnBullet({
      origin: this._muzzlePos,
      dir: this._aimDir,
      speed: bulletSpeed,
      isPlayerOwned: false,
      isDeflected: false,
      damage: 1,
      radius: arch.id === 'SNIPER' ? 0.12 : arch.id === 'DRONE' ? 0.115 : 0.11,
      bounces: 0,
      color: arch.id === 'SNIPER' || arch.id === 'DRONE' ? PALETTE.crimson : PALETTE.enemyBullet,
      maxAge: 4.5,
    });
  }

  _fireEnemyWeapon(enemy, playerEyePos) {
    const arch = enemy.arch;
    const scale = arch.scale;
    if (enemy.muzzleCharge) enemy.muzzleCharge.visible = false;

    if (arch.lungeSpeed > 0) {
      // RUSHER enters lunge
      enemy.state = 'LUNGE';
      enemy.lungeTimer = 0.28;
      this._toPlayer.set(
        playerEyePos.x - enemy.pos.x,
        0,
        playerEyePos.z - enemy.pos.z
      );
      const lSq = this._toPlayer.lengthSq();
      if (lSq > 1e-8) {
        this._toPlayer.multiplyScalar(1 / Math.sqrt(lSq));
      } else {
        this._toPlayer.set(Math.sin(enemy.yaw), 0, Math.cos(enemy.yaw));
      }
      enemy.lungeDir.copy(this._toPlayer);
      enemy.fireCooldown = arch.fireRate;
      return;
    }

    if (!this.projectileSystem || !enemy.hasWeapon) {
      enemy.state = 'CHASE';
      enemy.fireCooldown = arch.fireRate;
      return;
    }

    // Sequential burst fire (DRONE 3-round laser burst, HEAVY 7-round suppressive stream)
    if (arch.burstDelay > 0 && arch.pellets > 1) {
      this._fireBurstShot(enemy, playerEyePos, 0, arch.pellets);
      enemy.state = 'BURST';
      enemy.burstTotal = arch.pellets;
      enemy.burstIndex = 1;
      enemy.burstRemaining = arch.pellets - 1;
      enemy.burstTimer = arch.burstDelay;
      return;
    }

    const fwdX = Math.sin(enemy.yaw);
    const fwdZ = Math.cos(enemy.yaw);
    this._muzzlePos.set(
      enemy.pos.x + fwdX * (0.58 * scale) - fwdZ * (0.28 * scale),
      enemy.pos.y + 1.32 * scale,
      enemy.pos.z + fwdZ * (0.58 * scale) + fwdX * (0.28 * scale)
    );

    this._aimDir.subVectors(playerEyePos, this._muzzlePos);
    const aimLenSq = this._aimDir.lengthSq();
    if (aimLenSq > 1e-8) {
      this._aimDir.multiplyScalar(1 / Math.sqrt(aimLenSq));
    } else {
      this._aimDir.set(fwdX, 0, fwdZ);
    }

    const bulletSpeed = (arch.bulletSpeed || 28.0) * this._projectileSpeedMult;

    if (arch.pellets > 1 && typeof this.projectileSystem.spawnShotgunBlast === 'function') {
      this.projectileSystem.spawnShotgunBlast({
        origin: this._muzzlePos,
        dir: this._aimDir,
        pellets: arch.pellets,
        spread: arch.spread,
        speed: bulletSpeed,
        isPlayerOwned: false,
        damage: 1,
        bounces: 0,
        color: PALETTE.enemyBullet,
      });
    } else {
      this._fireBurstShot(enemy, playerEyePos, 0, 1);
    }

    enemy.state = 'CHASE';
    enemy.fireCooldown = arch.fireRate * (0.88 + Math.random() * 0.24);
  }

  applySlamShockwave(origin, radius, damage = 1) {
    if (!origin) return 0;
    const r = Math.max(0.5, Number(radius) || 6.5);
    const rSq = r * r;
    let affected = 0;

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (!e.alive) continue;

      const dx = e.pos.x - origin.x;
      const dy = e.pos.y - origin.y;
      const dz = e.pos.z - origin.z;
      const horizDistSq = dx * dx + dz * dz;
      if (horizDistSq > rSq || Math.abs(dy) > 4.2) continue;

      affected++;
      const horizDist = Math.sqrt(horizDistSq);
      const nx = horizDist > 1e-4 ? dx / horizDist : 0;
      const nz = horizDist > 1e-4 ? dz / horizDist : 1;

      e.vel.x = nx * 4.5;
      e.vel.y = 11.5;
      e.vel.z = nz * 4.5;
      e.stunTimer = Math.max(e.stunTimer, 1.4);
      e.flashTimer = 0.20;
      e.isAirborneLaunched = true;
      e.burstRemaining = 0;
      if (e.muzzleCharge) e.muzzleCharge.visible = false;
      if (e.laserLine) e.laserLine.visible = false;

      // Shatter crystal shields on slam impact
      if (e.hasShield && e.shieldHp > 0) {
        e.hasShield = false;
        e.shieldHp = 0;
        if (e.shieldMesh) e.shieldMesh.visible = false;
        this._eventPos.set(e.pos.x, e.pos.y + 1.1 * e.arch.scale, e.pos.z);
        this._eventDir.set(nx, 0.7, nz).normalize();
        bus.emit('shield:shattered', {
          position: this._eventPos,
          direction: this._eventDir,
        });
        bus.emit('shatter:spawn', {
          position: this._eventPos,
          direction: this._eventDir,
          count: 20,
          color: PALETTE.shieldBlue,
          speed: 10.0,
          scale: 0.14,
        });
      }

      if (damage > 0) {
        e.hp -= damage;
        if (e.hp <= 0) {
          this._hitDir.set(nx, 0.85, nz).normalize();
          this.killEnemy(e, this._hitDir, { headshot: false, airborne: true });
          continue;
        }
      }

      this._eventPos.set(e.pos.x, e.pos.y + 1.0 * e.arch.scale, e.pos.z);
      bus.emit('enemy:hit', {
        archetypeId: e.archetypeId,
        position: this._eventPos,
        stunned: true,
      });
    }

    if (this.bossManager && typeof this.bossManager.applySlamShockwave === 'function') {
      affected += this.bossManager.applySlamShockwave(origin, r, damage);
    }

    return affected;
  }

  yankEnemy(enemy) {
    if (!enemy || !enemy.alive) return false;
    enemy.stunTimer = Math.max(enemy.stunTimer, 1.3);
    enemy.flashTimer = 0.22;
    enemy.burstRemaining = 0;
    enemy.state = 'STUNNED';
    if (enemy.muzzleCharge) enemy.muzzleCharge.visible = false;
    if (enemy.laserLine) enemy.laserLine.visible = false;

    // Pop weapon cleanly toward player for mid-air snatch
    this._yankDir.subVectors(this._lastPlayerPos, enemy.pos);
    this._yankDir.y = 0;
    const lSq = this._yankDir.lengthSq();
    if (lSq > 1e-6) {
      this._yankDir.multiplyScalar(1 / Math.sqrt(lSq));
    } else {
      this._yankDir.set(Math.sin(enemy.yaw), 0, Math.cos(enemy.yaw));
    }

    this._popEnemyWeapon(enemy, this._yankDir);

    // Slight aerial pop for stylish follow-up
    if (!enemy.isFlying) {
      enemy.vel.x += this._yankDir.x * 3.2;
      enemy.vel.z += this._yankDir.z * 3.2;
      enemy.vel.y = Math.max(enemy.vel.y, 4.2);
      enemy.isAirborneLaunched = true;
    }

    const scale = enemy.arch.scale;
    this._eventPos.set(
      enemy.pos.x,
      enemy.pos.y + (enemy.isFlying ? 0.48 : 1.15) * scale,
      enemy.pos.z
    );
    bus.emit('enemy:hit', {
      archetypeId: enemy.archetypeId,
      position: this._eventPos,
      stunned: true,
    });
    bus.emit('shatter:spawn', {
      position: this._eventPos,
      direction: this._yankDir,
      count: 10,
      color: PALETTE.cyan,
      speed: 9.0,
      scale: 0.11,
    });

    return true;
  }

  update(gameDt, realDt, playerPos, playerEyePos, onHitPlayer) {
    const gDt = Math.max(0, gameDt || 0);
    const rDt = Math.max(0, realDt || 0);
    this._animClock += rDt;
    if (playerPos) {
      this._lastPlayerPos.copy(playerPos);
    }

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (!e.alive) continue;

      const arch = e.arch;
      const scale = arch.scale;

      // Spin floating drone rings smoothly even during brief slow-mo
      if (e.droneRing) {
        e.droneRing.rotation.y += (gDt * 2.8 + rDt * 0.45);
        e.droneRing.rotation.z = Math.sin(this._animClock * 2.4 + e.id) * 0.18;
      }
      if (e.droneInnerRing) {
        e.droneInnerRing.rotation.z -= (gDt * 4.2 + rDt * 0.65);
        e.droneInnerRing.rotation.y += (gDt * 1.8 + rDt * 0.25);
      }

      if (e.flashTimer > 0) {
        e.flashTimer = Math.max(0, e.flashTimer - rDt);
      }
      if (e.shieldFlashTimer > 0) {
        e.shieldFlashTimer = Math.max(0, e.shieldFlashTimer - rDt);
        if (e.shieldMat) {
          this._setCrystalState(e.shieldMat, e.shieldFlashTimer > 0 ? 1 : 0, 0);
        }
      }

      if (gDt <= 0) {
        // Still update material flash & muzzle-charge smoothly during hitstop
        const flashNorm = e.flashTimer > 0 ? Math.min(1, e.flashTimer / 0.14) : 0;
        const telNorm =
          e.state === 'TELEGRAPH' && arch.telegraphTime > 0
            ? 1 - Math.max(0, e.telegraphTimer / arch.telegraphTime)
            : 0;
        this._setCrystalState(e.mat, flashNorm, telNorm);
        this._updateMuzzleCharge(e, rDt);
        continue;
      }

      // Gravity (flying drones hover smoothly unless stunned)
      if (!e.isFlying) {
        e.vel.y -= 24.0 * gDt;
      } else if (e.stunTimer > 0) {
        e.vel.y -= 10.0 * gDt;
      } else {
        const targetY = e.hoverBaseY + Math.sin(this._animClock * 3.1 + e.id * 1.3) * 0.18;
        e.vel.y = (targetY - e.pos.y) * 4.5;
      }

      // Stunned state
      if (e.stunTimer > 0) {
        e.stunTimer = Math.max(0, e.stunTimer - gDt);
        e.state = 'STUNNED';
        e.burstRemaining = 0;
        if (e.laserLine) e.laserLine.visible = false;
        if (e.muzzleCharge) e.muzzleCharge.visible = false;

        e.vel.x *= Math.exp(-8 * gDt);
        e.vel.z *= Math.exp(-8 * gDt);
        const stunMove = this.physics.moveCapsule(e.pos, e.vel, e.capsuleRadius, e.capsuleHeight, gDt, 0.48);
        if (stunMove.grounded && e.vel.y <= 0 && !e.isFlying && e.stunTimer < 1.1) {
          e.isAirborneLaunched = false;
        }

        e.group.position.copy(e.pos);
        if (e.torso && !e.isFlying) e.torso.rotation.x = -0.32;
        if (e.head && !e.isFlying) e.head.rotation.x = -0.35;
        this._setCrystalState(e.mat, 0.65 + 0.35 * Math.sin(e.stunTimer * 30), 0);

        if (e.stunTimer <= 0) {
          e.state = 'CHASE';
          if (e.torso && !e.isFlying) e.torso.rotation.x = 0;
          if (e.head && !e.isFlying) e.head.rotation.x = 0;
        }
        continue;
      }

      // Direction & distance to player
      const dx = playerPos.x - e.pos.x;
      const dz = playerPos.z - e.pos.z;
      const horizDistSq = dx * dx + dz * dz;
      const horizDist = Math.sqrt(horizDistSq);

      if (horizDist > 1e-4) {
        e.targetYaw = Math.atan2(dx, dz);
        this._moveDir.set(dx / horizDist, 0, dz / horizDist);
      } else {
        this._moveDir.set(Math.sin(e.yaw), 0, Math.cos(e.yaw));
      }

      // Rotate yaw toward player
      const yawDiff = wrapAngle(e.targetYaw - e.yaw);
      const turnRate = e.state === 'TELEGRAPH' ? 3.5 : e.state === 'BURST' ? 5.2 : 8.2;
      const maxTurn = turnRate * gDt;
      if (Math.abs(yawDiff) <= maxTurn) {
        e.yaw = e.targetYaw;
      } else {
        e.yaw += Math.sign(yawDiff) * maxTurn;
      }

      // LOS check from enemy eye to player eye
      this._eyeA.set(e.pos.x, e.pos.y + (e.isFlying ? 0.48 : 1.48) * scale, e.pos.z);
      const hasLOS = this.physics.hasLineOfSight(this._eyeA, playerEyePos);

      // Strafe swap timer
      e.strafeSwapTimer -= gDt;
      if (e.strafeSwapTimer <= 0) {
        e.strafeSwapTimer = 1.4 + Math.random() * 1.6;
        e.strafeSign *= -1;
      }

      let moveSpeed = 0;

      if (e.state === 'BURST') {
        e.vel.x *= Math.exp(-6 * gDt);
        e.vel.z *= Math.exp(-6 * gDt);
        e.burstTimer -= gDt;
        if (e.burstTimer <= 0) {
          if (e.burstRemaining > 0 && e.hasWeapon) {
            this._fireBurstShot(e, playerEyePos, e.burstIndex, e.burstTotal);
            e.burstIndex++;
            e.burstRemaining--;
            e.burstTimer = arch.burstDelay || 0.09;
          }
          if (e.burstRemaining <= 0) {
            e.state = 'CHASE';
            e.fireCooldown = arch.fireRate * (0.88 + Math.random() * 0.24);
          }
        }
      } else if (e.state === 'LUNGE') {
        e.lungeTimer -= gDt;
        e.vel.x = e.lungeDir.x * arch.lungeSpeed;
        e.vel.z = e.lungeDir.z * arch.lungeSpeed;
        moveSpeed = arch.lungeSpeed;

        // Dual-blade aggressive lunge pose
        if (e.armR) e.armR.rotation.x = -0.9;
        if (e.weaponMeshL && e.armL) e.armL.rotation.x = -0.82;

        const dyPlayer = Math.abs(playerPos.y - e.pos.y);
        if (horizDist <= arch.meleeRange && dyPlayer < 1.65) {
          if (typeof onHitPlayer === 'function') {
            onHitPlayer(e.pos, e);
          }
          e.state = 'CHASE';
          e.lungeTimer = 0;
          e.fireCooldown = arch.fireRate;
        } else if (e.lungeTimer <= 0) {
          e.state = 'CHASE';
          if (e.armR) e.armR.rotation.x = 0;
          if (e.weaponMeshL && e.armL) e.armL.rotation.x = 0;
        }
      } else if (e.state === 'TELEGRAPH') {
        e.telegraphTimer -= gDt;
        const speedFactor = arch.id === 'SNIPER' || arch.id === 'HEAVY' ? 0 : 0.22;
        e.vel.x = this._moveDir.x * arch.speed * speedFactor;
        e.vel.z = this._moveDir.z * arch.speed * speedFactor;
        moveSpeed = arch.speed * speedFactor;

        if (e.laserLine) {
          e.laserLine.visible = true;
          const fwdX = Math.sin(e.yaw);
          const fwdZ = Math.cos(e.yaw);
          this._rayOrigin.set(
            e.pos.x + fwdX * (0.56 * scale) - fwdZ * (0.32 * scale),
            e.pos.y + 1.32 * scale,
            e.pos.z + fwdZ * (0.56 * scale) + fwdX * (0.32 * scale)
          );
          this._rayDir.subVectors(playerEyePos, this._rayOrigin);
          const rLenSq = this._rayDir.lengthSq();
          if (rLenSq > 1e-8) {
            const rLen = Math.sqrt(rLenSq);
            this._rayDir.multiplyScalar(1 / rLen);
            const hit = this.physics.raycastWorld(this._rayOrigin, this._rayDir, 60, this._rayHit);
            const beamLen = hit.hit ? Math.min(hit.distance, rLen + 0.5) : 55;
            e.laserLine.lookAt(
              this._rayOrigin.x + this._rayDir.x * 10,
              this._rayOrigin.y + this._rayDir.y * 10,
              this._rayOrigin.z + this._rayDir.z * 10
            );
            e.laserLine.scale.set(1, 1, Math.max(0.2, beamLen / scale));
          }
        }

        if (e.telegraphTimer <= 0) {
          if (e.laserLine) e.laserLine.visible = false;
          this._fireEnemyWeapon(e, playerEyePos);
        }
      } else {
        // CHASE state
        if (e.laserLine) e.laserLine.visible = false;
        if (e.armR) e.armR.rotation.x = 0;

        this._strafeDir.set(-this._moveDir.z * e.strafeSign, 0, this._moveDir.x * e.strafeSign);

        let desiredVx = 0;
        let desiredVz = 0;
        if (!hasLOS || horizDist > arch.preferredRange * 1.15) {
          desiredVx = this._moveDir.x * arch.speed + this._strafeDir.x * arch.speed * 0.25;
          desiredVz = this._moveDir.z * arch.speed + this._strafeDir.z * arch.speed * 0.25;
        } else if (horizDist < arch.preferredRange * 0.65 && arch.lungeSpeed === 0) {
          desiredVx = -this._moveDir.x * arch.speed * 0.6 + this._strafeDir.x * arch.speed * 0.55;
          desiredVz = -this._moveDir.z * arch.speed * 0.6 + this._strafeDir.z * arch.speed * 0.55;
        } else if (arch.lungeSpeed === 0) {
          desiredVx = this._strafeDir.x * arch.speed * 0.65;
          desiredVz = this._strafeDir.z * arch.speed * 0.65;
        } else {
          desiredVx = this._moveDir.x * arch.speed;
          desiredVz = this._moveDir.z * arch.speed;
        }

        // Gentle enemy-enemy separation so crystal units don't stack
        for (let j = 0; j < this.enemies.length; j++) {
          if (i === j) continue;
          const other = this.enemies[j];
          if (!other.alive) continue;
          const sx = e.pos.x - other.pos.x;
          const sz = e.pos.z - other.pos.z;
          const sDistSq = sx * sx + sz * sz;
          if (sDistSq > 1e-6 && sDistSq < 1.35 * 1.35) {
            const sDist = Math.sqrt(sDistSq);
            const push = ((1.35 - sDist) / 1.35) * 4.5;
            desiredVx += (sx / sDist) * push;
            desiredVz += (sz / sDist) * push;
          }
        }

        e.vel.x = desiredVx;
        e.vel.z = desiredVz;
        moveSpeed = Math.hypot(desiredVx, desiredVz);

        // Fire / Telegraph trigger
        e.fireCooldown -= gDt;
        const maxEngage = arch.id === 'SNIPER' ? 55 : arch.lungeSpeed > 0 ? 7.5 : 36;
        if (e.fireCooldown <= 0 && hasLOS && horizDist <= maxEngage && (e.hasWeapon || arch.lungeSpeed > 0)) {
          e.state = 'TELEGRAPH';
          e.telegraphTimer = arch.telegraphTime;
          this._eventPos.set(e.pos.x, e.pos.y + (e.isFlying ? 0.48 : 1.4) * scale, e.pos.z);
          bus.emit('enemy:telegraph', {
            archetypeId: e.archetypeId,
            position: this._eventPos,
          });
        }
      }

      // Move capsule through world
      const moveRes = this.physics.moveCapsule(
        e.pos,
        e.vel,
        e.capsuleRadius,
        e.capsuleHeight,
        gDt,
        e.isFlying ? 0 : 0.48
      );
      if (moveRes.hitWall && e.state === 'CHASE') {
        e.strafeSign *= -1;
      }
      if (moveRes.grounded && e.vel.y <= 0 && !e.isFlying) {
        e.isAirborneLaunched = false;
      }

      // Sync visual transform & walk cycle
      e.group.position.copy(e.pos);
      e.group.rotation.y = e.yaw;

      if (!e.isFlying && e.legL && e.legR && e.armL) {
        if (moveSpeed > 0.4) {
          e.walkPhase += moveSpeed * gDt * 2.2;
          const swing = Math.sin(e.walkPhase) * 0.44;
          e.legL.rotation.x = swing;
          e.legR.rotation.x = -swing;
          if (e.state !== 'LUNGE') {
            e.armL.rotation.x = -swing * 0.42;
          }
        } else {
          e.legL.rotation.x *= Math.exp(-10 * gDt);
          e.legR.rotation.x *= Math.exp(-10 * gDt);
          if (e.state !== 'LUNGE') {
            e.armL.rotation.x *= Math.exp(-10 * gDt);
          }
        }
      }

      // Animate Blade Rusher energy ribbons trailing smoothly behind motion
      if (e.ribbons && e.ribbons.length > 0) {
        const stretch = 0.85 + Math.min(0.65, moveSpeed * 0.06);
        const wave = Math.sin(this._animClock * 9.5 + e.id * 1.7) * 0.14;
        e.ribbons[0].rotation.x = 0.08 + wave;
        e.ribbons[0].scale.z = stretch;
        if (e.ribbons[1]) {
          e.ribbons[1].rotation.x = 0.08 - wave;
          e.ribbons[1].scale.z = stretch;
        }
      }

      if (!e.isFlying && e.torso && e.head) {
        e.torso.rotation.x = e.state === 'TELEGRAPH' ? -0.08 : e.state === 'LUNGE' ? 0.22 : 0;
        e.head.rotation.x = 0;
      }

      const flashNorm = e.flashTimer > 0 ? Math.min(1, e.flashTimer / 0.14) : 0;
      const telNorm =
        e.state === 'TELEGRAPH' && arch.telegraphTime > 0
          ? 1 - Math.max(0, e.telegraphTimer / arch.telegraphTime)
          : e.state === 'BURST'
            ? 0.65
            : 0;
      this._setCrystalState(e.mat, flashNorm, telNorm);
      this._updateMuzzleCharge(e, rDt);
    }
  }

  checkProjectileHit(p0, p1, proj) {
    const piercesShield = Boolean(proj && (proj.piercesShield || proj.pierce));
    const dmg = (proj && proj.damage) || 1;

    this._segDir.set(p1.x - p0.x, p1.y - p0.y, p1.z - p0.z);
    const segLenSq = this._segDir.lengthSq();
    if (segLenSq > 1e-8) {
      this._segDir.multiplyScalar(1 / Math.sqrt(segLenSq));
    } else {
      this._segDir.set(0, 0, 1);
    }

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (!e.alive) continue;
      if (proj && proj._hitIds && proj._hitIds.has(e.id)) continue;

      const scale = e.arch.scale;

      // Test Enforcer front crystal shield first
      if (e.hasShield && e.shieldHp > 0 && !piercesShield) {
        const fwdX = Math.sin(e.yaw);
        const fwdZ = Math.cos(e.yaw);
        this._shieldCenter.set(
          e.pos.x + fwdX * (0.48 * scale),
          e.pos.y + 1.08 * scale,
          e.pos.z + fwdZ * (0.48 * scale)
        );
        const shieldHit = this.physics.sweepSegmentVsSphere(
          p0,
          p1,
          this._shieldCenter,
          0.66 * scale,
          this._hitPoint
        );
        if (shieldHit) {
          // Check front hemisphere (incoming bullet opposes shield forward)
          const dotFront = -(this._segDir.x * fwdX + this._segDir.z * fwdZ);
          if (dotFront > -0.15) {
            if (proj && proj._hitIds) proj._hitIds.add(e.id);
            e.shieldHp -= dmg;
            e.shieldFlashTimer = 0.14;
            if (e.shieldMat) this._setCrystalState(e.shieldMat, 1, 0);

            if (e.shieldHp <= 0) {
              e.hasShield = false;
              if (e.shieldMesh) e.shieldMesh.visible = false;
              this._eventPos.set(this._hitPoint.x, this._hitPoint.y, this._hitPoint.z);
              this._eventDir.copy(this._segDir);
              bus.emit('shield:shattered', {
                position: this._eventPos,
                direction: this._eventDir,
              });
              bus.emit('shatter:spawn', {
                position: this._eventPos,
                direction: this._eventDir,
                count: 20,
                color: PALETTE.shieldBlue,
                speed: 9.0,
                scale: 0.14,
              });
              bus.emit('hitstop:trigger', { duration: 0.025 });
            }
            return { hit: true, shieldBlocked: true, enemy: e, point: this._hitPoint };
          }
        }
      }

      // Test enemy body capsule
      const hitBody = this.physics.sweepSegmentVsCapsule(
        p0,
        p1,
        e.pos,
        e.capsuleHeight,
        e.capsuleRadius + 0.08,
        this._hitPoint
      );
      if (hitBody) {
        if (proj && proj._hitIds) proj._hitIds.add(e.id);
        const headThreshold = e.pos.y + (e.isFlying ? 0.52 : 1.38) * e.arch.scale;
        const isHeadshot = this._hitPoint.y > headThreshold;
        const effectiveDmg = dmg + (isHeadshot ? 1 : 0);
        e.hp -= effectiveDmg;
        if (e.hp <= 0) {
          this.killEnemy(e, this._segDir, {
            headshot: isHeadshot,
            airborne: e.isFlying || e.pos.y > 0.35 || e.isAirborneLaunched,
            isDeflected: Boolean(proj && proj.isDeflected),
          });
        } else {
          e.flashTimer = 0.15;
          e.stunTimer = Math.max(e.stunTimer, 0.22);
          if (e.muzzleCharge) e.muzzleCharge.visible = false;
          this._eventPos.set(this._hitPoint.x, this._hitPoint.y, this._hitPoint.z);
          bus.emit('enemy:hit', {
            archetypeId: e.archetypeId,
            position: this._eventPos,
            stunned: true,
          });
        }
        return { hit: true, shieldBlocked: false, enemy: e, headshot: isHeadshot, point: this._hitPoint };
      }
    }

    if (this.bossManager && typeof this.bossManager.checkProjectileHit === 'function') {
      const bossHit = this.bossManager.checkProjectileHit(p0, p1, proj);
      if (bossHit) return bossHit;
    }

    return null;
  }

  // Supports both:
  //   (origin, dir, range, coneCos, damage, stunOnly, ignoresShield)
  //   (origin, dir, range, damage, stunOnly, ignoresShield) [WeaponSystem 6-arg call]
  checkMeleeHit(origin, dir, range, arg3, arg4, arg5, arg6) {
    let coneCos = 0.40;
    let damage = 1;
    let stunOnly = false;
    let ignoresShield = false;

    if (typeof arg4 === 'boolean') {
      damage = arg3 !== undefined ? arg3 : 1;
      stunOnly = arg4;
      ignoresShield = Boolean(arg5);
    } else {
      coneCos = arg3 !== undefined ? arg3 : 0.40;
      damage = arg4 !== undefined ? arg4 : 1;
      stunOnly = Boolean(arg5);
      ignoresShield = Boolean(arg6);
    }

    this._fwd.set(dir.x || 0, dir.y || 0, dir.z || 0);
    const fwdLenSq = this._fwd.lengthSq();
    if (fwdLenSq > 1e-8) {
      this._fwd.multiplyScalar(1 / Math.sqrt(fwdLenSq));
    } else {
      this._fwd.set(0, 0, -1);
    }

    let hitCount = 0;

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (!e.alive) continue;

      const scale = e.arch.scale;
      this._enemyCenter.set(e.pos.x, e.pos.y + (e.isFlying ? 0.48 : 1.05) * scale, e.pos.z);
      this._toPlayer.subVectors(this._enemyCenter, origin);

      const distSq = this._toPlayer.lengthSq();
      const maxDist = range + e.capsuleRadius + 0.2;
      if (distSq > maxDist * maxDist) continue;

      const dist = Math.sqrt(distSq);
      if (dist > 1.05) {
        const dot =
          (this._toPlayer.x * this._fwd.x +
            this._toPlayer.y * this._fwd.y +
            this._toPlayer.z * this._fwd.z) /
          dist;
        if (dot < coneCos) continue;
      }

      if (dist > 0.8 && !this.physics.hasLineOfSight(origin, this._enemyCenter)) {
        continue;
      }

      hitCount++;

      // Direction back toward player so disarmed weapon pops cleanly into player's snatch view
      this._hitDir.subVectors(origin, this._enemyCenter);
      const backLenSq = this._hitDir.lengthSq();
      if (backLenSq > 1e-8) {
        this._hitDir.multiplyScalar(1 / Math.sqrt(backLenSq));
      } else {
        this._hitDir.copy(this._fwd).multiplyScalar(-1);
      }

      if (stunOnly) {
        e.stunTimer = Math.max(e.stunTimer, 1.5);
        e.flashTimer = 0.16;
        if (e.muzzleCharge) e.muzzleCharge.visible = false;
        e.vel.x += this._fwd.x * 5.0;
        e.vel.z += this._fwd.z * 5.0;
        this._popEnemyWeapon(e, this._hitDir);
        this._eventPos.copy(this._enemyCenter);
        bus.emit('enemy:hit', {
          archetypeId: e.archetypeId,
          position: this._eventPos,
          stunned: true,
        });
        bus.emit('hitstop:trigger', { duration: 0.022 });
        continue;
      }

      if (e.hasShield && e.shieldHp > 0 && !ignoresShield) {
        e.shieldHp -= damage;
        e.shieldFlashTimer = 0.15;
        if (e.shieldHp <= 0) {
          e.hasShield = false;
          if (e.shieldMesh) e.shieldMesh.visible = false;
          this._eventPos.copy(this._enemyCenter);
          bus.emit('shield:shattered', {
            position: this._eventPos,
            direction: this._fwd,
          });
          bus.emit('shatter:spawn', {
            position: this._eventPos,
            direction: this._fwd,
            count: 20,
            color: PALETTE.shieldBlue,
            speed: 9.0,
            scale: 0.14,
          });
        }
        continue;
      }

      e.hp -= damage;
      if (e.hp <= 0) {
        this.killEnemy(e, this._fwd, {
          headshot: false,
          airborne: e.isFlying || e.pos.y > 0.35 || e.isAirborneLaunched,
        });
      } else {
        e.stunTimer = Math.max(e.stunTimer, 0.45);
        e.flashTimer = 0.16;
        if (e.muzzleCharge) e.muzzleCharge.visible = false;
        this._eventPos.copy(this._enemyCenter);
        bus.emit('enemy:hit', {
          archetypeId: e.archetypeId,
          position: this._eventPos,
          stunned: true,
        });
      }
    }

    if (this.bossManager && typeof this.bossManager.checkMeleeHit === 'function') {
      hitCount += this.bossManager.checkMeleeHit(origin, dir, range, coneCos, damage, stunOnly, ignoresShield);
    }

    return hitCount;
  }

  checkThrownWeaponHit(p0, p1, thrownWeapon) {
    const weaponId = thrownWeapon && (thrownWeapon.id || thrownWeapon.weaponId);
    const spec = weaponId ? WEAPONS[weaponId] : null;
    const throwDamage =
      (thrownWeapon && thrownWeapon.throwDamage !== undefined
        ? thrownWeapon.throwDamage
        : spec
          ? spec.throwDamage
          : 1) || 1;

    this._segDir.set(p1.x - p0.x, p1.y - p0.y, p1.z - p0.z);
    const segLenSq = this._segDir.lengthSq();
    if (segLenSq > 1e-8) {
      this._segDir.multiplyScalar(1 / Math.sqrt(segLenSq));
    } else {
      this._segDir.set(0, 0, 1);
    }

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (!e.alive) continue;

      const hit = this.physics.sweepSegmentVsCapsule(
        p0,
        p1,
        e.pos,
        e.capsuleHeight,
        e.capsuleRadius + 0.14,
        this._hitPoint
      );
      if (!hit) continue;

      const headThreshold = e.pos.y + (e.isFlying ? 0.52 : 1.38) * e.arch.scale;
      const isHeadshot = this._hitPoint.y > headThreshold;

      // Pop enemy's held weapon into the air toward incoming thrower
      this._hitDir.copy(this._segDir).multiplyScalar(-0.75);
      this._popEnemyWeapon(e, this._hitDir);

      if (throwDamage >= e.hp) {
        this.killEnemy(e, this._segDir, {
          headshot: isHeadshot,
          airborne: e.isFlying || e.pos.y > 0.35 || e.isAirborneLaunched,
        });
      } else {
        e.hp -= throwDamage;
        e.stunTimer = Math.max(e.stunTimer, 1.6);
        e.flashTimer = 0.18;
        if (e.muzzleCharge) e.muzzleCharge.visible = false;
        this._eventPos.set(this._hitPoint.x, this._hitPoint.y, this._hitPoint.z);
        bus.emit('enemy:hit', {
          archetypeId: e.archetypeId,
          position: this._eventPos,
          stunned: true,
        });
        bus.emit('hitstop:trigger', { duration: 0.024 });
      }

      return { hit: true, enemy: e, headshot: isHeadshot, point: this._hitPoint };
    }

    if (this.bossManager && typeof this.bossManager.checkThrownWeaponHit === 'function') {
      const bossHit = this.bossManager.checkThrownWeaponHit(p0, p1, thrownWeapon);
      if (bossHit) return bossHit;
    }

    return null;
  }

  // Supports both:
  //   (origin, dir, maxDist)
  //   (origin, endPoint, damage) [WeaponSystem call]
  checkRailgunBeam(origin, dirOrEnd, maxDistOrDamage = 120) {
    let maxDist = 120;
    if (
      dirOrEnd &&
      typeof dirOrEnd === 'object' &&
      typeof maxDistOrDamage === 'number' &&
      maxDistOrDamage < 15
    ) {
      // Called as (origin, endPoint, damage)
      this._rayDir.set(
        dirOrEnd.x - origin.x,
        dirOrEnd.y - origin.y,
        dirOrEnd.z - origin.z
      );
      const lenSq = this._rayDir.lengthSq();
      if (lenSq > 1e-8) {
        maxDist = Math.sqrt(lenSq);
        this._rayDir.multiplyScalar(1 / maxDist);
      } else {
        return 0;
      }
    } else {
      // Called as (origin, dir, maxDist)
      this._rayDir.set(dirOrEnd.x || 0, dirOrEnd.y || 0, dirOrEnd.z || 0);
      const lenSq = this._rayDir.lengthSq();
      if (lenSq > 1e-8) {
        this._rayDir.multiplyScalar(1 / Math.sqrt(lenSq));
      } else {
        return 0;
      }
      maxDist = maxDistOrDamage;
    }

    // Clamp to world wall hit if ray wasn't pre-clamped
    const wallHit = this.physics.raycastWorld(origin, this._rayDir, maxDist, this._rayHit);
    const effectiveDist = wallHit.hit ? wallHit.distance : maxDist;

    this._eyeB.set(
      origin.x + this._rayDir.x * effectiveDist,
      origin.y + this._rayDir.y * effectiveDist,
      origin.z + this._rayDir.z * effectiveDist
    );

    let hits = 0;
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (!e.alive) continue;

      const hit = this.physics.sweepSegmentVsCapsule(
        origin,
        this._eyeB,
        e.pos,
        e.capsuleHeight,
        e.capsuleRadius + 0.16,
        this._hitPoint
      );
      if (!hit) continue;

      if (e.hasShield && e.shieldHp > 0) {
        e.hasShield = false;
        if (e.shieldMesh) e.shieldMesh.visible = false;
        this._eventPos.set(this._hitPoint.x, this._hitPoint.y, this._hitPoint.z);
        bus.emit('shield:shattered', {
          position: this._eventPos,
          direction: this._rayDir,
        });
        bus.emit('shatter:spawn', {
          position: this._eventPos,
          direction: this._rayDir,
          count: 16,
          color: PALETTE.shieldBlue,
          speed: 10.0,
          scale: 0.14,
        });
      }

      const headThreshold = e.pos.y + (e.isFlying ? 0.52 : 1.38) * e.arch.scale;
      const isHeadshot = this._hitPoint.y > headThreshold;
      this.killEnemy(e, this._rayDir, {
        headshot: isHeadshot,
        airborne: e.isFlying || e.pos.y > 0.35 || e.isAirborneLaunched,
      });
      hits++;
    }

    if (this.bossManager && typeof this.bossManager.checkRailgunBeam === 'function') {
      const beamDamage =
        typeof maxDistOrDamage === 'number' && maxDistOrDamage < 15 ? maxDistOrDamage : 4;
      hits += this.bossManager.checkRailgunBeam(origin, this._eyeB, beamDamage);
    }

    return hits;
  }

  getAliveCount() {
    let count = 0;
    for (let i = 0; i < this.enemies.length; i++) {
      if (this.enemies[i].alive) count++;
    }
    return count;
  }

  getEnemies() {
    return this.enemies;
  }

  clear() {
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (e.group && e.group.parent === this.enemyGroup) {
        this.enemyGroup.remove(e.group);
      }
    }
    this.enemies.length = 0;
  }

  dispose() {
    this.clear();
    if (this.scene && this.enemyGroup.parent === this.scene) {
      this.scene.remove(this.enemyGroup);
    }
    this._chestGeo.dispose();
    this._pelvisGeo.dispose();
    this._headGeo.dispose();
    this._neckGeo.dispose();
    this._pauldronGeo.dispose();
    this._upperArmGeo.dispose();
    this._forearmGeo.dispose();
    this._jointGeo.dispose();
    this._thighGeo.dispose();
    this._shinGeo.dispose();
    this._footGeo.dispose();
    this._coreGemGeo.dispose();
    this._veinGeo.dispose();
    this._shieldGeo.dispose();
    this._shieldRimGeo.dispose();
    this._crestGeo.dispose();
    this._finGeo.dispose();
    this._ribbonGeo.dispose();
    this._droneEyeGeo.dispose();
    this._droneRingGeo.dispose();
    this._droneInnerRingGeo.dispose();
    this._heavyArmorGeo.dispose();
    this._chargeOrbGeo.dispose();
    this._chargeStarGeo.dispose();
    this._chargeRingGeo.dispose();
    this._laserGeo.dispose();
    this._unitBoxGeo.dispose();

    this._coreGlowMat.dispose();
    this._visorMat.dispose();
    this._shieldRimMat.dispose();
    this._katanaEdgeMat.dispose();
    this._rusherRibbonMat.dispose();
    this._chargeOuterMat.dispose();
    this._chargeCoreMat.dispose();
  }
}
