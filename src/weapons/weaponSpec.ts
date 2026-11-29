export type WeaponSeriesId = 'ak' | 'us' | 'pistols' | 'snipers';

export type AkWeaponId = 'ak47' | 'ak12' | 'ak15' | 'ak200' | 'akr';
export type UsWeaponId = 'm1garand' | 'm14' | 'm16' | 'm16a1' | 'm4';
export type PistolWeaponId = 'glock17' | 'deagle' | 'usp' | 'r8' | 'tec9' | 'p250';
export type SniperWeaponId = 'm82a1' | 'ssg08' | 'ssg3000' | 'm40a5';
export type WeaponId = AkWeaponId | UsWeaponId | PistolWeaponId | SniperWeaponId;

export type FinishId = 'standard' | 'coyote' | 'carbon' | 'olive' | 'arctic';

export interface WeaponSpec {
  id: WeaponId;
  series: WeaponSeriesId;
  code: string;
  title: string;
  subtitle: string;
  faction?: string;
  caliber: string;
  lengthMm: number;
  barrelMm: number;
  weightKg: string;
  fireRateRpm: number;
  magCapacity: number;
  keyDistinction: string;
}

export const SERIES_ORDER: Array<{ id: WeaponSeriesId; label: string; packFile: string }> = [
  { id: 'ak', label: 'Серия АК', packFile: 'kalashnikov_pack_5x.glb' },
  { id: 'us', label: 'Серия США', packFile: 'us_rifles_pack_5x.glb' },
  { id: 'pistols', label: 'Пистолеты', packFile: 'pistols_pack_6x.glb' },
  { id: 'snipers', label: 'Снайперки', packFile: 'snipers_pack_4x.glb' },
];

export const SERIES_WEAPONS: Record<WeaponSeriesId, WeaponId[]> = {
  ak: ['ak47', 'ak12', 'ak15', 'ak200', 'akr'],
  us: ['m1garand', 'm14', 'm16', 'm16a1', 'm4'],
  pistols: ['glock17', 'deagle', 'usp', 'r8', 'tec9', 'p250'],
  snipers: ['m82a1', 'ssg08', 'ssg3000', 'm40a5'],
};

export const ALL_WEAPON_IDS: WeaponId[] = [
  ...SERIES_WEAPONS.ak,
  ...SERIES_WEAPONS.us,
  ...SERIES_WEAPONS.pistols,
  ...SERIES_WEAPONS.snipers,
];

export const WEAPON_ORDER = ALL_WEAPON_IDS;

