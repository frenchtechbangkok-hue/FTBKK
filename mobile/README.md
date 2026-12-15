# FT Bangkok Admin (phone app for the board)

The essentials of the website's admin on iPhone and Android: what is waiting, members and
ecosystem listings to approve, events with QR check-in, publishing draft posts, the emails and
newsletters sent, and push notifications. Built with [Expo](https://expo.dev) (SDK 58,
expo-router). It talks to the website's `/api/app/*` (`src/lib/app-api.ts`); what each screen
does is in `docs/features.md` > "Mobile app for the board", how to use it in `docs/admin.md`.

```text
app/              screens (expo-router): sign-in, tabs (home, to review, events, blog, emails),
                  event/[id] + event/scan (check-in), post/[id], settings
src/              API client and token storage, push registration, UI pieces, theme
assets/           icon, Android adaptive icon, splash (replace with 1024 px artwork before the stores)
```

Who can sign in is set on the website: Admin > Settings > **Mobile app**.

## Try it on your phone (no store, no developer account)

1. On a computer: `cd mobile && npm install && npx expo start`.
2. On the phone: install **Expo Go** (App Store or Google Play) and scan the QR code shown in the
   terminal (iPhone: with the Camera app).
3. Sign in with an email listed in Settings > Mobile app; the code arrives by email.

Expo Go runs everything except push notifications on iPhone (they need a real build, below). To
try against a local website, set `EXPO_PUBLIC_SITE_URL` (or `extra.siteUrl` in `app.json`).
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
