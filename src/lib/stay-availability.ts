import type {
  StayBlockReasonCode,
  StayBookingRecord,
  StayCarBundleOfferConfig,
  StayManualBlockRecord,
  StayPropertyView,
} from '@/types';
import { formatKoboToNaira, nairaToKobo } from '@/lib/money';

export const WHOLE_UNIT_ID = 'WHOLE';
export const STAY_PAYMENT_HOLD_MINUTES = 20;
export const STAY_PAYMENT_HOLD_MS = STAY_PAYMENT_HOLD_MINUTES * 60 * 1000;

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 24 * 60 * 60 * 1000;
const LAGOS_UTC_OFFSET_MS = 60 * 60 * 1000;

export const DEFAULT_STAY_CAR_BUNDLE: StayCarBundleOfferConfig = {
  enabled: true,
  badgeLabel: 'Bundle & Save',
  headline: 'Need a car for your stay?',
  subtext:
    'Pair your Prince & Princess Estate stay with airport pickup or chauffeur hire for an exclusive bundle rate.',
  discountType: 'percentage',
  discountValue: 10,
};

export interface PublicBlockedRange {
  checkIn: string;
  checkOut: string;
  unitId: string;
  reason: StayBlockReasonCode;
  expiresAt?: string;
}

const WHOLE_UNIT_ALIASES = new Set([
  'WHOLE',
  'WHOLE-BUNGALOW',
  'WHOLE_BUNGALOW',
  'WHOLE-APARTMENT',
  'WHOLE_APARTMENT',
]);

export function normalizeStayUnitId(unitId?: string | null): string {
  const trimmed = unitId?.trim();
  if (!trimmed || WHOLE_UNIT_ALIASES.has(trimmed.toUpperCase())) {
    return WHOLE_UNIT_ID;
  }
  return trimmed;
}

export function isIsoDateString(value: string): boolean {
  if (!ISO_DATE_RE.test(value)) return false;
  const parts = value.split('-').map(Number);
  const year = parts[0] ?? 0;
  const month = parts[1] ?? 0;
  const day = parts[2] ?? 0;
  const d = new Date(Date.UTC(year, month - 1, day));
  return (
    d.getUTCFullYear() === year &&
    d.getUTCMonth() === month - 1 &&
    d.getUTCDate() === day
  );
}

export function parseIsoDateUtc(dateStr: string): Date {
  if (!isIsoDateString(dateStr)) {
    throw new Error(`Invalid ISO date string: ${dateStr}`);
  }
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y!, m! - 1, d!));
}

