import * as THREE from 'three';
import { setupLighting } from '../map/lighting.js';
import { setupPostProcessing } from '../map/postfx.js';
import { QualityLevel } from '../map/mapBridge';

export interface LightingAndRenderRig {
  sunLight: THREE.DirectionalLight;
  applyQuality: (quality: QualityLevel) => void;
  setSunElevationDeg: (deg: number) => void;
  setPostProcessingEnabled: (enabled: boolean) => void;
  setSsaoEnabled: (enabled: boolean) => void;
  invalidateShadowMap: () => void;
  resize: (w: number, h: number) => void;
  render: (scene: THREE.Scene, camera: THREE.Camera, elapsed?: number, isPaused?: boolean) => void;
  updateSky: (elapsed: number) => void;
  dispose: () => void;
}

export function setupLightingAndPostProcessing(
  scene: THREE.Scene,
  camera: THREE.PerspectiveCamera,
  renderer: THREE.WebGLRenderer,
  isSoftwareGl: boolean,
  quality: QualityLevel = 'high',
): LightingAndRenderRig {
  const lightRig = setupLighting(scene, renderer, { quality, isSoftwareGl });
  const postRig = setupPostProcessing(scene, camera, renderer, { quality, isSoftwareGl });

  return {
    sunLight: lightRig.sunLight,
    applyQuality: (nextQ: QualityLevel) => {
      lightRig.applyShadowQuality(nextQ);
      postRig.applyQuality(nextQ);
    },
    setSunElevationDeg: (deg: number) => lightRig.setSunElevationDeg(deg),
    setPostProcessingEnabled: (enabled: boolean) => postRig.setPostProcessingEnabled(enabled),
    setSsaoEnabled: (enabled: boolean) => postRig.setSsaoEnabled(enabled),
    invalidateShadowMap: () => lightRig.invalidateShadowMap(),
    resize: (w: number, h: number) => postRig.resize(w, h),
    render: (s: THREE.Scene, cam: THREE.Camera, elapsed = 0, isPaused = false) =>
      postRig.render(s, cam, elapsed, isPaused),
    updateSky: (elapsed: number) => lightRig.updateSky(elapsed),
    dispose: () => {
      postRig.dispose();
      lightRig.dispose();
    },
  };
}
