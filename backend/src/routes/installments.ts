import { Router, Response } from 'express';
import { z } from 'zod';
import { randomUUID } from 'crypto';
import { prisma } from '../prisma';
import { authMiddleware, AuthenticatedRequest } from '../middlewares/auth';

const router = Router();

let installmentsTableEnsured = false;

export async function ensureInstallmentsTable(): Promise<void> {
  if (installmentsTableEnsured) return;
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "HouseCreditInstallment" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "planGroupId" TEXT NOT NULL,
      "sourceType" TEXT NOT NULL DEFAULT 'SERVICE_ORDER',
      "orderId" TEXT,
      "extraServiceId" TEXT,
      "customerName" TEXT NOT NULL,
      "customerPhone" TEXT,
      "vehiclePlate" TEXT,
      "vehicleModel" TEXT,
      "description" TEXT NOT NULL,
      "installmentNumber" INTEGER NOT NULL,
      "totalInstallments" INTEGER NOT NULL,
      "amount" DOUBLE PRECISION NOT NULL,
      "dueDate" TIMESTAMP(3) NOT NULL,
      "status" TEXT NOT NULL DEFAULT 'PENDENTE',
      "paidAt" TIMESTAMP(3),
      "paidMethod" TEXT,
      "notes" TEXT,
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);
  await prisma.$executeRawUnsafe(`
    CREATE INDEX IF NOT EXISTS "HouseCreditInstallment_orderId_idx" ON "HouseCreditInstallment" ("orderId")
  `);
  await prisma.$executeRawUnsafe(`
    CREATE INDEX IF NOT EXISTS "HouseCreditInstallment_extraServiceId_idx" ON "HouseCreditInstallment" ("extraServiceId")
  `);
  installmentsTableEnsured = true;
}

function parseLocalDateMidday(dateInput?: string | Date | null): Date {
  if (!dateInput) {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12, 0, 0, 0);
  }
  if (dateInput instanceof Date) return dateInput;
  const raw = String(dateInput).trim();
  const match = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) {
    const [, y, m, d] = match;
    return new Date(Number(y), Number(m) - 1, Number(d), 12, 0, 0, 0);
  }
  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
}

export function splitInstallmentAmounts(total: number, count: number): number[] {
  const n = Math.max(1, Math.floor(count));
  const totalCents = Math.round(total * 100);
  const baseCents = Math.floor(totalCents / n);
  const remainder = totalCents - baseCents * n;
  const result: number[] = [];
  for (let i = 0; i < n; i++) {
    // Última parcela absorve eventual diferença de centavos
    const cents = i === n - 1 ? baseCents + remainder : baseCents;
    result.push(cents / 100);
  }
  return result;
}

export interface CreatePlanInput {
  sourceType: 'SERVICE_ORDER' | 'EXTRA_SERVICE';
  orderId?: string | null;
  extraServiceId?: string | null;
  customerName: string;
  customerPhone?: string | null;
  vehiclePlate?: string | null;
  vehicleModel?: string | null;
  description: string;
  totalAmount: number;
  installmentsCount: number;
  intervalDays?: number;
  firstDueDate?: string | Date | null;
  firstPaidNow?: boolean;
  firstPaidMethod?: string | null;
  notes?: string | null;
}

export async function createOrReplaceInstallmentPlan(input: CreatePlanInput) {
  await ensureInstallmentsTable();

  if (input.orderId) {
    await prisma.$executeRawUnsafe(
      `DELETE FROM "HouseCreditInstallment" WHERE "orderId" = $1`,
      input.orderId
    );
  }
  if (input.extraServiceId) {
    await prisma.$executeRawUnsafe(
      `DELETE FROM "HouseCreditInstallment" WHERE "extraServiceId" = $1`,
      input.extraServiceId
    );
  }

  const count = Math.max(1, Math.min(24, Math.floor(input.installmentsCount || 1)));
  const interval = Math.max(1, Math.floor(input.intervalDays || 30));
  const baseDate = parseLocalDateMidday(input.firstDueDate);
  const amounts = splitInstallmentAmounts(input.totalAmount, count);
  const planGroupId = randomUUID();

  const createdRows: any[] = [];
  for (let i = 0; i < count; i++) {
    const id = randomUUID();
    const due = new Date(
      baseDate.getFullYear(),
      baseDate.getMonth(),
      baseDate.getDate() + i * interval,
      12,
      0,
      0,
      0
    );
    const isPaidNow = i === 0 && Boolean(input.firstPaidNow);
    const status = isPaidNow ? 'PAGO' : 'PENDENTE';
    const paidAt = isPaidNow ? new Date() : null;
    const paidMethod = isPaidNow ? input.firstPaidMethod || 'PIX' : null;

    await prisma.$executeRawUnsafe(
      `INSERT INTO "HouseCreditInstallment" (
        "id", "planGroupId", "sourceType", "orderId", "extraServiceId",
        "customerName", "customerPhone", "vehiclePlate", "vehicleModel",
        "description", "installmentNumber", "totalInstallments", "amount",
        "dueDate", "status", "paidAt", "paidMethod", "notes", "createdAt", "updatedAt"
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,NOW(),NOW())`,
      id,
      planGroupId,
      input.sourceType,
      input.orderId || null,
      input.extraServiceId || null,
      input.customerName,
      input.customerPhone || null,
      input.vehiclePlate || null,
      input.vehicleModel || null,
      input.description,
      i + 1,
      count,
      amounts[i],
      due,
      status,
      paidAt,
      paidMethod,
      input.notes || null
    );
    createdRows.push({
      id,
      installmentNumber: i + 1,
      totalInstallments: count,
      amount: amounts[i],
      dueDate: due,
      status,
      paidAt,
      paidMethod,
    });
  }

  await syncParentPaymentStatus(input.orderId || null, input.extraServiceId || null);
  return createdRows;
}

