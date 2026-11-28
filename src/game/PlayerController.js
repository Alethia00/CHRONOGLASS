import * as THREE from 'three';
import { PALETTE, PLAYER_CONFIG } from '../config.js';
import { bus } from '../core/EventBus.js';

const PITCH_LIMIT = 1.52;
const WALL_RUN_RAY_DIST = 0.88;
const WALL_RUN_HOLD_DIST = 0.96;
const WALL_VERTICAL_NY_MAX = 0.25;
const WALL_RUN_MIN_ENTER_SPEED = 3.2;
const WALL_RUN_MIN_HOLD_SPEED = 2.4;
const WALL_SAME_COOLDOWN = 0.38;
const SLAM_MIN_HEIGHT = 0.85;

export class PlayerController {
  constructor(camera, input, physics, timeSystem) {
    this.camera = camera;
    this.input = input;
    this.physics = physics;
    this.timeSystem = timeSystem;

    this.position = new THREE.Vector3();
    this.velocity = new THREE.Vector3();

    this.yaw = 0;
    this.pitch = 0;
    this.currentRoll = 0;

    this.isGrounded = false;
    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;

    this.dashCharges = PLAYER_CONFIG.maxDashCharges;
    this.dashTimer = 0;
    this.dashCooldownTimer = 0;
    this.isDashing = false;

    this.isSliding = false;
    this.slideTimer = 0;
    this.slideCooldownTimer = 0;

    // V3 Wall-Running state
    this.isWallRunning = false;
    this.wallRunSide = 0; // -1 = wall on left, +1 = wall on right, 0 = none
    this._wallCollider = null;
    this._lastWallCollider = null;
    this._wallCooldownTimer = 0;
    this._wallRunAge = 0;

    // V3 Kinetic Grapple / Crystal Yank state
    this.isGrappling = false;
    this.grappleCharges = 1;
    this.grappleCooldownTimer = 0;
    this._grappleTimer = 0;
    this._grappleMaxDuration = 0.52;
    this._grappleType = null;
    this._grappleEnemy = null;

    // V3 Ground Slam state
    this.isSlamming = false;
    this.slamCooldownTimer = 0;

    // V3 Aegis Shield & Style cooldown multiplier
    this.aegisActive = false;
    this._aegisIframes = 0;
    this._styleCooldownMult = 1.0;

    this.isDead = false;
    this.deathTimer = 0;

    this.currentEyeHeight = PLAYER_CONFIG.eyeHeight;
    this.baseFov = PLAYER_CONFIG.baseFov;
    this.currentFov = PLAYER_CONFIG.baseFov;
    this._fovPunch = 0;

    this.modifiers = {
      blinkDash: false,
      doubleGrapple: false,
      shockwaveSlam: false,
      vampiricShield: false,
    };

    // Pre-allocated scratch objects for zero-GC update loops
    this._forward = new THREE.Vector3();
    this._right = new THREE.Vector3();
    this._wishDir = new THREE.Vector3();
    this._dashDir = new THREE.Vector3();
    this._slideDir = new THREE.Vector3();
    this._euler = new THREE.Euler(0, 0, 0, 'YXZ');
    this._deathSourcePos = new THREE.Vector3();
    this._upVec = new THREE.Vector3(0, 1, 0);

    // Wall-run scratch
    this._wallRayOrigin = new THREE.Vector3();
    this._wallRayDir = new THREE.Vector3();
    this._wallNormal = new THREE.Vector3();
    this._wallTangent = new THREE.Vector3();
    this._wallHitL = {
      hit: false,
      distance: 0,
      point: { x: 0, y: 0, z: 0 },
      normal: { x: 0, y: 0, z: 0 },
      collider: null,
    };
    this._wallHitR = {
      hit: false,
      distance: 0,
      point: { x: 0, y: 0, z: 0 },
      normal: { x: 0, y: 0, z: 0 },
      collider: null,
    };
    this._wallStartPayload = { side: 0, normal: this._wallNormal };

    // Grapple & tether scratch
    this._eyePos = new THREE.Vector3();
    this._lookDir = new THREE.Vector3();
    this._toTarget = new THREE.Vector3();
    this._grappleEnd = new THREE.Vector3();
    this._tetherStart = new THREE.Vector3();
    this._tetherEnd = new THREE.Vector3();
    this._tetherDelta = new THREE.Vector3();
    this._tetherMid = new THREE.Vector3();
    this._tetherDir = new THREE.Vector3();
    this._tetherQuat = new THREE.Quaternion();
    this._grappleRayHit = {
      hit: false,
      distance: 0,
      point: { x: 0, y: 0, z: 0 },
      normal: { x: 0, y: 0, z: 0 },
      collider: null,
    };
    this._activeTether = {
      active: false,
      start: this._tetherStart,
      end: this._tetherEnd,
    };
    this._grappleTarget = {
      valid: false,
      type: null,
      pos: new THREE.Vector3(),
      enemy: null,
      label: null,
      dist: 0,
    };
    this._grapplePayload = {
      type: null,
      targetPos: this._grappleEnd,
      isEnemy: false,
    };

    // Slam & Aegis scratch
    this._slamLandPos = new THREE.Vector3();
    this._slamLandPayload = {
      position: this._slamLandPos,
      radius: PLAYER_CONFIG.slamRadius ?? 6.5,
    };
    this._aegisPos = new THREE.Vector3();

    // Pre-allocated HUD state snapshot
    this._parkourHudState = {
      grappleCooldownNorm: 0,
      slamCooldownNorm: 0,
      aegisActive: false,
      isWallRunning: false,
      isGrappling: false,
      isSlamming: false,
      grappleTargetLabel: null,
    };

    this._capsule = {
      pos: this.position,
      height: PLAYER_CONFIG.height,
      radius: PLAYER_CONFIG.radius,
    };

    // Lazily attached 3D cyan tether mesh (created once, zero per-frame allocations)
    this._tetherScene = null;
    this._tetherGroup = null;
    this._tetherOuter = null;
    this._tetherCore = null;
    this._tetherOuterGeo = null;
    this._tetherCoreGeo = null;
    this._tetherOuterMat = null;
    this._tetherCoreMat = null;
  }

  _getMaxGrappleCharges() {
    return this.modifiers.doubleGrapple ? 2 : 1;
  }

