import * as THREE from 'three';
import { PALETTE } from '../config.js';
import { ARENA_BLUEPRINTS } from './ArenaBlueprints.js';

const FALLBACK_COLORS = {
  alabaster: { color: 0xeae7e0, roughness: 0.84, metalness: 0.02 },
  concrete: { color: 0xe2dfd8, roughness: 0.88, metalness: 0.04 },
  marble: { color: 0xeae7e0, roughness: 0.52, metalness: 0.06 },
  dark: { color: 0x2a2d34, roughness: 0.46, metalness: 0.36 },
  titanium: { color: 0x626a78, roughness: 0.30, metalness: 0.88 },
  glass: { color: PALETTE.shieldBlue, roughness: 0.1, metalness: 0.1, transparent: true, opacity: 0.32 },
  diffuser: { color: 0xf4f0e8, emissive: 0xfff5e4, emissiveIntensity: 0.5, roughness: 0.35, metalness: 0, transparent: true, opacity: 0.7 },
  gold: { color: PALETTE.gold, roughness: 0.25, metalness: 0.82, emissive: PALETTE.gold, emissiveIntensity: 0.32 },
  cyan: { color: PALETTE.cyan, roughness: 0.2, metalness: 0.1, emissive: PALETTE.cyan, emissiveIntensity: 1.35 },
  crimson: { color: PALETTE.crimson, roughness: 0.2, metalness: 0.1, emissive: PALETTE.crimson, emissiveIntensity: 1.2 },
  basalt: { color: 0x242934, roughness: 0.78, metalness: 0.08 },
  obsidian: { color: 0x262c38, roughness: 0.45, metalness: 0.08 },
  monolith: { color: 0xd8dce4, roughness: 0.80, metalness: 0.06 },
  conduit: { color: 0x420612, roughness: 0.18, metalness: 0.28, emissive: PALETTE.crimson, emissiveIntensity: 1.12 },
  edgeStripGold: { color: 0xffcf70, roughness: 0.22, metalness: 0.42, emissive: 0xffb84d, emissiveIntensity: 0.68 },
  edgeStripCrimsonAmber: { color: 0xff4e2a, roughness: 0.20, metalness: 0.36, emissive: 0xff381e, emissiveIntensity: 0.74 },
};

export class LevelManager {
  constructor(scene, physics, materials, rendererManager) {
    this.scene = scene;
    this.physics = physics;
    this.materials = materials;
    this.rendererManager = rendererManager;

    this.unitBoxGeo = new THREE.BoxGeometry(1, 1, 1);
    this._anchorOuterGeo = new THREE.TorusGeometry(0.58, 0.055, 6, 8);
    this._anchorInnerGeo = new THREE.TorusGeometry(0.40, 0.036, 6, 8);
    this._anchorCoreGeo = new THREE.OctahedronGeometry(0.14, 0);

    this.levelGroup = new THREE.Group();
    this.levelGroup.name = 'ArenaLevelGroup';
    if (this.scene) {
      this.scene.add(this.levelGroup);
    }

    this._fallbackMats = new Map();
    this._grappleAnchors = [];
    this.currentBlueprint = null;
  }

  _resolveMaterial(matName) {
    const key = matName || 'concrete';
    if (this.materials) {
      const aliasMap = {
        alabaster: this.materials.wallAlabaster,
        concrete: this.materials.wallConcrete,
        marble: this.materials.floorMarble,
        dark: this.materials.darkTrim,
        titanium: this.materials.brushedTitanium,
        glass: this.materials.glassSkylight,
        diffuser: this.materials.skylightDiffuser,
        gold: this.materials.accentGold,
        cyan: this.materials.accentCyan,
        crimson: this.materials.accentCrimson,
        basalt: this.materials.wallBasalt,
        obsidian: this.materials.floorObsidian,
        monolith: this.materials.wallMonolith,
        conduit: this.materials.conduitCrimson,
        edgeStripGold: this.materials.edgeStripGold,
        edgeStripCrimsonAmber: this.materials.edgeStripCrimsonAmber,
      };
      if (aliasMap[key]) return aliasMap[key];

      if (typeof this.materials.getArenaMaterial === 'function') {
        const m = this.materials.getArenaMaterial(key);
        if (m) return m;
      }
      if (typeof this.materials.getMaterial === 'function') {
        const m = this.materials.getMaterial(key);
        if (m) return m;
      }
      if (typeof this.materials.get === 'function') {
        const m = this.materials.get(key);
        if (m) return m;
      }
      if (this.materials.arena && this.materials.arena[key]) {
        return this.materials.arena[key];
      }
      if (this.materials[key]) {
        return this.materials[key];
      }
    }

    let fb = this._fallbackMats.get(key);
    if (!fb) {
      const spec = FALLBACK_COLORS[key] || FALLBACK_COLORS.concrete;
      fb = new THREE.MeshStandardMaterial(spec);
      this._fallbackMats.set(key, fb);
    }
    return fb;
  }

