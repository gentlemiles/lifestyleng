import { describe, expect, it } from 'vitest';
import {
  calculateCarHireQuote,
  formatInterstateRateLabel,
  getVehicleAirportDropoffKobo,
  getVehicleAirportPickupKobo,
  isInterstateDistanceQuote,
  SUV_OFFICIAL_RATES_KOBO,
} from '@/lib/car-hire-pricing';
import { SEED_FLEET_VEHICLES } from '@/lib/db/seed-data';
import { DEFAULT_STAY_CAR_BUNDLE } from '@/lib/stay-availability';
import { createCarHireBookingSchema } from '@/lib/validations/contracts';
import { WhatsAppTemplates } from '@/lib/whatsapp';
import { normalizeFleetVehicle } from '@/server/services/cms-store';

describe('Lifestyle Logistics SUV Pricing, Interstate Distance Quotes & Legacy CMS Normalization', () => {
  const suvVehicles = SEED_FLEET_VEHICLES.filter(
    (v) => v.category === 'LUXURY_SUV'
  );
  const pradoSuv = suvVehicles[0]!;
  const sedan = SEED_FLEET_VEHICLES.find(
    (v) => v.category === 'EXECUTIVE_SEDAN'
  )!;

  it('sets exact SUV rates: Airport Pickup ₦70,000, Airport Drop-off ₦60,000, Full-Day ₦150,000, and Distance-Quote Interstate', () => {
    expect(suvVehicles.length).toBeGreaterThanOrEqual(1);
    for (const suv of suvVehicles) {
      expect(getVehicleAirportPickupKobo(suv)).toBe(7000000);
      expect(getVehicleAirportDropoffKobo(suv)).toBe(6000000);
      expect(suv.dailyIntraCityRateKobo).toBe(15000000);
      expect(suv.interStatePricingMode).toBe('DISTANCE_QUOTE');
      expect(suv.interStateDailyRateKobo).toBeNull();
      expect(isInterstateDistanceQuote(suv)).toBe(true);
      expect(formatInterstateRateLabel(suv)).toBe('Price varies by distance');
      expect(formatInterstateRateLabel(suv)).not.toContain('₦0');
    }

    // Non-SUV classes remain untouched
    expect(sedan.dailyIntraCityRateKobo).toBe(4500000);
    expect(sedan.airportTransferRateKobo).toBe(3000000);
    expect(sedan.interStatePricingMode).toBe('FIXED');
  });

  it('calculates exact SUV quotes for pickup, drop-off, multi-day full-day, and Stay+Car bundle discount', () => {
    const pickup = calculateCarHireQuote({
      vehicle: pradoSuv,
      serviceType: 'AIRPORT_PICKUP',
      durationMode: 'FIXED_TRANSFER',
      hoursOrDays: 1,
    });
    expect(pickup.pricingMode).toBe('FIXED');
    expect(pickup.finalTotalKobo).toBe(7000000);
    expect(pickup.displayTotal).toContain('70,000');

    const dropoff = calculateCarHireQuote({
      vehicle: pradoSuv,
      serviceType: 'AIRPORT_DROPOFF',
      durationMode: 'FIXED_TRANSFER',
      hoursOrDays: 1,
    });
    expect(dropoff.pricingMode).toBe('FIXED');
    expect(dropoff.finalTotalKobo).toBe(6000000);
    expect(dropoff.displayTotal).toContain('60,000');

    const fullDay3 = calculateCarHireQuote({
      vehicle: pradoSuv,
      serviceType: 'INTRA_CITY_HIRE',
      durationMode: 'DAILY',
      hoursOrDays: 3,
    });
    expect(fullDay3.finalTotalKobo).toBe(45000000); // 3 * ₦150,000 = ₦450,000

    // Stay + Car Bundle 10% discount on ₦150,000 Full-Day SUV -> ₦135,000
    const bundled = calculateCarHireQuote({
      vehicle: pradoSuv,
      serviceType: 'INTRA_CITY_HIRE',
      durationMode: 'DAILY',
      hoursOrDays: 1,
      isStayBundle: true,
      bundleOffer: {
        ...DEFAULT_STAY_CAR_BUNDLE,
        enabled: true,
        discountType: 'percentage',
        discountValue: 10,
      },
    });
    expect(bundled.bundleDiscountKobo).toBe(1500000);
    expect(bundled.finalTotalKobo).toBe(13500000);
  });

  it('handles SUV Interstate as a distance-based quote with null amount, required route, and zero ₦0 artifacts', () => {
    const interstateQuote = calculateCarHireQuote({
      vehicle: pradoSuv,
      serviceType: 'INTER_STATE_CHARTER',
      durationMode: 'DAILY',
      hoursOrDays: 2,
    });
    expect(interstateQuote.pricingMode).toBe('DISTANCE_QUOTE');
    expect(interstateQuote.baseTotalKobo).toBeNull();
    expect(interstateQuote.finalTotalKobo).toBeNull();
    expect(interstateQuote.displayTotal).toBe('Quoted by distance');
    expect(interstateQuote.displayTotal).not.toContain('₦0');

    // Missing destination/route rejected cleanly
    const missingRoute = createCarHireBookingSchema.safeParse({
      vehicleId: pradoSuv.id,
      customerName: 'Amina Yusuf',
      customerPhone: '+2348064912969',
      serviceType: 'INTER_STATE_CHARTER',
      durationMode: 'DAILY',
      hoursOrDays: 1,
      pickupLocation: 'Wuye, Abuja',
      destinationLocation: '',
      destinationState: 'Kaduna',
      interstateRoute: '',
      pickupTimestamp: '2027-06-01T08:00:00.000Z',
    });
    expect(missingRoute.success).toBe(false);

    // Valid route accepted and WhatsApp message clearly indicates distance-based quote
    const waUrl = WhatsAppTemplates.carHireBooking({
      ref: 'LNG-CAR-TEST',
      name: 'Amina Yusuf',
      phone: '+2348064912969',
      serviceType: 'Interstate Travel',
      vehicle: pradoSuv.name,
      pickup: 'Wuye, Abuja',
      destination: 'Abuja to Kaduna',
      date: '2027-06-01',
      time: '08:00',
      pricingMode: 'DISTANCE_QUOTE',
      interstateRoute: 'Abuja to Kaduna',
    });
    const decoded = decodeURIComponent(waUrl);
    expect(decoded).toContain(
      'Interstate — distance-based quote requested for Abuja to Kaduna'
    );
    expect(decoded).not.toContain('₦0');
  });

  it('upgrades legacy v6 cms_state SUV records to new rates while keeping non-SUV vehicle classes unchanged', () => {
    const legacySuv = normalizeFleetVehicle(
      {
        id: pradoSuv.id,
        slug: pradoSuv.slug,
        name: pradoSuv.name,
        category: 'LUXURY_SUV',
        hourlyRateKobo: 1800000,
        dailyIntraCityRateKobo: 9500000,
        airportTransferRateKobo: 5500000,
        interStateDailyRateKobo: 16500000,
        passengerCapacity: 4,
        luggageCapacity: 4,
        imageUrl: pradoSuv.imageUrl,
        isAvailable: true,
      },
      6
    );
    expect(legacySuv.airportTransferRateKobo).toBe(
      SUV_OFFICIAL_RATES_KOBO.airportPickup
    );
    expect(legacySuv.airportDropoffRateKobo).toBe(
      SUV_OFFICIAL_RATES_KOBO.airportDropoff
    );
    expect(legacySuv.dailyIntraCityRateKobo).toBe(
      SUV_OFFICIAL_RATES_KOBO.fullDay
    );
    expect(legacySuv.interStatePricingMode).toBe('DISTANCE_QUOTE');
    expect(legacySuv.interStateDailyRateKobo).toBeNull();

    const legacySedan = normalizeFleetVehicle(
      {
        id: sedan.id,
        slug: sedan.slug,
        name: sedan.name,
        category: 'EXECUTIVE_SEDAN',
        hourlyRateKobo: 1000000,
        dailyIntraCityRateKobo: 4500000,
        airportTransferRateKobo: 3000000,
        interStateDailyRateKobo: 9500000,
        passengerCapacity: 3,
        luggageCapacity: 2,
        imageUrl: sedan.imageUrl,
        isAvailable: true,
      },
      6
    );
    expect(legacySedan.dailyIntraCityRateKobo).toBe(4500000);
    expect(legacySedan.airportTransferRateKobo).toBe(3000000);
    expect(legacySedan.airportDropoffRateKobo).toBe(3000000);
    expect(legacySedan.interStatePricingMode).toBe('FIXED');
    expect(legacySedan.interStateDailyRateKobo).toBe(9500000);
  });
});
