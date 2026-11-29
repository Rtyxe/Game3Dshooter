import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Crosshair,
  Download,
  Grid,
  RotateCw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  CAMERA_PRESETS,
  CameraPresetId,
  ViewSelection,
} from '../showroom/armoryStudioSpec';
import {
  FINISH_OPTIONS,
  FinishId,
  ModelMetrics,
  SERIES_ORDER,
  SERIES_WEAPONS,
  WEAPON_SPECS,
  WeaponSeriesId,
} from '../weapons/weaponSpec';

interface ArmoryHUDProps {
  series: WeaponSeriesId;
  onSelectSeries: (s: WeaponSeriesId) => void;
  selection: ViewSelection;
  onSelectWeapon: (sel: ViewSelection) => void;
  finish: FinishId;
  onSelectFinish: (f: FinishId) => void;
  explode: number;
  onExplodeChange: (val: number) => void;
  wireframe: boolean;
  onToggleWireframe: () => void;
  autoRotate: boolean;
  onToggleAutoRotate: () => void;
  muted: boolean;
  onToggleMuted: () => void;
  cameraPreset: CameraPresetId;
  onSelectCameraPreset: (preset: CameraPresetId) => void;
  onTriggerFire: () => void;
  onExportGlb: () => void;
  dockCollapsed: boolean;
  onToggleDock: () => void;
  metrics: ModelMetrics;
  onBackToMap?: () => void;
}

