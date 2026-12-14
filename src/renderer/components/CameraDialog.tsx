import { Camera, Circle, RotateCcw, Square, Video, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

interface Props {
  /** Gets the photo (JPEG) or video (WebM) once you choose to keep it. */
  onCapture: (file: File) => void;
  onClose: () => void;
  /** Boards keep photos only. */
  allowVideo?: boolean;
}

type Mode = 'photo' | 'video';
type Stage = { kind: 'starting' } | { kind: 'live' } | { kind: 'recording'; since: number } | { kind: 'review'; file: File; url: string } | { kind: 'error'; message: string };

/** Ten minutes at this rate stays well under the 300 MB a single file may be. */
const VIDEO_BITS = 2_500_000;
const MAX_VIDEO_MS = 10 * 60 * 1000;

/**
 * Takes a photo or records a short video with this computer's camera. Nothing is kept until you press
 * "Use photo" or "Use video"; closing turns the camera off.
 */
export function CameraDialog({ onCapture, onClose, allowVideo = true }: Props) {
  const [mode, setMode] = useState<Mode>('photo');
  const [stage, setStage] = useState<Stage>(() => (typeof navigator !== 'undefined' && navigator.mediaDevices ? { kind: 'starting' } : { kind: 'error', message: 'This device does not offer a camera to Paroh.' }));
  const [now, setNow] = useState(0);
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const shutter = useRef<HTMLButtonElement>(null);
  // Bumped to open the camera again (Retake), so the effect below runs once more.
  const [session, setSession] = useState(0);

  // The camera (and, for video, the microphone) is on only while this is open and nothing is being reviewed.
  useEffect(() => {
    if (!navigator.mediaDevices) return;
    let live = true;
    const constraints: MediaStreamConstraints = { video: { width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: mode === 'video' };
    navigator.mediaDevices
      .getUserMedia(constraints)
      .then((s) => {
        if (!live) return s.getTracks().forEach((t) => t.stop());
        stream.current = s;
        if (video.current) {
          video.current.srcObject = s;
          void video.current.play().catch(() => {});
        }
        setStage({ kind: 'live' });
        shutter.current?.focus();
      })
      .catch((e: Error) => live && setStage({ kind: 'error', message: cameraError(e) }));
    return () => {
      live = false;
      if (recorder.current?.state === 'recording') recorder.current.stop();
      stream.current?.getTracks().forEach((t) => t.stop());
      stream.current = null;
    };
  }, [mode, session]);

  // A clock while recording, and a stop at the limit.
  useEffect(() => {
    if (stage.kind !== 'recording') return;
    const t = window.setInterval(() => {
      setNow(Date.now());
      if (Date.now() - stage.since >= MAX_VIDEO_MS) recorder.current?.stop();
    }, 250);
    return () => window.clearInterval(t);
  }, [stage]);

  // Esc closes.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      onClose();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  // A reviewed photo or video's preview URL is let go when it is replaced or the dialog closes.
  const reviewUrl = stage.kind === 'review' ? stage.url : null;
  useEffect(() => () => void (reviewUrl && URL.revokeObjectURL(reviewUrl)), [reviewUrl]);

  function stopCamera() {
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
  }

  function takePhoto() {
    const v = video.current;
    if (!v || !v.videoWidth) return;
    const canvas = document.createElement('canvas');
    canvas.width = v.videoWidth;
    canvas.height = v.videoHeight;
    canvas.getContext('2d')?.drawImage(v, 0, 0);
    canvas.toBlob(
      (blob) => {
        if (!blob) return setStage({ kind: 'error', message: 'The photo could not be taken. Try again.' });
        const file = new File([blob], `photo-${stamp()}.jpg`, { type: 'image/jpeg' });
        stopCamera();
        setStage({ kind: 'review', file, url: URL.createObjectURL(file) });
      },
      'image/jpeg',
      0.92,
    );
  }

  function startRecording() {
    const s = stream.current;
    if (!s) return;
    const type = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'].find((t) => MediaRecorder.isTypeSupported(t));
    const rec = new MediaRecorder(s, { ...(type ? { mimeType: type } : {}), videoBitsPerSecond: VIDEO_BITS });
    const chunks: Blob[] = [];
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    rec.onstop = () => {
      const file = new File(chunks, `video-${stamp()}.webm`, { type: 'video/webm' });
      stopCamera();
      setStage(file.size ? { kind: 'review', file, url: URL.createObjectURL(file) } : { kind: 'error', message: 'Nothing was recorded. Try again.' });
    };
    recorder.current = rec;
    rec.start(1000);
    const since = Date.now();
    setNow(since);
    setStage({ kind: 'recording', since });
  }

  const retake = () => {
    setStage({ kind: 'starting' });
    setSession((n) => n + 1);
  };

  const switchMode = (next: Mode) => {
    if (next === mode || stage.kind === 'recording') return;
    setStage({ kind: 'starting' });
    setMode(next);
  };

  // Drawn on the body, so a page that moves (the rooms rise into place) never pulls it out of the middle.
  return createPortal(
    <div className="cam-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="cam" role="dialog" aria-modal="true" aria-labelledby="cam-title">
        <div className="cam-head">
          <h2 id="cam-title">{stage.kind === 'review' ? (stage.file.type.startsWith('video') ? 'Keep this video?' : 'Keep this photo?') : 'Camera'}</h2>
          <button className="icon-btn small" aria-label="Close the camera" onClick={onClose}>
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        <div className="cam-stage">
          {stage.kind === 'review' ? (
            stage.file.type.startsWith('video') ? (
              <video className="cam-media" src={stage.url} controls aria-label="The video you recorded" />
            ) : (
              <img className="cam-media" src={stage.url} alt="The photo you took" />
            )
          ) : (
            <video ref={video} className="cam-media cam-live" muted playsInline aria-label="What the camera sees" />
          )}
          {stage.kind === 'starting' && <p className="cam-note">Opening the camera…</p>}
          {stage.kind === 'error' && (
            <p className="cam-note error-text" role="alert">
              {stage.message}
            </p>
          )}
          {stage.kind === 'recording' && (
            <p className="cam-rec" role="status">
              <span className="cam-rec-dot" aria-hidden="true" /> {clock(now - stage.since)}
            </p>
          )}
        </div>

        <div className="cam-actions">
          {stage.kind === 'review' ? (
            <>
              <button className="btn" onClick={retake}>
                <RotateCcw size={15} aria-hidden="true" /> Retake
              </button>
              <button className="btn btn-primary" onClick={() => onCapture(stage.file)}>
                {stage.file.type.startsWith('video') ? 'Use video' : 'Use photo'}
              </button>
            </>
          ) : (
            <>
              {allowVideo && (
                <div className="segmented" role="group" aria-label="Photo or video">
                  <button className={`seg-btn ${mode === 'photo' ? 'on' : ''}`} aria-pressed={mode === 'photo'} onClick={() => switchMode('photo')} disabled={stage.kind === 'recording'}>
                    <Camera size={14} aria-hidden="true" /> Photo
                  </button>
                  <button className={`seg-btn ${mode === 'video' ? 'on' : ''}`} aria-pressed={mode === 'video'} onClick={() => switchMode('video')} disabled={stage.kind === 'recording'}>
                    <Video size={14} aria-hidden="true" /> Video
                  </button>
                </div>
              )}
              {mode === 'photo' ? (
                <button ref={shutter} className="btn btn-primary cam-shutter" onClick={takePhoto} disabled={stage.kind !== 'live'}>
                  <Camera size={16} aria-hidden="true" /> Take photo
                </button>
              ) : stage.kind === 'recording' ? (
                <button ref={shutter} className="btn btn-primary cam-shutter" onClick={() => recorder.current?.stop()}>
                  <Square size={14} fill="currentColor" aria-hidden="true" /> Stop
                </button>
              ) : (
                <button ref={shutter} className="btn btn-primary cam-shutter" onClick={startRecording} disabled={stage.kind !== 'live'}>
                  <Circle size={14} fill="currentColor" aria-hidden="true" /> Record
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}

function cameraError(e: Error): string {
  if (e.name === 'NotAllowedError') return 'Paroh is not allowed to use the camera. On Ubuntu, check Settings → Privacy → Camera; on a phone, allow the camera for Paroh.';
  if (e.name === 'NotFoundError' || e.name === 'OverconstrainedError') return 'No camera was found on this device.';
  if (e.name === 'NotReadableError') return 'The camera is busy in another app. Close it there and try again.';
  return `The camera did not open: ${e.message}`;
}

function stamp(): string {
  const d = new Date();
  const two = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${two(d.getMonth() + 1)}${two(d.getDate())}-${two(d.getHours())}${two(d.getMinutes())}${two(d.getSeconds())}`;
}

function clock(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
