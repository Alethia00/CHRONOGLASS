import * as CONFIG from '../config.js';
import { bus } from '../core/EventBus.js';

const FALLBACK_STYLE_RANKS = Object.freeze([
  Object.freeze({ rank: 'D', minScore: 0, color: '#8f949e', cooldownMult: 1.0 }),
  Object.freeze({ rank: 'C', minScore: 150, color: '#e4e2dc', cooldownMult: 1.05 }),
  Object.freeze({ rank: 'B', minScore: 350, color: '#38d6ff', cooldownMult: 1.1 }),
  Object.freeze({ rank: 'A', minScore: 650, color: '#ffd166', cooldownMult: 1.16 }),
  Object.freeze({ rank: 'S', minScore: 1050, color: '#ff9a1f', cooldownMult: 1.22 }),
  Object.freeze({ rank: 'SS', minScore: 1600, color: '#ff5570', cooldownMult: 1.28 }),
  Object.freeze({ rank: 'SSS', minScore: 2300, color: '#ff1438', cooldownMult: 1.35 }),
]);

const MULTIKILL_WINDOW = 2.2;
const DECAY_GRACE_TIME = 0.75;
const MAX_SCORE = 3200;
const MAX_RECENT_BONUSES = 6;
const BONUS_LIFETIME_REAL = 3.2;
const COMBAT_ACTIVE_WINDOW = 8.5;
const BOSS_HIT_THROTTLE = 0.25;
const UTILITY_SCORE_CAP = 649; // Ceiling of B rank (A starts at 650)
const UTILITY_MAX_RANK_INDEX = 2; // B rank index
const UTILITY_DECAY_TABLE = Object.freeze([1.0, 0.4, 0.1, 0.0]);

export class StyleSystem {
  constructor() {
    this._ranks =
      Array.isArray(CONFIG.STYLE_RANKS) && CONFIG.STYLE_RANKS.length > 0
        ? CONFIG.STYLE_RANKS
        : FALLBACK_STYLE_RANKS;

    this.score = 0;
    this.peakScore = 0;
    this.rankIndex = 0;
    this.glassCannon = false;
    this.multiplier = 1.0;

    this._multikillCount = 0;
    this._multikillTimer = 0;
    this._graceTimer = 0;
    this._deflectKillWindow = 0;
    this._deflectCreditCount = 0;
    this._throwWindow = 0;
    this._slamWindow = 0;

    // Combat gating & boss-hit throttle (zero hot-loop GC)
    this._combatActiveTimer = 0;
    this._hasCombatInEncounter = false;
    this._bossHitThrottle = 0;

    // Pre-allocated per-trick diminishing-returns repeat counters for non-kill utility tricks
    this._trickRepeatCounts = {
      '+MID-AIR CATCH': 0,
      '+SNATCH': 0,
      '+WEAPON THROW': 0,
      '+GROUND SLAM': 0,
      '+AIRBORNE': 0,
    };

    // Pre-allocated player state cache (zero hot-loop GC)
    this._playerState = {
      isAirborne: false,
      isWallRunning: false,
      isSliding: false,
      isDashing: false,
    };

    // Pre-allocated recent bonus entries + exposed slice view
    this._bonusPool = [];
    for (let i = 0; i < MAX_RECENT_BONUSES; i++) {
      this._bonusPool.push({ label: '', points: 0, age: 0, active: false });
    }
    this._recentBonusesView = [];

    // Pre-allocated return objects for zero-GC getters
    this._hudState = {
      score: 0,
      rank: this._ranks[0].rank,
      rankIndex: 0,
      rankColor: this._ranks[0].color,
      progressNorm: 0,
      multiplier: 1.0,
      recentBonuses: this._recentBonusesView,
    };

    this._buffs = {
      cooldownMult: this._ranks[0].cooldownMult,
      synthIntensity: 0,
    };

    this._bonusEventPayload = {
      label: '',
      points: 0,
      rank: this._ranks[0].rank,
      score: 0,
    };

    this._rankEventPayload = {
      rank: this._ranks[0].rank,
      rankIndex: 0,
      previousIndex: 0,
    };

    this._unsubs = [];
    this._bindEvents();
  }

  _bindEvents() {
    this._unsubs.push(
      bus.on('enemy:shattered', (payload) => this._onEnemyShattered(payload)),
      bus.on('enemy:hit', (payload) => this._onEnemyHit(payload)),
      bus.on('bullet:deflect', (payload) => this._onBulletDeflect(payload)),
      bus.on('weapon:catch', (payload) => this._onWeaponCatch(payload)),
      bus.on('weapon:throw', (payload) => this._onWeaponThrow(payload)),
      bus.on('weapon:fire', () => this._onWeaponFire()),
      bus.on('shield:shattered', (payload) => this._onShieldShattered(payload)),
      bus.on('player:slam_land', () => this._onSlamLand()),
      bus.on('boss:hit', (payload) => this._onBossHit(payload)),
      bus.on('boss:phase_break', () => this._onBossPhaseBreak()),
      bus.on('boss:defeated', () => this._onBossDefeated())
    );
  }

