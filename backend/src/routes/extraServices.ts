import { Router, Response } from 'express';
import { z } from 'zod';
import { randomUUID } from 'crypto';
import { prisma } from '../prisma';
import { authMiddleware, AuthenticatedRequest } from '../middlewares/auth';
import { createOrReplaceInstallmentPlan, ensureInstallmentsTable } from './installments';

const router = Router();

export const EXTRA_SERVICE_CATEGORIES = [
  { id: 'PINTURA_LATARIA', label: 'Pintura de Lataria', icon: 'format_paint', color: '#F59E0B' },
  { id: 'ADESIVAGEM', label: 'Adesivagem / Envelopamento', icon: 'style', color: '#8B5CF6' },
  { id: 'TROCA_LAMPADAS', label: 'Troca de Lâmpadas', icon: 'lightbulb', color: '#EAB308' },
  { id: 'ELETRICA', label: 'Elétrica do Veículo', icon: 'electric_bolt', color: '#06B6D4' },
  { id: 'FUNILARIA', label: 'Funilaria / Martelinho', icon: 'handyman', color: '#EC4899' },
  { id: 'ACESSORIOS', label: 'Instalação de Acessórios', icon: 'settings_input_component', color: '#3B82F6' },
  { id: 'OUTROS', label: 'Outros Serviços', icon: 'build_circle', color: '#10B981' },
] as const;

let tableEnsured = false;

export async function ensureExtraServicesTable(): Promise<void> {
  if (tableEnsured) return;
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "ExtraServiceOrder" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "serviceDate" TIMESTAMP(3) NOT NULL,
      "category" TEXT NOT NULL,
      "description" TEXT NOT NULL,
      "customerName" TEXT,
      "vehiclePlate" TEXT,
      "vehicleModel" TEXT,
      "costValue" DOUBLE PRECISION NOT NULL DEFAULT 0,
      "saleValue" DOUBLE PRECISION NOT NULL DEFAULT 0,
      "laborValue" DOUBLE PRECISION NOT NULL DEFAULT 0,
      "laborType" TEXT NOT NULL DEFAULT 'RECEITA',
      "totalCharged" DOUBLE PRECISION NOT NULL DEFAULT 0,
      "profitValue" DOUBLE PRECISION NOT NULL DEFAULT 0,
      "paymentStatus" TEXT NOT NULL DEFAULT 'PAGO',
      "paymentMethod" TEXT DEFAULT 'PIX',
      "notes" TEXT,
      "itemsJson" TEXT,
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);
  await prisma.$executeRawUnsafe(`
    ALTER TABLE "ExtraServiceOrder" ADD COLUMN IF NOT EXISTS "itemsJson" TEXT
  `);
  await prisma.$executeRawUnsafe(`
    ALTER TABLE "ExtraServiceOrder" ADD COLUMN IF NOT EXISTS "linkedOrderId" TEXT
  `);
  await prisma.$executeRawUnsafe(`
    ALTER TABLE "ExtraServiceOrder" ADD COLUMN IF NOT EXISTS "linkedOrderNumber" TEXT
  `);
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "ExtraServiceCategory" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "label" TEXT NOT NULL,
      "icon" TEXT NOT NULL DEFAULT 'build_circle',
      "color" TEXT NOT NULL DEFAULT '#FEBA31',
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);
  tableEnsured = true;
}

export async function getAllCategories() {
  await ensureExtraServicesTable();
  const custom = await prisma.$queryRawUnsafe<any[]>(
    `SELECT "id", "label", "icon", "color" FROM "ExtraServiceCategory" ORDER BY "createdAt" ASC`
  );
  const map = new Map<string, { id: string; label: string; icon: string; color: string }>();
  EXTRA_SERVICE_CATEGORIES.forEach((c) => map.set(c.id, { ...c }));
  custom.forEach((c) => {
    if (!map.has(c.id)) {
      map.set(c.id, { id: c.id, label: c.label, icon: c.icon || 'build_circle', color: c.color || '#FEBA31' });
    }
  });
  return Array.from(map.values());
}

