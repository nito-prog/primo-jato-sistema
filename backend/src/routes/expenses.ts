import { Router, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../prisma';
import { authMiddleware, AuthenticatedRequest } from '../middlewares/auth';
import { ensureExtraServicesTable } from './extraServices';

const router = Router();

export const EXPENSE_CATEGORIES = [
  { id: 'DIARIAS_FUNCIONARIOS', label: 'Diárias dos Funcionários', type: 'EXPENSE', icon: 'badge', color: '#D99A00' },
  { id: 'PRODUTOS_INSUMOS', label: 'Insumos do Lava Jato', type: 'EXPENSE', icon: 'local_car_wash', color: '#2563EB' },
  { id: 'ALUGUEL', label: 'Aluguel do Imóvel', type: 'EXPENSE', icon: 'domain', color: '#8B5CF6' },
  { id: 'ENERGIA_AGUA', label: 'Água e Energia', type: 'EXPENSE', icon: 'bolt', color: '#E39A20' },
  { id: 'AGUA', label: 'Conta de Água', type: 'EXPENSE', icon: 'water_drop', color: '#06B6D4' },
  { id: 'ENERGIA', label: 'Conta de Energia', type: 'EXPENSE', icon: 'electric_bolt', color: '#F59E0B' },
  { id: 'MANUTENCAO', label: 'Manutenção de Equipamentos', type: 'EXPENSE', icon: 'build', color: '#64748B' },
  { id: 'OUTROS', label: 'Outras Despesas', type: 'EXPENSE', icon: 'receipt', color: '#71717A' },
  { id: 'RECEITA_AVULSA', label: 'Receita Avulsa / Balcão', type: 'REVENUE', icon: 'point_of_sale', color: '#22A06B' },
  { id: 'OUTRAS_RECEITAS', label: 'Outras Receitas', type: 'REVENUE', icon: 'savings', color: '#10B981' },
] as const;

const expenseSchema = z.object({
  description: z.string().trim().min(2, 'Descrição deve ter pelo menos 2 caracteres').max(200),
  category: z.string().trim().min(2),
  amount: z.number().positive('O valor deve ser maior que zero'),
  dueDate: z.string().or(z.date()),
  paymentDate: z.string().nullable().optional(),
  status: z.enum(['PAGO', 'PENDENTE']).default('PAGO'),
  paymentMethod: z.string().nullable().optional().default('PIX'),
  recipientOrSupplier: z.string().trim().nullable().optional(),
  notes: z.string().trim().nullable().optional(),
});

function getDateRange(query: {
  month?: string;
  year?: string;
  startDate?: string;
  endDate?: string;
  period?: string;
}): { startDate: Date; endDate: Date; monthLabel: string } {
  const now = new Date();

  if (query.startDate && query.endDate) {
    const [sy, sm, sd] = query.startDate.split('-').map(Number);
    const [ey, em, ed] = query.endDate.split('-').map(Number);
    const startDate = new Date(sy, sm - 1, sd, 0, 0, 0, 0);
    const endDate = new Date(ey, em - 1, ed, 23, 59, 59, 999);
    return {
      startDate,
      endDate,
      monthLabel: `${query.startDate} a ${query.endDate}`,
    };
  }

  if (query.month && query.year) {
    const m = parseInt(query.month, 10);
    const y = parseInt(query.year, 10);
    const startDate = new Date(y, m - 1, 1, 0, 0, 0, 0);
    const lastDay = new Date(y, m, 0).getDate();
    const endDate = new Date(y, m - 1, lastDay, 23, 59, 59, 999);
    const monthNames = [
      'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
      'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
    ];
    return {
      startDate,
      endDate,
      monthLabel: `${monthNames[m - 1]} de ${y}`,
    };
  }

  const period = query.period || 'month';
  if (period === 'today') {
    const startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    const endDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    return { startDate, endDate, monthLabel: 'Hoje' };
  }
  if (period === '7d') {
    const startDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    return { startDate, endDate: now, monthLabel: 'Últimos 7 dias' };
  }
  if (period === '30d') {
    const startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    return { startDate, endDate: now, monthLabel: 'Últimos 30 dias' };
  }
  if (period === 'all') {
    return { startDate: new Date(2024, 0, 1), endDate: now, monthLabel: 'Todo o histórico' };
  }

  // Padrão: Mês atual
  const y = now.getFullYear();
  const m = now.getMonth();
  const startDate = new Date(y, m, 1, 0, 0, 0, 0);
  const lastDay = new Date(y, m + 1, 0).getDate();
  const endDate = new Date(y, m, lastDay, 23, 59, 59, 999);
  const monthNames = [
    'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
    'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
  ];
  return {
    startDate,
    endDate,
    monthLabel: `${monthNames[m]} de ${y}`,
  };
}

// GET /api/expenses/categories - Lista categorias disponíveis
router.get('/categories', authMiddleware, (_req, res) => {
  res.json(EXPENSE_CATEGORIES);
});

// GET /api/expenses/summary - Cálculo consolidado de receitas, despesas e sobra de caixa
router.get('/summary', authMiddleware, async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const { startDate, endDate, monthLabel } = getDateRange(req.query as any);

    // 1. Buscar todas as despesas e receitas manuais no período
    const expenses = await prisma.expense.findMany({
      where: {
        dueDate: {
          gte: startDate,
          lte: endDate,
        },
      },
      orderBy: { dueDate: 'desc' },
    });

    // 2. Buscar ordens de serviço (OS) no período
    const serviceOrders = await prisma.serviceOrder.findMany({
      where: {
        entryDate: {
          gte: startDate,
          lte: endDate,
        },
      },
      select: {
        id: true,
        orderNumber: true,
        finalTotal: true,
        paymentStatus: true,
        paymentMethod: true,
        status: true,
        entryDate: true,
        customer: {
          select: {
            id: true,
            name: true,
            code: true,
          },
        },
        vehicle: {
          select: {
            plate: true,
            brand: true,
            model: true,
          },
        },
      },
      orderBy: { entryDate: 'desc' },
    });

    // Cálculos de Receita das OS do Lava Jato
    const osRevenuePaid = serviceOrders
      .filter((o) => o.paymentStatus === 'PAGO' && o.status !== 'CANCELADO')
      .reduce((acc, o) => acc + o.finalTotal, 0);

    const osRevenuePending = serviceOrders
      .filter((o) => o.paymentStatus === 'PENDENTE' && o.status !== 'CANCELADO')
      .reduce((acc, o) => acc + o.finalTotal, 0);

    const totalOsRevenue = osRevenuePaid + osRevenuePending;

    // Separação entre Despesas e Receitas Manuais
    const manualRevenueItems = expenses.filter((e) => e.category.startsWith('RECEITA'));
    const expenseItems = expenses.filter((e) => !e.category.startsWith('RECEITA'));

    const manualRevenuePaid = manualRevenueItems
      .filter((e) => e.status === 'PAGO')
      .reduce((acc, e) => acc + e.amount, 0);

    const manualRevenuePending = manualRevenueItems
      .filter((e) => e.status === 'PENDENTE')
      .reduce((acc, e) => acc + e.amount, 0);

    // 3. Buscar Outros Serviços (Pintura, Adesivagem, Lâmpadas, Elétrica, etc.)
    await ensureExtraServicesTable();
    const extraServices = await prisma.$queryRawUnsafe<any[]>(
      `SELECT * FROM "ExtraServiceOrder"
       WHERE "serviceDate" >= $1 AND "serviceDate" <= $2
       ORDER BY "serviceDate" DESC`,
      startDate,
      endDate
    );

    const extraServicesPaid = extraServices
      .filter((e) => e.paymentStatus === 'PAGO')
      .reduce((acc, e) => acc + Number(e.totalCharged || 0), 0);

    const extraServicesPending = extraServices
      .filter((e) => e.paymentStatus === 'PENDENTE')
      .reduce((acc, e) => acc + Number(e.totalCharged || 0), 0);

    const totalExtraServicesRevenue = extraServicesPaid + extraServicesPending;

    const extraServicesCost = extraServices.reduce(
      (acc, e) => acc + Number(e.costValue || 0) + (e.laborType === 'CUSTO' ? Number(e.laborValue || 0) : 0),
      0
    );

    const extraServicesProfit = extraServices.reduce(
      (acc, e) => acc + Number(e.profitValue || 0),
      0
    );

    // Totais de Receitas (Faturamento Geral = O.S. + Receitas Avulsas + Outros Serviços)
    const totalRevenuePaid = osRevenuePaid + manualRevenuePaid + extraServicesPaid;
    const totalRevenuePending = osRevenuePending + manualRevenuePending + extraServicesPending;
    const totalRevenue = totalRevenuePaid + totalRevenuePending;

    // Totais de Despesas (Gastos = Despesas lançadas + Custo de peças/terceiros dos Outros Serviços)
    const paidExpenses =
      expenseItems
        .filter((e) => e.status === 'PAGO')
        .reduce((acc, e) => acc + e.amount, 0) + extraServicesCost;

    const pendingExpenses = expenseItems
      .filter((e) => e.status === 'PENDENTE')
      .reduce((acc, e) => acc + e.amount, 0);

    const totalExpenses = paidExpenses + pendingExpenses;

    // Sobra de Caixa da Empresa (Lucro Líquido)
    // - Caixa Realizado: o que realmente entrou menos o que realmente saiu
    const netCashRealized = totalRevenuePaid - paidExpenses;
    // - Caixa Previsto (Competência): faturamento total menos despesas totais do mês
    const netCashProjected = totalRevenue - totalExpenses;

    // Margem de Lucro (% sobre o faturamento total)
    const profitMargin = totalRevenue > 0 ? (netCashProjected / totalRevenue) * 100 : 0;

    // Breakdown por Categoria de Despesas
    const categoryTotals: Record<string, { total: number; count: number; paid: number; pending: number }> = {};
    expenseItems.forEach((e) => {
      if (!categoryTotals[e.category]) {
        categoryTotals[e.category] = { total: 0, count: 0, paid: 0, pending: 0 };
      }
      categoryTotals[e.category].total += e.amount;
      categoryTotals[e.category].count += 1;
      if (e.status === 'PAGO') categoryTotals[e.category].paid += e.amount;
      else categoryTotals[e.category].pending += e.amount;
    });

    const categoryBreakdown = EXPENSE_CATEGORIES
      .filter((c) => c.type === 'EXPENSE')
      .map((cat) => {
        const stats = categoryTotals[cat.id] || { total: 0, count: 0, paid: 0, pending: 0 };
        return {
          categoryId: cat.id,
          label: cat.label,
          icon: cat.icon,
          color: cat.color,
          total: stats.total,
          paid: stats.paid,
          pending: stats.pending,
          count: stats.count,
          percentage: totalExpenses > 0 ? (stats.total / totalExpenses) * 100 : 0,
        };
      })
      .sort((a, b) => b.total - a.total);

    // Evolução diária (fluxo de caixa diário para gráficos)
    const dailyMap: Record<string, { date: string; revenue: number; expense: number; balance: number }> = {};

    // Adiciona receitas de OS
    serviceOrders.forEach((o) => {
      if (o.status === 'CANCELADO') return;
      const d = o.entryDate.toISOString().split('T')[0];
      if (!dailyMap[d]) dailyMap[d] = { date: d, revenue: 0, expense: 0, balance: 0 };
      dailyMap[d].revenue += o.finalTotal;
    });

    // Adiciona despesas e receitas manuais
    expenses.forEach((e) => {
      const d = e.dueDate.toISOString().split('T')[0];
      if (!dailyMap[d]) dailyMap[d] = { date: d, revenue: 0, expense: 0, balance: 0 };
      if (e.category.startsWith('RECEITA')) {
        dailyMap[d].revenue += e.amount;
      } else {
        dailyMap[d].expense += e.amount;
      }
    });

    // Adiciona Outros Serviços no fluxo diário
    extraServices.forEach((es) => {
      const dt = new Date(es.serviceDate);
      const d = dt.toISOString().split('T')[0];
      if (!dailyMap[d]) dailyMap[d] = { date: d, revenue: 0, expense: 0, balance: 0 };
      dailyMap[d].revenue += Number(es.totalCharged || 0);
      const esCost = Number(es.costValue || 0) + (es.laborType === 'CUSTO' ? Number(es.laborValue || 0) : 0);
      dailyMap[d].expense += esCost;
    });

    // Calcula saldo diário
    const dailyTimeline = Object.values(dailyMap)
      .map((item) => ({ ...item, balance: item.revenue - item.expense }))
      .sort((a, b) => a.date.localeCompare(b.date));

    res.json({
      periodLabel: monthLabel,
      startDate: startDate.toISOString(),
      endDate: endDate.toISOString(),
      revenue: {
        totalRevenue,
        totalRevenuePaid,
        totalRevenuePending,
        osRevenuePaid,
        osRevenuePending,
        totalOsRevenue,
        manualRevenuePaid,
        manualRevenuePending,
        extraServicesPaid,
        extraServicesPending,
        totalExtraServicesRevenue,
        serviceOrdersCount: serviceOrders.length,
      },
      extraServices: {
        count: extraServices.length,
        totalCharged: totalExtraServicesRevenue,
        paidTotal: extraServicesPaid,
        pendingTotal: extraServicesPending,
        totalCost: extraServicesCost,
        totalProfit: extraServicesProfit,
      },
      expenses: {
        totalExpenses,
        paidExpenses,
        pendingExpenses,
        extraServicesCost,
        expensesCount: expenseItems.length,
        pendingCount: expenseItems.filter((e) => e.status === 'PENDENTE').length,
      },
      cashBalance: {
        netCashRealized,
        netCashProjected,
        profitMargin,
        status: netCashProjected >= 0 ? 'LUCRO' : 'PREJUIZO',
      },
      categoryBreakdown,
      dailyTimeline,
      serviceOrdersList: serviceOrders.filter((o) => o.status !== 'CANCELADO'),
      extraServicesList: extraServices,
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/expenses - Lista despesas e lançamentos com filtros
router.get('/', authMiddleware, async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const { startDate, endDate } = getDateRange(req.query as any);
    const { category, status, type, search } = req.query as {
      category?: string;
      status?: string;
      type?: string; // 'EXPENSE' | 'REVENUE' | 'ALL'
      search?: string;
    };

    const whereClause: any = {
      dueDate: {
        gte: startDate,
        lte: endDate,
      },
    };

    if (category && category !== 'ALL') {
      whereClause.category = category;
    }

    if (status && status !== 'TODOS') {
      whereClause.status = status;
    }

    if (type === 'EXPENSE') {
      whereClause.NOT = { category: { startsWith: 'RECEITA' } };
    } else if (type === 'REVENUE') {
      whereClause.category = { startsWith: 'RECEITA' };
    }

    if (search && search.trim()) {
      const q = search.trim();
      whereClause.OR = [
        { description: { contains: q, mode: 'insensitive' } },
        { recipientOrSupplier: { contains: q, mode: 'insensitive' } },
        { notes: { contains: q, mode: 'insensitive' } },
      ];
    }

    const items = await prisma.expense.findMany({
      where: whereClause,
      orderBy: { dueDate: 'desc' },
      take: 500,
    });

    res.json(items);
  } catch (err) {
    next(err);
  }
});

function parseLocalDate(val: string | Date): Date {
  if (val instanceof Date) return val;
  const trimmed = String(val).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const [y, m, d] = trimmed.split('-').map(Number);
    return new Date(y, m - 1, d, 12, 0, 0, 0);
  }
  return new Date(trimmed);
}

// POST /api/expenses - Criar nova despesa ou receita avulsa
router.post('/', authMiddleware, async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const parsed = expenseSchema.parse(req.body);
    const dueDate = parseLocalDate(parsed.dueDate);
    const paymentDate = parsed.paymentDate
      ? parseLocalDate(parsed.paymentDate)
      : parsed.status === 'PAGO'
      ? new Date()
      : null;

    const created = await prisma.expense.create({
      data: {
        description: parsed.description,
        category: parsed.category,
        amount: parsed.amount,
        dueDate,
        paymentDate,
        status: parsed.status,
        paymentMethod: parsed.paymentMethod || 'PIX',
        recipientOrSupplier: parsed.recipientOrSupplier || null,
        notes: parsed.notes || null,
        createdById: req.user?.id || null,
      },
    });

    if (req.user) {
      await prisma.auditLog.create({
        data: {
          userId: req.user.id,
          action: 'CREATE',
          resource: 'Expense',
          resourceId: created.id,
          detailsJson: JSON.stringify({
            description: created.description,
            amount: created.amount,
            category: created.category,
            status: created.status,
          }),
        },
      });
    }

    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
});

