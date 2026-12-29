import crypto from 'node:crypto';
import { revalidatePath, revalidateTag } from 'next/cache';
import { and, eq, lte } from 'drizzle-orm';
import type postgres from 'postgres';
import { db } from '@/lib/db';
import {
  carHireBookings as carHireBookingsTable,
  stayBlockedDates as stayBlockedDatesTable,
  stayBookings as stayBookingsTable,
} from '@/lib/db/schema';
import {
  SEED_FLEET_VEHICLES,
  SEED_STAY_PROPERTIES,
} from '@/lib/db/seed-data';
import {
  collectPropertyBlockedRanges,
  DEFAULT_STAY_CAR_BUNDLE,
  findAvailableRoomsForRange,
  getBlockedDatesForUnit,
  hasDateRangeConflict,
  isActiveStayHold,
  normalizeStayUnitId,
  parseIsoDateUtc,
  STAY_PAYMENT_HOLD_MS,
  WHOLE_UNIT_ID,
  type PublicBlockedRange,
} from '@/lib/stay-availability';
import {
  calculateCarHireQuote,
  getServiceTypeDisplayLabel,
  isAirportService,
} from '@/lib/car-hire-pricing';
import { calculateStayQuoteKobo, formatKoboToNaira } from '@/lib/money';
import { evaluateCarHireLeadTime, generateReferenceCode } from '@/lib/utils';
import { WhatsAppTemplates } from '@/lib/whatsapp';
import {
  invalidateCmsStoreCache,
  isPostgresPersistenceEnabled,
  mutateCmsStoreAtomic,
  readCmsStoreCachedWithMetaAsync,
  type CmsDatabaseState,
} from '@/server/services/cms-store';
import type {
  CarHireBookingRecord,
  CarHireBookingStatus,
  CarHireServiceType,
  StayBookingMode,
  StayBookingRecord,
  StayManualBlockRecord,
  StayPropertyView,
} from '@/types';

function safeRevalidateStaysAndLogistics(): void {
  invalidateCmsStoreCache();
  try {
    revalidatePath('/');
    revalidatePath('/stays');
    revalidatePath('/stays/[slug]', 'page');
    revalidatePath('/car-hire');
    revalidatePath('/car-hire/[slug]', 'page');
    revalidatePath('/booking-form');
    revalidatePath('/admin/stays');
    revalidatePath('/admin/logistics');
    revalidateTag('cms-state');
    revalidateTag('catalog');
    revalidateTag('stays-availability');
    revalidateTag('admin-car-hire');
  } catch {
    // No-op outside Next.js request context (e.g. Vitest)
  }
}

function resolvePropertyFromStore(
  store: CmsDatabaseState,
  identifier: { propertyId?: string; propertySlug?: string }
): StayPropertyView | null {
  if (identifier.propertyId) {
    return (
      store.stayProperties.find((p) => p.id === identifier.propertyId) ??
      SEED_STAY_PROPERTIES.find((p) => p.id === identifier.propertyId) ??
      null
    );
  }
  if (identifier.propertySlug) {
    return (
      store.stayProperties.find((p) => p.slug === identifier.propertySlug) ??
      SEED_STAY_PROPERTIES.find((p) => p.slug === identifier.propertySlug) ??
      null
    );
  }
  return (
    store.stayProperties.find((p) => p.isFlagship) ??
    store.stayProperties[0] ??
    SEED_STAY_PROPERTIES[0] ??
    null
  );
}

function getUnitDisplayLabel(
  property: StayPropertyView,
  unitId: string
): string {
  if (unitId === WHOLE_UNIT_ID) {
    return property.title.toLowerCase().includes('bungalow')
      ? 'Whole 4-Bedroom Bungalow'
      : 'Whole Apartment';
  }
  const room = property.rooms.find((r) => r.id === unitId);
  return room ? room.name : unitId;
}

function mapStayStatusToDbEnum(
  status: StayBookingRecord['status']
): 'PENDING_PAYMENT' | 'PENDING_APPROVAL' | 'APPROVED' | 'CANCELLED' | 'EXPIRED' {
  switch (status) {
    case 'pending_payment':
      return 'PENDING_PAYMENT';
    case 'approved':
      return 'APPROVED';
    case 'cancelled':
      return 'CANCELLED';
    case 'expired':
      return 'EXPIRED';
    default:
      return 'PENDING_APPROVAL';
  }
}

