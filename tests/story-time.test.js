// Tests for src/games/story-time.js and data/stories.json.
// Run all tests with: node --test

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { existsSync } from 'node:fs';
import { generate, check, verify, bookFor, meta, MIN_PAGES } from '../src/games/story-time.js';
import { seedFor } from '../src/seed.js';
import { everyDay, assertValid } from './helpers.js';
import { FRESH_DAYS } from './fresh.test.js';

const BOOKS = JSON.parse(readFileSync(new URL('../data/stories.json', import.meta.url), 'utf8'));

test('every book is well formed: its own pictures, a credit, and 2 questions answered by 3 of its pictures', () => {
  assert.equal(new Set(BOOKS.map(({ id }) => id)).size, BOOKS.length, 'a book id comes twice');
  for (const { id, title, credit, pages, questions } of BOOKS) {
    assert.ok(title, `${id}: no title`);
    // A borrowed book names its license; a book made for the app says so.
    assert.match(credit ?? '', /CC BY|^Story and pictures made for Little Pond\.$/, `${id}: no credit with its license`);
    assert.ok(pages.length >= MIN_PAGES, `${id}: only ${pages.length} pages`);
    assert.equal(new Set(pages.map(({ picture }) => picture)).size, pages.length, `${id}: two pages share a picture`);
    for (const { picture, text } of pages) {
      assert.ok(picture.startsWith(`assets/books/${id}/`), `${id}: ${picture} is not in its book's folder`);
      assert.ok(existsSync(new URL(`../${picture}`, import.meta.url)), `${id}: ${picture} is missing`);
      assert.equal(typeof text, 'string', `${id}: a page has no words (use "" for a page with none)`);
      assert.ok(text.split(/\s+/).length <= 50, `${id}: a page is too long to listen to`);
    }
    assert.equal(questions.length, 2, `${id}: questions`);
    for (const { ask, say, right, wrong } of questions) {
      assert.match(ask, /\?$/, `${id}: "${ask}" is not a question`);
      assert.ok(say && !/[.!?]$/.test(say), `${id}: "${ask}" needs its answer in words, with no full stop (one is added)`);
      const all = [right, ...wrong];
      assert.equal(all.length, 3, `${id}: ${ask}`);
      assert.equal(new Set(all).size, 3, `${id}: ${ask}: a page comes twice`);
      for (const page of all) assert.ok(Number.isInteger(page) && pages[page], `${id}: ${ask}: no page ${page}`);
      for (const page of all) assert.ok(!pages[page].repeat, `${id}: ${ask}: page ${page} repeats another page's picture`);
      assert.ok(pages[right].text, `${id}: ${ask}: the right page has no words`);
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

test('levels: which came first of 3, then 3 in order, then 4 in order, from different parts of the book', () => {
  const first = (level) => generate(seedFor('2026-11-29', 'story-time'), level, BOOKS, 7).rounds[0];
  assert.equal(first(1).kind, 'first');
  assert.equal(first(1).cards.length, 3);
  assert.ok(first(1).cards.some(({ page }) => page === 0));
  assert.equal(first(2).kind, 'order');
  assert.equal(first(2).cards.length, 3);
  assert.equal(first(3).cards.length, 4);
  // One picture from each part: no two pictures from the same stretch of the book.
  for (const level of [1, 2, 3]) {
    const pages = first(level).cards.map(({ page }) => page).sort((a, b) => a - b);
    assert.ok(pages.every((page, i) => i === 0 || page > pages[i - 1]), `level ${level}`);
  }
});

test('check: the first page, the story order, the right picture', () => {
  const cards = [{ page: 2 }, { page: 0 }, { page: 3 }];
  assert.equal(check({ kind: 'first', cards }, 0), true);
  assert.equal(check({ kind: 'first', cards }, 2), false);
  assert.equal(check({ kind: 'order', cards }, [0, 2, 3]), true);
  assert.equal(check({ kind: 'order', cards }, [0, 3]), false);
  assert.equal(check({ kind: 'order', cards }, [2, 0, 3]), false);
  assert.equal(check({ kind: 'question', right: 5 }, 5), true);
  assert.equal(check({ kind: 'question', right: 5 }, 2), false);
});

test('a broken puzzle is caught', () => {
  const puzzle = generate(seedFor('2026-11-29', 'story-time'), 2, BOOKS, 3);
  puzzle.rounds[1].choices = puzzle.rounds[1].choices.slice(0, 2);
  assert.equal(verify(puzzle).ok, false);
  assert.equal(verify({ level: 1, book: null, rounds: [] }).ok, false);
});
