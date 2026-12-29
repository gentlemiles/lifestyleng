'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Car,
  PlaneLanding,
  PlaneTakeoff,
  AlertTriangle,
  MessageCircle,
  Users,
  Briefcase,
  Sparkles,
  Home,
  ChevronRight,
  Route,
} from 'lucide-react';
import type {
  CarHireServiceType,
  FleetVehicleView,
  StayCarBundleOfferConfig,
} from '@/types';
import { formatKoboToNaira } from '@/lib/money';
import {
  calculateCarHireQuote,
  formatInterstateRateLabel,
  getVehicleAirportDropoffKobo,
  getVehicleAirportPickupKobo,
  isAirportPickupService,
  isAirportService,
  isInterstateDistanceQuote,
} from '@/lib/car-hire-pricing';
import {
  addDaysIso,
  diffDaysIso,
  isIsoDateString,
} from '@/lib/stay-availability';
import { evaluateCarHireLeadTime } from '@/lib/utils';
import { getFleetVehiclePath } from '@/lib/share-url';
import { ShareButton } from '@/components/shared/share-button';
import {
  submitCarHireBookingAction,
  submitLogisticsShipmentAction,
} from '@/server/actions';

function formatLocalDateTimeInput(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate()
  )}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

interface CarHireConsoleProps {
  vehicles: ReadonlyArray<FleetVehicleView>;
  initialVehicleId?: string;
  initialServiceType?: CarHireServiceType;
  initialPickupDate?: string;
  initialReturnDate?: string;
  isStayBundle?: boolean;
  bundleOffer?: StayCarBundleOfferConfig;
  hideVehicleGrid?: boolean;
  hideStayCrossLink?: boolean;
}