async function upsertStayBookingInTx(
  tx: postgres.TransactionSql,
  property: StayPropertyView,
  record: StayBookingRecord
): Promise<void> {
  await tx`
    INSERT INTO stay_properties (
      id, slug, title, subtitle, category, district, estate_name, address,
      bedrooms, bathrooms, max_guests, living_room_size_sqm, default_ensuite_size_sqm,
      nightly_rate_kobo, weekly_rate_kobo, monthly_rate_kobo, caution_deposit_kobo,
      about_intro, our_promise, amenity_groups, rooms, amenities, images, is_flagship, is_active
    ) VALUES (
      ${property.id}::uuid,
      ${property.slug},
      ${property.title},
      ${property.subtitle ?? ''},
      ${property.category ?? 'Short-Let Bungalow'},
      ${property.district ?? 'Kaura District'},
      ${property.estateName ?? 'Prince & Princess Estate'},
      ${property.address ?? ''},
      ${property.bedrooms ?? 4},
      ${property.bathrooms ?? 4},
      ${property.maxGuests ?? 8},
      ${property.livingRoomSizeSqm ?? 22},
      ${property.defaultEnsuiteSizeSqm ?? 3},
      ${property.nightlyRateKobo ?? 24000000},
      ${property.weeklyRateKobo ?? 150000000},
      ${property.monthlyRateKobo ?? 520000000},
      ${property.cautionDepositKobo ?? 5000000},
      ${property.aboutIntro ?? ''},
      ${property.ourPromise ?? ''},
      ${JSON.stringify(property.amenityGroups ?? [])}::jsonb,
      ${JSON.stringify(property.rooms ?? [])}::jsonb,
      ${JSON.stringify(property.amenities ?? [])}::jsonb,
      ${JSON.stringify(property.images ?? [])}::jsonb,
      ${Boolean(property.isFlagship)},
      true
    )
    ON CONFLICT DO NOTHING
  `;

  await tx`
    INSERT INTO stay_bookings (
      id, booking_reference, property_id, room_id, room_name,
      guest_name, guest_email, guest_phone, booking_mode,
      check_in_date, check_out_date, nights_count, guests_count,
      stay_subtotal_kobo, caution_deposit_kobo, total_amount_kobo,
      status, hold_expires_at, special_requests, payment_reference, updated_at
    ) VALUES (
      ${record.id}::uuid,
      ${record.bookingReference},
      ${record.propertyId}::uuid,
      ${record.unitId === WHOLE_UNIT_ID ? null : record.unitId},
      ${record.unitLabel ?? null},
      ${record.guestName},
      ${record.guestEmail},
      ${record.guestPhone},
      ${record.bookingMode}::stay_booking_mode,
      ${parseIsoDateUtc(record.checkInDate).toISOString()}::timestamptz,
      ${parseIsoDateUtc(record.checkOutDate).toISOString()}::timestamptz,
      ${record.nightsCount},
      ${record.guestsCount},
      ${record.staySubtotalKobo},
      ${record.cautionDepositKobo},
      ${record.totalAmountKobo},
      ${mapStayStatusToDbEnum(record.status)}::stay_booking_status,
      ${record.holdExpiresAt ? new Date(record.holdExpiresAt).toISOString() : null}::timestamptz,
      ${record.specialRequests ?? null},
      ${record.paymentReference ?? null},
      ${new Date(record.updatedAt).toISOString()}::timestamptz
    )
    ON CONFLICT (booking_reference) DO UPDATE SET
      status = EXCLUDED.status,
      hold_expires_at = EXCLUDED.hold_expires_at,
      payment_reference = EXCLUDED.payment_reference,
      updated_at = EXCLUDED.updated_at
  `;
}

async function syncManualBlockToRelationalDb(
  block: StayManualBlockRecord
): Promise<void> {
  if (!isPostgresPersistenceEnabled()) return;
  try {
    await db
      .insert(stayBlockedDatesTable)
      .values({
        id: block.id,
        propertyId: block.propertyId,
        roomId: block.unitId === WHOLE_UNIT_ID ? null : block.unitId,
        startDate: parseIsoDateUtc(block.startDate),
        endDate: parseIsoDateUtc(block.endDate),
        reason: 'ADMIN_MANUAL_BLOCK',
        note: block.note,
      })
      .onConflictDoNothing();
  } catch {
    // Non-fatal if relational schema is pending `pnpm db:push`
  }
}

async function deleteManualBlockFromRelationalDb(blockId: string): Promise<void> {
  if (!isPostgresPersistenceEnabled()) return;
  try {
    await db
      .delete(stayBlockedDatesTable)
      .where(eq(stayBlockedDatesTable.id, blockId));
  } catch {
    // Non-fatal if relational row does not exist
  }
}

