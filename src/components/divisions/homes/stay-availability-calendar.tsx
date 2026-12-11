'use client';

import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { StayPropertyView } from '@/types';
import {
  addDaysIso,
  findAvailableRoomsForRange,
  formatIsoDateUtc,
  getBlockedDatesForUnit,
  getTodayLagosIso,
  hasDateRangeConflict,
  isIsoDateString,
  parseIsoDateUtc,
  WHOLE_UNIT_ID,
  type PublicBlockedRange,
} from '@/lib/stay-availability';

interface StayAvailabilityCalendarProps {
  property: StayPropertyView;
  unitId: string;
  blockedRanges: ReadonlyArray<PublicBlockedRange>;
  checkInDate: string;
  checkOutDate: string;
  onChangeDates: (checkIn: string, checkOut: string) => void;
  onSuggestRoom?: (roomId: string) => void;
}

const WEEKDAY_LABELS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'] as const;

function getMonthGrid(year: number, monthIndex: number): (string | null)[] {
  const firstDay = new Date(Date.UTC(year, monthIndex, 1));
  const startDow = firstDay.getUTCDay();
  const daysInMonth = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  const cells: (string | null)[] = [];
  for (let i = 0; i < startDow; i += 1) cells.push(null);
  for (let day = 1; day <= daysInMonth; day += 1) {
    cells.push(formatIsoDateUtc(new Date(Date.UTC(year, monthIndex, day))));
  }
  return cells;
}

