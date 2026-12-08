import { useEffect, useRef, useState } from 'react';
import { CutsceneOverlay } from './components/CutsceneOverlay';
import { GameHud } from './components/GameHud';
import { MapModal } from './components/MapModal';
import { PauseModal } from './components/PauseModal';
import { StartOverlay } from './components/StartOverlay';
import { ViceRunEngine } from './game/engine';
import { HudSnapshot, MinimapSnapshot } from './game/types';

const INITIAL_HUD: HudSnapshot = {
  phase: 'title',
  health: 100,
  maxHealth: 100,
  armor: 50,
  cash: 1200,
  lastCashDelta: 0,
  lastCashDeltaId: 0,
  wantedLevel: 0,
  wantedCooldownProgress: 0,
  wantedEvading: false,
  district: 'Sunset Plaza Park',
  inVehicle: false,
  vehicleName: '',
  vehicleHealth: 100,
  speedKmh: 0,
  nitro: 100,
  nearVehiclePrompt: null,
  nearContractPrompt: null,
  nearBossPrompt: null,
  nearSafehousePrompt: null,
  weapon: 'pistol',
  ammo: { fists: 999, pistol: 60, smg: 120 },
  radioStation: 1,
  radioStationName: 'Wave 98.4 Synthwave',
  timeOfDay: 'sunset',
  cameraMode: 'chase',
  muted: false,
  activeContract: null,
  contractsCompleted: 0,
  stuntsCompleted: 0,
  storyMissionsCompleted: 0,
  totalStoryMissions: 5,
  nextStoryTitle: 'First Blood on Ocean Ave',
  totalChaosScore: 0,
  toastMessage: null,
  toastSubtext: null,
  wastedReason: null,
  speechBubbles: [],
  cutscene: null,
  waypointX: null,
  waypointZ: null,
};

const INITIAL_MINIMAP: MinimapSnapshot = {
  playerX: 0,
  playerZ: 27,
  playerHeading: Math.PI,
  inVehicle: false,
  wantedLevel: 0,
  entities: [],
  targetX: null,
  targetZ: null,
  waypointX: null,
  waypointZ: null,
};

