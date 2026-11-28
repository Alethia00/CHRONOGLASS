import * as THREE from 'three';
import { PALETTE } from '../config.js';
import { bus } from '../core/EventBus.js';

const MAX_SHARDS = 768;
const MAX_RIBBONS = 256;
const MAX_BEAMS = 24;
const FORWARD = new THREE.Vector3(0, 0, 1);
const UP = new THREE.Vector3(0, 1, 0);

function createCrystalShardGeometry() {
  // Sharp asymmetrical 6-face crystalline bipyramid splinter
  const top = [0.0, 0.20, 0.01];
  const bot = [0.01, -0.14, -0.02];
  const m0 = [-0.075, 0.02, 0.065];
  const m1 = [0.085, -0.01, 0.045];
  const m2 = [0.015, 0.03, -0.085];

  const positions = new Float32Array([
    // Upper crystal pyramid
    ...top, ...m0, ...m1,
    ...top, ...m1, ...m2,
    ...top, ...m2, ...m0,
    // Lower crystal pyramid
    ...bot, ...m1, ...m0,
    ...bot, ...m2, ...m1,
    ...bot, ...m0, ...m2,
  ]);
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geom.computeVertexNormals();
  return geom;
}

function createSlugGeometry() {
  // Elongated diamond projectile core oriented along +Z
  const geom = new THREE.OctahedronGeometry(0.065, 0);
  geom.scale(0.85, 0.85, 2.4);
  return geom;
}

function createRibbonGeometry() {
  // Crossed tapered ribbon planes extending backward along -Z from 0 to -1
  const positions = new Float32Array([
    // Horizontal fin
    -0.055, 0.0, 0.02,
    0.055, 0.0, 0.02,
    0.0, 0.0, -1.0,
    // Vertical fin
    0.0, -0.055, 0.02,
    0.0, 0.055, 0.02,
    0.0, 0.0, -1.0,
  ]);
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  return geom;
}

