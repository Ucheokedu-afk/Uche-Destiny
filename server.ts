import dotenv from 'dotenv';
dotenv.config();

import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { spawn, execFileSync } from 'child_process';
import type { ChildProcessWithoutNullStreams } from 'child_process';
import { WebSocketServer, WebSocket } from 'ws';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// Check once at startup whether FFmpeg binary is available for live RTMP relay
let ffmpegAvailable = false;
let ffmpegVersion = '';
try {
  const out = execFileSync('ffmpeg', ['-version'], { encoding: 'utf8', timeout: 3000 });
  ffmpegAvailable = true;
  ffmpegVersion = out.split('\n')[0]?.trim() || 'available';
} catch {
  ffmpegAvailable = false;
}

interface RemoteClientMeta {
  ws: WebSocket;
  clientId: string;
  role: 'host' | 'camera';
  room: string;
  slot?: number;
  label?: string;
  facing?: 'user' | 'environment';
  connectedAt: number;
}

interface RoomState {
  room: string;
  host: RemoteClientMeta | null;
  cameras: Map<string, RemoteClientMeta>;
  tally: {
    programSlot: number;
    previewSlot: number;
    isLive: boolean;
    transitioning: boolean;
  };
  updatedAt: number;
}

const rooms = new Map<string, RoomState>();

function sanitizeRoomCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 20) || 'DLS-101';
}

function getOrCreateRoom(roomCode: string): RoomState {
  const normalized = sanitizeRoomCode(roomCode);
  let state = rooms.get(normalized);
  if (!state) {
    state = {
      room: normalized,
      host: null,
      cameras: new Map<string, RemoteClientMeta>(),
      tally: {
        programSlot: 1,
        previewSlot: 2,
        isLive: false,
        transitioning: false,
      },
      updatedAt: Date.now(),
    };
    rooms.set(normalized, state);
  }
  return state;
}

function safeSend(ws: WebSocket | undefined | null, payload: unknown): void {
  if (ws && ws.readyState === WebSocket.OPEN) {
    try {
      ws.send(JSON.stringify(payload));
    } catch {
      // Socket closed mid-send
    }
  }
}

function serializeRoomCameras(roomState: RoomState) {
  return Array.from(roomState.cameras.values()).map((cam) => ({
    clientId: cam.clientId,
    slot: cam.slot ?? 2,
    label: cam.label || `Remote Camera ${cam.slot ?? 2}`,
    facing: cam.facing || 'environment',
    connectedAt: cam.connectedAt,
  }));
}

function broadcastTally(roomState: RoomState): void {
  const message = {
    type: 'tally:update',
    tally: roomState.tally,
    cameras: serializeRoomCameras(roomState),
  };
  safeSend(roomState.host?.ws, message);
  for (const cam of roomState.cameras.values()) {
    safeSend(cam.ws, message);
  }
}

