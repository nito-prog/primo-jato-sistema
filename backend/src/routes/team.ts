import { Router, Response } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { prisma } from '../prisma';
import { authMiddleware, requireRole, AuthenticatedRequest } from '../middlewares/auth';
import { ALL_PERMISSIONS, parsePermissions, ROLE_DEFAULT_PERMISSIONS } from '../permissions';

const router = Router();
const roles = ['ADMIN', 'ATENDENTE', 'OPERADOR'] as const;
const permissionSchema = z.enum(ALL_PERMISSIONS);
const usernameSchema = z.string().trim().toLowerCase().min(3).max(40).regex(/^[a-z0-9._-]+$/, 'Nome de usuário inválido');
const createUserSchema = z.object({
  name: z.string().trim().min(2).max(100),
  username: usernameSchema,
  email: z.string().trim().email().transform((value) => value.toLowerCase()),
  password: z.string().min(12).max(128),
  role: z.enum(roles),
  phone: z.string().trim().max(30).optional().or(z.literal('')),
  permissions: z.array(permissionSchema).optional(),
});
const updateUserSchema = createUserSchema.omit({ password: true }).partial().extend({
  password: z.string().min(12).max(128).optional().or(z.literal('')),
  active: z.boolean().optional(),
});

function serializeUser<T extends { role: string; permissions: string }>(user: T) {
  return { ...user, permissions: user.role === 'ADMIN' ? [...ALL_PERMISSIONS] : parsePermissions(user.permissions) };
}

router.get('/options', authMiddleware, async (_req, res, next) => {
  try {
    const users = await prisma.user.findMany({ where: { active: true }, select: { id: true, name: true, role: true, avatarUrl: true }, orderBy: { name: 'asc' }, take: 200 });
    res.json(users);
  } catch (err) { next(err); }
});

router.get('/permissions', authMiddleware, requireRole(['ADMIN']), (_req, res) => {
  res.json({ permissions: ALL_PERMISSIONS, defaults: ROLE_DEFAULT_PERMISSIONS });
});

router.get('/performance', authMiddleware, requireRole(['ADMIN']), async (_req, res, next) => {
  try {
    const employees = await prisma.user.findMany({ where: { active: true }, include: { assignedOrders: { select: { status: true, finalTotal: true }, take: 1000 } } });
    res.json(employees.map((emp) => {
      const ordersCompleted = emp.assignedOrders.filter((o) => o.status === 'ENTREGUE' || o.status === 'PRONTO').length;
      const totalProduced = emp.assignedOrders.reduce((sum, o) => sum + o.finalTotal, 0);
      return { id: emp.id, name: emp.name, role: emp.role, avatarUrl: emp.avatarUrl, ordersCompleted, totalProduced, estimatedCommission: totalProduced * 0.08 };
    }));
  } catch (err) { next(err); }
});

router.get('/', authMiddleware, requireRole(['ADMIN']), async (_req, res, next) => {
  try {
    const users = await prisma.user.findMany({
      select: { id: true, name: true, username: true, email: true, role: true, phone: true, avatarUrl: true, active: true, permissions: true, createdAt: true },
      orderBy: [{ active: 'desc' }, { name: 'asc' }], take: 200,
    });
    res.json(users.map(serializeUser));
  } catch (err) { next(err); }
});

router.post('/', authMiddleware, requireRole(['ADMIN']), async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const data = createUserSchema.parse(req.body);
    const permissions = data.role === 'ADMIN' ? [...ALL_PERMISSIONS] : Array.from(new Set(['DASHBOARD_VIEW', ...(data.permissions ?? ROLE_DEFAULT_PERMISSIONS[data.role]).filter((item) => item !== 'TEAM_MANAGE')]));
    const passwordHash = await bcrypt.hash(data.password, 12);
    const user = await prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: { name: data.name, username: data.username, email: data.email, passwordHash, role: data.role, phone: data.phone || null, permissions: JSON.stringify(permissions), active: true },
        select: { id: true, name: true, username: true, email: true, role: true, phone: true, avatarUrl: true, active: true, permissions: true, createdAt: true },
      });
      await tx.auditLog.create({ data: { userId: req.user!.id, action: 'CREATE_USER', resource: 'User', resourceId: created.id, detailsJson: JSON.stringify({ email: created.email, role: created.role, permissions }) } });
      return created;
    });
    res.status(201).json(serializeUser(user));
  } catch (err: any) { if (err?.code === 'P2002') { res.status(409).json({ error: 'E-mail ou nome de usuário já está em uso.' }); return; } next(err); }
});

