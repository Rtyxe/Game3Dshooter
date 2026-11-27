import * as THREE from 'three';
import { getQualityPreset } from '../core/quality.js';

/**
 * High-Contrast Procedural PBR Texture Library (src/map/textures.js)
 * Rebuilt from scratch for crisp Dust-2 desert architecture:
 * - High-contrast mortar (#5C4326 / #6E4E2A) vs sunlit highlights (#E3C591)
 * - +/-12% per-block stone variation, plaster peel exposing clay brick, drip stains & hairline cracks
 * - Crisp longitudinal plank wood & peeled paint textures (zero horizontal fuzzy noise)
 * - Deterministic seeded generators, safe maxTextureSize clamping, 100% zero external assets
 */

export const DUST_COLORS = {
  sandstone: ['#D4B483', '#C9A56B', '#B98F58'],
  highlight: '#E3C591',
  mortar: '#5C4326',
  mortarWarm: '#6E4E2A',
  darkJamb: '#6D5438',
  teal: '#2F7F73',
  blue: '#2E5E80',
  oliveShutter: '#3E6B4A',
  wood: '#6A4526',
  rust: '#8B4A2B',
  iron: '#202224',
  ground: '#C2A06C',
  asphalt: '#46423D',
  terracotta: '#A95E3B',
};

export function seededRand(seed) {
  let s = Math.abs(Math.floor(seed)) % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function hash2D(ix, iy, seed) {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) | 0;
  n = Math.imul(n, 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function valueNoise2D(x, y, seed) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);
  const a = hash2D(ix, iy, seed);
  const b = hash2D(ix + 1, iy, seed);
  const c = hash2D(ix, iy + 1, seed);
  const d = hash2D(ix + 1, iy + 1, seed);
  return a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + d * u * v;
}

function fbm2D(x, y, seed, octaves = 4) {
  let val = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    val += valueNoise2D(x * freq, y * freq, seed + i * 31) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.02;
  }
  return val / norm;
}

function makeCanvas(w, h) {
  const canvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  if (!canvas) return [null, null];
  canvas.width = w;
  canvas.height = h;
  return [canvas, canvas.getContext('2d')];
}

function hexToRgb(hex) {
  const c = new THREE.Color(hex);
  return [Math.round(c.r * 255), Math.round(c.g * 255), Math.round(c.b * 255)];
}

function clampByte(v) {
  return Math.max(0, Math.min(255, Math.round(v)));
}

