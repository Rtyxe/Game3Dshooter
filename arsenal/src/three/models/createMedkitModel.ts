import * as THREE from 'three';
import type { ArsenalMaterials } from '../materials';
import type { ExplodePart } from './createRpgModel';

export interface MedkitModelRig {
  root: THREE.Group;
  explodeParts: ExplodePart[];
}

function roundedRectShape(w: number, d: number, r: number): THREE.Shape {
  const s = new THREE.Shape();
  const hw = w / 2;
  const hd = d / 2;
  s.moveTo(-hw + r, -hd);
  s.lineTo(hw - r, -hd);
  s.quadraticCurveTo(hw, -hd, hw, -hd + r);
  s.lineTo(hw, hd - r);
  s.quadraticCurveTo(hw, hd, hw - r, hd);
  s.lineTo(-hw + r, hd);
  s.quadraticCurveTo(-hw, hd, -hw, hd - r);
  s.lineTo(-hw, -hd + r);
  s.quadraticCurveTo(-hw, -hd, -hw + r, -hd);
  return s;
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

export function createMedkitModel(materials: ArsenalMaterials): MedkitModelRig {
  const root = new THREE.Group();
  root.name = 'model_medkit';
  const explodeParts: ExplodePart[] = [];

  const w = 0.54;
  const d = 0.4;

  // 1. Lower Case Shell (ExtrudeGeometry with bevels, resting at y = 0)
  const lowerGeo = new THREE.ExtrudeGeometry(roundedRectShape(w, d, 0.045), {
    depth: 0.11,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.015,
    bevelSegments: 3,
  });
  lowerGeo.rotateX(-Math.PI / 2);
  const lowerShell = new THREE.Mesh(lowerGeo, materials.medWhitePolymer);
  lowerShell.position.set(0, 0.015, 0);
  lowerShell.castShadow = true;
  lowerShell.receiveShadow = true;
  root.add(lowerShell);

  // Red mid-seal gasket strip
  const gasketGeo = new THREE.ExtrudeGeometry(
    roundedRectShape(w + 0.014, d + 0.014, 0.048),
    {
      depth: 0.018,
      bevelEnabled: false,
    },
  );
  gasketGeo.rotateX(-Math.PI / 2);
  const gasket = new THREE.Mesh(gasketGeo, materials.medRedAccent);
  gasket.position.set(0, 0.125, 0);
  root.add(gasket);

  // 2. Interior Medical Supplies (revealed cleanly when exploded)
  const trayGroup = new THREE.Group();
  trayGroup.position.set(0, 0.085, 0);

  // Two sterile gauze bandage rolls
  const rollGeo = new THREE.CylinderGeometry(0.042, 0.042, 0.14, 18);
  rollGeo.rotateZ(Math.PI / 2);
  const roll1 = new THREE.Mesh(rollGeo, materials.medWhitePolymer);
  roll1.position.set(-0.12, 0.025, -0.07);
  trayGroup.add(roll1);

  const roll2 = new THREE.Mesh(rollGeo, materials.medWhitePolymer);
  roll2.position.set(-0.12, 0.025, 0.04);
  trayGroup.add(roll2);

  // Antiseptic bottle
  const bottle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.036, 0.036, 0.14, 16),
    materials.medBlueFluid,
  );
  bottle.rotation.z = Math.PI / 2;
  bottle.position.set(0.11, 0.025, -0.06);
  trayGroup.add(bottle);

  // Syringe
  const syringeBody = new THREE.Mesh(
    new THREE.CylinderGeometry(0.016, 0.016, 0.16, 14),
    materials.medBottleGlass,
  );
  syringeBody.rotation.z = Math.PI / 2;
  syringeBody.position.set(0.1, 0.02, 0.07);
  trayGroup.add(syringeBody);

  const plunger = new THREE.Mesh(
    new THREE.CylinderGeometry(0.008, 0.008, 0.07, 10),
    materials.medRedAccent,
  );
  plunger.rotation.z = Math.PI / 2;
  plunger.position.set(0.19, 0.02, 0.07);
  trayGroup.add(plunger);

  root.add(trayGroup);
  addExplode(explodeParts, trayGroup, 0, 0.14, 0);

  // 3. Upper Lid Group
  const lidGroup = new THREE.Group();
  lidGroup.position.set(0, 0.143, 0);

  const lidGeo = new THREE.ExtrudeGeometry(roundedRectShape(w, d, 0.045), {
    depth: 0.065,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.015,
    bevelSegments: 3,
  });
  lidGeo.rotateX(-Math.PI / 2);
  const lidMesh = new THREE.Mesh(lidGeo, materials.medWhitePolymer);
  lidMesh.castShadow = true;
  lidMesh.receiveShadow = true;
  lidGroup.add(lidMesh);

  // Top Red Cross Emblem Plate + Raised 3D Red Cross
  const emblemPlate = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.008, 0.22),
    materials.medCrossPlate,
  );
  emblemPlate.position.set(0, 0.081, 0);
  lidGroup.add(emblemPlate);

  const crossV = new THREE.Mesh(
    new THREE.BoxGeometry(0.046, 0.01, 0.15),
    materials.medRedAccent,
  );
  crossV.position.set(0, 0.084, 0);
  lidGroup.add(crossV);

  const crossH = new THREE.Mesh(
    new THREE.BoxGeometry(0.15, 0.01, 0.046),
    materials.medRedAccent,
  );
  crossH.position.set(0, 0.084, 0);
  lidGroup.add(crossH);

  root.add(lidGroup);
  addExplode(explodeParts, lidGroup, 0, 0.34, 0);

  // 4. Twin Front Snap-Latches (+Z)
  const latchesGroup = new THREE.Group();
  const latchGeo = new THREE.BoxGeometry(0.08, 0.075, 0.026);
  for (const lx of [-0.15, 0.15]) {
    const latch = new THREE.Mesh(latchGeo, materials.medRedAccent);
    latch.position.set(lx, 0.14, d * 0.5 + 0.016);
    latch.castShadow = true;
    latchesGroup.add(latch);
  }
  root.add(latchesGroup);
  addExplode(explodeParts, latchesGroup, 0, 0.05, 0.16);

  // 5. Ergonomic Carry Handle (front +Z)
  const handleCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.095, 0.11, d * 0.5 + 0.015),
    new THREE.Vector3(-0.085, 0.11, d * 0.5 + 0.082),
    new THREE.Vector3(0.085, 0.11, d * 0.5 + 0.082),
    new THREE.Vector3(0.095, 0.11, d * 0.5 + 0.015),
  ]);
  const handle = new THREE.Mesh(
    new THREE.TubeGeometry(handleCurve, 18, 0.014, 10, false),
    materials.rubberMatte,
  );
  handle.castShadow = true;
  root.add(handle);
  addExplode(explodeParts, handle, 0, 0, 0.2);

  // 6. Rubber Corner Bumpers (4 corners)
  const bumperGeo = new THREE.BoxGeometry(0.055, 0.19, 0.055);
  for (const bx of [-w * 0.5, w * 0.5]) {
    for (const bz of [-d * 0.5, d * 0.5]) {
      const bumper = new THREE.Mesh(bumperGeo, materials.rubberMatte);
      bumper.position.set(bx * 0.96, 0.105, bz * 0.96);
      root.add(bumper);
    }
  }

  return { root, explodeParts };
}
