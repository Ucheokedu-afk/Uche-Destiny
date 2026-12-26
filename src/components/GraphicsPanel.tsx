import React from 'react';
import { Eye, EyeOff, ImagePlus, Plus, Trash2, Upload } from 'lucide-react';
import type {
  CameraSlot,
  LogoConfig,
  LogoCorner,
  LowerThirdConfig,
  PhotoOverlayLayout,
  PhotoOverlaySlot,
  PipConfig,
  PipCorner,
  PipSize,
  TextOverlayConfig,
} from '../types/studio';
import { STUDIO_ASSETS } from '../utils/studioStorage';

interface GraphicsPanelProps {
  slots: CameraSlot[];
  photoOverlays: PhotoOverlaySlot[];
  onUploadPhotoOverlay: (id: number, file: File) => void;
  onUpdatePhotoOverlay: (id: number, patch: Partial<PhotoOverlaySlot>) => void;
  onClearPhotoOverlay: (id: number) => void;
  pip: PipConfig;
  onChangePip: (next: PipConfig) => void;
  lowerThird: LowerThirdConfig;
  onChangeLowerThird: (next: LowerThirdConfig) => void;
  logo: LogoConfig;
  onChangeLogo: (next: LogoConfig) => void;
  textOverlay: TextOverlayConfig;
  onChangeTextOverlay: (next: TextOverlayConfig) => void;
}

const ACCENT_COLORS = ['#D97706', '#DC2626', '#2563EB', '#16A34A', '#F4F4F5'];

