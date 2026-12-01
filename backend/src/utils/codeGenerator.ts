import { prisma } from '../prisma';

/**
 * Generates the next unique sequential customer code (CLI-XXXX),
 * ensuring collision-free numbering even after deletions.
 */
export async function generateUniqueCustomerCode(): Promise<string> {
  const customers = await prisma.customer.findMany({ select: { code: true } });
  let maxNum = 0;
  for (const c of customers) {
    const match = c.code.match(/\d+$/);
    if (match) {
      const num = parseInt(match[0], 10);
      if (!isNaN(num) && num > maxNum) maxNum = num;
    }
  }
  let candidateNum = maxNum + 1;
  while (true) {
    const candidate = `CLI-${String(candidateNum).padStart(4, '0')}`;
    const exists = customers.some((c) => c.code === candidate);
    if (!exists) return candidate;
    candidateNum++;
  }
}

/**
 * Generates the next unique sequential vehicle code (CAR-XXXX),
 * ensuring collision-free numbering even after deletions.
 */
export async function generateUniqueVehicleCode(): Promise<string> {
  const vehicles = await prisma.vehicle.findMany({ select: { code: true } });
  let maxNum = 0;
  for (const v of vehicles) {
    const match = v.code.match(/\d+$/);
    if (match) {
      const num = parseInt(match[0], 10);
      if (!isNaN(num) && num > maxNum) maxNum = num;
    }
  }
  let candidateNum = maxNum + 1;
  while (true) {
    const candidate = `CAR-${String(candidateNum).padStart(4, '0')}`;
    const exists = vehicles.some((v) => v.code === candidate);
    if (!exists) return candidate;
    candidateNum++;
  }
}

/**
 * Generates the next unique sequential service order number (OS-XXXX),
 * ensuring collision-free numbering even after deletions.
 */
export async function generateUniqueOrderNumber(): Promise<string> {
  const orders = await prisma.serviceOrder.findMany({ select: { orderNumber: true } });
  let maxNum = 0;
  for (const o of orders) {
    const match = o.orderNumber.match(/\d+$/);
    if (match) {
      const num = parseInt(match[0], 10);
      if (!isNaN(num) && num > maxNum) maxNum = num;
    }
  }
  let candidateNum = maxNum + 1;
  while (true) {
    const candidate = `OS-${String(candidateNum).padStart(4, '0')}`;
    const exists = orders.some((o) => o.orderNumber === candidate);
    if (!exists) return candidate;
    candidateNum++;
  }
}
