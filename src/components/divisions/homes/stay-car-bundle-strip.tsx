'use client';

import Link from 'next/link';
import {
  Car,
  ChevronRight,
  PlaneLanding,
  PlaneTakeoff,
  Route,
  Sparkles,
} from 'lucide-react';
import type { FleetVehicleView, StayCarBundleOfferConfig } from '@/types';
import { formatKoboToNaira } from '@/lib/money';
import {
  getVehicleAirportDropoffKobo,
  getVehicleAirportPickupKobo,
} from '@/lib/car-hire-pricing';
import {
  calculateCarBundleEstimate,
  isIsoDateString,
} from '@/lib/stay-availability';

export type StayCarDrawerMode =
  | 'AIRPORT_PICKUP'
  | 'AIRPORT_DROPOFF'
  | 'INTRA_CITY_HIRE'
  | 'INTER_STATE_CHARTER';

interface StayCarBundleStripProps {
  bundleOffer: StayCarBundleOfferConfig;
  vehicles: ReadonlyArray<FleetVehicleView>;
  checkInDate: string;
  checkOutDate: string;
  onOpenDrawer: (mode: StayCarDrawerMode) => void;
}

export function StayCarBundleStrip({
  bundleOffer,
  vehicles,
  checkInDate,
  checkOutDate,
  onOpenDrawer,
}: StayCarBundleStripProps) {
  const suvSample =
    vehicles.find((v) => v.category === 'LUXURY_SUV') ?? vehicles[0];
  const suvPickupKobo = suvSample
    ? getVehicleAirportPickupKobo(suvSample)
    : 7000000;
  const suvDropoffKobo = suvSample
    ? getVehicleAirportDropoffKobo(suvSample)
    : 6000000;
  const suvFullDayKobo = suvSample ? suvSample.dailyIntraCityRateKobo : 15000000;

  const badgeEstimate = calculateCarBundleEstimate({
    baseTotalKobo: suvFullDayKobo,
    bundle: bundleOffer,
  });

  const fullFleetParams = new URLSearchParams({
    from: 'stays',
    ...(bundleOffer.enabled ? { bundle: '1' } : {}),
    ...(isIsoDateString(checkInDate) ? { pickupDate: checkInDate } : {}),
    ...(isIsoDateString(checkOutDate) ? { returnDate: checkOutDate } : {}),
  });

  return (
    <section
      id="location-car-hire"
      className="scroll-mt-24 rounded-2xl border border-black/[0.08] bg-white p-6 space-y-4"
    >
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-display text-xl font-bold text-[#1B1B1D]">
            {bundleOffer.headline || 'Need a car for your stay?'}
          </h2>
          {bundleOffer.enabled ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#ECFDF5] px-2.5 py-0.5 text-[11px] font-bold text-[#047857]">
              <Sparkles className="h-3 w-3" />
              {badgeEstimate.badgeText}
            </span>
          ) : null}
        </div>
        <p className="text-xs leading-relaxed text-[#44474E]">
          {bundleOffer.subtext}
        </p>
      </div>

      <div className="divide-y divide-black/[0.06] overflow-hidden rounded-xl border border-black/[0.08]">
        <button
          type="button"
          onClick={() => onOpenDrawer('AIRPORT_PICKUP')}
          className="group flex w-full items-center justify-between gap-3 bg-white px-4 py-3.5 text-left transition hover:bg-[#FAFAFC]"
        >
          <span className="flex items-center gap-3.5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F5F5F7] text-[#001026]">
              <PlaneLanding className="h-4.5 w-4.5" />
            </span>
            <span>
              <span className="block font-display text-sm font-bold text-[#1B1B1D]">
                Abuja Airport Pickup (ABV)
              </span>
              <span className="mt-0.5 block text-xs text-[#44474E]">
                SUV{' '}
                <strong className="text-[#1B1B1D] tabular-nums">
                  {formatKoboToNaira(suvPickupKobo)}
                </strong>{' '}
                • Flight-tracked pickup straight to Prince &amp; Princess Estate
              </span>
            </span>
          </span>
          <ChevronRight className="h-4 w-4 shrink-0 text-[#74777F] transition-transform group-hover:translate-x-0.5 group-hover:text-[#1B1B1D]" />
        </button>

        <button
          type="button"
          onClick={() => onOpenDrawer('AIRPORT_DROPOFF')}
          className="group flex w-full items-center justify-between gap-3 bg-white px-4 py-3.5 text-left transition hover:bg-[#FAFAFC]"
        >
          <span className="flex items-center gap-3.5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F5F5F7] text-[#001026]">
              <PlaneTakeoff className="h-4.5 w-4.5" />
            </span>
            <span>
              <span className="block font-display text-sm font-bold text-[#1B1B1D]">
                Abuja Airport Drop-off (ABV)
              </span>
              <span className="mt-0.5 block text-xs text-[#44474E]">
                SUV{' '}
                <strong className="text-[#1B1B1D] tabular-nums">
                  {formatKoboToNaira(suvDropoffKobo)}
                </strong>{' '}
                • Punctual departure transfer from Kaura to ABV terminal
              </span>
            </span>
          </span>
          <ChevronRight className="h-4 w-4 shrink-0 text-[#74777F] transition-transform group-hover:translate-x-0.5 group-hover:text-[#1B1B1D]" />
        </button>

        <button
          type="button"
          onClick={() => onOpenDrawer('INTRA_CITY_HIRE')}
          className="group flex w-full items-center justify-between gap-3 bg-white px-4 py-3.5 text-left transition hover:bg-[#FAFAFC]"
        >
          <span className="flex items-center gap-3.5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F5F5F7] text-[#001026]">
              <Car className="h-4.5 w-4.5" />
            </span>
            <span>
              <span className="block font-display text-sm font-bold text-[#1B1B1D]">
                Full-Day Chauffeur Service
              </span>
              <span className="mt-0.5 block text-xs text-[#44474E]">
                SUV{' '}
                <strong className="text-[#1B1B1D] tabular-nums">
                  {formatKoboToNaira(suvFullDayKobo)}/day
                </strong>{' '}
                • Executive sedans, SUVs &amp; passenger vans with driver
              </span>
            </span>
          </span>
          <ChevronRight className="h-4 w-4 shrink-0 text-[#74777F] transition-transform group-hover:translate-x-0.5 group-hover:text-[#1B1B1D]" />
        </button>

        <button
          type="button"
          onClick={() => onOpenDrawer('INTER_STATE_CHARTER')}
          className="group flex w-full items-center justify-between gap-3 bg-white px-4 py-3.5 text-left transition hover:bg-[#FAFAFC]"
        >
          <span className="flex items-center gap-3.5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F5F5F7] text-[#001026]">
              <Route className="h-4.5 w-4.5" />
            </span>
            <span>
              <span className="block font-display text-sm font-bold text-[#1B1B1D]">
                Interstate Transfer
              </span>
              <span className="mt-0.5 block text-xs text-[#44474E]">
                <strong className="text-[#006A6A]">
                  Price varies by distance
                </strong>{' '}
                • Request a custom route quote from Abuja to any state
              </span>
            </span>
          </span>
          <ChevronRight className="h-4 w-4 shrink-0 text-[#74777F] transition-transform group-hover:translate-x-0.5 group-hover:text-[#1B1B1D]" />
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#6E6E73]">
        <span>
          Your selected stay dates ({checkInDate} → {checkOutDate}) transfer
          automatically.
        </span>
        <Link
          href={`/car-hire?${fullFleetParams.toString()}`}
          className="font-semibold text-[#006A6A] hover:underline"
        >
          View full fleet on /car-hire →
        </Link>
      </div>
    </section>
  );
}
