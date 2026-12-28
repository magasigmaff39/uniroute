// Google Analytics (Firebase Analytics): visitors, sessions, countries, devices and which screens people open.
// Reports: Firebase Console → Analytics (Dashboard, Realtime). The SDK loads after the first paint and only in the
// production build, so local development does not count as visits. No personal data is sent — only screen names
// and the fact of a sign-in or registration.
import type { Analytics } from 'firebase/analytics';
import { firebaseWebConfig, isFirebaseConfigured } from './firebaseConfig';

type Sdk = { analytics: Analytics; logEvent: (typeof import('firebase/analytics'))['logEvent'] };
type Params = Record<string, string | number | boolean>;

const enabled = import.meta.env.PROD && isFirebaseConfigured() && Boolean(firebaseWebConfig.measurementId);

let load: Promise<Sdk | null> | null = null;

function sdk(): Promise<Sdk | null> {
  load ??= (async () => {
    const [{ initializeApp, getApps }, ga] = await Promise.all([import('firebase/app'), import('firebase/analytics')]);
    // Private windows without cookies / IndexedDB and some in-app browsers cannot run Analytics.
    if (!(await ga.isSupported())) return null;
    const app = getApps()[0] || initializeApp(firebaseWebConfig);
    return { analytics: ga.getAnalytics(app), logEvent: ga.logEvent };
  })().catch(() => null); // offline or blocked by an ad blocker: the app works the same without statistics
  return load;
}

/** Starts Analytics once the page is idle (main.tsx). The first page view is recorded automatically. */
export function initAnalytics() {
  if (!enabled) return;
  const start = () => void sdk();
  if ('requestIdleCallback' in window) window.requestIdleCallback(start, { timeout: 4000 });
  else setTimeout(start, 1500);
}

export function track(event: string, params?: Params) {
  if (!enabled) return;
  void sdk().then((s) => s?.logEvent(s.analytics, event, params));
}

/** The app is a single page without URLs for its sections, so every opened section is reported as a screen. */
export function trackScreen(name: string) {
  track('screen_view', { firebase_screen: name, firebase_screen_class: 'App' });
}
