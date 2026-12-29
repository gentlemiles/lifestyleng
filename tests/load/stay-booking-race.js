import http from 'k6/http';
import { check } from 'k6';
import { Counter } from 'k6/metrics';

const TARGET_URL = (__ENV.TARGET_URL || 'http://127.0.0.1:3000').replace(/\/+$/, '');
const ALLOW_LOAD_WRITES = __ENV.ALLOW_LOAD_WRITES === 'true';
const PROPERTY_ID =
  __ENV.RACE_PROPERTY_ID || '31111111-1111-4111-8111-111111111101';
const CHECK_IN_DATE = __ENV.RACE_CHECK_IN || '2027-08-10';
const CHECK_OUT_DATE = __ENV.RACE_CHECK_OUT || '2027-08-13';

if (!ALLOW_LOAD_WRITES) {
  throw new Error(
    'Refusing to execute write race test without ALLOW_LOAD_WRITES=true.'
  );
}

if (TARGET_URL.toLowerCase().includes('lifestyleng.org')) {
  throw new Error(
    'SAFETY BLOCK: stay-booking-race.js must NEVER run against production (lifestyleng.org).'
  );
}

const bookingWins = new Counter('booking_wins');
const bookingConflicts = new Counter('booking_conflicts');
const unexpectedErrors = new Counter('unexpected_errors');

export const options = {
  scenarios: {
    concurrent_whole_bungalow_checkout: {
      executor: 'per-vu-iterations',
      vus: 50,
      iterations: 1,
      maxDuration: '90s',
    },
  },
  thresholds: {
    booking_wins: ['count==1'],
    booking_conflicts: ['count==49'],
    unexpected_errors: ['count==0'],
  },
};

export default function () {
  const payload = JSON.stringify({
    propertyId: PROPERTY_ID,
    guestName: `Race Load Guest ${__VU}`,
    guestEmail: `race-vu-${__VU}@loadtest.local`,
    guestPhone: `+234806491${String(__VU).padStart(4, '0')}`,
    bookingMode: 'SHORT_LET',
    checkInDate: CHECK_IN_DATE,
    checkOutDate: CHECK_OUT_DATE,
    guestsCount: 4,
    specialRequests: `k6-race-vu-${__VU}`,
  });

  const res = http.post(`${TARGET_URL}/api/stays/checkout`, payload, {
    headers: {
      'Content-Type': 'application/json',
      'X-Load-Test-VU': String(__VU),
    },
    timeout: '45s',
    tags: { endpoint_group: 'stay_race_checkout' },
  });

  let body = null;
  try {
    body = JSON.parse(res.body);
  } catch {
    body = null;
  }

  if (
    res.status === 200 &&
    body &&
    typeof body.bookingReference === 'string' &&
    body.holdMinutes === 20
  ) {
    bookingWins.add(1);
    check(res, {
      'winner received 20-minute soft-hold': () =>
        typeof body.paymentReference === 'string' && body.holdMinutes === 20,
    });
  } else if (
    res.status === 409 &&
    body &&
    body.code === 'ERR_STAY_DATES_UNAVAILABLE'
  ) {
    bookingConflicts.add(1);
    check(res, {
      'loser rejected cleanly with HTTP 409': () => res.status === 409,
    });
  } else {
    unexpectedErrors.add(1);
    console.error(
      `[VU ${__VU}] Unexpected status=${res.status} body=${String(res.body).slice(0, 240)}`
    );
  }
}
