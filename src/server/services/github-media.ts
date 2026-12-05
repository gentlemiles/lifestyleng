import crypto from 'node:crypto';
import {
  ALLOWED_MEDIA_EXTENSIONS,
  isS3StorageConfigured,
  type MediaAssetItem,
} from '@/server/services/media-library';

export const UPLOAD_VERTICALS = [
  'connectivity',
  'products',
  'stays',
  'fleet',
  'pages',
] as const;

export type MediaUploadVertical = (typeof UPLOAD_VERTICALS)[number];

export const MAX_MEDIA_BATCH_FILES = 10;
export const MAX_MEDIA_WEBP_BYTES = 300 * 1024;
export const SAFE_WEBP_FILENAME_REGEX = /^[a-z0-9-]+\.webp$/;
export const SAFE_SUBDIR_SEGMENT_REGEX = /^[a-z0-9-]+$/;
export const SAFE_PROXY_FILENAME_REGEX =
  /^[a-z0-9-]+\.(webp|png|jpg|jpeg|svg|avif)$/;
export const DELETABLE_MEDIA_PATH_REGEX =
  /^\/images\/(connectivity|products|stays|fleet|pages)\/[a-z0-9-]+\.(webp|png|jpg|jpeg|svg|avif)$/;

const CONTENT_TYPES_BY_EXT: Record<string, string> = {
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.avif': 'image/avif',
};

export interface GithubMediaConfig {
  token: string;
  owner: string;
  repo: string;
  fullRepo: string;
  branch: string;
}

export interface BatchMediaFileInput {
  clientId: string;
  fileName: string;
  bytes: Uint8Array;
}

export interface BatchMediaUploadedItem {
  clientId: string;
  path: string;
}

export interface BatchMediaCommitResult {
  uploaded: BatchMediaUploadedItem[];
  commitSha: string;
  provider: 'github' | 's3';
}

export type ActiveUploadProvider = 's3' | 'github' | 'none';

export function isValidUploadVertical(
  value: string
): value is MediaUploadVertical {
  return (UPLOAD_VERTICALS as readonly string[]).includes(value);
}

/**
 * Verifies the 12-byte RIFF....WEBP container header so spoofed extensions are rejected.
 */
export function isValidWebpMagicBytes(bytes: Uint8Array): boolean {
  if (bytes.byteLength < 12) return false;
  return (
    bytes[0] === 0x52 && // R
    bytes[1] === 0x49 && // I
    bytes[2] === 0x46 && // F
    bytes[3] === 0x46 && // F
    bytes[8] === 0x57 && // W
    bytes[9] === 0x45 && // E
    bytes[10] === 0x42 && // B
    bytes[11] === 0x50 // P
  );
}

export interface ValidatedProxyMediaPath {
  valid: true;
  vertical: MediaUploadVertical;
  repoPath: string;
  contentType: string;
}

/**
 * Strictly validates `/images/[...path]` proxy segments against the vertical allowlist
 * and filename rules, rejecting any path traversal or non-media repository paths.
 */
export function validateProxyMediaPath(
  segments: readonly string[]
): ValidatedProxyMediaPath | { valid: false } {
  if (!Array.isArray(segments) || segments.length < 2 || segments.length > 3) {
    return { valid: false };
  }

  for (const segment of segments) {
    if (
      !segment ||
      segment === '.' ||
      segment === '..' ||
      segment.includes('..') ||
      segment.includes('/') ||
      segment.includes('\\') ||
      segment.includes('%') ||
      segment.includes('\0')
    ) {
      return { valid: false };
    }
  }

  const vertical = segments[0];
  if (!vertical || !isValidUploadVertical(vertical)) {
    return { valid: false };
  }

  let relativeInsideVertical: string;
  let fileName: string;

  if (segments.length === 2) {
    fileName = segments[1] ?? '';
    if (!SAFE_PROXY_FILENAME_REGEX.test(fileName)) {
      return { valid: false };
    }
    relativeInsideVertical = fileName;
  } else {
    const subDir = segments[1] ?? '';
    fileName = segments[2] ?? '';
    if (
      !SAFE_SUBDIR_SEGMENT_REGEX.test(subDir) ||
      !SAFE_PROXY_FILENAME_REGEX.test(fileName)
    ) {
      return { valid: false };
    }
    relativeInsideVertical = `${subDir}/${fileName}`;
  }

  const extMatch = fileName.match(/(\.[a-z0-9]+)$/);
  const ext = extMatch?.[1] ?? '';
  const contentType = CONTENT_TYPES_BY_EXT[ext];
  if (!contentType) {
    return { valid: false };
  }

  return {
    valid: true,
    vertical,
    repoPath: `public/images/${vertical}/${relativeInsideVertical}`,
    contentType,
  };
}

