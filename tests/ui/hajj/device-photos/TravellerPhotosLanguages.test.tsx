import { render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import AddedPhoto from '@/components/hajj/device-photos/AddedPhoto';
import PhotoSlotHeading from '@/components/hajj/device-photos/PhotoSlotHeading';
import TravellerPhotos from '@/components/hajj/device-photos/TravellerPhotos';
import {
  GuideRegistrationProvider,
  NO_GUIDE_REGISTRATION,
} from '@/components/hajj/guide/GuideRegistrationContext';
import { HajjCopyProvider } from '@/components/hajj/shell/HajjCopy';

import { intlWrapper } from '../../../stubs/intl-wrapper';

import type { EnabledLocale } from '@/lib/i18n/locale-registry';

const mocks = vi.hoisted(() => ({ isPersistent: true }));

vi.mock('@/components/hajj/photo-tool/HajjPhotoTool', () => ({ default: () => null }));
vi.mock('@/hooks/hajj-photo/useDevicePhotos', () => ({
  useDevicePhotos: () => ({
    photos: { 1: { pasfoto: new File(['x'], 'a.png') } },
    isLoaded: true,
    isPersistent: mocks.isPersistent,
    save: vi.fn(),
    removePerson: vi.fn(),
    clear: vi.fn(),
  }),
}));

// Card #703: guide step 2, the photos per person, in Dutch, English and Arabic.

const TEXTS: Record<EnabledLocale, Record<string, string>> = {
  nl: {
    title: 'Foto’s per persoon',
    own: 'Uw eigen foto’s',
    companion: 'Medereiziger 1',
    ownNote: 'Uw aanmelding bij Testreizen verandert hierdoor niet.',
    add: '+ Nog een medereiziger toevoegen',
    clear: 'Foto’s van dit apparaat wissen',
    notKept: 'Deze browser kan de foto’s hier niet bewaren',
    pasfoto: 'Pasfoto',
    added: '✓ Toegevoegd',
  },
  en: {
    title: 'Photos per person',
    own: 'Your own photos',
    companion: 'Co-traveller 1',
    ownNote: 'Your registration with Testreizen does not change because of this.',
    add: '+ Add another co-traveller',
    clear: 'Clear the photos from this device',
    notKept: 'This browser cannot keep the photos here',
    pasfoto: 'Passport photo',
    added: '✓ Added',
  },
  ar: {
    title: 'الصور لكل شخص',
    own: 'صورك الخاصة',
    companion: 'المرافق 1',
    ownNote: 'لا يتغير تسجيلك لدى ⁨Testreizen⁩ بسبب ذلك.',
    add: '+ إضافة مرافق آخر',
    clear: 'مسح الصور من هذا الجهاز',
    notKept: 'لا يستطيع هذا المتصفح الاحتفاظ بالصور هنا',
    pasfoto: 'الصورة الشخصية',
    added: '✓ تمت الإضافة',
  },
};

function textsOf(locale: EnabledLocale) {
  return TEXTS[locale] ?? {};
}

async function renderPhotos(locale: EnabledLocale, informal = false) {
  return render(
    <HajjCopyProvider informal={informal}>
      <GuideRegistrationProvider
        value={{ ...NO_GUIDE_REGISTRATION, registrationNumber: 'HAJJ-1', companionCount: 1 }}
      >
        <TravellerPhotos
          orgSlug="test-org"
          seasonSlug="2027"
          organizationName="Testreizen"
          maxPersons={3}
        />
      </GuideRegistrationProvider>
    </HajjCopyProvider>,
    { wrapper: await intlWrapper(locale) },
  );
}

beforeEach(() => {
  mocks.isPersistent = true;
});

describe('photos per person', () => {
  it.each(['nl', 'en', 'ar'] as const)(
    '%s: writes the headings, the notes and the buttons',
    async (locale) => {
      await renderPhotos(locale);
      const texts = textsOf(locale);

      expect(screen.getByRole('heading', { name: texts.title ?? '' })).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: texts.own ?? '' })).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: texts.companion ?? '' })).toBeInTheDocument();
      expect(screen.getAllByText(texts.ownNote ?? '').length).toBeGreaterThan(0);
      expect(screen.getByRole('button', { name: texts.add ?? '' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: texts.clear ?? '' })).toBeInTheDocument();
    },
  );

  it.each(['nl', 'en', 'ar'] as const)(
    '%s: warns when the browser cannot keep the photos',
    async (locale) => {
      mocks.isPersistent = false;
      await renderPhotos(locale);

      expect(screen.getByText(new RegExp(textsOf(locale).notKept ?? ''))).toHaveAttribute(
        'role',
        'status',
      );
    },
  );

  it('keeps the Celebrity Hajj voice for Dutch and the catalog for English', async () => {
    const view = await renderPhotos('nl', true);
    expect(screen.getByRole('heading', { name: 'Je eigen foto’s' })).toBeInTheDocument();
    view.unmount();

    await renderPhotos('en', true);
    expect(screen.getByRole('heading', { name: 'Your own photos' })).toBeInTheDocument();
  });
});

describe('a slot', () => {
  it.each(['nl', 'en', 'ar'] as const)('%s: names the document and its state', async (locale) => {
    render(
      <>
        <PhotoSlotHeading kind="pasfoto" level="h5" />
        <AddedPhoto fileName="a.png" imageAlt="" previewUrl="blob:a" onReplace={vi.fn()} />
      </>,
      { wrapper: await intlWrapper(locale) },
    );
    const texts = textsOf(locale);

    expect(screen.getByRole('heading', { name: texts.pasfoto ?? '' })).toBeInTheDocument();
    expect(within(screen.getByRole('status')).getByText(texts.added ?? '')).toBeInTheDocument();
  });
});
