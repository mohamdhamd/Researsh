'use client';

const MAX_DIMENSION_PX = 1600;
const TARGET_QUALITY = 0.82;
const SKIP_BELOW_BYTES = 140 * 1024;

function replaceFileExtension(name: string, ext: string): string {
  const base = name.replace(/\.[^/.]+$/, '') || 'research-image';
  return `${base}.${ext}`;
}

/**
 * Compresses large camera/screenshot images via HTML5 Canvas (max width/height 1600px,
 * WebP preferred with JPEG fallback) while leaving GIFs and small images untouched.
 */
export async function compressImageForVault(file: File): Promise<{
  blob: Blob;
  mimeType: string;
  fileName: string;
  sizeBytes: number;
}> {
  const mime = (file.type || 'image/jpeg').toLowerCase();
  if (mime === 'image/gif') {
    return {
      blob: file,
      mimeType: mime,
      fileName: file.name,
      sizeBytes: file.size,
    };
  }

  let bitmap: ImageBitmap | null = null;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    return {
      blob: file,
      mimeType: mime,
      fileName: file.name,
      sizeBytes: file.size,
    };
  }

  try {
    const { width, height } = bitmap;
    if (
      width <= MAX_DIMENSION_PX &&
      height <= MAX_DIMENSION_PX &&
      file.size <= SKIP_BELOW_BYTES
    ) {
      return {
        blob: file,
        mimeType: mime,
        fileName: file.name,
        sizeBytes: file.size,
      };
    }

    const scale = Math.min(1, MAX_DIMENSION_PX / Math.max(width, height));
    const targetW = Math.max(1, Math.round(width * scale));
    const targetH = Math.max(1, Math.round(height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return {
        blob: file,
        mimeType: mime,
        fileName: file.name,
        sizeBytes: file.size,
      };
    }

    ctx.drawImage(bitmap, 0, 0, targetW, targetH);

    const encode = (type: string) =>
      new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), type, TARGET_QUALITY)
      );

    let outBlob = await encode('image/webp');
    let outMime = 'image/webp';
    let outExt = 'webp';

    if (!outBlob || outBlob.type !== 'image/webp') {
      outBlob = await encode('image/jpeg');
      outMime = 'image/jpeg';
      outExt = 'jpg';
    }

    if (!outBlob) {
      return {
        blob: file,
        mimeType: mime,
        fileName: file.name,
        sizeBytes: file.size,
      };
    }

    // Keep original if already smaller
    if (outBlob.size >= file.size && width <= MAX_DIMENSION_PX) {
      return {
        blob: file,
        mimeType: mime,
        fileName: file.name,
        sizeBytes: file.size,
      };
    }

    return {
      blob: outBlob,
      mimeType: outMime,
      fileName: replaceFileExtension(file.name, outExt),
      sizeBytes: outBlob.size,
    };
  } finally {
    bitmap?.close();
  }
}
