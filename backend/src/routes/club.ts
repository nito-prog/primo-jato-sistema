import { Router, Response } from 'express';
import { randomUUID } from 'crypto';
import { prisma } from '../prisma';
import { authMiddleware, AuthenticatedRequest } from '../middlewares/auth';

const router = Router();

export type ClubVehicleSize = 'carro_pequeno' | 'suv' | 'pickup';
export type ClubWashType = 'simples' | 'cera_blend';
export type ClubSubscriptionStatus =
  | 'ativa'
  | 'pausada'
  | 'cancelada'
  | 'inadimplente';
export type ClubPaymentMethod = 'pix' | 'cartao';
export type ClubPaymentStatus = 'pendente' | 'pago' | 'atrasado';

let clubTablesEnsured = false;
let clubTablesPromise: Promise<void> | null = null;
let syncClubPromise: Promise<number> | null = null;

function normalizePlate(raw: string): string {
  return String(raw || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .trim();
}

function cleanPhone(raw: string): string {
  return String(raw || '').replace(/\D/g, '');
}

function formatCompetencia(d: Date): string {
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const y = d.getFullYear();
  return `${m}/${y}`;
}

function clampDueDay(day: number): number {
  if (!Number.isFinite(day)) return 10;
  return Math.min(28, Math.max(1, Math.round(day)));
}

/**
 * Calcula o próximo início de ciclo mensal a partir do início atual e do dia_vencimento (1..28).
 * Regra: o ciclo começa no dia do primeiro pagamento e renova a cada mês no dia de vencimento.
 */
function computeNextCycleStart(currentCycleStart: Date, diaVencimento: number): Date {
  const dueDay = clampDueDay(diaVencimento);
  const y = currentCycleStart.getFullYear();
  const m = currentCycleStart.getMonth();
  const d = currentCycleStart.getDate();

  // Se o dia de vencimento ainda vai acontecer neste mesmo mês com pelo menos 20 dias de ciclo
  if (dueDay > d && dueDay - d >= 20) {
    return new Date(y, m, dueDay, 0, 0, 0, 0);
  }
  return new Date(y, m + 1, dueDay, 0, 0, 0, 0);
}

function computeCycleEndFromNextStart(nextStart: Date): Date {
  return new Date(
    nextStart.getFullYear(),
    nextStart.getMonth(),
    nextStart.getDate() - 1,
    23,
    59,
    59,
    999
  );
}

function getPlanPriceForSize(plan: any, porte: ClubVehicleSize): number {
  if (porte === 'suv') return Number(plan.preco_suv || 0);
  if (porte === 'pickup') return Number(plan.preco_pickup || 0);
  return Number(plan.preco_carro_pequeno || 0);
}

export async function ensureClubTables(): Promise<void> {
  if (clubTablesEnsured) return;
  if (clubTablesPromise) return clubTablesPromise;

  clubTablesPromise = (async () => {
    try {
      await runEnsureClubTables();
      clubTablesEnsured = true;
    } finally {
      clubTablesPromise = null;
    }
  })();

  return clubTablesPromise;
}

async function runEnsureClubTables(): Promise<void> {

  // 0. Tabela de configurações gerais do Clube
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "clube_config" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "dias_tolerancia_inadimplencia" INTEGER NOT NULL DEFAULT 3,
      "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // 1. clube_planos
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "clube_planos" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "nome" TEXT NOT NULL,
      "lavagens_por_mes" INTEGER NOT NULL DEFAULT 2,
      "tipo_lavagem" TEXT NOT NULL DEFAULT 'simples',
      "preco_carro_pequeno" DOUBLE PRECISION NOT NULL DEFAULT 0,
      "preco_suv" DOUBLE PRECISION NOT NULL DEFAULT 0,
      "preco_pickup" DOUBLE PRECISION NOT NULL DEFAULT 0,
      "ativo" BOOLEAN NOT NULL DEFAULT true,
      "ordem" INTEGER NOT NULL DEFAULT 0,
      "descricao" TEXT,
      "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // 2. clube_clientes
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "clube_clientes" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "nome" TEXT NOT NULL,
      "whatsapp" TEXT NOT NULL,
      "email" TEXT,
      "cpf" TEXT,
      "data_cadastro" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "observacoes" TEXT,
      "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // 3. clube_veiculos
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "clube_veiculos" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "cliente_id" TEXT NOT NULL REFERENCES "clube_clientes"("id") ON DELETE CASCADE,
      "placa" TEXT NOT NULL UNIQUE,
      "modelo" TEXT NOT NULL,
      "cor" TEXT NOT NULL DEFAULT '',
      "porte" TEXT NOT NULL DEFAULT 'carro_pequeno',
      "foto_url" TEXT,
      "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // 4. clube_assinaturas
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "clube_assinaturas" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "cliente_id" TEXT NOT NULL REFERENCES "clube_clientes"("id") ON DELETE CASCADE,
      "veiculo_id" TEXT NOT NULL REFERENCES "clube_veiculos"("id") ON DELETE RESTRICT,
      "plano_id" TEXT NOT NULL REFERENCES "clube_planos"("id") ON DELETE RESTRICT,
      "valor_mensal" DOUBLE PRECISION NOT NULL DEFAULT 0,
      "dia_vencimento" INTEGER NOT NULL DEFAULT 10,
      "data_inicio" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "ciclo_inicio" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "ciclo_fim" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "status" TEXT NOT NULL DEFAULT 'ativa',
      "cancelamento_agendado" BOOLEAN NOT NULL DEFAULT false,
      "data_cancelamento" TIMESTAMP(3),
      "motivo_cancelamento" TEXT,
      "proximo_plano_id" TEXT,
      "proximo_veiculo_id" TEXT,
      "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // 5. clube_pagamentos
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "clube_pagamentos" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "assinatura_id" TEXT NOT NULL REFERENCES "clube_assinaturas"("id") ON DELETE CASCADE,
      "competencia" TEXT NOT NULL,
      "ciclo_inicio" TIMESTAMP(3),
      "ciclo_fim" TIMESTAMP(3),
      "valor" DOUBLE PRECISION NOT NULL DEFAULT 0,
      "forma_pagamento" TEXT NOT NULL DEFAULT 'pix',
      "status" TEXT NOT NULL DEFAULT 'pendente',
      "data_vencimento" TIMESTAMP(3) NOT NULL,
      "data_pagamento" TIMESTAMP(3),
      "observacoes" TEXT,
      "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // 6. clube_usos
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "clube_usos" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "assinatura_id" TEXT NOT NULL REFERENCES "clube_assinaturas"("id") ON DELETE CASCADE,
      "data_uso" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "tipo_lavagem" TEXT NOT NULL DEFAULT 'simples',
      "registrado_por" TEXT NOT NULL DEFAULT 'Operador',
      "excecao_dia" BOOLEAN NOT NULL DEFAULT false,
      "observacoes" TEXT
    )
  `);

  // 7. clube_historico (Auditoria de trocas de plano/veículo, pausas e viradas de ciclo)
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "clube_historico" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "assinatura_id" TEXT NOT NULL REFERENCES "clube_assinaturas"("id") ON DELETE CASCADE,
      "tipo_evento" TEXT NOT NULL,
      "descricao" TEXT NOT NULL,
      "registrado_por" TEXT,
      "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // Seed da configuração padrão (3 dias de tolerância)
  const existingCfg = await prisma.$queryRawUnsafe<any[]>(
    `SELECT * FROM "clube_config" WHERE "id" = 'default'`
  );
  if (existingCfg.length === 0) {
    await prisma.$executeRawUnsafe(
      `INSERT INTO "clube_config" ("id", "dias_tolerancia_inadimplencia", "updated_at")
       VALUES ('default', 3, NOW())
       ON CONFLICT ("id") DO NOTHING`
    );
  }

  // Seed inicial dos 3 planos oficiais caso a tabela esteja vazia
  const existingPlans = await prisma.$queryRawUnsafe<any[]>(
    `SELECT COUNT(*)::int AS cnt FROM "clube_planos"`
  );
  if ((existingPlans[0]?.cnt || 0) === 0) {
    const defaultPlans = [
      {
        id: 'plano-essencial',
        nome: 'Essencial',
        lavagens_por_mes: 2,
        tipo_lavagem: 'simples',
        preco_carro_pequeno: 69.9,
        preco_suv: 89.9,
        preco_pickup: 104.9,
        ordem: 1,
        descricao: '2 lavagens simples por mês (Segunda a Quinta)',
      },
      {
        id: 'plano-plus',
        nome: 'Plus',
        lavagens_por_mes: 4,
        tipo_lavagem: 'simples',
        preco_carro_pequeno: 129.9,
        preco_suv: 159.9,
        preco_pickup: 194.9,
        ordem: 2,
        descricao: '4 lavagens simples por mês – 1 por semana (Segunda a Quinta)',
      },
      {
        id: 'plano-premium',
        nome: 'Premium',
        lavagens_por_mes: 4,
        tipo_lavagem: 'cera_blend',
        preco_carro_pequeno: 169.9,
        preco_suv: 199.9,
        preco_pickup: 239.9,
        ordem: 3,
        descricao: '4 lavagens + Cera Blend por mês – 1 por semana (Segunda a Quinta)',
      },
    ];

    for (const p of defaultPlans) {
      await prisma.$executeRawUnsafe(
        `INSERT INTO "clube_planos"
          ("id", "nome", "lavagens_por_mes", "tipo_lavagem", "preco_carro_pequeno", "preco_suv", "preco_pickup", "ativo", "ordem", "descricao", "created_at", "updated_at")
         VALUES ($1, $2, $3, $4, $5, $6, $7, true, $8, $9, NOW(), NOW())
         ON CONFLICT ("id") DO NOTHING`,
        p.id,
        p.nome,
        p.lavagens_por_mes,
        p.tipo_lavagem,
        p.preco_carro_pequeno,
        p.preco_suv,
        p.preco_pickup,
        p.ordem,
        p.descricao
      );
    }
  }
}

export async function syncClubLifecycle(): Promise<number> {
  if (syncClubPromise) return syncClubPromise;

  syncClubPromise = (async () => {
    try {
      return await runSyncClubLifecycle();
    } finally {
      syncClubPromise = null;
    }
  })();

  return syncClubPromise;
}

async function runSyncClubLifecycle(): Promise<number> {
  await ensureClubTables();

  const [cfgRow] = await prisma.$queryRawUnsafe<any[]>(
    `SELECT * FROM "clube_config" WHERE "id" = 'default'`
  );
  const toleranceDays = Number(cfgRow?.dias_tolerancia_inadimplencia ?? 3);

  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);

  // 1. Buscar todas as assinaturas não canceladas
  const activeOrPendingSubs = await prisma.$queryRawUnsafe<any[]>(
    `SELECT a.*, v."porte" AS veiculo_porte, p."nome" AS plano_nome
     FROM "clube_assinaturas" a
     JOIN "clube_veiculos" v ON v."id" = a."veiculo_id"
     JOIN "clube_planos" p ON p."id" = a."plano_id"
     WHERE a."status" <> 'cancelada'`
  );

  for (const sub of activeOrPendingSubs) {
    if (sub.status === 'pausada') {
      continue;
    }

    let cicloInicio = new Date(sub.ciclo_inicio);
    let cicloFim = new Date(sub.ciclo_fim);
    const diaVenc = clampDueDay(Number(sub.dia_vencimento || 10));

    // Verificar virada(s) de ciclo
    if (now.getTime() > cicloFim.getTime()) {
      // Regra 6: Se estava com cancelamento agendado p/ fim do ciclo pago, encerra agora sem gerar novo boleto
      if (sub.cancelamento_agendado) {
        await prisma.$executeRawUnsafe(
          `UPDATE "clube_assinaturas"
           SET "status" = 'cancelada', "cancelamento_agendado" = false, "updated_at" = NOW()
           WHERE "id" = $1`,
          sub.id
        );
        await prisma.$executeRawUnsafe(
          `INSERT INTO "clube_historico" ("id", "assinatura_id", "tipo_evento", "descricao", "registrado_por", "created_at")
           VALUES ($1, $2, 'CANCELAMENTO', 'Ciclo pago encerrado: assinatura finalizada como cancelada.', 'Sistema', NOW())`,
          randomUUID(),
          sub.id
        );
        continue;
      }

      // Avançar o ciclo até alcançar a data atual
      let currentPlanId = sub.plano_id;
      let currentVehicleId = sub.veiculo_id;
      let currentValorMensal = Number(sub.valor_mensal || 0);
      let currentPorte: ClubVehicleSize = sub.veiculo_porte;

      // Buscar último meio de pagamento usado
      const lastPayRows = await prisma.$queryRawUnsafe<any[]>(
        `SELECT "forma_pagamento" FROM "clube_pagamentos"
         WHERE "assinatura_id" = $1
         ORDER BY "data_vencimento" DESC LIMIT 1`,
        sub.id
      );
      const defaultPayMethod = lastPayRows[0]?.forma_pagamento || 'pix';

      let guard = 0;
      while (now.getTime() > cicloFim.getTime() && guard < 24) {
        const newStart = new Date(
          cicloFim.getFullYear(),
          cicloFim.getMonth(),
          cicloFim.getDate() + 1,
          0,
          0,
          0,
          0
        );
        const nextStart = computeNextCycleStart(newStart, diaVenc);
        const newEnd = computeCycleEndFromNextStart(nextStart);

        cicloInicio = newStart;
        cicloFim = newEnd;

        // Regra 7: Aplicar troca agendada de veículo ou plano na virada do ciclo
        if (sub.proximo_veiculo_id || sub.proximo_plano_id) {
          if (sub.proximo_veiculo_id) {
            const [newVeh] = await prisma.$queryRawUnsafe<any[]>(
              `SELECT * FROM "clube_veiculos" WHERE "id" = $1`,
              sub.proximo_veiculo_id
            );
            if (newVeh) {
              currentVehicleId = newVeh.id;
              currentPorte = newVeh.porte;
              await prisma.$executeRawUnsafe(
                `INSERT INTO "clube_historico" ("id", "assinatura_id", "tipo_evento", "descricao", "registrado_por", "created_at")
                 VALUES ($1, $2, 'TROCA_VEICULO_APLICADA', $3, 'Sistema', NOW())`,
                randomUUID(),
                sub.id,
                `Troca de veículo efetivada na virada do ciclo para ${newVeh.modelo} (${newVeh.placa}).`
              );
            }
          }

          const targetPlanId = sub.proximo_plano_id || currentPlanId;
          const [targetPlan] = await prisma.$queryRawUnsafe<any[]>(
            `SELECT * FROM "clube_planos" WHERE "id" = $1`,
            targetPlanId
          );
          if (targetPlan) {
            currentPlanId = targetPlan.id;
            currentValorMensal = getPlanPriceForSize(targetPlan, currentPorte);
            if (sub.proximo_plano_id) {
              await prisma.$executeRawUnsafe(
                `INSERT INTO "clube_historico" ("id", "assinatura_id", "tipo_evento", "descricao", "registrado_por", "created_at")
                 VALUES ($1, $2, 'TROCA_PLANO_APLICADA', $3, 'Sistema', NOW())`,
                randomUUID(),
                sub.id,
                `Troca de plano efetivada na virada do ciclo para ${targetPlan.nome} (R$ ${currentValorMensal.toFixed(2)}).`
              );
            }
          }

          sub.proximo_plano_id = null;
          sub.proximo_veiculo_id = null;
        }

        // Gerar pagamento pendente do novo ciclo (se ainda não existir para este ciclo)
        const comp = formatCompetencia(cicloInicio);
        const existingCyclePay = await prisma.$queryRawUnsafe<any[]>(
          `SELECT "id" FROM "clube_pagamentos"
           WHERE "assinatura_id" = $1
             AND ("competencia" = $2 OR DATE("data_vencimento") = DATE($3))
           LIMIT 1`,
          sub.id,
          comp,
          cicloInicio
        );

        if (existingCyclePay.length === 0) {
          await prisma.$executeRawUnsafe(
            `INSERT INTO "clube_pagamentos"
              ("id", "assinatura_id", "competencia", "ciclo_inicio", "ciclo_fim", "valor", "forma_pagamento", "status", "data_vencimento", "created_at")
             VALUES ($1, $2, $3, $4, $5, $6, $7, 'pendente', $8, NOW())`,
            randomUUID(),
            sub.id,
            comp,
            cicloInicio,
            cicloFim,
            currentValorMensal,
            defaultPayMethod,
            cicloInicio
          );
        }

        guard++;
      }

      await prisma.$executeRawUnsafe(
        `UPDATE "clube_assinaturas"
         SET "ciclo_inicio" = $1,
             "ciclo_fim" = $2,
             "plano_id" = $3,
             "veiculo_id" = $4,
             "valor_mensal" = $5,
             "proximo_plano_id" = NULL,
             "proximo_veiculo_id" = NULL,
             "updated_at" = NOW()
         WHERE "id" = $6`,
        cicloInicio,
        cicloFim,
        currentPlanId,
        currentVehicleId,
        currentValorMensal,
        sub.id
      );
    }
  }

  // 2. Atualizar pagamentos vencidos ('pendente' -> 'atrasado')
  await prisma.$executeRawUnsafe(
    `UPDATE "clube_pagamentos"
     SET "status" = 'atrasado'
     WHERE "status" = 'pendente'
       AND DATE("data_vencimento") < DATE($1)`,
    todayStart
  );

  // 3. Reavaliar status 'ativa' vs 'inadimplente' conforme pagamento do ciclo e dias de tolerância
  const subsAfterRoll = await prisma.$queryRawUnsafe<any[]>(
    `SELECT * FROM "clube_assinaturas" WHERE "status" NOT IN ('cancelada', 'pausada')`
  );

  for (const sub of subsAfterRoll) {
    const openPays = await prisma.$queryRawUnsafe<any[]>(
      `SELECT * FROM "clube_pagamentos"
       WHERE "assinatura_id" = $1 AND "status" <> 'pago'
       ORDER BY "data_vencimento" ASC`,
      sub.id
    );

    if (openPays.length === 0) {
      // Todos os pagamentos estão quitados -> assinatura ativa!
      if (sub.status !== 'ativa') {
        await prisma.$executeRawUnsafe(
          `UPDATE "clube_assinaturas" SET "status" = 'ativa', "updated_at" = NOW() WHERE "id" = $1`,
          sub.id
        );
      }
    } else {
      // Existe pagamento em aberto: verificar se ultrapassou os dias de tolerância após vencimento
      const oldestUnpaid = openPays[0];
      const due = new Date(oldestUnpaid.data_vencimento);
      const toleranceLimit = new Date(
        due.getFullYear(),
        due.getMonth(),
        due.getDate() + toleranceDays,
        23,
        59,
        59,
        999
      );

      if (now.getTime() > toleranceLimit.getTime()) {
        if (sub.status !== 'inadimplente') {
          await prisma.$executeRawUnsafe(
            `UPDATE "clube_assinaturas" SET "status" = 'inadimplente', "updated_at" = NOW() WHERE "id" = $1`,
            sub.id
          );
        }
      }
    }
  }

  return toleranceDays;
}

/**
 * Monta o objeto enriquecido de uma assinatura (com saldo do ciclo atual, status do pagamento do ciclo e alertas)
 */
async function hydrateSubscriptions(whereSql = '', params: any[] = []): Promise<any[]> {
  const toleranceDays = await syncClubLifecycle();

  const rows = await prisma.$queryRawUnsafe<any[]>(
    `SELECT
       a.*,
       c."nome" AS cliente_nome,
       c."whatsapp" AS cliente_whatsapp,
       c."email" AS cliente_email,
       c."cpf" AS cliente_cpf,
       c."data_cadastro" AS cliente_data_cadastro,
       c."observacoes" AS cliente_observacoes,
       v."placa" AS veiculo_placa,
       v."modelo" AS veiculo_modelo,
       v."cor" AS veiculo_cor,
       v."porte" AS veiculo_porte,
       v."foto_url" AS veiculo_foto_url,
       p."nome" AS plano_nome,
       p."lavagens_por_mes" AS plano_lavagens_por_mes,
       p."tipo_lavagem" AS plano_tipo_lavagem,
       pp."nome" AS proximo_plano_nome,
       pv."placa" AS proximo_veiculo_placa,
       pv."modelo" AS proximo_veiculo_modelo
     FROM "clube_assinaturas" a
     JOIN "clube_clientes" c ON c."id" = a."cliente_id"
     JOIN "clube_veiculos" v ON v."id" = a."veiculo_id"
     JOIN "clube_planos" p ON p."id" = a."plano_id"
     LEFT JOIN "clube_planos" pp ON pp."id" = a."proximo_plano_id"
     LEFT JOIN "clube_veiculos" pv ON pv."id" = a."proximo_veiculo_id"
     ${whereSql}
     ORDER BY a."created_at" DESC`,
    ...params
  );

  if (rows.length === 0) return [];

  const subIds = rows.map((r) => r.id);
  const placeholders = subIds.map((_, i) => `$${i + 1}`).join(', ');

  const [allUsages, allPayments] = await Promise.all([
    prisma.$queryRawUnsafe<any[]>(
      `SELECT * FROM "clube_usos" WHERE "assinatura_id" IN (${placeholders}) ORDER BY "data_uso" DESC`,
      ...subIds
    ),
    prisma.$queryRawUnsafe<any[]>(
      `SELECT * FROM "clube_pagamentos" WHERE "assinatura_id" IN (${placeholders}) ORDER BY "data_vencimento" DESC`,
      ...subIds
    ),
  ]);

  const now = new Date();
  const jsDay = now.getDay(); // 0=Dom, 1=Seg .. 4=Qui, 5=Sex, 6=Sab
  const isValidWashWeekday = jsDay >= 1 && jsDay <= 4;

  return rows.map((r) => {
    const cStart = new Date(r.ciclo_inicio).getTime();
    const cEnd = new Date(r.ciclo_fim).getTime();

    const subUsages = allUsages.filter((u) => u.assinatura_id === r.id);
    const cycleUsages = subUsages.filter((u) => {
      const t = new Date(u.data_uso).getTime();
      return t >= cStart && t <= cEnd;
    });

    const subPayments = allPayments.filter((pay) => pay.assinatura_id === r.id);
    const currentComp = formatCompetencia(new Date(r.ciclo_inicio));
    const currentCyclePayment =
      subPayments.find((pay) => {
        if (pay.ciclo_inicio) {
          return Math.abs(new Date(pay.ciclo_inicio).getTime() - cStart) < 86_400_000 * 2;
        }
        return pay.competencia === currentComp;
      }) || subPayments[0] || null;

    const hasUnpaidOpenPayment = subPayments.some((pay) => pay.status !== 'pago');
    const currentCyclePaid = currentCyclePayment
      ? currentCyclePayment.status === 'pago' && !hasUnpaidOpenPayment
      : false;

    const totalPlanWashes = Number(r.plano_lavagens_por_mes || 0);
    const usedInCycle = cycleUsages.length;
    const remainingInCycle = Math.max(0, totalPlanWashes - usedInCycle);

    // Próximo vencimento (pagamento em aberto mais antigo, ou início do próximo ciclo)
    const openPaymentsAsc = [...subPayments]
      .filter((pay) => pay.status !== 'pago')
      .sort((a, b) => new Date(a.data_vencimento).getTime() - new Date(b.data_vencimento).getTime());

    const nextRenewalDate = new Date(cEnd + 1);
    const nextDueDate = openPaymentsAsc[0]
      ? new Date(openPaymentsAsc[0].data_vencimento)
      : nextRenewalDate;

    const canWashReason = (() => {
      if (r.status === 'cancelada') return 'Assinatura cancelada.';
      if (r.status === 'pausada') return 'Assinatura pausada.';
      if (r.status === 'inadimplente')
        return 'Assinatura inadimplente! Regularize o pagamento para liberar lavagens.';
      if (!currentCyclePaid)
        return 'Pagamento antecipado pendente! Confirme o pagamento do ciclo atual para liberar lavagens.';
      if (remainingInCycle <= 0)
        return `Saldo esgotado neste ciclo (${usedInCycle} de ${totalPlanWashes} lavagens já utilizadas).`;
      return null;
    })();

    const statusExibicao =
      r.status === 'ativa' && !currentCyclePaid ? 'aguardando_pagamento' : r.status;

    return {
      ...r,
      status_exibicao: statusExibicao,
      valor_mensal: Number(r.valor_mensal || 0),
      plano_lavagens_por_mes: totalPlanWashes,
      usos_no_ciclo: usedInCycle,
      saldo_disponivel: remainingInCycle,
      ciclo_pago: currentCyclePaid,
      liberada_para_uso: r.status === 'ativa' && currentCyclePaid && remainingInCycle > 0,
      motivo_bloqueio_uso: canWashReason,
      dia_semana_valido_hoje: isValidWashWeekday,
      proximo_vencimento: nextDueDate.toISOString(),
      pagamento_ciclo_atual: currentCyclePayment,
      dias_tolerancia: toleranceDays,
      usos_recentes: cycleUsages,
      total_usos_historico: subUsages.length,
    };
  });
}

// =========================================================================
// 1. CONFIGURAÇÕES & PLANOS (/api/club/config & /api/club/plans)
// =========================================================================

router.get('/config', authMiddleware, async (_req: AuthenticatedRequest, res: Response, next) => {
  try {
    await ensureClubTables();
    const [cfg] = await prisma.$queryRawUnsafe<any[]>(
      `SELECT * FROM "clube_config" WHERE "id" = 'default'`
    );
    const plans = await prisma.$queryRawUnsafe<any[]>(
      `SELECT * FROM "clube_planos" ORDER BY "ordem" ASC, "preco_carro_pequeno" ASC`
    );
    res.json({
      config: cfg || { id: 'default', dias_tolerancia_inadimplencia: 3 },
      plans,
    });
  } catch (err) {
    next(err);
  }
});

router.put('/config', authMiddleware, async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    await ensureClubTables();
    const dias = Math.max(0, Math.min(30, Number(req.body.dias_tolerancia_inadimplencia ?? 3)));
    await prisma.$executeRawUnsafe(
      `UPDATE "clube_config"
       SET "dias_tolerancia_inadimplencia" = $1, "updated_at" = NOW()
       WHERE "id" = 'default'`,
      dias
    );
    await syncClubLifecycle();
    res.json({ id: 'default', dias_tolerancia_inadimplencia: dias });
  } catch (err) {
    next(err);
  }
});

router.get('/plans', authMiddleware, async (_req: AuthenticatedRequest, res: Response, next) => {
  try {
    await ensureClubTables();
    const plans = await prisma.$queryRawUnsafe<any[]>(
      `SELECT * FROM "clube_planos" ORDER BY "ordem" ASC, "preco_carro_pequeno" ASC`
    );
    res.json(plans);
  } catch (err) {
    next(err);
  }
});

router.post('/plans', authMiddleware, async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    await ensureClubTables();
    const {
      nome,
      lavagens_por_mes,
      tipo_lavagem,
      preco_carro_pequeno,
      preco_suv,
      preco_pickup,
      descricao,
    } = req.body;

    if (!nome || !String(nome).trim()) {
      res.status(400).json({ error: 'Informe o nome do plano.' });
      return;
    }

    const id = randomUUID();
    await prisma.$executeRawUnsafe(
      `INSERT INTO "clube_planos"
        ("id", "nome", "lavagens_por_mes", "tipo_lavagem", "preco_carro_pequeno", "preco_suv", "preco_pickup", "ativo", "ordem", "descricao", "created_at", "updated_at")
       VALUES ($1, $2, $3, $4, $5, $6, $7, true, 99, $8, NOW(), NOW())`,
      id,
      String(nome).trim(),
      Math.max(1, Number(lavagens_por_mes || 2)),
      tipo_lavagem === 'cera_blend' ? 'cera_blend' : 'simples',
      Number(preco_carro_pequeno || 0),
      Number(preco_suv || 0),
      Number(preco_pickup || 0),
      descricao ? String(descricao).trim() : null
    );

    const [created] = await prisma.$queryRawUnsafe<any[]>(
      `SELECT * FROM "clube_planos" WHERE "id" = $1`,
      id
    );
    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
});

router.put('/plans/:id', authMiddleware, async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    await ensureClubTables();
    const { id } = req.params;
    const [existing] = await prisma.$queryRawUnsafe<any[]>(
      `SELECT * FROM "clube_planos" WHERE "id" = $1`,
      id
    );
    if (!existing) {
      res.status(404).json({ error: 'Plano não encontrado.' });
      return;
    }

    const nome = req.body.nome !== undefined ? String(req.body.nome).trim() : existing.nome;
    const lavagens =
      req.body.lavagens_por_mes !== undefined
        ? Math.max(1, Number(req.body.lavagens_por_mes))
        : Number(existing.lavagens_por_mes);
    const tipo =
      req.body.tipo_lavagem !== undefined
        ? req.body.tipo_lavagem === 'cera_blend'
          ? 'cera_blend'
          : 'simples'
        : existing.tipo_lavagem;
    const pSmall =
      req.body.preco_carro_pequeno !== undefined
        ? Number(req.body.preco_carro_pequeno)
        : Number(existing.preco_carro_pequeno);
    const pSuv =
      req.body.preco_suv !== undefined ? Number(req.body.preco_suv) : Number(existing.preco_suv);
    const pPickup =
      req.body.preco_pickup !== undefined
        ? Number(req.body.preco_pickup)
        : Number(existing.preco_pickup);
    const ativo = req.body.ativo !== undefined ? Boolean(req.body.ativo) : Boolean(existing.ativo);
    const descricao =
      req.body.descricao !== undefined ? req.body.descricao : existing.descricao;

    await prisma.$executeRawUnsafe(
      `UPDATE "clube_planos"
       SET "nome" = $1,
           "lavagens_por_mes" = $2,
           "tipo_lavagem" = $3,
           "preco_carro_pequeno" = $4,
           "preco_suv" = $5,
           "preco_pickup" = $6,
           "ativo" = $7,
           "descricao" = $8,
           "updated_at" = NOW()
       WHERE "id" = $9`,
      nome,
      lavagens,
      tipo,
      pSmall,
      pSuv,
      pPickup,
      ativo,
      descricao,
      id
    );

    const [updated] = await prisma.$queryRawUnsafe<any[]>(
      `SELECT * FROM "clube_planos" WHERE "id" = $1`,
      id
    );
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

// =========================================================================
// 2. DASHBOARD DO CLUBE & LEMBRETES WHATSAPP (/api/club/dashboard)
// =========================================================================

router.get('/dashboard', authMiddleware, async (_req: AuthenticatedRequest, res: Response, next) => {
  try {
    const allSubs = await hydrateSubscriptions();
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    const sevenDaysEnd = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() + 7,
      23,
      59,
      59,
      999
    );

    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
    const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);

    const activeSubs = allSubs.filter((s) => s.status === 'ativa' && s.ciclo_pago);
    const mrr = activeSubs.reduce((acc, s) => acc + Number(s.valor_mensal || 0), 0);

    const [monthPayments, monthWashes, upcomingPayments] = await Promise.all([
      prisma.$queryRawUnsafe<any[]>(
        `SELECT p.*, c."nome" AS cliente_nome, c."whatsapp" AS cliente_whatsapp, v."placa" AS veiculo_placa, v."modelo" AS veiculo_modelo, pl."nome" AS plano_nome
         FROM "clube_pagamentos" p
         JOIN "clube_assinaturas" a ON a."id" = p."assinatura_id"
         JOIN "clube_clientes" c ON c."id" = a."cliente_id"
         JOIN "clube_veiculos" v ON v."id" = a."veiculo_id"
         JOIN "clube_planos" pl ON pl."id" = a."plano_id"
         WHERE a."status" <> 'cancelada'
           AND p."data_vencimento" >= $1 AND p."data_vencimento" <= $2
         ORDER BY p."data_vencimento" ASC`,
        monthStart,
        monthEnd
      ),
      prisma.$queryRawUnsafe<any[]>(
        `SELECT COUNT(*)::int AS cnt FROM "clube_usos"
         WHERE "data_uso" >= $1 AND "data_uso" <= $2`,
        monthStart,
        monthEnd
      ),
      prisma.$queryRawUnsafe<any[]>(
        `SELECT p.*, c."nome" AS cliente_nome, c."whatsapp" AS cliente_whatsapp, v."placa" AS veiculo_placa, v."modelo" AS veiculo_modelo, pl."nome" AS plano_nome, a."status" AS assinatura_status
         FROM "clube_pagamentos" p
         JOIN "clube_assinaturas" a ON a."id" = p."assinatura_id"
         JOIN "clube_clientes" c ON c."id" = a."cliente_id"
         JOIN "clube_veiculos" v ON v."id" = a."veiculo_id"
         JOIN "clube_planos" pl ON pl."id" = a."plano_id"
         WHERE a."status" <> 'cancelada'
           AND p."status" <> 'pago'
           AND p."data_vencimento" >= $1 AND p."data_vencimento" <= $2
         ORDER BY p."data_vencimento" ASC`,
        todayStart,
        sevenDaysEnd
      ),
    ]);

    const pendingOrOverdueMonth = monthPayments.filter((p) => p.status !== 'pago');
    const pendingMonthTotal = pendingOrOverdueMonth.reduce(
      (acc, p) => acc + Number(p.valor || 0),
      0
    );

    // Assinaturas que ainda não têm pagamento gerado p/ os próximos 7 dias porque o ciclo vai virar nos próximos 7 dias
    const upcomingRollovers = allSubs
      .filter((s) => {
        if (s.status === 'cancelada' || s.status === 'pausada' || s.cancelamento_agendado) {
          return false;
        }
        const nextDue = new Date(s.proximo_vencimento);
        const alreadyListed = upcomingPayments.some((up) => up.assinatura_id === s.id);
        return (
          !alreadyListed &&
          nextDue.getTime() >= todayStart.getTime() &&
          nextDue.getTime() <= sevenDaysEnd.getTime()
        );
      })
      .map((s) => ({
        id: `next-${s.id}`,
        assinatura_id: s.id,
        cliente_nome: s.cliente_nome,
        cliente_whatsapp: s.cliente_whatsapp,
        veiculo_placa: s.veiculo_placa,
        veiculo_modelo: s.veiculo_modelo,
        plano_nome: s.plano_nome,
        valor: s.valor_mensal,
        data_vencimento: s.proximo_vencimento,
        status: 'renovacao_proxima',
      }));

    const inadimplentes = allSubs.filter(
      (s) => s.status === 'inadimplente' || (!s.ciclo_pago && s.status !== 'cancelada' && s.status !== 'pausada' && new Date(s.proximo_vencimento).getTime() < todayStart.getTime())
    );

    // Gerar central inteligente de Lembretes WhatsApp prontos p/ envio
    const reminders: any[] = [];
    const buildWaUrl = (whatsapp: string, message: string) => {
      const digits = cleanPhone(whatsapp).replace(/^0+/, '');
      const full = digits.startsWith('55') ? digits : `55${digits}`;
      return `https://wa.me/${full}?text=${encodeURIComponent(message)}`;
    };

    for (const s of allSubs) {
      if (s.status === 'cancelada' || s.status === 'pausada') continue;

      const nextDue = new Date(s.proximo_vencimento);
      const dueDayStart = new Date(
        nextDue.getFullYear(),
        nextDue.getMonth(),
        nextDue.getDate(),
        0,
        0,
        0,
        0
      );
      const diffDaysToDue = Math.round(
        (dueDayStart.getTime() - todayStart.getTime()) / 86_400_000
      );

      const cycleEndDay = new Date(s.ciclo_fim);
      const diffDaysToCycleEnd = Math.round(
        (new Date(
          cycleEndDay.getFullYear(),
          cycleEndDay.getMonth(),
          cycleEndDay.getDate()
        ).getTime() -
          todayStart.getTime()) /
          86_400_000
      );

      const valorFmt = Number(s.valor_mensal).toLocaleString('pt-BR', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });
      const dueFmt = nextDue.toLocaleDateString('pt-BR');

      // 1) 3 dias antes do vencimento (de 1 a 3 dias antes)
      if (!s.cancelamento_agendado && diffDaysToDue >= 1 && diffDaysToDue <= 3) {
        const msg = `Olá, ${s.cliente_nome}! Tudo bem? Passando para lembrar que a renovação do seu *Clube Primo Jato* (Plano ${s.plano_nome} – ${s.veiculo_modelo} placa ${s.veiculo_placa}) vence em *${dueFmt}* (R$ ${valorFmt}). O pagamento antecipado via Pix ou Cartão mantém suas lavagens e benefícios liberados sem interrupção!`;
        reminders.push({
          id: `ren-${s.id}`,
          tipo: 'RENOVACAO_3_DIAS',
          titulo: `Renovação em ${diffDaysToDue} dia(s) (${dueFmt})`,
          assinatura_id: s.id,
          cliente_nome: s.cliente_nome,
          cliente_whatsapp: s.cliente_whatsapp,
          veiculo_placa: s.veiculo_placa,
          veiculo_modelo: s.veiculo_modelo,
          plano_nome: s.plano_nome,
          mensagem: msg,
          whatsapp_url: buildWaUrl(s.cliente_whatsapp, msg),
        });
      }

      // 2) No dia do vencimento ou vencido sem pagamento
      if (!s.ciclo_pago && diffDaysToDue <= 0) {
        const msg = `Olá, ${s.cliente_nome}! Identificamos que a mensalidade do seu *Clube Primo Jato* (Plano ${s.plano_nome} – veículo ${s.veiculo_modelo} placa ${s.veiculo_placa}, valor R$ ${valorFmt}, vencimento ${dueFmt}) encontra-se pendente. Como posso te ajudar a regularizar hoje via Pix ou Cartão para liberar suas lavagens da semana?`;
        reminders.push({
          id: `pend-${s.id}`,
          tipo: 'PENDENCIA_VENCIMENTO',
          titulo:
            diffDaysToDue === 0
              ? `Vence HOJE sem pagamento (${dueFmt})`
              : `Pagamento em atraso há ${Math.abs(diffDaysToDue)} dia(s)`,
          assinatura_id: s.id,
          cliente_nome: s.cliente_nome,
          cliente_whatsapp: s.cliente_whatsapp,
          veiculo_placa: s.veiculo_placa,
          veiculo_modelo: s.veiculo_modelo,
          plano_nome: s.plano_nome,
          mensagem: msg,
          whatsapp_url: buildWaUrl(s.cliente_whatsapp, msg),
        });
      }

      // 3) Quando restar 1 lavagem no ciclo OU ciclo virando em até 5 dias com saldo sobrando
      if (
        s.ciclo_pago &&
        s.saldo_disponivel > 0 &&
        (s.saldo_disponivel === 1 || (diffDaysToCycleEnd >= 0 && diffDaysToCycleEnd <= 5))
      ) {
        const fimCicloFmt = cycleEndDay.toLocaleDateString('pt-BR');
        const msg = `Olá, ${s.cliente_nome}! Você ainda tem *${s.saldo_disponivel} lavagem(ns)* disponível(is) neste ciclo do *Clube Primo Jato* (${s.veiculo_modelo} – ${s.veiculo_placa}), válido até *${fimCicloFmt}*. Como as lavagens não acumulam para o próximo mês, aproveite para agendar e usar suas lavagens até *quinta-feira*! Vamos reservar seu horário?`;
        reminders.push({
          id: `saldo-${s.id}`,
          tipo: 'SALDO_CICLO',
          titulo:
            diffDaysToCycleEnd <= 5
              ? `Ciclo vira em ${diffDaysToCycleEnd} dia(s) com ${s.saldo_disponivel} lavagem(ns)`
              : `Resta 1 lavagem no ciclo atual`,
          assinatura_id: s.id,
          cliente_nome: s.cliente_nome,
          cliente_whatsapp: s.cliente_whatsapp,
          veiculo_placa: s.veiculo_placa,
          veiculo_modelo: s.veiculo_modelo,
          plano_nome: s.plano_nome,
          mensagem: msg,
          whatsapp_url: buildWaUrl(s.cliente_whatsapp, msg),
        });
      }
    }

    res.json({
      cards: {
        activeSubscribers: activeSubs.length,
        totalNonCancelled: allSubs.filter((s) => s.status !== 'cancelada').length,
        mrr: Number(mrr.toFixed(2)),
        pendingPaymentsCount: pendingOrOverdueMonth.length,
        pendingPaymentsAmount: Number(pendingMonthTotal.toFixed(2)),
        washesThisMonth: Number(monthWashes[0]?.cnt || 0),
        inadimplentesCount: inadimplentes.length,
      },
      upcomingExpirations: [...upcomingPayments, ...upcomingRollovers].sort(
        (a, b) =>
          new Date(a.data_vencimento).getTime() - new Date(b.data_vencimento).getTime()
      ),
      inadimplentes,
      reminders,
    });
  } catch (err) {
    next(err);
  }
});

