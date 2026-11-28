import * as THREE from 'three';
import { BOSS_CONFIG, PALETTE } from '../config.js';
import { bus } from '../core/EventBus.js';

let _nextBossId = 9000;

function wrapAngle(a) {
  let r = a;
  while (r > Math.PI) r -= Math.PI * 2;
  while (r < -Math.PI) r += Math.PI * 2;
  return r;
}

const DEFAULT_BOSS_SPECS = Object.freeze({
  WARDEN: {
    id: 'WARDEN',
    name: 'THE WARDEN',
    subtitle: 'ARMORED CRYSTAL JUGGERNAUT',
    maxHp: 18,
    phases: 3,
    levelIndex: 6,
  },
  PHANTOM: {
    id: 'PHANTOM',
    name: 'THE PHANTOM',
    subtitle: 'OBSIDIAN BLADE DUELIST',
    maxHp: 16,
    phases: 3,
    levelIndex: 13,
  },
  ARCHITECT: {
    id: 'ARCHITECT',
    name: 'THE ARCHITECT',
    subtitle: 'THE CRIMSON CORE',
    maxHp: 24,
    phases: 3,
    levelIndex: 19,
  },
});

export class BossManager {
  constructor(scene, physics, materials, projectileSystem, enemyManager) {
    this.scene = scene;
    this.physics = physics;
    this.materials = materials;
    this.projectileSystem = projectileSystem;
    this.enemyManager = enemyManager;

    this.boss = null;
    this._projectileSpeedMult = 1.0;
    this._animClock = 0;

    this.bossGroup = new THREE.Group();
    this.bossGroup.name = 'ChronoBossGroup';
    if (this.scene) {
      this.scene.add(this.bossGroup);
    }

    // Shared procedural geometries (zero hot-loop GC)
    this._unitBoxGeo = new THREE.BoxGeometry(1, 1, 1);
    this._coreOctaGeo = new THREE.OctahedronGeometry(0.68, 0);
    this._coreIcoGeo = new THREE.IcosahedronGeometry(0.92, 0);
    this._bodyPrismGeo = new THREE.CylinderGeometry(0.54, 0.38, 1.05, 6);
    this._headGeo = new THREE.OctahedronGeometry(0.30, 0);
    this._limbGeo = new THREE.CylinderGeometry(0.14, 0.11, 0.92, 6);
    this._pauldronGeo = new THREE.OctahedronGeometry(0.32, 0);
    this._hornGeo = new THREE.ConeGeometry(0.10, 0.42, 4);
    this._shieldPlateGeo = new THREE.CylinderGeometry(0.56, 0.56, 0.08, 6);
    this._shieldPlateGeo.rotateX(Math.PI * 0.5);
    this._shieldRimGeo = new THREE.TorusGeometry(0.58, 0.032, 4, 6);
    this._shockwaveGeo = new THREE.TorusGeometry(1.0, 0.09, 6, 36);
    this._shockwaveGeo.rotateX(Math.PI * 0.5);
    this._parryRingGeo = new THREE.TorusGeometry(0.95, 0.045, 6, 20);
    this._gyroRingOuterGeo = new THREE.TorusGeometry(1.65, 0.075, 6, 12);
    this._gyroRingMidGeo = new THREE.TorusGeometry(1.30, 0.055, 6, 10);
    this._gyroRingInnerGeo = new THREE.TorusGeometry(1.02, 0.04, 6, 8);
    this._barrierShellGeo = new THREE.IcosahedronGeometry(1.92, 1);
    this._pylonGeo = new THREE.CylinderGeometry(0.38, 0.52, 2.4, 6);
    this._pylonCrystalGeo = new THREE.OctahedronGeometry(0.36, 0);
    this._beamGeo = new THREE.CylinderGeometry(0.08, 0.08, 1.0, 6);
    this._beamGeo.rotateX(Math.PI * 0.5);
    this._beamGeo.translate(0, 0, 0.5);
    this._tetherGeo = new THREE.CylinderGeometry(0.075, 0.075, 1.0, 6);
    this._tetherGeo.rotateX(Math.PI * 0.5);
    this._tetherGeo.translate(0, 0, 0.5);
    this._tetherCoreGeo = new THREE.CylinderGeometry(0.026, 0.026, 1.0, 6);
    this._tetherCoreGeo.rotateX(Math.PI * 0.5);
    this._tetherCoreGeo.translate(0, 0, 0.5);
    this._tetherPulseNodeGeo = new THREE.OctahedronGeometry(0.22, 0);
    this._pylonAuraRingGeo = new THREE.TorusGeometry(1.18, 0.048, 6, 28);
    this._pylonAuraRingGeo.rotateX(Math.PI * 0.5);
    this._pylonAuraInnerGeo = new THREE.TorusGeometry(0.84, 0.030, 6, 8);
    this._pylonAuraInnerGeo.rotateX(Math.PI * 0.5);
    this._pylonCollarGeo = new THREE.TorusGeometry(0.68, 0.042, 6, 8);
    this._pylonMarkerGeo = new THREE.OctahedronGeometry(0.32, 0);
    this._pylonMarkerGeo.scale(0.78, 1.38, 0.78);
    this._pylonMarkerCoreGeo = new THREE.OctahedronGeometry(0.18, 0);
    this._pylonMarkerCoreGeo.scale(0.78, 1.38, 0.78);

    // Shared auxiliary materials
    this._obsidianMat =
      this.materials && typeof this.materials.createObsidianWeaponMaterial === 'function'
        ? this.materials.createObsidianWeaponMaterial(PALETTE.crimson)
        : new THREE.MeshStandardMaterial({
            color: 0x14161d,
            roughness: 0.25,
            metalness: 0.84,
            flatShading: true,
          });

    this._titaniumMat =
      this.materials && this.materials.brushedTitanium
        ? this.materials.brushedTitanium
        : new THREE.MeshStandardMaterial({
            color: 0x687080,
            roughness: 0.30,
            metalness: 0.88,
          });

    this._goldMat =
      this.materials && this.materials.accentGold
        ? this.materials.accentGold
        : new THREE.MeshStandardMaterial({
            color: PALETTE.gold,
            emissive: PALETTE.gold,
            emissiveIntensity: 0.45,
            roughness: 0.24,
            metalness: 0.82,
          });

    this._crimsonGlowMat = new THREE.MeshBasicMaterial({
      color: PALETTE.crimson,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });

    this._cyanGlowMat = new THREE.MeshBasicMaterial({
      color: PALETTE.cyan,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });

    this._amberGlowMat = new THREE.MeshBasicMaterial({
      color: PALETTE.amber,
      transparent: true,
      opacity: 0.90,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });

    this._shockwaveMat = new THREE.MeshBasicMaterial({
      color: PALETTE.crimson,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });

    this._shockwaveTelegraphMat = new THREE.MeshBasicMaterial({
      color: PALETTE.amber,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });

    this._laserBeamMat = new THREE.MeshBasicMaterial({
      color: PALETTE.crimson,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });

    this._laserTelegraphMat = new THREE.MeshBasicMaterial({
      color: PALETTE.amber,
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });

    this._tetherMat = new THREE.MeshBasicMaterial({
      color: PALETTE.cyan,
      transparent: true,
      opacity: 0.80,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });

    this._tetherCoreMat = new THREE.MeshBasicMaterial({
      color: 0xeaffff,
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });

    this._tetherPulseNodeMat = new THREE.MeshBasicMaterial({
      color: 0xfff4c2,
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });

    this._pylonAuraMat = new THREE.MeshBasicMaterial({
      color: PALETTE.cyan,
      transparent: true,
      opacity: 0.86,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });

    this._pylonGoldGlowMat = new THREE.MeshBasicMaterial({
      color: PALETTE.gold,
      transparent: true,
      opacity: 0.94,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });

    this._colCyan = new THREE.Color(PALETTE.cyan);
    this._colGold = new THREE.Color(PALETTE.gold);

    // Zero-GC scratch objects
    this._hudState = {
      active: false,
      name: '',
      subtitle: '',
      hp: 0,
      maxHp: 0,
      phase: 1,
      maxPhases: 3,
      shielded: false,
      objectiveText: '',
      pylonsAlive: 0,
    };
    this._shieldObjectivePayload = {
      active: false,
      remaining: 0,
      total: 3,
      text: '',
    };
    this._replayEntities = [];
    this._segDir = new THREE.Vector3();
    this._toPlayer = new THREE.Vector3();
    this._aimDir = new THREE.Vector3();
    this._muzzlePos = new THREE.Vector3();
    this._fwd = new THREE.Vector3();
    this._bossCenter = new THREE.Vector3();
    this._platePos = new THREE.Vector3();
    this._pylonPos = new THREE.Vector3();
    this._beamOrigin = new THREE.Vector3();
    this._beamDir = new THREE.Vector3();
    this._beamEnd = new THREE.Vector3();
    this._eventPos = new THREE.Vector3();
    this._eventDir = new THREE.Vector3();
    this._hitPoint = { x: 0, y: 0, z: 0 };
    this._rayHit = {
      hit: false,
      distance: 0,
      point: { x: 0, y: 0, z: 0 },
      normal: { x: 0, y: 0, z: 0 },
      collider: null,
    };
  }

  setProjectileSpeedMult(mult) {
    const val = Number(mult);
    this._projectileSpeedMult = Number.isFinite(val) ? Math.max(0.25, Math.min(3.0, val)) : 1.0;
  }

  _createCrystalMat(opts = {}) {
    if (this.materials && typeof this.materials.createCrystalMaterial === 'function') {
      return this.materials.createCrystalMaterial(opts);
    }
    return new THREE.MeshStandardMaterial({
      color: opts.color !== undefined ? opts.color : PALETTE.crimson,
      emissive: opts.emissive !== undefined ? opts.emissive : PALETTE.crimsonDark,
      emissiveIntensity: 0.35,
      roughness: 0.12,
      metalness: 0.18,
      flatShading: true,
    });
  }

  _createShieldMat(color = PALETTE.shieldBlue) {
    if (this.materials && typeof this.materials.createShieldMaterial === 'function') {
      return this.materials.createShieldMaterial(color);
    }
    return new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 0.38,
      roughness: 0.12,
      metalness: 0.12,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
  }

  _setCrystalState(mat, flash, telegraph) {
    if (this.materials && typeof this.materials.setCrystalState === 'function') {
      this.materials.setCrystalState(mat, flash, telegraph);
    } else if (mat) {
      mat.emissiveIntensity = 0.35 + flash * 2.2 + telegraph * 1.4;
    }
  }

