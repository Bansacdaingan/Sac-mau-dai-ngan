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

  // --- 2. Distant Mountains & Foothill Ridges ---
  const mountainMat = new THREE.MeshStandardMaterial({
    color: 0x243b2a,
    roughness: 0.95,
    metalness: 0.0,
  });
  const ridgeConfigs = [
    { x: -34, z: -42, rx: 22, ry: 18, rz: 16 },
    { x: -12, z: -46, rx: 20, ry: 22, rz: 18 },
    { x: 14, z: -44, rx: 24, ry: 24, rz: 18 },
    { x: 38, z: -36, rx: 22, ry: 19, rz: 18 },
    { x: -46, z: -18, rx: 18, ry: 15, rz: 20 },
    { x: 46, z: -14, rx: 18, ry: 16, rz: 22 },
  ];
  ridgeConfigs.forEach((rc, idx) => {
    const mGeo = new THREE.ConeGeometry(1, 1, 7 + (idx % 3));
    const mMesh = new THREE.Mesh(mGeo, mountainMat);
    mMesh.position.set(rc.x, rc.ry * 0.45, rc.z);
    mMesh.scale.set(rc.rx, rc.ry, rc.rz);
    mMesh.rotation.y = idx * 0.7;
    group.add(mMesh);
  });

  // --- 3. Waterfall Cliff & Shimmering Stream (Right side) ---
  const cliffGroup = new THREE.Group();
  const rockMat = new THREE.MeshStandardMaterial({
    map: textures.mossStone,
    color: 0x6f756d,
    roughness: 0.88,
    metalness: 0.04,
  });
  const mossCapMat = new THREE.MeshStandardMaterial({
    color: 0x3b6930,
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
    color: 0xb8f0ff,
    emissive: 0x1e5c6e,
    emissiveIntensity: 0.35,
    roughness: 0.18,
    metalness: 0.15,
    transparent: true,
    opacity: 0.86,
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
    color: 0x62bfd6,
    roughness: 0.12,
    metalness: 0.25,
    transparent: true,
    opacity: 0.85,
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
    color: 0xe6f8ff,
    size: 0.55,
    transparent: true,
    opacity: 0.42,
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
    new THREE.MeshStandardMaterial({ color: 0x265c29, roughness: 0.82 }),
    new THREE.MeshStandardMaterial({ color: 0x337031, roughness: 0.8 }),
    new THREE.MeshStandardMaterial({ color: 0x428238, roughness: 0.78 }),
    new THREE.MeshStandardMaterial({ color: 0x1e4b22, roughness: 0.85 }),
  ];
  const vineMat = new THREE.MeshStandardMaterial({
    color: 0x3a6428,
    roughness: 0.85,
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
  const foliagePalette = [0x245525, 0x2e682c, 0x397631, 0x1c441f, 0x458338];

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

  // --- 8. Thick Grass Carpet ("Thảm cỏ dày" - swaying instanced grass tufts) ---
  const grassCount = 2100;
  const bladeGeo = new THREE.ConeGeometry(0.08, 0.55, 3);
  bladeGeo.translate(0, 0.275, 0);
  const grassMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.85,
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
         transformed.x += windWave * position.y * 0.26;
         transformed.z += cos(uTime * 1.7 + instanceMatrix[3][2] * 0.4) * position.y * 0.14;`
      );
  };

  const grassInst = new THREE.InstancedMesh(bladeGeo, grassMat, grassCount);
  let gIdx = 0;
  const grassPalette = [0x3d7a32, 0x4f8e3d, 0x2f6428, 0x679e47];
  for (let i = 0; i < 4000 && gIdx < grassCount; i++) {
    const gx = (rand() - 0.5) * 48;
    const gz = -22 + rand() * 38;
    // Keep packed-earth plaza & entire Nhà Rông footprint completely clear of grass blades
    if (gx > -9.6 && gx < 9.6 && gz > -24.5 && gz < 9.2) continue;
    const sc = 0.65 + rand() * 1.1;
    dummy.position.set(gx, 0, gz);
    dummy.rotation.set((rand() - 0.5) * 0.22, rand() * Math.PI * 2, (rand() - 0.5) * 0.22);
    dummy.scale.set(sc, sc * (0.8 + rand() * 0.65), sc);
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

  // --- 9. Wildforest Flowers of Varied Sizes ("Hoa rừng nhiều kích thước") ---
  const flowerCount = 240;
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
  for (let i = 0; i < 800 && fIdx < flowerCount; i++) {
    const fx = (rand() - 0.5) * 34;
    const fz = -18 + rand() * 30;
    if (fx > -9.6 && fx < 9.6 && fz > -24.5 && fz < 9) continue;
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

  // --- 10. Atmospheric Forest Mist & Golden Sunbeams ("Sương & Ánh sáng") ---
  const sunbeamMat = new THREE.MeshBasicMaterial({
    color: 0xffe9b0,
    transparent: true,
    opacity: 0.065,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
  const sunbeamSpots = [
    { x: -6, y: 7, z: 1, rTop: 0.9, rBot: 3.4, rotZ: -0.25 },
    { x: 5.5, y: 7.5, z: 3, rTop: 1.0, rBot: 3.8, rotZ: -0.22 },
    { x: 11.5, y: 7, z: -4, rTop: 1.1, rBot: 3.9, rotZ: -0.2 },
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
  const moteCount = 120;
  const motePos = new Float32Array(moteCount * 3);
  const motePhases: number[] = [];
  for (let i = 0; i < moteCount; i++) {
    motePos[i * 3] = (rand() - 0.5) * 34;
    motePos[i * 3 + 1] = 0.5 + rand() * 7.5;
    motePos[i * 3 + 2] = -16 + rand() * 28;
    motePhases.push(rand() * Math.PI * 2);
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  const motePoints = new THREE.Points(
    moteGeo,
    new THREE.PointsMaterial({
      color: 0xfff2c6,
      size: 0.14,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    })
  );
  group.add(motePoints);

  return {
    group,
    colliders,
    boxColliders,
    update: (elapsed: number, delta: number) => {
      grassWindUniform.value = elapsed;
      waterTex.offset.y -= delta * 0.72;

      // Canopy sway
      for (let i = 0; i < animatedCanopies.length; i++) {
        const c = animatedCanopies[i];
        c.mesh.rotation.z = Math.sin(elapsed * 1.15 + c.phase) * c.amp;
        c.mesh.rotation.x = Math.cos(elapsed * 0.9 + c.phase) * c.amp * 0.6;
      }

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
    },
  };
}