  _addStaticMesh(cx, cy, cz, sx, sy, sz, matName, castShadow = true, receiveShadow = true) {
    const mat = this._resolveMaterial(matName);
    const mesh = new THREE.Mesh(this.unitBoxGeo, mat);
    mesh.position.set(cx, cy, cz);
    mesh.scale.set(sx, sy, sz);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = receiveShadow;
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    this.levelGroup.add(mesh);
    return mesh;
  }

  _buildGrappleAnchors(bp) {
    this._grappleAnchors.length = 0;
    if (!bp || !Array.isArray(bp.grappleAnchors) || bp.grappleAnchors.length === 0) return;

    const cyanMat = this._resolveMaterial('cyan');
    const goldMat = this._resolveMaterial('gold');

    for (let i = 0; i < bp.grappleAnchors.length; i++) {
      const a = bp.grappleAnchors[i];
      const x = Array.isArray(a) ? a[0] : (a && a.x) || 0;
      const y = Array.isArray(a) ? a[1] : (a && a.y) || 0;
      const z = Array.isArray(a) ? a[2] : (a && a.z) || 0;

      this._grappleAnchors.push({ x, y, z });

      const group = new THREE.Group();
      group.position.set(x, y, z);

      // Dual crossed cyan octagonal rings so anchor reads sharply from any angle
      const ringA = new THREE.Mesh(this._anchorOuterGeo, cyanMat);
      ringA.rotation.y = Math.PI * 0.25;
      ringA.castShadow = false;
      ringA.receiveShadow = false;

      const ringB = new THREE.Mesh(this._anchorOuterGeo, cyanMat);
      ringB.rotation.y = -Math.PI * 0.25;
      ringB.castShadow = false;
      ringB.receiveShadow = false;

      // Tilted gold inner octagonal ring
      const innerRing = new THREE.Mesh(this._anchorInnerGeo, goldMat);
      innerRing.rotation.x = Math.PI * 0.5;
      innerRing.castShadow = false;
      innerRing.receiveShadow = false;

      // Glowing cyan crystal center node
      const core = new THREE.Mesh(this._anchorCoreGeo, cyanMat);
      core.castShadow = false;
      core.receiveShadow = false;

      group.add(ringA, ringB, innerRing, core);
      group.matrixAutoUpdate = false;
      group.updateMatrix();
      this.levelGroup.add(group);
    }
  }

  getGrappleAnchors() {
    return this._grappleAnchors;
  }

