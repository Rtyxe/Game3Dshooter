import { useCallback, useEffect, useRef, useState } from 'react';
import { CharacterStudioView } from './components/CharacterStudioView';
import { DevEditorModal } from './components/DevEditorModal';
import { Minimap } from './components/Minimap';
import {
  BuildingInspectorInfo,
  createMapEngine,
  DevObjectInfo,
  EngineProfilerStats,
  MapEngineHandle,
  OperativeSnapshot,
  RenderDebugReport,
} from './engine/main';
import { PlayerHudSnapshot } from './engine/player';
import { ZONES, ZoneId } from './map/layout';
import { QualityLevel } from './map/mapBridge';

type WorkspaceMode = 'arena' | 'studio';
type GamePhase = 'loading' | 'title' | 'playing' | 'paused';

const QUICK_ZONES: ZoneId[] = ['T SPAWN', 'MID', 'A SITE', 'B SITE', 'CT SPAWN', 'SEWERS'];
const QUALITY_LEVELS: QualityLevel[] = ['low', 'medium', 'high', 'ultra'];

const INITIAL_HUD: PlayerHudSnapshot = {
  zone: 'T SPAWN',
  mode: 'flyover',
  stance: 'STAND',
  x: -56,
  y: 0,
  z: 0,
  yaw: -Math.PI / 2,
  pointerLocked: false,
};

const INITIAL_STATS: EngineProfilerStats = {
  fps: 60,
  drawCalls: 0,
  triangles: 0,
  lod0: 24,
  lod1: 0,
  lod2: 0,
};

