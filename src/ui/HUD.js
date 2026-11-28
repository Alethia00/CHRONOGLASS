import { bus } from '../core/EventBus.js';
import { ENEMY_ARCHETYPES, WEAPONS } from '../config.js';

const DANGER_POOL_SIZE = 8;
const MAX_FEED_ITEMS = 4;
const MAX_STYLE_FEED_ITEMS = 4;
const RAD_TO_DEG = 180 / Math.PI;

export class HUD {
  constructor() {
    this.root = document.getElementById('hud-root');
    this.flashEl = document.getElementById('flash-banner');
    this.replayEl = document.getElementById('replay-banner');
    this.replayPromptEl = document.getElementById('replay-prompt-text');
    this.deathEl = document.getElementById('death-banner');

    this._flashTimer = null;
    this._edgeFlashTimer = null;
    this._hintFadeTimer = null;
    this._hintHideTimer = null;
    this._replayActive = false;

    this._dangerArcs = [];
    this._dangerVisible = new Array(DANGER_POOL_SIZE).fill(false);
    this._feedEntries = [];
    this._styleFeedEntries = [];

    // Cached state to avoid hot-loop DOM rebuilds / GC
    this._prev = {
      reticle: '',
      catchText: '',
      catchVisible: false,
      weaponName: '',
      ammo: -1,
      maxAmmo: -1,
      dashCharges: -1,
      maxDashCharges: -1,
      grapplePct: -1,
      slamPct: -1,
      aegisActive: false,
      timePct: -1,
      timeColor: '',
      levelTitle: '',
      levelCode: '',
      waveLabel: '',
      enemiesAlive: -1,
    };

    this._prevStyle = {
      rank: '',
      rankColor: '',
      progressPct: -1,
      multiplier: '',
      score: -1,
    };

    this._prevBoss = {
      active: false,
      name: '',
      subtitle: '',
      hp: -1,
      maxHp: -1,
      phase: -1,
      maxPhases: -1,
      shielded: false,
      objectiveText: '',
    };

    this._prevTimer = {
      visible: false,
      centis: -1,
    };

    this._buildDom();
    this._bindEvents();
  }

