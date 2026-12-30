import { env } from '../config/env';
import { sendMail } from '../utils/mailer';

describe('Brevo HTTPS transport', () => {
  const oldKey = env.BREVO_API_KEY;
  const oldMode = env.NODE_ENV;
  const oldFetch = global.fetch;
  afterEach(() => {
    env.BREVO_API_KEY = oldKey;
    env.NODE_ENV = oldMode;
    global.fetch = oldFetch;
    jest.restoreAllMocks();
  });

  it('sends recipients and attachment content using the HTTPS API', async () => {
    env.BREVO_API_KEY = 'test-key';
    const fetchMock = jest.fn().mockResolvedValue({ ok: true, body: null });
    global.fetch = fetchMock as unknown as typeof fetch;
    await sendMail({ to: 'a@example.invalid, b@example.invalid', subject: 'Demo', html: '<p>Demo</p>', attachments: [{ filename: 'a.txt', content: Buffer.from('test') }] });
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.brevo.com/v3/smtp/email');
    const body = JSON.parse(options.body);
    expect(body.to).toEqual([{ email: 'a@example.invalid' }, { email: 'b@example.invalid' }]);
    expect(body.attachment).toEqual([{ name: 'a.txt', content: 'dGVzdA==' }]);
    expect(options.headers['api-key']).toBe('test-key');
  });

  it('fails closed on provider rejection in production', async () => {
    env.BREVO_API_KEY = 'test-key';
    env.NODE_ENV = 'production';
    global.fetch = jest.fn().mockResolvedValue({ ok: false, status: 403, body: null }) as unknown as typeof fetch;
    jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    await expect(sendMail({ to: 'a@example.invalid', subject: 'Demo', html: 'Demo' })).rejects.toMatchObject({ statusCode: 503 });
  });
});
