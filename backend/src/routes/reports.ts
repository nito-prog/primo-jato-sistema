import { Router, Response } from 'express';
import { prisma } from '../prisma';
import { authMiddleware, AuthenticatedRequest } from '../middlewares/auth';
import { ensureExtraServicesTable, getAllCategories, parseServiceItems } from './extraServices';

const router = Router();

router.get('/bi', authMiddleware, async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const requestedPeriod = (req.query.period as string) || 'today';
    const startDateParam = (req.query.startDate as string) || (req.query.from as string);
    const endDateParam = (req.query.endDate as string) || (req.query.to as string);
    const now = new Date();

    let startDate: Date;
    let endDate: Date;

    if (startDateParam) {
      const [sy, sm, sd] = startDateParam.split('-').map(Number);
      startDate = new Date(sy, sm - 1, sd, 0, 0, 0, 0);

      if (endDateParam) {
        const [ey, em, ed] = endDateParam.split('-').map(Number);
        endDate = new Date(ey, em - 1, ed, 23, 59, 59, 999);
      } else {
        endDate = new Date(sy, sm - 1, sd, 23, 59, 59, 999);
      }
    } else {
      const period = ['today', '7d', '30d', 'month', 'all'].includes(requestedPeriod) ? requestedPeriod : 'today';
      if (period === 'today') {
        startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
        endDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
      } else if (period === '7d') {
        startDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
        endDate = now;
      } else if (period === '30d') {
        startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
        endDate = now;
      } else if (period === 'month') {
        startDate = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
        endDate = now;
      } else {
        startDate = new Date(0);
        endDate = now;
      }
    }

    const orders = await prisma.serviceOrder.findMany({
      where: {
        entryDate: {
          gte: startDate,
          lte: endDate,
        },
      },
      select: {
        id: true,
        orderNumber: true,
        originalPrice: true,
        discountAmount: true,
        finalTotal: true,
        paymentStatus: true,
        paymentMethod: true,
        status: true,
        entryDate: true,
        customer: {
          select: {
            name: true,
            phone: true,
          },
        },
        vehicle: {
          select: {
            plate: true,
            brand: true,
            model: true,
          },
        },
        items: {
          select: {
            quantity: true,
            adjustedPrice: true,
            service: { select: { name: true } },
          },
        },
      },
      orderBy: [
        { entryDate: 'desc' },
        { createdAt: 'desc' },
      ],
      take: 5000,
    });

    const totalOrders = orders.length;
    const grossRevenue = orders.reduce((sum, o) => sum + o.originalPrice, 0);
    const totalDiscounts = orders.reduce((sum, o) => sum + o.discountAmount, 0);
    const netRevenue = orders.reduce((sum, o) => sum + o.finalTotal, 0);
    const paidRevenue = orders
      .filter((o) => o.paymentStatus === 'PAGO')
      .reduce((sum, o) => sum + o.finalTotal, 0);
    const pendingRevenue = orders
      .filter((o) => o.paymentStatus === 'PENDENTE')
      .reduce((sum, o) => sum + o.finalTotal, 0);
    const ticketMedio = totalOrders > 0 ? netRevenue / totalOrders : 0;

    // Payment methods breakdown
    const paymentMethods: Record<string, number> = {
      PIX: 0,
      CARTAO_CREDITO: 0,
      CARTAO_DEBITO: 0,
      DINHEIRO: 0,
      FATURADO: 0,
    };
    orders.forEach((o) => {
      if (o.paymentMethod && paymentMethods[o.paymentMethod] !== undefined) {
        paymentMethods[o.paymentMethod] += o.finalTotal;
      }
    });

    // Top services sold
    const serviceMap: Record<string, { name: string; count: number; revenue: number }> = {};
    orders.forEach((o) => {
      o.items.forEach((item) => {
        const sName = item.service.name;
        if (!serviceMap[sName]) {
          serviceMap[sName] = { name: sName, count: 0, revenue: 0 };
        }
        serviceMap[sName].count += item.quantity;
        serviceMap[sName].revenue += item.adjustedPrice * item.quantity;
      });
    });

    const topServices = Object.values(serviceMap)
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 6);

    // Status counts
    const statusCounts: Record<string, number> = {
      AGUARDANDO: 0,
      EM_AVALIACAO: 0,
      EM_LAVAGEM: 0,
      EM_DETALHAMENTO: 0,
      PRONTO: 0,
      ENTREGUE: 0,
      CANCELADO: 0,
    };
    orders.forEach((o) => {
      if (statusCounts[o.status] !== undefined) {
        statusCounts[o.status]++;
      }
    });

    // Daily volume (for charts)
    const dailyMap: Record<string, { date: string; revenue: number; count: number }> = {};
    orders.forEach((o) => {
      const dayStr = o.entryDate.toISOString().split('T')[0];
      if (!dailyMap[dayStr]) {
        dailyMap[dayStr] = { date: dayStr, revenue: 0, count: 0 };
      }
      dailyMap[dayStr].revenue += o.finalTotal;
      dailyMap[dayStr].count += 1;
    });

    const timelineData = Object.values(dailyMap).sort((a, b) => a.date.localeCompare(b.date));

    // Outros Serviços no período (Relatório Separado + Soma Geral)
    await ensureExtraServicesTable();
    const allExtraCats = await getAllCategories();
    const extraServicesRows = await prisma.$queryRawUnsafe<any[]>(
      `SELECT * FROM "ExtraServiceOrder"
       WHERE "serviceDate" >= $1 AND "serviceDate" <= $2
       ORDER BY "serviceDate" DESC, "createdAt" DESC`,
      startDate,
      endDate
    );

    const esTotalCost = extraServicesRows.reduce((acc, r) => acc + Number(r.costValue || 0), 0);
    const esTotalSale = extraServicesRows.reduce((acc, r) => acc + Number(r.saleValue || 0), 0);
    const esTotalLabor = extraServicesRows.reduce((acc, r) => acc + Number(r.laborValue || 0), 0);
    const esTotalCharged = extraServicesRows.reduce((acc, r) => acc + Number(r.totalCharged || 0), 0);
    const esTotalProfit = extraServicesRows.reduce((acc, r) => acc + Number(r.profitValue || 0), 0);
    const esPaidTotal = extraServicesRows
      .filter((r) => r.paymentStatus === 'PAGO')
      .reduce((acc, r) => acc + Number(r.totalCharged || 0), 0);
    const esPendingTotal = extraServicesRows
      .filter((r) => r.paymentStatus === 'PENDENTE')
      .reduce((acc, r) => acc + Number(r.totalCharged || 0), 0);

    const esByCatMap: Record<
      string,
      { categoryId: string; label: string; color: string; count: number; totalCost: number; totalSale: number; totalLabor: number; totalCharged: number; totalProfit: number }
    > = {};
    extraServicesRows.forEach((r) => {
      const subItems = parseServiceItems(r);
      subItems.forEach((sub: any) => {
        const catId = sub.category || r.category;
        const catMeta = allExtraCats.find((c) => c.id === catId);
        const label = catMeta?.label || sub.categoryLabel || catId;
        const color = catMeta?.color || '#71717A';
        if (!esByCatMap[catId]) {
          esByCatMap[catId] = {
            categoryId: catId,
            label,
            color,
            count: 0,
            totalCost: 0,
            totalSale: 0,
            totalLabor: 0,
            totalCharged: 0,
            totalProfit: 0,
          };
        }
        esByCatMap[catId].count += 1;
        esByCatMap[catId].totalCost += Number(sub.costValue || 0);
        esByCatMap[catId].totalSale += Number(sub.saleValue || 0);
        esByCatMap[catId].totalLabor += Number(sub.laborValue || 0);
        esByCatMap[catId].totalCharged += Number(sub.totalCharged || 0);
        esByCatMap[catId].totalProfit += Number(sub.profitValue || 0);
      });
    });

    const ordersList = orders.map((o) => ({
      id: o.id,
      orderNumber: o.orderNumber,
      entryDate: o.entryDate.toISOString(),
      customerName: o.customer?.name || 'Cliente Avulso',
      customerPhone: o.customer?.phone || '-',
      plate: o.vehicle?.plate || '-',
      vehicleModel: o.vehicle ? `${o.vehicle.brand} ${o.vehicle.model}` : '-',
      services: o.items.map((i) => `${i.quantity}x ${i.service.name}`).join(', '),
      originalPrice: o.originalPrice,
      discountAmount: o.discountAmount,
      finalTotal: o.finalTotal,
      paymentMethod: o.paymentMethod || '-',
      paymentStatus: o.paymentStatus || 'PENDENTE',
      status: o.status,
    }));

    res.json({
      period: startDateParam ? 'custom' : requestedPeriod,
      startDate: startDate.toISOString(),
      endDate: endDate.toISOString(),
      summary: {
        totalOrders,
        grossRevenue,
        totalDiscounts,
        netRevenue,
        paidRevenue,
        pendingRevenue,
        ticketMedio,
        combinedRevenue: netRevenue + esTotalCharged,
        combinedProfit: netRevenue + esTotalProfit,
      },
      extraServices: {
        totalCount: extraServicesRows.length,
        totalCost: esTotalCost,
        totalSale: esTotalSale,
        totalLabor: esTotalLabor,
        totalCharged: esTotalCharged,
        totalProfit: esTotalProfit,
        paidTotal: esPaidTotal,
        pendingTotal: esPendingTotal,
        byCategory: Object.values(esByCatMap).sort((a, b) => b.totalCharged - a.totalCharged),
        items: extraServicesRows,
      },
      paymentMethods,
      topServices,
      statusCounts,
      timelineData,
      orders: ordersList,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
