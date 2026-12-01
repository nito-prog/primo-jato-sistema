/**
 * Utilitários para formatação e manipulação de valores em Real brasileiro (BRL - R$ 0,00).
 */

/**
 * Formata um valor numérico para o padrão de moeda brasileiro:
 * Exemplo: 50 -> "R$ 50,00" (com símbolo) ou "50,00" (sem símbolo)
 */
export function formatCurrency(value: number | string | null | undefined, withSymbol = true): string {
  if (value === null || value === undefined || value === '') {
    return withSymbol ? 'R$ 0,00' : '0,00';
  }

  const num = typeof value === 'string'
    ? parseFloat(value.replace(/\./g, '').replace(',', '.'))
    : Number(value);

  if (isNaN(num)) {
    return withSymbol ? 'R$ 0,00' : '0,00';
  }

  const formatted = num.toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

  return withSymbol ? `R$ ${formatted}` : formatted;
}

/**
 * Converte qualquer entrada do usuário (ex: "50", "50,00", "1.250,50") em um número float válido.
 */
export function parseCurrency(value: string | number | null | undefined): number {
  if (value === null || value === undefined || value === '') return 0;
  if (typeof value === 'number') return isNaN(value) ? 0 : value;

  const clean = value.toString().trim();
  if (clean.includes(',')) {
    const withoutThousand = clean.replace(/\./g, '').replace(',', '.');
    const parsed = parseFloat(withoutThousand);
    return isNaN(parsed) ? 0 : parsed;
  }

  const parsed = parseFloat(clean);
  return isNaN(parsed) ? 0 : parsed;
}