// =========================================================================
// 3. ASSINANTES (/api/club/subscriptions)
// =========================================================================

router.get(
  '/subscriptions',
  authMiddleware,
  async (req: AuthenticatedRequest, res: Response, next) => {
    try {
      const { search, status, planId } = req.query;
      let subs = await hydrateSubscriptions();

      if (status && status !== 'todos') {
        subs = subs.filter((s) => s.status_exibicao === status || s.status === status && status !== 'ativa');
      }

      if (planId && planId !== 'todos') {
        subs = subs.filter((s) => s.plano_id === planId);
      }

      if (search && String(search).trim()) {
        const q = String(search).trim().toLowerCase();
        const qPlate = normalizePlate(q);
        const qDigits = cleanPhone(q);
        subs = subs.filter((s) => {
          const matchName = String(s.cliente_nome || '').toLowerCase().includes(q);
          const matchModel = String(s.veiculo_modelo || '').toLowerCase().includes(q);
          const matchPlate = qPlate.length > 0 && String(s.veiculo_placa || '').includes(qPlate);
          const matchPhone =
            qDigits.length >= 3 && cleanPhone(s.cliente_whatsapp || '').includes(qDigits);
          return matchName || matchModel || matchPlate || matchPhone;
        });
      }

      res.json(subs);
    } catch (err) {
      next(err);
    }
  }
);

