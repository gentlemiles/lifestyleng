import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  VERTICAL_IMAGE_TARGETS,
  clampCropRect,
  computeFitDimensions,
  generateCleanWebpFilename,
  sanitizeImageBaseName,
} from '@/lib/client-image-optimizer';
import {
  SAFE_WEBP_FILENAME_REGEX,
  commitMediaBatchToGithub,
  deleteMediaFileFromGithub,
  isValidUploadVertical,
  isValidWebpMagicBytes,
  resolveActiveUploadProvider,
  validateDeletableMediaPath,
  validateProxyMediaPath,
} from '@/server/services/github-media';
import {
  findCmsMediaReferences,
  scanCmsMediaUsage,
} from '@/server/services/media-usage';
import { POST as commitMediaRoute } from '@/app/api/admin/media/commit/route';
import { POST as deleteMediaRoute } from '@/app/api/admin/media/delete/route';
import { GET as listAdminMediaRoute } from '@/app/api/admin/media/route';
import { GET as proxyMediaRoute } from '@/app/api/media/[...path]/route';
import { setTestAdminSessionOverride } from '@/server/auth/guards';

function makeValidWebpBytes(payloadText = 'demo'): Uint8Array {
  const payload = Buffer.from(payloadText, 'utf8');
  const buf = Buffer.alloc(16 + payload.length);
  buf.write('RIFF', 0, 'ascii');
  buf.writeUInt32LE(buf.length - 8, 4);
  buf.write('WEBP', 8, 'ascii');
  buf.write('VP8 ', 12, 'ascii');
  payload.copy(buf, 16);
  return new Uint8Array(buf);
}

describe('Client Image Optimizer Helpers & Vertical Targets', () => {
  it('sanitizes filenames into strict lowercase kebab-case .webp names', () => {
    expect(sanitizeImageBaseName('IMG_2026 (MTN 5G Router)!!.JPG')).toBe(
      'img-2026-mtn-5g-router'
    );
    expect(sanitizeImageBaseName('Café Crème Loafers.png')).toBe(
      'cafe-creme-loafers'
    );
    expect(sanitizeImageBaseName('   ...   ')).toBe('photo');

    const fixedDate = new Date('2026-12-05T10:00:00Z');
    const generated = generateCleanWebpFilename(
      'MTN 5G Broadband Router!',
      fixedDate,
      'a3f9'
    );
    expect(generated).toBe('mtn-5g-broadband-router-20261205-a3f9.webp');
    expect(SAFE_WEBP_FILENAME_REGEX.test(generated)).toBe(true);
  });

  it('fits images proportionally inside vertical caps without upscaling smaller photos', () => {
    // Large landscape into connectivity (1080x1080)
    expect(
      computeFitDimensions(
        4000,
        3000,
        VERTICAL_IMAGE_TARGETS.connectivity.maxWidth,
        VERTICAL_IMAGE_TARGETS.connectivity.maxHeight
      )
    ).toEqual({ width: 1080, height: 810 });

    // Smaller photo must NOT be upscaled
    expect(
      computeFitDimensions(
        640,
        480,
        VERTICAL_IMAGE_TARGETS.stays.maxWidth,
        VERTICAL_IMAGE_TARGETS.stays.maxHeight
      )
    ).toEqual({ width: 640, height: 480 });

    // Tall portrait into products (1080x1250)
    expect(
      computeFitDimensions(
        2000,
        3000,
        VERTICAL_IMAGE_TARGETS.products.maxWidth,
        VERTICAL_IMAGE_TARGETS.products.maxHeight
      )
    ).toEqual({ width: 833, height: 1250 });

    // Default vertical aspect presets & crop clamping
    expect(VERTICAL_IMAGE_TARGETS.connectivity.defaultAspect).toBe('1:1');
    expect(VERTICAL_IMAGE_TARGETS.products.aspectPresets).toContain('4:5');
    expect(VERTICAL_IMAGE_TARGETS.stays.defaultAspect).toBe('3:2');
    expect(VERTICAL_IMAGE_TARGETS.fleet.defaultAspect).toBe('3:2');
    expect(VERTICAL_IMAGE_TARGETS.pages.defaultAspect).toBe('16:9');

    expect(
      clampCropRect({ x: -20, y: 100, width: 2500, height: 900 }, 1200, 800)
    ).toEqual({ x: 0, y: 100, width: 1200, height: 700 });
  });
});