export async function syncParentPaymentStatus(
  orderId?: string | null,
  extraServiceId?: string | null
) {
  await ensureInstallmentsTable();

  if (orderId) {
    const rows = await prisma.$queryRawUnsafe<any[]>(
      `SELECT "status", "amount" FROM "HouseCreditInstallment" WHERE "orderId" = $1`,
      orderId
    );
    if (rows.length > 0) {
      const paidCount = rows.filter((r) => r.status === 'PAGO').length;
      const nextStatus =
        paidCount === rows.length ? 'PAGO' : paidCount > 0 ? 'PARCIAL' : 'PENDENTE';
      await prisma.serviceOrder.update({
        where: { id: orderId },
        data: { paymentStatus: nextStatus, paymentMethod: 'CREDIARIO' },
      });
    }
  }

  if (extraServiceId) {
    const rows = await prisma.$queryRawUnsafe<any[]>(
      `SELECT "status" FROM "HouseCreditInstallment" WHERE "extraServiceId" = $1`,
      extraServiceId
    );
    if (rows.length > 0) {
      const allPaid = rows.every((r) => r.status === 'PAGO');
      await prisma.$executeRawUnsafe(
        `UPDATE "ExtraServiceOrder" SET "paymentStatus" = $1, "paymentMethod" = 'CREDIARIO', "updatedAt" = NOW() WHERE "id" = $2`,
        allPaid ? 'PAGO' : 'PENDENTE',
        extraServiceId
      );
    }
  }
}

export async function getInstallmentsByOrderId(orderId: string) {
  await ensureInstallmentsTable();
  return prisma.$queryRawUnsafe<any[]>(
    `SELECT * FROM "HouseCreditInstallment"
     WHERE "orderId" = $1
     ORDER BY "installmentNumber" ASC`,
    orderId
  );
}

export async function computeOrdersPaidAndPending(
  orders: { id?: string; finalTotal: number; paymentStatus: string; status?: string }[]
): Promise<{ paid: number; pending: number }> {
  await ensureInstallmentsTable();
  const valid = orders.filter((o) => o.status !== 'CANCELADO' && o.paymentStatus !== 'CANCELADO');
  let paid = 0;
  let pending = 0;
  const partialOrders = valid.filter((o) => o.paymentStatus === 'PARCIAL' && o.id);

  const partialPaidMap = new Map<string, number>();
  if (partialOrders.length > 0) {
    const ids = partialOrders.map((o) => o.id!);
    const instRows = await prisma.$queryRawUnsafe<any[]>(
      `SELECT "orderId", COALESCE(SUM("amount"), 0)::float AS paid_sum
       FROM "HouseCreditInstallment"
       WHERE "orderId" = ANY($1) AND "status" = 'PAGO'
       GROUP BY "orderId"`,
      ids
    );
    for (const r of instRows) {
      partialPaidMap.set(r.orderId, Number(r.paid_sum || 0));
    }
  }

  for (const o of valid) {
    const total = Number(o.finalTotal || 0);
    if (o.paymentStatus === 'PAGO') {
      paid += total;
    } else if (o.paymentStatus === 'PARCIAL' && o.id) {
      const p = Math.min(total, partialPaidMap.get(o.id) || 0);
      paid += p;
      pending += Math.max(0, total - p);
    } else {
      pending += total;
    }
  }

  return { paid, pending };
}