  _buildWardenMesh(mat, shieldMat) {
    const root = new THREE.Group();

    const body = new THREE.Mesh(this._bodyPrismGeo, mat);
    body.position.set(0, 1.55, 0);
    body.scale.set(1.42, 1.38, 1.28);
    body.castShadow = true;
    root.add(body);

    // Towering armored obsidian shoulder slabs & crimson core reactor
    const core = new THREE.Mesh(this._coreOctaGeo, this._crimsonGlowMat);
    core.position.set(0, 1.65, 0.52);
    core.scale.set(0.45, 0.65, 0.32);
    root.add(core);

    const head = new THREE.Mesh(this._headGeo, mat);
    head.position.set(0, 2.52, 0.04);
    head.scale.set(1.25, 1.28, 1.22);
    head.castShadow = true;
    root.add(head);

    const hornL = new THREE.Mesh(this._hornGeo, this._goldMat);
    hornL.position.set(0.28, 2.80, 0.02);
    hornL.rotation.z = -0.35;
    const hornR = new THREE.Mesh(this._hornGeo, this._goldMat);
    hornR.position.set(-0.28, 2.80, 0.02);
    hornR.rotation.z = 0.35;
    root.add(hornL, hornR);

    const pauldronL = new THREE.Mesh(this._pauldronGeo, this._obsidianMat);
    pauldronL.position.set(0.95, 2.08, 0);
    pauldronL.scale.set(1.65, 1.35, 1.55);
    pauldronL.castShadow = true;
    const pauldronR = new THREE.Mesh(this._pauldronGeo, this._obsidianMat);
    pauldronR.position.set(-0.95, 2.08, 0);
    pauldronR.scale.set(1.65, 1.35, 1.55);
    pauldronR.castShadow = true;
    root.add(pauldronL, pauldronR);

    const armL = new THREE.Group();
    armL.position.set(0.98, 1.92, 0);
    const armLMesh = new THREE.Mesh(this._limbGeo, mat);
    armLMesh.position.set(0, -0.46, 0.14);
    armLMesh.scale.set(1.4, 1.18, 1.4);
    armLMesh.castShadow = true;
    armL.add(armLMesh);

    const armR = new THREE.Group();
    armR.position.set(-0.98, 1.92, 0);
    const armRMesh = new THREE.Mesh(this._limbGeo, mat);
    armRMesh.position.set(0, -0.46, 0.14);
    armRMesh.scale.set(1.4, 1.18, 1.4);
    armRMesh.castShadow = true;
    armR.add(armRMesh);
    root.add(armL, armR);

    const legL = new THREE.Mesh(this._limbGeo, mat);
    legL.position.set(0.38, 0.50, 0);
    legL.scale.set(1.5, 1.1, 1.5);
    legL.castShadow = true;
    const legR = new THREE.Mesh(this._limbGeo, mat);
    legR.position.set(-0.38, 0.50, 0);
    legR.scale.set(1.5, 1.1, 1.5);
    legR.castShadow = true;
    root.add(legL, legR);

    // 4 Orbiting Destructible Crystal Shield Plates
    const shieldPlates = [];
    for (let i = 0; i < 4; i++) {
      const plateGroup = new THREE.Group();
      const plateMat = this._createShieldMat(PALETTE.shieldBlue);
      const plateMesh = new THREE.Mesh(this._shieldPlateGeo, plateMat);
      const rimMesh = new THREE.Mesh(this._shieldRimGeo, this._cyanGlowMat);
      plateGroup.add(plateMesh, rimMesh);
      this.bossGroup.add(plateGroup);
      shieldPlates.push({
        id: _nextBossId++,
        alive: true,
        hp: 2,
        maxHp: 2,
        angleOffset: (i / 4) * Math.PI * 2,
        orbitRadius: 1.72,
        flashTimer: 0,
        pos: new THREE.Vector3(),
        group: plateGroup,
        mat: plateMat,
      });
    }

    // Ground shockwave expanding ring + telegraph ring
    const shockwaveMesh = new THREE.Mesh(this._shockwaveGeo, this._shockwaveMat);
    shockwaveMesh.visible = false;
    this.bossGroup.add(shockwaveMesh);

    const shockwaveTelegraph = new THREE.Mesh(this._shockwaveGeo, this._shockwaveTelegraphMat);
    shockwaveTelegraph.visible = false;
    this.bossGroup.add(shockwaveTelegraph);

    return {
      root,
      armL,
      armR,
      legL,
      legR,
      shieldPlates,
      shockwaveMesh,
      shockwaveTelegraph,
    };
  }

  _buildPhantomMesh(mat) {
    const root = new THREE.Group();

    // Sleek obsidian-and-crimson agile duelist silhouette
    const chest = new THREE.Mesh(this._bodyPrismGeo, this._obsidianMat);
    chest.position.set(0, 1.38, 0);
    chest.scale.set(0.82, 0.92, 0.72);
    chest.castShadow = true;
    root.add(chest);

    const coreCrystal = new THREE.Mesh(this._coreOctaGeo, mat);
    coreCrystal.position.set(0, 1.42, 0.14);
    coreCrystal.scale.set(0.32, 0.56, 0.28);
    root.add(coreCrystal);

    const head = new THREE.Mesh(this._headGeo, this._obsidianMat);
    head.position.set(0, 2.02, 0.02);
    head.scale.set(0.86, 1.05, 0.96);
    head.castShadow = true;
    root.add(head);

    const visor = new THREE.Mesh(this._unitBoxGeo, this._crimsonGlowMat);
    visor.scale.set(0.32, 0.045, 0.09);
    visor.position.set(0, 2.04, 0.22);
    root.add(visor);

    const crest = new THREE.Mesh(this._hornGeo, mat);
    crest.position.set(0, 2.30, -0.05);
    crest.rotation.x = -0.52;
    crest.scale.set(0.95, 1.35, 1.15);
    root.add(crest);

    // Swept dual shoulder pauldrons
    const pL = new THREE.Mesh(this._pauldronGeo, mat);
    pL.position.set(0.48, 1.72, -0.02);
    pL.scale.set(0.85, 0.55, 0.95);
    const pR = new THREE.Mesh(this._pauldronGeo, mat);
    pR.position.set(-0.48, 1.72, -0.02);
    pR.scale.set(0.85, 0.55, 0.95);
    root.add(pL, pR);

    // Dual energy katanas on articulated arms
    const buildKatanaArm = (side) => {
      const arm = new THREE.Group();
      arm.position.set(side * 0.48, 1.62, 0);
      const limb = new THREE.Mesh(this._limbGeo, this._obsidianMat);
      limb.position.set(0, -0.34, 0.10);
      limb.scale.set(0.68, 0.78, 0.68);
      limb.rotation.x = -0.45;
      arm.add(limb);

      const blade = new THREE.Mesh(this._unitBoxGeo, this._crimsonGlowMat);
      blade.scale.set(0.032, 0.065, 1.48);
      blade.position.set(0, -0.46, 0.92);
      arm.add(blade);
      return arm;
    };

    const armL = buildKatanaArm(1);
    const armR = buildKatanaArm(-1);
    root.add(armL, armR);

    const legL = new THREE.Mesh(this._limbGeo, this._obsidianMat);
    legL.position.set(0.18, 0.48, 0);
    legL.scale.set(0.72, 1.05, 0.78);
    const legR = new THREE.Mesh(this._limbGeo, this._obsidianMat);
    legR.position.set(-0.18, 0.48, 0);
    legR.scale.set(0.72, 1.05, 0.78);
    root.add(legL, legR);

    // Spinning blade-parry ring (visible during PARRY_STANCE)
    const parryRing = new THREE.Mesh(this._parryRingGeo, this._cyanGlowMat);
    parryRing.position.set(0, 1.38, 0.55);
    parryRing.visible = false;
    root.add(parryRing);

    return {
      root,
      armL,
      armR,
      legL,
      legR,
      parryRing,
    };
  }

  _buildArchitectMesh(mat) {
    const root = new THREE.Group();

    // Towering floating crimson crystal core with 3 gyroscopic rings
    const core = new THREE.Mesh(this._coreIcoGeo, mat);
    core.scale.set(1.05, 1.55, 1.05);
    core.castShadow = true;
    root.add(core);

    const innerGlow = new THREE.Mesh(this._coreOctaGeo, this._crimsonGlowMat);
    innerGlow.scale.set(0.65, 1.35, 0.65);
    root.add(innerGlow);

    const ringOuter = new THREE.Mesh(this._gyroRingOuterGeo, this._obsidianMat);
    const ringMid = new THREE.Mesh(this._gyroRingMidGeo, this._goldMat);
    const ringInner = new THREE.Mesh(this._gyroRingInnerGeo, this._crimsonGlowMat);
    root.add(ringOuter, ringMid, ringInner);

    // Invulnerable barrier shell (Phase 2 while pylons survive)
    const barrierMat = this._createShieldMat(PALETTE.cyan);
    const barrierShell = new THREE.Mesh(this._barrierShellGeo, barrierMat);
    barrierShell.visible = false;
    root.add(barrierShell);

    // 3 Sweeping Laser Beams (2 active in Phase 1, 3 active in Phase 3)
    const sweepBeams = [];
    for (let i = 0; i < 3; i++) {
      const beamMesh = new THREE.Mesh(this._beamGeo, this._laserBeamMat);
      beamMesh.visible = false;
      this.bossGroup.add(beamMesh);
      sweepBeams.push(beamMesh);
    }

    return {
      root,
      core,
      ringOuter,
      ringMid,
      ringInner,
      barrierShell,
      barrierMat,
      sweepBeams,
    };
  }

