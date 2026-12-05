'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Crop,
  FolderOpen,
  Image as ImageIcon,
  Link2,
  Loader2,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  optimizeImageFileToWebp,
  validateRawImageFile,
  type ClientMediaVertical,
  type CropRect,
} from '@/lib/client-image-optimizer';
import {
  getDisplaySrcForFieldValue,
  getSessionUploadedLibraryAssets,
  getStagedMediaEntry,
  isStagedMediaToken,
  removeSessionUploadedLibraryAsset,
  removeStagedMediaEntry,
  stageOptimizedImage,
} from '@/lib/staged-media';
import { ImageCropModal } from '@/components/admin/ImageCropModal';

export interface AdminMediaAsset {
  url: string;
  filename: string;
  folder: string;
  subPath: string;
  sizeBytes: number;
  extension: string;
  inUse?: boolean;
  usedBy?: string[];
  canDelete?: boolean;
}

interface MediaLibraryPayload {
  assets: AdminMediaAsset[];
  hasS3Config: boolean;
  hasGithubMediaConfig?: boolean;
  uploadProvider?: 's3' | 'github' | 'none';
  folders: string[];
}

const FOLDER_LABELS: Record<string, string> = {
  all: 'All Photos',
  connectivity: 'MTN Devices',
  products: 'Products',
  stays: 'Apartments',
  fleet: 'Car Hire Fleet',
  pages: 'Page Banners',
  brand: 'Brand',
};

let cachedMediaPromise: Promise<MediaLibraryPayload> | null = null;

export function invalidateAdminMediaLibraryCache(): void {
  cachedMediaPromise = null;
}

async function fetchAdminMediaLibrary(
  forceRefresh = false
): Promise<MediaLibraryPayload> {
  if (!forceRefresh && cachedMediaPromise) {
    return cachedMediaPromise;
  }

  cachedMediaPromise = fetch('/api/admin/media', {
    method: 'GET',
    cache: 'no-store',
  })
    .then(async (res) => {
      if (!res.ok) {
        throw new Error(`Unable to load photo library (${res.status})`);
      }
      return (await res.json()) as MediaLibraryPayload;
    })
    .catch((err) => {
      cachedMediaPromise = null;
      throw err;
    });

  return cachedMediaPromise;
}

function mergeWithSessionAssets(assets: AdminMediaAsset[]): AdminMediaAsset[] {
  const seen = new Set(assets.map((a) => a.url));
  const extras: AdminMediaAsset[] = getSessionUploadedLibraryAssets()
    .filter((a) => !seen.has(a.url))
    .map((a) => ({
      ...a,
      inUse: true,
      usedBy: ['Uploaded this session'],
      canDelete: false,
    }));
  return [...extras, ...assets];
}

function resolveVerticalFromFolder(
  folder: MediaPickerFieldProps['defaultFolder']
): ClientMediaVertical {
  if (
    folder === 'connectivity' ||
    folder === 'products' ||
    folder === 'stays' ||
    folder === 'fleet' ||
    folder === 'pages'
  ) {
    return folder;
  }
  return 'pages';
}

function formatFileSizeKb(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  return kb >= 100 ? `${Math.round(kb)} KB` : `${kb.toFixed(1)} KB`;
}

function getReadableLabelForUrl(url: string): string {
  const staged = getStagedMediaEntry(url);
  if (staged) return staged.fileName;
  const trimmed = url.trim();
  if (!trimmed) return '';
  const parts = trimmed.split('/');
  const tail = parts[parts.length - 1] ?? trimmed;
  return tail.split('?')[0] || trimmed;
}

interface ExistingLibraryModalProps {
  isOpen: boolean;
  title: string;
  initialFolder: string;
  selectedUrls: readonly string[];
  onSelect: (url: string) => void;
  onClose: () => void;
}