  _getGrappleRange() {
    return this.modifiers.doubleGrapple ? 35.0 : (PLAYER_CONFIG.grappleRange ?? 26.0);
  }

  _getGrappleCooldown() {
    const base = PLAYER_CONFIG.grappleCooldown ?? 1.35;
    return base / this._styleCooldownMult;
  }

  _getSlamCooldown() {
    const base = PLAYER_CONFIG.slamCooldown ?? 0.90;
    return base / this._styleCooldownMult;
  }

  _ensureTetherVisual(scene) {
    if (!scene) return;
    if (!this._tetherGroup) {
      this._tetherOuterGeo = new THREE.CylinderGeometry(0.032, 0.032, 1, 6, 1, true);
      this._tetherCoreGeo = new THREE.CylinderGeometry(0.012, 0.012, 1, 6, 1, true);
      this._tetherOuterMat = new THREE.MeshBasicMaterial({
        color: PALETTE.cyan,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
        toneMapped: false,
      });
      this._tetherCoreMat = new THREE.MeshBasicMaterial({
        color: 0xe6ffff,
        transparent: true,
        opacity: 0.96,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      });
      this._tetherOuter = new THREE.Mesh(this._tetherOuterGeo, this._tetherOuterMat);
      this._tetherCore = new THREE.Mesh(this._tetherCoreGeo, this._tetherCoreMat);
      this._tetherOuter.frustumCulled = false;
      this._tetherCore.frustumCulled = false;

      this._tetherGroup = new THREE.Group();
      this._tetherGroup.add(this._tetherOuter, this._tetherCore);
      this._tetherGroup.visible = false;
    }

    if (this._tetherScene !== scene) {
      if (this._tetherScene && this._tetherGroup.parent === this._tetherScene) {
        this._tetherScene.remove(this._tetherGroup);
      }
      scene.add(this._tetherGroup);
      this._tetherScene = scene;
    }
  }

  _syncTetherVisual(scene) {
    if (scene) {
      this._ensureTetherVisual(scene);
    }

    if (!this.isGrappling) {
      this._activeTether.active = false;
      if (this._tetherGroup) {
        this._tetherGroup.visible = false;
      }
      return;
    }

    // Tether originates slightly below-left of camera eye for crisp first-person visual
    this.getEyePosition(this._eyePos);
    this._tetherStart.set(
      this._eyePos.x - this._right.x * 0.24 + this._forward.x * 0.22,
      this._eyePos.y - 0.16,
      this._eyePos.z - this._right.z * 0.24 + this._forward.z * 0.22
    );
    this._tetherEnd.copy(this._grappleEnd);
    this._activeTether.active = true;

    if (!this._tetherGroup) return;

    this._tetherDelta.subVectors(this._tetherEnd, this._tetherStart);
    const lenSq = this._tetherDelta.lengthSq();
    if (lenSq < 1e-6) {
      this._tetherGroup.visible = false;
      return;
    }

    const len = Math.sqrt(lenSq);
    this._tetherDir.copy(this._tetherDelta).multiplyScalar(1 / len);
    this._tetherMid.addVectors(this._tetherStart, this._tetherEnd).multiplyScalar(0.5);

    if (this._tetherDir.y < -0.9999) {
      this._tetherQuat.set(1, 0, 0, 0);
    } else {
      this._tetherQuat.setFromUnitVectors(this._upVec, this._tetherDir);
    }

    this._tetherGroup.position.copy(this._tetherMid);
    this._tetherGroup.quaternion.copy(this._tetherQuat);
    this._tetherOuter.scale.set(1, len, 1);
    this._tetherCore.scale.set(1, len, 1);
    this._tetherGroup.visible = true;
  }

  setModifiers(mods) {
    if (!mods) return;
    this.modifiers.blinkDash = Boolean(mods.blinkDash);
    this.modifiers.doubleGrapple = Boolean(mods.doubleGrapple);
    this.modifiers.shockwaveSlam = Boolean(mods.shockwaveSlam);
    this.modifiers.vampiricShield = Boolean(mods.vampiricShield);

    const maxCharges = this._getMaxGrappleCharges();
    if (this.grappleCharges > maxCharges) {
      this.grappleCharges = maxCharges;
    }
  }

  grantAegis(active = true) {
    this.aegisActive = Boolean(active);
  }

  setStyleCooldownMult(mult) {
    const n = Number(mult);
    if (Number.isFinite(n) && n > 0) {
      this._styleCooldownMult = Math.max(0.5, Math.min(2.5, n));
    } else {
      this._styleCooldownMult = 1.0;
    }
  }

  setBaseFov(fov) {
    const clamped = Math.max(60, Math.min(130, Number(fov) || PLAYER_CONFIG.baseFov));
    this.baseFov = clamped;
  }

  addFovPunch(amount) {
    if (!amount || this.isDead) return;
    this._fovPunch = Math.max(-8, Math.min(12, this._fovPunch + amount));
    this.currentFov = Math.max(60, Math.min(134, this.currentFov + amount * 0.55));
  }

  _endWallRun() {
    if (!this.isWallRunning) return;
    this.isWallRunning = false;
    this.wallRunSide = 0;
    this._wallCollider = null;
    this._wallRunAge = 0;
    bus.emit('player:wallrun_end', {});
  }

  _endGrapple(preserveMomentum = true) {
    if (!this.isGrappling) return;
    this.isGrappling = false;
    this._grappleTimer = 0;
    this._grappleType = null;
    this._grappleEnemy = null;
    this._activeTether.active = false;
    if (this._tetherGroup) {
      this._tetherGroup.visible = false;
    }
    if (preserveMomentum) {
      this.velocity.x *= 0.68;
      this.velocity.z *= 0.68;
      if (this.velocity.y > 9.0) this.velocity.y = 9.0;
    }
  }