  _spawnArchitectPylons(boss) {
    this._clearArchitectPylons(boss);
    const radius = 10.5;
    for (let i = 0; i < 3; i++) {
      const angle = (i / 3) * Math.PI * 2 + Math.PI / 6;
      const px = boss.homePos.x + Math.cos(angle) * radius;
      const pz = boss.homePos.z + Math.sin(angle) * radius;

      const pylonMat = this._createShieldMat(PALETTE.cyan);
      const group = new THREE.Group();
      group.position.set(px, 0, pz);

      const base = new THREE.Mesh(this._pylonGeo, this._obsidianMat);
      base.position.set(0, 1.2, 0);
      base.castShadow = true;
      const crystal = new THREE.Mesh(this._pylonCrystalGeo, pylonMat);
      crystal.position.set(0, 2.75, 0);
      crystal.scale.set(1.15, 1.65, 1.15);
      const rim = new THREE.Mesh(this._shieldRimGeo, this._cyanGlowMat);
      rim.position.set(0, 2.75, 0);
      rim.rotation.x = Math.PI * 0.5;

      // Rotating high-contrast gold outer collar around pylon crystal
      const goldCollar = new THREE.Mesh(this._pylonCollarGeo, this._pylonGoldGlowMat);
      goldCollar.position.set(0, 2.75, 0);
      goldCollar.rotation.x = Math.PI * 0.42;

      // High-contrast pulsing cyan/gold target aura rings on floor (y = 0.08)
      const floorAuraOuter = new THREE.Mesh(this._pylonAuraRingGeo, this._pylonAuraMat);
      floorAuraOuter.position.set(0, 0.08, 0);
      const floorAuraInner = new THREE.Mesh(this._pylonAuraInnerGeo, this._pylonGoldGlowMat);
      floorAuraInner.position.set(0, 0.09, 0);

      // Floating bobbing/rotating world-space diamond marker above pylon (y ~ 4.45)
      const marker = new THREE.Group();
      marker.position.set(0, 4.45, 0);
      const markerOuter = new THREE.Mesh(this._pylonMarkerGeo, this._pylonGoldGlowMat);
      const markerCore = new THREE.Mesh(this._pylonMarkerCoreGeo, this._tetherCoreMat);
      marker.add(markerOuter, markerCore);

      group.add(base, crystal, rim, goldCollar, floorAuraOuter, floorAuraInner, marker);
      this.bossGroup.add(group);

      // Dual-layer energy tether conduit linking pylon crystal apex to Boss barrier core
      const tether = new THREE.Group();
      const tetherOuter = new THREE.Mesh(this._tetherGeo, this._tetherMat);
      const tetherCore = new THREE.Mesh(this._tetherCoreGeo, this._tetherCoreMat);
      tether.add(tetherOuter, tetherCore);
      this.bossGroup.add(tether);

      // Traveling energy pulse node moving along the tether from pylon to Boss
      const pulseNode = new THREE.Mesh(this._tetherPulseNodeGeo, this._tetherPulseNodeMat);
      this.bossGroup.add(pulseNode);

      boss.pylons.push({
        id: _nextBossId++,
        alive: true,
        hp: 3,
        maxHp: 3,
        flashTimer: 0,
        pos: new THREE.Vector3(px, 0, pz),
        group,
        crystal,
        goldCollar,
        floorAuraOuter,
        floorAuraInner,
        marker,
        mat: pylonMat,
        tether,
        tetherOuter,
        pulseNode,
      });
    }
  }

  _clearArchitectPylons(boss) {
    if (!boss || !boss.pylons) return;
    for (let i = 0; i < boss.pylons.length; i++) {
      const p = boss.pylons[i];
      if (p.group && p.group.parent === this.bossGroup) this.bossGroup.remove(p.group);
      if (p.tether && p.tether.parent === this.bossGroup) this.bossGroup.remove(p.tether);
      if (p.pulseNode && p.pulseNode.parent === this.bossGroup) this.bossGroup.remove(p.pulseNode);
    }
    boss.pylons.length = 0;
  }

  _emitShieldObjective(active, remaining, total, text) {
    this._shieldObjectivePayload.active = active;
    this._shieldObjectivePayload.remaining = remaining;
    this._shieldObjectivePayload.total = total;
    this._shieldObjectivePayload.text = text;
    bus.emit('boss:shield_objective', this._shieldObjectivePayload);
  }

  _onArchitectBarrierShattered(boss) {
    if (!boss || !boss.invulnerable) return;
    boss.invulnerable = false;
    boss.stunTimer = 2.4;
    if (boss.rig && boss.rig.barrierShell) {
      boss.rig.barrierShell.visible = false;
    }

    this._emitShieldObjective(false, 0, 3, 'BARRIER SHATTERED — STRIKE THE CORE!');

    this._eventPos.copy(boss.pos);
    bus.emit('shield:shattered', {
      position: this._eventPos,
      direction: this._eventDir.set(0, 1, 0),
    });
    bus.emit('hitstop:trigger', { duration: 0.085 });
    bus.emit('postfx:pulse', { type: 'deflect', intensity: 1.15 });
    bus.emit('shatter:spawn', {
      position: this._eventPos,
      direction: this._eventDir.set(0, 1, 0),
      count: 64,
      color: PALETTE.cyan,
      speed: 14.5,
      scale: 0.20,
    });
    bus.emit('shatter:spawn', {
      position: this._eventPos,
      direction: this._eventDir.set(0, 1, 0),
      count: 32,
      color: PALETTE.gold,
      speed: 12.5,
      scale: 0.17,
    });
  }

  spawnBoss(bossId, pos, yaw = 0) {
    this.clear();

    const key = typeof bossId === 'string' ? bossId.toUpperCase() : 'WARDEN';
    const spec = (BOSS_CONFIG && BOSS_CONFIG[key]) || DEFAULT_BOSS_SPECS[key] || DEFAULT_BOSS_SPECS.WARDEN;

    const px = Array.isArray(pos) ? pos[0] : (pos && pos.x) || 0;
    const py = Array.isArray(pos) ? pos[1] : (pos && pos.y) || 0;
    const pz = Array.isArray(pos) ? pos[2] : (pos && pos.z) || 0;

    const mat = this._createCrystalMat({
      color: key === 'PHANTOM' ? 0xc20828 : 0xd60b2c,
      emissive: 0x540012,
      emissiveIntensity: 0.30,
    });

    let rig = null;
    let capsuleHeight = 2.65;
    let capsuleRadius = 0.85;
    let spawnY = py;

    if (key === 'PHANTOM') {
      rig = this._buildPhantomMesh(mat);
      capsuleHeight = 2.25;
      capsuleRadius = 0.62;
    } else if (key === 'ARCHITECT') {
      rig = this._buildArchitectMesh(mat);
      spawnY = Math.max(py, 3.0);
      capsuleHeight = 3.0;
      capsuleRadius = 1.22;
    } else {
      rig = this._buildWardenMesh(mat);
      capsuleHeight = 2.85;
      capsuleRadius = 0.92;
    }

    rig.root.position.set(px, spawnY, pz);
    rig.root.rotation.y = yaw;
    this.bossGroup.add(rig.root);

    this.boss = {
      id: _nextBossId++,
      bossId: key,
      name: spec.name,
      subtitle: spec.subtitle,
      alive: true,
      hp: spec.maxHp,
      maxHp: spec.maxHp,
      phase: 1,
      maxPhases: spec.phases || 3,
      invulnerable: false,
      pos: new THREE.Vector3(px, spawnY, pz),
      homePos: new THREE.Vector3(px, spawnY, pz),
      vel: new THREE.Vector3(),
      yaw,
      targetYaw: yaw,
      capsuleHeight,
      capsuleRadius,
      state: 'IDLE',
      stateTimer: 0.9,
      attackCooldown: 1.1,
      actionIndex: 0,
      stunTimer: 0,
      flashTimer: 0,
      telegraphNorm: 0,
      orbitAngle: 0,
      lungeDir: new THREE.Vector3(0, 0, 1),
      dashDir: new THREE.Vector3(1, 0, 0),
      shockwave: {
        active: false,
        radius: 0,
        maxRadius: 18.5,
        speed: 11.5,
        hitPlayer: false,
      },
      beamAngle: 0,
      beamSpinDir: 1,
      beamActive: false,
      beamTelegraphTimer: 0,
      beamCycleTimer: 0,
      pylons: [],
      mat,
      rig,
    };

    this._eventPos.copy(this.boss.pos);
    bus.emit('boss:spawn', {
      bossId: key,
      name: spec.name,
      subtitle: spec.subtitle,
      maxHp: spec.maxHp,
      phases: spec.phases || 3,
      position: this._eventPos,
    });

    return this.boss;
  }

  _computePhase(boss) {
    const ratio = boss.hp / Math.max(1, boss.maxHp);
    if (ratio > 0.666) return 1;
    if (ratio > 0.333) return 2;
    return 3;
  }

  _onPhaseBreak(boss, newPhase) {
    boss.phase = newPhase;
    boss.flashTimer = 0.25;
    boss.stunTimer = Math.max(boss.stunTimer, 0.55);

    this._eventPos.set(
      boss.pos.x,
      boss.bossId === 'ARCHITECT' ? boss.pos.y : boss.pos.y + boss.capsuleHeight * 0.55,
      boss.pos.z
    );
    this._eventDir.set(0, 1, 0);

    bus.emit('boss:phase_break', {
      bossId: boss.bossId,
      phase: newPhase,
      maxPhases: boss.maxPhases,
      position: this._eventPos,
    });
    bus.emit('hitstop:trigger', { duration: 0.065 });
    bus.emit('postfx:pulse', { type: 'deflect', intensity: 0.92 });
    bus.emit('shatter:spawn', {
      position: this._eventPos,
      direction: this._eventDir,
      count: 42,
      color: PALETTE.crimson,
      speed: 13.5,
      scale: 0.20,
    });

    if (boss.bossId === 'WARDEN') {
      // Regenerate crystal shield plates on phase transition
      const plates = boss.rig.shieldPlates;
      const reviveTarget = newPhase === 2 ? 2 : 4;
      let revived = 0;
      for (let i = 0; i < plates.length && revived < reviveTarget; i++) {
        if (!plates[i].alive) {
          plates[i].alive = true;
          plates[i].hp = plates[i].maxHp;
          plates[i].group.visible = true;
          revived++;
        }
      }
      boss.state = 'CHASE';
      boss.attackCooldown = 0.85;
    } else if (boss.bossId === 'PHANTOM') {
      boss.state = 'DASH';
      boss.stateTimer = 0.35;
      boss.attackCooldown = 0.6;
      if (boss.rig.parryRing) boss.rig.parryRing.visible = false;
    } else if (boss.bossId === 'ARCHITECT') {
      if (newPhase === 2) {
        boss.invulnerable = true;
        if (boss.rig.barrierShell) boss.rig.barrierShell.visible = true;
        this._spawnArchitectPylons(boss);
        this._emitShieldObjective(true, 3, 3, 'DESTROY SHIELD PYLONS (3 LEFT)');
        // Summon 2 Crystal Drone escorts
        if (this.enemyManager && typeof this.enemyManager.spawnEnemy === 'function') {
          this.enemyManager.spawnEnemy('DRONE', [boss.homePos.x - 8.5, 0, boss.homePos.z - 5.0], 0);
          this.enemyManager.spawnEnemy('DRONE', [boss.homePos.x + 8.5, 0, boss.homePos.z - 5.0], 0);
        }
      } else if (newPhase === 3) {
        boss.invulnerable = false;
        if (boss.rig.barrierShell) boss.rig.barrierShell.visible = false;
        this._clearArchitectPylons(boss);
        boss.beamCycleTimer = 0;
        boss.beamTelegraphTimer = 0.75;
        boss.beamActive = false;
        if (this.enemyManager && typeof this.enemyManager.spawnEnemy === 'function') {
          this.enemyManager.spawnEnemy('DRONE', [boss.homePos.x - 9.5, 0, boss.homePos.z + 4.0], 0);
          this.enemyManager.spawnEnemy('DRONE', [boss.homePos.x + 9.5, 0, boss.homePos.z + 4.0], 0);
        }
      }
    }
  }

