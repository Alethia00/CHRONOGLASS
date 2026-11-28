import * as THREE from 'three';
import { PALETTE } from '../config.js';
import { bus } from '../core/EventBus.js';

const MAX_FRAMES = 480;
const SAMPLE_INTERVAL = 1 / 30;
const MAX_ENEMIES_PER_FRAME = 24;
const MAX_BOSS_ENTITIES_PER_FRAME = 6;
const MAX_PROJS_PER_FRAME = 192;
const MAX_WEAPONS_PER_FRAME = 24;
const MAX_EVENTS = 240;

function createFrameSlot() {
  const enemies = new Array(MAX_ENEMIES_PER_FRAME);
  for (let i = 0; i < MAX_ENEMIES_PER_FRAME; i++) {
    enemies[i] = {
      x: 0,
      y: 0,
      z: 0,
      yaw: 0,
      scale: 1,
      archetypeId: 'STRIKER',
      hasShield: false,
      stunned: false,
    };
  }

  const bossEntities = new Array(MAX_BOSS_ENTITIES_PER_FRAME);
  for (let i = 0; i < MAX_BOSS_ENTITIES_PER_FRAME; i++) {
    bossEntities[i] = {
      bossId: 'WARDEN',
      x: 0,
      y: 0,
      z: 0,
      yaw: 0,
      scale: 1.5,
      phase: 1,
      shielded: false,
    };
  }

  const projectiles = new Array(MAX_PROJS_PER_FRAME);
  for (let i = 0; i < MAX_PROJS_PER_FRAME; i++) {
    projectiles[i] = {
      x: 0,
      y: 0,
      z: 0,
      dx: 0,
      dy: 0,
      dz: -1,
      color: PALETTE.enemyBullet,
      isGrenade: false,
    };
  }

  const weapons = new Array(MAX_WEAPONS_PER_FRAME);
  for (let i = 0; i < MAX_WEAPONS_PER_FRAME; i++) {
    weapons[i] = {
      x: 0,
      y: 0,
      z: 0,
      rx: 0,
      ry: 0,
      rz: 0,
      id: 'PISTOL',
    };
  }

  return {
    time: 0,
    camX: 0,
    camY: 1.6,
    camZ: 0,
    qx: 0,
    qy: 0,
    qz: 0,
    qw: 1,
    fov: 95,
    tetherActive: false,
    tetherSX: 0,
    tetherSY: 0,
    tetherSZ: 0,
    tetherEX: 0,
    tetherEY: 0,
    tetherEZ: 0,
    enemyCount: 0,
    enemies,
    bossCount: 0,
    bossEntities,
    projCount: 0,
    projectiles,
    weaponCount: 0,
    weapons,
  };
}

function createEventSlot() {
  return {
    type: 'shatter',
    time: 0,
    px: 0,
    py: 0,
    pz: 0,
    dx: 0,
    dy: 1,
    dz: 0,
    count: 16,
    color: PALETTE.crimson,
    speed: 10,
    scale: 0.15,
  };
}

