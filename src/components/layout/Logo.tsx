'use client';

import React from 'react';
import { Lexend_Deca } from 'next/font/google';

const lexend = Lexend_Deca({ subsets: ['latin'], weight: ['700'] });

interface LogoProps {
  size?: 'sm' | 'md' | 'lg' | 'xl' | '2xl';
  showTagline?: boolean;
  className?: string;
}

export default function Logo({ size = 'md', showTagline = true, className = '' }: LogoProps) {
  const sizeClasses = {
    sm: 'text-xl',
    md: 'text-2xl',
    lg: 'text-3xl',
    xl: 'text-4xl',
    '2xl': 'text-6xl',
  };

  return (
    <div className={`flex flex-col ${className}`}>
      <div className={`${lexend.className} ${sizeClasses[size]} font-bold tracking-tight`}>
        <span className="text-[#393E45]">Rihlaah</span>
        <span className="text-[#F4B201]">.</span>
      </div>
      {showTagline && (
        <div className="text-muted-text mt-1 text-[0.6rem] tracking-widest uppercase">
          YOUR RIHLAH, GUIDED WITH SAKINAH
        </div>
      )}
    </div>
  );
}
