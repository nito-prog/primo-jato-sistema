import { Router, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../prisma';
import { authMiddleware, AuthenticatedRequest } from '../middlewares/auth';
import { generateUniqueVehicleCode } from '../utils/codeGenerator';
import { enrichWithVehicleTypes, setVehicleTypeInDb, VEHICLE_TYPES } from '../utils/vehicleTypes';

const router = Router();

export function normalizePlate(plate: string): string {
  return plate.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
}

export function isValidBrazilianPlate(plate: string): boolean {
  const clean = normalizePlate(plate);
  const oldRegex = /^[A-Z]{3}[0-9]{4}$/;
  const mercosulRegex = /^[A-Z]{3}[0-9][A-Z][0-9]{2}$/;

  return oldRegex.test(clean) || mercosulRegex.test(clean);
}

const vehicleSchema = z.object({
  plate: z.string().min(7, 'Placa inválida').max(8),
  vehicleType: z.string().optional().default('CARRO'),
  brand: z.string().min(2, 'Marca é obrigatória'),
  model: z.string().min(2, 'Modelo é obrigatório'),
  color: z.string().min(2, 'Cor é obrigatória'),
  year: z.number().int().optional(),
  customerId: z.string().min(1, 'Cliente vinculado é obrigatório'),
  notes: z.string().optional(),
});

router.get('/types', authMiddleware, (_req, res) => {
  res.json(VEHICLE_TYPES);
});

// List all vehicles with search
router.get('/', authMiddleware, async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const search = (req.query.search as string || '').trim();
    const customerId = req.query.customerId as string;
    const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 100));

    const where: any = { deletedAt: null };
    if (customerId) {
      where.customerId = customerId;
    }
    if (search) {
      const cleanPlate = normalizePlate(search);
      where.OR = [
        { plate: { contains: cleanPlate || search, mode: 'insensitive' } },
        { brand: { contains: search, mode: 'insensitive' } },
        { model: { contains: search, mode: 'insensitive' } },
        { color: { contains: search, mode: 'insensitive' } },
        { customer: { name: { contains: search, mode: 'insensitive' } } },
      ];
    }

    const vehicles = await prisma.vehicle.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: limit,
      include: {
        customer: {
          select: {
            id: true,
            name: true,
            phone: true,
            whatsapp: true,
            code: true,
          },
        },
      },
    });

    res.json(await enrichWithVehicleTypes(vehicles));
  } catch (err) {
    next(err);
  }
});

// Check if plate already exists and return linked customer
router.get('/check-plate/:plate', authMiddleware, async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const cleanPlate = normalizePlate(String(req.params.plate || ''));
    if (cleanPlate.length < 7) {
      res.json({ exists: false });
      return;
    }

    const existing = await prisma.vehicle.findFirst({
      where: { plate: cleanPlate, deletedAt: null },
      include: {
        customer: {
          select: {
            id: true,
            code: true,
            name: true,
            phone: true,
            whatsapp: true,
          },
        },
      },
    });

    if (existing) {
      res.json({ exists: true, vehicle: await enrichWithVehicleTypes(existing) });
      return;
    }

    res.json({ exists: false });
  } catch (err) {
    next(err);
  }
});

