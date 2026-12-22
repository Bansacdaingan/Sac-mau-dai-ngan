import * as THREE from 'three';
import { EffectType, ExhibitId } from '../types/game';
import { createPlaqueTexture, TextureLibrary } from './textures';
import { BoxCollider, CircleCollider } from './worldForest';

export interface ExhibitSpot {
  id: ExhibitId;
  areaName: string;
  artifactTitle: string;
  effectType: EffectType;
  x: number;
  z: number;
  y: number;
  radius: number;
  group: THREE.Group;
  glowRing: THREE.Mesh;
  extraEffect?: (elapsed: number, isNear: boolean, isInteracting: boolean) => void;
}

export interface NpcSpeechBubble {
  key: string;
  worldPos: THREE.Vector3;
  text: string;
  isFemale: boolean;
  opacity: number;
}

export interface RongWorld {
  group: THREE.Group;
  exhibits: ExhibitSpot[];
  exteriorBoxColliders: BoxCollider[];
  exteriorCircleColliders: CircleCollider[];
  interiorCircleColliders: CircleCollider[];
  setInteriorMode: (inside: boolean) => void;
  setDoorUnlocked: (unlocked: boolean) => void;
  setInteractingExhibit: (id: ExhibitId | null) => void;
  setNightMode: (night: boolean) => void;
  getActiveBubbles: () => NpcSpeechBubble[];
  update: (elapsed: number, delta: number, nearId: ExhibitId | null) => void;
  dispose: () => void;
}

export const FLOOR_Y = 1.65;
export const STAIR_START_Z = -4.4;
export const STAIR_END_Z = -6.9;
export const DOOR_Z = -8.4;

interface CampfireDialogue {
  firstFemale: boolean;
  firstText: string;
  secondText: string;
}

const NIGHT_DIALOGUES: CampfireDialogue[] = [
  {
    firstFemale: false,
    firstText: 'Tối nay lửa cháy to quá, vui thật!',
    secondText: 'Ừ, cùng múa thêm một vòng nữa nhé!',
  },
  {
    firstFemale: true,
    firstText: 'Tiếng cồng chiêng vang cả núi rừng rồi.',
    secondText: 'Nghe là thấy rộn ràng cả chân rồi!',
  },
  {
    firstFemale: false,
    firstText: 'Rượu cần hôm nay thơm lắm đấy.',
    secondText: 'Múa xong rồi cùng mọi người uống chung nhé!',
  },
  {
    firstFemale: true,
    firstText: 'Bà con 7 dân tộc mình về đủ hết rồi.',
    secondText: 'Đêm hội đại ngàn vui nhất là lúc này!',
  },
  {
    firstFemale: false,
    firstText: 'Mình nhảy theo nhịp chiêng này nhé!',
    secondText: 'Đi nào, đừng để bị trễ nhịp!',
  },
  {
    firstFemale: true,
    firstText: 'Cây nêu cao vút dưới ánh trăng đẹp quá.',
    secondText: 'Nhìn lên là thấy mùa xuân đang về rồi!',
  },
];

