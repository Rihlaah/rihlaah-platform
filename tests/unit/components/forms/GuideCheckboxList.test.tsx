import { fireEvent, render, screen } from '@testing-library/react';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import GuideCheckboxList from '@/components/forms/GuideCheckboxList';

import { intlWrapper } from '../../../stubs/intl-wrapper';

let wrapper: Awaited<ReturnType<typeof intlWrapper>>;

beforeAll(async () => {
  wrapper = await intlWrapper('nl');
});

const GUIDES = [
  { id: 'g-1', first_name: 'Amina', last_name: 'Bakker' },
  { id: 'g-2', first_name: 'Yusuf', last_name: 'Demir' },
];

describe('GuideCheckboxList', () => {
  it('checks the selected guides', () => {
    render(<GuideCheckboxList guides={GUIDES} selectedIds={['g-2']} onChange={vi.fn()} />, {
      wrapper,
    });

    expect(screen.getByRole('checkbox', { name: 'Amina Bakker' })).not.toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Yusuf Demir' })).toBeChecked();
  });

  it('adds a second guide to the selection', () => {
    const onChange = vi.fn();
    render(<GuideCheckboxList guides={GUIDES} selectedIds={['g-2']} onChange={onChange} />, {
      wrapper,
    });

    fireEvent.click(screen.getByRole('checkbox', { name: 'Amina Bakker' }));

    expect(onChange).toHaveBeenCalledWith(['g-2', 'g-1']);
  });

  it('removes a guide from the selection', () => {
    const onChange = vi.fn();
    render(<GuideCheckboxList guides={GUIDES} selectedIds={['g-1', 'g-2']} onChange={onChange} />, {
      wrapper,
    });

    fireEvent.click(screen.getByRole('checkbox', { name: 'Amina Bakker' }));

    expect(onChange).toHaveBeenCalledWith(['g-2']);
  });

  it('says so when the organisation has no guides', () => {
    render(<GuideCheckboxList guides={[]} selectedIds={[]} onChange={vi.fn()} />, { wrapper });

    expect(
      screen.getByText('Er zijn nog geen begeleiders in deze organisatie'),
    ).toBeInTheDocument();
  });
});
