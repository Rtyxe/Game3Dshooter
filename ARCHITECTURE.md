# Архитектура проекта Mirage Sector

Документ описывает модульную структуру, системы координат, управление GPU-ресурсами и контракты взаимодействия между картой, транспортом, оперативниками, оружием и игровым движком.

---

## 1. Общая структура каталогов

```text
/
├── index.html                  # Точка входа SPA (арена, студия оперативников, оружейная)
├── detail-showroom.html        # Отдельный вход для шоурума деталей архитектуры
├── vehicles-showroom.html      # Отдельный вход для шоурума транспорта
├── package.json                # Зависимости и скрипты (dev, build, lint, test)
├── tsconfig.json               # Настройки TypeScript
├── vite.config.ts              # Сборка Vite + копирование ассетов (HMR отключён в AI Studio)
└── src/
    ├── App.tsx                 # Главный React-роутер режимов (arena | studio | armory) и игровой HUD
    ├── index.css               # Tailwind CSS v4 + стили слайдеров студий
    ├── main.tsx                # Монтирование React
    │
    ├── core/                   # Базовый WebGLRenderer и пресеты качества
    │   ├── quality.js          # QUALITY_PRESETS (low/medium/high/ultra: тени, DPR, LOD-дистанции)
    │   └── renderer.js         # Создание WebGLRenderer, определение Software WebGL, общие настройки
    │
    ├── map/                    # Процедурная карта 160x120м (Mirage / Dust-подобный сектор)
    │   ├── layout.ts           # Источник истины карты: 11 зон, коллайдеры AABB, рампы, палубы, туннели
    │   ├── mapBridge.ts        # Типизированный мост между JS-генераторами карты и TS-движком
    │   ├── buildings.js / buildingFactory.js / facades.js / walls.js / windows.js / shutters.js / doors.js / balconies.js / roofs.js
    │   ├── sites.js / streets.js / sewers.js / decals.js / props.js / atmosphere.js
    │   ├── textures.js / materials.js / lighting.js / postfx.js / lod.js / audio.js
    │   ├── vehicles.ts         # Размещение процедурного транспорта и контейнеров на карте
    │   └── map.test.ts         # Тесты геометрии стен, высот, каталога пропов и LOD
    │
    ├── vehicles/               # Изолированные генераторы транспорта и повреждений
    │   ├── car.js / bus.js / heavy.js / parts.js / glass.js / materials.js / damage.js
    │   └── vehicles.test.ts    # Тесты колёс, многослойного стекла, вмятин и бюджетов треугольников
    │
    ├── character/              # Чистый слой оперативников (без зависимости от сцены карты)
    │   ├── characterSpec.ts    # Типы (sas/phoenix), телосложения, позы, ключевые кадры и параметры reload IK
    │   ├── anatomy.ts          # Скелет OperativeRig, иерархия костей и применение поз
    │   ├── armIk.ts            # Двухкостная IK (solveTwoBoneIKWorld), обход коллайдеров брони, захват магазина
    │   ├── rigIkSolver.ts      # Пост-кадровый IK-солвер (приклад к плечу + кисти к gripR/gripL/magGrip/boltTap)
    │   ├── sasOperative.ts     # Сборка модели SAS
    │   ├── phoenixOperative.ts # Сборка модели Phoenix
    │   ├── textures.ts / materials.ts / weapons.ts / characterFactory.ts
    │   └── characterSpec.test.ts # Тесты ног на земле, IK без зажима и отсутствия коллизий рук с бронёй
    │
    ├── weapons/                # Изолированный слой 20 моделей оружия (интегрирован из wiapons/)
    │   ├── weaponSpec.ts       # Каталог WEAPON_SPECS (20 моделей), серии, отделки FINISH_OPTIONS, DEFAULT_FPS_LOADOUT
    │   ├── textures.ts         # Процедурные текстуры металла, дерева, полимера, бакелита и сетки
    │   ├── materials.ts        # Набор PBR-материалов WeaponMaterialSet и переключение 5 расцветок
    │   ├── weaponGeometry.ts   # Геометрические примитивы оружейных узлов (стволы, планки, магазины)
    │   ├── buildWeapons.ts     # Сборщик серии АК + диспетчер buildWeaponModel()
    │   ├── buildUsWeapons.ts   # Сборщик серии США (M1 Garand, M14, M16, M16A1, M4)
    │   ├── buildPistols.ts     # Сборщик 6 пистолетов
    │   ├── buildSnipers.ts     # Сборщик 4 снайперских винтовок
    │   ├── weaponFactory.ts    # WeaponAssetPool, масштабирование в метры, RAW_ANCHOR_TABLE, анимация выстрела
    │   ├── audio.ts            # Процедурный синтезатор выстрелов Web Audio (уникальный профиль на каждую модель)
    │   └── weapons.test.ts     # Тесты длины в метрах, вспышки и совместимости со скелетом SAS/Phoenix (IK)
    │
    ├── entities/               # Живые игровые сущности на карте
    │   ├── operativeActor.ts   # OperativeActor: физика пола, патрулирование, смена поз и оружия, выстрел
    │   ├── operativeManager.ts # OperativeManager: пулы персонажей/оружия, DEFAULT_TACTICAL_DEPLOYMENT
    │   └── operativeManager.test.ts # Тесты, что все точки спавна и патруля ботов не застревают в стенах
    │
    ├── engine/                 # Главный цикл игры и управление камерой/физикой
    │   ├── main.ts             # createMapEngine(): сборка сцены, цикл requestAnimationFrame, API MapEngineHandle
    │   ├── player.ts           # PlayerController: FPS-ходьба/присед/прыжок, FreeCam, TopDown, Лупа 2.5x
    │   ├── viewmodel.ts        # PlayerWeaponViewmodel: 3D-оружие от 1-го лица (покачивание, ADS, отдача, слоты)
    │   ├── physics.ts          # Гравитация, скольжение по стенам AABB, рампы, односторонние палубы, туннели Sewers
    │   ├── lighting.ts         # Свет неба/солнца, тени, интеграция postprocessing
    │   ├── minimap.ts          # Рендеринг данных для тактической миникарты
    │   ├── devEditor.ts        # Скрытый редактор/удаление объектов на карте с сохранением в localStorage
    │   └── physics.test.ts     # Тесты коллизий, прохода под мостом Mid, лестниц Sewers и прыжков
    │
    ├── showroom/               # Спецификации и изолированные пресеты для студий просмотра
    │   ├── armoryStudioSpec.ts     # Пресеты камер оружейной (hero, side, scope, muzzle, barrel, stock, top)
    │   ├── characterStudioSpec.ts  # Пресеты камер, освещения и каталога деталей студии оперативников
    │   ├── detailShowroom.ts       # Движок detail-showroom.html
    │   └── showroom.ts             # Движок vehicles-showroom.html
    │
    ├── components/             # React UI-компоненты поверх WebGL-канваса
    │   ├── ArmoryStudioView.tsx / ArmoryViewport.tsx / ArmoryHUD.tsx
    │   ├── CharacterStudioView.tsx / CharacterStudioViewport.tsx / CharacterStudioOverlay.tsx
    │   ├── Minimap.tsx
    │   └── DevEditorModal.tsx
    │
    └── debug/
        └── debugPanel.js       # Диагностика шейдеров, аудит фронтовых граней стен (FrontSide) и статистика зон
```

