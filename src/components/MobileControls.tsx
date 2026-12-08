import { useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Car,
  Crosshair,
  Flame,
  Footprints,
  Hand,
  LogOut,
  Zap,
} from 'lucide-react';
import { WeaponId } from '../game/types';

export interface VirtualControlPatch {
  throttle?: number;
  steer?: number;
  moveX?: number;
  moveY?: number;
  sprint?: boolean;
  jump?: boolean;
  firing?: boolean;
  brake?: boolean;
  nitro?: boolean;
}

interface MobileControlsProps {
  inVehicle: boolean;
  weapon: WeaponId;
  nearVehicle: boolean;
  isRotated?: boolean;
  onVirtualInput: (patch: VirtualControlPatch) => void;
  onHijack: () => void;
}

export function MobileControls({
  inVehicle,
  weapon,
  nearVehicle,
  isRotated = false,
  onVirtualInput,
  onHijack,
}: MobileControlsProps) {
  const stickBaseRef = useRef<HTMLDivElement | null>(null);
  const stickPointerId = useRef<number | null>(null);
  const [stickOffset, setStickOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [sprintLocked, setSprintLocked] = useState(false);

  const maxRadius = 40;

  const updateStick = (clientX: number, clientY: number) => {
    const el = stickBaseRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const rawDx = clientX - cx;
    const rawDy = clientY - cy;
    let dx = isRotated ? rawDy : rawDx;
    let dy = isRotated ? -rawDx : rawDy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxRadius) {
      dx = (dx / dist) * maxRadius;
      dy = (dy / dist) * maxRadius;
    }
    setStickOffset({ x: dx, y: dy });
    onVirtualInput({
      moveX: Number((dx / maxRadius).toFixed(3)),
      moveY: Number((-dy / maxRadius).toFixed(3)),
    });
  };

  const resetStick = () => {
    stickPointerId.current = null;
    setStickOffset({ x: 0, y: 0 });
    onVirtualInput({ moveX: 0, moveY: 0 });
  };

  if (inVehicle) {
    return (
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex items-end justify-between px-4 pb-5 sm:px-6 sm:pb-6">
        {/* Left Thumb Zone: GTA Mobile Steering Pads */}
        <div
          className="pointer-events-auto flex items-center gap-3 touch-none"
          onTouchStart={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            aria-label="Steer Left"
            onPointerDown={(e) => {
              e.stopPropagation();
              e.currentTarget.setPointerCapture(e.pointerId);
              onVirtualInput({ steer: -1 });
            }}
            onPointerUp={(e) => {
              e.stopPropagation();
              onVirtualInput({ steer: 0 });
            }}
            onPointerCancel={() => onVirtualInput({ steer: 0 })}
            className="w-16 h-16 sm:w-[70px] sm:h-[70px] rounded-2xl bg-zinc-950/80 active:bg-amber-500 active:text-zinc-950 border-2 border-white/20 flex items-center justify-center text-white shadow-lg"
          >
            <ArrowLeft className="w-7 h-7" />
          </button>

          <button
            type="button"
            aria-label="Steer Right"
            onPointerDown={(e) => {
              e.stopPropagation();
              e.currentTarget.setPointerCapture(e.pointerId);
              onVirtualInput({ steer: 1 });
            }}
            onPointerUp={(e) => {
              e.stopPropagation();
              onVirtualInput({ steer: 0 });
            }}
            onPointerCancel={() => onVirtualInput({ steer: 0 })}
            className="w-16 h-16 sm:w-[70px] sm:h-[70px] rounded-2xl bg-zinc-950/80 active:bg-amber-500 active:text-zinc-950 border-2 border-white/20 flex items-center justify-center text-white shadow-lg"
          >
            <ArrowRight className="w-7 h-7" />
          </button>
        </div>

        {/* Right Thumb Zone: GTA Mobile Pedals + Drift + Nitro + Exit */}
        <div
          className="pointer-events-auto flex items-end gap-2.5 touch-none"
          onTouchStart={(e) => e.stopPropagation()}
        >
          <div className="flex flex-col items-center gap-2">
            <button
              type="button"
              aria-label="Exit Vehicle"
              onClick={(e) => {
                e.stopPropagation();
                onHijack();
              }}
              className="w-12 h-12 rounded-full bg-amber-500 active:bg-amber-400 border-2 border-amber-200/60 flex items-center justify-center text-zinc-950 shadow-lg"
            >
              <LogOut className="w-5 h-5" />
            </button>

            <button
              type="button"
              aria-label="Nitro Boost"
              onPointerDown={(e) => {
                e.stopPropagation();
                e.currentTarget.setPointerCapture(e.pointerId);
                onVirtualInput({ nitro: true });
              }}
              onPointerUp={(e) => {
                e.stopPropagation();
                onVirtualInput({ nitro: false });
              }}
              onPointerCancel={() => onVirtualInput({ nitro: false })}
              className="w-12 h-12 rounded-full bg-zinc-950/85 active:bg-cyan-500 active:text-zinc-950 border-2 border-cyan-400/50 flex items-center justify-center text-cyan-300 shadow-lg"
            >
              <Flame className="w-5 h-5" />
            </button>
          </div>

          <div className="flex flex-col items-center gap-2">
            <button
              type="button"
              aria-label="Handbrake Drift"
              onPointerDown={(e) => {
                e.stopPropagation();
                e.currentTarget.setPointerCapture(e.pointerId);
                onVirtualInput({ brake: true });
              }}
              onPointerUp={(e) => {
                e.stopPropagation();
                onVirtualInput({ brake: false });
              }}
              onPointerCancel={() => onVirtualInput({ brake: false })}
              className="w-12 h-12 rounded-full bg-zinc-950/85 active:bg-zinc-200 active:text-zinc-950 border-2 border-white/25 flex items-center justify-center text-[10px] font-display font-bold text-white shadow-lg"
            >
              DRIFT
            </button>

            <button
              type="button"
              aria-label="Brake and Reverse"
              onPointerDown={(e) => {
                e.stopPropagation();
                e.currentTarget.setPointerCapture(e.pointerId);
                onVirtualInput({ throttle: -1 });
              }}
              onPointerUp={(e) => {
                e.stopPropagation();
                onVirtualInput({ throttle: 0 });
              }}
              onPointerCancel={() => onVirtualInput({ throttle: 0 })}
              className="w-14 h-16 rounded-2xl bg-rose-600/85 active:bg-rose-500 border-2 border-rose-300/40 flex flex-col items-center justify-center text-white shadow-lg"
            >
              <span className="font-display text-xs font-bold">REV</span>
            </button>
          </div>

          <button
            type="button"
            aria-label="Accelerate"
            onPointerDown={(e) => {
              e.stopPropagation();
              e.currentTarget.setPointerCapture(e.pointerId);
              onVirtualInput({ throttle: 1 });
            }}
            onPointerUp={(e) => {
              e.stopPropagation();
              onVirtualInput({ throttle: 0 });
            }}
            onPointerCancel={() => onVirtualInput({ throttle: 0 })}
            className="w-16 h-24 rounded-2xl bg-emerald-600/90 active:bg-emerald-500 border-2 border-emerald-300/50 flex flex-col items-center justify-center text-white shadow-lg"
          >
            <Zap className="w-5 h-5 mb-0.5" />
            <span className="font-display text-xs font-bold">GAS</span>
          </button>
        </div>
      </div>
    );
  }

  // On-Foot GTA Mobile Controls: 360° Virtual Analog Stick + Radial Action Buttons
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex items-end justify-between px-4 pb-5 sm:px-6 sm:pb-6">
      {/* Left Thumb Zone: 360 Analog Joystick */}
      <div
        ref={stickBaseRef}
        onTouchStart={(e) => e.stopPropagation()}
        onPointerDown={(e) => {
          e.stopPropagation();
          e.currentTarget.setPointerCapture(e.pointerId);
          stickPointerId.current = e.pointerId;
          updateStick(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (stickPointerId.current !== e.pointerId) return;
          e.stopPropagation();
          updateStick(e.clientX, e.clientY);
        }}
        onPointerUp={(e) => {
          if (stickPointerId.current !== e.pointerId) return;
          e.stopPropagation();
          resetStick();
        }}
        onPointerCancel={resetStick}
        className="pointer-events-auto relative w-[122px] h-[122px] rounded-full bg-zinc-950/65 border-2 border-white/20 flex items-center justify-center touch-none shadow-xl"
      >
        <div className="w-16 h-16 rounded-full border border-white/10 pointer-events-none" />
        <div
          className="absolute w-12 h-12 rounded-full bg-white/85 border-2 border-amber-400 shadow-lg pointer-events-none"
          style={{
            transform: `translate(${stickOffset.x}px, ${stickOffset.y}px)`,
          }}
        />
      </div>

      {/* Right Thumb Zone: GTA Mobile Radial Action Cluster */}
      <div
        className="pointer-events-auto relative w-[158px] h-[144px] touch-none"
        onTouchStart={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          aria-label="Enter or Hijack Vehicle"
          onClick={(e) => {
            e.stopPropagation();
            onHijack();
          }}
          className={`absolute top-0 left-2 w-13 h-13 rounded-full border-2 flex items-center justify-center shadow-lg ${
            nearVehicle
              ? 'bg-amber-500 border-amber-200 text-zinc-950'
              : 'bg-zinc-950/80 border-white/20 text-zinc-200'
          }`}
        >
          <Car className="w-5 h-5" />
        </button>

        <button
          type="button"
          aria-label="Toggle Sprint"
          onClick={(e) => {
            e.stopPropagation();
            const next = !sprintLocked;
            setSprintLocked(next);
            onVirtualInput({ sprint: next });
          }}
          className={`absolute top-0 right-1 w-12 h-12 rounded-full border-2 flex items-center justify-center shadow-lg ${
            sprintLocked
              ? 'bg-cyan-500 border-cyan-200 text-zinc-950'
              : 'bg-zinc-950/80 border-white/20 text-zinc-200'
          }`}
        >
          <Footprints className="w-5 h-5" />
        </button>

        <button
          type="button"
          aria-label="Jump"
          onPointerDown={(e) => {
            e.stopPropagation();
            e.currentTarget.setPointerCapture(e.pointerId);
            onVirtualInput({ jump: true });
          }}
          onPointerUp={(e) => {
            e.stopPropagation();
            onVirtualInput({ jump: false });
          }}
          onPointerCancel={() => onVirtualInput({ jump: false })}
          className="absolute bottom-2 left-0 w-12 h-12 rounded-full bg-zinc-950/80 active:bg-white active:text-zinc-950 border-2 border-white/20 flex items-center justify-center text-[11px] font-display font-bold text-white shadow-lg"
        >
          JUMP
        </button>

        <button
          type="button"
          aria-label="Attack or Shoot"
          onPointerDown={(e) => {
            e.stopPropagation();
            e.currentTarget.setPointerCapture(e.pointerId);
            onVirtualInput({ firing: true });
          }}
          onPointerUp={(e) => {
            e.stopPropagation();
            onVirtualInput({ firing: false });
          }}
          onPointerCancel={() => onVirtualInput({ firing: false })}
          className="absolute bottom-0 right-0 w-[68px] h-[68px] rounded-full bg-rose-600/90 active:bg-rose-500 border-2 border-rose-300/60 flex flex-col items-center justify-center text-white shadow-xl"
        >
          {weapon === 'fists' ? <Hand className="w-6 h-6" /> : <Crosshair className="w-6 h-6" />}
          <span className="text-[10px] font-display font-bold mt-0.5">
            {weapon === 'fists' ? 'HIT' : 'FIRE'}
          </span>
        </button>
      </div>
    </div>
  );
}
