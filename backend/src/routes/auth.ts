import { createHash, randomBytes } from 'node:crypto';
import { Router, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { prisma } from '../prisma';
import { authMiddleware, AuthenticatedRequest } from '../middlewares/auth';
import { env } from '../config';
import { ALL_PERMISSIONS, parsePermissions } from '../permissions';

const router = Router();
const usernameSchema = z.string().trim().toLowerCase().min(3).max(40).regex(/^[a-z0-9._-]+$/, 'Use apenas letras minúsculas, números, ponto, hífen ou sublinhado');
const passwordSchema = z.string().min(12, 'A senha deve conter pelo menos 12 caracteres').max(128);
const loginSchema = z.object({ identifier: z.string().trim().min(3).max(254), password: z.string().min(8).max(128) });
const forgotSchema = z.object({ identifier: z.string().trim().min(3).max(254) });
const resetSchema = z.object({ token: z.string().min(40).max(200), password: passwordSchema });
const profileSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  username: usernameSchema.optional(),
  email: z.string().trim().email().transform((value) => value.toLowerCase()).optional(),
  phone: z.string().trim().max(30).optional(),
  currentPassword: z.string().min(8).max(128).optional(),
  newPassword: passwordSchema.optional(),
});

function permissionsFor(user: { role: string; permissions: string }) {
  return user.role === 'ADMIN' ? [...ALL_PERMISSIONS] : parsePermissions(user.permissions);
}
function publicUser(user: { id: string; name: string; username: string; email: string; role: string; avatarUrl: string | null; phone: string | null; permissions: string }) {
  return { id: user.id, name: user.name, username: user.username, email: user.email, role: user.role, avatarUrl: user.avatarUrl, phone: user.phone, permissions: permissionsFor(user) };
}
function signToken(user: { id: string; email: string; name: string; role: string; permissions: string }) {
  return jwt.sign({ email: user.email, name: user.name, role: user.role, permissions: permissionsFor(user) }, env.JWT_SECRET, { subject: user.id, expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions['expiresIn'], algorithm: 'HS256', issuer: 'primo-jato-api', audience: 'primo-jato-web' });
}
function tokenHash(token: string) { return createHash('sha256').update(token).digest('hex'); }

async function sendPasswordResetEmail(email: string, name: string, resetUrl: string) {
  if (!env.RESEND_API_KEY || !env.EMAIL_FROM) return false;
  const safeName = name.replace(/[<>&"']/g, '');
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: env.EMAIL_FROM, to: [email], subject: 'Redefinição de senha — Primo Jato', html: `<p>Olá, ${safeName}.</p><p>Recebemos uma solicitação para redefinir sua senha.</p><p><a href="${resetUrl}">Criar nova senha</a></p><p>O link expira em ${env.PASSWORD_RESET_MINUTES} minutos e só pode ser usado uma vez. Se não foi você, ignore esta mensagem.</p>` }),
  });
  return response.ok;
}

router.post('/login', async (req, res, next) => {
  try {
    const { identifier, password } = loginSchema.parse(req.body);
    const normalized = identifier.toLowerCase();
    const user = await prisma.user.findFirst({ where: { OR: [{ email: normalized }, { username: normalized }] } });
    const passwordMatches = user ? await bcrypt.compare(password, user.passwordHash) : await bcrypt.compare(password, '$2b$12$Gkc4f5QwYz7p5g6l7kKfbeZb0dVyVCT7ePdJgTFIFpZ76rM9Pzj2a');
    if (!user || !user.active || !passwordMatches) { res.status(401).json({ error: 'Usuário/e-mail ou senha incorretos.' }); return; }
    const token = signToken(user);
    await prisma.auditLog.create({ data: { userId: user.id, action: 'LOGIN', resource: 'User', resourceId: user.id, ipAddress: req.ip || null } });
    res.json({ token, user: publicUser(user) });
  } catch (err) { next(err); }
});

