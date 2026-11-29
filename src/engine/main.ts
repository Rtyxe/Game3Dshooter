import * as THREE from 'three';
import { buildStaticColliders, ZoneId } from '../map/layout';
import {
  buildBuildings,
  buildPropsAndAtmosphere,
  buildSitesAndGround,
  buildTextureLibrary,
  QualityLevel,
} from '../map/mapBridge';
import { buildVehiclesAndContainers } from '../map/vehicles';
import { createLODAndDebugManager } from '../map/lod.js';
import { createProceduralAudio } from '../map/audio.js';
import { QUALITY_PRESETS } from '../core/quality.js';
import { createMapRenderer, detectSoftwareWebGL } from '../core/renderer.js';
import { createDebugState, recordShaderError } from '../debug/debugPanel.js';
import { setupLightingAndPostProcessing } from './lighting';
import { CameraMode, PlayerController, PlayerHudSnapshot } from './player';
import { createDevObjectEditor, DevObjectCategory, DevObjectInfo } from './devEditor';
import { PoseId } from '../character/characterSpec';
import { OperativeSnapshot, OperativeSpawnConfig } from '../entities/operativeActor';
import type { OperativeManager } from '../entities/operativeManager';
import { FinishId, WeaponId } from '../weapons/weaponSpec';
import { WeaponAssetPool } from '../weapons/weaponFactory';
import { PlayerWeaponHudSnapshot, PlayerWeaponViewmodel } from './viewmodel';

export type {
  DevObjectCategory,
  DevObjectInfo,
  OperativeSnapshot,
  OperativeSpawnConfig,
  PlayerWeaponHudSnapshot,
};

export interface EngineProfilerStats {
  fps: number;
  drawCalls: number;
  triangles: number;
  lod0: number;
  lod1: number;
  lod2: number;
}

export interface BuildingInspectorInfo {
  id: string;
  index: number;
  archetype: string;
  seed: number;
}

export interface EngineCallbacks {
  onLoadProgress: (progress: number, label: string) => void;
  onHudUpdate: (
    snapshot: PlayerHudSnapshot,
    stats: EngineProfilerStats,
    operatives: OperativeSnapshot[],
    playerWeapon: PlayerWeaponHudSnapshot,
  ) => void;
  onReady: () => void;
}

export interface ZoneMeshStat {
  zone: string;
  visible: number;
  hidden: number;
  wallMeshes: number;
}

export interface WallAuditDetail {
  id: string;
  name: string;
  ok: boolean;
  triangles: number;
  reason: string;
}

export interface WallAuditSummary {
  total: number;
  passed: number;
  failed: number;
  details: WallAuditDetail[];
}

export interface RenderDebugReport {
  wallAudit: WallAuditSummary;
  zoneMeshStats: ZoneMeshStat[];
  shaderErrors: string[];
}

