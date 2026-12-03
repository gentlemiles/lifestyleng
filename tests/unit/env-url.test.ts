import { describe, expect, it } from 'vitest';
import {
  DEFAULT_APP_URL,
  nextPublicAppUrlSchema,
  normalizeAppUrl,
  resolveAppUrl,
} from '@/lib/app-url';

describe('NEXT_PUBLIC_APP_URL Normalization & Validation (src/lib/app-url.ts)', () => {
  it('defaults undefined, empty, whitespace-only, and empty quoted strings to https://lifestyleng.org', () => {
    expect(nextPublicAppUrlSchema.parse(undefined)).toBe(DEFAULT_APP_URL);
    expect(nextPublicAppUrlSchema.parse('')).toBe(DEFAULT_APP_URL);
    expect(nextPublicAppUrlSchema.parse('   ')).toBe(DEFAULT_APP_URL);
    expect(nextPublicAppUrlSchema.parse('""')).toBe(DEFAULT_APP_URL);
    expect(nextPublicAppUrlSchema.parse("''")).toBe(DEFAULT_APP_URL);
    expect(normalizeAppUrl(null)).toBeUndefined();
  });

  it('strips accidental wrapping quotes, trims whitespace, and removes trailing slashes', () => {
    expect(nextPublicAppUrlSchema.parse('"https://lifestyleng.org"')).toBe(
      'https://lifestyleng.org'
    );
    expect(nextPublicAppUrlSchema.parse("'https://lifestyleng.org/'")).toBe(
      'https://lifestyleng.org'
    );
    expect(
      nextPublicAppUrlSchema.parse('  "https://lifestyleng.org///"  ')
    ).toBe('https://lifestyleng.org');
  });

  it('prepends https:// to bare domains and http:// to bare localhost', () => {
    expect(nextPublicAppUrlSchema.parse('lifestyleng.org')).toBe(
      'https://lifestyleng.org'
    );
    expect(nextPublicAppUrlSchema.parse('www.lifestyleng.org')).toBe(
      'https://www.lifestyleng.org'
    );
    expect(nextPublicAppUrlSchema.parse('"lifestyleng.org/"')).toBe(
      'https://lifestyleng.org'
    );
    expect(nextPublicAppUrlSchema.parse('localhost:3000')).toBe(
      'http://localhost:3000'
    );
  });

  it('rejects genuinely malformed URLs with safe non-secret diagnostic hints', () => {
    const malformed = nextPublicAppUrlSchema.safeParse('not a url');
    expect(malformed.success).toBe(false);
    if (!malformed.success) {
      const msg = malformed.error.issues[0]?.message ?? '';
      expect(msg).toContain('length=9');
      expect(msg).toContain('startsWithHttp=false');
      expect(msg).not.toContain('not a url');
    }

    const badProtocol = nextPublicAppUrlSchema.safeParse(
      'ftp://lifestyleng.org'
    );
    expect(badProtocol.success).toBe(false);
    expect(resolveAppUrl('not a url')).toBe(DEFAULT_APP_URL);
  });
});
