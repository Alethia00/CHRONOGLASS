import * as THREE from 'three';
import { PALETTE } from '../config.js';

export class Renderer {
  constructor(containerEl) {
    this.containerEl = containerEl;
    const width = (containerEl && containerEl.clientWidth) || window.innerWidth || 1280;
    const height = (containerEl && containerEl.clientHeight) || window.innerHeight || 720;
    const aspect = width / Math.max(1, height);

    this.webglRenderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.webglRenderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.webglRenderer.toneMappingExposure = 1.0;
    this.webglRenderer.outputColorSpace = THREE.SRGBColorSpace;
    this.webglRenderer.shadowMap.enabled = true;
    this.webglRenderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.webglRenderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.webglRenderer.setSize(width, height, false);

    const dom = this.webglRenderer.domElement;
    dom.style.width = '100%';
    dom.style.height = '100%';
    dom.style.display = 'block';
    if (containerEl) {
      containerEl.appendChild(dom);
    }

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(PALETTE.alabaster);
    this.scene.fog = new THREE.FogExp2(PALETTE.alabaster, 0.0085);

    this.camera = new THREE.PerspectiveCamera(95, aspect, 0.08, 220);

    // Dedicated viewmodel scene & camera so obsidian weapons never clip walls
    this.viewmodelScene = new THREE.Scene();
    this.viewmodelCamera = new THREE.PerspectiveCamera(68, aspect, 0.03, 10);

    this.vmAmbient = new THREE.AmbientLight(0xeef4ff, 0.58);
    this.vmKeyLight = new THREE.DirectionalLight(0xfff5e4, 2.35);
    this.vmKeyLight.position.set(2.4, 3.8, 2.6);
    this.vmRimLight = new THREE.DirectionalLight(0x88e8ff, 1.48);
    this.vmRimLight.position.set(-2.9, 1.6, -2.0);
    this.vmFillLight = new THREE.DirectionalLight(0x9fb8db, 0.62);
    this.vmFillLight.position.set(0.0, -2.0, 2.2);
    this.viewmodelScene.add(this.vmAmbient, this.vmKeyLight, this.vmRimLight, this.vmFillLight);

    // High-contrast gallery lighting: bold warm sunlight vs cool slate-blue shadowed recesses
    this.hemiLight = new THREE.HemisphereLight(0xfff4e4, 0x93a8c8, 0.78);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff2dc, 2.45);
    this.sunLight.position.set(22, 38, 18);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.left = -44;
    this.sunLight.shadow.camera.right = 44;
    this.sunLight.shadow.camera.top = 44;
    this.sunLight.shadow.camera.bottom = -44;
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 120;
    this.sunLight.shadow.bias = -0.00035;
    this.sunLight.shadow.normalBias = 0.018;
    this.scene.add(this.sunLight);

    this.fillLight = new THREE.DirectionalLight(0x8aa8d6, 0.52);
    this.fillLight.position.set(-22, 13, -24);
    this.scene.add(this.fillLight);

    this._quality = 'HIGH';
  }

  setArenaTheme(theme = {}) {
    if (!theme) return;
    if (theme.bg !== undefined) {
      this.scene.background.set(theme.bg);
      if (this.scene.fog) {
        this.scene.fog.color.set(theme.bg);
      }
    }
    if (theme.fogDensity !== undefined && this.scene.fog) {
      this.scene.fog.density = theme.fogDensity;
    }
    if (theme.sunColor !== undefined) {
      this.sunLight.color.set(theme.sunColor);
    }
    if (theme.sunIntensity !== undefined) {
      this.sunLight.intensity = theme.sunIntensity;
    } else {
      this.sunLight.intensity = 2.45;
    }
    if (theme.sunPos) {
      const p = theme.sunPos;
      if (Array.isArray(p)) {
        this.sunLight.position.set(p[0], p[1], p[2]);
      } else {
        this.sunLight.position.set(p.x, p.y, p.z);
      }
    }
    if (theme.fillColor !== undefined) {
      this.fillLight.color.set(theme.fillColor);
    } else {
      this.fillLight.color.set(0x8aa8d6);
    }
    if (theme.groundBounce !== undefined) {
      this.hemiLight.groundColor.set(theme.groundBounce);
    } else {
      this.hemiLight.groundColor.set(0x93a8c8);
    }
    if (theme.ambientIntensity !== undefined) {
      this.hemiLight.intensity = theme.ambientIntensity;
    } else {
      this.hemiLight.intensity = 0.78;
    }
  }

  applyQuality(quality) {
    const q = typeof quality === 'string' ? quality.toUpperCase() : 'HIGH';
    this._quality = q;
    const dpr = window.devicePixelRatio || 1;

    if (q === 'LOW') {
      this.webglRenderer.setPixelRatio(1);
      this.webglRenderer.shadowMap.enabled = false;
      this.sunLight.castShadow = false;
    } else if (q === 'MEDIUM') {
      this.webglRenderer.setPixelRatio(Math.min(dpr, 1.5));
      this.webglRenderer.shadowMap.enabled = true;
      this.sunLight.castShadow = true;
      if (this.sunLight.shadow.mapSize.x !== 1024) {
        this.sunLight.shadow.mapSize.set(1024, 1024);
        if (this.sunLight.shadow.map) {
          this.sunLight.shadow.map.dispose();
          this.sunLight.shadow.map = null;
        }
      }
    } else {
      this.webglRenderer.setPixelRatio(Math.min(dpr, 2));
      this.webglRenderer.shadowMap.enabled = true;
      this.sunLight.castShadow = true;
      if (this.sunLight.shadow.mapSize.x !== 2048) {
        this.sunLight.shadow.mapSize.set(2048, 2048);
        if (this.sunLight.shadow.map) {
          this.sunLight.shadow.map.dispose();
          this.sunLight.shadow.map = null;
        }
      }
    }

    this.onResize();
  }

  setFov(fov) {
    const clamped = Math.max(60, Math.min(130, Number(fov) || 95));
    if (this.camera.fov !== clamped) {
      this.camera.fov = clamped;
      this.camera.updateProjectionMatrix();
    }
  }

  onResize(w, h) {
    const width = w || (this.containerEl && this.containerEl.clientWidth) || window.innerWidth || 1280;
    const height = h || (this.containerEl && this.containerEl.clientHeight) || window.innerHeight || 720;
    const safeW = Math.max(1, width);
    const safeH = Math.max(1, height);
    const aspect = safeW / safeH;

    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();

    this.viewmodelCamera.aspect = aspect;
    this.viewmodelCamera.updateProjectionMatrix();

    this.webglRenderer.setSize(safeW, safeH, false);
  }

  dispose() {
    if (this.sunLight && this.sunLight.shadow && this.sunLight.shadow.map) {
      this.sunLight.shadow.map.dispose();
    }
    const dom = this.webglRenderer.domElement;
    if (dom && dom.parentNode) {
      dom.parentNode.removeChild(dom);
    }
    this.webglRenderer.dispose();
  }
}
