import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { SSAOPass } from 'three/examples/jsm/postprocessing/SSAOPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { VignetteShader } from 'three/examples/jsm/shaders/VignetteShader.js';
import { ColorCorrectionShader } from 'three/examples/jsm/shaders/ColorCorrectionShader.js';

/**
 * High-Contrast Post-Processing Pipeline (src/map/postfx.js)
 * - Tight crevice SSAO on High/Ultra for deep window reveals & sill overhangs
 * - Restrained UnrealBloom (threshold 0.90, strength 0.16)
 * - Crisp Desert Golden-Hour Contrast Grade + Subtle Vignette + SMAA
 */

const DesertFilmGradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0.0 },
    uCaAmount: { value: 0.0006 },
    uGrainAmount: { value: 0.014 },
    uBlurAmount: { value: 0.0 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uCaAmount;
    uniform float uGrainAmount;
    uniform float uBlurAmount;
    varying vec2 vUv;

    float rand(vec2 co) {
      return fract(sin(dot(co.xy, vec2(12.9898, 78.233))) * 43758.5453);
    }

    void main() {
      vec2 dir = vUv - vec2(0.5);
      float dist = length(dir);
      vec2 caOff = dir * uCaAmount * dist;

      vec3 col;
      col.r = texture2D(tDiffuse, vUv + caOff).r;
      col.g = texture2D(tDiffuse, vUv).g;
      col.b = texture2D(tDiffuse, vUv - caOff).b;

      if (uBlurAmount > 0.001) {
        vec2 b = vec2(uBlurAmount * 0.0025);
        vec3 blurCol = (
          texture2D(tDiffuse, vUv + vec2(b.x, 0.0)).rgb +
          texture2D(tDiffuse, vUv - vec2(b.x, 0.0)).rgb +
          texture2D(tDiffuse, vUv + vec2(0.0, b.y)).rgb +
          texture2D(tDiffuse, vUv - vec2(0.0, b.y)).rgb
        ) * 0.25;
        col = mix(col, blurCol, clamp(uBlurAmount * 0.85, 0.0, 0.85));
      }

      // Gentle S-curve contrast without crushing midtones
      col = mix(col, col * col * (3.0 - 2.0 * col), 0.14);

      float grain = (rand(vUv + fract(uTime)) - 0.5) * uGrainAmount;
      col += grain;
      gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    }
  `,
};

export function setupPostProcessing(scene, camera, renderer, options = {}) {
  const { quality = 'high', isSoftwareGl = false } = options;

  let composer = null;
  let ssaoPass = null;
  let bloomPass = null;
  let gradePass = null;
  let smaaPass = null;
  let postEnabled = !isSoftwareGl && quality !== 'low';

  if (!isSoftwareGl) {
    const w = window.innerWidth || 1280;
    const h = window.innerHeight || 720;
    composer = new EffectComposer(renderer);

    const renderPass = new RenderPass(scene, camera);
    composer.addPass(renderPass);

    ssaoPass = new SSAOPass(scene, camera, w, h);
    ssaoPass.kernelRadius = 5.5;
    ssaoPass.minDistance = 0.0018;
    ssaoPass.maxDistance = 0.075;
    ssaoPass.output = SSAOPass.OUTPUT.Default;
    ssaoPass.enabled = quality === 'high' || quality === 'ultra';
    composer.addPass(ssaoPass);

    bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 0.16, 0.32, 0.9);
    bloomPass.enabled = quality !== 'low';
    composer.addPass(bloomPass);

    const colorPass = new ShaderPass(ColorCorrectionShader);
    colorPass.uniforms.powRGB.value.set(1.02, 1.03, 1.07);
    colorPass.uniforms.mulRGB.value.set(1.04, 1.01, 0.95);
    composer.addPass(colorPass);

    const vignettePass = new ShaderPass(VignetteShader);
    vignettePass.uniforms.offset.value = 1.06;
    vignettePass.uniforms.darkness.value = 0.58;
    composer.addPass(vignettePass);

    gradePass = new ShaderPass(DesertFilmGradeShader);
    composer.addPass(gradePass);

    smaaPass = new SMAAPass(w * renderer.getPixelRatio(), h * renderer.getPixelRatio());
    smaaPass.enabled = quality === 'high' || quality === 'ultra';
    composer.addPass(smaaPass);

    const outputPass = new OutputPass();
    composer.addPass(outputPass);
  }

  const resize = (w, h) => {
    if (composer) composer.setSize(w, h);
    if (ssaoPass) ssaoPass.setSize(w, h);
    if (bloomPass) bloomPass.resolution.set(w, h);
    if (smaaPass) smaaPass.setSize(w, h);
  };

  const applyQuality = (nextQuality) => {
    postEnabled = !isSoftwareGl && nextQuality !== 'low';
    if (ssaoPass) ssaoPass.enabled = nextQuality === 'high' || nextQuality === 'ultra';
    if (bloomPass) bloomPass.enabled = nextQuality !== 'low';
    if (smaaPass) smaaPass.enabled = nextQuality === 'high' || nextQuality === 'ultra';
  };

  const render = (s, cam, elapsed = 0, isPaused = false) => {
    if (gradePass) {
      gradePass.uniforms.uTime.value = elapsed;
      gradePass.uniforms.uBlurAmount.value = isPaused ? 0.65 : 0.0;
    }
    if (composer && postEnabled && cam === camera) {
      composer.render();
    } else {
      renderer.render(s, cam);
    }
  };

  return {
    composer,
    ssaoPass,
    bloomPass,
    setPostProcessingEnabled: (enabled) => {
      postEnabled = !isSoftwareGl && enabled;
    },
    setSsaoEnabled: (enabled) => {
      if (ssaoPass) ssaoPass.enabled = enabled;
    },
    applyQuality,
    resize,
    render,
    dispose: () => composer?.dispose(),
  };
}