  _buildDom() {
    if (!this.root) return;

    let dangerHtml = '';
    for (let i = 0; i < DANGER_POOL_SIZE; i++) {
      dangerHtml += `
        <div class="hud-danger-arc" id="hud-danger-arc-${i}">
          <svg viewBox="0 0 120 120" width="120" height="120" aria-hidden="true">
            <path d="M 38 14 A 50 50 0 0 1 82 14" fill="none" stroke="#ff1438" stroke-width="4" stroke-linecap="square"/>
            <polygon points="60,2 54,11 66,11" fill="#ff5570"/>
          </svg>
        </div>
      `;
    }

    this.root.innerHTML = `
      <div id="hud-edge-flash"></div>
      <div class="hud-combat-layer" id="hud-combat-layer">
        <div class="hud-danger-ring" id="hud-danger-ring">${dangerHtml}</div>
        <div class="reticle fists" id="hud-reticle"></div>
        <div id="hud-catch-hint" class="hud-catch-hint hidden"></div>

        <div class="hud-top-left">
          <div class="hud-level-title" id="hud-level-title">CAMPAIGN</div>
          <div class="hud-level-code" id="hud-level-code">01 // INIT</div>
        </div>

        <div class="hud-timer hidden" id="hud-timer">00:00.00</div>

        <div class="hud-boss-bar hidden" id="hud-boss-bar">
          <div class="hud-boss-header">
            <div class="hud-boss-titles">
              <div class="hud-boss-name" id="hud-boss-name">THE WARDEN</div>
              <div class="hud-boss-subtitle" id="hud-boss-subtitle">ARMORED CRYSTAL JUGGERNAUT</div>
            </div>
            <div class="hud-boss-shielded hidden" id="hud-boss-shielded">SHIELDED</div>
          </div>
          <div class="hud-boss-objective hidden" id="hud-boss-objective"></div>
          <div class="hud-boss-segments" id="hud-boss-segments"></div>
        </div>

        <div class="hud-top-right">
          <div class="hud-wave-label" id="hud-wave-label">WAVE 01</div>
          <div class="hud-enemies-alive" id="hud-enemies-alive">HOSTILES: 0</div>
        </div>

        <div class="hud-style-panel" id="hud-style-panel">
          <div class="hud-style-header">
            <div class="hud-style-rank rank-D" id="hud-style-rank">D</div>
            <div class="hud-style-meta">
              <div class="hud-style-mult" id="hud-style-mult">x1.0</div>
              <div class="hud-style-score" id="hud-style-score">0 PTS</div>
            </div>
          </div>
          <div class="hud-style-bar-wrap">
            <div class="hud-style-bar-fill" id="hud-style-bar-fill"></div>
          </div>
          <div class="hud-style-feed" id="hud-style-feed"></div>
        </div>

        <div id="hud-kill-feed"></div>

        <div class="hud-onboarding-hint hidden" id="hud-onboarding-hint"></div>

        <div class="hud-bottom-left">
          <div class="hud-weapon-name" id="hud-weapon-name">BARE HANDS</div>
          <div class="hud-ammo-container" id="hud-ammo-container">
            <span class="hud-ammo-text">MELEE / INFINITE</span>
          </div>
        </div>

        <div class="hud-bottom-right">
          <div class="hud-parkour-row">
            <div class="hud-aegis-pip hidden" id="hud-aegis-pip">◈ AEGIS</div>
            <div class="hud-ability-pip ready" id="hud-grapple-pip" title="Grapple [E]">
              <span class="hud-ability-key">[E]</span>
              <div class="hud-ability-track"><div class="hud-ability-fill" id="hud-grapple-fill"></div></div>
            </div>
            <div class="hud-ability-pip ready" id="hud-slam-pip" title="Ground Slam [C]">
              <span class="hud-ability-key">[C]</span>
              <div class="hud-ability-track"><div class="hud-ability-fill" id="hud-slam-fill"></div></div>
            </div>
          </div>
          <div class="hud-dashes" id="hud-dashes">
            <div class="hud-dash-pip"></div>
            <div class="hud-dash-pip"></div>
          </div>
          <div class="hud-time-bar-wrap">
            <div class="hud-time-bar-fill" id="hud-time-bar-fill"></div>
          </div>
        </div>
      </div>

      <div class="fps-readout hidden" id="hud-fps">60 FPS</div>
    `;

    this.edgeFlashEl = document.getElementById('hud-edge-flash');
    this.combatLayerEl = document.getElementById('hud-combat-layer');
    this.killFeedEl = document.getElementById('hud-kill-feed');
    this.reticleEl = document.getElementById('hud-reticle');
    this.catchHintEl = document.getElementById('hud-catch-hint');
    this.levelTitleEl = document.getElementById('hud-level-title');
    this.levelCodeEl = document.getElementById('hud-level-code');
    this.timerEl = document.getElementById('hud-timer');
    this.bossBarEl = document.getElementById('hud-boss-bar');
    this.bossNameEl = document.getElementById('hud-boss-name');
    this.bossSubtitleEl = document.getElementById('hud-boss-subtitle');
    this.bossShieldedEl = document.getElementById('hud-boss-shielded');
    this.bossObjectiveEl = document.getElementById('hud-boss-objective');
    this.bossSegmentsEl = document.getElementById('hud-boss-segments');
    this.onboardingHintEl = document.getElementById('hud-onboarding-hint');
    this.waveLabelEl = document.getElementById('hud-wave-label');
    this.enemiesAliveEl = document.getElementById('hud-enemies-alive');
    this.stylePanelEl = document.getElementById('hud-style-panel');
    this.styleRankEl = document.getElementById('hud-style-rank');
    this.styleMultEl = document.getElementById('hud-style-mult');
    this.styleScoreEl = document.getElementById('hud-style-score');
    this.styleBarFillEl = document.getElementById('hud-style-bar-fill');
    this.styleFeedEl = document.getElementById('hud-style-feed');
    this.weaponNameEl = document.getElementById('hud-weapon-name');
    this.ammoContainerEl = document.getElementById('hud-ammo-container');
    this.aegisPipEl = document.getElementById('hud-aegis-pip');
    this.grapplePipEl = document.getElementById('hud-grapple-pip');
    this.grappleFillEl = document.getElementById('hud-grapple-fill');
    this.slamPipEl = document.getElementById('hud-slam-pip');
    this.slamFillEl = document.getElementById('hud-slam-fill');
    this.dashesEl = document.getElementById('hud-dashes');
    this.timeBarFillEl = document.getElementById('hud-time-bar-fill');
    this.fpsEl = document.getElementById('hud-fps');

    this._dangerArcs.length = 0;
    for (let i = 0; i < DANGER_POOL_SIZE; i++) {
      this._dangerArcs.push(document.getElementById(`hud-danger-arc-${i}`));
      this._dangerVisible[i] = false;
    }
  }

