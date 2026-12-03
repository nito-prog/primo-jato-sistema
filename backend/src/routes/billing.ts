import { Router, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../prisma';
import { authMiddleware, AuthenticatedRequest } from '../middlewares/auth';
import { generateUniqueCustomerCode } from '../utils/codeGenerator';

const router = Router();

let billingTablesEnsured = false;
async function ensureBillingTables() {
  if (billingTablesEnsured) return;
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "CorporateContract" (
      "id" TEXT PRIMARY KEY,
      "customerId" TEXT NOT NULL UNIQUE,
      "isMonthlyFixed" BOOLEAN NOT NULL DEFAULT false,
      "monthlyFee" DOUBLE PRECISION NOT NULL DEFAULT 0,
      "billingDay" INTEGER NOT NULL DEFAULT 5,
      "notes" TEXT,
      "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
  `);
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "CorporateWashLog" (
      "id" TEXT PRIMARY KEY,
      "customerId" TEXT NOT NULL,
      "washDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "vehicleModel" TEXT NOT NULL,
      "vehiclePlate" TEXT NOT NULL,
      "serviceDescription" TEXT,
      "notes" TEXT,
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
  `);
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
    );
  `);
  billingTablesEnsured = true;
}

function parseLocalDate(val: string | Date): Date {
  if (val instanceof Date) return val;
  const trimmed = String(val).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const [y, m, d] = trimmed.split('-').map(Number);
    return new Date(y, m - 1, d, 12, 0, 0, 0);
  }
  return new Date(trimmed);
}

function isCorporateCustomer(
  customer: {
    document?: string | null;
    notes?: string | null;
    serviceOrders?: { paymentMethod?: string | null }[];
  },
  hasContract?: boolean
): boolean {
  if (hasContract) return true;
  const cleanDoc = (customer.document || '').replace(/\D/g, '');
  const hasCnpj = cleanDoc.length === 14;
  const hasCorporateTag = (customer.notes || '').includes('[EMPRESA_FATURAR]');
  const hasFaturadoOrders = (customer.serviceOrders || []).some(
    (o) => o.paymentMethod === 'FATURADO'
  );
  return hasCnpj || hasCorporateTag || hasFaturadoOrders;
}

// GET /api/billing/corporate - Lista empresas / clientes a faturar com resumo de O.S., contrato mensal e lavagens
router.get('/corporate', authMiddleware, async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    await ensureBillingTables();

    const search = String(req.query.search || '').trim().toLowerCase();
    const statusFilter = String(req.query.status || 'ALL').toUpperCase();
    const startDate = req.query.startDate as string | undefined;
    const endDate = req.query.endDate as string | undefined;
    const now = new Date();
    const targetMonth = req.query.month ? parseInt(String(req.query.month), 10) : now.getMonth() + 1;
    const targetYear = req.query.year ? parseInt(String(req.query.year), 10) : now.getFullYear();

    const orderWhere: any = {
      paymentMethod: 'FATURADO',
      status: { not: 'CANCELADO' },
    };

    if (startDate && endDate) {
      const [sy, sm, sd] = startDate.split('-').map(Number);
      const [ey, em, ed] = endDate.split('-').map(Number);
      orderWhere.entryDate = {
        gte: new Date(sy, sm - 1, sd, 0, 0, 0, 0),
        lte: new Date(ey, em - 1, ed, 23, 59, 59, 999),
      };
    }

    const [customers, contracts, washLogs, monthlyInvoices] = await Promise.all([
      prisma.customer.findMany({
        include: {
          vehicles: {
            where: { deletedAt: null },
          },
          serviceOrders: {
            where: orderWhere,
            orderBy: { entryDate: 'desc' },
            include: {
              vehicle: {
                select: { id: true, plate: true, brand: true, model: true, color: true },
              },
              items: {
                include: {
                  service: { select: { id: true, name: true } },
                },
              },
            },
          },
        },
        orderBy: { name: 'asc' },
      }),
      prisma.$queryRawUnsafe<any[]>(`SELECT * FROM "CorporateContract"`),
      prisma.$queryRawUnsafe<any[]>(
        `SELECT * FROM "CorporateWashLog" ORDER BY "washDate" DESC, "createdAt" DESC LIMIT 1000`
      ),
      prisma.$queryRawUnsafe<any[]>(
        `SELECT * FROM "CorporateMonthlyInvoice" WHERE "year" = $1 AND "month" = $2`,
        targetYear,
        targetMonth
      ),
    ]);

    const contractByCustomer = new Map<string, any>();
    for (const c of contracts) contractByCustomer.set(c.customerId, c);

    const washesByCustomer = new Map<string, any[]>();
    for (const w of washLogs) {
      const list = washesByCustomer.get(w.customerId) || [];
      list.push({
        id: w.id,
        customerId: w.customerId,
        washDate: w.washDate,
        vehicleModel: w.vehicleModel,
        vehiclePlate: w.vehiclePlate,
        serviceDescription: w.serviceDescription,
        notes: w.notes,
        createdAt: w.createdAt,
      });
      washesByCustomer.set(w.customerId, list);
    }

    const invoiceByCustomer = new Map<string, any>();
    for (const inv of monthlyInvoices) invoiceByCustomer.set(inv.customerId, inv);

    const corporateList = customers
      .filter((c) => isCorporateCustomer(c, contractByCustomer.has(c.id)))
      .map((c) => {
        const orders = c.serviceOrders || [];
        const pendingOrders = orders.filter(
          (o) => o.paymentStatus === 'PENDENTE' || o.paymentStatus === 'PARCIAL'
        );
        const paidOrders = orders.filter((o) => o.paymentStatus === 'PAGO');

        const rawContract = contractByCustomer.get(c.id);
        const contract = rawContract
          ? {
              isMonthlyFixed: Boolean(rawContract.isMonthlyFixed),
              monthlyFee: Number(rawContract.monthlyFee || 0),
              billingDay: Number(rawContract.billingDay || 5),
              notes: rawContract.notes || null,
            }
          : null;

        const rawInvoice = invoiceByCustomer.get(c.id);
        const monthlyInvoice =
          contract?.isMonthlyFixed && contract.monthlyFee > 0
            ? {
                id: rawInvoice?.id || null,
                year: targetYear,
                month: targetMonth,
                amount: rawInvoice ? Number(rawInvoice.amount) : contract.monthlyFee,
                status: (rawInvoice?.status || 'PENDENTE') as 'PENDENTE' | 'PAGO',
                paymentMethod: rawInvoice?.paymentMethod || null,
                paidAt: rawInvoice?.paidAt || null,
                notes: rawInvoice?.notes || null,
              }
            : null;

        const ordersPendingTotal = pendingOrders.reduce((sum, o) => sum + o.finalTotal, 0);
        const ordersPaidTotal = paidOrders.reduce((sum, o) => sum + o.finalTotal, 0);

        const monthlyPending =
          monthlyInvoice && monthlyInvoice.status !== 'PAGO' ? monthlyInvoice.amount : 0;
        const monthlyPaid =
          monthlyInvoice && monthlyInvoice.status === 'PAGO' ? monthlyInvoice.amount : 0;

        const totalPending = ordersPendingTotal + monthlyPending;
        const totalPaid = ordersPaidTotal + monthlyPaid;
        const totalBilled = totalPending + totalPaid;

        const customerWashes = washesByCustomer.get(c.id) || [];

        return {
          id: c.id,
          code: c.code,
          name: c.name,
          phone: c.phone,
          whatsapp: c.whatsapp,
          email: c.email,
          document: c.document,
          address: c.address,
          notes: (c.notes || '').replace('[EMPRESA_FATURAR]', '').trim() || null,
          vehiclesCount: c.vehicles.length,
          vehicles: c.vehicles,
          totalPending,
          totalPaid,
          totalBilled,
          pendingCount: pendingOrders.length + (monthlyPending > 0 ? 1 : 0),
          paidCount: paidOrders.length + (monthlyPaid > 0 ? 1 : 0),
          ordersCount: orders.length,
          orders,
          contract,
          monthlyInvoice,
          washLogs: customerWashes,
        };
      })
      .filter((c) => {
        if (search) {
          const matchesName = c.name.toLowerCase().includes(search);
          const matchesDoc = (c.document || '').toLowerCase().includes(search);
          const matchesCode = c.code.toLowerCase().includes(search);
          const matchesPlate = c.vehicles.some((v) =>
            v.plate.toLowerCase().includes(search)
          );
          const matchesWashPlate = c.washLogs.some(
            (w) =>
              w.vehiclePlate.toLowerCase().includes(search) ||
              w.vehicleModel.toLowerCase().includes(search)
          );
          if (!matchesName && !matchesDoc && !matchesCode && !matchesPlate && !matchesWashPlate) {
            return false;
          }
        }
        if (statusFilter === 'PENDENTE') return c.pendingCount > 0;
        if (statusFilter === 'PAGO') return c.paidCount > 0 && c.pendingCount === 0;
        return true;
      })
      .sort((a, b) => b.totalPending - a.totalPending);

    const summary = {
      companiesCount: corporateList.length,
      companiesWithPendingCount: corporateList.filter((c) => c.pendingCount > 0).length,
      totalPendingAmount: corporateList.reduce((sum, c) => sum + c.totalPending, 0),
      totalPaidAmount: corporateList.reduce((sum, c) => sum + c.totalPaid, 0),
      totalBilledAmount: corporateList.reduce((sum, c) => sum + c.totalBilled, 0),
      pendingOrdersCount: corporateList.reduce((sum, c) => sum + c.pendingCount, 0),
      month: targetMonth,
      year: targetYear,
    };

    res.json({
      summary,
      companies: corporateList,
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/billing/corporate - Cadastrar nova empresa / cliente a faturar
router.post('/corporate', authMiddleware, async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    await ensureBillingTables();

    const schema = z.object({
      name: z.string().trim().min(2, 'Razão social ou nome da empresa é obrigatório'),
      document: z.string().trim().optional().or(z.literal('')),
      phone: z.string().trim().min(8, 'Telefone é obrigatório'),
      whatsapp: z.string().trim().optional().or(z.literal('')),
      email: z.string().trim().email('E-mail inválido').optional().or(z.literal('')),
      address: z.string().trim().optional().or(z.literal('')),
      notes: z.string().trim().optional().or(z.literal('')),
      isMonthlyFixed: z.boolean().optional().default(false),
      monthlyFee: z.coerce.number().nonnegative().optional().default(0),
      billingDay: z.coerce.number().int().min(1).max(31).optional().default(5),
    });

    const data = schema.parse(req.body);
    const code = await generateUniqueCustomerCode();
    const cleanWhatsapp = (data.whatsapp || data.phone).replace(/\D/g, '');
    const formattedNotes = data.notes
      ? `[EMPRESA_FATURAR] ${data.notes}`
      : '[EMPRESA_FATURAR]';

    const company = await prisma.customer.create({
      data: {
        code,
        name: data.name,
        phone: data.phone,
        whatsapp: cleanWhatsapp.startsWith('55') ? cleanWhatsapp : `55${cleanWhatsapp}`,
        email: data.email || null,
        document: data.document || null,
        address: data.address || null,
        notes: formattedNotes,
        privacyConsent: true,
        whatsappAuthorized: true,
        consentDate: new Date(),
        consentOrigin: 'BALCAO',
      },
    });

    if (data.isMonthlyFixed) {
      const contractId = `ctr_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      await prisma.$executeRawUnsafe(
        `INSERT INTO "CorporateContract" ("id", "customerId", "isMonthlyFixed", "monthlyFee", "billingDay", "notes", "updatedAt")
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        contractId,
        company.id,
        true,
        data.monthlyFee,
        data.billingDay,
        data.notes || null,
        new Date()
      );
    }

    await prisma.auditLog.create({
      data: {
        userId: req.user?.id,
        action: 'CREATE_CORPORATE_CUSTOMER',
        resource: 'Customer',
        resourceId: company.id,
        detailsJson: JSON.stringify({
          name: company.name,
          code: company.code,
          document: company.document,
          isMonthlyFixed: data.isMonthlyFixed,
          monthlyFee: data.monthlyFee,
        }),
        ipAddress: req.ip || '127.0.0.1',
      },
    });

    res.status(201).json(company);
  } catch (err) {
    next(err);
  }
});

// PUT /api/billing/corporate/:customerId/contract - Configurar ou atualizar contrato de mensalidade fixa
router.put('/corporate/:customerId/contract', authMiddleware, async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    await ensureBillingTables();
    const customerId = String(req.params.customerId);
    const data = z
      .object({
        isMonthlyFixed: z.boolean(),
        monthlyFee: z.coerce.number().nonnegative(),
        billingDay: z.coerce.number().int().min(1).max(31).default(5),
        notes: z.string().nullable().optional(),
      })
      .parse(req.body);

    const existing = await prisma.$queryRawUnsafe<any[]>(
      `SELECT "id" FROM "CorporateContract" WHERE "customerId" = $1`,
      customerId
    );

    const now = new Date();
    if (existing.length > 0) {
      await prisma.$executeRawUnsafe(
        `UPDATE "CorporateContract" SET "isMonthlyFixed" = $1, "monthlyFee" = $2, "billingDay" = $3, "notes" = $4, "updatedAt" = $5 WHERE "customerId" = $6`,
        data.isMonthlyFixed,
        data.monthlyFee,
        data.billingDay,
        data.notes || null,
        now,
        customerId
      );
    } else {
      const id = `ctr_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      await prisma.$executeRawUnsafe(
        `INSERT INTO "CorporateContract" ("id", "customerId", "isMonthlyFixed", "monthlyFee", "billingDay", "notes", "updatedAt")
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        id,
        customerId,
        data.isMonthlyFixed,
        data.monthlyFee,
        data.billingDay,
        data.notes || null,
        now
      );
    }

    res.json({ success: true, message: 'Contrato mensal atualizado com sucesso!' });
  } catch (err) {
    next(err);
  }
});

// POST /api/billing/corporate/:customerId/monthly-pay - Quitar mensalidade fixa de um mês/ano
router.post('/corporate/:customerId/monthly-pay', authMiddleware, async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    await ensureBillingTables();
    const customerId = String(req.params.customerId);
    const data = z
      .object({
        year: z.coerce.number().int().min(2020).max(2100),
        month: z.coerce.number().int().min(1).max(12),
        amount: z.coerce.number().positive(),
        paymentMethod: z.enum(['PIX', 'CARTAO_CREDITO', 'CARTAO_DEBITO', 'DINHEIRO', 'FATURADO']).default('PIX'),
        notes: z.string().nullable().optional(),
      })
      .parse(req.body);

    const customer = await prisma.customer.findUnique({ where: { id: customerId } });
    if (!customer) {
      res.status(404).json({ error: 'Empresa não encontrada' });
      return;
    }

    const now = new Date();
    const existingInv = await prisma.$queryRawUnsafe<any[]>(
      `SELECT "id" FROM "CorporateMonthlyInvoice" WHERE "customerId" = $1 AND "year" = $2 AND "month" = $3`,
      customerId,
      data.year,
      data.month
    );

    if (existingInv.length > 0) {
      await prisma.$executeRawUnsafe(
        `UPDATE "CorporateMonthlyInvoice" SET "amount" = $1, "status" = 'PAGO', "paymentMethod" = $2, "paidAt" = $3, "notes" = $4, "updatedAt" = $5 WHERE "id" = $6`,
        data.amount,
        data.paymentMethod,
        now,
        data.notes || null,
        now,
        existingInv[0].id
      );
    } else {
      const id = `minv_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      await prisma.$executeRawUnsafe(
        `INSERT INTO "CorporateMonthlyInvoice" ("id", "customerId", "year", "month", "amount", "status", "paymentMethod", "paidAt", "notes", "createdAt", "updatedAt")
         VALUES ($1, $2, $3, $4, $5, 'PAGO', $6, $7, $8, $9, $10)`,
        id,
        customerId,
        data.year,
        data.month,
        data.amount,
        data.paymentMethod,
        now,
        data.notes || null,
        now,
        now
      );
    }

    const monthStr = String(data.month).padStart(2, '0');
    await prisma.expense.create({
      data: {
        description: `Mensalidade Fixa ${monthStr}/${data.year} - ${customer.name}`,
        category: 'RECEITA_AVULSA',
        amount: data.amount,
        dueDate: now,
        paymentDate: now,
        status: 'PAGO',
        paymentMethod: data.paymentMethod,
        recipientOrSupplier: customer.name,
        notes: data.notes || 'Recebimento de contrato mensal corporativo',
        createdById: req.user?.id || null,
      },
    });

    res.json({
      success: true,
      message: `Mensalidade ${monthStr}/${data.year} de ${customer.name} quitada com sucesso!`,
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/billing/corporate/:customerId/washes - Registrar carro lavado (data, modelo, placa)
router.post('/corporate/:customerId/washes', authMiddleware, async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    await ensureBillingTables();
    const customerId = String(req.params.customerId);
    const data = z
      .object({
        washDate: z.string().min(1, 'Data é obrigatória'),
        vehicleModel: z.string().trim().min(1, 'Modelo do carro é obrigatório'),
        vehiclePlate: z.string().trim().min(4, 'Placa do carro é obrigatória'),
        serviceDescription: z.string().trim().nullable().optional(),
        notes: z.string().trim().nullable().optional(),
      })
      .parse(req.body);

    const parsedDate = parseLocalDate(data.washDate);
    const id = `wash_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

    await prisma.$executeRawUnsafe(
      `INSERT INTO "CorporateWashLog" ("id", "customerId", "washDate", "vehicleModel", "vehiclePlate", "serviceDescription", "notes", "createdAt")
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      id,
      customerId,
      parsedDate,
      data.vehicleModel,
      data.vehiclePlate.toUpperCase(),
      data.serviceDescription || 'Lavagem',
      data.notes || null,
      new Date()
    );

    res.status(201).json({
      id,
      customerId,
      washDate: parsedDate,
      vehicleModel: data.vehicleModel,
      vehiclePlate: data.vehiclePlate.toUpperCase(),
      serviceDescription: data.serviceDescription || 'Lavagem',
      notes: data.notes || null,
    });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/billing/corporate/washes/:washId - Remover registro de carro lavado
router.delete('/corporate/washes/:washId', authMiddleware, async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    await ensureBillingTables();
    const washId = String(req.params.washId);
    await prisma.$executeRawUnsafe(`DELETE FROM "CorporateWashLog" WHERE "id" = $1`, washId);
    res.json({ success: true, message: 'Registro de lavagem removido.' });
  } catch (err) {
    next(err);
  }
});

// POST /api/billing/corporate/settle - Quitar (dar baixa) em uma ou várias O.S. faturadas de uma empresa
router.post('/corporate/settle', authMiddleware, async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const schema = z.object({
      orderIds: z.array(z.string().min(1)).min(1, 'Selecione ao menos uma ordem de serviço para quitar'),
      settlementMethod: z.enum(['PIX', 'CARTAO_CREDITO', 'CARTAO_DEBITO', 'DINHEIRO', 'FATURADO']).default('PIX'),
      notes: z.string().optional(),
    });

    const { orderIds, settlementMethod, notes } = schema.parse(req.body);

    const orders = await prisma.serviceOrder.findMany({
      where: {
        id: { in: orderIds },
        paymentStatus: { in: ['PENDENTE', 'PARCIAL'] },
      },
    });

    if (orders.length === 0) {
      res.status(400).json({ error: 'Nenhuma ordem pendente encontrada para quitação.' });
      return;
    }

    const now = new Date();

    await prisma.$transaction(async (tx) => {
      for (const order of orders) {
        await tx.payment.create({
          data: {
            serviceOrderId: order.id,
            amount: order.finalTotal,
            paymentMethod: settlementMethod,
            status: 'APROVADO',
            paidAt: now,
            transactionReference: `FATURA_BAIXA_${order.id}_${Date.now()}`,
          },
        });

        await tx.serviceOrder.update({
          where: { id: order.id },
          data: {
            paymentStatus: 'PAGO',
            notes: notes
              ? `${order.notes ? order.notes + ' | ' : ''}[Fatura Quitada via ${settlementMethod}: ${notes}]`
              : order.notes,
          },
        });
      }
    });

    const totalSettled = orders.reduce((sum, o) => sum + o.finalTotal, 0);

    await prisma.auditLog.create({
      data: {
        userId: req.user?.id,
        action: 'SETTLE_CORPORATE_ORDERS',
        resource: 'ServiceOrder',
        resourceId: orders.map((o) => o.orderNumber).join(','),
        detailsJson: JSON.stringify({
          orderIds,
          count: orders.length,
          totalSettled,
          settlementMethod,
          notes,
        }),
        ipAddress: req.ip || '127.0.0.1',
      },
    });

    res.json({
      success: true,
      settledCount: orders.length,
      totalSettled,
      message: `${orders.length} O.S. quitada(s) com sucesso (Total: R$ ${totalSettled.toFixed(2)})!`,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