export function parseLocalDateMidday(dateInput: string | Date): Date {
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

function getDateRange(query: {
  month?: string;
  year?: string;
  startDate?: string;
  endDate?: string;
  period?: string;
}): { startDate: Date; endDate: Date; periodLabel: string } {
  const now = new Date();

  if (query.startDate && query.endDate) {
    const [sy, sm, sd] = query.startDate.split('-').map(Number);
    const [ey, em, ed] = query.endDate.split('-').map(Number);
    return {
      startDate: new Date(sy, sm - 1, sd, 0, 0, 0, 0),
      endDate: new Date(ey, em - 1, ed, 23, 59, 59, 999),
      periodLabel: `${query.startDate} a ${query.endDate}`,
    };
  }

  if (query.month && query.year) {
    const m = parseInt(query.month, 10);
    const y = parseInt(query.year, 10);
    const lastDay = new Date(y, m, 0).getDate();
    const monthNames = [
      'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
      'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
    ];
    return {
      startDate: new Date(y, m - 1, 1, 0, 0, 0, 0),
      endDate: new Date(y, m - 1, lastDay, 23, 59, 59, 999),
      periodLabel: `${monthNames[m - 1]} de ${y}`,
    };
  }

  const period = query.period || 'month';
  if (period === 'today') {
    return {
      startDate: new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0),
      endDate: new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999),
      periodLabel: 'Hoje',
    };
  }
  if (period === '7d') {
    return { startDate: new Date(now.getTime() - 7 * 86400000), endDate: now, periodLabel: 'Últimos 7 dias' };
  }
  if (period === '30d') {
    return { startDate: new Date(now.getTime() - 30 * 86400000), endDate: now, periodLabel: 'Últimos 30 dias' };
  }
  if (period === 'all') {
    return { startDate: new Date(2024, 0, 1), endDate: now, periodLabel: 'Todo o histórico' };
  }

  const y = now.getFullYear();
  const m = now.getMonth();
  const lastDay = new Date(y, m + 1, 0).getDate();
  const monthNames = [
    'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
    'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
  ];
  return {
    startDate: new Date(y, m, 1, 0, 0, 0, 0),
    endDate: new Date(y, m, lastDay, 23, 59, 59, 999),
    periodLabel: `${monthNames[m]} de ${y}`,
  };
}

function computeTotals(costValue: number, saleValue: number, laborValue: number, laborType: 'RECEITA' | 'CUSTO') {
  if (laborType === 'CUSTO') {
    const totalCharged = saleValue;
    const profitValue = saleValue - costValue - laborValue;
    return { totalCharged, profitValue };
  }
  const totalCharged = costValue + saleValue + laborValue;
  const profitValue = saleValue + laborValue;
  return { totalCharged, profitValue };
}

export function parseServiceItems(row: any): any[] {
  if (row.itemsJson) {
    try {
      const parsed = JSON.parse(row.itemsJson);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    } catch {
      // ignore invalid json
    }
  }
  return [
    {
      category: row.category,
      description: row.description,
      costValue: Number(row.costValue || 0),
      saleValue: Number(row.saleValue || 0),
      laborValue: Number(row.laborValue || 0),
      laborType: row.laborType === 'CUSTO' ? 'CUSTO' : 'RECEITA',
      totalCharged: Number(row.totalCharged || 0),
      profitValue: Number(row.profitValue || 0),
    },
  ];
}

const serviceItemSchema = z.object({
  category: z.string().trim().min(2),
  categoryLabel: z.string().trim().optional(),
  description: z.string().trim().min(1, 'Informe a descrição do serviço').max(250),
  costValue: z.number().min(0).default(0),
  saleValue: z.number().min(0).default(0),
  laborValue: z.number().min(0).default(0),
  laborType: z.enum(['RECEITA', 'CUSTO']).default('RECEITA'),
});

