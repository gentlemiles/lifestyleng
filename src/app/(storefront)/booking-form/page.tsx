import type { Metadata } from 'next';
import {
  getFleetVehiclesCatalog,
  getStayCarBundleOffer,
  getStayPropertiesCatalog,
} from '@/server/queries/catalog';
import { BookingHubClient } from '@/components/booking/booking-hub-client';
import { ShareButton } from '@/components/shared/share-button';

export const revalidate = 120;

export const metadata: Metadata = {
  title: 'Book a Service — Lifestyle Home, Logistics & Connectivity',
  description:
    'Book our 4-bedroom Kaura bungalow through Lifestyle Home, hire a chauffeur through Lifestyle Logistics, or check MTN FibreX with Lifestyle Connectivity.',
};

export default async function UnifiedBookingFormPage() {
  const [stayProperties, fleetVehicles, bundleOffer] = await Promise.all([
    getStayPropertiesCatalog(),
    getFleetVehiclesCatalog(),
    getStayCarBundleOffer(),
  ]);
  const flagshipProperty = stayProperties[0];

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

      <BookingHubClient
        flagshipProperty={flagshipProperty}
        fleetVehicles={fleetVehicles}
        bundleOffer={bundleOffer}
      />
    </div>
  );
}
