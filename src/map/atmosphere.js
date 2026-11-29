import * as THREE from 'three';

/**
 * Desert Atmosphere, Sunbeam God-Rays, Blowing Sand Wisps & Wind Uniforms (src/map/atmosphere.js)
 */
export function buildAtmosphere(texLib, matLib) {
  const group = new THREE.Group();
  group.name = 'AtmosphereGroup';
  const disposables = [];

  // 1. Subtle Additive Sunbeam Light Shafts (Mid Archway, A Site, Sewers Stairwell)
  const rayGeo = new THREE.ConeGeometry(2.6, 12.5, 10, 1, true);
  const rayMat = new THREE.MeshBasicMaterial({
    color: '#FFE5B0',
    transparent: true,
    opacity: 0.055,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const shafts = [
    { x: 37, y: 6.2, z: 0, rz: 0.42, rx: -0.25 },
    { x: 34, y: 7.5, z: -34, rz: 0.38, rx: -0.22 },
    { x: -20.5, y: 3.4, z: 41, rz: 0.35, rx: -0.2 },
    { x: -16, y: 6.8, z: -35, rz: 0.4, rx: -0.22 },
  ];
  for (const s of shafts) {
    const beam = new THREE.Mesh(rayGeo, rayMat);
    beam.position.set(s.x, s.y, s.z);
    beam.rotation.set(s.rx, 0, s.rz);
    group.add(beam);
  }
  disposables.push(rayGeo, rayMat);

  // 2. Low-Altitude Wind-Blown Sand Wisps across Streets
  const wispCount = 90;
  const wispPos = new Float32Array(wispCount * 3);
  for (let i = 0; i < wispCount; i++) {
    wispPos[i * 3] = ((i * 37) % 140) - 70;
    wispPos[i * 3 + 1] = 0.25 + ((i * 19) % 10) * 0.14;
    wispPos[i * 3 + 2] = ((i * 53) % 96) - 48;
  }
  const wispGeo = new THREE.BufferGeometry();
  wispGeo.setAttribute('position', new THREE.BufferAttribute(wispPos, 3));
  const wispMat = new THREE.PointsMaterial({
    map: texLib.dustSpriteTex,
    size: 0.72,
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
    color: '#E7CB99',
  });
  const wisps = new THREE.Points(wispGeo, wispMat);
  group.add(wisps);
  disposables.push(wispGeo, wispMat);

  const update = (elapsed, dt) => {
    if (matLib?.windUniforms) {
      matLib.windUniforms.uWindTime.value = elapsed;
    }
    const attr = wispGeo.attributes.position;
    const arr = attr.array;
    for (let i = 0; i < wispCount; i++) {
      const idx = i * 3;
      arr[idx] += dt * (2.6 + (i % 4) * 0.45);
      arr[idx + 2] += Math.sin(elapsed * 0.7 + i) * dt * 0.35;
      if (arr[idx] > 74) arr[idx] = -74;
    }
    attr.needsUpdate = true;
  };

  return {
    group,
    update,
    disposables,
  };
}
