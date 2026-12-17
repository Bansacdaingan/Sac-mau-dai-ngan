import * as THREE from 'three';

const SEVEN_COLORS = [
  0xff3b30, // Red
  0xff9500, // Orange
  0xffd60a, // Yellow
  0x34c759, // Green
  0x00c7be, // Cyan / Teal
  0x0a84ff, // Blue
  0xbf5af2, // Violet
];

interface FireworkBurst {
  points: THREE.Points;
  velocities: Float32Array;
  life: number;
  maxLife: number;
}

export interface SevenColorFireworks {
  start: () => void;
  stop: () => void;
  update: (delta: number) => void;
  dispose: () => void;
}

export function createSevenColorFireworks(scene: THREE.Scene): SevenColorFireworks {
  const bursts: FireworkBurst[] = [];
  let active = false;
  let spawnTimer = 0;

  function launchBurst() {
    const count = 96;
    const positions = new Float32Array(count * 3);
    const velocities = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);

    const cx = (Math.random() - 0.5) * 22;
    const cy = 10.5 + Math.random() * 7.5;
    const cz = -14 + (Math.random() - 0.5) * 14;

    const tmpColor = new THREE.Color();
    for (let i = 0; i < count; i++) {
      positions[i * 3] = cx;
      positions[i * 3 + 1] = cy;
      positions[i * 3 + 2] = cz;

      // Spherical starburst with slight speed variance
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const speed = 3.8 + Math.random() * 4.8;
      velocities[i * 3] = Math.sin(phi) * Math.cos(theta) * speed;
      velocities[i * 3 + 1] = Math.cos(phi) * speed + 1.4;
      velocities[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * speed;

      // Distribute all 7 vibrant colors across every burst
      tmpColor.setHex(SEVEN_COLORS[i % SEVEN_COLORS.length]);
      colors[i * 3] = tmpColor.r;
      colors[i * 3 + 1] = tmpColor.g;
      colors[i * 3 + 2] = tmpColor.b;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const mat = new THREE.PointsMaterial({
      size: 0.36,
      vertexColors: true,
      transparent: true,
      opacity: 1,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const points = new THREE.Points(geo, mat);
    scene.add(points);
    bursts.push({
      points,
      velocities,
      life: 0,
      maxLife: 2.1 + Math.random() * 0.6,
    });
  }

  return {
    start: () => {
      active = true;
      spawnTimer = 0;
      launchBurst();
      launchBurst();
    },
    stop: () => {
      active = false;
      bursts.forEach((b) => {
        scene.remove(b.points);
        b.points.geometry.dispose();
        (b.points.material as THREE.Material).dispose();
      });
      bursts.length = 0;
    },
    update: (delta: number) => {
      if (active) {
        spawnTimer += delta;
        if (spawnTimer >= 0.62) {
          spawnTimer = 0;
          launchBurst();
        }
      }

      for (let i = bursts.length - 1; i >= 0; i--) {
        const b = bursts[i];
        b.life += delta;
        if (b.life >= b.maxLife) {
          scene.remove(b.points);
          b.points.geometry.dispose();
          (b.points.material as THREE.Material).dispose();
          bursts.splice(i, 1);
          continue;
        }
        const pos = b.points.geometry.attributes.position as THREE.BufferAttribute;
        for (let k = 0; k < pos.count; k++) {
          b.velocities[k * 3] *= 0.985;
          b.velocities[k * 3 + 1] = b.velocities[k * 3 + 1] * 0.985 - 3.6 * delta;
          b.velocities[k * 3 + 2] *= 0.985;

          pos.setXYZ(
            k,
            pos.getX(k) + b.velocities[k * 3] * delta,
            pos.getY(k) + b.velocities[k * 3 + 1] * delta,
            pos.getZ(k) + b.velocities[k * 3 + 2] * delta
          );
        }
        pos.needsUpdate = true;
        const t = b.life / b.maxLife;
        (b.points.material as THREE.PointsMaterial).opacity = Math.max(0, 1 - t * t);
      }
    },
    dispose: () => {
      bursts.forEach((b) => {
        scene.remove(b.points);
        b.points.geometry.dispose();
        (b.points.material as THREE.Material).dispose();
      });
      bursts.length = 0;
    },
  };
}
