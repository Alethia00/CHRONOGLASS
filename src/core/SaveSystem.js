import { bus } from './EventBus.js';

const STORAGE_KEY = 'chronoglass_save_v3';
const TOTAL_LEVELS = 20;

const MEDAL_ORDER = Object.freeze({
  BRONZE: 1,
  SILVER: 2,
  GOLD: 3,
  PLATINUM: 4,
});

const RANK_ORDER = Object.freeze({
  D: 0,
  C: 1,
  B: 2,
  A: 3,
  S: 4,
  SS: 5,
  SSS: 6,
});

const MODIFIER_KEYS = Object.freeze([
  'katanaOnly',
  'realtimeHardcore',
  'glassCannon',
]);

function createEmptyLevelRecord() {
  return {
    cleared: false,
    bestTime: null,
    medal: null,
    bestRank: null,
    bestScore: 0,
    noDeath: false,
  };
}

function createDefaultSaveData() {
  const levels = {};
  for (let i = 0; i < TOTAL_LEVELS; i++) {
    levels[i] = createEmptyLevelRecord();
  }
  return {
    levels,
    endlessBestWave: 0,
    modifiers: {
      katanaOnly: false,
      realtimeHardcore: false,
      glassCannon: false,
    },
  };
}

function sanitizeMedal(medal) {
  if (typeof medal === 'string' && Object.prototype.hasOwnProperty.call(MEDAL_ORDER, medal)) {
    return medal;
  }
  return null;
}

function sanitizeRank(rank) {
  if (typeof rank === 'string' && Object.prototype.hasOwnProperty.call(RANK_ORDER, rank)) {
    return rank;
  }
  return null;
}

function sanitizeLevelRecord(raw) {
  const rec = createEmptyLevelRecord();
  if (!raw || typeof raw !== 'object') return rec;
  rec.cleared = Boolean(raw.cleared);
  rec.bestTime =
    typeof raw.bestTime === 'number' && Number.isFinite(raw.bestTime) && raw.bestTime >= 0
      ? raw.bestTime
      : null;
  rec.medal = sanitizeMedal(raw.medal);
  rec.bestRank = sanitizeRank(raw.bestRank);
  rec.bestScore =
    typeof raw.bestScore === 'number' && Number.isFinite(raw.bestScore) && raw.bestScore > 0
      ? Math.round(raw.bestScore)
      : 0;
  rec.noDeath = Boolean(raw.noDeath);
  return rec;
}

export class SaveSystem {
  constructor(storageKey = STORAGE_KEY) {
    this._storageKey = storageKey;
    this._data = createDefaultSaveData();
    this._load();
  }

