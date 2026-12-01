import React, { useEffect, useState } from 'react';
import { apiRequest } from '../services/api';
import { Appointment, Customer, Service } from '../types';
import { formatCurrency } from '../utils/currency';

export const AppointmentsPage: React.FC = () => {
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [showModal, setShowModal] = useState<boolean>(false);

  // New appointment form
  const [customerId, setCustomerId] = useState('');
  const [vehicleId, setVehicleId] = useState('');
  const [serviceId, setServiceId] = useState('');
  const [scheduledAt, setScheduledAt] = useState('');
  const [boxNumber, setBoxNumber] = useState<number>(1);
  const [notes, setNotes] = useState('');

  const fetchAppointments = async () => {
    try {
      setLoading(true);
      const [aData, cData, sData] = await Promise.all([
        apiRequest<Appointment[]>('/appointments'),
        apiRequest<{ data: Customer[] }>('/customers?limit=200'),
        apiRequest<Service[]>('/services'),
      ]);
      setAppointments(aData);
      setCustomers(cData.data);
      setServices(sData);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAppointments();
  }, []);

  const selectedCustomer = customers.find((c) => c.id === customerId);
  const customerVehicles = selectedCustomer?.vehicles || [];

  const handleCreateAppointment = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/appointments', {
        method: 'POST',
        body: JSON.stringify({
          customerId,
          vehicleId,
          serviceId,
          scheduledAt,
          boxNumber: Number(boxNumber),
          notes,
        }),
      });
      setShowModal(false);
      fetchAppointments();
    } catch (err: any) {
      alert(err.message || 'Erro ao agendar horário');
    }
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-headline font-black text-2xl md:text-3xl text-brand-white">
            Agenda & Agendamentos
          </h1>
          <p className="text-xs md:text-sm text-brand-gray mt-0.5">
            Controle de reservas de boxes e horários para detalhamento e vitrificação.
          </p>
        </div>

        <button
          onClick={() => setShowModal(true)}
          className="px-4 py-2 bg-main-gold hover:bg-bright-gold text-deep-black text-xs font-bold uppercase tracking-wider rounded-lg shadow-gold-glow transition flex items-center gap-1.5 self-start sm:self-auto"
        >
          <span className="material-symbols-outlined text-base">calendar_add_on</span>
          <span>Novo Agendamento</span>
        </button>
      </div>

      {/* Appointments List / Grid */}
      <div className="bg-graphite-black border border-surface-container-highest rounded-xl p-5 shadow-lg">
        <h2 className="font-headline font-bold text-sm text-brand-white flex items-center gap-2 mb-4">
          <span className="material-symbols-outlined text-main-gold">event_available</span>
          <span>Próximos Agendamentos Confirmados</span>
        </h2>

        {loading ? (
          <div className="flex justify-center p-12 text-main-gold">
            <span className="material-symbols-outlined animate-spin text-3xl">sync</span>
          </div>
        ) : appointments.length === 0 ? (
          <p className="text-xs text-outline italic text-center py-8">
            Nenhum agendamento futuro encontrado.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {appointments.map((app) => (
              <div
                key={app.id}
                className="bg-surface-container-low border border-surface-container-highest p-4 rounded-xl space-y-3 hover:border-main-gold/50 transition"
              >
                <div className="flex justify-between items-start">
                  <div>
                    <span className="font-mono font-bold text-xs text-main-gold bg-surface-container px-2 py-0.5 rounded border border-main-gold/30">
                      {app.vehicle?.plate || 'SEM PLACA'}
                    </span>
                    <p className="font-semibold text-xs text-brand-white mt-1">
                      {app.vehicle?.brand} {app.vehicle?.model}
                    </p>
                  </div>
                  <span className="px-2 py-0.5 bg-emerald-950/60 text-color-success text-[10px] font-bold uppercase rounded border border-emerald-800/40">
                    {app.status}
                  </span>
                </div>

                <div className="space-y-1 text-xs">
                  <p className="text-brand-white">👤 {app.customer?.name}</p>
                  <p className="text-main-gold font-medium">🔧 {app.service?.name}</p>
                  <p className="text-outline text-[11px]">
                    📍 Box {app.boxNumber || 1} • ⏱ {app.estimatedDuration} min
                  </p>
                </div>

                <div className="pt-2 border-t border-surface-container-highest flex justify-between items-center text-xs text-brand-gray">
                  <span>
                    📅 {new Date(app.scheduledAt).toLocaleDateString('pt-BR')} às{' '}
                    {new Date(app.scheduledAt).toLocaleTimeString('pt-BR', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* New Appointment Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm">
          <div className="bg-surface-container border border-main-gold/50 rounded-xl max-w-md w-full overflow-hidden shadow-2xl">
            <div className="p-4 border-b border-surface-container-highest flex justify-between items-center bg-surface-container-high">
              <h3 className="font-headline font-bold text-brand-white text-base">
                Agendar Horário
              </h3>
              <button onClick={() => setShowModal(false)} className="text-brand-gray hover:text-brand-white">
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            <form onSubmit={handleCreateAppointment} className="p-5 space-y-3.5 text-xs">
              <div>
                <label className="text-outline font-semibold block mb-1">Cliente *</label>
                <select
                  required
                  value={customerId}
                  onChange={(e) => {
                    setCustomerId(e.target.value);
                    setVehicleId('');
                  }}
                  className="w-full bg-surface-container-lowest border border-surface-container-highest rounded px-3 py-1.5 text-brand-white"
                >
                  <option value="">-- Escolha o Cliente --</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.phone})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-outline font-semibold block mb-1">Veículo *</label>
                <select
                  required
                  value={vehicleId}
                  onChange={(e) => setVehicleId(e.target.value)}
                  disabled={!customerId}
                  className="w-full bg-surface-container-lowest border border-surface-container-highest rounded px-3 py-1.5 text-brand-white disabled:opacity-50"
                >
                  <option value="">-- Escolha o Veículo --</option>
                  {customerVehicles.map((v) => (
                    <option key={v.id} value={v.id}>
                      [{v.plate}] {v.brand} {v.model}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-outline font-semibold block mb-1">Serviço *</label>
                <select
                  required
                  value={serviceId}
                  onChange={(e) => setServiceId(e.target.value)}
                  className="w-full bg-surface-container-lowest border border-surface-container-highest rounded px-3 py-1.5 text-brand-white"
                >
                  <option value="">-- Escolha o Serviço --</option>
                  {services.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} - {formatCurrency(s.defaultPrice)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-outline font-semibold block mb-1">Data e Hora *</label>
                  <input
                    type="datetime-local"
                    required
                    value={scheduledAt}
                    onChange={(e) => setScheduledAt(e.target.value)}
                    className="w-full bg-surface-container-lowest border border-surface-container-highest rounded px-3 py-1.5 text-brand-white"
                  />
                </div>
                <div>
                  <label className="text-outline font-semibold block mb-1">Box Reservado</label>
                  <select
                    value={boxNumber}
                    onChange={(e) => setBoxNumber(parseInt(e.target.value))}
                    className="w-full bg-surface-container-lowest border border-surface-container-highest rounded px-3 py-1.5 text-brand-white"
                  >
                    {[1, 2, 3, 4, 5, 6].map((b) => (
                      <option key={b} value={b}>
                        Box {b}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="text-outline font-semibold block mb-1">Observações</label>
                <textarea
                  rows={2}
                  placeholder="Informações adicionais..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full bg-surface-container-lowest border border-surface-container-highest rounded p-2 text-xs text-brand-white"
                />
              </div>

              <div className="pt-3 border-t border-surface-container-highest flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 bg-surface-container hover:bg-surface-container-highest text-brand-white rounded"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-main-gold hover:bg-bright-gold text-deep-black font-bold uppercase rounded shadow-gold-glow"
                >
                  Confirmar Agendamento
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
