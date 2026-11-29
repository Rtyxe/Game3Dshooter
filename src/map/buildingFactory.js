import * as THREE from 'three';
import { seededRand } from './textures.js';
import {
  addBuildingArchitecturalTrim,
  addWallMicroDamageAndRelief,
  buildFacadeWallFace,
  mergeGroupMeshesByMaterial,
  mergeWallBucketToMesh,
  pushScaledBox,
} from './walls.js';
import { buildDetailedWindow } from './windows.js';
import { buildDetailedDoor } from './doors.js';
import { buildAnchoredBalcony } from './balconies.js';
import { buildBuildingRoof } from './roofs.js';

/**
 * Seeded Architectural Building Factory (src/map/buildingFactory.js)
 * Orchestrates 8 distinct Middle-Eastern desert archetypes:
 * 'residential' | 'shop' | 'warehouse' | 'mosque' | 'office' | 'garage' | 'unfinished' | 'courtyard'
 *
 * Guarantees:
 * - Closed 0.5m thick THREE.FrontSide wall shell cut cleanly around every opening
 * - Deep dark stone reveals, plinths, pilasters/quoins/rounded corners, belt courses, dentil cornices
 * - 3-tier LOD structure (wallMesh always visible; lod1TrimGroup; lod0DetailGroup)
 */

export const BUILDING_ARCHETYPES = [
  'residential',
  'shop',
  'warehouse',
  'mosque',
  'office',
  'garage',
  'unfinished',
  'courtyard',
];

export function assignBuildingArchetype(index, spec) {
  if (spec.baseY && spec.baseY > 0) return 'office';
  if (spec.signText && /CAFE|SOUK|MATJAR/i.test(spec.signText)) return 'shop';
  if (spec.signText && /APTS/i.test(spec.signText)) return 'residential';
  if (spec.w >= 18 && spec.d >= 16) return 'warehouse';
  if (index === 11) return 'mosque';
  if (index === 20) return 'unfinished';
  if (index === 14 || index === 18) return 'courtyard';
  const cycle = ['residential', 'shop', 'office', 'garage', 'residential', 'warehouse'];
  return cycle[index % cycle.length];
}

function getSideBasis(side, w, d, baseY) {
  switch (side) {
    case 'N':
      return { span: w, rotY: Math.PI, center: new THREE.Vector3(0, baseY, -d * 0.5) };
    case 'S':
      return { span: w, rotY: 0, center: new THREE.Vector3(0, baseY, d * 0.5) };
    case 'E':
      return { span: d, rotY: Math.PI / 2, center: new THREE.Vector3(w * 0.5, baseY, 0) };
    case 'W':
    default:
      return { span: d, rotY: -Math.PI / 2, center: new THREE.Vector3(-w * 0.5, baseY, 0) };
  }
}

function pickWindowType(archetype, floorIdx, bayIdx, rand) {
  if (archetype === 'shop' && floorIdx === 0) {
    return bayIdx % 2 === 0 ? 'shopfront' : 'roll_window';
  }
  if (archetype === 'warehouse' || archetype === 'garage') {
    return floorIdx === 0 ? (rand() < 0.55 ? 'barred' : 'roll_window') : 'slit';
  }
  if (archetype === 'mosque') {
    return floorIdx >= 1 ? (bayIdx === 1 ? 'round' : 'arched') : 'arched';
  }
  if (archetype === 'unfinished') {
    return rand() < 0.45 ? 'boarded' : 'bricked';
  }
  if (archetype === 'office') {
    return floorIdx === 0 ? 'double' : 'rect';
  }
  const pool = ['rect', 'arched', 'double', 'narrow', 'barred'];
  if (rand() < 0.12) return 'bricked';
  if (rand() < 0.1) return 'boarded';
  return pool[Math.floor(rand() * pool.length)];
}

