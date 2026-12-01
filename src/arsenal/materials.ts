import * as THREE from 'three';
import type { ProceduralTextures } from './textures';

export interface ArsenalMaterials {
  gunmetalDark: THREE.MeshStandardMaterial;
  gunmetalSteel: THREE.MeshPhysicalMaterial;
  oliveTube: THREE.MeshStandardMaterial;
  woodLaminate: THREE.MeshStandardMaterial;
  brass: THREE.MeshStandardMaterial;
  copperBand: THREE.MeshStandardMaterial;
  rubberMatte: THREE.MeshStandardMaterial;
  minigunBarrels: THREE.MeshPhysicalMaterial;
  medWhitePolymer: THREE.MeshPhysicalMaterial;
  medRedAccent: THREE.MeshStandardMaterial;
  medCrossPlate: THREE.MeshStandardMaterial;
  largeMedOliveCase: THREE.MeshStandardMaterial;
  largeMedPlate: THREE.MeshStandardMaterial;
  medBottleGlass: THREE.MeshStandardMaterial;
  medBlueFluid: THREE.MeshStandardMaterial;
  jerryRedSteel: THREE.MeshPhysicalMaterial;
  jerryDecalPlate: THREE.MeshStandardMaterial;
  chromeSteel: THREE.MeshPhysicalMaterial;
  standSteel: THREE.MeshStandardMaterial;
  muzzleFlash: THREE.MeshBasicMaterial;
  rocketFlame: THREE.MeshBasicMaterial;
  tracerBolt: THREE.MeshBasicMaterial;
  dispose: () => void;
}

export function createArsenalMaterials(textures: ProceduralTextures): ArsenalMaterials {
  const gunmetalDark = new THREE.MeshStandardMaterial({
    color: 0x262b33,
    metalness: 0.85,
    roughness: 0.34,
    bumpMap: textures.brushedMetalBump,
    bumpScale: 0.004,
  });

  const gunmetalSteel = new THREE.MeshPhysicalMaterial({
    color: 0x4b5563,
    metalness: 0.92,
    roughness: 0.24,
    anisotropy: 0.7,
    bumpMap: textures.brushedMetalBump,
    bumpScale: 0.005,
  });

  const oliveTube = new THREE.MeshStandardMaterial({
    color: 0x3b4832,
    metalness: 0.38,
    roughness: 0.54,
    bumpMap: textures.brushedMetalBump,
    bumpScale: 0.003,
  });

  const woodLaminate = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.woodAlbedo,
    bumpMap: textures.woodBump,
    bumpScale: 0.008,
    metalness: 0.05,
    roughness: 0.62,
  });

  const brass = new THREE.MeshStandardMaterial({
    color: 0xd4a44a,
    metalness: 0.92,
    roughness: 0.22,
  });

  const copperBand = new THREE.MeshStandardMaterial({
    color: 0xb86438,
    metalness: 0.88,
    roughness: 0.28,
  });

  const rubberMatte = new THREE.MeshStandardMaterial({
    color: 0x17191d,
    metalness: 0.04,
    roughness: 0.86,
  });

  // Dynamic barrel material that heats up to cherry-orange glow during sustained fire
  const minigunBarrels = new THREE.MeshPhysicalMaterial({
    color: 0x2b313a,
    metalness: 0.9,
    roughness: 0.28,
    anisotropy: 0.7,
    emissive: new THREE.Color(0xff3800),
    emissiveIntensity: 0,
    bumpMap: textures.brushedMetalBump,
    bumpScale: 0.004,
  });

  const medWhitePolymer = new THREE.MeshPhysicalMaterial({
    color: 0xeff3f7,
    metalness: 0.06,
    roughness: 0.34,
    clearcoat: 0.35,
    clearcoatRoughness: 0.28,
  });

  const medRedAccent = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    metalness: 0.1,
    roughness: 0.38,
  });

  const medCrossPlate = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.medCrossDecal,
    metalness: 0.05,
    roughness: 0.35,
  });

  const largeMedOliveCase = new THREE.MeshStandardMaterial({
    color: 0x2f3b32,
    metalness: 0.12,
    roughness: 0.64,
  });

  const largeMedPlate = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.largeMedCrossDecal,
    metalness: 0.08,
    roughness: 0.36,
  });

  const medBottleGlass = new THREE.MeshPhysicalMaterial({
    color: 0xdbeafe,
    metalness: 0.05,
    roughness: 0.12,
    transparent: true,
    opacity: 0.65,
  });

  const medBlueFluid = new THREE.MeshStandardMaterial({
    color: 0x0284c7,
    metalness: 0.05,
    roughness: 0.22,
  });

  const jerryRedSteel = new THREE.MeshPhysicalMaterial({
    color: 0xb91c1c,
    metalness: 0.45,
    roughness: 0.34,
    clearcoat: 0.45,
    clearcoatRoughness: 0.25,
    bumpMap: textures.brushedMetalBump,
    bumpScale: 0.003,
  });

  const jerryDecalPlate = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.jerrycanDecal,
    metalness: 0.32,
    roughness: 0.42,
  });

  const chromeSteel = new THREE.MeshPhysicalMaterial({
    color: 0xd1d5db,
    metalness: 0.96,
    roughness: 0.14,
  });

  const standSteel = new THREE.MeshStandardMaterial({
    color: 0x2a303a,
    metalness: 0.65,
    roughness: 0.56,
  });

  const muzzleFlash = new THREE.MeshBasicMaterial({
    color: 0xffa630,
    map: textures.flareGlow,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const rocketFlame = new THREE.MeshBasicMaterial({
    color: 0xff8a1f,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const tracerBolt = new THREE.MeshBasicMaterial({
    color: 0xffdf7a,
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const allMaterials = [
    gunmetalDark,
    gunmetalSteel,
    oliveTube,
    woodLaminate,
    brass,
    copperBand,
    rubberMatte,
    minigunBarrels,
    medWhitePolymer,
    medRedAccent,
    medCrossPlate,
    largeMedOliveCase,
    largeMedPlate,
    medBottleGlass,
    medBlueFluid,
    jerryRedSteel,
    jerryDecalPlate,
    chromeSteel,
    standSteel,
    muzzleFlash,
    rocketFlame,
    tracerBolt,
  ];

  return {
    gunmetalDark,
    gunmetalSteel,
    oliveTube,
    woodLaminate,
    brass,
    copperBand,
    rubberMatte,
    minigunBarrels,
    medWhitePolymer,
    medRedAccent,
    medCrossPlate,
    largeMedOliveCase,
    largeMedPlate,
    medBottleGlass,
    medBlueFluid,
    jerryRedSteel,
    jerryDecalPlate,
    chromeSteel,
    standSteel,
    muzzleFlash,
    rocketFlame,
    tracerBolt,
    dispose: () => {
      allMaterials.forEach((m) => m.dispose());
    },
  };
}
