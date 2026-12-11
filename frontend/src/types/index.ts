export interface User {
  id: string;
  name: string;
  username: string;
  email: string;
  role: 'ADMIN' | 'GERENTE' | 'ATENDENTE' | 'OPERADOR';
  avatarUrl?: string;
  phone?: string;
  active?: boolean;
  permissions: Permission[];
}

export type Permission =
  | 'DASHBOARD_VIEW' | 'ORDERS_CREATE' | 'KANBAN_MANAGE' | 'CUSTOMERS_MANAGE'
  | 'SERVICES_MANAGE' | 'APPOINTMENTS_MANAGE' | 'PLATES_USE' | 'LOYALTY_MANAGE'
  | 'REPORTS_VIEW' | 'TEAM_MANAGE' | 'FISCAL_MANAGE' | 'FINANCIAL_MANAGE';

export interface Customer {
  id: string;
  code: string;
  name: string;
  phone: string;
  whatsapp: string;
  email?: string;
  document?: string;
  address?: string;
  notes?: string;
  status: string;
  privacyConsent: boolean;
  whatsappAuthorized: boolean;
  consentDate?: string;
  consentOrigin?: string;
  vehicles?: Vehicle[];
  loyaltyCycles?: LoyaltyCycle[];
  loyaltyRewards?: LoyaltyReward[];
  serviceOrders?: ServiceOrder[];
  _count?: {
    serviceOrders: number;
  };
}

export interface Vehicle {
  id: string;
  code: string;
  plate: string;
  vehicleType?: string;
  brand: string;
  model: string;
  color: string;
  year?: number;
  customerId: string;
  notes?: string;
  customer?: Customer;
}

export interface ServiceCategory {
  id: string;
  name: string;
  description?: string;
  order: number;
  services?: Service[];
}

export interface Service {
  id: string;
  name: string;
  description?: string;
  categoryId: string;
  defaultPrice: number;
  estimatedDurationMinutes: number;
  loyaltyEligible: boolean;
  canBeReward: boolean;
  maxDiscountPercent: number;
  active: boolean;
  category?: ServiceCategory;
}

export interface ServiceOrderItem {
  id?: string;
  serviceId: string;
  originalPrice: number;
  adjustedPrice: number;
  discount: number;
  quantity: number;
  employeeId?: string;
  service: Service;
}

export interface ServiceOrder {
  id: string;
  orderNumber: string;
  customerId: string;
  vehicleId: string;
  originalPrice: number;
  adjustedPrice: number;
  discountAmount: number;
  discountJustification?: string;
  finalTotal: number;
  paymentMethod?: 'PIX' | 'CARTAO_CREDITO' | 'CARTAO_DEBITO' | 'DINHEIRO' | 'FATURADO' | 'CREDIARIO';
  paymentStatus: 'PENDENTE' | 'PAGO' | 'PARCIAL' | 'CANCELADO';
  employeeId?: string;
  boxNumber?: number;
  status: 'AGUARDANDO' | 'EM_AVALIACAO' | 'EM_LAVAGEM' | 'EM_DETALHAMENTO' | 'PRONTO' | 'ENTREGUE' | 'CANCELADO';
  entryDate: string;
  finishDate?: string;
  createdAt?: string;
  updatedAt?: string;
  notes?: string;
  photos?: string;
  whatsappStatus: 'NAO_ENVIADO' | 'ENVIADO' | 'FALHA';
  printStatus: 'NAO_IMPRESSO' | 'IMPRESSO';
  fiscalStatus: 'NAO_EMITIDO' | 'EMITIDO' | 'ISENTO';
  customer: Customer;
  vehicle: Vehicle;
  employee?: User;
  items: ServiceOrderItem[];
  statusHistory?: {
    id: string;
    previousStatus?: string;
    newStatus: string;
    timestamp: string;
    notes?: string;
    changedBy?: { name: string };
  }[];
}

export interface LoyaltyCycle {
  id: string;
  customerId: string;
  vehicleId?: string;
  cycleNumber: number;
  targetCount: number;
  validDays: number;
  currentCount: number;
  status: 'ACTIVE' | 'COMPLETED' | 'EXPIRED';
  startDate: string;
  expirationDate: string;
  customer?: Customer;
  vehicle?: Vehicle;
  transactions?: {
    id: string;
    pointsAdded: number;
    type: string;
    notes?: string;
    createdAt: string;
  }[];
}

export interface LoyaltyReward {
  id: string;
  customerId: string;
  rewardType: string;
  isRedeemed: boolean;
  redeemedAt?: string;
  orderId?: string;
  generatedAt: string;
  customer?: Customer;
}

export interface Appointment {
  id: string;
  customerId: string;
  vehicleId: string;
  serviceId: string;
  scheduledAt: string;
  estimatedDuration: number;
  boxNumber?: number;
  status: 'AGENDADO' | 'CONFIRMADO' | 'CANCELADO' | 'CONCLUIDO';
  notes?: string;
  customer: Customer;
  vehicle: Vehicle;
  service: Service;
}