export const GraphicsPanel: React.FC<GraphicsPanelProps> = ({
  slots,
  photoOverlays,
  onUploadPhotoOverlay,
  onUpdatePhotoOverlay,
  onClearPhotoOverlay,
  pip,
  onChangePip,
  lowerThird,
  onChangeLowerThird,
  logo,
  onChangeLogo,
  textOverlay,
  onChangeTextOverlay,
}) => {
  const handleLogoUpload = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onChangeLogo({ ...logo, imageUrl: reader.result, visible: true });
      }
    };
    reader.readAsDataURL(file);
  };

  const handleAddPreset = () => {
    if (!lowerThird.speakerName.trim()) return;
    onChangeLowerThird({
      ...lowerThird,
      presets: [
        ...lowerThird.presets,
        {
          id: `lt-${Date.now()}`,
          churchName: lowerThird.churchName,
          speakerName: lowerThird.speakerName,
          speakerRole: lowerThird.speakerRole,
        },
      ],
    });
  };

  return (
    <div className="space-y-5">
      {/* 4 Photo Overlays */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-sm font-semibold text-zinc-100">
            Photo Overlays (1–4)
          </h3>
          <span className="font-mono-tabular text-[10px] text-zinc-400">
            Synced to Switcher Bar
          </span>
        </div>

        <div className="space-y-2.5">
          {photoOverlays.map((po) => {
            const hasImage = Boolean(po.imageUrl);
            return (
              <div
                key={po.id}
                className="space-y-2 rounded-md border border-white/[0.08] bg-[#181c24] p-2.5"
              >
                <div className="flex items-center gap-2.5">
                  <label className="relative flex h-11 w-16 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded border border-white/10 bg-black hover:border-amber-500/60 transition-colors">
                    {hasImage ? (
                      <img
                        src={po.imageUrl}
                        alt={po.label}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <ImagePlus className="h-4 w-4 text-zinc-500" />
                    )}
                    <input
                      type="file"
                      accept="image/*"
                      className="sr-only"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) onUploadPhotoOverlay(po.id, file);
                        e.target.value = '';
                      }}
                    />
                  </label>

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono-tabular text-[10px] font-semibold text-zinc-400">
                        P{po.id}
                      </span>
                      <input
                        type="text"
                        aria-label={`Photo overlay ${po.id} label`}
                        value={po.label}
                        onChange={(e) =>
                          onUpdatePhotoOverlay(po.id, { label: e.target.value })
                        }
                        className="min-w-0 flex-1 rounded border border-white/10 bg-[#12151b] px-1.5 py-0.5 text-xs text-zinc-100 outline-none focus:border-amber-500"
                      />
                    </div>
                    <div className="flex items-center gap-1.5">
                      <select
                        aria-label={`Photo overlay ${po.id} layout`}
                        value={po.layout}
                        onChange={(e) =>
                          onUpdatePhotoOverlay(po.id, {
                            layout: e.target.value as PhotoOverlayLayout,
                          })
                        }
                        className="flex-1 rounded border border-white/10 bg-[#12151b] px-1.5 py-0.5 text-[11px] text-zinc-200 outline-none"
                      >
                        <option value="corner-tr">Top Right</option>
                        <option value="corner-tl">Top Left</option>
                        <option value="corner-br">Bottom Right</option>
                        <option value="corner-bl">Bottom Left</option>
                        <option value="center-card">Center Card</option>
                        <option value="full">Full Screen</option>
                      </select>

                      {hasImage && (
                        <button
                          type="button"
                          onClick={() => onClearPhotoOverlay(po.id)}
                          aria-label={`Remove photo ${po.id}`}
                          className="p-1 text-zinc-500 hover:text-red-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={!hasImage}
                    onClick={() =>
                      onUpdatePhotoOverlay(po.id, { visible: !po.visible })
                    }
                    className={`min-h-[34px] shrink-0 rounded px-2.5 py-1 text-[11px] font-semibold transition-colors disabled:opacity-35 ${
                      po.visible && hasImage
                        ? 'bg-amber-500 text-zinc-950'
                        : 'border border-white/15 bg-[#12151b] text-zinc-200 hover:bg-[#20252f]'
                    }`}
                  >
                    {po.visible && hasImage ? 'ON' : 'Show'}
                  </button>
                </div>

                {hasImage && (
                  <div className="grid grid-cols-2 gap-3 text-[10px] text-zinc-400">
                    {po.layout !== 'full' && (
                      <label className="space-y-1">
                        <div className="flex justify-between">
                          <span>Size</span>
                          <span className="font-mono-tabular">
                            {Math.round(po.scale * 100)}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0.2}
                          max={0.85}
                          step={0.05}
                          value={po.scale}
                          onChange={(e) =>
                            onUpdatePhotoOverlay(po.id, {
                              scale: Number(e.target.value),
                            })
                          }
                          className="studio-slider w-full"
                        />
                      </label>
                    )}
                    <label
                      className={`space-y-1 ${po.layout === 'full' ? 'col-span-2' : ''}`}
                    >
                      <div className="flex justify-between">
                        <span>Opacity</span>
                        <span className="font-mono-tabular">
                          {Math.round(po.opacity * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.2}
                        max={1}
                        step={0.05}
                        value={po.opacity}
                        onChange={(e) =>
                          onUpdatePhotoOverlay(po.id, {
                            opacity: Number(e.target.value),
                          })
                        }
                        className="studio-slider w-full"
                      />
                    </label>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <div className="h-px bg-white/[0.08]" />

      {/* Lower Thirds */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-sm font-semibold text-zinc-100">
            Lower Thirds
          </h3>
          <button
            type="button"
            onClick={() =>
              onChangeLowerThird({ ...lowerThird, visible: !lowerThird.visible })
            }
            className={`inline-flex min-h-[34px] items-center gap-1.5 rounded px-3 py-1 text-xs font-semibold transition-colors ${
              lowerThird.visible
                ? 'bg-red-600 text-white'
                : 'border border-white/15 bg-[#181c24] text-zinc-200 hover:bg-[#20252f]'
            }`}
          >
            {lowerThird.visible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
            {lowerThird.visible ? 'On Air' : 'Show'}
          </button>
        </div>

        <div className="space-y-2">
          <input
            type="text"
            placeholder="Church / Broadcast Name"
            value={lowerThird.churchName}
            onChange={(e) => onChangeLowerThird({ ...lowerThird, churchName: e.target.value })}
            className="w-full rounded border border-white/10 bg-[#181c24] px-2.5 py-2 text-xs text-zinc-100 outline-none focus:border-amber-500"
          />
          <input
            type="text"
            placeholder="Speaker Name"
            value={lowerThird.speakerName}
            onChange={(e) => onChangeLowerThird({ ...lowerThird, speakerName: e.target.value })}
            className="w-full rounded border border-white/10 bg-[#181c24] px-2.5 py-2 text-xs text-zinc-100 outline-none focus:border-amber-500"
          />
          <input
            type="text"
            placeholder="Title / Role"
            value={lowerThird.speakerRole}
            onChange={(e) => onChangeLowerThird({ ...lowerThird, speakerRole: e.target.value })}
            className="w-full rounded border border-white/10 bg-[#181c24] px-2.5 py-2 text-xs text-zinc-100 outline-none focus:border-amber-500"
          />
        </div>

        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            {ACCENT_COLORS.map((hex) => (
              <button
                key={hex}
                type="button"
                aria-label={`Set lower third accent color ${hex}`}
                onClick={() => onChangeLowerThird({ ...lowerThird, accentColor: hex })}
                style={{ backgroundColor: hex }}
                className={`h-6 w-6 rounded-sm transition-transform ${
                  lowerThird.accentColor === hex ? 'ring-2 ring-white ring-offset-2 ring-offset-[#12151b]' : ''
                }`}
              />
            ))}
          </div>

          <select
            aria-label="Lower third style"
            value={lowerThird.style}
            onChange={(e) =>
              onChangeLowerThird({
                ...lowerThird,
                style: e.target.value as 'broadcast-bar' | 'minimal-card',
              })
            }
            className="rounded border border-white/10 bg-[#181c24] px-2 py-1 text-[11px] text-zinc-200 outline-none"
          >
            <option value="broadcast-bar">Broadcast Bar</option>
            <option value="minimal-card">Minimal Card</option>
          </select>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px] text-zinc-400">
            <span>Saved Speaker Presets</span>
            <button
              type="button"
              onClick={handleAddPreset}
              className="inline-flex items-center gap-1 text-amber-400 hover:text-amber-300"
            >
              <Plus className="h-3 w-3" /> Save Current
            </button>
          </div>
          <div className="space-y-1">
            {lowerThird.presets.map((preset) => (
              <div
                key={preset.id}
                className="flex items-center justify-between rounded border border-white/[0.06] bg-[#181c24] px-2.5 py-1.5"
              >
                <button
                  type="button"
                  onClick={() =>
                    onChangeLowerThird({
                      ...lowerThird,
                      churchName: preset.churchName,
                      speakerName: preset.speakerName,
                      speakerRole: preset.speakerRole,
                      visible: true,
                    })
                  }
                  className="min-w-0 flex-1 text-left"
                >
                  <div className="truncate text-xs font-medium text-zinc-100">
                    {preset.speakerName}
                  </div>
                  <div className="truncate text-[10px] text-zinc-400">
                    {preset.churchName} · {preset.speakerRole}
                  </div>
                </button>
                <button
                  type="button"
                  aria-label={`Remove ${preset.speakerName}`}
                  onClick={() =>
                    onChangeLowerThird({
                      ...lowerThird,
                      presets: lowerThird.presets.filter((p) => p.id !== preset.id),
                    })
                  }
                  className="ml-2 p-1 text-zinc-500 hover:text-red-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      </section>

      <div className="h-px bg-white/[0.08]" />

      {/* Picture-in-Picture */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-sm font-semibold text-zinc-100">
            Picture-in-Picture
          </h3>
          <button
            type="button"
            onClick={() => onChangePip({ ...pip, enabled: !pip.enabled })}
            className={`inline-flex min-h-[34px] items-center gap-1.5 rounded px-3 py-1 text-xs font-semibold transition-colors ${
              pip.enabled
                ? 'bg-red-600 text-white'
                : 'border border-white/15 bg-[#181c24] text-zinc-200 hover:bg-[#20252f]'
            }`}
          >
            {pip.enabled ? 'On Air' : 'Enable'}
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <label className="text-[11px] text-zinc-400">
            Source
            <select
              value={pip.sourceSlot}
              onChange={(e) => onChangePip({ ...pip, sourceSlot: Number(e.target.value) })}
              className="mt-1 w-full rounded border border-white/10 bg-[#181c24] px-2 py-1.5 text-xs text-zinc-100 outline-none"
            >
              {slots.map((s) => (
                <option key={s.slot} value={s.slot}>
                  CAM {s.slot}
                </option>
              ))}
            </select>
          </label>
          <label className="text-[11px] text-zinc-400">
            Corner
            <select
              value={pip.corner}
              onChange={(e) => onChangePip({ ...pip, corner: e.target.value as PipCorner })}
              className="mt-1 w-full rounded border border-white/10 bg-[#181c24] px-2 py-1.5 text-xs text-zinc-100 outline-none"
            >
              <option value="bottom-right">Bottom Right</option>
              <option value="bottom-left">Bottom Left</option>
              <option value="top-right">Top Right</option>
              <option value="top-left">Top Left</option>
            </select>
          </label>
          <label className="text-[11px] text-zinc-400">
            Size
            <select
              value={pip.size}
              onChange={(e) => onChangePip({ ...pip, size: e.target.value as PipSize })}
              className="mt-1 w-full rounded border border-white/10 bg-[#181c24] px-2 py-1.5 text-xs text-zinc-100 outline-none"
            >
              <option value="small">Small</option>
              <option value="medium">Medium</option>
              <option value="large">Large</option>
            </select>
          </label>
        </div>
      </section>

      <div className="h-px bg-white/[0.08]" />

      {/* Logo Overlay */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-sm font-semibold text-zinc-100">
            Logo Bug
          </h3>
          <button
            type="button"
            onClick={() => onChangeLogo({ ...logo, visible: !logo.visible })}
            className={`inline-flex min-h-[34px] items-center gap-1.5 rounded px-3 py-1 text-xs font-semibold transition-colors ${
              logo.visible
                ? 'bg-red-600 text-white'
                : 'border border-white/15 bg-[#181c24] text-zinc-200 hover:bg-[#20252f]'
            }`}
          >
            {logo.visible ? 'On Air' : 'Show'}
          </button>
        </div>

        <div className="flex items-center gap-3">
          <img
            src={logo.imageUrl || STUDIO_ASSETS.defaultEmblem}
            alt="Broadcast logo"
            referrerPolicy="no-referrer"
            className="h-12 w-12 shrink-0 rounded border border-white/10 bg-black object-contain"
          />
          <div className="flex flex-1 flex-wrap gap-2">
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-white/15 bg-[#181c24] px-2.5 py-1.5 text-xs text-zinc-200 hover:bg-[#20252f]">
              <Upload className="h-3.5 w-3.5" /> Upload Logo
              <input
                type="file"
                accept="image/png,image/jpeg,image/svg+xml,image/webp"
                className="sr-only"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleLogoUpload(f);
                  e.target.value = '';
                }}
              />
            </label>
            <select
              aria-label="Logo corner"
              value={logo.corner}
              onChange={(e) => onChangeLogo({ ...logo, corner: e.target.value as LogoCorner })}
              className="rounded border border-white/10 bg-[#181c24] px-2 py-1.5 text-xs text-zinc-200 outline-none"
            >
              <option value="top-right">Top Right</option>
              <option value="top-left">Top Left</option>
              <option value="bottom-right">Bottom Right</option>
              <option value="bottom-left">Bottom Left</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 text-[11px] text-zinc-400">
          <label className="space-y-1">
            <div className="flex justify-between">
              <span>Size</span>
              <span className="font-mono-tabular">{Math.round(logo.scale * 100)}%</span>
            </div>
            <input
              type="range"
              min={0.5}
              max={1.6}
              step={0.05}
              value={logo.scale}
              onChange={(e) => onChangeLogo({ ...logo, scale: Number(e.target.value) })}
              className="studio-slider w-full"
            />
          </label>
          <label className="space-y-1">
            <div className="flex justify-between">
              <span>Opacity</span>
              <span className="font-mono-tabular">{Math.round(logo.opacity * 100)}%</span>
            </div>
            <input
              type="range"
              min={0.2}
              max={1}
              step={0.05}
              value={logo.opacity}
              onChange={(e) => onChangeLogo({ ...logo, opacity: Number(e.target.value) })}
              className="studio-slider w-full"
            />
          </label>
        </div>
      </section>

      <div className="h-px bg-white/[0.08]" />

      {/* Text / Announcement Overlay */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-sm font-semibold text-zinc-100">
            Text / Ticker Overlay
          </h3>
          <button
            type="button"
            onClick={() =>
              onChangeTextOverlay({ ...textOverlay, visible: !textOverlay.visible })
            }
            className={`inline-flex min-h-[34px] items-center gap-1.5 rounded px-3 py-1 text-xs font-semibold transition-colors ${
              textOverlay.visible
                ? 'bg-red-600 text-white'
                : 'border border-white/15 bg-[#181c24] text-zinc-200 hover:bg-[#20252f]'
            }`}
          >
            {textOverlay.visible ? 'On Air' : 'Show'}
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onChangeTextOverlay({ ...textOverlay, mode: 'ticker' })}
            className={`flex-1 rounded border py-1.5 text-xs font-medium transition-colors ${
              textOverlay.mode === 'ticker'
                ? 'border-amber-500 bg-amber-600/20 text-amber-200'
                : 'border-white/10 bg-[#181c24] text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Scrolling Ticker
          </button>
          <button
            type="button"
            onClick={() => onChangeTextOverlay({ ...textOverlay, mode: 'banner' })}
            className={`flex-1 rounded border py-1.5 text-xs font-medium transition-colors ${
              textOverlay.mode === 'banner'
                ? 'border-amber-500 bg-amber-600/20 text-amber-200'
                : 'border-white/10 bg-[#181c24] text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Top Banner
          </button>
        </div>

        <input
          type="text"
          placeholder="Label / Scripture (e.g. Psalm 23:1)"
          value={textOverlay.subText}
          onChange={(e) => onChangeTextOverlay({ ...textOverlay, subText: e.target.value })}
          className="w-full rounded border border-white/10 bg-[#181c24] px-2.5 py-2 text-xs text-zinc-100 outline-none focus:border-amber-500"
        />
        <textarea
          rows={2}
          placeholder="Announcement or scripture text..."
          value={textOverlay.text}
          onChange={(e) => onChangeTextOverlay({ ...textOverlay, text: e.target.value })}
          className="w-full resize-none rounded border border-white/10 bg-[#181c24] px-2.5 py-2 text-xs text-zinc-100 outline-none focus:border-amber-500"
        />
      </section>
    </div>
  );
};
