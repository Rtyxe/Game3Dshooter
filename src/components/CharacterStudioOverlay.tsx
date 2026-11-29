import React from 'react';
import {
  ArrowLeft,
  Camera,
  ChevronDown,
  ChevronUp,
  Layers,
  RotateCw,
  Sun,
  User,
  X,
} from 'lucide-react';
import {
  BODY_BUILDS,
  BodyBuildId,
  OPERATIVE_PROFILES,
  OperativeId,
  POSES,
  PoseId,
} from '../character/characterSpec';
import {
  CAMERA_PRESETS,
  CameraPresetId,
  LIGHTING_PRESETS,
  LightingPresetId,
  PART_CATALOG,
} from '../showroom/characterStudioSpec';

export interface CharacterStudioOverlayProps {
  operativeId: OperativeId;
  onSelectOperative: (id: OperativeId) => void;
  bodyBuild: BodyBuildId;
  onSelectBodyBuild: (id: BodyBuildId) => void;
  poseId: PoseId;
  onSelectPose: (id: PoseId) => void;
  cameraPreset: CameraPresetId;
  onSelectCamera: (id: CameraPresetId) => void;
  lightingId: LightingPresetId;
  onSelectLighting: (id: LightingPresetId) => void;
  explodeFactor: number;
  onChangeExplode: (val: number) => void;
  autoRotate: boolean;
  onToggleAutoRotate: () => void;
  dockCollapsed: boolean;
  onToggleDock: () => void;
  selectedPartId: string | null;
  onClearSelectedPart: () => void;
  onBackToMap?: () => void;
}

