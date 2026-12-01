import React, { useState, useEffect } from 'react';
import { formatCurrency, parseCurrency } from '../utils/currency';

interface CurrencyInputProps {
  value: number;
  onChange: (value: number) => void;
  className?: string;
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
  prefix?: string;
  id?: string;
}

export const CurrencyInput: React.FC<CurrencyInputProps> = ({
  value,
  onChange,
  className = '',
  placeholder = '0,00',
  required,
  disabled,
  prefix = 'R$',
  id,
}) => {
  const [text, setText] = useState<string>(() => (value ? formatCurrency(value, false) : '0,00'));
  const [isFocused, setIsFocused] = useState(false);

  useEffect(() => {
    if (!isFocused) {
      setText(formatCurrency(value, false));
    }
  }, [value, isFocused]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    let raw = e.target.value;
    // Permite apenas dígitos, vírgula e ponto
    raw = raw.replace(/[^\d,\.]/g, '');
    setText(raw);
    const parsed = parseCurrency(raw);
    onChange(parsed);
  };

  const handleBlur = () => {
    setIsFocused(false);
    const parsed = parseCurrency(text);
    onChange(parsed);
    setText(formatCurrency(parsed, false));
  };

  const handleFocus = (e: React.FocusEvent<HTMLInputElement>) => {
    setIsFocused(true);
    e.target.select();
  };

  return (
    <div className="relative flex items-center w-full">
      {prefix && (
        <span className="absolute left-3 text-xs font-semibold text-outline pointer-events-none select-none z-10">
          {prefix}
        </span>
      )}
      <input
        id={id}
        type="text"
        inputMode="decimal"
        required={required}
        disabled={disabled}
        placeholder={placeholder}
        value={text}
        onChange={handleChange}
        onFocus={handleFocus}
        onBlur={handleBlur}
        className={`${prefix ? 'pl-9' : ''} ${className}`}
      />
    </div>
  );
};
