'use client';

// The Hajj page of Demo Travel: hero with the registration, the route of steps and the sections under
// it. The site header and footer stand outside it.

import './demo-travel-hajj.css';

import { useEffect } from 'react';

import { whatsappLink } from '@/lib/services/hajj/hajj-step-text';
import { progressCode } from '@/lib/services/hajj-demo-travel/device-link';
import { passportValidUntil } from '@/lib/services/hajj-demo-travel/hajj-days';
import { useDevicePhotos } from '@/hooks/hajj-photo/useDevicePhotos';
import { useHajjForm } from '@/hooks/useHajjForm';
import { useHajjGuide } from '@/hooks/useHajjGuide';

import { HajjHero } from './HajjHero';
import { HajjIcon, HajjIconSprite } from './HajjIcon';
import { HajjRoute, type RouteProps } from './HajjRoute';
import {
  DaysSection,
  DeviceSection,
  FaqSection,
  PriceSection,
  TeamSection,
  TrustSection,
} from './HajjSections';

import type { GuidePhotos } from './team-photos';
import type { HajjPageData, HajjTransport } from '@/lib/services/hajj-demo-travel/hajj-page-types';

interface DemoTravelHajjPageProps {
  data: HajjPageData;
  transport: HajjTransport;
  guidePhotos?: GuidePhotos;
}

function WhatsappBubble({ number }: { number: string | null }) {
  const url = whatsappLink(number);
  if (!url) {
    return null;
  }
  return (
    <a
      className="h-wa"
      href={url}
      target="_blank"
      rel="noopener"
      aria-label="Stuur ons een bericht via WhatsApp"
      data-hajj-event="whatsapp_click"
      data-hajj-target="floating"
    >
      <HajjIcon name="wa" />
    </a>
  );
}

type StepsSectionProps = RouteProps & { transport: HajjTransport };

function StepsSection({ transport, ...route }: StepsSectionProps) {
  const { data, guide } = route;
  return (
    <section className="section container" id="stappen" aria-labelledby="guide-title">
      <div className="section-head">
        <h2 className="h2" id="guide-title">
          {data.guideTitle}
        </h2>
        <p className="lead">{data.guideIntro}</p>
      </div>
      {data.features.device && (
        <DeviceSection
          onSend={(email) =>
            transport.sendDeviceLink(email, progressCode(data.steps, guide.progress))
          }
        />
      )}
      <HajjRoute {...route} />
    </section>
  );
}

export function DemoTravelHajjPage({ data, transport, guidePhotos }: DemoTravelHajjPageProps) {
  const { features } = data;
  const guide = useHajjGuide(data, (type, stepKey) => transport.track?.(type, { stepKey }));
  const form = useHajjForm({
    data,
    transport,
    onRegistered: (registration) => {
      transport.track?.('registration_sent');
      guide.registered(registration);
    },
  });
  const devicePhotos = useDevicePhotos(data);
  const currentStep = guide.progress.current;
  useEffect(
    () => transport.track?.('step_view', { stepKey: currentStep }),
    [transport, currentStep],
  );
  const shared = { data, guide, devicePhotos };
  return (
    <>
      <HajjIconSprite />
      <HajjHero
        {...shared}
        form={form}
        transport={transport}
        validUntilMinimum={passportValidUntil(data.hijriYear)}
      />
      <StepsSection {...shared} sent={form.sent} transport={transport} />
      {features.dates && <DaysSection hijriYear={data.hijriYear} />}
      <TrustSection trust={data.trust} />
      {features.team && data.team.guides.length > 0 && <TeamSection team={data.team} photos={guidePhotos} />}
      <PriceSection data={data} transport={transport} />
      <FaqSection data={data} transport={transport} />
      <WhatsappBubble number={data.whatsappNumber} />
    </>
  );
}
