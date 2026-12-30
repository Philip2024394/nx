/**
 * Sample 2 — browser-side video probe + read helper.
 *
 * Validates that a user-selected video is one of the accepted container
 * formats, decodes its metadata to measure duration, and returns the
 * file as a data URL suitable for the IndexedDB image/media store.
 *
 * The duration check uses a hidden `<video>` element and the
 * `loadedmetadata` event — the browser decodes just the moov atom, so
 * even multi-megabyte files resolve quickly without streaming the full
 * payload. If decoding fails or duration cannot be determined, the
 * probe throws and the owner sees the error in the upload slot.
 */

export interface Sample2ProbedVideo {
  dataUrl: string;
  durationSec: number;
  byteLength: number;
  mime: string;
}

export interface Sample2VideoProbeOptions {
  /** Max accepted source bytes. Default 20MB raw. */
  maxSourceBytes?: number;
  /** Max accepted duration in seconds. Default 20. */
  maxDurationSec?: number;
}

/** Accepted MIME types for product video — surfaced in the upload UI. */
export const SAMPLE2_VIDEO_ACCEPT = 'video/mp4,video/webm';

/** Human-readable list for the "accepted formats" hint. */
export const SAMPLE2_VIDEO_ACCEPT_LABEL = 'MP4, WEBM';

/** Owner-sealed 2026-12-31: product video length cap. */
export const SAMPLE2_VIDEO_MAX_DURATION_SEC = 20;

export async function probeAndReadSample2Video(
  file: File,
  options: Sample2VideoProbeOptions = {},
): Promise<Sample2ProbedVideo> {
  const maxSourceBytes = options.maxSourceBytes ?? 20_000_000;
  const maxDurationSec = options.maxDurationSec ?? SAMPLE2_VIDEO_MAX_DURATION_SEC;

  if (!file.type.startsWith('video/')) {
    throw new Error('Please choose a video file.');
  }
  if (file.type !== 'video/mp4' && file.type !== 'video/webm') {
    throw new Error(`Unsupported format. Use ${SAMPLE2_VIDEO_ACCEPT_LABEL}.`);
  }
  if (file.size > maxSourceBytes) {
    throw new Error(
      `Video is too large (${Math.round(file.size / 1_000_000)}MB). Please choose one under ${Math.round(maxSourceBytes / 1_000_000)}MB.`,
    );
  }

  const durationSec = await measureDuration(file);
  if (!Number.isFinite(durationSec) || durationSec <= 0) {
    throw new Error('Could not read video length.');
  }
  if (durationSec > maxDurationSec + 0.5) {
    throw new Error(
      `Video is too long (${durationSec.toFixed(1)}s). Max ${maxDurationSec}s.`,
    );
  }

  const dataUrl = await fileToDataUrl(file);

  return {
    dataUrl,
    durationSec,
    byteLength: dataUrl.length,
    mime: file.type,
  };
}

function measureDuration(file: File): Promise<number> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const v = document.createElement('video');
    v.preload = 'metadata';
    v.muted = true;
    v.onloadedmetadata = () => {
      const d = v.duration;
      URL.revokeObjectURL(url);
      resolve(d);
    };
    v.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not decode video.'));
    };
    v.src = url;
  });
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(typeof r.result === 'string' ? r.result : '');
    r.onerror = () => reject(new Error('Could not read video file.'));
    r.readAsDataURL(file);
  });
}