  _bindEvents() {
    this._unsubEnemyShattered = bus.on('enemy:shattered', (payload) => {
      if (!this._isCombatHudActive()) return;
      const archId = payload && payload.archetypeId;
      const archName =
        (archId && ENEMY_ARCHETYPES[archId] && ENEMY_ARCHETYPES[archId].name) ||
        archId ||
        'HOSTILE';
      this.pushFeedItem(`✕ SHATTERED // ${archName}`, 'kill');
      this.triggerEdgeFlash('kill');
    });

    this._unsubShieldShattered = bus.on('shield:shattered', () => {
      if (!this._isCombatHudActive()) return;
      this.pushFeedItem('◈ SHIELD SHATTERED', 'shield');
      this.triggerEdgeFlash('shield');
    });

    this._unsubBulletDeflect = bus.on('bullet:deflect', (payload) => {
      if (!this._isCombatHudActive()) return;
      const count = (payload && payload.count) || 1;
      const label = count > 1 ? `⚔ PARRY DEFLECT x${count}` : '⚔ PARRY DEFLECT';
      this.pushFeedItem(label, 'deflect');
      this.triggerEdgeFlash('deflect');
    });

    this._unsubWeaponCatch = bus.on('weapon:catch', (payload) => {
      if (!this._isCombatHudActive()) return;
      const wId = payload && payload.weaponId;
      const wName = (wId && WEAPONS[wId] && WEAPONS[wId].name) || wId || 'WEAPON';
      const label =
        payload && payload.midAir
          ? `⚡ MID-AIR SNATCH // ${wName}`
          : `◎ SNATCH // ${wName}`;
      this.pushFeedItem(label, 'catch');
      this.triggerEdgeFlash('catch');
    });

    this._unsubStyleBonus = bus.on('style:bonus', (payload) => {
      if (!this._isCombatHudActive() || !payload) return;
      this.pushStyleTrick(payload.label || 'BONUS', payload.points || 0);
    });

    this._unsubBossObjective = bus.on('boss:shield_objective', (payload) => {
      if (!this._isCombatHudActive() || !payload) return;
      const text = payload.text || (payload.active ? 'DESTROY SHIELD PYLONS' : 'BARRIER SHATTERED');
      this.pushFeedItem(`◈ ${text}`, 'shield');
      if (!payload.active) {
        this.triggerEdgeFlash('shield');
      }
    });

    const ONBOARDING_HINTS = [
      'TIME MOVES WHEN YOU MOVE · [RMB / F] SNATCH WEAPONS MID-AIR',
      'HOLD [SPACE] ALONG WALLS TO WALL-RUN · [SHIFT] KINETIC DASH',
      '[LMB] KATANA SLICE DEFLECTS BULLETS · [C] SLIDE OR AIR SLAM',
      '[E] GRAPPLE CYAN RINGS & ENEMIES · [LMB] HOLD FOR TWIN SMGS',
    ];
    this._unsubLevelLoaded = bus.on('level:loaded', (payload) => {
      this._hideOnboardingHint();
      if (
        payload &&
        payload.mode === 'campaign' &&
        typeof payload.index === 'number' &&
        payload.index >= 0 &&
        payload.index <= 3
      ) {
        this.showOnboardingHint(ONBOARDING_HINTS[payload.index], 5500);
      }
    });
  }

  _isCombatHudActive() {
    return Boolean(
      this.root &&
      !this._replayActive &&
      !this.root.classList.contains('hidden')
    );
  }

  show() {
    if (this.root) this.root.classList.remove('hidden');
  }

  hide() {
    if (this.root) this.root.classList.add('hidden');
    if (this._flashTimer) {
      clearTimeout(this._flashTimer);
      this._flashTimer = null;
    }
    if (this.flashEl) {
      this.flashEl.classList.add('hidden');
      this.flashEl.classList.remove('flash-clear');
    }
    this.clearDangerIndicators();
    this.clearFeed();
    this.clearStyleFeed();
    this._clearEdgeFlash();
    this._hideOnboardingHint();
  }