function ExistingLibraryModal({
  isOpen,
  title,
  initialFolder,
  selectedUrls,
  onSelect,
  onClose,
}: ExistingLibraryModalProps) {
  const [assets, setAssets] = useState<AdminMediaAsset[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [activeFolder, setActiveFolder] = useState<string>(initialFolder);
  const [searchQuery, setSearchQuery] = useState('');
  const [assetToDelete, setAssetToDelete] = useState<AdminMediaAsset | null>(
    null
  );
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteFeedback, setDeleteFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  async function loadMedia(forceRefresh = true) {
    setIsLoading(true);
    setLoadError(null);
    try {
      const payload = await fetchAdminMediaLibrary(forceRefresh);
      setAssets(mergeWithSessionAssets(payload.assets));
    } catch {
      setLoadError(
        'Could not load existing photos. Please refresh and try again.'
      );
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    if (isOpen) {
      setActiveFolder(initialFolder);
      setDeleteFeedback(null);
      setAssetToDelete(null);
      void loadMedia(true);
    }
  }, [isOpen, initialFolder]);

  async function handleConfirmDeleteAsset() {
    if (!assetToDelete) return;
    setIsDeleting(true);
    setDeleteFeedback(null);

    try {
      const res = await fetch('/api/admin/media/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: assetToDelete.url }),
      });

      const payload = (await res.json().catch(() => ({}))) as {
        deletedPath?: string;
        error?: string;
        usedBy?: string[];
      };

      if (!res.ok) {
        const usageDetail =
          Array.isArray(payload.usedBy) && payload.usedBy.length > 0
            ? ` Unlink from ${payload.usedBy.join(', ')} first.`
            : '';
        setDeleteFeedback({
          type: 'error',
          message: `${payload.error || 'Could not delete image.'}${usageDetail}`,
        });
        setAssetToDelete(null);
        if (res.status === 409) {
          void loadMedia(true);
        }
        return;
      }

      const removedUrl = assetToDelete.url;
      removeSessionUploadedLibraryAsset(removedUrl);
      setAssets((prev) => prev.filter((a) => a.url !== removedUrl));
      invalidateAdminMediaLibraryCache();
      setAssetToDelete(null);
      setDeleteFeedback({
        type: 'success',
        message: `Permanently deleted "${assetToDelete.filename}" from the library. Site refresh completes in ~45s.`,
      });
    } catch {
      setDeleteFeedback({
        type: 'error',
        message: 'Unable to delete file right now. Please try again.',
      });
      setAssetToDelete(null);
    } finally {
      setIsDeleting(false);
    }
  }

  const folderTabs = useMemo(() => {
    const base = [
      'all',
      'connectivity',
      'products',
      'stays',
      'fleet',
      'pages',
      'brand',
    ];
    const extras = Array.from(new Set(assets.map((a) => a.folder))).filter(
      (f) => !base.includes(f)
    );
    return [...base, ...extras];
  }, [assets]);

  const filteredAssets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return assets.filter((asset) => {
      const matchesFolder =
        activeFolder === 'all' || asset.folder === activeFolder;
      const matchesSearch =
        !q ||
        asset.filename.toLowerCase().includes(q) ||
        asset.subPath.toLowerCase().includes(q) ||
        (asset.usedBy ?? []).some((label) => label.toLowerCase().includes(q));
      return matchesFolder && matchesSearch;
    });
  }, [assets, activeFolder, searchQuery]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Select photo for ${title}`}
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4"
    >
      <div className="relative flex max-h-[86vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-neutral-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-neutral-200 px-5 py-3.5">
          <div>
            <h3 className="text-sm font-bold text-neutral-950">
              Media Library
            </h3>
            <p className="text-[11px] text-neutral-500">
              Click any photo to reuse it. Unused files can be permanently
              deleted here.
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => void loadMedia(true)}
              disabled={isLoading}
              title="Refresh photo library"
              className="inline-flex items-center gap-1 rounded border border-neutral-300 bg-white px-2.5 py-1.5 text-[11px] font-medium text-neutral-700 hover:bg-neutral-50 disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3 w-3 ${isLoading ? 'animate-spin' : ''}`}
              />
              Refresh
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close photo library"
              className="rounded p-1.5 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-200 bg-neutral-50 px-5 py-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {folderTabs.map((folderKey) => {
              const count =
                folderKey === 'all'
                  ? assets.length
                  : assets.filter((a) => a.folder === folderKey).length;
              const isActive = activeFolder === folderKey;
              return (
                <button
                  key={folderKey}
                  type="button"
                  onClick={() => setActiveFolder(folderKey)}
                  className={`rounded-full px-3 py-1 text-[11px] font-semibold transition ${
                    isActive
                      ? 'bg-neutral-950 text-white'
                      : 'border border-neutral-300 bg-white text-neutral-700 hover:bg-neutral-100'
                  }`}
                >
                  {FOLDER_LABELS[folderKey] ?? folderKey} ({count})
                </button>
              );
            })}
          </div>

          <div className="relative w-full sm:w-56">
            <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-neutral-400" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search filename or listing..."
              className="w-full rounded-md border border-neutral-300 bg-white py-1.5 pl-8 pr-2.5 text-xs text-neutral-900"
            />
          </div>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto p-5">
          {deleteFeedback ? (
            <div
              role="status"
              className={`flex items-center justify-between rounded-md border px-3.5 py-2.5 text-xs font-medium ${
                deleteFeedback.type === 'success'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : 'border-red-200 bg-red-50 text-red-800'
              }`}
            >
              <span>{deleteFeedback.message}</span>
              <button
                type="button"
                onClick={() => setDeleteFeedback(null)}
                aria-label="Dismiss notice"
                className="ml-2 text-current opacity-60 hover:opacity-100"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : null}

          {loadError ? (
            <div className="rounded-md border border-red-200 bg-red-50 p-4 text-xs text-red-700">
              {loadError}
            </div>
          ) : isLoading && assets.length === 0 ? (
            <p className="py-12 text-center text-xs text-neutral-500">
              Loading Media Library...
            </p>
          ) : filteredAssets.length === 0 ? (
            <div className="space-y-2 rounded-lg border border-dashed border-neutral-300 bg-neutral-50 p-8 text-center">
              <ImageIcon className="mx-auto h-7 w-7 text-neutral-400" />
              <p className="text-xs font-semibold text-neutral-800">
                No saved photos in this section yet.
              </p>
              <p className="text-[11px] text-neutral-500">
                Close this window and use <strong>Upload Photo(s)</strong> to
                add photos directly from your device.
              </p>
              {activeFolder !== 'all' ? (
                <button
                  type="button"
                  onClick={() => setActiveFolder('all')}
                  className="mt-1 rounded border border-neutral-300 bg-white px-3 py-1 text-[11px] font-semibold text-neutral-800 hover:bg-neutral-100"
                >
                  Show All Photos ({assets.length})
                </button>
              ) : null}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
              {filteredAssets.map((asset) => {
                const isSelected = selectedUrls.includes(asset.url);
                const usedBy = asset.usedBy ?? [];
                const inUse = Boolean(asset.inUse) || usedBy.length > 0;
                const canDelete = Boolean(asset.canDelete) && !inUse;
                const usedBySummary = usedBy.join(', ');

                return (
                  <div
                    key={asset.url}
                    className={`group flex flex-col justify-between overflow-hidden rounded-lg border bg-white text-left transition ${
                      isSelected
                        ? 'border-neutral-950 ring-2 ring-neutral-950/20'
                        : 'border-neutral-200 hover:border-neutral-400'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onSelect(asset.url);
                        onClose();
                      }}
                      className="flex flex-1 flex-col text-left"
                    >
                      <div className="relative aspect-[4/3] w-full overflow-hidden bg-neutral-100">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={asset.url}
                          alt={asset.filename}
                          loading="lazy"
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                        <span
                          title={
                            inUse
                              ? `Used in: ${usedBySummary}`
                              : 'Not linked to any listing'
                          }
                          className={`absolute left-1.5 top-1.5 rounded-full px-2 py-0.5 text-[10px] font-bold shadow-xs ${
                            inUse
                              ? 'bg-emerald-600/95 text-white'
                              : 'bg-white/95 text-neutral-700'
                          }`}
                        >
                          {inUse ? 'In use' : 'Unused'}
                        </span>
                        {isSelected ? (
                          <span className="absolute right-1.5 top-1.5 inline-flex h-5 w-5 items-center justify-center rounded-full bg-neutral-950 text-white">
                            <Check className="h-3 w-3" />
                          </span>
                        ) : null}
                      </div>

                      <div className="space-y-1 p-2">
                        <p
                          title={asset.subPath}
                          className="truncate text-[11px] font-semibold text-neutral-900"
                        >
                          {asset.filename}
                        </p>
                        <div className="flex items-center justify-between text-[10px] text-neutral-500">
                          <span className="truncate">
                            {FOLDER_LABELS[asset.folder] ?? asset.folder}
                          </span>
                          <span className="shrink-0 tabular-nums">
                            {formatFileSizeKb(asset.sizeBytes)}
                          </span>
                        </div>
                        {inUse ? (
                          <p
                            title={usedBySummary}
                            className="line-clamp-1 text-[10px] text-emerald-700"
                          >
                            {usedBySummary}
                          </p>
                        ) : (
                          <p className="text-[10px] text-neutral-400">
                            Not used on any listing
                          </p>
                        )}
                      </div>
                    </button>

                    {/* Manual permanent delete footer (strictly disabled while In use) */}
                    <div className="flex items-center justify-between border-t border-neutral-100 bg-neutral-50/70 px-2 py-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          onSelect(asset.url);
                          onClose();
                        }}
                        className="text-[10px] font-semibold text-neutral-800 hover:underline"
                      >
                        Use Photo
                      </button>

                      {inUse ? (
                        <button
                          type="button"
                          disabled
                          title={`Unlink from ${usedBySummary} before deleting`}
                          aria-label={`Cannot delete ${asset.filename}: in use by ${usedBySummary}`}
                          className="inline-flex cursor-not-allowed items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium text-neutral-400"
                        >
                          <Trash2 className="h-3 w-3" />
                          <span>In use</span>
                        </button>
                      ) : canDelete ? (
                        <button
                          type="button"
                          onClick={() => setAssetToDelete(asset)}
                          title="Delete unused image from library"
                          aria-label={`Delete ${asset.filename} from library`}
                          className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold text-red-600 transition hover:bg-red-50"
                        >
                          <Trash2 className="h-3 w-3" />
                          <span>Delete</span>
                        </button>
                      ) : (
                        <span
                          title="Protected system or preset asset"
                          className="text-[10px] text-neutral-400"
                        >
                          Protected
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Explicit Permanent Delete Confirmation Overlay */}
        {assetToDelete ? (
          <div
            role="alertdialog"
            aria-modal="true"
            aria-label="Confirm permanent image deletion"
            className="absolute inset-0 z-20 flex items-center justify-center bg-black/55 p-4"
          >
            <div className="w-full max-w-md space-y-4 rounded-xl border border-neutral-200 bg-white p-5 shadow-2xl">
              <div className="flex items-start gap-3">
                <div className="h-14 w-14 shrink-0 overflow-hidden rounded-md border border-neutral-200 bg-neutral-100">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={assetToDelete.url}
                    alt={assetToDelete.filename}
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="min-w-0 space-y-1">
                  <h4 className="text-sm font-bold text-neutral-950">
                    Delete from Library?
                  </h4>
                  <p className="truncate text-[11px] font-medium text-neutral-600">
                    {assetToDelete.filename}
                  </p>
                  <p className="text-xs text-neutral-700">
                    Permanently delete this unused image from the library? This
                    triggers a ~45s site refresh.
                  </p>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={() => setAssetToDelete(null)}
                  className="rounded-md border border-neutral-300 px-3.5 py-1.5 text-xs font-medium text-neutral-700 hover:bg-neutral-50 disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={() => void handleConfirmDeleteAsset()}
                  className="inline-flex items-center gap-1.5 rounded-md bg-red-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                >
                  {isDeleting ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="h-3.5 w-3.5" />
                  )}
                  <span>
                    {isDeleting ? 'Deleting...' : 'Delete Permanently'}
                  </span>
                </button>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}

interface CropQueueState {
  files: File[];
  index: number;
  stagedTokens: string[];
  mode: 'upload' | 'recrop';
  recropToken?: string;
}

export interface MediaPickerFieldProps {
  label: string;
  value: string;
  onChange: (nextUrl: string) => void;
  /** Optional handler invoked when staff drops/selects more than 1 photo at once. */
  onAdditionalPhotosStaged?: (extraTokens: string[]) => void;
  defaultFolder?:
    | 'all'
    | 'connectivity'
    | 'products'
    | 'stays'
    | 'fleet'
    | 'pages'
    | 'brand';
  /** Optional item name/title used to generate clean readable photo filenames. */
  nameHint?: string;
  required?: boolean;
  placeholder?: string;
  compact?: boolean;
  showPreview?: boolean;
}

export function MediaPickerField({
  label,
  value,
  onChange,
  onAdditionalPhotosStaged,
  defaultFolder = 'all',
  nameHint,
  required = false,
  placeholder,
  compact = false,
  showPreview = true,
}: MediaPickerFieldProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isLibraryOpen, setIsLibraryOpen] = useState(false);
  const [showLinkInput, setShowLinkInput] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [isOptimizing, setIsOptimizing] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [cropQueue, setCropQueue] = useState<CropQueueState | null>(null);

  const vertical = resolveVerticalFromFolder(defaultFolder);
  const stagedEntry = getStagedMediaEntry(value);
  const isStaged = Boolean(stagedEntry);
  const displaySrc = getDisplaySrcForFieldValue(value);
  const supportsMultiple = typeof onAdditionalPhotosStaged === 'function';

  function enqueueFilesForCrop(fileList: FileList | File[]) {
    const incoming = Array.from(fileList);
    if (incoming.length === 0) return;

    setUploadError(null);
    const selected = supportsMultiple ? incoming.slice(0, 10) : [incoming[0]!];

    for (const file of selected) {
      const err = validateRawImageFile(file);
      if (err) {
        setUploadError(err);
        if (fileInputRef.current) fileInputRef.current.value = '';
        return;
      }
    }

    setCropQueue({
      files: selected,
      index: 0,
      stagedTokens: [],
      mode: 'upload',
    });

    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }

  function applyCompletedTokens(tokens: string[], mode: 'upload' | 'recrop') {
    const firstToken = tokens[0];
    if (firstToken) {
      if (isStagedMediaToken(value)) {
        removeStagedMediaEntry(value);
      }
      onChange(firstToken);
    }

    if (mode === 'upload' && supportsMultiple && tokens.length > 1) {
      onAdditionalPhotosStaged(tokens.slice(1));
    }
  }

  async function processSingleQueuedFile(cropRect?: CropRect) {
    if (!cropQueue) return;
    const activeFile = cropQueue.files[cropQueue.index];
    if (!activeFile) {
      setCropQueue(null);
      return;
    }

    setIsOptimizing(true);
    setUploadError(null);

    try {
      const optimized = await optimizeImageFileToWebp(activeFile, {
        vertical,
        nameHint: nameHint?.trim() || undefined,
        cropRect,
      });
      const entry = stageOptimizedImage(vertical, optimized, {
        originalFile: activeFile,
        nameHint: nameHint?.trim() || undefined,
      });

      const nextTokens = [...cropQueue.stagedTokens, entry.token];
      const nextIndex = cropQueue.index + 1;

      if (nextIndex >= cropQueue.files.length) {
        applyCompletedTokens(nextTokens, cropQueue.mode);
        setCropQueue(null);
      } else {
        setCropQueue({
          ...cropQueue,
          index: nextIndex,
          stagedTokens: nextTokens,
        });
      }
    } catch (err) {
      setUploadError(
        err instanceof Error
          ? err.message
          : 'Could not optimize that photo. Please try a JPG, PNG, or WebP file.'
      );
      for (const tok of cropQueue.stagedTokens) {
        removeStagedMediaEntry(tok);
      }
      setCropQueue(null);
    } finally {
      setIsOptimizing(false);
    }
  }

  async function processRemainingWithoutCrop() {
    if (!cropQueue) return;
    setIsOptimizing(true);
    setUploadError(null);

    const nextTokens = [...cropQueue.stagedTokens];
    try {
      for (let i = cropQueue.index; i < cropQueue.files.length; i += 1) {
        const f = cropQueue.files[i];
        if (!f) continue;
        const optimized = await optimizeImageFileToWebp(f, {
          vertical,
          nameHint: nameHint?.trim() || undefined,
        });
        const entry = stageOptimizedImage(vertical, optimized, {
          originalFile: f,
          nameHint: nameHint?.trim() || undefined,
        });
        nextTokens.push(entry.token);
      }
      applyCompletedTokens(nextTokens, cropQueue.mode);
      setCropQueue(null);
    } catch (err) {
      setUploadError(
        err instanceof Error
          ? err.message
          : 'Could not optimize one of the photos.'
      );
      for (const tok of nextTokens) {
        removeStagedMediaEntry(tok);
      }
      setCropQueue(null);
    } finally {
      setIsOptimizing(false);
    }
  }

  function handleCancelCropQueue() {
    if (cropQueue) {
      for (const tok of cropQueue.stagedTokens) {
        removeStagedMediaEntry(tok);
      }
    }
    setCropQueue(null);
  }

  function handleRecropStaged() {
    if (!stagedEntry?.originalFile) return;
    setUploadError(null);
    setCropQueue({
      files: [stagedEntry.originalFile],
      index: 0,
      stagedTokens: [],
      mode: 'recrop',
      recropToken: stagedEntry.token,
    });
  }

  function handleClear() {
    if (isStagedMediaToken(value)) {
      removeStagedMediaEntry(value);
    }
    setUploadError(null);
    onChange('');
  }

  const activeCropFile = cropQueue ? cropQueue.files[cropQueue.index] : null;

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label
          className={
            compact
              ? 'block text-[11px] font-semibold text-neutral-700'
              : 'block text-xs font-semibold text-neutral-800'
          }
        >
          {label}
          {required ? ' *' : ''}
        </label>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={isOptimizing}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1 rounded-md bg-neutral-950 px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-neutral-800 disabled:opacity-50"
          >
            {isOptimizing ? (
              <Loader2 className="h-3 w-3 animate-spin" />
            ) : (
              <Upload className="h-3 w-3" />
            )}
            <span>
              {isOptimizing
                ? 'Optimizing...'
                : supportsMultiple
                  ? 'Upload Photo(s)'
                  : 'Upload Photo'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setIsLibraryOpen(true)}
            className="inline-flex items-center gap-1 rounded-md border border-neutral-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-neutral-800 transition hover:bg-neutral-50"
          >
            <FolderOpen className="h-3 w-3 text-[#006A6A]" />
            <span>Browse Library</span>
          </button>

          <button
            type="button"
            onClick={() => setShowLinkInput((prev) => !prev)}
            title="Paste an external photo link"
            className="inline-flex items-center gap-1 rounded-md border border-neutral-200 bg-neutral-50 px-2 py-1 text-[11px] font-medium text-neutral-600 transition hover:bg-neutral-100 hover:text-neutral-900"
          >
            <Link2 className="h-3 w-3" />
            <span>{showLinkInput ? 'Hide Link' : 'Paste Link'}</span>
          </button>
        </div>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
        multiple={supportsMultiple}
        onChange={(e) => {
          if (e.target.files) {
            enqueueFilesForCrop(e.target.files);
          }
        }}
        className="hidden"
      />

      {/* Drag & drop area + live thumbnail preview */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
            enqueueFilesForCrop(e.dataTransfer.files);
          }
        }}
        className={`rounded-lg border border-dashed transition ${
          isDragging
            ? 'border-[#006A6A] bg-[#F0FDFA]'
            : 'border-neutral-300 bg-neutral-50/70'
        } ${compact ? 'p-2.5' : 'p-3'}`}
      >
        {displaySrc ? (
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              {showPreview ? (
                <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-md border border-neutral-200 bg-white">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={displaySrc}
                    alt={label}
                    className="h-full w-full object-cover"
                  />
                </div>
              ) : null}

              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  {isStaged ? (
                    <span className="inline-flex items-center rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                      Pending Save
                    </span>
                  ) : (
                    <span className="inline-flex items-center rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                      Saved
                    </span>
                  )}
                  {stagedEntry ? (
                    <span className="text-[10px] font-medium text-neutral-500 tabular-nums">
                      {stagedEntry.sizeKb} KB • {stagedEntry.width}×
                      {stagedEntry.height}
                    </span>
                  ) : null}
                </div>
                <p
                  title={getReadableLabelForUrl(value)}
                  className="truncate text-[11px] font-medium text-neutral-800"
                >
                  {getReadableLabelForUrl(value)}
                </p>
                <p className="text-[10px] text-neutral-500">
                  {isStaged
                    ? 'Ready — click Save to publish this photo.'
                    : 'Drop a new photo to replace, or click × to unlink (keeps file in Media Library).'}
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              {isStaged && stagedEntry?.originalFile ? (
                <button
                  type="button"
                  onClick={handleRecropStaged}
                  aria-label={`Re-crop ${label}`}
                  title="Crop or re-frame before saving"
                  className="inline-flex h-7 items-center gap-1 rounded-full border border-neutral-300 bg-white px-2.5 text-[11px] font-semibold text-neutral-700 transition hover:bg-neutral-100"
                >
                  <Crop className="h-3 w-3 text-[#006A6A]" />
                  <span>Crop</span>
                </button>
              ) : null}

              <button
                type="button"
                onClick={handleClear}
                aria-label={`Remove ${label}`}
                title={
                  isStaged
                    ? 'Remove staged photo'
                    : 'Remove from this item (keeps file in Media Library)'
                }
                className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-neutral-200 bg-white text-neutral-500 transition hover:border-red-200 hover:bg-red-50 hover:text-red-600"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            disabled={isOptimizing}
            onClick={() => fileInputRef.current?.click()}
            className="flex w-full items-center justify-center gap-2 py-2 text-center text-xs text-neutral-600 hover:text-neutral-900 disabled:opacity-50"
          >
            {isOptimizing ? (
              <Loader2 className="h-4 w-4 animate-spin text-[#006A6A]" />
            ) : (
              <Upload className="h-4 w-4 text-[#006A6A]" />
            )}
            <span>
              {isOptimizing
                ? 'Optimizing photo...'
                : supportsMultiple
                  ? 'Drag & drop photo(s) here, or click to crop & upload (JPG, PNG, WebP)'
                  : 'Drag & drop a photo here, or click to crop & upload (JPG, PNG, WebP)'}
            </span>
          </button>
        )}
      </div>

      {showLinkInput ? (
        <input
          type="text"
          value={isStaged ? '' : value}
          onChange={(e) => {
            if (isStagedMediaToken(value)) {
              removeStagedMediaEntry(value);
            }
            onChange(e.target.value);
          }}
          placeholder={
            placeholder ?? 'https://example.com/photo.jpg or /images/...'
          }
          className="w-full rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-xs text-neutral-900"
        />
      ) : null}

      {uploadError ? (
        <p role="alert" className="text-[11px] font-medium text-red-600">
          {uploadError}
        </p>
      ) : null}

      {activeCropFile && cropQueue ? (
        <ImageCropModal
          file={activeCropFile}
          vertical={vertical}
          currentIndex={cropQueue.index}
          totalCount={cropQueue.files.length}
          isProcessing={isOptimizing}
          onCropConfirm={(rect) => void processSingleQueuedFile(rect)}
          onUseFullImage={() => void processSingleQueuedFile(undefined)}
          onSkipRemaining={
            cropQueue.files.length > 1
              ? () => void processRemainingWithoutCrop()
              : undefined
          }
          onCancel={handleCancelCropQueue}
        />
      ) : null}

      <ExistingLibraryModal
        isOpen={isLibraryOpen}
        title={label}
        initialFolder={defaultFolder}
        selectedUrls={value ? [value] : []}
        onSelect={(url) => {
          if (isStagedMediaToken(value)) {
            removeStagedMediaEntry(value);
          }
          setUploadError(null);
          onChange(url);
        }}
        onClose={() => setIsLibraryOpen(false)}
      />
    </div>
  );
}

export interface MultiPhotoGalleryFieldProps {
  label: string;
  values: string[];
  onChange: (nextUrls: string[]) => void;
  defaultFolder: ClientMediaVertical;
  nameHint?: string;
  maxPhotos?: number;
}

interface GalleryCropState {
  files: File[];
  index: number;
  stagedTokens: string[];
  recropIndex?: number;
}

export function MultiPhotoGalleryField({
  label,
  values,
  onChange,
  defaultFolder,
  nameHint,
  maxPhotos = 10,
}: MultiPhotoGalleryFieldProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isLibraryOpen, setIsLibraryOpen] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [isOptimizing, setIsOptimizing] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [cropState, setCropState] = useState<GalleryCropState | null>(null);

  function enqueueGalleryFiles(fileList: FileList | File[]) {
    const incoming = Array.from(fileList);
    if (incoming.length === 0) return;

    const remainingSlots = Math.max(0, maxPhotos - values.length);
    if (remainingSlots === 0) {
      setUploadError(`Maximum of ${maxPhotos} gallery photos reached.`);
      return;
    }

    setUploadError(null);
    const batch = incoming.slice(0, remainingSlots);
    for (const file of batch) {
      const err = validateRawImageFile(file);
      if (err) {
        setUploadError(err);
        if (fileInputRef.current) fileInputRef.current.value = '';
        return;
      }
    }

    setCropState({
      files: batch,
      index: 0,
      stagedTokens: [],
    });

    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }

  async function processGalleryFile(cropRect?: CropRect) {
    if (!cropState) return;
    const activeFile = cropState.files[cropState.index];
    if (!activeFile) {
      setCropState(null);
      return;
    }

    setIsOptimizing(true);
    setUploadError(null);
    try {
      const optimized = await optimizeImageFileToWebp(activeFile, {
        vertical: defaultFolder,
        nameHint: nameHint?.trim() || undefined,
        cropRect,
      });
      const entry = stageOptimizedImage(defaultFolder, optimized, {
        originalFile: activeFile,
        nameHint: nameHint?.trim() || undefined,
      });

      if (typeof cropState.recropIndex === 'number') {
        const oldToken = values[cropState.recropIndex];
        if (oldToken && isStagedMediaToken(oldToken)) {
          removeStagedMediaEntry(oldToken);
        }
        onChange(
          values.map((v, i) => (i === cropState.recropIndex ? entry.token : v))
        );
        setCropState(null);
        return;
      }

      const nextTokens = [...cropState.stagedTokens, entry.token];
      const nextIndex = cropState.index + 1;
      if (nextIndex >= cropState.files.length) {
        onChange([...values, ...nextTokens]);
        setCropState(null);
      } else {
        setCropState({
          ...cropState,
          index: nextIndex,
          stagedTokens: nextTokens,
        });
      }
    } catch (err) {
      setUploadError(
        err instanceof Error
          ? err.message
          : 'Could not optimize one of the selected photos.'
      );
      for (const tok of cropState.stagedTokens) {
        removeStagedMediaEntry(tok);
      }
      setCropState(null);
    } finally {
      setIsOptimizing(false);
    }
  }

  async function processRemainingGalleryWithoutCrop() {
    if (!cropState) return;
    setIsOptimizing(true);
    setUploadError(null);
    const nextTokens = [...cropState.stagedTokens];
    try {
      for (let i = cropState.index; i < cropState.files.length; i += 1) {
        const f = cropState.files[i];
        if (!f) continue;
        const optimized = await optimizeImageFileToWebp(f, {
          vertical: defaultFolder,
          nameHint: nameHint?.trim() || undefined,
        });
        const entry = stageOptimizedImage(defaultFolder, optimized, {
          originalFile: f,
          nameHint: nameHint?.trim() || undefined,
        });
        nextTokens.push(entry.token);
      }
      onChange([...values, ...nextTokens]);
      setCropState(null);
    } catch (err) {
      setUploadError(
        err instanceof Error
          ? err.message
          : 'Could not optimize one of the selected photos.'
      );
      for (const tok of nextTokens) {
        removeStagedMediaEntry(tok);
      }
      setCropState(null);
    } finally {
      setIsOptimizing(false);
    }
  }

  function handleRemoveAt(index: number) {
    const target = values[index];
    if (target && isStagedMediaToken(target)) {
      removeStagedMediaEntry(target);
    }
    onChange(values.filter((_, i) => i !== index));
  }

  function handleRecropAt(index: number) {
    const target = values[index];
    const staged = getStagedMediaEntry(target);
    if (!staged?.originalFile) return;
    setCropState({
      files: [staged.originalFile],
      index: 0,
      stagedTokens: [],
      recropIndex: index,
    });
  }

  const activeFile = cropState ? cropState.files[cropState.index] : null;

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="block text-xs font-semibold text-neutral-800">
          {label} ({values.length})
        </label>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={isOptimizing || values.length >= maxPhotos}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1 rounded-md bg-neutral-950 px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-neutral-800 disabled:opacity-50"
          >
            {isOptimizing ? (
              <Loader2 className="h-3 w-3 animate-spin" />
            ) : (
              <Upload className="h-3 w-3" />
            )}
            <span>{isOptimizing ? 'Optimizing...' : 'Upload Photo(s)'}</span>
          </button>
          <button
            type="button"
            disabled={values.length >= maxPhotos}
            onClick={() => setIsLibraryOpen(true)}
            className="inline-flex items-center gap-1 rounded-md border border-neutral-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-neutral-800 transition hover:bg-neutral-50 disabled:opacity-50"
          >
            <FolderOpen className="h-3 w-3 text-[#006A6A]" />
            <span>Browse Library</span>
          </button>
        </div>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
        multiple
        onChange={(e) => {
          if (e.target.files) {
            enqueueGalleryFiles(e.target.files);
          }
        }}
        className="hidden"
      />

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
            enqueueGalleryFiles(e.dataTransfer.files);
          }
        }}
        className={`rounded-lg border border-dashed p-3 transition ${
          isDragging
            ? 'border-[#006A6A] bg-[#F0FDFA]'
            : 'border-neutral-300 bg-neutral-50/70'
        }`}
      >
        {values.length > 0 ? (
          <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-5">
            {values.map((itemUrl, idx) => {
              const staged = getStagedMediaEntry(itemUrl);
              const src = getDisplaySrcForFieldValue(itemUrl);
              return (
                <div
                  key={`${itemUrl}-${idx}`}
                  className="group relative overflow-hidden rounded-md border border-neutral-200 bg-white"
                >
                  <div className="aspect-square w-full overflow-hidden bg-neutral-100">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={src}
                      alt={`Gallery photo ${idx + 1}`}
                      className="h-full w-full object-cover"
                    />
                  </div>
                  {staged ? (
                    <span className="absolute bottom-1 left-1 rounded bg-amber-100/95 px-1.5 py-0.5 text-[9px] font-bold text-amber-900 shadow-xs">
                      Pending Save
                    </span>
                  ) : null}

                  {staged?.originalFile ? (
                    <button
                      type="button"
                      onClick={() => handleRecropAt(idx)}
                      title="Crop or re-frame before saving"
                      aria-label={`Re-crop gallery photo ${idx + 1}`}
                      className="absolute left-1 top-1 inline-flex h-5 w-5 items-center justify-center rounded-full bg-black/70 text-white transition hover:bg-[#006A6A]"
                    >
                      <Crop className="h-3 w-3" />
                    </button>
                  ) : null}

                  <button
                    type="button"
                    onClick={() => handleRemoveAt(idx)}
                    title={
                      staged
                        ? 'Remove staged photo'
                        : 'Remove from this item (keeps file in Media Library)'
                    }
                    aria-label={`Remove gallery photo ${idx + 1}`}
                    className="absolute right-1 top-1 inline-flex h-5 w-5 items-center justify-center rounded-full bg-black/70 text-white transition hover:bg-red-600"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              );
            })}
          </div>
        ) : (
          <button
            type="button"
            disabled={isOptimizing}
            onClick={() => fileInputRef.current?.click()}
            className="flex w-full items-center justify-center gap-2 py-2 text-center text-xs text-neutral-500 hover:text-neutral-900"
          >
            <Upload className="h-4 w-4 text-[#006A6A]" />
            <span>
              Drag &amp; drop extra photos here to crop &amp; add to the gallery
              (optional)
            </span>
          </button>
        )}
      </div>

      {uploadError ? (
        <p role="alert" className="text-[11px] font-medium text-red-600">
          {uploadError}
        </p>
      ) : null}

      {activeFile && cropState ? (
        <ImageCropModal
          file={activeFile}
          vertical={defaultFolder}
          currentIndex={cropState.index}
          totalCount={cropState.files.length}
          isProcessing={isOptimizing}
          onCropConfirm={(rect) => void processGalleryFile(rect)}
          onUseFullImage={() => void processGalleryFile(undefined)}
          onSkipRemaining={
            cropState.files.length > 1
              ? () => void processRemainingGalleryWithoutCrop()
              : undefined
          }
          onCancel={() => {
            for (const tok of cropState.stagedTokens) {
              removeStagedMediaEntry(tok);
            }
            setCropState(null);
          }}
        />
      ) : null}

      <ExistingLibraryModal
        isOpen={isLibraryOpen}
        title={label}
        initialFolder={defaultFolder}
        selectedUrls={values}
        onSelect={(url) => {
          if (!values.includes(url) && values.length < maxPhotos) {
            onChange([...values, url]);
          }
        }}
        onClose={() => setIsLibraryOpen(false)}
      />
    </div>
  );
}
