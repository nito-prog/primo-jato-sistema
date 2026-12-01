import { Router, Response } from 'express';
import { prisma } from '../prisma';
import { authMiddleware, AuthenticatedRequest } from '../middlewares/auth';
import { normalizePlate } from './vehicles';

const router = Router();

// Lookup plate in database
router.get('/lookup/:plate', authMiddleware, async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const plateParam = req.params.plate as string;
    const cleanPlate = normalizePlate(plateParam);

    const vehicle = await prisma.vehicle.findFirst({
      where: { plate: cleanPlate, deletedAt: null },
      include: {
        customer: {
          include: {
            loyaltyCycles: {
              where: { status: 'ACTIVE' },
              take: 1,
            },
            loyaltyRewards: {
              where: { isRedeemed: false },
            },
          },
        },
        serviceOrders: {
          take: 5,
          orderBy: { entryDate: 'desc' },
          include: {
            items: { include: { service: true } },
          },
        },
      },
    });

    if (!vehicle) {
      res.json({
        found: false,
        plate: cleanPlate,
        message: 'Veículo não cadastrado no sistema.',
      });
      return;
    }

    res.json({
      found: true,
      plate: cleanPlate,
      vehicle: {
        id: vehicle.id,
        code: vehicle.code,
        brand: vehicle.brand,
        model: vehicle.model,
        color: vehicle.color,
        year: vehicle.year,
      },
      customer: {
        id: vehicle.customer.id,
        code: vehicle.customer.code,
        name: vehicle.customer.name,
        phone: vehicle.customer.phone,
        whatsapp: vehicle.customer.whatsapp,
        loyaltyCycle: vehicle.customer.loyaltyCycles[0] || null,
        availableRewards: vehicle.customer.loyaltyRewards,
      },
      recentOrders: vehicle.serviceOrders,
    });
  } catch (err) {
    next(err);
  }
});

// Trigger simulated ANPR camera detection
router.post('/simulate', authMiddleware, async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const { plate, cameraName } = req.body;
    const cleanPlate = normalizePlate(plate || 'BRA2E19');

    const vehicle = await prisma.vehicle.findFirst({
      where: { plate: cleanPlate, deletedAt: null },
      include: { customer: true },
    });

    const event = await prisma.plateRecognitionEvent.create({
      data: {
        plateRecognized: cleanPlate,
        confidenceScore: 0.985,
        cameraSource: cameraName || 'Câmera Entrada Portaria 1',
        customerFound: !!vehicle,
        vehicleFound: !!vehicle,
      },
    });

    res.json({ event, vehicle });
  } catch (err) {
    next(err);
  }
});

// Get recent recognition events
router.get('/events', authMiddleware, async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const events = await prisma.plateRecognitionEvent.findMany({
      take: 20,
      orderBy: { processedAt: 'desc' },
    });

    res.json(events);
  } catch (err) {
    next(err);
  }
});

export default router;
