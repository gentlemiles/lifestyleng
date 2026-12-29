import http from 'k6/http';
import { check, sleep } from 'k6';
import { Counter, Rate, Trend } from 'k6/metrics';

const TARGET_URL = (__ENV.TARGET_URL || 'http://127.0.0.1:3000').replace(/\/+$/, '');
const LOAD_PROFILE = (__ENV.LOAD_PROFILE || 'full').toLowerCase();
const CLOUD_PROJECT_ID = __ENV.K6_CLOUD_PROJECT_ID
  ? Number(__ENV.K6_CLOUD_PROJECT_ID)
  : undefined;
const CLOUD_STACK_ID = __ENV.K6_CLOUD_STACK_ID
  ? Number(__ENV.K6_CLOUD_STACK_ID)
  : undefined;
const CLOUD_MULTI_REGION = __ENV.K6_CLOUD_MULTI_REGION === 'true';

const cloudDistribution = CLOUD_MULTI_REGION
  ? {
      dublin: { loadZone: 'amazon:ie:dublin', percent: 50 },
      london: { loadZone: 'amazon:gb:london', percent: 30 },
      frankfurt: { loadZone: 'amazon:de:frankfurt', percent: 20 },
    }
  : {
      // Grafana Cloud Free Forever allows 1 load zone per test; London matches Neon eu-west-2.
      london: { loadZone: 'amazon:gb:london', percent: 100 },
    };

const contentChecksPass = new Rate('content_checks_pass');
const cachedPageLatency = new Trend('cached_page_latency', true);
const dynamicApiLatency = new Trend('dynamic_api_latency', true);

const stageMetrics = {
  s10: { dur: new Trend('stage_10_duration', true), reqs: new Counter('stage_10_reqs'), errs: new Counter('stage_10_errs') },
  s200: { dur: new Trend('stage_200_duration', true), reqs: new Counter('stage_200_reqs'), errs: new Counter('stage_200_errs') },
  s500: { dur: new Trend('stage_500_duration', true), reqs: new Counter('stage_500_reqs'), errs: new Counter('stage_500_errs') },
  s1000: { dur: new Trend('stage_1000_duration', true), reqs: new Counter('stage_1000_reqs'), errs: new Counter('stage_1000_errs') },
};

export function setup() {
  return { startedAtMs: Date.now() };
}

function recordStageSample(startedAtMs, res) {
  if (LOAD_PROFILE !== 'full') return;
  const elapsedSec = (Date.now() - startedAtMs) / 1000;
  let bucket = stageMetrics.s1000;
  if (elapsedSec < 30) {
    bucket = stageMetrics.s10;
  } else if (elapsedSec < 90) {
    bucket = stageMetrics.s200;
  } else if (elapsedSec < 150) {
    bucket = stageMetrics.s500;
  } else if (elapsedSec <= 225) {
    bucket = stageMetrics.s1000;
  } else {
    return;
  }
  bucket.dur.add(res.timings.duration);
  bucket.reqs.add(1);
  if (res.status < 200 || res.status >= 400) {
    bucket.errs.add(1);
  }
}

const STAGES_BY_PROFILE = {
  smoke: [
    { duration: '10s', target: 10 },
    { duration: '20s', target: 10 },
  ],
  cloud_smoke: [
    { duration: '15s', target: 25 },
    { duration: '30s', target: 50 },
    { duration: '15s', target: 0 },
  ],
  // Smoke (10 VUs / 30s) -> Load (200 VUs / 1m) -> Stress (500 VUs / 1m) -> Peak (1,000 VUs / 1m hold, 30s ramp-down)
  // Estimated Grafana Cloud budget: ~32-45 VUh per full run (well within 500 VUh/mo free quota).
  full: [
    { duration: '30s', target: 10 },
    { duration: '15s', target: 200 },
    { duration: '45s', target: 200 },
    { duration: '15s', target: 500 },
    { duration: '45s', target: 500 },
    { duration: '15s', target: 1000 },
    { duration: '1m', target: 1000 },
    { duration: '30s', target: 0 },
  ],
};

const activeStages = STAGES_BY_PROFILE[LOAD_PROFILE] || STAGES_BY_PROFILE.full;

export const options = {
  stages: activeStages,
  thresholds: {
    http_req_failed: ['rate<0.01'],
    'http_req_duration{endpoint_group:cached_pages}': ['p(95)<500'],
    'http_req_duration{endpoint_group:dynamic_api}': ['p(95)<1000'],
    checks: ['rate>0.99'],
    content_checks_pass: ['rate>0.99'],
  },
  cloud: {
    ...(Number.isFinite(CLOUD_STACK_ID) ? { stackID: CLOUD_STACK_ID } : {}),
    ...(Number.isFinite(CLOUD_PROJECT_ID) ? { projectID: CLOUD_PROJECT_ID } : {}),
    name: __ENV.K6_CLOUD_TEST_NAME || 'LifestyleNG 1000-VU Distributed',
    distribution: cloudDistribution,
  },
};

