import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { seededRand } from './textures.js';
import { groundHeightAt } from './streets.js';

/**
 * 86 Distinct Procedural Prop Types organized into Zone-Coherent Clusters (src/map/props.js).
 * Batched via InstancedMesh & merged static buckets for ultra-low draw calls,
 * grounded flush to groundHeightAt(x, z), with contact shadow decals & AABB colliders.
 */

export const PROP_TYPE_CATALOG = [
  // Street & Urban (14)
  'concrete_jersey_barrier', 'concrete_bollard', 'steel_bollard', 'traffic_cone',
  'road_flare_box', 'wooden_sawhorse', 'metal_barricade', 'trash_bin_round',
  'dumpster_green', 'trash_bag_black', 'crushed_cardboard', 'newspaper_stack',
  'electrical_cabinet', 'junction_box_pole',
  // Market / Bazaar / Cafe (18)
  'market_canopy_frame', 'woven_rug_rolled', 'woven_rug_flat', 'spice_sack_open',
  'spice_sack_tied', 'wooden_fruit_crate', 'melon_pile', 'citrus_basket',
  'brass_samovar', 'copper_jug', 'clay_amphora', 'hookah_stand',
  'folding_chair', 'wooden_cafe_table', 'cafe_parasol', 'shop_counter',
  'hanging_lantern', 'scale_balance',
  // T Spawn Logistics (12)
  'wooden_crate_large', 'wooden_crate_small', 'ammo_crate_olive', 'pelican_case',
  'wooden_pallet', 'barrel_rusty', 'barrel_blue', 'barrel_olive',
  'jerrycan_red', 'jerrycan_olive', 'spare_tire_stack', 'cardboard_shipping_box',
  // CT Military Checkpoint (10)
  'sandbag_wall', 'razor_wire_horse', 'portable_floodlight', 'diesel_generator',
  'radio_transceiver_rack', 'field_medkit_case', 'water_cooler_jug', 'steel_locker',
  'weapon_rack_empty', 'checkpoint_stop_sign',
  // A Site Construction (14)
  'brick_pallet', 'cinderblock_stack', 'cement_bag_pallet', 'mortar_bucket',
  'wheelbarrow', 'wooden_cable_reel', 'rebar_bundle', 'steel_i_beam',
  'wooden_ladder', 'step_ladder', 'scaffolding_bay', 'hazard_cone_tall',
  'surveying_tripod', 'concrete_pipe_section',
  // B Site Industrial (10)
  'welding_cart', 'gas_cylinder_red', 'gas_cylinder_blue', 'oil_pan_tray',
  'tool_chest_red', 'workbench_vise', 'drum_pallet_spill', 'pump_manifold',
  'plastic_water_tote', 'hydraulic_jack',
  // Residential & Alley (8)
  'terracotta_planter', 'ceramic_flowerpot', 'wooden_bench', 'laundry_clothesline',
  'plastic_laundry_basket', 'ac_ground_cage', 'milk_crate_stack', 'burlap_tarp_bundle',
];

function pushGeo(bucket, geo, x, y, z, rx = 0, ry = 0, rz = 0) {
  if (rx !== 0) geo.rotateX(rx);
  if (ry !== 0) geo.rotateY(ry);
  if (rz !== 0) geo.rotateZ(rz);
  geo.translate(x, y, z);
  bucket.push(geo);
}

function addInstanceList(geo, mat, items, parent, castShadow = true, receiveShadow = true, devMeta = null) {
  if (!items || items.length === 0) return null;
  const inst = new THREE.InstancedMesh(geo, mat, items.length);
  const dummy = new THREE.Object3D();
  items.forEach((it, idx) => {
    dummy.position.set(it.x, it.y, it.z);
    dummy.rotation.set(it.rx ?? 0, it.ry ?? 0, it.rz ?? 0);
    dummy.scale.set(it.sx ?? 1, it.sy ?? 1, it.sz ?? 1);
    dummy.updateMatrix();
    inst.setMatrixAt(idx, dummy.matrix);
    if (it.color) inst.setColorAt(idx, it.color);
  });
  inst.instanceMatrix.needsUpdate = true;
  if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  inst.computeBoundingSphere();
  inst.castShadow = castShadow;
  inst.receiveShadow = receiveShadow;
  if (devMeta) {
    inst.userData.devInstanceMeta = devMeta;
  }
  parent.add(inst);
  return inst;
}

function mergeBucket(geos, mat, parent, disposables, castShadow = true, receiveShadow = true) {
  if (geos.length === 0) return;
  const nonIdx = geos.map((g) => {
    const ng = g.index ? g.toNonIndexed() : g;
    if (!ng.attributes.uv) {
      ng.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(ng.attributes.position.count * 2), 2));
    }
    return ng;
  });
  const merged = mergeGeometries(nonIdx, false);
  for (const g of geos) g.dispose();
  for (const g of nonIdx) g.dispose();
  if (!merged) return;
  const mesh = new THREE.Mesh(merged, mat);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = receiveShadow;
  parent.add(mesh);
  disposables.push(merged);
}

