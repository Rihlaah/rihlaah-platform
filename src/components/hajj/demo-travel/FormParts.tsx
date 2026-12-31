'use client';

// The three parts of the registration form: the details, the photos with the extra questions, and the
// check before sending.

import { missingPhotosKey, unsentPhotosOf } from '@/lib/hajj-photo/unsent-photos';
import { NATIONALITIES, partOf, RELATIONS } from '@/lib/services/hajj-demo-travel/hajj-form-values';
import { PHOTO_NOT_SENT_SUMMARY } from '@/lib/services/hajj-demo-travel/photo-texts';

import { CustomQuestions } from './CustomQuestions';
import {
  CheckField,
  ChoiceField,
  FieldError,
  SelectField,
  TextField,
  useFormController,
} from './FormFields';
import { HajjIcon } from './HajjIcon';
import { PhotoBlock } from './PhotoBlock';
import { PhotoSlot } from './PhotoSlot';

import type { DevicePhotosController } from '@/hooks/hajj-photo/useDevicePhotos';
import type { NusukPhotoKind } from '@/lib/hajj-photo/nusuk-photo-rules';
import type {
  HajjFieldKey,
  HajjFormValues,
} from '@/lib/services/hajj-demo-travel/hajj-form-values';
import type { HajjPageData, HajjTransport } from '@/lib/services/hajj-demo-travel/hajj-page-types';

interface PartProps {
  data: HajjPageData;
  isOther: boolean;
}

function MailAndPhone() {
  return (
    <>
      <TextField
        name="email"
        label="E-mailadres"
        placeholder="Voer je e-mailadres in"
        type="email"
        autoComplete="email"
      />
      <TextField
        name="phone"
        label="Telefoonnummer"
        placeholder="Voer je telefoonnummer in"
        type="tel"
        autoComplete="tel"
      />
    </>
  );
}

function WhoSections({ isOther }: { isOther: boolean }) {
  return (
    <>
      <section className="h-sec" data-in="0">
        <h4 className="h-sec__title">Voor wie is de aanmelding?</h4>
        <ChoiceField
          name="who"
          legend={<span className="visually-hidden">Voor wie is de aanmelding?</span>}
          options={[
            ['self', 'Voor mijzelf'],
            ['other', 'Voor iemand anders'],
          ]}
        />
      </section>
      {isOther && (
        <section className="h-sec" data-in="0">
          <h4 className="h-sec__title">Je contactgegevens</h4>
          <p className="h-hint h-hint--top">
            Je reist zelf niet mee. Wij nemen contact op met jou, niet met de reiziger.
          </p>
          <div className="form-grid">
            <TextField
              name="contact_name"
              label="Je naam"
              placeholder="Voer je naam in"
              autoComplete="name"
            />
            <SelectField
              name="relation"
              label="De reiziger is mijn"
              options={RELATIONS.map((relation) => [relation, relation])}
            />
            <MailAndPhone />
          </div>
        </section>
      )}
    </>
  );
}

function CompanionStepper({ data, isOther }: PartProps) {
  const { values, change } = useFormController();
  return (
    <div className="field-group h-mates">
      <div className="h-mates__row">
        <span className="h-mates__label" id="mates-l">
          Aantal medereizigers
        </span>
        <div className="stepper" role="group" aria-labelledby="mates-l">
          <button
            type="button"
            className="stepper__btn"
            aria-label="Eén medereiziger minder"
            disabled={values.mates <= 0}
            onClick={() => change('mates', values.mates - 1)}
          >
            <HajjIcon name="minus" />
          </button>
          <output className="stepper__value" aria-live="polite">
            {values.mates}
          </output>
          <button
            type="button"
            className="stepper__btn"
            aria-label="Eén medereiziger meer"
            disabled={values.mates >= data.maxCompanions}
            onClick={() => change('mates', values.mates + 1)}
          >
            <HajjIcon name="plus" />
          </button>
        </div>
      </div>
      <p className="h-hint">
        {isOther
          ? 'Hoeveel mensen reizen met deze persoon mee? Hun gegevens lever je later aan.'
          : 'Met hoeveel personen reis je mee, jezelf niet meegeteld? Alleen het aantal: de gegevens van je medereizigers lever je later aan. Je ontvangt hierover een e-mail.'}
      </p>
    </div>
  );
}

