import * as THREE from 'three';
import { PALETTE, PLAYER_CONFIG, WEAPONS } from '../config.js';
import { bus } from '../core/EventBus.js';
import { ObjectPool } from '../core/ObjectPool.js';

const WORLD_WEAPON_CAPACITY = 32;

const FALLBACK_SPECS = Object.freeze({
  SMG: Object.freeze({
    id: 'SMG',
    name: 'TWIN SMGS',
    maxAmmo: 24,
    fireCooldown: 0.075,
    range: 0,
    deflectRadius: 0,
    projectileSpeed: 40.0,
    pellets: 1,
    spread: 0.045,
    hitscan: false,
    maxRange: 75.0,
    piercesShield: false,
    damage: 1,
    stunOnly: false,
    throwDamage: 2,
    throwSpeed: 27.0,
    throwable: true,
    reticle: 'smg',
    fullAuto: true,
  }),
  GRENADE: Object.freeze({
    id: 'GRENADE',
    name: 'PRISM CHARGE',
    maxAmmo: 2,
    fireCooldown: 0.45,
    range: 0,
    deflectRadius: 0,
    projectileSpeed: 24.0,
    pellets: 12,
    spread: 0,
    hitscan: false,
    maxRange: 60.0,
    piercesShield: true,
    damage: 2,
    stunOnly: false,
    throwDamage: 3,
    throwSpeed: 25.0,
    throwable: true,
    reticle: 'grenade',
    isGrenade: true,
  }),
});

function getWeaponSpec(weaponId) {
  return WEAPONS[weaponId] || FALLBACK_SPECS[weaponId] || WEAPONS.FISTS;
}

