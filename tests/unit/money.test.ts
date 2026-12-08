import { describe, expect, it } from 'vitest';
import {
  calculateCartSubtotalKobo,
  calculateOrderTotalKobo,
  calculateStayQuoteKobo,
  formatKoboToNaira,
  koboToNairaWhole,
  nairaToKobo,
} from '@/lib/money';

describe('Money & Kobo Integer Ledger (src/lib/money.ts)', () => {
  it('formats 5000000 kobo as ₦50,000 without floating-point drift', () => {
    const formatted = formatKoboToNaira(5000000);
    expect(formatted).toContain('50,000');
    expect(formatted).toContain('₦');
  });

  it('converts between Naira and integer Kobo deterministically', () => {
    expect(nairaToKobo(145000)).toBe(14500000);
    expect(koboToNairaWhole(14500000)).toBe(145000);
  });

  it('calculates cart subtotals and ₦0 Wuye Click-and-Collect pickup fee', () => {
    const items = [
      { unitPriceKobo: 14500000, quantity: 1 },
      { unitPriceKobo: 9500000, quantity: 2 },
    ];
    expect(calculateCartSubtotalKobo(items)).toBe(33500000);

    const wuyePickupOrder = calculateOrderTotalKobo({
      items,
      fulfillmentType: 'WUYE_IN_STORE_PICKUP',
    });
    expect(wuyePickupOrder.deliveryFeeKobo).toBe(0);
    expect(wuyePickupOrder.totalAmountKobo).toBe(33500000);

    const abujaDeliveryOrder = calculateOrderTotalKobo({
      items,
      fulfillmentType: 'ABUJA_DOORSTEP_DELIVERY',
    });
    expect(abujaDeliveryOrder.deliveryFeeKobo).toBe(350000);
    expect(abujaDeliveryOrder.totalAmountKobo).toBe(33850000);
  });

  it('computes Short-Let nightly vs Weekly/Monthly rates for the Kaura 4-Bedroom Bungalow (₦240,000 whole, ₦65,000 Deluxe, ₦60,000 Double)', () => {
    const wholeBungalowNightlyKobo = 24000000;
    const deluxeRoomNightlyKobo = 6500000;
    const doubleRoomNightlyKobo = 6000000;

    // 4 separate rooms (2 × ₦65k + 2 × ₦60k = ₦250k) vs ₦240k whole bungalow saves ₦10,000/night
    const fourRoomsSumKobo =
      deluxeRoomNightlyKobo * 2 + doubleRoomNightlyKobo * 2;
    expect(fourRoomsSumKobo).toBe(25000000);
    expect(fourRoomsSumKobo - wholeBungalowNightlyKobo).toBe(1000000);

    const wholeBungalowQuote = calculateStayQuoteKobo({
      checkInDate: '2026-12-01',
      checkOutDate: '2026-12-04', // 3 nights
      bookingMode: 'SHORT_LET',
      nightlyRateKobo: wholeBungalowNightlyKobo,
      weeklyRateKobo: 156000000,
      monthlyRateKobo: 590000000,
      cautionDepositKobo: 5000000,
    });
    expect(wholeBungalowQuote.nightsCount).toBe(3);
    expect(wholeBungalowQuote.appliedTier).toBe('NIGHTLY');
    expect(wholeBungalowQuote.staySubtotalKobo).toBe(72000000);
    expect(wholeBungalowQuote.totalAmountKobo).toBe(77000000);

    const deluxeQuote = calculateStayQuoteKobo({
      checkInDate: '2026-12-01',
      checkOutDate: '2026-12-03', // 2 nights
      bookingMode: 'SHORT_LET',
      nightlyRateKobo: deluxeRoomNightlyKobo,
      weeklyRateKobo: deluxeRoomNightlyKobo * 7,
      monthlyRateKobo: deluxeRoomNightlyKobo * 28,
      cautionDepositKobo: 5000000,
    });
    expect(deluxeQuote.staySubtotalKobo).toBe(13000000);
    expect(deluxeQuote.totalAmountKobo).toBe(18000000);

    const doubleQuote = calculateStayQuoteKobo({
      checkInDate: '2026-12-01',
      checkOutDate: '2026-12-03', // 2 nights
      bookingMode: 'SHORT_LET',
      nightlyRateKobo: doubleRoomNightlyKobo,
      weeklyRateKobo: doubleRoomNightlyKobo * 7,
      monthlyRateKobo: doubleRoomNightlyKobo * 28,
      cautionDepositKobo: 5000000,
    });
    expect(doubleQuote.staySubtotalKobo).toBe(12000000);
    expect(doubleQuote.totalAmountKobo).toBe(17000000);

    const monthlyQuote = calculateStayQuoteKobo({
      checkInDate: '2026-12-01',
      checkOutDate: '2026-12-29', // 28 nights
      bookingMode: 'FURNISHED_ACCOMMODATION',
      nightlyRateKobo: wholeBungalowNightlyKobo,
      weeklyRateKobo: 156000000,
      monthlyRateKobo: 590000000,
      cautionDepositKobo: 5000000,
    });
    expect(monthlyQuote.nightsCount).toBe(28);
    expect(monthlyQuote.appliedTier).toBe('MONTHLY');
    expect(monthlyQuote.staySubtotalKobo).toBe(590000000);
    expect(monthlyQuote.totalAmountKobo).toBe(595000000);
  });
});