  _buildArchitecturalDetails(bp) {
    if (!bp || !bp.blocks || bp.blocks.length === 0) return;

    // Detect biome palette so baseboard/trim materials contrast crisply on dark basalt & stark monolith
    let isObsidianBiome = bp.act === 2;
    let isMonolithBiome = bp.act === 3;
    if (!isObsidianBiome && !isMonolithBiome) {
      for (let i = 0; i < bp.blocks.length; i++) {
        const m = bp.blocks[i].mat;
        if (m === 'basalt' || m === 'obsidian') {
          isObsidianBiome = true;
          break;
        }
        if (m === 'monolith' || m === 'conduit') {
          isMonolithBiome = true;
          break;
        }
      }
    }

    const trimMat = isObsidianBiome ? 'titanium' : 'dark';
    const bandMat = isObsidianBiome ? 'gold' : isMonolithBiome ? 'conduit' : 'titanium';
    const fasciaMat = isObsidianBiome ? 'basalt' : isMonolithBiome ? 'monolith' : 'concrete';
    const mullionMat = isObsidianBiome ? 'titanium' : 'dark';
    const pylonCapMat = isMonolithBiome ? 'conduit' : 'gold';
    const edgeStripMat = isObsidianBiome ? 'edgeStripGold' : isMonolithBiome ? 'edgeStripCrimsonAmber' : null;

    // 1. Analyze floor bounds & perimeter wall height without altering physics colliders
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    let perimeterHeight = 0;

    for (let i = 0; i < bp.blocks.length; i++) {
      const b = bp.blocks[i];
      if (b.collider === false) continue;
      const [cx, cy, cz] = b.pos;
      const [sx, sy, sz] = b.size;
      const bottomY = cy - sy * 0.5;
      const topY = cy + sy * 0.5;

      // Primary ground floor slab establishes interior bounds
      if (bottomY <= -0.4 && topY <= 0.1 && sx >= 14 && sz >= 14) {
        minX = Math.min(minX, cx - sx * 0.5);
        maxX = Math.max(maxX, cx + sx * 0.5);
        minZ = Math.min(minZ, cz - sz * 0.5);
        maxZ = Math.max(maxZ, cz + sz * 0.5);
      }

      // Perimeter wall height detection (thin long walls)
      if (bottomY <= 0.1 && topY >= 2.5 && ((sx >= 14 && sz <= 1.5) || (sz >= 14 && sx <= 1.5))) {
        perimeterHeight = Math.max(perimeterHeight, topY);
      }
    }

    // 2. Procedurally add non-colliding architectural baseboards, plinth collars, capital trim & nosing
    for (let i = 0; i < bp.blocks.length; i++) {
      const b = bp.blocks[i];
      if (b.collider === false) continue;
      const matName = b.mat || 'concrete';
      if (matName === 'glass') continue;

      const [cx, cy, cz] = b.pos;
      const [sx, sy, sz] = b.size;
      const bottomY = cy - sy * 0.5;
      const topY = cy + sy * 0.5;

      // Skip floor slabs
      if (topY <= 0.05) continue;

      // Tall walls & architectural pillars resting on ground
      if (bottomY <= 0.08 && topY >= 2.2) {
        const isPillar = sx <= 4.5 && sz <= 4.5 && sy >= 2.4;
        const isLongWall = (sx >= 10 && sz <= 1.6) || (sz >= 10 && sx <= 1.6);

        if (isPillar) {
          // Plinth collar at base + biome-adapted reveal band (titanium/gold/conduit)
          this._addStaticMesh(cx, 0.11, cz, sx + 0.10, 0.22, sz + 0.10, trimMat, false, true);
          this._addStaticMesh(cx, 0.24, cz, sx + 0.06, 0.035, sz + 0.06, bandMat, false, true);
          if (edgeStripMat) {
            // Crisp non-colliding architectural plinth collar edge strip for Act II / Act III depth
            this._addStaticMesh(cx, 0.242, cz, sx + 0.13, 0.036, sz + 0.13, edgeStripMat, false, false);
          }
          // Crisp capital collar near top of pillar
          if (topY >= 4.0) {
            this._addStaticMesh(cx, topY - 0.14, cz, sx + 0.12, 0.18, sz + 0.12, trimMat, true, true);
          }
        } else if (isLongWall) {
          // Crisp museum baseboard plinth along perimeter walls (extends ~4cm proud)
          this._addStaticMesh(cx, 0.12, cz, sx + 0.08, 0.24, sz + 0.08, trimMat, false, true);
          if (edgeStripMat) {
            // Crisp low baseboard architectural light strip tracing perimeter floor-wall seam
            this._addStaticMesh(cx, 0.036, cz, sx + 0.11, 0.038, sz + 0.11, edgeStripMat, false, false);
          }
          // Subtle upper cornice reveal band along tall walls
          if (topY >= 5.5) {
            this._addStaticMesh(cx, topY - 0.18, cz, sx + 0.10, 0.22, sz + 0.10, trimMat, false, true);
          } else {
            // Low rooftop parapet coping cap
            this._addStaticMesh(cx, topY + 0.04, cz, sx + 0.08, 0.08, sz + 0.08, trimMat, true, true);
          }
        }
      } else if (bottomY <= 0.08 && topY >= 0.30 && topY <= 2.45 && sx >= 3.5 && sz >= 3.5) {
        // Raised dais / balcony slab architectural reveal edge under lip
        this._addStaticMesh(cx, topY - 0.035, cz, sx + 0.05, 0.055, sz + 0.05, isObsidianBiome ? 'gold' : trimMat, false, true);
        if (edgeStripMat) {
          this._addStaticMesh(cx, topY - 0.025, cz, sx + 0.085, 0.04, sz + 0.085, edgeStripMat, false, false);
        }
      } else if (edgeStripMat && bottomY <= 0.08 && topY > 2.45 && topY <= 4.2 && sx >= 3.5 && sz >= 3.5) {
        // Elevated multi-tier deck lip edge strip in Act II / Act III
        this._addStaticMesh(cx, topY - 0.025, cz, sx + 0.085, 0.04, sz + 0.085, edgeStripMat, false, false);
      } else if (edgeStripMat && bottomY > 0.08 && sy <= 0.6 && sx >= 3.5 && sz >= 3.5) {
        // Suspended walkway / catwalk lip edge strip in Act II / Act III
        this._addStaticMesh(cx, topY - 0.022, cz, sx + 0.08, 0.038, sz + 0.08, edgeStripMat, false, false);
      }
    }

    // 3. Recessed overhead ceiling skylight frames, mullions & diffusers (non-colliding!)
    if (!Number.isFinite(minX) || !Number.isFinite(maxX)) return;

    const spanX = maxX - minX;
    const spanZ = maxZ - minZ;
    const midX = (minX + maxX) * 0.5;
    const midZ = (minZ + maxZ) * 0.5;

    if (perimeterHeight >= 5.5) {
      const ceilY = perimeterHeight - 0.15;
      const borderW = Math.min(3.4, spanX * 0.16);
      const borderD = Math.min(3.4, spanZ * 0.16);

      // Coffered perimeter ceiling fascia (leaving bold central skylight well)
      this._addStaticMesh(midX, ceilY, minZ + borderD * 0.5, spanX, 0.42, borderD, fasciaMat, true, true);
      this._addStaticMesh(midX, ceilY, maxZ - borderD * 0.5, spanX, 0.42, borderD, fasciaMat, true, true);
      this._addStaticMesh(
        minX + borderW * 0.5,
        ceilY,
        midZ,
        borderW,
        0.42,
        Math.max(1, spanZ - borderD * 2),
        fasciaMat,
        true,
        true
      );
      this._addStaticMesh(
        maxX - borderW * 0.5,
        ceilY,
        midZ,
        borderW,
        0.42,
        Math.max(1, spanZ - borderD * 2),
        fasciaMat,
        true,
        true
      );

      // Recessed skylight well inner frame trim
      const openW = Math.max(4, spanX - borderW * 2);
      const openD = Math.max(4, spanZ - borderD * 2);
      const trimY = ceilY - 0.12;
      this._addStaticMesh(midX, trimY, midZ - openD * 0.5, openW + 0.36, 0.36, 0.24, mullionMat, true, true);
      this._addStaticMesh(midX, trimY, midZ + openD * 0.5, openW + 0.36, 0.36, 0.24, mullionMat, true, true);
      this._addStaticMesh(midX - openW * 0.5, trimY, midZ, 0.24, 0.36, openD + 0.12, mullionMat, true, true);
      this._addStaticMesh(midX + openW * 0.5, trimY, midZ, 0.24, 0.36, openD + 0.12, mullionMat, true, true);

      // Architectural skylight cross-mullions (cast crisp sun-stripe shadows onto gallery floor!)
      const bayCountZ = Math.max(2, Math.min(5, Math.round(openD / 6.5)));
      for (let k = 1; k < bayCountZ; k++) {
        const z = midZ - openD * 0.5 + (k / bayCountZ) * openD;
        this._addStaticMesh(midX, ceilY + 0.04, z, openW, 0.34, 0.26, mullionMat, true, false);
      }

      // Twin longitudinal skylight spine girders
      if (openW >= 11) {
        this._addStaticMesh(midX - openW * 0.22, ceilY + 0.06, midZ, 0.22, 0.30, openD, mullionMat, true, false);
        this._addStaticMesh(midX + openW * 0.22, ceilY + 0.06, midZ, 0.22, 0.30, openD, mullionMat, true, false);
      } else {
        this._addStaticMesh(midX, ceilY + 0.06, midZ, 0.22, 0.30, openD, mullionMat, true, false);
      }

      // Recessed translucent skylight glass & perimeter soft diffuser strips (never cast shadow, calm below bloom)
      this._addStaticMesh(midX, ceilY + 0.24, midZ, openW, 0.05, openD, 'glass', false, false);
      const stripMat = isObsidianBiome ? 'gold' : isMonolithBiome ? 'conduit' : 'diffuser';
      this._addStaticMesh(midX - openW * 0.5 + 0.22, trimY - 0.15, midZ, 0.16, 0.04, openD - 0.4, stripMat, false, false);
      this._addStaticMesh(midX + openW * 0.5 - 0.22, trimY - 0.15, midZ, 0.16, 0.04, openD - 0.4, stripMat, false, false);
    } else if (perimeterHeight > 0) {
      // Open-air rooftop arena: sleek corner architectural beacon pylons (non-colliding)
      const pylonY = perimeterHeight + 0.45;
      const corners = [
        [minX + 0.35, minZ + 0.35],
        [maxX - 0.35, minZ + 0.35],
        [minX + 0.35, maxZ - 0.35],
        [maxX - 0.35, maxZ - 0.35],
      ];
      for (let c = 0; c < corners.length; c++) {
        this._addStaticMesh(corners[c][0], pylonY, corners[c][1], 0.36, 0.9, 0.36, trimMat, true, true);
        this._addStaticMesh(corners[c][0], pylonY + 0.48, corners[c][1], 0.40, 0.06, 0.40, pylonCapMat, false, false);
      }
    }
  }

