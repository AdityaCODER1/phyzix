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
