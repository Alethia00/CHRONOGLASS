import * as CONFIG from '../config.js';
import { bus } from '../core/EventBus.js';
import { ROGUELITE_ARENA_INDICES } from '../world/ArenaBlueprints.js';

const BOSS_CYCLE = Object.freeze(['WARDEN', 'PHANTOM', 'ARCHITECT']);

const BOSS_DISPLAY_NAMES = Object.freeze({
  WARDEN: 'THE WARDEN',
  PHANTOM: 'THE PHANTOM',
  ARCHITECT: 'THE ARCHITECT',
});

const FALLBACK_UPGRADE_CARDS = Object.freeze([
  Object.freeze({
    id: 'RICOCHET',
    title: 'RICOCHET',
    icon: '◈',
    desc: 'Player and deflected rounds bounce once off architectural walls.',
  }),
  Object.freeze({
    id: 'BLINK_DASH',
    title: 'BLINK DASH',
    icon: '⚡',
    desc: '-35% Dash cooldown and brief invulnerability during every dash.',
  }),
  Object.freeze({
    id: 'SHATTER_NOVA',
    title: 'SHATTER NOVA',
    icon: '✴',
    desc: 'Shattered enemies erupt into lethal homing crystal shrapnel.',
  }),
  Object.freeze({
    id: 'MAGNET_HANDS',
    title: 'MAGNET HANDS',
    icon: '◎',
    desc: 'Doubles weapon catch range and widens snatch angle.',
  }),
  Object.freeze({
    id: 'KATANA_WAVE',
    title: 'KATANA WAVE',
    icon: '⚔',
    desc: 'Katana swings project a short-range piercing cyan slash arc.',
  }),
  Object.freeze({
    id: 'OVERCLOCK',
    title: 'OVERCLOCK',
    icon: '⬡',
    desc: '+50% magazine capacity on every firearm you pick up or snatch.',
  }),
  Object.freeze({
    id: 'SHOCKWAVE_SLAM',
    title: 'SHOCKWAVE SLAM',
    icon: '▼',
    desc: '+50% Ground Slam blast radius and amplified crystal launch impulse.',
  }),
  Object.freeze({
    id: 'DOUBLE_GRAPPLE',
    title: 'DOUBLE GRAPPLE',
    icon: '⟐',
    desc: 'Extends Grapple range to 35m and reloads held firearm on enemy yank.',
  }),
  Object.freeze({
    id: 'VAMPIRIC_SHIELD',
    title: 'VAMPIRIC SHIELD',
    icon: '❖',
    desc: 'Every 5 shatters restores an Aegis Crystal Shield absorbing 1 fatal hit.',
  }),
  Object.freeze({
    id: 'CHAIN_DEFLECT',
    title: 'CHAIN DEFLECT',
    icon: '✦',
    desc: 'Deflected rounds arc and ricochet toward a nearby enemy after impact.',
  }),
  Object.freeze({
    id: 'AKIMBO_OVERDRIVE',
    title: 'AKIMBO OVERDRIVE',
    icon: '⁑',
    desc: '+50% Twin SMGs fire rate and magazine capacity.',
  }),
  Object.freeze({
    id: 'PRISM_SHRAPNEL',
    title: 'PRISM SHRAPNEL',
    icon: '✧',
    desc: 'Prism Charges detonate with extra high-velocity crystal fragments.',
  }),
]);

export class RogueliteMode {
  constructor(levelManager, enemyManager, weaponSystem) {
    this.levelManager = levelManager;
    this.enemyManager = enemyManager;
    this.weaponSystem = weaponSystem;
    this.bossManager = null;

    this.active = false;
    this.wave = 1;
    this.pickedCards = [];
    this.currentDraft = [];
    this.modifiers = {
      ricochet: false,
      blinkDash: false,
      shatterNova: false,
      magnetHands: false,
      katanaWave: false,
      overclock: false,
      shockwaveSlam: false,
      doubleGrapple: false,
      vampiricShield: false,
      chainDeflect: false,
      akimboOverdrive: false,
      prismShrapnel: false,
    };
    this.challengeModifiers = {
      katanaOnly: false,
      realtimeHardcore: false,
      glassCannon: false,
    };

    this._lastArenaIndex = -1;
  }

