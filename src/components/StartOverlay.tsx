import { useState } from 'react';
import { Car, Play, RotateCw } from 'lucide-react';
import { VehicleArchetype } from '../game/types';

interface StartOverlayProps {
  cash: number;
  contractsCompleted: number;
  stuntsCompleted: number;
  forceLandscape: boolean;
  onToggleLandscape: () => void;
  onStart: (starter: VehicleArchetype) => void;
}

const STARTERS: Array<{ id: VehicleArchetype; name: string; trait: string }> = [
  { id: 'sport', name: 'Vortex GT', trait: 'Top Speed · Sharp Handling' },
  { id: 'muscle', name: 'Stallion V8', trait: 'Heavy Torque · Drift King' },
  { id: 'suv', name: 'Bison 4x4', trait: 'Armored Mass · Ram Power' },
];

export function StartOverlay({
  cash,
  contractsCompleted,
  stuntsCompleted,
  forceLandscape,
  onToggleLandscape,
  onStart,
}: StartOverlayProps) {
  const [selected, setSelected] = useState<VehicleArchetype>('sport');

  return (
    <div className="absolute inset-0 z-20 flex items-center justify-center p-4 sm:p-6 bg-zinc-950/65 overflow-y-auto">
      <div className="w-full max-w-xl max-h-[92%] overflow-y-auto bg-zinc-950/95 border border-white/15 rounded-2xl p-5 sm:p-8 shadow-2xl my-auto">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-xs font-medium text-amber-400 tracking-wide">
              Open-World 3D Action Sandbox
            </div>
            <h1 className="font-display text-3xl sm:text-5xl font-bold text-white mt-1 tracking-tight">
              Sunset Bay: Vice Run
            </h1>
          </div>

          <button
            type="button"
            onClick={onToggleLandscape}
            className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 shrink-0 ${
              forceLandscape
                ? 'bg-emerald-500 text-zinc-950 border-emerald-300'
                : 'bg-zinc-900 hover:bg-zinc-800 text-zinc-200 border-white/15'
            }`}
          >
            <RotateCw className="w-4 h-4" />
            <span>{forceLandscape ? 'Landscape ON' : 'Rotate Screen'}</span>
          </button>
        </div>

        <p className="text-xs sm:text-sm text-zinc-300 mt-2.5 leading-relaxed">
          Meet syndicate bosses for cinematic story missions, rest at Leo&apos;s Safehouse Villa, hijack rides on the boulevard, and outrun five-star police chases.
        </p>

        <div className="flex items-center gap-4 text-xs text-zinc-400 mt-3.5 font-mono-num">
          <span>Bank ${cash.toLocaleString()}</span>
          <span aria-hidden="true">·</span>
          <span>{contractsCompleted} Contracts</span>
          <span aria-hidden="true">·</span>
          <span>{stuntsCompleted} Stunts</span>
        </div>

        <div className="mt-5">
          <div className="text-xs font-semibold text-zinc-300 mb-2">
            Choose Parked Starter Ride
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {STARTERS.map((car) => {
              const active = selected === car.id;
              return (
                <button
                  key={car.id}
                  type="button"
                  onClick={() => setSelected(car.id)}
                  className={`text-left p-3 min-h-[44px] rounded-xl border transition-colors ${
                    active
                      ? 'bg-amber-500/15 border-amber-400 text-white'
                      : 'bg-zinc-900 border-white/10 text-zinc-300 hover:border-white/25'
                  }`}
                >
                  <div className="flex items-center gap-1.5 font-display text-sm font-bold">
                    <Car className={`w-4 h-4 ${active ? 'text-amber-400' : 'text-zinc-400'}`} />
                    <span>{car.name}</span>
                  </div>
                  <div className="text-[11px] text-zinc-400 mt-1">{car.trait}</div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="text-xs text-zinc-400 space-y-0.5">
            <div>Mobile: Landscape Rotate · Stick · Pedals · Swipe Look</div>
            <div>Desktop: WASD · F Car · H Safehouse · M Boss · Click Shoot</div>
          </div>

          <button
            type="button"
            onClick={() => onStart(selected)}
            className="flex items-center justify-center gap-2 px-6 py-3 min-h-[48px] rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 font-display font-bold text-base whitespace-nowrap shrink-0 transition-colors"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>Enter Sunset Bay</span>
          </button>
        </div>
      </div>
    </div>
  );
}
