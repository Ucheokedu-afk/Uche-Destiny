import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  Mic,
  MicOff,
  RefreshCw,
  RotateCcw,
  Wifi,
  WifiOff,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';

const ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
];

interface RemoteCameraAppProps {
  initialRoom: string;
  initialSlot: number;
  onExitToSwitcher: () => void;
  exitLabel?: string;
}

export const RemoteCameraApp: React.FC<RemoteCameraAppProps> = ({
  initialRoom,
  initialSlot,
  onExitToSwitcher,
  exitLabel = 'Back',
}) => {
  const [roomCode, setRoomCode] = useState(initialRoom);
  const [slot, setSlot] = useState(initialSlot);
  const [label, setLabel] = useState(`iPhone Cam ${initialSlot}`);
  const [facing, setFacing] = useState<'user' | 'environment'>('environment');
  const [micMuted, setMicMuted] = useState(false);
  const [streaming, setStreaming] = useState(false);
  const [wsConnected, setWsConnected] = useState(false);
  const [hostOnline, setHostOnline] = useState(false);
  const [peerState, setPeerState] = useState<string>('idle');
  const [tally, setTally] = useState<'standby' | 'preview' | 'program'>('standby');
  const [isShowLive, setIsShowLive] = useState(false);
  const [zoom, setZoom] = useState<number>(1);
  const [digitalZoom, setDigitalZoom] = useState<number>(1);
  const [error, setError] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const clientIdRef = useRef<string>(`cam-${Math.random().toString(36).slice(2, 9)}`);
  const wakeLockRef = useRef<{ release: () => Promise<void> } | null>(null);
  const slotRef = useRef(slot);
  slotRef.current = slot;

  const zoomRef = useRef(1);
  const digitalZoomRef = useRef(1);
  const hwZoomRangeRef = useRef<{ min: number; max: number } | null>(null);
  const zoomCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const zoomStreamRef = useRef<MediaStream | null>(null);
  const zoomRafRef = useRef<number>(0);

  const stopZoomCanvas = useCallback(() => {
    if (zoomRafRef.current) {
      window.cancelAnimationFrame(zoomRafRef.current);
      zoomRafRef.current = 0;
    }
    if (zoomStreamRef.current) {
      zoomStreamRef.current.getTracks().forEach((t) => t.stop());
      zoomStreamRef.current = null;
    }
  }, []);

  const ensureZoomCanvasTrack = useCallback((): MediaStreamTrack | null => {
    const video = videoRef.current;
    if (!video) return null;

    if (!zoomCanvasRef.current) {
      zoomCanvasRef.current = document.createElement('canvas');
    }
    const canvas = zoomCanvasRef.current;
    const width = video.videoWidth || 1280;
    const height = video.videoHeight || 720;
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }

    if (!zoomRafRef.current) {
      const renderLoop = () => {
        const v = videoRef.current;
        const c = zoomCanvasRef.current;
        if (v && c && v.readyState >= 2 && v.videoWidth > 0 && v.videoHeight > 0) {
          if (c.width !== v.videoWidth || c.height !== v.videoHeight) {
            c.width = v.videoWidth;
            c.height = v.videoHeight;
          }
          const ctx = c.getContext('2d');
          if (ctx) {
            const z = Math.max(1, digitalZoomRef.current);
            const sw = v.videoWidth / z;
            const sh = v.videoHeight / z;
            const sx = (v.videoWidth - sw) / 2;
            const sy = (v.videoHeight - sh) / 2;
            ctx.drawImage(v, sx, sy, sw, sh, 0, 0, c.width, c.height);
          }
        }
        zoomRafRef.current = window.requestAnimationFrame(renderLoop);
      };
      zoomRafRef.current = window.requestAnimationFrame(renderLoop);
    }

    if (!zoomStreamRef.current) {
      zoomStreamRef.current = canvas.captureStream(30);
    }
    return zoomStreamRef.current.getVideoTracks()[0] || null;
  }, []);

  const applyCameraZoom = useCallback(
    async (rawZoom: number) => {
      const targetZoom = Math.min(6, Math.max(1, Math.round(rawZoom * 10) / 10));
      zoomRef.current = targetZoom;
      setZoom(targetZoom);

      const rawStream = streamRef.current;
      const rawVideoTrack = rawStream?.getVideoTracks()[0] || null;
      let remainder = targetZoom;

      // Prefer native hardware/sensor zoom when exposed by the mobile browser
      const hwRange = hwZoomRangeRef.current;
      if (rawVideoTrack && hwRange) {
        const hwTarget = Math.min(hwRange.max, Math.max(hwRange.min, targetZoom));
        try {
          await rawVideoTrack.applyConstraints({
            advanced: [{ zoom: hwTarget } as MediaTrackConstraintSet],
          });
          remainder = hwTarget > 0 ? targetZoom / hwTarget : targetZoom;
        } catch {
          remainder = targetZoom;
        }
      }

      if (remainder < 1.01) remainder = 1;
      digitalZoomRef.current = remainder;
      setDigitalZoom(remainder);

      const videoSender = pcRef.current
        ?.getSenders()
        .find((s) => s.track?.kind === 'video');

      if (remainder > 1.01 && rawVideoTrack) {
        const zoomedTrack = ensureZoomCanvasTrack();
        if (videoSender && zoomedTrack && videoSender.track !== zoomedTrack) {
          await videoSender.replaceTrack(zoomedTrack).catch(() => {});
        }
      } else {
        if (videoSender && rawVideoTrack && videoSender.track !== rawVideoTrack) {
          await videoSender.replaceTrack(rawVideoTrack).catch(() => {});
        }
        stopZoomCanvas();
      }
    },
    [ensureZoomCanvasTrack, stopZoomCanvas],
  );

  const stopPeer = useCallback(() => {
    if (pcRef.current) {
      pcRef.current.onicecandidate = null;
      pcRef.current.onconnectionstatechange = null;
      pcRef.current.close();
      pcRef.current = null;
    }
    setPeerState('idle');
  }, []);

  const createAndSendOffer = useCallback(async () => {
    const ws = wsRef.current;
    const localStream = streamRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN || !localStream) return;

    stopPeer();

    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    pcRef.current = pc;

    const rawVideoTrack = localStream.getVideoTracks()[0];
    const outgoingVideo =
      digitalZoomRef.current > 1.01 ? ensureZoomCanvasTrack() || rawVideoTrack : rawVideoTrack;
    if (outgoingVideo) {
      pc.addTrack(outgoingVideo, localStream);
    }
    localStream.getAudioTracks().forEach((track) => {
      pc.addTrack(track, localStream);
    });

    pc.onicecandidate = (event) => {
      if (event.candidate && wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(
          JSON.stringify({
            type: 'signal:ice',
            payload: event.candidate.toJSON(),
          }),
        );
      }
    };

    pc.onconnectionstatechange = () => {
      setPeerState(pc.connectionState);
    };

    try {
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      ws.send(
        JSON.stringify({
          type: 'signal:offer',
          slot: slotRef.current,
          payload: offer,
        }),
      );
    } catch {
      setError('Failed to negotiate camera stream with the switcher.');
    }
  }, [ensureZoomCanvasTrack, stopPeer]);

  const acquireCamera = useCallback(
    async (targetFacing: 'user' | 'environment') => {
      setError(null);
      if (!navigator.mediaDevices?.getUserMedia) {
        setError('Camera access requires HTTPS on iPhone Safari or Chrome.');
        return null;
      }

      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }

      try {
        let newStream: MediaStream;
        try {
          newStream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: { ideal: targetFacing },
              width: { ideal: 1280, max: 1920 },
              height: { ideal: 720, max: 1080 },
              frameRate: { ideal: 30, max: 30 },
            },
            audio: { echoCancellation: true, noiseSuppression: true },
          });
        } catch {
          newStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
        }

        newStream.getAudioTracks().forEach((t) => {
          t.enabled = !micMuted;
        });

        streamRef.current = newStream;
        const videoTrack = newStream.getVideoTracks()[0];
        if (videoTrack && typeof videoTrack.getCapabilities === 'function') {
          const caps = videoTrack.getCapabilities() as MediaTrackCapabilities & {
            zoom?: { min?: number; max?: number };
          };
          if (caps.zoom && typeof caps.zoom.max === 'number' && caps.zoom.max > 1) {
            hwZoomRangeRef.current = {
              min: typeof caps.zoom.min === 'number' ? caps.zoom.min : 1,
              max: caps.zoom.max,
            };
          } else {
            hwZoomRangeRef.current = null;
          }
        } else {
          hwZoomRangeRef.current = null;
        }

        if (videoRef.current) {
          videoRef.current.srcObject = newStream;
          await videoRef.current.play().catch(() => {});
        }
        return newStream;
      } catch (err) {
        setError(
          err instanceof Error
            ? err.name === 'NotAllowedError'
              ? 'Camera permission denied. Allow camera & mic access in browser settings.'
              : err.message
            : 'Could not open phone camera.',
        );
        return null;
      }
    },
    [micMuted],
  );

  // Request screen wake lock so the iPhone doesn't dim/sleep during live broadcast
  const requestWakeLock = useCallback(async () => {
    try {
      const nav = navigator as unknown as {
        wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
      };
      if (nav.wakeLock) {
        wakeLockRef.current = await nav.wakeLock.request('screen');
      }
    } catch {
      // Optional API
    }
  }, []);

  const connectAndStream = useCallback(async () => {
    const camStream = await acquireCamera(facing);
    if (!camStream) return;
    await requestWakeLock();
    setStreaming(true);

    if (wsRef.current) {
      wsRef.current.close();
    }

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${protocol}//${window.location.host}/ws/studio`);
    wsRef.current = ws;

    ws.onopen = () => {
      setWsConnected(true);
      ws.send(
        JSON.stringify({
          type: 'join',
          role: 'camera',
          room: roomCode,
          clientId: clientIdRef.current,
          slot,
          label,
          facing,
        }),
      );
    };

    ws.onmessage = async (event) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(event.data);
      } catch {
        return;
      }
      const type = String(msg.type || '');

      if (type === 'joined') {
        const online = Boolean(msg.hostOnline);
        setHostOnline(online);
        const t = msg.tally as { programSlot: number; previewSlot: number; isLive: boolean } | undefined;
        if (t) {
          setIsShowLive(t.isLive);
          setTally(
            t.programSlot === slotRef.current
              ? 'program'
              : t.previewSlot === slotRef.current
                ? 'preview'
                : 'standby',
          );
        }
        if (online) {
          await createAndSendOffer();
        }
      } else if (type === 'host:ready') {
        setHostOnline(true);
        await createAndSendOffer();
      } else if (type === 'host:offline') {
        setHostOnline(false);
        setTally('standby');
        stopPeer();
      } else if (type === 'tally:update') {
        const t = msg.tally as { programSlot: number; previewSlot: number; isLive: boolean } | undefined;
        if (t) {
          setIsShowLive(t.isLive);
          setTally(
            t.programSlot === slotRef.current
              ? 'program'
              : t.previewSlot === slotRef.current
                ? 'preview'
                : 'standby',
          );
        }
      } else if (type === 'signal:answer') {
        if (pcRef.current && msg.payload) {
          try {
            await pcRef.current.setRemoteDescription(
              new RTCSessionDescription(msg.payload as RTCSessionDescriptionInit),
            );
          } catch {
            // ignore
          }
        }
      } else if (type === 'signal:ice') {
        if (pcRef.current && msg.payload) {
          try {
            await pcRef.current.addIceCandidate(
              new RTCIceCandidate(msg.payload as RTCIceCandidateInit),
            );
          } catch {
            // ignore
          }
        }
      }
    };

    ws.onclose = () => {
      setWsConnected(false);
      setHostOnline(false);
      stopPeer();
    };
  }, [acquireCamera, createAndSendOffer, facing, label, requestWakeLock, roomCode, slot, stopPeer]);

  const handleStop = useCallback(() => {
    stopPeer();
    stopZoomCanvas();
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (wakeLockRef.current) {
      void wakeLockRef.current.release().catch(() => {});
      wakeLockRef.current = null;
    }
    hwZoomRangeRef.current = null;
    zoomRef.current = 1;
    digitalZoomRef.current = 1;
    setZoom(1);
    setDigitalZoom(1);
    setStreaming(false);
    setWsConnected(false);
    setHostOnline(false);
    setTally('standby');
  }, [stopPeer, stopZoomCanvas]);

  const handleFlipLens = async () => {
    const nextFacing = facing === 'user' ? 'environment' : 'user';
    setFacing(nextFacing);
    if (streaming) {
      const nextStream = await acquireCamera(nextFacing);
      if (nextStream && pcRef.current) {
        const nextVideo = nextStream.getVideoTracks()[0];
        const nextAudio = nextStream.getAudioTracks()[0];
        const videoSender = pcRef.current.getSenders().find((s) => s.track?.kind === 'video');
        if (videoSender && nextVideo) {
          await videoSender.replaceTrack(nextVideo);
        }
        const audioSender = pcRef.current.getSenders().find((s) => s.track?.kind === 'audio');
        if (audioSender && nextAudio) {
          await audioSender.replaceTrack(nextAudio);
        }
        if (zoomRef.current > 1.01) {
          await applyCameraZoom(zoomRef.current);
        }
        wsRef.current?.send(
          JSON.stringify({ type: 'camera:update', facing: nextFacing, label, slot }),
        );
      }
    }
  };

  const handleToggleMic = () => {
    setMicMuted((prev) => {
      const next = !prev;
      if (streamRef.current) {
        streamRef.current.getAudioTracks().forEach((t) => {
          t.enabled = !next;
        });
      }
      return next;
    });
  };

  useEffect(() => {
    return () => {
      handleStop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const tallyBorder =
    tally === 'program'
      ? 'ring-8 ring-inset ring-red-600'
      : tally === 'preview'
        ? 'ring-8 ring-inset ring-emerald-500'
        : 'ring-1 ring-inset ring-white/10';

  return (
    <div className={`relative flex h-dvh w-full flex-col overflow-hidden bg-black text-white ${tallyBorder}`}>
      {/* Full-Screen Live Camera Viewfinder */}
      <video
        ref={videoRef}
        playsInline
        muted
        autoPlay
        style={{
          transform: `${facing === 'user' ? 'scaleX(-1) ' : ''}scale(${digitalZoom})`,
          transformOrigin: 'center center',
        }}
        className={`absolute inset-0 h-full w-full object-cover transition-transform duration-100 ${
          streaming ? 'opacity-100' : 'opacity-0'
        }`}
      />

      {/* Setup overlay before starting stream */}
      {!streaming && (
        <div className="relative z-20 flex flex-1 flex-col items-center justify-center bg-[#0b0d10] p-6">
          <div className="w-full max-w-sm space-y-5">
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={onExitToSwitcher}
                className="inline-flex min-h-[40px] items-center gap-1.5 text-xs text-zinc-400 hover:text-white"
              >
                <ArrowLeft className="h-4 w-4" /> {exitLabel}
              </button>
              <span className="font-mono-tabular text-xs text-sky-400">DLS Sender</span>
            </div>

            <div>
              <h1 className="font-display text-2xl font-bold tracking-tight text-white">
                Camera Sender
              </h1>
              <p className="mt-1 text-sm text-zinc-400">
                Send this device&apos;s camera and mic directly to the Dxtiny Live Studio switcher.
              </p>
            </div>

            <div className="space-y-3 rounded-lg border border-white/10 bg-[#12151b] p-4">
              <label className="block text-xs text-zinc-400">
                Room Code
                <input
                  type="text"
                  value={roomCode}
                  onChange={(e) => setRoomCode(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ''))}
                  className="mt-1 w-full rounded border border-white/10 bg-[#181c24] px-3 py-2.5 font-mono-tabular text-sm text-white outline-none focus:border-amber-500"
                />
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="block text-xs text-zinc-400">
                  Camera Slot
                  <select
                    value={slot}
                    onChange={(e) => {
                      const next = Number(e.target.value);
                      setSlot(next);
                      setLabel(`iPhone Cam ${next}`);
                    }}
                    className="mt-1 w-full rounded border border-white/10 bg-[#181c24] px-3 py-2.5 text-sm text-white outline-none"
                  >
                    {[1, 2, 3, 4].map((n) => (
                      <option key={n} value={n}>
                        CAM {n}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block text-xs text-zinc-400">
                  Lens
                  <select
                    value={facing}
                    onChange={(e) => setFacing(e.target.value as 'user' | 'environment')}
                    className="mt-1 w-full rounded border border-white/10 bg-[#181c24] px-3 py-2.5 text-sm text-white outline-none"
                  >
                    <option value="environment">Rear</option>
                    <option value="user">Front Selfie</option>
                  </select>
                </label>
              </div>

              <label className="block text-xs text-zinc-400">
                Camera Name
                <input
                  type="text"
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  className="mt-1 w-full rounded border border-white/10 bg-[#181c24] px-3 py-2.5 text-sm text-white outline-none focus:border-amber-500"
                />
              </label>
            </div>

            {error && (
              <p className="rounded border border-red-500/40 bg-red-950/50 px-3 py-2.5 text-xs text-red-200">
                {error}
              </p>
            )}

            <button
              type="button"
              onClick={connectAndStream}
              className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-lg bg-amber-600 px-4 py-3 text-sm font-semibold text-zinc-950 hover:bg-amber-500 active:scale-[0.98] transition-all"
            >
              <Camera className="h-4 w-4" />
              Start Sending to CAM {slot}
            </button>
          </div>
        </div>
      )}

      {/* Active Tally HUD */}
      {streaming && (
        <>
          <div className="relative z-10 flex items-center justify-between bg-gradient-to-b from-black/80 to-transparent px-4 pt-safe pb-4">
            <div className="flex items-center gap-2">
              <span
                className={`rounded px-2.5 py-1 font-mono-tabular text-xs font-bold tracking-wider ${
                  tally === 'program'
                    ? 'bg-red-600 text-white'
                    : tally === 'preview'
                      ? 'bg-emerald-600 text-white'
                      : 'bg-zinc-900/90 text-zinc-300'
                }`}
              >
                {tally === 'program'
                  ? isShowLive
                    ? 'ON AIR · LIVE'
                    : 'PROGRAM'
                  : tally === 'preview'
                    ? 'PREVIEW'
                    : 'STANDBY'}
              </span>
              <span className="font-mono-tabular text-xs text-zinc-200">
                CAM {slot} · {roomCode}
              </span>
            </div>

            <div className="flex items-center gap-1.5 font-mono-tabular text-[11px] text-zinc-200">
              {wsConnected && hostOnline ? (
                <>
                  <Wifi className="h-3.5 w-3.5 text-emerald-400" />
                  <span>{peerState === 'connected' ? 'Connected' : peerState}</span>
                </>
              ) : (
                <>
                  <WifiOff className="h-3.5 w-3.5 text-amber-400" />
                  <span>{wsConnected ? 'Waiting Host' : 'Offline'}</span>
                </>
              )}
            </div>
          </div>

          <div className="mt-auto relative z-10 flex flex-col gap-2 bg-gradient-to-t from-black/90 via-black/65 to-transparent px-3 pt-6 pb-safe">
            {/* Compact 1x-6x Sender Camera Zoom Bar */}
            <div className="flex flex-nowrap items-center gap-1.5 rounded-md border border-white/15 bg-black/70 px-2 py-1.5 backdrop-blur-sm">
              <button
                type="button"
                aria-label="Zoom out camera"
                onClick={() => void applyCameraZoom(zoom - 0.5)}
                className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded border border-white/15 bg-zinc-900/90 text-white active:scale-95"
              >
                <ZoomOut className="h-3.5 w-3.5" />
              </button>
              <input
                type="range"
                aria-label="Sender camera zoom level"
                min={1}
                max={6}
                step={0.1}
                value={zoom}
                onChange={(e) => void applyCameraZoom(Number(e.target.value))}
                className="studio-slider min-w-[60px] flex-1"
              />
              <button
                type="button"
                aria-label="Zoom in camera"
                onClick={() => void applyCameraZoom(zoom + 0.5)}
                className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded border border-white/15 bg-zinc-900/90 text-white active:scale-95"
              >
                <ZoomIn className="h-3.5 w-3.5" />
              </button>
              <span className="w-8 shrink-0 text-right font-mono-tabular text-[11px] font-semibold text-white">
                {zoom.toFixed(1)}x
              </span>
              <div className="flex shrink-0 items-center gap-0.5">
                {[1, 2, 4, 6].map((preset) => {
                  const active = Math.abs(zoom - preset) < 0.06;
                  return (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => void applyCameraZoom(preset)}
                      className={`rounded px-1.5 py-0.5 font-mono-tabular text-[10px] font-semibold transition-colors ${
                        active ? 'bg-amber-500 text-zinc-950' : 'bg-white/10 text-zinc-200 hover:bg-white/20'
                      }`}
                    >
                      {preset}x
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={handleToggleMic}
                className={`flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-lg border text-xs font-semibold transition-colors ${
                  micMuted
                    ? 'border-red-500/50 bg-red-950/80 text-red-100'
                    : 'border-white/20 bg-black/60 text-white'
                }`}
              >
                {micMuted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                {micMuted ? 'Muted' : 'Mic On'}
              </button>

              <button
                type="button"
                onClick={handleFlipLens}
                className="flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-white/20 bg-black/60 text-xs font-semibold text-white"
              >
                <RotateCcw className="h-4 w-4" />
                Flip
              </button>

              <button
                type="button"
                onClick={createAndSendOffer}
                aria-label="Reconnect camera"
                className="flex min-h-[42px] min-w-[42px] items-center justify-center rounded-lg border border-white/20 bg-black/60 text-white"
              >
                <RefreshCw className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={handleStop}
                className="flex min-h-[42px] items-center justify-center rounded-lg bg-red-600 px-3.5 text-xs font-semibold text-white"
              >
                Disconnect
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
