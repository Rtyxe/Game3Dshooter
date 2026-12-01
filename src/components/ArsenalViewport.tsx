import React, { useEffect, useRef, useState } from 'react';
import { ArsenalScene } from '../arsenal/ArsenalScene';
import type { AssetId, RpgPhase } from '../arsenal/kinematics';

export interface ArsenalViewportProps {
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
  sceneRef: React.MutableRefObject<ArsenalScene | null>;
}

export function ArsenalViewport({
  selectedAsset,
  explodeAmount,
  autoRotate,
  muted,
  minigunFiring,
  onSelectAsset,
  onAnimationStateChange,
  sceneRef,
}: ArsenalViewportProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [contextLost, setContextLost] = useState(false);

  const callbacksRef = useRef({ onSelectAsset, onAnimationStateChange });
  callbacksRef.current = { onSelectAsset, onAnimationStateChange };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const scene = new ArsenalScene(container, {
      onSelectAsset: (id) => callbacksRef.current.onSelectAsset(id),
      onAnimationStateChange: (st) =>
        callbacksRef.current.onAnimationStateChange(st),
      onWebglLost: (lost) => setContextLost(lost),
    });
    sceneRef.current = scene;

    (
      window as unknown as {
        __ARSENAL_DEBUG__?: () => ReturnType<ArsenalScene['getDebugState']>;
      }
    ).__ARSENAL_DEBUG__ = () => scene.getDebugState();

    return () => {
      delete (
        window as unknown as {
          __ARSENAL_DEBUG__?: () => ReturnType<ArsenalScene['getDebugState']>;
        }
      ).__ARSENAL_DEBUG__;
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
    <div className="relative h-full w-full">
      <div
        ref={mountRef}
        data-testid="arsenal-canvas-container"
        className="h-full w-full cursor-grab active:cursor-grabbing"
      />
      {contextLost && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#0e1116] p-6 text-slate-200">
          <div className="max-w-md space-y-2 text-center">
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
