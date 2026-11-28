import * as THREE from 'three';
import {
  BOSS_CONFIG,
  DEFAULT_SETTINGS,
  LEVEL_META,
  PLAYER_CONFIG,
} from './config.js';
import { bus } from './core/EventBus.js';
import { Input } from './core/Input.js';
import { Physics } from './core/Physics.js';
import { TimeSystem } from './core/TimeSystem.js';
import { saveSystem } from './core/SaveSystem.js';
import { Materials } from './gfx/Materials.js';
import { Renderer } from './gfx/Renderer.js';
import { ShatterSystem } from './gfx/ShatterSystem.js';
import { PostFX } from './gfx/PostFX.js';
import { PlayerController } from './game/PlayerController.js';
import { Viewmodel } from './game/Viewmodel.js';
import { ProjectileSystem } from './game/ProjectileSystem.js';
import { WeaponSystem } from './game/WeaponSystem.js';
import { LevelManager } from './world/LevelManager.js';
import { EnemyManager } from './game/EnemyAI.js';
import { BossManager } from './game/BossAI.js';
import { StyleSystem } from './game/StyleSystem.js';
import { ProgressionSystem } from './game/ProgressionSystem.js';
import { RogueliteMode } from './game/RogueliteMode.js';
import { ReplaySystem } from './game/ReplaySystem.js';
import { HUD } from './ui/HUD.js';
import { MenuUI } from './ui/MenuUI.js';
import { AudioManager } from './audio/AudioManager.js';

const STATE = Object.freeze({
  MENU: 'MENU',
  PLAYING: 'PLAYING',
  PAUSED: 'PAUSED',
  DEAD: 'DEAD',
  REPLAY: 'REPLAY',
  CARD_PICK: 'CARD_PICK',
  VICTORY: 'VICTORY',
});

class ChronoGlassApp {
  constructor() {
    this.bootStartMs = performance.now();
    this.container = document.getElementById('canvas-container');

    this.saveSystem = saveSystem;
    this.rendererManager = new Renderer(this.container);
    this.materials = new Materials();
    this.physics = new Physics();
    this.timeSystem = new TimeSystem();
    this.input = new Input(this.rendererManager.webglRenderer.domElement);
    this.postFX = new PostFX(this.rendererManager);
    this.shatterSystem = new ShatterSystem(
      this.rendererManager.scene,
      this.materials,
      this.physics
    );
    this.projectileSystem = new ProjectileSystem(
      this.rendererManager.scene,
      this.physics,
      this.materials
    );
    this.viewmodel = new Viewmodel(
      this.rendererManager.viewmodelScene,
      this.materials
    );
    this.weaponSystem = new WeaponSystem(
      this.rendererManager.scene,
      this.rendererManager.camera,
      this.input,
      this.physics,
      this.timeSystem,
      this.viewmodel,
      this.projectileSystem,
      this.materials
    );
    this.playerController = new PlayerController(
      this.rendererManager.camera,
      this.input,
      this.physics,
      this.timeSystem
    );
    this.levelManager = new LevelManager(
      this.rendererManager.scene,
      this.physics,
      this.materials,
      this.rendererManager
    );
    this.enemyManager = new EnemyManager(
      this.rendererManager.scene,
      this.physics,
      this.materials,
      this.projectileSystem,
      this.timeSystem
    );
    this.bossManager = new BossManager(
      this.rendererManager.scene,
      this.physics,
      this.materials,
      this.projectileSystem,
      this.enemyManager
    );
    this.enemyManager.setBossManager(this.bossManager);

    this.styleSystem = new StyleSystem();
    this.progressionSystem = new ProgressionSystem(this.saveSystem);
    this.rogueliteMode = new RogueliteMode(
      this.levelManager,
      this.enemyManager,
      this.weaponSystem
    );
    this.rogueliteMode.setBossManager(this.bossManager);

    this.replaySystem = new ReplaySystem(
      this.rendererManager.scene,
      this.rendererManager.camera,
      this.materials
    );
    this.hud = new HUD();
    this.menuUI = new MenuUI({
      ...DEFAULT_SETTINGS,
      masterVolume: DEFAULT_SETTINGS.volume,
    });
    this.audio = new AudioManager();

    // Wire enemy weapon disarms / drops into WeaponSystem world weapons
    this.enemyManager.setDropWeaponCallback((weaponId, position, velocity, ammo) => {
      if (this.challengeModifiers.katanaOnly && weaponId !== 'KATANA') return;
      this.weaponSystem.spawnWorldWeapon({
        weaponId,
        ammo,
        position,
        velocity,
        isThrownByPlayer: false,
        spin: true,
      });
    });

    // App state
    this.state = STATE.MENU;
    this.mode = 'campaign'; // 'campaign' | 'roguelite'
    this.currentLevelIndex = 0;
    this.currentWaveIndex = 0;
    this.currentBlueprint = null;
    this.levelTimeReal = 0;
    this.levelKills = 0;
    this.campaignTotalTime = 0;
    this.campaignTotalKills = 0;
    this.campaignLevelResults = {};
    this.activeCards = [];
    this.vampiricKillCounter = 0;
    this._deathsOnCurrentLevel = 0;
    this._lastClearResult = null;
    this.challengeModifiers = this.saveSystem.getModifiers();

    this._menuOrbitAngle = 0;
    this._lastTimeMs = performance.now();
    this._fpsAccum = 0;
    this._fpsFrames = 0;
    this.currentFps = 60;

    // Pre-allocated scratch structures for zero-GC game loop
    this._playerPosScratch = new THREE.Vector3();
    this._playerEyeScratch = new THREE.Vector3();
    this._spawnPosScratch = new THREE.Vector3();
    this._pickupPosScratch = new THREE.Vector3();
    this._parkourContext = {
      grappleAnchors: null,
      enemyManager: this.enemyManager,
      bossManager: this.bossManager,
      weaponSystem: this.weaponSystem,
      scene: this.rendererManager.scene,
    };
    this._combatContext = {
      playerCapsule: null,
      isPlayerInvulnerable: false,
      onPlayerHit: (proj) => this._handlePlayerHit(proj),
      enemyManager: this.enemyManager,
      bossManager: this.bossManager,
      ricochetBounces: 0,
      chainDeflect: false,
    };
    this._vmPlayerState = {
      moveRatio: 0,
      isGrounded: true,
      isSliding: false,
      isDashing: false,
      isWallRunning: false,
      lookDeltaX: 0,
      lookDeltaY: 0,
    };
    this._stylePlayerState = {
      isAirborne: false,
      isWallRunning: false,
      isSliding: false,
      isDashing: false,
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
      dashCharges: 2,
      maxDashCharges: 2,
      dashCooldownNorm: 0,
      parkour: null,
      grappleTargetLabel: null,
      timeScale: 1,
      levelCode: '01',
      levelTitle: 'THE ATRIUM',
      enemiesAlive: 0,
      waveLabel: 'WAVE 01',
      modeLabel: 'CAMPAIGN',
    };
    this._incomingThreats = Array.from({ length: 8 }, () => ({
      angle: 0,
      urgency: 0,
      dist: 0,
    }));

    this._bindEvents();
    this._applyChallengeModifiers(this.challengeModifiers);
    this.applySettings(this.menuUI.getSettings());
    this.enterMenu();

    this.bootDurationMs = performance.now() - this.bootStartMs;
    this._exposeDebugAPI();

    this._rafId = requestAnimationFrame((ts) => this._loop(ts));
  }

