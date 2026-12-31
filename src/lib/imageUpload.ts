export const MAX_RAW_IMAGE_BYTES = 15 * 1024 * 1024; // 15MB raw phone camera tolerance prior to compression
export const MAX_COMPRESSED_BYTES = 350 * 1024; // 350KB soft target ceiling for fast mobile loading
export const HARD_MAX_COMPRESSED_BYTES = 500 * 1024; // 500KB hard ceiling for text-heavy adverts before failing safely
export const MAX_IMAGE_DIMENSION = 1200; // 1200px max width/height for product/stall images
export const MAX_ADVERT_DIMENSION = 1600; // 1600px max width for adverts/banners

const ACCEPTED_EXT_REGEX = /\.(jpe?g|png|webp|gif|heic|heif)$/i;
const HEIC_EXT_REGEX = /\.(heic|heif)$/i;

export type UploadImageKind =
  | 'cover'
  | 'profile'
  | 'product'
  | 'product-extra'
  | 'advert'
  | 'banner'
  | 'market-cover'
  | 'market-gallery';

export type StorageUploadKind =
  | 'stall-cover'
  | 'stall-profile'
  | 'cover'
  | 'profile'
  | 'product'
  | 'product-extra'
  | 'advert'
  | 'banner'
  | 'market-cover'
  | 'market-gallery';

export interface CompressedImageResult {
  blob: Blob;
  dataUrl: string;
  width: number;
  height: number;
  bytes: number;
  mimeType: 'image/webp' | 'image/jpeg';
  extension: 'webp' | 'jpg';
}

export interface ImageCompressionProfile {
  maxWidth: number;
  maxHeight: number;
  targetBytes: number;
  hardMaxBytes: number;
  initialQuality: number;
  qualitySteps: number[];
  scaleFactors: number[];
  isAdvert: boolean;
}

/**
 * Shared compression profile per image kind.
 * - Advert / Banner: max width 1600px, quality ~0.78, preserves readable text.
 * - Product / Stall cover / Market cover: max 1200px, quality ~0.75, target 150-350KB.
 * - Extra / Gallery: max 1000px, quality ~0.75, target <= 300KB.
 * - Profile avatar: max 720px, quality ~0.75, target <= 200KB.
 */
export function getImageCompressionProfile(
  kind: StorageUploadKind | UploadImageKind
): ImageCompressionProfile {
  if (kind === 'advert' || kind === 'banner') {
    return {
      maxWidth: MAX_ADVERT_DIMENSION,
      maxHeight: MAX_ADVERT_DIMENSION,
      targetBytes: 350 * 1024,
      hardMaxBytes: HARD_MAX_COMPRESSED_BYTES,
      initialQuality: 0.78,
      // Keep text crisp on adverts before aggressively dropping quality
      qualitySteps: [0.78, 0.72, 0.66, 0.6, 0.54],
      scaleFactors: [1, 0.9, 0.8, 0.7, 0.6],
      isAdvert: true,
    };
  }
  if (kind === 'stall-profile' || kind === 'profile') {
    return {
      maxWidth: 720,
      maxHeight: 720,
      targetBytes: 200 * 1024,
      hardMaxBytes: 320 * 1024,
      initialQuality: 0.75,
      qualitySteps: [0.75, 0.68, 0.6, 0.52, 0.44],
      scaleFactors: [1, 0.85, 0.7, 0.55],
      isAdvert: false,
    };
  }
  if (kind === 'market-gallery' || kind === 'product-extra') {
    return {
      maxWidth: 1000,
      maxHeight: 1000,
      targetBytes: 280 * 1024,
      hardMaxBytes: 350 * 1024,
      initialQuality: 0.75,
      qualitySteps: [0.75, 0.68, 0.6, 0.52, 0.44],
      scaleFactors: [1, 0.85, 0.7, 0.55, 0.45],
      isAdvert: false,
    };
  }
  // product, stall-cover, cover, market-cover
  return {
    maxWidth: MAX_IMAGE_DIMENSION,
    maxHeight: MAX_IMAGE_DIMENSION,
    targetBytes: 350 * 1024,
    hardMaxBytes: 420 * 1024,
    initialQuality: 0.75,
    qualitySteps: [0.75, 0.68, 0.6, 0.52, 0.44, 0.36],
    scaleFactors: [1, 0.85, 0.72, 0.6, 0.48],
    isAdvert: false,
  };
}

