import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import {
  CameraPresetId,
  FinishId,
  ModelMetrics,
  SERIES_ORDER,
  SERIES_WEAPONS,
  ViewSelection,
  WEAPON_ORDER,
  WeaponId,
  WeaponSeriesId,
} from '../types/weapons';
import { armoryAudio } from './audio';
import { buildWeaponModel, BuiltWeapon } from './buildWeapons';
import { createWeaponMaterialSet, WeaponMaterialSet } from './materials';
import { createProceduralTextures } from './textures';
import { createBeveledBox } from './weaponGeometry';

export interface ArmoryViewportHandle {
  triggerFire: () => void;
  exportGlb: () => void;
  resetCamera: () => void;
}

interface ArmoryViewportProps {
  series: WeaponSeriesId;
  selection: ViewSelection;
  finish: FinishId;
  explode: number;
  wireframe: boolean;
  autoRotate: boolean;
  cameraPreset: CameraPresetId;
  cameraPresetNonce: number;
  onMetricsChange: (metrics: ModelMetrics) => void;
}

// Pre-allocated scratch vectors (zero GC in animation loop)
const _camGoalPos = new THREE.Vector3();
const _camGoalTarget = new THREE.Vector3();

function detectSoftwareWebGL(): boolean {
  const gl = document.createElement('canvas').getContext('webgl2');
  if (!gl) return true;
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
  const gpu = String(gl.getParameter(param));
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
}

function isPistolId(id: WeaponId): boolean {
  return (
    id === 'glock17' ||
    id === 'deagle' ||
    id === 'usp' ||
    id === 'r8' ||
    id === 'tec9' ||
    id === 'p250'
  );
}

function isSniperId(id: WeaponId): boolean {
  return id === 'm82a1' || id === 'ssg08' || id === 'ssg3000' || id === 'm40a5';
}

function isBoltSniperId(id: WeaponId): boolean {
  return id === 'ssg08' || id === 'ssg3000' || id === 'm40a5';
}

function getCameraGoal(
  selection: ViewSelection,
  series: WeaponSeriesId,
  preset: CameraPresetId,
  posOut: THREE.Vector3,
  targetOut: THREE.Vector3
) {
  if (selection === 'all') {
    const rackScale = series === 'pistols' ? 0.68 : series === 'snipers' ? 1.28 : 1.0;
    switch (preset) {
      case 'profile':
        posOut.set(0, 0.45 * rackScale, 11.2 * rackScale);
        targetOut.set(0, 0.0, 0);
        break;
      case 'topRail':
        posOut.set(0, 10.5 * rackScale, 1.2 * rackScale);
        targetOut.set(0, 0, 0);
        break;
      case 'firstPerson':
        posOut.set(-6.5 * rackScale, 1.4 * rackScale, 4.8 * rackScale);
        targetOut.set(1.5 * rackScale, 0.1, 0);
        break;
      case 'receiver':
        posOut.set(1.2 * rackScale, 1.6 * rackScale, 6.2 * rackScale);
        targetOut.set(0, 0.1, 0);
        break;
      case 'hero':
      default:
        posOut.set(5.4 * rackScale, 3.2 * rackScale, 8.6 * rackScale);
        targetOut.set(0, -0.1, 0);
        break;
    }
    return;
  }

  const pistol = isPistolId(selection);
  const sniper = isSniperId(selection);
  const isCompact = selection === 'akr';
  const isLong = selection === 'm1garand' || selection === 'm14';
  const zoomScale = pistol
    ? 0.46
    : selection === 'm82a1'
      ? 1.38
      : sniper
        ? 1.18
        : isCompact
          ? 0.85
          : isLong
            ? 1.12
            : 1.0;

  switch (preset) {
    case 'profile':
      posOut.set(0, pistol ? -0.15 : 0.05, 7.8 * zoomScale);
      targetOut.set(0, pistol ? -0.2 : -0.15, 0);
      break;
    case 'firstPerson':
      // Viewmodel-style FPS camera looking down the sights toward +X!
      if (pistol) {
        posOut.set(-2.35, 0.56, 0.35);
        targetOut.set(1.4, 0.25, 0.0);
      } else if (sniper) {
        posOut.set(-4.8, 0.92, 0.65);
        targetOut.set(2.4, 0.45, 0.0);
      } else {
        posOut.set(-4.35, 0.78, 0.62);
        targetOut.set(2.4, 0.32, 0.0);
      }
      break;
    case 'topRail':
      posOut.set(0.15, 6.8 * zoomScale, 0.35);
      targetOut.set(0.15, 0, 0);
      break;
    case 'receiver':
      posOut.set(
        pistol ? 0.15 : 0.35,
        pistol ? 0.35 : 0.55,
        pistol ? 2.1 : sniper ? 4.2 : 3.4
      );
      targetOut.set(0.05, sniper ? 0.08 : 0.0, 0);
      break;
    case 'hero':
    default:
      posOut.set(4.1 * zoomScale, 1.55 * (pistol ? 0.72 : 1), 6.4 * zoomScale);
      targetOut.set(pistol ? 0.0 : 0.1, pistol ? -0.18 : -0.15, 0);
      break;
  }
}

