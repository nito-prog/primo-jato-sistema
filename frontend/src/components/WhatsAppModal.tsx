import React, { useEffect, useState } from 'react';
import { apiRequest } from '../services/api';

interface WhatsAppModalProps {
  orderId: string;
  isOpen: boolean;
  onClose: () => void;
  onSent?: () => void;
}

export const WhatsAppModal: React.FC<WhatsAppModalProps> = ({
  orderId,
  isOpen,
  onClose,
  onSent,
}) => {
  const [data, setData] = useState<any>(null);
  const [message, setMessage] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);
  const [sending, setSending] = useState<boolean>(false);

  useEffect(() => {
    if (isOpen && orderId) {
      setLoading(true);
      apiRequest(`/whatsapp/preview/${orderId}`)
        .then((res) => {
          setData(res);
          setMessage(res.messageText);
        })
        .catch((err) => console.error(err))
        .finally(() => setLoading(false));
    }
  }, [isOpen, orderId]);

  if (!isOpen) return null;

  const handleOpenWhatsApp = async () => {
    if (!data) return;
    setSending(true);
    try {
      await apiRequest(`/whatsapp/send/${orderId}`, {
        method: 'POST',
        body: JSON.stringify({ customMessage: message }),
      });
      const encoded = encodeURIComponent(message);
      const url = `https://api.whatsapp.com/send?phone=${data.phone}&text=${encoded}`;
      window.open(url, '_blank');
      if (onSent) onSent();
      onClose();
    } catch (err) {
      console.error(err);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm">
      <div className="bg-surface-container border border-main-gold/40 rounded-xl max-w-lg w-full flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-surface-container-highest flex items-center justify-between bg-surface-container-high">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-color-success">chat</span>
            <h3 className="font-headline font-bold text-brand-white text-base">
              Notificação de Veículo Pronto via WhatsApp
            </h3>
          </div>
          <button onClick={onClose} className="text-brand-gray hover:text-brand-white p-1 rounded">
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-4">
          {loading ? (
            <div className="flex justify-center p-8 text-main-gold">
              <span className="material-symbols-outlined animate-spin text-3xl">sync</span>
            </div>
          ) : data ? (
            <>
              <div className="flex justify-between items-center bg-surface-container-high p-3 rounded-lg border border-surface-container-highest">
                <div>
                  <p className="text-xs text-brand-gray">Destinatário</p>
                  <p className="text-sm font-bold text-brand-white">{data.customerName}</p>
                </div>
                <div className="text-right">
                  <p className="text-xs text-brand-gray">Telefone / WhatsApp</p>
                  <p className="text-sm font-mono font-semibold text-main-gold">+{data.phone}</p>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-outline mb-1.5">
                  Mensagem Formatada Oficial:
                </label>
                <textarea
                  rows={5}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  className="w-full bg-surface-container-lowest border border-surface-container-highest rounded-lg p-3 text-xs text-brand-white focus:outline-none focus:border-main-gold font-sans leading-relaxed"
                />
              </div>

              <div className="flex items-center gap-2 text-[11px] text-brand-gray">
                <span className="material-symbols-outlined text-color-success text-base">verified</span>
                <span>Autorização LGPD de envio de mensagens: Confirmada</span>
              </div>
            </>
          ) : (
            <p className="text-sm text-brand-gray">Erro ao carregar dados do WhatsApp.</p>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-4 border-t border-surface-container-highest flex items-center justify-between bg-surface-container-high">
          <button
            onClick={onClose}
            className="px-4 py-2 bg-surface-container hover:bg-surface-container-highest text-brand-white text-xs font-semibold rounded"
          >
            Fechar
          </button>
          <button
            onClick={handleOpenWhatsApp}
            disabled={loading || sending}
            className="flex items-center gap-1.5 px-5 py-2 bg-color-success hover:bg-green-600 text-brand-white text-xs font-bold uppercase tracking-wider rounded shadow-lg transition"
          >
            <span className="material-symbols-outlined text-sm font-bold">send</span>
            <span>{sending ? 'Registrando...' : 'Disparar WhatsApp'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