  setBossManager(bossManager) {
    this.bossManager = bossManager || null;
  }

  setModifiers(challengeMods) {
    if (!challengeMods || typeof challengeMods !== 'object') return;
    this.challengeModifiers.katanaOnly = Boolean(challengeMods.katanaOnly);
    this.challengeModifiers.realtimeHardcore = Boolean(challengeMods.realtimeHardcore);
    this.challengeModifiers.glassCannon = Boolean(challengeMods.glassCannon);
    this._syncModifiers();
  }

  _getCardPool() {
    if (Array.isArray(CONFIG.UPGRADE_CARDS) && CONFIG.UPGRADE_CARDS.length >= 12) {
      return CONFIG.UPGRADE_CARDS;
    }
    return FALLBACK_UPGRADE_CARDS;
  }

  _resetModifiers() {
    this.modifiers.ricochet = false;
    this.modifiers.blinkDash = false;
    this.modifiers.shatterNova = false;
    this.modifiers.magnetHands = false;
    this.modifiers.katanaWave = false;
    this.modifiers.overclock = false;
    this.modifiers.shockwaveSlam = false;
    this.modifiers.doubleGrapple = false;
    this.modifiers.vampiricShield = false;
    this.modifiers.chainDeflect = false;
    this.modifiers.akimboOverdrive = false;
    this.modifiers.prismShrapnel = false;
  }

  _syncModifiers() {
    const combined = this.getModifiers();
    if (this.enemyManager && typeof this.enemyManager.setModifiers === 'function') {
      this.enemyManager.setModifiers(combined);
    }
    if (this.weaponSystem && typeof this.weaponSystem.setModifiers === 'function') {
      this.weaponSystem.setModifiers(combined);
    }
  }

  isBossWave(waveNum = this.wave) {
    const w = Math.max(1, waveNum | 0);
    return w % 5 === 0;
  }

  getBossIdForWave(waveNum = this.wave) {
    const w = Math.max(1, waveNum | 0);
    if (w % 5 !== 0) return null;
    const cycleIdx = Math.floor(w / 5 - 1) % BOSS_CYCLE.length;
    return BOSS_CYCLE[cycleIdx];
  }

  startRun() {
    this.active = true;
    this.wave = 1;
    this.pickedCards.length = 0;
    this.currentDraft.length = 0;
    this._lastArenaIndex = -1;
    this._resetModifiers();
    this._syncModifiers();
    return this.startWave(1);
  }

  _pickArenaIndex(waveNum) {
    const maxCount =
      this.levelManager && typeof this.levelManager.getBlueprintCount === 'function'
        ? this.levelManager.getBlueprintCount()
        : 20;

    const validPool = [];
    for (let i = 0; i < ROGUELITE_ARENA_INDICES.length; i++) {
      const idx = ROGUELITE_ARENA_INDICES[i];
      if (idx >= 0 && idx < maxCount) {
        validPool.push(idx);
      }
    }
    if (validPool.length === 0) {
      return 0;
    }

    // Rotate cleanly across all 3 Acts in order on first cycle, then pseudo-random without repeats
    if (waveNum <= validPool.length) {
      return validPool[waveNum - 1];
    }

    let candidate = validPool[Math.floor(Math.random() * validPool.length)];
    if (validPool.length > 1 && candidate === this._lastArenaIndex) {
      candidate = validPool[(validPool.indexOf(candidate) + 1) % validPool.length];
    }
    return candidate;
  }

  _resolveSafeArchetype(archetype) {
    const archetypes = CONFIG.ENEMY_ARCHETYPES;
    if (archetypes && archetypes[archetype]) {
      return archetype;
    }
    if (archetype === 'HEAVY') return 'BREACHER';
    if (archetype === 'DRONE') return 'STRIKER';
    return 'STRIKER';
  }

