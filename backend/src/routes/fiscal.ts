import { Router, Response } from 'express';
import { prisma } from '../prisma';
import { authMiddleware, requireRole, AuthenticatedRequest } from '../middlewares/auth';

const router = Router();

router.get('/config', authMiddleware, async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const config = await prisma.fiscalConfiguration.findFirst();
    res.json(config ?? {
      companyName: 'Primo Jato Estética Automotiva Ltda',
      tradeName: 'Primo Jato',
      cnpj: '',
      environment: 'HOMOLOGACAO',
      active: false,
    });
  } catch (err) {
    next(err);
  }
});

router.put('/config', authMiddleware, requireRole(['ADMIN', 'GERENTE']), async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const config = await prisma.fiscalConfiguration.findFirst();
    if (!config) {
      const created = await prisma.fiscalConfiguration.create({ data: req.body });
      res.json(created);
      return;
    }

    const updated = await prisma.fiscalConfiguration.update({
      where: { id: config.id },
      data: req.body,
    });

    res.json(updated);
  } catch (err) {
    next(err);
  }
});

router.get('/documents', authMiddleware, async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const docs = await prisma.fiscalDocument.findMany({
      orderBy: { issuedAt: 'desc' },
      include: {
        serviceOrder: {
          include: { customer: true, vehicle: true },
        },
      },
      take: 50,
    });

    res.json(docs);
  } catch (err) {
    next(err);
  }
});

export default router;
