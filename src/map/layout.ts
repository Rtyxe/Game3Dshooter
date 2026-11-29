/**
 * Tactical Desert FPS Map Layout (160m x 120m, center (0,0) = Mid)
 * Coordinate system: X = West (-80) -> East (+80), Z = North (-60) -> South (+60), Y = Up.
 * Matches the top-down schematic layout faithfully.
 */

export type ZoneId =
  | 'T SPAWN'
  | 'CT SPAWN'
  | 'MID'
  | 'A LONG'
  | 'B LONG'
  | 'A SITE'
  | 'B SITE'
  | 'CONNECTOR'
  | 'ALLEY'
  | 'SEWERS'
  | 'APARTMENTS';

export interface ZoneDefinition {
  id: ZoneId;
  label: string;
  accentColor: string;
  /** Bounds in XZ (and optional Y range for underground Sewers) */
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number; minY?: number; maxY?: number }[];
  /** Label anchor on tactical minimap */
  mapLabelPos: { x: number; z: number };
  /** Safe player teleport spawn inside this zone */
  teleport: { x: number; y: number; z: number; yaw: number };
}

export interface AABBCollider {
  id: string;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  tag?: 'wall' | 'building' | 'vehicle' | 'prop' | 'podium' | 'tank' | 'container';
}

export interface RampSurface {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  /** Axis along which height changes ('x' or 'z') */
  axis: 'x' | 'z';
  startY: number;
  endY: number;
  /** Optional: only active when player Y is within [activeMinY, activeMaxY] */
  activeMinY?: number;
  activeMaxY?: number;
}

export interface ElevatedDeck {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  topY: number;
  /** If true, acts as a solid floor only when player feet are >= topY - 0.6 */
  oneWayFromAbove?: boolean;
}

export interface TunnelVolume {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  floorY: number;
  ceilingY: number;
}

export interface BuildingPartSpec {
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  baseY?: number;
  paletteIndex: 0 | 1 | 2;
  hasParapet?: boolean;
  hasWindows?: boolean;
  windowSides?: ('N' | 'S' | 'E' | 'W')[];
  shutterColor?: 'teal' | 'blue' | 'wood';
  hasAwning?: 'N' | 'S' | 'E' | 'W';
  hasBalcony?: 'N' | 'S' | 'E' | 'W';
  rooftopProps?: ('ac' | 'tank' | 'dish' | 'antenna' | 'vent')[];
  signText?: string;
  signSide?: 'N' | 'S' | 'E' | 'W';
}

export interface PassableRoomSpec {
  id: string;
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  paletteIndex: 0 | 1 | 2;
  /** Doorway openings on walls: side + offset along wall + width */
  doors: { side: 'N' | 'S' | 'E' | 'W'; offset: number; width: number; height: number; arch?: boolean }[];
  interiorProps?: ('crates' | 'table' | 'lamp')[];
}

export type VehicleType =
  | 'sedan'
  | 'hatchback'
  | 'wagon'
  | 'pickup'
  | 'suv'
  | 'van'
  | 'truck'
  | 'cargo'
  | 'dump'
  | 'flatbed'
  | 'military'
  | 'jeep'
  | 'bus'
  | 'forklift'
  | 'excavator'
  | 'mixer'
  | 'tanker';
export type VehicleCondition = 'intact' | 'rusty' | 'wrecked' | 'shot' | 'overturned' | 'burned' | 'on_blocks' | 'open_door';

export interface VehiclePlacement {
  id: string;
  type: VehicleType;
  x: number;
  y?: number;
  z: number;
  rotY: number;
  color: string;
  condition: VehicleCondition;
  glassImpacts?: number;
}

export interface ContainerPlacement {
  id: string;
  x: number;
  y: number;
  z: number;
  rotY: number;
  length: 6 | 12; // 20ft (~6m) or 40ft (~12m)
  color: string;
  rusty?: boolean;
}

export const MAP_HALF_W = 80;
export const MAP_HALF_D = 60;

export const PALETTE = {
  sandstone: ['#D4B483', '#C9A56B', '#B98F58'] as const,
  ground: '#C2A06C',
  groundStain: '#8C7248',
  shadowJoint: '#8A6A3E',
  tealAccent: '#4F8A7B',
  blueAccent: '#3F6E8C',
  wood: '#7A5230',
  rustMetal: '#8B4A2B',
  oliveMetal: '#5A6B4E',
  blueMetal: '#3A5568',
  siteARed: '#D9482B',
  siteBBlue: '#3E6FB5',
  tSpawnOrange: '#E08B36',
  ctSpawnCyan: '#58A6D8',
  skyZenith: '#8EC5E8',
  skyHorizon: '#F2DDB0',
  sunLight: '#FFE2B0',
};

