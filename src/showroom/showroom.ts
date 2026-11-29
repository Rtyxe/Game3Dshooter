import '../index.css';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';
import { createCar } from '../vehicles/car.js';
import { createBus } from '../vehicles/bus.js';
import {
  createCargoTruck,
  createDumpTruck,
  createFlatbedTruck,
  createMilitaryTruck,
  createTankerTruck,
} from '../vehicles/heavy.js';
import { setVehicleDustLevel } from '../vehicles/materials.js';

type ModelId =
  | 'sedan'
  | 'hatchback'
  | 'wagon'
  | 'pickup'
  | 'jeep'
  | 'minivan'
  | 'bus'
  | 'tanker'
  | 'cargo'
  | 'dump'
  | 'flatbed'
  | 'military';

type ConditionId =
  | 'intact'
  | 'rusty'
  | 'wrecked'
  | 'shot'
  | 'burned'
  | 'on_blocks'
  | 'overturned'
  | 'open_door';

type FocusId = 'overview' | 'wheel' | 'glass' | 'cab';

const DEFAULT_COLORS: Record<ModelId, string> = {
  sedan: '#3A6588',
  hatchback: '#9A4332',
  wagon: '#4E6B5C',
  pickup: '#B57B3C',
  jeep: '#4E5B42',
  minivan: '#4A5258',
  bus: '#D69B33',
  tanker: '#A6542E',
  cargo: '#4F695B',
  dump: '#D18E28',
  flatbed: '#3F6E8C',
  military: '#4E5B42',
};

