import { useCallback, useEffect, useRef, useState } from 'react';
import type { AudioChannelState } from '../types/studio';

interface ChannelNodes {
  sourceNode: MediaStreamAudioSourceNode;
  gainNode: GainNode;
  analyser: AnalyserNode;
  trackId: string;
}

const DEFAULT_CHANNELS: AudioChannelState[] = [
  { slot: 1, label: 'CAM 1', gain: 1.0, muted: false, afv: true, level: 0 },
  { slot: 2, label: 'CAM 2', gain: 1.0, muted: false, afv: true, level: 0 },
  { slot: 3, label: 'CAM 3', gain: 1.0, muted: false, afv: true, level: 0 },
  { slot: 4, label: 'CAM 4', gain: 1.0, muted: false, afv: true, level: 0 },
];

export function useAudioMixer(
  channelStreams: Record<number, MediaStream | null>,
  programSlot: number,
  hostMicStream: MediaStream | null = null,
  hostMicEnabled: boolean = true,
) {
  const [channels, setChannels] = useState<AudioChannelState[]>(DEFAULT_CHANNELS);
  const [masterGain, setMasterGain] = useState<number>(1.0);
  const [masterMuted, setMasterMuted] = useState<boolean>(false);
  const [masterLevel, setMasterLevel] = useState<number>(0);
  const [hostMicLevel, setHostMicLevel] = useState<number>(0);
  const [audioReady, setAudioReady] = useState<boolean>(false);
  const [audioState, setAudioState] = useState<AudioContextState | 'uninitialized'>('uninitialized');
  const [mixedStream, setMixedStream] = useState<MediaStream | null>(null);

  const ctxRef = useRef<AudioContext | null>(null);
  const masterGainRef = useRef<GainNode | null>(null);
  const masterAnalyserRef = useRef<AnalyserNode | null>(null);
  const destRef = useRef<MediaStreamAudioDestinationNode | null>(null);
  const nodesRef = useRef<Map<number, ChannelNodes>>(new Map());
  const micNodeRef = useRef<{
    sourceNode: MediaStreamAudioSourceNode;
    analyser: AnalyserNode;
    gainNode: GainNode | null;
    trackId: string;
    isStandalone: boolean;
  } | null>(null);

  const channelsRef = useRef<AudioChannelState[]>(channels);
  channelsRef.current = channels;
  const programSlotRef = useRef(programSlot);
  programSlotRef.current = programSlot;
  const masterGainValueRef = useRef(masterGain);
  masterGainValueRef.current = masterGain;
  const masterMutedRef = useRef(masterMuted);
  masterMutedRef.current = masterMuted;
  const hostMicEnabledRef = useRef(hostMicEnabled);
  hostMicEnabledRef.current = hostMicEnabled;

  const ensureAudioContext = useCallback(() => {
    if (ctxRef.current) {
      if (ctxRef.current.state === 'suspended') {
        void ctxRef.current.resume().then(() => {
          if (ctxRef.current) setAudioState(ctxRef.current.state);
        });
      } else {
        setAudioState(ctxRef.current.state);
      }
      return ctxRef.current;
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    const ctx = new AudioCtx();
    const mGain = ctx.createGain();
    mGain.gain.value = masterMutedRef.current ? 0 : masterGainValueRef.current;
    const mAnalyser = ctx.createAnalyser();
    mAnalyser.fftSize = 256;
    mAnalyser.smoothingTimeConstant = 0.65;
    const dest = ctx.createMediaStreamDestination();

    mGain.connect(mAnalyser);
    mAnalyser.connect(dest);

    ctx.onstatechange = () => {
      setAudioState(ctx.state);
    };

    ctxRef.current = ctx;
    masterGainRef.current = mGain;
    masterAnalyserRef.current = mAnalyser;
    destRef.current = dest;

    setMixedStream(dest.stream);
    setAudioReady(true);
    setAudioState(ctx.state);
    if (ctx.state === 'suspended') {
      void ctx.resume().then(() => setAudioState(ctx.state));
    }
    return ctx;
  }, []);

  // Synchronous accessor so Go Live / Record never miss the audio track on the first click
  const getMixedAudioStream = useCallback((): MediaStream | null => {
    ensureAudioContext();
    return destRef.current?.stream || null;
  }, [ensureAudioContext]);

  // Wake AudioContext automatically on the first user gesture anywhere (fixes iOS Safari / Chrome silence)
  useEffect(() => {
    const unlock = () => {
      if (ctxRef.current && ctxRef.current.state === 'suspended') {
        void ctxRef.current.resume().then(() => {
          if (ctxRef.current) setAudioState(ctxRef.current.state);
        });
      }
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('touchstart', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('touchstart', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  // Attach/detach per-channel MediaStreams cleanly whenever cameras connect/disconnect
  useEffect(() => {
    const hasAnyAudio =
      Object.values(channelStreams).some((s) => s && s.getAudioTracks().length > 0) ||
      Boolean(hostMicStream && hostMicStream.getAudioTracks().length > 0);
    if (!hasAnyAudio && !ctxRef.current) return;

    const ctx = ensureAudioContext();
    const mGain = masterGainRef.current;
    if (!ctx || !mGain) return;

    for (const slot of [1, 2, 3, 4]) {
      const stream = channelStreams[slot];
      const existing = nodesRef.current.get(slot);
      const audioTrack = stream?.getAudioTracks()[0] || null;
      const trackId = audioTrack?.id || '';

      if (!audioTrack) {
        if (existing) {
          try {
            existing.sourceNode.disconnect();
            existing.gainNode.disconnect();
            existing.analyser.disconnect();
          } catch {
            // ignore
          }
          nodesRef.current.delete(slot);
        }
        continue;
      }

      if (existing && existing.trackId === trackId) {
        continue;
      }

      if (existing) {
        try {
          existing.sourceNode.disconnect();
          existing.gainNode.disconnect();
          existing.analyser.disconnect();
        } catch {
          // ignore
        }
      }

      try {
        const audioOnlyStream = new MediaStream([audioTrack]);
        const sourceNode = ctx.createMediaStreamSource(audioOnlyStream);
        const gainNode = ctx.createGain();
        // Apply exact current gain/mute/AFV immediately on attach (never default to 1.0 when muted!)
        const ch = channelsRef.current.find((c) => c.slot === slot);
        const afvAllow = !ch?.afv || slot === programSlotRef.current;
        gainNode.gain.value = !ch || ch.muted || !afvAllow ? 0 : ch.gain;

        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        analyser.smoothingTimeConstant = 0.65;

        sourceNode.connect(gainNode);
        gainNode.connect(analyser);
        analyser.connect(mGain);

        nodesRef.current.set(slot, { sourceNode, gainNode, analyser, trackId });
      } catch {
        // Browser may reject invalid audio track
      }
    }
  }, [channelStreams, hostMicStream, ensureAudioContext]);

  // Dedicated Host Mic live level monitor (pre-AFV so Mic Test always responds!).
  // If hostMicStream is standalone (not inside any channel slot), also route it into master mix.
  useEffect(() => {
    const audioTrack = hostMicStream?.getAudioTracks()[0] || null;
    const trackId = audioTrack?.id || '';
    const isInChannel = Boolean(
      trackId &&
        Object.values(channelStreams).some((s) =>
          s?.getAudioTracks().some((t) => t.id === trackId),
        ),
    );
    const isStandalone = Boolean(audioTrack && !isInChannel);

    const existing = micNodeRef.current;
    if (!audioTrack) {
      if (existing) {
        try {
          existing.sourceNode.disconnect();
          existing.analyser.disconnect();
          existing.gainNode?.disconnect();
        } catch {
          // ignore
        }
        micNodeRef.current = null;
      }
      setHostMicLevel(0);
      return;
    }

    const ctx = ensureAudioContext();
    const mGain = masterGainRef.current;
    if (!ctx || !mGain) return;

    if (existing && existing.trackId === trackId && existing.isStandalone === isStandalone) {
      if (existing.gainNode) {
        existing.gainNode.gain.setTargetAtTime(
          hostMicEnabledRef.current ? 1 : 0,
          ctx.currentTime,
          0.03,
        );
      }
      return;
    }

    if (existing) {
      try {
        existing.sourceNode.disconnect();
        existing.analyser.disconnect();
        existing.gainNode?.disconnect();
      } catch {
        // ignore
      }
      micNodeRef.current = null;
    }

    try {
      const sourceNode = ctx.createMediaStreamSource(new MediaStream([audioTrack]));
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.6;
      let gainNode: GainNode | null = null;

      sourceNode.connect(analyser);
      if (isStandalone) {
        gainNode = ctx.createGain();
        gainNode.gain.value = hostMicEnabledRef.current ? 1 : 0;
        analyser.connect(gainNode);
        gainNode.connect(mGain);
      }

      micNodeRef.current = { sourceNode, analyser, gainNode, trackId, isStandalone };
    } catch {
      // ignore invalid mic track
    }
  }, [hostMicStream, channelStreams, ensureAudioContext]);

  // Apply host mic mute toggle to standalone mic node
  useEffect(() => {
    const ctx = ctxRef.current;
    const node = micNodeRef.current;
    if (!ctx || !node?.gainNode) return;
    node.gainNode.gain.setTargetAtTime(hostMicEnabled ? 1 : 0, ctx.currentTime, 0.03);
  }, [hostMicEnabled]);

  // Apply channel gains & AFV smoothly
  useEffect(() => {
    const ctx = ctxRef.current;
    if (!ctx) return;
    const now = ctx.currentTime;
    for (const ch of channels) {
      const node = nodesRef.current.get(ch.slot);
      if (!node) continue;
      const afvAllow = !ch.afv || ch.slot === programSlot;
      const target = ch.muted || !afvAllow ? 0 : ch.gain;
      node.gainNode.gain.setTargetAtTime(target, now, 0.04);
    }
  }, [channels, programSlot]);

  // Apply master gain
  useEffect(() => {
    const ctx = ctxRef.current;
    const mGain = masterGainRef.current;
    if (!ctx || !mGain) return;
    mGain.gain.setTargetAtTime(masterMuted ? 0 : masterGain, ctx.currentTime, 0.03);
  }, [masterGain, masterMuted]);

  // Live VU meter sampling from AnalyserNode (real audio energy, zero fake bars)
  useEffect(() => {
    let rafId = 0;
    const buf = new Uint8Array(128);
    let lastUiUpdate = 0;

    const sampleLevel = (analyser: AnalyserNode): number => {
      analyser.getByteTimeDomainData(buf);
      let sumSq = 0;
      for (let i = 0; i < buf.length; i++) {
        const v = (buf[i] - 128) / 128;
        sumSq += v * v;
      }
      const rms = Math.sqrt(sumSq / buf.length);
      return Math.min(1, rms * 3.5);
    };

    const tick = (ts: number) => {
      if (ts - lastUiUpdate > 65) {
        lastUiUpdate = ts;
        if (ctxRef.current && ctxRef.current.state === 'running') {
          const levels: Record<number, number> = {};
          for (const [slot, node] of nodesRef.current.entries()) {
            levels[slot] = sampleLevel(node.analyser);
          }
          setChannels((prev) =>
            prev.map((ch) => ({
              ...ch,
              level: levels[ch.slot] ?? 0,
            })),
          );
          if (masterAnalyserRef.current) {
            setMasterLevel(sampleLevel(masterAnalyserRef.current));
          }
          if (micNodeRef.current) {
            setHostMicLevel(
              hostMicEnabledRef.current ? sampleLevel(micNodeRef.current.analyser) : 0,
            );
          } else {
            setHostMicLevel(0);
          }
        }
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  // Cleanup AudioContext on unmount
  useEffect(() => {
    return () => {
      nodesRef.current.clear();
      micNodeRef.current = null;
      if (ctxRef.current) {
        void ctxRef.current.close();
        ctxRef.current = null;
      }
    };
  }, []);

  const setChannelGain = useCallback(
    (slot: number, gain: number) => {
      ensureAudioContext();
      setChannels((prev) =>
        prev.map((ch) => (ch.slot === slot ? { ...ch, gain } : ch)),
      );
    },
    [ensureAudioContext],
  );

  const toggleChannelMute = useCallback(
    (slot: number) => {
      ensureAudioContext();
      setChannels((prev) =>
        prev.map((ch) => (ch.slot === slot ? { ...ch, muted: !ch.muted } : ch)),
      );
    },
    [ensureAudioContext],
  );

  const toggleChannelAfv = useCallback(
    (slot: number) => {
      ensureAudioContext();
      setChannels((prev) =>
        prev.map((ch) => (ch.slot === slot ? { ...ch, afv: !ch.afv } : ch)),
      );
    },
    [ensureAudioContext],
  );

  return {
    channels,
    masterGain,
    setMasterGain,
    masterMuted,
    setMasterMuted,
    masterLevel,
    hostMicLevel,
    audioReady,
    audioState,
    mixedStream,
    getMixedAudioStream,
    ensureAudioContext,
    setChannelGain,
    toggleChannelMute,
    toggleChannelAfv,
  };
}
