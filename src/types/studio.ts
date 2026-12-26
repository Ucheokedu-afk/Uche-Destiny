export type CameraSourceType = 'empty' | 'builtin' | 'remote' | 'media' | 'image' | 'pattern';

export type TransitionStyle = 'cut' | 'mix' | 'wipe' | 'dip';

export type PipCorner = 'top-right' | 'top-left' | 'bottom-right' | 'bottom-left';

export type PipSize = 'small' | 'medium' | 'large';

export type LogoCorner = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';

export type BroadcastTarget = 'facebook-page' | 'facebook-profile' | 'custom-rtmp';

export type BroadcastState = 'idle' | 'connecting' | 'live' | 'error' | 'stopped';

export type ControlTab = 'sources' | 'graphics' | 'audio' | 'multicam' | 'broadcast';

export interface CameraSlot {
  slot: number; // 1..4
  name: string;
  sourceType: CameraSourceType;
  connected: boolean;
  reconnecting?: boolean;
  remoteClientId?: string;
  remoteFacing?: 'user' | 'environment';
  mediaUrl?: string;
  mediaLabel?: string;
  mirror?: boolean;
  zoom?: number; // 1..4 digital zoom factor
  resolution?: string;
  bitrateKbps?: number;
}

export interface PipConfig {
  enabled: boolean;
  sourceSlot: number;
  corner: PipCorner;
  size: PipSize;
  borderColor: string;
  showLabel: boolean;
}

export interface LowerThirdPreset {
  id: string;
  churchName: string;
  speakerName: string;
  speakerRole: string;
}

export interface LowerThirdConfig {
  visible: boolean;
  churchName: string;
  speakerName: string;
  speakerRole: string;
  accentColor: string;
  style: 'broadcast-bar' | 'minimal-card';
  presets: LowerThirdPreset[];
}

export interface LogoConfig {
  visible: boolean;
  imageUrl: string;
  corner: LogoCorner;
  scale: number; // 0.5..1.6
  opacity: number; // 0.2..1
}

export interface TextOverlayConfig {
  visible: boolean;
  mode: 'banner' | 'ticker';
  text: string;
  subText: string;
  speed: number; // px per second
}

export type PhotoOverlayLayout =
  | 'full'
  | 'center-card'
  | 'corner-tr'
  | 'corner-tl'
  | 'corner-br'
  | 'corner-bl';

export interface PhotoOverlaySlot {
  id: number; // 1..4
  label: string;
  imageUrl: string;
  visible: boolean;
  layout: PhotoOverlayLayout;
  scale: number; // 0.25..1
  opacity: number; // 0.2..1
}

export interface AudioChannelState {
  slot: number; // 1..4 or 0 for Host Mic
  label: string;
  gain: number; // 0..1.5
  muted: boolean;
  afv: boolean; // Audio Follow Video
  level: number; // 0..1 live peak
}

export interface BroadcastConfig {
  target: BroadcastTarget;
  title: string;
  description: string;
  privacy: 'EVERYONE' | 'ALL_FRIENDS' | 'SELF';
  destinationName: string;
  rtmpUrl: string;
  resolution: '1280x720' | '1920x1080';
  fps: 30;
  videoBitrateKbps: number;
  audioBitrateKbps: number;
}

export interface BroadcastStats {
  frames: number;
  fps: number;
  bitrate: string;
  time: string;
}

export interface BroadcastCapabilities {
  ffmpegAvailable: boolean;
  ffmpegVersion: string | null;
  metaOAuthConfigured: boolean;
  metaGraphLiveReady?: boolean;
  activeRooms: number;
  facebookRtmpsDefault: string;
}

export interface RemoteCameraSummary {
  clientId: string;
  slot: number;
  label: string;
  facing: 'user' | 'environment';
  connectedAt: number;
}
