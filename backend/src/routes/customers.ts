import { Router, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../prisma';
import { authMiddleware, AuthenticatedRequest } from '../middlewares/auth';
import { generateUniqueCustomerCode } from '../utils/codeGenerator';
import { enrichWithVehicleTypes } from '../utils/vehicleTypes';

const router = Router();

const customerSchema = z.object({
  name: z.string().min(2, 'Nome é obrigatório'),
  phone: z.string().min(8, 'Telefone é obrigatório'),
  whatsapp: z.string().min(8, 'WhatsApp é obrigatório'),
  email: z.string().email().optional().or(z.literal('')),
  document: z.string().optional().or(z.literal('')),
  address: z.string().optional().or(z.literal('')),
  notes: z.string().optional().or(z.literal('')),
  privacyConsent: z.boolean().default(true),
  whatsappAuthorized: z.boolean().default(true),
  consentOrigin: z.string().default('BALCAO'),
});

// List customers with search and pagination
router.get('/', authMiddleware, async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.min(200, Math.max(1, parseInt(req.query.limit as string) || 50));
    const search = (req.query.search as string || '').trim();

    const where: any = {};
    if (search) {
      const cleanPlateSearch = search.replace(/[^A-Za-z0-9]/g, '');
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { phone: { contains: search, mode: 'insensitive' } },
        { whatsapp: { contains: search, mode: 'insensitive' } },
        { document: { contains: search, mode: 'insensitive' } },
        { code: { contains: search, mode: 'insensitive' } },
        {
          vehicles: {
            some: {
              deletedAt: null,
              OR: [
                { plate: { contains: cleanPlateSearch || search, mode: 'insensitive' } },
                { brand: { contains: search, mode: 'insensitive' } },
                { model: { contains: search, mode: 'insensitive' } },
              ],
            },
          },
        },
      ];
    }

    const [total, customers] = await Promise.all([
      prisma.customer.count({ where }),
      prisma.customer.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          vehicles: {
            where: { deletedAt: null },
          },
          loyaltyCycles: {
            where: { status: 'ACTIVE' },
            take: 1,
            orderBy: { createdAt: 'desc' },
          },
          loyaltyRewards: {
            where: { isRedeemed: false },
          },
          _count: {
            select: { serviceOrders: true },
          },
        },
      }),
    ]);

    res.json({
      data: await enrichWithVehicleTypes(customers),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (err) {
    next(err);
  }
});

// Get customer by ID with full details
router.get('/:id', authMiddleware, async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const id = req.params.id as string;
    const customer = await prisma.customer.findUnique({
      where: { id },
      include: {
        vehicles: {
          where: { deletedAt: null },
          orderBy: { createdAt: 'desc' },
        },
        loyaltyCycles: {
          orderBy: { createdAt: 'desc' },
          take: 20,
          include: {
            transactions: {
              orderBy: { createdAt: 'desc' },
              take: 50,
            },
          },
        },
        loyaltyRewards: {
          orderBy: { generatedAt: 'desc' },
          take: 50,
        },
        serviceOrders: {
          orderBy: { entryDate: 'desc' },
          take: 100,
          include: {
            vehicle: true,
            items: {
              include: { service: true },
            },
          },
        },
        consentRecords: {
          orderBy: { consentedAt: 'desc' },
          take: 20,
        },
      },
    });

    if (!customer) {
      res.status(404).json({ error: 'Cliente não encontrado' });
      return;
    }

    res.json(await enrichWithVehicleTypes(customer));
  } catch (err) {
    next(err);
  }
});

// Create Customer
router.post('/', authMiddleware, async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const data = customerSchema.parse(req.body);

    const code = await generateUniqueCustomerCode();

    const cleanPhone = data.phone.replace(/\D/g, '');
    const cleanWhatsapp = data.whatsapp.replace(/\D/g, '');

    const customer = await prisma.customer.create({
      data: {
        code,
        name: data.name.trim(),
        phone: data.phone,
        whatsapp: cleanWhatsapp.startsWith('55') ? cleanWhatsapp : `55${cleanWhatsapp}`,
        email: data.email?.trim() || null,
        document: data.document?.trim() || null,
        address: data.address?.trim() || null,
        notes: data.notes?.trim() || null,
        privacyConsent: data.privacyConsent,
        whatsappAuthorized: data.whatsappAuthorized,
        consentDate: data.privacyConsent ? new Date() : null,
        consentOrigin: data.consentOrigin,
        consentRecords: data.privacyConsent
          ? {
              create: {
                consentType: 'LGPD_WHATSAPP_TERMS',
                ipAddress: req.ip || '127.0.0.1',
                userAgent: req.headers['user-agent'] || 'Primo Jato App',
              },
            }
          : undefined,
      },
    });

    await prisma.auditLog.create({
      data: {
        userId: req.user?.id,
        action: 'CREATE',
        resource: 'Customer',
        resourceId: customer.id,
        detailsJson: JSON.stringify({ name: customer.name, code: customer.code }),
        ipAddress: req.ip || '127.0.0.1',
      },
    });

    res.status(201).json(customer);
  } catch (err) {
    next(err);
  }
});

