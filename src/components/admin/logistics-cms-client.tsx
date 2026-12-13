'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, Pencil, Trash2, Check, X } from 'lucide-react';
import type {
  CarHireBookingRecord,
  FleetVehicleView,
  InterstatePricingMode,
} from '@/types';
import { formatKoboToNaira, koboToNairaWhole } from '@/lib/money';
import {
  formatInterstateRateLabel,
  getVehicleAirportDropoffKobo,
  getVehicleAirportPickupKobo,
} from '@/lib/car-hire-pricing';
import {
  deleteFleetVehicleCmsAction,
  upsertFleetVehicleCmsAction,
} from '@/server/actions/cms';
import {
  MediaPickerField,
  invalidateAdminMediaLibraryCache,
} from '@/components/admin/media-picker-field';
import {
  commitStagedMediaValues,
  resolveStagedUrl,
  revokeStagedMediaTokens,
} from '@/lib/staged-media';
import { CarHireBookingsPanel } from '@/components/admin/car-hire-bookings-panel';
import {
  AdminConfirmDialog,
  AdminFeedbackBanner,
  notifyStorefrontSync,
  type AdminFeedback,
} from '@/components/admin/admin-cms-shared';

export function LogisticsCmsClient({
  initialVehicles,
  initialBookings,
}: {
  initialVehicles: FleetVehicleView[];
  initialBookings: CarHireBookingRecord[];
}) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<'FLEET' | 'BOOKINGS'>('FLEET');
  const [vehicles, setVehicles] = useState<FleetVehicleView[]>(initialVehicles);
  const [bookings, setBookings] =
    useState<CarHireBookingRecord[]>(initialBookings);
  const pendingCount = bookings.filter(
    (b) => b.status === 'pending_approval'
  ).length;
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [name, setName] = useState('');
  const [category, setCategory] =
    useState<FleetVehicleView['category']>('EXECUTIVE_SEDAN');
  const [passengerCapacity, setPassengerCapacity] = useState('4');
  const [luggageCapacity, setLuggageCapacity] = useState('3');
  const [hourlyRateNaira, setHourlyRateNaira] = useState('25000');
  const [dailyRateNaira, setDailyRateNaira] = useState('150000');
  const [airportRateNaira, setAirportRateNaira] = useState('70000');
  const [airportDropoffRateNaira, setAirportDropoffRateNaira] =
    useState('60000');
  const [interStatePricingMode, setInterStatePricingMode] =
    useState<InterstatePricingMode>('DISTANCE_QUOTE');
  const [interStateRateNaira, setInterStateRateNaira] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [isAvailable, setIsAvailable] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [saveStatus, setSaveStatus] = useState('Saving...');
  const [isDeleting, setIsDeleting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [vehicleToDelete, setVehicleToDelete] =
    useState<FleetVehicleView | null>(null);
  const [feedback, setFeedback] = useState<AdminFeedback | null>(null);

  function closeVehicleModal() {
    revokeStagedMediaTokens([imageUrl]);
    setIsModalOpen(false);
  }

  function openCreate() {
    revokeStagedMediaTokens([imageUrl]);
    setEditingId(undefined);
    setFormError(null);
    setName('');
    setCategory('LUXURY_SUV');
    setPassengerCapacity('4');
    setLuggageCapacity('4');
    setHourlyRateNaira('25000');
    setDailyRateNaira('150000');
    setAirportRateNaira('70000');
    setAirportDropoffRateNaira('60000');
    setInterStatePricingMode('DISTANCE_QUOTE');
    setInterStateRateNaira('');
    setImageUrl('');
    setIsAvailable(true);
    setIsModalOpen(true);
  }

  function openEdit(v: FleetVehicleView) {
    revokeStagedMediaTokens([imageUrl]);
    setEditingId(v.id);
    setFormError(null);
    setName(v.name);
    setCategory(v.category);
    setPassengerCapacity(String(v.passengerCapacity));
    setLuggageCapacity(String(v.luggageCapacity));
    setHourlyRateNaira(String(koboToNairaWhole(v.hourlyRateKobo)));
    setDailyRateNaira(String(koboToNairaWhole(v.dailyIntraCityRateKobo)));
    setAirportRateNaira(
      String(koboToNairaWhole(getVehicleAirportPickupKobo(v)))
    );
    setAirportDropoffRateNaira(
      String(koboToNairaWhole(getVehicleAirportDropoffKobo(v)))
    );
    setInterStatePricingMode(v.interStatePricingMode);
    setInterStateRateNaira(
      v.interStateDailyRateKobo && v.interStateDailyRateKobo > 0
        ? String(koboToNairaWhole(v.interStateDailyRateKobo))
        : ''
    );
    setImageUrl(v.imageUrl);
    setIsAvailable(v.isAvailable);
    setIsModalOpen(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    if (!imageUrl.trim()) {
      setFormError(
        'Please upload a vehicle photo or pick one from Browse Existing Library.'
      );
      return;
    }

    setIsSaving(true);
    setSaveStatus('Saving...');
    setFeedback(null);

    try {
      const { urlMap, uploadedCount } = await commitStagedMediaValues(
        [imageUrl],
        setSaveStatus
      );
      if (uploadedCount > 0) {
        invalidateAdminMediaLibraryCache();
      }
      setSaveStatus('Saving...');
      const resolvedImageUrl = resolveStagedUrl(imageUrl.trim(), urlMap);

      const res = await upsertFleetVehicleCmsAction({
        id: editingId,
        name,
        category,
        passengerCapacity: Number(passengerCapacity),
        luggageCapacity: Number(luggageCapacity),
        hourlyRateNaira: Number(hourlyRateNaira),
        dailyIntraCityRateNaira: Number(dailyRateNaira),
        airportTransferRateNaira: Number(airportRateNaira),
        airportDropoffRateNaira: Number(airportDropoffRateNaira),
        interStatePricingMode,
        interStateDailyRateNaira:
          interStatePricingMode === 'DISTANCE_QUOTE'
            ? null
            : Number(interStateRateNaira),
        imageUrl: resolvedImageUrl,
        isAvailable,
      });

      if (res.error) {
        setFormError(res.error.message);
        return;
      }

      const saved = res.data;
      setVehicles((prev) => {
        const exists = prev.some((v) => v.id === saved.id);
        return exists
          ? prev.map((v) => (v.id === saved.id ? saved : v))
          : [...prev, saved];
      });
      setIsModalOpen(false);
      setFeedback({
        type: 'success',
        message:
          uploadedCount > 0
            ? 'Saved! Photos are live now (site refresh completes in ~45s).'
            : `Saved vehicle "${saved.name}". Live on /car-hire.`,
      });
      notifyStorefrontSync();
      router.refresh();
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : 'Unable to save vehicle right now. Please try again.'
      );
    } finally {
      setIsSaving(false);
      setSaveStatus('Saving...');
    }
  }

  async function handleConfirmDelete() {
    if (!vehicleToDelete) return;
    setIsDeleting(true);
    try {
      const res = await deleteFleetVehicleCmsAction({ id: vehicleToDelete.id });
      if (res.error) {
        setFeedback({ type: 'error', message: res.error.message });
        setVehicleToDelete(null);
        return;
      }
      const deletedId = vehicleToDelete.id;
      const deletedName = vehicleToDelete.name;
      setVehicles((prev) => prev.filter((v) => v.id !== deletedId));
      setFeedback({
        type: 'success',
        message: `Deleted "${deletedName}".`,
      });
      setVehicleToDelete(null);
      notifyStorefrontSync();
      router.refresh();
    } catch {
      setFeedback({
        type: 'error',
        message: 'Unable to delete vehicle right now. Please try again.',
      });
    } finally {
      setIsDeleting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-neutral-950">
            Car Hire Fleet &amp; Airport Transfer Vehicles ({vehicles.length})
          </h1>
          <p className="text-xs text-neutral-500">
            Manage chauffeur vehicles, Abuja daily rates, ABV airport rates, and
            photos.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-1.5 rounded-md bg-neutral-950 px-4 py-2 text-xs font-semibold text-white hover:bg-neutral-800"
        >
          <Plus className="h-4 w-4" />
          Add Vehicle
        </button>
      </div>

      <AdminFeedbackBanner
        feedback={feedback}
        onDismiss={() => setFeedback(null)}
      />

      <div
        role="tablist"
        aria-label="Logistics admin sections"
        className="flex flex-wrap gap-2 border-b border-neutral-200 pb-3"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'FLEET'}
          onClick={() => setActiveTab('FLEET')}
          className={`rounded-md px-3.5 py-2 text-xs font-semibold transition ${
            activeTab === 'FLEET'
              ? 'bg-neutral-950 text-white'
              : 'border border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50'
          }`}
        >
          Fleet Vehicles ({vehicles.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'BOOKINGS'}
          onClick={() => setActiveTab('BOOKINGS')}
          className={`inline-flex items-center gap-2 rounded-md px-3.5 py-2 text-xs font-semibold transition ${
            activeTab === 'BOOKINGS'
              ? 'bg-neutral-950 text-white'
              : 'border border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50'
          }`}
        >
          <span>Car Hire Requests ({bookings.length})</span>
          {pendingCount > 0 ? (
            <span className="rounded-full bg-amber-500 px-2 py-0.5 text-[10px] font-bold text-white tabular-nums">
              {pendingCount}
            </span>
          ) : null}
        </button>
      </div>

      {activeTab === 'BOOKINGS' ? (
        <CarHireBookingsPanel
          bookings={bookings}
          onBookingsChange={setBookings}
          onFeedback={setFeedback}
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {vehicles.map((v) => (
          <div
            key={v.id}
            className="flex flex-col justify-between rounded-lg border border-neutral-200 bg-white p-4"
          >
            <div className="space-y-2">
              <div className="aspect-[16/10] overflow-hidden rounded border border-neutral-200 bg-neutral-100">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={v.imageUrl}
                  alt={v.name}
                  className="h-full w-full object-cover"
                />
              </div>
              <span className="block text-[11px] font-semibold text-neutral-500">
                {v.category} • {v.passengerCapacity} Passengers •{' '}
                {v.luggageCapacity} Bags
              </span>
              <h2 className="text-sm font-bold text-neutral-950">{v.name}</h2>
              <p className="text-xs text-neutral-600 tabular-nums">
                Full-Day: {formatKoboToNaira(v.dailyIntraCityRateKobo)} •
                Airport Pickup:{' '}
                {formatKoboToNaira(getVehicleAirportPickupKobo(v))} • Drop-off:{' '}
                {formatKoboToNaira(getVehicleAirportDropoffKobo(v))} •
                Interstate: {formatInterstateRateLabel(v)}
              </p>
            </div>

            <div className="mt-4 flex items-center justify-end gap-2 border-t border-neutral-200 pt-3">
              <button
                type="button"
                onClick={() => openEdit(v)}
                className="inline-flex items-center gap-1 rounded border border-neutral-300 px-2.5 py-1 text-xs font-semibold text-neutral-800 hover:bg-neutral-50"
              >
                <Pencil className="h-3 w-3" />
                Edit
              </button>
              <button
                type="button"
                onClick={() => setVehicleToDelete(v)}
                className="inline-flex items-center gap-1 rounded border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-100"
              >
                <Trash2 className="h-3 w-3" />
                Delete
              </button>
            </div>
          </div>
        ))}
      </div>
      )}

      {isModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-4"
        >
          <div className="my-8 max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-lg border border-neutral-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-neutral-200 pb-3">
              <h2 className="text-base font-bold text-neutral-950">
                {editingId ? 'Edit Vehicle' : 'Add Vehicle'}
              </h2>
              <button
                type="button"
                aria-label="Close vehicle modal"
                onClick={closeVehicleModal}
                className="text-neutral-500 hover:text-neutral-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-4 space-y-3 text-xs">
              {formError && (
                <div
                  role="alert"
                  className="rounded border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800"
                >
                  {formError}
                </div>
              )}
              <div>
                <label className="block font-semibold text-neutral-700">
                  Vehicle Name *
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  className="mt-1 w-full rounded border border-neutral-300 px-3 py-2"
                />
              </div>

              <div>
                <label className="block font-semibold text-neutral-700">
                  Category
                </label>
                <select
                  value={category}
                  onChange={(e) =>
                    setCategory(e.target.value as FleetVehicleView['category'])
                  }
                  className="mt-1 w-full rounded border border-neutral-300 bg-white px-3 py-2"
                >
                  <option value="EXECUTIVE_SEDAN">Executive Sedan</option>
                  <option value="LUXURY_SUV">Luxury SUV</option>
                  <option value="EXECUTIVE_BUS">Executive Bus / Van</option>
                  <option value="HAULAGE_VAN">Cargo &amp; Haulage Van</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div>
                  <label className="block font-semibold text-neutral-700">
                    Airport Pickup (₦) *
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={airportRateNaira}
                    onChange={(e) => setAirportRateNaira(e.target.value)}
                    required
                    className="mt-1 w-full rounded border border-neutral-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-neutral-700">
                    Airport Drop-off (₦) *
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={airportDropoffRateNaira}
                    onChange={(e) => setAirportDropoffRateNaira(e.target.value)}
                    required
                    className="mt-1 w-full rounded border border-neutral-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-neutral-700">
                    Full-Day Service (₦) *
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={dailyRateNaira}
                    onChange={(e) => setDailyRateNaira(e.target.value)}
                    required
                    className="mt-1 w-full rounded border border-neutral-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-neutral-700">
                    Hourly Rate (₦) *
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={hourlyRateNaira}
                    onChange={(e) => setHourlyRateNaira(e.target.value)}
                    required
                    className="mt-1 w-full rounded border border-neutral-300 px-3 py-2"
                  />
                </div>
              </div>

              <div className="rounded-lg border border-neutral-200 bg-neutral-50 p-3 space-y-2">
                <label className="flex cursor-pointer items-center gap-2 font-semibold text-neutral-800">
                  <input
                    type="checkbox"
                    checked={interStatePricingMode === 'DISTANCE_QUOTE'}
                    onChange={(e) =>
                      setInterStatePricingMode(
                        e.target.checked ? 'DISTANCE_QUOTE' : 'FIXED'
                      )
                    }
                    className="h-4 w-4 accent-neutral-950"
                  />
                  Interstate: Distance-based quote (no fixed price)
                </label>

                {interStatePricingMode === 'FIXED' ? (
                  <div>
                    <label className="block font-semibold text-neutral-700">
                      Fixed Interstate Daily Rate (₦) *
                    </label>
                    <input
                      type="number"
                      min="1"
                      value={interStateRateNaira}
                      onChange={(e) => setInterStateRateNaira(e.target.value)}
                      required
                      className="mt-1 w-full rounded border border-neutral-300 bg-white px-3 py-2"
                    />
                  </div>
                ) : (
                  <p className="text-[11px] text-neutral-500">
                    Storefront displays &ldquo;Price varies by distance&rdquo;
                    and collects destination/route for a custom quote.
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-neutral-700">
                    Passenger Capacity
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={passengerCapacity}
                    onChange={(e) => setPassengerCapacity(e.target.value)}
                    required
                    className="mt-1 w-full rounded border border-neutral-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-neutral-700">
                    Luggage Capacity (Bags)
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={luggageCapacity}
                    onChange={(e) => setLuggageCapacity(e.target.value)}
                    required
                    className="mt-1 w-full rounded border border-neutral-300 px-3 py-2"
                  />
                </div>
              </div>

              <div>
                <MediaPickerField
                  label="Vehicle Image"
                  value={imageUrl}
                  onChange={setImageUrl}
                  defaultFolder="fleet"
                  nameHint={name}
                  required
                />
              </div>

              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={closeVehicleModal}
                  className="rounded border border-neutral-300 px-4 py-2 font-medium text-neutral-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="inline-flex items-center gap-1 rounded bg-neutral-950 px-4 py-2 font-semibold text-white disabled:opacity-50"
                >
                  <Check className="h-3.5 w-3.5" />
                  {isSaving ? saveStatus : 'Save Vehicle'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <AdminConfirmDialog
        isOpen={Boolean(vehicleToDelete)}
        title={`Delete ${vehicleToDelete?.name ?? ''}?`}
        description={
          <>
            Delete <strong>{vehicleToDelete?.name}</strong>? This cannot be
            undone.
          </>
        }
        isPending={isDeleting}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setVehicleToDelete(null)}
      />
    </div>
  );
}
