'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  BedDouble,
  ExternalLink,
  FolderKanban,
  MapPin,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import type {
  StayBookingRecord,
  StayCarBundleOfferConfig,
  StayCategoryItem,
  StayManualBlockRecord,
  StayPropertyView,
} from '@/types';
import { formatKoboToNaira } from '@/lib/money';
import { deleteStayPropertyCmsAction } from '@/server/actions/cms';
import {
  AdminConfirmDialog,
  AdminFeedbackBanner,
  notifyStorefrontSync,
  type AdminFeedback,
} from '@/components/admin/admin-cms-shared';
import { StayBookingsPanel } from '@/components/admin/stay-bookings-panel';
import { StayBundleSettingsCard } from '@/components/admin/stay-bundle-settings-card';
import { StayCategoriesModal } from '@/components/admin/stay-categories-modal';
import { StayEditorModal } from '@/components/admin/stay-editor-modal';

export function StaysCmsClient({
  initialProperties,
  initialCategories,
  initialBookings,
  initialManualBlocks,
  initialBundleOffer,
}: {
  initialProperties: StayPropertyView[];
  initialCategories: StayCategoryItem[];
  initialBookings: StayBookingRecord[];
  initialManualBlocks: StayManualBlockRecord[];
  initialBundleOffer: StayCarBundleOfferConfig;
}) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<'APARTMENTS' | 'BOOKINGS'>(
    'APARTMENTS'
  );
  const [properties, setProperties] =
    useState<StayPropertyView[]>(initialProperties);
  const [categories, setCategories] =
    useState<StayCategoryItem[]>(initialCategories);
  const [bookings, setBookings] =
    useState<StayBookingRecord[]>(initialBookings);
  const [manualBlocks, setManualBlocks] =
    useState<StayManualBlockRecord[]>(initialManualBlocks);
  const [bundleOffer, setBundleOffer] =
    useState<StayCarBundleOfferConfig>(initialBundleOffer);
  const [selectedCategoryFilter, setSelectedCategoryFilter] =
    useState<string>('ALL');

  const pendingApprovalCount = bookings.filter(
    (b) => b.status === 'pending_approval' || b.status === 'pending_payment'
  ).length;

  const [editorState, setEditorState] = useState<{
    open: boolean;
    property: StayPropertyView | null;
  }>({ open: false, property: null });
  const [isCategoriesModalOpen, setIsCategoriesModalOpen] = useState(false);
  const [propertyToDelete, setPropertyToDelete] =
    useState<StayPropertyView | null>(null);
  const [isDeletingProperty, setIsDeletingProperty] = useState(false);
  const [feedback, setFeedback] = useState<AdminFeedback | null>(null);

  const filteredProperties =
    selectedCategoryFilter === 'ALL'
      ? properties
      : properties.filter((p) => p.category === selectedCategoryFilter);

  async function handleConfirmDelete() {
    if (!propertyToDelete) return;
    setIsDeletingProperty(true);
    try {
      const res = await deleteStayPropertyCmsAction({
        id: propertyToDelete.id,
      });
      if (res.error) {
        setFeedback({ type: 'error', message: res.error.message });
        setPropertyToDelete(null);
        return;
      }
      const deletedId = propertyToDelete.id;
      const deletedTitle = propertyToDelete.title;
      setProperties((prev) => prev.filter((p) => p.id !== deletedId));
      setFeedback({
        type: 'success',
        message: `Deleted "${deletedTitle}".`,
      });
      setPropertyToDelete(null);
      notifyStorefrontSync();
      router.refresh();
    } catch {
      setFeedback({
        type: 'error',
        message: 'Unable to delete apartment right now. Please try again.',
      });
    } finally {
      setIsDeletingProperty(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-200 pb-4">
        <div>
          <h1 className="text-xl font-bold text-neutral-950">
            Short-Let Apartments, Individual Rooms &amp; Categories (
            {properties.length})
          </h1>
          <p className="text-xs text-neutral-500">
            Manage apartments, room-by-room sizes &amp; nightly rates, living
            room dimensions, structured amenity groups, and apartment
            categories.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setIsCategoriesModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-md border border-neutral-300 bg-white px-3.5 py-2 text-xs font-semibold text-neutral-800 hover:bg-neutral-50"
          >
            <FolderKanban className="h-4 w-4" />
            Manage Categories ({categories.length})
          </button>

          <button
            type="button"
            onClick={() => setEditorState({ open: true, property: null })}
            className="inline-flex items-center gap-1.5 rounded-md bg-neutral-950 px-4 py-2 text-xs font-semibold text-white hover:bg-neutral-800"
          >
            <Plus className="h-4 w-4" />
            Add Apartment
          </button>
        </div>
      </div>

      <AdminFeedbackBanner
        feedback={feedback}
        onDismiss={() => setFeedback(null)}
      />

      <div
        role="tablist"
        aria-label="Stays admin sections"
        className="flex flex-wrap gap-2 border-b border-neutral-200 pb-3"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'APARTMENTS'}
          onClick={() => setActiveTab('APARTMENTS')}
          className={`rounded-md px-3.5 py-2 text-xs font-semibold transition ${
            activeTab === 'APARTMENTS'
              ? 'bg-neutral-950 text-white'
              : 'border border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50'
          }`}
        >
          Apartments &amp; Bundle Offer ({properties.length})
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
          <span>Booking Requests &amp; Blocked Dates</span>
          {pendingApprovalCount > 0 ? (
            <span className="rounded-full bg-amber-500 px-2 py-0.5 text-[10px] font-bold text-white tabular-nums">
              {pendingApprovalCount}
            </span>
          ) : null}
        </button>
      </div>

      {activeTab === 'BOOKINGS' ? (
        <StayBookingsPanel
          properties={properties}
          bookings={bookings}
          manualBlocks={manualBlocks}
          onBookingsChange={setBookings}
          onManualBlocksChange={setManualBlocks}
          onPropertyBlockedRemoved={(propertyId, startDate, endDate) => {
            setProperties((prev) =>
              prev.map((prop) =>
                prop.id === propertyId
                  ? {
                      ...prop,
                      blockedDates: prop.blockedDates.filter(
                        (b) =>
                          !(b.startDate === startDate && b.endDate === endDate)
                      ),
                    }
                  : prop
              )
            );
          }}
          onFeedback={setFeedback}
        />
      ) : (
        <>
          <StayBundleSettingsCard
            initialOffer={bundleOffer}
            onSaved={setBundleOffer}
            onFeedback={setFeedback}
          />

          <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => setSelectedCategoryFilter('ALL')}
          className={`rounded-md px-3 py-1.5 text-xs font-medium transition ${
            selectedCategoryFilter === 'ALL'
              ? 'bg-neutral-950 text-white'
              : 'border border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50'
          }`}
        >
          All Categories ({properties.length})
        </button>
        {categories.map((cat) => {
          const count = properties.filter(
            (p) => p.category === cat.name
          ).length;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCategoryFilter(cat.name)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition ${
                selectedCategoryFilter === cat.name
                  ? 'bg-neutral-950 text-white'
                  : 'border border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50'
              }`}
            >
              {cat.name} ({count})
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        {filteredProperties.map((prop) => (
          <div
            key={prop.id}
            className="flex flex-col justify-between rounded-lg border border-neutral-200 bg-white p-5"
          >
            <div className="space-y-3">
              <div className="flex items-center gap-3">
                <div className="h-16 w-24 shrink-0 overflow-hidden rounded border border-neutral-200 bg-neutral-100">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={prop.images[0] ?? ''}
                    alt={prop.title}
                    className="h-full w-full object-cover"
                  />
                </div>
                <div>
                  <span className="inline-block rounded bg-neutral-100 px-2 py-0.5 text-[10px] font-semibold text-neutral-800">
                    {prop.category}
                  </span>
                  <h2 className="mt-1 text-sm font-bold text-neutral-950">
                    {prop.title}
                  </h2>
                  <p className="text-[11px] text-neutral-500">
                    {prop.estateName} • {prop.district}
                  </p>
                </div>
              </div>

              <p className="flex items-start gap-1.5 rounded border border-neutral-200/70 bg-neutral-50 p-2.5 text-xs text-neutral-700">
                <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-neutral-500" />
                <span>{prop.address}</span>
              </p>

              <div className="grid grid-cols-3 gap-2 text-xs">
                <div className="rounded border border-neutral-200 p-2">
                  <span className="block text-[10px] text-neutral-500">
                    Whole Apt Rate
                  </span>
                  <strong className="tabular-nums text-neutral-950">
                    {formatKoboToNaira(prop.nightlyRateKobo)}/night
                  </strong>
                </div>
                <div className="rounded border border-neutral-200 p-2">
                  <span className="block text-[10px] text-neutral-500">
                    Living Room
                  </span>
                  <strong className="tabular-nums text-neutral-950">
                    {prop.livingRoomSizeSqm} sqm
                  </strong>
                </div>
                <div className="rounded border border-neutral-200 p-2">
                  <span className="block text-[10px] text-neutral-500">
                    Ensuite Baths
                  </span>
                  <strong className="tabular-nums text-neutral-950">
                    {prop.defaultEnsuiteSizeSqm} sqm each
                  </strong>
                </div>
              </div>

              {prop.rooms.length > 0 ? (
                <div className="space-y-1.5 border-t border-neutral-200 pt-2.5">
                  <p className="flex items-center gap-1 text-[11px] font-semibold text-neutral-700">
                    <BedDouble className="h-3.5 w-3.5" />
                    Individual Rooms ({prop.rooms.length})
                  </p>
                  <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                    {prop.rooms.map((rm) => (
                      <div
                        key={rm.id}
                        className="rounded border border-neutral-200 bg-neutral-50 px-2.5 py-1.5 text-[11px]"
                      >
                        <div className="flex items-center justify-between font-semibold text-neutral-900">
                          <span>{rm.name}</span>
                          <span className="tabular-nums">
                            {formatKoboToNaira(rm.nightlyRateKobo)}
                          </span>
                        </div>
                        <p className="text-[10px] text-neutral-500">
                          {rm.roomSizeSqm} sqm • Ensuite {rm.ensuiteSizeSqm} sqm
                          • {rm.bedType} • {rm.occupancy} pax
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>

            <div className="mt-4 flex items-center justify-between border-t border-neutral-200 pt-3">
              <Link
                href={prop.isFlagship ? '/stays' : `/stays/${prop.slug}`}
                className="inline-flex items-center gap-1 text-xs font-medium text-neutral-600 hover:text-neutral-950"
              >
                <span>View on Storefront</span>
                <ExternalLink className="h-3 w-3" />
              </Link>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEditorState({ open: true, property: prop })}
                  className="inline-flex items-center gap-1 rounded border border-neutral-300 px-3 py-1.5 text-xs font-semibold text-neutral-800 hover:bg-neutral-50"
                >
                  <Pencil className="h-3 w-3" />
                  Edit Apartment &amp; Rooms
                </button>
                <button
                  type="button"
                  onClick={() => setPropertyToDelete(prop)}
                  className="inline-flex items-center gap-1 rounded border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100"
                >
                  <Trash2 className="h-3 w-3" />
                  Delete
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
        </>
      )}

      {editorState.open ? (
        <StayEditorModal
          key={editorState.property?.id ?? 'new'}
          property={editorState.property}
          categories={categories}
          onClose={() => setEditorState({ open: false, property: null })}
          onSaved={(saved, uploadedCount) => {
            setProperties((prev) => {
              const exists = prev.some((p) => p.id === saved.id);
              return exists
                ? prev.map((p) => (p.id === saved.id ? saved : p))
                : [...prev, saved];
            });
            setEditorState({ open: false, property: null });
            setFeedback({
              type: 'success',
              message:
                uploadedCount > 0
                  ? 'Saved! Photos are live now (site refresh completes in ~45s).'
                  : `Saved apartment "${saved.title}" (${saved.rooms.length} room options). Live on /stays.`,
            });
            notifyStorefrontSync();
            router.refresh();
          }}
        />
      ) : null}

      <StayCategoriesModal
        isOpen={isCategoriesModalOpen}
        categories={categories}
        properties={properties}
        onClose={() => setIsCategoriesModalOpen(false)}
        onCategoryCreated={(newCat) => {
          setCategories((prev) => [...prev, newCat]);
          notifyStorefrontSync();
          router.refresh();
        }}
        onCategoryRenamed={(oldName, updatedCat) => {
          setCategories((prev) =>
            prev.map((c) => (c.id === updatedCat.id ? updatedCat : c))
          );
          if (oldName !== updatedCat.name) {
            setProperties((prev) =>
              prev.map((p) =>
                p.category === oldName ? { ...p, category: updatedCat.name } : p
              )
            );
            if (selectedCategoryFilter === oldName) {
              setSelectedCategoryFilter(updatedCat.name);
            }
          }
          notifyStorefrontSync();
          router.refresh();
        }}
        onCategoryDeleted={(
          deletedId,
          deletedName,
          reassignedCount,
          reassignedToCategory
        ) => {
          setCategories((prev) => prev.filter((c) => c.id !== deletedId));
          if (reassignedCount > 0) {
            setProperties((prev) =>
              prev.map((p) =>
                p.category === deletedName
                  ? { ...p, category: reassignedToCategory }
                  : p
              )
            );
          }
          if (selectedCategoryFilter === deletedName) {
            setSelectedCategoryFilter('ALL');
          }
          notifyStorefrontSync();
          router.refresh();
        }}
      />

      <AdminConfirmDialog
        isOpen={Boolean(propertyToDelete)}
        title={`Delete ${propertyToDelete?.title ?? ''}?`}
        description={
          <>
            Delete <strong>{propertyToDelete?.title}</strong>? This cannot be
            undone.
          </>
        }
        isPending={isDeletingProperty}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setPropertyToDelete(null)}
      />
    </div>
  );
}
