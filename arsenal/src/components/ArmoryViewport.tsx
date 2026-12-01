import { useEffect, useRef, useState } from 'react';
import { ArmoryScene } from '../three/ArmoryScene';
import type { AssetId, RpgPhase } from '../three/kinematics';

export interface ArmoryViewportProps {
  selectedAsset: AssetId;
  explodeAmount: number;
  autoRotate: boolean;
  muted: boolean;
  minigunFiring: boolean;
  onSelectAsset: (id: AssetId) => void;
  onAnimationStateChange: (state: {
    rpgPhase: RpgPhase;
    minigunSpinning: boolean;
    minigunFiring: boolean;
  }) => void;
  sceneRef: React.MutableRefObject<ArmoryScene | null>;
}

export function ArmoryViewport({
  selectedAsset,
  explodeAmount,
  autoRotate,
  muted,
  minigunFiring,
  onSelectAsset,
  onAnimationStateChange,
  sceneRef,
}: ArmoryViewportProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [contextLost, setContextLost] = useState(false);

  const callbacksRef = useRef({ onSelectAsset, onAnimationStateChange });
  callbacksRef.current = { onSelectAsset, onAnimationStateChange };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const scene = new ArmoryScene(container, {
      onSelectAsset: (id) => callbacksRef.current.onSelectAsset(id),
      onAnimationStateChange: (st) =>
        callbacksRef.current.onAnimationStateChange(st),
      onWebglLost: (lost) => setContextLost(lost),
    });
    sceneRef.current = scene;

    // Expose read-only state hook for verification
    (
      window as unknown as {
        __ARMORY_DEBUG__?: () => ReturnType<ArmoryScene['getDebugState']>;
      }
    ).__ARMORY_DEBUG__ = () => scene.getDebugState();

    return () => {
      delete (
        window as unknown as {
          __ARMORY_DEBUG__?: () => ReturnType<ArmoryScene['getDebugState']>;
        }
      ).__ARMORY_DEBUG__;
      scene.dispose();
      sceneRef.current = null;
    };
  }, [sceneRef]);

  useEffect(() => {
    sceneRef.current?.selectAsset(selectedAsset, false);
  }, [selectedAsset, sceneRef]);

  useEffect(() => {
    sceneRef.current?.setExplode(explodeAmount);
  }, [explodeAmount, sceneRef]);

  useEffect(() => {
    sceneRef.current?.setAutoRotate(autoRotate);
  }, [autoRotate, sceneRef]);

  useEffect(() => {
    sceneRef.current?.audio.setMuted(muted);
  }, [muted, sceneRef]);

  useEffect(() => {
    sceneRef.current?.setMinigunFiring(minigunFiring);
  }, [minigunFiring, sceneRef]);

  return (
    <div className="relative w-full h-full">
      <div
        ref={mountRef}
        data-testid="armory-canvas-container"
        className="w-full h-full cursor-grab active:cursor-grabbing"
      />
      {contextLost && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#0e1116] text-slate-200 p-6">
          <div className="max-w-md text-center space-y-2">
            <h2 className="text-lg font-semibold">Контекст WebGL приостановлен</h2>
            <p className="text-sm text-slate-400">
              Обновите страницу, чтобы восстановить 3D-сцену.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
