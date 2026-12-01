import * as THREE from 'three';

export interface ProceduralTextures {
  brushedMetalBump: THREE.CanvasTexture;
  woodAlbedo: THREE.CanvasTexture;
  woodBump: THREE.CanvasTexture;
  medCrossDecal: THREE.CanvasTexture;
  largeMedCrossDecal: THREE.CanvasTexture;
  jerrycanDecal: THREE.CanvasTexture;
  floorAlbedo: THREE.CanvasTexture;
  floorRoughness: THREE.CanvasTexture;
  radialShadow: THREE.CanvasTexture;
  smokePuff: THREE.CanvasTexture;
  flareGlow: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('2D canvas context unavailable');
  }
  return [canvas, ctx];
}

function configureTexture(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  isColor: boolean,
  repeat = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = anisotropy;
  if (repeat > 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat, repeat);
  }
  tex.needsUpdate = true;
  return tex;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextures {
  const anisotropy = Math.max(1, Math.min(maxAnisotropy, 8));

  // 1. Brushed metal micro-streak bump map
  const [metalCanvas, metalCtx] = makeCanvas(256, 256);
  metalCtx.fillStyle = '#808080';
  metalCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 900; i++) {
    const y = (i * 19) % 256;
    const x = (i * 47) % 256;
    const len = 24 + (i % 64);
    const shade = 105 + ((i * 29) % 52);
    metalCtx.fillStyle = `rgb(${shade},${shade},${shade})`;
    metalCtx.fillRect(x, y, len, 1);
  }
  const brushedMetalBump = configureTexture(metalCanvas, anisotropy, false, 2);

  // 2. Wood laminate albedo & bump (for RPG heat shield & grips)
  const [woodCanvas, woodCtx] = makeCanvas(256, 256);
  woodCtx.fillStyle = '#6e3b1e';
  woodCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y++) {
    const wave = Math.sin(y * 0.14) * 14 + Math.cos(y * 0.37) * 6;
    const r = Math.min(255, Math.max(0, Math.round(112 + wave)));
    const g = Math.min(255, Math.max(0, Math.round(58 + wave * 0.55)));
    const b = Math.min(255, Math.max(0, Math.round(28 + wave * 0.3)));
    woodCtx.fillStyle = `rgb(${r},${g},${b})`;
    woodCtx.fillRect(0, y, 256, 1);
  }
  for (let i = 0; i < 40; i++) {
    const y = (i * 13 + 7) % 256;
    woodCtx.fillStyle = 'rgba(42, 18, 6, 0.25)';
    woodCtx.fillRect(0, y, 256, 2);
  }
  const woodAlbedo = configureTexture(woodCanvas, anisotropy, true, 1);

  const [woodBumpCanvas, woodBumpCtx] = makeCanvas(256, 256);
  for (let y = 0; y < 256; y++) {
    const g = Math.round(128 + Math.sin(y * 0.18) * 45 + Math.cos(y * 0.45) * 20);
    woodBumpCtx.fillStyle = `rgb(${g},${g},${g})`;
    woodBumpCtx.fillRect(0, y, 256, 1);
  }
  const woodBump = configureTexture(woodBumpCanvas, anisotropy, false, 1);

  // 3. Field Medkit crisp cross emblem
  const [medCanvas, medCtx] = makeCanvas(512, 512);
  medCtx.fillStyle = '#f3f5f7';
  medCtx.fillRect(0, 0, 512, 512);
  // Subtle rounded border inside
  medCtx.strokeStyle = '#cbd5e1';
  medCtx.lineWidth = 14;
  medCtx.strokeRect(20, 20, 472, 472);
  // Red medical cross
  medCtx.fillStyle = '#dc2626';
  medCtx.fillRect(210, 96, 92, 320);
  medCtx.fillRect(96, 210, 320, 92);
  const medCrossDecal = configureTexture(medCanvas, anisotropy, true);

  // 4. Large Trauma Medkit emblem plate
  const [lMedCanvas, lMedCtx] = makeCanvas(512, 256);
  lMedCtx.fillStyle = '#f8fafc';
  lMedCtx.fillRect(0, 0, 512, 256);
  lMedCtx.fillStyle = '#b91c1c';
  lMedCtx.fillRect(0, 0, 512, 26);
  lMedCtx.fillRect(0, 230, 512, 26);
  // Left cross
  lMedCtx.fillStyle = '#dc2626';
  lMedCtx.fillRect(76, 54, 40, 148);
  lMedCtx.fillRect(22, 108, 148, 40);
  // Clean bold label
  lMedCtx.fillStyle = '#0f172a';
  lMedCtx.font = 'bold 44px sans-serif';
  lMedCtx.fillText('МЕДБЛОК', 202, 118);
  lMedCtx.fillStyle = '#475569';
  lMedCtx.font = 'bold 26px monospace';
  lMedCtx.fillText('TRAUMA KIT · 02', 204, 166);
  const largeMedCrossDecal = configureTexture(lMedCanvas, anisotropy, true);

  // 5. Jerrycan fuel stencil label
  const [fuelCanvas, fuelCtx] = makeCanvas(512, 256);
  fuelCtx.fillStyle = '#b91c1c';
  fuelCtx.fillRect(0, 0, 512, 256);
  fuelCtx.strokeStyle = '#fbbf24';
  fuelCtx.lineWidth = 8;
  fuelCtx.strokeRect(18, 18, 476, 220);
  // Hazard stripe band
  fuelCtx.fillStyle = '#fbbf24';
  fuelCtx.fillRect(34, 34, 444, 42);
  fuelCtx.fillStyle = '#111827';
  fuelCtx.font = 'bold 28px sans-serif';
  fuelCtx.textAlign = 'center';
  fuelCtx.fillText('ОГНЕОПАСНО · БЕНЗИН', 256, 65);
  fuelCtx.fillStyle = '#fef3c7';
  fuelCtx.font = 'bold 74px monospace';
  fuelCtx.fillText('АИ-95', 256, 158);
  fuelCtx.fillStyle = '#fde68a';
  fuelCtx.font = 'bold 24px monospace';
  fuelCtx.fillText('20 L · UN 1203', 256, 206);
  const jerrycanDecal = configureTexture(fuelCanvas, anisotropy, true);

  // 6. Workshop concrete/grid floor albedo & roughness
  const [floorCanvas, floorCtx] = makeCanvas(512, 512);
  floorCtx.fillStyle = '#1b2028';
  floorCtx.fillRect(0, 0, 512, 512);
  // Subtle concrete speckle
  for (let i = 0; i < 4500; i++) {
    const x = (i * 73) % 512;
    const y = (i * 137) % 512;
    const v = 22 + (i % 16);
    floorCtx.fillStyle = `rgb(${v},${v + 4},${v + 10})`;
    floorCtx.fillRect(x, y, 2, 2);
  }
  // Subtle architectural tile seams
  floorCtx.strokeStyle = '#28303c';
  floorCtx.lineWidth = 2;
  floorCtx.strokeRect(1, 1, 510, 510);
  floorCtx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
  floorCtx.lineWidth = 1;
  floorCtx.beginPath();
  floorCtx.moveTo(256, 0);
  floorCtx.lineTo(256, 512);
  floorCtx.moveTo(0, 256);
  floorCtx.lineTo(512, 256);
  floorCtx.stroke();
  const floorAlbedo = configureTexture(floorCanvas, anisotropy, true, 14);

  const [floorRoughCanvas, floorRoughCtx] = makeCanvas(512, 512);
  floorRoughCtx.fillStyle = '#c8c8c8';
  floorRoughCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 2000; i++) {
    const x = (i * 97) % 512;
    const y = (i * 53) % 512;
    const g = 175 + (i % 55);
    floorRoughCtx.fillStyle = `rgb(${g},${g},${g})`;
    floorRoughCtx.fillRect(x, y, 4, 4);
  }
  const floorRoughness = configureTexture(floorRoughCanvas, anisotropy, false, 14);

  // 7. Soft radial contact shadow
  const [shadowCanvas, shadowCtx] = makeCanvas(256, 256);
  const sGrad = shadowCtx.createRadialGradient(128, 128, 16, 128, 128, 124);
  sGrad.addColorStop(0, 'rgba(0, 0, 0, 0.85)');
  sGrad.addColorStop(0.55, 'rgba(0, 0, 0, 0.4)');
  sGrad.addColorStop(1, 'rgba(0, 0, 0, 0.0)');
  shadowCtx.fillStyle = sGrad;
  shadowCtx.fillRect(0, 0, 256, 256);
  const radialShadow = configureTexture(shadowCanvas, anisotropy, true);

  // 8. Soft smoke puff sprite
  const [smokeCanvas, smokeCtx] = makeCanvas(128, 128);
  const smGrad = smokeCtx.createRadialGradient(64, 64, 6, 64, 64, 60);
  smGrad.addColorStop(0, 'rgba(235, 238, 242, 0.85)');
  smGrad.addColorStop(0.45, 'rgba(180, 186, 195, 0.45)');
  smGrad.addColorStop(1, 'rgba(140, 145, 155, 0.0)');
  smokeCtx.fillStyle = smGrad;
  smokeCtx.fillRect(0, 0, 128, 128);
  const smokePuff = configureTexture(smokeCanvas, 1, true);

  // 9. Additive flare glow sprite
  const [flareCanvas, flareCtx] = makeCanvas(128, 128);
  const flGrad = flareCtx.createRadialGradient(64, 64, 2, 64, 64, 62);
  flGrad.addColorStop(0, 'rgba(255, 255, 240, 1.0)');
  flGrad.addColorStop(0.25, 'rgba(255, 196, 80, 0.85)');
  flGrad.addColorStop(0.6, 'rgba(255, 95, 20, 0.35)');
  flGrad.addColorStop(1, 'rgba(255, 60, 0, 0.0)');
  flareCtx.fillStyle = flGrad;
  flareCtx.fillRect(0, 0, 128, 128);
  const flareGlow = configureTexture(flareCanvas, 1, true);

  return {
    brushedMetalBump,
    woodAlbedo,
    woodBump,
    medCrossDecal,
    largeMedCrossDecal,
    jerrycanDecal,
    floorAlbedo,
    floorRoughness,
    radialShadow,
    smokePuff,
    flareGlow,
    dispose: () => {
      brushedMetalBump.dispose();
      woodAlbedo.dispose();
      woodBump.dispose();
      medCrossDecal.dispose();
      largeMedCrossDecal.dispose();
      jerrycanDecal.dispose();
      floorAlbedo.dispose();
      floorRoughness.dispose();
      radialShadow.dispose();
      smokePuff.dispose();
      flareGlow.dispose();
    },
  };
}
