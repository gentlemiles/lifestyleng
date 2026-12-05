export type ClientMediaVertical =
  | 'connectivity'
  | 'products'
  | 'stays'
  | 'fleet'
  | 'pages';

export type CropAspectPreset = '1:1' | '4:5' | '3:2' | '16:9' | 'free';

export interface CropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface VerticalImageSpec {
  maxWidth: number;
  maxHeight: number;
  targetKb: number;
  defaultAspect: Exclude<CropAspectPreset, 'free'>;
  aspectPresets: readonly CropAspectPreset[];
}

export const VERTICAL_IMAGE_TARGETS: Record<
  ClientMediaVertical,
  VerticalImageSpec
> = {
  connectivity: {
    maxWidth: 1080,
    maxHeight: 1080,
    targetKb: 120,
    defaultAspect: '1:1',
    aspectPresets: ['1:1', 'free'],
  },
  products: {
    maxWidth: 1080,
    maxHeight: 1250,
    targetKb: 120,
    defaultAspect: '1:1',
    aspectPresets: ['1:1', '4:5', 'free'],
  },
  stays: {
    maxWidth: 1600,
    maxHeight: 1067,
    targetKb: 180,
    defaultAspect: '3:2',
    aspectPresets: ['3:2', '16:9', 'free'],
  },
  fleet: {
    maxWidth: 1600,
    maxHeight: 1067,
    targetKb: 180,
    defaultAspect: '3:2',
    aspectPresets: ['3:2', '16:9', 'free'],
  },
  pages: {
    maxWidth: 1920,
    maxHeight: 1080,
    targetKb: 220,
    defaultAspect: '16:9',
    aspectPresets: ['16:9', '3:2', 'free'],
  },
};

export const ASPECT_RATIO_VALUES: Record<
  Exclude<CropAspectPreset, 'free'>,
  number
> = {
  '1:1': 1,
  '4:5': 4 / 5,
  '3:2': 3 / 2,
  '16:9': 16 / 9,
};

export const MAX_RAW_PHOTO_BYTES = 15 * 1024 * 1024; // 15 MB
export const HARD_WEBP_CEILING_BYTES = 240 * 1024; // 240 KB
const QUALITY_LADDER = [0.82, 0.75, 0.68, 0.6] as const;

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);

const ALLOWED_FILE_EXT_REGEX = /\.(jpe?g|png|webp)$/i;

export interface OptimizedImageResult {
  blob: Blob;
  fileName: string;
  previewUrl: string;
  sizeKb: number;
  width: number;
  height: number;
}

/**
 * Validates raw file type and 15 MB limit upfront before opening the Crop modal.
 */
export function validateRawImageFile(file: File): string | null {
  const mimeLower = (file.type || '').toLowerCase();
  const hasValidType =
    ALLOWED_MIME_TYPES.has(mimeLower) || ALLOWED_FILE_EXT_REGEX.test(file.name);

  if (!hasValidType) {
    return `"${file.name}" is not supported. Please upload a JPG, PNG, or WebP photo.`;
  }

  if (file.size > MAX_RAW_PHOTO_BYTES) {
    const sizeMb = (file.size / (1024 * 1024)).toFixed(1);
    return `"${file.name}" is ${sizeMb} MB, which exceeds the 15 MB photo limit.`;
  }

  if (file.size === 0) {
    return `"${file.name}" appears to be empty.`;
  }

  return null;
}

/**
 * Strips extension, normalizes accents, and produces a clean lowercase kebab-case slug.
 */
export function sanitizeImageBaseName(input: string): string {
  const withoutExt = input.trim().replace(/\.[a-z0-9]{1,8}$/i, '');
  const ascii = withoutExt
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

  const kebab = ascii
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-')
    .slice(0, 42)
    .replace(/-+$/g, '');

  return kebab || 'photo';
}

function generateShortRandomHex(): string {
  if (
    typeof globalThis.crypto !== 'undefined' &&
    typeof globalThis.crypto.getRandomValues === 'function'
  ) {
    const buf = new Uint8Array(2);
    globalThis.crypto.getRandomValues(buf);
    return Array.from(buf)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return Math.floor(Math.random() * 0xffff)
    .toString(16)
    .padStart(4, '0');
}

/**
 * Produces a collision-safe lowercase kebab-case WebP filename matching `^[a-z0-9-]+\.webp$`.
 * Example: `mtn-5g-router-20261205-a3f9.webp`
 */
export function generateCleanWebpFilename(
  nameHint: string,
  date: Date = new Date(),
  randomSuffix?: string
): string {
  const base = sanitizeImageBaseName(nameHint);
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  const suffix =
    (randomSuffix ?? generateShortRandomHex())
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '')
      .slice(0, 6) || '0000';

  return `${base}-${year}${month}${day}-${suffix}.webp`;
}

/**
 * Clamps a source-pixel crop rectangle safely inside the decoded image bounds.
 */
export function clampCropRect(
  crop: CropRect,
  srcWidth: number,
  srcHeight: number
): CropRect {
  const safeSrcW = Math.max(1, Math.round(srcWidth));
  const safeSrcH = Math.max(1, Math.round(srcHeight));
  const x = Math.min(safeSrcW - 1, Math.max(0, Math.round(crop.x)));
  const y = Math.min(safeSrcH - 1, Math.max(0, Math.round(crop.y)));
  const maxW = safeSrcW - x;
  const maxH = safeSrcH - y;
  const width = Math.min(maxW, Math.max(1, Math.round(crop.width)));
  const height = Math.min(maxH, Math.max(1, Math.round(crop.height)));
  return { x, y, width, height };
}

/**
 * Computes proportional fit dimensions inside (maxWidth x maxHeight) without
 * stretching or upscaling smaller images.
 */