  _defeatBoss(boss, hitDir) {
    if (!boss || !boss.alive) return;
    boss.alive = false;
    boss.hp = 0;

    this._eventPos.set(
      boss.pos.x,
      boss.bossId === 'ARCHITECT' ? boss.pos.y : boss.pos.y + boss.capsuleHeight * 0.55,
      boss.pos.z
    );
    if (hitDir) {
      this._eventDir.set(hitDir.x || 0, hitDir.y || 0.3, hitDir.z || 0);
      const lSq = this._eventDir.lengthSq();
      if (lSq > 1e-8) this._eventDir.multiplyScalar(1 / Math.sqrt(lSq));
      else this._eventDir.set(0, 1, 0);
    } else {
      this._eventDir.set(0, 1, 0);
    }

    bus.emit('boss:defeated', {
      bossId: boss.bossId,
      name: boss.name,
      position: this._eventPos,
    });
    bus.emit('hitstop:trigger', { duration: 0.085 });
    bus.emit('postfx:pulse', { type: 'kill', intensity: 1.0 });
    bus.emit('shatter:spawn', {
      position: this._eventPos,
      direction: this._eventDir,
      count: 70,
      color: PALETTE.crimson,
      speed: 15.5,
      scale: 0.24,
    });

    this.clear();
  }

  _applyBossDamage(boss, damage, hitPoint, hitDir, parried = false) {
    if (!boss || !boss.alive) return false;

    if (boss.invulnerable) {
      boss.flashTimer = 0.10;
      this._eventPos.set(hitPoint.x, hitPoint.y, hitPoint.z);
      bus.emit('boss:hit', {
        bossId: boss.bossId,
        hp: boss.hp,
        maxHp: boss.maxHp,
        phase: boss.phase,
        position: this._eventPos,
        parried: false,
        shielded: true,
      });
      bus.emit('shatter:spawn', {
        position: this._eventPos,
        direction: this._eventDir.set(0, 1, 0),
        count: 8,
        color: PALETTE.cyan,
        speed: 7.0,
        scale: 0.11,
      });
      return true;
    }

    const prevPhase = boss.phase;
    boss.hp = Math.max(0, boss.hp - damage);
    boss.flashTimer = 0.18;

    this._eventPos.set(hitPoint.x, hitPoint.y, hitPoint.z);
    bus.emit('boss:hit', {
      bossId: boss.bossId,
      hp: boss.hp,
      maxHp: boss.maxHp,
      phase: boss.phase,
      position: this._eventPos,
      parried,
      shielded: false,
    });

    if (boss.hp <= 0) {
      this._defeatBoss(boss, hitDir);
      return true;
    }

    const nextPhase = this._computePhase(boss);
    if (nextPhase > prevPhase) {
      this._onPhaseBreak(boss, nextPhase);
    } else {
      bus.emit('shatter:spawn', {
        position: this._eventPos,
        direction: hitDir || this._eventDir.set(0, 1, 0),
        count: parried ? 24 : 10,
        color: parried ? PALETTE.gold : PALETTE.crimson,
        speed: parried ? 13.0 : 8.5,
        scale: 0.14,
      });
    }

    return true;
  }

  _updateWarden(boss, gDt, rDt, playerPos, playerEyePos, onHitPlayer) {
    const rig = boss.rig;
    const dx = playerPos.x - boss.pos.x;
    const dz = playerPos.z - boss.pos.z;
    const horizDist = Math.hypot(dx, dz);

    if (horizDist > 1e-4) {
      boss.targetYaw = Math.atan2(dx, dz);
    }
    const yawDiff = wrapAngle(boss.targetYaw - boss.yaw);
    boss.yaw += Math.sign(yawDiff) * Math.min(Math.abs(yawDiff), 3.2 * gDt);

    // Orbit 4 crystal shield plates
    const orbitSpeed = 1.05 + (boss.phase - 1) * 0.42;
    boss.orbitAngle += orbitSpeed * gDt;
    for (let i = 0; i < rig.shieldPlates.length; i++) {
      const sp = rig.shieldPlates[i];
      if (!sp.alive) {
        sp.group.visible = false;
        continue;
      }
      sp.group.visible = true;
      if (sp.flashTimer > 0) {
        sp.flashTimer = Math.max(0, sp.flashTimer - rDt);
        this._setCrystalState(sp.mat, sp.flashTimer > 0 ? 1 : 0, 0);
      }
      const a = boss.orbitAngle + sp.angleOffset;
      sp.pos.set(
        boss.pos.x + Math.sin(a) * sp.orbitRadius,
        boss.pos.y + 1.55,
        boss.pos.z + Math.cos(a) * sp.orbitRadius
      );
      sp.group.position.copy(sp.pos);
      sp.group.rotation.y = a;
    }

    // Active expanding ground shockwave ring update
    if (boss.shockwave.active) {
      boss.shockwave.radius += boss.shockwave.speed * gDt;
      rig.shockwaveMesh.visible = true;
      rig.shockwaveMesh.position.set(boss.pos.x, boss.pos.y + 0.16, boss.pos.z);
      rig.shockwaveMesh.scale.set(boss.shockwave.radius, 1, boss.shockwave.radius);

      // Damage player if grounded near the expanding ring perimeter
      if (!boss.shockwave.hitPlayer) {
        const pDist = Math.hypot(playerPos.x - boss.pos.x, playerPos.z - boss.pos.z);
        const isPlayerLow = playerPos.y < boss.pos.y + 1.02;
        if (isPlayerLow && Math.abs(pDist - boss.shockwave.radius) < 0.72) {
          boss.shockwave.hitPlayer = true;
          if (typeof onHitPlayer === 'function') {
            onHitPlayer(boss.pos, boss);
          }
        }
      }

      if (boss.shockwave.radius >= boss.shockwave.maxRadius) {
        boss.shockwave.active = false;
        rig.shockwaveMesh.visible = false;
      }
    }

    // Gravity & movement
    boss.vel.y -= 24.0 * gDt;
    boss.telegraphNorm = 0;

    if (boss.stunTimer > 0) {
      boss.stunTimer = Math.max(0, boss.stunTimer - gDt);
      boss.vel.x *= Math.exp(-8 * gDt);
      boss.vel.z *= Math.exp(-8 * gDt);
      rig.shockwaveTelegraph.visible = false;
    } else if (boss.state === 'SHOCKWAVE_TELEGRAPH') {
      boss.stateTimer -= gDt;
      boss.vel.x = 0;
      boss.vel.z = 0;
      boss.telegraphNorm = 1 - Math.max(0, boss.stateTimer / 0.75);
      rig.armL.rotation.x = -2.4 * boss.telegraphNorm;
      rig.armR.rotation.x = -2.4 * boss.telegraphNorm;
      rig.shockwaveTelegraph.visible = true;
      const pulseR = 1.4 + (1 - boss.telegraphNorm) * 2.2;
      rig.shockwaveTelegraph.position.set(boss.pos.x, boss.pos.y + 0.12, boss.pos.z);
      rig.shockwaveTelegraph.scale.set(pulseR, 1, pulseR);

      if (boss.stateTimer <= 0) {
        rig.shockwaveTelegraph.visible = false;
        rig.armL.rotation.x = 0.45;
        rig.armR.rotation.x = 0.45;
        boss.shockwave.active = true;
        boss.shockwave.radius = 1.25;
        boss.shockwave.speed = 11.5 + (boss.phase - 1) * 1.6;
        boss.shockwave.hitPlayer = false;
        this._eventPos.set(boss.pos.x, boss.pos.y + 0.25, boss.pos.z);
        bus.emit('shatter:spawn', {
          position: this._eventPos,
          direction: this._eventDir.set(0, 1, 0),
          count: 26,
          color: PALETTE.crimson,
          speed: 10.5,
          scale: 0.16,
        });
        boss.state = 'CHASE';
        boss.attackCooldown = Math.max(1.35, 2.1 - boss.phase * 0.22);
      }
    } else if (boss.state === 'BARRAGE_TELEGRAPH') {
      boss.stateTimer -= gDt;
      boss.vel.x = 0;
      boss.vel.z = 0;
      boss.telegraphNorm = 1 - Math.max(0, boss.stateTimer / 0.55);
      rig.armL.rotation.x = -1.25;
      rig.armR.rotation.x = -1.25;

      if (boss.stateTimer <= 0) {
        // Fire radial shotgun barrage toward player
        if (this.projectileSystem) {
          this._muzzlePos.set(boss.pos.x, boss.pos.y + 1.85, boss.pos.z);
          this._aimDir.subVectors(playerEyePos, this._muzzlePos);
          const lSq = this._aimDir.lengthSq();
          if (lSq > 1e-8) this._aimDir.multiplyScalar(1 / Math.sqrt(lSq));
          else this._aimDir.set(Math.sin(boss.yaw), 0, Math.cos(boss.yaw));

          const pellets = 5 + boss.phase * 2;
          this.projectileSystem.spawnShotgunBlast({
            origin: this._muzzlePos,
            dir: this._aimDir,
            pellets,
            spread: 0.16,
            speed: (21.5 + boss.phase * 2.0) * this._projectileSpeedMult,
            isPlayerOwned: false,
            damage: 1,
            bounces: 0,
            color: PALETTE.enemyBullet,
          });
        }
        rig.armL.rotation.x = 0;
        rig.armR.rotation.x = 0;
        boss.state = 'CHASE';
        boss.attackCooldown = Math.max(1.25, 1.95 - boss.phase * 0.2);
      }
    } else {
      // CHASE / advance
      rig.shockwaveTelegraph.visible = false;
      rig.armL.rotation.x *= Math.exp(-8 * gDt);
      rig.armR.rotation.x *= Math.exp(-8 * gDt);

      const moveSpeed = 2.6 + boss.phase * 0.45;
      if (horizDist > 5.5) {
        boss.vel.x = (dx / horizDist) * moveSpeed;
        boss.vel.z = (dz / horizDist) * moveSpeed;
      } else {
        boss.vel.x = 0;
        boss.vel.z = 0;
      }

      boss.attackCooldown -= gDt;
      if (boss.attackCooldown <= 0) {
        boss.actionIndex++;
        if (boss.actionIndex % 2 === 1 && !boss.shockwave.active) {
          boss.state = 'SHOCKWAVE_TELEGRAPH';
          boss.stateTimer = 0.75;
        } else {
          boss.state = 'BARRAGE_TELEGRAPH';
          boss.stateTimer = 0.55;
        }
      }
    }

    this.physics.moveCapsule(boss.pos, boss.vel, boss.capsuleRadius, boss.capsuleHeight, gDt, 0.48);
    rig.root.position.copy(boss.pos);
    rig.root.rotation.y = boss.yaw;
  }

