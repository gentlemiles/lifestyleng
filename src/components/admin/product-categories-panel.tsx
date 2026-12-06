'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Plus } from 'lucide-react';
import type { CmsCategoryItem } from '@/types';
import {
  deleteCategoryCmsAction,
  upsertCategoryCmsAction,
} from '@/server/actions/cms';
import type { AdminFeedback } from '@/components/admin/admin-cms-shared';

export interface ProductCategoriesPanelProps {
  categories: CmsCategoryItem[];
  onCategoriesChange: React.Dispatch<React.SetStateAction<CmsCategoryItem[]>>;
  onNotify: (feedback: AdminFeedback) => void;
  onSynced: () => void;
}

export function ProductCategoriesPanel({
  categories,
  onCategoriesChange,
  onNotify,
  onSynced,
}: ProductCategoriesPanelProps) {
  const [savingCategoryId, setSavingCategoryId] = useState<string | null>(null);
  const [isCreatingCategory, setIsCreatingCategory] = useState(false);
  const [isDeletingCategory, setIsDeletingCategory] = useState(false);
  const [newCatLabel, setNewCatLabel] = useState('');
  const [newCatDivision, setNewCatDivision] = useState<
    'FASHION_BOUTIQUE' | 'MTN_SERVICES'
  >('FASHION_BOUTIQUE');
  const [newCatDescription, setNewCatDescription] = useState('');
  const [categoryToDelete, setCategoryToDelete] =
    useState<CmsCategoryItem | null>(null);

  async function handleSaveCategory(cat: CmsCategoryItem) {
    if (!cat.label.trim()) {
      onNotify({ type: 'error', message: 'Category name cannot be empty.' });
      return;
    }
    setSavingCategoryId(cat.id);
    try {
      const res = await upsertCategoryCmsAction(cat);
      if (res.error) {
        onNotify({ type: 'error', message: res.error.message });
        return;
      }
      onCategoriesChange((prev) =>
        prev.map((c) => (c.id === res.data.id ? res.data : c))
      );
      onNotify({
        type: 'success',
        message: `Saved category "${res.data.label}". Storefront tabs updated.`,
      });
      onSynced();
    } catch {
      onNotify({
        type: 'error',
        message: 'Unable to save category right now. Please try again.',
      });
    } finally {
      setSavingCategoryId(null);
    }
  }

  async function handleCreateCategory(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = newCatLabel.trim();
    if (!trimmed) {
      onNotify({ type: 'error', message: 'Category name cannot be empty.' });
      return;
    }
    const generatedId = trimmed
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '');
    setIsCreatingCategory(true);
    try {
      const res = await upsertCategoryCmsAction({
        id: generatedId || `CAT_${Date.now()}`,
        label: trimmed,
        division: newCatDivision,
        description: newCatDescription.trim() || `${trimmed} catalog items.`,
        isActive: true,
      });
      if (res.error) {
        onNotify({ type: 'error', message: res.error.message });
        return;
      }
      onCategoriesChange((prev) => [...prev, res.data]);
      setNewCatLabel('');
      setNewCatDescription('');
      onNotify({
        type: 'success',
        message: `Created category "${res.data.label}".`,
      });
      onSynced();
    } catch {
      onNotify({
        type: 'error',
        message: 'Unable to create category right now. Please try again.',
      });
    } finally {
      setIsCreatingCategory(false);
    }
  }

  async function handleConfirmDeleteCategory() {
    if (!categoryToDelete) return;
    setIsDeletingCategory(true);
    try {
      const res = await deleteCategoryCmsAction({ id: categoryToDelete.id });
      if (res.error) {
        onNotify({ type: 'error', message: res.error.message });
        setCategoryToDelete(null);
        return;
      }
      const deletedLabel = categoryToDelete.label;
      const deletedId = categoryToDelete.id;
      onCategoriesChange((prev) => prev.filter((c) => c.id !== deletedId));
      onNotify({
        type: 'success',
        message: `Deleted category "${deletedLabel}".`,
      });
      setCategoryToDelete(null);
      onSynced();
    } catch {
      onNotify({
        type: 'error',
        message: 'Unable to delete category right now. Please try again.',
      });
    } finally {
      setIsDeletingCategory(false);
    }
  }

  return (
    <div className="space-y-5 rounded-lg border border-neutral-200 bg-white p-6">
      <div>
        <h2 className="text-base font-bold text-neutral-950">
          Storefront Categories ({categories.length})
        </h2>
        <p className="mt-1 text-xs text-neutral-500">
          Create, rename, or remove categories across Lifestyle Collections and
          Lifestyle Connectivity. For apartment categories, open the{' '}
          <Link
            href="/admin/stays"
            className="font-semibold text-neutral-950 underline"
          >
            Apartments CMS
          </Link>
          .
        </p>
      </div>

      <form
        onSubmit={handleCreateCategory}
        className="space-y-3 rounded-md border border-neutral-200 bg-neutral-50 p-4 text-xs"
      >
        <span className="block font-bold text-neutral-800">
          Create New Category
        </span>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
          <input
            type="text"
            aria-label="New category name"
            value={newCatLabel}
            onChange={(e) => setNewCatLabel(e.target.value)}
            placeholder="Category Name (e.g. Senator Wear)"
            className="rounded border border-neutral-300 bg-white px-3 py-2 sm:col-span-4"
          />
          <select
            aria-label="New category division"
            value={newCatDivision}
            onChange={(e) =>
              setNewCatDivision(
                e.target.value as 'FASHION_BOUTIQUE' | 'MTN_SERVICES'
              )
            }
            className="rounded border border-neutral-300 bg-white px-3 py-2 sm:col-span-3"
          >
            <option value="FASHION_BOUTIQUE">Lifestyle Collections</option>
            <option value="MTN_SERVICES">Lifestyle Connectivity</option>
          </select>
          <input
            type="text"
            aria-label="New category description"
            value={newCatDescription}
            onChange={(e) => setNewCatDescription(e.target.value)}
            placeholder="Description"
            className="rounded border border-neutral-300 bg-white px-3 py-2 sm:col-span-3"
          />
          <button
            type="submit"
            disabled={isCreatingCategory}
            className="inline-flex items-center justify-center gap-1 rounded bg-neutral-950 px-3 py-2 font-semibold text-white hover:bg-neutral-800 disabled:opacity-50 sm:col-span-2"
          >
            <Plus className="h-3.5 w-3.5" />
            {isCreatingCategory ? 'Adding...' : 'Add Category'}
          </button>
        </div>
      </form>

      <div className="divide-y divide-neutral-200">
        {categories.map((cat) => (
          <div
            key={cat.id}
            className="grid grid-cols-1 items-center gap-4 py-4 md:grid-cols-12"
          >
            <div className="md:col-span-2">
              <span className="inline-block rounded bg-neutral-100 px-2 py-1 font-mono text-[11px] font-semibold text-neutral-800">
                {cat.id}
              </span>
              <span className="mt-1 block text-[10px] text-neutral-500">
                {cat.division}
              </span>
            </div>

            <div className="md:col-span-3">
              <label className="block text-[11px] font-medium text-neutral-600">
                Display Label
              </label>
              <input
                type="text"
                value={cat.label}
                onChange={(e) =>
                  onCategoriesChange((prev) =>
                    prev.map((c) =>
                      c.id === cat.id ? { ...c, label: e.target.value } : c
                    )
                  )
                }
                className="mt-1 w-full rounded border border-neutral-300 px-2.5 py-1.5 text-xs font-semibold"
              />
            </div>

            <div className="md:col-span-4">
              <label className="block text-[11px] font-medium text-neutral-600">
                Category Description
              </label>
              <input
                type="text"
                value={cat.description}
                onChange={(e) =>
                  onCategoriesChange((prev) =>
                    prev.map((c) =>
                      c.id === cat.id
                        ? { ...c, description: e.target.value }
                        : c
                    )
                  )
                }
                className="mt-1 w-full rounded border border-neutral-300 px-2.5 py-1.5 text-xs"
              />
            </div>

            <div className="flex items-center justify-end gap-2 md:col-span-3">
              <label className="flex items-center gap-1.5 text-xs text-neutral-700">
                <input
                  type="checkbox"
                  checked={cat.isActive}
                  onChange={(e) =>
                    onCategoriesChange((prev) =>
                      prev.map((c) =>
                        c.id === cat.id
                          ? { ...c, isActive: e.target.checked }
                          : c
                      )
                    )
                  }
                />
                Active
              </label>

              <button
                type="button"
                disabled={savingCategoryId === cat.id}
                onClick={() => void handleSaveCategory(cat)}
                className="rounded bg-neutral-950 px-3 py-1.5 text-xs font-semibold text-white hover:bg-neutral-800 disabled:opacity-50"
              >
                {savingCategoryId === cat.id ? 'Saving...' : 'Save'}
              </button>
              <button
                type="button"
                onClick={() => setCategoryToDelete(cat)}
                className="rounded border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100"
              >
                Delete
              </button>
            </div>
          </div>
        ))}
      </div>

      {categoryToDelete ? (
        <div className="space-y-2 rounded-md border border-red-200 bg-red-50 p-4 text-xs">
          <p className="font-bold text-red-950">
            Delete category &ldquo;{categoryToDelete.label}&rdquo;? This cannot
            be undone.
          </p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              disabled={isDeletingCategory}
              onClick={() => setCategoryToDelete(null)}
              className="rounded border border-neutral-300 bg-white px-3 py-1 font-medium text-neutral-700 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={isDeletingCategory}
              onClick={() => void handleConfirmDeleteCategory()}
              className="rounded bg-red-600 px-3 py-1 font-semibold text-white disabled:opacity-50"
            >
              {isDeletingCategory ? 'Deleting...' : 'Confirm Delete'}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
