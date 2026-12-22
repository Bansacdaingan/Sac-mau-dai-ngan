import * as THREE from 'three';

function configureTexture(
  canvas: HTMLCanvasElement,
  repeatX = 1,
  repeatY = 1,
  maxAnisotropy = 4
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

export interface TextureLibrary {
  earth: THREE.CanvasTexture;
  grassGround: THREE.CanvasTexture;
  woodDark: THREE.CanvasTexture;
  woodWarm: THREE.CanvasTexture;
  thatch: THREE.CanvasTexture;
  bamboo: THREE.CanvasTexture;
  bronzeGong: THREE.CanvasTexture;
  wovenBamboo: THREE.CanvasTexture;
  brocadeXoDang: THREE.Texture;
  brocadeBaNa: THREE.CanvasTexture;
  brocadeGieTrieng: THREE.CanvasTexture;
  brocadeGiaRai: THREE.Texture;
  brocadeBrau: THREE.CanvasTexture;
  brocadeRoMam: THREE.CanvasTexture;
  brocadeHre: THREE.CanvasTexture;
  onBrocadeAspect: (which: 'jrai' | 'xodang', cb: (aspect: number) => void) => void;
  carvedDoor: THREE.CanvasTexture;
  bark: THREE.CanvasTexture;
  mossStone: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  water: THREE.CanvasTexture;
  disposeAll: () => void;
}

export function createPlaqueTexture(
  title: string,
  subtitle: string,
  maxAnisotropy = 4
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 384;
  const ctx = canvas.getContext('2d')!;

  // Rich matte dark walnut plaque background for glare-free legibility
  ctx.fillStyle = '#1b1009';
  ctx.fillRect(0, 0, 1024, 384);

  // Subtle woodgrain streaks
  ctx.strokeStyle = 'rgba(255, 224, 180, 0.04)';
  ctx.lineWidth = 3;
  for (let y = 16; y < 384; y += 18) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(320, y + 4, 680, y - 4, 1024, y);
    ctx.stroke();
  }

  // Crisp double gold border trim
  ctx.strokeStyle = '#c89b54';
  ctx.lineWidth = 8;
  ctx.strokeRect(20, 20, 984, 344);
  ctx.strokeStyle = 'rgba(216, 174, 104, 0.35)';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(36, 36, 952, 312);

  // Crisp high-contrast title
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.75)';
  ctx.shadowBlur = 4;
  ctx.shadowOffsetY = 2;

  ctx.fillStyle = '#fff5e0';
  ctx.font = '700 54px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(title, 512, 146, 900);

  // Crisp subtitle
  ctx.fillStyle = '#e5c690';
  ctx.font = '500 38px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(subtitle, 512, 248, 900);

  const tex = configureTexture(canvas, 1, 1, maxAnisotropy);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  return tex;
}

