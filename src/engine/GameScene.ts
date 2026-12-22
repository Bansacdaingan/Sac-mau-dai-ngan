import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { AnalogInput, CameraViewMode, DirectionInput, ExhibitId, GameZone, NearbyExhibit, ProjectedBubble } from '../types/game';
import { createExplorerCharacter } from './character';
import { createSevenColorFireworks } from './fireworks';
import { createTextureLibrary } from './textures';
import { BoxCollider, buildForestWorld, CircleCollider } from './worldForest';
import {
  buildRongWorld,
  DOOR_Z,
  FLOOR_Y,
  STAIR_END_Z,
  STAIR_START_Z,
} from './worldRong';

export interface SceneSnapshot {
  zone: GameZone;
  currentAreaName: string;
  nearbyExhibit: NearbyExhibit | null;
}

export interface GameSceneCallbacks {
  onSnapshotChange: (snapshot: SceneSnapshot) => void;
  onZoneChange?: (zone: GameZone) => void;
  onNpcBubblesUpdate?: (bubbles: ProjectedBubble[]) => void;
  onWebglLost?: (lost: boolean) => void;
}

const PLAYER_RADIUS = 0.42;
const CAMERA_RADIUS = 0.45;
const MOVE_SPEED = 5.4;

const _camTargetPos = new THREE.Vector3();
const _camTargetLook = new THREE.Vector3();
const _camCurrentLook = new THREE.Vector3(0, 1.8, -5);
const _bubbleProjVec = new THREE.Vector3();
const _dayBg = new THREE.Color(0x9fb39f);
const _nightBg = new THREE.Color(0x12192b);

export class GameSceneController {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;
  private frameId = 0;
  private disposed = false;
  private clock = new THREE.Clock();

  private textures: ReturnType<typeof createTextureLibrary>;
  private forest: ReturnType<typeof buildForestWorld>;
  private rong: ReturnType<typeof buildRongWorld>;
  private character: ReturnType<typeof createExplorerCharacter>;
  private fireworks: ReturnType<typeof createSevenColorFireworks>;

  private hemiLight: THREE.HemisphereLight;
  private keyLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;
  private fillLight: THREE.DirectionalLight;

  private input: DirectionInput = { up: false, down: false, left: false, right: false };
  private analogInput: AnalogInput = { x: 0, z: 0 };
  private playerX = 0;
  private playerZ = 4.2;
  private playerY = 0;
  private zone: GameZone = 'forest';
  private cameraMode: CameraViewMode = 'tps';
  private isNight = false;
  private doorUnlocked = false;
  private completedIds = new Set<ExhibitId>();
  private paused = false;
  private modalOpen = false;
  private victoryMode = false;
  private lastSnapshotKey = '';
  private callbacks: GameSceneCallbacks;

  constructor(container: HTMLElement, callbacks: GameSceneCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    this.isSoftwareGl = (() => {
      try {
        const gl = document.createElement('canvas').getContext('webgl2');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.04;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2)
    );
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);

    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored);

    this.scene = new THREE.Scene();
    this.scene.background = _dayBg.clone();
    this.scene.fog = new THREE.FogExp2(0x9fb39f, 0.0082);

    this.camera = new THREE.PerspectiveCamera(48, width / height, 0.1, 160);
    this.camera.position.set(0, 5.2, 15.2);
    this.camera.lookAt(_camCurrentLook);

    // Studio environment reflection for bronze gongs & wood highlights
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.55;
    pmrem.dispose();