  _bindEvents() {
    window.addEventListener('resize', () => {
      this.rendererManager.onResize();
      this.postFX.onResize();
    });

    // Click canvas to re-acquire pointer lock during active play (iframe-safe focus)
    this.rendererManager.webglRenderer.domElement.addEventListener('mousedown', () => {
      this.audio.unlock();
      if (this.state === STATE.PLAYING && !this.input.isLocked) {
        try {
          window.focus();
        } catch {
          // Ignore focus restrictions in sandboxed embeds
        }
        this.input.requestLock();
      }
    });

    window.addEventListener('blur', () => {
      if (this.state === STATE.PLAYING) {
        this._enterPauseState();
      }
    });

    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.state === STATE.PLAYING) {
        this._enterPauseState();
      }
    });

    bus.on('enemy:shattered', () => {
      if (this.state === STATE.PLAYING) {
        this.levelKills++;
        this.campaignTotalKills++;
        if (this.playerController.modifiers.vampiricShield) {
          this.vampiricKillCounter++;
          if (this.vampiricKillCounter >= 5) {
            this.vampiricKillCounter = 0;
            this.playerController.grantAegis(true);
            this.hud.pushFeedItem('❖ AEGIS SHIELD RESTORED', 'shield');
          }
        }
      }
    });

    bus.on('boss:defeated', () => {
      if (this.state === STATE.PLAYING) {
        this.levelKills++;
        this.campaignTotalKills++;
      }
    });

    bus.on('player:slam_land', (payload) => {
      if (this.state === STATE.PLAYING && payload) {
        const origin = payload.position || this.playerController.position;
        const radius = payload.radius || PLAYER_CONFIG.slamRadius || 6.5;
        const damage = this.playerController.modifiers.shockwaveSlam ? 2 : 1;
        this.enemyManager.applySlamShockwave(origin, radius, damage);
      }
    });

    bus.on('bullet:deflect', () => {
      if (this.state === STATE.PLAYING) {
        bus.emit('hitstop:trigger', { duration: 0.052 });
        this.playerController.addFovPunch(4.2);
      }
    });

    bus.on('weapon:catch', (payload) => {
      if (this.state === STATE.PLAYING) {
        const isMidAir = Boolean(payload && payload.midAir);
        bus.emit('hitstop:trigger', { duration: isMidAir ? 0.042 : 0.028 });
        this.playerController.addFovPunch(isMidAir ? 3.2 : 2.2);
      }
    });

    bus.on('player:died', () => {
      if (this.state === STATE.PLAYING) {
        this._deathsOnCurrentLevel++;
        this._enterDeadState();
      }
    });

    bus.on('modifiers:changed', (mods) => {
      this._applyChallengeModifiers(mods);
    });

    bus.on('settings:changed', (settings) => {
      this.applySettings(settings);
    });

    bus.on('ui:action', ({ action, payload } = {}) => {
      this.audio.unlock();
      if (action === 'start_campaign') {
        const idx = payload && typeof payload.levelIndex === 'number' ? payload.levelIndex : 0;
        if (idx === 0) {
          this.campaignTotalTime = 0;
          this.campaignTotalKills = 0;
          this.campaignLevelResults = {};
        }
        this._deathsOnCurrentLevel = 0;
        this.startCampaignLevel(idx, true);
      } else if (action === 'start_endless') {
        this.startEndlessRun(true);
      } else if (action === 'resume') {
        this._resumeFromPause();
      } else if (action === 'restart') {
        this.restartCurrent(true);
      } else if (action === 'main_menu') {
        this.enterMenu();
      } else if (action === 'pick_card') {
        if (payload && payload.cardId) {
          this._handleCardPicked(payload.cardId);
        }
      }
    });
  }

  _applyChallengeModifiers(mods) {
    const safe = mods || this.saveSystem.getModifiers();
    this.challengeModifiers = {
      katanaOnly: Boolean(safe.katanaOnly),
      realtimeHardcore: Boolean(safe.realtimeHardcore),
      glassCannon: Boolean(safe.glassCannon),
    };

    this.styleSystem.setGlassCannon(this.challengeModifiers.glassCannon);
    this.enemyManager.setProjectileSpeedMult(this.challengeModifiers.glassCannon ? 1.35 : 1.0);
    this.rogueliteMode.setModifiers(this.challengeModifiers);

    if (this.mode === 'roguelite' && this.rogueliteMode.active) {
      this.weaponSystem.setModifiers(this.rogueliteMode.getModifiers());
    } else {
      this.weaponSystem.setModifiers({
        katanaOnly: this.challengeModifiers.katanaOnly,
      });
    }

    if (this.state === STATE.PLAYING) {
      this.timeSystem.setOverrideScale(this.challengeModifiers.realtimeHardcore ? 1.0 : null);
    }
  }

  applySettings(settings) {
    if (!settings) return;
    this.rendererManager.applyQuality(settings.quality || 'HIGH');
    this.postFX.onResize();
    this.postFX.setBloomEnabled(settings.bloom !== false);
    this.input.setSensitivity(settings.sensitivity ?? 1.0);
    const fov = settings.fov ?? 95;
    this.playerController.setBaseFov(fov);
    this.rendererManager.setFov(fov);
    const vol = settings.masterVolume ?? settings.volume ?? 0.8;
    this.audio.setVolume(vol);
    this.hud.updateFps(this.currentFps, Boolean(settings.showFps));
    this.hud.updateTimer(
      this.levelTimeReal,
      this.state === STATE.PLAYING && Boolean(settings.showSpeedrunTimer)
    );
  }

  enterMenu() {
    this.state = STATE.MENU;
    this.input.setGameplayActive(false);
    this.replaySystem.stopPlayback();
    this.input.exitLock();
    this.input.resetAll();
    this.menuUI.hideAll();
    this.timeSystem.reset();

    this.shatterSystem.clear();
    this.projectileSystem.clear();
    this.weaponSystem.clear();
    this.enemyManager.clear();
    this.bossManager.clear();
    this.styleSystem.reset();
    this.rogueliteMode.active = false;

    // Scenic Brutalist Gallery diorama on Level 5 (index 4 — NOT Boss Level 7!)
    this.levelManager.loadBlueprint(4);
    this.enemyManager.spawnEnemy('ENFORCER', [0, 2.0, -11.2], 0.0);
    this.enemyManager.spawnEnemy('HEAVY', [-4.2, 0, -6.8], 0.45);
    this.enemyManager.spawnEnemy('STRIKER', [4.2, 0, -6.8], -0.45);
    this.enemyManager.spawnEnemy('RUSHER', [0, 0, -1.2], 0.25);
    this.enemyManager.spawnEnemy('DRONE', [-6.2, 0, 2.5], 1.15);
    this.enemyManager.spawnEnemy('SNIPER', [10.8, 2.0, -2.0], -1.55);

    this.weaponSystem.spawnWorldWeapon({
      weaponId: 'KATANA',
      ammo: 0,
      position: { x: 0, y: 1.45, z: 2.4 },
      velocity: { x: 0, y: 0, z: 0 },
      isThrownByPlayer: false,
      spin: true,
    });
    this.weaponSystem.spawnWorldWeapon({
      weaponId: 'SMG',
      ammo: 24,
      position: { x: -2.8, y: 1.35, z: 3.2 },
      velocity: { x: 0, y: 0, z: 0 },
      isThrownByPlayer: false,
      spin: true,
    });

    this.postFX.setViewmodelVisible(false);
    this.hud.updateBoss(null);
    this.hud.updateTimer(0, false);
    this.hud.hide();
    this.hud.setReplayMode(false);
    this.hud.setDeathMode(false);
    this.menuUI.showMainMenu();
  }

  startCampaignLevel(index, requestPointerLock = false) {
    this.mode = 'campaign';
    this.rogueliteMode.active = false;
    this.currentLevelIndex = Math.max(
      0,
      Math.min(this.levelManager.getBlueprintCount() - 1, index | 0)
    );

    this.replaySystem.stopPlayback();
    this.shatterSystem.clear();
    this.projectileSystem.clear();
    this.weaponSystem.clear();
    this.enemyManager.clear();
    this.bossManager.clear();
    this.styleSystem.reset();
    this.vampiricKillCounter = 0;

    this.challengeModifiers = this.saveSystem.getModifiers();
    this.styleSystem.setGlassCannon(this.challengeModifiers.glassCannon);
    this.enemyManager.setProjectileSpeedMult(this.challengeModifiers.glassCannon ? 1.35 : 1.0);

    this.playerController.setModifiers({
      blinkDash: false,
      doubleGrapple: false,
      shockwaveSlam: false,
      vampiricShield: false,
    });
    this.playerController.setStyleCooldownMult(1.0);
    this.weaponSystem.setModifiers({
      magnetHands: false,
      katanaWave: false,
      overclock: false,
      ricochet: false,
      katanaOnly: this.challengeModifiers.katanaOnly,
      chainDeflect: false,
      akimboOverdrive: false,
      prismShrapnel: false,
    });
    this.enemyManager.setModifiers({ shatterNova: false });

    const bp = this.levelManager.loadBlueprint(this.currentLevelIndex);
    this.currentBlueprint = bp;
    this._parkourContext.grappleAnchors = this.levelManager.getGrappleAnchors();
    this.currentWaveIndex = 0;
    this.levelTimeReal = 0;
    this.levelKills = 0;

    this._spawnPosScratch.set(
      bp.playerSpawn.pos[0],
      bp.playerSpawn.pos[1],
      bp.playerSpawn.pos[2]
    );
    this.playerController.spawn(this._spawnPosScratch, bp.playerSpawn.yaw || 0);

    const startWeapon = this.challengeModifiers.katanaOnly
      ? 'KATANA'
      : bp.playerSpawn.startWeapon || 'FISTS';
    this.weaponSystem.equip(startWeapon);

    if (Array.isArray(bp.pickups)) {
      for (let i = 0; i < bp.pickups.length; i++) {
        const pk = bp.pickups[i];
        if (this.challengeModifiers.katanaOnly && pk.weaponId !== 'KATANA') continue;
        this._pickupPosScratch.set(pk.pos[0], pk.pos[1] + 0.45, pk.pos[2]);
        this.weaponSystem.spawnWorldWeapon({
          weaponId: pk.weaponId,
          ammo: pk.ammo,
          position: this._pickupPosScratch,
          velocity: null,
          isThrownByPlayer: false,
          spin: false,
        });
      }
    }

    this._spawnCampaignWave(0);

    if (bp.bossId) {
      const bs = bp.bossSpawn;
      const bossPos = Array.isArray(bs)
        ? bs
        : bs && Array.isArray(bs.pos)
          ? bs.pos
          : [0, bp.bossId === 'ARCHITECT' ? 3.2 : 0, -9.0];
      const bossYaw = bs && typeof bs.yaw === 'number' ? bs.yaw : 0;
      this.bossManager.spawnBoss(bp.bossId, bossPos, bossYaw);
    }

    this.timeSystem.reset();
    if (this.challengeModifiers.realtimeHardcore) {
      this.timeSystem.setOverrideScale(1.0);
    }
    this.input.resetAll();
    this.replaySystem.startRecording();

    this.state = STATE.PLAYING;
    this.input.setGameplayActive(true);
    this.postFX.setViewmodelVisible(true);
    this.menuUI.hideAll();
    this.hud.clearFeed();
    this.hud.clearStyleFeed();
    this.hud.clearDangerIndicators();
    this.hud.setReplayMode(false);
    this.hud.setDeathMode(false);
    this.hud.show();

    const totalAlive = this.enemyManager.getAliveCount() + this.bossManager.getAliveCount();
    this._syncHudState(totalAlive);

    const bossSpec = bp.bossId && BOSS_CONFIG[bp.bossId] ? BOSS_CONFIG[bp.bossId] : null;
    if (bossSpec) {
      this.hud.showFlash(
        `${bp.code} // ${bossSpec.name}`,
        bossSpec.subtitle,
        2200
      );
    } else {
      this.hud.showFlash(`${bp.code} // ${bp.title}`, bp.subtitle, 1850);
    }

    bus.emit('level:loaded', {
      mode: 'campaign',
      index: bp.index,
      code: bp.code,
      title: bp.title,
      subtitle: bp.subtitle,
      wave: 1,
      bossId: bp.bossId || null,
    });

    if (requestPointerLock) {
      this.input.requestLock();
    }
  }

  _spawnCampaignWave(waveIdx) {
    const bp = this.currentBlueprint;
    if (!bp || !Array.isArray(bp.waves) || !bp.waves[waveIdx]) return;
    const wave = bp.waves[waveIdx];
    for (let i = 0; i < wave.length; i++) {
      const sp = wave[i];
      this.enemyManager.spawnEnemy(sp.archetype, sp.pos, sp.yaw || 0);
    }
  }

  startEndlessRun(requestPointerLock = false, startWave = 1) {
    this.mode = 'roguelite';
    this.replaySystem.stopPlayback();
    this.shatterSystem.clear();
    this.projectileSystem.clear();
    this.weaponSystem.clear();
    this.enemyManager.clear();
    this.bossManager.clear();
    this.styleSystem.reset();
    this.vampiricKillCounter = 0;

    this.challengeModifiers = this.saveSystem.getModifiers();
    this.styleSystem.setGlassCannon(this.challengeModifiers.glassCannon);
    this.enemyManager.setProjectileSpeedMult(this.challengeModifiers.glassCannon ? 1.35 : 1.0);
    this.rogueliteMode.setModifiers(this.challengeModifiers);

    let bp = this.rogueliteMode.startRun();
    if (startWave > 1) {
      bp = this.rogueliteMode.startWave(startWave);
    }
    this.currentBlueprint = bp;
    this._parkourContext.grappleAnchors = this.levelManager.getGrappleAnchors();
    this.currentLevelIndex = bp.index;
    this.currentWaveIndex = 0;
    this.levelTimeReal = 0;
    this.levelKills = 0;
    this.activeCards = [];

    const mods = this.rogueliteMode.getModifiers();
    this.playerController.setModifiers(mods);
    this.playerController.setStyleCooldownMult(1.0);
    this.weaponSystem.setModifiers(mods);
    this.enemyManager.setModifiers(mods);

    this._spawnPosScratch.set(
      bp.playerSpawn.pos[0],
      bp.playerSpawn.pos[1],
      bp.playerSpawn.pos[2]
    );
    this.playerController.spawn(this._spawnPosScratch, bp.playerSpawn.yaw || 0);

    this.timeSystem.reset();
    if (this.challengeModifiers.realtimeHardcore) {
      this.timeSystem.setOverrideScale(1.0);
    }
    this.input.resetAll();
    this.replaySystem.startRecording();

    this.state = STATE.PLAYING;
    this.input.setGameplayActive(true);
    this.postFX.setViewmodelVisible(true);
    this.menuUI.hideAll();
    this.hud.clearFeed();
    this.hud.clearStyleFeed();
    this.hud.clearDangerIndicators();
    this.hud.setReplayMode(false);
    this.hud.setDeathMode(false);
    this.hud.show();

    const totalAlive = this.enemyManager.getAliveCount() + this.bossManager.getAliveCount();
    this._syncHudState(totalAlive);

    const waveNum = this.rogueliteMode.wave;
    const bossId = this.rogueliteMode.getBossIdForWave(waveNum);
    const waveSub = bossId && BOSS_CONFIG[bossId]
      ? `WAVE ${String(waveNum).padStart(2, '0')} · BOSS: ${BOSS_CONFIG[bossId].name}`
      : `WAVE ${String(waveNum).padStart(2, '0')} · ${bp.title}`;
    this.hud.showFlash('ENDLESS OVERDRIVE', waveSub, 1750);

    if (requestPointerLock) {
      this.input.requestLock();
    }
  }

  _handleCardPicked(cardId) {
    if (this.state !== STATE.CARD_PICK) return;
    const mods = this.rogueliteMode.applyCard(cardId);
    this.playerController.setModifiers(mods);
    this.weaponSystem.setModifiers(mods);
    this.enemyManager.setModifiers(mods);

    this.shatterSystem.clear();
    this.projectileSystem.clear();
    const nextWave = this.rogueliteMode.wave + 1;
    const bp = this.rogueliteMode.startWave(nextWave);
    this.currentBlueprint = bp;
    this._parkourContext.grappleAnchors = this.levelManager.getGrappleAnchors();
    this.currentLevelIndex = bp.index;
    this.levelTimeReal = 0;

    this._spawnPosScratch.set(
      bp.playerSpawn.pos[0],
      bp.playerSpawn.pos[1],
      bp.playerSpawn.pos[2]
    );
    const keepAegis = this.playerController.aegisActive;
    this.playerController.spawn(this._spawnPosScratch, bp.playerSpawn.yaw || 0);
    if (keepAegis || cardId === 'VAMPIRIC_SHIELD') {
      this.playerController.grantAegis(true);
    }

    this.timeSystem.reset();
    if (this.challengeModifiers.realtimeHardcore) {
      this.timeSystem.setOverrideScale(1.0);
    }
    this.input.resetAll();
    this.replaySystem.startRecording();

    this.state = STATE.PLAYING;
    this.input.setGameplayActive(true);
    this.postFX.setViewmodelVisible(true);
    this.menuUI.hideAll();
    this.hud.clearFeed();
    this.hud.clearDangerIndicators();
    this.hud.setReplayMode(false);
    this.hud.setDeathMode(false);
    this.hud.show();

    const totalAlive = this.enemyManager.getAliveCount() + this.bossManager.getAliveCount();
    this._syncHudState(totalAlive);

    const bossId = this.rogueliteMode.getBossIdForWave(nextWave);
    const subtitle =
      bossId && BOSS_CONFIG[bossId]
        ? `BOSS WAVE · ${BOSS_CONFIG[bossId].name}`
        : bp.title;
    this.hud.showFlash(`WAVE ${String(nextWave).padStart(2, '0')}`, subtitle, 1500);
    this.input.requestLock();
  }

  restartCurrent(requestPointerLock = false) {
    if (this.mode === 'roguelite') {
      this.startEndlessRun(requestPointerLock);
    } else {
      this.startCampaignLevel(this.currentLevelIndex, requestPointerLock);
    }
  }

  _enterPauseState() {
    if (this.state !== STATE.PLAYING) return;
    this.input.setGameplayActive(false);
    this.state = STATE.PAUSED;
    this.input.exitLock();
    this.input.resetAll();
    this.menuUI.showPause();
  }

  _resumeFromPause() {
    if (this.state !== STATE.PAUSED) return;
    this.menuUI.hideAll();
    this.input.resetAll();
    this.state = STATE.PLAYING;
    this.input.setGameplayActive(true);
    this.input.requestLock();
  }

  _enterDeadState() {
    this.input.setGameplayActive(false);
    this.state = STATE.DEAD;
    this.replaySystem.isRecording = false;
    this.timeSystem.setOverrideScale(0.18);
    this.hud.clearDangerIndicators();
    this.hud.setDeathMode(true);
  }

  _handlePlayerHit(proj) {
    if (this.state !== STATE.PLAYING) return;
    if (this.playerController.isInvulnerable()) return;
    const src = proj && proj.pos ? proj.pos : null;
    this.playerController.kill(src);
  }

  _enterLevelReplay() {
    const bp = this.currentBlueprint;
    this.campaignTotalTime += this.levelTimeReal;

    const styleSummary = this.styleSystem.getLevelSummary();
    const clearResult = this.progressionSystem.evaluateLevelClear(this.currentLevelIndex, {
      timeReal: this.levelTimeReal,
      styleScore: styleSummary.finalScore,
      styleRank: styleSummary.finalRank,
      diedInLevel: this._deathsOnCurrentLevel > 0,
    });
    this._lastClearResult = clearResult;
    this.campaignLevelResults[this.currentLevelIndex] = {
      timeReal: this.levelTimeReal,
      kills: this.levelKills,
      styleRank: clearResult.styleRank,
      styleScore: clearResult.styleScore,
      medal: clearResult.medal,
    };

    bus.emit('level:clear', {
      index: this.currentLevelIndex,
      title: bp ? bp.title : '',
      timeReal: this.levelTimeReal,
      kills: this.levelKills,
      medal: clearResult.medal,
      styleRank: clearResult.styleRank,
      styleScore: clearResult.styleScore,
    });

    // Final capture before stopping gameplay entities
    this.replaySystem.recordStep(
      0.034,
      this.rendererManager.camera,
      this.weaponSystem,
      this.enemyManager,
      this.projectileSystem,
      this.playerController,
      this.bossManager
    );

    this.playerController._endGrapple(false);
    this.projectileSystem.clear();
    this.weaponSystem.clear();
    this.enemyManager.clear();
    this.bossManager.clear();
    this.shatterSystem.clear();
    this.input.setGameplayActive(false);
    this.input.exitLock();
    this.input.resetAll();

    this.state = STATE.REPLAY;
    this.postFX.setViewmodelVisible(false);
    this.hud.updateBoss(null);
    this.hud.updateTimer(0, false);

    const hasNext = this.currentLevelIndex + 1 < this.levelManager.getBlueprintCount();
    const nextPrompt = hasNext
      ? '[SPACE] NEXT LEVEL · [R] RESTART'
      : '[SPACE] COMPLETE CAMPAIGN · [R] RESTART';

    this.replaySystem.startPlayback();
    this.hud.setReplayMode(true, nextPrompt);

    const stampSub = bp
      ? `${bp.code} // ${bp.title} · ${clearResult.medal} · RANK ${clearResult.styleRank}`
      : `${clearResult.medal} · RANK ${clearResult.styleRank}`;
    this.hud.showFlash('CHAMBER CLEARED', stampSub, 1100, 'clear');
  }

  _advanceAfterReplay() {
    this.replaySystem.stopPlayback();
    this.hud.setReplayMode(false);
    const nextIdx = this.currentLevelIndex + 1;
    if (nextIdx < this.levelManager.getBlueprintCount()) {
      this._deathsOnCurrentLevel = 0;
      this.startCampaignLevel(nextIdx, true);
    } else {
      this.input.setGameplayActive(false);
      this.state = STATE.VICTORY;
      this.hud.hide();
      this.menuUI.hideAll();

      const rankOrder = ['D', 'C', 'B', 'A', 'S', 'SS', 'SSS'];
      const records = this.saveSystem.getAllRecords();
      const totalLevels = this.levelManager.getBlueprintCount();
      let totalTime = 0;
      let medalsEarned = 0;
      let bestRankIdx = -1;
      let rankSum = 0;
      let rankCount = 0;

      for (let i = 0; i < totalLevels; i++) {
        const sess = this.campaignLevelResults[i];
        const saved = records && records.levels ? records.levels[i] : null;
        const levelTime =
          sess && typeof sess.timeReal === 'number'
            ? sess.timeReal
            : saved && typeof saved.bestTime === 'number'
              ? saved.bestTime
              : 0;
        totalTime += levelTime;

        const levelMedal = (sess && sess.medal) || (saved && saved.medal) || null;
        if (levelMedal) medalsEarned++;

        const levelRank = (sess && sess.styleRank) || (saved && saved.bestRank) || null;
        const rIdx = levelRank ? rankOrder.indexOf(levelRank) : -1;
        if (rIdx >= 0) {
          if (rIdx > bestRankIdx) bestRankIdx = rIdx;
          rankSum += rIdx;
          rankCount++;
        }
      }

      const fallbackRank = this._lastClearResult ? this._lastClearResult.styleRank : 'D';
      const bestRank = bestRankIdx >= 0 ? rankOrder[bestRankIdx] : fallbackRank;
      const avgRank = rankCount > 0 ? rankOrder[Math.round(rankSum / rankCount)] : bestRank;

      this.menuUI.showVictory({
        timeReal: totalTime > 0 ? totalTime : this.campaignTotalTime,
        kills: this.campaignTotalKills,
        styleRank: bestRank,
        bestRank,
        avgRank,
        medalsEarned,
        totalLevels,
        medal: this._lastClearResult ? this._lastClearResult.medal : 'GOLD',
        modifiers: { ...this.challengeModifiers },
      });
    }
  }

  _loop(nowMs) {
    this._rafId = requestAnimationFrame((ts) => this._loop(ts));

    const rawDt = Math.min(0.05, Math.max(0.0001, (nowMs - this._lastTimeMs) * 0.001));
    this._lastTimeMs = nowMs;

    // FPS measurement
    this._fpsAccum += rawDt;
    this._fpsFrames++;
    if (this._fpsAccum >= 0.5) {
      this.currentFps = Math.round(this._fpsFrames / this._fpsAccum);
      this._fpsAccum = 0;
      this._fpsFrames = 0;
      const settings = this.menuUI.getSettings();
      this.hud.updateFps(this.currentFps, Boolean(settings.showFps));
    }

    this._step(rawDt);
    this.postFX.render();
    this.input.endFrame();
  }

  _step(rawDt) {
    if (this.state === STATE.MENU || this.state === STATE.VICTORY) {
      this._menuOrbitAngle += rawDt * 0.16;
      const r = 11.2;
      const cam = this.rendererManager.camera;
      cam.position.set(
        Math.cos(this._menuOrbitAngle) * r,
        4.6 + Math.sin(this._menuOrbitAngle * 0.7) * 0.6,
        Math.sin(this._menuOrbitAngle) * r
      );
      cam.lookAt(0, 1.35, -2.0);

      this.materials.update(rawDt, rawDt * 0.25, 0.25);
      this.postFX.update(rawDt, 1.0);
      this.audio.update(rawDt, 0.15, false, 0);
      return;
    }

    if (this.state === STATE.PAUSED) {
      if (this.input.pausePressed) {
        this._resumeFromPause();
        return;
      }
      if (this.input.restartPressed) {
        this.restartCurrent(true);
        return;
      }
      this.postFX.update(rawDt, this.timeSystem.timeScale);
      this.audio.update(rawDt, 0.04, false, 0);
      return;
    }

    if (this.state === STATE.CARD_PICK) {
      if (this.input.digitPressed >= 1 && this.input.digitPressed <= 3) {
        const card = this.activeCards[this.input.digitPressed - 1];
        if (card) {
          this._handleCardPicked(card.id);
          return;
        }
      }
      this.postFX.update(rawDt, 0.04);
      this.audio.update(rawDt, 0.04, false, 0);
      return;
    }

    if (this.state === STATE.REPLAY) {
      if (this.input.confirmPressed) {
        this._advanceAfterReplay();
        return;
      }
      if (this.input.restartPressed) {
        this.restartCurrent(true);
        return;
      }
      this.replaySystem.updatePlayback(rawDt);
      this.shatterSystem.update(rawDt, rawDt, []);
      this.materials.update(rawDt, rawDt, 1.0);
      this.postFX.update(rawDt, 1.0);
      this.audio.update(rawDt, 1.0, false, 0);
      return;
    }

    if (this.state === STATE.DEAD) {
      if (
        this.input.restartPressed ||
        ((this.input.confirmPressed || this.input.firePressed) &&
          this.playerController.deathTimer > 0.35)
      ) {
        this.restartCurrent(true);
        return;
      }
      const gDt = this.timeSystem.update(rawDt);
      this.playerController.update(rawDt, gDt, this._parkourContext);
      this.shatterSystem.update(gDt, rawDt, this.projectileSystem.getActiveProjectiles());
      this.materials.update(rawDt, gDt, this.timeSystem.timeScale);
      this.postFX.update(rawDt, this.timeSystem.timeScale);
      this.audio.update(rawDt, this.timeSystem.timeScale, false, 0);
      return;
    }

    // STATE.PLAYING
    if (this.input.restartPressed) {
      this.restartCurrent(true);
      return;
    }
    if (this.input.justUnlocked || this.input.pausePressed) {
      this._enterPauseState();
      return;
    }

    this.levelTimeReal += rawDt;

    // Apply live Style Rank cooldown buff to PlayerController abilities
    const styleBuffs = this.styleSystem.getStyleBuffs();
    this.playerController.setStyleCooldownMult(styleBuffs.cooldownMult);

    const gDt = this.timeSystem.update(rawDt);
    this.playerController.update(rawDt, gDt, this._parkourContext);

    // Update StyleSystem with zero-GC player motion snapshot
    this._stylePlayerState.isAirborne = !this.playerController.isGrounded;
    this._stylePlayerState.isWallRunning = this.playerController.isWallRunning;
    this._stylePlayerState.isSliding = this.playerController.isSliding;
    this._stylePlayerState.isDashing =
      this.playerController.isDashing || this.playerController.isGrappling;
    this.styleSystem.update(gDt, rawDt, this._stylePlayerState);

    // Update viewmodel
    const vel = this.playerController.velocity;
    const horizSpeed = Math.hypot(vel.x, vel.z);
    this._vmPlayerState.moveRatio = Math.min(1, horizSpeed / PLAYER_CONFIG.moveSpeed);
    this._vmPlayerState.isGrounded = this.playerController.isGrounded;
    this._vmPlayerState.isSliding = this.playerController.isSliding;
    this._vmPlayerState.isDashing = this.playerController.isDashing;
    this._vmPlayerState.isWallRunning = this.playerController.isWallRunning;
    this._vmPlayerState.lookDeltaX = this.input.lookDeltaX;
    this._vmPlayerState.lookDeltaY = this.input.lookDeltaY;
    this.viewmodel.update(rawDt, gDt, this._vmPlayerState);

    // Update weapon interactions
    this.weaponSystem.update(rawDt, gDt, this.enemyManager, this.playerController);

    // Update projectiles
    this._combatContext.playerCapsule = this.playerController.getCapsule();
    this._combatContext.isPlayerInvulnerable = this.playerController.isInvulnerable();
    this._combatContext.ricochetBounces =
      this.mode === 'roguelite' && this.rogueliteMode.modifiers.ricochet ? 1 : 0;
    this._combatContext.chainDeflect = Boolean(
      this.mode === 'roguelite' && this.rogueliteMode.modifiers.chainDeflect
    );
    this.projectileSystem.update(gDt, this._combatContext);

    // Update Enemy AI & Multi-Phase Boss AI
    this._playerPosScratch.copy(this.playerController.position);
    this.playerController.getEyePosition(this._playerEyeScratch);
    const onEnemyHitPlayer = (sourcePos) => {
      if (!this.playerController.isInvulnerable()) {
        this.playerController.kill(sourcePos);
      }
    };
    this.enemyManager.update(
      gDt,
      rawDt,
      this._playerPosScratch,
      this._playerEyeScratch,
      onEnemyHitPlayer
    );
    this.bossManager.update(
      gDt,
      rawDt,
      this._playerPosScratch,
      this._playerEyeScratch,
      onEnemyHitPlayer
    );

    // Check death transition immediately
    if (this.playerController.isDead && this.state === STATE.PLAYING) {
      this._enterDeadState();
      return;
    }

    // Record 30Hz Replay frame (including grapple tether & Boss entities)
    if (gDt > 0) {
      this.replaySystem.recordStep(
        gDt,
        this.rendererManager.camera,
        this.weaponSystem,
        this.enemyManager,
        this.projectileSystem,
        this.playerController,
        this.bossManager
      );
    }

    // Update visuals, adaptive time-warped audio & HUD
    this.shatterSystem.update(
      gDt,
      rawDt,
      this.projectileSystem.getActiveProjectiles()
    );
    this.materials.update(rawDt, gDt, this.timeSystem.timeScale);
    this.postFX.update(rawDt, this.timeSystem.timeScale);
    this.audio.update(rawDt, this.timeSystem.timeScale, true, this.styleSystem.rankIndex);

    const enemiesAlive = this.enemyManager.getAliveCount() + this.bossManager.getAliveCount();
    this._syncHudState(enemiesAlive);

    const threatCount = this.projectileSystem.getIncomingThreats(
      this._playerEyeScratch,
      this.playerController.yaw,
      this._incomingThreats
    );
    this.hud.updateDangerIndicators(this._incomingThreats, threatCount);

    // Check wave / level completion
    if (enemiesAlive === 0) {
      if (this.mode === 'roguelite') {
        this.progressionSystem.evaluateEndlessWave(this.rogueliteMode.wave);
        this.input.setGameplayActive(false);
        this.state = STATE.CARD_PICK;
        this.replaySystem.isRecording = false;
        this.hud.clearDangerIndicators();
        this.input.exitLock();
        this.input.resetAll();
        this.activeCards = this.rogueliteMode.onWaveCleared();
        this.menuUI.showCardPicker(this.rogueliteMode.wave, this.activeCards);
      } else if (
        this.currentBlueprint &&
        Array.isArray(this.currentBlueprint.waves) &&
        this.currentWaveIndex + 1 < this.currentBlueprint.waves.length
      ) {
        this.currentWaveIndex++;
        this._spawnCampaignWave(this.currentWaveIndex);
        this.hud.showFlash(
          `WAVE 0${this.currentWaveIndex + 1}`,
          'HOSTILES INBOUND',
          1050
        );
      } else {
        this._enterLevelReplay();
      }
    }
  }

  _syncHudState(enemiesAlive) {
    const wHud = this.weaponSystem.getHUDState();
    const pHud = this.playerController.getParkourHUDState();
    const s = this._hudState;
    s.weaponId = wHud.weaponId;
    s.weaponName = wHud.weaponName;
    s.ammo = wHud.ammo;
    s.maxAmmo = wHud.maxAmmo;
    s.reticle = wHud.reticle;
    s.catchTargetWeaponId = wHud.catchTargetWeaponId;
    s.catchTargetName = wHud.catchTargetName;
    s.canThrow = wHud.canThrow;
    s.dashCharges = this.playerController.dashCharges;
    s.maxDashCharges = PLAYER_CONFIG.maxDashCharges;
    s.dashCooldownNorm = this.playerController.dashCooldownTimer;
    s.parkour = pHud;
    s.grappleTargetLabel = pHud.grappleTargetLabel;
    s.timeScale = this.timeSystem.timeScale;
    s.enemiesAlive = enemiesAlive;

    if (this.mode === 'roguelite') {
      s.modeLabel = 'ENDLESS OVERDRIVE';
      s.levelCode = `${this.currentBlueprint ? this.currentBlueprint.code : '01'} // OVERDRIVE`;
      s.levelTitle = this.currentBlueprint ? this.currentBlueprint.title : 'ARENA';
      s.waveLabel = `WAVE ${String(this.rogueliteMode.wave).padStart(2, '0')}`;
    } else {
      const bp = this.currentBlueprint || LEVEL_META[this.currentLevelIndex];
      const actNum = bp && bp.act ? bp.act : 1;
      s.modeLabel = `ACT ${actNum === 3 ? 'III' : actNum === 2 ? 'II' : 'I'} · CAMPAIGN`;
      s.levelCode = `${bp.code} // ${bp.title}`;
      s.levelTitle = s.modeLabel;
      const totalWaves =
        this.currentBlueprint && this.currentBlueprint.waves
          ? this.currentBlueprint.waves.length
          : 1;
      s.waveLabel = bp && bp.bossId
        ? 'BOSS SANCTUM'
        : `WAVE 0${this.currentWaveIndex + 1}/0${totalWaves}`;
    }

    this.hud.updateState(s);
    this.hud.updateStyle(this.styleSystem.getHUDState());
    this.hud.updateBoss(this.bossManager.getBossHUDState());
    this.hud.updateTimer(
      this.levelTimeReal,
      Boolean(this.menuUI.getSettings().showSpeedrunTimer)
    );
  }

  _exposeDebugAPI() {
    window.__CHRONO_DEBUG__ = {
      getDiagnostics: () => {
        const camPos = this.rendererManager.camera.position;
        const pPos = this.playerController.position;
        const pVel = this.playerController.velocity;
        let hasNaN =
          Number.isNaN(camPos.x) ||
          Number.isNaN(camPos.y) ||
          Number.isNaN(camPos.z) ||
          Number.isNaN(pPos.x) ||
          Number.isNaN(pPos.y) ||
          Number.isNaN(pPos.z) ||
          Number.isNaN(pVel.x) ||
          Number.isNaN(pVel.y) ||
          Number.isNaN(pVel.z) ||
          Number.isNaN(this.timeSystem.timeScale);

        const enemies = this.enemyManager.getEnemies();
        for (let i = 0; i < enemies.length; i++) {
          const ep = enemies[i].pos;
          if (Number.isNaN(ep.x) || Number.isNaN(ep.y) || Number.isNaN(ep.z)) {
            hasNaN = true;
          }
        }
        if (this.bossManager.boss && this.bossManager.boss.pos) {
          const bp = this.bossManager.boss.pos;
          if (Number.isNaN(bp.x) || Number.isNaN(bp.y) || Number.isNaN(bp.z)) {
            hasNaN = true;
          }
        }
        const projs = this.projectileSystem.getActiveProjectiles();
        for (let i = 0; i < projs.length; i++) {
          const pp = projs[i].pos;
          if (Number.isNaN(pp.x) || Number.isNaN(pp.y) || Number.isNaN(pp.z)) {
            hasNaN = true;
          }
        }

        const styleHud = this.styleSystem.getHUDState();
        const bossHud = this.bossManager.getBossHUDState();

        return {
          state: this.state,
          mode: this.mode,
          bootDurationMs: Math.round(this.bootDurationMs * 10) / 10,
          fps: this.currentFps,
          levelIndex: this.currentLevelIndex,
          levelTitle: this.currentBlueprint ? this.currentBlueprint.title : null,
          act: this.currentBlueprint ? this.currentBlueprint.act || 1 : 1,
          waveIndex: this.currentWaveIndex,
          rogueliteWave: this.rogueliteMode.wave,
          timeScale: Math.round(this.timeSystem.timeScale * 1000) / 1000,
          weaponId: this.weaponSystem.weaponId,
          ammo: this.weaponSystem.ammo,
          enemiesAlive: this.enemyManager.getAliveCount() + this.bossManager.getAliveCount(),
          regularEnemiesAlive: this.enemyManager.getAliveCount(),
          bossAlive: this.bossManager.getAliveCount(),
          bossState: { ...bossHud },
          styleRank: styleHud.rank,
          styleScore: styleHud.score,
          isWallRunning: this.playerController.isWallRunning,
          isGrappling: this.playerController.isGrappling,
          isSlamming: this.playerController.isSlamming,
          aegisActive: this.playerController.aegisActive,
          grappleAnchors: this.levelManager.getGrappleAnchors().length,
          challengeModifiers: { ...this.challengeModifiers },
          activeProjectiles: projs.length,
          worldWeapons: this.weaponSystem.getWorldWeapons().length,
          replayFrames: this.replaySystem._frameCount,
          replayPlaying: this.replaySystem.isPlaying,
          hasNaN,
          webglRendererInfo: {
            drawCalls: this.rendererManager.webglRenderer.info.render.calls,
            triangles: this.rendererManager.webglRenderer.info.render.triangles,
          },
        };
      },
      getLevelCount: () => this.levelManager.getBlueprintCount(),
      loadCampaignLevel: (idx) => {
        this._deathsOnCurrentLevel = 0;
        this.startCampaignLevel(idx, false);
      },
      startEndless: (startWave = 1) => this.startEndlessRun(false, startWave),
      openMenu: () => this.enterMenu(),
      stepSimulation: (frames = 10, dt = 0.016) => {
        for (let i = 0; i < frames; i++) {
          this._step(dt);
          this.postFX.render();
          this.input.endFrame();
        }
      },
      getStyleState: () => ({
        ...this.styleSystem.getHUDState(),
        ...this.styleSystem.getStyleBuffs(),
        ...this.styleSystem.getLevelSummary(),
      }),
      getBossState: () => ({
        ...this.bossManager.getBossHUDState(),
        aliveCount: this.bossManager.getAliveCount(),
        bossId: this.bossManager.boss ? this.bossManager.boss.bossId : null,
      }),
      setChallengeModifiers: (mods = {}) => {
        for (const key of ['katanaOnly', 'realtimeHardcore', 'glassCannon']) {
          if (key in mods) {
            this.saveSystem.setModifier(key, Boolean(mods[key]));
          }
        }
        const updated = this.saveSystem.getModifiers();
        this._applyChallengeModifiers(updated);
        return updated;
      },
      getSaveData: () => this.saveSystem.getAllRecords(),
      triggerParkourTest: () => {
        // Deterministically exercises Grapple [E], airborne Ground Slam [C], and Wall-Run
        if (this.state !== STATE.PLAYING) {
          this.startCampaignLevel(8, false); // 09 OBSIDIAN CANYON (wall-run fins + grapple anchors)
        }

        let grappleTriggered = false;
        let slamTriggered = false;
        let wallRunTriggered = false;

        // 1. Aim at first grapple anchor (or forward wall) and trigger Grapple [E]
        const anchors = this.levelManager.getGrappleAnchors();
        if (anchors.length > 0) {
          const a = anchors[0];
          const eye = new THREE.Vector3();
          this.playerController.getEyePosition(eye);
          const dx = a.x - eye.x;
          const dy = a.y - eye.y;
          const dz = a.z - eye.z;
          this.playerController.yaw = Math.atan2(-dx, -dz);
          this.playerController.pitch = Math.atan2(dy, Math.hypot(dx, dz));
          this.playerController._syncCamera();
        }
        this._step(0.016);
        this.input.endFrame();

        this.input.grapplePressed = true;
        this._step(0.016);
        grappleTriggered = this.playerController.isGrappling;
        this.input.endFrame();

        for (let i = 0; i < 8; i++) {
          this._step(0.016);
          if (this.playerController.isGrappling) grappleTriggered = true;
          this.input.endFrame();
        }

        // 2. While airborne (or after boosting upward), trigger Ground Slam [C]
        this.playerController._endGrapple(false);
        this.playerController.position.y = Math.max(this.playerController.position.y, 3.2);
        this.playerController.isGrounded = false;
        this.input.slidePressed = true;
        this._step(0.016);
        slamTriggered = this.playerController.isSlamming;
        this.input.endFrame();

        for (let i = 0; i < 20 && !this.playerController.isGrounded; i++) {
          this._step(0.016);
          this.input.endFrame();
        }

        // 3. Position alongside a vertical wall, give forward speed + jumpHeld -> Wall-Run!
        const hit = { hit: false, distance: 0, point: { x: 0, y: 0, z: 0 }, normal: { x: 0, y: 0, z: 0 }, collider: null };
        const origin = new THREE.Vector3(0, 2.2, 0);
        const dirs = [
          new THREE.Vector3(-1, 0, 0),
          new THREE.Vector3(1, 0, 0),
          new THREE.Vector3(0, 0, -1),
        ];
        for (let d = 0; d < dirs.length; d++) {
          const res = this.physics.raycastWorld(origin, dirs[d], 24, hit);
          if (res.hit && Math.abs(res.normal.y) < 0.2) {
            this.playerController.position.set(
              res.point.x + res.normal.x * 0.62,
              1.6,
              res.point.z + res.normal.z * 0.62
            );
            // Face tangent along the wall
            const tx = -res.normal.z;
            const tz = res.normal.x;
            this.playerController.yaw = Math.atan2(-tx, -tz);
            this.playerController.pitch = 0;
            this.playerController.isGrounded = false;
            this.playerController.velocity.set(tx * 9.5, 1.0, tz * 9.5);
            break;
          }
        }
        this.input.jumpHeld = true;
        this.input.moveZ = 1;
        for (let i = 0; i < 6; i++) {
          this._step(0.016);
          if (this.playerController.isWallRunning) wallRunTriggered = true;
          this.input.endFrame();
        }
        this.input.jumpHeld = false;
        this.input.moveZ = 0;
        this.postFX.render();

        return {
          grappleTriggered,
          slamTriggered,
          wallRunTriggered,
          parkourHud: { ...this.playerController.getParkourHUDState() },
        };
      },
      triggerCombatShowcase: () => {
        this.input.moveZ = 1;
        for (let i = 0; i < 15; i++) {
          this._step(0.016);
          this.input.endFrame();
        }
        this.input.moveZ = 0;
        const eye = new THREE.Vector3();
        const fwd = new THREE.Vector3();
        this.playerController.getEyePosition(eye);
        this.playerController.getForwardDir(fwd);
        const bulletPos = eye.clone().addScaledVector(fwd, 1.4);
        this.projectileSystem.spawnBullet({
          origin: bulletPos,
          dir: fwd.clone().multiplyScalar(-1),
          speed: 28,
          isPlayerOwned: false,
        });
        const deflected = this.projectileSystem.deflectInCone(eye, fwd, 3.5, 0.3);
        if (deflected > 0) {
          bus.emit('bullet:deflect', { count: deflected, origin: eye });
          bus.emit('postfx:pulse', { type: 'deflect', intensity: 1 });
        }
        const enemies = this.enemyManager.getEnemies();
        if (enemies.length > 0) {
          this.enemyManager.killEnemy(enemies[0], fwd);
        }
        this.postFX.render();
        return {
          deflected,
          remainingEnemies: this.enemyManager.getAliveCount() + this.bossManager.getAliveCount(),
          style: { ...this.styleSystem.getHUDState() },
        };
      },
      triggerReplayTest: () => {
        const fwd = new THREE.Vector3(0, 0, -1);
        if (this.bossManager.boss && this.bossManager.boss.alive) {
          this.bossManager._defeatBoss(this.bossManager.boss, fwd);
        }
        const enemies = this.enemyManager.getEnemies();
        for (let i = enemies.length - 1; i >= 0; i--) {
          this.enemyManager.killEnemy(enemies[i], fwd);
        }
        this._step(0.016);
        this.postFX.render();
        return {
          state: this.state,
          replayPlaying: this.replaySystem.isPlaying,
          clearResult: this._lastClearResult,
        };
      },
    };
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.__CHRONO_APP__ = new ChronoGlassApp();
});
