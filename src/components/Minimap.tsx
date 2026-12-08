import { useEffect, useRef } from 'react';
import { ROAD_COORDS } from '../game/city';
import { MinimapSnapshot } from '../game/types';

interface MinimapProps {
  snapshot: MinimapSnapshot;
  size?: number;
  compact?: boolean;
  onClick?: () => void;
}

export function Minimap({ snapshot, size = 148, compact = false, onClick }: MinimapProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const half = size / 2;
    const scale = compact ? 0.44 : 0.56;

    ctx.clearRect(0, 0, size, size);

    ctx.save();
    ctx.beginPath();
    ctx.arc(half, half, half - 2, 0, Math.PI * 2);
    ctx.clip();

    ctx.fillStyle = '#11161f';
    ctx.fillRect(0, 0, size, size);

    const toMapX = (wx: number) => half + (wx - snapshot.playerX) * scale;
    const toMapY = (wz: number) => half + (wz - snapshot.playerZ) * scale;

    const oceanX = toMapX(195);
    if (oceanX < size) {
      ctx.fillStyle = '#0c4a6e';
      ctx.fillRect(Math.max(0, oceanX), 0, size - Math.max(0, oceanX), size);
    }

    const beachX = toMapX(174);
    if (beachX < size) {
      ctx.fillStyle = '#78623d';
      ctx.fillRect(beachX, 0, 21 * scale, size);
    }

    ctx.fillStyle = '#1c3d28';
    ctx.fillRect(toMapX(-20), toMapY(-20), 40 * scale, 40 * scale);

    // Safehouse Villa block lawn highlight
    ctx.fillStyle = '#14532d';
    ctx.fillRect(toMapX(39), toMapY(39), 42 * scale, 42 * scale);

    ctx.fillStyle = '#2d3545';
    const roadPx = 14 * scale;
    for (const r of ROAD_COORDS) {
      const rx = toMapX(r) - roadPx / 2;
      const rz = toMapY(r) - roadPx / 2;
      ctx.fillRect(rx, 0, roadPx, size);
      ctx.fillRect(0, rz, size, roadPx);
    }

    for (const ent of snapshot.entities) {
      const ex = toMapX(ent.x);
      const ey = toMapY(ent.z);
      if (ex < -10 || ex > size + 10 || ey < -10 || ey > size + 10) continue;

      if (ent.kind === 'police') {
        ctx.fillStyle = snapshot.wantedLevel > 0 ? '#ef4444' : '#3b82f6';
        ctx.beginPath();
        ctx.arc(ex, ey, compact ? 2.6 : 3.2, 0, Math.PI * 2);
        ctx.fill();
      } else if (ent.kind === 'traffic') {
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(ex - 1.5, ey - 1.5, 3, 3);
      } else if (ent.kind === 'pickup') {
        ctx.fillStyle = '#22c55e';
        ctx.beginPath();
        ctx.arc(ex, ey, 2.2, 0, Math.PI * 2);
        ctx.fill();
      } else if (ent.kind === 'mission') {
        ctx.fillStyle = '#06b6d4';
        ctx.beginPath();
        ctx.arc(ex, ey, compact ? 3 : 3.6, 0, Math.PI * 2);
        ctx.fill();
      } else if (ent.kind === 'home') {
        // Safehouse H badge
        const r = compact ? 5 : 6;
        ctx.fillStyle = '#10b981';
        ctx.fillRect(ex - r, ey - r, r * 2, r * 2);
        ctx.strokeStyle = '#09090b';
        ctx.lineWidth = 1;
        ctx.strokeRect(ex - r, ey - r, r * 2, r * 2);
        ctx.fillStyle = '#09090b';
        ctx.font = `bold ${compact ? 7 : 8}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('H', ex, ey + 0.5);
      } else if (ent.kind === 'boss') {
        // Story Mission Boss B badge
        const r = compact ? 5 : 6;
        ctx.fillStyle = '#facc15';
        ctx.beginPath();
        ctx.arc(ex, ey, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#09090b';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = '#09090b';
        ctx.font = `bold ${compact ? 7 : 8}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('B', ex, ey + 0.5);
      }
    }

    // Custom GPS Waypoint pinned to radar rim if distant
    if (snapshot.waypointX !== null && snapshot.waypointZ !== null) {
      let wx = toMapX(snapshot.waypointX);
      let wy = toMapY(snapshot.waypointZ);
      const dx = wx - half;
      const dy = wy - half;
      const d = Math.hypot(dx, dy);
      if (d > half - 8) {
        wx = half + (dx / d) * (half - 8);
        wy = half + (dy / d) * (half - 8);
      }
      ctx.fillStyle = '#22d3ee';
      ctx.beginPath();
      const r = compact ? 4 : 5;
      ctx.moveTo(wx, wy - r);
      ctx.lineTo(wx + r, wy);
      ctx.lineTo(wx, wy + r);
      ctx.lineTo(wx - r, wy);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#09090b';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    if (snapshot.targetX !== null && snapshot.targetZ !== null) {
      let tx = toMapX(snapshot.targetX);
      let ty = toMapY(snapshot.targetZ);
      const dx = tx - half;
      const dy = ty - half;
      const d = Math.hypot(dx, dy);
      if (d > half - 8) {
        tx = half + (dx / d) * (half - 8);
        ty = half + (dy / d) * (half - 8);
      }
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(tx, ty, compact ? 3.8 : 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#09090b';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    ctx.save();
    ctx.translate(half, half);
    ctx.rotate(-snapshot.playerHeading + Math.PI);
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.moveTo(0, compact ? -5.5 : -7);
    ctx.lineTo(compact ? 4 : 5, compact ? 4 : 5);
    ctx.lineTo(0, 2);
    ctx.lineTo(compact ? -4 : -5, compact ? 4 : 5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.restore();

    ctx.strokeStyle = snapshot.wantedLevel > 0 ? 'rgba(239, 68, 68, 0.9)' : 'rgba(255, 255, 255, 0.28)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(half, half, half - 2, 0, Math.PI * 2);
    ctx.stroke();
  }, [snapshot, size, compact]);

  return (
    <button
      type="button"
      onClick={onClick}
      onTouchStart={(e) => e.stopPropagation()}
      aria-label="Open Full City Map"
      className="pointer-events-auto relative rounded-full bg-zinc-950/90 shadow-lg shrink-0 cursor-pointer hover:ring-2 hover:ring-cyan-400/70 transition-all"
      style={{ width: size, height: size }}
    >
      <canvas ref={canvasRef} width={size} height={size} className="block w-full h-full rounded-full" />
      <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 bg-zinc-950 border border-white/25 rounded px-1.5 py-0.5 text-[8px] font-display font-bold tracking-wider text-cyan-300">
        MAP
      </span>
    </button>
  );
}
