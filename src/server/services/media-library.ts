import fs from 'node:fs/promises';
import path from 'node:path';

export const ALLOWED_MEDIA_EXTENSIONS = new Set([
  '.webp',
  '.jpg',
  '.jpeg',
  '.png',
  '.avif',
  '.svg',
]);

export const STANDARD_MEDIA_FOLDERS = [
  'connectivity',
  'products',
  'stays',
  'fleet',
  'pages',
  'brand',
] as const;

export type MediaFolderKey = (typeof STANDARD_MEDIA_FOLDERS)[number];

export interface MediaAssetItem {
  url: string;
  filename: string;
  folder: string;
  subPath: string;
  sizeBytes: number;
  extension: string;
}

const PLACEHOLDER_S3_ENDPOINT = 'https://s3.eu-west-1.amazonaws.com';
const PLACEHOLDER_S3_KEY_ID = 'AKIAIOSFODNN7EXAMPLE';
const PLACEHOLDER_S3_SECRET = 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY';

/**
 * Returns true only when real (non-placeholder) S3 / Cloudflare R2 / Supabase S3
 * credentials are configured in the environment.
 */
export function isS3StorageConfigured(
  source: Readonly<Record<string, string | undefined>> = process.env
): boolean {
  const endpoint = source.S3_ENDPOINT?.trim() ?? '';
  const accessKeyId = source.S3_ACCESS_KEY_ID?.trim() ?? '';
  const secretAccessKey = source.S3_SECRET_ACCESS_KEY?.trim() ?? '';
  const bucketName = source.S3_BUCKET_NAME?.trim() ?? '';

  if (!endpoint || !accessKeyId || !secretAccessKey || !bucketName) {
    return false;
  }

  if (
    accessKeyId === PLACEHOLDER_S3_KEY_ID ||
    secretAccessKey === PLACEHOLDER_S3_SECRET ||
    accessKeyId.toUpperCase().includes('EXAMPLE') ||
    secretAccessKey.toUpperCase().includes('EXAMPLE')
  ) {
    return false;
  }

  if (endpoint === PLACEHOLDER_S3_ENDPOINT && bucketName === 'lifestyleng-media') {
    return false;
  }

  return /^https?:\/\//i.test(endpoint);
}

async function walkImagesDir(
  rootDir: string,
  currentDir: string,
  results: MediaAssetItem[]
): Promise<void> {
  let entries;
  try {
    entries = await fs.readdir(currentDir, { withFileTypes: true });
  } catch {
    return;
  }

  for (const entry of entries) {
    if (entry.name.startsWith('.')) {
      continue;
    }

    const fullPath = path.join(currentDir, entry.name);
    if (entry.isDirectory()) {
      await walkImagesDir(rootDir, fullPath, results);
      continue;
    }

    if (!entry.isFile()) {
      continue;
    }

    const ext = path.extname(entry.name).toLowerCase();
    if (!ALLOWED_MEDIA_EXTENSIONS.has(ext)) {
      continue;
    }

    const stats = await fs.stat(fullPath);
    const relativePosix = path
      .relative(rootDir, fullPath)
      .split(path.sep)
      .join('/');

    const segments = relativePosix.split('/');
    const folder = segments.length > 1 && segments[0] ? segments[0] : 'brand';

    results.push({
      url: `/images/${relativePosix}`,
      filename: entry.name,
      folder,
      subPath: relativePosix,
      sizeBytes: stats.size,
      extension: ext,
    });
  }
}

/**
 * Recursively lists all Git-committed image files inside `public/images/`
 * and returns clean root-relative URLs (e.g. `/images/products/item.webp`).
 */
export async function listCommittedPublicImages(
  imagesRootDir: string = path.join(process.cwd(), 'public', 'images')
): Promise<MediaAssetItem[]> {
  const results: MediaAssetItem[] = [];
  await walkImagesDir(imagesRootDir, imagesRootDir, results);

  return results.sort((a, b) => {
    if (a.folder !== b.folder) {
      return a.folder.localeCompare(b.folder);
    }
    return a.subPath.localeCompare(b.subPath);
  });
}
