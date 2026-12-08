'use client';

import { useState } from 'react';
import { Check, Plus, Trash2, X } from 'lucide-react';
import type {
  StayAmenityGroup,
  StayCategoryItem,
  StayPropertyView,
} from '@/types';
import { koboToNairaWhole } from '@/lib/money';
import { upsertStayPropertyCmsAction } from '@/server/actions/cms';
import {
  MediaPickerField,
  MultiPhotoGalleryField,
  invalidateAdminMediaLibraryCache,
} from '@/components/admin/media-picker-field';
import {
  commitStagedMediaValues,
  resolveStagedUrl,
  revokeStagedMediaTokens,
} from '@/lib/staged-media';

interface RoomDraft {
  id: string;
  name: string;
  roomSizeSqm: string;
  ensuiteSizeSqm: string;
  bedType: string;
  occupancy: string;
  nightlyRateNaira: string;
  imageUrl: string;
  description: string;
}

interface AmenityGroupDraft {
  id: string;
  title: string;
  itemsText: string;
}

const DEFAULT_AMENITY_GROUPS: AmenityGroupDraft[] = [
  {
    id: 'ag-comfort',
    title: 'Comfort & Living',
    itemsText:
      'Fully furnished apartment\nLiving room with seating and extra blankets',
  },
  {
    id: 'ag-recreation',
    title: 'Recreation & Entertainment',
    itemsText:
      'Table soccer\nTraditional Ayo board game\nBooks collection for reading',
  },
  {
    id: 'ag-dining',
    title: 'Dining & Kitchen Facilities',
    itemsText:
      'Complete dining set\nCoffee maker\nEquipped kitchen with microwave, oven and gas burner\nFilled gas cylinder provided\nKitchen smoke/heat extractor',
  },
  {
    id: 'ag-connectivity',
    title: 'Connectivity & Entertainment',
    itemsText:
      'Fast MTN FibreX Wi-Fi across the apartment\nSmart Cable TV with Netflix and YouTube',
  },
  {
    id: 'ag-power',
    title: 'Power Supply',
    itemsText: '24/7 electricity backed by solar panels and battery inverter',
  },
  {
    id: 'ag-security',
    title: 'Security',
    itemsText:
      '24/7 security personnel on-site\nOutdoor security cameras\nSecurity-code entrance lock',
  },
  {
    id: 'ag-housekeeping',
    title: 'Housekeeping Services',
    itemsText: 'Housekeeping and general cleaning three times a week',
  },
];

export interface StayEditorModalProps {
  property: StayPropertyView | null;
  categories: StayCategoryItem[];
  onClose: () => void;
  onSaved: (saved: StayPropertyView, uploadedCount: number) => void;
}

