import * as THREE from 'three';
import { heightCanvasToNormalMap } from './materials.js';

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

/**
 * Pure algorithmic crack & Voronoi shatter network generator (works in Node tests & browser).
 * Enforces:
 * - 8-16 branching radial cracks per impact tapering from 3px to 0.5px with trajectory noise
 * - Broken polygonal concentric arcs spanning partial sectors with gaps
 * - Crack-vs-crack intersection termination via spatial occupancy grid
 * - Edge-hugging relief cracks and corner chips near glass borders
 * - Voronoi granule tessellation + irregular dropout holes for tempered side/rear glass
 *
 * @param {number} size Texture resolution (e.g. 512)
 * @param {number} impacts Number of bullet/blunt impacts
 * @param {number} seed Deterministic random seed
 * @param {object} [options]
 */
export function generateCrackNetwork(size = 512, impacts = 2, seed = 101, options = {}) {
  const {
    glassType = 'laminated', // 'laminated' | 'tempered'
    mode = impacts > 0 ? 'cracked' : 'intact', // 'intact' | 'cracked' | 'shattered' | 'missing'
    strength = 1.0,
    bulletHoles = true,
  } = options;

  const rand = seededRand(seed + impacts * 97);
  const clampedImpacts = mode === 'intact' ? 0 : Math.max(1, Math.min(8, Math.round(impacts || 1)));
  const effStrength = THREE.MathUtils.clamp(strength, 0.35, 1.8);

  const impactPoints = [];
  const polylines = []; // { pts: {x,y}[], widthStart, widthEnd, alpha, dusty, impactId }
  const edgeChips = []; // { x, y, r }
  const holeRegions = []; // { cx, cy, rx, ry, poly: {x,y}[] }
  const voronoiSeeds = []; // { x, y, dropped: boolean }

  if (mode === 'intact') {
    return {
      size,
      glassType,
      mode,
      impactPoints,
      polylines,
      edgeChips,
      holeRegions,
      voronoiSeeds,
      stoppedByIntersection: 0,
    };
  }

  // Spatial occupancy grid so radial cracks stop cleanly when hitting a crack from another impact
  const gridDim = 128;
  const grid = new Int16Array(gridDim * gridDim);
  let stoppedByIntersection = 0;

  const markCell = (x, y, crackTag) => {
    const gx = Math.max(0, Math.min(gridDim - 1, Math.floor((x / size) * gridDim)));
    const gy = Math.max(0, Math.min(gridDim - 1, Math.floor((y / size) * gridDim)));
    const idx = gy * gridDim + gx;
    const prev = grid[idx];
    if (prev !== 0 && prev !== crackTag) {
      return prev;
    }
    grid[idx] = crackTag;
    return 0;
  };

  // Generate impact centers
  for (let i = 0; i < clampedImpacts; i++) {
    const margin = size * 0.14;
    const cx = margin + rand() * (size - margin * 2);
    const cy = margin + rand() * (size - margin * 2);
    const coreR = (size * 0.018 + rand() * size * 0.016) * effStrength;
    const maxReach = (size * (mode === 'shattered' ? 0.56 : 0.36) + rand() * size * 0.18) * effStrength;
    impactPoints.push({
      id: i + 1,
      x: cx,
      y: cy,
      coreR,
      holeR: bulletHoles ? Math.max(3, size * 0.0085 * effStrength) : 0,
      maxReach,
    });
  }

  // Build radial branching cracks + jagged partial concentric chords for each impact
  let crackCounter = 1;
  for (const imp of impactPoints) {
    const rayCount = 8 + Math.floor(rand() * 9); // 8..16 radial cracks
    const rayAngles = [];
    for (let r = 0; r < rayCount; r++) {
      const baseAngle = (r / rayCount) * Math.PI * 2 + (rand() - 0.5) * (Math.PI / rayCount) * 1.15;
      rayAngles.push(baseAngle);
    }
    rayAngles.sort((a, b) => a - b);

    const rayReached = [];

    for (let r = 0; r < rayAngles.length; r++) {
      const tag = crackCounter++;
      let ang = rayAngles[r];
      const targetLen = imp.maxReach * (0.38 + rand() * 0.65);
      const stepLen = Math.max(4, size * 0.016);
      const pts = [{ x: imp.x, y: imp.y }];
      let px = imp.x;
      let py = imp.y;
      let traveled = 0;
      let hitBorder = false;

      while (traveled < targetLen) {
        ang += (rand() - 0.5) * 0.22;
        px += Math.cos(ang) * stepLen;
        py += Math.sin(ang) * stepLen;
        traveled += stepLen;

        // Check glass frame border collision -> turn slightly along border & create edge chip
        if (px <= 4 || px >= size - 4 || py <= 4 || py >= size - 4) {
          px = THREE.MathUtils.clamp(px, 3, size - 3);
          py = THREE.MathUtils.clamp(py, 3, size - 3);
          pts.push({ x: px, y: py });
          hitBorder = true;
          edgeChips.push({ x: px, y: py, r: 3 + rand() * 6 });
          break;
        }

        // Only stop against cracks from a DIFFERENT impact (or after leaving own immediate core)
        if (traveled > imp.coreR * 1.8) {
          const hit = markCell(px, py, imp.id);
          if (hit !== 0 && hit !== imp.id) {
            pts.push({ x: px, y: py });
            stoppedByIntersection++;
            break;
          }
        } else {
          markCell(px, py, imp.id);
        }

        pts.push({ x: px, y: py });

        // Occasional secondary fork crack branching off main radial ray
        if (traveled > imp.coreR * 2.2 && traveled < targetLen * 0.78 && rand() < 0.14) {
          const forkPts = [{ x: px, y: py }];
          let fx = px;
          let fy = py;
          let fAng = ang + (rand() > 0.5 ? 1 : -1) * (0.28 + rand() * 0.38);
          const forkLen = (targetLen - traveled) * (0.35 + rand() * 0.45);
          let fDist = 0;
          while (fDist < forkLen) {
            fAng += (rand() - 0.5) * 0.24;
            fx += Math.cos(fAng) * stepLen;
            fy += Math.sin(fAng) * stepLen;
            fDist += stepLen;
            if (fx <= 3 || fx >= size - 3 || fy <= 3 || fy >= size - 3) break;
            const hitFork = markCell(fx, fy, imp.id);
            if (hitFork !== 0 && hitFork !== imp.id) {
              forkPts.push({ x: fx, y: fy });
              stoppedByIntersection++;
              break;
            }
            forkPts.push({ x: fx, y: fy });
          }
          if (forkPts.length > 1) {
            polylines.push({
              pts: forkPts,
              widthStart: 1.6,
              widthEnd: 0.45,
              alpha: 0.72,
              dusty: rand() < 0.4,
              impactId: imp.id,
              tag,
            });
          }
        }
      }

      rayReached.push({ angle: rayAngles[r], len: traveled });
      if (pts.length > 1) {
        polylines.push({
          pts,
          widthStart: 2.8 * Math.min(1.25, effStrength),
          widthEnd: 0.5,
          alpha: 0.94,
          dusty: rand() < 0.55,
          impactId: imp.id,
          tag,
        });
      }

      // Edge-hugging relief crack along window gasket border
      if (hitBorder) {
        const isHoriz = py <= 5 || py >= size - 5;
        const dir = rand() > 0.5 ? 1 : -1;
        const edgePts = [{ x: px, y: py }];
        let ex = px;
        let ey = py;
        const eSteps = 3 + Math.floor(rand() * 4);
        for (let es = 0; es < eSteps; es++) {
          if (isHoriz) {
            ex = THREE.MathUtils.clamp(ex + dir * (10 + rand() * 14), 2, size - 2);
            ey = THREE.MathUtils.clamp(ey + (ey < size / 2 ? 1 : -1) * rand() * 5, 2, size - 2);
          } else {
            ey = THREE.MathUtils.clamp(ey + dir * (10 + rand() * 14), 2, size - 2);
            ex = THREE.MathUtils.clamp(ex + (ex < size / 2 ? 1 : -1) * rand() * 5, 2, size - 2);
          }
          edgePts.push({ x: ex, y: ey });
        }
        polylines.push({
          pts: edgePts,
          widthStart: 1.8,
          widthEnd: 0.6,
          alpha: 0.8,
          dusty: true,
          impactId: imp.id,
          tag,
        });
      }
    }

    // Irregular broken polygonal arcs between neighboring radial rays (partial sectors with gaps!)
    const ringCount = mode === 'shattered' ? 5 : 3;
    for (let ring = 1; ring <= ringCount; ring++) {
      const baseRad = imp.coreR * 1.45 + ring * (imp.maxReach * 0.16) + (rand() - 0.5) * 6;
      for (let r = 0; r < rayReached.length; r++) {
        // Skip some sectors for organic asymmetry
        if (rand() < (ring > 2 ? 0.52 : 0.3)) continue;
        const a0 = rayReached[r].angle;
        const a1 = r + 1 < rayReached.length ? rayReached[r + 1].angle : rayReached[0].angle + Math.PI * 2;
        if (rayReached[r].len < baseRad * 0.85) continue;

        const r0 = baseRad * (0.88 + rand() * 0.24);
        const r1 = baseRad * (0.88 + rand() * 0.24);
        const midA = (a0 + a1) * 0.5;
        const rMid = (r0 + r1) * 0.5 + (rand() - 0.5) * 7;

        const arcPts = [
          { x: imp.x + Math.cos(a0) * r0, y: imp.y + Math.sin(a0) * r0 },
          { x: imp.x + Math.cos(midA) * rMid, y: imp.y + Math.sin(midA) * rMid },
          { x: imp.x + Math.cos(a1) * r1, y: imp.y + Math.sin(a1) * r1 },
        ];
        // Keep inside canvas
        if (arcPts.some((p) => p.x < 2 || p.x > size - 2 || p.y < 2 || p.y > size - 2)) continue;
        polylines.push({
          pts: arcPts,
          widthStart: Math.max(0.7, 1.9 - ring * 0.25),
          widthEnd: Math.max(0.5, 1.2 - ring * 0.2),
          alpha: Math.max(0.45, 0.9 - ring * 0.1),
          dusty: ring <= 2 && rand() < 0.5,
          impactId: imp.id,
          tag: crackCounter++,
        });
      }
    }
  }

  // Tempered glass: generate jittered Voronoi granule seeds + irregular dropout hole clusters
  if (glassType === 'tempered' || mode === 'missing') {
    const gridN = mode === 'missing' ? 14 : 18;
    const cellW = size / gridN;
    for (let gy = 0; gy < gridN; gy++) {
      for (let gx = 0; gx < gridN; gx++) {
        const vx = (gx + 0.18 + rand() * 0.64) * cellW;
        const vy = (gy + 0.18 + rand() * 0.64) * cellW;
        const borderDist = Math.min(vx, vy, size - vx, size - vy) / size;
        let dropped = false;

        if (mode === 'missing') {
          // Leave only jagged edge remnants near the rubber gasket border
          dropped = borderDist > 0.08 + rand() * 0.05;
        } else if (mode === 'shattered') {
          // Dropout clusters centered around impact points
          for (const imp of impactPoints) {
            const d = Math.hypot(vx - imp.x, vy - imp.y);
            if (d < imp.maxReach * 0.55 && rand() < 0.58) {
              dropped = true;
              break;
            }
          }
        }
        voronoiSeeds.push({ x: vx, y: vy, dropped });
      }
    }

    if (mode === 'shattered' || mode === 'missing') {
      if (mode === 'missing') {
        const poly = [];
        const steps = 20;
        for (let i = 0; i < steps; i++) {
          const a = (i / steps) * Math.PI * 2;
          const rx = size * (0.41 + rand() * 0.06);
          const ry = size * (0.41 + rand() * 0.06);
          poly.push({ x: size * 0.5 + Math.cos(a) * rx, y: size * 0.5 + Math.sin(a) * ry });
        }
        holeRegions.push({ cx: size * 0.5, cy: size * 0.5, poly });
      } else {
        for (const imp of impactPoints) {
          const poly = [];
          const steps = 12;
          for (let i = 0; i < steps; i++) {
            const a = (i / steps) * Math.PI * 2;
            const r = imp.maxReach * (0.28 + rand() * 0.26);
            poly.push({
              x: THREE.MathUtils.clamp(imp.x + Math.cos(a) * r, 10, size - 10),
              y: THREE.MathUtils.clamp(imp.y + Math.sin(a) * r, 10, size - 10),
            });
          }
          holeRegions.push({ cx: imp.x, cy: imp.y, poly });
        }
      }
    }
  }

  return {
    size,
    glassType,
    mode,
    impactPoints,
    polylines,
    edgeChips,
    holeRegions,
    voronoiSeeds,
    stoppedByIntersection,
  };
}

