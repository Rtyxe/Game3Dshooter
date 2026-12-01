import * as THREE from 'three';
import type { ArsenalMaterials } from '../materials';
import type { ExplodePart } from './createRpgModel';

export interface JerrycanModelRig {
  root: THREE.Group;
  explodeParts: ExplodePart[];
}

function addExplode(
  list: ExplodePart[],
  object: THREE.Object3D,
  ox: number,
  oy: number,
  oz: number,
): void {
  list.push({
    object,
    basePos: object.position.clone(),
    offset: new THREE.Vector3(ox, oy, oz),
  });
}

export function createJerrycanModel(
  materials: ArsenalMaterials,
): JerrycanModelRig {
  const root = new THREE.Group();
  root.name = 'model_jerrycan';
  const explodeParts: ExplodePart[] = [];

  // 1. Classic 20L Jerrycan Stamped Steel Body (side profile extruded along Z)
  // Width X = 0.40, Height Y = 0.56, Depth Z = 0.20
  const bodyShape = new THREE.Shape();
  bodyShape.moveTo(-0.18, 0.0);
  bodyShape.lineTo(0.18, 0.0);
  bodyShape.quadraticCurveTo(0.21, 0.0, 0.21, 0.04);
  bodyShape.lineTo(0.21, 0.44);
  bodyShape.quadraticCurveTo(0.21, 0.49, 0.16, 0.53);
  bodyShape.lineTo(0.08, 0.56); // angled spout shoulder
  bodyShape.lineTo(-0.15, 0.56);
  bodyShape.quadraticCurveTo(-0.21, 0.56, -0.21, 0.5);
  bodyShape.lineTo(-0.21, 0.04);
  bodyShape.quadraticCurveTo(-0.21, 0.0, -0.18, 0.0);

  const bodyGeo = new THREE.ExtrudeGeometry(bodyShape, {
    depth: 0.18,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.02,
    bevelSegments: 3,
  });
  bodyGeo.translate(0, 0.025, -0.09);

  const bodyMesh = new THREE.Mesh(bodyGeo, materials.jerryRedSteel);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  root.add(bodyMesh);

  // Center welded seam flange ring
  const seamPlate = new THREE.Mesh(
    new THREE.BoxGeometry(0.47, 0.59, 0.016),
    materials.jerryRedSteel,
  );
  seamPlate.position.set(0, 0.305, 0);
  root.add(seamPlate);

  // Iconic stamped X-ribs on both front (+Z) and back (-Z) walls
  for (const side of [-1, 1]) {
    const zPos = side * 0.124;
    const ribGroup = new THREE.Group();
    ribGroup.position.set(0, 0.27, zPos);

    for (const rotZ of [Math.PI / 4, -Math.PI / 4]) {
      const rib = new THREE.Mesh(
        new THREE.BoxGeometry(0.28, 0.032, 0.018),
        materials.jerryRedSteel,
      );
      rib.rotation.z = rotZ;
      rib.castShadow = true;
      ribGroup.add(rib);
    }

    // Center diamond stamp
    const centerDiamond = new THREE.Mesh(
      new THREE.BoxGeometry(0.065, 0.065, 0.02),
      materials.jerryRedSteel,
    );
    centerDiamond.rotation.z = Math.PI / 4;
    ribGroup.add(centerDiamond);

    root.add(ribGroup);
  }

  // Front Hazard Stencil Plate ("АИ-95 / ОГНЕОПАСНО")
  const decalPlate = new THREE.Mesh(
    new THREE.BoxGeometry(0.23, 0.115, 0.012),
    materials.jerryDecalPlate,
  );
  decalPlate.position.set(-0.01, 0.44, 0.123);
  root.add(decalPlate);
  addExplode(explodeParts, decalPlate, 0, 0, 0.14);

  // 2. Triple-Bar Top Carry Handle
  const handleGroup = new THREE.Group();
  handleGroup.position.set(-0.04, 0.59, 0);

  for (const hz of [-0.055, 0, 0.055]) {
    const barCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.12, 0, hz),
      new THREE.Vector3(-0.11, 0.095, hz),
      new THREE.Vector3(0.08, 0.095, hz),
      new THREE.Vector3(0.09, 0, hz),
    ]);
    const bar = new THREE.Mesh(
      new THREE.TubeGeometry(barCurve, 16, 0.014, 10, false),
      materials.jerryRedSteel,
    );
    bar.castShadow = true;
    handleGroup.add(bar);
  }
  root.add(handleGroup);
  addExplode(explodeParts, handleGroup, 0, 0.2, 0);

  // 3. Angled Pour Spout Neck & Knurled Cap (on +X shoulder)
  const spoutGroup = new THREE.Group();
  spoutGroup.position.set(0.155, 0.57, 0);
  spoutGroup.rotation.z = -0.52;

  const neckGeo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.032, 0),
      new THREE.Vector2(0.032, 0.055),
      new THREE.Vector2(0.038, 0.06),
      new THREE.Vector2(0.028, 0.068),
      new THREE.Vector2(0.028, 0.09),
    ],
    20,
  );
  const neck = new THREE.Mesh(neckGeo, materials.gunmetalSteel);
  neck.castShadow = true;
  spoutGroup.add(neck);

  // Knurled Screw Cap
  const capGroup = new THREE.Group();
  capGroup.position.set(0, 0.078, 0);
  const cap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.042, 0.044, 0.042, 18),
    materials.brass,
  );
  cap.castShadow = true;
  capGroup.add(cap);

  // Retaining tab
  const lockTab = new THREE.Mesh(
    new THREE.BoxGeometry(0.024, 0.012, 0.065),
    materials.gunmetalDark,
  );
  lockTab.position.set(0, 0.022, 0);
  capGroup.add(lockTab);

  spoutGroup.add(capGroup);
  addExplode(explodeParts, capGroup, 0, 0.16, 0);

  root.add(spoutGroup);
  addExplode(explodeParts, spoutGroup, 0.1, 0.14, 0);

  // 4. Side-Clipped Flexible Pour Nozzle (yellow/black industrial spout)
  const nozzleGroup = new THREE.Group();
  nozzleGroup.position.set(0.245, 0.34, 0);
  const nozzleCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.14, 0),
    new THREE.Vector3(0.015, 0.0, 0),
    new THREE.Vector3(-0.01, 0.14, 0),
  ]);
  const nozzleTube = new THREE.Mesh(
    new THREE.TubeGeometry(nozzleCurve, 14, 0.015, 10, false),
    materials.rubberMatte,
  );
  nozzleTube.castShadow = true;
  nozzleGroup.add(nozzleTube);

  const nozzleCollar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.028, 0.024, 0.04, 14),
    materials.brass,
  );
  nozzleCollar.position.set(0, -0.15, 0);
  nozzleGroup.add(nozzleCollar);

  root.add(nozzleGroup);
  addExplode(explodeParts, nozzleGroup, 0.22, 0, 0);

  // 5. Rubberized Protective Bottom Rim
  const bottomRim = new THREE.Mesh(
    new THREE.BoxGeometry(0.45, 0.025, 0.23),
    materials.rubberMatte,
  );
  bottomRim.position.set(0, 0.0125, 0);
  root.add(bottomRim);

  return { root, explodeParts };
}