export interface ValidatedDeletableMediaPath {
  valid: true;
  path: string;
  vertical: MediaUploadVertical;
  fileName: string;
  repoPath: string;
}

/**
 * Strictly validates a manual library deletion target against
 * `^/images/(connectivity|products|stays|fleet|pages)/[a-z0-9-]+\.(webp|png|jpg|jpeg|svg|avif)$`.
 */
export function validateDeletableMediaPath(
  rawPath: string
): ValidatedDeletableMediaPath | { valid: false } {
  const trimmed = rawPath.trim();
  if (
    !trimmed ||
    trimmed.includes('..') ||
    trimmed.includes('\\') ||
    trimmed.includes('%') ||
    trimmed.includes('\0') ||
    !DELETABLE_MEDIA_PATH_REGEX.test(trimmed)
  ) {
    return { valid: false };
  }

  const parts = trimmed.split('/').filter(Boolean); // ['images', vertical, fileName]
  const vertical = parts[1];
  const fileName = parts[2];

  if (!vertical || !fileName || !isValidUploadVertical(vertical)) {
    return { valid: false };
  }

  return {
    valid: true,
    path: trimmed,
    vertical,
    fileName,
    repoPath: `public${trimmed}`,
  };
}

export function getGithubMediaConfig(
  source: Readonly<Record<string, string | undefined>> = process.env
): GithubMediaConfig | null {
  const token = source.GITHUB_MEDIA_TOKEN?.trim() ?? '';
  if (!token || token.toLowerCase().includes('placeholder')) {
    return null;
  }

  const fullRepo =
    source.GITHUB_MEDIA_REPO?.trim() || 'gentlemiles/lifestyleng';
  const branch = source.GITHUB_MEDIA_BRANCH?.trim() || 'main';
  const parts = fullRepo.split('/').map((p) => p.trim()).filter(Boolean);
  const owner = parts[0];
  const repo = parts[1];

  if (!owner || !repo || parts.length !== 2) {
    return null;
  }

  return {
    token,
    owner,
    repo,
    fullRepo: `${owner}/${repo}`,
    branch,
  };
}

export function isGithubMediaConfigured(
  source: Readonly<Record<string, string | undefined>> = process.env
): boolean {
  return getGithubMediaConfig(source) !== null;
}

/**
 * Upload provider priority:
 * 1. S3 if real S3 credentials are configured
 * 2. GitHub Media API if GITHUB_MEDIA_TOKEN is configured
 * 3. None (graceful fallback to existing library picker)
 */
export function resolveActiveUploadProvider(
  source: Readonly<Record<string, string | undefined>> = process.env
): ActiveUploadProvider {
  if (isS3StorageConfigured(source)) {
    return 's3';
  }
  if (isGithubMediaConfigured(source)) {
    return 'github';
  }
  return 'none';
}

function githubHeaders(
  token: string,
  accept = 'application/vnd.github+json'
): Record<string, string> {
  return {
    Authorization: `Bearer ${token}`,
    Accept: accept,
    'Content-Type': 'application/json',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'lifestyleng-cms-media',
  };
}

async function parseGithubError(response: Response, step: string): Promise<string> {
  let detail = '';
  try {
    const body = (await response.json()) as { message?: string };
    if (body.message) {
      detail = `: ${body.message}`;
    }
  } catch {
    // Ignore non-JSON error body
  }
  return `GitHub Media API failed during ${step} (HTTP ${response.status}${detail})`;
}