// Busca rápida por placa para o balcão ("Registrar lavagem")
router.get(
  '/lookup-plate/:plate',
  authMiddleware,
  async (req: AuthenticatedRequest, res: Response, next) => {
    try {
      const plate = normalizePlate(String(req.params.plate || ''));
      if (!plate) {
        res.status(400).json({ error: 'Informe uma placa válida.' });
        return;
      }

      const subs = await hydrateSubscriptions(`WHERE v."placa" LIKE $1`, [`%${plate}%`]);
      // Priorizar assinatura não cancelada
      const sorted = subs.sort((a, b) => {
        if (a.status !== 'cancelada' && b.status === 'cancelada') return -1;
        if (a.status === 'cancelada' && b.status !== 'cancelada') return 1;
        return 0;
      });
      res.json(sorted);
    } catch (err) {
      next(err);
    }
  }
);

// Detalhe completo de um assinante
router.get(
  '/subscriptions/:id',
  authMiddleware,
  async (req: AuthenticatedRequest, res: Response, next) => {
    try {
      const { id } = req.params;
      const subs = await hydrateSubscriptions(`WHERE a."id" = $1`, [id]);
      if (subs.length === 0) {
        res.status(404).json({ error: 'Assinatura não encontrada.' });
        return;
      }

      const [usages, payments, history] = await Promise.all([
        prisma.$queryRawUnsafe<any[]>(
          `SELECT * FROM "clube_usos" WHERE "assinatura_id" = $1 ORDER BY "data_uso" DESC`,
          id
        ),
        prisma.$queryRawUnsafe<any[]>(
          `SELECT * FROM "clube_pagamentos" WHERE "assinatura_id" = $1 ORDER BY "data_vencimento" DESC`,
          id
        ),
        prisma.$queryRawUnsafe<any[]>(
          `SELECT * FROM "clube_historico" WHERE "assinatura_id" = $1 ORDER BY "created_at" DESC`,
          id
        ),
      ]);

      res.json({
        subscription: subs[0],
        usages,
        payments,
        history,
      });
    } catch (err) {
      next(err);
    }
  }
);

