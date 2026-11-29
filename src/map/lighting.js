import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { PALETTE } from './layout';
import { getQualityPreset } from '../core/quality.js';

/**
 * High-Contrast Outdoor Desert Lighting, PMREM IBL & Sky Dome (src/map/lighting.js)
 *
 * Key visual calibration:
 * - Zero near-camera pale haze: linear far-horizon Fog('#DFC18F', 68, 250) leaves mid/near architecture crisp
 * - High sun-to-fill contrast ratio: sunLight (2.95) vs subdued hemi (0.45) + ambient (0.08) + IBL (0.42)
 *   creates deep shadowed stone window reveals, crisp sill overhangs, and warm sunlit sandstone highlights
 */
export function setupLighting(scene, renderer, options = {}) {
  const { quality = 'high', isSoftwareGl = false } = options;
  const disposables = [];

  // 1. Studio / Sky IBL Environment Map via RoomEnvironment + PMREMGenerator (controlled intensity so recesses stay dark!)
  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  const envScene = new RoomEnvironment();
  const envTarget = pmremGenerator.fromScene(envScene, 0.04);
  scene.environment = envTarget.texture;
  scene.environmentIntensity = 0.42;
  envScene.dispose();
  pmremGenerator.dispose();
  disposables.push(envTarget);

  // 2. Far-Horizon Desert Linear Fog (only fades distant skyline > 68m; zero pale foreground haze!)
  scene.fog = new THREE.Fog('#DFC18F', 68, 250);
  scene.background = new THREE.Color('#DFC18F');

  // 3. Procedural Gradient Sky Dome (#8EC5E8 zenith -> #EED7A9 horizon + crisp Sun Halo)
  const skyGeo = new THREE.SphereGeometry(285, 32, 20);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      topColor: { value: new THREE.Color(PALETTE.skyZenith) },
      bottomColor: { value: new THREE.Color('#EED7A9') },
      sunDir: { value: new THREE.Vector3(0.62, 0.61, -0.49).normalize() },
      sunColor: { value: new THREE.Color('#FFF0C8') },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 bottomColor;
      uniform vec3 sunDir;
      uniform vec3 sunColor;
      varying vec3 vWorldPos;
      void main() {
        vec3 dir = normalize(vWorldPos);
        float h = clamp(dir.y, 0.0, 1.0);
        vec3 sky = mix(bottomColor, topColor, pow(h, 0.62));
        float sunAmt = max(dot(dir, sunDir), 0.0);
        sky += sunColor * (pow(sunAmt, 28.0) * 0.25 + pow(sunAmt, 420.0) * 1.25);
        gl_FragColor = vec4(sky, 1.0);
      }
    `,
  });
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  skyDome.frustumCulled = false;
  scene.add(skyDome);
  disposables.push(skyGeo, skyMat);

  // 4. Drifting Soft Desert Clouds (InstancedMesh)
  const cloudCanvas = document.createElement('canvas');
  cloudCanvas.width = 128;
  cloudCanvas.height = 64;
  const cCtx = cloudCanvas.getContext('2d');
  if (cCtx) {
    const drawPuff = (px, py, rx, ry) => {
      const g = cCtx.createRadialGradient(px, py, 2, px, py, rx);
      g.addColorStop(0, 'rgba(252, 244, 224, 0.72)');
      g.addColorStop(0.55, 'rgba(242, 226, 194, 0.28)');
      g.addColorStop(1, 'rgba(242, 226, 194, 0)');
      cCtx.fillStyle = g;
      cCtx.save();
      cCtx.translate(px, py);
      cCtx.scale(1, ry / rx);
      cCtx.beginPath();
      cCtx.arc(0, 0, rx, 0, Math.PI * 2);
      cCtx.fill();
      cCtx.restore();
    };
    drawPuff(64, 34, 38, 22);
    drawPuff(38, 36, 24, 15);
    drawPuff(90, 36, 26, 16);
  }
  const cloudTex = new THREE.CanvasTexture(cloudCanvas);
  cloudTex.colorSpace = THREE.SRGBColorSpace;
  const cloudGeo = new THREE.PlaneGeometry(1, 1);
  cloudGeo.rotateX(Math.PI / 2);
  const cloudMat = new THREE.MeshBasicMaterial({
    map: cloudTex,
    transparent: true,
    opacity: 0.56,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const cloudCount = 18;
  const clouds = new THREE.InstancedMesh(cloudGeo, cloudMat, cloudCount);
  const cloudSeeds = [];
  const dummy = new THREE.Object3D();
  for (let i = 0; i < cloudCount; i++) {
    const angle = (i / cloudCount) * Math.PI * 2;
    const rad = 75 + (i % 4) * 34;
    const item = {
      x: Math.cos(angle) * rad,
      y: 52 + (i % 5) * 6,
      z: Math.sin(angle) * rad,
      sx: 34 + (i % 4) * 10,
      sy: 1,
      sz: 18 + (i % 3) * 6,
      speed: 0.45 + (i % 3) * 0.2,
    };
    cloudSeeds.push(item);
    dummy.position.set(item.x, item.y, item.z);
    dummy.scale.set(item.sx, item.sy, item.sz);
    dummy.updateMatrix();
    clouds.setMatrixAt(i, dummy.matrix);
  }
  clouds.instanceMatrix.needsUpdate = true;
  clouds.computeBoundingSphere();
  clouds.frustumCulled = false;
  scene.add(clouds);
  disposables.push(cloudTex, cloudGeo, cloudMat);

  // 5. Crisp Low-Angle Desert Sun (40° elevation) + Cool-Blue Sky / Dark Sand Bounce
  const sunLight = new THREE.DirectionalLight('#FFE2B0', 2.95);
  sunLight.position.set(76, 80, -60);
  sunLight.target.position.set(0, 0, 0);
  scene.add(sunLight.target, sunLight);

  const preset = getQualityPreset(quality);
  const invalidateShadowMap = () => {
    if (!isSoftwareGl && renderer.shadowMap.enabled) {
      renderer.shadowMap.needsUpdate = true;
    }
  };

  if (!isSoftwareGl) {
    renderer.shadowMap.autoUpdate = false;
  }

  const applyShadowQuality = (q) => {
    const p = getQualityPreset(q);
    const useShadows = !isSoftwareGl && p.shadows;
    renderer.shadowMap.enabled = useShadows;
    sunLight.castShadow = useShadows;
    if (useShadows) {
      const sz = p.shadowMapSize;
      if (sunLight.shadow.mapSize.width !== sz) {
        sunLight.shadow.mapSize.width = sz;
        sunLight.shadow.mapSize.height = sz;
        sunLight.shadow.map?.dispose();
        sunLight.shadow.map = null;
      }
      invalidateShadowMap();
    }
  };

  if (!isSoftwareGl && preset.shadows) {
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.width = preset.shadowMapSize;
    sunLight.shadow.mapSize.height = preset.shadowMapSize;
    sunLight.shadow.camera.near = 18;
    sunLight.shadow.camera.far = 250;
    sunLight.shadow.camera.left = -92;
    sunLight.shadow.camera.right = 92;
    sunLight.shadow.camera.top = 72;
    sunLight.shadow.camera.bottom = -72;
    sunLight.shadow.bias = -0.0005;
    sunLight.shadow.normalBias = 0.045;
    invalidateShadowMap();
  }

  const hemiLight = new THREE.HemisphereLight('#88BBE0', '#5E4930', 0.45);
  hemiLight.position.set(0, 60, 0);
  scene.add(hemiLight);

  const ambientLight = new THREE.AmbientLight('#D8BF98', 0.08);
  scene.add(ambientLight);

  let lastCloudUpdate = -1;
  const updateSky = (elapsed) => {
    if (lastCloudUpdate >= 0 && Math.abs(elapsed - lastCloudUpdate) < 0.065) return;
    lastCloudUpdate = elapsed;
    for (let i = 0; i < cloudCount; i++) {
      const c = cloudSeeds[i];
      const wrappedX = ((c.x + elapsed * c.speed + 180) % 360) - 180;
      dummy.position.set(wrappedX, c.y, c.z);
      dummy.scale.set(itemScaleX(c), c.sy, c.sz);
      dummy.updateMatrix();
      clouds.setMatrixAt(i, dummy.matrix);
    }
    clouds.instanceMatrix.needsUpdate = true;
  };

  const setSunElevationDeg = (deg) => {
    const rad = THREE.MathUtils.degToRad(THREE.MathUtils.clamp(deg, 10, 82));
    const r = 115;
    const y = Math.sin(rad) * r;
    const h = Math.cos(rad) * r;
    sunLight.position.set(h * 0.78, y, -h * 0.62);
    skyMat.uniforms.sunDir.value.copy(sunLight.position).normalize();
    invalidateShadowMap();
  };

  return {
    sunLight,
    skyMat,
    applyShadowQuality,
    setSunElevationDeg,
    invalidateShadowMap,
    updateSky,
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}

function itemScaleX(c) {
  return c.sx;
}
