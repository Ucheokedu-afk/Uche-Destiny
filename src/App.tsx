import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  Layers,
  Maximize2,
  Radio,
  SlidersHorizontal,
  Volume2,
  Video,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { AudioMixerPanel } from './components/AudioMixerPanel';
import { BroadcastPanel } from './components/BroadcastPanel';
import { FullscreenModal } from './components/FullscreenModal';
import { GraphicsPanel } from './components/GraphicsPanel';
import { MonitorView } from './components/MonitorView';
import { ProgramCompositor } from './components/ProgramCompositor';
import { PWAInstallButton } from './components/PWAInstallButton';
import { RemoteCameraApp } from './components/RemoteCameraApp';
import { RoleSelectorScreen } from './components/RoleSelectorScreen';
import { SourcesPanel } from './components/SourcesPanel';
import { SwitcherDeck } from './components/SwitcherDeck';
import { useAudioMixer } from './hooks/useAudioMixer';
import { useBroadcastOutput } from './hooks/useBroadcastOutput';
import { useBuiltInCamera } from './hooks/useBuiltInCamera';
import { useWebRTCStudio } from './hooks/useWebRTCStudio';
import type {
  BroadcastCapabilities,
  CameraSlot,
  ControlTab,
  LogoConfig,
  LowerThirdConfig,
  PhotoOverlaySlot,
  PipConfig,
  TextOverlayConfig,
  TransitionStyle,
} from './types/studio';
import {
  STUDIO_ASSETS,
  loadStudioPresets,
  saveStudioPresets,
} from './utils/studioStorage';

function formatClock(date: Date): string {
  return date.toTimeString().slice(0, 8);
}

interface CameraZoomBarProps {
  label: string;
  slotNumber: number;
  value: number;
  tone: 'preview' | 'program';
  onChange: (nextZoom: number) => void;
}

const CameraZoomBar: React.FC<CameraZoomBarProps> = ({
  label,
  slotNumber,
  value,
  tone,
  onChange,
}) => {
  const accentText = tone === 'program' ? 'text-red-400' : 'text-emerald-400';
  const activePreset = tone === 'program' ? 'bg-red-600 text-white' : 'bg-emerald-600 text-white';

  return (
    <div className="flex flex-nowrap items-center gap-1.5 rounded border border-white/[0.08] bg-[#12151b] px-2 py-1">
      <span className={`hidden font-mono-tabular text-[9px] font-semibold tracking-wide sm:inline ${accentText}`}>
        {label}
      </span>
      <button
        type="button"
        aria-label={`Zoom out ${tone} camera`}
        onClick={() => onChange(value - 0.25)}
        className="inline-flex h-5.5 w-5.5 shrink-0 items-center justify-center rounded border border-white/10 bg-[#181c24] text-zinc-200 hover:border-white/25 hover:text-white active:scale-95"
      >
        <ZoomOut className="h-3 w-3" />
      </button>
      <input
        type="range"
        aria-label={`${tone === 'program' ? 'Program' : 'Preview'} zoom level for camera ${slotNumber}`}
        min={1}
        max={4}
        step={0.05}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="studio-slider min-w-[48px] flex-1"
      />
      <button
        type="button"
        aria-label={`Zoom in ${tone} camera`}
        onClick={() => onChange(value + 0.25)}
        className="inline-flex h-5.5 w-5.5 shrink-0 items-center justify-center rounded border border-white/10 bg-[#181c24] text-zinc-200 hover:border-white/25 hover:text-white active:scale-95"
      >
        <ZoomIn className="h-3 w-3" />
      </button>
      <span className="w-7 shrink-0 text-right font-mono-tabular text-[10px] font-semibold text-zinc-100">
        {value.toFixed(1)}x
      </span>
      <div className="flex shrink-0 items-center gap-0.5">
        {[1, 1.5, 2, 3].map((preset) => {
          const active = Math.abs(value - preset) < 0.03;
          return (
            <button
              key={preset}
              type="button"
              onClick={() => onChange(preset)}
              className={`rounded px-1 py-0.5 font-mono-tabular text-[9px] font-medium transition-colors ${
                active ? activePreset : 'bg-[#181c24] text-zinc-400 hover:text-zinc-100'
              }`}
            >
              {preset}x
            </button>
          );
        })}
      </div>
    </div>
  );
};

type AppRole = 'select' | 'switcher' | 'sender';

