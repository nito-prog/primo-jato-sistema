import { Router, Response } from 'express';
import { prisma } from '../prisma';
import { authMiddleware, AuthenticatedRequest } from '../middlewares/auth';
import { enrichWithVehicleTypes } from '../utils/vehicleTypes';

const router = Router();

const KANBAN_LANES = [
  { id: 'AGUARDANDO', title: 'Aguardando Pátio', color: 'gray' },
  { id: 'EM_AVALIACAO', title: 'Em Avaliação / Checklist', color: 'blue' },
  { id: 'EM_LAVAGEM', title: 'Em Lavagem Técnica', color: 'gold' },
  { id: 'EM_DETALHAMENTO', title: 'Em Detalhamento / Polimento', color: 'orange' },
  { id: 'PRONTO', title: 'Pronto / Retirada', color: 'green' },
  { id: 'ENTREGUE', title: 'Entregue / Concluído', color: 'darkGray' },
];

router.get('/', authMiddleware, async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const ordersRaw = await prisma.serviceOrder.findMany({
      where: {
        OR: [
          { status: { in: ['AGUARDANDO', 'EM_AVALIACAO', 'EM_LAVAGEM', 'EM_DETALHAMENTO', 'PRONTO'] } },
          {
            status: 'ENTREGUE',
            OR: [
              { entryDate: { gte: startOfToday } },
              { finishDate: { gte: startOfToday } },
              { updatedAt: { gte: startOfToday } },
            ],
          },
        ],
      },
      orderBy: [{ updatedAt: 'desc' }, { entryDate: 'desc' }],
      take: 200,
      include: {
        customer: true,
        vehicle: true,
        employee: true,
        items: {
          include: { service: true },
        },
      },
    });

    // Carros lançados diretamente no faturamento de empresas (ex: Procisa Claro) não precisam ir para o Kanban
    const orders = ordersRaw.filter((o) => !(o.notes || '').includes('[FATURADO_DIRETO]'));

    const lanes = KANBAN_LANES.map((lane) => ({
      ...lane,
      orders: orders.filter((o) => o.status === lane.id),
    }));

    res.json(await enrichWithVehicleTypes({ lanes, totalCount: orders.length }));
  } catch (err) {
    next(err);
  }
});

export default router;
