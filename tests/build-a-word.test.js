// Tests for src/games/build-a-word.js. Run all tests with: node --test

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { generate, check, verify, usable, ROUNDS, meta } from '../src/games/build-a-word.js';
import { ENOUGH } from '../src/sounds.js';
import { seedFor } from '../src/seed.js';
import { everyDay, assertValid } from './helpers.js';

const WORDS = JSON.parse(readFileSync(new URL('../data/words.json', import.meta.url), 'utf8'));
const ALL = [...'abcdefghijklmnopqrstuvwxyz'];
const SOME = [...'abgimnopstu']; // a grown-up who has recorded only some sounds
const LEVELS = [1, 2, 3];

test('every day for two years, at every level, each round can be built', () => {
  assert.equal(meta.levels, LEVELS.length);
  everyDay((key) => {
    for (const level of LEVELS) {
      for (const letters of [ALL, SOME]) {
        const puzzle = generate(seedFor(key, 'build-a-word'), level, WORDS, letters);
        assertValid(verify(puzzle), `${key} level ${level}`);
        for (const { tiles } of puzzle.rounds) assert.ok(tiles.every((letter) => letters.includes(letter)), `${key}: a tile with no recording`);
      }
    }
  });
});

test('levels: the vowel is given, then all 3 letters, then 2 extra tiles', () => {
  const rounds = (level) => generate(seedFor('2026-11-29', 'build-a-word'), level, WORDS, ALL).rounds;
  assert.ok(rounds(1).every(({ given, tiles }) => given.join() === '1' && tiles.length === 2));
  assert.ok(rounds(2).every(({ given, tiles }) => given.length === 0 && tiles.length === 3));
  assert.ok(rounds(3).every(({ given, tiles }) => given.length === 0 && tiles.length === 5));
  assert.equal(rounds(2).length, ROUNDS);
});

test('the same day and level give the same rounds', () => {
  const seed = seedFor('2026-11-29', 'build-a-word');
  assert.deepEqual(generate(seed, 3, WORDS, ALL), generate(seed, 3, WORDS, ALL));
});

test('it waits for enough recordings', () => {
  assert.ok(usable(WORDS, ALL).length >= ENOUGH);
  assert.equal(usable(WORDS, [...'sun']).length, 1);
  assert.equal(generate(1, 1, WORDS, []).rounds.length, 0);
});

test('only the word, in order, is right', () => {
  assert.equal(check({ word: 'sun' }, ['s', 'u', 'n']), true);
  assert.equal(check({ word: 'sun' }, ['n', 'u', 's']), false);
  assert.equal(check({ word: 'sun' }, ['s', 'u', null]), false);
});

test('verify catches an extra tile that sounds like a letter in the word', () => {
  const puzzle = generate(seedFor('2026-11-29', 'build-a-word'), 3, WORDS, ALL);
  puzzle.rounds[0] = { word: 'bat', picture: '🦇', given: [], tiles: ['b', 'a', 't', 'p', 'm'] };
  assert.equal(verify(puzzle).ok, false);
});