  _resetTrickFreshness() {
    const counts = this._trickRepeatCounts;
    counts['+MID-AIR CATCH'] = 0;
    counts['+SNATCH'] = 0;
    counts['+WEAPON THROW'] = 0;
    counts['+GROUND SLAM'] = 0;
    counts['+AIRBORNE'] = 0;
  }

  _markCombatAction() {
    this._hasCombatInEncounter = true;
    this._combatActiveTimer = COMBAT_ACTIVE_WINDOW;
    this._resetTrickFreshness();
  }

  _rankIndexForScore(score) {
    const ranks = this._ranks;
    let idx = 0;
    for (let i = ranks.length - 1; i >= 0; i--) {
      if (score >= ranks[i].minScore) {
        idx = i;
        break;
      }
    }
    return idx;
  }

  _syncRank(emitIfChanged = true) {
    const prevIdx = this.rankIndex;
    let nextIdx = this._rankIndexForScore(this.score);
    if (!this._hasCombatInEncounter && nextIdx > UTILITY_MAX_RANK_INDEX) {
      nextIdx = UTILITY_MAX_RANK_INDEX;
    }
    this.rankIndex = nextIdx;
    if (emitIfChanged && nextIdx !== prevIdx) {
      const tier = this._ranks[nextIdx];
      this._rankEventPayload.rank = tier.rank;
      this._rankEventPayload.rankIndex = nextIdx;
      this._rankEventPayload.previousIndex = prevIdx;
      bus.emit('style:rank_changed', this._rankEventPayload);
    }
  }

  _pushRecentBonus(label, points) {
    // Shift entries down so index 0 is newest without heap allocation
    for (let i = MAX_RECENT_BONUSES - 1; i > 0; i--) {
      const dst = this._bonusPool[i];
      const src = this._bonusPool[i - 1];
      dst.label = src.label;
      dst.points = src.points;
      dst.age = src.age;
      dst.active = src.active;
    }
    const head = this._bonusPool[0];
    head.label = label;
    head.points = points;
    head.age = 0;
    head.active = true;
    this._rebuildRecentView();
  }

  _rebuildRecentView() {
    this._recentBonusesView.length = 0;
    for (let i = 0; i < MAX_RECENT_BONUSES; i++) {
      const entry = this._bonusPool[i];
      if (entry.active) {
        this._recentBonusesView.push(entry);
      }
    }
  }

  _award(label, basePoints, isCombat = false) {
    if (!Number.isFinite(basePoints) || basePoints <= 0) return;

    let effectiveBase = basePoints;
    if (!isCombat && Object.prototype.hasOwnProperty.call(this._trickRepeatCounts, label)) {
      const repeatIdx = this._trickRepeatCounts[label];
      const decayMult = repeatIdx < UTILITY_DECAY_TABLE.length ? UTILITY_DECAY_TABLE[repeatIdx] : 0;
      this._trickRepeatCounts[label] = Math.min(repeatIdx + 1, UTILITY_DECAY_TABLE.length);
      effectiveBase = basePoints * decayMult;
    }

    let pts = Math.round(effectiveBase * this.multiplier);
    if (pts <= 0) return;

    let nextScore;
    if (!isCombat && (!this._hasCombatInEncounter || this._combatActiveTimer <= 0)) {
      // Non-lethal utility tricks alone can NEVER push score past B ceiling (649) or stall decay above B
      if (this.score >= UTILITY_SCORE_CAP) return;
      nextScore = Math.min(UTILITY_SCORE_CAP, this.score + pts);
      pts = Math.round(nextScore - this.score);
      if (pts <= 0) return;
    } else {
      nextScore = Math.min(MAX_SCORE, this.score + pts);
    }

    this.score = nextScore;
    if (this.score > this.peakScore) {
      this.peakScore = this.score;
    }
    this._graceTimer = DECAY_GRACE_TIME;

    this._syncRank(true);
    this._pushRecentBonus(label, pts);

    const tier = this._ranks[this.rankIndex];
    this._bonusEventPayload.label = label;
    this._bonusEventPayload.points = pts;
    this._bonusEventPayload.rank = tier.rank;
    this._bonusEventPayload.score = Math.round(this.score);

    bus.emit('style:bonus', this._bonusEventPayload);
  }

