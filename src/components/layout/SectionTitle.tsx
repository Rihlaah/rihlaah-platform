import React from 'react';

interface SectionTitleProps {
  title: string;
  className?: string;
}

export default function SectionTitle({ title, className = '' }: SectionTitleProps) {
  return <h2 className={`mb-4 text-lg font-semibold text-gray-900 ${className}`}>{title}</h2>;
}
