import {
  BUILDINGS,
  CONTAINERS,
  MAP_HALF_D,
  MAP_HALF_W,
  PALETTE,
  PASSABLE_ROOMS,
  PERIMETER_WALLS,
  VEHICLES,
  ZONES,
} from '../map/layout';

export interface OperativeMinimapMarker {
  id: string;
  callsign: string;
  team: 'ct' | 't';
  x: number;
  z: number;
  yaw: number;
  alive: boolean;
}

export interface MinimapDrawOptions {
  playerX: number;
  playerZ: number;
  playerYaw: number;
  showAllLabels: boolean;
  highlightZone?: string;
  operatives?: OperativeMinimapMarker[];
}

export function worldToMapCanvas(
  wx: number,
  wz: number,
  w: number,
  h: number,
  pad = 12,
): { x: number; y: number } {
  const usableW = w - pad * 2;
  const usableH = h - pad * 2;
  const nx = (wx + MAP_HALF_W) / (MAP_HALF_W * 2);
  const nz = (wz + MAP_HALF_D) / (MAP_HALF_D * 2);
  return {
    x: pad + nx * usableW,
    y: pad + nz * usableH,
  };
}

export function mapCanvasToWorld(
  cx: number,
  cy: number,
  w: number,
  h: number,
  pad = 12,
): { x: number; z: number } {
  const usableW = w - pad * 2;
  const usableH = h - pad * 2;
  const nx = Math.max(0, Math.min(1, (cx - pad) / usableW));
  const nz = Math.max(0, Math.min(1, (cy - pad) / usableH));
  return {
    x: nx * (MAP_HALF_W * 2) - MAP_HALF_W,
    z: nz * (MAP_HALF_D * 2) - MAP_HALF_D,
  };
}

const staticLayerCache = new Map<string, HTMLCanvasElement>();

