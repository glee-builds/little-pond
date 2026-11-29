// Tests for src/games/story-time.js and data/stories.json.
// Run all tests with: node --test

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { generate, check, verify, bookFor, meta, PAGES } from '../src/games/story-time.js';
import { seedFor } from '../src/seed.js';
import { everyDay, assertValid } from './helpers.js';
import { FRESH_DAYS } from './fresh.test.js';

const BOOKS = JSON.parse(readFileSync(new URL('../data/stories.json', import.meta.url), 'utf8'));

test('every book is well formed: 4 pages with different pictures, 2 questions with 3 different answers', () => {
  assert.equal(new Set(BOOKS.map(({ id }) => id)).size, BOOKS.length, 'a book id comes twice');
  for (const { id, title, pages, questions } of BOOKS) {
    assert.ok(title, `${id}: no title`);
    assert.equal(pages.length, PAGES, `${id}: pages`);
    assert.equal(new Set(pages.map(({ picture }) => picture)).size, PAGES, `${id}: two pages look the same`);
    for (const { picture, text } of pages) assert.ok(picture && text && text.length < 90, `${id}: a page is empty or too long`);
    assert.equal(questions.length, 2, `${id}: questions`);
    for (const { ask, right, wrong } of questions) {
      assert.match(ask, /\?$/, `${id}: "${ask}" is not a question`);
      const all = [right, ...wrong];
      assert.equal(all.length, 3, `${id}: ${ask}`);
      assert.equal(new Set(all.map(({ picture }) => picture)).size, 3, `${id}: ${ask}: two answers look the same`);
      assert.equal(new Set(all.map(({ word }) => word)).size, 3, `${id}: ${ask}: two answers say the same`);
    }
  }
});

test('the words never name or describe a real person: only the story\'s animals', () => {
  for (const { id, pages } of BOOKS) for (const { text } of pages) assert.doesNotMatch(text, /\b(he|him|his|she|her)\b/i, id);
});

test('every answer comes straight from the story: a feeling asked about is a word in the book', () => {
  for (const { id, pages, questions } of BOOKS) {
    const text = pages.map((page) => page.text).join(' ').toLowerCase();
    for (const { ask, right } of questions) {
      if (/\bfeel\b/.test(ask)) assert.ok(text.includes(right.word.toLowerCase()), `${id}: "${ask}" - the book never says "${right.word}"`);
    }
  }
});

test('every day for two years, at every level, each round can be answered', () => {
  assert.equal(meta.levels, 3);
  everyDay((key, day) => {
    for (const level of [1, 2, 3]) assertValid(verify(generate(seedFor(key, 'story-time'), level, BOOKS, day)), `${key} level ${level}`);
  });
});

test('each day gets the next book, and none comes back until every book has been read', () => {
  const last = new Map();
  for (let day = 0; day < 730; day++) {
    const { id } = bookFor(BOOKS, day);
    if (last.has(id)) assert.equal(day - last.get(id), BOOKS.length, `${id} came back after ${day - last.get(id)} days`);
    last.set(id, day);
  }
});

test(`there are enough books that none comes back within ${FRESH_DAYS} days (the owner's rule)`, () => {
  assert.ok(BOOKS.length >= FRESH_DAYS, `${BOOKS.length} books`);
});

test('levels: which came first of 3, then 3 in order, then all 4 in order', () => {
  const first = (level) => generate(seedFor('2026-11-29', 'story-time'), level, BOOKS, 7).rounds[0];
  assert.equal(first(1).kind, 'first');
  assert.equal(first(1).cards.length, 3);
  assert.ok(first(1).cards.some(({ page }) => page === 0));
  assert.equal(first(2).kind, 'order');
  assert.equal(first(2).cards.length, 3);
  assert.equal(first(3).cards.length, 4);
});

test('check: the first page, the story order, the right word', () => {
  const cards = [{ page: 2 }, { page: 0 }, { page: 3 }];
  assert.equal(check({ kind: 'first', cards }, 0), true);
  assert.equal(check({ kind: 'first', cards }, 2), false);
  assert.equal(check({ kind: 'order', cards }, [0, 2, 3]), true);
  assert.equal(check({ kind: 'order', cards }, [0, 3]), false);
  assert.equal(check({ kind: 'order', cards }, [2, 0, 3]), false);
  assert.equal(check({ kind: 'question', word: 'Cat' }, 'Cat'), true);
  assert.equal(check({ kind: 'question', word: 'Cat' }, 'Cow'), false);
});

test('a broken puzzle is caught', () => {
  const puzzle = generate(seedFor('2026-11-29', 'story-time'), 2, BOOKS, 3);
  puzzle.rounds[1].choices = puzzle.rounds[1].choices.slice(0, 2);
  assert.equal(verify(puzzle).ok, false);
  assert.equal(verify({ level: 1, book: null, rounds: [] }).ok, false);
});
