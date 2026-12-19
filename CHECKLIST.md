# m-reader checklist

Automatic tests: in this folder run `npm test` (about 3 to 4 minutes). They click through the app on a phone-sized Chrome and an iPhone-style Safari (WebKit) and check the main items below. Run them after every change; things they cannot check (real iPhone sound, haptics, Home Screen install) still need a look by hand.

What "working right" looks like. Check these (at phone size) before calling a change done.
Add a line whenever a note gets repeated or a bug comes back.

## Opening
- [ ] Opening (m-reader): folded-lines mark draws with the load bar ("SIG n/8" left, "VOL. I" right), "m-reader" in Genos Thin lands on the fold's 8 clicks; tap skips it
- [ ] Opening → library: lines shrink into the corner, go solid only when small, round into a ball inside the corner (no pause, never past its edge), the ball grows as it drops to the menu spot and becomes the wobbling blob
- [ ] No errors in the browser console

## Library
- [ ] Paper #f2f0ea + ink #111; each book is a hovering 3D book with its inner corner brackets and X/Y/Z axis always showing; 2 columns; scrolls with many books
- [ ] Tap a book: page scanner settles on its page, outermost frame brackets + readouts appear, Leader Card beside it (title, author, page, chapter, time left, black circle Read button), other books fade
- [ ] Read: the button glides into the progress dot, the line draws, then the page appears top to bottom (dot and line fade)
- [ ] Menu blob wobbles; tap throws five drops up in arcs that land as a short bar under each centred word: Library, Sounds, Add books, Search, Settings; CLOSE ✕ sends them back into the blob
- [ ] In a low, wide computer window every menu word can be clicked in its middle (the close button once covered Settings)
- [ ] Library and Settings open as a roller blind: the word glides up to be the title, its bar widens to both edges, then a black page unrolls smoothly (no bounce); choices are plain words with a small bar under the picked one; tapping the title rolls it back up to the menu
- [ ] Any screen opened from inside Library or Settings (Community shelf, sharing, adding a book) stays on the same black page
- [ ] Press and hold a book: the page fills, the book lifts from its cell to the left, corner marks and thin leader lines draw out to each action (Open, Mark finished, Share for EPUBs, Save file; PDFs get Convert / Save as EPUB / Original pages), each with a small line under it; Remove sits apart at the bottom and needs a second tap; CLOSE × flies the book back into its cell; works in night mode
- [ ] Night mode: DAY · NIGHT in the top right (a bar slides under the picked one); the change spreads from it in printed dots; night is warm dark grey #2A2A29 (not black), words paper-white with a soft glow, covers as "night editions" (light and dark swapped, colours keep their hue), the blob turns paper-white; it is remembered after reload
- [ ] Opening a book (day or night): Safari's bar at the top keeps the library colour until the page itself appears, never early
- [ ] Opening a book: the cover clears smoothly, no hard line under the header and no fine stripes over the text
- [ ] Leaving a book (LIBRARY pill): the page's words drain down a funnel into the menu button, then the library fades in; the first frame looks exactly like the page (drop cap, hyphens)
- [ ] Filters and sort (Library sheet), search, "+" add EPUB/PDF, long-press a book for its options, backups (Settings) all work
- [ ] Community shelf is in the menu (Library sheet and Settings → Community shelf) and joining with an invite code works
- [ ] The three sample books are there (Gatsby, Moby-Dick, Walden)
- [ ] A PDF converts into a resizable book, with pictures if that option is on

## Reading
- [ ] Tapping the top margin opens the black Ink Card (page number, chapter ticks drag rule, Contents / Sound / Mark / Aa) with LIBRARY, READER and M-GRAM pills; the page stays visible and is never dimmed
- [ ] No progress bar or page number at the bottom of the page
- [ ] Pinch changes the text size live with only a tiny readout (it does not open Aa)
- [ ] Tapping the right edge turns forward, the left edge turns back; page turns are quick and smooth
- [ ] A book with all its text in one giant file is cut into chapters only where the book shows them; its contents list jumps to the right place
- [ ] The last line never spills onto the next page, in portrait and landscape
- [ ] Press and hold a word shows its meaning; a plain tap never selects text; hold and drag shows a Wikipedia summary
- [ ] Aa = Reading recipes (puck + −/+, Font / Theme / Spacing, 4 recipes, Fine-tune everything holds every other setting); changes show on the page live
- [ ] Contents = paper index (Literata, dotted leaders, Roman numerals, no ribbon) + bookmarks (incl. m-gram post bookmarks)
- [ ] Sound = sound circles (tap on/off, drag up/down for volume, raindrops for Rain, Binaural + Sleep chips)
- [ ] READER = Follow the words: one big sentence, words light up, tap pauses, swipe skips, voice/speed chips, Page view; keeps the book's font, theme, size, boldness and light; no Stop button (pause or LIBRARY stops it)
- [ ] Read aloud reads a chapter heading's number and title separately (no "VThe Great Gatsby")
- [ ] Book titles don't get their bottoms cut off (letters like g, p, y)

