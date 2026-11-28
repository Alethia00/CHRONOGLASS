import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { bus } from '../core/EventBus.js';

const ChronoFXShader = {
  name: 'ChronoFXShader',
  uniforms: {
    tDiffuse: { value: null },
    uResolution: { value: new THREE.Vector2(1280, 720) },
    uTime: { value: 0 },
    uVignette: { value: 0.24 },
    uChromatic: { value: 0.0 },
    uSpeedLines: { value: 0.0 },
    uDeflectFlash: { value: 0.0 },
    uCrimsonPulse: { value: 0.0 },
    uReplay: { value: 0.0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform vec2 uResolution;
    uniform float uTime;
    uniform float uVignette;
    uniform float uChromatic;
    uniform float uSpeedLines;
    uniform float uDeflectFlash;
    uniform float uCrimsonPulse;
    uniform float uReplay;
    varying vec2 vUv;

    void main() {
      vec2 centered = vUv - 0.5;
      float dist = length(centered);

      // Radial chromatic aberration on dash / deflect / time tension
      vec3 col;
      if (uChromatic > 0.0001) {
        vec2 caOffset = centered * (uChromatic * 0.018);
        col.r = texture2D(tDiffuse, vUv + caOffset).r;
        col.g = texture2D(tDiffuse, vUv).g;
        col.b = texture2D(tDiffuse, vUv - caOffset).b;
      } else {
        col = texture2D(tDiffuse, vUv).rgb;
      }

      // Radial speed-lines during Dash / high speed
      if (uSpeedLines > 0.001) {
        float angle = atan(centered.y, centered.x);
        float streakA = sin(angle * 46.0 + uTime * 22.0);
        float streakB = sin(angle * 83.0 - uTime * 31.0);
        float streak = smoothstep(0.62, 0.98, streakA * 0.6 + streakB * 0.4);
        float radialMask = smoothstep(0.24, 0.72, dist);
        col += vec3(0.75, 0.96, 1.0) * streak * radialMask * uSpeedLines * 0.55;
      }

      // Subtle gallery vignette
      float vig = smoothstep(0.40, 0.94, dist) * uVignette;
      col *= (1.0 - vig);

      // Crisp white-gold flash on Katana deflect
      if (uDeflectFlash > 0.001) {
        float edgeGlow = 0.35 + 0.65 * smoothstep(0.15, 0.85, dist);
        col += vec3(1.0, 0.90, 0.68) * uDeflectFlash * edgeGlow * 0.65;
      }

      // Crimson edge pulse on kill / death
      if (uCrimsonPulse > 0.001) {
        float edge = smoothstep(0.22, 0.86, dist);
        col = mix(col, vec3(1.0, 0.06, 0.20), clamp(edge * uCrimsonPulse * 0.68, 0.0, 0.85));
      }

      // Real-Time Replay cinema grading: subtle scanline + edge vignette (2.35:1 bars rendered in DOM)
      if (uReplay > 0.001) {
        float scan = 0.5 + 0.5 * sin(vUv.y * uResolution.y * 1.15);
        col *= (1.0 - uReplay * 0.048 * scan);
        float replayVig = smoothstep(0.42, 0.94, dist) * uReplay * 0.16;
        col *= (1.0 - replayVig);
      }

      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

export class PostFX {
  constructor(rendererManager) {
    this.rendererManager = rendererManager;
    this._sizeVec = new THREE.Vector2();
    rendererManager.webglRenderer.getSize(this._sizeVec);
    const w = Math.max(1, this._sizeVec.x);
    const h = Math.max(1, this._sizeVec.y);

    this.composer = new EffectComposer(rendererManager.webglRenderer);
    this.composer.setPixelRatio(rendererManager.webglRenderer.getPixelRatio());
    this.composer.setSize(w, h);

    this.scenePass = new RenderPass(rendererManager.scene, rendererManager.camera);
    this.composer.addPass(this.scenePass);

    this.viewmodelPass = new RenderPass(rendererManager.viewmodelScene, rendererManager.viewmodelCamera);
    this.viewmodelPass.clear = false;
    this.viewmodelPass.clearDepth = true;
    this.composer.addPass(this.viewmodelPass);

    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 0.38, 0.32, 0.86);
    this.composer.addPass(this.bloomPass);

    this.chronoPass = new ShaderPass(ChronoFXShader);
    this.chronoPass.uniforms.uResolution.value.set(w, h);
    this.composer.addPass(this.chronoPass);

    this.outputPass = new OutputPass();
    this.composer.addPass(this.outputPass);

    // Dynamic FX envelopes
    this._time = 0;
    this._chromatic = 0;
    this._speedLines = 0;
    this._deflectFlash = 0;
    this._crimsonPulse = 0;
    this._replayBlend = 0;
    this._replayTarget = 0;

    // EventBus subscriptions
    this._unsubs = [
      bus.on('postfx:pulse', (payload) => {
        if (!payload) return;
        const intensity = payload.intensity !== undefined ? payload.intensity : 1.0;
        if (payload.type === 'deflect') {
          this._deflectFlash = Math.min(1.2, Math.max(this._deflectFlash, 0.9 * intensity));
          this._chromatic = Math.min(1.5, Math.max(this._chromatic, 0.65 * intensity));
        } else if (payload.type === 'dash') {
          this._speedLines = Math.min(1.2, Math.max(this._speedLines, 0.95 * intensity));
          this._chromatic = Math.min(1.5, Math.max(this._chromatic, 0.75 * intensity));
        } else if (payload.type === 'kill') {
          this._crimsonPulse = Math.min(1.0, Math.max(this._crimsonPulse, 0.36 * intensity));
        } else if (payload.type === 'death') {
          this._crimsonPulse = Math.min(1.2, Math.max(this._crimsonPulse, 0.95 * intensity));
          this._chromatic = Math.min(1.6, Math.max(this._chromatic, 0.9 * intensity));
        }
      }),
      bus.on('bullet:deflect', () => {
        this._deflectFlash = Math.min(1.2, Math.max(this._deflectFlash, 0.95));
        this._chromatic = Math.min(1.5, Math.max(this._chromatic, 0.6));
      }),
      bus.on('player:dash', () => {
        this._speedLines = Math.min(1.2, Math.max(this._speedLines, 1.0));
        this._chromatic = Math.min(1.5, Math.max(this._chromatic, 0.8));
      }),
      bus.on('enemy:shattered', () => {
        this._crimsonPulse = Math.min(1.0, Math.max(this._crimsonPulse, 0.34));
      }),
      bus.on('replay:start', () => {
        this._replayTarget = 1.0;
      }),
      bus.on('replay:stop', () => {
        this._replayTarget = 0.0;
      }),
      bus.on('settings:changed', (settings) => {
        if (!settings) return;
        if (settings.bloom !== undefined) {
          this.setBloomEnabled(Boolean(settings.bloom));
        }
      }),
    ];
  }

  setViewmodelVisible(visible) {
    this.viewmodelPass.enabled = Boolean(visible);
  }

  setBloomEnabled(enabled) {
    this.bloomPass.enabled = Boolean(enabled);
  }

  onResize(w, h) {
    let width = w;
    let height = h;
    if (!width || !height) {
      this.rendererManager.webglRenderer.getSize(this._sizeVec);
      width = this._sizeVec.x;
      height = this._sizeVec.y;
    }
    const safeW = Math.max(1, width);
    const safeH = Math.max(1, height);

    this.composer.setPixelRatio(this.rendererManager.webglRenderer.getPixelRatio());
    this.composer.setSize(safeW, safeH);
    this.bloomPass.resolution.set(safeW, safeH);
    this.chronoPass.uniforms.uResolution.value.set(safeW, safeH);
  }

  update(realDt, timeScale = 1.0) {
    const dt = Math.max(0, Math.min(0.1, realDt || 0));
    this._time += dt;

    this._deflectFlash *= Math.exp(-11.0 * dt);
    this._crimsonPulse *= Math.exp(-5.5 * dt);
    this._speedLines *= Math.exp(-8.5 * dt);
    this._chromatic *= Math.exp(-9.0 * dt);

    if (this._deflectFlash < 0.001) this._deflectFlash = 0;
    if (this._crimsonPulse < 0.001) this._crimsonPulse = 0;
    if (this._speedLines < 0.001) this._speedLines = 0;
    if (this._chromatic < 0.001) this._chromatic = 0;

    const replayAlpha = 1 - Math.exp(-12.0 * dt);
    this._replayBlend += (this._replayTarget - this._replayBlend) * replayAlpha;
    if (Math.abs(this._replayTarget - this._replayBlend) < 0.001) {
      this._replayBlend = this._replayTarget;
    }

    // Subtle bullet-time chromatic edge at ultra-low timeScale
    const slowTension = Math.max(0, 1.0 - Math.min(1.0, timeScale || 1.0)) * 0.14;

    const u = this.chronoPass.uniforms;
    u.uTime.value = this._time;
    u.uChromatic.value = this._chromatic + slowTension;
    u.uSpeedLines.value = this._speedLines;
    u.uDeflectFlash.value = this._deflectFlash;
    u.uCrimsonPulse.value = this._crimsonPulse;
    u.uReplay.value = this._replayBlend;
  }

  render() {
    this.composer.render();
  }

  dispose() {
    for (let i = 0; i < this._unsubs.length; i++) {
      this._unsubs[i]();
    }
    this._unsubs.length = 0;

    if (this.bloomPass) this.bloomPass.dispose();
    if (this.chronoPass) this.chronoPass.dispose();
    if (this.outputPass) this.outputPass.dispose();
    if (this.composer) this.composer.dispose();
  }
}
