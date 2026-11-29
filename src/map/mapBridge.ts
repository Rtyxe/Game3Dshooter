import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { AABBCollider } from './layout';
import { buildTextureLibrary as buildRawTextureLibrary, createSignMaterial } from './textures.js';
import { buildMaterialLibrary } from './materials.js';
import { buildBuildings as buildBuildingsJS } from './buildings.js';
import { buildSites } from './sites.js';
import { buildStreetsAndEnvironment } from './streets.js';
import { buildSewers } from './sewers.js';
import { buildDecalsAndRubble } from './decals.js';
import { buildProps, PROP_TYPE_CATALOG } from './props.js';
import { buildAtmosphere } from './atmosphere.js';

export type QualityLevel = 'low' | 'medium' | 'high' | 'ultra';

export interface TextureLibrary {
  raw: ReturnType<typeof buildRawTextureLibrary>;
  matLib: ReturnType<typeof buildMaterialLibrary>;
  maxAniso: number;
  wallMaterials: THREE.MeshStandardMaterial[];
  interiorWallMat: THREE.MeshStandardMaterial;
  parapetMat: THREE.MeshStandardMaterial;
  roadMat: THREE.MeshStandardMaterial;
  sidewalkMat: THREE.MeshStandardMaterial;
  desertFloorMat: THREE.MeshStandardMaterial;
  sewerFloorMat: THREE.MeshStandardMaterial;
  sewerWallMat: THREE.MeshStandardMaterial;
  puddleMat: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial;
  woodMat: THREE.MeshStandardMaterial;
  crateWoodMat: THREE.MeshStandardMaterial;
  crateMetalMat: THREE.MeshStandardMaterial;
  tealShutterMat: THREE.MeshStandardMaterial;
  blueShutterMat: THREE.MeshStandardMaterial;
  darkGlassMat: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial;
  concreteBarrierMat: THREE.MeshStandardMaterial;
  rustySteelMat: THREE.MeshStandardMaterial;
  cleanSteelMat: THREE.MeshStandardMaterial;
  pipeSteelMat: THREE.MeshStandardMaterial;
  tireRubberMat: THREE.MeshStandardMaterial;
  chromeMat: THREE.MeshStandardMaterial;
  aHazardMat: THREE.MeshStandardMaterial;
  bZoneMat: THREE.MeshStandardMaterial;
  graffitiMat: THREE.MeshStandardMaterial;
  parkingGroundMat: THREE.MeshStandardMaterial;
  contactShadowTex: THREE.CanvasTexture | null;
  dustSpriteTex: THREE.CanvasTexture | null;
  containerMaterials: Map<string, THREE.MeshStandardMaterial>;
  signMaterials: Map<string, THREE.MeshStandardMaterial>;
  disposables: (THREE.Texture | THREE.Material)[];
}

export interface BuildingEntryRecord {
  id: string;
  index: number;
  archetype: string;
  seed: number;
  spec?: unknown;
  entry: {
    group: THREE.Group;
    wallMesh?: THREE.Mesh | null;
    wallCoreMesh?: THREE.Mesh | null;
    lod0DetailGroup: THREE.Group;
    lod1TrimGroup: THREE.Group;
    center: THREE.Vector3;
    radius: number;
    disposables: { dispose: () => void }[];
  };
  rebuild: (nextSeed: number) => unknown;
}

export interface BuildingBuildResult {
  group: THREE.Group;
  buildingEntries: BuildingEntryRecord[];
  interiorLights: THREE.PointLight[];
  disposables: { dispose: () => void }[];
}

export interface SitesBuildResult {
  group: THREE.Group;
  sewerLights: THREE.PointLight[];
  sewerSpotLight: THREE.SpotLight | null;
  update: (elapsed: number) => void;
  disposables: { dispose: () => void }[];
}

export interface PropsBuildResult {
  group: THREE.Group;
  propColliders: AABBCollider[];
  dustPoints: THREE.Points;
  propCatalogCount: number;
  update: (elapsed: number, dt: number) => void;
  disposables: { dispose: () => void }[];
}

export { createSignMaterial, PROP_TYPE_CATALOG };

export function buildTextureLibrary(
  renderer: THREE.WebGLRenderer,
  opts: { quality?: QualityLevel; isSoftwareGl?: boolean } = {},
): TextureLibrary {
  const raw = buildRawTextureLibrary(renderer, opts);
  const matLib = buildMaterialLibrary(raw, opts);

  const tireRubberMat = new THREE.MeshStandardMaterial({
    color: '#232220',
    roughness: 0.9,
    metalness: 0.05,
  });

  const disposables: (THREE.Texture | THREE.Material)[] = [
    ...raw.disposables,
    ...matLib.disposables,
    tireRubberMat,
  ];

  return {
    raw,
    matLib,
    maxAniso: raw.maxAniso,
    wallMaterials: matLib.wallMaterials,
    interiorWallMat: matLib.interiorRoomWallMat,
    parapetMat: matLib.corniceMat,
    roadMat: matLib.roadSplatMat,
    sidewalkMat: matLib.sidewalkMat,
    desertFloorMat: matLib.desertRockMat,
    sewerFloorMat: matLib.sewerFloorMat,
    sewerWallMat: matLib.sewerWallMat,
    puddleMat: matLib.puddleMat,
    woodMat: matLib.woodMat,
    crateWoodMat: matLib.crateWoodMat,
    crateMetalMat: matLib.crateMetalMat,
    tealShutterMat: matLib.tealShutterMat,
    blueShutterMat: matLib.blueShutterMat,
    darkGlassMat: matLib.windowGlassMat,
    concreteBarrierMat: matLib.concreteMat,
    rustySteelMat: matLib.rustySteelMat,
    cleanSteelMat: matLib.cleanSteelMat,
    pipeSteelMat: matLib.pipeSteelMat,
    tireRubberMat,
    chromeMat: matLib.chromeMat,
    aHazardMat: matLib.aHazardMat,
    bZoneMat: matLib.bZoneMat,
    graffitiMat: matLib.graffitiMat,
    parkingGroundMat: matLib.parkingGroundMat,
    contactShadowTex: raw.contactShadowTex as THREE.CanvasTexture | null,
    dustSpriteTex: raw.dustSpriteTex as THREE.CanvasTexture | null,
    containerMaterials: raw.containerMaterials,
    signMaterials: raw.signMaterials,
    disposables,
  };
}