  updateState(state) {
    if (!state || !this.root) return;
    const prev = this._prev;

    // Reticle morphing (only mutate when class changes)
    if (this.reticleEl && state.reticle) {
      const nextReticle = state.catchTargetName ? `${state.reticle} catch` : state.reticle;
      if (nextReticle !== prev.reticle) {
        prev.reticle = nextReticle;
        this.reticleEl.className = `reticle ${nextReticle}`;
      }
    }

    // Catch prompt / Grapple prompt / Empty throw prompt
    if (this.catchHintEl) {
      let hintVisible = false;
      let hintText = '';
      const rawGrapple = state.grappleTargetLabel ?? state.parkour?.grappleTargetLabel;
      const cleanGrapple = rawGrapple ? String(rawGrapple).trim().toUpperCase() : '';
      const grappleLabel =
        cleanGrapple === 'ANCHOR' || cleanGrapple === 'CRYSTAL YANK' ? cleanGrapple : '';
      if (state.catchTargetName) {
        hintVisible = true;
        hintText = `[RMB / F] SNATCH ${state.catchTargetName.toUpperCase()}`;
      } else if (grappleLabel) {
        hintVisible = true;
        hintText =
          grappleLabel === 'CRYSTAL YANK' ? '[E] CRYSTAL YANK' : '[E] GRAPPLE ANCHOR';
      } else if (state.maxAmmo > 0 && state.ammo === 0 && state.canThrow) {
        hintVisible = true;
        hintText = '[RMB / F] THROW EMPTY';
      }

      if (hintVisible !== prev.catchVisible) {
        prev.catchVisible = hintVisible;
        this.catchHintEl.classList.toggle('hidden', !hintVisible);
      }
      if (hintVisible && hintText !== prev.catchText) {
        prev.catchText = hintText;
        this.catchHintEl.textContent = hintText;
      }
    }

    // Weapon Name (cached)
    const nextWeaponName = state.weaponName || 'BARE HANDS';
    if (this.weaponNameEl && nextWeaponName !== prev.weaponName) {
      prev.weaponName = nextWeaponName;
      this.weaponNameEl.textContent = nextWeaponName;
    }

    // Ammo Pips (only rebuild DOM when ammo or maxAmmo actually changes!)
    const maxAmmo = state.maxAmmo || 0;
    const ammo = state.ammo || 0;
    if (this.ammoContainerEl && (ammo !== prev.ammo || maxAmmo !== prev.maxAmmo)) {
      prev.ammo = ammo;
      prev.maxAmmo = maxAmmo;
      if (maxAmmo <= 0) {
        this.ammoContainerEl.innerHTML = '<span class="hud-ammo-text">MELEE / INFINITE</span>';
      } else {
        let html = '';
        for (let i = 0; i < maxAmmo; i++) {
          const isEmpty = i >= ammo;
          html += `<div class="hud-ammo-pip${isEmpty ? ' empty' : ''}"></div>`;
        }
        this.ammoContainerEl.innerHTML = html;
      }
    }

    // Dash charges (only rebuild DOM when dash charges or max changes!)
    const maxDash = state.maxDashCharges || 2;
    const currentDash = state.dashCharges ?? 2;
    if (this.dashesEl && (currentDash !== prev.dashCharges || maxDash !== prev.maxDashCharges)) {
      prev.dashCharges = currentDash;
      prev.maxDashCharges = maxDash;
      let html = '';
      for (let i = 0; i < maxDash; i++) {
        const spent = i >= currentDash;
        html += `<div class="hud-dash-pip${spent ? ' spent' : ''}"></div>`;
      }
      this.dashesEl.innerHTML = html;
    }

    // Parkour ability pips (Grapple [E], Slam [C], Aegis Shield)
    const parkour = state.parkour || state;
    const grappleNorm = Math.max(0, Math.min(1, parkour.grappleCooldownNorm ?? 1));
    const grapplePct = Math.round(grappleNorm * 100);
    if (this.grappleFillEl && this.grapplePipEl && grapplePct !== prev.grapplePct) {
      prev.grapplePct = grapplePct;
      this.grappleFillEl.style.width = `${grapplePct}%`;
      this.grapplePipEl.classList.toggle('ready', grapplePct >= 99);
    }

    const slamNorm = Math.max(0, Math.min(1, parkour.slamCooldownNorm ?? 1));
    const slamPct = Math.round(slamNorm * 100);
    if (this.slamFillEl && this.slamPipEl && slamPct !== prev.slamPct) {
      prev.slamPct = slamPct;
      this.slamFillEl.style.width = `${slamPct}%`;
      this.slamPipEl.classList.toggle('ready', slamPct >= 99);
    }

    const aegisActive = Boolean(parkour.aegisActive);
    if (this.aegisPipEl && aegisActive !== prev.aegisActive) {
      prev.aegisActive = aegisActive;
      this.aegisPipEl.classList.toggle('hidden', !aegisActive);
    }

    // Time scale indicator bar (quantized to 0.5% to avoid redundant style writes)
    if (this.timeBarFillEl) {
      const ts = state.timeScale ?? 1.0;
      const pct = Math.round(Math.max(0, Math.min(100, ((ts - 0.04) / 0.96) * 100)) * 2) * 0.5;
      if (pct !== prev.timePct) {
        prev.timePct = pct;
        this.timeBarFillEl.style.width = `${pct}%`;
      }
      const nextColor =
        ts < 0.2 ? 'var(--c-crimson)' : ts < 0.6 ? 'var(--c-amber)' : 'var(--c-cyan)';
      if (nextColor !== prev.timeColor) {
        prev.timeColor = nextColor;
        this.timeBarFillEl.style.backgroundColor = nextColor;
      }
    }

    // Level & Wave info (cached)
    if (this.levelTitleEl && state.levelTitle && state.levelTitle !== prev.levelTitle) {
      prev.levelTitle = state.levelTitle;
      this.levelTitleEl.textContent = state.levelTitle;
    }
    if (this.levelCodeEl && state.levelCode && state.levelCode !== prev.levelCode) {
      prev.levelCode = state.levelCode;
      this.levelCodeEl.textContent = state.levelCode;
    }
    if (this.waveLabelEl && state.waveLabel && state.waveLabel !== prev.waveLabel) {
      prev.waveLabel = state.waveLabel;
      this.waveLabelEl.textContent = state.waveLabel;
    }
    if (
      this.enemiesAliveEl &&
      state.enemiesAlive !== undefined &&
      state.enemiesAlive !== prev.enemiesAlive
    ) {
      prev.enemiesAlive = state.enemiesAlive;
      this.enemiesAliveEl.textContent = `HOSTILES: ${state.enemiesAlive}`;
    }
  }

