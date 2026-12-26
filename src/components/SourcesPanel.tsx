import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  AlertTriangle,
  Camera,
  Check,
  Copy,
  Film,
  Grid3x3,
  Image as ImageIcon,
  RefreshCw,
  RotateCcw,
  Smartphone,
  VideoOff,
} from 'lucide-react';
import type { CameraSlot, RemoteCameraSummary } from '../types/studio';
import { STUDIO_ASSETS } from '../utils/studioStorage';

interface SourcesPanelProps {
  roomCode: string;
  onChangeRoomCode: (next: string) => void;
  wsConnected: boolean;
  slots: CameraSlot[];
  builtInSlot: number;
  onAssignBuiltInSlot: (slot: number) => void;
  builtInActive: boolean;
  builtInLoading: boolean;
  builtInFacing: 'user' | 'environment';
  builtInMirror: boolean;
  builtInResolution: string;
  builtInError: string | null;
  videoDevices: MediaDeviceInfo[];
  selectedVideoDeviceId: string;
  onSelectVideoDevice: (id: string) => void;
  onStartBuiltIn: () => void;
  onStopBuiltIn: () => void;
  onFlipBuiltIn: () => void;
  onToggleMirror: () => void;
  onRenameSlot: (slot: number, name: string) => void;
  onSetSlotPattern: (slot: number) => void;
  onSetSlotImage: (slot: number, url: string, label: string) => void;
  onSetSlotMedia: (slot: number, url: string, label: string) => void;
  onClearSlot: (slot: number) => void;
  remoteCameras: RemoteCameraSummary[];
  onRequestReconnect: (clientId: string) => void;
  pairSlot: number;
  onSetPairSlot: (slot: number) => void;
}

