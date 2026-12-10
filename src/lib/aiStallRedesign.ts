export interface AiPhotoAnalysis {
  cropCenterX: number;
  cropCenterY: number;
  zoomFactor: number;
  brightnessPercent: number;
  contrastPercent: number;
  saturationPercent: number;
  warmthShift: number;
  enhancementSummary: string;
}

export interface AiStallRedesignSuggestion {
  suggestedTitle: string;
  suggestedDescription: string;
  suggestedCategory: string;
  suggestedTags: string[];
  suggestedFairPrice: number;
  priceNote: string;
  photoAnalysis: AiPhotoAnalysis;
}

export interface AiStallRedesignPayload {
  photoDataUrl: string;
  itemName: string;
  description: string;
  category: string;
  unit: string;
  currentPrice: number;
  stallName: string;
  marketName: string;
  state: string;
  availableCategories: string[];
}

export async function requestAiStallRedesign(
  payload: AiStallRedesignPayload
): Promise<AiStallRedesignSuggestion> {
  const res = await fetch('/api/ai/stall-redesign', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  const data = (await res.json().catch(() => ({}))) as Partial<
    AiStallRedesignSuggestion & { error?: string }
  >;

  if (!res.ok) {
    throw new Error(data.error || 'Unable to run AI Redesign right now. Please try again.');
  }

  if (!data.suggestedTitle || !data.photoAnalysis) {
    throw new Error('Incomplete AI Redesign response. Please try again.');
  }

  return data as AiStallRedesignSuggestion;
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not read product photo for 1:1 enhancement.'));
    img.src = src;
  });
}

function applyFallbackPixelEnhancement(
  ctx: CanvasRenderingContext2D,
  size: number,
  analysis: AiPhotoAnalysis
): void {
  const imgData = ctx.getImageData(0, 0, size, size);
  const d = imgData.data;
  const brightMult = analysis.brightnessPercent / 100;
  const contrastMult = analysis.contrastPercent / 100;
  const warmth = analysis.warmthShift;

  for (let i = 0; i < d.length; i += 4) {
    let r = d[i] * brightMult;
    let g = d[i + 1] * brightMult;
    let b = d[i + 2] * brightMult;

    r = (r - 128) * contrastMult + 128 + warmth * 0.9;
    g = (g - 128) * contrastMult + 128 + warmth * 0.25;
    b = (b - 128) * contrastMult + 128 - warmth * 0.7;

    d[i] = Math.max(0, Math.min(255, Math.round(r)));
    d[i + 1] = Math.max(0, Math.min(255, Math.round(g)));
    d[i + 2] = Math.max(0, Math.min(255, Math.round(b)));
  }

  ctx.putImageData(imgData, 0, 0);
}

/**
 * Brightens, cleans white-balance/contrast, and crops the raw product photo into
 * a crisp 1:1 square stall card JPEG within safe upload payload size limits.
 */
export async function renderEnhancedSquareStallCard(
  rawPhotoDataUrl: string,
  analysis: AiPhotoAnalysis
): Promise<string> {
  const img = await loadImageElement(rawPhotoDataUrl);
  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;
  if (!srcW || !srcH) {
    throw new Error('Could not determine product photo dimensions.');
  }

  const baseSquare = Math.min(srcW, srcH);
  const zoom = Math.max(1, Math.min(1.45, analysis.zoomFactor || 1.08));
  const cropSide = Math.max(64, Math.min(baseSquare, Math.round(baseSquare / zoom)));

  const centerX = srcW * Math.max(0.2, Math.min(0.8, analysis.cropCenterX ?? 0.5));
  const centerY = srcH * Math.max(0.2, Math.min(0.8, analysis.cropCenterY ?? 0.5));

  const sx = Math.max(0, Math.min(srcW - cropSide, Math.round(centerX - cropSide / 2)));
  const sy = Math.max(0, Math.min(srcH - cropSide, Math.round(centerY - cropSide / 2)));

  const targetSizes = [800, 640, 520];
  const qualities = [0.86, 0.76, 0.64, 0.5];
  const maxDataUrlChars = 200000;

  for (const outSize of targetSizes) {
    const canvas = document.createElement('canvas');
    canvas.width = outSize;
    canvas.height = outSize;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas image enhancement is unavailable in this browser.');
    }

    // Clean bright neutral studio backdrop before drawing
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, outSize, outSize);

    const filterSupported = typeof (ctx as unknown as { filter?: unknown }).filter === 'string';
    if (filterSupported) {
      const sepiaWarmth = analysis.warmthShift > 0 ? Math.min(0.08, analysis.warmthShift * 0.005) : 0;
      ctx.filter = `brightness(${analysis.brightnessPercent}%) contrast(${analysis.contrastPercent}%) saturate(${analysis.saturationPercent}%) sepia(${sepiaWarmth})`;
      ctx.drawImage(img, sx, sy, cropSide, cropSide, 0, 0, outSize, outSize);
      ctx.filter = 'none';
    } else {
      ctx.drawImage(img, sx, sy, cropSide, cropSide, 0, 0, outSize, outSize);
      applyFallbackPixelEnhancement(ctx, outSize, analysis);
    }

    // Subtle crisp inner stall-card border polish
    ctx.strokeStyle = 'rgba(217, 164, 65, 0.35)';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, outSize - 4, outSize - 4);

    for (const q of qualities) {
      const dataUrl = canvas.toDataURL('image/jpeg', q);
      if (dataUrl.length <= maxDataUrlChars) {
        return dataUrl;
      }
    }
  }

  throw new Error('Enhanced picture is too large. Please try a smaller photo.');
}
