import React, { useEffect, useState } from 'react';
import { apiRequest } from '../services/api';
import { Customer, Quote, QuoteItem, Service } from '../types';
import { formatCurrency } from '../utils/currency';
import { CurrencyInput } from '../components/CurrencyInput';
import { QuotePdfModal } from '../components/QuotePdfModal';

export const QuotesPage: React.FC = () => {
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [catalogServices, setCatalogServices] = useState<Service[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [toast, setToast] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  // Modal Create/Edit Quote
  const [showModal, setShowModal] = useState(false);
  const [editingQuote, setEditingQuote] = useState<Quote | null>(null);
  const [saving, setSaving] = useState(false);

  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [vehiclePlate, setVehiclePlate] = useState('');
  const [vehicleModel, setVehicleModel] = useState('');
  const [items, setItems] = useState<QuoteItem[]>([
    { description: '', quantity: 1, unitPrice: 0 },
  ]);
  const [discountAmount, setDiscountAmount] = useState<number>(0);
  const [validityDays, setValidityDays] = useState<number>(15);
  const [paymentConditions, setPaymentConditions] = useState(
    'À vista no PIX, Dinheiro ou Cartão (até 3x sem juros)'
  );
  const [notes, setNotes] = useState('');
  const [status, setStatus] = useState<Quote['status']>('PENDENTE');

  // PDF Print Modal
  const [pdfQuote, setPdfQuote] = useState<Quote | null>(null);

  const showToast = (text: string, type: 'success' | 'error' = 'success') => {
    setToast({ text, type });
    setTimeout(() => setToast(null), 5000);
  };

  const fetchQuotes = async (s = search, st = statusFilter) => {
    try {
      setLoading(true);
      const data = await apiRequest<Quote[]>(
        `/quotes?search=${encodeURIComponent(s)}&status=${st}`,
        { forceRefresh: true }
      );
      setQuotes(data);
    } catch (err: any) {
      console.error('Erro ao carregar orçamentos:', err);
      showToast(err.message || 'Erro ao carregar orçamentos.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchQuotes();
  }, [statusFilter]);

  useEffect(() => {
    Promise.all([
      apiRequest<{ data: Customer[] }>('/customers?limit=200'),
      apiRequest<Service[]>('/services'),
    ])
      .then(([cRes, sRes]) => {
        setCustomers(cRes.data || []);
        setCatalogServices(sRes || []);
      })
      .catch(() => {});
  }, []);

  const resetForm = () => {
    setEditingQuote(null);
    setSelectedCustomerId('');
    setCustomerName('');
    setCustomerPhone('');
    setVehiclePlate('');
    setVehicleModel('');
    setItems([{ description: '', quantity: 1, unitPrice: 0 }]);
    setDiscountAmount(0);
    setValidityDays(15);
    setPaymentConditions('À vista no PIX, Dinheiro ou Cartão (até 3x sem juros)');
    setNotes('');
    setStatus('PENDENTE');
  };

  const openNewQuoteModal = () => {
    resetForm();
    setShowModal(true);
  };

  const openEditQuoteModal = (q: Quote) => {
    setEditingQuote(q);
    setSelectedCustomerId(q.customerId || '');
    setCustomerName(q.customerName);
    setCustomerPhone(q.customerPhone || '');
    setVehiclePlate(q.vehiclePlate || '');
    setVehicleModel(q.vehicleModel || '');
    setItems(
      q.items && q.items.length > 0
        ? q.items
        : [{ description: '', quantity: 1, unitPrice: 0 }]
    );
    setDiscountAmount(q.discountAmount || 0);
    setValidityDays(q.validityDays || 15);
    setPaymentConditions(q.paymentConditions || '');
    setNotes(q.notes || '');
    setStatus(q.status);
    setShowModal(true);
  };

  const handleSelectExistingCustomer = (custId: string) => {
    setSelectedCustomerId(custId);
    const found = customers.find((c) => c.id === custId);
    if (found) {
      setCustomerName(found.name);
      setCustomerPhone(found.whatsapp || found.phone);
      if (found.vehicles && found.vehicles.length > 0) {
        const v = found.vehicles[0];
        setVehiclePlate(v.plate);
        setVehicleModel(`${v.brand} ${v.model}`);
      }
    }
  };

  const handleAddItem = () => {
    setItems([...items, { description: '', quantity: 1, unitPrice: 0 }]);
  };

  const handleRemoveItem = (idx: number) => {
    if (items.length <= 1) return;
    setItems(items.filter((_, i) => i !== idx));
  };

  const handleItemChange = (
    idx: number,
    field: keyof QuoteItem,
    value: string | number
  ) => {
    setItems(
      items.map((item, i) => (i === idx ? { ...item, [field]: value } : item))
    );
  };

  const handleImportCatalogService = (serviceId: string) => {
    const s = catalogServices.find((srv) => srv.id === serviceId);
    if (!s) return;
    const emptyIdx = items.findIndex((i) => !i.description.trim() && i.unitPrice === 0);
    if (emptyIdx > -1) {
      setItems(
        items.map((item, idx) =>
          idx === emptyIdx
            ? { description: s.name, quantity: 1, unitPrice: s.defaultPrice }
            : item
        )
      );
    } else {
      setItems([...items, { description: s.name, quantity: 1, unitPrice: s.defaultPrice }]);
    }
  };

  const subtotal = items.reduce(
    (sum, item) => sum + (Number(item.unitPrice) || 0) * (Number(item.quantity) || 1),
    0
  );
  const finalTotal = Math.max(0, subtotal - (Number(discountAmount) || 0));

  const handleSaveQuote = async (e: React.FormEvent) => {
    e.preventDefault();
    const validItems = items.filter((i) => i.description.trim().length > 0);
    if (validItems.length === 0) {
      showToast('Adicione pelo menos um serviço com descrição no orçamento.', 'error');
      return;
    }

    try {
      setSaving(true);
      const payload = {
        customerId: selectedCustomerId || null,
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim() || null,
        vehiclePlate: vehiclePlate.trim().toUpperCase() || null,
        vehicleModel: vehicleModel.trim() || null,
        items: validItems.map((i) => ({
          description: i.description.trim(),
          quantity: Number(i.quantity) || 1,
          unitPrice: Number(i.unitPrice) || 0,
        })),
        discountAmount: Number(discountAmount) || 0,
        validityDays: Number(validityDays) || 15,
        paymentConditions: paymentConditions.trim() || null,
        notes: notes.trim() || null,
        status,
      };

      let saved: Quote;
      if (editingQuote) {
        saved = await apiRequest<Quote>(`/quotes/${editingQuote.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        showToast(`Orçamento ${saved.quoteNumber} atualizado com sucesso!`);
      } else {
        saved = await apiRequest<Quote>('/quotes', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        showToast(`Orçamento ${saved.quoteNumber} criado com sucesso!`);
      }

      setShowModal(false);
      fetchQuotes();
      setPdfQuote(saved);
    } catch (err: any) {
      showToast(err.message || 'Erro ao salvar orçamento.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (id: string, newStatus: Quote['status']) => {
    try {
      await apiRequest(`/quotes/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: newStatus }),
      });
      showToast('Status do orçamento atualizado!');
      fetchQuotes();
    } catch (err: any) {
      showToast(err.message || 'Erro ao atualizar status.', 'error');
    }
  };

  const handleDeleteQuote = async (q: Quote) => {
    if (!window.confirm(`Deseja excluir permanentemente o orçamento ${q.quoteNumber}?`)) return;
    try {
      await apiRequest(`/quotes/${q.id}`, { method: 'DELETE' });
      showToast(`Orçamento ${q.quoteNumber} excluído!`);
      fetchQuotes();
    } catch (err: any) {
      showToast(err.message || 'Erro ao excluir orçamento.', 'error');
    }
  };

  const pendingQuotes = quotes.filter((q) => q.status === 'PENDENTE');
  const approvedQuotes = quotes.filter((q) => q.status === 'APROVADO' || q.status === 'CONVERTIDO');
  const totalAmountAll = quotes.reduce((s, q) => s + q.finalTotal, 0);

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-12">
      {/* Toast */}
      {toast && (
        <div
          className={`p-3.5 rounded-xl border flex items-center justify-between text-xs font-medium animate-fade-in shadow-xl ${
            toast.type === 'success'
              ? 'bg-emerald-950/80 border-emerald-500/50 text-emerald-300'
              : 'bg-red-950/80 border-red-500/50 text-red-300'
          }`}
        >
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-base">
              {toast.type === 'success' ? 'check_circle' : 'error'}
            </span>
            <span>{toast.text}</span>
          </div>
          <button onClick={() => setToast(null)}>
            <span className="material-symbols-outlined text-sm">close</span>
          </button>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-graphite-black border border-surface-container-highest p-5 rounded-2xl">
        <div>
          <div className="flex items-center gap-2.5">
            <span className="material-symbols-outlined text-main-gold text-2xl">request_quote</span>
            <h1 className="font-headline font-black text-2xl md:text-3xl text-brand-white">
              Orçamentos
            </h1>
          </div>
          <p className="text-xs md:text-sm text-brand-gray mt-1">
            Crie orçamentos personalizados com serviços e valores sob medida, imprima em PDF oficial e envie no WhatsApp.
          </p>
        </div>

        <button
          onClick={openNewQuoteModal}
          className="px-4 py-2.5 bg-main-gold hover:bg-bright-gold text-deep-black text-xs font-bold uppercase tracking-wider rounded-lg shadow-gold-glow flex items-center gap-1.5 transition self-start md:self-auto"
        >
          <span className="material-symbols-outlined text-base">add_circle</span>
          <span>Novo Orçamento</span>
        </button>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-graphite-black border border-main-gold/30 p-4 rounded-xl space-y-1">
          <div className="flex justify-between items-center text-main-gold">
            <span className="text-[11px] font-bold uppercase tracking-wider">Total Orçado</span>
            <span className="material-symbols-outlined text-lg">payments</span>
          </div>
          <p className="font-headline font-black text-2xl font-mono text-brand-white">
            {formatCurrency(totalAmountAll)}
          </p>
          <p className="text-[11px] text-brand-gray">{quotes.length} orçamento(s) registrados</p>
        </div>

        <div className="bg-graphite-black border border-amber-500/40 p-4 rounded-xl space-y-1">
          <div className="flex justify-between items-center text-amber-400">
            <span className="text-[11px] font-bold uppercase tracking-wider">Aguardando Cliente</span>
            <span className="material-symbols-outlined text-lg">hourglass_top</span>
          </div>
          <p className="font-headline font-black text-2xl font-mono text-brand-white">
            {pendingQuotes.length}
          </p>
          <p className="text-[11px] text-brand-gray">
            Soma: {formatCurrency(pendingQuotes.reduce((s, q) => s + q.finalTotal, 0))}
          </p>
        </div>

        <div className="bg-graphite-black border border-emerald-500/30 p-4 rounded-xl space-y-1">
          <div className="flex justify-between items-center text-color-success">
            <span className="text-[11px] font-bold uppercase tracking-wider">Aprovados</span>
            <span className="material-symbols-outlined text-lg">check_circle</span>
          </div>
          <p className="font-headline font-black text-2xl font-mono text-brand-white">
            {approvedQuotes.length}
          </p>
          <p className="text-[11px] text-brand-gray">
            Soma: {formatCurrency(approvedQuotes.reduce((s, q) => s + q.finalTotal, 0))}
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-graphite-black border border-surface-container-highest p-4 rounded-xl flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            fetchQuotes(search, statusFilter);
          }}
          className="flex-1 flex gap-2"
        >
          <div className="relative flex-1">
            <span className="material-symbols-outlined text-outline text-lg absolute left-3 top-1/2 -translate-y-1/2">
              search
            </span>
            <input
              type="text"
              placeholder="Buscar por número ORC, cliente, placa ou veículo..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full bg-surface-container-lowest border border-surface-container-highest rounded-lg pl-9 pr-3 py-2 text-xs text-brand-white focus:border-main-gold outline-none"
            />
          </div>
          <button
            type="submit"
            className="px-4 py-2 bg-surface-container hover:bg-surface-container-high border border-surface-container-highest text-xs font-bold text-brand-white rounded-lg"
          >
            Buscar
          </button>
        </form>

        <div className="flex items-center gap-1 bg-surface-container-lowest p-1 rounded-lg border border-surface-container-highest">
          {[
            { id: 'ALL', label: 'Todos' },
            { id: 'PENDENTE', label: 'Pendentes' },
            { id: 'APROVADO', label: 'Aprovados' },
            { id: 'RECUSADO', label: 'Recusados' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3 py-1.5 rounded text-xs font-semibold transition ${
                statusFilter === tab.id
                  ? 'bg-main-gold text-deep-black font-bold'
                  : 'text-brand-gray hover:text-brand-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Quotes Table */}
      <div className="bg-graphite-black border border-surface-container-highest rounded-xl overflow-hidden shadow-lg">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-surface-container-highest bg-surface-container text-outline font-semibold uppercase text-[10px]">
              <tr>
                <th className="p-3.5">Nº Orçamento</th>
                <th className="p-3.5">Data</th>
                <th className="p-3.5">Cliente</th>
                <th className="p-3.5">Veículo / Placa</th>
                <th className="p-3.5">Serviços Criados</th>
                <th className="p-3.5 text-right">Valor Total</th>
                <th className="p-3.5 text-center">Status</th>
                <th className="p-3.5 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-container-highest/50">
              {loading ? (
                <tr>
                  <td colSpan={8} className="p-10 text-center text-main-gold">
                    <span className="material-symbols-outlined animate-spin text-2xl">sync</span>
                  </td>
                </tr>
              ) : quotes.length === 0 ? (
                <tr>
                  <td colSpan={8} className="p-10 text-center text-outline italic">
                    Nenhum orçamento cadastrado ainda. Clique em &ldquo;Novo Orçamento&rdquo; para criar o primeiro!
                  </td>
                </tr>
              ) : (
                quotes.map((q) => (
                  <tr key={q.id} className="hover:bg-surface-container/40 transition">
                    <td className="p-3.5 font-mono font-bold text-main-gold">
                      {q.quoteNumber}
                    </td>
                    <td className="p-3.5 text-brand-gray whitespace-nowrap text-[11px]">
                      {new Date(q.createdAt).toLocaleDateString('pt-BR')}
                    </td>
                    <td className="p-3.5">
                      <span className="font-semibold text-brand-white block">{q.customerName}</span>
                      {q.customerPhone && (
                        <span className="text-[10px] text-brand-gray">{q.customerPhone}</span>
                      )}
                    </td>
                    <td className="p-3.5">
                      <span className="text-brand-white block">{q.vehicleModel || '—'}</span>
                      {q.vehiclePlate && (
                        <span className="font-mono text-[10px] text-main-gold font-bold">
                          {q.vehiclePlate}
                        </span>
                      )}
                    </td>
                    <td className="p-3.5 text-brand-gray max-w-xs truncate text-[11px]">
                      {q.items.map((i) => `${i.quantity}x ${i.description}`).join(', ')}
                    </td>
                    <td className="p-3.5 text-right font-mono font-bold text-brand-white">
                      {formatCurrency(q.finalTotal)}
                    </td>
                    <td className="p-3.5 text-center">
                      <select
                        value={q.status}
                        onChange={(e) => handleStatusChange(q.id, e.target.value as Quote['status'])}
                        className={`px-2 py-1 rounded text-[10px] font-bold uppercase border outline-none cursor-pointer ${
                          q.status === 'APROVADO' || q.status === 'CONVERTIDO'
                            ? 'bg-emerald-950/60 text-color-success border-emerald-700/60'
                            : q.status === 'RECUSADO'
                            ? 'bg-red-950/60 text-red-400 border-red-700/60'
                            : 'bg-amber-950/60 text-amber-400 border-amber-700/60'
                        }`}
                      >
                        <option value="PENDENTE">Pendente</option>
                        <option value="APROVADO">Aprovado</option>
                        <option value="RECUSADO">Recusado</option>
                      </select>
                    </td>
                    <td className="p-3.5 text-right whitespace-nowrap">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => setPdfQuote(q)}
                          className="px-2.5 py-1 bg-main-gold/15 hover:bg-main-gold hover:text-deep-black text-main-gold rounded border border-main-gold/30 text-[10px] font-bold flex items-center gap-1 transition"
                          title="Visualizar Cabeçalho Oficial, PDF e Imprimir"
                        >
                          <span className="material-symbols-outlined text-sm">print</span>
                          <span>PDF / Imprimir</span>
                        </button>
                        <button
                          onClick={() => openEditQuoteModal(q)}
                          className="p-1.5 bg-surface-container hover:bg-main-gold hover:text-deep-black text-main-gold rounded border border-main-gold/30 transition"
                          title="Editar Orçamento"
                        >
                          <span className="material-symbols-outlined text-[15px]">edit</span>
                        </button>
                        <button
                          onClick={() => handleDeleteQuote(q)}
                          className="p-1.5 bg-red-950/40 hover:bg-red-600 text-red-400 hover:text-white rounded border border-red-500/30 transition"
                          title="Excluir Orçamento"
                        >
                          <span className="material-symbols-outlined text-[15px]">delete_forever</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal: Criar / Editar Orçamento */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm">
          <div className="bg-graphite-black border border-main-gold/50 rounded-2xl max-w-3xl w-full max-h-[92vh] overflow-y-auto shadow-2xl animate-fade-in">
            <div className="p-4 bg-surface-container-high border-b border-surface-container-highest flex justify-between items-center sticky top-0 z-10">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-main-gold">request_quote</span>
                <h3 className="font-headline font-bold text-sm text-brand-white">
                  {editingQuote ? `Editar Orçamento ${editingQuote.quoteNumber}` : 'Novo Orçamento de Serviços'}
                </h3>
              </div>
              <button
                onClick={() => setShowModal(false)}
                className="text-brand-gray hover:text-brand-white"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            <form onSubmit={handleSaveQuote} className="p-5 space-y-5 text-xs">
              {/* Seleção opcional de cliente já cadastrado */}
              <div className="bg-surface-container-low border border-surface-container-highest p-3.5 rounded-xl space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <span className="font-bold text-main-gold uppercase text-[10px] tracking-wider">
                    1. Dados do Cliente & Veículo
                  </span>
                  <select
                    value={selectedCustomerId}
                    onChange={(e) => handleSelectExistingCustomer(e.target.value)}
                    className="bg-surface-container border border-surface-container-highest rounded-lg px-2.5 py-1 text-[11px] text-brand-white outline-none focus:border-main-gold"
                  >
                    <option value="">-- Importar Cliente Cadastrado (Opcional) --</option>
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.code} • {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-brand-white mb-1">
                      Nome do Cliente / Empresa <span className="text-main-gold">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="Ex: João da Silva"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      className="w-full bg-surface-container border border-surface-container-highest rounded-lg px-3 py-2 text-brand-white focus:border-main-gold outline-none"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-brand-white mb-1">
                      Telefone / WhatsApp
                    </label>
                    <input
                      type="text"
                      placeholder="(81) 99999-9999"
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      className="w-full bg-surface-container border border-surface-container-highest rounded-lg px-3 py-2 text-brand-white focus:border-main-gold outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-brand-white mb-1">
                      Marca / Modelo do Veículo
                    </label>
                    <input
                      type="text"
                      placeholder="Ex: Toyota Hilux / Honda Civic"
                      value={vehicleModel}
                      onChange={(e) => setVehicleModel(e.target.value)}
                      className="w-full bg-surface-container border border-surface-container-highest rounded-lg px-3 py-2 text-brand-white focus:border-main-gold outline-none"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-brand-white mb-1">Placa</label>
                    <input
                      type="text"
                      placeholder="ABC1D23"
                      value={vehiclePlate}
                      onChange={(e) => setVehiclePlate(e.target.value.toUpperCase())}
                      className="w-full bg-surface-container border border-surface-container-highest rounded-lg px-3 py-2 text-brand-white font-mono uppercase focus:border-main-gold outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* Serviços e Valores criados no orçamento */}
              <div className="bg-surface-container-low border border-surface-container-highest p-3.5 rounded-xl space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-main-gold uppercase text-[10px] tracking-wider">
                    2. Serviços e Valores do Orçamento
                  </span>

                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value=""
                      onChange={(e) => {
                        if (e.target.value) handleImportCatalogService(e.target.value);
                      }}
                      className="bg-surface-container border border-surface-container-highest rounded-lg px-2.5 py-1 text-[11px] text-brand-gray focus:border-main-gold outline-none"
                    >
                      <option value="">+ Importar do Catálogo...</option>
                      {catalogServices.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} ({formatCurrency(s.defaultPrice)})
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      onClick={handleAddItem}
                      className="px-2.5 py-1 bg-main-gold/20 hover:bg-main-gold hover:text-deep-black text-main-gold font-bold rounded-lg border border-main-gold/40 flex items-center gap-1 transition text-[11px]"
                    >
                      <span className="material-symbols-outlined text-sm">add</span>
                      <span>Criar Serviço</span>
                    </button>
                  </div>
                </div>

                <div className="space-y-2">
                  {items.map((item, idx) => (
                    <div
                      key={idx}
                      className="grid grid-cols-12 gap-2 items-center bg-surface-container-lowest p-2.5 rounded-lg border border-surface-container-highest"
                    >
                      <div className="col-span-12 sm:col-span-6">
                        <label className="text-[10px] text-outline block mb-0.5">
                          Nome / Descrição do Serviço *
                        </label>
                        <input
                          type="text"
                          required
                          placeholder="Ex: Polimento Técnico + Vitrificação 3 anos"
                          value={item.description}
                          onChange={(e) => handleItemChange(idx, 'description', e.target.value)}
                          className="w-full bg-surface-container border border-surface-container-highest rounded px-2.5 py-1.5 text-brand-white focus:border-main-gold outline-none"
                        />
                      </div>
                      <div className="col-span-4 sm:col-span-2">
                        <label className="text-[10px] text-outline block mb-0.5">Qtd.</label>
                        <input
                          type="number"
                          min={1}
                          value={item.quantity}
                          onChange={(e) =>
                            handleItemChange(idx, 'quantity', Math.max(1, parseInt(e.target.value) || 1))
                          }
                          className="w-full bg-surface-container border border-surface-container-highest rounded px-2.5 py-1.5 text-brand-white font-mono text-center focus:border-main-gold outline-none"
                        />
                      </div>
                      <div className="col-span-6 sm:col-span-3">
                        <label className="text-[10px] text-outline block mb-0.5">
                          Valor Unitário (R$)
                        </label>
                        <CurrencyInput
                          value={item.unitPrice}
                          onChange={(val) => handleItemChange(idx, 'unitPrice', val)}
                          prefix="R$"
                          className="w-full bg-surface-container border border-surface-container-highest rounded px-2.5 py-1.5 text-right font-mono font-bold text-main-gold focus:border-main-gold outline-none"
                        />
                      </div>
                      <div className="col-span-2 sm:col-span-1 flex justify-end pt-4">
                        <button
                          type="button"
                          onClick={() => handleRemoveItem(idx)}
                          disabled={items.length <= 1}
                          className="p-1.5 text-red-400 hover:bg-red-950/50 rounded disabled:opacity-30 transition"
                          title="Remover serviço"
                        >
                          <span className="material-symbols-outlined text-base">delete</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Desconto, Validade, Condições e Resumo */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-brand-white mb-1">
                    Desconto (R$)
                  </label>
                  <CurrencyInput
                    value={discountAmount}
                    onChange={(val) => setDiscountAmount(val)}
                    prefix="R$"
                    className="w-full bg-surface-container border border-surface-container-highest rounded-lg px-3 py-2 text-right font-mono font-bold text-brand-white focus:border-main-gold outline-none"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-brand-white mb-1">
                    Validade (dias)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={365}
                    value={validityDays}
                    onChange={(e) => setValidityDays(Math.max(1, parseInt(e.target.value) || 15))}
                    className="w-full bg-surface-container border border-surface-container-highest rounded-lg px-3 py-2 text-brand-white font-mono focus:border-main-gold outline-none"
                  />
                </div>
                <div className="bg-surface-container-lowest border border-main-gold/40 rounded-lg p-2.5 flex flex-col justify-center items-end">
                  <span className="text-[10px] uppercase font-bold text-outline">
                    Total do Orçamento
                  </span>
                  <span className="font-mono font-black text-lg text-main-gold">
                    {formatCurrency(finalTotal)}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-brand-white mb-1">
                    Condições de Pagamento
                  </label>
                  <input
                    type="text"
                    value={paymentConditions}
                    onChange={(e) => setPaymentConditions(e.target.value)}
                    className="w-full bg-surface-container border border-surface-container-highest rounded-lg px-3 py-2 text-brand-white focus:border-main-gold outline-none"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-brand-white mb-1">Observações</label>
                  <input
                    type="text"
                    placeholder="Tempo estimado de execução, garantia, etc."
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className="w-full bg-surface-container border border-surface-container-highest rounded-lg px-3 py-2 text-brand-white focus:border-main-gold outline-none"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-surface-container-highest flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 bg-surface-container hover:bg-surface-container-high text-brand-gray rounded-lg font-semibold"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 bg-main-gold hover:bg-bright-gold text-deep-black font-bold uppercase rounded-lg shadow-gold-glow flex items-center gap-1.5"
                >
                  <span className="material-symbols-outlined text-sm">save</span>
                  <span>{saving ? 'Salvando...' : 'Salvar e Gerar Orçamento'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Impressão / PDF Oficial do Orçamento */}
      <QuotePdfModal
        quote={pdfQuote}
        isOpen={!!pdfQuote}
        onClose={() => setPdfQuote(null)}
      />
    </div>
  );
};
