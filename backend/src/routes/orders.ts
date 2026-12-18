import { Router, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../prisma';
import { authMiddleware, requirePermission, AuthenticatedRequest } from '../middlewares/auth';
import { recordLoyaltyPoint } from './loyalty';
import { generateUniqueOrderNumber } from '../utils/codeGenerator';
import { enrichWithVehicleTypes } from '../utils/vehicleTypes';
import {
  createOrReplaceInstallmentPlan,
  ensureInstallmentsTable,
  getInstallmentsByOrderId,
} from './installments';

const router = Router();

const orderItemSchema = z.object({
  serviceId: z.string().optional(),
  customName: z.string().trim().min(2, 'Informe o nome do serviço personalizado').max(160).optional(),
  saveToCatalog: z.boolean().optional().default(false),
  quantity: z.number().int().min(1).default(1),
  originalPrice: z.number().nonnegative(),
  adjustedPrice: z.number().nonnegative(),
  discount: z.number().nonnegative().default(0),
  employeeId: z.string().optional(),
});

async function resolveOrderItemsWithCustomServices(
  items: z.infer<typeof orderItemSchema>[]
) {
  let customCategoryId: string | null = null;

  const getCustomCategoryId = async () => {
    if (customCategoryId) return customCategoryId;
    const catName = 'Serviços Personalizados & Adicionais';
    let cat = await prisma.serviceCategory.findFirst({
      where: { name: { equals: catName, mode: 'insensitive' } },
    });
    if (!cat) {
      cat = await prisma.serviceCategory.create({
        data: {
          name: catName,
          description: 'Serviços específicos, parciais e produtos adicionais lançados sob demanda',
          order: 99,
        },
      });
    }
    customCategoryId = cat.id;
    return cat.id;
  };

  const resolved = [];
  for (const item of items) {
    const isCustom = !item.serviceId || item.serviceId.startsWith('custom-');
    if (isCustom) {
      const name = (item.customName || '').trim();
      if (!name) {
        throw new Error('Informe a descrição do serviço personalizado.');
      }
      const catId = await getCustomCategoryId();

      let srv = await prisma.service.findFirst({
        where: {
          name: { equals: name, mode: 'insensitive' },
          active: item.saveToCatalog ? true : false,
        },
      });

      if (!srv) {
        srv = await prisma.service.create({
          data: {
            name,
            description: 'Serviço personalizado / adicional',
            categoryId: catId,
            defaultPrice: item.adjustedPrice > 0 ? item.adjustedPrice : 1,
            estimatedDurationMinutes: 30,
            loyaltyEligible: true,
            canBeReward: false,
            maxDiscountPercent: 100,
            active: Boolean(item.saveToCatalog),
          },
        });
      }

      resolved.push({
        serviceId: srv.id,
        quantity: item.quantity,
        // Preço original igual ao ajustado para não exigir justificativa de desconto/alteração
        originalPrice: item.adjustedPrice,
        adjustedPrice: item.adjustedPrice,
        discount: item.discount || 0,
        employeeId: item.employeeId,
      });
    } else {
      resolved.push({
        serviceId: item.serviceId!,
        quantity: item.quantity,
        originalPrice: item.originalPrice,
        adjustedPrice: item.adjustedPrice,
        discount: item.discount || 0,
        employeeId: item.employeeId,
      });
    }
  }
  return resolved;
}

const installmentPlanInputSchema = z
  .object({
    installmentsCount: z.number().int().min(1).max(24).default(1),
    intervalDays: z.number().int().min(1).max(90).optional().default(30),
    firstDueDate: z.string().optional(),
    firstPaidNow: z.boolean().optional().default(false),
    firstPaidMethod: z.string().optional().default('PIX'),
  })
  .optional();

const createOrderSchema = z.object({
  customerId: z.string().min(1, 'Cliente é obrigatório'),
  vehicleId: z.string().min(1, 'Veículo é obrigatório'),
  items: z.array(orderItemSchema).min(1, 'Selecione ao menos um serviço'),
  boxNumber: z.number().int().min(1).max(12).optional(),
  employeeId: z.string().optional(),
  discountAmount: z.number().nonnegative().default(0),
  discountJustification: z.string().optional(),
  paymentMethod: z
    .enum(['PIX', 'CARTAO_CREDITO', 'CARTAO_DEBITO', 'DINHEIRO', 'FATURADO', 'CREDIARIO'])
    .optional(),
  paymentStatus: z.enum(['PENDENTE', 'PAGO', 'PARCIAL', 'CANCELADO']).default('PENDENTE'),
  installmentPlan: installmentPlanInputSchema,
  entryDate: z.string().optional(),
  notes: z.string().optional(),
  photos: z.string().optional(),
});

function parseOrderEntryDate(dateStr?: string | null): Date | undefined {
  if (!dateStr || !dateStr.trim()) return undefined;
  const trimmed = dateStr.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const [y, m, d] = trimmed.split('-').map(Number);
    return new Date(y, m - 1, d, 12, 0, 0, 0);
  }
  const parsed = new Date(trimmed);
  return isNaN(parsed.getTime()) ? undefined : parsed;
}