  updateStyle(styleState) {
    if (!this.stylePanelEl || !styleState) return;
    const prev = this._prevStyle;

    const rank = styleState.rank || 'D';
    const rankColor = styleState.rankColor || '#8f949e';
    const progressPct = Math.round(Math.max(0, Math.min(1, styleState.progressNorm ?? 0)) * 100);
    const multVal = Number(styleState.multiplier ?? 1).toFixed(1);
    const multText = `x${multVal}`;
    const scoreVal = Math.round(styleState.score ?? 0);

    if (this.styleRankEl && rank !== prev.rank) {
      prev.rank = rank;
      this.styleRankEl.textContent = rank;
      this.styleRankEl.className = `hud-style-rank rank-${rank} rank-pop`;
      void this.styleRankEl.offsetWidth;
    }
    if (this.styleRankEl && rankColor !== prev.rankColor) {
      prev.rankColor = rankColor;
      this.styleRankEl.style.color = rankColor;
      this.styleRankEl.style.borderColor = rankColor;
      if (this.styleBarFillEl) {
        this.styleBarFillEl.style.backgroundColor = rankColor;
      }
    }
    if (this.styleBarFillEl && progressPct !== prev.progressPct) {
      prev.progressPct = progressPct;
      this.styleBarFillEl.style.width = `${progressPct}%`;
    }
    if (this.styleMultEl && multText !== prev.multiplier) {
      prev.multiplier = multText;
      this.styleMultEl.textContent = multText;
    }
    if (this.styleScoreEl && scoreVal !== prev.score) {
      prev.score = scoreVal;
      this.styleScoreEl.textContent = `${scoreVal} PTS`;
    }
  }