const STOREFRONT_PAGES = ['/', '/connectivity', '/shop/clothes'];
const DETAIL_PATHS = [
  '/stays',
  '/car-hire',
  '/connectivity?item=mtn-5g-broadband-router',
  '/api/catalog',
];
const AVAILABILITY_UNITS = [
  'whole-bungalow',
  'room-kaura-deluxe-1',
  'room-kaura-deluxe-2',
  'room-kaura-double-1',
  'room-kaura-double-2',
];
const SAFE_READ_PROBES = ['/about', '/contact', '/faqs', '/booking-form'];

function pickRandom(items) {
  return items[Math.floor(Math.random() * items.length)];
}

function assertHtmlPage(res, label) {
  const ok = check(res, {
    [`${label} status 200`]: (r) => r.status === 200,
    [`${label} valid brand HTML`]: (r) =>
      typeof r.body === 'string' &&
      r.body.length > 500 &&
      r.body.includes('Lifestyle') &&
      !r.body.includes('__next_error__') &&
      !r.body.includes('Application error: a client-side exception'),
  });
  contentChecksPass.add(ok);
  return ok;
}

function assertCatalogJson(res) {
  const ok = check(res, {
    'catalog status 200': (r) => r.status === 200,
    'catalog public JSON without private bookings': (r) => {
      try {
        const data = JSON.parse(r.body);
        return (
          Array.isArray(data.products) &&
          Array.isArray(data.stayProperties) &&
          Array.isArray(data.fleetVehicles) &&
          data.stayBookings === undefined &&
          data.carHireBookings === undefined
        );
      } catch {
        return false;
      }
    },
  });
  contentChecksPass.add(ok);
  return ok;
}

function assertAvailabilityJson(res) {
  const ok = check(res, {
    'availability status 200': (r) => r.status === 200,
    'availability payload valid': (r) => {
      try {
        const data = JSON.parse(r.body);
        return (
          typeof data.propertyId === 'string' &&
          Array.isArray(data.blockedRanges) &&
          Array.isArray(data.unitBlockedRanges)
        );
      } catch {
        return false;
      }
    },
  });
  contentChecksPass.add(ok);
  return ok;
}

export default function (data) {
  const startedAtMs = data?.startedAtMs || Date.now();
  const roll = Math.random();

  if (roll < 0.4) {
    // 40%: Storefront browsing (/, /connectivity, /shop/clothes)
    const path = pickRandom(STOREFRONT_PAGES);
    const res = http.get(`${TARGET_URL}${path}`, {
      tags: { endpoint_group: 'cached_pages', route: path },
    });
    cachedPageLatency.add(res.timings.duration);
    recordStageSample(startedAtMs, res);
    assertHtmlPage(res, path);
  } else if (roll < 0.7) {
    // 30%: Detail & Quick-View browsing (/stays, /car-hire, /connectivity?item=..., /api/catalog)
    const path = pickRandom(DETAIL_PATHS);
    const isApi = path.startsWith('/api/');
    const res = http.get(`${TARGET_URL}${path}`, {
      tags: {
        endpoint_group: isApi ? 'dynamic_api' : 'cached_pages',
        route: path.split('?')[0],
      },
    });
    recordStageSample(startedAtMs, res);
    if (isApi) {
      dynamicApiLatency.add(res.timings.duration);
      assertCatalogJson(res);
    } else {
      cachedPageLatency.add(res.timings.duration);
      assertHtmlPage(res, path);
    }
  } else if (roll < 0.9) {
    // 20%: Dynamic availability reads (Whole Bungalow + individual rooms)
    const unit = pickRandom(AVAILABILITY_UNITS);
    const res = http.get(
      `${TARGET_URL}/api/stays/availability?unit=${encodeURIComponent(unit)}`,
      {
        tags: {
          endpoint_group: 'dynamic_api',
          route: '/api/stays/availability',
        },
      }
    );
    dynamicApiLatency.add(res.timings.duration);
    recordStageSample(startedAtMs, res);
    assertAvailabilityJson(res);
  } else {
    // 10%: Safe read/validation probes (ZERO writes, ZERO Paystack/WhatsApp triggers)
    const path = pickRandom(SAFE_READ_PROBES);
    const res = http.get(`${TARGET_URL}${path}`, {
      tags: { endpoint_group: 'cached_pages', route: path },
    });
    cachedPageLatency.add(res.timings.duration);
    recordStageSample(startedAtMs, res);
    assertHtmlPage(res, path);
  }

  // Realistic human think time: 1 to 4 seconds
  sleep(1 + Math.random() * 3);
}