  _onEnemyShattered(payload) {
    const p = payload || {};
    this._markCombatAction();
    this._award('+SHATTER', 100, true);

    if (p.headshot) {
      this._award('+HEADSHOT', 75, true);
    }

    if (p.airborne || this._playerState.isAirborne) {
      this._award('+AIRBORNE', 65, true);
    }

    if (this._playerState.isWallRunning) {
      this._award('+WALL-RUN KILL', 110, true);
    } else if (this._playerState.isSliding) {
      this._award('+SLIDE KILL', 75, true);
    }

    const explicitDeflect = Boolean(
      p.isDeflected || p.deflected || p.source === 'deflect'
    );
    if (explicitDeflect || (this._deflectKillWindow > 0 && this._deflectCreditCount > 0)) {
      this._award('+DEFLECT KILL', 140, true);
      if (this._deflectCreditCount > 0) {
        this._deflectCreditCount--;
      }
    }

    const explicitThrown = Boolean(p.fromThrown || p.thrown || p.source === 'throw');
    if (explicitThrown || this._throwWindow > 0) {
      this._award('+THROW KILL', 110, true);
      this._throwWindow = 0;
    }

    if (this._slamWindow > 0 && p.airborne) {
      this._award('+SLAM LAUNCH', 90, true);
    }

    if (this._multikillTimer > 0) {
      this._multikillCount++;
    } else {
      this._multikillCount = 1;
    }
    this._multikillTimer = MULTIKILL_WINDOW;

    if (this._multikillCount >= 2) {
      const bonus = Math.min(420, 65 * (this._multikillCount - 1));
      this._award(`+MULTIKILL x${this._multikillCount}`, bonus, true);
    }
  }

  _onEnemyHit(payload) {
    if (payload && payload.stunned && this._throwWindow > 0) {
      this._award('+DISARM THROW', 65, false);
      this._throwWindow = 0;
    }
  }

  _onBulletDeflect(payload) {
    const count =
      payload && typeof payload.count === 'number' && payload.count > 0
        ? Math.floor(payload.count)
        : 1;
    const pts = 120 + Math.min(4, count - 1) * 45;
    this._deflectKillWindow = 1.6;
    this._deflectCreditCount = Math.min(8, this._deflectCreditCount + count);
    this._markCombatAction();
    this._award('+BULLET SLICE', pts, true);
  }

  _onShieldShattered(payload) {
    if (payload && payload.isPlayer) return;
    this._markCombatAction();
    this._award('+SHIELD BREAK', 95, true);
  }

  _onBossHit(payload) {
    if (payload && payload.shielded === true) return;
    this._markCombatAction();
    if (this._bossHitThrottle > 0) return;
    this._bossHitThrottle = BOSS_HIT_THROTTLE;
    this._award('+BOSS HIT', 35, true);
  }

  _onBossPhaseBreak() {
    this._markCombatAction();
    this._award('+PHASE SHATTER', 350, true);
  }

  _onBossDefeated() {
    this._markCombatAction();
    this._award('+BOSS SHATTERED', 600, true);
  }

  _onWeaponCatch(payload) {
    if (payload && payload.midAir) {
      this._award('+MID-AIR CATCH', 130, false);
    } else {
      this._award('+SNATCH', 45, false);
    }
  }

  _onWeaponThrow() {
    this._throwWindow = 1.25;
  }

  _onWeaponFire() {
    // Direct firearm fire clears speculative deflect attribution unless explicitly flagged on event
    if (this._deflectKillWindow < 1.2) {
      this._deflectCreditCount = 0;
    }
  }

  _onSlamLand() {
    this._slamWindow = 1.35;
    this._award('+GROUND SLAM', 75, false);
  }

  setGlassCannon(enabled) {
    this.glassCannon = Boolean(enabled);
    this.multiplier = this.glassCannon ? 2.0 : 1.0;
  }

  reset() {
    this.score = 0;
    this.peakScore = 0;
    const prevIdx = this.rankIndex;
    this.rankIndex = 0;
    this._multikillCount = 0;
    this._multikillTimer = 0;
    this._graceTimer = 0;
    this._deflectKillWindow = 0;
    this._deflectCreditCount = 0;
    this._throwWindow = 0;
    this._slamWindow = 0;
    this._combatActiveTimer = 0;
    this._hasCombatInEncounter = false;
    this._bossHitThrottle = 0;
    this._resetTrickFreshness();

    this._playerState.isAirborne = false;
    this._playerState.isWallRunning = false;
    this._playerState.isSliding = false;
    this._playerState.isDashing = false;

    for (let i = 0; i < MAX_RECENT_BONUSES; i++) {
      this._bonusPool[i].active = false;
      this._bonusPool[i].label = '';
      this._bonusPool[i].points = 0;
      this._bonusPool[i].age = 0;
    }
    this._recentBonusesView.length = 0;

    if (prevIdx !== 0) {
      const tier = this._ranks[0];
      this._rankEventPayload.rank = tier.rank;
      this._rankEventPayload.rankIndex = 0;
      this._rankEventPayload.previousIndex = prevIdx;
      bus.emit('style:rank_changed', this._rankEventPayload);
    }
  }

