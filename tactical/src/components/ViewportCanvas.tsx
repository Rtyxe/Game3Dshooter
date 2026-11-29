import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import {
  BODY_BUILDS,
  BodyBuildId,
  CAMERA_PRESETS,
  CameraPresetId,
  LIGHTING_PRESETS,
  LightingPresetId,
  OperativeId,
  POSES,
  PoseId,
  computeExplodeOffset,
  evaluatePoseAtTime,
} from '../character/characterSpec';
import { OperativeRig } from '../character/anatomy';
import {
  RigIKFrameState,
  createEmptyRigIKFrameState,
  solveRigWeaponAndArmIK,
} from '../character/rigIkSolver';
import { createCharacterMaterials } from '../character/materials';
import { buildPhoenixOperative } from '../character/phoenixOperative';
import { buildSasOperative } from '../character/sasOperative';
import { createProceduralTextures } from '../character/textures';

type RigKey = `${OperativeId}_${BodyBuildId}`;

function getRigKey(operativeId: OperativeId, bodyBuild: BodyBuildId): RigKey {
  return `${operativeId}_${bodyBuild}`;
}

export interface ViewportCanvasProps {
  operativeId: OperativeId;
  bodyBuild: BodyBuildId;
  poseId: PoseId;
  cameraPreset: CameraPresetId;
  cameraPresetTick: number;
  lightingId: LightingPresetId;
  explodeFactor: number;
  autoRotate: boolean;
  debugMode: boolean;
  onSelectPart: (partId: string | null) => void;
}

// Pre-allocated scratch math helpers (zero GC inside animation loop)
const _camGoal = new THREE.Vector3();
const _targetGoal = new THREE.Vector3();
const _mouseNdc = new THREE.Vector2();

function detectSoftwareWebGL(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function dampVal(current: number, target: number, lambda: number, dt: number): number {
  return THREE.MathUtils.damp(current, target, lambda, dt);
}

/**
 * Custom AAA photography light-booth environment scene for realistic IBL reflections
 * across curved gas mask lenses, brushed steel rims, and vulcanized rubber.
 */
function createStudioEnvironmentScene(): { scene: THREE.Scene; dispose: () => void } {
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x1b2029);

  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];

  const addPanel = (
    w: number,
    h: number,
    colorHex: number,
    intensity: number,
    pos: [number, number, number],
    lookAt: [number, number, number]
  ) => {
    const geo = new THREE.PlaneGeometry(w, h);
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(colorHex).multiplyScalar(intensity),
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(...pos);
    mesh.lookAt(...lookAt);
    envScene.add(mesh);
    geos.push(geo);
    mats.push(mat);
  };

  // Warm-white overhead & front-right primary softboxes (gives realistic highlight on S10 lenses)
  addPanel(5.5, 4.5, 0xfff4e4, 4.2, [3.2, 5.2, 3.6], [0, 1.0, 0]);
  addPanel(6.0, 2.2, 0xe8eff9, 2.8, [0, 6.2, 0.4], [0, 1.0, 0]);
  // Cool steel-blue left fill diffuser
  addPanel(4.2, 5.0, 0x8fb4e8, 2.3, [-4.8, 2.4, 2.6], [0, 1.0, 0]);
  // Crisp rim kicker strip behind shoulder silhouette
  addPanel(6.5, 1.8, 0xd4e6ff, 3.4, [-2.4, 3.4, -4.5], [0, 1.0, 0]);
  addPanel(3.5, 3.2, 0xf2e4d0, 1.8, [3.4, 2.2, -3.6], [0, 1.0, 0]);
  // Subtle slate ground bounce
  addPanel(10.0, 10.0, 0x2c323d, 0.75, [0, -2.5, 0], [0, 1.0, 0]);

  return {
    scene: envScene,
    dispose: () => {
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
    },
  };
}

