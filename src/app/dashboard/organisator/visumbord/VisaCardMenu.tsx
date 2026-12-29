'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';

import { Ellipsis } from 'lucide-react';

import { pilgrimFullName } from '@/lib/visa/visa-board-logic';
import { useVisaText } from '@/hooks/useVisaText';

import type { VisaBoardActions } from './use-visa-board-actions';
import type { BoardColumn, VisaBoardRow } from '@/lib/types/visa-board';
import type { VisaText } from '@/lib/visa/visa-text';
import type { KeyboardEvent as ReactKeyboardEvent, RefObject } from 'react';

interface MenuItem {
  label: string;
  run: () => void;
}

interface VisaCardMenuProps {
  row: VisaBoardRow;
  actions: VisaBoardActions;
  disabled?: boolean;
}

const MOVE_ORDER: BoardColumn[] = ['requested', 'to_request', 'approved'];

function buildMenuItems(
  row: VisaBoardRow,
  actions: VisaBoardActions,
  menu: { openPilgrim: () => void; text: VisaText },
): MenuItem[] {
  const { translate } = menu.text;
  const items: MenuItem[] = MOVE_ORDER.filter((column) => column !== row.board_column).map(
    (column) => ({ label: translate(`menu.${column}`), run: () => actions.moveCard(row, column) }),
  );
  if (row.hint_code !== 'rejected') {
    items.push({ label: translate('menu.reject'), run: () => actions.openReject(row) });
  }
  items.push({ label: translate('menu.viewPilgrim'), run: menu.openPilgrim });
  return items;
}

function focusSibling(menu: HTMLElement | null, step: number): void {
  const items = Array.from(menu?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []);
  const current = items.indexOf(document.activeElement as HTMLElement);
  items[(current + step + items.length) % items.length]?.focus();
}

function useCloseOnOutsideClick(
  containerRef: RefObject<HTMLDivElement | null>,
  isOpen: boolean,
  close: () => void,
) {
  useEffect(() => {
    if (!isOpen) {
      return undefined;
    }
    const handlePointerDown = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) {
        close();
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, [containerRef, isOpen, close]);
}

function MenuList({ items, onClose }: { items: MenuItem[]; onClose: (refocus: boolean) => void }) {
  const menuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    menuRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
  }, []);
  const handleKeyDown = (event: ReactKeyboardEvent) => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      onClose(true);
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      focusSibling(menuRef.current, event.key === 'ArrowDown' ? 1 : -1);
    }
  };
  return (
    <div
      ref={menuRef}
      role="menu"
      onKeyDown={handleKeyDown}
      className="absolute end-0 top-8 z-30 w-52 rounded-lg border border-gray-200 bg-white py-1 shadow-lg"
    >
      {items.map((item) => (
        <button
          key={item.label}
          type="button"
          role="menuitem"
          onClick={() => {
            onClose(false);
            item.run();
          }}
          className="block w-full px-3 py-2 text-start text-sm text-gray-800 hover:bg-gray-50 focus:bg-gray-50 focus:outline-none"
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}

/** The ⋯ menu: every drag action plus reject and "Bekijk pelgrim" (keyboard/mobile path). */
export default function VisaCardMenu({ row, actions, disabled = false }: VisaCardMenuProps) {
  const text = useVisaText();
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const router = useRouter();
  const close = (refocus: boolean) => {
    setIsOpen(false);
    if (refocus) {
      triggerRef.current?.focus();
    }
  };
  useCloseOnOutsideClick(containerRef, isOpen, () => setIsOpen(false));
  const openPilgrim = () => router.push(`/dashboard/organisator/pelgrims/${row.pilgrim_id}`);

  return (
    <div ref={containerRef} data-no-drag className="relative">
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        aria-label={text.translate('card.actionsFor', { name: pilgrimFullName(row) })}
        onClick={() => setIsOpen((open) => !open)}
        className="flex h-7 w-7 items-center justify-center rounded-md text-gray-500 hover:bg-gray-100 disabled:opacity-50"
      >
        <Ellipsis aria-hidden className="h-4 w-4" />
      </button>
      {isOpen && (
        <MenuList items={buildMenuItems(row, actions, { openPilgrim, text })} onClose={close} />
      )}
    </div>
  );
}
