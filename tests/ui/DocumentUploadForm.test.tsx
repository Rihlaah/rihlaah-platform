import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import DocumentUploadForm from '@/components/documents/DocumentUploadForm';

const TYPE_OPTIONS = [
  { value: 'paspoort', label: 'Paspoort' },
  { value: 'overig', label: 'Overig' },
];

function makeFile(): File {
  return new File(['bytes'], 'doc.pdf', { type: 'application/pdf' });
}

function renderForm(overrides: Partial<React.ComponentProps<typeof DocumentUploadForm>> = {}) {
  const onUpload = vi.fn().mockResolvedValue(null);
  const onCancel = vi.fn();
  render(
    <DocumentUploadForm
      typeOptions={TYPE_OPTIONS}
      accept=".pdf"
      uploading={false}
      onUpload={onUpload}
      onCancel={onCancel}
      {...overrides}
    />,
  );
  return { onUpload, onCancel, user: userEvent.setup() };
}

async function fillName(user: ReturnType<typeof userEvent.setup>, value: string) {
  await user.type(screen.getByLabelText('Document naam'), value);
}

async function pickFile(user: ReturnType<typeof userEvent.setup>) {
  await user.upload(screen.getByLabelText('Bestand'), makeFile());
}

async function pickType(user: ReturnType<typeof userEvent.setup>, value: string) {
  await user.selectOptions(screen.getByLabelText(/Document type/), value);
}

describe('DocumentUploadForm', () => {
  it('marks the document type as required with an asterisk', () => {
    renderForm();
    expect(screen.getByText('*')).toHaveClass('text-red-500');
  });

  it('keeps the ids the use cases rely on', () => {
    renderForm();
    expect(document.getElementById('documentName')).not.toBeNull();
    expect(document.getElementById('documentType')).not.toBeNull();
    expect(document.getElementById('documentFile')).not.toBeNull();
  });

  it('does not upload when only a file is chosen', async () => {
    const { onUpload, user } = renderForm();
    await pickFile(user);
    expect(onUpload).not.toHaveBeenCalled();
  });

  it('asks for a file first when nothing is chosen', async () => {
    const { onUpload, user } = renderForm();
    await user.click(screen.getByRole('button', { name: 'Uploaden' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Kies eerst een bestand');
    expect(onUpload).not.toHaveBeenCalled();
  });

  it('requires a name when a file is chosen', async () => {
    const { onUpload, user } = renderForm();
    await pickFile(user);
    await user.click(screen.getByRole('button', { name: 'Uploaden' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Document naam is vereist');
    expect(onUpload).not.toHaveBeenCalled();
  });

  it('rejects a whitespace-only name', async () => {
    const { onUpload, user } = renderForm();
    await pickFile(user);
    await fillName(user, '   ');
    await user.click(screen.getByRole('button', { name: 'Uploaden' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Document naam is vereist');
    expect(onUpload).not.toHaveBeenCalled();
  });

  it('requires a document type and keeps the typed values', async () => {
    const { onUpload, user } = renderForm();
    await pickFile(user);
    await fillName(user, 'Mijn paspoort');
    await user.click(screen.getByRole('button', { name: 'Uploaden' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Kies een documenttype');
    expect(onUpload).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Document naam')).toHaveValue('Mijn paspoort');
    expect((screen.getByLabelText('Bestand') as HTMLInputElement).files).toHaveLength(1);
  });

  it('keeps the chosen type when the name is missing', async () => {
    const { user } = renderForm();
    await pickFile(user);
    await pickType(user, 'overig');
    await user.click(screen.getByRole('button', { name: 'Uploaden' }));
    expect(screen.getByLabelText(/Document type/)).toHaveValue('overig');
  });

  it('passes the trimmed name, type and file to onUpload', async () => {
    const { onUpload, user } = renderForm();
    await pickFile(user);
    await fillName(user, '  Paspoort  ');
    await pickType(user, 'paspoort');
    await user.click(screen.getByRole('button', { name: 'Uploaden' }));
    expect(onUpload).toHaveBeenCalledTimes(1);
    expect(onUpload).toHaveBeenCalledWith({
      documentName: 'Paspoort',
      documentType: 'paspoort',
      file: expect.any(File),
    });
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('shows the error returned by onUpload inside the form', async () => {
    const { user } = renderForm({
      onUpload: vi.fn().mockResolvedValue('Bestand is te groot. Maximum 4 MB toegestaan'),
    });
    await pickFile(user);
    await fillName(user, 'Paspoort');
    await pickType(user, 'paspoort');
    await user.click(screen.getByRole('button', { name: 'Uploaden' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Bestand is te groot');
    expect(screen.getByLabelText('Document naam')).toHaveValue('Paspoort');
  });

  it('shows a Dutch fallback when onUpload rejects', async () => {
    const { user } = renderForm({ onUpload: vi.fn().mockRejectedValue(new Error('boom')) });
    await pickFile(user);
    await fillName(user, 'Paspoort');
    await pickType(user, 'paspoort');
    await user.click(screen.getByRole('button', { name: 'Uploaden' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Er is een fout opgetreden bij het uploaden van het document',
    );
  });

  it('clears a previous error on the next attempt', async () => {
    const onUpload = vi.fn().mockResolvedValueOnce('Serverfout').mockResolvedValue(null);
    const { user } = renderForm({ onUpload });
    await pickFile(user);
    await fillName(user, 'Paspoort');
    await pickType(user, 'paspoort');
    await user.click(screen.getByRole('button', { name: 'Uploaden' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Serverfout');
    await user.click(screen.getByRole('button', { name: 'Uploaden' }));
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
  });

  it('blocks a double submit while the upload is running', async () => {
    let finish: (value: string | null) => void = () => undefined;
    const onUpload = vi.fn().mockReturnValue(new Promise((resolve) => (finish = resolve)));
    const { user } = renderForm({ onUpload });
    await pickFile(user);
    await fillName(user, 'Paspoort');
    await pickType(user, 'paspoort');
    const button = screen.getByRole('button', { name: 'Uploaden' });
    await user.click(button);
    await user.click(button);
    expect(onUpload).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Uploaden...' })).toBeDisabled();
    finish(null);
  });

  it('disables the button while the parent reports uploading', () => {
    renderForm({ uploading: true });
    expect(screen.getByRole('button', { name: 'Uploaden...' })).toBeDisabled();
  });

  it('calls onCancel from Annuleren', async () => {
    const { onCancel, user } = renderForm();
    await user.click(screen.getByRole('button', { name: 'Annuleren' }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('starts clean after being remounted', async () => {
    const { user } = renderForm();
    await user.click(screen.getByRole('button', { name: 'Uploaden' }));
    expect(screen.getByRole('alert')).toBeInTheDocument();
    render(
      <DocumentUploadForm
        typeOptions={TYPE_OPTIONS}
        accept=".pdf"
        uploading={false}
        onUpload={vi.fn()}
        onCancel={vi.fn()}
      />,
    );
    expect(screen.getAllByRole('alert')).toHaveLength(1);
  });
});
