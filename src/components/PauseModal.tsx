import {
  Camera,
  Car,
  Flag,
  Gamepad2,
  Map as MapIcon,
  Play,
  Radio,
  RotateCcw,
  RotateCw,
  Sparkles,
  Sun,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { ContractType, HudSnapshot, VehicleArchetype } from '../game/types';

interface PauseModalProps {
  hud: HudSnapshot;
  mobileMode: boolean;
  forceLandscape: boolean;
  onToggleLandscape: () => void;
  onToggleMobileMode: () => void;
  onResume: () => void;
  onOpenMap: () => void;
  onRespawn: () => void;
  onSpawnCar: (arch: VehicleArchetype) => void;
  onStartContract: (type: ContractType) => void;
  onStartStoryMission: () => void;
  onCycleRadio: () => void;
  onCycleCamera: () => void;
  onCycleTime: () => void;
  onToggleMute: () => void;
}

export function PauseModal({
  hud,
  mobileMode,
  forceLandscape,
  onToggleLandscape,
  onToggleMobileMode,
  onResume,
  onOpenMap,
  onRespawn,
  onSpawnCar,
  onStartContract,
  onStartStoryMission,
  onCycleRadio,
  onCycleCamera,
  onCycleTime,
  onToggleMute,
}: PauseModalProps) {
  if (hud.phase === 'wasted') {
    return (
      <div className="absolute inset-0 z-30 flex items-center justify-center p-6 bg-zinc-950/80">
        <div className="w-full max-w-md bg-zinc-950 border border-rose-500/40 rounded-2xl p-8 text-center">
          <h2 className="font-display text-5xl font-bold text-rose-500 tracking-wider">
            WASTED
          </h2>
          <p className="text-sm text-zinc-300 mt-3">
            {hud.wastedReason ?? 'You were incapacitated in Sunset Bay.'}
          </p>
          <p className="text-xs text-zinc-400 mt-1">
            Bay Medical will patch you up and clear your wanted heat.
          </p>
          <button
            type="button"
            onClick={onRespawn}
            className="mt-6 inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-rose-500 hover:bg-rose-400 text-white font-display font-bold text-sm min-h-[44px]"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Respawn at Plaza</span>
          </button>
        </div>
      </div>
    );
  }

  if (hud.phase !== 'paused') return null;

  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center p-4 sm:p-6 bg-zinc-950/80 overflow-y-auto">
      <div className="w-full max-w-2xl bg-zinc-950 border border-white/15 rounded-2xl p-5 sm:p-7 shadow-2xl my-auto">
        <div className="flex items-center justify-between gap-4 border-b border-white/10 pb-4">
          <div>
            <h2 className="font-display text-2xl font-bold text-white">Game Paused</h2>
            <div className="text-xs text-zinc-400 mt-0.5 font-mono-num">
              Bank ${hud.cash.toLocaleString()} · Story {hud.storyMissionsCompleted}/{hud.totalStoryMissions} · {hud.contractsCompleted} Contracts
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenMap}
              className="flex items-center gap-1.5 px-4 py-2.5 min-h-[44px] rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/60 text-cyan-200 font-display font-bold text-xs sm:text-sm"
            >
              <MapIcon className="w-4 h-4" />
              <span>City Map</span>
            </button>
            <button
              type="button"
              onClick={onResume}
              className="flex items-center gap-2 px-5 py-2.5 min-h-[44px] rounded-lg bg-amber-500 hover:bg-amber-400 text-zinc-950 font-display font-bold text-sm"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Resume</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 mt-4">
          <button
            type="button"
            onClick={onToggleLandscape}
            className={`flex items-center gap-1.5 px-3 py-2 min-h-[44px] rounded-lg border text-xs font-semibold ${
              forceLandscape
                ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                : 'bg-zinc-900 border-white/10 text-zinc-300'
            }`}
          >
            <RotateCw className="w-4 h-4" />
            <span>Landscape Screen: {forceLandscape ? 'ON' : 'OFF'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleMobileMode}
            className={`flex items-center gap-1.5 px-3 py-2 min-h-[44px] rounded-lg border text-xs font-semibold ${
              mobileMode
                ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                : 'bg-zinc-900 border-white/10 text-zinc-300'
            }`}
          >
            <Gamepad2 className="w-4 h-4" />
            <span>Mobile Touch: {mobileMode ? 'ON' : 'OFF'}</span>
          </button>

          <button
            type="button"
            onClick={onCycleTime}
            className="flex items-center gap-1.5 px-3 py-2 min-h-[44px] rounded-lg bg-zinc-900 border border-white/10 text-xs text-white"
          >
            <Sun className="w-4 h-4 text-amber-300" />
            <span className="capitalize">{hud.timeOfDay}</span>
          </button>

          <button
            type="button"
            onClick={onCycleCamera}
            className="flex items-center gap-1.5 px-3 py-2 min-h-[44px] rounded-lg bg-zinc-900 border border-white/10 text-xs text-white"
          >
            <Camera className="w-4 h-4 text-zinc-300" />
            <span className="capitalize">{hud.cameraMode}</span>
          </button>

          <button
            type="button"
            onClick={onCycleRadio}
            className="flex items-center gap-1.5 px-3 py-2 min-h-[44px] rounded-lg bg-zinc-900 border border-white/10 text-xs text-white"
          >
            <Radio className="w-4 h-4 text-cyan-400" />
            <span>{hud.radioStationName}</span>
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            className="flex items-center gap-1.5 px-3 py-2 min-h-[44px] rounded-lg bg-zinc-900 border border-white/10 text-xs text-white"
          >
            {hud.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            <span>{hud.muted ? 'Muted' : 'Audio On'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 mt-5">
          <div>
            {hud.nextStoryTitle && (
              <div className="mb-4">
                <h3 className="text-xs font-semibold text-zinc-300 mb-2">
                  Story Mission Cutscene
                </h3>
                <button
                  type="button"
                  onClick={onStartStoryMission}
                  className="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 min-h-[44px] rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/50 text-xs text-amber-200 font-semibold"
                >
                  <span className="flex items-center gap-2 truncate">
                    <Sparkles className="w-4 h-4 text-amber-400 shrink-0" />
                    <span className="truncate">{hud.nextStoryTitle}</span>
                  </span>
                  <span className="text-[10px] uppercase tracking-wider text-amber-300 shrink-0">
                    Launch
                  </span>
                </button>
              </div>
            )}

            <h3 className="text-xs font-semibold text-zinc-300 mb-2">
              Quick Garage Delivery
            </h3>
            <div className="grid grid-cols-2 gap-2">
              {(['sport', 'muscle', 'suv', 'police'] as VehicleArchetype[]).map((arch) => (
                <button
                  key={arch}
                  type="button"
                  onClick={() => {
                    onSpawnCar(arch);
                    onResume();
                  }}
                  className="flex items-center gap-2 px-3 py-2 min-h-[44px] rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-white/10 text-xs text-white font-medium"
                >
                  <Car className="w-3.5 h-3.5 text-amber-400" />
                  <span className="capitalize">{arch}</span>
                </button>
              ))}
            </div>

            <h3 className="text-xs font-semibold text-zinc-300 mt-4 mb-2">
              Start Street Contract
            </h3>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  ['courier', 'Courier Dash'],
                  ['repo', 'Hot Repo'],
                  ['stunt', 'Stunt Showdown'],
                  ['evade', '3-Star Escape'],
                ] as [ContractType, string][]
              ).map(([type, label]) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => {
                    onStartContract(type);
                    onResume();
                  }}
                  className="flex items-center gap-2 px-3 py-2 min-h-[44px] rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-white/10 text-xs text-white font-medium"
                >
                  <Flag className="w-3.5 h-3.5 text-cyan-400" />
                  <span>{label}</span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <h3 className="text-xs font-semibold text-zinc-300 mb-2">Controls & Locations</h3>
            <div className="bg-zinc-900 border border-white/10 rounded-xl p-3.5 text-xs text-zinc-300 space-y-2">
              <div className="flex justify-between">
                <span className="text-zinc-400">Leo&apos;s Safehouse Villa</span>
                <span className="font-mono-num text-emerald-400">Green H on Map (H)</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-400">Story Bosses</span>
                <span className="font-mono-num text-amber-300">Gold B on Map (M)</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-400">Move / Drive</span>
                <span className="font-mono-num text-white">WASD / Touch Stick</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-400">Hijack / Exit Car</span>
                <span className="font-mono-num text-white">F or Enter</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-400">Sprint / Nitro Boost</span>
                <span className="font-mono-num text-white">Shift</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-400">Jump / Handbrake Drift</span>
                <span className="font-mono-num text-white">Space</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-400">Punch / Shoot</span>
                <span className="font-mono-num text-white">Click / J / Fire</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-400">Open Full Map / GPS</span>
                <span className="font-mono-num text-cyan-300">Tab / G / Tap Radar</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-400">Switch Weapon</span>
                <span className="font-mono-num text-white">1 · 2 · 3 / Tap Icon</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
