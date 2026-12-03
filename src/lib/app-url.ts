import { z } from 'zod';

export const DEFAULT_APP_URL = 'https://lifestyleng.org';

const PROTOCOL_PREFIX_RE = /^[a-z][a-z0-9+.-]*:\/\//i;
const BARE_DOMAIN_RE =
  /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+(?::\d{1,5})?(?:\/[^\s]*)?$/i;
const BARE_LOCALHOST_RE = /^localhost(?::\d{1,5})?(?:\/[^\s]*)?$/i;

export function buildSafeUrlDiagnostic(raw: unknown): string {
  if (typeof raw !== 'string') {
    return `type=${typeof raw}, length=0, startsWithHttp=false`;
  }
  const trimmed = raw.trim();
  return `length=${trimmed.length}, startsWithHttp=${/^https?:\/\//i.test(trimmed)}`;
}

/**
 * Normalizes NEXT_PUBLIC_APP_URL before Zod URL validation:
 * - Converts non-string / empty / whitespace-only values to `undefined` so the default applies.
 * - Trims whitespace and strips accidental wrapping single or double quotes.
 * - Prepends `https://` to bare domains (e.g. `lifestyleng.org`) and removes trailing slashes.
 */
export function normalizeAppUrl(raw: unknown): string | undefined {
  if (typeof raw !== 'string') {
    return undefined;
  }

  let cleaned = raw.trim();

  while (
    cleaned.length >= 2 &&
    ((cleaned.startsWith('"') && cleaned.endsWith('"')) ||
      (cleaned.startsWith("'") && cleaned.endsWith("'")))
  ) {
    cleaned = cleaned.slice(1, -1).trim();
  }

  if (cleaned.length === 0) {
    return undefined;
  }

  if (!PROTOCOL_PREFIX_RE.test(cleaned)) {
    if (BARE_DOMAIN_RE.test(cleaned)) {
      cleaned = `https://${cleaned}`;
    } else if (BARE_LOCALHOST_RE.test(cleaned)) {
      cleaned = `http://${cleaned}`;
    }
  }

  return cleaned.replace(/\/+$/, '');
}

export const nextPublicAppUrlSchema = z.preprocess(
  normalizeAppUrl,
  z
    .string()
    .superRefine((val, ctx) => {
      try {
        const parsed = new URL(val);
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
          ctx.addIssue({
            code: z.ZodIssueCode.invalid_string,
            validation: 'url',
            message: `Invalid NEXT_PUBLIC_APP_URL (${buildSafeUrlDiagnostic(val)}). Must start with http:// or https://.`,
          });
        }
      } catch {
        ctx.addIssue({
          code: z.ZodIssueCode.invalid_string,
          validation: 'url',
          message: `Invalid NEXT_PUBLIC_APP_URL (${buildSafeUrlDiagnostic(val)}). Expected a valid URL such as ${DEFAULT_APP_URL}.`,
        });
      }
    })
    .default(DEFAULT_APP_URL)
);

export function resolveAppUrl(raw: unknown): string {
  const parsed = nextPublicAppUrlSchema.safeParse(raw);
  return parsed.success ? parsed.data : DEFAULT_APP_URL;
}
