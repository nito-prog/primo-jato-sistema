import { Router, Response } from 'express';
import { randomUUID } from 'crypto';
import { prisma } from '../prisma';
import { authMiddleware, AuthenticatedRequest } from '../middlewares/auth';

const router = Router();

let creditsTablesEnsured = false;
let creditsTablesPromise: Promise<void> | null = null;

export async function ensureWashCreditsTables(): Promise<void> {
  if (creditsTablesEnsured) return;
  if (creditsTablesPromise) return creditsTablesPromise;

  creditsTablesPromise = (async () => {
    try {
      await prisma.$executeRawUnsafe(`
        CREATE TABLE IF NOT EXISTS "WashCreditPackage" (
          "id" TEXT NOT NULL PRIMARY KEY,
          "customerId" TEXT,
          "customerName" TEXT NOT NULL,
          "customerPhone" TEXT,
          "vehiclePlate" TEXT,
          "vehicleModel" TEXT,
          "serviceName" TEXT NOT NULL DEFAULT 'Lavagem',
          "totalWashes" INTEGER NOT NULL DEFAULT 2,
          "usedWashes" INTEGER NOT NULL DEFAULT 0,
          "totalPaid" DOUBLE PRECISION NOT NULL DEFAULT 0,
          "paymentMethod" TEXT NOT NULL DEFAULT 'PIX',
          "purchaseDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
          "expiresAt" TIMESTAMP(3),
          "status" TEXT NOT NULL DEFAULT 'ATIVO',
          "notes" TEXT,
          "createdBy" TEXT,
          "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
          "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
        )
      `);

      await prisma.$executeRawUnsafe(`
        CREATE TABLE IF NOT EXISTS "WashCreditUsage" (
          "id" TEXT NOT NULL PRIMARY KEY,
          "creditId" TEXT NOT NULL REFERENCES "WashCreditPackage"("id") ON DELETE CASCADE,
          "usedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
          "vehiclePlate" TEXT,
          "vehicleModel" TEXT,
          "usedBy" TEXT NOT NULL DEFAULT 'Operador',
          "notes" TEXT
        )
      `);

      creditsTablesEnsured = true;
    } finally {
      creditsTablesPromise = null;
    }
  })();

  return creditsTablesPromise;
}

function parseDateSafe(val?: string | null): Date | null {
  if (!val) return null;
  const s = String(val).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    const [y, m, d] = s.split('-').map(Number);
    return new Date(y, m - 1, d, 12, 0, 0, 0);
  }
  const dt = new Date(s);
  return isNaN(dt.getTime()) ? null : dt;
}

function normalizePlate(raw?: string | null): string | null {
  if (!raw) return null;
  const clean = String(raw).toUpperCase().replace(/[^A-Z0-9]/g, '').trim();
  return clean || null;
}

