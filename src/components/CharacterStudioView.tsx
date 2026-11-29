import React, { useCallback, useEffect, useState } from 'react';
import { BodyBuildId, OperativeId, PoseId } from '../character/characterSpec';
import { CameraPresetId, LightingPresetId } from '../showroom/characterStudioSpec';
import { CharacterStudioOverlay } from './CharacterStudioOverlay';
import { CharacterStudioViewport } from './CharacterStudioViewport';

export interface CharacterStudioViewProps {
  onBackToMap?: () => void;
}

export const CharacterStudioView: React.FC<CharacterStudioViewProps> = ({ onBackToMap }) => {
  const [operativeId, setOperativeId] = useState<OperativeId>('sas');
  const [bodyBuild, setBodyBuild] = useState<BodyBuildId>('heavy');
  const [poseId, setPoseId] = useState<PoseId>('aim');
  const [cameraPreset, setCameraPreset] = useState<CameraPresetId>('full');
  const [cameraPresetTick, setCameraPresetTick] = useState(0);
  const [lightingId, setLightingId] = useState<LightingPresetId>('studio');
  const [explodeFactor, setExplodeFactor] = useState(0);
  const [autoRotate, setAutoRotate] = useState(false);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [debugMode, setDebugMode] = useState(false);
  const [selectedPartId, setSelectedPartId] = useState<string | null>(null);

  const handleSelectCamera = useCallback((id: CameraPresetId) => {
    setCameraPreset(id);
    setCameraPresetTick((t) => t + 1);
  }, []);

  const handleSelectOperative = useCallback((id: OperativeId) => {
    setOperativeId(id);
    setSelectedPartId(null);
  }, []);

  const handleSelectBodyBuild = useCallback((id: BodyBuildId) => {
    setBodyBuild(id);
    setSelectedPartId(null);
  }, []);

  useEffect(() => {
    document.body.dataset.operative = operativeId;
    document.body.dataset.build = bodyBuild;
    document.body.dataset.pose = poseId;
    document.body.dataset.camera = cameraPreset;
    document.body.dataset.debug = String(debugMode);
  }, [operativeId, bodyBuild, poseId, cameraPreset, debugMode]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }
      if (e.key === 'F3') {
        e.preventDefault();
        setDebugMode((v) => !v);
      } else if (e.key === 'h' || e.key === 'H') {
        setDockCollapsed((prev) => !prev);
      } else if (e.key === '1') {
        setOperativeId('sas');
      } else if (e.key === '2') {
        setOperativeId('phoenix');
      } else if (e.key === 'b' || e.key === 'B') {
        setBodyBuild((prev) => (prev === 'heavy' ? 'standard' : 'heavy'));
      } else if (e.key === 'r' || e.key === 'R') {
        setPoseId((prev) => (prev === 'run' ? 'idle' : 'run'));
      } else if (e.key === 'Escape' && onBackToMap) {
        onBackToMap();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onBackToMap]);

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[#181c22]">
      <CharacterStudioViewport
        operativeId={operativeId}
        bodyBuild={bodyBuild}
        poseId={poseId}
        cameraPreset={cameraPreset}
        cameraPresetTick={cameraPresetTick}
        lightingId={lightingId}
        explodeFactor={explodeFactor}
        autoRotate={autoRotate}
        debugMode={debugMode}
        onSelectPart={setSelectedPartId}
      />
      <CharacterStudioOverlay
        operativeId={operativeId}
        onSelectOperative={handleSelectOperative}
        bodyBuild={bodyBuild}
        onSelectBodyBuild={handleSelectBodyBuild}
        poseId={poseId}
        onSelectPose={setPoseId}
        cameraPreset={cameraPreset}
        onSelectCamera={handleSelectCamera}
        lightingId={lightingId}
        onSelectLighting={setLightingId}
        explodeFactor={explodeFactor}
        onChangeExplode={setExplodeFactor}
        autoRotate={autoRotate}
        onToggleAutoRotate={() => setAutoRotate((v) => !v)}
        dockCollapsed={dockCollapsed}
        onToggleDock={() => setDockCollapsed((v) => !v)}
        selectedPartId={selectedPartId}
        onClearSelectedPart={() => setSelectedPartId(null)}
        onBackToMap={onBackToMap}
      />
    </main>
  );
};