const extraServiceSchema = z.object({
  serviceDate: z.string().or(z.date()),
  category: z.string().trim().min(2).optional().default('OUTROS'),
  description: z.string().trim().max(500).optional().default(''),
  customerName: z.string().trim().nullable().optional(),
  vehiclePlate: z.string().trim().nullable().optional(),
  vehicleModel: z.string().trim().nullable().optional(),
  costValue: z.number().min(0).optional().default(0),
  saleValue: z.number().min(0).optional().default(0),
  laborValue: z.number().min(0).optional().default(0),
  laborType: z.enum(['RECEITA', 'CUSTO']).optional().default('RECEITA'),
  items: z.array(serviceItemSchema).optional(),
  paymentStatus: z.enum(['PAGO', 'PENDENTE']).default('PAGO'),
  paymentMethod: z.string().nullable().optional().default('PIX'),
  notes: z.string().trim().nullable().optional(),
  linkedOrderId: z.string().trim().nullable().optional(),
  linkedOrderNumber: z.string().trim().nullable().optional(),
  installmentPlan: z
    .object({
      installmentsCount: z.number().int().min(1).max(24).default(1),
      intervalDays: z.number().int().min(1).max(90).optional().default(30),
      firstDueDate: z.string().optional(),
      firstPaidNow: z.boolean().optional().default(false),
      firstPaidMethod: z.string().optional().default('PIX'),
    })
    .optional(),
});

// GET /api/extra-services/categories
router.get('/categories', authMiddleware, async (_req, res, next) => {
  try {
    const all = await getAllCategories();
    res.json(all);
  } catch (err) {
    next(err);
  }
});

// POST /api/extra-services/categories - Criar novo tipo de serviço personalizado
router.post('/categories', authMiddleware, async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    await ensureExtraServicesTable();
    const { label, color, icon } = z
      .object({
        label: z.string().trim().min(2, 'Informe o nome do tipo de serviço').max(60),
        color: z.string().optional().default('#FEBA31'),
        icon: z.string().optional().default('build_circle'),
      })
      .parse(req.body);

    const slug = label
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, '_')
      .replace(/^_|_$/g, '');

    const id = slug || `CAT_${Date.now()}`;
    await prisma.$executeRawUnsafe(
      `INSERT INTO "ExtraServiceCategory" ("id", "label", "icon", "color", "createdAt")
       VALUES ($1, $2, $3, $4, NOW())
       ON CONFLICT ("id") DO UPDATE SET "label" = EXCLUDED."label"`,
      id,
      label,
      icon,
      color
    );

    res.status(201).json({ id, label, icon, color });
  } catch (err) {
    next(err);
  }
});