export interface BiReportOrder {
  id: string;
  orderNumber: string;
  entryDate: string;
  customerName: string;
  customerPhone?: string;
  plate: string;
  vehicleModel: string;
  services: string;
  originalPrice: number;
  discountAmount: number;
  finalTotal: number;
  paymentMethod: string;
  paymentStatus: string;
  status: string;
}

export interface BiReportData {
  period: string;
  startDate?: string;
  endDate?: string;
  summary: {
    totalOrders: number;
    grossRevenue: number;
    totalDiscounts: number;
    netRevenue: number;
    paidRevenue: number;
    pendingRevenue: number;
    ticketMedio: number;
    combinedRevenue?: number;
    combinedProfit?: number;
  };
  extraServices?: {
    totalCount: number;
    totalCost: number;
    totalSale: number;
    totalLabor: number;
    totalCharged: number;
    totalProfit: number;
    paidTotal: number;
    pendingTotal: number;
    byCategory: {
      categoryId: string;
      label: string;
      color: string;
      count: number;
      totalCost: number;
      totalSale: number;
      totalLabor: number;
      totalCharged: number;
      totalProfit: number;
    }[];
    items: ExtraServiceOrder[];
  };
  paymentMethods: Record<string, number>;
  topServices: { name: string; count: number; revenue: number }[];
  statusCounts: Record<string, number>;
  timelineData: { date: string; revenue: number; count: number }[];
  orders?: BiReportOrder[];
}

export interface ExtraServiceCategory {
  id: string;
  label: string;
  icon: string;
  color: string;
}

export interface ExtraServiceItem {
  category: string;
  categoryLabel?: string;
  description: string;
  costValue: number;
  saleValue: number;
  laborValue: number;
  laborType: 'RECEITA' | 'CUSTO';
  totalCharged?: number;
  profitValue?: number;
}

export interface ExtraServiceOrder {
  id: string;
  serviceDate: string;
  category: string;
  description: string;
  customerName?: string | null;
  vehiclePlate?: string | null;
  vehicleModel?: string | null;
  costValue: number;
  saleValue: number;
  laborValue: number;
  laborType: 'RECEITA' | 'CUSTO';
  totalCharged: number;
  profitValue: number;
  paymentStatus: 'PAGO' | 'PENDENTE';
  paymentMethod?: string | null;
  notes?: string | null;
  linkedOrderId?: string | null;
  linkedOrderNumber?: string | null;
  items?: ExtraServiceItem[];
  createdAt?: string;
  updatedAt?: string;
}

export interface ExpenseCategory {
  id: string;
  label: string;
  type: 'EXPENSE' | 'REVENUE';
  icon: string;
  color: string;
}

