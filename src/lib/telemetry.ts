// Reports errors that happen in the browser to the server (/api/telemetry/error), so the admin panel shows frontend
// failures next to backend ones. At most 10 reports a page load and one per distinct message; no personal data —
// the URL goes without its query string, the user id travels in the usual Authorization header.
import { API_BASE, getToken } from './api';

const sent = new Set<string>();
let budget = 10;

export function reportError(message: string, stack?: string, section?: string) {
  const text = String(message || '').slice(0, 500);
  if (!text || sent.has(text) || budget <= 0) return;
  // Noise from browser extensions and aborted requests says nothing about the app.
  if (/ResizeObserver loop|chrome-extension:|moz-extension:|AbortError|Failed to fetch/i.test(text)) return;
  sent.add(text);
  budget -= 1;
  const token = getToken();
  fetch(`${API_BASE}/telemetry/error`, {
    method: 'POST',
    keepalive: true,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify({ message: text, stack: stack?.slice(0, 2000), url: location.origin + location.pathname, section }),
  }).catch(() => {
    /* the report itself must never cause another error */
  });
}

/** Installs the global listeners once (main.tsx). */
export function installErrorReporting() {
  window.addEventListener('error', (e) => reportError(e.message || String(e.error), e.error?.stack));
  window.addEventListener('unhandledrejection', (e) => {
    const reason = e.reason as { message?: string; stack?: string; code?: string } | undefined;
    // API errors are already shown to the person and logged on the server.
    if (reason && typeof reason === 'object' && 'code' in reason && 'status' in reason) return;
    reportError(reason?.message || String(e.reason), reason?.stack);
  });
}