/**
 * Draws a tapered, multi-layer crack polyline onto albedo, alpha, roughness, and height canvases.
 */
function drawCrackSegment(albedoCtx, alphaCtx, roughCtx, heightCtx, poly) {
  const pts = poly.pts;
  if (pts.length < 2) return;
  const totalSegs = pts.length - 1;

  for (let i = 0; i < totalSegs; i++) {
    const p0 = pts[i];
    const p1 = pts[i + 1];
    const t = i / totalSegs;
    const w = THREE.MathUtils.lerp(poly.widthStart, poly.widthEnd, t);
    const a = poly.alpha * (1 - t * 0.42);

    // 1. Light specular fracture halo on albedo + alpha
    albedoCtx.strokeStyle = `rgba(232, 244, 246, ${a * 0.85})`;
    albedoCtx.lineWidth = w * 1.4;
    albedoCtx.lineCap = 'round';
    albedoCtx.beginPath();
    albedoCtx.moveTo(p0.x, p0.y);
    albedoCtx.lineTo(p1.x, p1.y);
    albedoCtx.stroke();

    // Dark shadow & dust inside deepest crack groove
    if (poly.dusty && w > 0.9) {
      albedoCtx.strokeStyle = `rgba(54, 46, 36, ${a * 0.55})`;
      albedoCtx.lineWidth = Math.max(0.5, w * 0.45);
      albedoCtx.beginPath();
      albedoCtx.moveTo(p0.x + 0.6, p0.y + 0.6);
      albedoCtx.lineTo(p1.x + 0.6, p1.y + 0.6);
      albedoCtx.stroke();
    }

    // Alpha visibility of damage layer (thin rays stay subtly visible, thick cracks fully opaque scatter)
    const alphaGray = Math.round(THREE.MathUtils.clamp(a * 255, 65, 255));
    alphaCtx.strokeStyle = `rgb(${alphaGray},${alphaGray},${alphaGray})`;
    alphaCtx.lineWidth = Math.max(0.8, w * 1.45);
    alphaCtx.lineCap = 'round';
    alphaCtx.beginPath();
    alphaCtx.moveTo(p0.x, p0.y);
    alphaCtx.lineTo(p1.x, p1.y);
    alphaCtx.stroke();

    // Roughness boost along fracture
    roughCtx.strokeStyle = 'rgb(235,235,235)';
    roughCtx.lineWidth = Math.max(1.2, w * 1.8);
    roughCtx.lineCap = 'round';
    roughCtx.beginPath();
    roughCtx.moveTo(p0.x, p0.y);
    roughCtx.lineTo(p1.x, p1.y);
    roughCtx.stroke();

    // Asymmetric bevel on height canvas so normalMap renders bright edge + dark shadow edge!
    heightCtx.strokeStyle = '#E8E8E8';
    heightCtx.lineWidth = Math.max(1, w * 1.3);
    heightCtx.beginPath();
    heightCtx.moveTo(p0.x - 0.7, p0.y - 0.7);
    heightCtx.lineTo(p1.x - 0.7, p1.y - 0.7);
    heightCtx.stroke();

    heightCtx.strokeStyle = '#181818';
    heightCtx.lineWidth = Math.max(0.8, w * 0.9);
    heightCtx.beginPath();
    heightCtx.moveTo(p0.x + 0.7, p0.y + 0.7);
    heightCtx.lineTo(p1.x + 0.7, p1.y + 0.7);
    heightCtx.stroke();
  }
}

