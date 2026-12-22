import * as THREE from 'three';
import { TextureLibrary } from './textures';

export interface CircleCollider {
  x: number;
  z: number;
  radius: number;
}

export interface BoxCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface ForestWorld {
  group: THREE.Group;
  colliders: CircleCollider[];
  boxColliders: BoxCollider[];
  setNightMode: (night: boolean) => void;
  update: (elapsed: number, delta: number) => void;
}

function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

// Check if a point lies in the protected central clearing, Nhà Rông footprint (with crown clearance), or waterfall sightline
function isInProtectedZone(x: number, z: number): boolean {
  // Nhà Rông footprint + generous 4.5m canopy clearance so branches/leaves never clip interior walls or roof
  if (x > -13.5 && x < 13.5 && z > -29.5 && z < -4.8) return true;
  // Central packed-earth plaza (sân đất) & camera sightline
  if (x > -8.6 && x < 8.6 && z >= -5 && z < 14.5) return true;
  // Waterfall & stream sightline on the right
  if (x > 8.2 && x < 21 && z > -16 && z < 10) return true;
  // Camera corridor so foreground trees never block the center view
  if (x > -7.5 && x < 7.5 && z >= 14.5 && z < 23) return true;
  return false;
}

const grassWindUniform = { value: 0 };

