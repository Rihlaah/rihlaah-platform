'use client';

import { type KeyboardEvent, useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';

import { ChevronDown } from 'lucide-react';

import { useCloseOnOutsideClick } from '@/hooks/useCloseOnOutsideClick';

import type { HajjStatusAction } from '@/lib/services/hajj-dashboard/registration-status';

export type HajjMenuAction = HajjStatusAction | 'edit' | 'convert';

const ITEM = 'block w-full rounded-md px-3 py-2.5 text-start focus:outline-none';
const PLAIN = 'text-gray-900 hover:bg-gray-50 focus:bg-gray-50';
const DANGER = 'text-red-700 hover:bg-red-50 focus:bg-red-50';
const ARROW_STEPS: Partial<Record<string, number>> = { ArrowDown: 1, ArrowUp: -1 };

function moveFocus(menu: HTMLElement | null, step: number): void {
  const items = [...(menu?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])];
  const current = items.findIndex((item) => item === document.activeElement);
  items[(current + step + items.length) % items.length]?.focus();
}

interface MenuProps {
  actions: readonly HajjMenuAction[];
  onChoose: (action: HajjMenuAction) => void;
  onEscape: () => void;
}

function Menu({ actions, onChoose, onEscape }: MenuProps) {
  const translate = useTranslations('hajj.dashboard.actions');
  const menu = useRef<HTMLDivElement>(null);
  useEffect(() => moveFocus(menu.current, 1), []);
  const onKeyDown = (event: KeyboardEvent) => {
    const step = ARROW_STEPS[event.key];
    if (event.key === 'Escape') {
      onEscape();
    } else if (step) {
      event.preventDefault();
      moveFocus(menu.current, step);
    }
  };
  return (
    <div
      ref={menu}
      role="menu"
      onKeyDown={onKeyDown}
      className="absolute end-0 z-30 mt-2 w-72 max-w-[calc(100vw-2rem)] rounded-xl border border-gray-200 bg-white p-2 shadow-lg"
    >
      {actions.map((action, index) => (
        <div key={action} role="none">
          {action === 'cancel' && index > 0 && <hr className="my-2 border-gray-200" />}
          <button
            type="button"
            role="menuitem"
            onClick={() => onChoose(action)}
            className={`${ITEM} ${action === 'cancel' ? DANGER : PLAIN}`}
          >
            {translate(action)}
          </button>
        </div>
      ))}
    </div>
  );
}

/** Card #764: everything that is not the next step. */
export default function HajjMoreActions({
  actions,
  onChoose,
}: Pick<MenuProps, 'actions' | 'onChoose'>) {
  const translate = useTranslations('hajj.dashboard.actions');
  const [isOpen, setIsOpen] = useState(false);
  const container = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  useCloseOnOutsideClick(container, isOpen, () => setIsOpen(false));
  const closeAndReturn = () => {
    setIsOpen(false);
    button.current?.focus();
  };
  return (
    <div ref={container} className="relative">
      <button
        ref={button}
        type="button"
        aria-haspopup="menu"
        aria-expanded={isOpen}
        onClick={() => setIsOpen((open) => !open)}
        className="text-on-brand flex items-center gap-2 rounded-lg bg-yellow-400 px-5 py-2.5 font-medium hover:bg-yellow-500"
      >
        {translate('more')}
        <ChevronDown className="h-5 w-5" aria-hidden="true" />
      </button>
      {isOpen && (
        <Menu
          actions={actions}
          onEscape={closeAndReturn}
          onChoose={(action) => {
            closeAndReturn();
            onChoose(action);
          }}
        />
      )}
    </div>
  );
}
