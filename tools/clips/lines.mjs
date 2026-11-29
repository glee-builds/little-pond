// lines.mjs: list every sentence Little Pond says, for Heart's recordings.
//
// It opens the app in headless Chrome and, for every game, level, and day
// of two years, draws each round and asks it for its lines: the spoken
// instruction, "Yes! ..." for a right answer, and the answer shown after
// three misses. Story Time's pages, the counting numbers, the sticker gift
// lines, and the app's own lines are added too. It writes
// tools/clips/sentences.json; then tools/clips/make.py records the new ones.
//
// Run it from the repo folder, with the app served on port 8099:
//   python3 -m http.server 8099 &
//   node tools/clips/lines.mjs
// It needs Playwright (not part of the app; only this tool uses it).

import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';

const { chromium } = createRequire(import.meta.url)('playwright');
const DAYS = 730;
const browser = await chromium.launch();
const page = await browser.newPage();
// Swap playRounds for one that only keeps the game's { prompt, check, draw }, so every round can be drawn without playing.
await page.route('**/src/scene.js', async (route) => {
  const response = await route.fetch();
  const body = (await response.text()).replace('export function playRounds(', 'function playedRounds(')
    + '\nexport function playRounds(container, puzzle, onDone, session, rules) { window.__rules = rules; }\n';
  await route.fulfill({ response, body });
});
await page.goto('http://localhost:8099/index.html');
await page.waitForFunction(() => window.littlePondStarted);
const sentences = await page.evaluate(async (days) => {
  const load = async (file) => (await fetch(`data/${file}`)).json();
  const [WORDS, LONG, STORIES] = await Promise.all(['words.json', 'long-words.json', 'stories.json'].map(load));
  const LETTERS = [...'abcdefghijklmnopqrstuvwxyz'];
  // What each game's data() gives, with every letter recorded (as in tests/fresh.test.js).
  const DATA = {
    'story-time': (day) => [STORIES, day],
    'sound-hunt': () => [WORDS, LETTERS],
    'build-a-word': () => [WORDS, LETTERS],
    'hear-the-word': () => [[...WORDS, ...LONG].map(({ word }) => word)],
    'word-to-picture': () => [[...WORDS, ...LONG]],
  };
  const { NAMES } = await import('./src/games/index.js');
  const { seedFor, dateKey } = await import('./src/seed.js');
  const { sentences: cut } = await import('./src/clips.js');
  const { STICKERS } = await import('./src/stickers.js');
  const found = new Set();
  const add = (line) => cut(line).forEach((sentence) => found.add(sentence));
  for (const name of NAMES) {
    const game = await import(`./src/games/${name}.js`);
    for (let level = 1; level <= game.meta.levels; level++) {
      for (let day = 0; day < days; day++) {
        const key = dateKey(new Date(2026, 10, 1 + day));
        const puzzle = game.generate(seedFor(key, name), level, ...(DATA[name]?.(day) ?? []));
        game.render(document.createElement('div'), puzzle, () => {}, { saved: { round: 0 }, save() {} });
        const rules = window.__rules;
        for (const round of puzzle.rounds) {
          add(rules.prompt(round));
          const words = rules.draw(document.createElement('div'), round, () => {})();
          add(`Yes! ${words}.`);
          add(`${words}.`);
          if (round.word) add(round.word); // tapping a picture says its word
        }
      }
    }
  }
  for (const book of STORIES) book.pages.forEach(({ text }, i) => { add(text); if (i === 0) add(`${book.title}. ${text}`); });
  for (let n = 1; n <= 20; n++) add(String(n)); // tap to count
  ['All done for today! Great work.', 'You did it!', 'Hi! Put 3 ducklings on each pad.'].forEach(add);
  for (const tier of ['new', 'shiny', 'rainbow']) STICKERS.forEach((sticker) => add(`A ${tier} sticker: ${sticker.name}!`));
  return [...found].sort();
}, DAYS);
await browser.close();
writeFileSync(new URL('sentences.json', import.meta.url), `${JSON.stringify(sentences, null, 1)}\n`);
console.log(`${sentences.length} sentences`);
