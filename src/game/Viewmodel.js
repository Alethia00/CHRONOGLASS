import * as THREE from 'three';
import { PALETTE } from '../config.js';

// Builds a chamfered/beveled prism along Z (length along Z, beveled 8-sided cross section)
function createChamferedBoxGeometry(w, h, d, bevel = 0.008) {
  const hw = w * 0.5;
  const hh = h * 0.5;
  const b = Math.min(bevel, hw * 0.45, hh * 0.45);
  const shape = new THREE.Shape();
  shape.moveTo(-hw + b, -hh);
  shape.lineTo(hw - b, -hh);
  shape.lineTo(hw, -hh + b);
  shape.lineTo(hw, hh - b);
  shape.lineTo(hw - b, hh);
  shape.lineTo(-hw + b, hh);
  shape.lineTo(-hw, hh - b);
  shape.lineTo(-hw, -hh + b);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: d,
    bevelEnabled: false,
    curveSegments: 1,
  });
  geo.translate(0, 0, -d * 0.5);
  geo.computeVertexNormals();
  return geo;
}

// Curved 3D crescent slash-arc ribbon for dynamic Katana swing trails
function createSlashArcGeometry(innerR = 0.24, outerR = 0.56, arcSpan = Math.PI * 0.82, segments = 20) {
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let i = 0; i <= segments; i++) {
    const u = i / segments;
    const angle = -arcSpan * 0.5 + u * arcSpan;
    // Taper ribbon width at leading & trailing tips
    const taper = Math.sin(u * Math.PI);
    const rOut = outerR;
    const rIn = outerR - (outerR - innerR) * (0.28 + 0.72 * taper);
    const zCurve = -Math.sin(u * Math.PI) * 0.14;

    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);

    // Outer razor edge vertex (v = 1)
    positions.push(cosA * rOut, sinA * rOut * 0.55, zCurve);
    uvs.push(u, 1);

    // Inner trailing edge vertex (v = 0)
    positions.push(cosA * rIn, sinA * rIn * 0.55, zCurve + 0.05);
    uvs.push(u, 0);
  }

  for (let i = 0; i < segments; i++) {
    const a = i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    indices.push(a, b, c, b, d, c);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createSlashArcTexture() {
  const w = 256;
  const h = 64;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  // Horizontal head-to-tail energy sweep + vertical razor-edge core gradient
  const img = ctx.createImageData(w, h);
  const data = img.data;
  for (let y = 0; y < h; y++) {
    const v = 1 - y / (h - 1);
    const edgeCore = Math.pow(v, 3.2);
    const bodyGlow = Math.pow(v, 1.35);
    for (let x = 0; x < w; x++) {
      const u = x / (w - 1);
      const along = Math.pow(Math.sin(u * Math.PI), 0.85) * (0.25 + 0.75 * u);
      const alpha = Math.max(0, Math.min(1, along * (bodyGlow * 0.72 + edgeCore * 0.48)));

      const r = Math.min(255, Math.floor((0.18 + 0.82 * edgeCore) * 255));
      const g = Math.min(255, Math.floor((0.92 + 0.08 * edgeCore) * 255));
      const b = 255;

      const idx = (y * w + x) * 4;
      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = Math.floor(alpha * 255);
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export class Viewmodel {
  constructor(viewmodelScene, materials) {
    this.scene = viewmodelScene;
    this.materials = materials || {};

    this.root = new THREE.Group();
    this.pivot = new THREE.Group();
    this.root.add(this.pivot);
    this.scene.add(this.root);

    this.models = {};
    this._pistolPips = [];
    this._pistolSlide = null;
    this._shotgunShells = [];
    this._shotgunPump = null;
    this._railgunBars = [];
    this._railgunCoreMat = null;
    this._katanaBladeMat = null;
    this._slashArcMesh = null;
    this._slashArcMat = null;
    this._leftFist = null;
    this._rightFist = null;

    // V3 Akimbo SMG & Prism Charge refs
    this._smgLeft = null;
    this._smgRight = null;
    this._smgRails = [];
    this._smgLeftRecoil = 0;
    this._smgRightRecoil = 0;
    this._smgSide = 1;

    this._grenadeCore = null;
    this._grenadeRing = null;
    this._grenadeCoreMat = null;
    this._grenadeRingMat = null;
    this._grenadePips = [];

    this._initMaterials();
    this._buildModels();
    this._buildSlashArc();

    this.currentWeaponId = 'FISTS';
    this.ammo = 0;
    this.maxAmmo = 0;

    // Animation state
    this._swayX = 0;
    this._swayY = 0;
    this._bobPhase = 0;
    this._bobX = 0;
    this._bobY = 0;

    this._recoilZ = 0;
    this._recoilPitch = 0;
    this._slideKick = 0;
    this._pumpTimer = 0;
    this._pumpDuration = 0.28;

    this._swingTimer = 0;
    this._swingDuration = 0.24;
    this._swingSide = 1;

    this._throwTimer = 0;
    this._throwDuration = 0.20;

    this._catchTimer = 0;
    this._catchDuration = 0.22;

    this._deflectTimer = 0;
    this._deflectDuration = 0.26;

    this._idleTime = 0;

    this.setWeapon('FISTS', 0, 0);
  }

  _initMaterials() {
    this._obsidianMat = new THREE.MeshStandardMaterial({
      color: 0x14171e,
      roughness: 0.28,
      metalness: 0.80,
      flatShading: true,
    });

    this._darkMetalMat = new THREE.MeshStandardMaterial({
      color: 0x262b35,
      roughness: 0.25,
      metalness: 0.88,
      flatShading: true,
    });

    this._titaniumMat =
      this.materials.brushedTitanium ||
      new THREE.MeshStandardMaterial({
        color: 0x6c7586,
        roughness: 0.28,
        metalness: 0.90,
        flatShading: true,
      });

    this._gripMat = new THREE.MeshStandardMaterial({
      color: 0x101218,
      roughness: 0.72,
      metalness: 0.20,
      flatShading: true,
    });

    // Sleek muted brushed-brass/gold — low emissiveIntensity (~0.04) so it NEVER blooms into a yellow block
    this._goldMat = new THREE.MeshStandardMaterial({
      color: 0xb89652,
      emissive: 0xb89652,
      emissiveIntensity: 0.04,
      roughness: 0.26,
      metalness: 0.92,
      flatShading: true,
    });

    // Razor-thin neon cyan accent for thin strips only
    this._cyanMat = new THREE.MeshStandardMaterial({
      color: PALETTE.cyan,
      emissive: PALETTE.cyan,
      emissiveIntensity: 1.35,
      roughness: 0.14,
      metalness: 0.28,
    });

    // Honed platinum-steel Katana spine & crisp shinogi bevel ridge (clearly visible in dark biomes, calm below 0.86 bloom)
    this._katanaSpineMat = new THREE.MeshStandardMaterial({
      color: 0xcad4e4,
      roughness: 0.20,
      metalness: 0.72,
      emissive: 0x3b4d66,
      emissiveIntensity: 0.14,
      flatShading: true,
    });

    this._katanaBevelMat = new THREE.MeshStandardMaterial({
      color: 0xeef6ff,
      roughness: 0.14,
      metalness: 0.52,
      emissive: 0x6ec4ff,
      emissiveIntensity: 0.22,
      flatShading: true,
    });

    this._katanaEdgeMat = new THREE.MeshStandardMaterial({
      color: 0xa8fcff,
      emissive: PALETTE.cyan,
      emissiveIntensity: 1.18,
      roughness: 0.12,
      metalness: 0.25,
    });
    this._katanaBladeMat = this._katanaEdgeMat;

    this._railgunCoreMat = new THREE.MeshStandardMaterial({
      color: PALETTE.cyan,
      emissive: PALETTE.cyan,
      emissiveIntensity: 1.45,
      roughness: 0.12,
      metalness: 0.25,
    });

    this._grenadeCoreMat = new THREE.MeshPhysicalMaterial({
      color: PALETTE.crimson,
      emissive: PALETTE.crimson,
      emissiveIntensity: 0.85,
      roughness: 0.10,
      metalness: 0.18,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      flatShading: true,
    });

    this._grenadeRingMat = new THREE.MeshStandardMaterial({
      color: PALETTE.cyan,
      emissive: PALETTE.cyan,
      emissiveIntensity: 1.35,
      roughness: 0.14,
      metalness: 0.28,
    });
  }

  _makePipMat(activeColor = PALETTE.cyan) {
    return new THREE.MeshStandardMaterial({
      color: activeColor,
      emissive: activeColor,
      emissiveIntensity: 1.0,
      roughness: 0.18,
      metalness: 0.2,
    });
  }

  _buildSlashArc() {
    const arcGeo = createSlashArcGeometry(0.24, 0.56, Math.PI * 0.86, 22);
    const arcTex = createSlashArcTexture();
    this._slashArcMat = new THREE.MeshBasicMaterial({
      map: arcTex,
      color: 0xb8fbff,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
      toneMapped: false,
    });
    this._slashArcMesh = new THREE.Mesh(arcGeo, this._slashArcMat);
    this._slashArcMesh.position.set(0.0, -0.04, -0.58);
    this._slashArcMesh.visible = false;
    this.root.add(this._slashArcMesh);
  }

  _buildModels() {
    this.models.FISTS = this._buildFists();
    this.models.KATANA = this._buildKatana();
    this.models.PISTOL = this._buildPistol();
    this.models.SHOTGUN = this._buildShotgun();
    this.models.RAILGUN = this._buildRailgun();
    this.models.SMG = this._buildSMG();
    this.models.GRENADE = this._buildGrenade();

    for (const id of Object.keys(this.models)) {
      this.models[id].visible = false;
      this.pivot.add(this.models[id]);
    }
  }

  _buildFists() {
    const group = new THREE.Group();

    const makeArm = (side) => {
      const arm = new THREE.Group();
      arm.position.set(side * 0.27, -0.24, -0.38);

      const forearmGeo = new THREE.CylinderGeometry(0.036, 0.048, 0.30, 8);
      forearmGeo.rotateX(Math.PI * 0.5);
      forearmGeo.scale(1.06, 0.92, 1.0);
      const forearm = new THREE.Mesh(forearmGeo, this._obsidianMat);
      forearm.position.set(0, -0.022, 0.13);
      arm.add(forearm);

      const dorsalPlate = new THREE.Mesh(
        createChamferedBoxGeometry(0.046, 0.018, 0.22, 0.005),
        this._titaniumMat
      );
      dorsalPlate.position.set(0, 0.018, 0.12);
      dorsalPlate.rotation.x = -0.05;
      arm.add(dorsalPlate);

      const cuffGeo = new THREE.CylinderGeometry(0.041, 0.043, 0.036, 8);
      cuffGeo.rotateX(Math.PI * 0.5);
      cuffGeo.scale(1.08, 0.92, 1.0);
      const cuff = new THREE.Mesh(cuffGeo, this._darkMetalMat);
      cuff.position.set(0, -0.016, -0.005);
      arm.add(cuff);

      const clasp = new THREE.Mesh(
        createChamferedBoxGeometry(0.024, 0.008, 0.024, 0.002),
        this._goldMat
      );
      clasp.position.set(side * 0.015, 0.023, -0.005);
      arm.add(clasp);

      const palm = new THREE.Mesh(
        createChamferedBoxGeometry(0.082, 0.058, 0.088, 0.012),
        this._gripMat
      );
      palm.position.set(0, -0.006, -0.062);
      arm.add(palm);

      const handArmor = new THREE.Mesh(
        createChamferedBoxGeometry(0.076, 0.020, 0.076, 0.006),
        this._obsidianMat
      );
      handArmor.position.set(0, 0.022, -0.058);
      handArmor.rotation.x = 0.08;
      arm.add(handArmor);

      for (let f = 0; f < 4; f++) {
        const fx = (-0.028 + f * 0.0185) * side;
        const fingerLen = f === 1 || f === 2 ? 0.044 : 0.038;
        const proximal = new THREE.Mesh(
          createChamferedBoxGeometry(0.0165, 0.026, fingerLen, 0.004),
          this._darkMetalMat
        );
        proximal.position.set(fx, 0.008, -0.105);
        proximal.rotation.x = 0.35;
        arm.add(proximal);

        const curled = new THREE.Mesh(
          createChamferedBoxGeometry(0.0155, 0.036, 0.024, 0.004),
          this._gripMat
        );
        curled.position.set(fx, -0.018, -0.112);
        curled.rotation.x = -0.25;
        arm.add(curled);
      }

      const thumbBase = new THREE.Mesh(
        createChamferedBoxGeometry(0.024, 0.028, 0.048, 0.006),
        this._darkMetalMat
      );
      thumbBase.position.set(-side * 0.044, -0.014, -0.075);
      thumbBase.rotation.set(0.18, side * 0.42, side * 0.25);
      arm.add(thumbBase);

      const thumbTip = new THREE.Mesh(
        createChamferedBoxGeometry(0.022, 0.022, 0.042, 0.005),
        this._gripMat
      );
      thumbTip.position.set(-side * 0.034, -0.026, -0.106);
      thumbTip.rotation.set(-0.12, side * 0.72, side * 0.15);
      arm.add(thumbTip);

      const knuckleStrip = new THREE.Mesh(
        new THREE.BoxGeometry(0.072, 0.0032, 0.005),
        this._cyanMat
      );
      knuckleStrip.position.set(0, 0.026, -0.098);
      arm.add(knuckleStrip);

      arm.rotation.set(0.12, side * -0.18, side * 0.1);
      return arm;
    };

    this._leftFist = makeArm(-1);
    this._rightFist = makeArm(1);
    group.add(this._leftFist, this._rightFist);
    return group;
  }

  _buildKatana() {
    const group = new THREE.Group();
    group.position.set(0.28, -0.22, -0.44);
    group.rotation.set(0.22, -0.28, 0.25);

    const hiltGeo = new THREE.CylinderGeometry(0.016, 0.018, 0.25, 8);
    hiltGeo.rotateX(Math.PI * 0.5);
    hiltGeo.scale(0.84, 1.18, 1.0);
    const hilt = new THREE.Mesh(hiltGeo, this._gripMat);
    hilt.position.set(0, 0, 0.13);
    group.add(hilt);

    for (let i = 0; i < 6; i++) {
      const bandGeo = new THREE.CylinderGeometry(0.0175, 0.0175, 0.014, 8);
      bandGeo.rotateX(Math.PI * 0.5);
      bandGeo.scale(0.86, 1.20, 1.0);
      const band = new THREE.Mesh(bandGeo, this._darkMetalMat);
      band.position.set(0, 0, 0.035 + i * 0.036);
      group.add(band);
    }

    const pommelGeo = new THREE.CylinderGeometry(0.018, 0.017, 0.018, 8);
    pommelGeo.rotateX(Math.PI * 0.5);
    pommelGeo.scale(0.86, 1.22, 1.0);
    const pommel = new THREE.Mesh(pommelGeo, this._goldMat);
    pommel.position.set(0, 0, 0.262);
    group.add(pommel);

    const tsubaOuterGeo = new THREE.CylinderGeometry(0.044, 0.044, 0.007, 8);
    tsubaOuterGeo.rotateX(Math.PI * 0.5);
    tsubaOuterGeo.scale(0.82, 1.08, 1.0);
    const tsuba = new THREE.Mesh(tsubaOuterGeo, this._darkMetalMat);
    tsuba.position.set(0, 0, 0.004);
    group.add(tsuba);

    const tsubaRimGeo = new THREE.CylinderGeometry(0.0465, 0.0465, 0.004, 8);
    tsubaRimGeo.rotateX(Math.PI * 0.5);
    tsubaRimGeo.scale(0.82, 1.08, 1.0);
    const tsubaRim = new THREE.Mesh(tsubaRimGeo, this._goldMat);
    tsubaRim.position.set(0, 0, 0.004);
    group.add(tsubaRim);

    const habaki = new THREE.Mesh(
      createChamferedBoxGeometry(0.016, 0.032, 0.032, 0.003),
      this._titaniumMat
    );
    habaki.position.set(0, 0.002, -0.018);
    group.add(habaki);

    const gripHand = new THREE.Mesh(
      createChamferedBoxGeometry(0.056, 0.058, 0.088, 0.012),
      this._obsidianMat
    );
    gripHand.position.set(0.004, -0.005, 0.078);
    group.add(gripHand);

    const segCount = 6;
    const totalLen = 0.78;
    const segLen = totalLen / segCount;
    let curZ = -0.032;
    let curY = 0.002;

    for (let i = 0; i < segCount; i++) {
      const t0 = i / segCount;
      const t1 = (i + 1) / segCount;
      const tMid = (t0 + t1) * 0.5;
      const curveAngle = tMid * 0.145;
      const bladeH = 0.028 * (1 - tMid * 0.34);
      const bladeThick = 0.0085 * (1 - tMid * 0.38);

      const segGroup = new THREE.Group();
      segGroup.position.set(0, curY, curZ);
      segGroup.rotation.x = curveAngle;

      const spine = new THREE.Mesh(
        createChamferedBoxGeometry(bladeThick, bladeH * 0.68, segLen + 0.005, 0.002),
        this._katanaSpineMat
      );
      spine.position.set(0, bladeH * 0.18, -segLen * 0.5);
      segGroup.add(spine);

      const bevelRidge = new THREE.Mesh(
        new THREE.BoxGeometry(bladeThick * 1.10, bladeH * 0.22, segLen + 0.005),
        this._katanaBevelMat
      );
      bevelRidge.position.set(0, -bladeH * 0.04, -segLen * 0.5);
      segGroup.add(bevelRidge);

      const edge = new THREE.Mesh(
        new THREE.BoxGeometry(0.0024, 0.0038, segLen + 0.006),
        this._katanaEdgeMat
      );
      edge.position.set(0, -bladeH * 0.32, -segLen * 0.5);
      segGroup.add(edge);

      group.add(segGroup);

      curZ -= Math.cos(curveAngle) * segLen;
      curY += Math.sin(curveAngle) * segLen;
    }

    const tipGroup = new THREE.Group();
    tipGroup.position.set(0, curY, curZ);
    tipGroup.rotation.x = 0.16;

    const tipSpine = new THREE.Mesh(
      createChamferedBoxGeometry(0.005, 0.014, 0.072, 0.0015),
      this._katanaSpineMat
    );
    tipSpine.position.set(0, 0.004, -0.032);
    tipSpine.rotation.x = 0.26;
    tipGroup.add(tipSpine);

    const tipBevel = new THREE.Mesh(
      new THREE.BoxGeometry(0.0054, 0.0046, 0.073),
      this._katanaBevelMat
    );
    tipBevel.position.set(0, 0.0005, -0.033);
    tipBevel.rotation.x = 0.31;
    tipGroup.add(tipBevel);

    const tipEdge = new THREE.Mesh(
      new THREE.BoxGeometry(0.0022, 0.0034, 0.076),
      this._katanaEdgeMat
    );
    tipEdge.position.set(0, -0.002, -0.035);
    tipEdge.rotation.x = 0.36;
    tipGroup.add(tipEdge);
    group.add(tipGroup);

    return group;
  }

  _buildPistol() {
    const group = new THREE.Group();
    group.position.set(0.24, -0.21, -0.44);

    const frame = new THREE.Mesh(
      createChamferedBoxGeometry(0.048, 0.036, 0.265, 0.006),
      this._darkMetalMat
    );
    frame.position.set(0, -0.002, -0.045);
    group.add(frame);

    const underRail = new THREE.Mesh(
      createChamferedBoxGeometry(0.034, 0.014, 0.11, 0.003),
      this._obsidianMat
    );
    underRail.position.set(0, -0.024, -0.115);
    group.add(underRail);

    const gripGroup = new THREE.Group();
    gripGroup.position.set(0, -0.086, 0.056);
    gripGroup.rotation.x = 0.24;

    const gripCore = new THREE.Mesh(
      createChamferedBoxGeometry(0.042, 0.138, 0.062, 0.008),
      this._obsidianMat
    );
    const gripPanelL = new THREE.Mesh(
      createChamferedBoxGeometry(0.006, 0.105, 0.046, 0.002),
      this._gripMat
    );
    gripPanelL.position.set(-0.021, -0.004, 0.0);
    const gripPanelR = gripPanelL.clone();
    gripPanelR.position.x = 0.021;

    const magBase = new THREE.Mesh(
      createChamferedBoxGeometry(0.046, 0.016, 0.068, 0.003),
      this._titaniumMat
    );
    magBase.position.set(0, -0.072, 0.002);
    gripGroup.add(gripCore, gripPanelL, gripPanelR, magBase);
    group.add(gripGroup);

    const guardBottom = new THREE.Mesh(
      new THREE.BoxGeometry(0.014, 0.006, 0.066),
      this._darkMetalMat
    );
    guardBottom.position.set(0, -0.056, -0.014);
    const guardFront = new THREE.Mesh(
      new THREE.BoxGeometry(0.014, 0.042, 0.007),
      this._darkMetalMat
    );
    guardFront.position.set(0, -0.036, -0.044);
    guardFront.rotation.x = 0.22;
    const trigger = new THREE.Mesh(
      new THREE.BoxGeometry(0.008, 0.028, 0.007),
      this._titaniumMat
    );
    trigger.position.set(0, -0.036, -0.004);
    trigger.rotation.x = -0.34;
    group.add(guardBottom, guardFront, trigger);

    const barrelGeo = new THREE.CylinderGeometry(0.0115, 0.0115, 0.22, 10);
    barrelGeo.rotateX(Math.PI * 0.5);
    const barrel = new THREE.Mesh(barrelGeo, this._titaniumMat);
    barrel.position.set(0, 0.036, -0.105);
    group.add(barrel);

    const slideGroup = new THREE.Group();
    const slideBody = new THREE.Mesh(
      createChamferedBoxGeometry(0.054, 0.048, 0.285, 0.010),
      this._obsidianMat
    );
    slideBody.position.set(0, 0.036, -0.048);
    slideGroup.add(slideBody);

    const chamber = new THREE.Mesh(
      createChamferedBoxGeometry(0.032, 0.016, 0.062, 0.003),
      this._titaniumMat
    );
    chamber.position.set(0.005, 0.056, -0.042);
    slideGroup.add(chamber);

    for (let s = 0; s < 4; s++) {
      const rib = new THREE.Mesh(
        new THREE.BoxGeometry(0.056, 0.026, 0.004),
        this._darkMetalMat
      );
      rib.position.set(0, 0.034, 0.035 + s * 0.012);
      slideGroup.add(rib);
    }

    const frontSight = new THREE.Mesh(
      new THREE.BoxGeometry(0.008, 0.012, 0.016),
      this._titaniumMat
    );
    frontSight.position.set(0, 0.064, -0.175);
    const frontDot = new THREE.Mesh(
      new THREE.BoxGeometry(0.005, 0.004, 0.004),
      this._cyanMat
    );
    frontDot.position.set(0, 0.067, -0.168);

    const rearSightL = new THREE.Mesh(
      new THREE.BoxGeometry(0.009, 0.012, 0.016),
      this._titaniumMat
    );
    rearSightL.position.set(-0.013, 0.064, 0.078);
    const rearSightR = rearSightL.clone();
    rearSightR.position.x = 0.013;
    slideGroup.add(frontSight, frontDot, rearSightL, rearSightR);

    this._pistolPips.length = 0;
    const pipChannel = new THREE.Mesh(
      new THREE.BoxGeometry(0.020, 0.004, 0.115),
      this._gripMat
    );
    pipChannel.position.set(0, 0.060, 0.005);
    slideGroup.add(pipChannel);

    for (let i = 0; i < 4; i++) {
      const pipMat = this._makePipMat(PALETTE.cyan);
      const pip = new THREE.Mesh(
        new THREE.BoxGeometry(0.014, 0.0045, 0.018),
        pipMat
      );
      pip.position.set(0, 0.062, 0.044 - i * 0.026);
      slideGroup.add(pip);
      this._pistolPips.push({ mesh: pip, mat: pipMat });
    }

    this._pistolSlide = slideGroup;
    group.add(slideGroup);
    return group;
  }

  _buildShotgun() {
    const group = new THREE.Group();
    group.position.set(0.25, -0.23, -0.46);

    const receiver = new THREE.Mesh(
      createChamferedBoxGeometry(0.074, 0.082, 0.30, 0.012),
      this._obsidianMat
    );
    receiver.position.set(0, 0.004, 0.04);
    group.add(receiver);

    const bolt = new THREE.Mesh(
      createChamferedBoxGeometry(0.008, 0.026, 0.095, 0.002),
      this._titaniumMat
    );
    bolt.position.set(0.036, 0.014, 0.02);
    group.add(bolt);

    const stock = new THREE.Mesh(
      createChamferedBoxGeometry(0.056, 0.092, 0.19, 0.010),
      this._gripMat
    );
    stock.position.set(0, -0.056, 0.24);
    stock.rotation.x = 0.28;
    group.add(stock);

    const guard = new THREE.Mesh(
      new THREE.BoxGeometry(0.016, 0.030, 0.062),
      this._darkMetalMat
    );
    guard.position.set(0, -0.052, 0.11);
    group.add(guard);

    const barrelGeo = new THREE.CylinderGeometry(0.018, 0.019, 0.50, 10);
    barrelGeo.rotateX(Math.PI * 0.5);
    const upperBarrel = new THREE.Mesh(barrelGeo, this._titaniumMat);
    upperBarrel.position.set(0, 0.028, -0.34);
    group.add(upperBarrel);

    const magGeo = new THREE.CylinderGeometry(0.0155, 0.0155, 0.45, 10);
    magGeo.rotateX(Math.PI * 0.5);
    const magTube = new THREE.Mesh(magGeo, this._darkMetalMat);
    magTube.position.set(0, -0.010, -0.315);
    group.add(magTube);

    const topRib = new THREE.Mesh(
      new THREE.BoxGeometry(0.016, 0.007, 0.46),
      this._obsidianMat
    );
    topRib.position.set(0, 0.054, -0.32);
    group.add(topRib);

    for (let p = 0; p < 5; p++) {
      const post = new THREE.Mesh(
        new THREE.BoxGeometry(0.012, 0.010, 0.012),
        this._darkMetalMat
      );
      post.position.set(0, 0.047, -0.14 - p * 0.09);
      group.add(post);
    }

    const frontSight = new THREE.Mesh(
      new THREE.BoxGeometry(0.008, 0.014, 0.016),
      this._titaniumMat
    );
    frontSight.position.set(0, 0.062, -0.54);
    const rearSightL = new THREE.Mesh(
      new THREE.BoxGeometry(0.008, 0.014, 0.016),
      this._titaniumMat
    );
    rearSightL.position.set(-0.014, 0.052, 0.15);
    const rearSightR = rearSightL.clone();
    rearSightR.position.x = 0.014;
    group.add(frontSight, rearSightL, rearSightR);

    const clamp = new THREE.Mesh(
      createChamferedBoxGeometry(0.046, 0.062, 0.022, 0.005),
      this._goldMat
    );
    clamp.position.set(0, 0.010, -0.49);
    group.add(clamp);

    const pumpGroup = new THREE.Group();
    pumpGroup.position.set(0, -0.018, -0.27);
    const pumpBody = new THREE.Mesh(
      createChamferedBoxGeometry(0.056, 0.046, 0.19, 0.010),
      this._obsidianMat
    );
    pumpGroup.add(pumpBody);
    for (let r = 0; r < 5; r++) {
      const rib = new THREE.Mesh(
        createChamferedBoxGeometry(0.061, 0.049, 0.014, 0.004),
        this._gripMat
      );
      rib.position.set(0, -0.002, -0.072 + r * 0.036);
      pumpGroup.add(rib);
    }
    this._shotgunPump = pumpGroup;
    group.add(pumpGroup);

    this._shotgunShells.length = 0;
    const shellTray = new THREE.Mesh(
      new THREE.BoxGeometry(0.048, 0.005, 0.078),
      this._gripMat
    );
    shellTray.position.set(0, 0.046, 0.02);
    group.add(shellTray);

    for (let i = 0; i < 2; i++) {
      const shellMat = this._makePipMat(PALETTE.amber);
      const shell = new THREE.Mesh(
        new THREE.BoxGeometry(0.014, 0.006, 0.054),
        shellMat
      );
      shell.position.set(-0.014 + i * 0.028, 0.049, 0.02);
      group.add(shell);
      this._shotgunShells.push({ mesh: shell, mat: shellMat });
    }

    return group;
  }

  _buildRailgun() {
    const group = new THREE.Group();
    group.position.set(0.26, -0.22, -0.48);

    const body = new THREE.Mesh(
      createChamferedBoxGeometry(0.084, 0.094, 0.34, 0.012),
      this._obsidianMat
    );
    body.position.set(0, -0.004, 0.06);
    group.add(body);

    const shroudL = new THREE.Mesh(
      createChamferedBoxGeometry(0.014, 0.058, 0.38, 0.004),
      this._titaniumMat
    );
    shroudL.position.set(-0.046, 0.006, -0.06);
    const shroudR = shroudL.clone();
    shroudR.position.x = 0.046;
    group.add(shroudL, shroudR);

    const grip = new THREE.Mesh(
      createChamferedBoxGeometry(0.048, 0.125, 0.066, 0.008),
      this._gripMat
    );
    grip.position.set(0, -0.095, 0.11);
    grip.rotation.x = 0.24;
    group.add(grip);

    const railGeo = createChamferedBoxGeometry(0.019, 0.036, 0.58, 0.005);
    const leftRail = new THREE.Mesh(railGeo, this._obsidianMat);
    leftRail.position.set(-0.036, 0.016, -0.36);
    const rightRail = new THREE.Mesh(railGeo, this._obsidianMat);
    rightRail.position.set(0.036, 0.016, -0.36);
    group.add(leftRail, rightRail);

    const innerEdgeGeo = new THREE.BoxGeometry(0.005, 0.018, 0.56);
    const innerL = new THREE.Mesh(innerEdgeGeo, this._titaniumMat);
    innerL.position.set(-0.024, 0.016, -0.35);
    const innerR = new THREE.Mesh(innerEdgeGeo, this._titaniumMat);
    innerR.position.set(0.024, 0.016, -0.35);
    group.add(innerL, innerR);

    for (let i = 0; i < 3; i++) {
      const zPos = -0.19 - i * 0.145;
      const topBridge = new THREE.Mesh(
        createChamferedBoxGeometry(0.092, 0.010, 0.016, 0.002),
        this._goldMat
      );
      topBridge.position.set(0, 0.040, zPos);
      const botBridge = new THREE.Mesh(
        createChamferedBoxGeometry(0.092, 0.010, 0.016, 0.002),
        this._darkMetalMat
      );
      botBridge.position.set(0, -0.008, zPos);
      group.add(topBridge, botBridge);
    }

    const plasmaStrip = new THREE.Mesh(
      new THREE.BoxGeometry(0.008, 0.008, 0.54),
      this._railgunCoreMat
    );
    plasmaStrip.position.set(0, 0.016, -0.34);
    group.add(plasmaStrip);

    const opticHousing = new THREE.Mesh(
      createChamferedBoxGeometry(0.044, 0.022, 0.11, 0.004),
      this._darkMetalMat
    );
    opticHousing.position.set(0, 0.056, 0.12);
    group.add(opticHousing);

    this._railgunBars.length = 0;
    const barRecess = new THREE.Mesh(
      new THREE.BoxGeometry(0.052, 0.004, 0.105),
      this._gripMat
    );
    barRecess.position.set(0, 0.045, -0.01);
    group.add(barRecess);

    for (let i = 0; i < 2; i++) {
      const barMat = this._makePipMat(PALETTE.cyan);
      const bar = new THREE.Mesh(
        new THREE.BoxGeometry(0.011, 0.005, 0.088),
        barMat
      );
      bar.position.set(-0.016 + i * 0.032, 0.048, -0.01);
      group.add(bar);
      this._railgunBars.push({ mesh: bar, mat: barMat });
    }

    return group;
  }

  _buildSMG() {
    // Akimbo left + right obsidian & brushed-titanium SMGs with glowing cyan ammo rails
    const group = new THREE.Group();
    this._smgRails.length = 0;

    const makeUnit = (side) => {
      const smg = new THREE.Group();
      smg.position.set(side * 0.27, -0.22, -0.43);
      smg.rotation.set(0.03, side * -0.05, side * -0.04);

      // Compact chamfered obsidian upper receiver
      const receiver = new THREE.Mesh(
        createChamferedBoxGeometry(0.054, 0.068, 0.30, 0.009),
        this._obsidianMat
      );
      receiver.position.set(0, 0.016, -0.04);
      smg.add(receiver);

      // Brushed-titanium upper shroud & side vents
      const topShroud = new THREE.Mesh(
        createChamferedBoxGeometry(0.044, 0.022, 0.27, 0.004),
        this._titaniumMat
      );
      topShroud.position.set(0, 0.052, -0.05);
      smg.add(topShroud);

      // Perforated short barrel + muzzle brake
      const barrelGeo = new THREE.CylinderGeometry(0.011, 0.012, 0.12, 8);
      barrelGeo.rotateX(Math.PI * 0.5);
      const barrel = new THREE.Mesh(barrelGeo, this._titaniumMat);
      barrel.position.set(0, 0.024, -0.23);
      smg.add(barrel);

      const brake = new THREE.Mesh(
        createChamferedBoxGeometry(0.032, 0.034, 0.042, 0.004),
        this._darkMetalMat
      );
      brake.position.set(0, 0.024, -0.285);
      smg.add(brake);

      // Angled grip
      const grip = new THREE.Mesh(
        createChamferedBoxGeometry(0.038, 0.128, 0.052, 0.007),
        this._gripMat
      );
      grip.position.set(0, -0.072, 0.055);
      grip.rotation.x = 0.24;
      smg.add(grip);

      // Extended forward stick magazine + muted brass mag catch
      const mag = new THREE.Mesh(
        createChamferedBoxGeometry(0.026, 0.155, 0.036, 0.004),
        this._darkMetalMat
      );
      mag.position.set(0, -0.088, -0.072);
      mag.rotation.x = -0.14;
      smg.add(mag);

      const magCatch = new THREE.Mesh(
        createChamferedBoxGeometry(0.032, 0.012, 0.016, 0.002),
        this._goldMat
      );
      magCatch.position.set(0, -0.020, -0.068);
      smg.add(magCatch);

      // Compact reflex micro-sight
      const sightL = new THREE.Mesh(
        new THREE.BoxGeometry(0.006, 0.014, 0.024),
        this._titaniumMat
      );
      sightL.position.set(-0.013, 0.068, 0.04);
      const sightR = sightL.clone();
      sightR.position.x = 0.013;
      smg.add(sightL, sightR);

      // Inner-facing recessed glowing cyan ammo rail (scales cleanly with ammo!)
      const railX = -side * 0.029;
      const railBack = new THREE.Mesh(
        new THREE.BoxGeometry(0.004, 0.010, 0.21),
        this._gripMat
      );
      railBack.position.set(railX, 0.026, -0.05);
      smg.add(railBack);

      const railMat = this._makePipMat(PALETTE.cyan);
      const railBar = new THREE.Mesh(
        new THREE.BoxGeometry(0.0045, 0.006, 0.195),
        railMat
      );
      railBar.position.set(railX - side * 0.001, 0.026, -0.05);
      smg.add(railBar);
      this._smgRails.push({ mesh: railBar, mat: railMat });

      // Razor-thin top sight strip
      const topStrip = new THREE.Mesh(
        new THREE.BoxGeometry(0.005, 0.004, 0.006),
        this._cyanMat
      );
      topStrip.position.set(0, 0.066, -0.17);
      smg.add(topStrip);

      return smg;
    };

    this._smgLeft = makeUnit(-1);
    this._smgRight = makeUnit(1);
    group.add(this._smgLeft, this._smgRight);
    return group;
  }

  _buildGrenade() {
    // Faceted glowing cyan-crimson Prism Charge held in sculpted obsidian/titanium gauntlet cradle
    const group = new THREE.Group();
    group.position.set(0.24, -0.21, -0.42);

    // Armored forearm & wrist cradle
    const armGeo = new THREE.CylinderGeometry(0.036, 0.046, 0.26, 8);
    armGeo.rotateX(Math.PI * 0.5);
    const arm = new THREE.Mesh(armGeo, this._obsidianMat);
    arm.position.set(0.02, -0.095, 0.18);
    arm.rotation.set(0.18, -0.14, 0);
    group.add(arm);

    const palm = new THREE.Mesh(
      createChamferedBoxGeometry(0.088, 0.036, 0.096, 0.008),
      this._gripMat
    );
    palm.position.set(0, -0.078, 0.005);
    group.add(palm);

    // Brushed-titanium magnetic emitter prongs cradling the prism
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.4;
      const prong = new THREE.Mesh(
        createChamferedBoxGeometry(0.014, 0.052, 0.016, 0.003),
        this._titaniumMat
      );
      prong.position.set(Math.cos(a) * 0.048, -0.048, Math.sin(a) * 0.048);
      prong.rotation.z = -Math.cos(a) * 0.35;
      prong.rotation.x = Math.sin(a) * 0.35;
      group.add(prong);
    }

    // Floating faceted cyan-crimson crystal Prism Charge core
    const prismHolder = new THREE.Group();
    prismHolder.position.set(0, 0.018, -0.01);

    const coreGeo = new THREE.OctahedronGeometry(0.068, 0);
    coreGeo.scale(0.84, 1.32, 0.84);
    const coreMesh = new THREE.Mesh(coreGeo, this._grenadeCoreMat);
    prismHolder.add(coreMesh);

    // Dark obsidian equatorial cage collar
    const collarGeo = new THREE.CylinderGeometry(0.066, 0.066, 0.014, 6);
    const collar = new THREE.Mesh(collarGeo, this._darkMetalMat);
    prismHolder.add(collar);

    // Orbiting thin cyan containment ring
    const ringGeo = new THREE.TorusGeometry(0.082, 0.0045, 6, 20);
    const ringMesh = new THREE.Mesh(ringGeo, this._grenadeRingMat);
    ringMesh.rotation.x = Math.PI * 0.38;
    prismHolder.add(ringMesh);

    this._grenadeCore = prismHolder;
    this._grenadeRing = ringMesh;
    group.add(prismHolder);

    // 2 recessed charge pips on top wrist emitter
    this._grenadePips.length = 0;
    for (let i = 0; i < 2; i++) {
      const pipMat = this._makePipMat(PALETTE.cyan);
      const pip = new THREE.Mesh(
        new THREE.BoxGeometry(0.016, 0.005, 0.022),
        pipMat
      );
      pip.position.set(-0.014 + i * 0.028, -0.060, 0.065);
      group.add(pip);
      this._grenadePips.push({ mesh: pip, mat: pipMat });
    }

    return group;
  }

  setWeapon(id, ammo = 0, maxAmmo = 0) {
    const resolved = this.models[id] ? id : 'FISTS';
    this.currentWeaponId = resolved;
    for (const key of Object.keys(this.models)) {
      this.models[key].visible = key === resolved;
    }
    if (resolved !== 'KATANA' && this._slashArcMesh) {
      this._slashArcMesh.visible = false;
    }
    this.updateAmmoPips(resolved, ammo, maxAmmo);
  }

  updateAmmoPips(id, ammo, maxAmmo) {
    this.ammo = ammo || 0;
    this.maxAmmo = maxAmmo || 0;

    if (id === 'PISTOL') {
      const total = this._pistolPips.length;
      const ratio = this.maxAmmo > 0 ? this.ammo / this.maxAmmo : 0;
      const litCount = this.ammo <= 0 ? 0 : Math.max(1, Math.ceil(ratio * total));
      for (let i = 0; i < total; i++) {
        const active = i < litCount;
        const pip = this._pistolPips[i];
        const col = active ? (this.ammo === 1 ? PALETTE.amber : PALETTE.cyan) : 0x1a1c22;
        pip.mat.color.setHex(col);
        pip.mat.emissive.setHex(col);
        pip.mat.emissiveIntensity = active ? 1.05 : 0.04;
      }
    } else if (id === 'SHOTGUN') {
      const total = this._shotgunShells.length;
      const ratio = this.maxAmmo > 0 ? this.ammo / this.maxAmmo : 0;
      const litCount = this.ammo <= 0 ? 0 : Math.max(1, Math.ceil(ratio * total));
      for (let i = 0; i < total; i++) {
        const active = i < litCount;
        const shell = this._shotgunShells[i];
        const col = active ? PALETTE.amber : 0x1a1c22;
        shell.mat.color.setHex(col);
        shell.mat.emissive.setHex(col);
        shell.mat.emissiveIntensity = active ? 1.05 : 0.04;
      }
    } else if (id === 'RAILGUN') {
      const total = this._railgunBars.length;
      const ratio = this.maxAmmo > 0 ? this.ammo / this.maxAmmo : 0;
      const litCount = this.ammo <= 0 ? 0 : Math.max(1, Math.ceil(ratio * total));
      for (let i = 0; i < total; i++) {
        const active = i < litCount;
        const bar = this._railgunBars[i];
        const col = active ? PALETTE.cyan : 0x1a1c22;
        bar.mat.color.setHex(col);
        bar.mat.emissive.setHex(col);
        bar.mat.emissiveIntensity = active ? 1.15 : 0.04;
      }
    } else if (id === 'SMG') {
      const ratio = this.maxAmmo > 0 ? Math.max(0, Math.min(1, this.ammo / this.maxAmmo)) : 0;
      const col = this.ammo <= 0 ? 0x1a1c22 : ratio <= 0.25 ? PALETTE.amber : PALETTE.cyan;
      for (let i = 0; i < this._smgRails.length; i++) {
        const r = this._smgRails[i];
        r.mesh.scale.z = Math.max(0.05, ratio);
        r.mesh.visible = this.ammo > 0;
        r.mat.color.setHex(col);
        r.mat.emissive.setHex(col);
        r.mat.emissiveIntensity = this.ammo > 0 ? 1.25 : 0.04;
      }
    } else if (id === 'GRENADE') {
      const total = this._grenadePips.length;
      const ratio = this.maxAmmo > 0 ? this.ammo / this.maxAmmo : 0;
      const litCount = this.ammo <= 0 ? 0 : Math.max(1, Math.ceil(ratio * total));
      for (let i = 0; i < total; i++) {
        const active = i < litCount;
        const pip = this._grenadePips[i];
        const col = active ? PALETTE.cyan : 0x1a1c22;
        pip.mat.color.setHex(col);
        pip.mat.emissive.setHex(col);
        pip.mat.emissiveIntensity = active ? 1.15 : 0.04;
      }
      if (this._grenadeCore) {
        this._grenadeCore.visible = this.ammo > 0;
      }
    }
  }

  triggerFireAnim(id, side = 0) {
    if (id === 'FISTS' || id === 'KATANA') {
      this.triggerSwingAnim();
      return;
    }
    if (id === 'SMG') {
      const useSide = side !== 0 ? Math.sign(side) : (this._smgSide *= -1);
      if (useSide < 0) {
        this._smgLeftRecoil = 0.088;
      } else {
        this._smgRightRecoil = 0.088;
      }
      this._recoilZ = 0.022;
      this._recoilPitch = 0.045;
      return;
    }
    if (id === 'GRENADE') {
      this._throwTimer = this._throwDuration;
      this._recoilPitch = 0.14;
      return;
    }
    if (id === 'PISTOL') {
      this._recoilZ = 0.095;
      this._recoilPitch = 0.22;
      this._slideKick = 0.055;
    } else if (id === 'SHOTGUN') {
      this._recoilZ = 0.16;
      this._recoilPitch = 0.34;
      this._pumpTimer = this._pumpDuration;
    } else if (id === 'RAILGUN') {
      this._recoilZ = 0.18;
      this._recoilPitch = 0.28;
    } else {
      this._recoilZ = 0.10;
      this._recoilPitch = 0.20;
    }
  }

  triggerSwingAnim() {
    this._swingTimer = this._swingDuration;
    this._swingSide *= -1;
  }

  triggerThrowAnim() {
    this._throwTimer = this._throwDuration;
  }

  triggerCatchAnim() {
    this._catchTimer = this._catchDuration;
  }

  triggerDeflectAnim() {
    this._deflectTimer = this._deflectDuration;
    this._katanaBladeMat.emissiveIntensity = 4.2;
  }

  update(realDt, gameDt, playerState) {
    const dt = Math.max(0, realDt || 0);
    const gDt = Math.max(0, gameDt || 0);
    this._idleTime += dt;

    const moveRatio = playerState ? playerState.moveRatio || 0 : 0;
    const isGrounded = playerState ? Boolean(playerState.isGrounded) : true;
    const isSliding = playerState ? Boolean(playerState.isSliding) : false;
    const isDashing = playerState ? Boolean(playerState.isDashing) : false;
    const isWallRunning = playerState ? Boolean(playerState.isWallRunning) : false;
    const lookDeltaX = playerState ? playerState.lookDeltaX || 0 : 0;
    const lookDeltaY = playerState ? playerState.lookDeltaY || 0 : 0;

    // Spring-damped mouse look sway
    const targetSwayX = Math.max(-0.045, Math.min(0.045, -lookDeltaX * 0.45));
    const targetSwayY = Math.max(-0.045, Math.min(0.045, lookDeltaY * 0.45));
    const swayAlpha = 1 - Math.exp(-16 * dt);
    this._swayX += (targetSwayX - this._swayX) * swayAlpha;
    this._swayY += (targetSwayY - this._swayY) * swayAlpha;

    // Walk bob
    const bobIntensity =
      (isGrounded || isWallRunning) && !isSliding && !isDashing ? moveRatio : moveRatio * 0.25;
    this._bobPhase += (gDt * 11.5 + dt * 1.2) * (0.2 + bobIntensity);
    const targetBobX = Math.cos(this._bobPhase * 0.5) * 0.012 * bobIntensity;
    const targetBobY = Math.abs(Math.sin(this._bobPhase)) * -0.016 * bobIntensity;
    const bobAlpha = 1 - Math.exp(-14 * dt);
    this._bobX += (targetBobX - this._bobX) * bobAlpha;
    this._bobY += (targetBobY - this._bobY) * bobAlpha;

    // Recoil recovery
    const recoilDecay = Math.exp(-16 * dt);
    this._recoilZ *= recoilDecay;
    this._recoilPitch *= recoilDecay;
    this._slideKick *= Math.exp(-20 * dt);

    const smgDecay = Math.exp(-24 * dt);
    this._smgLeftRecoil *= smgDecay;
    this._smgRightRecoil *= smgDecay;

    if (this._pistolSlide) {
      this._pistolSlide.position.z = this._slideKick;
    }

    // Akimbo SMG alternating left/right recoil animation
    if (this._smgLeft && this._smgRight) {
      this._smgLeft.position.set(-0.27, -0.22 + this._smgLeftRecoil * 0.16, -0.43 + this._smgLeftRecoil);
      this._smgLeft.rotation.set(0.03 + this._smgLeftRecoil * 2.2, 0.05, 0.04 + this._smgLeftRecoil * 0.8);

      this._smgRight.position.set(0.27, -0.22 + this._smgRightRecoil * 0.16, -0.43 + this._smgRightRecoil);
      this._smgRight.rotation.set(0.03 + this._smgRightRecoil * 2.2, -0.05, -0.04 - this._smgRightRecoil * 0.8);
    }

    // Prism Charge idle crystal resonance spin
    if (this.currentWeaponId === 'GRENADE' && this._grenadeCore && this._grenadeCore.visible) {
      this._grenadeCore.rotation.y += dt * 1.65;
      this._grenadeCore.position.y = 0.018 + Math.sin(this._idleTime * 4.2) * 0.008;
      if (this._grenadeRing) {
        this._grenadeRing.rotation.z -= dt * 2.8;
      }
      if (this._grenadeCoreMat) {
        this._grenadeCoreMat.emissiveIntensity = 0.78 + Math.sin(this._idleTime * 6.5) * 0.24;
      }
    }

    // Shotgun pump cycle animation after firing
    if (this._pumpTimer > 0) {
      this._pumpTimer = Math.max(0, this._pumpTimer - dt);
      const p = 1 - this._pumpTimer / this._pumpDuration;
      const rack = p > 0.22 ? Math.sin(((p - 0.22) / 0.78) * Math.PI) : 0;
      if (this._shotgunPump) {
        this._shotgunPump.position.z = -0.27 + rack * 0.095;
      }
    } else if (this._shotgunPump) {
      this._shotgunPump.position.z = -0.27;
    }

    // Subtle Railgun inner plasma strip pulse
    if (this._railgunCoreMat && this.currentWeaponId === 'RAILGUN') {
      const pulse = 1.25 + 0.35 * Math.sin(this._idleTime * 6.5);
      this._railgunCoreMat.emissiveIntensity = this.ammo > 0 ? pulse : 0.15;
    }

    // Pivot transform accumulation
    let px = this._swayX + this._bobX;
    let py = this._swayY + this._bobY + Math.sin(this._idleTime * 2.1) * 0.003;
    let pz = this._recoilZ;
    let rx = this._recoilPitch;
    let ry = -this._swayX * 1.6;
    let rz = isSliding ? 0.14 : (isDashing ? -0.08 : 0);

    // Throw windup
    if (this._throwTimer > 0) {
      this._throwTimer = Math.max(0, this._throwTimer - dt);
      const t = 1 - this._throwTimer / this._throwDuration;
      const arc = Math.sin(t * Math.PI);
      pz -= arc * 0.18;
      rx -= arc * 0.55;
    }

    // Catch snap-in
    if (this._catchTimer > 0) {
      this._catchTimer = Math.max(0, this._catchTimer - dt);
      const t = this._catchTimer / this._catchDuration;
      const ease = t * t;
      px -= ease * 0.14;
      py -= ease * 0.12;
      pz -= ease * 0.22;
      rx += ease * 0.35;
      rz -= ease * 0.45;
    }

    // Reset fists default offset before jab anim
    if (this._leftFist && this._rightFist) {
      this._leftFist.position.set(-0.27, -0.24, -0.38);
      this._leftFist.rotation.set(0.12, 0.18, -0.1);
      this._rightFist.position.set(0.27, -0.24, -0.38);
      this._rightFist.rotation.set(0.12, -0.18, 0.1);
    }

    let showSlashArc = false;

    // Melee swing / punch jab
    if (this._swingTimer > 0) {
      this._swingTimer = Math.max(0, this._swingTimer - dt);
      const p = 1 - this._swingTimer / this._swingDuration;
      const punch = Math.sin(p * Math.PI);

      if (this.currentWeaponId === 'FISTS') {
        const activeFist = this._swingSide > 0 ? this._rightFist : this._leftFist;
        if (activeFist) {
          activeFist.position.z -= punch * 0.34;
          activeFist.position.x -= this._swingSide * punch * 0.12;
          activeFist.position.y += punch * 0.08;
          activeFist.rotation.z += this._swingSide * punch * 0.45;
        }
      } else if (this.currentWeaponId === 'KATANA') {
        const sweep = (p - 0.35) * 2.1;
        px -= this._swingSide * Math.sin(p * Math.PI) * 0.26;
        py += (0.12 - p * 0.26);
        pz -= punch * 0.18;
        rx -= punch * 0.55;
        ry += this._swingSide * sweep * 0.85;
        rz += this._swingSide * (0.95 - p * 0.4);

        if (this._slashArcMesh && this._slashArcMat) {
          showSlashArc = true;
          const arcAlpha = Math.sin(p * Math.PI) * (1 - p * 0.25);
          this._slashArcMesh.visible = true;
          this._slashArcMesh.position.set(0.0, -0.02, -0.58);
          this._slashArcMesh.rotation.set(
            0.22 - p * 0.32,
            this._swingSide * (0.55 - p * 1.15),
            this._swingSide * (-0.38 + p * 0.42)
          );
          this._slashArcMesh.scale.set(
            this._swingSide * (0.85 + p * 0.35),
            0.92 + punch * 0.22,
            1.0
          );
          this._slashArcMat.color.setHex(this._deflectTimer > 0 ? 0xffffff : 0x9cf8ff);
          this._slashArcMat.opacity = Math.min(0.92, arcAlpha * 0.95);
        }
      }
    }

    // Katana deflect flash
    if (this._deflectTimer > 0) {
      this._deflectTimer = Math.max(0, this._deflectTimer - dt);
      const t = this._deflectTimer / this._deflectDuration;
      const snap = Math.sin(t * Math.PI);
      px -= 0.18 * snap;
      py += 0.09 * snap;
      pz -= 0.16 * snap;
      rz += 1.05 * snap;
      if (this._katanaBladeMat) {
        this._katanaBladeMat.emissiveIntensity = 1.18 + 3.0 * t;
      }
      if (!showSlashArc && this.currentWeaponId === 'KATANA' && this._slashArcMesh && this._slashArcMat) {
        showSlashArc = true;
        this._slashArcMesh.visible = true;
        this._slashArcMesh.position.set(0.0, -0.02, -0.54);
        this._slashArcMesh.rotation.set(0.08, (0.5 - t) * 0.9, 0.35);
        this._slashArcMesh.scale.set(1.12, 1.08, 1.0);
        this._slashArcMat.color.setHex(0xffffff);
        this._slashArcMat.opacity = snap * 0.92;
      }
    } else if (this._katanaBladeMat) {
      this._katanaBladeMat.emissiveIntensity +=
        (1.18 - this._katanaBladeMat.emissiveIntensity) * (1 - Math.exp(-10 * dt));
    }

    if (!showSlashArc && this._slashArcMesh) {
      this._slashArcMesh.visible = false;
    }

    this.pivot.position.set(px, py, pz);
    this.pivot.rotation.set(rx, ry, rz);
  }
}
