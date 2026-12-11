import { NextResponse } from 'next/server';
import { inventoryLevels, orderItems, orders } from '@/lib/db/schema';
import { and, eq, lt, sql } from 'drizzle-orm';
import { isPostgresPersistenceEnabled } from '@/server/services/cms-store';
import { releaseExpiredStayHolds } from '@/server/services/booking-service';

export const dynamic = 'force-dynamic';

export async function GET(req: Request): Promise<NextResponse> {
  const { env } = await import('@/env');

  const authHeader = req.headers.get('authorization');
  if (authHeader !== `Bearer ${env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const now = new Date();
  let releasedOrdersCount = 0;

  if (isPostgresPersistenceEnabled()) {
    const { db } = await import('@/lib/db');
    await db.transaction(async (tx) => {
      const expiredOrders = await tx
        .select()
        .from(orders)
        .where(
          and(
            eq(orders.status, 'PENDING_PAYMENT'),
            lt(orders.reservationExpiresAt, now)
          )
        )
        .for('update', { skipLocked: true });

      for (const order of expiredOrders) {
        const items = await tx
          .select()
          .from(orderItems)
          .where(eq(orderItems.orderId, order.id));

        for (const item of items) {
          await tx
            .update(inventoryLevels)
            .set({
              availableStock: sql`${inventoryLevels.availableStock} + ${item.quantity}`,
              reservedStock: sql`GREATEST(0, ${inventoryLevels.reservedStock} - ${item.quantity})`,
              updatedAt: new Date(),
            })
            .where(eq(inventoryLevels.variantId, item.variantId));
        }

        await tx
          .update(orders)
          .set({ status: 'CANCELLED', updatedAt: new Date() })
          .where(eq(orders.id, order.id));

        releasedOrdersCount += 1;
      }
    });
  }

  const { releasedStayHolds } = await releaseExpiredStayHolds(now);

  return NextResponse.json({
    ok: true,
    releasedOrdersCount,
    releasedStayHolds,
    sweptAt: now.toISOString(),
  });
}
