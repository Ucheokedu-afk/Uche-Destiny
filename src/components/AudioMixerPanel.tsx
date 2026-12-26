import React from 'react';
import { AlertTriangle, Mic, MicOff, Volume2, VolumeX } from 'lucide-react';
import type { AudioChannelState } from '../types/studio';

interface AudioMixerPanelProps {
  channels: AudioChannelState[];
  programSlot: number;
  masterGain: number;
  masterMuted: boolean;
  masterLevel: number;
  hostMicLevel: number;
  audioState: AudioContextState | 'uninitialized';
  audioDevices: MediaDeviceInfo[];
  selectedAudioDeviceId: string;
  onSelectAudioDevice: (id: string) => void;
  builtInAudioEnabled: boolean;
  hasLiveMicTrack: boolean;
  micActiveStandalone: boolean;
  micTrackLabel: string;
  micError: string | null;
  micLoading: boolean;
  onToggleBuiltInAudio: () => void;
  onStartMicOnly: () => void;
  onStopMicOnly: () => void;
  onSetChannelGain: (slot: number, gain: number) => void;
  onToggleChannelMute: (slot: number) => void;
  onToggleChannelAfv: (slot: number) => void;
  onSetMasterGain: (gain: number) => void;
  onToggleMasterMute: () => void;
  onUnlockAudio: () => void;
}