// GET /api/extra-services
router.get('/', authMiddleware, async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    await ensureExtraServicesTable();
    const allCats = await getAllCategories();
    const allTime = String(req.query.all || '').toLowerCase() === 'true';
    const { startDate, endDate, periodLabel } = getDateRange(req.query as any);
    const { category, status, search } = req.query as {
      category?: string;
      status?: string;
      search?: string;
    };

    const rows = allTime
      ? await prisma.$queryRawUnsafe<any[]>(
          `SELECT * FROM "ExtraServiceOrder"
           ORDER BY "serviceDate" DESC, "createdAt" DESC`
        )
      : await prisma.$queryRawUnsafe<any[]>(
          `SELECT * FROM "ExtraServiceOrder"
           WHERE "serviceDate" >= $1 AND "serviceDate" <= $2
           ORDER BY "serviceDate" DESC, "createdAt" DESC`,
          startDate,
          endDate
        );

    const normalized = rows.map((r) => ({
      ...r,
      items: parseServiceItems(r),
    }));

    const filtered = normalized.filter((item) => {
      if (category && category !== 'ALL') {
        const matchesMain = item.category === category;
        const matchesSub = item.items.some((sub: any) => sub.category === category);
        if (!matchesMain && !matchesSub) return false;
      }
      if (status && status !== 'TODOS' && item.paymentStatus !== status) return false;
      if (search && search.trim()) {
        const q = search.trim().toLowerCase();
        const hit =
          (item.description || '').toLowerCase().includes(q) ||
          (item.customerName || '').toLowerCase().includes(q) ||
          (item.vehiclePlate || '').toLowerCase().includes(q) ||
          (item.vehicleModel || '').toLowerCase().includes(q) ||
          (item.notes || '').toLowerCase().includes(q) ||
          item.items.some((sub: any) => (sub.description || '').toLowerCase().includes(q));
        if (!hit) return false;
      }
      return true;
    });

    const totalCost = filtered.reduce((acc, r) => acc + Number(r.costValue || 0), 0);
    const totalSale = filtered.reduce((acc, r) => acc + Number(r.saleValue || 0), 0);
    const totalLabor = filtered.reduce((acc, r) => acc + Number(r.laborValue || 0), 0);
    const totalCharged = filtered.reduce((acc, r) => acc + Number(r.totalCharged || 0), 0);
    const totalProfit = filtered.reduce((acc, r) => acc + Number(r.profitValue || 0), 0);
    const paidTotal = filtered
      .filter((r) => r.paymentStatus === 'PAGO')
      .reduce((acc, r) => acc + Number(r.totalCharged || 0), 0);
    const pendingTotal = filtered
      .filter((r) => r.paymentStatus === 'PENDENTE')
      .reduce((acc, r) => acc + Number(r.totalCharged || 0), 0);

    const byCategoryMap: Record<
      string,
      { categoryId: string; label: string; color: string; count: number; totalCharged: number; totalCost: number; totalProfit: number }
    > = {};

    filtered.forEach((r) => {
      r.items.forEach((sub: any) => {
        const catId = sub.category || r.category;
        const catMeta = allCats.find((c) => c.id === catId);
        const label = catMeta?.label || sub.categoryLabel || catId;
        const color = catMeta?.color || '#71717A';
        if (!byCategoryMap[catId]) {
          byCategoryMap[catId] = {
            categoryId: catId,
            label,
            color,
            count: 0,
            totalCharged: 0,
            totalCost: 0,
            totalProfit: 0,
          };
        }
        byCategoryMap[catId].count += 1;
        byCategoryMap[catId].totalCharged += Number(sub.totalCharged || 0);
        byCategoryMap[catId].totalCost += Number(sub.costValue || 0);
        byCategoryMap[catId].totalProfit += Number(sub.profitValue || 0);
      });
    });

    res.json({
      periodLabel,
      items: filtered,
      summary: {
        count: filtered.length,
        totalCost,
        totalSale,
        totalLabor,
        totalCharged,
        totalProfit,
        paidTotal,
        pendingTotal,
        byCategory: Object.values(byCategoryMap).sort((a, b) => b.totalCharged - a.totalCharged),
      },
    });
  } catch (err) {
    next(err);
  }
});

