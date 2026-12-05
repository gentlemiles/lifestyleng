'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Crop,
  Maximize2,
  Move,
  RotateCcw,
  SkipForward,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  ASPECT_RATIO_VALUES,
  VERTICAL_IMAGE_TARGETS,
  computeFitDimensions,
  type ClientMediaVertical,
  type CropAspectPreset,
  type CropRect,
} from '@/lib/client-image-optimizer';

const PRESET_LABELS: Record<CropAspectPreset, string> = {
  '1:1': 'Square (1:1)',
  '4:5': 'Portrait (4:5)',
  '3:2': 'Landscape (3:2)',
  '16:9': 'Wide (16:9)',
  free: 'Free Crop',
};

interface FreeBox {
  left: number;
  top: number;
  width: number;
  height: number;
}

type FreeDragMode = 'move' | 'nw' | 'ne' | 'sw' | 'se';

export interface ImageCropModalProps {
  file: File;
  vertical: ClientMediaVertical;
  currentIndex?: number;
  totalCount?: number;
  isProcessing?: boolean;
  onCropConfirm: (cropRect: CropRect) => void;
  onUseFullImage: () => void;
  onSkipRemaining?: () => void;
  onCancel: () => void;
}

function computeFrameSize(aspectRatio: number, maxW: number, maxH: number) {
  let width = maxW;
  let height = width / aspectRatio;
  if (height > maxH) {
    height = maxH;
    width = height * aspectRatio;
  }
  return {
    width: Math.max(120, Math.round(width)),
    height: Math.max(120, Math.round(height)),
  };
}