function NameAndGender() {
  return (
    <>
      <TextField
        name="first_name"
        label="Voornaam"
        placeholder="Voer je voornaam in"
        autoComplete="given-name"
      />
      <TextField
        name="last_name"
        label="Achternaam"
        placeholder="Voer je achternaam in"
        autoComplete="family-name"
      />
      <ChoiceField
        name="gender"
        legend="Geslacht"
        options={[
          ['male', 'Man'],
          ['female', 'Vrouw'],
        ]}
      />
    </>
  );
}

export function DetailsPart({ data, isOther }: PartProps) {
  const { part } = useFormController();
  return (
    <>
      {data.features.other && <WhoSections isOther={isOther} />}
      <section className="h-sec" data-part="0" hidden={part !== 0}>
        <h4 className="h-sec__title">{isOther ? 'Gegevens van de reiziger' : 'Je gegevens'}</h4>
        <p className="h-hint h-hint--top">
          {isOther
            ? 'Vul de naam in zoals in het paspoort van de reiziger.'
            : 'Vul je naam in zoals in je paspoort. Alle vragen zijn verplicht, tenzij er optioneel staat.'}
        </p>
        <div className="form-grid">
          <NameAndGender />
          {!isOther && <MailAndPhone />}
          <TextField
            name="passport"
            label="Paspoortnummer"
            placeholder="Voer je paspoortnummer in"
            autoComplete="off"
            hint={
              isOther
                ? 'Zoals het in het paspoort van de reiziger staat.'
                : 'Zoals het in je paspoort staat.'
            }
          />
          {data.maxCompanions > 0 && <CompanionStepper data={data} isOther={isOther} />}
        </div>
      </section>
    </>
  );
}

function FormPhoto(props: {
  kind: NusukPhotoKind;
  field: 'photo_path' | 'passport_path';
  data: HajjPageData;
  devicePhotos: DevicePhotosController;
  transport: HajjTransport;
}) {
  const { kind, field, data, devicePhotos, transport } = props;
  const { values, errors, takePhoto, isAnother, visitFiles, photoSteps } = useFormController();
  const copies = isAnother ? visitFiles : devicePhotos.photos[0];
  if (data.requirements[kind] === 'hidden') {
    return null;
  }
  return (
    <PhotoSlot
      field={field}
      kind={kind}
      // Card #861: the block around the slots says they are optional.
      isOptional={false}
      isReady={!!values[field]}
      file={copies?.[kind] ?? null}
      error={errors[field]}
      isNotSent={unsentPhotosOf(values).includes(field)}
      onUse={(file) => takePhoto(kind, file)}
      onStepChange={photoSteps[kind]}
      onOpen={() => transport.track?.('photo_tool_open', { target: kind })}
    />
  );
}

/** The passport must stay valid until six months after the Hajj. */
function needsNewPassport(validUntil: string, lastDay: string | null): boolean {
  return !!validUntil && !!lastDay && validUntil < lastDay;
}

type Asks = (question: HajjPageData['features']['questions'][number]) => boolean;

function ChoiceQuestions({ asks }: { asks: Asks }) {
  return (
    <>
      {asks('nusuk') && (
        <ChoiceField
          name="nusuk"
          legend="Heb je al een Nusuk-account?"
          options={[
            ['no', 'Nee'],
            ['yes', 'Ja'],
            ['busy', 'Aanvraag loopt'],
          ]}
        />
      )}
      {asks('wheelchair') && (
        <ChoiceField
          name="wheelchair"
          legend="Heb je een rolstoel nodig?"
          options={[
            ['no', 'Nee'],
            ['far', 'Lange afstanden'],
            ['always', 'Altijd'],
          ]}
        />
      )}
      {asks('nationality') && (
        <SelectField name="nationality" label="Nationaliteit" options={NATIONALITIES} />
      )}
    </>
  );
}