// List orders with filters
router.get('/', authMiddleware, requirePermission('DASHBOARD_VIEW'), async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const status = req.query.status as string;
    const paymentStatus = req.query.paymentStatus as string;
    const boxNumber = req.query.boxNumber ? parseInt(req.query.boxNumber as string) : undefined;
    const search = (req.query.search as string || '').trim();
    const startDate = req.query.startDate as string;
    const endDate = req.query.endDate as string;
    const limit = Math.min(500, Math.max(1, Number(req.query.limit) || 100));

    const where: any = {};
    if (status) where.status = status;
    if (paymentStatus === 'PENDENTE_ALL') {
      where.paymentStatus = { in: ['PENDENTE', 'PARCIAL'] };
      if (!status) where.status = { not: 'CANCELADO' };
    } else if (paymentStatus) {
      where.paymentStatus = paymentStatus;
    }
    if (boxNumber) where.boxNumber = boxNumber;
    if (startDate && endDate) {
      where.entryDate = {
        gte: new Date(startDate),
        lte: new Date(endDate),
      };
    }
    if (search) {
      const cleanPlateSearch = search.replace(/[^A-Za-z0-9]/g, '');
      where.OR = [
        { orderNumber: { contains: search, mode: 'insensitive' } },
        { customer: { name: { contains: search, mode: 'insensitive' } } },
        { customer: { phone: { contains: search, mode: 'insensitive' } } },
        { vehicle: { plate: { contains: cleanPlateSearch || search, mode: 'insensitive' } } },
        { vehicle: { brand: { contains: search, mode: 'insensitive' } } },
        { vehicle: { model: { contains: search, mode: 'insensitive' } } },
      ];
    }

    const orders = await prisma.serviceOrder.findMany({
      where,
      orderBy: [{ entryDate: 'desc' }, { createdAt: 'desc' }],
      take: limit,
      include: {
        customer: { select: { id: true, code: true, name: true, phone: true, whatsapp: true } },
        vehicle: { select: { id: true, code: true, plate: true, brand: true, model: true, color: true } },
        employee: {
          select: { id: true, name: true, role: true, avatarUrl: true },
        },
        items: {
          include: { service: { select: { id: true, name: true, estimatedDurationMinutes: true } } },
        },
      },
    });

    res.json(await enrichWithVehicleTypes(orders));
  } catch (err) {
    next(err);
  }
});

// Get order by ID
router.get('/:id', authMiddleware, requirePermission('DASHBOARD_VIEW'), async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const id = req.params.id as string;
    const order = await prisma.serviceOrder.findUnique({
      where: { id },
      include: {
        customer: true,
        vehicle: true,
        employee: true,
        items: {
          include: { service: true },
        },
        statusHistory: {
          orderBy: { timestamp: 'desc' },
          include: {
            changedBy: { select: { id: true, name: true } },
          },
        },
        payments: true,
        whatsappLogs: true,
        printJobs: true,
        fiscalDocs: true,
      },
    });

    if (!order) {
      res.status(404).json({ error: 'Ordem de serviço não encontrada' });
      return;
    }

    const installments = await getInstallmentsByOrderId(order.id);
    res.json(await enrichWithVehicleTypes({ ...order, installments }));
  } catch (err) {
    next(err);
  }
});