function drawStaticMinimapLayer(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  showAllLabels: boolean,
  highlightZone?: string,
): void {
  const pad = showAllLabels ? 24 : 8;
  const scaleX = (w - pad * 2) / (MAP_HALF_W * 2);
  const scaleZ = (h - pad * 2) / (MAP_HALF_D * 2);

  const toX = (wx: number) => pad + (wx + MAP_HALF_W) * scaleX;
  const toY = (wz: number) => pad + (wz + MAP_HALF_D) * scaleZ;

  // Background blueprint grid
  ctx.fillStyle = '#121518';
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = 'rgba(212, 180, 131, 0.08)';
  ctx.lineWidth = 1;
  for (let gx = -80; gx <= 80; gx += 16) {
    const px = toX(gx);
    ctx.beginPath();
    ctx.moveTo(px, pad);
    ctx.lineTo(px, h - pad);
    ctx.stroke();
  }
  for (let gz = -60; gz <= 60; gz += 15) {
    const py = toY(gz);
    ctx.beginPath();
    ctx.moveTo(pad, py);
    ctx.lineTo(w - pad, py);
    ctx.stroke();
  }

  // Playable street base
  ctx.fillStyle = '#2B3036';
  ctx.fillRect(toX(-72), toY(-54), 144 * scaleX, 108 * scaleZ);

  // Zone highlights matching the blueprint colors
  const drawZoneBox = (
    minX: number,
    maxX: number,
    minZ: number,
    maxZ: number,
    fill: string,
    stroke: string,
  ) => {
    const rx = toX(minX);
    const ry = toY(minZ);
    const rw = (maxX - minX) * scaleX;
    const rh = (maxZ - minZ) * scaleZ;
    ctx.fillStyle = fill;
    ctx.fillRect(rx, ry, rw, rh);
    ctx.strokeStyle = stroke;
    ctx.lineWidth = showAllLabels ? 2 : 1.2;
    ctx.strokeRect(rx, ry, rw, rh);
  };

  // T Spawn (Orange)
  drawZoneBox(-71, -45, -12, 36.5, 'rgba(224, 139, 54, 0.14)', PALETTE.tSpawnOrange);
  // CT Spawn (Cyan)
  drawZoneBox(41, 70, -13.5, 11.5, 'rgba(88, 166, 216, 0.16)', PALETTE.ctSpawnCyan);
  // A Site (Red)
  drawZoneBox(18, 53, -51.5, -20.5, 'rgba(217, 72, 43, 0.2)', PALETTE.siteARed);
  // B Site (Blue)
  drawZoneBox(34, 65.5, 17, 49.5, 'rgba(62, 111, 181, 0.2)', PALETTE.siteBBlue);

  // A Site Podium & B Site Podium
  drawZoneBox(31, 39, -39, -31, 'rgba(217, 72, 43, 0.35)', '#FF6B4A');
  drawZoneBox(39, 49, 27, 37, 'rgba(62, 111, 181, 0.35)', '#6DA3F0');

  // Sewers underground dashed path
  ctx.save();
  ctx.strokeStyle = 'rgba(130, 198, 165, 0.75)';
  ctx.lineWidth = Math.max(2, 3.8 * scaleX);
  ctx.setLineDash([5, 4]);
  ctx.beginPath();
  ctx.moveTo(toX(-24), toY(41));
  ctx.lineTo(toX(15), toY(41));
  ctx.stroke();
  ctx.restore();

  // Dark Building Blocks (matching schematic dark blocks)
  ctx.fillStyle = '#14171B';
  ctx.strokeStyle = '#6A7178';
  ctx.lineWidth = 1;
  for (const b of BUILDINGS) {
    if (b.baseY && b.baseY > 2) continue;
    const bx = toX(b.x - b.w / 2);
    const bz = toY(b.z - b.d / 2);
    const bw = b.w * scaleX;
    const bd = b.d * scaleZ;
    ctx.fillRect(bx, bz, bw, bd);
    ctx.strokeRect(bx, bz, bw, bd);
  }

  for (const r of PASSABLE_ROOMS) {
    ctx.fillStyle = '#1D2228';
    ctx.strokeStyle = '#8C969E';
    ctx.fillRect(toX(r.x - r.w / 2), toY(r.z - r.d / 2), r.w * scaleX, r.d * scaleZ);
    ctx.strokeRect(toX(r.x - r.w / 2), toY(r.z - r.d / 2), r.w * scaleX, r.d * scaleZ);
  }

  // Perimeter walls
  ctx.fillStyle = '#474C52';
  for (const wItem of PERIMETER_WALLS) {
    ctx.fillRect(
      toX(wItem.x - wItem.w / 2),
      toY(wItem.z - wItem.d / 2),
      Math.max(1.5, wItem.w * scaleX),
      Math.max(1.5, wItem.d * scaleZ),
    );
  }

  // Containers
  for (const c of CONTAINERS) {
    ctx.save();
    ctx.translate(toX(c.x), toY(c.z));
    ctx.rotate(-c.rotY);
    ctx.fillStyle = c.color;
    ctx.fillRect((-2.45 * scaleX) / 2, (-c.length * scaleZ) / 2, 2.45 * scaleX, c.length * scaleZ);
    ctx.restore();
  }

  // Vehicles (cars & Mid bus)
  for (const v of VEHICLES) {
    ctx.save();
    ctx.translate(toX(v.x), toY(v.z));
    ctx.rotate(-v.rotY);
    const vw = (v.type === 'bus' ? 2.6 : 1.9) * scaleX;
    const vl = (v.type === 'bus' ? 10.4 : 4.3) * scaleZ;
    ctx.fillStyle = v.type === 'bus' ? '#C48A3B' : '#7C848C';
    ctx.fillRect(-vw / 2, -vl / 2, vw, vl);
    ctx.strokeStyle = '#1C1F22';
    ctx.lineWidth = 0.8;
    ctx.strokeRect(-vw / 2, -vl / 2, vw, vl);
    ctx.restore();
  }

  // A Site Crane Line & B Site Tanks
  ctx.strokeStyle = '#D4922A';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(toX(47), toY(-46));
  ctx.lineTo(toX(36), toY(-36));
  ctx.stroke();

  ctx.fillStyle = '#53687B';
  for (const [tx, tz, tr] of [
    [45, 20.5, 2.5],
    [58.5, 32, 3.0],
    [45, 44.5, 2.5],
  ]) {
    ctx.beginPath();
    ctx.arc(toX(tx), toY(tz), tr * scaleX, 0, Math.PI * 2);
    ctx.fill();
  }

  // Big Site Letters A and B
  ctx.font = `bold ${Math.round(showAllLabels ? 24 : 13)}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = PALETTE.siteARed;
  ctx.fillText('A', toX(43), toY(-35));
  ctx.fillStyle = PALETTE.siteBBlue;
  ctx.fillText('B', toX(44), toY(32));

  // Zone Text Labels
  const labelFontSize = showAllLabels ? 11 : 7.5;
  ctx.font = `600 ${labelFontSize}px sans-serif`;
  for (const z of ZONES) {
    if (!showAllLabels && (z.id === 'CONNECTOR' || z.id === 'ALLEY')) continue;
    const lx = toX(z.mapLabelPos.x);
    const ly = toY(z.mapLabelPos.z);
    if (z.id === 'A SITE' || z.id === 'B SITE') continue;
    ctx.fillStyle = z.id === highlightZone ? '#FFFFFF' : 'rgba(242, 226, 198, 0.85)';
    ctx.fillText(z.label, lx, ly);
  }

  if (showAllLabels) {
    ctx.font = '600 10px sans-serif';
    ctx.fillStyle = '#FF9076';
    ctx.fillText('A SITE', toX(43), toY(-29));
    ctx.fillStyle = '#88B8FA';
    ctx.fillText('B SITE', toX(44), toY(39));
    ctx.fillStyle = 'rgba(242, 226, 198, 0.78)';
    ctx.fillText('CONNECTOR', toX(-8), toY(-19));
    ctx.fillText('CONNECTOR', toX(5.2), toY(24.5));
  }
}

export function renderTacticalMinimap(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  opts: MinimapDrawOptions,
): void {
  const pad = opts.showAllLabels ? 24 : 8;
  const scaleX = (w - pad * 2) / (MAP_HALF_W * 2);
  const scaleZ = (h - pad * 2) / (MAP_HALF_D * 2);

  const toX = (wx: number) => pad + (wx + MAP_HALF_W) * scaleX;
  const toY = (wz: number) => pad + (wz + MAP_HALF_D) * scaleZ;

  const cacheKey = `${w}x${h}|${opts.showAllLabels ? 1 : 0}|${opts.highlightZone ?? ''}`;
  let cached = staticLayerCache.get(cacheKey);
  if (!cached && typeof document !== 'undefined') {
    cached = document.createElement('canvas');
    cached.width = w;
    cached.height = h;
    const bgCtx = cached.getContext('2d');
    if (bgCtx) {
      drawStaticMinimapLayer(bgCtx, w, h, opts.showAllLabels, opts.highlightZone);
      if (staticLayerCache.size > 16) staticLayerCache.clear();
      staticLayerCache.set(cacheKey, cached);
    }
  }

  if (cached) {
    ctx.drawImage(cached, 0, 0);
  } else {
    drawStaticMinimapLayer(ctx, w, h, opts.showAllLabels, opts.highlightZone);
  }

  // Player FOV Cone & Arrow Marker
  const px = toX(opts.playerX);
  const py = toY(opts.playerZ);
  // yaw = 0 looks toward -Z (up on map), yaw = -PI/2 looks toward +X (right on map)
  const canvasAngle = -opts.playerYaw - Math.PI / 2;

  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(canvasAngle);

  // View cone
  const coneGrad = ctx.createRadialGradient(0, 0, 2, 0, 0, opts.showAllLabels ? 44 : 26);
  coneGrad.addColorStop(0, 'rgba(245, 198, 108, 0.42)');
  coneGrad.addColorStop(1, 'rgba(245, 198, 108, 0)');
  ctx.fillStyle = coneGrad;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.arc(0, 0, opts.showAllLabels ? 44 : 26, -0.5, 0.5);
  ctx.closePath();
  ctx.fill();

  // Player chevron
  ctx.fillStyle = '#FFE08A';
  ctx.strokeStyle = '#18140E';
  ctx.lineWidth = 1.6;
  const r = opts.showAllLabels ? 7 : 5;
  ctx.beginPath();
  ctx.moveTo(r * 1.35, 0);
  ctx.lineTo(-r, -r * 0.85);
  ctx.lineTo(-r * 0.45, 0);
  ctx.lineTo(-r, r * 0.85);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.restore();

  // Deployed Operative Squad Markers
  if (opts.operatives && opts.operatives.length > 0) {
    const dotR = opts.showAllLabels ? 4.5 : 3;
    const lookLen = opts.showAllLabels ? 8 : 5;
    for (const op of opts.operatives) {
      if (!op.alive) continue;
      const ox = toX(op.x);
      const oy = toY(op.z);
      const fill = op.team === 'ct' ? PALETTE.ctSpawnCyan : PALETTE.tSpawnOrange;
      const dirX = Math.sin(op.yaw);
      const dirY = Math.cos(op.yaw);

      ctx.strokeStyle = fill;
      ctx.lineWidth = opts.showAllLabels ? 1.8 : 1.2;
      ctx.beginPath();
      ctx.moveTo(ox, oy);
      ctx.lineTo(ox + dirX * lookLen, oy + dirY * lookLen);
      ctx.stroke();

      ctx.fillStyle = fill;
      ctx.strokeStyle = '#121518';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(ox, oy, dotR, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      if (opts.showAllLabels) {
        ctx.font = '600 9px sans-serif';
        ctx.fillStyle = '#F2E5CE';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillText(op.callsign, ox, oy - dotR - 2);
      }
    }
  }
}
