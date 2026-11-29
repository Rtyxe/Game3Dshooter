import React, { useEffect, useRef } from 'react';
import { OperativeMinimapMarker, renderTacticalMinimap } from '../engine/minimap';
import { ZONES, ZoneId } from '../map/layout';

interface MinimapProps {
  playerX: number;
  playerZ: number;
  playerYaw: number;
  currentZone: ZoneId;
  expanded: boolean;
  operatives?: OperativeMinimapMarker[];
  onTeleportZone?: (zoneId: ZoneId) => void;
  onCloseExpanded?: () => void;
}

export const Minimap: React.FC<MinimapProps> = ({
  playerX,
  playerZ,
  playerYaw,
  currentZone,
  expanded,
  operatives,
  onTeleportZone,
  onCloseExpanded,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const w = expanded ? 720 : 204;
  const h = expanded ? 540 : 152;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    renderTacticalMinimap(ctx, w, h, {
      playerX,
      playerZ,
      playerYaw,
      showAllLabels: expanded,
      highlightZone: currentZone,
      operatives,
    });
  }, [playerX, playerZ, playerYaw, currentZone, expanded, operatives, w, h]);

  if (!expanded) {
    return (
      <div className="pointer-events-auto rounded border border-[#D4B483]/35 bg-[#161411]/90 p-1 shadow-lg">
        <canvas
          ref={canvasRef}
          width={w}
          height={h}
          className="block rounded-xs"
          aria-label="Tactical Radar Minimap"
        />
        <div className="mt-1 flex items-center justify-between px-1 text-[10px] tracking-wider text-[#D4B483]/80 tabular-nums">
          <span>{currentZone}</span>
          <span>M MAP</span>
        </div>
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center bg-[#0E0D0B]/75 p-4 pointer-events-auto"
      role="dialog"
      aria-label="Tactical Top-Down Map"
    >
      <div className="flex max-w-[96vw] flex-col gap-3 rounded-md border border-[#D4B483]/40 bg-[#151310] p-4 shadow-2xl">
        <div className="flex items-center justify-between gap-4 border-b border-[#D4B483]/20 pb-2">
          <div>
            <h2 className="text-base font-bold tracking-wider text-[#F2E5CE]">
              SECTOR BLUEPRINT · TOP-DOWN VIEW
            </h2>
            <p className="text-xs text-[#C9A56B]">
              Select a sector below to deploy directly, or press M to return to camera view.
            </p>
          </div>
          <button
            type="button"
            onClick={onCloseExpanded}
            className="rounded border border-[#D4B483]/40 bg-[#252019] px-3 py-1.5 text-xs font-semibold text-[#F2E5CE] hover:bg-[#342D23] focus-visible:outline-2 focus-visible:outline-[#E08B36] whitespace-nowrap shrink-0"
          >
            Close [M]
          </button>
        </div>

        <div className="relative overflow-hidden rounded border border-[#D4B483]/25">
          <canvas
            ref={canvasRef}
            width={w}
            height={h}
            className="block max-h-[65vh] w-auto max-w-full"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {ZONES.map((z) => {
            const active = z.id === currentZone;
            return (
              <button
                key={z.id}
                type="button"
                onClick={() => {
                  onTeleportZone?.(z.id);
                  onCloseExpanded?.();
                }}
                className={`rounded px-2.5 py-1.5 text-xs font-semibold tracking-wide transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#D9482B] text-white'
                    : 'bg-[#221E18] text-[#E6D5B8] hover:bg-[#332C22]'
                }`}
              >
                {z.label}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