// GET /api/wash-credits - Lista créditos de lavagens pagas antecipadas
router.get('/', authMiddleware, async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    await ensureWashCreditsTables();

    const search = String(req.query.search || '').trim().toLowerCase();
    const statusFilter = String(req.query.status || 'ATIVO').toUpperCase();

    const [packages, usages] = await Promise.all([
      prisma.$queryRawUnsafe<any[]>(
        `SELECT * FROM "WashCreditPackage" ORDER BY "status" ASC, "createdAt" DESC`
      ),
      prisma.$queryRawUnsafe<any[]>(
        `SELECT * FROM "WashCreditUsage" ORDER BY "usedAt" DESC`
      ),
    ]);

    const usagesByCredit = new Map<string, any[]>();
    for (const u of usages) {
      const arr = usagesByCredit.get(u.creditId) || [];
      arr.push(u);
      usagesByCredit.set(u.creditId, arr);
    }

    const now = new Date();
    const hydrated = packages.map((p) => {
      const total = Number(p.totalWashes || 0);
      const used = Number(p.usedWashes || 0);
      const remaining = Math.max(0, total - used);
      const isExpired = p.expiresAt ? new Date(p.expiresAt).getTime() < now.getTime() && remaining > 0 : false;
      const computedStatus =
        p.status === 'CANCELADO'
          ? 'CANCELADO'
          : remaining <= 0
            ? 'CONCLUIDO'
            : 'ATIVO';

      return {
        ...p,
        totalWashes: total,
        usedWashes: used,
        remainingWashes: remaining,
        totalPaid: Number(p.totalPaid || 0),
        status: computedStatus,
        isExpired,
        usages: usagesByCredit.get(p.id) || [],
      };
    });

    const summary = {
      activeCount: hydrated.filter((c) => c.status === 'ATIVO').length,
      completedCount: hydrated.filter((c) => c.status === 'CONCLUIDO').length,
      totalRemainingWashes: hydrated
        .filter((c) => c.status === 'ATIVO')
        .reduce((acc, c) => acc + c.remainingWashes, 0),
      totalUsedWashes: hydrated.reduce((acc, c) => acc + c.usedWashes, 0),
      totalPaidAmount: Number(
        hydrated
          .filter((c) => c.status !== 'CANCELADO')
          .reduce((acc, c) => acc + c.totalPaid, 0)
          .toFixed(2)
      ),
    };

    const filtered = hydrated.filter((c) => {
      if (statusFilter !== 'TODOS' && statusFilter !== 'ALL') {
        if (c.status !== statusFilter) return false;
      }
      if (search) {
        const cleanSearch = search.replace(/[^a-z0-9]/g, '');
        const matchName = String(c.customerName || '').toLowerCase().includes(search);
        const matchPhone =
          cleanSearch &&
          String(c.customerPhone || '').replace(/\D/g, '').includes(search.replace(/\D/g, ''));
        const matchPlate =
          cleanSearch && String(c.vehiclePlate || '').toLowerCase().includes(cleanSearch);
        const matchModel = String(c.vehicleModel || '').toLowerCase().includes(search);
        const matchService = String(c.serviceName || '').toLowerCase().includes(search);
        return Boolean(matchName || matchPhone || matchPlate || matchModel || matchService);
      }
      return true;
    });

    res.json({ summary, credits: filtered });
  } catch (err) {
    next(err);
  }
});

// POST /api/wash-credits - Criar novo crédito de lavagens pagas
router.post('/', authMiddleware, async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    await ensureWashCreditsTables();

    const {
      customerId,
      customerName,
      customerPhone,
      vehiclePlate,
      vehicleModel,
      serviceName,
      totalWashes,
      totalPaid,
      paymentMethod,
      purchaseDate,
      expiresAt,
      notes,
      registerInCashFlow,
    } = req.body;

    if (!customerName || !String(customerName).trim()) {
      res.status(400).json({ error: 'Informe o nome do cliente.' });
      return;
    }

    const washes = Math.max(1, Math.round(Number(totalWashes || 2)));
    const paid = Math.max(0, Number(totalPaid || 0));
    const method = ['PIX', 'DINHEIRO', 'CARTAO_CREDITO', 'CARTAO_DEBITO'].includes(
      String(paymentMethod || '').toUpperCase()
    )
      ? String(paymentMethod).toUpperCase()
      : 'PIX';

    const pDate = parseDateSafe(purchaseDate) || new Date();
    const expDate = parseDateSafe(expiresAt);
    const cleanPlate = normalizePlate(vehiclePlate);
    const id = `cred_${randomUUID().slice(0, 12)}`;

    await prisma.$executeRawUnsafe(
      `INSERT INTO "WashCreditPackage"
        ("id", "customerId", "customerName", "customerPhone", "vehiclePlate", "vehicleModel", "serviceName", "totalWashes", "usedWashes", "totalPaid", "paymentMethod", "purchaseDate", "expiresAt", "status", "notes", "createdBy", "createdAt", "updatedAt")
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 0, $9, $10, $11, $12, 'ATIVO', $13, $14, NOW(), NOW())`,
      id,
      customerId || null,
      String(customerName).trim(),
      customerPhone ? String(customerPhone).trim() : null,
      cleanPlate,
      vehicleModel ? String(vehicleModel).trim() : null,
      serviceName && String(serviceName).trim() ? String(serviceName).trim() : 'Lavagem',
      washes,
      paid,
      method,
      pDate,
      expDate,
      notes ? String(notes).trim() : null,
      req.user?.name || 'Operador'
    );

    // Opcionalmente registra a entrada financeira no Fluxo de Caixa e Ponto de Equilíbrio
    if (registerInCashFlow !== false && paid > 0) {
      await prisma.expense.create({
        data: {
          description: `Crédito de ${washes} Lavagem(ns) Paga(s) - ${String(customerName).trim()}${cleanPlate ? ` (${cleanPlate})` : ''}`,
          category: 'RECEITA_AVULSA',
          amount: paid,
          dueDate: pDate,
          paymentDate: pDate,
          status: 'PAGO',
          paymentMethod: method,
          recipientOrSupplier: String(customerName).trim(),
          notes: notes
            ? `[CRÉDITO LAVAGEM] ${String(notes).trim()}`
            : `[CRÉDITO LAVAGEM] ${washes}x ${serviceName || 'Lavagem'} pagas antecipadamente`,
          createdById: req.user?.id || null,
        },
      });
    }

    const [created] = await prisma.$queryRawUnsafe<any[]>(
      `SELECT * FROM "WashCreditPackage" WHERE "id" = $1`,
      id
    );
    res.status(201).json({
      ...created,
      remainingWashes: washes,
      usages: [],
    });
  } catch (err) {
    next(err);
  }
});