  spawn(pos, yaw = 0) {
    if (pos) {
      this.position.set(pos.x || 0, pos.y || 0, pos.z || 0);
    } else {
      this.position.set(0, 0, 0);
    }
    this.velocity.set(0, 0, 0);

    this.yaw = yaw;
    this.pitch = 0;
    this.currentRoll = 0;

    this.isGrounded = false;
    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;

    this.dashCharges = PLAYER_CONFIG.maxDashCharges;
    this.dashTimer = 0;
    this.dashCooldownTimer = 0;
    this.isDashing = false;

    this.isSliding = false;
    this.slideTimer = 0;
    this.slideCooldownTimer = 0;

    this.isWallRunning = false;
    this.wallRunSide = 0;
    this._wallCollider = null;
    this._lastWallCollider = null;
    this._wallCooldownTimer = 0;
    this._wallRunAge = 0;

    this.isGrappling = false;
    this.grappleCharges = this._getMaxGrappleCharges();
    this.grappleCooldownTimer = 0;
    this._grappleTimer = 0;
    this._grappleType = null;
    this._grappleEnemy = null;
    this._activeTether.active = false;
    this._grappleTarget.valid = false;
    this._grappleTarget.label = null;
    this._grappleTarget.enemy = null;
    if (this._tetherGroup) {
      this._tetherGroup.visible = false;
    }

    this.isSlamming = false;
    this.slamCooldownTimer = 0;

    this.aegisActive = false;
    this._aegisIframes = 0;

    this.isDead = false;
    this.deathTimer = 0;

    this.currentEyeHeight = PLAYER_CONFIG.eyeHeight;
    this.currentFov = this.baseFov;
    this._fovPunch = 0;
    this._dashDir.set(0, 0, -1);
    this._slideDir.set(0, 0, -1);

    this._syncCamera();
  }

  _updateGrappleTarget(parkourContext) {
    const target = this._grappleTarget;
    target.valid = false;
    target.type = null;
    target.enemy = null;
    target.label = null;
    target.dist = 0;

    if (this.isDead) return target;

    const range = this._getGrappleRange();
    const rangeSq = range * range;

    this.getEyePosition(this._eyePos);
    this.getForwardDir(this._lookDir);

    let bestScore = -Infinity;

    // (a) Dedicated Grapple Anchors [{x,y,z}] or [[x,y,z]]
    const anchors = parkourContext && parkourContext.grappleAnchors;
    if (Array.isArray(anchors)) {
      for (let i = 0; i < anchors.length; i++) {
        const a = anchors[i];
        if (!a) continue;
        const ax = Array.isArray(a) ? (a[0] || 0) : (a.x || 0);
        const ay = Array.isArray(a) ? (a[1] || 0) : (a.y || 0);
        const az = Array.isArray(a) ? (a[2] || 0) : (a.z || 0);

        this._toTarget.set(ax - this._eyePos.x, ay - this._eyePos.y, az - this._eyePos.z);
        const dSq = this._toTarget.lengthSq();
        if (dSq < 4.0 || dSq > rangeSq) continue;
        const dist = Math.sqrt(dSq);
        const cos =
          (this._toTarget.x * this._lookDir.x +
            this._toTarget.y * this._lookDir.y +
            this._toTarget.z * this._lookDir.z) /
          dist;
        if (cos < 0.86) continue;

        this._tetherEnd.set(ax, ay, az);
        if (!this.physics.hasLineOfSight(this._eyePos, this._tetherEnd)) continue;

        const score = cos * 3.2 - (dist / range) * 0.4 + 0.35;
        if (score > bestScore) {
          bestScore = score;
          target.valid = true;
          target.type = 'anchor';
          target.pos.set(ax, ay, az);
          target.enemy = null;
          target.label = 'ANCHOR';
          target.dist = dist;
        }
      }
    }

    // (b) Living enemies from enemyManager.getEnemies()
    const enemyManager = parkourContext && parkourContext.enemyManager;
    if (enemyManager && typeof enemyManager.getEnemies === 'function') {
      const enemies = enemyManager.getEnemies();
      for (let i = 0; i < enemies.length; i++) {
        const e = enemies[i];
        if (!e || !e.alive || !e.pos) continue;
        const scale = e.arch ? e.arch.scale : 1.0;
        const ex = e.pos.x;
        const ey = e.pos.y + 1.05 * scale;
        const ez = e.pos.z;

        this._toTarget.set(ex - this._eyePos.x, ey - this._eyePos.y, ez - this._eyePos.z);
        const dSq = this._toTarget.lengthSq();
        if (dSq < 3.2 || dSq > rangeSq) continue;
        const dist = Math.sqrt(dSq);
        const cos =
          (this._toTarget.x * this._lookDir.x +
            this._toTarget.y * this._lookDir.y +
            this._toTarget.z * this._lookDir.z) /
          dist;
        if (cos < 0.90) continue;

        this._tetherEnd.set(ex, ey, ez);
        if (!this.physics.hasLineOfSight(this._eyePos, this._tetherEnd)) continue;

        const score = cos * 3.1 - (dist / range) * 0.45 + 0.25;
        if (score > bestScore) {
          bestScore = score;
          target.valid = true;
          target.type = 'enemy';
          target.pos.set(ex, ey, ez);
          target.enemy = e;
          target.label = 'CRYSTAL YANK';
          target.dist = dist;
        }
      }
    }

    // (c) World architectural surfaces via raycastWorld (fallback when no anchor/enemy targeted)
    if (!target.valid) {
      const hit = this.physics.raycastWorld(
        this._eyePos,
        this._lookDir,
        range,
        this._grappleRayHit
      );
      if (hit.hit && hit.distance >= 2.2) {
        target.valid = true;
        target.type = 'surface';
        target.pos.set(hit.point.x, hit.point.y, hit.point.z);
        target.enemy = null;
        target.label = 'GRAPPLE';
        target.dist = hit.distance;
      }
    }

    return target;
  }