export function buildForestWorld(textures: TextureLibrary): ForestWorld {
  const group = new THREE.Group();
  const colliders: CircleCollider[] = [];
  const boxColliders: BoxCollider[] = [];
  const rand = seededRandom(20261216);

  // --- 1. Terrain & Central Sân Đất ---
  const terrainGeo = new THREE.PlaneGeometry(140, 140, 48, 48);
  terrainGeo.rotateX(-Math.PI / 2);
  const posAttr = terrainGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i);
    const vz = posAttr.getZ(i);
    // Keep playable clearing & entire Nhà Rông footprint completely flat (h = 0)
    const inRongPad = vx > -11.5 && vx < 11.5 && vz > -26.5 && vz < -4.0;
    const distFromCenter = Math.hypot(vx * 0.85, vz);
    let h = 0;
    if (!inRongPad && distFromCenter > 15) {
      const t = Math.min(1, (distFromCenter - 15) / 24);
      h =
        t *
        (Math.sin(vx * 0.14) * Math.cos(vz * 0.14) * 1.4 +
          Math.sin(vx * 0.06 + vz * 0.08) * 1.8);
      if (vz < -26) {
        h += Math.min(8, (-vz - 26) * 0.28);
      }
    }
    posAttr.setY(i, h);
  }
  terrainGeo.computeVertexNormals();

  const forestFloorMat = new THREE.MeshStandardMaterial({
    map: textures.grassGround,
    roughness: 0.94,
    metalness: 0.02,
  });
  const terrain = new THREE.Mesh(terrainGeo, forestFloorMat);
  terrain.receiveShadow = true;
  group.add(terrain);

  // Packed basalt earth plaza ("Sân đất" in front of Nhà Rông)
  const yardGeo = new THREE.CircleGeometry(9.2, 48);
  yardGeo.rotateX(-Math.PI / 2);
  // Slightly organic oval shape
  const yardPos = yardGeo.attributes.position;
  for (let i = 0; i < yardPos.count; i++) {
    const x = yardPos.getX(i);
    const z = yardPos.getZ(i);
    const wobble = 1 + 0.08 * Math.sin(Math.atan2(z, x) * 5);
    yardPos.setX(i, x * 0.92 * wobble);
    yardPos.setZ(i, z * 1.08 * wobble);
  }
  yardGeo.computeVertexNormals();
  const yardMat = new THREE.MeshStandardMaterial({
    map: textures.earth,
    roughness: 0.92,
    metalness: 0.02,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const yardMesh = new THREE.Mesh(yardGeo, yardMat);
  yardMesh.position.set(0, 0.025, 2.2);
  yardMesh.receiveShadow = true;
  group.add(yardMesh);

  // Subtle natural basalt border stones framing the central packed-earth plaza cleanly
  const borderStoneMat = new THREE.MeshStandardMaterial({
    map: textures.mossStone,
    color: 0x5c5e56,
    roughness: 0.92,
    metalness: 0.02,
  });
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2;
    const sx = Math.cos(a) * 8.35;
    const sz = 2.2 + Math.sin(a) * 9.7;
    // Keep front staircase opening & forest walkways clear
    if (sz < -4.2 && Math.abs(sx) < 3.6) continue;
    const bs = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32 + (i % 3) * 0.08, 1), borderStoneMat);
    bs.position.set(sx, 0.1, sz);
    bs.scale.set(1.35, 0.55, 1.1);
    bs.rotation.y = a + 0.4;
    bs.receiveShadow = true;
    group.add(bs);
  }

  // --- 2. Distant Mountains & Foothill Ridges (Near-to-far atmospheric layering) ---
  const nearMountainMat = new THREE.MeshStandardMaterial({
    color: 0x203624,
    roughness: 0.95,
    metalness: 0.0,
  });
  const farMountainMat = new THREE.MeshStandardMaterial({
    color: 0x334a3c,
    roughness: 0.96,
    metalness: 0.0,
  });
  const ridgeConfigs = [
    { x: -34, z: -42, rx: 22, ry: 18, rz: 16, far: false },
    { x: -12, z: -48, rx: 22, ry: 24, rz: 18, far: true },
    { x: 14, z: -46, rx: 24, ry: 25, rz: 18, far: true },
    { x: 38, z: -36, rx: 22, ry: 19, rz: 18, far: false },
    { x: -46, z: -18, rx: 18, ry: 15, rz: 20, far: false },
    { x: 46, z: -14, rx: 18, ry: 16, rz: 22, far: true },
  ];
  ridgeConfigs.forEach((rc, idx) => {
    const mGeo = new THREE.ConeGeometry(1, 1, 7 + (idx % 3));
    const mMesh = new THREE.Mesh(mGeo, rc.far ? farMountainMat : nearMountainMat);
    mMesh.position.set(rc.x, rc.ry * 0.45, rc.z);
    mMesh.scale.set(rc.rx, rc.ry, rc.rz);
    mMesh.rotation.y = idx * 0.7;
    group.add(mMesh);
  });

  // --- 3. Waterfall Cliff & Shimmering Stream (Right side) ---
  const cliffGroup = new THREE.Group();
  const rockMat = new THREE.MeshStandardMaterial({
    map: textures.mossStone,
    color: 0x5c6159,
    roughness: 0.9,
    metalness: 0.04,
  });
  const mossCapMat = new THREE.MeshStandardMaterial({
    color: 0x335828,
    roughness: 0.92,
  });

  const cliffBlocks = [
    { x: 15.2, y: 3.4, z: -10.5, sx: 5.5, sy: 7.2, sz: 4.2, ry: 0.2 },
    { x: 12.2, y: 2.2, z: -11.4, sx: 3.4, sy: 4.8, sz: 3.6, ry: -0.3 },
    { x: 17.8, y: 2.6, z: -8.6, sx: 3.8, sy: 5.4, sz: 3.8, ry: 0.5 },
    { x: 11.4, y: 0.9, z: -6.8, sx: 2.1, sy: 1.8, sz: 2.2, ry: 0.4 },
    { x: 17.2, y: 1.1, z: -5.2, sx: 2.4, sy: 2.1, sz: 2.4, ry: -0.4 },
  ];
  cliffBlocks.forEach((b) => {
    const geo = new THREE.DodecahedronGeometry(0.65, 1);
    const mesh = new THREE.Mesh(geo, rockMat);
    mesh.position.set(b.x, b.y, b.z);
    mesh.scale.set(b.sx, b.sy, b.sz);
    mesh.rotation.y = b.ry;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    cliffGroup.add(mesh);

    // Mossy cap on top of cliff ledges
    const cap = new THREE.Mesh(new THREE.DodecahedronGeometry(0.45, 1), mossCapMat);
    cap.position.set(b.x, b.y + b.sy * 0.42, b.z);
    cap.scale.set(b.sx * 0.85, 0.35, b.sz * 0.85);
    cliffGroup.add(cap);
  });

  // Animated waterfall cascade sheet
  const waterTex = textures.water;
  const waterfallMat = new THREE.MeshStandardMaterial({
    map: waterTex,
    color: 0x93d4e3,
    emissive: 0x164452,
    emissiveIntensity: 0.24,
    roughness: 0.2,
    metalness: 0.14,
    transparent: true,
    opacity: 0.84,
  });
  const waterfallGeo = new THREE.PlaneGeometry(3.0, 6.8, 10, 16);
  const wfPos = waterfallGeo.attributes.position;
  for (let i = 0; i < wfPos.count; i++) {
    const y = wfPos.getY(i);
    const x = wfPos.getX(i);
    // Curve forward near the base
    const curveZ = Math.pow(Math.max(0, (3.4 - y) / 6.8), 1.6) * 1.4;
    wfPos.setZ(i, curveZ + Math.sin(x * 3) * 0.08);
  }
  waterfallGeo.computeVertexNormals();
  const waterfallMesh = new THREE.Mesh(waterfallGeo, waterfallMat);
  waterfallMesh.position.set(14.5, 3.2, -8.5);
  waterfallMesh.rotation.y = -0.35;
  cliffGroup.add(waterfallMesh);

  // Pool & Stream winding from waterfall base toward front-right
  const poolGeo = new THREE.CircleGeometry(3.9, 32);
  poolGeo.rotateX(-Math.PI / 2);
  const streamMat = new THREE.MeshStandardMaterial({
    map: waterTex,
    color: 0x4ca1b5,
    roughness: 0.16,
    metalness: 0.22,
    transparent: true,
    opacity: 0.84,
  });
  const poolMesh = new THREE.Mesh(poolGeo, streamMat);
  poolMesh.position.set(13.8, 0.04, -5.6);
  cliffGroup.add(poolMesh);

  const streamCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(13.6, 0.04, -4.5),
    new THREE.Vector3(12.8, 0.04, -0.5),
    new THREE.Vector3(13.4, 0.04, 4.5),
    new THREE.Vector3(15.2, 0.04, 11.0),
    new THREE.Vector3(17.5, 0.04, 19.0),
  ]);
  const streamGeo = new THREE.TubeGeometry(streamCurve, 32, 1.45, 6, false);
  streamGeo.scale(1, 0.05, 1);
  const streamMesh = new THREE.Mesh(streamGeo, streamMat);
  cliffGroup.add(streamMesh);

  // Waterfall splash mist particles
  const mistCount = 65;
  const mistPositions = new Float32Array(mistCount * 3);
  const mistSeeds: number[] = [];
  for (let i = 0; i < mistCount; i++) {
    mistPositions[i * 3] = 13.8 + (rand() - 0.5) * 3.4;
    mistPositions[i * 3 + 1] = 0.2 + rand() * 1.8;
    mistPositions[i * 3 + 2] = -6.6 + (rand() - 0.5) * 2.6;
    mistSeeds.push(rand() * Math.PI * 2);
  }
  const mistGeo = new THREE.BufferGeometry();
  mistGeo.setAttribute('position', new THREE.BufferAttribute(mistPositions, 3));
  const mistMat = new THREE.PointsMaterial({
    color: 0xdceef2,
    size: 0.45,
    transparent: true,
    opacity: 0.26,
    depthWrite: false,
  });
  const waterfallMist = new THREE.Points(mistGeo, mistMat);
  cliffGroup.add(waterfallMist);

  group.add(cliffGroup);

  // Colliders for waterfall cliff & stream pool
  boxColliders.push({ minX: 10.6, maxX: 22, minZ: -16, maxZ: 18 });

  // --- 4. Ancient Hero Trees (Composite THREE.Group with Buttress Roots & Hanging Vines) ---
  const barkMat = new THREE.MeshStandardMaterial({
    map: textures.bark,
    roughness: 0.92,
    metalness: 0.02,
  });
  const canopyMats = [
    new THREE.MeshStandardMaterial({ color: 0x234e25, roughness: 0.86 }),
    new THREE.MeshStandardMaterial({ color: 0x2d5e2b, roughness: 0.84 }),
    new THREE.MeshStandardMaterial({ color: 0x396c31, roughness: 0.82 }),
    new THREE.MeshStandardMaterial({ color: 0x1b3e1e, roughness: 0.88 }),
  ];
  const vineMat = new THREE.MeshStandardMaterial({
    color: 0x345824,
    roughness: 0.88,
  });

  const animatedCanopies: { mesh: THREE.Object3D; phase: number; amp: number }[] = [];

  function createAncientTree(x: number, z: number, scale: number, hasVines: boolean) {
    const tree = new THREE.Group();
    tree.position.set(x, 0, z);

    const trunkHeight = 5.2 * scale;
    const trunkRBottom = 0.62 * scale;
    const trunkRTop = 0.32 * scale;

    // Main gnarled trunk
    const trunkGeo = new THREE.CylinderGeometry(trunkRTop, trunkRBottom, trunkHeight, 9);
    const trunk = new THREE.Mesh(trunkGeo, barkMat);
    trunk.position.y = trunkHeight * 0.5;
    trunk.rotation.z = (rand() - 0.5) * 0.08;
    trunk.castShadow = true;
    trunk.receiveShadow = true;
    tree.add(trunk);

    // 4-5 Exposed buttress roots ("Rễ cây nổi trên mặt đất")
    const rootCount = 4 + Math.floor(rand() * 2);
    for (let r = 0; r < rootCount; r++) {
      const angle = (r / rootCount) * Math.PI * 2 + rand() * 0.5;
      const rootCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(Math.cos(angle) * trunkRTop * 0.7, 1.3 * scale, Math.sin(angle) * trunkRTop * 0.7),
        new THREE.Vector3(Math.cos(angle) * trunkRBottom * 1.45, 0.35 * scale, Math.sin(angle) * trunkRBottom * 1.45),
        new THREE.Vector3(Math.cos(angle) * trunkRBottom * 2.5, 0.04, Math.sin(angle) * trunkRBottom * 2.5),
      ]);
      const rootGeo = new THREE.TubeGeometry(rootCurve, 8, 0.16 * scale, 6, false);
      const rootMesh = new THREE.Mesh(rootGeo, barkMat);
      rootMesh.castShadow = true;
      rootMesh.receiveShadow = true;
      tree.add(rootMesh);
    }

    // Thick spreading branches + multi-layered wide canopy
    const canopyGroup = new THREE.Group();
    canopyGroup.position.y = trunkHeight * 0.88;
    const clusterCount = 5 + Math.floor(rand() * 3);
    for (let c = 0; c < clusterCount; c++) {
      const ca = (c / clusterCount) * Math.PI * 2 + rand() * 0.5;
      const dist = c === 0 ? 0 : (1.1 + rand() * 1.3) * scale;
      const cy = c === 0 ? 1.5 * scale : (0.3 + rand() * 1.1) * scale;
      const radius = (1.6 + rand() * 0.9) * scale;
      const leafGeo = new THREE.IcosahedronGeometry(radius, 1);
      const leafMat = canopyMats[Math.floor(rand() * canopyMats.length)];
      const leaf = new THREE.Mesh(leafGeo, leafMat);
      leaf.position.set(Math.cos(ca) * dist, cy, Math.sin(ca) * dist);
      leaf.scale.set(1.25, 0.72, 1.25);
      leaf.castShadow = true;
      leaf.receiveShadow = true;
      canopyGroup.add(leaf);

      if (c > 0 && c <= 3) {
        // Branch connecting trunk to canopy
        const brCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0, -0.4 * scale, 0),
          new THREE.Vector3(Math.cos(ca) * dist * 0.75, cy * 0.65, Math.sin(ca) * dist * 0.75),
        ]);
        const brMesh = new THREE.Mesh(
          new THREE.TubeGeometry(brCurve, 5, 0.14 * scale, 5, false),
          barkMat
        );
        canopyGroup.add(brMesh);
      }
    }
    tree.add(canopyGroup);
    animatedCanopies.push({ mesh: canopyGroup, phase: rand() * Math.PI * 2, amp: 0.022 });

    // Hanging & twining vines ("Dây leo bám trên thân cây")
    if (hasVines) {
      const vineCount = 2 + Math.floor(rand() * 2);
      for (let v = 0; v < vineCount; v++) {
        const va = rand() * Math.PI * 2;
        const pts: THREE.Vector3[] = [];
        for (let s = 0; s <= 6; s++) {
          const t = s / 6;
          const vy = THREE.MathUtils.lerp(trunkHeight * 0.95, 0.25, t);
          const wrapAngle = va + t * Math.PI * 2.2;
          const rad = THREE.MathUtils.lerp(trunkRTop, trunkRBottom, t) + 0.06;
          pts.push(new THREE.Vector3(Math.cos(wrapAngle) * rad, vy, Math.sin(wrapAngle) * rad));
        }
        const vineGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 12, 0.045 * scale, 5, false);
        const vine = new THREE.Mesh(vineGeo, vineMat);
        tree.add(vine);

        // Hanging vine strand from lower canopy
        const hangX = Math.cos(va + 1.2) * 1.4 * scale;
        const hangZ = Math.sin(va + 1.2) * 1.4 * scale;
        const hangCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(hangX, trunkHeight * 0.92, hangZ),
          new THREE.Vector3(hangX + 0.15, trunkHeight * 0.6, hangZ + 0.1),
          new THREE.Vector3(hangX - 0.08, trunkHeight * 0.34, hangZ - 0.05),
        ]);
        const hangMesh = new THREE.Mesh(
          new THREE.TubeGeometry(hangCurve, 8, 0.03 * scale, 4, false),
          vineMat
        );
        tree.add(hangMesh);
      }
    }

    group.add(tree);
    if (Math.abs(x) < 28 && z > -26 && z < 20) {
      colliders.push({ x, z, radius: trunkRBottom * 1.35 });
    }
  }

  // Place varied ancient trees in organic clusters around the forest perimeter & groves (strictly clear of Nhà Rông roof/walls)
  const ancientSpots: Array<[number, number, number, boolean]> = [
    // Left dense grove (moved safely outside x = -8.2 wall + canopy margin)
    [-15.2, -11.5, 1.35, true],
    [-15.8, -5.2, 1.5, true],
    [-12.2, 2.5, 1.15, true],
    [-15.8, 7.8, 1.45, true],
    [-19.5, -1.5, 1.65, true],
    [-22.0, -12.5, 1.4, false],
    [-11.5, 11.4, 1.2, true],
    // Back-left & back-center behind Nhà Rông (pushed well past back wall z = -22.4)
    [-16.8, -21.2, 1.45, true],
    [-8.5, -31.5, 1.55, true],
    [7.8, -31.2, 1.5, true],
    [-21.0, -24.0, 1.35, false],
    // Right flank behind & beside waterfall (clear of x = +8.2 right wall)
    [16.8, -19.5, 1.25, true],
    [20.2, -15.5, 1.5, true],
    [22.5, -7.2, 1.45, true],
    [21.2, 2.8, 1.35, true],
    [20.4, 10.5, 1.4, false],
    // Foreground outer framing trees
    [-14.2, 16.5, 1.25, true],
    [11.8, 16.8, 1.2, true],
  ];
  ancientSpots.forEach(([x, z, sc, vines]) => createAncientTree(x, z, sc, vines));

  // --- 5. Instanced Dense Mid & Deep Forest Trees (Organic clusters, multi-layer depth) ---
  const midTreeCount = 135;
  const trunkInstGeo = new THREE.CylinderGeometry(0.22, 0.36, 4.4, 7);
  trunkInstGeo.translate(0, 2.2, 0);
  const trunkInstMesh = new THREE.InstancedMesh(trunkInstGeo, barkMat, midTreeCount);
  trunkInstMesh.castShadow = true;
  trunkInstMesh.receiveShadow = true;

  const crownInstGeo = new THREE.IcosahedronGeometry(2.1, 1);
  crownInstGeo.scale(1.18, 0.86, 1.18);
  crownInstGeo.translate(0, 4.8, 0);
  const crownInstMesh = new THREE.InstancedMesh(
    crownInstGeo,
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.84 }),
    midTreeCount
  );
  crownInstMesh.castShadow = true;
  crownInstMesh.receiveShadow = true;

  const dummy = new THREE.Object3D();
  const tmpColor = new THREE.Color();
  const foliagePalette = [0x224c23, 0x2c5c2a, 0x376930, 0x1a3b1c, 0x3f7335];

  let placedMid = 0;
  // Cluster centers for natural grove density (dense patches + open pockets)
  const groveCenters = [
    [-18, -8], [-25, 4], [-28, -16], [-16, 15],
    [22, -14], [26, -2], [25, 12], [18, -24],
    [-8, -29], [4, -31], [-24, -28], [29, -24],
    [-34, -4], [34, 4], [-30, 18], [30, 18],
  ];

  let safety = 0;
  while (placedMid < midTreeCount && safety < 2000) {
    safety++;
    const center = groveCenters[placedMid % groveCenters.length];
    const angle = rand() * Math.PI * 2;
    const spread = Math.pow(rand(), 0.7) * 11.5;
    const tx = center[0] + Math.cos(angle) * spread;
    const tz = center[1] + Math.sin(angle) * spread;

    if (isInProtectedZone(tx, tz)) continue;

    // Avoid overlapping hero ancient trees too closely
    let tooClose = false;
    for (let k = 0; k < colliders.length; k++) {
      if (Math.hypot(tx - colliders[k].x, tz - colliders[k].z) < 2.2) {
        tooClose = true;
        break;
      }
    }
    if (tooClose) continue;

    const sc = 0.72 + rand() * 0.85;
    const baseY = tz < -22 ? Math.min(5.5, (-tz - 22) * 0.22) : 0;

    dummy.position.set(tx, baseY, tz);
    dummy.rotation.set((rand() - 0.5) * 0.08, rand() * Math.PI * 2, (rand() - 0.5) * 0.08);
    dummy.scale.set(sc, sc * (0.9 + rand() * 0.35), sc);
    dummy.updateMatrix();

    trunkInstMesh.setMatrixAt(placedMid, dummy.matrix);
    crownInstMesh.setMatrixAt(placedMid, dummy.matrix);

    tmpColor.setHex(foliagePalette[Math.floor(rand() * foliagePalette.length)]);
    tmpColor.offsetHSL((rand() - 0.5) * 0.03, 0, (rand() - 0.5) * 0.05);
    crownInstMesh.setColorAt(placedMid, tmpColor);

    if (Math.abs(tx) < 26 && tz > -24 && tz < 20) {
      colliders.push({ x: tx, z: tz, radius: 0.48 * sc });
    }
    placedMid++;
  }
  trunkInstMesh.count = placedMid;
  crownInstMesh.count = placedMid;
  trunkInstMesh.instanceMatrix.needsUpdate = true;
  crownInstMesh.instanceMatrix.needsUpdate = true;
  if (crownInstMesh.instanceColor) crownInstMesh.instanceColor.needsUpdate = true;
  trunkInstMesh.computeBoundingSphere();
  crownInstMesh.computeBoundingSphere();
  group.add(trunkInstMesh);
  group.add(crownInstMesh);

  // --- 6. Saplings & Lush Forest Bushes ("Cây non và bụi cây" + Foothill clusters) ---
  const bushCount = 190;
  const bushGeo = new THREE.DodecahedronGeometry(0.7, 1);
  bushGeo.scale(1.25, 0.8, 1.25);
  bushGeo.translate(0, 0.42, 0);
  const bushMesh = new THREE.InstancedMesh(
    bushGeo,
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.86 }),
    bushCount
  );
  bushMesh.castShadow = true;
  bushMesh.receiveShadow = true;

  let bushIdx = 0;
  for (let i = 0; i < 900 && bushIdx < bushCount; i++) {
    const bx = (rand() - 0.5) * 64;
    const bz = -30 + rand() * 52;
    if (isInProtectedZone(bx, bz)) continue;
    const sc = 0.5 + rand() * 1.15;
    const baseY = bz < -22 ? Math.min(4.8, (-bz - 22) * 0.2) : 0;
    dummy.position.set(bx, baseY, bz);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    dummy.scale.set(sc, sc * (0.75 + rand() * 0.5), sc);
    dummy.updateMatrix();
    bushMesh.setMatrixAt(bushIdx, dummy.matrix);
    tmpColor.setHex(foliagePalette[Math.floor(rand() * foliagePalette.length)]);
    tmpColor.offsetHSL(0, 0.05, 0.04);
    bushMesh.setColorAt(bushIdx, tmpColor);
    bushIdx++;
  }
  bushMesh.count = bushIdx;
  bushMesh.instanceMatrix.needsUpdate = true;
  if (bushMesh.instanceColor) bushMesh.instanceColor.needsUpdate = true;
  bushMesh.computeBoundingSphere();
  group.add(bushMesh);

  // --- 7. Mossy Rocks ("Đá phủ rêu") ---
  const rockCount = 42;
  const smallRockGeo = new THREE.DodecahedronGeometry(0.6, 1);
  const smallRockMesh = new THREE.InstancedMesh(smallRockGeo, rockMat, rockCount);
  smallRockMesh.castShadow = true;
  smallRockMesh.receiveShadow = true;

  let rockIdx = 0;
  for (let i = 0; i < 300 && rockIdx < rockCount; i++) {
    const rx = (rand() - 0.5) * 44;
    const rz = -22 + rand() * 38;
    // Allow rocks near stream edge and forest border, keep clear of center yard & entire Nhà Rông
    if (rx > -9.8 && rx < 9.8 && rz > -24.5 && rz < 12) continue;
    const sc = 0.55 + rand() * 1.1;
    dummy.position.set(rx, 0.22 * sc, rz);
    dummy.rotation.set(rand() * 0.4, rand() * Math.PI * 2, rand() * 0.4);
    dummy.scale.set(sc * 1.25, sc * 0.72, sc);
    dummy.updateMatrix();
    smallRockMesh.setMatrixAt(rockIdx, dummy.matrix);
    if (Math.abs(rx) < 16 && rz > -15 && rz < 15 && sc > 0.95) {
      colliders.push({ x: rx, z: rz, radius: 0.65 * sc });
    }
    rockIdx++;
  }
  smallRockMesh.count = rockIdx;
  smallRockMesh.instanceMatrix.needsUpdate = true;
  smallRockMesh.computeBoundingSphere();
  group.add(smallRockMesh);

  // --- 8. Lush Multi-Blade Grass Carpet & Ferns ("Thảm cỏ dày nhiều hơn") ---
  function createGrassTuftGeometry(): THREE.BufferGeometry {
    // 3 angled blades merged into one crisp tuft geometry
    const bladeSpecs = [
      { ox: 0, oz: 0, rx: 0.08, rz: 0.04, h: 0.62, w: 0.065 },
      { ox: -0.055, oz: 0.03, rx: 0.24, rz: 0.28, h: 0.52, w: 0.058 },
      { ox: 0.055, oz: -0.025, rx: -0.22, rz: -0.26, h: 0.54, w: 0.058 },
    ];
    const positions: number[] = [];
    const normals: number[] = [];
    const indices: number[] = [];
    let vertOffset = 0;

    bladeSpecs.forEach((b) => {
      const g = new THREE.ConeGeometry(b.w, b.h, 3);
      g.translate(0, b.h * 0.5, 0);
      g.rotateX(b.rx);
      g.rotateZ(b.rz);
      g.translate(b.ox, 0, b.oz);
      const nonIdx = g.index ? g.toNonIndexed() : g;
      const pAttr = nonIdx.attributes.position;
      const nAttr = nonIdx.attributes.normal;
      for (let i = 0; i < pAttr.count; i++) {
        positions.push(pAttr.getX(i), pAttr.getY(i), pAttr.getZ(i));
        normals.push(nAttr.getX(i), nAttr.getY(i), nAttr.getZ(i));
        indices.push(vertOffset++);
      }
      g.dispose();
      if (nonIdx !== g) nonIdx.dispose();
    });

    const merged = new THREE.BufferGeometry();
    merged.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    merged.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    merged.setIndex(indices);
    return merged;
  }

  const grassCount = 5200;
  const bladeGeo = createGrassTuftGeometry();
  const grassMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.84,
  });

  grassMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = grassWindUniform;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
         uniform float uTime;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         float windWave = sin(uTime * 2.1 + instanceMatrix[3][0] * 0.45 + instanceMatrix[3][2] * 0.35);
         transformed.x += windWave * position.y * 0.28;
         transformed.z += cos(uTime * 1.7 + instanceMatrix[3][2] * 0.4) * position.y * 0.16;`
      );
  };

  const isInClearingOrRong = (x: number, z: number): boolean => {
    // Keep entire Nhà Rông & staircase footprint clean
    if (x > -9.2 && x < 9.2 && z > -24.5 && z < -3.8) return true;
    // Keep central basalt-earth oval plaza clean, while allowing thick grass right along its rim
    const dx = x / 8.0;
    const dz = (z - 2.2) / 9.2;
    return dx * dx + dz * dz < 1.0;
  };

  const grassInst = new THREE.InstancedMesh(bladeGeo, grassMat, grassCount);
  let gIdx = 0;
  const grassPalette = [0x35692c, 0x447b35, 0x2a5624, 0x57893e, 0x4a8239];
  for (let i = 0; i < 11000 && gIdx < grassCount; i++) {
    const gx = (rand() - 0.5) * 60;
    const gz = -26 + rand() * 46;
    if (isInClearingOrRong(gx, gz)) continue;
    // Also keep waterfall pool water center free of grass
    if (Math.hypot(gx - 13.8, gz + 5.6) < 3.6) continue;
    const sc = 0.72 + rand() * 1.15;
    const baseY = gz < -24 ? Math.min(4.2, (-gz - 24) * 0.2) : 0;
    dummy.position.set(gx, baseY, gz);
    dummy.rotation.set((rand() - 0.5) * 0.24, rand() * Math.PI * 2, (rand() - 0.5) * 0.24);
    dummy.scale.set(sc, sc * (0.85 + rand() * 0.75), sc);
    dummy.updateMatrix();
    grassInst.setMatrixAt(gIdx, dummy.matrix);
    tmpColor.setHex(grassPalette[Math.floor(rand() * grassPalette.length)]);
    grassInst.setColorAt(gIdx, tmpColor);
    gIdx++;
  }
  grassInst.count = gIdx;
  grassInst.instanceMatrix.needsUpdate = true;
  if (grassInst.instanceColor) grassInst.instanceColor.needsUpdate = true;
  grassInst.computeBoundingSphere();
  group.add(grassInst);

  // Lush woodland fern clusters around tree roots & edges
  const fernCount = 220;
  const fernGeo = new THREE.ConeGeometry(0.45, 0.36, 6, 1, true);
  fernGeo.rotateX(Math.PI);
  fernGeo.translate(0, 0.22, 0);
  const fernMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.85,
    side: THREE.DoubleSide,
  });
  const fernInst = new THREE.InstancedMesh(fernGeo, fernMat, fernCount);
  let fernIdx = 0;
  for (let i = 0; i < 800 && fernIdx < fernCount; i++) {
    const fx = (rand() - 0.5) * 52;
    const fz = -22 + rand() * 40;
    if (isInClearingOrRong(fx, fz)) continue;
    if (Math.hypot(fx - 13.8, fz + 5.6) < 4.0) continue;
    const sc = 0.65 + rand() * 0.95;
    dummy.position.set(fx, 0, fz);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    dummy.scale.set(sc * 1.2, sc * 0.9, sc * 1.2);
    dummy.updateMatrix();
    fernInst.setMatrixAt(fernIdx, dummy.matrix);
    tmpColor.setHex(grassPalette[Math.floor(rand() * grassPalette.length)]);
    fernInst.setColorAt(fernIdx, tmpColor);
    fernIdx++;
  }
  fernInst.count = fernIdx;
  fernInst.instanceMatrix.needsUpdate = true;
  if (fernInst.instanceColor) fernInst.instanceColor.needsUpdate = true;
  fernInst.computeBoundingSphere();
  group.add(fernInst);

  // --- 9. Wildforest Flowers of Varied Sizes ("Hoa rừng nhiều kích thước") ---
  const flowerCount = 280;
  const flowerGeo = new THREE.DodecahedronGeometry(0.11, 0);
  flowerGeo.scale(1.2, 0.5, 1.2);
  flowerGeo.translate(0, 0.34, 0);
  const flowerMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.6,
    emissive: 0x221105,
    emissiveIntensity: 0.15,
  });
  const flowerInst = new THREE.InstancedMesh(flowerGeo, flowerMat, flowerCount);
  const flowerColors = [0xf5b731, 0xe85a4f, 0xfff3d6, 0xc97ce8, 0xf28d35];
  let fIdx = 0;
  for (let i = 0; i < 1000 && fIdx < flowerCount; i++) {
    const fx = (rand() - 0.5) * 38;
    const fz = -18 + rand() * 32;
    if (isInClearingOrRong(fx, fz)) continue;
    const sc = 0.6 + rand() * 1.15;
    dummy.position.set(fx, 0, fz);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    dummy.scale.setScalar(sc);
    dummy.updateMatrix();
    flowerInst.setMatrixAt(fIdx, dummy.matrix);
    tmpColor.setHex(flowerColors[Math.floor(rand() * flowerColors.length)]);
    flowerInst.setColorAt(fIdx, tmpColor);
    fIdx++;
  }
  flowerInst.count = fIdx;
  flowerInst.instanceMatrix.needsUpdate = true;
  if (flowerInst.instanceColor) flowerInst.instanceColor.needsUpdate = true;
  flowerInst.computeBoundingSphere();
  group.add(flowerInst);

  // --- 9B. Falling Leaves & Ground Leaf Litter ("Nhiều lá rụng") ---
  const leafGeo = new THREE.PlaneGeometry(0.22, 0.14, 2, 1);
  const lPos = leafGeo.attributes.position;
  for (let i = 0; i < lPos.count; i++) {
    const lx = lPos.getX(i);
    // Natural curved diamond leaf silhouette
    const curve = Math.abs(lx) * 0.45;
    lPos.setZ(i, curve);
  }
  leafGeo.computeVertexNormals();

  const leafMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.72,
    side: THREE.DoubleSide,
  });
  const leafPalette = [0xd8a238, 0xc86a28, 0xa84724, 0x6f9438, 0x915e2a, 0xe5be52];

  // Scattered fallen leaves resting across courtyard rim, tree roots & paths
  const groundLeafCount = 420;
  const groundLeafInst = new THREE.InstancedMesh(leafGeo, leafMat, groundLeafCount);
  let glIdx = 0;
  for (let i = 0; i < 900 && glIdx < groundLeafCount; i++) {
    const lx = (rand() - 0.5) * 42;
    const lz = -16 + rand() * 34;
    if (lx > -9.2 && lx < 9.2 && lz > -24.5 && lz < -4.2) continue;
    if (Math.hypot(lx - 13.8, lz + 5.6) < 4.1) continue;
    const sc = 0.7 + rand() * 0.95;
    dummy.position.set(lx, 0.04 + rand() * 0.02, lz);
    dummy.rotation.set(-Math.PI / 2 + (rand() - 0.5) * 0.25, rand() * Math.PI * 2, (rand() - 0.5) * 0.25);
    dummy.scale.setScalar(sc);
    dummy.updateMatrix();
    groundLeafInst.setMatrixAt(glIdx, dummy.matrix);
    tmpColor.setHex(leafPalette[Math.floor(rand() * leafPalette.length)]);
    groundLeafInst.setColorAt(glIdx, tmpColor);
    glIdx++;
  }
  groundLeafInst.count = glIdx;
  groundLeafInst.instanceMatrix.needsUpdate = true;
  if (groundLeafInst.instanceColor) groundLeafInst.instanceColor.needsUpdate = true;
  groundLeafInst.computeBoundingSphere();
  group.add(groundLeafInst);

  // Animated 3D falling leaves drifting gently from tree canopies across clearing & groves
  const fallingLeafCount = 260;
  const fallingLeafInst = new THREE.InstancedMesh(leafGeo, leafMat, fallingLeafCount);
  fallingLeafInst.castShadow = false;
  interface FallingLeafState {
    x: number;
    y: number;
    z: number;
    fallSpeed: number;
    swayAmp: number;
    swayFreq: number;
    phase: number;
    rotX: number;
    rotY: number;
    rotZ: number;
    spinX: number;
    spinY: number;
    spinZ: number;
    scale: number;
  }
  const fallingLeaves: FallingLeafState[] = [];
  for (let i = 0; i < fallingLeafCount; i++) {
    // Keep falling leaves out of Nhà Rông interior footprint while covering courtyard, clearing & groves
    let lx = (rand() - 0.5) * 44;
    let lz = -16 + rand() * 34;
    if (lx > -9.2 && lx < 9.2 && lz > -24.5 && lz < -5.5) {
      lx = lx < 0 ? -11 - rand() * 10 : 11 + rand() * 10;
    }
    const sc = 0.75 + rand() * 0.85;
    fallingLeaves.push({
      x: lx,
      y: 0.4 + rand() * 11.5,
      z: lz,
      fallSpeed: 0.55 + rand() * 0.75,
      swayAmp: 0.35 + rand() * 0.65,
      swayFreq: 0.9 + rand() * 1.1,
      phase: rand() * Math.PI * 2,
      rotX: rand() * Math.PI * 2,
      rotY: rand() * Math.PI * 2,
      rotZ: rand() * Math.PI * 2,
      spinX: (rand() - 0.5) * 2.4,
      spinY: (rand() - 0.5) * 2.8,
      spinZ: (rand() - 0.5) * 2.0,
      scale: sc,
    });
    tmpColor.setHex(leafPalette[Math.floor(rand() * leafPalette.length)]);
    fallingLeafInst.setColorAt(i, tmpColor);
  }
  if (fallingLeafInst.instanceColor) fallingLeafInst.instanceColor.needsUpdate = true;
  group.add(fallingLeafInst);

  // --- 10. Subtle Warm Forest Sunbeams & Night Fireflies ---
  const sunbeamMat = new THREE.MeshBasicMaterial({
    color: 0xffdf9e,
    transparent: true,
    opacity: 0.042,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
  const sunbeamSpots = [
    { x: -7.5, y: 7.2, z: 2.0, rTop: 0.95, rBot: 3.6, rotZ: -0.25 },
    { x: -2.0, y: 7.8, z: 4.5, rTop: 1.0, rBot: 3.8, rotZ: -0.21 },
    { x: 5.5, y: 7.5, z: 3.0, rTop: 1.05, rBot: 3.9, rotZ: -0.22 },
    { x: 11.5, y: 7.0, z: -4.0, rTop: 1.1, rBot: 4.0, rotZ: -0.20 },
    { x: -11.5, y: 7.4, z: -3.5, rTop: 1.0, rBot: 3.7, rotZ: -0.26 },
    { x: 1.2, y: 7.6, z: -1.8, rTop: 0.95, rBot: 3.4, rotZ: -0.19 },
    { x: 8.5, y: 7.2, z: 7.5, rTop: 0.9, rBot: 3.3, rotZ: -0.23 },
  ];
  const sunbeams: THREE.Mesh[] = [];
  sunbeamSpots.forEach((sb) => {
    const beamGeo = new THREE.CylinderGeometry(sb.rTop, sb.rBot, 15, 16, 1, true);
    const beam = new THREE.Mesh(beamGeo, sunbeamMat);
    beam.position.set(sb.x, sb.y, sb.z);
    beam.rotation.z = sb.rotZ;
    group.add(beam);
    sunbeams.push(beam);
  });

  // Floating forest motes / morning mist
  const moteCount = 150;
  const motePos = new Float32Array(moteCount * 3);
  const motePhases: number[] = [];
  for (let i = 0; i < moteCount; i++) {
    motePos[i * 3] = (rand() - 0.5) * 36;
    motePos[i * 3 + 1] = 0.5 + rand() * 7.5;
    motePos[i * 3 + 2] = -16 + rand() * 30;
    motePhases.push(rand() * Math.PI * 2);
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  const moteMat = new THREE.PointsMaterial({
    color: 0xffe8b0,
    size: 0.14,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  const motePoints = new THREE.Points(moteGeo, moteMat);
  group.add(motePoints);

  // Nighttime golden fireflies drifting over the grass & stream
  const fireflyCount = 90;
  const fireflyPos = new Float32Array(fireflyCount * 3);
  const fireflyPhases: number[] = [];
  for (let i = 0; i < fireflyCount; i++) {
    fireflyPos[i * 3] = (rand() - 0.5) * 36;
    fireflyPos[i * 3 + 1] = 0.4 + rand() * 3.4;
    fireflyPos[i * 3 + 2] = -12 + rand() * 26;
    fireflyPhases.push(rand() * Math.PI * 2);
  }
  const fireflyGeo = new THREE.BufferGeometry();
  fireflyGeo.setAttribute('position', new THREE.BufferAttribute(fireflyPos, 3));
  const fireflyMat = new THREE.PointsMaterial({
    color: 0xffe066,
    size: 0.22,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const fireflyPoints = new THREE.Points(fireflyGeo, fireflyMat);
  group.add(fireflyPoints);

  let isNightMode = false;

  return {
    group,
    colliders,
    boxColliders,
    setNightMode: (night: boolean) => {
      isNightMode = night;
    },
    update: (elapsed: number, delta: number) => {
      grassWindUniform.value = elapsed;
      waterTex.offset.y -= delta * 0.72;

      // Day/Night light beams & firefly crossfade
      const targetBeamOp = isNightMode ? 0.01 : 0.042;
      sunbeamMat.opacity = THREE.MathUtils.lerp(sunbeamMat.opacity, targetBeamOp, Math.min(1, delta * 3));
      const targetMoteOp = isNightMode ? 0.2 : 0.42;
      moteMat.opacity = THREE.MathUtils.lerp(moteMat.opacity, targetMoteOp, Math.min(1, delta * 3));
      const targetFireflyOp = isNightMode ? 0.78 + Math.sin(elapsed * 3.2) * 0.16 : 0;
      fireflyMat.opacity = THREE.MathUtils.lerp(fireflyMat.opacity, targetFireflyOp, Math.min(1, delta * 3));

      // Canopy sway
      for (let i = 0; i < animatedCanopies.length; i++) {
        const c = animatedCanopies[i];
        c.mesh.rotation.z = Math.sin(elapsed * 1.15 + c.phase) * c.amp;
        c.mesh.rotation.x = Math.cos(elapsed * 0.9 + c.phase) * c.amp * 0.6;
      }

      // Falling leaves drift & tumble
      for (let i = 0; i < fallingLeafCount; i++) {
        const lf = fallingLeaves[i];
        lf.y -= lf.fallSpeed * delta;
        if (lf.y <= 0.05) {
          lf.y = 8.5 + (i % 7) * 0.65;
        }
        const swayX = Math.sin(elapsed * lf.swayFreq + lf.phase) * lf.swayAmp;
        const swayZ = Math.cos(elapsed * lf.swayFreq * 0.8 + lf.phase) * lf.swayAmp * 0.7;
        lf.rotX += lf.spinX * delta;
        lf.rotY += lf.spinY * delta;
        lf.rotZ += lf.spinZ * delta;

        dummy.position.set(lf.x + swayX, lf.y, lf.z + swayZ);
        dummy.rotation.set(lf.rotX, lf.rotY, lf.rotZ);
        dummy.scale.setScalar(lf.scale);
        dummy.updateMatrix();
        fallingLeafInst.setMatrixAt(i, dummy.matrix);
      }
      fallingLeafInst.instanceMatrix.needsUpdate = true;

      // Waterfall mist rise
      const mPos = mistGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < mistCount; i++) {
        let y = mPos.getY(i) + delta * 0.85;
        if (y > 2.4) y = 0.15;
        mPos.setY(i, y);
        mPos.setX(i, mPos.getX(i) + Math.sin(elapsed * 2 + mistSeeds[i]) * delta * 0.18);
      }
      mPos.needsUpdate = true;

      // Golden dust motes drift
      const pAttr = moteGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < moteCount; i++) {
        const ph = motePhases[i];
        const y = pAttr.getY(i) + Math.sin(elapsed * 0.7 + ph) * delta * 0.16;
        pAttr.setY(i, y);
        pAttr.setX(i, pAttr.getX(i) + Math.cos(elapsed * 0.5 + ph) * delta * 0.14);
      }
      pAttr.needsUpdate = true;

      // Fireflies drift gently
      if (fireflyMat.opacity > 0.02) {
        const fAttr = fireflyGeo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < fireflyCount; i++) {
          const ph = fireflyPhases[i];
          const fy = fAttr.getY(i) + Math.sin(elapsed * 1.4 + ph) * delta * 0.28;
          const fx = fAttr.getX(i) + Math.cos(elapsed * 1.1 + ph) * delta * 0.24;
          fAttr.setY(i, THREE.MathUtils.clamp(fy, 0.3, 4.2));
          fAttr.setX(i, fx);
        }
        fAttr.needsUpdate = true;
      }
    },
  };
}