---

## 2. Как разделены слои и почему нет конфликтов

До объединения карта, оперативники и оружие были отдельными проектами со своими `App.tsx`, `index.css`, конфигами и точками входа. Теперь всё разнесено по чёткому графу зависимостей:

```text
WeaponSpec / CharacterSpec / MapLayout   (чистые данные, работают даже в Node.js без браузера)
        │
        ▼
WeaponAssetPool / CharacterAssetPool / MapBridge   (процедурная 3D-генерация и кэш текстур/материалов)
        │
        ├──► Showroom & Studio UI  (CharacterStudioView, ArmoryStudioView — используют общие пулы без дублирования)
        │
        └──► Entities & Engine     (OperativeActor, PlayerWeaponViewmodel, createMapEngine)
                    │
                    ▼
                 src/App.tsx       (единый React UI: переключение режимов arena / studio / armory и HUD)
```

Главные правила отсутствия конфликтов:
1. **Единый `WebGLRenderer`**: все 3D-вьюпорты (`main.ts`, `ArmoryViewport.tsx`, `CharacterStudioViewport.tsx`) используют общую фабрику `src/core/renderer.js` (`createMapRenderer`), единый `THREE` (`0.187.0`) и единые пресеты качества.
2. **Общие пулы материалов и текстур (`AssetPool`)**:
   - `CharacterAssetPool` создаёт текстуры и материалы SAS/Phoenix один раз на менеджер.
   - `WeaponAssetPool` кэширует `ProceduralTexturePack` и `WeaponMaterialSet` по `FinishId` (до 5 наборов на всю игру), а при смене оружия удаляет только уникальную геометрию экземпляра (`disposeWeaponGeometries`), не трогая общие текстуры.
   - В headless-среде Node.js (при запуске `npm test`) `WeaponAssetPool` автоматически подставляет `1×1 DataTexture`, что позволяет тестировать сборку и IK всех 20 пушек без `DOM/Canvas`.
