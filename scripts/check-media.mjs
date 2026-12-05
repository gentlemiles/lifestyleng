#!/usr/bin/env node
/**
 * LifestyleNG Media Audit Script (`pnpm media:check`)
 * Scans public/images/ for:
 *  - Files larger than 250 KB
 *  - Filenames containing spaces or uppercase characters
 *  - Non-WebP (.jpg/.jpeg/.png) files (excluding root brand icons lcn-*.png)
 *
 * Exits 0 by default (advisory report so legacy backup assets do not break CI).
 * Pass `--strict` to exit 1 when oversized files (>250 KB) or invalid filenames exist.
 */

import fs from 'node:fs/promises';
import path from 'node:path';

const MAX_SIZE_BYTES = 250 * 1024;
const PUBLIC_IMAGES_DIR = path.join(process.cwd(), 'public', 'images');
const STRICT_MODE = process.argv.includes('--strict');

const IMAGE_EXTENSIONS = new Set([
  '.webp',
  '.avif',
  '.jpg',
  '.jpeg',
  '.png',
  '.gif',
  '.svg',
]);

async function walk(dir) {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const files = [];

  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await walk(fullPath)));
    } else if (entry.isFile()) {
      files.push(fullPath);
    }
  }

  return files;
}

function isBrandLogoException(relativePosix) {
  const base = path.posix.basename(relativePosix);
  return /^lcn-.*\.png$/i.test(base) || /^favicon\./i.test(base);
}

async function main() {
  let exists = true;
  try {
    await fs.access(PUBLIC_IMAGES_DIR);
  } catch {
    exists = false;
  }

  if (!exists) {
    console.log('[media:check] public/images/ directory not found. Nothing to audit.');
    return;
  }

  const allFiles = await walk(PUBLIC_IMAGES_DIR);
  const findings = [];
  const folderCounts = new Map();
  let totalImageCount = 0;
  let totalBytes = 0;
  let strictFailures = 0;

  for (const fullPath of allFiles) {
    const filename = path.basename(fullPath);
    if (filename === '.gitkeep') continue;

    const ext = path.extname(filename).toLowerCase();
    if (!IMAGE_EXTENSIONS.has(ext)) continue;

    const stat = await fs.stat(fullPath);
    const relativePosix = path
      .relative(PUBLIC_IMAGES_DIR, fullPath)
      .split(path.sep)
      .join('/');

    const topFolder = relativePosix.includes('/')
      ? relativePosix.split('/')[0]
      : 'brand';

    folderCounts.set(topFolder, (folderCounts.get(topFolder) ?? 0) + 1);
    totalImageCount += 1;
    totalBytes += stat.size;

    const issues = [];
    if (stat.size > MAX_SIZE_BYTES) {
      issues.push(`>250 KB (${(stat.size / 1024).toFixed(1)} KB)`);
      strictFailures += 1;
    }
    if (/\s/.test(filename)) {
      issues.push('filename contains spaces');
      strictFailures += 1;
    }
    if (/[A-Z]/.test(filename)) {
      issues.push('filename contains uppercase');
      strictFailures += 1;
    }
    if (
      (ext === '.jpg' || ext === '.jpeg' || ext === '.png') &&
      !isBrandLogoException(relativePosix)
    ) {
      issues.push(`non-WebP (${ext})`);
    }

    if (issues.length > 0) {
      findings.push({
        file: `public/images/${relativePosix}`,
        kb: `${(stat.size / 1024).toFixed(1)} KB`,
        issues: issues.join('; '),
      });
    }
  }

  const folderSummary = Array.from(folderCounts.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([folder, count]) => `${folder}: ${count}`)
    .join(' | ');

  console.log('');
  console.log('=== LifestyleNG Media Audit (public/images) ===');
  console.log(
    `Scanned ${totalImageCount} image file(s) (${(totalBytes / 1024).toFixed(1)} KB total)`
  );
  console.log(`Folders: ${folderSummary || 'none'}`);

  if (findings.length === 0) {
    console.log('Status: PASS — All assets meet WebP, naming, and <=250 KB rules.');
  } else {
    console.log(`\nNotices (${findings.length} file(s)):`);
    console.table(findings);
    console.log(
      'Tip: Convert new assets to WebP (<=120-200 KB) per docs/MEDIA_GUIDELINES.md.'
    );
  }

  if (STRICT_MODE && strictFailures > 0) {
    console.error(
      `[media:check --strict] Failing because ${strictFailures} file(s) exceeded 250 KB or had invalid filenames.`
    );
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('[media:check] Unexpected error:', err);
  process.exit(1);
});