export function StayEditorModal({
  property,
  categories,
  onClose,
  onSaved,
}: StayEditorModalProps) {
  const [title, setTitle] = useState(property?.title ?? '');
  const [subtitle, setSubtitle] = useState(
    property?.subtitle ??
      '4 rooms all en-suite • Rent per room or whole apartment'
  );
  const [category, setCategory] = useState(
    property?.category || categories[0]?.name || 'Short-Let Bungalow'
  );
  const [estateName, setEstateName] = useState(
    property?.estateName ?? 'Prince & Princess Estate'
  );
  const [district, setDistrict] = useState(
    property?.district ?? 'Kaura District, Abuja'
  );
  const [address, setAddress] = useState(property?.address ?? '');
  const [bedrooms, setBedrooms] = useState(String(property?.bedrooms ?? 4));
  const [bathrooms, setBathrooms] = useState(String(property?.bathrooms ?? 5));
  const [maxGuests, setMaxGuests] = useState(String(property?.maxGuests ?? 8));
  const [livingRoomSizeSqm, setLivingRoomSizeSqm] = useState(
    String(property?.livingRoomSizeSqm || 22)
  );
  const [defaultEnsuiteSizeSqm, setDefaultEnsuiteSizeSqm] = useState(
    String(property?.defaultEnsuiteSizeSqm || 3)
  );
  const [nightlyRateNaira, setNightlyRateNaira] = useState(
    property ? String(koboToNairaWhole(property.nightlyRateKobo)) : '240000'
  );
  const [weeklyRateNaira, setWeeklyRateNaira] = useState(
    property ? String(koboToNairaWhole(property.weeklyRateKobo)) : '1560000'
  );
  const [monthlyRateNaira, setMonthlyRateNaira] = useState(
    property ? String(koboToNairaWhole(property.monthlyRateKobo)) : '5900000'
  );
  const [cautionDepositNaira, setCautionDepositNaira] = useState(
    property ? String(koboToNairaWhole(property.cautionDepositKobo)) : '50000'
  );
  const [aboutIntro, setAboutIntro] = useState(
    property?.aboutIntro ??
      'Fully furnished Abuja apartment available per room or as a whole unit for families, solo guests, and business trips.'
  );
  const [ourPromise, setOurPromise] = useState(
    property?.ourPromise ??
      'Clean en-suite rooms, 24/7 solar-backed power, MTN FibreX Wi-Fi, and estate security.'
  );
  const [amenityGroupsDraft, setAmenityGroupsDraft] = useState<
    AmenityGroupDraft[]
  >(() =>
    property && property.amenityGroups.length > 0
      ? property.amenityGroups.map((g) => ({
          id: g.id,
          title: g.title,
          itemsText: g.items.join('\n'),
        }))
      : DEFAULT_AMENITY_GROUPS
  );
  const [roomsDraft, setRoomsDraft] = useState<RoomDraft[]>(() =>
    property
      ? property.rooms.map((rm) => ({
          id: rm.id,
          name: rm.name,
          roomSizeSqm: String(rm.roomSizeSqm),
          ensuiteSizeSqm: String(rm.ensuiteSizeSqm),
          bedType: rm.bedType,
          occupancy: String(rm.occupancy),
          nightlyRateNaira: String(koboToNairaWhole(rm.nightlyRateKobo)),
          imageUrl: rm.imageUrl,
          description: rm.description ?? '',
        }))
      : [
          {
            id: `room-${Date.now()}-1`,
            name: 'Deluxe Room 1',
            roomSizeSqm: '15',
            ensuiteSizeSqm: '3',
            bedType: '1 Queen-size bed',
            occupancy: '2',
            nightlyRateNaira: '65000',
            imageUrl: '',
            description: '15 sqm en-suite bedroom with 1 Queen-size bed.',
          },
        ]
  );
  const [imageUrl, setImageUrl] = useState(property?.images[0] ?? '');
  const [additionalImages, setAdditionalImages] = useState<string[]>(
    property ? property.images.slice(1).filter(Boolean) : []
  );
  const amenitiesText = property
    ? property.amenities.join('\n')
    : '4 Rooms All En-Suite\n2 Double Beds & 4 Single Beds\nMax 8 Persons\nNo Pets Allowed\nCan Be Rented Per Room or Whole Apartment';

  const [isSaving, setIsSaving] = useState(false);
  const [saveStatus, setSaveStatus] = useState('Saving...');
  const [formError, setFormError] = useState<string | null>(null);

  function handleClose() {
    revokeStagedMediaTokens([
      imageUrl,
      ...additionalImages,
      ...roomsDraft.map((r) => r.imageUrl),
    ]);
    onClose();
  }

  function handleAddRoomDraft() {
    setRoomsDraft((prev) => [
      ...prev,
      {
        id: `room-${Date.now()}-${prev.length + 1}`,
        name: `Room ${prev.length + 1}`,
        roomSizeSqm: '14',
        ensuiteSizeSqm: defaultEnsuiteSizeSqm || '3',
        bedType: '1 Queen-size bed',
        occupancy: '2',
        nightlyRateNaira: '60000',
        imageUrl: imageUrl || '',
        description: '',
      },
    ]);
  }

  function handleUpdateRoomDraft(id: string, patch: Partial<RoomDraft>) {
    setRoomsDraft((prev) =>
      prev.map((rm) => (rm.id === id ? { ...rm, ...patch } : rm))
    );
  }

  function handleRemoveRoomDraft(id: string) {
    setRoomsDraft((prev) => prev.filter((rm) => rm.id !== id));
  }

  function handleAddAmenityGroup() {
    setAmenityGroupsDraft((prev) => [
      ...prev,
      {
        id: `ag-${Date.now()}`,
        title: 'New Amenity Category',
        itemsText: 'Amenity detail 1',
      },
    ]);
  }

  function handleUpdateAmenityGroup(
    id: string,
    patch: Partial<AmenityGroupDraft>
  ) {
    setAmenityGroupsDraft((prev) =>
      prev.map((g) => (g.id === id ? { ...g, ...patch } : g))
    );
  }

  function handleRemoveAmenityGroup(id: string) {
    setAmenityGroupsDraft((prev) => prev.filter((g) => g.id !== id));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    if (!imageUrl.trim()) {
      setFormError(
        'Please upload a primary apartment photo or select one from Browse Library.'
      );
      return;
    }

    setIsSaving(true);
    setSaveStatus('Saving...');

    const parsedAmenityGroups: StayAmenityGroup[] = amenityGroupsDraft
      .map((g) => ({
        id: g.id,
        title: g.title.trim(),
        items: g.itemsText
          .split('\n')
          .map((line) => line.trim())
          .filter(Boolean),
      }))
      .filter((g) => g.title.length > 0 && g.items.length > 0);

    try {
      const { urlMap, uploadedCount } = await commitStagedMediaValues(
        [imageUrl, ...additionalImages, ...roomsDraft.map((r) => r.imageUrl)],
        setSaveStatus
      );
      if (uploadedCount > 0) {
        invalidateAdminMediaLibraryCache();
      }
      setSaveStatus('Saving...');

      const resolvedPrimaryImage = resolveStagedUrl(imageUrl.trim(), urlMap);
      const resolvedAdditionalImages = additionalImages
        .map((url) => resolveStagedUrl(url.trim(), urlMap))
        .filter((url) => url.length > 0);

      const parsedRooms = roomsDraft.map((r) => {
        const roomSqm = Number(r.roomSizeSqm);
        const ensuiteSqm = Number(r.ensuiteSizeSqm);
        const occ = Number(r.occupancy);
        const nightly = Number(r.nightlyRateNaira);
        const resolvedRoomImage =
          resolveStagedUrl(r.imageUrl.trim(), urlMap) || resolvedPrimaryImage;
        return {
          id: r.id,
          name: r.name.trim(),
          roomSizeSqm: Number.isFinite(roomSqm) && roomSqm > 0 ? roomSqm : 14,
          ensuiteSizeSqm:
            Number.isFinite(ensuiteSqm) && ensuiteSqm >= 0 ? ensuiteSqm : 3,
          bedType: r.bedType.trim() || '1 Queen-size bed',
          occupancy: Number.isInteger(occ) && occ >= 1 ? occ : 2,
          nightlyRateNaira:
            Number.isFinite(nightly) && nightly > 0 ? nightly : 60000,
          imageUrl: resolvedRoomImage,
          description: r.description.trim() || undefined,
        };
      });

      const res = await upsertStayPropertyCmsAction({
        id: property?.id,
        title,
        subtitle,
        category,
        estateName,
        district,
        address,
        bedrooms: Number(bedrooms),
        bathrooms: Number(bathrooms),
        maxGuests: Number(maxGuests),
        livingRoomSizeSqm: Number(livingRoomSizeSqm) || 22,
        defaultEnsuiteSizeSqm:
          Number.isFinite(Number(defaultEnsuiteSizeSqm)) &&
          Number(defaultEnsuiteSizeSqm) >= 0
            ? Number(defaultEnsuiteSizeSqm)
            : 3,
        nightlyRateNaira: Number(nightlyRateNaira),
        weeklyRateNaira: Number(weeklyRateNaira),
        monthlyRateNaira: Number(monthlyRateNaira),
        cautionDepositNaira: Number(cautionDepositNaira),
        aboutIntro,
        ourPromise,
        amenityGroups: parsedAmenityGroups,
        rooms: parsedRooms,
        imageUrl: resolvedPrimaryImage,
        additionalImages: resolvedAdditionalImages,
        amenitiesText,
      });

      if (res.error) {
        setFormError(res.error.message);
        return;
      }

      onSaved(res.data, uploadedCount);
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : 'Unable to save apartment right now. Please try again.'
      );
    } finally {
      setIsSaving(false);
      setSaveStatus('Saving...');
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="apartment-editor-title"
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-4"
    >
      <div className="my-8 max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-lg border border-neutral-200 bg-white p-6 shadow-xl">
        <div className="flex items-center justify-between border-b border-neutral-200 pb-3">
          <h2
            id="apartment-editor-title"
            className="text-base font-bold text-neutral-950"
          >
            {property
              ? `Edit Apartment: ${title}`
              : 'Add New Short-Let Apartment'}
          </h2>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close apartment editor"
            className="text-neutral-500 hover:text-neutral-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-6 text-xs">
          {formError ? (
            <div
              role="alert"
              className="rounded border border-red-200 bg-red-50 px-3.5 py-2.5 font-medium text-red-800"
            >
              {formError}
            </div>
          ) : null}

          <div className="space-y-3">
            <h3 className="font-bold uppercase tracking-wider text-neutral-700">
              1. Property Identity, Category &amp; Full Street Address
            </h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label className="block font-semibold text-neutral-700">
                  Apartment Title *
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  required
                  className="mt-1 w-full rounded border border-neutral-300 px-3 py-2"
                />
              </div>

              <div>
                <label className="block font-semibold text-neutral-700">
                  Category *
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="mt-1 w-full rounded border border-neutral-300 bg-white px-3 py-2"
                >
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.name}>
                      {cat.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-3">
                <label className="block font-semibold text-neutral-700">
                  Subtitle / Summary Line *
                </label>
                <input
                  type="text"
                  value={subtitle}
                  onChange={(e) => setSubtitle(e.target.value)}
                  required
                  className="mt-1 w-full rounded border border-neutral-300 px-3 py-2"
                />
              </div>

              <div>
                <label className="block font-semibold text-neutral-700">
                  Estate Name *
                </label>
                <input
                  type="text"
                  value={estateName}
                  onChange={(e) => setEstateName(e.target.value)}
                  required
                  className="mt-1 w-full rounded border border-neutral-300 px-3 py-2"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block font-semibold text-neutral-700">
                  District *
                </label>
                <input
                  type="text"
                  value={district}
                  onChange={(e) => setDistrict(e.target.value)}
                  required
                  className="mt-1 w-full rounded border border-neutral-300 px-3 py-2"
                />
              </div>

              <div className="sm:col-span-3">
                <label className="block font-semibold text-neutral-700">
                  Exact Street Address &amp; Landmark *
                </label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  required
                  placeholder="House 43, 1st Crescent, Off Drive 2, Prince & Princess Estate, Kaura District"
                  className="mt-1 w-full rounded border border-neutral-300 px-3 py-2 font-medium"
                />
              </div>
            </div>
          </div>

          <div className="space-y-3 border-t border-neutral-200 pt-4">
            <h3 className="font-bold uppercase tracking-wider text-neutral-700">
              2. Shared Space Dimensions &amp; Whole-Apartment Rates
            </h3>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
              <div>
                <label className="block font-semibold text-neutral-700">
                  Bedrooms
                </label>
                <input
                  type="number"
                  min="1"
                  value={bedrooms}
                  onChange={(e) => setBedrooms(e.target.value)}
                  required
                  className="mt-1 w-full rounded border border-neutral-300 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-semibold text-neutral-700">
                  Bathrooms
                </label>
                <input
                  type="number"
                  min="1"
                  value={bathrooms}
                  onChange={(e) => setBathrooms(e.target.value)}
                  required
                  className="mt-1 w-full rounded border border-neutral-300 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-semibold text-neutral-700">
                  Max Guests
                </label>
                <input
                  type="number"
                  min="1"
                  value={maxGuests}
                  onChange={(e) => setMaxGuests(e.target.value)}
                  required
                  className="mt-1 w-full rounded border border-neutral-300 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-semibold text-neutral-700">
                  Living Room (sqm) *
                </label>
                <input
                  type="number"
                  min="1"
                  value={livingRoomSizeSqm}
                  onChange={(e) => setLivingRoomSizeSqm(e.target.value)}
                  required
                  className="mt-1 w-full rounded border border-neutral-300 px-3 py-2 font-semibold"
                />
              </div>
              <div>
                <label className="block font-semibold text-neutral-700">
                  Ensuite Size (sqm) *
                </label>
                <input
                  type="number"
                  min="1"
                  value={defaultEnsuiteSizeSqm}
                  onChange={(e) => setDefaultEnsuiteSizeSqm(e.target.value)}
                  required
                  className="mt-1 w-full rounded border border-neutral-300 px-3 py-2 font-semibold"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div>
                <label className="block font-semibold text-neutral-700">
                  Whole Apt Nightly (₦) *
                </label>
                <input
                  type="number"
                  min="1"
                  value={nightlyRateNaira}
                  onChange={(e) => setNightlyRateNaira(e.target.value)}
                  required
                  className="mt-1 w-full rounded border border-neutral-300 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-semibold text-neutral-700">
                  Weekly Rate (₦) *
                </label>
                <input
                  type="number"
                  min="1"
                  value={weeklyRateNaira}
                  onChange={(e) => setWeeklyRateNaira(e.target.value)}
                  required
                  className="mt-1 w-full rounded border border-neutral-300 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-semibold text-neutral-700">
                  Monthly Rate (₦) *
                </label>
                <input
                  type="number"
                  min="1"
                  value={monthlyRateNaira}
                  onChange={(e) => setMonthlyRateNaira(e.target.value)}
                  required
                  className="mt-1 w-full rounded border border-neutral-300 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-semibold text-neutral-700">
                  Caution Deposit (₦)
                </label>
                <input
                  type="number"
                  min="0"
                  value={cautionDepositNaira}
                  onChange={(e) => setCautionDepositNaira(e.target.value)}
                  required
                  className="mt-1 w-full rounded border border-neutral-300 px-3 py-2"
                />
              </div>
            </div>

            <div className="space-y-4">
              <MediaPickerField
                label="Primary Apartment Photo"
                value={imageUrl}
                onChange={setImageUrl}
                onAdditionalPhotosStaged={(extraTokens) =>
                  setAdditionalImages((prev) =>
                    [...prev, ...extraTokens].slice(0, 9)
                  )
                }
                defaultFolder="stays"
                nameHint={title}
                required
              />
              <MultiPhotoGalleryField
                label="Additional Apartment Gallery Photos (Optional)"
                values={additionalImages}
                onChange={setAdditionalImages}
                defaultFolder="stays"
                nameHint={title}
                maxPhotos={10}
              />
            </div>
          </div>

          <div className="space-y-3 border-t border-neutral-200 pt-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-bold uppercase tracking-wider text-neutral-700">
                  3. Individual Room Cards &amp; Dimensions ({roomsDraft.length}
                  )
                </h3>
                <p className="text-[11px] text-neutral-500">
                  Configure each room&apos;s name, size (sqm), ensuite size
                  (sqm), bed type, occupancy, photo, and nightly rate.
                </p>
              </div>
              <button
                type="button"
                onClick={handleAddRoomDraft}
                className="inline-flex items-center gap-1 rounded border border-neutral-300 bg-white px-3 py-1.5 font-semibold text-neutral-800 hover:bg-neutral-50"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Room
              </button>
            </div>

            <div className="space-y-3">
              {roomsDraft.map((rm) => (
                <div
                  key={rm.id}
                  className="space-y-3 rounded border border-neutral-200 bg-neutral-50 p-3.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-neutral-900">
                      {rm.name || 'Unnamed Room'} ({rm.roomSizeSqm} sqm • ₦
                      {rm.nightlyRateNaira}/night)
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRemoveRoomDraft(rm.id)}
                      className="inline-flex items-center gap-1 text-red-600 hover:underline"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Remove Room
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-6">
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-medium text-neutral-600">
                        Room Name *
                      </label>
                      <input
                        type="text"
                        value={rm.name}
                        onChange={(e) =>
                          handleUpdateRoomDraft(rm.id, { name: e.target.value })
                        }
                        required
                        className="mt-1 w-full rounded border border-neutral-300 bg-white px-2.5 py-1.5 font-semibold"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-neutral-600">
                        Room Size (sqm) *
                      </label>
                      <input
                        type="number"
                        min="1"
                        value={rm.roomSizeSqm}
                        onChange={(e) =>
                          handleUpdateRoomDraft(rm.id, {
                            roomSizeSqm: e.target.value,
                          })
                        }
                        required
                        className="mt-1 w-full rounded border border-neutral-300 bg-white px-2.5 py-1.5"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-neutral-600">
                        Ensuite (sqm) *
                      </label>
                      <input
                        type="number"
                        min="0"
                        value={rm.ensuiteSizeSqm}
                        onChange={(e) =>
                          handleUpdateRoomDraft(rm.id, {
                            ensuiteSizeSqm: e.target.value,
                          })
                        }
                        required
                        className="mt-1 w-full rounded border border-neutral-300 bg-white px-2.5 py-1.5"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-neutral-600">
                        Occupancy (Pax) *
                      </label>
                      <input
                        type="number"
                        min="1"
                        value={rm.occupancy}
                        onChange={(e) =>
                          handleUpdateRoomDraft(rm.id, {
                            occupancy: e.target.value,
                          })
                        }
                        required
                        className="mt-1 w-full rounded border border-neutral-300 bg-white px-2.5 py-1.5"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-neutral-600">
                        Nightly Rate (₦) *
                      </label>
                      <input
                        type="number"
                        min="1"
                        value={rm.nightlyRateNaira}
                        onChange={(e) =>
                          handleUpdateRoomDraft(rm.id, {
                            nightlyRateNaira: e.target.value,
                          })
                        }
                        required
                        className="mt-1 w-full rounded border border-neutral-300 bg-white px-2.5 py-1.5 font-semibold"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-medium text-neutral-600">
                        Bed Type *
                      </label>
                      <input
                        type="text"
                        value={rm.bedType}
                        onChange={(e) =>
                          handleUpdateRoomDraft(rm.id, {
                            bedType: e.target.value,
                          })
                        }
                        placeholder="e.g. 1 Queen-size bed or 2 Single beds"
                        required
                        className="mt-1 w-full rounded border border-neutral-300 bg-white px-2.5 py-1.5"
                      />
                    </div>

                    <div className="sm:col-span-4">
                      <MediaPickerField
                        label="Room Photo (Optional — defaults to primary photo)"
                        value={rm.imageUrl}
                        onChange={(nextUrl) =>
                          handleUpdateRoomDraft(rm.id, { imageUrl: nextUrl })
                        }
                        defaultFolder="stays"
                        nameHint={rm.name || title}
                        compact
                      />
                    </div>

                    <div className="sm:col-span-6">
                      <label className="block text-[11px] font-medium text-neutral-600">
                        Room Description (Optional)
                      </label>
                      <input
                        type="text"
                        value={rm.description}
                        onChange={(e) =>
                          handleUpdateRoomDraft(rm.id, {
                            description: e.target.value,
                          })
                        }
                        className="mt-1 w-full rounded border border-neutral-300 bg-white px-2.5 py-1.5"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-3 border-t border-neutral-200 pt-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-bold uppercase tracking-wider text-neutral-700">
                  4. Structured &ldquo;About the Apartment&rdquo; &amp; Amenity
                  Categories
                </h3>
                <p className="text-[11px] text-neutral-500">
                  Edit the intro overview, categorized facilities, and
                  &ldquo;Our Promise&rdquo; statement.
                </p>
              </div>
              <button
                type="button"
                onClick={handleAddAmenityGroup}
                className="inline-flex items-center gap-1 rounded border border-neutral-300 bg-white px-3 py-1.5 font-semibold text-neutral-800 hover:bg-neutral-50"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Amenity Group
              </button>
            </div>

            <div>
              <label className="block font-semibold text-neutral-700">
                About the Apartment — Intro Paragraph
              </label>
              <textarea
                rows={2}
                value={aboutIntro}
                onChange={(e) => setAboutIntro(e.target.value)}
                className="mt-1 w-full rounded border border-neutral-300 p-2.5"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {amenityGroupsDraft.map((group) => (
                <div
                  key={group.id}
                  className="space-y-2 rounded border border-neutral-200 bg-neutral-50 p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <input
                      type="text"
                      value={group.title}
                      onChange={(e) =>
                        handleUpdateAmenityGroup(group.id, {
                          title: e.target.value,
                        })
                      }
                      placeholder="Group Title (e.g. Comfort & Living)"
                      className="w-full rounded border border-neutral-300 bg-white px-2.5 py-1 font-semibold"
                    />
                    <button
                      type="button"
                      onClick={() => handleRemoveAmenityGroup(group.id)}
                      aria-label={`Remove ${group.title}`}
                      className="text-red-600 hover:text-red-800"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <textarea
                    rows={3}
                    value={group.itemsText}
                    onChange={(e) =>
                      handleUpdateAmenityGroup(group.id, {
                        itemsText: e.target.value,
                      })
                    }
                    placeholder="One amenity item per line..."
                    className="w-full rounded border border-neutral-300 bg-white p-2 text-[11px]"
                  />
                </div>
              ))}
            </div>

            <div>
              <label className="block font-semibold text-neutral-700">
                Our Promise Statement
              </label>
              <textarea
                rows={2}
                value={ourPromise}
                onChange={(e) => setOurPromise(e.target.value)}
                className="mt-1 w-full rounded border border-neutral-300 p-2.5"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 border-t border-neutral-200 pt-4">
            <button
              type="button"
              onClick={handleClose}
              className="rounded border border-neutral-300 px-4 py-2 font-medium text-neutral-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="inline-flex items-center gap-1 rounded bg-neutral-950 px-5 py-2 font-semibold text-white hover:bg-neutral-800 disabled:opacity-50"
            >
              <Check className="h-3.5 w-3.5" />
              {isSaving ? saveStatus : 'Save Apartment & Rooms'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
