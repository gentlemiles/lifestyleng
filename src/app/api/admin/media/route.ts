import { NextResponse } from 'next/server';
import { requireAdmin } from '@/server/auth/guards';
import {
  STANDARD_MEDIA_FOLDERS,
  isS3StorageConfigured,
  listCommittedPublicImages,
} from '@/server/services/media-library';
import {
  isGithubMediaConfigured,
  resolveActiveUploadProvider,
} from '@/server/services/github-media';

export const dynamic = 'force-dynamic';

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

  const assets = await listCommittedPublicImages();
  const hasS3Config = isS3StorageConfigured();
  const hasGithubMediaConfig = isGithubMediaConfigured();
  const uploadProvider = resolveActiveUploadProvider();

  return NextResponse.json(
    {
      assets,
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
