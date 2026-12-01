import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import {
  ASSET_LIST,
  type AssetId,
  createInitialMinigunState,
  createInitialRpgState,
  damp,
  getAssetMeta,
  MINIGUN_MAX_SPIN,
  type MinigunFireState,
  type RpgFireState,
  stepMinigunFireState,
  stepRpgFireState,
  triggerRpgFire,
} from './kinematics';
import { createProceduralTextures, type ProceduralTextures } from './textures';
import { createArsenalMaterials, type ArsenalMaterials } from './materials';
import { ArmoryAudio } from './audio';
import { createRpgModel, type ExplodePart, type RpgModelRig } from './models/createRpgModel';
import { createMinigunModel, type MinigunModelRig } from './models/createMinigunModel';
import { createMedkitModel } from './models/createMedkitModel';
import { createLargeMedkitModel } from './models/createLargeMedkitModel';
import { createJerrycanModel } from './models/createJerrycanModel';

export interface SceneCallbacks {
  onSelectAsset?: (id: AssetId) => void;
  onAnimationStateChange?: (state: {
    rpgPhase: RpgFireState['phase'];
    minigunSpinning: boolean;
    minigunFiring: boolean;
  }) => void;
  onWebglLost?: (lost: boolean) => void;
}

interface SmokeParticle {
  sprite: THREE.Sprite;
  velocity: THREE.Vector3;
  age: number;
  maxAge: number;
  startScale: number;
  endScale: number;
  active: boolean;
}

interface ShellParticle {
  mesh: THREE.Mesh;
  velocity: THREE.Vector3;
  angularVel: THREE.Vector3;
  age: number;
  maxAge: number;
  active: boolean;
}

interface TracerParticle {
  mesh: THREE.Mesh;
  velocity: THREE.Vector3;
  age: number;
  maxAge: number;
  active: boolean;
}

