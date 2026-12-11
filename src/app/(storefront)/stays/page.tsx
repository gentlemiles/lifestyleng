import type { Metadata } from 'next';
import { BedDouble, MapPin, Users } from 'lucide-react';
import {
  getFleetVehiclesCatalog,
  getStayCarBundleOffer,
  getStayCategoriesCatalog,
  getStayPropertiesCatalog,
  getStorefrontPageConfig,
} from '@/server/queries/catalog';
import { PropertyMgmtForm } from '@/components/divisions/homes/stay-booking-widget';
import { ApartmentDetailSection } from '@/components/divisions/homes/apartment-detail-section';
import { StaysCatalogGrid } from '@/components/divisions/homes/stays-catalog-grid';
import { CmsCustomSections } from '@/components/layout/cms-custom-sections';
import { ShareButton } from '@/components/shared/share-button';
import { formatKoboToNaira } from '@/lib/money';
import { getStayPropertyPath } from '@/lib/share-url';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Lifestyle Home — 4-Bedroom Bungalow & Furnished Stays in Kaura, Abuja',
  description:
    'Book our 4-Bedroom Bungalow at House 43, 1st Crescent, Off Drive 2, Prince & Princess Estate, First gate, opposite Kaura Market, Kaura District, Abuja — rent individual rooms from ₦60,000/night or the whole bungalow at ₦240,000/night.',
};

export default async function StaysHubPage({
  searchParams,
}: {
  searchParams: Promise<{ checkIn?: string; checkOut?: string }>;
}) {
  const [
    sp,
    properties,
    stayCategories,
    pageConfig,
    fleetVehicles,
    bundleOffer,
  ] = await Promise.all([
    searchParams,
    getStayPropertiesCatalog(),
    getStayCategoriesCatalog(),
    getStorefrontPageConfig('/stays'),
    getFleetVehiclesCatalog(),
    getStayCarBundleOffer(),
  ]);
  const flagship = properties.find((p) => p.isFlagship) ?? properties[0];

  return (
    <div className="mx-auto max-w-[1200px] space-y-12 px-4 py-8 sm:px-6 sm:py-10">
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div className="space-y-2.5">
          {flagship ? (
            <p className="flex items-center gap-1.5 text-xs font-semibold text-[#006A6A]">
              <MapPin className="h-3.5 w-3.5 shrink-0" />
              <span>{flagship.address}</span>
            </p>
          ) : (
            <p className="text-xs font-semibold text-[#006A6A]">
              {pageConfig.heroEyebrow}
            </p>
          )}

          <h1 className="font-display text-3xl font-bold tracking-tight text-[#1B1B1D] sm:text-5xl">
            {flagship ? flagship.title : pageConfig.heroHeadline}
          </h1>

          {flagship && (
            <div className="flex flex-wrap items-center gap-2.5 pt-1 text-xs text-[#44474E]">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.06] bg-white px-3 py-1 font-medium text-[#1B1B1D]">
                <BedDouble className="h-3.5 w-3.5 text-[#006A6A]" />
                {flagship.bedrooms} rooms all en-suite
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.06] bg-white px-3 py-1 font-medium text-[#1B1B1D]">
                2 Queen-size beds • 4 single beds
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.06] bg-white px-3 py-1 font-medium text-[#1B1B1D]">
                <Users className="h-3.5 w-3.5 text-[#006A6A]" />
                Max {flagship.maxGuests} persons
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.06] bg-white px-3 py-1 font-medium text-[#1B1B1D]">
                {flagship.livingRoomSizeSqm} sqm living room •{' '}
                {flagship.defaultEnsuiteSizeSqm} sqm ensuites
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.06] bg-white px-3 py-1 font-medium text-[#1B1B1D]">
                No pets allowed
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#001026] px-3 py-1 font-semibold text-white">
                Rent per room or whole bungalow
              </span>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start lg:self-auto">
          <ShareButton
            title={flagship ? flagship.title : pageConfig.heroHeadline}
            path={flagship ? getStayPropertyPath(flagship.slug) : '/stays'}
            priceLabel={
              flagship
                ? `${formatKoboToNaira(flagship.nightlyRateKobo)}/night`
                : undefined
            }
            variant="button"
            size="md"
            tone="solid"
          />
          <a
            href="#property-management"
            className="rounded-full border border-black/[0.1] bg-white px-4 py-2 text-xs font-semibold text-[#1B1B1D] hover:bg-[#F5F5F7]"
          >
            List Your Property for Management →
          </a>
        </div>
      </div>

      <CmsCustomSections sections={pageConfig.customSections} />

      {flagship ? (
        <ApartmentDetailSection
          property={flagship}
          fleetVehicles={fleetVehicles}
          bundleOffer={bundleOffer}
          initialCheckIn={sp.checkIn}
          initialCheckOut={sp.checkOut}
        />
      ) : null}

      <StaysCatalogGrid properties={properties} categories={stayCategories} />

      <section id="property-management">
        <PropertyMgmtForm />
      </section>
    </div>
  );
}
