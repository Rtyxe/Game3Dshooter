import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import type { ArsenalScene } from '../arsenal/ArsenalScene';
import {
  ASSET_LIST,
  type AssetId,
  getAssetMeta,
  type RpgPhase,
} from '../arsenal/kinematics';
import { ArsenalControlDock } from './ArsenalControlDock';
import { ArsenalViewport } from './ArsenalViewport';

export interface ArsenalStudioViewProps {
  onBackToMap?: () => void;
}

export const ArsenalStudioView: React.FC<ArsenalStudioViewProps> = ({
  onBackToMap,
}) => {
  const sceneRef = useRef<ArsenalScene | null>(null);
  const [selectedAsset, setSelectedAsset] = useState<AssetId>('all');
  const [explodeAmount, setExplodeAmount] = useState(0);
  const [autoRotate, setAutoRotate] = useState(false);
  const [muted, setMuted] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [rpgPhase, setRpgPhase] = useState<RpgPhase>('idle');
  const [minigunFiring, setMinigunFiring] = useState(false);
  const [minigunSpinning, setMinigunSpinning] = useState(false);

  const currentMeta = getAssetMeta(selectedAsset);

  const handleSelectAsset = useCallback((id: AssetId) => {
    setSelectedAsset(id);
    sceneRef.current?.audio.playUiSelect();
  }, []);

  const handleFireRpg = useCallback(() => {
    sceneRef.current?.fireRpg();
  }, []);

  const handleToggleMinigun = useCallback(() => {
    setMinigunFiring((prev) => !prev);
  }, []);

  const handleAnimationStateChange = useCallback(
    (state: {
      rpgPhase: RpgPhase;
      minigunSpinning: boolean;
      minigunFiring: boolean;
    }) => {
      setRpgPhase(state.rpgPhase);
      setMinigunSpinning(state.minigunSpinning);
    },
    [],
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')
      ) {
        return;
      }
      if (e.key >= '1' && e.key <= '6') {
        const idx = Number(e.key) - 1;
        if (ASSET_LIST[idx]) {
          handleSelectAsset(ASSET_LIST[idx].id);
        }
      } else if (
        e.key === 'h' ||
        e.key === 'H' ||
        e.key === 'р' ||
        e.key === 'Р'
      ) {
        setCollapsed((c) => !c);
      } else if (e.code === 'Space') {
        e.preventDefault();
        if (selectedAsset === 'minigun') {
          setMinigunFiring((prev) => !prev);
        } else {
          sceneRef.current?.fireRpg();
        }
      } else if (e.key === 'Escape' && onBackToMap) {
        onBackToMap();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedAsset, handleSelectAsset, onBackToMap]);

  return (
    <main
      data-selected-asset={selectedAsset}
      data-rpg-phase={rpgPhase}
      data-minigun-firing={String(minigunFiring)}
      data-minigun-spinning={String(minigunSpinning)}
      className="relative h-screen w-screen overflow-hidden bg-[#11151c] text-slate-100 select-none"
    >
      <ArsenalViewport
        selectedAsset={selectedAsset}
        explodeAmount={explodeAmount}
        autoRotate={autoRotate}
        muted={muted}
        minigunFiring={minigunFiring}
        onSelectAsset={setSelectedAsset}
        onAnimationStateChange={handleAnimationStateChange}
        sceneRef={sceneRef}
      />

      {/* Top-Left Back Button + Minimal Header Badge */}
      <div className="pointer-events-none fixed top-4 left-4 z-10 flex flex-wrap items-start gap-2.5">
        {onBackToMap && (
          <button
            type="button"
            onClick={onBackToMap}
            className="pointer-events-auto inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl border border-white/15 bg-[#0e1116]/90 px-3 py-2 text-xs font-semibold text-slate-100 transition-colors hover:border-amber-400/60 hover:text-amber-300 shrink-0"
            title="Вернуться на карту Mirage Sector (Esc)"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Map Arena</span>
          </button>
        )}

        <header className="max-w-xl rounded-xl border border-white/10 bg-[#0e1116]/85 px-3.5 py-2">
          <h1 className="text-base font-bold tracking-tight text-white sm:text-lg">
            {currentMeta.title}
          </h1>
          <p className="mt-0.5 text-xs text-slate-300 sm:text-sm">
            <span>{currentMeta.subtitle}</span>
            <span className="whitespace-nowrap">
              <span className="mx-2 text-slate-500" aria-hidden="true">
                ·
              </span>
              <span className="text-slate-400">{currentMeta.partsLabel}</span>
            </span>
          </p>
        </header>
      </div>

      <ArsenalControlDock
        selectedAsset={selectedAsset}
        onSelectAsset={handleSelectAsset}
        rpgPhase={rpgPhase}
        onFireRpg={handleFireRpg}
        minigunFiring={minigunFiring}
        onToggleMinigun={handleToggleMinigun}
        explodeAmount={explodeAmount}
        onExplodeChange={setExplodeAmount}
        autoRotate={autoRotate}
        onToggleAutoRotate={() => setAutoRotate((r) => !r)}
        muted={muted}
        onToggleMuted={() => setMuted((m) => !m)}
        collapsed={collapsed}
        onToggleCollapsed={() => setCollapsed((c) => !c)}
      />
    </main>
  );
};