export const WEAPON_SPECS: Record<WeaponId, WeaponSpec> = {
  // AK Series
  ak47: {
    id: 'ak47',
    series: 'ak',
    code: 'АК-47',
    title: 'Автомат Калашникова 47',
    subtitle: 'Классическая фрезерованная платформа',
    caliber: '7.62×39 мм',
    lengthMm: 870,
    barrelMm: 415,
    weightKg: '4.3 кг',
    fireRateRpm: 600,
    magCapacity: 30,
    keyDistinction: 'Ламинированное дерево, скошенный приклад, стальной секторный магазин и косой компенсатор',
  },
  ak12: {
    id: 'ak12',
    series: 'ak',
    code: 'АК-12',
    title: 'Автомат Калашникова 12',
    subtitle: 'Модернизированный комплекс «Ратник»',
    caliber: '5.45×39 мм',
    lengthMm: 940,
    barrelMm: 415,
    weightKg: '3.5 кг',
    fireRateRpm: 650,
    magCapacity: 30,
    keyDistinction: 'Вывешенное цевьё с планками Пикатинни, L-образный телескопический приклад, диоптр и магазин с окном',
  },
  ak15: {
    id: 'ak15',
    series: 'ak',
    code: 'АК-15',
    title: 'Автомат Калашникова 15',
    subtitle: 'Тяжёлый штурмовой вариант «Ратник»',
    caliber: '7.62×39 мм',
    lengthMm: 940,
    barrelMm: 415,
    weightKg: '3.7 кг',
    fireRateRpm: 650,
    magCapacity: 30,
    keyDistinction: 'Усиленный ствол под 7.62, массивный ДТК, изогнутый вафельный магазин и передняя рукоятка',
  },
  ak200: {
    id: 'ak200',
    series: 'ak',
    code: 'АК-200',
    title: 'Автомат Калашникова 200',
    subtitle: 'Тактическая эволюция «сотой» серии',
    caliber: '5.45×39 мм',
    lengthMm: 940,
    barrelMm: 415,
    weightKg: '3.8 кг',
    fireRateRpm: 650,
    magCapacity: 30,
    keyDistinction: 'Четырёхстороннее квад-рейл цевьё, щелевой пламегаситель-дожигатель и приклад EVO',
  },
  akr: {
    id: 'akr',
    series: 'ak',
    code: 'AKR',
    title: 'AKR / АКС-74У',
    subtitle: 'Компактный укороченный карабин CQB',
    caliber: '5.45×39 мм',
    lengthMm: 730,
    barrelMm: 206,
    weightKg: '2.7 кг',
    fireRateRpm: 700,
    magCapacity: 30,
    keyDistinction: 'Укороченный ствол 206 мм, раструбный пламегаситель, рамочный складной приклад и бакелитовый магазин',
  },

  // US Rifle Series
  m1garand: {
    id: 'm1garand',
    series: 'us',
    code: 'M1 Garand',
    title: 'M1 Garand',
    subtitle: 'Полуавтоматическая винтовка Второй мировой',
    caliber: '.30-06 Springfield',
    lengthMm: 1103,
    barrelMm: 610,
    weightKg: '4.3 кг',
    fireRateRpm: 45,
    magCapacity: 8,
    keyDistinction: 'Цельная ложа из ореха, внутренний магазин под пачку на 8 патронов, газовый цилиндр под стволом',
  },
  m14: {
    id: 'm14',
    series: 'us',
    code: 'M14',
    title: 'Springfield M14',
    subtitle: 'Автоматическая боевая винтовка NATO',
    caliber: '7.62×51 мм NATO',
    lengthMm: 1126,
    barrelMm: 559,
    weightKg: '4.1 кг',
    fireRateRpm: 725,
    magCapacity: 20,
    keyDistinction: 'Коробчатый магазин на 20 патронов, щелевой пламегаситель, вентилируемая накладка и переводчик огня',
  },
  m16: {
    id: 'm16',
    series: 'us',
    code: 'M16',
    title: 'M16A2 / A4 Rifle',
    subtitle: 'Стандартная штурмовая винтовка AR-15',
    caliber: '5.56×45 мм NATO',
    lengthMm: 1000,
    barrelMm: 508,
    weightKg: '3.4 кг',
    fireRateRpm: 800,
    magCapacity: 30,
    keyDistinction: 'Круглое ребристое цевьё, планка Пикатинни со съёмной ручкой переноски, ДТК A2 и магазин на 30 патронов',
  },
  m16a1: {
    id: 'm16a1',
    series: 'us',
    code: 'M16A1',
    title: 'M16A1 (Vietnam Era)',
    subtitle: 'Классическая ранняя модификация AR-15',
    caliber: '5.56×45 мм NATO',
    lengthMm: 986,
    barrelMm: 508,
    weightKg: '2.9 кг',
    fireRateRpm: 750,
    magCapacity: 20,
    keyDistinction: 'Треугольное цевьё, трёхлучевой пламегаситель, цельная ручка переноски и короткий прямой магазин на 20 патронов',
  },
  m4: {
    id: 'm4',
    series: 'us',
    code: 'M4',
    title: 'M4 Carbine',
    subtitle: 'Укороченный тактический карабин CQB',
    caliber: '5.56×45 мм NATO',
    lengthMm: 840,
    barrelMm: 368,
    weightKg: '2.9 кг',
    fireRateRpm: 850,
    magCapacity: 30,
    keyDistinction: 'Телескопический приклад, квад-рейл цевьё KAC с тактической рукояткой и ступенчатый ствол 14.5"',
  },

  // Pistols Series (T / CT / Shared)
  glock17: {
    id: 'glock17',
    series: 'pistols',
    code: 'Glock 17',
    title: 'Glock 17',
    subtitle: 'Австрийский полимерный пистолет',
    faction: 'Террористы',
    caliber: '9×19 мм',
    lengthMm: 204,
    barrelMm: 114,
    weightKg: '0.71 кг',
    fireRateRpm: 400,
    magCapacity: 17,
    keyDistinction: 'Фирменный угловатый стальной затвор, полимерная рамка с планкой и прямой профиль рукоятки',
  },
  deagle: {
    id: 'deagle',
    series: 'pistols',
    code: 'Desert Eagle',
    title: 'Desert Eagle .50 AE',
    subtitle: 'Крупнокалиберный самозарядный пистолет',
    faction: 'Общий (T / CT)',
    caliber: '.50 Action Express',
    lengthMm: 273,
    barrelMm: 152,
    weightKg: '1.99 кг',
    fireRateRpm: 267,
    magCapacity: 7,
    keyDistinction: 'Массивный треугольный хромированный кожух ствола, укороченный задний затвор и толстая рукоятка',
  },
  usp: {
    id: 'usp',
    series: 'pistols',
    code: 'USP',
    title: 'USP Tactical / USP-S',
    subtitle: 'Тактический пистолет с глушителем',
    faction: 'Спецназ',
    caliber: '.45 ACP',
    lengthMm: 360,
    barrelMm: 129,
    weightKg: '1.0 кг',
    fireRateRpm: 352,
    magCapacity: 12,
    keyDistinction: 'Массивная полимерная рамка H&K, высокие тактические прицельные и съёмный цилиндрический глушитель',
  },
  r8: {
    id: 'r8',
    series: 'pistols',
    code: 'R8 Revolver',
    title: 'R8 Revolver',
    subtitle: 'Тактический 8-зарядный револьвер',
    faction: 'Общий (T / CT)',
    caliber: '.357 Magnum',
    lengthMm: 285,
    barrelMm: 127,
    weightKg: '1.15 кг',
    fireRateRpm: 120,
    magCapacity: 8,
    keyDistinction: 'Вращающийся 8-зарядный барабан, тяжёлый кожух ствола с вырезами и верхняя/нижняя планки Пикатинни',
  },
  tec9: {
    id: 'tec9',
    series: 'pistols',
    code: 'Tec-9',
    title: 'Intratec TEC-9',
    subtitle: 'Полуавтоматический пистолет с передним магазином',
    faction: 'Только террористы',
    caliber: '9×19 мм',
    lengthMm: 317,
    barrelMm: 127,
    weightKg: '1.4 кг',
    fireRateRpm: 500,
    magCapacity: 32,
    keyDistinction: 'Перфорированный кожух ствола, трубчатый верхний ресивер, левый рычаг затвора и длинный магазин спереди',
  },
  p250: {
    id: 'p250',
    series: 'pistols',
    code: 'P250',
    title: 'P250 Compact',
    subtitle: 'Компактный тактический пистолет',
    faction: 'Спецназ',
    caliber: '.357 SIG',
    lengthMm: 180,
    barrelMm: 98,
    weightKg: '0.7 кг',
    fireRateRpm: 400,
    magCapacity: 13,
    keyDistinction: 'Скошенный высокий затвор с передними и задними насечками, эргономичная компактная рамка и 3-слотовая планка',
  },

  // Sniper Rifles Series
  m82a1: {
    id: 'm82a1',
    series: 'snipers',
    code: 'Barrett M82A1',
    title: 'Barrett M82A1',
    subtitle: 'Крупнокалиберная самозарядная антиматериальная винтовка',
    caliber: '.50 BMG (12.7×99 мм)',
    lengthMm: 1448,
    barrelMm: 737,
    weightKg: '14.0 кг',
    fireRateRpm: 70,
    magCapacity: 10,
    keyDistinction: 'Двухкамерный клиновидный ДТК, рифлёный ствол, ручка переноски и массивный магазин на 10 патронов',
  },
  ssg08: {
    id: 'ssg08',
    series: 'snipers',
    code: 'Steyr SSG 08',
    title: 'Steyr SSG 08',
    subtitle: 'Тактическая высокоточная винтовка с продольно-скользящим затвором',
    caliber: '.338 Lapua Magnum',
    lengthMm: 1182,
    barrelMm: 600,
    weightKg: '5.5 кг',
    fireRateRpm: 25,
    magCapacity: 10,
    keyDistinction: 'Скелетный складной приклад с моноподом, вентилируемое цевьё, многокамерный ДТК и крупная рукоять затвора',
  },
  ssg3000: {
    id: 'ssg3000',
    series: 'snipers',
    code: 'SIG SSG 3000',
    title: 'SIG Sauer SSG 3000',
    subtitle: 'Швейцарско-немецкая модульная снайперская винтовка',
    caliber: '7.62×51 мм NATO',
    lengthMm: 1180,
    barrelMm: 600,
    weightKg: '5.4 кг',
    fireRateRpm: 25,
    magCapacity: 5,
    keyDistinction: 'Ложа с четырьмя прямоугольными окнами охлаждения, целевая рукоятка с вырезом и регулируемая щека',
  },
  m40a5: {
    id: 'm40a5',
    series: 'snipers',
    code: 'M40A5',
    title: 'M40A5 USMC',
    subtitle: 'Снайперская винтовка сил специальных операций',
    faction: 'Спецназ',
    caliber: '7.62×51 мм NATO',
    lengthMm: 1124,
    barrelMm: 610,
    weightKg: '7.5 кг',
    fireRateRpm: 25,
    magCapacity: 5,
    keyDistinction: 'Ложа McMillan A4, передний кронштейн для ночной оптики перед прицелом и дульный тормоз SureFire',
  },
};

