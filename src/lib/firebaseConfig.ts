// Public web config of the Firebase project (it identifies the project; access is controlled by Firebase Auth
// and our API) and the mark of a pending redirect sign-in. Kept apart from lib/firebase.ts so the SDK itself
// loads only when someone signs in with Google.
const env = import.meta.env;

export const firebaseWebConfig = {
  apiKey: (env.VITE_FIREBASE_API_KEY as string | undefined) || 'AIzaSyApZVWCvWazlBMg4nwm5ptDelZ2Ho8-fyY',
  authDomain: (env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined) || 'university-route-741a.firebaseapp.com',
  projectId: (env.VITE_FIREBASE_PROJECT_ID as string | undefined) || 'university-route-741a',
  storageBucket: (env.VITE_FIREBASE_STORAGE_BUCKET as string | undefined) || 'university-route-741a.firebasestorage.app',
  messagingSenderId: (env.VITE_FIREBASE_MESSAGING_SENDER_ID as string | undefined) || '985488039757',
  appId: (env.VITE_FIREBASE_APP_ID as string | undefined) || '1:985488039757:web:a10459f11ce01c7b2be104',
  // Google Analytics stream of the web app (lib/analytics.ts).
  measurementId: (env.VITE_FIREBASE_MEASUREMENT_ID as string | undefined) || 'G-Z8DN17MW5L',
};

export const isFirebaseConfigured = () => Boolean(firebaseWebConfig.apiKey && firebaseWebConfig.authDomain && firebaseWebConfig.projectId);

const REDIRECT_KEY = 'admitroute_google_redirect';

/** Remembers in this tab that a redirect sign-in (popup blocked) is under way. */
export function markGoogleRedirect() {
  try {
    sessionStorage.setItem(REDIRECT_KEY, '1');
  } catch {
    /* no session storage: every start then checks for a redirect */
  }
}

/** True once when a redirect sign-in comes back — and always when the browser keeps no session storage. */
export function takeGoogleRedirect(): boolean {
  try {
    const pending = sessionStorage.getItem(REDIRECT_KEY) === '1';
    sessionStorage.removeItem(REDIRECT_KEY);
    return pending;
  } catch {
    return true;
  }
}