export function buildProps(texLib, matLib) {
  const group = new THREE.Group();
  group.name = 'PropsGroup';
  const disposables = [];
  const propColliders = [];
  const rand = seededRand(4049);

  // Shared materials for per-prop groups
  const redMat = new THREE.MeshStandardMaterial({ color: '#C8472D', roughness: 0.62, metalness: 0.18 });
  const blueMat = new THREE.MeshStandardMaterial({ color: '#396082', roughness: 0.64, metalness: 0.22 });
  const brassMat = new THREE.MeshStandardMaterial({ color: '#C89E4A', roughness: 0.28, metalness: 0.72 });
  const burlapMat = new THREE.MeshStandardMaterial({ color: '#A88A5A', roughness: 0.95 });
  const terracottaMat = new THREE.MeshStandardMaterial({ color: '#AC5C3C', roughness: 0.88 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: '#DFD8C8', roughness: 0.75 });
  const darkMat = new THREE.MeshStandardMaterial({ color: '#272624', roughness: 0.85, metalness: 0.12 });
  disposables.push(redMat, blueMat, brassMat, burlapMat, terracottaMat, whiteMat, darkMat);

  let woodBucket = [];
  let steelBucket = [];
  let rustBucket = [];
  let concreteBucket = [];
  let redBucket = [];
  let blueBucket = [];
  let tealBucket = [];
  let brassBucket = [];
  let burlapBucket = [];
  let darkBucket = [];
  let terracottaBucket = [];
  let whiteBucket = [];

  const shadowPlanes = [];
  let activeShadowIndices = null;
  let activeColliderId = null;
  let propCounter = 0;

  const addShadow = (x, y, z, sx, sz) => {
    const idx = shadowPlanes.length;
    shadowPlanes.push({ x, y: y + 0.038, z, rx: -Math.PI / 2, sx, sy: sz, sz: 1 });
    if (activeShadowIndices) activeShadowIndices.push(idx);
    return idx;
  };

  // Helper placing each compound prop into its own deletable THREE.Group
  const placePropType = (type, x, z, ry = 0, yOverride = null) => {
    woodBucket = [];
    steelBucket = [];
    rustBucket = [];
    concreteBucket = [];
    redBucket = [];
    blueBucket = [];
    tealBucket = [];
    brassBucket = [];
    burlapBucket = [];
    darkBucket = [];
    terracottaBucket = [];
    whiteBucket = [];
    activeShadowIndices = [];
    activeColliderId = null;

    const y = yOverride ?? groundHeightAt(x, z);
    const cos = Math.cos(ry);
    const sin = Math.sin(ry);
    const wx = (lx, lz) => x + lx * cos + lz * sin;
    const wz = (lx, lz) => z - lx * sin + lz * cos;

    switch (type) {
      case 'concrete_bollard':
        pushGeo(concreteBucket, new THREE.CylinderGeometry(0.14, 0.16, 0.85, 8), x, y + 0.425, z);
        pushGeo(redBucket, new THREE.CylinderGeometry(0.145, 0.145, 0.12, 8), x, y + 0.72, z);
        break;
      case 'steel_bollard':
        pushGeo(rustBucket, new THREE.CylinderGeometry(0.08, 0.09, 0.9, 8), x, y + 0.45, z);
        pushGeo(whiteBucket, new THREE.CylinderGeometry(0.084, 0.084, 0.14, 8), x, y + 0.76, z);
        break;
      case 'traffic_cone':
      case 'hazard_cone_tall': {
        const h = type === 'hazard_cone_tall' ? 0.92 : 0.65;
        pushGeo(darkBucket, new THREE.BoxGeometry(0.38, 0.04, 0.38), x, y + 0.02, z, 0, ry);
        pushGeo(redBucket, new THREE.ConeGeometry(0.15, h, 8), x, y + 0.04 + h * 0.5, z);
        pushGeo(whiteBucket, new THREE.CylinderGeometry(0.085, 0.105, 0.14, 8), x, y + h * 0.55, z);
        break;
      }
      case 'road_flare_box':
        pushGeo(redBucket, new THREE.BoxGeometry(0.4, 0.18, 0.25), x, y + 0.09, z, 0, ry);
        break;
      case 'wooden_sawhorse':
        pushGeo(woodBucket, new THREE.BoxGeometry(1.4, 0.08, 0.12), x, y + 0.82, z, 0, ry);
        for (const sx of [-0.55, 0.55]) {
          for (const sz of [-0.22, 0.22]) {
            pushGeo(woodBucket, new THREE.BoxGeometry(0.07, 0.88, 0.07), wx(sx, sz), y + 0.42, wz(sx, sz), sz > 0 ? -0.22 : 0.22, ry);
          }
        }
        break;
      case 'metal_barricade':
        pushGeo(steelBucket, new THREE.BoxGeometry(1.8, 0.06, 0.06), x, y + 0.95, z, 0, ry);
        pushGeo(redBucket, new THREE.BoxGeometry(1.78, 0.22, 0.05), x, y + 0.78, z, 0, ry);
        for (const sx of [-0.75, 0.75]) {
          pushGeo(steelBucket, new THREE.BoxGeometry(0.06, 0.95, 0.55), wx(sx, 0), y + 0.475, wz(sx, 0), 0, ry);
        }
        break;
      case 'trash_bin_round':
        pushGeo(rustBucket, new THREE.CylinderGeometry(0.28, 0.24, 0.85, 10), x, y + 0.425, z);
        pushGeo(darkBucket, new THREE.CylinderGeometry(0.25, 0.25, 0.06, 10), x, y + 0.86, z);
        break;
      case 'trash_bag_black':
        pushGeo(darkBucket, new THREE.DodecahedronGeometry(0.32, 0), x, y + 0.22, z, 0.2, ry);
        break;
      case 'crushed_cardboard':
      case 'cardboard_shipping_box': {
        const ch = type === 'crushed_cardboard' ? 0.12 : 0.46;
        pushGeo(burlapBucket, new THREE.BoxGeometry(0.55, ch, 0.44), x, y + ch * 0.5, z, 0, ry);
        break;
      }
      case 'newspaper_stack':
        pushGeo(whiteBucket, new THREE.BoxGeometry(0.34, 0.14, 0.26), x, y + 0.07, z, 0, ry);
        break;
      case 'electrical_cabinet':
        pushGeo(steelBucket, new THREE.BoxGeometry(0.95, 1.55, 0.48), x, y + 0.775, z, 0, ry);
        pushGeo(redBucket, new THREE.BoxGeometry(0.18, 0.18, 0.04), wx(0.2, 0.25), y + 1.15, wz(0.2, 0.25), 0, ry);
        addShadow(x, y, z, 1.1, 0.7);
        break;
      case 'junction_box_pole':
        pushGeo(steelBucket, new THREE.CylinderGeometry(0.05, 0.05, 1.6, 6), x, y + 0.8, z);
        pushGeo(steelBucket, new THREE.BoxGeometry(0.45, 0.58, 0.3), x, y + 1.35, z, 0, ry);
        break;
      case 'market_canopy_frame':
        for (const sx of [-1.4, 1.4]) {
          for (const sz of [-0.9, 0.9]) {
            pushGeo(woodBucket, new THREE.BoxGeometry(0.08, 2.3, 0.08), wx(sx, sz), y + 1.15, wz(sx, sz), 0, ry);
          }
        }
        pushGeo(tealBucket, new THREE.BoxGeometry(3.0, 0.05, 2.1), x, y + 2.3, z, 0.12, ry);
        addShadow(x, y, z, 3.0, 2.1);
        break;
      case 'woven_rug_rolled':
        pushGeo(redBucket, new THREE.CylinderGeometry(0.14, 0.14, 1.4, 10), x, y + 0.14, z, Math.PI / 2, ry);
        break;
      case 'woven_rug_flat':
        pushGeo(redBucket, new THREE.BoxGeometry(1.7, 0.024, 1.15), x, y + 0.014, z, 0, ry);
        pushGeo(tealBucket, new THREE.BoxGeometry(1.25, 0.032, 0.72), x, y + 0.024, z, 0, ry);
        break;
      case 'spice_sack_open':
      case 'spice_sack_tied':
        pushGeo(burlapBucket, new THREE.CylinderGeometry(0.24, 0.28, 0.58, 9), x, y + 0.29, z);
        if (type === 'spice_sack_open') {
          pushGeo(redBucket, new THREE.ConeGeometry(0.21, 0.16, 8), x, y + 0.62, z);
        } else {
          pushGeo(burlapBucket, new THREE.SphereGeometry(0.12, 6, 5), x, y + 0.62, z);
        }
        break;
      case 'wooden_fruit_crate':
      case 'melon_pile':
      case 'citrus_basket':
        pushGeo(woodBucket, new THREE.BoxGeometry(0.72, 0.34, 0.52), x, y + 0.17, z, 0, ry);
        for (let m = 0; m < 4; m++) {
          const bucket = type === 'citrus_basket' ? redBucket : tealBucket;
          pushGeo(bucket, new THREE.SphereGeometry(0.11, 7, 5), wx((m - 1.5) * 0.14, (m % 2 - 0.5) * 0.12), y + 0.38, wz((m - 1.5) * 0.14, (m % 2 - 0.5) * 0.12));
        }
        break;
      case 'brass_samovar':
      case 'copper_jug':
      case 'clay_amphora':
      case 'hookah_stand': {
        const b = type === 'clay_amphora' ? terracottaBucket : brassBucket;
        pushGeo(b, new THREE.CylinderGeometry(0.12, 0.18, 0.52, 9), x, y + 0.26, z);
        pushGeo(b, new THREE.SphereGeometry(0.16, 8, 6), x, y + 0.35, z);
        pushGeo(b, new THREE.CylinderGeometry(0.06, 0.09, 0.22, 8), x, y + 0.58, z);
        break;
      }
      case 'folding_chair':
        pushGeo(woodBucket, new THREE.BoxGeometry(0.46, 0.05, 0.44), x, y + 0.45, z, 0, ry);
        pushGeo(woodBucket, new THREE.BoxGeometry(0.46, 0.48, 0.05), wx(0, -0.2), y + 0.72, wz(0, -0.2), 0, ry);
        for (const sx of [-0.19, 0.19]) {
          for (const sz of [-0.18, 0.18]) {
            pushGeo(steelBucket, new THREE.BoxGeometry(0.04, 0.45, 0.04), wx(sx, sz), y + 0.225, wz(sx, sz), 0, ry);
          }
        }
        break;
      case 'wooden_cafe_table':
      case 'shop_counter': {
        const tw = type === 'shop_counter' ? 1.8 : 1.05;
        const td = type === 'shop_counter' ? 0.72 : 0.95;
        const th = type === 'shop_counter' ? 0.95 : 0.78;
        pushGeo(woodBucket, new THREE.BoxGeometry(tw, 0.07, td), x, y + th, z, 0, ry);
        for (const sx of [-tw * 0.42, tw * 0.42]) {
          for (const sz of [-td * 0.4, td * 0.4]) {
            pushGeo(woodBucket, new THREE.BoxGeometry(0.07, th, 0.07), wx(sx, sz), y + th * 0.5, wz(sx, sz), 0, ry);
          }
        }
        addShadow(x, y, z, tw, td);
        break;
      }
      case 'cafe_parasol':
        pushGeo(woodBucket, new THREE.CylinderGeometry(0.04, 0.04, 2.4, 7), x, y + 1.2, z);
        pushGeo(tealBucket, new THREE.ConeGeometry(1.35, 0.45, 8), x, y + 2.35, z);
        break;
      case 'hanging_lantern':
        pushGeo(brassBucket, new THREE.CylinderGeometry(0.12, 0.09, 0.28, 6), x, y + 0.2, z);
        break;
      case 'scale_balance':
        pushGeo(brassBucket, new THREE.CylinderGeometry(0.03, 0.06, 0.38, 6), x, y + 0.19, z);
        pushGeo(brassBucket, new THREE.BoxGeometry(0.36, 0.03, 0.03), x, y + 0.36, z, 0, ry);
        break;
      case 'pelican_case':
      case 'field_medkit_case':
        pushGeo(type === 'field_medkit_case' ? whiteBucket : darkBucket, new THREE.BoxGeometry(0.68, 0.28, 0.48), x, y + 0.14, z, 0, ry);
        if (type === 'field_medkit_case') {
          pushGeo(redBucket, new THREE.BoxGeometry(0.18, 0.024, 0.06), x, y + 0.295, z, 0, ry);
          pushGeo(redBucket, new THREE.BoxGeometry(0.06, 0.024, 0.18), x, y + 0.295, z, 0, ry);
        }
        break;
      case 'wooden_pallet':
        pushGeo(woodBucket, new THREE.BoxGeometry(1.2, 0.14, 1.0), x, y + 0.07, z, 0, ry);
        break;
      case 'jerrycan_red':
      case 'jerrycan_olive':
        pushGeo(type === 'jerrycan_red' ? redBucket : tealBucket, new THREE.BoxGeometry(0.18, 0.46, 0.34), x, y + 0.23, z, 0, ry);
        break;
      case 'spare_tire_stack':
        for (let t = 0; t < 3; t++) {
          pushGeo(darkBucket, new THREE.TorusGeometry(0.32, 0.12, 7, 14), x, y + 0.12 + t * 0.23, z, Math.PI / 2);
        }
        addShadow(x, y, z, 0.9, 0.9);
        break;
      case 'razor_wire_horse':
        pushGeo(woodBucket, new THREE.BoxGeometry(1.6, 0.08, 0.08), x, y + 0.55, z, 0, ry);
        for (const sx of [-0.65, 0.65]) {
          pushGeo(woodBucket, new THREE.BoxGeometry(0.08, 1.1, 0.08), wx(sx, 0), y + 0.45, wz(sx, 0), 0.55, ry);
          pushGeo(woodBucket, new THREE.BoxGeometry(0.08, 1.1, 0.08), wx(sx, 0), y + 0.45, wz(sx, 0), -0.55, ry);
        }
        for (let c = -0.6; c <= 0.6; c += 0.3) {
          pushGeo(steelBucket, new THREE.TorusGeometry(0.28, 0.02, 5, 10), wx(c, 0), y + 0.68, wz(c, 0), 0, ry + 0.4);
        }
        break;
      case 'portable_floodlight':
        pushGeo(steelBucket, new THREE.CylinderGeometry(0.04, 0.06, 1.9, 6), x, y + 0.95, z);
        pushGeo(yellowOrWhite(whiteBucket), new THREE.BoxGeometry(0.55, 0.32, 0.18), x, y + 1.95, z, -0.25, ry);
        break;
      case 'diesel_generator': {
        pushGeo(blueBucket, new THREE.BoxGeometry(1.65, 1.15, 0.92), x, y + 0.62, z, 0, ry);
        pushGeo(rustBucket, new THREE.CylinderGeometry(0.06, 0.06, 0.65, 6), wx(0.55, 0), y + 1.45, wz(0.55, 0));
        addShadow(x, y, z, 1.9, 1.1);
        const colId = `gen-${x}-${z}`;
        activeColliderId = colId;
        propColliders.push({ id: colId, minX: x - 0.9, maxX: x + 0.9, minY: y, maxY: y + 1.25, minZ: z - 0.6, maxZ: z + 0.6, tag: 'prop' });
        break;
      }
      case 'radio_transceiver_rack':
        pushGeo(darkBucket, new THREE.BoxGeometry(0.75, 1.55, 0.55), x, y + 0.775, z, 0, ry);
        pushGeo(steelBucket, new THREE.CylinderGeometry(0.015, 0.02, 1.8, 5), wx(0.2, 0), y + 2.3, wz(0.2, 0));
        break;
      case 'water_cooler_jug':
        pushGeo(whiteBucket, new THREE.BoxGeometry(0.4, 0.95, 0.4), x, y + 0.475, z);
        pushGeo(blueBucket, new THREE.CylinderGeometry(0.16, 0.16, 0.46, 10), x, y + 1.18, z);
        break;
      case 'steel_locker':
      case 'weapon_rack_empty':
        pushGeo(tealBucket, new THREE.BoxGeometry(0.92, 1.85, 0.52), x, y + 0.925, z, 0, ry);
        break;
      case 'checkpoint_stop_sign':
        pushGeo(steelBucket, new THREE.CylinderGeometry(0.035, 0.035, 1.9, 6), x, y + 0.95, z);
        pushGeo(redBucket, new THREE.CylinderGeometry(0.38, 0.38, 0.04, 8), x, y + 1.85, z, Math.PI / 2, ry);
        break;
      case 'brick_pallet':
      case 'cinderblock_stack':
      case 'cement_bag_pallet':
        pushGeo(woodBucket, new THREE.BoxGeometry(1.25, 0.14, 1.05), x, y + 0.07, z, 0, ry);
        pushGeo(type === 'brick_pallet' ? terracottaBucket : concreteBucket, new THREE.BoxGeometry(1.1, 0.68, 0.92), x, y + 0.48, z, 0, ry);
        addShadow(x, y, z, 1.35, 1.15);
        break;
      case 'mortar_bucket':
        pushGeo(darkBucket, new THREE.CylinderGeometry(0.18, 0.15, 0.36, 9), x, y + 0.18, z);
        break;
      case 'wheelbarrow':
        pushGeo(rustBucket, new THREE.BoxGeometry(0.85, 0.35, 0.58), x, y + 0.48, z, 0, ry);
        pushGeo(darkBucket, new THREE.CylinderGeometry(0.18, 0.18, 0.1, 10), wx(0.48, 0), y + 0.18, wz(0.48, 0), Math.PI / 2, ry);
        pushGeo(woodBucket, new THREE.BoxGeometry(0.65, 0.05, 0.05), wx(-0.52, -0.2), y + 0.55, wz(-0.52, -0.2), 0, ry);
        pushGeo(woodBucket, new THREE.BoxGeometry(0.65, 0.05, 0.05), wx(-0.52, 0.2), y + 0.55, wz(-0.52, 0.2), 0, ry);
        break;
      case 'wooden_cable_reel':
        pushGeo(woodBucket, new THREE.CylinderGeometry(0.58, 0.58, 0.06, 14), x, y + 0.58, z, Math.PI / 2, ry);
        pushGeo(woodBucket, new THREE.CylinderGeometry(0.58, 0.58, 0.06, 14), wx(0, 0.56), y + 0.58, wz(0, 0.56), Math.PI / 2, ry);
        pushGeo(darkBucket, new THREE.CylinderGeometry(0.38, 0.38, 0.52, 12), wx(0, 0.28), y + 0.58, wz(0, 0.28), Math.PI / 2, ry);
        addShadow(x, y, z, 1.3, 0.9);
        break;
      case 'rebar_bundle':
      case 'steel_i_beam':
        pushGeo(rustBucket, new THREE.BoxGeometry(3.4, 0.22, 0.28), x, y + 0.11, z, 0, ry);
        break;
      case 'wooden_ladder':
      case 'step_ladder':
        for (const sx of [-0.22, 0.22]) {
          pushGeo(woodBucket, new THREE.BoxGeometry(0.06, 2.4, 0.06), wx(sx, 0), y + 1.15, wz(sx, 0), 0.24, ry);
        }
        for (let r = 0.3; r < 2.1; r += 0.35) {
          pushGeo(woodBucket, new THREE.BoxGeometry(0.44, 0.04, 0.04), wx(0, (r - 1.15) * 0.24), y + r, wz(0, (r - 1.15) * 0.24), 0, ry);
        }
        break;
      case 'scaffolding_bay':
        for (const sx of [-1.2, 1.2]) {
          for (const sz of [-0.6, 0.6]) {
            pushGeo(steelBucket, new THREE.CylinderGeometry(0.035, 0.035, 3.4, 6), wx(sx, sz), y + 1.7, wz(sx, sz));
          }
        }
        pushGeo(woodBucket, new THREE.BoxGeometry(2.5, 0.08, 1.15), x, y + 2.15, z, 0, ry);
        pushGeo(steelBucket, new THREE.BoxGeometry(2.5, 0.04, 0.04), wx(0, 0.6), y + 3.05, wz(0, 0.6), 0, ry);
        addShadow(x, y, z, 2.6, 1.4);
        break;
      case 'surveying_tripod':
        pushGeo(yellowOrWhite(redBucket), new THREE.BoxGeometry(0.24, 0.2, 0.28), x, y + 1.45, z, 0, ry);
        for (let a = 0; a < 3; a++) {
          const ang = (a / 3) * Math.PI * 2;
          pushGeo(steelBucket, new THREE.CylinderGeometry(0.02, 0.02, 1.5, 5), x + Math.cos(ang) * 0.25, y + 0.72, z + Math.sin(ang) * 0.25, 0.18 * Math.sin(ang), 0, -0.18 * Math.cos(ang));
        }
        break;
      case 'concrete_pipe_section':
        pushGeo(concreteBucket, new THREE.CylinderGeometry(0.55, 0.55, 2.2, 14, 1, true), x, y + 0.55, z, Math.PI / 2, ry);
        addShadow(x, y, z, 1.3, 2.4);
        break;
      case 'welding_cart':
      case 'tool_chest_red':
        pushGeo(redBucket, new THREE.BoxGeometry(0.9, 0.92, 0.52), x, y + 0.5, z, 0, ry);
        break;
      case 'gas_cylinder_red':
      case 'gas_cylinder_blue':
        pushGeo(type === 'gas_cylinder_red' ? redBucket : blueBucket, new THREE.CylinderGeometry(0.14, 0.14, 1.25, 10), x, y + 0.625, z);
        pushGeo(brassBucket, new THREE.CylinderGeometry(0.04, 0.05, 0.14, 6), x, y + 1.32, z);
        break;
      case 'oil_pan_tray':
        pushGeo(steelBucket, new THREE.BoxGeometry(0.65, 0.09, 0.55), x, y + 0.045, z, 0, ry);
        break;
      case 'workbench_vise':
        pushGeo(steelBucket, new THREE.BoxGeometry(1.6, 0.88, 0.7), x, y + 0.44, z, 0, ry);
        pushGeo(blueBucket, new THREE.BoxGeometry(0.22, 0.22, 0.28), wx(0.5, 0.22), y + 0.98, wz(0.5, 0.22), 0, ry);
        break;
      case 'drum_pallet_spill':
      case 'plastic_water_tote':
        pushGeo(steelBucket, new THREE.BoxGeometry(1.28, 0.16, 1.08), x, y + 0.08, z, 0, ry);
        pushGeo(blueBucket, new THREE.BoxGeometry(1.16, 0.92, 0.96), x, y + 0.62, z, 0, ry);
        break;
      case 'pump_manifold':
      case 'hydraulic_jack':
        pushGeo(blueBucket, new THREE.BoxGeometry(0.7, 0.6, 0.55), x, y + 0.3, z, 0, ry);
        break;
      case 'terracotta_planter':
      case 'ceramic_flowerpot':
        pushGeo(terracottaBucket, new THREE.CylinderGeometry(0.28, 0.19, 0.48, 9), x, y + 0.24, z);
        pushGeo(tealBucket, new THREE.DodecahedronGeometry(0.32, 0), x, y + 0.56, z);
        break;
      case 'wooden_bench':
        pushGeo(woodBucket, new THREE.BoxGeometry(1.65, 0.07, 0.48), x, y + 0.45, z, 0, ry);
        pushGeo(woodBucket, new THREE.BoxGeometry(1.65, 0.36, 0.06), wx(0, -0.2), y + 0.72, wz(0, -0.2), 0, ry);
        for (const sx of [-0.68, 0.68]) {
          pushGeo(steelBucket, new THREE.BoxGeometry(0.07, 0.45, 0.44), wx(sx, 0), y + 0.225, wz(sx, 0), 0, ry);
        }
        break;
      case 'plastic_laundry_basket':
      case 'milk_crate_stack':
        pushGeo(blueBucket, new THREE.BoxGeometry(0.45, 0.38, 0.42), x, y + 0.19, z, 0, ry);
        break;
      case 'ac_ground_cage':
        pushGeo(whiteBucket, new THREE.BoxGeometry(0.95, 0.72, 0.42), x, y + 0.4, z, 0, ry);
        break;
      case 'burlap_tarp_bundle':
        pushGeo(burlapBucket, new THREE.DodecahedronGeometry(0.45, 0), x, y + 0.28, z, 0, ry);
        break;
      default:
        break;
    }

    const propGroup = new THREE.Group();
    const id = `prop-${propCounter++}-${type}`;
    propGroup.userData.devItem = {
      id,
      name: type.replace(/_/g, ' '),
      category: 'prop',
      colliderId: activeColliderId,
      x,
      y,
      z,
      shadowIndices: activeShadowIndices,
    };
    mergeBucket(woodBucket, matLib.woodMat, propGroup, disposables);
    mergeBucket(steelBucket, matLib.cleanSteelMat, propGroup, disposables);
    mergeBucket(rustBucket, matLib.rustySteelMat, propGroup, disposables);
    mergeBucket(concreteBucket, matLib.concreteMat, propGroup, disposables);
    mergeBucket(redBucket, redMat, propGroup, disposables);
    mergeBucket(blueBucket, blueMat, propGroup, disposables);
    mergeBucket(tealBucket, matLib.tealShutterMat, propGroup, disposables);
    mergeBucket(brassBucket, brassMat, propGroup, disposables);
    mergeBucket(burlapBucket, burlapMat, propGroup, disposables);
    mergeBucket(terracottaBucket, terracottaMat, propGroup, disposables);
    mergeBucket(whiteBucket, whiteMat, propGroup, disposables);
    mergeBucket(darkBucket, darkMat, propGroup, disposables);

    if (propGroup.children.length > 0) {
      group.add(propGroup);
    }
    activeShadowIndices = null;
    activeColliderId = null;
  };

  function yellowOrWhite(b) {
    return b;
  }

  // 1. Primary Wooden Crates (InstancedMesh + Colliders)
  const woodCrateSpecs = [
    { x: -55, y: 0, z: 20, s: 1.25, ry: 0.12 },
    { x: -53.6, y: 0, z: 20.4, s: 1.0, ry: -0.2 },
    { x: -54.5, y: 1.25, z: 20.1, s: 0.9, ry: 0.35 },
    { x: -66.5, y: 0, z: -6.5, s: 1.3, ry: 0.4 },
    { x: -65.0, y: 0, z: -7.5, s: 1.1, ry: -0.1 },
    { x: 22.5, y: 0, z: -47, s: 1.4, ry: 0.05 },
    { x: 24.0, y: 0, z: -46.8, s: 1.15, ry: 0.18 },
    { x: 23.2, y: 1.4, z: -47, s: 1.05, ry: -0.25 },
    { x: 34.5, y: 0.7, z: -35.2, s: 1.2, ry: 0.08 },
    { x: 35.8, y: 0.7, z: -34.6, s: 0.95, ry: -0.15 },
    { x: 46.5, y: 0, z: -24.5, s: 1.35, ry: 0.22 },
    { x: 48.0, y: 0, z: -24.8, s: 1.05, ry: -0.1 },
    { x: 47.2, y: 1.35, z: -24.6, s: 0.95, ry: 0.4 },
    { x: 42.5, y: 0.75, z: 31.5, s: 1.15, ry: 0.1 },
    { x: 45.2, y: 0.75, z: 33.4, s: 1.0, ry: -0.3 },
    { x: 52.0, y: 0, z: 42.0, s: 1.3, ry: 0.15 },
    { x: 53.5, y: 0, z: 42.5, s: 1.0, ry: 0.45 },
    { x: 12.5, y: 0, z: 18.8, s: 1.15, ry: 0.2 },
    { x: 13.7, y: 0, z: 19.0, s: 0.95, ry: -0.1 },
    { x: -16.8, y: 0, z: -25.0, s: 1.1, ry: 0.12 },
    { x: -37.2, y: 0, z: -18.5, s: 1.0, ry: 0.3 },
    { x: -25.5, y: 0, z: -33.2, s: 1.2, ry: 0.05 },
    { x: -8.0, y: 0, z: 31.5, s: 1.1, ry: -0.15 },
    { x: -43.5, y: 0, z: -15.2, s: 1.0, ry: 0.2 },
    { x: -42.4, y: 0, z: -15.3, s: 0.85, ry: -0.1 },
  ];
  const woodCrateGeo = new THREE.BoxGeometry(1, 1, 1);
  woodCrateGeo.translate(0, 0.5, 0);
  const woodCrateDevMeta = [];
  const woodCrateItems = woodCrateSpecs.map((c, i) => {
    const gy = c.y === 0 ? groundHeightAt(c.x, c.z) : c.y;
    const shadowIndex = addShadow(c.x, gy, c.z, c.s * 1.25, c.s * 1.25);
    const colId = c.y <= 0.8 ? `wcrate-${i}` : null;
    woodCrateDevMeta.push({
      id: `wcrate-${i}`,
      name: `Wooden Crate #${i + 1}`,
      category: 'prop',
      colliderId: colId,
      x: c.x,
      y: gy,
      z: c.z,
      shadowIndex,
    });
    return { x: c.x, y: gy, z: c.z, ry: c.ry, sx: c.s, sy: c.s, sz: c.s };
  });
  addInstanceList(woodCrateGeo, matLib.crateWoodMat, woodCrateItems, group, true, true, woodCrateDevMeta);
  woodCrateSpecs.forEach((c, i) => {
    if (c.y <= 0.8) {
      propColliders.push({
        id: `wcrate-${i}`,
        minX: c.x - c.s * 0.52,
        maxX: c.x + c.s * 0.52,
        minY: c.y,
        maxY: c.y + c.s,
        minZ: c.z - c.s * 0.52,
        maxZ: c.z + c.s * 0.52,
        tag: 'prop',
      });
    }
  });
  disposables.push(woodCrateGeo);

  // 2. Metal Military Crates
  const metalCrateSpecs = [
    { x: 43.8, y: 0.75, z: 30.8, s: 1.1, ry: 0.25 },
    { x: 35.4, y: 0.7, z: -36.5, s: 1.0, ry: -0.2 },
    { x: 52.0, y: 0, z: -42.0, s: 1.2, ry: 0.1 },
    { x: -57.5, y: 0, z: 12.2, s: 1.15, ry: 0.4 },
    { x: 63.0, y: 0, z: 4.5, s: 1.1, ry: 0.05 },
  ];
  const metalCrateDevMeta = [];
  const metalCrateItems = metalCrateSpecs.map((c, i) => {
    const gy = c.y === 0 ? groundHeightAt(c.x, c.z) : c.y;
    metalCrateDevMeta.push({
      id: `mcrate-${i}`,
      name: `Metal Crate #${i + 1}`,
      category: 'prop',
      colliderId: null,
      x: c.x,
      y: gy,
      z: c.z,
      shadowIndex: null,
    });
    return { x: c.x, y: gy, z: c.z, ry: c.ry, sx: c.s * 1.2, sy: c.s * 0.85, sz: c.s };
  });
  addInstanceList(woodCrateGeo, matLib.crateMetalMat, metalCrateItems, group, true, true, metalCrateDevMeta);

  // 3. Concrete Jersey Barriers (InstancedMesh + Colliders)
  const jbShape = new THREE.Shape();
  jbShape.moveTo(-0.34, 0);
  jbShape.lineTo(0.34, 0);
  jbShape.lineTo(0.28, 0.25);
  jbShape.lineTo(0.14, 0.88);
  jbShape.lineTo(-0.14, 0.88);
  jbShape.lineTo(-0.28, 0.25);
  jbShape.closePath();
  const jbGeo = new THREE.ExtrudeGeometry(jbShape, { depth: 2.3, bevelEnabled: false });
  jbGeo.translate(0, 0, -1.15);
  const barriers = [
    { x: -20.5, z: -1.8, ry: Math.PI / 2 + 0.08 },
    { x: -3.5, z: 1.8, ry: Math.PI / 2 - 0.12 },
    { x: 16.5, z: -2.2, ry: Math.PI / 2 + 0.05 },
    { x: 28.0, z: -1.5, ry: 0.2 },
    { x: 22.0, z: -28.0, ry: 0.65 },
    { x: 24.5, z: -26.2, ry: 0.65 },
    { x: 35.5, z: 22.0, ry: -0.45 },
    { x: 47.0, z: -1.5, ry: 0.05 },
    { x: -49.5, z: -23.0, ry: 0.12 },
  ];
  const jbDevMeta = [];
  const jbItems = barriers.map((b, i) => {
    const gy = groundHeightAt(b.x, b.z);
    const shadowIndex = addShadow(b.x, gy, b.z, 1.0, 2.5);
    jbDevMeta.push({
      id: `jb-${i}`,
      name: `Concrete Barrier #${i + 1}`,
      category: 'prop',
      colliderId: `jb-${i}`,
      x: b.x,
      y: gy,
      z: b.z,
      shadowIndex,
    });
    return { x: b.x, y: gy, z: b.z, ry: b.ry };
  });
  addInstanceList(jbGeo, matLib.concreteMat, jbItems, group, true, true, jbDevMeta);
  barriers.forEach((b, i) => {
    const cos = Math.abs(Math.cos(b.ry));
    const sin = Math.abs(Math.sin(b.ry));
    const hx = (0.68 * cos + 2.3 * sin) / 2;
    const hz = (0.68 * sin + 2.3 * cos) / 2;
    propColliders.push({ id: `jb-${i}`, minX: b.x - hx, maxX: b.x + hx, minY: 0, maxY: 0.88, minZ: b.z - hz, maxZ: b.z + hz, tag: 'prop' });
  });
  disposables.push(jbGeo);

  // 4. Oil Drums & Sandbags
  const barrelGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.95, 14);
  barrelGeo.translate(0, 0.475, 0);
  const barrelMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.65, metalness: 0.35 });
  const barrelSpecs = [
    [-66.5, -3.5, '#8B4A2B'], [-65.8, -3.0, '#3A5568'], [-58.5, 29.0, '#5A6B4E'],
    [-57.8, 29.5, '#8B4A2B'], [15.5, 16.5, '#8B4A2B'], [16.2, 16.2, '#3A5568'],
    [25.5, -40.5, '#C86D2D'], [26.2, -40.0, '#8B4A2B'], [39.5, 22.0, '#3E6FB5'],
    [40.2, 22.4, '#8B4A2B'], [53.0, 26.5, '#5A6B4E'], [-19.5, 24.0, '#8B4A2B'],
    [5.5, 12.0, '#3A5568'], [-25.0, 35.0, '#8B4A2B'],
  ];
  const barrelDevMeta = [];
  const barrelItems = barrelSpecs.map(([x, z, hex], i) => {
    const gy = groundHeightAt(x, z);
    barrelDevMeta.push({
      id: `barrel-${i}`,
      name: `Oil Drum #${i + 1}`,
      category: 'prop',
      colliderId: null,
      x,
      y: gy,
      z,
      shadowIndex: null,
    });
    return { x, y: gy, z, color: new THREE.Color(hex) };
  });
  addInstanceList(barrelGeo, barrelMat, barrelItems, group, true, true, barrelDevMeta);
  disposables.push(barrelGeo, barrelMat);

  const sandbagGeo = new THREE.CapsuleGeometry(0.135, 0.25, 4, 6);
  sandbagGeo.rotateZ(Math.PI / 2);
  sandbagGeo.scale(1.0, 0.68, 1.18);
  const sandbagMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: texLib.crateTex?.map || null,
    roughness: 0.96,
    metalness: 0.0,
  });
  const sandbagItems = [];
  const addSandbagWall = (x, z, ry, cols, rows) => {
    addShadow(x, groundHeightAt(x, z), z, cols * 0.62, 0.95);
    for (let r = 0; r < rows; r++) {
      const rowCols = Math.max(2, cols - (r === rows - 1 ? 1 : 0));
      for (let c = 0; c < rowCols; c++) {
        const along = (c - (rowCols - 1) / 2) * 0.58 + (r % 2) * 0.08 + (rand() - 0.5) * 0.03;
        const sx = x + Math.cos(ry) * along;
        const sz = z - Math.sin(ry) * along;
        const bagTone = new THREE.Color().setHSL(0.095, 0.28 + rand() * 0.08, 0.44 + rand() * 0.12);
        sandbagItems.push({
          x: sx,
          y: groundHeightAt(sx, sz) + 0.09 + r * 0.17,
          z: sz,
          ry: ry + (rand() - 0.5) * 0.08,
          sx: 0.92 + rand() * 0.12,
          sy: 0.94 + rand() * 0.1,
          sz: 0.94 + rand() * 0.12,
          color: bagTone,
        });
      }
    }
  };
  addSandbagWall(-48.5, 4.2, 0.3, 5, 3);
  addSandbagWall(28.5, -17.0, -0.35, 4, 3);
  addSandbagWall(34.5, 19.5, 0.25, 4, 3);
  addSandbagWall(49.0, -2.5, 1.57, 4, 3);
  const sandbagDevMeta = sandbagItems.map((sb, i) => ({
    id: `sandbag-${i}`,
    name: `Sandbag #${i + 1}`,
    category: 'prop',
    colliderId: null,
    x: sb.x,
    y: sb.y,
    z: sb.z,
    shadowIndex: null,
  }));
  addInstanceList(sandbagGeo, sandbagMat, sandbagItems, group, true, true, sandbagDevMeta);
  disposables.push(sandbagGeo, sandbagMat);

  // 5. Dumpsters (T Spawn & Alley)
  const dumpsterGeo = new THREE.BoxGeometry(1.9, 1.25, 1.2);
  const dumpsterMat = new THREE.MeshStandardMaterial({ color: '#3E5747', roughness: 0.78, metalness: 0.28 });
  for (const [dx, dz, dry] of [[-68.0, -8.5, 0.25], [-64.5, -9.2, -0.1], [10.2, 18.5, 0.05]]) {
    const gy = groundHeightAt(dx, dz);
    const d = new THREE.Mesh(dumpsterGeo, dumpsterMat);
    const dumpId = `dump-${dx}-${dz}`;
    d.position.set(dx, gy + 0.625, dz);
    d.rotation.y = dry;
    d.castShadow = true;
    d.receiveShadow = true;
    d.userData.devItem = {
      id: dumpId,
      name: 'Green Dumpster',
      category: 'prop',
      colliderId: dumpId,
      x: dx,
      y: gy,
      z: dz,
      shadowIndices: [],
    };
    group.add(d);
    propColliders.push({ id: dumpId, minX: dx - 1.0, maxX: dx + 1.0, minY: 0, maxY: 1.25, minZ: dz - 0.8, maxZ: dz + 0.8, tag: 'prop' });
  }
  disposables.push(dumpsterGeo, dumpsterMat);

  // 6. ZONE-COHERENT STORYTELLING CLUSTERS (spanning all 86 procedural prop types!)
  // A) Market Bazaar Stall along Mid North (-8..+4, Z=-5.4) & Alley Café
  placePropType('market_canopy_frame', -19.5, -5.2, 0);
  placePropType('shop_counter', -19.5, -5.4, 0);
  placePropType('woven_rug_flat', -16.8, -5.3, 0.15);
  placePropType('woven_rug_rolled', -17.5, -5.6, 0.4);
  placePropType('spice_sack_open', -18.2, -4.9, 0.2);
  placePropType('spice_sack_tied', -17.6, -4.8, -0.3);
  placePropType('wooden_fruit_crate', -20.8, -4.9, 0.1);
  placePropType('melon_pile', -21.6, -5.1, 0.3);
  placePropType('citrus_basket', -20.1, -4.8, -0.2);
  placePropType('brass_samovar', -19.5, -5.4, 0, groundHeightAt(-19.5, -5.4) + 0.98);
  placePropType('scale_balance', -18.9, -5.4, 0.2, groundHeightAt(-18.9, -5.4) + 0.98);
  placePropType('copper_jug', -16.2, -5.5, 0);
  placePropType('clay_amphora', -15.6, -5.5, 0.4);
  placePropType('hookah_stand', 12.2, 14.5, 0);
  placePropType('wooden_cafe_table', 13.0, 14.2, 0.2);
  placePropType('folding_chair', 12.3, 13.6, 0.5);
  placePropType('folding_chair', 13.7, 14.8, -2.5);
  placePropType('cafe_parasol', 13.0, 14.2, 0);
  placePropType('hanging_lantern', -19.5, -5.0, 0, 2.0);

  // B) T Spawn Tactical Staging Camp (-67..-48, Z=0..30)
  placePropType('wooden_pallet', -57.5, 18.0, 0.2);
  placePropType('pelican_case', -58.0, 16.5, 0.4);
  placePropType('jerrycan_red', -57.2, 15.8, 0.1);
  placePropType('jerrycan_olive', -56.8, 15.9, -0.2);
  placePropType('spare_tire_stack', -64.0, 14.0, 0);
  placePropType('burlap_tarp_bundle', -63.0, 15.5, 0.3);
  placePropType('cardboard_shipping_box', -59.2, 13.2, -0.2);
  placePropType('trash_bin_round', -66.0, -7.8, 0);
  placePropType('trash_bag_black', -66.7, -8.3, 0.4);
  placePropType('crushed_cardboard', -65.5, -8.8, -0.3);

  // C) CT Spawn Checkpoint & Patrol Post (X=44..64, Z=-10..+8)
  placePropType('concrete_bollard', 43.2, -3.5, 0);
  placePropType('concrete_bollard', 43.2, 3.5, 0);
  placePropType('steel_bollard', 48.0, -4.5, 0);
  placePropType('checkpoint_stop_sign', 43.8, -4.4, -Math.PI / 2);
  placePropType('razor_wire_horse', 48.5, 3.8, 0.25);
  placePropType('portable_floodlight', 47.0, -7.8, 0.4);
  placePropType('diesel_generator', 64.5, 7.5, 0);
  placePropType('radio_transceiver_rack', 62.5, 9.5, Math.PI, 1.1);
  placePropType('field_medkit_case', 61.4, 9.5, 0.3, 1.97);
  placePropType('water_cooler_jug', 58.2, 9.5, 0, 1.1);
  placePropType('steel_locker', 56.5, 9.8, 0, 1.1);
  placePropType('weapon_rack_empty', 57.6, 9.8, 0, 1.1);

  // D) A Site Construction Zone (X=22..50, Z=-49..-24)
  placePropType('scaffolding_bay', 20.8, -37.0, Math.PI / 2);
  placePropType('brick_pallet', 25.0, -44.0, 0.15);
  placePropType('cinderblock_stack', 27.0, -44.5, -0.1);
  placePropType('cement_bag_pallet', 29.0, -43.5, 0.3);
  placePropType('wheelbarrow', 28.0, -41.5, 0.65);
  placePropType('mortar_bucket', 29.4, -41.2, 0);
  placePropType('wooden_cable_reel', 44.5, -42.5, 0.5);
  placePropType('rebar_bundle', 43.0, -47.0, 0.12);
  placePropType('steel_i_beam', 41.5, -45.5, -0.2);
  placePropType('wooden_ladder', 39.2, -48.0, 0);
  placePropType('surveying_tripod', 32.0, -28.0, 0.4);
  placePropType('concrete_pipe_section', 48.5, -31.0, 0.25);
  placePropType('hazard_cone_tall', 29.5, -33.2, 0);
  placePropType('wooden_sawhorse', 27.5, -31.0, 0.35);
  placePropType('metal_barricade', 42.5, -24.5, -0.3);

  // E) B Site Industrial & Maintenance Yard (X=36..62, Z=19..46)
  placePropType('welding_cart', 52.0, 24.0, 0.5);
  placePropType('gas_cylinder_red', 52.8, 24.2, 0);
  placePropType('gas_cylinder_blue', 53.2, 24.1, 0);
  placePropType('workbench_vise', 54.5, 22.0, Math.PI / 2);
  placePropType('tool_chest_red', 54.5, 20.5, Math.PI / 2);
  placePropType('oil_pan_tray', 59.5, 24.5, 0.2);
  placePropType('drum_pallet_spill', 52.5, 38.0, 0.1);
  placePropType('plastic_water_tote', 54.5, 38.5, -0.2);
  placePropType('pump_manifold', 40.5, 25.0, 0);
  placePropType('hydraulic_jack', 58.0, 24.8, 0.4);
  placePropType('electrical_cabinet', 36.2, 23.0, 0);

  // F) Apartments, Connectors & Residential Alley Details
  placePropType('wooden_bench', -38.0, -37.2, 0);
  placePropType('terracotta_planter', -41.5, -37.4, 0);
  placePropType('ceramic_flowerpot', -34.5, -37.4, 0);
  placePropType('ac_ground_cage', -24.5, -37.2, 0);
  placePropType('milk_crate_stack', -39.5, -14.5, 0.2);
  placePropType('plastic_laundry_basket', 16.5, 13.5, 0.3);
  placePropType('junction_box_pole', -29.0, -5.6, 0);
  placePropType('newspaper_stack', -21.0, -5.6, 0.4);
  placePropType('traffic_cone', -15.5, 4.8, 0);
  placePropType('road_flare_box', 6.5, 4.9, 0.2);
  placePropType('step_ladder', 15.2, 16.0, 0.3);

  // 7. Hanging Laundry Clotheslines (wind-swaying clothMat!)
  const clothColors = ['#D96C4A', '#4F8A7B', '#E5D8BF', '#3F6E8C', '#C48A3B'];
  const clothGeo = new THREE.PlaneGeometry(0.65, 0.85);
  const clothItems = [];
  for (let i = 0; i < 6; i++) {
    clothItems.push({
      x: -40 + i * 0.95,
      y: 6.4 - Math.sin((i / 5) * Math.PI) * 0.35,
      z: -36.5,
      ry: 0.1,
      color: new THREE.Color(clothColors[i % clothColors.length]),
    });
  }
  for (let i = 0; i < 5; i++) {
    clothItems.push({
      x: 17.5,
      y: 5.5 - Math.sin((i / 4) * Math.PI) * 0.25,
      z: 8.5 + i * 0.9,
      ry: Math.PI / 2,
      color: new THREE.Color(clothColors[(i + 2) % clothColors.length]),
    });
  }
  const clothDevMeta = clothItems.map((ci, i) => ({
    id: `cloth-${i}`,
    name: `Hanging Laundry #${i + 1}`,
    category: 'prop',
    colliderId: null,
    x: ci.x,
    y: ci.y,
    z: ci.z,
    shadowIndex: null,
  }));
  addInstanceList(clothGeo, matLib.clothMat, clothItems, group, true, false, clothDevMeta);
  disposables.push(clothGeo);

  // Contact shadow decals under major crates/barriers/props
  const shadowPlaneGeo = new THREE.PlaneGeometry(1, 1);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: texLib.contactShadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.65,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });
  const shadowInst = addInstanceList(shadowPlaneGeo, shadowMat, shadowPlanes, group, false, false);
  if (shadowInst) {
    shadowInst.userData.isContactShadowInst = true;
    group.userData.shadowInst = shadowInst;
  }
  disposables.push(shadowPlaneGeo, shadowMat);

  // Floating Desert Dust Particles (THREE.Points)
  const dustCount = 260;
  const dustPositions = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i++) {
    dustPositions[i * 3] = (rand() - 0.5) * 145;
    dustPositions[i * 3 + 1] = 0.6 + rand() * 9.5;
    dustPositions[i * 3 + 2] = (rand() - 0.5) * 105;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
  const dustMat = new THREE.PointsMaterial({
    map: texLib.dustSpriteTex,
    size: 0.36,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    color: '#F6DFB3',
  });
  const dustPoints = new THREE.Points(dustGeo, dustMat);
  group.add(dustPoints);
  disposables.push(dustGeo, dustMat);

  const update = (elapsed, dt) => {
    const posAttr = dustGeo.attributes.position;
    const arr = posAttr.array;
    for (let i = 0; i < dustCount; i++) {
      const idx = i * 3;
      arr[idx] += dt * (0.45 + (i % 5) * 0.12);
      arr[idx + 1] += Math.sin(elapsed * 0.8 + i) * dt * 0.08;
      if (arr[idx] > 74) arr[idx] = -74;
    }
    posAttr.needsUpdate = true;
  };

  return {
    group,
    propColliders,
    dustPoints,
    propCatalogCount: PROP_TYPE_CATALOG.length,
    update,
    disposables,
  };
}
