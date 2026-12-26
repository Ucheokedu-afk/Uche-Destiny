import React, { useState } from 'react';
import {
  Circle,
  Download,
  Eye,
  EyeOff,
  Globe,
  Lock,
  Radio,
  Share2,
  Square,
} from 'lucide-react';
import type {
  BroadcastCapabilities,
  BroadcastConfig,
  BroadcastState,
  BroadcastStats,
  BroadcastTarget,
} from '../types/studio';

interface BroadcastPanelProps {
  config: BroadcastConfig;
  onChangeConfig: (next: BroadcastConfig) => void;
  capabilities: BroadcastCapabilities | null;
  broadcastState: BroadcastState;
  statusMessage: string;
  stats: BroadcastStats;
  liveDurationSec: number;
  isRecording: boolean;
  recordingDurationSec: number;
  lastRecordingUrl: string | null;
  lastRecordingExt: 'mp4' | 'webm';
  lastRecordingMessage: string;
  onStartBroadcast: (streamKey: string) => void;
  onStopBroadcast: () => void;
  onStartRecording: () => void;
  onStopRecording: () => void;
  onSaveToGallery: () => void;
  onDownloadRecording: () => void;
}

function formatDuration(totalSec: number): string {
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const BroadcastPanel: React.FC<BroadcastPanelProps> = ({
  config,
  onChangeConfig,
  capabilities,
  broadcastState,
  statusMessage,
  stats,
  liveDurationSec,
  isRecording,
  recordingDurationSec,
  lastRecordingUrl,
  lastRecordingExt,
  lastRecordingMessage,
  onStartBroadcast,
  onStopBroadcast,
  onStartRecording,
  onStopRecording,
  onSaveToGallery,
  onDownloadRecording,
}) => {
  // Session-only stream key (never persisted to localStorage)
  const [streamKey, setStreamKey] = useState('');
  const [showKey, setShowKey] = useState(false);

  const isLive = broadcastState === 'live' || broadcastState === 'connecting';

  const handleTargetChange = (target: BroadcastTarget) => {
    const nextUrl =
      target === 'custom-rtmp'
        ? config.rtmpUrl.includes('facebook.com')
          ? ''
          : config.rtmpUrl
        : capabilities?.facebookRtmpsDefault || 'rtmps://live-api-s.facebook.com:443/rtmp/';
    onChangeConfig({ ...config, target, rtmpUrl: nextUrl });
  };

  return (
    <div className="space-y-5">
      {/* Destination Selection */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-sm font-semibold text-zinc-100">
            Broadcast Destination
          </h3>
          <span
            className={`font-mono-tabular text-[11px] font-medium ${
              broadcastState === 'live'
                ? 'text-red-400'
                : broadcastState === 'connecting'
                  ? 'text-amber-400'
                  : 'text-zinc-400'
            }`}
          >
            {broadcastState === 'live'
              ? `LIVE · ${formatDuration(liveDurationSec)}`
              : broadcastState === 'connecting'
                ? 'Connecting...'
                : 'Ready'}
          </span>
        </div>

        <div className="grid grid-cols-3 gap-1.5 rounded bg-[#0b0d10] p-1 border border-white/[0.06]">
          {[
            { id: 'facebook-page' as BroadcastTarget, label: 'FB Page' },
            { id: 'facebook-profile' as BroadcastTarget, label: 'FB Profile' },
            { id: 'custom-rtmp' as BroadcastTarget, label: 'RTMP' },
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => handleTargetChange(opt.id)}
              className={`rounded py-1.5 text-[11px] font-medium whitespace-nowrap transition-colors ${
                config.target === opt.id
                  ? 'bg-[#20252f] text-white'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {config.target !== 'custom-rtmp' && (
          <div className="rounded border border-white/[0.08] bg-[#181c24] px-3 py-2 text-[11px] leading-relaxed text-zinc-300">
            {capabilities?.metaOAuthConfigured ? (
              <span>Facebook account integration is configured on the server.</span>
            ) : (
              <span>
                Paste your Facebook Live{' '}
                <strong className="text-zinc-100">Stream Key</strong> from Meta Live Producer
                for your {config.target === 'facebook-page' ? 'Page' : 'Personal Profile'} below.
                Facebook receives the full mixed Program output from the switcher.
              </span>
            )}
          </div>
        )}

        <div className="space-y-2">
          <label className="block text-[11px] text-zinc-400">
            Destination Name
            <input
              type="text"
              value={config.destinationName}
              onChange={(e) => onChangeConfig({ ...config, destinationName: e.target.value })}
              placeholder="e.g. Grace Chapel Facebook Page"
              className="mt-1 w-full rounded border border-white/10 bg-[#181c24] px-2.5 py-2 text-xs text-zinc-100 outline-none focus:border-amber-500"
            />
          </label>

          <label className="block text-[11px] text-zinc-400">
            Livestream Title
            <input
              type="text"
              value={config.title}
              onChange={(e) => onChangeConfig({ ...config, title: e.target.value })}
              placeholder="Sunday Live Worship Service"
              className="mt-1 w-full rounded border border-white/10 bg-[#181c24] px-2.5 py-2 text-xs text-zinc-100 outline-none focus:border-amber-500"
            />
          </label>

          <label className="block text-[11px] text-zinc-400">
            Description
            <textarea
              rows={2}
              value={config.description}
              onChange={(e) => onChangeConfig({ ...config, description: e.target.value })}
              placeholder="Add service info, scripture, or guest speaker details..."
              className="mt-1 w-full resize-none rounded border border-white/10 bg-[#181c24] px-2.5 py-2 text-xs text-zinc-100 outline-none focus:border-amber-500"
            />
          </label>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="block text-[11px] text-zinc-400">Who can view the live</span>
              <span
                className={`font-mono-tabular text-[10px] ${
                  capabilities?.metaGraphLiveReady ? 'text-emerald-400' : 'text-amber-400'
                }`}
              >
                {capabilities?.metaGraphLiveReady ? 'Enforced by Graph API' : 'Set in FB Producer'}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-1.5 rounded border border-white/[0.06] bg-[#0b0d10] p-1">
              <button
                type="button"
                onClick={() => onChangeConfig({ ...config, privacy: 'EVERYONE' })}
                className={`flex min-h-[36px] items-center justify-center gap-1.5 rounded px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                  config.privacy === 'EVERYONE'
                    ? 'bg-[#20252f] text-white ring-1 ring-white/15'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Globe className="h-3.5 w-3.5" />
                Public
              </button>
              <button
                type="button"
                onClick={() => onChangeConfig({ ...config, privacy: 'SELF' })}
                className={`flex min-h-[36px] items-center justify-center gap-1.5 rounded px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                  config.privacy === 'SELF'
                    ? 'bg-[#20252f] text-white ring-1 ring-white/15'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Lock className="h-3.5 w-3.5" />
                Only me
              </button>
            </div>
            {config.target !== 'custom-rtmp' && !capabilities?.metaGraphLiveReady ? (
              <div className="rounded border border-amber-500/35 bg-amber-950/35 px-2.5 py-2 text-[11px] leading-snug text-amber-200">
                <strong>Important:</strong> Manual RTMP stream keys cannot send privacy settings to
                Facebook. That is why Facebook keeps streaming to <strong>Friends</strong> (your
                current Facebook default). To fix it right now, change the audience dropdown from{' '}
                <strong>Friends</strong> to{' '}
                <strong>{config.privacy === 'SELF' ? 'Only me' : 'Public'}</strong> directly inside{' '}
                <strong>Facebook Live Producer</strong> before clicking Go Live.
              </div>
            ) : (
              <p className="text-[10px] leading-snug text-zinc-400">
                {config.privacy === 'SELF'
                  ? 'Only you can view this broadcast (privacy: SELF).'
                  : 'Anyone on Facebook can view this broadcast (privacy: EVERYONE).'}
              </p>
            )}
          </div>

          <label className="block text-[11px] text-zinc-400">
            Server URL (RTMPS / RTMP)
            <input
              type="text"
              value={config.rtmpUrl}
              onChange={(e) => onChangeConfig({ ...config, rtmpUrl: e.target.value })}
              placeholder="rtmps://live-api-s.facebook.com:443/rtmp/"
              className="mt-1 w-full rounded border border-white/10 bg-[#181c24] px-2.5 py-2 font-mono-tabular text-[11px] text-zinc-100 outline-none focus:border-amber-500"
            />
          </label>

          <label className="block text-[11px] text-zinc-400">
            {capabilities?.metaGraphLiveReady && config.target !== 'custom-rtmp'
              ? 'Session Stream Key (optional — auto-created with privacy)'
              : 'Session Stream Key (not saved to disk)'}
            <div className="relative mt-1 flex items-center">
              <input
                type={showKey ? 'text' : 'password'}
                value={streamKey}
                onChange={(e) => setStreamKey(e.target.value)}
                placeholder="FB-xxxxxxxxx..."
                autoComplete="off"
                className="w-full rounded border border-white/10 bg-[#181c24] py-2 pl-2.5 pr-9 font-mono-tabular text-[11px] text-zinc-100 outline-none focus:border-amber-500"
              />
              <button
                type="button"
                aria-label={showKey ? 'Hide stream key' : 'Show stream key'}
                onClick={() => setShowKey((s) => !s)}
                className="absolute right-2 p-1 text-zinc-400 hover:text-zinc-100"
              >
                {showKey ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              </button>
            </div>
          </label>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <label className="text-[11px] text-zinc-400">
            Output Resolution
            <select
              value={config.resolution}
              onChange={(e) =>
                onChangeConfig({
                  ...config,
                  resolution: e.target.value as '1280x720' | '1920x1080',
                })
              }
              className="mt-1 w-full rounded border border-white/10 bg-[#181c24] px-2 py-2 font-mono-tabular text-xs text-zinc-100 outline-none"
            >
              <option value="1280x720">720p · 30fps</option>
              <option value="1920x1080">1080p · 30fps</option>
            </select>
          </label>

          <label className="text-[11px] text-zinc-400">
            Video Bitrate
            <select
              value={config.videoBitrateKbps}
              onChange={(e) =>
                onChangeConfig({ ...config, videoBitrateKbps: Number(e.target.value) })
              }
              className="mt-1 w-full rounded border border-white/10 bg-[#181c24] px-2 py-2 font-mono-tabular text-xs text-zinc-100 outline-none"
            >
              <option value={2500}>2500 kbps</option>
              <option value={3500}>3500 kbps</option>
              <option value={4500}>4500 kbps</option>
              <option value={6000}>6000 kbps</option>
            </select>
          </label>
        </div>

        {statusMessage && (
          <p
            className={`rounded border px-3 py-2 text-xs ${
              broadcastState === 'error'
                ? 'border-red-500/40 bg-red-950/40 text-red-200'
                : broadcastState === 'live'
                  ? 'border-emerald-500/40 bg-emerald-950/30 text-emerald-200'
                  : 'border-white/10 bg-[#181c24] text-zinc-300'
            }`}
          >
            {statusMessage}
          </p>
        )}

        {broadcastState === 'live' && (
          <div className="flex items-center justify-between border-y border-white/[0.08] py-2 font-mono-tabular text-[11px] text-zinc-300">
            <span>{stats.fps || 30} fps</span>
            <span>{stats.bitrate}</span>
            <span>{stats.frames} frames</span>
          </div>
        )}

        <div className="flex flex-col gap-2">
          {!isLive ? (
            <button
              type="button"
              disabled={
                !config.rtmpUrl.trim() ||
                (!streamKey.trim() &&
                  !(capabilities?.metaGraphLiveReady && config.target !== 'custom-rtmp'))
              }
              onClick={() => onStartBroadcast(streamKey)}
              className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded bg-red-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-500 disabled:cursor-not-allowed disabled:opacity-45 transition-colors"
            >
              <Radio className="h-4 w-4" />
              Go Live to {config.target === 'custom-rtmp' ? 'RTMP' : 'Facebook Live'}
            </button>
          ) : (
            <button
              type="button"
              onClick={onStopBroadcast}
              className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded border border-red-500/50 bg-red-950/70 px-4 py-2.5 text-sm font-semibold text-red-100 hover:bg-red-900 transition-colors"
            >
              <Square className="h-4 w-4 fill-current" />
              Stop Broadcast
            </button>
          )}
          <div className="flex items-center justify-between text-[11px] text-zinc-400">
            <span>
              FFmpeg Relay:{' '}
              <span className={capabilities?.ffmpegAvailable ? 'text-emerald-400' : 'text-amber-400'}>
                {capabilities?.ffmpegAvailable ? 'Ready' : 'Unavailable'}
              </span>
            </span>
            <span>{config.privacy === 'EVERYONE' ? 'Public' : 'Only me'}</span>
          </div>
        </div>
      </section>

      <div className="h-px bg-white/[0.08]" />

      {/* Local Backup Recording */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-sm font-semibold text-zinc-100">
            Local Program Recording
          </h3>
          {isRecording && (
            <span className="font-mono-tabular text-[11px] text-red-400">
              REC · {formatDuration(recordingDurationSec)}
            </span>
          )}
        </div>

        <p className="text-xs text-zinc-400">
          Capture the exact mixed Program video and audio directly to your device.
        </p>

        <div className="flex items-center gap-2">
          {!isRecording ? (
            <button
              type="button"
              onClick={onStartRecording}
              className="flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded border border-white/15 bg-[#181c24] px-3 py-2 text-xs font-semibold text-zinc-100 hover:bg-[#20252f] transition-colors"
            >
              <Circle className="h-3.5 w-3.5 fill-red-500 text-red-500" />
              Record Program Output
            </button>
          ) : (
            <button
              type="button"
              onClick={onStopRecording}
              className="flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded border border-red-500/40 bg-red-950/60 px-3 py-2 text-xs font-semibold text-red-100 hover:bg-red-900 transition-colors"
            >
              <Square className="h-3.5 w-3.5 fill-current" />
              Stop Recording
            </button>
          )}
        </div>

        {lastRecordingUrl && (
          <div className="space-y-2 rounded-md border border-white/10 bg-[#181c24] p-2.5">
            <video
              src={lastRecordingUrl}
              controls
              playsInline
              className="aspect-video w-full rounded bg-black object-contain"
            />

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={onSaveToGallery}
                className="flex min-h-[38px] items-center justify-center gap-1.5 rounded bg-amber-500 px-3 py-2 text-xs font-semibold text-zinc-950 hover:bg-amber-400 transition-colors"
              >
                <Share2 className="h-3.5 w-3.5" />
                Save to Photos
              </button>
              <button
                type="button"
                onClick={onDownloadRecording}
                className="flex min-h-[38px] items-center justify-center gap-1.5 rounded border border-white/15 bg-[#20252f] px-3 py-2 text-xs font-medium text-zinc-100 hover:bg-[#2a3140] transition-colors"
              >
                <Download className="h-3.5 w-3.5" />
                Download .{lastRecordingExt}
              </button>
            </div>

            {lastRecordingMessage && (
              <p className="text-[11px] leading-relaxed text-zinc-400">
                {lastRecordingMessage}
              </p>
            )}
          </div>
        )}
      </section>
    </div>
  );
};
