'use client';

import { useRef, useState } from 'react';
import { Crop, FolderOpen, Loader2, Upload, X } from 'lucide-react';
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
import { ExistingLibraryModal } from '@/components/admin/existing-library-modal';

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
