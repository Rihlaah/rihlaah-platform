'use client';

// Card #861: the optional photos in one block, closed by default. The content stays mounted while
// it is closed, so an open crop screen survives.

import { classNames } from '@/lib/services/hajj-demo-travel/class-names';

import { useFormController } from './FormFields';
import { HajjIcon } from './HajjIcon';

import type { ReactNode } from 'react';

const CONTENT_ID = 'h-photoblock-content';
const TEXT = {
  own: {
    title: 'Maak je foto’s alvast klaar voor Nusuk',
    intro:
      'Nusuk vraagt je pasfoto en paspoortkopie in een vast formaat. Wij zetten ze gratis voor je om, zodat je ze straks direct kunt uploaden.',
  },
  traveller: {
    title: 'Maak de foto’s van de reiziger alvast klaar voor Nusuk',
    intro:
      'Nusuk vraagt de pasfoto en paspoortkopie van de reiziger in een vast formaat. Wij zetten ze gratis voor je om, zodat ze straks direct geüpload kunnen worden.',
  },
};

export function PhotoBlock({ isOther, children }: { isOther: boolean; children: ReactNode }) {
  const { photoBlock } = useFormController();
  const { isOpen, toggle } = photoBlock;
  const text = isOther ? TEXT.traveller : TEXT.own;
  return (
    <div className="h-photoblock">
      <h4 className="h-sec__title h-photoblock__title">
        <HajjIcon name="camera" />
        <span>{text.title}</span>
        <span className="h-photoblock__badge">Optioneel</span>
      </h4>
      <p className="h-hint">{text.intro}</p>
      <button
        type="button"
        className={classNames('btn-text h-photoblock__toggle', isOpen && 'is-open')}
        aria-expanded={isOpen}
        aria-controls={CONTENT_ID}
        onClick={toggle}
      >
        {isOpen ? 'Inklappen' : 'Foto’s nu klaarmaken'}
        <HajjIcon name="chevron-right" />
      </button>
      <div id={CONTENT_ID} hidden={!isOpen}>
        {children}
      </div>
    </div>
  );
}
