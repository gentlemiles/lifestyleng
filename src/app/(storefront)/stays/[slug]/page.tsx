import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import { MapPin } from 'lucide-react';
import {
  getFleetVehiclesCatalog,
  getStayCarBundleOffer,
  getStayPropertyBySlug,
} from '@/server/queries/catalog';
import { formatKoboToNaira } from '@/lib/money';
import { buildEntityMetadata } from '@/lib/seo-metadata';
import { getStayPropertyPath } from '@/lib/share-url';
import { ApartmentDetailSection } from '@/components/divisions/homes/apartment-detail-section';
import { ShareButton } from '@/components/shared/share-button';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const property = await getStayPropertyBySlug(slug);

  if (!property) {
    return buildEntityMetadata({
      title: 'Apartment Not Found — Lifestyle Home',
      description:
        'Explore furnished short-let apartments and rooms in Abuja with Lifestyle Home.',
      canonicalPath: '/stays',
    });
  }

  const nightly = formatKoboToNaira(property.nightlyRateKobo);

  return buildEntityMetadata({
    title: `${property.title} — ${nightly}/night`,
    description: `${nightly}/night • ${property.bedrooms} bedrooms (max ${property.maxGuests} guests) at ${property.address}. Book per room or the whole apartment.`,
    canonicalPath: getStayPropertyPath(property.slug),
    imageUrl: property.images[0],
    imageAlt: property.title,
    imageWidth: 1600,
    imageHeight: 1067,
  });
}

export default async function StayPropertyDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ checkIn?: string; checkOut?: string }>;
}) {
  const [{ slug }, sp, fleetVehicles, bundleOffer] = await Promise.all([
    params,
    searchParams,
    getFleetVehiclesCatalog(),
    getStayCarBundleOffer(),
  ]);
  const property = await getStayPropertyBySlug(slug);

  if (!property) {
    notFound();
  }

  const nightlyLabel = `${formatKoboToNaira(property.nightlyRateKobo)}/night`;

  return (
    <div className="mx-auto max-w-[1200px] space-y-8 px-4 py-8 sm:px-6 sm:py-10">
      <nav aria-label="Breadcrumb" className="text-xs text-[#6E6E73]">
        <Link href="/stays" className="hover:text-[#1D1D1F]">
          ← Back to Short-Let Apartments
        </Link>
      </nav>

      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
        <div className="space-y-2">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-[#006A6A]">
            <MapPin className="h-3.5 w-3.5 shrink-0" />
            <span>{property.address}</span>
          </p>
          <h1 className="font-display text-3xl font-bold tracking-tight text-[#1B1B1D] sm:text-4xl">
            {property.title}
          </h1>
          <p className="text-xs text-[#6E6E73]">{property.subtitle}</p>
        </div>

        <ShareButton
          title={property.title}
          path={getStayPropertyPath(property.slug)}
          priceLabel={nightlyLabel}
          variant="button"
          size="md"
          tone="solid"
          className="self-start"
        />
      </div>

      <ApartmentDetailSection
        property={property}
        fleetVehicles={fleetVehicles}
        bundleOffer={bundleOffer}
        initialCheckIn={sp.checkIn}
        initialCheckOut={sp.checkOut}
      />
    </div>
  );
}