// PUT /api/wash-credits/:id - Editar crédito de lavagens (ou acrescentar mais lavagens pagas)
router.put('/:id', authMiddleware, async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    await ensureWashCreditsTables();
    const { id } = req.params;

    const [existing] = await prisma.$queryRawUnsafe<any[]>(
      `SELECT * FROM "WashCreditPackage" WHERE "id" = $1`,
      id
    );
    if (!existing) {
      res.status(404).json({ error: 'Crédito de lavagem não encontrado.' });
      return;
    }

    const customerName =
      req.body.customerName !== undefined
        ? String(req.body.customerName).trim()
        : existing.customerName;
    if (!customerName) {
      res.status(400).json({ error: 'O nome do cliente é obrigatório.' });
      return;
    }

    const usedWashes = Number(existing.usedWashes || 0);
    const totalWashes =
      req.body.totalWashes !== undefined
        ? Math.max(usedWashes, Math.round(Number(req.body.totalWashes)))
        : Number(existing.totalWashes);

    const totalPaid =
      req.body.totalPaid !== undefined
        ? Math.max(0, Number(req.body.totalPaid))
        : Number(existing.totalPaid);

    const customerPhone =
      req.body.customerPhone !== undefined
        ? req.body.customerPhone
          ? String(req.body.customerPhone).trim()
          : null
        : existing.customerPhone;

    const vehiclePlate =
      req.body.vehiclePlate !== undefined
        ? normalizePlate(req.body.vehiclePlate)
        : existing.vehiclePlate;

    const vehicleModel =
      req.body.vehicleModel !== undefined
        ? req.body.vehicleModel
          ? String(req.body.vehicleModel).trim()
          : null
        : existing.vehicleModel;

    const serviceName =
      req.body.serviceName !== undefined && String(req.body.serviceName).trim()
        ? String(req.body.serviceName).trim()
        : existing.serviceName;

    const paymentMethod =
      req.body.paymentMethod !== undefined
        ? String(req.body.paymentMethod).toUpperCase()
        : existing.paymentMethod;

    const expiresAt =
      req.body.expiresAt !== undefined
        ? parseDateSafe(req.body.expiresAt)
        : existing.expiresAt;

    const notes =
      req.body.notes !== undefined
        ? req.body.notes
          ? String(req.body.notes).trim()
          : null
        : existing.notes;

    const nextStatus = totalWashes - usedWashes <= 0 ? 'CONCLUIDO' : 'ATIVO';

    await prisma.$executeRawUnsafe(
      `UPDATE "WashCreditPackage"
       SET "customerName" = $1,
           "customerPhone" = $2,
           "vehiclePlate" = $3,
           "vehicleModel" = $4,
           "serviceName" = $5,
           "totalWashes" = $6,
           "totalPaid" = $7,
           "paymentMethod" = $8,
           "expiresAt" = $9,
           "notes" = $10,
           "status" = $11,
           "updatedAt" = NOW()
       WHERE "id" = $12`,
      customerName,
      customerPhone,
      vehiclePlate,
      vehicleModel,
      serviceName,
      totalWashes,
      totalPaid,
      paymentMethod,
      expiresAt,
      notes,
      nextStatus,
      id
    );

    const [updated] = await prisma.$queryRawUnsafe<any[]>(
      `SELECT * FROM "WashCreditPackage" WHERE "id" = $1`,
      id
    );
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

// POST /api/wash-credits/:id/use - Dar baixa em 1 crédito de lavagem
router.post('/:id/use', authMiddleware, async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    await ensureWashCreditsTables();
    const { id } = req.params;

    const [pkg] = await prisma.$queryRawUnsafe<any[]>(
      `SELECT * FROM "WashCreditPackage" WHERE "id" = $1`,
      id
    );
    if (!pkg) {
      res.status(404).json({ error: 'Crédito de lavagem não encontrado.' });
      return;
    }

    const total = Number(pkg.totalWashes || 0);
    const used = Number(pkg.usedWashes || 0);
    const remaining = total - used;

    if (remaining <= 0) {
      res.status(400).json({
        error: 'Este cliente não possui mais créditos de lavagem disponíveis neste pacote.',
      });
      return;
    }

    const usedAt = parseDateSafe(req.body.usedAt) || new Date();
    const plate = normalizePlate(req.body.vehiclePlate) || pkg.vehiclePlate || null;
    const model = req.body.vehicleModel
      ? String(req.body.vehicleModel).trim()
      : pkg.vehicleModel || null;
    const notes = req.body.notes ? String(req.body.notes).trim() : null;

    const usageId = `cuse_${randomUUID().slice(0, 12)}`;
    const nextUsed = used + 1;
    const nextRemaining = Math.max(0, total - nextUsed);
    const nextStatus = nextRemaining <= 0 ? 'CONCLUIDO' : 'ATIVO';

    await prisma.$executeRawUnsafe(
      `INSERT INTO "WashCreditUsage" ("id", "creditId", "usedAt", "vehiclePlate", "vehicleModel", "usedBy", "notes")
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      usageId,
      id,
      usedAt,
      plate,
      model,
      req.user?.name || 'Operador',
      notes
    );

    await prisma.$executeRawUnsafe(
      `UPDATE "WashCreditPackage"
       SET "usedWashes" = $1, "status" = $2, "updatedAt" = NOW()
       WHERE "id" = $3`,
      nextUsed,
      nextStatus,
      id
    );

    res.status(201).json({
      success: true,
      remainingWashes: nextRemaining,
      message:
        nextRemaining > 0
          ? `1 lavagem utilizada! Restam ${nextRemaining} de ${total} lavagem(ns) paga(s).`
          : `Última lavagem do crédito utilizada! Crédito concluído (${total}/${total}).`,
    });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/wash-credits/:id/usages/:usageId - Estornar/desfazer um uso registrado por engano
router.delete(
  '/:id/usages/:usageId',
  authMiddleware,
  async (req: AuthenticatedRequest, res: Response, next) => {
    try {
      await ensureWashCreditsTables();
      const { id, usageId } = req.params;

      const [pkg] = await prisma.$queryRawUnsafe<any[]>(
        `SELECT * FROM "WashCreditPackage" WHERE "id" = $1`,
        id
      );
      if (!pkg) {
        res.status(404).json({ error: 'Crédito não encontrado.' });
        return;
      }

      await prisma.$executeRawUnsafe(
        `DELETE FROM "WashCreditUsage" WHERE "id" = $1 AND "creditId" = $2`,
        usageId,
        id
      );

      const countRows = await prisma.$queryRawUnsafe<any[]>(
        `SELECT COUNT(*)::int AS cnt FROM "WashCreditUsage" WHERE "creditId" = $1`,
        id
      );
      const actualUsed = Number(countRows[0]?.cnt || 0);
      const nextStatus = actualUsed >= Number(pkg.totalWashes || 0) ? 'CONCLUIDO' : 'ATIVO';

      await prisma.$executeRawUnsafe(
        `UPDATE "WashCreditPackage"
         SET "usedWashes" = $1, "status" = $2, "updatedAt" = NOW()
         WHERE "id" = $3`,
        actualUsed,
        nextStatus,
        id
      );

      res.json({ success: true, message: 'Uso estornado e crédito devolvido ao saldo!' });
    } catch (err) {
      next(err);
    }
  }
);

// DELETE /api/wash-credits/:id - Excluir crédito de lavagem
router.delete('/:id', authMiddleware, async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    await ensureWashCreditsTables();
    const { id } = req.params;
    await prisma.$executeRawUnsafe(`DELETE FROM "WashCreditPackage" WHERE "id" = $1`, id);
    res.json({ success: true, message: 'Crédito de lavagem excluído com sucesso!' });
  } catch (err) {
    next(err);
  }
});

export default router;