// Pre-allocated scratch math objects (zero GC inside render loop)
const _vecA = new THREE.Vector3();
const _vecB = new THREE.Vector3();
const _quatA = new THREE.Quaternion();
const _pointerNdc = new THREE.Vector2();

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class ArsenalScene {
  private container: HTMLElement;
  private callbacks: SceneCallbacks;
  private isSoftwareGl: boolean;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private textures: ProceduralTextures;
  private materials: ArsenalMaterials;
  public audio: ArmoryAudio;

  private rpgRig: RpgModelRig;
  private minigunRig: MinigunModelRig;
  private explodeGroups: ExplodePart[] = [];
  private clickableRoots: Array<{ id: AssetId; root: THREE.Object3D }> = [];
  private raycaster = new THREE.Raycaster();

  private rpgState: RpgFireState = createInitialRpgState();
  private minigunState: MinigunFireState = createInitialMinigunState();
  private minigunTriggerHeld = false;

  // Dynamic lights for weapon firing
  private rpgFlashLight: THREE.PointLight;
  private minigunFlashLight: THREE.PointLight;

  // Particle pools
  private smokePool: SmokeParticle[] = [];
  private shellPool: ShellParticle[] = [];
  private tracerPool: TracerParticle[] = [];
  private smokeAccum = 0;

  // Interactive parameters
  private selectedAsset: AssetId = 'all';
  private targetCameraPos = new THREE.Vector3();
  private targetControlsTarget = new THREE.Vector3();
  private isCameraTransitioning = false;
  private explodeTarget = 0;
  private explodeCurrent = 0;
  private autoRotate = false;

  // Pacing & lifecycle
  private frameId = 0;
  private isRunningLoop = false;
  private renderBusy = false;
  private renderDirty = false;
  private lastTimestamp = 0;
  private disposed = false;

  private lastReportedRpgPhase: RpgFireState['phase'] = 'idle';
  private lastReportedMinigunSpin = false;
  private lastReportedMinigunFire = false;

  private pointerDownPos = { x: 0, y: 0 };

  constructor(container: HTMLElement, callbacks: SceneCallbacks = {}) {
    this.container = container;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareWebGL();
    this.audio = new ArmoryAudio();

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 240);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2),
    );
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    // Scene & Fog
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x11151c);
    this.scene.fog = new THREE.FogExp2(0x11151c, 0.048);

    // Studio IBL Environment (mandatory on every device)
    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmremGenerator.fromScene(
      new RoomEnvironment(),
      0.04,
    ).texture;
    pmremGenerator.dispose();

    // Camera
    this.camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 80);
    const initialMeta = getAssetMeta('all');
    this.applyCameraPreset(initialMeta.cameraPos, initialMeta.cameraTarget, true);

    // Controls
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(...initialMeta.cameraTarget);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.07;
    this.controls.minDistance = 0.75;
    this.controls.maxDistance = 12;
    this.controls.maxPolarAngle = Math.PI * 0.485;
    this.controls.minPolarAngle = 0.15;
    this.controls.update();

    this.controls.addEventListener('start', this.handleControlsStart);
    this.controls.addEventListener('change', this.handleControlsChange);

    // Assets & Materials
    this.textures = createProceduralTextures(
      this.renderer.capabilities.getMaxAnisotropy(),
    );
    this.materials = createArsenalMaterials(this.textures);

    // Lighting & Floor
    this.setupLighting();
    this.setupEnvironmentFloor();

    // Dynamic Weapon Muzzle Lights
    this.rpgFlashLight = new THREE.PointLight(0xff8c2b, 0, 5.5, 2);
    this.scene.add(this.rpgFlashLight);
    this.minigunFlashLight = new THREE.PointLight(0xffb84d, 0, 4.5, 2);
    this.scene.add(this.minigunFlashLight);

    // Build all 5 models
    this.rpgRig = createRpgModel(this.materials);
    this.minigunRig = createMinigunModel(this.materials);
    const medkitRig = createMedkitModel(this.materials);
    const largeMedkitRig = createLargeMedkitModel(this.materials);
    const jerrycanRig = createJerrycanModel(this.materials);

    const modelEntries: Array<{
      id: AssetId;
      rig: { root: THREE.Group; explodeParts: ExplodePart[] };
      shadowScale: [number, number];
    }> = [
      { id: 'rpg', rig: this.rpgRig, shadowScale: [1.55, 0.75] },
      { id: 'minigun', rig: this.minigunRig, shadowScale: [1.85, 0.72] },
      { id: 'medkit', rig: medkitRig, shadowScale: [0.82, 0.65] },
      { id: 'largeMedkit', rig: largeMedkitRig, shadowScale: [1.3, 0.95] },
      { id: 'jerrycan', rig: jerrycanRig, shadowScale: [0.75, 0.52] },
    ];

    const shadowMat = new THREE.MeshBasicMaterial({
      map: this.textures.radialShadow,
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
    });
    const padPlaneGeo = new THREE.PlaneGeometry(1, 1);

    for (const entry of modelEntries) {
      const meta = getAssetMeta(entry.id);
      entry.rig.root.position.set(...meta.worldPos);
      entry.rig.root.rotation.y = meta.worldRotY;
      this.scene.add(entry.rig.root);

      this.explodeGroups.push(...entry.rig.explodeParts);
      this.clickableRoots.push({ id: entry.id, root: entry.rig.root });

      // Grounded radial contact shadow beneath every model
      const shadowDisc = new THREE.Mesh(padPlaneGeo, shadowMat);
      shadowDisc.rotation.x = -Math.PI / 2;
      shadowDisc.rotation.z = meta.worldRotY;
      shadowDisc.position.set(meta.worldPos[0], 0.008, meta.worldPos[2]);
      shadowDisc.scale.set(entry.shadowScale[0], entry.shadowScale[1], 1);
      this.scene.add(shadowDisc);
    }

    // Particle pools
    this.initParticlePools();

    // Pre-warm shaders on GPU
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Listeners
    window.addEventListener('resize', this.handleResize);
    this.renderer.domElement.addEventListener('pointerdown', this.handlePointerDown);
    this.renderer.domElement.addEventListener('pointerup', this.handlePointerUp);
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.addEventListener(
      'webglcontextrestored',
      this.handleContextRestored,
    );

    // Initial render
    this.requestRender();
  }

  private setupLighting(): void {
    // Cool ambient hemisphere fill
    const hemi = new THREE.HemisphereLight(0x8bb4e8, 0x1d232c, 0.85);
    this.scene.add(hemi);

    // Warm key directional light
    const keyLight = new THREE.DirectionalLight(0xfff1dc, 2.2);
    keyLight.position.set(4.5, 7.5, 4.8);
    if (!this.isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.width = 1024;
      keyLight.shadow.mapSize.height = 1024;
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 22;
      const d = 4.8;
      keyLight.shadow.camera.left = -d;
      keyLight.shadow.camera.right = d;
      keyLight.shadow.camera.top = d;
      keyLight.shadow.camera.bottom = -d;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    this.scene.add(keyLight);

    // Cool rim backlight for metallic silhouette separation
    const rimLight = new THREE.DirectionalLight(0x9ec5ff, 1.35);
    rimLight.position.set(-4.5, 4.2, -5.5);
    this.scene.add(rimLight);

    // Subtle softboxes on GPU
    if (!this.isSoftwareGl) {
      RectAreaLightUniformsLib.init();
      const topSoftbox = new THREE.RectAreaLight(0xfff6eb, 2.4, 6, 3);
      topSoftbox.position.set(0, 4.6, 1.2);
      topSoftbox.lookAt(0, 0.4, 0.3);
      this.scene.add(topSoftbox);
    }
  }

  private setupEnvironmentFloor(): void {
    const floorGeo = new THREE.CircleGeometry(28, 64);
    floorGeo.rotateX(-Math.PI / 2);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.textures.floorAlbedo,
      roughnessMap: this.textures.floorRoughness,
      roughness: 0.86,
      metalness: 0.14,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.receiveShadow = true;
    floor.position.y = 0;
    this.scene.add(floor);

    // Subtle circular inspection perimeter ring
    const ringGeo = new THREE.RingGeometry(3.45, 3.5, 80);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x3b4758,
      transparent: true,
      opacity: 0.45,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.set(-0.05, 0.004, 0.25);
    this.scene.add(ring);
  }

  private initParticlePools(): void {
    // Smoke pool (24 sprites)
    for (let i = 0; i < 24; i++) {
      const mat = new THREE.SpriteMaterial({
        map: this.textures.smokePuff,
        color: 0xd1d5db,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.visible = false;
      this.scene.add(sprite);
      this.smokePool.push({
        sprite,
        velocity: new THREE.Vector3(),
        age: 0,
        maxAge: 1,
        startScale: 0.2,
        endScale: 0.9,
        active: false,
      });
    }

    // Ejected brass shell casings pool (36 shells)
    const shellGeo = new THREE.CylinderGeometry(0.008, 0.008, 0.042, 8);
    for (let i = 0; i < 36; i++) {
      const mesh = new THREE.Mesh(shellGeo, this.materials.brass);
      mesh.visible = false;
      this.scene.add(mesh);
      this.shellPool.push({
        mesh,
        velocity: new THREE.Vector3(),
        angularVel: new THREE.Vector3(),
        age: 0,
        maxAge: 1.3,
        active: false,
      });
    }

    // Glowing tracer bolts pool (20 tracers)
    const tracerGeo = new THREE.CylinderGeometry(0.015, 0.015, 0.85, 6);
    tracerGeo.rotateZ(Math.PI / 2);
    for (let i = 0; i < 20; i++) {
      const mesh = new THREE.Mesh(tracerGeo, this.materials.tracerBolt);
      mesh.visible = false;
      this.scene.add(mesh);
      this.tracerPool.push({
        mesh,
        velocity: new THREE.Vector3(),
        age: 0,
        maxAge: 0.45,
        active: false,
      });
    }
  }

  private spawnSmoke(
    pos: THREE.Vector3,
    vel: THREE.Vector3,
    startScale: number,
    endScale: number,
    maxAge: number,
    tintHex = 0xd1d5db,
  ): void {
    const p = this.smokePool.find((item) => !item.active) ?? this.smokePool[0];
    p.active = true;
    p.age = 0;
    p.maxAge = maxAge;
    p.startScale = startScale;
    p.endScale = endScale;
    p.velocity.copy(vel);
    p.sprite.position.copy(pos);
    p.sprite.scale.setScalar(startScale);
    p.sprite.material.color.setHex(tintHex);
    p.sprite.material.opacity = 0.65;
    p.sprite.visible = true;
  }

  private spawnBrassShell(): void {
    const p = this.shellPool.find((item) => !item.active) ?? this.shellPool[0];
    this.minigunRig.ejectionAnchor.getWorldPosition(_vecA);
    this.minigunRig.root.getWorldQuaternion(_quatA);

    p.active = true;
    p.age = 0;
    p.maxAge = 0.95;
    p.mesh.position.copy(_vecA);
    p.mesh.scale.setScalar(1);
    p.mesh.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
    // Clean arc sideways (-Z), slightly up (+Y) and backward (-X) from ejection port
    _vecB
      .set(
        -(0.35 + Math.random() * 0.4),
        1.45 + Math.random() * 0.45,
        -(1.15 + Math.random() * 0.45),
      )
      .applyQuaternion(_quatA);
    p.velocity.copy(_vecB);
    p.angularVel.set(
      (Math.random() - 0.5) * 16,
      (Math.random() - 0.5) * 16,
      (Math.random() - 0.5) * 16,
    );
    p.mesh.visible = true;
  }

  private spawnTracer(): void {
    const p = this.tracerPool.find((item) => !item.active) ?? this.tracerPool[0];
    this.minigunRig.muzzleAnchor.getWorldPosition(_vecA);
    this.minigunRig.root.getWorldQuaternion(_quatA);

    p.active = true;
    p.age = 0;
    p.maxAge = 0.5;

    // Emit from upper barrel cluster area with slight spread
    _vecB.set(0.35, 0.05 + (Math.random() - 0.5) * 0.05, (Math.random() - 0.5) * 0.05);
    _vecB.applyQuaternion(_quatA);
    p.mesh.position.copy(_vecA).add(_vecB);
    p.mesh.quaternion.copy(_quatA);

    _vecB
      .set(16, (Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 0.6)
      .applyQuaternion(_quatA);
    p.velocity.copy(_vecB);
    p.mesh.visible = true;
  }

  // ============================================================================
  // Public Controls API
  // ============================================================================

  private applyCameraPreset(
    pos: [number, number, number],
    target: [number, number, number],
    immediate = false,
  ): void {
    const aspect = this.camera.aspect || 1;
    // On portrait/narrow screens, pull back smoothly along the view ray so wide lineups fit horizontally
    const pullFactor =
      aspect < 0.95 ? Math.min(2.15, 0.95 / Math.pow(aspect, 0.85)) : 1;

    _vecA.set(...target);
    _vecB.set(...pos).sub(_vecA).multiplyScalar(pullFactor).add(_vecA);

    this.targetControlsTarget.copy(_vecA);
    this.targetCameraPos.copy(_vecB);
    if (immediate) {
      this.camera.position.copy(_vecB);
    }
  }

  public selectAsset(id: AssetId, playAudio = true): void {
    this.selectedAsset = id;
    const meta = getAssetMeta(id);
    this.applyCameraPreset(meta.cameraPos, meta.cameraTarget, false);
    this.isCameraTransitioning = true;
    if (playAudio) {
      this.audio.playUiSelect();
    }
    this.ensureLoopRunning();
  }

  public fireRpg(): void {
    if (this.rpgState.phase !== 'idle') return;
    this.rpgState = triggerRpgFire(this.rpgState);
    this.audio.playRpgLaunch();

    // Spawn immediate backblast puff at rear Venturi
    this.rpgRig.rearAnchor.getWorldPosition(_vecA);
    this.rpgRig.root.getWorldQuaternion(_quatA);
    for (let i = 0; i < 4; i++) {
      _vecB
        .set(-(2.8 + i * 0.8), (Math.random() - 0.5) * 0.8, (Math.random() - 0.5) * 0.8)
        .applyQuaternion(_quatA);
      this.spawnSmoke(_vecA, _vecB, 0.22, 1.15, 0.75, 0xe5e7eb);
    }

    this.ensureLoopRunning();
  }

  public setMinigunFiring(held: boolean): void {
    this.minigunTriggerHeld = held;
    if (held) {
      this.ensureLoopRunning();
    }
  }

  public setExplode(amount: number): void {
    this.explodeTarget = THREE.MathUtils.clamp(amount, 0, 1);
    this.ensureLoopRunning();
  }

  public setAutoRotate(enabled: boolean): void {
    this.autoRotate = enabled;
    this.controls.autoRotate = enabled && !this.isSoftwareGl;
    this.controls.autoRotateSpeed = 1.1;
    if (enabled) {
      this.ensureLoopRunning();
    }
  }

  public getDebugState(): {
    selectedAsset: AssetId;
    rpgPhase: RpgFireState['phase'];
    minigunSpin: number;
    explode: number;
    isSoftwareGl: boolean;
  } {
    return {
      selectedAsset: this.selectedAsset,
      rpgPhase: this.rpgState.phase,
      minigunSpin: Number(this.minigunState.spinSpeed.toFixed(2)),
      explode: Number(this.explodeCurrent.toFixed(2)),
      isSoftwareGl: this.isSoftwareGl,
    };
  }

  // ============================================================================
  // Render Loop & Software WebGL Pacing
  // ============================================================================

  private handleControlsStart = (): void => {
    // User manual camera orbit cancels scripted camera glide immediately
    this.isCameraTransitioning = false;
  };

  private handleControlsChange = (): void => {
    if (!this.isRunningLoop) {
      this.requestRender();
    }
  };

  private handleResize = (): void => {
    if (this.disposed) return;
    const width = Math.max(this.container.clientWidth, 320);
    const height = Math.max(this.container.clientHeight, 240);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    const meta = getAssetMeta(this.selectedAsset);
    this.applyCameraPreset(meta.cameraPos, meta.cameraTarget, true);
    this.controls.target.copy(this.targetControlsTarget);
    this.requestRender();
  };

  private handlePointerDown = (e: PointerEvent): void => {
    this.pointerDownPos = { x: e.clientX, y: e.clientY };
  };

  private handlePointerUp = (e: PointerEvent): void => {
    const dx = e.clientX - this.pointerDownPos.x;
    const dy = e.clientY - this.pointerDownPos.y;
    if (dx * dx + dy * dy > 36) return; // Ignore orbit drags

    const rect = this.renderer.domElement.getBoundingClientRect();
    _pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    _pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(_pointerNdc, this.camera);
    const hits = this.raycaster.intersectObjects(
      this.clickableRoots.map((c) => c.root),
      true,
    );
    if (hits.length > 0) {
      let node: THREE.Object3D | null = hits[0].object;
      while (node && !node.name.startsWith('model_')) {
        node = node.parent;
      }
      if (node) {
        const hitId = node.name.replace('model_', '') as AssetId;
        if (ASSET_LIST.some((a) => a.id === hitId)) {
          this.selectAsset(hitId, true);
          this.callbacks.onSelectAsset?.(hitId);
        }
      }
    }
  };

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    this.stopLoop();
    this.callbacks.onWebglLost?.(true);
  };

  private handleContextRestored = (): void => {
    this.callbacks.onWebglLost?.(false);
    this.requestRender();
  };

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(cb, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } else {
      this.frameId = window.setTimeout(cb, 80);
    }
  }

  private requestRender(): void {
    if (this.disposed) return;
    if (this.renderBusy) {
      this.renderDirty = true;
      return;
    }
    this.renderBusy = true;
    this.frameId = requestAnimationFrame(() => {
      if (this.disposed) return;
      this.renderDirty = false;
      this.controls.update();
      this.renderer.render(this.scene, this.camera);
      const done = () => {
        this.renderBusy = false;
        if (this.renderDirty && !this.isRunningLoop) {
          this.requestRender();
        }
      };
      if (this.isSoftwareGl) {
        this.afterDraw(done);
      } else {
        done();
      }
    });
  }

  private ensureLoopRunning(): void {
    if (this.isRunningLoop || this.disposed) return;
    this.isRunningLoop = true;
    this.lastTimestamp = performance.now();
    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  private stopLoop(): void {
    this.isRunningLoop = false;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
  }

  private tick = (): void => {
    if (this.disposed) return;

    const now = performance.now();
    const rawDt = (now - this.lastTimestamp) / 1000;
    this.lastTimestamp = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.08);

    let needsMoreFrames = false;

    // 1. Camera preset smooth glide
    if (this.isCameraTransitioning) {
      this.camera.position.x = damp(this.camera.position.x, this.targetCameraPos.x, 6.5, dt);
      this.camera.position.y = damp(this.camera.position.y, this.targetCameraPos.y, 6.5, dt);
      this.camera.position.z = damp(this.camera.position.z, this.targetCameraPos.z, 6.5, dt);

      this.controls.target.x = damp(this.controls.target.x, this.targetControlsTarget.x, 7.5, dt);
      this.controls.target.y = damp(this.controls.target.y, this.targetControlsTarget.y, 7.5, dt);
      this.controls.target.z = damp(this.controls.target.z, this.targetControlsTarget.z, 7.5, dt);

      const posDist = this.camera.position.distanceTo(this.targetCameraPos);
      const tgtDist = this.controls.target.distanceTo(this.targetControlsTarget);
      if (posDist < 0.008 && tgtDist < 0.008) {
        this.camera.position.copy(this.targetCameraPos);
        this.controls.target.copy(this.targetControlsTarget);
        this.isCameraTransitioning = false;
      } else {
        needsMoreFrames = true;
      }
    }

    if (this.autoRotate) {
      if (this.isSoftwareGl) {
        // Gentle orbital rotation when software GL has OrbitControls.autoRotate disabled
        _vecA.copy(this.camera.position).sub(this.controls.target);
        _vecA.applyAxisAngle(THREE.Object3D.DEFAULT_UP, dt * 0.25);
        this.camera.position.copy(this.controls.target).add(_vecA);
      }
      needsMoreFrames = true;
    }

    // 2. Exploded view damping
    if (Math.abs(this.explodeCurrent - this.explodeTarget) > 0.002) {
      this.explodeCurrent = damp(this.explodeCurrent, this.explodeTarget, 9, dt);
      needsMoreFrames = true;
    } else {
      this.explodeCurrent = this.explodeTarget;
    }

    if (this.explodeCurrent > 0 || Math.abs(this.explodeCurrent - this.explodeTarget) <= 0.002) {
      for (const part of this.explodeGroups) {
        part.object.position
          .copy(part.basePos)
          .addScaledVector(part.offset, this.explodeCurrent);
      }
    }

    // 3. Step RPG Animation
    this.rpgState = stepRpgFireState(this.rpgState, dt);
    this.applyRpgVisuals(dt);
    if (
      this.rpgState.phase !== 'idle' ||
      Math.abs(this.rpgState.recoilOffset) > 0.002
    ) {
      needsMoreFrames = true;
    }

    // 4. Step Minigun Animation
    this.minigunState = stepMinigunFireState(
      this.minigunState,
      this.minigunTriggerHeld,
      dt,
    );
    this.applyMinigunVisuals();
    if (
      this.minigunTriggerHeld ||
      this.minigunState.spinSpeed > 0.05 ||
      this.minigunState.barrelHeat > 0.01 ||
      this.minigunState.muzzleFlash > 0.01
    ) {
      needsMoreFrames = true;
    }

    // 5. Update Particle Pools
    if (this.updateParticles(dt)) {
      needsMoreFrames = true;
    }

    // Notify React UI only when discrete states change (never 60Hz setState)
    const minigunSpinning = this.minigunState.spinSpeed > 0.5;
    const minigunFiring = this.minigunState.muzzleFlash > 0.05;
    if (
      this.rpgState.phase !== this.lastReportedRpgPhase ||
      minigunSpinning !== this.lastReportedMinigunSpin ||
      minigunFiring !== this.lastReportedMinigunFire
    ) {
      this.lastReportedRpgPhase = this.rpgState.phase;
      this.lastReportedMinigunSpin = minigunSpinning;
      this.lastReportedMinigunFire = minigunFiring;
      this.callbacks.onAnimationStateChange?.({
        rpgPhase: this.rpgState.phase,
        minigunSpinning,
        minigunFiring,
      });
    }

    this.controls.update();
    this.renderer.render(this.scene, this.camera);

    if (needsMoreFrames) {
      if (this.isSoftwareGl) {
        this.afterDraw(this.tick);
      } else {
        this.frameId = requestAnimationFrame(this.tick);
      }
    } else {
      this.isRunningLoop = false;
    }
  };

  private applyRpgVisuals(dt: number): void {
    const s = this.rpgState;
    const warheadPart = this.explodeGroups.find(
      (p) => p.object === this.rpgRig.warheadGroup,
    );
    const baseWarheadX = warheadPart
      ? warheadPart.basePos.x + warheadPart.offset.x * this.explodeCurrent
      : 0.56;

    // Recoil on launcher body (preserving 0.11 rad upward launch pitch)
    this.rpgRig.recoilGroup.position.x = s.recoilOffset;
    this.rpgRig.recoilGroup.rotation.z = 0.11 + s.recoilPitch;

    if (s.phase === 'firing') {
      this.rpgRig.warheadGroup.visible = true;
      this.rpgRig.warheadGroup.position.x = baseWarheadX + s.rocketDistance;
      this.rpgRig.exhaustFlame.visible = true;
      const flicker = 0.85 + Math.random() * 0.35;
      this.rpgRig.exhaustFlame.scale.set(flicker * 1.15, flicker, flicker);
      this.materials.rocketFlame.opacity = Math.min(1, s.exhaustIntensity * 1.2);

      // Backblast flash cone at rear venturi
      this.rpgRig.backblastGroup.visible = s.backblastIntensity > 0.05;
      this.rpgRig.backblastGroup.scale.setScalar(0.8 + (1 - s.backblastIntensity) * 0.6);

      // Dynamic flash light
      this.rpgRig.warheadGroup.getWorldPosition(_vecA);
      this.rpgFlashLight.position.copy(_vecA);
      this.rpgFlashLight.intensity = 6 * s.exhaustIntensity;

      // Rocket smoke trail
      this.smokeAccum += dt;
      if (this.smokeAccum > 0.025 && s.rocketDistance < 14) {
        this.smokeAccum = 0;
        this.rpgRig.exhaustFlame.getWorldPosition(_vecA);
        _vecB.set((Math.random() - 0.5) * 0.5, 0.3 + Math.random() * 0.4, (Math.random() - 0.5) * 0.5);
        this.spawnSmoke(_vecA, _vecB, 0.18, 0.95, 0.85, 0xd8dce3);
      }
    } else if (s.phase === 'reloading') {
      this.rpgRig.exhaustFlame.visible = false;
      this.rpgRig.backblastGroup.visible = false;
      this.rpgFlashLight.intensity = 0;
      this.rpgRig.warheadGroup.visible = true;
      // Slide fresh warhead smoothly into the muzzle from the front
      const slideBack = (1 - s.reloadProgress) * 0.55;
      this.rpgRig.warheadGroup.position.x = baseWarheadX + slideBack;
    } else {
      this.rpgRig.exhaustFlame.visible = false;
      this.rpgRig.backblastGroup.visible = false;
      this.rpgFlashLight.intensity = 0;
      this.rpgRig.warheadGroup.visible = true;
      this.rpgRig.warheadGroup.position.x = baseWarheadX;
    }
  }

  private applyMinigunVisuals(): void {
    const m = this.minigunState;

    // Spin 6-barrel cluster
    this.minigunRig.barrelCluster.rotation.x = m.barrelAngle;

    // Recoil & pitch vibration on legless handheld weapon body (base Y = 0.36)
    this.minigunRig.weaponBodyGroup.position.x = m.recoilJitterX;
    this.minigunRig.weaponBodyGroup.position.y = 0.36 + m.recoilJitterY;
    this.minigunRig.weaponBodyGroup.rotation.z = m.recoilPitch;

    // Barrel thermal glow (orange-red at high sustained fire)
    this.materials.minigunBarrels.emissiveIntensity = m.barrelHeat * 1.45;

    // Audio motor hum
    this.audio.updateMinigunMotor(m.spinSpeed / MINIGUN_MAX_SPIN);

    // Dynamic flickering muzzle flash star & point light
    if (m.muzzleFlash > 0.02) {
      this.minigunRig.muzzleFlashGroup.visible = true;
      this.minigunRig.muzzleFlashGroup.rotation.x =
        m.barrelAngle * 3.7 + Math.random() * 0.9;
      const sx = 0.65 + Math.random() * 0.75 * m.muzzleFlash;
      const syz = 0.65 + Math.random() * 0.55 * m.muzzleFlash;
      this.minigunRig.muzzleFlashGroup.scale.set(sx, syz, syz);
      this.materials.muzzleFlash.opacity = Math.min(0.92, m.muzzleFlash);

      this.minigunRig.muzzleAnchor.getWorldPosition(_vecA);
      this.minigunFlashLight.position.copy(_vecA);
      this.minigunFlashLight.intensity = 5.5 * m.muzzleFlash;
    } else {
      this.minigunRig.muzzleFlashGroup.visible = false;
      this.minigunFlashLight.intensity = 0;
    }

    // Spawn tracer bolts, ejected brass shells, and muzzle smoke per fired round
    const count = Math.min(m.roundsFiredInStep, 2);
    for (let i = 0; i < count; i++) {
      this.spawnTracer();
      this.spawnBrassShell();
      this.audio.playMinigunShot();
      if (Math.random() < 0.4) {
        this.minigunRig.muzzleAnchor.getWorldPosition(_vecA);
        this.minigunRig.root.getWorldQuaternion(_quatA);
        _vecB.set(2.2, 0.3 + Math.random() * 0.35, (Math.random() - 0.5) * 0.45).applyQuaternion(_quatA);
        this.spawnSmoke(_vecA, _vecB, 0.14, 0.55, 0.5, 0xcbd5e1);
      }
    }
  }

  private updateParticles(dt: number): boolean {
    let anyActive = false;

    for (const p of this.smokePool) {
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.maxAge) {
        p.active = false;
        p.sprite.visible = false;
        continue;
      }
      anyActive = true;
      const t = p.age / p.maxAge;
      p.sprite.position.addScaledVector(p.velocity, dt);
      p.velocity.multiplyScalar(Math.max(0, 1 - dt * 1.8));
      const scale = p.startScale + (p.endScale - p.startScale) * t;
      p.sprite.scale.setScalar(scale);
      p.sprite.material.opacity = (1 - t) * 0.55;
    }

    for (const s of this.shellPool) {
      if (!s.active) continue;
      s.age += dt;
      if (s.age >= s.maxAge) {
        s.active = false;
        s.mesh.visible = false;
        continue;
      }
      anyActive = true;
      s.velocity.y -= 9.8 * dt;
      s.mesh.position.addScaledVector(s.velocity, dt);
      s.mesh.rotation.x += s.angularVel.x * dt;
      s.mesh.rotation.y += s.angularVel.y * dt;
      s.mesh.rotation.z += s.angularVel.z * dt;
      // Settle cleanly on the floor at y = 0.012 with subtle damped roll
      if (s.mesh.position.y < 0.012) {
        s.mesh.position.y = 0.012;
        if (Math.abs(s.velocity.y) > 0.6) {
          s.velocity.y = Math.abs(s.velocity.y) * 0.25;
        } else {
          s.velocity.y = 0;
          s.angularVel.multiplyScalar(0.5);
          s.mesh.rotation.x = Math.PI / 2;
        }
        s.velocity.x *= 0.65;
        s.velocity.z *= 0.65;
      }
      // Smooth shrink-out at end of life so shells don't pop away
      const lifeRemaining = 1 - s.age / s.maxAge;
      if (lifeRemaining < 0.25) {
        s.mesh.scale.setScalar(Math.max(0.01, lifeRemaining / 0.25));
      }
    }

    for (const tr of this.tracerPool) {
      if (!tr.active) continue;
      tr.age += dt;
      if (tr.age >= tr.maxAge) {
        tr.active = false;
        tr.mesh.visible = false;
        continue;
      }
      anyActive = true;
      tr.mesh.position.addScaledVector(tr.velocity, dt);
    }

    return anyActive;
  }

  public dispose(): void {
    this.disposed = true;
    this.stopLoop();
    window.removeEventListener('resize', this.handleResize);
    this.controls.removeEventListener('start', this.handleControlsStart);
    this.controls.removeEventListener('change', this.handleControlsChange);
    this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    this.renderer.domElement.removeEventListener('pointerup', this.handlePointerUp);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.removeEventListener(
      'webglcontextrestored',
      this.handleContextRestored,
    );

    this.controls.dispose();
    this.audio.dispose();
    this.textures.dispose();
    this.materials.dispose();

    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry?.dispose();
      }
    });

    if (this.scene.environment) {
      this.scene.environment.dispose();
    }

    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