  _tryWallRunAndKick(safeGameDt) {
    const wasWallRunning = this.isWallRunning;

    // Wall-kick if already wall-running and Space pressed
    if (wasWallRunning && this.input.jumpPressed) {
      const upSpd = PLAYER_CONFIG.wallJumpUpSpeed ?? 9.6;
      const normSpd = PLAYER_CONFIG.wallJumpNormalSpeed ?? 9.5;
      const fwdSpd = (PLAYER_CONFIG.wallRunSpeed ?? 10.6) * 0.72;

      this.velocity.y = upSpd;
      this.velocity.x = this._wallNormal.x * normSpd + this._forward.x * fwdSpd;
      this.velocity.z = this._wallNormal.z * normSpd + this._forward.z * fwdSpd;

      this._lastWallCollider = this._wallCollider;
      this._wallCooldownTimer = WALL_SAME_COOLDOWN;
      this.jumpBufferTimer = 0;
      this.coyoteTimer = 0;

      this._endWallRun();
      this.addFovPunch(3.2);
      bus.emit('player:jump', { wallKick: true });
      this.timeSystem.pulseAction(0.20, 1.0);
      return;
    }

    if (this.isGrounded || this.isDashing || this.isGrappling || this.isSlamming) {
      if (this.isWallRunning) this._endWallRun();
      return;
    }

    const horizSpeed = Math.hypot(this.velocity.x, this.velocity.z);
    const wantWallRun = Boolean(this.input.jumpHeld || this.input.jumpPressed);
    const minSpeed = wasWallRunning ? WALL_RUN_MIN_HOLD_SPEED : WALL_RUN_MIN_ENTER_SPEED;

    if (!wantWallRun || horizSpeed <= minSpeed) {
      if (this.isWallRunning) this._endWallRun();
      return;
    }

    const rayDist = wasWallRunning ? WALL_RUN_HOLD_DIST : WALL_RUN_RAY_DIST;
    this._wallRayOrigin.set(this.position.x, this.position.y + 0.95, this.position.z);

    // Raycast left (-right) and right (+right)
    this._wallRayDir.set(-this._right.x, 0, -this._right.z);
    const hitL = this.physics.raycastWorld(
      this._wallRayOrigin,
      this._wallRayDir,
      rayDist,
      this._wallHitL
    );

    this._wallRayDir.set(this._right.x, 0, this._right.z);
    const hitR = this.physics.raycastWorld(
      this._wallRayOrigin,
      this._wallRayDir,
      rayDist,
      this._wallHitR
    );

    const validL =
      hitL.hit &&
      Math.abs(hitL.normal.y) < WALL_VERTICAL_NY_MAX &&
      !(this._wallCooldownTimer > 0 && hitL.collider === this._lastWallCollider);

    const validR =
      hitR.hit &&
      Math.abs(hitR.normal.y) < WALL_VERTICAL_NY_MAX &&
      !(this._wallCooldownTimer > 0 && hitR.collider === this._lastWallCollider);

    let chosenHit = null;
    let chosenSide = 0;

    if (validL && validR) {
      if (wasWallRunning && this.wallRunSide === -1) {
        chosenHit = hitL;
        chosenSide = -1;
      } else if (wasWallRunning && this.wallRunSide === 1) {
        chosenHit = hitR;
        chosenSide = 1;
      } else if (hitL.distance <= hitR.distance) {
        chosenHit = hitL;
        chosenSide = -1;
      } else {
        chosenHit = hitR;
        chosenSide = 1;
      }
    } else if (validL) {
      chosenHit = hitL;
      chosenSide = -1;
    } else if (validR) {
      chosenHit = hitR;
      chosenSide = 1;
    }

    if (!chosenHit) {
      if (this.isWallRunning) this._endWallRun();
      return;
    }

    // Switching to a different wall immediately clears same-wall cooldown
    if (this._lastWallCollider && chosenHit.collider !== this._lastWallCollider) {
      this._wallCooldownTimer = 0;
      this._lastWallCollider = null;
    }

    // Store normalized horizontal wall normal (guarded against zero length)
    this._wallNormal.set(chosenHit.normal.x, 0, chosenHit.normal.z);
    const nLenSq = this._wallNormal.lengthSq();
    if (nLenSq > 1e-8) {
      this._wallNormal.multiplyScalar(1 / Math.sqrt(nLenSq));
    } else {
      this._wallNormal.set(-chosenSide * this._right.x, 0, -chosenSide * this._right.z);
    }

    this._wallCollider = chosenHit.collider;
    this.wallRunSide = chosenSide;

    if (!this.isWallRunning) {
      this.isWallRunning = true;
      this.isSliding = false;
      this._wallRunAge = 0;
      if (this.velocity.y < 0.35) {
        this.velocity.y = Math.max(this.velocity.y * 0.25, 0.35);
      }
      this._wallStartPayload.side = chosenSide;
      bus.emit('player:wallrun_start', this._wallStartPayload);
      this.timeSystem.pulseAction(0.18, 0.95);
    } else if (safeGameDt > 0) {
      this._wallRunAge += safeGameDt;
    }
  }

