import { Router, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../prisma';
import { authMiddleware, AuthenticatedRequest } from '../middlewares/auth';

const router = Router();

const appointmentSchema = z.object({
  customerId: z.string().min(1),
  vehicleId: z.string().min(1),
  serviceId: z.string().min(1),
  scheduledAt: z.string().or(z.date()),
  boxNumber: z.number().int().optional(),
  notes: z.string().optional(),
});

router.get('/', authMiddleware, async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 100));
    const appointments = await prisma.appointment.findMany({
      orderBy: { scheduledAt: 'asc' },
      take: limit,
      include: {
        customer: true,
        vehicle: true,
        service: true,
      },
    });

    res.json(appointments);
  } catch (err) {
    next(err);
  }
});

router.post('/', authMiddleware, async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const data = appointmentSchema.parse(req.body);

    const appointment = await prisma.appointment.create({
      data: {
        customerId: data.customerId,
        vehicleId: data.vehicleId,
        serviceId: data.serviceId,
        scheduledAt: new Date(data.scheduledAt),
        boxNumber: data.boxNumber || 1,
        notes: data.notes || null,
      },
      include: {
        customer: true,
        vehicle: true,
        service: true,
      },
    });

    res.status(201).json(appointment);
  } catch (err) {
    next(err);
  }
});

export default router;