// Update Customer
router.put('/:id', authMiddleware, async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const id = req.params.id as string;
    const data = customerSchema.partial().parse(req.body);

    const updateData: any = {
      ...data,
      updatedAt: new Date(),
    };

    if (data.name) updateData.name = data.name.trim();
    if (data.phone) updateData.phone = data.phone.trim();
    if (data.whatsapp) {
      const cleanWhatsapp = data.whatsapp.replace(/\D/g, '');
      updateData.whatsapp = cleanWhatsapp.startsWith('55') ? cleanWhatsapp : `55${cleanWhatsapp}`;
    }
    if (data.email !== undefined) updateData.email = data.email?.trim() || null;
    if (data.document !== undefined) updateData.document = data.document?.trim() || null;
    if (data.address !== undefined) updateData.address = data.address?.trim() || null;
    if (data.notes !== undefined) updateData.notes = data.notes?.trim() || null;

    const updated = await prisma.customer.update({
      where: { id },
      data: updateData,
    });

    await prisma.auditLog.create({
      data: {
        userId: req.user?.id,
        action: 'UPDATE',
        resource: 'Customer',
        resourceId: updated.id,
        detailsJson: JSON.stringify({ name: updated.name, code: updated.code }),
        ipAddress: req.ip || '127.0.0.1',
      },
    });

    res.json(updated);
  } catch (err) {
    next(err);
  }
});

// Delete Customer and all cascaded items
router.delete('/:id', authMiddleware, async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const id = req.params.id as string;

    const customer = await prisma.customer.findUnique({
      where: { id },
      select: { id: true, name: true, code: true },
    });

    if (!customer) {
      res.status(404).json({ error: 'Cliente não encontrado' });
      return;
    }

    // Execute deletion of customer and all associated items in a single transaction
    await prisma.$transaction(async (tx) => {
      // 1. Delete Appointments
      await tx.appointment.deleteMany({ where: { customerId: id } });

      // 2. Find service orders
      const orders = await tx.serviceOrder.findMany({
        where: { customerId: id },
        select: { id: true },
      });
      const orderIds = orders.map((o) => o.id);

      if (orderIds.length > 0) {
        // Delete child entities of service orders
        await tx.loyaltyTransaction.deleteMany({ where: { serviceOrderId: { in: orderIds } } });
        await tx.payment.deleteMany({ where: { serviceOrderId: { in: orderIds } } });
        await tx.serviceOrderStatusHistory.deleteMany({ where: { serviceOrderId: { in: orderIds } } });
        await tx.serviceOrderItem.deleteMany({ where: { serviceOrderId: { in: orderIds } } });
        await tx.fiscalDocument.deleteMany({ where: { orderId: { in: orderIds } } });
        await tx.printJob.deleteMany({ where: { serviceOrderId: { in: orderIds } } });
        await tx.whatsAppMessage.deleteMany({ where: { orderId: { in: orderIds } } });
        await tx.serviceOrder.deleteMany({ where: { customerId: id } });
      }

      // 3. Delete WhatsApp messages directly linked to customer
      await tx.whatsAppMessage.deleteMany({ where: { customerId: id } });

      // 4. Delete Loyalty cycles and rewards
      const cycles = await tx.loyaltyCycle.findMany({
        where: { customerId: id },
        select: { id: true },
      });
      const cycleIds = cycles.map((c) => c.id);
      if (cycleIds.length > 0) {
        await tx.loyaltyTransaction.deleteMany({ where: { cycleId: { in: cycleIds } } });
      }
      await tx.loyaltyCycle.deleteMany({ where: { customerId: id } });
      await tx.loyaltyReward.deleteMany({ where: { customerId: id } });

      // 5. Delete Consent records
      await tx.consentRecord.deleteMany({ where: { customerId: id } });

      // 6. Delete Vehicles
      await tx.vehicle.deleteMany({ where: { customerId: id } });

      // 7. Finally delete customer
      await tx.customer.delete({ where: { id } });
    });

    await prisma.auditLog.create({
      data: {
        userId: req.user?.id,
        action: 'DELETE',
        resource: 'Customer',
        resourceId: id,
        detailsJson: JSON.stringify({ name: customer.name, code: customer.code }),
        ipAddress: req.ip || '127.0.0.1',
      },
    });

    res.json({ message: `Cliente ${customer.name} (${customer.code}) e todos os itens vinculados foram excluídos com sucesso.` });
  } catch (err) {
    next(err);
  }
});

export default router;