  update(realDt, gameDt, parkourContext = null) {
    const safeRealDt = Math.max(0, realDt || 0);
    const safeGameDt = Math.max(0, gameDt || 0);
    const scene = parkourContext && parkourContext.scene ? parkourContext.scene : null;

    if (this.isDead) {
      this.deathTimer += safeRealDt;
      const dropAlpha = 1 - Math.exp(-10 * safeRealDt);
      this.currentEyeHeight += (0.26 - this.currentEyeHeight) * dropAlpha;
      this.pitch += (-0.35 - this.pitch) * dropAlpha;
      this.currentRoll += (0.52 - this.currentRoll) * dropAlpha;
      this.currentFov += (this.baseFov - 6 - this.currentFov) * dropAlpha;

      if (safeGameDt > 0) {
        this.velocity.x *= Math.exp(-8 * safeGameDt);
        this.velocity.z *= Math.exp(-8 * safeGameDt);
        this.velocity.y -= PLAYER_CONFIG.gravity * safeGameDt;
        this.physics.moveCapsule(
          this.position,
          this.velocity,
          PLAYER_CONFIG.radius,
          PLAYER_CONFIG.slideHeight,
          safeGameDt,
          0
        );
      }

      this._syncTetherVisual(scene);
      this._syncCamera();
      this.timeSystem.reportActivity({
        moveRatio: 0,
        lookSpeed: 0,
        isDashing: false,
        isSliding: false,
      });
      return;
    }

    // 1. Raw-frame mouse look (razor-sharp even at 0.04x slow-mo)
    const dLookX = this.input.lookDeltaX || 0;
    const dLookY = this.input.lookDeltaY || 0;
    this.yaw -= dLookX;
    this.pitch = Math.max(-PITCH_LIMIT, Math.min(PITCH_LIMIT, this.pitch - dLookY));
    const lookSpeed = safeRealDt > 1e-5 ? Math.hypot(dLookX, dLookY) / safeRealDt : 0;

    // 2. Horizontal camera basis on XZ plane
    const sinY = Math.sin(this.yaw);
    const cosY = Math.cos(this.yaw);
    this._forward.set(-sinY, 0, -cosY);
    this._right.set(cosY, 0, -sinY);

    const moveX = this.input.moveX || 0;
    const moveZ = this.input.moveZ || 0;
    this._wishDir.set(
      this._right.x * moveX + this._forward.x * moveZ,
      0,
      this._right.z * moveX + this._forward.z * moveZ
    );
    const wishLenSq = this._wishDir.lengthSq();
    if (wishLenSq > 1e-6) {
      this._wishDir.multiplyScalar(1 / Math.sqrt(wishLenSq));
    } else {
      this._wishDir.set(0, 0, 0);
    }

    // 3. Cooldowns & timers (scaled by Style rank cooldown multiplier!)
    const dashBase = this.modifiers.blinkDash
      ? PLAYER_CONFIG.dashCooldown * 0.65
      : PLAYER_CONFIG.dashCooldown;
    const dashCooldown = dashBase / this._styleCooldownMult;

    if (this.dashCharges < PLAYER_CONFIG.maxDashCharges && safeGameDt > 0) {
      this.dashCooldownTimer -= safeGameDt;
      if (this.dashCooldownTimer <= 0) {
        this.dashCharges++;
        this.dashCooldownTimer = this.dashCharges < PLAYER_CONFIG.maxDashCharges ? dashCooldown : 0;
      }
    }

    const maxGrappleCharges = this._getMaxGrappleCharges();
    const grappleCooldown = this._getGrappleCooldown();
    if (this.grappleCharges < maxGrappleCharges && safeGameDt > 0) {
      this.grappleCooldownTimer -= safeGameDt;
      if (this.grappleCooldownTimer <= 0) {
        this.grappleCharges++;
        this.grappleCooldownTimer =
          this.grappleCharges < maxGrappleCharges ? grappleCooldown : 0;
      }
    }

    if (this.slideCooldownTimer > 0 && safeGameDt > 0) {
      this.slideCooldownTimer = Math.max(0, this.slideCooldownTimer - safeGameDt);
    }
    if (this.slamCooldownTimer > 0 && safeGameDt > 0) {
      this.slamCooldownTimer = Math.max(0, this.slamCooldownTimer - safeGameDt);
    }
    if (this._wallCooldownTimer > 0 && safeGameDt > 0) {
      this._wallCooldownTimer = Math.max(0, this._wallCooldownTimer - safeGameDt);
    }
    if (this._aegisIframes > 0 && safeRealDt > 0) {
      this._aegisIframes = Math.max(0, this._aegisIframes - safeRealDt);
    }

    // 4. Jump buffer & coyote timers
    if (this.input.jumpPressed) {
      this.jumpBufferTimer = PLAYER_CONFIG.jumpBuffer;
    } else if (this.jumpBufferTimer > 0 && safeGameDt > 0) {
      this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - safeGameDt);
    }

