'use client';

// The sections under the route: the days, the help, the guides, the prices and the questions.

import { hajjDaysOf } from '@/lib/services/hajj-demo-travel/hajj-days';

import { HajjIcon } from './HajjIcon';
import { MailForm } from './MailForm';
import { CommunityButton } from './RegistrationNotices';

import type { HajjPageData, HajjTransport } from '@/lib/services/hajj-demo-travel/hajj-page-types';

export function DeviceSection({
  onSend,
}: {
  onSend: (email: string) => ReturnType<HajjTransport['followPrices']>;
}) {
  return (
    <div className="x-device">
      <div>
        <h3 className="h3">Verder op een ander apparaat?</h3>
        <p className="text-muted">
          Wij mailen je een link. Daarmee ga je op je telefoon of computer verder waar je was. Je
          paspoortnummer en foto’s gaan niet mee.
        </p>
      </div>
      <div>
        <MailForm
          id="x-device-mail"
          buttonLabel="Stuur mij de link"
          buttonClassName="btn btn--secondary"
          sentText="Kijk in je mail en open de link op het andere apparaat."
          onSend={onSend}
        />
      </div>
    </div>
  );
}

export function DaysSection({
  hijriYear,
  customDays,
}: {
  hijriYear: number;
  customDays: HajjPageData['days'];
}) {
  const { year, days } = hajjDaysOf(
    hijriYear,
    customDays?.map((day) => [day.place, day.text] as const) ?? null,
  );
  return (
    <section className="section x-days container" aria-labelledby="days-title">
      <div className="section-head">
        <h2 className="h2" id="days-title">
          De dagen van de hadj
        </h2>
        <p className="lead">
          {year ? `Verwachte data voor ${year}. ` : ''}
          De maanwaarneming bepaalt de precieze dag, dus het kan een dag schelen.
        </p>
      </div>
      <ol>
        {days.map((day) => (
          <li key={day.hijri}>
            {day.date && <p className="x-days__d">{day.date}</p>}
            <p className="x-days__h">{day.hijri}</p>
            <h3 className="h3">{day.place}</h3>
            <p className="x-days__t">{day.text}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

export function TrustSection({ trust }: { trust: HajjPageData['trust'] }) {
  return (
    <section className="section d-trust container" aria-labelledby="trust-title">
      <div className="section-head">
        <h2 className="h2" id="trust-title">
          {trust.title}
        </h2>
        <p className="lead">{trust.intro}</p>
      </div>
      <ul className="quad">
        {trust.items.map((item) => (
          <li key={item.title}>
            <h3 className="h3">{item.title}</h3>
            <p>{item.text}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Silhouette() {
  return (
    <svg viewBox="0 0 120 120" aria-hidden="true">
      <path d="M16 120c0-30 20-42 44-42s44 12 44 42z" fill="currentColor" />
      <circle cx="60" cy="46" r="25" fill="currentColor" />
    </svg>
  );
}

type Team = HajjPageData['team'];

function GuideList({ guides }: { guides: Team['guides'] }) {
  return (
    <ul className="x-team__p">
      {guides.map((member, index) => (
        <li key={`${member.name}-${index}`}>
          <div className="x-team__f">
            {member.photo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={member.photo} alt={member.name} loading="lazy" />
            ) : (
              <Silhouette />
            )}
          </div>
          <h3 className="h3">{member.name}</h3>
          <p className="x-team__r">{member.role}</p>
          <p className="text-muted">{member.text}</p>
          {member.languages && <p className="text-small">{`Spreekt: ${member.languages}`}</p>}
        </li>
      ))}
    </ul>
  );
}

function ReviewList({ reviews }: { reviews: Team['reviews'] }) {
  return reviews.map((review, index) => (
    <figure key={index}>
      <blockquote>{review.quote}</blockquote>
      <figcaption>{review.author}</figcaption>
    </figure>
  ));
}

// Without guides the reviews are the section, under their own title.
function ReviewsOnly({ reviews }: { reviews: Team['reviews'] }) {
  return (
    <section className="section x-team container" aria-labelledby="team-title">
      <div className="section-head">
        <h2 className="h2" id="team-title">
          Ervaringen van pelgrims
        </h2>
      </div>
      <div className="x-team__q">
        <ReviewList reviews={reviews} />
      </div>
    </section>
  );
}

export function TeamSection({ team }: { team: Team }) {
  if (team.guides.length === 0) {
    return team.reviews.length > 0 ? <ReviewsOnly reviews={team.reviews} /> : null;
  }
  return (
    <section className="section x-team container" aria-labelledby="team-title">
      <div className="section-head">
        <h2 className="h2" id="team-title">
          Je begeleiders
        </h2>
        <p className="lead">Deze mensen reizen met je mee.</p>
      </div>
      <GuideList guides={team.guides} />
      {team.reviews.length > 0 && (
        <div className="x-team__q">
          <h3 className="h3">Ervaringen van pelgrims</h3>
          <ReviewList reviews={team.reviews} />
        </div>
      )}
    </section>
  );
}

function Ornament() {
  return (
    <svg className="ornament" viewBox="56 22 88 130" aria-hidden="true" focusable="false">
      <path d="M 62 152 L 62 96 A 38 38 0 0 1 138 96 L 138 152" />
      <path d="M 74 152 L 74 96 A 26 26 0 0 1 126 96 L 126 152" />
      <path d="M 86 152 L 86 96 A 14 14 0 0 1 114 96 L 114 152" />
    </svg>
  );
}

export function PriceSection(props: { data: HajjPageData; transport: HajjTransport }) {
  const { data, transport } = props;
  return (
    <section className="section container">
      <div className="cta-panel panel">
        <div className="cta-panel__text">
          <h2 className="h2">{data.price.title}</h2>
          <p>{data.price.text}</p>
        </div>
        <CommunityButton url={data.communityUrl} className="btn btn--primary btn--lg" />
        <Ornament />
        {data.features.updates && (
          <div className="x-news">
            <div>
              <p>
                <strong>Nog niet aanmelden, wel op de hoogte blijven?</strong>
              </p>
              <p>Je krijgt één e-mail zodra de prijzen bekend zijn.</p>
            </div>
            <div>
              <MailForm
                id="x-news-mail"
                buttonLabel="Houd mij op de hoogte"
                buttonClassName="btn btn--primary"
                sentText="Gelukt. Wij mailen je zodra de prijzen bekend zijn."
                onSend={transport.followPrices}
              />
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

export function FaqSection({ data, transport }: { data: HajjPageData; transport: HajjTransport }) {
  return (
    <section className="section h-faq container" aria-labelledby="faq-title">
      <div className="h-faq__head">
        <h2 className="h2" id="faq-title">
          Veelgestelde vragen
        </h2>
      </div>
      <div className="faq">
        {data.faq.map(({ question, answer }, index) => (
          <details
            className="faq__item"
            name="faq"
            key={question}
            onToggle={(event) =>
              event.currentTarget.open &&
              transport.track?.('faq_open', { target: String(index + 1) })
            }
          >
            <summary className="faq__summary">
              {question}
              <HajjIcon name="chevron-down" />
            </summary>
            <div className="faq__answer">
              <p>{answer}</p>
            </div>
          </details>
        ))}
      </div>
    </section>
  );
}
