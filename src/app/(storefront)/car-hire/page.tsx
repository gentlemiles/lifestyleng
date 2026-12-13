import type { Metadata } from 'next';
import type { CarHireServiceType } from '@/types';
import {
  getFleetVehiclesCatalog,
  getStayCarBundleOffer,
  getStorefrontPageConfig,
} from '@/server/queries/catalog';
import {
  CarHireConsole,
  LogisticsShipmentForm,
} from '@/components/divisions/logistics/car-hire-console';
import { CmsCustomSections } from '@/components/layout/cms-custom-sections';
import { ShareButton } from '@/components/shared/share-button';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title:
    'Abuja Car Hire, Airport Transfers & Inter-State Travel | Lifestyle Logistics',
  description:
    'Chauffeur-driven sedans (₦45,000/day), SUVs (₦150,000/day, Airport Pickup ₦70,000, Drop-off ₦60,000), and HiAce vans in Abuja. Distance-quoted interstate travel across 36 states and cargo delivery.',
};

function parseServiceParam(raw?: string): CarHireServiceType | undefined {
  if (
    raw === 'INTRA_CITY_HIRE' ||
    raw === 'AIRPORT_TRANSFER' ||
    raw === 'AIRPORT_PICKUP' ||
    raw === 'AIRPORT_DROPOFF' ||
    raw === 'INTER_STATE_CHARTER'
  ) {
    return raw;
  }
  return undefined;
}

export default async function CarHireAndLogisticsPage({
  searchParams,
}: {
  searchParams: Promise<{
    pickupDate?: string;
    returnDate?: string;
    vehicle?: string;
    service?: string;
    from?: string;
    bundle?: string;
  }>;
}) {
  const [sp, vehicles, pageConfig, bundleOffer] = await Promise.all([
    searchParams,
    getFleetVehiclesCatalog(),
    getStorefrontPageConfig('/car-hire'),
    getStayCarBundleOffer(),
  ]);

  const matchedVehicle = sp.vehicle
    ? vehicles.find(
        (v) => v.id === sp.vehicle || v.slug === sp.vehicle
      )
    : undefined;
  const isStayBundle = sp.bundle === '1' || sp.from === 'stays';

  return (
    <div className="mx-auto max-w-[1200px] space-y-12 px-4 py-8 sm:px-6 sm:py-12">
      <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div className="max-w-3xl space-y-3">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#006A6A]">
            {pageConfig.heroEyebrow}
          </p>
          <h1 className="font-display text-3xl font-bold tracking-tight text-[#1B1B1D] sm:text-5xl">
            {pageConfig.heroHeadline}
          </h1>
          <p className="text-base leading-relaxed text-[#44474E]">
            {pageConfig.heroDescription}
          </p>
        </div>
        <ShareButton
          title="Lifestyle Logistics — Abuja Car Hire & Airport Transfers"
          path="/car-hire"
          summary={pageConfig.heroDescription}
          variant="button"
          size="md"
          tone="solid"
          className="self-start sm:self-auto"
        />
      </section>

      <CmsCustomSections sections={pageConfig.customSections} />

      <section aria-labelledby="car-hire-console">
        <CarHireConsole
          vehicles={vehicles}
          initialVehicleId={matchedVehicle?.id}
          initialServiceType={parseServiceParam(sp.service)}
          initialPickupDate={sp.pickupDate}
          initialReturnDate={sp.returnDate}
          isStayBundle={isStayBundle}
          bundleOffer={bundleOffer}
        />
      </section>

      <section aria-labelledby="cargo-logistics">
        <LogisticsShipmentForm />
      </section>
    </div>
  );
}