export function buildProceduralBuilding(spec, index, matLib, signFactory, options = {}) {
  const seed = options.seed ?? 1100 + index * 137;
  const rand = seededRand(seed);
  const archetype = assignBuildingArchetype(index, spec);
  const { x, z } = spec;
  const isElevated = (spec.baseY ?? 0) > 0;
  const microEps = isElevated ? -0.02 : ((index % 5) - 2) * 0.012;
  const w = Math.max(1.5, spec.w + microEps);
  const d = Math.max(1.5, spec.d + (isElevated ? -0.04 : microEps));
  const h = Math.max(1.5, spec.h + (isElevated ? -0.02 : ((index % 5) - 2) * 0.01));
  const baseY = (spec.baseY ?? 0) + (isElevated ? 0.01 : 0);
  const effSpec = { ...spec, w, d, h, baseY };

  const group = new THREE.Group();
  group.name = `Building_${index}_${archetype}`;

  const lod0DetailGroup = new THREE.Group();
  lod0DetailGroup.name = `${group.name}_LOD0`;
  const lod1TrimGroup = new THREE.Group();
  lod1TrimGroup.name = `${group.name}_LOD1`;
  group.add(lod1TrimGroup, lod0DetailGroup);

  const disposables = [];
  const wallBucket = [];
  const revealBucket = [];
  const plinthBucket = [];
  const corniceBucket = [];
  const coreFloorRoofBucket = [];

  const wallMat =
    matLib.wallMaterials[(spec.paletteIndex + index) % matLib.wallMaterials.length] ||
    matLib.wallMaterials[0];
  const wallT = 0.5;

  // Solid bottom & top structural caps (inset inside walls & strictly below roof slab to avoid Z-fighting)
  pushScaledBox(coreFloorRoofBucket, w - 0.62, 0.20, d - 0.62, x, baseY + 0.10, z, 0.2);
  pushScaledBox(coreFloorRoofBucket, w - 0.62, 0.20, d - 0.62, x, baseY + h - 0.34, z, 0.2);

  const floorH = 3.45;
  const numFloors = Math.max(1, Math.min(4, Math.floor((h - 0.6) / floorH)));
  const windowSides = spec.windowSides || ['N', 'S', 'E', 'W'];
  const shutterPalette = ['teal', 'blue', 'olive', 'wood'];
  const defaultColor = spec.shutterColor || shutterPalette[index % shutterPalette.length];

  const sides = ['N', 'S', 'E', 'W'];
  for (const side of sides) {
    const basis = getSideBasis(side, w, d, baseY);
    const faceWorldCenter = new THREE.Vector3(x + basis.center.x, baseY, z + basis.center.z);
    const hasOpeningsOnSide = spec.hasWindows !== false && windowSides.includes(side);
    const openings = [];

    // Ground-floor doorway on primary street-facing side (if baseY === 0 and not blocked)
    const isDoorSide =
      baseY === 0 &&
      ((spec.signSide && spec.signSide === side) ||
        (!spec.signSide && side === (windowSides[0] || 'S'))) &&
      basis.span >= 5.5;

    if (isDoorSide) {
      const doorType =
        archetype === 'shop'
          ? 'roll_shutter'
          : archetype === 'garage' || archetype === 'warehouse'
            ? 'garage_gate'
            : archetype === 'mosque'
              ? 'arched_entry'
              : rand() < 0.45
                ? 'iron_riveted'
                : 'wood_panel';
      const doorW = doorType === 'garage_gate' ? 2.5 : doorType === 'roll_shutter' ? 2.25 : 1.32;
      const doorH = doorType === 'garage_gate' ? 2.65 : 2.38;
      const doorX = basis.span > 10 ? -basis.span * 0.22 : 0;

      openings.push({ cx: doorX, cy: doorH * 0.5, w: doorW, h: doorH });

      const door = buildDetailedDoor(
        {
          type: doorType,
          w: doorW,
          h: doorH,
          recessDepth: wallT - 0.08,
          color: defaultColor,
          openAngle: doorType === 'wood_panel' && rand() < 0.35 ? 0.36 : 0,
          rollOpenRatio: 0.22 + rand() * 0.35,
          hasCanopy: archetype === 'shop' || rand() < 0.45,
          hasPlaque: true,
          plaqueText: `${10 + index * 3}`,
        },
        matLib,
        disposables,
      );
      door.position.set(doorX, 0, 0);
      const doorAnchor = new THREE.Group();
      doorAnchor.position.copy(faceWorldCenter);
      doorAnchor.rotation.y = basis.rotY;
      doorAnchor.add(door);
      lod1TrimGroup.add(doorAnchor);
    }

    // Balcony on floor 1 if specified
    const hasBalconyHere = spec.hasBalcony === side && h >= 7.5 && basis.span >= 7.0;
    if (hasBalconyHere) {
      const balW = Math.min(3.4, basis.span * 0.42);
      const balY = floorH + 0.1;
      // Cutout for balcony doorway
      openings.push({ cx: 0, cy: balY + 1.15, w: Math.min(1.16, balW * 0.45), h: 2.15 });

      const bal = buildAnchoredBalcony(
        {
          width: balW,
          depth: 1.25,
          hasDoor: true,
          hasAwning: rand() < 0.6,
          hasPots: true,
          hasLaundry: rand() < 0.65,
          color: defaultColor,
        },
        matLib,
        disposables,
      );
      bal.position.set(0, balY, 0);
      const balAnchor = new THREE.Group();
      balAnchor.position.copy(faceWorldCenter);
      balAnchor.rotation.y = basis.rotY;
      balAnchor.add(bal);
      lod0DetailGroup.add(balAnchor);
    }

    // Windows per floor
    if (hasOpeningsOnSide && basis.span >= 4.2) {
      const baySpacing = archetype === 'warehouse' ? 4.2 : 3.25;
      const bays = Math.max(1, Math.min(5, Math.floor((basis.span - 1.8) / baySpacing)));

      for (let f = 0; f < numFloors; f++) {
        const floorCy = f * floorH + 1.95;
        if (floorCy + 0.85 > h - 0.45) continue;

        for (let b = 0; b < bays; b++) {
          const bx = bays === 1 ? 0 : -((bays - 1) * baySpacing) * 0.5 + b * baySpacing;

          // Skip overlapping existing door or balcony door cutouts
          const collides = openings.some(
            (op) => Math.abs(op.cx - bx) < op.w * 0.5 + 0.95 && Math.abs(op.cy - floorCy) < op.h * 0.5 + 0.95,
          );
          if (collides) continue;

          const winType = pickWindowType(archetype, f, b, rand);
          const winW =
            winType === 'shopfront'
              ? 2.15
              : winType === 'double'
                ? 1.75
                : winType === 'narrow' || winType === 'slit'
                  ? 0.65
                  : winType === 'round'
                    ? 0.95
                    : 1.15;
          const winH =
            winType === 'round'
              ? 0.95
              : winType === 'slit'
                ? 0.85
                : winType === 'shopfront'
                  ? 1.78
                  : 1.44;

          openings.push({ cx: bx, cy: floorCy, w: winW, h: winH });

          const shutterStates = ['closed', 'ajar', 'wide_open', 'hanging', 'detached'];
          const sLeft = shutterStates[Math.floor(rand() * shutterStates.length)];
          const sRight = shutterStates[Math.floor(rand() * shutterStates.length)];
          const glassPool = ['dusty', 'dusty', 'cracked', 'broken'];
          const glassState = glassPool[Math.floor(rand() * glassPool.length)];

          const win = buildDetailedWindow(
            {
              type: winType,
              w: winW,
              h: winH,
              recessDepth: wallT - 0.1,
              frameColor: defaultColor,
              shutterColor: defaultColor,
              shutterLeftState: sLeft,
              shutterRightState: sRight,
              hasShutters: f >= 0 && rand() < 0.78,
              hasGrille: f === 0 && (winType === 'barred' || rand() < 0.45),
              hasAC: f >= 1 && rand() < 0.34,
              hasAwning: f === 0 && rand() < 0.25,
              hasPots: f >= 1 && rand() < 0.22,
              glassState,
              use3DRoom: f === 0,
              openSash: rand() < 0.3,
              seed: seed + f * 37 + b * 19 + side.charCodeAt(0),
            },
            matLib,
            disposables,
          );
          win.position.set(bx, floorCy, 0);

          const winAnchor = new THREE.Group();
          winAnchor.position.copy(faceWorldCenter);
          winAnchor.rotation.y = basis.rotY;
          winAnchor.add(win);

          if (f === 0 || b % 2 === 0) lod0DetailGroup.add(winAnchor);
          else lod1TrimGroup.add(winAnchor);
        }
      }
    }

    // Butt-joint E/W wall shells cleanly inside N/S shells so corners never share coplanar faces
    const isEWWall = side === 'E' || side === 'W';
    const wallSpan = isEWWall ? Math.max(0.5, basis.span - wallT * 2) : basis.span;
    const clampedOpenings = openings.filter((op) => Math.abs(op.cx) + op.w * 0.5 <= wallSpan * 0.5 - 0.15);

    // Build closed solid 0.5m single-sided wall around all openings on this face
    buildFacadeWallFace({
      span: wallSpan,
      wallH: h,
      wallT,
      openings: clampedOpenings,
      faceCenter: faceWorldCenter,
      rotY: basis.rotY,
      wallBucket,
      revealBucket,
    });

    // Optional shop awning & overhead painted sign board
    if (spec.hasAwning === side && basis.span >= 5.0) {
      const awnMat = matLib.awningMaterials[index % matLib.awningMaterials.length];
      const awnGeo = new THREE.BoxGeometry(Math.min(basis.span - 1.2, 6.2), 0.06, 1.35);
      const awn = new THREE.Mesh(awnGeo, awnMat);
      awn.position.set(0, 3.05, 0.65);
      awn.rotation.x = 0.26;
      awn.castShadow = true;
      const awnAnchor = new THREE.Group();
      awnAnchor.position.copy(faceWorldCenter);
      awnAnchor.rotation.y = basis.rotY;
      awnAnchor.add(awn);
      lod1TrimGroup.add(awnAnchor);
      disposables.push(awnGeo);
    }

    if (spec.signText && spec.signSide === side && signFactory) {
      const sMat = signFactory(spec.signText);
      const sGeo = new THREE.BoxGeometry(Math.min(basis.span - 1.5, 4.4), 0.82, 0.12);
      const sMesh = new THREE.Mesh(sGeo, sMat);
      sMesh.position.set(0, Math.min(h - 0.85, 3.65), 0.08);
      sMesh.castShadow = true;
      const signAnchor = new THREE.Group();
      signAnchor.position.copy(faceWorldCenter);
      signAnchor.rotation.y = basis.rotY;
      signAnchor.add(sMesh);
      lod1TrimGroup.add(signAnchor);
      disposables.push(sGeo);
    }
  }

  // Architectural stone plinths, corner quoins/pilasters/rounded piers, belt courses & dentil cornices
  addBuildingArchitecturalTrim({
    spec: effSpec,
    archetype,
    index,
    plinthBucket,
    corniceBucket,
    wallBucket,
    rand,
  });

  // Protruding masonry blocks, spalled brick craters, cracks & rebar in LOD0
  addWallMicroDamageAndRelief({
    spec: effSpec,
    archetype,
    matLib,
    rand,
    lod0Group: lod0DetailGroup,
    disposables,
  });

  // Merge primary structural buckets cleanly
  const wallMesh = mergeWallBucketToMesh(wallBucket, wallMat, group, disposables, {
    meshName: `${group.name}_walls`,
    isWallMesh: true,
  });
  mergeWallBucketToMesh(revealBucket, matLib.darkJambMat || matLib.corniceMat, group, disposables, {
    meshName: `${group.name}_reveals`,
    isWallMesh: true,
  });
  mergeWallBucketToMesh(coreFloorRoofBucket, wallMat, group, disposables, {
    meshName: `${group.name}_core`,
    isWallMesh: true,
  });
  mergeWallBucketToMesh(plinthBucket, matLib.plinthMat, lod1TrimGroup, disposables, {
    meshName: `${group.name}_plinth`,
  });
  mergeWallBucketToMesh(corniceBucket, matLib.corniceMat, lod1TrimGroup, disposables, {
    meshName: `${group.name}_cornice`,
  });

  // Roof superstructure (parapet, gutter/downspout, tanks, ducts, chimneys, masts, mosque dome)
  const roofGroup = buildBuildingRoof(effSpec, archetype, matLib, { seed, index, disposables });
  lod1TrimGroup.add(roofGroup);

  // Merge all static sub-meshes (windows, shutters, doors, balconies, roof trim) by material per LOD tier
  mergeGroupMeshesByMaterial(lod1TrimGroup, disposables, `${group.name}_LOD1`);
  mergeGroupMeshesByMaterial(lod0DetailGroup, disposables, `${group.name}_LOD0`);

  // Fine LOD0 details (window grilles, shutters, flowerpots, spalled chips) don't need to bloat the sun shadow map
  lod0DetailGroup.traverse((obj) => {
    if (obj.isMesh) {
      obj.castShadow = false;
    }
  });

  const center = new THREE.Vector3(x, baseY + h * 0.5, z);
  const radius = Math.hypot(w * 0.5, h * 0.5, d * 0.5);

  return {
    group,
    archetype,
    seed,
    wallMesh,
    wallCoreMesh: wallMesh,
    lod0DetailGroup,
    lod1TrimGroup,
    center,
    radius,
    disposables,
  };
}
