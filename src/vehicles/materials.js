import * as THREE from 'three';

/**
 * @typedef {'intact' | 'rusty' | 'wrecked' | 'shot' | 'burned' | 'on_blocks' | 'overturned' | 'open_door'} VehicleCondition
 */

function seededRand(seed) {
  let s = Math.abs(Math.floor(seed)) % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function makeCanvas(w, h) {
  const canvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  if (!canvas) return [null, null];
  canvas.width = w;
  canvas.height = h;
  return [canvas, canvas.getContext('2d')];
}

function hash2D(ix, iy, seed = 13) {
  const n = Math.sin(ix * 127.1 + iy * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

function valueNoise2D(x, y, seed = 13) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2D(ix, iy, seed);
  const b = hash2D(ix + 1, iy, seed);
  const c = hash2D(ix, iy + 1, seed);
  const d = hash2D(ix + 1, iy + 1, seed);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm2D(x, y, octaves = 4, seed = 13) {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * valueNoise2D(x * freq, y * freq, seed + i * 19);
    norm += amp;
    amp *= 0.5;
    freq *= 2.02;
  }
  return sum / norm;
}

/**
 * Converts a grayscale height canvas into a tangent-space normal DataTexture.
 */
export function heightCanvasToNormalMap(canvas, strength, maxAniso = 1) {
  if (!canvas) return null;
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext('2d');
  const src = ctx.getImageData(0, 0, w, h).data;
  const dst = new Uint8Array(w * h * 4);

  const sample = (x, y) => {
    const cx = x < 0 ? 0 : x >= w ? w - 1 : x;
    const cy = y < 0 ? 0 : y >= h ? h - 1 : y;
    return src[(cy * w + cx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dX = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dY = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      let nx = -dX;
      let ny = -dY;
      let nz = 1.0;
      const len = Math.hypot(nx, ny, nz);
      nx /= len;
      ny /= len;
      nz /= len;

      const idx = (y * w + x) * 4;
      dst[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(dst, w, h, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Injects world-space normal + height dust & lower mud blending into a PBR material via onBeforeCompile.
 * Keeps upper vertical paint crisp while concentrating desert dust on upward panels (hood, roof, trunk)
 * and lower sills/wheel-well splash zones.
 */
export function applyWorldDustShader(material, { dust = 0.25, dustMaxY = 1.65, dustColor = '#C6A676' } = {}) {
  const uniforms = {
    uDustLevel: { value: THREE.MathUtils.clamp(dust, 0, 1) },
    uDustMaxY: { value: dustMaxY },
    uDustColor: { value: new THREE.Color(dustColor) },
  };
  material.userData.dustUniforms = uniforms;
  material.customProgramCacheKey = () => 'veh_world_dust_v2';

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uDustLevel = uniforms.uDustLevel;
    shader.uniforms.uDustMaxY = uniforms.uDustMaxY;
    shader.uniforms.uDustColor = uniforms.uDustColor;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vVehWorldPos;
        varying vec3 vVehWorldNormal;`,
      )
      .replace(
        '#include <fog_vertex>',
        `vec4 vehWPos = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          vehWPos = instanceMatrix * vehWPos;
        #endif
        vehWPos = modelMatrix * vehWPos;
        vVehWorldPos = vehWPos.xyz;
        vec3 vehWNorm = objectNormal;
        #ifdef USE_INSTANCING
          vehWNorm = mat3(instanceMatrix) * vehWNorm;
        #endif
        vVehWorldNormal = normalize(mat3(modelMatrix) * vehWNorm);
        #include <fog_vertex>`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uDustLevel;
        uniform float uDustMaxY;
        uniform vec3 uDustColor;
        varying vec3 vVehWorldPos;
        varying vec3 vVehWorldNormal;
        float vehHash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
        }
        float vehNoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(vehHash(i + vec2(0.0, 0.0)), vehHash(i + vec2(1.0, 0.0)), u.x),
            mix(vehHash(i + vec2(0.0, 1.0)), vehHash(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float dustNoise = vehNoise(vVehWorldPos.xz * 3.8 + vVehWorldPos.y * 2.1) * 0.65
                        + vehNoise(vVehWorldPos.xz * 14.5) * 0.35;
        float upMask = smoothstep(0.38, 0.88, vVehWorldNormal.y);
        float lowSplash = 1.0 - smoothstep(0.16, uDustMaxY * 0.42, vVehWorldPos.y);
        float verticalMask = 1.0 - smoothstep(0.05, 0.45, abs(vVehWorldNormal.y));
        float lowerMud = lowSplash * (0.55 + 0.45 * verticalMask);
        float dustMask = clamp((upMask * 0.48 + lowerMud * 0.92) * uDustLevel * (0.68 + 0.58 * dustNoise), 0.0, 0.82);
        vec3 mudTint = mix(uDustColor, uDustColor * vec3(0.68, 0.62, 0.54), lowSplash * 0.6);
        diffuseColor.rgb = mix(diffuseColor.rgb, mudTint, dustMask);`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        float dNoiseR = vehNoise(vVehWorldPos.xz * 3.8 + vVehWorldPos.y * 2.1);
        float upR = smoothstep(0.38, 0.88, vVehWorldNormal.y);
        float lowR = 1.0 - smoothstep(0.16, uDustMaxY * 0.42, vVehWorldPos.y);
        float dMaskR = clamp((upR * 0.48 + lowR * 0.92) * uDustLevel * (0.68 + 0.58 * dNoiseR), 0.0, 0.85);
        roughnessFactor = mix(roughnessFactor, 0.94, dMaskR);`,
      );
  };
}

const sharedPoolByRenderer = new WeakMap();

/**
 * Generates a tileable crisp micro-grain detail map for automotive plastic / metal / clearcoat micro-relief.
 */
function createMicroGrainMaps(maxAniso, isSoftwareGl = false) {
  const size = isSoftwareGl ? 128 : 512;
  const [c, ctx] = makeCanvas(size, size);
  const [hc, hCtx] = makeCanvas(size, size);
  if (!c || !ctx || !hc || !hCtx) return { map: null, bumpMap: null };

  const img = ctx.createImageData(size, size);
  const hImg = hCtx.createImageData(size, size);
  const rand = seededRand(91);

  for (let i = 0; i < size * size; i++) {
    const grain = 232 + Math.round((rand() - 0.5) * 28);
    const bump = 128 + Math.round((rand() - 0.5) * 44);
    const p = i * 4;
    img.data[p] = grain;
    img.data[p + 1] = grain;
    img.data[p + 2] = grain;
    img.data[p + 3] = 255;

    hImg.data[p] = bump;
    hImg.data[p + 1] = bump;
    hImg.data[p + 2] = bump;
    hImg.data[p + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  hCtx.putImageData(hImg, 0, 0);

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(4, 4);
  map.anisotropy = maxAniso;

  const bumpMap = new THREE.CanvasTexture(hc);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(6, 6);
  bumpMap.anisotropy = maxAniso;

  return { map, bumpMap };
}

/**
 * Smooth molded tire sidewall texture (NO noisy fur! Only crisp molded circumferential ribs & tire spec text).
 */
function createTireSidewallMap(maxAniso, isSoftwareGl = false) {
  const size = isSoftwareGl ? 128 : 512;
  const [c, ctx] = makeCanvas(size, size);
  if (!c || !ctx) return null;

  ctx.fillStyle = '#1B1C1E';
  ctx.fillRect(0, 0, size, size);

  // Subtle molded sidewall contour bands
  for (let y = 0; y < size; y += 64) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.025)';
    ctx.fillRect(0, y, size, 3);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.2)';
    ctx.fillRect(0, y + 6, size, 2);
  }

  // Crisp sidewall embossed lettering along strip
  ctx.fillStyle = 'rgba(130, 134, 140, 0.35)';
  ctx.font = 'bold 18px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('295/80R22.5   ALL-TERRAIN HEAVY   RADIAL', size * 0.5, size * 0.5);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAniso;
  return tex;
}

/**
 * Generates high-resolution (1024px) crisp PBR car/bus/truck paint maps (albedo, normalMap, roughnessMap, aoMap, metalnessMap).
 * Eliminates blurry circular spots in favor of sharp micro-grain, clear panel crevices, chipped-paint edges, and lower-seam rust.
 */
function createPaintPBRMaps({
  baseColor,
  wear,
  condition,
  isBus,
  isTanker,
  stripeColor,
  seed,
  maxAniso,
  isSoftwareGl = false,
}) {
  const size = isSoftwareGl ? 256 : 512;
  const [c, ctx] = makeCanvas(size, size);
  const [rc, rCtx] = makeCanvas(size, size);
  const [mc, mCtx] = makeCanvas(size, size);
  const [ac, aCtx] = makeCanvas(size, size);
  const [hc, hCtx] = makeCanvas(size, size);
  if (!c || !ctx || !rc || !rCtx || !mc || !mCtx || !ac || !aCtx || !hc || !hCtx) {
    return { map: null, normalMap: null, roughnessMap: null, metalnessMap: null, aoMap: null };
  }

  const rand = seededRand(seed);
  const isBurned = condition === 'burned';
  const isRusty = condition === 'rusty' || condition === 'wrecked' || condition === 'shot';

  const baseCol = new THREE.Color(baseColor);
  if (isBurned) {
    baseCol.set('#1C1917');
  } else if (wear > 0.35) {
    // Sun-bleached UV fade without turning everything beige
    baseCol.lerp(new THREE.Color('#D4CBB8'), Math.min(0.24, (wear - 0.35) * 0.34));
  }

  ctx.fillStyle = `#${baseCol.getHexString()}`;
  ctx.fillRect(0, 0, size, size);

  const baseRough = isBurned ? 232 : Math.round(THREE.MathUtils.clamp(0.18 + wear * 0.38, 0.16, 0.85) * 255);
  rCtx.fillStyle = `rgb(${baseRough},${baseRough},${baseRough})`;
  rCtx.fillRect(0, 0, size, size);

  const baseMetal = isBurned ? 40 : isRusty ? 85 : 135;
  mCtx.fillStyle = `rgb(${baseMetal},${baseMetal},${baseMetal})`;
  mCtx.fillRect(0, 0, size, size);

  aCtx.fillStyle = '#FFFFFF';
  aCtx.fillRect(0, 0, size, size);

  hCtx.fillStyle = '#808080';
  hCtx.fillRect(0, 0, size, size);

  // 1. Crisp micro-grain metallic flake & subtle multi-octave sun oxidation (no blurry circular blobs)
  const grainSize = 256;
  const [gc, gCtx] = makeCanvas(grainSize, grainSize);
  if (gc && gCtx) {
    const gImg = gCtx.createImageData(grainSize, grainSize);
    for (let y = 0; y < grainSize; y++) {
      for (let x = 0; x < grainSize; x++) {
        const n = fbm2D(x * 0.05, y * 0.05, 3, seed);
        const micro = (hash2D(x, y, seed + 5) - 0.5) * 0.18;
        const v = THREE.MathUtils.clamp(128 + (n - 0.5) * 26 + micro * 85, 92, 165);
        const idx = (y * grainSize + x) * 4;
        gImg.data[idx] = v;
        gImg.data[idx + 1] = v;
        gImg.data[idx + 2] = v;
        gImg.data[idx + 3] = 36;
      }
    }
    gCtx.putImageData(gImg, 0, 0);
    const pat = ctx.createPattern(gc, 'repeat');
    if (pat) {
      ctx.save();
      ctx.globalCompositeOperation = 'overlay';
      ctx.fillStyle = pat;
      ctx.fillRect(0, 0, size, size);
      ctx.restore();
    }
  }

  // 2. Bus transit stripe OR Tanker horizontal hazard/weld bands
  if (isBus && !isBurned) {
    ctx.fillStyle = stripeColor || '#3D7E72';
    ctx.fillRect(0, size * 0.58, size, size * 0.095);
    ctx.fillStyle = 'rgba(244, 232, 200, 0.72)';
    ctx.fillRect(0, size * 0.573, size, 5);
    ctx.fillRect(0, size * 0.675, size, 5);
  }

  if (isTanker && !isBurned) {
    // Circumferential weld seams & subtle weathered fuel drip streaks
    for (const wx of [size * 0.33, size * 0.66]) {
      ctx.fillStyle = 'rgba(40, 28, 20, 0.42)';
      ctx.fillRect(wx - 3, 0, 6, size);
      hCtx.fillStyle = '#B8B8B8';
      hCtx.fillRect(wx - 2, 0, 4, size);
      aCtx.fillStyle = 'rgba(135, 135, 135, 0.5)';
      aCtx.fillRect(wx - 5, 0, 10, size);
    }
    // Crisp vertical fuel/oil streaks below top hatch zone
    for (let s = 0; s < 16; s++) {
      const sx = size * (0.12 + rand() * 0.76);
      const sy = size * (0.08 + rand() * 0.18);
      const sh = size * (0.28 + rand() * 0.45);
      const sw = 3 + rand() * 7;
      const sg = ctx.createLinearGradient(sx, sy, sx, sy + sh);
      sg.addColorStop(0, 'rgba(22, 18, 14, 0.42)');
      sg.addColorStop(0.5, 'rgba(35, 28, 20, 0.18)');
      sg.addColorStop(1, 'rgba(35, 28, 20, 0)');
      ctx.fillStyle = sg;
      ctx.fillRect(sx, sy, sw, sh);

      rCtx.fillStyle = 'rgba(95, 95, 95, 0.45)';
      rCtx.fillRect(sx, sy, sw, sh);
    }
  }

  // 3. Fine realistic chipped-paint & seam rust along lower sills & wheel arches (NO giant blurry or embossed polygons!)
  const rustAmount = isBurned ? 0.55 : isRusty ? 0.42 : Math.max(0, wear - 0.3) * 0.65;
  if (rustAmount > 0.04) {
    const chipClusters = Math.round(18 + rustAmount * 42);
    for (let k = 0; k < chipClusters; k++) {
      const cx = rand() * size;
      // Concentrate along bottom 14% (sills/fender lips) and occasional small seam specks
      const cy = k % 5 === 0 ? size * (0.55 + rand() * 0.38) : size * (0.86 + rand() * 0.13);
      const pts = 6;
      const baseR = 3 + rand() * (7 + rustAmount * 9);

      const drawJaggedPoly = (targetCtx, scale, fill) => {
        targetCtx.fillStyle = fill;
        targetCtx.beginPath();
        for (let p = 0; p < pts; p++) {
          const ang = (p / pts) * Math.PI * 2;
          const r = baseR * scale * (0.5 + hash2D(k * 7 + p, seed, 3) * 0.75);
          const px = cx + Math.cos(ang) * r * (1.4 + (k % 2) * 0.4);
          const py = cy + Math.sin(ang) * r * 0.55;
          if (p === 0) targetCtx.moveTo(px, py);
          else targetCtx.lineTo(px, py);
        }
        targetCtx.closePath();
        targetCtx.fill();
      };

      drawJaggedPoly(ctx, 1.05, 'rgba(58, 52, 46, 0.55)');
      drawJaggedPoly(ctx, 0.85, k % 3 === 0 ? '#73381D' : '#572C18');
      drawJaggedPoly(ctx, 0.42, '#442415');

      drawJaggedPoly(rCtx, 1.0, 'rgb(228,228,228)');
      drawJaggedPoly(mCtx, 1.0, 'rgb(70,70,70)');
      drawJaggedPoly(aCtx, 1.0, 'rgba(145, 145, 145, 0.55)');
    }
  }

  // 4. Crisp subtle hairline scratches & key scrapes
  const scratchCount = Math.round(wear * 32 + (isRusty ? 20 : 6));
  for (let s = 0; s < scratchCount; s++) {
    const sx = rand() * size;
    const sy = size * (0.32 + rand() * 0.64);
    const len = 10 + rand() * 44;
    const ang = (rand() - 0.5) * 0.24;
    const ex = sx + Math.cos(ang) * len;
    const ey = sy + Math.sin(ang) * len;

    ctx.strokeStyle = s % 3 === 0 ? 'rgba(175, 178, 182, 0.42)' : 'rgba(65, 48, 34, 0.35)';
    ctx.lineWidth = 0.9 + rand() * 0.8;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(ex, ey);
    ctx.stroke();

    rCtx.strokeStyle = 'rgb(180,180,180)';
    rCtx.lineWidth = 1.4;
    rCtx.beginPath();
    rCtx.moveTo(sx, sy);
    rCtx.lineTo(ex, ey);
    rCtx.stroke();

    hCtx.strokeStyle = '#626262';
    hCtx.lineWidth = 1.2;
    hCtx.beginPath();
    hCtx.moveTo(sx, sy);
    hCtx.lineTo(ex, ey);
    hCtx.stroke();
  }

  // 5. Lower rocker shadow AO
  const aoBottom = aCtx.createLinearGradient(0, size * 0.86, 0, size);
  aoBottom.addColorStop(0, 'rgba(120,120,120,0)');
  aoBottom.addColorStop(1, 'rgba(55,55,55,0.5)');
  aCtx.fillStyle = aoBottom;
  aCtx.fillRect(0, size * 0.86, size, size * 0.14);

  // 6. Scorch soot patches for burned wrecks
  if (isBurned) {
    for (let b = 0; b < 64; b++) {
      const bx = rand() * size;
      const by = rand() * size;
      const br = 24 + rand() * 76;
      const sg = ctx.createRadialGradient(bx, by, 2, bx, by, br);
      sg.addColorStop(0, 'rgba(10, 9, 8, 0.72)');
      sg.addColorStop(1, 'rgba(10, 9, 8, 0)');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = maxAniso;

  const roughnessMap = new THREE.CanvasTexture(rc);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.anisotropy = maxAniso;

  const metalnessMap = new THREE.CanvasTexture(mc);
  metalnessMap.wrapS = THREE.RepeatWrapping;
  metalnessMap.wrapT = THREE.RepeatWrapping;
  metalnessMap.anisotropy = maxAniso;

  const aoMap = new THREE.CanvasTexture(ac);
  aoMap.wrapS = THREE.RepeatWrapping;
  aoMap.wrapT = THREE.RepeatWrapping;
  aoMap.anisotropy = maxAniso;

  const normalMap = heightCanvasToNormalMap(hc, 0.7, maxAniso);

  return { map, normalMap, roughnessMap, metalnessMap, aoMap };
}

/**
 * Creates a procedural vehicle license plate material via CanvasTexture.
 */
export function createLicensePlateMaterial(plateText = 'MRG 402', isSoftwareGl = false) {
  const [c, ctx] = makeCanvas(256, 64);
  if (!c || !ctx) {
    return new THREE.MeshStandardMaterial({ color: '#E5DEC9', roughness: 0.5 });
  }
  ctx.fillStyle = '#EAE2CC';
  ctx.fillRect(0, 0, 256, 64);
  ctx.fillStyle = '#2B5B73';
  ctx.fillRect(0, 0, 34, 64);
  ctx.strokeStyle = '#2A251D';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 252, 60);

  ctx.fillStyle = '#F2E5CE';
  ctx.font = 'bold 14px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('M', 17, 38);

  ctx.fillStyle = '#1B1A17';
  ctx.font = 'bold 34px monospace';
  ctx.textBaseline = 'middle';
  ctx.fillText(plateText, 144, 34);

  ctx.fillStyle = 'rgba(176, 142, 92, 0.18)';
  ctx.fillRect(0, 46, 256, 18);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: tex,
    roughness: isSoftwareGl ? 0.55 : 0.45,
    metalness: 0.15,
  });
}

/**
 * Creates a procedural bus route destination board material via CanvasTexture.
 */
export function createBusRouteSignMaterial(routeText = '42  AL-MANARA / MID') {
  const [c, ctx] = makeCanvas(512, 96);
  if (!c || !ctx) {
    return new THREE.MeshStandardMaterial({ color: '#222222', emissive: '#FFB347' });
  }
  ctx.fillStyle = '#141513';
  ctx.fillRect(0, 0, 512, 96);
  ctx.strokeStyle = '#3B3D38';
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, 504, 88);

  ctx.fillStyle = '#D9822B';
  ctx.fillRect(14, 14, 92, 68);
  ctx.fillStyle = '#15120E';
  ctx.font = 'bold 46px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(routeText.slice(0, 2).trim(), 60, 50);

  ctx.fillStyle = '#FFBF66';
  ctx.font = 'bold 28px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(routeText.slice(2).trim(), 124, 50);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: tex,
    emissive: new THREE.Color('#FF9F38'),
    emissiveMap: tex,
    emissiveIntensity: 0.35,
    roughness: 0.35,
    metalness: 0.1,
  });
}

/**
 * Procedural ADR orange hazard plate (e.g., 30 / 1203 gasoline) for fuel tankers.
 */
function createAdrPlateMaterial(maxAniso) {
  const [c, ctx] = makeCanvas(256, 176);
  if (!c || !ctx) return new THREE.MeshStandardMaterial({ color: '#E86A17', roughness: 0.48 });

  ctx.fillStyle = '#E86A17';
  ctx.fillRect(0, 0, 256, 176);
  ctx.strokeStyle = '#161513';
  ctx.lineWidth = 12;
  ctx.strokeRect(6, 6, 244, 164);
  ctx.fillStyle = '#161513';
  ctx.fillRect(6, 84, 244, 10);

  ctx.font = 'bold 58px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('30', 128, 46);
  ctx.fillText('1203', 128, 134);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return new THREE.MeshStandardMaterial({ color: 0xffffff, map: tex, roughness: 0.45, metalness: 0.2 });
}

/**
 * Procedural red diamond Flammableplacard ("ОГНЕОПАСНО / 3").
 */
function createFlammableDiamondMaterial(maxAniso) {
  const [c, ctx] = makeCanvas(256, 256);
  if (!c || !ctx) return new THREE.MeshStandardMaterial({ color: '#D13022', roughness: 0.48 });

  ctx.fillStyle = '#C92C1E';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = '#F2EAD7';
  ctx.lineWidth = 8;
  ctx.strokeRect(14, 14, 228, 228);

  // Stylized flame icon at top
  ctx.fillStyle = '#141210';
  ctx.beginPath();
  ctx.moveTo(128, 36);
  ctx.quadraticCurveTo(156, 70, 144, 98);
  ctx.quadraticCurveTo(132, 114, 128, 116);
  ctx.quadraticCurveTo(106, 104, 112, 74);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#F6F1E6';
  ctx.fillRect(18, 114, 220, 42);
  ctx.fillStyle = '#141210';
  ctx.font = 'bold 23px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('ОГНЕОПАСНО', 128, 135);

  ctx.fillStyle = '#F6F1E6';
  ctx.font = 'bold 48px monospace';
  ctx.fillText('3', 128, 202);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return new THREE.MeshStandardMaterial({ color: 0xffffff, map: tex, roughness: 0.48, metalness: 0.12 });
}

function createContactShadowTexture() {
  const [c, ctx] = makeCanvas(128, 128);
  if (!c || !ctx) return null;
  const g = ctx.createRadialGradient(64, 64, 10, 64, 64, 62);
  g.addColorStop(0, 'rgba(20, 15, 9, 0.74)');
  g.addColorStop(0.65, 'rgba(20, 15, 9, 0.38)');
  g.addColorStop(1, 'rgba(20, 15, 9, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Builds and caches shared materials for tires, wheels, trims, interiors, metals, rust, hazards, and lights.
 * @param {THREE.WebGLRenderer | null} [renderer=null]
 * @param {boolean} [isSoftwareGl=false]
 */
export function getSharedVehicleMaterials(renderer = null, isSoftwareGl = false, options = {}) {
  const { enableTransmission = true, enableClearcoat = false } = options;
  const cacheKey = renderer || sharedPoolByRenderer;
  const existing = sharedPoolByRenderer.get(cacheKey);
  if (
    existing &&
    existing.isSoftwareGl === isSoftwareGl &&
    existing.enableTransmission === enableTransmission &&
    existing.enableClearcoat === enableClearcoat
  ) {
    return existing;
  }

  const maxAniso = renderer ? Math.min(8, renderer.capabilities.getMaxAnisotropy()) : 1;
  const micro = createMicroGrainMaps(maxAniso, isSoftwareGl);
  const tireSidewallTex = createTireSidewallMap(maxAniso, isSoftwareGl);
  const shadowTex = createContactShadowTexture();

  // Molded rubber carcass (NO noise bump fur — clean molded rubber + world-space lower dust shader!)
  const tireRubberMat = new THREE.MeshStandardMaterial({
    color: tireSidewallTex ? 0xffffff : '#1D1E20',
    map: tireSidewallTex,
    roughness: 0.86,
    metalness: 0.04,
  });
  applyWorldDustShader(tireRubberMat, { dust: 0.28, dustMaxY: 0.9, dustColor: '#B89B6C' });

  const tireTreadMat = new THREE.MeshStandardMaterial({
    color: '#191A1C',
    roughness: 0.88,
    metalness: 0.04,
  });
  applyWorldDustShader(tireTreadMat, { dust: 0.32, dustMaxY: 0.9, dustColor: '#B89B6C' });

  const alloyRimMat = new THREE.MeshStandardMaterial({
    color: '#CFD5DA',
    roughness: 0.2,
    metalness: 0.9,
  });

  const steelRimMat = new THREE.MeshStandardMaterial({
    color: '#7E858C',
    roughness: 0.42,
    metalness: 0.72,
  });

  const heavyRimMat = new THREE.MeshStandardMaterial({
    color: '#8C9298',
    roughness: 0.38,
    metalness: 0.76,
    bumpMap: micro.bumpMap,
    bumpScale: 0.004,
  });

  const scorchedRimMat = new THREE.MeshStandardMaterial({
    color: '#2A2421',
    roughness: 0.88,
    metalness: 0.35,
  });

  const brakeRotorMat = new THREE.MeshStandardMaterial({
    color: '#91979D',
    roughness: 0.32,
    metalness: 0.84,
  });

  const caliperMat = new THREE.MeshStandardMaterial({
    color: '#B53324',
    roughness: 0.44,
    metalness: 0.34,
  });

  const chromeMat = new THREE.MeshStandardMaterial({
    color: '#EEF2F5',
    roughness: 0.1,
    metalness: 0.96,
  });

  const mirrorGlassMat = enableClearcoat && !isSoftwareGl
    ? new THREE.MeshPhysicalMaterial({
        color: '#DCE5E9',
        roughness: 0.03,
        metalness: 0.98,
        clearcoat: 1.0,
      })
    : new THREE.MeshStandardMaterial({
        color: '#DCE5E9',
        roughness: 0.04,
        metalness: 0.96,
      });

  const trimPlasticMat = new THREE.MeshStandardMaterial({
    color: '#1D1E21',
    bumpMap: micro.bumpMap,
    bumpScale: 0.006,
    roughness: 0.82,
    metalness: 0.05,
  });

  const rubberGasketMat = new THREE.MeshStandardMaterial({
    color: '#121315',
    roughness: 0.94,
    metalness: 0.02,
  });

  const wheelWellMat = new THREE.MeshStandardMaterial({
    color: '#101112',
    roughness: 0.95,
    metalness: 0.04,
    side: THREE.DoubleSide,
  });

  const undercarriageMat = new THREE.MeshStandardMaterial({
    color: '#242527',
    roughness: 0.82,
    metalness: 0.45,
  });

  const brushedSteelMat = new THREE.MeshStandardMaterial({
    color: '#9BA2A8',
    bumpMap: micro.bumpMap,
    bumpScale: 0.005,
    roughness: 0.36,
    metalness: 0.86,
  });

  const rustySteelMat = new THREE.MeshStandardMaterial({
    color: '#6C3D26',
    bumpMap: micro.bumpMap,
    bumpScale: 0.015,
    roughness: 0.86,
    metalness: 0.34,
  });

  const exhaustMat = new THREE.MeshStandardMaterial({
    color: '#736E66',
    roughness: 0.48,
    metalness: 0.72,
  });

  const suspensionSpringMat = new THREE.MeshStandardMaterial({
    color: '#A84A24',
    roughness: 0.46,
    metalness: 0.52,
  });

  const interiorDarkMat = new THREE.MeshStandardMaterial({
    color: '#1B1D20',
    bumpMap: micro.bumpMap,
    bumpScale: 0.005,
    roughness: 0.86,
    metalness: 0.05,
  });

  const interiorSeatMat = new THREE.MeshStandardMaterial({
    color: '#2A292C',
    bumpMap: micro.bumpMap,
    bumpScale: 0.009,
    roughness: 0.9,
    metalness: 0.02,
  });

  const busSeatMat = new THREE.MeshStandardMaterial({
    color: '#2F5568',
    roughness: 0.84,
    metalness: 0.05,
  });

  const busHandrailMat = new THREE.MeshStandardMaterial({
    color: '#E2A634',
    roughness: 0.34,
    metalness: 0.55,
  });

  const cinderBlockMat = new THREE.MeshStandardMaterial({
    color: '#968F82',
    bumpMap: micro.bumpMap,
    bumpScale: 0.02,
    roughness: 0.94,
    metalness: 0.02,
  });

  const badgeMat = new THREE.MeshStandardMaterial({
    color: '#E6EBEF',
    roughness: 0.14,
    metalness: 0.94,
  });

  const busStepMat = new THREE.MeshStandardMaterial({
    color: '#343638',
    roughness: 0.86,
    metalness: 0.22,
  });

  const adrPlateMat = createAdrPlateMaterial(maxAniso);
  const flammableDiamondMat = createFlammableDiamondMaterial(maxAniso);

  const contactShadowMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.62,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });

  // Base intact/legacy glass slots kept for compatibility with bus.js or fallbacks
  const useTransmission = !isSoftwareGl && enableTransmission;
  const glassIntactMat = useTransmission || (enableClearcoat && !isSoftwareGl)
    ? new THREE.MeshPhysicalMaterial({
        color: '#CBE2DD',
        metalness: 0.12,
        roughness: 0.04,
        envMapIntensity: 1.35,
        transmission: useTransmission ? 0.88 : 0,
        transparent: true,
        opacity: useTransmission ? 1.0 : 0.38,
        ior: 1.5,
        thickness: useTransmission ? 0.01 : 0,
        attenuationColor: new THREE.Color('#B5DBD0'),
        attenuationDistance: 0.45,
        clearcoat: enableClearcoat && !isSoftwareGl ? 1.0 : 0.0,
        clearcoatRoughness: 0.04,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    : new THREE.MeshStandardMaterial({
        color: '#CBE2DD',
        metalness: 0.18,
        roughness: 0.08,
        envMapIntensity: 1.35,
        transparent: true,
        opacity: 0.38,
        depthWrite: false,
        side: THREE.DoubleSide,
      });

  const glassCrackedMat = glassIntactMat;
  const glassShotMat = glassIntactMat;

  const paintCache = new Map();

  const pool = {
    isSoftwareGl,
    enableTransmission,
    enableClearcoat,
    maxAniso,
    microGrainMap: micro.map,
    microBumpMap: micro.bumpMap,
    tireRubberMat,
    tireTreadMat,
    tireSidewallMat: tireRubberMat,
    alloyRimMat,
    steelRimMat,
    heavyRimMat,
    scorchedRimMat,
    brakeRotorMat,
    caliperMat,
    chromeMat,
    mirrorGlassMat,
    trimPlasticMat,
    rubberGasketMat,
    wheelWellMat,
    undercarriageMat,
    brushedSteelMat,
    rustySteelMat,
    exhaustMat,
    suspensionSpringMat,
    interiorDarkMat,
    interiorSeatMat,
    busSeatMat,
    busHandrailMat,
    cinderBlockMat,
    badgeMat,
    busStepMat,
    adrPlateMat,
    flammableDiamondMat,
    contactShadowMat,
    glassIntactMat,
    glassCrackedMat,
    glassShotMat,
    paintCache,
    glassCache: new Map(),
    plateMat: createLicensePlateMaterial('DXB 748', isSoftwareGl),
    heavyPlateMat: createLicensePlateMaterial('TRK 904', isSoftwareGl),
    busPlateMat: createLicensePlateMaterial('BUS 104', isSoftwareGl),
    busRouteMat: createBusRouteSignMaterial('42  AL-MANARA / MID'),
  };

  sharedPoolByRenderer.set(cacheKey, pool);
  return pool;
}

/**
 * Creates and caches a physically-based vehicle paint material with 1024px PBR maps + world-space dust shader.
 */
export function createPaintMaterial(options, sharedPool) {
  const {
    color = '#3A6588',
    wear = 0.25,
    dust = Math.min(1, 0.15 + wear * 0.65),
    condition = 'intact',
    isBus = false,
    isTanker = false,
    stripeColor = '#468376',
    seed = 101,
    dustMaxY = 1.65,
  } = options;

  const wearBucket = Math.round(THREE.MathUtils.clamp(wear, 0, 1) * 5);
  const dustBucket = Math.round(THREE.MathUtils.clamp(dust, 0, 1) * 5);
  const key = `${color}_${condition}_${wearBucket}_${dustBucket}_${isBus ? 1 : 0}_${isTanker ? 1 : 0}`;
  if (sharedPool.paintCache.has(key)) {
    return sharedPool.paintCache.get(key);
  }

  const isIntact = condition === 'intact' || condition === 'open_door';
  const isBurned = condition === 'burned';
  const isOldOrRusty = !isIntact;

  const effWear = isBurned
    ? 1.0
    : condition === 'rusty' || condition === 'wrecked' || condition === 'shot'
      ? Math.max(0.62, wear)
      : condition === 'overturned'
        ? Math.max(0.48, wear)
        : wear;

  const maps = createPaintPBRMaps({
    baseColor: color,
    wear: effWear,
    condition,
    isBus,
    isTanker,
    stripeColor,
    seed,
    maxAniso: sharedPool.maxAniso,
    isSoftwareGl: sharedPool.isSoftwareGl,
  });

  const useClearcoat = Boolean(sharedPool.enableClearcoat) && !isOldOrRusty && !sharedPool.isSoftwareGl;
  const commonPaintOpts = {
    color: maps.map ? 0xffffff : new THREE.Color(color),
    map: maps.map,
    normalMap: maps.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: maps.roughnessMap,
    metalnessMap: maps.metalnessMap,
    aoMap: maps.aoMap,
    aoMapIntensity: 0.72,
    metalness: isBurned ? 0.15 : isOldOrRusty ? 0.25 : 0.55,
    roughness: isBurned ? 0.92 : isOldOrRusty ? 0.68 : 0.36,
  };
  const mat = useClearcoat
    ? new THREE.MeshPhysicalMaterial({
        ...commonPaintOpts,
        clearcoat: Math.max(0.15, 0.75 * (1 - effWear * 0.65)),
        clearcoatRoughness: 0.18 + effWear * 0.32,
      })
    : new THREE.MeshStandardMaterial(commonPaintOpts);

  applyWorldDustShader(mat, { dust, dustMaxY, dustColor: '#C8A978' });

  sharedPool.paintCache.set(key, mat);
  return mat;
}

/**
 * Updates shader uniform uDustLevel on any vehicle group dynamically without rebuilding meshes.
 */
export function setVehicleDustLevel(vehicleRoot, dustLevel) {
  if (!vehicleRoot) return;
  const clamped = THREE.MathUtils.clamp(dustLevel, 0, 1);
  vehicleRoot.traverse((obj) => {
    if (obj.isMesh && obj.material) {
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (m.userData?.dustUniforms?.uDustLevel) {
          m.userData.dustUniforms.uDustLevel.value = clamped;
        }
      }
    }
  });
}

/**
 * Creates per-vehicle light lens materials so headlights & taillights can be toggled independently.
 */
export function createVehicleLightMaterials(lightsOn = false, condition = 'intact') {
  const broken = condition === 'burned';
  const headlightMat = new THREE.MeshStandardMaterial({
    color: broken ? '#2B2927' : '#F4EEDB',
    emissive: broken ? '#000000' : '#FFE7B3',
    emissiveIntensity: broken ? 0 : lightsOn ? 2.1 : 0.12,
    roughness: broken ? 0.85 : 0.08,
    metalness: 0.2,
  });

  const taillightMat = new THREE.MeshStandardMaterial({
    color: broken ? '#2D201E' : '#961C15',
    emissive: broken ? '#000000' : '#E62B1D',
    emissiveIntensity: broken ? 0 : lightsOn ? 1.25 : 0.16,
    roughness: broken ? 0.85 : 0.2,
    metalness: 0.15,
  });

  const indicatorMat = new THREE.MeshStandardMaterial({
    color: broken ? '#3A2E20' : '#E0841B',
    emissive: broken ? '#000000' : '#EB7E14',
    emissiveIntensity: broken ? 0 : lightsOn ? 0.55 : 0.08,
    roughness: 0.24,
    metalness: 0.1,
  });

  return { headlightMat, taillightMat, indicatorMat };
}