export function ArmoryHUD({
  series,
  onSelectSeries,
  selection,
  onSelectWeapon,
  finish,
  onSelectFinish,
  explode,
  onExplodeChange,
  wireframe,
  onToggleWireframe,
  autoRotate,
  onToggleAutoRotate,
  muted,
  onToggleMuted,
  cameraPreset,
  onSelectCameraPreset,
  onTriggerFire,
  onExportGlb,
  dockCollapsed,
  onToggleDock,
  metrics,
  onBackToMap,
}: ArmoryHUDProps) {
  const activeSpec = selection === 'all' ? null : WEAPON_SPECS[selection];
  const visibleWeaponIds = SERIES_WEAPONS[series];

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-4 sm:p-5">
      {/* Top Bar: Back + Brand + Series Switch + Weapon Selector + Actions */}
      <header className="pointer-events-auto flex flex-wrap items-center justify-between gap-3 sm:gap-5">
        <div className="flex flex-wrap items-center gap-2.5 sm:gap-4">
          {onBackToMap && (
            <button
              type="button"
              onClick={onBackToMap}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#141820]/95 border border-white/15 text-[#f1f4f8] hover:border-[#e59a38]/60 hover:text-[#ffd28e] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title="Вернуться на карту Mirage Sector (Esc)"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Map Arena</span>
            </button>
          )}
          <h1 className="font-display text-base sm:text-lg font-bold tracking-wide text-[#f1f4f8] whitespace-nowrap shrink-0">
            Арсенал · 3D
          </h1>

          {/* Series Switch */}
          <div
            role="group"
            aria-label="Выбор серии оружия"
            className="flex items-center gap-1 rounded-lg bg-[#141820]/95 border border-white/10 p-1 shrink-0"
          >
            {SERIES_ORDER.map((s) => {
              const active = series === s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => onSelectSeries(s.id)}
                  className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#e59a38] ${
                    active
                      ? 'bg-white/14 text-white font-semibold'
                      : 'text-[#9aa5b5] hover:text-white hover:bg-white/5'
                  }`}
                >
                  {s.label}
                </button>
              );
            })}
          </div>

          {/* Weapon Tabs */}
          <nav
            aria-label="Выбор модели оружия"
            className="flex items-center gap-1 rounded-lg bg-[#141820]/95 border border-white/10 p-1 overflow-x-auto max-w-full"
          >
            {visibleWeaponIds.map((id) => {
              const spec = WEAPON_SPECS[id];
              const active = selection === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onSelectWeapon(id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#e59a38] ${
                    active
                      ? 'bg-[#e59a38] text-[#111317] font-semibold'
                      : 'text-[#b5becb] hover:text-white hover:bg-white/5'
                  }`}
                >
                  {spec.code}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => onSelectWeapon('all')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#e59a38] ${
                selection === 'all'
                  ? 'bg-[#e59a38] text-[#111317] font-semibold'
                  : 'text-[#b5becb] hover:text-white hover:bg-white/5'
              }`}
            >
              Вся серия ({visibleWeaponIds.length})
            </button>
          </nav>
        </div>

        {/* Right Primary Actions */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onTriggerFire}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-[#1b202b]/95 border border-white/12 text-[#f1f4f8] hover:border-[#e59a38]/60 hover:text-[#ffd28e] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#e59a38]"
            title="Цикл затвора и отдача (Пробел)"
          >
            <Crosshair className="w-3.5 h-3.5 text-[#e59a38]" />
            <span>Выстрел</span>
          </button>
          <button
            type="button"
            onClick={onExportGlb}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#e59a38] text-[#111317] hover:bg-[#f0a848] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-white"
            title="Скачать 3D-модель в формате .GLB для игрового движка"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Экспорт .GLB</span>
          </button>
        </div>
      </header>

      {/* Bottom Collapsible Control Dock */}
      <div className="relative flex flex-col items-center w-full">
        <div
          className="pointer-events-auto flex flex-col items-center w-full transition-transform duration-200 ease-out"
          style={{
            maxWidth: 'min(940px, 94vw)',
            transform: dockCollapsed ? 'translateY(calc(100% - 28px))' : 'translateY(0)',
          }}
        >
          <button
            type="button"
            onClick={onToggleDock}
            className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-t-lg bg-[#13171f]/95 border border-b-0 border-white/10 text-[11px] font-medium text-[#9aa5b5] hover:text-white transition-colors cursor-pointer"
            title="Свернуть или развернуть панель (H)"
          >
            {dockCollapsed ? (
              <>
                <ChevronUp className="w-3.5 h-3.5" />
                <span>Развернуть панель</span>
              </>
            ) : (
              <>
                <ChevronDown className="w-3.5 h-3.5" />
                <span>Свернуть</span>
              </>
            )}
          </button>

          <div className="w-full rounded-xl bg-[#13171f]/95 border border-white/10 px-4 py-3 space-y-2.5 shadow-2xl">
            {/* Row 1: Camera Presets + Utility Toggles */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-white/8">
              <div className="flex items-center gap-1 overflow-x-auto max-w-full">
                {CAMERA_PRESETS.map((preset) => {
                  const active = cameraPreset === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => onSelectCameraPreset(preset.id)}
                      className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#e59a38] ${
                        active
                          ? 'bg-white/14 text-white'
                          : 'text-[#9aa5b5] hover:text-white hover:bg-white/6'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={onToggleWireframe}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    wireframe
                      ? 'bg-[#e59a38]/18 border-[#e59a38]/50 text-[#ffd28e]'
                      : 'bg-transparent border-white/10 text-[#9aa5b5] hover:text-white'
                  }`}
                  title="Показать полигональную сетку (Wireframe)"
                >
                  <Grid className="w-3.5 h-3.5" />
                  <span>Сетка</span>
                </button>
                <button
                  type="button"
                  onClick={onToggleAutoRotate}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    autoRotate
                      ? 'bg-[#e59a38]/18 border-[#e59a38]/50 text-[#ffd28e]'
                      : 'bg-transparent border-white/10 text-[#9aa5b5] hover:text-white'
                  }`}
                  title="Автоматическое вращение"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                  <span>Вращение</span>
                </button>
                <button
                  type="button"
                  onClick={onToggleMuted}
                  aria-label={muted ? 'Включить звук' : 'Выключить звук'}
                  className="inline-flex items-center justify-center p-1.5 rounded-md border border-white/10 text-[#9aa5b5] hover:text-white transition-colors cursor-pointer"
                  title={muted ? 'Включить звук' : 'Выключить звук'}
                >
                  {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>

            {/* Row 2: Exploded Slider + Unified Material Finishes */}
            <div className="flex flex-wrap items-center justify-between gap-4">
              <label className="flex items-center gap-3 min-w-[210px] flex-1 max-w-xs">
                <span className="text-xs font-medium text-[#b5becb] whitespace-nowrap shrink-0">
                  Разборка
                </span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={explode}
                  onChange={(e) => onExplodeChange(parseFloat(e.target.value))}
                  className="armory-slider w-full"
                />
                <span className="font-mono-num text-xs text-[#e59a38] w-9 text-right shrink-0">
                  {Math.round(explode * 100)}%
                </span>
              </label>

              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-xs font-medium text-[#9aa5b5] mr-1 whitespace-nowrap shrink-0">
                  Покрытие:
                </span>
                {FINISH_OPTIONS.map((opt) => {
                  const active = finish === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onSelectFinish(opt.id)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        active
                          ? 'bg-white/12 border-[#e59a38]/70 text-white'
                          : 'bg-transparent border-white/10 text-[#9aa5b5] hover:text-white'
                      }`}
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-xs border border-white/25 shrink-0"
                        style={{
                          background: `linear-gradient(135deg, ${opt.swatchPrimary} 50%, ${opt.swatchSecondary} 50%)`,
                        }}
                      />
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Row 3: Inline Technical Specs & Asset Summary */}
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 pt-1 text-xs text-[#9aa5b5]">
              {activeSpec ? (
                <>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="font-semibold text-[#f1f4f8]">{activeSpec.title}</span>
                    {activeSpec.faction && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-[#e59a38] font-medium">{activeSpec.faction}</span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-num">{activeSpec.caliber}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-num">{activeSpec.lengthMm} мм</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-num">Ствол {activeSpec.barrelMm} мм</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-num">{activeSpec.fireRateRpm} выстр/мин</span>
                  </div>
                  <div className="flex items-center gap-2 font-mono-num text-[#b5becb] shrink-0">
                    <span>{metrics.triangles.toLocaleString('ru-RU')} трис</span>
                    <span aria-hidden="true">·</span>
                    <span>{metrics.parts} деталей</span>
                  </div>
                </>
              ) : (
                <>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="font-semibold text-[#f1f4f8]">
                      Сравнение серии в едином игровом стиле
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{visibleWeaponIds.map((id) => WEAPON_SPECS[id].code).join(', ')}</span>
                  </div>
                  <div className="flex items-center gap-2 font-mono-num text-[#b5becb] shrink-0">
                    <span>{metrics.triangles.toLocaleString('ru-RU')} трис всего</span>
                    <span aria-hidden="true">·</span>
                    <span>{visibleWeaponIds.length} моделей</span>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
