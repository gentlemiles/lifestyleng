import http from 'k6/http';
import { check, sleep } from 'k6';
import { Counter, Rate } from 'k6/metrics';

const TARGET_URL = (__ENV.TARGET_URL || 'http://127.0.0.1:3000').replace(/\/+$/, '');
const AUDIT_CACHE = __ENV.CI_PERF_AUDIT === '1';

const warmCacheMisses = new Counter('warm_cache_misses');
const contentChecksPass = new Rate('content_checks_pass');

export const options = {
  stages: [
    { duration: '15s', target: 10 },
    { duration: '35s', target: 100 },
    { duration: '10s', target: 0 },
  ],
  thresholds: {
    http_req_failed: ['rate<0.01'],
    'http_req_duration{endpoint_group:cached_pages}': ['p(95)<500'],
    'http_req_duration{endpoint_group:dynamic_api}': ['p(95)<1000'],
    checks: ['rate>0.99'],
    content_checks_pass: ['rate>0.99'],
    ...(AUDIT_CACHE ? { warm_cache_misses: ['count==0'] } : {}),
  },
};

export function setup() {
  // Warm up ISR pages and CMS RAM/Data Cache before measuring steady-state hits
  const warmupPaths = [
    '/',
    '/connectivity',
    '/shop/clothes',
    '/stays',
    '/car-hire',
    '/api/catalog',
    '/api/stays/availability?unit=whole-bungalow',
  ];

  let baselineDbQueries = 0;
  for (const path of warmupPaths) {
    const res = http.get(`${TARGET_URL}${path}`);
    const q = Number(res.headers['X-Cms-Db-Queries'] || '0');
    if (Number.isFinite(q) && q > baselineDbQueries) {
      baselineDbQueries = q;
    }
  }

  // Second prime read to capture post-warmup baseline query count
  const catalogPrime = http.get(`${TARGET_URL}/api/catalog`);
  const availPrime = http.get(
    `${TARGET_URL}/api/stays/availability?unit=whole-bungalow`
  );
  const maxPrimeQueries = Math.max(
    baselineDbQueries,
    Number(catalogPrime.headers['X-Cms-Db-Queries'] || '0'),
    Number(availPrime.headers['X-Cms-Db-Queries'] || '0')
  );

  return { baselineDbQueries: maxPrimeQueries };
}

const CACHED_ROUTES = ['/', '/connectivity', '/shop/clothes', '/stays', '/car-hire'];
const UNITS = ['whole-bungalow', 'room-kaura-deluxe-1', 'room-kaura-double-1'];

function pick(list) {
  return list[Math.floor(Math.random() * list.length)];
}

export default function (data) {
  const roll = Math.random();

  if (roll < 0.65) {
    const path = pick(CACHED_ROUTES);
    const res = http.get(`${TARGET_URL}${path}`, {
      tags: { endpoint_group: 'cached_pages', route: path },
    });
    const ok = check(res, {
      [`${path} status 200`]: (r) => r.status === 200,
      [`${path} valid HTML`]: (r) =>
        typeof r.body === 'string' &&
        r.body.length > 500 &&
        r.body.includes('Lifestyle') &&
        !r.body.includes('__next_error__'),
    });
    contentChecksPass.add(ok);
  } else if (roll < 0.85) {
    const res = http.get(`${TARGET_URL}/api/catalog`, {
      tags: { endpoint_group: 'dynamic_api', route: '/api/catalog' },
    });
    const ok = check(res, {
      'catalog 200': (r) => r.status === 200,
      'catalog public payload': (r) => {
        try {
          const parsed = JSON.parse(r.body);
          return Array.isArray(parsed.products) && parsed.stayBookings === undefined;
        } catch {
          return false;
        }
      },
    });
    contentChecksPass.add(ok);

    if (AUDIT_CACHE) {
      const nextCache = (
        res.headers['X-Nextjs-Cache'] ||
        res.headers['x-nextjs-cache'] ||
        ''
      ).toUpperCase();
      const cmsCache = (
        res.headers['X-Cms-Cache'] ||
        res.headers['x-cms-cache'] ||
        ''
      ).toUpperCase();
      const dbQueries = Number(
        res.headers['X-Cms-Db-Queries'] ||
          res.headers['x-cms-db-queries'] ||
          '0'
      );
      const isWarmHit =
        nextCache === 'HIT' ||
        nextCache === 'STALE' ||
        (cmsCache === 'HIT' && dbQueries <= data.baselineDbQueries);
      if (!isWarmHit) {
        warmCacheMisses.add(1);
      }
    }
  } else {
    const unit = pick(UNITS);
    const res = http.get(
      `${TARGET_URL}/api/stays/availability?unit=${encodeURIComponent(unit)}`,
      {
        tags: { endpoint_group: 'dynamic_api', route: '/api/stays/availability' },
      }
    );
    const ok = check(res, {
      'availability 200': (r) => r.status === 200,
      'availability JSON valid': (r) => {
        try {
          const parsed = JSON.parse(r.body);
          return typeof parsed.propertyId === 'string' && Array.isArray(parsed.blockedRanges);
        } catch {
          return false;
        }
      },
    });
    contentChecksPass.add(ok);

    if (AUDIT_CACHE) {
      const nextCache = (
        res.headers['X-Nextjs-Cache'] ||
        res.headers['x-nextjs-cache'] ||
        ''
      ).toUpperCase();
      const cmsCache = (
        res.headers['X-Cms-Cache'] ||
        res.headers['x-cms-cache'] ||
        ''
      ).toUpperCase();
      const dbQueries = Number(
        res.headers['X-Cms-Db-Queries'] ||
          res.headers['x-cms-db-queries'] ||
          '0'
      );
      const isWarmHit =
        nextCache === 'HIT' ||
        nextCache === 'STALE' ||
        (cmsCache === 'HIT' && dbQueries <= data.baselineDbQueries);
      if (!isWarmHit) {
        warmCacheMisses.add(1);
      }
    }
  }

  sleep(0.5 + Math.random());
}