export interface FinishOption {
  id: FinishId;
  label: string;
  swatchPrimary: string;
  swatchSecondary: string;
}

export const FINISH_OPTIONS: FinishOption[] = [
  { id: 'standard', label: 'Заводской', swatchPrimary: '#242930', swatchSecondary: '#8c4b27' },
  { id: 'coyote', label: 'Койот FDE', swatchPrimary: '#8e7355', swatchSecondary: '#2d2a26' },
  { id: 'carbon', label: 'Карбон', swatchPrimary: '#1a1d22', swatchSecondary: '#353b45' },
  { id: 'olive', label: 'Олива', swatchPrimary: '#4b5541', swatchSecondary: '#242722' },
  { id: 'arctic', label: 'Арктика', swatchPrimary: '#cfd5dc', swatchSecondary: '#2c333b' },
];

export interface ModelMetrics {
  triangles: number;
  parts: number;
}

export function isPistolId(id: WeaponId): id is PistolWeaponId {
  return (
    id === 'glock17' ||
    id === 'deagle' ||
    id === 'usp' ||
    id === 'r8' ||
    id === 'tec9' ||
    id === 'p250'
  );
}

export function isSniperId(id: WeaponId): id is SniperWeaponId {
  return id === 'm82a1' || id === 'ssg08' || id === 'ssg3000' || id === 'm40a5';
}

export function isBoltSniperId(id: WeaponId): boolean {
  return id === 'ssg08' || id === 'ssg3000' || id === 'm40a5';
}

/** Standard FPS loadout slots for quick 1–4 weapon switching in Mirage Sector */
export const DEFAULT_FPS_LOADOUT: WeaponId[] = ['m4', 'ak47', 'usp', 'ssg08'];