  getBlueprint(index) {
    const count = ARENA_BLUEPRINTS.length;
    const safeIdx = ((Math.floor(index) % count) + count) % count;
    return ARENA_BLUEPRINTS[safeIdx];
  }

  getBlueprintCount() {
    return ARENA_BLUEPRINTS.length;
  }

  clear() {
    if (this.physics) {
      this.physics.clear();
    }
    while (this.levelGroup.children.length > 0) {
      this.levelGroup.remove(this.levelGroup.children[this.levelGroup.children.length - 1]);
    }
    this._grappleAnchors.length = 0;
    this.currentBlueprint = null;
  }

  loadBlueprint(index) {
    const bp = this.getBlueprint(index);
    this.clear();
    this.currentBlueprint = bp;

    for (let i = 0; i < bp.blocks.length; i++) {
      const block = bp.blocks[i];
      const cx = block.pos[0];
      const cy = block.pos[1];
      const cz = block.pos[2];
      const sx = block.size[0];
      const sy = block.size[1];
      const sz = block.size[2];
      const matName = block.mat || 'concrete';

      const isGlassOrStrip =
        matName === 'glass' ||
        (block.collider === false &&
          (matName === 'cyan' ||
            matName === 'crimson' ||
            matName === 'gold' ||
            matName === 'conduit' ||
            matName === 'edgeStripGold' ||
            matName === 'edgeStripCrimsonAmber'));
      this._addStaticMesh(
        cx,
        cy,
        cz,
        sx,
        sy,
        sz,
        matName,
        !isGlassOrStrip,
        block.collider !== false || matName === 'glass'
      );

      if (block.collider !== false && this.physics) {
        this.physics.addBox(cx, cy, cz, sx, sy, sz, matName);
      }
    }

    // Add procedural gallery-grade architectural trim, baseboards & skylight frames (collider: false)
    this._buildArchitecturalDetails(bp);

    // Render glowing cyan/gold octagonal Grapple Anchor Rings
    this._buildGrappleAnchors(bp);

    if (this.rendererManager && typeof this.rendererManager.setArenaTheme === 'function') {
      this.rendererManager.setArenaTheme(bp.theme);
    }

    return bp;
  }

  dispose() {
    this.clear();
    if (this.scene && this.levelGroup.parent === this.scene) {
      this.scene.remove(this.levelGroup);
    }
    this.unitBoxGeo.dispose();
    this._anchorOuterGeo.dispose();
    this._anchorInnerGeo.dispose();
    this._anchorCoreGeo.dispose();
    for (const mat of this._fallbackMats.values()) {
      mat.dispose();
    }
    this._fallbackMats.clear();
  }
}