function validateRtmpTarget(rtmpUrl: string, streamKey: string): { ok: true; fullUrl: string } | { ok: false; error: string } {
  const cleanUrl = rtmpUrl.trim();
  const cleanKey = streamKey.trim();

  if (!cleanUrl) {
    return { ok: false, error: 'Stream server URL is required.' };
  }
  if (!/^rtmps?:\/\/[a-zA-Z0-9.-]+(?::\d{1,5})?\/[\w\-./%]*$/.test(cleanUrl)) {
    return { ok: false, error: 'Stream URL must start with rtmp:// or rtmps:// and contain only valid host and path characters.' };
  }
  if (cleanKey && !/^[a-zA-Z0-9_\-?=&.%]+$/.test(cleanKey)) {
    return { ok: false, error: 'Stream key contains invalid characters.' };
  }

  const base = cleanUrl.endsWith('/') ? cleanUrl : `${cleanUrl}/`;
  const fullUrl = cleanKey ? `${base}${cleanKey}` : cleanUrl;
  return { ok: true, fullUrl };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, uptime: process.uptime() });
  });

  app.get('/api/broadcast/capabilities', (_req, res) => {
    const metaGraphLiveReady = Boolean(process.env.META_ACCESS_TOKEN);
    res.json({
      ffmpegAvailable,
      ffmpegVersion: ffmpegAvailable ? ffmpegVersion : null,
      metaOAuthConfigured: Boolean(process.env.META_APP_ID && process.env.META_APP_SECRET),
      metaGraphLiveReady,
      activeRooms: rooms.size,
      facebookRtmpsDefault: 'rtmps://live-api-s.facebook.com:443/rtmp/',
    });
  });

  // Creates a Facebook Live video via Meta Graph API so Public (EVERYONE) / Only me (SELF) is enforced server-side
  app.post('/api/facebook/create-live', async (req, res) => {
    const authHeader = String(req.headers.authorization || '');
    const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const accessToken = bearerToken || (process.env.META_ACCESS_TOKEN || '').trim();

    if (!accessToken) {
      res.status(400).json({
        error:
          'Meta Graph API is not configured on the server. Manual RTMP stream keys cannot override Facebook privacy — change Audience inside Facebook Live Producer before going live.',
      });
      return;
    }

    const body = (req.body || {}) as Record<string, unknown>;
    const rawPrivacy = String(body.privacy || 'SELF').toUpperCase();
    // Strictly allow only EVERYONE (Public) or SELF (Only me)
    const privacyValue = rawPrivacy === 'EVERYONE' ? 'EVERYONE' : 'SELF';
    const title = String(body.title || 'Dxtiny Live Studio Broadcast').slice(0, 255);
    const description = String(body.description || '').slice(0, 2000);
    const targetId = String(body.targetId || process.env.META_TARGET_ID || 'me')
      .replace(/[^a-zA-Z0-9_-]/g, '') || 'me';

    try {
      const form = new URLSearchParams();
      form.set('status', 'LIVE_NOW');
      form.set('title', title);
      form.set('description', description);
      form.set('privacy', JSON.stringify({ value: privacyValue }));

      const fbRes = await fetch(
        `https://graph.facebook.com/v21.0/${encodeURIComponent(targetId)}/live_videos`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: form.toString(),
        },
      );

      const data = (await fbRes.json()) as {
        id?: string;
        secure_stream_url?: string;
        stream_url?: string;
        error?: { message?: string };
      };

      if (!fbRes.ok || (!data.secure_stream_url && !data.stream_url)) {
        res.status(fbRes.status || 502).json({
          error:
            data.error?.message ||
            'Facebook rejected the live video creation request. Verify permissions (publish_video / pages_manage_posts).',
        });
        return;
      }

      const fullStreamUrl = String(data.secure_stream_url || data.stream_url || '');
      const lastSlash = fullStreamUrl.lastIndexOf('/');
      const rtmpUrl = lastSlash > 0 ? fullStreamUrl.slice(0, lastSlash + 1) : fullStreamUrl;
      const streamKey = lastSlash > 0 ? fullStreamUrl.slice(lastSlash + 1) : '';

      res.json({
        liveVideoId: data.id || null,
        privacy: privacyValue,
        rtmpUrl,
        streamKey,
      });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Unable to contact Meta Graph API.',
      });
    }
  });

  app.get('/api/rooms/:roomId', (req, res) => {
    const code = sanitizeRoomCode(req.params.roomId);
    const roomState = rooms.get(code);
    if (!roomState) {
      res.json({
        room: code,
        hostConnected: false,
        cameras: [],
        tally: { programSlot: 1, previewSlot: 2, isLive: false, transitioning: false },
      });
      return;
    }
    res.json({
      room: code,
      hostConnected: Boolean(roomState.host && roomState.host.ws.readyState === WebSocket.OPEN),
      cameras: serializeRoomCameras(roomState),
      tally: roomState.tally,
    });
  });

  const server = http.createServer(app);

  // Two distinct WebSocket endpoints sharing port 3000 via manual upgrade routing
  const studioWss = new WebSocketServer({ noServer: true });
  const rtmpWss = new WebSocketServer({ noServer: true });

  server.on('clientError', (err: NodeJS.ErrnoException, socket) => {
    if (err.code === 'ECONNRESET' || !socket.writable) {
      socket.destroy();
      return;
    }
    try {
      socket.end('HTTP/1.1 400 Bad Request\r\n\r\n');
    } catch {
      socket.destroy();
    }
  });

  server.on('upgrade', (request, socket, head) => {
    socket.on('error', () => {
      // Prevent unhandled socket errors during abrupt client disconnects
    });
    const urlPath = (request.url || '').split('?')[0];
    if (urlPath === '/ws/studio') {
      studioWss.handleUpgrade(request, socket, head, (ws) => {
        studioWss.emit('connection', ws, request);
      });
    } else if (urlPath === '/ws/rtmp') {
      rtmpWss.handleUpgrade(request, socket, head, (ws) => {
        rtmpWss.emit('connection', ws, request);
      });
    }
    // Leave other upgrade requests (e.g. Vite HMR/ping) for Vite's attached upgrade listener
  });

  // --- Studio WebRTC Signaling & Tally WebSocket ---
  studioWss.on('connection', (ws) => {
    let meta: RemoteClientMeta | null = null;
    ws.on('error', () => {
      // Ignore client socket errors (e.g. abrupt mobile disconnect)
    });

    ws.on('message', (raw) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(raw.toString());
      } catch {
        return;
      }

      const type = String(msg.type || '');

      if (type === 'join') {
        const role = msg.role === 'host' ? 'host' : 'camera';
        const roomCode = sanitizeRoomCode(String(msg.room || 'DLS-101'));
        const clientId = String(msg.clientId || `${role}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`);
        const roomState = getOrCreateRoom(roomCode);

        // Leave previous room if switching
        if (meta && meta.room !== roomCode) {
          const prev = rooms.get(meta.room);
          if (prev) {
            if (meta.role === 'host' && prev.host?.clientId === meta.clientId) {
              prev.host = null;
            } else {
              prev.cameras.delete(meta.clientId);
            }
            broadcastTally(prev);
          }
        }

        meta = {
          ws,
          clientId,
          role,
          room: roomCode,
          slot: typeof msg.slot === 'number' ? Math.min(4, Math.max(1, msg.slot)) : undefined,
          label: typeof msg.label === 'string' ? msg.label.slice(0, 40) : undefined,
          facing: msg.facing === 'user' ? 'user' : 'environment',
          connectedAt: Date.now(),
        };

        if (role === 'host') {
          roomState.host = meta;
          safeSend(ws, {
            type: 'joined',
            role: 'host',
            room: roomCode,
            clientId,
            tally: roomState.tally,
            cameras: serializeRoomCameras(roomState),
          });
          // Notify connected remote cameras that host is online so they can re-initiate
          for (const cam of roomState.cameras.values()) {
            safeSend(cam.ws, { type: 'host:ready', room: roomCode });
          }
        } else {
          // Enforce slot uniqueness gracefully: replace stale entry for same clientId or notify host
          roomState.cameras.set(clientId, meta);
          safeSend(ws, {
            type: 'joined',
            role: 'camera',
            room: roomCode,
            clientId,
            slot: meta.slot ?? 2,
            tally: roomState.tally,
            hostOnline: Boolean(roomState.host && roomState.host.ws.readyState === WebSocket.OPEN),
          });
          safeSend(roomState.host?.ws, {
            type: 'camera:joined',
            camera: {
              clientId,
              slot: meta.slot ?? 2,
              label: meta.label || `Remote Camera ${meta.slot ?? 2}`,
              facing: meta.facing || 'environment',
              connectedAt: meta.connectedAt,
            },
          });
          broadcastTally(roomState);
        }
        return;
      }

      if (!meta) return;
      const roomState = rooms.get(meta.room);
      if (!roomState) return;

      if (type === 'tally:set' && meta.role === 'host') {
        roomState.tally = {
          programSlot: Number(msg.programSlot) || 1,
          previewSlot: Number(msg.previewSlot) || 2,
          isLive: Boolean(msg.isLive),
          transitioning: Boolean(msg.transitioning),
        };
        roomState.updatedAt = Date.now();
        broadcastTally(roomState);
        return;
      }

      if (type === 'camera:update' && meta.role === 'camera') {
        if (typeof msg.label === 'string') meta.label = msg.label.slice(0, 40);
        if (msg.facing === 'user' || msg.facing === 'environment') meta.facing = msg.facing;
        if (typeof msg.slot === 'number') meta.slot = Math.min(4, Math.max(1, msg.slot));
        broadcastTally(roomState);
        return;
      }

      if (type === 'signal:offer' || type === 'signal:answer' || type === 'signal:ice') {
        const targetId = String(msg.targetId || '');
        if (meta.role === 'host') {
          const targetCam = roomState.cameras.get(targetId);
          safeSend(targetCam?.ws, {
            type,
            fromId: meta.clientId,
            payload: msg.payload,
          });
        } else {
          safeSend(roomState.host?.ws, {
            type,
            fromId: meta.clientId,
            slot: meta.slot ?? 2,
            payload: msg.payload,
          });
        }
        return;
      }

      if (type === 'camera:request-offer' && meta.role === 'host') {
        const targetId = String(msg.targetId || '');
        const targetCam = roomState.cameras.get(targetId);
        safeSend(targetCam?.ws, { type: 'host:ready', room: meta.room });
        return;
      }

      if (type === 'ping') {
        safeSend(ws, { type: 'pong', ts: Date.now() });
      }
    });

    ws.on('close', () => {
      if (!meta) return;
      const roomState = rooms.get(meta.room);
      if (!roomState) return;
      if (meta.role === 'host' && roomState.host?.clientId === meta.clientId) {
        roomState.host = null;
        for (const cam of roomState.cameras.values()) {
          safeSend(cam.ws, { type: 'host:offline' });
        }
      } else if (meta.role === 'camera') {
        const deleted = roomState.cameras.delete(meta.clientId);
        if (deleted) {
          safeSend(roomState.host?.ws, {
            type: 'camera:left',
            clientId: meta.clientId,
            slot: meta.slot ?? 2,
          });
          broadcastTally(roomState);
        }
      }

      if (!roomState.host && roomState.cameras.size === 0) {
        rooms.delete(meta.room);
      }
    });
  });

  // --- Real-Time FFmpeg RTMP / RTMPS Relay WebSocket ---
  rtmpWss.on('connection', (ws) => {
    let ffmpegProc: ChildProcessWithoutNullStreams | null = null;
    let isStopping = false;

    ws.on('error', () => {
      cleanupFfmpeg();
    });

    const cleanupFfmpeg = () => {
      const proc = ffmpegProc;
      ffmpegProc = null;
      if (!proc) return;
      isStopping = true;
      if (proc.stdin && !proc.stdin.destroyed) {
        try {
          proc.stdin.end();
        } catch {
          // ignore
        }
      }
      if (!proc.killed) {
        try {
          proc.kill('SIGINT');
        } catch {
          // ignore
        }
      }
    };

    ws.on('message', (data, isBinary) => {
      if (!isBinary) {
        let msg: Record<string, unknown>;
        try {
          msg = JSON.parse(data.toString());
        } catch {
          return;
        }

        if (msg.type === 'stop') {
          cleanupFfmpeg();
          safeSend(ws, { type: 'rtmp:status', state: 'stopped', message: 'Broadcast stopped.' });
          return;
        }

        if (msg.type === 'start') {
          if (!ffmpegAvailable) {
            safeSend(ws, {
              type: 'rtmp:status',
              state: 'error',
              message: 'Server FFmpeg relay is unavailable on this host. You can still record the full mixed output locally.',
            });
            return;
          }

          const validation = validateRtmpTarget(String(msg.rtmpUrl || ''), String(msg.streamKey || ''));
          if (!validation.ok) {
            safeSend(ws, { type: 'rtmp:status', state: 'error', message: validation.error });
            return;
          }

          cleanupFfmpeg();
          isStopping = false;

          const width = Math.min(1920, Math.max(640, Number(msg.width) || 1280));
          const height = Math.min(1080, Math.max(360, Number(msg.height) || 720));
          const fps = Math.min(60, Math.max(24, Number(msg.fps) || 30));
          const videoBitrate = Math.min(8000, Math.max(1000, Number(msg.videoBitrateKbps) || 3500));
          const audioBitrate = Math.min(256, Math.max(64, Number(msg.audioBitrateKbps) || 128));
          const hasAudio = Boolean(msg.hasAudio);
          const keyframeInterval = fps * 2;

          // Facebook Live requires an audio stream; synthesize silent stereo AAC if no mic is active yet
          const args = hasAudio
            ? [
                '-loglevel', 'info',
                '-fflags', '+genpts',
                '-i', 'pipe:0',
                '-c:v', 'libx264',
                '-preset', 'veryfast',
                '-tune', 'zerolatency',
                '-pix_fmt', 'yuv420p',
                '-r', String(fps),
                '-s', `${width}x${height}`,
                '-b:v', `${videoBitrate}k`,
                '-maxrate', `${videoBitrate}k`,
                '-bufsize', `${videoBitrate * 2}k`,
                '-g', String(keyframeInterval),
                '-keyint_min', String(keyframeInterval),
                '-c:a', 'aac',
                '-b:a', `${audioBitrate}k`,
                '-ar', '44100',
                '-ac', '2',
                '-f', 'flv',
                validation.fullUrl,
              ]
            : [
                '-loglevel', 'info',
                '-fflags', '+genpts',
                '-i', 'pipe:0',
                '-f', 'lavfi',
                '-i', 'anullsrc=channel_layout=stereo:sample_rate=44100',
                '-map', '0:v:0',
                '-map', '1:a:0',
                '-shortest',
                '-c:v', 'libx264',
                '-preset', 'veryfast',
                '-tune', 'zerolatency',
                '-pix_fmt', 'yuv420p',
                '-r', String(fps),
                '-s', `${width}x${height}`,
                '-b:v', `${videoBitrate}k`,
                '-maxrate', `${videoBitrate}k`,
                '-bufsize', `${videoBitrate * 2}k`,
                '-g', String(keyframeInterval),
                '-keyint_min', String(keyframeInterval),
                '-c:a', 'aac',
                '-b:a', `${audioBitrate}k`,
                '-ar', '44100',
                '-ac', '2',
                '-f', 'flv',
                validation.fullUrl,
              ];

          try {
            const proc = spawn('ffmpeg', args, { shell: false });
            ffmpegProc = proc;

            // CRITICAL: Attach error listeners to stdin/stdout/stderr so EPIPE never crashes Node
            proc.stdin.on('error', () => {
              if (ffmpegProc === proc) {
                ffmpegProc = null;
              }
            });
            proc.stdout.on('error', () => {});
            proc.stderr.on('error', () => {});

            safeSend(ws, {
              type: 'rtmp:status',
              state: 'connecting',
              message: 'Encoding mixed Program output and connecting to RTMP destination...',
            });

            let hasReportedLive = false;
            proc.stderr.on('data', (chunk: Buffer) => {
              const line = chunk.toString();
              if (/frame=\s*\d+/.test(line)) {
                const frameMatch = line.match(/frame=\s*(\d+)/);
                const fpsMatch = line.match(/fps=\s*([\d.]+)/);
                const bitrateMatch = line.match(/bitrate=\s*([\d.]+kbits\/s)/);
                const timeMatch = line.match(/time=([\d:.]+)/);

                if (!hasReportedLive) {
                  hasReportedLive = true;
                  safeSend(ws, {
                    type: 'rtmp:status',
                    state: 'live',
                    message: 'Live broadcast active.',
                  });
                }

                safeSend(ws, {
                  type: 'rtmp:stats',
                  frames: frameMatch ? Number(frameMatch[1]) : 0,
                  fps: fpsMatch ? Number(fpsMatch[1]) : fps,
                  bitrate: bitrateMatch ? bitrateMatch[1] : `${videoBitrate}kbits/s`,
                  time: timeMatch ? timeMatch[1] : '00:00:00',
                });
              } else if (/Connection refused|Error opening output|Immediate exit|Invalid argument|Failed to resolve|does not contain any stream/i.test(line)) {
                // Scrub stream key before forwarding message
                const scrubbed = String(msg.streamKey || '').trim()
                  ? line.split(String(msg.streamKey).trim()).join('***')
                  : line;
                safeSend(ws, {
                  type: 'rtmp:status',
                  state: 'error',
                  message: `RTMP destination rejected connection: ${scrubbed.trim().slice(0, 180)}`,
                });
              }
            });

            proc.on('error', (err) => {
              if (ffmpegProc === proc) ffmpegProc = null;
              safeSend(ws, {
                type: 'rtmp:status',
                state: 'error',
                message: `Encoder error: ${err.message}`,
              });
            });

            proc.on('close', (code) => {
              if (ffmpegProc === proc) ffmpegProc = null;
              if (!isStopping && code !== 0) {
                safeSend(ws, {
                  type: 'rtmp:status',
                  state: 'error',
                  message: `Stream ended unexpectedly (code ${code}). Verify your destination URL and stream key.`,
                });
              } else if (!isStopping) {
                safeSend(ws, {
                  type: 'rtmp:status',
                  state: 'stopped',
                  message: 'Broadcast ended cleanly.',
                });
              }
            });
          } catch (err) {
            safeSend(ws, {
              type: 'rtmp:status',
              state: 'error',
              message: err instanceof Error ? err.message : 'Unable to start encoder.',
            });
          }
        }
        return;
      }

      // Binary video/audio chunk from MediaRecorder -> FFmpeg stdin
      const proc = ffmpegProc;
      if (proc && !isStopping && !proc.killed && proc.stdin && proc.stdin.writable && !proc.stdin.destroyed) {
        try {
          proc.stdin.write(data, (err) => {
            if (err && ffmpegProc === proc) {
              cleanupFfmpeg();
            }
          });
        } catch {
          cleanupFfmpeg();
        }
      }
    });

    ws.on('close', () => {
      cleanupFfmpeg();
    });
  });

  // --- Serve Vite in Dev or Built Static Files in Prod ---
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        ws: { server },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Dxtiny Live Studio server running on http://localhost:${PORT}`);
    console.log(`FFmpeg RTMP relay: ${ffmpegAvailable ? 'READY' : 'UNAVAILABLE'}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Dxtiny Live Studio server:', err);
  process.exit(1);
});