// PUT /api/expenses/:id - Atualizar despesa
router.put('/:id', authMiddleware, async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const id = String(req.params.id);
    const parsed = expenseSchema.parse(req.body);

    const existing = await prisma.expense.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({ error: 'Lançamento não encontrado' });
      return;
    }

    const dueDate = parseLocalDate(parsed.dueDate);
    const paymentDate = parsed.paymentDate
      ? parseLocalDate(parsed.paymentDate)
      : parsed.status === 'PAGO' && !existing.paymentDate
      ? new Date()
      : existing.paymentDate;

    const updated = await prisma.expense.update({
      where: { id },
      data: {
        description: parsed.description,
        category: parsed.category,
        amount: parsed.amount,
        dueDate,
        paymentDate,
        status: parsed.status,
        paymentMethod: parsed.paymentMethod || 'PIX',
        recipientOrSupplier: parsed.recipientOrSupplier || null,
        notes: parsed.notes || null,
      },
    });

    if (req.user) {
      await prisma.auditLog.create({
        data: {
          userId: req.user.id,
          action: 'UPDATE',
          resource: 'Expense',
          resourceId: updated.id,
          detailsJson: JSON.stringify({
            description: updated.description,
            amount: updated.amount,
            category: updated.category,
            status: updated.status,
          }),
        },
      });
    }

    res.json(updated);
  } catch (err) {
    next(err);
  }
});