// Create new Service Order
router.post('/', authMiddleware, requirePermission('ORDERS_CREATE'), async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const data = createOrderSchema.parse(req.body);
    const resolvedItems = await resolveOrderItemsWithCustomServices(data.items);

    // Verifica se o cliente possui Contrato de Valor Único Mensal (Mensalista Fixo)
    let isMonthlyFixedCustomer = false;
    try {
      const contractRows = await prisma.$queryRawUnsafe<any[]>(
        `SELECT "isMonthlyFixed", "monthlyFee" FROM "CorporateContract" WHERE "customerId" = $1 LIMIT 1`,
        data.customerId
      );
      if (contractRows.length > 0 && contractRows[0].isMonthlyFixed && Number(contractRows[0].monthlyFee) > 0) {
        isMonthlyFixedCustomer = true;
      }
    } catch {
      // Tabela CorporateContract pode ainda não existir
    }

    const originalPrice = resolvedItems.reduce((acc, item) => acc + item.originalPrice * item.quantity, 0);
    const adjustedSubtotal = isMonthlyFixedCustomer
      ? 0
      : resolvedItems.reduce((acc, item) => acc + item.adjustedPrice * item.quantity, 0);
    const finalTotal = isMonthlyFixedCustomer ? 0 : Math.max(0, adjustedSubtotal - data.discountAmount);

    const hasPriceOverride =
      !isMonthlyFixedCustomer &&
      (resolvedItems.some((i) => i.adjustedPrice !== i.originalPrice) || data.discountAmount > 0);
    if (hasPriceOverride) {
      if (!['ADMIN', 'GERENTE'].includes(req.user?.role || '')) {
        res.status(403).json({
          error: 'Apenas Administradores e Gerentes podem aplicar alterações de valor ou descontos.',
        });
        return;
      }
      if (!data.discountJustification || data.discountJustification.trim().length < 3) {
        res.status(400).json({
          error: 'É obrigatório informar uma justificativa para a alteração de preço ou desconto.',
        });
        return;
      }
    }

    const orderNumber = await generateUniqueOrderNumber();
    const parsedEntryDate = parseOrderEntryDate(data.entryDate);

    const order = await prisma.serviceOrder.create({
      data: {
        orderNumber,
        customerId: data.customerId,
        vehicleId: data.vehicleId,
        originalPrice,
        adjustedPrice: adjustedSubtotal,
        discountAmount: isMonthlyFixedCustomer ? 0 : data.discountAmount,
        discountJustification: isMonthlyFixedCustomer
          ? 'Incluso no Contrato de Mensalidade Fixa'
          : data.discountJustification || null,
        finalTotal,
        paymentMethod: isMonthlyFixedCustomer ? 'FATURADO' : data.paymentMethod || null,
        paymentStatus: isMonthlyFixedCustomer ? 'PAGO' : data.paymentStatus,
        ...(parsedEntryDate ? { entryDate: parsedEntryDate } : {}),
        employeeId: data.employeeId || null,
        boxNumber: data.boxNumber || 1,
        status: 'AGUARDANDO',
        notes: isMonthlyFixedCustomer
          ? `${data.notes ? data.notes + ' • ' : ''}[Incluso na Mensalidade Fixa]`
          : data.notes || null,
        photos: data.photos || null,
        items: {
          create: resolvedItems.map((item) => ({
            serviceId: item.serviceId,
            originalPrice: item.originalPrice,
            adjustedPrice: isMonthlyFixedCustomer ? 0 : item.adjustedPrice,
            discount: isMonthlyFixedCustomer ? 0 : item.discount,
            quantity: item.quantity,
            employeeId: item.employeeId || data.employeeId || null,
          })),
        },
        statusHistory: {
          create: {
            previousStatus: null,
            newStatus: 'AGUARDANDO',
            changedById: req.user?.id,
            notes: 'Abertura da ordem de serviço',
          },
        },
      },
      include: {
        customer: true,
        vehicle: true,
        items: { include: { service: true } },
      },
    });

    // Se for cliente Mensalista Fixo, também registra automaticamente na lista de Carros Lavados
    if (isMonthlyFixedCustomer && order.vehicle) {
      try {
        const washId = `wash_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
        const svcDesc = order.items.map((i) => i.service.name).join(', ') || 'Lavagem';
        await prisma.$executeRawUnsafe(
          `INSERT INTO "CorporateWashLog" ("id", "customerId", "washDate", "vehicleModel", "vehiclePlate", "serviceDescription", "notes", "createdAt")
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
          washId,
          order.customerId,
          order.entryDate || new Date(),
          `${order.vehicle.brand} ${order.vehicle.model}`.trim(),
          order.vehicle.plate.toUpperCase(),
          svcDesc,
          `O.S. #${order.orderNumber} (Incluso na Mensalidade Fixa)`,
          new Date()
        );
      } catch {
        // Ignora caso CorporateWashLog ainda não exista
      }
    }

    let installmentsCreated: any[] = [];
    if (data.paymentMethod === 'CREDIARIO' && data.installmentPlan) {
      installmentsCreated = await createOrReplaceInstallmentPlan({
        sourceType: 'SERVICE_ORDER',
        orderId: order.id,
        customerName: order.customer.name,
        customerPhone: order.customer.phone,
        vehiclePlate: order.vehicle.plate,
        vehicleModel: `${order.vehicle.brand} ${order.vehicle.model}`.trim(),
        description: `O.S. #${order.orderNumber} — ${order.items
          .map((i) => i.service.name)
          .join(', ')}`,
        totalAmount: order.finalTotal,
        installmentsCount: data.installmentPlan.installmentsCount,
        intervalDays: data.installmentPlan.intervalDays,
        firstDueDate: data.installmentPlan.firstDueDate || data.entryDate,
        firstPaidNow: data.installmentPlan.firstPaidNow,
        firstPaidMethod: data.installmentPlan.firstPaidMethod,
        notes: data.notes,
      });
    }

    await prisma.auditLog.create({
      data: {
        userId: req.user?.id,
        action: hasPriceOverride ? 'PRICE_OVERRIDE_AND_CREATE_OS' : 'CREATE_OS',
        resource: 'ServiceOrder',
        resourceId: order.id,
        detailsJson: JSON.stringify({
          orderNumber,
          originalPrice,
          finalTotal,
          discountAmount: data.discountAmount,
          justification: data.discountJustification,
          installmentsCount: installmentsCreated.length || undefined,
        }),
        ipAddress: req.ip || '127.0.0.1',
      },
    });

    const refreshed =
      installmentsCreated.length > 0
        ? await prisma.serviceOrder.findUnique({
            where: { id: order.id },
            include: {
              customer: true,
              vehicle: true,
              items: { include: { service: true } },
            },
          })
        : order;

    res.status(201).json(
      await enrichWithVehicleTypes({ ...(refreshed || order), installments: installmentsCreated })
    );
  } catch (err) {
    next(err);
  }
});

