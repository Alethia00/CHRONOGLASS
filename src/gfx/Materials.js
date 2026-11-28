import * as THREE from 'three';
import { PALETTE } from '../config.js';

function createRng(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export class Materials {
  constructor() {
    this._textures = [];
    this._materials = [];
    this._animatedUniforms = [];
    this._time = 0;

    const concreteSet = this._createConcreteTextures();
    this.concreteTex = concreteSet.map;
    this.concreteBumpTex = concreteSet.bumpMap;

    const panelSet = this._createPanelTextures();
    this.panelTex = panelSet.map;
    this.panelBumpTex = panelSet.bumpMap;

    const marbleSet = this._createMarbleTextures();
    this.marbleTex = marbleSet.map;
    this.marbleBumpTex = marbleSet.bumpMap;
    this.marbleRoughnessTex = marbleSet.roughnessMap;

    const basaltSet = this._createBasaltTextures();
    this.basaltTex = basaltSet.map;
    this.basaltBumpTex = basaltSet.bumpMap;

    const obsidianSet = this._createObsidianFloorTextures();
    this.obsidianFloorTex = obsidianSet.map;
    this.obsidianFloorBumpTex = obsidianSet.bumpMap;
    this.obsidianFloorRoughnessTex = obsidianSet.roughnessMap;

    const monolithSet = this._createMonolithTextures();
    this.monolithTex = monolithSet.map;
    this.monolithBumpTex = monolithSet.bumpMap;

    this.wallAlabaster = this._trackMaterial(
      this._applyArchitecturalContactAO(
        new THREE.MeshStandardMaterial({
          color: 0xeae7e0,
          map: this.concreteTex,
          bumpMap: this.concreteBumpTex,
          bumpScale: 0.016,
          roughness: 0.84,
          metalness: 0.02,
        }),
        'alabaster'
      )
    );

    this.wallConcrete = this._trackMaterial(
      this._applyArchitecturalContactAO(
        new THREE.MeshStandardMaterial({
          color: 0xe2dfd8,
          map: this.panelTex,
          bumpMap: this.panelBumpTex,
          bumpScale: 0.02,
          roughness: 0.88,
          metalness: 0.04,
        }),
        'concrete'
      )
    );

    this.floorMarble = this._trackMaterial(
      this._applyArchitecturalContactAO(
        new THREE.MeshStandardMaterial({
          color: 0xeae7e0,
          map: this.marbleTex,
          bumpMap: this.marbleBumpTex,
          bumpScale: 0.012,
          roughnessMap: this.marbleRoughnessTex,
          roughness: 0.56,
          metalness: 0.06,
        }),
        'marble'
      )
    );

    this.darkTrim = this._trackMaterial(
      this._applyArchitecturalContactAO(
        new THREE.MeshStandardMaterial({
          color: 0x2a2d34,
          roughness: 0.46,
          metalness: 0.36,
        }),
        'dark-trim'
      )
    );

    this.brushedTitanium = this._trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0x626a78,
        roughness: 0.30,
        metalness: 0.88,
      })
    );

    this.glassSkylight = this._trackMaterial(
      new THREE.MeshPhysicalMaterial({
        color: 0xdcebf4,
        roughness: 0.08,
        metalness: 0.08,
        clearcoat: 1.0,
        clearcoatRoughness: 0.06,
        transparent: true,
        opacity: 0.32,
        reflectivity: 0.92,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );

    this.skylightDiffuser = this._trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0xf4f0e8,
        emissive: 0xfff5e4,
        emissiveIntensity: 0.52,
        roughness: 0.35,
        metalness: 0.0,
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );

    this.accentGold = this._trackMaterial(
      new THREE.MeshStandardMaterial({
        color: PALETTE.gold,
        emissive: PALETTE.gold,
        emissiveIntensity: 0.32,
        roughness: 0.24,
        metalness: 0.82,
      })
    );

    this.accentCyan = this._trackMaterial(
      new THREE.MeshStandardMaterial({
        color: PALETTE.cyan,
        emissive: PALETTE.cyan,
        emissiveIntensity: 1.35,
        roughness: 0.16,
        metalness: 0.25,
      })
    );

    this.accentCrimson = this._trackMaterial(
      new THREE.MeshStandardMaterial({
        color: PALETTE.crimson,
        emissive: PALETTE.crimson,
        emissiveIntensity: 1.2,
        roughness: 0.2,
        metalness: 0.22,
      })
    );

    // Act II — Obsidian Tower architectural biome materials
    this.wallBasalt = this._trackMaterial(
      this._applyArchitecturalContactAO(
        new THREE.MeshStandardMaterial({
          color: 0x242934,
          map: this.basaltTex,
          bumpMap: this.basaltBumpTex,
          bumpScale: 0.022,
          roughness: 0.78,
          metalness: 0.08,
        }),
        'basalt'
      )
    );

    this.floorObsidian = this._trackMaterial(
      this._applyArchitecturalContactAO(
        new THREE.MeshStandardMaterial({
          color: 0x262c38,
          map: this.obsidianFloorTex,
          bumpMap: this.obsidianFloorBumpTex,
          bumpScale: 0.014,
          roughnessMap: this.obsidianFloorRoughnessTex,
          roughness: 0.45,
          metalness: 0.08,
        }),
        'obsidian'
      )
    );

    // Controlled architectural edge-strip accents (calibrated below 0.86 bloom threshold)
    this.edgeStripGold = this._trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0xffcf70,
        emissive: 0xffb84d,
        emissiveIntensity: 0.68,
        roughness: 0.22,
        metalness: 0.42,
      })
    );

    this.edgeStripCrimsonAmber = this._trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0xff4e2a,
        emissive: 0xff381e,
        emissiveIntensity: 0.74,
        roughness: 0.20,
        metalness: 0.36,
      })
    );

    // Act III — Crimson Core architectural biome materials
    this.wallMonolith = this._trackMaterial(
      this._applyArchitecturalContactAO(
        new THREE.MeshStandardMaterial({
          color: 0xd8dce4,
          map: this.monolithTex,
          bumpMap: this.monolithBumpTex,
          bumpScale: 0.018,
          roughness: 0.80,
          metalness: 0.06,
        }),
        'monolith'
      )
    );

    this.conduitCrimson = this._trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0x420612,
        emissive: PALETTE.crimson,
        emissiveIntensity: 1.12,
        roughness: 0.18,
        metalness: 0.28,
      })
    );

    this.laserBeam = this._trackMaterial(
      new THREE.MeshBasicMaterial({
        color: PALETTE.crimson,
        transparent: true,
        opacity: 0.88,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      })
    );
  }

  _trackTexture(tex) {
    this._textures.push(tex);
    return tex;
  }

  _trackMaterial(mat) {
    this._materials.push(mat);
    return mat;
  }

  _configureTexture(canvas, repeatX = 1, repeatY = 1, isSRGB = true) {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.anisotropy = 8;
    tex.colorSpace = isSRGB ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.needsUpdate = true;
    return this._trackTexture(tex);
  }

  _applyArchitecturalContactAO(mat, keyTag) {
    const isDarkSlate = keyTag === 'obsidian' || keyTag === 'basalt';
    mat.customProgramCacheKey = () => `chronoglass-arch-ao-${keyTag}`;
    mat.onBeforeCompile = (shader) => {
      shader.vertexShader =
        `
        varying vec3 vChronoWorldPos;
        varying vec3 vChronoWorldNormal;
        ` + shader.vertexShader;

      shader.vertexShader = shader.vertexShader.replace(
        '#include <beginnormal_vertex>',
        `
        #include <beginnormal_vertex>
        vChronoWorldNormal = normalize(mat3(modelMatrix) * objectNormal);
        `
      );

      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        vChronoWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        `
      );

      shader.fragmentShader =
        `
        varying vec3 vChronoWorldPos;
        varying vec3 vChronoWorldNormal;
        ` + shader.fragmentShader;

      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
        #include <color_fragment>
        float chronoWallMask = 1.0 - smoothstep(0.35, 0.72, abs(vChronoWorldNormal.y));
        // Subtle floor-contact occlusion grounding vertical walls & pillars
        float chronoFloorAO = smoothstep(0.0, 0.85, max(0.0, vChronoWorldPos.y));
        float chronoUpperAO = 1.0 - smoothstep(5.4, 8.8, vChronoWorldPos.y) * 0.08;
        // Cool shadowed tint near base & cornice for museum gallery depth
        float chronoContact = mix(0.83, 1.0, chronoFloorAO) * chronoUpperAO;
        float chronoFactor = mix(1.0, chronoContact, chronoWallMask);
        vec3 chronoCoolShade = vec3(0.94, 0.96, 1.0);
        diffuseColor.rgb *= mix(chronoCoolShade * chronoFactor, vec3(1.0), chronoFloorAO * 0.65 + (1.0 - chronoWallMask) * 0.35);
        diffuseColor.rgb *= chronoFactor;
        `
      );

      if (isDarkSlate) {
        const grazingStrength = keyTag === 'obsidian' ? '0.135' : '0.075';
        const baseLift = keyTag === 'obsidian' ? 'vec3(0.016, 0.021, 0.032)' : 'vec3(0.009, 0.012, 0.019)';
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <emissivemap_fragment>',
          `
          #include <emissivemap_fragment>
          // Subtle grazing Fresnel / rim specular bounce so dark slate floors & basalt stay readable well below 0.86 bloom
          float chronoArchViewLen = max(length(vViewPosition), 0.0001);
          vec3 chronoArchViewDir = vViewPosition / chronoArchViewLen;
          vec3 chronoArchN = normalize(normal);
          float chronoArchNdotV = clamp(abs(dot(chronoArchN, chronoArchViewDir)), 0.0, 1.0);
          float chronoArchFresnel = pow(1.0 - chronoArchNdotV, 2.4);
          float chronoFloorUp = smoothstep(0.42, 0.85, vChronoWorldNormal.y);
          vec3 chronoRimTint = mix(vec3(0.56, 0.68, 0.86), vec3(0.68, 0.78, 0.96), chronoFloorUp);
          totalEmissiveRadiance += ${baseLift} + chronoRimTint * chronoArchFresnel * (${grazingStrength} + 0.045 * chronoFloorUp);
          `
        );
      }
    };
    return mat;
  }

  _createConcreteTextures() {
    const size = 512;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');

    const bumpCanvas = document.createElement('canvas');
    bumpCanvas.width = size;
    bumpCanvas.height = size;
    const bctx = bumpCanvas.getContext('2d');

    const rng = createRng(104729);

    ctx.fillStyle = '#ece9e2';
    ctx.fillRect(0, 0, size, size);
    bctx.fillStyle = '#909090';
    bctx.fillRect(0, 0, size, size);

    // Subtle formwork board tonal shifts (4 horizontal courses)
    for (let row = 0; row < 4; row++) {
      const y = row * 128;
      const v = 235 + Math.floor((rng() - 0.5) * 6);
      ctx.fillStyle = `rgb(${v},${v - 2},${v - 6})`;
      ctx.fillRect(0, y, size, 128);
      const bv = 142 + Math.floor((rng() - 0.5) * 10);
      bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bctx.fillRect(0, y, size, 128);
    }

    // Subtle poured concrete mottling
    for (let i = 0; i < 28; i++) {
      const x = rng() * size;
      const y = rng() * size;
      const rad = 26 + rng() * 64;
      const grad = ctx.createRadialGradient(x, y, 2, x, y, rad);
      const dark = rng() > 0.45;
      grad.addColorStop(0, dark ? 'rgba(175,172,166,0.065)' : 'rgba(255,254,250,0.06)');
      grad.addColorStop(1, 'rgba(236,233,226,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }

    // Fine mineral aggregate grain + micro-pitting in bump
    for (let i = 0; i < 11000; i++) {
      const x = rng() * size;
      const y = rng() * size;
      const r = 0.6 + rng() * 1.5;
      const isLight = rng() > 0.52;
      const shade = isLight ? 252 : 196;
      const alpha = 0.035 + rng() * 0.055;
      ctx.fillStyle = `rgba(${shade},${shade - 2},${shade - 5},${alpha.toFixed(3)})`;
      ctx.fillRect(x, y, r, r);

      if (i % 3 === 0) {
        const bShade = isLight ? 168 : 118;
        bctx.fillStyle = `rgba(${bShade},${bShade},${bShade},0.22)`;
        bctx.fillRect(x, y, r, r);
      }
    }

    // Crisp horizontal shuttering seams + top bevel highlight
    for (let y = 0; y < size; y += 128) {
      ctx.strokeStyle = 'rgba(138, 135, 128, 0.34)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, y + 0.75);
      ctx.lineTo(size, y + 0.75);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255, 255, 252, 0.38)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, y + 2.25);
      ctx.lineTo(size, y + 2.25);
      ctx.stroke();

      bctx.strokeStyle = '#3c3c3c';
      bctx.lineWidth = 2;
      bctx.beginPath();
      bctx.moveTo(0, y + 1);
      bctx.lineTo(size, y + 1);
      bctx.stroke();
    }

    // Staggered vertical formwork joints
    for (let row = 0; row < 4; row++) {
      const y0 = row * 128;
      const xOff = (row % 2) * 128;
      for (let x = xOff; x < size; x += 256) {
        ctx.strokeStyle = 'rgba(148, 145, 138, 0.24)';
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.moveTo(x + 0.5, y0);
        ctx.lineTo(x + 0.5, y0 + 128);
        ctx.stroke();

        bctx.strokeStyle = '#525252';
        bctx.lineWidth = 1.5;
        bctx.beginPath();
        bctx.moveTo(x + 0.5, y0);
        bctx.lineTo(x + 0.5, y0 + 128);
        bctx.stroke();
      }
    }

    // Architectural concrete tie-rod cone impressions (with inner shadow & bevel)
    for (let y = 64; y < size; y += 128) {
      for (let x = 64; x < size; x += 128) {
        ctx.fillStyle = 'rgba(128, 125, 118, 0.36)';
        ctx.beginPath();
        ctx.arc(x, y, 3.2, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = 'rgba(255, 255, 252, 0.32)';
        ctx.beginPath();
        ctx.arc(x + 0.8, y + 0.9, 2.2, 0.1 * Math.PI, 0.9 * Math.PI);
        ctx.stroke();

        bctx.fillStyle = '#2a2a2a';
        bctx.beginPath();
        bctx.arc(x, y, 3.4, 0, Math.PI * 2);
        bctx.fill();
      }
    }

    return {
      map: this._configureTexture(canvas, 1, 1, true),
      bumpMap: this._configureTexture(bumpCanvas, 1, 1, false),
    };
  }

  _createPanelTextures() {
    const size = 512;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');

    const bumpCanvas = document.createElement('canvas');
    bumpCanvas.width = size;
    bumpCanvas.height = size;
    const bctx = bumpCanvas.getContext('2d');

    const rng = createRng(224737);

    ctx.fillStyle = '#e0ddd6';
    ctx.fillRect(0, 0, size, size);
    bctx.fillStyle = '#929292';
    bctx.fillRect(0, 0, size, size);

    const step = 128;
    for (let py = 0; py < size; py += step) {
      for (let px = 0; px < size; px += step) {
        const delta = Math.floor((rng() - 0.5) * 9);
        const v = 223 + delta;
        ctx.fillStyle = `rgb(${v},${v - 1},${v - 4})`;
        ctx.fillRect(px + 2, py + 2, step - 4, step - 4);

        const bv = 148 + Math.floor((rng() - 0.5) * 14);
        bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
        bctx.fillRect(px + 2, py + 2, step - 4, step - 4);
      }
    }

    // Fine brushed formwork streaks & aggregate speckle
    for (let i = 0; i < 9000; i++) {
      const x = rng() * size;
      const y = rng() * size;
      const s = 0.7 + rng() * 1.4;
      const dark = rng() > 0.46;
      ctx.fillStyle = dark ? 'rgba(116,114,108,0.065)' : 'rgba(255,255,255,0.075)';
      ctx.fillRect(x, y, s, s);
      if (i % 3 === 0) {
        bctx.fillStyle = dark ? 'rgba(110,110,110,0.22)' : 'rgba(176,176,176,0.20)';
        bctx.fillRect(x, y, s, s);
      }
    }

    // Crisp recessed precast panel seams + beveled highlight edge
    for (let i = 0; i < size; i += step) {
      ctx.strokeStyle = 'rgba(112, 110, 104, 0.44)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(i + 1, 0);
      ctx.lineTo(i + 1, size);
      ctx.moveTo(0, i + 1);
      ctx.lineTo(size, i + 1);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255, 255, 252, 0.36)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(i + 2.8, 0);
      ctx.lineTo(i + 2.8, size);
      ctx.moveTo(0, i + 2.8);
      ctx.lineTo(size, i + 2.8);
      ctx.stroke();

      bctx.strokeStyle = '#2d2d2d';
      bctx.lineWidth = 2.6;
      bctx.beginPath();
      bctx.moveTo(i + 1, 0);
      bctx.lineTo(i + 1, size);
      bctx.moveTo(0, i + 1);
      bctx.lineTo(size, i + 1);
      bctx.stroke();
    }

    // Corner anchor dimples on precast slabs
    for (let py = 0; py < size; py += step) {
      for (let px = 0; px < size; px += step) {
        const offsets = [
          [22, 22],
          [step - 22, 22],
          [22, step - 22],
          [step - 22, step - 22],
        ];
        for (let k = 0; k < offsets.length; k++) {
          const cx = px + offsets[k][0];
          const cy = py + offsets[k][1];
          ctx.fillStyle = 'rgba(118, 116, 110, 0.28)';
          ctx.beginPath();
          ctx.arc(cx, cy, 2.2, 0, Math.PI * 2);
          ctx.fill();

          bctx.fillStyle = '#383838';
          bctx.beginPath();
          bctx.arc(cx, cy, 2.4, 0, Math.PI * 2);
          bctx.fill();
        }
      }
    }

    return {
      map: this._configureTexture(canvas, 1, 1, true),
      bumpMap: this._configureTexture(bumpCanvas, 1, 1, false),
    };
  }

  _createMarbleTextures() {
    const size = 512;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');

    const bumpCanvas = document.createElement('canvas');
    bumpCanvas.width = size;
    bumpCanvas.height = size;
    const bctx = bumpCanvas.getContext('2d');

    const roughCanvas = document.createElement('canvas');
    roughCanvas.width = size;
    roughCanvas.height = size;
    const rctx = roughCanvas.getContext('2d');

    const rng = createRng(350377);

    // Calmer honed gallery marble base (never blows out bloom under bright sun)
    ctx.fillStyle = '#ece9e2';
    ctx.fillRect(0, 0, size, size);
    bctx.fillStyle = '#9c9c9c';
    bctx.fillRect(0, 0, size, size);
    rctx.fillStyle = '#787878'; // honed satin stone
    rctx.fillRect(0, 0, size, size);

    // Subtle per-slab tonal variation across rectified 2x2 gallery slabs
    const slab = 256;
    for (let sy = 0; sy < size; sy += slab) {
      for (let sx = 0; sx < size; sx += slab) {
        const d = Math.floor((rng() - 0.5) * 6);
        const v = 236 + d;
        ctx.fillStyle = `rgb(${v},${v - 2},${v - 6})`;
        ctx.fillRect(sx, sy, slab, slab);
        const rv = 114 + Math.floor((rng() - 0.5) * 16);
        rctx.fillStyle = `rgb(${rv},${rv},${rv})`;
        rctx.fillRect(sx, sy, slab, slab);
      }
    }

    // Soft mineral clouds
    for (let i = 0; i < 46; i++) {
      const x = rng() * size;
      const y = rng() * size;
      const rad = 38 + rng() * 96;
      const grad = ctx.createRadialGradient(x, y, 2, x, y, rad);
      grad.addColorStop(0, 'rgba(198, 196, 192, 0.11)');
      grad.addColorStop(1, 'rgba(236, 233, 226, 0.0)');
      ctx.fillStyle = grad;
      ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }

    // Delicate alabaster & cool-slate marble veins (tile-wrapped cleanly)
    for (let v = 0; v < 18; v++) {
      const x0 = rng() * size;
      const y0 = rng() * size;
      const angle0 = (rng() * 0.65 - 0.32) + (v % 2 === 0 ? 0.52 : -0.44);
      const steps = 38 + Math.floor(rng() * 34);
      const alpha = 0.08 + rng() * 0.11;
      const width = 0.65 + rng() * 1.65;
      const stepAngles = new Array(steps);
      for (let s = 0; s < steps; s++) {
        stepAngles[s] = (rng() - 0.5) * 0.26;
      }

      ctx.strokeStyle = `rgba(164, 166, 170, ${alpha.toFixed(3)})`;
      ctx.lineWidth = width;
      rctx.strokeStyle = 'rgba(155, 155, 155, 0.22)';
      rctx.lineWidth = width + 0.6;

      for (let ox = -size; ox <= size; ox += size) {
        for (let oy = -size; oy <= size; oy += size) {
          let cx = x0;
          let cy = y0;
          let ca = angle0;
          ctx.beginPath();
          ctx.moveTo(cx + ox, cy + oy);
          rctx.beginPath();
          rctx.moveTo(cx + ox, cy + oy);
          for (let s = 0; s < steps; s++) {
            ca += stepAngles[s];
            cx += Math.cos(ca) * 9;
            cy += Math.sin(ca) * 9;
            ctx.lineTo(cx + ox, cy + oy);
            rctx.lineTo(cx + ox, cy + oy);
          }
          ctx.stroke();
          rctx.stroke();
        }
      }
    }

    // Rectified museum marble slab joint lines (2x2 large slabs + dark recessed grout)
    for (let i = 0; i < size; i += slab) {
      ctx.strokeStyle = 'rgba(130, 128, 124, 0.42)';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(i + 1, 0);
      ctx.lineTo(i + 1, size);
      ctx.moveTo(0, i + 1);
      ctx.lineTo(size, i + 1);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(252, 250, 246, 0.45)';
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.moveTo(i + 2.6, 0);
      ctx.lineTo(i + 2.6, size);
      ctx.moveTo(0, i + 2.6);
      ctx.lineTo(size, i + 2.6);
      ctx.stroke();

      bctx.strokeStyle = '#303030';
      bctx.lineWidth = 2.4;
      bctx.beginPath();
      bctx.moveTo(i + 1, 0);
      bctx.lineTo(i + 1, size);
      bctx.moveTo(0, i + 1);
      bctx.lineTo(size, i + 1);
      bctx.stroke();

      // Matte grout lines in roughness map
      rctx.strokeStyle = '#e0e0e0';
      rctx.lineWidth = 3.0;
      rctx.beginPath();
      rctx.moveTo(i + 1, 0);
      rctx.lineTo(i + 1, size);
      rctx.moveTo(0, i + 1);
      rctx.lineTo(size, i + 1);
      rctx.stroke();
    }

    return {
      map: this._configureTexture(canvas, 1, 1, true),
      bumpMap: this._configureTexture(bumpCanvas, 1, 1, false),
      roughnessMap: this._configureTexture(roughCanvas, 1, 1, false),
    };
  }

  _createBasaltTextures() {
    const size = 512;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');

    const bumpCanvas = document.createElement('canvas');
    bumpCanvas.width = size;
    bumpCanvas.height = size;
    const bctx = bumpCanvas.getContext('2d');

    const rng = createRng(481516);

    // High-value neutral base so multiplication with 0x1e2128 yields crisp matte basalt
    ctx.fillStyle = '#dde0e6';
    ctx.fillRect(0, 0, size, size);
    bctx.fillStyle = '#8c8c8c';
    bctx.fillRect(0, 0, size, size);

    // Architectural stacked basalt coursing blocks
    const rowH = 64;
    for (let row = 0; row < 8; row++) {
      const y = row * rowH;
      const offset = (row % 2) * 128;
      for (let col = -1; col < 3; col++) {
        const x = col * 256 + offset;
        const shade = 212 + Math.floor((rng() - 0.5) * 26);
        ctx.fillStyle = `rgb(${shade},${shade + 2},${shade + 6})`;
        ctx.fillRect(x + 2, y + 2, 252, rowH - 4);
        const bv = 136 + Math.floor((rng() - 0.5) * 24);
        bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
        bctx.fillRect(x + 2, y + 2, 252, rowH - 4);
      }
    }

    // Volcanic mineral grain & chiseled striations
    for (let i = 0; i < 9500; i++) {
      const x = rng() * size;
      const y = rng() * size;
      const w = 1.0 + rng() * 2.4;
      const h = 0.7 + rng() * 1.4;
      const light = rng() > 0.52;
      ctx.fillStyle = light ? 'rgba(255,255,255,0.08)' : 'rgba(90,96,112,0.11)';
      ctx.fillRect(x, y, w, h);
      if (i % 3 === 0) {
        bctx.fillStyle = light ? 'rgba(182,182,182,0.22)' : 'rgba(92,92,92,0.24)';
        bctx.fillRect(x, y, w, h);
      }
    }

    // Deep beveled horizontal & staggered vertical basalt joints
    for (let row = 0; row < 8; row++) {
      const y = row * rowH;
      ctx.strokeStyle = 'rgba(72, 78, 92, 0.58)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(0, y + 1);
      ctx.lineTo(size, y + 1);
      ctx.stroke();

      bctx.strokeStyle = '#222222';
      bctx.lineWidth = 2.6;
      bctx.beginPath();
      bctx.moveTo(0, y + 1);
      bctx.lineTo(size, y + 1);
      bctx.stroke();

      const offset = (row % 2) * 128;
      for (let x = offset; x < size; x += 256) {
        ctx.strokeStyle = 'rgba(84, 90, 106, 0.45)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(x + 1, y);
        ctx.lineTo(x + 1, y + rowH);
        ctx.stroke();

        bctx.strokeStyle = '#303030';
        bctx.lineWidth = 2.0;
        bctx.beginPath();
        bctx.moveTo(x + 1, y);
        bctx.lineTo(x + 1, y + rowH);
        bctx.stroke();
      }
    }

    return {
      map: this._configureTexture(canvas, 1, 1, true),
      bumpMap: this._configureTexture(bumpCanvas, 1, 1, false),
    };
  }

  _createObsidianFloorTextures() {
    const size = 512;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');

    const bumpCanvas = document.createElement('canvas');
    bumpCanvas.width = size;
    bumpCanvas.height = size;
    const bctx = bumpCanvas.getContext('2d');

    const roughCanvas = document.createElement('canvas');
    roughCanvas.width = size;
    roughCanvas.height = size;
    const rctx = roughCanvas.getContext('2d');

    const rng = createRng(739123);

    // High-value cool-slate canvas so color 0x262c38 renders as rich brushed charcoal-basalt slate
    ctx.fillStyle = '#e0e4ec';
    ctx.fillRect(0, 0, size, size);
    bctx.fillStyle = '#969696';
    bctx.fillRect(0, 0, size, size);
    rctx.fillStyle = '#848484'; // calibrated satin-matte slate sheen
    rctx.fillRect(0, 0, size, size);

    const tile = 128;
    for (let ty = 0; ty < size; ty += tile) {
      for (let tx = 0; tx < size; tx += tile) {
        const v = 224 + Math.floor((rng() - 0.5) * 20);
        ctx.fillStyle = `rgb(${v - 2},${v + 1},${v + 7})`;
        ctx.fillRect(tx + 2, ty + 2, tile - 4, tile - 4);
        const bv = 148 + Math.floor((rng() - 0.5) * 14);
        bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
        bctx.fillRect(tx + 2, ty + 2, tile - 4, tile - 4);
        const rv = 128 + Math.floor((rng() - 0.5) * 24);
        rctx.fillStyle = `rgb(${rv},${rv},${rv})`;
        rctx.fillRect(tx + 2, ty + 2, tile - 4, tile - 4);
      }
    }

    // Crisp brushed slate grain & directional mineral striations
    for (let i = 0; i < 9200; i++) {
      const x = rng() * size;
      const y = rng() * size;
      const horiz = i % 5 !== 0;
      const w = horiz ? 2.2 + rng() * 6.5 : 0.9 + rng() * 1.6;
      const h = horiz ? 0.8 + rng() * 1.3 : 2.0 + rng() * 4.8;
      const light = rng() > 0.46;
      ctx.fillStyle = light ? 'rgba(255, 255, 255, 0.075)' : 'rgba(98, 108, 126, 0.085)';
      ctx.fillRect(x, y, w, h);

      if (i % 3 === 0) {
        bctx.fillStyle = light ? 'rgba(176, 176, 176, 0.22)' : 'rgba(104, 104, 104, 0.22)';
        bctx.fillRect(x, y, w, h);
      }
      if (i % 4 === 0) {
        rctx.fillStyle = light ? 'rgba(108, 108, 108, 0.16)' : 'rgba(164, 164, 164, 0.16)';
        rctx.fillRect(x, y, w, h);
      }
    }

    // Soft mineral luster clouds across slabs for spatial readability
    for (let i = 0; i < 28; i++) {
      const x = rng() * size;
      const y = rng() * size;
      const rad = 30 + rng() * 70;
      const grad = ctx.createRadialGradient(x, y, 2, x, y, rad);
      grad.addColorStop(0, 'rgba(244, 248, 255, 0.085)');
      grad.addColorStop(1, 'rgba(224, 228, 236, 0.0)');
      ctx.fillStyle = grad;
      ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }

    // Secondary architectural sub-joints (cool slate hairline joints at 64px intervals)
    const subTile = 64;
    for (let i = subTile; i < size; i += tile) {
      ctx.strokeStyle = 'rgba(136, 148, 168, 0.42)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(i + 0.5, 0);
      ctx.lineTo(i + 0.5, size);
      ctx.moveTo(0, i + 0.5);
      ctx.lineTo(size, i + 0.5);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(232, 240, 252, 0.22)';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(i + 1.8, 0);
      ctx.lineTo(i + 1.8, size);
      ctx.moveTo(0, i + 1.8);
      ctx.lineTo(size, i + 1.8);
      ctx.stroke();

      bctx.strokeStyle = '#585858';
      bctx.lineWidth = 1.4;
      bctx.beginPath();
      bctx.moveTo(i + 0.5, 0);
      bctx.lineTo(i + 0.5, size);
      bctx.moveTo(0, i + 0.5);
      bctx.lineTo(size, i + 0.5);
      bctx.stroke();

      rctx.strokeStyle = '#bcbcbc';
      rctx.lineWidth = 1.8;
      rctx.beginPath();
      rctx.moveTo(i + 0.5, 0);
      rctx.lineTo(i + 0.5, size);
      rctx.moveTo(0, i + 0.5);
      rctx.lineTo(size, i + 0.5);
      rctx.stroke();
    }

    // Primary architectural tile grid seams (recessed groove + warm brass-slate inlay + cool slate edge bevel)
    for (let i = 0; i < size; i += tile) {
      ctx.strokeStyle = 'rgba(84, 92, 108, 0.55)';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(i + 1.0, 0);
      ctx.lineTo(i + 1.0, size);
      ctx.moveTo(0, i + 1.0);
      ctx.lineTo(size, i + 1.0);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(246, 212, 140, 0.42)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(i + 1.2, 0);
      ctx.lineTo(i + 1.2, size);
      ctx.moveTo(0, i + 1.2);
      ctx.lineTo(size, i + 1.2);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(226, 236, 250, 0.34)';
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.moveTo(i + 3.0, 0);
      ctx.lineTo(i + 3.0, size);
      ctx.moveTo(0, i + 3.0);
      ctx.lineTo(size, i + 3.0);
      ctx.stroke();

      bctx.strokeStyle = '#242424';
      bctx.lineWidth = 2.6;
      bctx.beginPath();
      bctx.moveTo(i + 1.0, 0);
      bctx.lineTo(i + 1.0, size);
      bctx.moveTo(0, i + 1.0);
      bctx.lineTo(size, i + 1.0);
      bctx.stroke();

      rctx.strokeStyle = '#dcdcdc';
      rctx.lineWidth = 3.0;
      rctx.beginPath();
      rctx.moveTo(i + 1.0, 0);
      rctx.lineTo(i + 1.0, size);
      rctx.moveTo(0, i + 1.0);
      rctx.lineTo(size, i + 1.0);
      rctx.stroke();
    }

    return {
      map: this._configureTexture(canvas, 1, 1, true),
      bumpMap: this._configureTexture(bumpCanvas, 1, 1, false),
      roughnessMap: this._configureTexture(roughCanvas, 1, 1, false),
    };
  }

  _createMonolithTextures() {
    const size = 512;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');

    const bumpCanvas = document.createElement('canvas');
    bumpCanvas.width = size;
    bumpCanvas.height = size;
    const bctx = bumpCanvas.getContext('2d');

    const rng = createRng(912347);

    // Stark high-contrast cool industrial grey-white panels (calm below bloom threshold)
    ctx.fillStyle = '#eef0f4';
    ctx.fillRect(0, 0, size, size);
    bctx.fillStyle = '#949494';
    bctx.fillRect(0, 0, size, size);

    const step = 256;
    for (let py = 0; py < size; py += step) {
      for (let px = 0; px < size; px += step) {
        const v = 236 + Math.floor((rng() - 0.5) * 8);
        ctx.fillStyle = `rgb(${v - 2},${v},${v + 4})`;
        ctx.fillRect(px + 2, py + 2, step - 4, step - 4);
      }
    }

    // Subtle brushed steel/concrete micro-grain
    for (let i = 0; i < 6500; i++) {
      const x = rng() * size;
      const y = rng() * size;
      const w = 1.5 + rng() * 4.0;
      const dark = rng() > 0.48;
      ctx.fillStyle = dark ? 'rgba(128,136,148,0.055)' : 'rgba(255,255,255,0.065)';
      ctx.fillRect(x, y, w, 0.9);
      if (i % 4 === 0) {
        bctx.fillStyle = dark ? 'rgba(116,116,116,0.20)' : 'rgba(176,176,176,0.18)';
        bctx.fillRect(x, y, w, 1.0);
      }
    }

    // Bold stark monolith reveal grooves
    for (let i = 0; i < size; i += step) {
      ctx.strokeStyle = 'rgba(72, 78, 90, 0.52)';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(i + 1.2, 0);
      ctx.lineTo(i + 1.2, size);
      ctx.moveTo(0, i + 1.2);
      ctx.lineTo(size, i + 1.2);
      ctx.stroke();

      bctx.strokeStyle = '#242424';
      bctx.lineWidth = 3.0;
      bctx.beginPath();
      bctx.moveTo(i + 1.2, 0);
      bctx.lineTo(i + 1.2, size);
      bctx.moveTo(0, i + 1.2);
      bctx.lineTo(size, i + 1.2);
      bctx.stroke();
    }

    // Center recessed technical seam
    ctx.strokeStyle = 'rgba(104, 112, 124, 0.28)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(128, 0);
    ctx.lineTo(128, size);
    ctx.moveTo(384, 0);
    ctx.lineTo(384, size);
    ctx.stroke();

    return {
      map: this._configureTexture(canvas, 1, 1, true),
      bumpMap: this._configureTexture(bumpCanvas, 1, 1, false),
    };
  }

  createCrystalMaterial(opts = {}) {
    const color = opts.color !== undefined ? opts.color : 0xd60b2c;
    const emissive = opts.emissive !== undefined ? opts.emissive : 0x4a0010;
    const emissiveIntensity = opts.emissiveIntensity !== undefined ? opts.emissiveIntensity : 0.24;
    const roughness = opts.roughness !== undefined ? opts.roughness : 0.08;
    const metalness = opts.metalness !== undefined ? opts.metalness : 0.14;
    const rimColor = opts.rimColor !== undefined ? opts.rimColor : PALETTE.crimsonCore;
    const rimPower = opts.rimPower !== undefined ? opts.rimPower : 2.65;
    const transparent = Boolean(opts.transparent);
    const opacity = opts.opacity !== undefined ? opts.opacity : 1.0;

    const uniforms = {
      uTime: { value: this._time },
      uDamageFlash: { value: 0 },
      uTelegraph: { value: 0 },
      uRimColor: { value: new THREE.Color(rimColor) },
      uRimPower: { value: rimPower },
    };

    const mat = new THREE.MeshPhysicalMaterial({
      color,
      emissive,
      emissiveIntensity,
      roughness,
      metalness,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      reflectivity: 1.0,
      flatShading: true,
      transparent,
      opacity,
    });

    mat.userData.chronoUniforms = uniforms;
    mat.customProgramCacheKey = () => 'chronoglass-crystal-v2';

    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = uniforms.uTime;
      shader.uniforms.uDamageFlash = uniforms.uDamageFlash;
      shader.uniforms.uTelegraph = uniforms.uTelegraph;
      shader.uniforms.uRimColor = uniforms.uRimColor;
      shader.uniforms.uRimPower = uniforms.uRimPower;

      shader.vertexShader =
        `
        varying vec3 vChronoLocalPos;
        ` + shader.vertexShader;

      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        vChronoLocalPos = position;
        `
      );

      shader.fragmentShader =
        `
        uniform float uTime;
        uniform float uDamageFlash;
        uniform float uTelegraph;
        uniform vec3 uRimColor;
        uniform float uRimPower;
        varying vec3 vChronoLocalPos;
        ` + shader.fragmentShader;

      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
        #include <color_fragment>
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0), clamp(uDamageFlash, 0.0, 1.0) * 0.9);
        `
      );

      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `
        #include <emissivemap_fragment>
        float chronoViewLen = max(length(vViewPosition), 0.0001);
        vec3 chronoViewDir = vViewPosition / chronoViewLen;
        vec3 chronoN = normalize(normal);
        float chronoNdotV = clamp(abs(dot(chronoN, chronoViewDir)), 0.0, 1.0);
        float chronoFresnel = pow(1.0 - chronoNdotV, uRimPower);

        // Internal crystalline facet refraction glint (stays crisp below bloom on flat faces)
        float chronoFacet = 0.5 + 0.5 * sin(
          chronoN.x * 11.0 + chronoN.y * 15.0 + chronoN.z * 7.0 + uTime * 2.0
        );
        float chronoGlint = pow(chronoFacet, 6.0) * (0.22 + 0.78 * chronoFresnel);

        // Bright internal crystal core vein shimmer running through facets
        float chronoVeinWave = abs(sin(
          vChronoLocalPos.y * 16.0 - vChronoLocalPos.x * 11.0 + vChronoLocalPos.z * 9.0 - uTime * 2.4
        ));
        float chronoVein = pow(1.0 - chronoVeinWave, 10.0) * (0.45 + 0.55 * chronoFresnel);

        // Sharp white grazing specular crystal edge flash
        float chronoSpecEdge = pow(chronoFresnel, 2.2) * 0.52;

        // Keep base non-rim radiance below bloom threshold (0.86) so silhouettes stay razor sharp
        totalEmissiveRadiance += uRimColor * (chronoFresnel * 0.72 + chronoGlint * 0.34);
        totalEmissiveRadiance += vec3(1.0, 0.34, 0.42) * chronoVein * 0.58;
        totalEmissiveRadiance += vec3(1.0, 0.88, 0.92) * chronoSpecEdge;

        // Firing telegraph: intense fiery amber-crimson edge & core pulse
        float chronoTel = clamp(uTelegraph, 0.0, 1.0);
        if (chronoTel > 0.001) {
          float chronoPulse = 0.65 + 0.35 * sin(uTime * 34.0);
          vec3 chronoAmberCrimson = mix(vec3(1.0, 0.14, 0.22), vec3(1.0, 0.68, 0.10), chronoPulse);
          totalEmissiveRadiance += chronoAmberCrimson * chronoTel * (0.65 + 1.25 * chronoFresnel + 0.45 * chronoPulse);
        }

        // Crisp white hit flash
        float chronoFlash = clamp(uDamageFlash, 0.0, 1.0);
        totalEmissiveRadiance += vec3(2.8, 2.8, 2.95) * chronoFlash;
        `
      );
    };

    this._animatedUniforms.push(uniforms);
    return this._trackMaterial(mat);
  }

  setCrystalState(mat, flash = 0, telegraph = 0) {
    if (!mat || !mat.userData || !mat.userData.chronoUniforms) return;
    const u = mat.userData.chronoUniforms;
    u.uDamageFlash.value = Number.isFinite(flash) ? Math.max(0, Math.min(1, flash)) : 0;
    u.uTelegraph.value = Number.isFinite(telegraph) ? Math.max(0, Math.min(1, telegraph)) : 0;
  }

  createShieldMaterial(color = PALETTE.shieldBlue) {
    const uniforms = {
      uTime: { value: this._time },
      uDamageFlash: { value: 0 },
      uTelegraph: { value: 0 },
      uRimColor: { value: new THREE.Color(PALETTE.cyan) },
    };

    const mat = new THREE.MeshPhysicalMaterial({
      color,
      emissive: color,
      emissiveIntensity: 0.28,
      roughness: 0.09,
      metalness: 0.12,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      flatShading: true,
      transparent: true,
      opacity: 0.56,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    mat.userData.chronoUniforms = uniforms;
    mat.customProgramCacheKey = () => 'chronoglass-shield-v2';

    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = uniforms.uTime;
      shader.uniforms.uDamageFlash = uniforms.uDamageFlash;
      shader.uniforms.uRimColor = uniforms.uRimColor;

      shader.fragmentShader =
        `
        uniform float uTime;
        uniform float uDamageFlash;
        uniform vec3 uRimColor;
        ` + shader.fragmentShader;

      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `
        #include <emissivemap_fragment>
        float shieldViewLen = max(length(vViewPosition), 0.0001);
        vec3 shieldViewDir = vViewPosition / shieldViewLen;
        vec3 shieldN = normalize(normal);
        float shieldFresnel = pow(1.0 - clamp(abs(dot(shieldN, shieldViewDir)), 0.0, 1.0), 2.1);
        float shieldWave = 0.5 + 0.5 * sin(vViewPosition.y * 16.0 - uTime * 4.2);
        totalEmissiveRadiance += uRimColor * (shieldFresnel * 1.15 + shieldWave * 0.18);
        totalEmissiveRadiance += vec3(2.2) * clamp(uDamageFlash, 0.0, 1.0);
        `
      );
    };

    this._animatedUniforms.push(uniforms);
    return this._trackMaterial(mat);
  }

  createObsidianWeaponMaterial(accentColor = PALETTE.gold) {
    return this._trackMaterial(
      new THREE.MeshStandardMaterial({
        color: PALETTE.obsidian,
        roughness: 0.24,
        metalness: 0.78,
        emissive: accentColor,
        emissiveIntensity: 0.03,
        flatShading: true,
      })
    );
  }

  createAmmoStripMaterial(color = PALETTE.cyan) {
    return this._trackMaterial(
      new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 1.35,
        roughness: 0.16,
        metalness: 0.12,
        toneMapped: false,
      })
    );
  }

  update(realDt, gameDt, _timeScale = 1.0) {
    const dt = (realDt || 0) * 0.3 + (gameDt || 0) * 0.7;
    this._time += dt;
    for (let i = 0; i < this._animatedUniforms.length; i++) {
      this._animatedUniforms[i].uTime.value = this._time;
    }
  }

  dispose() {
    for (let i = 0; i < this._materials.length; i++) {
      this._materials[i].dispose();
    }
    for (let i = 0; i < this._textures.length; i++) {
      this._textures[i].dispose();
    }
    this._materials.length = 0;
    this._textures.length = 0;
    this._animatedUniforms.length = 0;
  }
}