/**
 * Commits an entire batch of validated WebP files to `public/images/{vertical}/{fileName}`
 * in ONE single atomic Git commit via GitHub's Git Data REST API.
 * Retries once automatically if a concurrent commit causes a 409/422 fast-forward conflict.
 */
export async function commitMediaBatchToGithub(params: {
  vertical: MediaUploadVertical;
  files: ReadonlyArray<BatchMediaFileInput>;
  config?: GithubMediaConfig;
  fetchImpl?: typeof fetch;
}): Promise<BatchMediaCommitResult> {
  const config = params.config ?? getGithubMediaConfig();
  if (!config) {
    throw new Error('GITHUB_MEDIA_TOKEN is not configured.');
  }

  if (params.files.length === 0 || params.files.length > MAX_MEDIA_BATCH_FILES) {
    throw new Error(
      `Batch must include between 1 and ${MAX_MEDIA_BATCH_FILES} WebP files.`
    );
  }

  const fetchFn = params.fetchImpl ?? fetch;
  const apiBase = `https://api.github.com/repos/${encodeURIComponent(config.owner)}/${encodeURIComponent(config.repo)}`;
  const headers = githubHeaders(config.token);

  // Step 3 (blob creation) is content-addressed and immutable, so create blobs once in parallel
  const createdBlobs = await Promise.all(
    params.files.map(async (file) => {
      const blobRes = await fetchFn(`${apiBase}/git/blobs`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          content: Buffer.from(file.bytes).toString('base64'),
          encoding: 'base64',
        }),
      });
      if (!blobRes.ok) {
        throw new Error(await parseGithubError(blobRes, `create blob (${file.fileName})`));
      }
      const blobJson = (await blobRes.json()) as { sha?: string };
      if (!blobJson.sha) {
        throw new Error(`GitHub did not return a blob SHA for ${file.fileName}.`);
      }
      return {
        clientId: file.clientId,
        fileName: file.fileName,
        sha: blobJson.sha,
        repoPath: `public/images/${params.vertical}/${file.fileName}`,
        publicPath: `/images/${params.vertical}/${file.fileName}`,
      };
    })
  );

  const count = createdBlobs.length;
  const commitMessage = `chore(media): upload ${count} ${params.vertical} ${
    count === 1 ? 'image' : 'images'
  } via CMS`;

  const maxAttempts = 2;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    // 1. Fetch latest branch head ref
    const refRes = await fetchFn(
      `${apiBase}/git/ref/heads/${encodeURIComponent(config.branch)}`,
      {
        method: 'GET',
        headers,
      }
    );
    if (!refRes.ok) {
      throw new Error(await parseGithubError(refRes, 'read branch ref'));
    }
    const refJson = (await refRes.json()) as { object?: { sha?: string } };
    const latestCommitSha = refJson.object?.sha;
    if (!latestCommitSha) {
      throw new Error('GitHub branch ref response did not contain a commit SHA.');
    }

    // 2. Fetch commit to read base tree SHA
    const commitRes = await fetchFn(
      `${apiBase}/git/commits/${encodeURIComponent(latestCommitSha)}`,
      {
        method: 'GET',
        headers,
      }
    );
    if (!commitRes.ok) {
      throw new Error(await parseGithubError(commitRes, 'read latest commit'));
    }
    const commitJson = (await commitRes.json()) as { tree?: { sha?: string } };
    const baseTreeSha = commitJson.tree?.sha;
    if (!baseTreeSha) {
      throw new Error('GitHub commit response did not contain a base tree SHA.');
    }

    // 4. Create new tree attaching all blobs under public/images/{vertical}/
    const treeRes = await fetchFn(`${apiBase}/git/trees`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        base_tree: baseTreeSha,
        tree: createdBlobs.map((blob) => ({
          path: blob.repoPath,
          mode: '100644',
          type: 'blob',
          sha: blob.sha,
        })),
      }),
    });
    if (!treeRes.ok) {
      throw new Error(await parseGithubError(treeRes, 'create tree'));
    }
    const treeJson = (await treeRes.json()) as { sha?: string };
    if (!treeJson.sha) {
      throw new Error('GitHub did not return a tree SHA.');
    }

    // 5. Create one atomic commit pointing to the new tree
    const newCommitRes = await fetchFn(`${apiBase}/git/commits`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        message: commitMessage,
        tree: treeJson.sha,
        parents: [latestCommitSha],
      }),
    });
    if (!newCommitRes.ok) {
      throw new Error(await parseGithubError(newCommitRes, 'create commit'));
    }
    const newCommitJson = (await newCommitRes.json()) as { sha?: string };
    if (!newCommitJson.sha) {
      throw new Error('GitHub did not return a commit SHA.');
    }

    // 6. Fast-forward the branch ref (retry once on 409/422 race condition)
    const patchRefRes = await fetchFn(
      `${apiBase}/git/refs/heads/${encodeURIComponent(config.branch)}`,
      {
        method: 'PATCH',
        headers,
        body: JSON.stringify({
          sha: newCommitJson.sha,
          force: false,
        }),
      }
    );

    if (patchRefRes.ok) {
      return {
        uploaded: createdBlobs.map((b) => ({
          clientId: b.clientId,
          path: b.publicPath,
        })),
        commitSha: newCommitJson.sha,
        provider: 'github',
      };
    }

    if (
      (patchRefRes.status === 409 || patchRefRes.status === 422) &&
      attempt < maxAttempts
    ) {
      continue;
    }

    throw new Error(await parseGithubError(patchRefRes, 'update branch ref'));
  }

  throw new Error('Failed to fast-forward GitHub branch after retry.');
}

