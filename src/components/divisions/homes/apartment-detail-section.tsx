'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  Bath,
  BedDouble,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  MapPin,
  Maximize2,
  Users,
  X,
} from 'lucide-react';
import type {
  FleetVehicleView,
  StayCarBundleOfferConfig,
  StayPropertyView,
} from '@/types';
import { formatKoboToNaira } from '@/lib/money';
import {
  addDaysIso,
  DEFAULT_STAY_CAR_BUNDLE,
  getTodayLagosIso,
  isIsoDateString,
} from '@/lib/stay-availability';
import { StayBookingWidget } from './stay-booking-widget';
import {
  StayCarBundleStrip,
  type StayCarDrawerMode,
} from './stay-car-bundle-strip';
import { StayCarHireDrawer } from './stay-car-hire-drawer';

const STAY_PHOTO_CLASS =
  'h-full w-full object-cover brightness-[1.08] contrast-[1.04] saturate-[1.05]';

function getStayPhotoLabel(url: string, index: number): string {
  if (url.includes('equipped-kitchen')) return 'Equipped Kitchen';
  if (url.includes('dining-and-coffee-bar')) return 'Dining & Coffee Bar';
  if (url.includes('living-room-hero')) return 'Living Room';
  if (url.includes('living-room-ayo')) return 'Living Lounge';
  if (url.includes('deluxe-room-1')) return 'Deluxe Room 1';
  if (url.includes('deluxe-room-2')) return 'Deluxe Room 2';
  if (url.includes('double-room-1')) return 'Double Room 1';
  if (url.includes('double-room-2')) return 'Double Room 2';
  if (url.includes('table-soccer')) return 'Table Soccer & Lounge';
  if (url.includes('ensuite-bathroom')) return 'En-Suite Bathroom';
  if (url.includes('exterior-front')) return 'Bungalow Exterior';
  if (url.includes('security-code-lock')) return 'Security Code Access';
  const fallbacks = [
    'Living Room',
    'Living Lounge',
    'Deluxe Suite',
    'Equipped Kitchen',
    'Dining & Coffee Bar',
  ];
  return fallbacks[index] ?? `Gallery Photo ${index + 1}`;
}

