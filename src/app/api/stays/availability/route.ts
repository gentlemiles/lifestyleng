import { NextResponse } from 'next/server';
import { getPublicStayAvailabilityWithMeta } from '@/server/services/booking-service';

export const dynamic = 'force-dynamic';

export async function GET(req: Request): Promise<NextResponse> {
  const { searchParams } = new URL(req.url);
  const propertyId = searchParams.get('propertyId')?.trim() || undefined;
  const propertySlug = searchParams.get('slug')?.trim() || undefined;
  const unitId = searchParams.get('unit')?.trim() || undefined;

  const result = await getPublicStayAvailabilityWithMeta({
    propertyId,
    propertySlug,
    unitId,
  });

  if (!result) {
    return NextResponse.json(
      { error: 'Property not found.' },
      { status: 404, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const headers: Record<string, string> = {
    'Cache-Control': 'no-store',
  };

  if (process.env.CI_PERF_AUDIT === '1') {
    headers['X-Cms-Cache'] = result.cacheHit ? 'HIT' : 'MISS';
    headers['X-Cms-Db-Queries'] = String(result.dbReadCount);
  }

  return NextResponse.json(result.availability, { status: 200, headers });
}