/**
 * Pure helper: calculates scaled target dimensions preserving aspect ratio (never stretches or upscales).
 */
export function computeTargetDimensions(
  sourceWidth: number,
  sourceHeight: number,
  maxWidth: number,
  maxHeight: number
): { width: number; height: number } {
  const safeW = Math.max(1, Math.round(sourceWidth));
  const safeH = Math.max(1, Math.round(sourceHeight));
  const scale = Math.min(1, maxWidth / safeW, maxHeight / safeH);
  return {
    width: Math.max(1, Math.round(safeW * scale)),
    height: Math.max(1, Math.round(safeH * scale)),
  };
}

let cachedWebpSupport: boolean | null = null;

/**
 * Detects whether this browser supports encoding WebP via Canvas.
 * Falls back safely to false (JPEG) when canvas is unavailable (e.g., SSR/Node).
 */
export function detectWebpSupport(): boolean {
  if (cachedWebpSupport !== null) return cachedWebpSupport;
  if (typeof document === 'undefined') {
    cachedWebpSupport = false;
    return false;
  }
  try {
    const testCanvas = document.createElement('canvas');
    testCanvas.width = 2;
    testCanvas.height = 2;
    const dataUrl = testCanvas.toDataURL('image/webp');
    cachedWebpSupport = typeof dataUrl === 'string' && dataUrl.startsWith('data:image/webp');
  } catch {
    cachedWebpSupport = false;
  }
  return cachedWebpSupport;
}

export function getPreferredOutputMime(): { mimeType: 'image/webp' | 'image/jpeg'; extension: 'webp' | 'jpg' } {
  return detectWebpSupport()
    ? { mimeType: 'image/webp', extension: 'webp' }
    : { mimeType: 'image/jpeg', extension: 'jpg' };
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
        el2.onerror = () =>
          reject(new Error('Could not open this photo. Please pick a JPG, PNG, WebP, or HEIC picture.'));
        el2.src = typeof reader.result === 'string' ? reader.result : '';
      };
      reader.onerror = () =>
        reject(new Error('Could not open this photo. Please pick a JPG, PNG, WebP, or HEIC picture.'));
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
    throw new Error('Could not read image dimensions. Please try another picture.');
  }
  return { source: img, width, height };
}

function estimateBase64Bytes(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  const payload = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
  return Math.floor((payload.length * 3) / 4);
}

