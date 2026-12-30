/**
 * Lightweight Feedback Bus for GPU-composited floating popups (`+€95k`, `+25 Fans`,
 * `UNIT SYNC +3%`, `SHOUT ACTIVE`) and persisted 3D micro-camera-shake preference.
 */

export type FloatingFeedbackTone = 'cash' | 'fans' | 'sync' | 'shout' | 'elo' | 'info';

export interface FloatingFeedbackItem {
  id: number;
  text: string;
  tone: FloatingFeedbackTone;
  createdAt: number;
}

type FeedbackListener = (item: FloatingFeedbackItem) => void;

const listeners = new Set<FeedbackListener>();
let nextId = 1;

export function emitFloatingFeedback(text: string, tone: FloatingFeedbackTone = 'info'): void {
  if (!text || typeof window === 'undefined') return;
  const item: FloatingFeedbackItem = {
    id: nextId++,
    text,
    tone,
    createdAt: Date.now(),
  };
  for (const listener of listeners) {
    listener(item);
  }
}

export function subscribeFloatingFeedback(listener: FeedbackListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

// ---------------------------------------------------------------------------
// Persisted 3D Match Camera Shake Preference (capped & toggleable in Settings)
// ---------------------------------------------------------------------------

export const CAMERA_SHAKE_STORAGE_KEY = 'fm_camera_shake_v1';
const CAMERA_SHAKE_EVENT = 'fm:camera-shake-change';

export function getCameraShakeEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const raw = window.localStorage.getItem(CAMERA_SHAKE_STORAGE_KEY);
    if (raw === '0' || raw === 'false') return false;
    return true;
  } catch {
    return true;
  }
}

export function setCameraShakeEnabled(enabled: boolean): boolean {
  const next = Boolean(enabled);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(CAMERA_SHAKE_STORAGE_KEY, next ? '1' : '0');
    } catch {
      // ignore storage quota
    }
    window.dispatchEvent(new CustomEvent<boolean>(CAMERA_SHAKE_EVENT, { detail: next }));
  }
  return next;
}

export function subscribeCameraShake(cb: (enabled: boolean) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = (e: Event) => {
    cb(Boolean((e as CustomEvent<boolean>).detail));
  };
  window.addEventListener(CAMERA_SHAKE_EVENT, handler);
  return () => window.removeEventListener(CAMERA_SHAKE_EVENT, handler);
}
