import React, { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { apiRequest } from '../services/api';
import { Customer, Vehicle, Service, ServiceCategory } from '../types';
import { ThermalReceiptModal } from '../components/ThermalReceiptModal';
import { formatCurrency } from '../utils/currency';
import { CurrencyInput } from '../components/CurrencyInput';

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
  const [selectedVehicleId, setSelectedVehicleId] = useState<string>('');
  const [customerSearch, setCustomerSearch] = useState<string>('');
  const [showCustomerSuggestions, setShowCustomerSuggestions] = useState<boolean>(false);
  const [plateSearch, setPlateSearch] = useState<string>('');
  const [selectedServices, setSelectedServices] = useState<
    { serviceId: string; quantity: number; originalPrice: number; adjustedPrice: number; discount: number }[]
  >([]);
  const [discountAmount, setDiscountAmount] = useState<number>(0);
  const [discountJustification, setDiscountJustification] = useState<string>('');
  const [boxNumber, setBoxNumber] = useState<number>(1);
  const [employeeId, setEmployeeId] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<string>('PIX');
  const [paymentStatus, setPaymentStatus] = useState<'PAGO' | 'PENDENTE'>('PAGO');
  const [entryDate, setEntryDate] = useState<string>(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });
  const [notes, setNotes] = useState<string>('');

  // Quick New Customer / Vehicle inline modal or toggle
  const [showNewCustomerForm, setShowNewCustomerForm] = useState(false);
  const [newCustomerName, setNewCustomerName] = useState('');
  const [newCustomerPhone, setNewCustomerPhone] = useState('');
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

  // Success modal
  const [createdOrderId, setCreatedOrderId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    // Load services, customers and employees
    Promise.all([
      apiRequest<Service[]>('/services'),
      apiRequest<ServiceCategory[]>('/services/categories'),
      apiRequest<{ data: Customer[] }>('/customers?limit=200'),
      apiRequest<any[]>('/team/options'),
    ]).then(([sData, catData, cData, tData]) => {
      setServices(sData);
      setCategories(catData);
      setCustomers(cData.data);
      setEmployees(tData);

      // Preselect if query params present
      const qCustId = searchParams.get('customerId');
      const qVehId = searchParams.get('vehicleId');
      const qPlate = searchParams.get('plate');
      const qBox = searchParams.get('box');
      const qPaymentMethod = searchParams.get('paymentMethod');

      if (qCustId) setSelectedCustomerId(qCustId);
      if (qVehId) setSelectedVehicleId(qVehId);
      if (qPlate) setPlateSearch(qPlate);
      if (qBox) setBoxNumber(parseInt(qBox));
      if (qPaymentMethod) {
        setPaymentMethod(qPaymentMethod);
        if (qPaymentMethod === 'FATURADO') {
          setPaymentStatus('PENDENTE');
        }
      }
    });
  }, [searchParams]);

  // Selected customer vehicles
  const selectedCustomer = customers.find((c) => c.id === selectedCustomerId);
  const customerVehicles = selectedCustomer?.vehicles || [];

  // Filtered customers for name / plate / phone search (case-insensitive)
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

  const handlePickCustomer = (c: Customer) => {
    setSelectedCustomerId(c.id);
    const matchedVeh = normalizedPlateSearch
      ? (c.vehicles || []).find((v) =>
          v.plate.toLowerCase().includes(normalizedPlateSearch)
        )
      : undefined;
    if (matchedVeh) {
      setSelectedVehicleId(matchedVeh.id);
    } else if (c.vehicles && c.vehicles.length === 1) {
      setSelectedVehicleId(c.vehicles[0].id);
    } else {
      setSelectedVehicleId('');
    }
    setCustomerSearch(`${c.code} • ${c.name}`);
    setShowCustomerSuggestions(false);
  };

  const handleToggleService = (service: Service) => {
    const existingIndex = selectedServices.findIndex((s) => s.serviceId === service.id);
    if (existingIndex > -1) {
      setSelectedServices(selectedServices.filter((_, idx) => idx !== existingIndex));
    } else {
      setSelectedServices([
        ...selectedServices,
        {
          serviceId: service.id,
          quantity: 1,
          originalPrice: service.defaultPrice,
          adjustedPrice: service.defaultPrice,
          discount: 0,
        },
      ]);
    }
  };

  const handlePriceChange = (serviceId: string, newPrice: number) => {
    setSelectedServices(
      selectedServices.map((s) =>
        s.serviceId === serviceId ? { ...s, adjustedPrice: newPrice } : s
      )
    );
  };

  // Calculations
  const originalSubtotal = selectedServices.reduce(
    (sum, item) => sum + item.originalPrice * item.quantity,
    0
  );
  const adjustedSubtotal = selectedServices.reduce(
    (sum, item) => sum + item.adjustedPrice * item.quantity,
    0
  );
  const finalTotal = Math.max(0, adjustedSubtotal - discountAmount);
  const hasPriceOverride =
    selectedServices.some((s) => s.adjustedPrice !== s.originalPrice) || discountAmount > 0;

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

      const vehicle = await apiRequest<Vehicle>('/vehicles', {
        method: 'POST',
        body: JSON.stringify({
          customerId: customer.id,
          plate: newVehiclePlate,
          brand: newVehicleBrand || 'Geral',
          model: newVehicleModel || 'Modelo Padrão',
          color: newVehicleColor || 'Preto',
        }),
      });

      // Update customers list
      customer.vehicles = [vehicle];
      setCustomers([customer, ...customers]);
      setSelectedCustomerId(customer.id);
      setSelectedVehicleId(vehicle.id);
      setShowNewCustomerForm(false);
      setErrorMsg(null);
    } catch (err: any) {
      setErrorMsg(err.message || 'Erro ao cadastrar cliente');
    } finally {
      setLoading(false);
    }
  };

  // Submit Order
  const handleSubmitOrder = async () => {
    if (!selectedCustomerId || !selectedVehicleId) {
      setErrorMsg('Selecione um cliente e um veículo.');
      return;
    }
    if (selectedServices.length === 0) {
      setErrorMsg('Selecione pelo menos um serviço.');
      return;
    }
    if (hasPriceOverride && (!discountJustification || discountJustification.trim().length < 3)) {
      setErrorMsg('Informe a justificativa para a alteração de valores/desconto.');
      return;
    }

    try {
      setLoading(true);
      setErrorMsg(null);
      const order = await apiRequest('/orders', {
        method: 'POST',
        body: JSON.stringify({
          customerId: selectedCustomerId,
          vehicleId: selectedVehicleId,
          items: selectedServices,
          boxNumber,
          employeeId: employeeId || undefined,
          discountAmount,
          discountJustification: hasPriceOverride ? discountJustification : undefined,
          paymentMethod,
          paymentStatus,
          entryDate,
          notes,
        }),
      });

      setCreatedOrderId(order.id);
    } catch (err: any) {
      setErrorMsg(err.message || 'Erro ao criar ordem de serviço');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-headline font-black text-2xl md:text-3xl text-brand-white">
            Nova Ordem de Serviço
          </h1>
          <p className="text-xs md:text-sm text-brand-gray mt-0.5">
            Abertura e checklist de entrada de veículo no pátio.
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
        {/* Left Column: Customer, Vehicle, Services Selection (2 Cols) */}
        <div className="lg:col-span-2 space-y-6">
          {/* Card 1: Cliente & Veículo */}
          <div className="bg-graphite-black border border-surface-container-highest p-5 rounded-xl space-y-4">
            <div className="flex items-center justify-between border-b border-surface-container-highest pb-3">
              <h2 className="font-headline font-bold text-sm text-brand-white flex items-center gap-2">
                <span className="material-symbols-outlined text-main-gold">person_pin</span>
                <span>1. Identificação do Cliente & Veículo</span>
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
              /* Quick Create Form */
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
                      placeholder="(11) 98888-7777"
                      value={newCustomerPhone}
                      onChange={(e) => setNewCustomerPhone(e.target.value)}
                      className="w-full bg-surface-container-lowest border border-surface-container-highest rounded px-3 py-1.5 text-xs text-brand-white"
                    />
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
                      Marca & Modelo
                    </label>
                    <input
                      type="text"
                      placeholder="Ex: BMW 320i"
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
                        setSelectedVehicleId(quickDuplicatePlate.id);
                        setCustomerSearch(`${quickDuplicatePlate.customer.name} (${quickDuplicatePlate.plate})`);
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
              /* Select Existing */
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="relative">
                  <label className="text-[11px] font-semibold uppercase tracking-wider text-outline block mb-1.5">
                    Selecione o Cliente (Digite Nome ou Placa)
                  </label>
                  <div className="relative mb-2">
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
                          setSelectedVehicleId('');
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
                          setSelectedVehicleId('');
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
                                    • Placas: {c.vehicles.map((v) => v.plate).join(', ')}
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
                      const found = customers.find((c) => c.id === val);
                      if (found) {
                        setCustomerSearch(`${found.code} • ${found.name}`);
                        setSelectedVehicleId(
                          found.vehicles && found.vehicles.length === 1 ? found.vehicles[0].id : ''
                        );
                      } else {
                        setSelectedVehicleId('');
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

                <div>
                  <label className="text-[11px] font-semibold uppercase tracking-wider text-outline block mb-1.5">
                    Veículo do Cliente
                  </label>
                  <select
                    value={selectedVehicleId}
                    onChange={(e) => setSelectedVehicleId(e.target.value)}
                    disabled={!selectedCustomerId}
                    className="w-full bg-surface-container-lowest border border-surface-container-highest rounded-lg px-3.5 py-2 text-xs text-brand-white focus:border-main-gold disabled:opacity-50"
                  >
                    <option value="">-- Escolha o Veículo --</option>
                    {customerVehicles.map((v) => (
                      <option key={v.id} value={v.id}>
                        [{v.plate}] {v.brand} {v.model} - {v.color}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}
          </div>

          {/* Card 2: Seleção de Serviços */}
          <div className="bg-graphite-black border border-surface-container-highest p-5 rounded-xl space-y-4">
            <div className="flex items-center justify-between border-b border-surface-container-highest pb-3">
              <h2 className="font-headline font-bold text-sm text-brand-white flex items-center gap-2">
                <span className="material-symbols-outlined text-main-gold">local_car_wash</span>
                <span>2. Catálogo de Serviços Solicitados</span>
              </h2>
              <span className="text-xs text-main-gold font-bold">
                {selectedServices.length} selecionado(s)
              </span>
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
                        const isSelected = selectedServices.some((s) => s.serviceId === service.id);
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

              <div>
                <label className="text-[11px] font-semibold text-outline block mb-1">
                  Box de Atendimento
                </label>
                <select
                  value={boxNumber}
                  onChange={(e) => setBoxNumber(parseInt(e.target.value))}
                  className="w-full bg-surface-container-lowest border border-surface-container-highest rounded px-3 py-2 text-brand-white"
                >
                  {[1, 2, 3, 4, 5, 6].map((b) => (
                    <option key={b} value={b}>
                      Box {b} (Pátio Principal)
                    </option>
                  ))}
                </select>
              </div>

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
                      if (val === 'FATURADO') {
                        setPaymentStatus('PENDENTE');
                      }
                    }}
                    className="w-full bg-surface-container-lowest border border-surface-container-highest rounded px-3 py-2 text-brand-white"
                  >
                    <option value="PIX">Pix Instantâneo</option>
                    <option value="CARTAO_CREDITO">Cartão de Crédito</option>
                    <option value="CARTAO_DEBITO">Cartão de Débito</option>
                    <option value="DINHEIRO">Dinheiro Espécie</option>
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

          {/* Card 4: Resumo Financeiro & Desconto Justificado */}
          <div className="bg-graphite-black border border-dark-gold/50 p-5 rounded-xl space-y-4 shadow-xl">
            <h2 className="font-headline font-bold text-sm text-brand-white flex items-center gap-2 border-b border-surface-container-highest pb-3">
              <span className="material-symbols-outlined text-main-gold">receipt</span>
              <span>4. Resumo Financeiro</span>
            </h2>

            {/* Selected items table preview */}
            <div className="space-y-2 max-h-40 overflow-y-auto">
              {selectedServices.map((item) => {
                const s = services.find((srv) => srv.id === item.serviceId);
                return (
                  <div
                    key={item.serviceId}
                    className="flex justify-between items-center text-xs bg-surface-container-lowest p-2 rounded gap-2"
                  >
                    <span className="truncate max-w-[130px] text-brand-white">{s?.name}</span>
                    <div className="w-24">
                      <CurrencyInput
                        value={item.adjustedPrice}
                        onChange={(val) => handlePriceChange(item.serviceId, val)}
                        prefix="R$"
                        className="w-full bg-surface-container border border-surface-container-highest rounded px-1.5 py-0.5 text-right font-mono font-bold text-main-gold text-xs focus:outline-none focus:border-main-gold"
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Discount input */}
            <div className="pt-2 border-t border-surface-container-highest space-y-2">
              <div className="flex justify-between items-center text-xs">
                <span className="text-outline">Desconto Geral (R$):</span>
                <div className="w-28">
                  <CurrencyInput
                    value={discountAmount}
                    onChange={setDiscountAmount}
                    prefix="R$"
                    className="w-full bg-surface-container-lowest border border-surface-container-highest rounded px-2 py-1 text-right font-mono text-xs text-brand-white focus:outline-none focus:border-main-gold"
                  />
                </div>
              </div>

              {hasPriceOverride && (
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
              )}

              <div className="pt-2 flex justify-between items-baseline font-headline font-black text-base text-brand-white">
                <span>TOTAL FINAL:</span>
                <span className="text-xl text-bright-gold font-mono">
                  {formatCurrency(finalTotal)}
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
              <span>{loading ? 'Gerando Ordem...' : 'Gerar Ordem e Imprimir Comprovante'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Success Modal / Thermal Print */}
      {createdOrderId && (
        <ThermalReceiptModal
          orderId={createdOrderId}
          isOpen={!!createdOrderId}
          onClose={() => {
            setCreatedOrderId(null);
            navigate('/kanban');
          }}
        />
      )}
    </div>
  );
};