describe('GitHub Media Security Validators & Provider Priority', () => {
  it('enforces vertical allowlist, WebP RIFF/WEBP magic bytes, and strict proxy path validation', () => {
    expect(isValidUploadVertical('connectivity')).toBe(true);
    expect(isValidUploadVertical('products')).toBe(true);
    expect(isValidUploadVertical('stays')).toBe(true);
    expect(isValidUploadVertical('fleet')).toBe(true);
    expect(isValidUploadVertical('pages')).toBe(true);
    expect(isValidUploadVertical('brand')).toBe(false);
    expect(isValidUploadVertical('../src')).toBe(false);

    expect(isValidWebpMagicBytes(makeValidWebpBytes())).toBe(true);
    expect(
      isValidWebpMagicBytes(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a]))
    ).toBe(false);

    // Valid proxy paths
    expect(
      validateProxyMediaPath([
        'connectivity',
        'mtn-5g-router-20261205-a3f9.webp',
      ])
    ).toEqual({
      valid: true,
      vertical: 'connectivity',
      repoPath: 'public/images/connectivity/mtn-5g-router-20261205-a3f9.webp',
      contentType: 'image/webp',
    });

    expect(
      validateProxyMediaPath([
        'stays',
        'prince-and-princess',
        'deluxe-room-1.webp',
      ])
    ).toEqual({
      valid: true,
      vertical: 'stays',
      repoPath: 'public/images/stays/prince-and-princess/deluxe-room-1.webp',
      contentType: 'image/webp',
    });

    // Traversal & non-media rejections
    expect(validateProxyMediaPath(['..', '..', '.env']).valid).toBe(false);
    expect(validateProxyMediaPath(['connectivity', '..%2fsecret.webp']).valid).toBe(
      false
    );
    expect(validateProxyMediaPath(['src', 'env.ts']).valid).toBe(false);
    expect(validateProxyMediaPath(['products', 'UPPERCASE.webp']).valid).toBe(
      false
    );
    expect(validateProxyMediaPath(['products', 'script.js']).valid).toBe(false);
    expect(validateProxyMediaPath(['products']).valid).toBe(false);
    expect(
      validateProxyMediaPath(['stays', 'a', 'b', 'too-deep.webp']).valid
    ).toBe(false);
  });

  it('prioritizes S3 over GitHub Media API and falls back to none cleanly', () => {
    expect(resolveActiveUploadProvider({})).toBe('none');
    expect(
      resolveActiveUploadProvider({
        GITHUB_MEDIA_TOKEN: 'github_pat_live_token_123456',
      })
    ).toBe('github');
    expect(
      resolveActiveUploadProvider({
        S3_ENDPOINT: 'https://account123.r2.cloudflarestorage.com',
        S3_ACCESS_KEY_ID: 'real_r2_key_id',
        S3_SECRET_ACCESS_KEY: 'real_r2_secret_key_value',
        S3_BUCKET_NAME: 'lifestyleng-prod-media',
        GITHUB_MEDIA_TOKEN: 'github_pat_live_token_123456',
      })
    ).toBe('s3');
  });
});

