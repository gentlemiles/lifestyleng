import { NextResponse } from 'next/server';
import { requireAdmin } from '@/server/auth/guards';
import {
  STANDARD_MEDIA_FOLDERS,
  isS3StorageConfigured,
  listCommittedPublicImages,
  type MediaAssetItem,
} from '@/server/services/media-library';
import {
  isGithubMediaConfigured,
  listGithubPublicImages,
  resolveActiveUploadProvider,
  validateDeletableMediaPath,
} from '@/server/services/github-media';
import { readCmsStoreAsync } from '@/server/services/cms-store';
import { scanCmsMediaUsage } from '@/server/services/media-usage';

export const dynamic = 'force-dynamic';

export interface AdminMediaLibraryAssetResponse extends MediaAssetItem {
  inUse: boolean;
  usedBy: string[];
  canDelete: boolean;
}

export async function GET(): Promise<NextResponse> {
  try {
    await requireAdmin();
  } catch (err) {
    const code = err instanceof Error ? err.message : 'ERR_UNAUTHORIZED';
    const status = code === 'ERR_FORBIDDEN' ? 403 : 401;
    return NextResponse.json(
      { error: 'Admin authentication required.' },
      { status, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const hasS3Config = isS3StorageConfigured();
  const hasGithubMediaConfig = isGithubMediaConfigured();
  const uploadProvider = resolveActiveUploadProvider();

  const [localAssets, cmsStore, githubAssets] = await Promise.all([
    listCommittedPublicImages(),
    readCmsStoreAsync(),
    hasGithubMediaConfig
      ? listGithubPublicImages().catch(() => null)
      : Promise.resolve(null),
  ]);

  // When GitHub live tree succeeds, merge newly committed files and omit deleted ones
  let mergedAssets: MediaAssetItem[];
  if (githubAssets !== null) {
    if (process.env.NODE_ENV === 'production') {
      mergedAssets = githubAssets;
    } else {
      const byUrl = new Map<string, MediaAssetItem>();
      for (const item of localAssets) {
        byUrl.set(item.url, item);
      }
      for (const item of githubAssets) {
        byUrl.set(item.url, item);
      }
      mergedAssets = Array.from(byUrl.values()).sort((a, b) => {
        if (a.folder !== b.folder) {
          return a.folder.localeCompare(b.folder);
        }
        return a.subPath.localeCompare(b.subPath);
      });
    }
  } else {
    mergedAssets = localAssets;
  }

  const usageMap = scanCmsMediaUsage(cmsStore);

  const enrichedAssets: AdminMediaLibraryAssetResponse[] = mergedAssets.map(
    (asset) => {
      const usedBy = usageMap.get(asset.url) ?? [];
      const inUse = usedBy.length > 0;
      const canDelete =
        !inUse && validateDeletableMediaPath(asset.url).valid;
      return {
        ...asset,
        inUse,
        usedBy,
        canDelete,
      };
    }
  );

  return NextResponse.json(
    {
      assets: enrichedAssets,
      hasS3Config,
      hasGithubMediaConfig,
      uploadProvider,
      folders: STANDARD_MEDIA_FOLDERS,
    },
    {
      status: 200,
      headers: { 'Cache-Control': 'no-store' },
    }
  );
}
