import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import PilgrimSpokenLanguagesField from '@/components/organizer/PilgrimSpokenLanguagesField';

import { intlWrapper } from '../../../stubs/intl-wrapper';

describe('PilgrimSpokenLanguagesField (card #735)', () => {
  it('lists the Dutch names, main language first', async () => {
    render(<PilgrimSpokenLanguagesField languages={['tr', 'nl', 'ar']} />, {
      wrapper: await intlWrapper('nl'),
    });
    expect(screen.getByText('Gesproken talen')).toBeInTheDocument();
    expect(screen.getByTestId('pilgrim-spoken-languages')).toHaveTextContent(
      'Turks (hoofdtaal), Nederlands, Arabisch',
    );
  });

  it.each([[[]], [null], [undefined]])('says "Nog niet opgegeven" for %j', async (languages) => {
    render(<PilgrimSpokenLanguagesField languages={languages} />, {
      wrapper: await intlWrapper('nl'),
    });
    expect(screen.getByTestId('pilgrim-spoken-languages')).toHaveTextContent('Nog niet opgegeven');
  });

  it('lists the English names', async () => {
    render(<PilgrimSpokenLanguagesField languages={['tr', 'nl']} />, {
      wrapper: await intlWrapper('en'),
    });
    expect(screen.getByText('Spoken languages')).toBeInTheDocument();
    expect(screen.getByTestId('pilgrim-spoken-languages')).toHaveTextContent(
      'Turkish (main language), Dutch',
    );
  });

  it('lists the Arabic names with the Arabic comma', async () => {
    render(<PilgrimSpokenLanguagesField languages={['tr', 'nl']} />, {
      wrapper: await intlWrapper('ar'),
    });
    expect(screen.getByText('اللغات المحكية')).toBeInTheDocument();
    expect(screen.getByTestId('pilgrim-spoken-languages')).toHaveTextContent(
      'التركية (اللغة الرئيسية)، الهولندية',
    );
  });
});