// Update order status
router.patch('/:id/status', authMiddleware, requirePermission('KANBAN_MANAGE'), async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const id = req.params.id as string;
    const { status, notes, boxNumber } = req.body;
    if (!status) {
      res.status(400).json({ error: 'Status é obrigatório' });
      return;
    }

    const current = await prisma.serviceOrder.findUnique({
      where: { id },
      include: {
        customer: true,
        vehicle: true,
        items: { include: { service: true } },
      },
    });

    if (!current) {
      res.status(404).json({ error: 'Ordem de serviço não encontrada' });
      return;
    }

    const previousStatus = current.status;
    if (status === previousStatus && (boxNumber === undefined || boxNumber === current.boxNumber)) {
      res.json(current);
      return;
    }
    const isFinishing = status === 'PRONTO' || status === 'ENTREGUE';

    const updated = await prisma.serviceOrder.update({
      where: { id },
      data: {
        status,
        boxNumber: boxNumber !== undefined ? boxNumber : current.boxNumber,
        finishDate: isFinishing && !current.finishDate ? new Date() : current.finishDate,
        statusHistory: {
          create: {
            previousStatus,
            newStatus: status,
            changedById: req.user?.id,
            notes: notes || `Mudança de status para ${status}`,
          },
        },
      },
      include: {
        customer: true,
        vehicle: true,
        items: { include: { service: true } },
      },
    });

    if (status === 'PRONTO' && current.customer) {
      const servicosText = updated.items.map((i) => i.service.name).join(', ');
      const valorFormatado = updated.finalTotal.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      const messageText = `Olá, ${updated.customer.name}! Informamos que o seu veículo ${updated.vehicle.brand} ${updated.vehicle.model}, placa ${updated.vehicle.plate}, está pronto para retirada na Primo Jato – Estética Automotiva. Os serviços realizados foram: ${servicosText}. Valor total: R$ ${valorFormatado}. Obrigado pela preferência!`;

      await prisma.whatsAppMessage.create({
        data: {
          orderId: updated.id,
          customerId: updated.customerId,
          phone: updated.customer.whatsapp || updated.customer.phone,
          messageText,
          status: 'SIMULATED',
        },
      });
    }

    if (status === 'ENTREGUE' && previousStatus !== 'ENTREGUE') {
      const isEligible = updated.items.some((i) => i.service.loyaltyEligible);
      if (isEligible) {
        await recordLoyaltyPoint(updated.customerId, updated.vehicleId, updated.id);
      }
    }

    await prisma.auditLog.create({
      data: {
        userId: req.user?.id,
        action: 'STATUS_CHANGE',
        resource: 'ServiceOrder',
        resourceId: updated.id,
        detailsJson: JSON.stringify({ previousStatus, newStatus: status, notes }),
      },
    });

    res.json(updated);
  } catch (err) {
    next(err);
  }
});

