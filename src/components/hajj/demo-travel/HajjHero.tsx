'use client';

// The top of the page: the photo with the title, and one card that is the menu "Waar ben je nu?",
// the registration form, or the confirmation.

import Image from 'next/image';

import { WHERE_AM_I_CHOICES } from '@/lib/services/hajj/guide-state';

import { HajjIcon } from './HajjIcon';
import { RegistrationForm } from './RegistrationForm';
import { AnotherButton, CommunityButton, Confirmation, StateNotice } from './RegistrationNotices';

import type { DevicePhotosController } from '@/hooks/hajj-photo/useDevicePhotos';
import type { HajjFormController } from '@/hooks/useHajjForm';
import type { HajjGuideController } from '@/hooks/useHajjGuide';
import type { HajjPageData, HajjTransport } from '@/lib/services/hajj-demo-travel/hajj-page-types';

const WHERE_LABELS = [
  'Ik begin net',
  'Ik heb al een Nusuk-account',
  'Mijn aanvraag is goedgekeurd',
];
const WHY_ICONS = ['gift', 'steps', 'camera', 'chat'];

interface HajjHeroProps {
  data: HajjPageData;
  guide: HajjGuideController;
  form: HajjFormController;
  transport: HajjTransport;
  devicePhotos: DevicePhotosController;
  validUntilMinimum: string | null;
}

function WhereMenu({ data, guide }: Pick<HajjHeroProps, 'data' | 'guide'>) {
  const choices = WHERE_AM_I_CHOICES.map(({ stepKey }, index) => ({
    stepKey,
    label: WHERE_LABELS[index],
    step: data.steps.find((step) => step.key === stepKey),
  }));
  return (
    <div className="h-where h-where--list">
      <p className="h-where__title" id="where-t">
        Waar ben je nu?
      </p>
      <div role="group" aria-labelledby="where-t">
        {choices.map(
          ({ stepKey, label, step }, index) =>
            step && (
              <button
                key={stepKey}
                type="button"
                aria-pressed={guide.progress.returnStepKey === stepKey}
                onClick={() => guide.chooseWhere(stepKey)}
              >
                <span className="h-where__l">{label}</span>
                <span className="h-where__h">
                  {index === 0 ? `Start bij stap ${step.number}` : `Ga naar stap ${step.number}`}
                </span>
                <HajjIcon name="chevron-right" />
              </button>
            ),
        )}
      </div>
    </div>
  );
}

function BackButton({ guide, isAnother }: { guide: HajjGuideController; isAnother: boolean }) {
  return (
    <button
      type="button"
      className={isAnother ? 'btn-text h-dcard__back' : 'btn-text btn-text--sm h-dcard__back'}
      onClick={() => void guide.leaveForm()}
    >
      <HajjIcon name="chevron-left" />
      {isAnother ? 'Terug naar mijn aanmelding' : 'Waar ben je nu?'}
    </button>
  );
}

function FormCard(props: HajjHeroProps) {
  const { data, guide, form } = props;
  const { isAnother } = form;
  return (
    <>
      <BackButton guide={guide} isAnother={isAnother} />
      <div className="h-cardhead">
        <h2 className="h3" tabIndex={-1} data-card-title>
          {isAnother ? 'Nog iemand aanmelden' : data.steps[0]?.title}
        </h2>
        <p className="text-muted">De vooraanmelding is gratis en je zit nergens aan vast.</p>
      </div>
      <RegistrationForm {...props} />
      {!isAnother && (
        <div className="h-cardfoot">
          <button type="button" className="btn-text" onClick={guide.alreadyRegistered}>
            Ik heb mij al bij jullie aangemeld
          </button>
        </div>
      )}
    </>
  );
}

function DoneCard({ data, guide }: Pick<HajjHeroProps, 'data' | 'guide'>) {
  const { current, registrationNumber, earlierRegistrationNumbers } = guide.progress;
  const step = data.steps.find(({ key }) => key === current);
  return (
    <>
      <Confirmation
        number={registrationNumber ?? ''}
        earlier={earlierRegistrationNumbers}
        missingPhotos={guide.progress.missingPhotos}
      />
      <button
        type="button"
        className="btn btn--primary btn--lg"
        onClick={() => guide.moveTo({ type: 'goto', stepKey: current })}
      >
        {`Verder met stap ${step?.number ?? 1}`}
      </button>
      <AnotherButton guide={guide} />
    </>
  );
}

function HeroCard(props: HajjHeroProps) {
  const { heroMode } = props.guide;
  return (
    <div
      data-hero-card
      className={heroMode === 'menu' ? 'h-bhero__chip panel' : `h-dcard is-${heroMode}`}
    >
      {heroMode === 'menu' && <WhereMenu {...props} />}
      {heroMode === 'form' && <FormCard {...props} />}
      {heroMode === 'done' && <DoneCard {...props} />}
    </div>
  );
}

function WhyList({ trust }: { trust: HajjPageData['trust'] }) {
  return (
    <div className="ways h-why">
      <h2 className="h3">{trust.title}</h2>
      <ul>
        {trust.items.map((item, index) => (
          <li key={item.title}>
            <HajjIcon name={WHY_ICONS[index] ?? 'check'} className="h-why__icon" />
            <div>
              <h3>{item.subtitle ?? item.title}</h3>
              <p>{item.text}</p>
            </div>
          </li>
        ))}
      </ul>
      <p className="text-muted">
        Aanmelden is gratis en verplicht je tot niets. Loop je ergens op vast, dan denken wij met je
        mee.
      </p>
    </div>
  );
}

export function HajjHero(props: HajjHeroProps) {
  const { data, guide } = props;
  const isOpen = data.state === 'open';
  return (
    <section className="h-bhero h-dhero container" id="aanmelden" data-mode={guide.heroMode}>
      <div className="photo">
        <Image
          src={data.images.hero}
          alt="Mekka bij zonsondergang, met de klokkentoren naast de Haram"
          width={1600}
          height={1000}
          unoptimized
          priority
          style={{ objectPosition: '30% 42%' }}
        />
      </div>
      <div className="h-bhero__text">
        <p className="chip chip--glass">{`${data.label} · ${data.hijriYear} AH`}</p>
        <h1 className="h1">{data.heroTitle}</h1>
        <p className="lead">{data.heroIntro}</p>
        <div className="actions">
          {isOpen && (
            <a
              className="btn btn--primary btn--lg"
              href="#aanmelden"
              data-act="register"
              data-hajj-event="hero_click"
              data-hajj-target="register"
              onClick={(event) => {
                event.preventDefault();
                void guide.openForm();
              }}
            >
              Aanmelden
            </a>
          )}
          <CommunityButton url={data.communityUrl} className="btn btn--secondary" />
        </div>
        {!isOpen && (
          <div data-notice>
            <StateNotice data={data} />
          </div>
        )}
      </div>
      <HeroCard {...props} />
      <WhyList trust={data.trust} />
    </section>
  );
}
