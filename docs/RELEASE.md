# Release guide

## What has and has not been done

Done in this repository, on Linux:

- TypeScript type-check, unit tests, production web build
- End-to-end test of the built app in Chromium emulating iPhone 15 Pro and iPhone SE (3rd gen) viewports
- Capacitor 8 iOS project generated and synced (`ios/`), with icon, launch image, portrait lock,
  deployment target iOS 16.4, iPhone-only, bundle id `com.dimwit.game`

**Not done, because no Mac was available:**

- The Xcode project has never been opened or compiled
- No code signing, no provisioning profile, no archive, no IPA
- Nothing has run in the iOS Simulator or on a device
- WKWebView behaviour (safe areas, audio unlock, haptics, backgrounding, performance) is unverified

Treat the iOS shell as untested until the steps below pass.

## Build on a Mac

Requirements: macOS with a current Xcode, Node 22 (Capacitor 8 CLI; Capacitor 9 needs Node 24).

```sh
npm ci
npm test
npm run ios:sync        # tsc + vite build + cap sync ios
npx cap open ios        # opens ios/App/App.xcodeproj
```

In Xcode:

1. Target **App → Signing & Capabilities**: choose your team. Change the bundle identifier
   (`com.dimwit.game` is a placeholder; also change `appId` in `capacitor.config.ts`).
2. Run on a simulator, then on a real iPhone.
3. Product → Archive → Distribute → App Store Connect.

The project uses Swift Package Manager for Capacitor plugins (no CocoaPods).

## Device test pass (do before submitting)

- [ ] Launch image → title with no white flash; status bar light on dark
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
- [ ] Apple Developer Program membership; App Store Connect record; final bundle id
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
