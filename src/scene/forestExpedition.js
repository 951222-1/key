import * as THREE from 'three';

function createNoiseBumpTexture() {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 90 + Math.floor(Math.random() * 130);
    img.data[i] = v;
    img.data[i + 1] = v;
    img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(16, 32);
  return tex;
}

function createGlowSpriteTexture(innerColor, outerColor) {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
  g.addColorStop(0, innerColor);
  g.addColorStop(0.32, outerColor);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(c);
}

// Deterministic pseudo-random helper so the forest layout is reproducible and balanced
function mulberry32(seed) {
  let a = seed;
  return function rand() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class ForestExpeditionScene {
  constructor(canvas, stages) {
    this.canvas = canvas;
    this.stages = stages;
    this.active = true;
    this.time = 0;

    // Renderer
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;

    // Scene + Deep Misty Forest Fog (matching atmospheric dark screenshot)
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x050a09);
    this.scene.fog = new THREE.FogExp2(0x060c0a, 0.025);

    // Camera (3/4 oblique elevated perspective making ridge run bottom-left -> top-right)
    this.camera = new THREE.PerspectiveCamera(40, window.innerWidth / window.innerHeight, 0.5, 160);

    // Cool moonlight + misty forest fill so 3D slopes, trees, and brass gates have rich depth
    const hemi = new THREE.HemisphereLight(0x4b7f72, 0x08100d, 0.95);
    this.scene.add(hemi);

    const moon = new THREE.DirectionalLight(0x7ab8aa, 0.78);
    moon.position.set(-22, 32, 14);
    moon.castShadow = false;
    this.scene.add(moon);

    // Winding forest ridge spline extending through 9 Trials -> Stone Forest Maze (6 Chests & Boss Gates)
    this.curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.0, 0.0, 12),
      new THREE.Vector3(-1.8, 0.4, -6),
      new THREE.Vector3(2.2, 0.85, -24),
      new THREE.Vector3(-1.6, 1.3, -44),
      new THREE.Vector3(2.4, 1.75, -64),
      new THREE.Vector3(-1.5, 2.2, -84),
      new THREE.Vector3(2.0, 2.65, -104),
      // Maze entrance curve (tighter labyrinth turns!)
      new THREE.Vector3(-2.6, 3.1, -124),
      new THREE.Vector3(3.0, 3.5, -144),
      new THREE.Vector3(-2.4, 3.9, -164),
      new THREE.Vector3(2.4, 4.3, -184),
      new THREE.Vector3(0.0, 4.7, -204),
    ]);

    // Node positions along spline t (adapts smoothly to 15 stages)
    const count = Math.max(2, this.stages.length);
    const gapT = 0.86 / (count - 1);
    this.gateTs = this.stages.map((_, i) => 0.065 + i * gapT);
    this.standOffsetT = gapT * 0.28; // adventurer stands just in front of gate/chest
    this.stepStrideT = gapT * 0.24; // ~4 alternating steps between adjacent nodes

    // Build 3D world
    this.bumpTex = createNoiseBumpTexture();
    this.lanternGlowTex = createGlowSpriteTexture('rgba(255, 240, 190, 0.95)', 'rgba(251, 191, 36, 0.35)');
    this.emeraldGlowTex = createGlowSpriteTexture('rgba(167, 243, 208, 0.95)', 'rgba(52, 211, 153, 0.32)');

    this._buildTerrain();
    this._buildForestProps();
    this._buildGates();
    this._buildAdventurer();
    this._buildFireflies();
    this._buildFlare();

    // Adventurer navigation state
    // Start a few steps back from Gate 0 so player can immediately try L/R desk-tapping!
    this.currentT = Math.max(0.02, this.gateTs[0] - this.standOffsetT - this.stepStrideT * 2.5);
    this.targetT = this.currentT;
    this.isWalking = false;
    this.onArriveCallback = null;
    this.stepsCount = 0;
    this._stepAccum = 0;
    this._walkPhase = 0;
    this._stepSwingDir = 1;

    // Smooth camera tracking + subtle pointer parallax
    const initPos = this.curve.getPointAt(this.currentT);
    this.camFocus = initPos.clone();
    this.pointer = { x: 0, y: 0 };
    this.raycaster = new THREE.Raycaster();
    this.hoveredStageIndex = -1;

    this._placeAdventurerAt(this.currentT, 0);
    this._updateCamera(1);
  }

  _sampleRidgeCenter(z) {
    // Approximate spline X and Y for a given world Z (z goes from 12 down to -204)
    const t = THREE.MathUtils.clamp((12 - z) / 216, 0, 1);
    return this.curve.getPointAt(t);
  }

  _buildTerrain() {
    const width = 58;
    const length = 238;
    const segW = 90;
    const segL = 270;
    const geom = new THREE.PlaneGeometry(width, length, segW, segL);
    geom.rotateX(-Math.PI / 2);
    // Shift Z so terrain covers z = +20 to z = -218
    geom.translate(0, 0, -99);

    const pos = geom.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const cRidge = new THREE.Color(0x2f3e38);
    const cMoss = new THREE.Color(0x213d2e);
    const cRavine = new THREE.Color(0x0b1210);
    const tmp = new THREE.Color();

    for (let i = 0; i < pos.count; i += 1) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const center = this._sampleRidgeCenter(z);
      const dx = Math.abs(x - center.x);

      // Organic craggy rock noise
      const n1 = Math.sin(x * 0.65 + z * 0.42) * Math.cos(z * 0.28 - x * 0.31);
      const n2 = Math.sin(x * 1.9 - z * 1.45) * 0.35;
      const rockBump = (n1 * 0.42 + n2 * 0.28);

      let y = center.y;
      if (dx < 2.2) {
        // Walkable rocky causeway ridge
        y += rockBump * 0.16;
        tmp.copy(cRidge).lerp(cMoss, Math.max(0, n1 * 0.55));
      } else {
        // Steep atmospheric slopes dropping into misty forest chasm
        const edge = dx - 2.2;
        const drop = Math.min(8.5, Math.pow(edge, 1.32) * 0.58);
        const crag = Math.sin(z * 0.55 + x * 0.9) * Math.min(1.4, edge * 0.22);
        y += -drop + rockBump * 0.85 + crag;
        const tDrop = THREE.MathUtils.clamp(edge / 6.5, 0, 1);
        tmp.copy(cMoss).lerp(cRavine, tDrop);
      }

      pos.setY(i, y);
      colors[i * 3] = tmp.r;
      colors[i * 3 + 1] = tmp.g;
      colors[i * 3 + 2] = tmp.b;
    }

    geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geom.computeVertexNormals();

    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.92,
      metalness: 0.08,
      bumpMap: this.bumpTex,
      bumpScale: 0.24,
      flatShading: true,
    });

    const terrain = new THREE.Mesh(geom, mat);
    terrain.receiveShadow = true;
    this.scene.add(terrain);

    // Subtle stepping stones along the center of the ridge
    const stoneMat = new THREE.MeshStandardMaterial({
      color: 0x2d3a34,
      roughness: 0.88,
      metalness: 0.15,
      flatShading: true,
    });
    const rand = mulberry32(101);
    for (let i = 0; i < 130; i += 1) {
      const t = 0.02 + (i / 130) * 0.94;
      const pt = this.curve.getPointAt(t);
      const stone = new THREE.Mesh(
        new THREE.CylinderGeometry(0.45 + rand() * 0.35, 0.55 + rand() * 0.35, 0.14, 6),
        stoneMat,
      );
      stone.position.set(pt.x + (rand() - 0.5) * 0.9, pt.y + 0.04, pt.z);
      stone.rotation.y = rand() * Math.PI;
      stone.receiveShadow = true;
      this.scene.add(stone);
    }
  }

  _buildForestProps() {
    const rand = mulberry32(404);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x1a1c19, roughness: 0.96, flatShading: true });
    const leafMat1 = new THREE.MeshStandardMaterial({ color: 0x0e2219, roughness: 0.9, flatShading: true });
    const leafMat2 = new THREE.MeshStandardMaterial({ color: 0x143022, roughness: 0.88, flatShading: true });
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x232c28, roughness: 0.92, flatShading: true });
    const glowFloraMat = new THREE.MeshBasicMaterial({ color: 0x6ee7b7 });
    const glowAmberMat = new THREE.MeshBasicMaterial({ color: 0xfcd34d });

    // Ancient tall forest trees along both flanks of the ridge
    for (let i = 0; i < 200; i += 1) {
      const t = rand();
      const center = this.curve.getPointAt(t);
      const side = rand() > 0.5 ? 1 : -1;
      const dist = 3.8 + rand() * 14.5;
      const x = center.x + side * dist;
      const z = center.z + (rand() - 0.5) * 3;
      const drop = Math.min(6.2, Math.pow(Math.max(0, dist - 2.2), 1.25) * 0.48);
      const baseY = center.y - drop - 0.2;

      const tree = new THREE.Group();
      const scale = 0.75 + rand() * 1.15;
      const trunkH = 3.2 * scale;
      const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14 * scale, 0.32 * scale, trunkH, 6),
        trunkMat,
      );
      trunk.position.y = trunkH * 0.5;
      trunk.rotation.z = (rand() - 0.5) * 0.14;
      tree.add(trunk);

      // 3 layered dark pine/ancient forest canopy tiers
      for (let tier = 0; tier < 3; tier += 1) {
        const cone = new THREE.Mesh(
          new THREE.ConeGeometry((1.85 - tier * 0.42) * scale, (2.4 - tier * 0.3) * scale, 6),
          tier % 2 === 0 ? leafMat1 : leafMat2,
        );
        cone.position.y = trunkH * 0.78 + tier * 1.15 * scale;
        cone.rotation.y = rand() * Math.PI;
        tree.add(cone);
      }

      tree.position.set(x, baseY, z);
      this.scene.add(tree);
    }

    // Overgrown Stone Labyrinth Walls rising along Act II (after Trial 9, t > 0.58)
    const mazeWallMat = new THREE.MeshStandardMaterial({
      color: 0x202b27,
      roughness: 0.9,
      metalness: 0.18,
      flatShading: true,
    });
    const mazeVineMat = new THREE.MeshStandardMaterial({ color: 0x1b4628, roughness: 0.9 });
    for (let i = 0; i < 38; i += 1) {
      const t = 0.59 + (i / 38) * 0.36;
      const center = this.curve.getPointAt(t);
      const tangent = this.curve.getTangentAt(t);
      const angleY = Math.atan2(tangent.x, tangent.z);

      for (const side of [-1, 1]) {
        const wallH = 2.6 + rand() * 1.8;
        const wall = new THREE.Mesh(new THREE.BoxGeometry(0.95, wallH, 3.6), mazeWallMat);
        // Perpendicular offset to left & right of maze path
        const nx = Math.cos(angleY);
        const nz = -Math.sin(angleY);
        const dist = 3.0 + rand() * 0.55;
        wall.position.set(center.x + nx * side * dist, center.y + wallH * 0.45 - 0.25, center.z + nz * side * dist);
        wall.rotation.y = angleY + (rand() - 0.5) * 0.16;
        wall.castShadow = true;
        wall.receiveShadow = true;
        this.scene.add(wall);

        // Occasional overgrown vine draping down maze wall
        if (rand() > 0.45) {
          const drape = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.04, wallH * 0.85, 5), mazeVineMat);
          drape.position.set(
            wall.position.x - nx * side * 0.5,
            wall.position.y,
            wall.position.z - nz * side * 0.5,
          );
          this.scene.add(drape);
        }
      }
    }

    // Craggy mossy boulders & glowing teal-mint bioluminescent fungi along the ridge edges
    // (Matching the subtle glowing cyan dots on dark rocks in the reference screenshot!)
    for (let i = 0; i < 200; i += 1) {
      const t = 0.02 + rand() * 0.94;
      const center = this.curve.getPointAt(t);
      const side = rand() > 0.5 ? 1 : -1;
      const dist = 1.65 + rand() * 2.5;
      const x = center.x + side * dist;
      const z = center.z + (rand() - 0.5) * 1.6;
      const y = center.y - Math.max(0, dist - 2.1) * 0.32;

      if (rand() > 0.35) {
        const r = 0.25 + rand() * 0.55;
        const boulder = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), rockMat);
        boulder.position.set(x, y + r * 0.28, z);
        boulder.scale.set(1.2, 0.72, 1.0);
        boulder.rotation.set(rand() * 2, rand() * 2, rand() * 2);
        boulder.receiveShadow = true;
        this.scene.add(boulder);
      }

      // Bioluminescent mushroom/spore cluster
      if (rand() > 0.38) {
        const clusterCount = 2 + Math.floor(rand() * 4);
        for (let k = 0; k < clusterCount; k += 1) {
          const cap = new THREE.Mesh(
            new THREE.SphereGeometry(0.055 + rand() * 0.045, 6, 5),
            rand() > 0.85 ? glowAmberMat : glowFloraMat,
          );
          cap.position.set(
            x + (rand() - 0.5) * 0.5,
            y + 0.14 + rand() * 0.12,
            z + (rand() - 0.5) * 0.5,
          );
          this.scene.add(cap);
        }
      }
    }
  }

  _buildGates() {
    this.gates = [];
    const pillarMat = new THREE.MeshStandardMaterial({
      color: 0x26312d,
      roughness: 0.78,
      metalness: 0.45,
      flatShading: true,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xa6833f,
      roughness: 0.42,
      metalness: 0.82,
    });
    const doorMat = new THREE.MeshStandardMaterial({
      color: 0x1d2623,
      roughness: 0.62,
      metalness: 0.72,
    });
    const vineMat = new THREE.MeshStandardMaterial({
      color: 0x1d4728,
      roughness: 0.9,
    });
    const chestWoodMat = new THREE.MeshStandardMaterial({
      color: 0x3b2a1c,
      roughness: 0.82,
      metalness: 0.22,
      flatShading: true,
    });

    this.stages.forEach((stage, idx) => {
      const t = this.gateTs[idx];
      const pt = this.curve.getPointAt(t);
      const tangent = this.curve.getTangentAt(t);
      const angleY = Math.atan2(tangent.x, tangent.z);

      const group = new THREE.Group();
      group.position.copy(pt);
      group.rotation.y = angleY;

      if (stage.kind === 'chest') {
        // === 3D VINE-WRAPPED TREASURE CHEST ON MOSSY STONE SHRINE ===
        const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.38, 0.42, 8), pillarMat);
        pedestal.position.y = 0.21;
        pedestal.receiveShadow = true;
        group.add(pedestal);

        const chestBase = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.78, 0.96), chestWoodMat);
        chestBase.position.y = 0.8;
        chestBase.castShadow = true;
        group.add(chestBase);

        // Brass iron bands around chest base
        for (const bx of [-0.52, 0.52]) {
          const band = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.82, 1.02), brassMat);
          band.position.set(bx, 0.8, 0);
          group.add(band);
        }

        // Front brass clasp
        const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.28, 0.1), brassMat);
        clasp.position.set(0, 1.02, -0.5);
        group.add(clasp);

        // Hinged chest lid (pivots at back edge z = +0.46 to swing open!)
        const lidPivot = new THREE.Group();
        lidPivot.position.set(0, 1.18, 0.46);
        const lidMesh = new THREE.Mesh(new THREE.BoxGeometry(1.54, 0.36, 0.98), chestWoodMat);
        lidMesh.position.set(0, 0.18, -0.46);
        lidPivot.add(lidMesh);
        const lidTrim = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.1, 1.02), brassMat);
        lidTrim.position.set(0, 0.06, -0.46);
        lidPivot.add(lidTrim);
        group.add(lidPivot);

        // Tangled 3D vines wrapping around the chest!
        const vineWrapGroup = new THREE.Group();
        const wrap1 = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.065, 6, 16), vineMat);
        wrap1.position.set(-0.22, 0.98, 0);
        wrap1.rotation.set(0.2, 0.75, 0.3);
        vineWrapGroup.add(wrap1);
        const wrap2 = new THREE.Mesh(new THREE.TorusGeometry(0.74, 0.06, 6, 16), vineMat);
        wrap2.position.set(0.24, 0.96, 0);
        wrap2.rotation.set(-0.25, -0.65, -0.2);
        vineWrapGroup.add(wrap2);
        group.add(vineWrapGroup);

        // Inner golden key crystal glow (revealed brightly when lid opens!)
        const coreMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });
        const keyCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), coreMat);
        keyCrystal.position.set(0, 1.35, 0);
        group.add(keyCrystal);

        const beaconMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });
        const glowSprite = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: this.lanternGlowTex,
            color: 0xfbbf24,
            transparent: true,
            opacity: 0.85,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
          }),
        );
        glowSprite.scale.set(2.4, 2.4, 1);
        glowSprite.position.set(0, 1.65, 0);
        group.add(glowSprite);

        const gateLight = new THREE.PointLight(0xfbbf24, 3.2, 11, 1.6);
        gateLight.position.set(0, 2.0, -0.6);
        group.add(gateLight);

        const hitMesh = new THREE.Mesh(
          new THREE.BoxGeometry(2.6, 2.4, 2.2),
          new THREE.MeshBasicMaterial({ visible: false }),
        );
        hitMesh.position.set(0, 1.1, 0);
        hitMesh.userData.stageIndex = idx;
        group.add(hitMesh);

        this.scene.add(group);
        this.gates.push({
          stageIndex: idx,
          stageId: stage.id,
          kind: 'chest',
          t,
          group,
          lidPivot,
          vineWrapGroup,
          keyCrystal,
          coreMat,
          beaconMat,
          glowSprite,
          gateLight,
          hitMesh,
          openProgress: 0,
          targetOpen: 0,
          state: 'locked',
          badgeHeight: 2.55,
        });
        return;
      }

      // === TRIAL GATE OR GRAND BOSS VAULT GATE ===
      const isBoss = stage.kind === 'boss';
      const sc = isBoss ? 1.24 : 1.0;

      // Left & right weathered steel-stone pillars
      const pillarGeom = new THREE.BoxGeometry(0.68 * sc, 3.6 * sc, 0.78 * sc);
      const leftPillar = new THREE.Mesh(pillarGeom, pillarMat);
      leftPillar.position.set(-1.75 * sc, 1.75 * sc, 0);
      leftPillar.castShadow = true;
      leftPillar.receiveShadow = true;
      group.add(leftPillar);

      const rightPillar = new THREE.Mesh(pillarGeom, pillarMat);
      rightPillar.position.set(1.75 * sc, 1.75 * sc, 0);
      rightPillar.castShadow = true;
      rightPillar.receiveShadow = true;
      group.add(rightPillar);

      // Overhead heavy mechanical arch beam
      const lintel = new THREE.Mesh(new THREE.BoxGeometry(4.5 * sc, 0.58 * sc, 0.92 * sc), pillarMat);
      lintel.position.set(0, 3.65 * sc, 0);
      lintel.castShadow = true;
      group.add(lintel);

      // Brass trim bands & creeping vines on archway
      const trim = new THREE.Mesh(new THREE.BoxGeometry(4.62 * sc, 0.14 * sc, 0.98 * sc), brassMat);
      trim.position.set(0, 3.36 * sc, 0);
      group.add(trim);

      const vineArc = new THREE.Mesh(new THREE.TorusGeometry(1.1 * sc, 0.08, 6, 14, Math.PI), vineMat);
      vineArc.position.set(-0.9 * sc, 3.35 * sc, -0.45 * sc);
      vineArc.rotation.z = -0.35;
      group.add(vineArc);

      if (stage.hasVines) {
        // Extra hanging vines draping across the doorway for vine-trial gates!
        for (const vx of [-0.7, 0.1, 0.8]) {
          const drape = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.035, 2.8, 5), vineMat);
          drape.position.set(vx, 2.0, -0.32);
          drape.rotation.z = vx * 0.12;
          group.add(drape);
        }
      }

      // Sliding heavy steel barrier doors (left + right halves)
      const doorGeom = new THREE.BoxGeometry(1.42 * sc, 3.25 * sc, 0.28 * sc);
      const leftDoor = new THREE.Mesh(doorGeom, doorMat);
      leftDoor.position.set(-0.72 * sc, 1.62 * sc, 0);
      group.add(leftDoor);

      const rightDoor = new THREE.Mesh(doorGeom, doorMat);
      rightDoor.position.set(0.72 * sc, 1.62 * sc, 0);
      group.add(rightDoor);

      // Central rotating 3D brass lock wheel mounted facing the approaching adventurer
      const wheelGroup = new THREE.Group();
      wheelGroup.position.set(0, 1.65 * sc, -0.24 * sc);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.56 * sc, 0.09 * sc, 8, 18), brassMat);
      wheelGroup.add(rim);
      for (let s = 0; s < 4; s += 1) {
        const spoke = new THREE.Mesh(new THREE.BoxGeometry(1.05 * sc, 0.08 * sc, 0.08 * sc), brassMat);
        spoke.rotation.z = (s * Math.PI) / 4;
        wheelGroup.add(spoke);
      }
      const coreMat = new THREE.MeshBasicMaterial({ color: isBoss ? 0x5eead4 : 0xfbbf24 });
      const coreGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.2 * sc, 0), coreMat);
      wheelGroup.add(coreGem);
      group.add(wheelGroup);

      // Gate point light facing adventurer so it glints off the brass wheel
      const gateLight = new THREE.PointLight(isBoss ? 0x5eead4 : 0xfbbf24, isBoss ? 3.5 : 2.4, 11, 1.6);
      gateLight.position.set(0, 2.3 * sc, -0.95 * sc);
      group.add(gateLight);

      // Top beacon crystal
      const beaconMat = new THREE.MeshBasicMaterial({ color: isBoss ? 0xfbbf24 : 0x5eead4 });
      const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(0.24 * sc, 0), beaconMat);
      beacon.position.set(0, 4.25 * sc, 0);
      group.add(beacon);

      const glowSprite = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: this.emeraldGlowTex,
          color: isBoss ? 0x5eead4 : 0xfbbf24,
          transparent: true,
          opacity: 0.78,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        }),
      );
      glowSprite.scale.set(2.4 * sc, 2.4 * sc, 1);
      glowSprite.position.set(0, 4.25 * sc, 0);
      group.add(glowSprite);

      // Invisible click hitbox covering the gate
      const hitMesh = new THREE.Mesh(
        new THREE.BoxGeometry(4.4 * sc, 4.4 * sc, 2.2),
        new THREE.MeshBasicMaterial({ visible: false }),
      );
      hitMesh.position.set(0, 2.0 * sc, 0);
      hitMesh.userData.stageIndex = idx;
      group.add(hitMesh);

      this.scene.add(group);
      this.gates.push({
        stageIndex: idx,
        stageId: stage.id,
        kind: stage.kind ?? 'trial',
        scaleFactor: sc,
        t,
        group,
        leftDoor,
        rightDoor,
        wheelGroup,
        coreMat,
        beaconMat,
        glowSprite,
        gateLight,
        hitMesh,
        openProgress: 0,
        targetOpen: 0,
        state: 'locked',
        badgeHeight: 4.65 * sc,
      });
    });
  }

  _buildAdventurer() {
    const hero = new THREE.Group();

    const cloakMat = new THREE.MeshStandardMaterial({ color: 0x3b4a3e, roughness: 0.85, flatShading: true });
    const coatMat = new THREE.MeshStandardMaterial({ color: 0x733a2c, roughness: 0.82, flatShading: true });
    const packMat = new THREE.MeshStandardMaterial({ color: 0x5c4328, roughness: 0.88, flatShading: true });
    const bootMat = new THREE.MeshStandardMaterial({ color: 0x241d17, roughness: 0.9 });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xdab392, roughness: 0.75 });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xd4af5e, roughness: 0.35, metalness: 0.85 });

    // Legs (pivoted at hip for walking stride)
    this.leftLeg = new THREE.Group();
    this.leftLeg.position.set(-0.14, 0.62, 0);
    const legMeshL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.62, 0.2), bootMat);
    legMeshL.position.y = -0.31;
    legMeshL.castShadow = true;
    this.leftLeg.add(legMeshL);
    hero.add(this.leftLeg);

    this.rightLeg = new THREE.Group();
    this.rightLeg.position.set(0.14, 0.62, 0);
    const legMeshR = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.62, 0.2), bootMat);
    legMeshR.position.y = -0.31;
    legMeshR.castShadow = true;
    this.rightLeg.add(legMeshR);
    hero.add(this.rightLeg);

    // Body group (for walking bob)
    this.heroBody = new THREE.Group();
    hero.add(this.heroBody);

    // Expedition coat torso
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.34, 0.78, 7), coatMat);
    torso.position.y = 0.98;
    torso.castShadow = true;
    this.heroBody.add(torso);

    // Forest cloak shoulders
    const cape = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.56, 7), cloakMat);
    cape.position.y = 1.24;
    cape.castShadow = true;
    this.heroBody.add(cape);

    // Explorer backpack
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.46, 0.24), packMat);
    pack.position.set(0, 1.08, -0.26);
    pack.castShadow = true;
    this.heroBody.add(pack);

    // Head + explorer hood/hat
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.21, 8, 8), skinMat);
    head.position.y = 1.56;
    head.castShadow = true;
    this.heroBody.add(head);

    const hatBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.36, 0.06, 8), cloakMat);
    hatBrim.position.y = 1.68;
    this.heroBody.add(hatBrim);

    const hatTop = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.28, 7), cloakMat);
    hatTop.position.y = 1.84;
    this.heroBody.add(hatTop);

    // Right arm holding glowing golden lantern forward (matching the bright lantern in screenshot!)
    this.lanternArm = new THREE.Group();
    this.lanternArm.position.set(0.32, 1.24, 0.1);
    const armMesh = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.48), coatMat);
    armMesh.position.set(0, -0.05, 0.22);
    this.lanternArm.add(armMesh);

    const lanternFrame = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.24, 6), brassMat);
    lanternFrame.position.set(0, -0.18, 0.46);
    this.lanternArm.add(lanternFrame);

    const lanternFlame = new THREE.Mesh(
      new THREE.SphereGeometry(0.085, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xfff3c4 }),
    );
    lanternFlame.position.set(0, -0.18, 0.46);
    this.lanternArm.add(lanternFlame);

    // Warm golden volumetric halo around lantern
    this.lanternHalo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this.lanternGlowTex,
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    this.lanternHalo.scale.set(2.4, 2.4, 1);
    this.lanternHalo.position.set(0, -0.16, 0.48);
    this.lanternArm.add(this.lanternHalo);

    // Real dynamic warm golden lantern light casting shadows across mossy rocks & gates!
    this.lanternLight = new THREE.PointLight(0xffd275, 26, 26, 1.35);
    this.lanternLight.position.set(0, 0.25, 0.65);
    this.lanternLight.castShadow = true;
    this.lanternLight.shadow.mapSize.width = 512;
    this.lanternLight.shadow.mapSize.height = 512;
    this.lanternArm.add(this.lanternLight);

    this.heroBody.add(this.lanternArm);

    hero.scale.setScalar(0.94);
    this.adventurer = hero;
    this.scene.add(hero);
  }

  _buildFireflies() {
    const count = 340;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const rand = mulberry32(777);
    const cMint = new THREE.Color(0x6ee7b7);
    const cGold = new THREE.Color(0xfbbf24);

    for (let i = 0; i < count; i += 1) {
      const t = rand();
      const pt = this.curve.getPointAt(t);
      positions[i * 3] = pt.x + (rand() - 0.5) * 18;
      positions[i * 3 + 1] = pt.y + 0.5 + rand() * 5.2;
      positions[i * 3 + 2] = pt.z + (rand() - 0.5) * 8;
      const c = rand() > 0.65 ? cGold : cMint;
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const mat = new THREE.PointsMaterial({
      size: 0.24,
      map: this.emeraldGlowTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.fireflies = new THREE.Points(geom, mat);
    this.scene.add(this.fireflies);
  }

  _buildFlare() {
    // Interactive 3D forest flare light triggered by the bottom-left FLARE/PULSE button!
    this.flareTimer = 0;
    this.flareLight = new THREE.PointLight(0x5eead4, 0, 32, 1.3);
    this.scene.add(this.flareLight);

    this.flareSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this.emeraldGlowTex,
        color: 0x6ee7b7,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    this.flareSprite.scale.set(4.5, 4.5, 1);
    this.scene.add(this.flareSprite);
  }

  fireFlare() {
    this.flareTimer = 4.0;
    const aheadT = Math.min(0.96, this.currentT + 0.11);
    const pos = this.curve.getPointAt(aheadT);
    this.flareLight.position.set(pos.x, pos.y + 3.2, pos.z);
    this.flareSprite.position.copy(this.flareLight.position);
  }

  getStandT(stageIndex) {
    return Math.max(0.03, this.gateTs[stageIndex] - this.standOffsetT);
  }

  isAtGate(stageIndex) {
    return Math.abs(this.currentT - this.getStandT(stageIndex)) < 0.014 && !this.isWalking;
  }

  getRemainingStepsToGate(stageIndex) {
    const dist = Math.max(0, this.getStandT(stageIndex) - this.currentT);
    return Math.ceil(dist / this.stepStrideT);
  }

  syncProgress(clearedIds, nextIndex, { startFromClearedIndex = null } = {}) {
    this.gates.forEach((g, idx) => {
      const cleared = clearedIds.has(g.stageId);
      const isNext = idx === nextIndex;
      g.state = cleared ? 'cleared' : isNext ? 'current' : 'locked';
      g.targetOpen = cleared ? 1 : 0;

      if (cleared) {
        g.coreMat.color.setHex(0x4ade80);
        g.beaconMat.color.setHex(0x4ade80);
        g.glowSprite.material.color.setHex(0x4ade80);
        g.gateLight.color.setHex(0x4ade80);
        g.gateLight.intensity = 2.6;
      } else if (isNext) {
        g.coreMat.color.setHex(0xfbbf24);
        g.beaconMat.color.setHex(0x5eead4);
        g.glowSprite.material.color.setHex(0xfbbf24);
        g.gateLight.color.setHex(0xfbbf24);
        g.gateLight.intensity = 3.4;
      } else {
        g.coreMat.color.setHex(0x4b5563);
        g.beaconMat.color.setHex(0x2dd4bf);
        g.glowSprite.material.color.setHex(0x134e4a);
        g.gateLight.color.setHex(0x2dd4bf);
        g.gateLight.intensity = 0.8;
      }
    });

    if (startFromClearedIndex !== null) {
      // Place adventurer just behind the gate they just unlocked so THEY walk through it step-by-step!
      const startT = this.getStandT(startFromClearedIndex);
      this.currentT = startT;
      this.targetT = startT;
      this.isWalking = false;
      this.onArriveCallback = null;
      this._placeAdventurerAt(this.currentT, 0);
      this.camFocus.copy(this.curve.getPointAt(this.currentT));
    }
  }

  /**
   * Advances the adventurer by one physical step forward along the ridge toward nextGateIndex.
   * Returns true if the step moved forward, false if already arrived at the gate.
   */
  advanceOneStep(footSide, maxStageIndex) {
    const maxT = this.getStandT(maxStageIndex);
    if (this.targetT >= maxT - 0.004) {
      return false;
    }
    this.targetT = Math.min(maxT, this.targetT + this.stepStrideT);
    this.isWalking = true;
    this.onArriveCallback = null;
    this.stepsCount += 1;
    this._stepSwingDir = footSide === 'left' ? 1 : -1;
    return true;
  }

  walkToStage(stageIndex, onArrive = null) {
    const destT = this.getStandT(stageIndex);
    if (Math.abs(destT - this.currentT) < 0.01) {
      this.isWalking = false;
      if (onArrive) onArrive();
      return;
    }
    this.targetT = destT;
    this.isWalking = true;
    this.onArriveCallback = onArrive;
  }

  _placeAdventurerAt(t, walkPhase) {
    const pos = this.curve.getPointAt(t);
    const ahead = this.curve.getPointAt(Math.min(0.999, t + 0.01));
    this.adventurer.position.set(pos.x, pos.y + 0.06, pos.z);
    this.adventurer.lookAt(ahead.x, pos.y + 0.06, ahead.z);

    if (walkPhase > 0) {
      const swing = Math.sin(walkPhase) * 0.65;
      this.leftLeg.rotation.x = swing;
      this.rightLeg.rotation.x = -swing;
      this.heroBody.position.y = Math.abs(Math.sin(walkPhase)) * 0.1;
      this.lanternArm.rotation.x = Math.cos(walkPhase) * 0.15;
    } else {
      this.leftLeg.rotation.x *= 0.85;
      this.rightLeg.rotation.x *= 0.85;
      this.heroBody.position.y = Math.sin(this.time * 2.2) * 0.025;
      this.lanternArm.rotation.x = Math.sin(this.time * 1.8) * 0.05;
    }
  }

  _updateCamera(lerpFactor) {
    const heroPos = this.adventurer.position;
    this.camFocus.lerp(heroPos, lerpFactor);

    // Elevated oblique angle -> ridge flows from bottom-left toward top-right (just like screenshot!)
    const px = this.pointer.x * 1.1;
    const py = this.pointer.y * 0.7;
    const desiredCamPos = new THREE.Vector3(
      this.camFocus.x - 12.2 + px,
      this.camFocus.y + 12.6 - py,
      this.camFocus.z + 13.4,
    );
    this.camera.position.lerp(desiredCamPos, lerpFactor);
    this.camera.lookAt(
      this.camFocus.x + 1.2,
      this.camFocus.y + 0.9,
      this.camFocus.z - 3.0,
    );
  }

  setPointer(clientX, clientY) {
    const nx = (clientX / window.innerWidth) * 2 - 1;
    const ny = -(clientY / window.innerHeight) * 2 + 1;
    this.pointer.x = nx;
    this.pointer.y = ny;

    if (!this.active) return -1;
    this.raycaster.setFromCamera(new THREE.Vector2(nx, ny), this.camera);
    const hits = this.raycaster.intersectObjects(this.gates.map((g) => g.hitMesh));
    this.hoveredStageIndex = hits.length > 0 ? hits[0].object.userData.stageIndex : -1;
    return this.hoveredStageIndex;
  }

  pickGateAt(clientX, clientY) {
    const idx = this.setPointer(clientX, clientY);
    return idx;
  }

  getProjectedAnchors() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const project = (worldPos) => {
      const v = worldPos.clone().project(this.camera);
      const visible = v.z > -1 && v.z < 1 && v.x > -1.15 && v.x < 1.15 && v.y > -1.15 && v.y < 1.15;
      return {
        x: (v.x * 0.5 + 0.5) * w,
        y: (-v.y * 0.5 + 0.5) * h,
        visible,
      };
    };

    // Footprint anchor placed neatly right beside/in front of the adventurer
    const footT = Math.min(0.95, this.currentT + 0.014);
    const footWorld = this.curve.getPointAt(footT);
    footWorld.y += 0.1;

    const gateAnchors = this.gates.map((g) => {
      const top = g.group.position.clone();
      top.y += g.badgeHeight ?? 4.65;
      return {
        stageIndex: g.stageIndex,
        stageId: g.stageId,
        kind: g.kind,
        state: g.state,
        ...project(top),
      };
    });

    return {
      footprint: project(footWorld),
      gates: gateAnchors,
    };
  }

  getDistanceMeters() {
    return Math.round(this.currentT * 200);
  }

  resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  update(dt) {
    if (!this.active) return;
    this.time += dt;

    // Lantern warm flicker
    const flicker = 1 + Math.sin(this.time * 9.5) * 0.05 + Math.sin(this.time * 17.3) * 0.03;
    this.lanternLight.intensity = 26 * flicker;
    this.lanternHalo.scale.set(2.85 * flicker, 2.85 * flicker, 1);

    // Adventurer walking along ridge spline
    if (this.isWalking) {
      const diff = this.targetT - this.currentT;
      const speed = 0.058; // brisk responsive stride scaled for 12-stage ridge
      const step = Math.sign(diff) * Math.min(Math.abs(diff), speed * dt);
      this.currentT += step;
      this._walkPhase += dt * 13 * this._stepSwingDir;
      this._placeAdventurerAt(this.currentT, this._walkPhase);

      if (Math.abs(this.targetT - this.currentT) < 0.002) {
        this.currentT = this.targetT;
        this.isWalking = false;
        this._placeAdventurerAt(this.currentT, 0);
        const cb = this.onArriveCallback;
        this.onArriveCallback = null;
        if (cb) cb();
      }
    } else {
      this._placeAdventurerAt(this.currentT, 0);
    }

    // Animate gate doors sliding open OR treasure chest lids swinging open!
    for (const g of this.gates) {
      g.openProgress += (g.targetOpen - g.openProgress) * Math.min(1, dt * 3.2);

      if (g.kind === 'chest') {
        // Hinged chest lid swings open + vine wraps shrink away + golden key crystal floats!
        g.lidPivot.rotation.x = g.openProgress * 1.35;
        const vineScale = Math.max(0.01, 1 - g.openProgress);
        g.vineWrapGroup.scale.setScalar(vineScale);
        g.vineWrapGroup.visible = g.openProgress < 0.92;
        g.keyCrystal.rotation.y = this.time * 2.2;
        g.keyCrystal.position.y = 1.25 + g.openProgress * 0.55 + Math.sin(this.time * 3) * 0.08;
        g.keyCrystal.visible = g.openProgress > 0.15;
      } else {
        const sc = g.scaleFactor ?? 1;
        const slide = g.openProgress * 1.18 * sc;
        g.leftDoor.position.x = -0.72 * sc - slide;
        g.rightDoor.position.x = 0.72 * sc + slide;
        g.wheelGroup.position.x = slide * 1.05;
        g.wheelGroup.rotation.z = g.state === 'cleared'
          ? this.time * 0.9
          : g.state === 'current'
            ? Math.sin(this.time * 1.8) * 0.25
            : 0;
      }

      if (g.state === 'current') {
        const pulse = 0.8 + Math.sin(this.time * 3.4) * 0.25;
        g.glowSprite.scale.set(2.5 * pulse, 2.5 * pulse, 1);
        g.gateLight.intensity = 3.2 * pulse;
      }
    }

    // Gentle firefly drift
    const fPos = this.fireflies.geometry.attributes.position;
    for (let i = 0; i < fPos.count; i += 1) {
      const y = fPos.getY(i) + Math.sin(this.time * 1.4 + i) * dt * 0.16;
      fPos.setY(i, y);
    }
    fPos.needsUpdate = true;

    // Flare animation
    if (this.flareTimer > 0) {
      this.flareTimer = Math.max(0, this.flareTimer - dt);
      const alpha = Math.min(1, this.flareTimer / 1.2);
      this.flareLight.intensity = 28 * alpha;
      this.flareSprite.material.opacity = 0.9 * alpha;
      this.flareLight.position.y += dt * 0.25;
      this.flareSprite.position.copy(this.flareLight.position);
    } else {
      this.flareLight.intensity = 0;
      this.flareSprite.material.opacity = 0;
    }

    this._updateCamera(Math.min(1, dt * 4.2));
    this.renderer.render(this.scene, this.camera);
  }
}