  updateBoss(bossState) {
    if (!this.bossBarEl) return;
    const prev = this._prevBoss;
    const active = Boolean(bossState && bossState.active);

    if (active !== prev.active) {
      prev.active = active;
      this.bossBarEl.classList.toggle('hidden', !active);
    }
    if (!active) return;

    const name = bossState.name || 'BOSS';
    const subtitle = bossState.subtitle || '';
    const hp = Math.max(0, bossState.hp ?? 0);
    const maxHp = Math.max(1, bossState.maxHp ?? 1);
    const maxPhases = Math.max(1, bossState.maxPhases ?? 3);
    const phase = Math.max(1, bossState.phase ?? 1);
    const shielded = Boolean(bossState.shielded);

    if (this.bossNameEl && name !== prev.name) {
      prev.name = name;
      this.bossNameEl.textContent = name;
    }
    if (this.bossSubtitleEl && subtitle !== prev.subtitle) {
      prev.subtitle = subtitle;
      this.bossSubtitleEl.textContent = subtitle;
    }
    if (this.bossShieldedEl && shielded !== prev.shielded) {
      prev.shielded = shielded;
      this.bossShieldedEl.classList.toggle('hidden', !shielded);
      this.bossBarEl.classList.toggle('shielded', shielded);
    }

    const objectiveText =
      typeof bossState.objectiveText === 'string' ? bossState.objectiveText.trim() : '';
    if (this.bossObjectiveEl && objectiveText !== prev.objectiveText) {
      prev.objectiveText = objectiveText;
      if (objectiveText) {
        this.bossObjectiveEl.textContent = objectiveText;
        this.bossObjectiveEl.classList.remove('hidden');
      } else {
        this.bossObjectiveEl.textContent = '';
        this.bossObjectiveEl.classList.add('hidden');
      }
    }

    if (
      this.bossSegmentsEl &&
      (hp !== prev.hp || maxHp !== prev.maxHp || maxPhases !== prev.maxPhases || phase !== prev.phase)
    ) {
      if (maxPhases !== prev.maxPhases) {
        let segHtml = '';
        for (let i = 0; i < maxPhases; i++) {
          segHtml += '<div class="hud-boss-seg"><div class="hud-boss-seg-fill"></div></div>';
        }
        this.bossSegmentsEl.innerHTML = segHtml;
      }
      prev.hp = hp;
      prev.maxHp = maxHp;
      prev.maxPhases = maxPhases;
      prev.phase = phase;

      const phaseHp = maxHp / maxPhases;
      const segs = this.bossSegmentsEl.children;
      for (let i = 0; i < segs.length; i++) {
        const fillEl = segs[i].firstElementChild;
        if (!fillEl) continue;
        const segStart = i * phaseHp;
        const segRatio = Math.max(0, Math.min(1, (hp - segStart) / phaseHp));
        fillEl.style.width = `${(segRatio * 100).toFixed(1)}%`;
      }
    }
  }

  updateTimer(seconds, visible = false) {
    if (!this.timerEl) return;
    const prev = this._prevTimer;
    const isVis = Boolean(visible);

    if (isVis !== prev.visible) {
      prev.visible = isVis;
      this.timerEl.classList.toggle('hidden', !isVis);
    }
    if (!isVis) return;

    const clamped = Math.max(0, Number(seconds) || 0);
    const centis = Math.floor(clamped * 100);
    if (centis === prev.centis) return;
    prev.centis = centis;

    const mins = Math.floor(centis / 6000);
    const secs = Math.floor((centis % 6000) / 100);
    const cs = centis % 100;
    this.timerEl.textContent =
      `${mins < 10 ? '0' : ''}${mins}:${secs < 10 ? '0' : ''}${secs}.${cs < 10 ? '0' : ''}${cs}`;
  }

  pushStyleTrick(label, points = 0) {
    if (!this.styleFeedEl) return;
    while (this._styleFeedEntries.length >= MAX_STYLE_FEED_ITEMS) {
      const oldest = this._styleFeedEntries.shift();
      if (oldest) {
        clearTimeout(oldest.fadeTimer);
        clearTimeout(oldest.removeTimer);
        if (oldest.el.parentNode === this.styleFeedEl) {
          this.styleFeedEl.removeChild(oldest.el);
        }
      }
    }

    const formatted = String(label).startsWith('+') ? label : `+${label}`;
    const el = document.createElement('div');
    el.className = 'hud-style-trick';
    const labelSpan = document.createElement('span');
    labelSpan.textContent = formatted;
    el.appendChild(labelSpan);
    if (points > 0) {
      const ptsSpan = document.createElement('span');
      ptsSpan.className = 'hud-style-trick-pts';
      ptsSpan.textContent = `+${Math.round(points)}`;
      el.appendChild(ptsSpan);
    }
    this.styleFeedEl.appendChild(el);

    const entry = { el, fadeTimer: null, removeTimer: null };
    entry.fadeTimer = setTimeout(() => {
      el.classList.add('fading');
    }, 2200);
    entry.removeTimer = setTimeout(() => {
      const idx = this._styleFeedEntries.indexOf(entry);
      if (idx !== -1) this._styleFeedEntries.splice(idx, 1);
      if (el.parentNode === this.styleFeedEl) {
        this.styleFeedEl.removeChild(el);
      }
    }, 2550);

    this._styleFeedEntries.push(entry);
  }

