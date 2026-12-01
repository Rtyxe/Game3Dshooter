import {
  ChevronDown,
  ChevronUp,
  Flame,
  RotateCw,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { ASSET_LIST, type AssetId, type RpgPhase } from '../arsenal/kinematics';

export interface ArsenalControlDockProps {
  selectedAsset: AssetId;
  onSelectAsset: (id: AssetId) => void;
  rpgPhase: RpgPhase;
  onFireRpg: () => void;
  minigunFiring: boolean;
  onToggleMinigun: () => void;
  explodeAmount: number;
  onExplodeChange: (value: number) => void;
  autoRotate: boolean;
  onToggleAutoRotate: () => void;
  muted: boolean;
  onToggleMuted: () => void;
  collapsed: boolean;
  onToggleCollapsed: () => void;
}

export function ArsenalControlDock({
  selectedAsset,
  onSelectAsset,
  rpgPhase,
  onFireRpg,
  minigunFiring,
  onToggleMinigun,
  explodeAmount,
  onExplodeChange,
  autoRotate,
  onToggleAutoRotate,
  muted,
  onToggleMuted,
  collapsed,
  onToggleCollapsed,
}: ArsenalControlDockProps) {
  const rpgBusy = rpgPhase !== 'idle';

  return (
    <div
      className={`fixed bottom-4 left-1/2 z-20 w-[min(940px,95vw)] -translate-x-1/2 transition-transform duration-200 ease-out ${
        collapsed ? 'translate-y-[calc(100%-30px)]' : 'translate-y-0'
      }`}
    >
      <div className="mb-1.5 flex justify-center">
        <button
          type="button"
          onClick={onToggleCollapsed}
          aria-expanded={!collapsed}
          className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-t-lg border border-b-0 border-white/10 bg-[#161b24]/95 px-3 py-1 text-xs font-medium text-slate-300 transition-colors hover:text-white shrink-0"
        >
          {collapsed ? (
            <>
              <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Показать панель</span>
            </>
          ) : (
            <>
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Скрыть панель</span>
            </>
          )}
        </button>
      </div>

      <div className="space-y-2 rounded-2xl border border-white/12 bg-[#151a22]/96 p-2 shadow-2xl sm:space-y-2.5 sm:p-3">
        {/* Row 1: Model selector tabs */}
        <div
          role="tablist"
          aria-label="Выбор 3D-модели"
          className="flex items-center gap-1 overflow-x-auto pb-0.5"
        >
          {ASSET_LIST.map((item) => {
            const active = selectedAsset === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onSelectAsset(item.id)}
                className={`cursor-pointer whitespace-nowrap rounded-lg px-3 py-2 text-xs font-medium transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-amber-400 ${
                  active
                    ? 'bg-amber-500 font-semibold text-slate-950'
                    : 'bg-white/[0.04] text-slate-300 hover:bg-white/[0.09] hover:text-white'
                }`}
              >
                {item.title}
              </button>
            );
          })}
        </div>

        {/* Row 2: Weapon Firing Animations + Exploded View + Camera/Audio toggles */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.08] pt-1">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onFireRpg}
              disabled={rpgBusy}
              className={`inline-flex items-center gap-2 whitespace-nowrap rounded-lg px-4 py-2 text-xs font-semibold transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-amber-400 ${
                rpgBusy
                  ? 'cursor-wait bg-amber-500/30 text-amber-200'
                  : 'cursor-pointer bg-amber-500 text-slate-950 hover:bg-amber-400'
              }`}
            >
              <Flame className="h-4 w-4" aria-hidden="true" />
              <span>
                {rpgPhase === 'firing'
                  ? 'Пуск ракеты...'
                  : rpgPhase === 'reloading'
                    ? 'Перезарядка...'
                    : 'Выстрел РПГ'}
              </span>
            </button>
            <button
              type="button"
              aria-pressed={minigunFiring}
              onClick={onToggleMinigun}
              className={`inline-flex cursor-pointer items-center gap-2 whitespace-nowrap rounded-lg px-4 py-2 text-xs font-semibold transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-amber-400 ${
                minigunFiring
                  ? 'bg-red-600 text-white hover:bg-red-500'
                  : 'border border-white/10 bg-white/[0.08] text-slate-100 hover:bg-white/[0.14]'
              }`}
            >
              <Zap className="h-4 w-4" aria-hidden="true" />
              <span>
                {minigunFiring ? 'Остановить миниган' : 'Огонь минигана'}
              </span>
            </button>
          </div>

          <div className="ml-auto flex items-center gap-3">
            <label className="flex items-center gap-2.5 whitespace-nowrap text-xs text-slate-300 shrink-0">
              <span>Разборка</span>
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(explodeAmount * 100)}
                onChange={(e) => onExplodeChange(Number(e.target.value) / 100)}
                aria-label="Степень разборки моделей"
                className="arsenal-slider w-24 sm:w-28"
              />
              <span className="font-mono-tabular w-9 text-right text-slate-400">
                {Math.round(explodeAmount * 100)}%
              </span>
            </label>

            <button
              type="button"
              aria-pressed={autoRotate}
              aria-label="Автоматическое вращение камеры"
              onClick={onToggleAutoRotate}
              className={`inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-2 text-xs font-medium transition-colors shrink-0 ${
                autoRotate
                  ? 'bg-slate-200 text-slate-950'
                  : 'bg-white/[0.06] text-slate-300 hover:bg-white/[0.12] hover:text-white'
              }`}
            >
              <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Вращение</span>
            </button>

            <button
              type="button"
              aria-pressed={!muted}
              aria-label={muted ? 'Включить звук' : 'Выключить звук'}
              onClick={onToggleMuted}
              className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg bg-white/[0.06] text-slate-300 transition-colors hover:bg-white/[0.12] hover:text-white shrink-0"
            >
              {muted ? (
                <VolumeX className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Volume2 className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
