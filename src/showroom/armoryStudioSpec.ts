import * as THREE from 'three';
import {
  WeaponId,
  WeaponSeriesId,
  isPistolId,
  isSniperId,
} from '../weapons/weaponSpec';

export type ViewSelection = WeaponId | 'all';

export type CameraPresetId = 'hero' | 'profile' | 'firstPerson' | 'topRail' | 'receiver';

export interface CameraPreset {
  id: CameraPresetId;
  label: string;
}

export const CAMERA_PRESETS: CameraPreset[] = [
  { id: 'hero', label: '3/4 Вид' },
  { id: 'profile', label: 'Профиль' },
  { id: 'firstPerson', label: 'От 1-го лица' },
  { id: 'topRail', label: 'Планка / Верх' },
  { id: 'receiver', label: 'Затвор / Узел' },
];

export function getArmoryCameraGoal(
  selection: ViewSelection,
  series: WeaponSeriesId,
  preset: CameraPresetId,
  posOut: THREE.Vector3,
  targetOut: THREE.Vector3
): void {
  if (selection === 'all') {
    const rackScale = series === 'pistols' ? 0.68 : series === 'snipers' ? 1.28 : 1.0;
    switch (preset) {
      case 'profile':
        posOut.set(0, 0.45 * rackScale, 11.2 * rackScale);
        targetOut.set(0, 0.0, 0);
        break;
      case 'topRail':
        posOut.set(0, 10.5 * rackScale, 1.2 * rackScale);
        targetOut.set(0, 0, 0);
        break;
      case 'firstPerson':
        posOut.set(-6.5 * rackScale, 1.4 * rackScale, 4.8 * rackScale);
        targetOut.set(1.5 * rackScale, 0.1, 0);
        break;
      case 'receiver':
        posOut.set(1.2 * rackScale, 1.6 * rackScale, 6.2 * rackScale);
        targetOut.set(0, 0.1, 0);
        break;
      case 'hero':
      default:
        posOut.set(5.4 * rackScale, 3.2 * rackScale, 8.6 * rackScale);
        targetOut.set(0, -0.1, 0);
        break;
    }
    return;
  }

  const pistol = isPistolId(selection);
  const sniper = isSniperId(selection);
  const isCompact = selection === 'akr';
  const isLong = selection === 'm1garand' || selection === 'm14';
  const zoomScale = pistol
    ? 0.46
    : selection === 'm82a1'
      ? 1.38
      : sniper
        ? 1.18
        : isCompact
          ? 0.85
          : isLong
            ? 1.12
            : 1.0;

  switch (preset) {
    case 'profile':
      posOut.set(0, pistol ? -0.15 : 0.05, 7.8 * zoomScale);
      targetOut.set(0, pistol ? -0.2 : -0.15, 0);
      break;
    case 'firstPerson':
      if (pistol) {
        posOut.set(-2.35, 0.56, 0.35);
        targetOut.set(1.4, 0.25, 0.0);
      } else if (sniper) {
        posOut.set(-4.8, 0.92, 0.65);
        targetOut.set(2.4, 0.45, 0.0);
      } else {
        posOut.set(-4.35, 0.78, 0.62);
        targetOut.set(2.4, 0.32, 0.0);
      }
      break;
    case 'topRail':
      posOut.set(0.15, 6.8 * zoomScale, 0.35);
      targetOut.set(0.15, 0, 0);
      break;
    case 'receiver':
      posOut.set(
        pistol ? 0.15 : 0.35,
        pistol ? 0.35 : 0.55,
        pistol ? 2.1 : sniper ? 4.2 : 3.4
      );
      targetOut.set(0.05, sniper ? 0.08 : 0.0, 0);
      break;
    case 'hero':
    default:
      posOut.set(4.1 * zoomScale, 1.55 * (pistol ? 0.72 : 1), 6.4 * zoomScale);
      targetOut.set(pistol ? 0.0 : 0.1, pistol ? -0.18 : -0.15, 0);
      break;
  }
}
