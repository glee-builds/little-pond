// Tests for src/games/hear-the-word.js. Run all tests with: node --test

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { generate, check, verify, ROUNDS, meta } from '../src/games/hear-the-word.js';
import { seedFor } from '../src/seed.js';
import { everyDay, assertValid } from './helpers.js';

const read = (file) => JSON.parse(readFileSync(new URL(`../data/${file}`, import.meta.url), 'utf8'));
const WORDS = [...read('words.json'), ...read('long-words.json')].map(({ word }) => word);

test('every day for two years, at every level, each round can be answered', () => {
  assert.equal(meta.levels, 3);
  everyDay((key) => {
    for (const level of [1, 2, 3]) assertValid(verify(generate(seedFor(key, 'hear-the-word'), level, WORDS)), `${key} level ${level}`);
  });
});

test('levels: three-letter words that start differently, then longer words, some starting alike', () => {
  const all = (level) => {
    const rounds = [];
    everyDay((key) => rounds.push(...generate(seedFor(key, 'hear-the-word'), level, WORDS).rounds), 60);
    return rounds;
  };
  assert.ok(all(1).every(({ word, choices }) => choices.every((choice) => choice.length === 3 && (choice === word || choice[0] !== word[0]))));
  assert.ok(all(2).some(({ word, choices }) => choices.some((choice) => choice !== word && choice[0] === word[0])));
  assert.ok(all(3).every(({ choices }) => choices.every((choice) => choice.length >= 4)));
  assert.ok(all(3).some(({ word }) => word.length === 5));
});

test('the same day and level give the same rounds', () => {
  const seed = seedFor('2026-11-29', 'hear-the-word');
  assert.deepEqual(generate(seed, 2, WORDS), generate(seed, 2, WORDS));
  assert.equal(generate(seed, 2, WORDS).rounds.length, ROUNDS);
});

test('only the word said is right', () => {
  assert.equal(check({ word: 'frog' }, 'frog'), true);
  assert.equal(check({ word: 'frog' }, 'flag'), false);
});