export const ZONES: ZoneDefinition[] = [
  {
    id: 'SEWERS',
    label: 'SEWERS',
    accentColor: '#699E8C',
    bounds: [{ minX: -25, maxX: 16, minZ: 36, maxZ: 45, minY: -5, maxY: -0.4 }],
    mapLabelPos: { x: -16, z: 45 },
    teleport: { x: -12, y: -3.2, z: 41, yaw: -Math.PI / 2 },
  },
  {
    id: 'T SPAWN',
    label: 'T SPAWN',
    accentColor: PALETTE.tSpawnOrange,
    bounds: [
      { minX: -72, maxX: -44, minZ: -12, maxZ: 37 },
    ],
    mapLabelPos: { x: -58, z: -2 },
    teleport: { x: -56, y: 0, z: 0, yaw: -Math.PI / 2 },
  },
  {
    id: 'CT SPAWN',
    label: 'CT SPAWN',
    accentColor: PALETTE.ctSpawnCyan,
    bounds: [{ minX: 40, maxX: 72, minZ: -15, maxZ: 13 }],
    mapLabelPos: { x: 56, z: 0 },
    teleport: { x: 52, y: 0, z: 0, yaw: Math.PI / 2 },
  },
  {
    id: 'A SITE',
    label: 'A SITE',
    accentColor: PALETTE.siteARed,
    bounds: [{ minX: 17, maxX: 54, minZ: -52, maxZ: -20 }],
    mapLabelPos: { x: 43, z: -35 },
    teleport: { x: 24, y: 0, z: -34, yaw: -Math.PI / 2 },
  },
  {
    id: 'B SITE',
    label: 'B SITE',
    accentColor: PALETTE.siteBBlue,
    bounds: [{ minX: 33, maxX: 67, minZ: 16, maxZ: 51 }],
    mapLabelPos: { x: 44, z: 32 },
    teleport: { x: 36, y: 0, z: 32, yaw: -Math.PI / 2 },
  },
  {
    id: 'APARTMENTS',
    label: 'APARTMENTS',
    accentColor: '#D4B483',
    bounds: [{ minX: -58, maxX: 15, minZ: -56, maxZ: -38.5 }],
    mapLabelPos: { x: -39, z: -45 },
    teleport: { x: -32, y: 0, z: -39.5, yaw: Math.PI },
  },
  {
    id: 'A LONG',
    label: 'A LONG',
    accentColor: '#DFB676',
    bounds: [
      { minX: -56, maxX: 18, minZ: -38.5, maxZ: -31 },
      { minX: -56, maxX: -45, minZ: -38.5, maxZ: -11 },
    ],
    mapLabelPos: { x: -24, z: -35 },
    teleport: { x: -49, y: 0, z: -34.5, yaw: -Math.PI / 2 },
  },
  {
    id: 'B LONG',
    label: 'B LONG',
    accentColor: '#DFB676',
    bounds: [
      { minX: -45, maxX: 34, minZ: 29, maxZ: 37 },
      { minX: -10, maxX: 26, minZ: 36, maxZ: 54, minY: -0.4, maxY: 12 },
    ],
    mapLabelPos: { x: -6, z: 33 },
    teleport: { x: -28, y: 0, z: 32.5, yaw: -Math.PI / 2 },
  },
  {
    id: 'ALLEY',
    label: 'ALLEY',
    accentColor: '#C9A56B',
    bounds: [{ minX: 7, maxX: 26, minZ: 5.5, maxZ: 22 }],
    mapLabelPos: { x: 14, z: 17.5 },
    teleport: { x: 13, y: 0, z: 17.5, yaw: Math.PI },
  },
  {
    id: 'CONNECTOR',
    label: 'CONNECTOR',
    accentColor: '#C9A56B',
    bounds: [
      { minX: -43, maxX: -33.5, minZ: -31, maxZ: -5.5 },
      { minX: -20, maxX: 5.5, minZ: -31, maxZ: -5.5 },
      { minX: -24, maxX: -19, minZ: 5.5, maxZ: 29.5 },
      { minX: 3, maxX: 7.5, minZ: 5.5, maxZ: 29.5 },
    ],
    mapLabelPos: { x: -36, z: -20 },
    teleport: { x: 5.2, y: 0, z: 17, yaw: 0 },
  },
  {
    id: 'MID',
    label: 'MID',
    accentColor: '#E5C48D',
    bounds: [
      { minX: -45, maxX: 40, minZ: -6, maxZ: 6 },
      { minX: 24, maxX: 36, minZ: -20, maxZ: 18 },
    ],
    mapLabelPos: { x: 0, z: 0 },
    teleport: { x: -16, y: 0, z: 0, yaw: -Math.PI / 2 },
  },
];

/**
 * Determine which named zone contains world position (x, y, z).
 */
export function getZoneAt(x: number, y: number, z: number): ZoneId {
  for (const zone of ZONES) {
    for (const b of zone.bounds) {
      if (x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ) {
        if (b.minY !== undefined && y < b.minY) continue;
        if (b.maxY !== undefined && y > b.maxY) continue;
        return zone.id;
      }
    }
  }
  return 'MID';
}

/**
 * Primary sandstone building blocks matching the dark blocks in the blueprint.
 * Placed carefully between Mid, A Long, B Long, Connectors, and Alley.
 */