function buildNormalizedOrderPayload(parsed: z.infer<typeof extraServiceSchema>) {
  if (parsed.items && parsed.items.length > 0) {
    const computedItems = parsed.items.map((it) => {
      const { totalCharged, profitValue } = computeTotals(
        it.costValue,
        it.saleValue,
        it.laborValue,
        it.laborType
      );
      return {
        ...it,
        totalCharged,
        profitValue,
      };
    });

    const costValue = computedItems.reduce((a, b) => a + b.costValue, 0);
    const saleValue = computedItems.reduce((a, b) => a + b.saleValue, 0);
    const laborValue = computedItems.reduce((a, b) => a + b.laborValue, 0);
    const totalCharged = computedItems.reduce((a, b) => a + b.totalCharged, 0);
    const profitValue = computedItems.reduce((a, b) => a + b.profitValue, 0);
    const uniqueCats = Array.from(new Set(computedItems.map((i) => i.category)));
    const category = uniqueCats.length === 1 ? uniqueCats[0] : 'MULTIPLOS';
    const description =
      parsed.description && parsed.description.trim().length > 0
        ? parsed.description.trim()
        : computedItems.map((i) => i.description).join(' + ');
    const laborType = computedItems.every((i) => i.laborType === 'CUSTO') ? 'CUSTO' : 'RECEITA';

    return {
      category,
      description,
      costValue,
      saleValue,
      laborValue,
      laborType,
      totalCharged,
      profitValue,
      itemsJson: JSON.stringify(computedItems),
    };
  }

  const { totalCharged, profitValue } = computeTotals(
    parsed.costValue,
    parsed.saleValue,
    parsed.laborValue,
    parsed.laborType
  );
  const singleItem = [
    {
      category: parsed.category,
      description: parsed.description || 'Serviço Extra',
      costValue: parsed.costValue,
      saleValue: parsed.saleValue,
      laborValue: parsed.laborValue,
      laborType: parsed.laborType,
      totalCharged,
      profitValue,
    },
  ];
  return {
    category: parsed.category,
    description: parsed.description || 'Serviço Extra',
    costValue: parsed.costValue,
    saleValue: parsed.saleValue,
    laborValue: parsed.laborValue,
    laborType: parsed.laborType,
    totalCharged,
    profitValue,
    itemsJson: JSON.stringify(singleItem),
  };
}

// POST /api/extra-services
router.post('/', authMiddleware, async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    await ensureExtraServicesTable();
    const parsed = extraServiceSchema.parse(req.body);
    const id = randomUUID();
    const serviceDate = parseLocalDateMidday(parsed.serviceDate);
    const data = buildNormalizedOrderPayload(parsed);

    await prisma.$executeRawUnsafe(
      `INSERT INTO "ExtraServiceOrder" (
        "id", "serviceDate", "category", "description", "customerName",
        "vehiclePlate", "vehicleModel", "costValue", "saleValue", "laborValue",
        "laborType", "totalCharged", "profitValue", "paymentStatus", "paymentMethod",
        "notes", "itemsJson", "linkedOrderId", "linkedOrderNumber", "createdAt", "updatedAt"
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,NOW(),NOW())`,
      id,
      serviceDate,
      data.category,
      data.description,
      parsed.customerName || null,
      parsed.vehiclePlate ? parsed.vehiclePlate.toUpperCase() : null,
      parsed.vehicleModel || null,
      data.costValue,
      data.saleValue,
      data.laborValue,
      data.laborType,
      data.totalCharged,
      data.profitValue,
      parsed.paymentStatus,
      parsed.paymentMethod || 'PIX',
      parsed.notes || null,
      data.itemsJson,
      parsed.linkedOrderId || null,
      parsed.linkedOrderNumber || null
    );

    if (parsed.paymentMethod === 'CREDIARIO' && parsed.installmentPlan) {
      await createOrReplaceInstallmentPlan({
        sourceType: 'EXTRA_SERVICE',
        extraServiceId: id,
        customerName: parsed.customerName || 'Cliente Avulso',
        vehiclePlate: parsed.vehiclePlate ? parsed.vehiclePlate.toUpperCase() : null,
        vehicleModel: parsed.vehicleModel || null,
        description: `Outros Serviços — ${data.description}`,
        totalAmount: data.totalCharged,
        installmentsCount: parsed.installmentPlan.installmentsCount,
        intervalDays: parsed.installmentPlan.intervalDays,
        firstDueDate: parsed.installmentPlan.firstDueDate || String(parsed.serviceDate),
        firstPaidNow: parsed.installmentPlan.firstPaidNow,
        firstPaidMethod: parsed.installmentPlan.firstPaidMethod,
        notes: parsed.notes,
      });
    }

    const [created] = await prisma.$queryRawUnsafe<any[]>(
      `SELECT * FROM "ExtraServiceOrder" WHERE "id" = $1`,
      id
    );
    res.status(201).json({ ...created, items: parseServiceItems(created) });
  } catch (err) {
    next(err);
  }
});