  _pickArchetypeForWave(waveNum, slotIdx) {
    let pick = 'STRIKER';
    if (waveNum === 1) {
      pick = slotIdx === 2 ? 'RUSHER' : 'STRIKER';
    } else if (waveNum === 2) {
      const table = ['STRIKER', 'BREACHER', 'RUSHER', 'DRONE'];
      pick = table[slotIdx % table.length];
    } else if (waveNum === 3) {
      const table = ['STRIKER', 'BREACHER', 'RUSHER', 'ENFORCER', 'DRONE'];
      pick = table[slotIdx % table.length];
    } else if (waveNum === 4) {
      const table = ['ENFORCER', 'BREACHER', 'RUSHER', 'DRONE', 'HEAVY', 'STRIKER'];
      pick = table[(slotIdx + waveNum) % table.length];
    } else {
      const table = ['ENFORCER', 'BREACHER', 'RUSHER', 'SNIPER', 'DRONE', 'HEAVY', 'STRIKER'];
      pick = table[(slotIdx + waveNum) % table.length];
    }
    return this._resolveSafeArchetype(pick);
  }

  startWave(waveNum) {
    this.wave = Math.max(1, waveNum | 0);
    const arenaIdx = this._pickArenaIndex(this.wave);
    this._lastArenaIndex = arenaIdx;

    if (this.enemyManager) {
      this.enemyManager.clear();
    }
    if (this.bossManager && typeof this.bossManager.clear === 'function') {
      this.bossManager.clear();
    }
    if (this.weaponSystem && typeof this.weaponSystem.clear === 'function') {
      this.weaponSystem.clear();
    }

    const bp = this.levelManager.loadBlueprint(arenaIdx);
    this._syncModifiers();

    const katanaOnly = Boolean(this.challengeModifiers.katanaOnly);
    if (this.weaponSystem && bp.playerSpawn) {
      const startWeapon = katanaOnly
        ? 'KATANA'
        : bp.playerSpawn.startWeapon || 'PISTOL';
      this.weaponSystem.equip(startWeapon);
    }

    if (this.weaponSystem && Array.isArray(bp.pickups)) {
      for (let i = 0; i < bp.pickups.length; i++) {
        const pk = bp.pickups[i];
        if (katanaOnly && pk.weaponId !== 'KATANA') continue;
        this.weaponSystem.spawnWorldWeapon({
          weaponId: pk.weaponId,
          ammo: pk.ammo,
          position: { x: pk.pos[0], y: pk.pos[1] + 0.45, z: pk.pos[2] },
          velocity: null,
          isThrownByPlayer: false,
          spin: false,
        });
      }
    }

    const spawns =
      bp.rogueliteSpawns && bp.rogueliteSpawns.length > 0
        ? bp.rogueliteSpawns
        : [[0, 0, -6]];

    const bossId = this.getBossIdForWave(this.wave);
    let bossSpawned = false;

    if (bossId && this.bossManager && typeof this.bossManager.spawnBoss === 'function') {
      const bossOrigin =
        Array.isArray(bp.bossSpawn) && bp.bossSpawn.length >= 3
          ? bp.bossSpawn
          : spawns[0];
      const bossPos = [
        bossOrigin[0],
        bossId === 'ARCHITECT' ? Math.max(2.6, bossOrigin[1] + 2.4) : bossOrigin[1],
        bossOrigin[2],
      ];
      this.bossManager.spawnBoss(bossId, bossPos, 0);
      bossSpawned = true;
    }

    if (bossSpawned) {
      // Scaling crystal escorts alongside boss waves (Wave 5: 3, Wave 10: 5, Wave 15: 7, cap 8)
      const bossTier = Math.floor(this.wave / 5);
      const escortCount = Math.min(8, 1 + bossTier * 2);
      for (let i = 0; i < escortCount; i++) {
        const slot = spawns.length > 1 ? (i % (spawns.length - 1)) + 1 : 0;
        const sp = spawns[slot];
        const ringAngle = (i / Math.max(1, escortCount)) * Math.PI * 2;
        const offsetScale = spawns.length <= 1 || i >= spawns.length - 1 ? 2.2 : 0;
        const jitterX = Math.cos(ringAngle) * offsetScale;
        const jitterZ = Math.sin(ringAngle) * offsetScale;
        const archetype = this._pickArchetypeForWave(this.wave, i + bossTier);
        if (this.enemyManager) {
          this.enemyManager.spawnEnemy(
            archetype,
            [sp[0] + jitterX, sp[1], sp[2] + jitterZ],
            0
          );
        }
      }
    } else {
      const enemyCount = Math.min(14, 2 + this.wave);
      for (let i = 0; i < enemyCount; i++) {
        const sp = spawns[i % spawns.length];
        const jitterX = i >= spawns.length ? ((i % 3) - 1) * 1.15 : 0;
        const jitterZ = i >= spawns.length ? -1.15 : 0;
        const archetype = this._pickArchetypeForWave(this.wave, i);
        if (this.enemyManager) {
          this.enemyManager.spawnEnemy(
            archetype,
            [sp[0] + jitterX, sp[1], sp[2] + jitterZ],
            0
          );
        }
      }
    }

    const bossLabel = bossId
      ? (CONFIG.BOSS_CONFIG && CONFIG.BOSS_CONFIG[bossId] && CONFIG.BOSS_CONFIG[bossId].name) ||
        BOSS_DISPLAY_NAMES[bossId] ||
        bossId
      : null;

    bus.emit('level:loaded', {
      mode: 'roguelite',
      index: bp.index,
      code: bp.code,
      title: bp.title,
      subtitle: bossLabel
        ? `ENDLESS OVERDRIVE · WAVE ${this.wave} · BOSS: ${bossLabel}`
        : `ENDLESS OVERDRIVE · WAVE ${this.wave}`,
      wave: this.wave,
      bossId: bossSpawned ? bossId : null,
    });

    return bp;
  }