    if (this.isGrounded) {
      this.coyoteTimer = PLAYER_CONFIG.coyoteTime;
      this._wallCooldownTimer = 0;
      this._lastWallCollider = null;
    } else if (this.coyoteTimer > 0 && safeGameDt > 0) {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - safeGameDt);
    }

    // 4b. Grapple target acquisition & Kinetic Grapple / Crystal Yank (E key)
    const grappleTarget = this._updateGrappleTarget(parkourContext);
    if (
      this.input.grapplePressed &&
      this.grappleCharges > 0 &&
      !this.isGrappling &&
      grappleTarget.valid
    ) {
      this._endWallRun();
      this.isDashing = false;
      this.isSliding = false;
      this.isSlamming = false;
      this.isGrounded = false;
      this.coyoteTimer = 0;

      this.grappleCharges--;
      if (this.grappleCooldownTimer <= 0) {
        this.grappleCooldownTimer = grappleCooldown;
      }

      this.isGrappling = true;
      this._grappleTimer = 0;
      this._grappleType = grappleTarget.type;
      this._grappleEnemy = grappleTarget.enemy;
      this._grappleEnd.copy(grappleTarget.pos);

      const grappleSpeed = PLAYER_CONFIG.grappleSpeed ?? 29.0;
      this._grappleMaxDuration = Math.min(0.78, Math.max(0.24, grappleTarget.dist / grappleSpeed + 0.12));

      this.getEyePosition(this._eyePos);
      this._toTarget.subVectors(this._grappleEnd, this._eyePos);
      const tLenSq = this._toTarget.lengthSq();
      if (tLenSq > 1e-8) {
        this._toTarget.multiplyScalar(1 / Math.sqrt(tLenSq));
      } else {
        this._toTarget.copy(this._forward);
      }

      this.velocity.set(
        this._toTarget.x * grappleSpeed,
        this._toTarget.y * grappleSpeed + (grappleTarget.type === 'enemy' ? 1.2 : 2.2),
        this._toTarget.z * grappleSpeed
      );

      // Enemy grapple: yank/stun/disarm light enemies & reload firearm if doubleGrapple
      if (grappleTarget.type === 'enemy' && grappleTarget.enemy) {
        const em = parkourContext && parkourContext.enemyManager;
        if (em && typeof em.yankEnemy === 'function') {
          em.yankEnemy(grappleTarget.enemy);
        }
        if (
          this.modifiers.doubleGrapple &&
          parkourContext &&
          parkourContext.weaponSystem &&
          typeof parkourContext.weaponSystem.reloadHeldWeapon === 'function'
        ) {
          parkourContext.weaponSystem.reloadHeldWeapon();
        }
      }

      this._grapplePayload.type = grappleTarget.type;
      this._grapplePayload.isEnemy = grappleTarget.type === 'enemy';
      bus.emit('player:grapple', this._grapplePayload);
      bus.emit('postfx:pulse', { type: 'dash', intensity: 0.78 });
      this.addFovPunch(4.5);
      this.timeSystem.pulseAction(0.24, 1.0);
    }

    // Grapple jump-cancel sling
    if (this.isGrappling && this.input.jumpPressed && this._grappleTimer > 0.04) {
      this._endGrapple(true);
      this.velocity.y = Math.max(this.velocity.y, PLAYER_CONFIG.jumpSpeed);
      this.jumpBufferTimer = 0;
      bus.emit('player:jump', { grappleSling: true });
      this.timeSystem.pulseAction(0.18, 0.95);
    }

    // 5. Kinetic Dash trigger (Shift)
    if (this.input.dashPressed && this.dashCharges > 0 && !this.isDashing) {
      if (wishLenSq > 1e-6) {
        this._dashDir.copy(this._wishDir);
      } else {
        this._dashDir.copy(this._forward);
      }
      this._endWallRun();
      this._endGrapple(false);
      this.isSlamming = false;
      this.isDashing = true;
      this.dashTimer = PLAYER_CONFIG.dashDuration;
      this.isSliding = false;
      this.dashCharges--;
      if (this.dashCooldownTimer <= 0) {
        this.dashCooldownTimer = dashCooldown;
      }

      this.velocity.x = this._dashDir.x * PLAYER_CONFIG.dashSpeed;
      this.velocity.z = this._dashDir.z * PLAYER_CONFIG.dashSpeed;
      this.velocity.y = Math.max(0, this.velocity.y);

      bus.emit('player:dash', { dirX: this._dashDir.x, dirZ: this._dashDir.z });
      bus.emit('postfx:pulse', { type: 'dash', intensity: 1.0 });
      this.timeSystem.pulseAction();
    }

    // 6a. Ground Slam trigger (C / Ctrl while airborne & elevated)
    let slamTriggeredThisFrame = false;
    if (
      this.input.slidePressed &&
      !this.isGrounded &&
      this.position.y > SLAM_MIN_HEIGHT &&
      !this.isSlamming &&
      this.slamCooldownTimer <= 0
    ) {
      this._endWallRun();
      this._endGrapple(false);
      this.isDashing = false;
      this.isSliding = false;
      this.isSlamming = true;
      this.slamCooldownTimer = this._getSlamCooldown();
      this.velocity.y = PLAYER_CONFIG.slamSpeed ?? -29.0;
      this.velocity.x *= 0.35;
      this.velocity.z *= 0.35;
      slamTriggeredThisFrame = true;

      bus.emit('player:slam_start', { position: this.position });
      this.timeSystem.pulseAction(0.26, 1.0);
    }

    // 6b. Ground Slide trigger (C / ControlLeft when grounded or low)
    if (
      !slamTriggeredThisFrame &&
      this.input.slidePressed &&
      !this.isSliding &&
      !this.isDashing &&
      !this.isSlamming &&
      !this.isGrappling &&
      this.slideCooldownTimer <= 0 &&
      (this.isGrounded || this.position.y <= SLAM_MIN_HEIGHT)
    ) {
      const horizLenSq = this.velocity.x * this.velocity.x + this.velocity.z * this.velocity.z;
      if (wishLenSq > 1e-6) {
        this._slideDir.copy(this._wishDir);
      } else if (horizLenSq > 0.25) {
        const inv = 1 / Math.sqrt(horizLenSq);
        this._slideDir.set(this.velocity.x * inv, 0, this.velocity.z * inv);
      } else {
        this._slideDir.copy(this._forward);
      }

      this._endWallRun();
      this.isSliding = true;
      this.slideTimer = PLAYER_CONFIG.slideDuration;
      this.slideCooldownTimer = PLAYER_CONFIG.slideCooldown;

      this.velocity.x = this._slideDir.x * PLAYER_CONFIG.slideSpeed;
      this.velocity.z = this._slideDir.z * PLAYER_CONFIG.slideSpeed;

      bus.emit('player:slide', {});
      this.timeSystem.pulseAction();
    }

    // 7a. Wall-Run detection & Wall-Kick (before ground jump check)
    this._tryWallRunAndKick(safeGameDt);

    // 7b. Standard Ground / Coyote Jump trigger
    if (
      !this.isWallRunning &&
      !this.isGrappling &&
      this.jumpBufferTimer > 0 &&
      (this.isGrounded || this.coyoteTimer > 0)
    ) {
      this.velocity.y = PLAYER_CONFIG.jumpSpeed;
      this.isGrounded = false;
      this.coyoteTimer = 0;
      this.jumpBufferTimer = 0;
      if (this.isSliding) {
        this.isSliding = false;
      }
      bus.emit('player:jump', {});
      this.timeSystem.pulseAction(0.18, 0.9);
    }

    // 8. Step movement & physics in gameDt
    if (safeGameDt > 0) {
      if (this.isGrappling) {
        this._grappleTimer += safeGameDt;
        if (this._grappleType === 'enemy' && this._grappleEnemy && this._grappleEnemy.alive) {
          const scale = this._grappleEnemy.arch ? this._grappleEnemy.arch.scale : 1.0;
          this._grappleEnd.set(
            this._grappleEnemy.pos.x,
            this._grappleEnemy.pos.y + 1.05 * scale,
            this._grappleEnemy.pos.z
          );
        }

        this.getEyePosition(this._eyePos);
        this._toTarget.subVectors(this._grappleEnd, this._eyePos);
        const remDistSq = this._toTarget.lengthSq();
        const stopDist = this._grappleType === 'enemy' ? 2.4 : 1.95;

        if (remDistSq <= stopDist * stopDist || this._grappleTimer >= this._grappleMaxDuration) {
          this._endGrapple(true);
        } else {
          const invDist = 1 / Math.sqrt(remDistSq);
          const gSpd = PLAYER_CONFIG.grappleSpeed ?? 29.0;
          this.velocity.set(
            this._toTarget.x * invDist * gSpd,
            this._toTarget.y * invDist * gSpd,
            this._toTarget.z * invDist * gSpd
          );
        }
      } else if (this.isSlamming) {
        const slamSpd = PLAYER_CONFIG.slamSpeed ?? -29.0;
        this.velocity.y = Math.min(this.velocity.y, slamSpd);
        if (wishLenSq > 1e-6) {
          this.velocity.x += this._wishDir.x * 6.0 * safeGameDt;
          this.velocity.z += this._wishDir.z * 6.0 * safeGameDt;
        }
      } else if (this.isDashing) {
        this.dashTimer -= safeGameDt;
        this.velocity.x = this._dashDir.x * PLAYER_CONFIG.dashSpeed;
        this.velocity.z = this._dashDir.z * PLAYER_CONFIG.dashSpeed;
        this.velocity.y = 0;
        if (this.dashTimer <= 0) {
          this.isDashing = false;
          this.dashTimer = 0;
          this.velocity.x *= 0.55;
          this.velocity.z *= 0.55;
        }
      } else if (this.isWallRunning) {
        // Project camera forward onto wall plane for smooth wall tangent boost
        const dot = this._forward.x * this._wallNormal.x + this._forward.z * this._wallNormal.z;
        let tx = this._forward.x - this._wallNormal.x * dot;
        let tz = this._forward.z - this._wallNormal.z * dot;
        const tLenSq = tx * tx + tz * tz;
        if (tLenSq > 1e-6) {
          const invT = 1 / Math.sqrt(tLenSq);
          tx *= invT;
          tz *= invT;
        } else {
          tx = -this.wallRunSide * this._wallNormal.z;
          tz = this.wallRunSide * this._wallNormal.x;
        }
        this._wallTangent.set(tx, 0, tz);

        const wallSpeed = Math.min(
          14.5,
          Math.max(Math.hypot(this.velocity.x, this.velocity.z), PLAYER_CONFIG.wallRunSpeed ?? 10.6)
        );
        this.velocity.x = tx * wallSpeed;
        this.velocity.z = tz * wallSpeed;

        const wallGravity = PLAYER_CONFIG.wallRunGravity ?? 5.2;
        this.velocity.y -= wallGravity * safeGameDt;
        if (this.velocity.y < -3.2) this.velocity.y = -3.2;
      } else if (this.isSliding) {
        this.slideTimer -= safeGameDt;
        const slideDecay = Math.exp(-1.8 * safeGameDt);
        this.velocity.x *= slideDecay;
        this.velocity.z *= slideDecay;
        if (wishLenSq > 1e-6) {
          this.velocity.x += this._wishDir.x * 8.0 * safeGameDt;
          this.velocity.z += this._wishDir.z * 8.0 * safeGameDt;
        }
        this.velocity.y -= PLAYER_CONFIG.gravity * safeGameDt;

        if (this.slideTimer <= 0) {
          if (
            this.physics._hasSpaceAt(
              this.position.x,
              this.position.y,
              this.position.z,
              PLAYER_CONFIG.radius,
              PLAYER_CONFIG.height
            )
          ) {
            this.isSliding = false;
            this.slideTimer = 0;
          } else {
            this.slideTimer = 0.05;
          }
        }
      } else {
        // Ground friction & acceleration / air control
        if (this.isGrounded) {
          const speed = Math.hypot(this.velocity.x, this.velocity.z);
          if (speed > 1e-4) {
            const drop = speed * PLAYER_CONFIG.friction * safeGameDt;
            const newSpeed = Math.max(0, speed - drop);
            const ratio = newSpeed / speed;
            this.velocity.x *= ratio;
            this.velocity.z *= ratio;
          }
          if (wishLenSq > 1e-6) {
            const add = PLAYER_CONFIG.groundAccel * safeGameDt;
            this.velocity.x += this._wishDir.x * add;
            this.velocity.z += this._wishDir.z * add;
            const newHoriz = Math.hypot(this.velocity.x, this.velocity.z);
            if (newHoriz > PLAYER_CONFIG.moveSpeed) {
              const clampRatio = PLAYER_CONFIG.moveSpeed / newHoriz;
              this.velocity.x *= clampRatio;
              this.velocity.z *= clampRatio;
            }
          }
        } else {
          if (wishLenSq > 1e-6) {
            const curDot = this.velocity.x * this._wishDir.x + this.velocity.z * this._wishDir.z;
            const addSpeed = Math.max(0, PLAYER_CONFIG.moveSpeed - curDot);
            const accel = Math.min(addSpeed, PLAYER_CONFIG.airAccel * safeGameDt);
            this.velocity.x += this._wishDir.x * accel;
            this.velocity.z += this._wishDir.z * accel;
          }
          this.velocity.y -= PLAYER_CONFIG.gravity * safeGameDt;
        }
      }

      const capsuleHeight = this.isSliding ? PLAYER_CONFIG.slideHeight : PLAYER_CONFIG.height;
      const moveRes = this.physics.moveCapsule(
        this.position,
        this.velocity,
        PLAYER_CONFIG.radius,
        capsuleHeight,
        safeGameDt,
        0.48
      );
      this.isGrounded = moveRes.grounded;

      if (this.isDashing && moveRes.hitWall) {
        this.velocity.x *= 0.5;
        this.velocity.z *= 0.5;
      }

      if (this.isGrappling && moveRes.hitWall && this._grappleTimer > 0.12) {
        this._endGrapple(true);
      }

      if (this.isGrounded) {
        this._wallCooldownTimer = 0;
        this._lastWallCollider = null;
        if (this.isWallRunning) {
          this._endWallRun();
        }
        if (this.isSlamming) {
          this.isSlamming = false;
          const radius = this.modifiers.shockwaveSlam
            ? 9.75
            : (PLAYER_CONFIG.slamRadius ?? 6.5);
          this._slamLandPos.copy(this.position);
          this._slamLandPayload.radius = radius;

          bus.emit('player:slam_land', this._slamLandPayload);
          bus.emit('shatter:spawn', {
            position: this._slamLandPos,
            direction: this._upVec,
            count: 28,
            color: PALETTE.cyan,
            speed: 12.0,
            scale: 0.95,
          });
          bus.emit('hitstop:trigger', { duration: 0.028 });
          bus.emit('postfx:pulse', { type: 'deflect', intensity: 0.85 });
          this.addFovPunch(6.5);
        }
      }
    }

    // 9. Smooth camera eye height, FOV punch, and strafe/wall-run roll using realDt
    const targetEyeHeight = this.isSliding
      ? PLAYER_CONFIG.slideEyeHeight
      : PLAYER_CONFIG.eyeHeight;
    const eyeAlpha = 1 - Math.exp(-18 * safeRealDt);
    this.currentEyeHeight += (targetEyeHeight - this.currentEyeHeight) * eyeAlpha;

    if (Math.abs(this._fovPunch) > 0.01) {
      this._fovPunch *= Math.exp(-14 * safeRealDt);
      if (Math.abs(this._fovPunch) < 0.02) this._fovPunch = 0;
    }

    const parkourFovAdd = this.isDashing
      ? PLAYER_CONFIG.dashFovAdd
      : this.isGrappling
        ? 9
        : this.isSlamming
          ? 7
          : this.isWallRunning
            ? 6
            : this.isSliding
              ? PLAYER_CONFIG.slideFovAdd
              : 0;

    const targetFov = this.baseFov + parkourFovAdd + this._fovPunch;
    const fovAlpha = 1 - Math.exp(-14 * safeRealDt);
    this.currentFov += (targetFov - this.currentFov) * fovAlpha;

    const strafeVel = this.velocity.x * this._right.x + this.velocity.z * this._right.z;
    const strafeRatio = Math.max(-1, Math.min(1, strafeVel / PLAYER_CONFIG.moveSpeed));
    const targetRoll = this.isWallRunning
      ? this.wallRunSide * (PLAYER_CONFIG.wallRunTiltRad ?? 0.21)
      : -strafeRatio * PLAYER_CONFIG.strafeTiltRad;
    const rollAlpha = 1 - Math.exp(-12 * safeRealDt);
    this.currentRoll += (targetRoll - this.currentRoll) * rollAlpha;

    this._syncCamera();
    this._syncTetherVisual(scene);

    // 10. Report activity to TimeSystem every frame
    const horizSpeed = Math.hypot(this.velocity.x, this.velocity.z);
    const speedRatio = Math.min(1, horizSpeed / PLAYER_CONFIG.moveSpeed);
    const inputRatio = wishLenSq > 1e-6 ? 0.55 : 0;
    const moveRatio = Math.max(
      speedRatio,
      inputRatio,
      this.isWallRunning || this.isGrappling || this.isSlamming ? 0.95 : 0
    );

    this.timeSystem.reportActivity({
      moveRatio,
      lookSpeed,
      isDashing: this.isDashing || this.isGrappling || this.isSlamming,
      isSliding: this.isSliding || this.isWallRunning,
    });
  }

  _syncCamera() {
    this.camera.position.set(
      this.position.x,
      this.position.y + this.currentEyeHeight,
      this.position.z
    );
    this._euler.set(this.pitch, this.yaw, this.currentRoll, 'YXZ');
    this.camera.quaternion.setFromEuler(this._euler);
    if (Math.abs(this.camera.fov - this.currentFov) > 0.04) {
      this.camera.fov = this.currentFov;
      this.camera.updateProjectionMatrix();
    }
  }

  getEyePosition(outVec) {
    outVec.set(this.position.x, this.position.y + this.currentEyeHeight, this.position.z);
    return outVec;
  }

  getForwardDir(outVec) {
    const cosP = Math.cos(this.pitch);
    outVec.set(
      -Math.sin(this.yaw) * cosP,
      Math.sin(this.pitch),
      -Math.cos(this.yaw) * cosP
    );
    const lenSq = outVec.lengthSq();
    if (lenSq > 1e-8) {
      outVec.multiplyScalar(1 / Math.sqrt(lenSq));
    } else {
      outVec.set(0, 0, -1);
    }
    return outVec;
  }

  getActiveTether() {
    return this._activeTether;
  }

  getGrappleTarget() {
    return this._grappleTarget.valid ? this._grappleTarget : null;
  }

  getParkourHUDState() {
    const grappleMax = this._getGrappleCooldown();
    const slamMax = this._getSlamCooldown();
    const s = this._parkourHudState;
    s.grappleCooldownNorm =
      this.grappleCharges > 0
        ? 1
        : Math.max(0, Math.min(1, grappleMax > 1e-5 ? 1 - this.grappleCooldownTimer / grappleMax : 1));
    s.slamCooldownNorm =
      this.slamCooldownTimer <= 0
        ? 1
        : Math.max(0, Math.min(1, slamMax > 1e-5 ? 1 - this.slamCooldownTimer / slamMax : 1));
    s.aegisActive = this.aegisActive;
    s.isWallRunning = this.isWallRunning;
    s.isGrappling = this.isGrappling;
    s.isSlamming = this.isSlamming;
    s.grappleTargetLabel =
      this.grappleCharges > 0 &&
      !this.isGrappling &&
      this.grappleCooldownTimer <= 0 &&
      this._grappleTarget.valid &&
      (this._grappleTarget.type === 'anchor' || this._grappleTarget.type === 'enemy')
        ? this._grappleTarget.label
        : null;
    return s;
  }

  getCapsule() {
    this._capsule.height = this.isSliding ? PLAYER_CONFIG.slideHeight : PLAYER_CONFIG.height;
    return this._capsule;
  }

  isInvulnerable() {
    return (
      this.isDead ||
      this._aegisIframes > 0 ||
      (this.isDashing && this.modifiers.blinkDash)
    );
  }

  kill(sourcePos) {
    if (this.isDead) return;

    // Vampiric / Aegis Shield absorbs 1 fatal hit with cyan crystal shatter!
    if (this.aegisActive) {
      this.aegisActive = false;
      this._aegisIframes = 0.65;
      this.getEyePosition(this._aegisPos);
      bus.emit('shatter:spawn', {
        position: this._aegisPos,
        direction: this._forward,
        count: 24,
        color: PALETTE.cyan,
        speed: 11.0,
        scale: 0.85,
      });
      bus.emit('shield:shattered', {
        position: this._aegisPos,
        direction: this._forward,
        isPlayer: true,
      });
      bus.emit('hitstop:trigger', { duration: 0.045 });
      bus.emit('postfx:pulse', { type: 'deflect', intensity: 1.0 });
      this.addFovPunch(5.0);
      return;
    }

    this._endWallRun();
    this._endGrapple(false);
    this.isSlamming = false;
    this.isDead = true;
    this.deathTimer = 0;
    this.isDashing = false;
    this.isSliding = false;
    if (sourcePos) {
      this._deathSourcePos.set(sourcePos.x || 0, sourcePos.y || 0, sourcePos.z || 0);
    }
    bus.emit('player:died', { sourcePos: sourcePos ? this._deathSourcePos : null });
    bus.emit('postfx:pulse', { type: 'death', intensity: 1 });
  }

  dispose() {
    if (this._tetherScene && this._tetherGroup && this._tetherGroup.parent === this._tetherScene) {
      this._tetherScene.remove(this._tetherGroup);
    }
    if (this._tetherOuterGeo) this._tetherOuterGeo.dispose();
    if (this._tetherCoreGeo) this._tetherCoreGeo.dispose();
    if (this._tetherOuterMat) this._tetherOuterMat.dispose();
    if (this._tetherCoreMat) this._tetherCoreMat.dispose();
    this._tetherScene = null;
    this._tetherGroup = null;
  }
}