export default function App() {
  // Check URL params for direct launch (?mode=camera&room=...&slot=... or ?mode=switcher)
  const urlParams = useMemo(() => new URLSearchParams(window.location.search), []);
  const savedRoom = useMemo(() => loadStudioPresets().roomCode || 'DLS-101', []);
  const modeParam = urlParams.get('mode');
  const [appRole, setAppRole] = useState<AppRole>(() => {
    if (modeParam === 'camera' || modeParam === 'sender') return 'sender';
    if (modeParam === 'switcher') return 'switcher';
    return 'select';
  });
  const initialRoomParam = urlParams.get('room') || '';
  const initialSlotParam = Math.min(4, Math.max(1, Number(urlParams.get('slot')) || 2));

  const goHome = useCallback(() => {
    const url = new URL(window.location.href);
    url.search = '';
    window.history.replaceState({}, '', url.toString());
    setAppRole('select');
  }, []);

  if (appRole === 'select') {
    return (
      <RoleSelectorScreen
        roomCode={initialRoomParam || savedRoom}
        onSelectSwitcher={() => setAppRole('switcher')}
        onSelectSender={() => setAppRole('sender')}
      />
    );
  }

  if (appRole === 'sender') {
    return (
      <RemoteCameraApp
        initialRoom={initialRoomParam || savedRoom}
        initialSlot={initialSlotParam}
        exitLabel="Modes"
        onExitToSwitcher={goHome}
      />
    );
  }

  return <StudioSwitcherApp onSwitchMode={goHome} />;
}

const INITIAL_SLOTS: CameraSlot[] = [
  { slot: 1, name: 'Host Cam', sourceType: 'empty', connected: false },
  { slot: 2, name: 'Main Stage', sourceType: 'image', connected: true, mediaUrl: STUDIO_ASSETS.worshipStill, mediaLabel: 'Sanctuary Stage' },
  { slot: 3, name: 'Side Angle', sourceType: 'empty', connected: false },
  { slot: 4, name: 'Color Bars', sourceType: 'pattern', connected: true },
];