  onWaveCleared() {
    const cardPool = this._getCardPool();
    const unpicked = [];
    const picked = [];
    for (let i = 0; i < cardPool.length; i++) {
      const card = cardPool[i];
      if (this.pickedCards.indexOf(card.id) === -1) {
        unpicked.push(card);
      } else {
        picked.push(card);
      }
    }

    // Shuffle unpicked and fallback pool cleanly
    for (let i = unpicked.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = unpicked[i];
      unpicked[i] = unpicked[j];
      unpicked[j] = tmp;
    }
    for (let i = picked.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = picked[i];
      picked[i] = picked[j];
      picked[j] = tmp;
    }

    const drafted = [];
    for (let i = 0; i < unpicked.length && drafted.length < 3; i++) {
      drafted.push(unpicked[i]);
    }
    for (let i = 0; i < picked.length && drafted.length < 3; i++) {
      drafted.push(picked[i]);
    }

    this.currentDraft = drafted;
    bus.emit('roguelite:wave_clear', {
      wave: this.wave,
      cards: drafted,
    });

    return drafted;
  }

  applyCard(cardId) {
    if (this.pickedCards.indexOf(cardId) === -1) {
      this.pickedCards.push(cardId);
    }

    switch (cardId) {
      case 'RICOCHET':
        this.modifiers.ricochet = true;
        break;
      case 'BLINK_DASH':
        this.modifiers.blinkDash = true;
        break;
      case 'SHATTER_NOVA':
        this.modifiers.shatterNova = true;
        break;
      case 'MAGNET_HANDS':
        this.modifiers.magnetHands = true;
        break;
      case 'KATANA_WAVE':
        this.modifiers.katanaWave = true;
        break;
      case 'OVERCLOCK':
        this.modifiers.overclock = true;
        break;
      case 'SHOCKWAVE_SLAM':
        this.modifiers.shockwaveSlam = true;
        break;
      case 'DOUBLE_GRAPPLE':
        this.modifiers.doubleGrapple = true;
        break;
      case 'VAMPIRIC_SHIELD':
        this.modifiers.vampiricShield = true;
        break;
      case 'CHAIN_DEFLECT':
        this.modifiers.chainDeflect = true;
        break;
      case 'AKIMBO_OVERDRIVE':
        this.modifiers.akimboOverdrive = true;
        break;
      case 'PRISM_SHRAPNEL':
        this.modifiers.prismShrapnel = true;
        break;
      default:
        break;
    }

    this._syncModifiers();
    bus.emit('roguelite:card_picked', { cardId });
    return this.getModifiers();
  }

  getModifiers() {
    return {
      ...this.modifiers,
      ...this.challengeModifiers,
    };
  }

  getState() {
    return {
      active: this.active,
      wave: this.wave,
      pickedCards: [...this.pickedCards],
      modifiers: this.getModifiers(),
      challengeModifiers: { ...this.challengeModifiers },
      currentDraft: [...this.currentDraft],
      isBossWave: this.isBossWave(this.wave),
      bossId: this.getBossIdForWave(this.wave),
    };
  }
}
