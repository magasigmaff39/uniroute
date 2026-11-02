// Production build for Firebase Hosting. The API is called on the function's own URL (not through the
// Hosting rewrite) so long AI requests are not cut at Hosting's 60-second proxy limit and SSE streams
// are not buffered. The /api/** rewrite stays in firebase.json as a fallback.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const projectId = process.env.FIREBASE_PROJECT_ID || JSON.parse(fs.readFileSync(path.join(root, '.firebaserc'), 'utf8')).projects.default;
const region = process.env.FUNCTIONS_REGION || 'europe-west1';
const apiUrl = process.env.VITE_API_URL || `https://${region}-${projectId}.cloudfunctions.net/api`;
console.log(`[build-hosting] VITE_API_URL=${apiUrl}`);
const res = spawnSync('npm', ['run', 'build'], {
  stdio: 'inherit',
  shell: true,
  cwd: root,
  env: {
    ...process.env,
    VITE_API_URL: apiUrl,
    VITE_FIREBASE_API_KEY: process.env.VITE_FIREBASE_API_KEY || 'AIzaSyApZVWCvWazlBMg4nwm5ptDelZ2Ho8-fyY',
    VITE_FIREBASE_AUTH_DOMAIN: process.env.VITE_FIREBASE_AUTH_DOMAIN || `${projectId}.firebaseapp.com`,
    VITE_FIREBASE_PROJECT_ID: process.env.VITE_FIREBASE_PROJECT_ID || projectId,
    VITE_FIREBASE_APP_ID: process.env.VITE_FIREBASE_APP_ID || '1:985488039757:web:a10459f11ce01c7b2be104',
  },
});
process.exit(res.status ?? 1);