// Criar Novo Assinante (Cliente + Veículo + Assinatura + 1º Pagamento)
router.post(
  '/subscriptions',
  authMiddleware,
  async (req: AuthenticatedRequest, res: Response, next) => {
    try {
      await ensureClubTables();

      const {
        cliente,
        veiculo,
        plano_id,
        dia_vencimento,
        data_inicio,
        forma_pagamento,
        primeiro_pagamento_pago,
      } = req.body;

      if (!cliente?.nome || !String(cliente.nome).trim()) {
        res.status(400).json({ error: 'Informe o nome do cliente.' });
        return;
      }
      if (!cliente?.whatsapp || cleanPhone(cliente.whatsapp).length < 10) {
        res.status(400).json({ error: 'Informe o WhatsApp do cliente com DDD.' });
        return;
      }

      const placa = normalizePlate(veiculo?.placa || '');
      if (placa.length < 7) {
        res.status(400).json({ error: 'Informe uma placa válida (7 caracteres).' });
        return;
      }
      if (!veiculo?.modelo || !String(veiculo.modelo).trim()) {
        res.status(400).json({ error: 'Informe o modelo do veículo.' });
        return;
      }

      const porte: ClubVehicleSize =
        veiculo.porte === 'suv' || veiculo.porte === 'pickup'
          ? veiculo.porte
          : 'carro_pequeno';

      // Validar plano
      const [plan] = await prisma.$queryRawUnsafe<any[]>(
        `SELECT * FROM "clube_planos" WHERE "id" = $1`,
        plano_id
      );
      if (!plan || !plan.ativo) {
        res.status(400).json({ error: 'Plano inválido ou inativo.' });
        return;
      }

      // Regra 8: Um veículo (placa) só pode ter uma assinatura ativa (não cancelada) por vez
      const existingVehRows = await prisma.$queryRawUnsafe<any[]>(
        `SELECT v.*, c."nome" AS dono_nome
         FROM "clube_veiculos" v
         JOIN "clube_clientes" c ON c."id" = v."cliente_id"
         WHERE v."placa" = $1`,
        placa
      );

      if (existingVehRows.length > 0) {
        const existingVeh = existingVehRows[0];
        const activeSubForPlate = await prisma.$queryRawUnsafe<any[]>(
          `SELECT a.*, p."nome" AS plano_nome
           FROM "clube_assinaturas" a
           JOIN "clube_planos" p ON p."id" = a."plano_id"
           WHERE a."veiculo_id" = $1 AND a."status" <> 'cancelada'
           LIMIT 1`,
          existingVeh.id
        );
        if (activeSubForPlate.length > 0) {
          res.status(400).json({
            error: `A placa ${placa} já possui uma assinatura em vigor (${activeSubForPlate[0].plano_nome}) em nome de ${existingVeh.dono_nome}. Um veículo só pode ter uma assinatura ativa por vez.`,
          });
          return;
        }
      }

      // Data de início e ciclo inicial
      let startDt = new Date();
      if (data_inicio && /^\d{4}-\d{2}-\d{2}$/.test(String(data_inicio))) {
        const [sy, sm, sd] = String(data_inicio).split('-').map(Number);
        startDt = new Date(sy, sm - 1, sd, 0, 0, 0, 0);
      } else {
        startDt = new Date(
          startDt.getFullYear(),
          startDt.getMonth(),
          startDt.getDate(),
          0,
          0,
          0,
          0
        );
      }

      const dueDay = clampDueDay(Number(dia_vencimento || startDt.getDate()));
      const nextCycleStart = computeNextCycleStart(startDt, dueDay);
      const cycleEnd = computeCycleEndFromNextStart(nextCycleStart);

      // Valor congelado no ato da assinatura conforme plano + porte
      const valorMensal = getPlanPriceForSize(plan, porte);
      const isFirstPaid = Boolean(primeiro_pagamento_pago);
      const payMethod: ClubPaymentMethod = forma_pagamento === 'cartao' ? 'cartao' : 'pix';

      // Criar cliente (ou reaproveitar se veio cliente_id)
      let clienteId = cliente.id || randomUUID();
      if (!cliente.id) {
        await prisma.$executeRawUnsafe(
          `INSERT INTO "clube_clientes"
            ("id", "nome", "whatsapp", "email", "cpf", "data_cadastro", "observacoes", "updated_at")
           VALUES ($1, $2, $3, $4, $5, NOW(), $6, NOW())`,
          clienteId,
          String(cliente.nome).trim(),
          String(cliente.whatsapp).trim(),
          cliente.email ? String(cliente.email).trim() : null,
          cliente.cpf ? String(cliente.cpf).trim() : null,
          cliente.observacoes ? String(cliente.observacoes).trim() : null
        );
      }

      // Criar ou atualizar veículo (caso ex-assinante retorne com a mesma placa já cancelada)
      let veiculoId = randomUUID();
      if (existingVehRows.length > 0) {
        veiculoId = existingVehRows[0].id;
        await prisma.$executeRawUnsafe(
          `UPDATE "clube_veiculos"
           SET "cliente_id" = $1, "modelo" = $2, "cor" = $3, "porte" = $4, "foto_url" = $5, "updated_at" = NOW()
           WHERE "id" = $6`,
          clienteId,
          String(veiculo.modelo).trim(),
          veiculo.cor ? String(veiculo.cor).trim() : '',
          porte,
          veiculo.foto_url ? String(veiculo.foto_url).trim() : null,
          veiculoId
        );
      } else {
        await prisma.$executeRawUnsafe(
          `INSERT INTO "clube_veiculos"
            ("id", "cliente_id", "placa", "modelo", "cor", "porte", "foto_url", "created_at", "updated_at")
           VALUES ($1, $2, $3, $4, $5, $6, $7, NOW(), NOW())`,
          veiculoId,
          clienteId,
          placa,
          String(veiculo.modelo).trim(),
          veiculo.cor ? String(veiculo.cor).trim() : '',
          porte,
          veiculo.foto_url ? String(veiculo.foto_url).trim() : null
        );
      }

      // Criar assinatura
      const assinaturaId = randomUUID();
      await prisma.$executeRawUnsafe(
        `INSERT INTO "clube_assinaturas"
          ("id", "cliente_id", "veiculo_id", "plano_id", "valor_mensal", "dia_vencimento", "data_inicio", "ciclo_inicio", "ciclo_fim", "status", "cancelamento_agendado", "created_at", "updated_at")
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'ativa', false, NOW(), NOW())`,
        assinaturaId,
        clienteId,
        veiculoId,
        plan.id,
        valorMensal,
        dueDay,
        startDt,
        startDt,
        cycleEnd
      );

      // Regra 5: Gerar automaticamente o pagamento do 1º mês com vencimento na data de início
      const pagamentoId = randomUUID();
      const competencia = formatCompetencia(startDt);
      await prisma.$executeRawUnsafe(
        `INSERT INTO "clube_pagamentos"
          ("id", "assinatura_id", "competencia", "ciclo_inicio", "ciclo_fim", "valor", "forma_pagamento", "status", "data_vencimento", "data_pagamento", "created_at")
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, NOW())`,
        pagamentoId,
        assinaturaId,
        competencia,
        startDt,
        cycleEnd,
        valorMensal,
        payMethod,
        isFirstPaid ? 'pago' : 'pendente',
        startDt,
        isFirstPaid ? new Date() : null
      );

      await prisma.$executeRawUnsafe(
        `INSERT INTO "clube_historico" ("id", "assinatura_id", "tipo_evento", "descricao", "registrado_por", "created_at")
         VALUES ($1, $2, 'CRIACAO', $3, $4, NOW())`,
        randomUUID(),
        assinaturaId,
        `Assinatura criada no plano ${plan.nome} (${porte}) por R$ ${valorMensal.toFixed(2)}/mês. 1º pagamento: ${isFirstPaid ? 'PAGO' : 'PENDENTE'}.`,
        req.user?.name || 'Operador'
      );

      const [hydrated] = await hydrateSubscriptions(`WHERE a."id" = $1`, [assinaturaId]);
      res.status(201).json(hydrated);
    } catch (err) {
      next(err);
    }
  }
);

