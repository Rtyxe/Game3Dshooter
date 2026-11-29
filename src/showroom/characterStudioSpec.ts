export type CameraPresetId = 'full' | 'head' | 'torso' | 'side' | 'back';
export type LightingPresetId = 'studio' | 'dust' | 'hangar';

export interface CameraPreset {
  id: CameraPresetId;
  label: string;
  position: [number, number, number];
  target: [number, number, number];
}

export interface LightingPreset {
  id: LightingPresetId;
  label: string;
  backgroundHex: number;
  fogHex: number;
  fogDensity: number;
  keyColor: number;
  keyIntensity: number;
  keyPosition: [number, number, number];
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  rimColor: number;
  rimIntensity: number;
  floorColor: number;
  gridColor: number;
}

export interface PartMetadata {
  id: string;
  title: string;
  category: string;
  materialNote: string;
  explodeDir: [number, number, number];
}

export const CAMERA_PRESETS: Record<CameraPresetId, CameraPreset> = {
  full: {
    id: 'full',
    label: 'Full Body',
    position: [0.58, 1.12, 3.05],
    target: [0, 0.80, 0],
  },
  head: {
    id: 'head',
    label: 'Head & Mask',
    position: [0.28, 1.66, 0.84],
    target: [0, 1.61, 0.03],
  },
  torso: {
    id: 'torso',
    label: 'Gear & Rig',
    position: [0.42, 1.28, 1.25],
    target: [0, 1.18, 0.02],
  },
  side: {
    id: 'side',
    label: 'Side Profile',
    position: [2.95, 1.08, 0.22],
    target: [0, 0.84, 0],
  },
  back: {
    id: 'back',
    label: 'Rear View',
    position: [-0.25, 1.18, -2.55],
    target: [0, 0.96, 0],
  },
};

export const LIGHTING_PRESETS: Record<LightingPresetId, LightingPreset> = {
  studio: {
    id: 'studio',
    label: 'Studio Neutral',
    backgroundHex: 0x3b414c,
    fogHex: 0x3b414c,
    fogDensity: 0.055,
    keyColor: 0xfff3e0,
    keyIntensity: 2.6,
    keyPosition: [2.8, 4.4, 3.2],
    hemiSky: 0x9bb4d4,
    hemiGround: 0x2b2d32,
    hemiIntensity: 1.05,
    rimColor: 0xc2dcff,
    rimIntensity: 1.65,
    floorColor: 0x2f343e,
    gridColor: 0x4b5362,
  },
  dust: {
    id: 'dust',
    label: 'Desert Sun',
    backgroundHex: 0x877b6a,
    fogHex: 0x877b6a,
    fogDensity: 0.05,
    keyColor: 0xffe4b8,
    keyIntensity: 3.1,
    keyPosition: [3.6, 5.0, 2.4],
    hemiSky: 0xd4e2f4,
    hemiGround: 0x6b5842,
    hemiIntensity: 1.15,
    rimColor: 0xffd7a3,
    rimIntensity: 1.2,
    floorColor: 0x6f6252,
    gridColor: 0x8d7e6c,
  },
  hangar: {
    id: 'hangar',
    label: 'Night Hangar',
    backgroundHex: 0x161b22,
    fogHex: 0x161b22,
    fogDensity: 0.065,
    keyColor: 0xdde8f8,
    keyIntensity: 2.35,
    keyPosition: [2.2, 4.6, 2.8],
    hemiSky: 0x4f6d94,
    hemiGround: 0x15181e,
    hemiIntensity: 0.85,
    rimColor: 0xf5b461,
    rimIntensity: 1.85,
    floorColor: 0x1b2028,
    gridColor: 0x2e3642,
  },
};