export function computeFitDimensions(
  srcWidth: number,
  srcHeight: number,
  maxWidth: number,
  maxHeight: number
): { width: number; height: number } {
  if (srcWidth <= 0 || srcHeight <= 0) {
    return { width: Math.max(1, maxWidth), height: Math.max(1, maxHeight) };
  }

  const scale = Math.min(1, maxWidth / srcWidth, maxHeight / srcHeight);
  return {
    width: Math.max(1, Math.round(srcWidth * scale)),
    height: Math.max(1, Math.round(srcHeight * scale)),
  };
}

interface DecodedImageSource {
  source: CanvasImageSource;
  width: number;
  height: number;
  cleanup: () => void;
}

async function decodeImageFile(file: File): Promise<DecodedImageSource> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file);
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        cleanup: () => bitmap.close(),
      };
    } catch {
      // Fall back to HTMLImageElement below
    }
  }

  return new Promise<DecodedImageSource>((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      resolve({
        source: img,
        width: img.naturalWidth || img.width,
        height: img.naturalHeight || img.height,
        cleanup: () => URL.revokeObjectURL(objectUrl),
      });
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(
        new Error(
          `Could not read "${file.name}". Please choose a valid JPG, PNG, or WebP photo.`
        )
      );
    };
    img.src = objectUrl;
  });
}

function encodeCanvasToWebpBlob(
  canvas: HTMLCanvasElement,
  quality: number
): Promise<Blob> {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Your browser could not optimize this photo to WebP.'));
          return;
        }
        resolve(blob);
      },
      'image/webp',
      quality
    );
  });
}

function renderCroppedToCanvas(
  source: CanvasImageSource,
  crop: CropRect,
  destWidth: number,
  destHeight: number
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = destWidth;
  canvas.height = destHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Browser 2D canvas context is unavailable.');
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  // Drawing onto a fresh canvas automatically strips all EXIF and GPS metadata
  ctx.drawImage(
    source,
    crop.x,
    crop.y,
    crop.width,
    crop.height,
    0,
    0,
    destWidth,
    destHeight
  );
  return canvas;
}

/**
 * Optionally crops, proportionally resizes, strips EXIF/GPS via <canvas>, encodes as
 * optimized WebP under the vertical's KB budget (and <= 240 KB hard ceiling),
 * and returns a preview object URL and clean kebab-case filename.
 */
export async function optimizeImageFileToWebp(
  file: File,
  options: {
    vertical: ClientMediaVertical;
    nameHint?: string;
    cropRect?: CropRect;
  }
): Promise<OptimizedImageResult> {
  const validationError = validateRawImageFile(file);
  if (validationError) {
    throw new Error(validationError);
  }

  const spec = VERTICAL_IMAGE_TARGETS[options.vertical];
  const targetBytes = spec.targetKb * 1024;
  const decoded = await decodeImageFile(file);

  try {
    const sourceCrop = options.cropRect
      ? clampCropRect(options.cropRect, decoded.width, decoded.height)
      : { x: 0, y: 0, width: decoded.width, height: decoded.height };

    let { width, height } = computeFitDimensions(
      sourceCrop.width,
      sourceCrop.height,
      spec.maxWidth,
      spec.maxHeight
    );

    let canvas = renderCroppedToCanvas(decoded.source, sourceCrop, width, height);
    let bestBlob = await encodeCanvasToWebpBlob(canvas, QUALITY_LADDER[0]);

    if (bestBlob.type !== 'image/webp') {
      throw new Error(
        'This browser does not support automatic WebP encoding. Please use Chrome, Edge, Firefox, or Safari 16+.'
      );
    }

    // Step quality down until within the vertical's target KB cap
    for (let i = 1; i < QUALITY_LADDER.length; i += 1) {
      if (bestBlob.size <= targetBytes) break;
      const nextQuality = QUALITY_LADDER[i];
      if (typeof nextQuality !== 'number') break;
      const candidate = await encodeCanvasToWebpBlob(canvas, nextQuality);
      if (candidate.size < bestBlob.size) {
        bestBlob = candidate;
      }
    }

    // If still above the 240 KB hard ceiling, gently scale dimensions down
    const scaleSteps = [0.85, 0.72, 0.6];
    for (const scaleFactor of scaleSteps) {
      if (bestBlob.size <= HARD_WEBP_CEILING_BYTES) break;
      const nextWidth = Math.max(320, Math.round(width * scaleFactor));
      const nextHeight = Math.max(320, Math.round(height * scaleFactor));
      if (nextWidth === width && nextHeight === height) break;
      width = nextWidth;
      height = nextHeight;
      canvas = renderCroppedToCanvas(decoded.source, sourceCrop, width, height);
      for (const q of [0.74, 0.64, 0.56]) {
        const candidate = await encodeCanvasToWebpBlob(canvas, q);
        if (candidate.size < bestBlob.size) {
          bestBlob = candidate;
        }
        if (bestBlob.size <= HARD_WEBP_CEILING_BYTES) break;
      }
    }

    if (bestBlob.size > HARD_WEBP_CEILING_BYTES) {
      throw new Error(
        `"${file.name}" remained larger than 240 KB after optimization. Please try cropping it tighter or using a simpler image.`
      );
    }

    const hint =
      options.nameHint && options.nameHint.trim().length > 1
        ? options.nameHint
        : file.name;
    const fileName = generateCleanWebpFilename(hint);
    const previewUrl = URL.createObjectURL(bestBlob);
    const sizeKb = Math.max(1, Math.round(bestBlob.size / 1024));

    return {
      blob: bestBlob,
      fileName,
      previewUrl,
      sizeKb,
      width,
      height,
    };
  } finally {
    decoded.cleanup();
  }
}
