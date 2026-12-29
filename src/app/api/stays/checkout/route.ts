import { NextResponse } from 'next/server';
import { createStayBookingSchema } from '@/lib/validations/contracts';
import { STAY_PAYMENT_HOLD_MINUTES } from '@/lib/stay-availability';
import { createStayBookingOrHold } from '@/server/services/booking-service';
import { checkRateLimit } from '@/server/services/rate-limit';

export const dynamic = 'force-dynamic';

function isLivePaystackConfigured(): boolean {
  if (process.env.ALLOW_LOAD_WRITES === 'true') {
    return false;
  }
  const configuredMode = process.env.NEXT_PUBLIC_PAYMENT_MODE
    ?.trim()
    .toLowerCase();
  if (configuredMode === 'sandbox' || configuredMode === 'manual') {
    return false;
  }
  const key = process.env.PAYSTACK_SECRET_KEY?.trim() ?? '';
  return (
    key.startsWith('sk_live_') && !key.toLowerCase().includes('placeholder')
  );
}

function getClientRateKey(req: Request): string {
  const loadTestVu = req.headers.get('x-load-test-vu')?.trim();
  if (process.env.ALLOW_LOAD_WRITES === 'true' && loadTestVu) {
    return `api:stays:checkout:vu:${loadTestVu}`;
  }
  const forwarded = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  const realIp = req.headers.get('x-real-ip')?.trim();
  return `api:stays:checkout:${forwarded || realIp || 'local'}`;
}

export async function POST(req: Request): Promise<NextResponse> {
  const rate = checkRateLimit({
    bucketKey: getClientRateKey(req),
    maxRequests: 12,
    windowMs: 5 * 60 * 1000,
  });
  if (!rate.allowed) {
    return NextResponse.json(
      {
        error: 'Too many checkout attempts. Please wait a few minutes.',
        code: 'ERR_RATE_LIMITED',
      },
      { status: 429, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: 'Invalid JSON request body.', code: 'ERR_VALIDATION_FAILED' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const parsed = createStayBookingSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message ?? 'Invalid stay booking payload.',
        code: 'ERR_VALIDATION_FAILED',
        fieldErrors: parsed.error.flatten().fieldErrors,
      },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  let created;
  try {
    created = await createStayBookingOrHold({
      ...parsed.data,
      paymentProvider: 'PAYSTACK',
    });
  } catch {
    return NextResponse.json(
      {
        error: 'Database busy while locking dates. Please retry shortly.',
        code: 'ERR_INTERNAL_SERVER',
      },
      { status: 503, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  if (!created.ok) {
    return NextResponse.json(
      {
        error: created.message,
        code: created.code,
        suggestedRoomNames: created.suggestedRoomNames,
      },
      { status: created.status, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const { booking, whatsappConfirmUrl } = created;
  const reference = booking.paymentReference ?? `PSTK_${booking.bookingReference}`;

  const { env } = await import('@/env');
  const callbackBase = env.NEXT_PUBLIC_APP_URL.replace(/\/+$/, '');
  const verifyParams = new URLSearchParams({
    type: 'stay',
    reference,
    order: booking.bookingReference,
    totalKobo: String(booking.totalAmountKobo),
    checkIn: booking.checkInDate,
    checkOut: booking.checkOutDate,
    unit: booking.unitLabel,
    customer: booking.guestName,
  });

  if (isLivePaystackConfigured()) {
    try {
      verifyParams.set('method', 'PAYSTACK');
      const callbackUrl = `${callbackBase}/checkout/verify?${verifyParams.toString()}`;
      const paystackRes = await fetch(
        'https://api.paystack.co/transaction/initialize',
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            email: booking.guestEmail,
            amount: booking.totalAmountKobo,
            reference,
            callback_url: callbackUrl,
            metadata: {
              type: 'STAY_BOOKING',
              bookingId: booking.id,
              bookingReference: booking.bookingReference,
              unitId: booking.unitId,
              unitLabel: booking.unitLabel,
              checkInDate: booking.checkInDate,
              checkOutDate: booking.checkOutDate,
            },
          }),
        }
      );

      if (paystackRes.ok) {
        const paystackJson = (await paystackRes.json()) as {
          status?: boolean;
          data?: { authorization_url?: string };
        };
        if (paystackJson.status && paystackJson.data?.authorization_url) {
          return NextResponse.json(
            {
              bookingId: booking.id,
              bookingReference: booking.bookingReference,
              paymentReference: reference,
              authorizationUrl: paystackJson.data.authorization_url,
              holdExpiresAt: booking.holdExpiresAt,
              holdMinutes: STAY_PAYMENT_HOLD_MINUTES,
              totalAmountKobo: booking.totalAmountKobo,
              paymentMode: 'LIVE',
              whatsappConfirmUrl,
            },
            { status: 200, headers: { 'Cache-Control': 'no-store' } }
          );
        }
      }
    } catch {
      // Fall through to sandbox verification if Paystack init network call fails
    }
  }

  verifyParams.set('method', 'PAYSTACK_SANDBOX');
  return NextResponse.json(
    {
      bookingId: booking.id,
      bookingReference: booking.bookingReference,
      paymentReference: reference,
      authorizationUrl: `/checkout/verify?${verifyParams.toString()}`,
      holdExpiresAt: booking.holdExpiresAt,
      holdMinutes: STAY_PAYMENT_HOLD_MINUTES,
      totalAmountKobo: booking.totalAmountKobo,
      paymentMode: 'SANDBOX',
      whatsappConfirmUrl,
    },
    { status: 200, headers: { 'Cache-Control': 'no-store' } }
  );
}