// Editar dados cadastrais do assinante / veículo
router.put(
  '/subscriptions/:id/customer',
  authMiddleware,
  async (req: AuthenticatedRequest, res: Response, next) => {
    try {
      await ensureClubTables();
      const { id } = req.params;
      const [sub] = await prisma.$queryRawUnsafe<any[]>(
        `SELECT * FROM "clube_assinaturas" WHERE "id" = $1`,
        id
      );
      if (!sub) {
        res.status(404).json({ error: 'Assinatura não encontrada.' });
        return;
      }

      const { nome, whatsapp, email, cpf, observacoes, dia_vencimento } = req.body;
      if (nome && whatsapp) {
        await prisma.$executeRawUnsafe(
          `UPDATE "clube_clientes"
           SET "nome" = $1, "whatsapp" = $2, "email" = $3, "cpf" = $4, "observacoes" = $5, "updated_at" = NOW()
           WHERE "id" = $6`,
          String(nome).trim(),
          String(whatsapp).trim(),
          email ? String(email).trim() : null,
          cpf ? String(cpf).trim() : null,
          observacoes ? String(observacoes).trim() : null,
          sub.cliente_id
        );
      }

      if (dia_vencimento !== undefined) {
        await prisma.$executeRawUnsafe(
          `UPDATE "clube_assinaturas" SET "dia_vencimento" = $1, "updated_at" = NOW() WHERE "id" = $2`,
          clampDueDay(Number(dia_vencimento)),
          id
        );
      }

      const [hydrated] = await hydrateSubscriptions(`WHERE a."id" = $1`, [id]);
      res.json(hydrated);
    } catch (err) {
      next(err);
    }
  }
);

// Editar assinante completo (Cliente + Veículo + Plano/Valor/Vencimento/Status)
router.put(
  '/subscriptions/:id',
  authMiddleware,
  async (req: AuthenticatedRequest, res: Response, next) => {
    try {
      await ensureClubTables();
      const { id } = req.params;
      const [sub] = await prisma.$queryRawUnsafe<any[]>(
        `SELECT a.*, v."placa" AS placa_atual
         FROM "clube_assinaturas" a
         JOIN "clube_veiculos" v ON v."id" = a."veiculo_id"
         WHERE a."id" = $1`,
        id
      );

      if (!sub) {
        res.status(404).json({ error: 'Assinatura não encontrada.' });
        return;
      }

      const {
        cliente,
        veiculo,
        plano_id,
        valor_mensal,
        dia_vencimento,
        status,
        cancelamento_agendado,
      } = req.body;

      // 1. Atualizar Cliente
      if (cliente) {
        if (!cliente.nome || !String(cliente.nome).trim()) {
          res.status(400).json({ error: 'Informe o nome do assinante.' });
          return;
        }
        if (!cliente.whatsapp || cleanPhone(cliente.whatsapp).length < 10) {
          res.status(400).json({ error: 'Informe o WhatsApp do assinante com DDD.' });
          return;
        }
        await prisma.$executeRawUnsafe(
          `UPDATE "clube_clientes"
           SET "nome" = $1, "whatsapp" = $2, "email" = $3, "cpf" = $4, "observacoes" = $5, "updated_at" = NOW()
           WHERE "id" = $6`,
          String(cliente.nome).trim(),
          String(cliente.whatsapp).trim(),
          cliente.email ? String(cliente.email).trim() : null,
          cliente.cpf ? String(cliente.cpf).trim() : null,
          cliente.observacoes ? String(cliente.observacoes).trim() : null,
          sub.cliente_id
        );
      }

      // 2. Atualizar Veículo
      if (veiculo) {
        const placa = normalizePlate(veiculo.placa || '');
        if (placa.length < 7) {
          res.status(400).json({ error: 'Informe uma placa válida (7 caracteres).' });
          return;
        }
        if (!veiculo.modelo || !String(veiculo.modelo).trim()) {
          res.status(400).json({ error: 'Informe o modelo do veículo.' });
          return;
        }
        const porte: ClubVehicleSize =
          veiculo.porte === 'suv' || veiculo.porte === 'pickup'
            ? veiculo.porte
            : 'carro_pequeno';

        // Verificar conflito de placa com outro veículo
        const conflictVeh = await prisma.$queryRawUnsafe<any[]>(
          `SELECT "id" FROM "clube_veiculos" WHERE "placa" = $1 AND "id" <> $2 LIMIT 1`,
          placa,
          sub.veiculo_id
        );
        if (conflictVeh.length > 0) {
          res.status(400).json({
            error: `A placa ${placa} já está cadastrada em outro veículo do clube.`,
          });
          return;
        }

        await prisma.$executeRawUnsafe(
          `UPDATE "clube_veiculos"
           SET "placa" = $1, "modelo" = $2, "cor" = $3, "porte" = $4, "foto_url" = $5, "updated_at" = NOW()
           WHERE "id" = $6`,
          placa,
          String(veiculo.modelo).trim(),
          veiculo.cor ? String(veiculo.cor).trim() : '',
          porte,
          veiculo.foto_url ? String(veiculo.foto_url).trim() : null,
          sub.veiculo_id
        );
      }

      // 3. Atualizar Assinatura (Plano, Valor Mensal, Dia de Vencimento, Status)
      const nextPlanId = plano_id || sub.plano_id;
      const nextValorMensal =
        valor_mensal !== undefined ? Math.max(0, Number(valor_mensal)) : Number(sub.valor_mensal);
      const nextDiaVenc =
        dia_vencimento !== undefined ? clampDueDay(Number(dia_vencimento)) : Number(sub.dia_vencimento);
      const validStatuses = ['ativa', 'pausada', 'cancelada', 'inadimplente'];
      const nextStatus =
        status && validStatuses.includes(status) ? status : sub.status;
      const nextCancelAgendado =
        cancelamento_agendado !== undefined
          ? Boolean(cancelamento_agendado)
          : nextStatus === 'cancelada'
            ? false
            : Boolean(sub.cancelamento_agendado);

      await prisma.$executeRawUnsafe(
        `UPDATE "clube_assinaturas"
         SET "plano_id" = $1,
             "valor_mensal" = $2,
             "dia_vencimento" = $3,
             "status" = $4,
             "cancelamento_agendado" = $5,
             "updated_at" = NOW()
         WHERE "id" = $6`,
        nextPlanId,
        nextValorMensal,
        nextDiaVenc,
        nextStatus,
        nextCancelAgendado,
        id
      );

      // Se houver pagamento pendente/atrasado em aberto e o valor mensal mudou, atualiza o valor da cobrança aberta
      if (valor_mensal !== undefined && Number(valor_mensal) !== Number(sub.valor_mensal)) {
        await prisma.$executeRawUnsafe(
          `UPDATE "clube_pagamentos"
           SET "valor" = $1
           WHERE "assinatura_id" = $2 AND "status" <> 'pago'`,
          nextValorMensal,
          id
        );
      }

      await prisma.$executeRawUnsafe(
        `INSERT INTO "clube_historico" ("id", "assinatura_id", "tipo_evento", "descricao", "registrado_por", "created_at")
         VALUES ($1, $2, 'EDICAO', $3, $4, NOW())`,
        randomUUID(),
        id,
        `Cadastro do assinante editado (Valor: R$ ${nextValorMensal.toFixed(2)}, Vencimento dia ${nextDiaVenc}, Status: ${nextStatus}).`,
        req.user?.name || 'Operador'
      );

      const [hydrated] = await hydrateSubscriptions(`WHERE a."id" = $1`, [id]);
      res.json(hydrated);
    } catch (err) {
      next(err);
    }
  }
);