  clearStyleFeed() {
    for (let i = 0; i < this._styleFeedEntries.length; i++) {
      const entry = this._styleFeedEntries[i];
      clearTimeout(entry.fadeTimer);
      clearTimeout(entry.removeTimer);
    }
    this._styleFeedEntries.length = 0;
    if (this.styleFeedEl) {
      this.styleFeedEl.innerHTML = '';
    }
  }

  updateDangerIndicators(threats, count) {
    if (this._replayActive || !this._dangerArcs.length) {
      this.clearDangerIndicators();
      return;
    }

    const activeCount = Math.min(DANGER_POOL_SIZE, count || 0);
    for (let i = 0; i < DANGER_POOL_SIZE; i++) {
      const el = this._dangerArcs[i];
      if (!el) continue;

      if (i < activeCount) {
        const t = threats[i];
        const deg = (t.angle * RAD_TO_DEG).toFixed(1);
        const u = t.urgency;
        const scale = (1.14 - u * 0.20).toFixed(3);
        const opacity = (0.38 + u * 0.62).toFixed(2);
        el.style.transform = `rotate(${deg}deg) scale(${scale})`;
        el.style.opacity = opacity;
        this._dangerVisible[i] = true;
      } else if (this._dangerVisible[i]) {
        el.style.opacity = '0';
        this._dangerVisible[i] = false;
      }
    }
  }

  clearDangerIndicators() {
    for (let i = 0; i < DANGER_POOL_SIZE; i++) {
      if (this._dangerVisible[i] && this._dangerArcs[i]) {
        this._dangerArcs[i].style.opacity = '0';
        this._dangerVisible[i] = false;
      }
    }
  }

  pushFeedItem(text, kind = 'kill') {
    if (!this.killFeedEl) return;

    while (this._feedEntries.length >= MAX_FEED_ITEMS) {
      const oldest = this._feedEntries.shift();
      if (oldest) {
        clearTimeout(oldest.fadeTimer);
        clearTimeout(oldest.removeTimer);
        if (oldest.el.parentNode === this.killFeedEl) {
          this.killFeedEl.removeChild(oldest.el);
        }
      }
    }

    const el = document.createElement('div');
    el.className = `feed-chip feed-${kind}`;
    el.textContent = text;
    this.killFeedEl.appendChild(el);

    const entry = { el, fadeTimer: null, removeTimer: null };
    entry.fadeTimer = setTimeout(() => {
      el.classList.add('feed-fading');
    }, 2000);
    entry.removeTimer = setTimeout(() => {
      const idx = this._feedEntries.indexOf(entry);
      if (idx !== -1) this._feedEntries.splice(idx, 1);
      if (el.parentNode === this.killFeedEl) {
        this.killFeedEl.removeChild(el);
      }
    }, 2350);

    this._feedEntries.push(entry);
  }

  clearFeed() {
    for (let i = 0; i < this._feedEntries.length; i++) {
      const entry = this._feedEntries[i];
      clearTimeout(entry.fadeTimer);
      clearTimeout(entry.removeTimer);
    }
    this._feedEntries.length = 0;
    if (this.killFeedEl) {
      this.killFeedEl.innerHTML = '';
    }
  }

  triggerEdgeFlash(kind = 'deflect') {
    if (!this.edgeFlashEl) return;
    if (this._edgeFlashTimer) {
      clearTimeout(this._edgeFlashTimer);
      this._edgeFlashTimer = null;
    }

    this.edgeFlashEl.className = '';
    void this.edgeFlashEl.offsetWidth;
    this.edgeFlashEl.className = `flash-${kind}`;

    this._edgeFlashTimer = setTimeout(() => {
      if (this.edgeFlashEl) this.edgeFlashEl.className = '';
      this._edgeFlashTimer = null;
    }, 260);
  }

  _clearEdgeFlash() {
    if (this._edgeFlashTimer) {
      clearTimeout(this._edgeFlashTimer);
      this._edgeFlashTimer = null;
    }
    if (this.edgeFlashEl) {
      this.edgeFlashEl.className = '';
    }
  }

