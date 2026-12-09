# R2Ride mobile app (Android + iOS)

This is an isolated Capacitor workspace on the `mobile-app-foundation` branch. The existing GitHub Pages website and production ride/fare functions are not changed by this scaffold.

## Current architecture

- One R2Ride app for Android and iOS.
- The existing landing page remains the role selector: Passenger or Driver.
- Existing HTML/CSS/JavaScript pages are copied into `mobile/www` by the preparation script.
- Existing Supabase URL and publishable key are reused from the existing public config.
- The standalone admin page is not bundled into the public mobile app.
- Capacitor Push Notifications is included as the native notification client dependency.

## Build prerequisites

- Node.js 22 or newer (use a currently supported LTS release compatible with Capacitor 9).
- Android: Android Studio and Android SDK.
- iOS: macOS and Xcode. An iOS archive/signature cannot be produced on Windows.
- Google Play and Apple Developer accounts are needed for store distribution.

## First local setup

From PowerShell, open the repository folder, then:

```powershell
cd mobile
npm install
npm run cap:sync
npx cap add android
```

The iOS platform-add/build steps must be run on a Mac:

```bash
cd mobile
npm install
npm run cap:sync
npx cap add ios
npx cap open ios
```

If native platform folders have already been created, do not run `cap add` again; use `npm run cap:sync`.

Open Android Studio with:

```powershell
npx cap open android
```

## Background operation implementation still required

The current branch is a **mobile foundation only**. It does not yet send real ride notifications or provide reliable locked-screen GPS tracking.

1. Implement native push-token registration after the user grants notification permission. Store tokens per authenticated user/device with platform, enabled state, and timestamps. The `public.device_push_tokens` table and owner-only RLS policies have been created in the active Supabase project.
2. Implement a secure server-side sender triggered by new ride requests. Only approved, online, non-suspended drivers should receive notifications. Deactivate tokens on logout/unregister. Never put FCM service-account credentials or APNs private keys in the app.
3. Implement native active-ride location tracking. Android needs a foreground location service with a persistent notification; iOS needs the appropriate background location capability and user-visible permission flow. Stop tracking on ride completion/cancellation as applicable.
4. Configure Android Firebase/FCM and Apple APNs credentials in secure server settings.
5. Test permission denial, token refresh, offline/reconnect, duplicate delivery, battery restrictions, locked-screen notifications, and tap-to-open navigation on physical devices.

Browser `watchPosition` is not a reliable locked-screen background tracking solution. The native GPS implementation is not included yet. The push plugin alone does not implement the server-side sender.

## Scope safety

Do not edit the existing root web pages or production fare/GPS verification logic as part of this mobile foundation. Do not add service-role keys, FCM service-account JSON, APNs private keys, or other secrets to Git.