export interface Expense {
  id: string;
  description: string;
  category: string;
  amount: number;
  dueDate: string;
  paymentDate?: string | null;
  status: 'PAGO' | 'PENDENTE';
  paymentMethod?: string | null;
  recipientOrSupplier?: string | null;
  notes?: string | null;
  createdById?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface FinancialSummary {
  periodLabel: string;
  startDate: string;
  endDate: string;
  revenue: {
    totalRevenue: number;
    totalRevenuePaid: number;
    totalRevenuePending: number;
    osRevenuePaid: number;
    osRevenuePending: number;
    totalOsRevenue: number;
    manualRevenuePaid: number;
    manualRevenuePending: number;
    extraServicesPaid?: number;
    extraServicesPending?: number;
    totalExtraServicesRevenue?: number;
    serviceOrdersCount: number;
  };
  extraServices?: {
    count: number;
    totalCharged: number;
    paidTotal: number;
    pendingTotal: number;
    totalCost: number;
    totalProfit: number;
  };
  expenses: {
    totalExpenses: number;
    paidExpenses: number;
    pendingExpenses: number;
    extraServicesCost?: number;
    expensesCount: number;
    pendingCount: number;
  };
  cashBalance: {
    netCashRealized: number;
    netCashProjected: number;
    profitMargin: number;
    status: 'LUCRO' | 'PREJUIZO';
  };
  categoryBreakdown: {
    categoryId: string;
    label: string;
    icon: string;
    color: string;
    total: number;
    paid: number;
    pending: number;
    count: number;
    percentage: number;
  }[];
  dailyTimeline: {
    date: string;
    revenue: number;
    expense: number;
    balance: number;
  }[];
  serviceOrdersList?: {
    id: string;
    orderNumber: string;
    finalTotal: number;
    paymentStatus: 'PAGO' | 'PENDENTE' | string;
    paymentMethod?: string | null;
    status: string;
    entryDate: string;
    customer?: { id: string; name: string; code: string } | null;
    vehicle?: { plate: string; brand: string; model: string } | null;
  }[];
  extraServicesList?: ExtraServiceOrder[];
}

export interface CorporateCustomerOrder {
  id: string;
  orderNumber: string;
  entryDate: string;
  finishDate?: string | null;
  finalTotal: number;
  paymentMethod?: string | null;
  paymentStatus: 'PENDENTE' | 'PAGO' | 'PARCIAL' | 'CANCELADO';
  status: string;
  notes?: string | null;
  vehicle: {
    id: string;
    plate: string;
    brand: string;
    model: string;
    color: string;
  };
  items: {
    id: string;
    quantity: number;
    adjustedPrice: number;
    service: {
      id: string;
      name: string;
    };
  }[];
}

export interface CorporateContract {
  isMonthlyFixed: boolean;
  monthlyFee: number;
  billingDay: number;
  notes?: string | null;
}

export interface CorporateMonthlyInvoice {
  id?: string | null;
  year: number;
  month: number;
  amount: number;
  status: 'PENDENTE' | 'PAGO';
  paymentMethod?: string | null;
  paidAt?: string | null;
  notes?: string | null;
}

export interface CorporateWashLog {
  id: string;
  customerId: string;
  washDate: string;
  vehicleModel: string;
  vehiclePlate: string;
  serviceDescription?: string | null;
  notes?: string | null;
  createdAt?: string;
}

export interface CorporateCustomerSummary {
  id: string;
  code: string;
  name: string;
  phone: string;
  whatsapp: string;
  email?: string | null;
  document?: string | null;
  address?: string | null;
  notes?: string | null;
  vehiclesCount: number;
  vehicles: Vehicle[];
  totalPending: number;
  totalPaid: number;
  totalBilled: number;
  pendingCount: number;
  paidCount: number;
  ordersCount: number;
  orders: CorporateCustomerOrder[];
  contract?: CorporateContract | null;
  monthlyInvoice?: CorporateMonthlyInvoice | null;
  washLogs?: CorporateWashLog[];
}

export interface CorporateBillingResponse {
  summary: {
    companiesCount: number;
    companiesWithPendingCount: number;
    totalPendingAmount: number;
    totalPaidAmount: number;
    totalBilledAmount: number;
    pendingOrdersCount: number;
    month?: number;
    year?: number;
  };
  companies: CorporateCustomerSummary[];
}

export interface QuoteItem {
  description: string;
  quantity: number;
  unitPrice: number;
}

export interface Quote {
  id: string;
  quoteNumber: string;
  customerId?: string | null;
  customerName: string;
  customerPhone?: string | null;
  vehiclePlate?: string | null;
  vehicleModel?: string | null;
  items: QuoteItem[];
  subtotal: number;
  discountAmount: number;
  finalTotal: number;
  validityDays: number;
  paymentConditions?: string | null;
  notes?: string | null;
  status: 'PENDENTE' | 'APROVADO' | 'RECUSADO' | 'CONVERTIDO';
  createdAt: string;
  updatedAt: string;
}

export interface HouseCreditInstallment {
  id: string;
  planGroupId: string;
  sourceType: 'SERVICE_ORDER' | 'EXTRA_SERVICE';
  orderId?: string | null;
  extraServiceId?: string | null;
  customerName: string;
  customerPhone?: string | null;
  vehiclePlate?: string | null;
  vehicleModel?: string | null;
  description: string;
  installmentNumber: number;
  totalInstallments: number;
  amount: number;
  dueDate: string;
  status: 'PAGO' | 'PENDENTE';
  paidAt?: string | null;
  paidMethod?: string | null;
  isOverdue?: boolean;
  notes?: string | null;
}

export interface BreakEvenFixedCost {
  id: string;
  name: string;
  category: string;
  monthlyAmount: number;
  active: boolean;
  notes?: string | null;
}

export interface BreakEvenPayrollMember {
  id: string;
  name: string;
  role: string;
  weeklyAmount: number;
  active: boolean;
  notes?: string | null;
}

export interface BreakEvenPeriodBreakdown {
  osPaid: number;
  osPending: number;
  osCount: number;
  extraPaid: number;
  extraPending: number;
  extraCost: number;
  extraProfit: number;
  extraCount: number;
  manualPaid: number;
  manualPending: number;
  manualCount: number;
  corporateFixedPaid: number;
  corporateFixedPending: number;
  corporateFixedCount: number;
  totalPaid: number;
  totalPending: number;
  totalAll: number;
}

export interface BreakEvenPeriodMetrics {
  label: string;
  startDate: string;
  endDate: string;
  faturado: number;
  metaMinima: number;
  faltaFaturar: number;
  excedente: number;
  percentualAtingido: number;
  atingiuEquilibrio: boolean;
  breakdown: BreakEvenPeriodBreakdown;
}

export interface BreakEvenOverviewResponse {
  generatedAt: string;
  config: {
    operatingDaysPerMonth: number;
    weekStartDay: number;
    revenueMode: 'ALL' | 'PAID';
    weeksPerMonthFactor: number;
  };
  costsStructure: {
    structuralMonthlyTotal: number;
    weeklyPayrollTotal: number;
    activeEmployeesCount: number;
    monthlyPayrollEquivalent: number;
    totalMonthlyFixedCost: number;
    weeklyFixedCost: number;
    dailyFixedCost: number;
    dailyReference26Days: number;
    dailyReference30Days: number;
  };
  periods: {
    day: BreakEvenPeriodMetrics;
    week: BreakEvenPeriodMetrics;
    month: BreakEvenPeriodMetrics;
  };
  fixedCosts: BreakEvenFixedCost[];
  payrollMembers: BreakEvenPayrollMember[];
}
