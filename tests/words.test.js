// Tests for the word lists the sound games share (data/words.json) and the
// letter sounds (src/sounds.js, audio/letters/). Run all tests with: node --test

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { LETTERS } from '../src/sounds.js';

const WORDS = JSON.parse(readFileSync(new URL('../data/words.json', import.meta.url), 'utf8'));

test('the three-letter word list is well-formed', () => {
  const one = new Intl.Segmenter('en', { granularity: 'grapheme' });
  for (const { word, picture, also = [] } of WORDS) {
    // Consonant, short vowel, consonant, one letter for each sound.
    assert.match(word, /^[b-df-hj-np-tv-z][aeiou][b-df-hj-np-tv-z]$/, word);
    assert.equal([...one.segment(picture)].length, 1, `${word}: one emoji`);
    assert.match(picture, /\p{Extended_Pictographic}|⃣/u, `${word}: an emoji`);
    for (const name of also) assert.match(name, /^[a-z]+$/, `${word}: also "${name}"`);
  }
  assert.equal(new Set(WORDS.map(({ word }) => word)).size, WORDS.length, 'a word comes twice');
  assert.equal(new Set(WORDS.map(({ picture }) => picture)).size, WORDS.length, 'a picture comes twice');
  assert.ok(WORDS.length >= 30);
});

test('all 26 letters have a sound file and a word for their sound', () => {
  assert.deepEqual(Object.keys(LETTERS), [...'abcdefghijklmnopqrstuvwxyz']);
  for (const [letter, word] of Object.entries(LETTERS)) assert.ok(word.includes(letter), `${letter} as in ${word}`);
  for (const letter of Object.keys(LETTERS)) assert.ok(existsSync(new URL(`../audio/letters/${letter}.mp3`, import.meta.url)), `no audio/letters/${letter}.mp3`);
});