function shortestYawLerp(a, b, t) {
  let diff = b - a;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

export class ReplaySystem {
  constructor(scene, camera, materials) {
    this.scene = scene;
    this.camera = camera;
    this.materials = materials;

    this._frames = new Array(MAX_FRAMES);
    for (let i = 0; i < MAX_FRAMES; i++) {
      this._frames[i] = createFrameSlot();
    }

    this._events = new Array(MAX_EVENTS);
    for (let i = 0; i < MAX_EVENTS; i++) {
      this._events[i] = createEventSlot();
    }

    this._writeIdx = 0;
    this._frameCount = 0;
    this._recordTime = 0;
    this._sampleAccum = 0;

    this._eventWriteIdx = 0;
    this._eventCount = 0;

    this.isRecording = false;
    this.isPlaying = false;

    this._playStartTime = 0;
    this._playDuration = 0;
    this._playhead = 0;
    this._prevPlayhead = 0;
    this._orderedFrames = [];
    this._orderedEvents = [];
    this._nextEventCursor = 0;
    this._animClock = 0;

    // Lightweight pooled proxy meshes for playback
    this.replayGroup = new THREE.Group();
    this.replayGroup.name = 'ChronoReplayGroup';
    this.replayGroup.visible = false;
    if (this.scene) {
      this.scene.add(this.replayGroup);
    }

    // Shared V3 faceted low-poly crystal geometries for replay proxies
    this._chestGeo = new THREE.CylinderGeometry(0.26, 0.14, 0.44, 6);
    this._pelvisGeo = new THREE.CylinderGeometry(0.14, 0.19, 0.22, 6);
    this._coreGeo = new THREE.OctahedronGeometry(0.11, 0);
    this._headGeo = new THREE.OctahedronGeometry(0.17, 0);
    this._shoulderGeo = new THREE.OctahedronGeometry(0.11, 0);
    this._armGeo = new THREE.CylinderGeometry(0.064, 0.046, 0.46, 5);
    this._legGeo = new THREE.CylinderGeometry(0.082, 0.054, 0.66, 5);
    this._crestGeo = new THREE.ConeGeometry(0.075, 0.24, 4);
    this._hexShieldGeo = new THREE.CylinderGeometry(0.55, 0.55, 0.06, 6);
    this._hexShieldGeo.rotateX(Math.PI * 0.5);
    this._hexShieldRimGeo = new THREE.TorusGeometry(0.56, 0.024, 4, 6);
    this._droneEyeGeo = new THREE.OctahedronGeometry(0.34, 0);
    this._droneRingGeo = new THREE.TorusGeometry(0.58, 0.042, 5, 8);
    this._heavyArmorGeo = new THREE.CylinderGeometry(0.32, 0.25, 0.42, 6);
    this._bossIcoGeo = new THREE.IcosahedronGeometry(0.88, 0);
    this._bossRingOuterGeo = new THREE.TorusGeometry(1.55, 0.07, 6, 12);
    this._bossRingMidGeo = new THREE.TorusGeometry(1.22, 0.05, 6, 10);
    this._bossBarrierGeo = new THREE.IcosahedronGeometry(1.82, 1);
    this._pylonColGeo = new THREE.CylinderGeometry(0.36, 0.50, 2.35, 6);
    this._weaponTorusGeo = new THREE.TorusGeometry(0.125, 0.014, 6, 14);
    this._tetherOuterGeo = new THREE.CylinderGeometry(0.032, 0.032, 1, 6, 1, true);
    this._tetherCoreGeo = new THREE.CylinderGeometry(0.012, 0.012, 1, 6, 1, true);
    this._projGeo = new THREE.OctahedronGeometry(0.08, 0);
    this._projGeo.scale(0.85, 0.85, 2.8);
    this._unitBoxGeo = new THREE.BoxGeometry(1, 1, 1);

    this._enemyProxyMat = new THREE.MeshPhysicalMaterial({
      color: PALETTE.crimson,
      emissive: PALETTE.crimsonDark,
      emissiveIntensity: 0.48,
      roughness: 0.14,
      metalness: 0.15,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      flatShading: true,
    });
    this._enemyCoreMat = new THREE.MeshBasicMaterial({
      color: PALETTE.crimsonCore,
    });
    this._shieldProxyMat = new THREE.MeshStandardMaterial({
      color: PALETTE.shieldBlue,
      emissive: PALETTE.shieldBlue,
      emissiveIntensity: 0.48,
      roughness: 0.12,
      metalness: 0.1,
      transparent: true,
      opacity: 0.52,
      side: THREE.DoubleSide,
      depthWrite: false,
      flatShading: true,
    });
    this._shieldRimMat = new THREE.MeshBasicMaterial({
      color: PALETTE.cyan,
    });
    this._visorMat = new THREE.MeshBasicMaterial({
      color: PALETTE.crimsonCore,
    });
    this._weaponObsidianMat = new THREE.MeshStandardMaterial({
      color: PALETTE.obsidian,
      roughness: 0.3,
      metalness: 0.8,
      flatShading: true,
    });
    this._weaponTitaniumMat = new THREE.MeshStandardMaterial({
      color: 0x687080,
      roughness: 0.28,
      metalness: 0.88,
      flatShading: true,
    });
    this._weaponGoldMat = new THREE.MeshStandardMaterial({
      color: PALETTE.gold,
      emissive: PALETTE.gold,
      emissiveIntensity: 0.5,
      roughness: 0.25,
      metalness: 0.85,
    });
    this._weaponCyanMat = new THREE.MeshStandardMaterial({
      color: PALETTE.cyan,
      emissive: PALETTE.cyan,
      emissiveIntensity: 0.9,
      roughness: 0.18,
      metalness: 0.35,
    });
    this._weaponAmberMat = new THREE.MeshStandardMaterial({
      color: PALETTE.amber,
      emissive: PALETTE.amber,
      emissiveIntensity: 0.8,
      roughness: 0.22,
      metalness: 0.35,
    });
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
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });

    // Replay grapple tether proxy
    this._tetherProxy = this._createTetherProxy();
    this._tetherProxy.group.visible = false;
    this.replayGroup.add(this._tetherProxy.group);

    this._enemyProxies = [];
    for (let i = 0; i < MAX_ENEMIES_PER_FRAME; i++) {
      const proxy = this._createEnemyProxy();
      proxy.group.visible = false;
      this.replayGroup.add(proxy.group);
      this._enemyProxies.push(proxy);
    }

    this._bossProxies = [];
    for (let i = 0; i < MAX_BOSS_ENTITIES_PER_FRAME; i++) {
      const proxy = this._createBossProxy();
      proxy.group.visible = false;
      this.replayGroup.add(proxy.group);
      this._bossProxies.push(proxy);
    }

    this._projProxies = [];
    for (let i = 0; i < MAX_PROJS_PER_FRAME; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: PALETTE.enemyBullet });
      const mesh = new THREE.Mesh(this._projGeo, mat);
      mesh.visible = false;
      this.replayGroup.add(mesh);
      this._projProxies.push({ mesh, mat });
    }

    this._weaponProxies = [];
    for (let i = 0; i < MAX_WEAPONS_PER_FRAME; i++) {
      const proxy = this._createWeaponProxy();
      proxy.group.visible = false;
      this.replayGroup.add(proxy.group);
      this._weaponProxies.push(proxy);
    }

    // Zero-GC scratch objects for interpolation
    this._quatA = new THREE.Quaternion();
    this._quatB = new THREE.Quaternion();
    this._tetherQuat = new THREE.Quaternion();
    this._upVec = new THREE.Vector3(0, 1, 0);
    this._tetherStart = new THREE.Vector3();
    this._tetherEnd = new THREE.Vector3();
    this._tetherDelta = new THREE.Vector3();
    this._tetherMid = new THREE.Vector3();
    this._tetherDir = new THREE.Vector3();
    this._lookTarget = new THREE.Vector3();
    this._evtPos = new THREE.Vector3();
    this._evtDir = new THREE.Vector3();
    this._evtStart = new THREE.Vector3();
    this._evtEnd = new THREE.Vector3();

    this._unsubShatter = bus.on('shatter:spawn', (payload) => {
      if (!this.isRecording || this.isPlaying || !payload) return;
      const slot = this._events[this._eventWriteIdx];
      this._eventWriteIdx = (this._eventWriteIdx + 1) % MAX_EVENTS;
      this._eventCount = Math.min(MAX_EVENTS, this._eventCount + 1);

      slot.type = 'shatter';
      slot.time = this._recordTime;
      const p = payload.position;
      const d = payload.direction;
      slot.px = p ? p.x || 0 : 0;
      slot.py = p ? p.y || 0 : 0;
      slot.pz = p ? p.z || 0 : 0;
      slot.dx = d ? d.x || 0 : 0;
      slot.dy = d ? d.y || 0 : 1;
      slot.dz = d ? d.z || 0 : 0;
      slot.count = payload.count || 16;
      slot.color = payload.color !== undefined ? payload.color : PALETTE.crimson;
      slot.speed = payload.speed || 10;
      slot.scale = payload.scale || 0.15;
    });

    this._unsubBeam = bus.on('railgun:beam', (payload) => {
      if (!this.isRecording || this.isPlaying || !payload) return;
      const slot = this._events[this._eventWriteIdx];
      this._eventWriteIdx = (this._eventWriteIdx + 1) % MAX_EVENTS;
      this._eventCount = Math.min(MAX_EVENTS, this._eventCount + 1);

      slot.type = 'beam';
      slot.time = this._recordTime;
      const s = payload.start;
      const e = payload.end;
      slot.px = s ? s.x || 0 : 0;
      slot.py = s ? s.y || 0 : 0;
      slot.pz = s ? s.z || 0 : 0;
      slot.dx = e ? e.x || 0 : 0;
      slot.dy = e ? e.y || 0 : 0;
      slot.dz = e ? e.z || 0 : 0;
      slot.color = payload.color !== undefined ? payload.color : PALETTE.cyan;
    });

    this._unsubBossPhase = bus.on('boss:phase_break', (payload) => {
      if (!this.isRecording || this.isPlaying || !payload) return;
      const slot = this._events[this._eventWriteIdx];
      this._eventWriteIdx = (this._eventWriteIdx + 1) % MAX_EVENTS;
      this._eventCount = Math.min(MAX_EVENTS, this._eventCount + 1);

      slot.type = 'boss_burst';
      slot.time = this._recordTime;
      const p = payload.position;
      slot.px = p ? p.x || 0 : 0;
      slot.py = p ? p.y || 1.5 : 1.5;
      slot.pz = p ? p.z || 0 : 0;
      slot.count = 24;
      slot.color = PALETTE.cyan;
      slot.speed = 13.0;
      slot.scale = 0.18;
    });

    this._unsubBossDefeat = bus.on('boss:defeated', (payload) => {
      if (!this.isRecording || this.isPlaying || !payload) return;
      const slot = this._events[this._eventWriteIdx];
      this._eventWriteIdx = (this._eventWriteIdx + 1) % MAX_EVENTS;
      this._eventCount = Math.min(MAX_EVENTS, this._eventCount + 1);

      slot.type = 'boss_burst';
      slot.time = this._recordTime;
      const p = payload.position;
      slot.px = p ? p.x || 0 : 0;
      slot.py = p ? p.y || 1.8 : 1.8;
      slot.pz = p ? p.z || 0 : 0;
      slot.count = 36;
      slot.color = PALETTE.gold;
      slot.speed = 15.0;
      slot.scale = 0.22;
    });
  }

  _createTetherProxy() {
    const group = new THREE.Group();
    const outer = new THREE.Mesh(this._tetherOuterGeo, this._tetherOuterMat);
    const core = new THREE.Mesh(this._tetherCoreGeo, this._tetherCoreMat);
    outer.frustumCulled = false;
    core.frustumCulled = false;
    group.add(outer, core);
    return { group, outer, core };
  }

  _createEnemyProxy() {
    const g = new THREE.Group();

    // Humanoid crystal body
    const humanoidBody = new THREE.Group();
    const chest = new THREE.Mesh(this._chestGeo, this._enemyProxyMat);
    chest.position.set(0, 1.14, 0);

    const core = new THREE.Mesh(this._coreGeo, this._enemyCoreMat);
    core.position.set(0, 1.14, 0.14);
    core.scale.set(0.65, 1.35, 0.45);

    const pelvis = new THREE.Mesh(this._pelvisGeo, this._enemyProxyMat);
    pelvis.position.set(0, 0.80, 0);

    const head = new THREE.Mesh(this._headGeo, this._enemyProxyMat);
    head.position.set(0, 1.56, 0);
    head.scale.set(0.92, 1.2, 0.96);

    const shoulderL = new THREE.Mesh(this._shoulderGeo, this._enemyProxyMat);
    shoulderL.position.set(0.31, 1.30, 0);
    shoulderL.scale.set(1.15, 0.78, 0.95);

    const shoulderR = new THREE.Mesh(this._shoulderGeo, this._enemyProxyMat);
    shoulderR.position.set(-0.31, 1.30, 0);
    shoulderR.scale.set(1.15, 0.78, 0.95);

    const armL = new THREE.Mesh(this._armGeo, this._enemyProxyMat);
    armL.position.set(0.33, 1.04, 0.05);
    armL.rotation.z = -0.1;

    const armR = new THREE.Mesh(this._armGeo, this._enemyProxyMat);
    armR.position.set(-0.32, 1.12, 0.18);
    armR.rotation.x = -Math.PI * 0.4;

    const legL = new THREE.Mesh(this._legGeo, this._enemyProxyMat);
    legL.position.set(0.14, 0.36, 0.03);
    legL.rotation.x = -0.06;

    const legR = new THREE.Mesh(this._legGeo, this._enemyProxyMat);
    legR.position.set(-0.14, 0.36, -0.03);
    legR.rotation.x = 0.06;

    humanoidBody.add(chest, core, pelvis, head, shoulderL, shoulderR, armL, armR, legL, legR);
    g.add(humanoidBody);

    // V3 Hovering Crystal Drone body (used when archetypeId === 'DRONE')
    const droneBody = new THREE.Group();
    droneBody.position.set(0, 0.48, 0);
    const droneEye = new THREE.Mesh(this._droneEyeGeo, this._enemyProxyMat);
    droneEye.scale.set(1.0, 1.18, 1.0);
    const droneIris = new THREE.Mesh(this._unitBoxGeo, this._visorMat);
    droneIris.scale.set(0.24, 0.10, 0.14);
    droneIris.position.set(0, 0.02, 0.30);
    const droneRing = new THREE.Mesh(this._droneRingGeo, this._weaponTitaniumMat);
    droneRing.rotation.x = Math.PI * 0.5;
    droneBody.add(droneEye, droneIris, droneRing);
    droneBody.visible = false;
    g.add(droneBody);

    // Enforcer beveled hexagonal crystal shield
    const shield = new THREE.Group();
    shield.position.set(0.06, 1.06, 0.48);
    const shieldPlate = new THREE.Mesh(this._hexShieldGeo, this._shieldProxyMat);
    const shieldRim = new THREE.Mesh(this._hexShieldRimGeo, this._shieldRimMat);
    shield.add(shieldPlate, shieldRim);
    shield.visible = false;
    g.add(shield);

    // Sniper visor + twin shoulder antenna fins
    const sniperAccents = new THREE.Group();
    const visor = new THREE.Mesh(this._unitBoxGeo, this._visorMat);
    visor.scale.set(0.24, 0.035, 0.08);
    visor.position.set(0, 1.58, 0.14);
    const finL = new THREE.Mesh(this._crestGeo, this._enemyProxyMat);
    finL.scale.set(0.5, 1.25, 0.5);
    finL.position.set(0.26, 1.48, -0.06);
    finL.rotation.z = -0.22;
    const finR = new THREE.Mesh(this._crestGeo, this._enemyProxyMat);
    finR.scale.set(0.5, 1.25, 0.5);
    finR.position.set(-0.26, 1.48, -0.06);
    finR.rotation.z = 0.22;
    sniperAccents.add(visor, finL, finR);
    sniperAccents.visible = false;
    g.add(sniperAccents);

    // Rusher forward-raked head crest + dual energy katanas
    const rusherAccents = new THREE.Group();
    const rusherCrest = new THREE.Mesh(this._crestGeo, this._enemyProxyMat);
    rusherCrest.position.set(0, 1.72, -0.04);
    rusherCrest.rotation.x = -0.45;
    const bladeL = new THREE.Mesh(this._unitBoxGeo, this._weaponCyanMat);
    bladeL.scale.set(0.022, 0.045, 0.85);
    bladeL.position.set(0.36, 0.96, 0.46);
    const bladeR = new THREE.Mesh(this._unitBoxGeo, this._weaponCyanMat);
    bladeR.scale.set(0.022, 0.045, 0.85);
    bladeR.position.set(-0.36, 1.06, 0.54);
    rusherAccents.add(rusherCrest, bladeL, bladeR);
    rusherAccents.visible = false;
    g.add(rusherAccents);

    // Breacher flared heavy shoulder pauldrons
    const breacherAccents = new THREE.Group();
    const pauldronL = new THREE.Mesh(this._shoulderGeo, this._enemyProxyMat);
    pauldronL.position.set(0.38, 1.36, 0);
    pauldronL.scale.set(1.55, 1.15, 1.35);
    const pauldronR = new THREE.Mesh(this._shoulderGeo, this._enemyProxyMat);
    pauldronR.position.set(-0.38, 1.36, 0);
    pauldronR.scale.set(1.55, 1.15, 1.35);
    breacherAccents.add(pauldronL, pauldronR);
    breacherAccents.visible = false;
    g.add(breacherAccents);

    // Enforcer heavy crown crest
    const enforcerAccents = new THREE.Group();
    const enfCrest = new THREE.Mesh(this._crestGeo, this._enemyProxyMat);
    enfCrest.position.set(0, 1.74, 0);
    enfCrest.scale.set(1.2, 0.95, 1.4);
    enforcerAccents.add(enfCrest);
    enforcerAccents.visible = false;
    g.add(enforcerAccents);

    // V3 Heavy Gunner armored chest plate + heavy gun
    const heavyAccents = new THREE.Group();
    const heavyChest = new THREE.Mesh(this._heavyArmorGeo, this._weaponObsidianMat);
    heavyChest.position.set(0, 1.16, 0.02);
    const heavyShoulderL = new THREE.Mesh(this._shoulderGeo, this._weaponObsidianMat);
    heavyShoulderL.position.set(0.42, 1.38, 0);
    heavyShoulderL.scale.set(1.85, 1.35, 1.65);
    const heavyShoulderR = new THREE.Mesh(this._shoulderGeo, this._weaponObsidianMat);
    heavyShoulderR.position.set(-0.42, 1.38, 0);
    heavyShoulderR.scale.set(1.85, 1.35, 1.65);
    const heavyGun = new THREE.Mesh(this._unitBoxGeo, this._weaponObsidianMat);
    heavyGun.scale.set(0.14, 0.13, 0.56);
    heavyGun.position.set(-0.24, 1.08, 0.44);
    heavyAccents.add(heavyChest, heavyShoulderL, heavyShoulderR, heavyGun);
    heavyAccents.visible = false;
    g.add(heavyAccents);

    return {
      group: g,
      humanoidBody,
      droneBody,
      droneRing,
      shield,
      sniperAccents,
      rusherAccents,
      breacherAccents,
      enforcerAccents,
      heavyAccents,
      activeArch: '',
    };
  }

  _createBossProxy() {
    const group = new THREE.Group();

    // 1. WARDEN sub-mesh (Armored Crystal Juggernaut)
    const warden = new THREE.Group();
    const wBody = new THREE.Mesh(this._chestGeo, this._enemyProxyMat);
    wBody.position.set(0, 1.05, 0);
    wBody.scale.set(1.9, 1.9, 1.8);
    const wHead = new THREE.Mesh(this._headGeo, this._enemyProxyMat);
    wHead.position.set(0, 1.72, 0.04);
    wHead.scale.set(1.35, 1.35, 1.35);
    const wPauldronL = new THREE.Mesh(this._shoulderGeo, this._weaponObsidianMat);
    wPauldronL.position.set(0.62, 1.38, 0);
    wPauldronL.scale.set(2.4, 1.8, 2.2);
    const wPauldronR = new THREE.Mesh(this._shoulderGeo, this._weaponObsidianMat);
    wPauldronR.position.set(-0.62, 1.38, 0);
    wPauldronR.scale.set(2.4, 1.8, 2.2);
    const wLegL = new THREE.Mesh(this._legGeo, this._enemyProxyMat);
    wLegL.position.set(0.25, 0.36, 0);
    wLegL.scale.set(1.8, 1.1, 1.8);
    const wLegR = new THREE.Mesh(this._legGeo, this._enemyProxyMat);
    wLegR.position.set(-0.25, 0.36, 0);
    wLegR.scale.set(1.8, 1.1, 1.8);
    const wShield = new THREE.Mesh(this._bossRingMidGeo, this._shieldProxyMat);
    wShield.position.set(0, 1.05, 0);
    wShield.rotation.x = Math.PI * 0.5;
    warden.add(wBody, wHead, wPauldronL, wPauldronR, wLegL, wLegR, wShield);
    warden.visible = false;

    // 2. PHANTOM sub-mesh (Obsidian Blade Duelist)
    const phantom = new THREE.Group();
    const pBody = new THREE.Mesh(this._chestGeo, this._weaponObsidianMat);
    pBody.position.set(0, 1.14, 0);
    pBody.scale.set(1.25, 1.35, 1.1);
    const pHead = new THREE.Mesh(this._headGeo, this._weaponObsidianMat);
    pHead.position.set(0, 1.66, 0.02);
    const pCrest = new THREE.Mesh(this._crestGeo, this._enemyProxyMat);
    pCrest.position.set(0, 1.88, -0.04);
    pCrest.rotation.x = -0.5;
    const pBladeL = new THREE.Mesh(this._unitBoxGeo, this._enemyCoreMat);
    pBladeL.scale.set(0.028, 0.055, 1.2);
    pBladeL.position.set(0.40, 0.96, 0.65);
    const pBladeR = new THREE.Mesh(this._unitBoxGeo, this._enemyCoreMat);
    pBladeR.scale.set(0.028, 0.055, 1.2);
    pBladeR.position.set(-0.40, 0.96, 0.65);
    const pLegL = new THREE.Mesh(this._legGeo, this._weaponObsidianMat);
    pLegL.position.set(0.16, 0.40, 0);
    const pLegR = new THREE.Mesh(this._legGeo, this._weaponObsidianMat);
    pLegR.position.set(-0.16, 0.40, 0);
    const pParryRing = new THREE.Mesh(this._hexShieldRimGeo, this._shieldRimMat);
    pParryRing.position.set(0, 1.15, 0.45);
    pParryRing.scale.setScalar(1.4);
    phantom.add(pBody, pHead, pCrest, pBladeL, pBladeR, pLegL, pLegR, pParryRing);
    phantom.visible = false;

    // 3. ARCHITECT sub-mesh (Floating Crimson Core + Gyro Rings)
    const architect = new THREE.Group();
    const aCore = new THREE.Mesh(this._bossIcoGeo, this._enemyProxyMat);
    aCore.scale.set(0.62, 0.92, 0.62);
    const aRingOuter = new THREE.Mesh(this._bossRingOuterGeo, this._weaponObsidianMat);
    aRingOuter.scale.setScalar(0.62);
    const aRingMid = new THREE.Mesh(this._bossRingMidGeo, this._weaponGoldMat);
    aRingMid.scale.setScalar(0.62);
    const aBarrier = new THREE.Mesh(this._bossBarrierGeo, this._shieldProxyMat);
    aBarrier.scale.setScalar(0.62);
    architect.add(aCore, aRingOuter, aRingMid, aBarrier);
    architect.visible = false;

    // 4. PYLON sub-mesh (Architect Phase 2 Shield Pylon)
    const pylon = new THREE.Group();
    const pyBase = new THREE.Mesh(this._pylonColGeo, this._weaponObsidianMat);
    pyBase.position.set(0, 1.2, 0);
    const pyCrystal = new THREE.Mesh(this._droneEyeGeo, this._shieldProxyMat);
    pyCrystal.position.set(0, 2.7, 0);
    pyCrystal.scale.set(1.1, 1.6, 1.1);
    pylon.add(pyBase, pyCrystal);
    pylon.visible = false;

    group.add(warden, phantom, architect, pylon);

    return {
      group,
      subMeshes: {
        WARDEN: warden,
        PHANTOM: phantom,
        ARCHITECT: architect,
        PYLON: pylon,
      },
      wShield,
      pParryRing,
      aRingOuter,
      aRingMid,
      aBarrier,
      activeId: '',
    };
  }

  _buildWeaponSubMesh(kind) {
    const g = new THREE.Group();
    if (kind === 'KATANA') {
      const hilt = new THREE.Mesh(this._unitBoxGeo, this._weaponObsidianMat);
      hilt.scale.set(0.045, 0.055, 0.24);
      hilt.position.z = 0.28;
      const tsuba = new THREE.Mesh(this._unitBoxGeo, this._weaponGoldMat);
      tsuba.scale.set(0.095, 0.105, 0.022);
      tsuba.position.z = 0.15;
      const blade = new THREE.Mesh(this._unitBoxGeo, this._weaponCyanMat);
      blade.scale.set(0.018, 0.042, 0.78);
      blade.position.z = -0.25;
      g.add(hilt, tsuba, blade);
    } else if (kind === 'SHOTGUN') {
      const body = new THREE.Mesh(this._unitBoxGeo, this._weaponObsidianMat);
      body.scale.set(0.09, 0.10, 0.34);
      body.position.z = 0.10;
      const barrels = new THREE.Mesh(this._unitBoxGeo, this._weaponObsidianMat);
      barrels.scale.set(0.075, 0.055, 0.44);
      barrels.position.set(0, 0.025, -0.26);
      const accent = new THREE.Mesh(this._unitBoxGeo, this._weaponAmberMat);
      accent.scale.set(0.055, 0.022, 0.10);
      accent.position.set(0, 0.058, 0.06);
      g.add(body, barrels, accent);
    } else if (kind === 'RAILGUN') {
      const chassis = new THREE.Mesh(this._unitBoxGeo, this._weaponObsidianMat);
      chassis.scale.set(0.10, 0.11, 0.36);
      chassis.position.z = 0.12;
      const railL = new THREE.Mesh(this._unitBoxGeo, this._weaponObsidianMat);
      railL.scale.set(0.026, 0.045, 0.56);
      railL.position.set(-0.042, 0.015, -0.30);
      const railR = new THREE.Mesh(this._unitBoxGeo, this._weaponObsidianMat);
      railR.scale.set(0.026, 0.045, 0.56);
      railR.position.set(0.042, 0.015, -0.30);
      const core = new THREE.Mesh(this._unitBoxGeo, this._weaponCyanMat);
      core.scale.set(0.032, 0.032, 0.52);
      core.position.set(0, 0.015, -0.26);
      g.add(chassis, railL, railR, core);
    } else if (kind === 'SMG') {
      for (let side = -1; side <= 1; side += 2) {
        const ox = side * 0.075;
        const body = new THREE.Mesh(this._unitBoxGeo, this._weaponObsidianMat);
        body.scale.set(0.052, 0.066, 0.28);
        body.position.set(ox, 0.02, -0.02);
        const mag = new THREE.Mesh(this._unitBoxGeo, this._weaponObsidianMat);
        mag.scale.set(0.028, 0.14, 0.038);
        mag.position.set(ox, -0.075, -0.05);
        const rail = new THREE.Mesh(this._unitBoxGeo, this._weaponCyanMat);
        rail.scale.set(0.012, 0.012, 0.19);
        rail.position.set(ox + side * 0.026, 0.03, -0.02);
        g.add(body, mag, rail);
      }
    } else if (kind === 'GRENADE') {
      const prism = new THREE.Mesh(this._droneEyeGeo, this._enemyProxyMat);
      prism.scale.set(0.28, 0.44, 0.28);
      const ring = new THREE.Mesh(this._weaponTorusGeo, this._weaponCyanMat);
      ring.rotation.x = Math.PI * 0.36;
      g.add(prism, ring);
    } else {
      const slide = new THREE.Mesh(this._unitBoxGeo, this._weaponObsidianMat);
      slide.scale.set(0.065, 0.07, 0.32);
      slide.position.y = 0.04;
      const grip = new THREE.Mesh(this._unitBoxGeo, this._weaponObsidianMat);
      grip.scale.set(0.052, 0.15, 0.07);
      grip.position.set(0, -0.055, 0.09);
      grip.rotation.x = 0.24;
      const rail = new THREE.Mesh(this._unitBoxGeo, this._weaponCyanMat);
      rail.scale.set(0.028, 0.016, 0.18);
      rail.position.set(0, 0.082, -0.02);
      g.add(slide, grip, rail);
    }
    return g;
  }

  _createWeaponProxy() {
    const group = new THREE.Group();
    const subMeshes = {
      KATANA: this._buildWeaponSubMesh('KATANA'),
      PISTOL: this._buildWeaponSubMesh('PISTOL'),
      SHOTGUN: this._buildWeaponSubMesh('SHOTGUN'),
      RAILGUN: this._buildWeaponSubMesh('RAILGUN'),
      SMG: this._buildWeaponSubMesh('SMG'),
      GRENADE: this._buildWeaponSubMesh('GRENADE'),
    };
    subMeshes.KATANA.visible = false;
    subMeshes.PISTOL.visible = true;
    subMeshes.SHOTGUN.visible = false;
    subMeshes.RAILGUN.visible = false;
    subMeshes.SMG.visible = false;
    subMeshes.GRENADE.visible = false;
    group.add(
      subMeshes.KATANA,
      subMeshes.PISTOL,
      subMeshes.SHOTGUN,
      subMeshes.RAILGUN,
      subMeshes.SMG,
      subMeshes.GRENADE
    );
    return { group, subMeshes, activeId: 'PISTOL' };
  }

  startRecording() {
    this.stopPlayback();
    this._writeIdx = 0;
    this._frameCount = 0;
    this._recordTime = 0;
    this._sampleAccum = 0;
    this._eventWriteIdx = 0;
    this._eventCount = 0;
    this.isRecording = true;
  }

  recordStep(
    gameDt,
    camera,
    weaponSystem,
    enemyManager,
    projectileSystem,
    playerController = null,
    bossManager = null
  ) {
    if (!this.isRecording || this.isPlaying) return;
    const dt = Math.max(0, gameDt || 0);
    if (dt <= 0 && this._frameCount > 0) return;

    this._recordTime += dt;
    this._sampleAccum += dt;

    if (this._frameCount > 0 && this._sampleAccum < SAMPLE_INTERVAL) {
      return;
    }
    this._sampleAccum = Math.min(SAMPLE_INTERVAL, Math.max(0, this._sampleAccum - SAMPLE_INTERVAL));

    const slot = this._frames[this._writeIdx];
    this._writeIdx = (this._writeIdx + 1) % MAX_FRAMES;
    this._frameCount = Math.min(MAX_FRAMES, this._frameCount + 1);

    slot.time = this._recordTime;

    const cam = camera || this.camera;
    if (cam) {
      slot.camX = cam.position.x;
      slot.camY = cam.position.y;
      slot.camZ = cam.position.z;
      slot.qx = cam.quaternion.x;
      slot.qy = cam.quaternion.y;
      slot.qz = cam.quaternion.z;
      slot.qw = cam.quaternion.w;
      slot.fov = cam.fov || 95;
    }

    // Record active grapple tether
    const tether =
      playerController && typeof playerController.getActiveTether === 'function'
        ? playerController.getActiveTether()
        : null;
    if (tether && tether.active && tether.start && tether.end) {
      slot.tetherActive = true;
      slot.tetherSX = tether.start.x;
      slot.tetherSY = tether.start.y;
      slot.tetherSZ = tether.start.z;
      slot.tetherEX = tether.end.x;
      slot.tetherEY = tether.end.y;
      slot.tetherEZ = tether.end.z;
    } else {
      slot.tetherActive = false;
    }

    // Record active enemies
    let eCount = 0;
    if (enemyManager && typeof enemyManager.getEnemies === 'function') {
      const list = enemyManager.getEnemies();
      for (let i = 0; i < list.length && eCount < MAX_ENEMIES_PER_FRAME; i++) {
        const e = list[i];
        if (!e || !e.alive) continue;
        const dst = slot.enemies[eCount++];
        dst.x = e.pos.x;
        dst.y = e.pos.y;
        dst.z = e.pos.z;
        dst.yaw = e.yaw;
        dst.scale = e.arch ? e.arch.scale : 1;
        dst.archetypeId = e.archetypeId || (e.arch ? e.arch.id : 'STRIKER');
        dst.hasShield = Boolean(e.hasShield && e.shieldHp > 0);
        dst.stunned = e.stunTimer > 0;
      }
    }
    slot.enemyCount = eCount;

    // Record active Boss & Pylons
    let bCount = 0;
    const resolvedBossMgr = bossManager || (enemyManager && enemyManager.bossManager);
    if (resolvedBossMgr && typeof resolvedBossMgr.getReplayEntities === 'function') {
      const bossList = resolvedBossMgr.getReplayEntities();
      for (let i = 0; i < bossList.length && bCount < MAX_BOSS_ENTITIES_PER_FRAME; i++) {
        const b = bossList[i];
        if (!b) continue;
        const dst = slot.bossEntities[bCount++];
        dst.bossId = b.bossId || 'WARDEN';
        dst.x = b.x || 0;
        dst.y = b.y || 0;
        dst.z = b.z || 0;
        dst.yaw = b.yaw || 0;
        dst.scale = b.scale || 1.5;
        dst.phase = b.phase || 1;
        dst.shielded = Boolean(b.shielded);
      }
    }
    slot.bossCount = bCount;

    // Record active projectiles
    let pCount = 0;
    const projs =
      projectileSystem && typeof projectileSystem.getActiveProjectiles === 'function'
        ? projectileSystem.getActiveProjectiles()
        : projectileSystem && projectileSystem.pool
          ? projectileSystem.pool.active
          : null;
    if (projs) {
      for (let i = 0; i < projs.length && pCount < MAX_PROJS_PER_FRAME; i++) {
        const p = projs[i];
        if (!p || !p.active) continue;
        const dst = slot.projectiles[pCount++];
        dst.x = p.pos.x;
        dst.y = p.pos.y;
        dst.z = p.pos.z;
        dst.dx = p.vel.x;
        dst.dy = p.vel.y;
        dst.dz = p.vel.z;
        dst.color = p.color !== undefined ? p.color : PALETTE.enemyBullet;
        dst.isGrenade = Boolean(p.isGrenade);
      }
    }
    slot.projCount = pCount;

    // Record active world weapons
    let wCount = 0;
    const worldWeapons =
      weaponSystem && typeof weaponSystem.getWorldWeapons === 'function'
        ? weaponSystem.getWorldWeapons()
        : null;
    if (worldWeapons) {
      for (let i = 0; i < worldWeapons.length && wCount < MAX_WEAPONS_PER_FRAME; i++) {
        const w = worldWeapons[i];
        if (!w || !w.active) continue;
        const dst = slot.weapons[wCount++];
        dst.x = w.pos.x;
        dst.y = w.pos.y;
        dst.z = w.pos.z;
        dst.rx = w.modelHolder ? w.modelHolder.rotation.x : 0;
        dst.ry = w.modelHolder ? w.modelHolder.rotation.y : 0;
        dst.rz = w.modelHolder ? w.modelHolder.rotation.z : 0;
        dst.id = w.id || 'PISTOL';
      }
    }
    slot.weaponCount = wCount;
  }

  startPlayback() {
    this.isRecording = false;
    if (this._frameCount < 2) {
      return false;
    }

    this._orderedFrames.length = 0;
    const startIdx = this._frameCount < MAX_FRAMES ? 0 : this._writeIdx;
    for (let i = 0; i < this._frameCount; i++) {
      this._orderedFrames.push(this._frames[(startIdx + i) % MAX_FRAMES]);
    }

    const firstTime = this._orderedFrames[0].time;
    const lastTime = this._orderedFrames[this._orderedFrames.length - 1].time;
    this._playStartTime = firstTime;
    this._playDuration = Math.max(0.2, lastTime - firstTime);

    this._orderedEvents.length = 0;
    const evtStart = this._eventCount < MAX_EVENTS ? 0 : this._eventWriteIdx;
    for (let i = 0; i < this._eventCount; i++) {
      const ev = this._events[(evtStart + i) % MAX_EVENTS];
      if (ev.time >= firstTime && ev.time <= lastTime + 0.05) {
        this._orderedEvents.push(ev);
      }
    }

    this.isPlaying = true;
    this._playhead = 0;
    this._prevPlayhead = -0.001;
    this._nextEventCursor = 0;
    this._animClock = 0;
    this.replayGroup.visible = true;

    this.updatePlayback(0);
    bus.emit('replay:start', { duration: this._playDuration });
    return true;
  }

  updatePlayback(realDt) {
    if (!this.isPlaying || this._orderedFrames.length < 2) return false;

    const dt = Math.max(0, realDt || 0);
    this._animClock += dt;
    this._prevPlayhead = this._playhead;
    this._playhead += dt;

    if (this._playhead >= this._playDuration) {
      this._playhead %= this._playDuration;
      this._prevPlayhead = -0.001;
      this._nextEventCursor = 0;
    }

    const targetTime = this._playStartTime + this._playhead;

    // Trigger recorded discrete events at exact replay timestamp
    while (this._nextEventCursor < this._orderedEvents.length) {
      const ev = this._orderedEvents[this._nextEventCursor];
      if (ev.time > targetTime) break;
      if (ev.time >= this._playStartTime + this._prevPlayhead) {
        if (ev.type === 'shatter') {
          this._evtPos.set(ev.px, ev.py, ev.pz);
          this._evtDir.set(ev.dx, ev.dy, ev.dz);
          bus.emit('shatter:spawn', {
            position: this._evtPos,
            direction: this._evtDir,
            count: ev.count,
            color: ev.color,
            speed: ev.speed,
            scale: ev.scale,
          });
        } else if (ev.type === 'beam') {
          this._evtStart.set(ev.px, ev.py, ev.pz);
          this._evtEnd.set(ev.dx, ev.dy, ev.dz);
          bus.emit('railgun:beam', {
            start: this._evtStart,
            end: this._evtEnd,
            color: ev.color,
          });
        } else if (ev.type === 'boss_burst') {
          this._evtPos.set(ev.px, ev.py, ev.pz);
          this._evtDir.set(0, 1, 0);
          bus.emit('shatter:spawn', {
            position: this._evtPos,
            direction: this._evtDir,
            count: ev.count,
            color: ev.color,
            speed: ev.speed,
            scale: ev.scale,
          });
          bus.emit('postfx:pulse', { type: 'deflect', intensity: 0.65 });
        }
      }
      this._nextEventCursor++;
    }

    // Binary search for bracketing frames
    const frames = this._orderedFrames;
    let lo = 0;
    let hi = frames.length - 1;
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1;
      if (frames[mid].time <= targetTime) lo = mid;
      else hi = mid;
    }

    const fA = frames[lo];
    const fB = frames[hi];
    const span = fB.time - fA.time;
    const alpha = span > 1e-6 ? Math.max(0, Math.min(1, (targetTime - fA.time) / span)) : 0;

    // Interpolate camera
    if (this.camera) {
      this.camera.position.set(
        fA.camX + (fB.camX - fA.camX) * alpha,
        fA.camY + (fB.camY - fA.camY) * alpha,
        fA.camZ + (fB.camZ - fA.camZ) * alpha
      );
      this._quatA.set(fA.qx, fA.qy, fA.qz, fA.qw);
      this._quatB.set(fB.qx, fB.qy, fB.qz, fB.qw);
      this.camera.quaternion.slerpQuaternions(this._quatA, this._quatB, alpha);
      const fov = fA.fov + (fB.fov - fA.fov) * alpha;
      if (Math.abs(this.camera.fov - fov) > 0.05) {
        this.camera.fov = fov;
        this.camera.updateProjectionMatrix();
      }
    }

    // Interpolate grapple tether line
    if (fA.tetherActive) {
      const useB = fB.tetherActive;
      this._tetherStart.set(
        useB ? fA.tetherSX + (fB.tetherSX - fA.tetherSX) * alpha : fA.tetherSX,
        useB ? fA.tetherSY + (fB.tetherSY - fA.tetherSY) * alpha : fA.tetherSY,
        useB ? fA.tetherSZ + (fB.tetherSZ - fA.tetherSZ) * alpha : fA.tetherSZ
      );
      this._tetherEnd.set(
        useB ? fA.tetherEX + (fB.tetherEX - fA.tetherEX) * alpha : fA.tetherEX,
        useB ? fA.tetherEY + (fB.tetherEY - fA.tetherEY) * alpha : fA.tetherEY,
        useB ? fA.tetherEZ + (fB.tetherEZ - fA.tetherEZ) * alpha : fA.tetherEZ
      );
      this._tetherDelta.subVectors(this._tetherEnd, this._tetherStart);
      const lenSq = this._tetherDelta.lengthSq();
      if (lenSq > 1e-6) {
        const len = Math.sqrt(lenSq);
        this._tetherDir.copy(this._tetherDelta).multiplyScalar(1 / len);
        this._tetherMid.addVectors(this._tetherStart, this._tetherEnd).multiplyScalar(0.5);
        if (this._tetherDir.y < -0.9999) {
          this._tetherQuat.set(1, 0, 0, 0);
        } else {
          this._tetherQuat.setFromUnitVectors(this._upVec, this._tetherDir);
        }
        this._tetherProxy.group.position.copy(this._tetherMid);
        this._tetherProxy.group.quaternion.copy(this._tetherQuat);
        this._tetherProxy.outer.scale.set(1, len, 1);
        this._tetherProxy.core.scale.set(1, len, 1);
        this._tetherProxy.group.visible = true;
      } else {
        this._tetherProxy.group.visible = false;
      }
    } else {
      this._tetherProxy.group.visible = false;
    }

    // Interpolate enemy proxies (including DRONE & HEAVY)
    const eCount = fA.enemyCount;
    for (let i = 0; i < this._enemyProxies.length; i++) {
      const proxy = this._enemyProxies[i];
      if (i < eCount) {
        const ea = fA.enemies[i];
        const eb =
          i < fB.enemyCount && fB.enemies[i].archetypeId === ea.archetypeId
            ? fB.enemies[i]
            : ea;
        proxy.group.visible = true;
        proxy.group.position.set(
          ea.x + (eb.x - ea.x) * alpha,
          ea.y + (eb.y - ea.y) * alpha,
          ea.z + (eb.z - ea.z) * alpha
        );
        proxy.group.rotation.y = shortestYawLerp(ea.yaw, eb.yaw, alpha);
        proxy.group.scale.setScalar(ea.scale);
        proxy.shield.visible = ea.hasShield;
        if (proxy.activeArch !== ea.archetypeId) {
          proxy.activeArch = ea.archetypeId;
          const isDrone = ea.archetypeId === 'DRONE';
          proxy.humanoidBody.visible = !isDrone;
          proxy.droneBody.visible = isDrone;
          proxy.sniperAccents.visible = ea.archetypeId === 'SNIPER';
          proxy.rusherAccents.visible = ea.archetypeId === 'RUSHER';
          proxy.breacherAccents.visible = ea.archetypeId === 'BREACHER';
          proxy.enforcerAccents.visible = ea.archetypeId === 'ENFORCER';
          proxy.heavyAccents.visible = ea.archetypeId === 'HEAVY';
        }
        if (proxy.droneBody.visible) {
          proxy.droneRing.rotation.z = this._animClock * 2.4;
        }
      } else {
        proxy.group.visible = false;
      }
    }

    // Interpolate Boss & Pylon proxies
    const bCount = fA.bossCount;
    for (let i = 0; i < this._bossProxies.length; i++) {
      const proxy = this._bossProxies[i];
      if (i < bCount) {
        const ba = fA.bossEntities[i];
        const bb =
          i < fB.bossCount && fB.bossEntities[i].bossId === ba.bossId
            ? fB.bossEntities[i]
            : ba;
        const kind = proxy.subMeshes[ba.bossId] ? ba.bossId : 'WARDEN';
        if (proxy.activeId !== kind) {
          if (proxy.subMeshes[proxy.activeId]) {
            proxy.subMeshes[proxy.activeId].visible = false;
          }
          proxy.subMeshes[kind].visible = true;
          proxy.activeId = kind;
        }
        proxy.group.visible = true;
        proxy.group.position.set(
          ba.x + (bb.x - ba.x) * alpha,
          ba.y + (bb.y - ba.y) * alpha,
          ba.z + (bb.z - ba.z) * alpha
        );
        proxy.group.rotation.y = shortestYawLerp(ba.yaw, bb.yaw, alpha);
        proxy.group.scale.setScalar(ba.scale || 1.0);

        if (kind === 'WARDEN') {
          proxy.wShield.visible = ba.shielded;
          proxy.wShield.rotation.z = this._animClock * 1.4;
        } else if (kind === 'PHANTOM') {
          proxy.pParryRing.visible = ba.shielded;
          proxy.pParryRing.rotation.z = this._animClock * 6.0;
        } else if (kind === 'ARCHITECT') {
          proxy.aBarrier.visible = ba.shielded;
          proxy.aRingOuter.rotation.x = this._animClock * 0.9;
          proxy.aRingOuter.rotation.y = this._animClock * 0.7;
          proxy.aRingMid.rotation.y = -this._animClock * 1.3;
          proxy.aRingMid.rotation.z = this._animClock * 0.8;
        }
      } else {
        proxy.group.visible = false;
      }
    }

    // Interpolate projectile proxies (including Prism Charge grenades)
    const pCount = fA.projCount;
    for (let i = 0; i < this._projProxies.length; i++) {
      const proxy = this._projProxies[i];
      if (i < pCount) {
        const pa = fA.projectiles[i];
        const pb = i < fB.projCount ? fB.projectiles[i] : pa;
        const px = pa.x + (pb.x - pa.x) * alpha;
        const py = pa.y + (pb.y - pa.y) * alpha;
        const pz = pa.z + (pb.z - pa.z) * alpha;
        proxy.mesh.visible = true;
        proxy.mesh.position.set(px, py, pz);
        proxy.mat.color.setHex(pa.color);
        if (pa.isGrenade) {
          proxy.mesh.scale.set(2.2, 2.2, 0.85);
          proxy.mesh.rotation.set(this._animClock * 4.5, this._animClock * 6.0, 0);
        } else {
          proxy.mesh.scale.set(1, 1, 1);
          if (pa.dx * pa.dx + pa.dy * pa.dy + pa.dz * pa.dz > 1e-6) {
            this._lookTarget.set(px + pa.dx, py + pa.dy, pz + pa.dz);
            proxy.mesh.lookAt(this._lookTarget);
          }
        }
      } else {
        proxy.mesh.visible = false;
      }
    }

    // Interpolate world weapon proxies (including SMG & GRENADE)
    const wCount = fA.weaponCount;
    for (let i = 0; i < this._weaponProxies.length; i++) {
      const proxy = this._weaponProxies[i];
      if (i < wCount) {
        const wa = fA.weapons[i];
        const wb = i < fB.weaponCount ? fB.weapons[i] : wa;
        const wId = proxy.subMeshes[wa.id] ? wa.id : 'PISTOL';
        if (proxy.activeId !== wId) {
          if (proxy.subMeshes[proxy.activeId]) {
            proxy.subMeshes[proxy.activeId].visible = false;
          }
          proxy.subMeshes[wId].visible = true;
          proxy.activeId = wId;
        }
        proxy.group.visible = true;
        proxy.group.position.set(
          wa.x + (wb.x - wa.x) * alpha,
          wa.y + (wb.y - wa.y) * alpha,
          wa.z + (wb.z - wa.z) * alpha
        );
        proxy.group.rotation.set(
          wa.rx + (wb.rx - wa.rx) * alpha,
          wa.ry + (wb.ry - wa.ry) * alpha,
          wa.rz + (wb.rz - wa.rz) * alpha
        );
      } else {
        proxy.group.visible = false;
      }
    }

    return true;
  }

  stopPlayback() {
    if (!this.isPlaying && !this.replayGroup.visible) return;
    this.isPlaying = false;
    this.replayGroup.visible = false;
    this._tetherProxy.group.visible = false;
    for (let i = 0; i < this._enemyProxies.length; i++) {
      this._enemyProxies[i].group.visible = false;
    }
    for (let i = 0; i < this._bossProxies.length; i++) {
      this._bossProxies[i].group.visible = false;
    }
    for (let i = 0; i < this._projProxies.length; i++) {
      this._projProxies[i].mesh.visible = false;
    }
    for (let i = 0; i < this._weaponProxies.length; i++) {
      this._weaponProxies[i].group.visible = false;
    }
    bus.emit('replay:stop', {});
  }

  dispose() {
    this.stopPlayback();
    if (this._unsubShatter) this._unsubShatter();
    if (this._unsubBeam) this._unsubBeam();
    if (this._unsubBossPhase) this._unsubBossPhase();
    if (this._unsubBossDefeat) this._unsubBossDefeat();
    if (this.scene && this.replayGroup.parent === this.scene) {
      this.scene.remove(this.replayGroup);
    }
    this._chestGeo.dispose();
    this._pelvisGeo.dispose();
    this._coreGeo.dispose();
    this._headGeo.dispose();
    this._shoulderGeo.dispose();
    this._armGeo.dispose();
    this._legGeo.dispose();
    this._crestGeo.dispose();
    this._hexShieldGeo.dispose();
    this._hexShieldRimGeo.dispose();
    this._droneEyeGeo.dispose();
    this._droneRingGeo.dispose();
    this._heavyArmorGeo.dispose();
    this._bossIcoGeo.dispose();
    this._bossRingOuterGeo.dispose();
    this._bossRingMidGeo.dispose();
    this._bossBarrierGeo.dispose();
    this._pylonColGeo.dispose();
    this._weaponTorusGeo.dispose();
    this._tetherOuterGeo.dispose();
    this._tetherCoreGeo.dispose();
    this._projGeo.dispose();
    this._unitBoxGeo.dispose();
    this._enemyProxyMat.dispose();
    this._enemyCoreMat.dispose();
    this._shieldProxyMat.dispose();
    this._shieldRimMat.dispose();
    this._visorMat.dispose();
    this._weaponObsidianMat.dispose();
    this._weaponTitaniumMat.dispose();
    this._weaponGoldMat.dispose();
    this._weaponCyanMat.dispose();
    this._weaponAmberMat.dispose();
    this._tetherOuterMat.dispose();
    this._tetherCoreMat.dispose();
    for (let i = 0; i < this._projProxies.length; i++) {
      this._projProxies[i].mat.dispose();
    }
  }
}
