import React, { useEffect, useState } from 'react';
import { apiRequest } from '../services/api';

export const LoyaltyPage: React.FC = () => {
  const [overview, setOverview] = useState<any>(null);
  const [loading, setLoading] = useState<boolean>(true);

  const fetchOverview = async () => {
    try {
      setLoading(true);
      const data = await apiRequest('/loyalty/overview');
      setOverview(data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOverview();
  }, []);

  const handleRedeem = async (rewardId: string) => {
    try {
      await apiRequest(`/loyalty/redeem/${rewardId}`, { method: 'POST', body: JSON.stringify({}) });
      alert('Recompensa resgatada com sucesso!');
      fetchOverview();
    } catch (err: any) {
      alert(err.message || 'Erro ao resgatar');
    }
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-headline font-black text-2xl md:text-3xl text-brand-white">
            Programa de Fidelidade Primo Jato
          </h1>
          <p className="text-xs md:text-sm text-brand-gray mt-0.5">
            Gestão da regra de recorrência: 10 lavagens elegíveis em 60 dias = 1 lavagem simples grátis.
          </p>
        </div>

        {/* Rule badge */}
        <div className="px-3.5 py-1.5 bg-surface-container border border-main-gold/40 rounded-lg flex items-center gap-2 self-start sm:self-auto">
          <span className="material-symbols-outlined text-main-gold text-base">card_membership</span>
          <span className="text-xs font-bold text-brand-white">Regra 10/60d Ativa</span>
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center p-16 text-main-gold">
          <span className="material-symbols-outlined animate-spin text-3xl">sync</span>
        </div>
      ) : overview ? (
        <div className="space-y-6">
          {/* Rewards Ready for Redemption Alert Banner */}
          {overview.pendingRewards?.length > 0 && (
            <div className="p-4 bg-gradient-to-r from-amber-950/60 to-surface-container border border-main-gold rounded-xl shadow-gold-glow flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-bright-gold text-deep-black flex items-center justify-center font-bold shrink-0">
                  <span className="material-symbols-outlined text-xl">card_giftcard</span>
                </div>
                <div>
                  <h3 className="font-bold text-sm text-brand-white">
                    {overview.pendingRewards.length} Recompensa(s) Aguardando Resgate
                  </h3>
                  <p className="text-xs text-brand-gray">
                    Clientes que completaram o ciclo de 10 lavagens elegíveis.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {overview.pendingRewards.map((reward: any) => (
                  <button
                    key={reward.id}
                    onClick={() => handleRedeem(reward.id)}
                    className="px-3 py-1.5 bg-main-gold hover:bg-bright-gold text-deep-black text-xs font-bold uppercase rounded shadow transition"
                  >
                    Resgatar p/ {reward.customer?.name}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Active Cycles Grid / Table */}
          <div className="bg-graphite-black border border-surface-container-highest rounded-xl p-5 shadow-lg space-y-4">
            <div className="flex justify-between items-center border-b border-surface-container-highest pb-3">
              <h2 className="font-headline font-bold text-sm text-brand-white flex items-center gap-2">
                <span className="material-symbols-outlined text-main-gold">timelapse</span>
                <span>Ciclos Ativos em Andamento</span>
              </h2>
              <span className="text-xs text-outline">{overview.activeCycles?.length || 0} cliente(s) pontuando</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {overview.activeCycles?.map((cycle: any) => (
                <div
                  key={cycle.id}
                  className="bg-surface-container p-4 rounded-xl border border-surface-container-highest space-y-3 hover:border-main-gold/40 transition"
                >
                  <div className="flex justify-between items-start">
                    <div>
                      <h3 className="font-bold text-xs text-brand-white">
                        {cycle.customer?.name}
                      </h3>
                      <p className="text-[10px] text-brand-gray font-mono">
                        {cycle.vehicle ? `[${cycle.vehicle.plate}] ${cycle.vehicle.model}` : 'Ciclo Geral'}
                      </p>
                    </div>
                    <span className="font-mono font-black text-sm text-bright-gold bg-surface-container-lowest px-2 py-0.5 rounded border border-main-gold/30">
                      {cycle.currentCount} / 10
                    </span>
                  </div>

                  {/* 10-dots progress */}
                  <div className="grid grid-cols-10 gap-1">
                    {Array.from({ length: 10 }).map((_, idx) => (
                      <div
                        key={idx}
                        className={`h-2 rounded-sm ${
                          idx < cycle.currentCount
                            ? 'bg-main-gold shadow-gold-glow'
                            : 'bg-surface-container-highest'
                        }`}
                      />
                    ))}
                  </div>

                  <div className="flex justify-between items-center text-[10px] text-outline pt-1">
                    <span>Ciclo #{cycle.cycleNumber}</span>
                    <span>
                      Expira:{' '}
                      {new Date(cycle.expirationDate).toLocaleDateString('pt-BR')}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};
