import * as THREE from 'three';

export interface ProceduralTextureSet {
  // Albedo maps
  unionJackMap: THREE.CanvasTexture;
  ribKnitMap: THREE.CanvasTexture;
  ribKnitBump: THREE.CanvasTexture;
  phoenixHeadMap: THREE.CanvasTexture;
  phoenixHeadBump: THREE.CanvasTexture;
  plaidShirtMap: THREE.CanvasTexture;
  plaidShirtNormal: THREE.CanvasTexture;
  plaidShirtRoughness: THREE.CanvasTexture;
  fabricWeaveBump: THREE.CanvasTexture;
  navyRipstopMap: THREE.CanvasTexture;
  navyRipstopNormal: THREE.CanvasTexture;
  navyRipstopRoughness: THREE.CanvasTexture;
  corduraOliveMap: THREE.CanvasTexture;
  corduraOliveNormal: THREE.CanvasTexture;
  corduraOliveRoughness: THREE.CanvasTexture;
  tanKevlarMap: THREE.CanvasTexture;
  tanKevlarNormal: THREE.CanvasTexture;
  tanKevlarRoughness: THREE.CanvasTexture;
  brownCargoMap: THREE.CanvasTexture;
  brownCargoNormal: THREE.CanvasTexture;
  brownCargoRoughness: THREE.CanvasTexture;
  rubberGrainBump: THREE.CanvasTexture;
  rubberNormal: THREE.CanvasTexture;
  rubberRoughness: THREE.CanvasTexture;
  leatherNormal: THREE.CanvasTexture;
  leatherRoughness: THREE.CanvasTexture;
  bootLeatherMap: THREE.CanvasTexture;
  bootDirtRoughness: THREE.CanvasTexture;
  wornMetalMap: THREE.CanvasTexture;
  wornMetalNormal: THREE.CanvasTexture;
  wornMetalRoughness: THREE.CanvasTexture;
  wornMetalMetalness: THREE.CanvasTexture;
  filterBlueRingMap: THREE.CanvasTexture;
  sasHoodNormal: THREE.CanvasTexture;
  sasHoodRoughness: THREE.CanvasTexture;
  skinMap: THREE.CanvasTexture;
  skinNormal: THREE.CanvasTexture;
  eyeIrisMap: THREE.CanvasTexture;
  woodStockMap: THREE.CanvasTexture;
  woodStockNormal: THREE.CanvasTexture;
  contactShadowMap: THREE.CanvasTexture;
  studioFloorMap: THREE.CanvasTexture;
  studioFloorNormal: THREE.CanvasTexture;
  studioFloorRoughness: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function deterministicNoise(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/**
 * Fast tileable value noise grid for organic cloth folds, dirt grime, and wear masks.
 */
function buildTileableNoiseGrid(gridSize: number, seed: number): Float32Array {
  const rand = deterministicNoise(seed);
  const grid = new Float32Array(gridSize * gridSize);
  for (let i = 0; i < grid.length; i++) {
    grid[i] = rand();
  }
  return grid;
}

function sampleTileableNoise(grid: Float32Array, gridSize: number, u: number, v: number): number {
  const gx = ((u % 1) + 1) % 1 * gridSize;
  const gy = ((v % 1) + 1) % 1 * gridSize;
  const x0 = Math.floor(gx) % gridSize;
  const y0 = Math.floor(gy) % gridSize;
  const x1 = (x0 + 1) % gridSize;
  const y1 = (y0 + 1) % gridSize;
  const fx = gx - Math.floor(gx);
  const fy = gy - Math.floor(gy);
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const a = grid[y0 * gridSize + x0];
  const b = grid[y0 * gridSize + x1];
  const c = grid[y1 * gridSize + x0];
  const d = grid[y1 * gridSize + x1];
  return (a * (1 - sx) + b * sx) * (1 - sy) + (c * (1 - sx) + d * sx) * sy;
}

function fbmTileable(
  grids: Float32Array[],
  gridSizes: number[],
  u: number,
  v: number
): number {
  let val = 0;
  let amp = 0.55;
  let norm = 0;
  for (let i = 0; i < grids.length; i++) {
    val += amp * sampleTileableNoise(grids[i], gridSizes[i], u, v);
    norm += amp;
    amp *= 0.5;
  }
  return val / norm;
}

/**
 * Converts a scalar heightfield [0..1] into a tangent-space normal map canvas via Sobel gradients.
 */
function heightfieldToNormalCanvas(
  height: Float32Array,
  size: number,
  strength: number
): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(size, size);
  const img = ctx.createImageData(size, size);
  const data = img.data;

  const at = (x: number, y: number): number => {
    const wx = ((x % size) + size) % size;
    const wy = ((y % size) + size) % size;
    return height[wy * size + wx];
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const tl = at(x - 1, y - 1);
      const t = at(x, y - 1);
      const tr = at(x + 1, y - 1);
      const l = at(x - 1, y);
      const r = at(x + 1, y);
      const bl = at(x - 1, y + 1);
      const b = at(x, y + 1);
      const br = at(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const nz = 1.0;
      const invLen = 1.0 / Math.sqrt(dx * dx + dy * dy + nz * nz);

      const idx = (y * size + x) * 4;
      data[idx] = Math.round((-dx * invLen * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round((-dy * invLen * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round((nz * invLen * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

function scalarToGrayCanvas(values: Float32Array, size: number): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(size, size);
  const img = ctx.createImageData(size, size);
  const data = img.data;
  for (let i = 0; i < values.length; i++) {
    const v = Math.max(0, Math.min(255, Math.round(values[i] * 255)));
    const idx = i * 4;
    data[idx] = v;
    data[idx + 1] = v;
    data[idx + 2] = v;
    data[idx + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  const created: THREE.CanvasTexture[] = [];

  const reg = (
    canvas: HTMLCanvasElement,
    isColor: boolean,
    repeatX = 1,
    repeatY = 1
  ): THREE.CanvasTexture => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.anisotropy = maxAnisotropy;
    tex.needsUpdate = true;
    created.push(tex);
    return tex;
  };

  // Shared multi-octave tileable noise grids (fine-scale to avoid coarse blotching on uniforms)
  const g16A = buildTileableNoiseGrid(16, 23);
  const g32A = buildTileableNoiseGrid(32, 47);
  const g64A = buildTileableNoiseGrid(64, 79);
  const g128A = buildTileableNoiseGrid(128, 113);
  const noiseGrids = [g16A, g32A, g64A, g128A];
  const noiseSizes = [16, 32, 64, 128];

  // 1. Subdued Monochrome Woven Union Jack Patch (512x320)
  const [ujC, uj] = makeCanvas(512, 320);
  uj.fillStyle = '#29303b';
  uj.fillRect(0, 0, 512, 320);
  uj.strokeStyle = '#aeb5c0';
  uj.lineWidth = 48;
  uj.beginPath();
  uj.moveTo(0, 0);
  uj.lineTo(512, 320);
  uj.moveTo(512, 0);
  uj.lineTo(0, 320);
  uj.stroke();
  uj.strokeStyle = '#363e4b';
  uj.lineWidth = 20;
  uj.beginPath();
  uj.moveTo(0, 0);
  uj.lineTo(512, 320);
  uj.moveTo(512, 0);
  uj.lineTo(0, 320);
  uj.stroke();
  uj.fillStyle = '#b9c0ca';
  uj.fillRect(204, 0, 104, 320);
  uj.fillRect(0, 108, 512, 104);
  uj.fillStyle = '#2b323e';
  uj.fillRect(224, 0, 64, 320);
  uj.fillRect(0, 128, 512, 64);
  // Crisp embroidered twill threads & merrowed edge border
  const randUj = deterministicNoise(42);
  for (let y = 0; y < 320; y += 2) {
    uj.fillStyle = y % 4 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.09)';
    uj.fillRect(0, y, 512, 1);
  }
  for (let i = 0; i < 1800; i++) {
    uj.fillStyle = randUj() > 0.5 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.07)';
    uj.fillRect(randUj() * 512, randUj() * 320, 3, 2);
  }
  uj.strokeStyle = '#1b2028';
  uj.lineWidth = 18;
  uj.strokeRect(9, 9, 494, 302);
  uj.setLineDash([7, 5]);
  uj.strokeStyle = 'rgba(200,208,218,0.28)';
  uj.lineWidth = 3;
  uj.strokeRect(18, 18, 476, 284);
  uj.setLineDash([]);
  const unionJackMap = reg(ujC, true, 1, 1);

  // 2. Ribbed Olive-Charcoal Knit Balaclava (512x512)
  const [rkC, rk] = makeCanvas(512, 512);
  const [rkbC, rkb] = makeCanvas(512, 512);
  const randKnit = deterministicNoise(101);
  const numRibs = 48;
  const ribW = 512 / numRibs;
  for (let i = 0; i < numRibs; i++) {
    const x = i * ribW;
    const grad = rk.createLinearGradient(x, 0, x + ribW, 0);
    grad.addColorStop(0, '#1f1e17');
    grad.addColorStop(0.35, '#3b392b');
    grad.addColorStop(0.55, '#484534');
    grad.addColorStop(1, '#1f1e17');
    rk.fillStyle = grad;
    rk.fillRect(x, 0, ribW, 512);

    const bGrad = rkb.createLinearGradient(x, 0, x + ribW, 0);
    bGrad.addColorStop(0, '#1a1a1a');
    bGrad.addColorStop(0.5, '#efefef');
    bGrad.addColorStop(1, '#1a1a1a');
    rkb.fillStyle = bGrad;
    rkb.fillRect(x, 0, ribW, 512);
  }
  for (let y = 0; y < 512; y += 5) {
    for (let i = 0; i < numRibs; i++) {
      const n = (randKnit() - 0.5) * 20;
      rk.fillStyle = n > 0 ? 'rgba(255,255,240,0.055)' : 'rgba(0,0,0,0.09)';
      rk.fillRect(i * ribW + 1, y, ribW - 2, 2);
      rkb.fillStyle = y % 10 === 0 ? 'rgba(0,0,0,0.24)' : 'rgba(255,255,255,0.14)';
      rkb.fillRect(i * ribW, y, ribW, 2);
    }
  }
  const ribKnitMap = reg(rkC, true, 2, 2);
  const ribKnitBump = reg(rkbC, false, 2, 2);

  // 2b. Seamless UV-mapped 3-Hole Ribbed Balaclava + Face (1024x1024)
  const [phC, ph] = makeCanvas(1024, 1024);
  const [phbC, phb] = makeCanvas(1024, 1024);
  const phRibs = 96;
  const phRibW = 1024 / phRibs;
  const randPh = deterministicNoise(155);
  for (let i = 0; i < phRibs; i++) {
    const x = i * phRibW;
    const g = ph.createLinearGradient(x, 0, x + phRibW, 0);
    g.addColorStop(0, '#212018');
    g.addColorStop(0.35, '#3b392b');
    g.addColorStop(0.55, '#494635');
    g.addColorStop(1, '#212018');
    ph.fillStyle = g;
    ph.fillRect(x, 0, phRibW, 1024);

    const bg = phb.createLinearGradient(x, 0, x + phRibW, 0);
    bg.addColorStop(0, '#1e1e1e');
    bg.addColorStop(0.5, '#eaeaea');
    bg.addColorStop(1, '#1e1e1e');
    phb.fillStyle = bg;
    phb.fillRect(x, 0, phRibW, 1024);
  }
  for (let y = 0; y < 1024; y += 6) {
    for (let i = 0; i < phRibs; i++) {
      const n = randPh() - 0.5;
      ph.fillStyle = n > 0 ? 'rgba(255,255,240,0.045)' : 'rgba(0,0,0,0.09)';
      ph.fillRect(i * phRibW + 1, y, phRibW - 2, 3);
      phb.fillStyle = y % 12 === 0 ? 'rgba(0,0,0,0.22)' : 'rgba(255,255,255,0.12)';
      phb.fillRect(i * phRibW, y, phRibW, 3);
    }
  }

  const drawEyeCutout = (cx: number, cy: number) => {
    ph.save();
    ph.beginPath();
    ph.ellipse(cx, cy, 38, 21, 0, 0, Math.PI * 2);
    ph.fillStyle = '#b98366';
    ph.fill();
    ph.lineWidth = 10;
    ph.strokeStyle = '#25231a';
    ph.stroke();

    ph.clip();
    const ao = ph.createRadialGradient(cx, cy, 8, cx, cy, 40);
    ao.addColorStop(0, 'rgba(0,0,0,0)');
    ao.addColorStop(0.7, 'rgba(50,25,15,0.24)');
    ao.addColorStop(1, 'rgba(15,10,8,0.62)');
    ph.fillStyle = ao;
    ph.fillRect(cx - 42, cy - 26, 84, 52);

    ph.strokeStyle = '#231a13';
    ph.lineWidth = 5.5;
    ph.lineCap = 'round';
    ph.beginPath();
    ph.moveTo(cx - 25, cy - 13);
    ph.quadraticCurveTo(cx, cy - 19, cx + 25, cy - 12);
    ph.stroke();

    ph.beginPath();
    ph.ellipse(cx, cy + 2, 20, 10, 0, 0, Math.PI * 2);
    ph.fillStyle = '#e4dcd6';
    ph.fill();
    ph.lineWidth = 2.5;
    ph.strokeStyle = '#40261b';
    ph.stroke();

    const ir = ph.createRadialGradient(cx, cy + 2, 2, cx, cy + 2, 9);
    ir.addColorStop(0, '#18100a');
    ir.addColorStop(0.4, '#593d26');
    ir.addColorStop(0.85, '#352214');
    ir.addColorStop(1, '#1a110a');
    ph.fillStyle = ir;
    ph.beginPath();
    ph.arc(cx, cy + 2, 8.8, 0, Math.PI * 2);
    ph.fill();

    ph.fillStyle = '#090808';
    ph.beginPath();
    ph.arc(cx, cy + 2, 3.9, 0, Math.PI * 2);
    ph.fill();

    ph.fillStyle = 'rgba(255,255,255,0.88)';
    ph.beginPath();
    ph.arc(cx - 2.6, cy - 0.8, 1.7, 0, Math.PI * 2);
    ph.fill();
    ph.restore();

    phb.save();
    phb.beginPath();
    phb.ellipse(cx, cy, 35, 19, 0, 0, Math.PI * 2);
    phb.fillStyle = '#707070';
    phb.fill();
    phb.restore();
  };

  drawEyeCutout(256 - 50, 481);
  drawEyeCutout(256 + 50, 481);

  ph.save();
  ph.beginPath();
  ph.ellipse(256, 770, 45, 24, 0, 0, Math.PI * 2);
  ph.fillStyle = '#b47f63';
  ph.fill();
  ph.lineWidth = 11;
  ph.strokeStyle = '#25231a';
  ph.stroke();
  ph.clip();
  const mao = ph.createRadialGradient(256, 770, 8, 256, 770, 45);
  mao.addColorStop(0, 'rgba(0,0,0,0)');
  mao.addColorStop(0.75, 'rgba(40,20,14,0.28)');
  mao.addColorStop(1, 'rgba(12,8,6,0.62)');
  ph.fillStyle = mao;
  ph.fillRect(206, 742, 100, 56);

  ph.fillStyle = '#8b5147';
  ph.beginPath();
  ph.ellipse(256, 764, 26, 6.5, 0, 0, Math.PI * 2);
  ph.fill();
  ph.fillStyle = '#9d5f54';
  ph.beginPath();
  ph.ellipse(256, 775, 24, 7.5, 0, 0, Math.PI * 2);
  ph.fill();
  ph.strokeStyle = '#381c17';
  ph.lineWidth = 2.5;
  ph.beginPath();
  ph.moveTo(228, 770);
  ph.lineTo(284, 770);
  ph.stroke();
  ph.restore();

  phb.save();
  phb.beginPath();
  phb.ellipse(256, 770, 42, 21, 0, 0, Math.PI * 2);
  phb.fillStyle = '#707070';
  phb.fill();
  phb.restore();

  const phoenixHeadMap = reg(phC, true, 1, 1);
  const phoenixHeadBump = reg(phbC, false, 1, 1);

  // 3. Plaid Work Shirt (512x512 Albedo + Normal + Roughness)
  const pSize = 512;
  const [plC, pl] = makeCanvas(pSize, pSize);
  pl.fillStyle = '#9d8a80';
  pl.fillRect(0, 0, pSize, pSize);
  const plaidStripes = [
    { pos: 0, w: 64, color: 'rgba(116, 86, 80, 0.44)' },
    { pos: 64, w: 12, color: 'rgba(222, 208, 198, 0.36)' },
    { pos: 128, w: 96, color: 'rgba(84, 72, 74, 0.36)' },
    { pos: 256, w: 64, color: 'rgba(116, 86, 80, 0.44)' },
    { pos: 320, w: 12, color: 'rgba(222, 208, 198, 0.36)' },
    { pos: 384, w: 96, color: 'rgba(84, 72, 74, 0.36)' },
    { pos: 488, w: 8, color: 'rgba(62, 46, 48, 0.52)' },
  ];
  for (const s of plaidStripes) {
    pl.fillStyle = s.color;
    pl.fillRect(s.pos, 0, s.w, pSize);
    pl.fillRect(0, s.pos, pSize, s.w);
  }
  const plH = new Float32Array(pSize * pSize);
  const plR = new Float32Array(pSize * pSize);
  const plImg = pl.getImageData(0, 0, pSize, pSize);
  for (let y = 0; y < pSize; y++) {
    for (let x = 0; x < pSize; x++) {
      const u = x / pSize;
      const v = y / pSize;
      const twill = Math.sin(((x + y) * Math.PI) / 3) * 0.5 + 0.5;
      const crease = Math.sin(u * Math.PI * 6 + fbmTileable(noiseGrids, noiseSizes, u, v) * 4.5) * 0.5 + 0.5;
      const micro = sampleTileableNoise(g64A, 64, u * 4, v * 4);
      const h = twill * 0.38 + crease * 0.45 + micro * 0.17;
      plH[y * pSize + x] = h;
      plR[y * pSize + x] = 0.80 + (1 - crease) * 0.13 + (micro - 0.5) * 0.06;

      const idx = (y * pSize + x) * 4;
      const shade = 0.90 + (crease - 0.5) * 0.14 + (twill - 0.5) * 0.08;
      plImg.data[idx] = Math.max(0, Math.min(255, Math.round(plImg.data[idx] * shade)));
      plImg.data[idx + 1] = Math.max(0, Math.min(255, Math.round(plImg.data[idx + 1] * shade)));
      plImg.data[idx + 2] = Math.max(0, Math.min(255, Math.round(plImg.data[idx + 2] * shade)));
    }
  }
  pl.putImageData(plImg, 0, 0);
  const plaidShirtMap = reg(plC, true, 3, 3);
  const plaidShirtNormal = reg(heightfieldToNormalCanvas(plH, pSize, 1.9), false, 3, 3);
  const plaidShirtRoughness = reg(scalarToGrayCanvas(plR, pSize), false, 3, 3);

  // 4. Generic Woven Fabric Bump Map (256x256)
  const [fbC, fb] = makeCanvas(256, 256);
  fb.fillStyle = '#808080';
  fb.fillRect(0, 0, 256, 256);
  const randFab = deterministicNoise(202);
  for (let y = 0; y < 256; y += 2) {
    for (let x = 0; x < 256; x += 2) {
      const checker = ((x + y) / 2) % 2 === 0 ? 18 : -18;
      const v = Math.max(0, Math.min(255, Math.round(128 + checker + (randFab() - 0.5) * 24)));
      fb.fillStyle = `rgb(${v},${v},${v})`;
      fb.fillRect(x, y, 2, 2);
    }
  }
  const fabricWeaveBump = reg(fbC, false, 6, 6);

  // 5. AAA 1024x1024 Navy Ripstop Uniform (Albedo + Normal + Roughness with folds & seams)
  const texSize = 1024;
  const [nrC, nrCtx] = makeCanvas(texSize, texSize);
  const nrImg = nrCtx.createImageData(texSize, texSize);
  const nrH = new Float32Array(texSize * texSize);
  const nrR = new Float32Array(texSize * texSize);

  for (let y = 0; y < texSize; y++) {
    for (let x = 0; x < texSize; x++) {
      const u = x / texSize;
      const v = y / texSize;
      const warp = fbmTileable([g32A, g64A, g128A], [32, 64, 128], u, v);
      // Subtle organic cloth tension wrinkles without blotchy patches
      const foldA = Math.sin((u * 4 + v * 3 + warp * 0.65) * Math.PI * 2) * 0.5 + 0.5;
      const foldB = Math.sin((u * 7 - v * 5 + warp * 0.8) * Math.PI * 2) * 0.5 + 0.5;
      const folds = foldA * 0.58 + foldB * 0.42;

      // Crisp fine 16px ripstop cross-grid + 4px twill weave
      const gx = x % 16;
      const gy = y % 16;
      const isRipThread = gx < 2 || gy < 2 ? 1.0 : 0.0;
      const weave = ((Math.floor(x / 2) + Math.floor(y / 2)) % 2 === 0 ? 1 : -1) * 0.5 + 0.5;
      const micro = sampleTileableNoise(g128A, 128, u * 6, v * 6);

      // Subtle vertical double-needle seam stitching along u = 0.25 & u = 0.75
      const seamDist = Math.min(Math.abs(u - 0.25), Math.abs(u - 0.75));
      const isSeamGroove = seamDist < 0.003 ? 1.0 : 0.0;
      const isStitch =
        Math.abs(seamDist - 0.0055) < 0.0012 && (y % 10 < 6) ? 1.0 : 0.0;

      // Very subtle uniform dust patina
      const wear = Math.max(0, warp - 0.58) * 1.1;

      const h =
        folds * 0.26 +
        isRipThread * 0.24 +
        weave * 0.24 +
        micro * 0.16 -
        isSeamGroove * 0.26 +
        isStitch * 0.22;
      nrH[y * texSize + x] = h;

      // Preserved deep navy (#202938 -> rgb(32, 41, 56)) with clean ripstop micro-contrast
      const cavityAO = 0.90 + folds * 0.12 - isSeamGroove * 0.22;
      const dustShift = wear * 7;
      const stitchLight = isStitch * 18;
      const ripHighlight = isRipThread * 4.5 + (weave - 0.5) * 4;
      const rCol = Math.max(14, Math.min(255, Math.round((32 + ripHighlight + stitchLight + dustShift) * cavityAO)));
      const gCol = Math.max(18, Math.min(255, Math.round((41 + ripHighlight + stitchLight + dustShift) * cavityAO)));
      const bCol = Math.max(26, Math.min(255, Math.round((56 + ripHighlight + stitchLight + dustShift * 0.9) * cavityAO)));

      const idx = (y * texSize + x) * 4;
      nrImg.data[idx] = rCol;
      nrImg.data[idx + 1] = gCol;
      nrImg.data[idx + 2] = bCol;
      nrImg.data[idx + 3] = 255;

      // Roughness: recessed folds & seams rougher (0.94), raised ripstop threads slightly tighter (0.76)
      nrR[y * texSize + x] = Math.max(
        0.74,
        Math.min(0.95, 0.87 - isRipThread * 0.06 - wear * 0.04 + (1 - folds) * 0.04 + isSeamGroove * 0.05)
      );
    }
  }
  nrCtx.putImageData(nrImg, 0, 0);
  const navyRipstopMap = reg(nrC, true, 3, 3);
  const navyRipstopNormal = reg(heightfieldToNormalCanvas(nrH, texSize, 2.0), false, 3, 3);
  const navyRipstopRoughness = reg(scalarToGrayCanvas(nrR, texSize), false, 3, 3);

  // 6. AAA 1024x1024 1000D Cordura Olive Nylon (Albedo + Normal + Roughness with heavy weave & PALS stitch accents)
  const [coC, coCtx] = makeCanvas(texSize, texSize);
  const coImg = coCtx.createImageData(texSize, texSize);
  const coH = new Float32Array(texSize * texSize);
  const coR = new Float32Array(texSize * texSize);

  for (let y = 0; y < texSize; y++) {
    for (let x = 0; x < texSize; x++) {
      const u = x / texSize;
      const v = y / texSize;
      const n = fbmTileable(noiseGrids, noiseSizes, u, v);
      const micro = sampleTileableNoise(g128A, 128, u * 5, v * 5);

      // Coarse 1000D ballistic Cordura 2x2 basketweave
      const bx = Math.floor(x / 3) % 2;
      const by = Math.floor(y / 3) % 2;
      const basket =
        bx === by
          ? Math.sin(((x % 6) / 6) * Math.PI) * 0.75 + 0.25
          : Math.sin(((y % 6) / 6) * Math.PI) * 0.75 + 0.25;

      // Subtle fabric creases & edge wear
      const crease = Math.sin((u * 2 + v * 3 + n * 1.2) * Math.PI * 2) * 0.5 + 0.5;
      const stitchRow = (y % 128 < 5) && (x % 14 < 8) ? 1.0 : 0.0;
      const grime = Math.max(0, 0.52 - n) * 1.3;

      const h = basket * 0.45 + crease * 0.28 + micro * 0.20 + stitchRow * 0.22;
      coH[y * texSize + x] = h;

      // Preserved Cordura Olive-Drab (#474534 -> rgb(71, 69, 52))
      const ao = 0.82 + basket * 0.14 + crease * 0.10 - grime * 0.14;
      const frayed = Math.max(0, n - 0.62) * 16;
      const st = stitchRow * 14;
      const idx = (y * texSize + x) * 4;
      coImg.data[idx] = Math.max(20, Math.min(255, Math.round((71 + frayed + st) * ao)));
      coImg.data[idx + 1] = Math.max(20, Math.min(255, Math.round((69 + frayed + st) * ao)));
      coImg.data[idx + 2] = Math.max(15, Math.min(255, Math.round((52 + frayed * 0.8 + st * 0.7) * ao)));
      coImg.data[idx + 3] = 255;

      coR[y * texSize + x] = Math.max(
        0.74,
        Math.min(0.95, 0.86 - basket * 0.06 + grime * 0.07 + (1 - crease) * 0.04)
      );
    }
  }
  coCtx.putImageData(coImg, 0, 0);
  const corduraOliveMap = reg(coC, true, 3, 3);
  const corduraOliveNormal = reg(heightfieldToNormalCanvas(coH, texSize, 2.4), false, 3, 3);
  const corduraOliveRoughness = reg(scalarToGrayCanvas(coR, texSize), false, 3, 3);

  // 7. Tan Kevlar Vest (512x512 Albedo + Normal + Roughness)
  const kSize = 512;
  const [tkC, tkCtx] = makeCanvas(kSize, kSize);
  const tkImg = tkCtx.createImageData(kSize, kSize);
  const tkH = new Float32Array(kSize * kSize);
  const tkR = new Float32Array(kSize * kSize);
  for (let y = 0; y < kSize; y++) {
    for (let x = 0; x < kSize; x++) {
      const u = x / kSize;
      const v = y / kSize;
      const n = fbmTileable(noiseGrids, noiseSizes, u, v);
      const micro = sampleTileableNoise(g128A, 128, u * 4, v * 4);
      const bx = Math.floor(x / 3) % 2;
      const by = Math.floor(y / 3) % 2;
      const basket = bx === by ? 0.72 : 0.34;
      const quiltGroove = y % 128 < 4 ? 1.0 : 0.0;
      const quiltStitch = Math.abs((y % 128) - 6) < 2 && x % 12 < 7 ? 1.0 : 0.0;

      tkH[y * kSize + x] = basket * 0.42 + micro * 0.32 + n * 0.26 - quiltGroove * 0.35 + quiltStitch * 0.22;
      const ao = 0.86 + basket * 0.10 + (n - 0.5) * 0.14 - quiltGroove * 0.28;
      const idx = (y * kSize + x) * 4;
      tkImg.data[idx] = Math.max(30, Math.min(255, Math.round((156 + quiltStitch * 14) * ao)));
      tkImg.data[idx + 1] = Math.max(28, Math.min(255, Math.round((146 + quiltStitch * 14) * ao)));
      tkImg.data[idx + 2] = Math.max(24, Math.min(255, Math.round((125 + quiltStitch * 10) * ao)));
      tkImg.data[idx + 3] = 255;

      tkR[y * kSize + x] = Math.max(0.75, Math.min(0.95, 0.85 - basket * 0.05 + (1 - n) * 0.07));
    }
  }
  tkCtx.putImageData(tkImg, 0, 0);
  const tanKevlarMap = reg(tkC, true, 2, 2);
  const tanKevlarNormal = reg(heightfieldToNormalCanvas(tkH, kSize, 2.2), false, 2, 2);
  const tanKevlarRoughness = reg(scalarToGrayCanvas(tkR, kSize), false, 2, 2);

  // 8. Olive-Brown Cargo Pants (512x512 Albedo + Normal + Roughness)
  const [bcC, bcCtx] = makeCanvas(kSize, kSize);
  const bcImg = bcCtx.createImageData(kSize, kSize);
  const bcH = new Float32Array(kSize * kSize);
  const bcR = new Float32Array(kSize * kSize);
  for (let y = 0; y < kSize; y++) {
    for (let x = 0; x < kSize; x++) {
      const u = x / kSize;
      const v = y / kSize;
      const n = fbmTileable([g32A, g64A, g128A], [32, 64, 128], u, v);
      const twill = Math.sin(((x + y) * Math.PI) / 3.0) * 0.5 + 0.5;
      const fold = Math.sin((u * 4 - v * 3 + n * 0.65) * Math.PI * 2) * 0.5 + 0.5;
      const dust = Math.max(0, n - 0.60) * 1.0;
      bcH[y * kSize + x] = twill * 0.44 + fold * 0.34 + n * 0.22;
      const ao = 0.90 + fold * 0.11 + (twill - 0.5) * 0.06;
      const idx = (y * kSize + x) * 4;
      bcImg.data[idx] = Math.max(15, Math.min(255, Math.round((63 + dust * 16) * ao)));
      bcImg.data[idx + 1] = Math.max(14, Math.min(255, Math.round((54 + dust * 14) * ao)));
      bcImg.data[idx + 2] = Math.max(10, Math.min(255, Math.round((40 + dust * 10) * ao)));
      bcImg.data[idx + 3] = 255;
      bcR[y * kSize + x] = Math.max(0.78, Math.min(0.95, 0.87 + dust * 0.05 + (1 - fold) * 0.04));
    }
  }
  bcCtx.putImageData(bcImg, 0, 0);
  const brownCargoMap = reg(bcC, true, 3, 3);
  const brownCargoNormal = reg(heightfieldToNormalCanvas(bcH, kSize, 1.9), false, 3, 3);
  const brownCargoRoughness = reg(scalarToGrayCanvas(bcR, kSize), false, 3, 3);

  // 9. Vulcanized Gas Mask Rubber & Outsole PBR (512x512)
  const [rgC, rgCtx] = makeCanvas(kSize, kSize);
  const rgImg = rgCtx.createImageData(kSize, kSize);
  const rbH = new Float32Array(kSize * kSize);
  const rbR = new Float32Array(kSize * kSize);
  for (let y = 0; y < kSize; y++) {
    for (let x = 0; x < kSize; x++) {
      const u = x / kSize;
      const v = y / kSize;
      const macro = fbmTileable(noiseGrids, noiseSizes, u, v);
      const stipple = sampleTileableNoise(g128A, 128, u * 6, v * 6);
      const h = macro * 0.32 + stipple * 0.68;
      rbH[y * kSize + x] = h;
      const gVal = Math.round(100 + h * 56);
      const idx = (y * kSize + x) * 4;
      rgImg.data[idx] = gVal;
      rgImg.data[idx + 1] = gVal;
      rgImg.data[idx + 2] = gVal;
      rgImg.data[idx + 3] = 255;

      // Matte chlorobutyl rubber (0.50 on polished high spots, 0.74 in chalky micro-pores)
      rbR[y * kSize + x] = Math.max(0.46, Math.min(0.78, 0.56 + (1 - stipple) * 0.16 + (0.5 - macro) * 0.10));
    }
  }
  rgCtx.putImageData(rgImg, 0, 0);
  const rubberGrainBump = reg(rgC, false, 4, 4);
  const rubberNormal = reg(heightfieldToNormalCanvas(rbH, kSize, 1.7), false, 4, 4);
  const rubberRoughness = reg(scalarToGrayCanvas(rbR, kSize), false, 4, 4);

  // 10. Full-Grain Military Leather & Subtle Boot Patina (512x512)
  const [btC, btCtx] = makeCanvas(kSize, kSize);
  const btImg = btCtx.createImageData(kSize, kSize);
  const ltH = new Float32Array(kSize * kSize);
  const ltR = new Float32Array(kSize * kSize);
  const bdR = new Float32Array(kSize * kSize);
  for (let y = 0; y < kSize; y++) {
    for (let x = 0; x < kSize; x++) {
      const u = x / kSize;
      const v = y / kSize;
      const macro = fbmTileable([g32A, g64A], [32, 64], u, v);
      const grain = sampleTileableNoise(g128A, 128, u * 7, v * 7);
      // Soft smooth leather flex ripples + subtle fine pebble grain (no harsh cusps)
      const crease = Math.sin((v * 4 + u * 1.2 + macro * 0.6) * Math.PI * 2) * 0.5 + 0.5;
      const h = crease * 0.28 + grain * 0.44 + macro * 0.28;
      ltH[y * kSize + x] = h;

      // Very subtle dusty field patina without noisy white speckles
      const dirtMask = Math.max(0, macro - 0.58) * 1.1;
      const baseLeather = 34 + grain * 7;
      const idx = (y * kSize + x) * 4;
      btImg.data[idx] = Math.max(18, Math.min(255, Math.round(baseLeather + dirtMask * 26)));
      btImg.data[idx + 1] = Math.max(18, Math.min(255, Math.round(baseLeather + 2 + dirtMask * 24)));
      btImg.data[idx + 2] = Math.max(20, Math.min(255, Math.round(baseLeather + 4 + dirtMask * 18)));
      btImg.data[idx + 3] = 255;

      // Gloves: satin oiled leather (0.42..0.64); Boots: satin leather + soft matte patina (0.48..0.86)
      ltR[y * kSize + x] = Math.max(0.42, Math.min(0.66, 0.48 + (1 - crease) * 0.10 + (0.5 - grain) * 0.08));
      bdR[y * kSize + x] = Math.max(0.46, Math.min(0.88, 0.52 + dirtMask * 0.28 + (1 - crease) * 0.08));
    }
  }
  btCtx.putImageData(btImg, 0, 0);
  const leatherNormal = reg(heightfieldToNormalCanvas(ltH, kSize, 0.85), false, 3, 3);
  const leatherRoughness = reg(scalarToGrayCanvas(ltR, kSize), false, 3, 3);
  const bootLeatherMap = reg(btC, true, 2, 2);
  const bootDirtRoughness = reg(scalarToGrayCanvas(bdR, kSize), false, 2, 2);

  // 11. Worn & Scratched Gunmetal / Tactical Hardware PBR (512x512)
  const [wmC, wmCtx] = makeCanvas(kSize, kSize);
  const wmImg = wmCtx.createImageData(kSize, kSize);
  const wmH = new Float32Array(kSize * kSize);
  const wmR = new Float32Array(kSize * kSize);
  const wmM = new Float32Array(kSize * kSize);
  // Pre-build deterministic micro-scratches
  const scratchMask = new Float32Array(kSize * kSize);
  const randSc = deterministicNoise(617);
  for (let i = 0; i < 240; i++) {
    let sx = randSc() * kSize;
    let sy = randSc() * kSize;
    const ang = (randSc() - 0.5) * 1.4;
    const len = 14 + randSc() * 54;
    const strength = 0.35 + randSc() * 0.65;
    for (let step = 0; step < len; step++) {
      const ix = ((Math.round(sx) % kSize) + kSize) % kSize;
      const iy = ((Math.round(sy) % kSize) + kSize) % kSize;
      scratchMask[iy * kSize + ix] = Math.max(scratchMask[iy * kSize + ix], strength);
      sx += Math.cos(ang);
      sy += Math.sin(ang);
    }
  }
  for (let y = 0; y < kSize; y++) {
    for (let x = 0; x < kSize; x++) {
      const u = x / kSize;
      const v = y / kSize;
      const brushed = sampleTileableNoise(g128A, 128, u * 1.5, v * 12);
      const grime = fbmTileable(noiseGrids, noiseSizes, u, v);
      const scratch = scratchMask[y * kSize + x];

      wmH[y * kSize + x] = brushed * 0.5 + grime * 0.3 - scratch * 0.45;
      // Dark phosphated steel (#2b2f36) brightened cleanly along micro-scratches
      const wear = scratch * 0.55 + Math.max(0, grime - 0.65) * 0.45;
      const tone = 43 + wear * 58 + (brushed - 0.5) * 8;
      const idx = (y * kSize + x) * 4;
      wmImg.data[idx] = Math.max(24, Math.min(180, Math.round(tone)));
      wmImg.data[idx + 1] = Math.max(26, Math.min(185, Math.round(tone + 3)));
      wmImg.data[idx + 2] = Math.max(30, Math.min(195, Math.round(tone + 8)));
      wmImg.data[idx + 3] = 255;

      wmR[y * kSize + x] = Math.max(0.20, Math.min(0.62, 0.40 - scratch * 0.16 + (0.55 - grime) * 0.14));
      wmM[y * kSize + x] = Math.max(0.72, Math.min(0.98, 0.84 + scratch * 0.14));
    }
  }
  wmCtx.putImageData(wmImg, 0, 0);
  const wornMetalMap = reg(wmC, true, 2, 2);
  const wornMetalNormal = reg(heightfieldToNormalCanvas(wmH, kSize, 1.4), false, 2, 2);
  const wornMetalRoughness = reg(scalarToGrayCanvas(wmR, kSize), false, 2, 2);
  const wornMetalMetalness = reg(scalarToGrayCanvas(wmM, kSize), false, 2, 2);

  // 11b. Scratched Anodized Blue Filter Collar Map (256x128)
  const [fbRingC, fbRing] = makeCanvas(256, 128);
  fbRing.fillStyle = '#2d6fa8';
  fbRing.fillRect(0, 0, 256, 128);
  const randBr = deterministicNoise(777);
  for (let i = 0; i < 65; i++) {
    fbRing.strokeStyle = randBr() > 0.35 ? 'rgba(175, 192, 210, 0.48)' : 'rgba(20, 32, 48, 0.42)';
    fbRing.lineWidth = 1 + randBr() * 1.4;
    const x1 = randBr() * 256;
    const y1 = randBr() * 128;
    fbRing.beginPath();
    fbRing.moveTo(x1, y1);
    fbRing.lineTo(x1 + (randBr() - 0.5) * 44, y1 + (randBr() - 0.5) * 18);
    fbRing.stroke();
  }
  const filterBlueRingMap = reg(fbRingC, true, 1, 1);

  // 12. SAS Tactical Interlock Jersey Hood Normal & Roughness (512x512, isotropic micro-weave)
  const hdH = new Float32Array(kSize * kSize);
  const hdR = new Float32Array(kSize * kSize);
  for (let y = 0; y < kSize; y++) {
    for (let x = 0; x < kSize; x++) {
      const u = x / kSize;
      const v = y / kSize;
      const micro = sampleTileableNoise(g128A, 128, u * 6, v * 6);
      const twill = ((Math.floor(x / 2) + Math.floor(y / 2)) % 2 === 0 ? 1 : 0) * 0.35;
      const fold = fbmTileable([g32A, g64A], [32, 64], u, v);
      hdH[y * kSize + x] = twill + micro * 0.42 + fold * 0.23;
      hdR[y * kSize + x] = Math.max(0.84, Math.min(0.96, 0.90 - twill * 0.08));
    }
  }
  const sasHoodNormal = reg(heightfieldToNormalCanvas(hdH, kSize, 1.3), false, 3, 3);
  const sasHoodRoughness = reg(scalarToGrayCanvas(hdR, kSize), false, 3, 3);

  // 13. Skin Micro-Texture & Pore Normal (256x256)
  const [skC, sk] = makeCanvas(256, 256);
  sk.fillStyle = '#c58f70';
  sk.fillRect(0, 0, 256, 256);
  const randSk = deterministicNoise(808);
  for (let i = 0; i < 2400; i++) {
    const x = randSk() * 256;
    const y = randSk() * 256;
    sk.fillStyle = randSk() > 0.5 ? 'rgba(235,180,150,0.08)' : 'rgba(120,65,45,0.07)';
    sk.fillRect(x, y, 3, 2);
  }
  const skinH = new Float32Array(256 * 256);
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 256; x++) {
      skinH[y * 256 + x] = sampleTileableNoise(g128A, 128, (x / 256) * 3, (y / 256) * 3);
    }
  }
  const skinMap = reg(skC, true, 2, 2);
  const skinNormal = reg(heightfieldToNormalCanvas(skinH, 256, 1.1), false, 2, 2);

  // 14. Realistic Eye Texture (128x128)
  const [eyC, ey] = makeCanvas(128, 128);
  ey.fillStyle = '#e8e2dc';
  ey.fillRect(0, 0, 128, 128);
  ey.strokeStyle = 'rgba(180, 90, 90, 0.25)';
  ey.lineWidth = 1;
  ey.beginPath();
  ey.moveTo(8, 54);
  ey.lineTo(36, 60);
  ey.moveTo(120, 68);
  ey.lineTo(94, 64);
  ey.stroke();
  const irisGrad = ey.createRadialGradient(64, 64, 6, 64, 64, 24);
  irisGrad.addColorStop(0, '#2a1c12');
  irisGrad.addColorStop(0.45, '#593e28');
  irisGrad.addColorStop(0.85, '#3b2819');
  irisGrad.addColorStop(1, '#1c120b');
  ey.fillStyle = irisGrad;
  ey.beginPath();
  ey.arc(64, 64, 24, 0, Math.PI * 2);
  ey.fill();
  ey.fillStyle = '#0a0909';
  ey.beginPath();
  ey.arc(64, 64, 10, 0, Math.PI * 2);
  ey.fill();
  ey.fillStyle = 'rgba(255,255,255,0.85)';
  ey.beginPath();
  ey.arc(57, 57, 3.2, 0, Math.PI * 2);
  ey.fill();
  const eyeIrisMap = reg(eyC, true, 1, 1);

  // 15. AK-47 Laminated Wood Stock (256x256 Albedo + Normal)
  const [wdC, wd] = makeCanvas(256, 256);
  const wdH = new Float32Array(256 * 256);
  for (let y = 0; y < 256; y += 2) {
    const shade = Math.sin(y * 0.14) * 16 + Math.cos(y * 0.05) * 10;
    const r = Math.max(40, Math.min(160, Math.round(108 + shade)));
    const g = Math.max(20, Math.min(110, Math.round(60 + shade * 0.6)));
    const b = Math.max(10, Math.min(80, Math.round(34 + shade * 0.35)));
    wd.fillStyle = `rgb(${r},${g},${b})`;
    wd.fillRect(0, y, 256, 2);
    for (let x = 0; x < 256; x++) {
      const grain = (shade + 26) / 52;
      wdH[y * 256 + x] = grain;
      if (y + 1 < 256) wdH[(y + 1) * 256 + x] = grain;
    }
  }
  const woodStockMap = reg(wdC, true, 1, 1);
  const woodStockNormal = reg(heightfieldToNormalCanvas(wdH, 256, 1.3), false, 1, 1);

  // 16. Soft Radial Contact Shadow (256x256)
  const [csC, cs] = makeCanvas(256, 256);
  const csGrad = cs.createRadialGradient(128, 128, 12, 128, 128, 124);
  csGrad.addColorStop(0, 'rgba(0,0,0,0.72)');
  csGrad.addColorStop(0.45, 'rgba(0,0,0,0.36)');
  csGrad.addColorStop(0.8, 'rgba(0,0,0,0.08)');
  csGrad.addColorStop(1, 'rgba(0,0,0,0)');
  cs.fillStyle = csGrad;
  cs.fillRect(0, 0, 256, 256);
  const contactShadowMap = reg(csC, true, 1, 1);
  contactShadowMap.wrapS = THREE.ClampToEdgeWrapping;
  contactShadowMap.wrapT = THREE.ClampToEdgeWrapping;

  // 17. Studio Architectural Concrete Floor (512x512 Albedo + Normal + Roughness)
  const [flC, fl] = makeCanvas(kSize, kSize);
  const flImg = fl.createImageData(kSize, kSize);
  const flH = new Float32Array(kSize * kSize);
  const flR = new Float32Array(kSize * kSize);
  for (let y = 0; y < kSize; y++) {
    for (let x = 0; x < kSize; x++) {
      const u = x / kSize;
      const v = y / kSize;
      const n = fbmTileable(noiseGrids, noiseSizes, u * 2, v * 2);
      const grain = sampleTileableNoise(g128A, 128, u * 4, v * 4);
      const isSeam = x < 2 || y < 2 ? 1 : 0;
      flH[y * kSize + x] = n * 0.6 + grain * 0.4 - isSeam * 0.45;
      const vCol = isSeam ? 175 : Math.round(218 + (n - 0.5) * 32 + (grain - 0.5) * 14);
      const idx = (y * kSize + x) * 4;
      flImg.data[idx] = vCol;
      flImg.data[idx + 1] = vCol;
      flImg.data[idx + 2] = vCol;
      flImg.data[idx + 3] = 255;
      flR[y * kSize + x] = Math.max(0.72, Math.min(0.95, 0.86 - (n - 0.5) * 0.14));
    }
  }
  fl.putImageData(flImg, 0, 0);
  const studioFloorMap = reg(flC, true, 8, 8);
  const studioFloorNormal = reg(heightfieldToNormalCanvas(flH, kSize, 1.3), false, 8, 8);
  const studioFloorRoughness = reg(scalarToGrayCanvas(flR, kSize), false, 8, 8);

  return {
    unionJackMap,
    ribKnitMap,
    ribKnitBump,
    phoenixHeadMap,
    phoenixHeadBump,
    plaidShirtMap,
    plaidShirtNormal,
    plaidShirtRoughness,
    fabricWeaveBump,
    navyRipstopMap,
    navyRipstopNormal,
    navyRipstopRoughness,
    corduraOliveMap,
    corduraOliveNormal,
    corduraOliveRoughness,
    tanKevlarMap,
    tanKevlarNormal,
    tanKevlarRoughness,
    brownCargoMap,
    brownCargoNormal,
    brownCargoRoughness,
    rubberGrainBump,
    rubberNormal,
    rubberRoughness,
    leatherNormal,
    leatherRoughness,
    bootLeatherMap,
    bootDirtRoughness,
    wornMetalMap,
    wornMetalNormal,
    wornMetalRoughness,
    wornMetalMetalness,
    filterBlueRingMap,
    sasHoodNormal,
    sasHoodRoughness,
    skinMap,
    skinNormal,
    eyeIrisMap,
    woodStockMap,
    woodStockNormal,
    contactShadowMap,
    studioFloorMap,
    studioFloorNormal,
    studioFloorRoughness,
    dispose: () => {
      created.forEach((t) => t.dispose());
    },
  };
}
