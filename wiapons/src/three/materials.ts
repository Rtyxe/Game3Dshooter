import * as THREE from 'three';
import { FinishId } from '../types/weapons';
import { ProceduralTexturePack } from './textures';

export interface WeaponMaterialSet {
  receiverMetal: THREE.MeshPhysicalMaterial;
  barrelMetal: THREE.MeshStandardMaterial;
  railAnodized: THREE.MeshStandardMaterial;
  boltChrome: THREE.MeshPhysicalMaterial;
  woodFurniture: THREE.MeshStandardMaterial;
  polymerFurniture: THREE.MeshStandardMaterial;
  polymerGrip: THREE.MeshStandardMaterial;
  rubberPad: THREE.MeshStandardMaterial;
  steelMag: THREE.MeshStandardMaterial;
  polymerMag: THREE.MeshStandardMaterial;
  bakeliteMag: THREE.MeshStandardMaterial;
  brassAccent: THREE.MeshStandardMaterial;
  tritiumSight: THREE.MeshStandardMaterial;
  opticGlass: THREE.MeshPhysicalMaterial;
  darkBore: THREE.MeshStandardMaterial;
  applyFinish: (finish: FinishId) => void;
  setWireframe: (enabled: boolean) => void;
  dispose: () => void;
}

export function createWeaponMaterialSet(textures: ProceduralTexturePack): WeaponMaterialSet {
  // Primary stamped/milled receiver steel
  const receiverMetal = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#252930'),
    metalness: 0.88,
    roughness: 0.36,
    roughnessMap: textures.metalRoughness,
    bumpMap: textures.metalBump,
    bumpScale: 0.004,
    clearcoat: 0.14,
    clearcoatRoughness: 0.45,
  });

  // Deeper manganese-phosphate barrel & gas block steel
  const barrelMetal = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#1a1d22'),
    metalness: 0.84,
    roughness: 0.44,
    roughnessMap: textures.metalRoughness,
    bumpMap: textures.metalBump,
    bumpScale: 0.003,
  });

  // Matte anodized aluminum Picatinny rails
  const railAnodized = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#1f2329'),
    metalness: 0.78,
    roughness: 0.34,
  });

  // Brushed stainless/chrome bolt carrier (crisp visual focal contrast)
  const boltChrome = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#c7cdd6'),
    metalness: 0.96,
    roughness: 0.16,
    anisotropy: 0.75,
    anisotropyRotation: 0,
  });

  // Laminated Russian birch wood (AK-47 & AKR classic furniture)
  const woodFurniture = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#b66a3c'),
    map: textures.woodAlbedo,
    bumpMap: textures.woodBump,
    bumpScale: 0.008,
    metalness: 0.02,
    roughness: 0.56,
  });

  // Matte glass-filled polyamide polymer (AK-12, AK-15, AK-200)
  const polymerFurniture = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#23262b'),
    bumpMap: textures.polymerBump,
    bumpScale: 0.006,
    metalness: 0.04,
    roughness: 0.78,
  });

  // High-grip stippled pistol grip & foregrip panels
  const polymerGrip = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#191b1f'),
    bumpMap: textures.polymerBump,
    bumpScale: 0.011,
    metalness: 0.02,
    roughness: 0.86,
  });

  // Soft rubber buttpad
  const rubberPad = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#131417'),
    metalness: 0.0,
    roughness: 0.94,
  });

  // Blued stamped steel 7.62 mag (AK-47)
  const steelMag = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#2c3037'),
    metalness: 0.82,
    roughness: 0.38,
    roughnessMap: textures.metalRoughness,
  });

  // Tactical polymer mag (AK-12, AK-15, AK-200)
  const polymerMag = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#1f2227'),
    bumpMap: textures.polymerBump,
    bumpScale: 0.007,
    metalness: 0.05,
    roughness: 0.74,
  });

  // Bakelite AG-4S composite mag (AKR)
  const bakeliteMag = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#b85928'),
    map: textures.bakeliteAlbedo,
    metalness: 0.06,
    roughness: 0.42,
  });

  // Cartridge brass inside mag witness windows / chamber
  const brassAccent = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#d4a64a'),
    metalness: 0.92,
    roughness: 0.22,
  });

  // High-visibility sight post dot
  const tritiumSight = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#d8f5d0'),
    emissive: new THREE.Color('#5ee87a'),
    emissiveIntensity: 0.65,
    roughness: 0.25,
    metalness: 0.1,
  });

  // Coated sapphire-emerald telescopic optic lens glass
  const opticGlass = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#0c222e'),
    metalness: 0.18,
    roughness: 0.05,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    reflectivity: 1.0,
  });

  // Deep matte cavity for hollow barrel bores, brake ports & ejection recesses
  const darkBore = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#07080b'),
    metalness: 0.15,
    roughness: 0.92,
  });

  const allMaterials: THREE.Material[] = [
    receiverMetal,
    barrelMetal,
    railAnodized,
    boltChrome,
    woodFurniture,
    polymerFurniture,
    polymerGrip,
    rubberPad,
    steelMag,
    polymerMag,
    bakeliteMag,
    brassAccent,
    tritiumSight,
    opticGlass,
    darkBore,
  ];

  const applyFinish = (finish: FinishId) => {
    switch (finish) {
      case 'standard':
        receiverMetal.color.set('#252930');
        barrelMetal.color.set('#1a1d22');
        railAnodized.color.set('#1f2329');
        boltChrome.color.set('#c7cdd6');
        woodFurniture.map = textures.woodAlbedo;
        woodFurniture.color.set('#b66a3c');
        woodFurniture.roughness = 0.56;
        polymerFurniture.color.set('#23262b');
        polymerGrip.color.set('#191b1f');
        steelMag.color.set('#2c3037');
        polymerMag.color.set('#1f2227');
        bakeliteMag.map = textures.bakeliteAlbedo;
        bakeliteMag.color.set('#b85928');
        break;

      case 'coyote':
        receiverMetal.color.set('#7a6248');
        barrelMetal.color.set('#2a2520');
        railAnodized.color.set('#5a4836');
        boltChrome.color.set('#b8afa2');
        woodFurniture.map = null;
        woodFurniture.color.set('#8e7355');
        woodFurniture.roughness = 0.72;
        polymerFurniture.color.set('#917556');
        polymerGrip.color.set('#2c2824');
        steelMag.color.set('#6d5841');
        polymerMag.color.set('#80674c');
        bakeliteMag.map = null;
        bakeliteMag.color.set('#876a4b');
        break;

      case 'carbon':
        receiverMetal.color.set('#17191e');
        barrelMetal.color.set('#111317');
        railAnodized.color.set('#14171c');
        boltChrome.color.set('#383e47');
        woodFurniture.map = null;
        woodFurniture.color.set('#1d2026');
        woodFurniture.roughness = 0.65;
        polymerFurniture.color.set('#191c22');
        polymerGrip.color.set('#121418');
        steelMag.color.set('#1c1f24');
        polymerMag.color.set('#181a20');
        bakeliteMag.map = null;
        bakeliteMag.color.set('#1d2026');
        break;

      case 'olive':
        receiverMetal.color.set('#444d3b');
        barrelMetal.color.set('#1c2019');
        railAnodized.color.set('#2e3428');
        boltChrome.color.set('#aeb5a8');
        woodFurniture.map = null;
        woodFurniture.color.set('#4c5741');
        woodFurniture.roughness = 0.72;
        polymerFurniture.color.set('#4b5541');
        polymerGrip.color.set('#22261e');
        steelMag.color.set('#3c4434');
        polymerMag.color.set('#434d3a');
        bakeliteMag.map = null;
        bakeliteMag.color.set('#4c5741');
        break;

      case 'arctic':
        receiverMetal.color.set('#cfd5dc');
        barrelMetal.color.set('#2b3138');
        railAnodized.color.set('#454d57');
        boltChrome.color.set('#dce2e8');
        woodFurniture.map = null;
        woodFurniture.color.set('#dfe4ea');
        woodFurniture.roughness = 0.68;
        polymerFurniture.color.set('#d5dbe2');
        polymerGrip.color.set('#2a3037');
        steelMag.color.set('#b8c0c8');
        polymerMag.color.set('#c4ccd4');
        bakeliteMag.map = null;
        bakeliteMag.color.set('#c9d0d8');
        break;
    }

    woodFurniture.needsUpdate = true;
    bakeliteMag.needsUpdate = true;
  };

  const setWireframe = (enabled: boolean) => {
    for (const mat of allMaterials) {
      (mat as THREE.MeshStandardMaterial).wireframe = enabled;
    }
  };

  return {
    receiverMetal,
    barrelMetal,
    railAnodized,
    boltChrome,
    woodFurniture,
    polymerFurniture,
    polymerGrip,
    rubberPad,
    steelMag,
    polymerMag,
    bakeliteMag,
    brassAccent,
    tritiumSight,
    opticGlass,
    darkBore,
    applyFinish,
    setWireframe,
    dispose: () => {
      for (const mat of allMaterials) {
        mat.dispose();
      }
    },
  };
}
