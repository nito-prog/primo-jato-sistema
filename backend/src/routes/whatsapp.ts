import { Router, Response } from 'express';
import { prisma } from '../prisma';
import { authMiddleware, AuthenticatedRequest } from '../middlewares/auth';

const router = Router();

// Generate WhatsApp message preview and direct link
router.get('/preview/:orderId', authMiddleware, async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const orderId = req.params.orderId as string;
    const order = await prisma.serviceOrder.findUnique({
      where: { id: orderId },
      include: {
        customer: true,
        vehicle: true,
        items: { include: { service: true } },
      },
    });

    if (!order) {
      res.status(404).json({ error: 'Ordem não encontrada' });
      return;
    }

    const servicosText = order.items.map((i) => i.service.name).join(', ');
    const phone = order.customer.whatsapp || order.customer.phone;
    let cleanPhone = phone.replace(/\D/g, '').replace(/^0+/, '');
    const fullPhone = cleanPhone.startsWith('55') ? cleanPhone : `55${cleanPhone}`;

    const valorFormatado = order.finalTotal.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const messageText = `Olá, ${order.customer.name}! Informamos que o seu veículo ${order.vehicle.brand} ${order.vehicle.model}, placa ${order.vehicle.plate}, está pronto para retirada na Primo Jato – Estética Automotiva. Os serviços realizados foram: ${servicosText}. Valor total: R$ ${valorFormatado}. Obrigado pela preferência!`;

    const encodedText = encodeURIComponent(messageText);
    const directUrl = `https://api.whatsapp.com/send?phone=${fullPhone}&text=${encodedText}`;

    res.json({
      orderId: order.id,
      customerName: order.customer.name,
      phone: fullPhone,
      whatsappAuthorized: order.customer.whatsappAuthorized,
      messageText,
      directUrl,
    });
  } catch (err) {
    next(err);
  }
});

// Mark WhatsApp message as sent & save log
router.post('/send/:orderId', authMiddleware, async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const orderId = req.params.orderId as string;
    const { customMessage } = req.body;

    const order = await prisma.serviceOrder.findUnique({
      where: { id: orderId },
      include: {
        customer: true,
        vehicle: true,
        items: { include: { service: true } },
      },
    });

    if (!order) {
      res.status(404).json({ error: 'Ordem não encontrada' });
      return;
    }

    const servicosText = order.items.map((i) => i.service.name).join(', ');
    const phone = order.customer.whatsapp || order.customer.phone;
    const valorFormatado = order.finalTotal.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const messageText = customMessage || `Olá, ${order.customer.name}! Informamos que o seu veículo ${order.vehicle.brand} ${order.vehicle.model}, placa ${order.vehicle.plate}, está pronto para retirada na Primo Jato – Estética Automotiva. Os serviços realizados foram: ${servicosText}. Valor total: R$ ${valorFormatado}. Obrigado pela preferência!`;

    const log = await prisma.whatsAppMessage.create({
      data: {
        orderId: order.id,
        customerId: order.customerId,
        phone,
        messageText,
        status: 'SENT',
      },
    });

    await prisma.serviceOrder.update({
      where: { id: order.id },
      data: { whatsappStatus: 'ENVIADO' },
    });

    res.json({ success: true, message: 'Mensagem registrada como enviada!', log });
  } catch (err) {
    next(err);
  }
});

export default router;
