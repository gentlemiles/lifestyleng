import { describe, expect, it } from 'vitest';
import { GET as getAdminMediaRoute } from '@/app/api/admin/media/route';
import { setTestAdminSessionOverride } from '@/server/auth/guards';
import {
  isS3StorageConfigured,
  listCommittedPublicImages,
} from '@/server/services/media-library';
import {
  MAX_INLINE_DATA_URI_BYTES,
  cmsImageUrlSchema,
  cmsOptionalImageUrlSchema,
} from '@/lib/validations/contracts';

describe('Public Media Library & Neon Base64 Guard', () => {
  it('lists committed images in public/images/ with clean POSIX root-relative URLs and skips .gitkeep', async () => {
    const assets = await listCommittedPublicImages();
    expect(assets.length).toBeGreaterThan(0);

    for (const asset of assets) {
      expect(asset.url.startsWith('/images/')).toBe(true);
      expect(asset.url.includes('\\')).toBe(false);
      expect(asset.filename).not.toBe('.gitkeep');
      expect(asset.sizeBytes).toBeGreaterThan(0);
    }

    expect(
      assets.some(
        (a) =>
          a.url === '/images/stays/prince-and-princess/living-room-hero.jpg' &&
          a.folder === 'stays'
      )
    ).toBe(true);
    expect(
      assets.some(
        (a) => a.url === '/images/lcn-logo-full.webp' && a.folder === 'brand'
      )
    ).toBe(true);
  });

  it('detects real S3 config vs placeholder defaults accurately', () => {
    expect(isS3StorageConfigured({})).toBe(false);
    expect(
      isS3StorageConfigured({
        S3_ENDPOINT: 'https://s3.eu-west-1.amazonaws.com',
        S3_ACCESS_KEY_ID: 'AKIAIOSFODNN7EXAMPLE',
        S3_SECRET_ACCESS_KEY: 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY',
        S3_BUCKET_NAME: 'lifestyleng-media',
      })
    ).toBe(false);
    expect(
      isS3StorageConfigured({
        S3_ENDPOINT: 'https://account123.r2.cloudflarestorage.com',
        S3_ACCESS_KEY_ID: 'real_r2_access_key_id',
        S3_SECRET_ACCESS_KEY: 'real_r2_secret_access_key_value',
        S3_BUCKET_NAME: 'lifestyleng-prod-media',
      })
    ).toBe(true);
  });

  it('accepts /images/... paths and https:// URLs while blocking large Base64 blobs and unsafe schemes', () => {
    expect(
      cmsImageUrlSchema.safeParse('/images/products/loafers.webp').success
    ).toBe(true);
    expect(
      cmsImageUrlSchema.safeParse('https://images.unsplash.com/photo-1').success
    ).toBe(true);
    expect(cmsOptionalImageUrlSchema.safeParse('').success).toBe(true);
    expect(cmsOptionalImageUrlSchema.safeParse(undefined).success).toBe(true);

    const tinyBase64 = 'data:image/png;base64,iVBORw0KGgo=';
    expect(cmsImageUrlSchema.safeParse(tinyBase64).success).toBe(true);

    const bloatedBase64 = `data:image/jpeg;base64,${'A'.repeat(
      MAX_INLINE_DATA_URI_BYTES + 100
    )}`;
    const bloatedRes = cmsImageUrlSchema.safeParse(bloatedBase64);
    expect(bloatedRes.success).toBe(false);
    if (!bloatedRes.success) {
      expect(bloatedRes.error.issues[0]?.message).toContain('100 KB');
    }

    expect(
      cmsImageUrlSchema.safeParse('data:text/html;base64,PHNjcmlwdD4=').success
    ).toBe(false);
    expect(
      cmsImageUrlSchema.safeParse('javascript:alert(1)').success
    ).toBe(false);
    expect(
      cmsImageUrlSchema.safeParse('//evil.example/img.png').success
    ).toBe(false);
  });

  it('guards GET /api/admin/media behind requireAdmin()', async () => {
    setTestAdminSessionOverride(false);
    const unauthRes = await getAdminMediaRoute();
    expect(unauthRes.status).toBe(401);

    setTestAdminSessionOverride(true);
    try {
      const authRes = await getAdminMediaRoute();
      expect(authRes.status).toBe(200);
      const body = (await authRes.json()) as {
        assets: Array<{ url: string }>;
        hasS3Config: boolean;
        folders: string[];
      };
      expect(Array.isArray(body.assets)).toBe(true);
      expect(body.assets.length).toBeGreaterThan(0);
      expect(body.hasS3Config).toBe(false);
      expect(body.folders).toEqual([
        'products',
        'stays',
        'fleet',
        'pages',
        'brand',
      ]);
    } finally {
      setTestAdminSessionOverride(false);
    }
  });
});
