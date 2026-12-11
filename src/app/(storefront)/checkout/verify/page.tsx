import Link from 'next/link';
import {
  CheckCircle2,
  MapPin,
  MessageCircle,
  Building2,
  FlaskConical,
  ShoppingBag,
  Phone,
  ArrowRight,
  Car,
} from 'lucide-react';
import { formatKoboToNaira } from '@/lib/money';
import {
  OFFICIAL_DISPLAY_PHONES,
  WhatsAppTemplates,
  buildWhatsAppUrl,
} from '@/lib/whatsapp';
import { CheckoutVerifyEffects } from '@/components/commerce/checkout-verify-effects';
import { confirmStayPaymentByReference } from '@/server/services/booking-service';

export const dynamic = 'force-dynamic';

function parseSafeKobo(raw: string | undefined): number {
  if (!raw) return 0;
  const parsed = Number(raw);
  return Number.isInteger(parsed) && parsed >= 0 ? parsed : 0;
}

function getFulfillmentText(fulfillment: string): string {
  if (fulfillment === 'WUYE_IN_STORE_PICKUP') {
    return 'In-Store Pickup — Suite 83 / Block B70, H&A Plaza, Wuye, Abuja (₦0)';
  }
  if (fulfillment === 'INTER_STATE_DELIVERY') {
    return 'Inter-State Courier Delivery (36 States)';
  }
  return 'Abuja Same-Day Doorstep Delivery';
}

