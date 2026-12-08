export const MAX_RAW_IMAGE_BYTES = 15 * 1024 * 1024; // 15MB raw phone camera tolerance prior to fast compression
export const MAX_COMPRESSED_BYTES = 500 * 1024; // 500KB
export const MAX_IMAGE_DIMENSION = 1000; // 1000px

const ACCEPTED_EXT_REGEX = /\.(jpe?g|png|webp|gif|heic|heif)$/i;
const HEIC_EXT_REGEX = /\.(heic|heif)$/i;

export type UploadImageKind =
  | 'cover'
  | 'profile'
  | 'product'
  | 'product-extra'
  | 'advert'
  | 'market-cover'
  | 'market-gallery';

export function isAcceptedImageFile(file: File): boolean {
  return (
    file.type.startsWith('image/') ||
    ACCEPTED_EXT_REGEX.test(file.name)
  );
}

export function isHeicFile(file: File): boolean {
  const mime = (file.type || '').toLowerCase();
  return mime === 'image/heic' || mime === 'image/heif' || HEIC_EXT_REGEX.test(file.name);
}

function loadHtmlImageFromBlob(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(blob);
    const el = new Image();
    el.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(el);
    };
    el.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      // Fallback via FileReader data URL for Android WebViews where blob: URLs occasionally fail
      const reader = new FileReader();
      reader.onload = () => {
        const el2 = new Image();
        el2.onload = () => resolve(el2);
        el2.onerror = () => reject(new Error('Could not open this photo. Please pick a JPG, PNG, or HEIC picture.'));
        el2.src = typeof reader.result === 'string' ? reader.result : '';
      };
      reader.onerror = () => reject(new Error('Could not open this photo. Please pick a JPG, PNG, or HEIC picture.'));
      reader.readAsDataURL(blob);
    };
    el.src = objectUrl;
  });
}

async function decodeDrawableSource(
  blob: Blob
): Promise<{ source: CanvasImageSource; width: number; height: number; close?: () => void }> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(blob);
      if (bitmap.width > 0 && bitmap.height > 0) {
        return {
          source: bitmap,
          width: bitmap.width,
          height: bitmap.height,
          close: () => bitmap.close(),
        };
      }
      bitmap.close();
    } catch {
      // Fall through to HTMLImageElement decoder
    }
  }
  const img = await loadHtmlImageFromBlob(blob);
  const width = img.naturalWidth || img.width;
  const height = img.naturalHeight || img.height;
  if (!width || !height) {
    throw new Error('Could not read image dimensions.');
  }
  return { source: img, width, height };
}

function estimateBase64Bytes(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  const payload = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
  return Math.floor((payload.length * 3) / 4);
}

