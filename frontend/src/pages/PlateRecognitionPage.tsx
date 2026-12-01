import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiRequest } from '../services/api';

export const PlateRecognitionPage: React.FC = () => {
  const navigate = useNavigate();
  const [plateInput, setPlateInput] = useState<string>('BRA2E19');
  const [result, setResult] = useState<any>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [recentEvents, setRecentEvents] = useState<any[]>([]);

  const handleLookup = async (plateToSearch?: string) => {
    const plate = (plateToSearch || plateInput).trim().toUpperCase();
    if (!plate) return;

    setLoading(true);
    try {
      const data = await apiRequest(`/plates/lookup/${plate}`);
      setResult(data);
      setPlateInput(plate);
      // Also fetch recent events
      const evs = await apiRequest<any[]>('/plates/events');
      setRecentEvents(evs);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    handleLookup('BRA2E19');
  }, []);

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-headline font-black text-2xl md:text-3xl text-brand-white">
            Chegada de Veículo & ANPR
          </h1>
          <p className="text-xs md:text-sm text-brand-gray mt-0.5">
            Reconhecimento automático de placas por câmera e identificação instantânea de histórico.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left: Camera Feed Simulator (2 cols) */}
        <div className="lg:col-span-2 space-y-4">
          <div className="bg-graphite-black border border-surface-container-highest rounded-xl p-5 shadow-lg space-y-4">
            <div className="flex justify-between items-center border-b border-surface-container-highest pb-3">
              <h2 className="font-headline font-bold text-sm text-brand-white flex items-center gap-2">
                <span className="material-symbols-outlined text-main-gold">videocam</span>
                <span>Câmera Entrada Portaria 01 (Ao Vivo)</span>
              </h2>
              <span className="flex items-center gap-1.5 text-xs text-color-success font-semibold">
                <span className="w-2 h-2 rounded-full bg-color-success animate-ping"></span>
                ONLINE • 1080p 60fps
              </span>
            </div>

            {/* Video Canvas Container */}
            <div className="relative aspect-video bg-black rounded-lg overflow-hidden border border-dark-gold/40 flex items-center justify-center">
              <div className="absolute inset-0 bg-[radial-gradient(#d99a00_1px,transparent_1px)] [background-size:20px_20px] opacity-20"></div>

              {/* HUD / Scanning Target */}
              <div className="absolute inset-10 border-2 border-dashed border-main-gold/70 rounded-xl p-3 flex flex-col justify-between pointer-events-none">
                <div className="flex justify-between items-center text-[10px] font-mono text-main-gold">
                  <span>ANPR ENGINE v4.2 • OCR ATIVO</span>
                  <span>CONF: 99.4%</span>
                </div>
                <div className="text-center">
                  <span className="text-sm font-mono font-black bg-black/80 px-4 py-1.5 rounded border border-main-gold/50 text-bright-gold shadow-gold-glow">
                    {plateInput || 'AGUARDANDO VEÍCULO...'}
                  </span>
                </div>
              </div>
            </div>

            {/* Manual Plate Search & Quick buttons */}
            <div className="space-y-3 pt-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-outline block">
                Simular Detecção de Placa na Câmera:
              </span>
              <div className="flex flex-wrap gap-2">
                {['BRA2E19', 'RKS4D22', 'AGR-9009', 'PJF-8890', 'MEC3A88'].map((p) => (
                  <button
                    key={p}
                    onClick={() => handleLookup(p)}
                    className={`px-3 py-1.5 font-mono text-xs font-bold rounded transition border ${
                      plateInput === p
                        ? 'bg-main-gold text-deep-black border-main-gold shadow-gold-glow'
                        : 'bg-surface-container hover:bg-surface-container-high border-dark-gold/40 text-main-gold'
                    }`}
                  >
                    {p}
                  </button>
                ))}
              </div>

              <div className="flex gap-2 pt-2">
                <input
                  type="text"
                  placeholder="Digitar placa Mercosul ou antiga..."
                  value={plateInput}
                  onChange={(e) => setPlateInput(e.target.value.toUpperCase())}
                  onKeyDown={(e) => e.key === 'Enter' && handleLookup()}
                  className="flex-1 bg-surface-container-lowest border border-surface-container-highest rounded px-3.5 py-2 text-xs text-brand-white font-mono uppercase"
                />
                <button
                  onClick={() => handleLookup()}
                  disabled={loading}
                  className="px-5 py-2 bg-main-gold hover:bg-bright-gold text-deep-black font-bold text-xs uppercase tracking-wider rounded transition shadow-gold-glow"
                >
                  {loading ? 'Buscando...' : 'Reconhecer'}
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Right: Instant Vehicle & Customer Intelligence Card (1 col) */}
        <div className="space-y-4">
          <div className="bg-graphite-black border border-dark-gold/60 rounded-xl p-5 shadow-xl space-y-4">
            <h2 className="font-headline font-bold text-sm text-brand-white flex items-center gap-2 border-b border-surface-container-highest pb-3">
              <span className="material-symbols-outlined text-main-gold">electric_bolt</span>
              <span>Inteligência de Entrada</span>
            </h2>

            {result && result.found ? (
              <div className="space-y-4">
                {/* Vehicle Header */}
                <div className="bg-surface-container p-3.5 rounded-lg border border-surface-container-highest">
                  <div className="flex justify-between items-start">
                    <div>
                      <span className="font-mono font-black text-sm text-main-gold bg-surface-container-lowest px-2.5 py-0.5 rounded border border-main-gold/40 block w-max">
                        {result.plate}
                      </span>
                      <h3 className="font-bold text-sm text-brand-white mt-1.5">
                        {result.vehicle.brand} {result.vehicle.model}
                      </h3>
                      <p className="text-xs text-brand-gray">
                        Cor: {result.vehicle.color} • Ano: {result.vehicle.year || '2024'}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Customer Info */}
                <div className="bg-surface-container p-3.5 rounded-lg border border-surface-container-highest text-xs space-y-1.5">
                  <p className="text-outline uppercase text-[10px] font-bold">Cliente Proprietário</p>
                  <p className="font-bold text-brand-white text-sm">{result.customer.name}</p>
                  <p className="text-brand-gray">📱 {result.customer.phone}</p>
                </div>

                {/* Loyalty Status */}
                <div className="bg-amber-950/30 p-3.5 rounded-lg border border-main-gold/40 text-xs space-y-2">
                  <div className="flex justify-between items-center">
                    <span className="font-bold text-main-gold flex items-center gap-1">
                      <span className="material-symbols-outlined text-sm">loyalty</span>
                      <span>Ciclo de Fidelidade</span>
                    </span>
                    <span className="font-mono font-black text-bright-gold text-sm">
                      {result.customer.loyaltyCycle
                        ? `${result.customer.loyaltyCycle.currentCount}/10`
                        : '1/10'}
                    </span>
                  </div>

                  {result.customer.availableRewards?.length > 0 && (
                    <div className="p-2 bg-bright-gold text-deep-black font-bold text-[11px] rounded text-center">
                      🎁 Cliente possui 1 Lavagem Grátis pronta!
                    </div>
                  )}
                </div>

                {/* Action Button */}
                <button
                  onClick={() =>
                    navigate(
                      `/nova-os?customerId=${result.customer.id}&vehicleId=${result.vehicle.id}`
                    )
                  }
                  className="w-full py-3 bg-main-gold hover:bg-bright-gold text-deep-black font-headline font-black text-xs uppercase tracking-wider rounded-lg shadow-gold-glow-lg transition flex items-center justify-center gap-1.5"
                >
                  <span className="material-symbols-outlined text-base font-bold">add</span>
                  <span>Abrir Ordem de Serviço Imediata</span>
                </button>
              </div>
            ) : (
              <div className="text-center py-8 space-y-3">
                <span className="material-symbols-outlined text-color-warning text-3xl">
                  warning
                </span>
                <p className="text-xs text-brand-white font-semibold">
                  Veículo não cadastrado no banco.
                </p>
                <button
                  onClick={() => navigate(`/nova-os?plate=${plateInput}`)}
                  className="px-4 py-2 bg-main-gold text-deep-black font-bold text-xs uppercase rounded"
                >
                  Cadastrar e Abrir O.S.
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