async function syncCarHireToRelationalDb(
  record: CarHireBookingRecord
): Promise<void> {
  if (!isPostgresPersistenceEnabled()) return;
  try {
    await db
      .insert(carHireBookingsTable)
      .values({
        id: record.id,
        bookingReference: record.bookingReference,
        vehicleId: record.vehicleId,
        customerName: record.customerName,
        customerPhone: record.customerPhone,
        customerEmail: record.customerEmail ?? null,
        serviceType: record.serviceType,
        durationMode: record.durationMode,
        hoursOrDays: record.hoursOrDays,
        pickupLocation: record.pickupLocation,
        destinationLocation: record.destinationLocation,
        destinationState: record.destinationState,
        pickupTimestamp: new Date(record.pickupTimestamp),
        flightNumber: record.flightNumber ?? null,
        isUnderTwoHoursNotice: record.isUnderTwoHoursNotice,
        pricingMode: record.pricingMode,
        interstateRoute: record.interstateRoute ?? null,
        estimatedTotalKobo: record.finalEstimatedTotalKobo,
        isStayBundle: record.isStayBundle,
        linkedStayCheckIn: record.linkedStayCheckIn ?? null,
        linkedStayCheckOut: record.linkedStayCheckOut ?? null,
        bundleDiscountLabel: record.bundleDiscountLabel ?? null,
        status: record.status.toUpperCase(),
        notes: record.notes ?? null,
      })
      .onConflictDoUpdate({
        target: carHireBookingsTable.bookingReference,
        set: {
          status: record.status.toUpperCase(),
        },
      });
  } catch {
    // Non-fatal if relational schema is pending `pnpm db:push`
  }
}

export interface PublicStayAvailabilityResponse {
  propertyId: string;
  propertySlug: string;
  unitId: string;
  blockedRanges: PublicBlockedRange[];
  unitBlockedRanges: PublicBlockedRange[];
  generatedAt: string;
}

export async function getPublicStayAvailabilityWithMeta(params: {
  propertyId?: string;
  propertySlug?: string;
  unitId?: string;
  now?: Date;
}): Promise<{
  availability: PublicStayAvailabilityResponse;
  cacheHit: boolean;
  dbReadCount: number;
} | null> {
  const { state: store, cacheHit, dbReadCount } =
    await readCmsStoreCachedWithMetaAsync();
  const property = resolvePropertyFromStore(store, params);
  if (!property) return null;

  const now = params.now ?? new Date();
  const unitId = normalizeStayUnitId(params.unitId);
  const blockedRanges = collectPropertyBlockedRanges({
    property,
    bookings: store.stayBookings ?? [],
    manualBlocks: store.stayManualBlocks ?? [],
    now,
  });

  const { ranges: unitBlockedRanges } = getBlockedDatesForUnit(
    blockedRanges,
    unitId
  );

  return {
    availability: {
      propertyId: property.id,
      propertySlug: property.slug,
      unitId,
      blockedRanges,
      unitBlockedRanges,
      generatedAt: now.toISOString(),
    },
    cacheHit,
    dbReadCount,
  };
}

export async function getPublicStayAvailability(params: {
  propertyId?: string;
  propertySlug?: string;
  unitId?: string;
  now?: Date;
}): Promise<PublicStayAvailabilityResponse | null> {
  const res = await getPublicStayAvailabilityWithMeta(params);
  return res ? res.availability : null;
}

export interface CreateStayBookingInput {
  propertyId: string;
  roomId?: string;
  guestName: string;
  guestEmail: string;
  guestPhone: string;
  bookingMode: StayBookingMode;
  checkInDate: string;
  checkOutDate: string;
  guestsCount: number;
  specialRequests?: string;
  paymentProvider?: 'WHATSAPP_INQUIRY' | 'PAYSTACK';
}

export type CreateStayBookingResult =
  | {
      ok: true;
      booking: StayBookingRecord;
      whatsappConfirmUrl: string;
      holdMinutes: number | null;
    }
  | {
      ok: false;
      status: 400 | 404 | 409;
      code:
        | 'ERR_NOT_FOUND'
        | 'ERR_VALIDATION_FAILED'
        | 'ERR_STAY_DATES_UNAVAILABLE';
      message: string;
      suggestedRoomNames?: string[];
    };