// Excluir assinante e assinatura do Clube Primo Jato
router.delete(
  '/subscriptions/:id',
  authMiddleware,
  async (req: AuthenticatedRequest, res: Response, next) => {
    try {
      await ensureClubTables();
      const { id } = req.params;
      const [sub] = await prisma.$queryRawUnsafe<any[]>(
        `SELECT * FROM "clube_assinaturas" WHERE "id" = $1`,
        id
      );

      if (!sub) {
        res.status(404).json({ error: 'Assinatura não encontrada.' });
        return;
      }

      // Excluir assinatura (pagamentos, usos e histórico são removidos em cascata)
      await prisma.$executeRawUnsafe(
        `DELETE FROM "clube_assinaturas" WHERE "id" = $1`,
        id
      );

      // Remover veículo se não estiver vinculado a nenhuma outra assinatura
      const otherVehSubs = await prisma.$queryRawUnsafe<any[]>(
        `SELECT COUNT(*)::int AS cnt FROM "clube_assinaturas" WHERE "veiculo_id" = $1`,
        sub.veiculo_id
      );
      if ((otherVehSubs[0]?.cnt || 0) === 0) {
        await prisma.$executeRawUnsafe(
          `DELETE FROM "clube_veiculos" WHERE "id" = $1`,
          sub.veiculo_id
        );
      }

      // Remover cliente do clube se não tiver mais nenhuma assinatura
      const otherCliSubs = await prisma.$queryRawUnsafe<any[]>(
        `SELECT COUNT(*)::int AS cnt FROM "clube_assinaturas" WHERE "cliente_id" = $1`,
        sub.cliente_id
      );
      if ((otherCliSubs[0]?.cnt || 0) === 0) {
        await prisma.$executeRawUnsafe(
          `DELETE FROM "clube_clientes" WHERE "id" = $1`,
          sub.cliente_id
        );
      }

      res.json({ success: true, message: 'Assinante excluído com sucesso!' });
    } catch (err) {
      next(err);
    }
  }
);

// Regra 7: Agendar Troca de Plano ou de Veículo para o próximo ciclo (registrando histórico)
router.post(
  '/subscriptions/:id/schedule-change',
  authMiddleware,
  async (req: AuthenticatedRequest, res: Response, next) => {
    try {
      await ensureClubTables();
      const { id } = req.params;
      const { novo_plano_id, novo_veiculo } = req.body;

      const [sub] = await prisma.$queryRawUnsafe<any[]>(
        `SELECT a.*, p."nome" AS plano_atual_nome, v."placa" AS placa_atual
         FROM "clube_assinaturas" a
         JOIN "clube_planos" p ON p."id" = a."plano_id"
         JOIN "clube_veiculos" v ON v."id" = a."veiculo_id"
         WHERE a."id" = $1`,
        id
      );

      if (!sub) {
        res.status(404).json({ error: 'Assinatura não encontrada.' });
        return;
      }
      if (sub.status === 'cancelada') {
        res.status(400).json({ error: 'Não é possível alterar uma assinatura cancelada.' });
        return;
      }

      let nextPlanId: string | null = sub.proximo_plano_id;
      let nextVehicleId: string | null = sub.proximo_veiculo_id;
      const messages: string[] = [];

      if (novo_plano_id && novo_plano_id !== sub.plano_id) {
        const [plan] = await prisma.$queryRawUnsafe<any[]>(
          `SELECT * FROM "clube_planos" WHERE "id" = $1 AND "ativo" = true`,
          novo_plano_id
        );
        if (!plan) {
          res.status(400).json({ error: 'Novo plano inválido ou inativo.' });
          return;
        }
        nextPlanId = plan.id;
        messages.push(`Plano agendado de ${sub.plano_atual_nome} para ${plan.nome}`);
        await prisma.$executeRawUnsafe(
          `INSERT INTO "clube_historico" ("id", "assinatura_id", "tipo_evento", "descricao", "registrado_por", "created_at")
           VALUES ($1, $2, 'TROCA_PLANO_AGENDADA', $3, $4, NOW())`,
          randomUUID(),
          id,
          `Troca de plano agendada para o próximo ciclo: ${sub.plano_atual_nome} -> ${plan.nome}.`,
          req.user?.name || 'Operador'
        );
      }

      if (novo_veiculo && novo_veiculo.placa && novo_veiculo.modelo) {
        const newPlate = normalizePlate(novo_veiculo.placa);
        if (newPlate.length < 7) {
          res.status(400).json({ error: 'Placa do novo veículo inválida.' });
          return;
        }
        const newPorte: ClubVehicleSize =
          novo_veiculo.porte === 'suv' || novo_veiculo.porte === 'pickup'
            ? novo_veiculo.porte
            : 'carro_pequeno';

        // Verificar se a nova placa já está em outra assinatura ativa
        const [existingPlateVeh] = await prisma.$queryRawUnsafe<any[]>(
          `SELECT * FROM "clube_veiculos" WHERE "placa" = $1`,
          newPlate
        );

        if (existingPlateVeh) {
          const [otherActive] = await prisma.$queryRawUnsafe<any[]>(
            `SELECT * FROM "clube_assinaturas"
             WHERE "veiculo_id" = $1 AND "id" <> $2 AND "status" <> 'cancelada'
             LIMIT 1`,
            existingPlateVeh.id,
            id
          );
          if (otherActive) {
            res.status(400).json({
              error: `A placa ${newPlate} já possui outra assinatura ativa no clube.`,
            });
            return;
          }
          nextVehicleId = existingPlateVeh.id;
          await prisma.$executeRawUnsafe(
            `UPDATE "clube_veiculos"
             SET "cliente_id" = $1, "modelo" = $2, "cor" = $3, "porte" = $4, "updated_at" = NOW()
             WHERE "id" = $5`,
            sub.cliente_id,
            String(novo_veiculo.modelo).trim(),
            novo_veiculo.cor ? String(novo_veiculo.cor).trim() : '',
            newPorte,
            existingPlateVeh.id
          );
        } else {
          nextVehicleId = randomUUID();
          await prisma.$executeRawUnsafe(
            `INSERT INTO "clube_veiculos"
              ("id", "cliente_id", "placa", "modelo", "cor", "porte", "created_at", "updated_at")
             VALUES ($1, $2, $3, $4, $5, $6, NOW(), NOW())`,
            nextVehicleId,
            sub.cliente_id,
            newPlate,
            String(novo_veiculo.modelo).trim(),
            novo_veiculo.cor ? String(novo_veiculo.cor).trim() : '',
            newPorte
          );
        }

        messages.push(`Veículo agendado para ${novo_veiculo.modelo} (${newPlate})`);
        await prisma.$executeRawUnsafe(
          `INSERT INTO "clube_historico" ("id", "assinatura_id", "tipo_evento", "descricao", "registrado_por", "created_at")
           VALUES ($1, $2, 'TROCA_VEICULO_AGENDADA', $3, $4, NOW())`,
          randomUUID(),
          id,
          `Troca de veículo agendada para o próximo ciclo: ${sub.placa_atual} -> ${novo_veiculo.modelo} (${newPlate} / ${newPorte}).`,
          req.user?.name || 'Operador'
        );
      }

      await prisma.$executeRawUnsafe(
        `UPDATE "clube_assinaturas"
         SET "proximo_plano_id" = $1, "proximo_veiculo_id" = $2, "updated_at" = NOW()
         WHERE "id" = $3`,
        nextPlanId,
        nextVehicleId,
        id
      );

      const [hydrated] = await hydrateSubscriptions(`WHERE a."id" = $1`, [id]);
      res.json({
        message:
          messages.length > 0
            ? `${messages.join(' • ')} (válido a partir do próximo ciclo).`
            : 'Nenhuma alteração solicitada.',
        subscription: hydrated,
      });
    } catch (err) {
      next(err);
    }
  }
);

// Pausar ou Reativar Assinatura
router.post(
  '/subscriptions/:id/toggle-pause',
  authMiddleware,
  async (req: AuthenticatedRequest, res: Response, next) => {
    try {
      await ensureClubTables();
      const { id } = req.params;
      const [sub] = await prisma.$queryRawUnsafe<any[]>(
        `SELECT * FROM "clube_assinaturas" WHERE "id" = $1`,
        id
      );
      if (!sub) {
        res.status(404).json({ error: 'Assinatura não encontrada.' });
        return;
      }
      if (sub.status === 'cancelada') {
        res.status(400).json({ error: 'Assinatura cancelada não pode ser pausada.' });
        return;
      }

      const nextStatus = sub.status === 'pausada' ? 'ativa' : 'pausada';
      await prisma.$executeRawUnsafe(
        `UPDATE "clube_assinaturas" SET "status" = $1, "updated_at" = NOW() WHERE "id" = $2`,
        nextStatus,
        id
      );

      await prisma.$executeRawUnsafe(
        `INSERT INTO "clube_historico" ("id", "assinatura_id", "tipo_evento", "descricao", "registrado_por", "created_at")
         VALUES ($1, $2, $3, $4, $5, NOW())`,
        randomUUID(),
        id,
        nextStatus === 'pausada' ? 'PAUSA' : 'REATIVACAO',
        nextStatus === 'pausada'
          ? 'Assinatura pausada manualmente.'
          : 'Assinatura reativada manualmente.',
        req.user?.name || 'Operador'
      );

      const [hydrated] = await hydrateSubscriptions(`WHERE a."id" = $1`, [id]);
      res.json(hydrated);
    } catch (err) {
      next(err);
    }
  }
);

