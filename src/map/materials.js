import * as THREE from 'three';
import { DUST_COLORS } from './textures.js';
import { createCrackTexture } from '../vehicles/glass.js';
import { getQualityPreset } from '../core/quality.js';

/**
 * High-Contrast Dust-2 PBR Material & GLSL Shader Library (src/map/materials.js)
 * - Strictly THREE.FrontSide on all architectural wall materials
 * - Deep shadowed stone reveals & interior room cavities so windows read with real 3D depth
 * - Clean longitudinal plank wood materials for shutters & doors
 * - Physical glass (transmission on GPU / crisp dark reflective tint on softwareGL) + crack overlay
 * - GLSL POM, Triplanar Rock, Road Splat, Interior Mapping, & Wind Sway
 */

export function applyMasonryDetailShader(mat, options = {}) {
  const {
    detailMap = null,
    heightMap = null,
    enablePom = false,
    pomScale = 0.024,
    dustColor = '#B38E59',
    tintHex = '#FFFFFF',
  } = options;

  mat.userData.shaderUniforms = {
    uDetailScale: { value: 6.0 },
    uDetailStrength: { value: 0.24 },
    uPomScale: { value: enablePom ? pomScale : 0.0 },
    uDustColor: { value: new THREE.Color(dustColor) },
    uTintColor: { value: new THREE.Color(tintHex) },
  };
  mat.userData.basePomScale = pomScale;

  const hasPomShader = Boolean(enablePom && heightMap);
  mat.customProgramCacheKey = () => `masonry_v4_${hasPomShader ? 'pom' : 'std'}_${detailMap ? 'det' : 'nodet'}`;

  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, mat.userData.shaderUniforms);
    shader.uniforms.uDetailMap = { value: detailMap };
    shader.uniforms.uHeightMap = { value: heightMap };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vMasonryWorldPos;
        varying vec3 vMasonryWorldNormal;`,
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vec4 mwPos = modelMatrix * vec4(transformed, 1.0);
        vec3 mObjNorm = objectNormal;
        #ifdef USE_INSTANCING
          mwPos = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
          mObjNorm = mat3(instanceMatrix) * mObjNorm;
        #endif
        vMasonryWorldPos = mwPos.xyz;
        vec3 rawWorldNorm = mat3(modelMatrix) * mObjNorm;
        float wnLen = length(rawWorldNorm);
        vMasonryWorldNormal = wnLen > 1e-5 ? (rawWorldNorm / wnLen) : vec3(0.0, 1.0, 0.0);`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uDetailScale;
        uniform float uDetailStrength;
        uniform float uPomScale;
        uniform vec3 uDustColor;
        uniform vec3 uTintColor;
        ${detailMap ? 'uniform sampler2D uDetailMap;' : ''}
        ${hasPomShader ? 'uniform sampler2D uHeightMap;' : ''}
        varying vec3 vMasonryWorldPos;
        varying vec3 vMasonryWorldNormal;`,
      )
      .replace(
        '#include <map_fragment>',
        `vec2 baseUv = vec2(0.0);
        #ifdef USE_MAP
          baseUv = vMapUv;
          #if ${hasPomShader ? '1' : '0'}
            if (uPomScale > 0.0001) {
              vec3 viewPosDx = dFdx(-vViewPosition);
              vec3 viewPosDy = dFdy(-vViewPosition);
              vec2 uvDx = dFdx(baseUv);
              vec2 uvDy = dFdy(baseUv);
              float det = uvDx.x * uvDy.y - uvDy.x * uvDx.y;
              float lenV = length(vViewPosition);
              if (abs(det) > 1e-6 && lenV > 1e-5) {
                vec3 rawT = viewPosDx * uvDy.y - viewPosDy * uvDx.y;
                vec3 rawB = viewPosDy * uvDx.x - viewPosDx * uvDy.x;
                float lenT = length(rawT);
                float lenB = length(rawB);
                if (lenT > 1e-5 && lenB > 1e-5) {
                  vec3 vDir = vViewPosition / lenV;
                  vec3 tDir = rawT / lenT;
                  vec3 bDir = rawB / lenB;
                  vec2 pomShift = clamp(vec2(dot(vDir, tDir), dot(vDir, bDir)) * uPomScale, vec2(-0.032), vec2(0.032));
                  float h1 = clamp(texture2D(uHeightMap, baseUv).r, 0.0, 1.0);
                  baseUv -= pomShift * (1.0 - h1) * 0.55;
                  float h2 = clamp(texture2D(uHeightMap, baseUv).r, 0.0, 1.0);
                  baseUv -= pomShift * (1.0 - h2) * 0.35;
                }
              }
            }
          #endif
          vec4 sampledDiffuseColor = texture2D( map, baseUv );
          diffuseColor *= sampledDiffuseColor;
        #endif
        diffuseColor.rgb *= uTintColor;
        ${
          detailMap
            ? `
          float detSample = texture2D(uDetailMap, baseUv * uDetailScale).r;
          diffuseColor.rgb *= mix(1.0 - uDetailStrength, 1.0 + uDetailStrength, detSample);
        `
            : ''
        }
        // Subtle ground-splash dirt only near street Y=0..1.1m and thin wind-sand on flat top ledges
        float groundDust = (1.0 - smoothstep(0.0, 1.15, vMasonryWorldPos.y)) * 0.28;
        float topDust = clamp((vMasonryWorldNormal.y - 0.72) * 1.4, 0.0, 0.22);
        diffuseColor.rgb = mix(diffuseColor.rgb, uDustColor * 0.78, clamp(groundDust, 0.0, 0.35));
        diffuseColor.rgb = mix(diffuseColor.rgb, uDustColor * 1.05, topDust);`,
      );
  };
  return mat;
}

export function createTriplanarRockMaterial(texSet) {
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.92,
    metalness: 0.02,
    side: THREE.FrontSide,
  });

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTriTex = { value: texSet?.sandMap || null };
    shader.uniforms.uRockTex = { value: texSet?.tileMap || null };
    shader.uniforms.uScale = { value: 0.22 };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vTriPos;
        varying vec3 vTriNorm;`,
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vTriPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vec3 rawTriNorm = mat3(modelMatrix) * objectNormal;
        float tnLen = length(rawTriNorm);
        vTriNorm = tnLen > 1e-5 ? (rawTriNorm / tnLen) : vec3(0.0, 1.0, 0.0);`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform sampler2D uTriTex;
        uniform sampler2D uRockTex;
        uniform float uScale;
        varying vec3 vTriPos;
        varying vec3 vTriNorm;`,
      )
      .replace(
        '#include <map_fragment>',
        `vec3 blend = abs(vTriNorm);
        blend = pow(blend, vec3(3.5));
        blend /= max(blend.x + blend.y + blend.z, 0.0001);
        vec3 cx = texture2D(uRockTex, vTriPos.zy * uScale).rgb;
        vec3 cy = texture2D(uTriTex, vTriPos.xz * uScale).rgb;
        vec3 cz = texture2D(uRockTex, vTriPos.xy * uScale).rgb;
        diffuseColor.rgb *= (cx * blend.x + cy * blend.y + cz * blend.z);`,
      );
  };
  return mat;
}