  _updatePhantom(boss, gDt, rDt, playerPos, playerEyePos, onHitPlayer) {
    const rig = boss.rig;
    const dx = playerPos.x - boss.pos.x;
    const dz = playerPos.z - boss.pos.z;
    const horizDist = Math.hypot(dx, dz);

    if (horizDist > 1e-4 && boss.state !== 'LUNGE') {
      boss.targetYaw = Math.atan2(dx, dz);
    }
    const yawDiff = wrapAngle(boss.targetYaw - boss.yaw);
    const turnRate = boss.state === 'LUNGE' ? 2.2 : 10.5;
    boss.yaw += Math.sign(yawDiff) * Math.min(Math.abs(yawDiff), turnRate * gDt);

    boss.vel.y -= 24.0 * gDt;
    boss.telegraphNorm = 0;

    if (boss.stunTimer > 0) {
      boss.stunTimer = Math.max(0, boss.stunTimer - gDt);
      boss.state = 'STUNNED';
      boss.vel.x *= Math.exp(-9 * gDt);
      boss.vel.z *= Math.exp(-9 * gDt);
      if (rig.parryRing) rig.parryRing.visible = false;
      rig.armL.rotation.x = 0.4;
      rig.armR.rotation.x = 0.4;
      if (boss.stunTimer <= 0) {
        boss.state = 'CHASE';
        boss.attackCooldown = 0.75;
      }
    } else if (boss.state === 'PARRY_STANCE') {
      boss.stateTimer -= gDt;
      boss.vel.x = 0;
      boss.vel.z = 0;
      if (rig.parryRing) {
        rig.parryRing.visible = true;
        rig.parryRing.rotation.z += rDt * 18.0;
      }
      rig.armL.rotation.x = -1.2;
      rig.armR.rotation.x = -1.2;
      rig.armL.rotation.y = Math.sin(this._animClock * 26.0) * 0.55;
      rig.armR.rotation.y = -Math.sin(this._animClock * 26.0) * 0.55;

      if (boss.stateTimer <= 0) {
        if (rig.parryRing) rig.parryRing.visible = false;
        rig.armL.rotation.y = 0;
        rig.armR.rotation.y = 0;
        // Follow parry stance immediately into a crimson lunge telegraph!
        boss.state = 'LUNGE_TELEGRAPH';
        boss.stateTimer = Math.max(0.42, 0.62 - boss.phase * 0.06);
      }
    } else if (boss.state === 'LUNGE_TELEGRAPH') {
      boss.stateTimer -= gDt;
      boss.vel.x = 0;
      boss.vel.z = 0;
      boss.telegraphNorm = 1 - Math.max(0, boss.stateTimer / 0.55);
      rig.armL.rotation.x = -1.8;
      rig.armR.rotation.x = -1.8;

      if (boss.stateTimer <= 0) {
        boss.state = 'LUNGE';
        boss.stateTimer = 0.42;
        if (horizDist > 1e-4) {
          boss.lungeDir.set(dx / horizDist, 0, dz / horizDist);
        } else {
          boss.lungeDir.set(Math.sin(boss.yaw), 0, Math.cos(boss.yaw));
        }
        // In Phase 2+, also fire twin crescent crimson projectiles on lunge launch
        if (boss.phase >= 2 && this.projectileSystem) {
          this._muzzlePos.set(boss.pos.x, boss.pos.y + 1.35, boss.pos.z);
          for (let s = -1; s <= 1; s += 2) {
            const ang = Math.atan2(boss.lungeDir.x, boss.lungeDir.z) + s * 0.22;
            this._aimDir.set(Math.sin(ang), 0, Math.cos(ang));
            this.projectileSystem.spawnBullet({
              origin: this._muzzlePos,
              dir: this._aimDir,
              speed: 25.0 * this._projectileSpeedMult,
              isPlayerOwned: false,
              damage: 1,
              radius: 0.13,
              color: PALETTE.crimson,
              maxAge: 3.2,
            });
          }
        }
      }
    } else if (boss.state === 'LUNGE') {
      boss.stateTimer -= gDt;
      const lungeSpeed = 18.5 + boss.phase * 2.2;
      boss.vel.x = boss.lungeDir.x * lungeSpeed;
      boss.vel.z = boss.lungeDir.z * lungeSpeed;
      boss.telegraphNorm = 0.9;
      rig.armL.rotation.x = -0.95;
      rig.armR.rotation.x = -0.95;

      const dyPlayer = Math.abs(playerPos.y - boss.pos.y);
      if (horizDist <= 2.25 && dyPlayer < 1.8) {
        if (typeof onHitPlayer === 'function') {
          onHitPlayer(boss.pos, boss);
        }
        boss.state = 'DASH';
        boss.stateTimer = 0.30;
        boss.attackCooldown = 0.9;
      } else if (boss.stateTimer <= 0) {
        boss.state = 'CHASE';
        boss.attackCooldown = Math.max(0.75, 1.35 - boss.phase * 0.18);
      }
    } else if (boss.state === 'DASH') {
      boss.stateTimer -= gDt;
      const dashSpeed = 16.5 + boss.phase * 1.5;
      boss.vel.x = boss.dashDir.x * dashSpeed;
      boss.vel.z = boss.dashDir.z * dashSpeed;

      if (boss.stateTimer <= 0) {
        boss.state = 'CHASE';
        boss.attackCooldown = Math.max(0.45, 0.85 - boss.phase * 0.12);
      }
    } else {
      // CHASE / agile strafe
      if (rig.parryRing) rig.parryRing.visible = false;
      rig.armL.rotation.x *= Math.exp(-8 * gDt);
      rig.armR.rotation.x *= Math.exp(-8 * gDt);

      const speed = 6.2 + boss.phase * 0.8;
      if (horizDist > 1e-4) {
        const nx = dx / horizDist;
        const nz = dz / horizDist;
        const strafeSign = boss.actionIndex % 2 === 0 ? 1 : -1;
        boss.vel.x = (nx * 0.65 - nz * 0.75 * strafeSign) * speed;
        boss.vel.z = (nz * 0.65 + nx * 0.75 * strafeSign) * speed;
      }

      boss.attackCooldown -= gDt;
      if (boss.attackCooldown <= 0) {
        boss.actionIndex++;
        const roll = boss.actionIndex % 3;
        if (roll === 1) {
          // Rapid kinetic side-dash
          boss.state = 'DASH';
          boss.stateTimer = 0.30;
          const side = boss.actionIndex % 2 === 0 ? 1 : -1;
          const nx = horizDist > 1e-4 ? dx / horizDist : 0;
          const nz = horizDist > 1e-4 ? dz / horizDist : 1;
          boss.dashDir.set(-nz * side, 0, nx * side);
          this._eventPos.set(boss.pos.x, boss.pos.y + 1.2, boss.pos.z);
          bus.emit('shatter:spawn', {
            position: this._eventPos,
            direction: boss.dashDir,
            count: 10,
            color: PALETTE.crimson,
            speed: 8.0,
            scale: 0.11,
          });
        } else if (roll === 2) {
          boss.state = 'PARRY_STANCE';
          boss.stateTimer = 1.25;
        } else {
          boss.state = 'LUNGE_TELEGRAPH';
          boss.stateTimer = Math.max(0.42, 0.60 - boss.phase * 0.05);
        }
      }
    }

    this.physics.moveCapsule(boss.pos, boss.vel, boss.capsuleRadius, boss.capsuleHeight, gDt, 0.48);
    rig.root.position.copy(boss.pos);
    rig.root.rotation.y = boss.yaw;
  }

