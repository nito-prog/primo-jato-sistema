import express from 'express';
import cors from 'cors';
import { corsOrigins, env } from './config';
import authRoutes from './routes/auth';
import customerRoutes from './routes/customers';
import vehicleRoutes from './routes/vehicles';
import serviceRoutes from './routes/services';
import orderRoutes from './routes/orders';
import kanbanRoutes from './routes/kanban';
import loyaltyRoutes from './routes/loyalty';
import whatsappRoutes from './routes/whatsapp';
import printingRoutes from './routes/printing';
import platesRoutes from './routes/plates';
import reportsRoutes from './routes/reports';
import teamRoutes from './routes/team';
import fiscalRoutes from './routes/fiscal';
import appointmentRoutes from './routes/appointments';
import expensesRoutes from './routes/expenses';
import billingRoutes from './routes/billing';
import quotesRoutes from './routes/quotes';
import extraServicesRoutes from './routes/extraServices';
import breakEvenRoutes from './routes/breakEven';
import installmentsRoutes from './routes/installments';
import clubRoutes from './routes/club';
import washCreditsRoutes from './routes/washCredits';
import { errorHandler } from './middlewares/errorHandler';
import { invalidateCache, shortCache } from './middlewares/cache';
import { rateLimit, securityHeaders } from './middlewares/security';
import { authMiddleware, requirePermission } from './middlewares/auth';

const app = express();
const PORT = env.PORT;

// Middlewares
app.disable('x-powered-by');
app.set('trust proxy', env.TRUST_PROXY);
app.use(securityHeaders);
app.use(cors({
  origin(origin, callback) {
    if (
      !origin ||
      corsOrigins.has(origin) ||
      /^http:\/\/(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)(:\d+)?$/.test(origin)
    ) {
      return callback(null, true);
    }
    callback(new Error('Origem não autorizada pelo CORS'));
  },
  credentials: false,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
  allowedHeaders: ['Content-Type', 'Authorization', 'Idempotency-Key'],
}));
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: false, limit: '1mb' }));
app.use('/api', rateLimit({ windowMs: 60_000, max: 180 }));
app.use('/api/auth/login', rateLimit({ windowMs: 15 * 60_000, max: 10 }));
app.use('/api/auth/forgot-password', rateLimit({ windowMs: 15 * 60_000, max: 5 }));
app.use('/api/auth/reset-password', rateLimit({ windowMs: 15 * 60_000, max: 8 }));
app.use('/api', (req, res, next) => req.method === 'GET' ? shortCache(30)(req, res, next) : invalidateCache(req, res, next));

// Healthcheck
app.get('/api/health', (req, res) => {
  res.json({
    status: 'online',
    system: 'Primo Jato – Estética Automotiva',
    timestamp: new Date().toISOString(),
  });
});

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/customers', authMiddleware, requirePermission('CUSTOMERS_MANAGE'), customerRoutes);
app.use('/api/vehicles', authMiddleware, requirePermission('CUSTOMERS_MANAGE'), vehicleRoutes);
app.use('/api/services', serviceRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/kanban', authMiddleware, requirePermission('KANBAN_MANAGE'), kanbanRoutes);
app.use('/api/loyalty', authMiddleware, requirePermission('LOYALTY_MANAGE'), loyaltyRoutes);
app.use('/api/whatsapp', authMiddleware, requirePermission('ORDERS_CREATE'), whatsappRoutes);
app.use('/api/printing', authMiddleware, requirePermission('ORDERS_CREATE'), printingRoutes);
app.use('/api/plates', authMiddleware, requirePermission('PLATES_USE'), platesRoutes);
app.use('/api/reports', authMiddleware, requirePermission('REPORTS_VIEW'), reportsRoutes);
app.use('/api/team', teamRoutes);
app.use('/api/fiscal', authMiddleware, requirePermission('FISCAL_MANAGE'), fiscalRoutes);
app.use('/api/appointments', authMiddleware, requirePermission('APPOINTMENTS_MANAGE'), appointmentRoutes);
app.use('/api/expenses', expensesRoutes);
app.use('/api/extra-services', extraServicesRoutes);
app.use('/api/break-even', breakEvenRoutes);
app.use('/api/installments', installmentsRoutes);
app.use('/api/club', clubRoutes);
app.use('/api/wash-credits', washCreditsRoutes);
app.use('/api/billing', authMiddleware, requirePermission('CUSTOMERS_MANAGE'), billingRoutes);
app.use('/api/quotes', authMiddleware, requirePermission('ORDERS_CREATE'), quotesRoutes);

// Error handling middleware
app.use(errorHandler);

// Start server (local postgres)
const server = app.listen(PORT, '0.0.0.0', () => {
  console.log(`🚗 Primo Jato Backend Server rodando com sucesso na porta ${PORT}`);
  console.log(`📡 Healthcheck disponível em: http://localhost:${PORT}/api/health`);
});

async function shutdown(signal: string) {
  console.log(`${signal}: encerrando servidor...`);
  server.close(async () => {
    const { prisma } = await import('./prisma');
    await prisma.$disconnect();
    process.exit(0);
  });
}
process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));

export default app;
