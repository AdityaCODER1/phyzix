export interface CompressImageOptions {
  maxDimension?: number;
  maxBytes?: number;
  preferredMimeType?: 'image/jpeg' | 'image/webp';
}

export interface CompressedImageResult {
  blob: Blob;
  mimeType: string;
  base64: string;
  width: number;
  height: number;
}

export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    if (typeof FileReader !== 'undefined') {
      const reader = new FileReader();
      reader.onloadend = () => {
        const result = typeof reader.result === 'string' ? reader.result : '';
        const commaIdx = result.indexOf(',');
        resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
      };
      reader.onerror = () => reject(reader.error ?? new Error('Failed to read blob'));
      reader.readAsDataURL(blob);
      return;
    }

    blob
      .arrayBuffer()
      .then((buffer) => {
        const bytes = new Uint8Array(buffer);
        let binary = '';
        for (let i = 0; i < bytes.length; i += 1) {
          binary += String.fromCharCode(bytes[i]);
        }
        resolve(btoa(binary));
      })
      .catch(reject);
  });
}

export function base64ToBlob(base64: string, mimeType = 'image/png'): Blob {
  const cleaned = base64.includes(',') ? base64.split(',')[1] : base64;
  const binary = atob(cleaned.replace(/\s+/g, ''));
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

function loadImageFromBlob(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not decode image file.'));
    };
    img.src = url;
  });
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number,
): Promise<Blob | null> {
  return new Promise((resolve) => {
    if (typeof canvas.toBlob !== 'function') {
      resolve(null);
      return;
    }
    // jsdom exposes toBlob but never invokes the callback; bail out when no 2D context exists.
    try {
      if (!canvas.getContext('2d')) {
        resolve(null);
        return;
      }
    } catch {
      resolve(null);
      return;
    }
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}

/**
 * Downscales & compresses phone screenshots/photos to <= maxDimension (1600px)
 * and <= maxBytes (450 KB) for crisp Gemini Vision OCR and lean IndexedDB storage.
 */
export async function compressImageForUpload(
  file: Blob,
  options: CompressImageOptions = {},
): Promise<CompressedImageResult> {
  const maxDimension = options.maxDimension ?? 1600;
  const maxBytes = options.maxBytes ?? 450 * 1024;
  const mimeType = options.preferredMimeType ?? 'image/jpeg';

  // Fallback gracefully in jsdom / environments without Canvas 2D support
  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    const base64 = await blobToBase64(file);
    return {
      blob: file,
      mimeType: file.type || 'image/jpeg',
      base64,
      width: 0,
      height: 0,
    };
  }

  try {
    const img = await loadImageFromBlob(file);
    const origW = img.naturalWidth || img.width || maxDimension;
    const origH = img.naturalHeight || img.height || maxDimension;
    const scale = Math.min(1, maxDimension / Math.max(origW, origH));

    let width = Math.max(1, Math.round(origW * scale));
    let height = Math.max(1, Math.round(origH * scale));

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      const base64 = await blobToBase64(file);
      return {
        blob: file,
        mimeType: file.type || 'image/jpeg',
        base64,
        width: origW,
        height: origH,
      };
    }

    let bestBlob: Blob = file;
    let quality = 0.86;

    for (let attempt = 0; attempt < 5; attempt += 1) {
      canvas.width = width;
      canvas.height = height;
      ctx.fillStyle = '#111318';
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);

      const candidate = await canvasToBlob(canvas, mimeType, quality);
      if (!candidate) break;
      bestBlob = candidate;
      if (candidate.size <= maxBytes) break;

      if (quality > 0.56) {
        quality -= 0.14;
      } else {
        width = Math.max(480, Math.round(width * 0.82));
        height = Math.max(480, Math.round(height * 0.82));
      }
    }

    const base64 = await blobToBase64(bestBlob);
    return {
      blob: bestBlob,
      mimeType: bestBlob.type || mimeType,
      base64,
      width,
      height,
    };
  } catch {
    const base64 = await blobToBase64(file);
    return {
      blob: file,
      mimeType: file.type || 'image/jpeg',
      base64,
      width: 0,
      height: 0,
    };
  }
}

/** Bounding box normalized to a 0–1000 grid (Gemini-style). */
export interface NormalizedDiagramBox {
  ymin: number;
  xmin: number;
  ymax: number;
  xmax: number;
  caption?: string;
}

