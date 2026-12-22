# FT Bangkok Admin (phone app for the board)

The essentials of the website's admin on iPhone and Android: what is waiting, members and
ecosystem listings to approve, events with QR check-in, the Tech agenda to review, post previews
and publishing drafts, contact-form messages answered by email, the emails and newsletters sent,
and push notifications. Built with [Expo](https://expo.dev) (SDK 58,
expo-router). It talks to the website's `/api/app/*` (`src/lib/app-api.ts`); what each screen
does is in `docs/features.md` > "Mobile app for the board", how to use it in `docs/admin.md`.

```text
app/              screens (expo-router): sign-in, tabs (home, to review, events + tech agenda,
                  blog, messages), event/[id] + event/scan (check-in), agenda/[id], post/[id]
                  (preview in react-native-webview), message/[id] (reply), emails-sent, settings
src/              API client and token storage, push registration, UI pieces, theme
assets/           icon, Android adaptive icon, splash (replace with 1024 px artwork before the stores)
```

Who can sign in is set on the website: Admin > Settings > **Mobile app**.

## Try it on your phone (no store)

The app has its own native code (camera, notifications, secure storage), so it runs as a real
build of its own, not in Expo Go.

### iPhone: build with Xcode (Mac only)

Needs Xcode, CocoaPods (`brew install cocoapods`) and an Apple Developer account signed in to
Xcode (Xcode > Settings > Accounts). Once: `sudo xcode-select -s /Applications/Xcode.app`.

```sh
cd mobile
npm install                      # also applies patches/ (see below)
npx expo prebuild -p ios --clean # generates ios/ (git-ignored) and runs pod install
open ios/FTBangkokAdmin.xcworkspace
```

1. Always open the `.xcworkspace`, not the `.xcodeproj` (without the Pods project the build fails
   with "module map file not found").
2. Signing: the team comes from `ios.appleTeamId` in `app.json`; leave "Automatically manage
   signing" on. If your Apple account is on another team, change it there and prebuild again.
3. Pick your iPhone and press Run. A **Debug** build loads its JavaScript from your Mac: run
   `npx expo start` (it starts in development-build mode) and keep the phone on the same Wi-Fi;
   allow "find devices on your local network" on first launch. A **Release** build (Product >
   Scheme > Edit Scheme > Run > Release) carries its JavaScript and runs without the Mac.
4. The first time, trust the developer on the phone (Settings > General > VPN & Device
   Management) and turn on Developer Mode (Settings > Privacy & Security).

After `git pull`: run `npm install`; run `npx expo prebuild -p ios --clean` again when `app.json`
or the native packages changed (it regenerates `ios/`); then reopen the workspace.

`patches/expo-modules-jsi+58.0.24.patch` fixes one line of Expo's own code that Xcode 26
(Swift 6.2) rejects ("sending 'slot' risks causing data races"). `npm install` applies it
(`postinstall`: patch-package). Delete it once an Expo release builds without it: patch-package
then says it no longer applies.

### Android: install an APK (no Android Studio)

```sh
npm install -g eas-cli
cd mobile && eas login
eas build -p android --profile preview
```

The build runs on Expo's servers and ends with a link: open it on the Android phone, download the
`.apk` and install it (allow installs from the browser when asked).

### Then

Sign in with an email listed in Settings > Mobile app; the code arrives by email. To try against a
local website, set `EXPO_PUBLIC_SITE_URL` (or `extra.siteUrl` in `app.json`).
`npx expo start --web` shows the screens in a browser (no camera or notifications there).

## Publish it (App Store and Google Play)

Accounts, ideally in La French Tech Bangkok's name: an [Expo](https://expo.dev/signup) account
(free), an [Apple Developer](https://developer.apple.com/programs/) account ($99 a year) and a
[Google Play Console](https://play.google.com/console/signup) account ($25 once). An organisation
account needs a D-U-N-S number from Apple; an individual account works too.

```sh
npm install -g eas-cli
cd mobile
eas login
eas init                      # links the app to an Expo project (writes extra.eas.projectId)
eas credentials               # lets Expo create the iOS certificates and push key, and the Android keystore
eas build --profile preview --platform android   # an .apk to install directly on Android phones
eas build --profile production --platform all    # store builds
eas submit --platform ios     # to App Store Connect (TestFlight first, then review)
eas submit --platform android # to Google Play (internal testing track first)
```

- **iPhone without the public store**: after `eas submit --platform ios`, add the board members
  as testers in App Store Connect > TestFlight. They install it with the TestFlight app; no App
  Store review beyond TestFlight's quick check.
- **Android without the public store**: share the `.apk` from the preview build, or use Google
  Play's internal testing track.
- **Push notifications** need `eas init` (the project id) and, for Android, Firebase credentials
  uploaded with `eas credentials` (Expo's docs: "Push notifications setup"). Apple's push key is
  created by `eas credentials`.
- The stores ask for a privacy policy URL: use `https://french-tech-bangkok.com/privacy`. The app
  collects nothing from the public; it is for the board only. In App Store Connect, give the
  reviewer a test email on the Settings > Mobile app list.

## Checks

```sh
npm run typecheck                      # TypeScript
npx expo export --platform android     # the bundle builds
```

The website's own `npm run check` leaves `mobile/` out (its own TypeScript and dependencies).