export const CharacterStudioOverlay: React.FC<CharacterStudioOverlayProps> = ({
  operativeId,
  onSelectOperative,
  bodyBuild,
  onSelectBodyBuild,
  poseId,
  onSelectPose,
  cameraPreset,
  onSelectCamera,
  lightingId,
  onSelectLighting,
  explodeFactor,
  onChangeExplode,
  autoRotate,
  onToggleAutoRotate,
  dockCollapsed,
  onToggleDock,
  selectedPartId,
  onClearSelectedPart,
  onBackToMap,
}) => {
  const profile = OPERATIVE_PROFILES[operativeId];
  const partMeta = selectedPartId ? PART_CATALOG[selectedPartId] : null;
  const buildOrder: BodyBuildId[] = ['heavy', 'standard'];

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between px-3 pt-3 sm:px-5 sm:pt-5 pb-0">
      {/* Top Row: Minimal Title Header + Return to Map + Optional Clicked-Part Inspector */}
      <div className="flex flex-col sm:flex-row items-start justify-between gap-2.5 sm:gap-4">
        <div className="pointer-events-auto flex flex-wrap items-center gap-2.5">
          {onBackToMap && (
            <button
              type="button"
              onClick={onBackToMap}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-[#14181f]/90 px-3 py-2 text-xs font-semibold text-slate-100 hover:bg-[#1e242e] focus-visible:outline-2 focus-visible:outline-[#e2a84b] whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="h-3.5 w-3.5 text-[#e2a84b]" />
              <span>Map Arena</span>
            </button>
          )}
          <header className="max-w-lg rounded-lg border border-white/10 bg-[#14181f]/88 px-3.5 py-2 sm:px-4 sm:py-2.5">
            <h1 className="font-display text-base sm:text-lg font-semibold tracking-tight text-slate-100 leading-tight">
              {profile.name}
            </h1>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-300">
              <span>{profile.faction}</span>
              <span aria-hidden="true" className="text-slate-500">·</span>
              <span className="text-[#e2a84b] font-medium">
                {BODY_BUILDS[bodyBuild].label} Build
              </span>
              <span aria-hidden="true" className="text-slate-500">·</span>
              <span>{profile.weaponName}</span>
              <span aria-hidden="true" className="text-slate-500">·</span>
              <span className="font-mono-tabular text-slate-400">{profile.partCount} parts</span>
            </div>
          </header>
        </div>

        {partMeta && (
          <aside
            aria-label="Selected gear part details"
            className="pointer-events-auto w-full sm:w-72 rounded-lg border border-white/12 bg-[#14181f]/92 p-3 sm:p-3.5 text-left shadow-lg"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-[11px] font-medium tracking-wide text-[#e2a84b]">
                  {partMeta.category}
                </div>
                <h2 className="font-display text-sm font-semibold text-slate-100 mt-0.5">
                  {partMeta.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={onClearSelectedPart}
                aria-label="Close part details"
                className="rounded p-1 text-slate-400 hover:bg-white/10 hover:text-slate-100 focus-visible:outline-2 focus-visible:outline-[#e2a84b]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
              {partMeta.materialNote}
            </p>
          </aside>
        )}
      </div>

      {/* Bottom Center: Collapsible Unified Control Dock */}
      <div className="flex flex-col items-center w-full">
        <div
          className="pointer-events-auto flex flex-col items-center transition-transform duration-200 ease-out"
          style={{
            transform: dockCollapsed ? 'translateY(calc(100% - 30px))' : 'translateY(-16px)',
            maxWidth: 'min(1220px, 96vw)',
            width: '100%',
          }}
        >
          <button
            type="button"
            onClick={onToggleDock}
            aria-expanded={!dockCollapsed}
            aria-label={dockCollapsed ? 'Show controls' : 'Hide controls'}
            className="flex items-center gap-1.5 rounded-t-lg border border-b-0 border-white/12 bg-[#14181f]/92 px-3.5 py-1.5 text-xs font-medium text-slate-200 hover:text-white focus-visible:outline-2 focus-visible:outline-[#e2a84b] whitespace-nowrap shrink-0"
          >
            {dockCollapsed ? (
              <>
                <ChevronUp className="h-3.5 w-3.5 text-[#e2a84b]" />
                <span>Show Controls</span>
              </>
            ) : (
              <>
                <ChevronDown className="h-3.5 w-3.5 text-[#e2a84b]" />
                <span>Hide Controls</span>
              </>
            )}
          </button>

          <div className="w-full rounded-xl border border-white/12 bg-[#14181f]/94 px-3.5 py-3 shadow-2xl">
            <div className="flex flex-col gap-2.5">
              {/* Row 1: Operative Switcher + Build Switcher + Pose Selector + Explode Slider */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5" role="group" aria-label="Character model">
                  <span className="hidden lg:inline-flex items-center gap-1 text-[11px] font-medium text-slate-400 mr-0.5 whitespace-nowrap">
                    <User className="h-3.5 w-3.5" />
                    Model
                  </span>
                  <div className="flex items-center gap-1 rounded-lg bg-[#0d1015] p-1 border border-white/8">
                    {(Object.keys(OPERATIVE_PROFILES) as OperativeId[]).map((id) => {
                      const active = operativeId === id;
                      const label = id === 'sas' ? 'SAS Operative' : 'Phoenix Operative';
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => onSelectOperative(id)}
                          aria-pressed={active}
                          className={`px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#e2a84b] ${
                            active
                              ? 'bg-[#e2a84b] text-[#11151b]'
                              : 'text-slate-300 hover:bg-white/8 hover:text-white'
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex items-center gap-1.5" role="group" aria-label="Character body build">
                  <span className="hidden lg:inline text-[11px] font-medium text-slate-400 whitespace-nowrap">
                    Build
                  </span>
                  <div className="flex items-center gap-1 rounded-lg bg-[#0d1015] p-1 border border-white/8">
                    {buildOrder.map((id) => {
                      const active = bodyBuild === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => onSelectBodyBuild(id)}
                          aria-pressed={active}
                          className={`px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#e2a84b] ${
                            active
                              ? 'bg-white/16 text-white'
                              : 'text-slate-300 hover:bg-white/8 hover:text-white'
                          }`}
                        >
                          {BODY_BUILDS[id].label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[#0d1015] p-1 border border-white/8" role="group" aria-label="Character pose">
                  {(Object.keys(POSES) as PoseId[]).map((id) => {
                    const active = poseId === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => onSelectPose(id)}
                        aria-pressed={active}
                        className={`px-2 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#e2a84b] ${
                          active
                            ? 'bg-white/16 text-white'
                            : 'text-slate-300 hover:bg-white/8 hover:text-white'
                        }`}
                      >
                        {POSES[id].label}
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-2 ml-auto">
                  <label
                    htmlFor="gear-explode-slider"
                    className="flex items-center gap-1.5 text-xs font-medium text-slate-300 whitespace-nowrap"
                  >
                    <Layers className="h-3.5 w-3.5 text-[#e2a84b]" />
                    <span>Explode</span>
                  </label>
                  <input
                    id="gear-explode-slider"
                    type="range"
                    min={0}
                    max={1}
                    step={0.01}
                    value={explodeFactor}
                    onChange={(e) => onChangeExplode(parseFloat(e.target.value))}
                    className="studio-slider w-20 sm:w-24"
                  />
                  <span className="font-mono-tabular w-9 text-right text-xs text-slate-300">
                    {Math.round(explodeFactor * 100)}%
                  </span>
                </div>
              </div>

              <div className="h-px w-full bg-white/8" />

              {/* Row 2: Camera Angles + Lighting + Auto-Rotate */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Camera views">
                  <span className="hidden sm:inline-flex items-center gap-1 text-[11px] font-medium text-slate-400 mr-1 whitespace-nowrap">
                    <Camera className="h-3.5 w-3.5" />
                    View
                  </span>
                  {(Object.keys(CAMERA_PRESETS) as CameraPresetId[]).map((id) => {
                    const active = cameraPreset === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => onSelectCamera(id)}
                        aria-pressed={active}
                        className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#e2a84b] ${
                          active
                            ? 'bg-white/16 text-white'
                            : 'text-slate-300 hover:bg-white/8 hover:text-white'
                        }`}
                      >
                        {CAMERA_PRESETS[id].label}
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-1.5 ml-auto">
                  <span className="hidden md:inline-flex items-center gap-1 text-[11px] font-medium text-slate-400 mr-0.5 whitespace-nowrap">
                    <Sun className="h-3.5 w-3.5" />
                    Light
                  </span>
                  {(Object.keys(LIGHTING_PRESETS) as LightingPresetId[]).map((id) => {
                    const active = lightingId === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => onSelectLighting(id)}
                        aria-pressed={active}
                        className={`px-2 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#e2a84b] ${
                          active
                            ? 'bg-white/16 text-white'
                            : 'text-slate-400 hover:bg-white/8 hover:text-slate-200'
                        }`}
                      >
                        {LIGHTING_PRESETS[id].label}
                      </button>
                    );
                  })}

                  <button
                    type="button"
                    onClick={onToggleAutoRotate}
                    aria-pressed={autoRotate}
                    aria-label="Toggle turntable rotation"
                    className={`ml-1 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium border transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#e2a84b] ${
                      autoRotate
                        ? 'border-[#e2a84b]/60 bg-[#e2a84b]/15 text-[#f3c372]'
                        : 'border-white/10 bg-[#0d1015] text-slate-300 hover:text-white'
                    }`}
                  >
                    <RotateCw className="h-3.5 w-3.5" />
                    <span>Spin</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
