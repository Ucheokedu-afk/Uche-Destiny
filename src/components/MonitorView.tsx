import React, { useEffect, useRef } from 'react';
import { Maximize2, RefreshCw, Smartphone, Video, WifiOff } from 'lucide-react';
import type { CameraSlot } from '../types/studio';
import { STUDIO_ASSETS } from '../utils/studioStorage';
import { drawSmpteColorBars } from '../utils/testPattern';

interface MonitorViewProps {
  slot: CameraSlot;
  stream: MediaStream | null;
  isProgram: boolean;
  isPreview: boolean;
  badgeLabel?: string;
  compact?: boolean;
  onSelectPreview?: () => void;
  onFullscreen?: () => void;
  onQuickStartBuiltin?: () => void;
  onQuickPairRemote?: () => void;
  onBindVideoEl?: (slot: number, el: HTMLVideoElement | null) => void;
  onBindImageEl?: (slot: number, el: HTMLImageElement | null) => void;
}

export const MonitorView: React.FC<MonitorViewProps> = ({
  slot,
  stream,
  isProgram,
  isPreview,
  badgeLabel,
  compact = false,
  onSelectPreview,
  onFullscreen,
  onQuickStartBuiltin,
  onQuickPairRemote,
  onBindVideoEl,
  onBindImageEl,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const patternCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const el = videoRef.current;
    if (onBindVideoEl) {
      onBindVideoEl(slot.slot, el);
    }
    return () => {
      if (onBindVideoEl) onBindVideoEl(slot.slot, null);
    };
  }, [slot.slot, onBindVideoEl]);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    if (slot.sourceType === 'media' && slot.mediaUrl) {
      if (el.srcObject) el.srcObject = null;
      if (el.src !== slot.mediaUrl) {
        el.src = slot.mediaUrl;
        el.loop = true;
        el.playsInline = true;
        el.muted = true;
        void el.play().catch(() => {});
      }
      return;
    }

    if (stream && (slot.sourceType === 'builtin' || slot.sourceType === 'remote')) {
      if (el.src) el.removeAttribute('src');
      if (el.srcObject !== stream) {
        el.srcObject = stream;
        void el.play().catch(() => {});
      }
    } else {
      el.srcObject = null;
    }
  }, [stream, slot.sourceType, slot.mediaUrl]);

  // Animate preview canvas when source is SMPTE test pattern
  useEffect(() => {
    if (slot.sourceType !== 'pattern') return;
    let rafId = 0;
    const start = performance.now();
    const render = (now: number) => {
      const c = patternCanvasRef.current;
      if (c) {
        const ctx = c.getContext('2d');
        if (ctx) {
          drawSmpteColorBars(ctx, c.width, c.height, `CAM ${slot.slot}`, (now - start) / 1000);
        }
      }
      rafId = window.requestAnimationFrame(render);
    };
    rafId = window.requestAnimationFrame(render);
    return () => window.cancelAnimationFrame(rafId);
  }, [slot.sourceType, slot.slot]);

  const borderClass = isProgram
    ? 'ring-2 ring-red-600'
    : isPreview
      ? 'ring-2 ring-emerald-500'
      : 'ring-1 ring-white/10 hover:ring-white/25';

  const hasVideoFeed =
    (slot.sourceType === 'builtin' || slot.sourceType === 'remote') && Boolean(stream);
  const hasMediaFeed = slot.sourceType === 'media' && Boolean(slot.mediaUrl);
  const isImageFeed = slot.sourceType === 'image' && Boolean(slot.mediaUrl);
  const isPattern = slot.sourceType === 'pattern';
  const isEmpty = !hasVideoFeed && !hasMediaFeed && !isImageFeed && !isPattern;
  const zoom = Math.min(4, Math.max(1, slot.zoom ?? 1));
  const mediaTransform = `${slot.mirror ? 'scaleX(-1) ' : ''}scale(${zoom})`;
  const imageTransform = zoom > 1.001 ? `scale(${zoom})` : undefined;

  return (
    <div
      onClick={onSelectPreview}
      role={onSelectPreview ? 'button' : undefined}
      tabIndex={onSelectPreview ? 0 : undefined}
      onKeyDown={
        onSelectPreview
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onSelectPreview();
              }
            }
          : undefined
      }
      className={`group relative aspect-video w-full overflow-hidden rounded-md bg-black transition-all duration-150 ${borderClass} ${
        onSelectPreview ? 'cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500' : ''
      }`}
    >
      {/* Hidden or visible <video> element used both for monitoring and canvas compositor capture */}
      <video
        ref={videoRef}
        playsInline
        muted
        autoPlay
        style={{ transform: mediaTransform, transformOrigin: 'center center' }}
        className={`absolute inset-0 h-full w-full object-cover transition-transform duration-100 ${
          hasVideoFeed || hasMediaFeed ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      />

      {isImageFeed && (
        <img
          ref={(el) => onBindImageEl?.(slot.slot, el)}
          src={slot.mediaUrl}
          alt={slot.name}
          referrerPolicy="no-referrer"
          style={imageTransform ? { transform: imageTransform, transformOrigin: 'center center' } : undefined}
          className="absolute inset-0 h-full w-full object-cover transition-transform duration-100"
        />
      )}

      {isPattern && (
        <canvas
          ref={patternCanvasRef}
          width={640}
          height={360}
          style={imageTransform ? { transform: imageTransform, transformOrigin: 'center center' } : undefined}
          className="absolute inset-0 h-full w-full object-cover transition-transform duration-100"
        />
      )}

      {isEmpty && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#0f1217]">
          <img
            src={STUDIO_ASSETS.standbySlate}
            alt=""
            referrerPolicy="no-referrer"
            className="absolute inset-0 h-full w-full object-cover opacity-50"
          />
          <div className="relative z-10 flex flex-col items-center gap-1.5 px-2 text-center">
            <span className="font-mono-tabular text-[11px] font-medium text-zinc-400">
              {slot.reconnecting ? (
                <span className="inline-flex items-center gap-1 text-amber-400">
                  <RefreshCw className="h-3 w-3 animate-spin" /> Reconnecting
                </span>
              ) : (
                <span className="inline-flex items-center gap-1">
                  <WifiOff className="h-3 w-3 text-zinc-500" /> Standby
                </span>
              )}
            </span>
            {!compact && (onQuickStartBuiltin || onQuickPairRemote) && (
              <div className="mt-1 flex flex-wrap items-center justify-center gap-1.5">
                {onQuickStartBuiltin && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onQuickStartBuiltin();
                    }}
                    className="inline-flex items-center gap-1 rounded bg-white/10 px-2 py-1 text-[11px] font-medium text-zinc-100 hover:bg-white/20 transition-colors"
                  >
                    <Video className="h-3 w-3" /> Camera
                  </button>
                )}
                {onQuickPairRemote && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onQuickPairRemote();
                    }}
                    className="inline-flex items-center gap-1 rounded bg-white/10 px-2 py-1 text-[11px] font-medium text-zinc-100 hover:bg-white/20 transition-colors"
                  >
                    <Smartphone className="h-3 w-3" /> Pair Phone
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Measured contrast scrim top & bottom */}
      <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between bg-gradient-to-b from-black/80 via-black/35 to-transparent px-2 py-1.5">
        <div className="flex items-center gap-1.5 min-w-0">
          {isProgram ? (
            <span className="shrink-0 rounded-sm bg-red-600 px-1.5 py-0.5 font-mono-tabular text-[10px] font-semibold tracking-wider text-white">
              PGM
            </span>
          ) : isPreview ? (
            <span className="shrink-0 rounded-sm bg-emerald-600 px-1.5 py-0.5 font-mono-tabular text-[10px] font-semibold tracking-wider text-white">
              PVW
            </span>
          ) : badgeLabel ? (
            <span className="shrink-0 rounded-sm bg-zinc-900/90 px-1.5 py-0.5 font-mono-tabular text-[10px] font-medium text-zinc-300">
              {badgeLabel}
            </span>
          ) : null}
          <span className="truncate text-[11px] font-medium text-zinc-100">
            CAM {slot.slot} · {slot.name}
          </span>
        </div>
        {onFullscreen && (
          <button
            type="button"
            aria-label={`Fullscreen camera ${slot.slot}`}
            onClick={(e) => {
              e.stopPropagation();
              onFullscreen();
            }}
            className="pointer-events-auto shrink-0 rounded bg-black/50 p-1 text-zinc-300 opacity-90 hover:bg-black/80 hover:text-white transition-colors"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {/* Quiet unboxed metadata footer */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-black/75 to-transparent px-2 py-1 text-[10px] font-mono-tabular text-zinc-300">
        <span className="truncate">
          {slot.sourceType === 'builtin'
            ? 'Built-in'
            : slot.sourceType === 'remote'
              ? 'Wireless Phone'
              : slot.sourceType === 'media'
                ? 'Video File'
                : slot.sourceType === 'image'
                  ? 'Still Image'
                  : slot.sourceType === 'pattern'
                    ? 'Color Bars'
                    : 'No Input'}
        </span>
        <span className="flex shrink-0 items-center gap-1.5 text-zinc-400">
          {zoom > 1.01 && (
            <span className="rounded-sm bg-emerald-600/85 px-1 py-0.2 font-semibold text-white">
              {zoom.toFixed(zoom % 1 === 0 ? 1 : 2).replace(/0$/, '')}x
            </span>
          )}
          {slot.resolution ? slot.resolution : ''}
          {slot.resolution && slot.bitrateKbps ? ' · ' : ''}
          {slot.bitrateKbps ? `${slot.bitrateKbps} kbps` : ''}
        </span>
      </div>
    </div>
  );
};