// Register Payment
router.post('/:id/payment', authMiddleware, requirePermission('ORDERS_CREATE'), async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const id = req.params.id as string;
    const paymentData = z.object({
      amount: z.coerce.number().positive(),
      paymentMethod: z.enum(['PIX', 'CARTAO_CREDITO', 'CARTAO_DEBITO', 'DINHEIRO', 'FATURADO', 'CREDIARIO']),
      transactionReference: z.string().min(6).max(100).optional(),
    }).parse(req.body);
    const idempotencyKey = String(req.headers['idempotency-key'] || paymentData.transactionReference || '').trim();
    if (!idempotencyKey) {
      res.status(400).json({ error: 'Informe o cabeçalho Idempotency-Key para evitar pagamento duplicado.' });
      return;
    }

    const order = await prisma.serviceOrder.findUnique({
      where: { id },
    });

    if (!order) {
      res.status(404).json({ error: 'Ordem de serviço não encontrada' });
      return;
    }

    const payment = await prisma.$transaction(async (tx) => {
      const existing = await tx.payment.findUnique({ where: { transactionReference: idempotencyKey } });
      if (existing) return existing;
      const created = await tx.payment.create({
        data: { serviceOrderId: order.id, amount: paymentData.amount, paymentMethod: paymentData.paymentMethod, status: 'APROVADO', transactionReference: idempotencyKey },
      });
      const aggregate = await tx.payment.aggregate({ where: { serviceOrderId: order.id, status: 'APROVADO' }, _sum: { amount: true } });
      await tx.serviceOrder.update({
        where: { id: order.id },
        data: { paymentStatus: (aggregate._sum.amount ?? 0) >= order.finalTotal ? 'PAGO' : 'PARCIAL', paymentMethod: paymentData.paymentMethod },
      });
      return created;
    });

    res.status(201).json(payment);
  } catch (err) {
    next(err);
  }
});

router.patch('/:id/payment-status', authMiddleware, requirePermission('ORDERS_CREATE'), async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const id = req.params.id as string;
    const { paymentStatus, paymentMethod } = z.object({
      paymentStatus: z.enum(['PENDENTE', 'PAGO', 'PARCIAL', 'CANCELADO']),
      paymentMethod: z.string().optional(),
    }).parse(req.body);

    const order = await prisma.serviceOrder.update({
      where: { id },
      data: {
        paymentStatus,
        ...(paymentMethod ? { paymentMethod } : {}),
      },
      include: {
        customer: true,
        vehicle: true,
        items: { include: { service: true } },
      },
    });

    // Se quitou a O.S. inteira, quita também eventuais parcelas abertas do crediário
    if (paymentStatus === 'PAGO') {
      await ensureInstallmentsTable();
      await prisma.$executeRawUnsafe(
        `UPDATE "HouseCreditInstallment"
         SET "status" = 'PAGO',
             "paidAt" = COALESCE("paidAt", NOW()),
             "paidMethod" = COALESCE("paidMethod", $1),
             "updatedAt" = NOW()
         WHERE "orderId" = $2 AND "status" <> 'PAGO'`,
        paymentMethod || 'PIX',
        id
      );
    }

    await prisma.auditLog.create({
      data: {
        userId: req.user?.id,
        action: 'UPDATE_PAYMENT_STATUS',
        resource: 'ServiceOrder',
        resourceId: id,
        detailsJson: JSON.stringify({ paymentStatus, paymentMethod }),
      },
    });

    res.json(order);
  } catch (err) {
    next(err);
  }
});