// PUT /api/extra-services/:id
router.put('/:id', authMiddleware, async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    await ensureExtraServicesTable();
    const { id } = req.params;
    const parsed = extraServiceSchema.parse(req.body);
    const serviceDate = parseLocalDateMidday(parsed.serviceDate);
    const data = buildNormalizedOrderPayload(parsed);

    await prisma.$executeRawUnsafe(
      `UPDATE "ExtraServiceOrder" SET
        "serviceDate" = $1,
        "category" = $2,
        "description" = $3,
        "customerName" = $4,
        "vehiclePlate" = $5,
        "vehicleModel" = $6,
        "costValue" = $7,
        "saleValue" = $8,
        "laborValue" = $9,
        "laborType" = $10,
        "totalCharged" = $11,
        "profitValue" = $12,
        "paymentStatus" = $13,
        "paymentMethod" = $14,
        "notes" = $15,
        "itemsJson" = $16,
        "linkedOrderId" = COALESCE($17, "linkedOrderId"),
        "linkedOrderNumber" = COALESCE($18, "linkedOrderNumber"),
        "updatedAt" = NOW()
      WHERE "id" = $19`,
      serviceDate,
      data.category,
      data.description,
      parsed.customerName || null,
      parsed.vehiclePlate ? parsed.vehiclePlate.toUpperCase() : null,
      parsed.vehicleModel || null,
      data.costValue,
      data.saleValue,
      data.laborValue,
      data.laborType,
      data.totalCharged,
      data.profitValue,
      parsed.paymentStatus,
      parsed.paymentMethod || 'PIX',
      parsed.notes || null,
      data.itemsJson,
      parsed.linkedOrderId || null,
      parsed.linkedOrderNumber || null,
      id
    );

    const [updated] = await prisma.$queryRawUnsafe<any[]>(
      `SELECT * FROM "ExtraServiceOrder" WHERE "id" = $1`,
      id
    );
    res.json({ ...updated, items: parseServiceItems(updated) });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/extra-services/:id/toggle-status
router.patch('/:id/toggle-status', authMiddleware, async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    await ensureExtraServicesTable();
    const { id } = req.params;
    const [existing] = await prisma.$queryRawUnsafe<any[]>(
      `SELECT * FROM "ExtraServiceOrder" WHERE "id" = $1`,
      id
    );
    if (!existing) {
      return res.status(404).json({ error: 'Serviço não encontrado.' });
    }
    const nextStatus = existing.paymentStatus === 'PAGO' ? 'PENDENTE' : 'PAGO';
    await prisma.$executeRawUnsafe(
      `UPDATE "ExtraServiceOrder" SET "paymentStatus" = $1, "updatedAt" = NOW() WHERE "id" = $2`,
      nextStatus,
      id
    );
    const [updated] = await prisma.$queryRawUnsafe<any[]>(
      `SELECT * FROM "ExtraServiceOrder" WHERE "id" = $1`,
      id
    );
    res.json({ ...updated, items: parseServiceItems(updated) });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/extra-services/:id
router.delete('/:id', authMiddleware, async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    await ensureExtraServicesTable();
    const { id } = req.params;
    await ensureInstallmentsTable();
    await prisma.$executeRawUnsafe(
      `DELETE FROM "HouseCreditInstallment" WHERE "extraServiceId" = $1`,
      id
    );
    await prisma.$executeRawUnsafe(`DELETE FROM "ExtraServiceOrder" WHERE "id" = $1`, id);
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

export default router;
