import { NextResponse } from 'next/server';
import {
  fetchRawMediaFromGithub,
  validateProxyMediaPath,
} from '@/server/services/github-media';

export const dynamic = 'force-dynamic';

export async function GET(
  _request: Request,
  context: { params: Promise<{ path: string[] }> }
): Promise<NextResponse> {
  const { path: segments } = await context.params;
  const validated = validateProxyMediaPath(segments);

  if (!validated.valid) {
    return NextResponse.json(
      { error: 'Image not found.' },
      { status: 404, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  try {
    const result = await fetchRawMediaFromGithub({
      repoPath: validated.repoPath,
    });

    if (!result.ok) {
      return NextResponse.json(
        { error: 'Image not found.' },
        {
          status: result.status === 404 ? 404 : 502,
          headers: { 'Cache-Control': 'no-store' },
        }
      );
    }

    return new NextResponse(result.bytes, {
      status: 200,
      headers: {
        'Content-Type': validated.contentType,
        'Cache-Control': 'public, max-age=300, s-maxage=300',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch {
    return NextResponse.json(
      { error: 'Unable to retrieve image.' },
      { status: 404, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
