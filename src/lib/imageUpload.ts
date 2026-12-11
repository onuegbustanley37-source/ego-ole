export const MAX_RAW_IMAGE_BYTES = 15 * 1024 * 1024; // 15MB raw phone camera tolerance prior to fast compression
export const MAX_COMPRESSED_BYTES = 800 * 1024; // 800KB max upload size
export const MAX_IMAGE_DIMENSION = 1200; // 1200px max width/dimension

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

export interface CompressedImageResult {
  blob: Blob;
  dataUrl: string;
  width: number;
  height: number;
  bytes: number;
}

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

function canvasToJpegBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(blob);
          return;
        }
        try {
          const dataUrl = canvas.toDataURL('image/jpeg', quality);
          const parts = dataUrl.split(',');
          const bin = atob(parts[1] || '');
          const bytes = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) {
            bytes[i] = bin.charCodeAt(i);
          }
          resolve(new Blob([bytes], { type: 'image/jpeg' }));
        } catch (err) {
          reject(err instanceof Error ? err : new Error('Could not compress image.'));
        }
      },
      'image/jpeg',
      quality
    );
  });
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(new Error('Failed reading compressed picture.'));
    reader.readAsDataURL(blob);
  });
}

export type StorageUploadKind =
  | 'stall-cover'
  | 'stall-profile'
  | 'cover'
  | 'profile'
  | 'product'
  | 'product-extra'
  | 'market-cover'
  | 'market-gallery';

/**
 * Compresses any uploaded picture (market, stall, or product) to max 800KB and max 1200px width/dimension
 * before uploading to Supabase Storage buckets (`market-images`, `stall-images`, `product-images`).
 */
export async function compressImageForStorageUpload(
  file: File,
  kind: StorageUploadKind = 'market-cover',
  onProgress?: (percent: number, stage: string) => void
): Promise<CompressedImageResult> {
  if (!file || file.size === 0) {
    throw new Error('Could not open this photo. Please pick a JPG, PNG, or HEIC picture.');
  }

  if (file.size > MAX_RAW_IMAGE_BYTES) {
    throw new Error('Picture too big, pick a smaller one (max 15MB before compression).');
  }

  if (!isAcceptedImageFile(file)) {
    throw new Error('Please pick a JPG, PNG, WebP, or HEIC picture.');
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
      workingBlob = file;
    }
  }

  onProgress?.(35, 'Compressing to max 800KB...');
  const decoded = await decodeDrawableSource(workingBlob);

  try {
    const maxWidthLimit =
      kind === 'stall-profile' || kind === 'profile'
        ? 720
        : kind === 'market-gallery' || kind === 'product-extra'
          ? 1000
          : MAX_IMAGE_DIMENSION;
    const scaleFactors = [1, 0.85, 0.7, 0.55, 0.42];
    const qualitySteps = [0.88, 0.78, 0.68, 0.56, 0.44, 0.34];

    for (const scaleFactor of scaleFactors) {
      const maxDim = Math.round(maxWidthLimit * scaleFactor);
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
        const blob = await canvasToJpegBlob(canvas, quality);
        if (blob.size <= MAX_COMPRESSED_BYTES) {
          const dataUrl = await blobToDataUrl(blob);
          onProgress?.(55, `Compressed (${Math.round(blob.size / 1024)}KB) & ready to upload...`);
          return {
            blob,
            dataUrl,
            width: targetW,
            height: targetH,
            bytes: blob.size,
          };
        }
      }
    }

    throw new Error('Picture could not be compressed under 800KB. Please pick a smaller photo.');
  } finally {
    decoded.close?.();
  }
}

export async function compressMarketImageForUpload(
  file: File,
  kind: 'market-cover' | 'market-gallery' = 'market-cover',
  onProgress?: (percent: number, stage: string) => void
): Promise<CompressedImageResult> {
  return compressImageForStorageUpload(file, kind, onProgress);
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

    // Target sizes strictly <= 800KB binary for fast upload and smooth database storage
    const maxDataUrlChars =
      kind === 'cover' || kind === 'advert'
        ? 435000 // ~325KB binary
        : kind === 'market-cover'
          ? 240000 // ~180KB binary
          : kind === 'product'
            ? 240000
            : kind === 'profile'
              ? 260000
              : kind === 'market-gallery'
                ? 135000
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
    return 'You appear to be offline. Reconnect to the internet and try again.';
  }

  let rawMsg = '';
  if (err instanceof Error) {
    rawMsg = err.message;
  } else if (err && typeof err === 'object' && 'message' in err && typeof (err as { message?: unknown }).message === 'string') {
    rawMsg = (err as { message: string }).message;
  } else {
    rawMsg = String(err || '');
  }

  rawMsg = rawMsg.trim();

  // Unwrap structured JSON error payload if present
  if (rawMsg.startsWith('{')) {
    try {
      const parsed = JSON.parse(rawMsg) as { error?: string; message?: string };
      if (parsed && typeof parsed.error === 'string' && parsed.error.trim()) {
        rawMsg = parsed.error.trim();
      } else if (parsed && typeof parsed.message === 'string' && parsed.message.trim()) {
        rawMsg = parsed.message.trim();
      }
    } catch {
      // ignore JSON parse failure
    }
  }

  if (!rawMsg) {
    return 'Supabase upload/save failed without an error message.';
  }

  return rawMsg;
}