export function CarHireConsole({
  vehicles,
  initialVehicleId,
  initialServiceType,
  initialPickupDate,
  initialReturnDate,
  isStayBundle = false,
  bundleOffer,
  hideVehicleGrid = false,
  hideStayCrossLink = false,
}: CarHireConsoleProps) {
  const validPickupDate =
    initialPickupDate && isIsoDateString(initialPickupDate)
      ? initialPickupDate
      : '';
  const validReturnDate =
    initialReturnDate &&
    isIsoDateString(initialReturnDate) &&
    (!validPickupDate || initialReturnDate > validPickupDate)
      ? initialReturnDate
      : '';
  const computedBundleDays =
    validPickupDate && validReturnDate
      ? Math.max(1, Math.min(30, diffDaysIso(validPickupDate, validReturnDate)))
      : 1;

  const [bundleActive, setBundleActive] = useState(isStayBundle);
  const [linkedPickupDate, setLinkedPickupDate] = useState(validPickupDate);
  const [linkedReturnDate, setLinkedReturnDate] = useState(validReturnDate);

  const normalizedInitialService: CarHireServiceType =
    initialServiceType === 'AIRPORT_TRANSFER'
      ? 'AIRPORT_PICKUP'
      : (initialServiceType ?? 'INTRA_CITY_HIRE');

  const [serviceType, setServiceType] = useState<CarHireServiceType>(
    normalizedInitialService
  );
  const [selectedVehicleId, setSelectedVehicleId] = useState(
    initialVehicleId || vehicles[0]?.id || ''
  );
  const [durationMode, setDurationMode] = useState<
    'HOURLY' | 'DAILY' | 'FIXED_TRANSFER'
  >(isAirportService(normalizedInitialService) ? 'FIXED_TRANSFER' : 'DAILY');
  const [hoursOrDays, setHoursOrDays] = useState(computedBundleDays);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [pickupLocation, setPickupLocation] = useState(
    isAirportPickupService(normalizedInitialService)
      ? 'Nnamdi Azikiwe International Airport (ABV), Abuja'
      : isStayBundle
        ? 'House 43, Prince & Princess Estate, Kaura, Abuja'
        : 'Suite 83, H&A Plaza, Wuye, Abuja'
  );
  const [destinationLocation, setDestinationLocation] = useState(
    normalizedInitialService === 'AIRPORT_DROPOFF'
      ? 'Nnamdi Azikiwe International Airport (ABV), Abuja'
      : isAirportPickupService(normalizedInitialService) && isStayBundle
        ? 'House 43, Prince & Princess Estate, Kaura, Abuja'
        : 'Maitama, Abuja'
  );
  const [destinationState, setDestinationState] = useState('FCT - Abuja');
  const [interstateRoute, setInterstateRoute] = useState('');
  const [pickupTimestamp, setPickupTimestamp] = useState(
    validPickupDate ? `${validPickupDate}T12:00` : ''
  );
  const [flightNumber, setFlightNumber] = useState('');
  const [result, setResult] = useState<{
    bookingReference: string;
    isUnderTwoHoursNotice: boolean;
    pricingMode: 'DISTANCE_QUOTE' | 'FIXED';
    displayTotal: string;
    bundleDiscountLabel: string | null;
    whatsappBookUrl: string;
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const qPickup = params.get('pickupDate')?.trim() ?? '';
    const qReturn = params.get('returnDate')?.trim() ?? '';
    const qService = params.get('service')?.trim() ?? '';
    const qVehicle = params.get('vehicle')?.trim() ?? '';
    const qBundle =
      params.get('from') === 'stays' || params.get('bundle') === '1';

    if (qBundle && !isStayBundle) {
      setBundleActive(true);
    }

    if (qService && !initialServiceType) {
      const normalized =
        qService === 'AIRPORT_TRANSFER' ? 'AIRPORT_PICKUP' : qService;
      if (
        normalized === 'AIRPORT_PICKUP' ||
        normalized === 'AIRPORT_DROPOFF' ||
        normalized === 'INTRA_CITY_HIRE' ||
        normalized === 'INTER_STATE_CHARTER'
      ) {
        setServiceType(normalized);
        if (isAirportService(normalized)) {
          setDurationMode('FIXED_TRANSFER');
        }
        if (normalized === 'AIRPORT_PICKUP') {
          setPickupLocation('Nnamdi Azikiwe International Airport (ABV), Abuja');
          if (qBundle) {
            setDestinationLocation(
              'House 43, Prince & Princess Estate, Kaura, Abuja'
            );
          }
        } else if (normalized === 'AIRPORT_DROPOFF') {
          setDestinationLocation(
            'Nnamdi Azikiwe International Airport (ABV), Abuja'
          );
          if (qBundle) {
            setPickupLocation(
              'House 43, Prince & Princess Estate, Kaura, Abuja'
            );
          }
        } else if (qBundle) {
          setPickupLocation('House 43, Prince & Princess Estate, Kaura, Abuja');
        }
      }
    } else if (qBundle && !isStayBundle) {
      setPickupLocation('House 43, Prince & Princess Estate, Kaura, Abuja');
    }

    if (qVehicle && !initialVehicleId) {
      const matched = vehicles.find(
        (v) => v.id === qVehicle || v.slug === qVehicle
      );
      if (matched) {
        setSelectedVehicleId(matched.id);
      }
    }

    if (qPickup && isIsoDateString(qPickup) && !validPickupDate) {
      setLinkedPickupDate(qPickup);
      setPickupTimestamp(`${qPickup}T12:00`);
      if (qReturn && isIsoDateString(qReturn) && qReturn > qPickup) {
        setLinkedReturnDate(qReturn);
        setHoursOrDays(Math.max(1, Math.min(30, diffDaysIso(qPickup, qReturn))));
      }
    } else {
      const fourHoursAhead = new Date(Date.now() + 4 * 60 * 60 * 1000);
      setPickupTimestamp(
        (prev) => prev || formatLocalDateTimeInput(fourHoursAhead)
      );
    }
  }, [initialServiceType, initialVehicleId, isStayBundle, validPickupDate, vehicles]);

  useEffect(() => {
    if (
      vehicles.length > 0 &&
      !vehicles.some((v) => v.id === selectedVehicleId)
    ) {
      setSelectedVehicleId(vehicles[0]?.id ?? '');
    }
  }, [vehicles, selectedVehicleId]);

  const selectedVehicle =
    vehicles.find((v) => v.id === selectedVehicleId) ?? vehicles[0];

  const parsedPickupDate = pickupTimestamp ? new Date(pickupTimestamp) : null;
  const isValidPickupDate =
    parsedPickupDate !== null && !Number.isNaN(parsedPickupDate.getTime());
  const leadEval = isValidPickupDate
    ? evaluateCarHireLeadTime(parsedPickupDate)
    : null;

  const quote = selectedVehicle
    ? calculateCarHireQuote({
        vehicle: selectedVehicle,
        serviceType,
        durationMode: isAirportService(serviceType)
          ? 'FIXED_TRANSFER'
          : durationMode,
        hoursOrDays,
        isStayBundle: bundleActive,
        bundleOffer,
      })
    : null;

  const isDistanceQuote = quote?.pricingMode === 'DISTANCE_QUOTE';

  const pickupDateOnly =
    pickupTimestamp.length >= 10 && isIsoDateString(pickupTimestamp.slice(0, 10))
      ? pickupTimestamp.slice(0, 10)
      : linkedPickupDate;
  const reciprocalCheckOut =
    linkedReturnDate ||
    (pickupDateOnly ? addDaysIso(pickupDateOnly, Math.max(1, hoursOrDays)) : '');
  const staysCrossParams = new URLSearchParams({
    ...(pickupDateOnly ? { checkIn: pickupDateOnly } : {}),
    ...(reciprocalCheckOut ? { checkOut: reciprocalCheckOut } : {}),
  });

  function handleServiceTypeChange(nextType: CarHireServiceType) {
    setServiceType(nextType);
    if (nextType === 'AIRPORT_PICKUP') {
      setPickupLocation('Nnamdi Azikiwe International Airport (ABV), Abuja');
      if (destinationLocation.includes('Airport (ABV)')) {
        setDestinationLocation(
          bundleActive
            ? 'House 43, Prince & Princess Estate, Kaura, Abuja'
            : 'Maitama, Abuja'
        );
      }
      setDestinationState('FCT - Abuja');
    } else if (nextType === 'AIRPORT_DROPOFF') {
      if (pickupLocation.includes('Airport (ABV)')) {
        setPickupLocation(
          bundleActive
            ? 'House 43, Prince & Princess Estate, Kaura, Abuja'
            : 'Suite 83, H&A Plaza, Wuye, Abuja'
        );
      }
      setDestinationLocation(
        'Nnamdi Azikiwe International Airport (ABV), Abuja'
      );
      setDestinationState('FCT - Abuja');
    } else if (nextType !== 'INTER_STATE_CHARTER') {
      setDestinationState('FCT - Abuja');
    }
  }

  async function handleCarHireSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setResult(null);

    if (!selectedVehicle) {
      setErrorMsg('No vehicles are currently available for booking.');
      return;
    }

    if (!isValidPickupDate || !parsedPickupDate) {
      setErrorMsg('Please select a valid pickup date and time.');
      return;
    }

    if (
      serviceType === 'INTER_STATE_CHARTER' &&
      interstateRoute.trim().length < 3
    ) {
      setErrorMsg(
        'Enter your destination or route (e.g. Abuja to Kaduna, Jos, or Lagos).'
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const resolvedDestination =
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
          : durationMode,
        hoursOrDays: isAirportService(serviceType)
          ? 1
          : Math.max(1, Math.min(60, Math.floor(hoursOrDays) || 1)),
        pickupLocation,
        destinationLocation: resolvedDestination,
        destinationState:
          serviceType === 'INTER_STATE_CHARTER'
            ? destinationState.trim() || interstateRoute.trim()
            : 'FCT - Abuja',
        interstateRoute:
          serviceType === 'INTER_STATE_CHARTER'
            ? interstateRoute.trim()
            : undefined,
        pickupTimestamp: parsedPickupDate.toISOString(),
        returnDate: linkedReturnDate || undefined,
        flightNumber: isAirportService(serviceType)
          ? flightNumber.trim() || undefined
          : undefined,
        isStayBundle: Boolean(bundleActive),
        linkedStayCheckIn: linkedPickupDate || undefined,
        linkedStayCheckOut: linkedReturnDate || undefined,
      });

      if (res.error) {
        setErrorMsg(res.error.message);
        return;
      }
      setResult(res.data);
    } catch {
      setErrorMsg(
        'Unable to submit your car hire request right now. Please try again.'
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="space-y-8">
      {!hideVehicleGrid ? (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-4">
          {vehicles.map((vehicle) => {
            const isSelected = vehicle.id === selectedVehicle?.id;
            const vehiclePath = getFleetVehiclePath(vehicle.slug);
            const dailyRate = formatKoboToNaira(vehicle.dailyIntraCityRateKobo);
            return (
              <div
                key={vehicle.id}
                role="button"
                tabIndex={0}
                aria-pressed={isSelected}
                onClick={() => setSelectedVehicleId(vehicle.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedVehicleId(vehicle.id);
                  }
                }}
                className={`relative cursor-pointer rounded-2xl border p-4 transition focus:outline-none focus:ring-2 focus:ring-[#001026] ${
                  isSelected
                    ? 'border-[#001026] bg-white ring-2 ring-[#001026]/10'
                    : 'border-black/[0.06] bg-white hover:border-black/20'
                }`}
              >
                <div className="relative aspect-[16/10] overflow-hidden rounded-xl bg-[#F5F5F7]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={vehicle.imageUrl}
                    alt={vehicle.name}
                    className="h-full w-full object-cover"
                  />
                  <div className="absolute right-2.5 top-2.5 z-10">
                    <ShareButton
                      title={vehicle.name}
                      path={vehiclePath}
                      priceLabel={`${dailyRate}/day`}
                      variant="icon"
                      tone="glass"
                    />
                  </div>
                </div>
                <div className="mt-3">
                  <h3 className="font-display text-sm font-bold text-[#1B1B1D]">
                    {vehicle.name}
                  </h3>
                  <div className="mt-2 flex items-center gap-3 text-xs text-[#44474E]">
                    <span className="inline-flex items-center gap-1">
                      <Users className="h-3.5 w-3.5" />{' '}
                      {vehicle.passengerCapacity} Seats
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Briefcase className="h-3.5 w-3.5" />{' '}
                      {vehicle.luggageCapacity} Bags
                    </span>
                  </div>
                  <div className="mt-3 space-y-1 border-t border-black/[0.06] pt-2.5 text-xs">
                    <div className="flex justify-between">
                      <span className="text-[#44474E]">Full-Day Service:</span>
                      <span className="font-bold text-[#1B1B1D] tabular-nums">
                        {dailyRate}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#44474E]">Airport Pickup:</span>
                      <span className="font-bold text-[#1B1B1D] tabular-nums">
                        {formatKoboToNaira(getVehicleAirportPickupKobo(vehicle))}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#44474E]">Airport Drop-off:</span>
                      <span className="font-bold text-[#1B1B1D] tabular-nums">
                        {formatKoboToNaira(
                          getVehicleAirportDropoffKobo(vehicle)
                        )}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#44474E]">Interstate:</span>
                      <span className="font-semibold text-[#006A6A] text-right">
                        {isInterstateDistanceQuote(vehicle)
                          ? 'By distance'
                          : formatInterstateRateLabel(vehicle)}
                      </span>
                    </div>
                  </div>
                  <div className="mt-3 flex items-center justify-between border-t border-black/[0.06] pt-2.5 text-[11px]">
                    <span className="font-semibold text-[#006A6A]">
                      {isSelected ? 'Selected for booking' : 'Click to select'}
                    </span>
                    <Link
                      href={vehiclePath}
                      onClick={(e) => e.stopPropagation()}
                      className="font-semibold text-[#1B1B1D] hover:underline"
                    >
                      View Details →
                    </Link>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : null}

      <div className="rounded-2xl border border-black/[0.06] bg-white p-6 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-black/[0.06] pb-4">
          <div>
            <h2
              id="car-hire-console"
              className="font-display text-lg font-bold text-[#1B1B1D]"
            >
              Book a Vehicle &amp; Driver
            </h2>
            <p className="text-xs text-[#44474E]">
              Selected:{' '}
              <strong>{selectedVehicle?.name ?? 'Select a vehicle'}</strong> •
              Please book at least 2 hours ahead when possible.
            </p>
          </div>

          <div
            role="radiogroup"
            aria-label="Car hire service type"
            className="flex flex-wrap gap-1.5"
          >
            {(
              [
                ['AIRPORT_PICKUP', 'Airport Pickup', PlaneLanding],
                ['AIRPORT_DROPOFF', 'Airport Drop-off', PlaneTakeoff],
                ['INTRA_CITY_HIRE', 'Full-Day Service', Car],
                ['INTER_STATE_CHARTER', 'Interstate', Route],
              ] as const
            ).map(([typeId, label, Icon]) => {
              const checked =
                serviceType === typeId ||
                (typeId === 'AIRPORT_PICKUP' &&
                  serviceType === 'AIRPORT_TRANSFER');
              return (
                <button
                  key={typeId}
                  type="button"
                  role="radio"
                  aria-checked={checked}
                  onClick={() => handleServiceTypeChange(typeId)}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-medium transition ${
                    checked
                      ? 'bg-[#001026] text-white font-semibold'
                      : 'bg-[#F5F5F7] text-[#44474E] hover:text-[#1B1B1D]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        {quote ? (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-black/[0.06] bg-[#FAFAFC] px-4 py-3 text-xs">
            <div className="space-y-0.5">
              {bundleActive && bundleOffer?.enabled ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#ECFDF5] px-2.5 py-0.5 text-[11px] font-bold text-[#047857]">
                  <Sparkles className="h-3 w-3" />
                  {bundleOffer.badgeLabel}
                  {linkedPickupDate && linkedReturnDate
                    ? ` (${linkedPickupDate} → ${linkedReturnDate})`
                    : ''}
                </span>
              ) : null}
              <p className="text-[#44474E]">
                {isDistanceQuote
                  ? 'Interstate pricing is calculated based on distance covered.'
                  : `${selectedVehicle?.name} • ${
                      isAirportPickupService(serviceType)
                        ? 'Airport Pickup (ABV)'
                        : serviceType === 'AIRPORT_DROPOFF'
                          ? 'Airport Drop-off (ABV)'
                          : durationMode === 'HOURLY'
                            ? `${hoursOrDays} hr(s)`
                            : `${hoursOrDays} day(s) Full-Day Service`
                    }`}
              </p>
            </div>
            <div className="text-right">
              <span className="block font-display text-sm font-bold text-[#1B1B1D] tabular-nums">
                {quote.displayTotal}
              </span>
              {quote.bundleDiscountKobo > 0 && quote.bundleDiscountLabel ? (
                <span className="block text-[11px] font-semibold text-[#047857]">
                  {quote.bundleDiscountLabel}
                </span>
              ) : null}
            </div>
          </div>
        ) : null}

        {leadEval?.isUnderTwoHoursNotice ? (
          <div
            role="status"
            className="mt-4 flex items-start gap-2.5 rounded-xl bg-[#FFFBEB] p-3.5 text-xs text-[#B45309]"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{leadEval.recommendationNotice}</span>
          </div>
        ) : null}

        <form
          onSubmit={handleCarHireSubmit}
          className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2"
        >
          <input
            type="text"
            aria-label="Your full name"
            placeholder="Your Full Name"
            value={customerName}
            onChange={(e) => setCustomerName(e.target.value)}
            required
            className="h-11 rounded-xl border border-black/[0.1] bg-[#FAFAFC] px-3.5 text-xs"
          />
          <input
            type="tel"
            aria-label="Nigerian phone number"
            placeholder="Phone Number (+2348064912969)"
            value={customerPhone}
            onChange={(e) => setCustomerPhone(e.target.value)}
            required
            className="h-11 rounded-xl border border-black/[0.1] bg-[#FAFAFC] px-3.5 text-xs"
          />
          <input
            type="text"
            aria-label="Pickup address or terminal"
            placeholder="Pickup Address or Terminal"
            value={pickupLocation}
            onChange={(e) => setPickupLocation(e.target.value)}
            required
            className="h-11 rounded-xl border border-black/[0.1] bg-[#FAFAFC] px-3.5 text-xs"
          />
          {serviceType === 'INTER_STATE_CHARTER' ? (
            <input
              type="text"
              aria-label="Interstate destination or route"
              placeholder="Destination / Route (e.g., Abuja to Jos, Kaduna, Lagos, or Enugu)"
              value={interstateRoute}
              onChange={(e) => {
                setInterstateRoute(e.target.value);
                setDestinationLocation(e.target.value);
              }}
              required
              className="h-11 rounded-xl border border-[#006A6A] bg-[#FAFAFC] px-3.5 text-xs"
            />
          ) : (
            <input
              type="text"
              aria-label="Destination address or city"
              placeholder="Destination Address or Terminal"
              value={destinationLocation}
              onChange={(e) => setDestinationLocation(e.target.value)}
              required
              className="h-11 rounded-xl border border-black/[0.1] bg-[#FAFAFC] px-3.5 text-xs"
            />
          )}
          <input
            type="datetime-local"
            aria-label="Pickup date and time"
            value={pickupTimestamp}
            onChange={(e) => setPickupTimestamp(e.target.value)}
            required
            className="h-11 rounded-xl border border-black/[0.1] bg-[#FAFAFC] px-3.5 text-xs"
          />

          {isAirportService(serviceType) ? (
            <input
              type="text"
              aria-label="Flight number for ABV airport transfer"
              placeholder={
                isAirportPickupService(serviceType)
                  ? 'Flight Number (e.g. BA083) — Required for Airport Pickup'
                  : 'Flight Number (Optional for Drop-off)'
              }
              value={flightNumber}
              onChange={(e) => setFlightNumber(e.target.value)}
              required={isAirportPickupService(serviceType)}
              className="h-11 rounded-xl border border-[#006A6A] bg-[#FAFAFC] px-3.5 text-xs"
            />
          ) : serviceType === 'INTER_STATE_CHARTER' ? (
            <input
              type="text"
              aria-label="Destination state"
              placeholder="Destination State (e.g., Kaduna, Plateau, Lagos, Enugu)"
              value={destinationState}
              onChange={(e) => setDestinationState(e.target.value)}
              required
              className="h-11 rounded-xl border border-black/[0.1] bg-[#FAFAFC] px-3.5 text-xs"
            />
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <select
                aria-label="Rental duration mode"
                value={durationMode}
                onChange={(e) =>
                  setDurationMode(e.target.value as 'HOURLY' | 'DAILY')
                }
                className="h-11 rounded-xl border border-black/[0.1] bg-[#FAFAFC] px-3 text-xs"
              >
                <option value="DAILY">Full-Day Service</option>
                <option value="HOURLY">Hourly Hire</option>
              </select>
              <input
                type="number"
                aria-label="Number of hours or days"
                min={1}
                max={30}
                value={hoursOrDays}
                onChange={(e) => {
                  const parsed = Number(e.target.value);
                  setHoursOrDays(
                    Number.isFinite(parsed) && parsed >= 1
                      ? Math.min(30, Math.floor(parsed))
                      : 1
                  );
                }}
                className="h-11 rounded-xl border border-black/[0.1] bg-[#FAFAFC] px-3 text-xs"
              />
            </div>
          )}

          {errorMsg ? (
            <p
              role="alert"
              className="sm:col-span-2 text-xs font-medium text-[#BA1A1A]"
            >
              {errorMsg}
            </p>
          ) : null}

          <div className="sm:col-span-2 flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={isSubmitting || !selectedVehicle}
              className="inline-flex items-center gap-2 rounded-full bg-[#10B981] px-6 py-3.5 text-xs font-bold text-white transition hover:bg-[#059669] disabled:opacity-50"
            >
              <MessageCircle className="h-4 w-4" />
              {isSubmitting
                ? isDistanceQuote
                  ? 'Sending Quote Request...'
                  : 'Creating Booking...'
                : isDistanceQuote
                  ? 'Request Interstate Quote'
                  : 'BOOK A CAR ON WHATSAPP'}
            </button>

            {result ? (
              <a
                href={result.whatsappBookUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-full bg-[#001026] px-5 py-3.5 text-xs font-semibold text-white"
              >
                Ref {result.bookingReference} • {result.displayTotal} • Open
                WhatsApp
              </a>
            ) : null}
          </div>
        </form>
      </div>

      {!hideStayCrossLink ? (
        <Link
          href={
            staysCrossParams.toString()
              ? `/stays?${staysCrossParams.toString()}`
              : '/stays'
          }
          className="group flex items-center justify-between gap-3 rounded-2xl border border-black/[0.08] bg-white px-5 py-4 transition hover:bg-[#FAFAFC]"
        >
          <span className="flex items-center gap-3.5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F5F5F7] text-[#001026]">
              <Home className="h-4.5 w-4.5" />
            </span>
            <span>
              <span className="block font-display text-sm font-bold text-[#1B1B1D]">
                Need a place to stay in Abuja?
              </span>
              <span className="mt-0.5 block text-xs text-[#44474E]">
                Book individual en-suite rooms from ₦60,000/night or our whole
                4-bedroom Kaura bungalow (₦240,000/night)
                {pickupDateOnly ? ` — carries ${pickupDateOnly} forward` : ''}.
              </span>
            </span>
          </span>
          <ChevronRight className="h-4 w-4 shrink-0 text-[#74777F] transition-transform group-hover:translate-x-0.5 group-hover:text-[#1B1B1D]" />
        </Link>
      ) : null}
    </div>
  );
}

export function LogisticsShipmentForm() {
  const [senderName, setSenderName] = useState('');
  const [senderPhone, setSenderPhone] = useState('');
  const [recipientName, setRecipientName] = useState('');
  const [recipientPhone, setRecipientPhone] = useState('');
  const [shipmentType, setShipmentType] = useState<
    'INTRA_ABUJA_DISPATCH' | 'INTER_STATE_CARGO' | 'COMMERCIAL_HAULAGE'
  >('INTRA_ABUJA_DISPATCH');
  const [pickupAddress, setPickupAddress] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [destinationState, setDestinationState] = useState('FCT - Abuja');
  const [packageDescription, setPackageDescription] = useState('');
  const [estimatedWeightKg, setEstimatedWeightKg] = useState(5);
  const [result, setResult] = useState<{
    waybillNumber: string;
    whatsappDispatchUrl: string;
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setResult(null);
    setIsSubmitting(true);
    try {
      const res = await submitLogisticsShipmentAction({
        senderName,
        senderPhone,
        recipientName,
        recipientPhone,
        shipmentType,
        pickupAddress,
        deliveryAddress,
        destinationState: destinationState.trim() || 'FCT - Abuja',
        packageDescription,
        estimatedWeightKg:
          Number.isFinite(estimatedWeightKg) && estimatedWeightKg > 0
            ? estimatedWeightKg
            : 1,
      });
      if (res.error) {
        setErrorMsg(res.error.message);
        return;
      }
      setResult(res.data);
    } catch {
      setErrorMsg(
        'Unable to create your waybill right now. Please try again.'
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="rounded-2xl border border-black/[0.06] bg-white p-6 sm:p-8">
      <h3
        id="cargo-logistics"
        className="font-display text-lg font-bold text-[#1B1B1D]"
      >
        Send a Parcel or Cargo Shipment
      </h3>
      <p className="mt-1 text-xs text-[#44474E]">
        Same-day Abuja parcel delivery and inter-state van haulage with a
        tracking waybill.
      </p>

      <form
        onSubmit={handleSubmit}
        className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2"
      >
        <input
          type="text"
          aria-label="Sender full name"
          placeholder="Sender Name"
          value={senderName}
          onChange={(e) => setSenderName(e.target.value)}
          required
          className="h-11 rounded-xl border border-black/[0.1] bg-[#FAFAFC] px-3.5 text-xs"
        />
        <input
          type="tel"
          aria-label="Sender phone number"
          placeholder="Sender Phone (+234...)"
          value={senderPhone}
          onChange={(e) => setSenderPhone(e.target.value)}
          required
          className="h-11 rounded-xl border border-black/[0.1] bg-[#FAFAFC] px-3.5 text-xs"
        />
        <input
          type="text"
          aria-label="Recipient full name"
          placeholder="Recipient Name"
          value={recipientName}
          onChange={(e) => setRecipientName(e.target.value)}
          required
          className="h-11 rounded-xl border border-black/[0.1] bg-[#FAFAFC] px-3.5 text-xs"
        />
        <input
          type="tel"
          aria-label="Recipient phone number"
          placeholder="Recipient Phone (+234...)"
          value={recipientPhone}
          onChange={(e) => setRecipientPhone(e.target.value)}
          required
          className="h-11 rounded-xl border border-black/[0.1] bg-[#FAFAFC] px-3.5 text-xs"
        />
        <select
          aria-label="Shipment type"
          value={shipmentType}
          onChange={(e) => {
            const nextType = e.target.value as typeof shipmentType;
            setShipmentType(nextType);
            if (nextType === 'INTRA_ABUJA_DISPATCH') {
              setDestinationState('FCT - Abuja');
            }
          }}
          className="h-11 rounded-xl border border-black/[0.1] bg-[#FAFAFC] px-3.5 text-xs"
        >
          <option value="INTRA_ABUJA_DISPATCH">Abuja Same-Day Parcel</option>
          <option value="INTER_STATE_CARGO">Inter-State Cargo</option>
          <option value="COMMERCIAL_HAULAGE">Full Van Haulage</option>
        </select>
        <input
          type="number"
          aria-label="Estimated package weight in kilograms"
          min={0.5}
          step={0.5}
          value={estimatedWeightKg}
          onChange={(e) => {
            const parsed = Number(e.target.value);
            setEstimatedWeightKg(
              Number.isFinite(parsed) && parsed > 0 ? parsed : 0.5
            );
          }}
          placeholder="Weight in kg"
          className="h-11 rounded-xl border border-black/[0.1] bg-[#FAFAFC] px-3.5 text-xs"
        />
        <input
          type="text"
          aria-label="Pickup address"
          placeholder="Pickup Address (Abuja)"
          value={pickupAddress}
          onChange={(e) => setPickupAddress(e.target.value)}
          required
          className="h-11 rounded-xl border border-black/[0.1] bg-[#FAFAFC] px-3.5 text-xs"
        />
        <input
          type="text"
          aria-label="Delivery address"
          placeholder="Delivery Street Address"
          value={deliveryAddress}
          onChange={(e) => setDeliveryAddress(e.target.value)}
          required
          className="h-11 rounded-xl border border-black/[0.1] bg-[#FAFAFC] px-3.5 text-xs"
        />
        <input
          type="text"
          aria-label="Destination state"
          placeholder="Destination State (e.g. FCT - Abuja, Lagos, Kano)"
          value={destinationState}
          onChange={(e) => setDestinationState(e.target.value)}
          required
          className="h-11 rounded-xl border border-black/[0.1] bg-[#FAFAFC] px-3.5 text-xs"
        />
        <input
          type="text"
          aria-label="Package description"
          placeholder="What are you sending? (e.g. clothing parcels, documents, boxes)"
          value={packageDescription}
          onChange={(e) => setPackageDescription(e.target.value)}
          required
          className="h-11 rounded-xl border border-black/[0.1] bg-[#FAFAFC] px-3.5 text-xs"
        />

        {errorMsg ? (
          <p
            role="alert"
            className="sm:col-span-2 text-xs font-medium text-[#BA1A1A]"
          >
            {errorMsg}
          </p>
        ) : null}

        <div className="sm:col-span-2 flex flex-wrap items-center gap-3">
          <button
            type="submit"
            disabled={isSubmitting}
            className="rounded-full bg-[#001026] px-6 py-3 text-xs font-semibold text-white hover:bg-[#0B2545] disabled:opacity-50"
          >
            {isSubmitting
              ? 'Generating Waybill...'
              : 'Create Waybill & Book Delivery'}
          </button>

          {result ? (
            <a
              href={result.whatsappDispatchUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-full bg-[#10B981] px-5 py-3 text-xs font-semibold text-white"
            >
              <MessageCircle className="h-4 w-4" />
              Waybill {result.waybillNumber} • Confirm on WhatsApp
            </a>
          ) : null}
        </div>
      </form>
    </div>
  );
}
