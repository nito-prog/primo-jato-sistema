export const ALL_PERMISSIONS = [
  'DASHBOARD_VIEW', 'ORDERS_CREATE', 'KANBAN_MANAGE', 'CUSTOMERS_MANAGE',
  'SERVICES_MANAGE', 'APPOINTMENTS_MANAGE', 'PLATES_USE', 'LOYALTY_MANAGE',
  'REPORTS_VIEW', 'TEAM_MANAGE', 'FISCAL_MANAGE', 'FINANCIAL_MANAGE',
] as const;
export type Permission = typeof ALL_PERMISSIONS[number];
export const ROLE_DEFAULT_PERMISSIONS: Record<string, Permission[]> = {
  ADMIN: [...ALL_PERMISSIONS],
  GERENTE: [...ALL_PERMISSIONS],
  ATENDENTE: ['DASHBOARD_VIEW', 'ORDERS_CREATE', 'KANBAN_MANAGE', 'CUSTOMERS_MANAGE', 'APPOINTMENTS_MANAGE', 'PLATES_USE', 'LOYALTY_MANAGE', 'FINANCIAL_MANAGE'],
  OPERADOR: ['DASHBOARD_VIEW', 'KANBAN_MANAGE', 'PLATES_USE'],
};
export function parsePermissions(value: string | null | undefined): Permission[] {
  try {
    const parsed = JSON.parse(value || '[]');
    return Array.isArray(parsed) ? parsed.filter((item): item is Permission => ALL_PERMISSIONS.includes(item)) : [];
  } catch { return []; }
}

