import { bus } from '../core/EventBus.js';
import { LEVEL_META } from '../config.js';
import { saveSystem } from '../core/SaveSystem.js';

const SETTINGS_KEY = 'chronoglass_settings_v1';
const DEFAULT_SETTINGS = Object.freeze({
  quality: 'HIGH',
  bloom: true,
  sensitivity: 1.0,
  fov: 95,
  masterVolume: 0.8,
  showFps: false,
  showSpeedrunTimer: false,
});

const RANK_COLORS = Object.freeze({
  D: '#8f949e',
  C: '#e4e2dc',
  B: '#38d6ff',
  A: '#ffd166',
  S: '#ff9a1f',
  SS: '#ff5570',
  SSS: '#ff1438',
});

const MEDAL_ICONS = Object.freeze({
  PLATINUM: '◆',
  GOLD: '★',
  SILVER: '◈',
  BRONZE: '○',
});

const MODIFIER_DEFS = Object.freeze([
  { key: 'katanaOnly', label: '⚔ KATANA ONLY' },
  { key: 'realtimeHardcore', label: '⏱ 1.0x HARDCORE' },
  { key: 'glassCannon', label: '✴ GLASS CANNON' },
]);

export class MenuUI {
  constructor(initialSettings = DEFAULT_SETTINGS) {
    this.root = document.getElementById('menu-root');
    this.settings = this._loadSettings(initialSettings);
    this._currentScreen = null;
    this._inPauseFlow = false;
    this._selectedAct = 1;
    this._copyFeedbackTimer = null;

    this._onFullscreenChange = () => this._syncFullscreenButton();
    document.addEventListener('fullscreenchange', this._onFullscreenChange);
    document.addEventListener('webkitfullscreenchange', this._onFullscreenChange);
  }