router.put('/:id', authMiddleware, requireRole(['ADMIN']), async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const id = String(req.params.id);
    const data = updateUserSchema.parse(req.body);
    if (id === req.user!.id && (data.active === false || (data.role && data.role !== 'ADMIN'))) {
      res.status(400).json({ error: 'Você não pode desativar ou remover seu próprio acesso de administrador.' }); return;
    }
    const current = await prisma.user.findUnique({ where: { id } });
    if (!current) { res.status(404).json({ error: 'Usuário não encontrado.' }); return; }
    const nextRole = data.role ?? current.role;
    const permissions = nextRole === 'ADMIN' ? [...ALL_PERMISSIONS] : Array.from(new Set(['DASHBOARD_VIEW', ...(data.permissions ?? parsePermissions(current.permissions)).filter((item) => item !== 'TEAM_MANAGE')]));
    const passwordHash = data.password ? await bcrypt.hash(data.password, 12) : undefined;
    const user = await prisma.$transaction(async (tx) => {
      const updated = await tx.user.update({
        where: { id },
        data: { name: data.name, username: data.username, email: data.email, role: data.role, phone: data.phone === '' ? null : data.phone, active: data.active, permissions: JSON.stringify(permissions), ...(passwordHash ? { passwordHash } : {}) },
        select: { id: true, name: true, username: true, email: true, role: true, phone: true, avatarUrl: true, active: true, permissions: true, createdAt: true },
      });
      await tx.auditLog.create({ data: { userId: req.user!.id, action: 'UPDATE_USER', resource: 'User', resourceId: id, detailsJson: JSON.stringify({ role: updated.role, active: updated.active, permissions, passwordChanged: !!passwordHash }) } });
      return updated;
    });
    res.json(serializeUser(user));
  } catch (err: any) { if (err?.code === 'P2002') { res.status(409).json({ error: 'E-mail ou nome de usuário já está em uso.' }); return; } next(err); }
});

router.delete('/:id', authMiddleware, requireRole(['ADMIN']), async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const id = String(req.params.id);
    if (id === req.user!.id) {
      res.status(400).json({ error: 'Você não pode excluir seu próprio usuário.' });
      return;
    }

    const targetUser = await prisma.user.findUnique({ where: { id } });
    if (!targetUser) {
      res.status(404).json({ error: 'Usuário não encontrado.' });
      return;
    }

    if (targetUser.role === 'ADMIN') {
      const adminCount = await prisma.user.count({ where: { role: 'ADMIN' } });
      if (adminCount <= 1) {
        res.status(400).json({ error: 'Não é possível excluir o único administrador do sistema.' });
        return;
      }
    }

    await prisma.$transaction(async (tx) => {
      await tx.serviceOrder.updateMany({
        where: { employeeId: id },
        data: { employeeId: null },
      });

      await tx.serviceOrderStatusHistory.updateMany({
        where: { changedById: id },
        data: { changedById: null },
      });

      await tx.auditLog.updateMany({
        where: { userId: id },
        data: { userId: null },
      });

      await tx.passwordResetToken.deleteMany({
        where: { userId: id },
      });

      await tx.user.delete({
        where: { id },
      });

      await tx.auditLog.create({
        data: {
          userId: req.user!.id,
          action: 'DELETE_USER',
          resource: 'User',
          resourceId: id,
          detailsJson: JSON.stringify({
            name: targetUser.name,
            email: targetUser.email,
            username: targetUser.username,
            role: targetUser.role,
          }),
        },
      });
    });

    res.json({ message: 'Usuário excluído com sucesso.' });
  } catch (err) {
    next(err);
  }
});

export default router;