    // Balanced outdoor sun + warm ground bounce (eliminates pale haze washout)
    this.hemiLight = new THREE.HemisphereLight(0xf5ecd8, 0x354225, 0.64);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xffe8c2, 2.05);
    this.keyLight.position.set(16, 26, 18);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.width = 2048;
    this.keyLight.shadow.mapSize.height = 2048;
    this.keyLight.shadow.camera.near = 2;
    this.keyLight.shadow.camera.far = 75;
    const d = 24;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.02;
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(0x9ab8aa, 0.36);
    this.rimLight.position.set(-14, 12, -24);
    this.scene.add(this.rimLight);

    this.fillLight = new THREE.DirectionalLight(0xebd0a8, 0.36);
    this.fillLight.position.set(-10, 9, 18);
    this.scene.add(this.fillLight);

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createTextureLibrary(maxAniso);

    this.forest = buildForestWorld(this.textures);
    this.scene.add(this.forest.group);

    this.rong = buildRongWorld(this.textures, maxAniso, this.isSoftwareGl);
    this.scene.add(this.rong.group);

    this.character = createExplorerCharacter(this.scene, this.textures);
    this.character.root.position.set(this.playerX, this.playerY, this.playerZ);
    this.scene.add(this.character.root);

    this.fireworks = createSevenColorFireworks(this.scene);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    window.addEventListener('resize', this.handleResize);
    this.tick();
  }

  private handleContextLost = (e: Event) => {
    e.preventDefault();
    this.callbacks.onWebglLost?.(true);
  };

  private handleContextRestored = () => {
    this.callbacks.onWebglLost?.(false);
  };

  private handleResize = () => {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  public setDirectionInput(next: Partial<DirectionInput>) {
    this.input = { ...this.input, ...next };
  }

  public setAnalogInput(x: number, z: number) {
    this.analogInput.x = x;
    this.analogInput.z = z;
  }

  public setPaused(paused: boolean) {
    this.paused = paused;
    if (paused) {
      this.input = { up: false, down: false, left: false, right: false };
      this.analogInput = { x: 0, z: 0 };
    }
  }

  public setModalOpen(open: boolean) {
    this.modalOpen = open;
    if (open) {
      this.input = { up: false, down: false, left: false, right: false };
      this.analogInput = { x: 0, z: 0 };
    }
  }

  public setInteractingExhibit(id: ExhibitId | null) {
    this.rong.setInteractingExhibit(id);
  }

  public setCameraMode(mode: CameraViewMode) {
    this.cameraMode = mode;
    this.character.setBodyVisible(mode !== 'fps' || this.victoryMode);
  }

  private setZone(nextZone: GameZone) {
    if (this.zone === nextZone) return;
    this.zone = nextZone;
    this.rong.setInteriorMode(nextZone === 'rong_interior');
    this.syncLighting();
    this.callbacks.onZoneChange?.(nextZone);
  }

  private syncLighting() {
    const fog = this.scene.fog as THREE.FogExp2;
    if (this.zone === 'rong_interior') {
      // Preserved calm warm-brown wooden interior illuminated softly by SpotLights
      this.forest.group.visible = false;
      this.scene.environmentIntensity = 0.25;
      this.hemiLight.color.setHex(0x4a3019);
      this.hemiLight.groundColor.setHex(0x1a0f07);
      this.hemiLight.intensity = 0.14;
      this.keyLight.intensity = 0.08;
      this.keyLight.castShadow = false;
      this.rimLight.intensity = 0.05;
      this.fillLight.intensity = 0.05;
      (this.scene.background as THREE.Color).setHex(0x0c0704);
      fog.color.setHex(0x0c0704);
      fog.density = 0.014;
    } else {
      this.forest.group.visible = true;
      this.scene.environmentIntensity = 0.55;
      this.hemiLight.color.setHex(0xf5ecd8);
      this.hemiLight.groundColor.setHex(0x354225);
      this.keyLight.castShadow = !this.isSoftwareGl;
      const targetBg = this.isNight ? _nightBg : _dayBg;
      (this.scene.background as THREE.Color).copy(targetBg);
      fog.color.copy(targetBg);
      fog.density = this.isNight ? 0.0105 : 0.0082;
      this.hemiLight.intensity = this.isNight ? 0.28 : 0.64;
      this.keyLight.intensity = this.isNight ? 0.45 : 2.05;
      this.rimLight.intensity = this.isNight ? 0.26 : 0.36;
      this.fillLight.intensity = this.isNight ? 0.20 : 0.36;
    }
  }

  public setDayNightMode(isNight: boolean) {
    this.isNight = isNight;
    this.forest.setNightMode(isNight);
    this.rong.setNightMode(isNight);
    this.syncLighting();
  }

  public markExhibitCompleted(id: ExhibitId) {
    this.completedIds.add(id);
    if (id === 'door') {
      this.doorUnlocked = true;
      this.rong.setDoorUnlocked(true);
    }
    this.character.triggerCorrectCelebration();
    this.lastSnapshotKey = '';
  }

  public triggerVictory() {
    this.victoryMode = true;
    this.setZone('forest');
    // Bring character out onto central plaza to celebrate under the 7-color fireworks!
    this.playerX = 0;
    this.playerZ = 1.6;
    this.playerY = 0;
    this.character.root.position.set(this.playerX, this.playerY, this.playerZ);
    this.character.setBodyVisible(true);
    this.character.setVictoryMode(true);
    this.fireworks.start();
  }

  public resetGame() {
    this.victoryMode = false;
    this.fireworks.stop();
    this.character.setVictoryMode(false);
    this.completedIds.clear();
    this.doorUnlocked = false;
    this.isNight = false;
    this.forest.setNightMode(false);
    this.rong.setDoorUnlocked(false);
    this.rong.setInteractingExhibit(null);
    this.rong.setNightMode(false);
    this.setZone('forest');
    this.playerX = 0;
    this.playerZ = 4.2;
    this.playerY = 0;
    this.character.root.position.set(this.playerX, this.playerY, this.playerZ);
    this.character.setYaw(Math.PI);
    this.character.setBodyVisible(this.cameraMode !== 'fps');
    this.syncLighting();
    this.lastSnapshotKey = '';
  }

  public stepInsideIfReady() {
    if (!this.doorUnlocked) return;
    this.setZone('rong_interior');
    this.playerX = 0;
    this.playerZ = -9.6;
    this.playerY = FLOOR_Y;
    this.character.root.position.set(this.playerX, this.playerY, this.playerZ);
    this.character.setYaw(Math.PI);
    this.lastSnapshotKey = '';
  }

  public stepOutOfRong() {
    this.setZone('forest');
    this.playerX = 0;
    this.playerZ = DOOR_Z + 1.05;
    this.playerY = FLOOR_Y;
    this.character.root.position.set(this.playerX, this.playerY, this.playerZ);
    this.character.setYaw(0);
    this.lastSnapshotKey = '';
  }

  private computeGroundY(x: number, z: number): number {
    if (z <= STAIR_END_Z) {
      return FLOOR_Y;
    }
    if (z >= STAIR_START_Z) {
      return 0;
    }
    if (Math.abs(x) <= 1.35) {
      const t = (STAIR_START_Z - z) / (STAIR_START_Z - STAIR_END_Z);
      return THREE.MathUtils.clamp(t, 0, 1) * FLOOR_Y;
    }
    return 0;
  }

  private pushOutCircles(circles: CircleCollider[]) {
    for (let i = 0; i < circles.length; i++) {
      const c = circles[i];
      const dx = this.playerX - c.x;
      const dz = this.playerZ - c.z;
      const dist = Math.hypot(dx, dz);
      const minDist = PLAYER_RADIUS + c.radius;
      if (dist < minDist) {
        if (dist < 0.0001) {
          this.playerZ += minDist;
        } else {
          const push = (minDist - dist) / dist;
          this.playerX += dx * push;
          this.playerZ += dz * push;
        }
      }
    }
  }

  private pushOutBoxes(boxes: BoxCollider[]) {
    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i];
      const closestX = THREE.MathUtils.clamp(this.playerX, b.minX, b.maxX);
      const closestZ = THREE.MathUtils.clamp(this.playerZ, b.minZ, b.maxZ);
      const dx = this.playerX - closestX;
      const dz = this.playerZ - closestZ;
      const distSq = dx * dx + dz * dz;
      if (distSq < PLAYER_RADIUS * PLAYER_RADIUS) {
        const dist = Math.sqrt(distSq);
        if (dist > 0.0001) {
          const overlap = PLAYER_RADIUS - dist;
          this.playerX += (dx / dist) * overlap;
          this.playerZ += (dz / dist) * overlap;
        } else {
          // Inside box: push out along nearest edge
          const dLeft = Math.abs(this.playerX - b.minX);
          const dRight = Math.abs(b.maxX - this.playerX);
          const dTop = Math.abs(this.playerZ - b.minZ);
          const dBottom = Math.abs(b.maxZ - this.playerZ);
          const minEdge = Math.min(dLeft, dRight, dTop, dBottom);
          if (minEdge === dLeft) this.playerX = b.minX - PLAYER_RADIUS;
          else if (minEdge === dRight) this.playerX = b.maxX + PLAYER_RADIUS;
          else if (minEdge === dTop) this.playerZ = b.minZ - PLAYER_RADIUS;
          else this.playerZ = b.maxZ + PLAYER_RADIUS;
        }
      }
    }
  }

  private resolveMovement(delta: number): { vx: number; vz: number } {
    if (this.paused || this.modalOpen || this.victoryMode) {
      return { vx: 0, vz: 0 };
    }

    let keyDx = 0;
    let keyDz = 0;
    if (this.input.left) keyDx -= 1;
    if (this.input.right) keyDx += 1;
    if (this.input.up) keyDz -= 1;
    if (this.input.down) keyDz += 1;

    const keyLen = Math.hypot(keyDx, keyDz);
    if (keyLen > 1) {
      keyDx /= keyLen;
      keyDz /= keyLen;
    }

    let dx = keyDx + this.analogInput.x;
    let dz = keyDz + this.analogInput.z;
    const totalLen = Math.hypot(dx, dz);

    if (totalLen < 0.01) {
      return { vx: 0, vz: 0 };
    }

    if (totalLen > 1) {
      dx /= totalLen;
      dz /= totalLen;
    }

    const vx = dx * MOVE_SPEED;
    const vz = dz * MOVE_SPEED;

    this.playerX += vx * delta;
    this.playerZ += vz * delta;

    if (this.zone === 'forest') {
      // Outer forest boundary
      this.playerX = THREE.MathUtils.clamp(this.playerX, -15.5, 10.4);
      this.playerZ = THREE.MathUtils.clamp(this.playerZ, -8.8, 12.8);

      // Keep player on stairs corridor when climbing above ground
      if (this.playerZ < STAIR_START_Z - 0.1 && this.playerZ > STAIR_END_Z + 0.1) {
        if (Math.abs(this.playerX) > 1.05 && this.playerY > 0.25) {
          this.playerX = THREE.MathUtils.clamp(this.playerX, -1.05, 1.05);
        }
      }

      // Porch width constraint
      if (this.playerZ <= STAIR_END_Z + 0.1) {
        this.playerX = THREE.MathUtils.clamp(this.playerX, -4.6, 4.6);
      }

      // Door barrier until Question 1 is answered
      if (!this.doorUnlocked) {
        if (this.playerZ < DOOR_Z + 0.65) {
          this.playerZ = DOOR_Z + 0.65;
        }
      } else {
        // Front wall left/right of open doorway
        if (this.playerZ < DOOR_Z + 0.55 && Math.abs(this.playerX) > 1.05) {
          this.playerZ = DOOR_Z + 0.55;
        }
        // Enter Nhà Rông interior seamlessly!
        if (this.playerZ < DOOR_Z - 0.2 && Math.abs(this.playerX) <= 1.25) {
          this.setZone('rong_interior');
          this.playerZ = DOOR_Z - 0.75;
        }
      }

      this.pushOutBoxes(this.forest.boxColliders);
      this.pushOutBoxes(this.rong.exteriorBoxColliders);
      this.pushOutCircles(this.forest.colliders);
      this.pushOutCircles(this.rong.exteriorCircleColliders);
    } else {
      // Interior Nhà Rông bounds
      this.playerX = THREE.MathUtils.clamp(this.playerX, -7.55, 7.55);
      this.playerZ = THREE.MathUtils.clamp(this.playerZ, -21.65, DOOR_Z + 0.4);

      // Front wall blocks walking forward out except through the open doorway
      if (this.playerZ > DOOR_Z - 0.45 && Math.abs(this.playerX) > 1.25) {
        this.playerZ = DOOR_Z - 0.45;
      }

      // Exit back onto porch seamlessly!
      if (this.playerZ > DOOR_Z + 0.15 && Math.abs(this.playerX) <= 1.25) {
        this.setZone('forest');
        this.playerZ = DOOR_Z + 0.75;
      }

      this.pushOutCircles(this.rong.interiorCircleColliders);
    }

    this.playerY = this.computeGroundY(this.playerX, this.playerZ);
    this.character.root.position.x = this.playerX;
    this.character.root.position.z = this.playerZ;
    return { vx, vz };
  }

  private findClosestExhibit(): NearbyExhibit | null {
    let best: NearbyExhibit | null = null;
    let bestDist = Infinity;

    for (let i = 0; i < this.rong.exhibits.length; i++) {
      const ex = this.rong.exhibits[i];
      // Door only in forest; other exhibits only inside Nhà Rông
      if (this.zone === 'forest' && ex.id !== 'door') continue;
      if (this.zone === 'rong_interior' && ex.id === 'door') continue;
      if (ex.id === 'door' && this.doorUnlocked) continue;

      const dist = Math.hypot(this.playerX - ex.x, this.playerZ - ex.z);
      if (dist <= ex.radius && dist < bestDist) {
        bestDist = dist;
        best = {
          id: ex.id,
          areaName: ex.areaName,
          artifactTitle: ex.artifactTitle,
          effectType: ex.effectType,
          completed: this.completedIds.has(ex.id),
          locked: ex.id !== 'door' && !this.doorUnlocked,
        };
      }
    }
    return best;
  }

  private computeCurrentAreaName(nearby: NearbyExhibit | null): string {
    if (nearby) return nearby.areaName;
    if (this.zone === 'forest') {
      if (this.playerX > 6.5) return 'Thác Nước Đại Ngàn';
      if (this.playerX < -6.8) return 'Cánh Rừng Nguyên Sinh';
      if (this.playerZ < -5.8) return 'Bậc Thang Nhà Rông';
      return 'Sân Nhà Rông';
    }
    if (this.playerX < -3 && this.playerZ > -15.5) return 'Khu vực Đàn T’rưng';
    if (this.playerX < -1 && this.playerZ <= -15.5) return 'Khu vực Cồng Chiêng';
    if (this.playerX > 3 && this.playerZ > -15.5) return 'Khu vực Nông Cụ';
    if (this.playerX > 1 && this.playerZ <= -15.5) return 'Khu vực Thổ Cẩm';
    return 'Không gian Nhà Rông';
  }

  private pushOutCameraCircles(pos: THREE.Vector3, circles: CircleCollider[]) {
    for (let i = 0; i < circles.length; i++) {
      const c = circles[i];
      const dx = pos.x - c.x;
      const dz = pos.z - c.z;
      const dist = Math.hypot(dx, dz);
      const minDist = CAMERA_RADIUS + c.radius;
      if (dist < minDist) {
        if (dist < 0.0001) {
          pos.z += minDist;
        } else {
          const push = (minDist - dist) / dist;
          pos.x += dx * push;
          pos.z += dz * push;
        }
      }
    }
  }

  private clampCameraPosition(pos: THREE.Vector3) {
    if (this.zone === 'rong_interior') {
      // Hard collision lock inside wooden walls, front/back walls & sloped A-frame ceiling
      pos.x = THREE.MathUtils.clamp(pos.x, -7.35, 7.35);
      pos.z = THREE.MathUtils.clamp(pos.z, -21.45, DOOR_Z - 0.56);

      const tRoof = THREE.MathUtils.clamp((Math.abs(pos.x) - 0.28) / (8.86 - 0.28), 0, 1);
      const slopedCeilingY = FLOOR_Y + 13.4 - tRoof * (13.4 - 2.76);
      pos.y = THREE.MathUtils.clamp(pos.y, FLOOR_Y + 0.68, Math.min(slopedCeilingY - 0.6, FLOOR_Y + 7.2));

      // Respect front & back slanted gables when elevated
      if (pos.y > FLOOR_Y + 3.05) {
        const tGable = THREE.MathUtils.clamp((pos.y - (FLOOR_Y + 2.9)) / 10.7, 0, 1);
        const maxGableZ = THREE.MathUtils.lerp(-7.2, -9.6, tGable) - 0.45;
        const minGableZ = THREE.MathUtils.lerp(-23.4, -21.0, tGable) + 0.45;
        pos.z = THREE.MathUtils.clamp(pos.z, minGableZ, Math.min(maxGableZ, DOOR_Z - 0.56));
      }

      this.pushOutCameraCircles(pos, this.rong.interiorCircleColliders);
      pos.x = THREE.MathUtils.clamp(pos.x, -7.35, 7.35);
      pos.z = THREE.MathUtils.clamp(pos.z, -21.45, DOOR_Z - 0.56);
    } else {
      // Keep outdoor camera above ground & clear of Rumah Rông exterior walls/trees
      pos.x = THREE.MathUtils.clamp(pos.x, -22, 22);
      pos.z = THREE.MathUtils.clamp(pos.z, -10.5, 24);

      if (pos.y < FLOOR_Y + 13.6 && Math.abs(pos.x) < 9.2 && pos.z < -6.4 && pos.z > -23.8) {
        const onPorch = Math.abs(pos.x) < 5.0 && pos.z > -8.1 && pos.y >= FLOOR_Y + 0.6;
        if (!onPorch) {
          pos.z = -6.35;
        }
      }

      if (pos.y < 5.8) {
        this.pushOutCameraCircles(pos, this.forest.colliders);
      }

      const groundMin = this.computeGroundY(pos.x, pos.z) + 0.65;
      pos.y = THREE.MathUtils.clamp(pos.y, groundMin, 20);
    }
  }

  private findClosestExhibitForCamera() {
    let best = null;
    let bestDist = Infinity;
    for (let i = 0; i < this.rong.exhibits.length; i++) {
      const ex = this.rong.exhibits[i];
      if (this.zone === 'forest' && ex.id !== 'door') continue;
      if (this.zone === 'rong_interior' && ex.id === 'door') continue;
      const dist = Math.hypot(this.playerX - ex.x, this.playerZ - ex.z);
      if (dist < bestDist) {
        bestDist = dist;
        best = ex;
      }
    }
    return best ? { ex: best, dist: bestDist } : null;
  }

  private updateCamera(delta: number) {
    let dampFactor = 6.5;

    if (this.victoryMode) {
      this.character.setBodyVisible(true);
      _camTargetPos.set(0, 5.2, 16.2);
      _camTargetLook.set(0, 5.4, -8.5);
    } else if (this.cameraMode === 'overview') {
      this.character.setBodyVisible(true);
      if (this.zone === 'forest') {
        _camTargetPos.set(0, 12.2, 21.2);
        _camTargetLook.set(0, 3.2, -6.5);
      } else {
        _camTargetPos.set(0, FLOOR_Y + 5.6, DOOR_Z - 1.25);
        _camTargetLook.set(0, FLOOR_Y + 1.65, -16.8);
      }
    } else if (this.cameraMode === 'fps') {
      this.character.setBodyVisible(false);
      dampFactor = 12.0;
      const yaw = this.character.getYaw();
      const fx = Math.sin(yaw);
      const fz = Math.cos(yaw);
      _camTargetPos.set(
        this.playerX + fx * 0.08,
        this.playerY + 1.56,
        this.playerZ + fz * 0.08
      );
      _camTargetLook.set(
        this.playerX + fx * 6.5,
        this.playerY + 1.44,
        this.playerZ + fz * 6.5
      );
    } else if (this.cameraMode === 'closeup') {
      this.character.setBodyVisible(true);
      const match = this.findClosestExhibitForCamera();
      if (match && (this.zone === 'rong_interior' || match.dist <= 8.5)) {
        const { ex } = match;
        if (ex.id === 'door') {
          _camTargetPos.set(0, FLOOR_Y + 1.85, DOOR_Z + 2.8);
          _camTargetLook.set(0, FLOOR_Y + 1.42, DOOR_Z);
        } else {
          const offsetX = ex.x < 0 ? 2.45 : ex.x > 0 ? -2.45 : 0.8;
          const offsetZ = ex.z < -18.5 ? 2.35 : 1.75;
          _camTargetPos.set(ex.x + offsetX, ex.y + 1.55, ex.z + offsetZ);
          _camTargetLook.set(ex.x, ex.y + 1.12, ex.z);
        }
      } else {
        _camTargetPos.set(this.playerX + 1.35, this.playerY + 2.25, this.playerZ + 3.8);
        _camTargetLook.set(this.playerX * 0.5, this.playerY + 1.5, this.playerZ - 2.4);
      }
    } else {
      // 'tps': Smooth third-person follow
      this.character.setBodyVisible(true);
      if (this.zone === 'forest') {
        _camTargetPos.set(
          this.playerX * 0.45,
          this.playerY + 4.9,
          this.playerZ + 11.2
        );
        _camTargetLook.set(
          this.playerX * 0.35,
          this.playerY + 1.85,
          this.playerZ - 3.6
        );
      } else {
        _camTargetPos.set(
          this.playerX * 0.46,
          FLOOR_Y + 3.45,
          Math.max(this.playerZ + 7.2, -9.2)
        );
        _camTargetLook.set(
          this.playerX * 0.38,
          FLOOR_Y + 1.35,
          this.playerZ - 4.8
        );
      }
    }

    if (!this.victoryMode) {
      this.clampCameraPosition(_camTargetPos);
    }

    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _camTargetPos.x, dampFactor, delta);
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _camTargetPos.y, dampFactor, delta);
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _camTargetPos.z, dampFactor, delta);

    if (!this.victoryMode) {
      this.clampCameraPosition(this.camera.position);
    }

    _camCurrentLook.x = THREE.MathUtils.damp(_camCurrentLook.x, _camTargetLook.x, dampFactor, delta);
    _camCurrentLook.y = THREE.MathUtils.damp(_camCurrentLook.y, _camTargetLook.y, dampFactor, delta);
    _camCurrentLook.z = THREE.MathUtils.damp(_camCurrentLook.z, _camTargetLook.z, dampFactor, delta);
    this.camera.lookAt(_camCurrentLook);
  }

  private tick = () => {
    if (this.disposed) return;

    const rawDelta = this.clock.getDelta();
    const delta = Math.min(rawDelta, 0.08);
    const elapsed = this.clock.getElapsedTime();

    const { vx, vz } = this.resolveMovement(delta);
    this.character.update(delta, elapsed, vx, vz, this.playerY);

    const nearby = this.findClosestExhibit();
    const areaName = this.computeCurrentAreaName(nearby);

    this.forest.update(elapsed, delta);
    this.rong.update(elapsed, delta, nearby?.id ?? null);

    if (this.victoryMode) {
      const bg = this.scene.background as THREE.Color;
      bg.lerp(_nightBg, Math.min(1, delta * 1.4));
      (this.scene.fog as THREE.FogExp2).color.copy(bg);
      this.hemiLight.intensity = THREE.MathUtils.damp(this.hemiLight.intensity, 0.42, 2.0, delta);
      this.keyLight.intensity = THREE.MathUtils.damp(this.keyLight.intensity, 0.72, 2.0, delta);
      this.fireworks.update(delta);
    }

    this.updateCamera(delta);
    this.renderer.render(this.scene, this.camera);

    if (this.callbacks.onNpcBubblesUpdate) {
      if (this.zone === 'forest' && !this.paused && !this.modalOpen && !this.victoryMode) {
        const rawBubbles = this.rong.getActiveBubbles();
        if (rawBubbles.length === 0) {
          this.callbacks.onNpcBubblesUpdate([]);
        } else {
          const w = this.container.clientWidth || window.innerWidth;
          const h = this.container.clientHeight || window.innerHeight;
          const projected: ProjectedBubble[] = [];
          for (let i = 0; i < rawBubbles.length; i++) {
            const b = rawBubbles[i];
            _bubbleProjVec.copy(b.worldPos).project(this.camera);
            if (_bubbleProjVec.z >= -1 && _bubbleProjVec.z <= 1) {
              const sx = (_bubbleProjVec.x * 0.5 + 0.5) * w;
              const sy = (-_bubbleProjVec.y * 0.5 + 0.5) * h;
              projected.push({
                key: b.key,
                x: sx,
                y: sy,
                text: b.text,
                isFemale: b.isFemale,
                opacity: b.opacity,
              });
            }
          }
          this.callbacks.onNpcBubblesUpdate(projected);
        }
      } else {
        this.callbacks.onNpcBubblesUpdate([]);
      }
    }

    const snapKey = `${this.zone}|${areaName}|${nearby?.id ?? ''}|${nearby?.completed ?? ''}`;
    if (snapKey !== this.lastSnapshotKey) {
      this.lastSnapshotKey = snapKey;
      this.callbacks.onSnapshotChange({
        zone: this.zone,
        currentAreaName: areaName,
        nearbyExhibit: nearby,
      });
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestored);

    this.character.dispose();
    this.fireworks.dispose();
    this.rong.dispose();
    this.textures.disposeAll();

    this.scene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh || (obj as THREE.Points).isPoints) {
        const renderable = obj as THREE.Mesh | THREE.Points;
        renderable.geometry?.dispose();
        if (Array.isArray(renderable.material)) {
          renderable.material.forEach((m) => m.dispose());
        } else if (renderable.material) {
          renderable.material.dispose();
        }
      }
    });
    this.scene.environment?.dispose();
    this.scene.environment = null;

    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