export function heightCanvasToNormalMap(heightCanvas, strength = 2.5, maxAniso = 4) {
  if (!heightCanvas) return null;
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const hCtx = heightCanvas.getContext('2d');
  if (!hCtx) return null;
  const src = hCtx.getImageData(0, 0, w, h).data;

  const [nCanvas, nCtx] = makeCanvas(w, h);
  if (!nCanvas || !nCtx) return null;
  const dst = nCtx.createImageData(w, h);
  const out = dst.data;

  const sampleH = (x, y) => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    return src[(wy * w + wx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const l = sampleH(x - 1, y);
      const r = sampleH(x + 1, y);
      const u = sampleH(x, y - 1);
      const d = sampleH(x, y + 1);
      const dx = (l - r) * strength;
      const dy = (u - d) * strength;
      const dz = 1.0;
      const len = Math.hypot(dx, dy, dz) || 1;
      const idx = (y * w + x) * 4;
      out[idx] = clampByte(((dx / len) * 0.5 + 0.5) * 255);
      out[idx + 1] = clampByte(((dy / len) * 0.5 + 0.5) * 255);
      out[idx + 2] = clampByte(((dz / len) * 0.5 + 0.5) * 255);
      out[idx + 3] = 255;
    }
  }
  nCtx.putImageData(dst, 0, 0);

  const tex = new THREE.CanvasTexture(nCanvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAniso;
  return tex;
}

function makeRepeatTexture(canvas, isColor, maxAniso) {
  if (!canvas) return null;
  const tex = new THREE.CanvasTexture(canvas);
  if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAniso;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  return tex;
}

/**
 * High-frequency micro-grain detail overlay for close inspection (512x512).
 */
function createDetailMicroTexture(size = 512, seed = 409, maxAniso = 4) {
  const [canvas, ctx] = makeCanvas(size, size);
  const [hCanvas, hCtx] = makeCanvas(size, size);
  if (!canvas || !ctx || !hCanvas || !hCtx) return null;

  const img = ctx.createImageData(size, size);
  const hImg = hCtx.createImageData(size, size);
  const d = img.data;
  const hd = hImg.data;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const fine = fbm2D(x * 0.24, y * 0.24, seed, 3);
      const grit = hash2D(x, y, seed + 91);
      const val = clampByte(120 + (fine - 0.5) * 84 + (grit - 0.5) * 34);
      const i = (y * size + x) * 4;
      d[i] = val;
      d[i + 1] = val;
      d[i + 2] = val;
      d[i + 3] = 255;

      const hv = clampByte(128 + (fine - 0.5) * 115 + (grit - 0.5) * 40);
      hd[i] = hv;
      hd[i + 1] = hv;
      hd[i + 2] = hv;
      hd[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  hCtx.putImageData(hImg, 0, 0);

  return {
    detailMap: makeRepeatTexture(canvas, false, maxAniso),
    detailNormal: heightCanvasToNormalMap(hCanvas, 1.8, maxAniso),
  };
}

/**
 * Rebuilt Crisp Dust-2 Masonry PBR Set:
 * - Stone blocks & brick courses with +/-12% per-block variation
 * - Deep dark shadowed mortar (#5C4326 / #6E4E2A)
 * - Bright sunlit upper bevels (#E3C591) & crisp chipped plaster exposing terracotta brick
 * - Vertical drip streaks, ground splash grime & hairline cracks
 */
export function createMasonryTextureSet(opts = {}) {
  const {
    baseHex = '#D4B483',
    brickHex = '#9B5638',
    mortarHex = '#5C4326',
    seed = 101,
    size = 512,
    maxAniso = 4,
    peelAmount = 0.24,
    sootAmount = 0.08,
    dripAmount = 0.28,
    brickRows = 12,
    brickCols = 6,
    zoneStyle = 'mid',
  } = opts;

  const [aCanvas, aCtx] = makeCanvas(size, size);
  const [hCanvas, hCtx] = makeCanvas(size, size);
  const [rCanvas, rCtx] = makeCanvas(size, size);
  const [aoCanvas, aoCtx] = makeCanvas(size, size);
  if (!aCanvas || !aCtx || !hCanvas || !hCtx || !rCanvas || !rCtx || !aoCanvas || !aoCtx) {
    return null;
  }

  const rand = seededRand(seed);
  const [br, bg, bb] = hexToRgb(baseHex);
  const [kr, kg, kb] = hexToRgb(brickHex);
  const [mr, mg, mb] = hexToRgb(mortarHex);
  const [hr, hg, hb] = hexToRgb(DUST_COLORS.highlight);

  // 1. Base plaster & stone coat with subtle mottled mineral noise
  const aImg = aCtx.createImageData(size, size);
  const hImg = hCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);
  const aoImg = aoCtx.createImageData(size, size);

  const cellH = size / brickRows;
  const cellW = size / brickCols;
  const mortarPx = Math.max(1, Math.round(size * 0.0038));

  // Precompute per-block random offsets (+/-12% tone variation + warm/cool shift)
  const blockTone = [];
  for (let r = 0; r < brickRows; r++) {
    const rowArr = [];
    for (let c = 0; c < brickCols + 1; c++) {
      rowArr.push({
        lum: 0.88 + rand() * 0.24, // +/-12%
        warm: (rand() - 0.5) * 14,
        rough: (rand() - 0.5) * 0.14,
        recess: rand() < 0.16 ? 0.12 : 0.0,
      });
    }
    blockTone.push(rowArr);
  }

  for (let y = 0; y < size; y++) {
    const row = Math.min(brickRows - 1, Math.floor(y / cellH));
    const localY = y - row * cellH;
    const rowOffset = (row % 2) * (cellW * 0.5);
    const vNorm = y / size;

    for (let x = 0; x < size; x++) {
      const sx = (x + rowOffset) % size;
      const col = Math.min(brickCols - 1, Math.floor(sx / cellW));
      const localX = sx - col * cellW;
      const bMeta = blockTone[row][col];

      const nMacro = fbm2D(x * 0.014, y * 0.014, seed + 5, 4);
      const nMicro = fbm2D(x * 0.095, y * 0.095, seed + 29, 3);
      const peelField = fbm2D(x * 0.018, y * 0.018, seed + 67, 4);

      const isMortarH = localY < mortarPx || localY > cellH - mortarPx * 0.85;
      const isMortarV = localX < mortarPx || localX > cellW - mortarPx * 0.85;
      const isMortar = isMortarH || isMortarV;

      // Top sunlit chamfer highlight & bottom overhang shadow on stone blocks
      const isTopBevel = !isMortar && localY >= mortarPx && localY <= mortarPx + Math.max(2, size * 0.005);
      const isBotShadow = !isMortar && localY >= cellH - mortarPx - Math.max(2, size * 0.005) && localY <= cellH - mortarPx * 0.85;

      // Crisp plaster peel threshold (exposes clay brick below recessed 18% height)
      const peelThreshold = 1.0 - peelAmount;
      const isPeeled = peelField > peelThreshold;
      const isPeelRim = !isPeeled && peelField > peelThreshold - 0.032;

      let R, G, B, H, RGH, AO;

      if (isPeeled) {
        if (isMortar) {
          R = mr * 0.78;
          G = mg * 0.78;
          B = mb * 0.78;
          H = 62;
          RGH = 242;
          AO = 98;
        } else {
          const bVar = bMeta.lum * (0.9 + nMicro * 0.22);
          R = kr * bVar + bMeta.warm;
          G = kg * bVar + bMeta.warm * 0.4;
          B = kb * bVar;
          H = 148 + (nMicro - 0.5) * 28 - bMeta.recess * 24;
          RGH = 218 + (nMicro - 0.5) * 32;
          AO = 175 + (nMicro - 0.5) * 24;
        }
      } else {
        // Outer sandstone / plaster layer
        const plasterTone = (0.93 + (nMacro - 0.5) * 0.14 + (nMicro - 0.5) * 0.09) * bMeta.lum;
        if (isMortar) {
          R = mr * (0.94 + nMicro * 0.16);
          G = mg * (0.94 + nMicro * 0.16);
          B = mb * (0.94 + nMicro * 0.16);
          H = 92;
          RGH = 242;
          AO = 148;
        } else {
          R = br * plasterTone + bMeta.warm;
          G = bg * plasterTone + bMeta.warm * 0.55;
          B = bb * plasterTone;
          H = 205 + (nMicro - 0.5) * 22 - bMeta.recess * 20;
          RGH = 198 + bMeta.rough * 120 + (nMicro - 0.5) * 24;
          AO = 236;

          if (isTopBevel) {
            R = R * 0.72 + hr * 0.28;
            G = G * 0.72 + hg * 0.28;
            B = B * 0.72 + hb * 0.28;
            H = Math.min(252, H + 22);
          } else if (isBotShadow) {
            R *= 0.82;
            G *= 0.80;
            B *= 0.78;
            AO = 170;
            H = Math.max(110, H - 24);
          }
          if (isPeelRim) {
            R = R * 0.65 + hr * 0.35;
            G = G * 0.65 + hg * 0.35;
            B = B * 0.65 + hb * 0.35;
            H = 242;
          }
        }
      }

      // Ground-level moisture & sand splash grime at bottom 15% of tile
      if (vNorm > 0.82) {
        const splash = ((vNorm - 0.82) / 0.18) * (0.28 + 0.32 * nMacro);
        R *= 1 - splash * 0.34;
        G *= 1 - splash * 0.35;
        B *= 1 - splash * 0.38;
        AO *= 1 - splash * 0.28;
        RGH = Math.min(252, RGH + splash * 35);
      }

      // Zone soot / industrial staining
      if (zoneStyle === 'b_site' || sootAmount > 0.12) {
        const soot = Math.max(0, nMacro - 0.56) * sootAmount * 1.65;
        R *= 1 - soot;
        G *= 1 - soot;
        B *= 1 - soot;
      }

      const idx = (y * size + x) * 4;
      aImg.data[idx] = clampByte(R);
      aImg.data[idx + 1] = clampByte(G);
      aImg.data[idx + 2] = clampByte(B);
      aImg.data[idx + 3] = 255;

      const hc = clampByte(H);
      hImg.data[idx] = hc;
      hImg.data[idx + 1] = hc;
      hImg.data[idx + 2] = hc;
      hImg.data[idx + 3] = 255;

      const rc = clampByte(RGH);
      rImg.data[idx] = rc;
      rImg.data[idx + 1] = rc;
      rImg.data[idx + 2] = rc;
      rImg.data[idx + 3] = 255;

      const ac = clampByte(AO);
      aoImg.data[idx] = ac;
      aoImg.data[idx + 1] = ac;
      aoImg.data[idx + 2] = ac;
      aoImg.data[idx + 3] = 255;
    }
  }

  aCtx.putImageData(aImg, 0, 0);
  hCtx.putImageData(hImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  aoCtx.putImageData(aoImg, 0, 0);

  // 2. Crisp branching mortar cracks
  const crackCount = Math.max(2, Math.round(size / 128));
  for (let c = 0; c < crackCount; c++) {
    let cx = rand() * size;
    let cy = rand() * size;
    let ang = rand() * Math.PI * 2;
    const steps = 10 + Math.floor(rand() * 14);
    aCtx.strokeStyle = 'rgba(42, 29, 15, 0.72)';
    aCtx.lineWidth = Math.max(1.2, size * 0.003);
    hCtx.strokeStyle = '#242424';
    hCtx.lineWidth = Math.max(1.5, size * 0.004);
    aoCtx.strokeStyle = 'rgba(28, 20, 12, 0.75)';
    aoCtx.lineWidth = Math.max(1.6, size * 0.004);

    aCtx.beginPath();
    hCtx.beginPath();
    aoCtx.beginPath();
    aCtx.moveTo(cx, cy);
    hCtx.moveTo(cx, cy);
    aoCtx.moveTo(cx, cy);

    for (let s = 0; s < steps; s++) {
      ang += (rand() - 0.5) * 0.9;
      cx += Math.cos(ang) * (size * 0.025);
      cy += Math.sin(ang) * (size * 0.025);
      aCtx.lineTo(cx, cy);
      hCtx.lineTo(cx, cy);
      aoCtx.lineTo(cx, cy);
    }
    aCtx.stroke();
    hCtx.stroke();
    aoCtx.stroke();
  }

  // 3. Vertical rain & AC condensation drip streaks (clean, non-blotchy)
  const drips = Math.round(dripAmount * 14);
  for (let d = 0; d < drips; d++) {
    const dx = rand() * size;
    const dy = rand() * size * 0.45;
    const dw = Math.max(2, size * (0.005 + rand() * 0.01));
    const dh = size * (0.14 + rand() * 0.28);
    const grad = aCtx.createLinearGradient(dx, dy, dx, dy + dh);
    grad.addColorStop(0, 'rgba(46, 32, 18, 0.34)');
    grad.addColorStop(0.55, 'rgba(56, 40, 22, 0.16)');
    grad.addColorStop(1, 'rgba(56, 40, 22, 0)');
    aCtx.fillStyle = grad;
    aCtx.fillRect(dx - dw * 0.5, dy, dw, dh);
  }

  const map = makeRepeatTexture(aCanvas, true, maxAniso);
  const normalMap = heightCanvasToNormalMap(hCanvas, 2.7, maxAniso);
  const roughnessMap = makeRepeatTexture(rCanvas, false, maxAniso);
  const aoMap = makeRepeatTexture(aoCanvas, false, maxAniso);
  const heightMap = makeRepeatTexture(hCanvas, false, maxAniso);

  return { map, normalMap, roughnessMap, aoMap, heightMap };
}

/**
 * Crisp Wood & Painted Shutter Plank Texture Set (NO furry horizontal stripes!):
 * - Vertical plank grain lines running strictly along plank fiber direction
 * - Crisp tongue-and-groove vertical plank seams + recessed normal map
 * - Subtle peeled paint edges revealing warm cedar/oak underneath
 */
export function createWoodPlankTextureSet(baseHex, seed = 301, maxAniso = 4, isNatural = false, size = 512) {
  const [aCanvas, aCtx] = makeCanvas(size, size);
  const [hCanvas, hCtx] = makeCanvas(size, size);
  const [rCanvas, rCtx] = makeCanvas(size, size);
  if (!aCanvas || !aCtx || !hCanvas || !hCtx || !rCanvas || !rCtx) return null;

  const rand = seededRand(seed);
  const [pr, pg, pb] = hexToRgb(baseHex);
  const [wr, wg, wb] = hexToRgb(DUST_COLORS.wood);

  const plankCount = 5;
  const plankW = size / plankCount;
  const plankOffsets = [];
  for (let p = 0; p < plankCount; p++) {
    plankOffsets.push({
      tone: 0.9 + rand() * 0.2,
      grainShift: rand() * 40,
      peelBias: rand() * 0.16,
    });
  }

  const aImg = aCtx.createImageData(size, size);
  const hImg = hCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);

  const groovePx = Math.max(2, Math.round(size * 0.008));

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const pIdx = Math.min(plankCount - 1, Math.floor(x / plankW));
      const localX = x - pIdx * plankW;
      const meta = plankOffsets[pIdx];

      const isSeam = localX < groovePx || localX > plankW - groovePx;
      // Longitudinal fiber grain strictly stretched vertically (10:1 X:Y ratio) so it reads like real timber!
      const grainA = valueNoise2D(x * 0.22 + meta.grainShift, y * 0.018, seed + pIdx * 13);
      const grainB = valueNoise2D(x * 0.65 + meta.grainShift, y * 0.04, seed + pIdx * 29);
      const grain = grainA * 0.68 + grainB * 0.32;

      // Paint weathering/peeling especially near plank bottom & edges
      const edgeWear = isNatural ? 1.0 : Math.min(1, Math.max(0, (y / size - 0.72) * 1.4));
      const peelNoise = fbm2D(x * 0.045, y * 0.024, seed + 99, 3) + edgeWear * 0.3 + meta.peelBias;
      const isRawWood = isNatural || peelNoise > 0.78;

      let R, G, B, H, RGH;
      if (isSeam) {
        R = 24;
        G = 16;
        B = 10;
        H = 34;
        RGH = 246;
      } else if (isRawWood) {
        const gShade = (0.76 + grain * 0.44) * meta.tone;
        R = wr * gShade;
        G = wg * gShade;
        B = wb * gShade;
        H = 148 + (grain - 0.5) * 32;
        RGH = 216 + (1 - grain) * 28;
      } else {
        const pShade = (0.85 + (grain - 0.5) * 0.24) * meta.tone;
        R = pr * pShade;
        G = pg * pShade;
        B = pb * pShade;
        H = 188 + (grain - 0.5) * 18;
        RGH = 152 + (1 - grain) * 30;
      }

      const idx = (y * size + x) * 4;
      aImg.data[idx] = clampByte(R);
      aImg.data[idx + 1] = clampByte(G);
      aImg.data[idx + 2] = clampByte(B);
      aImg.data[idx + 3] = 255;

      const hv = clampByte(H);
      hImg.data[idx] = hv;
      hImg.data[idx + 1] = hv;
      hImg.data[idx + 2] = hv;
      hImg.data[idx + 3] = 255;

      const rv = clampByte(RGH);
      rImg.data[idx] = rv;
      rImg.data[idx + 1] = rv;
      rImg.data[idx + 2] = rv;
      rImg.data[idx + 3] = 255;
    }
  }

  aCtx.putImageData(aImg, 0, 0);
  hCtx.putImageData(hImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  // Subtle horizontal plank nail heads along upper/lower battens
  aCtx.fillStyle = '#1E1B18';
  hCtx.fillStyle = '#D8D8D8';
  for (let p = 0; p < plankCount; p++) {
    const cx = p * plankW + plankW * 0.5;
    for (const ny of [size * 0.14, size * 0.86]) {
      aCtx.beginPath();
      aCtx.arc(cx, ny, Math.max(2, size * 0.007), 0, Math.PI * 2);
      aCtx.fill();
      hCtx.beginPath();
      hCtx.arc(cx, ny, Math.max(2, size * 0.007), 0, Math.PI * 2);
      hCtx.fill();
    }
  }

  return {
    map: makeRepeatTexture(aCanvas, true, maxAniso),
    normalMap: heightCanvasToNormalMap(hCanvas, 2.2, maxAniso),
    roughnessMap: makeRepeatTexture(rCanvas, false, maxAniso),
  };
}

