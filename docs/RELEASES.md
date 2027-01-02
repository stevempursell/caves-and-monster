# Releases: Dimwit

Every build that left the PC, and where it went. How releases work is in `docs/standards/git-workflow.md`. Where this game goes is set in `game.json`.

## Set-up

Until every line that applies is ticked, keep `"handsOff": false` in `game.json`. Steve says when to change it.

- [ ] `game.json` is filled in: itch page, platforms, tests, and whether it goes to Apple
- [ ] The tests run on a pull request and pass
- [ ] `main` needs the `test` check to pass before merging (public repos; private ones need GitHub Pro, so Claude checks the result itself)
- [ ] An itch rollback has been tried once on a hidden channel
- [ ] Kept builds have a second copy off this PC
- [ ] **Apple games, public repo:** the `testflight` environment has its four secrets, Steve as required reviewer, and only allows `main`
- [ ] **Apple games, private repo:** the `testflight` environment has its four secrets, and only Steve presses "Run workflow"

## Log

Builds 1 to 7 were uploaded before versions were tagged, so they have no tag. Build 6 was cancelled and never uploaded. Earlier itch uploads aren't listed.

One row per upload, added by `tools/game.mjs`. Keep the wording `iOS, build N`, because the TestFlight workflow reads it.

| Version | Where | Commit | Date | Notes |
|---|---|---|---|---|
| 1.0 | iOS, build 1 | a4bcb36 | 2026-12-22 | TestFlight |
| 1.0 | iOS, build 2 | 61e23bb | 2026-12-22 | TestFlight |
| 1.0 | iOS, build 3 | 633e984 | 2026-12-24 | TestFlight |
| 1.0 | iOS, build 4 | 1159991 | 2026-12-26 | TestFlight |
| 1.0 | iOS, build 5 | 6f57043 | 2026-12-26 | TestFlight |
| 1.0 | iOS, build 7 | d8d80b2 | 2026-12-30 | TestFlight |
| 1.0 | iOS, build 8 | 407a0bf | 2027-01-01 | TestFlight |
