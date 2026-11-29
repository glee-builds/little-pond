// Tests for src/games/word-to-picture.js and data/long-words.json.
// Run all tests with: node --test

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { generate, check, verify, ROUNDS, meta } from '../src/games/word-to-picture.js';
import { seedFor } from '../src/seed.js';
import { everyDay, assertValid } from './helpers.js';

const read = (file) => JSON.parse(readFileSync(new URL(`../data/${file}`, import.meta.url), 'utf8'));
const SHORT = read('words.json');
const LONG = read('long-words.json');
const WORDS = [...SHORT, ...LONG];

test('the long word list can be read sound by sound, one picture each', () => {
  const one = new Intl.Segmenter('en', { granularity: 'grapheme' });
  for (const { word, picture } of LONG) {
    assert.match(word, /^[a-z]{4,5}$/, word);
    assert.doesNotMatch(word, /sh|th|ch|wh|ph|[aeiou]{2}|[aeiou][b-df-hj-np-tv-z]e$/, `${word}: not one letter for each sound`);
    assert.equal([...one.segment(picture)].length, 1, `${word}: one emoji`);
  }
  const all = [...SHORT, ...LONG];
  assert.equal(new Set(all.map(({ word }) => word)).size, all.length, 'a word comes twice');
  assert.equal(new Set(all.map(({ picture }) => picture)).size, all.length, 'a picture comes twice');
  assert.ok(LONG.filter(({ word }) => word.length === 4).length >= 8);
  assert.ok(LONG.filter(({ word }) => word.length === 5).length >= 4);
});

test('every day for two years, at every level, each round can be answered', () => {
  assert.equal(meta.levels, 3);
  everyDay((key) => {
    for (const level of [1, 2, 3]) assertValid(verify(generate(seedFor(key, 'word-to-picture'), level, WORDS)), `${key} level ${level}`);
  });
});

test('levels: 3 letters, then 4, then 4 and 5 with 4 pictures', () => {
  const rounds = (level) => generate(seedFor('2026-11-29', 'word-to-picture'), level, WORDS).rounds;
  assert.ok(rounds(1).every(({ word, choices }) => word.length === 3 && choices.length === 3));
  assert.ok(rounds(2).every(({ word, choices }) => word.length === 4 && choices.length === 3));
  assert.ok(rounds(3).every(({ word, choices }) => word.length >= 4 && choices.length === 4));
  assert.equal(rounds(1).length, ROUNDS);
});

test('only the word\'s own picture is right', () => {
  assert.equal(check({ word: 'frog' }, 'frog'), true);
  assert.equal(check({ word: 'frog' }, 'crab'), false);
});