function createStreetTextureSet(size = 512, maxAniso = 4) {
  const rand = seededRand(88);

  // 1. Cracked Desert Asphalt
  const [asphCanvas, asphCtx] = makeCanvas(size, size);
  const [asphHCanvas, asphHCtx] = makeCanvas(size, size);
  if (!asphCanvas || !asphCtx || !asphHCanvas || !asphHCtx) return null;

  const aImg = asphCtx.createImageData(size, size);
  const hImg = asphHCtx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const n = fbm2D(x * 0.05, y * 0.05, 81, 3);
      const grit = hash2D(x, y, 83);
      const base = 66 + (n - 0.5) * 24 + (grit - 0.5) * 18;
      const sandBleed = Math.max(0, n - 0.62) * 58;
      const i = (y * size + x) * 4;
      aImg.data[i] = clampByte(base + sandBleed * 1.15);
      aImg.data[i + 1] = clampByte(base - 2 + sandBleed * 0.9);
      aImg.data[i + 2] = clampByte(base - 6 + sandBleed * 0.45);
      aImg.data[i + 3] = 255;

      const hv = clampByte(132 + (grit - 0.5) * 55 + (n - 0.5) * 35);
      hImg.data[i] = hv;
      hImg.data[i + 1] = hv;
      hImg.data[i + 2] = hv;
      hImg.data[i + 3] = 255;
    }
  }
  asphCtx.putImageData(aImg, 0, 0);
  asphHCtx.putImageData(hImg, 0, 0);

  // Tar cracks across asphalt
  for (let c = 0; c < 6; c++) {
    let x = rand() * size;
    let y = rand() * size;
    let a = rand() * Math.PI * 2;
    asphCtx.strokeStyle = 'rgba(26, 24, 22, 0.72)';
    asphCtx.lineWidth = Math.max(1.5, size * 0.004);
    asphHCtx.strokeStyle = '#202020';
    asphHCtx.lineWidth = Math.max(2, size * 0.005);
    asphCtx.beginPath();
    asphHCtx.beginPath();
    asphCtx.moveTo(x, y);
    asphHCtx.moveTo(x, y);
    for (let s = 0; s < 14; s++) {
      a += (rand() - 0.5) * 0.85;
      x += Math.cos(a) * size * 0.04;
      y += Math.sin(a) * size * 0.04;
      asphCtx.lineTo(x, y);
      asphHCtx.lineTo(x, y);
    }
    asphCtx.stroke();
    asphHCtx.stroke();
  }

  // 2. Desert Compacted Sand with Wind Ripples & Pebbles
  const [sandCanvas, sandCtx] = makeCanvas(size, size);
  const [sandHCanvas, sandHCtx] = makeCanvas(size, size);
  if (!sandCanvas || !sandCtx || !sandHCanvas || !sandHCtx) return null;

  const sImg = sandCtx.createImageData(size, size);
  const shImg = sandHCtx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const ripple = Math.sin(y * 0.14 + fbm2D(x * 0.025, y * 0.025, 44, 2) * 5.0) * 0.5 + 0.5;
      const pebble = hash2D(x, y, 47) > 0.986 ? 1.0 : 0.0;
      const n = fbm2D(x * 0.04, y * 0.04, 45, 3);
      const shade = 0.88 + ripple * 0.12 + (n - 0.5) * 0.14 - pebble * 0.22;
      const i = (y * size + x) * 4;
      sImg.data[i] = clampByte(196 * shade);
      sImg.data[i + 1] = clampByte(162 * shade);
      sImg.data[i + 2] = clampByte(108 * shade);
      sImg.data[i + 3] = 255;

      const hv = clampByte(120 + ripple * 48 + pebble * 52 + (n - 0.5) * 28);
      shImg.data[i] = hv;
      shImg.data[i + 1] = hv;
      shImg.data[i + 2] = hv;
      shImg.data[i + 3] = 255;
    }
  }
  sandCtx.putImageData(sImg, 0, 0);
  sandHCtx.putImageData(shImg, 0, 0);

  // 3. Stone Paver / Flagstone Sidewalk Tiles
  const [tileCanvas, tileCtx] = makeCanvas(size, size);
  const [tileHCanvas, tileHCtx] = makeCanvas(size, size);
  if (!tileCanvas || !tileCtx || !tileHCanvas || !tileHCtx) return null;

  const cells = 4;
  const cw = size / cells;
  tileCtx.fillStyle = '#B89B70';
  tileCtx.fillRect(0, 0, size, size);
  tileHCtx.fillStyle = '#B8B8B8';
  tileHCtx.fillRect(0, 0, size, size);

  for (let gy = 0; gy < cells; gy++) {
    for (let gx = 0; gx < cells; gx++) {
      const tone = Math.round((rand() - 0.5) * 24);
      tileCtx.fillStyle = `rgb(${clampByte(192 + tone)}, ${clampByte(164 + tone)}, ${clampByte(122 + tone)})`;
      tileCtx.fillRect(gx * cw + 3, gy * cw + 3, cw - 6, cw - 6);
      tileCtx.strokeStyle = 'rgba(72, 54, 34, 0.72)';
      tileCtx.lineWidth = 4;
      tileCtx.strokeRect(gx * cw + 1, gy * cw + 1, cw - 2, cw - 2);

      tileHCtx.fillStyle = `rgb(${clampByte(185 + tone)}, ${clampByte(185 + tone)}, ${clampByte(185 + tone)})`;
      tileHCtx.fillRect(gx * cw + 4, gy * cw + 4, cw - 8, cw - 8);
      tileHCtx.strokeStyle = '#404040';
      tileHCtx.lineWidth = 5;
      tileHCtx.strokeRect(gx * cw + 1, gy * cw + 1, cw - 2, cw - 2);
    }
  }

  return {
    asphaltMap: makeRepeatTexture(asphCanvas, true, maxAniso),
    asphaltNormal: heightCanvasToNormalMap(asphHCanvas, 2.0, maxAniso),
    sandMap: makeRepeatTexture(sandCanvas, true, maxAniso),
    sandNormal: heightCanvasToNormalMap(sandHCanvas, 1.8, maxAniso),
    tileMap: makeRepeatTexture(tileCanvas, true, maxAniso),
    tileNormal: heightCanvasToNormalMap(tileHCanvas, 2.2, maxAniso),
  };
}