export function StayAvailabilityCalendar({
  property,
  unitId,
  blockedRanges,
  checkInDate,
  checkOutDate,
  onChangeDates,
  onSuggestRoom,
}: StayAvailabilityCalendarProps) {
  const todayIso = useMemo(() => getTodayLagosIso(), []);
  const initialDate = isIsoDateString(checkInDate)
    ? parseIsoDateUtc(checkInDate)
    : parseIsoDateUtc(todayIso);

  const [viewYear, setViewYear] = useState(initialDate.getUTCFullYear());
  const [viewMonth, setViewMonth] = useState(initialDate.getUTCMonth());
  const [pickingCheckout, setPickingCheckout] = useState(false);
  const [calendarWarning, setCalendarWarning] = useState<string | null>(null);
  const [suggestedRooms, setSuggestedRooms] = useState<
    StayPropertyView['rooms']
  >([]);

  const { blockedNights } = useMemo(
    () => getBlockedDatesForUnit(blockedRanges, unitId),
    [blockedRanges, unitId]
  );

  const monthLabel = useMemo(() => {
    return new Intl.DateTimeFormat('en-NG', {
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(new Date(Date.UTC(viewYear, viewMonth, 1)));
  }, [viewYear, viewMonth]);

  const cells = useMemo(
    () => getMonthGrid(viewYear, viewMonth),
    [viewYear, viewMonth]
  );

  function goPrevMonth() {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  }

  function goNextMonth() {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  }

  function handleDayClick(dayIso: string) {
    if (dayIso < todayIso) return;

    const nightStatus = blockedNights.get(dayIso);

    if (!pickingCheckout || dayIso <= checkInDate) {
      if (nightStatus) {
        setCalendarWarning(
          nightStatus === 'held'
            ? `${dayIso} is temporarily held by a checkout in progress.`
            : `${dayIso} is unavailable for check-in.`
        );
        return;
      }
      setCalendarWarning(null);
      setSuggestedRooms([]);
      const nextDefaultOut = addDaysIso(dayIso, 1);
      onChangeDates(dayIso, nextDefaultOut);
      setPickingCheckout(true);
      return;
    }

    const conflict = hasDateRangeConflict({
      checkIn: checkInDate,
      checkOut: dayIso,
      unitId,
      blockedRanges,
    });

    if (conflict.conflict) {
      const openRooms =
        unitId === WHOLE_UNIT_ID
          ? findAvailableRoomsForRange({
              property,
              checkIn: checkInDate,
              checkOut: dayIso,
              blockedRanges,
            })
          : [];
      setSuggestedRooms(openRooms);
      setCalendarWarning(
        openRooms.length > 0
          ? 'Whole Bungalow has booked room(s) during those nights. Switch to an open individual room below or choose different dates.'
          : conflict.reason === 'held'
            ? 'Those dates include a night temporarily held by another guest checkout.'
            : 'Selected range includes unavailable nights. Please choose open dates.'
      );
      return;
    }

    setCalendarWarning(null);
    setSuggestedRooms([]);
    onChangeDates(checkInDate, dayIso);
    setPickingCheckout(false);
  }

  return (
    <div className="rounded-xl border border-black/[0.08] bg-[#FAFAFC] p-3 space-y-2.5">
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={goPrevMonth}
          aria-label="Previous month"
          className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-black/[0.08] bg-white text-[#1B1B1D] hover:bg-[#F5F5F7]"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
        </button>
        <span className="text-xs font-bold text-[#1B1B1D]">{monthLabel}</span>
        <button
          type="button"
          onClick={goNextMonth}
          aria-label="Next month"
          className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-black/[0.08] bg-white text-[#1B1B1D] hover:bg-[#F5F5F7]"
        >
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-semibold text-[#74777F]">
        {WEEKDAY_LABELS.map((lbl) => (
          <span key={lbl} className="py-0.5">
            {lbl}
          </span>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-1 text-center">
        {cells.map((dayIso, idx) => {
          if (!dayIso) {
            return <span key={`pad-${idx}`} />;
          }

          const isPast = dayIso < todayIso;
          const blockReason = blockedNights.get(dayIso);
          const isCheckIn = dayIso === checkInDate;
          const isCheckOut = dayIso === checkOutDate;
          const isInRange =
            !pickingCheckout &&
            isIsoDateString(checkInDate) &&
            isIsoDateString(checkOutDate) &&
            dayIso > checkInDate &&
            dayIso < checkOutDate;

          // Half-open [checkIn, checkOut): a blocked night is still valid as a check-out date if checkIn is earlier
          const canSelectAsCheckout =
            pickingCheckout &&
            dayIso > checkInDate &&
            !hasDateRangeConflict({
              checkIn: checkInDate,
              checkOut: dayIso,
              unitId,
              blockedRanges,
            }).conflict;

          const isDisabled = isPast || (Boolean(blockReason) && !canSelectAsCheckout);
          const dayNum = Number(dayIso.slice(8, 10));

          let cellStyle =
            'bg-white text-[#1B1B1D] hover:border-[#001026] border-black/[0.06]';
          if (isPast) {
            cellStyle =
              'bg-transparent text-[#B0B3B8] border-transparent cursor-not-allowed';
          } else if (isCheckIn || isCheckOut) {
            cellStyle = 'bg-[#001026] text-white border-[#001026] font-bold';
          } else if (isInRange) {
            cellStyle =
              'bg-[#001026]/10 text-[#001026] border-[#001026]/20 font-semibold';
          } else if (blockReason === 'held') {
            cellStyle = canSelectAsCheckout
              ? 'bg-amber-50 text-amber-900 border-amber-300 underline decoration-dotted'
              : 'bg-amber-50/70 text-amber-700/80 border-amber-200/80 line-through cursor-not-allowed';
          } else if (blockReason) {
            cellStyle = canSelectAsCheckout
              ? 'bg-neutral-100 text-[#1B1B1D] border-neutral-300'
              : 'bg-neutral-100 text-neutral-400 border-neutral-200/70 line-through cursor-not-allowed';
          }

          const title = isPast
            ? 'Past date'
            : blockReason === 'held'
              ? canSelectAsCheckout
                ? 'Available for check-out (next guest hold starts this night)'
                : 'Temporarily held (checkout in progress)'
              : blockReason
                ? canSelectAsCheckout
                  ? 'Available for check-out (next booking starts this night)'
                  : 'Unavailable'
                : pickingCheckout
                  ? 'Select check-out date'
                  : 'Select check-in date';

          return (
            <button
              key={dayIso}
              type="button"
              disabled={isDisabled}
              title={title}
              aria-label={`${dayIso} ${title}`}
              onClick={() => handleDayClick(dayIso)}
              className={`h-8 rounded-lg border text-[11px] tabular-nums transition ${cellStyle}`}
            >
              {dayNum}
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-black/[0.06] pt-2 text-[10px] text-[#6E6E73]">
        <span className="inline-flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-xs bg-[#001026]" />
          {pickingCheckout ? 'Pick check-out' : 'Selected'}
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-xs border border-neutral-300 bg-neutral-200" />
          Unavailable
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-xs border border-amber-300 bg-amber-100" />
          Held (20m)
        </span>
      </div>

      {calendarWarning ? (
        <div
          role="alert"
          className="rounded-lg border border-amber-200 bg-[#FFFBEB] p-2.5 text-[11px] text-[#B45309] space-y-2"
        >
          <p className="font-medium">{calendarWarning}</p>
          {suggestedRooms.length > 0 && onSuggestRoom ? (
            <div className="flex flex-wrap gap-1.5">
              {suggestedRooms.map((room) => (
                <button
                  key={room.id}
                  type="button"
                  onClick={() => {
                    onSuggestRoom(room.id);
                    setCalendarWarning(null);
                    setSuggestedRooms([]);
                  }}
                  className="rounded-full bg-[#001026] px-2.5 py-1 text-[10px] font-semibold text-white hover:bg-[#0B2545]"
                >
                  Switch to {room.name}
                </button>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