// Update order details (Full Edit)
router.put('/:id', authMiddleware, requirePermission('ORDERS_CREATE'), async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const id = String(req.params.id);
    const updateSchema = z.object({
      customerId: z.string().optional(),
      vehicleId: z.string().optional(),
      status: z.enum(['AGUARDANDO', 'EM_AVALIACAO', 'EM_LAVAGEM', 'EM_DETALHAMENTO', 'PRONTO', 'ENTREGUE', 'CANCELADO']).optional(),
      paymentStatus: z.enum(['PENDENTE', 'PAGO', 'PARCIAL', 'CANCELADO']).optional(),
      paymentMethod: z.preprocess(
        (val) => (!val || val === '' ? null : val),
        z.enum(['PIX', 'CARTAO_CREDITO', 'CARTAO_DEBITO', 'DINHEIRO', 'FATURADO', 'CREDIARIO']).nullable().optional()
      ),
      installmentPlan: installmentPlanInputSchema,
      boxNumber: z.coerce.number().int().min(1).max(12).optional(),
      discountAmount: z.coerce.number().nonnegative().optional(),
      discountJustification: z.preprocess(
        (val) => (!val || val === '' ? null : val),
        z.string().nullable().optional()
      ),
      employeeId: z.string().nullable().optional(),
      entryDate: z.string().optional(),
      notes: z.preprocess(
        (val) => (!val || val === '' ? null : val),
        z.string().nullable().optional()
      ),
      items: z.array(orderItemSchema).optional(),
    });

    const data = updateSchema.parse(req.body);

    const existingOrder = await prisma.serviceOrder.findUnique({
      where: { id },
      include: {
        customer: true,
        vehicle: true,
        items: { include: { service: true } },
      },
    });

    if (!existingOrder) {
      res.status(404).json({ error: 'Ordem de serviço não encontrada' });
      return;
    }

    const previousStatus = existingOrder.status;
    const resolvedUpdateItems =
      data.items && data.items.length > 0
        ? await resolveOrderItemsWithCustomServices(data.items)
        : null;

    const updated = await prisma.$transaction(async (tx) => {
      let originalPrice = existingOrder.originalPrice;
      let adjustedPrice = existingOrder.adjustedPrice;
      const discountAmount = data.discountAmount !== undefined ? data.discountAmount : existingOrder.discountAmount;

      if (resolvedUpdateItems && resolvedUpdateItems.length > 0) {
        originalPrice = resolvedUpdateItems.reduce((acc, item) => acc + item.originalPrice * item.quantity, 0);
        adjustedPrice = resolvedUpdateItems.reduce((acc, item) => acc + item.adjustedPrice * item.quantity, 0);

        await tx.serviceOrderItem.deleteMany({ where: { serviceOrderId: id } });
        await tx.serviceOrderItem.createMany({
          data: resolvedUpdateItems.map((item) => ({
            serviceOrderId: id,
            serviceId: item.serviceId,
            originalPrice: item.originalPrice,
            adjustedPrice: item.adjustedPrice,
            discount: item.discount,
            quantity: item.quantity,
            employeeId: item.employeeId || data.employeeId || null,
          })),
        });
      }

      const finalTotal = Math.max(0, adjustedPrice - discountAmount);
      const isFinishing = (data.status === 'PRONTO' || data.status === 'ENTREGUE') && !existingOrder.finishDate;
      const parsedEntryDate = parseOrderEntryDate(data.entryDate);

      const orderUpdated = await tx.serviceOrder.update({
        where: { id },
        data: {
          ...(data.customerId ? { customerId: data.customerId } : {}),
          ...(data.vehicleId ? { vehicleId: data.vehicleId } : {}),
          ...(data.status ? { status: data.status } : {}),
          ...(data.paymentStatus ? { paymentStatus: data.paymentStatus } : {}),
          ...(data.paymentMethod !== undefined ? { paymentMethod: data.paymentMethod } : {}),
          ...(data.boxNumber !== undefined ? { boxNumber: data.boxNumber } : {}),
          ...(data.employeeId !== undefined ? { employeeId: data.employeeId } : {}),
          ...(parsedEntryDate ? { entryDate: parsedEntryDate } : {}),
          ...(data.notes !== undefined ? { notes: data.notes } : {}),
          originalPrice,
          adjustedPrice,
          discountAmount,
          discountJustification: data.discountJustification !== undefined ? data.discountJustification : existingOrder.discountJustification,
          finalTotal,
          finishDate: isFinishing ? new Date() : existingOrder.finishDate,
        },
        include: {
          customer: true,
          vehicle: true,
          employee: true,
          items: { include: { service: true } },
        },
      });

      if (data.status && data.status !== previousStatus) {
        await tx.serviceOrderStatusHistory.create({
          data: {
            serviceOrderId: id,
            previousStatus,
            newStatus: data.status,
            changedById: req.user?.id,
            notes: data.notes || `Alteração via edição da O.S. para ${data.status}`,
          },
        });
      }

      // Sincroniza pagamento caso marcado como PAGO
      if (data.paymentStatus === 'PAGO' && existingOrder.paymentStatus !== 'PAGO') {
        await tx.payment.create({
          data: {
            serviceOrderId: id,
            amount: finalTotal,
            paymentMethod: data.paymentMethod || existingOrder.paymentMethod || 'DINHEIRO',
            status: 'APROVADO',
            transactionReference: `EDIT_PAYMENT_${Date.now()}`,
          },
        });
      }

      return orderUpdated;
    });

    if (data.status === 'PRONTO' && previousStatus !== 'PRONTO' && updated.customer) {
      const servicosText = updated.items.map((i) => i.service.name).join(', ');
      const valorFormatado = updated.finalTotal.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      const messageText = `Olá, ${updated.customer.name}! Informamos que o seu veículo ${updated.vehicle.brand} ${updated.vehicle.model}, placa ${updated.vehicle.plate}, está pronto para retirada na Primo Jato – Estética Automotiva. Os serviços realizados foram: ${servicosText}. Valor total: R$ ${valorFormatado}. Obrigado pela preferência!`;

      await prisma.whatsAppMessage.create({
        data: {
          orderId: updated.id,
          customerId: updated.customerId,
          phone: updated.customer.whatsapp || updated.customer.phone,
          messageText,
          status: 'SIMULATED',
        },
      });
    }

    if (data.status === 'ENTREGUE' && previousStatus !== 'ENTREGUE') {
      const isEligible = updated.items.some((i) => i.service.loyaltyEligible);
      if (isEligible) {
        await recordLoyaltyPoint(updated.customerId, updated.vehicleId, updated.id);
      }
    }

    await prisma.auditLog.create({
      data: {
        userId: req.user?.id,
        action: 'UPDATE_OS',
        resource: 'ServiceOrder',
        resourceId: id,
        detailsJson: JSON.stringify({
          orderNumber: updated.orderNumber,
          updatedFields: Object.keys(data),
          previousStatus,
          newStatus: data.status,
          finalTotal: updated.finalTotal,
        }),
        ipAddress: req.ip || '127.0.0.1',
      },
    });

    if (data.paymentMethod === 'CREDIARIO' && data.installmentPlan) {
      await createOrReplaceInstallmentPlan({
        sourceType: 'SERVICE_ORDER',
        orderId: updated.id,
        customerName: updated.customer.name,
        customerPhone: updated.customer.phone,
        vehiclePlate: updated.vehicle.plate,
        vehicleModel: `${updated.vehicle.brand} ${updated.vehicle.model}`.trim(),
        description: `O.S. #${updated.orderNumber} — ${updated.items
          .map((i) => i.service.name)
          .join(', ')}`,
        totalAmount: updated.finalTotal,
        installmentsCount: data.installmentPlan.installmentsCount,
        intervalDays: data.installmentPlan.intervalDays,
        firstDueDate: data.installmentPlan.firstDueDate || data.entryDate,
        firstPaidNow: data.installmentPlan.firstPaidNow,
        firstPaidMethod: data.installmentPlan.firstPaidMethod,
        notes: updated.notes || undefined,
      });
    }

    res.json(updated);
  } catch (err) {
    next(err);
  }
});

