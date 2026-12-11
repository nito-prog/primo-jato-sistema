import { Router, Response } from 'express';
import { prisma } from '../prisma';
import { authMiddleware, AuthenticatedRequest } from '../middlewares/auth';
import { getInstallmentsByOrderId } from './installments';

const router = Router();

function formatCnpj(cnpj?: string | null): string {
  if (!cnpj) return '57.981.514/0001-92';
  const clean = cnpj.replace(/\D/g, '');
  if (clean.length === 14) {
    return clean.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5');
  }
  return cnpj;
}

function formatPhone(phone?: string | null): string {
  if (!phone) return '(81) 99755-8716';
  const clean = phone.replace(/\D/g, '');
  if (clean.length === 11) {
    return clean.replace(/^(\d{2})(\d{5})(\d{4})$/, '($1) $2-$3');
  }
  if (clean.length === 10) {
    return clean.replace(/^(\d{2})(\d{4})(\d{4})$/, '($1) $2-$3');
  }
  return phone;
}

router.get('/receipt/:orderId', authMiddleware, async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const orderId = req.params.orderId as string;
    const order = await prisma.serviceOrder.findUnique({
      where: { id: orderId },
      include: {
        customer: {
          include: {
            loyaltyCycles: {
              where: { status: 'ACTIVE' },
              take: 1,
            },
          },
        },
        vehicle: true,
        employee: true,
        items: { include: { service: true } },
      },
    });

    if (!order) {
      res.status(404).json({ error: 'Ordem não encontrada' });
      return;
    }

    const business = await prisma.businessConfiguration.findFirst();
    const fiscal = await prisma.fiscalConfiguration.findFirst();

    const activeCycle = order.customer.loyaltyCycles[0];
    const loyaltyPoints = activeCycle ? `${activeCycle.currentCount}/10` : '1/10';

    const installments = await getInstallmentsByOrderId(order.id);

    const receipt = {
      header: {
        companyName: business?.companyName || 'PRIMO JATO – ESTÉTICA AUTOMOTIVA',
        cnpj: formatCnpj(fiscal?.cnpj),
        address: business?.address || 'Rua Floriano Peixoto, 383 - Prazeres\nJaboatão dos Guararapes/PE',
        phone: formatPhone(business?.phone || '(81) 99755-8716'),
      },
      order: {
        number: order.orderNumber,
        date: order.entryDate,
        finishDate: order.finishDate,
        boxNumber: order.boxNumber,
        status: order.status,
        employee: order.employee?.name || 'Equipe Geral',
      },
      customer: {
        code: order.customer.code,
        name: order.customer.name,
        document: order.customer.document || 'Não informado',
        phone: formatPhone(order.customer.phone),
      },
      vehicle: {
        plate: order.vehicle.plate,
        model: `${order.vehicle.brand} ${order.vehicle.model}`,
        color: order.vehicle.color,
        year: order.vehicle.year,
        notes: order.vehicle.notes || null,
      },
      checklist: order.notes || order.vehicle.notes || null,
      notes: order.notes || null,
      items: order.items.map((i) => ({
        name: i.service.name,
        qty: i.quantity,
        originalPrice: i.originalPrice,
        price: i.adjustedPrice,
        discount: i.discount,
        total: i.adjustedPrice * i.quantity,
      })),
      financial: {
        originalSubtotal: order.originalPrice,
        adjustedSubtotal: order.adjustedPrice,
        discount: order.discountAmount,
        total: order.finalTotal,
        paymentMethod: order.paymentMethod || 'Pendente no balcão',
        paymentStatus: order.paymentStatus,
        installments,
      },
      loyalty: {
        currentProgress: loyaltyPoints,
        rewardNotice: activeCycle && activeCycle.currentCount >= 9 ? 'Próxima lavagem elegível gera 1 simples GRÁTIS!' : undefined,
      },
      footer: {
        legalNote: 'DOCUMENTO AUXILIAR DE CONTROLE INTERNO - NÃO TEM VALOR FISCAL',
        thankYouMessage: 'Obrigado pela preferência! Cuidamos do seu veículo com a máxima excelência.',
      },
    };

    // Log print job
    await prisma.printJob.create({
      data: {
        serviceOrderId: order.id,
        printerType: 'BROWSER',
        format: 'THERMAL_80MM',
        status: 'CONCLUIDO',
      },
    });

    await prisma.serviceOrder.update({
      where: { id: order.id },
      data: { printStatus: 'IMPRESSO' },
    });

    res.json(receipt);
  } catch (err) {
    next(err);
  }
});

export default router;
