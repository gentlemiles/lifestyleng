import { NextResponse } from 'next/server';
import { readCmsStoreCachedWithMetaAsync } from '@/server/services/cms-store';

export const revalidate = 120;

export async function GET(): Promise<NextResponse> {
  const { state, cacheHit, dbReadCount } =
    await readCmsStoreCachedWithMetaAsync();

  const publicCatalog = {
    seedVersion: state.seedVersion,
    products: state.products,
    categories: state.categories,
    stayCategories: state.stayCategories,
    stayProperties: state.stayProperties,
    fleetVehicles: state.fleetVehicles,
    pages: state.pages,
    connectivityFibreX: state.connectivityFibreX,
    stayCarBundle: state.stayCarBundle,
  };

  const headers: Record<string, string> = {
    'Cache-Control': 'public, max-age=60, s-maxage=120, stale-while-revalidate=300',
  };

  if (process.env.CI_PERF_AUDIT === '1') {
    headers['X-Cms-Cache'] = cacheHit ? 'HIT' : 'MISS';
    headers['X-Cms-Db-Queries'] = String(dbReadCount);
  }

  return NextResponse.json(publicCatalog, { status: 200, headers });
}