/**
 * Generates procedural PBR maps (map, alphaMap, roughnessMap, normalMap, cutoutAlphaMap) for cracked/shattered glass.
 *
 * @param {number} [size=512]
 * @param {number} [impacts=2]
 * @param {number} [seed=101]
 * @param {object} [options]
 */
export function createCrackTexture(size = 512, impacts = 2, seed = 101, options = {}) {
  const {
    glassType = 'laminated',
    mode = impacts > 0 ? 'cracked' : 'intact',
    strength = 1.0,
    bulletHoles = true,
    maxAniso = 1,
  } = options;

  const network = generateCrackNetwork(size, impacts, seed, {
    glassType,
    mode,
    strength,
    bulletHoles,
  });

  const [albedoC, albedoCtx] = makeCanvas(size, size);
  const [alphaC, alphaCtx] = makeCanvas(size, size);
  const [roughC, roughCtx] = makeCanvas(size, size);
  const [heightC, heightCtx] = makeCanvas(size, size);
  const [cutoutC, cutoutCtx] = makeCanvas(size, size);

  if (!albedoC || !albedoCtx || !alphaC || !alphaCtx || !roughC || !roughCtx || !heightC || !heightCtx || !cutoutC || !cutoutCtx) {
    return {
      network,
      map: null,
      alphaMap: null,
      roughnessMap: null,
      normalMap: null,
      cutoutAlphaMap: null,
    };
  }

  // Base states
  albedoCtx.fillStyle = '#DCEAE8';
  albedoCtx.fillRect(0, 0, size, size);

  alphaCtx.fillStyle = '#000000'; // 0 = intact glass visible cleanly underneath
  alphaCtx.fillRect(0, 0, size, size);

  roughCtx.fillStyle = '#181818';
  roughCtx.fillRect(0, 0, size, size);

  heightCtx.fillStyle = '#808080';
  heightCtx.fillRect(0, 0, size, size);

  cutoutCtx.fillStyle = '#FFFFFF'; // white = solid glass present
  cutoutCtx.fillRect(0, 0, size, size);

  if (mode !== 'intact') {
    // 1. Subtle edge dust / milky delamination around windshield borders (laminated triplex aging)
    if (glassType === 'laminated') {
      const edgeGrad = alphaCtx.createRadialGradient(size * 0.5, size * 0.5, size * 0.34, size * 0.5, size * 0.5, size * 0.68);
      edgeGrad.addColorStop(0, 'rgba(255,255,255,0)');
      edgeGrad.addColorStop(1, 'rgba(215,215,215,0.22)');
      alphaCtx.fillStyle = edgeGrad;
      alphaCtx.fillRect(0, 0, size, size);

      const dustyEdge = albedoCtx.createRadialGradient(size * 0.5, size * 0.5, size * 0.34, size * 0.5, size * 0.5, size * 0.68);
      dustyEdge.addColorStop(0, 'rgba(225,222,210,0)');
      dustyEdge.addColorStop(1, 'rgba(232,228,214,0.65)');
      albedoCtx.fillStyle = dustyEdge;
      albedoCtx.fillRect(0, 0, size, size);
    }

    // 2. Tempered glass Voronoi granule lattice (5-15mm shatter dice pattern!)
    if (glassType === 'tempered' && network.voronoiSeeds.length > 0 && (mode === 'shattered' || mode === 'missing' || impacts >= 2)) {
      const voroSize = Math.min(256, size);
      const scale = size / voroSize;
      const vImg = albedoCtx.createImageData(voroSize, voroSize);
      const vaImg = alphaCtx.createImageData(voroSize, voroSize);
      const vhImg = heightCtx.createImageData(voroSize, voroSize);
      const vcImg = cutoutCtx.createImageData(voroSize, voroSize);
      const seeds = network.voronoiSeeds;

      for (let py = 0; py < voroSize; py++) {
        for (let px = 0; px < voroSize; px++) {
          const sx = px * scale;
          const sy = py * scale;
          let d1 = 1e9;
          let d2 = 1e9;
          let bestIdx = 0;
          for (let s = 0; s < seeds.length; s++) {
            const dx = sx - seeds[s].x;
            const dy = sy - seeds[s].y;
            const d = dx * dx + dy * dy;
            if (d < d1) {
              d2 = d1;
              d1 = d;
              bestIdx = s;
            } else if (d < d2) {
              d2 = d;
            }
          }
          const edgeDist = Math.sqrt(d2) - Math.sqrt(d1);
          const isEdge = edgeDist < 2.8;
          const dropped = seeds[bestIdx].dropped;
          const idx = (py * voroSize + px) * 4;

          // Keep un-fractured zones crystal clear (0 alpha), concentrating Voronoi lattice near impact craters
          let minImpDist = 1e9;
          let maxLocalReach = size * 0.45;
          for (const imp of network.impactPoints) {
            const d = Math.hypot(sx - imp.x, sy - imp.y);
            if (d < minImpDist) {
              minImpDist = d;
              maxLocalReach = imp.maxReach * 1.05;
            }
          }
          const nearImpact = mode === 'missing' ? 1 : Math.max(0, 1 - minImpDist / Math.max(40, maxLocalReach));

          if (dropped) {
            // Dropped out hole in tempered window
            vcImg.data[idx] = 0;
            vcImg.data[idx + 1] = 0;
            vcImg.data[idx + 2] = 0;
            vcImg.data[idx + 3] = 255;

            vaImg.data[idx] = 0;
            vaImg.data[idx + 1] = 0;
            vaImg.data[idx + 2] = 0;
            vaImg.data[idx + 3] = 255;
          } else {
            vcImg.data[idx] = 255;
            vcImg.data[idx + 1] = 255;
            vcImg.data[idx + 2] = 255;
            vcImg.data[idx + 3] = 255;

            const edgeAlpha = isEdge ? Math.round(185 * (0.28 + 0.72 * nearImpact)) : 0;
            const fillAlpha = nearImpact > 0.35 ? Math.round((nearImpact - 0.35) * 48) : 0;
            const frost = Math.min(220, edgeAlpha + fillAlpha);
            vaImg.data[idx] = frost;
            vaImg.data[idx + 1] = frost;
            vaImg.data[idx + 2] = frost;
            vaImg.data[idx + 3] = 255;

            const col = isEdge ? 242 : 206;
            vImg.data[idx] = col;
            vImg.data[idx + 1] = col + 4;
            vImg.data[idx + 2] = col + 5;
            vImg.data[idx + 3] = 255;

            const hv = isEdge ? 40 : 128;
            vhImg.data[idx] = hv;
            vhImg.data[idx + 1] = hv;
            vhImg.data[idx + 2] = hv;
            vhImg.data[idx + 3] = 255;
          }
        }
      }

      const [tmpC, tmpCtx] = makeCanvas(voroSize, voroSize);
      if (tmpC && tmpCtx) {
        tmpCtx.putImageData(vImg, 0, 0);
        albedoCtx.drawImage(tmpC, 0, 0, size, size);

        tmpCtx.putImageData(vaImg, 0, 0);
        alphaCtx.drawImage(tmpC, 0, 0, size, size);

        tmpCtx.putImageData(vhImg, 0, 0);
        heightCtx.drawImage(tmpC, 0, 0, size, size);

        tmpCtx.putImageData(vcImg, 0, 0);
        cutoutCtx.drawImage(tmpC, 0, 0, size, size);

        roughCtx.drawImage(alphaC, 0, 0, size, size);
      }
    }

    // 3. Draw radial & concentric fracture lines
    for (const poly of network.polylines) {
      drawCrackSegment(albedoCtx, alphaCtx, roughCtx, heightCtx, poly);
    }

    // 4. Frosted crushed impact core + dark bullet entry hole
    for (const imp of network.impactPoints) {
      const crGrad = alphaCtx.createRadialGradient(imp.x, imp.y, 1, imp.x, imp.y, imp.coreR);
      crGrad.addColorStop(0, 'rgb(255,255,255)');
      crGrad.addColorStop(0.55, 'rgb(225,225,225)');
      crGrad.addColorStop(1, 'rgb(0,0,0)');
      alphaCtx.fillStyle = crGrad;
      alphaCtx.beginPath();
      alphaCtx.arc(imp.x, imp.y, imp.coreR, 0, Math.PI * 2);
      alphaCtx.fill();

      const wGrad = albedoCtx.createRadialGradient(imp.x, imp.y, 1, imp.x, imp.y, imp.coreR);
      wGrad.addColorStop(0, 'rgba(246, 250, 252, 0.96)');
      wGrad.addColorStop(0.6, 'rgba(220, 232, 234, 0.72)');
      wGrad.addColorStop(1, 'rgba(220, 232, 234, 0)');
      albedoCtx.fillStyle = wGrad;
      albedoCtx.beginPath();
      albedoCtx.arc(imp.x, imp.y, imp.coreR, 0, Math.PI * 2);
      albedoCtx.fill();

      roughCtx.fillStyle = crGrad;
      roughCtx.beginPath();
      roughCtx.arc(imp.x, imp.y, imp.coreR, 0, Math.PI * 2);
      roughCtx.fill();

      if (imp.holeR > 0) {
        // Dark bullet penetration point with bright crushed rim
        albedoCtx.fillStyle = '#0D1012';
        albedoCtx.beginPath();
        albedoCtx.arc(imp.x, imp.y, imp.holeR, 0, Math.PI * 2);
        albedoCtx.fill();

        if (glassType === 'tempered') {
          cutoutCtx.fillStyle = '#000000';
          cutoutCtx.beginPath();
          cutoutCtx.arc(imp.x, imp.y, imp.holeR * 1.15, 0, Math.PI * 2);
          cutoutCtx.fill();
        }
      }
    }

    // 5. Border chips
    for (const chip of network.edgeChips) {
      albedoCtx.fillStyle = 'rgba(235, 242, 244, 0.88)';
      albedoCtx.beginPath();
      albedoCtx.arc(chip.x, chip.y, chip.r, 0, Math.PI * 2);
      albedoCtx.fill();

      alphaCtx.fillStyle = 'rgb(210,210,210)';
      alphaCtx.beginPath();
      alphaCtx.arc(chip.x, chip.y, chip.r, 0, Math.PI * 2);
      alphaCtx.fill();
    }

    // Ensure dropped regions in tempered glass stay transparent on the damage layer too
    if (glassType === 'tempered' && (mode === 'shattered' || mode === 'missing')) {
      alphaCtx.globalCompositeOperation = 'multiply';
      alphaCtx.drawImage(cutoutC, 0, 0);
      alphaCtx.globalCompositeOperation = 'source-over';
    }
  }

  const map = new THREE.CanvasTexture(albedoC);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAniso;

  const alphaMap = new THREE.CanvasTexture(alphaC);
  alphaMap.anisotropy = maxAniso;

  const roughnessMap = new THREE.CanvasTexture(roughC);
  roughnessMap.anisotropy = maxAniso;

  const cutoutAlphaMap = new THREE.CanvasTexture(cutoutC);
  cutoutAlphaMap.anisotropy = maxAniso;

  const normalMap = heightCanvasToNormalMap(heightC, 2.4, maxAniso);

  return {
    network,
    map,
    alphaMap,
    roughnessMap,
    normalMap,
    cutoutAlphaMap,
  };
}

