import type {
  CarHireServiceType,
  FleetVehicleView,
  InterstatePricingMode,
  StayCarBundleOfferConfig,
} from '@/types';
import { formatKoboToNaira } from '@/lib/money';
import { calculateCarBundleEstimate } from '@/lib/stay-availability';

export const SUV_OFFICIAL_RATES_KOBO = {
  airportPickup: 7000000, // ₦70,000
  airportDropoff: 6000000, // ₦60,000
  fullDay: 15000000, // ₦150,000
} as const;

export function isAirportPickupService(
  serviceType: CarHireServiceType
): boolean {
  return (
    serviceType === 'AIRPORT_PICKUP' || serviceType === 'AIRPORT_TRANSFER'
  );
}

export function isAirportService(serviceType: CarHireServiceType): boolean {
  return (
    serviceType === 'AIRPORT_PICKUP' ||
    serviceType === 'AIRPORT_DROPOFF' ||
    serviceType === 'AIRPORT_TRANSFER'
  );
}

export function getVehicleAirportPickupKobo(
  vehicle: Pick<FleetVehicleView, 'airportTransferRateKobo'>
): number {
  return vehicle.airportTransferRateKobo;
}

export function getVehicleAirportDropoffKobo(
  vehicle: Pick<
    FleetVehicleView,
    'airportTransferRateKobo' | 'airportDropoffRateKobo'
  >
): number {
  return typeof vehicle.airportDropoffRateKobo === 'number' &&
    vehicle.airportDropoffRateKobo > 0
    ? vehicle.airportDropoffRateKobo
    : vehicle.airportTransferRateKobo;
}

export function isInterstateDistanceQuote(
  vehicle: Pick<
    FleetVehicleView,
    'interStatePricingMode' | 'interStateDailyRateKobo'
  >
): boolean {
  return (
    vehicle.interStatePricingMode === 'DISTANCE_QUOTE' ||
    vehicle.interStateDailyRateKobo === null ||
    vehicle.interStateDailyRateKobo <= 0
  );
}

export function formatInterstateRateLabel(
  vehicle: Pick<
    FleetVehicleView,
    'interStatePricingMode' | 'interStateDailyRateKobo'
  >
): string {
  if (isInterstateDistanceQuote(vehicle)) {
    return 'Price varies by distance';
  }
  return `${formatKoboToNaira(vehicle.interStateDailyRateKobo!)} / day`;
}

export function getServiceTypeDisplayLabel(
  serviceType: CarHireServiceType
): string {
  switch (serviceType) {
    case 'AIRPORT_PICKUP':
    case 'AIRPORT_TRANSFER':
      return 'Airport Pickup (ABV)';
    case 'AIRPORT_DROPOFF':
      return 'Airport Drop-off (ABV)';
    case 'INTER_STATE_CHARTER':
      return 'Interstate Travel';
    default:
      return 'Full-Day Service';
  }
}

export interface CarHireQuoteResult {
  pricingMode: InterstatePricingMode;
  baseTotalKobo: number | null;
  bundleDiscountKobo: number;
  finalTotalKobo: number | null;
  displayTotal: string;
  bundleDiscountLabel: string | null;
}

export function calculateCarHireQuote(params: {
  vehicle: Pick<
    FleetVehicleView,
    | 'hourlyRateKobo'
    | 'dailyIntraCityRateKobo'
    | 'airportTransferRateKobo'
    | 'airportDropoffRateKobo'
    | 'interStatePricingMode'
    | 'interStateDailyRateKobo'
  >;
  serviceType: CarHireServiceType;
  durationMode: 'HOURLY' | 'DAILY' | 'FIXED_TRANSFER';
  hoursOrDays: number;
  isStayBundle?: boolean;
  bundleOffer?: StayCarBundleOfferConfig;
}): CarHireQuoteResult {
  const { vehicle, serviceType, durationMode } = params;
  const multiplier = Math.max(1, Math.floor(params.hoursOrDays || 1));

  if (
    serviceType === 'INTER_STATE_CHARTER' &&
    isInterstateDistanceQuote(vehicle)
  ) {
    const bundleLabel =
      params.isStayBundle && params.bundleOffer?.enabled
        ? params.bundleOffer.badgeLabel
        : null;
    return {
      pricingMode: 'DISTANCE_QUOTE',
      baseTotalKobo: null,
      bundleDiscountKobo: 0,
      finalTotalKobo: null,
      displayTotal: 'Quoted by distance',
      bundleDiscountLabel: bundleLabel,
    };
  }

  let baseTotalKobo: number;
  if (isAirportPickupService(serviceType)) {
    baseTotalKobo = getVehicleAirportPickupKobo(vehicle);
  } else if (serviceType === 'AIRPORT_DROPOFF') {
    baseTotalKobo = getVehicleAirportDropoffKobo(vehicle);
  } else if (serviceType === 'INTER_STATE_CHARTER') {
    baseTotalKobo = (vehicle.interStateDailyRateKobo ?? 0) * multiplier;
  } else if (durationMode === 'HOURLY') {
    baseTotalKobo = vehicle.hourlyRateKobo * multiplier;
  } else {
    baseTotalKobo = vehicle.dailyIntraCityRateKobo * multiplier;
  }

  if (params.isStayBundle && params.bundleOffer?.enabled) {
    const est = calculateCarBundleEstimate({
      baseTotalKobo,
      bundle: params.bundleOffer,
    });
    return {
      pricingMode: 'FIXED',
      baseTotalKobo: est.baseTotalKobo,
      bundleDiscountKobo: est.discountKobo,
      finalTotalKobo: est.finalTotalKobo,
      displayTotal: formatKoboToNaira(est.finalTotalKobo),
      bundleDiscountLabel: est.discountSummary,
    };
  }

  return {
    pricingMode: 'FIXED',
    baseTotalKobo,
    bundleDiscountKobo: 0,
    finalTotalKobo: baseTotalKobo,
    displayTotal: formatKoboToNaira(baseTotalKobo),
    bundleDiscountLabel: null,
  };
}
