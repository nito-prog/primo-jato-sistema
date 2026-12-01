import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiRequest } from '../services/api';

interface PlateScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const PlateScannerModal: React.FC<PlateScannerModalProps> = ({ isOpen, onClose }) => {
  const navigate = useNavigate();
  const [plateInput, setPlateInput] = useState<string>('');
  const [scanning, setScanning] = useState<boolean>(false);
  const [result, setResult] = useState<any>(null);
  const [searched, setSearched] = useState<boolean>(false);

  if (!isOpen) return null;

  const handleLookup = async (plateToSearch?: string) => {
    const plate = (plateToSearch || plateInput).trim().toUpperCase();
    if (!plate) return;

    setScanning(true);
    setSearched(true);
    try {
      const data = await apiRequest(`/plates/lookup/${plate}`);
      setResult(data);
      setPlateInput(plate);
    } catch (err) {
      console.error(err);
    } finally {
      setScanning(false);
    }
  };

  const handleStartOrder = () => {
    onClose();
    if (result && result.found) {
      navigate(`/nova-os?customerId=${result.customer.id}&vehicleId=${result.vehicle.id}`);
    } else {
      navigate(`/nova-os?plate=${plateInput}`);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm">
      <div className="bg-surface-container border border-main-gold/50 rounded-xl max-w-xl w-full flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-surface-container-highest flex items-center justify-between bg-surface-container-high">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-main-gold">camera_alt</span>
            <h3 className="font-headline font-bold text-brand-white text-base">
              Reconhecimento de Placas (ANPR / OCR)
            </h3>
          </div>
          <button onClick={onClose} className="text-brand-gray hover:text-brand-white p-1 rounded">
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5">
          {/* Camera Viewport Simulation */}
          <div className="relative aspect-video rounded-lg overflow-hidden bg-black border border-surface-container-highest flex items-center justify-center">
            <div className="absolute inset-0 bg-[radial-gradient(#d99a00_1px,transparent_1px)] [background-size:16px_16px] opacity-20"></div>
            
            {/* Target Reticle */}
            <div className="absolute inset-8 border-2 border-dashed border-main-gold/60 rounded-lg pointer-events-none flex flex-col justify-between p-2">
              <div className="flex justify-between">
                <span className="text-[10px] font-mono text-main-gold">CAM-01 • BOX 1 ENTRADA</span>
                <span className="text-[10px] font-mono text-color-success flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-color-success animate-ping"></span>
                  AO VIVO
                </span>
              </div>
              <div className="text-center">
                <span className="text-xs font-mono text-brand-white/80 bg-black/70 px-3 py-1 rounded border border-main-gold/30">
                  {plateInput || 'APONTE A CÂMERA PARA A PLACA'}
                </span>
              </div>
            </div>

            {scanning && (
              <div className="absolute inset-0 bg-black/60 flex flex-col items-center justify-center gap-2">
                <span className="material-symbols-outlined animate-spin text-main-gold text-3xl">sync</span>
                <span className="text-xs font-semibold text-main-gold">Processando OCR e buscando no banco...</span>
              </div>
            )}
          </div>

          {/* Quick Preset Buttons */}
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-outline block mb-2">
              Placas Detectadas na Portaria (Simulação):
            </span>
            <div className="flex flex-wrap gap-2">
              {['BRA2E19', 'RKS4D22', 'AGR-9009', 'PJF-8890', 'MEC3A88'].map((p) => (
                <button
                  key={p}
                  onClick={() => handleLookup(p)}
                  className="px-3 py-1.5 bg-surface-container-high hover:bg-surface-container-highest border border-dark-gold/50 text-main-gold hover:text-bright-gold font-mono text-xs font-bold rounded transition"
                >
                  {p}
                </button>
              ))}
            </div>
          </div>

          {/* Manual Input */}
          <div className="flex gap-2">
            <input
              type="text"
              placeholder="Digite a placa (ex: BRA2E19 ou ABC-1234)"
              value={plateInput}
              onChange={(e) => setPlateInput(e.target.value.toUpperCase())}
              onKeyDown={(e) => e.key === 'Enter' && handleLookup()}
              className="flex-1 bg-surface-container-lowest border border-surface-container-highest rounded-lg px-4 py-2 text-brand-white font-mono text-sm uppercase placeholder:text-outline focus:outline-none focus:border-main-gold"
            />
            <button
              onClick={() => handleLookup()}
              disabled={scanning || !plateInput}
              className="px-4 py-2 bg-main-gold hover:bg-bright-gold disabled:opacity-50 text-deep-black font-bold text-xs uppercase tracking-wider rounded-lg transition"
            >
              Buscar
            </button>
          </div>

          {/* Search Result Display */}
          {searched && result && (
            <div className="mt-4 p-4 rounded-lg bg-surface-container-high border border-surface-container-highest space-y-3">
              {result.found ? (
                <>
                  <div className="flex items-start justify-between border-b border-surface-container-highest pb-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-brand-white">
                          {result.vehicle.brand} {result.vehicle.model}
                        </span>
                        <span className="px-2 py-0.5 bg-main-gold/20 text-main-gold text-xs font-mono font-bold rounded border border-main-gold/40">
                          {result.plate}
                        </span>
                      </div>
                      <p className="text-xs text-brand-gray mt-0.5">
                        Cliente: <span className="text-brand-white font-semibold">{result.customer.name}</span> • Tel: {result.customer.phone}
                      </p>
                    </div>
                    <span className="px-2.5 py-1 bg-color-success/20 text-color-success border border-color-success/40 text-[10px] font-bold uppercase rounded-full">
                      Cadastrado
                    </span>
                  </div>

                  {/* Loyalty Status */}
                  <div className="flex items-center justify-between text-xs bg-surface-container p-2.5 rounded border border-surface-container-highest">
                    <div className="flex items-center gap-2">
                      <span className="material-symbols-outlined text-main-gold text-base">loyalty</span>
                      <span>Ciclo de Fidelidade:</span>
                      <strong className="text-main-gold">
                        {result.customer.loyaltyCycle ? `${result.customer.loyaltyCycle.currentCount}/10` : '0/10'}
                      </strong>
                    </div>
                    {result.customer.availableRewards?.length > 0 && (
                      <span className="px-2 py-0.5 bg-bright-gold text-deep-black font-bold text-[10px] rounded">
                        🎁 1 Lavagem Grátis Disponível!
                      </span>
                    )}
                  </div>
                </>
              ) : (
                <div className="text-center py-2">
                  <span className="material-symbols-outlined text-color-warning text-2xl">warning</span>
                  <p className="text-xs font-semibold text-brand-white mt-1">Placa não cadastrada no sistema.</p>
                  <p className="text-[11px] text-brand-gray">Você pode iniciar uma nova ordem e cadastrar o cliente na hora.</p>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-4 border-t border-surface-container-highest flex items-center justify-between bg-surface-container-high">
          <button
            onClick={onClose}
            className="px-4 py-2 bg-surface-container hover:bg-surface-container-highest text-brand-white text-xs font-semibold rounded"
          >
            Cancelar
          </button>
          <button
            onClick={handleStartOrder}
            disabled={!searched}
            className="flex items-center gap-1.5 px-5 py-2 bg-main-gold hover:bg-bright-gold disabled:opacity-50 text-deep-black text-xs font-bold uppercase tracking-wider rounded shadow-gold-glow transition"
          >
            <span className="material-symbols-outlined text-sm font-bold">arrow_forward</span>
            <span>{result?.found ? 'Iniciar O.S. para este Veículo' : 'Cadastrar e Iniciar O.S.'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