  _updateArchitect(boss, gDt, rDt, playerPos, playerEyePos, onHitPlayer) {
    const rig = boss.rig;

    // Hover smoothly above central core dais
    const hoverY = boss.homePos.y + Math.sin(this._animClock * 2.1) * 0.35;
    boss.pos.set(boss.homePos.x, hoverY, boss.homePos.z);
    rig.root.position.copy(boss.pos);

    // Spin gyroscopic rings
    const spinMult = boss.phase === 3 ? 1.85 : boss.phase === 2 ? 1.35 : 1.0;
    rig.ringOuter.rotation.x += rDt * 0.9 * spinMult;
    rig.ringOuter.rotation.y += rDt * 0.7 * spinMult;
    rig.ringMid.rotation.y -= rDt * 1.4 * spinMult;
    rig.ringMid.rotation.z += rDt * 0.6 * spinMult;
    rig.ringInner.rotation.x -= rDt * 1.9 * spinMult;
    rig.ringInner.rotation.z -= rDt * 1.2 * spinMult;
    rig.core.rotation.y += rDt * 0.85 * spinMult;

    // Pulse shared tether & floor aura tint between luminous cyan and warm gold (zero GC)
    const colorPulse = 0.5 + 0.5 * Math.sin(this._animClock * 5.6);
    this._tetherMat.color.lerpColors(this._colCyan, this._colGold, colorPulse * 0.48);
    this._tetherMat.opacity = 0.68 + 0.24 * colorPulse;
    this._pylonAuraMat.color.lerpColors(this._colCyan, this._colGold, colorPulse * 0.52);
    this._pylonAuraMat.opacity = 0.65 + 0.28 * colorPulse;

    // Pulse barrier shell in sync while Architect is shielded
    if (boss.invulnerable && rig.barrierShell && rig.barrierShell.visible) {
      const shellPulse = 1.0 + 0.045 * Math.sin(this._animClock * 5.6);
      rig.barrierShell.scale.setScalar(shellPulse);
      rig.barrierShell.rotation.y += rDt * 0.62;
      rig.barrierShell.rotation.x += rDt * 0.24;
      if (rig.barrierMat) {
        rig.barrierMat.opacity = 0.48 + 0.14 * colorPulse;
      }
    }

    // Update Phase 2 Shield Pylons & dual-layer energy tethers
    let alivePylons = 0;
    for (let i = 0; i < boss.pylons.length; i++) {
      const py = boss.pylons[i];
      if (!py.alive) {
        py.group.visible = false;
        py.tether.visible = false;
        if (py.pulseNode) py.pulseNode.visible = false;
        continue;
      }
      alivePylons++;
      py.group.visible = true;
      py.crystal.rotation.y += rDt * 2.2;

      const phaseOff = i * 2.094;
      if (py.goldCollar) {
        py.goldCollar.rotation.y -= rDt * 3.1;
        py.goldCollar.rotation.z = Math.sin(this._animClock * 2.6 + phaseOff) * 0.34;
      }
      if (py.floorAuraOuter) {
        const auraScale = 1.0 + 0.12 * Math.sin(this._animClock * 5.2 + phaseOff);
        py.floorAuraOuter.scale.set(auraScale, 1, auraScale);
      }
      if (py.floorAuraInner) {
        py.floorAuraInner.rotation.y += rDt * 1.9;
      }
      if (py.marker) {
        py.marker.visible = true;
        py.marker.position.y = 4.45 + Math.sin(this._animClock * 4.2 + phaseOff) * 0.24;
        py.marker.rotation.y += rDt * 3.4;
      }

      if (py.flashTimer > 0) {
        py.flashTimer = Math.max(0, py.flashTimer - rDt);
        this._setCrystalState(py.mat, py.flashTimer > 0 ? 1 : 0, 0);
      }

      // Link dual-layer tether conduit from pylon crystal apex (y + 2.75) directly into Boss barrier core
      this._pylonPos.set(py.pos.x, py.pos.y + 2.75, py.pos.z);
      const dist = this._pylonPos.distanceTo(boss.pos);
      py.tether.visible = true;
      py.tether.position.copy(this._pylonPos);
      py.tether.lookAt(boss.pos);
      py.tether.scale.set(1, 1, Math.max(0.2, dist));
      if (py.tetherOuter) {
        const beamPulse = 0.86 + 0.30 * Math.sin(this._animClock * 7.5 + phaseOff);
        py.tetherOuter.scale.set(beamPulse, beamPulse, 1);
      }

      // Traveling energy pulse node streaming from pylon to Boss barrier core
      if (py.pulseNode) {
        const travelT = (this._animClock * 0.85 + i * 0.333) % 1.0;
        py.pulseNode.visible = true;
        py.pulseNode.position.lerpVectors(this._pylonPos, boss.pos, travelT);
        py.pulseNode.rotation.y += rDt * 5.8;
        py.pulseNode.rotation.x += rDt * 3.6;
        const nodeScale = 0.78 + 0.48 * Math.sin(travelT * Math.PI);
        py.pulseNode.scale.setScalar(nodeScale);
      }
    }

    if (boss.invulnerable && boss.phase === 2 && alivePylons === 0) {
      this._onArchitectBarrierShattered(boss);
    }

    if (boss.stunTimer > 0) {
      boss.stunTimer = Math.max(0, boss.stunTimer - gDt);
      for (let i = 0; i < rig.sweepBeams.length; i++) rig.sweepBeams[i].visible = false;
      boss.telegraphNorm = 0;
      return;
    }

    // Sweeping Laser Beams (2 beams in P1/P2, 3 beams in P3)
    const beamCount = boss.phase >= 3 ? 3 : 2;
    boss.beamCycleTimer += gDt;

    if (!boss.beamActive) {
      boss.beamTelegraphTimer = Math.max(0, boss.beamTelegraphTimer - gDt);
      boss.telegraphNorm = 0.55;
      if (boss.beamTelegraphTimer <= 0 && boss.beamCycleTimer >= 1.1) {
        boss.beamActive = true;
        boss.beamCycleTimer = 0;
      }
    } else {
      boss.telegraphNorm = 0.25;
      const sweepSpeed = (boss.phase === 3 ? 0.68 : 0.46) * boss.beamSpinDir;
      boss.beamAngle += sweepSpeed * gDt;
      if (boss.beamCycleTimer >= 6.5) {
        boss.beamActive = false;
        boss.beamCycleTimer = 0;
        boss.beamTelegraphTimer = 0.9;
        boss.beamSpinDir *= -1;
      }
    }

    const beamY = 1.12;
    for (let i = 0; i < rig.sweepBeams.length; i++) {
      const bm = rig.sweepBeams[i];
      if (i >= beamCount) {
        bm.visible = false;
        continue;
      }
      const angle = boss.beamAngle + (i / beamCount) * Math.PI * 2;
      this._beamOrigin.set(boss.pos.x, beamY, boss.pos.z);
      this._beamDir.set(Math.cos(angle), 0, Math.sin(angle));

      const wallHit = this.physics.raycastWorld(this._beamOrigin, this._beamDir, 22.0, this._rayHit);
      const len = wallHit.hit ? wallHit.distance : 22.0;

      bm.visible = true;
      bm.material = boss.beamActive ? this._laserBeamMat : this._laserTelegraphMat;
      bm.position.copy(this._beamOrigin);
      this._beamEnd.set(
        this._beamOrigin.x + this._beamDir.x * len,
        beamY,
        this._beamOrigin.z + this._beamDir.z * len
      );
      bm.lookAt(this._beamEnd);
      bm.scale.set(boss.beamActive ? 1.15 : 0.5, boss.beamActive ? 1.15 : 0.5, Math.max(0.2, len));

      // Check player hit against active sweeping laser beam
      if (boss.beamActive && typeof onHitPlayer === 'function') {
        const hitP = this.physics.sweepSegmentVsCapsule(
          this._beamOrigin,
          this._beamEnd,
          playerPos,
          1.72,
          0.44,
          this._hitPoint
        );
        if (hitP) {
          onHitPlayer(this._beamOrigin, boss);
        }
      }
    }

    // Periodic crystal projectile volleys (spiral barrage in Phase 3!)
    boss.attackCooldown -= gDt;
    if (boss.attackCooldown <= 0 && this.projectileSystem) {
      this._muzzlePos.set(boss.pos.x, boss.pos.y - 0.35, boss.pos.z);
      if (boss.phase === 3) {
        // 8-way radial crystal spiral barrage
        const count = 8;
        const baseA = this._animClock * 1.4;
        for (let k = 0; k < count; k++) {
          const a = baseA + (k / count) * Math.PI * 2;
          this._aimDir.set(Math.cos(a), -0.14, Math.sin(a)).normalize();
          this.projectileSystem.spawnBullet({
            origin: this._muzzlePos,
            dir: this._aimDir,
            speed: 22.0 * this._projectileSpeedMult,
            isPlayerOwned: false,
            damage: 1,
            radius: 0.13,
            color: PALETTE.crimson,
            maxAge: 3.8,
          });
        }
        boss.attackCooldown = 1.45;
      } else {
        // 3-shot aimed crystal fan toward player
        this._aimDir.subVectors(playerEyePos, this._muzzlePos);
        const lSq = this._aimDir.lengthSq();
        if (lSq > 1e-8) this._aimDir.multiplyScalar(1 / Math.sqrt(lSq));
        else this._aimDir.set(0, 0, 1);

        this.projectileSystem.spawnShotgunBlast({
          origin: this._muzzlePos,
          dir: this._aimDir,
          pellets: boss.phase === 2 ? 4 : 3,
          spread: 0.08,
          speed: 24.0 * this._projectileSpeedMult,
          isPlayerOwned: false,
          damage: 1,
          bounces: 0,
          color: PALETTE.crimson,
        });
        boss.attackCooldown = boss.phase === 2 ? 1.7 : 2.1;
      }
    }
  }

  update(gameDt, realDt, playerPos, playerEyePos, onHitPlayer) {
    const boss = this.boss;
    if (!boss || !boss.alive) return;

    const gDt = Math.max(0, gameDt || 0);
    const rDt = Math.max(0, realDt || 0);
    this._animClock += rDt;

    if (boss.flashTimer > 0) {
      boss.flashTimer = Math.max(0, boss.flashTimer - rDt);
    }

    if (gDt > 0 && playerPos && playerEyePos) {
      if (boss.bossId === 'WARDEN') {
        this._updateWarden(boss, gDt, rDt, playerPos, playerEyePos, onHitPlayer);
      } else if (boss.bossId === 'PHANTOM') {
        this._updatePhantom(boss, gDt, rDt, playerPos, playerEyePos, onHitPlayer);
      } else if (boss.bossId === 'ARCHITECT') {
        this._updateArchitect(boss, gDt, rDt, playerPos, playerEyePos, onHitPlayer);
      }
    }

    const flashNorm = boss.flashTimer > 0 ? Math.min(1, boss.flashTimer / 0.16) : 0;
    this._setCrystalState(boss.mat, flashNorm, boss.telegraphNorm);
  }

  _damagePylon(pylon, dmg, hitDir) {
    pylon.hp -= dmg;
    pylon.flashTimer = 0.16;
    this._setCrystalState(pylon.mat, 1, 0);
    this._eventPos.set(pylon.pos.x, pylon.pos.y + 2.5, pylon.pos.z);

    if (pylon.hp <= 0) {
      pylon.alive = false;
      pylon.group.visible = false;
      pylon.tether.visible = false;
      if (pylon.marker) pylon.marker.visible = false;
      if (pylon.pulseNode) pylon.pulseNode.visible = false;
      bus.emit('shield:shattered', {
        position: this._eventPos,
        direction: hitDir || this._eventDir.set(0, 1, 0),
      });
      bus.emit('shatter:spawn', {
        position: this._eventPos,
        direction: hitDir || this._eventDir.set(0, 1, 0),
        count: 24,
        color: PALETTE.cyan,
        speed: 11.0,
        scale: 0.16,
      });
      bus.emit('hitstop:trigger', { duration: 0.032 });

      const boss = this.boss;
      if (boss && boss.bossId === 'ARCHITECT' && boss.pylons && boss.pylons.length > 0) {
        let remaining = 0;
        for (let i = 0; i < boss.pylons.length; i++) {
          if (boss.pylons[i].alive) remaining++;
        }
        if (remaining > 0) {
          this._emitShieldObjective(true, remaining, 3, 'DESTROY SHIELD PYLONS (' + remaining + ' LEFT)');
        } else if (boss.invulnerable) {
          this._onArchitectBarrierShattered(boss);
        }
      }
    } else {
      bus.emit('shatter:spawn', {
        position: this._eventPos,
        direction: hitDir || this._eventDir.set(0, 1, 0),
        count: 8,
        color: PALETTE.cyan,
        speed: 8.0,
        scale: 0.11,
      });
    }
  }