export const BUILDINGS: BuildingPartSpec[] = [
  // Far West edge framing A Long West street
  {
    x: -60, z: -30, w: 9, d: 38, h: 9.5, paletteIndex: 1,
    hasParapet: true, hasWindows: true, windowSides: ['E'], shutterColor: 'teal',
    rooftopProps: ['ac', 'antenna'],
  },
  {
    x: -67.6, z: -15, w: 5.8, d: 12, h: 6.5, paletteIndex: 0,
    hasParapet: true, hasWindows: true, windowSides: ['E', 'S'], shutterColor: 'wood',
  },

  // APARTMENTS Complex (North of A Long)
  {
    x: -44, z: -47, w: 22, d: 12, h: 11.5, paletteIndex: 0,
    hasParapet: true, hasWindows: true, windowSides: ['S', 'W'], shutterColor: 'teal',
    hasBalcony: 'S', hasAwning: 'S', rooftopProps: ['dish', 'antenna', 'tank'],
    signText: 'AL-MANARA APTS', signSide: 'S',
  },
  {
    x: -20, z: -48, w: 24, d: 14, h: 13.0, paletteIndex: 2,
    hasParapet: true, hasWindows: true, windowSides: ['S'], shutterColor: 'blue',
    hasBalcony: 'S', rooftopProps: ['ac', 'dish', 'antenna'],
  },
  {
    x: 4, z: -46.5, w: 22, d: 11, h: 9.5, paletteIndex: 1,
    hasParapet: true, hasWindows: true, windowSides: ['S', 'E'], shutterColor: 'wood',
    hasBalcony: 'S', hasAwning: 'S', rooftopProps: ['ac', 'tank'],
  },

  // NW Block Left of NW Connector (upper part; lower part has passable corner shop)
  {
    x: -42, z: -24.5, w: 7, d: 13, h: 9.0, paletteIndex: 1,
    hasParapet: true, hasWindows: true, windowSides: ['N', 'W', 'E'], shutterColor: 'blue',
    rooftopProps: ['ac', 'dish'],
  },

  // NW Block Right of NW Connector
  {
    x: -27, z: -19.5, w: 14, d: 23, h: 10.5, paletteIndex: 0,
    hasParapet: true, hasWindows: true, windowSides: ['N', 'S', 'W', 'E'], shutterColor: 'teal',
    hasAwning: 'S', rooftopProps: ['ac', 'tank', 'antenna'],
    signText: 'SOUK AL-SHAMS', signSide: 'S',
  },
  {
    x: -27, z: -13.5, w: 9, d: 9, h: 3.6, baseY: 10.52, paletteIndex: 2,
    hasParapet: true, hasWindows: true, windowSides: ['S', 'W'], shutterColor: 'wood',
    rooftopProps: ['dish'],
  },

  // North-Center Upper Left (framed by A Long & Z-connector)
  {
    x: -9, z: -26.5, w: 11.5, d: 9.5, h: 7.5, paletteIndex: 2,
    hasParapet: true, hasWindows: true, windowSides: ['N', 'S', 'W'], shutterColor: 'blue',
    rooftopProps: ['ac'],
  },
  // North-Center Upper Right (overlooks A Long & A approach)
  {
    x: 9, z: -24.5, w: 16, d: 13, h: 10.5, paletteIndex: 0,
    hasParapet: true, hasWindows: true, windowSides: ['N', 'E', 'W'], shutterColor: 'teal',
    hasBalcony: 'N', rooftopProps: ['ac', 'vent', 'dish'],
  },
  // North-Center Lower (faces Mid)
  {
    x: -7, z: -11.5, w: 15, d: 10.5, h: 11.0, paletteIndex: 1,
    hasParapet: true, hasWindows: true, windowSides: ['S', 'N'], shutterColor: 'wood',
    hasAwning: 'S', rooftopProps: ['tank', 'antenna'],
    signText: 'CAFE SAHARA', signSide: 'S',
  },

  // North-East Tall Landmark Building (Mid-East to A Site approach)
  {
    x: 15, z: -12, w: 19, d: 11.5, h: 12.5, paletteIndex: 2,
    hasParapet: true, hasWindows: true, windowSides: ['S', 'E', 'W'], shutterColor: 'teal',
    hasBalcony: 'S', rooftopProps: ['ac', 'dish', 'antenna'],
  },
  {
    x: 18, z: -12, w: 8, d: 8, h: 3.2, baseY: 12.52, paletteIndex: 0,
    hasParapet: true, hasWindows: true, windowSides: ['S', 'E'], shutterColor: 'blue',
  },

  // SW Block (South of Mid, Left of SW Passage; upper floor sits cleanly above passable shop)
  {
    x: -33.5, z: 13.5, w: 19, d: 15, h: 9.5, paletteIndex: 0,
    hasParapet: true, hasWindows: true, windowSides: ['N', 'W', 'E'], shutterColor: 'teal',
    hasAwning: 'N', rooftopProps: ['ac', 'dish'],
    signText: 'MATJAR 42', signSide: 'N',
  },
  {
    x: -34, z: 24.75, w: 18, d: 7.2, h: 4.2, baseY: 4.48, paletteIndex: 2,
    hasParapet: true, hasWindows: true, windowSides: ['S', 'E'], shutterColor: 'wood',
    rooftopProps: ['tank'],
  },

  // South-Center Block (between SW Passage and South Connector)
  {
    x: -8, z: 17.5, w: 22, d: 23, h: 10.0, paletteIndex: 1,
    hasParapet: true, hasWindows: true, windowSides: ['N', 'S', 'W', 'E'], shutterColor: 'blue',
    hasAwning: 'N', rooftopProps: ['ac', 'vent', 'antenna'],
  },
  {
    x: -10, z: 16, w: 10, d: 11, h: 3.4, baseY: 10.02, paletteIndex: 0,
    hasParapet: true, hasWindows: true, windowSides: ['N', 'S'], shutterColor: 'teal',
    rooftopProps: ['dish'],
  },

  // SE Block Cluster around Alley
  {
    x: 11.8, z: 10.2, w: 8.6, d: 8.4, h: 8.5, paletteIndex: 2,
    hasParapet: true, hasWindows: true, windowSides: ['N', 'W', 'S'], shutterColor: 'wood',
    rooftopProps: ['ac'],
  },
  {
    x: 22.5, z: 13, w: 6.6, d: 14, h: 11.0, paletteIndex: 0,
    hasParapet: true, hasWindows: true, windowSides: ['N', 'W', 'E'], shutterColor: 'teal',
    hasBalcony: 'W', rooftopProps: ['dish', 'antenna'],
  },
  {
    x: 17.5, z: 24.8, w: 19.5, d: 8.5, h: 6.8, paletteIndex: 1,
    hasParapet: true, hasWindows: true, windowSides: ['S', 'N'], shutterColor: 'blue',
    hasAwning: 'S', rooftopProps: ['ac', 'vent'],
  },

  // South-West Perimeter Structure (South of B Long West)
  {
    x: -34, z: 41.5, w: 19, d: 10, h: 6.2, paletteIndex: 2,
    hasParapet: true, hasWindows: true, windowSides: ['N'], shutterColor: 'wood',
  },

  // Mid-to-CT Gatehouse Wings (frames the Archway at X=+33..+41 without coplanar overlap)
  {
    x: 37, z: -9.6, w: 8, d: 9.4, h: 8.2, paletteIndex: 1,
    hasParapet: true, hasWindows: true, windowSides: ['W', 'E'], shutterColor: 'blue',
    rooftopProps: ['ac'],
  },
  {
    x: 37, z: 10.65, w: 8, d: 11.5, h: 7.8, paletteIndex: 0,
    hasParapet: true, hasWindows: true, windowSides: ['W', 'E'], shutterColor: 'teal',
    rooftopProps: ['antenna'],
  },
  // Archway Bridge Overhead Deck (Y = 4.24 -> 8.20, leaving open passage below!)
  {
    x: 37, z: 0, w: 8, d: 9.2, h: 3.96, baseY: 4.24, paletteIndex: 1,
    hasParapet: true, hasWindows: true, windowSides: ['W', 'E'], shutterColor: 'wood',
    signText: 'SECTOR GATE 02', signSide: 'W',
  },
];