describe('GitHub Atomic Batch Commit (Mocked Fetch)', () => {
  it('commits multiple WebP files in one single atomic GitHub commit and retries once on 409 ref conflict', async () => {
    const calls: Array<{ url: string; method: string; body?: unknown }> = [];
    let patchAttempts = 0;

    const mockFetch = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
        const url = String(input);
        const method = init?.method ?? 'GET';
        const body =
          typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
        calls.push({ url, method, body });

        if (url.endsWith('/git/blobs') && method === 'POST') {
          const blobIdx = calls.filter((c) => c.url.endsWith('/git/blobs')).length;
          return new Response(JSON.stringify({ sha: `blob-sha-${blobIdx}` }), {
            status: 201,
          });
        }

        if (url.endsWith('/git/ref/heads/main') && method === 'GET') {
          const sha = patchAttempts === 0 ? 'head-sha-1' : 'head-sha-2';
          return new Response(JSON.stringify({ object: { sha } }), {
            status: 200,
          });
        }

        if (url.includes('/git/commits/head-sha-') && method === 'GET') {
          return new Response(
            JSON.stringify({ tree: { sha: 'base-tree-sha' } }),
            { status: 200 }
          );
        }

        if (url.endsWith('/git/trees') && method === 'POST') {
          return new Response(JSON.stringify({ sha: 'new-tree-sha' }), {
            status: 201,
          });
        }

        if (url.endsWith('/git/commits') && method === 'POST') {
          return new Response(
            JSON.stringify({ sha: `new-commit-sha-${patchAttempts + 1}` }),
            { status: 201 }
          );
        }

        if (url.endsWith('/git/refs/heads/main') && method === 'PATCH') {
          patchAttempts += 1;
          if (patchAttempts === 1) {
            return new Response(
              JSON.stringify({ message: 'Update is not a fast forward' }),
              { status: 409 }
            );
          }
          return new Response(JSON.stringify({ ref: 'refs/heads/main' }), {
            status: 200,
          });
        }

        return new Response('unexpected', { status: 500 });
      }
    ) as unknown as typeof fetch;

    const result = await commitMediaBatchToGithub({
      vertical: 'connectivity',
      files: [
        {
          clientId: 'c1',
          fileName: 'mtn-5g-mifi-20261205-a1b2.webp',
          bytes: makeValidWebpBytes('img1'),
        },
        {
          clientId: 'c2',
          fileName: 'mtn-4g-mifi-20261205-c3d4.webp',
          bytes: makeValidWebpBytes('img2'),
        },
        {
          clientId: 'c3',
          fileName: 'mtn-5g-phone-20261205-e5f6.webp',
          bytes: makeValidWebpBytes('img3'),
        },
      ],
      config: {
        token: 'github_pat_test_secret',
        owner: 'gentlemiles',
        repo: 'lifestyleng',
        fullRepo: 'gentlemiles/lifestyleng',
        branch: 'main',
      },
      fetchImpl: mockFetch,
    });

    expect(result.commitSha).toBe('new-commit-sha-2');
    expect(result.provider).toBe('github');
    expect(result.uploaded).toEqual([
      {
        clientId: 'c1',
        path: '/images/connectivity/mtn-5g-mifi-20261205-a1b2.webp',
      },
      {
        clientId: 'c2',
        path: '/images/connectivity/mtn-4g-mifi-20261205-c3d4.webp',
      },
      {
        clientId: 'c3',
        path: '/images/connectivity/mtn-5g-phone-20261205-e5f6.webp',
      },
    ]);

    // Blobs created once (3 calls) even across the 409 retry
    expect(calls.filter((c) => c.url.endsWith('/git/blobs'))).toHaveLength(3);
    expect(patchAttempts).toBe(2);

    const treeCall = calls.find((c) => c.url.endsWith('/git/trees'));
    expect(treeCall?.body).toEqual({
      base_tree: 'base-tree-sha',
      tree: [
        {
          path: 'public/images/connectivity/mtn-5g-mifi-20261205-a1b2.webp',
          mode: '100644',
          type: 'blob',
          sha: 'blob-sha-1',
        },
        {
          path: 'public/images/connectivity/mtn-4g-mifi-20261205-c3d4.webp',
          mode: '100644',
          type: 'blob',
          sha: 'blob-sha-2',
        },
        {
          path: 'public/images/connectivity/mtn-5g-phone-20261205-e5f6.webp',
          mode: '100644',
          type: 'blob',
          sha: 'blob-sha-3',
        },
      ],
    });

    const commitCall = calls.find(
      (c) => c.url.endsWith('/git/commits') && c.method === 'POST'
    );
    expect((commitCall?.body as { message: string }).message).toBe(
      'chore(media): upload 3 connectivity images via CMS'
    );
  });
});

