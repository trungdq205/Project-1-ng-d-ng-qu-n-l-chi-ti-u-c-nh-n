import React, { useRef, useLayoutEffect } from 'react';

/**
 * Định dạng chuỗi số sạch ("1500000" hoặc "1500.5") thành dạng cách mỗi 3 chữ số ("1 500 000").
 */
const formatGroupedNumber = (rawValue) => {
  if (rawValue === null || rawValue === undefined || rawValue === '') return '';
  const str = String(rawValue);
  const parts = str.split('.');
  const intPart = parts[0].replace(/\D/g, '');
  if (!intPart && parts.length === 1) return '';
  const formattedInt = (intPart || '0').replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return parts.length > 1 ? `${formattedInt}.${parts[1]}` : formattedInt;
};

/**
 * Ô nhập số tiền tự động định dạng cách mỗi 3 chữ số (VD: 1 500 000) và giữ nguyên vị trí con trỏ.
 */
const MoneyInput = ({
  value,
  onChange,
  allowDecimal = false,
  placeholder,
  required = false,
  disabled = false,
  style = {},
  className = ''
}) => {
  const inputRef = useRef(null);
  const caretDigitsBeforeRef = useRef(null);

  const displayValue = formatGroupedNumber(value);

  useLayoutEffect(() => {
    const el = inputRef.current;
    if (!el || caretDigitsBeforeRef.current === null) return;

    const targetDigits = caretDigitsBeforeRef.current;
    caretDigitsBeforeRef.current = null;

    let count = 0;
    let newPos = displayValue.length;
    for (let i = 0; i < displayValue.length; i++) {
      if (count >= targetDigits) {
        newPos = i;
        break;
      }
      if (displayValue[i] !== ' ') count++;
    }
    if (count >= targetDigits && targetDigits === 0) newPos = 0;

    try {
      el.setSelectionRange(newPos, newPos);
    } catch {
      // ignore if input is not focused
    }
  }, [displayValue]);

  const handleChange = (e) => {
    const rawInput = e.target.value;
    const selectionStart = e.target.selectionStart ?? rawInput.length;

    // Đếm số ký tự số (và dấu chấm nếu cho phép số thập phân) đứng trước con trỏ
    let validCharsBefore = 0;
    for (let i = 0; i < selectionStart; i++) {
      const ch = rawInput[i];
      if (/\d/.test(ch) || (allowDecimal && ch === '.')) {
        validCharsBefore++;
      }
    }
    caretDigitsBeforeRef.current = validCharsBefore;

    let cleaned = rawInput.replace(allowDecimal ? /[^\d.]/g : /\D/g, '');
    if (allowDecimal) {
      const firstDot = cleaned.indexOf('.');
      if (firstDot !== -1) {
        cleaned = cleaned.slice(0, firstDot + 1) + cleaned.slice(firstDot + 1).replace(/\./g, '');
      }
    }

    // Loại bỏ số 0 thừa ở đầu (trừ "0" hoặc "0.xxx")
    if (cleaned.length > 1 && cleaned.startsWith('0') && cleaned[1] !== '.') {
      cleaned = cleaned.replace(/^0+/, '') || '0';
    }

    onChange(cleaned);
  };

  return (
    <input
      ref={inputRef}
      type="text"
      inputMode={allowDecimal ? 'decimal' : 'numeric'}
      required={required}
      disabled={disabled}
      value={displayValue}
      onChange={handleChange}
      placeholder={placeholder}
      style={style}
      className={className}
    />
  );
};

export default MoneyInput;
