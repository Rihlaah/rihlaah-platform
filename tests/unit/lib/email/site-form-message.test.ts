import { beforeEach, describe, expect, it, vi } from 'vitest';

// Card #757: the sender of the site form mail. Resend and mail_logs are mocked.

const resendSendMock = vi.fn();
const logEmailToDBMock = vi.fn();

vi.mock('@/lib/email/client', () => ({
  resend: { emails: { send: resendSendMock } },
  logEmailToDB: logEmailToDBMock,
}));

const SECRET_VALUE = 'geheime-waarde-van-de-bezoeker';
const ORGANIZATION_ID = 'org-test-id';
const MAX_SUBJECT_LENGTH = 150;
const LONG_TITLE_LENGTH = 120;
const LONG_NAME_LENGTH = 80;

const request = {
  form: 'contact' as const,
  form_title: 'Contactformulier',
  reply_to: 'jan@example.com',
  fields: [{ label: 'Bericht', value: SECRET_VALUE }],
};

const input = {
  to: 'info@test.nl',
  organizationId: ORGANIZATION_ID,
  organizationName: 'Demo Travel',
  request,
};

beforeEach(() => {
  resendSendMock.mockReset();
  logEmailToDBMock.mockReset();
  vi.restoreAllMocks();
});

const PDF_BASE64 = Buffer.from('255044462d31', 'hex').toString('base64');
const attachment = {
  filename: 'cv.pdf',
  content_type: 'application/pdf',
  content_base64: PDF_BASE64,
};

describe('sendSiteFormMessage with an attachment', () => {
  it('passes the file to Resend on the same mail, decoded', async () => {
    resendSendMock.mockResolvedValue({ data: { id: 'mail-1' }, error: null });

    const { sendSiteFormMessage } = await import('@/lib/email/site-form-message');
    await sendSiteFormMessage({ ...input, request: { ...request, attachments: [attachment] } });

    expect(resendSendMock).toHaveBeenCalledTimes(1);
    const { attachments } = resendSendMock.mock.calls[0]![0];
    expect(attachments).toHaveLength(1);
    expect(attachments[0].filename).toBe('cv.pdf');
    expect(attachments[0].contentType).toBe('application/pdf');
    expect(Buffer.from(attachments[0].content).toString('hex')).toBe('255044462d31');
  });

  it('cleans the file name again', async () => {
    resendSendMock.mockResolvedValue({ data: { id: 'mail-1' }, error: null });
    const dirty = { ...attachment, filename: '..\\x/cv\r\n.pdf' };

    const { sendSiteFormMessage } = await import('@/lib/email/site-form-message');
    await sendSiteFormMessage({ ...input, request: { ...request, attachments: [dirty] } });

    expect(resendSendMock.mock.calls[0]![0].attachments[0].filename).toBe('.. x cv .pdf');
  });

  it('names the file in the mail body', async () => {
    resendSendMock.mockResolvedValue({ data: { id: 'mail-1' }, error: null });

    const { sendSiteFormMessage } = await import('@/lib/email/site-form-message');
    await sendSiteFormMessage({ ...input, request: { ...request, attachments: [attachment] } });

    const element = resendSendMock.mock.calls[0]![0].react;
    expect(JSON.stringify(element)).toContain('cv.pdf');
  });

  it('sends no attachments key without a file', async () => {
    resendSendMock.mockResolvedValue({ data: { id: 'mail-1' }, error: null });

    const { sendSiteFormMessage } = await import('@/lib/email/site-form-message');
    await sendSiteFormMessage(input);

    expect(resendSendMock.mock.calls[0]![0].attachments).toBeUndefined();
  });

  it('never logs the file content or name when the provider refuses', async () => {
    resendSendMock.mockResolvedValue({ data: null, error: { name: 'validation_error' } });
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    const { sendSiteFormMessage } = await import('@/lib/email/site-form-message');
    await sendSiteFormMessage({ ...input, request: { ...request, attachments: [attachment] } });

    const logged = JSON.stringify(errorSpy.mock.calls);
    expect(logged).not.toContain(PDF_BASE64);
    expect(logged).not.toContain('cv.pdf');
    expect(logged).toContain('application/pdf');
  });
});

