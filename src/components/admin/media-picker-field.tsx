'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  FolderOpen,
  Image as ImageIcon,
  Link2,
  Loader2,
  RefreshCw,
  Search,
  Upload,
  X,
} from 'lucide-react';
import {
  optimizeImageFileToWebp,
  type ClientMediaVertical,
} from '@/lib/client-image-optimizer';
import {
  getDisplaySrcForFieldValue,
  getSessionUploadedLibraryAssets,
  getStagedMediaEntry,
  isStagedMediaToken,
  removeStagedMediaEntry,
  stageOptimizedImage,
} from '@/lib/staged-media';

export interface AdminMediaAsset {
  url: string;
  filename: string;
  folder: string;
  subPath: string;
  sizeBytes: number;
  extension: string;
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
  const extras = getSessionUploadedLibraryAssets().filter(
    (a) => !seen.has(a.url)
  );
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

  async function loadMedia(forceRefresh = false) {
    setIsLoading(true);
    setLoadError(null);
    try {
      const payload = await fetchAdminMediaLibrary(forceRefresh);
      setAssets(mergeWithSessionAssets(payload.assets));
    } catch {
      setLoadError('Could not load existing photos. Please refresh and try again.');
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    if (isOpen) {
      setActiveFolder(initialFolder);
      void loadMedia(false);
    }
  }, [isOpen, initialFolder]);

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
        asset.subPath.toLowerCase().includes(q);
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
      <div className="flex max-h-[85vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-neutral-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-neutral-200 px-5 py-3.5">
          <div>
            <h3 className="text-sm font-bold text-neutral-950">
              Existing Photo Library
            </h3>
            <p className="text-[11px] text-neutral-500">
              Reuse a photo already uploaded to your website.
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

          <div className="relative w-full sm:w-52">
            <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-neutral-400" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search photo name..."
              className="w-full rounded-md border border-neutral-300 bg-white py-1.5 pl-8 pr-2.5 text-xs text-neutral-900"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {loadError ? (
            <div className="rounded-md border border-red-200 bg-red-50 p-4 text-xs text-red-700">
              {loadError}
            </div>
          ) : isLoading && assets.length === 0 ? (
            <p className="py-12 text-center text-xs text-neutral-500">
              Loading saved photos...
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
                return (
                  <button
                    key={asset.url}
                    type="button"
                    onClick={() => {
                      onSelect(asset.url);
                      onClose();
                    }}
                    className={`group flex flex-col overflow-hidden rounded-lg border text-left transition ${
                      isSelected
                        ? 'border-neutral-950 ring-2 ring-neutral-950/20'
                        : 'border-neutral-200 hover:border-neutral-400'
                    }`}
                  >
                    <div className="relative aspect-[4/3] w-full overflow-hidden bg-neutral-100">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={asset.url}
                        alt={asset.filename}
                        loading="lazy"
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                      {isSelected ? (
                        <span className="absolute right-1.5 top-1.5 inline-flex h-5 w-5 items-center justify-center rounded-full bg-neutral-950 text-white">
                          <Check className="h-3 w-3" />
                        </span>
                      ) : null}
                    </div>
                    <div className="space-y-0.5 p-2">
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
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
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

  const vertical = resolveVerticalFromFolder(defaultFolder);
  const stagedEntry = getStagedMediaEntry(value);
  const isStaged = Boolean(stagedEntry);
  const displaySrc = getDisplaySrcForFieldValue(value);
  const supportsMultiple = typeof onAdditionalPhotosStaged === 'function';

  async function processFiles(fileList: FileList | File[]) {
    const files = Array.from(fileList);
    if (files.length === 0) return;

    setUploadError(null);
    setIsOptimizing(true);

    try {
      const filesToProcess = supportsMultiple ? files.slice(0, 10) : [files[0]!];
      const stagedTokens: string[] = [];

      for (const file of filesToProcess) {
        const optimized = await optimizeImageFileToWebp(file, {
          vertical,
          nameHint: nameHint?.trim() || undefined,
        });
        const entry = stageOptimizedImage(vertical, optimized);
        stagedTokens.push(entry.token);
      }

      const firstToken = stagedTokens[0];
      if (firstToken) {
        if (isStagedMediaToken(value)) {
          removeStagedMediaEntry(value);
        }
        onChange(firstToken);
      }

      if (supportsMultiple && stagedTokens.length > 1) {
        onAdditionalPhotosStaged(stagedTokens.slice(1));
      }
    } catch (err) {
      setUploadError(
        err instanceof Error
          ? err.message
          : 'Could not optimize that photo. Please try a JPG, PNG, or WebP file.'
      );
    } finally {
      setIsOptimizing(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  }

  function handleClear() {
    if (isStagedMediaToken(value)) {
      removeStagedMediaEntry(value);
    }
    setUploadError(null);
    onChange('');
  }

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
            <span>Browse Existing Library</span>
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
            void processFiles(e.target.files);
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
            void processFiles(e.dataTransfer.files);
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
                    : 'Drop a new photo here to replace it.'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleClear}
              aria-label={`Remove ${label}`}
              title="Remove photo"
              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-neutral-200 bg-white text-neutral-500 transition hover:border-red-200 hover:bg-red-50 hover:text-red-600"
            >
              <X className="h-3.5 w-3.5" />
            </button>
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
                  ? 'Drag & drop photo(s) here, or click to select (JPG, PNG, WebP)'
                  : 'Drag & drop a photo here, or click to select (JPG, PNG, WebP)'}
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
          placeholder={placeholder ?? 'https://example.com/photo.jpg or /images/...'}
          className="w-full rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-xs text-neutral-900"
        />
      ) : null}

      {uploadError ? (
        <p role="alert" className="text-[11px] font-medium text-red-600">
          {uploadError}
        </p>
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

  async function processFiles(fileList: FileList | File[]) {
    const incoming = Array.from(fileList);
    if (incoming.length === 0) return;

    const remainingSlots = Math.max(0, maxPhotos - values.length);
    if (remainingSlots === 0) {
      setUploadError(`Maximum of ${maxPhotos} gallery photos reached.`);
      return;
    }

    setUploadError(null);
    setIsOptimizing(true);

    try {
      const nextTokens: string[] = [];
      for (const file of incoming.slice(0, remainingSlots)) {
        const optimized = await optimizeImageFileToWebp(file, {
          vertical: defaultFolder,
          nameHint: nameHint?.trim() || undefined,
        });
        const entry = stageOptimizedImage(defaultFolder, optimized);
        nextTokens.push(entry.token);
      }
      onChange([...values, ...nextTokens]);
    } catch (err) {
      setUploadError(
        err instanceof Error
          ? err.message
          : 'Could not optimize one of the selected photos.'
      );
    } finally {
      setIsOptimizing(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  }

  function handleRemoveAt(index: number) {
    const target = values[index];
    if (target && isStagedMediaToken(target)) {
      removeStagedMediaEntry(target);
    }
    onChange(values.filter((_, i) => i !== index));
  }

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
            <span>Browse Existing Library</span>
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
            void processFiles(e.target.files);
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
            void processFiles(e.dataTransfer.files);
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
                  <button
                    type="button"
                    onClick={() => handleRemoveAt(idx)}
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
              Drag &amp; drop extra photos here to add to the gallery (optional)
            </span>
          </button>
        )}
      </div>

      {uploadError ? (
        <p role="alert" className="text-[11px] font-medium text-red-600">
          {uploadError}
        </p>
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
