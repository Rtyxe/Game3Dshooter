import * as THREE from 'three';
import { AABBCollider, getZoneAt } from '../map/layout';

export type DevObjectCategory = 'prop' | 'vehicle' | 'container' | 'building' | 'landmark';

export interface DevObjectInfo {
  id: string;
  name: string;
  category: DevObjectCategory;
  zone: string;
  x: number;
  y: number;
  z: number;
  colliderId: string | null;
  deleted: boolean;
}

interface RawDevItemMeta {
  id: string;
  name: string;
  category: DevObjectCategory;
  colliderId?: string | null;
  x: number;
  y?: number;
  z: number;
  shadowIndices?: number[];
  shadowIndex?: number | null;
}

interface ObjectEntry {
  kind: 'object';
  info: DevObjectInfo;
  object: THREE.Object3D;
  shadowIndices: number[];
}

interface InstanceEntry {
  kind: 'instance';
  info: DevObjectInfo;
  inst: THREE.InstancedMesh;
  instanceIndex: number;
  originalMatrix: THREE.Matrix4;
  shadowIndex: number | null;
}

type RegistryEntry = ObjectEntry | InstanceEntry;

const DELETED_STORAGE_KEY = 'mirage_dev_deleted_v1';
const PERSIST_STORAGE_KEY = 'mirage_dev_persist_v1';

const ZERO_MATRIX = new THREE.Matrix4().makeScale(0, 0, 0);
const HELPER_NAMES = new Set([
  'DevSelectionBoxHelper',
  'ColliderDebugHelpers',
  'WallNormalsDebugHelpers',
  'WallBBoxDebugHelpers',
]);

function readPersistFlag(): boolean {
  try {
    const raw = window.localStorage.getItem(PERSIST_STORAGE_KEY);
    return raw === null ? true : raw === '1';
  } catch {
    return true;
  }
}

