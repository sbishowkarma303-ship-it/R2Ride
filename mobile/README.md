# R2Ride mobile app (Android + iOS)

This is an isolated Capacitor workspace on the `mobile-app-foundation` branch. The existing GitHub Pages website and production ride/fare functions are not changed by this scaffold.

## Current architecture
- One R2Ride app for Android and iOS.
- The existing landing page remains the Passenger / Driver role selector.
- Existing HTML/CSS/JavaScript pages are copied into `mobile/www`.
- Existing Supabase URL and publishable key are reused.
- The standalone admin page is excluded from the public mobile bundle.
- Native push registration uses Capacitor Push Notifications.
- A Supabase `device_push_tokens` table has owner-only RLS policies.

## Build prerequisites
- Node.js 22 or newer.
- Android: Android Studio and Android SDK.
- iOS: macOS and Xcode. iOS signing/build cannot be done on Windows.
- Google Play and Apple Developer accounts for store distribution.

## Android setup
From the repository folder in PowerShell:

```powershell
cd mobile
npm install
npm run cap:sync
npx cap add android
npx cap open android
```

The iOS platform must be added and built on a Mac:

```bash
cd mobile
npm install
npm run cap:sync
npx cap add ios
npx cap open ios
```

If platform folders already exist, use `npm run cap:sync` rather than `cap add` again.

## Push notifications
The current mobile bridge requests notification permission only after the driver taps **Enable ride notifications** on the Driver Dashboard. It stores the native device token against the signed-in account. The server-side FCM/APNs sender, Firebase/APNs credentials, token cleanup, and end-to-end device tests are still required. A saved token alone does not send a notification.

Never place service-role keys, Firebase service-account JSON, or APNs private keys in the app or Git.

## Background GPS
The existing browser `watchPosition` is not reliable with the phone locked. Native active-ride tracking is not implemented yet. It requires:
- Android foreground location service and persistent notification.
- iOS background location capability and user-visible authorization flow.
- Upload to the existing authenticated GPS RPC, preserving the existing 5-second sample cadence and offline retry.
- Stop tracking on ride completion/cancellation and verify on physical devices.

Do not claim locked-screen GPS works until native code has been implemented and tested on both platforms.

## Scope safety
Do not modify root website pages or production fare/GPS verification logic as part of this mobile foundation.