/**
 * Passable ground-floor interior rooms so players can actually enter buildings!
 */
export const PASSABLE_ROOMS: PassableRoomSpec[] = [
  {
    id: 'nw-shop-room',
    x: -42, z: -12, w: 7, d: 11, h: 4.2, paletteIndex: 0,
    doors: [
      { side: 'S', offset: 0, width: 2.8, height: 3.1, arch: true },
      { side: 'E', offset: 1, width: 2.6, height: 3.0, arch: true },
    ],
    interiorProps: ['crates', 'lamp'],
  },
  {
    id: 'sw-corridor-room',
    x: -36, z: 24.7, w: 11, d: 6.9, h: 4.0, paletteIndex: 1,
    doors: [
      { side: 'S', offset: 0, width: 2.6, height: 3.0, arch: true },
      { side: 'E', offset: 0, width: 2.6, height: 3.0 },
    ],
    interiorProps: ['table', 'lamp'],
  },
];

/**
 * Perimeter boundary walls (butt-jointed at corners with zero overlap while keeping arena cleanly bounded).
 */
export const PERIMETER_WALLS: { x: number; z: number; w: number; d: number; h: number; paletteIndex: 0 | 1 | 2 }[] = [
  // T Spawn West, North & South walls
  { x: -72, z: 12, w: 2, d: 52, h: 5.2, paletteIndex: 1 },
  { x: -50.0, z: -13, w: 10.6, d: 2, h: 5.0, paletteIndex: 0 },
  { x: -57.45, z: 37.5, w: 26.9, d: 2, h: 4.8, paletteIndex: 2 },
  // T Spawn internal divider wall (with open East & doorway gaps)
  { x: -64, z: 7.5, w: 13, d: 1.5, h: 3.6, paletteIndex: 1 },

  // A Site perimeter walls
  { x: 34.95, z: -52.5, w: 36.9, d: 2, h: 5.8, paletteIndex: 2 },
  { x: 54.5, z: -36, w: 2, d: 35, h: 5.8, paletteIndex: 1 },
  { x: 21.5, z: -20.5, w: 9, d: 1.8, h: 4.5, paletteIndex: 0 },
  { x: 44.45, z: -20.5, w: 17.9, d: 1.8, h: 4.8, paletteIndex: 0 },

  // CT Spawn perimeter walls
  { x: 55.8, z: -14.5, w: 29.0, d: 1.8, h: 4.6, paletteIndex: 1 },
  { x: 71.5, z: -1, w: 2, d: 28.8, h: 5.0, paletteIndex: 2 },
  { x: 55.8, z: 12.5, w: 29.0, d: 1.8, h: 4.6, paletteIndex: 0 },

  // B Site perimeter walls
  { x: 49.4, z: 16.5, w: 32.0, d: 1.8, h: 5.5, paletteIndex: 2 },
  { x: 66.5, z: 33.5, w: 2, d: 35.8, h: 5.8, paletteIndex: 1 },
  { x: 49.2, z: 50.5, w: 32.4, d: 2, h: 5.4, paletteIndex: 0 },

  // South Container Yard perimeter walls
  { x: 7.75, z: 54.5, w: 34.4, d: 2, h: 4.8, paletteIndex: 1 },
  { x: -10.5, z: 46, w: 2, d: 18, h: 4.8, paletteIndex: 0 },
  { x: 26, z: 46, w: 2, d: 18, h: 4.8, paletteIndex: 2 },
];

