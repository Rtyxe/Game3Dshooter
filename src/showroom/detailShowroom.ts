import '../index.css';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { buildTextureLibrary } from '../map/mapBridge';
import { buildDetailedWindow } from '../map/windows.js';
import { buildDetailedDoor } from '../map/doors.js';
import { buildAnchoredBalcony } from '../map/balconies.js';
import {
  buildFacadeWallFace,
  mergeWallBucketToMesh,
  pushScaledBox,
} from '../map/walls.js';
import { detectSoftwareWebGL } from '../core/renderer.js';

type ExhibitId = 'facade_window' | 'balcony' | 'doors' | 'masonry_wall';
type WindowType =
  | 'rect'
  | 'arched'
  | 'round'
  | 'narrow'
  | 'double'
  | 'slit'
  | 'shopfront'
  | 'barred'
  | 'bricked'
  | 'roll_window'
  | 'boarded';
type ShutterState = 'wide_open' | 'ajar' | 'closed' | 'hanging' | 'detached';
type DoorType = 'wood_panel' | 'iron_riveted' | 'roll_shutter' | 'garage_gate' | 'arched_entry';
type GlassState = 'dusty' | 'cracked' | 'broken';
type ShutterColor = 'teal' | 'blue' | 'olive' | 'wood';
type CamPreset = 'overview' | 'window' | 'wall' | 'door' | 'balcony';

function countTriangles(obj: THREE.Object3D): number {
  let tris = 0;
  obj.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (mesh.isMesh && mesh.geometry) {
      const idx = mesh.geometry.index;
      const pos = mesh.geometry.attributes.position;
      if (idx) tris += Math.floor(idx.count / 3);
      else if (pos) tris += Math.floor(pos.count / 3);
    }
  });
  return tris;
}

function buildCutoutWall(
  span: number,
  wallH: number,
  wallT: number,
  openings: { cx: number; cy: number; w: number; h: number }[],
  wallMat: THREE.Material,
  revealMat: THREE.Material,
  plinthMat: THREE.Material,
  corniceMat: THREE.Material,
  disposables: { dispose: () => void }[],
): THREE.Group {
  const g = new THREE.Group();
  const wallBucket: THREE.BufferGeometry[] = [];
  const revealBucket: THREE.BufferGeometry[] = [];
  const trimBucket: THREE.BufferGeometry[] = [];
  const plinthBucket: THREE.BufferGeometry[] = [];

  buildFacadeWallFace({
    span,
    wallH,
    wallT,
    openings,
    faceCenter: new THREE.Vector3(0, 0, 0),
    rotY: 0,
    wallBucket,
    revealBucket,
  });

  // Plinth stone base + cornice crown + vertical corner pilasters
  pushScaledBox(plinthBucket, span + 0.14, 0.52, wallT + 0.08, 0, 0.26, -wallT * 0.5, 0.26);
  pushScaledBox(trimBucket, span + 0.24, 0.22, wallT + 0.22, 0, wallH + 0.11, -wallT * 0.5 + 0.04, 0.25);
  pushScaledBox(trimBucket, 0.3, wallH, wallT + 0.1, -span * 0.5 + 0.15, wallH * 0.5, -wallT * 0.5, 0.25);
  pushScaledBox(trimBucket, 0.3, wallH, wallT + 0.1, span * 0.5 - 0.15, wallH * 0.5, -wallT * 0.5, 0.25);

  mergeWallBucketToMesh(wallBucket, wallMat, g, disposables, { meshName: 'showroom_wall', isWallMesh: true });
  mergeWallBucketToMesh(revealBucket, revealMat, g, disposables, { meshName: 'showroom_reveal', isWallMesh: true });
  mergeWallBucketToMesh(plinthBucket, plinthMat, g, disposables, { meshName: 'showroom_plinth' });
  mergeWallBucketToMesh(trimBucket, corniceMat, g, disposables, { meshName: 'showroom_trim' });

  const apronGeo = new THREE.BoxGeometry(span + 1.4, 0.12, 3.2);
  const apron = new THREE.Mesh(apronGeo, plinthMat);
  apron.position.set(0, -0.06, 0.8);
  apron.receiveShadow = true;
  g.add(apron);
  disposables.push(apronGeo);

  return g;
}