export interface CroppedDiagramResult {
  blob: Blob;
  mimeType: string;
  width: number;
  height: number;
}

export interface CropDiagramOptions {
  paddingUnits?: number;
  maxDimension?: number;
  maxBytes?: number;
}

const clampUnit = (n: number): number => Math.min(1000, Math.max(0, Number.isFinite(n) ? n : 0));

/** Returns a sanitized box (ordered, clamped, padded) or null if degenerate. */
export function normalizeDiagramBox(
  box: NormalizedDiagramBox,
  paddingUnits = 12,
): NormalizedDiagramBox | null {
  const y1 = clampUnit(Math.min(box.ymin, box.ymax) - paddingUnits);
  const y2 = clampUnit(Math.max(box.ymin, box.ymax) + paddingUnits);
  const x1 = clampUnit(Math.min(box.xmin, box.xmax) - paddingUnits);
  const x2 = clampUnit(Math.max(box.xmin, box.xmax) + paddingUnits);
  if (y2 - y1 < 20 || x2 - x1 < 20) return null;
  return { ymin: y1, ymax: y2, xmin: x1, xmax: x2, caption: box.caption };
}

/**
 * Encodes a rendered PDF page canvas as a JPEG payload suitable for Gemini Vision,
 * stepping quality down until it fits under maxBytes.
 */
export async function canvasToPageJpegPayload(
  canvas: HTMLCanvasElement,
  maxBytes = 650 * 1024,
): Promise<{ blob: Blob; mimeType: string; base64: string }> {
  let quality = 0.86;
  let blob: Blob | null = null;
  for (let i = 0; i < 5; i += 1) {
    blob = await canvasToBlob(canvas, 'image/jpeg', quality);
    if (!blob || blob.size <= maxBytes) break;
    quality -= 0.12;
  }
  if (!blob) {
    // jsdom / no-canvas fallback: tiny placeholder so the pipeline stays deterministic.
    blob = new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xd9])], { type: 'image/jpeg' });
  }
  return { blob, mimeType: blob.type || 'image/jpeg', base64: await blobToBase64(blob) };
}

/**
 * Crops a figure out of a rendered page canvas using a normalized box.
 * Returns null when Canvas is unavailable or the box is degenerate.
 */
export async function cropDiagramFromCanvas(
  sourceCanvas: HTMLCanvasElement,
  box: NormalizedDiagramBox,
  options: CropDiagramOptions = {},
): Promise<CroppedDiagramResult | null> {
  const norm = normalizeDiagramBox(box, options.paddingUnits ?? 12);
  if (!norm || typeof document === 'undefined') return null;

  const sw = sourceCanvas.width;
  const sh = sourceCanvas.height;
  if (!sw || !sh) return null;

  const sx = Math.floor((norm.xmin / 1000) * sw);
  const sy = Math.floor((norm.ymin / 1000) * sh);
  const cw = Math.max(1, Math.ceil(((norm.xmax - norm.xmin) / 1000) * sw));
  const ch = Math.max(1, Math.ceil(((norm.ymax - norm.ymin) / 1000) * sh));

  const maxDimension = options.maxDimension ?? 1200;
  const maxBytes = options.maxBytes ?? 250 * 1024;
  const scale = Math.min(1, maxDimension / Math.max(cw, ch));
  let outW = Math.max(1, Math.round(cw * scale));
  let outH = Math.max(1, Math.round(ch * scale));

  try {
    const out = document.createElement('canvas');
    const ctx = out.getContext('2d');
    if (!ctx) return null;

    let quality = 0.88;
    let best: Blob | null = null;
    for (let attempt = 0; attempt < 5; attempt += 1) {
      out.width = outW;
      out.height = outH;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, outW, outH);
      ctx.drawImage(sourceCanvas, sx, sy, cw, ch, 0, 0, outW, outH);
      const candidate = await canvasToBlob(out, 'image/jpeg', quality);
      if (!candidate) return null;
      best = candidate;
      if (candidate.size <= maxBytes) break;
      if (quality > 0.6) {
        quality -= 0.14;
      } else {
        outW = Math.max(160, Math.round(outW * 0.8));
        outH = Math.max(160, Math.round(outH * 0.8));
      }
    }
    if (!best) return null;
    return { blob: best, mimeType: best.type || 'image/jpeg', width: outW, height: outH };
  } catch {
    return null;
  }
}
