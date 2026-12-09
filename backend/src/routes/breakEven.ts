import { Router, Response } from 'express';
import { z } from 'zod';
import { randomUUID } from 'crypto';
import { prisma } from '../prisma';
import { authMiddleware, AuthenticatedRequest } from '../middlewares/auth';
import { ensureExtraServicesTable } from './extraServices';

const router = Router();

const WEEKS_PER_MONTH = 52 / 12; // ~4.3333333333 semanas/mês

let breakEvenTablesEnsured = false;

export async function ensureBreakEvenTables(): Promise<void> {
  if (breakEvenTablesEnsured) return;

  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "BreakEvenFixedCost" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "name" TEXT NOT NULL,
      "category" TEXT NOT NULL DEFAULT 'ESTRUTURAL',
      "monthlyAmount" DOUBLE PRECISION NOT NULL DEFAULT 0,
      "active" BOOLEAN NOT NULL DEFAULT true,
      "notes" TEXT,
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "BreakEvenPayrollMember" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "name" TEXT NOT NULL,
      "role" TEXT NOT NULL DEFAULT 'Operador / Lavador',
      "weeklyAmount" DOUBLE PRECISION NOT NULL DEFAULT 0,
      "active" BOOLEAN NOT NULL DEFAULT true,
      "notes" TEXT,
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "BreakEvenConfig" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "operatingDaysPerMonth" INTEGER NOT NULL DEFAULT 26,
      "weekStartDay" INTEGER NOT NULL DEFAULT 1,
      "revenueMode" TEXT NOT NULL DEFAULT 'ALL',
      "seeded" BOOLEAN NOT NULL DEFAULT false,
      "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // Garantir também a tabela de faturas mensais corporativas para leitura segura
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "CorporateMonthlyInvoice" (
      "id" TEXT PRIMARY KEY,
      "customerId" TEXT NOT NULL,
      "year" INTEGER NOT NULL,
      "month" INTEGER NOT NULL,
      "amount" DOUBLE PRECISION NOT NULL DEFAULT 0,
      "status" TEXT NOT NULL DEFAULT 'PENDENTE',
      "paymentMethod" TEXT,
      "paidAt" TIMESTAMP(3),
      "notes" TEXT,
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE ("customerId", "year", "month")
    )
  `);

  await ensureExtraServicesTable();

  // Seed inicial não-destrutivo (apenas 1ª vez)
  const [cfg] = await prisma.$queryRawUnsafe<any[]>(
    `SELECT * FROM "BreakEvenConfig" WHERE "id" = 'default'`
  );

  if (!cfg) {
    await prisma.$executeRawUnsafe(
      `INSERT INTO "BreakEvenConfig" ("id", "operatingDaysPerMonth", "weekStartDay", "revenueMode", "seeded", "updatedAt")
       VALUES ('default', 26, 1, 'ALL', true, NOW())`
    );

    const [{ cnt: costCnt }] = await prisma.$queryRawUnsafe<{ cnt: number }[]>(
      `SELECT COUNT(*)::int AS cnt FROM "BreakEvenFixedCost"`
    );
    if (costCnt === 0) {
      const initialCosts = [
        { name: 'Aluguel do Imóvel', category: 'ALUGUEL', amount: 3000 },
        { name: 'Energia Elétrica', category: 'ENERGIA', amount: 900 },
        { name: 'Internet / Sistema', category: 'INTERNET', amount: 80 },
      ];
      for (const c of initialCosts) {
        await prisma.$executeRawUnsafe(
          `INSERT INTO "BreakEvenFixedCost" ("id", "name", "category", "monthlyAmount", "active", "createdAt", "updatedAt")
           VALUES ($1, $2, $3, $4, true, NOW(), NOW())`,
          randomUUID(),
          c.name,
          c.category,
          c.amount
        );
      }
    }

    const [{ cnt: payCnt }] = await prisma.$queryRawUnsafe<{ cnt: number }[]>(
      `SELECT COUNT(*)::int AS cnt FROM "BreakEvenPayrollMember"`
    );
    if (payCnt === 0) {
      // 7 funcionários totalizando R$ 2.690,00/semana (6 x 380 + 1 x 410 = 2690)
      const initialTeam = [
        { name: 'Funcionário 1', role: 'Encarregado / Operador', weekly: 410 },
        { name: 'Funcionário 2', role: 'Lavador / Operador', weekly: 380 },
        { name: 'Funcionário 3', role: 'Lavador / Operador', weekly: 380 },
        { name: 'Funcionário 4', role: 'Lavador / Operador', weekly: 380 },
        { name: 'Funcionário 5', role: 'Lavador / Operador', weekly: 380 },
        { name: 'Funcionário 6', role: 'Lavador / Operador', weekly: 380 },
        { name: 'Funcionário 7', role: 'Acabamento / Operador', weekly: 380 },
      ];
      for (const m of initialTeam) {
        await prisma.$executeRawUnsafe(
          `INSERT INTO "BreakEvenPayrollMember" ("id", "name", "role", "weeklyAmount", "active", "createdAt", "updatedAt")
           VALUES ($1, $2, $3, $4, true, NOW(), NOW())`,
          randomUUID(),
          m.name,
          m.role,
          m.weekly
        );
      }
    }
  }

  breakEvenTablesEnsured = true;
}

interface PeriodRevenueBreakdown {
  osPaid: number;
  osPending: number;
  osCount: number;
  extraPaid: number;
  extraPending: number;
  extraCost: number;
  extraProfit: number;
  extraCount: number;
  manualPaid: number;
  manualPending: number;
  manualCount: number;
  corporateFixedPaid: number;
  corporateFixedPending: number;
  corporateFixedCount: number;
  totalPaid: number;
  totalPending: number;
  totalAll: number;
}

async function computeRevenueForRange(
  startDate: Date,
  endDate: Date,
  includeMonthlyCorporateForMonth?: { year: number; month: number }
): Promise<PeriodRevenueBreakdown> {
  const [orders, extraRows, manualRevs, corpInvoices] = await Promise.all([
    prisma.serviceOrder.findMany({
      where: {
        status: { not: 'CANCELADO' },
        entryDate: { gte: startDate, lte: endDate },
      },
      select: {
        finalTotal: true,
        paymentStatus: true,
      },
    }),
    prisma.$queryRawUnsafe<any[]>(
      `SELECT "totalCharged", "costValue", "laborValue", "laborType", "profitValue", "paymentStatus"
       FROM "ExtraServiceOrder"
       WHERE "serviceDate" >= $1 AND "serviceDate" <= $2`,
      startDate,
      endDate
    ),
    prisma.expense.findMany({
      where: {
        category: { startsWith: 'RECEITA' },
        dueDate: { gte: startDate, lte: endDate },
      },
      select: {
        amount: true,
        status: true,
      },
    }),
    includeMonthlyCorporateForMonth
      ? prisma.$queryRawUnsafe<any[]>(
          `SELECT "amount", "status", "paidAt", "createdAt"
           FROM "CorporateMonthlyInvoice"
           WHERE ("year" = $1 AND "month" = $2)
              OR ("paidAt" IS NOT NULL AND "paidAt" >= $3 AND "paidAt" <= $4)`,
          includeMonthlyCorporateForMonth.year,
          includeMonthlyCorporateForMonth.month,
          startDate,
          endDate
        )
      : prisma.$queryRawUnsafe<any[]>(
          `SELECT "amount", "status", "paidAt", "createdAt"
           FROM "CorporateMonthlyInvoice"
           WHERE COALESCE("paidAt", "createdAt") >= $1
             AND COALESCE("paidAt", "createdAt") <= $2`,
          startDate,
          endDate
        ),
  ]);

  const osPaid = orders
    .filter((o) => o.paymentStatus === 'PAGO')
    .reduce((acc, o) => acc + Number(o.finalTotal || 0), 0);
  const osPending = orders
    .filter((o) => o.paymentStatus !== 'PAGO')
    .reduce((acc, o) => acc + Number(o.finalTotal || 0), 0);

  const extraPaid = extraRows
    .filter((e) => e.paymentStatus === 'PAGO')
    .reduce((acc, e) => acc + Number(e.totalCharged || 0), 0);
  const extraPending = extraRows
    .filter((e) => e.paymentStatus !== 'PAGO')
    .reduce((acc, e) => acc + Number(e.totalCharged || 0), 0);
  const extraCost = extraRows.reduce(
    (acc, e) =>
      acc +
      Number(e.costValue || 0) +
      (e.laborType === 'CUSTO' ? Number(e.laborValue || 0) : 0),
    0
  );
  const extraProfit = extraRows.reduce((acc, e) => acc + Number(e.profitValue || 0), 0);

  const manualPaid = manualRevs
    .filter((m) => m.status === 'PAGO')
    .reduce((acc, m) => acc + Number(m.amount || 0), 0);
  const manualPending = manualRevs
    .filter((m) => m.status !== 'PAGO')
    .reduce((acc, m) => acc + Number(m.amount || 0), 0);

  const corporateFixedPaid = corpInvoices
    .filter((c) => c.status === 'PAGO')
    .reduce((acc, c) => acc + Number(c.amount || 0), 0);
  const corporateFixedPending = corpInvoices
    .filter((c) => c.status !== 'PAGO')
    .reduce((acc, c) => acc + Number(c.amount || 0), 0);

  const totalPaid = osPaid + extraPaid + manualPaid + corporateFixedPaid;
  const totalPending = osPending + extraPending + manualPending + corporateFixedPending;
  const totalAll = totalPaid + totalPending;

  return {
    osPaid,
    osPending,
    osCount: orders.length,
    extraPaid,
    extraPending,
    extraCost,
    extraProfit,
    extraCount: extraRows.length,
    manualPaid,
    manualPending,
    manualCount: manualRevs.length,
    corporateFixedPaid,
    corporateFixedPending,
    corporateFixedCount: corpInvoices.length,
    totalPaid,
    totalPending,
    totalAll,
  };
}

function buildBreakEvenMetrics(
  faturado: number,
  metaMinima: number,
  breakdown: PeriodRevenueBreakdown,
  periodInfo: { label: string; startDate: string; endDate: string }
) {
  const faltaFaturar = Math.max(metaMinima - faturado, 0);
  const excedente = Math.max(faturado - metaMinima, 0);
  const percentualAtingido = metaMinima > 0 ? (faturado / metaMinima) * 100 : 0;

  return {
    ...periodInfo,
    faturado: Number(faturado.toFixed(2)),
    metaMinima: Number(metaMinima.toFixed(2)),
    faltaFaturar: Number(faltaFaturar.toFixed(2)),
    excedente: Number(excedente.toFixed(2)),
    percentualAtingido: Number(percentualAtingido.toFixed(2)),
    atingiuEquilibrio: faturado >= metaMinima && metaMinima > 0,
    breakdown,
  };
}

// GET /api/break-even/overview
router.get('/overview', authMiddleware, async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    await ensureBreakEvenTables();

    const [fixedCosts, payrollMembers, configRows] = await Promise.all([
      prisma.$queryRawUnsafe<any[]>(
        `SELECT * FROM "BreakEvenFixedCost" ORDER BY "monthlyAmount" DESC, "createdAt" ASC`
      ),
      prisma.$queryRawUnsafe<any[]>(
        `SELECT * FROM "BreakEvenPayrollMember" ORDER BY "createdAt" ASC`
      ),
      prisma.$queryRawUnsafe<any[]>(
        `SELECT * FROM "BreakEvenConfig" WHERE "id" = 'default'`
      ),
    ]);

    const config = configRows[0] || {
      operatingDaysPerMonth: 26,
      weekStartDay: 1,
      revenueMode: 'ALL',
    };

    const requestedMode = String(req.query.mode || config.revenueMode || 'ALL').toUpperCase();
    const activeMode: 'ALL' | 'PAID' = requestedMode === 'PAID' ? 'PAID' : 'ALL';
    const operatingDays = Math.max(
      1,
      Number(req.query.operatingDays || config.operatingDaysPerMonth || 26)
    );

    // 1. Custos fixos mensais estruturais ativos
    const structuralMonthlyTotal = fixedCosts
      .filter((c) => c.active)
      .reduce((acc, c) => acc + Number(c.monthlyAmount || 0), 0);

    // 2. Folha semanal ativa convertida para base mensal (52 / 12)
    const weeklyPayrollTotal = payrollMembers
      .filter((m) => m.active)
      .reduce((acc, m) => acc + Number(m.weeklyAmount || 0), 0);

    const monthlyPayrollEquivalent = weeklyPayrollTotal * WEEKS_PER_MONTH;

    // 3. Metas mínimas (Ponto de Equilíbrio)
    const monthlyGoal = structuralMonthlyTotal + monthlyPayrollEquivalent;
    const weeklyGoal = monthlyGoal / WEEKS_PER_MONTH;
    const dailyGoal = monthlyGoal / operatingDays;
    const dailyGoal26 = monthlyGoal / 26;
    const dailyGoal30 = monthlyGoal / 30;

    // 4. Intervalos de tempo no fuso horário local (Semana iniciando na Segunda-feira)
    const now = new Date();

    // Hoje (00:00:00 até 23:59:59.999 local)
    const dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    const dayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

    // Semana Atual: Segunda-feira (00:00:00) até Domingo (23:59:59.999)
    const jsDay = now.getDay(); // 0 = Dom, 1 = Seg, ..., 6 = Sáb
    const diffToMonday = jsDay === 0 ? -6 : 1 - jsDay;
    const weekStart = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() + diffToMonday,
      0,
      0,
      0,
      0
    );
    const weekEnd = new Date(
      weekStart.getFullYear(),
      weekStart.getMonth(),
      weekStart.getDate() + 6,
      23,
      59,
      59,
      999
    );

    // Mês Atual: Dia 1 (00:00:00) até último dia do mês / momento atual
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
    const lastDayOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    const monthEnd = new Date(
      now.getFullYear(),
      now.getMonth(),
      lastDayOfMonth,
      23,
      59,
      59,
      999
    );

    const [dayBreakdown, weekBreakdown, monthBreakdown] = await Promise.all([
      computeRevenueForRange(dayStart, dayEnd),
      computeRevenueForRange(weekStart, weekEnd),
      computeRevenueForRange(monthStart, monthEnd, {
        year: now.getFullYear(),
        month: now.getMonth() + 1,
      }),
    ]);

    const pickRevenue = (b: PeriodRevenueBreakdown) =>
      activeMode === 'PAID' ? b.totalPaid : b.totalAll;

    const monthNames = [
      'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
      'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
    ];

    res.json({
      generatedAt: now.toISOString(),
      config: {
        operatingDaysPerMonth: operatingDays,
        weekStartDay: 1, // Segunda-feira
        revenueMode: activeMode,
        weeksPerMonthFactor: Number(WEEKS_PER_MONTH.toFixed(4)),
      },
      costsStructure: {
        structuralMonthlyTotal: Number(structuralMonthlyTotal.toFixed(2)),
        weeklyPayrollTotal: Number(weeklyPayrollTotal.toFixed(2)),
        activeEmployeesCount: payrollMembers.filter((m) => m.active).length,
        monthlyPayrollEquivalent: Number(monthlyPayrollEquivalent.toFixed(2)),
        totalMonthlyFixedCost: Number(monthlyGoal.toFixed(2)),
        weeklyFixedCost: Number(weeklyGoal.toFixed(2)),
        dailyFixedCost: Number(dailyGoal.toFixed(2)),
        dailyReference26Days: Number(dailyGoal26.toFixed(2)),
        dailyReference30Days: Number(dailyGoal30.toFixed(2)),
      },
      periods: {
        day: buildBreakEvenMetrics(pickRevenue(dayBreakdown), dailyGoal, dayBreakdown, {
          label: `Hoje (${dayStart.toLocaleDateString('pt-BR')})`,
          startDate: dayStart.toISOString(),
          endDate: dayEnd.toISOString(),
        }),
        week: buildBreakEvenMetrics(pickRevenue(weekBreakdown), weeklyGoal, weekBreakdown, {
          label: `Semana Atual (Seg ${weekStart.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })} a Dom ${weekEnd.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })})`,
          startDate: weekStart.toISOString(),
          endDate: weekEnd.toISOString(),
        }),
        month: buildBreakEvenMetrics(pickRevenue(monthBreakdown), monthlyGoal, monthBreakdown, {
          label: `${monthNames[now.getMonth()]} de ${now.getFullYear()}`,
          startDate: monthStart.toISOString(),
          endDate: monthEnd.toISOString(),
        }),
      },
      fixedCosts,
      payrollMembers,
    });
  } catch (err) {
    next(err);
  }
});

// PUT /api/break-even/config
router.put('/config', authMiddleware, async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    await ensureBreakEvenTables();
    const parsed = z
      .object({
        operatingDaysPerMonth: z.number().int().min(1).max(31).optional(),
        revenueMode: z.enum(['ALL', 'PAID']).optional(),
      })
      .parse(req.body);

    const [current] = await prisma.$queryRawUnsafe<any[]>(
      `SELECT * FROM "BreakEvenConfig" WHERE "id" = 'default'`
    );

    const nextDays = parsed.operatingDaysPerMonth ?? current?.operatingDaysPerMonth ?? 26;
    const nextMode = parsed.revenueMode ?? current?.revenueMode ?? 'ALL';

    await prisma.$executeRawUnsafe(
      `UPDATE "BreakEvenConfig"
       SET "operatingDaysPerMonth" = $1, "revenueMode" = $2, "weekStartDay" = 1, "updatedAt" = NOW()
       WHERE "id" = 'default'`,
      nextDays,
      nextMode
    );

    res.json({ operatingDaysPerMonth: nextDays, revenueMode: nextMode, weekStartDay: 1 });
  } catch (err) {
    next(err);
  }
});

const fixedCostSchema = z.object({
  name: z.string().trim().min(2, 'Informe o nome do custo fixo').max(120),
  category: z.string().trim().optional().default('ESTRUTURAL'),
  monthlyAmount: z.number().min(0),
  active: z.boolean().optional().default(true),
  notes: z.string().trim().nullable().optional(),
});

// POST /api/break-even/fixed-costs
router.post('/fixed-costs', authMiddleware, async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    await ensureBreakEvenTables();
    const data = fixedCostSchema.parse(req.body);
    const id = randomUUID();
    await prisma.$executeRawUnsafe(
      `INSERT INTO "BreakEvenFixedCost" ("id", "name", "category", "monthlyAmount", "active", "notes", "createdAt", "updatedAt")
       VALUES ($1, $2, $3, $4, $5, $6, NOW(), NOW())`,
      id,
      data.name,
      data.category,
      data.monthlyAmount,
      data.active,
      data.notes || null
    );
    const [created] = await prisma.$queryRawUnsafe<any[]>(
      `SELECT * FROM "BreakEvenFixedCost" WHERE "id" = $1`,
      id
    );
    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
});

// PUT /api/break-even/fixed-costs/:id
router.put('/fixed-costs/:id', authMiddleware, async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    await ensureBreakEvenTables();
    const { id } = req.params;
    const data = fixedCostSchema.partial().parse(req.body);
    const [existing] = await prisma.$queryRawUnsafe<any[]>(
      `SELECT * FROM "BreakEvenFixedCost" WHERE "id" = $1`,
      id
    );
    if (!existing) {
      res.status(404).json({ error: 'Custo fixo não encontrado.' });
      return;
    }

    await prisma.$executeRawUnsafe(
      `UPDATE "BreakEvenFixedCost"
       SET "name" = $1, "category" = $2, "monthlyAmount" = $3, "active" = $4, "notes" = $5, "updatedAt" = NOW()
       WHERE "id" = $6`,
      data.name ?? existing.name,
      data.category ?? existing.category,
      data.monthlyAmount ?? existing.monthlyAmount,
      data.active ?? existing.active,
      data.notes !== undefined ? data.notes : existing.notes,
      id
    );
    const [updated] = await prisma.$queryRawUnsafe<any[]>(
      `SELECT * FROM "BreakEvenFixedCost" WHERE "id" = $1`,
      id
    );
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

// DELETE /api/break-even/fixed-costs/:id
router.delete('/fixed-costs/:id', authMiddleware, async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    await ensureBreakEvenTables();
    await prisma.$executeRawUnsafe(
      `DELETE FROM "BreakEvenFixedCost" WHERE "id" = $1`,
      req.params.id
    );
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

const payrollMemberSchema = z.object({
  name: z.string().trim().min(2, 'Informe o nome do funcionário').max(120),
  role: z.string().trim().optional().default('Operador / Lavador'),
  weeklyAmount: z.number().min(0),
  active: z.boolean().optional().default(true),
  notes: z.string().trim().nullable().optional(),
});

// POST /api/break-even/payroll
router.post('/payroll', authMiddleware, async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    await ensureBreakEvenTables();
    const data = payrollMemberSchema.parse(req.body);
    const id = randomUUID();
    await prisma.$executeRawUnsafe(
      `INSERT INTO "BreakEvenPayrollMember" ("id", "name", "role", "weeklyAmount", "active", "notes", "createdAt", "updatedAt")
       VALUES ($1, $2, $3, $4, $5, $6, NOW(), NOW())`,
      id,
      data.name,
      data.role,
      data.weeklyAmount,
      data.active,
      data.notes || null
    );
    const [created] = await prisma.$queryRawUnsafe<any[]>(
      `SELECT * FROM "BreakEvenPayrollMember" WHERE "id" = $1`,
      id
    );
    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
});

// PUT /api/break-even/payroll/:id
router.put('/payroll/:id', authMiddleware, async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    await ensureBreakEvenTables();
    const { id } = req.params;
    const data = payrollMemberSchema.partial().parse(req.body);
    const [existing] = await prisma.$queryRawUnsafe<any[]>(
      `SELECT * FROM "BreakEvenPayrollMember" WHERE "id" = $1`,
      id
    );
    if (!existing) {
      res.status(404).json({ error: 'Funcionário não encontrado.' });
      return;
    }

    await prisma.$executeRawUnsafe(
      `UPDATE "BreakEvenPayrollMember"
       SET "name" = $1, "role" = $2, "weeklyAmount" = $3, "active" = $4, "notes" = $5, "updatedAt" = NOW()
       WHERE "id" = $6`,
      data.name ?? existing.name,
      data.role ?? existing.role,
      data.weeklyAmount ?? existing.weeklyAmount,
      data.active ?? existing.active,
      data.notes !== undefined ? data.notes : existing.notes,
      id
    );
    const [updated] = await prisma.$queryRawUnsafe<any[]>(
      `SELECT * FROM "BreakEvenPayrollMember" WHERE "id" = $1`,
      id
    );
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

// DELETE /api/break-even/payroll/:id
router.delete('/payroll/:id', authMiddleware, async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    await ensureBreakEvenTables();
    await prisma.$executeRawUnsafe(
      `DELETE FROM "BreakEvenPayrollMember" WHERE "id" = $1`,
      req.params.id
    );
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

export default router;