3. **Изоляция студийных пресетов**: настройки камер и раскладок витрины лежат в `src/showroom/` (`armoryStudioSpec.ts`, `characterStudioSpec.ts`), а боевые характеристики и геометрия — в `src/weapons/` и `src/character/`.
4. **Независимость CSS**: `src/index.css` использует Tailwind CSS v4 (`@import "tailwindcss";`) и префиксованные классы `.studio-slider` / `.armory-slider`, чтобы стили студий не ломали HUD арены.

---

## 3. Согласование систем координат (Карта ↔ Персонаж ↔ Оружие ↔ Камера FPS)

Самая критичная часть при объединении трёх независимых 3D-проектов — разные системы осей и масштабы:

| Подсистема | Вперёд | Вверх | Право / Лево | Масштаб |
| --- | --- | --- | --- | --- |
| **Карта (`src/map/`)** | `+Z` (Юг) / `-Z` (Север) | `+Y` | `+X` Восток, `-X` Запад | `1 ед. = 1 м` (`160×120 м`) |
| **Скелет оперативника (`src/character/`)** | `+Z` | `+Y` | `+X` левая сторона, `-X` правая сторона | `1 ед. = 1 м` (рост `~1.8 м`) |
| **Сырые модели оружия (`src/weapons/build*.ts`)** | `+X` (ствол) | `+Y` | `-Z` левая сторона, `+Z` правая сторона | Условный (~`8.5–10 см` на 1 ед.) |
| **Камера FPS (`THREE.PerspectiveCamera`)** | `-Z` | `+Y` | `+X` правая сторона | `1 ед. = 1 м`, `near = 0.24 м` |

### Как `WeaponAssetPool.createEquippedWeapon()` выравнивает оружие

1. **Реальный масштаб в метрах:** измеряется сырой размер `Box3` по оси `X`, после чего вычисляется точный коэффициент:
   $$\text{meterScale} = \frac{\text{lengthMm} / 1000}{\text{rawSizeX}}$$
   Благодаря этому `Barrett M82A1` имеет реальную длину `1.448 м`, `M4` — `0.840 м`, а `Glock 17` — `0.204 м`.
2. **Поворот корпуса (`bodyPivot`):** `bodyPivot.rotation.y = -Math.PI / 2` переводит ось ствола `+X` в `+Z` (вперёд по направлению оперативника), а `-Z` (левая сторона) — в `+X`.
3. **Матрица преобразования якорей IK (`RAW_ANCHOR_TABLE`):** точка `(rx, ry, rz)` из конструктора оружия переводится в метры локального пространства оружия формулой:
   `(-rz * meterScale, ry * meterScale, rx * meterScale)`.
4. **Совместимость с перезарядкой (`rigIkSolver.ts`):** меш магазина извлекается в дочерний контейнер `magGroup` с масштабом `meterScale`, ориентированный в нужные оси. За счёт этого алгоритм `solveRigWeaponAndArmIK` может отсоединять магазин и двигать его левой рукой к нагрудному подсумку так же, как у базовой винтовки персонажа.
5. **Отображение от первого лица (`PlayerWeaponViewmodel`):** дочерний `EquippedWeapon.root` (смотрящий в `+Z`) поворачивается на `rotation.y = Math.PI`, благодаря чему ствол смотрит строго вперёд по направлению взгляда камеры (`-Z`), а окно выброса гильз оказывается справа (`+X`). Базовая позиция у бедра (`z = -0.46 .. -0.60`) находится гарантированно перед плоскостью отсечения камеры `near = 0.24`.