export function formatIsoDateUtc(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysIso(dateStr: string, days: number): string {
  const base = parseIsoDateUtc(dateStr);
  return formatIsoDateUtc(new Date(base.getTime() + days * DAY_MS));
}

export function diffDaysIso(startDate: string, endDate: string): number {
  const start = parseIsoDateUtc(startDate).getTime();
  const end = parseIsoDateUtc(endDate).getTime();
  return Math.round((end - start) / DAY_MS);
}

// Africa/Lagos is permanently UTC+1 (no DST)
export function getTodayLagosIso(now: Date = new Date()): string {
  const lagosTime = new Date(now.getTime() + LAGOS_UTC_OFFSET_MS);
  return formatIsoDateUtc(lagosTime);
}

// Half-open [start, end): a guest checking out on Dec 20 frees Dec 20 for the next check-in
export function rangesOverlapHalfOpen(
  startA: string,
  endA: string,
  startB: string,
  endB: string
): boolean {
  if (!isIsoDateString(startA) || !isIsoDateString(endA)) return false;
  if (!isIsoDateString(startB) || !isIsoDateString(endB)) return false;
  if (startA >= endA || startB >= endB) return false;
  return startA < endB && startB < endA;
}

export function expandRangeNights(startDate: string, endDate: string): string[] {
  if (!isIsoDateString(startDate) || !isIsoDateString(endDate)) return [];
  const nights = diffDaysIso(startDate, endDate);
  if (nights <= 0) return [];
  const out: string[] = [];
  for (let i = 0; i < nights; i += 1) {
    out.push(addDaysIso(startDate, i));
  }
  return out;
}

export function unitsConflict(
  unitA?: string | null,
  unitB?: string | null
): boolean {
  const a = normalizeStayUnitId(unitA);
  const b = normalizeStayUnitId(unitB);
  if (a === WHOLE_UNIT_ID || b === WHOLE_UNIT_ID) {
    return true;
  }
  return a === b;
}

export function isActiveStayHold(
  booking: Pick<StayBookingRecord, 'status' | 'holdExpiresAt'>,
  now: Date = new Date()
): boolean {
  if (booking.status !== 'pending_payment' || !booking.holdExpiresAt) {
    return false;
  }
  const expiresMs = Date.parse(booking.holdExpiresAt);
  if (Number.isNaN(expiresMs)) return false;
  return expiresMs > now.getTime();
}

export function doesStayBookingBlockDates(
  booking: Pick<StayBookingRecord, 'status' | 'holdExpiresAt'>,
  now: Date = new Date()
): boolean {
  if (booking.status === 'approved') {
    return true;
  }
  if (booking.status === 'pending_payment') {
    return isActiveStayHold(booking, now);
  }
  return false;
}

export function collectPropertyBlockedRanges(params: {
  property: Pick<StayPropertyView, 'id' | 'blockedDates'>;
  bookings?: ReadonlyArray<StayBookingRecord>;
  manualBlocks?: ReadonlyArray<StayManualBlockRecord>;
  now?: Date;
  excludeBookingId?: string;
}): PublicBlockedRange[] {
  const now = params.now ?? new Date();
  const ranges: PublicBlockedRange[] = [];

  for (const entry of params.property.blockedDates ?? []) {
    if (isIsoDateString(entry.startDate) && isIsoDateString(entry.endDate)) {
      ranges.push({
        checkIn: entry.startDate,
        checkOut: entry.endDate,
        unitId: normalizeStayUnitId(entry.unitId),
        reason:
          entry.reason === 'CONFIRMED_GUEST_STAY' ? 'booked' : 'blocked',
      });
    }
  }

  for (const block of params.manualBlocks ?? []) {
    if (
      block.propertyId === params.property.id &&
      isIsoDateString(block.startDate) &&
      isIsoDateString(block.endDate)
    ) {
      ranges.push({
        checkIn: block.startDate,
        checkOut: block.endDate,
        unitId: normalizeStayUnitId(block.unitId),
        reason: 'blocked',
      });
    }
  }

  for (const booking of params.bookings ?? []) {
    if (booking.propertyId !== params.property.id) continue;
    if (params.excludeBookingId && booking.id === params.excludeBookingId) {
      continue;
    }
    if (!doesStayBookingBlockDates(booking, now)) continue;
    if (
      !isIsoDateString(booking.checkInDate) ||
      !isIsoDateString(booking.checkOutDate)
    ) {
      continue;
    }

    ranges.push({
      checkIn: booking.checkInDate,
      checkOut: booking.checkOutDate,
      unitId: normalizeStayUnitId(booking.unitId),
      reason: booking.status === 'pending_payment' ? 'held' : 'booked',
      ...(booking.status === 'pending_payment' && booking.holdExpiresAt
        ? { expiresAt: booking.holdExpiresAt }
        : {}),
    });
  }

  return ranges;
}

export interface UnitBlockedCalendar {
  ranges: PublicBlockedRange[];
  blockedNights: Map<string, StayBlockReasonCode>;
}

const REASON_PRIORITY: Record<StayBlockReasonCode, number> = {
  booked: 3,
  blocked: 2,
  held: 1,
};

export function getBlockedDatesForUnit(
  allRanges: ReadonlyArray<PublicBlockedRange>,
  targetUnitId?: string | null
): UnitBlockedCalendar {
  const unit = normalizeStayUnitId(targetUnitId);
  const ranges = allRanges.filter((r) => unitsConflict(r.unitId, unit));
  const blockedNights = new Map<string, StayBlockReasonCode>();

  for (const range of ranges) {
    const nights = expandRangeNights(range.checkIn, range.checkOut);
    for (const night of nights) {
      const existing = blockedNights.get(night);
      if (
        !existing ||
        REASON_PRIORITY[range.reason] > REASON_PRIORITY[existing]
      ) {
        blockedNights.set(night, range.reason);
      }
    }
  }

  return { ranges, blockedNights };
}

export interface DateRangeConflictResult {
  conflict: boolean;
  conflictingRanges: PublicBlockedRange[];
  reason: StayBlockReasonCode | null;
}

export function hasDateRangeConflict(params: {
  checkIn: string;
  checkOut: string;
  unitId?: string | null;
  blockedRanges: ReadonlyArray<PublicBlockedRange>;
}): DateRangeConflictResult {
  const unit = normalizeStayUnitId(params.unitId);
  const conflictingRanges = params.blockedRanges.filter(
    (r) =>
      unitsConflict(r.unitId, unit) &&
      rangesOverlapHalfOpen(params.checkIn, params.checkOut, r.checkIn, r.checkOut)
  );

  if (conflictingRanges.length === 0) {
    return { conflict: false, conflictingRanges: [], reason: null };
  }

  const topReason = conflictingRanges.reduce<StayBlockReasonCode>(
    (acc, curr) =>
      REASON_PRIORITY[curr.reason] > REASON_PRIORITY[acc] ? curr.reason : acc,
    conflictingRanges[0]!.reason
  );

  return {
    conflict: true,
    conflictingRanges,
    reason: topReason,
  };
}

export function findAvailableRoomsForRange(params: {
  property: Pick<StayPropertyView, 'rooms'>;
  checkIn: string;
  checkOut: string;
  blockedRanges: ReadonlyArray<PublicBlockedRange>;
}): StayPropertyView['rooms'] {
  if (!isIsoDateString(params.checkIn) || !isIsoDateString(params.checkOut)) {
    return [];
  }
  if (params.checkIn >= params.checkOut) return [];
  return params.property.rooms.filter(
    (room) =>
      !hasDateRangeConflict({
        checkIn: params.checkIn,
        checkOut: params.checkOut,
        unitId: room.id,
        blockedRanges: params.blockedRanges,
      }).conflict
  );
}

export interface CarBundleEstimate {
  baseTotalKobo: number;
  discountKobo: number;
  finalTotalKobo: number;
  badgeText: string;
  discountSummary: string | null;
}

export function calculateCarBundleEstimate(params: {
  baseTotalKobo: number;
  bundle: StayCarBundleOfferConfig;
}): CarBundleEstimate {
  const baseTotalKobo = Math.max(0, Math.round(params.baseTotalKobo));
  if (!params.bundle.enabled) {
    return {
      baseTotalKobo,
      discountKobo: 0,
      finalTotalKobo: baseTotalKobo,
      badgeText: '',
      discountSummary: null,
    };
  }

  const value = Number.isFinite(params.bundle.discountValue)
    ? Math.max(0, params.bundle.discountValue)
    : 0;

  if (params.bundle.discountType === 'percentage' && value > 0) {
    const pct = Math.min(80, Math.round(value));
    const discountKobo = Math.round((baseTotalKobo * pct) / 100);
    return {
      baseTotalKobo,
      discountKobo,
      finalTotalKobo: Math.max(0, baseTotalKobo - discountKobo),
      badgeText: `${params.bundle.badgeLabel} • ${pct}% Off`,
      discountSummary: `Est. ${pct}% Stay Bundle savings (-${formatKoboToNaira(discountKobo)})`,
    };
  }

  if (params.bundle.discountType === 'fixed_ngn' && value > 0) {
    const rawDiscount = nairaToKobo(Math.round(value));
    const discountKobo = Math.min(baseTotalKobo, rawDiscount);
    return {
      baseTotalKobo,
      discountKobo,
      finalTotalKobo: Math.max(0, baseTotalKobo - discountKobo),
      badgeText: `${params.bundle.badgeLabel} • Save ${formatKoboToNaira(rawDiscount)}`,
      discountSummary: `Est. Stay Bundle discount (-${formatKoboToNaira(discountKobo)})`,
    };
  }

  return {
    baseTotalKobo,
    discountKobo: 0,
    finalTotalKobo: baseTotalKobo,
    badgeText: params.bundle.badgeLabel,
    discountSummary: params.bundle.badgeLabel,
  };
}