export const PART_CATALOG: Record<string, PartMetadata> = {
  gas_mask: {
    id: 'gas_mask',
    title: 'S10 / FM12 Tactical Respirator',
    category: 'Headgear',
    materialNote: 'Vulcanized matte rubber facepiece · beveled polycarbonate lenses · anodized blue filter collar',
    explodeDir: [0, 0.14, 0.34],
  },
  mask_harness: {
    id: 'mask_harness',
    title: '5-Point Head Harness & Balaclava',
    category: 'Headgear',
    materialNote: 'Matte tactical hood weave · tensioned elastomer straps with crown buckle',
    explodeDir: [0, 0.22, -0.18],
  },
  balaclava_knit: {
    id: 'balaclava_knit',
    title: '3-Hole Ribbed Knit Balaclava',
    category: 'Headgear',
    materialNote: 'Heavy olive-charcoal wool rib knit · reinforced eye & mouth stitch bindings',
    explodeDir: [0, 0.22, 0.12],
  },
  plate_carrier: {
    id: 'plate_carrier',
    title: 'MOLLE Ballistic Plate Carrier',
    category: 'Torso Armor',
    materialNote: '1000D Cordura nylon weave · PALS webbing rows · padded shoulder straps',
    explodeDir: [0, 0.08, 0.26],
  },
  chest_pouches: {
    id: 'chest_pouches',
    title: 'Quad Magazine & Utility Pouches',
    category: 'Load Bearing',
    materialNote: 'Heavy canvas-nylon laminate · hook-and-loop flap closures',
    explodeDir: [0, -0.02, 0.42],
  },
  rear_rig: {
    id: 'rear_rig',
    title: 'Rear Hydration & Flashbang Pouches',
    category: 'Load Bearing',
    materialNote: 'MOLLE-mounted twin flashbang pouches · lower utility pack · drag handle',
    explodeDir: [0, 0.04, -0.36],
  },
  comms_radio: {
    id: 'comms_radio',
    title: 'Tactical Comms & PTT Mic',
    category: 'Electronics',
    materialNote: 'Shoulder PTT unit · coiled polyurethane cable · flexible whip antenna',
    explodeDir: [0.24, 0.16, -0.12],
  },
  shoulder_patches: {
    id: 'shoulder_patches',
    title: 'Monochrome Union Jack Patches',
    category: 'Insignia',
    materialNote: 'Woven hook-backed subdued UK flag patches on upper sleeve panels',
    explodeDir: [0.28, 0.06, 0],
  },
  duty_belt: {
    id: 'duty_belt',
    title: 'Tactical Duty Belt & Pouches',
    category: 'Waist Rig',
    materialNote: 'Reinforced nylon webbing · quick-release polymer/brass buckle · hip pouches',
    explodeDir: [0, -0.06, 0.22],
  },
  drop_holster: {
    id: 'drop_holster',
    title: 'Drop-Leg Sidearm Holster',
    category: 'Sidearm',
    materialNote: 'Molded Kydex thigh shroud · dual elastic leg straps · tucked tactical pistol',
    explodeDir: [-0.32, -0.04, 0.08],
  },
  knee_pads: {
    id: 'knee_pads',
    title: 'Hard-Shell Riveted Knee Armor',
    category: 'Lower Armor',
    materialNote: 'Contoured polymer cap with 4 brass rivets · foam Cordura pad · dual straps',
    explodeDir: [0, -0.04, 0.28],
  },
  boots: {
    id: 'boots',
    title: 'Laced Combat Boots',
    category: 'Footwear',
    materialNote: 'Full-grain leather / suede upper · speed-lace eyelets · deep-lug rubber outsole',
    explodeDir: [0, -0.12, 0.14],
  },
  weapon_rifle: {
    id: 'weapon_rifle',
    title: 'Primary Service Carbine / Rifle',
    category: 'Armament',
    materialNote: 'Phosphated steel receiver · ribbed handguard · curved 30-round magazine',
    explodeDir: [0, 0.10, 0.36],
  },
};

export function computeExplodeOffset(
  partId: string,
  explodeFactor: number
): [number, number, number] {
  const clamped = Math.max(0, Math.min(1, explodeFactor));
  const meta = PART_CATALOG[partId];
  if (!meta) return [0, 0, 0];
  return [
    Number((meta.explodeDir[0] * clamped).toFixed(4)),
    Number((meta.explodeDir[1] * clamped).toFixed(4)),
    Number((meta.explodeDir[2] * clamped).toFixed(4)),
  ];
}
