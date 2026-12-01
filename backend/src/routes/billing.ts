import { Router, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../prisma';
import { authMiddleware, AuthenticatedRequest } from '../middlewares/auth';
import { generateUniqueCustomerCode } from '../utils/codeGenerator';

const router = Router();

function isCorporateCustomer(customer: {
  document?: string | null;
  notes?: string | null;
  serviceOrders?: { paymentMethod?: string | null }[];
}): boolean {
  const cleanDoc = (customer.document || '').replace(/\D/g, '');
  const hasCnpj = cleanDoc.length === 14;
  const hasCorporateTag = (customer.notes || '').includes('[EMPRESA_FATURAR]');
  const hasFaturadoOrders = (customer.serviceOrders || []).some(
    (o) => o.paymentMethod === 'FATURADO'
  );
  return hasCnpj || hasCorporateTag || hasFaturadoOrders;
}

// GET /api/billing/corporate - Lista empresas / clientes a faturar com resumo de O.S. e totais
router.get('/corporate', authMiddleware, async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const search = String(req.query.search || '').trim().toLowerCase();
    const statusFilter = String(req.query.status || 'ALL').toUpperCase(); // ALL, PENDENTE, PAGO
    const startDate = req.query.startDate as string | undefined;
    const endDate = req.query.endDate as string | undefined;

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

    const customers = await prisma.customer.findMany({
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
    });

    const corporateList = customers
      .filter((c) => isCorporateCustomer(c))
      .map((c) => {
        const orders = c.serviceOrders || [];
        const pendingOrders = orders.filter(
          (o) => o.paymentStatus === 'PENDENTE' || o.paymentStatus === 'PARCIAL'
        );
        const paidOrders = orders.filter((o) => o.paymentStatus === 'PAGO');

        const totalPending = pendingOrders.reduce((sum, o) => sum + o.finalTotal, 0);
        const totalPaid = paidOrders.reduce((sum, o) => sum + o.finalTotal, 0);
        const totalBilled = totalPending + totalPaid;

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
          pendingCount: pendingOrders.length,
          paidCount: paidOrders.length,
          ordersCount: orders.length,
          orders,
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
          if (!matchesName && !matchesDoc && !matchesCode && !matchesPlate) {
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
    const schema = z.object({
      name: z.string().trim().min(2, 'Razão social ou nome da empresa é obrigatório'),
      document: z.string().trim().optional().or(z.literal('')),
      phone: z.string().trim().min(8, 'Telefone é obrigatório'),
      whatsapp: z.string().trim().optional().or(z.literal('')),
      email: z.string().trim().email('E-mail inválido').optional().or(z.literal('')),
      address: z.string().trim().optional().or(z.literal('')),
      notes: z.string().trim().optional().or(z.literal('')),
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

    await prisma.auditLog.create({
      data: {
        userId: req.user?.id,
        action: 'CREATE_CORPORATE_CUSTOMER',
        resource: 'Customer',
        resourceId: company.id,
        detailsJson: JSON.stringify({ name: company.name, code: company.code, document: company.document }),
        ipAddress: req.ip || '127.0.0.1',
      },
    });

    res.status(201).json(company);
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
