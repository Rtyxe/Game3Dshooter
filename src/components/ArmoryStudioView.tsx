import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CameraPresetId, ViewSelection } from '../showroom/armoryStudioSpec';
import { armoryAudio } from '../weapons/audio';
import {
  FinishId,
  ModelMetrics,
  SERIES_WEAPONS,
  WeaponSeriesId,
} from '../weapons/weaponSpec';
import { ArmoryHUD } from './ArmoryHUD';
import { ArmoryViewport, ArmoryViewportHandle } from './ArmoryViewport';

export interface ArmoryStudioViewProps {
  onBackToMap?: () => void;
}

export const ArmoryStudioView: React.FC<ArmoryStudioViewProps> = ({ onBackToMap }) => {
  const viewportRef = useRef<ArmoryViewportHandle | null>(null);
  const [series, setSeries] = useState<WeaponSeriesId>('ak');
  const [selection, setSelection] = useState<ViewSelection>('ak47');
  const [finish, setFinish] = useState<FinishId>('standard');
  const [explode, setExplode] = useState(0);
  const [wireframe, setWireframe] = useState(false);
  const [autoRotate, setAutoRotate] = useState(false);
  const [muted, setMuted] = useState(false);
  const [cameraPreset, setCameraPreset] = useState<CameraPresetId>('hero');
  const [cameraPresetNonce, setCameraPresetNonce] = useState(0);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [metrics, setMetrics] = useState<ModelMetrics>({ triangles: 0, parts: 0 });

  const handleSelectSeries = useCallback((nextSeries: WeaponSeriesId) => {
    armoryAudio.playSelectorClick();
    setSeries(nextSeries);
    setSelection(SERIES_WEAPONS[nextSeries][0]);
  }, []);

  const handleSelectWeapon = useCallback((sel: ViewSelection) => {
    armoryAudio.playSelectorClick();
    setSelection(sel);
  }, []);

  const handleSelectFinish = useCallback((f: FinishId) => {
    armoryAudio.playSelectorClick();
    setFinish(f);
  }, []);

  const handleSelectCameraPreset = useCallback((preset: CameraPresetId) => {
    armoryAudio.playSelectorClick();
    setCameraPreset(preset);
    setCameraPresetNonce((n) => n + 1);
  }, []);

  const handleToggleMuted = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      armoryAudio.setMuted(next);
      return next;
    });
  }, []);

  const handleTriggerFire = useCallback(() => {
    viewportRef.current?.triggerFire();
  }, []);

  const handleExportGlb = useCallback(() => {
    armoryAudio.playSelectorClick();
    viewportRef.current?.exportGlb();
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }
      const list = SERIES_WEAPONS[series];
      if (e.key >= '1' && e.key <= '6') {
        const idx = Number(e.key) - 1;
        if (idx < list.length) {
          handleSelectWeapon(list[idx]);
        } else {
          handleSelectWeapon('all');
        }
      } else if (e.key === '7') {
        handleSelectWeapon('all');
      } else if (e.code === 'Space') {
        e.preventDefault();
        handleTriggerFire();
      } else if (e.key === 'h' || e.key === 'H' || e.key === 'р' || e.key === 'Р') {
        setDockCollapsed((c) => !c);
      } else if (e.key === 'Escape' && onBackToMap) {
        onBackToMap();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [series, handleSelectWeapon, handleTriggerFire, onBackToMap]);

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[#0d1015]">
      <ArmoryViewport
        ref={viewportRef}
        series={series}
        selection={selection}
        finish={finish}
        explode={explode}
        wireframe={wireframe}
        autoRotate={autoRotate}
        cameraPreset={cameraPreset}
        cameraPresetNonce={cameraPresetNonce}
        onMetricsChange={setMetrics}
      />
      <ArmoryHUD
        series={series}
        onSelectSeries={handleSelectSeries}
        selection={selection}
        onSelectWeapon={handleSelectWeapon}
        finish={finish}
        onSelectFinish={handleSelectFinish}
        explode={explode}
        onExplodeChange={setExplode}
        wireframe={wireframe}
        onToggleWireframe={() => setWireframe((w) => !w)}
        autoRotate={autoRotate}
        onToggleAutoRotate={() => setAutoRotate((a) => !a)}
        muted={muted}
        onToggleMuted={handleToggleMuted}
        cameraPreset={cameraPreset}
        onSelectCameraPreset={handleSelectCameraPreset}
        onTriggerFire={handleTriggerFire}
        onExportGlb={handleExportGlb}
        dockCollapsed={dockCollapsed}
        onToggleDock={() => setDockCollapsed((c) => !c)}
        metrics={metrics}
        onBackToMap={onBackToMap}
      />
    </main>
  );
};
