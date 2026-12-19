import { prisma } from '../prisma';

const ACCENTED_CHARS = 'áàãâäéèêëíìîïóòõôöúùûüçñýÿ';
const PLAIN_CHARS = 'aaaaaeeeeiiiiooooouuuucnyy';

/**
 * Remove acentos e converte para minúsculas para comparação insensível a acentuação.
 */
export function normalizeSearchText(text: string | null | undefined): string {
  return String(text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/**
 * Expressão SQL PostgreSQL que remove acentos e converte para minúsculas
 * sem depender da extensão unaccent.
 */
export function sqlUnaccentLower(columnSql: string): string {
  return `translate(lower(COALESCE(${columnSql}, '')), '${ACCENTED_CHARS}', '${PLAIN_CHARS}')`;
}

/**
 * Busca IDs de clientes ignorando acentos e maiúsculas/minúsculas em nome,
 * telefone, whatsapp, documento, código e veículos vinculados.
 */
export async function findCustomerIdsAccentInsensitive(search: string): Promise<string[]> {
  const norm = normalizeSearchText(search);
  if (!norm) return [];
  const like = `%${norm}%`;
  const cleanPlate = norm.replace(/[^a-z0-9]/g, '');
  const plateLike = `%${cleanPlate || norm}%`;

  const rows = await prisma.$queryRawUnsafe<{ id: string }[]>(
    `
    SELECT DISTINCT c.id
    FROM "Customer" c
    LEFT JOIN "Vehicle" v ON v."customerId" = c.id AND v."deletedAt" IS NULL
    WHERE ${sqlUnaccentLower('c.name')} LIKE $1
       OR ${sqlUnaccentLower('c.phone')} LIKE $1
       OR ${sqlUnaccentLower('c.whatsapp')} LIKE $1
       OR ${sqlUnaccentLower('c.document')} LIKE $1
       OR ${sqlUnaccentLower('c.code')} LIKE $1
       OR ${sqlUnaccentLower('v.plate')} LIKE $2
       OR ${sqlUnaccentLower('v.brand')} LIKE $1
       OR ${sqlUnaccentLower('v.model')} LIKE $1
    `,
    like,
    plateLike
  );
  return rows.map((r) => r.id);
}

/**
 * Busca IDs de veículos ignorando acentos e maiúsculas/minúsculas.
 */
export async function findVehicleIdsAccentInsensitive(search: string): Promise<string[]> {
  const norm = normalizeSearchText(search);
  if (!norm) return [];
  const like = `%${norm}%`;
  const cleanPlate = norm.replace(/[^a-z0-9]/g, '');
  const plateLike = `%${cleanPlate || norm}%`;

  const rows = await prisma.$queryRawUnsafe<{ id: string }[]>(
    `
    SELECT DISTINCT v.id
    FROM "Vehicle" v
    LEFT JOIN "Customer" c ON c.id = v."customerId"
    WHERE v."deletedAt" IS NULL
      AND (
        ${sqlUnaccentLower('v.plate')} LIKE $2
        OR ${sqlUnaccentLower('v.brand')} LIKE $1
        OR ${sqlUnaccentLower('v.model')} LIKE $1
        OR ${sqlUnaccentLower('v.color')} LIKE $1
        OR ${sqlUnaccentLower('c.name')} LIKE $1
      )
    `,
    like,
    plateLike
  );
  return rows.map((r) => r.id);
}

/**
 * Busca IDs de ordens de serviço ignorando acentos e maiúsculas/minúsculas.
 */
export async function findOrderIdsAccentInsensitive(search: string): Promise<string[]> {
  const norm = normalizeSearchText(search);
  if (!norm) return [];
  const like = `%${norm}%`;
  const cleanPlate = norm.replace(/[^a-z0-9]/g, '');
  const plateLike = `%${cleanPlate || norm}%`;

  const rows = await prisma.$queryRawUnsafe<{ id: string }[]>(
    `
    SELECT DISTINCT o.id
    FROM "ServiceOrder" o
    LEFT JOIN "Customer" c ON c.id = o."customerId"
    LEFT JOIN "Vehicle" v ON v.id = o."vehicleId"
    WHERE ${sqlUnaccentLower('o."orderNumber"')} LIKE $1
       OR ${sqlUnaccentLower('c.name')} LIKE $1
       OR ${sqlUnaccentLower('c.phone')} LIKE $1
       OR ${sqlUnaccentLower('v.plate')} LIKE $2
       OR ${sqlUnaccentLower('v.brand')} LIKE $1
       OR ${sqlUnaccentLower('v.model')} LIKE $1
    `,
    like,
    plateLike
  );
  return rows.map((r) => r.id);
}
