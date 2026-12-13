'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  Car,
  CreditCard,
  Users,
  ShieldCheck,
  Building2,
  MessageCircle,
  MapPin,
  Clock,
} from 'lucide-react';
import type {
  StayBookingMode,
  StayCarBundleOfferConfig,
  StayPropertyView,
} from '@/types';
import { calculateStayQuoteKobo, formatKoboToNaira } from '@/lib/money';
import {
  addDaysIso,
  collectPropertyBlockedRanges,
  findAvailableRoomsForRange,
  getTodayLagosIso,
  hasDateRangeConflict,
  isIsoDateString,
  STAY_PAYMENT_HOLD_MINUTES,
  WHOLE_UNIT_ID,
  type PublicBlockedRange,
} from '@/lib/stay-availability';
import {
  submitPropertyMgmtAction,
  submitStayBookingAction,
} from '@/server/actions';
import { StayAvailabilityCalendar } from './stay-availability-calendar';
import type { StayCarDrawerMode } from './stay-car-bundle-strip';

interface StayBookingWidgetProps {
  property: StayPropertyView;
  selectedRoomId?: string | null;
  onSelectRoomId?: (roomId: string | null) => void;
  checkInDate?: string;
  checkOutDate?: string;
  onDatesChange?: (checkIn: string, checkOut: string) => void;
  bundleOffer?: StayCarBundleOfferConfig;
  onOpenCarDrawer?: (mode: StayCarDrawerMode) => void;
}

