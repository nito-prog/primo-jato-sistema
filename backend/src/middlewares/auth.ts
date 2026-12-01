import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config';

export interface AuthenticatedRequest extends Request {
  user?: {
    id: string;
    email: string;
    role: string;
    name: string;
    permissions: string[];
  };
}

export function authMiddleware(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Token de autenticação não fornecido ou inválido' });
    return;
  }

  const token = authHeader.split(' ')[1];
  try {
    const decoded = jwt.verify(token, env.JWT_SECRET, {
      algorithms: ['HS256'],
      issuer: 'primo-jato-api',
      audience: 'primo-jato-web',
    });
    if (typeof decoded === 'string' || !decoded.sub || !decoded.email || !decoded.role) throw new Error('Payload inválido');
    req.user = {
      id: decoded.sub, email: String(decoded.email), role: String(decoded.role),
      name: String(decoded.name ?? ''),
      permissions: Array.isArray(decoded.permissions) ? decoded.permissions.map(String) : [],
    };
    next();
  } catch (err) {
    res.status(401).json({ error: 'Sessão expirada ou token inválido. Faça login novamente.' });
  }
}

export function requirePermission(permission: string) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) { res.status(401).json({ error: 'Não autenticado' }); return; }
    if (req.user.role !== 'ADMIN' && !req.user.permissions.includes(permission)) {
      res.status(403).json({ error: 'Seu usuário não possui permissão para esta função.' });
      return;
    }
    next();
  };
}

export function requireRole(allowedRoles: string[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Não autenticado' });
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      res.status(403).json({
        error: `Acesso negado. Ação permitida apenas para os papéis: ${allowedRoles.join(', ')}`,
      });
      return;
    }

    next();
  };
}
