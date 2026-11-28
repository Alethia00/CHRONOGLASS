import * as CONFIG from '../config.js';
import { saveSystem } from '../core/SaveSystem.js';

const RANK_ORDER = Object.freeze({
  D: 0,
  C: 1,
  B: 2,
  A: 3,
  S: 4,
  SS: 5,
  SSS: 6,
});

const DEFAULT_PAR_TIMES = Object.freeze([14, 24, 38, 60]);

function rankValue(rank) {
  if (typeof rank === 'string' && Object.prototype.hasOwnProperty.call(RANK_ORDER, rank)) {
    return RANK_ORDER[rank];
  }
  return -1;
}

export class ProgressionSystem {
  constructor(saveSys = saveSystem) {
    this.saveSystem = saveSys || saveSystem;
  }

  _getParTimes(levelIndex) {
    const metaList = CONFIG.LEVEL_META;
    if (Array.isArray(metaList) && metaList[levelIndex]) {
      const par = metaList[levelIndex].parTimes;
      if (Array.isArray(par) && par.length >= 3) {
        return par;
      }
    }
    return DEFAULT_PAR_TIMES;
  }

  _computeMedal(timeReal, parTimes) {
    if (timeReal <= parTimes[0]) return 'PLATINUM';
    if (timeReal <= parTimes[1]) return 'GOLD';
    if (timeReal <= parTimes[2]) return 'SILVER';
    return 'BRONZE';
  }

  evaluateLevelClear(
    levelIndex,
    { timeReal = 0, styleScore = 0, styleRank = 'D', diedInLevel = false } = {}
  ) {
    const safeTime =
      typeof timeReal === 'number' && Number.isFinite(timeReal) && timeReal >= 0
        ? timeReal
        : 0;
    const safeScore =
      typeof styleScore === 'number' && Number.isFinite(styleScore) && styleScore > 0
        ? Math.round(styleScore)
        : 0;
    const safeRank = rankValue(styleRank) >= 0 ? styleRank : 'D';
    const noDeath = !diedInLevel;

    const parTimes = this._getParTimes(levelIndex);
    const medal = this._computeMedal(safeTime, parTimes);

    const prev = this.saveSystem.getLevelRecord(levelIndex);
    const isNewBestTime =
      prev.bestTime === null || prev.bestTime === undefined || safeTime < prev.bestTime;
    const isNewBestRank =
      !prev.bestRank || rankValue(safeRank) > rankValue(prev.bestRank);

    this.saveSystem.updateLevelRecord(levelIndex, {
      cleared: true,
      bestTime: safeTime,
      medal,
      bestRank: safeRank,
      bestScore: safeScore,
      noDeath,
    });

    return {
      medal,
      isNewBestTime,
      isNewBestRank,
      noDeath,
      timeReal: safeTime,
      styleRank: safeRank,
      styleScore: safeScore,
    };
  }

  evaluateEndlessWave(wave) {
    const num = Number(wave);
    const safeWave = Number.isFinite(num) && num > 0 ? Math.floor(num) : 0;
    const prevBest = this.saveSystem.getEndlessBestWave();
    const bestWave = this.saveSystem.setEndlessBestWave(safeWave);
    return {
      wave: safeWave,
      bestWave,
      isNewBest: safeWave > prevBest,
    };
  }
}
