import { NextResponse } from 'next/server';
import { getPublicStayAvailability } from '@/server/services/booking-service';

export const dynamic = 'force-dynamic';

export async function GET(req: Request): Promise<NextResponse> {
  const { searchParams } = new URL(req.url);
  const propertyId = searchParams.get('propertyId')?.trim() || undefined;
  const propertySlug = searchParams.get('slug')?.trim() || undefined;
  const unitId = searchParams.get('unit')?.trim() || undefined;

  const availability = await getPublicStayAvailability({
    propertyId,
    propertySlug,
    unitId,
  });

  if (!availability) {
    return NextResponse.json(
      { error: 'Property not found.' },
      { status: 404, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  return NextResponse.json(availability, {
    status: 200,
    headers: { 'Cache-Control': 'no-store' },
  });
}