  checkProjectileHit(p0, p1, proj) {
    const boss = this.boss;
    if (!boss || !boss.alive) return null;

    const piercesShield = Boolean(proj && (proj.piercesShield || proj.pierce));
    const dmg = (proj && proj.damage) || 1;

    this._segDir.set(p1.x - p0.x, p1.y - p0.y, p1.z - p0.z);
    const lenSq = this._segDir.lengthSq();
    if (lenSq > 1e-8) this._segDir.multiplyScalar(1 / Math.sqrt(lenSq));
    else this._segDir.set(0, 0, 1);

    // 1. Architect Destructible Shield Pylons
    if (boss.bossId === 'ARCHITECT' && boss.pylons.length > 0) {
      for (let i = 0; i < boss.pylons.length; i++) {
        const py = boss.pylons[i];
        if (!py.alive) continue;
        if (proj && proj._hitIds && proj._hitIds.has(py.id)) continue;
        const hitPylon = this.physics.sweepSegmentVsCapsule(p0, p1, py.pos, 3.1, 0.65, this._hitPoint);
        if (hitPylon) {
          if (proj && proj._hitIds) proj._hitIds.add(py.id);
          this._damagePylon(py, dmg, this._segDir);
          return { hit: true, shieldBlocked: false, boss, point: this._hitPoint };
        }
      }
    }

    // 2. Warden Orbiting Crystal Shield Plates
    if (boss.bossId === 'WARDEN' && !piercesShield && boss.rig.shieldPlates) {
      for (let i = 0; i < boss.rig.shieldPlates.length; i++) {
        const sp = boss.rig.shieldPlates[i];
        if (!sp.alive) continue;
        if (proj && proj._hitIds && proj._hitIds.has(sp.id)) continue;
        const hitPlate = this.physics.sweepSegmentVsSphere(p0, p1, sp.pos, 0.72, this._hitPoint);
        if (hitPlate) {
          if (proj && proj._hitIds) proj._hitIds.add(sp.id);
          sp.hp -= dmg;
          sp.flashTimer = 0.14;
          this._setCrystalState(sp.mat, 1, 0);
          this._eventPos.set(this._hitPoint.x, this._hitPoint.y, this._hitPoint.z);
          if (sp.hp <= 0) {
            sp.alive = false;
            sp.group.visible = false;
            bus.emit('shield:shattered', { position: this._eventPos, direction: this._segDir });
            bus.emit('shatter:spawn', {
              position: this._eventPos,
              direction: this._segDir,
              count: 20,
              color: PALETTE.shieldBlue,
              speed: 9.5,
              scale: 0.14,
            });
            bus.emit('hitstop:trigger', { duration: 0.024 });
          }
          return { hit: true, shieldBlocked: true, boss, point: this._hitPoint };
        }
      }
    }

    // 3. Boss Main Body / Core
    if (proj && proj._hitIds && proj._hitIds.has(boss.id)) return null;

    let hitCore = false;
    if (boss.bossId === 'ARCHITECT') {
      hitCore = this.physics.sweepSegmentVsSphere(p0, p1, boss.pos, boss.capsuleRadius + 0.22, this._hitPoint);
    } else {
      hitCore = this.physics.sweepSegmentVsCapsule(
        p0,
        p1,
        boss.pos,
        boss.capsuleHeight,
        boss.capsuleRadius + 0.14,
        this._hitPoint
      );
    }

    if (!hitCore) return null;
    if (proj && proj._hitIds) proj._hitIds.add(boss.id);

    // Phantom Blade-Spin Parry Stance: deflects frontal bullets right back at player!
    if (boss.bossId === 'PHANTOM' && boss.state === 'PARRY_STANCE' && !piercesShield) {
      const fwdX = Math.sin(boss.yaw);
      const fwdZ = Math.cos(boss.yaw);
      const dotFront = -(this._segDir.x * fwdX + this._segDir.z * fwdZ);
      if (dotFront > 0.05 && this.projectileSystem) {
        this._eventPos.set(this._hitPoint.x, this._hitPoint.y, this._hitPoint.z);
        this._aimDir.set(-this._segDir.x, -this._segDir.y * 0.4, -this._segDir.z).normalize();
        this.projectileSystem.spawnBullet({
          origin: this._eventPos,
          dir: this._aimDir,
          speed: 36.0 * this._projectileSpeedMult,
          isPlayerOwned: false,
          isDeflected: false,
          damage: 1,
          radius: 0.13,
          color: PALETTE.crimson,
          maxAge: 3.5,
        });
        bus.emit('shatter:spawn', {
          position: this._eventPos,
          direction: this._aimDir,
          count: 14,
          color: PALETTE.cyan,
          speed: 12.0,
          scale: 0.11,
        });
        return { hit: true, shieldBlocked: true, boss, point: this._hitPoint };
      }
    }

    this._applyBossDamage(boss, dmg, this._hitPoint, this._segDir, false);
    return { hit: true, shieldBlocked: false, boss, point: this._hitPoint };
  }

  checkMeleeHit(origin, dir, range, arg3, arg4, arg5, arg6) {
    const boss = this.boss;
    if (!boss || !boss.alive) return 0;

    let coneCos = 0.38;
    let damage = 1;
    let stunOnly = false;
    let ignoresShield = false;

    if (typeof arg4 === 'boolean') {
      damage = arg3 !== undefined ? arg3 : 1;
      stunOnly = arg4;
      ignoresShield = Boolean(arg5);
    } else {
      coneCos = arg3 !== undefined ? arg3 : 0.38;
      damage = arg4 !== undefined ? arg4 : 1;
      stunOnly = Boolean(arg5);
      ignoresShield = Boolean(arg6);
    }

    this._fwd.set(dir.x || 0, dir.y || 0, dir.z || 0);
    const lSq = this._fwd.lengthSq();
    if (lSq > 1e-8) this._fwd.multiplyScalar(1 / Math.sqrt(lSq));
    else this._fwd.set(0, 0, -1);

    let hits = 0;

    // Check Architect Shield Pylons
    if (boss.bossId === 'ARCHITECT' && boss.pylons.length > 0) {
      for (let i = 0; i < boss.pylons.length; i++) {
        const py = boss.pylons[i];
        if (!py.alive) continue;
        this._pylonPos.set(py.pos.x, py.pos.y + 1.5, py.pos.z);
        this._toPlayer.subVectors(this._pylonPos, origin);
        const distSq = this._toPlayer.lengthSq();
        const maxD = range + 0.85;
        if (distSq <= maxD * maxD) {
          this._damagePylon(py, Math.max(1, damage), this._fwd);
          hits++;
        }
      }
    }

    // Check Boss Body / Core
    this._bossCenter.set(
      boss.pos.x,
      boss.bossId === 'ARCHITECT' ? boss.pos.y : boss.pos.y + boss.capsuleHeight * 0.55,
      boss.pos.z
    );
    this._toPlayer.subVectors(this._bossCenter, origin);
    const distSq = this._toPlayer.lengthSq();
    const maxDist = range + boss.capsuleRadius + 0.45;
    if (distSq <= maxDist * maxDist) {
      const dist = Math.sqrt(distSq);
      let inCone = true;
      if (dist > 1.25) {
        const dot =
          (this._toPlayer.x * this._fwd.x +
            this._toPlayer.y * this._fwd.y +
            this._toPlayer.z * this._fwd.z) /
          dist;
        inCone = dot >= coneCos;
      }

      if (inCone) {
        hits++;
        this._hitPoint.x = this._bossCenter.x;
        this._hitPoint.y = this._bossCenter.y;
        this._hitPoint.z = this._bossCenter.z;

        // PHANTOM HEROIC KATANA COUNTER-PARRY during crimson lunge!
        const isKatanaParry =
          boss.bossId === 'PHANTOM' &&
          !stunOnly &&
          ignoresShield &&
          (boss.state === 'LUNGE' || boss.state === 'LUNGE_TELEGRAPH');

        if (isKatanaParry) {
          boss.stunTimer = 2.2;
          boss.state = 'STUNNED';
          boss.vel.set(-this._fwd.x * 4, 0, -this._fwd.z * 4);
          bus.emit('bullet:deflect', { count: 2, origin: this._bossCenter });
          bus.emit('hitstop:trigger', { duration: 0.055 });
          bus.emit('postfx:pulse', { type: 'deflect', intensity: 0.95 });
          this._applyBossDamage(boss, Math.max(3, damage + 1), this._hitPoint, this._fwd, true);
        } else if (stunOnly) {
          boss.flashTimer = 0.14;
          boss.stunTimer = Math.max(boss.stunTimer, 0.35);
          bus.emit('hitstop:trigger', { duration: 0.022 });
        } else {
          this._applyBossDamage(boss, damage, this._hitPoint, this._fwd, false);
        }
      }
    }

    return hits;
  }

  checkThrownWeaponHit(p0, p1, thrownWeapon) {
    const boss = this.boss;
    if (!boss || !boss.alive) return null;

    const dmg = (thrownWeapon && thrownWeapon.throwDamage) || 2;
    this._segDir.set(p1.x - p0.x, p1.y - p0.y, p1.z - p0.z);
    const lSq = this._segDir.lengthSq();
    if (lSq > 1e-8) this._segDir.multiplyScalar(1 / Math.sqrt(lSq));
    else this._segDir.set(0, 0, 1);

    if (boss.bossId === 'ARCHITECT' && boss.pylons.length > 0) {
      for (let i = 0; i < boss.pylons.length; i++) {
        const py = boss.pylons[i];
        if (!py.alive) continue;
        if (this.physics.sweepSegmentVsCapsule(p0, p1, py.pos, 3.1, 0.72, this._hitPoint)) {
          this._damagePylon(py, dmg, this._segDir);
          return { hit: true, boss, point: this._hitPoint };
        }
      }
    }

    const hitCore =
      boss.bossId === 'ARCHITECT'
        ? this.physics.sweepSegmentVsSphere(p0, p1, boss.pos, boss.capsuleRadius + 0.25, this._hitPoint)
        : this.physics.sweepSegmentVsCapsule(
            p0,
            p1,
            boss.pos,
            boss.capsuleHeight,
            boss.capsuleRadius + 0.18,
            this._hitPoint
          );

    if (!hitCore) return null;
    this._applyBossDamage(boss, dmg, this._hitPoint, this._segDir, false);
    bus.emit('hitstop:trigger', { duration: 0.028 });
    return { hit: true, boss, point: this._hitPoint };
  }

