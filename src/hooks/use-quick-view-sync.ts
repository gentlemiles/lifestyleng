'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ProductCatalogItem } from '@/types';
import {
  getQuickViewItemParam,
  setQuickViewItemParam,
} from '@/lib/share-url';

/**
 * Manages Quick-View modal state synchronized with `?item={slug}` in the URL
 * without scrolling to top, so browser Back closes the modal cleanly and direct
 * `?item={slug}` links auto-open the requested item on mount.
 */
export function useQuickViewSync(
  items: ReadonlyArray<ProductCatalogItem>,
  options?: {
    syncUrl?: boolean;
    initialItemSlug?: string | null;
  }
) {
  const syncUrl = options?.syncUrl ?? true;
  const pushedByModalRef = useRef(false);

  const [activeSlug, setActiveSlug] = useState<string | null>(() => {
    const candidate = options?.initialItemSlug?.trim() || null;
    if (candidate && items.some((item) => item.slug === candidate)) {
      return candidate;
    }
    return null;
  });

  // Sync on initial client mount (handles ?item= / ?device= / ?sku= deep links)
  useEffect(() => {
    if (!syncUrl || typeof window === 'undefined') return;
    const fromUrl = getQuickViewItemParam(window.location.search);
    if (fromUrl && items.some((item) => item.slug === fromUrl)) {
      setActiveSlug(fromUrl);
    }
  }, [syncUrl, items]);

  // Listen to browser Back/Forward navigation
  useEffect(() => {
    if (!syncUrl || typeof window === 'undefined') return;

    function handlePopState() {
      const slug = getQuickViewItemParam(window.location.search);
      if (slug && items.some((item) => item.slug === slug)) {
        setActiveSlug(slug);
      } else {
        pushedByModalRef.current = false;
        setActiveSlug(null);
      }
    }

    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
    };
  }, [syncUrl, items]);

  const openQuickView = useCallback(
    (product: ProductCatalogItem) => {
      setActiveSlug(product.slug);
      if (!syncUrl || typeof window === 'undefined') return;

      const currentRelative = `${window.location.pathname}${window.location.search}${window.location.hash}`;
      const nextRelative = setQuickViewItemParam(currentRelative, product.slug);
      if (nextRelative !== currentRelative) {
        if (pushedByModalRef.current) {
          window.history.replaceState(
            { quickViewSlug: product.slug },
            '',
            nextRelative
          );
        } else {
          window.history.pushState(
            { quickViewSlug: product.slug },
            '',
            nextRelative
          );
          pushedByModalRef.current = true;
        }
      }
    },
    [syncUrl]
  );

  const closeQuickView = useCallback(() => {
    setActiveSlug(null);
    if (!syncUrl || typeof window === 'undefined') return;

    const currentSlug = getQuickViewItemParam(window.location.search);
    if (!currentSlug) {
      pushedByModalRef.current = false;
      return;
    }

    if (pushedByModalRef.current) {
      pushedByModalRef.current = false;
      window.history.back();
      return;
    }

    const currentRelative = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    const cleaned = setQuickViewItemParam(currentRelative, null);
    window.history.replaceState(null, '', cleaned);
  }, [syncUrl]);

  const activeProduct = useMemo(
    () =>
      activeSlug
        ? (items.find((item) => item.slug === activeSlug) ?? null)
        : null,
    [items, activeSlug]
  );

  return {
    activeProduct,
    openQuickView,
    closeQuickView,
  };
}
