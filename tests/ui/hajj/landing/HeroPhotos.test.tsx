import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { CHH_HAJJ_PHOTOS } from '@/components/booking/templates/CelebrityHolidaysHadjTheme';
import HeroPhotos from '@/components/hajj/landing/HeroPhotos';

// The hero of celebrityhajj.nl: seven photos on three tiles, one tile changes every five seconds.

const START_ALTS = [
  'Onze reisbegeleider geeft uitleg aan een groep pelgrims',
  'Pelgrim in ihram-kleding in de Masjid al-Haram, met de Kaaba op de achtergrond',
  'Lachende pelgrim in ihram-kleding op een avond in Mekka',
];
const FOURTH_ALT = 'De Kaaba in Mekka tegen een blauwe lucht met wolken';

function preferReducedMotion(matches: boolean) {
  vi.stubGlobal('matchMedia', () => ({ matches }));
}

const altsShown = () => screen.getAllByRole('img').map((image) => image.getAttribute('alt'));

function wait(milliseconds: number) {
  act(() => {
    vi.advanceTimersByTime(milliseconds);
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  preferReducedMotion(false);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('the Celebrity Hajj hero photos', () => {
  it('starts with the three photos of the guides', () => {
    render(<HeroPhotos photos={CHH_HAJJ_PHOTOS.hero} />);
    expect(altsShown()).toEqual(START_ALTS);
  });

  it('brings the next photo to the tall tile after five seconds', () => {
    render(<HeroPhotos photos={CHH_HAJJ_PHOTOS.hero} />);
    wait(5000);
    expect(altsShown()).toContain(FOURTH_ALT);
  });

  it('keeps the start photos for a visitor who wants less motion', () => {
    preferReducedMotion(true);
    render(<HeroPhotos photos={CHH_HAJJ_PHOTOS.hero} />);
    wait(20000);
    expect(altsShown()).toEqual(START_ALTS);
  });
});
