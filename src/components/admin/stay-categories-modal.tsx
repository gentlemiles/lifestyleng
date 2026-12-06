'use client';

import { useState } from 'react';
import { Pencil, Plus, Trash2, X } from 'lucide-react';
import type { StayCategoryItem, StayPropertyView } from '@/types';
import {
  deleteStayCategoryCmsAction,
  upsertStayCategoryCmsAction,
} from '@/server/actions/cms';
import type { AdminFeedback } from '@/components/admin/admin-cms-shared';

export interface StayCategoriesModalProps {
  isOpen: boolean;
  categories: StayCategoryItem[];
  properties: StayPropertyView[];
  onClose: () => void;
  onCategoryCreated: (category: StayCategoryItem) => void;
  onCategoryRenamed: (
    oldName: string,
    updatedCategory: StayCategoryItem
  ) => void;
  onCategoryDeleted: (
    deletedId: string,
    deletedName: string,
    reassignedCount: number,
    reassignedToCategory: string
  ) => void;
}

export function StayCategoriesModal({
  isOpen,
  categories,
  properties,
  onClose,
  onCategoryCreated,
  onCategoryRenamed,
  onCategoryDeleted,
}: StayCategoriesModalProps) {
  const [newCategoryName, setNewCategoryName] = useState('');
  const [newCategoryDesc, setNewCategoryDesc] = useState('');
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(
    null
  );
  const [editCategoryName, setEditCategoryName] = useState('');
  const [editCategoryDesc, setEditCategoryDesc] = useState('');
  const [categoryToDelete, setCategoryToDelete] =
    useState<StayCategoryItem | null>(null);
  const [reassignTargetName, setReassignTargetName] = useState('');
  const [categoryFeedback, setCategoryFeedback] =
    useState<AdminFeedback | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen) return null;

  function handleClose() {
    setCategoryToDelete(null);
    setEditingCategoryId(null);
    setCategoryFeedback(null);
    onClose();
  }

  async function handleCreateCategory(e: React.FormEvent) {
    e.preventDefault();
    setCategoryFeedback(null);
    const trimmed = newCategoryName.trim();
    if (!trimmed) {
      setCategoryFeedback({
        type: 'error',
        message: 'Category name cannot be empty.',
      });
      return;
    }
    if (
      categories.some(
        (c) => c.name.trim().toLowerCase() === trimmed.toLowerCase()
      )
    ) {
      setCategoryFeedback({
        type: 'error',
        message: `A category named "${trimmed}" already exists.`,
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await upsertStayCategoryCmsAction({
        name: trimmed,
        description: newCategoryDesc.trim(),
        isActive: true,
      });

      if (res.error) {
        setCategoryFeedback({ type: 'error', message: res.error.message });
        return;
      }

      onCategoryCreated(res.data.category);
      setNewCategoryName('');
      setNewCategoryDesc('');
      setCategoryFeedback({
        type: 'success',
        message: `Created category "${res.data.category.name}". Available in apartment dropdowns and storefront filters.`,
      });
    } catch {
      setCategoryFeedback({
        type: 'error',
        message: 'Unable to create category right now. Please try again.',
      });
    } finally {
      setIsSubmitting(false);
    }
  }

  function startEditingCategory(cat: StayCategoryItem) {
    setEditingCategoryId(cat.id);
    setEditCategoryName(cat.name);
    setEditCategoryDesc(cat.description);
    setCategoryFeedback(null);
  }

  async function handleUpdateCategory(cat: StayCategoryItem) {
    setCategoryFeedback(null);
    const trimmed = editCategoryName.trim();
    if (!trimmed) {
      setCategoryFeedback({
        type: 'error',
        message: 'Category name cannot be empty.',
      });
      return;
    }
    if (
      categories.some(
        (c) =>
          c.id !== cat.id &&
          c.name.trim().toLowerCase() === trimmed.toLowerCase()
      )
    ) {
      setCategoryFeedback({
        type: 'error',
        message: `A category named "${trimmed}" already exists.`,
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await upsertStayCategoryCmsAction({
        id: cat.id,
        name: trimmed,
        description: editCategoryDesc.trim(),
        isActive: cat.isActive,
      });

      if (res.error) {
        setCategoryFeedback({ type: 'error', message: res.error.message });
        return;
      }

      const updatedCat = res.data.category;
      onCategoryRenamed(cat.name, updatedCat);
      setEditingCategoryId(null);
      setCategoryFeedback({
        type: 'success',
        message:
          res.data.propagatedApartmentsCount > 0
            ? `Renamed to "${updatedCat.name}" and updated ${res.data.propagatedApartmentsCount} assigned apartment(s).`
            : `Updated category "${updatedCat.name}".`,
      });
    } catch {
      setCategoryFeedback({
        type: 'error',
        message: 'Unable to update category right now. Please try again.',
      });
    } finally {
      setIsSubmitting(false);
    }
  }

  function promptDeleteCategory(cat: StayCategoryItem) {
    setCategoryToDelete(cat);
    const fallback =
      categories.find((c) => c.id !== cat.id)?.name ?? 'Uncategorized';
    setReassignTargetName(fallback);
    setCategoryFeedback(null);
  }

  async function handleConfirmDeleteCategory() {
    if (!categoryToDelete) return;
    setIsSubmitting(true);
    try {
      const res = await deleteStayCategoryCmsAction({
        id: categoryToDelete.id,
        reassignToCategoryName: reassignTargetName,
      });

      if (res.error) {
        setCategoryFeedback({ type: 'error', message: res.error.message });
        setCategoryToDelete(null);
        return;
      }

      const deletedName = categoryToDelete.name;
      const { deletedId, reassignedApartmentsCount, reassignedToCategory } =
        res.data;

      onCategoryDeleted(
        deletedId,
        deletedName,
        reassignedApartmentsCount,
        reassignedToCategory
      );
      setCategoryToDelete(null);
      setCategoryFeedback({
        type: 'success',
        message:
          reassignedApartmentsCount > 0
            ? `Deleted category "${deletedName}" and reassigned ${reassignedApartmentsCount} apartment(s) to "${reassignedToCategory}".`
            : `Deleted category "${deletedName}".`,
      });
    } catch {
      setCategoryFeedback({
        type: 'error',
        message: 'Unable to delete category right now. Please try again.',
      });
    } finally {
      setIsSubmitting(false);
    }
  }

  const assignedCountForDelete = categoryToDelete
    ? properties.filter((p) => p.category === categoryToDelete.name).length
    : 0;
  const otherCategoriesForDelete = categoryToDelete
    ? categories.filter((c) => c.id !== categoryToDelete.id)
    : [];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="categories-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-4"
    >
      <div className="my-8 max-h-[90vh] w-full max-w-2xl space-y-5 overflow-y-auto rounded-lg border border-neutral-200 bg-white p-6 shadow-xl">
        <div className="flex items-center justify-between border-b border-neutral-200 pb-3">
          <div>
            <h2
              id="categories-modal-title"
              className="text-base font-bold text-neutral-950"
            >
              Apartment Categories ({categories.length})
            </h2>
            <p className="text-xs text-neutral-500">
              Create, rename, or remove apartment categories. Changes sync with
              apartment forms and storefront filters.
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close categories modal"
            className="text-neutral-500 hover:text-neutral-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {categoryFeedback ? (
          <div
            role="status"
            className={`rounded border px-3.5 py-2.5 text-xs font-medium ${
              categoryFeedback.type === 'success'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                : 'border-red-200 bg-red-50 text-red-900'
            }`}
          >
            {categoryFeedback.message}
          </div>
        ) : null}

        <form
          onSubmit={handleCreateCategory}
          className="space-y-3 rounded-md border border-neutral-200 bg-neutral-50 p-4 text-xs"
        >
          <span className="block font-bold text-neutral-800">
            Add New Category
          </span>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
            <input
              type="text"
              value={newCategoryName}
              onChange={(e) => setNewCategoryName(e.target.value)}
              placeholder="Category Name (e.g. Serviced Studio)"
              aria-label="New category name"
              className="rounded border border-neutral-300 bg-white px-3 py-2 sm:col-span-5"
            />
            <input
              type="text"
              value={newCategoryDesc}
              onChange={(e) => setNewCategoryDesc(e.target.value)}
              placeholder="Short description (optional)"
              aria-label="New category description"
              className="rounded border border-neutral-300 bg-white px-3 py-2 sm:col-span-5"
            />
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center justify-center gap-1 rounded bg-neutral-950 px-3 py-2 font-semibold text-white hover:bg-neutral-800 disabled:opacity-50 sm:col-span-2"
            >
              <Plus className="h-3.5 w-3.5" />
              Add
            </button>
          </div>
        </form>

        <div className="divide-y divide-neutral-200 rounded-md border border-neutral-200">
          {categories.map((cat) => {
            const assignedCount = properties.filter(
              (p) => p.category === cat.name
            ).length;
            const isEditingThis = editingCategoryId === cat.id;

            return (
              <div key={cat.id} className="p-3.5 text-xs">
                {isEditingThis ? (
                  <div className="space-y-2.5">
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <div>
                        <label className="block text-[11px] font-semibold text-neutral-600">
                          Category Name *
                        </label>
                        <input
                          type="text"
                          value={editCategoryName}
                          onChange={(e) => setEditCategoryName(e.target.value)}
                          className="mt-1 w-full rounded border border-neutral-300 px-2.5 py-1.5 font-semibold"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-neutral-600">
                          Description
                        </label>
                        <input
                          type="text"
                          value={editCategoryDesc}
                          onChange={(e) => setEditCategoryDesc(e.target.value)}
                          className="mt-1 w-full rounded border border-neutral-300 px-2.5 py-1.5"
                        />
                      </div>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] text-neutral-500">
                        Renaming updates {assignedCount} assigned apartment(s).
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingCategoryId(null)}
                          className="rounded border border-neutral-300 px-2.5 py-1 font-medium text-neutral-700"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={isSubmitting}
                          onClick={() => void handleUpdateCategory(cat)}
                          className="rounded bg-neutral-950 px-3 py-1 font-semibold text-white"
                        >
                          Save Rename
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-neutral-950">
                          {cat.name}
                        </span>
                        <span className="rounded bg-neutral-100 px-2 py-0.5 text-[10px] font-semibold text-neutral-700">
                          {assignedCount} apartment(s)
                        </span>
                      </div>
                      {cat.description ? (
                        <p className="mt-0.5 text-[11px] text-neutral-500">
                          {cat.description}
                        </p>
                      ) : null}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => startEditingCategory(cat)}
                        className="inline-flex items-center gap-1 rounded border border-neutral-300 px-2.5 py-1 text-[11px] font-semibold text-neutral-800 hover:bg-neutral-50"
                      >
                        <Pencil className="h-3 w-3" />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => promptDeleteCategory(cat)}
                        className="inline-flex items-center gap-1 rounded border border-red-200 bg-red-50 px-2.5 py-1 text-[11px] font-semibold text-red-700 hover:bg-red-100"
                      >
                        <Trash2 className="h-3 w-3" />
                        Delete
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {categoryToDelete ? (
          <div className="space-y-3 rounded-md border border-red-200 bg-red-50 p-4 text-xs">
            <h3 className="font-bold text-red-950">
              Delete Category &ldquo;{categoryToDelete.name}&rdquo;?
            </h3>
            {assignedCountForDelete > 0 ? (
              <div className="space-y-2 text-red-900">
                <p>
                  <strong>{assignedCountForDelete} apartment(s)</strong> are
                  currently assigned to{' '}
                  <strong>{categoryToDelete.name}</strong>. Choose a category
                  below to reassign them before deletion:
                </p>
                <select
                  value={reassignTargetName}
                  onChange={(e) => setReassignTargetName(e.target.value)}
                  className="w-full rounded border border-red-300 bg-white px-3 py-1.5 font-semibold text-neutral-900"
                >
                  {otherCategoriesForDelete.map((c) => (
                    <option key={c.id} value={c.name}>
                      Reassign to: {c.name}
                    </option>
                  ))}
                  <option value="Uncategorized">
                    Reassign to: Uncategorized
                  </option>
                </select>
              </div>
            ) : (
              <p className="text-red-900">
                No apartments are currently assigned to this category. This
                action cannot be undone.
              </p>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCategoryToDelete(null)}
                className="rounded border border-neutral-300 bg-white px-3 py-1.5 font-medium text-neutral-700"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => void handleConfirmDeleteCategory()}
                className="rounded bg-red-600 px-3.5 py-1.5 font-semibold text-white hover:bg-red-700"
              >
                {isSubmitting ? 'Deleting...' : 'Confirm Delete'}
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
