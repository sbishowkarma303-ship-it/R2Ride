# R2Ride mobile app (Android + iOS)

This is an isolated Capacitor workspace. The existing GitHub Pages website and production Supabase project are not modified by the mobile build.

## Current architecture

- One R2Ride app for Android and iOS.
- The existing landing page remains the role selector: Passenger or Driver.
- Existing HTML/CSS/JavaScript pages are copied into `mobile/www` by the preparation script.
- Existing Supabase URL and publishable key are reused from the existing public config.
- The standalone admin page is not bundled into the public mobile app.
- Push notifications use the native Capacitor Push Notifications plugin as the client integration point.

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
npx cap add ios
```

The iOS platform-add/build steps must be run on a Mac. If Android/iOS native folders have already been created, do not run `cap add` again; use `npm run cap:sync`.

Open Android Studio with:

```powershell
npx cap open android
```

On macOS, open Xcode with:

```bash
npx cap open ios
```

## Background operation: required implementation phases

1. Register native push tokens after the user grants notification permission. Store tokens per authenticated user and device, with platform, app version, enabled state, and updated timestamp. Never put FCM service-account credentials or APNs private keys in the app.
2. Add a server-side notification sender triggered by eligible ride requests. Only approved, online, non-suspended drivers should receive a request. Remove or deactivate tokens on logout/unregister.
3. Add native active-ride location tracking. Android needs a foreground location service with a persistent notification; iOS needs the appropriate background location capability and user-visible permission flow. Stop tracking on ride completion/cancellation or logout as applicable.
4. Validate OS battery restrictions, permission denial, token refresh, offline/reconnect, duplicate delivery, and tap-to-open navigation on real devices.
5. Configure Android Firebase project/FCM and Apple APNs credentials in secure server settings before sending real push notifications.

Important: the push plugin alone does not implement the server-side sender or continuous background GPS. Browser `watchPosition` is not a reliable locked-screen background tracking solution. These native/server phases are still pending and must be tested on physical devices.

## Scope safety

Do not edit the existing root web pages or production fare/GPS verification logic as part of this mobile foundation. Do not add service-role keys, FCM service-account JSON, APNs private keys, or other secrets to Git.