export class ShatterSystem {
  constructor(scene, materials, physics) {
    this.scene = scene;
    this.materials = materials;
    this.physics = physics;

    // Pre-allocated scratch objects (zero per-frame heap allocations)
    this._mat4 = new THREE.Matrix4();
    this._pos = new THREE.Vector3();
    this._quat = new THREE.Quaternion();
    this._scale = new THREE.Vector3();
    this._dir = new THREE.Vector3();
    this._axis = new THREE.Vector3();
    this._color = new THREE.Color();
    this._hotColor = new THREE.Color();
    this._baseColor = new THREE.Color();
    this._mid = new THREE.Vector3();
    this._delta = new THREE.Vector3();
    this._zeroScale = new THREE.Vector3(0, 0, 0);

    // 1. Pooled InstancedMesh of 768 sharp crystalline shards
    this._shardGeom = createCrystalShardGeometry();
    this._shardMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      emissive: 0x3b000d,
      emissiveIntensity: 0.34,
      roughness: 0.09,
      metalness: 0.16,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      reflectivity: 1.0,
      flatShading: true,
    });
    this.shardMesh = new THREE.InstancedMesh(this._shardGeom, this._shardMat, MAX_SHARDS);
    this.shardMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.shardMesh.frustumCulled = false;
    this.shardMesh.castShadow = false;
    this.shardMesh.receiveShadow = true;

    this._shards = new Array(MAX_SHARDS);
    this._shardCursor = 0;
    this._shardsDirty = false;
    this._mat4.compose(this._pos.set(0, -100, 0), this._quat.identity(), this._zeroScale);
    this._color.setHex(PALETTE.crimson);

    for (let i = 0; i < MAX_SHARDS; i++) {
      this._shards[i] = {
        active: false,
        sleeping: false,
        pos: { x: 0, y: -100, z: 0 },
        vel: { x: 0, y: 0, z: 0 },
        rotX: 0,
        rotY: 0,
        rotZ: 0,
        angX: 0,
        angY: 0,
        angZ: 0,
        euler: new THREE.Euler(),
        sx: 1,
        sy: 1,
        sz: 1,
        radius: 0.05,
        age: 0,
        hotDuration: 0.38,
        baseColor: new THREE.Color(PALETTE.crimson),
        hotColor: new THREE.Color(0xffb8a0),
      };
      this.shardMesh.setMatrixAt(i, this._mat4);
      this.shardMesh.setColorAt(i, this._color);
    }
    this.shardMesh.instanceMatrix.needsUpdate = true;
    if (this.shardMesh.instanceColor) {
      this.shardMesh.instanceColor.needsUpdate = true;
    }
    this.scene.add(this.shardMesh);

    // 2. Volumetric 3D Bullet Slugs & Trail Ribbons (up to 256)
    this._slugGeom = createSlugGeometry();
    this._slugMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      toneMapped: false,
    });
    this.slugMesh = new THREE.InstancedMesh(this._slugGeom, this._slugMat, MAX_RIBBONS);
    this.slugMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.slugMesh.frustumCulled = false;
    this.slugMesh.count = 0;

    this._ribbonGeom = createRibbonGeometry();
    this._ribbonMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
      toneMapped: false,
    });
    this.ribbonMesh = new THREE.InstancedMesh(this._ribbonGeom, this._ribbonMat, MAX_RIBBONS);
    this.ribbonMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.ribbonMesh.frustumCulled = false;
    this.ribbonMesh.count = 0;

    for (let i = 0; i < MAX_RIBBONS; i++) {
      this.slugMesh.setColorAt(i, this._color);
      this.ribbonMesh.setColorAt(i, this._color);
    }
    this.scene.add(this.slugMesh);
    this.scene.add(this.ribbonMesh);

    // 3. Pooled Railgun Energy Beams (outer sheath + bright core)
    this._beamOuterGeom = new THREE.CylinderGeometry(0.065, 0.065, 1, 8, 1, true);
    this._beamCoreGeom = new THREE.CylinderGeometry(0.022, 0.022, 1, 6, 1, true);
    this._beams = new Array(MAX_BEAMS);
    this._beamCursor = 0;

    for (let i = 0; i < MAX_BEAMS; i++) {
      const outerMat = new THREE.MeshBasicMaterial({
        color: PALETTE.cyan,
        transparent: true,
        opacity: 0.7,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
        toneMapped: false,
      });
      const coreMat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      });
      const outer = new THREE.Mesh(this._beamOuterGeom, outerMat);
      const core = new THREE.Mesh(this._beamCoreGeom, coreMat);
      outer.frustumCulled = false;
      core.frustumCulled = false;
      outer.visible = false;
      core.visible = false;
      this.scene.add(outer);
      this.scene.add(core);
      this._beams[i] = {
        active: false,
        age: 0,
        duration: 0.42,
        length: 1,
        outer,
        core,
        outerMat,
        coreMat,
      };
    }

    // EventBus subscriptions
    this._unsubShatter = bus.on('shatter:spawn', (opts) => {
      if (opts) this.spawnShatter(opts);
    });
    this._unsubBeam = bus.on('railgun:beam', (opts) => {
      if (opts && opts.start && opts.end) {
        this.spawnBeam(opts.start, opts.end, opts.color);
      }
    });
    this._unsubImpact = bus.on('bullet:impact', (opts) => {
      if (!opts || !opts.position) return;
      this.spawnShatter({
        position: opts.position,
        direction: opts.normal,
        count: 6,
        color: opts.isDeflected ? PALETTE.cyan : PALETTE.enemyBullet,
        speed: 5.5,
        scale: 0.45,
      });
    });
  }

  spawnShatter({
    position,
    direction,
    count = 32,
    color = PALETTE.crimson,
    speed = 8.0,
    scale = 1.0,
  } = {}) {
    if (!position) return;
    const px = position.x || 0;
    const py = position.y || 0;
    const pz = position.z || 0;

    // Normalize direction safely
    let dx = 0;
    let dy = 0.25;
    let dz = 0;
    if (direction) {
      const lx = direction.x || 0;
      const ly = direction.y || 0;
      const lz = direction.z || 0;
      const lenSq = lx * lx + ly * ly + lz * lz;
      if (lenSq > 1e-6) {
        const inv = 1 / Math.sqrt(lenSq);
        dx = lx * inv;
        dy = ly * inv;
        dz = lz * inv;
      }
    }

    this._baseColor.set(color);
    this._hotColor.copy(this._baseColor).lerp(this._color.setHex(0xfff0dd), 0.72);

    const shardCount = Math.max(1, Math.min(128, count | 0));
    for (let n = 0; n < shardCount; n++) {
      const idx = this._shardCursor;
      this._shardCursor = (this._shardCursor + 1) % MAX_SHARDS;
      const s = this._shards[idx];

      s.active = true;
      s.sleeping = false;
      s.age = 0;
      s.hotDuration = 0.28 + Math.random() * 0.22;

      s.pos.x = px + (Math.random() - 0.5) * 0.26 * scale;
      s.pos.y = py + (Math.random() - 0.5) * 0.34 * scale;
      s.pos.z = pz + (Math.random() - 0.5) * 0.26 * scale;

      const spread = 0.65 + Math.random() * 0.75;
      const spd = speed * (0.45 + Math.random() * 0.85);
      const rx = (Math.random() - 0.5) * 2.0;
      const ry = Math.random() * 1.35 + 0.15;
      const rz = (Math.random() - 0.5) * 2.0;

      s.vel.x = (dx * 0.85 + rx * spread) * spd;
      s.vel.y = (dy * 0.75 + ry * spread) * spd + 1.8;
      s.vel.z = (dz * 0.85 + rz * spread) * spd;

      s.rotX = Math.random() * Math.PI * 2;
      s.rotY = Math.random() * Math.PI * 2;
      s.rotZ = Math.random() * Math.PI * 2;
      s.angX = (Math.random() - 0.5) * 22;
      s.angY = (Math.random() - 0.5) * 22;
      s.angZ = (Math.random() - 0.5) * 22;

      const baseScale = scale * (0.55 + Math.random() * 0.95);
      s.sx = baseScale * (0.7 + Math.random() * 0.6);
      s.sy = baseScale * (0.85 + Math.random() * 0.9);
      s.sz = baseScale * (0.7 + Math.random() * 0.6);
      s.radius = 0.045 * baseScale;

      s.baseColor.copy(this._baseColor);
      s.hotColor.copy(this._hotColor);

      this._pos.set(s.pos.x, s.pos.y, s.pos.z);
      s.euler.set(s.rotX, s.rotY, s.rotZ);
      this._quat.setFromEuler(s.euler);
      this._scale.set(s.sx, s.sy, s.sz);
      this._mat4.compose(this._pos, this._quat, this._scale);
      this.shardMesh.setMatrixAt(idx, this._mat4);
      this.shardMesh.setColorAt(idx, s.hotColor);
    }

    this._shardsDirty = true;
    if (this.shardMesh.instanceColor) {
      this.shardMesh.instanceColor.needsUpdate = true;
    }
  }

  spawnBeam(start, end, color = PALETTE.cyan) {
    if (!start || !end) return;
    this._delta.set(
      (end.x || 0) - (start.x || 0),
      (end.y || 0) - (start.y || 0),
      (end.z || 0) - (start.z || 0)
    );
    const len = this._delta.length();
    if (len < 1e-4) return;

    this._dir.copy(this._delta).multiplyScalar(1 / len);

    const idx = this._beamCursor;
    this._beamCursor = (this._beamCursor + 1) % MAX_BEAMS;
    const b = this._beams[idx];

    b.active = true;
    b.age = 0;
    b.duration = 0.42;
    b.length = len;

    this._mid.set(
      ((start.x || 0) + (end.x || 0)) * 0.5,
      ((start.y || 0) + (end.y || 0)) * 0.5,
      ((start.z || 0) + (end.z || 0)) * 0.5
    );

    // CylinderGeometry is aligned along +Y
    if (this._dir.y < -0.9999) {
      this._quat.set(1, 0, 0, 0);
    } else {
      this._quat.setFromUnitVectors(UP, this._dir);
    }

    b.outerMat.color.set(color);
    b.outerMat.opacity = 0.78;
    b.coreMat.opacity = 1.0;

    b.outer.position.copy(this._mid);
    b.outer.quaternion.copy(this._quat);
    b.outer.scale.set(1, len, 1);
    b.outer.visible = true;

    b.core.position.copy(this._mid);
    b.core.quaternion.copy(this._quat);
    b.core.scale.set(1, len, 1);
    b.core.visible = true;
  }

  syncProjectiles(activeProjectiles) {
    if (!activeProjectiles || activeProjectiles.length === 0) {
      this.slugMesh.count = 0;
      this.ribbonMesh.count = 0;
      return;
    }

    const total = Math.min(activeProjectiles.length, MAX_RIBBONS);
    let rendered = 0;

    for (let i = 0; i < total; i++) {
      const p = activeProjectiles[i];
      if (!p) continue;
      const pos = p.pos || p.position;
      if (!pos) continue;

      const vel = p.vel || p.velocity || p.dir || p.direction;
      let vx = vel ? (vel.x || 0) : 0;
      let vy = vel ? (vel.y || 0) : 0;
      let vz = vel ? (vel.z || 0) : 1;
      const speedSq = vx * vx + vy * vy + vz * vz;
      let speed = 0;

      if (speedSq > 1e-8) {
        speed = Math.sqrt(speedSq);
        const inv = 1 / speed;
        this._dir.set(vx * inv, vy * inv, vz * inv);
      } else {
        this._dir.copy(FORWARD);
      }

      if (this._dir.z < -0.9999) {
        this._quat.set(0, 1, 0, 0);
      } else {
        this._quat.setFromUnitVectors(FORWARD, this._dir);
      }

      this._pos.set(pos.x || 0, pos.y || 0, pos.z || 0);
      const radiusScale = p.radius ? Math.max(0.7, Math.min(2.2, p.radius * 10)) : 1.0;

      // Determine trail length from velocity or fallback
      const trailLen = Math.max(0.55, Math.min(2.9, (p.vel || p.velocity ? speed * 0.055 : 1.1)));

      // Determine projectile color
      if (p.color !== undefined) {
        this._color.set(p.color);
      } else if (p.isThrown || p.kind === 'thrown' || p.weaponThrow) {
        this._color.setHex(PALETTE.gold);
      } else if (p.isDeflected || p.isPlayer || p.owner === 'player' || p.team === 'player') {
        this._color.setHex(PALETTE.cyan);
      } else {
        this._color.setHex(PALETTE.enemyBullet);
      }

      // Slug core
      this._scale.set(radiusScale, radiusScale, radiusScale);
      this._mat4.compose(this._pos, this._quat, this._scale);
      this.slugMesh.setMatrixAt(rendered, this._mat4);
      this.slugMesh.setColorAt(rendered, this._color);

      // Luminous trail ribbon
      this._scale.set(radiusScale * 1.15, radiusScale * 1.15, trailLen);
      this._mat4.compose(this._pos, this._quat, this._scale);
      this.ribbonMesh.setMatrixAt(rendered, this._mat4);
      this.ribbonMesh.setColorAt(rendered, this._color);

      rendered++;
    }

    this.slugMesh.count = rendered;
    this.ribbonMesh.count = rendered;
    if (rendered > 0) {
      this.slugMesh.instanceMatrix.needsUpdate = true;
      this.ribbonMesh.instanceMatrix.needsUpdate = true;
      if (this.slugMesh.instanceColor) this.slugMesh.instanceColor.needsUpdate = true;
      if (this.ribbonMesh.instanceColor) this.ribbonMesh.instanceColor.needsUpdate = true;
    }
  }

  update(gameDt, realDt, activeProjectiles = null) {
    const dt = Math.max(0, gameDt || 0);
    const beamDt = Math.max(dt, (realDt || 0) * 0.16);
    let anyShardMoved = this._shardsDirty;
    let colorDirty = false;

    if (dt > 0) {
      for (let i = 0; i < MAX_SHARDS; i++) {
        const s = this._shards[i];
        if (!s.active || s.sleeping) continue;

        s.age += dt;
        const bounced = this.physics
          ? this.physics.bounceParticle(s.pos, s.vel, s.radius, dt, 24.0, 0.42, 0.8)
          : false;

        if (!this.physics) {
          s.vel.y -= 24.0 * dt;
          s.pos.x += s.vel.x * dt;
          s.pos.y += s.vel.y * dt;
          s.pos.z += s.vel.z * dt;
          if (s.pos.y < s.radius) {
            s.pos.y = s.radius;
            s.vel.y = s.vel.y < -0.5 ? -s.vel.y * 0.42 : 0;
            s.vel.x *= 0.8;
            s.vel.z *= 0.8;
          }
        }

        if (bounced) {
          s.angX *= 0.72;
          s.angY *= 0.72;
          s.angZ *= 0.72;
        }

        s.rotX += s.angX * dt;
        s.rotY += s.angY * dt;
        s.rotZ += s.angZ * dt;

        // Hot emissive-to-ruby cooling
        if (s.age <= s.hotDuration) {
          const coolT = Math.min(1, s.age / s.hotDuration);
          this._color.copy(s.hotColor).lerp(s.baseColor, coolT);
          this.shardMesh.setColorAt(i, this._color);
          colorDirty = true;
        }

        // Sleep once settled cleanly on floor or ledge
        const speedSq = s.vel.x * s.vel.x + s.vel.y * s.vel.y + s.vel.z * s.vel.z;
        if (speedSq < 0.06 && Math.abs(s.vel.y) < 0.08 && s.age > 0.45) {
          s.sleeping = true;
          s.vel.x = 0;
          s.vel.y = 0;
          s.vel.z = 0;
          this._color.copy(s.baseColor);
          this.shardMesh.setColorAt(i, this._color);
          colorDirty = true;
        }

        this._pos.set(s.pos.x, s.pos.y, s.pos.z);
        s.euler.set(s.rotX, s.rotY, s.rotZ);
        this._quat.setFromEuler(s.euler);
        this._scale.set(s.sx, s.sy, s.sz);
        this._mat4.compose(this._pos, this._quat, this._scale);
        this.shardMesh.setMatrixAt(i, this._mat4);
        anyShardMoved = true;
      }
    }

    if (anyShardMoved) {
      this.shardMesh.instanceMatrix.needsUpdate = true;
      this._shardsDirty = false;
    }
    if (colorDirty && this.shardMesh.instanceColor) {
      this.shardMesh.instanceColor.needsUpdate = true;
    }

    // Fade pooled railgun beams
    if (beamDt > 0) {
      for (let i = 0; i < MAX_BEAMS; i++) {
        const b = this._beams[i];
        if (!b.active) continue;
        b.age += beamDt;
        const t = b.age / b.duration;
        if (t >= 1) {
          b.active = false;
          b.outer.visible = false;
          b.core.visible = false;
        } else {
          const fade = (1 - t) * (1 - t);
          const widthScale = 1 - t * 0.65;
          b.outerMat.opacity = 0.78 * fade;
          b.coreMat.opacity = fade;
          b.outer.scale.set(widthScale, b.length, widthScale);
          b.core.scale.set(widthScale, b.length, widthScale);
        }
      }
    }

    if (activeProjectiles !== null) {
      this.syncProjectiles(activeProjectiles);
    }
  }

  clear() {
    this._mat4.compose(this._pos.set(0, -100, 0), this._quat.identity(), this._zeroScale);
    for (let i = 0; i < MAX_SHARDS; i++) {
      const s = this._shards[i];
      s.active = false;
      s.sleeping = false;
      this.shardMesh.setMatrixAt(i, this._mat4);
    }
    this.shardMesh.instanceMatrix.needsUpdate = true;
    this._shardCursor = 0;
    this._shardsDirty = false;

    for (let i = 0; i < MAX_BEAMS; i++) {
      const b = this._beams[i];
      b.active = false;
      b.outer.visible = false;
      b.core.visible = false;
    }
    this._beamCursor = 0;

    this.slugMesh.count = 0;
    this.ribbonMesh.count = 0;
  }

  dispose() {
    if (this._unsubShatter) this._unsubShatter();
    if (this._unsubBeam) this._unsubBeam();
    if (this._unsubImpact) this._unsubImpact();

    this.scene.remove(this.shardMesh);
    this.scene.remove(this.slugMesh);
    this.scene.remove(this.ribbonMesh);
    this._shardGeom.dispose();
    this._shardMat.dispose();
    this._slugGeom.dispose();
    this._slugMat.dispose();
    this._ribbonGeom.dispose();
    this._ribbonMat.dispose();

    for (let i = 0; i < MAX_BEAMS; i++) {
      const b = this._beams[i];
      this.scene.remove(b.outer);
      this.scene.remove(b.core);
      b.outerMat.dispose();
      b.coreMat.dispose();
    }
    this._beamOuterGeom.dispose();
    this._beamCoreGeom.dispose();
  }
}