function PassportValidity({ validUntilMinimum }: { validUntilMinimum: string | null }) {
  const { values } = useFormController();
  return (
    <TextField name="valid_until" label="Paspoort geldig tot" type="date">
      {needsNewPassport(values.valid_until, validUntilMinimum) && (
        <p className="notice" id="x-valid">
          <HajjIcon name="info" />
          <span>
            Je paspoort moet na aankomst nog 6 maanden geldig zijn. Vraag op tijd een nieuw paspoort
            aan.
          </span>
        </p>
      )}
    </TextField>
  );
}

function ExtraQuestions(props: { data: HajjPageData; validUntilMinimum: string | null }) {
  const asks: Asks = (question) => props.data.features.questions.includes(question);
  return (
    <section className="h-sec" data-in="1">
      <h4 className="h-sec__title">Extra vragen</h4>
      <p className="h-hint h-hint--top">
        Deze vragen zijn optioneel. Met je antwoorden kunnen wij je beter helpen.
      </p>
      <div className="form-grid">
        <ChoiceQuestions asks={asks} />
        {asks('valid_until') && <PassportValidity validUntilMinimum={props.validUntilMinimum} />}
      </div>
      {asks('call_me') && (
        <div data-f="call_me">
          <CheckField name="call_me">
            Ik wil iets bespreken over mijn gezondheid. Bel mij daarover.
          </CheckField>
          <p className="h-hint">
            Schrijf hier geen medische gegevens op. Wij bespreken dit liever telefonisch.
          </p>
        </div>
      )}
    </section>
  );
}

type PhotosProps = PartProps & {
  devicePhotos: DevicePhotosController;
  transport: HajjTransport;
};

/** The optional pasfoto and passport copy, as far as the season asks them. */
function Photos({ data, isOther, devicePhotos, transport }: PhotosProps) {
  const shared = { data, devicePhotos, transport };
  const asked = Object.values(data.requirements).filter((requirement) => requirement !== 'hidden');
  if (!asked.length) {
    return null;
  }
  return (
    <PhotoBlock isOther={isOther}>
      <div className="h-photos">
        <FormPhoto kind="pasfoto" field="photo_path" {...shared} />
        <FormPhoto kind="passport" field="passport_path" {...shared} />
      </div>
      {asked.length > 1 && <p className="h-hint">Je mag ook één van de twee doen.</p>}
    </PhotoBlock>
  );
}

export function PhotosPart(props: PhotosProps & { validUntilMinimum: string | null }) {
  const { validUntilMinimum, ...photos } = props;
  const { data } = photos;
  const { part } = useFormController();
  return (
    <>
      <section className="h-sec" data-part="1" hidden={part !== 1}>
        <Photos {...photos} />
      </section>
      {data.features.questions.length > 0 && (
        <ExtraQuestions data={data} validUntilMinimum={validUntilMinimum} />
      )}
      {data.customQuestions.length > 0 && <CustomQuestions questions={data.customQuestions} />}
    </>
  );
}

function photoSummary(paths: HajjFormValues): string {
  const notSent = missingPhotosKey(unsentPhotosOf(paths));
  if (notSent) {
    const added = [
      paths.photo_path && 'Pasfoto toegevoegd',
      paths.passport_path && 'Paspoortkopie toegevoegd',
    ];
    return [...added, PHOTO_NOT_SENT_SUMMARY[notSent]].filter(Boolean).join('. ');
  }
  if (paths.photo_path && paths.passport_path) {
    return 'Pasfoto en paspoortkopie toegevoegd';
  }
  if (paths.photo_path) {
    return 'Pasfoto toegevoegd';
  }
  return paths.passport_path ? 'Paspoortkopie toegevoegd' : 'Nog niet toegevoegd';
}

