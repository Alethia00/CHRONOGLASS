import * as THREE from 'three';
import { PALETTE } from '../config.js';
import { bus } from '../core/EventBus.js';
import { ObjectPool } from '../core/ObjectPool.js';

const POOL_CAPACITY = 256;
const GRENADE_GRAVITY = 18.0;
const GRENADE_MAX_AGE = 0.85;
const CHAIN_DEFLECT_RANGE_SQ = 18.0 * 18.0;

export class ProjectileSystem {
  constructor(scene, physics, materials) {
    this.scene = scene;
    this.physics = physics;
    this.materials = materials;

    this.modifiers = {
      chainDeflect: false,
      prismShrapnel: false,
      ricochet: false,
    };

    this.pool = new ObjectPool(
      () => ({
        active: false,
        isPlayerOwned: false,
        isDeflected: false,
        isGrenade: false,
        gravity: 0,
        shrapnelCount: 12,
        chainLeft: 0,
        piercesShield: false,
        pos: new THREE.Vector3(),
        prevPos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        radius: 0.11,
        damage: 1,
        bouncesLeft: 0,
        age: 0,
        maxAge: 4.5,
        color: PALETTE.enemyBullet,
        pierce: false,
        _ricochetApplied: false,
        _chainApplied: false,
        _hitIds: new Set(),
      }),
      POOL_CAPACITY
    );

    // Pre-allocated scratch math objects (zero hot-loop GC)
    this._dir = new THREE.Vector3();
    this._right = new THREE.Vector3();
    this._up = new THREE.Vector3();
    this._pelletDir = new THREE.Vector3();
    this._seg = new THREE.Vector3();
    this._segDir = new THREE.Vector3();
    this._endPos = new THREE.Vector3();
    this._toProj = new THREE.Vector3();
    this._fwd = new THREE.Vector3();
    this._aimTarget = new THREE.Vector3();
    this._deflectDir = new THREE.Vector3();
    this._detonatePos = new THREE.Vector3();
    this._ringDir = new THREE.Vector3();
    this._chainDir = new THREE.Vector3();
    this._chainTargetPos = new THREE.Vector3();
    this._lastEnemyManager = null;
    this._hitPoint = { x: 0, y: 0, z: 0 };
    this._rayHit = {
      hit: false,
      distance: 0,
      point: { x: 0, y: 0, z: 0 },
      normal: { x: 0, y: 0, z: 0 },
      collider: null,
    };

    // Pre-allocated event payload vectors
    this._impactPos = new THREE.Vector3();
    this._impactNormal = new THREE.Vector3();
    this._shatterDir = new THREE.Vector3();
    this._upVec = new THREE.Vector3(0, 1, 0);
  }

  setModifiers(mods) {
    if (!mods) return;
    if ('chainDeflect' in mods) this.modifiers.chainDeflect = Boolean(mods.chainDeflect);
    if ('prismShrapnel' in mods) this.modifiers.prismShrapnel = Boolean(mods.prismShrapnel);
    if ('ricochet' in mods) this.modifiers.ricochet = Boolean(mods.ricochet);
  }

