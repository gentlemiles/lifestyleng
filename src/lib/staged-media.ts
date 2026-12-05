'use client';

import type {
  ClientMediaVertical,
  OptimizedImageResult,
} from '@/lib/client-image-optimizer';

export const STAGED_MEDIA_PREFIX = 'staged://';
const MAX_FILES_PER_COMMIT_REQUEST = 10;

export interface StagedMediaEntry extends OptimizedImageResult {
  token: string;
  clientId: string;
  vertical: ClientMediaVertical;
  originalFile?: File;
  nameHint?: string;
}

const stagedRegistry = new Map<string, StagedMediaEntry>();
const sessionUploadedAssets = new Map<
  string,
  {
    url: string;
    filename: string;
    folder: ClientMediaVertical;
    subPath: string;
    sizeBytes: number;
    extension: string;
  }
>();

function makeClientId(): string {
  if (
    typeof globalThis.crypto !== 'undefined' &&
    typeof globalThis.crypto.randomUUID === 'function'
  ) {
    return globalThis.crypto.randomUUID().slice(0, 12);
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function isStagedMediaToken(value: string | undefined | null): boolean {
  return typeof value === 'string' && value.startsWith(STAGED_MEDIA_PREFIX);
}

export function stageOptimizedImage(
  vertical: ClientMediaVertical,
  optimized: OptimizedImageResult,
  meta?: { originalFile?: File; nameHint?: string }
): StagedMediaEntry {
  const clientId = makeClientId();
  const token = `${STAGED_MEDIA_PREFIX}${vertical}/${clientId}`;
  const entry: StagedMediaEntry = {
    ...optimized,
    token,
    clientId,
    vertical,
    originalFile: meta?.originalFile,
    nameHint: meta?.nameHint,
  };
  stagedRegistry.set(token, entry);
  return entry;
}

export function getStagedMediaEntry(
  token: string | undefined | null
): StagedMediaEntry | undefined {
  if (!token || !isStagedMediaToken(token)) return undefined;
  return stagedRegistry.get(token);
}

export function removeStagedMediaEntry(token: string | undefined | null): void {
  if (!token || !isStagedMediaToken(token)) return;
  const entry = stagedRegistry.get(token);
  if (entry) {
    try {
      URL.revokeObjectURL(entry.previewUrl);
    } catch {
      // Ignore revoke failures
    }
    stagedRegistry.delete(token);
  }
}

export function revokeStagedMediaTokens(
  values: ReadonlyArray<string | undefined | null>
): void {
  for (const val of values) {
    if (val && isStagedMediaToken(val)) {
      removeStagedMediaEntry(val);
    }
  }
}

export function getDisplaySrcForFieldValue(value: string): string {
  if (!value) return '';
  const staged = getStagedMediaEntry(value);
  return staged ? staged.previewUrl : value;
}

export function getSessionUploadedLibraryAssets() {
  return Array.from(sessionUploadedAssets.values());
}

export function removeSessionUploadedLibraryAsset(url: string): void {
  sessionUploadedAssets.delete(url);
}

export interface CommitStagedMediaResult {
  urlMap: Record<string, string>;
  uploadedCount: number;
  commitSha: string | null;
}

/**
 * Uploads all staged photos referenced by a form in atomic batches (1 commit per vertical,
 * up to 10 photos per commit), revokes temporary object URLs on success, and returns a map
 * from `staged://...` token -> permanent `/images/<vertical>/<file>.webp` URL.
 */
export async function commitStagedMediaValues(
  values: ReadonlyArray<string | undefined | null>,
  onStatusChange?: (status: string) => void
): Promise<CommitStagedMediaResult> {
  const uniqueTokens = Array.from(
    new Set(
      values.filter(
        (v): v is string => typeof v === 'string' && isStagedMediaToken(v)
      )
    )
  );

  if (uniqueTokens.length === 0) {
    return { urlMap: {}, uploadedCount: 0, commitSha: null };
  }

  const entriesByVertical = new Map<ClientMediaVertical, StagedMediaEntry[]>();
  for (const token of uniqueTokens) {
    const entry = stagedRegistry.get(token);
    if (!entry) {
      throw new Error(
        'One of the staged photos is no longer in memory. Please re-select the photo and click Save again.'
      );
    }
    const existing = entriesByVertical.get(entry.vertical) ?? [];
    existing.push(entry);
    entriesByVertical.set(entry.vertical, existing);
  }

  onStatusChange?.('Uploading & optimizing photos...');

  const urlMap: Record<string, string> = {};
  let uploadedCount = 0;
  let lastCommitSha: string | null = null;
  const committedEntries: StagedMediaEntry[] = [];

  for (const [vertical, verticalEntries] of entriesByVertical.entries()) {
    for (
      let offset = 0;
      offset < verticalEntries.length;
      offset += MAX_FILES_PER_COMMIT_REQUEST
    ) {
      const chunk = verticalEntries.slice(
        offset,
        offset + MAX_FILES_PER_COMMIT_REQUEST
      );
      const formData = new FormData();
      formData.append('vertical', vertical);

      for (const item of chunk) {
        formData.append('clientIds', item.clientId);
        formData.append('files', item.blob, item.fileName);
      }

      const response = await fetch('/api/admin/media/commit', {
        method: 'POST',
        body: formData,
      });

      const payload = (await response.json().catch(() => ({}))) as {
        uploaded?: Array<{ clientId: string; path: string }>;
        commitSha?: string;
        error?: string;
      };

      if (!response.ok || !Array.isArray(payload.uploaded)) {
        throw new Error(
          payload.error ||
            `Photo upload failed (HTTP ${response.status}). Please try again or pick an image from Browse Existing Library.`
        );
      }

      const byClientId = new Map(chunk.map((item) => [item.clientId, item]));
      for (const uploaded of payload.uploaded) {
        const matched = byClientId.get(uploaded.clientId);
        if (matched) {
          urlMap[matched.token] = uploaded.path;
          committedEntries.push(matched);
          uploadedCount += 1;

          sessionUploadedAssets.set(uploaded.path, {
            url: uploaded.path,
            filename: matched.fileName,
            folder: matched.vertical,
            subPath: `${matched.vertical}/${matched.fileName}`,
            sizeBytes: matched.blob.size,
            extension: '.webp',
          });
        }
      }

      if (payload.commitSha) {
        lastCommitSha = payload.commitSha;
      }
    }
  }

  // Revoke object URLs and remove from staged map now that commit succeeded
  for (const entry of committedEntries) {
    removeStagedMediaEntry(entry.token);
  }

  return {
    urlMap,
    uploadedCount,
    commitSha: lastCommitSha,
  };
}

export function resolveStagedUrl(
  value: string,
  urlMap: Readonly<Record<string, string>>
): string {
  return urlMap[value] ?? value;
}