function sha256Hex(data: Uint8Array | string): string {
  return crypto.createHash('sha256').update(data).digest('hex');
}

function hmacSha256(key: Buffer | string, data: string): Buffer {
  return crypto.createHmac('sha256', key).update(data, 'utf8').digest();
}

/**
 * Zero-dependency S3 / Cloudflare R2 SigV4 PUT uploader preserved for future S3 activation.
 */
export async function uploadMediaBatchToS3(params: {
  vertical: MediaUploadVertical;
  files: ReadonlyArray<BatchMediaFileInput>;
  envSource?: Readonly<Record<string, string | undefined>>;
  fetchImpl?: typeof fetch;
}): Promise<BatchMediaCommitResult> {
  const source = params.envSource ?? process.env;
  const endpointRaw = source.S3_ENDPOINT?.trim() ?? '';
  const accessKeyId = source.S3_ACCESS_KEY_ID?.trim() ?? '';
  const secretAccessKey = source.S3_SECRET_ACCESS_KEY?.trim() ?? '';
  const bucket = source.S3_BUCKET_NAME?.trim() ?? '';
  const region = source.S3_REGION?.trim() || 'auto';

  if (!endpointRaw || !accessKeyId || !secretAccessKey || !bucket) {
    throw new Error('S3 storage credentials are incomplete.');
  }

  const fetchFn = params.fetchImpl ?? fetch;
  const endpointUrl = new URL(endpointRaw);
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const credentialScope = `${dateStamp}/${region}/s3/aws4_request`;

  const uploaded = await Promise.all(
    params.files.map(async (file) => {
      const objectKey = `images/${params.vertical}/${file.fileName}`;
      const canonicalUri = `/${bucket}/${objectKey}`;
      const targetUrl = `${endpointUrl.origin}${canonicalUri}`;
      const payloadHash = sha256Hex(file.bytes);

      const canonicalHeaders =
        `content-type:image/webp\n` +
        `host:${endpointUrl.host}\n` +
        `x-amz-content-sha256:${payloadHash}\n` +
        `x-amz-date:${amzDate}\n`;
      const signedHeaders = 'content-type;host;x-amz-content-sha256;x-amz-date';
      const canonicalRequest = [
        'PUT',
        canonicalUri,
        '',
        canonicalHeaders,
        signedHeaders,
        payloadHash,
      ].join('\n');

      const stringToSign = [
        'AWS4-HMAC-SHA256',
        amzDate,
        credentialScope,
        sha256Hex(canonicalRequest),
      ].join('\n');

      const kDate = hmacSha256(`AWS4${secretAccessKey}`, dateStamp);
      const kRegion = hmacSha256(kDate, region);
      const kService = hmacSha256(kRegion, 's3');
      const kSigning = hmacSha256(kService, 'aws4_request');
      const signature = hmacSha256(kSigning, stringToSign).toString('hex');

      const authorization = `AWS4-HMAC-SHA256 Credential=${accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

      const res = await fetchFn(targetUrl, {
        method: 'PUT',
        headers: {
          'Content-Type': 'image/webp',
          'x-amz-content-sha256': payloadHash,
          'x-amz-date': amzDate,
          Authorization: authorization,
        },
        body: Buffer.from(file.bytes),
      });

      if (!res.ok) {
        throw new Error(`S3 upload failed for ${file.fileName} (HTTP ${res.status})`);
      }

      const publicBase = source.S3_PUBLIC_BASE_URL?.trim().replace(/\/+$/, '');
      const finalUrl = publicBase
        ? `${publicBase}/${objectKey}`
        : targetUrl;

      return {
        clientId: file.clientId,
        path: finalUrl,
      };
    })
  );

  return {
    uploaded,
    commitSha: `s3-${Date.now()}`,
    provider: 's3',
  };
}

/**
 * Fetches raw image bytes from GitHub Contents API for newly committed files
 * during Hostinger's ~45-second rebuild window.
 */
export async function fetchRawMediaFromGithub(params: {
  repoPath: string;
  config?: GithubMediaConfig | null;
  fetchImpl?: typeof fetch;
}): Promise<{ ok: true; bytes: ArrayBuffer } | { ok: false; status: number }> {
  const config =
    params.config !== undefined ? params.config : getGithubMediaConfig();

  const fullRepo =
    config?.fullRepo ??
    (process.env.GITHUB_MEDIA_REPO?.trim() || 'gentlemiles/lifestyleng');
  const branch =
    config?.branch ?? (process.env.GITHUB_MEDIA_BRANCH?.trim() || 'main');
  const parts = fullRepo.split('/').map((p) => p.trim()).filter(Boolean);
  const owner = parts[0];
  const repo = parts[1];

  if (!owner || !repo || parts.length !== 2) {
    return { ok: false, status: 404 };
  }

  const encodedPath = params.repoPath
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');

  const url = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${encodedPath}?ref=${encodeURIComponent(branch)}`;

  const headers: Record<string, string> = {
    Accept: 'application/vnd.github.raw+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'lifestyleng-cms-media-proxy',
  };
  if (config?.token) {
    headers.Authorization = `Bearer ${config.token}`;
  }

  const fetchFn = params.fetchImpl ?? fetch;
  const response = await fetchFn(url, {
    method: 'GET',
    headers,
    cache: 'no-store',
  });

  if (!response.ok) {
    return { ok: false, status: response.status === 404 ? 404 : 502 };
  }

  const bytes = await response.arrayBuffer();
  if (bytes.byteLength === 0) {
    return { ok: false, status: 404 };
  }

  return { ok: true, bytes };
}

/**
 * Lists committed image files under `public/images/` directly from GitHub's live
 * recursive branch tree so newly committed uploads appear (and deleted files vanish)
 * immediately in Browse Library during Hostinger's ~45s rebuild window.
 */
export async function listGithubPublicImages(params?: {
  config?: GithubMediaConfig | null;
  fetchImpl?: typeof fetch;
}): Promise<MediaAssetItem[] | null> {
  const config =
    params?.config !== undefined ? params.config : getGithubMediaConfig();
  if (!config) {
    return null;
  }

  const fetchFn = params?.fetchImpl ?? fetch;
  const url = `https://api.github.com/repos/${encodeURIComponent(config.owner)}/${encodeURIComponent(config.repo)}/git/trees/${encodeURIComponent(config.branch)}?recursive=1`;

  const response = await fetchFn(url, {
    method: 'GET',
    headers: githubHeaders(config.token),
    cache: 'no-store',
  });

  if (!response.ok) {
    return null;
  }

  const data = (await response.json()) as {
    tree?: Array<{
      path?: string;
      type?: string;
      size?: number;
    }>;
  };

  if (!Array.isArray(data.tree)) {
    return null;
  }

  const results: MediaAssetItem[] = [];
  for (const item of data.tree) {
    if (item.type !== 'blob' || typeof item.path !== 'string') continue;
    if (!item.path.startsWith('public/images/')) continue;

    const subPath = item.path.slice('public/images/'.length);
    const segments = subPath.split('/');
    const filename = segments[segments.length - 1] ?? '';
    if (!filename || filename.startsWith('.')) continue;

    const extMatch = filename.toLowerCase().match(/(\.[a-z0-9]+)$/);
    const ext = extMatch?.[1] ?? '';
    if (!ALLOWED_MEDIA_EXTENSIONS.has(ext)) continue;

    const folder = segments.length > 1 && segments[0] ? segments[0] : 'brand';
    results.push({
      url: `/images/${subPath}`,
      filename,
      folder,
      subPath,
      sizeBytes: typeof item.size === 'number' ? item.size : 0,
      extension: ext,
    });
  }

  return results.sort((a, b) => {
    if (a.folder !== b.folder) {
      return a.folder.localeCompare(b.folder);
    }
    return a.subPath.localeCompare(b.subPath);
  });
}

export interface DeleteGithubMediaResult {
  deletedPath: string;
  commitSha: string;
}

/**
 * Permanently deletes a single validated unused image file from GitHub via the
 * Contents API (`GET` sha -> `DELETE` commit).
 */
export async function deleteMediaFileFromGithub(params: {
  path: string;
  config?: GithubMediaConfig;
  fetchImpl?: typeof fetch;
}): Promise<DeleteGithubMediaResult> {
  const validated = validateDeletableMediaPath(params.path);
  if (!validated.valid) {
    throw new Error('Invalid media path for deletion.');
  }

  const config = params.config ?? getGithubMediaConfig();
  if (!config) {
    throw new Error('GITHUB_MEDIA_TOKEN is not configured.');
  }

  const fetchFn = params.fetchImpl ?? fetch;
  const encodedRepoPath = validated.repoPath
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');
  const contentsUrl = `https://api.github.com/repos/${encodeURIComponent(config.owner)}/${encodeURIComponent(config.repo)}/contents/${encodedRepoPath}`;
  const headers = githubHeaders(config.token);

  const metaRes = await fetchFn(
    `${contentsUrl}?ref=${encodeURIComponent(config.branch)}`,
    {
      method: 'GET',
      headers,
      cache: 'no-store',
    }
  );

  if (metaRes.status === 404) {
    const notFoundErr = new Error(
      `File "${validated.fileName}" was not found in the repository.`
    );
    notFoundErr.name = 'ERR_MEDIA_NOT_FOUND';
    throw notFoundErr;
  }

  if (!metaRes.ok) {
    throw new Error(await parseGithubError(metaRes, 'lookup file SHA'));
  }

  const metaJson = (await metaRes.json()) as { sha?: string };
  if (!metaJson.sha) {
    throw new Error(`GitHub did not return a file SHA for "${validated.fileName}".`);
  }

  const deleteRes = await fetchFn(contentsUrl, {
    method: 'DELETE',
    headers,
    body: JSON.stringify({
      message: `chore(media): delete unused ${validated.fileName} via CMS`,
      sha: metaJson.sha,
      branch: config.branch,
    }),
  });

  if (!deleteRes.ok) {
    throw new Error(await parseGithubError(deleteRes, 'delete unused image'));
  }

  const deleteJson = (await deleteRes.json()) as {
    commit?: { sha?: string };
  };

  return {
    deletedPath: validated.path,
    commitSha: deleteJson.commit?.sha ?? '',
  };
}