export interface MapEngineHandle {
  startGameplay: () => void;
  requestPointerLock: () => void;
  exitPointerLock: () => void;
  setPaused: (paused: boolean) => void;
  setCameraMode: (mode: CameraMode) => void;
  toggleFreeCam: () => void;
  toggleTopDown: () => void;
  teleportTo: (zoneId: ZoneId) => void;
  setPostProcessing: (enabled: boolean) => void;
  setSsao: (enabled: boolean) => void;
  setQuality: (quality: QualityLevel) => void;
  setWireframe: (enabled: boolean) => void;
  setDoubleSide: (enabled: boolean) => void;
  setDisableFrustumCulling: (disabled: boolean) => void;
  setDisableLod: (disabled: boolean) => void;
  setShowNormals: (enabled: boolean) => void;
  setShowBoundingBoxes: (enabled: boolean) => void;
  setShowColliders: (enabled: boolean) => void;
  setLodDebug: (enabled: boolean) => void;
  setLoupe: (enabled: boolean) => void;
  setSunElevation: (deg: number) => void;
  setAudioMuted: (muted: boolean) => void;
  getBuildingsList: () => BuildingInspectorInfo[];
  rebuildBuilding: (index: number, newSeed?: number) => BuildingInspectorInfo | null;
  getRenderDebugReport: () => RenderDebugReport;
  getDevObjects: () => DevObjectInfo[];
  getDeletedDevIds: () => string[];
  selectDevObject: (id: string | null) => DevObjectInfo | null;
  pickDevObjectAtScreen: (ndcX: number, ndcY: number) => DevObjectInfo | null;
  pickDevObjectAtCrosshair: () => DevObjectInfo | null;
  deleteDevObject: (id: string) => boolean;
  restoreDevObject: (id: string) => boolean;
  restoreAllDevObjects: () => number;
  setDevPersist: (enabled: boolean) => void;
  getDevPersist: () => boolean;
  getOperatives: () => OperativeSnapshot[];
  setOperativePose: (id: string, poseId: PoseId) => boolean;
  setOperativeWeapon: (id: string, weaponId: WeaponId, finish?: FinishId) => boolean;
  spawnOperative: (config: OperativeSpawnConfig) => OperativeSnapshot;
  removeOperative: (id: string) => boolean;
  getPlayerWeapon: () => PlayerWeaponHudSnapshot;
  switchPlayerWeaponSlot: (slotIndex: number) => boolean;
  equipPlayerWeapon: (weaponId: WeaponId, finish?: FinishId) => void;
  setPlayerWeaponFinish: (finish: FinishId) => void;
  triggerPlayerFire: () => boolean;
  triggerPlayerReload: () => boolean;
  getQuality: () => QualityLevel;
  getMode: () => CameraMode;
  dispose: () => void;
}

