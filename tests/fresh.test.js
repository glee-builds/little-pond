// Fresh content: no game gives the same day of rounds twice within 60 days,
// at any level (the owner's rule, 2026-11-29). Run all tests with: node --test

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { NAMES } from '../src/games/index.js';
import { seedFor } from '../src/seed.js';
import { everyDay } from './helpers.js';

export const FRESH_DAYS = 60;

const read = (file) => JSON.parse(readFileSync(new URL(`../data/${file}`, import.meta.url), 'utf8'));
const WORDS = read('words.json');
const LONG = read('long-words.json');
const LETTERS = [...'abcdefghijklmnopqrstuvwxyz'];
// What each sound game's data() gives, with every letter recorded.
const DATA = {
  slide: [WORDS, LETTERS],
  'sound-hunt': [WORDS, LETTERS],
  'build-a-word': [WORDS, LETTERS],
  'hear-the-word': [[...WORDS, ...LONG].map(({ word }) => word)],
  'word-to-picture': [[...WORDS, ...LONG]],
};

for (const name of NAMES) {
  test(`${name}: no day of rounds comes back within ${FRESH_DAYS} days, at any level`, async () => {
    const game = await import(`../src/games/${name}.js`);
    if (game.data) assert.ok(DATA[name], `add ${name}'s data to DATA in tests/fresh.test.js`);
    for (let level = 1; level <= game.meta.levels; level++) {
      const seen = new Map(); // a day's rounds -> the last day they came up
      everyDay((key, day) => {
        const rounds = JSON.stringify(game.generate(seedFor(key, name), level, ...(DATA[name] ?? [])).rounds);
        if (seen.has(rounds)) assert.ok(day - seen.get(rounds) >= FRESH_DAYS, `${name} level ${level}: ${key} repeats day ${seen.get(rounds)}`);
        seen.set(rounds, day);
      });
    }
  });
}