/**
 * Raised platforms / podiums / stairs that players can walk onto.
 */
export const ELEVATED_DECKS: ElevatedDeck[] = [
  // A Site bomb plant podium
  { id: 'a-podium', minX: 31, maxX: 39, minZ: -39, maxZ: -31, topY: 0.7 },
  // B Site bomb plant podium
  { id: 'b-podium', minX: 39, maxX: 49, minZ: 27, maxZ: 37, topY: 0.75 },
  // CT Spawn South platform
  { id: 'ct-platform', minX: 55, maxX: 67, minZ: 7.5, maxZ: 11.5, topY: 1.1 },
  // Apartments upper balcony overlook
  { id: 'apts-balcony', minX: -48, maxX: 10, minZ: -40.5, maxZ: -38.2, topY: 3.6, oneWayFromAbove: true },
  // Ground cover slab over Sewers tunnel
  { id: 'sewers-roof-slab', minX: -17, maxX: 8, minZ: 37, maxZ: 45, topY: 0.0, oneWayFromAbove: true },
];

/**
 * Ramps and stairs for smooth traversal between Y levels.
 */
export const RAMPS: RampSurface[] = [
  // A Site podium West & East ramps
  { id: 'a-podium-ramp-w', minX: 29.2, maxX: 31, minZ: -37, maxZ: -33, axis: 'x', startY: 0, endY: 0.7 },
  { id: 'a-podium-ramp-e', minX: 39, maxX: 40.8, minZ: -37, maxZ: -33, axis: 'x', startY: 0.7, endY: 0 },
  // B Site podium West & North ramps
  { id: 'b-podium-ramp-w', minX: 37.0, maxX: 39, minZ: 30, maxZ: 34, axis: 'x', startY: 0, endY: 0.75 },
  { id: 'b-podium-ramp-n', minX: 42, maxX: 46, minZ: 25.0, maxZ: 27, axis: 'z', startY: 0, endY: 0.75 },
  // CT Spawn South stairs
  { id: 'ct-stairs', minX: 52.5, maxX: 55, minZ: 8, maxZ: 11, axis: 'x', startY: 0, endY: 1.1 },
  // Sewers West descent stairs (X = -24 -> -17, Y = 0 -> -3.2)
  { id: 'sewers-stairs-w', minX: -24, maxX: -17, minZ: 38.5, maxZ: 43.5, axis: 'x', startY: 0, endY: -3.2 },
  // Sewers East ascent stairs (X = +8 -> +15, Y = -3.2 -> 0)
  { id: 'sewers-stairs-e', minX: 8, maxX: 15, minZ: 38.5, maxZ: 43.5, axis: 'x', startY: -3.2, endY: 0 },
  // Apartments exterior stair flight up to balcony
  { id: 'apts-stairs', minX: -34, maxX: -28, minZ: -40.5, maxZ: -38.2, axis: 'x', startY: 0, endY: 3.6 },
];

/**
 * Underground Sewers volume.
 */
export const TUNNELS: TunnelVolume[] = [
  {
    id: 'sewers-main',
    minX: -17.5,
    maxX: 8.5,
    minZ: 38.5,
    maxZ: 43.5,
    floorY: -3.2,
    ceilingY: -0.35,
  },
];

/**
 * Vehicles placed to match every car, bus, forklift, crane/truck on the blueprint.
 */
