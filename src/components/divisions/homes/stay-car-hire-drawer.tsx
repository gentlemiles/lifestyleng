'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Car,
  CheckCircle2,
  MessageCircle,
  PlaneLanding,
  PlaneTakeoff,
  Route,
  Sparkles,
  X,
} from 'lucide-react';
import type {
  FleetVehicleView,
  StayCarBundleOfferConfig,
} from '@/types';
import { formatKoboToNaira } from '@/lib/money';
import {
  calculateCarHireQuote,
  formatInterstateRateLabel,
  getVehicleAirportDropoffKobo,
  getVehicleAirportPickupKobo,
  isAirportService,
  isInterstateDistanceQuote,
} from '@/lib/car-hire-pricing';
import { diffDaysIso, isIsoDateString } from '@/lib/stay-availability';
import { submitCarHireBookingAction } from '@/server/actions';
import type { StayCarDrawerMode } from './stay-car-bundle-strip';

interface StayCarHireDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  initialServiceType: StayCarDrawerMode;
  vehicles: ReadonlyArray<FleetVehicleView>;
  bundleOffer: StayCarBundleOfferConfig;
  propertyAddress: string;
  checkInDate: string;
  checkOutDate: string;
}

export function StayCarHireDrawer({
  isOpen,
  onClose,
  initialServiceType,
  vehicles,
  bundleOffer,
  propertyAddress,
  checkInDate,
  checkOutDate,
}: StayCarHireDrawerProps) {
  const defaultDays =
    isIsoDateString(checkInDate) && isIsoDateString(checkOutDate)
      ? Math.max(1, Math.min(30, diffDaysIso(checkInDate, checkOutDate)))
      : 2;

  const defaultSuv =
    vehicles.find((v) => v.category === 'LUXURY_SUV') ?? vehicles[0];

  const [serviceType, setServiceType] =
    useState<StayCarDrawerMode>(initialServiceType);
  const [selectedVehicleId, setSelectedVehicleId] = useState(
    defaultSuv?.id ?? ''
  );
  const [daysCount, setDaysCount] = useState(defaultDays);
  const [pickupDateTime, setPickupDateTime] = useState(
    isIsoDateString(checkInDate) ? `${checkInDate}T12:00` : ''
  );
  const [pickupLocation, setPickupLocation] = useState(
    initialServiceType === 'AIRPORT_PICKUP'
      ? 'Nnamdi Azikiwe International Airport (ABV), Abuja'
      : propertyAddress
  );
  const [destinationLocation, setDestinationLocation] = useState(
    initialServiceType === 'AIRPORT_PICKUP'
      ? propertyAddress
      : initialServiceType === 'AIRPORT_DROPOFF'
        ? 'Nnamdi Azikiwe International Airport (ABV), Abuja'
        : 'Central Business District / Wuse II, Abuja'
  );
  const [interstateRoute, setInterstateRoute] = useState('');
  const [flightNumber, setFlightNumber] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<{
    bookingReference: string;
    whatsappBookUrl: string;
    displayTotal: string;
    pricingMode: 'DISTANCE_QUOTE' | 'FIXED';
    bundleDiscountLabel: string | null;
  } | null>(null);

  function applyModeDefaults(mode: StayCarDrawerMode) {
    setServiceType(mode);
    if (mode === 'AIRPORT_PICKUP') {
      if (isIsoDateString(checkInDate)) setPickupDateTime(`${checkInDate}T12:00`);
      setPickupLocation('Nnamdi Azikiwe International Airport (ABV), Abuja');
      setDestinationLocation(propertyAddress);
    } else if (mode === 'AIRPORT_DROPOFF') {
      const dropDate = isIsoDateString(checkOutDate) ? checkOutDate : checkInDate;
      if (isIsoDateString(dropDate)) setPickupDateTime(`${dropDate}T09:30`);
      setPickupLocation(propertyAddress);
      setDestinationLocation('Nnamdi Azikiwe International Airport (ABV), Abuja');
    } else if (mode === 'INTER_STATE_CHARTER') {
      if (isIsoDateString(checkInDate)) setPickupDateTime(`${checkInDate}T08:00`);
      setPickupLocation(propertyAddress);
      setDestinationLocation(interstateRoute || '');
    } else {
      if (isIsoDateString(checkInDate)) setPickupDateTime(`${checkInDate}T14:00`);
      setPickupLocation(propertyAddress);
      setDestinationLocation('Central Business District / Wuse II, Abuja');
    }
  }

  useEffect(() => {
    if (!isOpen) return;
    setDaysCount(defaultDays);
    applyModeDefaults(initialServiceType);
    setErrorMsg(null);
    setResult(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, initialServiceType, checkInDate, checkOutDate, defaultDays, propertyAddress]);

  useEffect(() => {
    if (!isOpen) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const selectedVehicle =
    vehicles.find((v) => v.id === selectedVehicleId) ?? defaultSuv;

  const quote = selectedVehicle
    ? calculateCarHireQuote({
        vehicle: selectedVehicle,
        serviceType,
        durationMode: isAirportService(serviceType) ? 'FIXED_TRANSFER' : 'DAILY',
        hoursOrDays: isAirportService(serviceType) ? 1 : Math.max(1, daysCount),
        isStayBundle: true,
        bundleOffer,
      })
    : null;

  const isDistanceQuote = quote?.pricingMode === 'DISTANCE_QUOTE';

  const fullCarHireParams = new URLSearchParams({
    from: 'stays',
    ...(bundleOffer.enabled ? { bundle: '1' } : {}),
    ...(isIsoDateString(checkInDate) ? { pickupDate: checkInDate } : {}),
    ...(isIsoDateString(checkOutDate) ? { returnDate: checkOutDate } : {}),
    ...(selectedVehicle ? { vehicle: selectedVehicle.slug } : {}),
    service: serviceType,
  });

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setResult(null);

    if (!selectedVehicle) {
      setErrorMsg('Please select a vehicle.');
      return;
    }

    const parsedDate = pickupDateTime ? new Date(pickupDateTime) : null;
    if (!parsedDate || Number.isNaN(parsedDate.getTime())) {
      setErrorMsg('Please select a valid pickup date and time.');
      return;
    }

    if (
      serviceType === 'INTER_STATE_CHARTER' &&
      interstateRoute.trim().length < 3
    ) {
      setErrorMsg(
        'Enter your interstate destination or route (e.g., Abuja to Jos or Lagos).'
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const resolvedDest =
        serviceType === 'INTER_STATE_CHARTER'
          ? interstateRoute.trim()
          : destinationLocation;
      const res = await submitCarHireBookingAction({
        vehicleId: selectedVehicle.id,
        customerName,
        customerPhone,
        serviceType,
        durationMode: isAirportService(serviceType)
          ? 'FIXED_TRANSFER'
          : 'DAILY',
        hoursOrDays: isAirportService(serviceType)
          ? 1
          : Math.max(1, daysCount),
        pickupLocation,
        destinationLocation: resolvedDest,
        destinationState:
          serviceType === 'INTER_STATE_CHARTER'
            ? interstateRoute.trim()
            : 'FCT - Abuja',
        interstateRoute:
          serviceType === 'INTER_STATE_CHARTER'
            ? interstateRoute.trim()
            : undefined,
        pickupTimestamp: parsedDate.toISOString(),
        returnDate: isIsoDateString(checkOutDate) ? checkOutDate : undefined,
        flightNumber: isAirportService(serviceType)
          ? flightNumber.trim() || undefined
          : undefined,
        isStayBundle: true,
        linkedStayCheckIn: isIsoDateString(checkInDate)
          ? checkInDate
          : undefined,
        linkedStayCheckOut: isIsoDateString(checkOutDate)
          ? checkOutDate
          : undefined,
      });

      if (res.error) {
        setErrorMsg(res.error.message);
        return;
      }

      setResult({
        bookingReference: res.data.bookingReference,
        whatsappBookUrl: res.data.whatsappBookUrl,
        displayTotal: res.data.displayTotal,
        pricingMode: res.data.pricingMode,
        bundleDiscountLabel: res.data.bundleDiscountLabel,
      });
    } catch {
      setErrorMsg('Unable to submit car hire request right now.');
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="stay-car-drawer-title"
      onClick={onClose}
      className="fixed inset-0 z-[75] flex items-end justify-center bg-black/55 p-0 backdrop-blur-xs sm:items-center sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-h-[92dvh] w-full max-w-xl overflow-y-auto rounded-t-[24px] border border-black/[0.08] bg-white p-5 shadow-2xl sm:rounded-[24px] sm:p-6 space-y-4"
      >
        <div className="flex items-start justify-between gap-3 border-b border-black/[0.06] pb-3.5">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2
                id="stay-car-drawer-title"
                className="font-display text-lg font-bold text-[#1B1B1D]"
              >
                Add Car Hire to Your Stay
              </h2>
              {bundleOffer.enabled ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#ECFDF5] px-2.5 py-0.5 text-[11px] font-bold text-[#047857]">
                  <Sparkles className="h-3 w-3" />
                  {bundleOffer.badgeLabel}
                </span>
              ) : null}
            </div>
            <p className="mt-0.5 text-xs text-[#6E6E73]">
              Stay dates carried over:{' '}
              <strong className="text-[#1B1B1D] tabular-nums">
                {checkInDate} → {checkOutDate}
              </strong>
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close car hire drawer"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#F5F5F7] text-[#1B1B1D] hover:bg-[#EAE7EA]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-[#F5F5F7] p-1 sm:grid-cols-4">
          {(
            [
              ['AIRPORT_PICKUP', 'Airport Pickup', PlaneLanding],
              ['AIRPORT_DROPOFF', 'Airport Drop-off', PlaneTakeoff],
              ['INTRA_CITY_HIRE', 'Full-Day', Car],
              ['INTER_STATE_CHARTER', 'Interstate', Route],
            ] as const
          ).map(([modeId, label, Icon]) => (
            <button
              key={modeId}
              type="button"
              onClick={() => applyModeDefaults(modeId)}
              className={`inline-flex items-center justify-center gap-1 rounded-xl py-2 text-[11px] font-semibold transition ${
                serviceType === modeId
                  ? 'bg-white text-[#1B1B1D] shadow-xs'
                  : 'text-[#6E6E73]'
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        {result ? (
          <div className="rounded-2xl border border-emerald-200 bg-[#ECFDF5] p-4 space-y-3 text-xs">
            <p className="flex items-center gap-2 font-bold text-[#047857]">
              <CheckCircle2 className="h-4 w-4" />
              {result.pricingMode === 'DISTANCE_QUOTE'
                ? `Interstate Quote Requested — Ref ${result.bookingReference}`
                : `Car Hire Bundle Logged — Ref ${result.bookingReference}`}
            </p>
            <p className="text-[#1B1B1D]">
              Our Lifestyle Logistics dispatch desk has received your{' '}
              <strong>Stay Bundle</strong> request (
              <strong className="tabular-nums">{result.displayTotal}</strong>
              {result.bundleDiscountLabel
                ? ` • ${result.bundleDiscountLabel}`
                : ''}
              ).
            </p>
            <div className="flex flex-wrap gap-2">
              <a
                href={result.whatsappBookUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full bg-[#10B981] px-4 py-2 font-semibold text-white hover:bg-[#059669]"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                {result.pricingMode === 'DISTANCE_QUOTE'
                  ? 'Get Route Quote on WhatsApp'
                  : 'Confirm Bundle on WhatsApp'}
              </a>
              <button
                type="button"
                onClick={onClose}
                className="rounded-full border border-black/[0.1] bg-white px-4 py-2 font-semibold text-[#1B1B1D]"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3 text-xs">
            <div className="space-y-1.5">
              <span className="block font-semibold text-[#1B1B1D]">
                Select Fleet Vehicle
              </span>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {vehicles.map((v) => {
                  const selected = v.id === selectedVehicle?.id;
                  const displayRate =
                    serviceType === 'AIRPORT_PICKUP'
                      ? `${formatKoboToNaira(getVehicleAirportPickupKobo(v))} pickup`
                      : serviceType === 'AIRPORT_DROPOFF'
                        ? `${formatKoboToNaira(getVehicleAirportDropoffKobo(v))} drop-off`
                        : serviceType === 'INTER_STATE_CHARTER'
                          ? isInterstateDistanceQuote(v)
                            ? 'Price varies by distance'
                            : formatInterstateRateLabel(v)
                          : `${formatKoboToNaira(v.dailyIntraCityRateKobo)}/day`;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => setSelectedVehicleId(v.id)}
                      className={`flex items-center gap-2.5 rounded-xl border p-2.5 text-left transition ${
                        selected
                          ? 'border-[#001026] bg-[#FAFAFC] ring-1 ring-[#001026]'
                          : 'border-black/[0.08] bg-white hover:border-black/25'
                      }`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={v.imageUrl}
                        alt={v.name}
                        className="h-11 w-14 shrink-0 rounded-lg object-cover bg-[#F5F5F7]"
                      />
                      <span className="min-w-0">
                        <span className="block truncate font-semibold text-[#1B1B1D]">
                          {v.name}
                        </span>
                        <span className="block text-[11px] font-bold text-[#006A6A] tabular-nums">
                          {displayRate}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <input
                type="text"
                aria-label="Your full name"
                placeholder="Full Name"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                required
                className="h-10 rounded-xl border border-black/[0.1] bg-[#FAFAFC] px-3"
              />
              <input
                type="tel"
                aria-label="Nigerian phone number"
                placeholder="Phone (+234...)"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                required
                className="h-10 rounded-xl border border-black/[0.1] bg-[#FAFAFC] px-3"
              />
              <input
                type="datetime-local"
                aria-label="Pickup date and time"
                value={pickupDateTime}
                onChange={(e) => setPickupDateTime(e.target.value)}
                required
                className="h-10 rounded-xl border border-black/[0.1] bg-[#FAFAFC] px-3"
              />
              {isAirportService(serviceType) ? (
                <input
                  type="text"
                  aria-label="Flight number"
                  placeholder={
                    serviceType === 'AIRPORT_PICKUP'
                      ? 'Flight Number (e.g. BA083) — Required'
                      : 'Flight Number (Optional)'
                  }
                  value={flightNumber}
                  onChange={(e) => setFlightNumber(e.target.value)}
                  required={serviceType === 'AIRPORT_PICKUP'}
                  className="h-10 rounded-xl border border-[#006A6A] bg-[#FAFAFC] px-3"
                />
              ) : serviceType === 'INTER_STATE_CHARTER' ? (
                <input
                  type="text"
                  aria-label="Interstate destination or route"
                  placeholder="Destination / Route (e.g., Abuja to Jos)"
                  value={interstateRoute}
                  onChange={(e) => {
                    setInterstateRoute(e.target.value);
                    setDestinationLocation(e.target.value);
                  }}
                  required
                  className="h-10 rounded-xl border border-[#006A6A] bg-[#FAFAFC] px-3"
                />
              ) : (
                <label className="flex items-center justify-between rounded-xl border border-black/[0.1] bg-[#FAFAFC] px-3 h-10">
                  <span className="text-[#6E6E73]">Full-Day Count</span>
                  <input
                    type="number"
                    min={1}
                    max={30}
                    value={daysCount}
                    onChange={(e) =>
                      setDaysCount(
                        Math.max(1, Math.min(30, Number(e.target.value) || 1))
                      )
                    }
                    className="w-16 bg-transparent text-right font-semibold text-[#1B1B1D] focus:outline-none"
                  />
                </label>
              )}
              <input
                type="text"
                aria-label="Pickup location"
                placeholder="Pickup Location"
                value={pickupLocation}
                onChange={(e) => setPickupLocation(e.target.value)}
                required
                className="h-10 rounded-xl border border-black/[0.1] bg-[#FAFAFC] px-3"
              />
              {serviceType !== 'INTER_STATE_CHARTER' ? (
                <input
                  type="text"
                  aria-label="Destination location"
                  placeholder="Destination"
                  value={destinationLocation}
                  onChange={(e) => setDestinationLocation(e.target.value)}
                  required
                  className="h-10 rounded-xl border border-black/[0.1] bg-[#FAFAFC] px-3"
                />
              ) : null}
            </div>

            {quote ? (
              <div className="rounded-xl bg-[#F5F5F7] p-3 space-y-1">
                {isDistanceQuote ? (
                  <p className="text-xs text-[#44474E]">
                    <strong className="text-[#1B1B1D]">
                      Price varies by distance:
                    </strong>{' '}
                    Interstate pricing is calculated based on distance covered.
                    Submit your route to receive a confirmed quote from our
                    dispatch desk.
                  </p>
                ) : (
                  <>
                    <div className="flex justify-between text-[#6E6E73]">
                      <span>Standard Fleet Rate</span>
                      <span className="font-semibold text-[#1B1B1D] tabular-nums">
                        {formatKoboToNaira(quote.baseTotalKobo ?? 0)}
                      </span>
                    </div>
                    {bundleOffer.enabled && quote.bundleDiscountKobo > 0 ? (
                      <div className="flex justify-between font-semibold text-[#047857]">
                        <span>{quote.bundleDiscountLabel}</span>
                        <span className="tabular-nums">
                          -{formatKoboToNaira(quote.bundleDiscountKobo)}
                        </span>
                      </div>
                    ) : null}
                    <div className="flex justify-between border-t border-black/[0.08] pt-1.5 text-sm font-bold text-[#1B1B1D]">
                      <span>Estimated Car Total</span>
                      <span className="tabular-nums">{quote.displayTotal}</span>
                    </div>
                  </>
                )}
              </div>
            ) : null}

            {errorMsg ? (
              <p role="alert" className="font-medium text-[#DC2626]">
                {errorMsg}
              </p>
            ) : null}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <button
                type="submit"
                disabled={isSubmitting}
                className="flex-1 rounded-full bg-[#001026] px-5 py-3 font-semibold text-white hover:bg-[#0B2545] disabled:opacity-50"
              >
                {isSubmitting
                  ? isDistanceQuote
                    ? 'Requesting Quote...'
                    : 'Submitting Bundle Request...'
                  : isDistanceQuote
                    ? 'Request Interstate Quote'
                    : 'Request Stay + Car Bundle'}
              </button>
              <Link
                href={`/car-hire?${fullCarHireParams.toString()}`}
                className="rounded-full border border-black/[0.1] px-4 py-3 font-semibold text-[#1B1B1D] hover:bg-[#F5F5F7]"
              >
                Open Full Fleet →
              </Link>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
