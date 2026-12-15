import { Router, Response } from 'express';
import { z } from 'zod';
import { randomUUID } from 'crypto';
import { prisma } from '../prisma';
import { authMiddleware, AuthenticatedRequest } from '../middlewares/auth';
import { ensureExtraServicesTable } from './extraServices';
import { computeOrdersPaidAndPending } from './installments';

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
        id: true,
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

  const { paid: osPaid, pending: osPending } = await computeOrdersPaidAndPending(orders);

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
    // Suporta parâmetros opcionais refDate (YYYY-MM-DD), refWeek (YYYY-MM-DD) e refMonth (YYYY-MM)
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    const weekDayNames = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

    // Dia de referência (padrão: Hoje)
    let refDayDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    const qRefDate = typeof req.query.refDate === 'string' ? req.query.refDate.trim() : '';
    if (/^\d{4}-\d{2}-\d{2}$/.test(qRefDate)) {
      const [ry, rm, rd] = qRefDate.split('-').map(Number);
      if (ry >= 2000 && ry <= 2100 && rm >= 1 && rm <= 12 && rd >= 1 && rd <= 31) {
        refDayDate = new Date(ry, rm - 1, rd, 0, 0, 0, 0);
      }
    }
    const dayStart = new Date(
      refDayDate.getFullYear(),
      refDayDate.getMonth(),
      refDayDate.getDate(),
      0,
      0,
      0,
      0
    );
    const dayEnd = new Date(
      refDayDate.getFullYear(),
      refDayDate.getMonth(),
      refDayDate.getDate(),
      23,
      59,
      59,
      999
    );
    const isTodaySelected = dayStart.getTime() === todayStart.getTime();

    // Semana de referência: Segunda-feira (00:00:00) até Domingo (23:59:59.999)
    let weekAnchor = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    const qRefWeek = typeof req.query.refWeek === 'string' ? req.query.refWeek.trim() : '';
    if (/^\d{4}-\d{2}-\d{2}$/.test(qRefWeek)) {
      const [wy, wm, wd] = qRefWeek.split('-').map(Number);
      if (wy >= 2000 && wy <= 2100 && wm >= 1 && wm <= 12 && wd >= 1 && wd <= 31) {
        weekAnchor = new Date(wy, wm - 1, wd, 0, 0, 0, 0);
      }
    }
    const jsDay = weekAnchor.getDay(); // 0 = Dom, 1 = Seg, ..., 6 = Sáb
    const diffToMonday = jsDay === 0 ? -6 : 1 - jsDay;
    const weekStart = new Date(
      weekAnchor.getFullYear(),
      weekAnchor.getMonth(),
      weekAnchor.getDate() + diffToMonday,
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
    const nowJsDay = now.getDay();
    const nowDiffToMonday = nowJsDay === 0 ? -6 : 1 - nowJsDay;
    const currentMonday = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() + nowDiffToMonday,
      0,
      0,
      0,
      0
    );
    const isCurrentWeekSelected = weekStart.getTime() === currentMonday.getTime();

    // Mês de referência (padrão: Mês Atual)
    let refMonthYear = now.getFullYear();
    let refMonthNum = now.getMonth() + 1; // 1..12
    const qRefMonth = typeof req.query.refMonth === 'string' ? req.query.refMonth.trim() : '';
    if (/^\d{4}-\d{2}$/.test(qRefMonth)) {
      const [my, mm] = qRefMonth.split('-').map(Number);
      if (my >= 2000 && my <= 2100 && mm >= 1 && mm <= 12) {
        refMonthYear = my;
        refMonthNum = mm;
      }
    }
    const monthStart = new Date(refMonthYear, refMonthNum - 1, 1, 0, 0, 0, 0);
    const lastDayOfMonth = new Date(refMonthYear, refMonthNum, 0).getDate();
    const monthEnd = new Date(refMonthYear, refMonthNum - 1, lastDayOfMonth, 23, 59, 59, 999);

    const [dayBreakdown, weekBreakdown, monthBreakdown] = await Promise.all([
      computeRevenueForRange(dayStart, dayEnd),
      computeRevenueForRange(weekStart, weekEnd),
      computeRevenueForRange(monthStart, monthEnd, {
        year: refMonthYear,
        month: refMonthNum,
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
          label: isTodaySelected
            ? `Hoje (${dayStart.toLocaleDateString('pt-BR')})`
            : `${dayStart.toLocaleDateString('pt-BR')} (${weekDayNames[dayStart.getDay()]})`,
          startDate: dayStart.toISOString(),
          endDate: dayEnd.toISOString(),
        }),
        week: buildBreakEvenMetrics(pickRevenue(weekBreakdown), weeklyGoal, weekBreakdown, {
          label: isCurrentWeekSelected
            ? `Semana Atual (Seg ${weekStart.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })} a Dom ${weekEnd.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })})`
            : `Seg ${weekStart.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' })} a Dom ${weekEnd.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' })}`,
          startDate: weekStart.toISOString(),
          endDate: weekEnd.toISOString(),
        }),
        month: buildBreakEvenMetrics(pickRevenue(monthBreakdown), monthlyGoal, monthBreakdown, {
          label: `${monthNames[refMonthNum - 1]} de ${refMonthYear}`,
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

// GET /api/break-even/history - Histórico de Dias, Semanas (Seg-Dom), Meses e Anos Anteriores
router.get('/history', authMiddleware, async (req: AuthenticatedRequest, res: Response, next) => {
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

    const granularityRaw = String(req.query.granularity || 'DAYS').toUpperCase();
    const granularity: 'DAYS' | 'WEEKS' | 'MONTHS' | 'YEARS' =
      granularityRaw === 'WEEKS' || granularityRaw === 'MONTHS' || granularityRaw === 'YEARS'
        ? granularityRaw
        : 'DAYS';

    const requestedMode = String(req.query.mode || config.revenueMode || 'ALL').toUpperCase();
    const activeMode: 'ALL' | 'PAID' = requestedMode === 'PAID' ? 'PAID' : 'ALL';
    const operatingDays = Math.max(
      1,
      Number(req.query.operatingDays || config.operatingDaysPerMonth || 26)
    );

    const structuralMonthlyTotal = fixedCosts
      .filter((c) => c.active)
      .reduce((acc, c) => acc + Number(c.monthlyAmount || 0), 0);
    const weeklyPayrollTotal = payrollMembers
      .filter((m) => m.active)
      .reduce((acc, m) => acc + Number(m.weeklyAmount || 0), 0);
    const monthlyPayrollEquivalent = weeklyPayrollTotal * WEEKS_PER_MONTH;

    const monthlyGoal = structuralMonthlyTotal + monthlyPayrollEquivalent;
    const weeklyGoal = monthlyGoal / WEEKS_PER_MONTH;
    const dailyGoal = monthlyGoal / operatingDays;
    const annualGoal = monthlyGoal * 12;

    const now = new Date();
    const monthNames = [
      'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
      'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
    ];
    const weekDayShort = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

    interface TimeBucket {
      key: string;
      label: string;
      subLabel: string;
      start: Date;
      end: Date;
      metaMinima: number;
      year?: number;
      month?: number;
    }

    const buckets: TimeBucket[] = [];

    const parseValidDate = (raw?: string): Date | null => {
      if (!raw || !/^\d{4}-\d{2}-\d{2}$/.test(raw.trim())) return null;
      const [y, m, d] = raw.trim().split('-').map(Number);
      if (!y || y < 2000 || y > 2100 || !m || m < 1 || m > 12 || !d || d < 1 || d > 31) {
        return null;
      }
      const dt = new Date(y, m - 1, d, 0, 0, 0, 0);
      return isNaN(dt.getTime()) ? null : dt;
    };

    const snapToMonday = (d: Date): Date => {
      const jsD = d.getDay();
      const diff = jsD === 0 ? -6 : 1 - jsD;
      return new Date(d.getFullYear(), d.getMonth(), d.getDate() + diff, 0, 0, 0, 0);
    };

    if (granularity === 'DAYS') {
      let startD: Date;
      let endD: Date;
      const parsedStart = parseValidDate(req.query.startDate as string | undefined);
      const parsedEnd = parseValidDate(req.query.endDate as string | undefined);

      if (parsedStart && parsedEnd) {
        if (parsedStart.getTime() <= parsedEnd.getTime()) {
          startD = new Date(parsedStart.getFullYear(), parsedStart.getMonth(), parsedStart.getDate(), 0, 0, 0, 0);
          endD = new Date(parsedEnd.getFullYear(), parsedEnd.getMonth(), parsedEnd.getDate(), 23, 59, 59, 999);
        } else {
          // Inverter automaticamente se o usuário selecionou data inicial maior que a final
          startD = new Date(parsedEnd.getFullYear(), parsedEnd.getMonth(), parsedEnd.getDate(), 0, 0, 0, 0);
          endD = new Date(parsedStart.getFullYear(), parsedStart.getMonth(), parsedStart.getDate(), 23, 59, 59, 999);
        }
      } else if (parsedStart) {
        startD = new Date(parsedStart.getFullYear(), parsedStart.getMonth(), parsedStart.getDate(), 0, 0, 0, 0);
        endD = new Date(parsedStart.getFullYear(), parsedStart.getMonth(), parsedStart.getDate(), 23, 59, 59, 999);
      } else {
        const daysCount = Math.min(366, Math.max(1, Number(req.query.count) || 15));
        endD = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
        startD = new Date(
          now.getFullYear(),
          now.getMonth(),
          now.getDate() - (daysCount - 1),
          0,
          0,
          0,
          0
        );
      }

      const cursor = new Date(startD.getFullYear(), startD.getMonth(), startD.getDate(), 0, 0, 0, 0);
      let guard = 0;
      while (cursor.getTime() <= endD.getTime() && guard < 400) {
        const bStart = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate(), 0, 0, 0, 0);
        const bEnd = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate(), 23, 59, 59, 999);
        const iso = `${bStart.getFullYear()}-${String(bStart.getMonth() + 1).padStart(2, '0')}-${String(bStart.getDate()).padStart(2, '0')}`;
        buckets.push({
          key: iso,
          label: bStart.toLocaleDateString('pt-BR'),
          subLabel: weekDayShort[bStart.getDay()],
          start: bStart,
          end: bEnd,
          metaMinima: dailyGoal,
        });
        cursor.setDate(cursor.getDate() + 1);
        guard++;
      }
    } else if (granularity === 'WEEKS') {
      const currentWeekMonday = snapToMonday(now);
      const parsedWStart = parseValidDate(req.query.startDate as string | undefined);
      const parsedWEnd = parseValidDate(req.query.endDate as string | undefined);

      if (parsedWStart && parsedWEnd) {
        let mStart = snapToMonday(parsedWStart);
        let mEnd = snapToMonday(parsedWEnd);
        if (mStart.getTime() > mEnd.getTime()) {
          const tmp = mStart;
          mStart = mEnd;
          mEnd = tmp;
        }
        const cursor = new Date(mStart);
        let guard = 0;
        while (cursor.getTime() <= mEnd.getTime() && guard < 156) {
          const wStart = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate(), 0, 0, 0, 0);
          const wEnd = new Date(
            wStart.getFullYear(),
            wStart.getMonth(),
            wStart.getDate() + 6,
            23,
            59,
            59,
            999
          );
          const sFmt = wStart.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
          const eFmt = wEnd.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
          const isoKey = `${wStart.getFullYear()}-${String(wStart.getMonth() + 1).padStart(2, '0')}-${String(wStart.getDate()).padStart(2, '0')}`;
          buckets.push({
            key: `W-${isoKey}`,
            label: `Seg ${sFmt} a Dom ${eFmt}`,
            subLabel: wStart.getTime() === currentWeekMonday.getTime() ? 'Semana Atual' : 'Seg–Dom',
            start: wStart,
            end: wEnd,
            metaMinima: weeklyGoal,
          });
          cursor.setDate(cursor.getDate() + 7);
          guard++;
        }
      } else {
        const weeksCount = Math.min(104, Math.max(1, Number(req.query.count) || 12));
        for (let i = weeksCount - 1; i >= 0; i--) {
          const wStart = new Date(
            currentWeekMonday.getFullYear(),
            currentWeekMonday.getMonth(),
            currentWeekMonday.getDate() - i * 7,
            0,
            0,
            0,
            0
          );
          const wEnd = new Date(
            wStart.getFullYear(),
            wStart.getMonth(),
            wStart.getDate() + 6,
            23,
            59,
            59,
            999
          );
          const sFmt = wStart.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
          const eFmt = wEnd.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
          const isoKey = `${wStart.getFullYear()}-${String(wStart.getMonth() + 1).padStart(2, '0')}-${String(wStart.getDate()).padStart(2, '0')}`;
          buckets.push({
            key: `W-${isoKey}`,
            label: `Seg ${sFmt} a Dom ${eFmt}`,
            subLabel: i === 0 ? 'Semana Atual' : `Há ${i} sem.`,
            start: wStart,
            end: wEnd,
            metaMinima: weeklyGoal,
          });
        }
      }
    } else if (granularity === 'MONTHS') {
      const qStartMonth = typeof req.query.startMonth === 'string' ? req.query.startMonth.trim() : '';
      const qEndMonth = typeof req.query.endMonth === 'string' ? req.query.endMonth.trim() : '';
      const targetYear = req.query.year ? Number(req.query.year) : null;

      if (/^\d{4}-\d{2}$/.test(qStartMonth) && /^\d{4}-\d{2}$/.test(qEndMonth)) {
        let [sy, sm] = qStartMonth.split('-').map(Number);
        let [ey, em] = qEndMonth.split('-').map(Number);
        if (sy >= 2000 && sy <= 2100 && ey >= 2000 && ey <= 2100 && sm >= 1 && sm <= 12 && em >= 1 && em <= 12) {
          if (sy * 12 + sm > ey * 12 + em) {
            [sy, ey] = [ey, sy];
            [sm, em] = [em, sm];
          }
          let curY = sy;
          let curM = sm;
          let guard = 0;
          while (curY * 12 + curM <= ey * 12 + em && guard < 120) {
            const mStart = new Date(curY, curM - 1, 1, 0, 0, 0, 0);
            const lastDay = new Date(curY, curM, 0).getDate();
            const mEnd = new Date(curY, curM - 1, lastDay, 23, 59, 59, 999);
            buckets.push({
              key: `${curY}-${String(curM).padStart(2, '0')}`,
              label: `${monthNames[curM - 1]} de ${curY}`,
              subLabel: `${String(curM).padStart(2, '0')}/${curY}`,
              start: mStart,
              end: mEnd,
              metaMinima: monthlyGoal,
              year: curY,
              month: curM,
            });
            curM++;
            if (curM > 12) {
              curM = 1;
              curY++;
            }
            guard++;
          }
        }
      } else if (targetYear && targetYear >= 2000 && targetYear <= 2100) {
        const maxMonth = targetYear === now.getFullYear() ? now.getMonth() + 1 : 12;
        for (let m = 1; m <= maxMonth; m++) {
          const mStart = new Date(targetYear, m - 1, 1, 0, 0, 0, 0);
          const lastDay = new Date(targetYear, m, 0).getDate();
          const mEnd = new Date(targetYear, m - 1, lastDay, 23, 59, 59, 999);
          buckets.push({
            key: `${targetYear}-${String(m).padStart(2, '0')}`,
            label: `${monthNames[m - 1]} de ${targetYear}`,
            subLabel: `${String(m).padStart(2, '0')}/${targetYear}`,
            start: mStart,
            end: mEnd,
            metaMinima: monthlyGoal,
            year: targetYear,
            month: m,
          });
        }
      } else {
        const monthsCount = Math.min(60, Math.max(1, Number(req.query.count) || 12));
        for (let i = monthsCount - 1; i >= 0; i--) {
          const d = new Date(now.getFullYear(), now.getMonth() - i, 1, 0, 0, 0, 0);
          const y = d.getFullYear();
          const m = d.getMonth() + 1;
          const lastDay = new Date(y, m, 0).getDate();
          const mEnd = new Date(y, m - 1, lastDay, 23, 59, 59, 999);
          buckets.push({
            key: `${y}-${String(m).padStart(2, '0')}`,
            label: `${monthNames[m - 1]} de ${y}`,
            subLabel: i === 0 ? 'Mês Atual' : `${String(m).padStart(2, '0')}/${y}`,
            start: d,
            end: mEnd,
            metaMinima: monthlyGoal,
            year: y,
            month: m,
          });
        }
      }
    } else {
      // YEARS
      let startYear = Math.max(2000, Number(req.query.startYear) || 2024);
      let endYear = Math.min(2100, Number(req.query.endYear) || now.getFullYear());
      if (startYear > endYear) {
        [startYear, endYear] = [endYear, startYear];
      }
      for (let y = startYear; y <= endYear; y++) {
        const yStart = new Date(y, 0, 1, 0, 0, 0, 0);
        const yEnd = new Date(y, 11, 31, 23, 59, 59, 999);
        buckets.push({
          key: String(y),
          label: `Ano de ${y}`,
          subLabel: y === now.getFullYear() ? 'Ano Atual' : 'Ano Encerrado',
          start: yStart,
          end: yEnd,
          metaMinima: annualGoal,
          year: y,
        });
      }
    }

    const costsStructurePayload = {
      structuralMonthlyTotal: Number(structuralMonthlyTotal.toFixed(2)),
      weeklyPayrollTotal: Number(weeklyPayrollTotal.toFixed(2)),
      activeEmployeesCount: payrollMembers.filter((m) => m.active).length,
      monthlyPayrollEquivalent: Number(monthlyPayrollEquivalent.toFixed(2)),
      totalMonthlyFixedCost: Number(monthlyGoal.toFixed(2)),
      weeklyFixedCost: Number(weeklyGoal.toFixed(2)),
      dailyFixedCost: Number(dailyGoal.toFixed(2)),
      annualFixedCost: Number(annualGoal.toFixed(2)),
    };

    if (buckets.length === 0) {
      res.json({
        granularity,
        revenueMode: activeMode,
        operatingDaysPerMonth: operatingDays,
        periodTitle: 'Sem período selecionado',
        costsStructure: costsStructurePayload,
        totals: {
          periodsCount: 0,
          periodsMetGoal: 0,
          totalFaturado: 0,
          totalPago: 0,
          totalPendente: 0,
          totalMetaAcumulada: 0,
          faltaAcumulada: 0,
          excedenteAcumulado: 0,
          saldoLiquido: 0,
          percentualAtingido: 0,
        },
        rows: [],
      });
      return;
    }

    const overallStart = buckets[0].start;
    const overallEnd = buckets[buckets.length - 1].end;

    // Buscar todos os lançamentos do intervalo global em lote único
    const [allOrders, allExtras, allManualRevs, allCorpInvoices] = await Promise.all([
      prisma.serviceOrder.findMany({
        where: {
          status: { not: 'CANCELADO' },
          entryDate: { gte: overallStart, lte: overallEnd },
        },
        select: {
          id: true,
          finalTotal: true,
          paymentStatus: true,
          entryDate: true,
        },
      }),
      prisma.$queryRawUnsafe<any[]>(
        `SELECT "serviceDate", "totalCharged", "costValue", "laborValue", "laborType", "profitValue", "paymentStatus"
         FROM "ExtraServiceOrder"
         WHERE "serviceDate" >= $1 AND "serviceDate" <= $2`,
        overallStart,
        overallEnd
      ),
      prisma.expense.findMany({
        where: {
          category: { startsWith: 'RECEITA' },
          dueDate: { gte: overallStart, lte: overallEnd },
        },
        select: {
          amount: true,
          status: true,
          dueDate: true,
        },
      }),
      prisma.$queryRawUnsafe<any[]>(
        `SELECT "year", "month", "amount", "status", "paidAt", "createdAt"
         FROM "CorporateMonthlyInvoice"`
      ),
    ]);

    // Mapear pagamentos parciais de Crediário em lote único
    const partialIds = allOrders
      .filter((o) => o.paymentStatus === 'PARCIAL')
      .map((o) => o.id);
    const partialPaidMap = new Map<string, number>();
    if (partialIds.length > 0) {
      const instRows = await prisma.$queryRawUnsafe<any[]>(
        `SELECT "orderId", COALESCE(SUM("amount"), 0)::float AS paid_sum
         FROM "HouseCreditInstallment"
         WHERE "orderId" = ANY($1) AND "status" = 'PAGO'
         GROUP BY "orderId"`,
        partialIds
      );
      for (const r of instRows) {
        partialPaidMap.set(r.orderId, Number(r.paid_sum || 0));
      }
    }

    const rowsChronological = buckets.map((b) => {
      const sMs = b.start.getTime();
      const eMs = b.end.getTime();

      const bOrders = allOrders.filter((o) => {
        const t = new Date(o.entryDate).getTime();
        return t >= sMs && t <= eMs;
      });

      let osPaid = 0;
      let osPending = 0;
      for (const o of bOrders) {
        if (o.paymentStatus === 'CANCELADO') continue;
        const tot = Number(o.finalTotal || 0);
        if (o.paymentStatus === 'PAGO') {
          osPaid += tot;
        } else if (o.paymentStatus === 'PARCIAL') {
          const p = Math.min(tot, partialPaidMap.get(o.id) || 0);
          osPaid += p;
          osPending += Math.max(0, tot - p);
        } else {
          osPending += tot;
        }
      }

      const bExtras = allExtras.filter((e) => {
        const t = new Date(e.serviceDate).getTime();
        return t >= sMs && t <= eMs;
      });
      const extraPaid = bExtras
        .filter((e) => e.paymentStatus === 'PAGO')
        .reduce((acc, e) => acc + Number(e.totalCharged || 0), 0);
      const extraPending = bExtras
        .filter((e) => e.paymentStatus !== 'PAGO')
        .reduce((acc, e) => acc + Number(e.totalCharged || 0), 0);
      const extraCost = bExtras.reduce(
        (acc, e) =>
          acc +
          Number(e.costValue || 0) +
          (e.laborType === 'CUSTO' ? Number(e.laborValue || 0) : 0),
        0
      );
      const extraProfit = bExtras.reduce((acc, e) => acc + Number(e.profitValue || 0), 0);

      const bManual = allManualRevs.filter((m) => {
        const t = new Date(m.dueDate).getTime();
        return t >= sMs && t <= eMs;
      });
      const manualPaid = bManual
        .filter((m) => m.status === 'PAGO')
        .reduce((acc, m) => acc + Number(m.amount || 0), 0);
      const manualPending = bManual
        .filter((m) => m.status !== 'PAGO')
        .reduce((acc, m) => acc + Number(m.amount || 0), 0);

      const bCorp = allCorpInvoices.filter((c) => {
        if (granularity === 'MONTHS' && b.year && b.month) {
          return Number(c.year) === b.year && Number(c.month) === b.month;
        }
        if (granularity === 'YEARS' && b.year) {
          return Number(c.year) === b.year;
        }
        const refDate = c.paidAt ? new Date(c.paidAt) : new Date(c.createdAt);
        const t = refDate.getTime();
        return t >= sMs && t <= eMs;
      });

      const corporateFixedPaid = bCorp
        .filter((c) => c.status === 'PAGO')
        .reduce((acc, c) => acc + Number(c.amount || 0), 0);
      const corporateFixedPending = bCorp
        .filter((c) => c.status !== 'PAGO')
        .reduce((acc, c) => acc + Number(c.amount || 0), 0);

      const totalPaid = osPaid + extraPaid + manualPaid + corporateFixedPaid;
      const totalPending = osPending + extraPending + manualPending + corporateFixedPending;
      const totalAll = totalPaid + totalPending;

      const breakdown: PeriodRevenueBreakdown = {
        osPaid,
        osPending,
        osCount: bOrders.length,
        extraPaid,
        extraPending,
        extraCost,
        extraProfit,
        extraCount: bExtras.length,
        manualPaid,
        manualPending,
        manualCount: bManual.length,
        corporateFixedPaid,
        corporateFixedPending,
        corporateFixedCount: bCorp.length,
        totalPaid,
        totalPending,
        totalAll,
      };

      const faturado = activeMode === 'PAID' ? totalPaid : totalAll;
      return {
        key: b.key,
        subLabel: b.subLabel,
        ...buildBreakEvenMetrics(faturado, b.metaMinima, breakdown, {
          label: b.label,
          startDate: b.start.toISOString(),
          endDate: b.end.toISOString(),
        }),
      };
    });

    const totalFaturado = rowsChronological.reduce((a, r) => a + r.faturado, 0);
    const totalMetaAcumulada = rowsChronological.reduce((a, r) => a + r.metaMinima, 0);
    const totalPago = rowsChronological.reduce((a, r) => a + r.breakdown.totalPaid, 0);
    const totalPendente = rowsChronological.reduce((a, r) => a + r.breakdown.totalPending, 0);
    const periodsMetGoal = rowsChronological.filter((r) => r.atingiuEquilibrio).length;
    const saldoLiquido = totalFaturado - totalMetaAcumulada;
    const percentualMedio =
      totalMetaAcumulada > 0 ? (totalFaturado / totalMetaAcumulada) * 100 : 0;

    const firstLbl = buckets[0].label;
    const lastLbl = buckets[buckets.length - 1].label;
    const periodTitle =
      buckets.length === 1 ? firstLbl : `${firstLbl} até ${lastLbl}`;

    // Ordenar do mais recente para o mais antigo para exibição na tabela
    const rowsNewestFirst = [...rowsChronological].reverse();

    res.json({
      granularity,
      revenueMode: activeMode,
      operatingDaysPerMonth: operatingDays,
      periodTitle,
      costsStructure: {
        structuralMonthlyTotal: Number(structuralMonthlyTotal.toFixed(2)),
        weeklyPayrollTotal: Number(weeklyPayrollTotal.toFixed(2)),
        activeEmployeesCount: payrollMembers.filter((m) => m.active).length,
        monthlyPayrollEquivalent: Number(monthlyPayrollEquivalent.toFixed(2)),
        totalMonthlyFixedCost: Number(monthlyGoal.toFixed(2)),
        weeklyFixedCost: Number(weeklyGoal.toFixed(2)),
        dailyFixedCost: Number(dailyGoal.toFixed(2)),
        annualFixedCost: Number(annualGoal.toFixed(2)),
      },
      totals: {
        periodsCount: rowsChronological.length,
        periodsMetGoal,
        totalFaturado: Number(totalFaturado.toFixed(2)),
        totalPago: Number(totalPago.toFixed(2)),
        totalPendente: Number(totalPendente.toFixed(2)),
        totalMetaAcumulada: Number(totalMetaAcumulada.toFixed(2)),
        faltaAcumulada: Number(Math.max(totalMetaAcumulada - totalFaturado, 0).toFixed(2)),
        excedenteAcumulado: Number(Math.max(totalFaturado - totalMetaAcumulada, 0).toFixed(2)),
        saldoLiquido: Number(saldoLiquido.toFixed(2)),
        percentualAtingido: Number(percentualMedio.toFixed(2)),
      },
      rows: rowsNewestFirst,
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
