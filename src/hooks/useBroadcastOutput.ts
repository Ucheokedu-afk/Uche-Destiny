import { useCallback, useEffect, useRef, useState } from 'react';
import type { BroadcastConfig, BroadcastState, BroadcastStats } from '../types/studio';

function pickSupportedMimeType(): string {
  const candidates = [
    'video/webm;codecs=h264,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm;codecs=vp9,opus',
    'video/webm',
  ];
  for (const type of candidates) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(type)) {
      return type;
    }
  }
  return '';
}

function pickRecordingMimeType(): { mimeType: string; ext: 'mp4' | 'webm' } {
  const mp4Candidates = [
    'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
    'video/mp4;codecs=avc1,mp4a.40.2',
    'video/mp4;codecs=h264,aac',
    'video/mp4',
  ];
  for (const type of mp4Candidates) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(type)) {
      return { mimeType: type, ext: 'mp4' };
    }
  }
  const webm = pickSupportedMimeType();
  return { mimeType: webm, ext: 'webm' };
}

export function useBroadcastOutput(
  programCanvasRef: React.RefObject<HTMLCanvasElement | null>,
  getMixedAudioStream: () => MediaStream | null,
  ensureAudioContext: () => AudioContext | null,
) {
  const [broadcastState, setBroadcastState] = useState<BroadcastState>('idle');
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [stats, setStats] = useState<BroadcastStats>({
    frames: 0,
    fps: 0,
    bitrate: '0kbits/s',
    time: '00:00:00',
  });
  const [isRecording, setIsRecording] = useState(false);
  const [recordingDurationSec, setRecordingDurationSec] = useState(0);
  const [lastRecordingUrl, setLastRecordingUrl] = useState<string | null>(null);
  const [lastRecordingExt, setLastRecordingExt] = useState<'mp4' | 'webm'>('mp4');
  const [lastRecordingMessage, setLastRecordingMessage] = useState<string>('');
  const [liveDurationSec, setLiveDurationSec] = useState(0);

  const wsRef = useRef<WebSocket | null>(null);
  const streamRecorderRef = useRef<MediaRecorder | null>(null);
  const localRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const lastRecordingBlobRef = useRef<Blob | null>(null);
  const lastRecordingUrlRef = useRef<string | null>(null);
  const lastRecordingMimeRef = useRef<string>('video/mp4');
  const lastRecordingExtRef = useRef<'mp4' | 'webm'>('mp4');
  const liveTimerRef = useRef<number | null>(null);
  const recTimerRef = useRef<number | null>(null);

  const buildCombinedStream = useCallback(
    (fps: number): MediaStream | null => {
      const canvas = programCanvasRef.current;
      if (!canvas) return null;
      ensureAudioContext();

      const canvasStream = canvas.captureStream(fps);
      const tracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];

      const audioStream = getMixedAudioStream();
      if (audioStream) {
        audioStream.getAudioTracks().forEach((t) => tracks.push(t));
      }

      return new MediaStream(tracks);
    },
    [programCanvasRef, getMixedAudioStream, ensureAudioContext],
  );

  const stopBroadcast = useCallback(() => {
    if (streamRecorderRef.current && streamRecorderRef.current.state !== 'inactive') {
      try {
        streamRecorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    streamRecorderRef.current = null;

    if (wsRef.current) {
      if (wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'stop' }));
      }
      wsRef.current.close();
      wsRef.current = null;
    }

    if (liveTimerRef.current) {
      window.clearInterval(liveTimerRef.current);
      liveTimerRef.current = null;
    }

    setBroadcastState('stopped');
    setStatusMessage('Broadcast stopped.');
  }, []);

  const startBroadcast = useCallback(
    async (config: BroadcastConfig, streamKey: string) => {
      const combined = buildCombinedStream(config.fps);
      if (!combined) {
        setBroadcastState('error');
        setStatusMessage('Program output canvas is not ready yet.');
        return;
      }

      let activeRtmpUrl = config.rtmpUrl;
      let activeStreamKey = streamKey.trim();

      setBroadcastState('connecting');
      setLiveDurationSec(0);

      // When broadcasting to Facebook without a manual stream key, create the live video
      // through the server-side Meta Graph API route so Public (EVERYONE) / Only me (SELF) is enforced.
      if (config.target !== 'custom-rtmp' && !activeStreamKey) {
        setStatusMessage(
          `Creating ${config.privacy === 'EVERYONE' ? 'Public' : 'Only me'} Facebook Live session...`,
        );
        try {
          const resp = await fetch('/api/facebook/create-live', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              title: config.title,
              description: config.description,
              privacy: config.privacy === 'EVERYONE' ? 'EVERYONE' : 'SELF',
            }),
          });
          const data = (await resp.json()) as {
            rtmpUrl?: string;
            streamKey?: string;
            error?: string;
          };
          if (!resp.ok || !data.rtmpUrl || !data.streamKey) {
            setBroadcastState('error');
            setStatusMessage(
              data.error ||
                'Unable to create Facebook Live video with the selected privacy setting.',
            );
            return;
          }
          activeRtmpUrl = data.rtmpUrl;
          activeStreamKey = data.streamKey;
        } catch (err) {
          setBroadcastState('error');
          setStatusMessage(
            err instanceof Error
              ? err.message
              : 'Network error contacting Facebook Live setup endpoint.',
          );
          return;
        }
      }

      const [widthStr, heightStr] = config.resolution.split('x');
      const width = Number(widthStr) || 1280;
      const height = Number(heightStr) || 720;

      setStatusMessage('Connecting to RTMP relay encoder...');

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${protocol}//${window.location.host}/ws/rtmp`);
      ws.binaryType = 'arraybuffer';
      wsRef.current = ws;

      ws.onopen = () => {
        const hasAudio = combined.getAudioTracks().length > 0;
        ws.send(
          JSON.stringify({
            type: 'start',
            rtmpUrl: activeRtmpUrl,
            streamKey: activeStreamKey,
            width,
            height,
            fps: config.fps,
            videoBitrateKbps: config.videoBitrateKbps,
            audioBitrateKbps: config.audioBitrateKbps,
            hasAudio,
          }),
        );

        const mimeType = pickSupportedMimeType();
        try {
          const recorder = new MediaRecorder(combined, {
            ...(mimeType ? { mimeType } : {}),
            videoBitsPerSecond: config.videoBitrateKbps * 1000,
            audioBitsPerSecond: config.audioBitrateKbps * 1000,
          });
          streamRecorderRef.current = recorder;

          recorder.ondataavailable = async (e) => {
            if (e.data && e.data.size > 0 && ws.readyState === WebSocket.OPEN) {
              const buffer = await e.data.arrayBuffer();
              if (ws.readyState === WebSocket.OPEN) {
                ws.send(buffer);
              }
            }
          };

          recorder.start(500);

          liveTimerRef.current = window.setInterval(() => {
            setLiveDurationSec((s) => s + 1);
          }, 1000);
        } catch (err) {
          setBroadcastState('error');
          setStatusMessage(
            err instanceof Error
              ? `MediaRecorder error: ${err.message}`
              : 'Unable to encode program stream in this browser.',
          );
          ws.close();
        }
      };

      ws.onmessage = (event) => {
        let msg: Record<string, unknown>;
        try {
          msg = JSON.parse(String(event.data));
        } catch {
          return;
        }
        if (msg.type === 'rtmp:status') {
          const state = String(msg.state || 'idle') as BroadcastState;
          setBroadcastState(state);
          if (msg.message) setStatusMessage(String(msg.message));
          if (state === 'error' || state === 'stopped') {
            if (streamRecorderRef.current && streamRecorderRef.current.state !== 'inactive') {
              try {
                streamRecorderRef.current.stop();
              } catch {
                // ignore
              }
            }
            if (liveTimerRef.current) {
              window.clearInterval(liveTimerRef.current);
              liveTimerRef.current = null;
            }
          }
        } else if (msg.type === 'rtmp:stats') {
          setStats({
            frames: Number(msg.frames || 0),
            fps: Number(msg.fps || 0),
            bitrate: String(msg.bitrate || '0kbits/s'),
            time: String(msg.time || '00:00:00'),
          });
        }
      };

      ws.onerror = () => {
        setBroadcastState('error');
        setStatusMessage('Unable to reach broadcast relay WebSocket.');
      };

      ws.onclose = () => {
        if (liveTimerRef.current) {
          window.clearInterval(liveTimerRef.current);
          liveTimerRef.current = null;
        }
      };
    },
    [buildCombinedStream],
  );

  const triggerDownload = useCallback(() => {
    const url = lastRecordingUrlRef.current;
    if (!url) return;
    const ext = lastRecordingExtRef.current;
    const a = document.createElement('a');
    a.href = url;
    a.download = `dxtiny-live-${Date.now()}.${ext}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }, []);

  const saveRecordingToGallery = useCallback(async () => {
    const blob = lastRecordingBlobRef.current;
    if (!blob) return;
    const ext = lastRecordingExtRef.current;
    const mimeType = lastRecordingMimeRef.current || (ext === 'mp4' ? 'video/mp4' : 'video/webm');
    const fileName = `dxtiny-live-${new Date().toISOString().replace(/[:.]/g, '-')}.${ext}`;
    const file = new File([blob], fileName, { type: mimeType });

    const nav = navigator as Navigator & {
      canShare?: (data?: ShareData) => boolean;
    };

    if (typeof nav.share === 'function' && nav.canShare?.({ files: [file] })) {
      try {
        await nav.share({
          files: [file],
          title: 'Dxtiny Live Studio Recording',
        });
        setLastRecordingMessage(
          ext === 'mp4'
            ? 'Opened share sheet — tap "Save Video" to store it in Photos / Gallery.'
            : 'Shared recording.',
        );
        return;
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
          return;
        }
        // Fall through to file download if share sheet fails
      }
    }

    triggerDownload();
    setLastRecordingMessage(
      ext === 'mp4'
        ? 'Downloaded MP4 video to your device.'
        : 'Downloaded WebM video (your browser does not record MP4 directly).',
    );
  }, [triggerDownload]);

  const startLocalRecording = useCallback(() => {
    const combined = buildCombinedStream(30);
    if (!combined) return;
    if (lastRecordingUrlRef.current) {
      URL.revokeObjectURL(lastRecordingUrlRef.current);
      lastRecordingUrlRef.current = null;
      setLastRecordingUrl(null);
    }
    lastRecordingBlobRef.current = null;
    recordedChunksRef.current = [];
    setRecordingDurationSec(0);
    setLastRecordingMessage('');

    const { mimeType, ext } = pickRecordingMimeType();
    lastRecordingMimeRef.current = mimeType || (ext === 'mp4' ? 'video/mp4' : 'video/webm');
    lastRecordingExtRef.current = ext;
    setLastRecordingExt(ext);

    let recorder: MediaRecorder;
    try {
      recorder = new MediaRecorder(combined, {
        ...(mimeType ? { mimeType } : {}),
        videoBitsPerSecond: 4_000_000,
      });
    } catch {
      recorder = new MediaRecorder(combined);
    }
    localRecorderRef.current = recorder;

    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) {
        recordedChunksRef.current.push(e.data);
      }
    };

    recorder.onstop = () => {
      const resolvedMime =
        recorder.mimeType || lastRecordingMimeRef.current || 'video/mp4';
      const resolvedExt: 'mp4' | 'webm' = resolvedMime.includes('mp4') ? 'mp4' : 'webm';
      const blob = new Blob(recordedChunksRef.current, { type: resolvedMime });
      const url = URL.createObjectURL(blob);
      lastRecordingBlobRef.current = blob;
      lastRecordingUrlRef.current = url;
      lastRecordingMimeRef.current = resolvedMime;
      lastRecordingExtRef.current = resolvedExt;
      setLastRecordingExt(resolvedExt);
      setLastRecordingUrl(url);
      setLastRecordingMessage(
        resolvedExt === 'mp4'
          ? 'Ready in MP4 — tap "Save to Photos" and choose Save Video.'
          : 'Ready in WebM — tap Save to download to your device.',
      );
      setIsRecording(false);
      if (recTimerRef.current) {
        window.clearInterval(recTimerRef.current);
        recTimerRef.current = null;
      }
    };

    recorder.start(1000);
    setIsRecording(true);
    recTimerRef.current = window.setInterval(() => {
      setRecordingDurationSec((s) => s + 1);
    }, 1000);
  }, [buildCombinedStream]);

  const stopLocalRecording = useCallback(() => {
    if (localRecorderRef.current && localRecorderRef.current.state !== 'inactive') {
      localRecorderRef.current.stop();
    }
  }, []);

  // Only clean up sockets/timers/object URLs on actual unmount (never on recording state change!)
  useEffect(() => {
    return () => {
      if (wsRef.current) wsRef.current.close();
      if (liveTimerRef.current) window.clearInterval(liveTimerRef.current);
      if (recTimerRef.current) window.clearInterval(recTimerRef.current);
      if (lastRecordingUrlRef.current) URL.revokeObjectURL(lastRecordingUrlRef.current);
    };
  }, []);

  return {
    broadcastState,
    statusMessage,
    stats,
    liveDurationSec,
    isRecording,
    recordingDurationSec,
    lastRecordingUrl,
    lastRecordingExt,
    lastRecordingMessage,
    startBroadcast,
    stopBroadcast,
    startLocalRecording,
    stopLocalRecording,
    saveRecordingToGallery,
    downloadRecording: triggerDownload,
  };
}