function shortestAngleDiff(from: number, to: number): number {
  let diff = ((to - from + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

export function buildRongWorld(
  textures: TextureLibrary,
  maxAnisotropy: number,
  isSoftwareGl = false
): RongWorld {
  const group = new THREE.Group();
  const exhibits: ExhibitSpot[] = [];
  const exteriorBoxColliders: BoxCollider[] = [];
  const exteriorCircleColliders: CircleCollider[] = [];
  const interiorCircleColliders: CircleCollider[] = [];
  const disposableTextures: THREE.Texture[] = [];
  const disposableMaterials: THREE.Material[] = [];

  let doorUnlocked = false;
  let doorOpenAmount = 0;
  let interactingId: ExhibitId | null = null;
  let isNight = false;

  // Solid, opaque shared materials with muted, deep smoked-timber & antique tones
  const darkWoodMat = new THREE.MeshStandardMaterial({
    color: 0xbda895,
    map: textures.woodDark,
    roughness: 0.78,
    metalness: 0.04,
    side: THREE.DoubleSide,
    transparent: false,
    opacity: 1,
    depthWrite: true,
  });
  const warmWoodMat = new THREE.MeshStandardMaterial({
    color: 0xa17f64,
    map: textures.woodWarm,
    roughness: 0.72,
    metalness: 0.04,
    side: THREE.DoubleSide,
    transparent: false,
    opacity: 1,
    depthWrite: true,
  });
  const thatchMat = new THREE.MeshStandardMaterial({
    map: textures.thatch,
    roughness: 0.92,
    metalness: 0.0,
    side: THREE.DoubleSide,
    transparent: false,
    opacity: 1,
    depthWrite: true,
  });
  const bambooMat = new THREE.MeshStandardMaterial({
    color: 0xc8bc98,
    map: textures.bamboo,
    roughness: 0.56,
    metalness: 0.03,
    transparent: false,
    opacity: 1,
    depthWrite: true,
  });
  const rattanMat = new THREE.MeshStandardMaterial({
    color: 0x332011,
    roughness: 0.85,
    metalness: 0.03,
    transparent: false,
    opacity: 1,
    depthWrite: true,
  });
  const bronzeMat = new THREE.MeshStandardMaterial({
    color: 0xc9a972,
    map: textures.bronzeGong,
    roughness: 0.36,
    metalness: 0.76,
    transparent: false,
    opacity: 1,
    depthWrite: true,
  });
  const wovenMat = new THREE.MeshStandardMaterial({
    color: 0xbeaa8e,
    map: textures.wovenBamboo,
    roughness: 0.84,
    metalness: 0.02,
    transparent: false,
    opacity: 1,
    depthWrite: true,
  });

  // --- 1. Elevated Stilt Floor Deck & Porch ---
  const mainFloor = new THREE.Mesh(new THREE.BoxGeometry(16.6, 0.28, 14.2), warmWoodMat);
  mainFloor.position.set(0, FLOOR_Y - 0.14, -15.4);
  mainFloor.receiveShadow = true;
  mainFloor.castShadow = true;
  group.add(mainFloor);

  const porchFloor = new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.24, 1.85), warmWoodMat);
  porchFloor.position.set(0, FLOOR_Y - 0.12, -7.6);
  porchFloor.receiveShadow = true;
  porchFloor.castShadow = true;
  group.add(porchFloor);

  // Stilts underneath Rumah Rông
  const stiltPositions: Array<[number, number]> = [
    [-7.6, -9.0], [-3.8, -9.0], [3.8, -9.0], [7.6, -9.0],
    [-7.6, -15.4], [7.6, -15.4],
    [-7.6, -21.8], [-3.8, -21.8], [3.8, -21.8], [7.6, -21.8],
    [-4.8, -7.0], [4.8, -7.0],
  ];
  const stiltGeo = new THREE.CylinderGeometry(0.24, 0.28, FLOOR_Y, 10);
  stiltPositions.forEach(([sx, sz]) => {
    const stilt = new THREE.Mesh(stiltGeo, darkWoodMat);
    stilt.position.set(sx, FLOOR_Y * 0.5, sz);
    stilt.castShadow = true;
    stilt.receiveShadow = true;
    group.add(stilt);
    exteriorCircleColliders.push({ x: sx, z: sz, radius: 0.42 });
  });

  exteriorBoxColliders.push({ minX: -8.6, maxX: -1.65, minZ: -22.8, maxZ: -6.7 });
  exteriorBoxColliders.push({ minX: 1.65, maxX: 8.6, minZ: -22.8, maxZ: -6.7 });

  // --- 2. Notched Wooden Staircase (Refined proportions with solid timber stringers) ---
  const stairGroup = new THREE.Group();
  const stepCount = 9;
  for (let i = 0; i < stepCount; i++) {
    const t = i / (stepCount - 1);
    const sz = THREE.MathUtils.lerp(STAIR_START_Z, STAIR_END_Z + 0.15, t);
    const sy = THREE.MathUtils.lerp(0.11, FLOOR_Y - 0.06, t);
    const step = new THREE.Mesh(new THREE.BoxGeometry(2.48, 0.14, 0.36), darkWoodMat);
    step.position.set(0, sy, sz);
    step.castShadow = true;
    step.receiveShadow = true;
    stairGroup.add(step);
  }
  [-1.16, 1.16].forEach((sx) => {
    const stringerCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx, 0.04, STAIR_START_Z + 0.15),
      new THREE.Vector3(sx, FLOOR_Y - 0.12, STAIR_END_Z + 0.12),
    ]);
    const stringer = new THREE.Mesh(
      new THREE.TubeGeometry(stringerCurve, 8, 0.1, 7, false),
      darkWoodMat
    );
    stringer.castShadow = true;
    stairGroup.add(stringer);
  });
  [-1.3, 1.3].forEach((rx) => {
    const railCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(rx, 0.82, STAIR_START_Z + 0.14),
      new THREE.Vector3(rx, FLOOR_Y + 0.82, STAIR_END_Z + 0.1),
    ]);
    const rail = new THREE.Mesh(
      new THREE.TubeGeometry(railCurve, 8, 0.065, 8, false),
      darkWoodMat
    );
    rail.castShadow = true;
    stairGroup.add(rail);

    const frontPost = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.095, 1.16, 8), darkWoodMat);
    frontPost.position.set(rx, 0.58, STAIR_START_Z + 0.14);
    frontPost.castShadow = true;
    stairGroup.add(frontPost);

    const finial = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.28, 8), warmWoodMat);
    finial.position.set(rx, 1.28, STAIR_START_Z + 0.14);
    stairGroup.add(finial);
  });
  group.add(stairGroup);

  [-3.4, 3.4].forEach((px) => {
    const railBar = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.1, 0.1), darkWoodMat);
    railBar.position.set(px, FLOOR_Y + 0.85, -6.75);
    group.add(railBar);
    for (let k = -1; k <= 1; k++) {
      const baluster = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.85, 6), darkWoodMat);
      baluster.position.set(px + k * 1.4, FLOOR_Y + 0.42, -6.75);
      group.add(baluster);
    }
  });

  // --- 3. Solid Interior Walls, Back Wall & Soaring Roof ---
  const wallHeight = 3.2;

  // Solid back wall preventing any outside bleed-through
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(16.8, wallHeight + 0.25, 0.38), darkWoodMat);
  backWall.position.set(0, FLOOR_Y + (wallHeight + 0.25) * 0.5, -22.38);
  backWall.castShadow = true;
  backWall.receiveShadow = true;
  group.add(backWall);

  // Fully enclosed solid wood side walls (zero open gaps looking outside)
  [-8.2, 8.2].forEach((wx) => {
    const solidSideWall = new THREE.Mesh(new THREE.BoxGeometry(0.36, wallHeight + 0.3, 14.3), darkWoodMat);
    solidSideWall.position.set(wx, FLOOR_Y + (wallHeight + 0.3) * 0.5, -15.4);
    solidSideWall.receiveShadow = true;
    solidSideWall.castShadow = true;
    group.add(solidSideWall);

    // Decorative interior timber wainscoting rail
    const innerRail = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.14, 13.8), warmWoodMat);
    innerRail.position.set(wx > 0 ? wx - 0.18 : wx + 0.18, FLOOR_Y + 1.55, -15.4);
    group.add(innerRail);
  });

  const frontWallGroup = new THREE.Group();
  [-4.95, 4.95].forEach((fx) => {
    const fWall = new THREE.Mesh(new THREE.BoxGeometry(6.7, wallHeight, 0.3), darkWoodMat);
    fWall.position.set(fx, FLOOR_Y + wallHeight * 0.5, DOOR_Z);
    fWall.castShadow = true;
    fWall.receiveShadow = true;
    frontWallGroup.add(fWall);
  });
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.75, 0.34), darkWoodMat);
  lintel.position.set(0, FLOOR_Y + 2.82, DOOR_Z);
  frontWallGroup.add(lintel);

  const doorMat = new THREE.MeshStandardMaterial({
    map: textures.carvedDoor,
    roughness: 0.65,
    metalness: 0.06,
    transparent: false,
    opacity: 1,
    depthWrite: true,
  });
  const doorLeftPivot = new THREE.Group();
  doorLeftPivot.position.set(-1.52, FLOOR_Y, DOOR_Z);
  const doorLeftMesh = new THREE.Mesh(new THREE.BoxGeometry(1.48, 2.42, 0.12), doorMat);
  doorLeftMesh.position.set(0.74, 1.21, 0);
  doorLeftMesh.castShadow = true;
  doorLeftPivot.add(doorLeftMesh);
  frontWallGroup.add(doorLeftPivot);

  const doorRightPivot = new THREE.Group();
  doorRightPivot.position.set(1.52, FLOOR_Y, DOOR_Z);
  const doorRightMesh = new THREE.Mesh(new THREE.BoxGeometry(1.48, 2.42, 0.12), doorMat);
  doorRightMesh.position.set(-0.74, 1.21, 0);
  doorRightMesh.castShadow = true;
  doorRightPivot.add(doorRightMesh);
  frontWallGroup.add(doorRightPivot);

  const exteriorRoofGroup = new THREE.Group();
  const roofPeakY = FLOOR_Y + 13.6;
  const roofBaseY = FLOOR_Y + 2.9;
  const roofHalfW = 9.0;

  function createRoofSlope(side: -1 | 1, insetX = 0, insetY = 0, mat: THREE.Material = thatchMat): THREE.Mesh {
    const geo = new THREE.BufferGeometry();
    const zFront = -7.2;
    const zBack = -23.4;
    const zPeakFront = -9.6;
    const zPeakBack = -21.0;
    const xBase = side * (roofHalfW - insetX);
    const xPeak = side * 0.28;

    const vertices = new Float32Array([
      xBase, roofBaseY - insetY, zFront,
      xBase, roofBaseY - insetY, zBack,
      xPeak, roofPeakY - insetY, zPeakBack,
      xPeak, roofPeakY - insetY, zPeakFront,
    ]);
    const indices = side === -1 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
    const uvs = new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]);
    geo.setAttribute('position', new THREE.BufferAttribute(vertices, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = mat === thatchMat;
    mesh.receiveShadow = true;
    return mesh;
  }
  // Keep both main A-frame roof slopes visible BOTH outdoors and indoors so ceiling & upper eaves stay 100% enclosed
  group.add(createRoofSlope(-1));
  group.add(createRoofSlope(1));

  // Warm wooden interior roof ceiling lining (DoubleSide) inset slightly inside the thatch roof
  group.add(createRoofSlope(-1, 0.14, 0.14, darkWoodMat));
  group.add(createRoofSlope(1, 0.14, 0.14, darkWoodMat));

  function createGable(zBase: number, zPeak: number, mat: THREE.Material): THREE.Mesh {
    const shape = new THREE.Shape();
    shape.moveTo(-roofHalfW, roofBaseY);
    shape.lineTo(roofHalfW, roofBaseY);
    shape.lineTo(0, roofPeakY);
    shape.closePath();
    const geo = new THREE.ShapeGeometry(shape);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const t = (y - roofBaseY) / (roofPeakY - roofBaseY);
      pos.setZ(i, THREE.MathUtils.lerp(zBase, zPeak, t));
    }
    geo.computeVertexNormals();
    return new THREE.Mesh(geo, mat);
  }
  const frontGable = createGable(-7.2, -9.6, thatchMat);
  exteriorRoofGroup.add(frontGable);

  const backGable = createGable(-23.4, -21.0, thatchMat);
  group.add(backGable);

  // Solid wooden interior back gable lining so interior upper back wall is warm timber with zero gaps
  const backWoodGable = createGable(-22.25, -20.85, darkWoodMat);
  backWoodGable.receiveShadow = true;
  group.add(backWoodGable);

  // Solid eaves closure panels connecting side walls seamlessly to the lower roof overhang
  [-8.25, 8.25].forEach((fx) => {
    const eaveSeal = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.25, 16.0), darkWoodMat);
    eaveSeal.position.set(fx, FLOOR_Y + 3.05, -15.3);
    group.add(eaveSeal);
  });

  [
    { z: -9.6, dir: 1 },
    { z: -21.0, dir: -1 },
  ].forEach(({ z, dir }) => {
    const ridgeCap = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 1.4, 8), darkWoodMat);
    ridgeCap.position.set(0, roofPeakY + 0.35, z);
    ridgeCap.rotation.x = dir * 0.45;
    if (dir === 1) exteriorRoofGroup.add(ridgeCap);
    else group.add(ridgeCap);
  });

  const ridgeBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 12.2, 10), darkWoodMat);
  ridgeBeam.rotation.x = Math.PI / 2;
  ridgeBeam.position.set(0, roofPeakY - 0.15, -15.3);
  group.add(ridgeBeam);

  for (let z = -20.5; z <= -10.5; z += 2.5) {
    [-1, 1].forEach((side) => {
      const rafterCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 8.1, FLOOR_Y + 3.2, z),
        new THREE.Vector3(side * 0.2, roofPeakY - 0.2, z),
      ]);
      const rafter = new THREE.Mesh(
        new THREE.TubeGeometry(rafterCurve, 6, 0.1, 6, false),
        bambooMat
      );
      group.add(rafter);
    });
  }

  const interiorPillarSpots: Array<[number, number]> = [
    [-6.9, -9.8], [6.9, -9.8],
    [-6.9, -15.2], [6.9, -15.2],
    [-6.9, -20.8], [6.9, -20.8],
  ];
  interiorPillarSpots.forEach(([px, pz]) => {
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 4.4, 10), darkWoodMat);
    pillar.position.set(px, FLOOR_Y + 2.2, pz);
    pillar.castShadow = true;
    pillar.receiveShadow = true;
    group.add(pillar);
    interiorCircleColliders.push({ x: px, z: pz, radius: 0.45 });
  });

  group.add(frontWallGroup);
  group.add(exteriorRoofGroup);

  // Subtle floor threshold & doorway marker visible inside Nhà Rông so exit path is unmistakable
  const exitThresholdGroup = new THREE.Group();
  exitThresholdGroup.visible = false;
  const exitThresholdMat = new THREE.MeshBasicMaterial({
    color: 0xf6c465,
    transparent: true,
    opacity: 0.32,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const exitMatMesh = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 0.9), exitThresholdMat);
  exitMatMesh.rotation.x = -Math.PI / 2;
  exitMatMesh.position.set(0, FLOOR_Y + 0.025, DOOR_Z - 0.35);
  exitThresholdGroup.add(exitMatMesh);

  [-1.25, 1.25].forEach((px) => {
    const markerPost = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 2.25, 8), darkWoodMat);
    markerPost.position.set(px, FLOOR_Y + 1.125, DOOR_Z - 0.05);
    exitThresholdGroup.add(markerPost);
  });
  const markerBeam = new THREE.Mesh(new THREE.BoxGeometry(2.68, 0.14, 0.16), darkWoodMat);
  markerBeam.position.set(0, FLOOR_Y + 2.25, DOOR_Z - 0.05);
  exitThresholdGroup.add(markerBeam);
  disposableMaterials.push(exitThresholdMat);
  group.add(exitThresholdGroup);

  // --- Helper: Plaque & Glow Ring ---
  function createGlowRing(x: number, y: number, z: number, colorHex: number): THREE.Mesh {
    const ringGeo = new THREE.RingGeometry(0.75, 0.96, 36);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.35,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.set(x, y + 0.03, z);
    group.add(ring);
    return ring;
  }

  function addPlaque(parent: THREE.Group, title: string, subtitle: string, x: number, y: number, z: number, rotY = 0) {
    const tex = createPlaqueTexture(title, subtitle, maxAnisotropy);
    disposableTextures.push(tex);
    const stand = new THREE.Group();
    stand.position.set(x, y, z);
    stand.rotation.y = rotY;

    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.65, 6), darkWoodMat);
    post.position.y = 0.32;
    stand.add(post);

    const plaqueFaceMat = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.94,
      metalness: 0.0,
      envMapIntensity: 0.12,
      transparent: false,
      depthWrite: true,
    });
    disposableMaterials.push(plaqueFaceMat);

    const board = new THREE.Mesh(
      new THREE.BoxGeometry(1.18, 0.45, 0.05),
      [
        darkWoodMat, darkWoodMat, darkWoodMat, darkWoodMat,
        plaqueFaceMat,
        darkWoodMat,
      ]
    );
    board.position.y = 0.72;
    board.rotation.x = -0.24;
    stand.add(board);
    parent.add(stand);
  }

  // =========================================================================
  // EXHIBIT 0 (STAGE 1): CỬA CHÍNH NHÀ RÔNG (Exterior Door)
  // =========================================================================
  const doorGlowGroup = new THREE.Group();
  const doorAuraMat = new THREE.MeshBasicMaterial({
    color: 0xffc857,
    transparent: true,
    opacity: 0.0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const doorAura = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.35, 32), doorAuraMat);
  doorAura.position.set(0, FLOOR_Y + 1.25, DOOR_Z + 0.16);
  doorGlowGroup.add(doorAura);
  group.add(doorGlowGroup);

  const doorFloorRing = createGlowRing(0, FLOOR_Y, -7.4, 0xf5b731);
  exhibits.push({
    id: 'door',
    areaName: 'Sân Nhà Rông',
    artifactTitle: 'Cửa Chính Nhà Rông',
    effectType: 'door',
    x: 0,
    z: -7.4,
    y: FLOOR_Y,
    radius: 2.3,
    group: doorGlowGroup,
    glowRing: doorFloorRing,
    extraEffect: (elapsed, isNear, isInteracting) => {
      const targetOp = doorUnlocked ? 0 : isInteracting ? 0.85 : isNear ? 0.48 + Math.sin(elapsed * 4) * 0.18 : 0.14;
      doorAuraMat.opacity = THREE.MathUtils.lerp(doorAuraMat.opacity, targetOp, 0.15);
      doorAura.rotation.z = elapsed * 0.35;
    },
  });

  // =========================================================================
  // UPGRADED COURTYARD DECORATIONS (Cây Nêu at Center + Campfire at Left + 14 Explorer-like NPCs)
  // =========================================================================
  const courtyardGroup = new THREE.Group();

  // 1. Cây Nêu standing 8.4m tall with refined proportions & grounded stone base
  const cayNeuX = 1.1;
  const cayNeuZ = 1.4;
  const cayNeuGroup = new THREE.Group();
  cayNeuGroup.position.set(cayNeuX, 0, cayNeuZ);

  const neuHeight = 8.4;
  const neuProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.145, 0.0),
    new THREE.Vector2(0.132, 2.0),
    new THREE.Vector2(0.11, 4.1),
    new THREE.Vector2(0.082, 6.0),
    new THREE.Vector2(0.05, 7.2),
    new THREE.Vector2(0.022, 8.0),
    new THREE.Vector2(0.003, neuHeight),
  ];
  const neuPole = new THREE.Mesh(new THREE.LatheGeometry(neuProfile, 12), bambooMat);
  neuPole.castShadow = true;
  cayNeuGroup.add(neuPole);

  // Compact carved timber & stone collar grounding Cây Nêu into the packed-earth courtyard
  const neuBaseCollar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.3, 0.16, 12),
    new THREE.MeshStandardMaterial({ map: textures.mossStone, color: 0x5c5b53, roughness: 0.92 })
  );
  neuBaseCollar.position.y = 0.08;
  neuBaseCollar.receiveShadow = true;
  cayNeuGroup.add(neuBaseCollar);

  const getNeuRadiusAtY = (y: number): number => {
    for (let k = 1; k < neuProfile.length; k++) {
      if (y <= neuProfile[k].y) {
        const prev = neuProfile[k - 1];
        const curr = neuProfile[k];
        const t = (y - prev.y) / Math.max(0.001, curr.y - prev.y);
        return THREE.MathUtils.lerp(prev.x, curr.x, t);
      }
    }
    return 0.01;
  };

  const bandMatRed = new THREE.MeshStandardMaterial({ color: 0x961e22, roughness: 0.84, transparent: false, depthWrite: true });
  const bandMatWhite = new THREE.MeshStandardMaterial({ color: 0xe6dac4, roughness: 0.84, transparent: false, depthWrite: true });
  const bandMatBlack = new THREE.MeshStandardMaterial({ color: 0x1e1a18, roughness: 0.86, transparent: false, depthWrite: true });
  [1.0, 1.95, 2.9, 3.85, 4.8, 5.75, 6.65, 7.45].forEach((by, idx) => {
    const mat = idx % 3 === 0 ? bandMatRed : idx % 3 === 1 ? bandMatWhite : bandMatBlack;
    const rTop = getNeuRadiusAtY(by + 0.12) + 0.005;
    const rBot = getNeuRadiusAtY(by - 0.12) + 0.005;
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, 0.24, 12), mat);
    ring.position.y = by;
    cayNeuGroup.add(ring);
  });

  // Tied brocade ribbons & cords along the upper pole
  const ribbonMaterials = [
    new THREE.MeshStandardMaterial({ map: textures.brocadeBaNa, roughness: 0.9, side: THREE.DoubleSide, transparent: false, depthWrite: true }),
    new THREE.MeshStandardMaterial({ map: textures.brocadeGiaRai, roughness: 0.9, side: THREE.DoubleSide, transparent: false, depthWrite: true }),
    new THREE.MeshStandardMaterial({ map: textures.brocadeXoDang, roughness: 0.9, side: THREE.DoubleSide, transparent: false, depthWrite: true }),
    new THREE.MeshStandardMaterial({ map: textures.brocadeHre, roughness: 0.9, side: THREE.DoubleSide, transparent: false, depthWrite: true }),
  ];

  const tiedRibbonPivots: Array<{ pivot: THREE.Group; baseTilt: number; phase: number }> = [];
  const tieLevels = [
    { y: 5.55, count: 4, len: 1.32, width: 0.12 },
    { y: 6.5, count: 5, len: 1.12, width: 0.105 },
    { y: 7.35, count: 4, len: 0.9, width: 0.09 },
  ];

  tieLevels.forEach((lvl, lIdx) => {
    const rTie = getNeuRadiusAtY(lvl.y);
    const knotCollar = new THREE.Mesh(
      new THREE.TorusGeometry(rTie + 0.018, 0.022, 6, 14),
      lIdx % 2 === 0 ? bandMatRed : bandMatWhite
    );
    knotCollar.rotation.x = Math.PI / 2;
    knotCollar.position.y = lvl.y;
    cayNeuGroup.add(knotCollar);

    for (let i = 0; i < lvl.count; i++) {
      const angle = (i / lvl.count) * Math.PI * 2 + lIdx * 0.45;
      const pivot = new THREE.Group();
      pivot.position.set(Math.cos(angle) * (rTie + 0.02), lvl.y, Math.sin(angle) * (rTie + 0.02));
      pivot.rotation.y = -angle + Math.PI / 2;

      const ribbonGeo = new THREE.PlaneGeometry(lvl.width, lvl.len, 2, 6);
      const rPos = ribbonGeo.attributes.position;
      for (let p = 0; p < rPos.count; p++) {
        const py = rPos.getY(p);
        const dropFrac = (lvl.len * 0.5 - py) / lvl.len;
        rPos.setZ(p, Math.sin(dropFrac * Math.PI) * 0.08 + dropFrac * 0.14);
      }
      ribbonGeo.computeVertexNormals();

      const mat = ribbonMaterials[(lIdx + i) % ribbonMaterials.length];
      const ribbon = new THREE.Mesh(ribbonGeo, mat);
      ribbon.position.set(0, -lvl.len * 0.5, 0.04);
      ribbon.castShadow = true;
      pivot.add(ribbon);

      const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, lvl.len * 0.86, 5), bandMatRed);
      cord.position.set(lvl.width * 0.35, -lvl.len * 0.43, 0.06);
      cord.rotation.x = 0.12;
      pivot.add(cord);

      const baseTilt = 0.2 + lIdx * 0.04;
      pivot.rotation.x = baseTilt;
      cayNeuGroup.add(pivot);
      tiedRibbonPivots.push({ pivot, baseTilt, phase: lIdx * 1.4 + i * 0.9 });
    }
  });

  // Woven bamboo tassels below the pointed tip
  const tasselGroup = new THREE.Group();
  tasselGroup.position.y = 7.65;
  for (let t = 0; t < 6; t++) {
    const ta = (t / 6) * Math.PI * 2;
    const strand = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.032, 0.72, 5), wovenMat);
    strand.position.set(Math.cos(ta) * 0.21, -0.32, Math.sin(ta) * 0.21);
    strand.rotation.z = Math.cos(ta) * 0.3;
    tasselGroup.add(strand);
  }
  cayNeuGroup.add(tasselGroup);
  courtyardGroup.add(cayNeuGroup);
  group.add(courtyardGroup);
  exteriorCircleColliders.push({ x: cayNeuX, z: cayNeuZ, radius: 0.52 });

  // 2. Upgraded Campfire pushed back 6m (-3.0, 1.4)
  const campfireX = -3.0;
  const campfireZ = 1.4;
  const campfireGroup = new THREE.Group();
  campfireGroup.position.set(campfireX, 0, campfireZ);

  const stoneRingMat = new THREE.MeshStandardMaterial({ map: textures.mossStone, color: 0x666b64, roughness: 0.9, transparent: false, depthWrite: true });
  for (let s = 0; s < 9; s++) {
    const sa = (s / 9) * Math.PI * 2;
    const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28, 1), stoneRingMat);
    stone.position.set(Math.cos(sa) * 1.05, 0.14, Math.sin(sa) * 1.05);
    stone.castShadow = true;
    campfireGroup.add(stone);
  }

  const courtEmberMat = new THREE.MeshStandardMaterial({
    color: 0x3b1206,
    emissive: 0xff5a1f,
    emissiveIntensity: 1.8,
    roughness: 0.8,
    transparent: false,
    depthWrite: true,
  });
  const courtEmberBed = new THREE.Mesh(new THREE.CircleGeometry(0.82, 18), courtEmberMat);
  courtEmberBed.rotation.x = -Math.PI / 2;
  courtEmberBed.position.y = 0.08;
  campfireGroup.add(courtEmberBed);

  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2;
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 1.85, 7), darkWoodMat);
    log.position.set(Math.cos(angle) * 0.45, 0.72, Math.sin(angle) * 0.45);
    log.rotation.z = Math.cos(angle) * 0.42;
    log.rotation.x = -Math.sin(angle) * 0.42;
    log.castShadow = true;
    campfireGroup.add(log);
  }

  const courtFlames: THREE.Mesh[] = [];
  [
    { color: 0xff3b1f, h: 0.82, r: 0.24 },
    { color: 0xff9a2e, h: 0.65, r: 0.18 },
    { color: 0xffd60a, h: 0.45, r: 0.12 },
  ].forEach((fl, idx) => {
    const fm = new THREE.Mesh(
      new THREE.ConeGeometry(fl.r, fl.h, 8),
      new THREE.MeshBasicMaterial({ color: fl.color, transparent: true, opacity: 0.88 })
    );
    fm.position.set((idx - 1) * 0.05, 0.2 + fl.h * 0.5, 0);
    campfireGroup.add(fm);
    courtFlames.push(fm);
  });

  const courtFireLight = new THREE.PointLight(0xff8c38, 3.8, 16, 1.4);
  courtFireLight.position.set(0, 1.2, 0);
  campfireGroup.add(courtFireLight);

  courtyardGroup.userData.update = (elapsed: number) => {
    tasselGroup.rotation.z = Math.sin(elapsed * 1.6) * 0.08;
    tasselGroup.rotation.x = Math.cos(elapsed * 1.2) * 0.05;
    tiedRibbonPivots.forEach((rb) => {
      rb.pivot.rotation.x = rb.baseTilt + Math.sin(elapsed * 2.2 + rb.phase) * 0.09;
      rb.pivot.rotation.z = Math.cos(elapsed * 1.7 + rb.phase) * 0.07;
    });
    courtEmberMat.emissiveIntensity = 1.6 + Math.sin(elapsed * 5.5) * 0.35;
    courtFireLight.intensity = (isNight ? 4.8 : 3.2) + Math.sin(elapsed * 8.2) * 0.5;
    courtFlames.forEach((f, idx) => {
      const sy = 1 + Math.sin(elapsed * 10 + idx * 1.9) * 0.18;
      f.scale.set(1 + Math.cos(elapsed * 7 + idx) * 0.08, sy, 1);
    });
  };

  for (let l = 0; l < 4; l++) {
    const la = (l / 4) * Math.PI * 2 + 0.35;
    const logSeat = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 1.1, 8), darkWoodMat);
    logSeat.rotation.z = Math.PI / 2;
    logSeat.rotation.y = la;
    logSeat.position.set(Math.cos(la) * 2.1, 0.24, Math.sin(la) * 2.1);
    logSeat.castShadow = true;
    campfireGroup.add(logSeat);
  }

  const sparkCount = 45;
  const sparkPos = new Float32Array(sparkCount * 3);
  for (let i = 0; i < sparkCount; i++) {
    sparkPos[i * 3] = (Math.random() - 0.5) * 0.9;
    sparkPos[i * 3 + 1] = 0.3 + Math.random() * 2.4;
    sparkPos[i * 3 + 2] = (Math.random() - 0.5) * 0.9;
  }
  const sparkGeo = new THREE.BufferGeometry();
  sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
  const sparkPoints = new THREE.Points(
    sparkGeo,
    new THREE.PointsMaterial({ color: 0xffbb42, size: 0.1, transparent: true, opacity: 0.75, depthWrite: false })
  );
  campfireGroup.add(sparkPoints);

  group.add(campfireGroup);
  exteriorCircleColliders.push({ x: campfireX, z: campfireZ, radius: 1.15 });

  // =========================================================================
  // 14 NPC CHARACTERS (7 Ethnic Groups, 2 per group: male/female)
  // Identical explorer geometry/proportions with 7 distinct brocade textures
  // =========================================================================
  const npcGroup = new THREE.Group();
  const ethnicBrocades = [
    textures.brocadeXoDang,
    textures.brocadeBaNa,
    textures.brocadeGieTrieng,
    textures.brocadeGiaRai,
    textures.brocadeBrau,
    textures.brocadeRoMam,
    textures.brocadeHre,
  ];

  interface NpcData {
    mesh: THREE.Group;
    headPivot: THREE.Group;
    isFemale: boolean;
    materials: THREE.Material[];
    forestX: number;
    forestZ: number;
    nightTargetX: number;
    nightTargetZ: number;
    currentX: number;
    currentZ: number;
    opacity: number;
    phase: number;
  }

  const npcs: NpcData[] = [];
  const npcCount = 14;

  // Shared geometry helpers for NPC back accessories (gùi & nỏ)
  const npcGuiPts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.088, 0.01),
    new THREE.Vector2(0.115, 0.16),
    new THREE.Vector2(0.148, 0.34),
    new THREE.Vector2(0.128, 0.34),
    new THREE.Vector2(0.098, 0.16),
    new THREE.Vector2(0.0, 0.025),
  ];
  const npcGuiGeo = new THREE.LatheGeometry(npcGuiPts, 14);
  const npcCrossbowArc = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.34, 0, -0.08),
    new THREE.Vector3(-0.16, 0, 0.06),
    new THREE.Vector3(0.0, 0, 0.095),
    new THREE.Vector3(0.16, 0, 0.06),
    new THREE.Vector3(0.34, 0, -0.08),
  ]);
  const npcCrossbowStaveGeo = new THREE.TubeGeometry(npcCrossbowArc, 14, 0.018, 6, false);

  for (let i = 0; i < npcCount; i++) {
    const gIdx = Math.floor(i / 2);
    const isFemale = i % 2 === 1;
    const brocadeTex = ethnicBrocades[gIdx % ethnicBrocades.length];

    const skinMat = new THREE.MeshStandardMaterial({ color: 0xd99e73, roughness: 0.68, transparent: true, opacity: 0, depthWrite: false });
    const hairMat = new THREE.MeshStandardMaterial({ color: 0x1e1815, roughness: 0.85, transparent: true, opacity: 0, depthWrite: false });
    const shoeMat = new THREE.MeshStandardMaterial({ color: 0x4d311d, roughness: 0.78, transparent: true, opacity: 0, depthWrite: false });
    const bandMat = new THREE.MeshStandardMaterial({ color: 0xb9272b, roughness: 0.75, transparent: true, opacity: 0, depthWrite: false });
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x1a1412, transparent: true, opacity: 0 });
    const vestMat = new THREE.MeshStandardMaterial({ map: brocadeTex, roughness: 0.82, transparent: true, opacity: 0, depthWrite: false });
    const trouserMat = new THREE.MeshStandardMaterial({ color: isFemale ? 0x2e243b : 0x20222b, roughness: 0.86, transparent: true, opacity: 0, depthWrite: false });
    const accWoodMat = new THREE.MeshStandardMaterial({ color: 0x5c361c, roughness: 0.72, transparent: true, opacity: 0, depthWrite: false });
    const accWovenMat = new THREE.MeshStandardMaterial({ map: textures.wovenBamboo, roughness: 0.82, transparent: true, opacity: 0, depthWrite: false });
    const accCordMat = new THREE.MeshStandardMaterial({ color: 0xdac8a6, roughness: 0.7, transparent: true, opacity: 0, depthWrite: false });

    const npcMaterials: THREE.Material[] = [
      skinMat, hairMat, shoeMat, bandMat, eyeMat, vestMat, trouserMat, accWoodMat, accWovenMat, accCordMat,
    ];
    disposableMaterials.push(...npcMaterials);

    const nMesh = new THREE.Group();
    const bodyPivot = new THREE.Group();
    nMesh.add(bodyPivot);

    // Torso
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.24, 0.56, 12), vestMat);
    torso.position.y = 0.92;
    torso.castShadow = true;
    bodyPivot.add(torso);

    // Sash
    const sash = new THREE.Mesh(new THREE.CylinderGeometry(0.248, 0.248, 0.1, 12), bandMat);
    sash.position.y = 0.68;
    bodyPivot.add(sash);

    // Back Accessory mounted directly on bodyPivot (back is -Z)
    if (isFemale) {
      // Female NPC: Woven rattan GÙI basket + shoulder straps
      const guiPivot = new THREE.Group();
      guiPivot.position.set(0, 0.76, -0.34);
      guiPivot.rotation.x = -0.1;

      const basket = new THREE.Mesh(npcGuiGeo, accWovenMat);
      basket.castShadow = true;
      guiPivot.add(basket);

      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.138, 0.014, 6, 16), accWoodMat);
      rim.rotation.x = Math.PI / 2;
      rim.position.y = 0.34;
      guiPivot.add(rim);

      const baseCollar = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.012, 6, 14), accWoodMat);
      baseCollar.rotation.x = Math.PI / 2;
      baseCollar.position.y = 0.02;
      guiPivot.add(baseCollar);

      [-0.08, 0.08].forEach((sx) => {
        const strapCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(sx, 0.28, 0.11),
          new THREE.Vector3(sx * 1.4, 0.36, 0.28),
          new THREE.Vector3(sx * 1.35, 0.18, 0.36),
          new THREE.Vector3(sx, 0.04, 0.11),
        ]);
        const strap = new THREE.Mesh(new THREE.TubeGeometry(strapCurve, 10, 0.013, 5, false), accWoodMat);
        guiPivot.add(strap);
      });

      bodyPivot.add(guiPivot);
    } else {
      // Male NPC: Traditional wooden NỎ crossbow worn diagonally on back
      const bowPivot = new THREE.Group();
      bowPivot.position.set(0, 0.96, -0.27);
      bowPivot.rotation.z = 0.55;

      // Wooden stock / tiller (vertical along back)
      const stock = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.54, 0.042), accWoodMat);
      stock.castShadow = true;
      bowPivot.add(stock);

      // Curved bow stave mounted near top of stock
      const stave = new THREE.Mesh(npcCrossbowStaveGeo, accWoodMat);
      stave.position.set(0, 0.2, 0.01);
      stave.castShadow = true;
      bowPivot.add(stave);

      // Bowstring connecting both tips across the stock
      const bowString = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.68, 4), accCordMat);
      bowString.rotation.z = Math.PI / 2;
      bowString.position.set(0, 0.12, -0.07);
      bowPivot.add(bowString);

      // Carrying sling strap over shoulder
      const sling = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.011, 5, 16), accWoodMat);
      sling.rotation.y = Math.PI / 2;
      sling.scale.set(0.65, 1.05, 1);
      sling.position.set(0.02, 0.02, 0.16);
      bowPivot.add(sling);

      bodyPivot.add(bowPivot);
    }

    // Head Pivot
    const headPivot = new THREE.Group();
    headPivot.position.y = 1.24;
    bodyPivot.add(headPivot);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.09, 0.12, 8), skinMat);
    neck.position.y = 0.02;
    headPivot.add(neck);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.195, 16, 14), skinMat);
    head.position.y = 0.18;
    head.castShadow = true;
    headPivot.add(head);

    [-0.065, 0.065].forEach((ex) => {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), eyeMat);
      eye.position.set(ex, 0.19, 0.172);
      headPivot.add(eye);
    });

    const hairCap = new THREE.Mesh(
      new THREE.SphereGeometry(0.205, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58),
      hairMat
    );
    hairCap.position.y = 0.19;
    hairCap.rotation.x = -0.18;
    headPivot.add(hairCap);

    const headband = new THREE.Mesh(new THREE.TorusGeometry(0.198, 0.028, 6, 18), bandMat);
    headband.rotation.x = Math.PI / 2;
    headband.position.y = 0.23;
    headPivot.add(headband);

    // Arms
    [-1, 1].forEach((side) => {
      const armPivot = new THREE.Group();
      armPivot.position.set(side * 0.27, 1.14, 0);
      const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.052, 0.36, 8), skinMat);
      sleeve.position.y = -0.16;
      sleeve.castShadow = true;
      armPivot.add(sleeve);
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), skinMat);
      hand.position.y = -0.36;
      armPivot.add(hand);
      bodyPivot.add(armPivot);
    });

    // Legs
    [-1, 1].forEach((side) => {
      const legPivot = new THREE.Group();
      legPivot.position.set(side * 0.11, 0.64, 0);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.058, 0.52, 8), trouserMat);
      leg.position.y = -0.26;
      leg.castShadow = true;
      legPivot.add(leg);
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.08, 0.19), shoeMat);
      foot.position.set(0, -0.56, 0.035);
      foot.castShadow = true;
      legPivot.add(foot);
      bodyPivot.add(legPivot);
    });

    // Forest hiding spots deep inside both forest canopies (left & right wings)
    const sideSign = i % 2 === 0 ? -1 : 1;
    const forestX = sideSign * (13.8 + (i % 3) * 1.3);
    const forestZ = -1.6 + (Math.floor(i / 2) - 3) * 1.85;

    // Night target position (forming festival circle around campfire at campfireX, campfireZ)
    const nightAngle = (i / npcCount) * Math.PI * 2;
    const nightDist = 2.25;
    const nightTargetX = campfireX + Math.cos(nightAngle) * nightDist;
    const nightTargetZ = campfireZ + Math.sin(nightAngle) * nightDist;

    nMesh.position.set(forestX, 0, forestZ);
    nMesh.visible = false;
    npcGroup.add(nMesh);

    npcs.push({
      mesh: nMesh,
      headPivot,
      isFemale,
      materials: npcMaterials,
      forestX,
      forestZ,
      nightTargetX,
      nightTargetZ,
      currentX: forestX,
      currentZ: forestZ,
      opacity: 0,
      phase: i * 0.7,
    });
  }
  group.add(npcGroup);

  // Nighttime campfire conversation state (1-2 speech bubbles max, fade in/out + rest pause)
  let convState: 'idle_wait' | 'speaking' = 'idle_wait';
  let convTimer = 0;
  let waitDuration = 1.0;
  let activePair = 0;
  let activeDialogue = 0;
  const activeBubbles: NpcSpeechBubble[] = [];
  const bubblePos1 = new THREE.Vector3();
  const bubblePos2 = new THREE.Vector3();

  function computeFadeOpacity(t: number, start: number, end: number): number {
    if (t < start || t > end) return 0;
    const fadeIn = 0.35;
    const fadeOut = 0.55;
    if (t < start + fadeIn) return (t - start) / fadeIn;
    if (t > end - fadeOut) return (end - t) / fadeOut;
    return 1;
  }

  // =========================================================================
  // INTERIOR EXHIBIT STATIONS & DETAILED ARTIFACTS
  // (Ensuring zero transparency glitches and clean spacing)
  // =========================================================================

  // =========================================================================
  // EXHIBIT 1 & 2: KHU VỰC ĐÀN T'RƯNG (Left Front Interior - Curved Arch Frame)
  // Small/short tubes high at top supported by 1 curved pole, sweeping down
  // to large/long tubes at bottom cradled on both sides by 2 curved poles
  // =========================================================================
  const trung1Group = new THREE.Group();
  trung1Group.position.set(-5.6, FLOOR_Y, -10.8);
  trung1Group.rotation.y = 0.55;

  const getTrungX = (t: number) => THREE.MathUtils.lerp(-0.78, 0.84, t);
  const getTrungCurveY = (t: number) => 1.44 - 0.90 * t - 0.14 * Math.sin(t * Math.PI);
  const getTrungRailZ = (t: number) => THREE.MathUtils.lerp(0.05, 0.42, Math.pow(t, 0.75));

  // Grounded wooden base feet at both ends (standing flush on floor y = 0)
  const smallEndFoot = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.08, 0.44), darkWoodMat);
  smallEndFoot.position.set(-1.05, 0.04, 0);
  smallEndFoot.castShadow = true;
  smallEndFoot.receiveShadow = true;
  trung1Group.add(smallEndFoot);

  const largeEndFoot = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.08, 1.08), darkWoodMat);
  largeEndFoot.position.set(1.04, 0.04, 0);
  largeEndFoot.castShadow = true;
  largeEndFoot.receiveShadow = true;
  trung1Group.add(largeEndFoot);

  // Lower horizontal stretcher connecting both floor bases for structural stability
  const lowerStretch = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 2.08, 8), darkWoodMat);
  lowerStretch.rotation.z = Math.PI / 2;
  lowerStretch.position.set(0, 0.08, 0);
  trung1Group.add(lowerStretch);

  // 1 curved bamboo/wood pole ("1 cây cong") supporting the high small-tube end
  const topArchCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-1.05, 0.06, 0),
    new THREE.Vector3(-1.08, 0.72, 0),
    new THREE.Vector3(-0.98, 1.28, 0),
    new THREE.Vector3(getTrungX(0.0), getTrungCurveY(0.0) - 0.02, 0),
    new THREE.Vector3(getTrungX(0.14), getTrungCurveY(0.14) - 0.02, 0),
    new THREE.Vector3(getTrungX(0.28), getTrungCurveY(0.28) - 0.03, 0),
  ]);
  const topArchPole = new THREE.Mesh(
    new THREE.TubeGeometry(topArchCurve, 18, 0.04, 8, false),
    darkWoodMat
  );
  topArchPole.castShadow = true;
  topArchPole.receiveShadow = true;
  trung1Group.add(topArchPole);

  // Rattan collar lashing where the 2 side ribs meet the 1 upper curved pole
  const topJoinKnot = new THREE.Mesh(new THREE.TorusGeometry(0.065, 0.018, 6, 12), rattanMat);
  topJoinKnot.position.set(getTrungX(0.04), getTrungCurveY(0.04) - 0.02, 0);
  topJoinKnot.rotation.y = Math.PI / 2;
  trung1Group.add(topJoinKnot);

  // 2 curved side poles ("2 cây cong 2 bên") cradling both sides of the large-tube lower end
  [-1, 1].forEach((side) => {
    const sideCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(1.04, 0.06, side * 0.46),
      new THREE.Vector3(1.02, 0.36, side * 0.45),
      new THREE.Vector3(getTrungX(1.0), getTrungCurveY(1.0) - 0.01, side * getTrungRailZ(1.0)),
      new THREE.Vector3(getTrungX(0.75), getTrungCurveY(0.75) - 0.01, side * getTrungRailZ(0.75)),
      new THREE.Vector3(getTrungX(0.5), getTrungCurveY(0.5) - 0.01, side * getTrungRailZ(0.5)),
      new THREE.Vector3(getTrungX(0.25), getTrungCurveY(0.25) - 0.01, side * getTrungRailZ(0.25)),
      new THREE.Vector3(getTrungX(0.0), getTrungCurveY(0.0) - 0.02, side * getTrungRailZ(0.0)),
    ]);
    const sideRib = new THREE.Mesh(
      new THREE.TubeGeometry(sideCurve, 22, 0.032, 8, false),
      bambooMat
    );
    sideRib.castShadow = true;
    sideRib.receiveShadow = true;
    trung1Group.add(sideRib);
  });

  const trungTubes: { mesh: THREE.Mesh; mat: THREE.MeshStandardMaterial; baseY: number }[] = [];
  const tubeCount = 12;
  for (let i = 0; i < tubeCount; i++) {
    const t = i / (tubeCount - 1);
    // Tubes curve smoothly down from smallest/shortest at top (t=0) to largest/longest at bottom (t=1)
    const length = THREE.MathUtils.lerp(0.38, 1.18, t);
    const radius = THREE.MathUtils.lerp(0.026, 0.056, t);
    const xPos = getTrungX(t);
    const railY = getTrungCurveY(t);
    const baseY = railY + radius + 0.026;

    const tubeMat = bambooMat.clone();
    tubeMat.transparent = false;
    tubeMat.depthWrite = true;
    disposableMaterials.push(tubeMat);

    const tubeGeo = new THREE.CylinderGeometry(radius, radius * 1.04, length, 10);
    const tube = new THREE.Mesh(tubeGeo, tubeMat);
    // Horizontal cross-tubes resting along the curved cradle ribs
    tube.rotation.x = Math.PI / 2;
    tube.position.set(xPos, baseY, 0);
    tube.castShadow = true;
    tube.receiveShadow = true;
    trung1Group.add(tube);

    // Rattan lashing cord tying each tube onto the supporting curve(s)
    if (i < 2) {
      const centerBind = new THREE.Mesh(new THREE.TorusGeometry(radius + 0.008, 0.009, 5, 10), rattanMat);
      centerBind.position.set(xPos, baseY, 0);
      trung1Group.add(centerBind);
    } else {
      const rz = getTrungRailZ(t);
      [-rz, rz].forEach((bz) => {
        const sideBind = new THREE.Mesh(new THREE.TorusGeometry(radius + 0.007, 0.008, 5, 10), rattanMat);
        sideBind.position.set(xPos, baseY, bz);
        trung1Group.add(sideBind);
      });
    }

    trungTubes.push({ mesh: tube, mat: tubeMat, baseY });
  }

  // Pair of wooden mallets resting neatly on the lower wooden foot
  [-0.14, 0.14].forEach((mz, idx) => {
    const mallet = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.02, 0.36, 8), warmWoodMat);
    mallet.rotation.z = Math.PI / 2;
    mallet.rotation.y = idx === 0 ? 0.15 : -0.15;
    mallet.position.set(1.04, 0.1, mz);
    trung1Group.add(mallet);
  });

  // Plaque placed cleanly out in front so it never clips the frame or bamboo tubes
  addPlaque(trung1Group, "Đàn T'rưng Tre Nứa", 'Nhạc cụ gõ từ ống tre vát miệng', 0, 0, 1.0, 0);

  const tPartCount = 24;
  const tPartPos = new Float32Array(tPartCount * 3);
  for (let i = 0; i < tPartCount; i++) {
    tPartPos[i * 3] = (Math.random() - 0.5) * 2.0;
    tPartPos[i * 3 + 1] = 0.8 + Math.random() * 1.1;
    tPartPos[i * 3 + 2] = (Math.random() - 0.5) * 1.0;
  }
  const tPartGeo = new THREE.BufferGeometry();
  tPartGeo.setAttribute('position', new THREE.BufferAttribute(tPartPos, 3));
  const tPartMat = new THREE.PointsMaterial({
    color: 0xffd56b,
    size: 0.11,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const tParticles = new THREE.Points(tPartGeo, tPartMat);
  trung1Group.add(tParticles);
  group.add(trung1Group);
  interiorCircleColliders.push({ x: -5.6, z: -10.8, radius: 1.4 });

  exhibits.push({
    id: 'trung_1',
    areaName: 'Khu vực Đàn T’rưng',
    artifactTitle: 'Đàn T’rưng Tre Nứa',
    effectType: 'trung',
    x: -5.6,
    z: -10.8,
    y: FLOOR_Y,
    radius: 2.35,
    group: trung1Group,
    glowRing: createGlowRing(-5.6, FLOOR_Y, -10.8, 0xf2b949),
    extraEffect: (elapsed, isNear, isInteracting) => {
      for (let i = 0; i < trungTubes.length; i++) {
        const tb = trungTubes[i];
        if (isInteracting) {
          const wave = Math.max(0, Math.sin(elapsed * 4.5 - i * 0.55));
          tb.mat.emissive.setHex(0xe8a02e);
          tb.mat.emissiveIntensity = wave * 0.95;
          tb.mesh.position.y = tb.baseY + Math.sin(elapsed * 28 + i) * 0.015 * wave;
        } else if (isNear) {
          tb.mat.emissive.setHex(0xc98a2c);
          tb.mat.emissiveIntensity = 0.22 + Math.sin(elapsed * 3 + i * 0.3) * 0.1;
          tb.mesh.position.y = tb.baseY + Math.sin(elapsed * 22 + i) * 0.006;
        } else {
          tb.mat.emissiveIntensity = 0;
          tb.mesh.position.y = tb.baseY;
        }
      }
      tPartMat.opacity = isInteracting ? 0.9 : isNear ? 0.35 : 0;
      if (isInteracting || isNear) {
        const attr = tPartGeo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < tPartCount; i++) {
          let py = attr.getY(i) + 0.012;
          if (py > 2.2) py = 0.7;
          attr.setY(i, py);
        }
        attr.needsUpdate = true;
      }
    },
  });

  // Exhibit 2: Giá Đàn & Dùi Gõ T'rưng
  const trung2Group = new THREE.Group();
  trung2Group.position.set(-5.6, FLOOR_Y, -13.8);
  trung2Group.rotation.y = 0.95;

  const bench = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.52, 0.85), darkWoodMat);
  bench.position.y = 0.26;
  bench.castShadow = true;
  bench.receiveShadow = true;
  trung2Group.add(bench);

  for (let i = 0; i < 6; i++) {
    const t = i / 5;
    // Small-to-large bamboo tubes on practice stand
    const len = THREE.MathUtils.lerp(0.38, 0.68, t);
    const rad = THREE.MathUtils.lerp(0.028, 0.044, t);
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad * 1.08, len, 8), bambooMat);
    tube.rotation.x = Math.PI / 2 - 0.18;
    tube.position.set(THREE.MathUtils.lerp(-0.45, 0.45, t), 0.64, 0);
    trung2Group.add(tube);
  }
  [-0.22, 0.22].forEach((mx, idx) => {
    const mallet = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.024, 0.42, 8), warmWoodMat);
    mallet.rotation.z = idx === 0 ? 0.45 : -0.45;
    mallet.rotation.x = Math.PI / 2;
    mallet.position.set(mx, 0.56, 0.28);
    trung2Group.add(mallet);
  });
  addPlaque(trung2Group, "Diễn Tấu Đàn T'rưng", 'Dùi gõ & âm thanh suối ngàn', 0, 0, 0.72, 0);
  group.add(trung2Group);
  interiorCircleColliders.push({ x: -5.6, z: -13.8, radius: 1.25 });

  exhibits.push({
    id: 'trung_2',
    areaName: 'Khu vực Đàn T’rưng',
    artifactTitle: 'Giá Đàn & Dùi Gõ T’rưng',
    effectType: 'trung',
    x: -5.6,
    z: -13.8,
    y: FLOOR_Y,
    radius: 2.3,
    group: trung2Group,
    glowRing: createGlowRing(-5.6, FLOOR_Y, -13.8, 0xf2b949),
  });

  // =========================================================================
  // EXHIBIT 3 & 4: KHU VỰC CỒNG CHIÊNG (Left Back Interior)
  // =========================================================================
  function createGongDisc(radius: number, hasBoss: boolean): THREE.Group {
    const g = new THREE.Group();
    // Completely solid bronze cylinder disc (never a hollow ring/torus)
    const solidDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(radius, radius * 0.96, 0.065, 32),
      bronzeMat
    );
    solidDisc.rotation.x = Math.PI / 2;
    solidDisc.castShadow = true;
    solidDisc.receiveShadow = true;
    g.add(solidDisc);

    // Subtle outer bevel lip
    const rimMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 1.02, radius * 1.02, 0.035, 32),
      bronzeMat
    );
    rimMesh.rotation.x = Math.PI / 2;
    rimMesh.position.z = -0.025;
    g.add(rimMesh);

    // Solid hemispherical center boss for "Cồng có núm"
    if (hasBoss) {
      const boss = new THREE.Mesh(
        new THREE.SphereGeometry(radius * 0.24, 18, 12),
        bronzeMat
      );
      boss.scale.set(1, 1, 0.58);
      boss.position.z = 0.03;
      boss.castShadow = true;
      g.add(boss);
    }
    return g;
  }

  function createSoundWaveRings(parent: THREE.Group, x: number, y: number, z: number) {
    const rings: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial }[] = [];
    for (let i = 0; i < 3; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffd266,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const rMesh = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.52, 36), mat);
      rMesh.position.set(x, y, z + 0.14);
      parent.add(rMesh);
      rings.push({ mesh: rMesh, mat });
    }
    return rings;
  }

  const gong1Group = new THREE.Group();
  gong1Group.position.set(-5.2, FLOOR_Y, -17.4);
  gong1Group.rotation.y = 0.65;

  [-1.35, 1.35].forEach((gx) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 2.2, 8), darkWoodMat);
    post.position.set(gx, 1.1, 0);
    post.castShadow = true;
    gong1Group.add(post);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.72), darkWoodMat);
    foot.position.set(gx, 0.07, 0);
    gong1Group.add(foot);
  });
  const gongBar1 = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 3.05, 8), darkWoodMat);
  gongBar1.rotation.z = Math.PI / 2;
  gongBar1.position.set(0, 2.02, 0);
  gong1Group.add(gongBar1);

  [0.44, 0.37, 0.31, 0.26].forEach((gr, idx) => {
    const gx = THREE.MathUtils.lerp(-0.9, 0.92, idx / 3);
    const gy = 1.28 - idx * 0.04;
    const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 2.02 - gy, 6), rattanMat);
    rope.position.set(gx, gy + (2.02 - gy) * 0.5, 0);
    gong1Group.add(rope);

    const gong = createGongDisc(gr, true);
    gong.position.set(gx, gy, 0.04);
    gong1Group.add(gong);
  });
  addPlaque(gong1Group, 'Dàn Cồng (Có Núm)', 'Nhạc cụ đồng linh thiêng Tây Nguyên', 0, 0, 0.75, 0);
  const gong1Waves = createSoundWaveRings(gong1Group, -0.35, 1.26, 0.06);
  group.add(gong1Group);
  interiorCircleColliders.push({ x: -5.2, z: -17.4, radius: 1.45 });

  exhibits.push({
    id: 'gong_1',
    areaName: 'Khu vực Cồng Chiêng',
    artifactTitle: 'Dàn Cồng (Chiêng Có Núm)',
    effectType: 'gong',
    x: -5.2,
    z: -17.4,
    y: FLOOR_Y,
    radius: 2.4,
    group: gong1Group,
    glowRing: createGlowRing(-5.2, FLOOR_Y, -17.4, 0xffc847),
    extraEffect: (elapsed, isNear, isInteracting) => {
      const active = isNear || isInteracting;
      gong1Waves.forEach((w, idx) => {
        if (!active) {
          w.mat.opacity = 0;
          return;
        }
        const phase = (elapsed * (isInteracting ? 1.5 : 0.9) + idx * 0.33) % 1;
        const sc = 0.6 + phase * (isInteracting ? 2.8 : 1.9);
        w.mesh.scale.setScalar(sc);
        w.mat.opacity = (1 - phase) * (isInteracting ? 0.78 : 0.45);
      });
    },
  });

  const gong2Group = new THREE.Group();
  gong2Group.position.set(-2.2, FLOOR_Y, -19.8);
  gong2Group.rotation.y = 0.22;

  [-1.2, 1.2].forEach((gx) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.09, 2.05, 8), darkWoodMat);
    post.position.set(gx, 1.02, 0);
    post.castShadow = true;
    gong2Group.add(post);
  });
  const gongBar2 = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.7, 8), darkWoodMat);
  gongBar2.rotation.z = Math.PI / 2;
  gongBar2.position.set(0, 1.9, 0);
  gong2Group.add(gongBar2);

  [0.36, 0.31, 0.27, 0.23].forEach((gr, idx) => {
    const gx = THREE.MathUtils.lerp(-0.78, 0.78, idx / 3);
    const gy = 1.22;
    const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.68, 6), rattanMat);
    rope.position.set(gx, 1.56, 0);
    gong2Group.add(rope);
    const flatGong = createGongDisc(gr, false);
    flatGong.position.set(gx, gy, 0.04);
    gong2Group.add(flatGong);
  });
  addPlaque(gong2Group, 'Bộ Chiêng Bằng', 'Di sản văn hóa phi vật thể UNESCO', 0, 0, 0.72, 0);
  const gong2Waves = createSoundWaveRings(gong2Group, 0, 1.22, 0.06);
  group.add(gong2Group);
  interiorCircleColliders.push({ x: -2.2, z: -19.8, radius: 1.35 });

  exhibits.push({
    id: 'gong_2',
    areaName: 'Khu vực Cồng Chiêng',
    artifactTitle: 'Bộ Chiêng Bằng Truyền Thống',
    effectType: 'gong',
    x: -2.2,
    z: -19.8,
    y: FLOOR_Y,
    radius: 2.35,
    group: gong2Group,
    glowRing: createGlowRing(-2.2, FLOOR_Y, -19.8, 0xffc847),
    extraEffect: (elapsed, isNear, isInteracting) => {
      const active = isNear || isInteracting;
      gong2Waves.forEach((w, idx) => {
        if (!active) {
          w.mat.opacity = 0;
          return;
        }
        const phase = (elapsed * (isInteracting ? 1.5 : 0.9) + idx * 0.33) % 1;
        const sc = 0.6 + phase * (isInteracting ? 2.6 : 1.75);
        w.mesh.scale.setScalar(sc);
        w.mat.opacity = (1 - phase) * (isInteracting ? 0.75 : 0.42);
      });
    },
  });

  // =========================================================================
  // EXHIBIT 5 & 6: KHU VỰC NÔNG CỤ TRUYỀN THỐNG (Right Front Interior)
  // =========================================================================
  function createGuiBasket(scale: number): THREE.Group {
    const g = new THREE.Group();
    const pts = [
      new THREE.Vector2(0.0, 0.08),
      new THREE.Vector2(0.18 * scale, 0.09),
      new THREE.Vector2(0.22 * scale, 0.35 * scale),
      new THREE.Vector2(0.29 * scale, 0.66 * scale),
      new THREE.Vector2(0.25 * scale, 0.66 * scale),
      new THREE.Vector2(0.19 * scale, 0.35 * scale),
      new THREE.Vector2(0.0, 0.12),
    ];
    const body = new THREE.Mesh(new THREE.LatheGeometry(pts, 20), wovenMat);
    body.castShadow = true;
    g.add(body);

    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(0.275 * scale, 0.025 * scale, 8, 20),
      rattanMat
    );
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.66 * scale;
    g.add(rim);

    [
      [-0.14, -0.14], [0.14, -0.14], [-0.14, 0.14], [0.14, 0.14],
    ].forEach(([fx, fz]) => {
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.025 * scale, 0.02 * scale, 0.12, 6), darkWoodMat);
      foot.position.set(fx * scale, 0.06, fz * scale);
      g.add(foot);
    });

    [-0.13, 0.13].forEach((sx) => {
      const strapCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sx * scale, 0.56 * scale, 0.23 * scale),
        new THREE.Vector3(sx * 1.15 * scale, 0.38 * scale, 0.34 * scale),
        new THREE.Vector3(sx * scale, 0.14 * scale, 0.21 * scale),
      ]);
      const strap = new THREE.Mesh(
        new THREE.TubeGeometry(strapCurve, 10, 0.018 * scale, 5, false),
        rattanMat
      );
      g.add(strap);
    });
    return g;
  }

  const tools1Group = new THREE.Group();
  tools1Group.position.set(5.6, FLOOR_Y, -10.8);
  tools1Group.rotation.y = -0.55;

  const plinth1 = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.05, 0.42, 16), darkWoodMat);
  plinth1.position.y = 0.21;
  plinth1.receiveShadow = true;
  plinth1.castShadow = true;
  tools1Group.add(plinth1);

  const guiMain = createGuiBasket(1.15);
  guiMain.position.set(-0.28, 0.42, 0);
  guiMain.rotation.y = 0.4;
  tools1Group.add(guiMain);

  const guiSmall = createGuiBasket(0.82);
  guiSmall.position.set(0.36, 0.42, 0.1);
  guiSmall.rotation.y = -0.35;
  tools1Group.add(guiSmall);

  addPlaque(tools1Group, 'Gùi Mây Tre Truyền Thống', 'Mang nông sản & vật dụng lên rẫy', 0, 0, 0.92, 0);
  group.add(tools1Group);
  interiorCircleColliders.push({ x: 5.6, z: -10.8, radius: 1.35 });

  exhibits.push({
    id: 'tools_1',
    areaName: 'Khu vực Nông Cụ',
    artifactTitle: 'Gùi Đan Mây Tre Truyền Thống',
    effectType: 'tools',
    x: 5.6,
    z: -10.8,
    y: FLOOR_Y,
    radius: 2.35,
    group: tools1Group,
    glowRing: createGlowRing(5.6, FLOOR_Y, -10.8, 0xe89b3c),
    extraEffect: (elapsed, _isNear, isInteracting) => {
      guiMain.position.y = isInteracting ? 0.56 + Math.sin(elapsed * 2.5) * 0.05 : 0.42;
      guiMain.rotation.y = isInteracting ? 0.4 + elapsed * 0.8 : 0.4;
    },
  });

  const tools2Group = new THREE.Group();
  tools2Group.position.set(5.6, FLOOR_Y, -13.8);
  tools2Group.rotation.y = -0.92;

  const toolRack = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.46, 0.9), darkWoodMat);
  toolRack.position.y = 0.23;
  toolRack.castShadow = true;
  toolRack.receiveShadow = true;
  tools2Group.add(toolRack);

  [-0.78, 0.78].forEach((rx) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 1.55, 8), darkWoodMat);
    post.position.set(rx, 0.78, -0.32);
    tools2Group.add(post);
  });
  const rackRail = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.72, 8), bambooMat);
  rackRail.rotation.z = Math.PI / 2;
  rackRail.position.set(0, 1.42, -0.32);
  tools2Group.add(rackRail);

  const stickGroup = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 1.65, 8), warmWoodMat);
  shaft.position.y = 0.82;
  stickGroup.add(shaft);
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.038, 0.22, 8), new THREE.MeshStandardMaterial({ color: 0x5c5d63, metalness: 0.7, roughness: 0.35, transparent: false, depthWrite: true }));
  tip.rotation.x = Math.PI;
  tip.position.y = 0.02;
  stickGroup.add(tip);
  stickGroup.position.set(-0.48, 0.48, -0.14);
  stickGroup.rotation.x = -0.18;
  tools2Group.add(stickGroup);

  const hoeGroup = new THREE.Group();
  const hoeHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 1.15, 8), warmWoodMat);
  hoeHandle.position.y = 0.56;
  hoeGroup.add(hoeHandle);
  const hoeBlade = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.02, 0.26), new THREE.MeshStandardMaterial({ color: 0x4b4e54, metalness: 0.75, roughness: 0.35, transparent: false, depthWrite: true }));
  hoeBlade.position.set(0, 0.06, 0.11);
  hoeBlade.rotation.x = 0.22;
  hoeGroup.add(hoeBlade);
  hoeGroup.position.set(0.0, 0.48, -0.1);
  hoeGroup.rotation.x = -0.15;
  tools2Group.add(hoeGroup);

  const niaGroup = new THREE.Group();
  const niaDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.36, 0.04, 24), wovenMat);
  niaGroup.add(niaDisc);
  const niaRim = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.024, 8, 24), rattanMat);
  niaRim.rotation.x = Math.PI / 2;
  niaRim.position.y = 0.02;
  niaGroup.add(niaRim);
  niaGroup.position.set(0.55, 0.78, 0.06);
  niaGroup.rotation.x = 0.85;
  tools2Group.add(niaGroup);

  addPlaque(tools2Group, 'Nông Cụ & Đan Lát', 'Gậy chọc lỗ, cuốc rẫy và nia tre', 0, 0, 0.78, 0);
  group.add(tools2Group);
  interiorCircleColliders.push({ x: 5.6, z: -13.8, radius: 1.3 });

  exhibits.push({
    id: 'tools_2',
    areaName: 'Khu vực Nông Cụ',
    artifactTitle: 'Gậy Chọc Lỗ & Dụng Cụ Đan Lát',
    effectType: 'tools',
    x: 5.6,
    z: -13.8,
    y: FLOOR_Y,
    radius: 2.3,
    group: tools2Group,
    glowRing: createGlowRing(5.6, FLOOR_Y, -13.8, 0xe89b3c),
    extraEffect: (elapsed, _isNear, isInteracting) => {
      niaGroup.rotation.z = isInteracting ? Math.sin(elapsed * 2.5) * 0.14 : 0;
    },
  });

  // =========================================================================
  // EXHIBIT 7 & 8: KHU VỰC THỔ CẨM (Museum-Grade 3D Displays + Real Documentary Photos)
  // =========================================================================
  const xoDangMat = new THREE.MeshStandardMaterial({
    color: 0xd6c4ae, // Warm museum textile tint harmonizing with the dark timber environment
    map: textures.brocadeXoDang,
    roughness: 0.88,
    metalness: 0.0,
    emissive: 0x0a0704,
    emissiveIntensity: 0.06,
    side: THREE.DoubleSide,
    transparent: false,
    depthWrite: true,
  });
  const jraiMat = new THREE.MeshStandardMaterial({
    color: 0xd6c4ae, // Warm museum textile tint harmonizing with the dark timber environment
    map: textures.brocadeGiaRai,
    roughness: 0.88,
    metalness: 0.0,
    emissive: 0x0a0704,
    emissiveIntensity: 0.06,
    side: THREE.DoubleSide,
    transparent: false,
    depthWrite: true,
  });
  const darkIndigoYarnMat = new THREE.MeshStandardMaterial({
    color: 0x161a26, // Natural deep indigo dyed warp yarns matching brocade ground
    roughness: 0.90,
    metalness: 0.0,
    transparent: false,
    depthWrite: true,
  });
  const cottonCordMat = new THREE.MeshStandardMaterial({
    color: 0xf0e6d2,
    roughness: 0.88,
    metalness: 0.0,
    transparent: false,
    depthWrite: true,
  });
  const yarnRedMat = new THREE.MeshStandardMaterial({
    color: 0xa82025,
    roughness: 0.85,
    metalness: 0.0,
    transparent: false,
    depthWrite: true,
  });
  const yarnGoldMat = new THREE.MeshStandardMaterial({
    color: 0xd49b32,
    roughness: 0.85,
    metalness: 0.0,
    transparent: false,
    depthWrite: true,
  });
  const clothLiningMat = new THREE.MeshStandardMaterial({
    color: 0x2b1e15,
    roughness: 0.90,
    metalness: 0.0,
    transparent: false,
    depthWrite: true,
  });
  disposableMaterials.push(
    xoDangMat,
    jraiMat,
    darkIndigoYarnMat,
    cottonCordMat,
    yarnRedMat,
    yarnGoldMat,
    clothLiningMat
  );

  // Helper: create naturally draped tapestry PlaneGeometry (unit 1x1 so scale sets exact aspect)
  function createDrapedClothGeo(): THREE.PlaneGeometry {
    const geo = new THREE.PlaneGeometry(1, 1, 12, 16);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const px = pos.getX(i);
      const py = pos.getY(i);
      // Pin top seam flat (y = +0.5 -> 0), gentle gravity belly & soft vertical pleats
      const hangFactor = 1 - (py + 0.5);
      const belly = Math.sin(hangFactor * Math.PI) * 0.024;
      const pleat = Math.sin(px * Math.PI * 3.0) * 0.012 * hangFactor;
      pos.setZ(i, belly + pleat);
    }
    geo.computeVertexNormals();
    return geo;
  }

  // Helper: add delicate cotton fringe tassels along a bottom bar
  function addFringeTassels(parent: THREE.Group, width: number, y: number, z: number, count = 16) {
    const fringeGroup = new THREE.Group();
    fringeGroup.position.set(0, y, z);
    const strandGeo = new THREE.CylinderGeometry(0.005, 0.003, 0.095, 5);
    for (let i = 0; i < count; i++) {
      const t = count > 1 ? i / (count - 1) - 0.5 : 0;
      const strand = new THREE.Mesh(strandGeo, cottonCordMat);
      strand.position.set(t * width * 0.92, -0.048, 0);
      fringeGroup.add(strand);
    }
    parent.add(fringeGroup);
    return fringeGroup;
  }

  // -------------------------------------------------------------------------
  // EXHIBIT 7: THỔ CẨM & KHUNG DỆT XƠ ĐĂNG
  // -------------------------------------------------------------------------
  const brocade1Group = new THREE.Group();
  brocade1Group.position.set(5.2, FLOOR_Y, -17.4);
  brocade1Group.rotation.y = -0.65;

  // Soft, warm museum fill light calibrated to avoid washing out the deep indigo textile base
  const brocade1FillLight = new THREE.PointLight(0xffddb4, 0.92, 4.5, 1.5);
  brocade1FillLight.position.set(0, 2.1, 0.75);
  brocade1Group.add(brocade1FillLight);

  // Low timber exhibition plinth with dark-wood molding
  const plinth1Rim = new THREE.Mesh(new THREE.BoxGeometry(3.02, 0.06, 1.66), darkWoodMat);
  plinth1Rim.position.set(0, 0.03, 0.08);
  plinth1Rim.receiveShadow = true;
  brocade1Group.add(plinth1Rim);

  const plinth1Deck = new THREE.Mesh(new THREE.BoxGeometry(2.88, 0.08, 1.54), warmWoodMat);
  plinth1Deck.position.set(0, 0.09, 0.08);
  plinth1Deck.receiveShadow = true;
  plinth1Deck.castShadow = true;
  brocade1Group.add(plinth1Deck);

  // Left: Carved Upright Display Frame for Xơ Đăng Tapestry
  const banner1CenterX = -0.64;
  const banner1Z = -0.06;
  [-1.26, -0.02].forEach((px) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.072, 2.34, 8), darkWoodMat);
    post.position.set(px, 0.12 + 1.17, banner1Z);
    post.castShadow = true;
    brocade1Group.add(post);

    const baseCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.095, 0.12, 8), darkWoodMat);
    baseCollar.position.set(px, 0.18, banner1Z);
    brocade1Group.add(baseCollar);
  });

  const frame1TopBar = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 1.48, 10), bambooMat);
  frame1TopBar.rotation.z = Math.PI / 2;
  frame1TopBar.position.set(banner1CenterX, 2.36, banner1Z);
  frame1TopBar.castShadow = true;
  brocade1Group.add(frame1TopBar);

  [-1.26, -0.02].forEach((px) => {
    const lashing = new THREE.Mesh(new THREE.TorusGeometry(0.062, 0.015, 6, 12), rattanMat);
    lashing.rotation.y = Math.PI / 4;
    lashing.position.set(px, 2.36, banner1Z);
    brocade1Group.add(lashing);
  });

  const banner1Anchor = new THREE.Group();
  banner1Anchor.position.set(banner1CenterX, 0, banner1Z + 0.02);
  brocade1Group.add(banner1Anchor);

  // Initial aspect ratio: 896 / 1008 = 0.8889
  const initXoDangAspect = 896 / 1008;
  const xoDangBanner = new THREE.Mesh(createDrapedClothGeo(), xoDangMat);
  const xoDangInitW = 1.04;
  const xoDangInitH = xoDangInitW / initXoDangAspect;
  xoDangBanner.scale.set(xoDangInitW, xoDangInitH, 1);
  xoDangBanner.position.set(0, 2.26 - xoDangInitH * 0.5, 0);
  xoDangBanner.castShadow = true;
  banner1Anchor.add(xoDangBanner);

  // Museum exhibition backboard framing the tapestry against the wooden wall
  const banner1Backing = new THREE.Mesh(
    new THREE.BoxGeometry(xoDangInitW + 0.10, xoDangInitH + 0.08, 0.018),
    darkWoodMat
  );
  banner1Backing.position.set(0, 2.26 - xoDangInitH * 0.5, -0.018);
  banner1Backing.receiveShadow = true;
  banner1Anchor.add(banner1Backing);

  // Woven loops connecting top edge flush to bamboo bar
  [-0.36, 0, 0.36].forEach((lx) => {
    const loop = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.012, 6, 12), cottonCordMat);
    loop.rotation.y = Math.PI / 2;
    loop.position.set(lx, 2.31, -0.01);
    banner1Anchor.add(loop);
  });

  const banner1BottomDowel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.024, 0.024, 1.12, 8),
    darkWoodMat
  );
  banner1BottomDowel.rotation.z = Math.PI / 2;
  banner1BottomDowel.position.set(0, 2.26 - xoDangInitH, 0.01);
  banner1Anchor.add(banner1BottomDowel);
  const banner1Fringe = addFringeTassels(banner1Anchor, 1.0, 2.26 - xoDangInitH - 0.01, 0.01, 16);

  // Right: Authentic Slanted Backstrap Loom (Khung dệt Tây Nguyên)
  const loomCenterX = 0.72;
  const loomBackZ = -0.34;
  const loomFrontZ = 0.52;
  const loomBeamTopY = 1.38;
  const loomBeamFrontY = 0.24;

  // Back upright supports + upper warp beam
  [-0.42, 0.42].forEach((ox) => {
    const backPost = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.052, 1.32, 8), darkWoodMat);
    backPost.position.set(loomCenterX + ox, 0.12 + 0.66, loomBackZ);
    backPost.castShadow = true;
    brocade1Group.add(backPost);

    const railCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(loomCenterX + ox, loomBeamFrontY, loomFrontZ),
      new THREE.Vector3(loomCenterX + ox, loomBeamTopY, loomBackZ),
    ]);
    const sideRail = new THREE.Mesh(new THREE.TubeGeometry(railCurve, 6, 0.032, 7, false), darkWoodMat);
    sideRail.castShadow = true;
    brocade1Group.add(sideRail);
  });

  const warpBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.96, 8), warmWoodMat);
  warpBeam.rotation.z = Math.PI / 2;
  warpBeam.position.set(loomCenterX, loomBeamTopY, loomBackZ);
  warpBeam.castShadow = true;
  brocade1Group.add(warpBeam);

  const footBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.96, 8), darkWoodMat);
  footBeam.rotation.z = Math.PI / 2;
  footBeam.position.set(loomCenterX, loomBeamFrontY, loomFrontZ);
  footBeam.castShadow = true;
  brocade1Group.add(footBeam);

  // Slanted plane aligned precisely with the rails
  const loomSpanY = loomBeamTopY - loomBeamFrontY;
  const loomSpanZ = loomFrontZ - loomBackZ;
  const loomLength = Math.hypot(loomSpanY, loomSpanZ);
  const loomTiltX = -Math.atan2(loomSpanZ, loomSpanY);

  const loomPlaneGroup = new THREE.Group();
  loomPlaneGroup.position.set(
    loomCenterX,
    (loomBeamFrontY + loomBeamTopY) * 0.5,
    (loomFrontZ + loomBackZ) * 0.5
  );
  loomPlaneGroup.rotation.x = loomTiltX;
  brocade1Group.add(loomPlaneGroup);

  // Solid timber weaving board underneath the cloth & warp threads
  const loomBed = new THREE.Mesh(
    new THREE.BoxGeometry(0.72, loomLength * 0.96, 0.018),
    darkWoodMat
  );
  loomBed.position.set(0, 0, -0.016);
  loomBed.receiveShadow = true;
  loomPlaneGroup.add(loomBed);

  // Indigo-dyed warp threads matching the dark textile ground with red & gold accents
  const warpThreadGeo = new THREE.CylinderGeometry(0.0035, 0.0035, loomLength * 0.92, 4);
  for (let i = 0; i < 17; i++) {
    const t = i / 16 - 0.5;
    const isRed = i === 2 || i === 3 || i === 13 || i === 14;
    const isGold = i === 7 || i === 9;
    const mat = isRed ? yarnRedMat : isGold ? yarnGoldMat : darkIndigoYarnMat;
    const thread = new THREE.Mesh(warpThreadGeo, mat);
    thread.position.set(t * 0.64, 0, -0.004);
    loomPlaneGroup.add(thread);
  }

  // Woven cloth spanning lower portion of the slanted loom (exact natural aspect ratio)
  const loomCloth = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), xoDangMat);
  const loomInitW = 0.68;
  const loomInitH = loomInitW / initXoDangAspect;
  loomCloth.scale.set(loomInitW, loomInitH, 1);
  loomCloth.position.set(0, -loomLength * 0.5 + loomInitH * 0.5 + 0.06, 0.004);
  loomCloth.castShadow = true;
  loomPlaneGroup.add(loomCloth);

  // Bamboo heddle rod & wooden batten resting right across the active weaving edge
  const heddleRod = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.88, 8), bambooMat);
  heddleRod.rotation.z = Math.PI / 2;
  heddleRod.position.set(0, 0.24, 0.024);
  loomPlaneGroup.add(heddleRod);

  const shuttle = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.032, 0.048), warmWoodMat);
  shuttle.position.set(0.04, 0.14, 0.03);
  shuttle.rotation.z = 0.06;
  loomPlaneGroup.add(shuttle);

  // Natural dyed yarn spools resting neatly beside the loom
  [
    { x: 1.24, z: 0.36, mat: yarnRedMat },
    { x: 1.29, z: 0.16, mat: yarnGoldMat },
  ].forEach((sp) => {
    const spool = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.072, 0.18, 10), sp.mat);
    spool.position.set(sp.x, 0.13 + 0.09, sp.z);
    spool.castShadow = true;
    brocade1Group.add(spool);
  });

  textures.onBrocadeAspect('xodang', (aspect) => {
    const maxW = 1.04;
    const maxH = 1.38;
    const w = aspect >= maxW / maxH ? maxW : maxH * aspect;
    const h = w / aspect;
    xoDangBanner.scale.set(w, h, 1);
    xoDangBanner.position.y = 2.26 - h * 0.5;
    banner1Backing.scale.set((w + 0.10) / (xoDangInitW + 0.10), (h + 0.08) / (xoDangInitH + 0.08), 1);
    banner1Backing.position.y = 2.26 - h * 0.5;
    banner1BottomDowel.scale.set(1, (w + 0.08) / 1.12, 1);
    banner1BottomDowel.position.y = 2.26 - h;
    banner1Fringe.position.y = 2.26 - h - 0.01;

    const loomW = Math.min(0.70, loomLength * 0.64 * aspect);
    const loomH = loomW / aspect;
    loomCloth.scale.set(loomW, loomH, 1);
    loomCloth.position.y = -loomLength * 0.5 + loomH * 0.5 + 0.06;
  });

  addPlaque(brocade1Group, 'Thổ Cẩm & Khung Dệt Xơ Đăng', 'Sợi bông tự nhiên, nhuộm màu từ rừng', 0, 0.04, 1.02, 0);
  group.add(brocade1Group);
  interiorCircleColliders.push({ x: 5.2, z: -17.4, radius: 1.6 });

  exhibits.push({
    id: 'brocade_1',
    areaName: 'Khu vực Thổ Cẩm',
    artifactTitle: 'Thổ Cẩm & Khung Dệt Xơ Đăng',
    effectType: 'brocade',
    x: 5.2,
    z: -17.4,
    y: FLOOR_Y,
    radius: 2.5,
    group: brocade1Group,
    glowRing: createGlowRing(5.2, FLOOR_Y, -17.4, 0xe85a4f),
    extraEffect: (elapsed, isNear, isInteracting) => {
      // Warm subtle ambient focus without washing out the dark fabric ground
      const targetEmissive = isInteracting
        ? 0x22150a
        : isNear
        ? 0x140d06
        : 0x0a0704;
      xoDangMat.emissive.setHex(targetEmissive);
      xoDangMat.emissiveIntensity = isInteracting
        ? 0.16 + Math.sin(elapsed * 3.5) * 0.04
        : isNear
        ? 0.12
        : 0.06;
    },
  });

  // -------------------------------------------------------------------------
  // EXHIBIT 8: TRANG PHỤC & TẤM CHOÀNG JRAI
  // -------------------------------------------------------------------------
  const brocade2Group = new THREE.Group();
  brocade2Group.position.set(2.2, FLOOR_Y, -19.8);
  brocade2Group.rotation.y = -0.22;

  // Soft, warm museum fill light calibrated to avoid washing out the deep indigo textile base
  const brocade2FillLight = new THREE.PointLight(0xffddb4, 0.92, 4.5, 1.5);
  brocade2FillLight.position.set(0, 2.1, 0.75);
  brocade2Group.add(brocade2FillLight);

  const plinth2Rim = new THREE.Mesh(new THREE.BoxGeometry(2.84, 0.06, 1.54), darkWoodMat);
  plinth2Rim.position.set(0, 0.03, 0.06);
  plinth2Rim.receiveShadow = true;
  brocade2Group.add(plinth2Rim);

  const plinth2Deck = new THREE.Mesh(new THREE.BoxGeometry(2.70, 0.08, 1.42), warmWoodMat);
  plinth2Deck.position.set(0, 0.09, 0.06);
  plinth2Deck.receiveShadow = true;
  plinth2Deck.castShadow = true;
  brocade2Group.add(plinth2Deck);

  // Left: Carved Shawl Hanging Rack for Jrai Blanket/Shawl
  const shawlCenterX = -0.58;
  const shawlZ = -0.04;
  [-1.14, -0.02].forEach((px) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.068, 2.28, 8), darkWoodMat);
    post.position.set(px, 0.12 + 1.14, shawlZ);
    post.castShadow = true;
    brocade2Group.add(post);

    // Subtle carved finial tip
    const finial = new THREE.Mesh(new THREE.ConeGeometry(0.058, 0.16, 8), darkWoodMat);
    finial.position.set(px, 2.46, shawlZ);
    brocade2Group.add(finial);
  });

  const rail2 = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.046, 1.38, 10), bambooMat);
  rail2.rotation.z = Math.PI / 2;
  rail2.position.set(shawlCenterX, 2.26, shawlZ);
  rail2.castShadow = true;
  brocade2Group.add(rail2);

  [-1.14, -0.02].forEach((px) => {
    const lashing = new THREE.Mesh(new THREE.TorusGeometry(0.058, 0.014, 6, 12), rattanMat);
    lashing.rotation.y = Math.PI / 4;
    lashing.position.set(px, 2.26, shawlZ);
    brocade2Group.add(lashing);
  });

  const shawlAnchor = new THREE.Group();
  shawlAnchor.position.set(shawlCenterX, 0, shawlZ + 0.02);
  brocade2Group.add(shawlAnchor);

  // Initial aspect ratio: 896 / 1200 = 0.7467
  const initJraiAspect = 896 / 1200;
  const shawlMesh = new THREE.Mesh(createDrapedClothGeo(), jraiMat);
  const shawlInitW = 0.96;
  const shawlInitH = shawlInitW / initJraiAspect;
  shawlMesh.scale.set(shawlInitW, shawlInitH, 1);
  shawlMesh.position.set(0, 2.16 - shawlInitH * 0.5, 0);
  shawlMesh.castShadow = true;
  shawlAnchor.add(shawlMesh);

  // Museum exhibition backboard framing the tapestry against the wooden wall
  const shawlBacking = new THREE.Mesh(
    new THREE.BoxGeometry(shawlInitW + 0.10, shawlInitH + 0.08, 0.018),
    darkWoodMat
  );
  shawlBacking.position.set(0, 2.16 - shawlInitH * 0.5, -0.018);
  shawlBacking.receiveShadow = true;
  shawlAnchor.add(shawlBacking);

  [-0.32, 0, 0.32].forEach((lx) => {
    const loop = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.011, 6, 12), cottonCordMat);
    loop.rotation.y = Math.PI / 2;
    loop.position.set(lx, 2.21, -0.01);
    shawlAnchor.add(loop);
  });

  const shawlBottomDowel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.023, 0.023, 1.04, 8),
    darkWoodMat
  );
  shawlBottomDowel.rotation.z = Math.PI / 2;
  shawlBottomDowel.position.set(0, 2.16 - shawlInitH, 0.01);
  shawlAnchor.add(shawlBottomDowel);
  const shawlFringe = addFringeTassels(shawlAnchor, 0.92, 2.16 - shawlInitH - 0.01, 0.01, 15);

  // Right: Traditional Carved Wooden Costume Display Stand (No pitch-black mannequin!)
  const mannequinX = 0.64;
  const mannequinZ = 0.12;
  const costumeStandGroup = new THREE.Group();
  costumeStandGroup.position.set(mannequinX, 0.13, mannequinZ);
  brocade2Group.add(costumeStandGroup);

  // Polished timber stand base
  const standFoot = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.08, 14), darkWoodMat);
  standFoot.position.y = 0.04;
  costumeStandGroup.add(standFoot);

  const standPole = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.046, 1.62, 8), darkWoodMat);
  standPole.position.y = 0.85;
  standPole.castShadow = true;
  costumeStandGroup.add(standPole);

  const standNeck = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), warmWoodMat);
  standNeck.position.y = 1.68;
  costumeStandGroup.add(standNeck);

  // Carved wooden shoulder crossbar holding the tunic
  const shoulderBar = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.68, 8), warmWoodMat);
  shoulderBar.rotation.z = Math.PI / 2;
  shoulderBar.position.y = 1.56;
  shoulderBar.castShadow = true;
  costumeStandGroup.add(shoulderBar);

  [-0.34, 0.34].forEach((tipX) => {
    const tipFinial = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), darkWoodMat);
    tipFinial.position.set(tipX, 1.56, 0);
    costumeStandGroup.add(tipFinial);
  });

  // Inner warm timber chest frame (supports natural 3D garment volume with zero black geometry)
  const chestSupport = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.58, 0.16), clothLiningMat);
  chestSupport.position.y = 1.24;
  costumeStandGroup.add(chestSupport);

  // Draped front & back authentic Jrai brocade tunic panels
  const tunicFront = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), jraiMat);
  const tunicInitW = 0.50;
  const tunicInitH = tunicInitW / initJraiAspect;
  tunicFront.scale.set(tunicInitW, tunicInitH, 1);
  tunicFront.position.set(0, 1.56 - tunicInitH * 0.5, 0.085);
  tunicFront.castShadow = true;
  costumeStandGroup.add(tunicFront);

  const tunicBack = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), jraiMat);
  tunicBack.scale.set(tunicInitW, tunicInitH, 1);
  tunicBack.rotation.y = Math.PI;
  tunicBack.position.set(0, 1.56 - tunicInitH * 0.5, -0.085);
  tunicBack.castShadow = true;
  costumeStandGroup.add(tunicBack);

  // Crimson woven waist sash wrapped neatly around the tunic
  const waistSash = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.23, 0.075, 16), yarnRedMat);
  waistSash.scale.set(1.04, 1, 0.60);
  waistSash.position.y = 0.94;
  costumeStandGroup.add(waistSash);

  // Decorative sash tail hanging at the side
  const sashTail = new THREE.Mesh(new THREE.PlaneGeometry(0.09, 0.36), yarnRedMat);
  sashTail.position.set(0.18, 0.74, 0.12);
  sashTail.rotation.z = -0.12;
  costumeStandGroup.add(sashTail);

  // Traditional woven shoulder pouch (Túi thổ cẩm đeo vai) hanging diagonally
  const pouchGroup = new THREE.Group();
  pouchGroup.position.set(0.18, 0.96, 0.14);
  const pouchBody = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.22, 0.04), jraiMat);
  pouchGroup.add(pouchBody);
  const pouchFlap = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.09, 0.045), yarnRedMat);
  pouchFlap.position.set(0, 0.06, 0.005);
  pouchGroup.add(pouchFlap);
  const pouchFringe = addFringeTassels(pouchGroup, 0.16, -0.11, 0, 5);
  costumeStandGroup.add(pouchGroup);

  // Traditional diagonal woven strap across chest
  const strapCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.20, 1.56, 0.09),
    new THREE.Vector3(0.0, 1.25, 0.10),
    new THREE.Vector3(0.18, 0.96, 0.13),
  ]);
  const pouchStrap = new THREE.Mesh(
    new THREE.TubeGeometry(strapCurve, 8, 0.014, 5, false),
    cottonCordMat
  );
  costumeStandGroup.add(pouchStrap);

  // Traditional wrapped brocade skirt (Váy thổ cẩm Jrai) with rich authentic texture and red/gold hem bands
  const skirtCylinder = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.29, 0.64, 20, 1, false),
    jraiMat
  );
  skirtCylinder.scale.set(1.02, 1, 0.65);
  skirtCylinder.position.y = 0.58;
  skirtCylinder.castShadow = true;
  costumeStandGroup.add(skirtCylinder);

  const skirtRedBand = new THREE.Mesh(
    new THREE.CylinderGeometry(0.278, 0.292, 0.10, 20, 1, true),
    yarnRedMat
  );
  skirtRedBand.scale.set(1.025, 1, 0.655);
  skirtRedBand.position.y = 0.35;
  costumeStandGroup.add(skirtRedBand);

  const skirtGoldTrim = new THREE.Mesh(
    new THREE.CylinderGeometry(0.272, 0.278, 0.03, 20, 1, true),
    yarnGoldMat
  );
  skirtGoldTrim.scale.set(1.025, 1, 0.655);
  skirtGoldTrim.position.y = 0.42;
  costumeStandGroup.add(skirtGoldTrim);

  textures.onBrocadeAspect('jrai', (aspect) => {
    const maxW = 0.96;
    const maxH = 1.42;
    const w = aspect >= maxW / maxH ? maxW : maxH * aspect;
    const h = w / aspect;
    shawlMesh.scale.set(w, h, 1);
    shawlMesh.position.y = 2.16 - h * 0.5;
    shawlBacking.scale.set((w + 0.10) / (shawlInitW + 0.10), (h + 0.08) / (shawlInitH + 0.08), 1);
    shawlBacking.position.y = 2.16 - h * 0.5;
    shawlBottomDowel.scale.set(1, (w + 0.08) / 1.04, 1);
    shawlBottomDowel.position.y = 2.16 - h;
    shawlFringe.position.y = 2.16 - h - 0.01;

    const tunicW = aspect >= 0.50 / 0.68 ? 0.50 : 0.68 * aspect;
    const tunicH = tunicW / aspect;
    tunicFront.scale.set(tunicW, tunicH, 1);
    tunicBack.scale.set(tunicW, tunicH, 1);
    const cy = 1.56 - tunicH * 0.5;
    tunicFront.position.y = cy;
    tunicBack.position.y = cy;
  });

  addPlaque(brocade2Group, 'Trang Phục & Tấm Choàng Jrai', 'Hoa văn dệt tay truyền thống Jrai', 0, 0.04, 0.94, 0);
  group.add(brocade2Group);
  interiorCircleColliders.push({ x: 2.2, z: -19.8, radius: 1.5 });

  exhibits.push({
    id: 'brocade_2',
    areaName: 'Khu vực Thổ Cẩm',
    artifactTitle: 'Trang Phục & Tấm Choàng Jrai',
    effectType: 'brocade',
    x: 2.2,
    z: -19.8,
    y: FLOOR_Y,
    radius: 2.45,
    group: brocade2Group,
    glowRing: createGlowRing(2.2, FLOOR_Y, -19.8, 0xe89b3c),
    extraEffect: (elapsed, isNear, isInteracting) => {
      const targetEmissive = isInteracting
        ? 0x22150a
        : isNear
        ? 0x140d06
        : 0x0a0704;
      jraiMat.emissive.setHex(targetEmissive);
      jraiMat.emissiveIntensity = isInteracting
        ? 0.16 + Math.sin(elapsed * 3.5) * 0.04
        : isNear
        ? 0.12
        : 0.06;
      pouchGroup.rotation.z = Math.sin(elapsed * 2.0) * 0.04;
    },
  });

  // =========================================================================
  // EXHIBIT 9: BẾP LỬA THIÊNG & CỘT CÁI NHÀ RÔNG (Center Interior Architecture)
  // =========================================================================
  const archGroup = new THREE.Group();
  archGroup.position.set(0, FLOOR_Y, -14.8);

  const hearthBase = new THREE.Mesh(
    new THREE.CylinderGeometry(1.12, 1.18, 0.16, 20),
    new THREE.MeshStandardMaterial({ map: textures.mossStone, color: 0x5d5a54, roughness: 0.92, transparent: false, depthWrite: true })
  );
  hearthBase.position.y = 0.08;
  hearthBase.receiveShadow = true;
  archGroup.add(hearthBase);

  const emberMat = new THREE.MeshStandardMaterial({
    color: 0x3b1206,
    emissive: 0xff5a1f,
    emissiveIntensity: 1.4,
    roughness: 0.8,
    transparent: false,
    depthWrite: true,
  });
  const emberBed = new THREE.Mesh(new THREE.CircleGeometry(0.66, 18), emberMat);
  emberBed.rotation.x = -Math.PI / 2;
  emberBed.position.y = 0.17;
  archGroup.add(emberBed);

  for (let i = 0; i < 4; i++) {
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.075, 0.92, 7), darkWoodMat);
    log.rotation.z = Math.PI / 2 - 0.15;
    log.rotation.y = (i / 4) * Math.PI;
    log.position.y = 0.24;
    archGroup.add(log);
  }

  const flameMat = new THREE.MeshBasicMaterial({
    color: 0xff9a2e,
    transparent: true,
    opacity: 0.82,
  });
  const flames: THREE.Mesh[] = [];
  [
    { x: 0, z: 0, h: 0.56, r: 0.16 },
    { x: -0.14, z: 0.08, h: 0.42, r: 0.12 },
    { x: 0.14, z: -0.06, h: 0.44, r: 0.12 },
  ].forEach((fl) => {
    const fm = new THREE.Mesh(new THREE.ConeGeometry(fl.r, fl.h, 8), flameMat);
    fm.position.set(fl.x, 0.24 + fl.h * 0.5, fl.z);
    archGroup.add(fm);
    flames.push(fm);
  });

  const centralPillar = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 11.8, 12), darkWoodMat);
  centralPillar.position.set(0, 5.9, -1.6);
  centralPillar.castShadow = true;
  archGroup.add(centralPillar);

  [1.4, 2.5, 3.6].forEach((ry) => {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.32, 0.035, 8, 16),
      new THREE.MeshStandardMaterial({ color: 0xc9923d, roughness: 0.45, metalness: 0.3, transparent: false, depthWrite: true })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.set(0, ry, -1.6);
    archGroup.add(ring);
  });

  [-0.85, 0.85].forEach((jx) => {
    const jarPts = [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(0.14, 0.02),
      new THREE.Vector2(0.24, 0.28),
      new THREE.Vector2(0.19, 0.52),
      new THREE.Vector2(0.12, 0.62),
      new THREE.Vector2(0.15, 0.68),
    ];
    const jar = new THREE.Mesh(
      new THREE.LatheGeometry(jarPts, 16),
      new THREE.MeshStandardMaterial({ color: 0x4b2b18, roughness: 0.35, metalness: 0.12, transparent: false, depthWrite: true })
    );
    jar.position.set(jx, 0, -1.45);
    jar.castShadow = true;
    archGroup.add(jar);

    const strawCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(jx, 0.56, -1.45),
      new THREE.Vector3(jx + (jx > 0 ? 0.18 : -0.18), 0.92, -1.35),
      new THREE.Vector3(jx + (jx > 0 ? 0.32 : -0.32), 0.96, -1.18),
    ]);
    const straw = new THREE.Mesh(
      new THREE.TubeGeometry(strawCurve, 10, 0.014, 5, false),
      bambooMat
    );
    archGroup.add(straw);
  });

  addPlaque(archGroup, 'Bếp Lửa & Kiến Trúc', 'Trái tim sinh hoạt Nhà Rông', 0, 0, 1.38, 0);
  group.add(archGroup);
  interiorCircleColliders.push({ x: 0, z: -14.8, radius: 1.25 });
  interiorCircleColliders.push({ x: 0, z: -16.4, radius: 0.72 });

  // Interior hearth point light + doorway glow light (emits outward at night)
  const hearthLight = new THREE.PointLight(0xff9b42, 3.0, 16, 1.4);
  hearthLight.position.set(0, FLOOR_Y + 1.8, -14.5);
  group.add(hearthLight);

  const doorWarmLight = new THREE.PointLight(0xff9a3b, 0, 12, 1.5);
  doorWarmLight.position.set(0, FLOOR_Y + 1.2, DOOR_Z);
  group.add(doorWarmLight);

  // Overhead warm golden SpotLights + volumetric light cones (ShaderMaterial) shining straight down
  const interiorSpotLights: THREE.SpotLight[] = [];
  const volumetricCones: THREE.Mesh[] = [];
  const volumetricUniforms = {
    uColor: { value: new THREE.Color(0xffd282) },
    uIntensity: { value: 0.0 },
    uTime: { value: 0.0 },
  };
  const volumetricBeamMat = new THREE.ShaderMaterial({
    uniforms: volumetricUniforms,
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;

      void main() {
        vUv = uv;
        vNormal = normalize(normalMatrix * normal);
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uIntensity;
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;

      void main() {
        float topFade = smoothstep(1.0, 0.88, vUv.y);
        float bottomFade = smoothstep(0.0, 0.90, vUv.y);
        float verticalFade = pow(bottomFade, 1.2) * topFade;

        float ndotv = abs(dot(normalize(vNormal), normalize(vViewDir)));
        float edgeFade = pow(smoothstep(0.05, 0.86, ndotv), 1.55);

        float shimmer = 0.94 + 0.06 * sin(uTime * 1.4 + vUv.y * 5.0);
        float alpha = verticalFade * edgeFade * shimmer * 0.34 * uIntensity;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
  disposableMaterials.push(volumetricBeamMat);

  const spotSpecs: Array<{ lx: number; lz: number; tx: number; tz: number; baseIntensity: number }> = [
    { lx: -5.2, lz: -12.1, tx: -5.6, tz: -12.2, baseIntensity: 62 }, // Đàn T'rưng
    { lx: -3.6, lz: -18.2, tx: -3.8, tz: -18.4, baseIntensity: 66 }, // Cồng Chiêng
    { lx: 5.2, lz: -12.1, tx: 5.6, tz: -12.2, baseIntensity: 62 },   // Nông Cụ & Gùi
    { lx: 5.2, lz: -17.2, tx: 5.2, tz: -17.4, baseIntensity: 52 },   // Thổ Cẩm & Khung Dệt Xơ Đăng
    { lx: 2.2, lz: -19.5, tx: 2.2, tz: -19.8, baseIntensity: 52 },   // Trang Phục & Tấm Choàng Jrai
    { lx: 0.0, lz: -14.6, tx: 0.0, tz: -14.8, baseIntensity: 52 },   // Bếp Lửa & Cột Cái
  ];
  const lampShadeMat = new THREE.MeshStandardMaterial({ color: 0x301e10, roughness: 0.78, metalness: 0.05, side: THREE.DoubleSide, transparent: false, depthWrite: true });
  const lampBulbMat = new THREE.MeshBasicMaterial({ color: 0xffe4a3 });
  disposableMaterials.push(lampShadeMat, lampBulbMat);

  // Warm porch bamboo lanterns flanking the front entrance
  const porchLanternLights: THREE.PointLight[] = [];
  [-1.95, 1.95].forEach((lx) => {
    const lGroup = new THREE.Group();
    lGroup.position.set(lx, FLOOR_Y + 2.45, DOOR_Z + 0.68);
    const lCord = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.45, 5), darkWoodMat);
    lCord.position.y = 0.22;
    lGroup.add(lCord);
    const lBody = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.28, 8), wovenMat);
    lGroup.add(lBody);
    const lCore = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 8), lampBulbMat);
    lGroup.add(lCore);
    frontWallGroup.add(lGroup);

    const pLight = new THREE.PointLight(0xffb454, 1.8, 9, 1.5);
    pLight.position.set(lx, FLOOR_Y + 2.38, DOOR_Z + 0.72);
    frontWallGroup.add(pLight);
    porchLanternLights.push(pLight);
  });

  const coneHeight = 4.22;
  const coneGeo = new THREE.CylinderGeometry(0.16, 2.25, coneHeight, 32, 1, true);

  spotSpecs.forEach((sp) => {
    const lampY = FLOOR_Y + 4.45;
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.2, 6), lampShadeMat);
    cord.position.set(sp.lx, lampY + 0.6, sp.lz);
    group.add(cord);

    const shade = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.24, 14, 1, true), lampShadeMat);
    shade.position.set(sp.lx, lampY + 0.04, sp.lz);
    group.add(shade);

    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 8), lampBulbMat);
    bulb.position.set(sp.lx, lampY - 0.04, sp.lz);
    group.add(bulb);

    // Volumetric Light Cone mesh right beneath the lamp shade
    const beamCone = new THREE.Mesh(coneGeo, volumetricBeamMat);
    beamCone.position.set(sp.lx, lampY - coneHeight * 0.5, sp.lz);
    beamCone.visible = false;
    group.add(beamCone);
    volumetricCones.push(beamCone);

    const spot = new THREE.SpotLight(0xffd58a, 0, 13.5, Math.PI / 4.2, 0.58, 1.65);
    spot.position.set(sp.lx, lampY - 0.08, sp.lz);
    spot.target.position.set(sp.tx, FLOOR_Y + 0.4, sp.tz);
    spot.castShadow = false;
    spot.shadow.mapSize.set(512, 512);
    spot.shadow.camera.near = 0.5;
    spot.shadow.camera.far = 13.5;
    spot.shadow.bias = -0.0008;
    spot.shadow.normalBias = 0.02;
    spot.userData.targetIntensity = sp.baseIntensity;
    group.add(spot);
    group.add(spot.target);
    interiorSpotLights.push(spot);
  });

  exhibits.push({
    id: 'architecture',
    areaName: 'Không gian Sinh hoạt & Kiến trúc',
    artifactTitle: 'Bếp Lửa Thiêng & Cột Cái Nhà Rông',
    effectType: 'architecture',
    x: 0,
    z: -14.8,
    y: FLOOR_Y,
    radius: 2.55,
    group: archGroup,
    glowRing: createGlowRing(0, FLOOR_Y, -14.8, 0xff8c38),
    extraEffect: (elapsed, isNear, isInteracting) => {
      emberMat.emissiveIntensity = (isInteracting ? 1.6 : 1.0) + Math.sin(elapsed * 6) * 0.2;
      hearthLight.intensity = (isInteracting ? 2.6 : isNear ? 2.1 : 1.6) + Math.sin(elapsed * 7.5) * 0.22;
      flames.forEach((f, idx) => {
        const s = 1 + Math.sin(elapsed * 9 + idx * 1.7) * 0.14;
        f.scale.set(1, s, 1);
      });
    },
  });

  return {
    group,
    exhibits,
    exteriorBoxColliders,
    exteriorCircleColliders,
    interiorCircleColliders,
    setInteriorMode: (inside: boolean) => {
      frontWallGroup.visible = !inside;
      exteriorRoofGroup.visible = !inside;
      exitThresholdGroup.visible = inside;
      volumetricUniforms.uIntensity.value = inside ? 1.0 : 0.0;
      volumetricCones.forEach((c) => {
        c.visible = inside;
      });
      interiorSpotLights.forEach((s) => {
        s.intensity = inside ? (s.userData.targetIntensity as number) : 0;
        s.castShadow = inside && !isSoftwareGl;
      });
    },
    setDoorUnlocked: (unlocked: boolean) => {
      doorUnlocked = unlocked;
    },
    setInteractingExhibit: (id: ExhibitId | null) => {
      interactingId = id;
    },
    setNightMode: (night: boolean) => {
      isNight = night;
      doorWarmLight.intensity = night ? 4.2 : 0.8;
      porchLanternLights.forEach((pl) => {
        pl.intensity = night ? 4.4 : 1.4;
      });
      if (!night) {
        convState = 'idle_wait';
        convTimer = 0;
        waitDuration = 1.0;
        activeBubbles.length = 0;
      }
    },
    getActiveBubbles: () => activeBubbles,
    update: (elapsed: number, delta: number, nearId: ExhibitId | null) => {
      volumetricUniforms.uTime.value = elapsed;
      if (courtyardGroup.userData.update) {
        courtyardGroup.userData.update(elapsed);
      }

      // Spark particles float upward
      const sAttr = sparkGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < sparkCount; i++) {
        let py = sAttr.getY(i) + delta * 1.4;
        if (py > 3.8) py = 0.3;
        sAttr.setY(i, py);
        sAttr.setX(i, sAttr.getX(i) + Math.sin(elapsed * 4 + i) * delta * 0.15);
      }
      sAttr.needsUpdate = true;

      // Count how many NPCs have arrived around campfire for night conversations
      let gatheredCount = 0;
      if (isNight) {
        for (let i = 0; i < npcs.length; i++) {
          const n = npcs[i];
          if (Math.hypot(n.currentX - n.nightTargetX, n.currentZ - n.nightTargetZ) < 0.75) {
            gatheredCount++;
          }
        }
      }

      // Update nighttime campfire dialogue state machine
      activeBubbles.length = 0;
      if (isNight && gatheredCount >= 12) {
        if (convState === 'idle_wait') {
          convTimer += delta;
          if (convTimer >= waitDuration) {
            const pairCount = Math.floor(npcs.length / 2);
            let nextPair = Math.floor(Math.random() * pairCount);
            if (pairCount > 1 && nextPair === activePair) {
              nextPair = (nextPair + 1 + Math.floor(Math.random() * (pairCount - 1))) % pairCount;
            }
            let nextDlg = Math.floor(Math.random() * NIGHT_DIALOGUES.length);
            if (NIGHT_DIALOGUES.length > 1 && nextDlg === activeDialogue) {
              nextDlg = (nextDlg + 1) % NIGHT_DIALOGUES.length;
            }
            activePair = nextPair;
            activeDialogue = nextDlg;
            convState = 'speaking';
            convTimer = 0;
          }
        } else {
          convTimer += delta;
          const dlg = NIGHT_DIALOGUES[activeDialogue];
          const maleNpc = npcs[activePair * 2];
          const femaleNpc = npcs[activePair * 2 + 1];
          const firstNpc = dlg.firstFemale ? femaleNpc : maleNpc;
          const secondNpc = dlg.firstFemale ? maleNpc : femaleNpc;

          const op1 = computeFadeOpacity(convTimer, 0.0, 3.6);
          const op2 = computeFadeOpacity(convTimer, 1.8, 5.4);

          if (op1 > 0.01) {
            bubblePos1.set(firstNpc.currentX, firstNpc.mesh.position.y + 1.88, firstNpc.currentZ);
            activeBubbles.push({
              key: `${activePair}-${activeDialogue}-1`,
              worldPos: bubblePos1,
              text: dlg.firstText,
              isFemale: firstNpc.isFemale,
              opacity: op1,
            });
          }
          if (op2 > 0.01) {
            bubblePos2.set(secondNpc.currentX, secondNpc.mesh.position.y + 1.88, secondNpc.currentZ);
            activeBubbles.push({
              key: `${activePair}-${activeDialogue}-2`,
              worldPos: bubblePos2,
              text: dlg.secondText,
              isFemale: secondNpc.isFemale,
              opacity: op2,
            });
          }

          if (convTimer >= 5.5) {
            convState = 'idle_wait';
            convTimer = 0;
            waitDuration = 2.3 + Math.random() * 0.7;
          }
        }
      } else {
        convState = 'idle_wait';
        convTimer = 0;
      }

      const speakingIdxA = activePair * 2;
      const speakingIdxB = activePair * 2 + 1;

      // Update 14 NPCs:
      // - Day: all 14 walk steadily into both forest wings and fade out deep in the canopy
      // - Night: all 14 emerge gradually from both forest wings, circle campfire, dance & chat
      for (let i = 0; i < npcs.length; i++) {
        const n = npcs[i];
        const targetX = isNight ? n.nightTargetX : n.forestX;
        const targetZ = isNight ? n.nightTargetZ : n.forestZ;

        const dx = targetX - n.currentX;
        const dz = targetZ - n.currentZ;
        const dist = Math.hypot(dx, dz);

        if (dist > 0.02) {
          const walkSpeed = isNight ? 2.65 : 2.35;
          const step = Math.min(dist, walkSpeed * delta);
          n.currentX += (dx / dist) * step;
          n.currentZ += (dz / dist) * step;
        } else {
          n.currentX = targetX;
          n.currentZ = targetZ;
        }

        n.mesh.position.x = n.currentX;
        n.mesh.position.z = n.currentZ;

        // Smooth forest-edge opacity fade (1.0 in clearing up to |x|=9.2, 0.0 deep in forest at |x|>=13.2)
        const absX = Math.abs(n.currentX);
        const canopyFade = THREE.MathUtils.clamp((13.2 - absX) / (13.2 - 9.2), 0, 1);
        n.opacity = THREE.MathUtils.damp(n.opacity, canopyFade, 6.0, delta);

        const shouldBeVisible = isNight ? n.opacity > 0.015 : n.opacity > 0.02;
        n.mesh.visible = shouldBeVisible;

        if (shouldBeVisible) {
          const isOpaque = n.opacity >= 0.985;
          const clampedOp = isOpaque ? 1 : n.opacity;
          for (let m = 0; m < n.materials.length; m++) {
            const mat = n.materials[m];
            mat.opacity = clampedOp;
            mat.transparent = !isOpaque;
            if ('depthWrite' in mat) {
              (mat as THREE.MeshStandardMaterial).depthWrite = isOpaque;
            }
          }
        }

        if (dist > 0.25) {
          // Face walking direction while entering/leaving forest
          const walkYaw = Math.atan2(dx, dz);
          n.mesh.rotation.y += shortestAngleDiff(n.mesh.rotation.y, walkYaw) * Math.min(1, delta * 6.5);
          n.headPivot.rotation.y = THREE.MathUtils.damp(n.headPivot.rotation.y, 0, 7, delta);
          n.mesh.position.y = Math.abs(Math.sin(elapsed * 7.2 + n.phase)) * 0.07;
        } else if (isNight) {
          const baseFireYaw = Math.atan2(campfireX - n.currentX, campfireZ - n.currentZ);
          const isConversing =
            convState === 'speaking' &&
            gatheredCount >= 12 &&
            (i === speakingIdxA || i === speakingIdxB);

          let targetBodyYaw = baseFireYaw;
          let targetHeadYaw = 0;
          if (isConversing) {
            const partner = i === speakingIdxA ? npcs[speakingIdxB] : npcs[speakingIdxA];
            const partnerYaw = Math.atan2(partner.currentX - n.currentX, partner.currentZ - n.currentZ);
            targetBodyYaw = baseFireYaw + shortestAngleDiff(baseFireYaw, partnerYaw) * 0.45;
            targetHeadYaw = THREE.MathUtils.clamp(
              shortestAngleDiff(n.mesh.rotation.y, partnerYaw),
              -0.78,
              0.78
            );
          }

          n.mesh.rotation.y += shortestAngleDiff(n.mesh.rotation.y, targetBodyYaw) * Math.min(1, delta * 5.5);
          n.headPivot.rotation.y = THREE.MathUtils.damp(n.headPivot.rotation.y, targetHeadYaw, 7, delta);
          const hop = Math.abs(Math.sin(elapsed * 4.2 + n.phase)) * 0.16;
          n.mesh.position.y = hop;
        } else {
          n.headPivot.rotation.y = THREE.MathUtils.damp(n.headPivot.rotation.y, 0, 7, delta);
          n.mesh.position.y = 0;
        }
      }

      const targetDoor = doorUnlocked ? 1 : 0;
      doorOpenAmount = THREE.MathUtils.damp(doorOpenAmount, targetDoor, 4.5, delta);
      doorLeftPivot.rotation.y = -doorOpenAmount * 1.38;
      doorRightPivot.rotation.y = doorOpenAmount * 1.38;

      for (let i = 0; i < exhibits.length; i++) {
        const ex = exhibits[i];
        const isNear = nearId === ex.id;
        const isInteracting = interactingId === ex.id;
        const mat = ex.glowRing.material as THREE.MeshBasicMaterial;
        const targetOp = isInteracting ? 0.65 : isNear ? 0.45 + Math.sin(elapsed * 4) * 0.1 : 0.14;
        mat.opacity = THREE.MathUtils.lerp(mat.opacity, targetOp, 0.15);
        ex.glowRing.scale.setScalar(isNear || isInteracting ? 1.08 + Math.sin(elapsed * 3) * 0.04 : 1.0);
        if (ex.extraEffect) {
          ex.extraEffect(elapsed, isNear, isInteracting);
        }
      }
    },
    dispose: () => {
      disposableTextures.forEach((t) => t.dispose());
      disposableMaterials.forEach((m) => m.dispose());
    },
  };
}
