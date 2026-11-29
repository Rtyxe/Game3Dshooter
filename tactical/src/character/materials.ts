import * as THREE from 'three';
import { ProceduralTextureSet } from './textures';

export interface CharacterMaterialLibrary {
  // SAS materials
  navyJacket: THREE.MeshStandardMaterial;
  navyTrousers: THREE.MeshStandardMaterial;
  hoodGreyLining: THREE.MeshStandardMaterial;
  sasBalaclava: THREE.MeshStandardMaterial;
  oliveCordura: THREE.MeshStandardMaterial;
  olivePouch: THREE.MeshStandardMaterial;
  gasMaskRubber: THREE.MeshStandardMaterial;
  gasMaskRimMetal: THREE.MeshStandardMaterial;
  gasMaskLens: THREE.MeshPhysicalMaterial;
  filterBlueRing: THREE.MeshStandardMaterial;
  unionJackPatch: THREE.MeshStandardMaterial;
  kneePadShell: THREE.MeshStandardMaterial;
  kneePadRivet: THREE.MeshStandardMaterial;
  holsterKydex: THREE.MeshStandardMaterial;
  gloveLeather: THREE.MeshStandardMaterial;
  blackBootLeather: THREE.MeshStandardMaterial;
  bootRubberSole: THREE.MeshStandardMaterial;

  // Phoenix materials
  ribKnitBalaclava: THREE.MeshStandardMaterial;
  phoenixHeadBalaclava: THREE.MeshStandardMaterial;
  knitEyeTrim: THREE.MeshStandardMaterial;
  plaidShirt: THREE.MeshStandardMaterial;
  tanKevlarVest: THREE.MeshStandardMaterial;
  tanPouch: THREE.MeshStandardMaterial;
  brownCargo: THREE.MeshStandardMaterial;
  tanBootSuede: THREE.MeshStandardMaterial;
  brassBuckle: THREE.MeshStandardMaterial;
  skin: THREE.MeshStandardMaterial;
  lips: THREE.MeshStandardMaterial;
  eyebrow: THREE.MeshStandardMaterial;
  eyeIris: THREE.MeshStandardMaterial;

  // Shared hardware & weapons
  gunmetal: THREE.MeshStandardMaterial;
  weaponPolymer: THREE.MeshStandardMaterial;
  woodFurniture: THREE.MeshStandardMaterial;
  strapWebbing: THREE.MeshStandardMaterial;
  highlightEmissive: THREE.MeshStandardMaterial;

  dispose: () => void;
}

