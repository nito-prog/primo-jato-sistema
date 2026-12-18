import React, { useEffect, useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiRequest } from '../services/api';
import {
  Customer,
  ExtraServiceCategory,
  ExtraServiceItem,
  ExtraServiceOrder,
  Service,
  Vehicle,
} from '../types';
import { formatCurrency } from '../utils/currency';
import { CurrencyInput } from '../components/CurrencyInput';
import { VEHICLE_TYPE_OPTIONS, getVehicleTypeShort } from '../utils/vehicleTypes';

const MONTH_NAMES = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
];

const DEFAULT_CATEGORIES: ExtraServiceCategory[] = [
  { id: 'PINTURA_LATARIA', label: 'Pintura de Lataria', icon: 'format_paint', color: '#F59E0B' },
  { id: 'ADESIVAGEM', label: 'Adesivagem / Envelopamento', icon: 'style', color: '#8B5CF6' },
  { id: 'TROCA_LAMPADAS', label: 'Troca de Lâmpadas', icon: 'lightbulb', color: '#EAB308' },
  { id: 'ELETRICA', label: 'Elétrica do Veículo', icon: 'electric_bolt', color: '#06B6D4' },
  { id: 'FUNILARIA', label: 'Funilaria / Martelinho', icon: 'handyman', color: '#EC4899' },
  { id: 'ACESSORIOS', label: 'Instalação de Acessórios', icon: 'settings_input_component', color: '#3B82F6' },
  { id: 'OUTROS', label: 'Outros Serviços', icon: 'build_circle', color: '#10B981' },
];

interface ExtraServicesResponse {
  periodLabel: string;
  items: ExtraServiceOrder[];
  summary: {
    count: number;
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
      totalCharged: number;
      totalCost: number;
      totalProfit: number;
    }[];
  };
}

