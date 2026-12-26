import type {
  BroadcastConfig,
  LogoConfig,
  LowerThirdConfig,
  PhotoOverlaySlot,
  PipConfig,
  TextOverlayConfig,
} from '../types/studio';

export const STUDIO_ASSETS = {
  standbySlate: '/src/assets/images/studio_standby_slate_1798280620758.jpg',
  defaultEmblem: '/src/assets/images/default_church_emblem_1798280623098.jpg',
  worshipStill: '/src/assets/images/worship_backdrop_still_1798280622310.jpg',
} as const;

const STORAGE_KEY = 'dxtiny_live_studio_presets_v1';

export interface SavedStudioPresets {
  roomCode: string;
  lowerThird: LowerThirdConfig;
  logo: LogoConfig;
  textOverlay: TextOverlayConfig;
  pip: PipConfig;
  photoOverlays: PhotoOverlaySlot[];
  broadcast: BroadcastConfig;
}

export function generateRoomCode(): string {
  const digits = Math.floor(1000 + Math.random() * 9000);
  return `DLS-${digits}`;
}

export function getDefaultPresets(): SavedStudioPresets {
  return {
    roomCode: generateRoomCode(),
    lowerThird: {
      visible: false,
      churchName: 'Grace Chapel Live',
      speakerName: 'Pastor Daniel Okafor',
      speakerRole: 'Senior Pastor',
      accentColor: '#D97706',
      style: 'broadcast-bar',
      presets: [
        {
          id: 'lt-1',
          churchName: 'Grace Chapel Live',
          speakerName: 'Pastor Daniel Okafor',
          speakerRole: 'Senior Pastor',
        },
        {
          id: 'lt-2',
          churchName: 'Sunday Worship Service',
          speakerName: 'Worship Team',
          speakerRole: 'Live Sanctuary Feed',
        },
        {
          id: 'lt-3',
          churchName: 'Grace Chapel Live',
          speakerName: 'Deacon Sarah Mensah',
          speakerRole: 'Announcements & Prayer',
        },
      ],
    },
    logo: {
      visible: true,
      imageUrl: STUDIO_ASSETS.defaultEmblem,
      corner: 'top-right',
      scale: 0.9,
      opacity: 0.85,
    },
    textOverlay: {
      visible: false,
      mode: 'ticker',
      text: 'Welcome to Sunday Live Service — Share this broadcast to invite family and friends.',
      subText: 'Romans 12:12',
      speed: 75,
    },
    pip: {
      enabled: false,
      sourceSlot: 2,
      corner: 'bottom-right',
      size: 'small',
      borderColor: '#FFFFFF',
      showLabel: true,
    },
    photoOverlays: [
      { id: 1, label: 'Photo 1', imageUrl: '', visible: false, layout: 'full', scale: 1, opacity: 1 },
      { id: 2, label: 'Photo 2', imageUrl: '', visible: false, layout: 'full', scale: 1, opacity: 1 },
      { id: 3, label: 'Photo 3', imageUrl: '', visible: false, layout: 'full', scale: 1, opacity: 1 },
      { id: 4, label: 'Photo 4', imageUrl: '', visible: false, layout: 'full', scale: 1, opacity: 1 },
    ],
    broadcast: {
      target: 'facebook-page',
      title: 'Sunday Live Worship Service',
      description: 'Live multicam broadcast from Dxtiny Live Studio.',
      privacy: 'EVERYONE',
      destinationName: 'Grace Chapel Page',
      rtmpUrl: 'rtmps://live-api-s.facebook.com:443/rtmp/',
      resolution: '1280x720',
      fps: 30,
      videoBitrateKbps: 3500,
      audioBitrateKbps: 128,
    },
  };
}

export function loadStudioPresets(): SavedStudioPresets {
  const fallback = getDefaultPresets();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<SavedStudioPresets>;
    return {
      roomCode: parsed.roomCode || fallback.roomCode,
      lowerThird: { ...fallback.lowerThird, ...parsed.lowerThird },
      logo: {
        ...fallback.logo,
        ...parsed.logo,
        imageUrl: parsed.logo?.imageUrl || fallback.logo.imageUrl,
      },
      textOverlay: { ...fallback.textOverlay, ...parsed.textOverlay },
      pip: { ...fallback.pip, ...parsed.pip },
      photoOverlays:
        Array.isArray(parsed.photoOverlays) && parsed.photoOverlays.length === 4
          ? parsed.photoOverlays.map((slot, idx) => ({
              ...fallback.photoOverlays[idx],
              ...slot,
              id: idx + 1,
              visible: false, // always start off air safely on reload
            }))
          : fallback.photoOverlays,
      broadcast: { ...fallback.broadcast, ...parsed.broadcast },
    };
  } catch {
    return fallback;
  }
}

export function saveStudioPresets(presets: SavedStudioPresets): void {
  try {
    // Avoid storing huge base64 data URLs or transient blob URLs in localStorage
    const logoToSave =
      presets.logo.imageUrl.length > 350_000 || presets.logo.imageUrl.startsWith('blob:')
        ? { ...presets.logo, imageUrl: STUDIO_ASSETS.defaultEmblem }
        : presets.logo;
    const photosToSave = presets.photoOverlays.map((p) => ({
      ...p,
      visible: false,
      imageUrl:
        p.imageUrl.startsWith('blob:') || p.imageUrl.length > 300_000
          ? ''
          : p.imageUrl,
    }));
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ ...presets, logo: logoToSave, photoOverlays: photosToSave }),
    );
  } catch {
    // Quota exceeded or private mode — ignore cleanly
  }
}
