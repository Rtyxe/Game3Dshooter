import * as THREE from 'three';
import { OperativeRig } from './anatomy';
import { BodyBuildId, OperativeId } from './characterSpec';
import { CharacterMaterialLibrary, createCharacterMaterials } from './materials';
import { buildPhoenixOperative } from './phoenixOperative';
import { buildSasOperative } from './sasOperative';
import { ProceduralTextureSet, createProceduralTextures } from './textures';

export interface CreateRigOptions {
  /** Enable Three.js layer 1 on selectable gear meshes (for studio raycast inspection). */
  enableSelectionLayer?: boolean;
  castShadow?: boolean;
  receiveShadow?: boolean;
}

/**
 * Shared asset pool for procedural character textures and PBR materials.
 * Ensures multiple operatives on a map share one GPU texture/material set
 * instead of regenerating CanvasTextures per entity.
 */
export class CharacterAssetPool {
  public readonly textures: ProceduralTextureSet;
  public readonly materials: CharacterMaterialLibrary;
  private disposed = false;

  constructor(maxAnisotropy: number, isSoftwareGl: boolean) {
    this.textures = createProceduralTextures(maxAnisotropy);
    this.materials = createCharacterMaterials(this.textures, isSoftwareGl);
  }

  public createOperativeRig(
    operativeId: OperativeId,
    buildId: BodyBuildId = 'standard',
    options: CreateRigOptions = {},
  ): OperativeRig {
    if (this.disposed) {
      throw new Error('Cannot createOperativeRig from a disposed CharacterAssetPool');
    }

    const rig =
      operativeId === 'sas'
        ? buildSasOperative(this.materials, buildId)
        : buildPhoenixOperative(this.materials, buildId);

    const enableSelectionLayer = options.enableSelectionLayer ?? false;
    const castShadow = options.castShadow ?? true;
    const receiveShadow = options.receiveShadow ?? true;

    rig.root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = castShadow;
      mesh.receiveShadow = receiveShadow;
      if (!enableSelectionLayer) {
        mesh.layers.set(0);
      }
    });

    return rig;
  }

  /**
   * Disposes only per-instance geometries owned by a single OperativeRig,
   * leaving the shared materials and textures intact for other actors.
   */
  public disposeRigGeometries(rig: OperativeRig): void {
    const geometries = new Set<THREE.BufferGeometry>();
    rig.root.traverse((obj) => {
      const renderable = obj as THREE.Mesh | THREE.Line;
      if ((renderable as THREE.Mesh).isMesh || (renderable as THREE.Line).isLine) {
        if (renderable.geometry) {
          geometries.add(renderable.geometry);
        }
      }
    });
    for (const geo of geometries) {
      geo.dispose();
    }
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.materials.dispose();
    this.textures.dispose();
  }
}