  spawnBullet({
    origin,
    dir,
    speed,
    isPlayerOwned = false,
    isDeflected = false,
    isGrenade = false,
    gravity,
    shrapnelCount = 12,
    chainLeft = 0,
    damage = 1,
    radius,
    bounces = 0,
    color,
    maxAge,
    pierce = false,
    piercesShield = false,
  }) {
    const p = this.pool.acquire();
    if (!p) return null;

    this._dir.set(dir.x || 0, dir.y || 0, dir.z || 0);
    const lenSq = this._dir.lengthSq();
    if (lenSq > 1e-8) {
      this._dir.multiplyScalar(1 / Math.sqrt(lenSq));
    } else {
      this._dir.set(0, 0, -1);
    }

    const grenade = Boolean(isGrenade);
    p.active = true;
    p.isPlayerOwned = Boolean(isPlayerOwned);
    p.isDeflected = Boolean(isDeflected);
    p.isGrenade = grenade;
    p.gravity = gravity !== undefined ? gravity : (grenade ? GRENADE_GRAVITY : 0);
    p.shrapnelCount = shrapnelCount || (this.modifiers.prismShrapnel ? 16 : 12);
    p.chainLeft = chainLeft || 0;
    p.piercesShield = Boolean(piercesShield || grenade);
    p.pos.set(origin.x || 0, origin.y || 0, origin.z || 0);
    p.prevPos.copy(p.pos);
    p.vel.copy(this._dir).multiplyScalar(speed || (grenade ? 24.0 : 28.0));
    p.radius = radius !== undefined ? radius : (grenade ? 0.19 : 0.11);
    p.damage = damage;
    p.bouncesLeft = bounces || 0;
    p.age = 0;
    p.maxAge = maxAge !== undefined ? maxAge : (grenade ? GRENADE_MAX_AGE : 4.5);
    p.pierce = Boolean(pierce);
    p._ricochetApplied = bounces > 0;
    p._chainApplied = p.chainLeft > 0;
    p._hitIds.clear();
    p.color =
      color !== undefined
        ? color
        : grenade
          ? PALETTE.cyan
          : p.isDeflected
            ? PALETTE.cyan
            : p.isPlayerOwned
              ? PALETTE.gold
              : PALETTE.enemyBullet;

    return p;
  }

  spawnGrenade({
    origin,
    dir,
    speed = 24.0,
    isPlayerOwned = true,
    damage = 2,
    shrapnelCount,
    maxAge = GRENADE_MAX_AGE,
    bounces = 1,
    color = PALETTE.cyan,
  }) {
    return this.spawnBullet({
      origin,
      dir,
      speed,
      isPlayerOwned,
      isDeflected: false,
      isGrenade: true,
      gravity: GRENADE_GRAVITY,
      shrapnelCount: shrapnelCount || (this.modifiers.prismShrapnel ? 16 : 12),
      damage,
      radius: 0.19,
      bounces,
      color,
      maxAge,
      pierce: false,
      piercesShield: true,
    });
  }

  _detonateGrenade(pos, normal, shrapnelCount, damage) {
    const nx = normal ? (normal.x || 0) : 0;
    const ny = normal ? (normal.y || 0) : 0;
    const nz = normal ? (normal.z || 0) : 0;

    this._detonatePos.set(
      (pos.x || 0) + nx * 0.22,
      Math.max(0.38, (pos.y || 0) + ny * 0.22),
      (pos.z || 0) + nz * 0.22
    );

    const count = Math.max(8, (shrapnelCount || 12) | 0);
    const shardDmg = Math.max(2, damage || 2);

    bus.emit('grenade:detonate', {
      position: this._detonatePos,
      shrapnelCount: count,
    });

    bus.emit('shatter:spawn', {
      position: this._detonatePos,
      direction: this._upVec,
      count: 26,
      color: PALETTE.cyan,
      speed: 12.5,
      scale: 0.95,
    });
    bus.emit('shatter:spawn', {
      position: this._detonatePos,
      direction: this._upVec,
      count: 18,
      color: PALETTE.crimson,
      speed: 10.5,
      scale: 0.85,
    });
    bus.emit('hitstop:trigger', { duration: 0.032 });
    bus.emit('postfx:pulse', { type: 'deflect', intensity: 0.9 });

    // 360-degree radial ring of razor-sharp piercing cyan/crimson crystal projectiles
    for (let k = 0; k < count; k++) {
      const angle = (k / count) * Math.PI * 2;
      const dy = k % 2 === 0 ? 0.03 : -0.02;
      this._ringDir.set(Math.cos(angle), dy, Math.sin(angle));
      const rLenSq = this._ringDir.lengthSq();
      if (rLenSq > 1e-8) {
        this._ringDir.multiplyScalar(1 / Math.sqrt(rLenSq));
      }

      this.spawnBullet({
        origin: this._detonatePos,
        dir: this._ringDir,
        speed: 36.0,
        isPlayerOwned: true,
        isDeflected: false,
        isGrenade: false,
        damage: shardDmg,
        radius: 0.16,
        bounces: 1,
        color: k % 2 === 0 ? PALETTE.cyan : PALETTE.crimson,
        maxAge: 0.72,
        pierce: true,
        piercesShield: true,
      });
    }
  }

