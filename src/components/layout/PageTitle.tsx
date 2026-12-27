import React from 'react';

interface PageTitleProps {
  title: string;
  subtitle?: string;
  className?: string;
  /** The title is a person's name: hidden in session replays. */
  isPersonal?: boolean;
}

export default function PageTitle(props: PageTitleProps) {
  const { title, subtitle, className = '', isPersonal } = props;
  return (
    <div className={`mb-6 ${className}`}>
      <h1
        className="text-title text-3xl font-bold tracking-tight break-words"
        data-ph-mask={isPersonal || undefined}
      >
        {title}
      </h1>
      {subtitle && <p className="mt-2 text-lg text-gray-600">{subtitle}</p>}
    </div>
  );
}
