# little-pond: working rules for Claude Code

Shared rules for all coding projects are in `../CLAUDE.md`, and they apply here. This file adds this project's rules. The full decision history is in `docs/decisions.md`; when a decision changes, update that file and note why.

## Workflow

- **Never commit directly to `main`.** The first commit was the only exception. All work goes on a branch and reaches `main` through a pull request that the owner merges.
- Each game is its own pull request. (The one exception: the 12 games after How Many arrived together, at the owner's request. See `docs/decisions.md`.)
- This repo is public. Write "the player", never a name, age, or pronoun, in files, commit messages, branch names, and pull requests.

## Locked decisions

- **Code:** plain HTML, CSS, and JavaScript ES modules. No framework, no build step, no npm packages.
- **Repo:** public, named `little-pond`. Players see "Duck Pond" (renamed from Little Pond on 2026-12-05; storage keys and cache names keep `little-pond` so saved progress carries over).
- **Hosting:** GitHub Pages from the root of `main`. Installable to the home screen; works offline (`sw.js`).
- **Data:** progress in `localStorage` under `little-pond.progress`. One player, no accounts. Optional sync (`src/sync.js`, off until a grown-up turns it on on the grown-up page) keeps a copy on the family's own sync service (a Cloudflare Worker in the private `pond-sync` repo), keyed by a four-word code; `mergeProgress` in `src/progress.js` puts two devices' progress together so nothing is lost. A new field in progress needs a rule there (and a test in `tests/merge.test.js`). The service is the app's only request off the device.
- **Testing:** Node's built-in test runner (`node --test`), one test file per game, checking every day for two years at every level. `tests/fresh.test.js` fails if any game gives the same day of rounds twice within 60 days (the owner's rule: 60 days of fresh content); a new sound game adds its data there. `node tests/screens.mjs` opens every screen in headless Chrome at phone size, plays each game, checks that every round of every level fits, and checks it works offline; add a file for each new game to `tests/plays/`. GitHub Actions runs both on every pull request.
- **Shared with Lily Pad:** files copied from `../kids-puzzles` and trimmed (seed, progress, stickers, voice, pond, rounds, the service worker). Two repos with no build step cannot share files, so a fix in one is copied to the other by hand.
- **Game modules:** each game is one file in `src/games/` that exports `meta` (`{ title, kind, levels, css, art }`: its name, its group, how many levels, whether it has its own `.css` file beside it, and the picture on its card), `generate(seed, level)`, `check(round, answer)`, `verify(puzzle)` (which returns `{ ok, problems }`), and `render(container, puzzle, onDone, session)`. A game registers itself: add its name to `NAMES` in `src/games/index.js`, and its files to `FILES` in `sw.js`. Nothing in `src/app.js` changes.
- **Mixed games:** most games are made by `src/mix.js` from two or three smaller games, their parts (How Many is `how-many.js` and `match-the-number.js`). A mixed game takes 2 rounds from each part and takes turns between them, so no two rounds in a row are the same kind. A part is a file in `src/games/` that is not in `NAMES`: it exports `meta`, `generate`, `check`, `verify`, and `rules()` (the `{ prompt, check, draw }` that `playRounds` needs) instead of `render`, and keeps its own test file and `tests/plays/` file. The mixed game's levels are the most any part has; a part with fewer stays at its top level.
- **Styles:** `styles.css` holds the colors (variables at the top), the app's screens, and every piece `src/scene.js` makes. A game's own `.css` file holds only what that game alone needs, with its own short prefix (`grp-`, `hop-`, `mof-`), and is loaded when the game is first opened. Colors always come from the variables.
- **Old iPads:** the app must run on Safari 15.4. Nothing newer in CSS or JavaScript without a fallback (`color-mix()` sits inside `@supports`, under "Soft colors" in `styles.css`).
- **Character:** a duckling (`assets/duck.svg`), drawn for this app in the style of Lily Pad's frog. The app icon is the duckling swimming on a sunrise pond, with ripples and cattails.
- **Scene:** `src/scene.js` has the pieces games are made of: ducklings, tap-to-count, answer cards (`dotCards` for numbers, `pictureCards` for words; they can sleep until the player has counted or watched), the round check button, drag-or-tap (`draggable`), the bank of ducklings to move onto pads, and `playRounds`, which runs a game's rounds (the spoken line, the speaker button, the round dots, misses, and the player's place if the phone locks). A game describes each round as data and gives `playRounds` three things: `prompt`, `check`, and `draw`. A piece moves into `src/scene.js` (and its styles into `styles.css`) once two games use it.
- **Story Time:** the Stories group's game. Heart (or the device's voice) reads a real picture book (`data/stories.json`, pictures in `assets/books/<id>/`): openly licensed books from Book Dash (CC BY 4.0) and African Storybook (CC BY), lightly edited, credited in plain text on the grown-up page (keep each book's `credit`), plus 18 books written and drawn for Little Pond (ids `pb-...`; pictures drawn in code and saved as JPGs, credit "Story and pictures made for Little Pond."). Every book is a real story: a main character with a want or a problem, tries that build, and an ending that solves it; no lists of things (`docs/story-edits.md` has the scoring). Then 3 rounds, all answered by tapping the book's own pictures: some pages in order (one from each part of the book) and two questions (`right` and `wrong` are page numbers; `say` is the answer in words). Each day gets the next book in a fixed shuffled order (`data()` passes the day's number and fetches the next few days' pictures so they work offline; `sw.js` keeps them in their own cache), so with 78 books none comes back within 60 days; `tests/story-time.test.js` fails below 60. A book's words are shown under its picture for a grown-up, never needed to play.
- **Sound games:** each letter's sound is a real voice's recording in `audio/letters/` (Curious Learning's Feed the Monster, BSD license, notice in `audio/letters/LICENSE.txt`; keep it), played by `src/sounds.js`; the words and their pictures are in `data/words.json`. A game that needs them exports `data()`, which gives what `generate` needs after the seed and level (the word list and the letters).
- **Daily set:** `src/today.js` picks 2 Numbers games and 2 Sounds games a day then a Stories game last. The 7 days before today can be played from the home screen (`?day=2026-11-20`).
- **Levels:** each game has `levels` in its `meta`; up after 3 easy days in a row, down after 2 hard ones (`src/progress.js`). No level is shown to the player.
- **Stickers:** the first finish of each game each day gives a gift (`src/stickers.js`, the same book as Lily Pad).
- **Grown-up page:** opened by holding its button for 2 seconds.
- **Spoken instructions:** Heart, a recorded voice, reads every line it has a recording for (`src/clips.js`): one clip per sentence in `audio/heart/`, made on a computer with Kokoro (`af_heart`, open-source, free) by `tools/clips/`. A line with any sentence unrecorded falls back to the device's built-in voice (`src/voice.js`, only voices stored on the device). A grown-up can switch Heart off. **When a game's wording changes, or a book or sticker is added,** run `node tools/clips/lines.mjs`, then `python3 tools/clips/make.py`, and commit the new clips; `tests/clips.test.js` checks the stories, numbers, stickers and app lines. A speaker button repeats the line.
- **Kind to a miss:** right moves on; the third miss shows the answer and moves on. Tap-to-count is never a miss or a hint.

## Design rules

Kids' app rules in `../CLAUDE.md` apply. This project adds:

- Tap targets at least 64px; things to drag at least 56px.
- Every drag also works as two taps.
- No text the player must read, except letters and words in the sound games (Sound Hunt, Build a Word, Hear the Word, Word to Picture), where the letters are what is being learned. No system keyboard, no number pad.
- Numerals sit beside objects; they don't replace them.
- A miss gets a gentle wiggle and the spoken line again. Never a buzzer or a lost reward.
- Sound never starts before the first touch.
- Always light: the app does not follow the device's dark mode.

## Repo layout

```
index.html          home screen: the pond, today's games, and the end-of-game card
styles.css
sw.js               service worker: offline play, newest files when online;
                    saves Heart's clips in their own cache
audio/heart/        Heart's recordings, one .mp3 per sentence, and index.json
audio/letters/      the 26 letter sounds, a real voice (LICENSE.txt: keep it)
tools/clips/        lines.mjs lists every sentence; make.py records them
assets/             the duckling, the icon, the Andika font
data/words.json     the three-letter words and pictures the sound games share
data/long-words.json  four- and five-letter words, read one sound per letter
data/stories.json   Story Time's books: pages (picture, words), 2 questions, credit
assets/books/       Story Time's pictures, one folder per book
src/app.js          screens, starting games, stickers, the grown-up page
src/scene.js        the pieces games are made of: ducklings, answer cards,
                    tap-to-count, drag-or-tap, the bank, playRounds
src/games/          one .js file per game or part, with its .css beside it
src/games/index.js  the list of games (the 10 in NAMES)
src/mix.js          makes one game from the rounds of its parts
src/sounds.js       playing letter sounds; the word list
src/today.js        which games make up today's set
src/sync.js         sync between devices: the code, and sending progress to the family's sync service
src/voice.js        saying lines aloud: Heart's recordings, or the device's own voice
src/clips.js        Heart: which clips a line needs, and playing them
src/ui.js           small helpers (make, button, wiggle, round dots, plural, range)
src/seed.js progress.js stickers.js pond.js rounds.js   shared with Lily Pad
tests/              one test file per game; screens.mjs opens every screen
                    in headless Chrome, playing each game as its file in
                    tests/plays/ says
docs/decisions.md   decisions log
```

## Preview locally

`python3 -m http.server 8010`, then open http://localhost:8010.