function dataUrlToBlobLocal(dataUrl: string, fallbackMime: string): Blob {
  const parts = dataUrl.split(',');
  const mimeMatch = parts[0]?.match(/:(.*?);/);
  const mime = mimeMatch ? mimeMatch[1] : fallbackMime;
  const bin = atob(parts[1] || '');
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

export function canvasToEncodedBlob(
  canvas: HTMLCanvasElement,
  mimeType: 'image/webp' | 'image/jpeg',
  quality: number
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    try {
      canvas.toBlob(
        (blob) => {
          if (blob && blob.size > 0) {
            resolve(blob);
            return;
          }
          try {
            const dataUrl = canvas.toDataURL(mimeType, quality);
            const fallbackBlob = dataUrlToBlobLocal(dataUrl, mimeType);
            if (fallbackBlob.size === 0) {
              reject(new Error('Could not compress image.'));
              return;
            }
            resolve(fallbackBlob);
          } catch (err) {
            reject(err instanceof Error ? err : new Error('Could not compress image.'));
          }
        },
        mimeType,
        quality
      );
    } catch (err) {
      reject(err instanceof Error ? err : new Error('Could not compress image.'));
    }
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

function drawResizedToCanvas(
  source: CanvasImageSource,
  targetW: number,
  targetH: number,
  fillBackground: boolean
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Image compression is unavailable in this browser. Please update your browser and try again.');
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  // JPEG does not support transparency; WebP preserves transparency cleanly
  if (fillBackground) {
    ctx.fillStyle = '#0A0A0A';
    ctx.fillRect(0, 0, targetW, targetH);
  }
  ctx.drawImage(source, 0, 0, targetW, targetH);
  return canvas;
}

/**
 * Automatically compresses any uploaded image (product, stall, market, or advert/banner)
 * directly in the browser before uploading to Supabase Storage.
 * - Prefers WebP when supported, falls back to JPEG.
 * - Preserves aspect ratio (never stretches); canvas redraw strips EXIF/camera metadata.
 * - Targets ~150KB-350KB (advert/banner max 1600px @ 0.78; product/stall max 1200px @ 0.75).
 * - Throws a clear user-friendly error if compression fails (never uploads a huge original silently).
 */
export async function compressImageForStorageUpload(
  file: File,
  kind: StorageUploadKind = 'market-cover',
  onProgress?: (percent: number, stage: string) => void
): Promise<CompressedImageResult> {
  if (!file || file.size === 0) {
    throw new Error('Could not open this photo. Please pick a JPG, PNG, WebP, or HEIC picture.');
  }

  if (file.size > MAX_RAW_IMAGE_BYTES) {
    throw new Error('Picture is too large (max 15MB before compression). Please choose a smaller photo.');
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

  const profile = getImageCompressionProfile(kind);
  const preferred = getPreferredOutputMime();
  onProgress?.(35, `Optimizing image (${preferred.extension.toUpperCase()})...`);

  const decoded = await decodeDrawableSource(workingBlob);

  try {
    let bestCandidate: {
      blob: Blob;
      width: number;
      height: number;
      mimeType: 'image/webp' | 'image/jpeg';
      extension: 'webp' | 'jpg';
    } | null = null;

    // Try WebP first (if supported), falling back to JPEG if WebP encoding fails or produces larger output
    const formats: Array<{ mimeType: 'image/webp' | 'image/jpeg'; extension: 'webp' | 'jpg' }> =
      preferred.mimeType === 'image/webp'
        ? [
            { mimeType: 'image/webp', extension: 'webp' },
            { mimeType: 'image/jpeg', extension: 'jpg' },
          ]
        : [{ mimeType: 'image/jpeg', extension: 'jpg' }];

    for (const scaleFactor of profile.scaleFactors) {
      const { width: targetW, height: targetH } = computeTargetDimensions(
        decoded.width,
        decoded.height,
        Math.round(profile.maxWidth * scaleFactor),
        Math.round(profile.maxHeight * scaleFactor)
      );

      for (const fmt of formats) {
        const canvas = drawResizedToCanvas(
          decoded.source,
          targetW,
          targetH,
          fmt.mimeType === 'image/jpeg'
        );

        for (const quality of profile.qualitySteps) {
          let blob: Blob;
          try {
            blob = await canvasToEncodedBlob(canvas, fmt.mimeType, quality);
          } catch {
            break; // try next format
          }

          // Guard against browsers that silently fall back to PNG when WebP isn't actually encoded
          const actualMime: 'image/webp' | 'image/jpeg' =
            blob.type === 'image/webp' ? 'image/webp' : 'image/jpeg';
          const actualExt: 'webp' | 'jpg' = actualMime === 'image/webp' ? 'webp' : 'jpg';

          if (!bestCandidate || blob.size < bestCandidate.blob.size) {
            bestCandidate = {
              blob,
              width: targetW,
              height: targetH,
              mimeType: actualMime,
              extension: actualExt,
            };
          }

          if (blob.size <= profile.targetBytes) {
            const dataUrl = await blobToDataUrl(blob);
            onProgress?.(
              55,
              `Compressed (${Math.round(blob.size / 1024)}KB ${actualExt.toUpperCase()}) & ready...`
            );
            return {
              blob,
              dataUrl,
              width: targetW,
              height: targetH,
              bytes: blob.size,
              mimeType: actualMime,
              extension: actualExt,
            };
          }
        }
      }
    }

    // Allow text-heavy adverts slightly over soft target up to hard ceiling so text remains sharp
    if (bestCandidate && bestCandidate.blob.size <= profile.hardMaxBytes) {
      const dataUrl = await blobToDataUrl(bestCandidate.blob);
      onProgress?.(
        55,
        `Compressed (${Math.round(bestCandidate.blob.size / 1024)}KB ${bestCandidate.extension.toUpperCase()}) & ready...`
      );
      return {
        blob: bestCandidate.blob,
        dataUrl,
        width: bestCandidate.width,
        height: bestCandidate.height,
        bytes: bestCandidate.blob.size,
        mimeType: bestCandidate.mimeType,
        extension: bestCandidate.extension,
      };
    }

    const limitKb = Math.round(profile.hardMaxBytes / 1024);
    throw new Error(
      `Could not compress this picture below ${limitKb}KB without losing clarity. Please pick a clearer or smaller photo.`
    );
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

/**
 * Compresses an image file to a WebP (or JPEG fallback) data URL strictly within size targets.
 * Preserves aspect ratio, strips EXIF metadata, and throws a clear error on failure.
 */
export async function processStallImageFile(
  file: File,
  kind: UploadImageKind,
  onProgress?: (percent: number, stage: string) => void
): Promise<string> {
  if (!file || file.size === 0) {
    throw new Error('Could not open this photo. Please pick a JPG, PNG, WebP, or HEIC picture.');
  }

  if (file.size > MAX_RAW_IMAGE_BYTES) {
    throw new Error('Picture is too large (max 15MB before compression). Please pick a smaller one.');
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

  const profile = getImageCompressionProfile(kind);
  const preferred = getPreferredOutputMime();

  const maxDataUrlChars =
    kind === 'advert' || kind === 'banner'
      ? 470000 // ~350KB binary
      : kind === 'cover' || kind === 'market-cover' || kind === 'product'
        ? 420000 // ~315KB binary
        : kind === 'profile'
          ? 270000 // ~200KB binary
          : kind === 'market-gallery'
            ? 240000 // ~180KB binary
            : 180000; // ~135KB binary

  onProgress?.(35, 'Reading photo...');
  const decoded = await decodeDrawableSource(workingBlob);

  try {
    onProgress?.(45, `Compressing (${preferred.extension.toUpperCase()}) for fast upload...`);

    const formats: Array<'image/webp' | 'image/jpeg'> =
      preferred.mimeType === 'image/webp' ? ['image/webp', 'image/jpeg'] : ['image/jpeg'];

    for (const scaleFactor of profile.scaleFactors) {
      const { width: targetW, height: targetH } = computeTargetDimensions(
        decoded.width,
        decoded.height,
        Math.round(profile.maxWidth * scaleFactor),
        Math.round(profile.maxHeight * scaleFactor)
      );

      for (const mimeType of formats) {
        const canvas = drawResizedToCanvas(
          decoded.source,
          targetW,
          targetH,
          mimeType === 'image/jpeg'
        );

        for (const quality of profile.qualitySteps) {
          let dataUrl: string;
          try {
            dataUrl = canvas.toDataURL(mimeType, quality);
          } catch {
            break;
          }
          if (!dataUrl || !dataUrl.startsWith('data:image/')) continue;
          const binaryBytes = estimateBase64Bytes(dataUrl);
          if (dataUrl.length <= maxDataUrlChars && binaryBytes <= profile.hardMaxBytes) {
            onProgress?.(55, `Compressed (${Math.round(binaryBytes / 1024)}KB) & ready to upload...`);
            return dataUrl;
          }
        }
      }
    }

    throw new Error('Picture could not be compressed small enough. Please pick a smaller photo.');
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
  } else if (
    err &&
    typeof err === 'object' &&
    'message' in err &&
    typeof (err as { message?: unknown }).message === 'string'
  ) {
    rawMsg = (err as { message: string }).message;
  } else {
    rawMsg = String(err || '');
  }

  rawMsg = rawMsg.trim();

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