function MapArenaView({ onOpenStudio }: { onOpenStudio: () => void }) {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<MapEngineHandle | null>(null);

  const [phase, setPhase] = useState<GamePhase>('loading');
  const [loadProgress, setLoadProgress] = useState(0);
  const [loadLabel, setLoadLabel] = useState('Initializing sector...');
  const [hud, setHud] = useState<PlayerHudSnapshot>(INITIAL_HUD);
  const [stats, setStats] = useState<EngineProfilerStats>(INITIAL_STATS);
  const [operatives, setOperatives] = useState<OperativeSnapshot[]>([]);
  const [mapOpen, setMapOpen] = useState(false);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [inspectorOpen, setInspectorOpen] = useState(false);

  const [quality, setQuality] = useState<QualityLevel>('high');
  const [ssaoEnabled, setSsaoEnabled] = useState(false);
  const [postEnabled, setPostEnabled] = useState(true);
  const [wireframe, setWireframe] = useState(false);
  const [doubleSide, setDoubleSide] = useState(false);
  const [frustumDisabled, setFrustumDisabled] = useState(false);
  const [lodDisabled, setLodDisabled] = useState(false);
  const [showNormals, setShowNormals] = useState(false);
  const [showBBoxes, setShowBBoxes] = useState(false);
  const [showColliders, setShowColliders] = useState(false);
  const [lodDebug, setLodDebug] = useState(false);
  const [loupe, setLoupe] = useState(false);
  const [sunDeg, setSunDeg] = useState(40);
  const [audioMuted, setAudioMuted] = useState(false);
  const [buildings, setBuildings] = useState<BuildingInspectorInfo[]>([]);
  const [debugPanelOpen, setDebugPanelOpen] = useState(false);
  const [debugReport, setDebugReport] = useState<RenderDebugReport | null>(null);
  const [devEditorOpen, setDevEditorOpen] = useState(false);
  const [devItems, setDevItems] = useState<DevObjectInfo[]>([]);
  const [selectedDevItem, setSelectedDevItem] = useState<DevObjectInfo | null>(null);
  const [devPersist, setDevPersist] = useState(true);

  const phaseRef = useRef<GamePhase>(phase);
  phaseRef.current = phase;
  const mapOpenRef = useRef(mapOpen);
  mapOpenRef.current = mapOpen;
  const loupeRef = useRef(loupe);
  loupeRef.current = loupe;
  const devEditorOpenRef = useRef(devEditorOpen);
  devEditorOpenRef.current = devEditorOpen;
  const selectedDevItemRef = useRef(selectedDevItem);
  selectedDevItemRef.current = selectedDevItem;
  const pointerDownPosRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    document.body.dataset.state = phase === 'loading' ? 'title' : phase;
  }, [phase]);

  const handleStart = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    setMapOpen(false);
    engine.startGameplay();
    setPhase('playing');
    document.body.dataset.state = 'playing';
    engine.requestPointerLock();
  }, []);

  const handleResume = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    engine.setPaused(false);
    setPhase('playing');
    engine.requestPointerLock();
  }, []);

  const handleTogglePause = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    if (phaseRef.current === 'playing') {
      setMapOpen(false);
      if (engine.getMode() === 'topdown') {
        engine.toggleTopDown();
      }
      engine.setPaused(true);
      setPhase('paused');
    } else if (phaseRef.current === 'paused') {
      handleResume();
    }
  }, [handleResume]);

  const handleToggleMap = useCallback(() => {
    const engine = engineRef.current;
    if (!engine || phaseRef.current !== 'playing') return;
    engine.toggleTopDown();
    setMapOpen((prev) => !prev);
  }, []);

  const handleToggleFreeCam = useCallback(() => {
    const engine = engineRef.current;
    if (!engine || phaseRef.current !== 'playing') return;
    if (mapOpenRef.current) setMapOpen(false);
    engine.toggleFreeCam();
  }, []);

  const handleToggleLoupe = useCallback(() => {
    const engine = engineRef.current;
    if (!engine || phaseRef.current !== 'playing') return;
    const next = !loupeRef.current;
    setLoupe(next);
    engine.setLoupe(next);
  }, []);

  const handleTeleport = useCallback((zoneId: ZoneId) => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.teleportTo(zoneId);
    if (mapOpenRef.current) {
      mapOpenRef.current = false;
      setMapOpen(false);
      engine.toggleTopDown();
    }
    if (phaseRef.current === 'paused') {
      engine.setPaused(false);
      setPhase('playing');
    }
  }, []);

  const handleQualityChange = useCallback((q: QualityLevel) => {
    setQuality(q);
    engineRef.current?.setQuality(q);
    setPostEnabled(q !== 'low');
    setSsaoEnabled(q === 'ultra');
  }, []);

  const handleRebuildBuilding = useCallback((index: number) => {
    const updated = engineRef.current?.rebuildBuilding(index);
    if (!updated) return;
    setBuildings((prev) => prev.map((b) => (b.index === index ? updated : b)));
  }, []);

  const refreshDevItems = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    setDevItems(engine.getDevObjects());
    setDevPersist(engine.getDevPersist());
  }, []);

  const handleToggleDevEditor = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    setDevEditorOpen((prev) => {
      const next = !prev;
      if (next) {
        engine.exitPointerLock();
        setDevItems(engine.getDevObjects());
        setDevPersist(engine.getDevPersist());
      } else {
        engine.selectDevObject(null);
        setSelectedDevItem(null);
      }
      return next;
    });
  }, []);

  const handleDeleteDevItem = useCallback((id: string) => {
    const engine = engineRef.current;
    if (!engine) return;
    if (engine.deleteDevObject(id)) {
      setDevItems(engine.getDevObjects());
      if (selectedDevItemRef.current?.id === id) {
        setSelectedDevItem(null);
      }
    }
  }, []);

  useEffect(() => {
    const mountEl = canvasMountRef.current;
    if (!mountEl) return;

    let cancelled = false;
    const autostart = new URLSearchParams(window.location.search).get('autostart') === '1';

    createMapEngine(mountEl, {
      onLoadProgress: (progress, label) => {
        if (cancelled) return;
        setLoadProgress(progress);
        setLoadLabel(label);
      },
      onHudUpdate: (snapshot, nextStats, nextOperatives) => {
        if (cancelled) return;
        setHud(snapshot);
        setStats(nextStats);
        setOperatives(nextOperatives);
      },
      onReady: () => {
        if (cancelled) return;
        if (!autostart) {
          setPhase('title');
          document.body.dataset.state = 'title';
        }
      },
    }).then((engine) => {
      if (cancelled) {
        engine.dispose();
        return;
      }
      engineRef.current = engine;
      const initialQ = engine.getQuality();
      setQuality(initialQ);
      setPostEnabled(initialQ !== 'low');
      setSsaoEnabled(initialQ === 'ultra');
      setBuildings(engine.getBuildingsList());
      setOperatives(engine.getOperatives());
      setDebugReport(engine.getRenderDebugReport());
      setDevItems(engine.getDevObjects());
      setDevPersist(engine.getDevPersist());
      if (autostart) {
        engine.startGameplay();
        setPhase('playing');
        document.body.dataset.state = 'playing';
      }
    });

    return () => {
      cancelled = true;
      engineRef.current?.dispose();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const isInputFocused =
        e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;

      if (phaseRef.current === 'title') {
        if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          handleStart();
        }
        return;
      }
      if (phaseRef.current === 'loading') return;

      const isSecretCombo =
        e.code === 'F9' ||
        ((e.ctrlKey || e.metaKey) && e.shiftKey && e.code === 'KeyD') ||
        (e.code === 'Backquote' && !isInputFocused);

      if (isSecretCombo) {
        e.preventDefault();
        handleToggleDevEditor();
        return;
      }

      if (devEditorOpenRef.current && !isInputFocused) {
        if (e.code === 'Delete' || e.code === 'Backspace') {
          if (selectedDevItemRef.current) {
            e.preventDefault();
            handleDeleteDevItem(selectedDevItemRef.current.id);
            return;
          }
        } else if (e.code === 'Escape') {
          e.preventDefault();
          handleToggleDevEditor();
          return;
        }
      }

      if (isInputFocused) return;

      if (e.code === 'KeyP') {
        e.preventDefault();
        handleTogglePause();
      } else if (e.code === 'KeyM' && phaseRef.current === 'playing') {
        e.preventDefault();
        handleToggleMap();
      } else if (e.code === 'KeyF' && phaseRef.current === 'playing') {
        e.preventDefault();
        handleToggleFreeCam();
      } else if (e.code === 'KeyH' && phaseRef.current === 'playing') {
        e.preventDefault();
        setDockCollapsed((prev) => !prev);
      } else if (e.code === 'KeyI' && phaseRef.current === 'playing') {
        e.preventDefault();
        setInspectorOpen((prev) => !prev);
      } else if (e.code === 'F3' && phaseRef.current === 'playing') {
        e.preventDefault();
        setDebugPanelOpen((prev) => {
          const next = !prev;
          if (next && engineRef.current) {
            setDebugReport(engineRef.current.getRenderDebugReport());
          }
          return next;
        });
      } else if (e.code === 'KeyZ' && phaseRef.current === 'playing') {
        e.preventDefault();
        handleToggleLoupe();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    handleStart,
    handleTogglePause,
    handleToggleMap,
    handleToggleFreeCam,
    handleToggleLoupe,
    handleToggleDevEditor,
    handleDeleteDevItem,
  ]);

  const activeZoneMeta = ZONES.find((z) => z.id === hud.zone);

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#191612]">
      {/* Isolated WebGL Viewport */}
      <div
        ref={canvasMountRef}
        data-testid="webgl-viewport"
        className="absolute inset-0 h-full w-full"
        onPointerDown={(e) => {
          pointerDownPosRef.current = { x: e.clientX, y: e.clientY };
        }}
        onClick={(e) => {
          if (devEditorOpen && engineRef.current) {
            const down = pointerDownPosRef.current;
            const moved = down ? Math.hypot(e.clientX - down.x, e.clientY - down.y) : 0;
            if (moved < 6) {
              const rect = e.currentTarget.getBoundingClientRect();
              const ndcX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
              const ndcY = -((e.clientY - rect.top) / rect.height) * 2 + 1;
              const picked = engineRef.current.pickDevObjectAtScreen(ndcX, ndcY);
              setSelectedDevItem(picked);
            }
            return;
          }
          if (phase === 'playing' && !mapOpen && hud.mode !== 'topdown' && !inspectorOpen && !debugPanelOpen) {
            engineRef.current?.requestPointerLock();
          }
        }}
      />

      {/* Loading Progress Overlay */}
      {phase === 'loading' && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#181511] px-6 text-[#F2E5CE]">
          <div className="w-full max-w-md space-y-4">
            <div className="flex items-baseline justify-between">
              <h1 className="text-xl font-bold tracking-widest">MIRAGE SECTOR</h1>
              <span className="font-mono text-sm text-[#D4B483] tabular-nums">{loadProgress}%</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-sm bg-[#2D271E]">
              <div
                className="h-full bg-[#D9482B] transition-all duration-150"
                style={{ width: `${loadProgress}%` }}
              />
            </div>
            <p className="text-xs tracking-wide text-[#C9A56B]">{loadLabel}</p>
          </div>
        </div>
      )}

      {/* Title Screen Overlay */}
      {phase === 'title' && (
        <div className="fixed inset-0 z-30 flex flex-col justify-between p-8 pointer-events-none bg-gradient-to-r from-[#14110D]/80 via-[#14110D]/30 to-transparent">
          <div className="max-w-lg pt-10 pointer-events-auto">
            <svg viewBox="0 0 360 92" className="mb-4 h-20 w-auto" aria-label="Mirage Sector Emblem">
              <polygon
                points="28,10 50,24 50,56 28,70 6,56 6,24"
                fill="#1D1914"
                stroke="#D4B483"
                strokeWidth="2.5"
              />
              <polygon points="28,18 43,52 13,52" fill="#D9482B" />
              <line x1="28" y1="26" x2="28" y2="52" stroke="#F2DDB0" strokeWidth="2.5" />
              <text
                x="68"
                y="42"
                fill="#F4E9D4"
                fontSize="30"
                fontWeight="800"
                letterSpacing="3"
                fontFamily="Bahnschrift, DIN Alternate, sans-serif"
              >
                MIRAGE SECTOR
              </text>
              <text
                x="70"
                y="64"
                fill="#C9A56B"
                fontSize="13"
                fontWeight="600"
                letterSpacing="4"
                fontFamily="monospace"
              >
                TACTICAL DESERT COMPOUND · 160×120M
              </text>
            </svg>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <button
                type="button"
                data-start="true"
                onClick={handleStart}
                className="rounded-sm bg-[#D9482B] px-7 py-3 text-sm font-bold tracking-widest text-white shadow-lg transition-colors hover:bg-[#E5583B] whitespace-nowrap shrink-0"
              >
                ENTER MAP
              </button>
              <button
                type="button"
                onClick={() => {
                  handleStart();
                  setTimeout(() => engineRef.current?.setCameraMode('freecam'), 20);
                }}
                className="rounded-sm border border-[#D4B483]/50 bg-[#1B1813]/90 px-5 py-3 text-sm font-semibold tracking-wider text-[#F2E5CE] transition-colors hover:bg-[#2B251D] whitespace-nowrap shrink-0"
              >
                FREE FLY [F]
              </button>
              <button
                type="button"
                onClick={onOpenStudio}
                className="rounded-sm border border-[#E08B36]/60 bg-[#251E15]/95 px-4 py-3 text-xs font-semibold tracking-wider text-[#F2DDB0] transition-colors hover:bg-[#352A1D] whitespace-nowrap shrink-0"
              >
                OPERATIVE STUDIO
              </button>
              <a
                href="/detail-showroom.html"
                className="rounded-sm border border-[#D4B483]/40 bg-[#1B1813]/90 px-4 py-3 text-xs font-semibold tracking-wider text-[#D4B483] transition-colors hover:bg-[#2B251D] whitespace-nowrap shrink-0"
              >
                DETAIL SHOWROOM
              </a>
              <a
                href="/vehicles-showroom.html"
                className="rounded-sm border border-[#D4B483]/40 bg-[#1B1813]/90 px-4 py-3 text-xs font-semibold tracking-wider text-[#D4B483] transition-colors hover:bg-[#2B251D] whitespace-nowrap shrink-0"
              >
                VEHICLES SHOWROOM
              </a>
            </div>
          </div>

          <div className="text-xs tracking-wider text-[#F2E5CE]/85">
            WASD Move · Shift Sprint · Ctrl Crouch · Space Jump · F Free Cam · Z Лупа 2.5× · I Inspector · F3 Render Debug · M Map · P Pause
          </div>
        </div>
      )}

      {/* Active Gameplay HUD */}
      {phase === 'playing' && (
        <div className="pointer-events-none fixed inset-0 z-20">
          {/* Top-Left Sector & Real-Time Profiler */}
          <div className="absolute top-4 left-4 flex items-center gap-3.5 rounded border border-[#D4B483]/30 bg-[#161411]/90 px-3.5 py-2 shadow-lg">
            <div>
              <div className="text-[10px] font-semibold tracking-widest text-[#C9A56B]">SECTOR</div>
              <div
                className="text-lg font-extrabold tracking-wider"
                style={{ color: activeZoneMeta?.accentColor ?? '#F2E5CE' }}
                data-testid="hud-zone"
              >
                {hud.zone}
              </div>
            </div>
            <div className="h-7 w-px bg-[#D4B483]/20" />
            <div className="font-mono text-xs text-[#E6D5B8] tabular-nums">
              <div className="text-[10px] text-[#C9A56B]">STANCE</div>
              <div>{hud.stance}</div>
            </div>
            <div className="h-7 w-px bg-[#D4B483]/20" />
            <div className="font-mono text-xs text-[#E6D5B8] tabular-nums">
              <div className="text-[10px] text-[#C9A56B]">FPS</div>
              <div data-testid="hud-fps">{stats.fps}</div>
            </div>
            <div className="h-7 w-px bg-[#D4B483]/20" />
            <div className="font-mono text-xs text-[#E6D5B8] tabular-nums">
              <div className="text-[10px] text-[#C9A56B]">DRAW / TRIS</div>
              <div>
                {stats.drawCalls} / {Math.round(stats.triangles / 1000)}k
              </div>
            </div>
          </div>

          {/* Collapsible Inspector & Seed Drawer [I] */}
          {inspectorOpen && (
            <div className="pointer-events-auto absolute top-22 left-4 flex max-h-[65vh] w-72 flex-col gap-3 overflow-y-auto rounded border border-[#D4B483]/40 bg-[#161411]/95 p-3.5 text-xs text-[#E6D5B8] shadow-2xl">
              <div className="flex items-center justify-between border-b border-[#D4B483]/20 pb-2">
                <span className="font-bold tracking-wider text-[#F2E5CE]">TECH INSPECTOR [I]</span>
                <button
                  type="button"
                  onClick={() => setInspectorOpen(false)}
                  className="text-[#C9A56B] hover:text-white"
                >
                  ✕
                </button>
              </div>

              <div>
                <div className="mb-1 text-[10px] font-bold tracking-wider text-[#C9A56B]">QUALITY PRESET</div>
                <div className="grid grid-cols-4 gap-1">
                  {QUALITY_LEVELS.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => handleQualityChange(q)}
                      className={`rounded-xs py-1 text-[11px] font-semibold uppercase ${
                        quality === q
                          ? 'bg-[#D9482B] text-white'
                          : 'bg-[#252019] text-[#E6D5B8] hover:bg-[#332B21]'
                      }`}
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    const next = !wireframe;
                    setWireframe(next);
                    engineRef.current?.setWireframe(next);
                  }}
                  className={`rounded border px-2 py-1 text-left font-semibold ${
                    wireframe ? 'border-[#E08B36] bg-[#E08B36]/20 text-[#FFE2B0]' : 'border-[#D4B483]/25 bg-[#201C16]'
                  }`}
                >
                  Wireframe: {wireframe ? 'ON' : 'OFF'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const next = !showColliders;
                    setShowColliders(next);
                    engineRef.current?.setShowColliders(next);
                  }}
                  className={`rounded border px-2 py-1 text-left font-semibold ${
                    showColliders ? 'border-[#4EE38A] bg-[#4EE38A]/20 text-[#B8F5D0]' : 'border-[#D4B483]/25 bg-[#201C16]'
                  }`}
                >
                  Colliders: {showColliders ? 'ON' : 'OFF'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const next = !lodDebug;
                    setLodDebug(next);
                    engineRef.current?.setLodDebug(next);
                  }}
                  className={`rounded border px-2 py-1 text-left font-semibold ${
                    lodDebug ? 'border-[#58A6D8] bg-[#58A6D8]/20 text-[#D4ECFA]' : 'border-[#D4B483]/25 bg-[#201C16]'
                  }`}
                >
                  LOD L0:{stats.lod0} L1:{stats.lod1}
                </button>
                <button
                  type="button"
                  onClick={handleToggleLoupe}
                  className={`rounded border px-2 py-1 text-left font-semibold ${
                    loupe ? 'border-[#E08B36] bg-[#E08B36] text-[#14110D]' : 'border-[#D4B483]/25 bg-[#201C16]'
                  }`}
                >
                  Лупа 2.5× [Z]
                </button>
              </div>

              <div>
                <div className="mb-1 flex justify-between text-[10px] font-bold tracking-wider text-[#C9A56B]">
                  <span>SUN ELEVATION</span>
                  <span>{sunDeg}°</span>
                </div>
                <input
                  type="range"
                  min={14}
                  max={76}
                  value={sunDeg}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setSunDeg(v);
                    engineRef.current?.setSunElevation(v);
                  }}
                  className="w-full accent-[#E08B36]"
                />
              </div>

              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={onOpenStudio}
                  className="flex-1 rounded border border-[#E08B36]/45 bg-[#2A2218] py-1.5 text-center font-semibold text-[#F2DDB0] hover:bg-[#3A2E20]"
                >
                  Operative Studio →
                </button>
                <a
                  href="/detail-showroom.html"
                  className="flex-1 rounded border border-[#D4B483]/35 bg-[#241F18] py-1.5 text-center font-semibold text-[#F2E5CE] hover:bg-[#332B21]"
                >
                  Detail Showroom →
                </a>
                <button
                  type="button"
                  onClick={() => {
                    const next = !audioMuted;
                    setAudioMuted(next);
                    engineRef.current?.setAudioMuted(next);
                  }}
                  className="rounded border border-[#D4B483]/35 bg-[#241F18] px-2.5 py-1.5 font-semibold"
                >
                  {audioMuted ? '🔇' : '🔊'}
                </button>
              </div>

              <div>
                <div className="mb-1 text-[10px] font-bold tracking-wider text-[#C9A56B]">
                  DEPLOYED OPERATIVES ({operatives.length})
                </div>
                <div className="max-h-28 space-y-1 overflow-y-auto pr-1">
                  {operatives.map((op) => (
                    <div
                      key={op.id}
                      className="flex items-center justify-between rounded bg-[#211D17] px-2 py-1 text-[11px]"
                    >
                      <span className="truncate font-mono">
                        <span className={op.team === 'ct' ? 'text-[#58A6D8]' : 'text-[#E08B36]'}>
                          {op.callsign}
                        </span>{' '}
                        · {op.zone}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          const cycle = ['aim', 'idle', 'walk', 'crouch', 'reload'] as const;
                          const idx = cycle.indexOf(op.poseId as (typeof cycle)[number]);
                          const nextPose = cycle[(idx + 1) % cycle.length];
                          engineRef.current?.setOperativePose(op.id, nextPose);
                        }}
                        className="ml-1 rounded bg-[#382F23] px-1.5 py-0.5 text-[10px] font-semibold uppercase text-[#F2DDB0] hover:bg-[#D9482B] hover:text-white"
                      >
                        {op.poseId}
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <div className="mb-1 text-[10px] font-bold tracking-wider text-[#C9A56B]">
                  BUILDINGS SEED ({buildings.length})
                </div>
                <div className="max-h-36 space-y-1 overflow-y-auto pr-1">
                  {buildings.map((b) => (
                    <div
                      key={b.id}
                      className="flex items-center justify-between rounded bg-[#211D17] px-2 py-1 text-[11px]"
                    >
                      <span className="truncate font-mono">
                        #{b.index} {b.archetype.slice(0, 5)} · {b.seed}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleRebuildBuilding(b.index)}
                        className="ml-1 rounded bg-[#382F23] px-1.5 py-0.5 text-[10px] font-semibold text-[#F2DDB0] hover:bg-[#D9482B] hover:text-white"
                      >
                        Пересоздать
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Top-Right Minimap & Compact Action Buttons */}
          <div className="absolute top-4 right-4 flex flex-col items-end gap-2">
            <Minimap
              playerX={hud.x}
              playerZ={hud.z}
              playerYaw={hud.yaw}
              currentZone={hud.zone}
              expanded={false}
              operatives={operatives}
            />
            <div className="pointer-events-auto flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setInspectorOpen((v) => !v)}
                title="Tech Inspector (I)"
                className={`rounded border px-2.5 py-1.5 text-xs font-bold tracking-wider transition-colors whitespace-nowrap shrink-0 ${
                  inspectorOpen
                    ? 'border-[#4EE38A] bg-[#4EE38A] text-[#14110D]'
                    : 'border-[#D4B483]/35 bg-[#161411]/90 text-[#F2E5CE] hover:bg-[#28231D]'
                }`}
              >
                INSPECT [I]
              </button>
              <button
                type="button"
                onClick={() => {
                  setDebugPanelOpen((prev) => {
                    const next = !prev;
                    if (next && engineRef.current) {
                      setDebugReport(engineRef.current.getRenderDebugReport());
                    }
                    return next;
                  });
                }}
                title="Render Debug Panel (F3)"
                data-testid="toggle-f3-debug"
                className={`rounded border px-2.5 py-1.5 text-xs font-bold tracking-wider transition-colors whitespace-nowrap shrink-0 ${
                  debugPanelOpen
                    ? 'border-[#FF9A3C] bg-[#FF9A3C] text-[#14110D]'
                    : 'border-[#D4B483]/35 bg-[#161411]/90 text-[#F2E5CE] hover:bg-[#28231D]'
                }`}
              >
                DEBUG [F3]
              </button>
              <button
                type="button"
                onClick={handleToggleLoupe}
                title="Optical Zoom 2.5x (Z)"
                className={`rounded border px-2.5 py-1.5 text-xs font-bold tracking-wider transition-colors whitespace-nowrap shrink-0 ${
                  loupe
                    ? 'border-[#D9482B] bg-[#D9482B] text-white'
                    : 'border-[#D4B483]/35 bg-[#161411]/90 text-[#F2E5CE] hover:bg-[#28231D]'
                }`}
              >
                2.5× [Z]
              </button>
              <button
                type="button"
                onClick={handleToggleFreeCam}
                title="Toggle Free Camera (F)"
                aria-label="Toggle Free Camera"
                className={`rounded border px-2.5 py-1.5 text-xs font-bold tracking-wider transition-colors whitespace-nowrap shrink-0 ${
                  hud.mode === 'freecam'
                    ? 'border-[#E08B36] bg-[#E08B36] text-[#14110D]'
                    : 'border-[#D4B483]/35 bg-[#161411]/90 text-[#F2E5CE] hover:bg-[#28231D]'
                }`}
              >
                FLY [F]
              </button>
              <button
                type="button"
                onClick={handleToggleMap}
                title="Toggle Top-Down Map (M)"
                aria-label="Toggle Top-Down Map"
                className={`rounded border px-2.5 py-1.5 text-xs font-bold tracking-wider transition-colors whitespace-nowrap shrink-0 ${
                  mapOpen
                    ? 'border-[#3E6FB5] bg-[#3E6FB5] text-white'
                    : 'border-[#D4B483]/35 bg-[#161411]/90 text-[#F2E5CE] hover:bg-[#28231D]'
                }`}
              >
                MAP [M]
              </button>
              <button
                type="button"
                onClick={handleTogglePause}
                title="Pause Menu (P)"
                aria-label="Pause Menu"
                className="rounded border border-[#D4B483]/35 bg-[#161411]/90 px-2.5 py-1.5 text-xs font-bold tracking-wider text-[#F2E5CE] transition-colors hover:bg-[#28231D] whitespace-nowrap shrink-0"
              >
                MENU [P]
              </button>
            </div>
          </div>

          {/* Center Crosshair */}
          {!mapOpen && hud.mode !== 'topdown' && (
            <div
              className="pointer-events-none fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2"
              aria-hidden="true"
            >
              <svg width="24" height="24" viewBox="0 0 24 24">
                <line x1="12" y1="3" x2="12" y2="9" stroke="#F7EBD5" strokeWidth="1.6" />
                <line x1="12" y1="15" x2="12" y2="21" stroke="#F7EBD5" strokeWidth="1.6" />
                <line x1="3" y1="12" x2="9" y2="12" stroke="#F7EBD5" strokeWidth="1.6" />
                <line x1="15" y1="12" x2="21" y2="12" stroke="#F7EBD5" strokeWidth="1.6" />
              </svg>
            </div>
          )}

          {/* Collapsible Bottom Quick-Deploy Dock */}
          <div className="pointer-events-auto fixed bottom-4 left-1/2 flex -translate-x-1/2 flex-col items-center gap-1.5">
            <button
              type="button"
              onClick={() => setDockCollapsed((v) => !v)}
              aria-expanded={!dockCollapsed}
              className="rounded-t border border-b-0 border-[#D4B483]/30 bg-[#161411]/90 px-3 py-1 text-[10px] font-semibold tracking-wider text-[#C9A56B] hover:text-[#F2E5CE] whitespace-nowrap shrink-0"
            >
              {dockCollapsed ? 'Show Quick Sectors [H]' : 'Hide Bar [H]'}
            </button>

            {!dockCollapsed && (
              <div className="flex flex-wrap items-center justify-center gap-1.5 rounded border border-[#D4B483]/35 bg-[#161411]/92 px-3 py-2 shadow-xl">
                {QUICK_ZONES.map((zId) => {
                  const active = hud.zone === zId;
                  return (
                    <button
                      key={zId}
                      type="button"
                      onClick={() => handleTeleport(zId)}
                      className={`rounded-xs px-2.5 py-1 text-xs font-semibold tracking-wide transition-colors whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-[#D4B483] text-[#15120E]'
                          : 'bg-[#24201A] text-[#E6D5B8] hover:bg-[#332C22]'
                      }`}
                    >
                      {zId}
                    </button>
                  );
                })}
                {!hud.pointerLocked && hud.mode !== 'topdown' && (
                  <span className="ml-2 text-[11px] text-[#C9A56B] whitespace-nowrap">
                    Click viewport or drag to look
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Render Debug Panel [F3] */}
          {debugPanelOpen && (
            <div
              data-testid="f3-debug-panel"
              className="pointer-events-auto absolute top-60 right-4 flex max-h-[58vh] w-80 flex-col gap-2.5 overflow-y-auto rounded border border-[#FF9A3C]/50 bg-[#14120F]/95 p-3.5 text-xs text-[#E6D5B8] shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-[#D4B483]/20 pb-1.5">
                <span className="font-bold tracking-wider text-[#FF9A3C]">RENDER DEBUG [F3]</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (engineRef.current) setDebugReport(engineRef.current.getRenderDebugReport());
                    }}
                    className="rounded bg-[#2A241C] px-1.5 py-0.5 text-[10px] font-semibold text-[#F2DDB0] hover:bg-[#3A3227]"
                  >
                    Обновить
                  </button>
                  <button
                    type="button"
                    onClick={() => setDebugPanelOpen(false)}
                    className="text-[#C9A56B] hover:text-white"
                  >
                    ✕
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    const next = !wireframe;
                    setWireframe(next);
                    engineRef.current?.setWireframe(next);
                  }}
                  className={`rounded border px-2 py-1 text-left font-semibold ${
                    wireframe ? 'border-[#E08B36] bg-[#E08B36]/20 text-[#FFE2B0]' : 'border-[#D4B483]/25 bg-[#201C16]'
                  }`}
                >
                  Wireframe: {wireframe ? 'ON' : 'OFF'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const next = !doubleSide;
                    setDoubleSide(next);
                    engineRef.current?.setDoubleSide(next);
                  }}
                  className={`rounded border px-2 py-1 text-left font-semibold ${
                    doubleSide ? 'border-[#FF6B57] bg-[#FF6B57]/20 text-[#FFD5CE]' : 'border-[#D4B483]/25 bg-[#201C16]'
                  }`}
                >
                  DoubleSide: {doubleSide ? 'ON' : 'OFF'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const next = !frustumDisabled;
                    setFrustumDisabled(next);
                    engineRef.current?.setDisableFrustumCulling(next);
                    if (engineRef.current) setDebugReport(engineRef.current.getRenderDebugReport());
                  }}
                  className={`rounded border px-2 py-1 text-left font-semibold ${
                    frustumDisabled
                      ? 'border-[#58A6D8] bg-[#58A6D8]/20 text-[#D4ECFA]'
                      : 'border-[#D4B483]/25 bg-[#201C16]'
                  }`}
                >
                  No Frustum: {frustumDisabled ? 'ON' : 'OFF'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const next = !lodDisabled;
                    setLodDisabled(next);
                    engineRef.current?.setDisableLod(next);
                    if (engineRef.current) setDebugReport(engineRef.current.getRenderDebugReport());
                  }}
                  className={`rounded border px-2 py-1 text-left font-semibold ${
                    lodDisabled ? 'border-[#4EE38A] bg-[#4EE38A]/20 text-[#B8F5D0]' : 'border-[#D4B483]/25 bg-[#201C16]'
                  }`}
                >
                  Disable LOD: {lodDisabled ? 'ON' : 'OFF'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const next = !showNormals;
                    setShowNormals(next);
                    engineRef.current?.setShowNormals(next);
                  }}
                  className={`rounded border px-2 py-1 text-left font-semibold ${
                    showNormals ? 'border-[#4EE38A] bg-[#4EE38A]/20 text-[#B8F5D0]' : 'border-[#D4B483]/25 bg-[#201C16]'
                  }`}
                >
                  Normals: {showNormals ? 'ON' : 'OFF'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const next = !showBBoxes;
                    setShowBBoxes(next);
                    engineRef.current?.setShowBoundingBoxes(next);
                  }}
                  className={`rounded border px-2 py-1 text-left font-semibold ${
                    showBBoxes ? 'border-[#45B6FE] bg-[#45B6FE]/20 text-[#D4ECFA]' : 'border-[#D4B483]/25 bg-[#201C16]'
                  }`}
                >
                  BBoxes: {showBBoxes ? 'ON' : 'OFF'}
                </button>
              </div>

              {debugReport && (
                <>
                  <div className="rounded border border-[#D4B483]/20 bg-[#1B1813] p-2">
                    <div className="flex items-center justify-between text-[11px] font-bold">
                      <span className="text-[#C9A56B]">WALL AUDIT</span>
                      <span
                        className={
                          debugReport.wallAudit.failed === 0 ? 'text-[#4EE38A]' : 'text-[#FF6B57]'
                        }
                      >
                        {debugReport.wallAudit.passed}/{debugReport.wallAudit.total} OK
                      </span>
                    </div>
                    {debugReport.wallAudit.failed > 0 && (
                      <div className="mt-1 space-y-0.5 text-[10px] text-[#FFB8AD]">
                        {debugReport.wallAudit.details
                          .filter((d) => !d.ok)
                          .map((d) => (
                            <div key={d.id}>
                              {d.name}: {d.reason}
                            </div>
                          ))}
                      </div>
                    )}
                  </div>

                  <div className="rounded border border-[#D4B483]/20 bg-[#1B1813] p-2">
                    <div className="mb-1 text-[10px] font-bold tracking-wider text-[#C9A56B]">
                      MESHES BY ZONE (VIS / HID / WALLS)
                    </div>
                    <div className="max-h-36 space-y-0.5 overflow-y-auto font-mono text-[10px]">
                      {debugReport.zoneMeshStats.map((z) => (
                        <div key={z.zone} className="flex items-center justify-between border-b border-[#D4B483]/10 py-0.5">
                          <span className="text-[#F2E5CE]">{z.zone}</span>
                          <span className="tabular-nums">
                            <span className="text-[#4EE38A]">{z.visible}</span>
                            {' / '}
                            <span className={z.hidden > 0 ? 'text-[#FF9A3C]' : 'text-[#8F8575]'}>{z.hidden}</span>
                            {' / '}
                            <span className="text-[#58A6D8]">{z.wallMeshes}w</span>
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="rounded border border-[#D4B483]/20 bg-[#1B1813] p-2">
                    <div className="flex items-center justify-between text-[10px] font-bold tracking-wider">
                      <span className="text-[#C9A56B]">SHADER ERRORS</span>
                      <span className={debugReport.shaderErrors.length === 0 ? 'text-[#4EE38A]' : 'text-[#FF6B57]'}>
                        {debugReport.shaderErrors.length}
                      </span>
                    </div>
                    {debugReport.shaderErrors.length > 0 && (
                      <div className="mt-1 max-h-24 overflow-y-auto font-mono text-[10px] text-[#FF8A7A]">
                        {debugReport.shaderErrors.map((err, i) => (
                          <div key={i} className="border-b border-[#FF6B57]/20 py-0.5 break-all">
                            {err}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      )}

      {/* Full Tactical Overhead Map Modal (M key) */}
      {phase === 'playing' && mapOpen && (
        <Minimap
          playerX={hud.x}
          playerZ={hud.z}
          playerYaw={hud.yaw}
          currentZone={hud.zone}
          expanded={true}
          operatives={operatives}
          onTeleportZone={handleTeleport}
          onCloseExpanded={() => {
            if (mapOpenRef.current) handleToggleMap();
          }}
        />
      )}

      {/* Pause & Settings Modal (P key) */}
      {phase === 'paused' && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-[#0E0D0B]/75 p-4"
          role="dialog"
          aria-label="Pause Menu"
        >
          <div className="w-full max-w-md rounded-md border border-[#D4B483]/40 bg-[#171410] p-6 shadow-2xl">
            <h2 className="text-xl font-extrabold tracking-widest text-[#F2E5CE]">SECTOR PAUSED</h2>
            <p className="mt-1 text-xs text-[#C9A56B]">
              Current location: {hud.zone} · Pos ({hud.x.toFixed(0)}, {hud.y.toFixed(1)}, {hud.z.toFixed(0)})
            </p>

            <div className="mt-5 flex flex-col gap-2">
              <button
                type="button"
                onClick={handleResume}
                className="rounded-sm bg-[#D9482B] px-4 py-2.5 text-sm font-bold tracking-wider text-white hover:bg-[#E5583B]"
              >
                RESUME [P]
              </button>
              <button
                type="button"
                onClick={() => handleTeleport('T SPAWN')}
                className="rounded-sm border border-[#D4B483]/35 bg-[#231E18] px-4 py-2 text-sm font-semibold text-[#F2E5CE] hover:bg-[#312A21]"
              >
                RESPAWN AT T SPAWN
              </button>
              <button
                type="button"
                onClick={onOpenStudio}
                className="rounded-sm border border-[#E08B36]/45 bg-[#2A2218] px-4 py-2 text-sm font-semibold text-[#F2DDB0] hover:bg-[#3A2E20]"
              >
                OPEN OPERATIVE STUDIO
              </button>
              <a
                href="/detail-showroom.html"
                className="rounded-sm border border-[#D4B483]/35 bg-[#231E18] px-4 py-2 text-center text-sm font-semibold text-[#D4B483] hover:bg-[#312A21]"
              >
                OPEN DETAIL SHOWROOM
              </a>
              <button
                type="button"
                onClick={() => {
                  engineRef.current?.setPaused(false);
                  engineRef.current?.setCameraMode('flyover');
                  setPhase('title');
                }}
                className="rounded-sm border border-[#D4B483]/25 bg-[#1D1A15] px-4 py-2 text-sm font-semibold text-[#C9A56B] hover:bg-[#29241D]"
              >
                RETURN TO TITLE
              </button>
            </div>

            <div className="mt-5 border-t border-[#D4B483]/20 pt-4">
              <div className="mb-2 text-xs font-bold tracking-wider text-[#C9A56B]">QUALITY & RENDERING</div>
              <div className="mb-3 grid grid-cols-4 gap-1.5">
                {QUALITY_LEVELS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => handleQualityChange(q)}
                    className={`rounded-xs py-1.5 text-xs font-bold uppercase ${
                      quality === q ? 'bg-[#D9482B] text-white' : 'bg-[#24201A] text-[#E6D5B8]'
                    }`}
                  >
                    {q}
                  </button>
                ))}
              </div>
              <div className="flex flex-col gap-2 text-sm text-[#E6D5B8]">
                <label className="flex items-center justify-between">
                  <span>Post-Processing (Bloom / Vignette / Grade)</span>
                  <input
                    type="checkbox"
                    checked={postEnabled}
                    onChange={(e) => {
                      setPostEnabled(e.target.checked);
                      engineRef.current?.setPostProcessing(e.target.checked);
                    }}
                    className="h-4 w-4 accent-[#D9482B]"
                  />
                </label>
                <label className="flex items-center justify-between">
                  <span>SSAO Ambient Occlusion</span>
                  <input
                    type="checkbox"
                    checked={ssaoEnabled}
                    onChange={(e) => {
                      setSsaoEnabled(e.target.checked);
                      engineRef.current?.setSsao(e.target.checked);
                    }}
                    className="h-4 w-4 accent-[#D9482B]"
                  />
                </label>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Secret Developer Map Object Editor (F9 / ~ / Ctrl+Shift+D) */}
      {devEditorOpen && phase !== 'loading' && phase !== 'title' && (
        <DevEditorModal
          items={devItems}
          selectedItem={selectedDevItem}
          playerPos={{ x: hud.x, y: hud.y, z: hud.z }}
          persist={devPersist}
          onSelect={(id) => {
            const picked = engineRef.current?.selectDevObject(id) ?? null;
            setSelectedDevItem(picked);
          }}
          onPickCrosshair={() => {
            const picked = engineRef.current?.pickDevObjectAtCrosshair() ?? null;
            setSelectedDevItem(picked);
          }}
          onDelete={handleDeleteDevItem}
          onRestore={(id) => {
            if (engineRef.current?.restoreDevObject(id)) {
              refreshDevItems();
            }
          }}
          onRestoreAll={() => {
            if (engineRef.current && engineRef.current.restoreAllDevObjects() > 0) {
              refreshDevItems();
            }
          }}
          onTogglePersist={(enabled) => {
            setDevPersist(enabled);
            engineRef.current?.setDevPersist(enabled);
          }}
          onClose={handleToggleDevEditor}
        />
      )}
    </div>
  );
}

export default function App() {
  const [workspace, setWorkspace] = useState<WorkspaceMode>(() => {
    if (typeof window !== 'undefined') {
      const mode = new URLSearchParams(window.location.search).get('mode');
      if (mode === 'studio') return 'studio';
    }
    return 'arena';
  });

  if (workspace === 'studio') {
    return <CharacterStudioView onBackToMap={() => setWorkspace('arena')} />;
  }

  return <MapArenaView onOpenStudio={() => setWorkspace('studio')} />;
}
