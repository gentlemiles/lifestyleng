import { describe, expect, it } from 'vitest';
import {
  submitCarHireBookingAction,
  submitFibrexEnquiryAction,
  submitStayBookingAction,
} from '@/server/actions';
import {
  deleteProductCmsAction,
  deleteStayCategoryCmsAction,
  deleteStayPropertyCmsAction,
  quickUpdateProductStockCmsAction,
  upsertProductCmsAction,
  upsertStayCategoryCmsAction,
  upsertStayPropertyCmsAction,
} from '@/server/actions/cms';
import {
  addManualStayBlockCmsAction,
  approveStayBookingCmsAction,
  rejectStayBookingCmsAction,
  removeManualStayBlockCmsAction,
  updateCarHireBookingStatusCmsAction,
  upsertStayCarBundleCmsAction,
} from '@/server/actions/bookings-admin';
import {
  createStayBookingOrHold,
  getPublicStayAvailability,
  releaseExpiredStayHolds,
} from '@/server/services/booking-service';
import { mutateCmsStoreAtomic } from '@/server/services/cms-store';
import { GET as releaseStockCronGet } from '@/app/api/cron/release-stock/route';
import { setTestAdminSessionOverride } from '@/server/auth/guards';
import {
  getCarHireBookingsAdmin,
  getFashionCatalog,
  getProductBySlug,
  getStayCarBundleOffer,
  getStayPropertyBySlug,
} from '@/server/queries/catalog';
import { DEFAULT_STAY_CAR_BUNDLE, STAY_PAYMENT_HOLD_MS } from '@/lib/stay-availability';