export function createCharacterMaterials(
  tex: ProceduralTextureSet,
  isSoftwareGl: boolean
): CharacterMaterialLibrary {
  const all: THREE.Material[] = [];
  const track = <T extends THREE.Material>(mat: T): T => {
    all.push(mat);
    return mat;
  };

  // --- AAA WOVEN CLOTH & TACTICAL NYLON (MeshPhysicalMaterial with cloth sheen + normal + roughnessMap) ---
  const navyJacket = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: tex.navyRipstopMap,
      normalMap: tex.navyRipstopNormal,
      normalScale: new THREE.Vector2(0.95, 0.95),
      roughnessMap: tex.navyRipstopRoughness,
      roughness: 1.0,
      metalness: 0.02,
      sheen: 0.42,
      sheenRoughness: 0.74,
      sheenColor: new THREE.Color(0x52637c),
      envMapIntensity: 0.75,
    })
  );

  const navyTrousers = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xd6deeb,
      map: tex.navyRipstopMap,
      normalMap: tex.navyRipstopNormal,
      normalScale: new THREE.Vector2(1.05, 1.05),
      roughnessMap: tex.navyRipstopRoughness,
      roughness: 1.0,
      metalness: 0.02,
      sheen: 0.38,
      sheenRoughness: 0.78,
      sheenColor: new THREE.Color(0x4c5c74),
      envMapIntensity: 0.72,
    })
  );

  const hoodGreyLining = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x1b2029,
      normalMap: tex.sasHoodNormal,
      normalScale: new THREE.Vector2(0.75, 0.75),
      roughnessMap: tex.sasHoodRoughness,
      roughness: 1.0,
      metalness: 0.01,
      sheen: 0.30,
      sheenRoughness: 0.85,
      sheenColor: new THREE.Color(0x28303e),
      envMapIntensity: 0.48,
    })
  );

  const sasBalaclava = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x16181d,
      normalMap: tex.sasHoodNormal,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: tex.sasHoodRoughness,
      roughness: 1.0,
      metalness: 0.01,
      sheen: 0.24,
      sheenRoughness: 0.86,
      sheenColor: new THREE.Color(0x242830),
      envMapIntensity: 0.45,
    })
  );

  const oliveCordura = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: tex.corduraOliveMap,
      normalMap: tex.corduraOliveNormal,
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughnessMap: tex.corduraOliveRoughness,
      roughness: 1.0,
      metalness: 0.03,
      sheen: 0.30,
      sheenRoughness: 0.80,
      sheenColor: new THREE.Color(0x6d6a53),
      envMapIntensity: 0.78,
    })
  );

  const olivePouch = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xe6e2d5,
      map: tex.corduraOliveMap,
      normalMap: tex.corduraOliveNormal,
      normalScale: new THREE.Vector2(1.05, 1.05),
      roughnessMap: tex.corduraOliveRoughness,
      roughness: 1.0,
      metalness: 0.03,
      sheen: 0.32,
      sheenRoughness: 0.78,
      sheenColor: new THREE.Color(0x77735a),
      envMapIntensity: 0.78,
    })
  );

  // --- GAS MASK RUBBER, SCRATCHED HARDWARE & OPTICAL POLYCARBONATE LENSES ---
  const gasMaskRubber = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x121418,
      normalMap: tex.rubberNormal,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: tex.rubberRoughness,
      roughness: 1.0,
      metalness: 0.04,
      clearcoat: 0.08,
      clearcoatRoughness: 0.56,
      envMapIntensity: 0.90,
    })
  );

  const gasMaskRimMetal = track(
    new THREE.MeshStandardMaterial({
      color: 0xbcc4cf,
      map: tex.wornMetalMap,
      normalMap: tex.wornMetalNormal,
      normalScale: new THREE.Vector2(0.8, 0.8),
      roughnessMap: tex.wornMetalRoughness,
      roughness: 1.0,
      metalnessMap: tex.wornMetalMetalness,
      metalness: 1.0,
      envMapIntensity: 1.4,
    })
  );

  const gasMaskLens = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x0b121c,
      roughness: 0.06,
      metalness: 0.08,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      envMapIntensity: 1.75,
      ior: 1.58,
      reflectivity: 0.94,
      transmission: isSoftwareGl ? 0 : 0.30,
      transparent: true,
      opacity: isSoftwareGl ? 0.92 : 0.96,
    })
  );

  const filterBlueRing = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex.filterBlueRingMap,
      normalMap: tex.wornMetalNormal,
      normalScale: new THREE.Vector2(0.7, 0.7),
      roughnessMap: tex.wornMetalRoughness,
      roughness: 0.95,
      metalnessMap: tex.wornMetalMetalness,
      metalness: 0.88,
      envMapIntensity: 1.25,
    })
  );

  const unionJackPatch = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: tex.unionJackMap,
      normalMap: tex.corduraOliveNormal,
      normalScale: new THREE.Vector2(0.6, 0.6),
      roughnessMap: tex.corduraOliveRoughness,
      roughness: 1.0,
      metalness: 0.02,
      sheen: 0.35,
      sheenRoughness: 0.8,
      envMapIntensity: 0.72,
    })
  );

  const kneePadShell = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x434438,
      normalMap: tex.rubberNormal,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughnessMap: tex.rubberRoughness,
      roughness: 1.0,
      metalness: 0.04,
      clearcoat: 0.04,
      clearcoatRoughness: 0.72,
      envMapIntensity: 0.65,
    })
  );

  const kneePadRivet = track(
    new THREE.MeshStandardMaterial({
      color: 0x9b927a,
      normalMap: tex.wornMetalNormal,
      normalScale: new THREE.Vector2(0.65, 0.65),
      roughnessMap: tex.wornMetalRoughness,
      roughness: 0.85,
      metalness: 0.88,
      envMapIntensity: 1.35,
    })
  );

  const holsterKydex = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x262825,
      normalMap: tex.rubberNormal,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughnessMap: tex.rubberRoughness,
      roughness: 0.85,
      metalness: 0.1,
      clearcoat: 0.08,
      clearcoatRoughness: 0.5,
      envMapIntensity: 0.95,
    })
  );

  // --- LEATHER GLOVES & MUD-PATINA COMBAT BOOTS ---
  const gloveLeather = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x202327,
      normalMap: tex.leatherNormal,
      normalScale: new THREE.Vector2(0.9, 0.9),
      roughnessMap: tex.leatherRoughness,
      roughness: 1.0,
      metalness: 0.06,
      clearcoat: 0.12,
      clearcoatRoughness: 0.48,
      envMapIntensity: 0.95,
    })
  );

  const blackBootLeather = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xc2c8d2,
      map: tex.bootLeatherMap,
      normalMap: tex.leatherNormal,
      normalScale: new THREE.Vector2(0.48, 0.48),
      roughnessMap: tex.bootDirtRoughness,
      roughness: 1.0,
      metalness: 0.04,
      clearcoat: 0.08,
      clearcoatRoughness: 0.56,
      envMapIntensity: 0.78,
    })
  );

  const bootRubberSole = track(
    new THREE.MeshStandardMaterial({
      color: 0x181a1d,
      normalMap: tex.rubberNormal,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughnessMap: tex.bootDirtRoughness,
      roughness: 1.0,
      metalness: 0.03,
      envMapIntensity: 0.65,
    })
  );

  // --- PHOENIX OPERATIVE PBR MATERIALS ---
  const ribKnitBalaclava = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: tex.ribKnitMap,
      bumpMap: tex.ribKnitBump,
      bumpScale: 0.018,
      roughnessMap: tex.sasHoodRoughness,
      roughness: 1.0,
      metalness: 0.01,
      sheen: 0.50,
      sheenRoughness: 0.85,
      sheenColor: new THREE.Color(0x63604a),
    })
  );

  const phoenixHeadBalaclava = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: tex.phoenixHeadMap,
      bumpMap: tex.phoenixHeadBump,
      bumpScale: 0.020,
      roughnessMap: tex.sasHoodRoughness,
      roughness: 0.96,
      metalness: 0.01,
      sheen: 0.42,
      sheenRoughness: 0.84,
      sheenColor: new THREE.Color(0x63604a),
    })
  );

  const knitEyeTrim = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x2e2c21,
      bumpMap: tex.ribKnitBump,
      bumpScale: 0.012,
      roughness: 0.94,
      metalness: 0.01,
      sheen: 0.40,
    })
  );

  const plaidShirt = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: tex.plaidShirtMap,
      normalMap: tex.plaidShirtNormal,
      normalScale: new THREE.Vector2(0.9, 0.9),
      roughnessMap: tex.plaidShirtRoughness,
      roughness: 1.0,
      metalness: 0.01,
      sheen: 0.42,
      sheenRoughness: 0.80,
      sheenColor: new THREE.Color(0xc5b2a8),
      envMapIntensity: 0.72,
    })
  );

  const tanKevlarVest = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: tex.tanKevlarMap,
      normalMap: tex.tanKevlarNormal,
      normalScale: new THREE.Vector2(1.05, 1.05),
      roughnessMap: tex.tanKevlarRoughness,
      roughness: 1.0,
      metalness: 0.03,
      sheen: 0.30,
      sheenRoughness: 0.80,
      sheenColor: new THREE.Color(0xbdb49d),
      envMapIntensity: 0.78,
    })
  );

  const tanPouch = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xeae4d6,
      map: tex.tanKevlarMap,
      normalMap: tex.tanKevlarNormal,
      normalScale: new THREE.Vector2(1.0, 1.0),
      roughnessMap: tex.tanKevlarRoughness,
      roughness: 1.0,
      metalness: 0.02,
      sheen: 0.32,
      sheenRoughness: 0.78,
      envMapIntensity: 0.78,
    })
  );

  const brownCargo = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: tex.brownCargoMap,
      normalMap: tex.brownCargoNormal,
      normalScale: new THREE.Vector2(1.05, 1.05),
      roughnessMap: tex.brownCargoRoughness,
      roughness: 1.0,
      metalness: 0.02,
      sheen: 0.36,
      sheenRoughness: 0.82,
      sheenColor: new THREE.Color(0x6b5d47),
      envMapIntensity: 0.72,
    })
  );

  const tanBootSuede = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x857258,
      normalMap: tex.leatherNormal,
      normalScale: new THREE.Vector2(0.42, 0.42),
      roughnessMap: tex.bootDirtRoughness,
      roughness: 1.0,
      metalness: 0.01,
      sheen: 0.42,
      sheenRoughness: 0.88,
      sheenColor: new THREE.Color(0xa69274),
      envMapIntensity: 0.55,
    })
  );

  const brassBuckle = track(
    new THREE.MeshStandardMaterial({
      color: 0x99805a,
      normalMap: tex.wornMetalNormal,
      normalScale: new THREE.Vector2(0.7, 0.7),
      roughnessMap: tex.wornMetalRoughness,
      roughness: 0.9,
      metalness: 0.86,
      envMapIntensity: 1.35,
    })
  );

  const skin = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: tex.skinMap,
      normalMap: tex.skinNormal,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughness: 0.58,
      metalness: 0.01,
      clearcoat: 0.08,
      clearcoatRoughness: 0.65,
    })
  );

  const lips = track(
    new THREE.MeshStandardMaterial({
      color: 0x995f54,
      roughness: 0.46,
      metalness: 0.01,
    })
  );

  const eyebrow = track(
    new THREE.MeshStandardMaterial({
      color: 0x261c15,
      roughness: 0.88,
      metalness: 0.02,
    })
  );

  const eyeIris = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex.eyeIrisMap,
      roughness: 0.12,
      metalness: 0.04,
      envMapIntensity: 1.2,
    })
  );

  // --- SHARED WORN WEAPON METAL, POLYMER & NYLON WEBBING ---
  const gunmetal = track(
    new THREE.MeshStandardMaterial({
      color: 0x9ea7b4,
      map: tex.wornMetalMap,
      normalMap: tex.wornMetalNormal,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: tex.wornMetalRoughness,
      roughness: 1.0,
      metalnessMap: tex.wornMetalMetalness,
      metalness: 1.0,
      envMapIntensity: 1.35,
    })
  );

  const weaponPolymer = track(
    new THREE.MeshStandardMaterial({
      color: 0x1b1d21,
      normalMap: tex.rubberNormal,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughnessMap: tex.rubberRoughness,
      roughness: 0.95,
      metalness: 0.1,
      envMapIntensity: 0.9,
    })
  );

  const woodFurniture = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex.woodStockMap,
      normalMap: tex.woodStockNormal,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughness: 0.48,
      metalness: 0.05,
    })
  );

  const strapWebbing = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x2b2c27,
      normalMap: tex.corduraOliveNormal,
      normalScale: new THREE.Vector2(0.95, 0.95),
      roughnessMap: tex.corduraOliveRoughness,
      roughness: 1.0,
      metalness: 0.03,
      sheen: 0.25,
      sheenRoughness: 0.82,
      envMapIntensity: 0.72,
    })
  );

  const highlightEmissive = track(
    new THREE.MeshStandardMaterial({
      color: 0xe2a84b,
      emissive: 0xe2a84b,
      emissiveIntensity: 0.45,
      roughness: 0.4,
      metalness: 0.3,
    })
  );

  return {
    navyJacket,
    navyTrousers,
    hoodGreyLining,
    sasBalaclava,
    oliveCordura,
    olivePouch,
    gasMaskRubber,
    gasMaskRimMetal,
    gasMaskLens,
    filterBlueRing,
    unionJackPatch,
    kneePadShell,
    kneePadRivet,
    holsterKydex,
    gloveLeather,
    blackBootLeather,
    bootRubberSole,
    ribKnitBalaclava,
    phoenixHeadBalaclava,
    knitEyeTrim,
    plaidShirt,
    tanKevlarVest,
    tanPouch,
    brownCargo,
    tanBootSuede,
    brassBuckle,
    skin,
    lips,
    eyebrow,
    eyeIris,
    gunmetal,
    weaponPolymer,
    woodFurniture,
    strapWebbing,
    highlightEmissive,
    dispose: () => {
      all.forEach((m) => m.dispose());
    },
  };
}