export async function createMapEngine(
  mountEl: HTMLElement,
  callbacks: EngineCallbacks,
): Promise<MapEngineHandle> {
  const isSoftwareGl = detectSoftwareWebGL();
  let currentQuality: QualityLevel = isSoftwareGl ? 'medium' : 'high';
  callbacks.onLoadProgress(8, 'Initializing WebGL pipeline...');

  const { renderer } = createMapRenderer(mountEl, { quality: currentQuality, isSoftwareGl });
  const debugState = createDebugState();

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(
    74,
    (mountEl.clientWidth || window.innerWidth) / (mountEl.clientHeight || window.innerHeight),
    0.24,
    330,
  );

  // Always yield a tiny macrotask tick so UI hydration & progress bar never stall
  const yieldFrame = () => new Promise<void>((r) => setTimeout(r, 4));

  callbacks.onLoadProgress(20, 'Generating procedural PBR masonry, POM & decal maps...');
  await yieldFrame();
  const texLib = buildTextureLibrary(renderer, { quality: currentQuality, isSoftwareGl });

  callbacks.onLoadProgress(42, 'Constructing recessed facades, shutters, balconies & roofs...');
  await yieldFrame();
  const buildingsRes = buildBuildings(texLib);
  scene.add(buildingsRes.group);

  callbacks.onLoadProgress(60, 'Sculpting terrain, Sites A/B, decals & vaulted Sewers...');
  await yieldFrame();
  const sitesRes = buildSitesAndGround(texLib);
  scene.add(sitesRes.group);

  callbacks.onLoadProgress(76, 'Spawning vehicles, containers & A-Site crane...');
  await yieldFrame();
  const vehiclesRes = buildVehiclesAndContainers(texLib, renderer, isSoftwareGl);
  scene.add(vehiclesRes.group);

  callbacks.onLoadProgress(88, 'Placing 86 prop types, palms & desert atmosphere...');
  await yieldFrame();
  const propsRes = buildPropsAndAtmosphere(texLib);
  scene.add(propsRes.group);

  callbacks.onLoadProgress(92, 'Preparing first-person weapon viewmodel...');
  await yieldFrame();
  const weaponPool = new WeaponAssetPool(texLib.maxAniso);
  const operativeManager = null as OperativeManager | null;
  scene.add(camera);
  const viewmodel = new PlayerWeaponViewmodel(camera, weaponPool);

  callbacks.onLoadProgress(95, 'Calibrating lighting, LOD & post-processing...');
  await yieldFrame();
  // Disable heavy outdoor SpotLights ONCE before shader compilation so NUM_SPOT_LIGHTS stays 0 at runtime
  if (sitesRes.sewerSpotLight) sitesRes.sewerSpotLight.visible = false;
  if (vehiclesRes.craneSpotLight) vehiclesRes.craneSpotLight.visible = false;
  for (const l of vehiclesRes.vehicleSpotLights) l.visible = false;

  if (isSoftwareGl) {
    for (const l of buildingsRes.interiorLights) l.visible = false;
    sitesRes.sewerLights.forEach((l, i) => {
      if (i > 0) l.visible = false;
    });
  }
  const lightingRig = setupLightingAndPostProcessing(scene, camera, renderer, isSoftwareGl, currentQuality);

  const staticColliders = buildStaticColliders().concat(propsRes.propColliders);
  const lodManager = createLODAndDebugManager(scene, buildingsRes.buildingEntries, staticColliders);
  lodManager.setQuality(currentQuality);

  // Modulate PointLight intensity (NEVER .visible!) so Three.js never triggers mid-walk GLSL shader recompilation
  const baseInteriorIntensity = buildingsRes.interiorLights.map((l) => l.intensity);
  const _lightWorldPos = new THREE.Vector3();
  const updateProximityLights = () => {
    if (isSoftwareGl) return;
    for (let i = 0; i < buildingsRes.interiorLights.length; i++) {
      const l = buildingsRes.interiorLights[i];
      l.getWorldPosition(_lightWorldPos);
      l.intensity = camera.position.distanceToSquared(_lightWorldPos) < 784 ? baseInteriorIntensity[i] : 0;
    }
  };
  updateProximityLights();

  let wallFallbackApplied = false;
  renderer.debug.onShaderError = (gl, program, glVertexShader, glFragmentShader) => {
    const vsLog = gl.getShaderInfoLog(glVertexShader) || '';
    const fsLog = gl.getShaderInfoLog(glFragmentShader) || '';
    const progLog = gl.getProgramInfoLog(program) || '';
    const msg = [progLog, vsLog, fsLog].filter(Boolean).join(' | ').trim() || 'Unknown WebGL shader error';
    recordShaderError(debugState, msg);
    console.error('[WebGL ShaderError]', msg);

    if (!wallFallbackApplied && texLib.matLib?.fallbackWallMat) {
      wallFallbackApplied = true;
      console.warn('[WallFallback] Switching wall meshes to un-patched fallbackWallMat due to shader error.');
      scene.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.isMesh && (mesh.userData?.isWallMesh || (mesh.material as THREE.Material)?.userData?.isWallMaterial)) {
          mesh.material = texLib.matLib.fallbackWallMat;
        }
      });
    }
  };

  let wallAudit: WallAuditSummary = lodManager.runStartupWallAudit(texLib.matLib.fallbackWallMat);

  const audio = createProceduralAudio();
  const unlockAudio = () => audio.unlock();
  window.addEventListener('pointerdown', unlockAudio, { passive: true });
  window.addEventListener('keydown', unlockAudio, { passive: true });

  let paused = false;
  let lodCounts = { lod0: buildingsRes.buildingEntries.length, lod1: 0, lod2: 0 };

  const emitHud = () => {
    callbacks.onHudUpdate(
      player.getSnapshot(),
      {
        fps: currentFps,
        drawCalls: renderer.info.render.calls,
        triangles: renderer.info.render.triangles,
        lod0: lodCounts.lod0,
        lod1: lodCounts.lod1,
        lod2: lodCounts.lod2,
      },
      operativeManager ? operativeManager.getSnapshots() : [],
      viewmodel.getSnapshot(),
    );
  };

  const player = new PlayerController(
    camera,
    renderer.domElement,
    staticColliders,
    emitHud,
    (surf) => audio.playFootstep(surf),
  );

  // Fire equipped FPS weapon on left-click while pointer-locked in FPS mode
  let prevYaw = player.state.yaw;
  let prevPitch = player.state.pitch;
  const onWeaponMouseDown = (e: MouseEvent) => {
    if (e.button === 0 && !paused && player.mode === 'fps' && player.controls.isLocked) {
      if (viewmodel.triggerFire()) {
        emitHud();
      }
    }
  };
  window.addEventListener('mousedown', onWeaponMouseDown);

  if (!isSoftwareGl) {
    // Pre-compile all LOD0 & LOD1 building tiers upfront to prevent first-approach shader compile stutters
    lodManager.setDisableLod(true);
    lodManager.updateLOD(camera.position);
    renderer.compile(scene, camera);
    lodManager.setDisableLod(false);
    lodCounts = lodManager.updateLOD(camera.position);
  } else {
    lodCounts = lodManager.updateLOD(camera.position);
  }

  const devEditor = createDevObjectEditor(scene, camera, staticColliders, () => {
    lightingRig.invalidateShadowMap();
    renderImmediate();
  });

  callbacks.onLoadProgress(100, 'Sector ready');

  let lastObsW = mountEl.clientWidth || window.innerWidth;
  let lastObsH = mountEl.clientHeight || window.innerHeight;
  const resizeObserver = new ResizeObserver(() => {
    const w = mountEl.clientWidth || window.innerWidth;
    const h = mountEl.clientHeight || window.innerHeight;
    if (w <= 0 || h <= 0 || (w === lastObsW && h === lastObsH)) return;
    lastObsW = w;
    lastObsH = h;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    lightingRig.resize(w, h);
    swDirty = true;
    if (isSoftwareGl && !disposed) {
      renderImmediate();
    }
  });
  resizeObserver.observe(mountEl);

  const onContextLost = (e: Event) => {
    e.preventDefault();
  };
  renderer.domElement.addEventListener('webglcontextlost', onContextLost);

  let disposed = false;
  let frameId = 0;
  let isTimerId = false;
  const clock = new THREE.Clock();
  let hudAccum = 0;
  let fpsAccum = 0;
  let fpsFrames = 0;
  let currentFps = 60;

  function afterDraw(cb: () => void) {
    const gl = renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      isTimerId = true;
      frameId = window.setTimeout(cb, 500);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        isTimerId = true;
        frameId = window.setTimeout(poll, 20);
      } else {
        if (sync) gl.deleteSync(sync);
        isTimerId = true;
        frameId = window.setTimeout(cb, 500);
      }
    };
    isTimerId = true;
    frameId = window.setTimeout(poll, 20);
  }

  const lastCamPos = new THREE.Vector3(Infinity, Infinity, Infinity);
  const lastCamQuat = new THREE.Quaternion(0, 0, 0, 0);
  let swDirty = true;

  const renderImmediate = () => {
    if (disposed) return;
    swDirty = false;
    updateProximityLights();
    lodCounts = lodManager.updateLOD(camera.position);
    lightingRig.render(scene, camera, clock.elapsedTime, paused);
    lastCamPos.copy(camera.position);
    lastCamQuat.copy(camera.quaternion);
  };

  function tick() {
    if (disposed) return;
    const rawDt = clock.getDelta();
    const dt = Math.min(rawDt, 0.05);
    const elapsed = clock.elapsedTime;

    player.update(dt, elapsed, paused);
    const lookDeltaX = player.state.yaw - prevYaw;
    const lookDeltaY = player.state.pitch - prevPitch;
    prevYaw = player.state.yaw;
    prevPitch = player.state.pitch;

    const speedMag = Math.hypot(player.state.vx, player.state.vz);
    const vmAnimating = viewmodel.update({
      dt,
      elapsed,
      isFpsMode: player.mode === 'fps' && !paused,
      isMoving: speedMag > 0.35,
      isSprinting: speedMag > 5.8,
      isCrouching: player.state.crouching,
      grounded: player.state.grounded,
      isLoupe: player.isLoupeEnabled(),
      lookDeltaX: lookDeltaX * 160,
      lookDeltaY: lookDeltaY * 160,
    });

    if (!paused && !isSoftwareGl && operativeManager) {
      operativeManager.update(dt, elapsed);
    }
    const camMoved =
      camera.position.distanceToSquared(lastCamPos) > 1e-6 ||
      Math.abs(camera.quaternion.dot(lastCamQuat)) < 0.999999;

    let didRender = false;
    if (!isSoftwareGl || swDirty || camMoved || vmAnimating) {
      if (!paused) {
        if (isSoftwareGl && operativeManager) {
          operativeManager.update(dt, elapsed);
        }
        propsRes.update(elapsed, dt);
        sitesRes.update(elapsed);
        lightingRig.updateSky(elapsed);
        if (vehiclesRes.craneBeacon) {
          vehiclesRes.craneBeacon.visible = Math.sin(elapsed * 4.5) > 0.15;
        }
      }
      lodCounts = lodManager.updateLOD(camera.position);

      if (camMoved) {
        updateProximityLights();
      }

      const snap = player.getSnapshot();
      audio.update(dt, elapsed, snap.zone, snap.y);

      lightingRig.render(scene, camera, elapsed, paused);
      lastCamPos.copy(camera.position);
      lastCamQuat.copy(camera.quaternion);
      swDirty = false;
      didRender = true;
    }

    fpsFrames++;
    fpsAccum += rawDt;
    if (fpsAccum >= 0.45) {
      currentFps = Math.max(1, Math.round(fpsFrames / fpsAccum));
      fpsFrames = 0;
      fpsAccum = 0;
    }

    hudAccum += rawDt;
    if (hudAccum >= 0.1 && (!isSoftwareGl || didRender)) {
      hudAccum = 0;
      emitHud();
    }

    if (isSoftwareGl) {
      if (camMoved) {
        afterDraw(tick);
      } else {
        isTimerId = true;
        frameId = window.setTimeout(tick, 120);
      }
    } else {
      isTimerId = false;
      frameId = requestAnimationFrame(tick);
    }
  }

  emitHud();
  callbacks.onReady();
  if (isSoftwareGl) {
    isTimerId = true;
    frameId = window.setTimeout(tick, 120);
  } else {
    tick();
  }

  return {
    startGameplay: () => {
      paused = false;
      audio.unlock();
      player.startGameplay();
      player.update(0.016, clock.elapsedTime, false);
      renderImmediate();
      emitHud();
    },
    requestPointerLock: () => player.requestPointerLock(),
    exitPointerLock: () => player.exitPointerLock(),
    setPaused: (p: boolean) => {
      paused = p;
      if (p) player.exitPointerLock();
      renderImmediate();
    },
    setCameraMode: (mode: CameraMode) => {
      player.setMode(mode);
      renderImmediate();
      emitHud();
    },
    toggleFreeCam: () => {
      player.toggleFreeCam();
      renderImmediate();
      emitHud();
    },
    toggleTopDown: () => {
      player.toggleTopDown();
      renderImmediate();
      emitHud();
    },
    teleportTo: (zoneId: ZoneId) => {
      player.teleportTo(zoneId);
      player.update(0.016, clock.elapsedTime, paused);
      lightingRig.invalidateShadowMap();
      renderImmediate();
      emitHud();
    },
    setPostProcessing: (enabled: boolean) => {
      lightingRig.setPostProcessingEnabled(enabled);
      renderImmediate();
    },
    setSsao: (enabled: boolean) => {
      lightingRig.setSsaoEnabled(enabled);
      renderImmediate();
    },
    setQuality: (quality: QualityLevel) => {
      currentQuality = quality;
      const preset = QUALITY_PRESETS[quality];
      renderer.setPixelRatio(isSoftwareGl ? 0.65 : Math.min(window.devicePixelRatio, preset.pixelRatioCap));
      texLib.matLib.setPomEnabled(!isSoftwareGl && Boolean(preset.pom));
      lodManager.setQuality(quality);
      lightingRig.applyQuality(quality);
      renderImmediate();
      emitHud();
    },
    setWireframe: (enabled: boolean) => {
      lodManager.setWireframe(enabled);
      renderImmediate();
    },
    setDoubleSide: (enabled: boolean) => {
      lodManager.setDoubleSide(enabled);
      renderImmediate();
    },
    setDisableFrustumCulling: (disabled: boolean) => {
      lodManager.setDisableFrustumCulling(disabled);
      renderImmediate();
    },
    setDisableLod: (disabled: boolean) => {
      lodManager.setDisableLod(disabled);
      lightingRig.invalidateShadowMap();
      renderImmediate();
      emitHud();
    },
    setShowNormals: (enabled: boolean) => {
      lodManager.setShowNormals(enabled);
      renderImmediate();
    },
    setShowBoundingBoxes: (enabled: boolean) => {
      lodManager.setShowBoundingBoxes(enabled);
      renderImmediate();
    },
    setShowColliders: (enabled: boolean) => {
      lodManager.setShowColliders(enabled);
      renderImmediate();
    },
    setLodDebug: (enabled: boolean) => {
      lodManager.setLodDebug(enabled);
      renderImmediate();
    },
    setLoupe: (enabled: boolean) => {
      player.setLoupeEnabled(enabled);
      renderImmediate();
    },
    setSunElevation: (deg: number) => {
      lightingRig.setSunElevationDeg(deg);
      renderImmediate();
    },
    setAudioMuted: (muted: boolean) => {
      audio.setMuted(muted);
      viewmodel.setAudioMuted(muted);
    },
    getBuildingsList: () =>
      buildingsRes.buildingEntries.map((b) => ({
        id: b.id,
        index: b.index,
        archetype: b.archetype,
        seed: b.seed,
      })),
    rebuildBuilding: (index: number, newSeed?: number) => {
      const rec = buildingsRes.buildingEntries.find((b) => b.index === index);
      if (!rec) return null;
      const seed = newSeed ?? Math.floor(Math.random() * 900000) + 1000;
      rec.rebuild(seed);
      devEditor.refreshBuildingBindings(buildingsRes.buildingEntries);
      wallAudit = lodManager.runStartupWallAudit(texLib.matLib.fallbackWallMat);
      lodManager.refreshHelpers();
      lightingRig.invalidateShadowMap();
      renderImmediate();
      return { id: rec.id, index: rec.index, archetype: rec.archetype, seed: rec.seed };
    },
    getRenderDebugReport: (): RenderDebugReport => ({
      wallAudit,
      zoneMeshStats: lodManager.getZoneMeshStats(),
      shaderErrors: [...debugState.shaderErrors],
    }),
    getDevObjects: () => devEditor.getItems(),
    getDeletedDevIds: () => devEditor.getDeletedIds(),
    selectDevObject: (id: string | null) => {
      const picked = devEditor.selectItem(id);
      renderImmediate();
      return picked;
    },
    pickDevObjectAtScreen: (ndcX: number, ndcY: number) => {
      const picked = devEditor.pickAtNdc(ndcX, ndcY);
      renderImmediate();
      return picked;
    },
    pickDevObjectAtCrosshair: () => {
      const picked = devEditor.pickAtCrosshair();
      renderImmediate();
      return picked;
    },
    deleteDevObject: (id: string) => devEditor.deleteItem(id),
    restoreDevObject: (id: string) => devEditor.restoreItem(id),
    restoreAllDevObjects: () => devEditor.restoreAll(),
    setDevPersist: (enabled: boolean) => devEditor.setPersist(enabled),
    getDevPersist: () => devEditor.getPersist(),
    getOperatives: () => (operativeManager ? operativeManager.getSnapshots() : []),
    setOperativePose: (id: string, poseId: PoseId) => {
      if (!operativeManager) return false;
      const ok = operativeManager.setOperativePose(id, poseId);
      if (ok) {
        operativeManager.update(0, clock.elapsedTime);
        renderImmediate();
        emitHud();
      }
      return ok;
    },
    setOperativeWeapon: (id: string, weaponId: WeaponId, finish?: FinishId) => {
      if (!operativeManager) return false;
      const ok = operativeManager.setOperativeWeapon(id, weaponId, finish);
      if (ok) {
        operativeManager.update(0, clock.elapsedTime);
        renderImmediate();
        emitHud();
      }
      return ok;
    },
    spawnOperative: (config: OperativeSpawnConfig) => {
      if (!operativeManager) {
        throw new Error('Operative squads are disabled on the map preview.');
      }
      const actor = operativeManager.spawnOperative(config);
      renderImmediate();
      emitHud();
      return actor.getSnapshot();
    },
    removeOperative: (id: string) => {
      if (!operativeManager) return false;
      const ok = operativeManager.removeOperative(id);
      if (ok) {
        renderImmediate();
        emitHud();
      }
      return ok;
    },
    getPlayerWeapon: () => viewmodel.getSnapshot(),
    switchPlayerWeaponSlot: (slotIndex: number) => {
      const ok = viewmodel.switchSlot(slotIndex);
      if (ok) {
        renderImmediate();
        emitHud();
      }
      return ok;
    },
    equipPlayerWeapon: (weaponId: WeaponId, finish?: FinishId) => {
      viewmodel.equipWeapon(weaponId, finish);
      renderImmediate();
      emitHud();
    },
    setPlayerWeaponFinish: (finish: FinishId) => {
      viewmodel.setFinish(finish);
      renderImmediate();
      emitHud();
    },
    triggerPlayerFire: () => {
      const fired = viewmodel.triggerFire();
      if (fired) {
        renderImmediate();
        emitHud();
      }
      return fired;
    },
    triggerPlayerReload: () => {
      const reloaded = viewmodel.triggerReload();
      if (reloaded) {
        renderImmediate();
        emitHud();
      }
      return reloaded;
    },
    getQuality: () => currentQuality,
    getMode: () => player.mode,
    dispose: () => {
      disposed = true;
      if (isTimerId) clearTimeout(frameId);
      else cancelAnimationFrame(frameId);

      window.removeEventListener('pointerdown', unlockAudio);
      window.removeEventListener('keydown', unlockAudio);
      window.removeEventListener('mousedown', onWeaponMouseDown);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      player.dispose(renderer.domElement);
      devEditor.dispose();
      lodManager.dispose();
      audio.dispose();
      lightingRig.dispose();
      viewmodel.dispose();
      operativeManager?.dispose();
      weaponPool.dispose();

      for (const d of texLib.disposables) d.dispose();
      for (const d of buildingsRes.disposables) d.dispose();
      for (const b of buildingsRes.buildingEntries) {
        for (const d of b.entry.disposables) d.dispose();
      }
      for (const d of sitesRes.disposables) d.dispose();
      for (const d of vehiclesRes.disposables) d.dispose();
      for (const d of propsRes.disposables) d.dispose();

      renderer.dispose();
      if (renderer.domElement.parentNode === mountEl) {
        mountEl.removeChild(renderer.domElement);
      }
    },
  };
}