export const VEHICLES: VehiclePlacement[] = [
  // T SPAWN vehicles (chaotic abandoned placement)
  { id: 't-car-1', type: 'hatchback', x: -69, z: 1.5, rotY: 0.08, color: '#9A4332', condition: 'rusty' },
  { id: 't-car-2', type: 'sedan', x: -62.5, z: 21.5, rotY: -0.35, color: '#46697F', condition: 'wrecked', glassImpacts: 3 },
  { id: 't-car-3', type: 'pickup', x: -46.5, z: 22.0, rotY: 0.12, color: '#B57B3C', condition: 'rusty' },
  { id: 't-car-4', type: 'suv', x: -53.5, z: 32.5, rotY: -0.22, color: '#4A5546', condition: 'burned' },

  // A LONG West approach car
  { id: 'along-car-1', type: 'sedan', x: -48.5, z: -15.5, rotY: 0.04, color: '#6A787D', condition: 'on_blocks', glassImpacts: 2 },

  // MID vehicles (cover along North & South curbs + Overturned Bus!)
  { id: 'mid-car-n1', type: 'sedan', x: -29, z: -2.9, rotY: 1.54, color: '#4D6D82', condition: 'wrecked', glassImpacts: 3 },
  { id: 'mid-car-n2', type: 'wagon', x: -13, z: -2.8, rotY: -1.48, color: '#4E6B5C', condition: 'rusty', glassImpacts: 2 },
  { id: 'mid-car-s1', type: 'pickup', x: -32, z: 2.8, rotY: 1.65, color: '#7A4332', condition: 'burned' },
  { id: 'mid-car-s2', type: 'sedan', x: -13.5, z: 2.9, rotY: -1.62, color: '#DDD7C8', condition: 'shot', glassImpacts: 4 },
  { id: 'mid-bus', type: 'bus', x: 6.5, z: 2.3, rotY: 1.52, color: '#D69B33', condition: 'overturned', glassImpacts: 3 },
  { id: 'mid-car-e', type: 'jeep', x: 22.5, z: 3.1, rotY: 1.25, color: '#5A6B4E', condition: 'rusty', glassImpacts: 2 },

  // CT SPAWN parked vehicles (orderly stalls)
  { id: 'ct-car-1', type: 'suv', x: 50, z: -9.5, rotY: 0.55, color: '#2F4D63', condition: 'intact' },
  { id: 'ct-car-2', type: 'sedan', x: 61, z: -10.0, rotY: 1.48, color: '#E2DDD1', condition: 'intact' },
  { id: 'ct-car-3', type: 'van', x: 65.5, z: -1.5, rotY: 0.02, color: '#4F6C7A', condition: 'intact' },
  { id: 'ct-jeep', type: 'jeep', x: 58.5, z: 4.5, rotY: -1.55, color: '#5A6B4E', condition: 'intact' },

  // A SITE construction machinery
  { id: 'a-forklift-1', type: 'forklift', x: 23, z: -24.5, rotY: 0.65, color: '#D48F2A', condition: 'intact' },
  { id: 'a-forklift-2', type: 'forklift', x: 48, z: -38, rotY: -2.1, color: '#C97B24', condition: 'rusty' },

  // South Yard / B Long heavy vehicles
  { id: 'yard-mixer', type: 'mixer', x: 2.5, z: 48, rotY: 1.55, color: '#B3935E', condition: 'rusty' },
  { id: 'yard-truck', type: 'cargo', x: -5, z: 48.5, rotY: 0.06, color: '#4F695B', condition: 'intact' },
  { id: 'yard-excavator', type: 'excavator', x: 21, z: 48, rotY: -0.8, color: '#C98A2B', condition: 'rusty' },
  { id: 'b-tanker', type: 'tanker', x: 61, z: 22.5, rotY: 0.0, color: '#A6542E', condition: 'rusty', glassImpacts: 2 },
];

/**
 * Shipping containers (20ft and 40ft) stacked 1-3 high matching T Spawn, A Site, B Long, and South Yard.
 */
export const CONTAINERS: ContainerPlacement[] = [
  // T SPAWN West & South containers
  { id: 't-cont-1', x: -69, y: 0, z: 18, rotY: 0, length: 6, color: PALETTE.rustMetal, rusty: true },
  { id: 't-cont-2', x: -69, y: 0, z: 26, rotY: 0, length: 6, color: PALETTE.oliveMetal, rusty: true },
  { id: 't-cont-3', x: -61, y: 0, z: 33, rotY: Math.PI / 2, length: 6, color: PALETTE.rustMetal, rusty: true },
  { id: 't-cont-4', x: -61, y: 2.6, z: 33, rotY: Math.PI / 2, length: 6, color: PALETTE.blueMetal, rusty: true },
  { id: 't-cont-5', x: -56, y: 0, z: 10.5, rotY: Math.PI / 2, length: 6, color: PALETTE.oliveMetal },

  // A SITE containers
  { id: 'a-cont-1', x: 29, y: 0, z: -48.5, rotY: Math.PI / 2, length: 12, color: PALETTE.blueMetal },
  { id: 'a-cont-2', x: 29, y: 2.6, z: -48.5, rotY: Math.PI / 2, length: 12, color: PALETTE.rustMetal, rusty: true },
  { id: 'a-cont-3', x: 21, y: 0, z: -43, rotY: 0, length: 6, color: PALETTE.oliveMetal },

  // B LONG & South Container Yard
  { id: 'b-cont-1', x: 14, y: 0, z: 27.5, rotY: Math.PI / 2, length: 6, color: PALETTE.blueMetal },
  { id: 'b-cont-2', x: 22, y: 0, z: 27.5, rotY: Math.PI / 2, length: 6, color: PALETTE.rustMetal, rusty: true },
  { id: 'yard-cont-1', x: 10, y: 0, z: 47, rotY: 0, length: 12, color: PALETTE.oliveMetal },
  { id: 'yard-cont-2', x: 10, y: 2.6, z: 47, rotY: 0, length: 12, color: PALETTE.blueMetal },
  { id: 'yard-cont-3', x: 14, y: 0, z: 47, rotY: 0, length: 12, color: PALETTE.rustMetal, rusty: true },
  { id: 'yard-cont-4', x: 12, y: 5.2, z: 47, rotY: 0, length: 6, color: '#B07A3B' },
];

