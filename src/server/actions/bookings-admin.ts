'use server';

import { revalidatePath, revalidateTag } from 'next/cache';
import {
  cmsCarHireBookingStatusSchema,
  cmsDeleteStayManualBlockSchema,
  cmsStayBookingDecisionSchema,
  cmsStayManualBlockSchema,
  cmsUpsertStayCarBundleSchema,
  type ActionResponse,
} from '@/lib/validations/contracts';
import { getAdminSession } from '@/server/auth/guards';
import {
  invalidateCmsStoreCache,
  mutateCmsStoreAtomic,
} from '@/server/services/cms-store';
import {
  addManualStayBlockAdmin,
  approveStayBookingAdmin,
  rejectOrCancelStayBookingAdmin,
  removeManualStayBlockAdmin,
  updateCarHireBookingStatusAdmin,
} from '@/server/services/booking-service';
import type {
  CarHireBookingRecord,
  StayBookingRecord,
  StayCarBundleOfferConfig,
  StayManualBlockRecord,
} from '@/types';

const UNAUTHORIZED_RESPONSE = {
  data: null,
  error: {
    code: 'ERR_UNAUTHORIZED' as const,
    message: 'Admin authentication required. Please sign in at /admin/login.',
  },
};

async function verifyAdminAuthorized(): Promise<boolean> {
  const session = await getAdminSession();
  return Boolean(
    session && (session.role === 'ADMIN' || session.role === 'SUPER_ADMIN')
  );
}

function revalidateBookingRoutes(): void {
  invalidateCmsStoreCache();
  try {
    revalidatePath('/');
    revalidatePath('/stays');
    revalidatePath('/stays/[slug]', 'page');
    revalidatePath('/car-hire');
    revalidatePath('/car-hire/[slug]', 'page');
    revalidatePath('/booking-form');
    revalidatePath('/admin/stays');
    revalidatePath('/admin/logistics');
    revalidateTag('cms-state');
    revalidateTag('catalog');
    revalidateTag('stays-availability');
    revalidateTag('admin-car-hire');
  } catch {
    // No-op outside Next.js request context
  }
}

export async function approveStayBookingCmsAction(
  rawInput: unknown
): Promise<ActionResponse<StayBookingRecord>> {
  if (!(await verifyAdminAuthorized())) {
    return UNAUTHORIZED_RESPONSE;
  }

  const parsed = cmsStayBookingDecisionSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      data: null,
      error: {
        code: 'ERR_VALIDATION_FAILED',
        message: 'Booking ID is required.',
      },
    };
  }

  const res = await approveStayBookingAdmin(parsed.data.bookingId);
  if (!res.ok) {
    return {
      data: null,
      error: {
        code: res.code,
        message: res.message,
      },
    };
  }

  revalidateBookingRoutes();
  return { data: res.booking, error: null };
}

export async function rejectStayBookingCmsAction(
  rawInput: unknown
): Promise<ActionResponse<StayBookingRecord>> {
  if (!(await verifyAdminAuthorized())) {
    return UNAUTHORIZED_RESPONSE;
  }

  const parsed = cmsStayBookingDecisionSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      data: null,
      error: {
        code: 'ERR_VALIDATION_FAILED',
        message: 'Booking ID is required.',
      },
    };
  }

  const res = await rejectOrCancelStayBookingAdmin(parsed.data.bookingId);
  if (!res.ok) {
    return {
      data: null,
      error: {
        code: res.code,
        message: res.message,
      },
    };
  }

  revalidateBookingRoutes();
  return { data: res.booking, error: null };
}

export async function addManualStayBlockCmsAction(
  rawInput: unknown
): Promise<ActionResponse<StayManualBlockRecord>> {
  if (!(await verifyAdminAuthorized())) {
    return UNAUTHORIZED_RESPONSE;
  }

  const parsed = cmsStayManualBlockSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      data: null,
      error: {
        code: 'ERR_VALIDATION_FAILED',
        message:
          parsed.error.issues[0]?.message ?? 'Invalid manual block inputs.',
        fieldErrors: parsed.error.flatten().fieldErrors,
      },
    };
  }

  const res = await addManualStayBlockAdmin(parsed.data);
  if (!res.ok) {
    return {
      data: null,
      error: {
        code: res.code,
        message: res.message,
      },
    };
  }

  revalidateBookingRoutes();
  return { data: res.block, error: null };
}

export async function removeManualStayBlockCmsAction(
  rawInput: unknown
): Promise<ActionResponse<{ removedId: string }>> {
  if (!(await verifyAdminAuthorized())) {
    return UNAUTHORIZED_RESPONSE;
  }

  const parsed = cmsDeleteStayManualBlockSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      data: null,
      error: {
        code: 'ERR_VALIDATION_FAILED',
        message: 'Block ID is required.',
      },
    };
  }

  const res = await removeManualStayBlockAdmin(parsed.data);
  revalidateBookingRoutes();
  return { data: { removedId: res.removedId }, error: null };
}

export async function upsertStayCarBundleCmsAction(
  rawInput: unknown
): Promise<ActionResponse<StayCarBundleOfferConfig>> {
  if (!(await verifyAdminAuthorized())) {
    return UNAUTHORIZED_RESPONSE;
  }

  const parsed = cmsUpsertStayCarBundleSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      data: null,
      error: {
        code: 'ERR_VALIDATION_FAILED',
        message:
          parsed.error.issues[0]?.message ??
          'Please check the Stay + Car Bundle offer fields.',
        fieldErrors: parsed.error.flatten().fieldErrors,
      },
    };
  }

  const nextOffer: StayCarBundleOfferConfig = {
    enabled: parsed.data.enabled,
    badgeLabel: parsed.data.badgeLabel,
    headline: parsed.data.headline,
    subtext: parsed.data.subtext,
    discountType: parsed.data.discountType,
    discountValue:
      parsed.data.discountType === 'label_only' ? 0 : parsed.data.discountValue,
  };

  await mutateCmsStoreAtomic((store) => {
    store.stayCarBundle = nextOffer;
  });

  revalidateBookingRoutes();
  return { data: nextOffer, error: null };
}

export async function updateCarHireBookingStatusCmsAction(
  rawInput: unknown
): Promise<ActionResponse<CarHireBookingRecord>> {
  if (!(await verifyAdminAuthorized())) {
    return UNAUTHORIZED_RESPONSE;
  }

  const parsed = cmsCarHireBookingStatusSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      data: null,
      error: {
        code: 'ERR_VALIDATION_FAILED',
        message: 'Invalid car hire booking status payload.',
      },
    };
  }

  const res = await updateCarHireBookingStatusAdmin(
    parsed.data.bookingId,
    parsed.data.status
  );
  if (!res.ok) {
    return {
      data: null,
      error: {
        code: res.code,
        message: res.message,
      },
    };
  }

  revalidateBookingRoutes();
  return { data: res.booking, error: null };
}
