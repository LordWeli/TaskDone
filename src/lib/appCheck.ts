import type { FirebaseApp } from 'firebase/app';
import { initializeAppCheck, ReCaptchaEnterpriseProvider, type AppCheck } from 'firebase/app-check';

declare global {
  // Read by the App Check SDK; `true` prints a debug token to the console.
  var FIREBASE_APPCHECK_DEBUG_TOKEN: boolean | string | undefined;
}

const env = import.meta.env;
let instance: AppCheck | null = null;

/**
 * App Check with reCAPTCHA Enterprise, so only this app can spend the AI Logic
 * quota. Initialized once, on the first AI request (enforced for AI Logic only,
 * so Firestore and sign-in never wait on reCAPTCHA). Without a site key it is
 * skipped and enforced AI calls fail, which leaves the rule-based suggestion.
 */
export function ensureAppCheck(app: FirebaseApp): AppCheck | null {
  if (instance) return instance;
  const siteKey = env.VITE_FIREBASE_APPCHECK_SITE_KEY;
  if (!siteKey) {
    console.warn('App Check is off: VITE_FIREBASE_APPCHECK_SITE_KEY is not set. See README.');
    return null;
  }
  // Local development uses a debug token registered in the Firebase console.
  if (env.DEV)
    globalThis.FIREBASE_APPCHECK_DEBUG_TOKEN = env.VITE_FIREBASE_APPCHECK_DEBUG_TOKEN || true;
  instance = initializeAppCheck(app, {
    provider: new ReCaptchaEnterpriseProvider(siteKey),
    // AI Logic asks for limited-use tokens on demand; background refresh would only spend
    // reCAPTCHA assessments.
    isTokenAutoRefreshEnabled: false,
  });
  return instance;
}
