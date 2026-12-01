import {
  ChevronDown,
  ChevronUp,
  Flame,
  RotateCw,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { ASSET_LIST, type AssetId, type RpgPhase } from '../three/kinematics';

export interface ControlDockProps {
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

export function ControlDock({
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
}: ControlDockProps) {
  const rpgBusy = rpgPhase !== 'idle';

  return (
    <div
      className={`fixed bottom-4 left-1/2 -translate-x-1/2 z-20 w-[min(940px,95vw)] transition-transform duration-200 ease-out ${
        collapsed ? 'translate-y-[calc(100%-30px)]' : 'translate-y-0'
      }`}
    >
      {/* Collapse / Expand tab attached to top edge of dock */}
      <div className="flex justify-center mb-1.5">
        <button
          type="button"
          onClick={onToggleCollapsed}
          aria-expanded={!collapsed}
          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-t-lg bg-[#161b24]/95 border border-b-0 border-white/10 text-xs font-medium text-slate-300 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {collapsed ? (
            <>
              <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Показать панель</span>
            </>
          ) : (
            <>
              <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Скрыть панель</span>
            </>
          )}
        </button>
      </div>

      {/* Main Dock Surface (no backdrop-blur over WebGL) */}
      <div className="bg-[#151a22]/96 border border-white/12 rounded-2xl p-2 sm:p-3 shadow-2xl space-y-2 sm:space-y-2.5">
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
                className={`px-3 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-400 ${
                  active
                    ? 'bg-amber-500 text-slate-950 font-semibold'
                    : 'bg-white/[0.04] text-slate-300 hover:bg-white/[0.09] hover:text-white'
                }`}
              >
                {item.title}
              </button>
            );
          })}
        </div>

        {/* Row 2: Weapon Firing Animations + Exploded View + Camera/Audio toggles */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-white/[0.08]">
          {/* Firing controls */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onFireRpg}
              disabled={rpgBusy}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-400 ${
                rpgBusy
                  ? 'bg-amber-500/30 text-amber-200 cursor-wait'
                  : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
              }`}
            >
              <Flame className="w-4 h-4" aria-hidden="true" />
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
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-400 ${
                minigunFiring
                  ? 'bg-red-600 hover:bg-red-500 text-white'
                  : 'bg-white/[0.08] hover:bg-white/[0.14] text-slate-100 border border-white/10'
              }`}
            >
              <Zap className="w-4 h-4" aria-hidden="true" />
              <span>
                {minigunFiring ? 'Остановить миниган' : 'Огонь минигана'}
              </span>
            </button>
          </div>

          {/* Exploded View slider & utility buttons */}
          <div className="flex items-center gap-3 ml-auto">
            <label className="flex items-center gap-2.5 text-xs text-slate-300 whitespace-nowrap shrink-0">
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
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                autoRotate
                  ? 'bg-slate-200 text-slate-950'
                  : 'bg-white/[0.06] text-slate-300 hover:bg-white/[0.12] hover:text-white'
              }`}
            >
              <RotateCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Вращение</span>
            </button>

            <button
              type="button"
              aria-pressed={!muted}
              aria-label={muted ? 'Включить звук' : 'Выключить звук'}
              onClick={onToggleMuted}
              className="inline-flex items-center justify-center w-9 h-9 rounded-lg bg-white/[0.06] text-slate-300 hover:bg-white/[0.12] hover:text-white transition-colors shrink-0 cursor-pointer"
            >
              {muted ? (
                <VolumeX className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Volume2 className="w-4 h-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