function detectMobileViewport(): boolean {
  if (typeof window === 'undefined') return false;
  const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  return coarse || window.innerWidth < 1024;
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<ViceRunEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [minimap, setMinimap] = useState<MinimapSnapshot>(INITIAL_MINIMAP);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [mobileMode, setMobileMode] = useState<boolean>(detectMobileViewport);
  const [forceLandscape, setForceLandscape] = useState<boolean>(false);
  const [viewport, setViewport] = useState<{ w: number; h: number }>(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 1280,
    h: typeof window !== 'undefined' ? window.innerHeight : 720,
  }));

  useEffect(() => {
    const onResize = () => {
      setViewport({ w: window.innerWidth, h: window.innerHeight });
      if (window.innerWidth < 1024) {
        setMobileMode(true);
      }
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const isCssRotated = forceLandscape && viewport.h > viewport.w;

  useEffect(() => {
    engineRef.current?.setCssRotatedLandscape(isCssRotated);
  }, [isCssRotated]);

  const handleToggleLandscape = async () => {
    const next = !forceLandscape;
    setForceLandscape(next);
    try {
      const orientation = screen.orientation as ScreenOrientation & {
        lock?: (o: string) => Promise<void>;
        unlock?: () => void;
      };
      if (next) {
        if (document.documentElement.requestFullscreen && !document.fullscreenElement) {
          await document.documentElement.requestFullscreen().catch(() => {});
        }
        await orientation?.lock?.('landscape').catch(() => {});
      } else {
        orientation?.unlock?.();
        if (document.fullscreenElement) {
          await document.exitFullscreen().catch(() => {});
        }
      }
    } catch {
      // CSS 90° CW landscape wrapper handles rotation gracefully when OS lock is unavailable
    }
  };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    try {
      const engine = new ViceRunEngine(
        container,
        (nextHud) => setHud(nextHud),
        (nextMap) => setMinimap(nextMap)
      );
      engineRef.current = engine;

      return () => {
        engine.dispose();
        engineRef.current = null;
      };
    } catch (err) {
      setWebglError(
        err instanceof Error ? err.message : 'Unable to initialize 3D WebGL viewport.'
      );
    }
  }, []);

  return (
    <div className="fixed inset-0 overflow-hidden bg-zinc-950 touch-none">
      <div
        className="relative w-full h-full overflow-hidden bg-zinc-950 touch-none"
        style={
          isCssRotated
            ? {
                position: 'fixed',
                top: 0,
                left: `${viewport.w}px`,
                width: `${viewport.h}px`,
                height: `${viewport.w}px`,
                transform: 'rotate(90deg)',
                transformOrigin: 'top left',
              }
            : undefined
        }
        onContextMenu={(e) => e.preventDefault()}
      >
        {/* Isolated WebGL Mount Container */}
        <div ref={mountRef} className="w-full h-full" />

        {webglError && (
          <div className="absolute inset-0 z-40 flex items-center justify-center p-6 bg-zinc-950">
            <div className="max-w-md bg-zinc-900 border border-white/10 rounded-xl p-6 text-center">
              <h1 className="font-display text-2xl font-bold text-white">
                Sunset Bay: Vice Run
              </h1>
              <p className="text-sm text-zinc-300 mt-2">
                3D graphics acceleration is unavailable in this browser context ({webglError}).
              </p>
            </div>
          </div>
        )}

        {!webglError && hud.phase === 'title' && (
          <StartOverlay
            cash={hud.cash}
            contractsCompleted={hud.contractsCompleted}
            stuntsCompleted={hud.stuntsCompleted}
            forceLandscape={forceLandscape}
            onToggleLandscape={handleToggleLandscape}
            onStart={(starter) => engineRef.current?.startGame(starter)}
          />
        )}

        {!webglError && hud.phase === 'playing' && (
          <GameHud
            hud={hud}
            minimap={minimap}
            mobileMode={mobileMode}
            isRotated={isCssRotated}
            forceLandscape={forceLandscape}
            onToggleLandscape={handleToggleLandscape}
            onToggleMobileMode={() => setMobileMode((v) => !v)}
            onHijack={() => engineRef.current?.hijackOrExitVehicle()}
            onSelectWeapon={(w) => engineRef.current?.setWeapon(w)}
            onCycleRadio={() => engineRef.current?.cycleRadio()}
            onCycleCamera={() => engineRef.current?.cycleCameraMode()}
            onCycleTime={() => engineRef.current?.cycleTimeOfDay()}
            onToggleMute={() => engineRef.current?.setMuted(!hud.muted)}
            onToggleContract={() => engineRef.current?.toggleNearestOrRandomContract()}
            onStartStoryMission={() => engineRef.current?.startNextStoryMission()}
            onInteractBoss={() => engineRef.current?.interactWithBossOrContract()}
            onUseSafehouse={() => engineRef.current?.tryUseSafehouse()}
            onSpawnCar={() => engineRef.current?.spawnStarterCar('sport')}
            onPause={() => engineRef.current?.togglePause()}
            onOpenMap={() => engineRef.current?.toggleFullMap()}
            onVirtualInput={(patch) => engineRef.current?.setVirtualInput(patch)}
          />
        )}

        {!webglError && hud.phase === 'map' && (
          <MapModal
            hud={hud}
            minimap={minimap}
            isRotated={isCssRotated}
            onClose={() => engineRef.current?.toggleFullMap()}
            onOpenPause={() => engineRef.current?.togglePause()}
            onSetWaypoint={(x, z) => engineRef.current?.setWaypoint(x, z)}
            onClearWaypoint={() => engineRef.current?.clearWaypoint()}
          />
        )}

        {!webglError && hud.phase === 'cutscene' && hud.cutscene && (
          <CutsceneOverlay
            cutscene={hud.cutscene}
            onAdvance={() => engineRef.current?.advanceCutscene()}
            onSkip={() => engineRef.current?.skipCutscene()}
          />
        )}

        {!webglError && (hud.phase === 'paused' || hud.phase === 'wasted') && (
          <PauseModal
            hud={hud}
            mobileMode={mobileMode}
            forceLandscape={forceLandscape}
            onToggleLandscape={handleToggleLandscape}
            onToggleMobileMode={() => setMobileMode((v) => !v)}
            onResume={() => engineRef.current?.togglePause()}
            onOpenMap={() => engineRef.current?.toggleFullMap()}
            onRespawn={() => engineRef.current?.respawnAfterWasted()}
            onSpawnCar={(arch) => engineRef.current?.spawnStarterCar(arch)}
            onStartContract={(type) => engineRef.current?.startContract(type)}
            onStartStoryMission={() => engineRef.current?.startNextStoryMission()}
            onCycleRadio={() => engineRef.current?.cycleRadio()}
            onCycleCamera={() => engineRef.current?.cycleCameraMode()}
            onCycleTime={() => engineRef.current?.cycleTimeOfDay()}
            onToggleMute={() => engineRef.current?.setMuted(!hud.muted)}
          />
        )}
      </div>
    </div>
  );
}