function createDecalTextureAtlas(maxAniso = 4) {
  const mkTransparent = (size, drawFn, normalStrength = 2.0) => {
    const [canvas, ctx] = makeCanvas(size, size);
    const [hCanvas, hCtx] = makeCanvas(size, size);
    if (!canvas || !ctx || !hCanvas || !hCtx) return null;
    hCtx.fillStyle = '#808080';
    hCtx.fillRect(0, 0, size, size);
    drawFn(ctx, hCtx, size);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = maxAniso;
    const normalMap = heightCanvasToNormalMap(hCanvas, normalStrength, maxAniso);
    return { map, normalMap };
  };

  const bulletHole = mkTransparent(128, (ctx, hCtx, s) => {
    const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 54);
    g.addColorStop(0, 'rgba(18, 14, 10, 0.96)');
    g.addColorStop(0.28, 'rgba(68, 52, 34, 0.72)');
    g.addColorStop(0.65, 'rgba(178, 146, 104, 0.34)');
    g.addColorStop(1, 'rgba(178, 146, 104, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(64, 64, 54, 0, Math.PI * 2);
    ctx.fill();

    hCtx.fillStyle = '#141414';
    hCtx.beginPath();
    hCtx.arc(64, 64, 18, 0, Math.PI * 2);
    hCtx.fill();

    ctx.strokeStyle = 'rgba(30, 22, 14, 0.85)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + 0.2;
      ctx.beginPath();
      ctx.moveTo(64 + Math.cos(a) * 14, 64 + Math.sin(a) * 14);
      ctx.lineTo(64 + Math.cos(a) * 48, 64 + Math.sin(a) * 48);
      ctx.stroke();
    }
  });

  const soot = mkTransparent(128, (ctx) => {
    const g = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
    g.addColorStop(0, 'rgba(18, 16, 14, 0.86)');
    g.addColorStop(0.55, 'rgba(38, 32, 24, 0.45)');
    g.addColorStop(1, 'rgba(38, 32, 24, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  }, 0.5);

  const crack = mkTransparent(128, (ctx, hCtx) => {
    const rand = seededRand(919);
    ctx.strokeStyle = 'rgba(38, 26, 14, 0.88)';
    ctx.lineWidth = 3;
    hCtx.strokeStyle = '#181818';
    hCtx.lineWidth = 4;
    let x = 14;
    let y = 64;
    ctx.beginPath();
    hCtx.beginPath();
    ctx.moveTo(x, y);
    hCtx.moveTo(x, y);
    for (let i = 0; i < 12; i++) {
      x += 9;
      y += (rand() - 0.5) * 18;
      ctx.lineTo(x, y);
      hCtx.lineTo(x, y);
    }
    ctx.stroke();
    hCtx.stroke();
  });

  const drip = mkTransparent(128, (ctx) => {
    for (const [dx, w, h] of [
      [40, 14, 110],
      [64, 18, 122],
      [88, 12, 92],
    ]) {
      const g = ctx.createLinearGradient(dx, 4, dx, h);
      g.addColorStop(0, 'rgba(42, 30, 16, 0.72)');
      g.addColorStop(0.6, 'rgba(58, 42, 22, 0.34)');
      g.addColorStop(1, 'rgba(58, 42, 22, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(dx - w * 0.5, 4, w, h);
    }
  }, 0.4);

  const oil = mkTransparent(128, (ctx) => {
    const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 56);
    g.addColorStop(0, 'rgba(18, 18, 22, 0.92)');
    g.addColorStop(0.65, 'rgba(32, 30, 26, 0.65)');
    g.addColorStop(1, 'rgba(32, 30, 26, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(64, 64, 54, 38, 0.3, 0, Math.PI * 2);
    ctx.fill();
  }, 0.3);

  const poster = mkTransparent(128, (ctx) => {
    ctx.fillStyle = '#E5D3AE';
    ctx.fillRect(18, 10, 92, 108);
    ctx.fillStyle = '#B8422B';
    ctx.fillRect(24, 18, 80, 24);
    ctx.fillStyle = '#2B251E';
    ctx.fillRect(24, 50, 80, 8);
    ctx.fillRect(24, 66, 68, 6);
    ctx.fillRect(24, 78, 74, 6);
    ctx.fillRect(24, 90, 52, 6);
    ctx.strokeStyle = 'rgba(84, 62, 38, 0.6)';
    ctx.lineWidth = 2;
    ctx.strokeRect(18, 10, 92, 108);
  }, 0.8);

  const rust = mkTransparent(128, (ctx) => {
    const g = ctx.createLinearGradient(64, 4, 64, 122);
    g.addColorStop(0, 'rgba(132, 62, 28, 0.82)');
    g.addColorStop(0.55, 'rgba(116, 52, 22, 0.48)');
    g.addColorStop(1, 'rgba(116, 52, 22, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(64, 48, 30, 58, 0, 0, Math.PI * 2);
    ctx.fill();
  }, 0.7);

  return { bulletHole, soot, crack, drip, oil, poster, rust };
}

function createSiteAHazardTexture(maxAniso) {
  const [canvas, ctx] = makeCanvas(512, 512);
  if (!canvas || !ctx) return null;
  ctx.fillStyle = '#B29668';
  ctx.fillRect(0, 0, 512, 512);

  ctx.save();
  ctx.strokeStyle = '#C94426';
  ctx.lineWidth = 26;
  ctx.strokeRect(20, 20, 472, 472);
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.rect(36, 36, 440, 440);
  ctx.clip();
  ctx.fillStyle = 'rgba(217, 72, 43, 0.25)';
  for (let i = -512; i < 1024; i += 44) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 20, 0);
    ctx.lineTo(i - 492, 512);
    ctx.lineTo(i - 512, 512);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  ctx.fillStyle = '#D9482B';
  ctx.font = 'bold 210px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('A', 256, 266);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function createSiteBTexture(maxAniso) {
  const [canvas, ctx] = makeCanvas(512, 512);
  if (!canvas || !ctx) return null;
  ctx.fillStyle = '#82878C';
  ctx.fillRect(0, 0, 512, 512);

  ctx.strokeStyle = '#3B6EB8';
  ctx.lineWidth = 24;
  ctx.strokeRect(24, 24, 464, 464);

  ctx.fillStyle = 'rgba(62, 111, 181, 0.28)';
  ctx.fillRect(44, 44, 424, 424);

  ctx.fillStyle = '#EEF3F8';
  ctx.font = 'bold 210px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('B', 256, 264);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function createGraffitiTexture(maxAniso, label = 'SECTOR 02', sub = 'MIRAGE') {
  const [canvas, ctx] = makeCanvas(512, 256);
  if (!canvas || !ctx) return null;
  ctx.clearRect(0, 0, 512, 256);
  ctx.save();
  ctx.translate(256, 128);
  ctx.rotate(-0.06);
  ctx.font = '900 58px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.strokeStyle = '#181410';
  ctx.lineWidth = 10;
  ctx.strokeText(label, 0, -14);
  ctx.fillStyle = '#E08B36';
  ctx.fillText(label, 0, -14);

  ctx.font = 'bold 26px monospace';
  ctx.strokeStyle = '#181410';
  ctx.lineWidth = 6;
  ctx.strokeText(sub, 0, 46);
  ctx.fillStyle = '#2F7F73';
  ctx.fillText(sub, 0, 46);
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function createParkingGroundTexture(maxAniso) {
  const [canvas, ctx] = makeCanvas(512, 512);
  if (!canvas || !ctx) return null;
  ctx.fillStyle = '#7C6B52';
  ctx.fillRect(0, 0, 512, 512);

  const rand = seededRand(303);
  for (let i = 0; i < 2400; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(40,34,26,0.22)' : 'rgba(205,180,140,0.12)';
    ctx.fillRect(rand() * 512, rand() * 512, 2, 2);
  }

  ctx.strokeStyle = 'rgba(235, 212, 145, 0.84)';
  ctx.lineWidth = 8;
  for (let x = 64; x <= 448; x += 128) {
    ctx.beginPath();
    ctx.moveTo(x, 24);
    ctx.lineTo(x, 195);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(40, 24);
  ctx.lineTo(472, 24);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(88, 166, 216, 0.65)';
  ctx.lineWidth = 10;
  ctx.setLineDash([20, 14]);
  ctx.strokeRect(20, 20, 472, 472);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function createRadialSoftTexture(innerRgba, outerRgba) {
  const [canvas, ctx] = makeCanvas(128, 128);
  if (!canvas || !ctx) return null;
  const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  grad.addColorStop(0, innerRgba);
  grad.addColorStop(0.55, innerRgba.replace(/[\d.]+\)$/, '0.35)'));
  grad.addColorStop(1, outerRgba);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSignMaterial(text, maxAniso, cache, disposables) {
  const existing = cache?.get(text);
  if (existing) return existing;

  const [canvas, ctx] = makeCanvas(512, 128);
  if (!canvas || !ctx) {
    return new THREE.MeshStandardMaterial({ color: '#2B404C', roughness: 0.78 });
  }
  ctx.fillStyle = '#233640';
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = '#D4B483';
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, 496, 112);

  ctx.fillStyle = '#F2E5CE';
  ctx.font = 'bold 38px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, 46);

  ctx.fillStyle = '#C9A56B';
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText('سوق المدينة · SECTOR', 256, 94);

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAniso;
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map,
    roughness: 0.72,
    metalness: 0.12,
  });
  cache?.set(text, mat);
  disposables?.push(map, mat);
  return mat;
}

function createContainerMaterial(colorHex, rusty, maxAniso, disposables) {
  const size = 256;
  const rand = seededRand(colorHex.charCodeAt(1) * 97 + (rusty ? 31 : 7));
  const [canvas, ctx] = makeCanvas(size, size);
  const [hCanvas, hCtx] = makeCanvas(size, size);
  if (!canvas || !ctx || !hCanvas || !hCtx) {
    return new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.78, metalness: 0.32 });
  }

  ctx.fillStyle = colorHex;
  ctx.fillRect(0, 0, size, size);
  hCtx.fillStyle = '#808080';
  hCtx.fillRect(0, 0, size, size);

  const ribs = 16;
  const rw = size / ribs;
  for (let i = 0; i < ribs; i++) {
    const x = i * rw;
    const g = ctx.createLinearGradient(x, 0, x + rw, 0);
    g.addColorStop(0, 'rgba(0,0,0,0.26)');
    g.addColorStop(0.5, 'rgba(255,255,255,0.12)');
    g.addColorStop(1, 'rgba(0,0,0,0.26)');
    ctx.fillStyle = g;
    ctx.fillRect(x, 0, rw, size);

    const hg = hCtx.createLinearGradient(x, 0, x + rw, 0);
    hg.addColorStop(0, '#2A2A2A');
    hg.addColorStop(0.5, '#EBEBEB');
    hg.addColorStop(1, '#2A2A2A');
    hCtx.fillStyle = hg;
    hCtx.fillRect(x, 0, rw, size);
  }

  const rustCount = rusty ? 38 : 12;
  for (let r = 0; r < rustCount; r++) {
    ctx.fillStyle = rusty ? 'rgba(139, 74, 43, 0.45)' : 'rgba(120, 65, 35, 0.2)';
    ctx.beginPath();
    ctx.ellipse(rand() * size, rand() * size, 8 + rand() * 24, 6 + rand() * 18, rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = 'rgba(240, 232, 215, 0.72)';
  ctx.font = 'bold 14px monospace';
  ctx.fillText('MSKU 408291', 18, 38);

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAniso;
  const normalMap = heightCanvasToNormalMap(hCanvas, 2.2, maxAniso);

  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map,
    normalMap,
    roughness: rusty ? 0.86 : 0.72,
    metalness: rusty ? 0.25 : 0.42,
  });
  disposables.push(map, normalMap, mat);
  return mat;
}

function createCrateWoodTexture(baseHex, seed, maxAniso) {
  const size = 256;
  const rand = seededRand(seed);
  const [canvas, ctx] = makeCanvas(size, size);
  const [hCanvas, hCtx] = makeCanvas(size, size);
  if (!canvas || !ctx || !hCanvas || !hCtx) return null;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);
  hCtx.fillStyle = '#888888';
  hCtx.fillRect(0, 0, size, size);

  for (let i = 0; i < 220; i++) {
    const y = rand() * size;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(45, 25, 10, 0.16)' : 'rgba(210, 165, 110, 0.12)';
    ctx.fillRect(0, y, size, 1 + rand() * 2);
    hCtx.fillStyle = rand() > 0.5 ? '#707070' : '#9E9E9E';
    hCtx.fillRect(0, y, size, 1 + rand() * 2);
  }

  ctx.strokeStyle = 'rgba(38, 22, 10, 0.72)';
  ctx.lineWidth = 5;
  hCtx.strokeStyle = '#2C2C2C';
  hCtx.lineWidth = 6;
  for (let p = 0; p < 4; p++) {
    const py = (p * size) / 4;
    ctx.beginPath();
    ctx.moveTo(0, py);
    ctx.lineTo(size, py);
    ctx.stroke();
    hCtx.beginPath();
    hCtx.moveTo(0, py);
    hCtx.lineTo(size, py);
    hCtx.stroke();
  }
  ctx.lineWidth = 14;
  ctx.strokeStyle = 'rgba(62, 38, 18, 0.78)';
  ctx.strokeRect(7, 7, size - 14, size - 14);
  ctx.beginPath();
  ctx.moveTo(10, 10);
  ctx.lineTo(size - 10, size - 10);
  ctx.stroke();

  hCtx.lineWidth = 14;
  hCtx.strokeStyle = '#CBCBCB';
  hCtx.strokeRect(7, 7, size - 14, size - 14);
  hCtx.beginPath();
  hCtx.moveTo(10, 10);
  hCtx.lineTo(size - 10, size - 10);
  hCtx.stroke();

  const map = makeRepeatTexture(canvas, true, maxAniso);
  const normalMap = heightCanvasToNormalMap(hCanvas, 1.9, maxAniso);
  return { map, normalMap };
}