export default async function CheckoutVerifyPage({
  searchParams,
}: {
  searchParams: Promise<{
    type?: string;
    reference?: string;
    trxref?: string;
    order?: string;
    totalKobo?: string;
    subtotalKobo?: string;
    deliveryKobo?: string;
    fulfillment?: string;
    method?: string;
    items?: string;
    customer?: string;
    checkIn?: string;
    checkOut?: string;
    unit?: string;
  }>;
}) {
  const params = await searchParams;
  const orderNumber = params.order?.trim() ?? '';
  const reference = (params.reference ?? params.trxref)?.trim() ?? '';
  const isStayVerification =
    params.type === 'stay' || reference.startsWith('PSTK_LNG-STAY-');

  if (isStayVerification && reference) {
    let verifiedAmountKobo: number | undefined;
    let liveVerified = false;
    const isSandboxStay = params.method === 'PAYSTACK_SANDBOX';

    const paystackKey = process.env.PAYSTACK_SECRET_KEY?.trim() ?? '';
    if (
      !isSandboxStay &&
      paystackKey.startsWith('sk_live_') &&
      !paystackKey.toLowerCase().includes('placeholder')
    ) {
      try {
        const res = await fetch(
          `https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`,
          {
            headers: { Authorization: `Bearer ${paystackKey}` },
            cache: 'no-store',
          }
        );
        if (res.ok) {
          const json = (await res.json()) as {
            status?: boolean;
            data?: { status?: string; amount?: number };
          };
          if (json.status && json.data?.status === 'success') {
            liveVerified = true;
            verifiedAmountKobo = Number(json.data.amount);
          }
        }
      } catch {
        // Webhook reconciliation also promotes stay status asynchronously
      }
    }

    const stayOutcome =
      liveVerified || isSandboxStay
        ? await confirmStayPaymentByReference({
            reference,
            amountPaidKobo: verifiedAmountKobo,
          })
        : { found: false, promoted: false, booking: null };

    const confirmedBooking = stayOutcome.booking;
    const stayCheckIn = confirmedBooking?.checkInDate ?? params.checkIn ?? '';
    const stayCheckOut = confirmedBooking?.checkOutDate ?? params.checkOut ?? '';
    const stayUnit = confirmedBooking?.unitLabel ?? params.unit ?? 'Selected Stay';
    const stayRef = confirmedBooking?.bookingReference ?? orderNumber;
    const stayTotalKobo =
      confirmedBooking?.totalAmountKobo ?? parseSafeKobo(params.totalKobo);
    const stayGuest = confirmedBooking?.guestName ?? params.customer?.trim() ?? '';
    const carBundleParams = new URLSearchParams({
      from: 'stays',
      bundle: '1',
      ...(stayCheckIn ? { pickupDate: stayCheckIn } : {}),
      ...(stayCheckOut ? { returnDate: stayCheckOut } : {}),
    });

    const stayWhatsappUrl = WhatsAppTemplates.stayReservation({
      ref: stayRef || reference,
      property: `${confirmedBooking?.propertyTitle ?? 'Prince & Princess Estate Bungalow'} — ${stayUnit}`,
      mode: isSandboxStay ? 'Paystack Sandbox Verified' : 'Paystack Paid & Confirmed',
      checkIn: stayCheckIn || 'Confirmed',
      checkOut: stayCheckOut || 'Confirmed',
      guests: confirmedBooking?.guestsCount ?? 2,
      totalFormatted: formatKoboToNaira(stayTotalKobo),
    });

    return (
      <div className="mx-auto max-w-2xl px-4 py-14 sm:px-6">
        <div className="rounded-[28px] border border-black/[0.08] bg-white p-8 text-center space-y-5 shadow-[var(--shadow-rest)]">
          <div
            className={`mx-auto flex h-14 w-14 items-center justify-center rounded-full ${
              isSandboxStay
                ? 'bg-[#FFFBEB] text-[#B45309]'
                : 'bg-[#ECFDF5] text-[#10B981]'
            }`}
          >
            {isSandboxStay ? (
              <FlaskConical className="h-7 w-7" />
            ) : (
              <CheckCircle2 className="h-8 w-8" />
            )}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2">
            <span className="inline-block rounded-full bg-[#F5F5F7] px-3.5 py-1 text-xs font-semibold text-[#1D1D1F]">
              Ref: {stayRef || reference}
            </span>
            <span className="inline-block rounded-full bg-[#ECFDF5] px-3.5 py-1 text-xs font-semibold text-[#047857]">
              {isSandboxStay
                ? 'Sandbox Paystack • Dates Blocked'
                : 'Payment Verified • Dates Confirmed'}
            </span>
          </div>

          <h1 className="font-display text-2xl font-bold text-[#1D1D1F] sm:text-3xl">
            Stay Reservation Confirmed
          </h1>

          <p className="text-xs leading-relaxed text-[#6E6E73]">
            {stayGuest ? (
              <>
                Thank you, <strong className="text-[#1D1D1F]">{stayGuest}</strong>.{' '}
              </>
            ) : null}
            Your dates for <strong className="text-[#1D1D1F]">{stayUnit}</strong>{' '}
            ({stayCheckIn} → {stayCheckOut}) are now locked on our calendar.
          </p>

          <div className="rounded-[16px] border border-black/[0.06] bg-[#FAFAFC] p-4 text-left text-xs space-y-1.5">
            <div className="flex justify-between text-[#6E6E73]">
              <span>Unit</span>
              <span className="font-semibold text-[#1D1D1F]">{stayUnit}</span>
            </div>
            {stayCheckIn && stayCheckOut ? (
              <div className="flex justify-between text-[#6E6E73]">
                <span>Dates</span>
                <span className="font-semibold text-[#1D1D1F] tabular-nums">
                  {stayCheckIn} → {stayCheckOut}
                </span>
              </div>
            ) : null}
            <div className="flex justify-between border-t border-black/[0.06] pt-2 font-bold text-[#1D1D1F]">
              <span>Total</span>
              <span className="tabular-nums">
                {formatKoboToNaira(stayTotalKobo)}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <Link
              href={`/car-hire?${carBundleParams.toString()}`}
              className="inline-flex items-center gap-2 rounded-full bg-[#001026] px-6 py-3 text-xs font-semibold text-white transition hover:bg-[#0B2545]"
            >
              <Car className="h-4 w-4" />
              Add Airport Pickup or Car Hire (Stay Bundle)
            </Link>
            <a
              href={stayWhatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-full bg-[#10B981] px-6 py-3 text-xs font-semibold text-white transition hover:bg-[#059669]"
            >
              <MessageCircle className="h-4 w-4" />
              Share Confirmation on WhatsApp
            </a>
            <Link
              href="/stays"
              className="rounded-full border border-black/[0.1] bg-[#F5F5F7] px-5 py-3 text-xs font-semibold text-[#1D1D1F] hover:bg-[#E8E8ED]"
            >
              Back to Stays
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const hasValidOrder = Boolean(orderNumber && reference);

  if (!hasValidOrder) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 sm:px-6">
        <div className="rounded-[28px] border border-black/[0.08] bg-white p-8 text-center space-y-5 shadow-[var(--shadow-rest)]">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#F5F5F7] text-[#6E6E73]">
            <ShoppingBag className="h-7 w-7" />
          </div>
          <h1 className="font-display text-2xl font-bold text-[#1D1D1F]">
            No Checkout Reference Found
          </h1>
          <p className="text-xs leading-relaxed text-[#6E6E73]">
            We could not find an active order verification reference in this
            link. Start a new order from Lifestyle Collections or view your
            existing orders below.
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <Link
              href="/shop/clothes"
              className="inline-flex items-center gap-2 rounded-full bg-[#1D1D1F] px-6 py-3 text-xs font-semibold text-white"
            >
              <span>Shop Lifestyle Collections</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/account/orders"
              className="rounded-full border border-black/[0.1] bg-[#F5F5F7] px-6 py-3 text-xs font-semibold text-[#1D1D1F]"
            >
              View Orders &amp; Returns
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const totalKobo = parseSafeKobo(params.totalKobo);
  const subtotalKobo = parseSafeKobo(params.subtotalKobo);
  const deliveryKobo = parseSafeKobo(params.deliveryKobo);
  const fulfillment = params.fulfillment ?? 'WUYE_IN_STORE_PICKUP';
  const method = params.method ?? '';
  const customerName = params.customer?.trim() ?? '';
  const itemsCount = parseSafeKobo(params.items);

  const isBankTransfer =
    method === 'BANK_TRANSFER' || reference.startsWith('MANUAL_');
  const isSandbox =
    method === 'SANDBOX' ||
    method === 'PAYSTACK_SANDBOX' ||
    method === 'FLUTTERWAVE_SANDBOX' ||
    reference.includes('SANDBOX');

  const totalFormatted = formatKoboToNaira(totalKobo);
  const fulfillmentLabel = getFulfillmentText(fulfillment);

  const whatsappUrl = isBankTransfer
    ? buildWhatsAppUrl(
        `Hello Lifestyle Collections Billing Desk,\n\nI have placed a Manual / Bank Transfer order and would like payment instructions / confirmation:\n• Order No: ${orderNumber}\n• Reference: ${reference}${
          customerName ? `\n• Customer: ${customerName}` : ''
        }\n• Fulfillment: ${fulfillmentLabel}\n• Total Payable: ${totalFormatted}\n\nPlease confirm bank account details or Wuye POS pickup readiness.`
      )
    : WhatsAppTemplates.fashionOrderEnquiry({
        orderNumber: isSandbox ? `${orderNumber} [Sandbox Test]` : orderNumber,
        fulfillment: fulfillmentLabel,
        totalFormatted,
      });

  return (
    <div className="mx-auto max-w-2xl px-4 py-14 sm:px-6">
      <CheckoutVerifyEffects shouldClearCart={hasValidOrder} />

      <div className="rounded-[28px] border border-black/[0.08] bg-white p-8 text-center space-y-5 shadow-[var(--shadow-rest)]">
        <div
          className={`mx-auto flex h-14 w-14 items-center justify-center rounded-full ${
            isSandbox
              ? 'bg-[#FFFBEB] text-[#B45309]'
              : 'bg-[#ECFDF5] text-[#10B981]'
          }`}
        >
          {isSandbox ? (
            <FlaskConical className="h-7 w-7" />
          ) : (
            <CheckCircle2 className="h-8 w-8" />
          )}
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2">
          <span className="inline-block rounded-full bg-[#F5F5F7] px-3.5 py-1 text-xs font-semibold text-[#1D1D1F]">
            Reference: {reference}
          </span>
          {isBankTransfer ? (
            <span className="inline-block rounded-full bg-[#ECFDF5] px-3.5 py-1 text-xs font-semibold text-[#047857]">
              Bank Transfer / Wuye POS
            </span>
          ) : null}
          {isSandbox ? (
            <span className="inline-block rounded-full bg-[#FFFBEB] px-3.5 py-1 text-xs font-semibold text-[#B45309] border border-amber-200">
              Sandbox Test Mode • No Real Charge
            </span>
          ) : null}
        </div>

        <h1 className="font-display text-2xl font-bold text-[#1D1D1F] sm:text-3xl">
          {isBankTransfer
            ? `Order ${orderNumber} Placed`
            : isSandbox
              ? `Sandbox Order ${orderNumber} Verified`
              : `Order ${orderNumber} Confirmed`}
        </h1>

        <p className="text-xs leading-relaxed text-[#6E6E73]">
          {customerName ? (
            <>
              Thank you, <strong className="text-[#1D1D1F]">{customerName}</strong>.{' '}
            </>
          ) : null}
          {isBankTransfer ? (
            <>
              Total Payable:{' '}
              <strong className="text-[#1D1D1F] tabular-nums">
                {totalFormatted}
              </strong>
              . Your items are reserved and your shopping bag has been cleared.
            </>
          ) : isSandbox ? (
            <>
              Simulated Total:{' '}
              <strong className="text-[#1D1D1F] tabular-nums">
                {totalFormatted}
              </strong>
              . This pre-launch test transaction succeeded without live payment
              billing, and your shopping bag has been cleared.
            </>
          ) : (
            <>
              Total Settled:{' '}
              <strong className="text-[#1D1D1F] tabular-nums">
                {totalFormatted}
              </strong>
              . Your inventory reservation has been committed and your bag has
              been cleared.
            </>
          )}
        </p>

        {/* Order Amount Breakdown */}
        <div className="rounded-[16px] border border-black/[0.06] bg-[#FAFAFC] p-4 text-left text-xs space-y-1.5">
          <div className="flex justify-between text-[#6E6E73]">
            <span>Fulfillment Method</span>
            <span className="font-semibold text-[#1D1D1F] text-right">
              {fulfillmentLabel}
            </span>
          </div>
          {itemsCount > 0 ? (
            <div className="flex justify-between text-[#6E6E73]">
              <span>Reserved Quantity</span>
              <span className="font-semibold text-[#1D1D1F] tabular-nums">
                {itemsCount} item(s)
              </span>
            </div>
          ) : null}
          {subtotalKobo > 0 ? (
            <div className="flex justify-between text-[#6E6E73]">
              <span>Subtotal</span>
              <span className="font-semibold text-[#1D1D1F] tabular-nums">
                {formatKoboToNaira(subtotalKobo)}
              </span>
            </div>
          ) : null}
          <div className="flex justify-between text-[#6E6E73]">
            <span>Delivery Fee</span>
            <span className="font-semibold text-[#1D1D1F] tabular-nums">
              {deliveryKobo === 0 ? '₦0 (Free Pickup)' : formatKoboToNaira(deliveryKobo)}
            </span>
          </div>
          <div className="flex justify-between border-t border-black/[0.06] pt-2 font-bold text-[#1D1D1F]">
            <span>Total</span>
            <span className="tabular-nums">{totalFormatted}</span>
          </div>
        </div>

        {/* Bank Transfer / Wuye POS Payment Instructions */}
        {isBankTransfer ? (
          <div className="rounded-[16px] border border-[#008080]/25 bg-[#F5F5F7] p-4 text-left text-xs space-y-2">
            <p className="flex items-center gap-1.5 font-bold text-[#1D1D1F]">
              <Building2 className="h-4 w-4 text-[#008080]" />
              Lifestyle Corporate Networks Ltd. — Payment Instructions
            </p>
            <ul className="space-y-1 text-[#44474E] list-disc pl-4">
              <li>
                <strong>Option A — Direct Bank Transfer:</strong> Tap the green
                WhatsApp button below to receive the verified{' '}
                <strong>Lifestyle Corporate Networks Ltd.</strong> corporate
                account details and send your transfer receipt with narration{' '}
                <strong className="text-[#1D1D1F]">{orderNumber}</strong>.
              </li>
              <li>
                <strong>Option B — In-Store POS at Lifestyle Collections:</strong>{' '}
                Pay by card or transfer directly at{' '}
                <strong>Suite 83 / Block B70, H&amp;A Plaza, Wuye, Abuja</strong>{' '}
                (Mon–Sat, 9:00 AM – 7:00 PM).
              </li>
            </ul>
            <p className="flex items-center gap-1.5 pt-1 text-[11px] font-medium text-[#1D1D1F]">
              <Phone className="h-3.5 w-3.5 text-[#008080]" />
              Billing &amp; Order Desk: {OFFICIAL_DISPLAY_PHONES.PRIMARY}
            </p>
          </div>
        ) : null}

        {fulfillment === 'WUYE_IN_STORE_PICKUP' ? (
          <div className="rounded-[16px] bg-[#F5F5F7] p-4 text-left text-xs space-y-1">
            <p className="flex items-center gap-1.5 font-bold text-[#1D1D1F]">
              <MapPin className="h-4 w-4 text-[#008080]" />
              Store Pickup Location:
            </p>
            <p className="text-[#6E6E73]">
              <strong>Lifestyle Collections</strong> — Suite 83 / Block B70,
              H&amp;A Plaza, Wuye, Abuja.
            </p>
            <p className="text-[#B45309] font-medium pt-1">
              Note: Your 24-hour return eligibility window begins once your
              order is marked Picked Up or Delivered.
            </p>
          </div>
        ) : null}

        <div className="flex flex-wrap justify-center gap-3 pt-2">
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 rounded-full bg-[#10B981] px-6 py-3 text-xs font-semibold text-white transition hover:bg-[#059669]"
          >
            <MessageCircle className="h-4 w-4" />
            {isBankTransfer
              ? 'Confirm Transfer / Order on WhatsApp'
              : 'Send Receipt to Wuye Desk on WhatsApp'}
          </a>
          <Link
            href="/account/orders"
            className="rounded-full bg-[#1D1D1F] px-6 py-3 text-xs font-semibold text-white transition hover:bg-black/85"
          >
            View Order &amp; 24h Return Portal
          </Link>
          <Link
            href="/shop/clothes"
            className="rounded-full border border-black/[0.1] bg-[#F5F5F7] px-5 py-3 text-xs font-semibold text-[#1D1D1F] transition hover:bg-[#E8E8ED]"
          >
            Continue Shopping
          </Link>
        </div>
      </div>
    </div>
  );
}
