'use client';

import React from 'react';

interface InputFieldProps {
  type?: 'text' | 'number' | 'email' | 'password';
  value: string | number;
  onChange: (value: string) => void;
  placeholder?: string;
  min?: number;
  max?: number;
  className?: string;
  disabled?: boolean;
  required?: boolean;
}

export default function InputField({
  type = 'text',
  value,
  onChange,
  placeholder,
  min,
  max,
  className = '',
  disabled = false,
  required = false,
}: InputFieldProps) {
  const baseClasses =
    'px-3 py-2 border border-yellow-400 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-yellow-400 transition-colors';
  const disabledClasses = disabled ? 'bg-gray-100 cursor-not-allowed opacity-60' : '';

  return (
    <input
      type={type}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      min={min}
      max={max}
      disabled={disabled}
      required={required}
      className={`${baseClasses} ${disabledClasses} ${className}`}
    />
  );
}
