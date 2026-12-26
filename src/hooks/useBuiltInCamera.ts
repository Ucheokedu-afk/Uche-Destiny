import { useCallback, useEffect, useRef, useState } from 'react';

export interface BuiltInCameraState {
  stream: MediaStream | null;
  active: boolean;
  facing: 'user' | 'environment';
  mirrorFront: boolean;
  audioEnabled: boolean;
  resolution: string;
  error: string | null;
  loading: boolean;
  videoDevices: MediaDeviceInfo[];
  audioDevices: MediaDeviceInfo[];
  selectedVideoDeviceId: string;
  selectedAudioDeviceId: string;
}

export function useBuiltInCamera() {
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [micStream, setMicStream] = useState<MediaStream | null>(null);
  const [facing, setFacing] = useState<'user' | 'environment'>('environment');
  const [mirrorFront, setMirrorFront] = useState<boolean>(true);
  const [audioEnabled, setAudioEnabled] = useState<boolean>(true);
  const [resolution, setResolution] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const [micError, setMicError] = useState<string | null>(null);
  const [micLoading, setMicLoading] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(false);
  const [videoDevices, setVideoDevices] = useState<MediaDeviceInfo[]>([]);
  const [audioDevices, setAudioDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedVideoDeviceId, setSelectedVideoDeviceId] = useState<string>('');
  const [selectedAudioDeviceId, setSelectedAudioDeviceId] = useState<string>('');

  const streamRef = useRef<MediaStream | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);

  const refreshDevices = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      setVideoDevices(devices.filter((d) => d.kind === 'videoinput'));
      setAudioDevices(devices.filter((d) => d.kind === 'audioinput'));
    } catch {
      // Device enumeration may be blocked until permission is granted
    }
  }, []);

  const stopMicOnly = useCallback(() => {
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((track) => track.stop());
      micStreamRef.current = null;
    }
    setMicStream(null);
    setMicError(null);
  }, []);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setStream(null);
    setResolution('');
    setError(null);
  }, []);

  const startMicOnly = useCallback(
    async (opts?: { nextAudioId?: string }) => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setMicError('Microphone API is unavailable on this browser. Open over HTTPS.');
        return null;
      }

      const targetAudioId =
        opts?.nextAudioId !== undefined ? opts.nextAudioId : selectedAudioDeviceId;

      setMicLoading(true);
      setMicError(null);

      // Stop prior standalone mic track before opening a new one
      if (micStreamRef.current) {
        micStreamRef.current.getTracks().forEach((t) => t.stop());
        micStreamRef.current = null;
      }

      try {
        const audioConstraint: MediaTrackConstraints = targetAudioId
          ? { deviceId: { exact: targetAudioId }, echoCancellation: true, noiseSuppression: true }
          : { echoCancellation: true, noiseSuppression: true };

        let newMicStream: MediaStream;
        try {
          newMicStream = await navigator.mediaDevices.getUserMedia({
            video: false,
            audio: audioConstraint,
          });
        } catch {
          newMicStream = await navigator.mediaDevices.getUserMedia({
            video: false,
            audio: true,
          });
        }

        const audioTracks = newMicStream.getAudioTracks();
        if (audioTracks.length === 0) {
          setMicError('No microphone input track was returned by your device.');
          setMicLoading(false);
          return null;
        }

        audioTracks.forEach((t) => {
          t.enabled = true;
        });

        setAudioEnabled(true);
        micStreamRef.current = newMicStream;
        setMicStream(newMicStream);
        await refreshDevices();
        setMicLoading(false);
        return newMicStream;
      } catch (err) {
        const message =
          err instanceof Error
            ? err.name === 'NotAllowedError'
              ? 'Microphone permission was denied. Allow mic access in your browser settings.'
              : err.name === 'NotFoundError'
                ? 'No microphone detected on this device.'
                : err.message
            : 'Unable to access microphone.';
        setMicError(message);
        setMicLoading(false);
        return null;
      }
    },
    [refreshDevices, selectedAudioDeviceId],
  );

  const startCamera = useCallback(
    async (opts?: {
      nextFacing?: 'user' | 'environment';
      nextDeviceId?: string;
      nextAudioId?: string;
      nextAudioEnabled?: boolean;
    }) => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setError('Camera API is unavailable on this browser. Open over HTTPS on iPhone Safari or Chrome.');
        return null;
      }

      const targetFacing = opts?.nextFacing ?? facing;
      const targetDeviceId = opts?.nextDeviceId !== undefined ? opts.nextDeviceId : selectedVideoDeviceId;
      const targetAudioId = opts?.nextAudioId !== undefined ? opts.nextAudioId : selectedAudioDeviceId;
      const targetAudio = opts?.nextAudioEnabled !== undefined ? opts.nextAudioEnabled : audioEnabled;

      setLoading(true);
      setError(null);
      setMicError(null);

      // Release prior tracks before switching lens (required on iOS Safari)
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
      // Also release standalone mic handle so iOS Safari never conflicts over two mic sessions
      if (micStreamRef.current) {
        micStreamRef.current.getTracks().forEach((t) => t.stop());
        micStreamRef.current = null;
        setMicStream(null);
      }

      try {
        const videoConstraint: MediaTrackConstraints = targetDeviceId
          ? {
              deviceId: { exact: targetDeviceId },
              width: { ideal: 1280, max: 1920 },
              height: { ideal: 720, max: 1080 },
              frameRate: { ideal: 30, max: 30 },
            }
          : {
              facingMode: { ideal: targetFacing },
              width: { ideal: 1280, max: 1920 },
              height: { ideal: 720, max: 1080 },
              frameRate: { ideal: 30, max: 30 },
            };

        const audioConstraint: boolean | MediaTrackConstraints = targetAudio
          ? targetAudioId
            ? { deviceId: { exact: targetAudioId }, echoCancellation: true, noiseSuppression: true }
            : { echoCancellation: true, noiseSuppression: true }
          : false;

        let newStream: MediaStream;
        try {
          newStream = await navigator.mediaDevices.getUserMedia({
            video: videoConstraint,
            audio: audioConstraint,
          });
        } catch {
          // Fallback to simpler constraint for older phones or desktop webcams without facingMode
          try {
            newStream = await navigator.mediaDevices.getUserMedia({
              video: true,
              audio: targetAudio,
            });
          } catch (videoAudioErr) {
            if (targetAudio) {
              // Retry video-only so camera still works while clearly reporting the mic failure
              newStream = await navigator.mediaDevices.getUserMedia({
                video: true,
                audio: false,
              });
              setMicError(
                videoAudioErr instanceof Error
                  ? `Camera started, but microphone failed: ${videoAudioErr.message}`
                  : 'Camera started, but microphone could not be opened.',
              );
            } else {
              throw videoAudioErr;
            }
          }
        }

        if (targetAudio && newStream.getAudioTracks().length === 0) {
          setMicError((prev) => prev || 'No active microphone track detected.');
        } else {
          newStream.getAudioTracks().forEach((track) => {
            track.enabled = targetAudio;
          });
        }

        streamRef.current = newStream;
        setStream(newStream);
        setFacing(targetFacing);

        const videoTrack = newStream.getVideoTracks()[0];
        if (videoTrack) {
          const settings = videoTrack.getSettings();
          if (settings.width && settings.height) {
            setResolution(`${settings.width}×${settings.height}`);
          }
          if (settings.facingMode === 'user' || settings.facingMode === 'environment') {
            setFacing(settings.facingMode);
          }
        }

        await refreshDevices();
        setLoading(false);
        return newStream;
      } catch (err) {
        const message =
          err instanceof Error
            ? err.name === 'NotAllowedError'
              ? 'Camera or microphone permission was denied. Allow access in your browser settings.'
              : err.message
            : 'Unable to access built-in camera.';
        setError(message);
        setLoading(false);
        return null;
      }
    },
    [audioEnabled, facing, refreshDevices, selectedAudioDeviceId, selectedVideoDeviceId],
  );

  const flipCamera = useCallback(async () => {
    const nextFacing = facing === 'user' ? 'environment' : 'user';
    setSelectedVideoDeviceId('');
    if (streamRef.current) {
      await startCamera({ nextFacing, nextDeviceId: '' });
    } else {
      setFacing(nextFacing);
    }
  }, [facing, startCamera]);

  const toggleAudio = useCallback(() => {
    setAudioEnabled((prev) => {
      const next = !prev;
      if (streamRef.current) {
        streamRef.current.getAudioTracks().forEach((track) => {
          track.enabled = next;
        });
      }
      if (micStreamRef.current) {
        micStreamRef.current.getAudioTracks().forEach((track) => {
          track.enabled = next;
        });
      }
      return next;
    });
  }, []);

  useEffect(() => {
    void refreshDevices();
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
      if (micStreamRef.current) {
        micStreamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, [refreshDevices]);

  const activeHostAudioTrack =
    stream?.getAudioTracks()[0] || micStream?.getAudioTracks()[0] || null;

  return {
    stream,
    micStream,
    active: Boolean(stream),
    micActive: Boolean(micStream),
    hasLiveAudioTrack: Boolean(activeHostAudioTrack && activeHostAudioTrack.readyState === 'live'),
    micTrackLabel: activeHostAudioTrack?.label || '',
    micError,
    micLoading,
    facing,
    mirrorFront,
    setMirrorFront,
    audioEnabled,
    resolution,
    error,
    loading,
    videoDevices,
    audioDevices,
    selectedVideoDeviceId,
    setSelectedVideoDeviceId,
    selectedAudioDeviceId,
    setSelectedAudioDeviceId,
    startCamera,
    stopCamera,
    startMicOnly,
    stopMicOnly,
    flipCamera,
    toggleAudio,
    refreshDevices,
  };
}
