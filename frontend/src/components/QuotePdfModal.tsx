import React, { useRef, useState } from 'react';
import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import { Quote } from '../types';
import { formatCurrency } from '../utils/currency';

interface QuotePdfModalProps {
  quote: Quote | null;
  isOpen: boolean;
  onClose: () => void;
}

export const QuotePdfModal: React.FC<QuotePdfModalProps> = ({
  quote,
  isOpen,
  onClose,
}) => {
  const printableRef = useRef<HTMLDivElement>(null);
  const [generatingPdf, setGeneratingPdf] = useState(false);
  const [shareHint, setShareHint] = useState<string | null>(null);

  if (!isOpen || !quote) return null;

  const createdDate = new Date(quote.createdAt);
  const validUntil = new Date(createdDate.getTime() + (quote.validityDays || 15) * 86400000);
  const emissionFormatted = createdDate.toLocaleString('pt-BR');
  const validUntilFormatted = validUntil.toLocaleDateString('pt-BR');

  const sanitizeFileName = (text: string) =>
    text
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '');

  const pdfFileName = `Orcamento_${quote.quoteNumber}_${sanitizeFileName(quote.customerName)}.pdf`;

  const generatePdfFile = async (): Promise<File | null> => {
    const element = printableRef.current;
    if (!element) return null;

    const canvas = await html2canvas(element, {
      scale: 2,
      useCORS: true,
      backgroundColor: '#ffffff',
      logging: false,
    });

    const imgData = canvas.toDataURL('image/png');
    const pdf = new jsPDF('p', 'mm', 'a4');
    const pdfWidth = pdf.internal.pageSize.getWidth();
    const pdfHeight = pdf.internal.pageSize.getHeight();
    const imgWidth = pdfWidth;
    const imgHeight = (canvas.height * imgWidth) / canvas.width;

    let heightLeft = imgHeight;
    let position = 0;

    pdf.addImage(imgData, 'PNG', 0, position, imgWidth, imgHeight);
    heightLeft -= pdfHeight;

    while (heightLeft > 2) {
      position = heightLeft - imgHeight;
      pdf.addPage();
      pdf.addImage(imgData, 'PNG', 0, position, imgWidth, imgHeight);
      heightLeft -= pdfHeight;
    }

    const blob = pdf.output('blob');
    return new File([blob], pdfFileName, { type: 'application/pdf' });
  };

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadPdf = async () => {
    try {
      setGeneratingPdf(true);
      setShareHint(null);
      const file = await generatePdfFile();
      if (!file) return;

      const url = URL.createObjectURL(file);
      const a = document.createElement('a');
      a.href = url;
      a.download = pdfFileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Erro ao gerar PDF:', err);
      alert('Erro ao gerar o arquivo PDF. Tente usar Salvar PDF / Imprimir.');
    } finally {
      setGeneratingPdf(false);
    }
  };

  const handleWhatsAppShare = async () => {
    try {
      setGeneratingPdf(true);
      setShareHint(null);
      const file = await generatePdfFile();

      const cleanPhone = (quote.customerPhone || '').replace(/\D/g, '');

      // Em celulares / navegadores compatíveis com Web Share API de arquivos, envia apenas o PDF!
      if (file && navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({
            files: [file],
            title: `Orçamento ${quote.quoteNumber} - Primo Jato`,
          });
          return;
        } catch (shareErr: any) {
          if (shareErr?.name === 'AbortError') return;
        }
      }

      // No Desktop (Windows/Mac): baixa apenas o arquivo PDF e abre a conversa do cliente sem texto preenchido
      if (file) {
        const blobUrl = URL.createObjectURL(file);
        const a = document.createElement('a');
        a.href = blobUrl;
        a.download = pdfFileName;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(blobUrl);
      }

      const waUrl = cleanPhone
        ? `https://wa.me/${cleanPhone.startsWith('55') ? cleanPhone : `55${cleanPhone}`}`
        : `https://wa.me/`;
      window.open(waUrl, '_blank');

      setShareHint(
        `PDF "${pdfFileName}" baixado! Na conversa do WhatsApp que abriu, arraste o PDF baixado para enviar (ou clique em + → Documento).`
      );
    } catch (err) {
      console.error('Erro ao compartilhar PDF no WhatsApp:', err);
      alert('Não foi possível gerar o PDF para envio.');
    } finally {
      setGeneratingPdf(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/85 backdrop-blur-sm overflow-y-auto print-modal-reset">
      <div className="bg-surface-container border border-surface-container-highest rounded-2xl max-w-4xl w-full flex flex-col max-h-[95vh] shadow-2xl overflow-hidden my-auto print-modal-reset">
        {/* Toolbar (no-print) */}
        <div className="px-5 py-3.5 bg-surface-container-high border-b border-surface-container-highest flex flex-wrap items-center justify-between gap-3 no-print">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-main-gold">request_quote</span>
            <div>
              <h3 className="font-headline font-bold text-sm text-brand-white">
                Orçamento Oficial – {quote.quoteNumber}
              </h3>
              <p className="text-[11px] text-brand-gray">
                Cliente: {quote.customerName} • Visualização em folha A4
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={generatingPdf}
              onClick={handleWhatsAppShare}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-500/40 bg-emerald-600/15 text-emerald-400 hover:bg-emerald-600 hover:text-white text-xs font-semibold transition disabled:opacity-50"
              title="Gerar PDF e enviar no WhatsApp do cliente"
            >
              <span className="material-symbols-outlined text-sm">
                {generatingPdf ? 'sync' : 'chat'}
              </span>
              <span>{generatingPdf ? 'Gerando PDF...' : 'Enviar PDF no WhatsApp'}</span>
            </button>

            <button
              type="button"
              disabled={generatingPdf}
              onClick={handleDownloadPdf}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-main-gold/40 text-main-gold hover:bg-main-gold/10 text-xs font-semibold transition disabled:opacity-50"
              title="Baixar arquivo PDF diretamente"
            >
              <span className="material-symbols-outlined text-sm">download</span>
              <span>Baixar PDF</span>
            </button>

            <button
              type="button"
              onClick={handlePrint}
              className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-main-gold hover:bg-bright-gold text-deep-black text-xs font-bold transition shadow-gold-glow"
              title="Abrir diálogo de impressão"
            >
              <span className="material-symbols-outlined text-sm">print</span>
              <span>Imprimir</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-brand-gray hover:text-brand-white rounded-lg hover:bg-surface-container transition"
            >
              <span className="material-symbols-outlined text-lg">close</span>
            </button>
          </div>
        </div>

        {/* Hint banner after generating PDF for WhatsApp Desktop */}
        {shareHint && (
          <div className="no-print px-5 py-2.5 bg-emerald-950/90 border-b border-emerald-500/40 text-emerald-200 text-xs flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-base text-emerald-400">picture_as_pdf</span>
              <span>{shareHint}</span>
            </div>
            <button
              type="button"
              onClick={() => setShareHint(null)}
              className="text-emerald-400 hover:text-white shrink-0"
            >
              <span className="material-symbols-outlined text-sm">close</span>
            </button>
          </div>
        )}

        {/* Printable A4 Sheet */}
        <div className="overflow-y-auto p-4 sm:p-6 bg-deep-black/60 block print-modal-reset">
          <div
            ref={printableRef}
            id="printable-report"
            className="bg-white text-black w-full max-w-[800px] mx-auto p-8 sm:p-10 rounded-lg shadow-xl font-sans text-xs leading-normal"
          >
            {/* Cabeçalho Oficial de Orçamentos (estilo idêntico ao padrão Primo Jato) */}
            <div className="border-b-2 border-black pb-4 mb-5 flex justify-between items-start gap-4">
              <div className="flex items-center gap-3.5">
                <img
                  src="/logo.png"
                  alt="Primo Jato Logo"
                  className="w-14 h-14 rounded-full object-cover border border-neutral-300 shrink-0"
                />
                <div>
                  <h1 className="text-xl font-black tracking-tight text-neutral-900">
                    PRIMO JATO – ESTÉTICA AUTOMOTIVA
                  </h1>
                  <p className="text-[11px] font-semibold text-neutral-700 mt-0.5">
                    Excelência e Cuidado de Alta Performance Automotiva
                  </p>
                  <div className="text-[10px] text-neutral-600 mt-1.5 space-y-0.5">
                    <p>
                      <strong>CNPJ:</strong> 57.981.514/0001-92 • <strong>Telefone:</strong> (81) 99755-8716
                    </p>
                    <p>
                      <strong>Endereço:</strong> Rua Floriano Peixoto, 383 - Prazeres, Jaboatão dos Guararapes/PE
                    </p>
                  </div>
                </div>
              </div>

              <div className="text-right border-l-2 border-neutral-200 pl-4 shrink-0">
                <span className="inline-block bg-neutral-900 text-amber-400 font-bold px-2.5 py-0.5 rounded text-[10px] uppercase tracking-wider">
                  ORÇAMENTO DE SERVIÇOS
                </span>
                <p className="text-xs font-black font-mono text-neutral-900 mt-1.5">
                  Nº {quote.quoteNumber}
                </p>
                <p className="text-[10px] font-semibold text-neutral-700 mt-0.5">
                  Validade: {quote.validityDays} dias (até {validUntilFormatted})
                </p>
                <p className="text-[10px] text-neutral-500 mt-0.5">
                  Emissão: {emissionFormatted}
                </p>
              </div>
            </div>

            {/* Dados do Cliente e Veículo */}
            <div className="grid grid-cols-2 gap-4 bg-neutral-50 border border-neutral-200 p-4 rounded-lg mb-6">
              <div>
                <p className="text-[10px] font-bold uppercase text-neutral-500 mb-1">
                  Dados do Cliente
                </p>
                <p className="font-bold text-sm text-neutral-900">{quote.customerName}</p>
                {quote.customerPhone && (
                  <p className="text-[11px] text-neutral-700 mt-0.5">
                    <strong>Telefone / WhatsApp:</strong> {quote.customerPhone}
                  </p>
                )}
              </div>
              <div className="text-right">
                <p className="text-[10px] font-bold uppercase text-neutral-500 mb-1">
                  Dados do Veículo
                </p>
                <p className="font-bold text-sm text-neutral-900">
                  {quote.vehicleModel || 'Veículo a informar'}
                </p>
                {quote.vehiclePlate && (
                  <p className="text-[11px] font-mono font-bold text-neutral-800 mt-0.5">
                    Placa: {quote.vehiclePlate}
                  </p>
                )}
              </div>
            </div>

            {/* Tabela de Serviços e Valores */}
            <div className="mb-6">
              <h2 className="text-[11px] font-black uppercase tracking-wider text-neutral-800 mb-2">
                Detalhamento dos Serviços Orçados
              </h2>
              <table className="w-full text-left border border-neutral-300">
                <thead className="bg-neutral-900 text-white text-[10px] uppercase">
                  <tr>
                    <th className="p-2.5 w-10 text-center">#</th>
                    <th className="p-2.5">Descrição do Serviço</th>
                    <th className="p-2.5 text-center w-16">Qtd.</th>
                    <th className="p-2.5 text-right w-28">Valor Unit.</th>
                    <th className="p-2.5 text-right w-28">Subtotal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-200">
                  {quote.items.map((item, idx) => (
                    <tr key={idx} className={idx % 2 === 0 ? 'bg-white' : 'bg-neutral-50/70'}>
                      <td className="p-2.5 text-center font-mono text-neutral-500">
                        {String(idx + 1).padStart(2, '0')}
                      </td>
                      <td className="p-2.5 font-semibold text-neutral-900">{item.description}</td>
                      <td className="p-2.5 text-center font-mono text-neutral-700">
                        {item.quantity}
                      </td>
                      <td className="p-2.5 text-right font-mono text-neutral-700">
                        {formatCurrency(item.unitPrice)}
                      </td>
                      <td className="p-2.5 text-right font-mono font-bold text-neutral-900">
                        {formatCurrency(item.unitPrice * item.quantity)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Totais e Condições */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 items-start border-t-2 border-neutral-200 pt-4">
              <div className="space-y-2 text-[11px] text-neutral-700">
                {quote.paymentConditions && (
                  <div>
                    <span className="font-bold uppercase text-[10px] text-neutral-500 block">
                      Condições de Pagamento
                    </span>
                    <p className="font-medium text-neutral-900">{quote.paymentConditions}</p>
                  </div>
                )}
                {quote.notes && (
                  <div>
                    <span className="font-bold uppercase text-[10px] text-neutral-500 block">
                      Observações
                    </span>
                    <p className="text-neutral-700 whitespace-pre-line">{quote.notes}</p>
                  </div>
                )}
              </div>

              <div className="bg-neutral-50 border border-neutral-300 rounded-lg p-4 space-y-2">
                <div className="flex justify-between text-neutral-600">
                  <span>Subtotal dos Serviços:</span>
                  <span className="font-mono font-semibold">{formatCurrency(quote.subtotal)}</span>
                </div>
                {quote.discountAmount > 0 && (
                  <div className="flex justify-between text-rose-700">
                    <span>Desconto Especial:</span>
                    <span className="font-mono font-semibold">
                      - {formatCurrency(quote.discountAmount)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between items-center border-t-2 border-neutral-900 pt-2">
                  <span className="font-black uppercase text-xs text-neutral-900">
                    Valor Total do Orçamento:
                  </span>
                  <span className="font-mono font-black text-lg text-neutral-900">
                    {formatCurrency(quote.finalTotal)}
                  </span>
                </div>
              </div>
            </div>

            {/* Rodapé */}
            <div className="border-t border-neutral-300 pt-4 mt-8 flex justify-between items-center text-[9px] text-neutral-500">
              <p>
                Orçamento válido por {quote.validityDays} dias a partir da data de emissão • Primo Jato Estética Automotiva
              </p>
              <p>Documento Oficial de Orçamento</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