// Regra 6: Cancelamento (mantém acesso até o fim do ciclo já pago; depois vira 'cancelada' e não gera novos pagamentos)
router.post(
  '/subscriptions/:id/cancel',
  authMiddleware,
  async (req: AuthenticatedRequest, res: Response, next) => {
    try {
      const { id } = req.params;
      const { motivo, imediato } = req.body;
      const [sub] = await hydrateSubscriptions(`WHERE a."id" = $1`, [id]);

      if (!sub) {
        res.status(404).json({ error: 'Assinatura não encontrada.' });
        return;
      }
      if (sub.status === 'cancelada') {
        res.status(400).json({ error: 'Esta assinatura já está cancelada.' });
        return;
      }

      const now = new Date();
      const cEnd = new Date(sub.ciclo_fim);
      const motivoTxt = motivo ? String(motivo).trim() : 'Solicitação do cliente (sem fidelidade)';

      // Se o ciclo atual está pago e ainda não acabou (e não foi pedido encerramento imediato forçado):
      if (sub.ciclo_pago && now.getTime() <= cEnd.getTime() && !imediato) {
        await prisma.$executeRawUnsafe(
          `UPDATE "clube_assinaturas"
           SET "cancelamento_agendado" = true,
               "data_cancelamento" = NOW(),
               "motivo_cancelamento" = $1,
               "updated_at" = NOW()
           WHERE "id" = $2`,
          motivoTxt,
          id
        );

        await prisma.$executeRawUnsafe(
          `INSERT INTO "clube_historico" ("id", "assinatura_id", "tipo_evento", "descricao", "registrado_por", "created_at")
           VALUES ($1, $2, 'CANCELAMENTO', $3, $4, NOW())`,
          randomUUID(),
          id,
          `Cancelamento solicitado (${motivoTxt}). Acesso mantido até o fim do ciclo já pago (${cEnd.toLocaleDateString('pt-BR')}).`,
          req.user?.name || 'Operador'
        );
      } else {
        // Sem ciclo pago vigente -> cancela imediatamente e remove cobranças pendentes futuras
        await prisma.$executeRawUnsafe(
          `UPDATE "clube_assinaturas"
           SET "status" = 'cancelada',
               "cancelamento_agendado" = false,
               "data_cancelamento" = NOW(),
               "motivo_cancelamento" = $1,
               "updated_at" = NOW()
           WHERE "id" = $2`,
          motivoTxt,
          id
        );

        await prisma.$executeRawUnsafe(
          `DELETE FROM "clube_pagamentos" WHERE "assinatura_id" = $1 AND "status" <> 'pago'`,
          id
        );

        await prisma.$executeRawUnsafe(
          `INSERT INTO "clube_historico" ("id", "assinatura_id", "tipo_evento", "descricao", "registrado_por", "created_at")
           VALUES ($1, $2, 'CANCELAMENTO', $3, $4, NOW())`,
          randomUUID(),
          id,
          `Assinatura cancelada imediatamente (${motivoTxt}).`,
          req.user?.name || 'Operador'
        );
      }

      const [updated] = await hydrateSubscriptions(`WHERE a."id" = $1`, [id]);
      res.json(updated);
    } catch (err) {
      next(err);
    }
  }
);

// =========================================================================
// 4. REGISTRAR LAVAGEM (/api/club/usages)
// =========================================================================

