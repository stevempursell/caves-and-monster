# Release guide

## What has and has not been done

Done:

- TypeScript type-check, unit tests, production web build
- End-to-end test of the built app in Chromium emulating iPhone 15 Pro and iPhone SE (3rd gen) viewports
- Capacitor 8 iOS project (`ios/`): deployment target iOS 16.4, iPhone-only, portrait, bundle id
  `com.stevepursell.dimwit`
- Compiled with Xcode 26.6 on a GitHub Mac, for the simulator and (unsigned) for devices
- Played in the iOS Simulator (iPhone 17 Pro, iOS 26.5) by a script: launches, plays into a fight, resumes the
  same turn after being closed, and controls clear the Dynamic Island and home indicator

**Not done:**

- No code signing, no provisioning profile, no TestFlight or App Store upload
- Nothing has run on a real iPhone. Real touch, audio unlock, the silent switch, haptics, backgrounding and
  performance are unverified (the simulator measured 20 to 45 fps on shared build machines)
- No StoreKit bridge. The default paid-up-front edition does not need one; the free-to-try edition does

## Build on a Mac

Requirements: macOS with a current Xcode, Node 22 (Capacitor 8 CLI; Capacitor 9 needs Node 24).

```sh
npm ci
npm test
npm run ios:sync        # tsc + vite build + cap sync ios
npx cap open ios        # opens ios/App/App.xcodeproj
```

In Xcode:

1. Target **App → Signing & Capabilities**: choose your team.
2. Run on a simulator, then on a real iPhone.
3. Product → Archive → Distribute → App Store Connect.

The project uses Swift Package Manager for Capacitor plugins (no CocoaPods).

## Build without a Mac

`.github/workflows/ios.yml` runs on a GitHub Mac when started by hand: it builds the app, plays it in the
iPhone Simulator (screenshots are kept as a build artifact) and makes an unsigned device build.

`.github/workflows/testflight.yml` signs and uploads to TestFlight. Start it by hand from the Actions tab. It has
**never been run**. One-time setup:

1. developer.apple.com → Identifiers: register the bundle id `com.stevepursell.dimwit` (permanent after release).
2. App Store Connect → Apps → New App: pick that bundle id and reserve the name.
3. App Store Connect → Users and Access → Integrations → App Store Connect API: make a team key. Creating the
   signing certificate from CI is reported to need the **Admin** role. The `.p8` file downloads once.
4. GitHub → Settings → Environments → new environment `testflight`: require yourself as reviewer, then add the
   secrets `ASC_KEY_ID`, `ASC_ISSUER_ID`, `ASC_KEY_P8` (the whole file) and `APPLE_TEAM_ID`.

An Admin key can do anything in the Apple account except what only the holder can. Keep it in that
environment only, and revoke it in App Store Connect if it is ever exposed.

## Device test pass (do before submitting)

- [ ] Launch art appears at once (no black first) and stays until the title; status bar light on dark
- [ ] Notch / Dynamic Island / home indicator do not cover controls (safe-area insets)
- [ ] First tap unlocks audio; music and sound follow the settings sliders; ring/silent switch behaviour is acceptable
- [ ] Haptics fire on taps, hits and relay switch-on; the settings toggle silences them
- [ ] Background the app mid-turn, kill it from the switcher, relaunch: Continue resumes the same turn
- [ ] Incoming call / Control Center / notification banner: audio pauses and resumes
- [ ] Card drag and tap-to-play feel right; no accidental scroll, zoom or text selection
- [ ] 60 fps on the oldest supported phone during the Root fight; battery and heat over a 20-minute session
- [ ] Smallest screen (iPhone SE) and largest (Pro Max): nothing clipped
- [ ] VoiceOver: the game is canvas-based and is **not** accessible to screen readers today
- [ ] Reduce Motion setting

## App Store submission checklist

- [ ] **Name.** Web searches found no game called exactly "Dimwit" (similar: Dimwood, Dimwits, Me and My
      Dimwit Mates). Reserve the name in App Store Connect and get a trademark check before spending on it.
- [ ] Apple Developer Program membership; App Store Connect record
- [ ] Screenshots at the sizes App Store Connect currently requires (`node e2e/run.mjs --shots`
      produces gameplay captures at iPhone 15 Pro and SE logical sizes as a starting point; they are
      browser captures, not device captures)
- [ ] Description, keywords, support URL, privacy policy URL
- [ ] App Privacy: the game makes no network requests and collects nothing. Confirm whether the
      Capacitor plugins in use (Preferences uses UserDefaults) need a privacy manifest entry in your
      Xcode version
- [ ] Age rating questionnaire (cartoon violence against cave creatures; no purchases in the premium edition)
- [ ] Export compliance: `ITSAppUsesNonExemptEncryption` is already `false` in Info.plist
- [ ] Price tier
- [ ] TestFlight round with people who have not seen the game. The balance has only met a bot

## If you ship the free-to-try edition instead

`VITE_EDITION=freemium npm run ios:sync` builds it. Still to do:

1. Add a StoreKit 2 bridge (a Capacitor plugin or a small Swift plugin) and wire it into
   `src/platform/store.ts` in place of the `unavailable` adapter: `available`, `price`, `purchase`, `restore`.
2. Create the non-consumable product in App Store Connect (`PRODUCT_ID` in the same file).
3. Persist the entitlement from StoreKit's current entitlements at launch rather than trusting
   `profile.full` alone.
4. Test purchase, restore, Ask to Buy, refund and offline launch in the sandbox.

`?devstore=1` in a browser simulates a successful purchase for UI testing only.

## Regenerating art

```sh
node tools/art/render.mjs   # writes the 1024 icon and the launch image into the asset catalog
```