function detectSoftwareWebGL(): boolean {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2');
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

function initShowroom() {
  const viewport = document.getElementById('showroom-viewport');
  if (!viewport) return;

  const isSoftwareGl = detectSoftwareWebGL();
  const renderer = new THREE.WebGLRenderer({
    antialias: !isSoftwareGl,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: isSoftwareGl,
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = !isSoftwareGl;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  viewport.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#23201B');
  scene.fog = new THREE.Fog('#23201B', 38, 95);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  pmrem.dispose();

  const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.12, 180);
  camera.position.set(5.2, 2.3, -5.4);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = !isSoftwareGl;
  controls.dampingFactor = 0.07;
  controls.maxPolarAngle = Math.PI * 0.49;
  controls.minDistance = 0.85;
  controls.maxDistance = 48;
  controls.target.set(0, 0.85, 0);
  controls.update();

  // Studio 3-point lighting + softbox on GPU
  const hemi = new THREE.HemisphereLight('#D9E8F5', '#5C4B36', 0.9);
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight('#FFF3DC', 2.45);
  keyLight.position.set(12, 16, -11);
  keyLight.castShadow = !isSoftwareGl;
  keyLight.shadow.mapSize.set(2048, 2048);
  keyLight.shadow.camera.left = -24;
  keyLight.shadow.camera.right = 24;
  keyLight.shadow.camera.top = 18;
  keyLight.shadow.camera.bottom = -18;
  keyLight.shadow.bias = -0.0004;
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight('#A9D1EE', 1.3);
  rimLight.position.set(-12, 9, 14);
  scene.add(rimLight);

  if (!isSoftwareGl) {
    RectAreaLightUniformsLib.init();
    const softbox = new THREE.RectAreaLight('#FFF8EC', 3.0, 16, 4.5);
    softbox.position.set(0, 7.2, -5);
    softbox.lookAt(0, 0.9, 0);
    scene.add(softbox);
  }

  // Studio floor & radial grid
  const floorGeo = new THREE.CircleGeometry(56, 48);
  const floorMat = new THREE.MeshStandardMaterial({
    color: '#2C2822',
    roughness: 0.78,
    metalness: 0.12,
  });
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  const grid = new THREE.GridHelper(64, 64, '#5E513E', '#373128');
  grid.position.y = 0.004;
  scene.add(grid);

  // Rotating Turntable Plinth (sized to accommodate 10.8m bus & 8.4m heavy trucks)
  const turntableGroup = new THREE.Group();
  const plinthMat = new THREE.MeshStandardMaterial({
    color: '#3A352D',
    roughness: 0.42,
    metalness: 0.48,
  });
  const plinthTrimMat = new THREE.MeshStandardMaterial({
    color: '#D4B483',
    roughness: 0.3,
    metalness: 0.7,
  });
  const plinthDisc = new THREE.Mesh(new THREE.CylinderGeometry(7.2, 7.5, 0.08, 48), plinthMat);
  plinthDisc.position.y = 0.04;
  plinthDisc.receiveShadow = true;
  const plinthRing = new THREE.Mesh(new THREE.TorusGeometry(7.22, 0.032, 8, 48), plinthTrimMat);
  plinthRing.rotation.x = Math.PI / 2;
  plinthRing.position.y = 0.08;
  turntableGroup.add(plinthDisc, plinthRing);
  scene.add(turntableGroup);

  const stageGroup = new THREE.Group();
  stageGroup.position.y = 0.08;
  turntableGroup.add(stageGroup);

  const lineupGroup = new THREE.Group();
  lineupGroup.visible = false;
  scene.add(lineupGroup);

  // Showroom state from URL parameters
  const urlParams = new URLSearchParams(window.location.search);
  let activeModel: ModelId = (urlParams.get('model') as ModelId) || 'sedan';
  if (!DEFAULT_COLORS[activeModel]) activeModel = 'sedan';
  let viewMode: 'turntable' | 'lineup' = urlParams.get('view') === 'lineup' ? 'lineup' : 'turntable';
  let activeCondition: ConditionId = (urlParams.get('cond') as ConditionId) || 'intact';
  let activeWear = parseFloat(urlParams.get('wear') || '0.2');
  if (Number.isNaN(activeWear)) activeWear = 0.2;
  let activeDust = parseFloat(urlParams.get('dust') || '0.25');
  if (Number.isNaN(activeDust)) activeDust = 0.25;
  let activeGlassImpacts = parseInt(urlParams.get('impacts') || '0', 10);
  if (Number.isNaN(activeGlassImpacts)) activeGlassImpacts = 0;
  let activeGlassSeed = 101;
  let activeColor = DEFAULT_COLORS[activeModel];
  let lightsOn = false;
  let activeFocus: FocusId = (urlParams.get('focus') as FocusId) || 'overview';
  let autoSpin = viewMode === 'turntable' && activeFocus === 'overview' && urlParams.get('spin') !== '0';
  let dockCollapsed = false;

  // Smooth damped camera transition state
  let camTransition = false;
  const desiredCamPos = new THREE.Vector3().copy(camera.position);
  const desiredTarget = new THREE.Vector3().copy(controls.target);

  const activeVehicles: THREE.Group[] = [];
  const specLineEl = document.getElementById('spec-line');

  function buildVehicle(model: ModelId, cond: ConditionId, wear: number, color: string, seed: number) {
    const commonHeavyOpts = {
      color,
      wear,
      dust: activeDust,
      condition: cond === 'open_door' || cond === 'on_blocks' ? 'intact' : cond,
      lightsOn,
      glassImpacts: activeGlassImpacts,
      glassSeed: activeGlassSeed,
      seed,
      renderer,
      isSoftwareGl,
    };

    if (model === 'bus') {
      const busCond = cond === 'on_blocks' || cond === 'wrecked' ? 'shot' : cond;
      return createBus({
        color,
        wear,
        dust: activeDust,
        condition: busCond,
        lightsOn,
        glassImpacts: activeGlassImpacts,
        glassSeed: activeGlassSeed,
        seed,
        renderer,
        isSoftwareGl,
      });
    }
    if (model === 'tanker') return createTankerTruck(commonHeavyOpts);
    if (model === 'cargo') return createCargoTruck(commonHeavyOpts);
    if (model === 'dump') return createDumpTruck(commonHeavyOpts);
    if (model === 'flatbed') return createFlatbedTruck(commonHeavyOpts);
    if (model === 'military') return createMilitaryTruck(commonHeavyOpts);

    return createCar({
      type: model,
      color,
      wear,
      dust: activeDust,
      condition: cond,
      lightsOn,
      glassImpacts: activeGlassImpacts,
      glassSeed: activeGlassSeed,
      seed,
      renderer,
      isSoftwareGl,
    });
  }

  function rebuildStage() {
    stageGroup.clear();
    lineupGroup.clear();
    activeVehicles.length = 0;

    if (viewMode === 'turntable') {
      turntableGroup.visible = true;
      lineupGroup.visible = false;
      const v = buildVehicle(activeModel, activeCondition, activeWear, activeColor, 101);
      stageGroup.add(v);
      activeVehicles.push(v);

      const tris = v.userData?.triangleCount ?? 0;
      const dims = v.userData?.dimensions;
      if (specLineEl) {
        specLineEl.textContent = `${activeModel.toUpperCase()} · ${activeCondition.toUpperCase()} · HITS ${activeGlassImpacts} · DUST ${activeDust.toFixed(2)} · ${tris.toLocaleString()} tris · ${dims?.length.toFixed(2)}×${dims?.width.toFixed(2)}×${dims?.height.toFixed(2)}m`;
      }
    } else {
      turntableGroup.visible = false;
      lineupGroup.visible = true;
      const models: ModelId[] = [
        'sedan',
        'hatchback',
        'wagon',
        'pickup',
        'jeep',
        'minivan',
        'bus',
        'tanker',
        'cargo',
        'dump',
        'flatbed',
        'military',
      ];
      const xOffsets = [-17.2, -14.4, -11.6, -8.7, -5.8, -2.8, 0.7, 4.6, 8.3, 12.0, 15.6, 19.2];

      let totalTris = 0;
      models.forEach((m, idx) => {
        const v = buildVehicle(m, activeCondition, activeWear, DEFAULT_COLORS[m], 200 + idx * 31);
        v.position.set(xOffsets[idx], 0, 0);
        lineupGroup.add(v);
        activeVehicles.push(v);
        totalTris += v.userData?.triangleCount ?? 0;
      });

      if (specLineEl) {
        specLineEl.textContent = `ALL 12 MODELS · ${activeCondition.toUpperCase()} · HITS ${activeGlassImpacts} · TOTAL ${totalTris.toLocaleString()} tris`;
      }
    }

    document.body.dataset.state = `${viewMode}:${activeModel}:${activeCondition}:${activeFocus}`;
    syncUiButtons();
    requestRender();
  }

  function computeFocusCamera(focus: FocusId): { pos: THREE.Vector3; target: THREE.Vector3 } {
    if (viewMode === 'lineup') {
      return {
        pos: new THREE.Vector3(1.0, 8.8, -36.5),
        target: new THREE.Vector3(1.0, 1.1, 0),
      };
    }

    const active = activeVehicles[0];
    const dims = active?.userData?.dimensions || { width: 1.85, height: 1.5, length: 4.5 };
    const isHeavy =
      activeModel === 'tanker' ||
      activeModel === 'cargo' ||
      activeModel === 'dump' ||
      activeModel === 'flatbed' ||
      activeModel === 'military';
    const isBus = activeModel === 'bus';

    if (focus === 'wheel') {
      // Close-up on front-left tire tread blocks + 10-hole/alloy rim + arch liner
      const wx = -dims.width * 0.45;
      const wy = isHeavy || isBus ? 0.6 : 0.42;
      const wz = isBus ? -3.35 : isHeavy ? -dims.length * 0.5 + 1.38 : -dims.length * 0.3;
      return {
        pos: new THREE.Vector3(wx - (isHeavy ? 1.45 : 1.15), wy + 0.35, wz - (isHeavy ? 0.95 : 0.72)),
        target: new THREE.Vector3(wx, wy, wz),
      };
    }

    if (focus === 'glass') {
      // Close-up angled across laminated windshield + driver window for refraction & crack relief
      const wy = isBus ? 2.05 : isHeavy ? 2.15 : dims.height * 0.78;
      const wz = isBus ? -4.8 : isHeavy ? -dims.length * 0.5 + 1.25 : -0.65;
      return {
        pos: new THREE.Vector3(-dims.width * 0.85, wy + 0.55, wz - (isHeavy || isBus ? 1.9 : 1.45)),
        target: new THREE.Vector3(0, wy, wz),
      };
    }

    if (focus === 'cab') {
      const wy = isBus ? 1.65 : isHeavy ? 1.75 : dims.height * 0.65;
      const wz = isBus ? -3.6 : isHeavy ? -dims.length * 0.5 + 1.8 : -0.2;
      return {
        pos: new THREE.Vector3(-dims.width * 1.45, wy + 0.75, wz - 2.2),
        target: new THREE.Vector3(0, wy, wz),
      };
    }

    // Overview
    if (isBus) {
      return {
        pos: new THREE.Vector3(8.6, 3.6, -9.2),
        target: new THREE.Vector3(0, 1.35, 0),
      };
    }
    if (isHeavy) {
      return {
        pos: new THREE.Vector3(7.4, 3.2, -7.8),
        target: new THREE.Vector3(0, 1.35, 0.2),
      };
    }
    return {
      pos: new THREE.Vector3(4.6, 2.1, -4.8),
      target: new THREE.Vector3(0, 0.78, 0),
    };
  }

  function applyFocus(focus: FocusId, immediate = false) {
    activeFocus = focus;
    if (focus !== 'overview') {
      autoSpin = false;
      turntableGroup.rotation.y = 0;
    }
    const { pos, target } = computeFocusCamera(focus);
    desiredCamPos.copy(pos);
    desiredTarget.copy(target);

    if (immediate || isSoftwareGl) {
      camera.position.copy(pos);
      controls.target.copy(target);
      controls.update();
      camTransition = false;
      requestRender();
    } else {
      camTransition = true;
      scheduleTransitionLoop();
    }
    document.body.dataset.state = `${viewMode}:${activeModel}:${activeCondition}:${activeFocus}`;
    syncUiButtons();
  }

  function syncUiButtons() {
    document.querySelectorAll<HTMLButtonElement>('.model-btn').forEach((btn) => {
      const active = btn.dataset.model === activeModel;
      btn.className = `model-btn rounded-xs px-2 py-1 text-[11px] font-semibold transition-colors ${
        active ? 'bg-[#D9482B] text-white' : 'bg-[#24201A] text-[#E6D5B8] hover:bg-[#332C22]'
      }`;
    });

    document.querySelectorAll<HTMLButtonElement>('.cond-btn').forEach((btn) => {
      const active = btn.dataset.cond === activeCondition;
      btn.className = `cond-btn rounded-xs px-2 py-1 text-[11px] font-semibold transition-colors ${
        active ? 'bg-[#D4B483] text-[#15120E]' : 'bg-[#24201A] text-[#E6D5B8] hover:bg-[#332C22]'
      }`;
    });

    document.querySelectorAll<HTMLButtonElement>('.focus-btn').forEach((btn) => {
      const active = btn.dataset.focus === activeFocus;
      btn.className = `focus-btn rounded-xs px-2 py-1 text-[11px] font-semibold transition-colors ${
        active ? 'bg-[#4F8A7B] text-white' : 'bg-[#24201A] text-[#E6D5B8] hover:bg-[#332C22]'
      }`;
    });

    const vt = document.getElementById('view-turntable-btn')!;
    const vl = document.getElementById('view-lineup-btn')!;
    vt.className = `rounded-xs border border-[#D4B483]/35 px-2 py-1 text-[11px] font-semibold ${
      viewMode === 'turntable' ? 'bg-[#3E6FB5] text-white' : 'bg-[#24201A] text-[#E6D5B8]'
    }`;
    vl.className = `rounded-xs border border-[#D4B483]/35 px-2 py-1 text-[11px] font-semibold ${
      viewMode === 'lineup' ? 'bg-[#3E6FB5] text-white' : 'bg-[#24201A] text-[#E6D5B8]'
    }`;

    const spinBtn = document.getElementById('spin-btn')!;
    spinBtn.textContent = `Вращение: ${autoSpin ? 'ВКЛ' : 'ВЫКЛ'}`;
    spinBtn.className = `rounded-xs border border-[#D4B483]/35 px-2 py-1 text-[11px] font-semibold ${
      autoSpin ? 'bg-[#4F8A7B] text-white' : 'bg-[#24201A] text-[#E6D5B8]'
    }`;

    const lightsBtn = document.getElementById('lights-btn')!;
    lightsBtn.textContent = `Фары: ${lightsOn ? 'ВКЛ' : 'ВЫКЛ'}`;
    lightsBtn.className = `rounded-xs border border-[#D4B483]/35 px-2 py-1 text-[11px] font-semibold ${
      lightsOn ? 'bg-[#E08B36] text-[#15120E]' : 'bg-[#24201A] text-[#E6D5B8]'
    }`;
  }

  // Bind UI Listeners
  document.querySelectorAll<HTMLButtonElement>('.model-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeModel = btn.dataset.model as ModelId;
      activeColor = DEFAULT_COLORS[activeModel];
      rebuildStage();
      if (viewMode === 'turntable') applyFocus(activeFocus, true);
    });
  });

  document.querySelectorAll<HTMLButtonElement>('.cond-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeCondition = btn.dataset.cond as ConditionId;
      if (activeCondition === 'shot' && activeGlassImpacts < 3) {
        activeGlassImpacts = 3;
        impactsSlider.value = '3';
        impactsVal.textContent = '3';
      } else if (activeCondition === 'wrecked' && activeGlassImpacts < 2) {
        activeGlassImpacts = 2;
        impactsSlider.value = '2';
        impactsVal.textContent = '2';
      }
      rebuildStage();
    });
  });

  document.querySelectorAll<HTMLButtonElement>('.focus-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const f = btn.dataset.focus as FocusId;
      if (viewMode === 'lineup') {
        viewMode = 'turntable';
        rebuildStage();
      }
      applyFocus(f, false);
    });
  });

  document.querySelectorAll<HTMLButtonElement>('.swatch-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeColor = btn.dataset.color || '#3A6588';
      rebuildStage();
    });
  });

  const wearSlider = document.getElementById('wear-slider') as HTMLInputElement;
  const wearVal = document.getElementById('wear-val')!;
  if (wearSlider) {
    wearSlider.value = String(activeWear);
    wearVal.textContent = activeWear.toFixed(2);
    wearSlider.addEventListener('input', () => {
      activeWear = parseFloat(wearSlider.value);
      wearVal.textContent = activeWear.toFixed(2);
      rebuildStage();
    });
  }

  const dustSlider = document.getElementById('dust-slider') as HTMLInputElement;
  const dustVal = document.getElementById('dust-val')!;
  if (dustSlider) {
    dustSlider.value = String(activeDust);
    dustVal.textContent = activeDust.toFixed(2);
    dustSlider.addEventListener('input', () => {
      activeDust = parseFloat(dustSlider.value);
      dustVal.textContent = activeDust.toFixed(2);
      // Instant uniform update without geometry rebuild!
      for (const v of activeVehicles) {
        setVehicleDustLevel(v, activeDust);
      }
      if (specLineEl && viewMode === 'turntable' && activeVehicles[0]) {
        const v = activeVehicles[0];
        const tris = v.userData?.triangleCount ?? 0;
        const dims = v.userData?.dimensions;
        specLineEl.textContent = `${activeModel.toUpperCase()} · ${activeCondition.toUpperCase()} · HITS ${activeGlassImpacts} · DUST ${activeDust.toFixed(2)} · ${tris.toLocaleString()} tris · ${dims?.length.toFixed(2)}×${dims?.width.toFixed(2)}×${dims?.height.toFixed(2)}m`;
      }
      requestRender();
    });
  }

  const impactsSlider = document.getElementById('impacts-slider') as HTMLInputElement;
  const impactsVal = document.getElementById('impacts-val')!;
  if (impactsSlider) {
    impactsSlider.value = String(activeGlassImpacts);
    impactsVal.textContent = String(activeGlassImpacts);
    impactsSlider.addEventListener('input', () => {
      activeGlassImpacts = parseInt(impactsSlider.value, 10);
      impactsVal.textContent = String(activeGlassImpacts);
      rebuildStage();
    });
  }

  const seedBtn = document.getElementById('seed-btn')!;
  seedBtn?.addEventListener('click', () => {
    activeGlassSeed = ((activeGlassSeed * 37 + 19) % 900) + 100;
    seedBtn.textContent = `Seed: #${activeGlassSeed}`;
    if (activeGlassImpacts === 0) {
      activeGlassImpacts = 2;
      impactsSlider.value = '2';
      impactsVal.textContent = '2';
    }
    rebuildStage();
  });

  document.getElementById('view-turntable-btn')?.addEventListener('click', () => {
    viewMode = 'turntable';
    rebuildStage();
    applyFocus('overview', true);
  });

  document.getElementById('view-lineup-btn')?.addEventListener('click', () => {
    viewMode = 'lineup';
    autoSpin = false;
    rebuildStage();
    applyFocus('overview', true);
  });

  document.getElementById('spin-btn')?.addEventListener('click', () => {
    autoSpin = !autoSpin;
    syncUiButtons();
    if (autoSpin) scheduleLoop();
    else requestRender();
  });

  document.getElementById('lights-btn')?.addEventListener('click', () => {
    lightsOn = !lightsOn;
    for (const v of activeVehicles) {
      v.userData?.setLights?.(lightsOn);
    }
    syncUiButtons();
    requestRender();
  });

  const dockEl = document.getElementById('control-dock')!;
  const toggleDockBtn = document.getElementById('toggle-dock-btn')!;
  const toggleDock = () => {
    dockCollapsed = !dockCollapsed;
    dockEl.style.display = dockCollapsed ? 'none' : 'block';
    toggleDockBtn.textContent = dockCollapsed ? '▴ Show Controls [H]' : '▾ Hide Controls [H]';
    toggleDockBtn.setAttribute('aria-expanded', String(!dockCollapsed));
  };
  toggleDockBtn.addEventListener('click', toggleDock);
  window.addEventListener('keydown', (e) => {
    if (e.code === 'KeyH') toggleDock();
  });

  // Cancel scripted camera transition immediately if user grabs OrbitControls
  controls.addEventListener('start', () => {
    camTransition = false;
  });

  // Render pipeline with Software-WebGL afterDraw pacing
  let renderBusy = false;
  let renderDirty = false;
  let frameId = 0;
  let lastTs = performance.now();

  function afterDraw(cb: () => void) {
    const gl = renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        frameId = window.setTimeout(cb, 80);
      }
    };
    frameId = window.setTimeout(poll, 5);
  }

  function requestRender() {
    if (renderBusy) {
      renderDirty = true;
      return;
    }
    renderBusy = true;
    frameId = requestAnimationFrame(() => {
      renderDirty = false;
      controls.update();
      renderer.render(scene, camera);
      const done = () => {
        renderBusy = false;
        if (renderDirty) requestRender();
      };
      if (isSoftwareGl) afterDraw(done);
      else done();
    });
  }

  function scheduleTransitionLoop() {
    if (!camTransition) return;
    const now = performance.now();
    const dt = Math.min((now - lastTs) / 1000, 0.05) || 0.016;
    lastTs = now;

    camera.position.x = THREE.MathUtils.damp(camera.position.x, desiredCamPos.x, 8, dt);
    camera.position.y = THREE.MathUtils.damp(camera.position.y, desiredCamPos.y, 8, dt);
    camera.position.z = THREE.MathUtils.damp(camera.position.z, desiredCamPos.z, 8, dt);

    controls.target.x = THREE.MathUtils.damp(controls.target.x, desiredTarget.x, 8, dt);
    controls.target.y = THREE.MathUtils.damp(controls.target.y, desiredTarget.y, 8, dt);
    controls.target.z = THREE.MathUtils.damp(controls.target.z, desiredTarget.z, 8, dt);

    controls.update();
    renderer.render(scene, camera);

    if (
      camera.position.distanceTo(desiredCamPos) < 0.015 &&
      controls.target.distanceTo(desiredTarget) < 0.015
    ) {
      camera.position.copy(desiredCamPos);
      controls.target.copy(desiredTarget);
      controls.update();
      camTransition = false;
      requestRender();
      return;
    }

    frameId = requestAnimationFrame(scheduleTransitionLoop);
  }

  function scheduleLoop() {
    if (!autoSpin || viewMode !== 'turntable') return;
    const now = performance.now();
    const dt = Math.min((now - lastTs) / 1000, 0.05);
    lastTs = now;
    turntableGroup.rotation.y += dt * 0.35;
    controls.update();
    renderer.render(scene, camera);
    if (isSoftwareGl) {
      afterDraw(scheduleLoop);
    } else {
      frameId = requestAnimationFrame(scheduleLoop);
    }
  }

  controls.addEventListener('change', () => {
    if (!autoSpin || viewMode !== 'turntable') {
      if (!camTransition) requestRender();
    }
  });

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    requestRender();
  });

  rebuildStage();
  applyFocus(activeFocus, true);
  if (autoSpin && viewMode === 'turntable') {
    if (isSoftwareGl) {
      renderer.render(scene, camera);
      afterDraw(scheduleLoop);
    } else {
      scheduleLoop();
    }
  } else {
    renderer.render(scene, camera);
  }
  void frameId;
}

initShowroom();
