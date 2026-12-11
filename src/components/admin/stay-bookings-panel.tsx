'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  CalendarOff,
  CheckCircle2,
  Clock,
  Lock,
  Phone,
  Trash2,
  XCircle,
} from 'lucide-react';
import type {
  StayBookingRecord,
  StayManualBlockRecord,
  StayPropertyView,
} from '@/types';
import { formatKoboToNaira } from '@/lib/money';
import {
  addDaysIso,
  getTodayLagosIso,
  isActiveStayHold,
  WHOLE_UNIT_ID,
} from '@/lib/stay-availability';
import {
  addManualStayBlockCmsAction,
  approveStayBookingCmsAction,
  rejectStayBookingCmsAction,
  removeManualStayBlockCmsAction,
} from '@/server/actions/bookings-admin';
import {
  notifyStorefrontSync,
  type AdminFeedback,
} from '@/components/admin/admin-cms-shared';

interface StayBookingsPanelProps {
  properties: StayPropertyView[];
  bookings: StayBookingRecord[];
  manualBlocks: StayManualBlockRecord[];
  onBookingsChange: (next: StayBookingRecord[]) => void;
  onManualBlocksChange: (next: StayManualBlockRecord[]) => void;
  onPropertyBlockedRemoved: (
    propertyId: string,
    startDate: string,
    endDate: string
  ) => void;
  onFeedback: (fb: AdminFeedback) => void;
}

function getEffectiveStatusBadge(booking: StayBookingRecord): {
  label: string;
  className: string;
} {
  if (booking.status === 'approved') {
    return {
      label: 'Approved • Dates Blocked',
      className: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    };
  }
  if (booking.status === 'pending_payment') {
    if (isActiveStayHold(booking)) {
      const minsLeft = booking.holdExpiresAt
        ? Math.max(
            1,
            Math.ceil(
              (Date.parse(booking.holdExpiresAt) - Date.now()) / 60000
            )
          )
        : 20;
      return {
        label: `Checkout Hold (${minsLeft}m left)`,
        className: 'bg-amber-50 text-amber-800 border-amber-200',
      };
    }
    return {
      label: 'Expired Hold',
      className: 'bg-neutral-100 text-neutral-600 border-neutral-200',
    };
  }
  if (booking.status === 'pending_approval') {
    return {
      label: 'Pending Approval',
      className: 'bg-sky-50 text-sky-800 border-sky-200',
    };
  }
  if (booking.status === 'expired') {
    return {
      label: 'Expired',
      className: 'bg-neutral-100 text-neutral-600 border-neutral-200',
    };
  }
  return {
    label: 'Cancelled',
    className: 'bg-red-50 text-red-700 border-red-200',
  };
}