export function ApartmentDetailSection({
  property,
  fleetVehicles = [],
  bundleOffer = DEFAULT_STAY_CAR_BUNDLE,
  initialCheckIn,
  initialCheckOut,
}: {
  property: StayPropertyView;
  fleetVehicles?: ReadonlyArray<FleetVehicleView>;
  bundleOffer?: StayCarBundleOfferConfig;
  initialCheckIn?: string;
  initialCheckOut?: string;
}) {
  const defaultIn = useMemo(() => addDaysIso(getTodayLagosIso(), 2), []);
  const defaultOut = useMemo(() => addDaysIso(getTodayLagosIso(), 5), []);

  const [selectedRoomId, setSelectedRoomId] = useState<string | null>(null);
  const [checkInDate, setCheckInDate] = useState(
    initialCheckIn && isIsoDateString(initialCheckIn)
      ? initialCheckIn
      : defaultIn
  );
  const [checkOutDate, setCheckOutDate] = useState(
    initialCheckOut &&
      isIsoDateString(initialCheckOut) &&
      initialCheckOut >
        (initialCheckIn && isIsoDateString(initialCheckIn)
          ? initialCheckIn
          : defaultIn)
      ? initialCheckOut
      : defaultOut
  );
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [carDrawerState, setCarDrawerState] = useState<{
    open: boolean;
    mode: StayCarDrawerMode;
  }>({ open: false, mode: 'AIRPORT_PICKUP' });

  useEffect(() => {
    if (initialCheckIn || initialCheckOut) return;
    const params = new URLSearchParams(window.location.search);
    const qIn = params.get('checkIn')?.trim();
    const qOut = params.get('checkOut')?.trim();
    if (qIn && isIsoDateString(qIn)) {
      setCheckInDate(qIn);
      if (qOut && isIsoDateString(qOut) && qOut > qIn) {
        setCheckOutDate(qOut);
      } else {
        setCheckOutDate(addDaysIso(qIn, 3));
      }
    }
  }, [initialCheckIn, initialCheckOut]);

  const gallery = property.images.filter(Boolean);
  const heroImage = gallery[0] ?? '';
  const collageTiles = gallery.slice(1, 5);
  const extraPhotos = gallery.slice(5);

  const isBungalow = property.title.toLowerCase().includes('bungalow');
  const unitLabel = isBungalow ? 'Whole Bungalow' : 'Whole Apartment';
  const sumOfRoomsKobo = property.rooms.reduce(
    (sum, r) => sum + r.nightlyRateKobo,
    0
  );
  const savingsKobo =
    property.rooms.length > 0 && sumOfRoomsKobo > property.nightlyRateKobo
      ? sumOfRoomsKobo - property.nightlyRateKobo
      : 0;

  useEffect(() => {
    if (lightboxIndex === null) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setLightboxIndex(null);
      } else if (e.key === 'ArrowRight' && gallery.length > 1) {
        setLightboxIndex((prev) =>
          prev === null ? null : (prev + 1) % gallery.length
        );
      } else if (e.key === 'ArrowLeft' && gallery.length > 1) {
        setLightboxIndex((prev) =>
          prev === null ? null : (prev - 1 + gallery.length) % gallery.length
        );
      }
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [lightboxIndex, gallery.length]);

  return (
    <div className="space-y-8">
      <div className="rounded-2xl border border-black/[0.08] bg-white p-3.5 shadow-[var(--shadow-rest)] space-y-3">
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-12 lg:items-end">
          <label className="block lg:col-span-3">
            <span className="flex items-center gap-1 text-[11px] font-semibold text-[#6E6E73]">
              <Calendar className="h-3 w-3 text-[#006A6A]" />
              Check-In
            </span>
            <input
              type="date"
              value={checkInDate}
              onChange={(e) => {
                const nextIn = e.target.value;
                setCheckInDate(nextIn);
                if (isIsoDateString(nextIn) && nextIn >= checkOutDate) {
                  setCheckOutDate(addDaysIso(nextIn, 1));
                }
              }}
              className="mt-1 h-10 w-full rounded-xl border border-black/[0.1] bg-[#FAFAFC] px-3 text-xs font-medium text-[#1B1B1D]"
            />
          </label>

          <label className="block lg:col-span-3">
            <span className="flex items-center gap-1 text-[11px] font-semibold text-[#6E6E73]">
              <Calendar className="h-3 w-3 text-[#006A6A]" />
              Check-Out
            </span>
            <input
              type="date"
              value={checkOutDate}
              onChange={(e) => setCheckOutDate(e.target.value)}
              className="mt-1 h-10 w-full rounded-xl border border-black/[0.1] bg-[#FAFAFC] px-3 text-xs font-medium text-[#1B1B1D]"
            />
          </label>

          <label className="block lg:col-span-4">
            <span className="block text-[11px] font-semibold text-[#6E6E73]">
              Unit Selection
            </span>
            <select
              aria-label="Choose whole bungalow or room"
              value={selectedRoomId ?? 'WHOLE'}
              onChange={(e) =>
                setSelectedRoomId(
                  e.target.value === 'WHOLE' ? null : e.target.value
                )
              }
              className="mt-1 h-10 w-full rounded-xl border border-black/[0.1] bg-[#FAFAFC] px-3 text-xs font-semibold text-[#1B1B1D]"
            >
              <option value="WHOLE">
                {unitLabel} ({formatKoboToNaira(property.nightlyRateKobo)}/night)
              </option>
              {property.rooms.map((rm) => (
                <option key={rm.id} value={rm.id}>
                  {rm.name} ({formatKoboToNaira(rm.nightlyRateKobo)}/night)
                </option>
              ))}
            </select>
          </label>

          <a
            href="#stay-booking-widget"
            className="inline-flex h-10 items-center justify-center rounded-full bg-[#001026] px-5 text-xs font-semibold text-white transition hover:bg-[#0B2545] lg:col-span-2"
          >
            Check &amp; Book
          </a>
        </div>

        <nav
          aria-label="Apartment sections"
          className="flex flex-wrap items-center gap-1.5 border-t border-black/[0.06] pt-2.5 text-xs"
        >
          <a
            href="#rooms-and-prices"
            className="rounded-full bg-[#F5F5F7] px-3.5 py-1.5 font-semibold text-[#1B1B1D] hover:bg-[#EAE7EA]"
          >
            Rooms &amp; prices
          </a>
          <a
            href="#stay-amenities"
            className="rounded-full bg-[#F5F5F7] px-3.5 py-1.5 font-semibold text-[#1B1B1D] hover:bg-[#EAE7EA]"
          >
            Amenities
          </a>
          <a
            href="#location-car-hire"
            className="rounded-full bg-[#F5F5F7] px-3.5 py-1.5 font-semibold text-[#1B1B1D] hover:bg-[#EAE7EA]"
          >
            Location &amp; Car Hire
          </a>
        </nav>
      </div>

      <div className="space-y-2.5">
        <div className="grid h-auto grid-cols-1 gap-2 overflow-hidden rounded-2xl border border-black/[0.06] bg-white lg:h-[460px] lg:grid-cols-4">
          <button
            type="button"
            onClick={() => setLightboxIndex(0)}
            className="group relative h-[260px] overflow-hidden bg-[#F5F5F7] text-left lg:col-span-2 lg:h-full"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={heroImage}
              alt={`${property.title} — ${getStayPhotoLabel(heroImage, 0)}`}
              className={`${STAY_PHOTO_CLASS} transition-transform duration-500 group-hover:scale-[1.03]`}
            />
            <span className="absolute bottom-3 left-3 rounded-full bg-white/95 px-3 py-1 text-[11px] font-semibold text-[#1B1B1D] shadow-xs">
              {getStayPhotoLabel(heroImage, 0)}
            </span>
          </button>

          <div className="grid h-[280px] grid-cols-2 gap-2 lg:col-span-2 lg:h-full">
            {[0, 1, 2, 3].map((slotOffset) => {
              const imgIndex = slotOffset + 1;
              const imgUrl = collageTiles[slotOffset] ?? heroImage;
              const label = getStayPhotoLabel(imgUrl, imgIndex);
              return (
                <button
                  key={`${imgUrl}-${imgIndex}`}
                  type="button"
                  onClick={() =>
                    setLightboxIndex(
                      collageTiles[slotOffset] ? imgIndex : 0
                    )
                  }
                  className="group relative overflow-hidden bg-[#F5F5F7] text-left"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={imgUrl}
                    alt={`${property.title} — ${label}`}
                    className={`${STAY_PHOTO_CLASS} transition-transform duration-500 group-hover:scale-[1.04]`}
                  />
                  <span className="absolute bottom-2.5 left-2.5 rounded-full bg-white/95 px-2.5 py-0.5 text-[10px] font-semibold text-[#1B1B1D] shadow-xs">
                    {label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {extraPhotos.length > 0 ? (
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
            {extraPhotos.map((imgUrl, offset) => {
              const imgIndex = offset + 5;
              const label = getStayPhotoLabel(imgUrl, imgIndex);
              return (
                <button
                  key={`${imgUrl}-${imgIndex}`}
                  type="button"
                  onClick={() => setLightboxIndex(imgIndex)}
                  className="group relative aspect-[4/3] overflow-hidden rounded-xl border border-black/[0.06] bg-[#F5F5F7] text-left"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={imgUrl}
                    alt={`${property.title} — ${label}`}
                    loading="lazy"
                    className={`${STAY_PHOTO_CLASS} transition-transform duration-300 group-hover:scale-105`}
                  />
                  <span className="absolute bottom-1.5 left-1.5 max-w-[calc(100%-12px)] truncate rounded-full bg-white/95 px-2 py-0.5 text-[10px] font-semibold text-[#1B1B1D] shadow-xs">
                    {label}
                  </span>
                </button>
              );
            })}
          </div>
        ) : null}
      </div>

      <section className="grid grid-cols-1 items-start gap-10 lg:grid-cols-12">
        <div className="space-y-10 lg:col-span-7">
          <StayCarBundleStrip
            bundleOffer={bundleOffer}
            vehicles={fleetVehicles}
            checkInDate={checkInDate}
            checkOutDate={checkOutDate}
            onOpenDrawer={(mode) => setCarDrawerState({ open: true, mode })}
          />

          <div className="space-y-4 rounded-2xl border border-black/[0.06] bg-white p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-block rounded-full bg-[#F5F5F7] px-3 py-1 text-xs font-semibold text-[#006A6A]">
                {property.category} • {property.estateName}
              </span>
              <span className="text-xs font-medium text-[#6E6E73]">
                {property.district}
              </span>
            </div>

            <div className="flex items-start gap-2.5 rounded-xl border border-black/[0.06] bg-[#FAFAFC] p-3.5">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#006A6A]" />
              <div>
                <span className="block text-[11px] font-semibold uppercase tracking-wider text-[#74777F]">
                  Property Address &amp; Location
                </span>
                <p className="mt-0.5 text-xs font-semibold leading-relaxed text-[#1B1B1D]">
                  {property.address}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-1 text-xs sm:grid-cols-3">
              <div className="rounded-xl border border-black/[0.05] bg-[#FAFAFC] p-3">
                <span className="block text-[11px] text-[#74777F]">Rooms</span>
                <strong className="text-[#1B1B1D]">
                  {property.bedrooms} rooms all en-suite
                </strong>
              </div>
              <div className="rounded-xl border border-black/[0.05] bg-[#FAFAFC] p-3">
                <span className="block text-[11px] text-[#74777F]">
                  Living Room Size
                </span>
                <strong className="text-[#1B1B1D]">
                  {property.livingRoomSizeSqm} sqm
                </strong>
              </div>
              <div className="rounded-xl border border-black/[0.05] bg-[#FAFAFC] p-3">
                <span className="block text-[11px] text-[#74777F]">
                  Ensuite Bathrooms
                </span>
                <strong className="text-[#1B1B1D]">
                  {property.defaultEnsuiteSizeSqm} sqm across all rooms
                </strong>
              </div>
              <div className="rounded-xl border border-black/[0.05] bg-[#FAFAFC] p-3">
                <span className="block text-[11px] text-[#74777F]">
                  Max Capacity
                </span>
                <strong className="text-[#1B1B1D]">
                  Max {property.maxGuests} persons
                </strong>
              </div>
              <div className="rounded-xl border border-black/[0.05] bg-[#FAFAFC] p-3">
                <span className="block text-[11px] text-[#74777F]">
                  Booking Flexibility
                </span>
                <strong className="text-[#006A6A]">
                  Per room or {unitLabel.toLowerCase()}
                </strong>
              </div>
              <div className="rounded-xl border border-black/[0.05] bg-[#FAFAFC] p-3">
                <span className="block text-[11px] text-[#74777F]">
                  Pet Policy
                </span>
                <strong className="text-[#BA1A1A]">No pets allowed</strong>
              </div>
            </div>
          </div>

          {property.rooms.length > 0 ? (
            <div id="rooms-and-prices" className="scroll-mt-24 space-y-4">
              <div className="flex flex-wrap items-end justify-between gap-2">
                <div>
                  <h2 className="font-display text-2xl font-bold text-[#1B1B1D]">
                    Individual Rooms &amp; Nightly Rates
                  </h2>
                  <p className="mt-0.5 text-xs text-[#44474E]">
                    Compare room sizes, bed setups, and nightly rates to book
                    individual rooms or the {unitLabel.toLowerCase()}.
                    {savingsKobo > 0
                      ? ` Booking the ${unitLabel.toLowerCase()} saves ${formatKoboToNaira(savingsKobo)}/night.`
                      : ''}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedRoomId(null)}
                  className={`rounded-full px-4 py-2 text-xs font-semibold transition ${
                    selectedRoomId === null
                      ? 'bg-[#001026] text-white'
                      : 'border border-black/[0.1] bg-white text-[#1B1B1D] hover:bg-[#F5F5F7]'
                  }`}
                >
                  Book {unitLabel} ({formatKoboToNaira(property.nightlyRateKobo)}
                  /night)
                </button>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {property.rooms.map((room) => {
                  const isSelected = selectedRoomId === room.id;
                  return (
                    <div
                      key={room.id}
                      className={`flex flex-col justify-between overflow-hidden rounded-2xl border bg-white transition ${
                        isSelected
                          ? 'border-[#001026] ring-2 ring-[#001026]/10'
                          : 'border-black/[0.08]'
                      }`}
                    >
                      <div>
                        <div className="relative aspect-[16/10] overflow-hidden bg-[#F5F5F7]">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={room.imageUrl || heroImage}
                            alt={room.name}
                            className={STAY_PHOTO_CLASS}
                          />
                          <span className="absolute right-3 top-3 rounded-full bg-[#001026]/90 px-3 py-1 text-xs font-bold text-white tabular-nums">
                            {formatKoboToNaira(room.nightlyRateKobo)} / night
                          </span>
                        </div>

                        <div className="space-y-2.5 p-4">
                          <div className="flex items-center justify-between">
                            <h3 className="font-display text-base font-bold text-[#1B1B1D]">
                              {room.name}
                            </h3>
                            <span className="rounded-full bg-[#F5F5F7] px-2.5 py-0.5 text-[11px] font-semibold text-[#1B1B1D]">
                              {room.roomSizeSqm} sqm
                            </span>
                          </div>

                          <p className="text-xs font-medium leading-relaxed text-[#1B1B1D]">
                            Ensuite bathroom ({room.ensuiteSizeSqm} sqm) | Room
                            Size: {room.roomSizeSqm} sqm | Bed Type:{' '}
                            {room.bedType} | Occupancy: {room.occupancy} persons
                            | Cost per Night:{' '}
                            <strong className="tabular-nums">
                              {formatKoboToNaira(room.nightlyRateKobo)}
                            </strong>
                          </p>

                          {room.description ? (
                            <p className="text-xs text-[#44474E]">
                              {room.description}
                            </p>
                          ) : null}

                          <div className="grid grid-cols-2 gap-2 border-t border-black/[0.06] pt-2.5 text-[11px] text-[#44474E]">
                            <span className="flex items-center gap-1">
                              <Maximize2 className="h-3.5 w-3.5 text-[#006A6A]" />
                              Room: {room.roomSizeSqm} sqm
                            </span>
                            <span className="flex items-center gap-1">
                              <Bath className="h-3.5 w-3.5 text-[#006A6A]" />
                              Ensuite: {room.ensuiteSizeSqm} sqm
                            </span>
                            <span className="flex items-center gap-1">
                              <BedDouble className="h-3.5 w-3.5 text-[#006A6A]" />
                              {room.bedType}
                            </span>
                            <span className="flex items-center gap-1">
                              <Users className="h-3.5 w-3.5 text-[#006A6A]" />
                              {room.occupancy} persons
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="border-t border-black/[0.06] bg-[#FAFAFC] p-3">
                        <a
                          href="#stay-booking-widget"
                          onClick={(e) => {
                            e.preventDefault();
                            setSelectedRoomId(room.id);
                            document
                              .getElementById('stay-booking-widget')
                              ?.scrollIntoView({ behavior: 'smooth' });
                          }}
                          className={`flex w-full items-center justify-center rounded-full py-2 text-xs font-semibold transition ${
                            isSelected
                              ? 'bg-[#006A6A] text-white'
                              : 'bg-[#001026] text-white hover:bg-[#0B2545]'
                          }`}
                        >
                          {isSelected
                            ? `Selected: ${room.name} (${formatKoboToNaira(room.nightlyRateKobo)}/night)`
                            : `Select ${room.name} • ${formatKoboToNaira(room.nightlyRateKobo)}/night`}
                        </a>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}

          <StayCarBundleStrip
            bundleOffer={bundleOffer}
            vehicles={fleetVehicles}
            checkInDate={checkInDate}
            checkOutDate={checkOutDate}
            onOpenDrawer={(mode) => setCarDrawerState({ open: true, mode })}
          />

          <div className="space-y-4 rounded-2xl border border-black/[0.06] bg-white p-6">
            <div>
              <h2 className="font-display text-xl font-bold text-[#1B1B1D]">
                {isBungalow ? 'Bungalow' : 'Apartment'} &amp; Shared Space
                Dimensions
              </h2>
              <p className="mt-0.5 text-xs text-[#44474E]">
                Verified spatial breakdown of shared living areas, bedrooms, and
                private en-suite bathrooms.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-black/[0.06] bg-[#FAFAFC] p-4">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#006A6A]">
                  Shared Living Space
                </span>
                <p className="mt-1 font-display text-lg font-bold text-[#1B1B1D]">
                  {property.livingRoomSizeSqm} sqm Living Room
                </p>
                <p className="mt-0.5 text-xs text-[#44474E]">
                  Main furnished lounge, dining set, Smart Cable TV, table
                  soccer, and board games area.
                </p>
              </div>

              <div className="rounded-xl border border-black/[0.06] bg-[#FAFAFC] p-4">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#006A6A]">
                  Private Bathrooms
                </span>
                <p className="mt-1 font-display text-lg font-bold text-[#1B1B1D]">
                  {property.defaultEnsuiteSizeSqm} sqm Ensuite Bathrooms
                </p>
                <p className="mt-0.5 text-xs text-[#44474E]">
                  Dedicated {property.defaultEnsuiteSizeSqm} sqm private
                  en-suite bathroom inside every bedroom.
                </p>
              </div>
            </div>

            {property.rooms.length > 0 ? (
              <div className="overflow-x-auto rounded-xl border border-black/[0.06]">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-black/[0.06] bg-[#F5F5F7] text-[#44474E]">
                    <tr>
                      <th className="px-3.5 py-2.5 font-semibold">Room</th>
                      <th className="px-3.5 py-2.5 font-semibold">Room Size</th>
                      <th className="px-3.5 py-2.5 font-semibold">
                        Ensuite Bathroom
                      </th>
                      <th className="px-3.5 py-2.5 font-semibold">Bed Type</th>
                      <th className="px-3.5 py-2.5 font-semibold">Occupancy</th>
                      <th className="px-3.5 py-2.5 font-semibold">
                        Nightly Rate
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/[0.06]">
                    {property.rooms.map((rm) => (
                      <tr key={rm.id}>
                        <td className="px-3.5 py-2.5 font-semibold text-[#1B1B1D]">
                          {rm.name}
                        </td>
                        <td className="px-3.5 py-2.5 tabular-nums">
                          {rm.roomSizeSqm} sqm
                        </td>
                        <td className="px-3.5 py-2.5 tabular-nums">
                          {rm.ensuiteSizeSqm} sqm
                        </td>
                        <td className="px-3.5 py-2.5">{rm.bedType}</td>
                        <td className="px-3.5 py-2.5">
                          {rm.occupancy} persons
                        </td>
                        <td className="px-3.5 py-2.5 font-bold tabular-nums text-[#1B1B1D]">
                          {formatKoboToNaira(rm.nightlyRateKobo)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
          </div>

          <div
            id="stay-amenities"
            className="scroll-mt-24 space-y-6 rounded-2xl border border-black/[0.06] bg-white p-6"
          >
            <div className="space-y-2">
              <h2 className="font-display text-2xl font-bold text-[#1B1B1D]">
                About the {isBungalow ? 'Bungalow' : 'Apartment'}
              </h2>
              {property.aboutIntro ? (
                <p className="text-sm leading-relaxed text-[#44474E]">
                  {property.aboutIntro}
                </p>
              ) : null}
            </div>

            {property.amenityGroups.length > 0 ? (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {property.amenityGroups.map((group) => (
                  <div
                    key={group.id}
                    className="space-y-2 rounded-xl border border-black/[0.06] bg-[#FAFAFC] p-4"
                  >
                    <h3 className="font-display text-sm font-bold text-[#1B1B1D]">
                      {group.title}
                    </h3>
                    <ul className="space-y-1.5 text-xs text-[#44474E]">
                      {group.items.map((item) => (
                        <li key={item} className="flex items-start gap-2">
                          <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#006A6A]" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            ) : null}

            {property.ourPromise ? (
              <div className="rounded-xl border border-[#006A6A]/20 bg-[#F5F5F7] p-4">
                <span className="block text-[11px] font-bold uppercase tracking-wider text-[#006A6A]">
                  Our Promise
                </span>
                <p className="mt-1 text-xs font-medium leading-relaxed text-[#1B1B1D]">
                  {property.ourPromise}
                </p>
              </div>
            ) : null}
          </div>

          <StayCarBundleStrip
            bundleOffer={bundleOffer}
            vehicles={fleetVehicles}
            checkInDate={checkInDate}
            checkOutDate={checkOutDate}
            onOpenDrawer={(mode) => setCarDrawerState({ open: true, mode })}
          />

          <div className="space-y-4 rounded-2xl border border-black/[0.06] bg-white p-6">
            <h2 className="font-display text-base font-bold text-[#1B1B1D]">
              House Rules
            </h2>
            <div className="grid grid-cols-1 gap-4 text-xs md:grid-cols-2">
              <div>
                <p className="font-semibold text-[#1B1B1D]">
                  Check-In &amp; Check-Out
                </p>
                <p className="mt-0.5 text-[#44474E]">
                  Check-in from 2:00 PM. Check-out by 11:00 AM.
                </p>
              </div>
              <div>
                <p className="font-semibold text-[#1B1B1D]">Guest ID</p>
                <p className="mt-0.5 text-[#44474E]">
                  Valid government ID (NIN, Passport, or Driver’s License)
                  required at check-in.
                </p>
              </div>
              <div>
                <p className="font-semibold text-[#1B1B1D]">No Parties</p>
                <p className="mt-0.5 text-[#44474E]">
                  Residential estate quiet hours apply. No indoor smoking or
                  unapproved events.
                </p>
              </div>
              <div>
                <p className="font-semibold text-[#1B1B1D]">No Pets Allowed</p>
                <p className="mt-0.5 text-[#44474E]">
                  Pets are strictly not permitted inside the property.
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="lg:sticky lg:top-24 lg:col-span-5">
          <StayBookingWidget
            property={property}
            selectedRoomId={selectedRoomId}
            onSelectRoomId={setSelectedRoomId}
            checkInDate={checkInDate}
            checkOutDate={checkOutDate}
            onDatesChange={(nextIn, nextOut) => {
              setCheckInDate(nextIn);
              setCheckOutDate(nextOut);
            }}
            bundleOffer={bundleOffer}
            onOpenCarDrawer={(mode) => setCarDrawerState({ open: true, mode })}
          />
        </div>
      </section>

      <StayCarHireDrawer
        isOpen={carDrawerState.open}
        onClose={() => setCarDrawerState((prev) => ({ ...prev, open: false }))}
        initialServiceType={carDrawerState.mode}
        vehicles={fleetVehicles}
        bundleOffer={bundleOffer}
        propertyAddress={property.address}
        checkInDate={checkInDate}
        checkOutDate={checkOutDate}
      />

      {lightboxIndex !== null && gallery[lightboxIndex] ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Property gallery viewer"
          onClick={() => setLightboxIndex(null)}
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/80 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-4xl overflow-hidden rounded-2xl bg-white shadow-2xl"
          >
            <div className="relative aspect-[16/10] w-full bg-[#F5F5F7]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={gallery[lightboxIndex]}
                alt={`${property.title} — ${getStayPhotoLabel(gallery[lightboxIndex], lightboxIndex)}`}
                className={STAY_PHOTO_CLASS}
              />
              <span className="absolute bottom-3 left-3 rounded-full bg-white/95 px-3.5 py-1 text-xs font-semibold text-[#1B1B1D] shadow-sm">
                {getStayPhotoLabel(gallery[lightboxIndex], lightboxIndex)} (
                {lightboxIndex + 1} / {gallery.length})
              </span>
              <button
                type="button"
                onClick={() => setLightboxIndex(null)}
                aria-label="Close photo viewer"
                className="absolute right-3 top-3 inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/95 text-[#1B1B1D] shadow-sm hover:bg-white"
              >
                <X className="h-4 w-4" />
              </button>
              {gallery.length > 1 ? (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      setLightboxIndex(
                        (lightboxIndex - 1 + gallery.length) % gallery.length
                      )
                    }
                    aria-label="Previous photo"
                    className="absolute left-3 top-1/2 -translate-y-1/2 inline-flex h-10 w-10 items-center justify-center rounded-full bg-white/95 text-[#1B1B1D] shadow-sm hover:bg-white"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setLightboxIndex((lightboxIndex + 1) % gallery.length)
                    }
                    aria-label="Next photo"
                    className="absolute right-3 top-1/2 -translate-y-1/2 inline-flex h-10 w-10 items-center justify-center rounded-full bg-white/95 text-[#1B1B1D] shadow-sm hover:bg-white"
                  >
                    <ChevronRight className="h-5 w-5" />
                  </button>
                </>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