/**
 * Creates a cached 2-layer glass material pair:
 * - baseMat: Layer 1 physical transmissive/tinted optical glass (with hole cutouts when tempered glass drops out)
 * - damageMat: Layer 2 fracture overlay mesh (1.5mm offset) with normalMap + roughnessMap + alphaMap
 */
export function getLayeredGlassMaterials(sharedPool, options = {}) {
  const {
    glassType = 'laminated',
    mode = 'intact',
    impacts = 0,
    strength = 1.0,
    seed = 101,
  } = options;

  const isSoftwareGl = Boolean(sharedPool?.isSoftwareGl);
  const maxAniso = sharedPool?.maxAniso || 1;
  const effMode = impacts <= 0 && mode === 'cracked' ? 'intact' : mode;
  const key = `glass_${glassType}_${effMode}_${impacts}_${Math.round(strength * 10)}_${seed}_${isSoftwareGl ? 1 : 0}`;

  if (sharedPool?.glassCache?.has(key)) {
    return sharedPool.glassCache.get(key);
  }

  const crackData =
    effMode === 'intact'
      ? null
      : createCrackTexture(512, impacts, seed, {
          glassType,
          mode: effMode,
          strength,
          bulletHoles: true,
          maxAniso,
        });

  const hasCutoutHoles = Boolean(
    crackData?.cutoutAlphaMap && glassType === 'tempered' && (effMode === 'shattered' || effMode === 'missing'),
  );
  const useTransmission = !isSoftwareGl && !hasCutoutHoles && sharedPool?.enableTransmission !== false;

  // Layer 1: Optical glass
  const baseMat = new THREE.MeshPhysicalMaterial({
    color: '#CFE6E0',
    metalness: 0.12,
    roughness: effMode === 'intact' ? 0.04 : 0.07,
    envMapIntensity: 1.35,
    transmission: useTransmission ? 0.9 : 0,
    transparent: true,
    opacity: useTransmission ? 1.0 : 0.38,
    ior: 1.5,
    thickness: useTransmission ? 0.01 : 0,
    attenuationColor: new THREE.Color('#AFDCD0'),
    attenuationDistance: 0.4,
    clearcoat: isSoftwareGl ? 0.0 : 1.0,
    clearcoatRoughness: 0.04,
    alphaMap: hasCutoutHoles ? crackData.cutoutAlphaMap : null,
    alphaTest: hasCutoutHoles ? 0.35 : 0,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  // Layer 2: Damage fracture overlay (1-2mm in front of Layer 1)
  let damageMat = null;
  if (crackData && crackData.alphaMap) {
    damageMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: crackData.map,
      alphaMap: crackData.alphaMap,
      roughnessMap: crackData.roughnessMap,
      normalMap: crackData.normalMap,
      normalScale: new THREE.Vector2(1.6, 1.6),
      roughness: 0.65,
      metalness: 0.08,
      clearcoat: 0.45,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      side: THREE.DoubleSide,
    });
  }

  const pair = { baseMat, damageMat, crackData };
  if (sharedPool?.glassCache) {
    sharedPool.glassCache.set(key, pair);
  }
  return pair;
}