export function ImageCropModal({
  file,
  vertical,
  currentIndex = 0,
  totalCount = 1,
  isProcessing = false,
  onCropConfirm,
  onUseFullImage,
  onSkipRemaining,
  onCancel,
}: ImageCropModalProps) {
  const spec = VERTICAL_IMAGE_TARGETS[vertical];
  const [aspectPreset, setAspectPreset] = useState<CropAspectPreset>(
    spec.defaultAspect
  );
  const [imageUrl, setImageUrl] = useState<string>('');
  const [naturalSize, setNaturalSize] = useState<{
    width: number;
    height: number;
  } | null>(null);

  // Fixed-aspect pan & zoom state
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const dragOriginRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    startPanX: number;
    startPanY: number;
  } | null>(null);

  // Free-crop normalized box state (0..1 of image)
  const [freeBox, setFreeBox] = useState<FreeBox>({
    left: 0.04,
    top: 0.04,
    width: 0.92,
    height: 0.92,
  });
  const freeStageRef = useRef<HTMLDivElement | null>(null);
  const freeDragRef = useRef<{
    pointerId: number;
    mode: FreeDragMode;
    startX: number;
    startY: number;
    startBox: FreeBox;
    stageWidth: number;
    stageHeight: number;
  } | null>(null);

  // Reset controls whenever the active file changes
  useEffect(() => {
    const url = URL.createObjectURL(file);
    setImageUrl(url);
    setNaturalSize(null);
    setAspectPreset(VERTICAL_IMAGE_TARGETS[vertical].defaultAspect);
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setFreeBox({ left: 0.04, top: 0.04, width: 0.92, height: 0.92 });

    return () => {
      URL.revokeObjectURL(url);
    };
  }, [file, vertical]);

  // Fixed-aspect crop frame size inside the preview viewport
  const frameSize = useMemo(() => {
    if (aspectPreset === 'free') {
      return { width: 440, height: 320 };
    }
    const ratio = ASPECT_RATIO_VALUES[aspectPreset];
    return computeFrameSize(ratio, 440, 320);
  }, [aspectPreset]);

  const baseScale = useMemo(() => {
    if (!naturalSize) return 1;
    return Math.max(
      frameSize.width / naturalSize.width,
      frameSize.height / naturalSize.height
    );
  }, [naturalSize, frameSize]);

  const clampPan = useCallback(
    (nextX: number, nextY: number, nextZoom: number) => {
      if (!naturalSize) return { x: 0, y: 0 };
      const dispW = naturalSize.width * baseScale * nextZoom;
      const dispH = naturalSize.height * baseScale * nextZoom;
      const maxX = Math.max(0, (dispW - frameSize.width) / 2);
      const maxY = Math.max(0, (dispH - frameSize.height) / 2);
      return {
        x: Math.min(maxX, Math.max(-maxX, nextX)),
        y: Math.min(maxY, Math.max(-maxY, nextY)),
      };
    },
    [naturalSize, baseScale, frameSize]
  );

  function handleZoomChange(nextZoom: number) {
    const clampedZoom = Math.min(3, Math.max(1, Number(nextZoom.toFixed(2))));
    setZoom(clampedZoom);
    setPan((prev) => clampPan(prev.x, prev.y, clampedZoom));
  }

  function handleAspectSwitch(nextPreset: CropAspectPreset) {
    setAspectPreset(nextPreset);
    setZoom(1);
    setPan({ x: 0, y: 0 });
    if (nextPreset === 'free') {
      setFreeBox({ left: 0.04, top: 0.04, width: 0.92, height: 0.92 });
    }
  }

  // Exact pixel CropRect derived from current mode
  const activeCropRect = useMemo<CropRect | null>(() => {
    if (!naturalSize) return null;

    if (aspectPreset === 'free') {
      return {
        x: Math.round(freeBox.left * naturalSize.width),
        y: Math.round(freeBox.top * naturalSize.height),
        width: Math.max(1, Math.round(freeBox.width * naturalSize.width)),
        height: Math.max(1, Math.round(freeBox.height * naturalSize.height)),
      };
    }

    const totalScale = baseScale * zoom;
    const dispW = naturalSize.width * totalScale;
    const dispH = naturalSize.height * totalScale;
    const imgLeft = (frameSize.width - dispW) / 2 + pan.x;
    const imgTop = (frameSize.height - dispH) / 2 + pan.y;

    return {
      x: Math.max(0, Math.round(-imgLeft / totalScale)),
      y: Math.max(0, Math.round(-imgTop / totalScale)),
      width: Math.min(
        naturalSize.width,
        Math.max(1, Math.round(frameSize.width / totalScale))
      ),
      height: Math.min(
        naturalSize.height,
        Math.max(1, Math.round(frameSize.height / totalScale))
      ),
    };
  }, [naturalSize, aspectPreset, freeBox, baseScale, zoom, frameSize, pan]);

  const outputPreviewSize = useMemo(() => {
    if (!activeCropRect) return null;
    return computeFitDimensions(
      activeCropRect.width,
      activeCropRect.height,
      spec.maxWidth,
      spec.maxHeight
    );
  }, [activeCropRect, spec]);

  // Fixed-aspect frame pointer drag handlers
  function onFixedPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (!naturalSize || aspectPreset === 'free') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragOriginRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startPanX: pan.x,
      startPanY: pan.y,
    };
  }

  function onFixedPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    const origin = dragOriginRef.current;
    if (!origin || origin.pointerId !== e.pointerId) return;
    const dx = e.clientX - origin.startX;
    const dy = e.clientY - origin.startY;
    setPan(clampPan(origin.startPanX + dx, origin.startPanY + dy, zoom));
  }

  function onFixedPointerUp(e: React.PointerEvent<HTMLDivElement>) {
    if (dragOriginRef.current?.pointerId === e.pointerId) {
      dragOriginRef.current = null;
    }
  }

  // Free-crop box drag & corner handle handlers
  function startFreeDrag(
    mode: FreeDragMode,
    e: React.PointerEvent<HTMLElement>
  ) {
    e.stopPropagation();
    const stageEl = freeStageRef.current;
    if (!stageEl) return;
    const rect = stageEl.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    e.currentTarget.setPointerCapture(e.pointerId);
    freeDragRef.current = {
      pointerId: e.pointerId,
      mode,
      startX: e.clientX,
      startY: e.clientY,
      startBox: freeBox,
      stageWidth: rect.width,
      stageHeight: rect.height,
    };
  }

  function moveFreeDrag(e: React.PointerEvent<HTMLElement>) {
    const drag = freeDragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;

    const dx = (e.clientX - drag.startX) / drag.stageWidth;
    const dy = (e.clientY - drag.startY) / drag.stageHeight;
    const minFrac = 0.12;
    const b = drag.startBox;

    if (drag.mode === 'move') {
      const nextLeft = Math.min(1 - b.width, Math.max(0, b.left + dx));
      const nextTop = Math.min(1 - b.height, Math.max(0, b.top + dy));
      setFreeBox({ ...b, left: nextLeft, top: nextTop });
      return;
    }

    let left = b.left;
    let top = b.top;
    let right = b.left + b.width;
    let bottom = b.top + b.height;

    if (drag.mode === 'nw' || drag.mode === 'sw') {
      left = Math.min(right - minFrac, Math.max(0, b.left + dx));
    }
    if (drag.mode === 'ne' || drag.mode === 'se') {
      right = Math.max(left + minFrac, Math.min(1, right + dx));
    }
    if (drag.mode === 'nw' || drag.mode === 'ne') {
      top = Math.min(bottom - minFrac, Math.max(0, b.top + dy));
    }
    if (drag.mode === 'sw' || drag.mode === 'se') {
      bottom = Math.max(top + minFrac, Math.min(1, bottom + dy));
    }

    setFreeBox({
      left,
      top,
      width: Math.max(minFrac, right - left),
      height: Math.max(minFrac, bottom - top),
    });
  }

  function endFreeDrag(e: React.PointerEvent<HTMLElement>) {
    if (freeDragRef.current?.pointerId === e.pointerId) {
      freeDragRef.current = null;
    }
  }

  // Fitted image box inside Free Crop stage
  const freeStageSize = useMemo(() => {
    if (!naturalSize) return { width: 440, height: 320 };
    return computeFrameSize(naturalSize.width / naturalSize.height, 460, 340);
  }, [naturalSize]);

  const hasMoreInQueue = totalCount > 1 && currentIndex < totalCount - 1;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Crop and frame photo"
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/65 p-3 sm:p-4"
    >
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-neutral-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-neutral-200 px-5 py-3.5">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Crop className="h-4 w-4 text-[#006A6A]" />
              <h3 className="text-sm font-bold text-neutral-950">
                Crop &amp; Frame Photo
              </h3>
              {totalCount > 1 ? (
                <span className="rounded-full bg-neutral-100 px-2.5 py-0.5 text-[11px] font-semibold text-neutral-700">
                  Photo {currentIndex + 1} of {totalCount}
                </span>
              ) : null}
            </div>
            <p className="mt-0.5 truncate text-[11px] text-neutral-500">
              Trim out borders or screenshot icons, or click{' '}
              <strong>Use Full Image</strong> if the photo is already clean.
            </p>
          </div>
          <button
            type="button"
            disabled={isProcessing}
            onClick={onCancel}
            aria-label="Cancel photo upload"
            className="rounded p-1.5 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900 disabled:opacity-40"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Aspect Preset Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-200 bg-neutral-50 px-5 py-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {spec.aspectPresets.map((preset) => {
              const isActive = aspectPreset === preset;
              return (
                <button
                  key={preset}
                  type="button"
                  onClick={() => handleAspectSwitch(preset)}
                  className={`rounded-full px-3 py-1 text-[11px] font-semibold transition ${
                    isActive
                      ? 'bg-neutral-950 text-white'
                      : 'border border-neutral-300 bg-white text-neutral-700 hover:bg-neutral-100'
                  }`}
                >
                  {PRESET_LABELS[preset]}
                </button>
              );
            })}
          </div>

          {outputPreviewSize ? (
            <span className="text-[11px] font-medium text-neutral-600 tabular-nums">
              Output: {outputPreviewSize.width} × {outputPreviewSize.height} px
            </span>
          ) : null}
        </div>

        {/* Interactive Crop Stage */}
        <div className="flex flex-1 flex-col items-center justify-center overflow-y-auto bg-neutral-900 px-4 py-6">
          {/* Hidden image loader to read natural dimensions reliably */}
          {imageUrl && !naturalSize ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={imageUrl}
              alt="Loading preview"
              onLoad={(e) => {
                const el = e.currentTarget;
                if (el.naturalWidth > 0 && el.naturalHeight > 0) {
                  setNaturalSize({
                    width: el.naturalWidth,
                    height: el.naturalHeight,
                  });
                }
              }}
              className="max-h-60 max-w-full opacity-40"
            />
          ) : null}

          {imageUrl && naturalSize && aspectPreset !== 'free' ? (
            <div className="space-y-3">
              <div
                onPointerDown={onFixedPointerDown}
                onPointerMove={onFixedPointerMove}
                onPointerUp={onFixedPointerUp}
                onPointerCancel={onFixedPointerUp}
                style={{
                  width: `${frameSize.width}px`,
                  height: `${frameSize.height}px`,
                }}
                className="relative max-w-full cursor-grab touch-none select-none overflow-hidden rounded-lg border-2 border-white shadow-xl active:cursor-grabbing"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={imageUrl}
                  alt="Crop preview"
                  draggable={false}
                  style={{
                    width: `${naturalSize.width * baseScale * zoom}px`,
                    height: `${naturalSize.height * baseScale * zoom}px`,
                    left: `${
                      (frameSize.width - naturalSize.width * baseScale * zoom) /
                        2 +
                      pan.x
                    }px`,
                    top: `${
                      (frameSize.height -
                        naturalSize.height * baseScale * zoom) /
                        2 +
                      pan.y
                    }px`,
                  }}
                  className="pointer-events-none absolute max-w-none select-none"
                />
                {/* Rule-of-thirds overlay */}
                <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3">
                  {Array.from({ length: 9 }).map((_, idx) => (
                    <div key={idx} className="border border-white/25" />
                  ))}
                </div>
              </div>

              <p className="flex items-center justify-center gap-1.5 text-[11px] text-neutral-300">
                <Move className="h-3.5 w-3.5" />
                <span>Drag photo to reposition • Use zoom slider below</span>
              </p>
            </div>
          ) : null}

          {imageUrl && naturalSize && aspectPreset === 'free' ? (
            <div className="space-y-3">
              <div
                ref={freeStageRef}
                style={{
                  width: `${freeStageSize.width}px`,
                  height: `${freeStageSize.height}px`,
                }}
                className="relative max-w-full select-none overflow-hidden rounded bg-black shadow-xl"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={imageUrl}
                  alt="Free crop preview"
                  draggable={false}
                  className="h-full w-full object-contain opacity-45"
                />

                {/* Active crop selection box */}
                <div
                  onPointerDown={(e) => startFreeDrag('move', e)}
                  onPointerMove={moveFreeDrag}
                  onPointerUp={endFreeDrag}
                  onPointerCancel={endFreeDrag}
                  style={{
                    left: `${freeBox.left * 100}%`,
                    top: `${freeBox.top * 100}%`,
                    width: `${freeBox.width * 100}%`,
                    height: `${freeBox.height * 100}%`,
                  }}
                  className="absolute cursor-move touch-none border-2 border-white shadow-[0_0_0_9999px_rgba(0,0,0,0.45)]"
                >
                  {/* Sharp bright image clipped inside the selection box */}
                  <div className="pointer-events-none absolute inset-0 overflow-hidden">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={imageUrl}
                      alt=""
                      draggable={false}
                      style={{
                        width: `${freeStageSize.width}px`,
                        height: `${freeStageSize.height}px`,
                        transform: `translate(${-freeBox.left * freeStageSize.width}px, ${-freeBox.top * freeStageSize.height}px)`,
                      }}
                      className="max-w-none object-contain"
                    />
                  </div>

                  {/* Rule-of-thirds overlay */}
                  <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3">
                    {Array.from({ length: 9 }).map((_, idx) => (
                      <div key={idx} className="border border-white/25" />
                    ))}
                  </div>

                  {/* 4 Corner Drag Handles */}
                  {(
                    [
                      { mode: 'nw', pos: '-left-2 -top-2 cursor-nwse-resize' },
                      { mode: 'ne', pos: '-right-2 -top-2 cursor-nesw-resize' },
                      { mode: 'sw', pos: '-bottom-2 -left-2 cursor-nesw-resize' },
                      { mode: 'se', pos: '-bottom-2 -right-2 cursor-nwse-resize' },
                    ] as const
                  ).map((handle) => (
                    <button
                      key={handle.mode}
                      type="button"
                      aria-label={`Resize ${handle.mode} corner`}
                      onPointerDown={(e) => startFreeDrag(handle.mode, e)}
                      onPointerMove={moveFreeDrag}
                      onPointerUp={endFreeDrag}
                      onPointerCancel={endFreeDrag}
                      className={`absolute h-4 w-4 touch-none rounded-full border-2 border-[#006A6A] bg-white shadow ${handle.pos}`}
                    />
                  ))}
                </div>
              </div>

              <p className="text-center text-[11px] text-neutral-300">
                Drag any corner handle to trim out borders or icons.
              </p>
            </div>
          ) : null}
        </div>

        {/* Zoom Controls (Fixed-Aspect Mode) */}
        {aspectPreset !== 'free' ? (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-neutral-200 bg-neutral-50 px-5 py-3">
            <div className="flex flex-1 items-center gap-2.5">
              <button
                type="button"
                aria-label="Zoom out"
                onClick={() => handleZoomChange(zoom - 0.15)}
                className="rounded border border-neutral-300 bg-white p-1.5 text-neutral-700 hover:bg-neutral-100"
              >
                <ZoomOut className="h-3.5 w-3.5" />
              </button>
              <input
                type="range"
                aria-label="Zoom level"
                min={1}
                max={3}
                step={0.05}
                value={zoom}
                onChange={(e) => handleZoomChange(Number(e.target.value))}
                className="h-1.5 flex-1 cursor-pointer accent-neutral-950"
              />
              <button
                type="button"
                aria-label="Zoom in"
                onClick={() => handleZoomChange(zoom + 0.15)}
                className="rounded border border-neutral-300 bg-white p-1.5 text-neutral-700 hover:bg-neutral-100"
              >
                <ZoomIn className="h-3.5 w-3.5" />
              </button>
              <span className="w-10 text-right text-xs font-semibold text-neutral-700 tabular-nums">
                {zoom.toFixed(1)}×
              </span>
            </div>

            <button
              type="button"
              onClick={() => {
                setZoom(1);
                setPan({ x: 0, y: 0 });
              }}
              className="inline-flex items-center gap-1 rounded border border-neutral-300 bg-white px-2.5 py-1.5 text-[11px] font-medium text-neutral-700 hover:bg-neutral-100"
            >
              <RotateCcw className="h-3 w-3" />
              Reset
            </button>
          </div>
        ) : null}

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-neutral-200 bg-white px-5 py-3.5">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isProcessing}
              onClick={onUseFullImage}
              className="inline-flex items-center gap-1.5 rounded-md border border-neutral-300 bg-white px-3.5 py-2 text-xs font-semibold text-neutral-800 hover:bg-neutral-50 disabled:opacity-50"
            >
              <Maximize2 className="h-3.5 w-3.5 text-[#006A6A]" />
              <span>Use Full Image</span>
            </button>

            {hasMoreInQueue && onSkipRemaining ? (
              <button
                type="button"
                disabled={isProcessing}
                onClick={onSkipRemaining}
                className="inline-flex items-center gap-1.5 rounded-md border border-neutral-200 bg-neutral-50 px-3 py-2 text-xs font-medium text-neutral-700 hover:bg-neutral-100 disabled:opacity-50"
              >
                <SkipForward className="h-3.5 w-3.5" />
                <span>Skip Crop for Remaining</span>
              </button>
            ) : null}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isProcessing}
              onClick={onCancel}
              className="rounded-md border border-neutral-300 px-3.5 py-2 text-xs font-medium text-neutral-700 hover:bg-neutral-50 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={isProcessing || !activeCropRect}
              onClick={() => {
                if (activeCropRect) {
                  onCropConfirm(activeCropRect);
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-md bg-neutral-950 px-4 py-2 text-xs font-semibold text-white hover:bg-neutral-800 disabled:opacity-50"
            >
              <Check className="h-3.5 w-3.5" />
              <span>{isProcessing ? 'Optimizing...' : 'Crop & Use Photo'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