export function StayBookingsPanel({
  properties,
  bookings,
  manualBlocks,
  onBookingsChange,
  onManualBlocksChange,
  onPropertyBlockedRemoved,
  onFeedback,
}: StayBookingsPanelProps) {
  const router = useRouter();
  const defaultProp = properties[0];
  const todayIso = getTodayLagosIso();

  const [blockPropertyId, setBlockPropertyId] = useState(defaultProp?.id ?? '');
  const [blockUnitId, setBlockUnitId] = useState<string>(WHOLE_UNIT_ID);
  const [blockStartDate, setBlockStartDate] = useState(addDaysIso(todayIso, 1));
  const [blockEndDate, setBlockEndDate] = useState(addDaysIso(todayIso, 3));
  const [blockNote, setBlockNote] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [isAddingBlock, setIsAddingBlock] = useState(false);

  const selectedBlockProp =
    properties.find((p) => p.id === blockPropertyId) ?? defaultProp;

  async function handleApprove(bookingId: string) {
    setBusyId(bookingId);
    try {
      const res = await approveStayBookingCmsAction({ bookingId });
      if (res.error) {
        onFeedback({ type: 'error', message: res.error.message });
        return;
      }
      onBookingsChange(
        bookings.map((b) => (b.id === bookingId ? res.data : b))
      );
      onFeedback({
        type: 'success',
        message: `Approved ${res.data.bookingReference} (${res.data.unitLabel}: ${res.data.checkInDate} → ${res.data.checkOutDate}). Calendar dates are now blocked.`,
      });
      notifyStorefrontSync();
      router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  async function handleRejectOrRelease(bookingId: string) {
    setBusyId(bookingId);
    try {
      const res = await rejectStayBookingCmsAction({ bookingId });
      if (res.error) {
        onFeedback({ type: 'error', message: res.error.message });
        return;
      }
      onBookingsChange(
        bookings.map((b) => (b.id === bookingId ? res.data : b))
      );
      onFeedback({
        type: 'success',
        message: `Released dates for ${res.data.bookingReference}.`,
      });
      notifyStorefrontSync();
      router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  async function handleAddManualBlock(e: React.FormEvent) {
    e.preventDefault();
    if (!blockPropertyId) return;
    setIsAddingBlock(true);
    try {
      const res = await addManualStayBlockCmsAction({
        propertyId: blockPropertyId,
        unitId: blockUnitId,
        startDate: blockStartDate,
        endDate: blockEndDate,
        note: blockNote.trim() || 'Admin manual block',
      });
      if (res.error) {
        onFeedback({ type: 'error', message: res.error.message });
        return;
      }
      onManualBlocksChange([res.data, ...manualBlocks]);
      setBlockNote('');
      onFeedback({
        type: 'success',
        message: `Blocked ${res.data.unitLabel} (${res.data.startDate} → ${res.data.endDate}).`,
      });
      notifyStorefrontSync();
      router.refresh();
    } finally {
      setIsAddingBlock(false);
    }
  }

  async function handleRemoveManualBlock(params: {
    blockId: string;
    propertyId?: string;
    startDate?: string;
    endDate?: string;
  }) {
    setBusyId(params.blockId);
    try {
      const res = await removeManualStayBlockCmsAction(params);
      if (res.error) {
        onFeedback({ type: 'error', message: res.error.message });
        return;
      }
      onManualBlocksChange(
        manualBlocks.filter((b) => b.id !== params.blockId)
      );
      if (params.propertyId && params.startDate && params.endDate) {
        onPropertyBlockedRemoved(
          params.propertyId,
          params.startDate,
          params.endDate
        );
      }
      onFeedback({ type: 'success', message: 'Dates unblocked.' });
      notifyStorefrontSync();
      router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  const seededBlocks = properties.flatMap((prop) =>
    prop.blockedDates.map((b, idx) => ({
      id: b.id ?? `seeded-${prop.id}-${b.startDate}-${b.endDate}-${idx}`,
      propertyId: prop.id,
      propertyTitle: prop.title,
      unitLabel:
        !b.unitId || b.unitId === WHOLE_UNIT_ID ? 'Whole Bungalow' : b.unitId,
      startDate: b.startDate,
      endDate: b.endDate,
      note: b.note ?? b.reason,
      isSeeded: true,
    }))
  );

  return (
    <div className="space-y-6">
      <section className="rounded-lg border border-neutral-200 bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-200 pb-3">
          <div>
            <h2 className="text-sm font-bold text-neutral-950">
              Stay Booking Requests &amp; Live Holds ({bookings.length})
            </h2>
            <p className="text-xs text-neutral-500">
              Manual WhatsApp inquiries stay open until approved. Live Paystack
              checkouts hold dates for 20 minutes and confirm automatically on
              payment.
            </p>
          </div>
        </div>

        {bookings.length === 0 ? (
          <p className="rounded border border-dashed border-neutral-300 bg-neutral-50 p-6 text-center text-xs text-neutral-500">
            No stay bookings logged yet. Storefront inquiries and Paystack
            checkouts will appear here automatically.
          </p>
        ) : (
          <div className="space-y-3">
            {bookings.map((b) => {
              const badge = getEffectiveStatusBadge(b);
              const isBusy = busyId === b.id;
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
                        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${badge.className}`}
                      >
                        {b.status === 'pending_payment' ? (
                          <Clock className="h-3 w-3" />
                        ) : null}
                        {badge.label}
                      </span>
                      <span className="rounded bg-neutral-200/70 px-2 py-0.5 text-[10px] font-semibold text-neutral-800">
                        {b.unitLabel}
                      </span>
                    </div>

                    <p className="font-semibold text-neutral-900">
                      {b.guestName} •{' '}
                      <a
                        href={`tel:${b.guestPhone}`}
                        className="inline-flex items-center gap-1 text-neutral-700 hover:underline"
                      >
                        <Phone className="h-3 w-3" />
                        {b.guestPhone}
                      </a>{' '}
                      • {b.guestEmail}
                    </p>

                    <p className="text-neutral-600 tabular-nums">
                      <strong>
                        {b.checkInDate} → {b.checkOutDate}
                      </strong>{' '}
                      ({b.nightsCount} night{b.nightsCount === 1 ? '' : 's'},{' '}
                      {b.guestsCount} guest{b.guestsCount === 1 ? '' : 's'}) •
                      Total:{' '}
                      <strong className="text-neutral-950">
                        {formatKoboToNaira(b.totalAmountKobo)}
                      </strong>
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {b.status === 'pending_approval' ||
                    b.status === 'pending_payment' ? (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleApprove(b.id)}
                        className="inline-flex items-center gap-1.5 rounded-md bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Approve &amp; Block Dates
                      </button>
                    ) : null}

                    {b.status !== 'cancelled' && b.status !== 'expired' ? (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleRejectOrRelease(b.id)}
                        className="inline-flex items-center gap-1.5 rounded-md border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        {b.status === 'approved'
                          ? 'Cancel & Release Dates'
                          : 'Reject / Release'}
                      </button>
                    ) : null}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <section className="rounded-lg border border-neutral-200 bg-white p-5 space-y-4">
        <div className="flex items-center gap-2 border-b border-neutral-200 pb-3">
          <CalendarOff className="h-4 w-4 text-neutral-700" />
          <div>
            <h2 className="text-sm font-bold text-neutral-950">
              Manual Date Blocks (Walk-ins, WhatsApp Confirmations &amp;
              Maintenance)
            </h2>
            <p className="text-xs text-neutral-500">
              Blocking the Whole Bungalow blocks all 4 rooms. Blocking a single
              room blocks that room and the Whole Bungalow while leaving the
              other 3 rooms open.
            </p>
          </div>
        </div>

        <form
          onSubmit={handleAddManualBlock}
          className="grid grid-cols-1 gap-3 rounded-lg border border-neutral-200 bg-neutral-50 p-4 text-xs sm:grid-cols-2 lg:grid-cols-5"
        >
          <label className="block">
            <span className="font-semibold text-neutral-700">Property</span>
            <select
              value={blockPropertyId}
              onChange={(e) => {
                setBlockPropertyId(e.target.value);
                setBlockUnitId(WHOLE_UNIT_ID);
              }}
              className="mt-1 w-full rounded border border-neutral-300 bg-white px-2.5 py-2"
            >
              {properties.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="font-semibold text-neutral-700">Unit</span>
            <select
              value={blockUnitId}
              onChange={(e) => setBlockUnitId(e.target.value)}
              className="mt-1 w-full rounded border border-neutral-300 bg-white px-2.5 py-2"
            >
              <option value={WHOLE_UNIT_ID}>
                Whole Bungalow / All Rooms
              </option>
              {(selectedBlockProp?.rooms ?? []).map((rm) => (
                <option key={rm.id} value={rm.id}>
                  {rm.name}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="font-semibold text-neutral-700">
              Check-In (Block Start)
            </span>
            <input
              type="date"
              value={blockStartDate}
              onChange={(e) => setBlockStartDate(e.target.value)}
              required
              className="mt-1 w-full rounded border border-neutral-300 bg-white px-2.5 py-2"
            />
          </label>

          <label className="block">
            <span className="font-semibold text-neutral-700">
              Check-Out (Re-opens)
            </span>
            <input
              type="date"
              value={blockEndDate}
              onChange={(e) => setBlockEndDate(e.target.value)}
              required
              className="mt-1 w-full rounded border border-neutral-300 bg-white px-2.5 py-2"
            />
          </label>

          <label className="block">
            <span className="font-semibold text-neutral-700">
              Internal Note
            </span>
            <input
              type="text"
              placeholder="e.g. WhatsApp walk-in, AC service"
              value={blockNote}
              onChange={(e) => setBlockNote(e.target.value)}
              required
              className="mt-1 w-full rounded border border-neutral-300 bg-white px-2.5 py-2"
            />
          </label>

          <div className="sm:col-span-2 lg:col-span-5 flex justify-end">
            <button
              type="submit"
              disabled={isAddingBlock}
              className="inline-flex items-center gap-1.5 rounded-md bg-neutral-950 px-4 py-2 text-xs font-semibold text-white hover:bg-neutral-800 disabled:opacity-50"
            >
              <Lock className="h-3.5 w-3.5" />
              {isAddingBlock ? 'Blocking Dates...' : 'Block Dates'}
            </button>
          </div>
        </form>

        <div className="space-y-2">
          {manualBlocks.length === 0 && seededBlocks.length === 0 ? (
            <p className="text-xs text-neutral-500">
              No manual date blocks active.
            </p>
          ) : null}

          {manualBlocks.map((blk) => (
            <div
              key={blk.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-neutral-200 px-3.5 py-2.5 text-xs"
            >
              <div>
                <span className="font-semibold text-neutral-950">
                  {blk.unitLabel}
                </span>{' '}
                <span className="tabular-nums text-neutral-700">
                  ({blk.startDate} → {blk.endDate})
                </span>
                <span className="ml-2 text-neutral-500">— {blk.note}</span>
              </div>
              <button
                type="button"
                disabled={busyId === blk.id}
                onClick={() =>
                  void handleRemoveManualBlock({ blockId: blk.id })
                }
                className="inline-flex items-center gap-1 rounded border border-neutral-300 px-2.5 py-1 text-[11px] font-semibold text-neutral-700 hover:bg-neutral-50 disabled:opacity-50"
              >
                <Trash2 className="h-3 w-3" />
                Unblock
              </button>
            </div>
          ))}

          {seededBlocks.map((blk) => (
            <div
              key={blk.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-neutral-200 bg-neutral-50 px-3.5 py-2.5 text-xs"
            >
              <div>
                <span className="font-semibold text-neutral-950">
                  {blk.unitLabel}
                </span>{' '}
                <span className="tabular-nums text-neutral-700">
                  ({blk.startDate} → {blk.endDate})
                </span>
                <span className="ml-2 text-neutral-500">— {blk.note}</span>
              </div>
              <button
                type="button"
                disabled={busyId === blk.id}
                onClick={() =>
                  void handleRemoveManualBlock({
                    blockId: blk.id,
                    propertyId: blk.propertyId,
                    startDate: blk.startDate,
                    endDate: blk.endDate,
                  })
                }
                className="inline-flex items-center gap-1 rounded border border-neutral-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-neutral-700 hover:bg-neutral-50 disabled:opacity-50"
              >
                <Trash2 className="h-3 w-3" />
                Unblock
              </button>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