  update(gameDt, realDt, playerState) {
    const gDt = Number.isFinite(gameDt) && gameDt > 0 ? gameDt : 0;
    const rDt = Number.isFinite(realDt) && realDt > 0 ? realDt : 0;

    if (playerState) {
      this._playerState.isAirborne = Boolean(playerState.isAirborne);
      this._playerState.isWallRunning = Boolean(playerState.isWallRunning);
      this._playerState.isSliding = Boolean(playerState.isSliding);
      this._playerState.isDashing = Boolean(playerState.isDashing);
    }

    if (this._combatActiveTimer > 0) {
      this._combatActiveTimer = Math.max(0, this._combatActiveTimer - gDt);
    }

    if (this._bossHitThrottle > 0) {
      this._bossHitThrottle = Math.max(0, this._bossHitThrottle - gDt);
    }

    if (this._multikillTimer > 0) {
      this._multikillTimer -= gDt;
      if (this._multikillTimer <= 0) {
        this._multikillTimer = 0;
        this._multikillCount = 0;
      }
    }

    if (this._deflectKillWindow > 0) {
      this._deflectKillWindow = Math.max(0, this._deflectKillWindow - gDt);
      if (this._deflectKillWindow === 0) {
        this._deflectCreditCount = 0;
      }
    }

    if (this._throwWindow > 0) {
      this._throwWindow = Math.max(0, this._throwWindow - gDt);
    }

    if (this._slamWindow > 0) {
      this._slamWindow = Math.max(0, this._slamWindow - gDt);
    }

    if (this._graceTimer > 0) {
      this._graceTimer = Math.max(0, this._graceTimer - gDt);
    } else if (this.score > 0 && gDt > 0) {
      // Decay scales smoothly with current rank tier in game-time
      const decayRate = 18 + this.rankIndex * 16;
      this.score = Math.max(0, this.score - decayRate * gDt);
      this._syncRank(true);
    }

    // Age out recent feed items in real-time
    if (rDt > 0 && this._recentBonusesView.length > 0) {
      let dirty = false;
      for (let i = 0; i < MAX_RECENT_BONUSES; i++) {
        const entry = this._bonusPool[i];
        if (!entry.active) continue;
        entry.age += rDt;
        if (entry.age >= BONUS_LIFETIME_REAL) {
          entry.active = false;
          dirty = true;
        }
      }
      if (dirty) {
        this._rebuildRecentView();
      }
    }
  }

  getHUDState() {
    const ranks = this._ranks;
    const idx = this.rankIndex;
    const tier = ranks[idx];
    const nextTier = idx + 1 < ranks.length ? ranks[idx + 1] : null;

    let progressNorm = 1.0;
    if (nextTier) {
      const span = Math.max(1, nextTier.minScore - tier.minScore);
      progressNorm = Math.max(0, Math.min(1, (this.score - tier.minScore) / span));
    }

    const out = this._hudState;
    out.score = Math.round(this.score);
    out.rank = tier.rank;
    out.rankIndex = idx;
    out.rankColor = tier.color;
    out.progressNorm = progressNorm;
    out.multiplier = this.multiplier;
    out.recentBonuses = this._recentBonusesView;
    return out;
  }

  getStyleBuffs() {
    const ranks = this._ranks;
    const idx = this.rankIndex;
    const tier = ranks[idx];
    const maxIdx = Math.max(1, ranks.length - 1);

    this._buffs.cooldownMult = tier.cooldownMult;
    this._buffs.synthIntensity = Math.max(0, Math.min(1, idx / maxIdx));
    return this._buffs;
  }

  getLevelSummary() {
    const finalScore = Math.round(Math.max(this.score, this.peakScore));
    let idx = this._rankIndexForScore(finalScore);
    if (!this._hasCombatInEncounter && idx > UTILITY_MAX_RANK_INDEX) {
      idx = UTILITY_MAX_RANK_INDEX;
    }
    return {
      finalScore,
      finalRank: this._ranks[idx].rank,
    };
  }

  dispose() {
    for (let i = 0; i < this._unsubs.length; i++) {
      const unsub = this._unsubs[i];
      if (typeof unsub === 'function') unsub();
    }
    this._unsubs.length = 0;
  }
}
