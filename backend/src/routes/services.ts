import { Router, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../prisma';
import { authMiddleware, requirePermission, AuthenticatedRequest } from '../middlewares/auth';

const router = Router();

const serviceSchema = z.object({
  name: z.string().min(2, 'Nome do serviço é obrigatório'),
  description: z.string().optional(),
  categoryId: z.string().min(1, 'Categoria é obrigatória'),
  defaultPrice: z.number().positive('Preço deve ser maior que zero'),
  estimatedDurationMinutes: z.number().int().positive().default(60),
  loyaltyEligible: z.boolean().default(true),
  canBeReward: z.boolean().default(false),
  maxDiscountPercent: z.number().min(0).max(100).default(15.0),
  active: z.boolean().default(true),
});

const categorySchema = z.object({
  name: z.string().trim().min(2, 'Nome da categoria é obrigatório').max(80),
  description: z.string().trim().max(300).optional().or(z.literal('')),
  order: z.number().int().min(0).max(999).optional(),
});

// List services with category
router.get('/', async (req, res, next) => {
  try {
    const services = await prisma.service.findMany({
      where: { active: true },
      include: {
        category: true,
      },
      orderBy: [
        { category: { order: 'asc' } },
        { name: 'asc' },
      ],
    });

    res.json(services);
  } catch (err) {
    next(err);
  }
});

// List categories
router.get('/categories', async (req, res, next) => {
  try {
    const categories = await prisma.serviceCategory.findMany({
      orderBy: { order: 'asc' },
      include: {
        services: {
          where: { active: true },
        },
      },
    });

    res.json(categories);
  } catch (err) {
    next(err);
  }
});

// Create a category independently from the destructive demo seed.
router.post('/categories', authMiddleware, requirePermission('SERVICES_MANAGE'), async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const data = categorySchema.parse(req.body);
    const existing = await prisma.serviceCategory.findFirst({
      where: { name: { equals: data.name, mode: 'insensitive' } },
      select: { id: true },
    });
    if (existing) { res.status(409).json({ error: 'Já existe uma categoria com esse nome.' }); return; }
    const last = data.order === undefined ? await prisma.serviceCategory.aggregate({ _max: { order: true } }) : null;
    const category = await prisma.$transaction(async (tx) => {
      const created = await tx.serviceCategory.create({
        data: { name: data.name, description: data.description || null, order: data.order ?? ((last?._max.order ?? -1) + 1) },
      });
      await tx.auditLog.create({ data: { userId: req.user!.id, action: 'CREATE', resource: 'ServiceCategory', resourceId: created.id, detailsJson: JSON.stringify({ name: created.name }) } });
      return created;
    });
    res.status(201).json(category);
  } catch (err: any) {
    if (err?.code === 'P2002') { res.status(409).json({ error: 'Já existe uma categoria com esse nome.' }); return; }
    next(err);
  }
});

router.put('/categories/:id', authMiddleware, requirePermission('SERVICES_MANAGE'), async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const id = String(req.params.id);
    const data = categorySchema.partial().parse(req.body);
    const duplicate = data.name ? await prisma.serviceCategory.findFirst({ where: { id: { not: id }, name: { equals: data.name, mode: 'insensitive' } }, select: { id: true } }) : null;
    if (duplicate) { res.status(409).json({ error: 'Já existe uma categoria com esse nome.' }); return; }
    const category = await prisma.$transaction(async (tx) => {
      const updated = await tx.serviceCategory.update({ where: { id }, data: { name: data.name, description: data.description === '' ? null : data.description, order: data.order } });
      await tx.auditLog.create({ data: { userId: req.user!.id, action: 'UPDATE', resource: 'ServiceCategory', resourceId: id, detailsJson: JSON.stringify(data) } });
      return updated;
    });
    res.json(category);
  } catch (err: any) {
    if (err?.code === 'P2002') { res.status(409).json({ error: 'Já existe uma categoria com esse nome.' }); return; }
    next(err);
  }
});

router.delete('/categories/:id', authMiddleware, requirePermission('SERVICES_MANAGE'), async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const id = String(req.params.id);
    const serviceCount = await prisma.service.count({ where: { categoryId: id } });
    if (serviceCount > 0) { res.status(409).json({ error: 'A categoria possui serviços e não pode ser excluída.' }); return; }
    await prisma.$transaction(async (tx) => {
      await tx.serviceCategory.delete({ where: { id } });
      await tx.auditLog.create({ data: { userId: req.user!.id, action: 'DELETE', resource: 'ServiceCategory', resourceId: id } });
    });
    res.status(204).send();
  } catch (err) { next(err); }
});

// Create service
router.post('/', authMiddleware, requirePermission('SERVICES_MANAGE'), async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const data = serviceSchema.parse(req.body);

    const service = await prisma.service.create({
      data,
      include: { category: true },
    });

    await prisma.auditLog.create({
      data: {
        userId: req.user?.id,
        action: 'CREATE',
        resource: 'Service',
        resourceId: service.id,
        detailsJson: JSON.stringify(service),
      },
    });

    res.status(201).json(service);
  } catch (err) {
    next(err);
  }
});

// Update service (edit price, name, details)
router.put('/:id', authMiddleware, requirePermission('SERVICES_MANAGE'), async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const id = req.params.id as string;
    const data = serviceSchema.partial().parse(req.body);

    const updated = await prisma.service.update({
      where: { id },
      data,
      include: { category: true },
    });

    await prisma.auditLog.create({
      data: {
        userId: req.user?.id,
        action: 'UPDATE',
        resource: 'Service',
        resourceId: updated.id,
        detailsJson: JSON.stringify(data),
      },
    });

    res.json(updated);
  } catch (err) {
    next(err);
  }
});

// Delete service (soft delete active = false)
router.delete('/:id', authMiddleware, requirePermission('SERVICES_MANAGE'), async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const id = req.params.id as string;

    const deleted = await prisma.service.update({
      where: { id },
      data: { active: false },
    });

    await prisma.auditLog.create({
      data: {
        userId: req.user?.id,
        action: 'DELETE',
        resource: 'Service',
        resourceId: id,
        detailsJson: JSON.stringify({ name: deleted.name, active: false }),
      },
    });

    res.json({ message: 'Serviço removido com sucesso!', service: deleted });
  } catch (err) {
    next(err);
  }
});

export default router;
