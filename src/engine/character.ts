import * as THREE from 'three';
import { TextureLibrary } from './textures';

export type CharacterAnimState = 'idle' | 'walk' | 'jump_flower' | 'victory';

interface PetalParticle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  rotSpeed: number;
  life: number;
  maxLife: number;
}

export interface ExplorerCharacter {
  root: THREE.Group;
  getYaw: () => number;
  setYaw: (yaw: number) => void;
  setBodyVisible: (visible: boolean) => void;
  triggerCorrectCelebration: () => void;
  setVictoryMode: (active: boolean) => void;
  update: (
    delta: number,
    elapsed: number,
    vx: number,
    vz: number,
    groundY: number
  ) => void;
  dispose: () => void;
}

function shortestAngleDiff(from: number, to: number): number {
  let diff = ((to - from + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

export function createExplorerCharacter(
  scene: THREE.Scene,
  textures: TextureLibrary
): ExplorerCharacter {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  // Soft grounded contact shadow
  const shadowMat = new THREE.MeshBasicMaterial({
    map: textures.contactShadow,
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
  });
  const contactShadow = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.1), shadowMat);
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.02;
  root.add(contactShadow);

  // Materials
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xd99e73, roughness: 0.68 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x1e1815, roughness: 0.85 });
  const vestMat = new THREE.MeshStandardMaterial({
    map: textures.brocadeBaNa,
    roughness: 0.82,
  });
  const trouserMat = new THREE.MeshStandardMaterial({ color: 0x20222b, roughness: 0.86 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x4d311d, roughness: 0.78 });
  const bandMat = new THREE.MeshStandardMaterial({ color: 0xb9272b, roughness: 0.75 });

  // Torso (Central Highlands woven vest)
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.24, 0.56, 12), vestMat);
  torso.position.y = 0.92;
  torso.castShadow = true;
  bodyPivot.add(torso);

  // Traditional woven waist sash
  const sash = new THREE.Mesh(new THREE.CylinderGeometry(0.248, 0.248, 0.1, 12), bandMat);
  sash.position.y = 0.68;
  bodyPivot.add(sash);

  // Small woven cross-body pouch
  const pouch = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.17, 0.07),
    new THREE.MeshStandardMaterial({ map: textures.wovenBamboo, roughness: 0.8 })
  );
  pouch.position.set(0.21, 0.74, 0.06);
  pouch.rotation.z = -0.15;
  bodyPivot.add(pouch);

  // Head & Neck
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

  // Eyes (facing +Z in character local space)
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x1a1412 });
  [-0.065, 0.065].forEach((ex) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), eyeMat);
    eye.position.set(ex, 0.19, 0.172);
    headPivot.add(eye);
  });

  // Hair & traditional woven headband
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

  // Articulated Arms
  function createArm(side: -1 | 1): THREE.Group {
    const armPivot = new THREE.Group();
    armPivot.position.set(side * 0.27, 1.14, 0);
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.052, 0.36, 8), skinMat);
    sleeve.position.y = -0.16;
    sleeve.castShadow = true;
    armPivot.add(sleeve);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), skinMat);
    hand.position.y = -0.36;
    armPivot.add(hand);
    return armPivot;
  }
  const leftArm = createArm(-1);
  const rightArm = createArm(1);
  bodyPivot.add(leftArm);
  bodyPivot.add(rightArm);

  // Articulated Legs
  function createLeg(side: -1 | 1): THREE.Group {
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
    return legPivot;
  }
  const leftLeg = createLeg(-1);
  const rightLeg = createLeg(1);
  bodyPivot.add(leftLeg);
  bodyPivot.add(rightLeg);

  // Flower petal celebration pool ("Nhân vật tung hoa & hoa bay xung quanh")
  const petals: PetalParticle[] = [];
  const petalGeo = new THREE.PlaneGeometry(0.14, 0.11);
  const petalColors = [0xff6b6b, 0xffd93d, 0xff9ff3, 0xffffff, 0xff9f43, 0x7bed9f];

  function spawnFlowerBurst() {
    for (let i = 0; i < 38; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: petalColors[i % petalColors.length],
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 1,
      });
      const mesh = new THREE.Mesh(petalGeo, mat);
      const angle = (i / 38) * Math.PI * 2 + Math.random() * 0.4;
      const speed = 1.6 + Math.random() * 2.4;
      mesh.position.set(
        root.position.x + Math.cos(angle) * 0.25,
        root.position.y + 1.35 + Math.random() * 0.35,
        root.position.z + Math.sin(angle) * 0.25
      );
      scene.add(mesh);
      petals.push({
        mesh,
        vx: Math.cos(angle) * speed,
        vy: 2.2 + Math.random() * 2.4,
        vz: Math.sin(angle) * speed,
        rotSpeed: (Math.random() - 0.5) * 9,
        life: 0,
        maxLife: 1.8 + Math.random() * 0.8,
      });
    }
  }

  let currentYaw = Math.PI;
  let walkCycle = 0;
  let jumpTimer = 0;
  let isJumping = false;
  let victoryActive = false;

  bodyPivot.rotation.y = currentYaw;

  return {
    root,
    getYaw: () => currentYaw,
    setYaw: (yaw: number) => {
      currentYaw = yaw;
      bodyPivot.rotation.y = yaw;
    },
    setBodyVisible: (visible: boolean) => {
      bodyPivot.visible = visible;
    },
    triggerCorrectCelebration: () => {
      isJumping = true;
      jumpTimer = 0;
      spawnFlowerBurst();
    },
    setVictoryMode: (active: boolean) => {
      victoryActive = active;
      if (active) {
        bodyPivot.visible = true;
        spawnFlowerBurst();
      }
    },
    update: (delta, elapsed, vx, vz, groundY) => {
      const speed = Math.hypot(vx, vz);
      const isMoving = speed > 0.08;

      // Smoothly turn body toward actual 3D movement direction (Forward=-Z, Back=+Z, Left=-X, Right=+X)
      if (isMoving) {
        const targetYaw = Math.atan2(vx, vz);
        const diff = shortestAngleDiff(currentYaw, targetYaw);
        currentYaw += diff * Math.min(1, delta * 14);
      } else if (victoryActive) {
        const diff = shortestAngleDiff(currentYaw, 0);
        currentYaw += diff * Math.min(1, delta * 8);
      }
      bodyPivot.rotation.y = currentYaw;

      // Jump arc when answering correctly
      let jumpOffsetY = 0;
      if (isJumping) {
        jumpTimer += delta;
        const duration = 0.65;
        if (jumpTimer >= duration) {
          isJumping = false;
          jumpOffsetY = 0;
        } else {
          const p = jumpTimer / duration;
          jumpOffsetY = Math.sin(p * Math.PI) * 0.92;
        }
      }

      if (victoryActive) {
        // Joyful victory dance!
        const hop = Math.abs(Math.sin(elapsed * 5.2)) * 0.36;
        bodyPivot.position.y = hop + jumpOffsetY;
        bodyPivot.rotation.x = 0;
        leftArm.rotation.z = -2.45 + Math.sin(elapsed * 8) * 0.28;
        rightArm.rotation.z = 2.45 - Math.sin(elapsed * 8) * 0.28;
        leftArm.rotation.x = 0;
        rightArm.rotation.x = 0;
        leftLeg.rotation.x = Math.sin(elapsed * 5.2) * 0.35;
        rightLeg.rotation.x = -Math.sin(elapsed * 5.2) * 0.35;
        headPivot.rotation.y = Math.sin(elapsed * 3) * 0.25;
      } else if (isJumping) {
        // Arms raised tossing flowers mid-jump
        bodyPivot.position.y = jumpOffsetY;
        leftArm.rotation.z = -2.2;
        rightArm.rotation.z = 2.2;
        leftLeg.rotation.x = -0.35;
        rightLeg.rotation.x = 0.25;
      } else if (isMoving) {
        // Walking stride animation (distinct forward lean & rhythmic limb swing)
        walkCycle += delta * 11.5;
        const swing = Math.sin(walkCycle) * 0.68;
        const bob = Math.abs(Math.cos(walkCycle)) * 0.065;

        bodyPivot.position.y = bob;
        bodyPivot.rotation.x = 0.08; // slight natural forward lean in direction of travel
        leftLeg.rotation.x = swing;
        rightLeg.rotation.x = -swing;
        leftArm.rotation.x = -swing * 0.85;
        rightArm.rotation.x = swing * 0.85;
        leftArm.rotation.z = -0.14;
        rightArm.rotation.z = 0.14;
        headPivot.rotation.y = Math.sin(walkCycle * 0.5) * 0.06;
      } else {
        // Idle breathing & relaxed sway
        const breath = Math.sin(elapsed * 2.2);
        bodyPivot.position.y = breath * 0.015;
        bodyPivot.rotation.x = THREE.MathUtils.lerp(bodyPivot.rotation.x, 0, delta * 10);
        leftLeg.rotation.x = THREE.MathUtils.lerp(leftLeg.rotation.x, 0, delta * 10);
        rightLeg.rotation.x = THREE.MathUtils.lerp(rightLeg.rotation.x, 0, delta * 10);
        leftArm.rotation.x = THREE.MathUtils.lerp(leftArm.rotation.x, Math.sin(elapsed * 1.4) * 0.04, delta * 8);
        rightArm.rotation.x = THREE.MathUtils.lerp(rightArm.rotation.x, -Math.sin(elapsed * 1.4) * 0.04, delta * 8);
        leftArm.rotation.z = THREE.MathUtils.lerp(leftArm.rotation.z, -0.12, delta * 8);
        rightArm.rotation.z = THREE.MathUtils.lerp(rightArm.rotation.z, 0.12, delta * 8);
        headPivot.rotation.y = Math.sin(elapsed * 0.85) * 0.12;
      }

      root.position.y = THREE.MathUtils.damp(root.position.y, groundY, 16, delta);
      const shadowScale = Math.max(0.5, 1 - (jumpOffsetY + bodyPivot.position.y) * 0.35);
      contactShadow.scale.setScalar(shadowScale);

      // Update flower petals
      for (let i = petals.length - 1; i >= 0; i--) {
        const p = petals[i];
        p.life += delta;
        if (p.life >= p.maxLife) {
          scene.remove(p.mesh);
          (p.mesh.material as THREE.Material).dispose();
          petals.splice(i, 1);
          continue;
        }
        p.vy -= 3.2 * delta;
        p.mesh.position.x += p.vx * delta + Math.sin(elapsed * 6 + i) * 0.4 * delta;
        p.mesh.position.y += p.vy * delta;
        p.mesh.position.z += p.vz * delta;
        p.mesh.rotation.x += p.rotSpeed * delta;
        p.mesh.rotation.y += p.rotSpeed * 0.7 * delta;
        const fade = 1 - p.life / p.maxLife;
        (p.mesh.material as THREE.MeshBasicMaterial).opacity = fade;
      }
    },
    dispose: () => {
      petals.forEach((p) => {
        scene.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
      });
    },
  };
}
