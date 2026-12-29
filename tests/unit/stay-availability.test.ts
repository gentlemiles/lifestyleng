import { describe, expect, it } from 'vitest';
import {
  calculateCarBundleEstimate,
  collectPropertyBlockedRanges,
  DEFAULT_STAY_CAR_BUNDLE,
  doesStayBookingBlockDates,
  findAvailableRoomsForRange,
  getBlockedDatesForUnit,
  hasDateRangeConflict,
  isActiveStayHold,
  normalizeStayUnitId,
  rangesOverlapHalfOpen,
  STAY_PAYMENT_HOLD_MS,
  unitsConflict,
  WHOLE_UNIT_ID,
} from '@/lib/stay-availability';
import { SEED_STAY_PROPERTIES } from '@/lib/db/seed-data';
import type { StayBookingRecord, StayManualBlockRecord } from '@/types';

const KAURA = SEED_STAY_PROPERTIES[0]!;

function makeBooking(
  overrides: Partial<StayBookingRecord>
): StayBookingRecord {
  const nowIso = '2026-12-10T10:00:00.000Z';
  return {
    id: 'bk-1',
    bookingReference: 'LNG-STAY-TEST-1',
    propertyId: KAURA.id,
    propertyTitle: KAURA.title,
    unitId: WHOLE_UNIT_ID,
    unitLabel: 'Whole 4-Bedroom Bungalow',
    guestName: 'Test Guest',
    guestEmail: 'guest@example.com',
    guestPhone: '+2348064912969',
    bookingMode: 'SHORT_LET',
    checkInDate: '2026-12-15',
    checkOutDate: '2026-12-20',
    nightsCount: 5,
    guestsCount: 2,
    staySubtotalKobo: 120000000,
    cautionDepositKobo: 5000000,
    totalAmountKobo: 125000000,
    status: 'approved',
    paymentProvider: 'PAYSTACK',
    paymentReference: 'PSTK_LNG-STAY-TEST-1',
    holdExpiresAt: null,
    createdAt: nowIso,
    updatedAt: nowIso,
    ...overrides,
  };
}