export function createTextureLibrary(maxAnisotropy = 4): TextureLibrary {
  const allTextures: THREE.Texture[] = [];
  const register = <T extends THREE.Texture>(t: T): T => {
    allTextures.push(t);
    return t;
  };

  // 1. Natural Central Highlands reddish-brown basalt earth
  const earth = register(
    (() => {
      const c = document.createElement('canvas');
      c.width = 512;
      c.height = 512;
      const ctx = c.getContext('2d')!;
      ctx.fillStyle = '#5a3b27';
      ctx.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 4500; i++) {
        const x = (Math.sin(i * 12.9898) * 43758.5453) % 1;
        const y = (Math.sin(i * 78.233) * 19341.123) % 1;
        const px = Math.abs(x) * 512;
        const py = Math.abs(y) * 512;
        const r = 1 + (i % 4);
        ctx.fillStyle =
          i % 3 === 0
            ? 'rgba(122, 82, 52, 0.30)'
            : i % 3 === 1
            ? 'rgba(58, 36, 22, 0.38)'
            : 'rgba(148, 108, 76, 0.16)';
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fill();
      }
      return configureTexture(c, 6, 6, maxAnisotropy);
    })()
  );

  // 2. Forest floor moss & humus ground
  const grassGround = register(
    (() => {
      const c = document.createElement('canvas');
      c.width = 512;
      c.height = 512;
      const ctx = c.getContext('2d')!;
      ctx.fillStyle = '#243c23';
      ctx.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 5200; i++) {
        const px = Math.abs((Math.sin(i * 19.31) * 43758.54) % 1) * 512;
        const py = Math.abs((Math.sin(i * 91.73) * 28412.19) % 1) * 512;
        const r = 2 + (i % 6);
        ctx.fillStyle =
          i % 4 === 0
            ? 'rgba(56, 96, 44, 0.38)'
            : i % 4 === 1
            ? 'rgba(30, 58, 28, 0.45)'
            : i % 4 === 2
            ? 'rgba(78, 62, 39, 0.25)'
            : 'rgba(84, 124, 54, 0.22)';
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fill();
      }
      return configureTexture(c, 18, 18, maxAnisotropy);
    })()
  );

  // 3. Dark aged hardwood (Nhà Rông pillars & exterior frame)
  const woodDark = register(
    (() => {
      const c = document.createElement('canvas');
      c.width = 512;
      c.height = 512;
      const ctx = c.getContext('2d')!;
      ctx.fillStyle = '#402617';
      ctx.fillRect(0, 0, 512, 512);
      for (let x = 0; x < 512; x += 64) {
        ctx.fillStyle = x % 128 === 0 ? 'rgba(0,0,0,0.12)' : 'rgba(255,210,165,0.04)';
        ctx.fillRect(x, 0, 64, 512);
        ctx.strokeStyle = 'rgba(22, 11, 6, 0.55)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, 512);
        ctx.stroke();
      }
      for (let i = 0; i < 180; i++) {
        const lx = (i * 17) % 512;
        ctx.strokeStyle = i % 2 === 0 ? 'rgba(92, 58, 36, 0.28)' : 'rgba(24, 13, 8, 0.3)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(lx, 0);
        ctx.bezierCurveTo(lx + 4, 180, lx - 4, 340, lx, 512);
        ctx.stroke();
      }
      return configureTexture(c, 2, 2, maxAnisotropy);
    })()
  );

  // 4. Warm interior timber planks
  const woodWarm = register(
    (() => {
      const c = document.createElement('canvas');
      c.width = 512;
      c.height = 512;
      const ctx = c.getContext('2d')!;
      ctx.fillStyle = '#714729';
      ctx.fillRect(0, 0, 512, 512);
      for (let y = 0; y < 512; y += 64) {
        ctx.fillStyle = (y / 64) % 2 === 0 ? 'rgba(255,215,170,0.06)' : 'rgba(30,15,6,0.08)';
        ctx.fillRect(0, y, 512, 64);
        ctx.strokeStyle = 'rgba(38, 20, 10, 0.6)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(512, y);
        ctx.stroke();
      }
      for (let i = 0; i < 160; i++) {
        const ly = (i * 13) % 512;
        ctx.strokeStyle = 'rgba(48, 26, 14, 0.22)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(0, ly);
        ctx.bezierCurveTo(180, ly + 4, 340, ly - 4, 512, ly);
        ctx.stroke();
      }
      return configureTexture(c, 4, 4, maxAnisotropy);
    })()
  );

  // 5. Dried grass thatch roof texture
  const thatch = register(
    (() => {
      const c = document.createElement('canvas');
      c.width = 512;
      c.height = 512;
      const ctx = c.getContext('2d')!;
      ctx.fillStyle = '#7b623b';
      ctx.fillRect(0, 0, 512, 512);
      for (let row = 0; row < 512; row += 32) {
        ctx.fillStyle = 'rgba(35, 25, 12, 0.24)';
        ctx.fillRect(0, row + 26, 512, 6);
        for (let x = 0; x < 512; x += 4) {
          const shade = ((x * 13 + row * 7) % 30) - 15;
          ctx.strokeStyle = `rgb(${135 + shade}, ${109 + shade}, ${64 + Math.floor(shade * 0.6)})`;
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.moveTo(x, row);
          ctx.lineTo(x + ((row % 3) - 1) * 2, row + 30);
          ctx.stroke();
        }
      }
      return configureTexture(c, 4, 5, maxAnisotropy);
    })()
  );

  // 6. Natural golden-olive bamboo with node rings (Đàn T'rưng)
  const bamboo = register(
    (() => {
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 512;
      const ctx = c.getContext('2d')!;
      const grad = ctx.createLinearGradient(0, 0, 256, 0);
      grad.addColorStop(0, '#9c8644');
      grad.addColorStop(0.5, '#cfb96a');
      grad.addColorStop(1, '#98813e');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 256, 512);

      // Vertical bamboo fiber streaks
      for (let x = 0; x < 256; x += 4) {
        ctx.strokeStyle = x % 8 === 0 ? 'rgba(90, 74, 30, 0.22)' : 'rgba(245, 232, 168, 0.16)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, 512);
        ctx.stroke();
      }
      // Bamboo node rings
      [128, 320, 460].forEach((ny) => {
        ctx.fillStyle = 'rgba(72, 56, 22, 0.72)';
        ctx.fillRect(0, ny - 5, 256, 10);
        ctx.fillStyle = 'rgba(235, 220, 155, 0.4)';
        ctx.fillRect(0, ny - 8, 256, 3);
      });
      return configureTexture(c, 1, 1, maxAnisotropy);
    })()
  );

  // 7. Hammered bronze gong surface with Central Highlands sun-star motif
  const bronzeGong = register(
    (() => {
      const c = document.createElement('canvas');
      c.width = 512;
      c.height = 512;
      const ctx = c.getContext('2d')!;
      const cx = 256;
      const cy = 256;
      const rg = ctx.createRadialGradient(cx, cy, 12, cx, cy, 256);
      rg.addColorStop(0, '#f2ca68');
      rg.addColorStop(0.24, '#c79535');
      rg.addColorStop(0.65, '#9d6f24');
      rg.addColorStop(0.9, '#6f4b18');
      rg.addColorStop(1, '#49300e');
      ctx.fillStyle = rg;
      ctx.fillRect(0, 0, 512, 512);

      // Concentric engraved rings
      [65, 110, 160, 200, 232].forEach((r, idx) => {
        ctx.strokeStyle = idx % 2 === 0 ? 'rgba(62, 39, 12, 0.55)' : 'rgba(255, 228, 145, 0.35)';
        ctx.lineWidth = idx === 2 ? 4 : 2;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.stroke();
      });

      // Traditional 12-ray sun pattern around center
      ctx.strokeStyle = 'rgba(72, 44, 14, 0.45)';
      ctx.lineWidth = 2.5;
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * 68, cy + Math.sin(a) * 68);
        ctx.lineTo(cx + Math.cos(a + 0.14) * 106, cy + Math.sin(a + 0.14) * 106);
        ctx.lineTo(cx + Math.cos(a + 0.28) * 68, cy + Math.sin(a + 0.28) * 68);
        ctx.stroke();
      }
      return configureTexture(c, 1, 1, maxAnisotropy);
    })()
  );

  // 8. Woven rattan/bamboo basketry (Gùi & Nia)
  const wovenBamboo = register(
    (() => {
      const c = document.createElement('canvas');
      c.width = 512;
      c.height = 512;
      const ctx = c.getContext('2d')!;
      ctx.fillStyle = '#9b7442';
      ctx.fillRect(0, 0, 512, 512);
      const step = 16;
      for (let y = 0; y < 512; y += step) {
        for (let x = 0; x < 512; x += step) {
          const odd = ((x / step) + (y / step)) % 2 === 0;
          ctx.fillStyle = odd ? '#be9456' : '#7a572c';
          ctx.fillRect(x + 1, y + 1, step - 2, step - 2);
          ctx.strokeStyle = 'rgba(42, 26, 10, 0.45)';
          ctx.lineWidth = 1;
          ctx.strokeRect(x, y, step, step);
        }
      }
      return configureTexture(c, 3, 3, maxAnisotropy);
    })()
  );

  // 9. Authentic Ba Na Brocade: Indigo-black field, crisp crimson red & ivory diamonds/X-motifs
  const brocadeBaNa = register(
    (() => {
      const c = document.createElement('canvas');
      c.width = 512;
      c.height = 512;
      const ctx = c.getContext('2d')!;
      ctx.fillStyle = '#191920';
      ctx.fillRect(0, 0, 512, 512);

      // Horizontal red and ivory border bands
      const bands = [
        { y: 24, h: 36, color: '#9e1c20' },
        { y: 68, h: 10, color: '#ece1cc' },
        { y: 244, h: 24, color: '#9e1c20' },
        { y: 434, h: 10, color: '#ece1cc' },
        { y: 452, h: 36, color: '#9e1c20' },
      ];
      bands.forEach((b) => {
        ctx.fillStyle = b.color;
        ctx.fillRect(0, b.y, 512, b.h);
      });

      // Ba Na diamond & X-cross motifs in upper and lower fields
      const drawDiamondBand = (cy: number) => {
        for (let x = 32; x < 512; x += 64) {
          ctx.strokeStyle = '#ece1cc';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.moveTo(x, cy - 36);
          ctx.lineTo(x + 26, cy);
          ctx.lineTo(x, cy + 36);
          ctx.lineTo(x - 26, cy);
          ctx.closePath();
          ctx.stroke();

          ctx.fillStyle = '#b92226';
          ctx.beginPath();
          ctx.moveTo(x, cy - 20);
          ctx.lineTo(x + 14, cy);
          ctx.lineTo(x, cy + 20);
          ctx.lineTo(x - 14, cy);
          ctx.closePath();
          ctx.fill();

          ctx.fillStyle = '#ece1cc';
          ctx.fillRect(x - 4, cy - 4, 8, 8);
        }
      };
      drawDiamondBand(156);
      drawDiamondBand(354);

      // Zigzag white stitching on red bands
      ctx.strokeStyle = '#ece1cc';
      ctx.lineWidth = 3;
      [42, 470].forEach((zy) => {
        ctx.beginPath();
        for (let x = 0; x <= 512; x += 16) {
          const y = zy + ((x / 16) % 2 === 0 ? -9 : 9);
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      });

      // Fine woven warp/weft thread grain
      for (let i = 0; i < 512; i += 4) {
        ctx.fillStyle = i % 8 === 0 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.1)';
        ctx.fillRect(0, i, 512, 1.5);
        ctx.fillRect(i, 0, 1.5, 512);
      }

      return configureTexture(c, 1, 1, maxAnisotropy);
    })()
  );

  // 10 & 11. Real documentary brocade photo textures loaded via THREE.TextureLoader (no procedural overdraw)
  const textureLoader = new THREE.TextureLoader();
  const brocadeAspects: { jrai: number; xodang: number } = {
    jrai: 896 / 1200,
    xodang: 896 / 1008,
  };
  const brocadeCallbacks: {
    jrai: Array<(aspect: number) => void>;
    xodang: Array<(aspect: number) => void>;
  } = { jrai: [], xodang: [] };

  const loadRealBrocade = (url: string, key: 'jrai' | 'xodang'): THREE.Texture => {
    const tex = textureLoader.load(
      url,
      (loaded) => {
        const img = loaded.image as { width?: number; height?: number } | undefined;
        if (img && img.width && img.height) {
          const aspect = img.width / img.height;
          brocadeAspects[key] = aspect;
          brocadeCallbacks[key].forEach((cb) => cb(aspect));
        }
        loaded.needsUpdate = true;
      },
      undefined,
      (err) => {
        console.warn('Failed to load brocade texture from ' + url, err);
      }
    );
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.repeat.set(1, 1);
    tex.anisotropy = maxAnisotropy;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.needsUpdate = true;
    return register(tex);
  };

  const brocadeGiaRai = loadRealBrocade(`${import.meta.env.BASE_URL}assets/textures/tho_cam_jrai.jpg`, 'jrai');
  const brocadeXoDang = loadRealBrocade(`${import.meta.env.BASE_URL}assets/textures/tho_cam_xodang.jpg`, 'xodang');

  const onBrocadeAspect = (which: 'jrai' | 'xodang', cb: (aspect: number) => void) => {
    const existing = brocadeAspects[which];
    if (existing) {
      cb(existing);
    }
    brocadeCallbacks[which].push(cb);
  };

  // 12. Giẻ Triêng Brocade
  const brocadeGieTrieng = register((() => {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 512;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#121820'; ctx.fillRect(0, 0, 512, 512);
    ctx.fillStyle = '#d9531e'; ctx.fillRect(0, 40, 512, 32);
    ctx.fillStyle = '#e88c28'; ctx.fillRect(0, 80, 512, 24);
    ctx.fillStyle = '#e8dcc5'; ctx.fillRect(0, 240, 512, 16);
    ctx.fillStyle = '#d9531e'; ctx.fillRect(0, 400, 512, 32);
    return configureTexture(c, 1, 1, maxAnisotropy);
  })());

  // 13. Brâu Brocade
  const brocadeBrau = register((() => {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 512;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#221914'; ctx.fillRect(0, 0, 512, 512);
    ctx.fillStyle = '#a63a2b'; ctx.fillRect(0, 50, 512, 45);
    ctx.fillStyle = '#f0e6d2'; ctx.fillRect(0, 105, 512, 12);
    ctx.fillStyle = '#a63a2b'; ctx.fillRect(0, 380, 512, 45);
    return configureTexture(c, 1, 1, maxAnisotropy);
  })());

  // 14. Rơ Măm Brocade
  const brocadeRoMam = register((() => {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 512;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#161c18'; ctx.fillRect(0, 0, 512, 512);
    ctx.fillStyle = '#b83b27'; ctx.fillRect(0, 35, 512, 35);
    ctx.fillStyle = '#4a6b41'; ctx.fillRect(0, 80, 512, 22);
    ctx.fillStyle = '#e6dec8'; ctx.fillRect(0, 110, 512, 10);
    ctx.fillStyle = '#b83b27'; ctx.fillRect(0, 400, 512, 35);
    return configureTexture(c, 1, 1, maxAnisotropy);
  })());

  // 15. Hrê Brocade
  const brocadeHre = register((() => {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 512;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#1a1215'; ctx.fillRect(0, 0, 512, 512);
    ctx.fillStyle = '#7a1c24'; ctx.fillRect(0, 30, 512, 55);
    ctx.fillStyle = '#ffd15c'; ctx.fillRect(0, 95, 512, 14);
    ctx.fillStyle = '#f2ebd9'; ctx.fillRect(0, 120, 512, 10);
    ctx.fillStyle = '#7a1c24'; ctx.fillRect(0, 390, 512, 55);
    return configureTexture(c, 1, 1, maxAnisotropy);
  })());

  // 16. Carved Nhà Rông wooden door with sun & fern scroll carvings
  const carvedDoor = register(
    (() => {
      const c = document.createElement('canvas');
      c.width = 512;
      c.height = 512;
      const ctx = c.getContext('2d')!;
      ctx.fillStyle = '#4c2c18';
      ctx.fillRect(0, 0, 512, 512);

      // Vertical plank groove
      ctx.strokeStyle = '#251309';
      ctx.lineWidth = 6;
      ctx.strokeRect(18, 18, 476, 476);

      // Carved Central Sun motif
      const cx = 256;
      const cy = 200;
      ctx.strokeStyle = '#d7a153';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(cx, cy, 62, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, 24, 0, Math.PI * 2);
      ctx.stroke();
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * 68, cy + Math.sin(a) * 68);
        ctx.lineTo(cx + Math.cos(a) * 102, cy + Math.sin(a) * 102);
        ctx.stroke();
      }

      // Carved diamond band at bottom
      for (let x = 64; x <= 448; x += 64) {
        ctx.beginPath();
        ctx.moveTo(x, 355);
        ctx.lineTo(x + 28, 395);
        ctx.lineTo(x, 435);
        ctx.lineTo(x - 28, 395);
        ctx.closePath();
        ctx.stroke();
      }
      return configureTexture(c, 1, 1, maxAnisotropy);
    })()
  );

  // 12. Ancient tree bark
  const bark = register(
    (() => {
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 512;
      const ctx = c.getContext('2d')!;
      ctx.fillStyle = '#3b2b20';
      ctx.fillRect(0, 0, 256, 512);
      for (let i = 0; i < 240; i++) {
        const x = (i * 19) % 256;
        const y = (i * 37) % 512;
        ctx.strokeStyle = i % 3 === 0 ? '#241911' : i % 3 === 1 ? '#523e2f' : '#3a4a2a';
        ctx.lineWidth = 2 + (i % 4);
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + ((i % 5) - 2) * 3, y + 64);
        ctx.stroke();
      }
      return configureTexture(c, 2, 3, maxAnisotropy);
    })()
  );

  // 13. Mossy forest stone
  const mossStone = register(
    (() => {
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 256;
      const ctx = c.getContext('2d')!;
      ctx.fillStyle = '#5a5f5b';
      ctx.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 900; i++) {
        const px = Math.abs((Math.sin(i * 31.1) * 43758) % 1) * 256;
        const py = Math.abs((Math.sin(i * 17.7) * 19341) % 1) * 256;
        ctx.fillStyle = i % 3 === 0 ? 'rgba(65, 98, 42, 0.45)' : 'rgba(72, 76, 72, 0.4)';
        ctx.beginPath();
        ctx.arc(px, py, 2 + (i % 6), 0, Math.PI * 2);
        ctx.fill();
      }
      return configureTexture(c, 2, 2, maxAnisotropy);
    })()
  );

  // 14. Soft radial contact shadow
  const contactShadow = register(
    (() => {
      const c = document.createElement('canvas');
      c.width = 128;
      c.height = 128;
      const ctx = c.getContext('2d')!;
      const rg = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
      rg.addColorStop(0, 'rgba(10, 14, 10, 0.65)');
      rg.addColorStop(0.55, 'rgba(10, 14, 10, 0.25)');
      rg.addColorStop(1, 'rgba(10, 14, 10, 0)');
      ctx.fillStyle = rg;
      ctx.fillRect(0, 0, 128, 128);
      return configureTexture(c, 1, 1, maxAnisotropy);
    })()
  );

  // 15. Cascading stream / waterfall streaks
  const water = register(
    (() => {
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 512;
      const ctx = c.getContext('2d')!;
      const g = ctx.createLinearGradient(0, 0, 256, 0);
      g.addColorStop(0, '#3a8499');
      g.addColorStop(0.5, '#6ec5da');
      g.addColorStop(1, '#3a8499');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 256, 512);
      for (let i = 0; i < 180; i++) {
        const x = (i * 23) % 256;
        const y = (i * 41) % 512;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(235, 250, 255, 0.42)' : 'rgba(180, 235, 248, 0.28)';
        ctx.fillRect(x, y, 3, 28 + (i % 40));
      }
      return configureTexture(c, 1, 2, maxAnisotropy);
    })()
  );

  return {
    earth,
    grassGround,
    woodDark,
    woodWarm,
    thatch,
    bamboo,
    bronzeGong,
    wovenBamboo,
    brocadeXoDang,
    brocadeBaNa,
    brocadeGieTrieng,
    brocadeGiaRai,
    brocadeBrau,
    brocadeRoMam,
    brocadeHre,
    onBrocadeAspect,
    carvedDoor,
    bark,
    mossStone,
    contactShadow,
    water,
    disposeAll: () => {
      allTextures.forEach((t) => t.dispose());
    },
  };
}