export function createRoadSplatMaterial(streetSet) {
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: streetSet?.asphaltMap || null,
    normalMap: streetSet?.asphaltNormal || null,
    normalScale: new THREE.Vector2(1.0, 1.0),
    roughness: 0.88,
    metalness: 0.04,
  });

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uSandMap = { value: streetSet?.sandMap || null };
    shader.uniforms.uTileMap = { value: streetSet?.tileMap || null };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vStreetWorldPos;`,
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vStreetWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform sampler2D uSandMap;
        uniform sampler2D uTileMap;
        varying vec3 vStreetWorldPos;
        float hashSplat(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }
        float noiseSplat(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hashSplat(i), hashSplat(i + vec2(1.0, 0.0)), f.x),
            mix(hashSplat(i + vec2(0.0, 1.0)), hashSplat(i + vec2(1.0, 1.0)), f.x),
            f.y
          );
        }`,
      )
      .replace(
        '#include <map_fragment>',
        `vec2 wuv = vStreetWorldPos.xz;
        vec3 asphCol = texture2D(map, wuv * 0.28).rgb;
        vec3 sandCol = texture2D(uSandMap, wuv * 0.22).rgb;
        vec3 tileCol = texture2D(uTileMap, wuv * 0.34).rgb;

        float n1 = noiseSplat(wuv * 0.14);
        float n2 = noiseSplat(wuv * 0.45 + 12.3);
        float inMidCorridor = smoothstep(5.8, 3.6, abs(wuv.y)) * smoothstep(42.0, 34.0, abs(wuv.x));
        float sandMask = clamp((1.0 - inMidCorridor) * 0.72 + (n1 - 0.38) * 0.65, 0.0, 1.0);
        float gravelMask = smoothstep(0.62, 0.86, n2) * 0.32;

        vec3 baseMix = mix(asphCol, sandCol, sandMask);
        baseMix = mix(baseMix, tileCol * 0.85, gravelMask);
        // Tire-rut darkening along Mid roadbed
        float rut1 = smoothstep(0.95, 0.0, abs(abs(wuv.y) - 1.35)) * inMidCorridor;
        baseMix *= 1.0 - rut1 * 0.16;
        diffuseColor.rgb *= baseMix;`,
      );
  };
  return mat;
}