function MeterBar({ level, muted }: { level: number; muted: boolean }) {
  const pct = muted ? 0 : Math.min(100, Math.round(level * 100));
  const color =
    pct > 85 ? 'bg-red-500' : pct > 62 ? 'bg-amber-400' : 'bg-emerald-500';
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-sm bg-black/70 border border-white/[0.06]">
      <div
        className={`h-full transition-[width] duration-75 ${color}`}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

export const AudioMixerPanel: React.FC<AudioMixerPanelProps> = ({
  channels,
  programSlot,
  masterGain,
  masterMuted,
  masterLevel,
  hostMicLevel,
  audioState,
  audioDevices,
  selectedAudioDeviceId,
  onSelectAudioDevice,
  builtInAudioEnabled,
  hasLiveMicTrack,
  micActiveStandalone,
  micTrackLabel,
  micError,
  micLoading,
  onToggleBuiltInAudio,
  onStartMicOnly,
  onStopMicOnly,
  onSetChannelGain,
  onToggleChannelMute,
  onToggleChannelAfv,
  onSetMasterGain,
  onToggleMasterMute,
  onUnlockAudio,
}) => {
  const micIsLive = hasLiveMicTrack && builtInAudioEnabled;

  return (
    <div className="space-y-5" onClick={onUnlockAudio}>
      {audioState === 'suspended' && (
        <button
          type="button"
          onClick={onUnlockAudio}
          className="flex w-full items-center gap-2 rounded-md border border-amber-500/40 bg-amber-950/40 px-3 py-2 text-left text-xs text-amber-200 hover:bg-amber-900/40"
        >
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
          Audio engine paused by browser — tap here to wake up microphones and meters.
        </button>
      )}

      {/* Host Microphone Input & Live Mic Test */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display text-sm font-semibold text-zinc-100">
            Host Microphone
          </h3>
          {hasLiveMicTrack ? (
            <button
              type="button"
              onClick={onToggleBuiltInAudio}
              className={`inline-flex min-h-[32px] items-center gap-1.5 rounded px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                micIsLive
                  ? 'bg-emerald-600/20 text-emerald-300 border border-emerald-500/40'
                  : 'bg-red-950/50 text-red-300 border border-red-500/30'
              }`}
            >
              {micIsLive ? <Mic className="h-3.5 w-3.5" /> : <MicOff className="h-3.5 w-3.5" />}
              {micIsLive ? 'Mic Live' : 'Mic Muted'}
            </button>
          ) : (
            <span className="font-mono-tabular text-[11px] text-zinc-500">
              Inactive
            </span>
          )}
        </div>

        <select
          aria-label="Microphone input device"
          value={selectedAudioDeviceId}
          onChange={(e) => onSelectAudioDevice(e.target.value)}
          className="w-full rounded border border-white/10 bg-[#181c24] px-2.5 py-2 text-xs text-zinc-100 outline-none focus:border-amber-500"
        >
          <option value="">Default Device Microphone</option>
          {audioDevices.map((d, idx) => (
            <option key={d.deviceId} value={d.deviceId}>
              {d.label || `Microphone ${idx + 1}`}
            </option>
          ))}
        </select>

        {/* Honest Live Mic Test Card */}
        <div className="space-y-2 rounded-md border border-white/[0.06] bg-[#181c24] p-2.5">
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="truncate text-zinc-300">
              {hasLiveMicTrack
                ? micTrackLabel || 'Built-in Microphone'
                : 'No microphone active yet'}
            </span>
            <span className="font-mono-tabular shrink-0 text-zinc-400">
              {micIsLive ? `${Math.round(hostMicLevel * 100)}%` : '0%'}
            </span>
          </div>

          <MeterBar level={hostMicLevel} muted={!micIsLive} />

          <div className="flex items-center gap-2">
            {!hasLiveMicTrack ? (
              <button
                type="button"
                disabled={micLoading}
                onClick={onStartMicOnly}
                className="flex min-h-[34px] flex-1 items-center justify-center gap-1.5 rounded bg-emerald-600/20 border border-emerald-500/40 px-3 py-1.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-600/30 disabled:opacity-60 transition-colors"
              >
                <Mic className="h-3.5 w-3.5" />
                {micLoading ? 'Opening Microphone...' : 'Enable / Test Mic'}
              </button>
            ) : micActiveStandalone ? (
              <button
                type="button"
                onClick={onStopMicOnly}
                className="flex min-h-[34px] flex-1 items-center justify-center gap-1.5 rounded border border-white/15 bg-[#20252f] px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-[#2a3140] transition-colors"
              >
                <MicOff className="h-3.5 w-3.5" />
                Stop Standalone Mic
              </button>
            ) : (
              <p className="text-[11px] text-zinc-400">
                {micIsLive
                  ? 'Speak to confirm the bar moves. Mic feeds the camera slot live.'
                  : 'Mic is muted — tap Mic Muted above to unmute.'}
              </p>
            )}
          </div>

          {micError && (
            <p className="rounded border border-red-500/30 bg-red-950/40 px-2.5 py-1.5 text-[11px] text-red-200">
              {micError}
            </p>
          )}
        </div>
      </section>

      <div className="h-px bg-white/[0.08]" />

      {/* Per-Camera Channels */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-sm font-semibold text-zinc-100">
            Channel Mixer
          </h3>
          <span className="font-mono-tabular text-[10px] text-zinc-400">
            AFV = Follow Video
          </span>
        </div>

        <div className="space-y-3">
          {channels.map((ch) => {
            const isOnAir = ch.slot === programSlot;
            const effectiveMuted = ch.muted || (ch.afv && !isOnAir);
            return (
              <div
                key={ch.slot}
                className="space-y-1.5 rounded-md border border-white/[0.06] bg-[#181c24] p-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className={`font-mono-tabular text-xs font-semibold ${
                        isOnAir ? 'text-red-400' : 'text-zinc-300'
                      }`}
                    >
                      {ch.label}
                    </span>
                    {isOnAir && (
                      <span className="font-mono-tabular text-[10px] text-red-400">
                        PGM
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onToggleChannelAfv(ch.slot)}
                      className={`rounded border px-2 py-0.5 font-mono-tabular text-[10px] font-medium transition-colors ${
                        ch.afv
                          ? 'border-amber-500/50 bg-amber-600/20 text-amber-300'
                          : 'border-white/10 bg-[#12151b] text-zinc-400'
                      }`}
                    >
                      AFV
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleChannelMute(ch.slot)}
                      aria-label={`Mute ${ch.label}`}
                      className={`rounded border px-2 py-0.5 font-mono-tabular text-[10px] font-medium transition-colors ${
                        ch.muted
                          ? 'border-red-500/50 bg-red-600/20 text-red-300'
                          : 'border-white/10 bg-[#12151b] text-zinc-300'
                      }`}
                    >
                      {ch.muted ? 'MUTE' : 'ON'}
                    </button>
                  </div>
                </div>

                <MeterBar level={ch.level} muted={effectiveMuted} />

                <div className="flex items-center gap-2">
                  <input
                    type="range"
                    min={0}
                    max={1.5}
                    step={0.02}
                    value={ch.gain}
                    onChange={(e) => onSetChannelGain(ch.slot, Number(e.target.value))}
                    className="studio-slider flex-1"
                  />
                  <span className="w-10 text-right font-mono-tabular text-[11px] text-zinc-300">
                    {Math.round(ch.gain * 100)}%
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <div className="h-px bg-white/[0.08]" />

      {/* Master Program Bus */}
      <section className="space-y-2.5 rounded-md border border-white/10 bg-[#181c24] p-3">
        <div className="flex items-center justify-between">
          <span className="font-display text-sm font-semibold text-white">
            Master Output
          </span>
          <button
            type="button"
            onClick={onToggleMasterMute}
            className={`inline-flex min-h-[32px] items-center gap-1.5 rounded px-2.5 py-1 text-[11px] font-semibold transition-colors ${
              masterMuted
                ? 'bg-red-600 text-white'
                : 'border border-white/15 bg-[#20252f] text-zinc-100'
            }`}
          >
            {masterMuted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
            {masterMuted ? 'Muted' : 'Live Audio'}
          </button>
        </div>

        <MeterBar level={masterLevel} muted={masterMuted} />

        <div className="flex items-center gap-2">
          <input
            type="range"
            min={0}
            max={1.5}
            step={0.02}
            value={masterGain}
            onChange={(e) => onSetMasterGain(Number(e.target.value))}
            className="studio-slider flex-1"
          />
          <span className="w-11 text-right font-mono-tabular text-xs font-medium text-zinc-200">
            {Math.round(masterGain * 100)}%
          </span>
        </div>
      </section>
    </div>
  );
};
