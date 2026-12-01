import React, { useEffect, useState } from 'react';
import { apiRequest } from '../services/api';

export const FiscalSettingsPage: React.FC = () => {
  const [config, setConfig] = useState<any>(null);
  const [docs, setDocs] = useState<any[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const fetchFiscalData = async () => {
    try {
      setLoading(true);
      const [cData, dData] = await Promise.all([
        apiRequest('/fiscal/config'),
        apiRequest<any[]>('/fiscal/documents'),
      ]);
      setConfig(cData);
      setDocs(dData);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchFiscalData();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSaving(true);
      setSuccessMsg(null);
      await apiRequest('/fiscal/config', {
        method: 'PUT',
        body: JSON.stringify(config),
      });
      setSuccessMsg('Configurações fiscais atualizadas com sucesso!');
    } catch (err: any) {
      alert(err.message || 'Erro ao salvar configurações fiscais');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-headline font-black text-2xl md:text-3xl text-brand-white">
            Configurações Fiscais & Tributárias
          </h1>
          <p className="text-xs md:text-sm text-brand-gray mt-0.5">
            Emissão de NFS-e / NFC-e, alíquotas municipais e logs de autorização.
          </p>
        </div>
      </div>

      {successMsg && (
        <div className="p-3 bg-color-success/20 border border-color-success/50 rounded-lg text-xs text-color-success flex items-center gap-2">
          <span className="material-symbols-outlined text-sm">check_circle</span>
          <span>{successMsg}</span>
        </div>
      )}

      {loading ? (
        <div className="flex justify-center p-16 text-main-gold">
          <span className="material-symbols-outlined animate-spin text-3xl">sync</span>
        </div>
      ) : config ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left Form: Configurações Fiscais (2 cols) */}
          <div className="lg:col-span-2 bg-graphite-black border border-surface-container-highest p-6 rounded-xl shadow-lg space-y-4">
            <h2 className="font-headline font-bold text-sm text-brand-white flex items-center gap-2 border-b border-surface-container-highest pb-3">
              <span className="material-symbols-outlined text-main-gold">domain</span>
              <span>Dados Cadastrais da Empresa Emissora</span>
            </h2>

            <form onSubmit={handleSave} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-outline font-semibold block mb-1">Razão Social</label>
                  <input
                    type="text"
                    value={config.companyName || ''}
                    onChange={(e) => setConfig({ ...config, companyName: e.target.value })}
                    className="w-full bg-surface-container-lowest border border-surface-container-highest rounded px-3 py-2 text-brand-white"
                  />
                </div>
                <div>
                  <label className="text-outline font-semibold block mb-1">Nome Fantasia</label>
                  <input
                    type="text"
                    value={config.tradeName || ''}
                    onChange={(e) => setConfig({ ...config, tradeName: e.target.value })}
                    className="w-full bg-surface-container-lowest border border-surface-container-highest rounded px-3 py-2 text-brand-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="text-outline font-semibold block mb-1">CNPJ</label>
                  <input
                    type="text"
                    value={config.cnpj || ''}
                    onChange={(e) => setConfig({ ...config, cnpj: e.target.value })}
                    className="w-full bg-surface-container-lowest border border-surface-container-highest rounded px-3 py-2 text-brand-white font-mono"
                  />
                </div>
                <div>
                  <label className="text-outline font-semibold block mb-1">Inscrição Municipal</label>
                  <input
                    type="text"
                    value={config.municipalRegistration || ''}
                    onChange={(e) =>
                      setConfig({ ...config, municipalRegistration: e.target.value })
                    }
                    className="w-full bg-surface-container-lowest border border-surface-container-highest rounded px-3 py-2 text-brand-white font-mono"
                  />
                </div>
                <div>
                  <label className="text-outline font-semibold block mb-1">Inscrição Estadual</label>
                  <input
                    type="text"
                    value={config.stateRegistration || ''}
                    onChange={(e) => setConfig({ ...config, stateRegistration: e.target.value })}
                    className="w-full bg-surface-container-lowest border border-surface-container-highest rounded px-3 py-2 text-brand-white font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="text-outline font-semibold block mb-1">Regime Tributário</label>
                  <select
                    value={config.taxRegime || 'SIMPLES_NACIONAL'}
                    onChange={(e) => setConfig({ ...config, taxRegime: e.target.value })}
                    className="w-full bg-surface-container-lowest border border-surface-container-highest rounded px-3 py-2 text-brand-white"
                  >
                    <option value="SIMPLES_NACIONAL">Simples Nacional (ME/EPP)</option>
                    <option value="LUCRO_PRESUMIDO">Lucro Presumido</option>
                    <option value="LUCRO_REAL">Lucro Real</option>
                  </select>
                </div>
                <div>
                  <label className="text-outline font-semibold block mb-1">Alíquota ISS (%)</label>
                  <input
                    type="number"
                    step="0.1"
                    value={config.issRate || 5.0}
                    onChange={(e) =>
                      setConfig({ ...config, issRate: parseFloat(e.target.value) || 0 })
                    }
                    className="w-full bg-surface-container-lowest border border-surface-container-highest rounded px-3 py-2 text-brand-white font-mono"
                  />
                </div>
                <div>
                  <label className="text-outline font-semibold block mb-1">Ambiente SEFAZ</label>
                  <select
                    value={config.environment || 'HOMOLOGACAO'}
                    onChange={(e) => setConfig({ ...config, environment: e.target.value })}
                    className="w-full bg-surface-container-lowest border border-surface-container-highest rounded px-3 py-2 text-brand-white"
                  >
                    <option value="HOMOLOGACAO">Homologação (Testes)</option>
                    <option value="PRODUCAO">Produção Oficial</option>
                  </select>
                </div>
              </div>

              <div className="pt-3 border-t border-surface-container-highest flex justify-end">
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2.5 bg-main-gold hover:bg-bright-gold text-deep-black font-bold uppercase tracking-wider rounded-lg shadow-gold-glow"
                >
                  {saving ? 'Salvando...' : 'Salvar Alterações Fiscais'}
                </button>
              </div>
            </form>
          </div>

          {/* Right: Fiscal Invoices Log (1 col) */}
          <div className="bg-graphite-black border border-surface-container-highest p-5 rounded-xl space-y-4 shadow-lg flex flex-col justify-between">
            <div>
              <h2 className="font-headline font-bold text-sm text-brand-white flex items-center gap-2 border-b border-surface-container-highest pb-3">
                <span className="material-symbols-outlined text-main-gold">description</span>
                <span>Documentos Fiscais Emitidos</span>
              </h2>

              <div className="space-y-2 mt-3 max-h-96 overflow-y-auto">
                {docs.length === 0 ? (
                  <p className="text-xs text-outline italic py-4 text-center">
                    Nenhum documento fiscal emitido ainda.
                  </p>
                ) : (
                  docs.map((doc) => (
                    <div
                      key={doc.id}
                      className="p-3 bg-surface-container rounded-lg border border-surface-container-highest space-y-1 text-xs"
                    >
                      <div className="flex justify-between font-mono font-bold">
                        <span className="text-main-gold">{doc.documentType} #{doc.number || '001'}</span>
                        <span className="text-color-success text-[10px] uppercase bg-emerald-950/40 px-1.5 py-0.5 rounded">
                          {doc.status}
                        </span>
                      </div>
                      <p className="text-[11px] text-brand-white">
                        O.S. {doc.serviceOrder?.orderNumber} • {doc.serviceOrder?.customer?.name}
                      </p>
                      <p className="text-[10px] text-outline">
                        {new Date(doc.issuedAt).toLocaleDateString('pt-BR')}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="p-3 bg-surface-container rounded-lg border border-dark-gold/30 text-[11px] text-outline">
              ℹ️ Os comprovantes térmicos de balcão são controles operacionais internos. Notas fiscais eletrônicas de serviço são integradas via WebService municipal.
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};
