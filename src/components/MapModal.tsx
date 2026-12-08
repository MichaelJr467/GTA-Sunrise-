import { useEffect, useRef } from 'react';
import { MapPin, Navigation, Pause, X } from 'lucide-react';
import { ROAD_COORDS } from '../game/city';
import { HudSnapshot, MinimapSnapshot } from '../game/types';

interface MapModalProps {
  hud: HudSnapshot;
  minimap: MinimapSnapshot;
  isRotated: boolean;
  onClose: () => void;
  onOpenPause: () => void;
  onSetWaypoint: (x: number, z: number) => void;
  onClearWaypoint: () => void;
}

const WORLD_MIN_X = -205;
const WORLD_MAX_X = 285;
const WORLD_MIN_Z = -195;
const WORLD_MAX_Z = 195;
const WORLD_W = WORLD_MAX_X - WORLD_MIN_X;
const WORLD_H = WORLD_MAX_Z - WORLD_MIN_Z;

const CANVAS_W = 760;
const CANVAS_H = Math.round((CANVAS_W * WORLD_H) / WORLD_W);

export function MapModal({
  hud,
  minimap,
  isRotated,
  onClose,
  onOpenPause,
  onSetWaypoint,
  onClearWaypoint,
}: MapModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const toX = (wx: number) => ((wx - WORLD_MIN_X) / WORLD_W) * CANVAS_W;
    const toY = (wz: number) => ((wz - WORLD_MIN_Z) / WORLD_H) * CANVAS_H;

    // 1. Base City Ground
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    // City grid asphalt area
    ctx.fillStyle = '#182030';
    ctx.fillRect(toX(-180), toY(-180), (355 / WORLD_W) * CANVAS_W, (360 / WORLD_H) * CANVAS_H);

    // Golden Beach & Ocean East Coast
    ctx.fillStyle = '#92784a';
    ctx.fillRect(toX(174), 0, (21 / WORLD_W) * CANVAS_W, CANVAS_H);
    ctx.fillStyle = '#075985';
    ctx.fillRect(toX(195), 0, CANVAS_W - toX(195), CANVAS_H);

    // Ocean Pier & Ferris Wheel landmark
    ctx.fillStyle = '#785a3a';
    ctx.fillRect(toX(195), toY(-38), (68 / WORLD_W) * CANVAS_W, (16 / WORLD_H) * CANVAS_H);
    ctx.strokeStyle = '#f472b6';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(toX(256), toY(-30), 7, 0, Math.PI * 2);
    ctx.stroke();

    // Sunset Plaza Park & Leo's Villa lawn
    ctx.fillStyle = '#14532d';
    ctx.fillRect(toX(-20), toY(-20), (40 / WORLD_W) * CANVAS_W, (40 / WORLD_H) * CANVAS_H);
    ctx.fillRect(toX(39), toY(39), (42 / WORLD_W) * CANVAS_W, (42 / WORLD_H) * CANVAS_H);

    // Major Road Grid
    ctx.fillStyle = '#334155';
    const roadW = (14 / WORLD_W) * CANVAS_W;
    const roadH = (14 / WORLD_H) * CANVAS_H;
    for (const r of ROAD_COORDS) {
      ctx.fillRect(toX(r) - roadW / 2, toY(-180), roadW, (360 / WORLD_H) * CANVAS_H);
      ctx.fillRect(toX(-180), toY(r) - roadH / 2, (355 / WORLD_W) * CANVAS_W, roadH);
    }

    // Center dashed lane accents
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.25)';
    ctx.lineWidth = 1;
    ctx.setLineDash([5, 6]);
    for (const r of ROAD_COORDS) {
      ctx.beginPath();
      ctx.moveTo(toX(r), toY(-178));
      ctx.lineTo(toX(r), toY(178));
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(toX(-178), toY(r));
      ctx.lineTo(toX(174), toY(r));
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // District watermarks
    ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('DOWNTOWN', toX(-95), toY(-115));
    ctx.fillText('HARBOR DOCKS', toX(-95), toY(120));
    ctx.fillText('SUNSET PLAZA', toX(0), toY(0) + 4);
    ctx.fillText('OCEAN DRIVE', toX(120), toY(-60));
    ctx.fillText('OCEAN BEACH', toX(236), toY(60));

    // Entities (traffic, pickups, street contracts, police, bosses, safehouse)
    for (const ent of minimap.entities) {
      const ex = toX(ent.x);
      const ey = toY(ent.z);

      if (ent.kind === 'traffic') {
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(ex - 2, ey - 2, 4, 4);
      } else if (ent.kind === 'pickup') {
        ctx.fillStyle = '#22c55e';
        ctx.beginPath();
        ctx.arc(ex, ey, 3.2, 0, Math.PI * 2);
        ctx.fill();
      } else if (ent.kind === 'mission') {
        ctx.fillStyle = '#06b6d4';
        ctx.beginPath();
        ctx.arc(ex, ey, 5.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#09090b';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      } else if (ent.kind === 'police') {
        ctx.fillStyle = minimap.wantedLevel > 0 ? '#ef4444' : '#3b82f6';
        ctx.beginPath();
        ctx.arc(ex, ey, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1;
        ctx.stroke();
      } else if (ent.kind === 'home') {
        ctx.fillStyle = '#10b981';
        ctx.fillRect(ex - 8, ey - 8, 16, 16);
        ctx.strokeStyle = '#09090b';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(ex - 8, ey - 8, 16, 16);
        ctx.fillStyle = '#09090b';
        ctx.font = 'bold 11px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('H', ex, ey + 0.5);
      } else if (ent.kind === 'boss') {
        ctx.fillStyle = '#facc15';
        ctx.beginPath();
        ctx.arc(ex, ey, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#09090b';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.fillStyle = '#09090b';
        ctx.font = 'bold 10px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('B', ex, ey + 0.5);
      }
    }

    const px = toX(minimap.playerX);
    const py = toY(minimap.playerZ);

    // Custom GPS Waypoint guide line & cyan pin
    if (minimap.waypointX !== null && minimap.waypointZ !== null) {
      const wx = toX(minimap.waypointX);
      const wy = toY(minimap.waypointZ);

      ctx.strokeStyle = 'rgba(34, 211, 238, 0.75)';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(wx, wy);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = '#22d3ee';
      ctx.beginPath();
      ctx.moveTo(wx, wy - 9);
      ctx.lineTo(wx + 7, wy);
      ctx.lineTo(wx, wy + 9);
      ctx.lineTo(wx - 7, wy);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#09090b';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    // Active Mission Objective target
    if (minimap.targetX !== null && minimap.targetZ !== null) {
      const tx = toX(minimap.targetX);
      const ty = toY(minimap.targetZ);
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(tx, ty, 11, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(tx, ty, 5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Player heading chevron
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(-minimap.playerHeading + Math.PI);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(0, -10);
    ctx.lineTo(7, 7);
    ctx.lineTo(0, 3);
    ctx.lineTo(-7, 7);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#09090b';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
  }, [minimap]);

  const handleMapClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const w = canvas.clientWidth || rect.width;
    const h = canvas.clientHeight || rect.height;

    const lx = isRotated ? e.clientY - rect.top : e.clientX - rect.left;
    const ly = isRotated ? rect.right - e.clientX : e.clientY - rect.top;

    const u = Math.max(0, Math.min(1, lx / Math.max(1, w)));
    const v = Math.max(0, Math.min(1, ly / Math.max(1, h)));

    const worldX = WORLD_MIN_X + u * WORLD_W;
    const worldZ = WORLD_MIN_Z + v * WORLD_H;
    onSetWaypoint(worldX, worldZ);
  };

  return (
    <div
      className="absolute inset-0 z-30 flex items-center justify-center p-2 sm:p-5 bg-zinc-950/92"
      onTouchStart={(e) => e.stopPropagation()}
    >
      <div className="w-full max-w-4xl h-full max-h-[94%] bg-zinc-950 border border-white/15 rounded-2xl p-3 sm:p-5 flex flex-col gap-2.5 sm:gap-3 shadow-2xl">
        {/* Header Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2.5">
          <div>
            <h2 className="font-display text-lg sm:text-2xl font-bold text-white flex items-center gap-2">
              <Navigation className="w-5 h-5 text-cyan-400" />
              <span>Sunset Bay Tactical Map</span>
            </h2>
            <p className="text-[11px] sm:text-xs text-zinc-400">
              {hud.district} · Tap anywhere on the map to place a cyan GPS Waypoint
            </p>
          </div>

          <div className="flex items-center gap-2">
            {hud.waypointX !== null && (
              <button
                type="button"
                onClick={onClearWaypoint}
                className="min-h-[44px] px-3 py-2 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/50 text-cyan-200 text-xs font-semibold flex items-center gap-1.5"
              >
                <MapPin className="w-4 h-4" />
                <span>Clear GPS</span>
              </button>
            )}
            <button
              type="button"
              onClick={onOpenPause}
              className="min-h-[44px] px-3.5 py-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-white/15 text-white text-xs font-semibold flex items-center gap-1.5"
            >
              <Pause className="w-4 h-4" />
              <span>Pause</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-zinc-950 font-display font-bold text-xs sm:text-sm flex items-center gap-1.5"
            >
              <X className="w-4 h-4" />
              <span>Back to Game</span>
            </button>
          </div>
        </div>

        {/* Interactive Map Canvas */}
        <div className="relative flex-1 min-h-0 flex items-center justify-center bg-zinc-900/80 border border-white/10 rounded-xl overflow-hidden p-1.5">
          <canvas
            ref={canvasRef}
            width={CANVAS_W}
            height={CANVAS_H}
            onClick={handleMapClick}
            className="max-w-full max-h-full w-auto h-auto rounded-lg cursor-crosshair shadow-inner"
            style={{ aspectRatio: `${CANVAS_W} / ${CANVAS_H}` }}
          />
        </div>

        {/* Legend Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-300 pt-0.5">
          <div className="flex flex-wrap items-center gap-3 sm:gap-4">
            <span className="flex items-center gap-1.5">
              <span className="w-3.5 h-3.5 rounded-sm bg-emerald-500 text-zinc-950 font-bold text-[9px] flex items-center justify-center">
                H
              </span>
              <span>Leo&apos;s Villa</span>
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-3.5 h-3.5 rounded-full bg-amber-400 text-zinc-950 font-bold text-[9px] flex items-center justify-center">
                B
              </span>
              <span>Story Boss</span>
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-cyan-500" />
              <span>Contract</span>
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-red-500" />
              <span>Police</span>
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rotate-45 bg-cyan-300" />
              <span>GPS Waypoint</span>
            </span>
          </div>
          <span className="hidden sm:inline font-mono-num text-zinc-400">
            Tab / G to toggle map
          </span>
        </div>
      </div>
    </div>
  );
}
