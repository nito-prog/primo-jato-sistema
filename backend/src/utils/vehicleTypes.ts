import { prisma } from '../prisma';

export const VEHICLE_TYPES = [
  { id: 'CARRO', label: 'Carro (Passeio)' },
  { id: 'SUV', label: 'SUV' },
  { id: 'PICAPE', label: 'Picape / Caminhonete' },
  { id: 'MOTO', label: 'Moto' },
  { id: 'VAN', label: 'Van' },
  { id: 'FURGAO', label: 'Furgão' },
  { id: 'CAMINHAO', label: 'Caminhão' },
  { id: 'ONIBUS', label: 'Ônibus / Micro-ônibus' },
  { id: 'UTILITARIO', label: 'Utilitário' },
  { id: 'OUTROS', label: 'Outros' },
] as const;

let columnEnsured = false;
let cachedTypesMap: Map<string, string> | null = null;
let cacheExpiresAt = 0;

export async function ensureVehicleTypeColumn(): Promise<void> {
  if (columnEnsured) return;
  await prisma.$executeRawUnsafe(`
    ALTER TABLE "Vehicle" ADD COLUMN IF NOT EXISTS "vehicleType" TEXT NOT NULL DEFAULT 'CARRO'
  `);
  columnEnsured = true;
}

export async function setVehicleTypeInDb(vehicleId: string, vehicleType?: string | null): Promise<string> {
  await ensureVehicleTypeColumn();
  const normalized = (vehicleType || 'CARRO').trim().toUpperCase() || 'CARRO';
  await prisma.$executeRawUnsafe(
    `UPDATE "Vehicle" SET "vehicleType" = $1 WHERE "id" = $2`,
    normalized,
    vehicleId
  );
  if (cachedTypesMap) {
    cachedTypesMap.set(vehicleId, normalized);
  }
  return normalized;
}

export async function getVehicleTypesMap(force = false): Promise<Map<string, string>> {
  await ensureVehicleTypeColumn();
  if (!force && cachedTypesMap && cacheExpiresAt > Date.now()) {
    return cachedTypesMap;
  }
  const rows = await prisma.$queryRawUnsafe<{ id: string; vehicleType: string | null }[]>(
    `SELECT "id", "vehicleType" FROM "Vehicle"`
  );
  const map = new Map<string, string>();
  for (const r of rows) {
    map.set(r.id, r.vehicleType || 'CARRO');
  }
  cachedTypesMap = map;
  cacheExpiresAt = Date.now() + 10_000;
  return map;
}

export async function enrichWithVehicleTypes<T>(payload: T): Promise<T> {
  if (!payload || typeof payload !== 'object') return payload;
  const map = await getVehicleTypesMap();

  const visit = (node: any): any => {
    if (!node || typeof node !== 'object') return node;
    if (Array.isArray(node)) {
      return node.map(visit);
    }
    if (node instanceof Date) return node;

    const copy: any = { ...node };
    if (typeof copy.id === 'string' && typeof copy.plate === 'string' && map.has(copy.id)) {
      copy.vehicleType = map.get(copy.id) || 'CARRO';
    }
    for (const key of Object.keys(copy)) {
      const val = copy[key];
      if (val && typeof val === 'object' && !(val instanceof Date)) {
        copy[key] = visit(val);
      }
    }
    return copy;
  };

  return visit(payload);
}