export async function processStallImageFile(
  file: File,
  kind: UploadImageKind,
  onProgress?: (percent: number, stage: string) => void
): Promise<string> {
  if (!file || file.size === 0) {
    throw new Error('Could not open this photo. Please pick a JPG, PNG, or HEIC picture.');
  }

  if (file.size > MAX_RAW_IMAGE_BYTES) {
    throw new Error('Picture too big, pick smaller one');
  }

  if (!isAcceptedImageFile(file)) {
    throw new Error('Please pick a JPG, PNG, or HEIC picture.');
  }

  onProgress?.(15, 'Preparing picture...');

  let workingBlob: Blob = file;
  if (isHeicFile(file)) {
    onProgress?.(25, 'Converting phone HEIC photo...');
    try {
      const { default: heic2any } = await import('heic2any');
      const converted = await heic2any({
        blob: file,
        toType: 'image/jpeg',
        quality: 0.9,
      });
      workingBlob = Array.isArray(converted) ? converted[0] : converted;
    } catch {
      // Fallback: some devices label JPEG/PNG streams as .heic — let native decoder try before failing
      workingBlob = file;
    }
  }

  onProgress?.(35, 'Reading photo...');
  const decoded = await decodeDrawableSource(workingBlob);

  try {
    const baseMaxDim =
      kind === 'cover' || kind === 'advert' || kind === 'market-cover'
        ? MAX_IMAGE_DIMENSION
        : kind === 'product'
          ? 1000
          : kind === 'market-gallery'
            ? 840
            : kind === 'product-extra'
              ? 760
              : 720;

    // Target sizes strictly <= 500KB binary and safely within Firestore 1MB doc ceiling
    const maxDataUrlChars =
      kind === 'cover' || kind === 'advert'
        ? 435000 // ~325KB binary
        : kind === 'market-cover'
          ? 240000 // ~180KB binary (leaves ample room for 4 gallery pics inside 1MB market doc)
          : kind === 'product'
            ? 240000
            : kind === 'profile'
              ? 260000
              : kind === 'market-gallery'
                ? 135000 // 4 * 135KB + 240KB = 780KB < 1MB
                : 75000;

    const scaleFactors =
      kind === 'product-extra' || kind === 'market-gallery'
        ? [1, 0.8, 0.62, 0.46, 0.34]
        : [1, 0.82, 0.64, 0.48];
    const qualitySteps =
      kind === 'product-extra' || kind === 'market-gallery'
        ? [0.84, 0.72, 0.6, 0.46, 0.34]
        : [0.86, 0.76, 0.64, 0.5, 0.36];

    onProgress?.(45, 'Compressing for fast upload...');

    for (const scaleFactor of scaleFactors) {
      const maxDim = Math.round(baseMaxDim * scaleFactor);
      const scale = Math.min(1, maxDim / decoded.width, maxDim / decoded.height);
      const targetW = Math.max(1, Math.round(decoded.width * scale));
      const targetH = Math.max(1, Math.round(decoded.height * scale));

      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('Image processing is unavailable in this browser.');
      }

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.fillStyle = '#0A0A0A';
      ctx.fillRect(0, 0, targetW, targetH);
      ctx.drawImage(decoded.source, 0, 0, targetW, targetH);

      for (const quality of qualitySteps) {
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        const binaryBytes = estimateBase64Bytes(dataUrl);
        if (dataUrl.length <= maxDataUrlChars && binaryBytes <= MAX_COMPRESSED_BYTES) {
          onProgress?.(50, 'Compressed & ready to upload...');
          return dataUrl;
        }
      }
    }

    throw new Error('Picture too big, pick smaller one');
  } finally {
    decoded.close?.();
  }
}

export function formatUploadErrorMessage(err: unknown): string {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return 'Network weak, try again on WiFi';
  }

  let rawMsg = err instanceof Error ? err.message : String(err || '');

  // Unwrap structured FirestoreErrorInfo JSON if thrown by handleFirestoreError
  if (rawMsg.trim().startsWith('{')) {
    try {
      const parsed = JSON.parse(rawMsg) as { error?: string };
      if (parsed && typeof parsed.error === 'string') {
        rawMsg = parsed.error;
      }
    } catch {
      // ignore JSON parse failure
    }
  }

  const lower = rawMsg.toLowerCase();

  if (
    lower.includes('picture too big') ||
    lower.includes('too large') ||
    lower.includes('exceeds the maximum') ||
    lower.includes('resource-exhausted')
  ) {
    return 'Picture too big, pick smaller one';
  }

  if (
    lower.includes('network weak') ||
    lower.includes('network') ||
    lower.includes('offline') ||
    lower.includes('unavailable') ||
    lower.includes('deadline') ||
    lower.includes('timeout') ||
    lower.includes('timed out') ||
    lower.includes('failed to fetch') ||
    lower.includes('connection') ||
    lower.includes('aborted')
  ) {
    return 'Network weak, try again on WiFi';
  }

  if (
    lower.includes('heic') ||
    lower.includes('jpg') ||
    lower.includes('png') ||
    lower.includes('open this photo') ||
    lower.includes('dimensions')
  ) {
    return rawMsg;
  }

  if (lower.includes('permission') || lower.includes('insufficient permissions')) {
    return 'Permission denied saving picture. Please log out and log in again.';
  }

  if (lower.includes('only the stall vendor') || lower.includes('please log in')) {
    return rawMsg;
  }

  return 'Upload failed - Please try again';
}
