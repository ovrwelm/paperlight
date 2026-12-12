# m-reader (repo: paperlight) — by OVRWELM

Private e-reader for iPhone with an e-ink look (app name **m-reader**; "Paperlight" was only a working title, so keep it off the design). Live at https://ovrwelm.github.io/paperlight/ (GitHub Pages, served from `main`), used from the iPhone Home Screen.

## About the owner
Beginner with code. Explain at a 6th-grade level, with emojis, step by step. Light checks: one small phone-size screenshot per visual change; the owner watches animations himself on the live page.

## Layout
- `index.html` + `js/` (ES modules, `js/app.js` starts everything) + `css/`. `mr-*` files are the m-reader look (library, opening, menus, reader cards); `reader.js` = pagination, `look.js` = settings, `mgram.js` = m-gram feed.
- `sw.js`: offline support. Its CORE list must only list files that exist; bump `V` every time a listed file changes.
- `PLAN-mreader.md`: how the m-reader look was built and the owner's final decisions. `IDEAS.md`: saved ideas for later. `CHECKLIST.md`: what "working right" looks like.
- `tests/`: `npm test` = Playwright click-through tests on phone-size Chrome and iPhone-style Safari (WebKit). Run after every change.

## Rules
- **Safari's top bar colour: only `js/bar.js` changes it.** Call `setBar(colour)`; an animation that must keep the old colour calls `holdBar(colour)` and later `release()`. Never write `<meta name=theme-color>` anywhere else. (Before Dec 11, 2026, 8 files wrote it themselves and it broke 6 times in 2 days.)
- iPhone Safari: scroll areas paint above overlays. Every overlay over a scroller gets `transform:translate3d(...)`/`translateZ(0)`, and the scroller is hidden while a full-screen layer covers it.
- Design from the owner's pitch pages faithfully, at phone size (390x844); positions come from live elements, not hard-coded mockup numbers.
- A push to `main` changes the app for everyone. Big changes go on a branch first; ask before merging to `main`.
- Things tests can't check (real iPhone memory crashes, sound, haptics, Home Screen install): say "not verified on a real iPhone" instead of "done".
- Add a CHECKLIST.md line whenever a note gets repeated or a bug comes back.
