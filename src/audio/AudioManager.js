import { bus } from '../core/EventBus.js';

const ARP_BASS_FREQS = [55, 55, 82.5, 55, 65.41, 55, 73.42, 82.5];
const ARP_HIGH_FREQS = [220, 261.63, 329.63, 392.0, 440.0, 523.25, 659.25, 783.99];

export class AudioManager {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.masterFilter = null;
    this.compressor = null;
    this.unlocked = false;
    this.volume = 0.8;

    this.ambientOsc1 = null;
    this.ambientOsc2 = null;
    this.ambientGain = null;

    this._arpTimer = 0;
    this._arpStep = 0;

    this._setupBusSubscriptions();
  }

  unlock() {
    if (this.unlocked) return;
    try {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return;
      this.ctx = new AudioContextClass();
      if (this.ctx.state === 'suspended') {
        this.ctx.resume();
      }

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.volume;

      this.masterFilter = this.ctx.createBiquadFilter();
      this.masterFilter.type = 'lowpass';
      this.masterFilter.frequency.value = 12000;
      this.masterFilter.Q.value = 1.0;

      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -18;
      this.compressor.knee.value = 6;
      this.compressor.ratio.value = 4;
      this.compressor.attack.value = 0.003;
      this.compressor.release.value = 0.25;

      // Chain: nodes -> masterGain -> masterFilter -> compressor -> destination
      this.masterGain.connect(this.masterFilter);
      this.masterFilter.connect(this.compressor);
      this.compressor.connect(this.ctx.destination);

      this._startAmbientDrone();
      this.unlocked = true;
    } catch (e) {
      console.warn('Failed to unlock Web Audio API:', e);
    }
  }

  setVolume(v) {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.05);
    }
  }

  _startAmbientDrone() {
    if (!this.ctx) return;
    try {
      const now = this.ctx.currentTime;

      this.ambientGain = this.ctx.createGain();
      this.ambientGain.gain.setValueAtTime(0.12, now);
      this.ambientGain.connect(this.masterGain);

      this.ambientOsc1 = this.ctx.createOscillator();
      this.ambientOsc1.type = 'sawtooth';
      this.ambientOsc1.frequency.setValueAtTime(55, now); // A1 drone

      this.ambientOsc2 = this.ctx.createOscillator();
      this.ambientOsc2.type = 'sine';
      this.ambientOsc2.frequency.setValueAtTime(82.5, now); // E2 fifth

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(280, now);

      this.ambientOsc1.connect(filter);
      this.ambientOsc2.connect(filter);
      filter.connect(this.ambientGain);

      this.ambientOsc1.start(now);
      this.ambientOsc2.start(now);
    } catch (e) {
      console.warn('Failed to start ambient drone:', e);
    }
  }

  _setupBusSubscriptions() {
    this._unsubs = [
      bus.on('weapon:fire', (p) => this.playWeaponFire(p?.weaponId)),
      bus.on('weapon:swing', (p) => this.playWeaponSwing(p?.weaponId)),
      bus.on('weapon:throw', () => this.playThrow()),
      bus.on('weapon:catch', () => this.playCatch()),
      bus.on('weapon:empty', () => this.playEmpty()),
      bus.on('bullet:deflect', () => this.playDeflect()),
      bus.on('shatter:spawn', () => this.playShatter()),
      bus.on('enemy:shattered', () => this.playShatter()),
      bus.on('shield:shattered', () => this.playShieldShatter()),
      bus.on('player:dash', () => this.playDash()),
      bus.on('player:slide', () => this.playSlide()),
      bus.on('player:jump', () => this.playJump()),
      bus.on('player:grapple', () => this.playGrapple()),
      bus.on('player:wallrun_start', () => this.playWallRunStart()),
      bus.on('player:slam_start', () => this.playSlamStart()),
      bus.on('player:slam_land', () => this.playSlamLand()),
      bus.on('grenade:detonate', () => this.playGrenadeDetonate()),
      bus.on('boss:spawn', () => this.playBossSpawn()),
      bus.on('boss:phase_break', () => this.playBossPhaseBreak()),
      bus.on('style:rank_changed', (p) => this.playRankChanged(p)),
      bus.on('player:died', () => this.playDeath()),
      bus.on('level:clear', () => this.playLevelClear()),
    ];
  }

  update(realDt, timeScale, inCombat, styleRankIndex = 0) {
    if (!this.unlocked || !this.ctx || !this.masterFilter) return;

    // Smoothly track timeScale for lowpass cutoff (320 Hz at 0.04x up to 18000 Hz at 1.0x)
    const targetCutoff = 320 + (18000 - 320) * ((timeScale - 0.04) / 0.96);
    this.masterFilter.frequency.setTargetAtTime(targetCutoff, this.ctx.currentTime, 0.1);

    if (!inCombat) {
      this._arpTimer = 0;
      return;
    }

    // Time-warped 16th-note minimal synth pulse/arp layer (~136 BPM at 1.0x)
    const warp = 0.25 + 0.75 * Math.max(0.04, Math.min(1.0, timeScale));
    this._arpTimer += realDt * warp;
    const stepInterval = 0.110;
    if (this._arpTimer >= stepInterval) {
      this._arpTimer -= stepInterval;
      if (this._arpTimer > stepInterval) this._arpTimer = 0;
      this._triggerArpStep(this._arpStep, styleRankIndex);
      this._arpStep = (this._arpStep + 1) & 15;
    }
  }

  _triggerArpStep(step, styleRankIndex) {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const highEnergy = styleRankIndex >= 4;

    // Low bass pulse on even 16ths (or every 16th at S+)
    if (highEnergy || (step & 1) === 0) {
      const bassOsc = this.ctx.createOscillator();
      const bassFilter = this.ctx.createBiquadFilter();
      const bassGain = this.ctx.createGain();

      const bassFreq = ARP_BASS_FREQS[step & 7];
      bassOsc.type = highEnergy ? 'sawtooth' : 'triangle';
      bassOsc.frequency.setValueAtTime(bassFreq, now);

      bassFilter.type = 'lowpass';
      bassFilter.frequency.setValueAtTime(highEnergy ? 950 + (styleRankIndex - 4) * 450 : 380, now);

      const amp = highEnergy ? 0.065 + (styleRankIndex - 4) * 0.015 : 0.032;
      bassGain.gain.setValueAtTime(amp, now);
      bassGain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);

      bassOsc.connect(bassFilter);
      bassFilter.connect(bassGain);
      bassGain.connect(this.masterGain);

      bassOsc.start(now);
      bassOsc.stop(now + 0.1);
    }

    // High crystalline 16th-note arp layer when S / SS / SSS (styleRankIndex >= 4)
    if (highEnergy) {
      const arpOsc = this.ctx.createOscillator();
      const arpFilter = this.ctx.createBiquadFilter();
      const arpGain = this.ctx.createGain();

      const noteIdx = (step * 3 + (styleRankIndex >= 6 ? 2 : 0)) & 7;
      const freq = ARP_HIGH_FREQS[noteIdx] * (styleRankIndex >= 6 && (step & 3) === 3 ? 2.0 : 1.0);
      arpOsc.type = styleRankIndex >= 5 ? 'sawtooth' : 'triangle';
      arpOsc.frequency.setValueAtTime(freq, now);

      arpFilter.type = 'lowpass';
      arpFilter.frequency.setValueAtTime(1600 + (styleRankIndex - 4) * 1200, now);
      arpFilter.Q.value = 2.5;

      const arpAmp = 0.04 + (styleRankIndex - 4) * 0.018;
      arpGain.gain.setValueAtTime(arpAmp, now);
      arpGain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);

      arpOsc.connect(arpFilter);
      arpFilter.connect(arpGain);
      arpGain.connect(this.masterGain);

      arpOsc.start(now);
      arpOsc.stop(now + 0.09);
    }
  }

  playWeaponFire(weaponId) {
    if (!this.unlocked || !this.ctx) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.connect(gain);
    gain.connect(this.masterGain);

    if (weaponId === 'SHOTGUN') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(140, now);
      osc.frequency.exponentialRampToValueAtTime(30, now + 0.18);
      gain.gain.setValueAtTime(0.5, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc.start(now);
      osc.stop(now + 0.22);
    } else if (weaponId === 'RAILGUN') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, now);
      osc.frequency.exponentialRampToValueAtTime(120, now + 0.25);
      gain.gain.setValueAtTime(0.45, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      osc.start(now);
      osc.stop(now + 0.28);
    } else if (weaponId === 'SMG') {
      osc.type = 'square';
      osc.frequency.setValueAtTime(240, now);
      osc.frequency.exponentialRampToValueAtTime(70, now + 0.065);
      gain.gain.setValueAtTime(0.22, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
      osc.start(now);
      osc.stop(now + 0.075);
    } else if (weaponId === 'GRENADE') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(290, now);
      osc.frequency.exponentialRampToValueAtTime(95, now + 0.18);
      gain.gain.setValueAtTime(0.38, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
      osc.start(now);
      osc.stop(now + 0.2);
    } else {
      // Pistol / Default
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(320, now);
      osc.frequency.exponentialRampToValueAtTime(60, now + 0.12);
      gain.gain.setValueAtTime(0.4, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      osc.start(now);
      osc.stop(now + 0.14);
    }
  }

  playWeaponSwing(weaponId) {
    if (!this.unlocked || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = weaponId === 'KATANA' ? 'sawtooth' : 'sine';
    osc.frequency.setValueAtTime(weaponId === 'KATANA' ? 1200 : 220, now);
    osc.frequency.exponentialRampToValueAtTime(weaponId === 'KATANA' ? 200 : 80, now + 0.15);

    gain.gain.setValueAtTime(0.25, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

    osc.connect(gain);
    gain.connect(this.masterGain);

    osc.start(now);
    osc.stop(now + 0.18);
  }

  playThrow() {
    if (!this.unlocked || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(450, now);
    osc.frequency.exponentialRampToValueAtTime(150, now + 0.15);

    gain.gain.setValueAtTime(0.3, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

    osc.connect(gain);
    gain.connect(this.masterGain);

    osc.start(now);
    osc.stop(now + 0.16);
  }

  playCatch() {
    if (!this.unlocked || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(440, now + 0.12);

    gain.gain.setValueAtTime(0.4, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

    osc.connect(gain);
    gain.connect(this.masterGain);

    osc.start(now);
    osc.stop(now + 0.14);
  }

  playEmpty() {
    if (!this.unlocked || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'square';
    osc.frequency.setValueAtTime(1200, now);
    osc.frequency.setValueAtTime(800, now + 0.03);

    gain.gain.setValueAtTime(0.15, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);

    osc.connect(gain);
    gain.connect(this.masterGain);

    osc.start(now);
    osc.stop(now + 0.05);
  }

  playDeflect() {
    if (!this.unlocked || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(1760, now); // A6 bell
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.2);

    gain.gain.setValueAtTime(0.35, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);

    osc.connect(gain);
    gain.connect(this.masterGain);

    osc.start(now);
    osc.stop(now + 0.25);
  }

  playShatter() {
    if (!this.unlocked || !this.ctx) return;
    const now = this.ctx.currentTime;

    // Multi-oscillator crystal chime burst
    [1200, 1850, 2400, 3100].forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq + (Math.random() * 200 - 100), now);

      gain.gain.setValueAtTime(0.15 / (idx + 1), now + idx * 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3 + idx * 0.05);

      osc.connect(gain);
      gain.connect(this.masterGain);

      osc.start(now + idx * 0.02);
      osc.stop(now + 0.35 + idx * 0.05);
    });
  }

  playShieldShatter() {
    this.playShatter();
  }

  playDash() {
    if (!this.unlocked || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(150, now);
    osc.frequency.exponentialRampToValueAtTime(40, now + 0.15);

    gain.gain.setValueAtTime(0.3, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

    osc.connect(gain);
    gain.connect(this.masterGain);

    osc.start(now);
    osc.stop(now + 0.16);
  }

  playSlide() {
    if (!this.unlocked || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(90, now);
    osc.frequency.linearRampToValueAtTime(50, now + 0.3);

    gain.gain.setValueAtTime(0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);

    osc.connect(gain);
    gain.connect(this.masterGain);

    osc.start(now);
    osc.stop(now + 0.32);
  }

  playJump() {
    if (!this.unlocked || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(180, now);
    osc.frequency.exponentialRampToValueAtTime(320, now + 0.1);

    gain.gain.setValueAtTime(0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

    osc.connect(gain);
    gain.connect(this.masterGain);

    osc.start(now);
    osc.stop(now + 0.12);
  }

  playDeath() {
    if (!this.unlocked || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(120, now);
    osc.frequency.exponentialRampToValueAtTime(30, now + 0.6);

    gain.gain.setValueAtTime(0.6, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.65);

    osc.connect(gain);
    gain.connect(this.masterGain);

    osc.start(now);
    osc.stop(now + 0.65);
  }

  playLevelClear() {
    if (!this.unlocked || !this.ctx) return;
    const now = this.ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.50].forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.1);

      gain.gain.setValueAtTime(0.3, now + idx * 0.1);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.1 + 0.3);

      osc.connect(gain);
      gain.connect(this.masterGain);

      osc.start(now + idx * 0.1);
      osc.stop(now + idx * 0.1 + 0.35);
    });
  }

  playGrapple() {
    if (!this.unlocked || !this.ctx) return;
    const now = this.ctx.currentTime;
    // Zip sweep + metallic latch click
    const zipOsc = this.ctx.createOscillator();
    const zipGain = this.ctx.createGain();
    zipOsc.type = 'sawtooth';
    zipOsc.frequency.setValueAtTime(360, now);
    zipOsc.frequency.exponentialRampToValueAtTime(1480, now + 0.14);
    zipGain.gain.setValueAtTime(0.22, now);
    zipGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    zipOsc.connect(zipGain);
    zipGain.connect(this.masterGain);
    zipOsc.start(now);
    zipOsc.stop(now + 0.16);

    const latchOsc = this.ctx.createOscillator();
    const latchGain = this.ctx.createGain();
    latchOsc.type = 'square';
    latchOsc.frequency.setValueAtTime(1920, now + 0.05);
    latchOsc.frequency.exponentialRampToValueAtTime(980, now + 0.09);
    latchGain.gain.setValueAtTime(0.18, now + 0.05);
    latchGain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    latchOsc.connect(latchGain);
    latchGain.connect(this.masterGain);
    latchOsc.start(now + 0.05);
    latchOsc.stop(now + 0.1);
  }

  playWallRunStart() {
    if (!this.unlocked || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.linearRampToValueAtTime(190, now + 0.18);

    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(520, now);
    filter.Q.value = 3.2;

    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    osc.start(now);
    osc.stop(now + 0.22);
  }

  playSlamStart() {
    if (!this.unlocked || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(95, now + 0.16);

    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

    osc.connect(gain);
    gain.connect(this.masterGain);

    osc.start(now);
    osc.stop(now + 0.18);
  }

  playSlamLand() {
    if (!this.unlocked || !this.ctx) return;
    const now = this.ctx.currentTime;
    // Seismic sub-bass drop
    const subOsc = this.ctx.createOscillator();
    const subGain = this.ctx.createGain();
    subOsc.type = 'sine';
    subOsc.frequency.setValueAtTime(110, now);
    subOsc.frequency.exponentialRampToValueAtTime(28, now + 0.36);
    subGain.gain.setValueAtTime(0.65, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
    subOsc.connect(subGain);
    subGain.connect(this.masterGain);
    subOsc.start(now);
    subOsc.stop(now + 0.42);

    // Impact transient
    const crackOsc = this.ctx.createOscillator();
    const crackGain = this.ctx.createGain();
    crackOsc.type = 'sawtooth';
    crackOsc.frequency.setValueAtTime(260, now);
    crackOsc.frequency.exponentialRampToValueAtTime(45, now + 0.12);
    crackGain.gain.setValueAtTime(0.32, now);
    crackGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    crackOsc.connect(crackGain);
    crackGain.connect(this.masterGain);
    crackOsc.start(now);
    crackOsc.stop(now + 0.14);
  }

  playGrenadeDetonate() {
    if (!this.unlocked || !this.ctx) return;
    const now = this.ctx.currentTime;
    // Sub-bass prism punch
    const subOsc = this.ctx.createOscillator();
    const subGain = this.ctx.createGain();
    subOsc.type = 'sawtooth';
    subOsc.frequency.setValueAtTime(160, now);
    subOsc.frequency.exponentialRampToValueAtTime(34, now + 0.32);
    subGain.gain.setValueAtTime(0.5, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
    subOsc.connect(subGain);
    subGain.connect(this.masterGain);
    subOsc.start(now);
    subOsc.stop(now + 0.35);

    // High crystal shard burst
    [1480, 2220, 2960].forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.015);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.6, now + 0.24);
      gain.gain.setValueAtTime(0.14, now + idx * 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now + idx * 0.015);
      osc.stop(now + 0.28);
    });
  }

  playBossSpawn() {
    if (!this.unlocked || !this.ctx) return;
    const now = this.ctx.currentTime;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(240, now);
    filter.frequency.exponentialRampToValueAtTime(1800, now + 0.45);
    filter.frequency.exponentialRampToValueAtTime(320, now + 1.0);
    filter.connect(this.masterGain);

    [55, 55.8, 82.5].forEach((freq) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.linearRampToValueAtTime(freq * 0.92, now + 0.95);
      gain.gain.setValueAtTime(0.22, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 1.0);
      osc.connect(gain);
      gain.connect(filter);
      osc.start(now);
      osc.stop(now + 1.02);
    });
  }

  playBossPhaseBreak() {
    if (!this.unlocked || !this.ctx) return;
    const now = this.ctx.currentTime;
    this.playShatter();
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.55);
    gain.gain.setValueAtTime(0.45, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.6);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.62);
  }

  playRankChanged(payload) {
    if (!this.unlocked || !this.ctx) return;
    if (!payload || (payload.rankIndex ?? 0) <= (payload.previousIndex ?? 0)) return;
    const now = this.ctx.currentTime;
    const base = 330 + (payload.rankIndex || 1) * 55;
    [1, 1.25, 1.5].forEach((mult, idx) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(base * mult, now + idx * 0.035);
      gain.gain.setValueAtTime(0.14, now + idx * 0.035);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.035 + 0.22);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now + idx * 0.035);
      osc.stop(now + idx * 0.035 + 0.24);
    });
  }

  dispose() {
    if (this._unsubs) {
      this._unsubs.forEach(unsub => unsub());
      this._unsubs = [];
    }
    if (this.ctx) {
      try {
        this.ctx.close();
      } catch (e) {}
    }
  }
}