// PATCH /api/expenses/:id/toggle-status - Alternar status entre PAGO e PENDENTE
router.patch('/:id/toggle-status', authMiddleware, async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const id = String(req.params.id);
    const existing = await prisma.expense.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({ error: 'Lançamento não encontrado' });
      return;
    }

    const newStatus = existing.status === 'PAGO' ? 'PENDENTE' : 'PAGO';
    const updated = await prisma.expense.update({
      where: { id },
      data: {
        status: newStatus,
        paymentDate: newStatus === 'PAGO' ? new Date() : null,
      },
    });

    res.json(updated);
  } catch (err) {
    next(err);
  }
});

// DELETE /api/expenses/:id - Excluir despesa
router.delete('/:id', authMiddleware, async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const id = String(req.params.id);
    const existing = await prisma.expense.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({ error: 'Lançamento não encontrado' });
      return;
    }

    await prisma.expense.delete({ where: { id } });

    if (req.user) {
      await prisma.auditLog.create({
        data: {
          userId: req.user.id,
          action: 'DELETE',
          resource: 'Expense',
          resourceId: id,
          detailsJson: JSON.stringify({
            description: existing.description,
            amount: existing.amount,
            category: existing.category,
          }),
        },
      });
    }

    res.status(204).send();
  } catch (err) {
    next(err);
  }
});

export default router;