describe('sendSiteFormMessage', () => {
  it('sends to the recipient with the visitor as reply-to and logs the mail', async () => {
    resendSendMock.mockResolvedValue({ data: { id: 'mail-1' }, error: null });

    const { sendSiteFormMessage } = await import('@/lib/email/site-form-message');
    const result = await sendSiteFormMessage(input);

    expect(result).toEqual({ success: true });
    const call = resendSendMock.mock.calls[0]![0];
    expect(call.to).toEqual(['info@test.nl']);
    expect(call.from).toBe('"Demo Travel" <notifications@mail.rihlaah.com>');
    expect(call.replyTo).toBe('jan@example.com');
    expect(call.subject).toBe('Contactformulier via Demo Travel');
    expect(logEmailToDBMock).toHaveBeenCalledWith({
      email: 'info@test.nl',
      subject: 'Contactformulier via Demo Travel',
      category: 'site_form_message',
      organizationId: ORGANIZATION_ID,
      locale: 'nl',
    });
  });

  it('names the site in the subject and the sender when the style has a name', async () => {
    resendSendMock.mockResolvedValue({ data: { id: 'mail-1' }, error: null });

    const { sendSiteFormMessage } = await import('@/lib/email/site-form-message');
    await sendSiteFormMessage({
      ...input,
      request: { ...request, style: { name: 'Celebrity Hajj' } },
    });

    const call = resendSendMock.mock.calls[0]![0];
    expect(call.subject).toBe('Contactformulier via Celebrity Hajj');
    expect(call.from).toBe('"Celebrity Hajj" <notifications@mail.rihlaah.com>');
  });

  it('keeps the subject within the limit', async () => {
    resendSendMock.mockResolvedValue({ data: { id: 'mail-1' }, error: null });

    const { sendSiteFormMessage } = await import('@/lib/email/site-form-message');
    await sendSiteFormMessage({
      ...input,
      request: {
        ...request,
        form_title: 'T'.repeat(LONG_TITLE_LENGTH),
        style: { name: 'N'.repeat(LONG_NAME_LENGTH) },
      },
    });

    expect(resendSendMock.mock.calls[0]![0].subject).toHaveLength(MAX_SUBJECT_LENGTH);
  });

  it('keeps a hostile site name from breaking or spoofing the from header', async () => {
    resendSendMock.mockResolvedValue({ data: { id: 'mail-1' }, error: null });
    const hostile = 'Evil" <ceo@bank.nl>,\\ \r\nBcc: x@y.nl\u0000  Travel';

    const { sendSiteFormMessage } = await import('@/lib/email/site-form-message');
    await sendSiteFormMessage({ ...input, request: { ...request, style: { name: hostile } } });

    const call = resendSendMock.mock.calls[0]![0];
    expect(call.from).toBe(
      '"Evil ceo@bank.nl , Bcc: x@y.nl Travel" <notifications@mail.rihlaah.com>',
    );
    expect(call.subject).not.toMatch(/[\r\n]/);
  });

  it('strips line breaks from the subject', async () => {
    resendSendMock.mockResolvedValue({ data: { id: 'mail-1' }, error: null });

    const { sendSiteFormMessage } = await import('@/lib/email/site-form-message');
    await sendSiteFormMessage({
      ...input,
      request: { ...request, form_title: 'Hallo\r\nBcc: x@y.nl' },
    });

    expect(resendSendMock.mock.calls[0]![0].subject).toBe('Hallo Bcc: x@y.nl via Demo Travel');
  });

  it('falls back to Rihlaah when nothing is left of the name', async () => {
    resendSendMock.mockResolvedValue({ data: { id: 'mail-1' }, error: null });

    const { sendSiteFormMessage } = await import('@/lib/email/site-form-message');
    await sendSiteFormMessage({ ...input, request: { ...request, style: { name: '<>"' } } });

    expect(resendSendMock.mock.calls[0]![0].from).toBe(
      '"Rihlaah" <notifications@mail.rihlaah.com>',
    );
  });

  it('reports a refusal of the provider without logging the mail or any field value', async () => {
    resendSendMock.mockResolvedValue({
      data: null,
      error: { name: 'validation_error', message: 'bad' },
    });
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    const { sendSiteFormMessage } = await import('@/lib/email/site-form-message');
    const result = await sendSiteFormMessage(input);

    expect(result).toEqual({ success: false });
    expect(logEmailToDBMock).not.toHaveBeenCalled();
    expect(JSON.stringify(errorSpy.mock.calls)).not.toContain(SECRET_VALUE);
  });

  it('reports a thrown error without any field value in the log', async () => {
    resendSendMock.mockRejectedValue(new Error('network down'));
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    const { sendSiteFormMessage } = await import('@/lib/email/site-form-message');
    const result = await sendSiteFormMessage(input);

    expect(result).toEqual({ success: false });
    expect(JSON.stringify(errorSpy.mock.calls)).not.toContain(SECRET_VALUE);
  });
});
