'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  CheckCircle2,
  Phone,
  Plane,
  Route,
  Sparkles,
  XCircle,
} from 'lucide-react';
import type { CarHireBookingRecord } from '@/types';
import { formatKoboToNaira } from '@/lib/money';
import { getServiceTypeDisplayLabel } from '@/lib/car-hire-pricing';
import { updateCarHireBookingStatusCmsAction } from '@/server/actions/bookings-admin';
import {
  notifyStorefrontSync,
  type AdminFeedback,
} from '@/components/admin/admin-cms-shared';

interface CarHireBookingsPanelProps {
  bookings: CarHireBookingRecord[];
  onBookingsChange: (next: CarHireBookingRecord[]) => void;
  onFeedback: (fb: AdminFeedback) => void;
}

export function CarHireBookingsPanel({
  bookings,
  onBookingsChange,
  onFeedback,
}: CarHireBookingsPanelProps) {
  const router = useRouter();
  const [busyId, setBusyId] = useState<string | null>(null);

  async function handleStatusUpdate(
    bookingId: string,
    status: 'approved' | 'cancelled'
  ) {
    setBusyId(bookingId);
    try {
      const res = await updateCarHireBookingStatusCmsAction({
        bookingId,
        status,
      });
      if (res.error) {
        onFeedback({ type: 'error', message: res.error.message });
        return;
      }
      onBookingsChange(
        bookings.map((b) => (b.id === bookingId ? res.data : b))
      );
      onFeedback({
        type: 'success',
        message: `${res.data.bookingReference} marked as ${status}.`,
      });
      notifyStorefrontSync();
      router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section className="rounded-lg border border-neutral-200 bg-white p-5 space-y-4">
      <div className="border-b border-neutral-200 pb-3">
        <h2 className="text-sm font-bold text-neutral-950">
          Car Hire &amp; Airport Transfer Queue ({bookings.length})
        </h2>
        <p className="text-xs text-neutral-500">
          Vehicle dates are not hard-blocked so dispatch can assign backup
          vehicles for overlapping requests. Requests originating from /stays
          carry a Stay Bundle tag.
        </p>
      </div>

      {bookings.length === 0 ? (
        <p className="rounded border border-dashed border-neutral-300 bg-neutral-50 p-6 text-center text-xs text-neutral-500">
          No car hire requests submitted yet.
        </p>
      ) : (
        <div className="space-y-3">
          {bookings.map((b) => {
            const isBusy = busyId === b.id;
            const statusClass =
              b.status === 'approved'
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                : b.status === 'cancelled'
                  ? 'bg-red-50 text-red-700 border-red-200'
                  : 'bg-sky-50 text-sky-800 border-sky-200';
            const statusLabel =
              b.status === 'approved'
                ? 'Approved'
                : b.status === 'cancelled'
                  ? 'Cancelled'
                  : 'Pending Approval';

            return (
              <article
                key={b.id}
                className="flex flex-col justify-between gap-3 rounded-lg border border-neutral-200 bg-neutral-50/50 p-4 lg:flex-row lg:items-center"
              >
                <div className="space-y-1 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-bold text-neutral-950">
                      {b.bookingReference}
                    </span>
                    <span
                      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${statusClass}`}
                    >
                      {statusLabel}
                    </span>
                    {b.isStayBundle ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-900">
                        <Sparkles className="h-3 w-3" />
                        Stay Bundle
                      </span>
                    ) : null}
                    {b.pricingMode === 'DISTANCE_QUOTE' ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-900">
                        <Route className="h-3 w-3" />
                        Distance Quote
                      </span>
                    ) : null}
                    <span className="rounded bg-neutral-200/70 px-2 py-0.5 text-[10px] font-semibold text-neutral-800">
                      {getServiceTypeDisplayLabel(b.serviceType)}
                    </span>
                  </div>

                  <p className="font-semibold text-neutral-900">
                    {b.customerName} •{' '}
                    <a
                      href={`tel:${b.customerPhone}`}
                      className="inline-flex items-center gap-1 text-neutral-700 hover:underline"
                    >
                      <Phone className="h-3 w-3" />
                      {b.customerPhone}
                    </a>{' '}
                    • {b.vehicleName}
                  </p>

                  {b.interstateRoute ? (
                    <p className="font-semibold text-amber-900">
                      Interstate Route: {b.interstateRoute} (Pickup:{' '}
                      {b.pickupLocation})
                    </p>
                  ) : null}

                  <p className="text-neutral-600">
                    {b.pickupLocation} → {b.destinationLocation} (
                    {b.destinationState}) • Pickup:{' '}
                    <strong className="tabular-nums">
                      {b.pickupTimestamp.slice(0, 16).replace('T', ' ')}
                    </strong>
                    {b.flightNumber ? (
                      <span className="ml-2 inline-flex items-center gap-1 font-semibold text-neutral-900">
                        <Plane className="h-3 w-3" />
                        Flight {b.flightNumber}
                      </span>
                    ) : null}
                  </p>

                  <p className="text-neutral-700 tabular-nums">
                    {b.pricingMode === 'DISTANCE_QUOTE' ||
                    b.finalEstimatedTotalKobo === null ? (
                      <>
                        Pricing:{' '}
                        <strong className="text-amber-900">
                          Distance-based quote pending
                        </strong>
                      </>
                    ) : (
                      <>
                        Est. Total:{' '}
                        <strong className="text-neutral-950">
                          {formatKoboToNaira(b.finalEstimatedTotalKobo)}
                        </strong>
                        {b.bundleDiscountKobo > 0 &&
                        b.estimatedTotalKobo !== null ? (
                          <span className="ml-2 text-emerald-700 font-medium">
                            (Base {formatKoboToNaira(b.estimatedTotalKobo)} •{' '}
                            {b.bundleDiscountLabel})
                          </span>
                        ) : null}
                      </>
                    )}
                    {b.isStayBundle &&
                    b.bundleDiscountKobo === 0 &&
                    b.bundleDiscountLabel ? (
                      <span className="ml-2 text-emerald-700 font-medium">
                        ({b.bundleDiscountLabel})
                      </span>
                    ) : null}
                    {b.linkedStayCheckIn && b.linkedStayCheckOut ? (
                      <span className="ml-2 font-medium text-neutral-600">
                        • Stay Dates: {b.linkedStayCheckIn} →{' '}
                        {b.linkedStayCheckOut}
                      </span>
                    ) : null}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {b.status !== 'approved' ? (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleStatusUpdate(b.id, 'approved')}
                      className="inline-flex items-center gap-1.5 rounded-md bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Approve
                    </button>
                  ) : null}

                  {b.status !== 'cancelled' ? (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleStatusUpdate(b.id, 'cancelled')}
                      className="inline-flex items-center gap-1.5 rounded-md border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      Cancel
                    </button>
                  ) : null}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