function createBeaconTexture() {
  const w = 16;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createLinearGradient(0, h, 0, 0);
  grad.addColorStop(0.0, 'rgba(0, 240, 255, 0.0)');
  grad.addColorStop(0.12, 'rgba(0, 240, 255, 0.65)');
  grad.addColorStop(0.42, 'rgba(0, 240, 255, 0.24)');
  grad.addColorStop(0.82, 'rgba(255, 224, 130, 0.08)');
  grad.addColorStop(1.0, 'rgba(255, 224, 130, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export class WeaponSystem {
  constructor(
    scene,
    camera,
    input,
    physics,
    timeSystem,
    viewmodel,
    projectileSystem,
    materials
  ) {
    this.scene = scene;
    this.camera = camera;
    this.input = input;
    this.physics = physics;
    this.timeSystem = timeSystem;
    this.viewmodel = viewmodel;
    this.projectileSystem = projectileSystem;
    this.materials = materials || {};

    this.weaponId = 'FISTS';
    this.ammo = 0;
    this.maxAmmo = 0;
    this.cooldownTimer = 0;
    this._smgSide = 1;

    this.modifiers = {
      magnetHands: false,
      katanaWave: false,
      overclock: false,
      ricochet: false,
      katanaOnly: false,
      chainDeflect: false,
      akimboOverdrive: false,
      prismShrapnel: false,
    };

    this._catchTarget = null;
    this._pulseClock = 0;

    // Pre-allocated scratch vectors for zero-GC hot loops
    this._eyePos = new THREE.Vector3();
    this._fwd = new THREE.Vector3();
    this._up = new THREE.Vector3(0, 1, 0);
    this._right = new THREE.Vector3();
    this._camUp = new THREE.Vector3();
    this._muzzlePos = new THREE.Vector3();
    this._shotDir = new THREE.Vector3();
    this._throwVel = new THREE.Vector3();
    this._toWeapon = new THREE.Vector3();
    this._beamStart = new THREE.Vector3();
    this._beamEnd = new THREE.Vector3();
    this._eventOrigin = new THREE.Vector3();
    this._rayHit = {
      hit: false,
      distance: 0,
      point: { x: 0, y: 0, z: 0 },
      normal: { x: 0, y: 0, z: 0 },
      collider: null,
    };
    this._hudState = {
      weaponId: 'FISTS',
      weaponName: 'BARE HANDS',
      ammo: 0,
      maxAmmo: 0,
      reticle: 'fists',
      catchTargetWeaponId: null,
      catchTargetName: null,
      canThrow: false,
    };

    this._initWorldWeaponAssets();
    this._worldPool = new ObjectPool(() => this._createWorldWeaponRecord(), WORLD_WEAPON_CAPACITY);

    this.equip('FISTS', 0);
  }

  _initWorldWeaponAssets() {
    this._worldObsidianMat = new THREE.MeshStandardMaterial({
      color: 0x14171e,
      roughness: 0.28,
      metalness: 0.82,
      flatShading: true,
    });

    this._worldTitaniumMat =
      this.materials.brushedTitanium ||
      new THREE.MeshStandardMaterial({
        color: 0x6b7484,
        roughness: 0.28,
        metalness: 0.9,
        flatShading: true,
      });

    this._worldGoldMat = new THREE.MeshStandardMaterial({
      color: 0xc29e52,
      emissive: 0xc29e52,
      emissiveIntensity: 0.06,
      roughness: 0.25,
      metalness: 0.9,
      flatShading: true,
    });

    this._worldCyanMat = new THREE.MeshStandardMaterial({
      color: PALETTE.cyan,
      emissive: PALETTE.cyan,
      emissiveIntensity: 1.45,
      roughness: 0.14,
      metalness: 0.3,
    });

    this._worldCrimsonMat = new THREE.MeshPhysicalMaterial({
      color: PALETTE.crimson,
      emissive: PALETTE.crimson,
      emissiveIntensity: 0.85,
      roughness: 0.10,
      metalness: 0.18,
      clearcoat: 1.0,
      flatShading: true,
    });

    this._worldAmberMat = new THREE.MeshStandardMaterial({
      color: PALETTE.amber,
      emissive: PALETTE.amber,
      emissiveIntensity: 1.35,
      roughness: 0.2,
      metalness: 0.35,
    });

    this._outlineIdleMat = new THREE.MeshBasicMaterial({
      color: PALETTE.cyan,
      side: THREE.BackSide,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
      toneMapped: false,
    });

    this._outlineTargetMat = new THREE.MeshBasicMaterial({
      color: PALETTE.gold,
      side: THREE.BackSide,
      transparent: true,
      opacity: 0.96,
      depthWrite: false,
      toneMapped: false,
    });

    this._ringIdleMat = new THREE.MeshBasicMaterial({
      color: PALETTE.cyan,
      transparent: true,
      opacity: 0.56,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
      toneMapped: false,
    });

    this._ringTargetMat = new THREE.MeshBasicMaterial({
      color: PALETTE.gold,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
      toneMapped: false,
    });

    this._beaconTex = createBeaconTexture();
    this._beaconIdleMat = new THREE.MeshBasicMaterial({
      map: this._beaconTex,
      color: PALETTE.cyan,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
      toneMapped: false,
    });

    this._beaconTargetMat = new THREE.MeshBasicMaterial({
      map: this._beaconTex,
      color: PALETTE.gold,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
      toneMapped: false,
    });

    this._ringGeo = new THREE.RingGeometry(0.32, 0.39, 24);
    this._beaconGeo = new THREE.CylinderGeometry(0.06, 0.22, 1.65, 10, 1, true);
    this._beaconGeo.translate(0, 0.72, 0);
    this._geoBox1 = new THREE.BoxGeometry(1, 1, 1);
    this._geoCyl1 = new THREE.CylinderGeometry(0.5, 0.5, 1, 8);
    this._geoCyl1.rotateX(Math.PI * 0.5);
    this._geoOct1 = new THREE.OctahedronGeometry(1, 0);
    this._geoTorus1 = new THREE.TorusGeometry(0.125, 0.012, 6, 16);
  }

  _buildWorldSubMesh(kind, outlineMat = null) {
    const g = new THREE.Group();
    const isOutline = Boolean(outlineMat);
    const pad = isOutline ? 0.022 : 0;

    const addBox = (mat, sx, sy, sz, px, py, pz, rx = 0) => {
      const m = new THREE.Mesh(this._geoBox1, isOutline ? outlineMat : mat);
      m.scale.set(sx + pad, sy + pad, sz + pad);
      m.position.set(px, py, pz);
      if (rx !== 0) m.rotation.x = rx;
      g.add(m);
    };

    const addCyl = (mat, rx, ry, len, px, py, pz) => {
      const m = new THREE.Mesh(this._geoCyl1, isOutline ? outlineMat : mat);
      m.scale.set(rx + pad, ry + pad, len + pad);
      m.position.set(px, py, pz);
      g.add(m);
    };

    if (kind === 'KATANA') {
      addCyl(this._worldObsidianMat, 0.032, 0.042, 0.25, 0, 0, 0.28);
      addCyl(this._worldGoldMat, 0.072, 0.092, 0.012, 0, 0, 0.148);
      addBox(this._worldObsidianMat, 0.012, 0.026, 0.42, 0, 0.008, -0.07, 0.04);
      addBox(this._worldObsidianMat, 0.010, 0.022, 0.38, 0, 0.034, -0.46, 0.11);
      addBox(this._worldCyanMat, 0.006, 0.009, 0.42, 0, -0.006, -0.07, 0.04);
      addBox(this._worldCyanMat, 0.006, 0.008, 0.39, 0, 0.021, -0.46, 0.11);
    } else if (kind === 'PISTOL') {
      addBox(this._worldObsidianMat, 0.056, 0.050, 0.29, 0, 0.038, -0.02);
      addCyl(this._worldTitaniumMat, 0.024, 0.024, 0.08, 0, 0.038, -0.18);
      addBox(this._worldTitaniumMat, 0.046, 0.028, 0.25, 0, 0.002, -0.01);
      addBox(this._worldObsidianMat, 0.044, 0.138, 0.062, 0, -0.068, 0.082, 0.24);
      if (!isOutline) {
        addBox(this._worldCyanMat, 0.014, 0.006, 0.12, 0, 0.066, 0.01);
      }
    } else if (kind === 'SHOTGUN') {
      addBox(this._worldObsidianMat, 0.078, 0.084, 0.31, 0, 0.005, 0.10);
      addBox(this._worldObsidianMat, 0.058, 0.090, 0.17, 0, -0.048, 0.29, 0.26);
      addCyl(this._worldTitaniumMat, 0.038, 0.038, 0.48, 0, 0.028, -0.28);
      addCyl(this._worldObsidianMat, 0.032, 0.032, 0.43, 0, -0.010, -0.25);
      addBox(this._worldObsidianMat, 0.062, 0.048, 0.19, 0, -0.016, -0.21);
      if (!isOutline) {
        addBox(this._worldAmberMat, 0.036, 0.008, 0.064, 0, 0.050, 0.07);
      }
    } else if (kind === 'RAILGUN') {
      addBox(this._worldObsidianMat, 0.088, 0.096, 0.34, 0, 0, 0.12);
      addBox(this._worldTitaniumMat, 0.098, 0.056, 0.34, 0, 0.008, 0.04);
      addBox(this._worldObsidianMat, 0.022, 0.038, 0.56, -0.038, 0.016, -0.32);
      addBox(this._worldObsidianMat, 0.022, 0.038, 0.56, 0.038, 0.016, -0.32);
      addBox(this._worldGoldMat, 0.094, 0.012, 0.02, 0, 0.040, -0.22);
      addBox(this._worldGoldMat, 0.094, 0.012, 0.02, 0, 0.040, -0.44);
      if (!isOutline) {
        addBox(this._worldCyanMat, 0.010, 0.010, 0.52, 0, 0.016, -0.30);
      }
    } else if (kind === 'SMG') {
      // Paired Akimbo Twin SMGs side-by-side
      for (let side = -1; side <= 1; side += 2) {
        const ox = side * 0.078;
        addBox(this._worldObsidianMat, 0.052, 0.066, 0.28, ox, 0.02, -0.02);
        addBox(this._worldTitaniumMat, 0.044, 0.022, 0.24, ox, 0.055, -0.03);
        addCyl(this._worldTitaniumMat, 0.022, 0.022, 0.10, ox, 0.024, -0.20);
        addBox(this._worldObsidianMat, 0.036, 0.125, 0.048, ox, -0.065, 0.07, 0.22);
        addBox(this._worldObsidianMat, 0.028, 0.145, 0.036, ox, -0.080, -0.05, -0.14);
        if (!isOutline) {
          addBox(this._worldCyanMat, 0.008, 0.010, 0.19, ox + side * 0.026, 0.026, -0.02);
        }
      }
    } else if (kind === 'GRENADE') {
      // Faceted glowing cyan-crimson Prism Charge crystal + orbital ring
      const oct = new THREE.Mesh(this._geoOct1, isOutline ? outlineMat : this._worldCrimsonMat);
      oct.scale.set(0.095 + pad, 0.148 + pad, 0.095 + pad);
      g.add(oct);
      addBox(this._worldObsidianMat, 0.14, 0.022, 0.14, 0, 0, 0);
      if (!isOutline) {
        const ring = new THREE.Mesh(this._geoTorus1, this._worldCyanMat);
        ring.rotation.x = Math.PI * 0.36;
        g.add(ring);
      }
    }
    return g;
  }

  _setOutlineMaterial(outlineGroup, mat) {
    if (!outlineGroup) return;
    for (let i = 0; i < outlineGroup.children.length; i++) {
      outlineGroup.children[i].material = mat;
    }
  }

  _createWorldWeaponRecord() {
    const root = new THREE.Group();
    root.visible = false;

    const modelHolder = new THREE.Group();
    root.add(modelHolder);

    const subMeshes = {
      KATANA: this._buildWorldSubMesh('KATANA', null),
      PISTOL: this._buildWorldSubMesh('PISTOL', null),
      SHOTGUN: this._buildWorldSubMesh('SHOTGUN', null),
      RAILGUN: this._buildWorldSubMesh('RAILGUN', null),
      SMG: this._buildWorldSubMesh('SMG', null),
      GRENADE: this._buildWorldSubMesh('GRENADE', null),
    };
    const outlineMeshes = {
      KATANA: this._buildWorldSubMesh('KATANA', this._outlineIdleMat),
      PISTOL: this._buildWorldSubMesh('PISTOL', this._outlineIdleMat),
      SHOTGUN: this._buildWorldSubMesh('SHOTGUN', this._outlineIdleMat),
      RAILGUN: this._buildWorldSubMesh('RAILGUN', this._outlineIdleMat),
      SMG: this._buildWorldSubMesh('SMG', this._outlineIdleMat),
      GRENADE: this._buildWorldSubMesh('GRENADE', this._outlineIdleMat),
    };

    for (const key of Object.keys(subMeshes)) {
      subMeshes[key].visible = false;
      outlineMeshes[key].visible = false;
      modelHolder.add(subMeshes[key]);
      modelHolder.add(outlineMeshes[key]);
    }

    const highlightRing = new THREE.Mesh(this._ringGeo, this._ringIdleMat);
    highlightRing.visible = false;
    root.add(highlightRing);

    const beaconMesh = new THREE.Mesh(this._beaconGeo, this._beaconIdleMat);
    beaconMesh.visible = false;
    root.add(beaconMesh);

    this.scene.add(root);

    return {
      active: false,
      id: 'PISTOL',
      ammo: 0,
      maxAmmo: 0,
      pos: new THREE.Vector3(),
      prevPos: new THREE.Vector3(),
      vel: new THREE.Vector3(),
      rotVel: new THREE.Vector3(),
      isThrownByPlayer: false,
      spin: true,
      age: 0,
      isTargeted: false,
      _wasTargeted: false,
      mesh: root,
      modelHolder,
      subMeshes,
      outlineMeshes,
      highlightRing,
      beaconMesh,
    };
  }

  _getMaxAmmo(weaponId) {
    const spec = getWeaponSpec(weaponId);
    if (spec.maxAmmo <= 0) return 0;
    let mult = 1.0;
    if (this.modifiers.overclock) mult *= 1.5;
    if (weaponId === 'SMG' && this.modifiers.akimboOverdrive) mult *= 1.5;
    return Math.ceil(spec.maxAmmo * mult);
  }

  setModifiers(mods) {
    if (!mods) return;
    if ('magnetHands' in mods) this.modifiers.magnetHands = Boolean(mods.magnetHands);
    if ('katanaWave' in mods) this.modifiers.katanaWave = Boolean(mods.katanaWave);
    if ('overclock' in mods) this.modifiers.overclock = Boolean(mods.overclock);
    if ('ricochet' in mods) this.modifiers.ricochet = Boolean(mods.ricochet);
    if ('katanaOnly' in mods) this.modifiers.katanaOnly = Boolean(mods.katanaOnly);
    if ('chainDeflect' in mods) this.modifiers.chainDeflect = Boolean(mods.chainDeflect);
    if ('akimboOverdrive' in mods) this.modifiers.akimboOverdrive = Boolean(mods.akimboOverdrive);
    if ('prismShrapnel' in mods) this.modifiers.prismShrapnel = Boolean(mods.prismShrapnel);

    if (this.projectileSystem && typeof this.projectileSystem.setModifiers === 'function') {
      this.projectileSystem.setModifiers(this.modifiers);
    }

    if (this.modifiers.katanaOnly && this.weaponId !== 'KATANA') {
      this.equip('KATANA', 0);
    }
  }

  reloadHeldWeapon() {
    const spec = getWeaponSpec(this.weaponId);
    if (!spec || spec.maxAmmo <= 0) return false;
    this.maxAmmo = this._getMaxAmmo(this.weaponId);
    this.ammo = this.maxAmmo;
    if (this.viewmodel) {
      this.viewmodel.updateAmmoPips(this.weaponId, this.ammo, this.maxAmmo);
    }
    bus.emit('weapon:changed', {
      weaponId: this.weaponId,
      ammo: this.ammo,
      maxAmmo: this.maxAmmo,
    });
    return true;
  }

  spawnWorldWeapon({
    weaponId,
    ammo,
    position,
    velocity,
    isThrownByPlayer = false,
    spin = true,
  }) {
    const spec = getWeaponSpec(weaponId);
    if (!spec || weaponId === 'FISTS') return null;

    let w = this._worldPool.acquire();
    if (!w) {
      const active = this._worldPool.active;
      let victim = active[0];
      for (let i = 0; i < active.length; i++) {
        if (!active[i].isTargeted) {
          victim = active[i];
          break;
        }
      }
      if (victim) {
        this._releaseWorldWeapon(victim);
        w = this._worldPool.acquire();
      }
      if (!w) return null;
    }

    const maxAmmo = this._getMaxAmmo(weaponId);
    let resolvedAmmo = 0;
    if (spec.maxAmmo > 0) {
      if (ammo === null || ammo === undefined) {
        resolvedAmmo = maxAmmo;
      } else {
        resolvedAmmo = Math.max(0, Math.min(maxAmmo, ammo));
      }
    }

    w.active = true;
    w.id = weaponId;
    w.maxAmmo = maxAmmo;
    w.ammo = resolvedAmmo;
    w.pos.set(position.x || 0, position.y || 0, position.z || 0);
    w.prevPos.copy(w.pos);

    if (velocity) {
      w.vel.set(velocity.x || 0, velocity.y || 0, velocity.z || 0);
    } else {
      w.vel.set(0, 0, 0);
    }

    w.isThrownByPlayer = Boolean(isThrownByPlayer);
    w.spin = Boolean(spin);
    w.age = 0;
    w.isTargeted = false;
    w._wasTargeted = false;

    if (w.spin) {
      w.rotVel.set(
        isThrownByPlayer ? 14.0 : 2.5,
        isThrownByPlayer ? 8.5 : 3.2,
        isThrownByPlayer ? 4.0 : 1.5
      );
    } else {
      w.rotVel.set(0, 1.4, 0);
    }

    const showCatchable = !w.isThrownByPlayer;
    for (const key of Object.keys(w.subMeshes)) {
      const match = key === weaponId;
      w.subMeshes[key].visible = match;
      w.outlineMeshes[key].visible = match && showCatchable;
      if (match) {
        this._setOutlineMaterial(w.outlineMeshes[key], this._outlineIdleMat);
      }
    }
    w.modelHolder.rotation.set(0, 0, 0);
    w.highlightRing.material = this._ringIdleMat;
    w.highlightRing.visible = showCatchable;
    w.beaconMesh.material = this._beaconIdleMat;
    w.beaconMesh.visible = showCatchable;
    w.mesh.position.copy(w.pos);
    w.mesh.visible = true;

    return w;
  }

  _releaseWorldWeapon(w) {
    if (!w) return;
    w.active = false;
    w.isTargeted = false;
    w._wasTargeted = false;
    w.mesh.visible = false;
    w.highlightRing.visible = false;
    w.beaconMesh.visible = false;
    if (this._catchTarget === w) {
      this._catchTarget = null;
    }
    this._worldPool.release(w);
  }

  equip(weaponId, ammo = null) {
    const resolvedId = this.modifiers.katanaOnly ? 'KATANA' : weaponId;
    const spec = getWeaponSpec(resolvedId);
    const maxAmmo = this._getMaxAmmo(spec.id);

    this.weaponId = spec.id;
    this.maxAmmo = maxAmmo;

    if (spec.maxAmmo > 0) {
      if (ammo === null || ammo === undefined) {
        this.ammo = maxAmmo;
      } else if (
        (this.modifiers.overclock || (spec.id === 'SMG' && this.modifiers.akimboOverdrive)) &&
        ammo >= spec.maxAmmo
      ) {
        this.ammo = maxAmmo;
      } else {
        this.ammo = Math.max(0, Math.min(maxAmmo, ammo));
      }
    } else {
      this.ammo = 0;
    }

    this.cooldownTimer = 0.05;
    if (this.viewmodel) {
      this.viewmodel.setWeapon(this.weaponId, this.ammo, this.maxAmmo);
    }
    bus.emit('weapon:changed', {
      weaponId: this.weaponId,
      ammo: this.ammo,
      maxAmmo: this.maxAmmo,
    });
  }

  _launchPrismCharge(spec, launchSpeed) {
    this._muzzlePos.copy(this._eyePos).addScaledVector(this._fwd, 0.55);
    this._shotDir.copy(this._fwd);
    this._shotDir.y += 0.16;
    const lenSq = this._shotDir.lengthSq();
    if (lenSq > 1e-8) {
      this._shotDir.multiplyScalar(1 / Math.sqrt(lenSq));
    } else {
      this._shotDir.copy(this._fwd);
    }

    const shrapnelCount = this.modifiers.prismShrapnel ? 16 : (spec.pellets || 12);
    if (typeof this.projectileSystem.spawnGrenade === 'function') {
      this.projectileSystem.spawnGrenade({
        origin: this._muzzlePos,
        dir: this._shotDir,
        speed: launchSpeed || spec.projectileSpeed || 24.0,
        isPlayerOwned: true,
        damage: spec.damage || 2,
        shrapnelCount,
        maxAge: 0.85,
        bounces: 1,
        color: PALETTE.cyan,
      });
    } else {
      this.projectileSystem.spawnBullet({
        origin: this._muzzlePos,
        dir: this._shotDir,
        speed: launchSpeed || spec.projectileSpeed || 24.0,
        isPlayerOwned: true,
        isDeflected: false,
        isGrenade: true,
        damage: spec.damage || 2,
        radius: 0.19,
        bounces: 1,
        color: PALETTE.cyan,
        maxAge: 0.85,
        piercesShield: true,
        shrapnelCount,
      });
    }
  }

  getCatchTarget() {
    this._eyePos.copy(this.camera.position);
    this.camera.getWorldDirection(this._fwd);
    const fwdLenSq = this._fwd.lengthSq();
    if (fwdLenSq > 1e-8) {
      this._fwd.multiplyScalar(1 / Math.sqrt(fwdLenSq));
    } else {
      this._fwd.set(0, 0, -1);
    }

    const maxRange = PLAYER_CONFIG.catchRange * (this.modifiers.magnetHands ? 2.0 : 1.0);
    const maxRangeSq = maxRange * maxRange;
    const minCos = this.modifiers.magnetHands ? 0.78 : PLAYER_CONFIG.catchConeCos;

    let best = null;
    let bestScore = -Infinity;
    const active = this._worldPool.active;

    for (let i = 0; i < active.length; i++) {
      const w = active[i];
      if (!w.active) continue;
      if (this.modifiers.katanaOnly && w.id !== 'KATANA') continue;
      if (w.isThrownByPlayer && w.age < 0.14) continue;

      this._toWeapon.subVectors(w.pos, this._eyePos);
      const distSq = this._toWeapon.lengthSq();
      if (distSq > maxRangeSq) continue;

      let cos = 1.0;
      if (distSq > 1e-4) {
        const dist = Math.sqrt(distSq);
        cos =
          (this._toWeapon.x * this._fwd.x +
            this._toWeapon.y * this._fwd.y +
            this._toWeapon.z * this._fwd.z) /
          dist;
        if (cos < minCos) continue;
      }

      if (distSq > 0.64 && !this.physics.hasLineOfSight(this._eyePos, w.pos)) {
        continue;
      }

      const dist = Math.sqrt(distSq);
      const score = cos * 2.0 - (dist / maxRange) * 0.45;
      if (score > bestScore) {
        bestScore = score;
        best = w;
      }
    }

    return best;
  }

  update(realDt, gameDt, enemyManager, playerController) {
    const rDt = Math.max(0, realDt || 0);
    const gDt = Math.max(0, gameDt || 0);
    this._pulseClock += rDt;

    if (this.cooldownTimer > 0 && gDt > 0) {
      this.cooldownTimer = Math.max(0, this.cooldownTimer - gDt);
    }

    // 1. Update world weapon physics & thrown weapon collisions
    const active = this._worldPool.active;
    for (let i = active.length - 1; i >= 0; i--) {
      const w = active[i];
      if (!w.active) {
        this._worldPool.release(w);
        continue;
      }

      w.age += gDt;
      w.prevPos.copy(w.pos);

      if (gDt > 0) {
        const speedSq = w.vel.lengthSq();
        if (speedSq > 0.01 || w.pos.y > 0.35) {
          const bounced = this.physics.bounceParticle(
            w.pos,
            w.vel,
            0.22,
            gDt,
            22.0,
            0.38,
            0.78
          );

          if (
            w.isThrownByPlayer &&
            enemyManager &&
            typeof enemyManager.checkThrownWeaponHit === 'function'
          ) {
            const hitEnemy = enemyManager.checkThrownWeaponHit(w.prevPos, w.pos, w);
            if (hitEnemy) {
              w.vel.multiplyScalar(-0.32);
              w.vel.y = Math.max(w.vel.y, 4.2);
              w.isThrownByPlayer = false;
            }
          }

          if (bounced && w.isThrownByPlayer) {
            w.isThrownByPlayer = false;
          }

          w.modelHolder.rotation.x += w.rotVel.x * gDt;
          w.modelHolder.rotation.y += w.rotVel.y * gDt;
          w.modelHolder.rotation.z += w.rotVel.z * gDt;
        } else {
          w.modelHolder.rotation.x *= Math.exp(-8 * gDt);
          w.modelHolder.rotation.z *= Math.exp(-8 * gDt);
          w.modelHolder.rotation.y += 1.6 * gDt;
        }
      }

      w.mesh.position.copy(w.pos);
    }

    if (playerController && playerController.isDead) {
      this._catchTarget = null;
      return;
    }

    // 2. Catch Target detection & always-visible glowing outline / ring / light beacon animation
    const catchTarget = this.getCatchTarget();
    this._catchTarget = catchTarget;

    for (let i = 0; i < active.length; i++) {
      const w = active[i];
      w.isTargeted = w === catchTarget;

      const showBeacon = !w.isThrownByPlayer;
      const activeOutline = w.outlineMeshes[w.id];
      if (activeOutline) {
        activeOutline.visible = showBeacon;
      }

      if (w.isTargeted !== w._wasTargeted) {
        w._wasTargeted = w.isTargeted;
        if (activeOutline) {
          this._setOutlineMaterial(
            activeOutline,
            w.isTargeted ? this._outlineTargetMat : this._outlineIdleMat
          );
        }
        w.highlightRing.material = w.isTargeted ? this._ringTargetMat : this._ringIdleMat;
        w.beaconMesh.material = w.isTargeted ? this._beaconTargetMat : this._beaconIdleMat;
      }

      w.highlightRing.visible = showBeacon;
      w.beaconMesh.visible = showBeacon;

      if (showBeacon) {
        const phase = this._pulseClock + i * 0.7;
        if (w.isTargeted) {
          w.highlightRing.quaternion.copy(this.camera.quaternion);
          const pulse = 1.15 + Math.sin(this._pulseClock * 12.0) * 0.16;
          w.highlightRing.scale.set(pulse, pulse, pulse);
          const bPulse = 1.15 + Math.sin(this._pulseClock * 10.0) * 0.15;
          w.beaconMesh.scale.set(1.25, bPulse * 1.18, 1.25);
        } else {
          w.highlightRing.quaternion.copy(this.camera.quaternion);
          const idlePulse = 0.86 + Math.sin(phase * 3.6) * 0.08;
          w.highlightRing.scale.set(idlePulse, idlePulse, idlePulse);
          const bIdle = 0.88 + Math.sin(phase * 3.0) * 0.10;
          w.beaconMesh.scale.set(0.88, bIdle, 0.88);
        }
      }
    }

    // Derive eye position & forward vector
    if (playerController) {
      playerController.getEyePosition(this._eyePos);
      playerController.getForwardDir(this._fwd);
    } else {
      this._eyePos.copy(this.camera.position);
      this.camera.getWorldDirection(this._fwd);
    }

    const fwdLenSq = this._fwd.lengthSq();
    if (fwdLenSq > 1e-8) {
      this._fwd.multiplyScalar(1 / Math.sqrt(fwdLenSq));
    } else {
      this._fwd.set(0, 0, -1);
    }

    const currentSpec = getWeaponSpec(this.weaponId);

    // 3. Throw / Catch action
    const emptyFireCatch =
      this.input.firePressed &&
      catchTarget &&
      (this.weaponId === 'FISTS' || (currentSpec.maxAmmo > 0 && this.ammo === 0));

    if (this.input.throwCatchPressed || emptyFireCatch) {
      if (catchTarget) {
        const caughtId = catchTarget.id;
        const caughtAmmo = catchTarget.ammo;
        const midAir = Boolean(catchTarget.pos.y > 0.65 || catchTarget.vel.lengthSq() > 0.25);
        this._releaseWorldWeapon(catchTarget);

        this.equip(caughtId, caughtAmmo);
        if (this.viewmodel) this.viewmodel.triggerCatchAnim();
        bus.emit('weapon:catch', { weaponId: caughtId, ammo: this.ammo, midAir });
        bus.emit('hitstop:trigger', { duration: 0.018 });
        this.timeSystem.pulseAction();
        return;
      } else if (this.input.throwCatchPressed && currentSpec.throwable) {
        const thrownId = this.weaponId;
        const thrownAmmo = this.ammo;

        // Throwing a loaded Prism Charge lobs a live detonating prism projectile!
        if (thrownId === 'GRENADE' && thrownAmmo > 0) {
          this.ammo--;
          this.cooldownTimer = currentSpec.fireCooldown || 0.45;
          this._launchPrismCharge(currentSpec, currentSpec.throwSpeed || 25.0);
          if (this.viewmodel) {
            this.viewmodel.triggerThrowAnim();
            this.viewmodel.updateAmmoPips(this.weaponId, this.ammo, this.maxAmmo);
          }
          bus.emit('weapon:throw', { weaponId: thrownId });
          this.timeSystem.pulseAction();
          if (this.ammo <= 0) {
            this.equip('FISTS', 0);
          }
          return;
        }

        this._muzzlePos.copy(this._eyePos).addScaledVector(this._fwd, 0.55);
        this._throwVel.copy(this._fwd).multiplyScalar(currentSpec.throwSpeed);
        this._throwVel.y += 1.4;

        this.spawnWorldWeapon({
          weaponId: thrownId,
          ammo: thrownAmmo,
          position: this._muzzlePos,
          velocity: this._throwVel,
          isThrownByPlayer: true,
          spin: true,
        });

        if (this.viewmodel) this.viewmodel.triggerThrowAnim();
        this.equip('FISTS', 0);
        bus.emit('weapon:throw', { weaponId: thrownId });
        this.timeSystem.pulseAction();
        return;
      }
    }

    // 4. Attack / Fire (supports full-auto for SMG!)
    const spec = currentSpec;
    const wantsFire = spec.fullAuto
      ? Boolean(this.input.fireHeld || this.input.firePressed)
      : Boolean(this.input.firePressed);

    if (!wantsFire || this.cooldownTimer > 0) return;

    if (this.weaponId === 'FISTS') {
      this.cooldownTimer = spec.fireCooldown;
      if (this.viewmodel) this.viewmodel.triggerSwingAnim();

      const hitCount =
        enemyManager && typeof enemyManager.checkMeleeHit === 'function'
          ? enemyManager.checkMeleeHit(
              this._eyePos,
              this._fwd,
              spec.range,
              spec.damage,
              spec.stunOnly,
              spec.piercesShield
            )
          : 0;

      bus.emit('weapon:swing', { weaponId: 'FISTS', hitCount: hitCount || 0 });
      this.timeSystem.pulseAction();
      return;
    }

    if (this.weaponId === 'KATANA') {
      this.cooldownTimer = spec.fireCooldown;
      if (this.viewmodel) this.viewmodel.triggerSwingAnim();

      const hitCount =
        enemyManager && typeof enemyManager.checkMeleeHit === 'function'
          ? enemyManager.checkMeleeHit(
              this._eyePos,
              this._fwd,
              spec.range,
              spec.damage,
              spec.stunOnly,
              spec.piercesShield
            )
          : 0;

      const deflected = this.projectileSystem.deflectInCone(
        this._eyePos,
        this._fwd,
        spec.deflectRadius || 3.2,
        0.35,
        this.modifiers.chainDeflect
      );

      bus.emit('weapon:swing', { weaponId: 'KATANA', hitCount: hitCount || 0 });

      if (deflected > 0) {
        if (this.viewmodel) this.viewmodel.triggerDeflectAnim();
        this._eventOrigin.copy(this._eyePos);
        bus.emit('bullet:deflect', { count: deflected, origin: this._eventOrigin });
        bus.emit('hitstop:trigger', { duration: 0.036 });
        bus.emit('postfx:pulse', { type: 'deflect', intensity: 1 });
      }

      if (this.modifiers.katanaWave) {
        this._muzzlePos.copy(this._eyePos).addScaledVector(this._fwd, 0.65);
        this.projectileSystem.spawnBullet({
          origin: this._muzzlePos,
          dir: this._fwd,
          speed: 32.0,
          isPlayerOwned: true,
          isDeflected: true,
          damage: 2,
          radius: 0.52,
          bounces: 0,
          color: PALETTE.cyan,
          maxAge: 0.28,
          pierce: true,
        });
      }

      this.timeSystem.pulseAction();
      return;
    }

    // Firearms & Prism Charge (PISTOL, SHOTGUN, RAILGUN, SMG, GRENADE)
    if (this.ammo <= 0) {
      if (this.input.firePressed) {
        this.cooldownTimer = 0.14;
        bus.emit('weapon:empty', { weaponId: this.weaponId });
      }
      return;
    }

    this.ammo--;
    if (this.weaponId === 'SMG') {
      this._smgSide *= -1;
      const baseCd = spec.fireCooldown || 0.075;
      this.cooldownTimer = this.modifiers.akimboOverdrive ? baseCd / 1.5 : baseCd;
    } else {
      this.cooldownTimer = spec.fireCooldown;
    }

    if (this.viewmodel) {
      this.viewmodel.updateAmmoPips(this.weaponId, this.ammo, this.maxAmmo);
      this.viewmodel.triggerFireAnim(this.weaponId, this.weaponId === 'SMG' ? this._smgSide : 0);
    }

    this._muzzlePos.copy(this._eyePos).addScaledVector(this._fwd, 0.48);
    this._eventOrigin.copy(this._muzzlePos);

    if (this.weaponId === 'GRENADE') {
      this._launchPrismCharge(spec, spec.projectileSpeed || 24.0);
    } else if (this.weaponId === 'RAILGUN') {
      const hit = this.physics.raycastWorld(
        this._eyePos,
        this._fwd,
        spec.maxRange,
        this._rayHit
      );
      if (hit.hit) {
        this._beamEnd.set(hit.point.x, hit.point.y, hit.point.z);
      } else {
        this._beamEnd.copy(this._eyePos).addScaledVector(this._fwd, spec.maxRange);
      }

      if (enemyManager && typeof enemyManager.checkRailgunBeam === 'function') {
        enemyManager.checkRailgunBeam(this._eyePos, this._beamEnd, spec.damage);
      }

      this._beamStart.copy(this._muzzlePos);
      bus.emit('railgun:beam', {
        start: this._beamStart,
        end: this._beamEnd,
        color: PALETTE.cyan,
      });
    } else if (this.weaponId === 'SHOTGUN') {
      const bounces = this.modifiers.ricochet ? 1 : 0;
      this.projectileSystem.spawnShotgunBlast({
        origin: this._muzzlePos,
        dir: this._fwd,
        pellets: spec.pellets,
        spread: spec.spread,
        speed: spec.projectileSpeed,
        isPlayerOwned: true,
        damage: spec.damage,
        bounces,
        color: PALETTE.gold,
      });
    } else if (this.weaponId === 'SMG') {
      const bounces = this.modifiers.ricochet ? 1 : 0;
      if (Math.abs(this._fwd.y) < 0.92) {
        this._camUp.set(0, 1, 0);
      } else {
        this._camUp.set(1, 0, 0);
      }
      this._right.crossVectors(this._fwd, this._camUp).normalize();
      this._camUp.crossVectors(this._right, this._fwd).normalize();

      // Alternating left/right akimbo muzzle origin
      this._muzzlePos
        .copy(this._eyePos)
        .addScaledVector(this._fwd, 0.50)
        .addScaledVector(this._right, this._smgSide * 0.16)
        .addScaledVector(this._camUp, -0.06);
      this._eventOrigin.copy(this._muzzlePos);

      this._shotDir
        .copy(this._fwd)
        .addScaledVector(this._right, (Math.random() - 0.5) * spec.spread)
        .addScaledVector(this._camUp, (Math.random() - 0.5) * spec.spread);
      const sLenSq = this._shotDir.lengthSq();
      if (sLenSq > 1e-8) {
        this._shotDir.multiplyScalar(1 / Math.sqrt(sLenSq));
      } else {
        this._shotDir.copy(this._fwd);
      }

      this.projectileSystem.spawnBullet({
        origin: this._muzzlePos,
        dir: this._shotDir,
        speed: spec.projectileSpeed || 40.0,
        isPlayerOwned: true,
        isDeflected: false,
        damage: spec.damage || 1,
        radius: 0.095,
        bounces,
        color: PALETTE.cyan,
        maxAge: 3.0,
      });
    } else {
      // PISTOL
      const bounces = this.modifiers.ricochet ? 1 : 0;
      if (Math.abs(this._fwd.y) < 0.92) {
        this._camUp.set(0, 1, 0);
      } else {
        this._camUp.set(1, 0, 0);
      }
      this._right.crossVectors(this._fwd, this._camUp).normalize();
      this._camUp.crossVectors(this._right, this._fwd).normalize();

      this._shotDir
        .copy(this._fwd)
        .addScaledVector(this._right, (Math.random() - 0.5) * spec.spread)
        .addScaledVector(this._camUp, (Math.random() - 0.5) * spec.spread);
      const sLenSq = this._shotDir.lengthSq();
      if (sLenSq > 1e-8) {
        this._shotDir.multiplyScalar(1 / Math.sqrt(sLenSq));
      } else {
        this._shotDir.copy(this._fwd);
      }

      this.projectileSystem.spawnBullet({
        origin: this._muzzlePos,
        dir: this._shotDir,
        speed: spec.projectileSpeed,
        isPlayerOwned: true,
        isDeflected: false,
        damage: spec.damage,
        radius: 0.11,
        bounces,
        color: PALETTE.gold,
      });
    }

    bus.emit('weapon:fire', {
      weaponId: this.weaponId,
      ammo: this.ammo,
      maxAmmo: this.maxAmmo,
      origin: this._eventOrigin,
    });
    this.timeSystem.pulseAction();

    if (this.ammo === 0) {
      bus.emit('weapon:empty', { weaponId: this.weaponId });
    }
  }

  getHUDState() {
    const spec = getWeaponSpec(this.weaponId);
    const catchId = this._catchTarget ? this._catchTarget.id : null;
    const catchSpec = catchId ? getWeaponSpec(catchId) : null;
    const s = this._hudState;
    s.weaponId = this.weaponId;
    s.weaponName = spec.name;
    s.ammo = this.ammo;
    s.maxAmmo = this.maxAmmo;
    s.reticle = spec.reticle;
    s.catchTargetWeaponId = catchId;
    s.catchTargetName = catchSpec ? catchSpec.name : null;
    s.canThrow = Boolean(spec.throwable);
    return s;
  }

  getWorldWeapons() {
    return this._worldPool.active;
  }

  clear() {
    const active = this._worldPool.active;
    for (let i = 0; i < active.length; i++) {
      const w = active[i];
      w.active = false;
      w.isTargeted = false;
      w._wasTargeted = false;
      w.mesh.visible = false;
      w.highlightRing.visible = false;
      w.beaconMesh.visible = false;
    }
    this._worldPool.releaseAll();
    this._catchTarget = null;
    this.equip('FISTS', 0);
  }
}
