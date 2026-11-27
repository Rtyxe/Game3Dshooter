import * as THREE from 'three';
import { getQualityPreset } from './quality.js';

/**
 * WebGL Renderer Factory & Software-WebGL Probe (src/core/renderer.js)
 */
export function detectSoftwareWebGL() {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2');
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

export function createMapRenderer(mountEl, options = {}) {
  const { quality = 'high', isSoftwareGl = detectSoftwareWebGL() } = options;
  const preset = getQualityPreset(quality);

  const renderer = new THREE.WebGLRenderer({
    antialias: !isSoftwareGl,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: isSoftwareGl,
  });

  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.04;
  renderer.setPixelRatio(
    isSoftwareGl ? 0.65 : Math.min(window.devicePixelRatio || 1, preset.pixelRatioCap),
  );

  const width = mountEl?.clientWidth || window.innerWidth || 1280;
  const height = mountEl?.clientHeight || window.innerHeight || 720;
  renderer.setSize(width, height);

  renderer.shadowMap.enabled = !isSoftwareGl && preset.shadows;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.debug.checkShaderErrors = true;

  renderer.domElement.style.display = 'block';
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';

  if (mountEl) {
    mountEl.innerHTML = '';
    mountEl.appendChild(renderer.domElement);
  }

  return { renderer, isSoftwareGl };
}
