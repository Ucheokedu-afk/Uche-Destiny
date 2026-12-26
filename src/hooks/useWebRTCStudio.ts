import { useCallback, useEffect, useRef, useState } from 'react';
import type { RemoteCameraSummary } from '../types/studio';

const ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
];

export interface RemoteStreamEntry {
  clientId: string;
  slot: number;
  label: string;
  facing: 'user' | 'environment';
  stream: MediaStream;
  connectionState: RTCPeerConnectionState;
  resolution?: string;
  bitrateKbps?: number;
}

interface UseWebRTCStudioOptions {
  roomCode: string;
  programSlot: number;
  previewSlot: number;
  isLive: boolean;
  transitioning: boolean;
}

export function useWebRTCStudio({
  roomCode,
  programSlot,
  previewSlot,
  isLive,
  transitioning,
}: UseWebRTCStudioOptions) {
  const [wsConnected, setWsConnected] = useState(false);
  const [remoteCameras, setRemoteCameras] = useState<RemoteCameraSummary[]>([]);
  const [remoteStreams, setRemoteStreams] = useState<Record<number, RemoteStreamEntry>>({});
  const [reconnectingSlots, setReconnectingSlots] = useState<Record<number, boolean>>({});

  const wsRef = useRef<WebSocket | null>(null);
  const peersRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const pendingCandidatesRef = useRef<Map<string, RTCIceCandidateInit[]>>(new Map());
  const prevBytesRef = useRef<Map<string, { bytes: number; ts: number }>>(new Map());
  const clientIdRef = useRef<string>(`host-${Math.random().toString(36).slice(2, 9)}`);
  const reconnectTimerRef = useRef<number | null>(null);
  const roomRef = useRef(roomCode);
  roomRef.current = roomCode;

  const tallyRef = useRef({ programSlot, previewSlot, isLive, transitioning });
  tallyRef.current = { programSlot, previewSlot, isLive, transitioning };

  const sendWs = useCallback((payload: unknown) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  }, []);

  const closePeer = useCallback((clientId: string) => {
    const pc = peersRef.current.get(clientId);
    if (pc) {
      pc.onicecandidate = null;
      pc.ontrack = null;
      pc.onconnectionstatechange = null;
      pc.close();
      peersRef.current.delete(clientId);
    }
    pendingCandidatesRef.current.delete(clientId);
    prevBytesRef.current.delete(clientId);
  }, []);

  const handleOffer = useCallback(
    async (fromId: string, slot: number, sdp: RTCSessionDescriptionInit) => {
      closePeer(fromId);

      const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
      peersRef.current.set(fromId, pc);

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          sendWs({
            type: 'signal:ice',
            targetId: fromId,
            payload: event.candidate.toJSON(),
          });
        }
      };

      pc.ontrack = (event) => {
        const incomingStream = event.streams[0] || new MediaStream([event.track]);
        setRemoteStreams((prev) => {
          const existing = prev[slot];
          return {
            ...prev,
            [slot]: {
              clientId: fromId,
              slot,
              label: existing?.label || `Remote Phone ${slot}`,
              facing: existing?.facing || 'environment',
              stream: incomingStream,
              connectionState: pc.connectionState,
              resolution: existing?.resolution,
              bitrateKbps: existing?.bitrateKbps,
            },
          };
        });
        setReconnectingSlots((prev) => ({ ...prev, [slot]: false }));
      };

      pc.onconnectionstatechange = () => {
        const state = pc.connectionState;
        setRemoteStreams((prev) => {
          const entry = prev[slot];
          if (!entry || entry.clientId !== fromId) return prev;
          return { ...prev, [slot]: { ...entry, connectionState: state } };
        });

        if (state === 'disconnected') {
          setReconnectingSlots((prev) => ({ ...prev, [slot]: true }));
        } else if (state === 'connected') {
          setReconnectingSlots((prev) => ({ ...prev, [slot]: false }));
        } else if (state === 'failed') {
          setReconnectingSlots((prev) => ({ ...prev, [slot]: true }));
          sendWs({ type: 'camera:request-offer', targetId: fromId });
        } else if (state === 'closed') {
          setRemoteStreams((prev) => {
            if (prev[slot]?.clientId !== fromId) return prev;
            const next = { ...prev };
            delete next[slot];
            return next;
          });
        }
      };

      try {
        await pc.setRemoteDescription(new RTCSessionDescription(sdp));
        const queued = pendingCandidatesRef.current.get(fromId) || [];
        for (const cand of queued) {
          await pc.addIceCandidate(new RTCIceCandidate(cand));
        }
        pendingCandidatesRef.current.delete(fromId);

        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        sendWs({
          type: 'signal:answer',
          targetId: fromId,
          payload: answer,
        });
      } catch {
        closePeer(fromId);
      }
    },
    [closePeer, sendWs],
  );

  // Connect WebSocket signaling
  useEffect(() => {
    let unmounted = false;

    const connect = () => {
      if (unmounted) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${protocol}//${window.location.host}/ws/studio`);
      wsRef.current = ws;

      ws.onopen = () => {
        if (unmounted) return;
        setWsConnected(true);
        ws.send(
          JSON.stringify({
            type: 'join',
            role: 'host',
            room: roomRef.current,
            clientId: clientIdRef.current,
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
          const cams = Array.isArray(msg.cameras) ? (msg.cameras as RemoteCameraSummary[]) : [];
          setRemoteCameras(cams);
          // Sync current tally immediately
          ws.send(JSON.stringify({ type: 'tally:set', ...tallyRef.current }));
        } else if (type === 'tally:update') {
          if (Array.isArray(msg.cameras)) {
            const cams = msg.cameras as RemoteCameraSummary[];
            setRemoteCameras(cams);
            setRemoteStreams((prev) => {
              const next = { ...prev };
              let changed = false;
              for (const cam of cams) {
                const entry = next[cam.slot];
                if (entry && entry.clientId === cam.clientId) {
                  if (entry.label !== cam.label || entry.facing !== cam.facing) {
                    next[cam.slot] = { ...entry, label: cam.label, facing: cam.facing };
                    changed = true;
                  }
                }
              }
              return changed ? next : prev;
            });
          }
        } else if (type === 'camera:joined') {
          const cam = msg.camera as RemoteCameraSummary;
          if (cam) {
            setRemoteCameras((prev) => [
              ...prev.filter((c) => c.clientId !== cam.clientId),
              cam,
            ]);
          }
        } else if (type === 'camera:left') {
          const cid = String(msg.clientId || '');
          const slot = Number(msg.slot || 0);
          closePeer(cid);
          setRemoteCameras((prev) => prev.filter((c) => c.clientId !== cid));
          if (slot > 0) {
            setReconnectingSlots((prev) => ({ ...prev, [slot]: false }));
            setRemoteStreams((prev) => {
              if (prev[slot]?.clientId !== cid) return prev;
              const next = { ...prev };
              delete next[slot];
              return next;
            });
          }
        } else if (type === 'signal:offer') {
          await handleOffer(
            String(msg.fromId || ''),
            Number(msg.slot || 2),
            msg.payload as RTCSessionDescriptionInit,
          );
        } else if (type === 'signal:ice') {
          const fromId = String(msg.fromId || '');
          const candidate = msg.payload as RTCIceCandidateInit;
          const pc = peersRef.current.get(fromId);
          if (pc && pc.remoteDescription) {
            try {
              await pc.addIceCandidate(new RTCIceCandidate(candidate));
            } catch {
              // Ignore stale candidate
            }
          } else {
            const list = pendingCandidatesRef.current.get(fromId) || [];
            list.push(candidate);
            pendingCandidatesRef.current.set(fromId, list);
          }
        }
      };

      ws.onclose = () => {
        if (unmounted) return;
        setWsConnected(false);
        reconnectTimerRef.current = window.setTimeout(connect, 2500);
      };

      ws.onerror = () => {
        ws.close();
      };
    };

    connect();

    // Heartbeat keepalive
    const pingInterval = window.setInterval(() => {
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'ping' }));
      }
    }, 20000);

    return () => {
      unmounted = true;
      window.clearInterval(pingInterval);
      if (reconnectTimerRef.current) window.clearTimeout(reconnectTimerRef.current);
      if (wsRef.current) wsRef.current.close();
      for (const id of Array.from(peersRef.current.keys())) {
        closePeer(id);
      }
    };
  }, [roomCode, closePeer, handleOffer]);

  // Broadcast live tally state to all connected remote cameras whenever PGM/PVW/Live changes
  useEffect(() => {
    if (wsConnected) {
      sendWs({
        type: 'tally:set',
        programSlot,
        previewSlot,
        isLive,
        transitioning,
      });
    }
  }, [wsConnected, programSlot, previewSlot, isLive, transitioning, sendWs]);

  // Poll real WebRTC inbound stats (resolution & bitrate) every 2s
  useEffect(() => {
    const interval = window.setInterval(async () => {
      const updates: Array<{ slot: number; clientId: string; resolution?: string; bitrateKbps?: number }> = [];
      for (const [clientId, pc] of peersRef.current.entries()) {
        if (pc.connectionState !== 'connected') continue;
        try {
          const stats = await pc.getStats();
          stats.forEach((report) => {
            if (report.type === 'inbound-rtp' && report.kind === 'video') {
              const now = performance.now();
              const bytes = Number(report.bytesReceived || 0);
              const prev = prevBytesRef.current.get(clientId);
              let bitrateKbps: number | undefined;
              if (prev && now > prev.ts) {
                bitrateKbps = Math.max(0, Math.round(((bytes - prev.bytes) * 8) / (now - prev.ts)));
              }
              prevBytesRef.current.set(clientId, { bytes, ts: now });
              const width = Number(report.frameWidth || 0);
              const height = Number(report.frameHeight || 0);
              const resolution = width && height ? `${width}×${height}` : undefined;
              const matchingEntry = Object.values(remoteStreams).find((e) => e.clientId === clientId);
              if (matchingEntry) {
                updates.push({ slot: matchingEntry.slot, clientId, resolution, bitrateKbps });
              }
            }
          });
        } catch {
          // Ignore stats errors during teardown
        }
      }
      if (updates.length > 0) {
        setRemoteStreams((prev) => {
          const next = { ...prev };
          for (const u of updates) {
            if (next[u.slot]?.clientId === u.clientId) {
              next[u.slot] = {
                ...next[u.slot],
                resolution: u.resolution ?? next[u.slot].resolution,
                bitrateKbps: u.bitrateKbps ?? next[u.slot].bitrateKbps,
              };
            }
          }
          return next;
        });
      }
    }, 2000);

    return () => window.clearInterval(interval);
  }, [remoteStreams]);

  const requestReconnect = useCallback(
    (clientId: string) => {
      sendWs({ type: 'camera:request-offer', targetId: clientId });
    },
    [sendWs],
  );

  return {
    wsConnected,
    remoteCameras,
    remoteStreams,
    reconnectingSlots,
    requestReconnect,
  };
}
