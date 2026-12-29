import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import BookingNoteCreateModal from '@/components/modals/BookingNoteCreateModal';
import NoteCreateModal from '@/components/modals/NoteCreateModal';

import { intlWrapper } from '../../stubs/intl-wrapper';

// Card #703: the note modals in English and Arabic. The stored option values
// stay Dutch ("Telefoon"); only the visible labels change.

describe('note modals in English', () => {
  it('shows the contact form in English with the Dutch values kept', async () => {
    render(<NoteCreateModal isOpen onClose={vi.fn()} onSave={vi.fn()} />, {
      wrapper: await intlWrapper('en'),
    });

    expect(screen.getByText('Create note / contact moment')).toBeInTheDocument();
    const method = screen.getByLabelText('Contact method') as HTMLSelectElement;
    expect(method.querySelector('option[value="Telefoon"]')?.textContent).toBe('Phone');
    expect(screen.getByLabelText('Reason for contact')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Enter your note here...')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save' })).toBeInTheDocument();
  });
});

describe('note modals in Arabic', () => {
  it('shows the booking note modal in Arabic', async () => {
    render(<BookingNoteCreateModal isOpen onClose={vi.fn()} onSave={vi.fn()} />, {
      wrapper: await intlWrapper('ar'),
    });

    expect(screen.getByText('إنشاء ملاحظة')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'حفظ' })).toBeInTheDocument();
    expect(screen.getByText('رفع مرفق أو أكثر')).toBeInTheDocument();
  });
});