function StudioSwitcherApp({ onSwitchMode }: { onSwitchMode: () => void }) {
  const initialPresets = useMemo(() => loadStudioPresets(), []);

  const [roomCode, setRoomCode] = useState<string>(initialPresets.roomCode);
  const [pairSlot, setPairSlot] = useState<number>(3);
  const [builtInSlot, setBuiltInSlot] = useState<number>(1);
  const [slots, setSlots] = useState<CameraSlot[]>(INITIAL_SLOTS);
  const [programSlot, setProgramSlot] = useState<number>(2);
  const [previewSlot, setPreviewSlot] = useState<number>(1);
  const [cameraZooms, setCameraZooms] = useState<Record<number, number>>({
    1: 1,
    2: 1,
    3: 1,
    4: 1,
  });

  const handleSetSlotZoom = useCallback((slotNum: number, rawZoom: number) => {
    const clamped = Math.min(4, Math.max(1, Math.round(rawZoom * 20) / 20));
    setCameraZooms((prev) => ({ ...prev, [slotNum]: clamped }));
  }, []);

  // Transition engine state
  const [transitionStyle, setTransitionStyle] = useState<TransitionStyle>('mix');
  const [transitionDurationMs, setTransitionDurationMs] = useState<number>(600);
  const [transitionProgress, setTransitionProgress] = useState<number>(0);
  const [isTransitioning, setIsTransitioning] = useState<boolean>(false);
  const tbarAnimRef = useRef<number>(0);

  // Graphics & overlays (persisted)
  const [pip, setPip] = useState<PipConfig>(initialPresets.pip);
  const [photoOverlays, setPhotoOverlays] = useState<PhotoOverlaySlot[]>(
    initialPresets.photoOverlays,
  );
  const [lowerThird, setLowerThird] = useState<LowerThirdConfig>(initialPresets.lowerThird);
  const [logo, setLogo] = useState<LogoConfig>(initialPresets.logo);
  const [textOverlay, setTextOverlay] = useState<TextOverlayConfig>(initialPresets.textOverlay);
  const [broadcastConfig, setBroadcastConfig] = useState(initialPresets.broadcast);

  // UI Navigation
  const [activeTab, setActiveTab] = useState<ControlTab>('sources');
  const [mobileView, setMobileView] = useState<'switch' | ControlTab>('switch');
  const [fullscreenTarget, setFullscreenTarget] = useState<
    null | { kind: 'pgm' } | { kind: 'pvw' } | { kind: 'cam'; slot: number }
  >(null);
  const [capabilities, setCapabilities] = useState<BroadcastCapabilities | null>(null);
  const [clock, setClock] = useState<string>(() => formatClock(new Date()));

  // Shared refs for live HTML5 Canvas compositor
  const programCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoElementsRef = useRef<Record<number, HTMLVideoElement | null>>({});
  const imageElementsRef = useRef<Record<number, HTMLImageElement | null>>({});

  // Preload default stage still image ref so ProgramCompositor draws it immediately
  useEffect(() => {
    const img = new Image();
    img.src = STUDIO_ASSETS.worshipStill;
    imageElementsRef.current[2] = img;
  }, []);

  // Persist user studio presets
  useEffect(() => {
    saveStudioPresets({
      roomCode,
      lowerThird,
      logo,
      textOverlay,
      pip,
      photoOverlays,
      broadcast: broadcastConfig,
    });
  }, [roomCode, lowerThird, logo, textOverlay, pip, photoOverlays, broadcastConfig]);

  // Fetch backend FFmpeg / Meta capabilities once
  useEffect(() => {
    fetch('/api/broadcast/capabilities')
      .then((r) => r.json())
      .then((data: BroadcastCapabilities) => setCapabilities(data))
      .catch(() => {});
  }, []);

  // Real studio clock
  useEffect(() => {
    const id = window.setInterval(() => setClock(formatClock(new Date())), 1000);
    return () => window.clearInterval(id);
  }, []);

  // --- Built-in host phone/laptop camera ---
  const builtIn = useBuiltInCamera();

  // Track active broadcast flag so WebRTC tally broadcasts true ON AIR status to remote phones
  const [isBroadcastLive, setIsBroadcastLive] = useState(false);

  // --- WebRTC remote smartphone signaling ---
  const webrtc = useWebRTCStudio({
    roomCode,
    programSlot,
    previewSlot,
    isLive: isBroadcastLive,
    transitioning: isTransitioning,
  });

  // Synchronize slot metadata with Built-in & Remote live streams
  const effectiveSlots = useMemo<CameraSlot[]>(() => {
    return slots.map((s) => {
      const zoom = cameraZooms[s.slot] ?? 1;
      const remoteEntry = webrtc.remoteStreams[s.slot];
      if (remoteEntry) {
        return {
          ...s,
          sourceType: 'remote',
          name: remoteEntry.label || s.name,
          connected: remoteEntry.connectionState === 'connected' || remoteEntry.stream.active,
          reconnecting: Boolean(webrtc.reconnectingSlots[s.slot]),
          remoteClientId: remoteEntry.clientId,
          remoteFacing: remoteEntry.facing,
          mirror: remoteEntry.facing === 'user',
          zoom,
          resolution: remoteEntry.resolution,
          bitrateKbps: remoteEntry.bitrateKbps,
        };
      }
      if (s.slot === builtInSlot && builtIn.active) {
        return {
          ...s,
          sourceType: 'builtin',
          connected: true,
          mirror: builtIn.facing === 'user' && builtIn.mirrorFront,
          zoom,
          resolution: builtIn.resolution || undefined,
        };
      }
      if (s.sourceType === 'remote' && !remoteEntry) {
        return {
          ...s,
          sourceType: 'empty',
          connected: false,
          zoom,
          reconnecting: Boolean(webrtc.reconnectingSlots[s.slot]),
        };
      }
      if (s.sourceType === 'builtin' && (s.slot !== builtInSlot || !builtIn.active)) {
        return { ...s, sourceType: 'empty', connected: false, zoom };
      }
      return { ...s, zoom };
    });
  }, [
    slots,
    cameraZooms,
    webrtc.remoteStreams,
    webrtc.reconnectingSlots,
    builtInSlot,
    builtIn.active,
    builtIn.facing,
    builtIn.mirrorFront,
    builtIn.resolution,
  ]);

  const channelStreams = useMemo<Record<number, MediaStream | null>>(() => {
    const map: Record<number, MediaStream | null> = { 1: null, 2: null, 3: null, 4: null };
    if (builtIn.stream) {
      map[builtInSlot] = builtIn.stream;
    }
    for (const slotNum of [1, 2, 3, 4]) {
      const r = webrtc.remoteStreams[slotNum];
      if (r?.stream) map[slotNum] = r.stream;
    }
    return map;
  }, [builtIn.stream, builtInSlot, webrtc.remoteStreams]);

  // --- Real Web Audio API Mixer ---
  const activeHostMicStream = builtIn.stream || builtIn.micStream;
  const audioMixer = useAudioMixer(
    channelStreams,
    programSlot,
    activeHostMicStream,
    builtIn.audioEnabled,
  );

  // --- Broadcast Output & Local Recorder ---
  const broadcast = useBroadcastOutput(
    programCanvasRef,
    audioMixer.getMixedAudioStream,
    audioMixer.ensureAudioContext,
  );

  useEffect(() => {
    setIsBroadcastLive(broadcast.broadcastState === 'live');
  }, [broadcast.broadcastState]);

  // Bind DOM video & image refs for the canvas compositor
  const handleBindVideoEl = useCallback((slotNum: number, el: HTMLVideoElement | null) => {
    videoElementsRef.current[slotNum] = el;
  }, []);

  const handleBindImageEl = useCallback((slotNum: number, el: HTMLImageElement | null) => {
    imageElementsRef.current[slotNum] = el;
  }, []);

  // --- Instant Cut & Smooth Animated Transitions ---
  const handleCut = useCallback(() => {
    if (tbarAnimRef.current) window.cancelAnimationFrame(tbarAnimRef.current);
    setIsTransitioning(false);
    setTransitionProgress(0);
    setProgramSlot((prevPgm) => {
      setPreviewSlot(prevPgm);
      return previewSlot;
    });
  }, [previewSlot]);

  const handleAutoTransition = useCallback(() => {
    if (isTransitioning) return;
    if (transitionStyle === 'cut') {
      handleCut();
      return;
    }

    setIsTransitioning(true);
    const startTs = performance.now();
    const duration = Math.max(150, transitionDurationMs);
    const startProg = transitionProgress;
    const remaining = 1 - startProg;

    const step = (now: number) => {
      const elapsed = now - startTs;
      const frac = Math.min(1, elapsed / Math.max(1, duration * remaining));
      const eased = 1 - Math.pow(1 - frac, 3);
      const nextVal = startProg + remaining * eased;
      setTransitionProgress(nextVal);
      if (frac < 1) {
        tbarAnimRef.current = window.requestAnimationFrame(step);
      } else {
        // Swap PGM & PVW at completion
        setProgramSlot((prevPgm) => {
          setPreviewSlot(prevPgm);
          return previewSlot;
        });
        setTransitionProgress(0);
        setIsTransitioning(false);
      }
    };

    tbarAnimRef.current = window.requestAnimationFrame(step);
  }, [isTransitioning, transitionStyle, transitionDurationMs, transitionProgress, previewSlot, handleCut]);

  const handleTbarChange = useCallback((value: number) => {
    if (tbarAnimRef.current) window.cancelAnimationFrame(tbarAnimRef.current);
    setIsTransitioning(value > 0.01 && value < 0.99);
    setTransitionProgress(value);
  }, []);

  const handleTbarRelease = useCallback(() => {
    if (transitionProgress >= 0.95) {
      setProgramSlot((prevPgm) => {
        setPreviewSlot(prevPgm);
        return previewSlot;
      });
      setTransitionProgress(0);
      setIsTransitioning(false);
    }
  }, [transitionProgress, previewSlot]);

  // Slot management helpers
  const handleRenameSlot = useCallback((slotNum: number, name: string) => {
    setSlots((prev) => prev.map((s) => (s.slot === slotNum ? { ...s, name } : s)));
  }, []);

  const handleSetSlotPattern = useCallback((slotNum: number) => {
    setSlots((prev) =>
      prev.map((s) =>
        s.slot === slotNum
          ? { ...s, sourceType: 'pattern', connected: true, mediaUrl: undefined }
          : s,
      ),
    );
  }, []);

  const handleSetSlotImage = useCallback((slotNum: number, url: string, label: string) => {
    const img = new Image();
    img.src = url;
    imageElementsRef.current[slotNum] = img;
    setSlots((prev) =>
      prev.map((s) =>
        s.slot === slotNum
          ? { ...s, sourceType: 'image', connected: true, mediaUrl: url, mediaLabel: label, name: label.slice(0, 18) }
          : s,
      ),
    );
  }, []);

  const handleSetSlotMedia = useCallback((slotNum: number, url: string, label: string) => {
    setSlots((prev) =>
      prev.map((s) =>
        s.slot === slotNum
          ? { ...s, sourceType: 'media', connected: true, mediaUrl: url, mediaLabel: label, name: label.slice(0, 18) }
          : s,
      ),
    );
  }, []);

  const handleClearSlot = useCallback((slotNum: number) => {
    setSlots((prev) =>
      prev.map((s) =>
        s.slot === slotNum ? { ...s, sourceType: 'empty', connected: false, mediaUrl: undefined } : s,
      ),
    );
  }, []);

  const handleQuickStartBuiltin = useCallback(
    async (slotNum: number) => {
      setBuiltInSlot(slotNum);
      await builtIn.startCamera();
    },
    [builtIn],
  );

  const handleQuickPairRemote = useCallback((slotNum: number) => {
    setPairSlot(slotNum);
    setActiveTab('sources');
    setMobileView('sources');
  }, []);

  // --- 4 Photo Overlay Spaces handlers ---
  const handleUploadPhotoOverlay = useCallback((id: number, file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) return;
      const cleanName = file.name.replace(/\.[^.]+$/, '').slice(0, 18) || `Photo ${id}`;
      setPhotoOverlays((prev) =>
        prev.map((po) =>
          po.id === id
            ? { ...po, imageUrl: dataUrl, label: cleanName, visible: true, layout: 'full', scale: 1 }
            : po,
        ),
      );
    };
    reader.readAsDataURL(file);
  }, []);

  const handleTogglePhotoOverlay = useCallback((id: number) => {
    setPhotoOverlays((prev) =>
      prev.map((po) => (po.id === id && po.imageUrl ? { ...po, visible: !po.visible } : po)),
    );
  }, []);

  const handleUpdatePhotoOverlay = useCallback(
    (id: number, patch: Partial<PhotoOverlaySlot>) => {
      setPhotoOverlays((prev) =>
        prev.map((po) => (po.id === id ? { ...po, ...patch } : po)),
      );
    },
    [],
  );

  const handleClearPhotoOverlay = useCallback((id: number) => {
    setPhotoOverlays((prev) =>
      prev.map((po) =>
        po.id === id
          ? { ...po, imageUrl: '', visible: false, label: `Photo ${id}` }
          : po,
      ),
    );
  }, []);

  const pvwSlotObj = effectiveSlots.find((s) => s.slot === previewSlot) || effectiveSlots[0];
  const pgmSlotObj = effectiveSlots.find((s) => s.slot === programSlot) || effectiveSlots[1];
  const isLive = broadcast.broadcastState === 'live';

  const renderActivePanel = (tab: ControlTab) => {
    if (tab === 'sources') {
      return (
        <SourcesPanel
          roomCode={roomCode}
          onChangeRoomCode={setRoomCode}
          wsConnected={webrtc.wsConnected}
          slots={effectiveSlots}
          builtInSlot={builtInSlot}
          onAssignBuiltInSlot={setBuiltInSlot}
          builtInActive={builtIn.active}
          builtInLoading={builtIn.loading}
          builtInFacing={builtIn.facing}
          builtInMirror={builtIn.mirrorFront}
          builtInResolution={builtIn.resolution}
          builtInError={builtIn.error}
          videoDevices={builtIn.videoDevices}
          selectedVideoDeviceId={builtIn.selectedVideoDeviceId}
          onSelectVideoDevice={(id) => {
            builtIn.setSelectedVideoDeviceId(id);
            if (builtIn.active) void builtIn.startCamera({ nextDeviceId: id });
          }}
          onStartBuiltIn={() => void builtIn.startCamera()}
          onStopBuiltIn={builtIn.stopCamera}
          onFlipBuiltIn={() => void builtIn.flipCamera()}
          onToggleMirror={() => builtIn.setMirrorFront((m) => !m)}
          onRenameSlot={handleRenameSlot}
          onSetSlotPattern={handleSetSlotPattern}
          onSetSlotImage={handleSetSlotImage}
          onSetSlotMedia={handleSetSlotMedia}
          onClearSlot={handleClearSlot}
          remoteCameras={webrtc.remoteCameras}
          onRequestReconnect={webrtc.requestReconnect}
          pairSlot={pairSlot}
          onSetPairSlot={setPairSlot}
        />
      );
    }
    if (tab === 'graphics') {
      return (
        <GraphicsPanel
          slots={effectiveSlots}
          photoOverlays={photoOverlays}
          onUploadPhotoOverlay={handleUploadPhotoOverlay}
          onUpdatePhotoOverlay={handleUpdatePhotoOverlay}
          onClearPhotoOverlay={handleClearPhotoOverlay}
          pip={pip}
          onChangePip={setPip}
          lowerThird={lowerThird}
          onChangeLowerThird={setLowerThird}
          logo={logo}
          onChangeLogo={setLogo}
          textOverlay={textOverlay}
          onChangeTextOverlay={setTextOverlay}
        />
      );
    }
    if (tab === 'audio') {
      return (
        <AudioMixerPanel
          channels={audioMixer.channels}
          programSlot={programSlot}
          masterGain={audioMixer.masterGain}
          masterMuted={audioMixer.masterMuted}
          masterLevel={audioMixer.masterLevel}
          hostMicLevel={audioMixer.hostMicLevel}
          audioState={audioMixer.audioState}
          audioDevices={builtIn.audioDevices}
          selectedAudioDeviceId={builtIn.selectedAudioDeviceId}
          onSelectAudioDevice={(id) => {
            builtIn.setSelectedAudioDeviceId(id);
            if (builtIn.active) {
              void builtIn.startCamera({ nextAudioId: id });
            } else if (builtIn.micActive) {
              void builtIn.startMicOnly({ nextAudioId: id });
            }
          }}
          builtInAudioEnabled={builtIn.audioEnabled}
          hasLiveMicTrack={builtIn.hasLiveAudioTrack}
          micActiveStandalone={builtIn.micActive}
          micTrackLabel={builtIn.micTrackLabel}
          micError={builtIn.micError}
          micLoading={builtIn.micLoading}
          onToggleBuiltInAudio={builtIn.toggleAudio}
          onStartMicOnly={() => {
            audioMixer.ensureAudioContext();
            void builtIn.startMicOnly();
          }}
          onStopMicOnly={builtIn.stopMicOnly}
          onSetChannelGain={audioMixer.setChannelGain}
          onToggleChannelMute={audioMixer.toggleChannelMute}
          onToggleChannelAfv={audioMixer.toggleChannelAfv}
          onSetMasterGain={audioMixer.setMasterGain}
          onToggleMasterMute={() => audioMixer.setMasterMuted((m) => !m)}
          onUnlockAudio={() => {
            audioMixer.ensureAudioContext();
          }}
        />
      );
    }
    return (
      <BroadcastPanel
        config={broadcastConfig}
        onChangeConfig={setBroadcastConfig}
        capabilities={capabilities}
        broadcastState={broadcast.broadcastState}
        statusMessage={broadcast.statusMessage}
        stats={broadcast.stats}
        liveDurationSec={broadcast.liveDurationSec}
        isRecording={broadcast.isRecording}
        recordingDurationSec={broadcast.recordingDurationSec}
        lastRecordingUrl={broadcast.lastRecordingUrl}
        lastRecordingExt={broadcast.lastRecordingExt}
        lastRecordingMessage={broadcast.lastRecordingMessage}
        onStartBroadcast={(key) => broadcast.startBroadcast(broadcastConfig, key)}
        onStopBroadcast={broadcast.stopBroadcast}
        onStartRecording={broadcast.startLocalRecording}
        onStopRecording={broadcast.stopLocalRecording}
        onSaveToGallery={() => void broadcast.saveRecordingToGallery()}
        onDownloadRecording={broadcast.downloadRecording}
      />
    );
  };

  return (
    <div className="flex min-h-dvh flex-col bg-[#0b0d10] text-zinc-100">
      {/* Clean Single-Row Broadcast Top Bar */}
      <header className="sticky top-0 z-30 flex h-10 items-center justify-between gap-3 border-b border-white/[0.08] bg-[#0b0d10]/95 px-2.5 backdrop-blur-md lg:px-4 pt-safe">
        <div className="flex min-w-0 items-center gap-1.5">
          <button
            type="button"
            onClick={onSwitchMode}
            title="Switch between Switcher and Sender"
            aria-label="Back to Switcher and Sender selector"
            className="inline-flex h-6.5 w-6.5 shrink-0 items-center justify-center rounded text-zinc-400 transition-colors hover:bg-white/10 hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
          </button>
          <span className="font-display text-sm font-bold tracking-tight text-white whitespace-nowrap shrink-0">
            Dxtiny Live Studio
          </span>
        </div>

        <div className="hidden items-center gap-2.5 font-mono-tabular text-[11px] text-zinc-400 md:flex">
          <span>Room {roomCode}</span>
          <span aria-hidden="true">·</span>
          <span>{webrtc.remoteCameras.length} Remote</span>
          <span aria-hidden="true">·</span>
          <span>{clock}</span>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <PWAInstallButton compact />
          <button
            type="button"
            onClick={() => {
              setActiveTab('broadcast');
              setMobileView('broadcast');
            }}
            className={`inline-flex min-h-[26px] shrink-0 items-center gap-1 rounded px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap transition-colors ${
              isLive
                ? 'bg-red-600 text-white'
                : 'bg-zinc-100 text-zinc-950 hover:bg-white'
            }`}
          >
            <Radio className="h-3 w-3" />
            {isLive ? 'ON AIR' : 'Go Live'}
          </button>
        </div>
      </header>

      {/* Main Broadcast Control Room Workspace */}
      <main className="mx-auto flex w-full max-w-[1600px] flex-1 flex-col gap-2 p-2 pb-16 lg:flex-row lg:gap-3 lg:p-3 lg:pb-3">
        {/* Left / Center Stage: Monitors + Switcher Deck + Multiview */}
        <div
          className={`flex flex-1 flex-col gap-3 lg:min-w-0 ${
            mobileView !== 'switch' ? 'hidden lg:flex' : 'flex'
          }`}
        >
          {/* Dual Broadcast Monitors: Preview (Left) & Program (Right) */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {/* Preview Monitor */}
            <div className="flex flex-col gap-1.5 order-2 md:order-1">
              <div className="flex items-center justify-between px-0.5 text-[11px] font-mono-tabular">
                <span className="font-semibold text-emerald-400">
                  PREVIEW · CAM {pvwSlotObj.slot} ({pvwSlotObj.name})
                </span>
                <button
                  type="button"
                  onClick={() => setFullscreenTarget({ kind: 'pvw' })}
                  className="inline-flex items-center gap-1 text-zinc-400 hover:text-white"
                >
                  <Maximize2 className="h-3 w-3" /> Expand
                </button>
              </div>
              <MonitorView
                slot={pvwSlotObj}
                stream={channelStreams[pvwSlotObj.slot] || null}
                isProgram={false}
                isPreview={true}
                compact={false}
                onQuickStartBuiltin={() => void handleQuickStartBuiltin(pvwSlotObj.slot)}
                onQuickPairRemote={() => handleQuickPairRemote(pvwSlotObj.slot)}
              />
              <CameraZoomBar
                label="ZOOM"
                slotNumber={pvwSlotObj.slot}
                value={cameraZooms[pvwSlotObj.slot] ?? 1}
                tone="preview"
                onChange={(next) => handleSetSlotZoom(pvwSlotObj.slot, next)}
              />
            </div>

            {/* Live Program Output (Real HTML5 Canvas Compositor) */}
            <div className="flex flex-col gap-1.5 order-1 md:order-2">
              <div className="flex items-center justify-between px-0.5 text-[11px] font-mono-tabular">
                <span className="font-semibold text-red-400">
                  {isLive ? 'PROGRAM · ON AIR' : 'PROGRAM OUTPUT'} · CAM {pgmSlotObj.slot}
                </span>
                <button
                  type="button"
                  onClick={() => setFullscreenTarget({ kind: 'pgm' })}
                  className="inline-flex items-center gap-1 text-zinc-400 hover:text-white"
                >
                  <Maximize2 className="h-3 w-3" /> Expand
                </button>
              </div>
              <div
                className={`relative aspect-video w-full overflow-hidden rounded-md bg-black ${
                  isLive ? 'ring-2 ring-red-600' : 'ring-2 ring-red-600/80'
                }`}
              >
                <ProgramCompositor
                  canvasRef={programCanvasRef}
                  slots={effectiveSlots}
                  videoElementsRef={videoElementsRef}
                  imageElementsRef={imageElementsRef}
                  programSlot={programSlot}
                  previewSlot={previewSlot}
                  transitionStyle={transitionStyle}
                  transitionProgress={transitionProgress}
                  pip={pip}
                  photoOverlays={photoOverlays}
                  lowerThird={lowerThird}
                  logo={logo}
                  textOverlay={textOverlay}
                />
                {isLive && (
                  <div className="pointer-events-none absolute left-2 top-2 rounded-sm bg-red-600 px-2 py-0.5 font-mono-tabular text-[10px] font-bold tracking-wider text-white">
                    LIVE
                  </div>
                )}
                {broadcast.isRecording && (
                  <div className="pointer-events-none absolute right-2 top-2 rounded-sm bg-zinc-900/90 px-2 py-0.5 font-mono-tabular text-[10px] font-semibold text-red-400">
                    REC
                  </div>
                )}
              </div>
              <CameraZoomBar
                label="ZOOM"
                slotNumber={pgmSlotObj.slot}
                value={cameraZooms[pgmSlotObj.slot] ?? 1}
                tone="program"
                onChange={(next) => handleSetSlotZoom(pgmSlotObj.slot, next)}
              />
            </div>
          </div>

          {/* Switcher Deck: 4 Photo Overlays & Transition Engine */}
          <SwitcherDeck
            transitionStyle={transitionStyle}
            transitionDurationMs={transitionDurationMs}
            tbarValue={transitionProgress}
            isTransitioning={isTransitioning}
            photoOverlays={photoOverlays}
            onTogglePhotoOverlay={handleTogglePhotoOverlay}
            onUploadPhotoOverlay={handleUploadPhotoOverlay}
            onOpenGraphics={() => {
              setActiveTab('graphics');
              setMobileView('graphics');
            }}
            onCut={handleCut}
            onAutoTransition={handleAutoTransition}
            onSetTransitionStyle={setTransitionStyle}
            onSetTransitionDuration={setTransitionDurationMs}
            onTbarChange={handleTbarChange}
            onTbarRelease={handleTbarRelease}
          />

          {/* 4-Camera Multiview Monitor Grid */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between px-0.5">
              <span className="font-mono-tabular text-[11px] font-medium text-zinc-400">
                Multiview · Tap to cue Preview
              </span>
              <span className="font-mono-tabular text-[11px] text-zinc-500">
                {effectiveSlots.filter((s) => s.connected).length}/4 active
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {effectiveSlots.map((slot) => (
                <MonitorView
                  key={slot.slot}
                  slot={slot}
                  stream={channelStreams[slot.slot] || null}
                  isProgram={programSlot === slot.slot}
                  isPreview={previewSlot === slot.slot}
                  compact={true}
                  onSelectPreview={() => setPreviewSlot(slot.slot)}
                  onFullscreen={() => setFullscreenTarget({ kind: 'cam', slot: slot.slot })}
                  onQuickStartBuiltin={() => void handleQuickStartBuiltin(slot.slot)}
                  onQuickPairRemote={() => handleQuickPairRemote(slot.slot)}
                  onBindVideoEl={handleBindVideoEl}
                  onBindImageEl={handleBindImageEl}
                />
              ))}
            </div>
          </div>
        </div>

        {/* Right Production Console (Desktop Docked Sidebar) */}
        <aside className="hidden w-[320px] shrink-0 flex-col rounded-lg border border-white/[0.08] bg-[#12151b] lg:flex xl:w-[350px]">
          <div className="grid grid-cols-4 border-b border-white/[0.08] p-1">
            {(
              [
                { id: 'sources', label: 'Cameras', icon: Camera },
                { id: 'graphics', label: 'Graphics', icon: Layers },
                { id: 'audio', label: 'Audio', icon: Volume2 },
                { id: 'broadcast', label: 'Live', icon: Radio },
              ] as const
            ).map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`flex min-h-[30px] items-center justify-center gap-1 rounded px-1 text-[11px] font-medium whitespace-nowrap transition-colors ${
                  activeTab === id
                    ? 'bg-[#20252f] text-white'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Icon className="h-3 w-3" />
                {label}
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-y-auto p-3 max-h-[calc(100dvh-105px)]">
            {renderActivePanel(activeTab)}
          </div>
        </aside>

        {/* Mobile Full-Width Control Panel View */}
        {mobileView !== 'switch' && (
          <section className="rounded-lg border border-white/[0.08] bg-[#12151b] p-4 lg:hidden">
            {renderActivePanel(mobileView)}
          </section>
        )}
      </main>

      {/* Mobile Ergonomic Bottom Thumb Navigation Bar */}
      <nav className="fixed bottom-0 left-0 right-0 z-40 grid grid-cols-5 border-t border-white/[0.08] bg-[#0b0d10]/95 backdrop-blur-md pb-safe lg:hidden">
        {(
          [
            { id: 'switch', label: 'Switch', icon: SlidersHorizontal },
            { id: 'sources', label: 'Cameras', icon: Video },
            { id: 'graphics', label: 'Graphics', icon: Layers },
            { id: 'audio', label: 'Audio', icon: Volume2 },
            { id: 'broadcast', label: 'Go Live', icon: Radio },
          ] as const
        ).map(({ id, label, icon: Icon }) => {
          const active = mobileView === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => {
                setMobileView(id);
                if (id !== 'switch') setActiveTab(id);
              }}
              className={`flex min-h-[42px] flex-col items-center justify-center gap-0.5 transition-colors ${
                active ? 'text-amber-400' : 'text-zinc-400'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span className="text-[9px] font-medium whitespace-nowrap">{label}</span>
            </button>
          );
        })}
      </nav>

      {/* Fullscreen Monitor Expansion */}
      {fullscreenTarget && (
        <FullscreenModal
          title={
            fullscreenTarget.kind === 'pgm'
              ? 'Program Output — Fullscreen'
              : fullscreenTarget.kind === 'pvw'
                ? `Preview — CAM ${pvwSlotObj.slot} · ${pvwSlotObj.name}`
                : `Camera ${fullscreenTarget.slot}`
          }
          onClose={() => setFullscreenTarget(null)}
        >
          <div className="aspect-video w-full max-w-6xl overflow-hidden rounded-lg bg-black ring-1 ring-white/15">
            {fullscreenTarget.kind === 'pgm' ? (
              <MonitorMirrorCanvas sourceCanvasRef={programCanvasRef} />
            ) : fullscreenTarget.kind === 'pvw' ? (
              <MonitorView
                slot={pvwSlotObj}
                stream={channelStreams[pvwSlotObj.slot] || null}
                isProgram={false}
                isPreview={true}
              />
            ) : (
              (() => {
                const targetSlot =
                  effectiveSlots.find((s) => s.slot === fullscreenTarget.slot) || effectiveSlots[0];
                return (
                  <MonitorView
                    slot={targetSlot}
                    stream={channelStreams[targetSlot.slot] || null}
                    isProgram={programSlot === targetSlot.slot}
                    isPreview={previewSlot === targetSlot.slot}
                  />
                );
              })()
            )}
          </div>
        </FullscreenModal>
      )}
    </div>
  );
}

function MonitorMirrorCanvas({
  sourceCanvasRef,
}: {
  sourceCanvasRef: React.RefObject<HTMLCanvasElement | null>;
}) {
  const mirrorRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    let rafId = 0;
    const draw = () => {
      const src = sourceCanvasRef.current;
      const dst = mirrorRef.current;
      if (src && dst) {
        const ctx = dst.getContext('2d');
        if (ctx) {
          ctx.clearRect(0, 0, dst.width, dst.height);
          ctx.drawImage(src, 0, 0, dst.width, dst.height);
        }
      }
      rafId = window.requestAnimationFrame(draw);
    };
    rafId = window.requestAnimationFrame(draw);
    return () => window.cancelAnimationFrame(rafId);
  }, [sourceCanvasRef]);

  return (
    <canvas
      ref={mirrorRef}
      width={1280}
      height={720}
      className="h-full w-full object-contain bg-black"
    />
  );
}