describe('API Routes: /api/admin/media/commit & /api/media/[...path]', () => {
  afterEach(() => {
    setTestAdminSessionOverride(false);
  });

  it('guards /api/admin/media/commit with requireAdmin(), validates magic bytes, and returns 503 when token is unset', async () => {
    setTestAdminSessionOverride(false);
    const unauthForm = new FormData();
    unauthForm.append('vertical', 'products');
    const unauthRes = await commitMediaRoute(
      new Request('http://localhost/api/admin/media/commit', {
        method: 'POST',
        body: unauthForm,
      })
    );
    expect(unauthRes.status).toBe(401);

    setTestAdminSessionOverride(true);

    // Spoofed non-WebP bytes must be rejected with 400
    const badMagicForm = new FormData();
    badMagicForm.append('vertical', 'products');
    badMagicForm.append('clientIds', 'c1');
    badMagicForm.append(
      'files',
      new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], 'fake-photo.webp', {
        type: 'image/webp',
      })
    );
    const badMagicRes = await commitMediaRoute(
      new Request('http://localhost/api/admin/media/commit', {
        method: 'POST',
        body: badMagicForm,
      })
    );
    expect(badMagicRes.status).toBe(400);

    // Valid WebP with no GITHUB_MEDIA_TOKEN returns clear 503
    const prevToken = process.env.GITHUB_MEDIA_TOKEN;
    delete process.env.GITHUB_MEDIA_TOKEN;
    try {
      const validForm = new FormData();
      validForm.append('vertical', 'products');
      validForm.append('clientIds', 'c1');
      validForm.append(
        'files',
        new File([Buffer.from(makeValidWebpBytes('ok'))], 'shirt-20261205-abcd.webp', {
          type: 'image/webp',
        })
      );
      const res503 = await commitMediaRoute(
        new Request('http://localhost/api/admin/media/commit', {
          method: 'POST',
          body: validForm,
        })
      );
      expect(res503.status).toBe(503);
      const body = (await res503.json()) as { error: string };
      expect(body.error).toContain('GITHUB_MEDIA_TOKEN');
    } finally {
      if (prevToken !== undefined) {
        process.env.GITHUB_MEDIA_TOKEN = prevToken;
      }
    }
  });

  it('rejects traversal and disallowed folders in /api/media/[...path] with 404 no-store', async () => {
    const res = await proxyMediaRoute(
      new Request('http://localhost/api/media/..%2F..%2F.env'),
      { params: Promise.resolve({ path: ['..', '..', '.env'] }) }
    );
    expect(res.status).toBe(404);
    expect(res.headers.get('Cache-Control')).toBe('no-store');
  });
});

