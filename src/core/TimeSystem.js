import { TIME_CONFIG } from '../config.js';
import { bus } from './EventBus.js';

export class TimeSystem {
  constructor() {
    this.realDt = 0;
    this.gameDt = 0;
    this.timeScale = TIME_CONFIG.minScale;
    this.targetScale = TIME_CONFIG.minScale;
    this.inHitstop = false;
    this.elapsedReal = 0;
    this.elapsedGame = 0;
    this.overrideScale = null;

    this._moveRatio = 0;
    this._lookSpeed = 0;
    this._isDashing = false;
    this._isSliding = false;
    this._pulseTimer = 0;
    this._pulseScale = TIME_CONFIG.minScale;
    this._hitstopTimer = 0;

    this._unsubHitstop = bus.on('hitstop:trigger', (payload) => {
      const dur = payload && typeof payload.duration === 'number'
        ? payload.duration
        : TIME_CONFIG.defaultHitstop;
      this.triggerHitstop(dur);
    });
  }

  reportActivity({ moveRatio = 0, lookSpeed = 0, isDashing = false, isSliding = false } = {}) {
    this._moveRatio = Math.max(0, Math.min(1, moveRatio || 0));
    this._lookSpeed = Math.max(0, lookSpeed || 0);
    this._isDashing = Boolean(isDashing);
    this._isSliding = Boolean(isSliding);
  }

  pulseAction(duration = TIME_CONFIG.actionPulseDuration, scale = TIME_CONFIG.actionPulseScale) {
    this._pulseTimer = Math.max(this._pulseTimer, duration);
    this._pulseScale = Math.max(this._pulseScale, scale);
  }

  triggerHitstop(duration = TIME_CONFIG.defaultHitstop) {
    this._hitstopTimer = Math.max(this._hitstopTimer, duration);
  }

  setOverrideScale(valOrNull) {
    this.overrideScale = valOrNull;
  }

  reset() {
    this.realDt = 0;
    this.gameDt = 0;
    this.timeScale = TIME_CONFIG.minScale;
    this.targetScale = TIME_CONFIG.minScale;
    this.inHitstop = false;
    this.elapsedReal = 0;
    this.elapsedGame = 0;
    this.overrideScale = null;
    this._moveRatio = 0;
    this._lookSpeed = 0;
    this._isDashing = false;
    this._isSliding = false;
    this._pulseTimer = 0;
    this._pulseScale = TIME_CONFIG.minScale;
    this._hitstopTimer = 0;
  }

  update(rawDt) {
    const clampedDt = Math.max(0, Math.min(0.05, rawDt || 0));
    this.realDt = clampedDt;
    this.elapsedReal += clampedDt;

    if (this.overrideScale !== null && this.overrideScale !== undefined) {
      this.timeScale = this.overrideScale;
      this.targetScale = this.overrideScale;
      this.inHitstop = false;
      this.gameDt = clampedDt * this.timeScale;
      this.elapsedGame += this.gameDt;
      return this.gameDt;
    }

    if (this._hitstopTimer > 0) {
      this._hitstopTimer = Math.max(0, this._hitstopTimer - clampedDt);
      this.inHitstop = true;
      this.gameDt = 0;
      return 0;
    }
    this.inHitstop = false;

    if (this._pulseTimer > 0) {
      this._pulseTimer = Math.max(0, this._pulseTimer - clampedDt);
      if (this._pulseTimer === 0) {
        this._pulseScale = TIME_CONFIG.minScale;
      }
    }

    const lookFactor = Math.min(1, this._lookSpeed / TIME_CONFIG.lookSpeedRef) * TIME_CONFIG.lookWeight;
    let desired = TIME_CONFIG.minScale + this._moveRatio * (TIME_CONFIG.maxScale - TIME_CONFIG.minScale);
    desired = Math.max(desired, TIME_CONFIG.minScale + lookFactor);

    if (this._isDashing || this._isSliding) {
      desired = TIME_CONFIG.maxScale;
    }
    if (this._pulseTimer > 0) {
      desired = Math.max(desired, this._pulseScale);
    }

    this.targetScale = Math.max(TIME_CONFIG.minScale, Math.min(TIME_CONFIG.maxScale, desired));

    const rate = this.targetScale > this.timeScale ? TIME_CONFIG.rampUpSpeed : TIME_CONFIG.rampDownSpeed;
    const alpha = 1 - Math.exp(-rate * clampedDt);
    this.timeScale += (this.targetScale - this.timeScale) * alpha;
    if (Math.abs(this.timeScale - this.targetScale) < 0.001) {
      this.timeScale = this.targetScale;
    }

    this.gameDt = clampedDt * this.timeScale;
    this.elapsedGame += this.gameDt;
    return this.gameDt;
  }

  dispose() {
    if (this._unsubHitstop) this._unsubHitstop();
  }
}