// Create vehicle
router.post('/', authMiddleware, async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const data = vehicleSchema.parse(req.body);
    const cleanPlate = normalizePlate(data.plate);

    if (!isValidBrazilianPlate(cleanPlate)) {
      res.status(400).json({
        error: 'Formato de placa inválido. Aceita padrão antigo (ABC-1234) ou Mercosul (ABC1D23).',
      });
      return;
    }

    // Check existing active vehicle with this plate
    const existing = await prisma.vehicle.findFirst({
      where: { plate: cleanPlate, deletedAt: null },
      include: {
        customer: {
          select: { id: true, code: true, name: true, phone: true },
        },
      },
    });

    if (existing) {
      res.status(409).json({
        error: `A placa ${cleanPlate} já está cadastrada para o cliente ${existing.customer.name} (${existing.customer.code}).`,
        existingVehicle: existing,
      });
      return;
    }

    // Sequential code CAR-XXXX
    const code = await generateUniqueVehicleCode();

    const vehicle = await prisma.vehicle.create({
      data: {
        code,
        plate: cleanPlate,
        brand: data.brand.trim(),
        model: data.model.trim(),
        color: data.color.trim(),
        year: data.year,
        customerId: data.customerId,
        notes: data.notes?.trim() || null,
      },
      include: {
        customer: true,
      },
    });

    const savedType = await setVehicleTypeInDb(vehicle.id, data.vehicleType);

    await prisma.auditLog.create({
      data: {
        userId: req.user?.id,
        action: 'CREATE',
        resource: 'Vehicle',
        resourceId: vehicle.id,
        detailsJson: JSON.stringify({ plate: cleanPlate, code: vehicle.code, vehicleType: savedType }),
        ipAddress: req.ip || '127.0.0.1',
      },
    });

    res.status(201).json({ ...vehicle, vehicleType: savedType });
  } catch (err) {
    next(err);
  }
});

// Update vehicle
router.put('/:id', authMiddleware, async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const id = req.params.id as string;
    const data = vehicleSchema.partial().parse(req.body);

    const vehicle = await prisma.vehicle.findUnique({
      where: { id },
    });

    if (!vehicle) {
      res.status(404).json({ error: 'Veículo não encontrado' });
      return;
    }

    const updateData: any = { updatedAt: new Date() };

    if (data.plate) {
      const cleanPlate = normalizePlate(data.plate);
      if (!isValidBrazilianPlate(cleanPlate)) {
        res.status(400).json({
          error: 'Formato de placa inválido. Aceita padrão antigo (ABC-1234) ou Mercosul (ABC1D23).',
        });
        return;
      }

      // Check if another active vehicle has this plate
      const existing = await prisma.vehicle.findFirst({
        where: {
          plate: cleanPlate,
          deletedAt: null,
          id: { not: id },
        },
      });

      if (existing) {
        res.status(400).json({ error: `Já existe outro veículo cadastrado com a placa ${cleanPlate}` });
        return;
      }

      updateData.plate = cleanPlate;
    }

    if (data.brand !== undefined) updateData.brand = data.brand.trim();
    if (data.model !== undefined) updateData.model = data.model.trim();
    if (data.color !== undefined) updateData.color = data.color.trim();
    if (data.year !== undefined) updateData.year = data.year ? Number(data.year) : null;
    if (data.notes !== undefined) updateData.notes = data.notes?.trim() || null;

    const updated = await prisma.vehicle.update({
      where: { id },
      data: updateData,
    });

    if (data.vehicleType !== undefined) {
      await setVehicleTypeInDb(updated.id, data.vehicleType);
    }

    await prisma.auditLog.create({
      data: {
        userId: req.user?.id,
        action: 'UPDATE',
        resource: 'Vehicle',
        resourceId: updated.id,
        detailsJson: JSON.stringify({ ...updateData, vehicleType: data.vehicleType }),
        ipAddress: req.ip || '127.0.0.1',
      },
    });

    res.json(await enrichWithVehicleTypes(updated));
  } catch (err) {
    next(err);
  }
});

// Soft delete vehicle
router.delete('/:id', authMiddleware, async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const id = req.params.id as string;
    const vehicle = await prisma.vehicle.findUnique({
      where: { id },
      select: { id: true, plate: true, brand: true, model: true },
    });

    if (!vehicle) {
      res.status(404).json({ error: 'Veículo não encontrado' });
      return;
    }

    await prisma.vehicle.update({
      where: { id },
      data: { deletedAt: new Date() },
    });

    await prisma.auditLog.create({
      data: {
        userId: req.user?.id,
        action: 'DELETE',
        resource: 'Vehicle',
        resourceId: id,
        detailsJson: JSON.stringify({ plate: vehicle.plate, vehicle: `${vehicle.brand} ${vehicle.model}` }),
        ipAddress: req.ip || '127.0.0.1',
      },
    });

    res.json({ message: 'Veículo removido com sucesso' });
  } catch (err) {
    next(err);
  }
});

export default router;
