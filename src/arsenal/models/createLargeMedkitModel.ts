import * as THREE from 'three';
import type { ArsenalMaterials } from '../materials';
import type { ExplodePart } from './createRpgModel';

export interface LargeMedkitModelRig {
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

export function createLargeMedkitModel(
  materials: ArsenalMaterials,
): LargeMedkitModelRig {
  const root = new THREE.Group();
  root.name = 'model_largeMedkit';
  const explodeParts: ExplodePart[] = [];

  const w = 0.94;
  const d = 0.62;

  // 1. Heavy Reinforced Lower Chest (ExtrudeGeometry, grounded at y = 0)
  const lowerGeo = new THREE.ExtrudeGeometry(roundedRectShape(w, d, 0.05), {
    depth: 0.25,
    bevelEnabled: true,
    bevelThickness: 0.02,
    bevelSize: 0.02,
    bevelSegments: 3,
  });
  lowerGeo.rotateX(-Math.PI / 2);
  const lowerChest = new THREE.Mesh(lowerGeo, materials.largeMedOliveCase);
  lowerChest.position.set(0, 0.02, 0);
  lowerChest.castShadow = true;
  lowerChest.receiveShadow = true;
  root.add(lowerChest);

  // Vertical structural ribs on front/back
  const ribGeo = new THREE.BoxGeometry(0.036, 0.23, d + 0.056);
  for (const rx of [-0.32, -0.11, 0.11, 0.32]) {
    const rib = new THREE.Mesh(ribGeo, materials.largeMedOliveCase);
    rib.position.set(rx, 0.145, 0);
    rib.castShadow = true;
    root.add(rib);
  }

  // Front Medical Identification Placard (+Z)
  const frontPlacard = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.19, 0.018),
    materials.largeMedPlate,
  );
  frontPlacard.position.set(0, 0.15, d * 0.5 + 0.024);
  root.add(frontPlacard);

  // Sealed rubber rim gasket
  const gasketGeo = new THREE.ExtrudeGeometry(
    roundedRectShape(w + 0.015, d + 0.015, 0.052),
    {
      depth: 0.024,
      bevelEnabled: false,
    },
  );
  gasketGeo.rotateX(-Math.PI / 2);
  const gasket = new THREE.Mesh(gasketGeo, materials.rubberMatte);
  gasket.position.set(0, 0.275, 0);
  root.add(gasket);

  // 2. Interior Trauma Organizer Tray (revealed when exploded)
  const traumaTray = new THREE.Group();
  traumaTray.position.set(0, 0.21, 0);

  const dividerMat = materials.gunmetalDark;
  const trayBase = new THREE.Mesh(
    new THREE.BoxGeometry(w - 0.1, 0.02, d - 0.1),
    dividerMat,
  );
  traumaTray.add(trayBase);

  // IV Saline Bag / Bottle
  const ivBag = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.055, 0.32),
    materials.medBottleGlass,
  );
  ivBag.position.set(-0.24, 0.04, 0);
  traumaTray.add(ivBag);

  const ivLiquid = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.036, 0.26),
    materials.medBlueFluid,
  );
  ivLiquid.position.set(-0.24, 0.04, 0);
  traumaTray.add(ivLiquid);

  // Defibrillator Module & Twin Paddles
  const defibUnit = new THREE.Mesh(
    new THREE.BoxGeometry(0.26, 0.075, 0.26),
    materials.medRedAccent,
  );
  defibUnit.position.set(0.06, 0.045, -0.06);
  traumaTray.add(defibUnit);

  for (const px of [0.28, 0.36]) {
    const paddle = new THREE.Mesh(
      new THREE.BoxGeometry(0.055, 0.05, 0.14),
      materials.chromeSteel,
    );
    paddle.position.set(px, 0.04, 0.08);
    traumaTray.add(paddle);
  }

  // Bandage packs
  for (let i = 0; i < 3; i++) {
    const pack = new THREE.Mesh(
      new THREE.BoxGeometry(0.11, 0.045, 0.14),
      materials.medWhitePolymer,
    );
    pack.position.set(0.04 + i * 0.13, 0.035, 0.14);
    traumaTray.add(pack);
  }

  root.add(traumaTray);
  addExplode(explodeParts, traumaTray, 0, 0.22, 0);

  // 3. Heavy Armored Upper Lid
  const lidGroup = new THREE.Group();
  lidGroup.position.set(0, 0.3, 0);

  const lidGeo = new THREE.ExtrudeGeometry(roundedRectShape(w, d, 0.05), {
    depth: 0.11,
    bevelEnabled: true,
    bevelThickness: 0.02,
    bevelSize: 0.02,
    bevelSegments: 3,
  });
  lidGeo.rotateX(-Math.PI / 2);
  const lidMesh = new THREE.Mesh(lidGeo, materials.largeMedOliveCase);
  lidMesh.castShadow = true;
  lidMesh.receiveShadow = true;
  lidGroup.add(lidMesh);

  // Recessed white medical top panel + raised red cross
  const topPanel = new THREE.Mesh(
    new THREE.BoxGeometry(0.46, 0.012, 0.34),
    materials.medWhitePolymer,
  );
  topPanel.position.set(0, 0.132, 0);
  lidGroup.add(topPanel);

  const crossV = new THREE.Mesh(
    new THREE.BoxGeometry(0.068, 0.016, 0.23),
    materials.medRedAccent,
  );
  crossV.position.set(0, 0.138, 0);
  lidGroup.add(crossV);

  const crossH = new THREE.Mesh(
    new THREE.BoxGeometry(0.23, 0.016, 0.068),
    materials.medRedAccent,
  );
  crossH.position.set(0, 0.138, 0);
  lidGroup.add(crossH);

  // Reflective white emergency stripes flanking the cross
  for (const sx of [-0.34, 0.34]) {
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(0.055, 0.01, 0.44),
      materials.medWhitePolymer,
    );
    stripe.position.set(sx, 0.132, 0);
    lidGroup.add(stripe);
  }

  root.add(lidGroup);
  addExplode(explodeParts, lidGroup, 0, 0.46, 0);

  // 4. Twin Heavy Steel Clasps (+Z front)
  const claspsGroup = new THREE.Group();
  for (const cx of [-0.31, 0.31]) {
    const claspBase = new THREE.Mesh(
      new THREE.BoxGeometry(0.09, 0.11, 0.032),
      materials.gunmetalSteel,
    );
    claspBase.position.set(cx, 0.28, d * 0.5 + 0.022);
    claspBase.castShadow = true;
    claspsGroup.add(claspBase);

    const claspLever = new THREE.Mesh(
      new THREE.BoxGeometry(0.065, 0.045, 0.018),
      materials.medRedAccent,
    );
    claspLever.position.set(cx, 0.25, d * 0.5 + 0.042);
    claspsGroup.add(claspLever);
  }
  root.add(claspsGroup);
  addExplode(explodeParts, claspsGroup, 0, 0.05, 0.2);

  // 5. Side Drop-Down Steel Carry Handles (-X and +X)
  for (const side of [-1, 1]) {
    const handleGroup = new THREE.Group();
    const hx = side * (w * 0.5 + 0.02);

    const bracket = new THREE.Mesh(
      new THREE.BoxGeometry(0.024, 0.075, 0.22),
      materials.gunmetalSteel,
    );
    bracket.position.set(hx, 0.22, 0);
    handleGroup.add(bracket);

    const hCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(hx, 0.22, -0.09),
      new THREE.Vector3(hx + side * 0.065, 0.14, -0.07),
      new THREE.Vector3(hx + side * 0.065, 0.14, 0.07),
      new THREE.Vector3(hx, 0.22, 0.09),
    ]);
    const bar = new THREE.Mesh(
      new THREE.TubeGeometry(hCurve, 16, 0.014, 10, false),
      materials.rubberMatte,
    );
    bar.castShadow = true;
    handleGroup.add(bar);

    root.add(handleGroup);
    addExplode(explodeParts, handleGroup, side * 0.2, 0, 0);
  }

  // 6. Heavy Corner Armor Guards & Pressure Valve
  const cornerGeo = new THREE.BoxGeometry(0.08, 0.42, 0.08);
  for (const cx of [-w * 0.5, w * 0.5]) {
    for (const cz of [-d * 0.5, d * 0.5]) {
      const guard = new THREE.Mesh(cornerGeo, materials.rubberMatte);
      guard.position.set(cx * 0.96, 0.215, cz * 0.96);
      root.add(guard);
    }
  }

  const valve = new THREE.Mesh(
    new THREE.CylinderGeometry(0.026, 0.026, 0.024, 16),
    materials.brass,
  );
  valve.rotation.x = Math.PI / 2;
  valve.position.set(-0.26, 0.09, d * 0.5 + 0.02);
  root.add(valve);

  return { root, explodeParts };
}
