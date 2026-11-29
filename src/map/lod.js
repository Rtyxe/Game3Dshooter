import * as THREE from 'three';
import { VertexNormalsHelper } from 'three/examples/jsm/helpers/VertexNormalsHelper.js';
import { getZoneAt } from './layout';
import { QUALITY_PRESETS } from '../core/quality.js';
import { buildFallbackWallShell } from './walls.js';

export { QUALITY_PRESETS };

/**
 * 3-Tier Building LOD Controller, Startup Wall Audit & F3 Render Debug Manager (src/map/lod.js)
 */

/**
 * Validates every building entry has a wall mesh with non-zero triangles and a valid non-empty bounding box.
 * Automatically repairs missing walls with a fallback wall shell and logs diagnostic warnings.
 * @param {Array<any>} buildingEntries
 * @param {THREE.Material | null} [fallbackWallMat=null]
 */
export function validateBuildingWalls(buildingEntries, fallbackWallMat = null) {
  const details = [];
  let passed = 0;
  let failed = 0;
  const box = new THREE.Box3();
  const size = new THREE.Vector3();

  for (const rec of buildingEntries) {
    const e = rec.entry;
    let wallTriangles = 0;
    let wallMeshCount = 0;
    let hasValidBounds = false;
    let failureReason = '';

    e.group.updateMatrixWorld(true);
    box.makeEmpty();

    e.group.traverse((obj) => {
      if (!obj.isMesh || !obj.userData?.isWallMesh) return;
      wallMeshCount++;
      const pos = obj.geometry?.attributes?.position;
      if (!pos || pos.count === 0) return;
      const triCount = obj.geometry.index ? obj.geometry.index.count / 3 : pos.count / 3;
      wallTriangles += triCount;

      if (!obj.geometry.boundingBox) obj.geometry.computeBoundingBox();
      if (obj.geometry.boundingBox) {
        const worldBox = obj.geometry.boundingBox.clone().applyMatrix4(obj.matrixWorld);
        box.union(worldBox);
      }

      const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
      if (!mat) {
        failureReason = 'Missing material on wall mesh';
      } else if (mat.visible === false || mat.colorWrite === false || (mat.transparent && mat.opacity <= 0.01)) {
        failureReason = `Material hidden (visible=${mat.visible}, opacity=${mat.opacity}, colorWrite=${mat.colorWrite})`;
      }
    });

    if (!box.isEmpty()) {
      box.getSize(size);
      hasValidBounds =
        Number.isFinite(size.x) &&
        Number.isFinite(size.y) &&
        Number.isFinite(size.z) &&
        size.x > 0.1 &&
        size.y > 0.1 &&
        size.z > 0.1;
    }

    const ok = wallMeshCount > 0 && wallTriangles > 0 && hasValidBounds && !failureReason;
    if (!ok) {
      failed++;
      const reason =
        failureReason ||
        (wallMeshCount === 0
          ? 'No isWallMesh geometry found'
          : wallTriangles === 0
            ? 'Zero wall triangles'
            : 'Invalid or empty wall boundingBox');
      console.warn(`[WallAudit] Building ${rec.id} (${e.group.name}) failed: ${reason}`);
      if (fallbackWallMat && rec.spec) {
        const repaired = buildFallbackWallShell(rec.spec, fallbackWallMat, e.group, e.disposables);
        if (repaired) {
          e.wallMesh = repaired;
          console.warn(`[WallAudit] Built fallback wall shell for ${rec.id} (${e.group.name}).`);
        }
      }
      details.push({ id: rec.id, name: e.group.name, ok: false, triangles: wallTriangles, reason });
    } else {
      passed++;
      details.push({ id: rec.id, name: e.group.name, ok: true, triangles: Math.round(wallTriangles), reason: 'OK' });
    }
  }

  return {
    total: buildingEntries.length,
    passed,
    failed,
    details,
  };
}

