const init = vi.fn().mockReturnValue({});
vi.mock('firebase/app-check', () => ({
  initializeAppCheck: (...args: unknown[]) => init(...args),
  ReCaptchaEnterpriseProvider: class {
    constructor(public key: string) {}
  },
}));

const app = {} as never;

describe('ensureAppCheck', () => {
  beforeEach(() => {
    vi.resetModules();
    init.mockClear();
    vi.unstubAllEnvs();
  });

  it('is skipped without a site key', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.stubEnv('VITE_FIREBASE_APPCHECK_SITE_KEY', '');
    const { ensureAppCheck } = await import('./appCheck');
    expect(ensureAppCheck(app)).toBeNull();
    expect(init).not.toHaveBeenCalled();
  });

  it('initializes reCAPTCHA Enterprise once, without background refresh', async () => {
    vi.stubEnv('VITE_FIREBASE_APPCHECK_SITE_KEY', 'site-key');
    const { ensureAppCheck } = await import('./appCheck');
    ensureAppCheck(app);
    ensureAppCheck(app);
    expect(init).toHaveBeenCalledTimes(1);
    expect(init.mock.calls[0]?.[1]).toMatchObject({
      provider: { key: 'site-key' },
      isTokenAutoRefreshEnabled: false,
    });
  });
});