  _tryChainDeflect(p, hitPos, enemyManager) {
    if (!enemyManager || typeof enemyManager.getEnemies !== 'function') return false;
    const enemies = enemyManager.getEnemies();
    let bestEnemy = null;
    let bestDistSq = CHAIN_DEFLECT_RANGE_SQ;

    const ox = hitPos.x || 0;
    const oy = hitPos.y || 0;
    const oz = hitPos.z || 0;

    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!e || !e.alive || !e.pos) continue;
      if (p._hitIds && p._hitIds.has(e.id)) continue;

      const scale = e.arch ? e.arch.scale : 1.0;
      const ex = e.pos.x;
      const ey = e.pos.y + 1.05 * scale;
      const ez = e.pos.z;
      const dx = ex - ox;
      const dy = ey - oy;
      const dz = ez - oz;
      const dSq = dx * dx + dy * dy + dz * dz;
      if (dSq < 0.25 || dSq >= bestDistSq) continue;

      this._chainTargetPos.set(ex, ey, ez);
      if (!this.physics.hasLineOfSight(hitPos, this._chainTargetPos)) continue;

      bestDistSq = dSq;
      bestEnemy = e;
    }

    if (!bestEnemy) return false;

    const scale = bestEnemy.arch ? bestEnemy.arch.scale : 1.0;
    this._chainDir.set(
      bestEnemy.pos.x - ox,
      bestEnemy.pos.y + 1.05 * scale - oy,
      bestEnemy.pos.z - oz
    );
    const lenSq = this._chainDir.lengthSq();
    if (lenSq <= 1e-8) return false;
    this._chainDir.multiplyScalar(1 / Math.sqrt(lenSq));

    const speed = Math.max(48.0, p.vel.length());
    p.pos.set(ox, oy, oz);
    p.prevPos.copy(p.pos);
    p.vel.copy(this._chainDir).multiplyScalar(speed);
    p.age = 0;
    p.color = PALETTE.cyan;

    bus.emit('shatter:spawn', {
      position: p.pos,
      direction: this._chainDir,
      count: 10,
      color: PALETTE.cyan,
      speed: 12.0,
      scale: 0.11,
    });
    return true;
  }

  spawnShotgunBlast({
    origin,
    dir,
    pellets = 6,
    spread = 0.075,
    speed = 34.0,
    isPlayerOwned = false,
    damage = 1,
    bounces = 0,
    color,
  }) {
    this._dir.set(dir.x || 0, dir.y || 0, dir.z || 0);
    const lenSq = this._dir.lengthSq();
    if (lenSq > 1e-8) {
      this._dir.multiplyScalar(1 / Math.sqrt(lenSq));
    } else {
      this._dir.set(0, 0, -1);
    }

    if (Math.abs(this._dir.y) < 0.92) {
      this._up.set(0, 1, 0);
    } else {
      this._up.set(1, 0, 0);
    }
    this._right.crossVectors(this._dir, this._up).normalize();
    this._up.crossVectors(this._right, this._dir).normalize();

    const count = Math.max(1, pellets | 0);
    for (let i = 0; i < count; i++) {
      const ringAngle = (i / Math.max(1, count - 1)) * Math.PI * 2 + (Math.random() - 0.5) * 0.4;
      const radial = i === 0 ? 0 : (0.35 + Math.random() * 0.65) * spread;
      const ox = Math.cos(ringAngle) * radial;
      const oy = Math.sin(ringAngle) * radial;

      this._pelletDir
        .copy(this._dir)
        .addScaledVector(this._right, ox)
        .addScaledVector(this._up, oy);
      const pLenSq = this._pelletDir.lengthSq();
      if (pLenSq > 1e-8) {
        this._pelletDir.multiplyScalar(1 / Math.sqrt(pLenSq));
      }

      const speedJitter = speed * (0.94 + Math.random() * 0.12);
      this.spawnBullet({
        origin,
        dir: this._pelletDir,
        speed: speedJitter,
        isPlayerOwned,
        isDeflected: false,
        damage,
        radius: 0.095,
        bounces,
        color,
        maxAge: 2.8,
      });
    }
  }

  deflectInCone(origin, forwardDir, radius = 3.85, coneCos = 0.18, chainDeflect = false) {
    this._fwd.set(forwardDir.x || 0, forwardDir.y || 0, forwardDir.z || 0);
    const fwdLenSq = this._fwd.lengthSq();
    if (fwdLenSq > 1e-8) {
      this._fwd.multiplyScalar(1 / Math.sqrt(fwdLenSq));
    } else {
      this._fwd.set(0, 0, -1);
    }

    const useChain = Boolean(chainDeflect || this.modifiers.chainDeflect);
    const effRadius = Math.max(radius, 3.85);
    const effConeCos = Math.min(coneCos, 0.18);
    const radiusSq = effRadius * effRadius;
    const closeBubbleSq = 0.90 * 0.90;

    let targetDist = 80.0;
    const rayRes = this.physics.raycastWorld(origin, this._fwd, 80.0, this._rayHit);
    if (rayRes && rayRes.hit) {
      targetDist = rayRes.distance;
      this._aimTarget.set(rayRes.point.x, rayRes.point.y, rayRes.point.z);
    } else {
      this._aimTarget.set(
        (origin.x || 0) + this._fwd.x * 80.0,
        (origin.y || 0) + this._fwd.y * 80.0,
        (origin.z || 0) + this._fwd.z * 80.0
      );
    }

    const em = this._lastEnemyManager;
    if (em && typeof em.getEnemies === 'function') {
      const enemies = em.getEnemies();
      const ox = origin.x || 0;
      const oy = origin.y || 0;
      const oz = origin.z || 0;
      for (let i = 0; i < enemies.length; i++) {
        const e = enemies[i];
        if (!e || !e.alive) continue;
        const scale = e.arch ? e.arch.scale : 1;
        const cx = e.pos.x;
        const cy = e.pos.y + 1.05 * scale;
        const cz = e.pos.z;
        const dx = cx - ox;
        const dy = cy - oy;
        const dz = cz - oz;
        const t = dx * this._fwd.x + dy * this._fwd.y + dz * this._fwd.z;
        if (t <= 0.6 || t >= targetDist) continue;
        const dSq = dx * dx + dy * dy + dz * dz;
        const perpSq = Math.max(0, dSq - t * t);
        const snapR = (e.capsuleRadius || 0.42) + 0.48;
        if (perpSq <= snapR * snapR) {
          targetDist = t;
          this._aimTarget.set(cx, cy, cz);
        }
      }
    }

    const active = this.pool.active;
    let count = 0;

    for (let i = 0; i < active.length; i++) {
      const p = active[i];
      if (!p.active || p.isPlayerOwned) continue;

      this._toProj.subVectors(p.pos, origin);
      const distSq = this._toProj.lengthSq();
      if (distSq > radiusSq) continue;

      if (distSq > closeBubbleSq) {
        const invDist = 1 / Math.sqrt(distSq);
        const dot =
          (this._toProj.x * this._fwd.x +
            this._toProj.y * this._fwd.y +
            this._toProj.z * this._fwd.z) *
          invDist;
        if (dot < effConeCos) continue;
      }

      this._deflectDir.subVectors(this._aimTarget, p.pos);
      const aimLenSq = this._deflectDir.lengthSq();
      const forwardDot =
        this._deflectDir.x * this._fwd.x +
        this._deflectDir.y * this._fwd.y +
        this._deflectDir.z * this._fwd.z;
      if (aimLenSq > 1.44 && forwardDot > 0) {
        this._deflectDir.multiplyScalar(1 / Math.sqrt(aimLenSq));
      } else {
        this._deflectDir.copy(this._fwd);
      }

      const newSpeed = Math.max(48.0, p.vel.length() * 1.65);
      p.isPlayerOwned = true;
      p.isDeflected = true;
      p.color = PALETTE.cyan;
      p.vel.copy(this._deflectDir).multiplyScalar(newSpeed);
      p.radius = 0.16;
      p.damage = Math.max(p.damage, 3);
      p.prevPos.copy(p.pos);
      p.age = 0;
      p._ricochetApplied = false;
      p.chainLeft = useChain ? 1 : 0;
      p._chainApplied = useChain;
      p._hitIds.clear();

      bus.emit('shatter:spawn', {
        position: p.pos,
        direction: this._fwd,
        count: 14,
        color: PALETTE.cyan,
        speed: 14.5,
        scale: 0.11,
      });

      count++;
    }

    return count;
  }

  getIncomingThreats(playerEyePos, playerYaw, outThreats) {
    if (!playerEyePos || !outThreats || outThreats.length === 0) return 0;

    const maxSlots = outThreats.length;
    const ex = playerEyePos.x || 0;
    const ey = (playerEyePos.y || 0) - 0.32;
    const ez = playerEyePos.z || 0;

    const sinY = Math.sin(playerYaw || 0);
    const cosY = Math.cos(playerYaw || 0);
    const fwdX = -sinY;
    const fwdZ = -cosY;
    const rightX = cosY;
    const rightZ = -sinY;

    const maxRange = 18.0;
    const maxRangeSq = maxRange * maxRange;
    const maxPerpSq = 2.8 * 2.8;

    const active = this.pool.active;
    let count = 0;

    for (let i = 0; i < active.length; i++) {
      const p = active[i];
      if (!p.active || p.isPlayerOwned) continue;

      const toPX = ex - p.pos.x;
      const toPY = ey - p.pos.y;
      const toPZ = ez - p.pos.z;
      const distSq = toPX * toPX + toPY * toPY + toPZ * toPZ;
      if (distSq > maxRangeSq || distSq < 1e-6) continue;

      const vx = p.vel.x;
      const vy = p.vel.y;
      const vz = p.vel.z;
      const velLenSq = vx * vx + vy * vy + vz * vz;
      if (velLenSq < 1e-4) continue;

      const dist = Math.sqrt(distSq);
      const invDist = 1 / dist;
      const invVel = 1 / Math.sqrt(velLenSq);
      const dot = (vx * toPX + vy * toPY + vz * toPZ) * invVel * invDist;
      if (dot <= 0.5) continue;

      const projT = dist * dot;
      const perpSq = Math.max(0, distSq - projT * projT);
      if (perpSq >= maxPerpSq) continue;

      const rx = p.pos.x - ex;
      const rz = p.pos.z - ez;
      const fwdComp = rx * fwdX + rz * fwdZ;
      const rightComp = rx * rightX + rz * rightZ;
      const angle = Math.atan2(rightComp, fwdComp);

      const distNorm = Math.max(0, Math.min(1, 1 - dist / maxRange));
      const aimNorm = Math.max(0, Math.min(1, 1 - Math.sqrt(perpSq) / 2.8));
      const urgency = Math.max(0.2, Math.min(1, distNorm * 0.72 + aimNorm * 0.28));

      let merged = false;
      for (let j = 0; j < count; j++) {
        let diff = angle - outThreats[j].angle;
        if (diff > Math.PI) diff -= Math.PI * 2;
        else if (diff < -Math.PI) diff += Math.PI * 2;
        if (Math.abs(diff) < 0.28) {
          if (urgency > outThreats[j].urgency) {
            outThreats[j].angle = angle;
            outThreats[j].urgency = urgency;
            outThreats[j].dist = dist;
          }
          merged = true;
          break;
        }
      }
      if (merged) continue;

      if (count < maxSlots) {
        const slot = outThreats[count++];
        slot.angle = angle;
        slot.urgency = urgency;
        slot.dist = dist;
      } else {
        let minIdx = 0;
        let minUrg = outThreats[0].urgency;
        for (let j = 1; j < maxSlots; j++) {
          if (outThreats[j].urgency < minUrg) {
            minUrg = outThreats[j].urgency;
            minIdx = j;
          }
        }
        if (urgency > minUrg) {
          const slot = outThreats[minIdx];
          slot.angle = angle;
          slot.urgency = urgency;
          slot.dist = dist;
        }
      }
    }

    return count;
  }

  update(gameDt, combatContext) {
    const dt = Math.max(0, gameDt || 0);
    const ctx = combatContext || {};
    if (ctx.enemyManager) {
      this._lastEnemyManager = ctx.enemyManager;
    }
    if (dt <= 0) return;

    const playerCapsule = ctx.playerCapsule || null;
    const isPlayerInvulnerable = Boolean(ctx.isPlayerInvulnerable);
    const onPlayerHit = ctx.onPlayerHit || null;
    const enemyManager = ctx.enemyManager || null;
    const bossManager = ctx.bossManager || null;
    const ricochetBounces = ctx.ricochetBounces || (this.modifiers.ricochet ? 1 : 0);
    const chainDeflectActive = Boolean(ctx.chainDeflect || this.modifiers.chainDeflect);

    const active = this.pool.active;
    for (let i = active.length - 1; i >= 0; i--) {
      const p = active[i];
      if (!p.active) {
        this.pool.release(p);
        continue;
      }

      if (p.isDeflected && ricochetBounces > 0 && !p._ricochetApplied) {
        p.bouncesLeft = Math.max(p.bouncesLeft, ricochetBounces);
        p._ricochetApplied = true;
      }
      if (p.isDeflected && chainDeflectActive && !p._chainApplied) {
        p.chainLeft = Math.max(p.chainLeft, 1);
        p._chainApplied = true;
      }

      p.age += dt;
      if (p.age >= p.maxAge) {
        if (p.isGrenade) {
          const shrapnelCount = p.shrapnelCount;
          const dmg = p.damage;
          this._impactPos.copy(p.pos);
          p.active = false;
          this.pool.release(p);
          this._detonateGrenade(this._impactPos, this._upVec, shrapnelCount, dmg);
          continue;
        }
        p.active = false;
        this.pool.release(p);
        continue;
      }

      p.prevPos.copy(p.pos);
      if (p.gravity > 0) {
        p.vel.y -= p.gravity * dt;
      }
      p.pos.addScaledVector(p.vel, dt);

      this._seg.subVectors(p.pos, p.prevPos);
      const segLen = this._seg.length();
      let worldHit = null;

      if (segLen > 1e-6) {
        this._segDir.copy(this._seg).multiplyScalar(1 / segLen);
        const rayRes = this.physics.raycastWorld(
          p.prevPos,
          this._segDir,
          segLen + p.radius * 0.25,
          this._rayHit
        );
        if (rayRes.hit) {
          worldHit = rayRes;
          this._endPos.set(rayRes.point.x, rayRes.point.y, rayRes.point.z);
        } else {
          this._endPos.copy(p.pos);
        }
      } else {
        this._endPos.copy(p.pos);
      }

      // Check enemy / boss hit for player-owned projectiles
      if (p.isPlayerOwned) {
        let hitTarget = null;
        if (enemyManager && typeof enemyManager.checkProjectileHit === 'function') {
          hitTarget = enemyManager.checkProjectileHit(p.prevPos, this._endPos, p);
        }
        if (
          !hitTarget &&
          bossManager &&
          !(enemyManager && enemyManager.bossManager) &&
          typeof bossManager.checkProjectileHit === 'function'
        ) {
          hitTarget = bossManager.checkProjectileHit(p.prevPos, this._endPos, p);
        }

        if (hitTarget) {
          if (p.isGrenade) {
            const shrapnelCount = p.shrapnelCount;
            const dmg = p.damage;
            const hp = hitTarget.point || this._endPos;
            this._impactPos.set(hp.x || 0, hp.y || 0, hp.z || 0);
            p.active = false;
            this.pool.release(p);
            this._detonateGrenade(this._impactPos, this._upVec, shrapnelCount, dmg);
            continue;
          }

          if (p.isDeflected && p.chainLeft > 0) {
            p.chainLeft--;
            const hp = hitTarget.point || this._endPos;
            this._impactPos.set(hp.x || 0, hp.y || 0, hp.z || 0);
            if (this._tryChainDeflect(p, this._impactPos, enemyManager)) {
              continue;
            }
          }

          if (!p.pierce) {
            p.active = false;
            this.pool.release(p);
            continue;
          }
        }
      }

      // Check player hit for enemy-owned bullets
      if (!p.isPlayerOwned && !isPlayerInvulnerable && playerCapsule) {
        const hitPlayer = this.physics.sweepSegmentVsCapsule(
          p.prevPos,
          this._endPos,
          playerCapsule.pos,
          playerCapsule.height,
          playerCapsule.radius + p.radius,
          this._hitPoint
        );
        if (hitPlayer) {
          if (typeof onPlayerHit === 'function') {
            onPlayerHit(p, this._hitPoint);
          }
          p.active = false;
          this.pool.release(p);
          continue;
        }
      }

      // Handle world collision / grenade bounce detonation / ricochet
      if (worldHit) {
        const nx = worldHit.normal.x;
        const ny = worldHit.normal.y;
        const nz = worldHit.normal.z;

        this._impactPos.set(worldHit.point.x, worldHit.point.y, worldHit.point.z);
        this._impactNormal.set(nx, ny, nz);

        if (p.isGrenade) {
          // Detonates immediately on 1st bounce!
          const shrapnelCount = p.shrapnelCount;
          const dmg = p.damage;
          p.active = false;
          this.pool.release(p);
          this._detonateGrenade(this._impactPos, this._impactNormal, shrapnelCount, dmg);
          continue;
        }

        if (p.bouncesLeft > 0) {
          p.bouncesLeft--;
          const vn = p.vel.x * nx + p.vel.y * ny + p.vel.z * nz;
          p.vel.x -= 2 * vn * nx;
          p.vel.y -= 2 * vn * ny;
          p.vel.z -= 2 * vn * nz;

          p.pos.set(
            worldHit.point.x + nx * (p.radius + 0.02),
            worldHit.point.y + ny * (p.radius + 0.02),
            worldHit.point.z + nz * (p.radius + 0.02)
          );
          p.prevPos.copy(p.pos);

          bus.emit('bullet:impact', {
            position: this._impactPos,
            normal: this._impactNormal,
            isDeflected: p.isDeflected,
          });
        } else {
          bus.emit('bullet:impact', {
            position: this._impactPos,
            normal: this._impactNormal,
            isDeflected: p.isDeflected,
          });
          bus.emit('shatter:spawn', {
            position: this._impactPos,
            direction: this._shatterDir.copy(this._impactNormal),
            count: 5,
            color: p.color,
            speed: 5.5,
            scale: 0.075,
          });
          p.active = false;
          this.pool.release(p);
        }
      }
    }
  }

  getActiveProjectiles() {
    return this.pool.active;
  }

  clear() {
    const active = this.pool.active;
    for (let i = 0; i < active.length; i++) {
      active[i].active = false;
    }
    this.pool.releaseAll();
  }
}