## m-gram
- [ ] M-GRAM: the page shrinks a little and fades out (no crop, it crashed some iPhones), then the feed rises in on the post holding its text; ‹ plays it back to the exact same page
- [ ] If a phone crashed while m-gram was opening (page reloads to the library), m-gram opens there afterwards with no transition instead of crashing again
- [ ] Posts use the book's font at a fixed size and never overflow; like (button and double-tap), notes, share, bookmark work and are kept after reopening
- [ ] "m-gram ⌄" opens only the Night mode switch, which changes m-gram only (saved per book)
- [ ] Heart → Liked grid of real likes + Stories; Go to post / grid tap jumps there and the "↩ Back to your spot" pill at the BOTTOM returns you
- [ ] Avatar: plain until the book has likes, then the gradient ring; tap = Stories; press and hold = Upload photo / Remove photo → circle crop with pinch, drag and slider
- [ ] On iPhone: Liked page, pill, dropdown, Stories, pop-up and crop circle all sit above the feed (no feed bleeding through)

## Sharing
- [ ] Community shelf: joining with an invite code works, and an EPUB can be shared with friends
- [ ] A book added from the community shelf opens without an error

## Sync (Settings → Sync)
- [ ] Off until you turn it on: nothing is sent before that. The first device makes the code (6 groups of 5), the others join with it; a wrong code is refused; only one library can exist online
- [ ] A book added on one device appears on the others with its cover, at the same place, with the same bookmarks and m-gram likes and notes
- [ ] Reading works offline; when internet is back the latest real page turn wins. Only opening a book (or resizing the window) never counts as reading
- [ ] Bookmarks, likes and notes made on two devices are all kept; one that is deleted goes away everywhere and does not come back
- [ ] Coming back to a book left open jumps to the place reached on the other device, with a short message
- [ ] On a slow connection the newer place still wins when a book is opened, even if it arrives while the book is opening
- [ ] The same file on two devices becomes one book, not two
- [ ] Remove says "from all your devices" and does that (samples too); a book read elsewhere after the removal stays; a book that only went missing from one device is fetched again
- [ ] When the online copy is full (800 MB) or a book is over 50 MB, the book stays on its device, Sync says why, and the reading place still syncs
- [ ] Nobody without the code can read the books: not community shelf members, not with the page's public key
- [ ] Not synced on purpose: theme and text settings, the original PDF of a converted book
- [ ] On real devices by hand: iPhone Home Screen app, iPad and the Windows app show the same library

## Saving
- [ ] Closing and reopening keeps my place and my books
- [ ] Backups can be made and restored
- [ ] Works offline once loaded (installed to iPhone home screen)
- [ ] On the iPhone home screen, the app fills the full screen
- [ ] A new version shows up right away (the app reloads itself)

## Desktop app (Windows)
The "m-reader" shortcut on the Desktop opens the live site in its own Chrome window. Its books live in `C:\Users\danWAV\m-reader\library`: never delete that folder, and never change the shortcut's web address or folder (the books are tied to both).
- [ ] The shortcut opens m-reader in its own window (no tabs or address bar) with the m-reader icon
- [ ] With a mouse: left/right page edges and the arrow keys turn pages, press and hold a word shows its meaning, Add books opens the file picker
- [ ] Closing and reopening keeps books and place, also with no internet
- [ ] A wide window shows two pages, a narrow one shows one; a Format picked in Aa → Fine-tune everything (One page / Two pages / Scroll) always wins; phones stay on one page, also sideways
