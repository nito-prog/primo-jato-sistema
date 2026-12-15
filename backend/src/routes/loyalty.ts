import { Router, Response } from 'express';
import { prisma } from '../prisma';
import { authMiddleware, AuthenticatedRequest } from '../middlewares/auth';

const router = Router();

// Verifica se o cliente é "Cliente a Faturar" (empresas/faturados não participam da fidelidade)
export async function isCustomerBlockedFromLoyalty(
  customerId: string,
  orderId?: string
): Promise<boolean> {
  const customer = await prisma.customer.findUnique({
    where: { id: customerId },
    select: {
      document: true,
      notes: true,
      serviceOrders: {
        where: { paymentMethod: 'FATURADO', status: { not: 'CANCELADO' } },
        select: { id: true },
        take: 1,
      },
    },
  });

  if (!customer) return true;

  const cleanDoc = (customer.document || '').replace(/\D/g, '');
  if (cleanDoc.length === 14) return true;
  if ((customer.notes || '').includes('[EMPRESA_FATURAR]')) return true;
  if (customer.serviceOrders.length > 0) return true;

  if (orderId) {
    const order = await prisma.serviceOrder.findUnique({
      where: { id: orderId },
      select: { paymentMethod: true },
    });
    if (order?.paymentMethod === 'FATURADO') return true;
  }

  try {
    const contracts = await prisma.$queryRawUnsafe<any[]>(
      `SELECT "id" FROM "CorporateContract" WHERE "customerId" = $1 LIMIT 1`,
      customerId
    );
    if (contracts.length > 0) return true;
  } catch {
    // Tabela CorporateContract pode ainda não ter sido criada
  }

  return false;
}

// Helper to record a loyalty point
export async function recordLoyaltyPoint(customerId: string, vehicleId: string, orderId: string) {
  if (await isCustomerBlockedFromLoyalty(customerId, orderId)) {
    return null;
  }

  const now = new Date();

  // Find active cycle for this customer/vehicle
  let cycle = await prisma.loyaltyCycle.findFirst({
    where: {
      customerId,
      vehicleId,
      status: 'ACTIVE',
      expirationDate: { gte: now },
    },
    orderBy: { createdAt: 'desc' },
  });

  // If no active valid cycle exists, create a new one (60 days validity)
  if (!cycle) {
    const expirationDate = new Date(now.getTime() + 60 * 24 * 60 * 60 * 1000);
    const count = await prisma.loyaltyCycle.count({ where: { customerId } });

    cycle = await prisma.loyaltyCycle.create({
      data: {
        customerId,
        vehicleId,
        cycleNumber: count + 1,
        targetCount: 10,
        validDays: 60,
        currentCount: 0,
        status: 'ACTIVE',
        startDate: now,
        expirationDate,
      },
    });
  }

  // Prevent duplicate point for the same order
  const existingTx = await prisma.loyaltyTransaction.findFirst({
    where: {
      cycleId: cycle.id,
      serviceOrderId: orderId,
      type: 'ACCUMULATE',
    },
  });

  if (existingTx) {
    return cycle;
  }

  const newCount = cycle.currentCount + 1;
  const isCompleted = newCount >= cycle.targetCount;

  // Add transaction
  await prisma.loyaltyTransaction.create({
    data: {
      cycleId: cycle.id,
      serviceOrderId: orderId,
      pointsAdded: 1,
      type: 'ACCUMULATE',
      notes: `Ponto ${newCount}/10 acumulado da OS #${orderId}`,
    },
  });

  // Update cycle
  await prisma.loyaltyCycle.update({
    where: { id: cycle.id },
    data: {
      currentCount: newCount,
      status: isCompleted ? 'COMPLETED' : 'ACTIVE',
    },
  });

  // If completed 10 washes, generate Reward!
  if (isCompleted) {
    await prisma.loyaltyReward.create({
      data: {
        customerId,
        rewardType: 'LAVAGEM_SIMPLES_GRATIS',
        isRedeemed: false,
        orderId,
      },
    });
  }

  return cycle;
}

// List all loyalty cycles and rewards
router.get('/overview', authMiddleware, async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    let corporateContractIds = new Set<string>();
    try {
      const contracts = await prisma.$queryRawUnsafe<any[]>(
        `SELECT "customerId" FROM "CorporateContract"`
      );
      corporateContractIds = new Set(contracts.map((c) => c.customerId));
    } catch {
      // Ignora caso tabela ainda não exista
    }

    const faturadoOrders = await prisma.serviceOrder.findMany({
      where: { paymentMethod: 'FATURADO', status: { not: 'CANCELADO' } },
      select: { customerId: true },
      distinct: ['customerId'],
    });
    const faturadoCustomerIds = new Set(faturadoOrders.map((o) => o.customerId));

    const isCorporate = (cust: { id: string; document?: string | null; notes?: string | null } | null | undefined) => {
      if (!cust) return false;
      const cleanDoc = (cust.document || '').replace(/\D/g, '');
      return (
        corporateContractIds.has(cust.id) ||
        faturadoCustomerIds.has(cust.id) ||
        cleanDoc.length === 14 ||
        (cust.notes || '').includes('[EMPRESA_FATURAR]')
      );
    };

    const [activeCyclesRaw, pendingRewardsRaw, recentTransactionsRaw] = await Promise.all([
      prisma.loyaltyCycle.findMany({
        where: { status: 'ACTIVE' },
        include: {
          customer: true,
          vehicle: true,
        },
        orderBy: { currentCount: 'desc' },
      }),
      prisma.loyaltyReward.findMany({
        where: { isRedeemed: false },
        include: { customer: true },
        orderBy: { generatedAt: 'desc' },
      }),
      prisma.loyaltyTransaction.findMany({
        take: 30,
        orderBy: { createdAt: 'desc' },
        include: {
          cycle: {
            include: { customer: true, vehicle: true },
          },
        },
      }),
    ]);

    const activeCycles = activeCyclesRaw.filter((c) => !isCorporate(c.customer));
    const pendingRewards = pendingRewardsRaw.filter((r) => !isCorporate(r.customer));
    const recentTransactions = recentTransactionsRaw.filter((t) => !isCorporate(t.cycle?.customer));

    res.json({
      activeCycles,
      pendingRewards,
      recentTransactions,
      rules: {
        targetCount: 10,
        validDays: 60,
        rewardDescription: '1 Lavagem Simples Grátis',
      },
    });
  } catch (err) {
    next(err);
  }
});

// Redeem reward
router.post('/redeem/:rewardId', authMiddleware, async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const rewardId = req.params.rewardId as string;
    const { orderId } = req.body;

    const reward = await prisma.loyaltyReward.findUnique({
      where: { id: rewardId },
    });

    if (!reward || reward.isRedeemed) {
      res.status(400).json({ error: 'Recompensa inexistente ou já resgatada' });
      return;
    }

    const updated = await prisma.loyaltyReward.update({
      where: { id: reward.id },
      data: {
        isRedeemed: true,
        redeemedAt: new Date(),
        orderId: orderId || null,
      },
    });

    await prisma.auditLog.create({
      data: {
        userId: req.user?.id,
        action: 'LOYALTY_REWARD_REDEEM',
        resource: 'LoyaltyReward',
        resourceId: reward.id,
        detailsJson: JSON.stringify({ rewardType: reward.rewardType, orderId }),
      },
    });

    res.json({ message: 'Recompensa resgatada com sucesso!', reward: updated });
  } catch (err) {
    next(err);
  }
});

export default router;
