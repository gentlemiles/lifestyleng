import { NextResponse } from 'next/server';
import { requireAdmin } from '@/server/auth/guards';
import { readCmsStoreAsync } from '@/server/services/cms-store';
import { findCmsMediaReferences } from '@/server/services/media-usage';
import {
  deleteMediaFileFromGithub,
  getGithubMediaConfig,
  validateDeletableMediaPath,
} from '@/server/services/github-media';

export const dynamic = 'force-dynamic';

export async function POST(request: Request): Promise<NextResponse> {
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

  let body: { path?: unknown };
  try {
    body = (await request.json()) as { path?: unknown };
  } catch {
    return NextResponse.json(
      { error: 'Invalid JSON request body.' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const rawPath = typeof body.path === 'string' ? body.path : '';
  const validated = validateDeletableMediaPath(rawPath);
  if (!validated.valid) {
    return NextResponse.json(
      {
        error:
          'Invalid image path. Only files directly inside /images/{connectivity|products|stays|fleet|pages}/ may be deleted.',
      },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  // Server-side safety guard: block deletion if referenced anywhere in cms_state
  const store = await readCmsStoreAsync();
  const usedBy = findCmsMediaReferences(store, validated.path);
  if (usedBy.length > 0) {
    return NextResponse.json(
      {
        error: 'File is still in use',
        usedBy,
      },
      { status: 409, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const githubConfig = getGithubMediaConfig();
  if (!githubConfig) {
    return NextResponse.json(
      {
        error:
          'Library file deletion requires GITHUB_MEDIA_TOKEN to be configured in Hostinger environment variables.',
      },
      { status: 503, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  try {
    const result = await deleteMediaFileFromGithub({
      path: validated.path,
      config: githubConfig,
    });

    return NextResponse.json(
      {
        deletedPath: result.deletedPath,
        commitSha: result.commitSha,
      },
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    if (err instanceof Error && err.name === 'ERR_MEDIA_NOT_FOUND') {
      return NextResponse.json(
        { error: err.message },
        { status: 404, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const message =
      err instanceof Error
        ? err.message
        : 'Unable to delete file from library right now.';
    return NextResponse.json(
      { error: message },
      { status: 502, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