router.post('/usages', authMiddleware, async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    const { assinatura_id, data_uso, observacoes, confirmar_excecao } = req.body;

    if (!assinatura_id) {
      res.status(400).json({ error: 'Informe a assinatura para registrar a lavagem.' });
      return;
    }

    const [sub] = await hydrateSubscriptions(`WHERE a."id" = $1`, [assinatura_id]);
    if (!sub) {
      res.status(404).json({ error: 'Assinatura não encontrada.' });
      return;
    }

    // Regras 2 e 4: Bloqueios obrigatórios (cancelada, pausada, inadimplente, pagamento pendente, saldo zero)
    if (sub.status === 'cancelada') {
      res.status(400).json({ error: 'Assinatura CANCELADA. Não é permitido registrar lavagens.' });
      return;
    }
    if (sub.status === 'pausada') {
      res.status(400).json({
        error: 'Assinatura PAUSADA. Reative a assinatura antes de registrar uma lavagem.',
      });
      return;
    }
    if (sub.status === 'inadimplente') {
      res.status(400).json({
        error:
          'Assinatura INADIMPLENTE! O pagamento venceu há mais de 3 dias. Registre o pagamento para liberar novas lavagens.',
      });
      return;
    }
    if (!sub.ciclo_pago) {
      res.status(400).json({
        error:
          'Pagamento antecipado pendente! A assinatura só libera lavagens após o pagamento do ciclo atual estar marcado como PAGO.',
      });
      return;
    }
    if (sub.saldo_disponivel <= 0) {
      res.status(400).json({
        error: `Saldo ZERO neste ciclo! O assinante já utilizou todas as ${sub.plano_lavagens_por_mes} lavagens contratadas (as lavagens não acumulam).`,
      });
      return;
    }

    // Data/hora do uso
    let useDate = new Date();
    if (data_uso) {
      const parsed = new Date(data_uso);
      if (!isNaN(parsed.getTime())) {
        useDate = parsed;
      }
    }

    // Regra 3: Uso válido somente de segunda (1) a quinta (4)
    const weekDaysPt = [
      'Domingo',
      'Segunda-feira',
      'Terça-feira',
      'Quarta-feira',
      'Quinta-feira',
      'Sexta-feira',
      'Sábado',
    ];
    const dayIdx = useDate.getDay();
    const isRestrictedDay = dayIdx === 0 || dayIdx === 5 || dayIdx === 6;

    if (isRestrictedDay && !confirmar_excecao) {
      res.status(409).json({
        code: 'RESTRICTED_DAY',
        dayName: weekDaysPt[dayIdx],
        error: `Hoje é ${weekDaysPt[dayIdx]}. Os planos do Clube Primo Jato são válidos somente de Segunda a Quinta-feira. Deseja autorizar manualmente uma exceção registrada nas observações?`,
      });
      return;
    }

    const operatorName = req.user?.name || 'Balcão / Operador';
    let finalNotes = observacoes ? String(observacoes).trim() : '';
    if (isRestrictedDay) {
      const prefix = `[EXCEÇÃO AUTORIZADA EM ${weekDaysPt[dayIdx].toUpperCase()} POR ${operatorName.toUpperCase()}]`;
      finalNotes = finalNotes ? `${prefix} ${finalNotes}` : prefix;
    }

    const usageId = randomUUID();
    await prisma.$executeRawUnsafe(
      `INSERT INTO "clube_usos"
        ("id", "assinatura_id", "data_uso", "tipo_lavagem", "registrado_por", "excecao_dia", "observacoes")
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      usageId,
      assinatura_id,
      useDate,
      sub.plano_tipo_lavagem || 'simples',
      operatorName,
      isRestrictedDay,
      finalNotes || null
    );

    const [updatedSub] = await hydrateSubscriptions(`WHERE a."id" = $1`, [assinatura_id]);
    res.status(201).json({
      message: `Lavagem registrada com sucesso! Saldo restante no ciclo: ${updatedSub.saldo_disponivel} de ${updatedSub.plano_lavagens_por_mes}.`,
      subscription: updatedSub,
    });
  } catch (err) {
    next(err);
  }
});

// =========================================================================
// 5. FINANCEIRO DO CLUBE (/api/club/payments)
// =========================================================================

router.get('/payments', authMiddleware, async (req: AuthenticatedRequest, res: Response, next) => {
  try {
    await syncClubLifecycle();
    const now = new Date();
    const month = Number(req.query.month || now.getMonth() + 1);
    const year = Number(req.query.year || now.getFullYear());
    const statusFilter = String(req.query.status || 'todos');

    const mStart = new Date(year, month - 1, 1, 0, 0, 0, 0);
    const mEnd = new Date(year, month, 0, 23, 59, 59, 999);
    const compStr = `${String(month).padStart(2, '0')}/${year}`;

    const rows = await prisma.$queryRawUnsafe<any[]>(
      `SELECT
         pay.*,
         c."nome" AS cliente_nome,
         c."whatsapp" AS cliente_whatsapp,
         v."placa" AS veiculo_placa,
         v."modelo" AS veiculo_modelo,
         v."porte" AS veiculo_porte,
         pl."nome" AS plano_nome,
         a."status" AS assinatura_status
       FROM "clube_pagamentos" pay
       JOIN "clube_assinaturas" a ON a."id" = pay."assinatura_id"
       JOIN "clube_clientes" c ON c."id" = a."cliente_id"
       JOIN "clube_veiculos" v ON v."id" = a."veiculo_id"
       JOIN "clube_planos" pl ON pl."id" = a."plano_id"
       WHERE (pay."competencia" = $1 OR (pay."data_vencimento" >= $2 AND pay."data_vencimento" <= $3))
       ORDER BY pay."data_vencimento" DESC`,
      compStr,
      mStart,
      mEnd
    );

    const totalRecebido = rows
      .filter((r) => r.status === 'pago')
      .reduce((acc, r) => acc + Number(r.valor || 0), 0);
    const totalPendente = rows
      .filter((r) => r.status === 'pendente')
      .reduce((acc, r) => acc + Number(r.valor || 0), 0);
    const totalAtrasado = rows
      .filter((r) => r.status === 'atrasado')
      .reduce((acc, r) => acc + Number(r.valor || 0), 0);

    const filtered =
      statusFilter !== 'todos' ? rows.filter((r) => r.status === statusFilter) : rows;

    res.json({
      competencia: compStr,
      summary: {
        totalCount: rows.length,
        paidCount: rows.filter((r) => r.status === 'pago').length,
        pendingCount: rows.filter((r) => r.status === 'pendente').length,
        overdueCount: rows.filter((r) => r.status === 'atrasado').length,
        totalRecebido: Number(totalRecebido.toFixed(2)),
        totalAReceber: Number((totalPendente + totalAtrasado).toFixed(2)),
        totalPendente: Number(totalPendente.toFixed(2)),
        totalAtrasado: Number(totalAtrasado.toFixed(2)),
      },
      payments: filtered.map((r) => ({ ...r, valor: Number(r.valor || 0) })),
    });
  } catch (err) {
    next(err);
  }
});

// Dar baixa (registrar pagamento como PAGO) -> libera assinatura imediatamente!
router.post(
  '/payments/:id/pay',
  authMiddleware,
  async (req: AuthenticatedRequest, res: Response, next) => {
    try {
      await ensureClubTables();
      const { id } = req.params;
      const forma: ClubPaymentMethod = req.body.forma_pagamento === 'cartao' ? 'cartao' : 'pix';

      const [pay] = await prisma.$queryRawUnsafe<any[]>(
        `SELECT * FROM "clube_pagamentos" WHERE "id" = $1`,
        id
      );
      if (!pay) {
        res.status(404).json({ error: 'Cobrança não encontrada.' });
        return;
      }

      const paidDate = new Date();
      await prisma.$executeRawUnsafe(
        `UPDATE "clube_pagamentos"
         SET "status" = 'pago', "forma_pagamento" = $1, "data_pagamento" = $2
         WHERE "id" = $3`,
        forma,
        paidDate,
        id
      );

      // Verificar se era o 1º pagamento da assinatura para ajustar início do ciclo ao dia do 1º pagamento se aplicável
      const allPays = await prisma.$queryRawUnsafe<any[]>(
        `SELECT * FROM "clube_pagamentos" WHERE "assinatura_id" = $1`,
        pay.assinatura_id
      );
      const [sub] = await prisma.$queryRawUnsafe<any[]>(
        `SELECT * FROM "clube_assinaturas" WHERE "id" = $1`,
        pay.assinatura_id
      );

      if (sub && sub.status !== 'cancelada') {
        // Regra 1: O ciclo da assinatura começa no dia do primeiro pagamento e renova no dia_vencimento
        if (allPays.length === 1) {
          const usagesCountRows = await prisma.$queryRawUnsafe<any[]>(
            `SELECT COUNT(*)::int AS cnt FROM "clube_usos" WHERE "assinatura_id" = $1`,
            sub.id
          );
          if ((usagesCountRows[0]?.cnt || 0) === 0) {
            const firstPayDay = new Date(
              paidDate.getFullYear(),
              paidDate.getMonth(),
              paidDate.getDate(),
              0,
              0,
              0,
              0
            );
            const nextStart = computeNextCycleStart(firstPayDay, Number(sub.dia_vencimento));
            const newEnd = computeCycleEndFromNextStart(nextStart);
            await prisma.$executeRawUnsafe(
              `UPDATE "clube_assinaturas"
               SET "ciclo_inicio" = $1, "ciclo_fim" = $2, "updated_at" = NOW()
               WHERE "id" = $3`,
              firstPayDay,
              newEnd,
              sub.id
            );
            await prisma.$executeRawUnsafe(
              `UPDATE "clube_pagamentos"
               SET "ciclo_inicio" = $1, "ciclo_fim" = $2
               WHERE "id" = $3`,
              firstPayDay,
              newEnd,
              id
            );
          }
        }

        // Se não restam outros pagamentos atrasados, assinatura fica ATIVA e libera lavagens
        const stillOpen = allPays.filter((p) => p.id !== id && p.status !== 'pago');
        if (stillOpen.length === 0) {
          await prisma.$executeRawUnsafe(
            `UPDATE "clube_assinaturas" SET "status" = 'ativa', "updated_at" = NOW() WHERE "id" = $1`,
            sub.id
          );
        }
      }

      const [hydrated] = await hydrateSubscriptions(`WHERE a."id" = $1`, [pay.assinatura_id]);
      res.json({
        message: 'Pagamento confirmado! Assinatura ativa e lavagens liberadas.',
        subscription: hydrated,
      });
    } catch (err) {
      next(err);
    }
  }
);

// Gerar/registrar novo pagamento manual para uma assinatura (caso o operador queira antecipar renovação)
router.post(
  '/subscriptions/:id/payments',
  authMiddleware,
  async (req: AuthenticatedRequest, res: Response, next) => {
    try {
      await ensureClubTables();
      const { id } = req.params;
      const [sub] = await hydrateSubscriptions(`WHERE a."id" = $1`, [id]);
      if (!sub) {
        res.status(404).json({ error: 'Assinatura não encontrada.' });
        return;
      }

      // Se já houver um pagamento pendente/atrasado, apenas quita ele!
      const openPays = await prisma.$queryRawUnsafe<any[]>(
        `SELECT * FROM "clube_pagamentos"
         WHERE "assinatura_id" = $1 AND "status" <> 'pago'
         ORDER BY "data_vencimento" ASC LIMIT 1`,
        id
      );

      const forma: ClubPaymentMethod = req.body.forma_pagamento === 'cartao' ? 'cartao' : 'pix';

      if (openPays.length > 0) {
        await prisma.$executeRawUnsafe(
          `UPDATE "clube_pagamentos"
           SET "status" = 'pago', "forma_pagamento" = $1, "data_pagamento" = NOW()
           WHERE "id" = $2`,
          forma,
          openPays[0].id
        );
      } else {
        // Criar pagamento antecipado do próximo ciclo
        const nextStart = new Date(new Date(sub.ciclo_fim).getTime() + 1);
        const afterNext = computeNextCycleStart(nextStart, Number(sub.dia_vencimento));
        const nextEnd = computeCycleEndFromNextStart(afterNext);
        const comp = formatCompetencia(nextStart);
        await prisma.$executeRawUnsafe(
          `INSERT INTO "clube_pagamentos"
            ("id", "assinatura_id", "competencia", "ciclo_inicio", "ciclo_fim", "valor", "forma_pagamento", "status", "data_vencimento", "data_pagamento", "created_at")
           VALUES ($1, $2, $3, $4, $5, $6, $7, 'pago', $8, NOW(), NOW())`,
          randomUUID(),
          id,
          comp,
          nextStart,
          nextEnd,
          Number(sub.valor_mensal),
          forma,
          nextStart
        );
      }

      if (sub.status === 'inadimplente') {
        await prisma.$executeRawUnsafe(
          `UPDATE "clube_assinaturas" SET "status" = 'ativa', "updated_at" = NOW() WHERE "id" = $1`,
          id
        );
      }

      const [updated] = await hydrateSubscriptions(`WHERE a."id" = $1`, [id]);
      res.json(updated);
    } catch (err) {
      next(err);
    }
  }
);

// =========================================================================
// 6. RELATÓRIOS & BI DO CLUBE (/api/club/reports)
// =========================================================================

router.get('/reports', authMiddleware, async (_req: AuthenticatedRequest, res: Response, next) => {
  try {
    const allSubs = await hydrateSubscriptions();
    const plans = await prisma.$queryRawUnsafe<any[]>(
      `SELECT * FROM "clube_planos" ORDER BY "ordem" ASC`
    );
    const allPayments = await prisma.$queryRawUnsafe<any[]>(
      `SELECT * FROM "clube_pagamentos" ORDER BY "data_vencimento" ASC`
    );
    const allUsages = await prisma.$queryRawUnsafe<any[]>(
      `SELECT * FROM "clube_usos" ORDER BY "data_uso" ASC`
    );

    const nonCancelled = allSubs.filter((s) => s.status !== 'cancelada');

    // 1. Assinantes por plano e por porte
    const byPlan = plans.map((p) => {
      const pSubs = nonCancelled.filter((s) => s.plano_id === p.id);
      const carroPequeno = pSubs.filter((s) => s.veiculo_porte === 'carro_pequeno').length;
      const suv = pSubs.filter((s) => s.veiculo_porte === 'suv').length;
      const pickup = pSubs.filter((s) => s.veiculo_porte === 'pickup').length;
      const receita = pSubs.reduce((acc, s) => acc + Number(s.valor_mensal || 0), 0);
      return {
        plano_id: p.id,
        plano_nome: p.nome,
        lavagens_por_mes: Number(p.lavagens_por_mes),
        carro_pequeno: carroPequeno,
        suv,
        pickup,
        total: pSubs.length,
        receita_mensal: Number(receita.toFixed(2)),
      };
    });

    const bySize = [
      {
        porte: 'carro_pequeno',
        label: 'Carro Pequeno',
        count: nonCancelled.filter((s) => s.veiculo_porte === 'carro_pequeno').length,
      },
      {
        porte: 'suv',
        label: 'SUV / Carro Grande',
        count: nonCancelled.filter((s) => s.veiculo_porte === 'suv').length,
      },
      {
        porte: 'pickup',
        label: 'Pick-up',
        count: nonCancelled.filter((s) => s.veiculo_porte === 'pickup').length,
      },
    ];

    // 2 & 3. Evolução da Receita Recorrente Mensal (MRR) e Taxa de Cancelamento (Churn) nos últimos 6 meses
    const now = new Date();
    const monthNamesShort = [
      'Jan',
      'Fev',
      'Mar',
      'Abr',
      'Mai',
      'Jun',
      'Jul',
      'Ago',
      'Set',
      'Out',
      'Nov',
      'Dez',
    ];

    const monthlyEvolution = [];
    for (let i = 5; i >= 0; i--) {
      const mDate = new Date(now.getFullYear(), now.getMonth() - i, 1, 0, 0, 0, 0);
      const y = mDate.getFullYear();
      const m = mDate.getMonth() + 1;
      const mEnd = new Date(y, m, 0, 23, 59, 59, 999);
      const comp = `${String(m).padStart(2, '0')}/${y}`;

      const mPayments = allPayments.filter((pay) => {
        if (pay.competencia === comp) return true;
        const d = new Date(pay.data_vencimento);
        return d.getTime() >= mDate.getTime() && d.getTime() <= mEnd.getTime();
      });

      const paidRev = mPayments
        .filter((p) => p.status === 'pago')
        .reduce((acc, p) => acc + Number(p.valor || 0), 0);
      const projectedRev = mPayments.reduce((acc, p) => acc + Number(p.valor || 0), 0);

      // Base ativa no mês (criadas até o fim daquele mês e não canceladas antes do início daquele mês)
      const activeBaseInMonth = allSubs.filter((s) => {
        const started = new Date(s.data_inicio).getTime() <= mEnd.getTime();
        const cancelledBefore =
          s.data_cancelamento && new Date(s.data_cancelamento).getTime() < mDate.getTime();
        return started && !cancelledBefore;
      }).length;

      const cancelledInMonth = allSubs.filter((s) => {
        if (!s.data_cancelamento) return false;
        const cTime = new Date(s.data_cancelamento).getTime();
        return cTime >= mDate.getTime() && cTime <= mEnd.getTime();
      }).length;

      const churnRate =
        activeBaseInMonth > 0 ? (cancelledInMonth / activeBaseInMonth) * 100 : 0;

      monthlyEvolution.push({
        competencia: comp,
        label: `${monthNamesShort[m - 1]}/${String(y).slice(2)}`,
        receita_recebida: Number(paidRev.toFixed(2)),
        receita_prevista: Number(projectedRev.toFixed(2)),
        base_ativa: activeBaseInMonth,
        cancelamentos: cancelledInMonth,
        churn_percentual: Number(churnRate.toFixed(1)),
      });
    }

    // 4. Lavagens não utilizadas por ciclo (ciclos pagos encerrados + ciclo atual em andamento)
    const cycleUtilizationRows: any[] = [];
    for (const s of allSubs) {
      const sPays = allPayments.filter(
        (p) => p.assinatura_id === s.id && p.status === 'pago' && p.ciclo_inicio && p.ciclo_fim
      );
      const sUsages = allUsages.filter((u) => u.assinatura_id === s.id);

      for (const pay of sPays) {
        const cStart = new Date(pay.ciclo_inicio).getTime();
        const cEnd = new Date(pay.ciclo_fim).getTime();
        const isClosed = now.getTime() > cEnd;
        const usedCount = sUsages.filter((u) => {
          const t = new Date(u.data_uso).getTime();
          return t >= cStart && t <= cEnd;
        }).length;
        const contracted = Number(s.plano_lavagens_por_mes || 0);
        const unusedCount = Math.max(0, contracted - usedCount);

        cycleUtilizationRows.push({
          pagamento_id: pay.id,
          assinatura_id: s.id,
          cliente_nome: s.cliente_nome,
          veiculo_placa: s.veiculo_placa,
          veiculo_modelo: s.veiculo_modelo,
          plano_nome: s.plano_nome,
          competencia: pay.competencia,
          ciclo_inicio: pay.ciclo_inicio,
          ciclo_fim: pay.ciclo_fim,
          ciclo_encerrado: isClosed,
          contratadas: contracted,
          utilizadas: usedCount,
          nao_utilizadas: unusedCount,
          taxa_uso_percentual:
            contracted > 0 ? Number(((usedCount / contracted) * 100).toFixed(1)) : 0,
        });
      }
    }

    const closedCycles = cycleUtilizationRows.filter((c) => c.ciclo_encerrado);
    const totalContractedAll = cycleUtilizationRows.reduce((a, c) => a + c.contratadas, 0);
    const totalUnusedAll = cycleUtilizationRows.reduce((a, c) => a + c.nao_utilizadas, 0);
    const totalUnusedClosed = closedCycles.reduce((a, c) => a + c.nao_utilizadas, 0);

    res.json({
      byPlan,
      bySize,
      monthlyEvolution,
      unusedWashesSummary: {
        totalCyclesAnalyzed: cycleUtilizationRows.length,
        closedCyclesCount: closedCycles.length,
        totalContractedWashes: totalContractedAll,
        totalUnusedWashes: totalUnusedAll,
        closedCyclesUnusedWashes: totalUnusedClosed,
        overallUtilizationRate:
          totalContractedAll > 0
            ? Number(
                (((totalContractedAll - totalUnusedAll) / totalContractedAll) * 100).toFixed(1)
              )
            : 0,
      },
      cyclesList: cycleUtilizationRows.slice(0, 100),
    });
  } catch (err) {
    next(err);
  }
});

export default router;