export function createInteriorMappingMaterial() {
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uWarmGlow: { value: new THREE.Color('#FFBE6A') },
      uRoomShadow: { value: new THREE.Color('#1B1510') },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vObjPos;
      varying vec3 vObjCam;
      void main() {
        vUv = uv;
        vObjPos = position;
        vec4 invCam = inverse(modelMatrix) * vec4(cameraPosition, 1.0);
        vObjCam = invCam.xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uWarmGlow;
      uniform vec3 uRoomShadow;
      varying vec2 vUv;
      varying vec3 vObjPos;
      varying vec3 vObjCam;
      void main() {
        vec3 dir = normalize(vObjPos - vObjCam);
        vec2 uv = fract(vUv) * 2.0 - 1.0;
        float depth = 1.35;
        vec2 tWall = (sign(dir.xy) - uv) / (dir.xy + vec2(0.0001));
        float tBack = -depth / min(dir.z, -0.001);
        float t = min(min(tWall.x, tWall.y), tBack);
        vec3 hit = vec3(uv, 0.0) + dir * t;

        vec3 wallCol = mix(uRoomShadow, vec3(0.24, 0.18, 0.13), smoothstep(-depth, 0.0, hit.z));
        if (abs(hit.y) > 0.86) {
          wallCol = hit.y > 0.0 ? vec3(0.14, 0.11, 0.09) : vec3(0.16, 0.12, 0.09);
        }
        // Subtle warm lamp on ceiling / dark curtain silhouette
        float lamp = smoothstep(0.32, 0.0, length(hit.xz - vec2(0.0, -depth * 0.52))) * step(0.45, hit.y);
        float curtain = smoothstep(0.54, 0.88, abs(uv.x)) * 0.42;
        wallCol = mix(wallCol, vec3(0.38, 0.25, 0.16), curtain);
        wallCol += uWarmGlow * lamp * 0.95;

        // Edge cavity AO inside window recess
        float ao = smoothstep(0.0, 0.25, 1.0 - max(abs(uv.x), abs(uv.y)));
        wallCol *= 0.42 + 0.58 * ao;
        gl_FragColor = vec4(wallCol, 1.0);
      }
    `,
  });
  return mat;
}

export function applyWindSwayShader(mat, windUniforms, amp = 0.05) {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = windUniforms.uWindTime;
    shader.uniforms.uWindAmp = { value: amp };
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uWindTime;
        uniform float uWindAmp;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float sway = sin(uWindTime * 2.2 + position.x * 1.9 + position.z * 1.5) * uWindAmp;
        transformed.x += sway * max(0.0, uv.y);
        transformed.z += cos(uWindTime * 1.7 + position.y * 2.0) * uWindAmp * 0.5 * max(0.0, uv.y);`,
      );
  };
  return mat;
}