  checkRailgunBeam(origin, dirOrEnd, maxDistOrDamage = 120) {
    const boss = this.boss;
    if (!boss || !boss.alive) return 0;

    let damage = 4;
    let endPt = this._beamEnd;

    if (dirOrEnd && typeof dirOrEnd === 'object' && typeof maxDistOrDamage === 'number' && maxDistOrDamage < 15) {
      damage = Math.max(1, maxDistOrDamage);
      endPt.set(dirOrEnd.x, dirOrEnd.y, dirOrEnd.z);
      this._segDir.subVectors(endPt, origin);
      const lSq = this._segDir.lengthSq();
      if (lSq > 1e-8) this._segDir.multiplyScalar(1 / Math.sqrt(lSq));
      else return 0;
    } else {
      this._segDir.set(dirOrEnd.x || 0, dirOrEnd.y || 0, dirOrEnd.z || 0);
      const lSq = this._segDir.lengthSq();
      if (lSq > 1e-8) this._segDir.multiplyScalar(1 / Math.sqrt(lSq));
      else return 0;
      const wallHit = this.physics.raycastWorld(origin, this._segDir, maxDistOrDamage, this._rayHit);
      const eff = wallHit.hit ? wallHit.distance : maxDistOrDamage;
      endPt.set(
        origin.x + this._segDir.x * eff,
        origin.y + this._segDir.y * eff,
        origin.z + this._segDir.z * eff
      );
    }

    let hits = 0;

    if (boss.bossId === 'ARCHITECT' && boss.pylons.length > 0) {
      for (let i = 0; i < boss.pylons.length; i++) {
        const py = boss.pylons[i];
        if (!py.alive) continue;
        if (this.physics.sweepSegmentVsCapsule(origin, endPt, py.pos, 3.1, 0.72, this._hitPoint)) {
          this._damagePylon(py, damage, this._segDir);
          hits++;
        }
      }
    }

    const hitCore =
      boss.bossId === 'ARCHITECT'
        ? this.physics.sweepSegmentVsSphere(origin, endPt, boss.pos, boss.capsuleRadius + 0.28, this._hitPoint)
        : this.physics.sweepSegmentVsCapsule(
            origin,
            endPt,
            boss.pos,
            boss.capsuleHeight,
            boss.capsuleRadius + 0.22,
            this._hitPoint
          );

    if (hitCore) {
      this._applyBossDamage(boss, damage, this._hitPoint, this._segDir, false);
      hits++;
    }

    return hits;
  }

  applySlamShockwave(origin, radius, damage = 1) {
    const boss = this.boss;
    if (!boss || !boss.alive || !origin) return 0;

    let affected = 0;
    const rSq = radius * radius;

    // Shatter nearby Warden orbiting shield plates
    if (boss.bossId === 'WARDEN' && boss.rig.shieldPlates) {
      for (let i = 0; i < boss.rig.shieldPlates.length; i++) {
        const sp = boss.rig.shieldPlates[i];
        if (!sp.alive) continue;
        const dx = sp.pos.x - origin.x;
        const dz = sp.pos.z - origin.z;
        if (dx * dx + dz * dz <= rSq) {
          sp.alive = false;
          sp.group.visible = false;
          this._eventPos.copy(sp.pos);
          bus.emit('shield:shattered', { position: this._eventPos, direction: this._eventDir.set(0, 1, 0) });
          affected++;
        }
      }
    }

    // Damage nearby Architect pylons
    if (boss.bossId === 'ARCHITECT' && boss.pylons.length > 0) {
      for (let i = 0; i < boss.pylons.length; i++) {
        const py = boss.pylons[i];
        if (!py.alive) continue;
        const dx = py.pos.x - origin.x;
        const dz = py.pos.z - origin.z;
        if (dx * dx + dz * dz <= rSq) {
          this._damagePylon(py, Math.max(2, damage), this._eventDir.set(0, 1, 0));
          affected++;
        }
      }
    }

    const dx = boss.pos.x - origin.x;
    const dy = boss.pos.y - origin.y;
    const dz = boss.pos.z - origin.z;
    if (dx * dx + dz * dz <= rSq && Math.abs(dy) <= 4.5) {
      this._hitPoint.x = boss.pos.x;
      this._hitPoint.y = boss.pos.y + 1.2;
      this._hitPoint.z = boss.pos.z;
      boss.stunTimer = Math.max(boss.stunTimer, 0.75);
      this._applyBossDamage(boss, Math.max(1, damage), this._hitPoint, this._eventDir.set(0, 1, 0), false);
      affected++;
    }

    return affected;
  }

  getBossHUDState() {
    const boss = this.boss;
    if (!boss || !boss.alive) {
      this._hudState.active = false;
      this._hudState.name = '';
      this._hudState.subtitle = '';
      this._hudState.hp = 0;
      this._hudState.maxHp = 0;
      this._hudState.phase = 1;
      this._hudState.maxPhases = 3;
      this._hudState.shielded = false;
      this._hudState.objectiveText = '';
      this._hudState.pylonsAlive = 0;
      return this._hudState;
    }

    let shielded = Boolean(boss.invulnerable);
    let alivePylons = 0;
    if (boss.bossId === 'PHANTOM' && boss.state === 'PARRY_STANCE') {
      shielded = true;
    } else if (boss.bossId === 'WARDEN' && boss.rig.shieldPlates) {
      let alivePlates = 0;
      for (let i = 0; i < boss.rig.shieldPlates.length; i++) {
        if (boss.rig.shieldPlates[i].alive) alivePlates++;
      }
      shielded = alivePlates >= 3;
    } else if (boss.bossId === 'ARCHITECT' && boss.pylons && boss.pylons.length > 0) {
      for (let i = 0; i < boss.pylons.length; i++) {
        if (boss.pylons[i].alive) alivePylons++;
      }
    }

    const objectiveText =
      boss.bossId === 'ARCHITECT' && boss.invulnerable && alivePylons > 0
        ? `DESTROY SHIELD PYLONS (${alivePylons} LEFT)`
        : '';

    this._hudState.active = true;
    this._hudState.name = boss.name;
    this._hudState.subtitle = boss.subtitle;
    this._hudState.hp = boss.hp;
    this._hudState.maxHp = boss.maxHp;
    this._hudState.phase = boss.phase;
    this._hudState.maxPhases = boss.maxPhases;
    this._hudState.shielded = shielded;
    this._hudState.objectiveText = objectiveText;
    this._hudState.pylonsAlive = alivePylons;
    return this._hudState;
  }

  getAliveCount() {
    return this.boss && this.boss.alive ? 1 : 0;
  }

  getReplayEntities() {
    this._replayEntities.length = 0;
    const boss = this.boss;
    if (!boss || !boss.alive) return this._replayEntities;

    this._replayEntities.push({
      id: boss.id,
      bossId: boss.bossId,
      x: boss.pos.x,
      y: boss.pos.y,
      z: boss.pos.z,
      yaw: boss.yaw,
      scale: boss.bossId === 'WARDEN' ? 1.55 : boss.bossId === 'ARCHITECT' ? 1.85 : 1.22,
      phase: boss.phase,
      shielded: this.getBossHUDState().shielded,
    });

    if (boss.pylons) {
      for (let i = 0; i < boss.pylons.length; i++) {
        const py = boss.pylons[i];
        if (!py.alive) continue;
        this._replayEntities.push({
          id: py.id,
          bossId: 'PYLON',
          x: py.pos.x,
          y: py.pos.y,
          z: py.pos.z,
          yaw: 0,
          scale: 0.9,
          phase: boss.phase,
          shielded: true,
        });
      }
    }

    return this._replayEntities;
  }

  clear() {
    if (this.boss) {
      this._clearArchitectPylons(this.boss);
    }
    while (this.bossGroup.children.length > 0) {
      this.bossGroup.remove(this.bossGroup.children[this.bossGroup.children.length - 1]);
    }
    this.boss = null;
  }

  dispose() {
    this.clear();
    if (this.scene && this.bossGroup.parent === this.scene) {
      this.scene.remove(this.bossGroup);
    }
    this._unitBoxGeo.dispose();
    this._coreOctaGeo.dispose();
    this._coreIcoGeo.dispose();
    this._bodyPrismGeo.dispose();
    this._headGeo.dispose();
    this._limbGeo.dispose();
    this._pauldronGeo.dispose();
    this._hornGeo.dispose();
    this._shieldPlateGeo.dispose();
    this._shieldRimGeo.dispose();
    this._shockwaveGeo.dispose();
    this._parryRingGeo.dispose();
    this._gyroRingOuterGeo.dispose();
    this._gyroRingMidGeo.dispose();
    this._gyroRingInnerGeo.dispose();
    this._barrierShellGeo.dispose();
    this._pylonGeo.dispose();
    this._pylonCrystalGeo.dispose();
    this._beamGeo.dispose();
    this._tetherGeo.dispose();
    this._tetherCoreGeo.dispose();
    this._tetherPulseNodeGeo.dispose();
    this._pylonAuraRingGeo.dispose();
    this._pylonAuraInnerGeo.dispose();
    this._pylonCollarGeo.dispose();
    this._pylonMarkerGeo.dispose();
    this._pylonMarkerCoreGeo.dispose();

    this._crimsonGlowMat.dispose();
    this._cyanGlowMat.dispose();
    this._amberGlowMat.dispose();
    this._shockwaveMat.dispose();
    this._shockwaveTelegraphMat.dispose();
    this._laserBeamMat.dispose();
    this._laserTelegraphMat.dispose();
    this._tetherMat.dispose();
    this._tetherCoreMat.dispose();
    this._tetherPulseNodeMat.dispose();
    this._pylonAuraMat.dispose();
    this._pylonGoldGlowMat.dispose();
  }
}
