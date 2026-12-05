'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  FolderOpen,
  Image as ImageIcon,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';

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
  folders: string[];
}

const FOLDER_LABELS: Record<string, string> = {
  all: 'All Images',
  connectivity: 'Connectivity (MTN Devices)',
  products: 'Products',
  stays: 'Stays',
  fleet: 'Fleet',
  pages: 'Pages',
  brand: 'Brand',
};

let cachedMediaPromise: Promise<MediaLibraryPayload> | null = null;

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
        throw new Error(`Unable to load media library (${res.status})`);
      }
      return (await res.json()) as MediaLibraryPayload;
    })
    .catch((err) => {
      cachedMediaPromise = null;
      throw err;
    });

  return cachedMediaPromise;
}

function formatFileSizeKb(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  return kb >= 100 ? `${Math.round(kb)} KB` : `${kb.toFixed(1)} KB`;
}

export interface MediaPickerFieldProps {
  label: string;
  value: string;
  onChange: (nextUrl: string) => void;
  defaultFolder?:
    | 'all'
    | 'connectivity'
    | 'products'
    | 'stays'
    | 'fleet'
    | 'pages'
    | 'brand';
  required?: boolean;
  placeholder?: string;
  compact?: boolean;
  showPreview?: boolean;
}

export function MediaPickerField({
  label,
  value,
  onChange,
  defaultFolder = 'all',
  required = false,
  placeholder,
  compact = false,
  showPreview = true,
}: MediaPickerFieldProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [assets, setAssets] = useState<AdminMediaAsset[]>([]);
  const [hasS3Config, setHasS3Config] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [activeFolder, setActiveFolder] = useState<string>(defaultFolder);
  const [searchQuery, setSearchQuery] = useState('');

  const suggestedFolderPath =
    defaultFolder === 'all' || defaultFolder === 'brand'
      ? 'public/images/'
      : `public/images/${defaultFolder}/`;

  const resolvedPlaceholder =
    placeholder ?? `/${suggestedFolderPath.replace(/^public\//, '')}photo.webp or https://...`;

  async function loadMedia(forceRefresh = false) {
    setIsLoading(true);
    setLoadError(null);
    try {
      const payload = await fetchAdminMediaLibrary(forceRefresh);
      setAssets(payload.assets);
      setHasS3Config(payload.hasS3Config);
    } catch {
      setLoadError('Could not load public/images/ library. Ensure you are signed in.');
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    if (isOpen) {
      void loadMedia(false);
    }
  }, [isOpen]);

  const folderTabs = useMemo(() => {
    const base = ['all', 'connectivity', 'products', 'stays', 'fleet', 'pages', 'brand'];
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

  const isInlineBase64 = value.trim().toLowerCase().startsWith('data:image/');

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label
          className={
            compact
              ? 'block text-[11px] font-medium text-neutral-600'
              : 'block text-xs font-semibold text-neutral-700'
          }
        >
          {label}
          {required ? ' *' : ''}
        </label>
        <button
          type="button"
          onClick={() => {
            setActiveFolder(defaultFolder);
            setIsOpen(true);
          }}
          className="inline-flex items-center gap-1 rounded border border-neutral-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-neutral-800 hover:bg-neutral-50"
        >
          <FolderOpen className="h-3 w-3 text-[#006A6A]" />
          <span>Browse public/images/</span>
        </button>
      </div>

      <div className="flex items-center gap-2">
        {showPreview && value.trim().length > 0 ? (
          <div className="h-9 w-9 shrink-0 overflow-hidden rounded border border-neutral-200 bg-neutral-100">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={value}
              alt={label}
              className="h-full w-full object-cover"
            />
          </div>
        ) : null}
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={resolvedPlaceholder}
          required={required}
          className={
            compact
              ? 'w-full rounded border border-neutral-300 bg-white px-2.5 py-1.5 text-xs text-neutral-900'
              : 'w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-xs text-neutral-900'
          }
        />
      </div>

      {isInlineBase64 ? (
        <p className="text-[11px] font-medium text-amber-700">
          Warning: Inline Base64 image detected. Replace with a committed{' '}
          <code>{suggestedFolderPath}</code> asset or external{' '}
          <code>https://</code> URL to keep Neon storage lean.
        </p>
      ) : (
        <p className="text-[11px] text-neutral-500">
          {hasS3Config
            ? `Pick a committed ${suggestedFolderPath} image or paste an S3 / https:// URL.`
            : `Commit optimized images to ${suggestedFolderPath} and pick them here, or paste an https:// URL (configure S3 later for direct uploads).`}
        </p>
      )}

      {isOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Select image for ${label}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <div className="flex max-h-[85vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-neutral-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-neutral-200 px-5 py-3.5">
              <div>
                <h3 className="text-sm font-bold text-neutral-950">
                  Committed Media Library (<code>public/images/</code>)
                </h3>
                <p className="text-[11px] text-neutral-500">
                  Served statically from Hostinger with zero Neon database
                  storage or egress overhead.
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void loadMedia(true)}
                  disabled={isLoading}
                  title="Refresh public/images list"
                  className="inline-flex items-center gap-1 rounded border border-neutral-300 bg-white px-2.5 py-1.5 text-[11px] font-medium text-neutral-700 hover:bg-neutral-50 disabled:opacity-50"
                >
                  <RefreshCw
                    className={`h-3 w-3 ${isLoading ? 'animate-spin' : ''}`}
                  />
                  Refresh
                </button>
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  aria-label="Close media picker"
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
                  placeholder="Filter filename..."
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
                  Scanning committed images inside <code>public/images/</code>
                  ...
                </p>
              ) : filteredAssets.length === 0 ? (
                <div className="rounded-lg border border-dashed border-neutral-300 bg-neutral-50 p-8 text-center space-y-2">
                  <ImageIcon className="mx-auto h-7 w-7 text-neutral-400" />
                  <p className="text-xs font-semibold text-neutral-800">
                    No committed images found in{' '}
                    <code>
                      {activeFolder === 'all'
                        ? 'public/images/'
                        : `public/images/${activeFolder}/`}
                    </code>
                    .
                  </p>
                  <p className="text-[11px] text-neutral-500">
                    Drop optimized <code>.webp</code> or <code>.jpg</code> files
                    into{' '}
                    <code>
                      {activeFolder === 'all'
                        ? suggestedFolderPath
                        : `public/images/${activeFolder}/`}
                    </code>
                    , commit &amp; push to GitHub, then click Refresh.
                  </p>
                  {activeFolder !== 'all' ? (
                    <button
                      type="button"
                      onClick={() => setActiveFolder('all')}
                      className="mt-1 rounded border border-neutral-300 bg-white px-3 py-1 text-[11px] font-semibold text-neutral-800 hover:bg-neutral-100"
                    >
                      Show All Images ({assets.length})
                    </button>
                  ) : null}
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
                  {filteredAssets.map((asset) => {
                    const isSelected = value.trim() === asset.url;
                    return (
                      <button
                        key={asset.url}
                        type="button"
                        onClick={() => {
                          onChange(asset.url);
                          setIsOpen(false);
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
                            <span className="truncate">{asset.folder}</span>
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
      ) : null}
    </div>
  );
}
