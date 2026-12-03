import { Router, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../prisma';
import { authMiddleware, AuthenticatedRequest } from '../middlewares/auth';

const router = Router();

let tableEnsured = false;
async function ensureQuoteTable() {
  if (tableEnsured) return;
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "Quote" (
      "id" TEXT PRIMARY KEY,
      "quoteNumber" TEXT NOT NULL UNIQUE,
      "customerId" TEXT,
      "customerName" TEXT NOT NULL,
      "customerPhone" TEXT,
      "vehiclePlate" TEXT,
      "vehicleModel" TEXT,
      "itemsJson" TEXT NOT NULL,
      "subtotal" DOUBLE PRECISION NOT NULL DEFAULT 0,
      "discountAmount" DOUBLE PRECISION NOT NULL DEFAULT 0,
      "finalTotal" DOUBLE PRECISION NOT NULL DEFAULT 0,
      "validityDays" INTEGER NOT NULL DEFAULT 15,
      "paymentConditions" TEXT,
      "notes" TEXT,
      "status" TEXT NOT NULL DEFAULT 'PENDENTE',
      "createdById" TEXT,
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
  `);
  tableEnsured = true;
}

const quoteItemSchema = z.object({
  description: z.string().trim().min(1, 'Informe o nome do serviço'),
  quantity: z.coerce.number().int().min(1).default(1),
  unitPrice: z.coerce.number().nonnegative('Valor não pode ser negativo'),
});

const quoteSchema = z.object({
  customerId: z.string().nullable().optional(),
  customerName: z.string().trim().min(2, 'Nome do cliente é obrigatório'),
  customerPhone: z.string().trim().nullable().optional(),
  vehiclePlate: z.string().trim().nullable().optional(),
  vehicleModel: z.string().trim().nullable().optional(),
  items: z.array(quoteItemSchema).min(1, 'Adicione ao menos um serviço ao orçamento'),
  discountAmount: z.coerce.number().nonnegative().default(0),
  validityDays: z.coerce.number().int().min(1).max(365).default(15),
  paymentConditions: z.string().trim().nullable().optional(),
  notes: z.string().trim().nullable().optional(),
  status: z.enum(['PENDENTE', 'APROVADO', 'RECUSADO', 'CONVERTIDO']).default('PENDENTE'),
});

function formatQuoteRow(row: any) {
  let items = [];
  try {
    items = JSON.parse(row.itemsJson || '[]');
  } catch {
    items = [];
  }
  return {
    id: row.id,
    quoteNumber: row.quoteNumber,
    customerId: row.customerId,
    customerName: row.customerName,
    customerPhone: row.customerPhone,
    vehiclePlate: row.vehiclePlate,
    vehicleModel: row.vehicleModel,
    items,
    subtotal: Number(row.subtotal || 0),
    discountAmount: Number(row.discountAmount || 0),
    finalTotal: Number(row.finalTotal || 0),
    validityDays: Number(row.validityDays || 15),
    paymentConditions: row.paymentConditions,
    notes: row.notes,
    status: row.status,
    createdById: row.createdById,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

// GET /api/quotes - List all quotes
router.get('/', authMiddleware, async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    await ensureQuoteTable();
    const search = String(req.query.search || '').trim().toLowerCase();
    const status = String(req.query.status || 'ALL').toUpperCase();

    const rows = await prisma.$queryRawUnsafe<any[]>(
      `SELECT * FROM "Quote" ORDER BY "createdAt" DESC LIMIT 200`
    );

    const formatted = rows
      .map(formatQuoteRow)
      .filter((q) => {
        if (status !== 'ALL' && q.status !== status) return false;
        if (search) {
          const matchNum = q.quoteNumber.toLowerCase().includes(search);
          const matchName = q.customerName.toLowerCase().includes(search);
          const matchPlate = (q.vehiclePlate || '').toLowerCase().includes(search);
          const matchModel = (q.vehicleModel || '').toLowerCase().includes(search);
          return matchNum || matchName || matchPlate || matchModel;
        }
        return true;
      });

    res.json(formatted);
  } catch (err) {
    next(err);
  }
});

// POST /api/quotes - Create quote
router.post('/', authMiddleware, async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    await ensureQuoteTable();
    const data = quoteSchema.parse(req.body);

    const subtotal = data.items.reduce((acc, item) => acc + item.unitPrice * item.quantity, 0);
    const finalTotal = Math.max(0, subtotal - data.discountAmount);

    const existingNums = await prisma.$queryRawUnsafe<{ quoteNumber: string }[]>(
      `SELECT "quoteNumber" FROM "Quote"`
    );
    let maxNum = 0;
    for (const r of existingNums) {
      const m = r.quoteNumber.match(/\d+$/);
      if (m) {
        const n = parseInt(m[0], 10);
        if (!isNaN(n) && n > maxNum) maxNum = n;
      }
    }
    const quoteNumber = `ORC-${String(maxNum + 1).padStart(4, '0')}`;
    const id = `orc_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const itemsJson = JSON.stringify(data.items);
    const now = new Date();

    await prisma.$executeRawUnsafe(
      `INSERT INTO "Quote" (
        "id", "quoteNumber", "customerId", "customerName", "customerPhone",
        "vehiclePlate", "vehicleModel", "itemsJson", "subtotal", "discountAmount",
        "finalTotal", "validityDays", "paymentConditions", "notes", "status",
        "createdById", "createdAt", "updatedAt"
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)`,
      id,
      quoteNumber,
      data.customerId || null,
      data.customerName,
      data.customerPhone || null,
      data.vehiclePlate ? data.vehiclePlate.toUpperCase() : null,
      data.vehicleModel || null,
      itemsJson,
      subtotal,
      data.discountAmount,
      finalTotal,
      data.validityDays,
      data.paymentConditions || null,
      data.notes || null,
      data.status,
      req.user?.id || null,
      now,
      now
    );

    const createdRows = await prisma.$queryRawUnsafe<any[]>(
      `SELECT * FROM "Quote" WHERE "id" = $1`,
      id
    );

    res.status(201).json(formatQuoteRow(createdRows[0]));
  } catch (err) {
    next(err);
  }
});