describe('CMS Media Usage Scanner & Guarded Library Deletion', () => {
  afterEach(() => {
    setTestAdminSessionOverride(false);
  });

  it('scans all cms_state divisions and normalizes URLs when reporting usedBy labels', () => {
    const mockStore = {
      products: [
        {
          id: 'p1',
          division: 'MTN_SERVICES' as const,
          subPillar: 'MTN_HARDWARE' as const,
          slug: 'mtn-5g-mifi',
          title: 'MTN 5G Pocket MiFi',
          description: 'Portable 5G',
          basePriceKobo: 6_300_000,
          images: [
            '/images/connectivity/mtn-5g-mifi-01.webp',
            'https://lifestyleng.org/images/connectivity/shared.webp?v=2',
          ],
          specifications: {},
          isWuyePickupEligible: true,
          variants: [],
        },
      ],
      stayProperties: [
        {
          id: 's1',
          slug: 'kaura-bungalow',
          title: '2-Bed Estate Suite',
          subtitle: 'Kaura',
          category: 'Executive Suite',
          district: 'Kaura',
          estateName: 'Prince & Princess',
          address: 'Kaura, Abuja',
          bedrooms: 2,
          bathrooms: 2,
          maxGuests: 4,
          livingRoomSizeSqm: 20,
          defaultEnsuiteSizeSqm: 3,
          nightlyRateKobo: 12_000_000,
          weeklyRateKobo: 70_000_000,
          monthlyRateKobo: 250_000_000,
          cautionDepositKobo: 5_000_000,
          aboutIntro: '',
          ourPromise: '',
          amenityGroups: [],
          rooms: [
            {
              id: 'r1',
              name: 'Master Suite',
              roomSizeSqm: 18,
              ensuiteSizeSqm: 3,
              bedType: 'King',
              occupancy: 2,
              nightlyRateKobo: 6_000_000,
              imageUrl: '/images/stays/master-suite-01.webp',
            },
          ],
          amenities: [],
          images: ['/images/stays/suite-hero-01.webp'],
          isFlagship: false,
          blockedDates: [],
        },
      ],
      fleetVehicles: [
        {
          id: 'f1',
          slug: 'prado-txl',
          name: 'Toyota Prado TXL',
          category: 'LUXURY_SUV' as const,
          hourlyRateKobo: 2_500_000,
          dailyIntraCityRateKobo: 15_000_000,
          airportTransferRateKobo: 7_000_000,
          airportDropoffRateKobo: 6_000_000,
          interStatePricingMode: 'DISTANCE_QUOTE' as const,
          interStateDailyRateKobo: null,
          passengerCapacity: 5,
          luggageCapacity: 4,
          imageUrl: '/images/fleet/prado-01.webp',
          isAvailable: true,
        },
      ],
      pages: [
        {
          path: '/' as const,
          pageName: 'Homepage',
          heroEyebrow: 'Abuja',
          heroHeadline: 'LifestyleNG',
          heroDescription: 'Unified platform',
          primaryCtaText: 'Shop',
          primaryCtaHref: '/shop/clothes',
          heroTiles: [
            {
              id: 't1',
              label: 'Connectivity Tile',
              imageUrl: '/images/connectivity/shared.webp',
              href: '/connectivity',
            },
          ],
          customSections: [
            {
              id: 'sec1',
              title: 'Promo Banner',
              description: 'Save',
              imageUrl: '/images/pages/promo-01.webp',
            },
          ],
          updatedAt: new Date().toISOString(),
        },
      ],
    };

    const usage = scanCmsMediaUsage(mockStore);
    expect(usage.get('/images/connectivity/mtn-5g-mifi-01.webp')).toEqual([
      'MTN 5G Pocket MiFi',
    ]);
    expect(usage.get('/images/connectivity/shared.webp')).toEqual([
      'Homepage: Connectivity Tile',
      'MTN 5G Pocket MiFi',
    ]);
    expect(usage.get('/images/stays/master-suite-01.webp')).toEqual([
      '2-Bed Estate Suite (Master Suite)',
    ]);
    expect(usage.get('/images/fleet/prado-01.webp')).toEqual([
      'Toyota Prado TXL',
    ]);
    expect(usage.get('/images/pages/promo-01.webp')).toEqual([
      'Homepage: Promo Banner',
    ]);
    expect(
      findCmsMediaReferences(mockStore, '/images/products/unused-item.webp')
    ).toEqual([]);
  });

  it('strictly validates deletable library paths and executes GitHub SHA lookup + DELETE', async () => {
    expect(
      validateDeletableMediaPath('/images/products/loafers-20261205-a1b2.webp')
        .valid
    ).toBe(true);
    expect(validateDeletableMediaPath('/images/lcn-logo-full.png').valid).toBe(
      false
    );
    expect(
      validateDeletableMediaPath('/images/stays/prince-and-princess/hero.webp')
        .valid
    ).toBe(false);
    expect(
      validateDeletableMediaPath('/images/products/../.env').valid
    ).toBe(false);

    const calls: Array<{ url: string; method: string; body?: unknown }> = [];
    const mockFetch = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
        const url = String(input);
        const method = init?.method ?? 'GET';
        const body =
          typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
        calls.push({ url, method, body });

        if (method === 'GET') {
          return new Response(JSON.stringify({ sha: 'file-blob-sha-99' }), {
            status: 200,
          });
        }
        return new Response(
          JSON.stringify({ commit: { sha: 'delete-commit-sha-42' } }),
          { status: 200 }
        );
      }
    ) as unknown as typeof fetch;

    const deleted = await deleteMediaFileFromGithub({
      path: '/images/products/old-item-20261205-1234.webp',
      config: {
        token: 'github_pat_test',
        owner: 'gentlemiles',
        repo: 'lifestyleng',
        fullRepo: 'gentlemiles/lifestyleng',
        branch: 'main',
      },
      fetchImpl: mockFetch,
    });

    expect(deleted).toEqual({
      deletedPath: '/images/products/old-item-20261205-1234.webp',
      commitSha: 'delete-commit-sha-42',
    });
    expect(calls[1]?.method).toBe('DELETE');
    expect(calls[1]?.body).toEqual({
      message: 'chore(media): delete unused old-item-20261205-1234.webp via CMS',
      sha: 'file-blob-sha-99',
      branch: 'main',
    });
  });

  it('blocks deleting an in-use file via POST /api/admin/media/delete with HTTP 409 and returns inUse metadata in GET /api/admin/media', async () => {
    setTestAdminSessionOverride(false);
    const unauth = await deleteMediaRoute(
      new Request('http://localhost/api/admin/media/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          path: '/images/connectivity/mtn-5g-router-studio-01.webp',
        }),
      })
    );
    expect(unauth.status).toBe(401);

    setTestAdminSessionOverride(true);

    // Invalid path rejected with 400
    const badPath = await deleteMediaRoute(
      new Request('http://localhost/api/admin/media/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: '/images/../../.env' }),
      })
    );
    expect(badPath.status).toBe(400);

    // In-use seeded MTN router image MUST return 409 Conflict with usedBy labels
    const inUseRes = await deleteMediaRoute(
      new Request('http://localhost/api/admin/media/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          path: '/images/connectivity/mtn-5g-router-studio-01.webp',
        }),
      })
    );
    expect(inUseRes.status).toBe(409);
    const inUseBody = (await inUseRes.json()) as {
      error: string;
      usedBy: string[];
    };
    expect(inUseBody.error).toBe('File is still in use');
    expect(inUseBody.usedBy).toContain('MTN 5G Broadband Router');

    // GET /api/admin/media attaches inUse & usedBy accurately
    const listRes = await listAdminMediaRoute();
    expect(listRes.status).toBe(200);
    const listBody = (await listRes.json()) as {
      assets: Array<{
        url: string;
        inUse: boolean;
        usedBy: string[];
        canDelete: boolean;
      }>;
    };
    const routerAsset = listBody.assets.find(
      (a) => a.url === '/images/connectivity/mtn-5g-router-studio-01.webp'
    );
    expect(routerAsset?.inUse).toBe(true);
    expect(routerAsset?.usedBy).toContain('MTN 5G Broadband Router');
    expect(routerAsset?.canDelete).toBe(false);

    // Unused valid path returns 503 when GITHUB_MEDIA_TOKEN is unset
    const prevToken = process.env.GITHUB_MEDIA_TOKEN;
    delete process.env.GITHUB_MEDIA_TOKEN;
    try {
      const res503 = await deleteMediaRoute(
        new Request('http://localhost/api/admin/media/delete', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            path: '/images/products/unused-sample-20261205-abcd.webp',
          }),
        })
      );
      expect(res503.status).toBe(503);
    } finally {
      if (prevToken !== undefined) {
        process.env.GITHUB_MEDIA_TOKEN = prevToken;
      }
    }
  });
});
