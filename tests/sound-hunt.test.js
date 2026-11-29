// Tests for src/games/sound-hunt.js. Run all tests with: node --test

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { generate, check, verify, usable, target, ROUNDS, meta } from '../src/games/sound-hunt.js';
import { ENOUGH } from '../src/sounds.js';
import { seedFor } from '../src/seed.js';
import { everyDay, assertValid } from './helpers.js';

const WORDS = JSON.parse(readFileSync(new URL('../data/words.json', import.meta.url), 'utf8'));
const ALL = [...'abcdefghijklmnopqrstuvwxyz'];
const SOME = [...'abcdfghmnpst']; // a grown-up who has recorded only some sounds
const LEVELS = [1, 2, 3];

test('every day for two years, at every level, each round can be answered', () => {
  assert.equal(meta.levels, LEVELS.length);
  everyDay((key) => {
    for (const level of LEVELS) {
      for (const letters of [ALL, SOME]) {
        const puzzle = generate(seedFor(key, 'sound-hunt'), level, WORDS, letters);
        assertValid(verify(puzzle), `${key} level ${level}`);
        for (const round of puzzle.rounds) assert.ok(round.choices.every((letter) => letters.includes(letter)), `${key}: a letter with no recording`);
      }
    }
  });
});

test('the same day and level give the same rounds', () => {
  const seed = seedFor('2026-11-29', 'sound-hunt');
  assert.deepEqual(generate(seed, 2, WORDS, ALL), generate(seed, 2, WORDS, ALL));
  assert.equal(generate(seed, 2, WORDS, ALL).rounds.length, ROUNDS);
});

test('levels: 2 letters, then 3, then the last sound in every other round', () => {
  const rounds = (level) => generate(seedFor('2026-11-29', 'sound-hunt'), level, WORDS, ALL).rounds;
  assert.ok(rounds(1).every(({ choices, ask }) => choices.length === 2 && ask === 'first'));
  assert.ok(rounds(2).every(({ choices, ask }) => choices.length === 3 && ask === 'first'));
  assert.deepEqual(rounds(3).map(({ ask }) => ask), ['first', 'last', 'first', 'last']);
});

test('a wrong letter never sounds like the right one', () => {
  everyDay((key) => {
    for (const { word, ask, choices } of generate(seedFor(key, 'sound-hunt'), 3, WORDS, ALL).rounds) {
      const right = target({ word, ask });
      for (const pair of ['bp', 'dt', 'mn', 'ck', 'cg', 'fv', 'sz']) {
        if (pair.includes(right)) assert.ok(!choices.includes(pair.replace(right, '')), `${key}: ${word} with ${choices}`);
      }
    }
  }, 120);
});

test('it waits for enough recordings, and nothing is asked without them', () => {
  assert.ok(usable(WORDS, ALL).length >= ENOUGH);
  assert.equal(usable(WORDS, []).length, 0);
  assert.equal(generate(1, 1, WORDS, []).rounds.length, 0);
});

test('only the letter the word starts (or ends) with is right', () => {
  assert.equal(check({ word: 'sun', ask: 'first' }, 's'), true);
  assert.equal(check({ word: 'sun', ask: 'first' }, 'n'), false);
  assert.equal(check({ word: 'sun', ask: 'last' }, 'n'), true);
});

test('verify catches a round whose letters sound alike', () => {
  const puzzle = generate(seedFor('2026-11-29', 'sound-hunt'), 2, WORDS, ALL);
  puzzle.rounds[0] = { ...puzzle.rounds[0], word: 'bat', ask: 'first', choices: ['b', 'p', 's'] };
  assert.equal(verify(puzzle).ok, false);
});