function getWindowDimensions(wType: WindowType): { w: number; h: number } {
  switch (wType) {
    case 'shopfront':
      return { w: 2.15, h: 1.78 };
    case 'double':
      return { w: 1.82, h: 1.48 };
    case 'round':
      return { w: 0.98, h: 0.98 };
    case 'narrow':
      return { w: 0.66, h: 1.44 };
    case 'slit':
      return { w: 0.52, h: 0.92 };
    default:
      return { w: 1.18, h: 1.48 };
  }
}

function initDetailShowroom() {
  const viewport = document.getElementById('detail-viewport');
  if (!viewport) return;

  const isSoftwareGl = detectSoftwareWebGL();
  const renderer = new THREE.WebGLRenderer({
    antialias: !isSoftwareGl,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: isSoftwareGl,
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isSoftwareGl ? 1.0 : 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.04;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  viewport.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#24201B');
  scene.fog = new THREE.Fog('#24201B', 16, 48);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  scene.environmentIntensity = 0.44;

  const camera = new THREE.PerspectiveCamera(44, window.innerWidth / window.innerHeight, 0.1, 150);
  camera.position.set(2.4, 2.35, 4.4);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.target.set(0, 1.9, -0.05);
  controls.minDistance = 1.1;
  controls.maxDistance = 14;
  controls.maxPolarAngle = Math.PI * 0.49;

  // High-contrast Dust-2 Studio Lighting
  const hemi = new THREE.HemisphereLight('#9AC6E6', '#463726', 0.46);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight('#FFE2B0', 3.05);
  sun.castShadow = true;
  sun.shadow.mapSize.set(isSoftwareGl ? 1024 : 2048, isSoftwareGl ? 1024 : 2048);
  sun.shadow.camera.near = 0.5;
  sun.shadow.camera.far = 30;
  sun.shadow.camera.left = -6;
  sun.shadow.camera.right = 6;
  sun.shadow.camera.top = 6;
  sun.shadow.camera.bottom = -4;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.015;
  scene.add(sun);

  const fillLight = new THREE.DirectionalLight('#7EA8CE', 0.35);
  fillLight.position.set(-6, 4, -5);
  scene.add(fillLight);

  const updateSunAngle = (deg: number) => {
    const rad = THREE.MathUtils.degToRad(deg);
    sun.position.set(Math.cos(rad) * 8.5, Math.sin(rad) * 12, Math.cos(rad) * 7.2);
  };
  updateSunAngle(34);

  const rawTex = buildTextureLibrary(renderer, { quality: isSoftwareGl ? 'medium' : 'high', isSoftwareGl });
  const matLib = rawTex.matLib;

  const floor = new THREE.Mesh(new THREE.CylinderGeometry(6.6, 6.8, 0.25, 48), matLib.roadSplatMat);
  floor.position.y = -0.125;
  floor.receiveShadow = true;
  scene.add(floor);

  const grid = new THREE.GridHelper(12, 24, '#6A5A45', '#3A3228');
  grid.position.y = 0.004;
  scene.add(grid);

  const stage = new THREE.Group();
  scene.add(stage);

  const state = {
    exhibit: 'facade_window' as ExhibitId,
    winType: 'arched' as WindowType,
    doorType: 'arched_entry' as DoorType,
    shutterState: 'ajar' as ShutterState,
    glassState: 'cracked' as GlassState,
    shutterColor: 'teal' as ShutterColor,
    camPreset: 'window' as CamPreset,
    hasAC: true,
    hasGrille: true,
    wireframe: false,
    loupe: false,
    spin: false,
    seed: 101,
    sunDeg: 34,
    wear: 45,
  };

  let tris = 0;
  let stageDisposables: { dispose: () => void }[] = [];

  const applyCameraPreset = (preset: CamPreset) => {
    state.camPreset = preset;
    if (preset === 'overview') {
      camera.position.set(3.8, 2.7, 5.8);
      controls.target.set(0, 1.85, 0);
    } else if (preset === 'window') {
      camera.position.set(1.25, 2.08, 2.55);
      controls.target.set(0, 2.0, -0.08);
    } else if (preset === 'wall') {
      camera.position.set(-1.1, 1.8, 2.3);
      controls.target.set(-0.5, 1.75, 0);
    } else if (preset === 'door') {
      camera.position.set(1.3, 1.5, 3.2);
      controls.target.set(0, 1.25, -0.08);
    } else {
      camera.position.set(2.5, 2.6, 4.2);
      controls.target.set(0, 2.15, 0.45);
    }
    controls.update();
    requestRender();
  };

  const rebuildStage = () => {
    while (stage.children.length > 0) {
      stage.remove(stage.children[0]);
    }
    stageDisposables.forEach((d) => d.dispose());
    stageDisposables = [];

    const wallMat = matLib.wallMaterials[state.seed % matLib.wallMaterials.length];
    const revealMat = matLib.darkJambMat || matLib.corniceMat;
    const plinthMat = matLib.plinthMat;
    const corniceMat = matLib.corniceMat;
    const wearRatio = state.wear / 100;

    if (state.exhibit === 'facade_window') {
      const { w: winW, h: winH } = getWindowDimensions(state.winType);
      const winCy = 2.02;
      const wall = buildCutoutWall(
        4.6,
        4.0,
        0.5,
        [{ cx: 0, cy: winCy, w: winW, h: winH }],
        wallMat,
        revealMat,
        plinthMat,
        corniceMat,
        stageDisposables,
      );
      stage.add(wall);

      const effectiveGlass: GlassState =
        wearRatio >= 0.8 ? 'broken' : wearRatio >= 0.4 ? state.glassState : state.glassState;

      const win = buildDetailedWindow(
        {
          type: state.winType,
          w: winW,
          h: winH,
          recessDepth: 0.4,
          frameColor: state.shutterColor,
          shutterColor: state.shutterColor,
          shutterLeftState: state.shutterState,
          shutterRightState:
            state.shutterState === 'detached'
              ? 'hanging'
              : state.shutterState === 'wide_open'
                ? 'ajar'
                : state.shutterState,
          hasShutters: state.winType !== 'round' && state.winType !== 'boarded' && state.winType !== 'roll_window',
          hasGrille: state.hasGrille,
          hasAC: state.hasAC,
          hasAwning: state.winType === 'double' || state.winType === 'shopfront',
          hasPots: wearRatio < 0.65,
          glassState: effectiveGlass,
          use3DRoom: true,
          openSash: state.shutterState !== 'closed',
          seed: state.seed,
        },
        matLib,
        stageDisposables,
      );
      win.position.set(0, winCy, 0);
      stage.add(win);

      // Small stepped spalled stone relief when wear > 45%
      if (wearRatio > 0.45) {
        const chipGeo = new THREE.BoxGeometry(0.32, 0.14, 0.018);
        const chip = new THREE.Mesh(chipGeo, matLib.corniceMat);
        chip.position.set(-1.42, 1.38, 0.008);
        chip.castShadow = true;
        stage.add(chip);
        stageDisposables.push(chipGeo);
      }
    } else if (state.exhibit === 'balcony') {
      const wall = buildCutoutWall(
        5.2,
        4.8,
        0.5,
        [
          { cx: 0, cy: 2.38, w: 1.18, h: 2.15 },
          { cx: -1.6, cy: 2.6, w: 0.95, h: 1.3 },
          { cx: 1.6, cy: 2.6, w: 0.95, h: 1.3 },
        ],
        wallMat,
        revealMat,
        plinthMat,
        corniceMat,
        stageDisposables,
      );
      stage.add(wall);

      const balcony = buildAnchoredBalcony(
        {
          width: 3.6,
          depth: 1.4,
          slabThick: 0.22,
          railHeight: 0.96,
          hasDoor: true,
          hasAwning: true,
          hasPots: true,
          hasLaundry: true,
          color: state.shutterColor,
        },
        matLib,
        stageDisposables,
      );
      balcony.position.set(0, 1.3, 0);
      stage.add(balcony);

      for (const wx of [-1.6, 1.6]) {
        const sideWin = buildDetailedWindow(
          {
            type: state.winType === 'round' || state.winType === 'shopfront' ? 'rect' : state.winType,
            w: 0.95,
            h: 1.3,
            recessDepth: 0.36,
            frameColor: state.shutterColor,
            shutterColor: state.shutterColor,
            shutterLeftState: state.shutterState,
            shutterRightState: state.shutterState,
            glassState: state.glassState,
            hasAC: false,
            use3DRoom: true,
            seed: state.seed + (wx > 0 ? 7 : 19),
          },
          matLib,
          stageDisposables,
        );
        sideWin.position.set(wx, 2.6, 0);
        stage.add(sideWin);
      }
    } else if (state.exhibit === 'doors') {
      const dw = state.doorType === 'garage_gate' ? 2.55 : state.doorType === 'roll_shutter' ? 2.25 : 1.38;
      const dh = state.doorType === 'garage_gate' ? 2.65 : 2.38;
      const wall = buildCutoutWall(
        5.0,
        3.8,
        0.5,
        [{ cx: 0, cy: dh * 0.5, w: dw, h: dh }],
        wallMat,
        revealMat,
        plinthMat,
        corniceMat,
        stageDisposables,
      );
      stage.add(wall);

      const door = buildDetailedDoor(
        {
          type: state.doorType,
          w: dw,
          h: dh,
          recessDepth: 0.4,
          color: state.shutterColor,
          openAngle: state.doorType === 'wood_panel' || state.doorType === 'arched_entry' ? 0.24 : 0,
          rollOpenRatio: 0.28,
          hasCanopy: true,
          hasPlaque: true,
          plaqueText: `${state.seed}`,
        },
        matLib,
        stageDisposables,
      );
      door.position.set(0, 0, 0);
      stage.add(door);
    } else {
      // Damaged masonry wall with spalled brick craters, protruding stones, rebar & drainage pipe
      const wall = buildCutoutWall(
        4.8,
        3.8,
        0.5,
        [],
        wallMat,
        revealMat,
        plinthMat,
        corniceMat,
        stageDisposables,
      );
      stage.add(wall);

      const patchGeo = new THREE.BoxGeometry(1.55, 1.15, 0.05);
      const patch = new THREE.Mesh(patchGeo, matLib.exposedBrickMat);
      patch.position.set(-0.55, 1.75, 0.015);
      patch.receiveShadow = true;
      stage.add(patch);
      stageDisposables.push(patchGeo);

      const countBricks = 3 + Math.round(wearRatio * 6);
      for (let b = 0; b < countBricks; b++) {
        const brickGeo = new THREE.BoxGeometry(0.24, 0.1, 0.08);
        const brick = new THREE.Mesh(brickGeo, matLib.exposedBrickMat);
        brick.position.set(-1.1 + b * 0.19, 1.38 + (b % 3) * 0.28, 0.03);
        brick.castShadow = true;
        stage.add(brick);
        stageDisposables.push(brickGeo);
      }

      if (wearRatio > 0.2) {
        for (let r = 0; r < 3; r++) {
          const rebarGeo = new THREE.CylinderGeometry(0.014, 0.014, 0.85 + wearRatio * 0.5, 6);
          const rebar = new THREE.Mesh(rebarGeo, matLib.rustySteelMat);
          rebar.position.set(1.1 + r * 0.14, 2.15, 0.04);
          rebar.rotation.z = 0.18 - r * 0.12;
          stage.add(rebar);
          stageDisposables.push(rebarGeo);
        }
      }

      if (state.hasAC) {
        const pipeGeo = new THREE.CylinderGeometry(0.045, 0.045, 3.6, 8);
        const pipe = new THREE.Mesh(pipeGeo, matLib.pipeSteelMat);
        pipe.position.set(1.92, 1.8, 0.06);
        pipe.castShadow = true;
        stage.add(pipe);
        stageDisposables.push(pipeGeo);
      }
    }

    stage.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (m.isMesh && m.material) {
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        for (const mt of mats) {
          if ('wireframe' in mt && mt.type !== 'ShaderMaterial') {
            (mt as THREE.MeshStandardMaterial).wireframe = state.wireframe;
          }
        }
      }
    });

    tris = countTriangles(stage);
    const specLine = document.getElementById('spec-line');
    if (specLine) {
      specLine.textContent = `${state.exhibit.toUpperCase()} · ${state.winType.toUpperCase()} · SHUTTER ${state.shutterState.toUpperCase()} · WEAR ${state.wear}% · SEED #${state.seed} · ${tris.toLocaleString()} tris`;
    }
    requestRender();
  };

  const syncButtons = () => {
    document.querySelectorAll<HTMLButtonElement>('.exhibit-btn').forEach((b) => {
      const active = b.dataset.exhibit === state.exhibit;
      b.className = `exhibit-btn rounded-xs px-2 py-1 text-[11px] font-semibold border ${
        active
          ? 'bg-[#D9482B] border-[#F08A6C] text-white'
          : 'bg-[#24201A] border-[#D4B483]/25 text-[#E6D5B8] hover:bg-[#332C22]'
      }`;
    });
    document.querySelectorAll<HTMLButtonElement>('.door-btn').forEach((b) => {
      const active = b.dataset.door === state.doorType;
      b.className = `door-btn rounded-xs px-1.5 py-0.5 text-[10px] font-semibold border ${
        active
          ? 'bg-[#C9A56B] border-[#F2E5CE] text-[#171512]'
          : 'bg-[#24201A] border-[#D4B483]/25 text-[#E6D5B8] hover:bg-[#332C22]'
      }`;
    });
    document.querySelectorAll<HTMLButtonElement>('.win-btn').forEach((b) => {
      const active = b.dataset.win === state.winType;
      b.className = `win-btn rounded-xs px-2 py-0.5 text-[11px] font-semibold border ${
        active
          ? 'bg-[#C9A56B] border-[#F2E5CE] text-[#171512]'
          : 'bg-[#24201A] border-[#D4B483]/25 text-[#E6D5B8] hover:bg-[#332C22]'
      }`;
    });
    document.querySelectorAll<HTMLButtonElement>('.shutter-btn').forEach((b) => {
      const active = b.dataset.shutter === state.shutterState;
      b.className = `shutter-btn rounded-xs px-2 py-0.5 text-[11px] font-semibold border ${
        active
          ? 'bg-[#3B8278] border-[#82D6C8] text-white'
          : 'bg-[#24201A] border-[#D4B483]/25 text-[#E6D5B8] hover:bg-[#332C22]'
      }`;
    });
    document.querySelectorAll<HTMLButtonElement>('.glass-btn').forEach((b) => {
      const active = b.dataset.glass === state.glassState;
      b.className = `glass-btn rounded-xs px-2 py-0.5 text-[11px] font-semibold border ${
        active
          ? 'bg-[#58A6D8] border-[#BCE0F8] text-[#101820]'
          : 'bg-[#24201A] border-[#D4B483]/25 text-[#E6D5B8] hover:bg-[#332C22]'
      }`;
    });
    document.querySelectorAll<HTMLButtonElement>('.cam-btn').forEach((b) => {
      const active = b.dataset.cam === state.camPreset;
      b.className = `cam-btn rounded-xs px-2 py-0.5 text-[11px] font-semibold border ${
        active
          ? 'bg-[#D9482B] border-[#F08A6C] text-white'
          : 'bg-[#24201A] border-[#D4B483]/25 text-[#E6D5B8] hover:bg-[#332C22]'
      }`;
    });
    const loupeBtn = document.getElementById('loupe-btn');
    if (loupeBtn) {
      loupeBtn.textContent = `Лупа 2.5× [Z]: ${state.loupe ? 'ВКЛ' : 'ВЫКЛ'}`;
      loupeBtn.style.background = state.loupe ? '#D9482B' : '#24201A';
    }
    const wfBtn = document.getElementById('wireframe-btn');
    if (wfBtn) {
      wfBtn.textContent = `Сетка: ${state.wireframe ? 'ВКЛ' : 'ВЫКЛ'}`;
      wfBtn.style.background = state.wireframe ? '#C9A56B' : '#24201A';
      wfBtn.style.color = state.wireframe ? '#171512' : '#E6D5B8';
    }
    const spinBtn = document.getElementById('spin-btn');
    if (spinBtn) {
      spinBtn.textContent = `Вращение: ${state.spin ? 'ВКЛ' : 'ВЫКЛ'}`;
    }
    const acBtn = document.getElementById('ac-btn');
    if (acBtn) acBtn.textContent = `AC Блок: ${state.hasAC ? 'ВКЛ' : 'ВЫКЛ'}`;
    const grilleBtn = document.getElementById('grille-btn');
    if (grilleBtn) grilleBtn.textContent = `Решётка: ${state.hasGrille ? 'ВКЛ' : 'ВЫКЛ'}`;
    const seedBtn = document.getElementById('seed-btn');
    if (seedBtn) seedBtn.textContent = `Seed: #${state.seed}`;
  };

  let renderNeeded = true;
  const requestRender = () => {
    renderNeeded = true;
  };

  document.querySelectorAll<HTMLButtonElement>('.exhibit-btn').forEach((b) => {
    b.addEventListener('click', () => {
      state.exhibit = b.dataset.exhibit as ExhibitId;
      if (state.exhibit === 'balcony') applyCameraPreset('balcony');
      else if (state.exhibit === 'doors') applyCameraPreset('door');
      else if (state.exhibit === 'masonry_wall') applyCameraPreset('wall');
      else applyCameraPreset('window');
      syncButtons();
      rebuildStage();
    });
  });
  document.querySelectorAll<HTMLButtonElement>('.door-btn').forEach((b) => {
    b.addEventListener('click', () => {
      state.doorType = b.dataset.door as DoorType;
      state.exhibit = 'doors';
      applyCameraPreset('door');
      syncButtons();
      rebuildStage();
    });
  });
  document.querySelectorAll<HTMLButtonElement>('.win-btn').forEach((b) => {
    b.addEventListener('click', () => {
      state.winType = b.dataset.win as WindowType;
      state.exhibit = 'facade_window';
      syncButtons();
      rebuildStage();
    });
  });
  document.querySelectorAll<HTMLButtonElement>('.shutter-btn').forEach((b) => {
    b.addEventListener('click', () => {
      state.shutterState = b.dataset.shutter as ShutterState;
      syncButtons();
      rebuildStage();
    });
  });
  document.querySelectorAll<HTMLButtonElement>('.glass-btn').forEach((b) => {
    b.addEventListener('click', () => {
      state.glassState = b.dataset.glass as GlassState;
      syncButtons();
      rebuildStage();
    });
  });
  document.querySelectorAll<HTMLButtonElement>('.color-btn').forEach((b) => {
    b.addEventListener('click', () => {
      state.shutterColor = b.dataset.shutterColor as ShutterColor;
      syncButtons();
      rebuildStage();
    });
  });
  document.querySelectorAll<HTMLButtonElement>('.cam-btn').forEach((b) => {
    b.addEventListener('click', () => {
      applyCameraPreset(b.dataset.cam as CamPreset);
      syncButtons();
    });
  });

  document.getElementById('loupe-btn')?.addEventListener('click', () => {
    state.loupe = !state.loupe;
    camera.fov = state.loupe ? 18 : 44;
    camera.updateProjectionMatrix();
    syncButtons();
    requestRender();
  });
  document.getElementById('wireframe-btn')?.addEventListener('click', () => {
    state.wireframe = !state.wireframe;
    syncButtons();
    rebuildStage();
  });
  document.getElementById('spin-btn')?.addEventListener('click', () => {
    state.spin = !state.spin;
    syncButtons();
    requestRender();
  });
  document.getElementById('ac-btn')?.addEventListener('click', () => {
    state.hasAC = !state.hasAC;
    syncButtons();
    rebuildStage();
  });
  document.getElementById('grille-btn')?.addEventListener('click', () => {
    state.hasGrille = !state.hasGrille;
    syncButtons();
    rebuildStage();
  });
  document.getElementById('seed-btn')?.addEventListener('click', () => {
    state.seed += 13;
    syncButtons();
    rebuildStage();
  });

  const sunSlider = document.getElementById('sun-slider') as HTMLInputElement | null;
  const sunVal = document.getElementById('sun-val');
  sunSlider?.addEventListener('input', () => {
    state.sunDeg = Number(sunSlider.value);
    if (sunVal) sunVal.textContent = `${state.sunDeg}°`;
    updateSunAngle(state.sunDeg);
    requestRender();
  });

  const wearSlider = document.getElementById('wear-slider') as HTMLInputElement | null;
  const wearVal = document.getElementById('wear-val');
  wearSlider?.addEventListener('input', () => {
    state.wear = Number(wearSlider.value);
    if (wearVal) wearVal.textContent = `${state.wear}%`;
    rebuildStage();
  });

  const toggleBtn = document.getElementById('toggle-dock-btn');
  const dock = document.getElementById('control-dock');
  let dockOpen = true;
  const toggleDock = () => {
    dockOpen = !dockOpen;
    if (dock) dock.style.display = dockOpen ? 'block' : 'none';
    if (toggleBtn) {
      toggleBtn.setAttribute('aria-expanded', String(dockOpen));
      toggleBtn.textContent = dockOpen ? '▾ Hide Controls [H]' : '▴ Show Controls [H]';
    }
  };
  toggleBtn?.addEventListener('click', toggleDock);

  window.addEventListener('keydown', (e) => {
    if (e.code === 'KeyH') toggleDock();
    if (e.code === 'KeyZ') {
      state.loupe = !state.loupe;
      camera.fov = state.loupe ? 18 : 44;
      camera.updateProjectionMatrix();
      syncButtons();
      requestRender();
    }
  });

  controls.addEventListener('change', requestRender);
  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    requestRender();
  });

  syncButtons();
  applyCameraPreset('window');
  rebuildStage();

  (window as unknown as Record<string, unknown>).detailShowroomDebug = {
    getTris: () => tris,
    getState: () => ({ ...state }),
    setExhibit: (id: ExhibitId) => {
      state.exhibit = id;
      syncButtons();
      rebuildStage();
    },
    setCameraPreset: (p: CamPreset) => {
      applyCameraPreset(p);
      syncButtons();
    },
  };

  let disposed = false;
  const tick = () => {
    if (disposed) return;
    if (state.spin) {
      stage.rotation.y += 0.008;
      renderNeeded = true;
    }
    if (controls.update() || renderNeeded) {
      renderer.render(scene, camera);
      renderNeeded = false;
    }
    if (isSoftwareGl && !state.spin) {
      setTimeout(() => requestAnimationFrame(tick), 60);
    } else {
      requestAnimationFrame(tick);
    }
  };
  requestAnimationFrame(tick);

  window.addEventListener('beforeunload', () => {
    disposed = true;
    stageDisposables.forEach((d) => d.dispose());
    envTex.dispose();
    pmrem.dispose();
    rawTex.disposables.forEach((d) => d.dispose());
    matLib.disposables.forEach((d) => d.dispose());
    renderer.dispose();
  });
}

initDetailShowroom();
