'use client';

import { useRef, useState } from 'react';
import { Crop, FolderOpen, Link2, Loader2, Upload, X } from 'lucide-react';
import {
  optimizeImageFileToWebp,
  validateRawImageFile,
  type ClientMediaVertical,
  type CropRect,
} from '@/lib/client-image-optimizer';
import {
  getDisplaySrcForFieldValue,
  getStagedMediaEntry,
  isStagedMediaToken,
  removeStagedMediaEntry,
  stageOptimizedImage,
} from '@/lib/staged-media';
import { ImageCropModal } from '@/components/admin/image-crop-modal';
import {
  ExistingLibraryModal,
  invalidateAdminMediaLibraryCache,
  type AdminMediaAsset,
} from '@/components/admin/existing-library-modal';
import {
  MultiPhotoGalleryField,
  type MultiPhotoGalleryFieldProps,
} from '@/components/admin/multi-photo-gallery-field';

export {
  invalidateAdminMediaLibraryCache,
  MultiPhotoGalleryField,
  type AdminMediaAsset,
  type MultiPhotoGalleryFieldProps,
};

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

function getReadableLabelForUrl(url: string): string {
  const staged = getStagedMediaEntry(url);
  if (staged) return staged.fileName;
  const trimmed = url.trim();
  if (!trimmed) return '';
  const parts = trimmed.split('/');
  const tail = parts[parts.length - 1] ?? trimmed;
  return tail.split('?')[0] || trimmed;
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
  onAdditionalPhotosStaged?: (extraTokens: string[]) => void;
  defaultFolder?:
    | 'all'
    | 'connectivity'
    | 'products'
    | 'stays'
    | 'fleet'
    | 'pages'
    | 'brand';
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
            placeholder ?? '/images/... or https://lifestyleng.org/images/...'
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
