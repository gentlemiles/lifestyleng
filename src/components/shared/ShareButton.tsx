'use client';

import { useEffect, useRef, useState } from 'react';
import { Check, Copy, MessageCircle, Share2 } from 'lucide-react';
import {
  buildCanonicalUrl,
  buildShareText,
  buildSocialShareUrls,
} from '@/lib/share-url';
import { cn } from '@/lib/utils';

export interface ShareButtonProps {
  title: string;
  path: string;
  priceLabel?: string;
  summary?: string;
  variant?: 'icon' | 'button';
  size?: 'sm' | 'md';
  tone?: 'glass' | 'solid' | 'ghost';
  align?: 'left' | 'right';
  label?: string;
  className?: string;
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  if (
    typeof navigator !== 'undefined' &&
    navigator.clipboard &&
    typeof navigator.clipboard.writeText === 'function'
  ) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to legacy execCommand fallback
    }
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    textarea.style.pointerEvents = 'none';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function ShareButton({
  title,
  path,
  priceLabel,
  summary,
  variant = 'icon',
  size = 'sm',
  tone = 'solid',
  align = 'right',
  label = 'Share',
  className,
}: ShareButtonProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!isOpen) return;

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setIsOpen(false);
      }
    }

    function handleClickOutside(e: MouseEvent | TouchEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setIsOpen(false);
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('touchstart', handleClickOutside);

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
    };
  }, [isOpen]);

  const canonicalUrl = buildCanonicalUrl(path);
  const shareText = buildShareText({ title, priceLabel, summary });
  const socialUrls = buildSocialShareUrls({
    title,
    text: shareText,
    url: canonicalUrl,
  });

  async function handleTriggerClick(e: React.MouseEvent<HTMLButtonElement>) {
    e.preventDefault();
    e.stopPropagation();

    if (isOpen) {
      setIsOpen(false);
      return;
    }

    const canNativeShare =
      typeof navigator !== 'undefined' &&
      typeof navigator.share === 'function' &&
      typeof window !== 'undefined' &&
      (window.matchMedia('(pointer: coarse)').matches ||
        window.innerWidth < 768);

    if (canNativeShare) {
      try {
        await navigator.share({
          title,
          text: shareText,
          url: canonicalUrl,
        });
        return;
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        }
        // Fall through to popover menu when native share is unavailable or blocked
      }
    }

    setIsOpen(true);
  }

  async function handleCopyLink(e: React.MouseEvent<HTMLButtonElement>) {
    e.preventDefault();
    e.stopPropagation();
    const ok = await copyTextToClipboard(canonicalUrl);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => {
        setCopied(false);
      }, 2000);
    }
  }

  const toneClasses =
    tone === 'glass'
      ? 'border border-black/[0.08] bg-white/92 text-[#1B1B1D] backdrop-blur-md shadow-xs hover:bg-white'
      : tone === 'ghost'
        ? 'border border-transparent bg-transparent text-[#44474E] hover:bg-[#F5F5F7] hover:text-[#1B1B1D]'
        : 'border border-black/[0.1] bg-white text-[#1B1B1D] hover:bg-[#F5F5F7]';

  const triggerSizing =
    variant === 'icon'
      ? size === 'md'
        ? 'h-9 w-9 justify-center'
        : 'h-8 w-8 justify-center'
      : size === 'md'
        ? 'px-4 py-2 text-xs gap-1.5'
        : 'px-3 py-1.5 text-[11px] gap-1.5';

  return (
    <div
      ref={containerRef}
      onClick={(e) => e.stopPropagation()}
      className={cn('relative inline-flex', className)}
    >
      <button
        type="button"
        onClick={(e) => void handleTriggerClick(e)}
        aria-label={`Share ${title}`}
        aria-expanded={isOpen}
        aria-haspopup="menu"
        title={`Share ${title}`}
        className={cn(
          'inline-flex items-center rounded-full font-semibold transition focus:outline-none focus:ring-2 focus:ring-[#001026]/25',
          toneClasses,
          triggerSizing
        )}
      >
        {copied ? (
          <Check className="h-3.5 w-3.5 text-[#047857]" />
        ) : (
          <Share2 className="h-3.5 w-3.5" />
        )}
        {variant === 'button' ? (
          <span>{copied ? 'Copied!' : label}</span>
        ) : null}
      </button>

      {isOpen ? (
        <div
          role="menu"
          aria-label={`Share options for ${title}`}
          onClick={(e) => e.stopPropagation()}
          className={cn(
            'absolute top-full z-[90] mt-2 w-60 overflow-hidden rounded-2xl border border-black/[0.08] bg-white p-2 shadow-xl',
            align === 'left' ? 'left-0' : 'right-0'
          )}
        >
          <div className="border-b border-black/[0.06] px-2.5 pb-2 pt-1">
            <p className="truncate text-[11px] font-bold text-[#1B1B1D]">
              {title}
            </p>
            <p
              title={canonicalUrl}
              className="mt-0.5 truncate font-mono text-[10px] text-[#6E6E73]"
            >
              {canonicalUrl.replace(/^https?:\/\//i, '')}
            </p>
          </div>

          <div className="mt-1.5 space-y-0.5 text-xs">
            <button
              type="button"
              role="menuitem"
              onClick={(e) => void handleCopyLink(e)}
              className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left font-medium text-[#1B1B1D] transition hover:bg-[#F5F5F7]"
            >
              <span className="inline-flex items-center gap-2">
                {copied ? (
                  <Check className="h-3.5 w-3.5 text-[#047857]" />
                ) : (
                  <Copy className="h-3.5 w-3.5 text-[#44474E]" />
                )}
                <span>{copied ? 'Copied!' : 'Copy Link'}</span>
              </span>
              {copied ? (
                <span className="text-[10px] font-bold text-[#047857]">
                  Done
                </span>
              ) : null}
            </button>

            <a
              role="menuitem"
              href={socialUrls.whatsapp}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => {
                e.stopPropagation();
                setIsOpen(false);
              }}
              className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 font-medium text-[#047857] transition hover:bg-[#ECFDF5]"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              <span>Share on WhatsApp</span>
            </a>

            <a
              role="menuitem"
              href={socialUrls.x}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => {
                e.stopPropagation();
                setIsOpen(false);
              }}
              className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 font-medium text-[#1B1B1D] transition hover:bg-[#F5F5F7]"
            >
              <span className="inline-flex h-3.5 w-3.5 items-center justify-center text-[11px] font-black">
                𝕏
              </span>
              <span>Share on X</span>
            </a>

            <a
              role="menuitem"
              href={socialUrls.facebook}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => {
                e.stopPropagation();
                setIsOpen(false);
              }}
              className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 font-medium text-[#1B1B1D] transition hover:bg-[#F5F5F7]"
            >
              <span className="inline-flex h-3.5 w-3.5 items-center justify-center rounded-full bg-[#1877F2] text-[9px] font-bold text-white">
                f
              </span>
              <span>Share on Facebook</span>
            </a>
          </div>
        </div>
      ) : null}
    </div>
  );
}
