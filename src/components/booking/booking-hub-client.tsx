'use client';

import { useEffect, useState } from 'react';
import type {
  FleetVehicleView,
  StayCarBundleOfferConfig,
  StayPropertyView,
} from '@/types';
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

type ActiveBookingService = 'stays' | 'car-hire' | 'fibrex';

export function BookingHubClient({
  flagshipProperty,
  fleetVehicles,
  bundleOffer,
}: {
  flagshipProperty: StayPropertyView | undefined;
  fleetVehicles: ReadonlyArray<FleetVehicleView>;
  bundleOffer: StayCarBundleOfferConfig;
}) {
  const [activeService, setActiveService] =
    useState<ActiveBookingService>('stays');
  const [checkIn, setCheckIn] = useState<string | undefined>(undefined);
  const [checkOut, setCheckOut] = useState<string | undefined>(undefined);

  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const svc = sp.get('service');
    if (svc === 'car-hire' || svc === 'fibrex' || svc === 'stays') {
      setActiveService(svc);
    }
    const qIn = sp.get('checkIn')?.trim();
    const qOut = sp.get('checkOut')?.trim();
    if (qIn) setCheckIn(qIn);
    if (qOut) setCheckOut(qOut);
  }, []);

  return (
    <>
      <nav aria-label="Booking service shortcuts" className="flex flex-wrap gap-2">
        <a
          href="#desk-shortlet"
          onClick={() => setActiveService('stays')}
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
          onClick={() => setActiveService('car-hire')}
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
          onClick={() => setActiveService('fibrex')}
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
                  checkInDate={checkIn}
                  checkOutDate={checkOut}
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
    </>
  );
}