export function StayBookingWidget({
  property,
  selectedRoomId: controlledRoomId,
  onSelectRoomId,
  checkInDate: controlledCheckIn,
  checkOutDate: controlledCheckOut,
  onDatesChange,
  bundleOffer,
  onOpenCarDrawer,
}: StayBookingWidgetProps) {
  const defaultCheckIn = useMemo(() => addDaysIso(getTodayLagosIso(), 2), []);
  const defaultCheckOut = useMemo(() => addDaysIso(getTodayLagosIso(), 5), []);

  const [bookingMode, setBookingMode] = useState<StayBookingMode>('SHORT_LET');
  const [rentalUnitScope, setRentalUnitScope] = useState<
    'WHOLE_APARTMENT' | 'PER_ROOM'
  >(controlledRoomId ? 'PER_ROOM' : 'WHOLE_APARTMENT');
  const [internalRoomId, setInternalRoomId] = useState<string | null>(
    property.rooms[0]?.id ?? null
  );

  useEffect(() => {
    if (controlledRoomId) {
      setRentalUnitScope('PER_ROOM');
      setInternalRoomId(controlledRoomId);
    } else if (controlledRoomId === null) {
      setRentalUnitScope('WHOLE_APARTMENT');
    }
  }, [controlledRoomId]);

  const activeRoomId = controlledRoomId ?? internalRoomId;
  const selectedRoom =
    rentalUnitScope === 'PER_ROOM'
      ? (property.rooms.find((r) => r.id === activeRoomId) ??
        property.rooms[0] ??
        null)
      : null;

  const activeUnitId = selectedRoom ? selectedRoom.id : WHOLE_UNIT_ID;

  const activeNightlyRateKobo = selectedRoom
    ? selectedRoom.nightlyRateKobo
    : property.nightlyRateKobo;
  const activeWeeklyRateKobo = selectedRoom
    ? selectedRoom.nightlyRateKobo * 7
    : property.weeklyRateKobo;
  const activeMonthlyRateKobo = selectedRoom
    ? selectedRoom.nightlyRateKobo * 28
    : property.monthlyRateKobo;
  const sumOfRoomsNightlyKobo = property.rooms.reduce(
    (acc, r) => acc + r.nightlyRateKobo,
    0
  );
  const wholePropertySavingsKobo =
    property.rooms.length > 0 && sumOfRoomsNightlyKobo > property.nightlyRateKobo
      ? sumOfRoomsNightlyKobo - property.nightlyRateKobo
      : 0;
  const unitLabel = property.title.toLowerCase().includes('bungalow')
    ? 'Whole Bungalow'
    : 'Whole Apartment';

  const maxAllowedGuests = selectedRoom
    ? selectedRoom.occupancy
    : property.maxGuests;

  const [internalCheckIn, setInternalCheckIn] = useState(
    controlledCheckIn && isIsoDateString(controlledCheckIn)
      ? controlledCheckIn
      : defaultCheckIn
  );
  const [internalCheckOut, setInternalCheckOut] = useState(
    controlledCheckOut && isIsoDateString(controlledCheckOut)
      ? controlledCheckOut
      : defaultCheckOut
  );

  const checkInDate =
    controlledCheckIn && isIsoDateString(controlledCheckIn)
      ? controlledCheckIn
      : internalCheckIn;
  const checkOutDate =
    controlledCheckOut && isIsoDateString(controlledCheckOut)
      ? controlledCheckOut
      : internalCheckOut;

  const updateDates = useCallback(
    (nextIn: string, nextOut: string) => {
      setInternalCheckIn(nextIn);
      setInternalCheckOut(nextOut);
      onDatesChange?.(nextIn, nextOut);
    },
    [onDatesChange]
  );

  const [blockedRanges, setBlockedRanges] = useState<PublicBlockedRange[]>(() =>
    collectPropertyBlockedRanges({ property })
  );
  const [guestsCount, setGuestsCount] = useState(2);
  const [guestName, setGuestName] = useState('');
  const [guestEmail, setGuestEmail] = useState('');
  const [guestPhone, setGuestPhone] = useState('');
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [whatsappUrl, setWhatsappUrl] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isPayingOnline, setIsPayingOnline] = useState(false);

  const refreshAvailability = useCallback(async () => {
    try {
      const res = await fetch(
        `/api/stays/availability?propertyId=${encodeURIComponent(property.id)}`,
        { cache: 'no-store' }
      );
      if (!res.ok) return;
      const data = (await res.json()) as {
        blockedRanges?: PublicBlockedRange[];
      };
      if (Array.isArray(data.blockedRanges)) {
        setBlockedRanges(data.blockedRanges);
      }
    } catch {
      // Retain SSR blocked dates if live refresh fails
    }
  }, [property.id]);

  useEffect(() => {
    void refreshAvailability();
  }, [refreshAvailability]);

  useEffect(() => {
    setGuestsCount((prev) => Math.max(1, Math.min(prev, maxAllowedGuests)));
  }, [maxAllowedGuests]);

  const hasValidDateRange =
    isIsoDateString(checkInDate) &&
    isIsoDateString(checkOutDate) &&
    checkOutDate > checkInDate;

  const rangeConflict = useMemo(() => {
    if (!hasValidDateRange) {
      return { conflict: false, conflictingRanges: [], reason: null };
    }
    return hasDateRangeConflict({
      checkIn: checkInDate,
      checkOut: checkOutDate,
      unitId: activeUnitId,
      blockedRanges,
    });
  }, [hasValidDateRange, checkInDate, checkOutDate, activeUnitId, blockedRanges]);

  const openFallbackRooms = useMemo(() => {
    if (!rangeConflict.conflict || activeUnitId !== WHOLE_UNIT_ID) return [];
    return findAvailableRoomsForRange({
      property,
      checkIn: checkInDate,
      checkOut: checkOutDate,
      blockedRanges,
    });
  }, [
    rangeConflict.conflict,
    activeUnitId,
    property,
    checkInDate,
    checkOutDate,
    blockedRanges,
  ]);

  let quote = {
    nightsCount: 3,
    appliedTier: 'NIGHTLY' as 'NIGHTLY' | 'WEEKLY' | 'MONTHLY',
    staySubtotalKobo: activeNightlyRateKobo * 3,
    cautionDepositKobo: property.cautionDepositKobo,
    totalAmountKobo: activeNightlyRateKobo * 3 + property.cautionDepositKobo,
  };

  if (hasValidDateRange) {
    try {
      quote = calculateStayQuoteKobo({
        checkInDate,
        checkOutDate,
        bookingMode,
        nightlyRateKobo: activeNightlyRateKobo,
        weeklyRateKobo: activeWeeklyRateKobo,
        monthlyRateKobo: activeMonthlyRateKobo,
        cautionDepositKobo: property.cautionDepositKobo,
      });
    } catch {
      // Keep fallback preview while user edits dates
    }
  }

  function handleScopeChange(scope: 'WHOLE_APARTMENT' | 'PER_ROOM') {
    setRentalUnitScope(scope);
    if (scope === 'WHOLE_APARTMENT') {
      onSelectRoomId?.(null);
    } else {
      const nextId = activeRoomId ?? property.rooms[0]?.id ?? null;
      setInternalRoomId(nextId);
      onSelectRoomId?.(nextId);
    }
  }

  function handleRoomChange(roomId: string) {
    setRentalUnitScope('PER_ROOM');
    setInternalRoomId(roomId);
    onSelectRoomId?.(roomId);
  }

  function buildBookingPayload() {
    return {
      propertyId: property.id,
      roomId: selectedRoom?.id,
      guestName,
      guestEmail,
      guestPhone,
      bookingMode,
      checkInDate,
      checkOutDate,
      guestsCount: Math.max(1, Math.min(guestsCount, maxAllowedGuests)),
      specialRequests: selectedRoom
        ? `Selected Room: ${selectedRoom.name} (${selectedRoom.roomSizeSqm} sqm, ${selectedRoom.bedType}, ${formatKoboToNaira(selectedRoom.nightlyRateKobo)}/night)`
        : `${unitLabel} Reservation`,
    };
  }

  async function handleBookingSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSuccessMessage(null);
    setErrorMessage(null);
    setWhatsappUrl(null);

    if (!hasValidDateRange) {
      setErrorMessage('Check-out date must be at least 1 night after check-in.');
      return;
    }

    if (rangeConflict.conflict) {
      setErrorMessage(
        rangeConflict.reason === 'held'
          ? 'Selected nights include a temporary 20-minute checkout hold. Please choose open dates.'
          : 'Selected dates overlap with an unavailable period. Please select open nights on the calendar.'
      );
      return;
    }

    setIsSubmitting(true);

    try {
      const response = await submitStayBookingAction({
        ...buildBookingPayload(),
        paymentProvider: 'WHATSAPP_INQUIRY',
      });

      if (response.error) {
        setErrorMessage(response.error.message);
        void refreshAvailability();
        return;
      }

      setSuccessMessage(
        `Request ${response.data.bookingReference} logged for ${
          selectedRoom ? selectedRoom.name : unitLabel
        } (${checkInDate} → ${checkOutDate}). Total: ${formatKoboToNaira(response.data.totalAmountKobo)}. Dates are confirmed once approved by our desk.`
      );
      setWhatsappUrl(response.data.whatsappConfirmUrl);
      void refreshAvailability();
    } catch {
      setErrorMessage(
        'Unable to submit your reservation right now. Please try again.'
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handlePaystackCheckout() {
    setSuccessMessage(null);
    setErrorMessage(null);
    setWhatsappUrl(null);

    if (!hasValidDateRange) {
      setErrorMessage('Check-out date must be at least 1 night after check-in.');
      return;
    }
    if (rangeConflict.conflict) {
      setErrorMessage(
        'Selected dates are unavailable. Please choose open dates on the calendar.'
      );
      return;
    }
    if (!guestName.trim() || !guestEmail.trim() || !guestPhone.trim()) {
      setErrorMessage(
        'Enter your full name, email, and Nigerian phone number before proceeding to Paystack.'
      );
      return;
    }

    setIsPayingOnline(true);
    try {
      const res = await fetch('/api/stays/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(buildBookingPayload()),
      });
      const data = (await res.json()) as {
        error?: string;
        authorizationUrl?: string;
      };

      if (!res.ok || !data.authorizationUrl) {
        setErrorMessage(
          data.error ?? 'Unable to initialize online payment right now.'
        );
        void refreshAvailability();
        return;
      }

      window.location.href = data.authorizationUrl;
    } catch {
      setErrorMessage(
        'Unable to connect to payment checkout. Please try again or reserve via WhatsApp.'
      );
    } finally {
      setIsPayingOnline(false);
    }
  }

  return (
    <div
      id="stay-booking-widget"
      className="rounded-[24px] border border-black/[0.08] bg-white p-6 shadow-[var(--shadow-rest)]"
    >
      <div className="flex items-start justify-between gap-2 border-b border-black/[0.06] pb-4">
        <div>
          <span className="inline-block rounded-full bg-[#F5F5F7] px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#008080]">
            {property.category} • {property.estateName}
          </span>
          <div className="mt-1.5 flex items-baseline gap-1.5">
            <span className="font-display text-2xl font-bold tabular-nums text-[#1D1D1F]">
              {formatKoboToNaira(activeNightlyRateKobo)}
            </span>
            <span className="text-xs text-[#6E6E73]">
              / night ({selectedRoom ? selectedRoom.name : unitLabel})
            </span>
          </div>
          {!selectedRoom && wholePropertySavingsKobo > 0 ? (
            <p className="mt-1 text-[11px] font-semibold text-[#047857] tabular-nums">
              Saves {formatKoboToNaira(wholePropertySavingsKobo)}/night vs.
              booking all {property.rooms.length} rooms separately (
              {formatKoboToNaira(sumOfRoomsNightlyKobo)}/night)
            </p>
          ) : null}
        </div>
        <span className="shrink-0 rounded-full bg-[#F5F5F7] px-3 py-1 text-xs font-semibold text-[#1D1D1F]">
          Max {maxAllowedGuests} Persons
        </span>
      </div>

      <div className="mt-3 rounded-xl border border-black/[0.05] bg-[#FAFAFC] p-3 text-[11px] text-[#44474E] space-y-1">
        <p className="flex items-start gap-1.5 font-medium text-[#1B1B1D]">
          <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#006A6A]" />
          <span>{property.address}</span>
        </p>
        <p className="pl-5">
          {property.bedrooms} rooms all en-suite • Max {property.maxGuests}{' '}
          persons • Can be rented <strong>per room</strong> or{' '}
          <strong>whole apartment</strong> •{' '}
          <strong className="text-[#BA1A1A]">No pets allowed</strong>
        </p>
      </div>

      {property.rooms.length > 0 && (
        <div className="mt-3 space-y-2.5">
          <div className="grid grid-cols-2 gap-1 rounded-full bg-[#F5F5F7] p-1">
            <button
              type="button"
              onClick={() => handleScopeChange('WHOLE_APARTMENT')}
              className={`rounded-full py-2 text-xs font-semibold transition ${
                rentalUnitScope === 'WHOLE_APARTMENT'
                  ? 'bg-white text-[#1D1D1F] shadow-xs'
                  : 'text-[#6E6E73]'
              }`}
            >
              {unitLabel} ({property.bedrooms} Rooms)
            </button>
            <button
              type="button"
              onClick={() => handleScopeChange('PER_ROOM')}
              className={`rounded-full py-2 text-xs font-semibold transition ${
                rentalUnitScope === 'PER_ROOM'
                  ? 'bg-white text-[#1D1D1F] shadow-xs'
                  : 'text-[#6E6E73]'
              }`}
            >
              Rent Per En-Suite Room
            </button>
          </div>

          {rentalUnitScope === 'PER_ROOM' && (
            <label className="block">
              <span className="block text-[11px] font-semibold text-[#44474E]">
                Choose Individual En-Suite Room
              </span>
              <select
                aria-label="Choose individual room"
                value={selectedRoom?.id ?? ''}
                onChange={(e) => handleRoomChange(e.target.value)}
                className="mt-1 w-full rounded-[10px] border border-black/[0.12] bg-white px-3 py-2 text-xs font-semibold text-[#1D1D1F]"
              >
                {property.rooms.map((rm) => (
                  <option key={rm.id} value={rm.id}>
                    {rm.name} — {formatKoboToNaira(rm.nightlyRateKobo)}/night (
                    {rm.roomSizeSqm} sqm • Ensuite • {rm.bedType} • Max{' '}
                    {rm.occupancy} persons)
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
      )}

      <div className="mt-3 grid grid-cols-2 gap-1 rounded-full bg-[#F5F5F7] p-1">
        <button
          type="button"
          onClick={() => {
            setBookingMode('SHORT_LET');
            updateDates(defaultCheckIn, defaultCheckOut);
          }}
          className={`rounded-full py-2 text-xs font-semibold transition ${
            bookingMode === 'SHORT_LET'
              ? 'bg-white text-[#1D1D1F] shadow-xs'
              : 'text-[#6E6E73]'
          }`}
        >
          Short-Let Stay
        </button>
        <button
          type="button"
          onClick={() => {
            setBookingMode('FURNISHED_ACCOMMODATION');
            updateDates(defaultCheckIn, addDaysIso(defaultCheckIn, 28));
          }}
          className={`rounded-full py-2 text-xs font-semibold transition ${
            bookingMode === 'FURNISHED_ACCOMMODATION'
              ? 'bg-white text-[#1D1D1F] shadow-xs'
              : 'text-[#6E6E73]'
          }`}
        >
          Furnished Stay (Wk/Mo)
        </button>
      </div>

      <form onSubmit={handleBookingSubmit} className="mt-4 space-y-3">
        <StayAvailabilityCalendar
          property={property}
          unitId={activeUnitId}
          blockedRanges={blockedRanges}
          checkInDate={checkInDate}
          checkOutDate={checkOutDate}
          onChangeDates={updateDates}
          onSuggestRoom={handleRoomChange}
        />

        <div className="grid grid-cols-2 gap-2.5">
          <label className="block">
            <span className="flex items-center gap-1 text-xs font-medium text-[#6E6E73]">
              <Calendar className="h-3.5 w-3.5" /> Check-In
            </span>
            <input
              type="date"
              value={checkInDate}
              onChange={(e) => updateDates(e.target.value, checkOutDate)}
              required
              className="mt-1 w-full rounded-[10px] border border-black/[0.1] bg-[#FAFAFC] px-3 py-2 text-xs text-[#1D1D1F]"
            />
          </label>
          <label className="block">
            <span className="flex items-center gap-1 text-xs font-medium text-[#6E6E73]">
              <Calendar className="h-3.5 w-3.5" /> Check-Out
            </span>
            <input
              type="date"
              value={checkOutDate}
              onChange={(e) => updateDates(checkInDate, e.target.value)}
              required
              className="mt-1 w-full rounded-[10px] border border-black/[0.1] bg-[#FAFAFC] px-3 py-2 text-xs text-[#1D1D1F]"
            />
          </label>
        </div>

        {rangeConflict.conflict ? (
          <div
            role="alert"
            className="rounded-xl border border-amber-200 bg-[#FFFBEB] p-3 text-xs text-[#B45309] space-y-2"
          >
            <p className="font-medium">
              {rangeConflict.reason === 'held'
                ? 'One or more selected nights are temporarily held during another checkout.'
                : 'Selected range overlaps unavailable dates on the calendar.'}
            </p>
            {openFallbackRooms.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {openFallbackRooms.map((room) => (
                  <button
                    key={room.id}
                    type="button"
                    onClick={() => handleRoomChange(room.id)}
                    className="rounded-full bg-[#001026] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#0B2545]"
                  >
                    Switch to {room.name} (
                    {formatKoboToNaira(room.nightlyRateKobo)}/night)
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}

        <label className="block">
          <span className="flex items-center gap-1 text-xs font-medium text-[#6E6E73]">
            <Users className="h-3.5 w-3.5" /> Number of Guests (Max{' '}
            {maxAllowedGuests})
          </span>
          <input
            type="number"
            min={1}
            max={maxAllowedGuests}
            value={guestsCount}
            onChange={(e) => {
              const parsed = Number(e.target.value);
              setGuestsCount(
                Number.isFinite(parsed) && parsed >= 1
                  ? Math.min(Math.floor(parsed), maxAllowedGuests)
                  : 1
              );
            }}
            className="mt-1 w-full rounded-[10px] border border-black/[0.1] bg-[#FAFAFC] px-3 py-2 text-xs text-[#1D1D1F]"
          />
        </label>

        {!hasValidDateRange ? (
          <p role="alert" className="text-xs font-medium text-[#DC2626]">
            Check-out date must be after check-in date.
          </p>
        ) : null}

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          <input
            type="text"
            aria-label="Guest full name"
            placeholder="Full Name"
            value={guestName}
            onChange={(e) => setGuestName(e.target.value)}
            required
            className="rounded-[10px] border border-black/[0.1] bg-[#FAFAFC] px-3 py-2 text-xs text-[#1D1D1F]"
          />
          <input
            type="email"
            aria-label="Guest email address"
            placeholder="Email Address"
            value={guestEmail}
            onChange={(e) => setGuestEmail(e.target.value)}
            required
            className="rounded-[10px] border border-black/[0.1] bg-[#FAFAFC] px-3 py-2 text-xs text-[#1D1D1F]"
          />
          <input
            type="tel"
            aria-label="Guest Nigerian phone number"
            placeholder="Phone (+234...)"
            value={guestPhone}
            onChange={(e) => setGuestPhone(e.target.value)}
            required
            className="rounded-[10px] border border-black/[0.1] bg-[#FAFAFC] px-3 py-2 text-xs text-[#1D1D1F]"
          />
        </div>

        <div className="rounded-[14px] bg-[#F5F5F7] p-3.5 space-y-1.5 text-xs">
          <div className="flex justify-between text-[#6E6E73]">
            <span>
              {quote.nightsCount} Night(s) •{' '}
              {selectedRoom ? selectedRoom.name : unitLabel}
            </span>
            <span className="font-semibold text-[#1D1D1F] tabular-nums">
              {formatKoboToNaira(quote.staySubtotalKobo)}
            </span>
          </div>
          <div className="flex justify-between text-[#6E6E73]">
            <span>Refundable Caution Deposit</span>
            <span className="font-semibold text-[#1D1D1F] tabular-nums">
              {formatKoboToNaira(quote.cautionDepositKobo)}
            </span>
          </div>
          <div className="flex justify-between border-t border-black/[0.08] pt-2 text-sm font-bold text-[#1D1D1F]">
            <span>Total Reservation</span>
            <span className="tabular-nums">
              {formatKoboToNaira(quote.totalAmountKobo)}
            </span>
          </div>
        </div>

        {errorMessage ? (
          <div
            role="alert"
            className="rounded-[12px] border border-red-200 bg-red-50 p-3 text-xs font-medium text-[#DC2626]"
          >
            {errorMessage}
          </div>
        ) : null}

        {successMessage ? (
          <div
            role="status"
            className="rounded-[12px] bg-[#ECFDF5] p-3 text-xs font-medium text-[#047857]"
          >
            {successMessage}
          </div>
        ) : null}

        <div className="space-y-2 pt-1">
          <button
            type="button"
            disabled={isPayingOnline || isSubmitting || rangeConflict.conflict}
            onClick={() => void handlePaystackCheckout()}
            className="flex w-full items-center justify-center gap-2 rounded-full bg-[#001026] py-3 text-xs font-semibold text-white transition hover:bg-[#0B2545] disabled:opacity-50"
          >
            <CreditCard className="h-4 w-4" />
            {isPayingOnline
              ? 'Reserving 20-Min Hold...'
              : selectedRoom
                ? `Pay Online & Lock ${selectedRoom.name}`
                : `Pay Online & Lock ${unitLabel}`}
          </button>

          <button
            type="submit"
            disabled={isSubmitting || isPayingOnline || rangeConflict.conflict}
            className="w-full rounded-full border border-black/[0.12] bg-white py-2.5 text-xs font-semibold text-[#1D1D1F] transition hover:bg-[#F5F5F7] disabled:opacity-50"
          >
            {isSubmitting
              ? 'Logging Request...'
              : 'Request Reservation & Confirm on WhatsApp'}
          </button>

          {whatsappUrl ? (
            <div className="space-y-2 pt-1">
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex w-full items-center justify-center gap-2 rounded-full bg-[#10B981] py-3 text-xs font-semibold text-white hover:bg-[#059669]"
              >
                <MessageCircle className="h-4 w-4" />
                Confirm Reservation on WhatsApp
              </a>
              {onOpenCarDrawer ? (
                <button
                  type="button"
                  onClick={() => onOpenCarDrawer('AIRPORT_PICKUP')}
                  className="flex w-full items-center justify-center gap-2 rounded-full border border-[#006A6A]/30 bg-[#ECFDF5] py-2.5 text-xs font-semibold text-[#047857] hover:bg-[#D1FAE5]"
                >
                  <Car className="h-4 w-4" />
                  {bundleOffer?.enabled
                    ? `Add Airport Pickup or Car Hire (${bundleOffer.badgeLabel})`
                    : 'Add Airport Pickup or Car Hire for Your Stay'}
                </button>
              ) : null}
            </div>
          ) : null}
        </div>

        <p className="flex items-center justify-center gap-1.5 text-[11px] text-[#6E6E73]">
          <Clock className="h-3.5 w-3.5 shrink-0 text-[#008080]" />
          Your selected dates are held for {STAY_PAYMENT_HOLD_MINUTES} minutes
          while you complete Paystack checkout.
        </p>
        <p className="flex items-center justify-center gap-1.5 text-[11px] text-[#86868B]">
          <ShieldCheck className="h-3.5 w-3.5 text-[#008080]" />
          Whole Bungalow and 4-room mutual exclusion prevents double-booking.
        </p>
      </form>
    </div>
  );
}

export function PropertyMgmtForm() {
  const [ownerName, setOwnerName] = useState('');
  const [ownerEmail, setOwnerEmail] = useState('');
  const [ownerPhone, setOwnerPhone] = useState('');
  const [district, setDistrict] = useState('Kaura District');
  const [estateName, setEstateName] = useState('Prince & Princess Estate');
  const [propertyType, setPropertyType] = useState<
    | 'BUNGALOW'
    | 'DETACHED_HOUSE'
    | 'TERRACE'
    | 'APARTMENT'
    | 'PENTHOUSE'
    | 'COMMERCIAL_BLOCK'
  >('BUNGALOW');
  const [bedrooms, setBedrooms] = useState(4);
  const [furnishingStatus, setFurnishingStatus] = useState<
    'FULLY_FURNISHED' | 'SEMI_FURNISHED' | 'UNFURNISHED'
  >('FULLY_FURNISHED');
  const [targetManagementModel, setTargetManagementModel] = useState<
    | 'SHORT_LET_MANAGEMENT'
    | 'CORPORATE_FURNISHED_LEASE'
    | 'FULL_FACILITY_MANAGEMENT'
  >('SHORT_LET_MANAGEMENT');
  const [notes, setNotes] = useState('');
  const [result, setResult] = useState<{
    referenceCode: string;
    whatsappPartnerUrl: string;
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setResult(null);
    setIsSubmitting(true);
    try {
      const res = await submitPropertyMgmtAction({
        ownerName,
        ownerEmail,
        ownerPhone,
        propertyType,
        district,
        estateName,
        bedrooms: Math.max(1, Math.min(20, Math.floor(bedrooms) || 1)),
        unitsCount: 1,
        furnishingStatus,
        targetManagementModel,
        notes,
      });
      if (res.error) {
        setErrorMsg(res.error.message);
        return;
      }
      setResult(res.data);
    } catch {
      setErrorMsg('Unable to submit your proposal right now. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="rounded-[24px] border border-black/[0.08] bg-white p-6 sm:p-8 shadow-[var(--shadow-rest)]">
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-[12px] bg-[#0B2545] text-white">
          <Building2 className="h-5 w-5" />
        </div>
        <div>
          <h3 className="font-display text-lg font-bold text-[#1D1D1F]">
            Property &amp; Apartment Management Onboarding
          </h3>
          <p className="text-xs text-[#6E6E73]">
            Partner with Lifestyle Home to manage your Abuja bungalow,
            apartment, or residential block.
          </p>
        </div>
      </div>

      <form
        onSubmit={handleSubmit}
        className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2"
      >
        <input
          type="text"
          placeholder="Property Owner Full Name"
          value={ownerName}
          onChange={(e) => setOwnerName(e.target.value)}
          required
          className="rounded-[10px] border border-black/[0.1] bg-[#FAFAFC] px-3.5 py-2.5 text-xs"
        />
        <input
          type="email"
          placeholder="Owner Email Address"
          value={ownerEmail}
          onChange={(e) => setOwnerEmail(e.target.value)}
          required
          className="rounded-[10px] border border-black/[0.1] bg-[#FAFAFC] px-3.5 py-2.5 text-xs"
        />
        <input
          type="tel"
          placeholder="Nigerian Phone (+2348064912969)"
          value={ownerPhone}
          onChange={(e) => setOwnerPhone(e.target.value)}
          required
          className="rounded-[10px] border border-black/[0.1] bg-[#FAFAFC] px-3.5 py-2.5 text-xs"
        />
        <input
          type="text"
          placeholder="Abuja District (e.g. Kaura, Wuye, Maitama, Guzape)"
          value={district}
          onChange={(e) => setDistrict(e.target.value)}
          required
          className="rounded-[10px] border border-black/[0.1] bg-[#FAFAFC] px-3.5 py-2.5 text-xs"
        />
        <input
          type="text"
          placeholder="Estate Name (e.g. Prince & Princess Estate)"
          value={estateName}
          onChange={(e) => setEstateName(e.target.value)}
          className="rounded-[10px] border border-black/[0.1] bg-[#FAFAFC] px-3.5 py-2.5 text-xs"
        />
        <div className="grid grid-cols-2 gap-2">
          <select
            aria-label="Property type"
            value={propertyType}
            onChange={(e) =>
              setPropertyType(e.target.value as typeof propertyType)
            }
            className="rounded-[10px] border border-black/[0.1] bg-[#FAFAFC] px-3 py-2.5 text-xs"
          >
            <option value="BUNGALOW">Bungalow</option>
            <option value="DETACHED_HOUSE">Detached House</option>
            <option value="TERRACE">Terrace</option>
            <option value="APARTMENT">Apartment</option>
            <option value="PENTHOUSE">Penthouse</option>
            <option value="COMMERCIAL_BLOCK">Multi-Unit Block</option>
          </select>
          <input
            type="number"
            aria-label="Number of bedrooms"
            min={1}
            max={20}
            value={bedrooms}
            onChange={(e) => setBedrooms(Number(e.target.value) || 1)}
            placeholder="Bedrooms"
            className="rounded-[10px] border border-black/[0.1] bg-[#FAFAFC] px-3 py-2.5 text-xs"
          />
        </div>
        <select
          aria-label="Furnishing status"
          value={furnishingStatus}
          onChange={(e) =>
            setFurnishingStatus(e.target.value as typeof furnishingStatus)
          }
          className="rounded-[10px] border border-black/[0.1] bg-[#FAFAFC] px-3.5 py-2.5 text-xs"
        >
          <option value="FULLY_FURNISHED">Fully Furnished</option>
          <option value="SEMI_FURNISHED">Semi-Furnished</option>
          <option value="UNFURNISHED">Unfurnished</option>
        </select>
        <select
          aria-label="Target management model"
          value={targetManagementModel}
          onChange={(e) =>
            setTargetManagementModel(
              e.target.value as typeof targetManagementModel
            )
          }
          className="rounded-[10px] border border-black/[0.1] bg-[#FAFAFC] px-3.5 py-2.5 text-xs"
        >
          <option value="SHORT_LET_MANAGEMENT">
            Turnkey Short-Let Management
          </option>
          <option value="CORPORATE_FURNISHED_LEASE">
            Corporate Furnished Lease
          </option>
          <option value="FULL_FACILITY_MANAGEMENT">
            Full Facility &amp; Tenant Management
          </option>
        </select>
        <textarea
          rows={3}
          aria-label="Additional property details"
          placeholder="Additional details about your property (power backup, security, target yield)..."
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          className="sm:col-span-2 rounded-[10px] border border-black/[0.1] bg-[#FAFAFC] p-3.5 text-xs"
        />

        {errorMsg ? (
          <p
            role="alert"
            className="sm:col-span-2 text-xs font-medium text-[#DC2626]"
          >
            {errorMsg}
          </p>
        ) : null}

        <div className="sm:col-span-2 flex flex-wrap items-center gap-3">
          <button
            type="submit"
            disabled={isSubmitting}
            className="rounded-full bg-[#1D1D1F] px-6 py-3 text-xs font-semibold text-white hover:bg-black/85 disabled:opacity-50"
          >
            {isSubmitting
              ? 'Submitting Proposal...'
              : 'Submit Property Management Proposal'}
          </button>

          {result ? (
            <a
              href={result.whatsappPartnerUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-full bg-[#10B981] px-5 py-3 text-xs font-semibold text-white"
            >
              <MessageCircle className="h-4 w-4" />
              Ref {result.referenceCode} • Connect with Homes Desk on WhatsApp
            </a>
          ) : null}
        </div>
      </form>
    </div>
  );
}
