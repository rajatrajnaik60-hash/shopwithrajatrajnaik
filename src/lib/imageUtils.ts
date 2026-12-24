import { doc, getDoc } from 'firebase/firestore';
import { db } from './firebase';

export interface PreparedImage {
  blob: Blob;
  fileName: string;
  mimeType: string;
  dataUrl: string | null;
}

const MAX_FIRESTORE_DATA_URL_LEN = 700_000;

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Unable to decode selected image.'));
    img.src = src;
  });
}

function canvasToBlob(canvas: HTMLCanvasElement, mimeType: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read image data.'));
    reader.readAsDataURL(blob);
  });
}

/**
 * Compresses and resizes an uploaded image in the browser so phone camera
 * photos (5–15MB, PNG, HEIC-decoded-by-browser, etc.) always upload reliably
 * and fit safely inside Firestore media fallback storage if needed.
 */
export async function prepareUploadImage(
  file: File,
  maxDimension = 1200
): Promise<PreparedImage> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImageElement(objectUrl);
    const origW = img.naturalWidth || img.width || 1;
    const origH = img.naturalHeight || img.height || 1;
    const scale = Math.min(1, maxDimension / Math.max(origW, origH));
    const targetW = Math.max(1, Math.round(origW * scale));
    const targetH = Math.max(1, Math.round(origH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas unavailable');
    }

    const preferPng = file.type === 'image/png' && maxDimension <= 800;
    if (!preferPng) {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, targetW, targetH);
    }
    ctx.drawImage(img, 0, 0, targetW, targetH);

    const outputMime = preferPng ? 'image/png' : 'image/jpeg';
    const qualities = preferPng ? [0.92] : [0.84, 0.72, 0.58];

    let chosenBlob: Blob | null = null;
    let chosenDataUrl: string | null = null;

    for (const q of qualities) {
      const blob = await canvasToBlob(canvas, outputMime, q);
      if (!blob) continue;
      const dataUrl = await blobToDataUrl(blob);
      chosenBlob = blob;
      if (dataUrl.length <= MAX_FIRESTORE_DATA_URL_LEN) {
        chosenDataUrl = dataUrl;
        break;
      }
      chosenDataUrl = null;
    }

    if (chosenBlob) {
      const ext = outputMime === 'image/png' ? 'png' : 'jpg';
      const baseName = file.name.replace(/\.[^.]+$/, '') || 'photo';
      return {
        blob: chosenBlob,
        fileName: `${baseName}.${ext}`,
        mimeType: outputMime,
        dataUrl: chosenDataUrl,
      };
    }
  } catch {
    // Fall back to original file if browser cannot decode into canvas
  } finally {
    URL.revokeObjectURL(objectUrl);
  }

  return {
    blob: file,
    fileName: file.name,
    mimeType: file.type || 'image/jpeg',
    dataUrl: null,
  };
}

const mediaLookupCache = new Map<string, Promise<string | null>>();

export function extractMediaId(src: string): string | null {
  if (!src) return null;
  const match = src.match(/[?&]m=([a-zA-Z0-9_\-]{4,128})/);
  return match ? match[1] : null;
}

export async function resolveMediaFallbackUrl(src: string): Promise<string | null> {
  const mediaId = extractMediaId(src);
  if (!mediaId) return null;

  const existing = mediaLookupCache.get(mediaId);
  if (existing) return existing;

  const lookupPromise = (async () => {
    try {
      const snap = await getDoc(doc(db, 'media', mediaId));
      if (!snap.exists()) return null;
      const data = snap.data() as { dataUrl?: unknown };
      if (typeof data.dataUrl === 'string' && data.dataUrl.startsWith('data:image/')) {
        return data.dataUrl;
      }
      return null;
    } catch {
      return null;
    }
  })();

  mediaLookupCache.set(mediaId, lookupPromise);
  return lookupPromise;
}