function answerText(answer: string | boolean | undefined): string {
  if (typeof answer === 'boolean') {
    return answer ? 'Ja' : 'Nee';
  }
  return answer?.trim() || 'Niet beantwoord';
}

function customRows(
  values: HajjFormValues,
  questions: HajjPageData['customQuestions'],
): [string, string, HajjFieldKey][] {
  return questions.map((question) => [
    question.label,
    answerText(values.custom[question.id]),
    'custom',
  ]);
}

function CheckList({ isOther, data }: { isOther: boolean; data: HajjPageData }) {
  const { values, setPart } = useFormController();
  const rows: [string, string, HajjFieldKey][] = [
    ['Naam', `${values.first_name} ${values.last_name}`, 'first_name'],
    ['E-mailadres', values.email, 'email'],
    ['Telefoonnummer', values.phone, 'phone'],
    ['Paspoortnummer', values.passport, 'passport'],
    ['Medereizigers', String(values.mates), 'first_name'],
    ['Foto’s', photoSummary(values), 'photo_path'],
    ...customRows(values, data.customQuestions),
  ];
  if (isOther) {
    rows.unshift(['Contactpersoon', values.contact_name, 'contact_name']);
  }
  return (
    <dl className="h-check">
      {rows.map(([label, value, field]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
          <dd>
            <button
              type="button"
              className="btn-text btn-text--sm"
              aria-label={`${label} wijzigen`}
              onClick={() => setPart(partOf(field))}
            >
              Wijzig
            </button>
          </dd>
        </div>
      ))}
    </dl>
  );
}

function NewsChoices() {
  return (
    <fieldset className="fieldset x-news-form">
      <legend className="fieldset__legend">
        Wil je bericht als de prijzen bekend zijn? <span className="opt">(optioneel)</span>
      </legend>
      <CheckField name="news_mail">Ja, per e-mail</CheckField>
      <CheckField name="news_wa">Ja, via WhatsApp</CheckField>
      <p className="h-hint">Je kunt je altijd weer afmelden.</p>
    </fieldset>
  );
}

export function CheckPart({ data, isOther }: PartProps) {
  const { part, errors, isSending } = useFormController();
  return (
    <section className="h-sec" data-part="2" hidden={part !== 2}>
      <h4 className="h-sec__title">Controle</h4>
      {part === 2 && <CheckList isOther={isOther} data={data} />}
      {data.features.updates && <NewsChoices />}
      <div>
        <CheckField name="consent">
          Ik geef Demo Travel toestemming om deze gegevens en foto’s te gebruiken voor mijn
          aanmelding voor de hadj. Lees het{' '}
          <a className="h-a" href={data.privacyUrl} target="_blank" rel="noopener">
            privacybeleid
          </a>
          .
        </CheckField>
        <FieldError id="e-consent" message={errors.consent} />
      </div>
      <div className="h-send">
        <button
          className="btn btn--primary btn--lg"
          type="submit"
          disabled={isSending || data.isPreview}
        >
          {isSending ? 'Bezig met versturen…' : 'Aanmelding versturen'}
        </button>
        {Object.values(data.requirements).some((requirement) => requirement !== 'hidden') && (
          <p className="h-hint">Je kunt je ook zonder foto’s aanmelden.</p>
        )}
        {data.isPreview && (
          <p className="h-hint">
            Dit is een voorbeeld: versturen kan pas als het seizoen is gepubliceerd.
          </p>
        )}
        <p className="h-hint h-lock">
          <HajjIcon name="lock" />
          <span>Gratis en vrijblijvend. Je boekt hiermee nog geen reis.</span>
        </p>
      </div>
    </section>
  );
}