export function buildBuildings(texLib: TextureLibrary): BuildingBuildResult {
  return buildBuildingsJS(texLib.raw, texLib.matLib) as BuildingBuildResult;
}

function batchStaticGroupByMaterial(
  root: THREE.Group,
  disposables: { dispose: () => void }[],
) {
  root.updateMatrixWorld(true);
  const invRoot = root.matrixWorld.clone().invert();
  const relMatrix = new THREE.Matrix4();
  const buckets = new Map<string, { mat: THREE.Material; geos: THREE.BufferGeometry[]; cast: boolean; recv: boolean }>();
  const removeMeshes: THREE.Mesh[] = [];

  root.traverse((obj) => {
    const m = obj as THREE.Mesh & { isInstancedMesh?: boolean };
    if (!m.isMesh || m.isInstancedMesh || !m.geometry || !m.material || Array.isArray(m.material)) return;
    if (m.userData?.noBatch) return;
    const mat = m.material;
    const key = `${mat.uuid}_${m.castShadow ? 1 : 0}_${m.receiveShadow ? 1 : 0}`;
    let b = buckets.get(key);
    if (!b) {
      b = { mat, geos: [], cast: m.castShadow, recv: m.receiveShadow };
      buckets.set(key, b);
    }
    const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
    relMatrix.multiplyMatrices(invRoot, m.matrixWorld);
    g.applyMatrix4(relMatrix);
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) {
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    }
    for (const attr of Object.keys(g.attributes)) {
      if (attr !== 'position' && attr !== 'normal' && attr !== 'uv') {
        g.deleteAttribute(attr);
      }
    }
    b.geos.push(g);
    removeMeshes.push(m);
  });

  if (removeMeshes.length < 4) return;
  for (const m of removeMeshes) m.parent?.remove(m);
  for (const { mat, geos, cast, recv } of buckets.values()) {
    if (geos.length === 0) continue;
    const merged = mergeGeometries(geos, false);
    for (const g of geos) g.dispose();
    if (!merged) continue;
    if (merged.attributes.uv) merged.setAttribute('uv2', merged.attributes.uv.clone());
    const mesh = new THREE.Mesh(merged, mat);
    mesh.castShadow = cast;
    mesh.receiveShadow = recv;
    root.add(mesh);
    disposables.push(merged);
  }
}

export function buildSitesAndGround(texLib: TextureLibrary): SitesBuildResult {
  const group = new THREE.Group();
  group.name = 'SitesStreetsSewersGroup';

  const streetsRes = buildStreetsAndEnvironment(texLib.raw, texLib.matLib);
  const sitesRes = buildSites(texLib.raw, texLib.matLib);
  const sewersRes = buildSewers(texLib.matLib);
  const decalsRes = buildDecalsAndRubble(texLib.raw, texLib.matLib);

  const mergedDisposables: { dispose: () => void }[] = [];
  batchStaticGroupByMaterial(streetsRes.group, mergedDisposables);
  batchStaticGroupByMaterial(sitesRes.group, mergedDisposables);
  batchStaticGroupByMaterial(decalsRes.group, mergedDisposables);

  group.add(streetsRes.group, sitesRes.group, sewersRes.group, decalsRes.group);

  return {
    group,
    sewerLights: sewersRes.sewerLights,
    sewerSpotLight: sewersRes.sewerSpotLight,
    update: (elapsed: number) => sewersRes.update(elapsed),
    disposables: [
      ...streetsRes.disposables,
      ...sitesRes.disposables,
      ...sewersRes.disposables,
      ...decalsRes.disposables,
      ...mergedDisposables,
    ],
  };
}

export function buildPropsAndAtmosphere(texLib: TextureLibrary): PropsBuildResult {
  const group = new THREE.Group();
  group.name = 'PropsAndAtmosphereGroup';

  const propsRes = buildProps(texLib.raw, texLib.matLib);
  const atmosRes = buildAtmosphere(texLib.raw, texLib.matLib);
  group.add(propsRes.group, atmosRes.group);

  return {
    group,
    propColliders: propsRes.propColliders as AABBCollider[],
    dustPoints: propsRes.dustPoints,
    propCatalogCount: propsRes.propCatalogCount,
    update: (elapsed: number, dt: number) => {
      propsRes.update(elapsed, dt);
      atmosRes.update(elapsed, dt);
    },
    disposables: [...propsRes.disposables, ...atmosRes.disposables],
  };
}