export const SourcesPanel: React.FC<SourcesPanelProps> = ({
  roomCode,
  onChangeRoomCode,
  wsConnected,
  slots,
  builtInSlot,
  onAssignBuiltInSlot,
  builtInActive,
  builtInLoading,
  builtInFacing,
  builtInMirror,
  builtInResolution,
  builtInError,
  videoDevices,
  selectedVideoDeviceId,
  onSelectVideoDevice,
  onStartBuiltIn,
  onStopBuiltIn,
  onFlipBuiltIn,
  onToggleMirror,
  onRenameSlot,
  onSetSlotPattern,
  onSetSlotImage,
  onSetSlotMedia,
  onClearSlot,
  remoteCameras,
  onRequestReconnect,
  pairSlot,
  onSetPairSlot,
}) => {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);

  const isPrivatePreview = /^https:\/\/ais-dev-/i.test(window.location.origin);

  const pairUrl = `${window.location.origin}/?mode=camera&room=${encodeURIComponent(
    roomCode,
  )}&slot=${pairSlot}`;

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(pairUrl, {
      width: 220,
      margin: 1,
      color: { dark: '#0b0d10', light: '#f4f4f5' },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [pairUrl]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(pairUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      try {
        const temp = document.createElement('textarea');
        temp.value = pairUrl;
        temp.setAttribute('readonly', '');
        temp.style.position = 'fixed';
        temp.style.opacity = '0';
        document.body.appendChild(temp);
        temp.select();
        const ok = document.execCommand('copy');
        document.body.removeChild(temp);
        if (ok) {
          setCopied(true);
          window.setTimeout(() => setCopied(false), 1800);
        }
      } catch {
        // User can copy directly from the read-only URL field
      }
    }
  };

  const handleFileUpload = (slot: number, file: File) => {
    const url = URL.createObjectURL(file);
    if (file.type.startsWith('image/')) {
      onSetSlotImage(slot, url, file.name);
    } else if (file.type.startsWith('video/')) {
      onSetSlotMedia(slot, url, file.name);
    }
  };

  return (
    <div className="space-y-5">
      {/* Built-In Host Camera Control */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-sm font-semibold text-zinc-100">
            Built-In Camera
          </h3>
          <span className="font-mono-tabular text-[11px] text-zinc-400">
            {builtInActive
              ? `${builtInFacing === 'user' ? 'Front' : 'Rear'}${builtInResolution ? ` · ${builtInResolution}` : ''}`
              : 'Off'}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <label className="block text-[11px] text-zinc-400">
            Assigned Slot
            <select
              value={builtInSlot}
              onChange={(e) => onAssignBuiltInSlot(Number(e.target.value))}
              className="mt-1 w-full rounded border border-white/10 bg-[#181c24] px-2.5 py-2 text-xs text-zinc-100 outline-none focus:border-amber-500"
            >
              {[1, 2, 3, 4].map((num) => (
                <option key={num} value={num}>
                  Camera {num}
                </option>
              ))}
            </select>
          </label>

          <label className="block text-[11px] text-zinc-400">
            Lens / Device
            <select
              value={selectedVideoDeviceId}
              onChange={(e) => onSelectVideoDevice(e.target.value)}
              className="mt-1 w-full rounded border border-white/10 bg-[#181c24] px-2.5 py-2 text-xs text-zinc-100 outline-none focus:border-amber-500"
            >
              <option value="">Auto ({builtInFacing === 'user' ? 'Front' : 'Rear'})</option>
              {videoDevices.map((d, idx) => (
                <option key={d.deviceId} value={d.deviceId}>
                  {d.label || `Camera ${idx + 1}`}
                </option>
              ))}
            </select>
          </label>
        </div>

        {builtInError && (
          <p className="rounded border border-red-500/30 bg-red-950/40 px-3 py-2 text-xs text-red-200">
            {builtInError}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-2">
          {!builtInActive ? (
            <button
              type="button"
              disabled={builtInLoading}
              onClick={onStartBuiltIn}
              className="flex min-h-[40px] flex-1 items-center justify-center gap-2 rounded bg-zinc-100 px-3 py-2 text-xs font-semibold text-zinc-950 hover:bg-white disabled:opacity-60 transition-colors"
            >
              <Camera className="h-3.5 w-3.5" />
              {builtInLoading ? 'Starting Camera...' : 'Enable Built-In Camera'}
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={onFlipBuiltIn}
                className="flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded border border-white/15 bg-[#181c24] px-3 py-2 text-xs font-medium text-zinc-100 hover:bg-[#20252f] transition-colors"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Flip ({builtInFacing === 'user' ? 'Front' : 'Rear'})
              </button>
              <button
                type="button"
                onClick={onStopBuiltIn}
                className="flex min-h-[40px] items-center justify-center gap-1.5 rounded border border-red-500/30 bg-red-950/40 px-3 py-2 text-xs font-medium text-red-200 hover:bg-red-900/50 transition-colors"
              >
                <VideoOff className="h-3.5 w-3.5" />
                Stop
              </button>
            </>
          )}
        </div>

        <label className="flex cursor-pointer items-center justify-between text-xs text-zinc-300">
          <span>Mirror front selfie camera</span>
          <input
            type="checkbox"
            checked={builtInMirror}
            onChange={onToggleMirror}
            className="h-4 w-4 accent-amber-500"
          />
        </label>
      </section>

      <div className="h-px bg-white/[0.08]" />

      {/* Wireless Remote iPhone Pairing */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-sm font-semibold text-zinc-100">
            Pair Remote iPhone
          </h3>
          <span className={`font-mono-tabular text-[11px] ${wsConnected ? 'text-emerald-400' : 'text-amber-400'}`}>
            {wsConnected ? 'Signaling Ready' : 'Connecting...'}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <label className="block text-[11px] text-zinc-400">
            Studio Room Code
            <input
              type="text"
              value={roomCode}
              onChange={(e) => onChangeRoomCode(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ''))}
              className="mt-1 w-full rounded border border-white/10 bg-[#181c24] px-2.5 py-2 font-mono-tabular text-xs text-zinc-100 outline-none focus:border-amber-500"
            />
          </label>

          <label className="block text-[11px] text-zinc-400">
            Target Slot
            <select
              value={pairSlot}
              onChange={(e) => onSetPairSlot(Number(e.target.value))}
              className="mt-1 w-full rounded border border-white/10 bg-[#181c24] px-2.5 py-2 text-xs text-zinc-100 outline-none focus:border-amber-500"
            >
              {[1, 2, 3, 4].map((n) => (
                <option key={n} value={n}>
                  Camera {n}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="flex items-center gap-3 rounded-md border border-white/[0.08] bg-[#181c24] p-3">
          {qrDataUrl ? (
            <img
              src={qrDataUrl}
              alt="Scan to join as wireless camera"
              className="h-24 w-24 shrink-0 rounded bg-white p-1"
            />
          ) : (
            <div className="flex h-24 w-24 shrink-0 items-center justify-center rounded bg-zinc-900 text-xs text-zinc-500">
              QR
            </div>
          )}
          <div className="min-w-0 flex-1 space-y-2">
            <p className="text-xs leading-relaxed text-zinc-300">
              Scan with an iPhone or Android camera on Wi-Fi to stream straight into{' '}
              <span className="font-semibold text-white">CAM {pairSlot}</span>.
            </p>
            <input
              type="text"
              readOnly
              value={pairUrl}
              onFocus={(e) => e.currentTarget.select()}
              aria-label="Camera pairing link"
              className="w-full rounded border border-white/10 bg-[#101319] px-2 py-1 font-mono-tabular text-[11px] text-zinc-300 outline-none select-all focus:border-amber-500"
            />
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded border border-white/15 bg-[#20252f] px-3 py-1.5 text-xs font-medium text-zinc-100 hover:bg-[#2b313e] transition-colors"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Copied Link' : 'Copy Camera Link'}
            </button>
          </div>
        </div>

        {isPrivatePreview && (
          <div className="flex items-start gap-2 rounded-md border border-amber-500/35 bg-amber-950/30 px-3 py-2 text-[11px] leading-relaxed text-amber-100">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
            <p>
              This is a private preview link, so another phone or browser will show a{' '}
              <span className="font-semibold text-white">403 access error</span> unless signed into the same owner account. Publish or share the app and open the public link on both the studio and every camera phone so they join the same room.
            </p>
          </div>
        )}

        {remoteCameras.length > 0 && (
          <div className="space-y-1.5">
            {remoteCameras.map((rc) => (
              <div
                key={rc.clientId}
                className="flex items-center justify-between border-b border-white/[0.06] py-1.5 text-xs"
              >
                <div className="min-w-0">
                  <span className="font-mono-tabular font-semibold text-emerald-400">
                    CAM {rc.slot}
                  </span>
                  <span className="mx-1.5 text-zinc-600">·</span>
                  <span className="truncate text-zinc-200">{rc.label}</span>
                </div>
                <button
                  type="button"
                  onClick={() => onRequestReconnect(rc.clientId)}
                  className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] text-zinc-400 hover:bg-white/10 hover:text-white transition-colors"
                >
                  <RefreshCw className="h-3 w-3" /> Reconnect
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      <div className="h-px bg-white/[0.08]" />

      {/* Camera Slot Assignments */}
      <section className="space-y-2.5">
        <h3 className="font-display text-sm font-semibold text-zinc-100">
          Camera Inputs (1–4)
        </h3>
        <div className="divide-y divide-white/[0.07]">
          {slots.map((s) => (
            <div key={s.slot} className="py-2.5 space-y-2">
              <div className="flex items-center gap-2">
                <span className="w-12 shrink-0 font-mono-tabular text-[11px] font-semibold text-zinc-400">
                  CAM {s.slot}
                </span>
                <input
                  type="text"
                  aria-label={`Camera ${s.slot} name`}
                  value={s.name}
                  onChange={(e) => onRenameSlot(s.slot, e.target.value)}
                  className="min-w-0 flex-1 rounded border border-white/10 bg-[#181c24] px-2 py-1 text-xs text-zinc-100 outline-none focus:border-amber-500"
                />
                {s.sourceType !== 'empty' && s.sourceType !== 'builtin' && s.sourceType !== 'remote' && (
                  <button
                    type="button"
                    onClick={() => onClearSlot(s.slot)}
                    className="rounded px-2 py-1 text-[11px] text-zinc-400 hover:bg-white/10 hover:text-white"
                  >
                    Clear
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5 pl-14">
                <label className="inline-flex cursor-pointer items-center gap-1 rounded border border-white/10 bg-[#181c24] px-2 py-1 text-[11px] text-zinc-300 hover:border-white/25 hover:text-white">
                  <Film className="h-3 w-3" /> Video/Img
                  <input
                    type="file"
                    accept="video/*,image/*"
                    className="sr-only"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleFileUpload(s.slot, f);
                      e.target.value = '';
                    }}
                  />
                </label>

                <button
                  type="button"
                  onClick={() => onSetSlotImage(s.slot, STUDIO_ASSETS.worshipStill, 'Sanctuary Stage')}
                  className="inline-flex items-center gap-1 rounded border border-white/10 bg-[#181c24] px-2 py-1 text-[11px] text-zinc-300 hover:border-white/25 hover:text-white"
                >
                  <ImageIcon className="h-3 w-3" /> Stage Still
                </button>

                <button
                  type="button"
                  onClick={() => onSetSlotPattern(s.slot)}
                  className="inline-flex items-center gap-1 rounded border border-white/10 bg-[#181c24] px-2 py-1 text-[11px] text-zinc-300 hover:border-white/25 hover:text-white"
                >
                  <Grid3x3 className="h-3 w-3" /> Bars
                </button>

                <button
                  type="button"
                  onClick={() => onSetPairSlot(s.slot)}
                  className="inline-flex items-center gap-1 rounded border border-white/10 bg-[#181c24] px-2 py-1 text-[11px] text-zinc-300 hover:border-white/25 hover:text-white"
                >
                  <Smartphone className="h-3 w-3" /> QR
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
