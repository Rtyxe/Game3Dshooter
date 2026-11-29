import * as THREE from 'three';

export interface ProceduralTexturePack {
  metalRoughness: THREE.CanvasTexture;
  metalBump: THREE.CanvasTexture;
  woodAlbedo: THREE.CanvasTexture;
  woodBump: THREE.CanvasTexture;
  polymerBump: THREE.CanvasTexture;
  bakeliteAlbedo: THREE.CanvasTexture;
  floorGrid: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  dispose: () => void;
}

// Deterministic pseudo-random helper for consistent texture generation
function hash2d(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTexturePack {
  const aniso = Math.min(Math.max(1, maxAnisotropy), 8);

  // 1. Brushed / Parkerized Steel Roughness & Micro-bump (256x256)
  const metalRoughCanvas = document.createElement('canvas');
  metalRoughCanvas.width = 256;
  metalRoughCanvas.height = 256;
  const mrCtx = metalRoughCanvas.getContext('2d')!;
  mrCtx.fillStyle = '#8e8e8e';
  mrCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y++) {
    const streak = 120 + Math.floor(hash2d(1, y) * 35);
    mrCtx.fillStyle = `rgb(${streak},${streak},${streak})`;
    mrCtx.fillRect(0, y, 256, 1);
  }
  for (let i = 0; i < 2400; i++) {
    const x = Math.floor(hash2d(i, 3) * 256);
    const y = Math.floor(hash2d(i, 7) * 256);
    const v = 95 + Math.floor(hash2d(i, 13) * 75);
    mrCtx.fillStyle = `rgba(${v},${v},${v},0.35)`;
    mrCtx.fillRect(x, y, 3 + Math.floor(hash2d(i, 19) * 14), 1);
  }
  const metalRoughness = new THREE.CanvasTexture(metalRoughCanvas);
  metalRoughness.wrapS = THREE.RepeatWrapping;
  metalRoughness.wrapT = THREE.RepeatWrapping;
  metalRoughness.repeat.set(3, 3);
  metalRoughness.anisotropy = aniso;

  const metalBump = new THREE.CanvasTexture(metalRoughCanvas);
  metalBump.wrapS = THREE.RepeatWrapping;
  metalBump.wrapT = THREE.RepeatWrapping;
  metalBump.repeat.set(4, 4);
  metalBump.anisotropy = aniso;

  // 2. Laminated Russian Birch Wood Albedo & Bump (512x256)
  const woodCanvas = document.createElement('canvas');
  woodCanvas.width = 512;
  woodCanvas.height = 256;
  const wCtx = woodCanvas.getContext('2d')!;
  wCtx.fillStyle = '#7b3e1b';
  wCtx.fillRect(0, 0, 512, 256);

  const woodBumpCanvas = document.createElement('canvas');
  woodBumpCanvas.width = 512;
  woodBumpCanvas.height = 256;
  const wbCtx = woodBumpCanvas.getContext('2d')!;
  wbCtx.fillStyle = '#808080';
  wbCtx.fillRect(0, 0, 512, 256);

  for (let y = 0; y < 256; y++) {
    const ply = Math.sin(y * 0.22) * 0.5 + 0.5;
    const grain = hash2d(0, y) * 0.35;
    const r = Math.floor(96 + ply * 48 + grain * 24);
    const g = Math.floor(45 + ply * 26 + grain * 14);
    const b = Math.floor(19 + ply * 12 + grain * 6);
    wCtx.fillStyle = `rgb(${r},${g},${b})`;
    wCtx.fillRect(0, y, 512, 1);

    const bv = Math.floor(105 + ply * 42 + grain * 20);
    wbCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
    wbCtx.fillRect(0, y, 512, 1);
  }
  // Fine longitudinal wood fibers
  for (let i = 0; i < 650; i++) {
    const x = hash2d(i, 11) * 512;
    const y = hash2d(i, 23) * 256;
    const len = 30 + hash2d(i, 31) * 110;
    wCtx.fillStyle = i % 2 === 0 ? 'rgba(42,18,7,0.22)' : 'rgba(175,102,48,0.16)';
    wCtx.fillRect(x, y, len, 1.5);
  }
  const woodAlbedo = new THREE.CanvasTexture(woodCanvas);
  woodAlbedo.colorSpace = THREE.SRGBColorSpace;
  woodAlbedo.wrapS = THREE.RepeatWrapping;
  woodAlbedo.wrapT = THREE.RepeatWrapping;
  woodAlbedo.anisotropy = aniso;

  const woodBump = new THREE.CanvasTexture(woodBumpCanvas);
  woodBump.wrapS = THREE.RepeatWrapping;
  woodBump.wrapT = THREE.RepeatWrapping;
  woodBump.anisotropy = aniso;

  // 3. Stippled Tactical Polymer Micro-Texture (256x256)
  const polyCanvas = document.createElement('canvas');
  polyCanvas.width = 256;
  polyCanvas.height = 256;
  const pCtx = polyCanvas.getContext('2d')!;
  pCtx.fillStyle = '#808080';
  pCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 6000; i++) {
    const x = Math.floor(hash2d(i, 5) * 256);
    const y = Math.floor(hash2d(i, 9) * 256);
    const v = Math.floor(85 + hash2d(i, 17) * 90);
    pCtx.fillStyle = `rgb(${v},${v},${v})`;
    pCtx.fillRect(x, y, 2, 2);
  }
  const polymerBump = new THREE.CanvasTexture(polyCanvas);
  polymerBump.wrapS = THREE.RepeatWrapping;
  polymerBump.wrapT = THREE.RepeatWrapping;
  polymerBump.repeat.set(6, 6);
  polymerBump.anisotropy = aniso;

  // 4. Bakelite / Plum Mottled Magazine Albedo (256x256)
  const bakCanvas = document.createElement('canvas');
  bakCanvas.width = 256;
  bakCanvas.height = 256;
  const bCtx = bakCanvas.getContext('2d')!;
  bCtx.fillStyle = '#8b3e1b';
  bCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 240; i++) {
    const x = hash2d(i, 41) * 256;
    const y = hash2d(i, 43) * 256;
    const rx = 12 + hash2d(i, 47) * 34;
    const ry = 4 + hash2d(i, 53) * 14;
    bCtx.fillStyle = i % 3 === 0 ? 'rgba(164, 78, 30, 0.25)' : 'rgba(68, 26, 12, 0.22)';
    bCtx.beginPath();
    bCtx.ellipse(x, y, rx, ry, hash2d(i, 59) * Math.PI, 0, Math.PI * 2);
    bCtx.fill();
  }
  const bakeliteAlbedo = new THREE.CanvasTexture(bakCanvas);
  bakeliteAlbedo.colorSpace = THREE.SRGBColorSpace;
  bakeliteAlbedo.wrapS = THREE.RepeatWrapping;
  bakeliteAlbedo.wrapT = THREE.RepeatWrapping;
  bakeliteAlbedo.anisotropy = aniso;

  // 5. Studio Armory Floor Grid (512x512)
  const gridCanvas = document.createElement('canvas');
  gridCanvas.width = 512;
  gridCanvas.height = 512;
  const gCtx = gridCanvas.getContext('2d')!;
  gCtx.fillStyle = '#12161d';
  gCtx.fillRect(0, 0, 512, 512);

  // Subtle subgrid
  gCtx.strokeStyle = 'rgba(255, 255, 255, 0.035)';
  gCtx.lineWidth = 1;
  for (let i = 0; i <= 512; i += 64) {
    gCtx.beginPath();
    gCtx.moveTo(i, 0);
    gCtx.lineTo(i, 512);
    gCtx.stroke();
    gCtx.beginPath();
    gCtx.moveTo(0, i);
    gCtx.lineTo(512, i);
    gCtx.stroke();
  }
  // Primary meter lines
  gCtx.strokeStyle = 'rgba(229, 154, 56, 0.11)';
  gCtx.lineWidth = 1.5;
  gCtx.strokeRect(0, 0, 512, 512);

  const floorGrid = new THREE.CanvasTexture(gridCanvas);
  floorGrid.colorSpace = THREE.SRGBColorSpace;
  floorGrid.wrapS = THREE.RepeatWrapping;
  floorGrid.wrapT = THREE.RepeatWrapping;
  floorGrid.repeat.set(16, 16);
  floorGrid.anisotropy = aniso;

  // 6. Soft Radial Contact Shadow (256x256)
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 256;
  shadowCanvas.height = 256;
  const sCtx = shadowCanvas.getContext('2d')!;
  const grad = sCtx.createRadialGradient(128, 128, 12, 128, 128, 124);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
  grad.addColorStop(0.5, 'rgba(0, 0, 0, 0.32)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  sCtx.fillStyle = grad;
  sCtx.fillRect(0, 0, 256, 256);
  const contactShadow = new THREE.CanvasTexture(shadowCanvas);

  return {
    metalRoughness,
    metalBump,
    woodAlbedo,
    woodBump,
    polymerBump,
    bakeliteAlbedo,
    floorGrid,
    contactShadow,
    dispose: () => {
      metalRoughness.dispose();
      metalBump.dispose();
      woodAlbedo.dispose();
      woodBump.dispose();
      polymerBump.dispose();
      bakeliteAlbedo.dispose();
      floorGrid.dispose();
      contactShadow.dispose();
    },
  };
}