export const ArmoryViewport = forwardRef<ArmoryViewportHandle, ArmoryViewportProps>(
  function ArmoryViewport(
    {
      series,
      selection,
      finish,
      explode,
      wireframe,
      autoRotate,
      cameraPreset,
      cameraPresetNonce,
      onMetricsChange,
    },
    ref
  ) {
    const mountRef = useRef<HTMLDivElement | null>(null);
    const [contextLost, setContextLost] = useState(false);

    // Refs synced with React props so Three.js loop never tears down
    const stateRef = useRef({
      series,
      selection,
      finish,
      explode,
      wireframe,
      autoRotate,
      cameraPreset,
    });
    stateRef.current = { series, selection, finish, explode, wireframe, autoRotate, cameraPreset };

    const sceneApiRef = useRef<{
      applySelection: (sel: ViewSelection, activeSeries: WeaponSeriesId) => void;
      applyFinish: (f: FinishId) => void;
      applyWireframe: (w: boolean) => void;
      triggerCamTransition: (sel: ViewSelection, preset: CameraPresetId) => void;
      triggerFire: () => void;
      exportGlb: () => void;
      requestRender: () => void;
    } | null>(null);

    useImperativeHandle(ref, () => ({
      triggerFire: () => sceneApiRef.current?.triggerFire(),
      exportGlb: () => sceneApiRef.current?.exportGlb(),
      resetCamera: () =>
        sceneApiRef.current?.triggerCamTransition(
          stateRef.current.selection,
          stateRef.current.cameraPreset
        ),
    }));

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
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.12;
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
      renderer.setSize(width, height);
      renderer.shadowMap.enabled = !isSoftwareGl;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      container.appendChild(renderer.domElement);

      const handleContextLost = (e: Event) => {
        e.preventDefault();
        setContextLost(true);
      };
      const handleContextRestored = () => {
        setContextLost(false);
        requestRender();
      };
      renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

      const scene = new THREE.Scene();
      const bgHex = 0x0d1015;
      scene.background = new THREE.Color(bgHex);
      scene.fog = new THREE.FogExp2(bgHex, 0.024);

      const pmremGenerator = new THREE.PMREMGenerator(renderer);
      const envTexture = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environment = envTexture;
      pmremGenerator.dispose();

      const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 120);
      getCameraGoal(
        stateRef.current.selection,
        stateRef.current.series,
        stateRef.current.cameraPreset,
        _camGoalPos,
        _camGoalTarget
      );
      camera.position.copy(_camGoalPos);

      const controls = new OrbitControls(camera, renderer.domElement);
      controls.target.copy(_camGoalTarget);
      controls.enableDamping = !isSoftwareGl;
      controls.dampingFactor = 0.075;
      controls.minDistance = 0.9;
      controls.maxDistance = 26;
      controls.maxPolarAngle = Math.PI * 0.56;
      controls.autoRotate = !isSoftwareGl && stateRef.current.autoRotate;
      controls.autoRotateSpeed = 1.1;

      // Studio 3-point lighting + hemisphere fill + optional softbox
      const hemi = new THREE.HemisphereLight(0x9ab8e6, 0x161b22, 0.78);
      scene.add(hemi);

      const keyLight = new THREE.DirectionalLight(0xfff0d8, 2.25);
      keyLight.position.set(5.5, 8.5, 6.5);
      keyLight.castShadow = !isSoftwareGl;
      keyLight.shadow.mapSize.set(2048, 2048);
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 26;
      const d = 7.5;
      keyLight.shadow.camera.left = -d;
      keyLight.shadow.camera.right = d;
      keyLight.shadow.camera.top = d;
      keyLight.shadow.camera.bottom = -d;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
      scene.add(keyLight);

      const rimLight = new THREE.DirectionalLight(0x7ca6ff, 1.2);
      rimLight.position.set(-6, 4.5, -6.5);
      scene.add(rimLight);

      if (!isSoftwareGl) {
        RectAreaLightUniformsLib.init();
        const softboxTop = new THREE.RectAreaLight(0xffffff, 2.4, 9, 2.4);
        softboxTop.position.set(0, 6.5, 1.5);
        softboxTop.lookAt(0, 0, 0);
        scene.add(softboxTop);
      }

      // Procedural Textures & Materials
      const textures = createProceduralTextures(renderer.capabilities.getMaxAnisotropy());
      const materials: WeaponMaterialSet = createWeaponMaterialSet(textures);
      materials.applyFinish(stateRef.current.finish);

      // Studio Armory Floor + Pedestal
      const floorGeo = new THREE.PlaneGeometry(60, 60);
      const floorMat = new THREE.MeshStandardMaterial({
        map: textures.floorGrid,
        roughness: 0.88,
        metalness: 0.12,
      });
      const floor = new THREE.Mesh(floorGeo, floorMat);
      floor.rotation.x = -Math.PI / 2;
      floor.position.y = -2.35;
      floor.receiveShadow = true;
      scene.add(floor);

      const contactMat = new THREE.MeshBasicMaterial({
        map: textures.contactShadow,
        transparent: true,
        depthWrite: false,
        opacity: 0.65,
      });
      const contactShadow = new THREE.Mesh(new THREE.PlaneGeometry(11.5, 4.2), contactMat);
      contactShadow.rotation.x = -Math.PI / 2;
      contactShadow.position.y = -2.33;
      scene.add(contactShadow);

      // Sleek gunsmith display stand (visible in single-weapon mode)
      const standGroup = new THREE.Group();
      const standBaseMat = new THREE.MeshStandardMaterial({
        color: 0x171b22,
        metalness: 0.65,
        roughness: 0.48,
      });
      const standRailMat = new THREE.MeshStandardMaterial({
        color: 0x262b34,
        metalness: 0.85,
        roughness: 0.3,
      });
      const plinth = new THREE.Mesh(createBeveledBox(5.2, 0.14, 1.45, 0.02, 2), standBaseMat);
      plinth.position.set(0, -2.28, 0);
      plinth.receiveShadow = true;
      plinth.castShadow = true;
      standGroup.add(plinth);

      for (const px of [-1.45, 1.85]) {
        const post = new THREE.Mesh(createBeveledBox(0.14, 1.9, 0.18, 0.015, 2), standRailMat);
        post.position.set(px, -1.28, 0);
        post.castShadow = true;
        standGroup.add(post);

        const cradle = new THREE.Mesh(createBeveledBox(0.32, 0.18, 0.44, 0.02, 2), standBaseMat);
        cradle.position.set(px, -0.34, 0);
        standGroup.add(cradle);
      }
      scene.add(standGroup);

      // Sleek compact pistol display stand (visible in single-pistol mode)
      const pistolStandGroup = new THREE.Group();
      const pistolPlinth = new THREE.Mesh(
        createBeveledBox(2.3, 0.14, 1.1, 0.02, 2),
        standBaseMat
      );
      pistolPlinth.position.set(0, -2.28, 0);
      pistolPlinth.receiveShadow = true;
      pistolPlinth.castShadow = true;
      pistolStandGroup.add(pistolPlinth);

      const pistolPost = new THREE.Mesh(
        createBeveledBox(0.14, 1.98, 0.18, 0.015, 2),
        standRailMat
      );
      pistolPost.position.set(0.1, -1.24, 0);
      pistolPost.castShadow = true;
      pistolStandGroup.add(pistolPost);

      const pistolCradle = new THREE.Mesh(
        createBeveledBox(0.32, 0.14, 0.36, 0.02, 2),
        standBaseMat
      );
      pistolCradle.position.set(0.1, -0.26, 0);
      pistolStandGroup.add(pistolCradle);
      scene.add(pistolStandGroup);

      // Build all weapons once & reuse cleanly
      const weaponsRoot = new THREE.Group();
      scene.add(weaponsRoot);

      const builtWeapons = {} as Record<WeaponId, BuiltWeapon>;
      for (const id of WEAPON_ORDER) {
        const w = buildWeaponModel(id, materials);
        w.root.userData.baseX = w.root.position.x;
        builtWeapons[id] = w;
        weaponsRoot.add(w.root);
      }

      // Arrange either single weapon centered on stand OR active series rack
      const applySelection = (sel: ViewSelection, activeSeries: WeaponSeriesId) => {
        if (sel === 'all') {
          standGroup.visible = false;
          pistolStandGroup.visible = false;
          contactShadow.scale.set(
            activeSeries === 'pistols' ? 0.95 : activeSeries === 'snipers' ? 1.7 : 1.35,
            activeSeries === 'pistols' ? 1.55 : activeSeries === 'snipers' ? 2.5 : 2.25,
            1
          );
          let totalTris = 0;
          let totalParts = 0;

          const activeList = SERIES_WEAPONS[activeSeries];
          WEAPON_ORDER.forEach((id) => {
            const w = builtWeapons[id];
            const idx = activeList.indexOf(id);
            if (idx === -1) {
              w.root.visible = false;
              return;
            }
            w.root.visible = true;
            const baseX = (w.root.userData.baseX as number) ?? 0;

            if (activeSeries === 'pistols') {
              // 2x3 gallery layout for the 6 pistols
              const row = Math.floor(idx / 3);
              const col = idx % 3;
              w.root.position.x = baseX + (col - 1) * 3.85;
              w.root.position.z = row === 0 ? -1.15 : 1.15;
              w.root.position.y = row === 0 ? 0.65 : -0.55;
            } else if (activeSeries === 'snipers') {
              // 4-rifle staggered rack for long sniper rifles
              w.root.position.x = baseX;
              w.root.position.z = (idx - 1.5) * 1.65;
              w.root.position.y = (1.5 - idx) * 0.28;
            } else {
              w.root.position.x = baseX;
              w.root.position.z = (idx - 2) * 1.4;
              w.root.position.y = (2 - idx) * 0.25;
            }

            totalTris += w.metrics.triangles;
            totalParts += w.metrics.parts;
          });
          onMetricsChange({ triangles: totalTris, parts: totalParts });
        } else {
          const pistol = isPistolId(sel);
          const sniper = isSniperId(sel);
          standGroup.visible = !pistol;
          pistolStandGroup.visible = pistol;
          contactShadow.scale.set(
            pistol ? 0.45 : sniper ? 1.35 : 1,
            pistol ? 0.6 : sniper ? 1.15 : 1,
            1
          );
          WEAPON_ORDER.forEach((id) => {
            const w = builtWeapons[id];
            w.root.visible = id === sel;
            w.root.position.x = (w.root.userData.baseX as number) ?? 0;
            w.root.position.y = 0;
            w.root.position.z = 0;
          });
          onMetricsChange(builtWeapons[sel].metrics);
        }
      };

      applySelection(stateRef.current.selection, stateRef.current.series);

      if (!isSoftwareGl) {
        renderer.compile(scene, camera);
      }

      // Animation & On-demand Render Loop State
      let frameId = 0;
      let renderBusy = false;
      let renderDirty = false;
      let disposed = false;

      let camTransitionActive = false;
      let currentExplode = stateRef.current.explode;
      let fireTimer = 0;
      let firingActive = false;

      const cancelCamTransition = () => {
        camTransitionActive = false;
      };
      controls.addEventListener('start', cancelCamTransition);

      const clock = new THREE.Clock();

      function afterDraw(cb: () => void) {
        const gl = renderer.getContext() as WebGL2RenderingContext;
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) return;
          const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (status === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      }

      function stepSimulation(dt: number): boolean {
        let needsAnotherFrame = false;

        // 1. Camera preset damping
        if (camTransitionActive) {
          getCameraGoal(
            stateRef.current.selection,
            stateRef.current.series,
            stateRef.current.cameraPreset,
            _camGoalPos,
            _camGoalTarget
          );
          if (isSoftwareGl) {
            camera.position.copy(_camGoalPos);
            controls.target.copy(_camGoalTarget);
            camTransitionActive = false;
          } else {
            const alpha = 1 - Math.exp(-7.5 * dt);
            camera.position.lerp(_camGoalPos, alpha);
            controls.target.lerp(_camGoalTarget, alpha);
            if (
              camera.position.distanceToSquared(_camGoalPos) < 0.0004 &&
              controls.target.distanceToSquared(_camGoalTarget) < 0.0004
            ) {
              camera.position.copy(_camGoalPos);
              controls.target.copy(_camGoalTarget);
              camTransitionActive = false;
            } else {
              needsAnotherFrame = true;
            }
          }
        }

        // 2. Exploded view smooth damping
        const targetExplode = stateRef.current.explode;
        if (Math.abs(currentExplode - targetExplode) > 0.001) {
          if (isSoftwareGl) {
            currentExplode = targetExplode;
          } else {
            currentExplode = THREE.MathUtils.damp(currentExplode, targetExplode, 9, dt);
            needsAnotherFrame = true;
          }
        } else {
          currentExplode = targetExplode;
        }

        for (const id of WEAPON_ORDER) {
          const w = builtWeapons[id];
          if (!w.root.visible) continue;
          for (const item of w.explodeGroups) {
            item.group.position.copy(item.basePos).addScaledVector(item.offset, currentExplode);
          }
        }

        // 3. Fire / Bolt Action recoil spring
        if (firingActive) {
          fireTimer += dt;
          const activeSel = stateRef.current.selection;
          const duration =
            activeSel !== 'all' && isBoltSniperId(activeSel)
              ? 0.42
              : activeSel === 'all' && stateRef.current.series === 'snipers'
                ? 0.42
                : 0.26;
          if (fireTimer >= duration) {
            firingActive = false;
            fireTimer = 0;
            for (const id of WEAPON_ORDER) {
              const w = builtWeapons[id];
              w.boltGroup.position.x = w.boltBaseX;
              w.boltGroup.rotation.x = 0;
              w.triggerMesh.rotation.z = 0;
              w.muzzleFlash.visible = false;
              w.root.rotation.z = 0;
            }
          } else {
            needsAnotherFrame = true;
            const p = fireTimer / duration;
            // Bolt cycles back quickly then slams forward
            const boltPulse = p < 0.35 ? p / 0.35 : 1 - (p - 0.35) / 0.65;
            const recoilPulse = Math.sin(p * Math.PI) * Math.exp(-p * 3.5);

            for (const id of WEAPON_ORDER) {
              const w = builtWeapons[id];
              if (!w.root.visible) continue;
              const pistol = isPistolId(id);
              const boltSniper = isBoltSniperId(id);
              const slideTravel =
                id === 'r8' ? 0.05 : pistol ? 0.42 : id === 'm82a1' ? 0.92 : boltSniper ? 0.72 : 0.82;
              w.boltGroup.position.x = w.boltBaseX - boltPulse * slideTravel;
              w.boltGroup.rotation.x = boltSniper ? -boltPulse * 0.48 : 0;
              w.triggerMesh.rotation.z = -boltPulse * 0.28;
              w.root.rotation.z =
                recoilPulse * (pistol ? 0.055 : id === 'm82a1' ? 0.05 : boltSniper ? 0.038 : 0.032);

              if (p < 0.18) {
                w.muzzleFlash.visible = true;
                (w.muzzleFlash.material as THREE.MeshBasicMaterial).opacity = 1 - p / 0.18;
                w.muzzleFlash.scale.setScalar(0.85 + p * 2.2);
              } else {
                w.muzzleFlash.visible = false;
              }
            }
          }
        }

        const autoRot = !isSoftwareGl && stateRef.current.autoRotate;
        if (autoRot) {
          needsAnotherFrame = true;
        }

        const controlsChanged = controls.update();
        if (controlsChanged && !isSoftwareGl) {
          needsAnotherFrame = true;
        }

        return needsAnotherFrame;
      }

      function requestRender() {
        if (disposed) return;
        if (renderBusy) {
          renderDirty = true;
          return;
        }
        renderBusy = true;
        frameId = requestAnimationFrame(() => {
          if (disposed) return;
          renderDirty = false;
          const dt = Math.min(clock.getDelta(), 0.05);
          const keepGoing = stepSimulation(dt);
          renderer.render(scene, camera);

          const done = () => {
            renderBusy = false;
            if (disposed) return;
            if (keepGoing || renderDirty) {
              requestRender();
            }
          };

          if (isSoftwareGl) afterDraw(done);
          else done();
        });
      }

      controls.addEventListener('change', () => {
        requestRender();
      });

      const handleResize = () => {
        if (!container || disposed) return;
        const w = container.clientWidth || window.innerWidth;
        const h = container.clientHeight || window.innerHeight;
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
        requestRender();
      };
      window.addEventListener('resize', handleResize);

      // Expose imperative hooks for prop updates & toolbar buttons
      sceneApiRef.current = {
        applySelection: (sel, activeSeries) => {
          applySelection(sel, activeSeries);
          camTransitionActive = true;
          requestRender();
        },
        applyFinish: (f) => {
          materials.applyFinish(f);
          requestRender();
        },
        applyWireframe: (w) => {
          materials.setWireframe(w);
          requestRender();
        },
        triggerCamTransition: () => {
          camTransitionActive = true;
          requestRender();
        },
        triggerFire: () => {
          firingActive = true;
          fireTimer = 0;
          const sel = stateRef.current.selection;
          const activeSeries = stateRef.current.series;
          // Rotate R8 8-shot cylinder 45 degrees per trigger pull
          if (builtWeapons.r8.root.visible && builtWeapons.r8.cylinderGroup) {
            builtWeapons.r8.cylinderGroup.rotation.x += Math.PI / 4;
          }
          const fireWeaponId: WeaponId =
            sel !== 'all'
              ? sel
              : activeSeries === 'us'
                ? 'm16'
                : SERIES_WEAPONS[activeSeries][0];
          armoryAudio.playShot(fireWeaponId);
          requestRender();
        },
        exportGlb: () => {
          const exporter = new GLTFExporter();
          const sel = stateRef.current.selection;
          const activeSeries = stateRef.current.series;
          const exportTarget = sel === 'all' ? weaponsRoot : builtWeapons[sel].root;

          // Ensure clean assembled pose and hide muzzle flash before export
          const savedExplode = currentExplode;
          for (const id of WEAPON_ORDER) {
            const w = builtWeapons[id];
            w.muzzleFlash.visible = false;
            for (const item of w.explodeGroups) {
              item.group.position.copy(item.basePos);
            }
          }

          exporter.parse(
            exportTarget,
            (result) => {
              // Restore exploded view state
              for (const id of WEAPON_ORDER) {
                const w = builtWeapons[id];
                for (const item of w.explodeGroups) {
                  item.group.position
                    .copy(item.basePos)
                    .addScaledVector(item.offset, savedExplode);
                }
              }

              if (result instanceof ArrayBuffer) {
                const blob = new Blob([result], { type: 'model/gltf-binary' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                const packName =
                  SERIES_ORDER.find((s) => s.id === activeSeries)?.packFile ?? 'weapons_pack.glb';
                a.download = sel === 'all' ? packName : `${sel}_game_model.glb`;
                document.body.appendChild(a);
                a.click();
                a.remove();
                window.setTimeout(() => URL.revokeObjectURL(url), 1000);
              }
            },
            () => {
              // Restore on failure
              for (const id of WEAPON_ORDER) {
                const w = builtWeapons[id];
                for (const item of w.explodeGroups) {
                  item.group.position
                    .copy(item.basePos)
                    .addScaledVector(item.offset, savedExplode);
                }
              }
            },
            { binary: true, onlyVisible: true }
          );
        },
        requestRender,
      };

      // Initial frame
      requestRender();

      return () => {
        disposed = true;
        cancelAnimationFrame(frameId);
        clearTimeout(frameId);
        window.removeEventListener('resize', handleResize);
        controls.removeEventListener('start', cancelCamTransition);
        renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
        renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);
        controls.dispose();
        weaponsRoot.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            (obj as THREE.Mesh).geometry.dispose();
          }
        });
        standGroup.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            (obj as THREE.Mesh).geometry.dispose();
          }
        });
        pistolStandGroup.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            (obj as THREE.Mesh).geometry.dispose();
          }
        });
        floorGeo.dispose();
        floorMat.dispose();
        contactShadow.geometry.dispose();
        contactMat.dispose();
        standBaseMat.dispose();
        standRailMat.dispose();
        materials.dispose();
        textures.dispose();
        envTexture.dispose();
        renderer.dispose();
        renderer.domElement.remove();
      };
    }, [onMetricsChange]);

    // Sync React prop updates cleanly without rebuilding WebGL scene
    useEffect(() => {
      sceneApiRef.current?.applySelection(selection, series);
    }, [selection, series]);

    useEffect(() => {
      sceneApiRef.current?.applyFinish(finish);
    }, [finish]);

    useEffect(() => {
      sceneApiRef.current?.applyWireframe(wireframe);
    }, [wireframe]);

    useEffect(() => {
      sceneApiRef.current?.requestRender();
    }, [explode, autoRotate]);

    useEffect(() => {
      sceneApiRef.current?.triggerCamTransition(selection, cameraPreset);
    }, [cameraPreset, cameraPresetNonce, selection]);

    return (
      <div className="relative w-full h-full">
        <div ref={mountRef} className="w-full h-full" />
        {contextLost && (
          <div className="absolute inset-0 flex items-center justify-center bg-[#0d1015]/95 text-[#f1f4f8] z-30">
            <div className="text-center space-y-2 max-w-sm px-6">
              <p className="font-display text-lg font-semibold">WebGL-контекст приостановлен</p>
              <p className="text-sm text-[#9ca6b5]">
                Аппаратный ускоритель временно недоступен. Обновите страницу или подождите восстановления.
              </p>
            </div>
          </div>
        )}
      </div>
    );
  }
);