describe('Server Action Concurrency, Security & Domain Validation Suite', () => {
  it('blocks unauthenticated CMS mutations with ERR_UNAUTHORIZED', async () => {
    setTestAdminSessionOverride(false);
    const unauthUpsert = await upsertProductCmsAction({
      title: 'Unauthorized Injection Attempt',
      division: 'FASHION_BOUTIQUE',
      subPillar: 'CLOTHING',
      priceNaira: 10000,
      availableStock: 1,
      sku: 'UNAUTH-001',
      imageUrl: 'https://images.unsplash.com/photo-1507679799987-c73779587ccf',
      description: 'Should be rejected without an admin session.',
    });

    expect(unauthUpsert.data).toBeNull();
    expect(unauthUpsert.error?.code).toBe('ERR_UNAUTHORIZED');

    const unauthDelete = await deleteProductCmsAction({
      id: '11111111-1111-4111-8111-111111111101',
    });
    expect(unauthDelete.data).toBeNull();
    expect(unauthDelete.error?.code).toBe('ERR_UNAUTHORIZED');
  });

  it('rejects overlapping dates on the Prince & Princess Estate 4-Bedroom Bungalow in Kaura with ERR_STAY_DATES_UNAVAILABLE', async () => {
    const overlappingRes = await submitStayBookingAction({
      propertyId: '31111111-1111-4111-8111-111111111101',
      guestName: 'Bola Adeyemi',
      guestEmail: 'bola@lifestyleng.org',
      guestPhone: '+2348064912969',
      bookingMode: 'SHORT_LET',
      checkInDate: '2026-12-25',
      checkOutDate: '2026-12-27',
      guestsCount: 4,
    });

    expect(overlappingRes.data).toBeNull();
    expect(overlappingRes.error?.code).toBe('ERR_STAY_DATES_UNAVAILABLE');
  });

  it('requires flightNumber for ABV Airport Transfers', async () => {
    const missingFlightRes = await submitCarHireBookingAction({
      vehicleId: '41111111-1111-4111-8111-111111111101',
      customerName: 'Tunde Bakare',
      customerPhone: '+2348064912969',
      serviceType: 'AIRPORT_TRANSFER',
      durationMode: 'FIXED_TRANSFER',
      hoursOrDays: 1,
      pickupLocation: 'ABV International Airport',
      destinationLocation: 'Wuse II, Abuja',
      destinationState: 'FCT - Abuja',
      pickupTimestamp: new Date(Date.now() + 5 * 3600 * 1000).toISOString(),
    });

    expect(missingFlightRes.data).toBeNull();
    expect(missingFlightRes.error?.code).toBe('ERR_VALIDATION_FAILED');
  });

  it('persists MTN FibreX availability check and returns WhatsApp verification link', async () => {
    const fibrexRes = await submitFibrexEnquiryAction({
      customerName: 'Chinedu Eze',
      customerPhone: '+2348064912969',
      abujaDistrict: 'Kaura District',
      estateName: 'Prince & Princess Estate',
      streetAddress: 'Plot 8, Kaura, Abuja',
      buildingType: 'ESTATE_COMPOUND',
      requestType: 'COVERAGE_CHECK',
      mtnDisclaimerAccepted: true,
    });

    expect(fibrexRes.error).toBeNull();
    expect(fibrexRes.data?.referenceCode).toContain('LNG-FX-');
    expect(fibrexRes.data?.whatsappAvailabilityUrl).toContain('2348064912969');
  });

  it('executes full authorized CMS CRUD lifecycle: create product -> read in storefront catalog -> update price & stock -> delete product', async () => {
    setTestAdminSessionOverride(true);
    try {
      // 1. CREATE
      const createRes = await upsertProductCmsAction({
        title: 'Wuye Test Cashmere Tunic',
        subtitle: 'Suite 83, H&A Plaza, Wuye',
        division: 'FASHION_BOUTIQUE',
        subPillar: 'CLOTHING',
        priceNaira: 95000,
        compareAtPriceNaira: 110000,
        availableStock: 12,
        wuyeFloorStock: 8,
        sku: 'LNG-TEST-999',
        variantTitle: 'L • Midnight Navy',
        size: 'L',
        colorName: 'Midnight Navy',
        colorHex: '#001026',
        imageUrl: 'https://images.unsplash.com/photo-1507679799987-c73779587ccf',
        description:
          'Tailored cashmere tunic tested through the CMS CRUD suite.',
        isWuyePickupEligible: true,
      });

      expect(createRes.error).toBeNull();
      expect(createRes.data).not.toBeNull();
      const createdProduct = createRes.data!;
      expect(createdProduct.basePriceKobo).toBe(9500000);

      // 2. READ from shared storefront catalog query
      const bySlug = await getProductBySlug(createdProduct.slug);
      expect(bySlug).not.toBeNull();
      expect(bySlug?.title).toBe('Wuye Test Cashmere Tunic');

      // 3. UPDATE price and stock
      const updateRes = await upsertProductCmsAction({
        id: createdProduct.id,
        title: 'Wuye Test Cashmere Tunic (Updated)',
        subtitle: 'Suite 83, H&A Plaza, Wuye',
        division: 'FASHION_BOUTIQUE',
        subPillar: 'CLOTHING',
        priceNaira: 88000,
        compareAtPriceNaira: 110000,
        availableStock: 5,
        wuyeFloorStock: 5,
        sku: 'LNG-TEST-999',
        variantTitle: 'L • Midnight Navy',
        size: 'L',
        colorName: 'Midnight Navy',
        colorHex: '#001026',
        imageUrl: 'https://images.unsplash.com/photo-1507679799987-c73779587ccf',
        description: 'Updated description and price.',
        isWuyePickupEligible: true,
      });

      expect(updateRes.error).toBeNull();
      expect(updateRes.data?.basePriceKobo).toBe(8800000);

      // Quick stock update to 0 (Out of Stock)
      const quickStockRes = await quickUpdateProductStockCmsAction({
        productId: createdProduct.id,
        availableStock: 0,
        wuyeFloorStock: 0,
      });
      expect(quickStockRes.error).toBeNull();
      expect(quickStockRes.data?.variants[0]?.availableStock).toBe(0);

      // 4. DELETE
      const deleteRes = await deleteProductCmsAction({ id: createdProduct.id });
      expect(deleteRes.error).toBeNull();
      expect(deleteRes.data?.deletedId).toBe(createdProduct.id);

      const catalogAfterDelete = await getFashionCatalog();
      expect(
        catalogAfterDelete.some((p) => p.id === createdProduct.id)
      ).toBe(false);
    } finally {
      setTestAdminSessionOverride(false);
    }
  });

  it('verifies Prince & Princess Estate 4-Bedroom Bungalow address, ₦240,000 rate, 4 rooms (₦65k/₦60k), kitchen collage photo, and structured amenity groups', async () => {
    const kaura = await getStayPropertyBySlug('kaura-4-bedroom-bungalow');
    expect(kaura).not.toBeNull();
    expect(kaura?.title).toContain('4-Bedroom Bungalow');
    expect(kaura?.nightlyRateKobo).toBe(24000000);
    expect(kaura?.address).toBe(
      'House 43, 1st Crescent, Off Drive 2, Prince & Princess Estate, First gate, opposite Kaura Market, Kaura District'
    );
    expect(kaura?.livingRoomSizeSqm).toBe(22);
    expect(kaura?.defaultEnsuiteSizeSqm).toBe(3);
    expect(kaura?.rooms).toHaveLength(4);
    expect(
      kaura?.rooms.map((r) => ({
        name: r.name,
        roomSizeSqm: r.roomSizeSqm,
        ensuiteSizeSqm: r.ensuiteSizeSqm,
        bedType: r.bedType,
        occupancy: r.occupancy,
        nightlyRateKobo: r.nightlyRateKobo,
      }))
    ).toEqual([
      {
        name: 'Deluxe Room 1',
        roomSizeSqm: 15,
        ensuiteSizeSqm: 3,
        bedType: '1 Queen-size bed',
        occupancy: 2,
        nightlyRateKobo: 6500000,
      },
      {
        name: 'Deluxe Room 2',
        roomSizeSqm: 14,
        ensuiteSizeSqm: 3,
        bedType: '1 Queen-size bed',
        occupancy: 2,
        nightlyRateKobo: 6500000,
      },
      {
        name: 'Double Room 1',
        roomSizeSqm: 14,
        ensuiteSizeSqm: 3,
        bedType: '2 Single beds',
        occupancy: 2,
        nightlyRateKobo: 6000000,
      },
      {
        name: 'Double Room 2',
        roomSizeSqm: 12,
        ensuiteSizeSqm: 3,
        bedType: '2 Single beds',
        occupancy: 2,
        nightlyRateKobo: 6000000,
      },
    ]);
    expect(kaura?.images[3]).toBe(
      '/images/stays/prince-and-princess/equipped-kitchen.webp'
    );
    expect(kaura?.images[4]).toBe(
      '/images/stays/prince-and-princess/dining-and-coffee-bar.webp'
    );
    expect(kaura?.amenityGroups.map((g) => g.title)).toEqual([
      'Comfort & Living',
      'Recreation & Entertainment',
      'Dining & Kitchen Facilities',
      'Connectivity & Entertainment',
      'Power Supply',
      'Security',
      'Housekeeping Services',
    ]);
    expect(kaura?.ourPromise).toContain('24/7 solar-backed power');
    expect(kaura?.images.every((url) => url.endsWith('.webp'))).toBe(true);
    expect(kaura?.rooms.every((r) => r.imageUrl.endsWith('.webp'))).toBe(true);
  });

  it('executes full authorized Apartment Categories CRUD with duplicate prevention, instant rename propagation, and safe deletion reassignment', async () => {
    setTestAdminSessionOverride(true);
    try {
      // 1. Create Category
      const createCatRes = await upsertStayCategoryCmsAction({
        name: 'Corporate Serviced Loft',
        description: 'Test category for apartment CRUD',
        isActive: true,
      });
      expect(createCatRes.error).toBeNull();
      const createdCategory = createCatRes.data!.category;

      // 2. Duplicate prevention check
      const dupRes = await upsertStayCategoryCmsAction({
        name: 'corporate serviced loft',
        description: 'Duplicate check',
        isActive: true,
      });
      expect(dupRes.data).toBeNull();
      expect(dupRes.error?.code).toBe('ERR_DUPLICATE_CATEGORY');

      // 3. Create a test apartment assigned to this category
      const createAptRes = await upsertStayPropertyCmsAction({
        title: 'Test Loft in Asokoro',
        subtitle: '2 Rooms En-Suite',
        category: 'Corporate Serviced Loft',
        district: 'Asokoro District',
        estateName: 'Asokoro Court',
        address: 'House 10, Asokoro District, Abuja',
        bedrooms: 2,
        bathrooms: 2,
        maxGuests: 4,
        livingRoomSizeSqm: 20,
        defaultEnsuiteSizeSqm: 3,
        nightlyRateNaira: 90000,
        weeklyRateNaira: 550000,
        monthlyRateNaira: 2000000,
        cautionDepositNaira: 40000,
        aboutIntro: 'Test intro',
        ourPromise: 'Test promise',
        amenityGroups: [
          {
            id: 'test-ag',
            title: 'Comfort & Living',
            items: ['20 sqm living room'],
          },
        ],
        rooms: [
          {
            id: 'test-rm-1',
            name: 'Deluxe Room 1',
            roomSizeSqm: 15,
            ensuiteSizeSqm: 3,
            bedType: '1 Queen-size bed',
            occupancy: 2,
            nightlyRateNaira: 50000,
            imageUrl:
              'https://images.unsplash.com/photo-1600585154340-be6161a56a0c',
          },
        ],
        imageUrl: 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c',
        amenitiesText: '2 En-Suite Rooms',
      });
      expect(createAptRes.error).toBeNull();
      const createdApt = createAptRes.data!;

      // 4. Rename category -> verify instant propagation to assigned apartment
      const renameCatRes = await upsertStayCategoryCmsAction({
        id: createdCategory.id,
        name: 'Executive Serviced Loft',
        description: 'Renamed test category',
        isActive: true,
      });
      expect(renameCatRes.error).toBeNull();
      expect(renameCatRes.data?.propagatedApartmentsCount).toBe(1);

      const aptAfterRename = await getStayPropertyBySlug(createdApt.slug);
      expect(aptAfterRename?.category).toBe('Executive Serviced Loft');

      // 5. Delete category -> verify safe reassignment of the assigned apartment
      const delCatRes = await deleteStayCategoryCmsAction({
        id: createdCategory.id,
        reassignToCategoryName: 'Short-Let Bungalow',
      });
      expect(delCatRes.error).toBeNull();
      expect(delCatRes.data?.reassignedApartmentsCount).toBe(1);

      const aptAfterDeleteCat = await getStayPropertyBySlug(createdApt.slug);
      expect(aptAfterDeleteCat?.category).toBe('Short-Let Bungalow');

      // Cleanup test apartment
      await deleteStayPropertyCmsAction({ id: createdApt.id });
    } finally {
      setTestAdminSessionOverride(false);
    }
  });

  it('enforces 20-minute Paystack soft-holds, room/bungalow mutual exclusion, non-PII availability, and cron expiry sweep', async () => {
    const kauraId = '31111111-1111-4111-8111-111111111101';
    const t0 = new Date('2027-02-01T10:00:00.000Z');
    const createdBookingIds: string[] = [];

    try {
      // 1. Live Paystack hold on Deluxe Room 1 (Feb 10 -> Feb 13)
      const holdRes = await createStayBookingOrHold(
        {
          propertyId: kauraId,
          roomId: 'room-kaura-deluxe-1',
          guestName: 'Private Guest Name',
          guestEmail: 'private-guest@example.com',
          guestPhone: '+2348064912969',
          bookingMode: 'SHORT_LET',
          checkInDate: '2027-02-10',
          checkOutDate: '2027-02-13',
          guestsCount: 2,
          paymentProvider: 'PAYSTACK',
        },
        t0
      );

      expect(holdRes.ok).toBe(true);
      if (!holdRes.ok) return;
      createdBookingIds.push(holdRes.booking.id);
      expect(holdRes.booking.status).toBe('pending_payment');
      expect(holdRes.booking.holdExpiresAt).toBe(
        new Date(t0.getTime() + STAY_PAYMENT_HOLD_MS).toISOString()
      );

      // 2. Overlapping Whole Bungalow request during active hold is rejected with room suggestions
      const wholeConflict = await createStayBookingOrHold(
        {
          propertyId: kauraId,
          guestName: 'Second Guest',
          guestEmail: 'second@example.com',
          guestPhone: '+2348064912969',
          bookingMode: 'SHORT_LET',
          checkInDate: '2027-02-11',
          checkOutDate: '2027-02-12',
          guestsCount: 4,
          paymentProvider: 'PAYSTACK',
        },
        new Date(t0.getTime() + 5 * 60 * 1000)
      );
      expect(wholeConflict.ok).toBe(false);
      if (!wholeConflict.ok) {
        expect(wholeConflict.status).toBe(409);
        expect(wholeConflict.code).toBe('ERR_STAY_DATES_UNAVAILABLE');
        expect(wholeConflict.suggestedRoomNames).toContain('Deluxe Room 2');
      }

      // 3. Another room (Deluxe Room 2) on the exact same dates succeeds
      const room2Res = await createStayBookingOrHold(
        {
          propertyId: kauraId,
          roomId: 'room-kaura-deluxe-2',
          guestName: 'Room Two Guest',
          guestEmail: 'room2@example.com',
          guestPhone: '+2348064912969',
          bookingMode: 'SHORT_LET',
          checkInDate: '2027-02-10',
          checkOutDate: '2027-02-13',
          guestsCount: 2,
          paymentProvider: 'WHATSAPP_INQUIRY',
        },
        new Date(t0.getTime() + 6 * 60 * 1000)
      );
      expect(room2Res.ok).toBe(true);
      if (room2Res.ok) {
        createdBookingIds.push(room2Res.booking.id);
        expect(room2Res.booking.status).toBe('pending_approval');
      }

      // 4. Public availability payload contains ZERO guest PII
      const avail = await getPublicStayAvailability({
        propertyId: kauraId,
        unitId: 'room-kaura-deluxe-1',
        now: new Date(t0.getTime() + 10 * 60 * 1000),
      });
      expect(avail).not.toBeNull();
      const serialized = JSON.stringify(avail);
      expect(serialized).not.toContain('Private Guest Name');
      expect(serialized).not.toContain('private-guest@example.com');
      expect(serialized).not.toContain('2348064912969');
      expect(
        avail?.unitBlockedRanges.some(
          (r) => r.checkIn === '2027-02-10' && r.reason === 'held'
        )
      ).toBe(true);

      // 5. After 21 minutes, releaseExpiredStayHolds marks hold expired and frees dates
      const afterExpiry = new Date(t0.getTime() + 21 * 60 * 1000);
      const { releasedStayHolds } = await releaseExpiredStayHolds(afterExpiry);
      expect(releasedStayHolds).toBeGreaterThanOrEqual(1);

      const availAfter = await getPublicStayAvailability({
        propertyId: kauraId,
        unitId: 'room-kaura-deluxe-1',
        now: afterExpiry,
      });
      expect(
        availAfter?.unitBlockedRanges.some(
          (r) => r.checkIn === '2027-02-10' && r.checkOut === '2027-02-13'
        )
      ).toBe(false);

      // 6. Verify /api/cron/release-stock route returns releasedStayHolds JSON cleanly
      const { env } = await import('@/env');
      const cronReq = new Request('http://localhost:3000/api/cron/release-stock', {
        headers: { authorization: `Bearer ${env.CRON_SECRET}` },
      });
      const cronRes = await releaseStockCronGet(cronReq);
      expect(cronRes.status).toBe(200);
      const cronJson = (await cronRes.json()) as {
        ok: boolean;
        releasedStayHolds: number;
      };
      expect(cronJson.ok).toBe(true);
      expect(typeof cronJson.releasedStayHolds).toBe('number');
    } finally {
      await mutateCmsStoreAtomic((store) => {
        store.stayBookings = (store.stayBookings ?? []).filter(
          (b) => !createdBookingIds.includes(b.id)
        );
      });
    }
  });

  it('prevents overlapping admin approvals, supports manual blocks, and logs Stay + Car Bundle car hire bookings', async () => {
    const kauraId = '31111111-1111-4111-8111-111111111101';
    const createdStayIds: string[] = [];
    const createdCarIds: string[] = [];
    let createdBlockId: string | null = null;
    const originalBundle = await getStayCarBundleOffer();

    setTestAdminSessionOverride(true);
    try {
      // Two overlapping manual inquiries both log as pending_approval without blocking each other
      const req1 = await submitStayBookingAction({
        propertyId: kauraId,
        roomId: 'room-kaura-double-1',
        guestName: 'Inquiry One',
        guestEmail: 'one@example.com',
        guestPhone: '+2348064912969',
        bookingMode: 'SHORT_LET',
        checkInDate: '2027-04-10',
        checkOutDate: '2027-04-13',
        guestsCount: 2,
      });
      expect(req1.error).toBeNull();
      if (req1.data) createdStayIds.push(req1.data.bookingId);

      const req2 = await submitStayBookingAction({
        propertyId: kauraId,
        roomId: 'room-kaura-double-1',
        guestName: 'Inquiry Two',
        guestEmail: 'two@example.com',
        guestPhone: '+2348064912969',
        bookingMode: 'SHORT_LET',
        checkInDate: '2027-04-11',
        checkOutDate: '2027-04-14',
        guestsCount: 2,
      });
      expect(req2.error).toBeNull();
      if (req2.data) createdStayIds.push(req2.data.bookingId);

      // Admin approves #1 -> succeeds; approving overlapping #2 -> rejected
      const app1 = await approveStayBookingCmsAction({
        bookingId: req1.data!.bookingId,
      });
      expect(app1.error).toBeNull();
      expect(app1.data?.status).toBe('approved');

      const app2 = await approveStayBookingCmsAction({
        bookingId: req2.data!.bookingId,
      });
      expect(app2.data).toBeNull();
      expect(app2.error?.code).toBe('ERR_STAY_DATES_UNAVAILABLE');

      // Releasing #1 frees the dates cleanly
      const rej1 = await rejectStayBookingCmsAction({
        bookingId: req1.data!.bookingId,
      });
      expect(rej1.error).toBeNull();
      expect(rej1.data?.status).toBe('cancelled');

      // Manual block add + remove
      const blkRes = await addManualStayBlockCmsAction({
        propertyId: kauraId,
        unitId: 'WHOLE',
        startDate: '2027-05-01',
        endDate: '2027-05-03',
        note: 'Estate power servicing',
      });
      expect(blkRes.error).toBeNull();
      createdBlockId = blkRes.data!.id;

      const rmBlk = await removeManualStayBlockCmsAction({
        blockId: createdBlockId,
      });
      expect(rmBlk.error).toBeNull();
      createdBlockId = null;

      // Editable Stay + Car Bundle offer + bundled Car Hire booking
      const bundleSave = await upsertStayCarBundleCmsAction({
        ...DEFAULT_STAY_CAR_BUNDLE,
        enabled: true,
        badgeLabel: 'Stay + Ride',
        discountType: 'percentage',
        discountValue: 10,
      });
      expect(bundleSave.error).toBeNull();

      const carRes = await submitCarHireBookingAction({
        vehicleId: '41111111-1111-4111-8111-111111111102',
        customerName: 'Bundle Guest',
        customerPhone: '+2348064912969',
        serviceType: 'INTRA_CITY_HIRE',
        durationMode: 'DAILY',
        hoursOrDays: 2,
        pickupLocation: 'House 43, Prince & Princess Estate, Kaura',
        destinationLocation: 'Wuse II, Abuja',
        destinationState: 'FCT - Abuja',
        pickupTimestamp: '2027-04-10T12:00:00.000Z',
        isStayBundle: true,
        linkedStayCheckIn: '2027-04-10',
        linkedStayCheckOut: '2027-04-13',
      });
      expect(carRes.error).toBeNull();
      expect(carRes.data?.isStayBundle).toBe(true);
      expect(carRes.data?.bundleDiscountKobo).toBeGreaterThan(0);
      if (carRes.data) createdCarIds.push(carRes.data.bookingId);

      const allCarBookings = await getCarHireBookingsAdmin();
      expect(
        allCarBookings.some(
          (c) =>
            c.id === carRes.data?.bookingId &&
            c.isStayBundle &&
            c.linkedStayCheckIn === '2027-04-10'
        )
      ).toBe(true);

      const carApprove = await updateCarHireBookingStatusCmsAction({
        bookingId: carRes.data!.bookingId,
        status: 'approved',
      });
      expect(carApprove.error).toBeNull();
      expect(carApprove.data?.status).toBe('approved');

      // SUV split airport pickup (₦70k), drop-off (₦60k), full-day (₦150k), and distance-quoted interstate
      const suvId = '41111111-1111-4111-8111-111111111101';
      const pickupRes = await submitCarHireBookingAction({
        vehicleId: suvId,
        customerName: 'SUV Guest',
        customerPhone: '+2348064912969',
        serviceType: 'AIRPORT_PICKUP',
        durationMode: 'FIXED_TRANSFER',
        hoursOrDays: 1,
        pickupLocation: 'ABV Airport',
        destinationLocation: 'Kaura, Abuja',
        destinationState: 'FCT - Abuja',
        pickupTimestamp: '2027-04-12T12:00:00.000Z',
        flightNumber: 'BA083',
      });
      expect(pickupRes.error).toBeNull();
      expect(pickupRes.data?.finalEstimatedTotalKobo).toBe(7000000);
      if (pickupRes.data) createdCarIds.push(pickupRes.data.bookingId);

      const dropoffRes = await submitCarHireBookingAction({
        vehicleId: suvId,
        customerName: 'SUV Guest',
        customerPhone: '+2348064912969',
        serviceType: 'AIRPORT_DROPOFF',
        durationMode: 'FIXED_TRANSFER',
        hoursOrDays: 1,
        pickupLocation: 'Kaura, Abuja',
        destinationLocation: 'ABV Airport',
        destinationState: 'FCT - Abuja',
        pickupTimestamp: '2027-04-14T09:00:00.000Z',
      });
      expect(dropoffRes.error).toBeNull();
      expect(dropoffRes.data?.finalEstimatedTotalKobo).toBe(6000000);
      if (dropoffRes.data) createdCarIds.push(dropoffRes.data.bookingId);

      const interstateRes = await submitCarHireBookingAction({
        vehicleId: suvId,
        customerName: 'SUV Interstate Guest',
        customerPhone: '+2348064912969',
        serviceType: 'INTER_STATE_CHARTER',
        durationMode: 'DAILY',
        hoursOrDays: 1,
        pickupLocation: 'Wuye, Abuja',
        destinationLocation: 'Abuja to Kaduna',
        destinationState: 'Kaduna',
        interstateRoute: 'Abuja to Kaduna',
        pickupTimestamp: '2027-04-16T08:00:00.000Z',
      });
      expect(interstateRes.error).toBeNull();
      expect(interstateRes.data?.pricingMode).toBe('DISTANCE_QUOTE');
      expect(interstateRes.data?.finalEstimatedTotalKobo).toBeNull();
      expect(interstateRes.data?.displayTotal).toBe('Quoted by distance');
      expect(
        decodeURIComponent(interstateRes.data?.whatsappBookUrl ?? '')
      ).toContain('distance-based quote requested for Abuja to Kaduna');
      expect(
        decodeURIComponent(interstateRes.data?.whatsappBookUrl ?? '')
      ).not.toContain('₦0');
      if (interstateRes.data) createdCarIds.push(interstateRes.data.bookingId);
    } finally {
      await upsertStayCarBundleCmsAction(originalBundle);
      if (createdBlockId) {
        await removeManualStayBlockCmsAction({ blockId: createdBlockId });
      }
      await mutateCmsStoreAtomic((store) => {
        store.stayBookings = (store.stayBookings ?? []).filter(
          (b) => !createdStayIds.includes(b.id)
        );
        store.carHireBookings = (store.carHireBookings ?? []).filter(
          (c) => !createdCarIds.includes(c.id)
        );
      });
      setTestAdminSessionOverride(false);
    }
  });
});
