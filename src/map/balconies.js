import * as THREE from 'three';
import { buildDetailedDoor } from './doors.js';

/**
 * Anchored Cantilevered Desert Balconies (src/map/balconies.js)
 * - Concrete slab on sculpted stepped stone corbel brackets
 * - Wrought-iron balusters, corner newel posts, decorative scroll rings & handrail
 * - Recessed balcony doorway, striped fabric awning, terracotta pots & hanging laundry
 */
export function buildAnchoredBalcony(spec = {}, matLib, disposables = []) {
  const {
    width = 3.2,
    depth = 1.25,
    slabThick = 0.22,
    railHeight = 0.96,
    hasDoor = true,
    hasAwning = false,
    hasPots = true,
    hasLaundry = true,
    color = 'teal',
  } = spec;

  const group = new THREE.Group();
  group.name = 'AnchoredBalcony';

  const concreteMat = matLib.concreteMat;
  const corbelMat = matLib.corniceMat;
  const ironMat = matLib.wroughtIronMat;

  const addBox = (w, h, d, x, y, z, mat, rx = 0, ry = 0, rz = 0) => {
    const geo = new THREE.BoxGeometry(w, h, d);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    if (rx) mesh.rotation.x = rx;
    if (ry) mesh.rotation.y = ry;
    if (rz) mesh.rotation.z = rz;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    disposables.push(geo);
    return mesh;
  };

  // 1. Concrete cantilevered deck + outer stone drip trim (cleanly protruding below slab)
  addBox(width, slabThick, depth, 0, 0, depth * 0.5, concreteMat);
  addBox(width + 0.08, 0.05, depth + 0.06, 0, -slabThick * 0.5 - 0.02, depth * 0.5 + 0.015, corbelMat);

  // 2. Sculpted stepped stone corbels firmly anchored into the wall (z = 0)
  const corbelCount = Math.max(2, Math.round(width / 1.05));
  for (let i = 0; i < corbelCount; i++) {
    const cx = -width * 0.42 + (corbelCount > 1 ? (i / (corbelCount - 1)) * width * 0.84 : width * 0.42);
    addBox(0.22, 0.18, depth * 0.86, cx, -slabThick * 0.5 - 0.09, depth * 0.43, corbelMat);
    addBox(0.2, 0.22, depth * 0.52, cx, -slabThick * 0.5 - 0.25, depth * 0.26, corbelMat);
    addBox(0.18, 0.2, 0.24, cx, -slabThick * 0.5 - 0.42, 0.12, corbelMat);
  }

  // 3. Wrought-iron balustrade: corner newel posts + top handrail + bottom toe rail + balusters + scroll rings
  const railTopY = slabThick * 0.5 + railHeight;
  const railBotY = slabThick * 0.5 + 0.09;
  const frontZ = depth - 0.06;

  addBox(width - 0.06, 0.055, 0.065, 0, railTopY, frontZ, ironMat);
  addBox(width - 0.06, 0.032, 0.036, 0, railBotY, frontZ, ironMat);

  // Side return rails back into the building wall
  for (const sx of [-1, 1]) {
    const sideX = sx * (width * 0.5 - 0.06);
    addBox(0.065, 0.055, depth - 0.06, sideX, railTopY, depth * 0.5, ironMat);
    addBox(0.036, 0.032, depth - 0.06, sideX, railBotY, depth * 0.5, ironMat);
    // Corner newel post anchored into concrete slab
    addBox(0.065, railHeight + 0.08, 0.065, sideX, slabThick * 0.5 + railHeight * 0.5, frontZ, ironMat);
    // Post finial cap
    addBox(0.09, 0.04, 0.09, sideX, railTopY + 0.04, frontZ, ironMat);
  }

  // Front vertical balusters + decorative wrought rings
  const balSpacing = 0.2;
  const balH = railHeight - 0.1;
  const balY = slabThick * 0.5 + railHeight * 0.5;
  const ringGeo = new THREE.TorusGeometry(0.075, 0.012, 6, 12);
  disposables.push(ringGeo);

  for (let bx = -width * 0.5 + 0.22; bx <= width * 0.5 - 0.22; bx += balSpacing) {
    addBox(0.024, balH, 0.024, bx, balY, frontZ, ironMat);
    if (Math.abs(Math.round(bx / balSpacing)) % 3 === 0) {
      const ring = new THREE.Mesh(ringGeo, ironMat);
      ring.position.set(bx, railTopY - 0.14, frontZ);
      group.add(ring);
    }
  }
  for (let bz = 0.22; bz <= depth - 0.22; bz += 0.24) {
    for (const sx of [-1, 1]) {
      addBox(0.024, balH, 0.024, sx * (width * 0.5 - 0.06), balY, bz, ironMat);
    }
  }

  // 4. Recessed Balcony Doorway behind railing
  if (hasDoor) {
    const door = buildDetailedDoor(
      {
        type: 'wood_panel',
        w: Math.min(1.16, width * 0.45),
        h: 2.15,
        recessDepth: 0.34,
        color,
        openAngle: 0.32,
        hasCanopy: false,
        hasPlaque: false,
      },
      matLib,
      disposables,
    );
    door.position.set(0, slabThick * 0.5, 0);
    group.add(door);
  }

  // 5. Optional Sloped Striped Fabric Awning above balcony
  if (hasAwning) {
    const awnMat = matLib.awningMaterials[color === 'blue' ? 3 : color === 'teal' ? 1 : 0];
    addBox(width + 0.16, 0.04, depth * 0.95, 0, slabThick * 0.5 + 2.42, depth * 0.48, awnMat, 0.32);
    for (const sx of [-width * 0.46, width * 0.46]) {
      addBox(0.03, 0.03, depth * 0.82, sx, slabThick * 0.5 + 2.24, depth * 0.42, ironMat, 0.25);
    }
  }

  // 6. Terracotta Flowerpots + Foliage on Balcony Floor
  if (hasPots) {
    const potGeo = new THREE.CylinderGeometry(0.14, 0.095, 0.24, 10);
    const bushGeo = new THREE.DodecahedronGeometry(0.18, 0);
    disposables.push(potGeo, bushGeo);
    for (const px of [-width * 0.36, width * 0.34]) {
      const pot = new THREE.Mesh(potGeo, matLib.terracottaMat);
      pot.position.set(px, slabThick * 0.5 + 0.12, frontZ - 0.2);
      pot.castShadow = true;
      const bush = new THREE.Mesh(bushGeo, matLib.foliageMat);
      bush.position.set(px, slabThick * 0.5 + 0.32, frontZ - 0.2);
      bush.castShadow = true;
      group.add(pot, bush);
    }
  }

  // 7. Hanging Laundry Wire & Draped Cloths
  if (hasLaundry) {
    const lineGeo = new THREE.CylinderGeometry(0.008, 0.008, width * 0.82, 6);
    lineGeo.rotateZ(Math.PI / 2);
    const line = new THREE.Mesh(lineGeo, ironMat);
    line.position.set(0, slabThick * 0.5 + 1.55, frontZ - 0.14);
    group.add(line);
    disposables.push(lineGeo);

    const clothGeo = new THREE.PlaneGeometry(0.36, 0.48, 3, 4);
    const clothColors = [matLib.awningMaterials[2], matLib.awningMaterials[3]];
    for (let c = 0; c < 2; c++) {
      const cloth = new THREE.Mesh(clothGeo, clothColors[c % clothColors.length]);
      cloth.position.set(-0.45 + c * 0.65, slabThick * 0.5 + 1.31, frontZ - 0.14);
      cloth.rotation.x = 0.08;
      cloth.castShadow = true;
      group.add(cloth);
    }
    disposables.push(clothGeo);
  }

  return group;
}
