'use client';

// Demo Travel checkout template: the frame of the checkout. Trip tile, step control, the step content,
// the summary panel and, below 1024px, a sticky action bar whose total opens the summary as a bottom sheet.
// Not related to the Celebrity Holidays Hadj `CelebrityHolidaysHadj*` files under templates/.

import { type KeyboardEvent, type ReactNode, useEffect, useRef, useState } from 'react';

import { Icon } from './DemoTravelsIcons';
import DemoTravelsStepNav from './DemoTravelsStepNav';

import type { SummaryVariant } from './DemoTravelsSummary';

export const BOOKING_FORM_ID = 'booking-form';

export interface ActionBarModel {
  // The running total, or a dash while nothing is priced.
  amount: string;
  hint: string | null;
  label: string;
  disabled: boolean;
  // Step 1 continues; step 2 submits the booking form.
  submit: boolean;
  onAction: () => void;
}

interface CheckoutLayoutProps {
  head: ReactNode;
  step: 1 | 2;
  onBack: () => void;
  stepOne: ReactNode;
  stepTwo: ReactNode;
  // The summary exists twice (page and sheet), rendered from one function.
  renderSummary: (variant: SummaryVariant) => ReactNode;
  bar: ActionBarModel;
  onSubmit: () => void;
}

const FOCUSABLE = 'button, input, a[href]';

function trapFocus(event: KeyboardEvent, container: HTMLElement | null) {
  const focusable = Array.from(container?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? []).filter(
    (node) => !(node as HTMLButtonElement).disabled && node.offsetParent !== null,
  );
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  if (!first || !last) {
    return;
  }
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
}

function ActionBarButton({ bar }: { bar: ActionBarModel }) {
  if (bar.submit) {
    return (
      <button
        className="btn btn--primary btn--lg"
        type="submit"
        form={BOOKING_FORM_ID}
        disabled={bar.disabled}
      >
        {bar.label}
      </button>
    );
  }
  return (
    <button
      className="btn btn--primary btn--lg"
      type="button"
      disabled={bar.disabled}
      onClick={bar.onAction}
    >
      {bar.label}
    </button>
  );
}

function TotalButtonLabel({ amount }: { amount: string }) {
  return (
    <>
      <span className="action-bar__label">
        <span>Totaal</span>
        <Icon name="chevron-up" />
      </span>
      <span className="action-bar__amount">{amount}</span>
      <span className="visually-hidden">Uw selectie bekijken</span>
    </>
  );
}

function ActionBar(props: { bar: ActionBarModel; step: 1 | 2; totalButton: ReactNode }) {
  return (
    <div className="action-bar">
      {props.step === 1 && props.bar.hint && (
        <p className="action-bar__hint" aria-hidden="true">
          {props.bar.hint}
        </p>
      )}
      <div className="action-bar__row">
        {props.totalButton}
        <ActionBarButton bar={props.bar} />
      </div>
    </div>
  );
}

function SheetCloseButton({ onClose }: { onClose: () => void }) {
  return (
    <>
      <div className="sheet__handle" aria-hidden="true" />
      <button
        className="icon-btn sheet__close"
        type="button"
        aria-label="Sluiten"
        onClick={onClose}
      >
        <Icon name="close" />
      </button>
    </>
  );
}

function focusSheetClose(panel: HTMLElement | null) {
  panel?.querySelector<HTMLElement>('.sheet__close')?.focus();
}

// Escape closes the sheet; Tab stays inside it.
function handleSheetKey(event: KeyboardEvent, close: () => void, panel: HTMLElement | null) {
  if (event.key === 'Escape') {
    close();
  }
  if (event.key === 'Tab') {
    trapFocus(event, panel);
  }
}

function SheetFrame(props: {
  isOpen: boolean;
  onKeyDown: (event: KeyboardEvent) => void;
  backdrop: ReactNode;
  panel: ReactNode;
}) {
  return (
    <div
      className={props.isOpen ? 'sheet is-open' : 'sheet'}
      id="summary-sheet"
      role="dialog"
      aria-modal="true"
      aria-label="Uw selectie"
      onKeyDown={props.onKeyDown}
    >
      {props.backdrop}
      {props.panel}
    </div>
  );
}

// The sticky action bar and the summary bottom sheet its total opens. The sheet closes by itself
// when the step changes.
function ActionBarWithSheet(props: {
  bar: ActionBarModel;
  step: 1 | 2;
  renderSummary: (variant: SummaryVariant) => ReactNode;
}) {
  const { step } = props;
  const [openForStep, setOpenForStep] = useState<number | null>(null);
  const openerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const isOpen = openForStep === step;

  useEffect(() => {
    if (isOpen) {
      focusSheetClose(panelRef.current);
    }
  }, [isOpen]);

  function close() {
    setOpenForStep(null);
    openerRef.current?.focus();
  }

  const handleKeyDown = (event: KeyboardEvent) => handleSheetKey(event, close, panelRef.current);

  const totalButton = (
    <button
      className="action-bar__total"
      type="button"
      ref={openerRef}
      aria-expanded={isOpen}
      aria-controls="summary-sheet"
      onClick={() => setOpenForStep(step)}
    >
      <TotalButtonLabel amount={props.bar.amount} />
    </button>
  );
  const panel = (
    <div className="sheet__panel panel" ref={panelRef}>
      <SheetCloseButton onClose={close} />
      {props.renderSummary('sheet')}
    </div>
  );

  return (
    <>
      <ActionBar bar={props.bar} step={step} totalButton={totalButton} />
      <SheetFrame
        isOpen={isOpen}
        onKeyDown={handleKeyDown}
        backdrop={<div className="sheet__backdrop" onClick={close} />}
        panel={panel}
      />
    </>
  );
}

function StepTwoView(props: CheckoutLayoutProps) {
  return (
    <div className="stack" data-step-view="2">
      <button className="btn-text back-link" type="button" onClick={props.onBack}>
        <Icon name="chevron-left" />
        <span>Terug naar overzicht</span>
      </button>
      <form
        className="stack"
        id={BOOKING_FORM_ID}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          props.onSubmit();
        }}
      >
        {props.stepTwo}
      </form>
    </div>
  );
}

export default function DemoTravelsCheckoutLayout(props: CheckoutLayoutProps) {
  const { step } = props;
  return (
    <div className="checkout container" data-step={step}>
      <div className="checkout__grid">
        <div className="checkout__head">{props.head}</div>
        <div className="checkout__steps">
          <DemoTravelsStepNav step={step} onBack={props.onBack} />
        </div>
        <div className="checkout__main">
          {step === 1 ? (
            <div className="stack" data-step-view="1">
              {props.stepOne}
            </div>
          ) : (
            <StepTwoView {...props} />
          )}
        </div>
        {props.renderSummary('page')}
      </div>
      <ActionBarWithSheet bar={props.bar} step={step} renderSummary={props.renderSummary} />
    </div>
  );
}
