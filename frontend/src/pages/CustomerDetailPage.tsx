import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { apiRequest } from '../services/api';
import { Customer, Vehicle } from '../types';
import { formatCurrency } from '../utils/currency';
import { VEHICLE_TYPE_OPTIONS, getVehicleTypeShort } from '../utils/vehicleTypes';
import { OrderDeleteModal } from '../components/OrderDeleteModal';
import { OrderEditModal } from '../components/OrderEditModal';

export const CustomerDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  // New vehicle modal state
  const [showVehicleModal, setShowVehicleModal] = useState(false);
  const [plate, setPlate] = useState('');
  const [vehType, setVehType] = useState('CARRO');
  const [brand, setBrand] = useState('');
  const [model, setModel] = useState('');
  const [color, setColor] = useState('');
  const [year, setYear] = useState<number>(2024);

  // Edit customer modal state
  const [showEditCustomerModal, setShowEditCustomerModal] = useState(false);
  const [custName, setCustName] = useState('');
  const [custPhone, setCustPhone] = useState('');
  const [custWhatsapp, setCustWhatsapp] = useState('');
  const [custEmail, setCustEmail] = useState('');
  const [custDocument, setCustDocument] = useState('');
  const [custAddress, setCustAddress] = useState('');
  const [custNotes, setCustNotes] = useState('');
  const [custStatus, setCustStatus] = useState('ATIVO');
  const [custPrivacyConsent, setCustPrivacyConsent] = useState(true);
  const [savingCustomer, setSavingCustomer] = useState(false);

  // Delete customer modal state
  const [showDeleteCustomerModal, setShowDeleteCustomerModal] = useState(false);
  const [deletingCustomer, setDeletingCustomer] = useState(false);

  // Edit vehicle modal state
  const [editingVehicle, setEditingVehicle] = useState<Vehicle | null>(null);
  const [editVehPlate, setEditVehPlate] = useState('');
  const [editVehType, setEditVehType] = useState('CARRO');
  const [editVehBrand, setEditVehBrand] = useState('');
  const [editVehModel, setEditVehModel] = useState('');
  const [editVehColor, setEditVehColor] = useState('');
  const [editVehYear, setEditVehYear] = useState<number>(2024);
  const [editVehNotes, setEditVehNotes] = useState('');
  const [savingVehicle, setSavingVehicle] = useState(false);

  // Delete vehicle modal state
  const [deletingVehicle, setDeletingVehicle] = useState<Vehicle | null>(null);
  const [isDeletingVehicle, setIsDeletingVehicle] = useState(false);

  // Service Order Edit & Delete modal states
  const [selectedEditOrderId, setSelectedEditOrderId] = useState<string | null>(null);
  const [selectedDeleteOrder, setSelectedDeleteOrder] = useState<any | null>(null);

  const fetchCustomer = async () => {
    try {
      setLoading(true);
      const data = await apiRequest<Customer>(`/customers/${id}`);
      setCustomer(data);
    } catch (err) {
      console.error('Erro ao buscar cliente:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (id) fetchCustomer();
  }, [id]);

  // Customer Edit & Delete Handlers
  const handleOpenEditCustomer = () => {
    if (!customer) return;
    setCustName(customer.name || '');
    setCustPhone(customer.phone || '');
    setCustWhatsapp(customer.whatsapp || '');
    setCustEmail(customer.email || '');
    setCustDocument(customer.document || '');
    setCustAddress(customer.address || '');
    setCustNotes(customer.notes || '');
    setCustStatus(customer.status || 'ATIVO');
    setCustPrivacyConsent(customer.privacyConsent ?? true);
    setShowEditCustomerModal(true);
  };

  const handleSaveCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customer) return;

    try {
      setSavingCustomer(true);
      await apiRequest(`/customers/${customer.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          name: custName,
          phone: custPhone,
          whatsapp: custWhatsapp || custPhone,
          email: custEmail,
          document: custDocument,
          address: custAddress,
          notes: custNotes,
          status: custStatus,
          privacyConsent: custPrivacyConsent,
        }),
      });
      setShowEditCustomerModal(false);
      fetchCustomer();
    } catch (err: any) {
      alert(err.message || 'Erro ao atualizar dados do cliente');
    } finally {
      setSavingCustomer(false);
    }
  };

  const handleConfirmDeleteCustomer = async () => {
    if (!customer) return;

    try {
      setDeletingCustomer(true);
      await apiRequest(`/customers/${customer.id}`, {
        method: 'DELETE',
      });
      setShowDeleteCustomerModal(false);
      navigate('/clientes');
    } catch (err: any) {
      alert(err.message || 'Erro ao excluir cliente');
    } finally {
      setDeletingCustomer(false);
    }
  };

  // Vehicle Create, Edit & Delete Handlers
  const handleAddVehicle = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/vehicles', {
        method: 'POST',
        body: JSON.stringify({
          customerId: id,
          plate,
          vehicleType: vehType,
          brand,
          model,
          color,
          year: Number(year),
        }),
      });
      setShowVehicleModal(false);
      setPlate('');
      setVehType('CARRO');
      setBrand('');
      setModel('');
      setColor('');
      fetchCustomer();
    } catch (err: any) {
      alert(err.message || 'Erro ao cadastrar veículo');
    }
  };

  const handleOpenEditVehicle = (v: Vehicle) => {
    setEditingVehicle(v);
    setEditVehPlate(v.plate || '');
    setEditVehType(v.vehicleType || 'CARRO');
    setEditVehBrand(v.brand || '');
    setEditVehModel(v.model || '');
    setEditVehColor(v.color || '');
    setEditVehYear(v.year || 2024);
    setEditVehNotes(v.notes || '');
  };

  const handleSaveVehicle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingVehicle) return;

    try {
      setSavingVehicle(true);
      await apiRequest(`/vehicles/${editingVehicle.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          plate: editVehPlate,
          vehicleType: editVehType,
          brand: editVehBrand,
          model: editVehModel,
          color: editVehColor,
          year: Number(editVehYear),
          notes: editVehNotes,
        }),
      });
      setEditingVehicle(null);
      fetchCustomer();
    } catch (err: any) {
      alert(err.message || 'Erro ao atualizar veículo');
    } finally {
      setSavingVehicle(false);
    }
  };

  const handleConfirmDeleteVehicle = async () => {
    if (!deletingVehicle) return;

    try {
      setIsDeletingVehicle(true);
      await apiRequest(`/vehicles/${deletingVehicle.id}`, {
        method: 'DELETE',
      });
      setDeletingVehicle(null);
      fetchCustomer();
    } catch (err: any) {
      alert(err.message || 'Erro ao remover veículo');
    } finally {
      setIsDeletingVehicle(false);
    }
  };

  const handleRedeemReward = async (rewardId: string) => {
    try {
      await apiRequest(`/loyalty/redeem/${rewardId}`, { method: 'POST', body: JSON.stringify({}) });
      alert('Recompensa resgatada com sucesso! A lavagem simples grátis foi creditada.');
      fetchCustomer();
    } catch (err: any) {
      alert(err.message || 'Erro ao resgatar');
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center p-16 text-main-gold">
        <span className="material-symbols-outlined animate-spin text-3xl">sync</span>
      </div>
    );
  }

  if (!customer) {
    return (
      <div className="text-center p-12 space-y-3">
        <p className="text-brand-gray">Cliente não encontrado.</p>
        <button onClick={() => navigate('/clientes')} className="text-xs text-main-gold font-bold">
          ← Voltar para a lista
        </button>
      </div>
    );
  }

  const activeCycle = customer.loyaltyCycles?.[0];
  const pendingRewards = customer.loyaltyRewards?.filter((r) => !r.isRedeemed) || [];

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      {/* Breadcrumb / Back button */}
      <div className="flex items-center justify-between">
        <button
          onClick={() => navigate('/clientes')}
          className="text-xs text-brand-gray hover:text-main-gold flex items-center gap-1 transition"
        >
          <span className="material-symbols-outlined text-sm">arrow_back</span>
          <span>Voltar para Clientes & Veículos</span>
        </button>
      </div>

      {/* Header Profile Card */}
      <div className="bg-graphite-black border border-surface-container-highest p-6 rounded-xl flex flex-col md:flex-row md:items-center justify-between gap-6 shadow-xl">
        <div className="flex items-start gap-4">
          <div className="w-14 h-14 rounded-xl bg-surface-container flex items-center justify-center font-headline font-black text-xl text-main-gold border border-main-gold/40 shrink-0">
            {customer.name.charAt(0).toUpperCase()}
          </div>
          <div>
            <div className="flex items-center gap-3">
              <h1 className="font-headline font-black text-2xl text-brand-white">
                {customer.name}
              </h1>
              <span className="px-2.5 py-0.5 bg-surface-container text-main-gold font-mono text-xs font-bold rounded border border-main-gold/30">
                {customer.code}
              </span>
              {customer.status && customer.status !== 'ATIVO' && (
                <span className="px-2 py-0.5 bg-red-950/60 border border-red-500/40 text-red-400 text-[10px] rounded font-bold uppercase">
                  {customer.status}
                </span>
              )}
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1 mt-1 text-xs text-brand-gray">
              <span>📱 Tel/WhatsApp: <strong className="text-brand-white">{customer.phone}</strong></span>
              {customer.document && <span>📄 CPF/CNPJ: <strong className="text-brand-white">{customer.document}</strong></span>}
              {customer.email && <span>✉️ {customer.email}</span>}
            </div>
            {customer.address && (
              <p className="text-xs text-outline mt-1">📍 {customer.address}</p>
            )}
            {customer.notes && (
              <p className="text-xs text-brand-gray mt-1 italic">📝 {customer.notes}</p>
            )}
          </div>
        </div>

        {/* Action Buttons: Edit, Delete, New OS */}
        <div className="flex flex-wrap items-center gap-2 self-start md:self-auto">
          <button
            onClick={handleOpenEditCustomer}
            className="px-3.5 py-2 bg-surface-container hover:bg-surface-container-highest text-brand-white hover:text-main-gold text-xs font-bold uppercase tracking-wider rounded-lg border border-surface-container-highest transition flex items-center gap-1.5"
            title="Editar Dados do Cliente"
          >
            <span className="material-symbols-outlined text-base">edit</span>
            <span>Editar Cliente</span>
          </button>

          <button
            onClick={() => setShowDeleteCustomerModal(true)}
            className="px-3.5 py-2 bg-red-950/40 hover:bg-red-600 hover:text-white text-red-400 text-xs font-bold uppercase tracking-wider rounded-lg border border-red-500/30 transition flex items-center gap-1.5"
            title="Excluir este Cliente e Registros Vinculados"
          >
            <span className="material-symbols-outlined text-base">delete</span>
            <span>Excluir Cliente</span>
          </button>

          <button
            onClick={() => navigate(`/nova-os?customerId=${customer.id}`)}
            className="px-4 py-2 bg-main-gold hover:bg-bright-gold text-deep-black text-xs font-bold uppercase tracking-wider rounded-lg shadow-gold-glow flex items-center gap-1.5"
          >
            <span className="material-symbols-outlined text-base">add</span>
            <span>Nova O.S.</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column: Loyalty & Vehicles (1 Col) */}
        <div className="space-y-6">
          {/* Fidelity Tracker Card */}
          <div className="bg-graphite-black border border-dark-gold/60 p-5 rounded-xl space-y-4 shadow-lg">
            <div className="flex justify-between items-center border-b border-surface-container-highest pb-3">
              <h3 className="font-headline font-bold text-sm text-brand-white flex items-center gap-2">
                <span className="material-symbols-outlined text-main-gold">loyalty</span>
                <span>Programa de Fidelidade</span>
              </h3>
              <span className="text-[10px] font-bold text-main-gold uppercase bg-amber-950/60 px-2 py-0.5 rounded border border-main-gold/30">
                Regra: 10/60d
              </span>
            </div>

            {activeCycle ? (
              <div className="space-y-3">
                <div className="flex justify-between items-baseline">
                  <span className="text-xs text-brand-gray">Lavagens Acumuladas:</span>
                  <span className="font-headline font-black text-2xl text-bright-gold font-mono">
                    {activeCycle.currentCount} <span className="text-sm text-outline">/ 10</span>
                  </span>
                </div>

                {/* Progress Bar (10 steps) */}
                <div className="grid grid-cols-10 gap-1.5">
                  {Array.from({ length: 10 }).map((_, idx) => {
                    const isFilled = idx < activeCycle.currentCount;
                    return (
                      <div
                        key={idx}
                        className={`h-2.5 rounded-sm transition-all ${
                          isFilled
                            ? 'bg-main-gold shadow-gold-glow'
                            : 'bg-surface-container-highest'
                        }`}
                        title={`Lavagem ${idx + 1}`}
                      />
                    );
                  })}
                </div>

                <div className="flex justify-between text-[10px] text-outline pt-1">
                  <span>Ciclo #{activeCycle.cycleNumber}</span>
                  <span>
                    Expira em:{' '}
                    {new Date(activeCycle.expirationDate).toLocaleDateString('pt-BR')}
                  </span>
                </div>
              </div>
            ) : (
              <p className="text-xs text-outline italic">Nenhum ciclo ativo no momento.</p>
            )}

            {/* Pending Rewards */}
            {pendingRewards.length > 0 && (
              <div className="p-3 bg-main-gold/10 border border-main-gold/40 rounded-lg space-y-2">
                <div className="flex items-center gap-2 text-xs font-bold text-bright-gold">
                  <span className="material-symbols-outlined text-base">card_giftcard</span>
                  <span>1 Lavagem Simples Grátis Disponível!</span>
                </div>
                <button
                  onClick={() => handleRedeemReward(pendingRewards[0].id)}
                  className="w-full py-1.5 bg-main-gold hover:bg-bright-gold text-deep-black text-[11px] font-bold uppercase rounded shadow-sm"
                >
                  Resgatar Recompensa
                </button>
              </div>
            )}
          </div>

          {/* Vehicles List */}
          <div className="bg-graphite-black border border-surface-container-highest p-5 rounded-xl space-y-4 shadow-lg">
            <div className="flex justify-between items-center border-b border-surface-container-highest pb-3">
              <h3 className="font-headline font-bold text-sm text-brand-white flex items-center gap-2">
                <span className="material-symbols-outlined text-main-gold">directions_car</span>
                <span>Veículos Cadastrados</span>
              </h3>
              <button
                onClick={() => setShowVehicleModal(true)}
                className="text-xs text-main-gold hover:text-bright-gold font-semibold flex items-center gap-0.5"
              >
                <span className="material-symbols-outlined text-sm">add</span>
                <span>Adicionar</span>
              </button>
            </div>

            <div className="space-y-3">
              {customer.vehicles && customer.vehicles.length > 0 ? (
                customer.vehicles.map((v) => (
                  <div
                    key={v.id}
                    className="p-3 bg-surface-container rounded-lg border border-surface-container-highest flex flex-col gap-2.5 transition hover:border-main-gold/40"
                  >
                    <div className="flex justify-between items-start">
                      <div>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-mono font-bold text-xs text-main-gold bg-surface-container-lowest px-2 py-0.5 rounded border border-main-gold/30 block w-max">
                            {v.plate}
                          </span>
                          <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-main-gold/15 text-main-gold border border-main-gold/30">
                            {getVehicleTypeShort(v.vehicleType)}
                          </span>
                        </div>
                        <p className="font-semibold text-xs text-brand-white mt-1">
                          {v.brand} {v.model}
                        </p>
                        <p className="text-[10px] text-brand-gray">
                          Cor: {v.color} {v.year ? `• Ano: ${v.year}` : ''}
                        </p>
                        {v.notes && (
                          <p className="text-[10px] text-outline italic mt-0.5">{v.notes}</p>
                        )}
                      </div>
                    </div>

                    {/* Actions for this vehicle: Nova OS, Editar, Excluir */}
                    <div className="flex items-center gap-1.5 pt-2 border-t border-surface-container-highest/60">
                      <button
                        onClick={() =>
                          navigate(`/nova-os?customerId=${customer.id}&vehicleId=${v.id}`)
                        }
                        className="flex-1 py-1 bg-surface-container-high hover:bg-main-gold hover:text-deep-black text-main-gold text-[10px] font-bold uppercase rounded transition border border-main-gold/30 flex items-center justify-center gap-1"
                        title="Abrir Nova Ordem de Serviço para este veículo"
                      >
                        <span className="material-symbols-outlined text-xs">add</span>
                        <span>Nova O.S.</span>
                      </button>

                      <button
                        onClick={() => handleOpenEditVehicle(v)}
                        className="p-1.5 bg-surface-container hover:bg-surface-container-highest text-brand-white hover:text-main-gold rounded transition border border-surface-container-highest"
                        title="Editar Veículo"
                      >
                        <span className="material-symbols-outlined text-sm">edit</span>
                      </button>

                      <button
                        onClick={() => setDeletingVehicle(v)}
                        className="p-1.5 bg-red-950/30 hover:bg-red-600 hover:text-white text-red-400 rounded transition border border-red-500/30"
                        title="Excluir Veículo"
                      >
                        <span className="material-symbols-outlined text-sm">delete</span>
                      </button>
                    </div>
                  </div>
                ))
              ) : (
                <p className="text-xs text-outline italic">Nenhum veículo vinculado.</p>
              )}
            </div>
          </div>
        </div>

        {/* Right Column: Historical Service Orders Table (2 Cols) */}
        <div className="lg:col-span-2 bg-graphite-black border border-surface-container-highest p-5 rounded-xl flex flex-col shadow-lg">
          <div className="flex justify-between items-center mb-4">
            <h3 className="font-headline font-bold text-sm text-brand-white flex items-center gap-2">
              <span className="material-symbols-outlined text-main-gold">history</span>
              <span>Histórico de Ordens de Serviço do Cliente</span>
            </h3>
            <span className="text-xs text-outline">
              {customer.serviceOrders?.length || 0} registro(s)
            </span>
          </div>

          <div className="overflow-x-auto flex-1">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-surface-container-highest text-outline font-semibold uppercase text-[10px]">
                <tr>
                  <th className="pb-2.5">O.S.</th>
                  <th className="pb-2.5">Data</th>
                  <th className="pb-2.5">Veículo</th>
                  <th className="pb-2.5">Serviços Realizados</th>
                  <th className="pb-2.5">Status</th>
                  <th className="pb-2.5 text-right">Total</th>
                  <th className="pb-2.5 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-container-highest/50">
                {customer.serviceOrders && customer.serviceOrders.length > 0 ? (
                  customer.serviceOrders.map((os) => (
                    <tr key={os.id} className="hover:bg-surface-container/50 transition">
                      <td className="py-3 font-mono font-bold text-main-gold">
                        {os.orderNumber}
                      </td>
                      <td className="py-3 text-brand-gray">
                        {new Date(os.entryDate).toLocaleDateString('pt-BR')}
                      </td>
                      <td className="py-3 font-mono text-brand-white">
                        {os.vehicle?.plate}
                      </td>
                      <td className="py-3 text-brand-gray truncate max-w-xs">
                        {os.items?.map((i: any) => i.service?.name).join(', ')}
                      </td>
                      <td className="py-3">
                        <span className="px-2 py-0.5 text-[9px] font-bold uppercase rounded bg-surface-container text-main-gold border border-main-gold/30">
                          {os.status}
                        </span>
                      </td>
                      <td className="py-3 text-right font-bold text-brand-white font-mono">
                        {formatCurrency(os.finalTotal)}
                      </td>
                      <td className="py-3 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => setSelectedEditOrderId(os.id)}
                            className="p-1.5 bg-surface-container hover:bg-main-gold hover:text-deep-black text-main-gold rounded transition border border-main-gold/30 flex items-center justify-center"
                            title="Editar Ordem de Serviço"
                          >
                            <span className="material-symbols-outlined text-[15px]">edit</span>
                          </button>
                          <button
                            onClick={() => setSelectedDeleteOrder({
                              id: os.id,
                              orderNumber: os.orderNumber,
                              customerName: customer.name,
                              plate: os.vehicle?.plate,
                              vehicleModel: `${os.vehicle?.brand || ''} ${os.vehicle?.model || ''}`,
                              finalTotal: os.finalTotal,
                            })}
                            className="p-1.5 bg-red-950/40 hover:bg-red-600 hover:text-white text-red-400 rounded transition border border-red-500/30 flex items-center justify-center"
                            title="Excluir O.S. Definitivamente"
                          >
                            <span className="material-symbols-outlined text-[15px]">delete_forever</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-outline italic">
                      Nenhuma ordem de serviço anterior registrada.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Edit Customer Modal */}
      {showEditCustomerModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm">
          <div className="bg-surface-container border border-main-gold/50 rounded-xl max-w-lg w-full overflow-hidden shadow-2xl animate-fade-in">
            <div className="p-4 border-b border-surface-container-highest flex justify-between items-center bg-surface-container-high">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-main-gold">edit</span>
                <h3 className="font-headline font-bold text-brand-white text-base">
                  Editar Cliente
                </h3>
                <span className="px-2 py-0.5 bg-surface-container-lowest text-main-gold font-mono text-[10px] font-bold rounded border border-main-gold/30">
                  {customer.code}
                </span>
              </div>
              <button
                onClick={() => setShowEditCustomerModal(false)}
                className="text-brand-gray hover:text-brand-white"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            <form onSubmit={handleSaveCustomer} className="p-5 space-y-3.5 text-xs">
              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label className="text-outline font-semibold block mb-1">Nome Completo *</label>
                  <input
                    type="text"
                    required
                    value={custName}
                    onChange={(e) => setCustName(e.target.value)}
                    className="w-full bg-surface-container-lowest border border-surface-container-highest rounded px-3 py-1.5 text-brand-white focus:outline-none focus:border-main-gold"
                  />
                </div>
                <div>
                  <label className="text-outline font-semibold block mb-1">Status</label>
                  <select
                    value={custStatus}
                    onChange={(e) => setCustStatus(e.target.value)}
                    className="w-full bg-surface-container-lowest border border-surface-container-highest rounded px-2.5 py-1.5 text-brand-white focus:outline-none focus:border-main-gold"
                  >
                    <option value="ATIVO">Ativo</option>
                    <option value="INATIVO">Inativo</option>
                    <option value="BLOQUEADO">Bloqueado</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-outline font-semibold block mb-1">Telefone *</label>
                  <input
                    type="text"
                    required
                    value={custPhone}
                    onChange={(e) => setCustPhone(e.target.value)}
                    className="w-full bg-surface-container-lowest border border-surface-container-highest rounded px-3 py-1.5 text-brand-white focus:outline-none focus:border-main-gold"
                  />
                </div>
                <div>
                  <label className="text-outline font-semibold block mb-1">WhatsApp</label>
                  <input
                    type="text"
                    value={custWhatsapp}
                    onChange={(e) => setCustWhatsapp(e.target.value)}
                    className="w-full bg-surface-container-lowest border border-surface-container-highest rounded px-3 py-1.5 text-brand-white focus:outline-none focus:border-main-gold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-outline font-semibold block mb-1">CPF / CNPJ</label>
                  <input
                    type="text"
                    value={custDocument}
                    onChange={(e) => setCustDocument(e.target.value)}
                    className="w-full bg-surface-container-lowest border border-surface-container-highest rounded px-3 py-1.5 text-brand-white focus:outline-none focus:border-main-gold"
                  />
                </div>
                <div>
                  <label className="text-outline font-semibold block mb-1">E-mail</label>
                  <input
                    type="email"
                    value={custEmail}
                    onChange={(e) => setCustEmail(e.target.value)}
                    className="w-full bg-surface-container-lowest border border-surface-container-highest rounded px-3 py-1.5 text-brand-white focus:outline-none focus:border-main-gold"
                  />
                </div>
              </div>

              <div>
                <label className="text-outline font-semibold block mb-1">Endereço</label>
                <input
                  type="text"
                  value={custAddress}
                  onChange={(e) => setCustAddress(e.target.value)}
                  className="w-full bg-surface-container-lowest border border-surface-container-highest rounded px-3 py-1.5 text-brand-white focus:outline-none focus:border-main-gold"
                />
              </div>

              <div>
                <label className="text-outline font-semibold block mb-1">Observações Internas</label>
                <textarea
                  rows={2}
                  value={custNotes}
                  onChange={(e) => setCustNotes(e.target.value)}
                  className="w-full bg-surface-container-lowest border border-surface-container-highest rounded px-3 py-1.5 text-brand-white focus:outline-none focus:border-main-gold resize-none"
                />
              </div>

              <div className="flex items-center gap-2 pt-2">
                <input
                  type="checkbox"
                  id="custPrivacy"
                  checked={custPrivacyConsent}
                  onChange={(e) => setCustPrivacyConsent(e.target.checked)}
                  className="rounded text-main-gold focus:ring-0"
                />
                <label htmlFor="custPrivacy" className="text-[11px] text-brand-gray cursor-pointer">
                  Consentimento LGPD Ativo (autoriza avisos via WhatsApp)
                </label>
              </div>

              <div className="pt-3 border-t border-surface-container-highest flex justify-end gap-2">
                <button
                  type="button"
                  disabled={savingCustomer}
                  onClick={() => setShowEditCustomerModal(false)}
                  className="px-4 py-2 bg-surface-container hover:bg-surface-container-highest text-brand-white rounded text-xs font-semibold"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingCustomer}
                  className="px-5 py-2 bg-main-gold hover:bg-bright-gold text-deep-black font-bold uppercase rounded shadow-gold-glow text-xs flex items-center gap-1.5"
                >
                  {savingCustomer ? (
                    <>
                      <span className="material-symbols-outlined animate-spin text-sm">sync</span>
                      <span>Salvando...</span>
                    </>
                  ) : (
                    <span>Salvar Alterações</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Customer Confirmation Modal */}
      {showDeleteCustomerModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm">
          <div className="bg-surface-container border border-red-500/50 rounded-xl max-w-md w-full overflow-hidden shadow-2xl animate-fade-in">
            <div className="p-4 border-b border-surface-container-highest flex items-center gap-3 bg-red-950/40">
              <span className="material-symbols-outlined text-red-400 text-2xl">warning</span>
              <div>
                <h3 className="font-headline font-bold text-brand-white text-base">
                  Confirmar Exclusão de Cliente
                </h3>
                <p className="text-[11px] text-red-300">Ação permanente e irreversível</p>
              </div>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <p className="text-brand-white leading-relaxed">
                Tem certeza de que deseja excluir o cliente{' '}
                <strong className="text-main-gold font-bold">{customer.name}</strong> ({customer.code})?
              </p>

              <div className="bg-surface-container-lowest p-3 rounded-lg border border-red-500/20 text-brand-gray space-y-1.5">
                <p className="text-red-400 font-semibold flex items-center gap-1">
                  <span className="material-symbols-outlined text-xs">info</span>
                  Itens vinculados que serão permanentemente excluídos:
                </p>
                <ul className="list-disc pl-5 space-y-1 text-[11px]">
                  <li>
                    {customer.vehicles && customer.vehicles.length > 0
                      ? `${customer.vehicles.length} veículo(s) vinculado(s)`
                      : 'Veículos cadastrados'}
                  </li>
                  <li>
                    {customer.serviceOrders && customer.serviceOrders.length > 0
                      ? `${customer.serviceOrders.length} ordem(ns) de serviço e históricos`
                      : 'Ordens de serviço vinculadas'}
                  </li>
                  <li>Ciclos e pontuações do programa de fidelidade</li>
                  <li>Agendamentos e mensagens</li>
                </ul>
              </div>

              <div className="pt-3 border-t border-surface-container-highest flex justify-end gap-2">
                <button
                  type="button"
                  disabled={deletingCustomer}
                  onClick={() => setShowDeleteCustomerModal(false)}
                  className="px-4 py-2 bg-surface-container hover:bg-surface-container-highest text-brand-white rounded font-semibold text-xs"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={deletingCustomer}
                  onClick={handleConfirmDeleteCustomer}
                  className="px-5 py-2 bg-red-600 hover:bg-red-700 text-white font-bold uppercase rounded shadow-lg text-xs flex items-center gap-1.5 transition"
                >
                  {deletingCustomer ? (
                    <>
                      <span className="material-symbols-outlined animate-spin text-sm">sync</span>
                      <span>Excluindo...</span>
                    </>
                  ) : (
                    <>
                      <span className="material-symbols-outlined text-sm">delete_forever</span>
                      <span>Excluir Permanentemente</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Add Vehicle Modal */}
      {showVehicleModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm">
          <div className="bg-surface-container border border-main-gold/50 rounded-xl max-w-md w-full overflow-hidden shadow-2xl animate-fade-in">
            <div className="p-4 border-b border-surface-container-highest flex justify-between items-center bg-surface-container-high">
              <h3 className="font-headline font-bold text-brand-white text-base flex items-center gap-2">
                <span className="material-symbols-outlined text-main-gold">directions_car</span>
                <span>Cadastrar Veículo para {customer.name}</span>
              </h3>
              <button
                onClick={() => setShowVehicleModal(false)}
                className="text-brand-gray hover:text-brand-white"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            <form onSubmit={handleAddVehicle} className="p-5 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-outline font-semibold block mb-1">
                    Tipo de Veículo *
                  </label>
                  <select
                    value={vehType}
                    onChange={(e) => setVehType(e.target.value)}
                    className="w-full bg-surface-container-lowest border border-surface-container-highest rounded px-3 py-1.5 text-brand-white focus:outline-none focus:border-main-gold"
                  >
                    {VEHICLE_TYPE_OPTIONS.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-outline font-semibold block mb-1">
                    Placa (Antiga ou Mercosul) *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="BRA2E19 ou ABC-1234"
                    value={plate}
                    onChange={(e) => setPlate(e.target.value.toUpperCase())}
                    className="w-full bg-surface-container-lowest border border-surface-container-highest rounded px-3 py-1.5 text-brand-white font-mono uppercase focus:outline-none focus:border-main-gold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-outline font-semibold block mb-1">Marca *</label>
                  <input
                    type="text"
                    required
                    placeholder="Ex: BMW, Audi, Toyota"
                    value={brand}
                    onChange={(e) => setBrand(e.target.value)}
                    className="w-full bg-surface-container-lowest border border-surface-container-highest rounded px-3 py-1.5 text-brand-white focus:outline-none focus:border-main-gold"
                  />
                </div>
                <div>
                  <label className="text-outline font-semibold block mb-1">Modelo *</label>
                  <input
                    type="text"
                    required
                    placeholder="Ex: 320i M Sport, Corolla"
                    value={model}
                    onChange={(e) => setModel(e.target.value)}
                    className="w-full bg-surface-container-lowest border border-surface-container-highest rounded px-3 py-1.5 text-brand-white focus:outline-none focus:border-main-gold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-outline font-semibold block mb-1">Cor Predominante *</label>
                  <input
                    type="text"
                    required
                    placeholder="Ex: Preto Safira, Prata"
                    value={color}
                    onChange={(e) => setColor(e.target.value)}
                    className="w-full bg-surface-container-lowest border border-surface-container-highest rounded px-3 py-1.5 text-brand-white focus:outline-none focus:border-main-gold"
                  />
                </div>
                <div>
                  <label className="text-outline font-semibold block mb-1">Ano</label>
                  <input
                    type="number"
                    value={year}
                    onChange={(e) => setYear(parseInt(e.target.value) || 2024)}
                    className="w-full bg-surface-container-lowest border border-surface-container-highest rounded px-3 py-1.5 text-brand-white focus:outline-none focus:border-main-gold"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-surface-container-highest flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowVehicleModal(false)}
                  className="px-4 py-2 bg-surface-container hover:bg-surface-container-highest text-brand-white rounded font-semibold text-xs"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-main-gold hover:bg-bright-gold text-deep-black font-bold uppercase rounded shadow-gold-glow text-xs"
                >
                  Salvar Veículo
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Vehicle Modal */}
      {editingVehicle && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm">
          <div className="bg-surface-container border border-main-gold/50 rounded-xl max-w-md w-full overflow-hidden shadow-2xl animate-fade-in">
            <div className="p-4 border-b border-surface-container-highest flex justify-between items-center bg-surface-container-high">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-main-gold">edit</span>
                <h3 className="font-headline font-bold text-brand-white text-base">
                  Editar Veículo
                </h3>
                <span className="px-2 py-0.5 bg-surface-container-lowest text-main-gold font-mono text-[10px] font-bold rounded border border-main-gold/30">
                  {editingVehicle.plate}
                </span>
              </div>
              <button
                onClick={() => setEditingVehicle(null)}
                className="text-brand-gray hover:text-brand-white"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            <form onSubmit={handleSaveVehicle} className="p-5 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-outline font-semibold block mb-1">
                    Tipo de Veículo *
                  </label>
                  <select
                    value={editVehType}
                    onChange={(e) => setEditVehType(e.target.value)}
                    className="w-full bg-surface-container-lowest border border-surface-container-highest rounded px-3 py-1.5 text-brand-white focus:outline-none focus:border-main-gold"
                  >
                    {VEHICLE_TYPE_OPTIONS.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-outline font-semibold block mb-1">
                    Placa (Antiga ou Mercosul) *
                  </label>
                  <input
                    type="text"
                    required
                    value={editVehPlate}
                    onChange={(e) => setEditVehPlate(e.target.value.toUpperCase())}
                    className="w-full bg-surface-container-lowest border border-surface-container-highest rounded px-3 py-1.5 text-brand-white font-mono uppercase focus:outline-none focus:border-main-gold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-outline font-semibold block mb-1">Marca *</label>
                  <input
                    type="text"
                    required
                    value={editVehBrand}
                    onChange={(e) => setEditVehBrand(e.target.value)}
                    className="w-full bg-surface-container-lowest border border-surface-container-highest rounded px-3 py-1.5 text-brand-white focus:outline-none focus:border-main-gold"
                  />
                </div>
                <div>
                  <label className="text-outline font-semibold block mb-1">Modelo *</label>
                  <input
                    type="text"
                    required
                    value={editVehModel}
                    onChange={(e) => setEditVehModel(e.target.value)}
                    className="w-full bg-surface-container-lowest border border-surface-container-highest rounded px-3 py-1.5 text-brand-white focus:outline-none focus:border-main-gold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-outline font-semibold block mb-1">Cor *</label>
                  <input
                    type="text"
                    required
                    value={editVehColor}
                    onChange={(e) => setEditVehColor(e.target.value)}
                    className="w-full bg-surface-container-lowest border border-surface-container-highest rounded px-3 py-1.5 text-brand-white focus:outline-none focus:border-main-gold"
                  />
                </div>
                <div>
                  <label className="text-outline font-semibold block mb-1">Ano</label>
                  <input
                    type="number"
                    value={editVehYear}
                    onChange={(e) => setEditVehYear(parseInt(e.target.value) || 2024)}
                    className="w-full bg-surface-container-lowest border border-surface-container-highest rounded px-3 py-1.5 text-brand-white focus:outline-none focus:border-main-gold"
                  />
                </div>
              </div>

              <div>
                <label className="text-outline font-semibold block mb-1">Observações do Veículo</label>
                <textarea
                  rows={2}
                  value={editVehNotes}
                  onChange={(e) => setEditVehNotes(e.target.value)}
                  placeholder="Detalhes, avarias prévias, blindagem, etc."
                  className="w-full bg-surface-container-lowest border border-surface-container-highest rounded px-3 py-1.5 text-brand-white focus:outline-none focus:border-main-gold resize-none"
                />
              </div>

              <div className="pt-3 border-t border-surface-container-highest flex justify-end gap-2">
                <button
                  type="button"
                  disabled={savingVehicle}
                  onClick={() => setEditingVehicle(null)}
                  className="px-4 py-2 bg-surface-container hover:bg-surface-container-highest text-brand-white rounded font-semibold text-xs"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingVehicle}
                  className="px-5 py-2 bg-main-gold hover:bg-bright-gold text-deep-black font-bold uppercase rounded shadow-gold-glow text-xs flex items-center gap-1.5"
                >
                  {savingVehicle ? (
                    <>
                      <span className="material-symbols-outlined animate-spin text-sm">sync</span>
                      <span>Salvando...</span>
                    </>
                  ) : (
                    <span>Salvar Alterações</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Vehicle Confirmation Modal */}
      {deletingVehicle && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm">
          <div className="bg-surface-container border border-red-500/50 rounded-xl max-w-md w-full overflow-hidden shadow-2xl animate-fade-in">
            <div className="p-4 border-b border-surface-container-highest flex items-center gap-3 bg-red-950/40">
              <span className="material-symbols-outlined text-red-400 text-2xl">warning</span>
              <div>
                <h3 className="font-headline font-bold text-brand-white text-base">
                  Confirmar Exclusão de Veículo
                </h3>
                <p className="text-[11px] text-red-300">Remover vínculo e cadastro</p>
              </div>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <p className="text-brand-white leading-relaxed">
                Tem certeza de que deseja remover o veículo{' '}
                <strong className="text-main-gold font-bold">
                  {deletingVehicle.brand} {deletingVehicle.model} ({deletingVehicle.plate})
                </strong>{' '}
                do cliente {customer.name}?
              </p>

              <div className="pt-3 border-t border-surface-container-highest flex justify-end gap-2">
                <button
                  type="button"
                  disabled={isDeletingVehicle}
                  onClick={() => setDeletingVehicle(null)}
                  className="px-4 py-2 bg-surface-container hover:bg-surface-container-highest text-brand-white rounded font-semibold text-xs"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={isDeletingVehicle}
                  onClick={handleConfirmDeleteVehicle}
                  className="px-5 py-2 bg-red-600 hover:bg-red-700 text-white font-bold uppercase rounded shadow-lg text-xs flex items-center gap-1.5 transition"
                >
                  {isDeletingVehicle ? (
                    <>
                      <span className="material-symbols-outlined animate-spin text-sm">sync</span>
                      <span>Removendo...</span>
                    </>
                  ) : (
                    <>
                      <span className="material-symbols-outlined text-sm">delete_forever</span>
                      <span>Excluir Veículo</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* Modal de Exclusão Definitiva de O.S. */}
      <OrderDeleteModal
        isOpen={!!selectedDeleteOrder}
        order={selectedDeleteOrder}
        onClose={() => setSelectedDeleteOrder(null)}
        onDeleted={fetchCustomer}
      />

      {/* Modal de Edição Completa de O.S. */}
      <OrderEditModal
        isOpen={!!selectedEditOrderId}
        orderId={selectedEditOrderId}
        onClose={() => setSelectedEditOrderId(null)}
        onUpdated={fetchCustomer}
      />
    </div>
  );
};