  _loadSettings(defaults) {
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return { ...defaults, ...parsed };
      }
    } catch (e) {
      console.warn('Failed to load settings from localStorage:', e);
    }
    return { ...defaults };
  }

  _saveSettings() {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(this.settings));
    } catch (e) {
      console.warn('Failed to save settings to localStorage:', e);
    }
    bus.emit('settings:changed', { ...this.settings });
  }

  isOpen() {
    return this.root && !this.root.classList.contains('hidden');
  }

  hideAll() {
    if (this.root) {
      this.root.innerHTML = '';
      this.root.classList.add('hidden');
    }
    this._currentScreen = null;
    this._inPauseFlow = false;
  }

  getSettings() {
    return { ...this.settings };
  }

  _getModifiers() {
    if (saveSystem && typeof saveSystem.getModifiers === 'function') {
      return saveSystem.getModifiers();
    }
    return { katanaOnly: false, realtimeHardcore: false, glassCannon: false };
  }

  _getLevelRecord(index) {
    if (saveSystem && typeof saveSystem.getLevelRecord === 'function') {
      return saveSystem.getLevelRecord(index);
    }
    return null;
  }

  _formatTime(seconds) {
    if (seconds == null || !Number.isFinite(seconds)) return '--:--';
    const centis = Math.floor(Math.max(0, seconds) * 100);
    const mins = Math.floor(centis / 6000);
    const secs = Math.floor((centis % 6000) / 100);
    const cs = centis % 100;
    return `${mins < 10 ? '0' : ''}${mins}:${secs < 10 ? '0' : ''}${secs}.${cs < 10 ? '0' : ''}${cs}`;
  }

  _renderModifiersBar() {
    const mods = this._getModifiers();
    const btns = MODIFIER_DEFS.map((m) => {
      const active = Boolean(mods[m.key]);
      return `<button type="button" class="modifier-btn${active ? ' active' : ''}" data-mod-key="${m.key}">${m.label}</button>`;
    }).join('');
    return `
      <div class="modifiers-section">
        <div class="modifiers-label">CHALLENGE MODIFIERS</div>
        <div class="modifiers-row">${btns}</div>
      </div>
    `;
  }

  _bindModifiersBar() {
    if (!this.root) return;
    this.root.querySelectorAll('.modifier-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.getAttribute('data-mod-key');
        const mods = this._getModifiers();
        const nextVal = !mods[key];
        if (saveSystem && typeof saveSystem.setModifier === 'function') {
          saveSystem.setModifier(key, nextVal);
        }
        btn.classList.toggle('active', nextVal);
      });
    });
  }

  _isFullscreen() {
    try {
      return Boolean(document.fullscreenElement || document.webkitFullscreenElement);
    } catch {
      return false;
    }
  }

  _syncFullscreenButton() {
    const btn = document.getElementById('btn-fullscreen');
    if (btn) {
      btn.textContent = this._isFullscreen() ? 'FULLSCREEN: ON' : 'FULLSCREEN';
    }
  }

  toggleFullscreen() {
    try {
      if (this._isFullscreen()) {
        const exit = document.exitFullscreen || document.webkitExitFullscreen;
        if (typeof exit === 'function') {
          const res = exit.call(document);
          if (res && typeof res.catch === 'function') res.catch(() => {});
        }
      } else {
        const el = document.documentElement;
        const req = el.requestFullscreen || el.webkitRequestFullscreen;
        if (typeof req === 'function') {
          const res = req.call(el);
          if (res && typeof res.catch === 'function') res.catch(() => {});
        }
      }
    } catch {
      // Ignore fullscreen API restrictions in sandboxed embeds
    }
    this._syncFullscreenButton();
  }

  showMainMenu() {
    if (!this.root) return;
    this._inPauseFlow = false;
    this._currentScreen = 'main_menu';
    this.root.classList.remove('hidden');

    this.root.innerHTML = `
      <div class="menu-panel">
        <div class="menu-title">CHRONOGLASS</div>
        <div class="menu-subtitle">TIME MOVES WHEN YOU MOVE</div>
        
        <div class="menu-buttons">
          <button class="menu-btn primary" id="btn-play">PLAY CAMPAIGN</button>
          <button class="menu-btn" id="btn-levels">LEVEL SELECT</button>
          <button class="menu-btn" id="btn-endless">ENDLESS OVERDRIVE</button>
          <div class="menu-btn-row">
            <button class="menu-btn" id="btn-controls">CONTROLS</button>
            <button class="menu-btn" id="btn-settings">SETTINGS</button>
            <button class="menu-btn" id="btn-fullscreen">${this._isFullscreen() ? 'FULLSCREEN: ON' : 'FULLSCREEN'}</button>
          </div>
        </div>

        ${this._renderModifiersBar()}

        <div class="controls-legend">
          [WASD] MOVE · [MOUSE] LOOK · [LMB] ATTACK / DEFLECT · [RMB / F] SNATCH & THROW<br>
          [E] GRAPPLE · [SHIFT] DASH · [C / CTRL] SLIDE / SLAM · [SPACE] JUMP / WALL-RUN · [ESC] PAUSE
        </div>
      </div>
    `;

    this._bindModifiersBar();

    document.getElementById('btn-play').addEventListener('click', () => {
      bus.emit('ui:action', { action: 'start_campaign', payload: { levelIndex: 0 } });
    });
    document.getElementById('btn-levels').addEventListener('click', () => {
      this.showLevelSelect(this._selectedAct);
    });
    document.getElementById('btn-endless').addEventListener('click', () => {
      bus.emit('ui:action', { action: 'start_endless' });
    });
    document.getElementById('btn-controls').addEventListener('click', () => {
      this.showControls();
    });
    document.getElementById('btn-settings').addEventListener('click', () => {
      this.showSettings();
    });
    document.getElementById('btn-fullscreen').addEventListener('click', () => {
      this.toggleFullscreen();
    });
  }

  showLevelSelect(act = this._selectedAct || 1) {
    if (!this.root) return;
    this._inPauseFlow = false;
    this._currentScreen = 'level_select';
    this._selectedAct = act === 2 || act === 3 ? act : 1;
    this.root.classList.remove('hidden');

    const levels =
      LEVEL_META && LEVEL_META.length
        ? LEVEL_META
        : Array.from({ length: 20 }, (_, i) => ({
            code: i + 1 < 10 ? `0${i + 1}` : `${i + 1}`,
            title: `CHAMBER ${i + 1}`,
            act: i < 7 ? 1 : i < 14 ? 2 : 3,
            bossId: i === 6 ? 'WARDEN' : i === 13 ? 'PHANTOM' : i === 19 ? 'ARCHITECT' : null,
          }));

    const actRanges = {
      1: { start: 0, end: 7, subtitle: 'ACT I · WHITE GALLERY (01–07)' },
      2: { start: 7, end: 14, subtitle: 'ACT II · OBSIDIAN TOWER (08–14)' },
      3: { start: 14, end: 20, subtitle: 'ACT III · CRIMSON CORE (15–20)' },
    };
    const range = actRanges[this._selectedAct];

    let gridHtml = '';
    for (let i = range.start; i < Math.min(range.end, levels.length); i++) {
      const lvl = levels[i];
      const isBoss = Boolean(lvl.bossId) || i === 6 || i === 13 || i === 19;
      const rec = this._getLevelRecord(i);
      const medal = rec && rec.medal ? rec.medal : '';
      const medalIcon = medal ? MEDAL_ICONS[medal] || '◆' : '';
      const bestTime = rec && rec.bestTime != null ? this._formatTime(rec.bestTime) : '--:--';
      const bestRank = rec && rec.bestRank ? rec.bestRank : '-';
      const rankColor = RANK_COLORS[bestRank] || '#8f949e';
      const noDeath = Boolean(rec && rec.noDeath);
      const code = lvl.code || (i + 1 < 10 ? `0${i + 1}` : `${i + 1}`);

      gridHtml += `
        <div class="level-card-v3${isBoss ? ' is-boss' : ''}" data-index="${i}">
          <div class="level-card-top">
            <span class="level-boss-badge" style="${isBoss ? '' : 'visibility:hidden;'}">[BOSS]</span>
            <span class="level-nodeath-star" title="No-Death Clear">${noDeath ? '★' : ''}</span>
          </div>
          <div class="level-card-num">${code}</div>
          <div class="level-card-title">${lvl.title || `STAGE ${code}`}</div>
          <div class="level-card-meta">
            <span class="level-medal ${medal ? `medal-${medal}` : ''}">${medalIcon || '·'}</span>
            <span class="level-best-time">${bestTime}</span>
            <span class="level-best-rank" style="color:${rankColor};">${bestRank}</span>
          </div>
        </div>
      `;
    }

    this.root.innerHTML = `
      <div class="menu-panel" style="max-width: 720px; padding: 36px 40px;">
        <div class="menu-title">SELECT CHAMBER</div>
        <div class="menu-subtitle" style="margin-bottom: 18px;">${range.subtitle}</div>

        <div class="act-tabs">
          <button type="button" class="act-tab${this._selectedAct === 1 ? ' active' : ''}" data-act="1">ACT I (01–07)</button>
          <button type="button" class="act-tab${this._selectedAct === 2 ? ' active' : ''}" data-act="2">ACT II (08–14)</button>
          <button type="button" class="act-tab${this._selectedAct === 3 ? ' active' : ''}" data-act="3">ACT III (15–20)</button>
        </div>

        <div class="level-grid-v3">
          ${gridHtml}
        </div>

        ${this._renderModifiersBar()}

        <div class="menu-buttons" style="margin-top: 14px;">
          <button class="menu-btn" id="btn-back">← BACK TO MAIN MENU</button>
        </div>
      </div>
    `;

    this._bindModifiersBar();

    this.root.querySelectorAll('.act-tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        const nextAct = parseInt(tab.getAttribute('data-act'), 10);
        this.showLevelSelect(nextAct);
      });
    });

    this.root.querySelectorAll('.level-card-v3').forEach((card) => {
      card.addEventListener('click', () => {
        const idx = parseInt(card.getAttribute('data-index'), 10);
        bus.emit('ui:action', { action: 'start_campaign', payload: { levelIndex: idx } });
      });
    });

    document.getElementById('btn-back').addEventListener('click', () => {
      this.showMainMenu();
    });
  }

  showPause() {
    if (!this.root) return;
    this._inPauseFlow = true;
    this._currentScreen = 'pause';
    this.root.classList.remove('hidden');

    this.root.innerHTML = `
      <div class="menu-panel">
        <div class="menu-title">PAUSED</div>
        <div class="menu-subtitle">TIME IS SUSPENDED</div>
        
        <div class="menu-buttons">
          <button class="menu-btn primary" id="btn-resume">RESUME</button>
          <button class="menu-btn" id="btn-restart">RESTART LEVEL [R]</button>
          <div class="menu-btn-row">
            <button class="menu-btn" id="btn-controls">CONTROLS</button>
            <button class="menu-btn" id="btn-settings">SETTINGS</button>
            <button class="menu-btn" id="btn-fullscreen">${this._isFullscreen() ? 'FULLSCREEN: ON' : 'FULLSCREEN'}</button>
          </div>
          <button class="menu-btn" id="btn-menu">EXIT TO MAIN MENU</button>
        </div>
      </div>
    `;

    document.getElementById('btn-resume').addEventListener('click', () => {
      bus.emit('ui:action', { action: 'resume' });
    });
    document.getElementById('btn-restart').addEventListener('click', () => {
      bus.emit('ui:action', { action: 'restart' });
    });
    document.getElementById('btn-controls').addEventListener('click', () => {
      this.showControls(true);
    });
    document.getElementById('btn-settings').addEventListener('click', () => {
      this.showSettings(true);
    });
    document.getElementById('btn-fullscreen').addEventListener('click', () => {
      this.toggleFullscreen();
    });
    document.getElementById('btn-menu').addEventListener('click', () => {
      bus.emit('ui:action', { action: 'main_menu' });
    });
  }

  showControls(isPaused = false) {
    if (!this.root) return;
    const returnToPause = Boolean(isPaused) && this._inPauseFlow === true;
    this._currentScreen = 'controls';
    this.root.classList.remove('hidden');

    const bindings = [
      ['WASD / ARROWS', 'Move (drives time forward)'],
      ['MOUSE', 'Look (sharp even at 0.04x slow-mo)'],
      ['SPACE', 'Jump · Hold along wall to Wall-Run & Kick'],
      ['SHIFT', 'Kinetic Dash (2 charges)'],
      ['C / CTRL', 'Slide (grounded) · Air Ground Slam'],
      ['LMB', 'Attack / Fire · Katana Deflect'],
      ['RMB / F', 'Throw weapon · Mid-Air Catch'],
      ['E', 'Kinetic Grapple (Rings & Crystal Yank)'],
      ['R', 'Instant Restart'],
      ['ESC / P', 'Pause'],
    ];

    const gridHtml = bindings
      .map(
        ([key, desc]) => `
        <div class="control-item">
          <div class="control-key">${key}</div>
          <div class="control-desc">${desc}</div>
        </div>
      `
      )
      .join('');

    this.root.innerHTML = `
      <div class="menu-panel controls-panel">
        <div class="menu-title">CONTROLS</div>
        <div class="menu-subtitle">KINETIC COMBAT &amp; PARKOUR SYSTEM</div>

        <div class="controls-grid">
          ${gridHtml}
        </div>

        <div class="menu-buttons">
          <button class="menu-btn primary" id="btn-back">← BACK</button>
        </div>
      </div>
    `;

    document.getElementById('btn-back').addEventListener('click', () => {
      if (returnToPause && this._inPauseFlow === true) {
        this.showPause();
      } else {
        this._inPauseFlow = false;
        this.showMainMenu();
      }
    });
  }

  showSettings(isPaused = false) {
    if (!this.root) return;
    const returnToPause = Boolean(isPaused) && this._inPauseFlow === true;
    this._currentScreen = 'settings';
    this.root.classList.remove('hidden');

    const s = this.settings;

    this.root.innerHTML = `
      <div class="menu-panel">
        <div class="menu-title">SETTINGS</div>
        <div class="menu-subtitle">PREFERENCES & PERFORMANCE</div>
        
        <div class="settings-form">
          <div class="settings-row">
            <label>QUALITY</label>
            <select id="set-quality">
              <option value="LOW" ${s.quality === 'LOW' ? 'selected' : ''}>LOW</option>
              <option value="MEDIUM" ${s.quality === 'MEDIUM' ? 'selected' : ''}>MEDIUM</option>
              <option value="HIGH" ${s.quality === 'HIGH' ? 'selected' : ''}>HIGH</option>
            </select>
          </div>

          <div class="settings-row">
            <label>BLOOM POST-FX</label>
            <input type="checkbox" id="set-bloom" ${s.bloom ? 'checked' : ''}>
          </div>

          <div class="settings-row">
            <label>MOUSE SENSITIVITY (<span id="val-sens">${s.sensitivity}</span>)</label>
            <input type="range" id="set-sens" min="0.3" max="2.5" step="0.1" value="${s.sensitivity}">
          </div>

          <div class="settings-row">
            <label>FIELD OF VIEW (<span id="val-fov">${s.fov}</span>°)</label>
            <input type="range" id="set-fov" min="75" max="115" step="1" value="${s.fov}">
          </div>

          <div class="settings-row">
            <label>MASTER VOLUME (<span id="val-vol">${Math.round((s.masterVolume ?? s.volume ?? 0.8) * 100)}</span>%)</label>
            <input type="range" id="set-vol" min="0" max="1" step="0.05" value="${s.masterVolume ?? s.volume ?? 0.8}">
          </div>

          <div class="settings-row">
            <label>SHOW FPS READOUT</label>
            <input type="checkbox" id="set-fps" ${s.showFps ? 'checked' : ''}>
          </div>

          <div class="settings-row">
            <label>SHOW SPEEDRUN TIMER</label>
            <input type="checkbox" id="set-timer" ${s.showSpeedrunTimer ? 'checked' : ''}>
          </div>
        </div>

        <div class="menu-buttons">
          <button class="menu-btn primary" id="btn-back">APPLY & BACK</button>
        </div>
      </div>
    `;

    const qualitySel = document.getElementById('set-quality');
    const bloomChk = document.getElementById('set-bloom');
    const sensRange = document.getElementById('set-sens');
    const fovRange = document.getElementById('set-fov');
    const volRange = document.getElementById('set-vol');
    const fpsChk = document.getElementById('set-fps');
    const timerChk = document.getElementById('set-timer');

    qualitySel.addEventListener('change', () => {
      this.settings.quality = qualitySel.value;
      this._saveSettings();
    });
    bloomChk.addEventListener('change', () => {
      this.settings.bloom = bloomChk.checked;
      this._saveSettings();
    });
    sensRange.addEventListener('input', () => {
      this.settings.sensitivity = parseFloat(sensRange.value);
      document.getElementById('val-sens').textContent = this.settings.sensitivity;
      this._saveSettings();
    });
    fovRange.addEventListener('input', () => {
      this.settings.fov = parseInt(fovRange.value, 10);
      document.getElementById('val-fov').textContent = this.settings.fov;
      this._saveSettings();
    });
    volRange.addEventListener('input', () => {
      this.settings.masterVolume = parseFloat(volRange.value);
      document.getElementById('val-vol').textContent = Math.round(this.settings.masterVolume * 100);
      this._saveSettings();
    });
    fpsChk.addEventListener('change', () => {
      this.settings.showFps = fpsChk.checked;
      this._saveSettings();
    });
    timerChk.addEventListener('change', () => {
      this.settings.showSpeedrunTimer = timerChk.checked;
      this._saveSettings();
    });

    document.getElementById('btn-back').addEventListener('click', () => {
      if (returnToPause && this._inPauseFlow === true) {
        this.showPause();
      } else {
        this._inPauseFlow = false;
        this.showMainMenu();
      }
    });
  }

  showCardPicker(wave, cards) {
    if (!this.root) return;
    this._inPauseFlow = false;
    this._currentScreen = 'card_picker';
    this.root.classList.remove('hidden');

    let cardsHtml = '';
    (cards || []).forEach((card, idx) => {
      cardsHtml += `
        <div class="rogue-card" data-card-id="${card.id}">
          <div class="rogue-badge">[${idx + 1}]</div>
          <div style="font-size:28px;color:var(--c-cyan);margin-bottom:4px;">${card.icon || '◈'}</div>
          <div class="rogue-title" style="margin-top:4px;">${card.title}</div>
          <div class="rogue-desc">${card.desc || card.description || ''}</div>
        </div>
      `;
    });

    this.root.innerHTML = `
      <div style="display: flex; flex-direction: column; align-items: center; gap: 24px; padding: 24px; width: 100%;">
        <div class="menu-title" style="text-align: center;">WAVE ${wave} CLEARED</div>
        <div class="menu-subtitle" style="text-align: center; margin-bottom: 0;">SELECT CHRONO-UPGRADE</div>
        
        <div class="card-picker-container">
          ${cardsHtml}
        </div>
      </div>
    `;

    this.root.querySelectorAll('.rogue-card').forEach(cardEl => {
      cardEl.addEventListener('click', () => {
        const cardId = cardEl.getAttribute('data-card-id');
        bus.emit('ui:action', { action: 'pick_card', payload: { cardId } });
      });
    });
  }

  async _copyScoreCard(text, btnEl) {
    let copied = false;
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(text);
        copied = true;
      }
    } catch {
      copied = false;
    }

    if (!copied) {
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.left = '-9999px';
        ta.style.top = '0';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        copied = document.execCommand('copy');
        document.body.removeChild(ta);
      } catch {
        copied = false;
      }
    }

    if (btnEl) {
      if (this._copyFeedbackTimer) {
        clearTimeout(this._copyFeedbackTimer);
      }
      btnEl.textContent = copied ? 'COPIED!' : 'COPY FAILED';
      btnEl.classList.toggle('copied', copied);
      this._copyFeedbackTimer = setTimeout(() => {
        if (document.body.contains(btnEl)) {
          btnEl.textContent = 'COPY SCORE CARD';
          btnEl.classList.remove('copied');
        }
        this._copyFeedbackTimer = null;
      }, 2000);
    }
  }

  showVictory(stats) {
    if (!this.root) return;
    this._inPauseFlow = false;
    this._currentScreen = 'victory';
    this.root.classList.remove('hidden');

    const timeFormatted = this._formatTime(stats?.timeReal);
    const killsStr = stats?.kills ?? 0;
    const bestRank = stats?.bestRank || stats?.styleRank || 'D';
    const avgRank = stats?.avgRank || bestRank;
    const rankColor = RANK_COLORS[bestRank] || 'var(--c-gold)';
    const medalsEarned = stats?.medalsEarned ?? 0;
    const totalLevels = stats?.totalLevels ?? 20;

    const mods = stats?.modifiers || this._getModifiers();
    const activeModLabels = [];
    if (mods.katanaOnly) activeModLabels.push('KATANA ONLY');
    if (mods.realtimeHardcore) activeModLabels.push('1.0x HARDCORE');
    if (mods.glassCannon) activeModLabels.push('GLASS CANNON');
    const modSummary = activeModLabels.length ? activeModLabels.join(' · ') : 'STANDARD';

    const scoreCardText = [
      '💎 CHRONOGLASS — CAMPAIGN COMPLETE',
      `⏱ Total Time: ${timeFormatted}`,
      `⚡ Style Rank: ${bestRank} (Avg ${avgRank})`,
      `💀 Enemies Shattered: ${killsStr}`,
      `🏅 Medals Earned: ${medalsEarned}/${totalLevels}`,
      `🔥 Modifiers: ${modSummary}`,
    ].join('\n');

    this.root.innerHTML = `
      <div class="menu-panel victory-panel">
        <div class="menu-title">CAMPAIGN COMPLETE</div>
        <div class="menu-subtitle">TIMELINE STABLE · ALL SECTORS CLEARED</div>

        <div class="victory-stats-grid">
          <div class="victory-stat-card">
            <div class="victory-stat-label">TOTAL TIME</div>
            <div class="victory-stat-value" style="color: var(--c-cyan);">${timeFormatted}</div>
          </div>
          <div class="victory-stat-card">
            <div class="victory-stat-label">BEST / AVG STYLE</div>
            <div class="victory-stat-value" style="color: ${rankColor};">${bestRank} <span class="victory-stat-sub">/ AVG ${avgRank}</span></div>
          </div>
          <div class="victory-stat-card">
            <div class="victory-stat-label">ENEMIES SHATTERED</div>
            <div class="victory-stat-value" style="color: var(--c-crimson-core);">${killsStr}</div>
          </div>
          <div class="victory-stat-card">
            <div class="victory-stat-label">MEDALS EARNED</div>
            <div class="victory-stat-value" style="color: var(--c-gold);">${medalsEarned} / ${totalLevels}</div>
          </div>
        </div>

        ${
          activeModLabels.length
            ? `<div class="victory-modifiers">MODIFIERS: <span>${modSummary}</span></div>`
            : ''
        }

        <div class="menu-buttons">
          <button class="menu-btn primary" id="btn-endless">PLAY ENDLESS</button>
          <button class="menu-btn" id="btn-copy-score">COPY SCORE CARD</button>
          <button class="menu-btn" id="btn-menu">MAIN MENU</button>
        </div>
      </div>
    `;

    document.getElementById('btn-endless').addEventListener('click', () => {
      bus.emit('ui:action', { action: 'start_endless' });
    });
    const copyBtn = document.getElementById('btn-copy-score');
    copyBtn.addEventListener('click', () => {
      this._copyScoreCard(scoreCardText, copyBtn);
    });
    document.getElementById('btn-menu').addEventListener('click', () => {
      bus.emit('ui:action', { action: 'main_menu' });
    });
  }
}
