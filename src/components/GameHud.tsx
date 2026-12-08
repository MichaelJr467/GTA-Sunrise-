import { useEffect, useState } from 'react';
import {
  Camera,
  Car,
  ChevronDown,
  ChevronUp,
  Crosshair,
  DollarSign,
  Flag,
  Gamepad2,
  Hand,
  Heart,
  Home,
  Map as MapIcon,
  Pause,
  Radio,
  RotateCw,
  Shield,
  Sparkles,
  Star,
  Sun,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { HudSnapshot, MinimapSnapshot, WeaponId } from '../game/types';
import { Minimap } from './Minimap';
import { MobileControls, VirtualControlPatch } from './MobileControls';

interface GameHudProps {
  hud: HudSnapshot;
  minimap: MinimapSnapshot;
  mobileMode: boolean;
  isRotated: boolean;
  forceLandscape: boolean;
  onToggleLandscape: () => void;
  onToggleMobileMode: () => void;
  onHijack: () => void;
  onSelectWeapon: (w: WeaponId) => void;
  onCycleRadio: () => void;
  onCycleCamera: () => void;
  onCycleTime: () => void;
  onToggleMute: () => void;
  onToggleContract: () => void;
  onStartStoryMission: () => void;
  onInteractBoss: () => void;
  onUseSafehouse: () => void;
  onSpawnCar: () => void;
  onPause: () => void;
  onOpenMap: () => void;
  onVirtualInput: (patch: VirtualControlPatch) => void;
}

const WEAPON_ORDER: WeaponId[] = ['fists', 'pistol', 'smg'];

const WEAPON_META: Record<WeaponId, { label: string; short: string }> = {
  fists: { label: 'Unarmed', short: 'FISTS' },
  pistol: { label: '9mm Pistol', short: 'PISTOL' },
  smg: { label: 'Micro SMG', short: 'SMG' },
};

export function GameHud({
  hud,
  minimap,
  mobileMode,
  isRotated,
  forceLandscape,
  onToggleLandscape,
  onToggleMobileMode,
  onHijack,
  onSelectWeapon,
  onCycleRadio,
  onCycleCamera,
  onCycleTime,
  onToggleMute,
  onToggleContract,
  onStartStoryMission,
  onInteractBoss,
  onUseSafehouse,
  onSpawnCar,
  onPause,
  onOpenMap,
  onVirtualInput,
}: GameHudProps) {
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [cashPopup, setCashPopup] = useState<{ amount: number; id: number } | null>(null);

  useEffect(() => {
    if (hud.lastCashDeltaId <= 0 || hud.lastCashDelta === 0) return;
    setCashPopup({ amount: hud.lastCashDelta, id: hud.lastCashDeltaId });
    const timer = window.setTimeout(() => {
      setCashPopup((curr) => (curr?.id === hud.lastCashDeltaId ? null : curr));
    }, 1800);
    return () => window.clearTimeout(timer);
  }, [hud.lastCashDelta, hud.lastCashDeltaId]);

  const cycleWeapon = () => {
    const next = WEAPON_ORDER[(WEAPON_ORDER.indexOf(hud.weapon) + 1) % WEAPON_ORDER.length];
    onSelectWeapon(next);
  };

  const healthCritical = hud.health <= 30;
  const healthPercent = Math.max(0, Math.min(100, (hud.health / hud.maxHealth) * 100));
  const armorPercent = Math.max(0, Math.min(100, hud.armor));

  return (
    <div className="pointer-events-none absolute inset-0 z-10 flex flex-col justify-between p-2.5 sm:p-4">
      {/* 3D Projected World Speech Bubbles (Leo, Pedestrians, Police, Bosses) */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden z-10">
        {hud.speechBubbles.map((sb) => {
          const toneStyle =
            sb.tone === 'player'
              ? 'bg-cyan-950/92 border-cyan-400/75 text-cyan-50'
              : sb.tone === 'boss'
                ? 'bg-amber-950/92 border-amber-400/80 text-amber-50'
                : sb.tone === 'police'
                  ? 'bg-rose-950/92 border-rose-400/80 text-rose-50'
                  : 'bg-zinc-950/90 border-white/25 text-zinc-100';
          return (
            <div
              key={sb.id}
              style={{
                left: `${sb.screenX}%`,
                top: `${sb.screenY}%`,
                transform: 'translate(-50%, -100%)',
              }}
              className={`absolute max-w-[185px] sm:max-w-[230px] rounded-xl border px-2.5 py-1.5 shadow-lg ${toneStyle}`}
            >
              <div className="text-[9px] font-display font-bold uppercase tracking-wider opacity-80">
                {sb.speaker}
              </div>
              <div className="text-[11px] sm:text-xs font-medium leading-tight">{sb.text}</div>
            </div>
          );
        })}
      </div>

      {/* On-Foot Weapon Aim Crosshair */}
      {!hud.inVehicle && hud.weapon !== 'fists' && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center z-10">
          <div className="relative w-6 h-6 flex items-center justify-center opacity-75">
            <span className="absolute w-2 h-0.5 bg-amber-300 left-0" />
            <span className="absolute w-2 h-0.5 bg-amber-300 right-0" />
            <span className="absolute h-2 w-0.5 bg-amber-300 top-0" />
            <span className="absolute h-2 w-0.5 bg-amber-300 bottom-0" />
            <span className="w-1 h-1 rounded-full bg-rose-400" />
          </div>
        </div>
      )}

      {/* TOP BAR */}
      <div className="relative z-20 flex items-start justify-between gap-2 sm:gap-4">
        {/* Top-Left Cluster */}
        <div className="flex items-start gap-2 max-w-[54vw] sm:max-w-xs">
          {mobileMode && (
            <div className="shrink-0">
              <Minimap snapshot={minimap} size={isRotated ? 88 : 96} compact onClick={onOpenMap} />
            </div>
          )}

          <div className="flex flex-col gap-1.5 min-w-0">
            <div className="bg-zinc-950/88 border border-white/15 rounded-lg px-2.5 py-1.5 sm:px-3.5 sm:py-2">
              <div className="text-[10px] sm:text-xs text-amber-400 font-medium tracking-wide truncate">
                Sunset Bay · Story {hud.storyMissionsCompleted}/{hud.totalStoryMissions}
              </div>
              <div className="font-display text-xs sm:text-sm font-bold text-white truncate">
                {hud.district}
              </div>
            </div>

            {hud.activeContract ? (
              <div className="bg-zinc-950/90 border border-amber-400/40 rounded-lg px-2.5 py-1.5 sm:px-3.5 sm:py-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] sm:text-xs font-semibold text-amber-300 truncate">
                    {hud.activeContract.title}
                  </span>
                  <span className="font-mono-num text-[11px] sm:text-xs font-bold text-white shrink-0">
                    {Math.ceil(hud.activeContract.timeLeft)}s
                  </span>
                </div>
                <p className="hidden sm:block text-xs text-zinc-300 mt-1 leading-snug">
                  {hud.activeContract.description}
                </p>
                <div className="flex items-center justify-between text-[10px] sm:text-[11px] text-zinc-400 mt-1 font-mono-num">
                  <span>${hud.activeContract.reward}</span>
                  <span>
                    {hud.activeContract.checkpointIndex}/{hud.activeContract.totalCheckpoints}
                  </span>
                </div>
              </div>
            ) : (
              hud.nextStoryTitle && (
                <button
                  type="button"
                  onClick={onStartStoryMission}
                  onTouchStart={(e) => e.stopPropagation()}
                  className="pointer-events-auto text-left bg-zinc-950/88 hover:bg-zinc-900 border border-amber-400/45 rounded-lg px-2.5 py-1.5 flex items-center gap-1.5 shadow"
                >
                  <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-[9px] text-amber-300 font-semibold uppercase tracking-wide">
                      Start Story Mission
                    </div>
                    <div className="text-[11px] font-display font-bold text-white truncate">
                      {hud.nextStoryTitle}
                    </div>
                  </div>
                </button>
              )
            )}

            {hud.toastMessage && (
              <div className="bg-zinc-950/92 border border-cyan-400/35 rounded-lg px-2.5 py-1.5 sm:px-3.5 sm:py-2">
                <div className="font-display text-xs sm:text-sm font-bold text-white">
                  {hud.toastMessage}
                </div>
                {hud.toastSubtext && (
                  <div className="text-[11px] text-cyan-300 mt-0.5">{hud.toastSubtext}</div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Top-Center Compact Mobile Action Bar */}
        {mobileMode && (
          <div
            className="pointer-events-auto hidden sm:flex items-center gap-1 bg-zinc-950/88 border border-white/15 rounded-xl p-1"
            onTouchStart={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={onToggleLandscape}
              aria-label="Rotate Screen Landscape"
              className={`min-w-[44px] min-h-[44px] px-2.5 rounded-lg flex items-center justify-center gap-1 text-xs font-semibold ${
                forceLandscape
                  ? 'bg-emerald-500 text-zinc-950'
                  : 'bg-zinc-900 hover:bg-zinc-800 text-zinc-200'
              }`}
            >
              <RotateCw className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onCycleRadio}
              aria-label="Cycle Radio"
              className="min-w-[44px] min-h-[44px] px-2.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-cyan-300 flex items-center justify-center"
            >
              <Radio className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onCycleCamera}
              aria-label="Cycle Camera"
              className="min-w-[44px] min-h-[44px] px-2.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-zinc-200 flex items-center justify-center"
            >
              <Camera className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onCycleTime}
              aria-label="Cycle Time of Day"
              className="min-w-[44px] min-h-[44px] px-2.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-amber-300 flex items-center justify-center"
            >
              <Sun className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onToggleMute}
              aria-label="Toggle Mute"
              className="min-w-[44px] min-h-[44px] px-2.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-zinc-200 flex items-center justify-center"
            >
              {hud.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={onToggleMobileMode}
              aria-label="Switch HUD Layout"
              className="min-w-[44px] min-h-[44px] px-2.5 rounded-lg bg-amber-500 text-zinc-950 flex items-center justify-center"
            >
              <Gamepad2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onOpenMap}
              aria-label="Open City Map"
              className="min-w-[44px] min-h-[44px] px-2.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-cyan-300 flex items-center justify-center"
            >
              <MapIcon className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onPause}
              aria-label="Pause"
              className="min-w-[44px] min-h-[44px] px-2.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-white flex items-center justify-center"
            >
              <Pause className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Top-Right Cluster: Money UI, Health UI, Weapon Frame, Rotate & Pause */}
        <div
          className="flex flex-col items-end gap-1.5 sm:gap-2 shrink-0"
          onTouchStart={(e) => e.stopPropagation()}
        >
          <div className="flex items-stretch gap-1.5 sm:gap-2">
            {/* Money + Health + Armor Panel */}
            <div
              className={`bg-zinc-950/90 border rounded-xl px-2.5 py-2 sm:px-3 min-w-[152px] sm:min-w-[216px] ${
                healthCritical ? 'border-rose-500/75' : 'border-white/15'
              }`}
            >
              <div className="relative flex items-center justify-between gap-2 pb-1.5 border-b border-white/10">
                <div className="flex items-center gap-1.5">
                  <span className="w-5 h-5 rounded bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center">
                    <DollarSign className="w-3.5 h-3.5 text-emerald-400" />
                  </span>
                  <span className="font-mono-num text-base sm:text-xl font-bold text-emerald-400 tracking-tight">
                    ${hud.cash.toLocaleString()}
                  </span>
                </div>

                {cashPopup && (
                  <span
                    className={`font-mono-num text-xs font-bold ${
                      cashPopup.amount > 0 ? 'text-emerald-300' : 'text-rose-400'
                    }`}
                  >
                    {cashPopup.amount > 0 ? `+$${cashPopup.amount}` : `-$${Math.abs(cashPopup.amount)}`}
                  </span>
                )}
              </div>

              <div className="mt-1.5">
                <div className="flex items-center justify-between text-[10px] sm:text-[11px] font-medium mb-1">
                  <span className="flex items-center gap-1 text-zinc-200">
                    <Heart className="w-3 h-3 text-rose-400 fill-rose-400" />
                    <span>Health</span>
                  </span>
                  <span
                    className={`font-mono-num font-bold ${
                      healthCritical ? 'text-rose-400' : 'text-white'
                    }`}
                  >
                    {hud.health}/{hud.maxHealth}
                  </span>
                </div>
                <div className="h-2 w-full bg-zinc-800 rounded-sm overflow-hidden">
                  <div
                    className={`h-full transition-all duration-150 ${
                      healthCritical ? 'bg-rose-500' : 'bg-emerald-500'
                    }`}
                    style={{ width: `${healthPercent}%` }}
                  />
                </div>
              </div>

              <div className="mt-1.5">
                <div className="flex items-center justify-between text-[10px] sm:text-[11px] font-medium mb-1">
                  <span className="flex items-center gap-1 text-zinc-300">
                    <Shield className="w-3 h-3 text-sky-400 fill-sky-400" />
                    <span>Armor</span>
                  </span>
                  <span className="font-mono-num font-semibold text-sky-300">{hud.armor}%</span>
                </div>
                <div className="h-1.5 w-full bg-zinc-800 rounded-sm overflow-hidden">
                  <div
                    className="h-full bg-sky-400 transition-all duration-150"
                    style={{ width: `${armorPercent}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Weapon Frame */}
            <div className="pointer-events-auto flex flex-col gap-1.5">
              <button
                type="button"
                onClick={cycleWeapon}
                aria-label="Switch Weapon"
                className="w-[56px] sm:w-[64px] flex-1 rounded-xl bg-zinc-950/90 hover:bg-zinc-900 border border-white/15 flex flex-col items-center justify-center p-1.5 text-white"
              >
                {hud.weapon === 'fists' ? (
                  <Hand className="w-5 h-5 text-amber-400" />
                ) : (
                  <Crosshair className="w-5 h-5 text-amber-400" />
                )}
                <span className="font-display text-[10px] font-bold text-zinc-200 mt-0.5">
                  {WEAPON_META[hud.weapon].short}
                </span>
                <span className="font-mono-num text-[10px] text-zinc-400">
                  {hud.weapon === 'fists' ? 'MELEE' : hud.ammo[hud.weapon]}
                </span>
              </button>
            </div>
          </div>

          {/* Mobile Compact Quick Action Row (44px+ hit targets for Map, Landscape, Pause) */}
          {mobileMode && (
            <div className="pointer-events-auto sm:hidden flex items-center gap-1.5">
              <button
                type="button"
                onClick={onOpenMap}
                aria-label="Open City Map"
                className="min-h-[44px] min-w-[44px] px-2.5 rounded-lg bg-zinc-950/92 border border-cyan-400/40 flex items-center justify-center gap-1 text-cyan-300 text-[11px] font-semibold"
              >
                <MapIcon className="w-4 h-4" />
                <span>Map</span>
              </button>
              <button
                type="button"
                onClick={onToggleLandscape}
                aria-label="Rotate Screen Landscape"
                className={`min-h-[44px] min-w-[44px] rounded-lg border flex items-center justify-center ${
                  forceLandscape
                    ? 'bg-emerald-500 border-emerald-300 text-zinc-950'
                    : 'bg-zinc-950/92 border-white/15 text-zinc-200'
                }`}
              >
                <RotateCw className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={onPause}
                aria-label="Pause Menu"
                className="min-h-[44px] min-w-[44px] px-2.5 rounded-lg bg-zinc-950/92 border border-white/20 flex items-center justify-center gap-1 text-white text-[11px] font-semibold"
              >
                <Pause className="w-4 h-4" />
                <span>Pause</span>
              </button>
            </div>
          )}

          {/* Wanted Stars Row */}
          <div className="flex items-center gap-1.5 bg-zinc-950/88 border border-white/15 rounded-lg px-2.5 py-1">
            {[1, 2, 3, 4, 5].map((star) => {
              const active = star <= hud.wantedLevel;
              return (
                <Star
                  key={star}
                  className={`w-3.5 h-3.5 sm:w-4 sm:h-4 ${
                    active
                      ? hud.wantedEvading
                        ? 'text-cyan-400 fill-cyan-400'
                        : 'text-amber-400 fill-amber-400'
                      : 'text-zinc-700'
                  }`}
                />
              );
            })}
            {hud.wantedLevel > 0 && (
              <span className="ml-1 text-[11px] font-medium text-zinc-200">
                {hud.wantedEvading ? 'Evading' : 'Wanted'}
              </span>
            )}
          </div>

          {/* Mobile Driving Telemetry Strip */}
          {mobileMode && hud.inVehicle && (
            <div className="bg-zinc-950/88 border border-white/15 rounded-lg px-3 py-1.5 flex items-center gap-3">
              <div className="flex items-baseline gap-1">
                <span className="font-display font-mono-num text-lg font-bold text-white">
                  {hud.speedKmh}
                </span>
                <span className="text-[10px] text-zinc-400">KM/H</span>
              </div>
              <div className="w-16">
                <div className="text-[9px] text-cyan-300 font-medium">NITRO {hud.nitro}%</div>
                <div className="h-1 bg-zinc-800 rounded-sm overflow-hidden mt-0.5">
                  <div className="h-full bg-cyan-400" style={{ width: `${hud.nitro}%` }} />
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Contextual Action Prompts (Safehouse, Boss Mission Giver, Vehicle, Contract) */}
      {(hud.nearSafehousePrompt || hud.nearBossPrompt || hud.nearVehiclePrompt || hud.nearContractPrompt) && (
        <div
          className="pointer-events-auto relative z-20 self-center flex flex-col items-center gap-1.5 mb-24 sm:mb-4"
          onTouchStart={(e) => e.stopPropagation()}
        >
          {hud.nearSafehousePrompt && (
            <button
              type="button"
              onClick={onUseSafehouse}
              className="min-h-[44px] bg-emerald-950/95 border border-emerald-400/75 text-emerald-200 px-4 py-2 rounded-xl text-xs font-semibold hover:bg-emerald-900 shadow-lg flex items-center gap-2"
            >
              <Home className="w-4 h-4 text-emerald-400" />
              <span>
                {mobileMode
                  ? "Tap to Rest at Leo's Villa (Heal & Clear Wanted)"
                  : hud.nearSafehousePrompt}
              </span>
            </button>
          )}
          {hud.nearBossPrompt && (
            <button
              type="button"
              onClick={onInteractBoss}
              className="min-h-[44px] bg-amber-950/95 border border-amber-400/80 text-amber-200 px-4 py-2 rounded-xl text-xs font-semibold hover:bg-amber-900 shadow-lg flex items-center gap-2"
            >
              <Sparkles className="w-4 h-4 text-amber-400" />
              <span>
                {mobileMode
                  ? hud.nearBossPrompt.replace('Press M: ', 'Tap: ')
                  : hud.nearBossPrompt}
              </span>
            </button>
          )}
          {hud.nearVehiclePrompt && (
            <button
              type="button"
              onClick={onHijack}
              className="min-h-[44px] bg-zinc-950/92 border border-amber-400/60 text-amber-200 px-4 py-2 rounded-xl text-xs font-semibold hover:bg-zinc-900 shadow-lg"
            >
              {mobileMode ? `Tap to drive ${hud.nearVehiclePrompt.replace('Press F to drive ', '')}` : hud.nearVehiclePrompt}
            </button>
          )}
          {hud.nearContractPrompt && (
            <button
              type="button"
              onClick={onToggleContract}
              className="min-h-[44px] bg-zinc-950/92 border border-cyan-400/60 text-cyan-200 px-4 py-2 rounded-xl text-xs font-semibold hover:bg-zinc-900 shadow-lg"
            >
              {hud.nearContractPrompt}
            </button>
          )}
        </div>
      )}

      {/* MOBILE GTA TOUCH CONTROLS OR DESKTOP BOTTOM DOCK */}
      {mobileMode ? (
        <MobileControls
          inVehicle={hud.inVehicle}
          weapon={hud.weapon}
          nearVehicle={Boolean(hud.nearVehiclePrompt)}
          isRotated={isRotated}
          onVirtualInput={onVirtualInput}
          onHijack={onHijack}
        />
      ) : (
        <div className="relative z-20 flex items-end justify-between gap-4">
          <div className="pb-4 shrink-0">
            <Minimap snapshot={minimap} size={148} onClick={onOpenMap} />
          </div>

          <div className="pointer-events-auto flex flex-col items-center">
            <button
              type="button"
              onClick={() => setDockCollapsed((v) => !v)}
              className="flex items-center gap-1.5 bg-zinc-950/90 border border-white/15 border-b-0 rounded-t-lg px-3 py-1 text-[11px] font-medium text-zinc-300 hover:text-white"
            >
              {dockCollapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              <span>{dockCollapsed ? 'Show Controls' : 'Hide Controls'}</span>
            </button>

            {!dockCollapsed && (
              <div className="bg-zinc-950/90 border border-white/15 rounded-xl px-3 py-2 flex flex-col items-center gap-2">
                <div className="flex flex-wrap items-center justify-center gap-1.5">
                  <button
                    type="button"
                    onClick={onHijack}
                    className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-zinc-800 hover:bg-zinc-700 text-xs font-medium text-white whitespace-nowrap"
                  >
                    <Car className="w-3.5 h-3.5 text-amber-400" />
                    <span>{hud.inVehicle ? 'Exit (F)' : 'Enter Car (F)'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={onCycleRadio}
                    className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-zinc-800 hover:bg-zinc-700 text-xs font-medium text-white whitespace-nowrap"
                  >
                    <Radio className="w-3.5 h-3.5 text-cyan-400" />
                    <span>{hud.radioStationName} (R)</span>
                  </button>

                  <button
                    type="button"
                    onClick={onCycleCamera}
                    className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-zinc-800 hover:bg-zinc-700 text-xs font-medium text-white whitespace-nowrap"
                  >
                    <Camera className="w-3.5 h-3.5 text-zinc-300" />
                    <span>Cam: {hud.cameraMode} (C)</span>
                  </button>

                  <button
                    type="button"
                    onClick={onCycleTime}
                    className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-zinc-800 hover:bg-zinc-700 text-xs font-medium text-white whitespace-nowrap"
                  >
                    <Sun className="w-3.5 h-3.5 text-amber-300" />
                    <span>{hud.timeOfDay} (T)</span>
                  </button>

                  <button
                    type="button"
                    onClick={onToggleContract}
                    className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-zinc-800 hover:bg-zinc-700 text-xs font-medium text-white whitespace-nowrap"
                  >
                    <Flag className="w-3.5 h-3.5 text-emerald-400" />
                    <span>{hud.activeContract ? 'Cancel Mission' : 'Contract (M)'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={onSpawnCar}
                    className="px-2.5 py-1.5 rounded-md bg-amber-500 hover:bg-amber-400 text-xs font-semibold text-zinc-950 whitespace-nowrap"
                  >
                    Call Ride
                  </button>

                  <button
                    type="button"
                    onClick={onToggleMobileMode}
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-zinc-800 hover:bg-zinc-700 text-xs font-medium text-amber-300 whitespace-nowrap"
                  >
                    <Gamepad2 className="w-3.5 h-3.5" />
                    <span>Mobile Controls</span>
                  </button>

                  <button
                    type="button"
                    onClick={onToggleLandscape}
                    className={`flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap ${
                      forceLandscape
                        ? 'bg-emerald-500 text-zinc-950'
                        : 'bg-zinc-800 hover:bg-zinc-700 text-zinc-200'
                    }`}
                  >
                    <RotateCw className="w-3.5 h-3.5" />
                    <span>Landscape</span>
                  </button>

                  <button
                    type="button"
                    onClick={onOpenMap}
                    className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-zinc-800 hover:bg-zinc-700 text-xs font-medium text-cyan-300 whitespace-nowrap"
                  >
                    <MapIcon className="w-3.5 h-3.5" />
                    <span>Map (Tab)</span>
                  </button>

                  <button
                    type="button"
                    onClick={onToggleMute}
                    aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
                    className="p-1.5 rounded-md bg-zinc-800 hover:bg-zinc-700 text-zinc-200"
                  >
                    {hud.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                  </button>

                  <button
                    type="button"
                    onClick={onPause}
                    aria-label="Pause game"
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-zinc-800 hover:bg-zinc-700 text-xs font-medium text-white whitespace-nowrap"
                  >
                    <Pause className="w-3.5 h-3.5" />
                    <span>Pause (Esc)</span>
                  </button>
                </div>

                <div className="flex items-center gap-3 text-[11px] text-zinc-400">
                  <span>WASD Move / Drive</span>
                  <span aria-hidden="true">·</span>
                  <span>F Car · H Safehouse · M Boss · Tab Map</span>
                  <span aria-hidden="true">·</span>
                  <span>Click / J Attack</span>
                  <span aria-hidden="true">·</span>
                  <span>Drag Look</span>
                </div>
              </div>
            )}
          </div>

          <div className="flex flex-col items-end gap-2 shrink-0">
            {hud.inVehicle && (
              <div className="bg-zinc-950/90 border border-white/15 rounded-xl px-4 py-3 min-w-[170px]">
                <div className="text-[11px] text-zinc-400 font-medium truncate">
                  {hud.vehicleName}
                </div>
                <div className="flex items-baseline gap-1.5 mt-0.5">
                  <span className="font-display font-mono-num text-3xl font-bold text-white">
                    {hud.speedKmh}
                  </span>
                  <span className="text-xs text-zinc-400 font-medium">KM/H</span>
                </div>
                <div className="mt-2 space-y-1.5">
                  <div>
                    <div className="flex justify-between text-[10px] text-zinc-400">
                      <span>Nitro</span>
                      <span className="font-mono-num">{hud.nitro}%</span>
                    </div>
                    <div className="h-1.5 bg-zinc-800 rounded-sm overflow-hidden">
                      <div
                        className="h-full bg-cyan-400 transition-all duration-100"
                        style={{ width: `${hud.nitro}%` }}
                      />
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between text-[10px] text-zinc-400">
                      <span>Hull</span>
                      <span className="font-mono-num">{hud.vehicleHealth}%</span>
                    </div>
                    <div className="h-1.5 bg-zinc-800 rounded-sm overflow-hidden">
                      <div
                        className={`h-full transition-all duration-150 ${
                          hud.vehicleHealth < 35 ? 'bg-rose-500' : 'bg-emerald-400'
                        }`}
                        style={{ width: `${hud.vehicleHealth}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
