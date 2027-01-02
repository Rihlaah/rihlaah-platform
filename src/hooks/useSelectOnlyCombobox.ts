'use client';

import { useId, useState } from 'react';

import { useCloseOnOutsideClick } from './useCloseOnOutsideClick';

import type { KeyboardEvent, RefObject } from 'react';

const OPEN_KEYS = new Set(['Enter', ' ', 'ArrowDown', 'ArrowUp']);
const CHOOSE_KEYS = new Set(['Enter', ' ']);

/** Where an arrow, Home or End key moves the active option; null for any other key. */
function movedIndex(key: string, index: number, count: number): number | null {
  const targets: Record<string, number> = {
    ArrowDown: Math.min(index + 1, count - 1),
    ArrowUp: Math.max(index - 1, 0),
    Home: 0,
    End: count - 1,
  };
  return targets[key] ?? null;
}

interface ComboboxOptions<Value> {
  values: readonly Value[];
  selected: Value | null;
  onSelect: (value: Value) => void;
  /** Wraps the button and the list; a press outside it closes the list. */
  containerRef: RefObject<HTMLElement | null>;
}

function useListState<Value>({ values, selected, onSelect, containerRef }: ComboboxOptions<Value>) {
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const open = () => {
    setActiveIndex(selected ? values.indexOf(selected) : 0);
    setIsOpen(true);
  };
  const close = () => setIsOpen(false);
  const choose = (index: number) => {
    onSelect(values[index]);
    close();
  };
  useCloseOnOutsideClick(containerRef, isOpen, close);
  return { isOpen, activeIndex, setActiveIndex, open, close, choose };
}

function keyHandler(list: ReturnType<typeof useListState>, count: number) {
  const onOpenKey = (event: KeyboardEvent) => {
    const moved = movedIndex(event.key, list.activeIndex, count);
    if (moved !== null) {
      event.preventDefault();
      list.setActiveIndex(moved);
    } else if (CHOOSE_KEYS.has(event.key)) {
      event.preventDefault();
      list.choose(list.activeIndex);
    } else if (event.key === 'Escape' || event.key === 'Tab') {
      list.close();
    }
  };
  return (event: KeyboardEvent) => {
    if (list.isOpen) {
      onOpenKey(event);
    } else if (OPEN_KEYS.has(event.key)) {
      event.preventDefault();
      list.open();
    }
  };
}

/**
 * A "select-only combobox" (WAI-ARIA): the focus stays on the button while the arrow keys move
 * through the list box that it opens. The button itself carries `role="combobox"`.
 */
export function useSelectOnlyCombobox<Value>(options: ComboboxOptions<Value>) {
  const baseId = useId();
  const list = useListState(options);
  const listId = `${baseId}-list`;
  const optionId = (index: number) => `${baseId}-option-${index}`;

  return {
    ...list,
    listId,
    optionId,
    buttonProps: {
      'aria-haspopup': 'listbox' as const,
      'aria-expanded': list.isOpen,
      'aria-controls': listId,
      'aria-activedescendant': list.isOpen ? optionId(list.activeIndex) : undefined,
      onClick: () => (list.isOpen ? list.close() : list.open()),
      onKeyDown: keyHandler(list as ReturnType<typeof useListState>, options.values.length),
    },
  };
}
