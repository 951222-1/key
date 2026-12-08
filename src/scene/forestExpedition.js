import * as THREE from 'three';
import { MAZE_NODES, NODE_MAP, getAllEdges } from '../game/mazeGraph.js';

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
  tex.repeat.set(8, 8);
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
  constructor(canvas) {
    this.canvas = canvas;
    this.nodes = MAZE_NODES;
    this.nodeMap = NODE_MAP;
    this.edges = getAllEdges();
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
    this.renderer.toneMappingExposure = 1.2;

    // Scene + Deep Misty Forest Fog
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x050a09);
    this.scene.fog = new THREE.FogExp2(0x060c0a, 0.024);

    // Camera
    this.camera = new THREE.PerspectiveCamera(40, window.innerWidth / window.innerHeight, 0.5, 190);

    this.hemi = new THREE.HemisphereLight(0x4b7f72, 0x08100d, 0.95);
    this.scene.add(this.hemi);

    this.moon = new THREE.DirectionalLight(0x7ab8aa, 0.78);
    this.moon.position.set(-22, 36, 16);
    this.scene.add(this.moon);

    this.bumpTex = createNoiseBumpTexture();
    this.lanternGlowTex = createGlowSpriteTexture('rgba(255, 240, 190, 0.95)', 'rgba(251, 191, 36, 0.35)');
    this.emeraldGlowTex = createGlowSpriteTexture('rgba(167, 243, 208, 0.95)', 'rgba(52, 211, 153, 0.32)');
    this.coralGlowTex = createGlowSpriteTexture('rgba(254, 205, 211, 0.95)', 'rgba(251, 113, 133, 0.35)');

    this.nodeVisuals = new Map();
    this.clueGroups = new Map(); // junction branch golden firefly breadcrumbs
    this.clickableMeshes = [];

    this._buildAbyssFloor();
    this._buildCorridorsAndProps();
    this._buildNodeStructures();
    this._buildAdventurer();
    this._buildFireflies();
    this._buildFlare();

    // Graph traversal state
    this.atNodeId = 'START';
    this.fromNodeId = 'START';
    this.toNodeId = 'START';
    this.edgeT = 0; // 0..1 when traversing fromNodeId -> toNodeId
    this.targetEdgeT = 0;
    this.isWalking = false;
    this.onArriveNode = null;
    this.stepsCount = 0;
    this._walkPhase = 0;
    this._stepSwingDir = 1;
    this.hasLanternUpgrade = false;
    this.gameCompleted = false;
    this.endingMode = null; // 'A' | 'B' | 'C' | null

    // Facing vector for smooth adventurer & camera guidance
    this.heroPos = this._vec(this.nodeMap.START.pos);
    this.facingDir = new THREE.Vector3(0, 0, -1);
    this.camFocus = this.heroPos.clone();
    this.pointer = { x: 0, y: 0 };
    this.raycaster = new THREE.Raycaster();
    this.hoveredNodeId = null;

    this._syncAdventurerTransform(0);
    this._updateCamera(1);
  }

  _vec(arr) {
    return new THREE.Vector3(arr[0], arr[1], arr[2]);
  }

  _buildAbyssFloor() {
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(320, 380),
      new THREE.MeshStandardMaterial({ color: 0x050a08, roughness: 0.98 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(35, -4.5, -125);
    this.scene.add(floor);
  }

  _buildCorridorsAndProps() {
    const rand = mulberry32(2026);
    const roadMat = new THREE.MeshStandardMaterial({
      color: 0x26342e,
      roughness: 0.9,
      metalness: 0.1,
      bumpMap: this.bumpTex,
      bumpScale: 0.22,
      flatShading: true,
    });
    const cliffMat = new THREE.MeshStandardMaterial({
      color: 0x111a16,
      roughness: 0.96,
      flatShading: true,
    });
    const stoneMat = new THREE.MeshStandardMaterial({
      color: 0x314039,
      roughness: 0.86,
      flatShading: true,
    });
    const mazeWallMat = new THREE.MeshStandardMaterial({
      color: 0x1e2925,
      roughness: 0.9,
      metalness: 0.16,
      flatShading: true,
    });
    const vineMat = new THREE.MeshStandardMaterial({ color: 0x1c4729, roughness: 0.9 });
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x1a1c19, roughness: 0.96, flatShading: true });
    const leafMat1 = new THREE.MeshStandardMaterial({ color: 0x0e2219, roughness: 0.9, flatShading: true });
    const leafMat2 = new THREE.MeshStandardMaterial({ color: 0x153425, roughness: 0.88, flatShading: true });
    const glowFloraMat = new THREE.MeshBasicMaterial({ color: 0x6ee7b7 });
    const glowGoldMat = new THREE.MeshBasicMaterial({ color: 0xfcd34d });

    // Circular stone plaza pads at every node (especially nice at Junctions & Chests!)
    for (const n of this.nodes) {
      const p = this._vec(n.pos);
      const padR = n.kind === 'junction' ? 3.2 : n.kind === 'boss' ? 3.6 : 2.7;
      const pad = new THREE.Mesh(
        new THREE.CylinderGeometry(padR, padR + 1.4, 5.2, 8),
        roadMat,
      );
      pad.position.set(p.x, p.y - 2.6, p.z);
      pad.receiveShadow = true;
      this.scene.add(pad);
    }

    // Build raised 3D corridor bridges + trees / stone maze walls along every edge
    for (const [uId, vId, dirType] of this.edges) {
      const u = this.nodeMap[uId];
      const v = this.nodeMap[vId];
      const pA = this._vec(u.pos);
      const pB = this._vec(v.pos);
      const diff = pB.clone().sub(pA);
      const len = diff.length();
      const mid = pA.clone().addScaledVector(diff, 0.5);
      const angleY = Math.atan2(diff.x, diff.z);
      const isMazeArea = u.pos[2] <= -108 || v.pos[2] <= -108;
      const isBrokenBridgeEdge = vId === 'R1';

      // Causeway deck (skip last half of R1 approach because R1 has its own movable bridge!)
      const deckLen = isBrokenBridgeEdge ? len * 0.55 : len;
      const deckPos = isBrokenBridgeEdge ? pA.clone().addScaledVector(diff, 0.275) : mid;

      const deck = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.6, deckLen), roadMat);
      deck.position.set(deckPos.x, deckPos.y - 0.3, deckPos.z);
      deck.rotation.y = angleY;
      deck.receiveShadow = true;
      this.scene.add(deck);

      // Sloped dark rock skirt underneath causeway
      const skirt = new THREE.Mesh(new THREE.BoxGeometry(5.6, 5.0, deckLen * 0.98), cliffMat);
      skirt.position.set(deckPos.x, deckPos.y - 3.0, deckPos.z);
      skirt.rotation.y = angleY;
      this.scene.add(skirt);

      // Stepping stones & glowing edge fungi along the corridor
      const steps = Math.max(4, Math.floor(deckLen / 2.2));
      const perp = new THREE.Vector3(Math.cos(angleY), 0, -Math.sin(angleY));
      for (let i = 1; i < steps; i += 1) {
        const frac = i / steps;
        const sp = pA.clone().addScaledVector(diff, isBrokenBridgeEdge ? frac * 0.52 : frac);
        const stone = new THREE.Mesh(
          new THREE.CylinderGeometry(0.45 + rand() * 0.25, 0.55 + rand() * 0.25, 0.14, 6),
          stoneMat,
        );
        stone.position.set(sp.x + (rand() - 0.5) * 0.7, sp.y + 0.03, sp.z + (rand() - 0.5) * 0.7);
        stone.rotation.y = rand() * Math.PI;
        stone.receiveShadow = true;
        this.scene.add(stone);

        // Glowing teal mushrooms on edges
        if (rand() > 0.35) {
          const side = rand() > 0.5 ? 1 : -1;
          const fx = sp.x + perp.x * side * (1.5 + rand() * 0.4);
          const fz = sp.z + perp.z * side * (1.5 + rand() * 0.4);
          for (let k = 0; k < 2; k += 1) {
            const cap = new THREE.Mesh(
              new THREE.SphereGeometry(0.065 + rand() * 0.04, 6, 5),
              glowFloraMat,
            );
            cap.position.set(fx + (rand() - 0.5) * 0.35, sp.y + 0.12, fz + (rand() - 0.5) * 0.35);
            this.scene.add(cap);
          }
        }
      }

      // Flanking environment: Stone Maze Walls in Act II, Ancient Pine Trees everywhere!
      const wallCount = Math.max(2, Math.floor(len / 4.2));
      for (let i = 1; i < wallCount; i += 1) {
        const frac = i / wallCount;
        const wp = pA.clone().addScaledVector(diff, frac);

        if (isMazeArea && !isBrokenBridgeEdge) {
          for (const side of [-1, 1]) {
            const wH = 2.4 + rand() * 1.4;
            const wall = new THREE.Mesh(new THREE.BoxGeometry(0.85, wH, 3.4), mazeWallMat);
            wall.position.set(
              wp.x + perp.x * side * 2.55,
              wp.y + wH * 0.45 - 0.2,
              wp.z + perp.z * side * 2.55,
            );
            wall.rotation.y = angleY + (rand() - 0.5) * 0.1;
            wall.castShadow = true;
            wall.receiveShadow = true;
            this.scene.add(wall);

            if (rand() > 0.45) {
              const drape = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.035, wH * 0.85, 5), vineMat);
              drape.position.set(
                wall.position.x - perp.x * side * 0.45,
                wall.position.y,
                wall.position.z - perp.z * side * 0.45,
              );
              this.scene.add(drape);
            }
          }
        }

        // Tall dark pine trees framing outer edges
        for (const side of [-1, 1]) {
          if (rand() < 0.22) continue;
          const dist = (isMazeArea ? 5.2 : 3.6) + rand() * 7.5;
          const tx = wp.x + perp.x * side * dist;
          const tz = wp.z + perp.z * side * dist;
          const tree = new THREE.Group();
          const sc = 0.8 + rand() * 1.1;
          const trunkH = 3.2 * sc;
          const trunk = new THREE.Mesh(
            new THREE.CylinderGeometry(0.14 * sc, 0.3 * sc, trunkH, 6),
            trunkMat,
          );
          trunk.position.y = trunkH * 0.5;
          tree.add(trunk);
          for (let tIdx = 0; tIdx < 3; tIdx += 1) {
            const cone = new THREE.Mesh(
              new THREE.ConeGeometry((1.8 - tIdx * 0.4) * sc, (2.3 - tIdx * 0.28) * sc, 6),
              tIdx % 2 === 0 ? leafMat1 : leafMat2,
            );
            cone.position.y = trunkH * 0.78 + tIdx * 1.1 * sc;
            tree.add(cone);
          }
          tree.position.set(tx, wp.y - 2.2, tz);
          this.scene.add(tree);
        }
      }

      // Golden firefly breadcrumb trail along junction branches leading to unopened chests!
      if (dirType === 'left' || dirType === 'right') {
        const clueGroup = new THREE.Group();
        for (let b = 1; b <= 4; b += 1) {
          const bp = pA.clone().addScaledVector(diff, b * 0.14);
          const orb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 6, 6), glowGoldMat);
          orb.position.set(bp.x, bp.y + 0.45 + (b % 2) * 0.22, bp.z);
          clueGroup.add(orb);
        }
        this.scene.add(clueGroup);
        this.clueGroups.set(`${uId}->${vId}`, clueGroup);
      }
    }
  }

  _buildNodeStructures() {
    const pillarMat = new THREE.MeshStandardMaterial({
      color: 0x26312d,
      roughness: 0.78,
      metalness: 0.45,
      flatShading: true,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xa6833f,
      roughness: 0.4,
      metalness: 0.85,
    });
    const doorMat = new THREE.MeshStandardMaterial({
      color: 0x1d2623,
      roughness: 0.62,
      metalness: 0.72,
    });
    const vineMat = new THREE.MeshStandardMaterial({ color: 0x1d4728, roughness: 0.9 });
    const chestWoodMat = new THREE.MeshStandardMaterial({
      color: 0x3d2b1d,
      roughness: 0.82,
      metalness: 0.22,
      flatShading: true,
    });

    for (const node of this.nodes) {
      if (node.kind === 'start') continue;

      const pt = this._vec(node.pos);
      // Orient structure facing toward its incoming 'back' node
      let angleY = Math.PI;
      if (node.back && this.nodeMap[node.back]) {
        const backPt = this._vec(this.nodeMap[node.back].pos);
        const dirToFront = pt.clone().sub(backPt);
        angleY = Math.atan2(dirToFront.x, dirToFront.z);
      }

      const group = new THREE.Group();
      group.position.copy(pt);
      group.rotation.y = angleY;

      if (node.kind === 'junction') {
        // Carved mossy stone signpost pillar in the middle of the fork
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.42, 2.2, 6), pillarMat);
        post.position.set(0, 1.1, 1.3);
        group.add(post);

        const cap = new THREE.Mesh(new THREE.OctahedronGeometry(0.26, 0), new THREE.MeshBasicMaterial({ color: 0x5eead4 }));
        cap.position.set(0, 2.45, 1.3);
        group.add(cap);

        const light = new THREE.PointLight(0x5eead4, 2.2, 10, 1.6);
        light.position.set(0, 2.5, 1.3);
        group.add(light);

        this.scene.add(group);
        this.nodeVisuals.set(node.id, { node, kind: 'junction', group, light, badgeHeight: 3.1 });
        continue;
      }

      if (node.kind === 'chest') {
        const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.4, 0.42, 8), pillarMat);
        pedestal.position.y = 0.21;
        group.add(pedestal);

        const chestBase = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.78, 0.96), chestWoodMat);
        chestBase.position.y = 0.8;
        chestBase.castShadow = true;
        group.add(chestBase);

        for (const bx of [-0.52, 0.52]) {
          const band = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.82, 1.02), brassMat);
          band.position.set(bx, 0.8, 0);
          group.add(band);
        }

        const lidPivot = new THREE.Group();
        lidPivot.position.set(0, 1.18, 0.46);
        const lidMesh = new THREE.Mesh(new THREE.BoxGeometry(1.54, 0.36, 0.98), chestWoodMat);
        lidMesh.position.set(0, 0.18, -0.46);
        lidPivot.add(lidMesh);
        const lidTrim = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.1, 1.02), brassMat);
        lidTrim.position.set(0, 0.06, -0.46);
        lidPivot.add(lidTrim);
        group.add(lidPivot);

        const vineWrapGroup = new THREE.Group();
        if (node.hasVines) {
          const wrap1 = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.065, 6, 16), vineMat);
          wrap1.position.set(-0.22, 0.98, 0);
          wrap1.rotation.set(0.2, 0.75, 0.3);
          vineWrapGroup.add(wrap1);
          const wrap2 = new THREE.Mesh(new THREE.TorusGeometry(0.74, 0.06, 6, 16), vineMat);
          wrap2.position.set(0.24, 0.96, 0);
          wrap2.rotation.set(-0.25, -0.65, -0.2);
          vineWrapGroup.add(wrap2);
        }
        group.add(vineWrapGroup);

        const coreMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });
        const keyCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.25, 0), coreMat);
        keyCrystal.position.set(0, 1.35, 0);
        group.add(keyCrystal);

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
        glowSprite.position.set(0, 1.7, 0);
        group.add(glowSprite);

        const light = new THREE.PointLight(0xfbbf24, 3.2, 12, 1.5);
        light.position.set(0, 2.0, -0.6);
        group.add(light);

        const hitMesh = new THREE.Mesh(new THREE.BoxGeometry(2.8, 2.6, 2.4), new THREE.MeshBasicMaterial({ visible: false }));
        hitMesh.position.set(0, 1.1, 0);
        hitMesh.userData.nodeId = node.id;
        group.add(hitMesh);
        this.clickableMeshes.push(hitMesh);

        this.scene.add(group);
        this.nodeVisuals.set(node.id, {
          node,
          kind: 'chest',
          group,
          lidPivot,
          vineWrapGroup,
          keyCrystal,
          coreMat,
          glowSprite,
          light,
          openProgress: 0,
          targetOpen: 0,
          badgeHeight: 2.6,
        });
        continue;
      }

      if (node.kind === 'repair') {
        // Broken Gear Bridge (R1)! Hinged bridge slab raises up when broken, lowers flat when repaired!
        const bridgePivot = new THREE.Group();
        bridgePivot.position.set(0, 0, -1.6);
        const slab = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.55, 7.2), pillarMat);
        slab.position.set(0, -0.25, -3.6);
        slab.receiveShadow = true;
        bridgePivot.add(slab);
        const railL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.6, 7.2), brassMat);
        railL.position.set(-1.6, 0.3, -3.6);
        bridgePivot.add(railL);
        const railR = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.6, 7.2), brassMat);
        railR.position.set(1.6, 0.3, -3.6);
        bridgePivot.add(railR);
        group.add(bridgePivot);

        // Damaged Gearbox Console beside the bridge
        const consoleBox = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.6, 0.9), pillarMat);
        consoleBox.position.set(-1.95, 0.8, -1.6);
        group.add(consoleBox);

        const wheelGroup = new THREE.Group();
        wheelGroup.position.set(-1.95, 1.1, -2.1);
        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.08, 8, 16), brassMat);
        wheelGroup.add(rim);
        group.add(wheelGroup);

        const glowSprite = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: this.coralGlowTex,
            color: 0xfb7185,
            transparent: true,
            opacity: 0.9,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
          }),
        );
        glowSprite.scale.set(2.5, 2.5, 1);
        glowSprite.position.set(-1.95, 2.1, -1.6);
        group.add(glowSprite);

        const light = new THREE.PointLight(0xfb7185, 3.8, 12, 1.5);
        light.position.set(-1.5, 2.2, -2.2);
        group.add(light);

        const hitMesh = new THREE.Mesh(new THREE.BoxGeometry(4.5, 3.2, 4.5), new THREE.MeshBasicMaterial({ visible: false }));
        hitMesh.position.set(0, 1.4, -2.0);
        hitMesh.userData.nodeId = node.id;
        group.add(hitMesh);
        this.clickableMeshes.push(hitMesh);

        this.scene.add(group);
        this.nodeVisuals.set(node.id, {
          node,
          kind: 'repair',
          group,
          bridgePivot,
          wheelGroup,
          glowSprite,
          light,
          openProgress: 0,
          targetOpen: 0,
          badgeHeight: 3.1,
        });
        continue;
      }

      // === TRIAL GATE OR GRAND BOSS VAULT GATE ===
      const isBoss = node.kind === 'boss';
      const sc = isBoss ? 1.24 : 1.0;

      const pillarGeom = new THREE.BoxGeometry(0.68 * sc, 3.6 * sc, 0.78 * sc);
      const leftPillar = new THREE.Mesh(pillarGeom, pillarMat);
      leftPillar.position.set(-1.75 * sc, 1.75 * sc, 0);
      leftPillar.castShadow = true;
      group.add(leftPillar);

      const rightPillar = new THREE.Mesh(pillarGeom, pillarMat);
      rightPillar.position.set(1.75 * sc, 1.75 * sc, 0);
      rightPillar.castShadow = true;
      group.add(rightPillar);

      const lintel = new THREE.Mesh(new THREE.BoxGeometry(4.5 * sc, 0.58 * sc, 0.92 * sc), pillarMat);
      lintel.position.set(0, 3.65 * sc, 0);
      group.add(lintel);

      const trim = new THREE.Mesh(new THREE.BoxGeometry(4.62 * sc, 0.14 * sc, 0.98 * sc), brassMat);
      trim.position.set(0, 3.36 * sc, 0);
      group.add(trim);

      if (node.hasVines) {
        for (const vx of [-0.7, 0.1, 0.8]) {
          const drape = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.035, 2.8, 5), vineMat);
          drape.position.set(vx, 2.0, -0.32);
          drape.rotation.z = vx * 0.12;
          group.add(drape);
        }
      }

      const doorGeom = new THREE.BoxGeometry(1.42 * sc, 3.25 * sc, 0.28 * sc);
      const leftDoor = new THREE.Mesh(doorGeom, doorMat);
      leftDoor.position.set(-0.72 * sc, 1.62 * sc, 0);
      group.add(leftDoor);

      const rightDoor = new THREE.Mesh(doorGeom, doorMat);
      rightDoor.position.set(0.72 * sc, 1.62 * sc, 0);
      group.add(rightDoor);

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

      // Final Sanctum giant Emerald Clockwork Heart standing behind B3!
      let heartGroup = null;
      if (node.isFinal) {
        heartGroup = new THREE.Group();
        heartGroup.position.set(0, 3.1, 4.6);
        const hRing1 = new THREE.Mesh(new THREE.TorusGeometry(1.9, 0.14, 8, 24), brassMat);
        const hRing2 = new THREE.Mesh(new THREE.TorusGeometry(1.3, 0.1, 8, 20), brassMat);
        hRing2.rotation.x = Math.PI / 3;
        const hCore = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.75, 0),
          new THREE.MeshBasicMaterial({ color: 0x4ade80 }),
        );
        const hLight = new THREE.PointLight(0x4ade80, 6, 28, 1.2);
        heartGroup.add(hRing1, hRing2, hCore, hLight);
        group.add(heartGroup);
      }

      const light = new THREE.PointLight(isBoss ? 0x5eead4 : 0xfbbf24, isBoss ? 3.8 : 2.5, 12, 1.6);
      light.position.set(0, 2.3 * sc, -0.95 * sc);
      group.add(light);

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

      const hitMesh = new THREE.Mesh(
        new THREE.BoxGeometry(4.4 * sc, 4.4 * sc, 2.4),
        new THREE.MeshBasicMaterial({ visible: false }),
      );
      hitMesh.position.set(0, 2.0 * sc, 0);
      hitMesh.userData.nodeId = node.id;
      group.add(hitMesh);
      this.clickableMeshes.push(hitMesh);

      this.scene.add(group);
      this.nodeVisuals.set(node.id, {
        node,
        kind: node.kind,
        scaleFactor: sc,
        group,
        leftDoor,
        rightDoor,
        wheelGroup,
        heartGroup,
        coreMat,
        beaconMat,
        glowSprite,
        light,
        openProgress: 0,
        targetOpen: 0,
        badgeHeight: 4.65 * sc,
      });
    }
  }

  _buildAdventurer() {
    const hero = new THREE.Group();
    const cloakMat = new THREE.MeshStandardMaterial({ color: 0x3b4a3e, roughness: 0.85, flatShading: true });
    const coatMat = new THREE.MeshStandardMaterial({ color: 0x733a2c, roughness: 0.82, flatShading: true });
    const packMat = new THREE.MeshStandardMaterial({ color: 0x5c4328, roughness: 0.88, flatShading: true });
    const bootMat = new THREE.MeshStandardMaterial({ color: 0x241d17, roughness: 0.9 });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xdab392, roughness: 0.75 });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xd4af5e, roughness: 0.35, metalness: 0.85 });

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

    this.heroBody = new THREE.Group();
    hero.add(this.heroBody);

    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.34, 0.78, 7), coatMat);
    torso.position.y = 0.98;
    torso.castShadow = true;
    this.heroBody.add(torso);

    const cape = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.56, 7), cloakMat);
    cape.position.y = 1.24;
    cape.castShadow = true;
    this.heroBody.add(cape);

    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.46, 0.24), packMat);
    pack.position.set(0, 1.08, -0.26);
    pack.castShadow = true;
    this.heroBody.add(pack);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.21, 8, 8), skinMat);
    head.position.y = 1.56;
    this.heroBody.add(head);

    const hatBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.36, 0.06, 8), cloakMat);
    hatBrim.position.y = 1.68;
    this.heroBody.add(hatBrim);

    const hatTop = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.28, 7), cloakMat);
    hatTop.position.y = 1.84;
    this.heroBody.add(hatTop);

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

    this.lanternHalo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this.lanternGlowTex,
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    this.lanternHalo.scale.set(2.6, 2.6, 1);
    this.lanternHalo.position.set(0, -0.16, 0.48);
    this.lanternArm.add(this.lanternHalo);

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
    const count = 420;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const rand = mulberry32(999);
    const cMint = new THREE.Color(0x6ee7b7);
    const cGold = new THREE.Color(0xfbbf24);

    for (let i = 0; i < count; i += 1) {
      const n = this.nodes[Math.floor(rand() * this.nodes.length)];
      positions[i * 3] = n.pos[0] + (rand() - 0.5) * 24;
      positions[i * 3 + 1] = n.pos[1] + 0.6 + rand() * 5.8;
      positions[i * 3 + 2] = n.pos[2] + (rand() - 0.5) * 20;
      const c = rand() > 0.62 ? cGold : cMint;
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const mat = new THREE.PointsMaterial({
      size: 0.25,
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
    this.flareTimer = 0;
    this.flareLight = new THREE.PointLight(0x5eead4, 0, 38, 1.25);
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
    this.flareTimer = this.hasLanternUpgrade ? 5.2 : 4.0;
    const ahead = this.heroPos.clone().addScaledVector(this.facingDir, 8);
    this.flareLight.position.set(ahead.x, ahead.y + 3.4, ahead.z);
    this.flareSprite.position.copy(this.flareLight.position);
  }

  // Stand slightly in front of a gate/chest so adventurer doesn't clip inside the closed door!
  _getStandPosition(nodeId, approachFromId = null) {
    const node = this.nodeMap[nodeId];
    const p = this._vec(node.pos);
    if (node.kind === 'start' || node.kind === 'junction') return p;
    const refId = approachFromId ?? node.back;
    if (refId && this.nodeMap[refId]) {
      const refPt = this._vec(this.nodeMap[refId].pos);
      const backDir = refPt.sub(p).normalize();
      const standDist = node.kind === 'chest' ? 2.4 : node.kind === 'repair' ? 4.2 : 2.8;
      return p.addScaledVector(backDir, standDist);
    }
    return p;
  }

  placeAtNode(nodeId, stageManager = null) {
    if (!this.nodeMap[nodeId]) return;
    this.atNodeId = nodeId;
    this.fromNodeId = nodeId;
    this.toNodeId = nodeId;
    this.edgeT = 0;
    this.targetEdgeT = 0;
    this.isWalking = false;

    const node = this.nodeMap[nodeId];
    this.heroPos.copy(this._getStandPosition(nodeId));

    // Face toward next node (or toward gate/chest itself if uncleared)
    const forwardTargetId = stageManager?.clearedIds?.has(nodeId)
      ? stageManager.getForwardTarget(nodeId)
      : node.next;
    if (forwardTargetId && this.nodeMap[forwardTargetId]) {
      this.facingDir.copy(this._vec(this.nodeMap[forwardTargetId].pos)).sub(this.heroPos).setY(0).normalize();
    } else if (node.kind === 'junction' && node.left && node.right) {
      const mid = this._vec(this.nodeMap[node.left].pos).add(this._vec(this.nodeMap[node.right].pos)).multiplyScalar(0.5);
      this.facingDir.copy(mid).sub(this.heroPos).setY(0).normalize();
    } else if (node.kind !== 'start') {
      const rawPt = this._vec(node.pos);
      if (rawPt.distanceTo(this.heroPos) > 0.2) {
        this.facingDir.copy(rawPt).sub(this.heroPos).setY(0).normalize();
      }
    }

    this._syncAdventurerTransform(0);
    this.camFocus.copy(this.heroPos);
  }

  syncWorldState(stageManager) {
    this.hasLanternUpgrade = stageManager.hasItem('firefly-wick');
    this.gameCompleted = stageManager.getGameCompleted();
    this.endingMode = this.gameCompleted ? (stageManager.chosenEnding ?? 'C') : null;

    // Fog & Finale 3-Ending atmospheric transformation
    if (this.endingMode === 'A') {
      // Overload mechanical ending: crimson-amber smoky haze
      this.scene.background.setHex(0x140807);
      this.scene.fog.color.setHex(0x1a0b09);
      this.scene.fog.density = 0.02;
      this.hemi.intensity = 1.25;
      this.hemi.color.setHex(0xfb7185);
    } else if (this.endingMode === 'B') {
      // Peaceful sleeping forest ending: calm moonlit emerald stillness
      this.scene.background.setHex(0x04110c);
      this.scene.fog.color.setHex(0x061611);
      this.scene.fog.density = 0.015;
      this.hemi.intensity = 1.3;
      this.hemi.color.setHex(0x5eead4);
    } else if (this.endingMode === 'C') {
      // True Ending: mist lifts into radiant emerald-gold symbiosis dawn!
      this.scene.background.setHex(0x081a14);
      this.scene.fog.color.setHex(0x0a1e17);
      this.scene.fog.density = 0.0085;
      this.hemi.intensity = 1.8;
      this.hemi.color.setHex(0x6ee7b7);
    } else {
      this.scene.background.setHex(0x050a09);
      this.scene.fog.color.setHex(0x060c0a);
      this.scene.fog.density = this.hasLanternUpgrade ? 0.018 : 0.024;
      this.hemi.intensity = this.hasLanternUpgrade ? 1.1 : 0.95;
      this.hemi.color.setHex(0x4b7f72);
    }

    this.lanternLight.distance = this.hasLanternUpgrade ? 42 : 26;

    // Update gates, chests, and broken bridge
    for (const [id, vis] of this.nodeVisuals.entries()) {
      const cleared = stageManager.clearedIds.has(id);
      vis.targetOpen = cleared ? 1 : 0;

      if (vis.kind === 'repair') {
        vis.light.color.setHex(cleared ? 0x4ade80 : 0xfb7185);
        vis.glowSprite.material.color.setHex(cleared ? 0x4ade80 : 0xfb7185);
        vis.glowSprite.material.map = cleared ? this.emeraldGlowTex : this.coralGlowTex;
      } else if (vis.kind === 'chest') {
        vis.light.color.setHex(cleared ? 0x4ade80 : 0xfbbf24);
        vis.glowSprite.material.color.setHex(cleared ? 0x4ade80 : 0xfbbf24);
        vis.coreMat.color.setHex(cleared ? 0x4ade80 : 0xfbbf24);
      } else if (vis.kind === 'trial' || vis.kind === 'boss') {
        const col = cleared ? 0x4ade80 : vis.kind === 'boss' ? 0x5eead4 : 0xfbbf24;
        vis.coreMat.color.setHex(col);
        vis.beaconMat.color.setHex(col);
        vis.glowSprite.material.color.setHex(col);
        vis.light.color.setHex(col);
      }
    }

    // Show golden breadcrumb orbs only down branches that still contain an unopened chest!
    for (const [key, grp] of this.clueGroups.entries()) {
      const [, childId] = key.split('->');
      grp.visible = stageManager.branchHasUnopenedChest(childId);
    }
  }

  /**
   * Takes one step forward along current corridor or starts walking to the node's available forward target!
   * Returns { status: 'stepped' | 'at-junction' | 'interact' | 'dead-end' }
   */
  stepForward(footSide, stageManager) {
    // 1. If currently walking along an edge (from -> to), take another step toward toNodeId!
    if (this.fromNodeId !== this.toNodeId) {
      if (this.targetEdgeT < 0.999) {
        this.targetEdgeT = Math.min(1, this.targetEdgeT + 0.28);
        this.isWalking = true;
        this.stepsCount += 1;
        this._stepSwingDir = footSide === 'left' ? 1 : -1;
        return { status: 'stepped', targetNodeId: this.toNodeId };
      }
      return { status: 'moving', targetNodeId: this.toNodeId };
    }

    // 2. Currently standing at a node
    const cur = this.nodeMap[this.atNodeId];
    if (!cur) return { status: 'dead-end' };

    // At a fork junction -> player must use L×2 (left) or R×2 (right) or LR×2 (back)!
    if (cur.kind === 'junction') {
      return { status: 'at-junction', node: cur };
    }

    // At an uncleared puzzle (gate, chest, repair) -> trigger interaction!
    if (stageManager.isPlayablePuzzleNode(cur.id) && !stageManager.clearedIds.has(cur.id)) {
      return { status: 'interact', node: cur };
    }

    // If cleared (or start) and has an available forward target, step into it.
    const forwardTarget = stageManager.getForwardTarget(cur.id);
    if (forwardTarget && stageManager.canPassNode(cur.id)) {
      this._beginEdgeWalk(cur.id, forwardTarget, footSide);
      return { status: 'stepped', targetNodeId: forwardTarget };
    }

    // Dead-end (e.g., opened chest alcove with only 'back')
    return { status: 'dead-end', node: cur };
  }

  /**
   * Choose Left or Right branch at a Junction (L×2 or R×2)!
   */
  chooseBranch(dir, stageManager) {
    if (this.fromNodeId !== this.toNodeId) return null;
    const cur = this.nodeMap[this.atNodeId];
    if (!cur || cur.kind !== 'junction') return null;
    const targetId = dir === 'left' ? cur.left : cur.right;
    if (!targetId || !this.nodeMap[targetId]) return null;
    this._beginEdgeWalk(cur.id, targetId, dir);
    stageManager.markVisited(cur.id);
    return targetId;
  }

  /**
   * Turn around 180° (LR×2)! Works both mid-corridor AND at any node with a 'back' parent.
   */
  turnBack() {
    // Mid-corridor reversal
    if (this.fromNodeId !== this.toNodeId) {
      const oldFrom = this.fromNodeId;
      const oldTo = this.toNodeId;
      this.fromNodeId = oldTo;
      this.toNodeId = oldFrom;
      this.edgeT = 1 - this.edgeT;
      this.targetEdgeT = Math.min(1, this.edgeT + 0.3);
      this.isWalking = true;
      this.stepsCount += 1;
      return oldFrom;
    }

    const cur = this.nodeMap[this.atNodeId];
    if (!cur || !cur.back) return null;
    this._beginEdgeWalk(cur.id, cur.back, 'left');
    return cur.back;
  }

  _beginEdgeWalk(fromId, toId, footSide) {
    this.fromNodeId = fromId;
    this.toNodeId = toId;
    this.edgeT = 0;
    this.targetEdgeT = 0.28;
    this.isWalking = true;
    this.stepsCount += 1;
    this._stepSwingDir = footSide === 'left' ? 1 : -1;
  }

  getRemainingSteps() {
    if (this.fromNodeId === this.toNodeId) return 0;
    return Math.max(0, Math.ceil((1 - this.targetEdgeT) / 0.28));
  }

  isAtJunction() {
    return this.fromNodeId === this.toNodeId && this.nodeMap[this.atNodeId]?.kind === 'junction';
  }

  _syncAdventurerTransform(walkPhase) {
    this.adventurer.position.set(this.heroPos.x, this.heroPos.y + 0.06, this.heroPos.z);
    const lookTarget = this.heroPos.clone().add(this.facingDir);
    this.adventurer.lookAt(lookTarget.x, this.heroPos.y + 0.06, lookTarget.z);

    if (walkPhase !== 0) {
      const swing = Math.sin(walkPhase) * 0.65;
      this.leftLeg.rotation.x = swing;
      this.rightLeg.rotation.x = -swing;
      this.heroBody.position.y = Math.abs(Math.sin(walkPhase)) * 0.1;
      this.lanternArm.rotation.x = Math.cos(walkPhase) * 0.14;
    } else {
      this.leftLeg.rotation.x *= 0.85;
      this.rightLeg.rotation.x *= 0.85;
      this.heroBody.position.y = Math.sin(this.time * 2.2) * 0.025;
      this.lanternArm.rotation.x = Math.sin(this.time * 1.8) * 0.05;
    }
  }

  _updateCamera(lerpFactor) {
    this.camFocus.lerp(this.heroPos, lerpFactor);
    const px = this.pointer.x * 1.0;
    const py = this.pointer.y * 0.65;
    const desiredCamPos = new THREE.Vector3(
      this.camFocus.x - 11.4 + px,
      this.camFocus.y + 12.8 - py,
      this.camFocus.z + 12.6,
    );
    this.camera.position.lerp(desiredCamPos, lerpFactor);
    const lookAhead = this.camFocus.clone().addScaledVector(this.facingDir, 2.8);
    this.camera.lookAt(lookAhead.x, this.camFocus.y + 0.8, lookAhead.z);
  }

  setPointer(clientX, clientY) {
    const nx = (clientX / window.innerWidth) * 2 - 1;
    const ny = -(clientY / window.innerHeight) * 2 + 1;
    this.pointer.x = nx;
    this.pointer.y = ny;
    if (!this.active) return null;
    this.raycaster.setFromCamera(new THREE.Vector2(nx, ny), this.camera);
    const hits = this.raycaster.intersectObjects(this.clickableMeshes);
    this.hoveredNodeId = hits.length > 0 ? hits[0].object.userData.nodeId : null;
    return this.hoveredNodeId;
  }

  getProjectedAnchors() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const project = (worldPos) => {
      const v = worldPos.clone().project(this.camera);
      const visible = v.z > -1 && v.z < 1 && v.x > -1.1 && v.x < 1.1 && v.y > -1.1 && v.y < 1.1;
      return { x: (v.x * 0.5 + 0.5) * w, y: (-v.y * 0.5 + 0.5) * h, visible };
    };

    const footWorld = this.heroPos.clone().addScaledVector(this.facingDir, 1.4);
    footWorld.y += 0.1;

    // Fork directional anchors if standing at a junction
    let leftBranch = null;
    let rightBranch = null;
    if (this.isAtJunction()) {
      const jNode = this.nodeMap[this.atNodeId];
      if (jNode.left) {
        const lp = this.heroPos.clone().lerp(this._vec(this.nodeMap[jNode.left].pos), 0.32);
        lp.y += 0.6;
        leftBranch = { ...project(lp), targetId: jNode.left };
      }
      if (jNode.right) {
        const rp = this.heroPos.clone().lerp(this._vec(this.nodeMap[jNode.right].pos), 0.32);
        rp.y += 0.6;
        rightBranch = { ...project(rp), targetId: jNode.right };
      }
    }

    const nodeAnchors = [];
    for (const [id, vis] of this.nodeVisuals.entries()) {
      const pos = this._vec(vis.node.pos);
      if (pos.distanceTo(this.heroPos) > 22) continue;
      pos.y += vis.badgeHeight ?? 4.2;
      nodeAnchors.push({ nodeId: id, ...project(pos) });
    }

    return {
      footprint: project(footWorld),
      leftBranch,
      rightBranch,
      nodes: nodeAnchors,
    };
  }

  getDistanceMeters() {
    return Math.round(Math.max(0, 12 - this.heroPos.z));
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

    // Lantern flicker (brighter with Firefly Wick!)
    const basePower = this.hasLanternUpgrade ? 38 : 26;
    const flicker = 1 + Math.sin(this.time * 9.5) * 0.05 + Math.sin(this.time * 17.3) * 0.03;
    this.lanternLight.intensity = basePower * flicker;
    const haloScale = this.hasLanternUpgrade ? 3.5 : 2.6;
    this.lanternHalo.scale.set(haloScale * flicker, haloScale * flicker, 1);

    // Edge walking interpolation
    if (this.isWalking && this.fromNodeId !== this.toNodeId) {
      const pStart = this._getStandPosition(this.fromNodeId);
      // If destination is a cleared gate, walk straight to its center; otherwise stand in front of it
      const destNode = this.nodeMap[this.toNodeId];
      const destVis = this.nodeVisuals.get(this.toNodeId);
      const destCleared = destVis ? destVis.targetOpen > 0.5 : true;
      const pEnd = destCleared || destNode.kind === 'junction' || destNode.kind === 'start'
        ? this._vec(destNode.pos)
        : this._getStandPosition(this.toNodeId, this.fromNodeId);

      const distTotal = Math.max(4, pStart.distanceTo(pEnd));
      const speedT = (5.8 / distTotal) * dt;
      const diff = this.targetEdgeT - this.edgeT;
      this.edgeT += Math.sign(diff) * Math.min(Math.abs(diff), speedT);

      this.heroPos.lerpVectors(pStart, pEnd, this.edgeT);
      const moveDir = pEnd.clone().sub(pStart).setY(0);
      if (moveDir.lengthSq() > 0.001) {
        this.facingDir.lerp(moveDir.normalize(), Math.min(1, dt * 10)).normalize();
      }

      this._walkPhase += dt * 13 * this._stepSwingDir;
      this._syncAdventurerTransform(this._walkPhase);

      if (Math.abs(this.targetEdgeT - this.edgeT) < 0.005) {
        this.edgeT = this.targetEdgeT;
        this.isWalking = false;
        this._syncAdventurerTransform(0);

        // Reached destination node!
        if (this.edgeT >= 0.99) {
          const arrivedId = this.toNodeId;
          this.atNodeId = arrivedId;
          this.fromNodeId = arrivedId;
          this.toNodeId = arrivedId;
          this.edgeT = 0;
          this.targetEdgeT = 0;
          if (this.onArriveNode) this.onArriveNode(arrivedId);
        }
      }
    } else {
      this._syncAdventurerTransform(0);
    }

    // Animate doors, chests, broken bridge, and final Emerald Clockwork Heart!
    for (const vis of this.nodeVisuals.values()) {
      vis.openProgress += (vis.targetOpen - vis.openProgress) * Math.min(1, dt * 3.0);

      if (vis.kind === 'chest') {
        vis.lidPivot.rotation.x = vis.openProgress * 1.35;
        const vs = Math.max(0.01, 1 - vis.openProgress);
        vis.vineWrapGroup.scale.setScalar(vs);
        vis.vineWrapGroup.visible = vis.openProgress < 0.92;
        vis.keyCrystal.rotation.y = this.time * 2.4;
        vis.keyCrystal.position.y = 1.25 + vis.openProgress * 0.55 + Math.sin(this.time * 3) * 0.08;
        vis.keyCrystal.visible = vis.openProgress > 0.15;
      } else if (vis.kind === 'repair') {
        // Broken bridge tilts up 0.68 rad when broken -> lowers flat (0 rad) when repaired!
        vis.bridgePivot.rotation.x = (1 - vis.openProgress) * 0.68;
        vis.wheelGroup.rotation.z = vis.openProgress > 0.5 ? this.time * 1.2 : Math.sin(this.time * 5) * 0.06;
      } else if (vis.kind === 'trial' || vis.kind === 'boss') {
        const sc = vis.scaleFactor ?? 1;
        const slide = vis.openProgress * 1.22 * sc;
        vis.leftDoor.position.x = -0.72 * sc - slide;
        vis.rightDoor.position.x = 0.72 * sc + slide;
        vis.wheelGroup.position.x = slide * 1.05;
        vis.wheelGroup.rotation.z = vis.targetOpen > 0.5 ? this.time * 0.9 : Math.sin(this.time * 1.8) * 0.2;

        if (vis.heartGroup) {
          const spd = this.endingMode === 'A' ? 4.4 : this.endingMode === 'B' ? 0 : this.endingMode === 'C' ? 1.2 : 0.25;
          vis.heartGroup.children[0].rotation.z += dt * spd;
          vis.heartGroup.children[1].rotation.y -= dt * spd * 1.3;
          vis.heartGroup.children[2].rotation.y += dt * spd * 1.8;
          const coreCol = this.endingMode === 'A' ? 0xfb7185 : this.endingMode === 'B' ? 0x5eead4 : 0x4ade80;
          vis.heartGroup.children[2].material.color.setHex(coreCol);
          vis.heartGroup.children[3].color.setHex(coreCol);
        }
      }
    }

    // Drift fireflies
    const fPos = this.fireflies.geometry.attributes.position;
    for (let i = 0; i < fPos.count; i += 1) {
      fPos.setY(i, fPos.getY(i) + Math.sin(this.time * 1.4 + i) * dt * 0.16);
    }
    fPos.needsUpdate = true;

    // Flare
    if (this.flareTimer > 0) {
      this.flareTimer = Math.max(0, this.flareTimer - dt);
      const alpha = Math.min(1, this.flareTimer / 1.2);
      this.flareLight.intensity = 30 * alpha;
      this.flareSprite.material.opacity = 0.9 * alpha;
      this.flareLight.position.y += dt * 0.25;
      this.flareSprite.position.copy(this.flareLight.position);
    } else {
      this.flareLight.intensity = 0;
      this.flareSprite.material.opacity = 0;
    }

    this._updateCamera(Math.min(1, dt * 4.5));
    this.renderer.render(this.scene, this.camera);
  }
}