// Delete order permanently from PostgreSQL database and all system modules
router.delete('/:id', authMiddleware, requirePermission('ORDERS_CREATE'), async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const id = String(req.params.id);

    const order = await prisma.serviceOrder.findUnique({
      where: { id },
      include: {
        customer: true,
        vehicle: true,
        items: true,
      },
    });

    if (!order) {
      res.status(404).json({ error: 'Ordem de serviço não encontrada' });
      return;
    }

    await prisma.$transaction(async (tx) => {
      // 1. Reverter pontos de fidelidade gerados por esta O.S., se houver
      const loyaltyTxs = await tx.loyaltyTransaction.findMany({
        where: { serviceOrderId: id },
      });
      for (const ltx of loyaltyTxs) {
        if (ltx.type === 'ACCUMULATE') {
          const cycle = await tx.loyaltyCycle.findUnique({ where: { id: ltx.cycleId } });
          if (cycle) {
            await tx.loyaltyCycle.update({
              where: { id: cycle.id },
              data: {
                currentCount: Math.max(0, cycle.currentCount - ltx.pointsAdded),
                status: cycle.status === 'COMPLETED' ? 'ACTIVE' : cycle.status,
              },
            });
          }
        }
      }

      // 2. Excluir transações de fidelidade vinculadas a esta O.S.
      await tx.loyaltyTransaction.deleteMany({
        where: { serviceOrderId: id },
      });

      // 3. Desvincular recompensas de fidelidade que apontavam para esta O.S.
      await tx.loyaltyReward.updateMany({
        where: { orderId: id },
        data: { orderId: null },
      });

      // 4. Excluir mensagens de WhatsApp associadas
      await tx.whatsAppMessage.deleteMany({
        where: { orderId: id },
      });

      // 5. Excluir da fila de espera se houver
      await tx.queueEntry.deleteMany({
        where: { orderId: id },
      });

      // 6. Excluir documentos fiscais vinculados
      await tx.fiscalDocument.deleteMany({
        where: { orderId: id },
      });

      // 7. Excluir trabalhos de impressão térmicos vinculados
      await tx.printJob.deleteMany({
        where: { serviceOrderId: id },
      });

      // 8. Excluir registros de pagamentos
      await tx.payment.deleteMany({
        where: { serviceOrderId: id },
      });

      // 9. Excluir itens de serviço
      await tx.serviceOrderItem.deleteMany({
        where: { serviceOrderId: id },
      });

      // 10. Excluir histórico de status
      await tx.serviceOrderStatusHistory.deleteMany({
        where: { serviceOrderId: id },
      });

      // 11. Excluir parcelas de crediário vinculadas e a ordem de serviço
      await ensureInstallmentsTable();
      await tx.$executeRawUnsafe(
        `DELETE FROM "HouseCreditInstallment" WHERE "orderId" = $1`,
        id
      );
      await tx.serviceOrder.delete({
        where: { id },
      });
    });

    // Registrar no Log de Auditoria
    await prisma.auditLog.create({
      data: {
        userId: req.user?.id,
        action: 'DELETE_OS',
        resource: 'ServiceOrder',
        resourceId: id,
        detailsJson: JSON.stringify({
          orderNumber: order.orderNumber,
          customerName: order.customer?.name,
          plate: order.vehicle?.plate,
          finalTotal: order.finalTotal,
          deletedBy: req.user?.name || req.user?.email,
        }),
        ipAddress: req.ip || '127.0.0.1',
      },
    });

    res.json({
      success: true,
      message: `Ordem de serviço ${order.orderNumber} excluída com sucesso de todo o sistema e do banco de dados.`,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
