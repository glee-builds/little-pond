// Tests for src/clips.js, Heart's recorded lines.
// Run all tests with: node --test

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { sentences, clipName, clipsFor } from '../src/clips.js';
import { STICKERS } from '../src/stickers.js';

const root = new URL('../', import.meta.url);
const read = (path) => JSON.parse(readFileSync(new URL(path, root), 'utf8'));
const INDEX = new Set(read('audio/heart/index.json'));
const LISTED = read('tools/clips/sentences.json');

test('sentences cuts a line after . ! ? and :, and keeps the marks', () => {
  assert.deepEqual(sentences('Yes! 3 and 4 make 7.'), ['Yes!', '3 and 4 make 7.']);
  assert.deepEqual(sentences('A new sticker: frog!'), ['A new sticker:', 'frog!']);
  assert.deepEqual(sentences('What comes next?'), ['What comes next?']);
  assert.deepEqual(sentences('  '), []);
  assert.deepEqual(sentences(7), ['7']);
});

test('clipName is 8 hex digits, the same every time, and differs for different sentences', () => {
  assert.match(clipName('Yes!'), /^[0-9a-f]{8}$/);
  assert.equal(clipName('Yes!'), clipName('Yes!'));
  assert.notEqual(clipName('Yes!'), clipName('Yes.'));
  assert.equal(clipName(''), '811c9dc5'); // FNV-1a's starting value, as in tools/clips/make.py
  assert.equal(new Set(LISTED.map(clipName)).size, LISTED.length, 'two sentences share a clip name');
});

test('clipsFor gives a clip for each sentence, or null if any is missing', () => {
  const known = new Set([clipName('Yes!'), clipName('3 ducklings.')]);
  assert.deepEqual(clipsFor('Yes! 3 ducklings.', known), [clipName('Yes!'), clipName('3 ducklings.')]);
  assert.equal(clipsFor('Yes! 4 ducklings.', known), null);
  assert.equal(clipsFor('Yes!', new Set()), null);
  assert.equal(clipsFor('', known), null);
});

test('every sentence in tools/clips/sentences.json has a clip, and every clip is listed', () => {
  const files = new Set(readdirSync(new URL('audio/heart/', root)).filter((f) => f.endsWith('.mp3')).map((f) => f.slice(0, -4)));
  const names = new Set(LISTED.map(clipName));
  assert.deepEqual([...names].filter((name) => !INDEX.has(name)), [], 'run tools/clips/make.py');
  assert.deepEqual([...INDEX].filter((name) => !files.has(name)), [], 'index.json lists a clip that is not in audio/heart/');
  assert.deepEqual([...files].filter((name) => !INDEX.has(name)), [], 'a clip in audio/heart/ is not in index.json: delete it');
});

test('Heart has every story page, number, sticker gift, and app line', () => {
  const missing = (line) => !clipsFor(line, INDEX);
  const lines = [
    // A page with no words (a picture-only page) is not said at all.
    ...read('data/stories.json').flatMap((book) => book.pages.flatMap(({ text }, i) => (i === 0 ? [text, `${book.title}. ${text}`.trim()] : [text]))).filter(Boolean),
    ...Array.from({ length: 20 }, (_, n) => String(n + 1)),
    ...['new', 'shiny', 'rainbow'].flatMap((tier) => STICKERS.map((sticker) => `A ${tier} sticker: ${sticker.name}!`)),
    'All done for today! Great work.', 'You did it!',
  ];
  assert.deepEqual(lines.filter(missing), [], 'run tools/clips/lines.mjs, then tools/clips/make.py');
});