---

## 4. Калибровка IK-скелета под 20 моделей оружия

В `OperativeRig` длина плеча `L1 = 0.285 м`, предплечья `L2 = 0.255 м` (максимальный вылет руки `0.54 м`). На длинных винтовках (`M1 Garand`, `M14`, `M16`, `SSG 08`, `M82A1`) передняя точка цевья находится на расстоянии `0.55–0.63 м` от приклада, что приводило бы к неестественному залому/вытягиванию левого локтя (`clamped = true`).

Поэтому в `RAW_ANCHOR_TABLE` в `src/weapons/weaponFactory.ts`:
- `stock` привязан к реальному затыльнику приклада (или виртуальной проекции для пистолетов при удержании двумя руками).
- `gripR` точно совпадает с пистолетной рукояткой / шейкой приклада.
- `gripL` откалиброван на комфортную зону цевья/шасси перед шахтой магазина (`<= 0.48 м` от приклада), что проверено автотестом на **всех 20 видах оружия** для обеих моделей (`SAS` и `Phoenix`).

---

## 5. Жизненный цикл движка (`src/engine/main.ts`)

1. `createMapEngine(mountEl, callbacks)` поэтапно (с паузами `yieldFrame()`, чтобы не блокировать прогресс-бар загрузки) строит:
   - текстурную библиотеку `buildTextureLibrary()`,
   - здания `buildBuildings()`, землю/сайты/подземку `buildSitesAndGround()`, транспорт `buildVehiclesAndContainers()`, пропы `buildPropsAndAtmosphere()`,
   - `WeaponAssetPool` для выдачи 3D-моделей оружия (при этом `OperativeManager` остаётся опциональным и по умолчанию карта загружается без предустановленных ботов/отрядов),
   - `PlayerWeaponViewmodel`, прикреплённый к камере.
2. Внутри `requestAnimationFrame`:
   - обновляется `PlayerController` (коллизии AABB, рампы, подземка `Sewers`, захват мыши),
   - при наличии активного `operativeManager` обновляются оперативники (`operativeManager.update(dt, elapsed)`),
   - обновляется `PlayerWeaponViewmodel` (покачивание при ходьбе/спринте, смещение от мыши, центрирование при зуме `Z`, отдача, перезарядка),
   - рендерится сцена через композитор постобработки,
   - раз в кадр/тик отдаётся снапшот в React (`onHudUpdate(hud, stats, operatives, playerWeapon)`).
3. При закрытии/смене режима `dispose()` освобождает геометрии, материалы, текстуры, слушатели событий и WebGL-контекст.

---

## 6. Тестовое покрытие (`npm test`)

Скрипт запускает 6 тестовых наборов (`34` теста) через `tsx --test`:

| Файл тестов | Что проверяет |
| --- | --- |
| `src/engine/physics.test.ts` | Телепорты, проход под мостом Mid, коллизии с машинами/зданиями, спуск и подъём по лестницам Sewers, присед и прыжок. |
| `src/map/map.test.ts` | Нарезка стен с проёмами без щелей, высота земли `Y=0` в комнатах, каталог `>= 80` пропов, пресеты LOD, 24 здания с `FrontSide`. |
| `src/vehicles/vehicles.test.ts` | Колёса, все 7 силуэтов машин, автобус 10.8 м, 5 тяжёлых грузовиков, многослойное стекло и вмятины. |
| `src/character/characterSpec.test.ts` | Ботинки на полу `Y=0`, комплекции `standard/heavy`, двухкостная IK, обход коллайдеров брони, перезарядка и все позы SAS/Phoenix. |
| `src/entities/operativeManager.test.ts` | Валидность всех точек спавна и маршрутов патрулирования отрядов относительно коллайдеров карты. |
| `src/weapons/weapons.test.ts` | Точность реальных метров по оси `+Z` для всех 20 моделей оружия, вспышка выстрела и решение IK на скелетах SAS/Phoenix без `clamped`. |
