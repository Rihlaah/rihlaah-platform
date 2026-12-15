import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import PilgrimSpokenLanguagesField from '@/components/organizer/PilgrimSpokenLanguagesField';

describe('PilgrimSpokenLanguagesField (card #735)', () => {
  it('lists the Dutch names, main language first', () => {
    render(<PilgrimSpokenLanguagesField languages={['tr', 'nl', 'ar']} />);
    expect(screen.getByText('Gesproken talen')).toBeInTheDocument();
    expect(screen.getByTestId('pilgrim-spoken-languages')).toHaveTextContent(
      'Turks (hoofdtaal), Nederlands, Arabisch',
    );
  });

  it.each([[[]], [null], [undefined]])('says "Nog niet opgegeven" for %j', (languages) => {
    render(<PilgrimSpokenLanguagesField languages={languages} />);
    expect(screen.getByTestId('pilgrim-spoken-languages')).toHaveTextContent('Nog niet opgegeven');
  });
});
