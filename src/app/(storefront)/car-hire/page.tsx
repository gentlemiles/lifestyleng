import type { Metadata } from 'next';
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

export const revalidate = 120;

export const metadata: Metadata = {
  title:
    'Abuja Car Hire, Airport Transfers & Inter-State Travel | Lifestyle Logistics',
  description:
    'Chauffeur-driven sedans (₦45,000/day), SUVs (₦150,000/day, Airport Pickup ₦70,000, Drop-off ₦60,000), and HiAce vans in Abuja. Distance-quoted interstate travel across 36 states and cargo delivery.',
};

export default async function CarHireAndLogisticsPage() {
  const [vehicles, pageConfig, bundleOffer] = await Promise.all([
    getFleetVehiclesCatalog(),
    getStorefrontPageConfig('/car-hire'),
    getStayCarBundleOffer(),
  ]);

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
        <CarHireConsole vehicles={vehicles} bundleOffer={bundleOffer} />
      </section>

      <section aria-labelledby="cargo-logistics">
        <LogisticsShipmentForm />
      </section>
    </div>
  );
}