/**
 * Compute all static AABB colliders derived from layout data (buildings, walls, rooms, vehicles, containers, site props).
 * Shared between the Three.js scene builder and physics tests.
 */
export function buildStaticColliders(): AABBCollider[] {
  const colliders: AABBCollider[] = [];

  // 1. Buildings
  BUILDINGS.forEach((b, idx) => {
    const baseY = b.baseY ?? 0;
    colliders.push({
      id: `bld-${idx}`,
      minX: b.x - b.w / 2,
      maxX: b.x + b.w / 2,
      minY: baseY,
      maxY: baseY + b.h,
      minZ: b.z - b.d / 2,
      maxZ: b.z + b.d / 2,
      tag: 'building',
    });
  });

  // 2. Perimeter walls
  PERIMETER_WALLS.forEach((w, idx) => {
    colliders.push({
      id: `wall-${idx}`,
      minX: w.x - w.w / 2,
      maxX: w.x + w.w / 2,
      minY: 0,
      maxY: w.h,
      minZ: w.z - w.d / 2,
      maxZ: w.z + w.d / 2,
      tag: 'wall',
    });
  });

  // 3. Passable Room walls (each wall split around doorways so doorways remain open!)
  const wallT = 0.45;
  for (const room of PASSABLE_ROOMS) {
    const hw = room.w / 2;
    const hd = room.d / 2;
    const sides: ('N' | 'S' | 'E' | 'W')[] = ['N', 'S', 'E', 'W'];

    for (const side of sides) {
      const door = room.doors.find((d) => d.side === side);
      const isNS = side === 'N' || side === 'S';
      const span = isNS ? room.w : room.d;
      const fixedCoord = isNS
        ? (side === 'N' ? room.z - hd : room.z + hd)
        : (side === 'W' ? room.x - hw : room.x + hw);
      const centerAlong = isNS ? room.x : room.z;

      if (!door) {
        colliders.push({
          id: `${room.id}-wall-${side}`,
          minX: isNS ? room.x - hw : fixedCoord - wallT / 2,
          maxX: isNS ? room.x + hw : fixedCoord + wallT / 2,
          minY: 0,
          maxY: room.h,
          minZ: isNS ? fixedCoord - wallT / 2 : room.z - hd,
          maxZ: isNS ? fixedCoord + wallT / 2 : room.z + hd,
          tag: 'building',
        });
      } else {
        const doorMin = centerAlong + door.offset - door.width / 2;
        const doorMax = centerAlong + door.offset + door.width / 2;
        const wallMin = centerAlong - span / 2;
        const wallMax = centerAlong + span / 2;

        // Left/top jamb
        if (doorMin > wallMin + 0.1) {
          colliders.push({
            id: `${room.id}-wall-${side}-a`,
            minX: isNS ? wallMin : fixedCoord - wallT / 2,
            maxX: isNS ? doorMin : fixedCoord + wallT / 2,
            minY: 0,
            maxY: room.h,
            minZ: isNS ? fixedCoord - wallT / 2 : wallMin,
            maxZ: isNS ? fixedCoord + wallT / 2 : doorMin,
            tag: 'building',
          });
        }
        // Right/bottom jamb
        if (doorMax < wallMax - 0.1) {
          colliders.push({
            id: `${room.id}-wall-${side}-b`,
            minX: isNS ? doorMax : fixedCoord - wallT / 2,
            maxX: isNS ? wallMax : fixedCoord + wallT / 2,
            minY: 0,
            maxY: room.h,
            minZ: isNS ? fixedCoord - wallT / 2 : doorMax,
            maxZ: isNS ? fixedCoord + wallT / 2 : wallMax,
            tag: 'building',
          });
        }
        // Lintel above door
        colliders.push({
          id: `${room.id}-wall-${side}-lintel`,
          minX: isNS ? doorMin : fixedCoord - wallT / 2,
          maxX: isNS ? doorMax : fixedCoord + wallT / 2,
          minY: door.height,
          maxY: room.h,
          minZ: isNS ? fixedCoord - wallT / 2 : doorMin,
          maxZ: isNS ? fixedCoord + wallT / 2 : doorMax,
          tag: 'building',
        });
      }
    }
    // Roof slab
    colliders.push({
      id: `${room.id}-roof`,
      minX: room.x - hw,
      maxX: room.x + hw,
      minY: room.h,
      maxY: room.h + 0.5,
      minZ: room.z - hd,
      maxZ: room.z + hd,
      tag: 'building',
    });
  }

  // 4. Vehicles (oriented bounding approximation)
  const vehicleDims: Record<VehicleType, [number, number, number]> = {
    sedan: [1.84, 1.48, 4.46],
    hatchback: [1.8, 1.5, 3.92],
    wagon: [1.84, 1.52, 4.68],
    pickup: [1.96, 1.78, 5.04],
    suv: [1.96, 1.84, 4.54],
    van: [1.92, 1.86, 4.86],
    truck: [2.48, 3.22, 7.8],
    cargo: [2.48, 3.22, 7.8],
    dump: [2.52, 3.18, 7.4],
    flatbed: [2.45, 2.88, 7.2],
    military: [2.5, 3.25, 7.5],
    jeep: [1.94, 1.84, 4.24],
    bus: [2.56, 3.02, 10.8],
    forklift: [1.4, 2.2, 2.7],
    excavator: [2.5, 3.0, 5.2],
    mixer: [2.5, 3.2, 7.6],
    tanker: [2.5, 3.28, 8.4],
  };

  for (const v of VEHICLES) {
    const [vw, vh, vd] = vehicleDims[v.type];
    const effW = v.condition === 'overturned' ? vh : vw;
    const effH = v.condition === 'overturned' ? vw : vh;
    const cos = Math.abs(Math.cos(v.rotY));
    const sin = Math.abs(Math.sin(v.rotY));
    const halfX = (effW * cos + vd * sin) / 2;
    const halfZ = (effW * sin + vd * cos) / 2;
    const baseY = v.y ?? 0;
    colliders.push({
      id: v.id,
      minX: v.x - halfX,
      maxX: v.x + halfX,
      minY: baseY,
      maxY: baseY + effH,
      minZ: v.z - halfZ,
      maxZ: v.z + halfZ,
      tag: 'vehicle',
    });
  }

  // 5. Containers
  for (const c of CONTAINERS) {
    const cw = 2.45;
    const ch = 2.6;
    const cd = c.length;
    const cos = Math.abs(Math.cos(c.rotY));
    const sin = Math.abs(Math.sin(c.rotY));
    const halfX = (cw * cos + cd * sin) / 2;
    const halfZ = (cw * sin + cd * cos) / 2;
    colliders.push({
      id: c.id,
      minX: c.x - halfX,
      maxX: c.x + halfX,
      minY: c.y,
      maxY: c.y + ch,
      minZ: c.z - halfZ,
      maxZ: c.z + halfZ,
      tag: 'container',
    });
  }

  // 6. B Site Cylindrical Tanks & A Site Tower Crane Base
  colliders.push(
    { id: 'a-crane-base', minX: 45.2, maxX: 48.8, minY: 0, maxY: 16, minZ: -47.8, maxZ: -44.2, tag: 'prop' },
    { id: 'b-tank-north', minX: 40.5, maxX: 49.5, minY: 0, maxY: 4.5, minZ: 18.5, maxZ: 22.5, tag: 'tank' },
    { id: 'b-tank-east', minX: 54.5, maxX: 62.5, minY: 0, maxY: 5.5, minZ: 27, maxZ: 37, tag: 'tank' },
    { id: 'b-tank-south', minX: 40.5, maxX: 49.5, minY: 0, maxY: 4.2, minZ: 42.5, maxZ: 46.5, tag: 'tank' },
    { id: 'b-silo-sw1', minX: 35, maxX: 38, minY: 0, maxY: 6.5, minZ: 40.5, maxZ: 43.5, tag: 'tank' },
    { id: 'b-silo-sw2', minX: 35, maxX: 38, minY: 0, maxY: 6.5, minZ: 44.5, maxZ: 47.5, tag: 'tank' },
    // CT Guard Booth
    { id: 'ct-guard-booth', minX: 43.2, maxX: 46.2, minY: 0, maxY: 3.1, minZ: -8.2, maxZ: -5.2, tag: 'prop' },
  );

  // 7. Sewers Side Walls (so player stays inside underground tunnel)
  colliders.push(
    { id: 'sewers-wall-n', minX: -24, maxX: 15, minY: -3.5, maxY: -0.1, minZ: 37.5, maxZ: 38.5, tag: 'wall' },
    { id: 'sewers-wall-s', minX: -24, maxX: 15, minY: -3.5, maxY: -0.1, minZ: 43.5, maxZ: 44.5, tag: 'wall' },
    // Sewers stairwell curb guard walls above ground around entrances (leave X=-24 and X=+15 open!)
    { id: 'sewers-curb-n1', minX: -24, maxX: -17, minY: 0, maxY: 1.0, minZ: 37.6, maxZ: 38.4, tag: 'wall' },
    { id: 'sewers-curb-s1', minX: -24, maxX: -17, minY: 0, maxY: 1.0, minZ: 43.6, maxZ: 44.4, tag: 'wall' },
    { id: 'sewers-curb-n2', minX: 8, maxX: 15, minY: 0, maxY: 1.0, minZ: 37.6, maxZ: 38.4, tag: 'wall' },
    { id: 'sewers-curb-s2', minX: 8, maxX: 15, minY: 0, maxY: 1.0, minZ: 43.6, maxZ: 44.4, tag: 'wall' },
  );

  return colliders;
}
