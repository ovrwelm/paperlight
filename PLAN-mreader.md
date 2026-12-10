# m-reader rebuild plan (branch `m-reader`, started 2026-12-10)

The user designed a whole new look in pitch pages (in `C:\Users\danWAV\Documents\Paperlight\paperlight\pitches\`, served by a static server on http://localhost:8123/pitches/...). This plan builds all of it into this app (paperlight-repo), stage by stage. One commit per stage. Don't push or merge to main without asking the user.

## User decisions (final)
- App renamed **m-reader** (title, manifest name/short_name).
- The new library **replaces all old library layouts** (Cozy, Colour, Shelf 3D, Riso, Ridgeline, Index). Old code can be deleted (git history keeps it).
- Inside a book, the old top bar, `#sheet` settings, `#soundSheet`, `#tocSheet` and the Feed reading layout are **replaced fully** by the new controls. Every setting we keep lives in the Aa card's "Fine-tune everything" list. Dropped: the clock/page-number setting, the progress readout cycling, the bottom progress bar on the page.
- Keep working engines and saved data: reader.js pagination, listen.js (read aloud), sounds.js, feed.js `buildPosts`, look.js settings model, books/likes/notes/marks storage, PDF conversion, dictionary/wiki lookup (press-and-hold), community shelf, backups. Saved settings naming removed things (old library layout, feed reading layout, clock) must fall back cleanly.
- Every old library feature needs a home in the new UI (filters, sort, search, "+", book options, Community, backups). The menu blob opens: Library, Sounds, Add books, Search, Settings. Put filters/sort/Community/backups under Settings or Library sensibly and tell the user.

## Global rules
- Port the pitch CSS/JS faithfully: the user rejected a build once for drifting from the chosen pitch. Compare side by side at phone size (390x844) after every stage.
- Pitches are fixed 360x700 mockups: scale by width (design unit = viewport width / 360) and compute positions from live elements, never hard-coded mockup numbers.
- iPhone Safari: scroll areas paint above overlays. Every overlay over a scroller gets `transform:translate3d(...)`/`translateZ(0)`, and the scroller is hidden (`visibility:hidden`) while a full-screen layer covers it.
- Unique class names (prefix `mr-`), the old CSS has many rules.
- Theme: paper #f2f0ea, ink #111, Funnel Display (UI), Martian Mono (tiny numbers/labels only), Literata (book text), Genos Thin 100 ("m-reader" name only). Clean ink, no speck/grain texture on the marks.
- service worker `sw.js`: CORE list must only list files that exist; bump `V` each stage that changes files.

## Stages (source pitch → what)
1. [ ] **Fonts + rename + sw.** Copy `Paperlight/paperlight/fonts/funnel-display.woff2`, `martian-mono.woff2` into fonts/. Genos Thin: Google Fonts link for now (ask user about self-hosting). Title/manifest → m-reader.
2. [ ] **Opening + opening→library.** Source: `pitches/trans.html`, the LAST pitch "C · Wedge to Menu (refined)" (round 3) plus `paintOpen` (folded-plane mark, load bar with "SIG n/8" / "VOL. I", "m-reader" Genos 100 22px wide-spaced, entering on the fold's 8 ratchet clicks). Lines shrink into the corner, go solid only when small, round into a small ball inside the corner (never past its edge, no pause), ball grows as it drops to the menu spot, becomes the wobbling 5-dot metaball blob. Replaces js/opening.js (phonebook). Tap to skip.
3. [ ] **Library + blob menu.** Source: library parts of `pitches/read.html` / `trans.html` (`paintLib`, `drawBook`, `Book3D` three.js hovering books with inner 3D corner brackets + X/Y/Z axis always visible; header; 2-column grid), selected state = `paintSel` in `read.html` (page scanner settling on current page, outermost frame brackets + readouts, Leader Card pop-up "B" with leader line and black circle read button; others fade). Menu blob behaviour from `Paperlight/paperlight/js/dots.js` + its `js/app.js` (tap: dots pull apart into 5 still circles beside Library, Sounds, Add books, Search, Settings; ✕ Close). Real books, real covers, real progress; scrolls with many books.
4. [ ] **Book → reader.** `pitches/read.html` pitch C "Button to Bookmark": Read button glides down and shrinks into the progress dot, line draws out, page number, then text top to bottom. The page no longer has a bottom progress line, so the dot and line draw then fade as the text arrives.
5. [ ] **Ink menu + triggers.** `pitches/picked2.html` (built on `ink.html`): tapping the top empty margin opens the black Ink Card menu (huge page number, drag rule with chapter ticks, round buttons Contents/Sound/Mark/Aa), LIBRARY pill, READER pill (waveform icon) below it, M-GRAM pill (camera glyph) below that. Page stays visible and undimmed. Pinch on the page changes text size live with a tiny readout only. Remove the old top bar and bottom progress bar.
6. [ ] **Aa card.** `picked2.html` Aa = "Reading recipes" (puck + −/+ nudge, Font/Theme/Spacing rows, 4 recipes, "Fine-tune everything" list incl. every kept setting from look.js: margins, line height, weight, bionic, lookup, e-ink screen settings, brightness/warmth/dim...).
7. [ ] **Contents.** `picked.html` Contents E "Paper index" (cream printed-book style, Literata, dotted leaders, Roman numerals, NO ribbon on current chapter) + bookmarks list.
8. [ ] **Sound.** `picked.html` Sound D "Sound circles" (round buttons, tap on/off, up/down drag fills volume ring, Binaural + Sleep cycling chips, raindrops icon for Rain), wired to sounds.js.
9. [ ] **Read aloud.** `picked2.html` READER "Follow the words" focus view (one big sentence, words light up, tap pause, swipe skip, speed/voice, "Page view" chip) wired to listen.js; MUST keep the book's font, theme, size, weight and brightness/warmth/dim.
10. [ ] **m-gram.** `pitches/liked2.html` (+ fd.js transition A in `pitches/mgram.html`): M-GRAM pill → transition A (page shrinks into the first post's square; ‹ plays it back), feed from feed.js posts using the reading font (fixed size), "m-gram ⌄" dropdown with day/night (m-gram only, saved per book), no read-aloud, no settings. Heart top-right → Liked grid (real book.feed.likes) + Stories mode; jumping to a liked post shows "↩ Back to your spot" pill at the BOTTOM (hides after a few posts; saved place moves only if you keep reading). Avatar: plain photo, Instagram gradient ring only once the book has likes; tap = Stories; press-and-hold (500ms) = "Upload photo"/"Remove photo" pop-up → circle crop (pinch + drag + slider, Cancel/Done), saved per book. Save button = normal bookmark (exists).
11. [ ] **CHECKLIST.md rewrite** (drop Cozy/Shelf/layout lines, add the new items), final pass at 390x844, summary to user.

## Status log
(append one line per finished stage: date, commit, what was checked, what wasn't)
