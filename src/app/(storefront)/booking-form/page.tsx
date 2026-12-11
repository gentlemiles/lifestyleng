import type { Metadata } from 'next';
import {
  getFleetVehiclesCatalog,
  getStayCarBundleOffer,
  getStayPropertiesCatalog,
} from '@/server/queries/catalog';
import {
  PropertyMgmtForm,
  StayBookingWidget,
} from '@/components/divisions/homes/stay-booking-widget';
import {
  CarHireConsole,
  LogisticsShipmentForm,
} from '@/components/divisions/logistics/car-hire-console';
import {
  FibrexCoverageCard,
  MtnB2bDistributionForm,
} from '@/components/divisions/mtn/fibrex-coverage-card';
import { ShareButton } from '@/components/shared/share-button';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title:
    'Book a Service — Lifestyle Home, Logistics & Connectivity',
  description:
    'Book our 4-bedroom Kaura bungalow through Lifestyle Home, hire a chauffeur through Lifestyle Logistics, or check MTN FibreX with Lifestyle Connectivity.',
};

export default async function UnifiedBookingFormPage({
  searchParams,
}: {
  searchParams: Promise<{
    service?: string;
    checkIn?: string;
    checkOut?: string;
    pickupDate?: string;
    returnDate?: string;
    bundle?: string;
  }>;
}) {
  const [sp, stayProperties, fleetVehicles, bundleOffer] = await Promise.all([
    searchParams,
    getStayPropertiesCatalog(),
    getFleetVehiclesCatalog(),
    getStayCarBundleOffer(),
  ]);
  const flagshipProperty = stayProperties[0];
  const activeService =
    sp.service === 'car-hire' || sp.service === 'fibrex'
      ? sp.service
      : 'stays';

  return (
    <div className="mx-auto max-w-[1200px] space-y-14 px-4 py-8 sm:px-6 sm:py-12">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div className="max-w-2xl space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#006A6A]">
            Lifestyle Corporate Networks Ltd. • Abuja
          </p>
          <h1 className="font-display text-3xl font-bold tracking-tight text-[#1B1B1D] sm:text-5xl">
            Book a Service
          </h1>
          <p className="text-base text-[#44474E]">
            Reserve our 4-bedroom Kaura bungalow, book a car and driver, or check
            MTN FibreX coverage for your home or office.
          </p>
        </div>
        <ShareButton
          title="Book a Service — LifestyleNG"
          path="/booking-form"
          variant="button"
          size="md"
          tone="solid"
          className="self-start sm:self-auto"
        />
      </div>

      <nav aria-label="Booking service shortcuts" className="flex flex-wrap gap-2">
        <a
          href="#desk-shortlet"
          className={`rounded-full px-5 py-2.5 text-xs font-semibold transition ${
            activeService === 'stays'
              ? 'bg-[#001026] text-white'
              : 'border border-black/[0.1] bg-white text-[#1B1B1D] hover:bg-[#F5F5F7]'
          }`}
        >
          1. Lifestyle Home &amp; Property Management
        </a>
        <a
          href="#desk-carhire"
          className={`rounded-full px-5 py-2.5 text-xs font-semibold transition ${
            activeService === 'car-hire'
              ? 'bg-[#001026] text-white'
              : 'border border-black/[0.1] bg-white text-[#1B1B1D] hover:bg-[#F5F5F7]'
          }`}
        >
          2. Lifestyle Logistics
        </a>
        <a
          href="#desk-mtn"
          className={`rounded-full px-5 py-2.5 text-xs font-semibold transition ${
            activeService === 'fibrex'
              ? 'bg-[#001026] text-white'
              : 'border border-black/[0.1] bg-white text-[#1B1B1D] hover:bg-[#F5F5F7]'
          }`}
        >
          3. Lifestyle Connectivity
        </a>
      </nav>

      <div className="flex flex-col gap-14">
        <section
          id="desk-shortlet"
          className={`scroll-mt-24 space-y-4 ${
            activeService === 'stays' ? 'order-first' : ''
          }`}
        >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-2xl font-bold text-[#1B1B1D]">
            1. Lifestyle Home — Stays &amp; Property Management
          </h2>
          <ShareButton
            title="Book Lifestyle Home — Abuja Short-Let Bungalow"
            path="/booking-form?service=stays#desk-shortlet"
            variant="button"
            size="sm"
            tone="solid"
          />
        </div>
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {flagshipProperty ? (
            <div className="lg:col-span-5">
              <StayBookingWidget
                property={flagshipProperty}
                checkInDate={sp.checkIn}
                checkOutDate={sp.checkOut}
                bundleOffer={bundleOffer}
              />
            </div>
          ) : null}
          <div className="lg:col-span-7">
            <PropertyMgmtForm />
          </div>
        </div>
      </section>

      <section
        id="desk-carhire"
        className={`scroll-mt-24 space-y-4 ${
          activeService === 'car-hire' ? 'order-first' : ''
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-2xl font-bold text-[#1B1B1D]">
            2. Lifestyle Logistics — Car Hire, Airport Transfers &amp; Cargo
          </h2>
          <ShareButton
            title="Book Lifestyle Logistics — Car Hire & Airport Transfer"
            path="/booking-form?service=car-hire#desk-carhire"
            variant="button"
            size="sm"
            tone="solid"
          />
        </div>
        <CarHireConsole
          vehicles={fleetVehicles}
          initialPickupDate={sp.pickupDate ?? sp.checkIn}
          initialReturnDate={sp.returnDate ?? sp.checkOut}
          isStayBundle={sp.bundle === '1'}
          bundleOffer={bundleOffer}
          hideStayCrossLink
        />
        <LogisticsShipmentForm />
      </section>

      <section
        id="desk-mtn"
        className={`scroll-mt-24 space-y-4 ${
          activeService === 'fibrex' ? 'order-first' : ''
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-2xl font-bold text-[#1B1B1D]">
            3. Lifestyle Connectivity — FibreX Coverage &amp; Bulk Hardware
          </h2>
          <ShareButton
            title="Lifestyle Connectivity — MTN FibreX & Bulk Hardware"
            path="/booking-form?service=fibrex#desk-mtn"
            variant="button"
            size="sm"
            tone="solid"
          />
        </div>
        <FibrexCoverageCard />
        <MtnB2bDistributionForm />
      </section>
      </div>
    </div>
  );
}
