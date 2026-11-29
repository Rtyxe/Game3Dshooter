import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { SSAOPass } from 'three/examples/jsm/postprocessing/SSAOPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { FXAAShader } from 'three/examples/jsm/shaders/FXAAShader.js';

/**
 * High-Contrast Post-Processing Pipeline (src/map/postfx.js)
 * - Half-resolution crevice SSAO on High/Ultra for deep window reveals without 4x fillrate penalty
 * - Half-resolution restrained UnrealBloom (threshold 0.90, strength 0.16)
 * - Single consolidated DesertFilmGradeShader (ColorCorrection + Vignette + CA + S-curve + Grain + Pause Blur)
 * - Fast FXAA on Medium/High, SMAA on Ultra
 */

const DesertFilmGradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0.0 },
    uCaAmount: { value: 0.0006 },
    uGrainAmount: { value: 0.014 },
    uBlurAmount: { value: 0.0 },
    uPowRGB: { value: new THREE.Vector3(1.02, 1.03, 1.07) },
    uMulRGB: { value: new THREE.Vector3(1.04, 1.01, 0.95) },
    uVignetteOffset: { value: 1.06 },
    uVignetteDarkness: { value: 0.58 },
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
    uniform vec3 uPowRGB;
    uniform vec3 uMulRGB;
    uniform float uVignetteOffset;
    uniform float uVignetteDarkness;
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

      // Color correction (folded from ColorCorrectionShader)
      col = uMulRGB * pow(max(col, vec3(0.0)), uPowRGB);

      // Vignette (folded from VignetteShader)
      vec2 vUvVig = (vUv - vec2(0.5)) * vec2(uVignetteOffset);
      col = mix(col, col * (1.0 - uVignetteDarkness), dot(vUvVig, vUvVig));

      // Gentle S-curve contrast on LDR range only, preserving HDR highlights (>1.0) so warm sun isn't inverted
      vec3 c = clamp(col, 0.0, 1.0);
      vec3 curved = c * c * (3.0 - 2.0 * c) + max(col - 1.0, vec3(0.0));
      col = mix(col, curved, 0.14);

      float grain = (rand(vUv + fract(uTime)) - 0.5) * uGrainAmount;
      col += grain;
      gl_FragColor = vec4(max(col, vec3(0.0)), 1.0);
    }
  `,
};

export function setupPostProcessing(scene, camera, renderer, options = {}) {
  const { quality = 'high', isSoftwareGl = false } = options;

  let composer = null;
  let ssaoPass = null;
  let bloomPass = null;
  let gradePass = null;
  let fxaaPass = null;
  let smaaPass = null;
  let postEnabled = !isSoftwareGl && quality !== 'low';
  let currentQuality = quality;
  let ssaoUserOverride = null;

  if (!isSoftwareGl) {
    const size = new THREE.Vector2();
    renderer.getSize(size);
    const w = Math.max(1, size.x || window.innerWidth || 1280);
    const h = Math.max(1, size.y || window.innerHeight || 720);
    const hw = Math.max(1, Math.floor(w * 0.5));
    const hh = Math.max(1, Math.floor(h * 0.5));
    const pr = renderer.getPixelRatio();

    composer = new EffectComposer(renderer);

    const renderPass = new RenderPass(scene, camera);
    composer.addPass(renderPass);

    ssaoPass = new SSAOPass(scene, camera, hw, hh, 14);
    ssaoPass.kernelRadius = 4.5;
    ssaoPass.minDistance = 0.0018;
    ssaoPass.maxDistance = 0.075;
    ssaoPass.output = SSAOPass.OUTPUT.Default;
    ssaoPass.enabled = quality === 'high' || quality === 'ultra';
    composer.addPass(ssaoPass);

    bloomPass = new UnrealBloomPass(new THREE.Vector2(hw, hh), 0.16, 0.32, 0.9);
    bloomPass.enabled = quality === 'high' || quality === 'ultra';
    composer.addPass(bloomPass);

    gradePass = new ShaderPass(DesertFilmGradeShader);
    composer.addPass(gradePass);

    // OutputPass performs ACESFilmicToneMapping + sRGB conversion before FXAA/SMAA
    const outputPass = new OutputPass();
    composer.addPass(outputPass);

    fxaaPass = new ShaderPass(FXAAShader);
    fxaaPass.material.uniforms.resolution.value.set(1 / (w * pr), 1 / (h * pr));
    fxaaPass.enabled = quality === 'medium' || quality === 'high';
    composer.addPass(fxaaPass);

    smaaPass = new SMAAPass(Math.round(w * pr), Math.round(h * pr));
    smaaPass.enabled = quality === 'ultra';
    composer.addPass(smaaPass);
  }

  const resize = (w, h) => {
    if (!composer) return;
    const safeW = Math.max(1, w);
    const safeH = Math.max(1, h);
    const hw = Math.max(1, Math.floor(safeW * 0.5));
    const hh = Math.max(1, Math.floor(safeH * 0.5));
    const pr = renderer.getPixelRatio();

    composer.setSize(safeW, safeH);
    if (ssaoPass) ssaoPass.setSize(hw, hh);
    if (bloomPass) bloomPass.setSize(hw, hh);
    if (fxaaPass) fxaaPass.material.uniforms.resolution.value.set(1 / (safeW * pr), 1 / (safeH * pr));
    if (smaaPass) smaaPass.setSize(Math.round(safeW * pr), Math.round(safeH * pr));
  };

  const applyQuality = (nextQuality) => {
    currentQuality = nextQuality;
    ssaoUserOverride = null;
    postEnabled = !isSoftwareGl && nextQuality !== 'low';
    if (ssaoPass) ssaoPass.enabled = nextQuality === 'ultra';
    if (bloomPass) bloomPass.enabled = nextQuality === 'high' || nextQuality === 'ultra';
    if (fxaaPass) fxaaPass.enabled = nextQuality === 'medium' || nextQuality === 'high';
    if (smaaPass) smaaPass.enabled = nextQuality === 'ultra';

    const size = new THREE.Vector2();
    renderer.getSize(size);
    resize(size.x, size.y);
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
      if (ssaoPass && ssaoUserOverride !== null) {
        ssaoPass.enabled = ssaoUserOverride;
      } else if (ssaoPass) {
        ssaoPass.enabled = currentQuality === 'ultra';
      }
    },
    setSsaoEnabled: (enabled) => {
      ssaoUserOverride = enabled;
      if (ssaoPass) ssaoPass.enabled = enabled;
    },
    applyQuality,
    resize,
    render,
    dispose: () => composer?.dispose(),
  };
}