export function buildMaterialLibrary(texLib, opts = {}) {
  const { quality = 'high', isSoftwareGl = false, enableTransmission = false } = opts;
  const enablePom = !isSoftwareGl && Boolean(getQualityPreset(quality).pom);
  const disposables = [];
  const windUniforms = { uWindTime: { value: 0 } };

  // 1. Primary Masonry Wall Materials (strictly THREE.FrontSide!)
  const wallMaterials = (texLib.masonryVariants || []).map((set, idx) => {
    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: set?.map || null,
      normalMap: set?.normalMap || null,
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughnessMap: set?.roughnessMap || null,
      aoMap: set?.aoMap || null,
      aoMapIntensity: 1.05,
      roughness: 0.9,
      metalness: 0.02,
      side: THREE.FrontSide,
    });
    mat.userData.isWallMaterial = true;
    applyMasonryDetailShader(mat, {
      detailMap: texLib.detail?.detailMap || null,
      heightMap: set?.heightMap || null,
      enablePom,
      pomScale: idx === 4 ? 0.018 : 0.024,
      dustColor: '#B58F5B',
    });
    disposables.push(mat);
    return mat;
  });

  const fallbackWallMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: texLib.masonryVariants?.[0]?.map || null,
    normalMap: texLib.masonryVariants?.[0]?.normalMap || null,
    aoMap: texLib.masonryVariants?.[0]?.aoMap || null,
    aoMapIntensity: 1.0,
    roughness: 0.88,
    metalness: 0.02,
    side: THREE.FrontSide,
  });
  fallbackWallMat.userData.isWallMaterial = true;
  disposables.push(fallbackWallMat);

  // Dark shadowed masonry jambs & sills for crisp high-contrast window depth!
  const darkJambMat = new THREE.MeshStandardMaterial({
    color: DUST_COLORS.darkJamb,
    map: texLib.masonryVariants?.[1]?.map || null,
    normalMap: texLib.masonryVariants?.[1]?.normalMap || null,
    aoMap: texLib.masonryVariants?.[1]?.aoMap || null,
    aoMapIntensity: 1.15,
    roughness: 0.92,
    metalness: 0.02,
    side: THREE.FrontSide,
  });
  darkJambMat.userData.isWallMaterial = true;
  disposables.push(darkJambMat);

  const plinthMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: texLib.plinthSet?.map || null,
    normalMap: texLib.plinthSet?.normalMap || null,
    normalScale: new THREE.Vector2(1.25, 1.25),
    roughnessMap: texLib.plinthSet?.roughnessMap || null,
    aoMap: texLib.plinthSet?.aoMap || null,
    aoMapIntensity: 1.15,
    roughness: 0.93,
    metalness: 0.03,
    side: THREE.FrontSide,
  });
  plinthMat.userData.isWallMaterial = true;
  disposables.push(plinthMat);

  const exposedBrickMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: texLib.exposedBrickSet?.map || null,
    normalMap: texLib.exposedBrickSet?.normalMap || null,
    normalScale: new THREE.Vector2(1.3, 1.3),
    roughnessMap: texLib.exposedBrickSet?.roughnessMap || null,
    aoMap: texLib.exposedBrickSet?.aoMap || null,
    aoMapIntensity: 1.1,
    roughness: 0.92,
    metalness: 0.02,
    side: THREE.FrontSide,
  });
  exposedBrickMat.userData.isWallMaterial = true;
  disposables.push(exposedBrickMat);

  const corniceMat = new THREE.MeshStandardMaterial({
    color: '#A98758',
    normalMap: texLib.plinthSet?.normalMap || null,
    normalScale: new THREE.Vector2(0.8, 0.8),
    roughness: 0.85,
    metalness: 0.04,
    side: THREE.FrontSide,
  });
  corniceMat.userData.isWallMaterial = true;
  disposables.push(corniceMat);

  const sillStoneMat = new THREE.MeshStandardMaterial({
    color: '#B89769',
    normalMap: texLib.plinthSet?.normalMap || null,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughness: 0.82,
    metalness: 0.03,
    side: THREE.FrontSide,
  });
  disposables.push(sillStoneMat);

  const concreteMat = new THREE.MeshStandardMaterial({
    color: '#8D867A',
    normalMap: texLib.detail?.detailNormal || null,
    roughness: 0.9,
    metalness: 0.05,
  });
  const darkConcreteMat = new THREE.MeshStandardMaterial({
    color: '#5C5851',
    normalMap: texLib.detail?.detailNormal || null,
    roughness: 0.94,
    metalness: 0.06,
  });
  disposables.push(concreteMat, darkConcreteMat);

  // 2. Crisp Wood, Shutters & Doors (zero furry streaks!)
  const makeWoodMat = (texPair, tint = 0xffffff, rough = 0.72) => {
    const m = new THREE.MeshStandardMaterial({
      color: tint,
      map: texPair?.map || null,
      normalMap: texPair?.normalMap || null,
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughnessMap: texPair?.roughnessMap || null,
      roughness: rough,
      metalness: 0.04,
    });
    disposables.push(m);
    return m;
  };
  const tealShutterMat = makeWoodMat(texLib.woodTeal, 0xffffff, 0.68);
  const blueShutterMat = makeWoodMat(texLib.woodBlue, 0xffffff, 0.68);
  const oliveShutterMat = makeWoodMat(texLib.woodOlive, 0xffffff, 0.72);
  const woodMat = makeWoodMat(texLib.woodNatural, 0xffffff, 0.78);
  const crateWoodMat = makeWoodMat(texLib.crateTex, 0xffffff, 0.84);

  // 3. Metals & Hardware
  const wroughtIronMat = new THREE.MeshStandardMaterial({
    color: '#1E2022',
    roughness: 0.56,
    metalness: 0.78,
  });
  const rustySteelMat = new THREE.MeshStandardMaterial({
    color: '#76432B',
    normalMap: texLib.detail?.detailNormal || null,
    roughness: 0.86,
    metalness: 0.45,
  });
  const cleanSteelMat = new THREE.MeshStandardMaterial({
    color: '#767D84',
    roughness: 0.42,
    metalness: 0.78,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: '#B68E45',
    roughness: 0.34,
    metalness: 0.85,
  });
  const pipeSteelMat = new THREE.MeshStandardMaterial({
    color: '#636A6F',
    roughness: 0.58,
    metalness: 0.64,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: '#BCC4CA',
    roughness: 0.2,
    metalness: 0.92,
  });
  const crateMetalMat = new THREE.MeshStandardMaterial({
    color: '#3F4B43',
    roughness: 0.6,
    metalness: 0.48,
  });
  const acUnitMat = new THREE.MeshStandardMaterial({
    color: '#C7BFB0',
    roughness: 0.58,
    metalness: 0.28,
  });
  const acGrilleMat = new THREE.MeshStandardMaterial({
    color: '#25272A',
    roughness: 0.62,
    metalness: 0.55,
  });
  disposables.push(
    wroughtIronMat,
    rustySteelMat,
    cleanSteelMat,
    brassMat,
    pipeSteelMat,
    chromeMat,
    crateMetalMat,
    acUnitMat,
    acGrilleMat,
  );

  // 4. Window Glass, Cracked Glass & Deep Shadowed Room Interiors
  const useTransmission = !isSoftwareGl && enableTransmission;
  const usePhysicalClearcoat = !isSoftwareGl && quality === 'ultra';
  const windowGlassMat = useTransmission || usePhysicalClearcoat
    ? new THREE.MeshPhysicalMaterial({
        color: '#223338',
        roughness: 0.05,
        metalness: 0.14,
        ior: 1.5,
        reflectivity: 0.94,
        envMapIntensity: 1.45,
        clearcoat: 1.0,
        clearcoatRoughness: 0.05,
        transmission: useTransmission ? 0.78 : 0,
        thickness: useTransmission ? 0.04 : 0,
        transparent: true,
        opacity: useTransmission ? 1.0 : 0.36,
        depthWrite: false,
      })
    : new THREE.MeshStandardMaterial({
        color: '#223338',
        roughness: 0.08,
        metalness: 0.2,
        envMapIntensity: 1.35,
        transparent: true,
        opacity: 0.38,
        depthWrite: false,
      });

  const crackSet = createCrackTexture(256, 2, 709, { glassType: 'laminated', mode: 'cracked', strength: 1.1 });
  const crackedGlassMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    map: crackSet?.map || null,
    alphaMap: crackSet?.alphaMap || null,
    normalMap: crackSet?.normalMap || null,
    roughness: 0.2,
    metalness: 0.04,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  });
  if (crackSet?.map) disposables.push(crackSet.map);
  if (crackSet?.alphaMap) disposables.push(crackSet.alphaMap);
  if (crackSet?.normalMap) disposables.push(crackSet.normalMap);

  const interiorRoomWallMat = new THREE.MeshStandardMaterial({
    color: '#261F18',
    roughness: 0.94,
    metalness: 0.0,
  });
  const interiorRoomDarkMat = new THREE.MeshStandardMaterial({
    color: '#181410',
    roughness: 0.96,
    metalness: 0.0,
  });
  const interiorLampMat = new THREE.MeshStandardMaterial({
    color: '#FFE099',
    emissive: '#FFB95C',
    emissiveIntensity: 1.65,
    roughness: 0.35,
  });
  const curtainMat = applyWindSwayShader(
    new THREE.MeshStandardMaterial({
      color: '#6E4B3A',
      roughness: 0.88,
      side: THREE.DoubleSide,
    }),
    windUniforms,
    0.03,
  );
  const interiorMappedMat = createInteriorMappingMaterial();
  disposables.push(
    windowGlassMat,
    crackedGlassMat,
    interiorRoomWallMat,
    interiorRoomDarkMat,
    interiorLampMat,
    curtainMat,
    interiorMappedMat,
  );

  // 5. Terrain, Streets, Sewers & Puddles
  const roadSplatMat = createRoadSplatMaterial(texLib.streetSet);
  const sidewalkMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: texLib.streetSet?.tileMap || null,
    normalMap: texLib.streetSet?.tileNormal || null,
    roughness: 0.86,
    metalness: 0.02,
  });
  const desertRockMat = createTriplanarRockMaterial(texLib.streetSet);
  const sewerFloorMat = new THREE.MeshStandardMaterial({
    color: '#4F524C',
    normalMap: texLib.streetSet?.tileNormal || null,
    roughness: 0.45,
    metalness: 0.08,
  });
  const sewerWallMat = new THREE.MeshStandardMaterial({
    color: '#736C5D',
    map: texLib.exposedBrickSet?.map || null,
    normalMap: texLib.exposedBrickSet?.normalMap || null,
    roughness: 0.85,
    metalness: 0.05,
    side: THREE.FrontSide,
  });
  const puddleMat = usePhysicalClearcoat
    ? new THREE.MeshPhysicalMaterial({
        color: '#2C3836',
        roughness: 0.05,
        metalness: 0.1,
        ior: 1.33,
        clearcoat: 1.0,
        clearcoatRoughness: 0.04,
        transparent: true,
        opacity: 0.86,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -6,
        polygonOffsetUnits: -6,
      })
    : new THREE.MeshStandardMaterial({
        color: '#2C3836',
        roughness: 0.06,
        metalness: 0.18,
        envMapIntensity: 1.35,
        transparent: true,
        opacity: 0.86,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -6,
        polygonOffsetUnits: -6,
      });
  disposables.push(roadSplatMat, sidewalkMat, desertRockMat, sewerFloorMat, sewerWallMat, puddleMat);

  // 6. Awnings, Terracotta & Foliage
  const awningColors = ['#8F3B27', '#2E5B53', '#966D36', '#334E6B'];
  const awningMaterials = awningColors.map((hex) => {
    const m = new THREE.MeshStandardMaterial({
      color: hex,
      roughness: 0.88,
      metalness: 0.02,
      side: THREE.DoubleSide,
    });
    applyWindSwayShader(m, windUniforms, 0.032);
    disposables.push(m);
    return m;
  });

  const terracottaMat = new THREE.MeshStandardMaterial({
    color: DUST_COLORS.terracotta,
    roughness: 0.82,
    metalness: 0.02,
  });
  const foliageMat = new THREE.MeshStandardMaterial({
    color: '#4D6834',
    roughness: 0.85,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  const palmFrondMat = applyWindSwayShader(
    new THREE.MeshStandardMaterial({
      color: '#4F6C36',
      roughness: 0.8,
      side: THREE.DoubleSide,
    }),
    windUniforms,
    0.09,
  );
  disposables.push(terracottaMat, foliageMat, palmFrondMat);

  // 7. Site & Overlay Materials
  const makeOverlayMat = (map, opacity = 1.0) => {
    const m = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map,
      roughness: 0.88,
      metalness: 0.02,
      transparent: opacity < 1.0,
      opacity,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    disposables.push(m);
    return m;
  };
  const aHazardMat = makeOverlayMat(texLib.aTex, 1.0);
  const bZoneMat = makeOverlayMat(texLib.bTex, 1.0);
  const parkingGroundMat = makeOverlayMat(texLib.parkTex, 1.0);
  const graffitiMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: texLib.grafTex,
    roughness: 0.84,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  disposables.push(graffitiMat);

  const setPomEnabled = (enabled) => {
    for (const m of wallMaterials) {
      if (m.userData?.shaderUniforms) {
        m.userData.shaderUniforms.uPomScale.value = enabled ? m.userData.basePomScale : 0.0;
      }
    }
  };

  return {
    windUniforms,
    wallMaterials,
    fallbackWallMat,
    darkJambMat,
    plinthMat,
    exposedBrickMat,
    corniceMat,
    sillStoneMat,
    concreteMat,
    darkConcreteMat,
    tealShutterMat,
    blueShutterMat,
    oliveShutterMat,
    woodMat,
    crateWoodMat,
    crateMetalMat,
    wroughtIronMat,
    rustySteelMat,
    cleanSteelMat,
    brassMat,
    pipeSteelMat,
    chromeMat,
    acUnitMat,
    acGrilleMat,
    windowGlassMat,
    crackedGlassMat,
    interiorRoomWallMat,
    interiorRoomDarkMat,
    interiorLampMat,
    curtainMat,
    interiorMappedMat,
    roadSplatMat,
    sidewalkMat,
    desertRockMat,
    sewerFloorMat,
    sewerWallMat,
    puddleMat,
    awningMaterials,
    terracottaMat,
    foliageMat,
    palmFrondMat,
    aHazardMat,
    bZoneMat,
    graffitiMat,
    parkingGroundMat,
    setPomEnabled,
    disposables,
  };
}
