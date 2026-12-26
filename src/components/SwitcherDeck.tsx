import React, { useRef } from 'react';
import { ArrowLeftRight, ImagePlus, Scissors, Upload } from 'lucide-react';
import type { PhotoOverlaySlot, TransitionStyle } from '../types/studio';

interface SwitcherDeckProps {
  transitionStyle: TransitionStyle;
  transitionDurationMs: number;
  tbarValue: number; // 0..1
  isTransitioning: boolean;
  photoOverlays: PhotoOverlaySlot[];
  onTogglePhotoOverlay: (id: number) => void;
  onUploadPhotoOverlay: (id: number, file: File) => void;
  onOpenGraphics?: () => void;
  onCut: () => void;
  onAutoTransition: () => void;
  onSetTransitionStyle: (style: TransitionStyle) => void;
  onSetTransitionDuration: (ms: number) => void;
  onTbarChange: (value: number) => void;
  onTbarRelease: () => void;
}

const TRANSITION_OPTIONS: Array<{ id: TransitionStyle; label: string }> = [
  { id: 'mix', label: 'Mix' },
  { id: 'wipe', label: 'Wipe' },
  { id: 'dip', label: 'Dip' },
  { id: 'cut', label: 'Cut' },
];

export const SwitcherDeck: React.FC<SwitcherDeckProps> = ({
  transitionStyle,
  transitionDurationMs,
  tbarValue,
  isTransitioning,
  photoOverlays,
  onTogglePhotoOverlay,
  onUploadPhotoOverlay,
  onOpenGraphics,
  onCut,
  onAutoTransition,
  onSetTransitionStyle,
  onSetTransitionDuration,
  onTbarChange,
  onTbarRelease,
}) => {
  const fileInputRefs = useRef<Record<number, HTMLInputElement | null>>({});

  return (
    <div className="rounded-lg border border-white/[0.08] bg-[#12151b] p-2 lg:p-2.5">
      <div className="flex flex-col gap-2 md:flex-row md:items-stretch md:gap-3">
        {/* 4 Photo Overlay Spaces */}
        <div className="flex flex-1 flex-col justify-center gap-1 min-w-0">
          <div className="flex items-center justify-between px-0.5">
            <span className="font-mono-tabular text-[9px] font-semibold tracking-wide text-amber-400">
              PHOTO OVERLAYS (1–4)
            </span>
            {onOpenGraphics && (
              <button
                type="button"
                onClick={onOpenGraphics}
                className="text-[9px] font-medium text-zinc-400 hover:text-white transition-colors"
              >
                Edit
              </button>
            )}
          </div>
          <div className="grid grid-cols-4 gap-1.5">
            {photoOverlays.slice(0, 4).map((photo) => {
              const hasImage = Boolean(photo.imageUrl);
              return (
                <div key={photo.id} className="relative min-w-0">
                  <input
                    ref={(el) => {
                      fileInputRefs.current[photo.id] = el;
                    }}
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) onUploadPhotoOverlay(photo.id, file);
                      e.target.value = '';
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!hasImage) {
                        fileInputRefs.current[photo.id]?.click();
                      } else {
                        onTogglePhotoOverlay(photo.id);
                      }
                    }}
                    title={
                      hasImage
                        ? `${photo.label} (${photo.visible ? 'On Air — tap to hide' : 'Tap to show on air'})`
                        : `Upload photo to slot ${photo.id}`
                    }
                    className={`group relative flex min-h-[42px] w-full flex-col justify-between overflow-hidden rounded border px-1.5 py-1 text-left transition-all active:scale-[0.98] md:min-h-[50px] ${
                      photo.visible && hasImage
                        ? 'border-amber-500 ring-1 ring-amber-500 bg-amber-950/30 text-white'
                        : hasImage
                          ? 'border-white/20 bg-[#181c24] text-zinc-100 hover:border-amber-500/60'
                          : 'border-dashed border-white/15 bg-[#181c24]/70 text-zinc-400 hover:border-white/35 hover:text-zinc-200'
                    }`}
                  >
                    {hasImage && (
                      <>
                        <img
                          src={photo.imageUrl}
                          alt={photo.label}
                          referrerPolicy="no-referrer"
                          className="absolute inset-0 h-full w-full object-cover opacity-55 transition-opacity group-hover:opacity-70"
                        />
                        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/85 via-black/40 to-black/65" />
                      </>
                    )}

                    <div className="relative z-10 flex w-full items-center justify-between gap-1">
                      <span className="font-mono-tabular text-[11px] font-semibold whitespace-nowrap">
                        P{photo.id}
                      </span>
                      {hasImage ? (
                        <span
                          className={`font-mono-tabular text-[10px] font-bold ${
                            photo.visible ? 'text-amber-300' : 'text-zinc-300'
                          }`}
                        >
                          {photo.visible ? 'ON' : 'OFF'}
                        </span>
                      ) : (
                        <ImagePlus className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
                      )}
                    </div>

                    <div className="relative z-10 truncate text-[10px] font-medium">
                      {hasImage ? photo.label : 'Add Photo'}
                    </div>
                  </button>

                  {hasImage && (
                    <button
                      type="button"
                      aria-label={`Replace photo ${photo.id}`}
                      title="Replace photo"
                      onClick={(e) => {
                        e.stopPropagation();
                        fileInputRefs.current[photo.id]?.click();
                      }}
                      className="absolute bottom-1 right-1 z-20 rounded bg-black/75 p-1 text-zinc-300 hover:bg-black hover:text-white transition-colors"
                    >
                      <Upload className="h-2.5 w-2.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Hairline Divider */}
        <div className="hidden w-px self-stretch bg-white/[0.08] md:block" />

        {/* Transition Engine & T-Bar */}
        <div className="flex flex-col justify-center gap-1.5 md:w-[248px] md:shrink-0 lg:w-[264px]">
          <div className="flex items-center justify-between gap-1.5">
            <div className="flex items-center gap-0.5 rounded bg-[#0b0d10] p-0.5 border border-white/[0.06]">
              {TRANSITION_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onSetTransitionStyle(opt.id)}
                  className={`rounded px-1.5 py-0.5 text-[10px] font-medium whitespace-nowrap transition-colors ${
                    transitionStyle === opt.id
                      ? 'bg-[#20252f] text-white'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <select
              aria-label="Transition duration"
              value={transitionDurationMs}
              onChange={(e) => onSetTransitionDuration(Number(e.target.value))}
              className="rounded border border-white/10 bg-[#181c24] px-1.5 py-0.5 font-mono-tabular text-[10px] text-zinc-200 outline-none focus:border-amber-500"
            >
              <option value={300}>0.3s</option>
              <option value={600}>0.6s</option>
              <option value={1000}>1.0s</option>
              <option value={1500}>1.5s</option>
              <option value={2000}>2.0s</option>
            </select>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={onCut}
              className="flex min-h-[30px] items-center justify-center gap-1 rounded border border-white/15 bg-[#20252f] px-2 py-1 text-xs font-semibold tracking-wide text-white hover:bg-[#2a303d] active:scale-[0.98] transition-all"
            >
              <Scissors className="h-3 w-3 text-red-400" />
              CUT
            </button>
            <button
              type="button"
              onClick={onAutoTransition}
              disabled={isTransitioning}
              className={`flex min-h-[30px] items-center justify-center gap-1 rounded border px-2 py-1 text-xs font-semibold tracking-wide transition-all active:scale-[0.98] ${
                isTransitioning
                  ? 'border-amber-500 bg-amber-600 text-black'
                  : 'border-amber-500/50 bg-amber-600/20 text-amber-300 hover:bg-amber-600/30'
              }`}
            >
              <ArrowLeftRight className="h-3 w-3" />
              AUTO
            </button>
          </div>

          {/* Hardware T-Bar Fader */}
          <div className="flex items-center gap-1.5">
            <span className="font-mono-tabular text-[9px] text-zinc-400 whitespace-nowrap">
              T-BAR
            </span>
            <input
              type="range"
              aria-label="Manual transition T-Bar fader"
              min={0}
              max={1}
              step={0.01}
              value={tbarValue}
              onChange={(e) => onTbarChange(Number(e.target.value))}
              onMouseUp={onTbarRelease}
              onTouchEnd={onTbarRelease}
              className="tbar-slider flex-1"
            />
            <span className="w-7 text-right font-mono-tabular text-[9px] text-zinc-300">
              {Math.round(tbarValue * 100)}%
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
