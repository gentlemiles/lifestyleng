import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { env } from '@/env';
import { confirmStayPaymentByReference } from '@/server/services/booking-service';
import { processIdempotentPaymentWebhook } from '@/server/services/payment-reconciler';

export const dynamic = 'force-dynamic';

interface PaystackWebhookPayload {
  event: string;
  data: {
    id: string | number;
    reference: string;
    amount: number;
  };
}

export async function POST(req: Request): Promise<NextResponse> {
  const rawBody = await req.text();
  const signature = req.headers.get('x-paystack-signature');

  if (!signature) {
    return NextResponse.json({ error: 'Missing signature' }, { status: 401 });
  }

  const expectedHash = crypto
    .createHmac('sha512', env.PAYSTACK_SECRET_KEY)
    .update(rawBody)
    .digest('hex');

  if (
    expectedHash.length !== signature.length ||
    !crypto.timingSafeEqual(Buffer.from(expectedHash), Buffer.from(signature))
  ) {
    return NextResponse.json(
      { error: 'Invalid cryptographic signature' },
      { status: 401 }
    );
  }

  const event = JSON.parse(rawBody) as PaystackWebhookPayload;

  if (event.event === 'charge.success') {
    const reference = String(event.data.reference);
    const amountPaidKobo = Number(event.data.amount);

    const stayOutcome = await confirmStayPaymentByReference({
      reference,
      amountPaidKobo,
    });

    if (!stayOutcome.found) {
      await processIdempotentPaymentWebhook({
        provider: 'PAYSTACK',
        providerEventId: String(event.data.id),
        eventType: event.event,
        reference,
        amountPaidKobo,
        rawPayload: event,
      });
    }
  }

  return NextResponse.json({ received: true }, { status: 200 });
}
