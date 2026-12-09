import { cp, mkdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const mobileDir = path.resolve(here, '..');
const repoRoot = path.resolve(mobileDir, '..');
const webDir = path.join(mobileDir, 'www');

const allowedFiles = [
  'index.html',
  'book-ride.html',
  'login.html',
  'register.html',
  'forgot-password.html',
  'passenger.html',
  'active-ride.html',
  'my-rides.html',
  'profile.html',
  'settings.html',
  'driver.html',
  'driver-dashboard.html',
  'driver-documents.html',
  'driver-earnings.html',
  'driver-help.html',
  'driver-history.html',
  'driver-messages.html',
  'driver-notifications.html',
  'driver-profile.html',
  'driver-reviews.html',
  'driver-ride-details.html',
  'driver-rides.html',
  'driver-settings.html',
  'driver-support.html',
  'driver-vehicle.html',
  'driver-wallet.html',
  'app.js',
  'auth.js',
  'password-toggle.js',
  'supabase-config.js',
  'styles.css',
  'passenger.css',
  'driver.css'
];

await rm(webDir, { recursive: true, force: true });
await mkdir(webDir, { recursive: true });

for (const name of allowedFiles) {
  await cp(path.join(repoRoot, name), path.join(webDir, name));
}

console.log(`Prepared ${allowedFiles.length} R2Ride web files in mobile/www.`);
console.log('The standalone admin page is intentionally not included in the public mobile app.');
