import React, { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { apiRequest } from '../services/api';
import { Customer, Vehicle, Service, ServiceCategory } from '../types';
import { ThermalReceiptModal } from '../components/ThermalReceiptModal';
import { formatCurrency } from '../utils/currency';
import { CurrencyInput } from '../components/CurrencyInput';
import { VEHICLE_TYPE_OPTIONS, getVehicleTypeShort } from '../utils/vehicleTypes';

type SelectedServiceItem = {
  serviceId: string;
  customName?: string;
  saveToCatalog?: boolean;
  quantity: number;
  originalPrice: number;
  adjustedPrice: number;
  discount: number;
};

type VehicleOrderDraft = {
  vehicleId: string;
  boxNumber: number;
  services: SelectedServiceItem[];
  discountAmount: number;
};

export const NewOrderPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  // Data states
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [categories, setCategories] = useState<ServiceCategory[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [employees, setEmployees] = useState<any[]>([]);

  // Form states
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('');
  const [vehicleDrafts, setVehicleDrafts] = useState<VehicleOrderDraft[]>([]);
  const [activeVehicleId, setActiveVehicleId] = useState<string>('');

  const [customerSearch, setCustomerSearch] = useState<string>('');
  const [showCustomerSuggestions, setShowCustomerSuggestions] = useState<boolean>(false);
  const [discountJustification, setDiscountJustification] = useState<string>('');
  const [defaultBoxNumber, setDefaultBoxNumber] = useState<number>(1);
  const [employeeId, setEmployeeId] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<string>('PIX');
  const [paymentStatus, setPaymentStatus] = useState<'PAGO' | 'PENDENTE'>('PAGO');
  const [entryDate, setEntryDate] = useState<string>(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });
  const [notes, setNotes] = useState<string>('');

  // Quick New Customer + 1st Vehicle inline form
  const [showNewCustomerForm, setShowNewCustomerForm] = useState(false);
  const [newCustomerName, setNewCustomerName] = useState('');
  const [newCustomerPhone, setNewCustomerPhone] = useState('');
  const [newVehicleType, setNewVehicleType] = useState('CARRO');
  const [newVehiclePlate, setNewVehiclePlate] = useState('');
  const [newVehicleBrand, setNewVehicleBrand] = useState('');
  const [newVehicleModel, setNewVehicleModel] = useState('');
  const [newVehicleColor, setNewVehicleColor] = useState('');
  const [quickDuplicatePlate, setQuickDuplicatePlate] = useState<{
    id: string;
    plate: string;
    brand: string;
    model: string;
    color: string;
    customer: { id: string; code: string; name: string; phone: string };
  } | null>(null);

  // Add Extra Vehicle to Existing Selected Customer
  const [showAddVehicleToCustomer, setShowAddVehicleToCustomer] = useState(false);
  const [extraVehType, setExtraVehType] = useState('CARRO');
  const [extraVehPlate, setExtraVehPlate] = useState('');
  const [extraVehBrand, setExtraVehBrand] = useState('');
  const [extraVehModel, setExtraVehModel] = useState('');
  const [extraVehColor, setExtraVehColor] = useState('');
  const [savingExtraVehicle, setSavingExtraVehicle] = useState(false);

  // Custom / Ad-hoc Service outside catalog
  const [customServiceName, setCustomServiceName] = useState('');
  const [customServicePrice, setCustomServicePrice] = useState<number>(0);
  const [saveCustomToCatalog, setSaveCustomToCatalog] = useState(false);

  // Crediário da Casa (Parcelamento Interno: À Vista, 2x, 3x, 4x...)
  const [installmentsCount, setInstallmentsCount] = useState<number>(2);
  const [installmentIntervalDays, setInstallmentIntervalDays] = useState<number>(30);
  const [firstDueDate, setFirstDueDate] = useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() + 30);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });
  const [firstPaidNow, setFirstPaidNow] = useState<boolean>(false);
  const [firstPaidMethod, setFirstPaidMethod] = useState<string>('PIX');

  // Success receipts queue (supports 1 or multiple created orders)
  const [createdOrderIds, setCreatedOrderIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [monthlyFixedContracts, setMonthlyFixedContracts] = useState<Record<string, number>>({});

  useEffect(() => {
    Promise.all([
      apiRequest<Service[]>('/services'),
      apiRequest<ServiceCategory[]>('/services/categories'),
      apiRequest<{ data: Customer[] }>('/customers?limit=200', { forceRefresh: true }),
      apiRequest<any[]>('/team/options'),
      apiRequest<any>('/billing/corporate').catch(() => null),
    ]).then(([sData, catData, cData, tData, corpData]) => {
      setServices(sData);
      setCategories(catData);
      setCustomers(cData.data);
      setEmployees(tData);
      if (corpData?.companies) {
        const fixedMap: Record<string, number> = {};
        for (const comp of corpData.companies) {
          if (comp.contract?.isMonthlyFixed && comp.contract.monthlyFee > 0) {
            fixedMap[comp.id] = comp.contract.monthlyFee;
          }
        }
        setMonthlyFixedContracts(fixedMap);
      }

      const qCustId = searchParams.get('customerId');
      const qVehId = searchParams.get('vehicleId');
      const qBox = searchParams.get('box');
      const qPaymentMethod = searchParams.get('paymentMethod');

      const initialBox = qBox ? parseInt(qBox) || 1 : 1;
      if (qBox) setDefaultBoxNumber(initialBox);

      if (qCustId) {
        setSelectedCustomerId(qCustId);
        const found = cData.data.find((c) => c.id === qCustId);
        if (found) {
          setCustomerSearch(`${found.code} • ${found.name}`);
          const targetVehId =
            qVehId || (found.vehicles && found.vehicles.length === 1 ? found.vehicles[0].id : '');
          if (targetVehId) {
            setVehicleDrafts([
              { vehicleId: targetVehId, boxNumber: initialBox, services: [], discountAmount: 0 },
            ]);
            setActiveVehicleId(targetVehId);
          }
        }
      }
      if (qPaymentMethod) {
        setPaymentMethod(qPaymentMethod);
        if (qPaymentMethod === 'FATURADO') {
          setPaymentStatus('PENDENTE');
        }
      }
    });
  }, [searchParams]);

  const selectedCustomer = customers.find((c) => c.id === selectedCustomerId);
  const customerVehicles = selectedCustomer?.vehicles || [];

  const normalizedSearch = customerSearch.trim().toLowerCase();
  const normalizedPlateSearch = normalizedSearch.replace(/[^a-z0-9]/g, '');
  const filteredCustomers = normalizedSearch
    ? customers.filter((c) => {
        const matchName = c.name.toLowerCase().includes(normalizedSearch);
        const matchCode = c.code.toLowerCase().includes(normalizedSearch);
        const matchPhone = c.phone.toLowerCase().includes(normalizedSearch);
        const matchVehicle = (c.vehicles || []).some(
          (v) =>
            v.plate.toLowerCase().includes(normalizedPlateSearch || normalizedSearch) ||
            v.model.toLowerCase().includes(normalizedSearch) ||
            v.brand.toLowerCase().includes(normalizedSearch)
        );
        return matchName || matchCode || matchPhone || matchVehicle;
      })
    : customers;

  const selectSingleVehicleForCustomer = (c: Customer, preferredVehicleId?: string) => {
    const vehId =
      preferredVehicleId ||
      (c.vehicles && c.vehicles.length > 0 ? c.vehicles[0].id : '');
    if (vehId) {
      setVehicleDrafts([
        { vehicleId: vehId, boxNumber: defaultBoxNumber, services: [], discountAmount: 0 },
      ]);
      setActiveVehicleId(vehId);
    } else {
      setVehicleDrafts([]);
      setActiveVehicleId('');
    }
  };

  const handlePickCustomer = (c: Customer) => {
    setSelectedCustomerId(c.id);
    setShowAddVehicleToCustomer(false);
    const matchedVeh = normalizedPlateSearch
      ? (c.vehicles || []).find((v) => v.plate.toLowerCase().includes(normalizedPlateSearch))
      : undefined;
    selectSingleVehicleForCustomer(c, matchedVeh?.id);
    setCustomerSearch(`${c.code} • ${c.name}`);
    setShowCustomerSuggestions(false);
  };

  // Toggle vehicle in simultaneous washing batch
  const handleToggleVehicleInBatch = (veh: Vehicle) => {
    const exists = vehicleDrafts.some((d) => d.vehicleId === veh.id);
    if (exists) {
      if (vehicleDrafts.length === 1) {
        // Keep active if it's the only one, or deselect
        setVehicleDrafts([]);
        setActiveVehicleId('');
      } else {
        const remaining = vehicleDrafts.filter((d) => d.vehicleId !== veh.id);
        setVehicleDrafts(remaining);
        if (activeVehicleId === veh.id) {
          setActiveVehicleId(remaining[0].vehicleId);
        }
      }
    } else {
      const usedBoxes = vehicleDrafts.map((d) => d.boxNumber);
      const nextBox = [1, 2, 3, 4, 5, 6].find((b) => !usedBoxes.includes(b)) || defaultBoxNumber;
      const nextDraft: VehicleOrderDraft = {
        vehicleId: veh.id,
        boxNumber: vehicleDrafts.length === 0 ? defaultBoxNumber : nextBox,
        services: [],
        discountAmount: 0,
      };
      setVehicleDrafts([...vehicleDrafts, nextDraft]);
      setActiveVehicleId(veh.id);
    }
  };

  const handleSelectAllCustomerVehicles = () => {
    if (!customerVehicles.length) return;
    const drafts: VehicleOrderDraft[] = customerVehicles.map((v, idx) => {
      const existing = vehicleDrafts.find((d) => d.vehicleId === v.id);
      if (existing) return existing;
      return {
        vehicleId: v.id,
        boxNumber: ((defaultBoxNumber - 1 + idx) % 6) + 1,
        services: [],
        discountAmount: 0,
      };
    });
    setVehicleDrafts(drafts);
    if (!activeVehicleId || !drafts.some((d) => d.vehicleId === activeVehicleId)) {
      setActiveVehicleId(drafts[0].vehicleId);
    }
  };

  // Update vehicleType inline on existing vehicle
  const handleUpdateVehicleType = async (veh: Vehicle, newType: string) => {
    try {
      await apiRequest(`/vehicles/${veh.id}`, {
        method: 'PUT',
        body: JSON.stringify({ vehicleType: newType }),
      });
      setCustomers((prev) =>
        prev.map((c) =>
          c.id === selectedCustomerId
            ? {
                ...c,
                vehicles: (c.vehicles || []).map((v) =>
                  v.id === veh.id ? { ...v, vehicleType: newType } : v
                ),
              }
            : c
        )
      );
    } catch (err: any) {
      setErrorMsg(err.message || 'Erro ao atualizar tipo do veículo.');
    }
  };

  // Add new vehicle directly to existing customer & include in batch
  const handleAddVehicleToExistingCustomer = async () => {
    if (!selectedCustomerId) return;
    if (!extraVehPlate.trim()) {
      setErrorMsg('Informe a placa do novo veículo.');
      return;
    }
    try {
      setSavingExtraVehicle(true);
      setErrorMsg(null);
      const createdVeh = await apiRequest<Vehicle>('/vehicles', {
        method: 'POST',
        body: JSON.stringify({
          customerId: selectedCustomerId,
          plate: extraVehPlate.trim().toUpperCase(),
          vehicleType: extraVehType,
          brand: extraVehBrand.trim() || 'Geral',
          model: extraVehModel.trim() || 'Modelo Padrão',
          color: extraVehColor.trim() || 'Preto',
        }),
      });

      setCustomers((prev) =>
        prev.map((c) =>
          c.id === selectedCustomerId
            ? { ...c, vehicles: [...(c.vehicles || []), createdVeh] }
            : c
        )
      );

      const usedBoxes = vehicleDrafts.map((d) => d.boxNumber);
      const nextBox = [1, 2, 3, 4, 5, 6].find((b) => !usedBoxes.includes(b)) || defaultBoxNumber;
      const newDraft: VehicleOrderDraft = {
        vehicleId: createdVeh.id,
        boxNumber: vehicleDrafts.length === 0 ? defaultBoxNumber : nextBox,
        services: [],
        discountAmount: 0,
      };
      setVehicleDrafts((prev) => [...prev, newDraft]);
      setActiveVehicleId(createdVeh.id);

      setExtraVehPlate('');
      setExtraVehBrand('');
      setExtraVehModel('');
      setExtraVehColor('');
      setExtraVehType('CARRO');
      setShowAddVehicleToCustomer(false);
    } catch (err: any) {
      setErrorMsg(err.message || 'Erro ao adicionar veículo ao cliente.');
    } finally {
      setSavingExtraVehicle(false);
    }
  };

  const activeDraft = vehicleDrafts.find((d) => d.vehicleId === activeVehicleId) || vehicleDrafts[0];
  const activeServices = activeDraft?.services || [];

  const updateDraft = (vehicleId: string, updater: (draft: VehicleOrderDraft) => VehicleOrderDraft) => {
    setVehicleDrafts((prev) => prev.map((d) => (d.vehicleId === vehicleId ? updater(d) : d)));
  };

  const handleToggleService = (service: Service) => {
    if (!activeDraft) {
      setErrorMsg('Selecione primeiro o cliente e ao menos um veículo.');
      return;
    }
    updateDraft(activeDraft.vehicleId, (draft) => {
      const idx = draft.services.findIndex((s) => s.serviceId === service.id);
      if (idx > -1) {
        return { ...draft, services: draft.services.filter((_, i) => i !== idx) };
      }
      return {
        ...draft,
        services: [
          ...draft.services,
          {
            serviceId: service.id,
            quantity: 1,
            originalPrice: service.defaultPrice,
            adjustedPrice: service.defaultPrice,
            discount: 0,
          },
        ],
      };
    });
  };

  const handlePriceChange = (vehicleId: string, serviceId: string, newPrice: number) => {
    updateDraft(vehicleId, (draft) => ({
      ...draft,
      services: draft.services.map((s) =>
        s.serviceId === serviceId
          ? {
              ...s,
              adjustedPrice: newPrice,
              ...(s.serviceId.startsWith('custom-') ? { originalPrice: newPrice } : {}),
            }
          : s
      ),
    }));
  };

  const handleAddCustomService = () => {
    if (!activeDraft) {
      setErrorMsg('Selecione primeiro o cliente e ao menos um veículo.');
      return;
    }
    const cleanName = customServiceName.trim();
    if (cleanName.length < 2) {
      setErrorMsg('Informe a descrição do serviço adicional / personalizado.');
      return;
    }
    if (customServicePrice <= 0) {
      setErrorMsg('Informe um valor maior que R$ 0,00 para somar na O.S.');
      return;
    }

    setErrorMsg(null);
    const customId = `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    updateDraft(activeDraft.vehicleId, (draft) => ({
      ...draft,
      services: [
        ...draft.services,
        {
          serviceId: customId,
          customName: cleanName,
          saveToCatalog: saveCustomToCatalog,
          quantity: 1,
          originalPrice: customServicePrice,
          adjustedPrice: customServicePrice,
          discount: 0,
        },
      ],
    }));

    setCustomServiceName('');
    setCustomServicePrice(0);
    setSaveCustomToCatalog(false);
  };

  const handleRemoveServiceItem = (vehicleId: string, serviceId: string) => {
    updateDraft(vehicleId, (draft) => ({
      ...draft,
      services: draft.services.filter((s) => s.serviceId !== serviceId),
    }));
  };

  const handleCopyServicesToAllVehicles = () => {
    if (!activeDraft || activeDraft.services.length === 0) return;
    setVehicleDrafts((prev) =>
      prev.map((d) =>
        d.vehicleId === activeDraft.vehicleId
          ? d
          : { ...d, services: activeDraft.services.map((s) => ({ ...s })) }
      )
    );
  };

  // Totals across all selected vehicles
  const hasPriceOverride = vehicleDrafts.some(
    (d) =>
      d.discountAmount > 0 || d.services.some((s) => s.adjustedPrice !== s.originalPrice)
  );

  const grandFinalTotal = vehicleDrafts.reduce((acc, d) => {
    const sub = d.services.reduce((s, item) => s + item.adjustedPrice * item.quantity, 0);
    return acc + Math.max(0, sub - d.discountAmount);
  }, 0);

  // Handle Quick Create Customer & Vehicle
  const handleCreateQuickCustomer = async () => {
    if (!newCustomerName || !newCustomerPhone || !newVehiclePlate) {
      setErrorMsg('Preencha os campos obrigatórios do cliente e veículo.');
      return;
    }
    const cleanPlate = newVehiclePlate.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
    try {
      setLoading(true);
      setErrorMsg(null);
      if (cleanPlate.length >= 7) {
        const checkRes = await apiRequest<{ exists: boolean; vehicle?: any }>(
          `/vehicles/check-plate/${encodeURIComponent(cleanPlate)}`,
          { forceRefresh: true }
        ).catch(() => ({ exists: false, vehicle: undefined }));
        if (checkRes.exists && checkRes.vehicle) {
          setQuickDuplicatePlate(checkRes.vehicle);
          setErrorMsg(
            `Placa ${checkRes.vehicle.plate} já cadastrada para ${checkRes.vehicle.customer.name} (${checkRes.vehicle.customer.code}).`
          );
          return;
        }
      }
      setQuickDuplicatePlate(null);

      const customer = await apiRequest<Customer>('/customers', {
        method: 'POST',
        body: JSON.stringify({
          name: newCustomerName,
          phone: newCustomerPhone,
          whatsapp: newCustomerPhone,
        }),
      });

      const modelText = newVehicleModel.trim();
      const brandText = newVehicleBrand.trim() || modelText.split(' ')[0] || 'Geral';

      const vehicle = await apiRequest<Vehicle>('/vehicles', {
        method: 'POST',
        body: JSON.stringify({
          customerId: customer.id,
          plate: newVehiclePlate,
          vehicleType: newVehicleType,
          brand: brandText,
          model: modelText || 'Modelo Padrão',
          color: newVehicleColor || 'Preto',
        }),
      });

      customer.vehicles = [vehicle];
      setCustomers([customer, ...customers]);
      setSelectedCustomerId(customer.id);
      setCustomerSearch(`${customer.code} • ${customer.name}`);
      setVehicleDrafts([
        { vehicleId: vehicle.id, boxNumber: defaultBoxNumber, services: [], discountAmount: 0 },
      ]);
      setActiveVehicleId(vehicle.id);
      setShowNewCustomerForm(false);
      setNewCustomerName('');
      setNewCustomerPhone('');
      setNewVehiclePlate('');
      setNewVehicleBrand('');
      setNewVehicleModel('');
      setNewVehicleColor('');
      setNewVehicleType('CARRO');
      setErrorMsg(null);
    } catch (err: any) {
      setErrorMsg(err.message || 'Erro ao cadastrar cliente');
    } finally {
      setLoading(false);
    }
  };

  // Submit 1 or Multiple Simultaneous Orders
  const handleSubmitOrder = async () => {
    if (!selectedCustomerId || vehicleDrafts.length === 0) {
      setErrorMsg('Selecione um cliente e pelo menos um veículo.');
      return;
    }

    for (const draft of vehicleDrafts) {
      const veh = customerVehicles.find((v) => v.id === draft.vehicleId);
      if (draft.services.length === 0) {
        setErrorMsg(
          `Selecione pelo menos um serviço para o veículo ${veh ? `[${veh.plate}] ${veh.model}` : ''}.`
        );
        setActiveVehicleId(draft.vehicleId);
        return;
      }
    }

    if (hasPriceOverride && (!discountJustification || discountJustification.trim().length < 3)) {
      setErrorMsg('Informe a justificativa para a alteração de valores/desconto.');
      return;
    }

    try {
      setLoading(true);
      setErrorMsg(null);

      const createdIds: string[] = [];
      for (const draft of vehicleDrafts) {
        const draftOverride =
          draft.discountAmount > 0 ||
          draft.services.some((s) => s.adjustedPrice !== s.originalPrice);

        const order = await apiRequest('/orders', {
          method: 'POST',
          body: JSON.stringify({
            customerId: selectedCustomerId,
            vehicleId: draft.vehicleId,
            items: draft.services,
            boxNumber: draft.boxNumber,
            employeeId: employeeId || undefined,
            discountAmount: draft.discountAmount,
            discountJustification: draftOverride ? discountJustification : undefined,
            paymentMethod,
            paymentStatus:
              paymentMethod === 'CREDIARIO'
                ? firstPaidNow && installmentsCount === 1
                  ? 'PAGO'
                  : firstPaidNow
                    ? 'PARCIAL'
                    : 'PENDENTE'
                : paymentStatus,
            ...(paymentMethod === 'CREDIARIO'
              ? {
                  installmentPlan: {
                    installmentsCount,
                    intervalDays: installmentIntervalDays,
                    firstDueDate,
                    firstPaidNow,
                    firstPaidMethod,
                  },
                }
              : {}),
            entryDate,
            notes,
          }),
        });
        createdIds.push(order.id);
      }

      setCreatedOrderIds(createdIds);
    } catch (err: any) {
      setErrorMsg(err.message || 'Erro ao criar ordem de serviço');
    } finally {
      setLoading(false);
    }
  };

  const getVehicleById = (vehId: string) => customerVehicles.find((v) => v.id === vehId);

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-headline font-black text-2xl md:text-3xl text-brand-white">
            Nova Ordem de Serviço
          </h1>
          <p className="text-xs md:text-sm text-brand-gray mt-0.5">
            Abertura de atendimento, classificação de tipo de veículo e lavagem simultânea de múltiplos veículos.
          </p>
        </div>
        <button
          onClick={() => navigate('/')}
          className="text-xs text-brand-gray hover:text-brand-white flex items-center gap-1"
        >
          <span className="material-symbols-outlined text-sm">arrow_back</span>
          <span>Voltar ao Dashboard</span>
        </button>
      </div>

      {errorMsg && (
        <div className="p-3.5 bg-color-error/20 border border-color-error/50 rounded-lg text-xs text-color-error flex items-center gap-2">
          <span className="material-symbols-outlined text-base">error</span>
          <span>{errorMsg}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column: Customer, Vehicles, Services Selection (2 Cols) */}
        <div className="lg:col-span-2 space-y-6">
          {/* Card 1: Cliente & Veículos */}
          <div className="bg-graphite-black border border-surface-container-highest p-5 rounded-xl space-y-4">
            <div className="flex items-center justify-between border-b border-surface-container-highest pb-3">
              <h2 className="font-headline font-bold text-sm text-brand-white flex items-center gap-2">
                <span className="material-symbols-outlined text-main-gold">person_pin</span>
                <span>1. Identificação do Cliente & Veículo(s)</span>
              </h2>
              <button
                type="button"
                onClick={() => setShowNewCustomerForm(!showNewCustomerForm)}
                className="text-xs font-semibold text-main-gold hover:text-bright-gold flex items-center gap-1"
              >
                <span className="material-symbols-outlined text-sm">
                  {showNewCustomerForm ? 'search' : 'person_add'}
                </span>
                <span>{showNewCustomerForm ? 'Buscar Existente' : '+ Novo Cadastro'}</span>
              </button>
            </div>

            {showNewCustomerForm ? (
              /* Quick Create Form with Vehicle Type */
              <div className="p-4 bg-surface-container-high rounded-lg border border-dark-gold/40 space-y-3">
                <p className="text-xs font-bold text-main-gold uppercase tracking-wider">
                  Cadastro Rápido de Balcão
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] font-semibold text-outline block mb-1">
                      Nome do Cliente *
                    </label>
                    <input
                      type="text"
                      placeholder="Ex: Carlos Santana"
                      value={newCustomerName}
                      onChange={(e) => setNewCustomerName(e.target.value)}
                      className="w-full bg-surface-container-lowest border border-surface-container-highest rounded px-3 py-1.5 text-xs text-brand-white"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-outline block mb-1">
                      WhatsApp / Celular *
                    </label>
                    <input
                      type="text"
                      placeholder="(81) 98888-7777"
                      value={newCustomerPhone}
                      onChange={(e) => setNewCustomerPhone(e.target.value)}
                      className="w-full bg-surface-container-lowest border border-surface-container-highest rounded px-3 py-1.5 text-xs text-brand-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="text-[11px] font-semibold text-outline block mb-1">
                      Tipo de Veículo *
                    </label>
                    <select
                      value={newVehicleType}
                      onChange={(e) => setNewVehicleType(e.target.value)}
                      className="w-full bg-surface-container-lowest border border-surface-container-highest rounded px-2.5 py-1.5 text-xs text-brand-white focus:border-main-gold"
                    >
                      {VEHICLE_TYPE_OPTIONS.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-outline block mb-1">
                      Placa do Veículo *
                    </label>
                    <input
                      type="text"
                      placeholder="ABC1D23 ou ABC-1234"
                      value={newVehiclePlate}
                      onChange={(e) => {
                        setNewVehiclePlate(e.target.value.toUpperCase());
                        setQuickDuplicatePlate(null);
                      }}
                      className="w-full bg-surface-container-lowest border border-surface-container-highest rounded px-3 py-1.5 text-xs text-brand-white font-mono uppercase"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-outline block mb-1">
                      Cor
                    </label>
                    <input
                      type="text"
                      placeholder="Ex: Preto, Prata"
                      value={newVehicleColor}
                      onChange={(e) => setNewVehicleColor(e.target.value)}
                      className="w-full bg-surface-container-lowest border border-surface-container-highest rounded px-3 py-1.5 text-xs text-brand-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] font-semibold text-outline block mb-1">
                      Marca
                    </label>
                    <input
                      type="text"
                      placeholder="Ex: Toyota, Honda, Fiat"
                      value={newVehicleBrand}
                      onChange={(e) => setNewVehicleBrand(e.target.value)}
                      className="w-full bg-surface-container-lowest border border-surface-container-highest rounded px-3 py-1.5 text-xs text-brand-white"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-outline block mb-1">
                      Modelo
                    </label>
                    <input
                      type="text"
                      placeholder="Ex: Hilux, Corolla, Ducato"
                      value={newVehicleModel}
                      onChange={(e) => setNewVehicleModel(e.target.value)}
                      className="w-full bg-surface-container-lowest border border-surface-container-highest rounded px-3 py-1.5 text-xs text-brand-white"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 mt-2">
                  <button
                    type="button"
                    onClick={handleCreateQuickCustomer}
                    disabled={loading}
                    className="px-4 py-2 bg-main-gold hover:bg-bright-gold text-deep-black font-bold text-xs uppercase rounded"
                  >
                    Salvar e Selecionar
                  </button>
                  {quickDuplicatePlate && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedCustomerId(quickDuplicatePlate.customer.id);
                        setVehicleDrafts([
                          {
                            vehicleId: quickDuplicatePlate.id,
                            boxNumber: defaultBoxNumber,
                            services: [],
                            discountAmount: 0,
                          },
                        ]);
                        setActiveVehicleId(quickDuplicatePlate.id);
                        setCustomerSearch(
                          `${quickDuplicatePlate.customer.name} (${quickDuplicatePlate.plate})`
                        );
                        setShowNewCustomerForm(false);
                        setQuickDuplicatePlate(null);
                        setErrorMsg(null);
                      }}
                      className="px-4 py-2 bg-surface-container-high hover:bg-surface-container-highest border border-main-gold/50 text-main-gold font-bold text-xs uppercase rounded"
                    >
                      Usar Cliente Existente ({quickDuplicatePlate.customer.name})
                    </button>
                  )}
                </div>
              </div>
            ) : (
              /* Select Existing Customer & Multiple Vehicles */
              <div className="space-y-4">
                <div className="relative">
                  <label className="text-[11px] font-semibold uppercase tracking-wider text-outline block mb-1.5">
                    Selecione o Cliente (Digite Nome ou Placa)
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="relative">
                      <span className="material-symbols-outlined text-outline text-base absolute left-3 top-1/2 -translate-y-1/2">
                        search
                      </span>
                      <input
                        type="text"
                        placeholder="Digite nome do cliente, placa ou telefone..."
                        value={customerSearch}
                        onFocus={() => setShowCustomerSuggestions(true)}
                        onBlur={() => setTimeout(() => setShowCustomerSuggestions(false), 180)}
                        onChange={(e) => {
                          setCustomerSearch(e.target.value);
                          setShowCustomerSuggestions(true);
                          if (!e.target.value.trim()) {
                            setSelectedCustomerId('');
                            setVehicleDrafts([]);
                            setActiveVehicleId('');
                          }
                        }}
                        className="w-full bg-surface-container-lowest border border-surface-container-highest rounded-lg pl-9 pr-8 py-2 text-xs text-brand-white focus:outline-none focus:border-main-gold"
                      />
                      {customerSearch && (
                        <button
                          type="button"
                          onClick={() => {
                            setCustomerSearch('');
                            setSelectedCustomerId('');
                            setVehicleDrafts([]);
                            setActiveVehicleId('');
                          }}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-outline hover:text-brand-white"
                          title="Limpar busca"
                        >
                          <span className="material-symbols-outlined text-sm">close</span>
                        </button>
                      )}

                      {showCustomerSuggestions && customerSearch.trim().length > 0 && (
                        <div className="absolute z-30 left-0 right-0 mt-1 max-h-56 overflow-y-auto bg-graphite-black border border-main-gold/50 rounded-lg shadow-2xl divide-y divide-surface-container-highest">
                          {filteredCustomers.length > 0 ? (
                            filteredCustomers.slice(0, 15).map((c) => (
                              <button
                                key={c.id}
                                type="button"
                                onMouseDown={() => handlePickCustomer(c)}
                                className="w-full text-left px-3 py-2 hover:bg-surface-container transition flex flex-col gap-0.5"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-semibold text-xs text-brand-white truncate">
                                    {c.name}
                                  </span>
                                  <span className="font-mono text-[10px] text-main-gold shrink-0">
                                    {c.code}
                                  </span>
                                </div>
                                <div className="text-[10px] text-brand-gray flex flex-wrap gap-x-2">
                                  <span>{c.phone}</span>
                                  {c.vehicles && c.vehicles.length > 0 && (
                                    <span className="text-main-gold font-mono">
                                      • {c.vehicles.length} veíc.:{' '}
                                      {c.vehicles
                                        .map((v) => `${v.plate} (${getVehicleTypeShort(v.vehicleType)})`)
                                        .join(', ')}
                                    </span>
                                  )}
                                </div>
                              </button>
                            ))
                          ) : (
                            <div className="px-3 py-2.5 text-[11px] text-outline italic">
                              Nenhum cliente ou placa encontrado.
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    <select
                      value={selectedCustomerId}
                      onChange={(e) => {
                        const val = e.target.value;
                        setSelectedCustomerId(val);
                        setShowAddVehicleToCustomer(false);
                        const found = customers.find((c) => c.id === val);
                        if (found) {
                          setCustomerSearch(`${found.code} • ${found.name}`);
                          selectSingleVehicleForCustomer(found);
                        } else {
                          setVehicleDrafts([]);
                          setActiveVehicleId('');
                        }
                      }}
                      className="w-full bg-surface-container-lowest border border-surface-container-highest rounded-lg px-3.5 py-2 text-xs text-brand-white focus:border-main-gold"
                    >
                      <option value="">-- Escolha o Cliente --</option>
                      {filteredCustomers.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.code} • {c.name} ({c.phone})
                          {c.vehicles && c.vehicles.length > 0
                            ? ` • ${c.vehicles.map((v) => v.plate).join(', ')}`
                            : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Veículos do Cliente (Suporta 1 ou Vários Lavando ao Mesmo Tempo + Classificação de Tipo) */}
                {selectedCustomerId && (
                  <div className="pt-3 border-t border-surface-container-highest space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <label className="text-[11px] font-bold uppercase tracking-wider text-main-gold block">
                          Veículo(s) para Lavar Agora ({vehicleDrafts.length} selecionado
                          {vehicleDrafts.length === 1 ? '' : 's'})
                        </label>
                        <p className="text-[10px] text-brand-gray">
                          Marque 1 ou mais veículos para lavar ao mesmo tempo e ajuste o tipo (Carro, SUV, Picape, Van, Furgão, Caminhão, Ônibus...).
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        {customerVehicles.length > 1 &&
                          vehicleDrafts.length < customerVehicles.length && (
                            <button
                              type="button"
                              onClick={handleSelectAllCustomerVehicles}
                              className="px-2.5 py-1 rounded bg-surface-container hover:bg-surface-container-high border border-main-gold/40 text-main-gold text-[11px] font-semibold"
                            >
                              Selecionar Todos ({customerVehicles.length})
                            </button>
                          )}
                        <button
                          type="button"
                          onClick={() => setShowAddVehicleToCustomer((v) => !v)}
                          className="px-2.5 py-1 rounded bg-main-gold/15 hover:bg-main-gold/25 border border-main-gold/40 text-main-gold text-[11px] font-bold flex items-center gap-1"
                        >
                          <span className="material-symbols-outlined text-xs">add</span>
                          + Acrescentar Veículo
                        </button>
                      </div>
                    </div>

                    {/* Inline form to add another vehicle to this customer */}
                    {showAddVehicleToCustomer && (
                      <div className="p-3.5 rounded-lg bg-surface-container-high border border-main-gold/40 space-y-2.5">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-bold uppercase text-main-gold">
                            Novo Veículo para {selectedCustomer?.name}
                          </span>
                          <button
                            type="button"
                            onClick={() => setShowAddVehicleToCustomer(false)}
                            className="text-brand-gray hover:text-brand-white"
                          >
                            <span className="material-symbols-outlined text-sm">close</span>
                          </button>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                          <div>
                            <label className="text-[10px] text-outline block mb-0.5">Tipo *</label>
                            <select
                              value={extraVehType}
                              onChange={(e) => setExtraVehType(e.target.value)}
                              className="w-full bg-surface-container-lowest border border-surface-container-highest rounded px-2 py-1.5 text-xs text-brand-white"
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
                              value={extraVehPlate}
                              onChange={(e) => setExtraVehPlate(e.target.value.toUpperCase())}
                              placeholder="ABC1D23"
                              className="w-full bg-surface-container-lowest border border-surface-container-highest rounded px-2 py-1.5 text-xs text-brand-white font-mono uppercase"
                            />
                          </div>
                          <div>
                            <label className="text-[10px] text-outline block mb-0.5">Marca</label>
                            <input
                              type="text"
                              value={extraVehBrand}
                              onChange={(e) => setExtraVehBrand(e.target.value)}
                              placeholder="Ex: Fiat"
                              className="w-full bg-surface-container-lowest border border-surface-container-highest rounded px-2 py-1.5 text-xs text-brand-white"
                            />
                          </div>
                          <div>
                            <label className="text-[10px] text-outline block mb-0.5">Modelo</label>
                            <input
                              type="text"
                              value={extraVehModel}
                              onChange={(e) => setExtraVehModel(e.target.value)}
                              placeholder="Ex: Fiorino"
                              className="w-full bg-surface-container-lowest border border-surface-container-highest rounded px-2 py-1.5 text-xs text-brand-white"
                            />
                          </div>
                          <div>
                            <label className="text-[10px] text-outline block mb-0.5">Cor</label>
                            <input
                              type="text"
                              value={extraVehColor}
                              onChange={(e) => setExtraVehColor(e.target.value)}
                              placeholder="Branco"
                              className="w-full bg-surface-container-lowest border border-surface-container-highest rounded px-2 py-1.5 text-xs text-brand-white"
                            />
                          </div>
                        </div>
                        <div className="flex justify-end">
                          <button
                            type="button"
                            disabled={savingExtraVehicle}
                            onClick={handleAddVehicleToExistingCustomer}
                            className="px-3.5 py-1.5 rounded bg-main-gold hover:bg-bright-gold text-deep-black font-bold text-[11px] uppercase"
                          >
                            {savingExtraVehicle
                              ? 'Salvando...'
                              : 'Salvar e Incluir na Lavagem Agora'}
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Vehicle Cards Grid */}
                    {customerVehicles.length === 0 ? (
                      <p className="text-xs text-outline italic">
                        Este cliente ainda não possui veículos cadastrados. Clique em "+ Acrescentar Veículo".
                      </p>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {customerVehicles.map((v) => {
                          const draft = vehicleDrafts.find((d) => d.vehicleId === v.id);
                          const isChecked = !!draft;
                          const isFocused = activeDraft?.vehicleId === v.id;

                          return (
                            <div
                              key={v.id}
                              onClick={() => {
                                if (!isChecked) {
                                  handleToggleVehicleInBatch(v);
                                } else {
                                  setActiveVehicleId(v.id);
                                }
                              }}
                              className={`p-3 rounded-lg border transition cursor-pointer flex flex-col gap-2 ${
                                isChecked
                                  ? isFocused
                                    ? 'bg-surface-container-high border-main-gold shadow-gold-glow'
                                    : 'bg-surface-container border-main-gold/50'
                                  : 'bg-surface-container-lowest border-surface-container-highest hover:border-outline'
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="flex items-center gap-2 min-w-0">
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleToggleVehicleInBatch(v);
                                    }}
                                    className="text-main-gold shrink-0 flex items-center"
                                    title={
                                      isChecked
                                        ? 'Remover desta lavagem simultânea'
                                        : 'Incluir este veículo para lavar junto'
                                    }
                                  >
                                    <span className="material-symbols-outlined text-lg">
                                      {isChecked ? 'check_box' : 'check_box_outline_blank'}
                                    </span>
                                  </button>
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1.5">
                                      <span className="font-mono font-bold text-xs text-main-gold">
                                        {v.plate}
                                      </span>
                                      {draft && (
                                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-color-success/15 text-color-success font-bold">
                                          Box {draft.boxNumber} • {draft.services.length} serv.
                                        </span>
                                      )}
                                    </div>
                                    <p className="text-xs font-semibold text-brand-white truncate">
                                      {v.brand} {v.model} • {v.color}
                                    </p>
                                  </div>
                                </div>

                                {/* Classificar Tipo de Veículo na hora */}
                                <div onClick={(e) => e.stopPropagation()} className="shrink-0">
                                  <select
                                    value={v.vehicleType || 'CARRO'}
                                    onChange={(e) => handleUpdateVehicleType(v, e.target.value)}
                                    title="Classificar Tipo de Veículo"
                                    className="bg-graphite-black border border-main-gold/40 rounded px-2 py-1 text-[10px] font-bold text-main-gold uppercase focus:outline-none focus:border-main-gold"
                                  >
                                    {VEHICLE_TYPE_OPTIONS.map((t) => (
                                      <option key={t.id} value={t.id}>
                                        {t.short}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Card 2: Seleção de Serviços */}
          <div className="bg-graphite-black border border-surface-container-highest p-5 rounded-xl space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-surface-container-highest pb-3">
              <h2 className="font-headline font-bold text-sm text-brand-white flex items-center gap-2">
                <span className="material-symbols-outlined text-main-gold">local_car_wash</span>
                <span>2. Catálogo de Serviços Solicitados</span>
              </h2>
              <span className="text-xs text-main-gold font-bold">
                {activeServices.length} selecionado(s)
              </span>
            </div>

            {/* Se houver múltiplos veículos selecionados, exibe barra de troca rápida */}
            {vehicleDrafts.length > 1 && (
              <div className="p-3 rounded-lg bg-surface-container border border-main-gold/40 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase text-main-gold">
                    Escolhendo serviços para o veículo:
                  </span>
                  {activeServices.length > 0 && (
                    <button
                      type="button"
                      onClick={handleCopyServicesToAllVehicles}
                      className="text-[11px] font-semibold text-color-success hover:underline flex items-center gap-1"
                    >
                      <span className="material-symbols-outlined text-xs">content_copy</span>
                      Repetir estes serviços nos outros veículos
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {vehicleDrafts.map((d, idx) => {
                    const v = getVehicleById(d.vehicleId);
                    const active = d.vehicleId === activeDraft?.vehicleId;
                    return (
                      <button
                        key={d.vehicleId}
                        type="button"
                        onClick={() => setActiveVehicleId(d.vehicleId)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 border ${
                          active
                            ? 'bg-main-gold text-deep-black border-main-gold shadow'
                            : 'bg-surface-container-lowest text-brand-white border-surface-container-highest hover:border-main-gold/50'
                        }`}
                      >
                        <span>
                          #{idx + 1} [{v?.plate}] {getVehicleTypeShort(v?.vehicleType)}
                        </span>
                        <span
                          className={`text-[10px] px-1.5 py-0.5 rounded ${
                            active
                              ? 'bg-deep-black/20 text-deep-black'
                              : 'bg-surface-container text-main-gold'
                          }`}
                        >
                          {d.services.length} serv.
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Bloco para Acrescentar Serviço / Adicional Fora do Catálogo */}
            <div className="p-3.5 rounded-xl bg-surface-container border border-main-gold/40 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-main-gold text-base">add_task</span>
                  <span className="text-xs font-bold uppercase tracking-wider text-main-gold">
                    Acrescentar Serviço ou Adicional Fora do Catálogo
                  </span>
                </div>
                <span className="text-[10px] text-brand-gray">
                  Soma automaticamente no Total Final da O.S.
                </span>
              </div>

              {/* Sugestões rápidas clicáveis */}
              <div className="flex flex-wrap gap-1.5">
                {[
                  'Lavagem só do Banco Traseiro',
                  'Lavagem só do Carpete do Teto',
                  'Polimento só no Teto do Carro',
                  'Uso de Produto p/ Remoção de Resíduos/Odor',
                ].map((sug) => (
                  <button
                    key={sug}
                    type="button"
                    onClick={() => setCustomServiceName(sug)}
                    className="px-2 py-0.5 rounded bg-surface-container-lowest hover:bg-surface-container-high border border-surface-container-highest hover:border-main-gold/50 text-[10px] text-brand-gray hover:text-brand-white transition"
                  >
                    + {sug}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                <div className="sm:col-span-6">
                  <label className="text-[10px] font-semibold uppercase text-outline block mb-1">
                    Descrição do Serviço / Produto Adicional
                  </label>
                  <input
                    type="text"
                    value={customServiceName}
                    onChange={(e) => setCustomServiceName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddCustomService();
                      }
                    }}
                    placeholder="Ex: Lavagem só do banco traseiro, remoção de odor..."
                    className="w-full bg-surface-container-lowest border border-surface-container-highest rounded-lg px-3 py-2 text-xs text-brand-white focus:outline-none focus:border-main-gold"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="text-[10px] font-semibold uppercase text-outline block mb-1">
                    Valor (R$)
                  </label>
                  <CurrencyInput
                    value={customServicePrice}
                    onChange={setCustomServicePrice}
                    prefix="R$"
                    className="w-full bg-surface-container-lowest border border-surface-container-highest rounded-lg px-2.5 py-2 text-xs font-mono font-bold text-main-gold focus:outline-none focus:border-main-gold"
                  />
                </div>
                <div className="sm:col-span-3">
                  <button
                    type="button"
                    onClick={handleAddCustomService}
                    className="w-full py-2 px-3 rounded-lg bg-main-gold hover:bg-bright-gold text-deep-black font-bold text-xs uppercase flex items-center justify-center gap-1 shadow"
                  >
                    <span className="material-symbols-outlined text-sm">add_circle</span>
                    Adicionar
                  </button>
                </div>
              </div>

              <label className="inline-flex items-center gap-2 text-[11px] text-brand-gray cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={saveCustomToCatalog}
                  onChange={(e) => setSaveCustomToCatalog(e.target.checked)}
                  className="rounded text-main-gold"
                />
                <span>Salvar este serviço permanentemente no Catálogo de Serviços</span>
              </label>

              {/* Lista dos personalizados adicionados neste veículo */}
              {activeServices.some((s) => s.serviceId.startsWith('custom-')) && (
                <div className="pt-2 border-t border-surface-container-highest space-y-1.5">
                  <span className="text-[10px] font-bold uppercase text-color-success block">
                    Serviços Personalizados Incluídos neste Veículo:
                  </span>
                  {activeServices
                    .filter((s) => s.serviceId.startsWith('custom-'))
                    .map((item) => (
                      <div
                        key={item.serviceId}
                        className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-color-success/10 border border-color-success/30 text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="material-symbols-outlined text-color-success text-sm">
                            check_circle
                          </span>
                          <span className="font-semibold text-brand-white truncate">
                            {item.customName}
                          </span>
                          {item.saveToCatalog && (
                            <span className="text-[9px] px-1.5 py-0.5 rounded bg-main-gold/20 text-main-gold font-bold">
                              + Catálogo
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-mono font-bold text-color-success">
                            {formatCurrency(item.adjustedPrice)}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              activeDraft &&
                              handleRemoveServiceItem(activeDraft.vehicleId, item.serviceId)
                            }
                            className="text-brand-gray hover:text-color-error"
                            title="Remover item"
                          >
                            <span className="material-symbols-outlined text-sm">close</span>
                          </button>
                        </div>
                      </div>
                    ))}
                </div>
              )}
            </div>

            {/* Category Groups */}
            <div className="space-y-4">
              {categories.map((cat) => {
                const catServices = services.filter((s) => s.categoryId === cat.id);
                if (catServices.length === 0) return null;

                return (
                  <div key={cat.id} className="space-y-2">
                    <h3 className="text-xs font-bold text-main-gold uppercase tracking-wider">
                      {cat.name}
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {catServices.map((service) => {
                        const isSelected = activeServices.some((s) => s.serviceId === service.id);
                        return (
                          <div
                            key={service.id}
                            onClick={() => handleToggleService(service)}
                            className={`p-3 rounded-lg border cursor-pointer transition-all flex justify-between items-start ${
                              isSelected
                                ? 'bg-surface-container-high border-main-gold shadow-gold-glow'
                                : 'bg-surface-container-lowest border-surface-container-highest hover:border-outline'
                            }`}
                          >
                            <div className="space-y-1 pr-2">
                              <div className="flex items-center gap-2">
                                <span
                                  className={`material-symbols-outlined text-base ${
                                    isSelected ? 'text-main-gold fill' : 'text-outline'
                                  }`}
                                >
                                  {isSelected ? 'check_box' : 'check_box_outline_blank'}
                                </span>
                                <span className="font-semibold text-xs text-brand-white">
                                  {service.name}
                                </span>
                              </div>
                              <p className="text-[10px] text-brand-gray line-clamp-1">
                                {service.description}
                              </p>
                              <div className="flex items-center gap-2 text-[10px] text-outline">
                                <span>⏱ {service.estimatedDurationMinutes} min</span>
                                {service.loyaltyEligible && (
                                  <span className="text-main-gold">★ Fidelidade</span>
                                )}
                              </div>
                            </div>
                            <span className="font-mono font-bold text-xs text-brand-white shrink-0">
                              {formatCurrency(service.defaultPrice)}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right Column: Values Summary, Box, Discount & Submit (1 Col) */}
        <div className="space-y-6">
          {/* Card 3: Alocação Operacional */}
          <div className="bg-graphite-black border border-surface-container-highest p-5 rounded-xl space-y-4">
            <h2 className="font-headline font-bold text-sm text-brand-white flex items-center gap-2 border-b border-surface-container-highest pb-3">
              <span className="material-symbols-outlined text-main-gold">assignment</span>
              <span>3. Alocação de Box & Equipe</span>
            </h2>

            <div className="space-y-3 text-xs">
              <div>
                <label className="text-[11px] font-semibold text-outline block mb-1">
                  Data da O.S. (Atendimento)
                </label>
                <input
                  type="date"
                  value={entryDate}
                  onChange={(e) => setEntryDate(e.target.value)}
                  className="w-full bg-surface-container-lowest border border-surface-container-highest rounded px-3 py-2 text-brand-white focus:border-main-gold outline-none"
                />
              </div>

              {/* Box por veículo quando > 1, ou Box único quando 1 */}
              {vehicleDrafts.length <= 1 ? (
                <div>
                  <label className="text-[11px] font-semibold text-outline block mb-1">
                    Box de Atendimento
                  </label>
                  <select
                    value={activeDraft ? activeDraft.boxNumber : defaultBoxNumber}
                    onChange={(e) => {
                      const val = parseInt(e.target.value);
                      setDefaultBoxNumber(val);
                      if (activeDraft) {
                        updateDraft(activeDraft.vehicleId, (d) => ({ ...d, boxNumber: val }));
                      }
                    }}
                    className="w-full bg-surface-container-lowest border border-surface-container-highest rounded px-3 py-2 text-brand-white"
                  >
                    {[1, 2, 3, 4, 5, 6].map((b) => (
                      <option key={b} value={b}>
                        Box {b} (Pátio Principal)
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div className="space-y-2">
                  <label className="text-[11px] font-semibold text-main-gold block">
                    Boxes dos Veículos Simultâneos
                  </label>
                  {vehicleDrafts.map((d) => {
                    const v = getVehicleById(d.vehicleId);
                    return (
                      <div
                        key={d.vehicleId}
                        className="flex items-center justify-between gap-2 bg-surface-container-lowest p-2 rounded border border-surface-container-highest"
                      >
                        <span className="font-mono text-[11px] text-brand-white truncate">
                          [{v?.plate}] {getVehicleTypeShort(v?.vehicleType)}
                        </span>
                        <select
                          value={d.boxNumber}
                          onChange={(e) =>
                            updateDraft(d.vehicleId, (dr) => ({
                              ...dr,
                              boxNumber: parseInt(e.target.value),
                            }))
                          }
                          className="bg-surface-container border border-surface-container-highest rounded px-2 py-1 text-xs text-main-gold font-bold"
                        >
                          {[1, 2, 3, 4, 5, 6].map((b) => (
                            <option key={b} value={b}>
                              Box {b}
                            </option>
                          ))}
                        </select>
                      </div>
                    );
                  })}
                </div>
              )}

              <div>
                <label className="text-[11px] font-semibold text-outline block mb-1">
                  Operador Responsável
                </label>
                <select
                  value={employeeId}
                  onChange={(e) => setEmployeeId(e.target.value)}
                  className="w-full bg-surface-container-lowest border border-surface-container-highest rounded px-3 py-2 text-brand-white"
                >
                  <option value="">Equipe Geral / Livre</option>
                  {employees.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.name} ({emp.role})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-semibold text-outline block mb-1">
                    Forma Prevista de Pagamento
                  </label>
                  <select
                    value={paymentMethod}
                    onChange={(e) => {
                      const val = e.target.value;
                      setPaymentMethod(val);
                      if (val === 'FATURADO' || val === 'CREDIARIO') {
                        setPaymentStatus('PENDENTE');
                      }
                    }}
                    className="w-full bg-surface-container-lowest border border-surface-container-highest rounded px-3 py-2 text-brand-white"
                  >
                    <option value="PIX">Pix Instantâneo</option>
                    <option value="CARTAO_CREDITO">Cartão de Crédito</option>
                    <option value="CARTAO_DEBITO">Cartão de Débito</option>
                    <option value="DINHEIRO">Dinheiro Espécie</option>
                    <option value="CREDIARIO">Crediário da Casa (Parcelado)</option>
                    <option value="FATURADO">Faturado Corporativo</option>
                  </select>
                </div>

                <div>
                  <label className="text-[11px] font-semibold text-outline block mb-1">
                    Status do Pagamento
                  </label>
                  <select
                    value={paymentStatus}
                    onChange={(e) => setPaymentStatus(e.target.value as 'PAGO' | 'PENDENTE')}
                    className="w-full bg-surface-container-lowest border border-surface-container-highest rounded px-3 py-2 text-brand-white"
                  >
                    <option value="PAGO">Pago (Já quitado)</option>
                    <option value="PENDENTE">Pendente (Pagar na entrega)</option>
                  </select>
                </div>
              </div>

              {paymentMethod === 'CREDIARIO' && (
                <div className="p-3.5 rounded-xl bg-surface-container border border-main-gold/50 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-main-gold flex items-center gap-1">
                      <span className="material-symbols-outlined text-sm">calendar_month</span>
                      Crediário da Casa — Divisão de Parcelas
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="text-[10px] font-semibold text-outline block mb-1">
                        Dividir em
                      </label>
                      <select
                        value={installmentsCount}
                        onChange={(e) => setInstallmentsCount(Number(e.target.value))}
                        className="w-full bg-surface-container-lowest border border-surface-container-highest rounded px-2.5 py-1.5 text-xs text-main-gold font-bold"
                      >
                        <option value={1}>À Vista (1x p/ data)</option>
                        {[2, 3, 4, 5, 6, 7, 8, 9, 10, 12].map((n) => (
                          <option key={n} value={n}>
                            {n}x {grandFinalTotal > 0 ? `de ${formatCurrency(grandFinalTotal / n)}` : 'parcelas'}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="text-[10px] font-semibold text-outline block mb-1">
                        Intervalo
                      </label>
                      <select
                        value={installmentIntervalDays}
                        onChange={(e) => setInstallmentIntervalDays(Number(e.target.value))}
                        className="w-full bg-surface-container-lowest border border-surface-container-highest rounded px-2.5 py-1.5 text-xs text-brand-white"
                      >
                        <option value={30}>Mensal (30 dias)</option>
                        <option value={15}>Quinzenal (15 dias)</option>
                        <option value={7}>Semanal (7 dias)</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="text-[10px] font-semibold text-outline block mb-1">
                      Data do 1º Vencimento
                    </label>
                    <input
                      type="date"
                      value={firstDueDate}
                      onChange={(e) => setFirstDueDate(e.target.value)}
                      className="w-full bg-surface-container-lowest border border-surface-container-highest rounded px-2.5 py-1.5 text-xs text-brand-white"
                    />
                  </div>

                  <div className="space-y-2 pt-1 border-t border-surface-container-highest">
                    <label className="flex items-center gap-2 text-[11px] text-brand-white cursor-pointer">
                      <input
                        type="checkbox"
                        checked={firstPaidNow}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setFirstPaidNow(checked);
                          if (checked) {
                            setFirstDueDate(entryDate);
                          }
                        }}
                        className="rounded text-main-gold"
                      />
                      <span>1ª parcela paga agora no ato (Entrada)</span>
                    </label>

                    {firstPaidNow && (
                      <select
                        value={firstPaidMethod}
                        onChange={(e) => setFirstPaidMethod(e.target.value)}
                        className="w-full bg-surface-container-lowest border border-surface-container-highest rounded px-2.5 py-1.5 text-xs text-brand-white"
                      >
                        <option value="PIX">Entrada via PIX</option>
                        <option value="DINHEIRO">Entrada em Dinheiro</option>
                        <option value="CARTAO_DEBITO">Entrada no Débito</option>
                        <option value="CARTAO_CREDITO">Entrada no Crédito</option>
                      </select>
                    )}
                  </div>

                  {grandFinalTotal > 0 && (
                    <div className="p-2 rounded bg-surface-container-lowest border border-surface-container-highest space-y-1 max-h-32 overflow-y-auto">
                      {Array.from({ length: installmentsCount }).map((_, idx) => {
                        const [y, m, d] = (firstDueDate || entryDate).split('-').map(Number);
                        const dt = new Date(y, m - 1, d + idx * installmentIntervalDays, 12, 0, 0);
                        const val = grandFinalTotal / installmentsCount;
                        const paidNow = idx === 0 && firstPaidNow;
                        return (
                          <div
                            key={idx}
                            className="flex items-center justify-between text-[10px] font-mono"
                          >
                            <span className="text-brand-gray">
                              {idx + 1}/{installmentsCount} • {dt.toLocaleDateString('pt-BR')}
                            </span>
                            <span className={paidNow ? 'text-color-success font-bold' : 'text-main-gold font-bold'}>
                              {formatCurrency(val)} {paidNow ? '(PAGA)' : ''}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              <div>
                <label className="text-[11px] font-semibold text-outline block mb-1">
                  Checklist & Observações de Entrada
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Ex: Leves riscos na porta direita, estepe presente..."
                  className="w-full bg-surface-container-lowest border border-surface-container-highest rounded p-2 text-xs text-brand-white placeholder:text-outline focus:border-main-gold"
                />
              </div>
            </div>
          </div>

          {/* Card 4: Resumo Financeiro (Individual por Veículo + Total Geral) */}
          <div className="bg-graphite-black border border-dark-gold/50 p-5 rounded-xl space-y-4 shadow-xl">
            <h2 className="font-headline font-bold text-sm text-brand-white flex items-center gap-2 border-b border-surface-container-highest pb-3">
              <span className="material-symbols-outlined text-main-gold">receipt</span>
              <span>4. Resumo Financeiro</span>
            </h2>

            <div className="space-y-3 max-h-64 overflow-y-auto pr-1">
              {vehicleDrafts.length === 0 ? (
                <p className="text-xs text-outline italic">
                  Selecione o cliente e ao menos um veículo.
                </p>
              ) : (
                vehicleDrafts.map((draft) => {
                  const veh = getVehicleById(draft.vehicleId);
                  return (
                    <div
                      key={draft.vehicleId}
                      className="p-2.5 rounded-lg bg-surface-container-lowest border border-surface-container-highest space-y-2"
                    >
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-mono font-bold text-main-gold">
                          [{veh?.plate}] {getVehicleTypeShort(veh?.vehicleType)}
                        </span>
                        <span className="text-outline">Box {draft.boxNumber}</span>
                      </div>

                      {draft.services.length === 0 ? (
                        <p className="text-[11px] text-outline italic">
                          Nenhum serviço marcado para este veículo.
                        </p>
                      ) : (
                        draft.services.map((item) => {
                          const s = services.find((srv) => srv.id === item.serviceId);
                          const displayName = item.customName || s?.name || 'Serviço';
                          return (
                            <div
                              key={item.serviceId}
                              className="flex justify-between items-center text-xs gap-1.5"
                            >
                              <span
                                className="truncate max-w-[130px] text-brand-white"
                                title={displayName}
                              >
                                {displayName}
                              </span>
                              <div className="flex items-center gap-1">
                                <div className="w-24">
                                  <CurrencyInput
                                    value={item.adjustedPrice}
                                    onChange={(val) =>
                                      handlePriceChange(draft.vehicleId, item.serviceId, val)
                                    }
                                    prefix="R$"
                                    className="w-full bg-surface-container border border-surface-container-highest rounded px-1.5 py-0.5 text-right font-mono font-bold text-main-gold text-xs focus:outline-none focus:border-main-gold"
                                  />
                                </div>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleRemoveServiceItem(draft.vehicleId, item.serviceId)
                                  }
                                  className="text-outline hover:text-color-error"
                                  title="Remover serviço"
                                >
                                  <span className="material-symbols-outlined text-sm">close</span>
                                </button>
                              </div>
                            </div>
                          );
                        })
                      )}

                      <div className="flex justify-between items-center text-[11px] pt-1 border-t border-surface-container-highest/60">
                        <span className="text-outline">Desconto neste veículo:</span>
                        <div className="w-24">
                          <CurrencyInput
                            value={draft.discountAmount}
                            onChange={(val) =>
                              updateDraft(draft.vehicleId, (d) => ({ ...d, discountAmount: val }))
                            }
                            prefix="R$"
                            className="w-full bg-surface-container border border-surface-container-highest rounded px-1.5 py-0.5 text-right font-mono text-[11px] text-brand-white focus:outline-none focus:border-main-gold"
                          />
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="pt-2 border-t border-surface-container-highest space-y-2">
              {selectedCustomerId && monthlyFixedContracts[selectedCustomerId] ? (
                <div className="p-2.5 rounded-lg bg-emerald-950/50 border border-emerald-500/40 text-[11px] text-emerald-300">
                  <strong>Cliente Mensalista Fixo ({formatCurrency(monthlyFixedContracts[selectedCustomerId])}/mês):</strong>{' '}
                  Não precisa cobrar valor avulso! Esta lavagem entrará automaticamente como{' '}
                  <strong>R$ 0,00 (Inclusa na Mensalidade)</strong> e ficará registrada nos carros lavados dele.
                </div>
              ) : (
                hasPriceOverride && (
                  <div>
                    <label className="text-[10px] font-bold text-color-warning uppercase tracking-wider block mb-1">
                      Justificativa da Alteração / Desconto *
                    </label>
                    <input
                      type="text"
                      placeholder="Motivo do desconto/ajuste (Obrigatório)"
                      value={discountJustification}
                      onChange={(e) => setDiscountJustification(e.target.value)}
                      className="w-full bg-surface-container-lowest border border-color-warning/50 rounded px-2 py-1 text-xs text-brand-white"
                    />
                  </div>
                )
              )}

              <div className="pt-2 flex justify-between items-baseline font-headline font-black text-base text-brand-white">
                <span>
                  TOTAL FINAL{vehicleDrafts.length > 1 ? ` (${vehicleDrafts.length} VEÍCULOS)` : ''}:
                </span>
                <span className="text-xl text-bright-gold font-mono">
                  {selectedCustomerId && monthlyFixedContracts[selectedCustomerId]
                    ? formatCurrency(0)
                    : formatCurrency(grandFinalTotal)}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={handleSubmitOrder}
              disabled={loading}
              className="w-full py-3 bg-main-gold hover:bg-bright-gold disabled:opacity-50 text-deep-black font-headline font-black text-xs uppercase tracking-wider rounded-lg shadow-gold-glow-lg transition flex items-center justify-center gap-2"
            >
              <span className="material-symbols-outlined text-base font-bold">check_circle</span>
              <span>
                {loading
                  ? 'Gerando Ordem(ns)...'
                  : vehicleDrafts.length > 1
                    ? `Gerar ${vehicleDrafts.length} Ordens Simultâneas e Imprimir`
                    : 'Gerar Ordem e Imprimir Comprovante'}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Success Modal / Thermal Print Queue */}
      {createdOrderIds.length > 0 && (
        <ThermalReceiptModal
          orderId={createdOrderIds[0]}
          isOpen={createdOrderIds.length > 0}
          onClose={() => {
            if (createdOrderIds.length > 1) {
              setCreatedOrderIds((prev) => prev.slice(1));
            } else {
              setCreatedOrderIds([]);
              navigate('/kanban');
            }
          }}
        />
      )}
    </div>
  );
};