describe('Stay Availability, Half-Open Dates, Mutual Exclusion & 20-Min Soft-Holds', () => {
  it('enforces half-open [checkIn, checkOut) logic allowing same-day checkout and check-in', () => {
    // Booking 1 checks out 2026-12-20; Booking 2 checks in 2026-12-20 -> NO overlap
    expect(
      rangesOverlapHalfOpen(
        '2026-12-15',
        '2026-12-20',
        '2026-12-20',
        '2026-12-23'
      )
    ).toBe(false);

    // Adjacent before -> NO overlap
    expect(
      rangesOverlapHalfOpen(
        '2026-12-12',
        '2026-12-15',
        '2026-12-15',
        '2026-12-20'
      )
    ).toBe(false);

    // Overlapping night Dec 19 -> overlap
    expect(
      rangesOverlapHalfOpen(
        '2026-12-15',
        '2026-12-20',
        '2026-12-19',
        '2026-12-22'
      )
    ).toBe(true);
  });

  it('enforces Whole Bungalow <-> 4-Room mutual exclusion accurately', () => {
    expect(unitsConflict(WHOLE_UNIT_ID, 'room-kaura-deluxe-1')).toBe(true);
    expect(unitsConflict('room-kaura-deluxe-1', WHOLE_UNIT_ID)).toBe(true);
    expect(unitsConflict(WHOLE_UNIT_ID, WHOLE_UNIT_ID)).toBe(true);
    expect(unitsConflict('room-kaura-deluxe-1', 'room-kaura-deluxe-1')).toBe(
      true
    );
    expect(unitsConflict('room-kaura-deluxe-1', 'room-kaura-deluxe-2')).toBe(
      false
    );

    // Booking on Deluxe Room 1 blocks Deluxe Room 1 + Whole Bungalow, leaves 3 rooms open
    const singleRoomRanges = collectPropertyBlockedRanges({
      property: { id: KAURA.id, blockedDates: [] },
      bookings: [
        makeBooking({
          unitId: 'room-kaura-deluxe-1',
          unitLabel: 'Deluxe Room 1',
          checkInDate: '2027-01-10',
          checkOutDate: '2027-01-14',
        }),
      ],
    });

    expect(
      hasDateRangeConflict({
        checkIn: '2027-01-11',
        checkOut: '2027-01-13',
        unitId: WHOLE_UNIT_ID,
        blockedRanges: singleRoomRanges,
      }).conflict
    ).toBe(true);

    expect(
      hasDateRangeConflict({
        checkIn: '2027-01-11',
        checkOut: '2027-01-13',
        unitId: 'room-kaura-deluxe-1',
        blockedRanges: singleRoomRanges,
      }).conflict
    ).toBe(true);

    expect(
      hasDateRangeConflict({
        checkIn: '2027-01-11',
        checkOut: '2027-01-13',
        unitId: 'room-kaura-deluxe-2',
        blockedRanges: singleRoomRanges,
      }).conflict
    ).toBe(false);

    const openRooms = findAvailableRoomsForRange({
      property: KAURA,
      checkIn: '2027-01-11',
      checkOut: '2027-01-13',
      blockedRanges: singleRoomRanges,
    });
    expect(openRooms.map((r) => r.id)).toEqual([
      'room-kaura-deluxe-2',
      'room-kaura-double-1',
      'room-kaura-double-2',
    ]);

    // Booking on Whole Bungalow blocks all 4 individual rooms
    const wholeRanges = collectPropertyBlockedRanges({
      property: { id: KAURA.id, blockedDates: [] },
      bookings: [
        makeBooking({
          unitId: WHOLE_UNIT_ID,
          checkInDate: '2027-01-20',
          checkOutDate: '2027-01-24',
        }),
      ],
    });
    expect(
      findAvailableRoomsForRange({
        property: KAURA,
        checkIn: '2027-01-21',
        checkOut: '2027-01-22',
        blockedRanges: wholeRanges,
      })
    ).toHaveLength(0);
  });

  it('blocks dates during active 20-minute Paystack soft-hold and releases automatically at read time upon expiry', () => {
    const startMs = Date.parse('2026-12-10T10:00:00.000Z');
    const holdBooking = makeBooking({
      status: 'pending_payment',
      holdExpiresAt: new Date(startMs + STAY_PAYMENT_HOLD_MS).toISOString(),
    });

    // At minute 10: active hold blocks dates
    const duringHold = new Date(startMs + 10 * 60 * 1000);
    expect(isActiveStayHold(holdBooking, duringHold)).toBe(true);
    expect(doesStayBookingBlockDates(holdBooking, duringHold)).toBe(true);

    const activeRanges = collectPropertyBlockedRanges({
      property: { id: KAURA.id, blockedDates: [] },
      bookings: [holdBooking],
      now: duringHold,
    });
    const { blockedNights } = getBlockedDatesForUnit(
      activeRanges,
      WHOLE_UNIT_ID
    );
    expect(blockedNights.get('2026-12-15')).toBe('held');
    expect(blockedNights.get('2026-12-19')).toBe('held');
    expect(blockedNights.has('2026-12-20')).toBe(false); // Half-open checkout day is free

    // At minute 20 (exact expiry): hold stops blocking immediately at read time
    const atExpiry = new Date(startMs + STAY_PAYMENT_HOLD_MS);
    expect(isActiveStayHold(holdBooking, atExpiry)).toBe(false);
    expect(doesStayBookingBlockDates(holdBooking, atExpiry)).toBe(false);
    expect(
      collectPropertyBlockedRanges({
        property: { id: KAURA.id, blockedDates: [] },
        bookings: [holdBooking],
        now: atExpiry,
      })
    ).toHaveLength(0);
  });

  it('never blocks dates for pending_approval inquiries, cancelled, or expired bookings, while always honoring manual blocks', () => {
    const nonBlocking: StayBookingRecord[] = [
      makeBooking({ id: 'b-pa', status: 'pending_approval' }),
      makeBooking({ id: 'b-can', status: 'cancelled' }),
      makeBooking({ id: 'b-exp', status: 'expired' }),
    ];

    const manualBlock: StayManualBlockRecord = {
      id: 'blk-1',
      propertyId: KAURA.id,
      unitId: 'room-kaura-double-2',
      unitLabel: 'Double Room 2',
      startDate: '2027-03-01',
      endDate: '2027-03-04',
      note: 'Maintenance',
      createdAt: '2026-12-10T10:00:00.000Z',
    };

    const ranges = collectPropertyBlockedRanges({
      property: { id: KAURA.id, blockedDates: [] },
      bookings: nonBlocking,
      manualBlocks: [manualBlock],
    });

    expect(ranges).toHaveLength(1);
    expect(ranges[0]).toEqual({
      checkIn: '2027-03-01',
      checkOut: '2027-03-04',
      unitId: 'room-kaura-double-2',
      reason: 'blocked',
    });
  });

  it('calculates Stay + Car Bundle discount estimates accurately across percentage, fixed NGN, label-only, and disabled modes', () => {
    expect(DEFAULT_STAY_CAR_BUNDLE.enabled).toBe(true);

    // 10% off ₦90,000 (9,000,000 kobo) = -₦9,000 -> ₦81,000
    const pct = calculateCarBundleEstimate({
      baseTotalKobo: 9000000,
      bundle: {
        ...DEFAULT_STAY_CAR_BUNDLE,
        discountType: 'percentage',
        discountValue: 10,
      },
    });
    expect(pct.discountKobo).toBe(900000);
    expect(pct.finalTotalKobo).toBe(8100000);
    expect(pct.badgeText).toContain('10% Off');

    // Fixed ₦15,000 off ₦90,000 = ₦75,000
    const fixed = calculateCarBundleEstimate({
      baseTotalKobo: 9000000,
      bundle: {
        ...DEFAULT_STAY_CAR_BUNDLE,
        discountType: 'fixed_ngn',
        discountValue: 15000,
      },
    });
    expect(fixed.discountKobo).toBe(1500000);
    expect(fixed.finalTotalKobo).toBe(7500000);

    // Label only -> ₦0 discount, badge still shown
    const labelOnly = calculateCarBundleEstimate({
      baseTotalKobo: 9000000,
      bundle: {
        ...DEFAULT_STAY_CAR_BUNDLE,
        discountType: 'label_only',
        discountValue: 0,
      },
    });
    expect(labelOnly.discountKobo).toBe(0);
    expect(labelOnly.finalTotalKobo).toBe(9000000);
    expect(labelOnly.badgeText).toBe('Bundle & Save');

    // Disabled -> ₦0 discount, empty badge
    const disabled = calculateCarBundleEstimate({
      baseTotalKobo: 9000000,
      bundle: { ...DEFAULT_STAY_CAR_BUNDLE, enabled: false },
    });
    expect(disabled.discountKobo).toBe(0);
    expect(disabled.badgeText).toBe('');
  });

  it('normalizes whole-bungalow query aliases to WHOLE_UNIT_ID while preserving room IDs', () => {
    expect(normalizeStayUnitId(undefined)).toBe(WHOLE_UNIT_ID);
    expect(normalizeStayUnitId('')).toBe(WHOLE_UNIT_ID);
    expect(normalizeStayUnitId('whole-bungalow')).toBe(WHOLE_UNIT_ID);
    expect(normalizeStayUnitId('WHOLE_BUNGALOW')).toBe(WHOLE_UNIT_ID);
    expect(normalizeStayUnitId('whole')).toBe(WHOLE_UNIT_ID);
    expect(normalizeStayUnitId('room-kaura-deluxe-1')).toBe(
      'room-kaura-deluxe-1'
    );
  });
});