export function createLODAndDebugManager(scene, buildingEntries, staticColliders) {
  let quality = 'high';
  let lodDebugMode = false;
  let wireframeMode = false;
  let doubleSideMode = false;
  let frustumCullingDisabled = false;
  let lodDisabled = false;
  let showNormals = false;
  let showBoundingBoxes = false;
  let showColliders = false;

  const savedFrustumState = new WeakMap();
  const savedSideState = new WeakMap();

  const colliderHelperGroup = new THREE.Group();
  colliderHelperGroup.name = 'ColliderDebugHelpers';
  colliderHelperGroup.visible = false;
  const lineMat = new THREE.LineBasicMaterial({ color: '#4EE38A' });
  const vehicleMat = new THREE.LineBasicMaterial({ color: '#FF9A3C' });
  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  const unitEdges = new THREE.EdgesGeometry(unitBox);
  unitBox.dispose();

  for (const c of staticColliders) {
    const sx = Math.max(0.05, c.maxX - c.minX);
    const sy = Math.max(0.05, c.maxY - c.minY);
    const sz = Math.max(0.05, c.maxZ - c.minZ);
    const seg = new THREE.LineSegments(unitEdges, c.tag === 'vehicle' ? vehicleMat : lineMat);
    seg.scale.set(sx, sy, sz);
    seg.position.set((c.minX + c.maxX) * 0.5, (c.minY + c.maxY) * 0.5, (c.minZ + c.maxZ) * 0.5);
    colliderHelperGroup.add(seg);
  }
  scene.add(colliderHelperGroup);

  const normalsHelperGroup = new THREE.Group();
  normalsHelperGroup.name = 'WallNormalsDebugHelpers';
  normalsHelperGroup.visible = false;
  scene.add(normalsHelperGroup);

  const bboxHelperGroup = new THREE.Group();
  bboxHelperGroup.name = 'WallBBoxDebugHelpers';
  bboxHelperGroup.visible = false;
  scene.add(bboxHelperGroup);

  const clearHelperGroup = (grp) => {
    while (grp.children.length > 0) {
      const child = grp.children[0];
      grp.remove(child);
      child.geometry?.dispose?.();
      if (child.material) {
        const mats = Array.isArray(child.material) ? child.material : [child.material];
        mats.forEach((m) => m.dispose?.());
      }
      child.dispose?.();
    }
  };

  const rebuildNormalsHelpers = () => {
    clearHelperGroup(normalsHelperGroup);
    if (!showNormals) return;
    scene.updateMatrixWorld(true);
    for (const rec of buildingEntries) {
      const mesh = rec.entry.wallMesh;
      if (mesh && mesh.geometry?.attributes?.normal) {
        const helper = new VertexNormalsHelper(mesh, 0.45, 0x4ee38a);
        normalsHelperGroup.add(helper);
      }
    }
  };

  const rebuildBBoxHelpers = () => {
    clearHelperGroup(bboxHelperGroup);
    if (!showBoundingBoxes) return;
    scene.updateMatrixWorld(true);
    for (const rec of buildingEntries) {
      const target = rec.entry.wallMesh || rec.entry.group;
      const box = new THREE.Box3().setFromObject(target);
      if (!box.isEmpty()) {
        const helper = new THREE.Box3Helper(box, new THREE.Color('#45B6FE'));
        bboxHelperGroup.add(helper);
      }
    }
  };

  const updateLOD = (cameraPos) => {
    const preset = QUALITY_PRESETS[quality] || QUALITY_PRESETS.high;
    const lodCounts = { lod0: 0, lod1: 0, lod2: 0 };

    for (const rec of buildingEntries) {
      const e = rec.entry;
      if (lodDisabled || lodDebugMode) {
        e.lod0DetailGroup.visible = true;
        e.lod1TrimGroup.visible = true;
        lodCounts.lod0++;
        continue;
      }
      const dist = cameraPos.distanceTo(e.center) - e.radius;
      if (dist <= preset.lod0Dist) {
        e.lod0DetailGroup.visible = true;
        e.lod1TrimGroup.visible = true;
        lodCounts.lod0++;
      } else if (dist <= preset.lod1Dist) {
        e.lod0DetailGroup.visible = false;
        e.lod1TrimGroup.visible = true;
        lodCounts.lod1++;
      } else {
        e.lod0DetailGroup.visible = false;
        e.lod1TrimGroup.visible = false;
        lodCounts.lod2++;
      }
    }
    return lodCounts;
  };

  const setWireframe = (enabled) => {
    wireframeMode = enabled;
    scene.traverse((obj) => {
      if (obj.isMesh && obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if ('wireframe' in m && m.type !== 'ShaderMaterial') {
            m.wireframe = enabled;
          }
        }
      }
    });
  };

  const setDoubleSide = (enabled) => {
    doubleSideMode = enabled;
    scene.traverse((obj) => {
      if (!obj.isMesh || !obj.material) return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (!m.userData?.isWallMaterial && !obj.userData?.isWallMesh) continue;
        if (!savedSideState.has(m)) {
          savedSideState.set(m, m.side);
        }
        const targetSide = enabled ? THREE.DoubleSide : savedSideState.get(m);
        if (m.side !== targetSide) {
          m.side = targetSide;
          m.needsUpdate = true;
        }
      }
    });
  };

  const setDisableFrustumCulling = (disabled) => {
    frustumCullingDisabled = disabled;
    scene.traverse((obj) => {
      if (!obj.isMesh) return;
      if (!savedFrustumState.has(obj)) {
        savedFrustumState.set(obj, obj.frustumCulled);
      }
      obj.frustumCulled = disabled ? false : savedFrustumState.get(obj);
    });
  };

  const setDisableLod = (disabled) => {
    lodDisabled = disabled;
  };

  const setShowNormals = (enabled) => {
    showNormals = enabled;
    normalsHelperGroup.visible = enabled;
    if (enabled) rebuildNormalsHelpers();
    else clearHelperGroup(normalsHelperGroup);
  };

  const setShowBoundingBoxes = (enabled) => {
    showBoundingBoxes = enabled;
    bboxHelperGroup.visible = enabled;
    if (enabled) rebuildBBoxHelpers();
    else clearHelperGroup(bboxHelperGroup);
  };

  const setShowColliders = (enabled) => {
    showColliders = enabled;
    colliderHelperGroup.visible = enabled;
  };

  const setLodDebug = (enabled) => {
    lodDebugMode = enabled;
  };

  const setQuality = (nextQ) => {
    if (QUALITY_PRESETS[nextQ]) quality = nextQ;
  };

  const getZoneMeshStats = () => {
    scene.updateMatrixWorld(true);
    const map = new Map();
    const wp = new THREE.Vector3();
    const box = new THREE.Box3();

    const isAncestorVisible = (node) => {
      let cur = node;
      while (cur) {
        if (cur.visible === false) return false;
        cur = cur.parent;
      }
      return true;
    };

    scene.traverse((obj) => {
      if (!obj.isMesh) return;
      if (
        obj.parent === colliderHelperGroup ||
        obj.parent === normalsHelperGroup ||
        obj.parent === bboxHelperGroup
      ) {
        return;
      }
      if (obj.geometry && !obj.geometry.boundingBox) {
        obj.geometry.computeBoundingBox();
      }
      if (obj.geometry?.boundingBox) {
        box.copy(obj.geometry.boundingBox).applyMatrix4(obj.matrixWorld);
        box.getCenter(wp);
      } else {
        obj.getWorldPosition(wp);
      }

      const zone = getZoneAt(wp.x, wp.y, wp.z);
      let entry = map.get(zone);
      if (!entry) {
        entry = { zone, visible: 0, hidden: 0, wallMeshes: 0 };
        map.set(zone, entry);
      }
      if (isAncestorVisible(obj)) entry.visible++;
      else entry.hidden++;
      if (obj.userData?.isWallMesh) entry.wallMeshes++;
    });

    return Array.from(map.values()).sort((a, b) => a.zone.localeCompare(b.zone));
  };

  const refreshHelpers = () => {
    if (showNormals) rebuildNormalsHelpers();
    if (showBoundingBoxes) rebuildBBoxHelpers();
    if (doubleSideMode) setDoubleSide(true);
    if (frustumCullingDisabled) setDisableFrustumCulling(true);
  };

  return {
    setQuality,
    getQuality: () => quality,
    updateLOD,
    setWireframe,
    getWireframe: () => wireframeMode,
    setDoubleSide,
    getDoubleSide: () => doubleSideMode,
    setDisableFrustumCulling,
    getDisableFrustumCulling: () => frustumCullingDisabled,
    setDisableLod,
    getDisableLod: () => lodDisabled,
    setShowNormals,
    getShowNormals: () => showNormals,
    setShowBoundingBoxes,
    getShowBoundingBoxes: () => showBoundingBoxes,
    setShowColliders,
    getShowColliders: () => showColliders,
    setLodDebug,
    getLodDebug: () => lodDebugMode,
    getZoneMeshStats,
    refreshHelpers,
    runStartupWallAudit: (fallbackWallMat) => validateBuildingWalls(buildingEntries, fallbackWallMat),
    dispose: () => {
      clearHelperGroup(normalsHelperGroup);
      clearHelperGroup(bboxHelperGroup);
      unitEdges.dispose();
      lineMat.dispose();
      vehicleMat.dispose();
      scene.remove(colliderHelperGroup, normalsHelperGroup, bboxHelperGroup);
    },
  };
}
