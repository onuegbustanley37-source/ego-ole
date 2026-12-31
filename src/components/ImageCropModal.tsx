import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Crop, Maximize2, RotateCcw, X, ZoomIn, ZoomOut } from 'lucide-react';
import { isHeicFile } from '../lib/imageUpload';
import { cn } from '../lib/utils';

type AspectId = '16:10' | '4:3' | '16:9' | '1:1';

type AspectOption = {
  id: AspectId;
  label: string;
  ratio: number;
};

const ASPECT_OPTIONS: AspectOption[] = [
  { id: '16:10', label: '16:10 Stall', ratio: 16 / 10 },
  { id: '4:3', label: '4:3 Card', ratio: 4 / 3 },
  { id: '16:9', label: '16:9 Banner', ratio: 16 / 9 },
  { id: '1:1', label: '1:1 Square', ratio: 1 },
];

export interface CropResultMeta {
  panX: number;
  panY: number;
  zoom: number;
  aspectId: AspectId;
}

interface ImageCropModalProps {
  isOpen: boolean;
  file: File | null;
  title?: string;
  initialAspect?: AspectId;
  showSafeArea?: boolean;
  safeAreaLabel?: string;
  onCancel: () => void;
  onCropped: (croppedFile: File, cropMeta?: CropResultMeta) => void;
}