export async function createStayBookingOrHold(
  input: CreateStayBookingInput,
  now: Date = new Date()
): Promise<CreateStayBookingResult> {
  let matchedProperty: StayPropertyView | null = null;

  const result = await mutateCmsStoreAtomic<CreateStayBookingResult>(
    (store) => {
      const property =
        store.stayProperties.find((p) => p.id === input.propertyId) ??
        SEED_STAY_PROPERTIES.find((p) => p.id === input.propertyId) ??
        store.stayProperties[0] ??
        SEED_STAY_PROPERTIES[0];

      if (!property) {
        return {
          ok: false,
          status: 404,
          code: 'ERR_NOT_FOUND',
          message: 'Selected short-let property was not found.',
        };
      }
      matchedProperty = property;

      const selectedRoom = input.roomId
        ? (property.rooms.find((r) => r.id === input.roomId) ?? null)
        : null;

      if (input.roomId && !selectedRoom) {
        return {
          ok: false,
          status: 400,
          code: 'ERR_VALIDATION_FAILED',
          message: 'Selected room option does not exist on this property.',
        };
      }

      const unitId = selectedRoom ? selectedRoom.id : WHOLE_UNIT_ID;
      const unitLabel = getUnitDisplayLabel(property, unitId);

      const maxGuestsAllowed = selectedRoom
        ? selectedRoom.occupancy
        : property.maxGuests;

      if (input.guestsCount > maxGuestsAllowed) {
        return {
          ok: false,
          status: 400,
          code: 'ERR_VALIDATION_FAILED',
          message: `Maximum capacity for ${unitLabel} is ${maxGuestsAllowed} guest(s).`,
        };
      }

      const blockedRanges = collectPropertyBlockedRanges({
        property,
        bookings: store.stayBookings ?? [],
        manualBlocks: store.stayManualBlocks ?? [],
        now,
      });

      const conflictCheck = hasDateRangeConflict({
        checkIn: input.checkInDate,
        checkOut: input.checkOutDate,
        unitId,
        blockedRanges,
      });

      if (conflictCheck.conflict) {
        const availableRooms =
          unitId === WHOLE_UNIT_ID
            ? findAvailableRoomsForRange({
                property,
                checkIn: input.checkInDate,
                checkOut: input.checkOutDate,
                blockedRanges,
              })
            : [];

        const reasonPrefix =
          conflictCheck.reason === 'held'
            ? 'Another guest currently has a temporary checkout hold on these dates.'
            : 'Selected dates overlap with an existing booking or blocked period.';

        const suggestion =
          availableRooms.length > 0
            ? ` Individual room(s) still available for those dates: ${availableRooms
                .map((r) => r.name)
                .join(', ')}.`
            : ' Please choose alternative dates.';

        return {
          ok: false,
          status: 409,
          code: 'ERR_STAY_DATES_UNAVAILABLE',
          message: `${reasonPrefix}${suggestion}`,
          suggestedRoomNames: availableRooms.map((r) => r.name),
        };
      }

      const nightlyRateKobo = selectedRoom
        ? selectedRoom.nightlyRateKobo
        : property.nightlyRateKobo;
      const weeklyRateKobo = selectedRoom
        ? selectedRoom.nightlyRateKobo * 7
        : property.weeklyRateKobo;
      const monthlyRateKobo = selectedRoom
        ? selectedRoom.nightlyRateKobo * 28
        : property.monthlyRateKobo;

      const quote = calculateStayQuoteKobo({
        checkInDate: input.checkInDate,
        checkOutDate: input.checkOutDate,
        bookingMode: input.bookingMode,
        nightlyRateKobo,
        weeklyRateKobo,
        monthlyRateKobo,
        cautionDepositKobo: property.cautionDepositKobo,
      });

      const paymentProvider = input.paymentProvider ?? 'WHATSAPP_INQUIRY';
      const isPaystackHold = paymentProvider === 'PAYSTACK';
      const bookingReference = generateReferenceCode('STAY');
      const paymentReference = isPaystackHold
        ? `PSTK_${bookingReference}`
        : null;
      const holdExpiresAt = isPaystackHold
        ? new Date(now.getTime() + STAY_PAYMENT_HOLD_MS).toISOString()
        : null;
      const nowIso = now.toISOString();

      const booking: StayBookingRecord = {
        id: crypto.randomUUID(),
        bookingReference,
        propertyId: property.id,
        propertyTitle: property.title,
        unitId,
        unitLabel,
        guestName: input.guestName,
        guestEmail: input.guestEmail,
        guestPhone: input.guestPhone,
        bookingMode: input.bookingMode,
        checkInDate: input.checkInDate,
        checkOutDate: input.checkOutDate,
        nightsCount: quote.nightsCount,
        guestsCount: input.guestsCount,
        staySubtotalKobo: quote.staySubtotalKobo,
        cautionDepositKobo: quote.cautionDepositKobo,
        totalAmountKobo: quote.totalAmountKobo,
        status: isPaystackHold ? 'pending_payment' : 'pending_approval',
        paymentProvider,
        paymentReference,
        holdExpiresAt,
        specialRequests: input.specialRequests,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      store.stayBookings = [booking, ...(store.stayBookings ?? [])];

      const propertyDescriptor = selectedRoom
        ? `${property.title} — ${selectedRoom.name} (${property.estateName}, ${property.district})`
        : `${property.title} (${property.estateName}, ${property.district})`;

      const whatsappConfirmUrl = WhatsAppTemplates.stayReservation({
        ref: bookingReference,
        property: propertyDescriptor,
        mode:
          input.bookingMode === 'FURNISHED_ACCOMMODATION'
            ? `Extended Furnished Stay (${quote.appliedTier})`
            : `Short-Let Stay (${quote.nightsCount} nights)`,
        checkIn: input.checkInDate,
        checkOut: input.checkOutDate,
        guests: input.guestsCount,
        totalFormatted: formatKoboToNaira(quote.totalAmountKobo),
      });

      return {
        ok: true,
        booking,
        whatsappConfirmUrl,
        holdMinutes: isPaystackHold ? 20 : null,
      };
    },
    {
      propertyLockId: input.propertyId,
      strictPostgres: true,
      fastRejectOnFreshSnapshot: true,
      shouldPersist: (outcome) => outcome.ok,
      onCommittedTx: async (tx, outcome) => {
        if (outcome.ok && matchedProperty) {
          try {
            await tx.savepoint(async (sp) => {
              await upsertStayBookingInTx(sp, matchedProperty!, outcome.booking);
            });
          } catch (err) {
            console.error('[stay_bookings] relational sync failed inside savepoint:', err);
          }
        }
      },
    }
  );

  if (result.ok) {
    safeRevalidateStaysAndLogistics();
  }

  return result;
}

export async function confirmStayPaymentByReference(params: {
  reference: string;
  amountPaidKobo?: number;
  now?: Date;
}): Promise<{
  found: boolean;
  promoted: boolean;
  booking: StayBookingRecord | null;
  error?: string;
}> {
  const now = params.now ?? new Date();
  const cleanRef = params.reference.trim();
  if (!cleanRef) {
    return { found: false, promoted: false, booking: null };
  }

  const outcome = await mutateCmsStoreAtomic<{
    found: boolean;
    promoted: boolean;
    booking: StayBookingRecord | null;
    error?: string;
  }>((store) => {
    const bookings = store.stayBookings ?? [];
    const idx = bookings.findIndex(
      (b) => b.paymentReference === cleanRef || b.bookingReference === cleanRef
    );
    if (idx < 0) {
      return { found: false, promoted: false, booking: null };
    }

    const booking = bookings[idx]!;
    if (booking.status === 'approved') {
      return { found: true, promoted: false, booking };
    }

    if (
      typeof params.amountPaidKobo === 'number' &&
      params.amountPaidKobo < booking.totalAmountKobo
    ) {
      return {
        found: true,
        promoted: false,
        booking,
        error: 'Payment amount does not match booking total.',
      };
    }

    const updated: StayBookingRecord = {
      ...booking,
      status: 'approved',
      holdExpiresAt: null,
      updatedAt: now.toISOString(),
    };
    bookings[idx] = updated;
    store.stayBookings = bookings;

    return { found: true, promoted: true, booking: updated };
  }, {
    strictPostgres: true,
    shouldPersist: (res) => res.promoted,
    onCommittedTx: async (tx, res, nextState) => {
      if (!res.promoted || !res.booking) return;
      const prop = resolvePropertyFromStore(nextState, {
        propertyId: res.booking.propertyId,
      });
      if (!prop) return;
      try {
        await tx.savepoint(async (sp) => {
          await upsertStayBookingInTx(sp, prop, res.booking!);
        });
      } catch {
        // Non-fatal if relational schema is pending `pnpm db:push`
      }
    },
  });

  if (outcome.booking && outcome.promoted) {
    safeRevalidateStaysAndLogistics();
  }

  return outcome;
}

export async function releaseExpiredStayHolds(
  now: Date = new Date()
): Promise<{ releasedStayHolds: number }> {
  const releasedIds: string[] = [];

  const releasedStayHolds = await mutateCmsStoreAtomic<number>((store) => {
    const bookings = store.stayBookings ?? [];
    let count = 0;

    for (let i = 0; i < bookings.length; i += 1) {
      const b = bookings[i]!;
      if (b.status === 'pending_payment' && !isActiveStayHold(b, now)) {
        bookings[i] = {
          ...b,
          status: 'expired',
          updatedAt: now.toISOString(),
        };
        releasedIds.push(b.id);
        count += 1;
      }
    }

    store.stayBookings = bookings;
    return count;
  }, {
    strictPostgres: true,
    shouldPersist: (count) => count > 0,
    onCommittedTx: async (tx) => {
      try {
        await tx.savepoint(async (sp) => {
          await sp`
            UPDATE stay_bookings
            SET status = 'EXPIRED', updated_at = ${now.toISOString()}::timestamptz
            WHERE status = 'PENDING_PAYMENT' AND hold_expires_at <= ${now.toISOString()}::timestamptz
          `;
        });
      } catch {
        // Non-fatal if relational schema is pending `pnpm db:push`
      }
    },
  });

  if (releasedStayHolds === 0 && isPostgresPersistenceEnabled()) {
    try {
      await db
        .update(stayBookingsTable)
        .set({ status: 'EXPIRED', updatedAt: now })
        .where(
          and(
            eq(stayBookingsTable.status, 'PENDING_PAYMENT'),
            lte(stayBookingsTable.holdExpiresAt, now)
          )
        );
    } catch {
      // Non-fatal if relational schema has not received `pnpm db:push` yet
    }
  }

  if (releasedStayHolds > 0) {
    safeRevalidateStaysAndLogistics();
  }

  return { releasedStayHolds };
}

export async function approveStayBookingAdmin(
  bookingId: string,
  now: Date = new Date()
): Promise<
  | { ok: true; booking: StayBookingRecord }
  | { ok: false; code: 'ERR_NOT_FOUND' | 'ERR_STAY_DATES_UNAVAILABLE'; message: string }
> {
  const outcome = await mutateCmsStoreAtomic<
    | { ok: true; booking: StayBookingRecord }
    | { ok: false; code: 'ERR_NOT_FOUND' | 'ERR_STAY_DATES_UNAVAILABLE'; message: string }
  >((store) => {
    const bookings = store.stayBookings ?? [];
    const idx = bookings.findIndex((b) => b.id === bookingId);
    if (idx < 0) {
      return {
        ok: false,
        code: 'ERR_NOT_FOUND',
        message: 'Stay booking request not found.',
      };
    }

    const target = bookings[idx]!;
    if (target.status === 'approved') {
      return { ok: true, booking: target };
    }

    const property = resolvePropertyFromStore(store, {
      propertyId: target.propertyId,
    });
    if (!property) {
      return {
        ok: false,
        code: 'ERR_NOT_FOUND',
        message: 'Property linked to this booking no longer exists.',
      };
    }

    const blockedRanges = collectPropertyBlockedRanges({
      property,
      bookings,
      manualBlocks: store.stayManualBlocks ?? [],
      now,
      excludeBookingId: target.id,
    });

    const conflict = hasDateRangeConflict({
      checkIn: target.checkInDate,
      checkOut: target.checkOutDate,
      unitId: target.unitId,
      blockedRanges,
    });

    if (conflict.conflict) {
      return {
        ok: false,
        code: 'ERR_STAY_DATES_UNAVAILABLE',
        message:
          conflict.reason === 'held'
            ? 'Cannot approve: another guest has an active 20-minute Paystack checkout hold on overlapping dates.'
            : 'Cannot approve: overlapping dates are already approved or manually blocked for this unit or the Whole Bungalow.',
      };
    }

    const approved: StayBookingRecord = {
      ...target,
      status: 'approved',
      holdExpiresAt: null,
      updatedAt: now.toISOString(),
    };
    bookings[idx] = approved;
    store.stayBookings = bookings;
    return { ok: true, booking: approved };
  }, {
    strictPostgres: true,
    shouldPersist: (res) => res.ok,
    onCommittedTx: async (tx, res, nextState) => {
      if (!res.ok) return;
      const prop = resolvePropertyFromStore(nextState, {
        propertyId: res.booking.propertyId,
      });
      if (!prop) return;
      try {
        await tx.savepoint(async (sp) => {
          await upsertStayBookingInTx(sp, prop, res.booking);
        });
      } catch {
        // Non-fatal if relational schema is pending `pnpm db:push`
      }
    },
  });

  if (outcome.ok) {
    safeRevalidateStaysAndLogistics();
  }

  return outcome;
}

export async function rejectOrCancelStayBookingAdmin(
  bookingId: string,
  now: Date = new Date()
): Promise<
  | { ok: true; booking: StayBookingRecord }
  | { ok: false; code: 'ERR_NOT_FOUND'; message: string }
> {
  const outcome = await mutateCmsStoreAtomic<
    | { ok: true; booking: StayBookingRecord }
    | { ok: false; code: 'ERR_NOT_FOUND'; message: string }
  >((store) => {
    const bookings = store.stayBookings ?? [];
    const idx = bookings.findIndex((b) => b.id === bookingId);
    if (idx < 0) {
      return {
        ok: false,
        code: 'ERR_NOT_FOUND',
        message: 'Stay booking request not found.',
      };
    }
    const cancelled: StayBookingRecord = {
      ...bookings[idx]!,
      status: 'cancelled',
      holdExpiresAt: null,
      updatedAt: now.toISOString(),
    };
    bookings[idx] = cancelled;
    store.stayBookings = bookings;
    return { ok: true, booking: cancelled };
  }, {
    strictPostgres: true,
    shouldPersist: (res) => res.ok,
    onCommittedTx: async (tx, res, nextState) => {
      if (!res.ok) return;
      const prop = resolvePropertyFromStore(nextState, {
        propertyId: res.booking.propertyId,
      });
      if (!prop) return;
      try {
        await tx.savepoint(async (sp) => {
          await upsertStayBookingInTx(sp, prop, res.booking);
        });
      } catch {
        // Non-fatal if relational schema is pending `pnpm db:push`
      }
    },
  });

  if (outcome.ok) {
    safeRevalidateStaysAndLogistics();
  }

  return outcome;
}

export async function addManualStayBlockAdmin(input: {
  propertyId: string;
  unitId: string;
  startDate: string;
  endDate: string;
  note: string;
}): Promise<
  | { ok: true; block: StayManualBlockRecord }
  | { ok: false; code: 'ERR_NOT_FOUND' | 'ERR_VALIDATION_FAILED'; message: string }
> {
  const outcome = await mutateCmsStoreAtomic<
    | { ok: true; block: StayManualBlockRecord }
    | { ok: false; code: 'ERR_NOT_FOUND' | 'ERR_VALIDATION_FAILED'; message: string }
  >((store) => {
    const property = resolvePropertyFromStore(store, {
      propertyId: input.propertyId,
    });
    if (!property) {
      return {
        ok: false,
        code: 'ERR_NOT_FOUND',
        message: 'Selected property was not found.',
      };
    }

    const unitId = normalizeStayUnitId(input.unitId);
    if (
      unitId !== WHOLE_UNIT_ID &&
      !property.rooms.some((r) => r.id === unitId)
    ) {
      return {
        ok: false,
        code: 'ERR_VALIDATION_FAILED',
        message: 'Selected room does not belong to this property.',
      };
    }

    const block: StayManualBlockRecord = {
      id: crypto.randomUUID(),
      propertyId: property.id,
      unitId,
      unitLabel: getUnitDisplayLabel(property, unitId),
      startDate: input.startDate,
      endDate: input.endDate,
      note: input.note.trim(),
      createdAt: new Date().toISOString(),
    };

    store.stayManualBlocks = [block, ...(store.stayManualBlocks ?? [])];
    return { ok: true, block };
  });

  if (outcome.ok) {
    await syncManualBlockToRelationalDb(outcome.block);
    safeRevalidateStaysAndLogistics();
  }

  return outcome;
}

export async function removeManualStayBlockAdmin(input: {
  blockId: string;
  propertyId?: string;
  startDate?: string;
  endDate?: string;
}): Promise<{ ok: true; removedId: string }> {
  await mutateCmsStoreAtomic((store) => {
    store.stayManualBlocks = (store.stayManualBlocks ?? []).filter(
      (b) => b.id !== input.blockId
    );

    // Also allow unblocking seeded/legacy entries on property.blockedDates
    if (input.propertyId && input.startDate && input.endDate) {
      store.stayProperties = store.stayProperties.map((prop) => {
        if (prop.id !== input.propertyId) return prop;
        return {
          ...prop,
          blockedDates: prop.blockedDates.filter(
            (b) =>
              !(b.startDate === input.startDate && b.endDate === input.endDate)
          ),
        };
      });
    }
  });

  await deleteManualBlockFromRelationalDb(input.blockId);
  safeRevalidateStaysAndLogistics();
  return { ok: true, removedId: input.blockId };
}

export interface CreateCarHireBookingInput {
  vehicleId: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  serviceType: CarHireServiceType;
  durationMode: 'HOURLY' | 'DAILY' | 'FIXED_TRANSFER';
  hoursOrDays: number;
  pickupLocation: string;
  destinationLocation: string;
  destinationState: string;
  interstateRoute?: string;
  pickupTimestamp: string;
  returnDate?: string;
  flightNumber?: string;
  notes?: string;
  isStayBundle?: boolean;
  linkedStayCheckIn?: string;
  linkedStayCheckOut?: string;
}

export async function createCarHireBookingRecord(
  input: CreateCarHireBookingInput
): Promise<{
  booking: CarHireBookingRecord;
  displayTotal: string;
  whatsappBookUrl: string;
}> {
  const outcome = await mutateCmsStoreAtomic<{
    booking: CarHireBookingRecord;
    displayTotal: string;
    whatsappBookUrl: string;
  }>((store) => {
    const vehicle =
      store.fleetVehicles.find((v) => v.id === input.vehicleId) ??
      SEED_FLEET_VEHICLES.find((v) => v.id === input.vehicleId) ??
      store.fleetVehicles[0] ??
      SEED_FLEET_VEHICLES[0]!;

    const multiplier = isAirportService(input.serviceType)
      ? 1
      : Math.max(1, Math.floor(input.hoursOrDays));

    const bundleOffer = store.stayCarBundle ?? DEFAULT_STAY_CAR_BUNDLE;
    const isStayBundle = Boolean(input.isStayBundle);
    const quote = calculateCarHireQuote({
      vehicle,
      serviceType: input.serviceType,
      durationMode: isAirportService(input.serviceType)
        ? 'FIXED_TRANSFER'
        : input.durationMode,
      hoursOrDays: multiplier,
      isStayBundle,
      bundleOffer,
    });

    const leadEval = evaluateCarHireLeadTime(input.pickupTimestamp);
    const bookingReference = generateReferenceCode('CAR');
    const pickupDateObj = new Date(input.pickupTimestamp);
    const nowIso = new Date().toISOString();
    const resolvedRoute =
      input.serviceType === 'INTER_STATE_CHARTER'
        ? input.interstateRoute?.trim() ||
          `${input.pickupLocation} to ${input.destinationLocation} (${input.destinationState})`
        : null;

    const booking: CarHireBookingRecord = {
      id: crypto.randomUUID(),
      bookingReference,
      vehicleId: vehicle.id,
      vehicleName: vehicle.name,
      customerName: input.customerName,
      customerPhone: input.customerPhone,
      customerEmail: input.customerEmail ?? null,
      serviceType: input.serviceType,
      durationMode: isAirportService(input.serviceType)
        ? 'FIXED_TRANSFER'
        : input.durationMode,
      hoursOrDays: multiplier,
      pickupLocation: input.pickupLocation,
      destinationLocation: input.destinationLocation,
      destinationState: input.destinationState,
      pickupTimestamp: input.pickupTimestamp,
      returnDate: input.returnDate ?? null,
      flightNumber: input.flightNumber ?? null,
      isUnderTwoHoursNotice: leadEval.isUnderTwoHoursNotice,
      pricingMode: quote.pricingMode,
      interstateRoute: resolvedRoute,
      estimatedTotalKobo: quote.baseTotalKobo,
      bundleDiscountKobo: quote.bundleDiscountKobo,
      finalEstimatedTotalKobo: quote.finalTotalKobo,
      isStayBundle,
      linkedStayCheckIn: input.linkedStayCheckIn ?? null,
      linkedStayCheckOut: input.linkedStayCheckOut ?? null,
      bundleDiscountLabel: quote.bundleDiscountLabel,
      status: 'pending_approval',
      notes: input.notes ?? null,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    // Car hire enters an approval queue without hard-blocking dates so backup fleet dispatch remains flexible
    store.carHireBookings = [booking, ...(store.carHireBookings ?? [])];

    const stayTag = isStayBundle
      ? ` [Stay + Car Bundle${
          input.linkedStayCheckIn && input.linkedStayCheckOut
            ? `: Stay ${input.linkedStayCheckIn} to ${input.linkedStayCheckOut}`
            : ''
        }${quote.bundleDiscountLabel ? ` • ${quote.bundleDiscountLabel}` : ''}]`
      : '';

    const whatsappBookUrl = WhatsAppTemplates.carHireBooking({
      ref: `${bookingReference}${stayTag}`,
      name: input.customerName,
      phone: input.customerPhone,
      serviceType: getServiceTypeDisplayLabel(input.serviceType),
      vehicle: booking.vehicleName,
      pickup: input.pickupLocation,
      destination:
        input.serviceType === 'INTER_STATE_CHARTER'
          ? (resolvedRoute ?? `${input.destinationLocation} (${input.destinationState})`)
          : `${input.destinationLocation} (${input.destinationState})`,
      date: pickupDateObj.toISOString().slice(0, 10),
      time: pickupDateObj.toISOString().slice(11, 16),
      flightNumber: input.flightNumber,
      pricingMode: quote.pricingMode,
      interstateRoute: resolvedRoute ?? undefined,
      estimatedTotalLabel:
        quote.pricingMode === 'FIXED' ? quote.displayTotal : undefined,
    });

    return { booking, displayTotal: quote.displayTotal, whatsappBookUrl };
  });

  await syncCarHireToRelationalDb(outcome.booking);
  safeRevalidateStaysAndLogistics();
  return outcome;
}

export async function updateCarHireBookingStatusAdmin(
  bookingId: string,
  nextStatus: Extract<CarHireBookingStatus, 'approved' | 'cancelled'>
): Promise<
  | { ok: true; booking: CarHireBookingRecord }
  | { ok: false; code: 'ERR_NOT_FOUND'; message: string }
> {
  const outcome = await mutateCmsStoreAtomic<
    | { ok: true; booking: CarHireBookingRecord }
    | { ok: false; code: 'ERR_NOT_FOUND'; message: string }
  >((store) => {
    const list = store.carHireBookings ?? [];
    const idx = list.findIndex((b) => b.id === bookingId);
    if (idx < 0) {
      return {
        ok: false,
        code: 'ERR_NOT_FOUND',
        message: 'Car hire booking request not found.',
      };
    }
    const updated: CarHireBookingRecord = {
      ...list[idx]!,
      status: nextStatus,
      updatedAt: new Date().toISOString(),
    };
    list[idx] = updated;
    store.carHireBookings = list;
    return { ok: true, booking: updated };
  });

  if (outcome.ok) {
    await syncCarHireToRelationalDb(outcome.booking);
    safeRevalidateStaysAndLogistics();
  }

  return outcome;
}
