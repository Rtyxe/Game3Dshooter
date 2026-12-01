import { useCallback, useEffect, useRef, useState } from 'react';
import { ArmoryViewport } from './components/ArmoryViewport';
import { ControlDock } from './components/ControlDock';
import type { ArmoryScene } from './three/ArmoryScene';
import {
  ASSET_LIST,
  type AssetId,
  getAssetMeta,
  type RpgPhase,
} from './three/kinematics';

export default function App() {
  const sceneRef = useRef<ArmoryScene | null>(null);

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

  // Keyboard shortcuts: 1-6 switch models, H toggles panel, Space fires
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        return;
      }

      if (e.key >= '1' && e.key <= '6') {
        const idx = Number(e.key) - 1;
        if (ASSET_LIST[idx]) {
          handleSelectAsset(ASSET_LIST[idx].id);
        }
      } else if (e.key === 'h' || e.key === 'H' || e.key === 'р' || e.key === 'Р') {
        setCollapsed((c) => !c);
      } else if (e.code === 'Space') {
        e.preventDefault();
        if (selectedAsset === 'minigun') {
          setMinigunFiring((prev) => !prev);
        } else {
          sceneRef.current?.fireRpg();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedAsset, handleSelectAsset]);

  return (
    <main
      data-selected-asset={selectedAsset}
      data-rpg-phase={rpgPhase}
      data-minigun-firing={String(minigunFiring)}
      data-minigun-spinning={String(minigunSpinning)}
      className="relative w-screen h-screen overflow-hidden bg-[#11151c] text-slate-100 select-none"
    >
      {/* Full-bleed unobstructed 3D viewport */}
      <ArmoryViewport
        selectedAsset={selectedAsset}
        explodeAmount={explodeAmount}
        autoRotate={autoRotate}
        muted={muted}
        minigunFiring={minigunFiring}
        onSelectAsset={setSelectedAsset}
        onAnimationStateChange={handleAnimationStateChange}
        sceneRef={sceneRef}
      />

      {/* Minimal Top-Left Header Badge (zero pills, zero telemetry clutter) */}
      <header className="pointer-events-none fixed top-4 left-4 z-10 max-w-xl rounded-xl bg-[#0e1116]/75 px-3.5 py-2.5">
        <h1 className="text-lg sm:text-xl font-bold tracking-tight text-white">
          {currentMeta.title}
        </h1>
        <p className="mt-0.5 text-xs sm:text-sm text-slate-300">
          <span>{currentMeta.subtitle}</span>
          <span className="whitespace-nowrap">
            <span className="mx-2 text-slate-500" aria-hidden="true">
              ·
            </span>
            <span className="text-slate-400">{currentMeta.partsLabel}</span>
          </span>
        </p>
      </header>

      {/* Unified Collapsible Bottom Control Dock */}
      <ControlDock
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
}