export const ImageCropModal: React.FC<ImageCropModalProps> = ({
  isOpen,
  file,
  title = 'Crop Market Picture',
  initialAspect = '4:3',
  showSafeArea = false,
  safeAreaLabel = 'Keep business name & logo inside',
  onCancel,
  onCropped,
}) => {
  const [imageEl, setImageEl] = useState<HTMLImageElement | null>(null);
  const [previewSrc, setPreviewSrc] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);
  const [error, setError] = useState<string>('');

  const [aspectId, setAspectId] = useState<AspectId>(initialAspect);
  const [zoom, setZoom] = useState<number>(1);
  const [panX, setPanX] = useState<number>(0); // normalized -1 to +1
  const [panY, setPanY] = useState<number>(0); // normalized -1 to +1

  const dragRef = useRef<{
    dragging: boolean;
    startX: number;
    startY: number;
    origPanX: number;
    origPanY: number;
  }>({ dragging: false, startX: 0, startY: 0, origPanX: 0, origPanY: 0 });

  const containerRef = useRef<HTMLDivElement | null>(null);

  const aspectRatio =
    ASPECT_OPTIONS.find((opt) => opt.id === aspectId)?.ratio ?? 4 / 3;

  useEffect(() => {
    setAspectId(initialAspect);
  }, [initialAspect, isOpen]);

  useEffect(() => {
    if (!isOpen || !file) {
      setImageEl(null);
      setPreviewSrc('');
      setError('');
      setZoom(1);
      setPanX(0);
      setPanY(0);
      return;
    }

    let cancelled = false;
    let objectUrl = '';

    const load = async () => {
      setLoading(true);
      setError('');
      setZoom(1);
      setPanX(0);
      setPanY(0);

      try {
        let blob: Blob = file;
        if (isHeicFile(file)) {
          try {
            const { default: heic2any } = await import('heic2any');
            const converted = await heic2any({
              blob: file,
              toType: 'image/jpeg',
              quality: 0.92,
            });
            blob = Array.isArray(converted) ? converted[0] : converted;
          } catch {
            blob = file;
          }
        }

        objectUrl = URL.createObjectURL(blob);
        const img = new Image();
        await new Promise<void>((resolve, reject) => {
          img.onload = () => resolve();
          img.onerror = () =>
            reject(new Error('Could not open this photo. Please pick a JPG, PNG, or HEIC file.'));
          img.src = objectUrl;
        });

        if (cancelled) {
          URL.revokeObjectURL(objectUrl);
          return;
        }
        setImageEl(img);
        setPreviewSrc(objectUrl);
      } catch (err) {
        if (objectUrl) URL.revokeObjectURL(objectUrl);
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : 'Could not load this image for cropping.'
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void load();

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [isOpen, file]);

  const computeCoverTransform = useCallback(
    (
      imgW: number,
      imgH: number,
      boxW: number,
      boxH: number,
      currentZoom: number,
      curPanX: number,
      curPanY: number
    ) => {
      const baseScale = Math.max(boxW / imgW, boxH / imgH);
      const scale = baseScale * currentZoom;
      const drawW = imgW * scale;
      const drawH = imgH * scale;
      const maxOffsetX = Math.max(0, (drawW - boxW) / 2);
      const maxOffsetY = Math.max(0, (drawH - boxH) / 2);
      const clampedPanX = Math.max(-1, Math.min(1, curPanX));
      const clampedPanY = Math.max(-1, Math.min(1, curPanY));
      const drawX = (boxW - drawW) / 2 + clampedPanX * maxOffsetX;
      const drawY = (boxH - drawH) / 2 + clampedPanY * maxOffsetY;
      return { drawX, drawY, drawW, drawH, maxOffsetX, maxOffsetY };
    },
    []
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!imageEl) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      dragging: true,
      startX: e.clientX,
      startY: e.clientY,
      origPanX: panX,
      origPanY: panY,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.dragging || !imageEl || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const { maxOffsetX, maxOffsetY } = computeCoverTransform(
      imageEl.naturalWidth || imageEl.width,
      imageEl.naturalHeight || imageEl.height,
      rect.width,
      rect.height,
      zoom,
      panX,
      panY
    );
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    if (maxOffsetX > 1) {
      setPanX(Math.max(-1, Math.min(1, dragRef.current.origPanX + dx / maxOffsetX)));
    }
    if (maxOffsetY > 1) {
      setPanY(Math.max(-1, Math.min(1, dragRef.current.origPanY + dy / maxOffsetY)));
    }
  };

  const handlePointerUp = () => {
    dragRef.current.dragging = false;
  };

  const handleConfirmCrop = async () => {
    if (!imageEl || !file) return;
    setSaving(true);
    setError('');
    try {
      const targetW = aspectId === '16:9' || aspectId === '16:10' ? 1280 : 1080;
      const targetH = Math.round(targetW / aspectRatio);
      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('Image cropping is unavailable in this browser.');
      }

      const imgW = imageEl.naturalWidth || imageEl.width;
      const imgH = imageEl.naturalHeight || imageEl.height;
      const { drawX, drawY, drawW, drawH } = computeCoverTransform(
        imgW,
        imgH,
        targetW,
        targetH,
        zoom,
        panX,
        panY
      );

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.fillStyle = '#0A0A0A';
      ctx.fillRect(0, 0, targetW, targetH);
      ctx.drawImage(imageEl, drawX, drawY, drawW, drawH);

      const supportsWebp = (() => {
        try {
          const probe = document.createElement('canvas');
          probe.width = 2;
          probe.height = 2;
          return probe.toDataURL('image/webp').startsWith('data:image/webp');
        } catch {
          return false;
        }
      })();
      const outMime = supportsWebp ? 'image/webp' : 'image/jpeg';
      const outExt = supportsWebp ? 'webp' : 'jpg';
      const outQuality = supportsWebp ? 0.85 : 0.88;

      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (result) => {
            if (result) resolve(result);
            else reject(new Error('Could not export cropped photo.'));
          },
          outMime,
          outQuality
        );
      });

      const actualMime = blob.type === 'image/webp' ? 'image/webp' : 'image/jpeg';
      const actualExt = actualMime === 'image/webp' ? 'webp' : outExt;
      const baseName = (file.name || 'market-photo').replace(/\.[^.]+$/, '');
      const croppedFile = new File([blob], `${baseName}_cropped.${actualExt}`, {
        type: actualMime,
      });
      onCropped(croppedFile, { panX, panY, zoom, aspectId });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to crop picture.'
      );
    } finally {
      setSaving(false);
    }
  };

  if (!isOpen) return null;

  const imgW = imageEl?.naturalWidth || imageEl?.width || 100;
  const imgH = imageEl?.naturalHeight || imageEl?.height || 100;
  const previewBoxW = 360;
  const previewBoxH = previewBoxW / aspectRatio;
  const previewTransform = computeCoverTransform(
    imgW,
    imgH,
    previewBoxW,
    previewBoxH,
    zoom,
    panX,
    panY
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="w-full max-w-lg rounded-2xl border-2 border-[#D4AF37] bg-[#0A0A0A] text-white shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-neutral-800">
          <div className="flex items-center gap-2">
            <Crop className="h-4 w-4 text-[#D4AF37]" />
            <h3 className="text-sm sm:text-base font-extrabold tracking-tight">
              {title}
            </h3>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={saving}
            className="h-8 w-8 rounded-full border border-neutral-700 flex items-center justify-center text-neutral-300 hover:text-white hover:border-neutral-500 transition-colors"
            aria-label="Close crop dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 space-y-4">
          {/* Aspect Ratio Switcher */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              {ASPECT_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setAspectId(opt.id)}
                  className={cn(
                    'px-2.5 py-1 rounded-md text-xs font-bold border transition-colors',
                    aspectId === opt.id
                      ? 'bg-[#D4AF37] text-[#0A0A0A] border-[#D4AF37]'
                      : 'bg-neutral-900 text-neutral-300 border-neutral-700 hover:border-neutral-500'
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => {
                setZoom(1);
                setPanX(0);
                setPanY(0);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold text-neutral-300 border border-neutral-700 hover:text-white hover:border-neutral-500"
            >
              <RotateCcw className="h-3 w-3" /> Reset
            </button>
          </div>

          {/* Crop Stage */}
          <div className="flex justify-center">
            <div
              ref={containerRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              style={{
                width: '100%',
                maxWidth: `${previewBoxW}px`,
                aspectRatio: `${aspectRatio}`,
              }}
              className="relative overflow-hidden rounded-xl border-2 border-[#D4AF37] bg-neutral-950 select-none touch-none cursor-grab active:cursor-grabbing"
            >
              {loading && (
                <div className="absolute inset-0 flex items-center justify-center text-xs font-semibold text-[#D4AF37]">
                  Preparing photo for crop...
                </div>
              )}

              {!loading && previewSrc && imageEl && (
                <>
                  <img
                    src={previewSrc}
                    alt="Crop preview"
                    draggable={false}
                    style={{
                      position: 'absolute',
                      left: `${(previewTransform.drawX / previewBoxW) * 100}%`,
                      top: `${(previewTransform.drawY / previewBoxH) * 100}%`,
                      width: `${(previewTransform.drawW / previewBoxW) * 100}%`,
                      height: `${(previewTransform.drawH / previewBoxH) * 100}%`,
                      maxWidth: 'none',
                    }}
                    className="pointer-events-none select-none"
                  />
                  {/* Rule of thirds guide */}
                  <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3">
                    {Array.from({ length: 9 }).map((_, idx) => (
                      <div key={idx} className="border border-white/15" />
                    ))}
                  </div>
                  {/* Optional stall card safe-area guide */}
                  {showSafeArea && (
                    <div className="pointer-events-none absolute inset-[10%] rounded-lg border-2 border-dashed border-[#D4AF37]/90 shadow-[0_0_0_9999px_rgba(0,0,0,0.22)]">
                      <span className="absolute top-1.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded bg-[#0A0A0A]/85 px-2 py-0.5 text-[10px] font-bold text-[#D4AF37] border border-[#D4AF37]/40">
                        {safeAreaLabel}
                      </span>
                    </div>
                  )}
                  <div className="pointer-events-none absolute bottom-2 right-2 rounded bg-black/70 px-2 py-0.5 text-[10px] font-semibold text-neutral-200 flex items-center gap-1">
                    <Maximize2 className="h-2.5 w-2.5 text-[#D4AF37]" />
                    Drag to position
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Zoom Controls */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs font-semibold text-neutral-300">
              <span className="inline-flex items-center gap-1">
                <ZoomOut className="h-3.5 w-3.5 text-neutral-400" />
                Zoom
              </span>
              <span className="text-[#D4AF37] font-bold">{zoom.toFixed(2)}x</span>
            </div>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(1, Number((z - 0.15).toFixed(2))))}
                className="p-1.5 rounded-lg border border-neutral-700 text-neutral-300 hover:text-white"
                aria-label="Zoom out"
              >
                <ZoomOut className="h-3.5 w-3.5" />
              </button>
              <input
                type="range"
                min={1}
                max={3}
                step={0.05}
                value={zoom}
                onChange={(e) => setZoom(Number(e.target.value))}
                className="flex-1 accent-[#D4AF37]"
              />
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(3, Number((z + 0.15).toFixed(2))))}
                className="p-1.5 rounded-lg border border-neutral-700 text-neutral-300 hover:text-white"
                aria-label="Zoom in"
              >
                <ZoomIn className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {error && (
            <p className="rounded-lg border border-rose-500/40 bg-rose-950/60 px-3 py-2 text-xs font-semibold text-rose-200">
              {error}
            </p>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 px-4 py-3 border-t border-neutral-800 bg-neutral-950">
          <button
            type="button"
            onClick={onCancel}
            disabled={saving}
            className="px-4 py-2 rounded-lg border border-neutral-700 text-xs font-bold text-neutral-200 hover:border-neutral-500"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={loading || saving || !imageEl}
            onClick={() => void handleConfirmCrop()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#D4AF37] text-[#0A0A0A] text-xs font-extrabold hover:bg-[#e5b454] disabled:opacity-50"
          >
            <Check className="h-3.5 w-3.5" />
            {saving ? 'Cropping...' : 'Save Crop'}
          </button>
        </div>
      </div>
    </div>
  );
};
