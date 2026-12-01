import { Request, Response, NextFunction } from 'express';
import { Prisma } from '@prisma/client';
import { ZodError } from 'zod';

export function errorHandler(err: any, req: Request, res: Response, next: NextFunction) {
  if (res.headersSent) return next(err);
  let statusCode = err.statusCode || 500;
  let message = 'Erro interno no servidor do Primo Jato';
  let details: unknown;
  if (err instanceof ZodError) {
    statusCode = 400;
    const fieldErrors = err.flatten().fieldErrors;
    const errorDetails = Object.entries(fieldErrors)
      .map(([field, errors]) => `${field}: ${(errors as string[]).join(', ')}`)
      .join('; ');
    message = errorDetails ? `Dados inválidos (${errorDetails})` : 'Dados inválidos';
    details = fieldErrors;
  } else if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') {
      statusCode = 409;
      const target = Array.isArray(err.meta?.target) ? err.meta.target.join(', ') : (err.meta?.target || '');
      message = target ? `Este registro já existe (campo duplicado: ${target}).` : 'Este registro já existe.';
    } else if (err.code === 'P2025') {
      statusCode = 404;
      message = 'Registro não encontrado.';
    }
  } else if (statusCode < 500 && err.message) message = err.message;
  if (statusCode >= 500) console.error('Erro interno:', err);

  res.status(statusCode).json({
    error: message,
    details: details ?? (process.env.NODE_ENV === 'development' ? err.stack : undefined),
  });
}
