import { ChevronRight, FastForward } from 'lucide-react';
import { CutsceneHudState } from '../game/types';

interface CutsceneOverlayProps {
  cutscene: CutsceneHudState;
  onAdvance: () => void;
  onSkip: () => void;
}

export function CutsceneOverlay({ cutscene, onAdvance, onSkip }: CutsceneOverlayProps) {
  const isBoss = cutscene.speakerKind === 'boss';
  const isLastLine = cutscene.lineIndex >= cutscene.totalLines - 1;

  return (
    <div
      className="absolute inset-0 z-30 flex flex-col justify-between pointer-events-auto select-none"
      onClick={onAdvance}
      onTouchStart={(e) => e.stopPropagation()}
    >
      {/* Top Cinema Letterbox Bar */}
      <div className="bg-black border-b border-white/15 px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
        <div>
          <div className="text-[10px] sm:text-xs font-semibold uppercase tracking-widest text-amber-400">
            Mission Cutscene
          </div>
          <div className="font-display text-sm sm:text-lg font-bold text-white">
            {cutscene.missionTitle}
          </div>
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onSkip();
          }}
          className="min-h-[44px] px-3.5 py-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-white/15 text-xs font-semibold text-zinc-200 flex items-center gap-1.5"
        >
          <FastForward className="w-3.5 h-3.5" />
          <span>Skip</span>
        </button>
      </div>

      {/* Clear 3D Center Stage where Boss & Leo are talking */}
      <div className="flex-1" />

      {/* Bottom Cinema Letterbox & Dialogue Subtitle Box */}
      <div className="bg-black border-t border-white/15 px-4 sm:px-8 py-4 sm:py-5">
        <div className="max-w-3xl mx-auto flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-1.5">
              <span
                className={`px-2 py-0.5 rounded text-[11px] font-display font-bold ${
                  isBoss ? 'bg-amber-500 text-zinc-950' : 'bg-cyan-500 text-zinc-950'
                }`}
              >
                {cutscene.speaker}
              </span>
              <span className="text-[11px] text-zinc-400">{cutscene.role}</span>
              <span className="text-[11px] font-mono-num text-zinc-500 ml-auto sm:ml-2">
                {cutscene.lineIndex + 1} / {cutscene.totalLines}
              </span>
            </div>

            <p className="text-sm sm:text-lg font-medium text-white leading-snug">
              "{cutscene.line}"
            </p>
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onAdvance();
            }}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 font-display font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 shrink-0"
          >
            <span>{isLastLine ? 'Continue' : 'Next'}</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