function readStoredDeletedIds(): string[] {
  try {
    const raw = window.localStorage.getItem(DELETED_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function writeStoredDeletedIds(ids: string[]): void {
  try {
    if (ids.length === 0) {
      window.localStorage.removeItem(DELETED_STORAGE_KEY);
    } else {
      window.localStorage.setItem(DELETED_STORAGE_KEY, JSON.stringify(ids));
    }
  } catch {
    // ignore storage quota errors
  }
}

function isObjectBranchVisible(obj: THREE.Object3D | null): boolean {
  let cur: THREE.Object3D | null = obj;
  while (cur) {
    if (!cur.visible) return false;
    cur = cur.parent;
  }
  return true;
}

export function createDevObjectEditor(
  scene: THREE.Scene,
  camera: THREE.Camera,
  staticColliders: AABBCollider[],
  onMutate: () => void,
) {
  const entries = new Map<string, RegistryEntry>();
  const orderedIds: string[] = [];
  const colliderBackup = new Map<string, AABBCollider>();
  for (const c of staticColliders) {
    colliderBackup.set(c.id, c);
  }

  let shadowInst: THREE.InstancedMesh | null = null;
  const originalShadowMatrices = new Map<number, THREE.Matrix4>();
  const shadowRefCounts = new Map<number, number>();

  let persistEnabled = readPersistFlag();
  let selectedId: string | null = null;

  const selectionBox = new THREE.Box3();
  const selectionHelper = new THREE.Box3Helper(selectionBox, new THREE.Color('#FF4D4D'));
  selectionHelper.name = 'DevSelectionBoxHelper';
  selectionHelper.visible = false;
  scene.add(selectionHelper);

  const scanScene = () => {
    entries.clear();
    orderedIds.length = 0;
    shadowInst = null;
    originalShadowMatrices.clear();
    shadowRefCounts.clear();

    scene.updateMatrixWorld(true);

    scene.traverse((obj) => {
      if (obj.userData?.isContactShadowInst && (obj as THREE.InstancedMesh).isInstancedMesh) {
        shadowInst = obj as THREE.InstancedMesh;
      }

      const devItem = obj.userData?.devItem as RawDevItemMeta | undefined;
      if (devItem && devItem.id && !entries.has(devItem.id)) {
        const y = devItem.y ?? 0;
        const info: DevObjectInfo = {
          id: devItem.id,
          name: devItem.name || devItem.id,
          category: devItem.category || 'prop',
          zone: getZoneAt(devItem.x, y, devItem.z),
          x: devItem.x,
          y,
          z: devItem.z,
          colliderId: devItem.colliderId ?? null,
          deleted: !obj.visible,
        };
        entries.set(info.id, {
          kind: 'object',
          info,
          object: obj,
          shadowIndices: Array.isArray(devItem.shadowIndices) ? devItem.shadowIndices : [],
        });
        orderedIds.push(info.id);
      }

      const instMeta = obj.userData?.devInstanceMeta as RawDevItemMeta[] | undefined;
      if (instMeta && (obj as THREE.InstancedMesh).isInstancedMesh) {
        const inst = obj as THREE.InstancedMesh;
        instMeta.forEach((meta, idx) => {
          if (!meta || !meta.id || entries.has(meta.id)) return;
          const m = new THREE.Matrix4();
          inst.getMatrixAt(idx, m);
          const y = meta.y ?? 0;
          const info: DevObjectInfo = {
            id: meta.id,
            name: meta.name || meta.id,
            category: meta.category || 'prop',
            zone: getZoneAt(meta.x, y, meta.z),
            x: meta.x,
            y,
            z: meta.z,
            colliderId: meta.colliderId ?? null,
            deleted: false,
          };
          entries.set(info.id, {
            kind: 'instance',
            info,
            inst,
            instanceIndex: idx,
            originalMatrix: m,
            shadowIndex: typeof meta.shadowIndex === 'number' ? meta.shadowIndex : null,
          });
          orderedIds.push(info.id);
        });
      }
    });

    const activeShadowInst = shadowInst as THREE.InstancedMesh | null;
    if (activeShadowInst) {
      for (const entry of entries.values()) {
        const indices =
          entry.kind === 'object'
            ? entry.shadowIndices
            : entry.shadowIndex !== null
              ? [entry.shadowIndex]
              : [];
        for (const sIdx of indices) {
          if (!originalShadowMatrices.has(sIdx)) {
            const sm = new THREE.Matrix4();
            activeShadowInst.getMatrixAt(sIdx, sm);
            originalShadowMatrices.set(sIdx, sm);
          }
        }
      }
    }
  };

  const hideShadowIndex = (sIdx: number) => {
    if (!shadowInst) return;
    const prev = shadowRefCounts.get(sIdx) ?? 0;
    shadowRefCounts.set(sIdx, prev + 1);
    if (prev === 0) {
      shadowInst.setMatrixAt(sIdx, ZERO_MATRIX);
      shadowInst.instanceMatrix.needsUpdate = true;
    }
  };

  const restoreShadowIndex = (sIdx: number) => {
    if (!shadowInst) return;
    const prev = shadowRefCounts.get(sIdx) ?? 0;
    const next = Math.max(0, prev - 1);
    shadowRefCounts.set(sIdx, next);
    if (next === 0) {
      const orig = originalShadowMatrices.get(sIdx);
      if (orig) {
        shadowInst.setMatrixAt(sIdx, orig);
        shadowInst.instanceMatrix.needsUpdate = true;
      }
    }
  };

  const removeCollider = (colliderId: string | null) => {
    if (!colliderId) return;
    for (let i = staticColliders.length - 1; i >= 0; i--) {
      if (staticColliders[i].id === colliderId) {
        staticColliders.splice(i, 1);
      }
    }
  };

  const restoreCollider = (colliderId: string | null) => {
    if (!colliderId) return;
    const exists = staticColliders.some((c) => c.id === colliderId);
    if (!exists) {
      const orig = colliderBackup.get(colliderId);
      if (orig) staticColliders.push(orig);
    }
  };

  const syncStorage = () => {
    if (!persistEnabled) return;
    const deletedIds: string[] = [];
    for (const id of orderedIds) {
      const e = entries.get(id);
      if (e?.info.deleted) deletedIds.push(id);
    }
    writeStoredDeletedIds(deletedIds);
  };

  const updateSelectionBox = () => {
    if (!selectedId) {
      selectionHelper.visible = false;
      return;
    }
    const entry = entries.get(selectedId);
    if (!entry || entry.info.deleted) {
      selectionHelper.visible = false;
      return;
    }

    scene.updateMatrixWorld(true);
    if (entry.kind === 'object') {
      selectionBox.setFromObject(entry.object);
    } else {
      const geo = entry.inst.geometry;
      if (!geo.boundingBox) geo.computeBoundingBox();
      if (geo.boundingBox) {
        const worldMat = new THREE.Matrix4().multiplyMatrices(entry.inst.matrixWorld, entry.originalMatrix);
        selectionBox.copy(geo.boundingBox).applyMatrix4(worldMat);
      } else {
        selectionBox.makeEmpty();
      }
    }

    if (selectionBox.isEmpty()) {
      selectionHelper.visible = false;
      return;
    }
    selectionBox.expandByScalar(0.06);
    selectionHelper.box.copy(selectionBox);
    selectionHelper.visible = true;
  };

  const deleteItem = (id: string, opts: { silent?: boolean } = {}): boolean => {
    const entry = entries.get(id);
    if (!entry || entry.info.deleted) return false;

    entry.info.deleted = true;
    if (entry.kind === 'object') {
      entry.object.visible = false;
      for (const sIdx of entry.shadowIndices) hideShadowIndex(sIdx);
    } else {
      entry.inst.setMatrixAt(entry.instanceIndex, ZERO_MATRIX);
      entry.inst.instanceMatrix.needsUpdate = true;
      if (entry.shadowIndex !== null) hideShadowIndex(entry.shadowIndex);
    }

    removeCollider(entry.info.colliderId);

    if (selectedId === id) {
      selectedId = null;
      selectionHelper.visible = false;
    }

    if (!opts.silent) {
      syncStorage();
      onMutate();
    }
    return true;
  };

  const restoreItem = (id: string, opts: { silent?: boolean } = {}): boolean => {
    const entry = entries.get(id);
    if (!entry || !entry.info.deleted) return false;

    entry.info.deleted = false;
    if (entry.kind === 'object') {
      entry.object.visible = true;
      for (const sIdx of entry.shadowIndices) restoreShadowIndex(sIdx);
    } else {
      entry.inst.setMatrixAt(entry.instanceIndex, entry.originalMatrix);
      entry.inst.instanceMatrix.needsUpdate = true;
      if (entry.shadowIndex !== null) restoreShadowIndex(entry.shadowIndex);
    }

    restoreCollider(entry.info.colliderId);

    if (!opts.silent) {
      syncStorage();
      onMutate();
    }
    return true;
  };

  const restoreAll = (): number => {
    let count = 0;
    for (const id of orderedIds) {
      if (restoreItem(id, { silent: true })) count++;
    }
    if (count > 0) {
      syncStorage();
      onMutate();
    }
    return count;
  };

  const selectItem = (id: string | null): DevObjectInfo | null => {
    if (!id) {
      selectedId = null;
      selectionHelper.visible = false;
      return null;
    }
    const entry = entries.get(id);
    if (!entry) {
      selectedId = null;
      selectionHelper.visible = false;
      return null;
    }
    selectedId = id;
    updateSelectionBox();
    return { ...entry.info };
  };

  const raycaster = new THREE.Raycaster();
  const ndcVec = new THREE.Vector2();

  const resolveHitToEntry = (hit: THREE.Intersection): RegistryEntry | null => {
    const obj = hit.object;
    if (!obj) return null;

    if ((obj as THREE.InstancedMesh).isInstancedMesh && typeof hit.instanceId === 'number') {
      const instMeta = obj.userData?.devInstanceMeta as RawDevItemMeta[] | undefined;
      const meta = instMeta?.[hit.instanceId];
      if (meta?.id) {
        const entry = entries.get(meta.id);
        if (entry && !entry.info.deleted) return entry;
      }
    }

    let cur: THREE.Object3D | null = obj;
    while (cur) {
      if (HELPER_NAMES.has(cur.name)) return null;
      const devItem = cur.userData?.devItem as RawDevItemMeta | undefined;
      if (devItem?.id) {
        const entry = entries.get(devItem.id);
        if (entry && !entry.info.deleted) return entry;
      }
      cur = cur.parent;
    }
    return null;
  };

  const pickAtNdc = (ndcX: number, ndcY: number): DevObjectInfo | null => {
    ndcVec.set(ndcX, ndcY);
    raycaster.setFromCamera(ndcVec, camera);

    const targets = scene.children.filter((c) => !HELPER_NAMES.has(c.name) && c.visible);
    const hits = raycaster.intersectObjects(targets, true);

    for (const hit of hits) {
      if (!isObjectBranchVisible(hit.object)) continue;
      if (hit.object.userData?.isContactShadowInst) continue;

      if ((hit.object as THREE.InstancedMesh).isInstancedMesh && typeof hit.instanceId === 'number') {
        const instMeta = hit.object.userData?.devInstanceMeta as RawDevItemMeta[] | undefined;
        const meta = instMeta?.[hit.instanceId];
        if (meta?.id && entries.get(meta.id)?.info.deleted) {
          continue;
        }
      }

      const resolved = resolveHitToEntry(hit);
      if (resolved) {
        selectedId = resolved.info.id;
        updateSelectionBox();
        return { ...resolved.info };
      }

      // Stop if ray hits solid terrain/walls that aren't deletable models so we don't pick behind a wall
      const hitMesh = hit.object as THREE.Mesh;
      if (hitMesh.isMesh && hitMesh.material) {
        const mat = Array.isArray(hitMesh.material) ? hitMesh.material[0] : hitMesh.material;
        if (!mat?.transparent) {
          break;
        }
      }
    }

    return null;
  };

  const refreshBuildingBindings = (buildingEntries: { id: string; entry: { group: THREE.Group } }[]) => {
    for (const rec of buildingEntries) {
      const existing = entries.get(rec.id);
      if (existing && existing.kind === 'object') {
        existing.object = rec.entry.group;
        rec.entry.group.visible = !existing.info.deleted;
      }
    }
    updateSelectionBox();
  };

  const setPersist = (enabled: boolean) => {
    persistEnabled = enabled;
    try {
      window.localStorage.setItem(PERSIST_STORAGE_KEY, enabled ? '1' : '0');
    } catch {
      // ignore
    }
    if (enabled) {
      syncStorage();
    } else {
      writeStoredDeletedIds([]);
    }
  };

  // Initial scan + apply persisted deletions if enabled
  scanScene();
  if (persistEnabled) {
    const savedDeleted = readStoredDeletedIds();
    for (const id of savedDeleted) {
      deleteItem(id, { silent: true });
    }
  }

  return {
    getItems: (): DevObjectInfo[] => orderedIds.map((id) => ({ ...entries.get(id)!.info })),
    getDeletedIds: (): string[] =>
      orderedIds.filter((id) => entries.get(id)?.info.deleted),
    getSelectedId: () => selectedId,
    selectItem,
    pickAtNdc,
    pickAtCrosshair: () => pickAtNdc(0, 0),
    deleteItem: (id: string) => deleteItem(id),
    restoreItem: (id: string) => restoreItem(id),
    restoreAll,
    setPersist,
    getPersist: () => persistEnabled,
    refreshBuildingBindings,
    dispose: () => {
      scene.remove(selectionHelper);
      selectionHelper.dispose();
    },
  };
}