  _getStorage() {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        return window.localStorage;
      }
      if (typeof globalThis !== 'undefined' && globalThis.localStorage) {
        return globalThis.localStorage;
      }
    } catch {
      // localStorage may throw in sandboxed/private contexts
    }
    return null;
  }

  _load() {
    const storage = this._getStorage();
    if (!storage) return;
    try {
      const raw = storage.getItem(this._storageKey);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return;

      const fresh = createDefaultSaveData();
      if (parsed.levels && typeof parsed.levels === 'object') {
        for (let i = 0; i < TOTAL_LEVELS; i++) {
          const entry = parsed.levels[i] ?? parsed.levels[String(i)];
          if (entry) {
            fresh.levels[i] = sanitizeLevelRecord(entry);
          }
        }
      }
      if (
        typeof parsed.endlessBestWave === 'number' &&
        Number.isFinite(parsed.endlessBestWave) &&
        parsed.endlessBestWave > 0
      ) {
        fresh.endlessBestWave = Math.floor(parsed.endlessBestWave);
      }
      if (parsed.modifiers && typeof parsed.modifiers === 'object') {
        for (let i = 0; i < MODIFIER_KEYS.length; i++) {
          const k = MODIFIER_KEYS[i];
          fresh.modifiers[k] = Boolean(parsed.modifiers[k]);
        }
      }
      this._data = fresh;
    } catch {
      // Keep defaults on corrupt storage payload
    }
  }

  _save() {
    const storage = this._getStorage();
    if (!storage) return false;
    try {
      storage.setItem(this._storageKey, JSON.stringify(this._data));
      return true;
    } catch {
      return false;
    }
  }

  _normalizeIndex(idx) {
    const n = Number(idx);
    if (!Number.isFinite(n)) return null;
    const i = Math.floor(n);
    if (i < 0 || i >= TOTAL_LEVELS) return null;
    return i;
  }

  getLevelRecord(idx) {
    const i = this._normalizeIndex(idx);
    if (i === null) return createEmptyLevelRecord();
    const rec = this._data.levels[i] || createEmptyLevelRecord();
    return {
      cleared: rec.cleared,
      bestTime: rec.bestTime,
      medal: rec.medal,
      bestRank: rec.bestRank,
      bestScore: rec.bestScore,
      noDeath: rec.noDeath,
    };
  }

  updateLevelRecord(idx, record) {
    const i = this._normalizeIndex(idx);
    if (i === null) return createEmptyLevelRecord();
    if (!record || typeof record !== 'object') return this.getLevelRecord(i);

    const prev = this._data.levels[i] || createEmptyLevelRecord();
    const next = {
      cleared: prev.cleared || Boolean(record.cleared),
      bestTime: prev.bestTime,
      medal: prev.medal,
      bestRank: prev.bestRank,
      bestScore: prev.bestScore,
      noDeath: prev.noDeath || Boolean(record.noDeath),
    };

    if (
      typeof record.bestTime === 'number' &&
      Number.isFinite(record.bestTime) &&
      record.bestTime >= 0
    ) {
      if (next.bestTime === null || record.bestTime < next.bestTime) {
        next.bestTime = record.bestTime;
      }
    }

    const incomingMedal = sanitizeMedal(record.medal);
    if (incomingMedal) {
      const prevTier = next.medal ? MEDAL_ORDER[next.medal] : 0;
      if (MEDAL_ORDER[incomingMedal] > prevTier) {
        next.medal = incomingMedal;
      }
    }

    const incomingRank = sanitizeRank(record.bestRank);
    if (incomingRank) {
      const prevRankVal = next.bestRank !== null ? RANK_ORDER[next.bestRank] : -1;
      if (RANK_ORDER[incomingRank] > prevRankVal) {
        next.bestRank = incomingRank;
      }
    }

    if (
      typeof record.bestScore === 'number' &&
      Number.isFinite(record.bestScore) &&
      record.bestScore > next.bestScore
    ) {
      next.bestScore = Math.round(record.bestScore);
    }

    this._data.levels[i] = next;
    this._save();
    return { ...next };
  }

  getModifiers() {
    return {
      katanaOnly: this._data.modifiers.katanaOnly,
      realtimeHardcore: this._data.modifiers.realtimeHardcore,
      glassCannon: this._data.modifiers.glassCannon,
    };
  }

  setModifier(key, val) {
    if (MODIFIER_KEYS.indexOf(key) === -1) {
      return this.getModifiers();
    }
    const nextVal = Boolean(val);
    if (this._data.modifiers[key] !== nextVal) {
      this._data.modifiers[key] = nextVal;
      this._save();
      bus.emit('modifiers:changed', this.getModifiers());
    }
    return this.getModifiers();
  }

  getEndlessBestWave() {
    return this._data.endlessBestWave;
  }

  setEndlessBestWave(w) {
    const num = Number(w);
    if (!Number.isFinite(num) || num <= 0) {
      return this._data.endlessBestWave;
    }
    const wave = Math.floor(num);
    if (wave > this._data.endlessBestWave) {
      this._data.endlessBestWave = wave;
      this._save();
    }
    return this._data.endlessBestWave;
  }

  getAllRecords() {
    const levels = {};
    for (let i = 0; i < TOTAL_LEVELS; i++) {
      levels[i] = this.getLevelRecord(i);
    }
    return {
      levels,
      endlessBestWave: this._data.endlessBestWave,
      modifiers: this.getModifiers(),
    };
  }

  resetAll() {
    this._data = createDefaultSaveData();
    const storage = this._getStorage();
    if (storage) {
      try {
        storage.removeItem(this._storageKey);
      } catch {
        // Ignore storage errors
      }
    }
    this._save();
    bus.emit('modifiers:changed', this.getModifiers());
  }
}

export const saveSystem = new SaveSystem();