function todayLocalISO(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function createEmptyItem(category = 'PINTURA_LATARIA'): ExtraServiceItem {
  return {
    category,
    description: '',
    costValue: 0,
    saleValue: 0,
    laborValue: 0,
    laborType: 'RECEITA',
  };
}

function calcItemTotals(it: ExtraServiceItem) {
  if (it.laborType === 'CUSTO') {
    const totalCharged = it.saleValue;
    const totalCost = it.costValue + it.laborValue;
    const profit = totalCharged - totalCost;
    return { totalCharged, totalCost, profit };
  }
  const totalCharged = it.saleValue + it.laborValue;
  const totalCost = it.costValue;
  const profit = totalCharged - totalCost;
  return { totalCharged, totalCost, profit };
}

export const ExtraServicesPage: React.FC = () => {
  const navigate = useNavigate();
  const now = new Date();
  const [selectedMonth, setSelectedMonth] = useState<number>(now.getMonth() + 1);
  const [selectedYear, setSelectedYear] = useState<number>(now.getFullYear());
  const [showAllTime, setShowAllTime] = useState<boolean>(true);

  const [categories, setCategories] = useState<ExtraServiceCategory[]>(DEFAULT_CATEGORIES);
  const [data, setData] = useState<ExtraServicesResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [actionLoading, setActionLoading] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Filters
  const [filterCategory, setFilterCategory] = useState<string>('ALL');
  const [filterStatus, setFilterStatus] = useState<string>('TODOS');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Modal state
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [formDate, setFormDate] = useState<string>(todayLocalISO());
  const [formCustomerName, setFormCustomerName] = useState<string>('');
  const [formVehiclePlate, setFormVehiclePlate] = useState<string>('');
  const [formVehicleModel, setFormVehicleModel] = useState<string>('');
  const [formItems, setFormItems] = useState<ExtraServiceItem[]>([createEmptyItem()]);
  const [formStatus, setFormStatus] = useState<'PAGO' | 'PENDENTE'>('PAGO');
  const [formPaymentMethod, setFormPaymentMethod] = useState<string>('PIX');
  const [formNotes, setFormNotes] = useState<string>('');

  // Novo Tipo de Serviço inline
  const [showNewTypeInput, setShowNewTypeInput] = useState<boolean>(false);
  const [newTypeName, setNewTypeName] = useState<string>('');
  const [savingNewType, setSavingNewType] = useState<boolean>(false);

  // Catálogo de Lavagens (Kanban) + Clientes/Veículos cadastrados
  const [catalogServices, setCatalogServices] = useState<Service[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [employees, setEmployees] = useState<any[]>([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('');
  const [selectedVehicleId, setSelectedVehicleId] = useState<string>('');
  const [customerSearch, setCustomerSearch] = useState<string>('');
  const [showCustomerDropdown, setShowCustomerDropdown] = useState<boolean>(false);

  // Cadastro rápido de cliente dentro do modal
  const [showQuickCustomer, setShowQuickCustomer] = useState<boolean>(false);
  const [quickName, setQuickName] = useState<string>('');
  const [quickPhone, setQuickPhone] = useState<string>('');
  const [quickPlate, setQuickPlate] = useState<string>('');
  const [quickBrand, setQuickBrand] = useState<string>('');
  const [quickModel, setQuickModel] = useState<string>('');
  const [quickColor, setQuickColor] = useState<string>('');
  const [quickType, setQuickType] = useState<string>('CARRO');
  const [quickDuplicatePlate, setQuickDuplicatePlate] = useState<any | null>(null);
  const [savingQuickCustomer, setSavingQuickCustomer] = useState<boolean>(false);

  // Adicionar novo veículo em cliente já cadastrado
  const [showAddVehicleToSelected, setShowAddVehicleToSelected] = useState<boolean>(false);
  const [addVehType, setAddVehType] = useState<string>('CARRO');
  const [addVehPlate, setAddVehPlate] = useState<string>('');
  const [addVehBrand, setAddVehBrand] = useState<string>('');
  const [addVehModel, setAddVehModel] = useState<string>('');
  const [addVehColor, setAddVehColor] = useState<string>('');
  const [savingAddedVehicle, setSavingAddedVehicle] = useState<boolean>(false);

  // Lavagens do sistema selecionadas (enviadas ao Kanban)
  const [selectedWashes, setSelectedWashes] = useState<Service[]>([]);
  const [washSearch, setWashSearch] = useState<string>('');
  const [washBoxNumber, setWashBoxNumber] = useState<number>(1);
  const [washEmployeeId, setWashEmployeeId] = useState<string>('');
  const [lastCreatedKanbanOrder, setLastCreatedKanbanOrder] = useState<string | null>(null);

  // Crediário da Casa em Outros Serviços
  const [esInstallmentsCount, setEsInstallmentsCount] = useState<number>(2);
  const [esIntervalDays, setEsIntervalDays] = useState<number>(30);
  const [esFirstDueDate, setEsFirstDueDate] = useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() + 30);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });
  const [esFirstPaidNow, setEsFirstPaidNow] = useState<boolean>(false);

  const [deletingItem, setDeletingItem] = useState<ExtraServiceOrder | null>(null);

  const showToast = (type: 'success' | 'error', text: string) => {
    setFeedback({ type, text });
    setTimeout(() => setFeedback(null), 3500);
  };

  const loadData = async () => {
    try {
      setLoading(true);
      const [res, cats, servicesRes, customersRes, teamRes] = await Promise.all([
        apiRequest<ExtraServicesResponse>(
          showAllTime
            ? '/extra-services?all=true'
            : `/extra-services?month=${selectedMonth}&year=${selectedYear}`,
          { forceRefresh: true }
        ),
        apiRequest<ExtraServiceCategory[]>('/extra-services/categories', { forceRefresh: true }).catch(
          () => DEFAULT_CATEGORIES
        ),
        apiRequest<Service[]>('/services').catch(() => []),
        apiRequest<{ data: Customer[] }>('/customers?limit=200', { forceRefresh: true }).catch(() => ({ data: [] })),
        apiRequest<any[]>('/team/options').catch(() => []),
      ]);
      setData(res);
      if (cats && cats.length > 0) setCategories(cats);
      setCatalogServices(servicesRes || []);
      setCustomers(customersRes?.data || []);
      setEmployees(teamRes || []);
    } catch (err: any) {
      console.error(err);
      showToast('error', err.message || 'Erro ao carregar serviços extras.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [selectedMonth, selectedYear, showAllTime]);

  // Busca dinâmica no servidor para garantir todos os clientes e veículos atualizados
  useEffect(() => {
    if (!isModalOpen) return;
    const q = customerSearch.trim();
    if (q.length < 2) return;
    const timer = setTimeout(async () => {
      try {
        const res = await apiRequest<{ data: Customer[] }>(
          `/customers?search=${encodeURIComponent(q)}&limit=50`,
          { forceRefresh: true }
        );
        if (res?.data && res.data.length > 0) {
          setCustomers((prev) => {
            const map = new Map(prev.map((c) => [c.id, c]));
            res.data.forEach((c) => map.set(c.id, c));
            return Array.from(map.values());
          });
        }
      } catch {
        // fallback silencioso na lista local
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [customerSearch, isModalOpen]);

  const handlePrevMonth = () => {
    setShowAllTime(false);
    if (selectedMonth === 1) {
      setSelectedMonth(12);
      setSelectedYear((y) => y - 1);
    } else {
      setSelectedMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    setShowAllTime(false);
    if (selectedMonth === 12) {
      setSelectedMonth(1);
      setSelectedYear((y) => y + 1);
    } else {
      setSelectedMonth((m) => m + 1);
    }
  };

  const resetModalForm = () => {
    setEditingId(null);
    setFormError(null);
    setFormDate(todayLocalISO());
    setFormCustomerName('');
    setFormVehiclePlate('');
    setFormVehicleModel('');
    setSelectedCustomerId('');
    setSelectedVehicleId('');
    setCustomerSearch('');
    setShowCustomerDropdown(false);
    setShowQuickCustomer(false);
    setQuickName('');
    setQuickPhone('');
    setQuickPlate('');
    setQuickBrand('');
    setQuickModel('');
    setQuickColor('');
    setQuickDuplicatePlate(null);
    setSelectedWashes([]);
    setWashSearch('');
    setWashBoxNumber(1);
    setWashEmployeeId('');
    setFormItems([createEmptyItem(categories[0]?.id || 'PINTURA_LATARIA')]);
    setFormStatus('PAGO');
    setFormPaymentMethod('PIX');
    setFormNotes('');
    setEsInstallmentsCount(2);
    setEsIntervalDays(30);
    setEsFirstPaidNow(false);
    setShowNewTypeInput(false);
    setNewTypeName('');
  };

  const openNewModal = () => {
    resetModalForm();
    setIsModalOpen(true);
  };

  const openEditModal = (item: ExtraServiceOrder) => {
    setEditingId(item.id);
    const d = new Date(item.serviceDate);
    setFormDate(
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    );
    setFormCustomerName(item.customerName || '');
    setFormVehiclePlate(item.vehiclePlate || '');
    setFormVehicleModel(item.vehicleModel || '');
    setCustomerSearch(item.customerName || '');
    setShowCustomerDropdown(false);
    setShowQuickCustomer(false);
    setSelectedWashes([]);
    setWashSearch('');
    setWashBoxNumber(1);
    setWashEmployeeId('');

    // Auto-vincular cliente/veículo existente pela placa ou nome
    const cleanP = (item.vehiclePlate || '').replace(/[^A-Za-z0-9]/g, '').toUpperCase();
    const matchedCust = customers.find(
      (c) =>
        (cleanP && c.vehicles?.some((v) => v.plate.replace(/[^A-Za-z0-9]/g, '').toUpperCase() === cleanP)) ||
        (item.customerName && c.name.toLowerCase() === item.customerName.trim().toLowerCase())
    );
    if (matchedCust) {
      setSelectedCustomerId(matchedCust.id);
      const matchedVeh =
        matchedCust.vehicles?.find(
          (v) => cleanP && v.plate.replace(/[^A-Za-z0-9]/g, '').toUpperCase() === cleanP
        ) || matchedCust.vehicles?.[0];
      setSelectedVehicleId(matchedVeh?.id || '');
    } else {
      setSelectedCustomerId('');
      setSelectedVehicleId('');
    }
    if (item.items && item.items.length > 0) {
      setFormItems(
        item.items.map((sub) => ({
          category: sub.category,
          categoryLabel: sub.categoryLabel,
          description: sub.description,
          costValue: Number(sub.costValue || 0),
          saleValue: Number(sub.saleValue || 0),
          laborValue: Number(sub.laborValue || 0),
          laborType: sub.laborType === 'CUSTO' ? 'CUSTO' : 'RECEITA',
        }))
      );
    } else {
      setFormItems([
        {
          category: item.category,
          description: item.description,
          costValue: Number(item.costValue || 0),
          saleValue: Number(item.saleValue || 0),
          laborValue: Number(item.laborValue || 0),
          laborType: item.laborType === 'CUSTO' ? 'CUSTO' : 'RECEITA',
        },
      ]);
    }
    setFormStatus(item.paymentStatus);
    setFormPaymentMethod(item.paymentMethod || 'PIX');
    setFormNotes(item.notes || '');
    setShowNewTypeInput(false);
    setNewTypeName('');
    setIsModalOpen(true);
  };

  const updateFormItem = (index: number, patch: Partial<ExtraServiceItem>) => {
    setFormItems((prev) => prev.map((it, idx) => (idx === index ? { ...it, ...patch } : it)));
  };

  const addFormItem = () => {
    const nextCat = categories[formItems.length % categories.length]?.id || 'OUTROS';
    setFormItems((prev) => [...prev, createEmptyItem(nextCat)]);
  };

  const removeFormItem = (index: number) => {
    if (formItems.length <= 1) return;
    setFormItems((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleCreateCustomCategory = async () => {
    if (!newTypeName.trim()) return;
    try {
      setSavingNewType(true);
      const created = await apiRequest<ExtraServiceCategory>('/extra-services/categories', {
        method: 'POST',
        body: JSON.stringify({ label: newTypeName.trim() }),
      });
      setCategories((prev) =>
        prev.some((c) => c.id === created.id) ? prev : [...prev, created]
      );
      // Atribui ao último item se ele ainda estiver sem descrição
      const lastIdx = formItems.length - 1;
      if (lastIdx >= 0) {
        updateFormItem(lastIdx, { category: created.id, categoryLabel: created.label });
      }
      setNewTypeName('');
      setShowNewTypeInput(false);
      showToast('success', `Tipo "${created.label}" adicionado!`);
    } catch (err: any) {
      showToast('error', err.message || 'Erro ao criar tipo de serviço.');
    } finally {
      setSavingNewType(false);
    }
  };

  // Totais ao vivo do veículo
  const previewTotals = useMemo(() => {
    return formItems.reduce(
      (acc, it) => {
        const { totalCharged, totalCost, profit } = calcItemTotals(it);
        return {
          totalCharged: acc.totalCharged + totalCharged,
          totalCost: acc.totalCost + totalCost,
          totalLabor: acc.totalLabor + (it.laborValue || 0),
          totalProfit: acc.totalProfit + profit,
        };
      },
      { totalCharged: 0, totalCost: 0, totalLabor: 0, totalProfit: 0 }
    );
  }, [formItems]);

  const previewMargin =
    previewTotals.totalCharged > 0
      ? (previewTotals.totalProfit / previewTotals.totalCharged) * 100
      : 0;

  const filteredCustomers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    if (!q) return customers.slice(0, 15);
    return customers
      .filter((c) => {
        const hitName = c.name.toLowerCase().includes(q);
        const hitPhone = (c.phone || '').toLowerCase().includes(q);
        const hitPlate = c.vehicles?.some((v) => v.plate.toLowerCase().includes(q));
        return hitName || hitPhone || hitPlate;
      })
      .slice(0, 15);
  }, [customers, customerSearch]);

  const selectedCustomerObj = useMemo(
    () => customers.find((c) => c.id === selectedCustomerId) || null,
    [customers, selectedCustomerId]
  );
  const selectedCustomerVehicles = selectedCustomerObj?.vehicles || [];

  const handleSelectCustomerVehicle = (v: Vehicle) => {
    setSelectedVehicleId(v.id);
    setFormVehiclePlate(v.plate);
    setFormVehicleModel(`${v.brand} ${v.model}`.trim());
  };

  const handlePickCustomer = async (c: Customer) => {
    const searchNorm = customerSearch.trim().replace(/[^A-Za-z0-9]/g, '').toLowerCase();
    setSelectedCustomerId(c.id);
    setFormCustomerName(c.name);
    setCustomerSearch(c.name);
    setShowCustomerDropdown(false);
    setShowAddVehicleToSelected(false);

    const pickFromList = (vehicles: Vehicle[]) => {
      if (!vehicles || vehicles.length === 0) {
        setSelectedVehicleId('');
        return;
      }
      const matched =
        (searchNorm
          ? vehicles.find((v) =>
              v.plate.replace(/[^A-Za-z0-9]/g, '').toLowerCase().includes(searchNorm)
            )
          : undefined) || vehicles[0];
      handleSelectCustomerVehicle(matched);
    };

    pickFromList(c.vehicles || []);

    // Busca ficha completa do cliente para garantir que todos os veículos cadastrados dele apareçam
    try {
      const full = await apiRequest<Customer>(`/customers/${c.id}`, { forceRefresh: true });
      if (full && Array.isArray(full.vehicles)) {
        setCustomers((prev) =>
          prev.map((item) => (item.id === full.id ? { ...item, vehicles: full.vehicles } : item))
        );
        pickFromList(full.vehicles);
      }
    } catch {
      // mantém veículos já carregados
    }
  };

  const handleAddVehicleToSelectedCustomer = async () => {
    if (!selectedCustomerId) return;
    const cleanPlate = addVehPlate.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
    if (cleanPlate.length < 7) {
      showToast('error', 'Informe uma placa válida para o novo veículo.');
      return;
    }
    try {
      setSavingAddedVehicle(true);
      const createdVeh = await apiRequest<Vehicle>('/vehicles', {
        method: 'POST',
        body: JSON.stringify({
          customerId: selectedCustomerId,
          plate: cleanPlate,
          vehicleType: addVehType,
          brand: addVehBrand.trim() || 'Geral',
          model: addVehModel.trim() || 'Modelo Padrão',
          color: addVehColor.trim() || 'Preto',
        }),
      });
      setCustomers((prev) =>
        prev.map((c) =>
          c.id === selectedCustomerId
            ? { ...c, vehicles: [...(c.vehicles || []), createdVeh] }
            : c
        )
      );
      handleSelectCustomerVehicle(createdVeh);
      setAddVehPlate('');
      setAddVehBrand('');
      setAddVehModel('');
      setAddVehColor('');
      setAddVehType('CARRO');
      setShowAddVehicleToSelected(false);
      showToast('success', `Veículo ${createdVeh.plate} adicionado ao cliente e selecionado!`);
    } catch (err: any) {
      showToast('error', err.message || 'Erro ao adicionar veículo.');
    } finally {
      setSavingAddedVehicle(false);
    }
  };

  const handleQuickCreateCustomer = async () => {
    if (!quickName.trim() || !quickPhone.trim() || !quickPlate.trim()) {
      showToast('error', 'Preencha Nome, Telefone e Placa para cadastrar o cliente.');
      return;
    }
    const cleanPlate = quickPlate.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
    try {
      setSavingQuickCustomer(true);
      if (cleanPlate.length >= 7) {
        const check = await apiRequest<{ exists: boolean; vehicle?: any }>(
          `/vehicles/check-plate/${encodeURIComponent(cleanPlate)}`,
          { forceRefresh: true }
        ).catch(() => ({ exists: false, vehicle: undefined }));
        if (check.exists && check.vehicle) {
          setQuickDuplicatePlate(check.vehicle);
          showToast(
            'error',
            `Placa ${check.vehicle.plate} já cadastrada para ${check.vehicle.customer.name}.`
          );
          return;
        }
      }
      setQuickDuplicatePlate(null);

      const createdCust = await apiRequest<Customer>('/customers', {
        method: 'POST',
        body: JSON.stringify({
          name: quickName.trim(),
          phone: quickPhone.trim(),
          whatsapp: quickPhone.trim(),
        }),
      });
      const createdVeh = await apiRequest<Vehicle>('/vehicles', {
        method: 'POST',
        body: JSON.stringify({
          customerId: createdCust.id,
          plate: cleanPlate,
          vehicleType: quickType,
          brand: quickBrand.trim() || 'Geral',
          model: quickModel.trim() || 'Modelo Padrão',
          color: quickColor.trim() || 'Preto',
        }),
      });

      createdCust.vehicles = [createdVeh];
      setCustomers((prev) => [createdCust, ...prev]);
      setSelectedCustomerId(createdCust.id);
      setSelectedVehicleId(createdVeh.id);
      setFormCustomerName(createdCust.name);
      setFormVehiclePlate(createdVeh.plate);
      setFormVehicleModel(`${createdVeh.brand} ${createdVeh.model}`.trim());
      setCustomerSearch(`${createdCust.name} (${createdVeh.plate})`);
      setShowQuickCustomer(false);
      showToast('success', `Cliente ${createdCust.name} cadastrado e selecionado!`);
    } catch (err: any) {
      showToast('error', err.message || 'Erro ao cadastrar cliente.');
    } finally {
      setSavingQuickCustomer(false);
    }
  };

  const toggleWashService = (srv: Service) => {
    setSelectedWashes((prev) =>
      prev.some((s) => s.id === srv.id) ? prev.filter((s) => s.id !== srv.id) : [...prev, srv]
    );
  };

  const washesTotal = selectedWashes.reduce((acc, s) => acc + s.defaultPrice, 0);

  const filteredCatalogServices = useMemo(() => {
    const q = washSearch.trim().toLowerCase();
    if (!q) return catalogServices;
    return catalogServices.filter((s) => s.name.toLowerCase().includes(q));
  }, [catalogServices, washSearch]);

  const ensureCustomerAndVehicleForOrder = async (): Promise<{ customerId: string; vehicleId: string }> => {
    if (selectedCustomerId && selectedVehicleId) {
      return { customerId: selectedCustomerId, vehicleId: selectedVehicleId };
    }

    const cleanPlate = formVehiclePlate.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
    if (cleanPlate.length >= 7) {
      const check = await apiRequest<{ exists: boolean; vehicle?: any }>(
        `/vehicles/check-plate/${encodeURIComponent(cleanPlate)}`,
        { forceRefresh: true }
      ).catch(() => ({ exists: false, vehicle: undefined }));
      if (check.exists && check.vehicle) {
        setSelectedCustomerId(check.vehicle.customer.id);
        setSelectedVehicleId(check.vehicle.id);
        return { customerId: check.vehicle.customer.id, vehicleId: check.vehicle.id };
      }
    }

    if (!formCustomerName.trim() && !cleanPlate) {
      throw new Error(
        'Informe o Nome do Cliente e a Placa (ou selecione um cliente cadastrado) para gerar a Ordem de Serviço da lavagem.'
      );
    }

    let custId = selectedCustomerId;
    if (!custId) {
      const createdCust = await apiRequest<Customer>('/customers', {
        method: 'POST',
        body: JSON.stringify({
          name: formCustomerName.trim() || `Cliente ${cleanPlate}`,
          phone: '00000000000',
          whatsapp: '00000000000',
        }),
      });
      custId = createdCust.id;
    }

    const plateToSave = cleanPlate.length >= 5 ? cleanPlate : `AV${Date.now().toString().slice(-5)}`;
    const modelParts = (formVehicleModel || '').trim().split(/\s+/);
    const brand = modelParts[0] || 'Geral';
    const model = modelParts.slice(1).join(' ') || modelParts[0] || 'Veículo';

    const createdVeh = await apiRequest<Vehicle>('/vehicles', {
      method: 'POST',
      body: JSON.stringify({
        customerId: custId,
        plate: plateToSave,
        brand,
        model,
        color: 'Não informada',
      }),
    });

    setSelectedCustomerId(custId);
    setSelectedVehicleId(createdVeh.id);
    return { customerId: custId, vehicleId: createdVeh.id };
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const filledExtraItems = formItems.filter(
      (it) =>
        it.description.trim().length > 0 ||
        (it.saleValue || 0) > 0 ||
        (it.laborValue || 0) > 0 ||
        (it.costValue || 0) > 0
    );

    if (selectedWashes.length === 0 && filledExtraItems.length === 0) {
      const msg = 'Selecione pelo menos uma lavagem do sistema ou preencha um serviço extra.';
      setFormError(msg);
      showToast('error', msg);
      return;
    }

    for (let i = 0; i < filledExtraItems.length; i++) {
      const it = filledExtraItems[i];
      if ((it.saleValue || 0) <= 0 && (it.laborValue || 0) <= 0) {
        const msg = `Informe o valor da venda ou mão de obra do Serviço #${i + 1}.`;
        setFormError(msg);
        showToast('error', msg);
        return;
      }
    }

    try {
      setActionLoading(true);
      let createdKanbanId: string | null = null;
      let createdKanbanNumber: string | null = null;

      // 1. Se houver lavagens do catálogo selecionadas, cria O.S. real (igual Nova Ordem de Serviço)
      if (selectedWashes.length > 0) {
        const { customerId, vehicleId } = await ensureCustomerAndVehicleForOrder();
        const createdOrder = await apiRequest<any>('/orders', {
          method: 'POST',
          body: JSON.stringify({
            customerId,
            vehicleId,
            items: selectedWashes.map((s) => ({
              serviceId: s.id,
              quantity: 1,
              originalPrice: s.defaultPrice,
              adjustedPrice: s.defaultPrice,
              discount: 0,
            })),
            discountAmount: 0,
            boxNumber: washBoxNumber,
            employeeId: washEmployeeId || undefined,
            paymentMethod: formPaymentMethod === 'TRANSFERENCIA' ? 'PIX' : formPaymentMethod,
            paymentStatus: formPaymentMethod === 'CREDIARIO' ? 'PENDENTE' : formStatus,
            ...(formPaymentMethod === 'CREDIARIO'
              ? {
                  installmentPlan: {
                    installmentsCount: esInstallmentsCount,
                    intervalDays: esIntervalDays,
                    firstDueDate: esFirstDueDate,
                    firstPaidNow: esFirstPaidNow,
                    firstPaidMethod: 'PIX',
                  },
                }
              : {}),
            entryDate: formDate,
            notes: formNotes.trim() || undefined,
          }),
        });
        createdKanbanId = createdOrder?.id || null;
        createdKanbanNumber = createdOrder?.orderNumber || 'Nova O.S.';
        setLastCreatedKanbanOrder(createdKanbanNumber);
      }

      // 2. Se houver Outros Serviços preenchidos (ou se estiver editando um registro de Outros Serviços), salva em Outros Serviços
      if (filledExtraItems.length > 0 || (editingId && filledExtraItems.length > 0)) {
        const itemsToSend = filledExtraItems.map((it) => {
          const catLabel = getCategoryMeta(it.category).label;
          return {
            ...it,
            categoryLabel: catLabel,
            description: it.description.trim() || catLabel,
          };
        });

        const payload = {
          serviceDate: formDate,
          customerName: formCustomerName.trim() || null,
          vehiclePlate: formVehiclePlate.trim().toUpperCase() || null,
          vehicleModel: formVehicleModel.trim() || null,
          items: itemsToSend,
          paymentStatus: formPaymentMethod === 'CREDIARIO' ? 'PENDENTE' : formStatus,
          paymentMethod: formPaymentMethod,
          notes: formNotes.trim() || null,
          linkedOrderId: createdKanbanId || undefined,
          linkedOrderNumber: createdKanbanNumber || undefined,
          ...(formPaymentMethod === 'CREDIARIO'
            ? {
                installmentPlan: {
                  installmentsCount: esInstallmentsCount,
                  intervalDays: esIntervalDays,
                  firstDueDate: esFirstDueDate,
                  firstPaidNow: esFirstPaidNow,
                  firstPaidMethod: 'PIX',
                },
              }
            : {}),
        };

        if (editingId) {
          await apiRequest(`/extra-services/${editingId}`, {
            method: 'PUT',
            body: JSON.stringify(payload),
          });
        } else {
          await apiRequest('/extra-services', {
            method: 'POST',
            body: JSON.stringify(payload),
          });
        }
      }

      if (createdKanbanNumber && filledExtraItems.length > 0) {
        showToast('success', `O.S. #${createdKanbanNumber} enviada para o Kanban + Outros Serviços lançados!`);
      } else if (createdKanbanNumber) {
        showToast('success', `O.S. #${createdKanbanNumber} enviada para o Kanban de Lavagem!`);
      } else {
        showToast('success', editingId ? 'Serviço atualizado com sucesso!' : 'Serviços lançados com sucesso!');
      }

      resetModalForm();
      setIsModalOpen(false);
      await loadData();
    } catch (err: any) {
      const msg = err.message || 'Erro ao salvar lançamento.';
      setFormError(msg);
      showToast('error', msg);
    } finally {
      setActionLoading(false);
    }
  };

  const handleToggleStatus = async (item: ExtraServiceOrder) => {
    try {
      await apiRequest(`/extra-services/${item.id}/toggle-status`, { method: 'PATCH' });
      showToast('success', `Status alterado para ${item.paymentStatus === 'PAGO' ? 'Pendente' : 'Pago'}`);
      await loadData();
    } catch (err: any) {
      showToast('error', err.message || 'Erro ao alterar status.');
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deletingItem) return;
    try {
      setActionLoading(true);
      await apiRequest(`/extra-services/${deletingItem.id}`, { method: 'DELETE' });
      showToast('success', 'Lançamento excluído.');
      setDeletingItem(null);
      await loadData();
    } catch (err: any) {
      showToast('error', err.message || 'Erro ao excluir.');
    } finally {
      setActionLoading(false);
    }
  };

  const getCategoryMeta = (catId: string) =>
    categories.find((c) => c.id === catId) || {
      id: catId,
      label: catId === 'MULTIPLOS' ? 'Múltiplos Serviços' : catId.replace(/_/g, ' '),
      icon: 'build_circle',
      color: '#FEBA31',
    };

  const filteredItems = useMemo(() => {
    if (!data?.items) return [];
    return data.items.filter((item) => {
      if (filterCategory !== 'ALL') {
        const hitMain = item.category === filterCategory;
        const hitSub = item.items?.some((sub) => sub.category === filterCategory);
        if (!hitMain && !hitSub) return false;
      }
      if (filterStatus !== 'TODOS' && item.paymentStatus !== filterStatus) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const hit =
          item.description.toLowerCase().includes(q) ||
          (item.customerName || '').toLowerCase().includes(q) ||
          (item.vehiclePlate || '').toLowerCase().includes(q) ||
          (item.vehicleModel || '').toLowerCase().includes(q) ||
          item.items?.some((sub) => sub.description.toLowerCase().includes(q));
        if (!hit) return false;
      }
      return true;
    });
  }, [data, filterCategory, filterStatus, searchQuery]);

  const summary = data?.summary;
  const profitMargin =
    summary && summary.totalCharged > 0
      ? (summary.totalProfit / summary.totalCharged) * 100
      : 0;

  return (
    <div className="space-y-6 pb-12">
      {feedback && (
        <div
          className={`fixed top-4 right-4 z-[100] flex items-center gap-2 px-4 py-3 rounded-lg shadow-xl text-sm font-medium border animate-fade-in ${
            feedback.type === 'success'
              ? 'bg-surface-container border-color-success text-color-success'
              : 'bg-surface-container border-color-error text-color-error'
          }`}
        >
          <span className="material-symbols-outlined text-lg">
            {feedback.type === 'success' ? 'check_circle' : 'error'}
          </span>
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-surface-container-highest pb-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-main-gold text-2xl">build_circle</span>
            <h1 className="font-headline text-2xl md:text-3xl font-bold text-brand-white">
              Outros Serviços
            </h1>
          </div>
          <p className="text-xs md:text-sm text-brand-gray mt-1">
            Pintura de lataria, adesivagem, troca de lâmpadas, elétrica, acessórios e múltiplos serviços por veículo.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center bg-surface-container border border-surface-container-highest rounded-lg p-1">
            <button
              onClick={handlePrevMonth}
              className="p-1.5 text-brand-gray hover:text-main-gold hover:bg-surface-container-high rounded transition"
            >
              <span className="material-symbols-outlined text-base">chevron_left</span>
            </button>
            <div className="flex items-center gap-1.5 px-2">
              <select
                value={selectedMonth}
                onChange={(e) => {
                  setShowAllTime(false);
                  setSelectedMonth(Number(e.target.value));
                }}
                className="bg-transparent text-brand-white font-medium text-xs md:text-sm focus:outline-none cursor-pointer"
              >
                {MONTH_NAMES.map((name, idx) => (
                  <option key={name} value={idx + 1} className="bg-graphite-black">
                    {name}
                  </option>
                ))}
              </select>
              <select
                value={selectedYear}
                onChange={(e) => {
                  setShowAllTime(false);
                  setSelectedYear(Number(e.target.value));
                }}
                className="bg-transparent text-main-gold font-bold text-xs md:text-sm focus:outline-none cursor-pointer"
              >
                {[2024, 2025, 2026, 2027].map((y) => (
                  <option key={y} value={y} className="bg-graphite-black">
                    {y}
                  </option>
                ))}
              </select>
            </div>
            <button
              onClick={handleNextMonth}
              className="p-1.5 text-brand-gray hover:text-main-gold hover:bg-surface-container-high rounded transition"
            >
              <span className="material-symbols-outlined text-base">chevron_right</span>
            </button>
          </div>

          <button
            onClick={() => {
              const d = new Date();
              setShowAllTime(false);
              setSelectedMonth(d.getMonth() + 1);
              setSelectedYear(d.getFullYear());
            }}
            className={`px-2.5 py-1.5 text-xs font-semibold border rounded-lg transition ${
              !showAllTime
                ? 'bg-main-gold/20 text-main-gold border-main-gold/40'
                : 'text-brand-gray hover:text-brand-white bg-surface-container hover:bg-surface-container-high border-surface-container-highest'
            }`}
          >
            Mês Atual
          </button>

          <button
            onClick={() => setShowAllTime(true)}
            className={`px-2.5 py-1.5 text-xs font-bold border rounded-lg transition ${
              showAllTime
                ? 'bg-main-gold text-deep-black border-main-gold'
                : 'text-brand-gray hover:text-brand-white bg-surface-container hover:bg-surface-container-high border-surface-container-highest'
            }`}
          >
            Ver Todos
          </button>

          <button
            onClick={openNewModal}
            className="flex items-center gap-1.5 px-4 py-2 bg-main-gold hover:bg-bright-gold text-deep-black font-bold text-xs md:text-sm rounded-lg shadow-gold-glow transition"
          >
            <span className="material-symbols-outlined text-base">add_circle</span>
            <span>+ Lançar Serviço</span>
          </button>
        </div>
      </div>

      {lastCreatedKanbanOrder && (
        <div className="p-3 rounded-xl bg-color-success/10 border border-color-success/40 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 text-color-success font-semibold">
            <span className="material-symbols-outlined text-base">view_kanban</span>
            <span>
              Lavagem O.S. #{lastCreatedKanbanOrder} enviada para a Fila de Lavagem / Kanban!
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => navigate('/kanban')}
              className="px-3 py-1 rounded bg-color-success text-deep-black font-bold text-[11px] uppercase"
            >
              Abrir Kanban
            </button>
            <button
              onClick={() => setLastCreatedKanbanOrder(null)}
              className="text-brand-gray hover:text-brand-white"
            >
              <span className="material-symbols-outlined text-sm">close</span>
            </button>
          </div>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-graphite-black border border-surface-container-highest rounded-xl p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs uppercase font-bold tracking-wider text-color-success">
              Total Faturado
            </span>
            <span className="material-symbols-outlined text-color-success text-lg">payments</span>
          </div>
          <p className="font-headline text-2xl font-extrabold text-color-success mt-2">
            {formatCurrency(summary?.totalCharged || 0)}
          </p>
          <p className="text-[11px] text-brand-gray mt-1">
            Pagos: <strong className="text-brand-white">{formatCurrency(summary?.paidTotal || 0)}</strong>
            {(summary?.pendingTotal || 0) > 0 && (
              <> • A receber: <strong className="text-color-warning">{formatCurrency(summary?.pendingTotal || 0)}</strong></>
            )}
          </p>
        </div>

        <div className="bg-graphite-black border border-surface-container-highest rounded-xl p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs uppercase font-bold tracking-wider text-color-error">
              Custo (Peças / Insumos)
            </span>
            <span className="material-symbols-outlined text-color-error text-lg">shopping_cart</span>
          </div>
          <p className="font-headline text-2xl font-extrabold text-color-error mt-2">
            {formatCurrency(summary?.totalCost || 0)}
          </p>
          <p className="text-[11px] text-brand-gray mt-1">
            Venda de peças/serv.: <strong className="text-brand-white">{formatCurrency(summary?.totalSale || 0)}</strong>
          </p>
        </div>

        <div className="bg-graphite-black border border-surface-container-highest rounded-xl p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs uppercase font-bold tracking-wider text-blue-400">
              Total Mão de Obra
            </span>
            <span className="material-symbols-outlined text-blue-400 text-lg">engineering</span>
          </div>
          <p className="font-headline text-2xl font-extrabold text-blue-400 mt-2">
            {formatCurrency(summary?.totalLabor || 0)}
          </p>
          <p className="text-[11px] text-brand-gray mt-1">
            {summary?.count || 0} veículo(s) atendido(s) no mês
          </p>
        </div>

        <div className="bg-graphite-black border-2 border-main-gold/70 bg-gradient-to-b from-main-gold/5 to-transparent rounded-xl p-4 shadow-lg">
          <div className="flex items-center justify-between">
            <span className="text-xs uppercase font-bold tracking-wider text-main-gold">
              Lucro Líquido
            </span>
            <span className="text-[10px] px-2 py-0.5 rounded font-bold bg-color-success/15 text-color-success border border-color-success/30">
              {profitMargin.toFixed(1)}% margem
            </span>
          </div>
          <p
            className={`font-headline text-2xl font-extrabold mt-2 ${
              (summary?.totalProfit ?? 0) >= 0 ? 'text-bright-gold' : 'text-color-error'
            }`}
          >
            {formatCurrency(summary?.totalProfit || 0)}
          </p>
          <p className="text-[11px] text-brand-gray mt-1">
            Ganho real após descontar custos
          </p>
        </div>
      </div>

      {/* Category Breakdown Pills */}
      {summary && summary.byCategory.length > 0 && (
        <div className="bg-graphite-black border border-surface-container-highest rounded-xl p-4">
          <h3 className="text-xs font-bold uppercase tracking-wider text-outline mb-3">
            Resumo por Tipo de Serviço
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {summary.byCategory.map((cat) => (
              <div
                key={cat.categoryId}
                onClick={() =>
                  setFilterCategory(filterCategory === cat.categoryId ? 'ALL' : cat.categoryId)
                }
                className={`p-3 rounded-lg border cursor-pointer transition ${
                  filterCategory === cat.categoryId
                    ? 'bg-surface-container-high border-main-gold'
                    : 'bg-surface-container-lowest border-surface-container-highest hover:border-main-gold/40'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-brand-white truncate">{cat.label}</span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-surface-container text-brand-gray">
                    {cat.count}x
                  </span>
                </div>
                <div className="mt-2 flex items-center justify-between text-[11px]">
                  <span className="text-brand-gray">
                    Fat.: <strong className="text-brand-white">{formatCurrency(cat.totalCharged)}</strong>
                  </span>
                  <span className="text-color-success font-bold">
                    Lucro: {formatCurrency(cat.totalProfit)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Filtros & Busca */}
      <div className="bg-graphite-black border border-surface-container-highest rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={filterCategory}
            onChange={(e) => setFilterCategory(e.target.value)}
            className="bg-surface-container-lowest border border-surface-container-highest rounded-lg px-3 py-1.5 text-xs text-brand-white focus:outline-none focus:border-main-gold"
          >
            <option value="ALL">Todas as Categorias</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>

          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="bg-surface-container-lowest border border-surface-container-highest rounded-lg px-3 py-1.5 text-xs text-brand-white focus:outline-none focus:border-main-gold"
          >
            <option value="TODOS">Todos os Status</option>
            <option value="PAGO">Pago</option>
            <option value="PENDENTE">Pendente</option>
          </select>
        </div>

        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <span className="material-symbols-outlined text-outline text-base absolute left-2.5 top-1/2 -translate-y-1/2">
            search
          </span>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar descrição, cliente, placa..."
            className="w-full bg-surface-container-lowest border border-surface-container-highest rounded-lg pl-8 pr-3 py-1.5 text-xs text-brand-white focus:outline-none focus:border-main-gold"
          />
        </div>
      </div>

      {/* Lista de Serviços Lançados */}
      <div className="bg-graphite-black border border-surface-container-highest rounded-xl overflow-hidden">
        {loading ? (
          <div className="py-16 text-center text-main-gold">
            <span className="material-symbols-outlined animate-spin text-3xl">sync</span>
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="py-14 text-center text-brand-gray text-sm space-y-2">
            <span className="material-symbols-outlined text-4xl text-outline block">build_circle</span>
            <p>Nenhum serviço extra lançado neste período.</p>
            <button
              onClick={openNewModal}
              className="mt-2 px-4 py-2 bg-main-gold hover:bg-bright-gold text-deep-black font-bold text-xs rounded-lg"
            >
              + Lançar Primeiro Serviço
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-surface-container-highest bg-surface-container text-outline uppercase text-[10px]">
                  <th className="py-3 px-4">Data</th>
                  <th className="py-3 px-4">Serviços Realizados</th>
                  <th className="py-3 px-4">Cliente / Veículo</th>
                  <th className="py-3 px-4 text-right">Custo</th>
                  <th className="py-3 px-4 text-right">Venda</th>
                  <th className="py-3 px-4 text-right">Mão de Obra</th>
                  <th className="py-3 px-4 text-right">Total Cobrado</th>
                  <th className="py-3 px-4 text-right">Lucro</th>
                  <th className="py-3 px-4 text-center">Status</th>
                  <th className="py-3 px-4 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-container-highest/60">
                {filteredItems.map((item) => {
                  const subItems = item.items && item.items.length > 0 ? item.items : null;
                  return (
                    <tr key={item.id} className="hover:bg-surface-container/40 transition">
                      <td className="py-3 px-4 font-mono text-brand-gray whitespace-nowrap align-top">
                        {new Date(item.serviceDate).toLocaleDateString('pt-BR')}
                      </td>
                      <td className="py-3 px-4 align-top">
                        {subItems ? (
                          <div className="space-y-1.5">
                            {subItems.map((sub, idx) => {
                              const cat = getCategoryMeta(sub.category);
                              return (
                                <div key={idx} className="flex flex-wrap items-center gap-1.5">
                                  <span
                                    className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded"
                                    style={{ backgroundColor: `${cat.color}20`, color: cat.color }}
                                  >
                                    <span className="material-symbols-outlined text-xs">{cat.icon}</span>
                                    {cat.label}
                                  </span>
                                  <span className="font-semibold text-brand-white">
                                    {sub.description}
                                  </span>
                                  {(() => {
                                    const t = calcItemTotals(sub);
                                    const displayCharged = typeof sub.totalCharged === 'number' ? sub.totalCharged : t.totalCharged;
                                    const displayCost = sub.laborType === 'CUSTO' ? t.totalCost : sub.costValue;
                                    return (
                                      <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-surface-container text-brand-gray border border-surface-container-highest">
                                        {formatCurrency(displayCharged)}
                                        {displayCost > 0 ? ` • Custo: ${formatCurrency(displayCost)}` : ''}
                                      </span>
                                    );
                                  })()}
                                </div>
                              );
                            })}
                          </div>
                        ) : (
                          <>
                            <span className="text-[10px] font-bold text-main-gold">
                              {getCategoryMeta(item.category).label}
                            </span>
                            <p className="font-semibold text-brand-white">{item.description}</p>
                          </>
                        )}
                        {item.linkedOrderNumber && (
                          <button
                            type="button"
                            onClick={() => navigate('/kanban')}
                            className="mt-1.5 inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded bg-color-success/15 text-color-success border border-color-success/30 hover:bg-color-success/25 transition"
                            title="Abrir Fila de Lavagem / Kanban"
                          >
                            <span className="material-symbols-outlined text-xs">local_car_wash</span>
                            Lavagem vinculada: {item.linkedOrderNumber} (Kanban)
                          </button>
                        )}
                      </td>
                      <td className="py-3 px-4 text-brand-gray align-top">
                        <p className="text-brand-white font-medium">
                          {item.customerName || 'Cliente Avulso'}
                        </p>
                        {(item.vehiclePlate || item.vehicleModel) && (
                          <p className="text-[11px] font-mono text-outline">
                            {[item.vehiclePlate, item.vehicleModel].filter(Boolean).join(' • ')}
                          </p>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-color-error align-top">
                        {formatCurrency(item.costValue)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-brand-white align-top">
                        {formatCurrency(item.saleValue)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-blue-400 align-top">
                        {formatCurrency(item.laborValue)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-bold text-brand-white align-top">
                        {formatCurrency(item.totalCharged)}
                      </td>
                      <td
                        className={`py-3 px-4 text-right font-mono font-bold align-top ${
                          item.profitValue >= 0 ? 'text-bright-gold' : 'text-color-error'
                        }`}
                      >
                        {formatCurrency(item.profitValue)}
                      </td>
                      <td className="py-3 px-4 text-center align-top">
                        <button
                          onClick={() => handleToggleStatus(item)}
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            item.paymentStatus === 'PAGO'
                              ? 'bg-color-success/15 text-color-success'
                              : 'bg-color-warning/15 text-color-warning'
                          }`}
                          title="Clique para alternar Pago/Pendente"
                        >
                          {item.paymentStatus}
                        </button>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap align-top">
                        <button
                          onClick={() => openEditModal(item)}
                          className="p-1.5 text-brand-gray hover:text-main-gold"
                          title="Editar"
                        >
                          <span className="material-symbols-outlined text-base">edit</span>
                        </button>
                        <button
                          onClick={() => setDeletingItem(item)}
                          className="p-1.5 text-brand-gray hover:text-color-error"
                          title="Excluir"
                        >
                          <span className="material-symbols-outlined text-base">delete</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal Criar / Editar com Múltiplos Serviços por Veículo */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/85 backdrop-blur-sm z-50 flex items-center justify-center p-3 sm:p-4">
          <div className="bg-graphite-black border border-main-gold/50 rounded-xl w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden shadow-2xl animate-fade-in">
            <div className="px-5 py-4 border-b border-surface-container-highest bg-surface-container-high flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-main-gold">build_circle</span>
                <div>
                  <h3 className="font-headline text-base font-bold text-brand-white">
                    {editingId ? 'Editar Serviços do Veículo' : 'Lançar Outros Serviços no Veículo'}
                  </h3>
                  <p className="text-[11px] text-brand-gray">
                    Você pode incluir vários serviços diferentes realizados no mesmo carro.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="text-brand-gray hover:text-brand-white"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            <form onSubmit={handleSubmit} noValidate className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
              {/* Busca / Cadastro de Cliente e Veículo + Data */}
              <div className="p-3.5 rounded-xl bg-surface-container border border-surface-container-highest space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-main-gold">
                    Cliente, Veículo e Data
                  </span>
                  {!editingId && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowQuickCustomer((v) => !v);
                        setQuickDuplicatePlate(null);
                      }}
                      className="px-2.5 py-1 rounded bg-main-gold/15 hover:bg-main-gold/25 border border-main-gold/40 text-main-gold font-bold text-[11px] flex items-center gap-1"
                    >
                      <span className="material-symbols-outlined text-xs">
                        {showQuickCustomer ? 'search' : 'person_add'}
                      </span>
                      {showQuickCustomer ? 'Buscar Cliente Cadastrado' : '+ Novo Cliente / Veículo'}
                    </button>
                  )}
                </div>

                {showQuickCustomer && !editingId ? (
                  <div className="p-3 rounded-lg bg-surface-container-lowest border border-main-gold/40 space-y-2.5">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <div>
                        <label className="text-outline font-semibold block mb-1">Nome Completo *</label>
                        <input
                          type="text"
                          value={quickName}
                          onChange={(e) => setQuickName(e.target.value)}
                          placeholder="Nome do cliente"
                          className="w-full bg-graphite-black border border-surface-container-highest rounded px-2.5 py-1.5 text-brand-white"
                        />
                      </div>
                      <div>
                        <label className="text-outline font-semibold block mb-1">Telefone / WhatsApp *</label>
                        <input
                          type="text"
                          value={quickPhone}
                          onChange={(e) => setQuickPhone(e.target.value)}
                          placeholder="(81) 99999-9999"
                          className="w-full bg-graphite-black border border-surface-container-highest rounded px-2.5 py-1.5 text-brand-white"
                        />
                      </div>
                      <div>
                        <label className="text-outline font-semibold block mb-1">Placa *</label>
                        <input
                          type="text"
                          value={quickPlate}
                          onChange={(e) => {
                            setQuickPlate(e.target.value.toUpperCase());
                            setQuickDuplicatePlate(null);
                          }}
                          placeholder="ABC1D23"
                          className="w-full bg-graphite-black border border-surface-container-highest rounded px-2.5 py-1.5 text-brand-white font-mono uppercase"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                      <div>
                        <label className="text-outline font-semibold block mb-1">Tipo</label>
                        <select
                          value={quickType}
                          onChange={(e) => setQuickType(e.target.value)}
                          className="w-full bg-graphite-black border border-surface-container-highest rounded px-2.5 py-1.5 text-brand-white"
                        >
                          {VEHICLE_TYPE_OPTIONS.map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="text-outline font-semibold block mb-1">Marca</label>
                        <input
                          type="text"
                          value={quickBrand}
                          onChange={(e) => setQuickBrand(e.target.value)}
                          placeholder="Ex: Hyundai, Fiat"
                          className="w-full bg-graphite-black border border-surface-container-highest rounded px-2.5 py-1.5 text-brand-white"
                        />
                      </div>
                      <div>
                        <label className="text-outline font-semibold block mb-1">Modelo</label>
                        <input
                          type="text"
                          value={quickModel}
                          onChange={(e) => setQuickModel(e.target.value)}
                          placeholder="Ex: HB20, Argo"
                          className="w-full bg-graphite-black border border-surface-container-highest rounded px-2.5 py-1.5 text-brand-white"
                        />
                      </div>
                      <div>
                        <label className="text-outline font-semibold block mb-1">Cor</label>
                        <input
                          type="text"
                          value={quickColor}
                          onChange={(e) => setQuickColor(e.target.value)}
                          placeholder="Ex: Preto, Prata"
                          className="w-full bg-graphite-black border border-surface-container-highest rounded px-2.5 py-1.5 text-brand-white"
                        />
                      </div>
                    </div>

                    {quickDuplicatePlate && (
                      <div className="p-2 rounded bg-red-500/10 border border-red-500/40 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <span className="text-red-400 font-semibold">
                          Placa {quickDuplicatePlate.plate} já pertence a {quickDuplicatePlate.customer.name} ({quickDuplicatePlate.customer.code})!
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedCustomerId(quickDuplicatePlate.customer.id);
                            setSelectedVehicleId(quickDuplicatePlate.id);
                            setFormCustomerName(quickDuplicatePlate.customer.name);
                            setFormVehiclePlate(quickDuplicatePlate.plate);
                            setFormVehicleModel(`${quickDuplicatePlate.brand} ${quickDuplicatePlate.model}`.trim());
                            setCustomerSearch(quickDuplicatePlate.customer.name);
                            setShowQuickCustomer(false);
                            setQuickDuplicatePlate(null);
                          }}
                          className="px-2.5 py-1 rounded bg-main-gold text-deep-black font-bold"
                        >
                          Usar Cliente Existente
                        </button>
                      </div>
                    )}

                    <div className="flex justify-end">
                      <button
                        type="button"
                        disabled={savingQuickCustomer}
                        onClick={handleQuickCreateCustomer}
                        className="px-3.5 py-1.5 rounded bg-main-gold hover:bg-bright-gold text-deep-black font-bold text-[11px] uppercase"
                      >
                        {savingQuickCustomer ? 'Cadastrando...' : 'Salvar e Selecionar Cliente'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                    <div>
                      <label className="text-outline font-semibold block mb-1">Data *</label>
                      <input
                        type="date"
                        required
                        value={formDate}
                        onChange={(e) => setFormDate(e.target.value)}
                        className="w-full bg-surface-container-lowest border border-surface-container-highest rounded-lg px-3 py-2 text-brand-white focus:outline-none focus:border-main-gold"
                      />
                    </div>
                    <div className="relative">
                      <label className="text-outline font-semibold block mb-1">
                        Buscar Cliente / Placa
                      </label>
                      <input
                        type="text"
                        value={customerSearch || formCustomerName}
                        onFocus={() => setShowCustomerDropdown(true)}
                        onBlur={() => setTimeout(() => setShowCustomerDropdown(false), 180)}
                        onChange={(e) => {
                          setCustomerSearch(e.target.value);
                          setFormCustomerName(e.target.value);
                          setSelectedCustomerId('');
                          setSelectedVehicleId('');
                          setShowCustomerDropdown(true);
                        }}
                        placeholder="Digite nome ou placa..."
                        className="w-full bg-surface-container-lowest border border-surface-container-highest rounded-lg px-3 py-2 text-brand-white focus:outline-none focus:border-main-gold"
                      />
                      {showCustomerDropdown && filteredCustomers.length > 0 && (
                        <div className="absolute z-30 left-0 right-0 mt-1 max-h-48 overflow-y-auto bg-graphite-black border border-main-gold/50 rounded-lg shadow-2xl divide-y divide-surface-container-highest">
                          {filteredCustomers.map((c) => (
                            <button
                              key={c.id}
                              type="button"
                              onMouseDown={() => handlePickCustomer(c)}
                              className="w-full text-left px-3 py-2 hover:bg-surface-container text-[11px]"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <p className="font-bold text-brand-white truncate">{c.name}</p>
                                {c.vehicles && c.vehicles.length > 1 && (
                                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-main-gold/20 text-main-gold font-bold shrink-0">
                                    {c.vehicles.length} veículos
                                  </span>
                                )}
                              </div>
                              <p className="text-outline truncate">
                                {c.vehicles && c.vehicles.length > 0
                                  ? c.vehicles.map((v) => `${v.plate} (${v.model})`).join(', ')
                                  : c.phone}
                              </p>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                    <div>
                      <label className="text-outline font-semibold block mb-1">Placa</label>
                      <input
                        type="text"
                        value={formVehiclePlate}
                        onChange={(e) => setFormVehiclePlate(e.target.value.toUpperCase())}
                        placeholder="ABC1D23"
                        className="w-full bg-surface-container-lowest border border-surface-container-highest rounded-lg px-3 py-2 text-brand-white font-mono uppercase focus:outline-none focus:border-main-gold"
                      />
                    </div>
                    <div>
                      <label className="text-outline font-semibold block mb-1">Modelo do Veículo</label>
                      <input
                        type="text"
                        value={formVehicleModel}
                        onChange={(e) => setFormVehicleModel(e.target.value)}
                        placeholder="Ex: Hyundai HB20"
                        className="w-full bg-surface-container-lowest border border-surface-container-highest rounded-lg px-3 py-2 text-brand-white focus:outline-none focus:border-main-gold"
                      />
                    </div>
                  </div>
                )}

                {selectedCustomerId && (
                  <div className="pt-2.5 border-t border-surface-container-highest space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-[11px] text-color-success font-semibold">
                        <span className="material-symbols-outlined text-sm">check_circle</span>
                        <span>
                          Cliente vinculado: <strong className="text-brand-white">{formCustomerName}</strong> • Escolha o veículo ({selectedCustomerVehicles.length} cadastrado{selectedCustomerVehicles.length === 1 ? '' : 's'}):
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => setShowAddVehicleToSelected((v) => !v)}
                        className="px-2.5 py-1 rounded bg-surface-container-lowest hover:bg-surface-container-high border border-main-gold/40 text-main-gold font-bold text-[10px] flex items-center gap-1"
                      >
                        <span className="material-symbols-outlined text-xs">add</span>
                        + Acrescentar Veículo neste Cliente
                      </button>
                    </div>

                    {showAddVehicleToSelected && (
                      <div className="p-3 rounded-lg bg-surface-container-lowest border border-main-gold/40 space-y-2">
                        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                          <div>
                            <label className="text-[10px] text-outline block mb-0.5">Tipo</label>
                            <select
                              value={addVehType}
                              onChange={(e) => setAddVehType(e.target.value)}
                              className="w-full bg-graphite-black border border-surface-container-highest rounded px-2 py-1.5 text-brand-white"
                            >
                              {VEHICLE_TYPE_OPTIONS.map((t) => (
                                <option key={t.id} value={t.id}>
                                  {t.label}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="text-[10px] text-outline block mb-0.5">Placa *</label>
                            <input
                              type="text"
                              value={addVehPlate}
                              onChange={(e) => setAddVehPlate(e.target.value.toUpperCase())}
                              placeholder="ABC1D23"
                              className="w-full bg-graphite-black border border-surface-container-highest rounded px-2 py-1.5 text-brand-white font-mono uppercase"
                            />
                          </div>
                          <div>
                            <label className="text-[10px] text-outline block mb-0.5">Marca</label>
                            <input
                              type="text"
                              value={addVehBrand}
                              onChange={(e) => setAddVehBrand(e.target.value)}
                              placeholder="Ex: Fiat"
                              className="w-full bg-graphite-black border border-surface-container-highest rounded px-2 py-1.5 text-brand-white"
                            />
                          </div>
                          <div>
                            <label className="text-[10px] text-outline block mb-0.5">Modelo</label>
                            <input
                              type="text"
                              value={addVehModel}
                              onChange={(e) => setAddVehModel(e.target.value)}
                              placeholder="Ex: Toro"
                              className="w-full bg-graphite-black border border-surface-container-highest rounded px-2 py-1.5 text-brand-white"
                            />
                          </div>
                          <div>
                            <label className="text-[10px] text-outline block mb-0.5">Cor</label>
                            <input
                              type="text"
                              value={addVehColor}
                              onChange={(e) => setAddVehColor(e.target.value)}
                              placeholder="Branco"
                              className="w-full bg-graphite-black border border-surface-container-highest rounded px-2 py-1.5 text-brand-white"
                            />
                          </div>
                        </div>
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setShowAddVehicleToSelected(false)}
                            className="px-2.5 py-1 text-[11px] text-brand-gray hover:text-brand-white"
                          >
                            Cancelar
                          </button>
                          <button
                            type="button"
                            disabled={savingAddedVehicle}
                            onClick={handleAddVehicleToSelectedCustomer}
                            className="px-3 py-1 rounded bg-main-gold hover:bg-bright-gold text-deep-black font-bold text-[11px] uppercase"
                          >
                            {savingAddedVehicle ? 'Salvando...' : 'Salvar e Usar Este Veículo'}
                          </button>
                        </div>
                      </div>
                    )}

                    {selectedCustomerVehicles.length > 0 && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                        {selectedCustomerVehicles.map((v) => {
                          const isSelected =
                            selectedVehicleId === v.id ||
                            (!selectedVehicleId && formVehiclePlate === v.plate);
                          return (
                            <button
                              key={v.id}
                              type="button"
                              onClick={() => handleSelectCustomerVehicle(v)}
                              className={`p-2.5 rounded-lg border text-left transition flex items-center justify-between gap-2 ${
                                isSelected
                                  ? 'bg-main-gold/15 border-main-gold shadow-gold-glow'
                                  : 'bg-surface-container-lowest border-surface-container-highest hover:border-main-gold/50'
                              }`}
                            >
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <span className="font-mono font-bold text-xs text-main-gold">
                                    {v.plate}
                                  </span>
                                  <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-surface-container text-brand-gray">
                                    {getVehicleTypeShort(v.vehicleType)}
                                  </span>
                                </div>
                                <p className="text-[11px] font-semibold text-brand-white truncate mt-0.5">
                                  {v.brand} {v.model}
                                </p>
                                {v.color && (
                                  <p className="text-[10px] text-outline truncate">{v.color}</p>
                                )}
                              </div>
                              <span
                                className={`material-symbols-outlined text-base shrink-0 ${
                                  isSelected ? 'text-main-gold' : 'text-outline'
                                }`}
                              >
                                {isSelected ? 'radio_button_checked' : 'radio_button_unchecked'}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Lavagens do Sistema (Vai automático para o Kanban, Painel de Controle e Relatórios) */}
              {catalogServices.length > 0 && (
                <div className="p-3.5 rounded-xl bg-surface-container border border-color-success/30 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span className="material-symbols-outlined text-color-success text-base">local_car_wash</span>
                      <span className="text-xs font-bold uppercase tracking-wider text-color-success">
                        Lavagens do Sistema (Vai p/ Kanban, Painel e Relatórios)
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      {selectedWashes.length > 0 && (
                        <span className="text-[11px] font-bold text-color-success">
                          {selectedWashes.length} selecionada(s) • {formatCurrency(washesTotal)}
                        </span>
                      )}
                      <input
                        type="text"
                        value={washSearch}
                        onChange={(e) => setWashSearch(e.target.value)}
                        placeholder="Filtrar lavagem..."
                        className="bg-surface-container-lowest border border-surface-container-highest rounded px-2 py-1 text-[11px] text-brand-white focus:outline-none focus:border-color-success w-36"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-48 overflow-y-auto pr-1">
                    {filteredCatalogServices.map((srv) => {
                      const active = selectedWashes.some((s) => s.id === srv.id);
                      return (
                        <button
                          key={srv.id}
                          type="button"
                          onClick={() => toggleWashService(srv)}
                          className={`p-2 rounded-lg border text-left transition flex items-center justify-between gap-2 ${
                            active
                              ? 'bg-color-success/15 border-color-success text-brand-white font-bold'
                              : 'bg-surface-container-lowest border-surface-container-highest text-brand-gray hover:text-brand-white'
                          }`}
                        >
                          <span className="truncate text-[11px]">{srv.name}</span>
                          <span className="font-mono text-[11px] text-main-gold shrink-0">
                            {formatCurrency(srv.defaultPrice)}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {selectedWashes.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-surface-container-highest">
                      <div>
                        <label className="text-outline font-semibold block mb-1">Box de Lavagem (Kanban)</label>
                        <select
                          value={washBoxNumber}
                          onChange={(e) => setWashBoxNumber(Number(e.target.value))}
                          className="w-full bg-surface-container-lowest border border-surface-container-highest rounded-lg px-3 py-1.5 text-brand-white"
                        >
                          {[1, 2, 3, 4, 5, 6].map((b) => (
                            <option key={b} value={b}>
                              Box {b}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="text-outline font-semibold block mb-1">Lavador Responsável</label>
                        <select
                          value={washEmployeeId}
                          onChange={(e) => setWashEmployeeId(e.target.value)}
                          className="w-full bg-surface-container-lowest border border-surface-container-highest rounded-lg px-3 py-1.5 text-brand-white"
                        >
                          <option value="">Selecionar depois no Kanban</option>
                          {employees.map((emp) => (
                            <option key={emp.id} value={emp.id}>
                              {emp.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Barra para cadastrar novo Tipo de Serviço */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-surface-container-highest">
                <span className="text-xs font-bold uppercase tracking-wider text-main-gold">
                  Serviços Realizados ({formItems.length})
                </span>
                <div className="flex items-center gap-2">
                  {showNewTypeInput ? (
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={newTypeName}
                        onChange={(e) => setNewTypeName(e.target.value)}
                        placeholder="Ex: Câmera de Ré, Insulfilm..."
                        className="bg-surface-container-lowest border border-main-gold rounded px-2.5 py-1 text-xs text-brand-white focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={savingNewType || !newTypeName.trim()}
                        onClick={handleCreateCustomCategory}
                        className="px-2.5 py-1 rounded bg-main-gold text-deep-black font-bold text-[11px]"
                      >
                        {savingNewType ? '...' : 'Salvar Tipo'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowNewTypeInput(false)}
                        className="px-2 py-1 text-brand-gray hover:text-brand-white text-[11px]"
                      >
                        Cancelar
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setShowNewTypeInput(true)}
                      className="px-2.5 py-1 rounded bg-surface-container hover:bg-surface-container-high border border-main-gold/40 text-main-gold text-[11px] font-semibold flex items-center gap-1"
                    >
                      <span className="material-symbols-outlined text-xs">add</span>
                      Criar Novo Tipo de Serviço
                    </button>
                  )}
                </div>
              </div>

              {/* Lista dinâmica de serviços do veículo */}
              <div className="space-y-3">
                {formItems.map((item, idx) => {
                  const itemCalc = calcItemTotals(item);
                  return (
                    <div
                      key={idx}
                      className="p-4 rounded-xl bg-surface-container border border-surface-container-highest space-y-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-main-gold text-xs">
                          Serviço #{idx + 1}
                        </span>
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] text-brand-gray">
                            Cobrado: <strong className="text-brand-white">{formatCurrency(itemCalc.totalCharged)}</strong> •{' '}
                            Lucro:{' '}
                            <strong className={itemCalc.profit >= 0 ? 'text-color-success' : 'text-color-error'}>
                              {formatCurrency(itemCalc.profit)}
                            </strong>
                          </span>
                          {formItems.length > 1 && (
                            <button
                              type="button"
                              onClick={() => removeFormItem(idx)}
                              className="p-1 rounded text-brand-gray hover:text-color-error hover:bg-color-error/10"
                              title="Remover este serviço"
                            >
                              <span className="material-symbols-outlined text-base">delete</span>
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="text-outline font-semibold block mb-1">
                            Tipo de Serviço *
                          </label>
                          <select
                            value={item.category}
                            onChange={(e) => updateFormItem(idx, { category: e.target.value })}
                            className="w-full bg-surface-container-lowest border border-surface-container-highest rounded-lg px-3 py-2 text-brand-white focus:outline-none focus:border-main-gold"
                          >
                            {categories.map((cat) => (
                              <option key={cat.id} value={cat.id}>
                                {cat.label}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="text-outline font-semibold block mb-1">
                            Descrição deste Serviço *
                          </label>
                          <input
                            type="text"
                            value={item.description}
                            onChange={(e) => updateFormItem(idx, { description: e.target.value })}
                            placeholder="Ex: Adesivagem de retrovisores, Troca lâmpadas..."
                            className="w-full bg-surface-container-lowest border border-surface-container-highest rounded-lg px-3 py-2 text-brand-white focus:outline-none focus:border-main-gold"
                          />
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] text-outline font-semibold">
                          Valores deste serviço:
                        </span>
                        <div className="flex items-center gap-1 bg-surface-container-lowest p-0.5 rounded-lg border border-surface-container-highest">
                          <button
                            type="button"
                            onClick={() => updateFormItem(idx, { laborType: 'RECEITA' })}
                            className={`px-2 py-0.5 rounded text-[10px] font-bold transition ${
                              item.laborType === 'RECEITA'
                                ? 'bg-main-gold text-deep-black'
                                : 'text-brand-gray hover:text-brand-white'
                            }`}
                          >
                            M.O. Própria (+)
                          </button>
                          <button
                            type="button"
                            onClick={() => updateFormItem(idx, { laborType: 'CUSTO' })}
                            className={`px-2 py-0.5 rounded text-[10px] font-bold transition ${
                              item.laborType === 'CUSTO'
                                ? 'bg-color-error text-brand-white'
                                : 'text-brand-gray hover:text-brand-white'
                            }`}
                          >
                            M.O. Terceirizada (-)
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label className="text-color-error font-semibold block mb-1">
                            Valor do Custo (Peças/Mat.)
                          </label>
                          <CurrencyInput
                            value={item.costValue}
                            onChange={(val) => updateFormItem(idx, { costValue: val })}
                            className="w-full bg-surface-container-lowest border border-surface-container-highest rounded-lg px-3 py-1.5 text-brand-white font-mono focus:outline-none focus:border-main-gold"
                          />
                        </div>
                        <div>
                          <label className="text-color-success font-semibold block mb-1">
                            Valor da Minha Venda
                          </label>
                          <CurrencyInput
                            value={item.saleValue}
                            onChange={(val) => updateFormItem(idx, { saleValue: val })}
                            className="w-full bg-surface-container-lowest border border-surface-container-highest rounded-lg px-3 py-1.5 text-brand-white font-mono focus:outline-none focus:border-main-gold"
                          />
                        </div>
                        <div>
                          <label className="text-blue-400 font-semibold block mb-1">
                            Valor da Mão de Obra
                          </label>
                          <CurrencyInput
                            value={item.laborValue}
                            onChange={(val) => updateFormItem(idx, { laborValue: val })}
                            className="w-full bg-surface-container-lowest border border-surface-container-highest rounded-lg px-3 py-1.5 text-brand-white font-mono focus:outline-none focus:border-main-gold"
                          />
                        </div>
                      </div>
                      <p className="text-[10px] text-outline">
                        {item.laborType === 'CUSTO'
                          ? `Cálculo: Venda (${formatCurrency(item.saleValue)}) − Custo (${formatCurrency(item.costValue)}) − M.O. (${formatCurrency(item.laborValue)}) = Lucro ${formatCurrency(itemCalc.profit)}`
                          : `Cálculo: (Venda ${formatCurrency(item.saleValue)} + M.O. ${formatCurrency(item.laborValue)}) − Custo (${formatCurrency(item.costValue)}) = Lucro ${formatCurrency(itemCalc.profit)}`}
                      </p>
                    </div>
                  );
                })}

                <button
                  type="button"
                  onClick={addFormItem}
                  className="w-full py-2.5 rounded-xl border-2 border-dashed border-main-gold/50 hover:border-main-gold hover:bg-main-gold/10 text-main-gold font-bold text-xs flex items-center justify-center gap-1.5 transition"
                >
                  <span className="material-symbols-outlined text-base">add_circle</span>
                  Adicionar Outro Serviço neste Veículo
                </button>
              </div>

              {/* Resumo Geral do Veículo */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 p-3 rounded-xl bg-surface-container-lowest border border-main-gold/40 text-center">
                <div>
                  <span className="text-[10px] uppercase text-outline block">
                    Total Cobrado {washesTotal > 0 ? '(c/ Lavagem)' : ''}
                  </span>
                  <span className="font-mono font-bold text-sm text-brand-white">
                    {formatCurrency(previewTotals.totalCharged + washesTotal)}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] uppercase text-outline block">Custo Total</span>
                  <span className="font-mono font-bold text-sm text-color-error">
                    {formatCurrency(previewTotals.totalCost)}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] uppercase text-outline block">Mão de Obra</span>
                  <span className="font-mono font-bold text-sm text-blue-400">
                    {formatCurrency(previewTotals.totalLabor)}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] uppercase text-main-gold block">
                    Lucro Total (
                    {previewTotals.totalCharged + washesTotal > 0
                      ? (
                          ((previewTotals.totalProfit + washesTotal) /
                            (previewTotals.totalCharged + washesTotal)) *
                          100
                        ).toFixed(1)
                      : '0.0'}
                    %)
                  </span>
                  <span
                    className={`font-mono font-extrabold text-sm ${
                      previewTotals.totalProfit + washesTotal >= 0
                        ? 'text-bright-gold'
                        : 'text-color-error'
                    }`}
                  >
                    {formatCurrency(previewTotals.totalProfit + washesTotal)}
                  </span>
                </div>
              </div>

              {/* Pagamento */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-outline font-semibold block mb-1">Status de Pagamento</label>
                  <select
                    value={formStatus}
                    onChange={(e) => setFormStatus(e.target.value as 'PAGO' | 'PENDENTE')}
                    className="w-full bg-surface-container-lowest border border-surface-container-highest rounded-lg px-3 py-2 text-brand-white focus:outline-none focus:border-main-gold"
                  >
                    <option value="PAGO">PAGO (Recebido)</option>
                    <option value="PENDENTE">PENDENTE (A Receber)</option>
                  </select>
                </div>
                <div>
                  <label className="text-outline font-semibold block mb-1">Forma de Pagamento</label>
                  <select
                    value={formPaymentMethod}
                    onChange={(e) => {
                      const val = e.target.value;
                      setFormPaymentMethod(val);
                      if (val === 'CREDIARIO') setFormStatus('PENDENTE');
                    }}
                    className="w-full bg-surface-container-lowest border border-surface-container-highest rounded-lg px-3 py-2 text-brand-white focus:outline-none focus:border-main-gold"
                  >
                    <option value="PIX">PIX</option>
                    <option value="DINHEIRO">Dinheiro</option>
                    <option value="CARTAO_CREDITO">Cartão de Crédito</option>
                    <option value="CARTAO_DEBITO">Cartão de Débito</option>
                    <option value="CREDIARIO">Crediário da Casa (Parcelado)</option>
                    <option value="TRANSFERENCIA">Transferência</option>
                  </select>
                </div>
              </div>

              {formPaymentMethod === 'CREDIARIO' && (
                <div className="p-3.5 rounded-xl bg-surface-container border border-main-gold/50 space-y-2.5">
                  <span className="text-[11px] font-bold uppercase text-main-gold block">
                    Crediário da Casa — Divisão em Parcelas
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div>
                      <label className="text-[10px] text-outline block mb-1">Dividir em</label>
                      <select
                        value={esInstallmentsCount}
                        onChange={(e) => setEsInstallmentsCount(Number(e.target.value))}
                        className="w-full bg-surface-container-lowest border border-surface-container-highest rounded px-2.5 py-1.5 text-main-gold font-bold"
                      >
                        <option value={1}>À Vista (1x)</option>
                        {[2, 3, 4, 5, 6, 7, 8, 9, 10, 12].map((n) => (
                          <option key={n} value={n}>
                            {n}x{' '}
                            {previewTotals.totalCharged + washesTotal > 0
                              ? `de ${formatCurrency((previewTotals.totalCharged + washesTotal) / n)}`
                              : ''}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="text-[10px] text-outline block mb-1">Intervalo</label>
                      <select
                        value={esIntervalDays}
                        onChange={(e) => setEsIntervalDays(Number(e.target.value))}
                        className="w-full bg-surface-container-lowest border border-surface-container-highest rounded px-2.5 py-1.5 text-brand-white"
                      >
                        <option value={30}>Mensal (30 dias)</option>
                        <option value={15}>Quinzenal (15 dias)</option>
                        <option value={7}>Semanal (7 dias)</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-[10px] text-outline block mb-1">1º Vencimento</label>
                      <input
                        type="date"
                        value={esFirstDueDate}
                        onChange={(e) => setEsFirstDueDate(e.target.value)}
                        className="w-full bg-surface-container-lowest border border-surface-container-highest rounded px-2.5 py-1.5 text-brand-white"
                      />
                    </div>
                  </div>
                  <label className="inline-flex items-center gap-2 text-[11px] text-brand-gray cursor-pointer">
                    <input
                      type="checkbox"
                      checked={esFirstPaidNow}
                      onChange={(e) => setEsFirstPaidNow(e.target.checked)}
                      className="rounded text-main-gold"
                    />
                    <span>1ª parcela já paga agora no ato</span>
                  </label>
                </div>
              )}

              <div>
                <label className="text-outline font-semibold block mb-1">Observações</label>
                <textarea
                  rows={2}
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  placeholder="Detalhes extras, garantia, peças utilizadas..."
                  className="w-full bg-surface-container-lowest border border-surface-container-highest rounded-lg px-3 py-2 text-brand-white focus:outline-none focus:border-main-gold resize-none"
                />
              </div>

              {formError && (
                <div className="p-3 rounded-lg bg-color-error/15 border border-color-error/50 text-color-error text-xs font-semibold flex items-center gap-2">
                  <span className="material-symbols-outlined text-base shrink-0">error</span>
                  <span>{formError}</span>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2 border-t border-surface-container-highest">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-lg bg-surface-container hover:bg-surface-container-highest text-brand-gray font-semibold"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={actionLoading}
                  className="px-5 py-2 rounded-lg bg-main-gold hover:bg-bright-gold text-deep-black font-bold uppercase shadow-gold-glow disabled:opacity-50"
                >
                  {actionLoading ? 'Salvando...' : editingId ? 'Salvar Alterações' : 'Lançar Serviços'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Excluir */}
      {deletingItem && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-graphite-black border border-surface-container-highest rounded-xl w-full max-w-md p-6 shadow-2xl">
            <h3 className="font-headline text-base font-bold text-brand-white mb-2">
              Excluir Serviço Extra
            </h3>
            <p className="text-xs text-brand-gray mb-4">
              Confirma a exclusão de <strong className="text-brand-white">"{deletingItem.description}"</strong> ({formatCurrency(deletingItem.totalCharged)})?
            </p>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setDeletingItem(null)}
                className="px-4 py-2 text-xs rounded-lg bg-surface-container text-brand-gray"
              >
                Cancelar
              </button>
              <button
                onClick={handleDeleteConfirm}
                disabled={actionLoading}
                className="px-4 py-2 text-xs font-bold rounded-lg bg-color-error text-brand-white"
              >
                Sim, Excluir
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ExtraServicesPage;