  showFlash(title, subtitle = '', durationMs = 1300, variant = 'intro') {
    if (!this.flashEl) return;
    if (this._flashTimer) clearTimeout(this._flashTimer);

    this.flashEl.className = variant === 'clear' ? 'flash-clear' : '';
    this.flashEl.innerHTML = `<span class="flash-title">${title}</span>${
      subtitle ? `<span class="flash-sub">${subtitle}</span>` : ''
    }`;
    void this.flashEl.offsetWidth;
    this.flashEl.classList.remove('hidden');

    this._flashTimer = setTimeout(() => {
      this.flashEl.classList.add('hidden');
      this.flashEl.classList.remove('flash-clear');
      this._flashTimer = null;
    }, durationMs);
  }

  setReplayMode(active, nextLabel = '[SPACE] NEXT LEVEL · [R] RESTART') {
    this._replayActive = Boolean(active);

    if (this.root) {
      this.root.classList.toggle('replay-mode', this._replayActive);
    }

    if (this._replayActive) {
      this.clearDangerIndicators();
      this.clearFeed();
      this.clearStyleFeed();
      this._clearEdgeFlash();
      this._hideOnboardingHint();
      if (this.replayPromptEl) {
        this.replayPromptEl.textContent = nextLabel;
      }
      if (this.replayEl) {
        this.replayEl.classList.remove('hidden');
        this.replayEl.classList.add('active');
        this.replayEl.setAttribute('aria-hidden', 'false');
      }
    } else {
      if (this.replayEl) {
        this.replayEl.classList.remove('active');
        this.replayEl.setAttribute('aria-hidden', 'true');
      }
      if (this.flashEl && this.flashEl.classList.contains('flash-clear')) {
        if (this._flashTimer) {
          clearTimeout(this._flashTimer);
          this._flashTimer = null;
        }
        this.flashEl.classList.add('hidden');
        this.flashEl.classList.remove('flash-clear');
      }
    }
  }

  setDeathMode(active) {
    if (!this.deathEl) return;
    if (active) {
      this.clearDangerIndicators();
      this._hideOnboardingHint();
      this.deathEl.innerHTML = 'SHATTERED<div class="death-sub">[R] INSTANT RESTART</div>';
      this.deathEl.classList.remove('hidden');
    } else {
      this.deathEl.classList.add('hidden');
    }
  }

  showOnboardingHint(text, durationMs = 5500) {
    if (!this.onboardingHintEl || !text) return;
    this._hideOnboardingHint();
    this.onboardingHintEl.textContent = text;
    this.onboardingHintEl.classList.remove('fading');
    this.onboardingHintEl.classList.remove('hidden');

    const fadeDelay = Math.max(400, durationMs - 600);
    this._hintFadeTimer = setTimeout(() => {
      if (this.onboardingHintEl) {
        this.onboardingHintEl.classList.add('fading');
      }
      this._hintFadeTimer = null;
    }, fadeDelay);

    this._hintHideTimer = setTimeout(() => {
      this._hideOnboardingHint();
    }, durationMs);
  }

  _hideOnboardingHint() {
    if (this._hintFadeTimer) {
      clearTimeout(this._hintFadeTimer);
      this._hintFadeTimer = null;
    }
    if (this._hintHideTimer) {
      clearTimeout(this._hintHideTimer);
      this._hintHideTimer = null;
    }
    if (this.onboardingHintEl) {
      this.onboardingHintEl.classList.add('hidden');
      this.onboardingHintEl.classList.remove('fading');
    }
  }

  updateFps(fps, visible = false) {
    if (!this.fpsEl) return;
    if (visible) {
      this.fpsEl.textContent = `${Math.round(fps)} FPS`;
      this.fpsEl.classList.remove('hidden');
    } else {
      this.fpsEl.classList.add('hidden');
    }
  }

  dispose() {
    if (this._unsubEnemyShattered) this._unsubEnemyShattered();
    if (this._unsubShieldShattered) this._unsubShieldShattered();
    if (this._unsubBulletDeflect) this._unsubBulletDeflect();
    if (this._unsubWeaponCatch) this._unsubWeaponCatch();
    if (this._unsubStyleBonus) this._unsubStyleBonus();
    if (this._unsubBossObjective) this._unsubBossObjective();
    if (this._unsubLevelLoaded) this._unsubLevelLoaded();
    if (this._flashTimer) clearTimeout(this._flashTimer);
    this._hideOnboardingHint();
    this._clearEdgeFlash();
    this.clearFeed();
    this.clearStyleFeed();
  }
}