// GET /api/installments
router.get('/', authMiddleware, async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    await ensureInstallmentsTable();
    const search = String(req.query.search || '').trim().toLowerCase();
    const status = String(req.query.status || 'ALL').toUpperCase();

    const rows = await prisma.$queryRawUnsafe<any[]>(
      `SELECT * FROM "HouseCreditInstallment"
       ORDER BY "dueDate" ASC, "installmentNumber" ASC`
    );

    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    const enriched = rows.map((r) => {
      const due = new Date(r.dueDate);
      const isOverdue = r.status !== 'PAGO' && due.getTime() < todayStart.getTime();
      return { ...r, isOverdue };
    });

    const filtered = enriched.filter((r) => {
      if (status === 'PENDENTE' && r.status === 'PAGO') return false;
      if (status === 'PAGO' && r.status !== 'PAGO') return false;
      if (status === 'VENCIDAS' && !r.isOverdue) return false;
      if (search) {
        const hit =
          (r.customerName || '').toLowerCase().includes(search) ||
          (r.vehiclePlate || '').toLowerCase().includes(search) ||
          (r.vehicleModel || '').toLowerCase().includes(search) ||
          (r.description || '').toLowerCase().includes(search);
        if (!hit) return false;
      }
      return true;
    });

    const totalReceivable = enriched
      .filter((r) => r.status !== 'PAGO')
      .reduce((acc, r) => acc + Number(r.amount || 0), 0);
    const overdueTotal = enriched
      .filter((r) => r.isOverdue)
      .reduce((acc, r) => acc + Number(r.amount || 0), 0);
    const paidTotal = enriched
      .filter((r) => r.status === 'PAGO')
      .reduce((acc, r) => acc + Number(r.amount || 0), 0);

    res.json({
      items: filtered,
      summary: {
        totalReceivable,
        overdueTotal,
        paidTotal,
        pendingCount: enriched.filter((r) => r.status !== 'PAGO').length,
        overdueCount: enriched.filter((r) => r.isOverdue).length,
      },
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/installments/by-order/:orderId
router.get('/by-order/:orderId', authMiddleware, async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const items = await getInstallmentsByOrderId(String(req.params.orderId));
    res.json(items);
  } catch (err) {
    next(err);
  }
});

// POST /api/installments/plan - Gera ou refaz carnê/crediário para uma O.S. existente
router.post('/plan', authMiddleware, async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const schema = z.object({
      orderId: z.string().min(1),
      installmentsCount: z.number().int().min(1).max(24),
      intervalDays: z.number().int().min(1).max(90).optional().default(30),
      firstDueDate: z.string().optional(),
      firstPaidNow: z.boolean().optional().default(false),
      firstPaidMethod: z.string().optional().default('PIX'),
      notes: z.string().optional(),
    });
    const parsed = schema.parse(req.body);

    const order = await prisma.serviceOrder.findUnique({
      where: { id: parsed.orderId },
      include: {
        customer: true,
        vehicle: true,
        items: { include: { service: true } },
      },
    });
    if (!order) {
      res.status(404).json({ error: 'Ordem de serviço não encontrada.' });
      return;
    }

    const created = await createOrReplaceInstallmentPlan({
      sourceType: 'SERVICE_ORDER',
      orderId: order.id,
      customerName: order.customer.name,
      customerPhone: order.customer.phone,
      vehiclePlate: order.vehicle.plate,
      vehicleModel: `${order.vehicle.brand} ${order.vehicle.model}`.trim(),
      description: `O.S. #${order.orderNumber} — ${order.items.map((i) => i.service.name).join(', ')}`,
      totalAmount: order.finalTotal,
      installmentsCount: parsed.installmentsCount,
      intervalDays: parsed.intervalDays,
      firstDueDate: parsed.firstDueDate,
      firstPaidNow: parsed.firstPaidNow,
      firstPaidMethod: parsed.firstPaidMethod,
      notes: parsed.notes,
    });

    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
});

// PATCH /api/installments/:id/pay - Dar baixa (ou estornar) uma parcela individual
router.patch('/:id/pay', authMiddleware, async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    await ensureInstallmentsTable();
    const { id } = req.params;
    const { paidMethod, revert } = z
      .object({
        paidMethod: z.string().optional().default('PIX'),
        revert: z.boolean().optional().default(false),
      })
      .parse(req.body || {});

    const [existing] = await prisma.$queryRawUnsafe<any[]>(
      `SELECT * FROM "HouseCreditInstallment" WHERE "id" = $1`,
      id
    );
    if (!existing) {
      res.status(404).json({ error: 'Parcela não encontrada.' });
      return;
    }

    if (revert) {
      await prisma.$executeRawUnsafe(
        `UPDATE "HouseCreditInstallment"
         SET "status" = 'PENDENTE', "paidAt" = NULL, "paidMethod" = NULL, "updatedAt" = NOW()
         WHERE "id" = $1`,
        id
      );
    } else {
      await prisma.$executeRawUnsafe(
        `UPDATE "HouseCreditInstallment"
         SET "status" = 'PAGO', "paidAt" = NOW(), "paidMethod" = $1, "updatedAt" = NOW()
         WHERE "id" = $2`,
        paidMethod || 'PIX',
        id
      );
    }

    await syncParentPaymentStatus(existing.orderId, existing.extraServiceId);

    const [updated] = await prisma.$queryRawUnsafe<any[]>(
      `SELECT * FROM "HouseCreditInstallment" WHERE "id" = $1`,
      id
    );
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

export default router;