/**
 * Offsets geometry vertices slightly outward along vertex normals so Layer 2 sits 1.5mm in front of Layer 1.
 */
export function offsetGeometryAlongNormal(geo, distance = 0.0015) {
  const clone = geo.clone();
  const pos = clone.attributes.position;
  let norm = clone.attributes.normal;
  if (!norm) {
    clone.computeVertexNormals();
    norm = clone.attributes.normal;
  }
  for (let i = 0; i < pos.count; i++) {
    pos.setXYZ(
      i,
      pos.getX(i) + norm.getX(i) * distance,
      pos.getY(i) + norm.getY(i) * distance,
      pos.getZ(i) + norm.getZ(i) * distance,
    );
  }
  pos.needsUpdate = true;
  return clone;
}

/**
 * Builds a 2-layer glass mesh group from an array of geometries (`[{ geo, glassType, impacts, seed }]`).
 */
export function buildLayeredGlassGroup(panes, sharedPool, options = {}) {
  const { condition = 'intact', globalImpacts = null, globalSeed = 101 } = options;
  const group = new THREE.Group();
  group.name = 'glass';

  if (condition === 'burned') {
    for (const p of panes) p.geo.dispose();
    return group;
  }

  let defaultMode = 'intact';
  let defaultImpacts = 0;
  if (condition === 'shot') {
    defaultMode = 'shattered';
    defaultImpacts = 3;
  } else if (condition === 'wrecked') {
    defaultMode = 'cracked';
    defaultImpacts = 2;
  }

  if (typeof globalImpacts === 'number') {
    if (globalImpacts <= 0) {
      defaultMode = 'intact';
      defaultImpacts = 0;
    } else if (globalImpacts >= 4) {
      defaultMode = 'shattered';
      defaultImpacts = globalImpacts;
    } else {
      defaultMode = 'cracked';
      defaultImpacts = globalImpacts;
    }
  }

  panes.forEach((p, idx) => {
    const mode = p.mode || defaultMode;
    const impacts = typeof p.impacts === 'number' ? p.impacts : defaultImpacts;
    const seed = (p.seed ?? globalSeed) + idx * 71;
    const mats = getLayeredGlassMaterials(sharedPool, {
      glassType: p.glassType || 'laminated',
      mode,
      impacts,
      strength: p.strength || 1.0,
      seed,
    });

    const baseMesh = new THREE.Mesh(p.geo, mats.baseMat);
    baseMesh.renderOrder = 2;
    group.add(baseMesh);

    if (mats.damageMat) {
      const dmgGeo = offsetGeometryAlongNormal(p.geo, 0.005);
      const dmgMesh = new THREE.Mesh(dmgGeo, mats.damageMat);
      dmgMesh.renderOrder = 3;
      group.add(dmgMesh);
    }
  });

  return group;
}