router.post('/forgot-password', async (req, res, next) => {
  try {
    const { identifier } = forgotSchema.parse(req.body);
    const normalized = identifier.toLowerCase();
    const message = 'Se o usuário estiver cadastrado e ativo, enviaremos as instruções de recuperação.';
    const user = await prisma.user.findFirst({ where: { active: true, OR: [{ email: normalized }, { username: normalized }] } });
    if (!user) { res.json({ message }); return; }
    const plainToken = randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + env.PASSWORD_RESET_MINUTES * 60_000);
    const reset = await prisma.$transaction(async (tx) => {
      await tx.passwordResetToken.updateMany({ where: { userId: user.id, usedAt: null }, data: { usedAt: new Date() } });
      return tx.passwordResetToken.create({ data: { userId: user.id, tokenHash: tokenHash(plainToken), expiresAt, requestIp: req.ip || null } });
    });
    const resetUrl = `${env.FRONTEND_URL.replace(/\/$/, '')}/reset-password?token=${plainToken}`;
    const sent = await sendPasswordResetEmail(user.email, user.name, resetUrl);
    if (!sent && !(env.NODE_ENV !== 'production' && env.PASSWORD_RESET_DEBUG)) {
      await prisma.passwordResetToken.delete({ where: { id: reset.id } });
      console.error('O serviço de e-mail de recuperação não está configurado ou recusou o envio.');
    }
    res.json({ message, ...(env.NODE_ENV !== 'production' && env.PASSWORD_RESET_DEBUG ? { debugResetUrl: resetUrl } : {}) });
  } catch (err) { next(err); }
});

router.post('/reset-password', async (req, res, next) => {
  try {
    const { token, password } = resetSchema.parse(req.body);
    const reset = await prisma.passwordResetToken.findUnique({ where: { tokenHash: tokenHash(token) }, include: { user: true } });
    if (!reset || reset.usedAt || reset.expiresAt <= new Date() || !reset.user.active) { res.status(400).json({ error: 'Link inválido ou expirado. Solicite uma nova recuperação.' }); return; }
    const passwordHash = await bcrypt.hash(password, 12);
    await prisma.$transaction(async (tx) => {
      await tx.user.update({ where: { id: reset.userId }, data: { passwordHash } });
      await tx.passwordResetToken.updateMany({ where: { userId: reset.userId, usedAt: null }, data: { usedAt: new Date() } });
      await tx.auditLog.create({ data: { userId: reset.userId, action: 'PASSWORD_RESET', resource: 'User', resourceId: reset.userId, ipAddress: req.ip || null } });
    });
    res.json({ message: 'Senha redefinida com sucesso. Você já pode entrar.' });
  } catch (err) { next(err); }
});

router.get('/me', authMiddleware, async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.user!.id } });
    if (!user || !user.active) { res.status(404).json({ error: 'Usuário não encontrado' }); return; }
    res.json(publicUser(user));
  } catch (err) { next(err); }
});

router.patch('/me', authMiddleware, async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const data = profileSchema.parse(req.body);
    const user = await prisma.user.findUnique({ where: { id: req.user!.id } });
    if (!user || !user.active) { res.status(404).json({ error: 'Usuário não encontrado' }); return; }
    const sensitiveChange = data.username !== undefined || data.email !== undefined || data.newPassword !== undefined;
    if (sensitiveChange && (!data.currentPassword || !(await bcrypt.compare(data.currentPassword, user.passwordHash)))) { res.status(400).json({ error: 'Informe corretamente sua senha atual para alterar os dados de acesso.' }); return; }
    const passwordHash = data.newPassword ? await bcrypt.hash(data.newPassword, 12) : undefined;
    const updated = await prisma.$transaction(async (tx) => {
      const result = await tx.user.update({ where: { id: user.id }, data: { name: data.name, username: data.username, email: data.email, phone: data.phone === '' ? null : data.phone, ...(passwordHash ? { passwordHash } : {}) } });
      await tx.auditLog.create({ data: { userId: user.id, action: 'UPDATE_OWN_PROFILE', resource: 'User', resourceId: user.id, detailsJson: JSON.stringify({ nameChanged: data.name !== undefined, usernameChanged: data.username !== undefined, emailChanged: data.email !== undefined, passwordChanged: !!passwordHash }) } });
      return result;
    });
    res.json({ token: signToken(updated), user: publicUser(updated) });
  } catch (err: any) {
    if (err?.code === 'P2002') { res.status(409).json({ error: 'E-mail ou nome de usuário já está em uso.' }); return; }
    next(err);
  }
});

export default router;