// PUT /api/quotes/:id - Update quote
router.put('/:id', authMiddleware, async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    await ensureQuoteTable();
    const id = String(req.params.id);
    const data = quoteSchema.parse(req.body);

    const subtotal = data.items.reduce((acc, item) => acc + item.unitPrice * item.quantity, 0);
    const finalTotal = Math.max(0, subtotal - data.discountAmount);
    const itemsJson = JSON.stringify(data.items);
    const now = new Date();

    await prisma.$executeRawUnsafe(
      `UPDATE "Quote" SET
        "customerId" = $1,
        "customerName" = $2,
        "customerPhone" = $3,
        "vehiclePlate" = $4,
        "vehicleModel" = $5,
        "itemsJson" = $6,
        "subtotal" = $7,
        "discountAmount" = $8,
        "finalTotal" = $9,
        "validityDays" = $10,
        "paymentConditions" = $11,
        "notes" = $12,
        "status" = $13,
        "updatedAt" = $14
      WHERE "id" = $15`,
      data.customerId || null,
      data.customerName,
      data.customerPhone || null,
      data.vehiclePlate ? data.vehiclePlate.toUpperCase() : null,
      data.vehicleModel || null,
      itemsJson,
      subtotal,
      data.discountAmount,
      finalTotal,
      data.validityDays,
      data.paymentConditions || null,
      data.notes || null,
      data.status,
      now,
      id
    );

    const updatedRows = await prisma.$queryRawUnsafe<any[]>(
      `SELECT * FROM "Quote" WHERE "id" = $1`,
      id
    );

    if (updatedRows.length === 0) {
      res.status(404).json({ error: 'Orçamento não encontrado' });
      return;
    }

    res.json(formatQuoteRow(updatedRows[0]));
  } catch (err) {
    next(err);
  }
});

// PATCH /api/quotes/:id/status - Update quote status
router.patch('/:id/status', authMiddleware, async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    await ensureQuoteTable();
    const id = String(req.params.id);
    const { status } = z
      .object({
        status: z.enum(['PENDENTE', 'APROVADO', 'RECUSADO', 'CONVERTIDO']),
      })
      .parse(req.body);

    await prisma.$executeRawUnsafe(
      `UPDATE "Quote" SET "status" = $1, "updatedAt" = $2 WHERE "id" = $3`,
      status,
      new Date(),
      id
    );

    const rows = await prisma.$queryRawUnsafe<any[]>(`SELECT * FROM "Quote" WHERE "id" = $1`, id);
    if (rows.length === 0) {
      res.status(404).json({ error: 'Orçamento não encontrado' });
      return;
    }

    res.json(formatQuoteRow(rows[0]));
  } catch (err) {
    next(err);
  }
});

// DELETE /api/quotes/:id - Delete quote
router.delete('/:id', authMiddleware, async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    await ensureQuoteTable();
    const id = String(req.params.id);
    await prisma.$executeRawUnsafe(`DELETE FROM "Quote" WHERE "id" = $1`, id);
    res.json({ success: true, message: 'Orçamento excluído com sucesso.' });
  } catch (err) {
    next(err);
  }
});

export default router;