export const ViewportCanvas: React.FC<ViewportCanvasProps> = ({
  operativeId,
  bodyBuild,
  poseId,
  cameraPreset,
  cameraPresetTick,
  lightingId,
  explodeFactor,
  autoRotate,
  debugMode,
  onSelectPart,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [contextLost, setContextLost] = useState(false);

  // Store latest props in refs so WebGL scene never tears down on UI state changes
  const propsRef = useRef({
    operativeId,
    bodyBuild,
    poseId,
    cameraPreset,
    lightingId,
    explodeFactor,
    autoRotate,
    debugMode,
    onSelectPart,
  });
  propsRef.current = {
    operativeId,
    bodyBuild,
    poseId,
    cameraPreset,
    lightingId,
    explodeFactor,
    autoRotate,
    debugMode,
    onSelectPart,
  };

  const triggerSyncRef = useRef<{
    applySelection: (opId: OperativeId, buildId: BodyBuildId) => void;
    applyLighting: (id: LightingPresetId) => void;
    triggerCameraPreset: (id: CameraPresetId) => void;
    requestRender: () => void;
  } | null>(null);

  // Mount Three.js WebGLRenderer & scene once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const handleContextRestored = () => {
      setContextLost(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    const scene = new THREE.Scene();
    const initLight = LIGHTING_PRESETS[propsRef.current.lightingId];
    scene.background = new THREE.Color(initLight.backgroundHex);
    scene.fog = new THREE.FogExp2(initLight.fogHex, initLight.fogDensity);

    // Studio light-booth PBR environment reflections on all devices
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const studioEnv = createStudioEnvironmentScene();
    const envTarget = pmremGenerator.fromScene(studioEnv.scene, 0.035);
    scene.environment = envTarget.texture;
    studioEnv.dispose();
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 45);
    const initCam = CAMERA_PRESETS[propsRef.current.cameraPreset];
    camera.position.set(...initCam.position);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...initCam.target);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.minDistance = 0.55;
    controls.maxDistance = 6.5;
    controls.maxPolarAngle = Math.PI * 0.495;
    controls.minPolarAngle = 0.12;
    controls.enablePan = true;
    controls.autoRotate = !isSoftwareGl && propsRef.current.autoRotate;
    controls.autoRotateSpeed = 1.25;
    controls.update();

    // --- CINEMATIC AAA 4-POINT STUDIO LIGHTING RIG ---
    const hemiLight = new THREE.HemisphereLight(
      initLight.hemiSky,
      initLight.hemiGround,
      initLight.hemiIntensity
    );
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(initLight.keyColor, initLight.keyIntensity);
    keyLight.position.set(...initLight.keyPosition);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(2048, 2048);
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 14;
    keyLight.shadow.camera.left = -1.5;
    keyLight.shadow.camera.right = 1.5;
    keyLight.shadow.camera.top = 2.3;
    keyLight.shadow.camera.bottom = -0.3;
    keyLight.shadow.bias = -0.00025;
    keyLight.shadow.normalBias = 0.015;
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0x9fb8dc, 0.55);
    fillLight.position.set(-2.8, 1.8, 2.4);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(initLight.rimColor, initLight.rimIntensity);
    rimLight.position.set(-2.4, 2.7, -3.0);
    scene.add(rimLight);

    const bounceLight = new THREE.DirectionalLight(0xd9cdb8, 0.28);
    bounceLight.position.set(0.4, -1.5, 1.8);
    scene.add(bounceLight);

    // Optional studio softbox panel on GPU
    let rectLight: THREE.RectAreaLight | null = null;
    if (!isSoftwareGl) {
      RectAreaLightUniformsLib.init();
      rectLight = new THREE.RectAreaLight(0xffffff, 2.6, 2.6, 3.2);
      rectLight.position.set(-2.5, 2.2, 2.2);
      rectLight.lookAt(0, 1.0, 0);
      scene.add(rectLight);
    }

    // --- PROCEDURAL TEXTURES & MATERIALS ---
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const textures = createProceduralTextures(maxAniso);
    const materials = createCharacterMaterials(textures, isSoftwareGl);

    // --- STUDIO FLOOR, TURNTABLE RING & CONTACT SHADOW ---
    const floorMat = new THREE.MeshStandardMaterial({
      color: initLight.floorColor,
      map: textures.studioFloorMap,
      normalMap: textures.studioFloorNormal,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughnessMap: textures.studioFloorRoughness,
      roughness: 1.0,
      metalness: 0.06,
      envMapIntensity: 0.65,
    });
    const floor = new THREE.Mesh(new THREE.CircleGeometry(14, 48), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = 0;
    floor.receiveShadow = true;
    scene.add(floor);

    const ringMat = new THREE.MeshStandardMaterial({
      color: initLight.gridColor,
      roughness: 0.65,
      metalness: 0.25,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const turntableRing = new THREE.Mesh(new THREE.RingGeometry(0.76, 0.785, 64), ringMat);
    turntableRing.rotation.x = -Math.PI / 2;
    turntableRing.position.y = 0.003;
    scene.add(turntableRing);

    const outerRing = new THREE.Mesh(new THREE.RingGeometry(1.18, 1.195, 64), ringMat);
    outerRing.rotation.x = -Math.PI / 2;
    outerRing.position.y = 0.003;
    scene.add(outerRing);

    const contactShadowMat = new THREE.MeshBasicMaterial({
      map: textures.contactShadowMap,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    });
    const contactShadow = new THREE.Mesh(new THREE.PlaneGeometry(1.45, 1.45), contactShadowMat);
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.y = 0.008;
    scene.add(contactShadow);

    // --- F3 DEBUG VISUALIZATION OVERLAY (ANCHORS, ARM IK BONES, POLES, COLLIDERS) ---
    const debugGroup = new THREE.Group();
    debugGroup.visible = false;
    scene.add(debugGroup);

    const sphereGeo = new THREE.SphereGeometry(0.017, 12, 10);
    const mkDebugSphere = (hex: number, scale = 1) => {
      const mat = new THREE.MeshBasicMaterial({
        color: hex,
        depthTest: false,
        transparent: true,
        opacity: 0.95,
      });
      const mesh = new THREE.Mesh(sphereGeo, mat);
      mesh.scale.setScalar(scale);
      mesh.renderOrder = 999;
      debugGroup.add(mesh);
      return mesh;
    };

    const dbgGripR = mkDebugSphere(0x22c55e, 1.0);
    const dbgGripL = mkDebugSphere(0x06b6d4, 1.0);
    const dbgStock = mkDebugSphere(0xf97316, 1.1);
    const dbgMuzzle = mkDebugSphere(0xec4899, 0.95);
    const dbgShoulderAnchor = mkDebugSphere(0xeab308, 1.15);

    const mkDebugLine = (pointsCount: number, hex: number) => {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pointsCount * 3), 3));
      const mat = new THREE.LineBasicMaterial({ color: hex, depthTest: false });
      const line = new THREE.Line(geo, mat);
      line.frustumCulled = false;
      line.renderOrder = 998;
      debugGroup.add(line);
      return line;
    };

    const dbgBoneR = mkDebugLine(3, 0xffffff);
    const dbgBoneL = mkDebugLine(3, 0x4ade80);
    const dbgPoleR = mkDebugLine(2, 0xf59e0b);
    const dbgPoleL = mkDebugLine(2, 0xf59e0b);

    const colliderBoxGeo = new THREE.BoxGeometry(1, 1, 1);
    const dbgColliderMeshes: THREE.Mesh[] = [];
    for (let i = 0; i < 8; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0x64748b,
        wireframe: true,
        depthTest: false,
        transparent: true,
        opacity: 0.25,
      });
      const m = new THREE.Mesh(colliderBoxGeo, mat);
      m.visible = false;
      m.renderOrder = 997;
      debugGroup.add(m);
      dbgColliderMeshes.push(m);
    }

    const dbgContacts: THREE.Mesh[] = [];
    for (let i = 0; i < 8; i++) {
      const m = mkDebugSphere(0xef4444, 1.35);
      m.visible = false;
      dbgContacts.push(m);
    }

    const dbgVecA = new THREE.Vector3();
    const dbgVecB = new THREE.Vector3();
    const dbgDir = new THREE.Vector3();
    const dbgMid = new THREE.Vector3();
    const dbgUp = new THREE.Vector3(0, 1, 0);
    const dbgQuat = new THREE.Quaternion();

    function updateDebugVisuals(rig: OperativeRig, ikState: RigIKFrameState) {
      const show = propsRef.current.debugMode;
      debugGroup.visible = show;
      if (!show) return;

      const showWeaponMarkers = ikState.ikActive;
      dbgGripR.visible = showWeaponMarkers;
      dbgGripL.visible = showWeaponMarkers;
      dbgStock.visible = showWeaponMarkers;
      dbgMuzzle.visible = showWeaponMarkers;
      dbgShoulderAnchor.visible = showWeaponMarkers;
      dbgBoneR.visible = showWeaponMarkers;
      dbgBoneL.visible = showWeaponMarkers;
      dbgPoleR.visible = showWeaponMarkers;
      dbgPoleL.visible = showWeaponMarkers;

      if (showWeaponMarkers) {
        dbgGripR.position.copy(ikState.gripRWorld);
        dbgGripL.position.copy(ikState.gripLWorld);
        dbgStock.position.copy(ikState.stockWorld);
        dbgMuzzle.position.copy(ikState.muzzleWorld);
        dbgShoulderAnchor.position.copy(ikState.shoulderTargetWorld);

        const setLine3 = (line: THREE.Line, a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => {
          const attr = line.geometry.getAttribute('position') as THREE.BufferAttribute;
          attr.setXYZ(0, a.x, a.y, a.z);
          attr.setXYZ(1, b.x, b.y, b.z);
          attr.setXYZ(2, c.x, c.y, c.z);
          attr.needsUpdate = true;
        };
        const setLine2 = (line: THREE.Line, a: THREE.Vector3, b: THREE.Vector3) => {
          const attr = line.geometry.getAttribute('position') as THREE.BufferAttribute;
          attr.setXYZ(0, a.x, a.y, a.z);
          attr.setXYZ(1, b.x, b.y, b.z);
          attr.needsUpdate = true;
        };

        setLine3(dbgBoneR, ikState.ikR.shoulderPos, ikState.ikR.elbowPos, ikState.ikR.wristPos);
        setLine3(dbgBoneL, ikState.ikL.shoulderPos, ikState.ikL.elbowPos, ikState.ikL.wristPos);
        setLine2(dbgPoleR, ikState.ikR.elbowPos, ikState.ikR.polePos);
        setLine2(dbgPoleL, ikState.ikL.elbowPos, ikState.ikL.polePos);
      }

      for (let i = 0; i < dbgColliderMeshes.length; i++) {
        const mesh = dbgColliderMeshes[i];
        if (i >= rig.colliders.length) {
          mesh.visible = false;
          continue;
        }
        const col = rig.colliders[i];
        mesh.visible = true;
        dbgVecA.copy(col.localA).applyMatrix4(col.parent.matrixWorld);
        dbgVecB.copy(col.localB).applyMatrix4(col.parent.matrixWorld);
        dbgMid.addVectors(dbgVecA, dbgVecB).multiplyScalar(0.5);
        dbgDir.subVectors(dbgVecB, dbgVecA);
        const len = dbgDir.length();
        mesh.position.copy(dbgMid);
        if (len > 1e-5) {
          dbgDir.divideScalar(len);
          dbgQuat.setFromUnitVectors(dbgUp, dbgDir);
          mesh.quaternion.copy(dbgQuat);
        } else {
          mesh.quaternion.identity();
        }
        mesh.scale.set(col.radius * 2, len + col.radius * 2, col.radius * 2);

        const isHit =
          ikState.ikR.collidingIds.includes(col.id) ||
          ikState.ikL.collidingIds.includes(col.id) ||
          ikState.weaponReport.collidingIds.includes(col.id);
        const mat = mesh.material as THREE.MeshBasicMaterial;
        mat.color.setHex(isHit ? 0xef4444 : 0x64748b);
        mat.opacity = isHit ? 0.92 : 0.24;
      }

      for (let i = 0; i < dbgContacts.length; i++) {
        const cm = dbgContacts[i];
        if (showWeaponMarkers && i < ikState.weaponReport.contactPoints.length) {
          cm.visible = true;
          cm.position.copy(ikState.weaponReport.contactPoints[i]);
        } else {
          cm.visible = false;
        }
      }
    }

    // --- BUILD ACTIVE RIG IMMEDIATELY & LAZY-BUILD OTHER VARIANTS ON DEMAND ---
    const rigs: Partial<Record<RigKey, OperativeRig>> = {};
    const frameIkState = createEmptyRigIKFrameState();

    const applyPoseAndIkImmediate = (
      rig: OperativeRig,
      poseIdToApply: PoseId,
      buildId: BodyBuildId,
      tSec = 0
    ) => {
      const { pose, rigIk } = evaluatePoseAtTime(poseIdToApply, tSec, buildId);
      rig.applyPoseImmediate(pose);
      solveRigWeaponAndArmIK(rig, rigIk, frameIkState);
      const hits =
        frameIkState.ikR.collidingIds.length +
        frameIkState.ikL.collidingIds.length +
        frameIkState.weaponReport.collidingIds.length;
      document.body.dataset.collisions = String(hits);
    };

    const getOrBuildRig = (opId: OperativeId, buildId: BodyBuildId): OperativeRig => {
      const key = getRigKey(opId, buildId);
      const existing = rigs[key];
      if (existing) return existing;
      const built =
        opId === 'sas'
          ? buildSasOperative(materials, buildId)
          : buildPhoenixOperative(materials, buildId);
      built.root.visible = false;
      scene.add(built.root);
      applyPoseAndIkImmediate(built, propsRef.current.poseId, buildId, 0);
      rigs[key] = built;
      return built;
    };

    let activeBodyBuild: BodyBuildId = propsRef.current.bodyBuild;
    let activeRigKey: RigKey = getRigKey(propsRef.current.operativeId, activeBodyBuild);
    const initialRig = getOrBuildRig(propsRef.current.operativeId, activeBodyBuild);
    initialRig.root.visible = true;

    // Current interpolated state for smooth damping & animated pose cycles
    let currentExplode = propsRef.current.explodeFactor;
    let poseTimeSec = 0;
    let lastPoseId: PoseId = propsRef.current.poseId;
    let wasIkEnabled = false;
    const ikCurStockOffset = new THREE.Vector3();
    const ikTargetStockOffset = new THREE.Vector3();
    const ikCurAimQuat = new THREE.Quaternion();
    const ikTargetAimQuat = new THREE.Quaternion();
    const ikTargetAimEuler = new THREE.Euler(0, 0, 0, 'XYZ');
    const ikCurPoleL = new THREE.Vector3();
    const ikTargetPoleL = new THREE.Vector3();
    const ikCurPoleR = new THREE.Vector3();
    const ikTargetPoleR = new THREE.Vector3();
    let ikCurProtractionZ = 0;
    let ikCurInwardX = 0;
    let ikCurMagDropY = 0;
    let ikCurLeftBlend = 0;
    let ikCurPouchBlend = 0;
    let ikCurPouchDip = 0;
    let ikCurBoltBlend = 0;

    let cameraTransitionActive = false;
    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let lastTime = performance.now();

    applyPoseAndIkImmediate(initialRig, propsRef.current.poseId, activeBodyBuild, 0);
    updateDebugVisuals(initialRig, frameIkState);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // --- GPU POST-PROCESSING: GTAO + SUBTLE BLOOM + ACES OUTPUT ---
    const forceComposer = new URLSearchParams(window.location.search).get('composer') === '1';
    let composer: EffectComposer | null = null;
    let gtaoPass: GTAOPass | null = null;
    let bloomPass: UnrealBloomPass | null = null;
    let outputPass: OutputPass | null = null;
    let composerTarget: THREE.WebGLRenderTarget | null = null;
    if (!isSoftwareGl || forceComposer) {
      try {
        const pr = renderer.getPixelRatio();
        composerTarget = new THREE.WebGLRenderTarget(
          Math.max(1, Math.floor(width * pr)),
          Math.max(1, Math.floor(height * pr)),
          { type: THREE.HalfFloatType, samples: isSoftwareGl ? 0 : 4 }
        );
        composer = new EffectComposer(renderer, composerTarget);
        composer.setPixelRatio(pr);
        composer.setSize(width, height);

        const renderPass = new RenderPass(scene, camera);
        composer.addPass(renderPass);

        gtaoPass = new GTAOPass(scene, camera, width, height);
        gtaoPass.output = GTAOPass.OUTPUT.Default;
        gtaoPass.updateGtaoMaterial({
          radius: 0.18,
          distanceExponent: 1.8,
          thickness: 1.0,
          distanceFallOff: 1.0,
          scale: 1.0,
          samples: isSoftwareGl ? 8 : 12,
        });
        gtaoPass.blendIntensity = 0.55;
        composer.addPass(gtaoPass);

        bloomPass = new UnrealBloomPass(new THREE.Vector2(width, height), 0.08, 0.22, 1.08);
        composer.addPass(bloomPass);

        outputPass = new OutputPass();
        composer.addPass(outputPass);
      } catch {
        composer = null;
      }
    }

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function stepAndCheckNeedsMoreFrames(dt: number): boolean {
      let needsMore = false;
      const {
        poseId: targetPoseId,
        explodeFactor: targetExplode,
        cameraPreset: targetCamId,
        autoRotate: wantAutoRotate,
      } = propsRef.current;

      const rig = rigs[activeRigKey]!;
      if (targetPoseId !== lastPoseId) {
        poseTimeSec = 0;
        lastPoseId = targetPoseId;
      }

      const isAnimatedCycle =
        targetPoseId === 'walk' || targetPoseId === 'run' || targetPoseId === 'reload';
      const isIdleBreathing = targetPoseId === 'idle' && !isSoftwareGl;

      if (isAnimatedCycle || isIdleBreathing) {
        const stepDt = isSoftwareGl ? Math.min(0.055, Math.max(0.025, dt)) : dt;
        poseTimeSec += stepDt;
      } else if (isSoftwareGl && targetPoseId === 'idle') {
        poseTimeSec = 0;
      }

      const { pose: targetPose, rigIk: targetRigIk } = evaluatePoseAtTime(
        targetPoseId,
        poseTimeSec,
        activeBodyBuild
      );

      // Subtle dynamic contact shadow response during running flight lift
      if (targetPoseId === 'run') {
        const bounceLift = Math.max(0, targetPose.pelvisY - 0.89);
        contactShadowMat.opacity = Math.max(0.42, 0.62 - bounceLift * 2.2);
        const sScale = Math.max(0.88, 1.0 - bounceLift * 1.4);
        contactShadow.scale.set(sScale, sScale, 1);
      } else {
        contactShadowMat.opacity = 0.62;
        contactShadow.scale.set(1, 1, 1);
      }

      if (isSoftwareGl) {
        // Snap cleanly in software WebGL so screenshots & video never catch half-interpolated frames
        rig.applyPoseImmediate(targetPose);
        solveRigWeaponAndArmIK(rig, targetRigIk, frameIkState);

        currentExplode = targetExplode;
        for (const item of rig.explodables) {
          const [ox, oy, oz] = computeExplodeOffset(item.partId, currentExplode);
          item.group.position.set(
            item.basePos.x + ox,
            item.basePos.y + oy,
            item.basePos.z + oz
          );
        }
        rig.root.updateMatrixWorld(true);
        updateDebugVisuals(rig, frameIkState);
        document.body.dataset.collisions = String(
          frameIkState.ikR.collidingIds.length +
            frameIkState.ikL.collidingIds.length +
            frameIkState.weaponReport.collidingIds.length
        );

        if (cameraTransitionActive) {
          const preset = CAMERA_PRESETS[targetCamId];
          camera.position.set(...preset.position);
          controls.target.set(...preset.target);
          cameraTransitionActive = false;
        }
        controls.autoRotate = false;
        controls.update();
        return isAnimatedCycle;
      }

      // Smooth exponential + slerp damping on GPU across all poses
      const lambda =
        targetPoseId === 'run'
          ? 22
          : targetPoseId === 'walk'
            ? 18
            : targetPoseId === 'reload'
              ? 18
              : 11;
      const dampEuler = (euler: THREE.Euler, goal: { x: number; y: number; z: number }) => {
        euler.x = dampVal(euler.x, goal.x, lambda, dt);
        euler.y = dampVal(euler.y, goal.y, lambda, dt);
        euler.z = dampVal(euler.z, goal.z, lambda, dt);
        if (
          Math.abs(euler.x - goal.x) > 0.002 ||
          Math.abs(euler.y - goal.y) > 0.002 ||
          Math.abs(euler.z - goal.z) > 0.002
        ) {
          needsMore = true;
        }
      };

      rig.pelvis.position.y = dampVal(rig.pelvis.position.y, targetPose.pelvisY, lambda, dt);
      if (Math.abs(rig.pelvis.position.y - targetPose.pelvisY) > 0.001) needsMore = true;

      dampEuler(rig.pelvis.rotation, targetPose.pelvisRot);
      dampEuler(rig.spine.rotation, targetPose.spineRot);
      dampEuler(rig.chest.rotation, targetPose.chestRot);
      dampEuler(rig.neck.rotation, targetPose.neckRot);
      dampEuler(rig.head.rotation, targetPose.headRot);
      dampEuler(rig.leftHip.rotation, targetPose.leftHip);
      dampEuler(rig.leftKnee.rotation, targetPose.leftKnee);
      dampEuler(rig.leftAnkle.rotation, targetPose.leftAnkle);
      dampEuler(rig.rightHip.rotation, targetPose.rightHip);
      dampEuler(rig.rightKnee.rotation, targetPose.rightKnee);
      dampEuler(rig.rightAnkle.rotation, targetPose.rightAnkle);

      if (!targetRigIk.ikEnabled) {
        dampEuler(rig.leftShoulder.rotation, targetPose.leftShoulder);
        dampEuler(rig.leftElbow.rotation, targetPose.leftElbow);
        dampEuler(rig.leftWrist.rotation, targetPose.leftWrist);
        dampEuler(rig.rightShoulder.rotation, targetPose.rightShoulder);
        dampEuler(rig.rightElbow.rotation, targetPose.rightElbow);
        dampEuler(rig.rightWrist.rotation, targetPose.rightWrist);
      }
      if (isAnimatedCycle || isIdleBreathing) needsMore = true;

      // Smooth IK parameter interpolation (slerp aim quaternion + lerp stock & pole offsets)
      ikTargetStockOffset.set(...targetRigIk.stockOffset);
      ikTargetAimEuler.set(targetRigIk.aimEuler[0], targetRigIk.aimEuler[1], targetRigIk.aimEuler[2], 'XYZ');
      ikTargetAimQuat.setFromEuler(ikTargetAimEuler);
      ikTargetPoleL.set(...targetRigIk.poleL);
      ikTargetPoleR.set(...targetRigIk.poleR);

      if (!targetRigIk.ikEnabled) {
        wasIkEnabled = false;
        solveRigWeaponAndArmIK(rig, targetRigIk, frameIkState);
      } else {
        const snapIk = !wasIkEnabled;
        if (snapIk) {
          ikCurStockOffset.copy(ikTargetStockOffset);
          ikCurAimQuat.copy(ikTargetAimQuat);
          ikCurPoleL.copy(ikTargetPoleL);
          ikCurPoleR.copy(ikTargetPoleR);
          ikCurProtractionZ = targetRigIk.leftShoulderProtractionZ;
          ikCurInwardX = targetRigIk.leftShoulderInwardX;
          ikCurMagDropY = targetRigIk.reloadMagDropY;
          ikCurLeftBlend = targetRigIk.reloadLeftBlend;
          ikCurPouchBlend = targetRigIk.reloadPouchBlend;
          ikCurPouchDip = targetRigIk.reloadPouchDip;
          ikCurBoltBlend = targetRigIk.reloadBoltBlend;
          wasIkEnabled = true;
        } else {
          const alpha = 1 - Math.exp(-lambda * dt);
          const magLambda = targetPoseId === 'reload' ? 28 : lambda;
          ikCurStockOffset.lerp(ikTargetStockOffset, alpha);
          ikCurAimQuat.slerp(ikTargetAimQuat, alpha);
          ikCurPoleL.lerp(ikTargetPoleL, alpha);
          ikCurPoleR.lerp(ikTargetPoleR, alpha);
          ikCurProtractionZ = dampVal(ikCurProtractionZ, targetRigIk.leftShoulderProtractionZ, lambda, dt);
          ikCurInwardX = dampVal(ikCurInwardX, targetRigIk.leftShoulderInwardX, lambda, dt);
          ikCurMagDropY = dampVal(ikCurMagDropY, targetRigIk.reloadMagDropY, magLambda, dt);
          ikCurLeftBlend = dampVal(ikCurLeftBlend, targetRigIk.reloadLeftBlend, magLambda, dt);
          ikCurPouchBlend = dampVal(ikCurPouchBlend, targetRigIk.reloadPouchBlend, magLambda, dt);
          ikCurPouchDip = dampVal(ikCurPouchDip, targetRigIk.reloadPouchDip, magLambda, dt);
          ikCurBoltBlend = dampVal(ikCurBoltBlend, targetRigIk.reloadBoltBlend, magLambda, dt);
          if (
            ikCurAimQuat.angleTo(ikTargetAimQuat) > 0.002 ||
            ikCurStockOffset.distanceTo(ikTargetStockOffset) > 0.001
          ) {
            needsMore = true;
          }
        }

        // Apply post-animation Two-Bone IK & weapon stock placement at end of frame
        solveRigWeaponAndArmIK(
          rig,
          {
            ...targetRigIk,
            stockOffset: [ikCurStockOffset.x, ikCurStockOffset.y, ikCurStockOffset.z],
            poleL: [ikCurPoleL.x, ikCurPoleL.y, ikCurPoleL.z],
            poleR: [ikCurPoleR.x, ikCurPoleR.y, ikCurPoleR.z],
            leftShoulderProtractionZ: ikCurProtractionZ,
            leftShoulderInwardX: ikCurInwardX,
            reloadMagDropY: ikCurMagDropY,
            reloadLeftBlend: ikCurLeftBlend,
            reloadPouchBlend: ikCurPouchBlend,
            reloadPouchDip: ikCurPouchDip,
            reloadBoltBlend: ikCurBoltBlend,
          },
          frameIkState,
          ikCurAimQuat
        );
      }

      // Smooth exploded-view layer separation
      currentExplode = dampVal(currentExplode, targetExplode, 11, dt);
      if (Math.abs(currentExplode - targetExplode) > 0.002) {
        needsMore = true;
      }
      for (const item of rig.explodables) {
        const [ox, oy, oz] = computeExplodeOffset(item.partId, currentExplode);
        item.group.position.set(
          item.basePos.x + ox,
          item.basePos.y + oy,
          item.basePos.z + oz
        );
      }
      rig.root.updateMatrixWorld(true);
      updateDebugVisuals(rig, frameIkState);
      document.body.dataset.collisions = String(
        frameIkState.ikR.collidingIds.length +
          frameIkState.ikL.collidingIds.length +
          frameIkState.weaponReport.collidingIds.length
      );

      // Smooth camera preset transition (cancels immediately on OrbitControls 'start')
      if (cameraTransitionActive) {
        const preset = CAMERA_PRESETS[targetCamId];
        _camGoal.set(...preset.position);
        _targetGoal.set(...preset.target);
        camera.position.x = dampVal(camera.position.x, _camGoal.x, 7.5, dt);
        camera.position.y = dampVal(camera.position.y, _camGoal.y, 7.5, dt);
        camera.position.z = dampVal(camera.position.z, _camGoal.z, 7.5, dt);
        controls.target.x = dampVal(controls.target.x, _targetGoal.x, 7.5, dt);
        controls.target.y = dampVal(controls.target.y, _targetGoal.y, 7.5, dt);
        controls.target.z = dampVal(controls.target.z, _targetGoal.z, 7.5, dt);
        if (
          camera.position.distanceTo(_camGoal) < 0.005 &&
          controls.target.distanceTo(_targetGoal) < 0.005
        ) {
          camera.position.copy(_camGoal);
          controls.target.copy(_targetGoal);
          cameraTransitionActive = false;
        } else {
          needsMore = true;
        }
      }

      controls.autoRotate = wantAutoRotate;
      const dampingMoved = controls.update();
      if (wantAutoRotate || dampingMoved) {
        needsMore = true;
      }

      return needsMore;
    }

    function requestRender() {
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(() => {
        renderDirty = false;
        const now = performance.now();
        const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
        lastTime = now;

        const needsMore = stepAndCheckNeedsMoreFrames(dt);
        if (composer) {
          composer.render();
        } else {
          renderer.render(scene, camera);
        }

        const done = () => {
          renderBusy = false;
          if (renderDirty || needsMore) {
            requestRender();
          }
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    }

    // Cancel camera preset flight if user grabs orbit controls
    const handleControlsStart = () => {
      cameraTransitionActive = false;
    };
    const handleControlsChange = () => {
      requestRender();
    };
    controls.addEventListener('start', handleControlsStart);
    controls.addEventListener('change', handleControlsChange);

    // Raycasting for clicking tactical gear parts
    const raycaster = new THREE.Raycaster();
    raycaster.layers.set(1);
    let pointerDownPos = { x: 0, y: 0 };

    const handlePointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };
    const handlePointerUp = (e: PointerEvent) => {
      const dx = e.clientX - pointerDownPos.x;
      const dy = e.clientY - pointerDownPos.y;
      if (dx * dx + dy * dy > 36) return; // Ignore orbit drags

      const rect = renderer.domElement.getBoundingClientRect();
      _mouseNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      _mouseNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      raycaster.setFromCamera(_mouseNdc, camera);
      const rig = rigs[activeRigKey];
      if (!rig) return;
      const hits = raycaster.intersectObjects(rig.selectableMeshes, false);
      if (hits.length > 0) {
        const partId = hits[0].object.userData.partId as string | undefined;
        propsRef.current.onSelectPart(partId ?? null);
      } else {
        propsRef.current.onSelectPart(null);
      }
    };
    renderer.domElement.addEventListener('pointerdown', handlePointerDown);
    renderer.domElement.addEventListener('pointerup', handlePointerUp);

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      if (composer) {
        composer.setSize(w, h);
      }
      if (bloomPass) {
        bloomPass.resolution.set(w, h);
      }
      requestRender();
    };
    window.addEventListener('resize', handleResize);

    triggerSyncRef.current = {
      applySelection: (opId: OperativeId, buildId: BodyBuildId) => {
        const nextRig = getOrBuildRig(opId, buildId);
        activeBodyBuild = buildId;
        activeRigKey = getRigKey(opId, buildId);
        (Object.keys(rigs) as RigKey[]).forEach((key) => {
          const entry = rigs[key];
          if (entry) entry.root.visible = key === activeRigKey;
        });
        applyPoseAndIkImmediate(nextRig, propsRef.current.poseId, buildId, poseTimeSec);
        for (const item of nextRig.explodables) {
          const [ox, oy, oz] = computeExplodeOffset(item.partId, currentExplode);
          item.group.position.set(
            item.basePos.x + ox,
            item.basePos.y + oy,
            item.basePos.z + oz
          );
        }
        nextRig.root.updateMatrixWorld(true);
        updateDebugVisuals(nextRig, frameIkState);
        requestRender();
      },
      applyLighting: (id: LightingPresetId) => {
        const lp = LIGHTING_PRESETS[id];
        (scene.background as THREE.Color).setHex(lp.backgroundHex);
        if (scene.fog instanceof THREE.FogExp2) {
          scene.fog.color.setHex(lp.fogHex);
          scene.fog.density = lp.fogDensity;
        }
        keyLight.color.setHex(lp.keyColor);
        keyLight.intensity = lp.keyIntensity;
        keyLight.position.set(...lp.keyPosition);
        hemiLight.color.setHex(lp.hemiSky);
        hemiLight.groundColor.setHex(lp.hemiGround);
        hemiLight.intensity = lp.hemiIntensity;
        rimLight.color.setHex(lp.rimColor);
        rimLight.intensity = lp.rimIntensity;
        floorMat.color.setHex(lp.floorColor);
        ringMat.color.setHex(lp.gridColor);
        requestRender();
      },
      triggerCameraPreset: () => {
        cameraTransitionActive = true;
        requestRender();
      },
      requestRender,
    };

    // Initial render
    requestRender();

    return () => {
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', handleResize);
      controls.removeEventListener('start', handleControlsStart);
      controls.removeEventListener('change', handleControlsChange);
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      renderer.domElement.removeEventListener('pointerup', handlePointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);
      controls.dispose();

      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh || (obj as THREE.Line).isLine) {
          const renderable = obj as THREE.Mesh | THREE.Line;
          renderable.geometry?.dispose();
          if (renderable.parent === debugGroup) {
            (renderable.material as THREE.Material)?.dispose();
          }
        }
      });
      gtaoPass?.dispose();
      bloomPass?.dispose();
      outputPass?.dispose();
      composerTarget?.dispose();
      composer?.dispose();
      floorMat.dispose();
      ringMat.dispose();
      contactShadowMat.dispose();
      materials.dispose();
      textures.dispose();
      envTarget.dispose();
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
      triggerSyncRef.current = null;
    };
  }, []);

  // Sync React prop updates into the mounted WebGL scene without tearing down canvas
  useEffect(() => {
    triggerSyncRef.current?.applySelection(operativeId, bodyBuild);
  }, [operativeId, bodyBuild]);

  useEffect(() => {
    triggerSyncRef.current?.applyLighting(lightingId);
  }, [lightingId]);

  useEffect(() => {
    triggerSyncRef.current?.triggerCameraPreset(cameraPreset);
  }, [cameraPreset, cameraPresetTick]);

  useEffect(() => {
    triggerSyncRef.current?.requestRender();
  }, [poseId, explodeFactor, autoRotate, debugMode]);

  return (
    <div className="relative w-full h-full">
      <div
        ref={mountRef}
        data-testid="three-viewport"
        className="w-full h-full cursor-grab active:cursor-grabbing"
      />
      {contextLost && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#181c22] text-slate-200 p-6">
          <div className="max-w-sm text-center space-y-2">
            <h2 className="font-display text-lg font-semibold">3D Viewport Suspended</h2>
            <p className="text-sm text-slate-400">
              WebGL context was interrupted. Reload the page to restore the 3D character renderer.
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
