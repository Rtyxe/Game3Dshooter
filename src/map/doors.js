import * as THREE from 'three';
import { resolveShutterWoodMaterial } from './shutters.js';

/**
 * Detailed Procedural Doors & Shop Roll-Shutters (src/map/doors.js)
 * Types: 'wood_panel' | 'iron_riveted' | 'roll_shutter' | 'garage_gate' | 'arched_entry'
 */

export const DOOR_TYPES = [
  'wood_panel',
  'iron_riveted',
  'roll_shutter',
  'garage_gate',
  'arched_entry',
];

export function buildDetailedDoor(spec = {}, matLib, disposables = []) {
  const {
    type = 'wood_panel',
    w = 1.32,
    h = 2.38,
    recessDepth = 0.36,
    color = 'wood',
    openAngle = 0.0,
    rollOpenRatio = 0.25,
    hasCanopy = false,
    hasPlaque = true,
    plaqueText = '42',
  } = spec;

  const group = new THREE.Group();
  group.name = `Door_${type}`;

  const jambMat = matLib.darkJambMat || matLib.corniceMat;
  const sillMat = matLib.sillStoneMat || matLib.plinthMat;
  const woodMat = resolveShutterWoodMaterial(color, matLib);
  const ironMat = matLib.wroughtIronMat;
  const steelMat = matLib.cleanSteelMat;
  const brassMat = matLib.brassMat || matLib.cleanSteelMat;

  const addBox = (bw, bh, bd, x, y, z, mat, rx = 0, ry = 0, rz = 0) => {
    const geo = new THREE.BoxGeometry(bw, bh, bd);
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

  // 1. Stone Threshold & Exterior Entry Step
  addBox(w + 0.34, 0.1, recessDepth + 0.38, 0, 0.05, -recessDepth * 0.5 + 0.14, sillMat);
  addBox(w + 0.48, 0.07, 0.34, 0, 0.035, 0.24, matLib.plinthMat);

  // 2. Deep Recessed Dark Stone Jambs & Lintel / Voussoirs (inset inside revealBucket)
  const jambThick = 0.095;
  const innerDoorDepth = Math.max(0.12, recessDepth - 0.02);
  addBox(jambThick, h - 0.02, innerDoorDepth, -w * 0.5 + jambThick * 0.5 + 0.008, h * 0.5 - 0.01, -recessDepth * 0.5 - 0.01, jambMat);
  addBox(jambThick, h - 0.02, innerDoorDepth, w * 0.5 - jambThick * 0.5 - 0.008, h * 0.5 - 0.01, -recessDepth * 0.5 - 0.01, jambMat);

  if (type === 'arched_entry') {
    const archH = 0.34;
    const segments = 9;
    const r = w * 0.45;
    for (let i = 0; i < segments; i++) {
      const a = Math.PI * (0.08 + (i / (segments - 1)) * 0.84);
      const isKey = i === Math.floor(segments / 2);
      addBox(
        isKey ? 0.15 : 0.13,
        isKey ? 0.2 : 0.17,
        recessDepth + 0.03,
        Math.cos(a) * r,
        h - 0.3 + Math.sin(a) * archH,
        -recessDepth * 0.5 + 0.015,
        isKey ? matLib.corniceMat || sillMat : sillMat,
        0,
        0,
        a - Math.PI * 0.5,
      );
    }
  } else {
    addBox(w + 0.28, 0.19, recessDepth + 0.1, 0, h + 0.05, -recessDepth * 0.5 + 0.04, sillMat);
  }

  // Dark room shadow backing behind door leaf (visible when door is ajar or roll-shutter raised)
  addBox(w - 0.16, h - 0.1, 0.04, 0, h * 0.5, -recessDepth + 0.04, matLib.interiorRoomDarkMat);

  const leafZ = -recessDepth * 0.62;
  const leafW = w - jambThick * 2 - 0.02;
  const leafH = h - 0.14;

  // 3. Door Leaf Construction by Type
  if (type === 'roll_shutter') {
    // Overhead cylindrical drum housing + side steel guide tracks
    addBox(w + 0.18, 0.3, 0.32, 0, h - 0.14, leafZ + 0.12, matLib.pipeSteelMat);
    addBox(0.065, leafH, 0.08, -w * 0.5 + 0.09, leafH * 0.5 + 0.08, leafZ + 0.02, ironMat);
    addBox(0.065, leafH, 0.08, w * 0.5 - 0.09, leafH * 0.5 + 0.08, leafZ + 0.02, ironMat);

    const closedH = Math.max(0.45, leafH * (1 - THREE.MathUtils.clamp(rollOpenRatio, 0, 0.88)));
    const slatPitch = 0.12;
    const slats = Math.max(4, Math.floor(closedH / slatPitch));
    const shutterBaseY = h - 0.28 - closedH;
    const slatMat = color === 'blue' ? matLib.blueShutterMat : matLib.rustySteelMat;

    for (let s = 0; s < slats; s++) {
      const sy = shutterBaseY + (s + 0.5) * (closedH / slats);
      addBox(leafW, closedH / slats - 0.012, 0.036, 0, sy, leafZ + (s % 2 === 0 ? 0.008 : -0.004), slatMat);
    }
    // Heavy bottom T-bar & padlock clasps
    addBox(leafW + 0.04, 0.08, 0.065, 0, shutterBaseY + 0.04, leafZ + 0.012, ironMat);
    addBox(0.06, 0.08, 0.04, -leafW * 0.32, shutterBaseY + 0.04, leafZ + 0.05, brassMat);
    addBox(0.06, 0.08, 0.04, leafW * 0.32, shutterBaseY + 0.04, leafZ + 0.05, brassMat);
  } else if (type === 'garage_gate') {
    // Twin outward-swinging heavy industrial double leaves with diagonal steel bracing
    for (const side of [-1, 1]) {
      const wingPivot = new THREE.Group();
      wingPivot.position.set(side * (leafW * 0.5), 0.1, leafZ);
      wingPivot.rotation.y = side < 0 ? openAngle : -openAngle * 0.5;
      group.add(wingPivot);

      const ww = leafW * 0.49;
      const dx = side < 0 ? ww * 0.5 : -ww * 0.5;
      const wingMesh = new THREE.Mesh(new THREE.BoxGeometry(ww, leafH, 0.06), matLib.oliveShutterMat || matLib.rustySteelMat);
      wingMesh.position.set(dx, leafH * 0.5, 0);
      wingMesh.castShadow = true;
      wingMesh.receiveShadow = true;
      wingPivot.add(wingMesh);
      disposables.push(wingMesh.geometry);

      // Steel perimeter angle frame + horizontal ribs + rivets
      for (const ry of [0.16, leafH * 0.5, leafH - 0.16]) {
        const rib = new THREE.Mesh(new THREE.BoxGeometry(ww * 0.96, 0.06, 0.08), ironMat);
        rib.position.set(dx, ry, 0.005);
        wingPivot.add(rib);
        disposables.push(rib.geometry);
      }
      // Center slide bolt
      if (side === -1) {
        const bolt = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.04, 0.04), steelMat);
        bolt.position.set(ww - 0.05, leafH * 0.46, 0.045);
        wingPivot.add(bolt);
        disposables.push(bolt.geometry);
      }
    }
  } else {
    // Single hinged door leaf (wood_panel, iron_riveted, or arched_entry)
    const leafPivot = new THREE.Group();
    leafPivot.position.set(-leafW * 0.5, 0.1, leafZ);
    leafPivot.rotation.y = openAngle;
    group.add(leafPivot);

    const doorMat = type === 'iron_riveted' ? matLib.rustySteelMat : woodMat;
    const leafGeo = new THREE.BoxGeometry(leafW, leafH, 0.065);
    const leaf = new THREE.Mesh(leafGeo, doorMat);
    leaf.position.set(leafW * 0.5, leafH * 0.5, 0);
    leaf.castShadow = true;
    leaf.receiveShadow = true;
    leafPivot.add(leaf);
    disposables.push(leafGeo);

    // Raised/recessed panels or iron rivet bands
    if (type === 'iron_riveted') {
      const bandGeo = new THREE.BoxGeometry(leafW * 0.94, 0.075, 0.082);
      const rivetGeo = new THREE.SphereGeometry(0.015, 6, 6);
      disposables.push(bandGeo, rivetGeo);
      for (const ry of [0.28, leafH * 0.52, leafH - 0.28]) {
        const band = new THREE.Mesh(bandGeo, ironMat);
        band.position.set(leafW * 0.5, ry, 0.006);
        leafPivot.add(band);
        for (let rx = 0.12; rx <= leafW - 0.12; rx += 0.18) {
          const riv = new THREE.Mesh(rivetGeo, steelMat);
          riv.position.set(rx, ry, 0.048);
          leafPivot.add(riv);
        }
      }
      // Small barred peephole grille
      const peep = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.26, 0.085), ironMat);
      peep.position.set(leafW * 0.5, leafH * 0.72, 0.008);
      leafPivot.add(peep);
      disposables.push(peep.geometry);
    } else {
      // Classic wooden recessed moldings + 2-column raised panels
      const panelGeo = new THREE.BoxGeometry(leafW * 0.34, leafH * 0.32, 0.025);
      disposables.push(panelGeo);
      for (const px of [leafW * 0.28, leafW * 0.72]) {
        for (const py of [leafH * 0.27, leafH * 0.68]) {
          const panel = new THREE.Mesh(panelGeo, woodMat);
          panel.position.set(px, py, 0.036);
          panel.castShadow = true;
          leafPivot.add(panel);
        }
      }
    }

    // Iron hinge barrels on left stile + brass lever handle & lock escutcheon on right stile
    const hingeGeo = new THREE.CylinderGeometry(0.018, 0.018, 0.12, 8);
    disposables.push(hingeGeo);
    for (const hy of [0.35, leafH * 0.5, leafH - 0.35]) {
      const hg = new THREE.Mesh(hingeGeo, ironMat);
      hg.position.set(0.01, hy, 0.036);
      leafPivot.add(hg);
    }

    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.18, 0.016), brassMat);
    plate.position.set(leafW - 0.1, leafH * 0.44, 0.04);
    const lever = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.024, 0.045), brassMat);
    lever.position.set(leafW - 0.14, leafH * 0.46, 0.058);
    leafPivot.add(plate, lever);
    disposables.push(plate.geometry, lever.geometry);
  }

  // 4. Optional Overhead Timber/Corrugated Canopy & House Number Plaque
  if (hasCanopy) {
    addBox(w + 0.55, 0.055, 0.85, 0, h + 0.24, 0.36, woodMat, 0.22);
    for (const sx of [-w * 0.45, w * 0.45]) {
      addBox(0.05, 0.05, 0.68, sx, h + 0.05, 0.3, ironMat, -0.52);
    }
  }

  if (hasPlaque) {
    addBox(0.22, 0.13, 0.02, w * 0.5 + 0.2, h * 0.78, 0.015, ironMat);
    addBox(0.18, 0.09, 0.024, w * 0.5 + 0.2, h * 0.78, 0.018, matLib.blueShutterMat);
    addBox(0.08, 0.035, 0.026, w * 0.5 + 0.2, h * 0.78, 0.02, brassMat);
    group.userData.plaqueText = plaqueText;
  }

  return group;
}