export function buildTextureLibrary(renderer, opts = {}) {
  const { quality = 'high', isSoftwareGl = false } = opts;
  const preset = getQualityPreset(quality);
  const maxAniso = renderer ? Math.min(8, renderer.capabilities.getMaxAnisotropy()) : 1;
  const maxTexSize = renderer?.capabilities?.maxTextureSize || 2048;

  const masonrySize = Math.min(
    maxTexSize,
    isSoftwareGl ? 512 : preset.texMasonrySize,
  );
  const streetSize = Math.min(
    maxTexSize,
    isSoftwareGl ? 512 : preset.texStreetSize,
  );
  const woodSize = Math.min(
    maxTexSize,
    isSoftwareGl ? 256 : 512,
  );

  const disposables = [];

  const detail = createDetailMicroTexture(isSoftwareGl ? 256 : 512, 409, maxAniso);
  if (detail) disposables.push(detail.detailMap, detail.detailNormal);

  // 5 High-Contrast Sandstone / Plaster / Brick Variants
  const masonryVariants = [
    createMasonryTextureSet({
      baseHex: '#D4B483',
      brickHex: '#9B5638',
      mortarHex: '#5C4326',
      seed: 101,
      size: masonrySize,
      maxAniso,
      peelAmount: 0.22,
      zoneStyle: 'mid',
    }),
    createMasonryTextureSet({
      baseHex: '#C9A56B',
      brickHex: '#8E4E31',
      mortarHex: '#5C4326',
      seed: 207,
      size: masonrySize,
      maxAniso,
      peelAmount: 0.26,
      zoneStyle: 'mid',
    }),
    createMasonryTextureSet({
      baseHex: '#B98F58',
      brickHex: '#86482D',
      mortarHex: '#4E3820',
      seed: 317,
      size: masonrySize,
      maxAniso,
      peelAmount: 0.36,
      zoneStyle: 't_spawn',
    }),
    createMasonryTextureSet({
      baseHex: '#DEC293',
      brickHex: '#AD7B4F',
      mortarHex: '#6E4E2A',
      seed: 421,
      size: masonrySize,
      maxAniso,
      peelAmount: 0.16,
      zoneStyle: 'a_long',
    }),
    createMasonryTextureSet({
      baseHex: '#9A9387',
      brickHex: '#7A513E',
      mortarHex: '#4A433B',
      seed: 523,
      size: masonrySize,
      maxAniso,
      peelAmount: 0.28,
      sootAmount: 0.22,
      zoneStyle: 'b_site',
    }),
  ];

  // Exposed brick masonry for spalled patches & sewer arch vaults
  const exposedBrickSet = createMasonryTextureSet({
    baseHex: '#9B5638',
    brickHex: '#8B462B',
    mortarHex: '#4B3322',
    seed: 701,
    size: streetSize,
    maxAniso,
    peelAmount: 0.98,
    brickRows: 18,
    brickCols: 8,
    zoneStyle: 't_spawn',
  });

  // Heavy rough stone plinth blocks
  const plinthSet = createMasonryTextureSet({
    baseHex: '#8A785F',
    brickHex: '#72624D',
    mortarHex: '#44392A',
    seed: 809,
    size: streetSize,
    maxAniso,
    peelAmount: 0.92,
    brickRows: 6,
    brickCols: 4,
    zoneStyle: 'industrial',
  });

  for (const s of [...masonryVariants, exposedBrickSet, plinthSet]) {
    if (s) disposables.push(s.map, s.normalMap, s.roughnessMap, s.aoMap, s.heightMap);
  }

  const streetSet = createStreetTextureSet(streetSize, maxAniso);
  if (streetSet) {
    disposables.push(
      streetSet.asphaltMap,
      streetSet.asphaltNormal,
      streetSet.sandMap,
      streetSet.sandNormal,
      streetSet.tileMap,
      streetSet.tileNormal,
    );
  }

  const woodTeal = createWoodPlankTextureSet(DUST_COLORS.teal, 301, maxAniso, false, woodSize);
  const woodBlue = createWoodPlankTextureSet(DUST_COLORS.blue, 302, maxAniso, false, woodSize);
  const woodOlive = createWoodPlankTextureSet(DUST_COLORS.oliveShutter, 303, maxAniso, false, woodSize);
  const woodNatural = createWoodPlankTextureSet(DUST_COLORS.wood, 304, maxAniso, true, woodSize);
  const crateTex = createCrateWoodTexture('#9C7245', 606, maxAniso);

  for (const wt of [woodTeal, woodBlue, woodOlive, woodNatural, crateTex]) {
    if (wt) disposables.push(wt.map, wt.normalMap, wt.roughnessMap);
  }

  const decals = createDecalTextureAtlas(maxAniso);
  if (decals) {
    for (const key of Object.keys(decals)) {
      if (decals[key]) disposables.push(decals[key].map, decals[key].normalMap);
    }
  }

  const aTex = createSiteAHazardTexture(maxAniso);
  const bTex = createSiteBTexture(maxAniso);
  const grafTex = createGraffitiTexture(maxAniso);
  const parkTex = createParkingGroundTexture(maxAniso);
  const contactShadowTex = createRadialSoftTexture('rgba(24, 16, 8, 0.62)', 'rgba(24, 16, 8, 0)');
  const dustSpriteTex = createRadialSoftTexture('rgba(246, 224, 180, 0.85)', 'rgba(246, 224, 180, 0)');
  for (const t of [aTex, bTex, grafTex, parkTex, contactShadowTex, dustSpriteTex]) {
    if (t) disposables.push(t);
  }

  const containerMaterials = new Map();
  const presets = [
    [DUST_COLORS.rust, true],
    ['#5A6B4E', true],
    ['#5A6B4E', false],
    ['#3A5568', true],
    ['#3A5568', false],
    ['#B07A3B', false],
  ];
  for (const [col, r] of presets) {
    containerMaterials.set(`${col}_${r ? 1 : 0}`, createContainerMaterial(col, r, maxAniso, disposables));
  }

  return {
    maxAniso,
    detail,
    masonryVariants,
    exposedBrickSet,
    plinthSet,
    streetSet,
    woodTeal,
    woodBlue,
    woodOlive,
    woodNatural,
    crateTex,
    decals,
    aTex,
    bTex,
    grafTex,
    parkTex,
    contactShadowTex,
    dustSpriteTex,
    containerMaterials,
    signMaterials: new Map(),
    disposables: disposables.filter(Boolean),
  };
}
