// Tests for src/voice.js. Run all tests with: node --test

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pickVoice, scoreVoice, speak, sayTime, isBetter, goodVoices } from '../src/voice.js';

const voice = (name, lang = 'en-US', extra = {}) => ({ name, lang, localService: true, voiceURI: name, ...extra });

test('a premium or enhanced voice beats the plain one', () => {
  const voices = [voice('Samantha'), voice('Fred'), voice('Ava (Premium)'), voice('Samantha (Enhanced)')];
  assert.equal(pickVoice(voices).name, 'Ava (Premium)');
  assert.equal(pickVoice(voices.slice(0, 2)).name, 'Samantha');
});

test('novelty and old robotic voices are never picked', () => {
  for (const name of ['Fred', 'Zarvox', 'Bad News', 'Eddy (English (US))', 'Grandma (English (US))', 'Trinoids']) {
    assert.ok(scoreVoice(voice(name)) < 0, name);
  }
  assert.equal(pickVoice([voice('Fred'), voice('Zarvox')]), null); // nothing good: use the device default
});

test('only English voices that live on the device are used', () => {
  assert.ok(scoreVoice(voice('Amelie', 'fr-FR')) < 0);
  assert.ok(scoreVoice(voice('Online English', 'en-US', { localService: false })) < 0); // would send words over the internet
  assert.ok(scoreVoice(voice('Daniel', 'en-GB')) > 0);
  assert.ok(scoreVoice(voice('Samantha', 'en_US')) > 0); // some devices write the language with _
});

test('US English is preferred over other English, and the compact version of a voice loses to the full one', () => {
  assert.equal(pickVoice([voice('Daniel', 'en-GB'), voice('Samantha', 'en-US')]).name, 'Samantha');
  const compact = voice('Samantha', 'en-US', { voiceURI: 'com.apple.voice.compact.en-US.Samantha' });
  const full = voice('Samantha', 'en-US', { voiceURI: 'com.apple.voice.enhanced.en-US.Samantha' });
  assert.equal(pickVoice([compact, full]), full);
});

test('no voices at all gives null', () => {
  assert.equal(pickVoice([]), null);
});

test('speak settles even where nothing can talk, so a game never waits forever', async () => {
  await speak('Yes! 3 and 4 make 7.');
});

test('the backstop allows longer for a longer line, and longer when it is slower', () => {
  assert.ok(sayTime([{ text: 'Yes! 3 and 4 make 7.', rate: 0.9 }]) > sayTime([{ text: 'Yes!', rate: 0.9 }]));
  assert.ok(sayTime([{ text: 'Yes!', rate: 0.5 }]) > sayTime([{ text: 'Yes!', rate: 1 }]));
});

test('a voice a grown-up chose wins, if it is still on the device and usable', () => {
  const voices = [voice('Ava (Premium)'), voice('Daniel', 'en-GB'), voice('Zarvox')];
  assert.equal(pickVoice(voices, 'Daniel').name, 'Daniel');
  assert.equal(pickVoice(voices, 'Gone').name, 'Ava (Premium)');   // deleted from the device
  assert.equal(pickVoice(voices, 'Zarvox').name, 'Ava (Premium)'); // never a novelty voice
});

test('the better voices are told apart from the basic ones, and listed first', () => {
  assert.ok(isBetter(voice('Ava (Premium)')));
  assert.ok(isBetter(voice('Samantha', 'en-US', { voiceURI: 'com.apple.voice.enhanced.en-US.Samantha' })));
  assert.ok(!isBetter(voice('Samantha', 'en-US', { voiceURI: 'com.apple.voice.compact.en-US.Samantha' })));
  const names = goodVoices([voice('Daniel', 'en-GB'), voice('Fred'), voice('Zoe (Premium)')]).map(({ name }) => name);
  assert.deepEqual(names, ['Zoe (Premium)', 'Daniel']);
});

test('voiceKind and voiceDetails describe each voice in the full list', async () => {
  const { voiceKind, voiceDetails } = await import('../src/voice.js');
  const premium = { name: 'Ava (Premium)', lang: 'en-US', localService: true, voiceURI: 'com.apple.voice.premium.en-US.Ava' };
  const enhanced = { name: 'Zoe', lang: 'en-US', localService: true, voiceURI: 'com.apple.voice.enhanced.en-US.Zoe' };
  const compact = { name: 'Samantha', lang: 'en-US', localService: true, voiceURI: 'com.apple.voice.compact.en-US.Samantha', default: true };
  const online = { name: 'Online English', lang: 'en-GB', localService: false, voiceURI: 'online' };
  const fred = { name: 'Fred', lang: 'en-US', localService: true, voiceURI: 'com.apple.speech.synthesis.voice.Fred' };
  const french = { name: 'Thomas', lang: 'fr-FR', localService: true, voiceURI: 'com.apple.voice.compact.fr-FR.Thomas' };
  assert.equal(voiceKind(premium), 'Premium');
  assert.equal(voiceKind(enhanced), 'Enhanced');
  assert.equal(voiceKind(compact), 'Compact');
  assert.equal(voiceDetails(premium), 'en-US · Premium');
  assert.equal(voiceDetails(compact), 'en-US · Compact · device default');
  assert.equal(voiceDetails(online), 'en-GB · online: never used');
  assert.equal(voiceDetails(fred), 'en-US · a novelty voice: never used');
  assert.equal(voiceDetails(french), 'fr-FR · Compact · not English');
});

test('a voice that gave no sound is skipped by the automatic pick, but a chosen one is still used', async () => {
  const { markSilent, pickVoice: pick, voiceDetails: details } = await import('../src/voice.js');
  const ava = { name: 'Ava (Enhanced)', lang: 'en-US', localService: true, voiceURI: 'test.silent.ava' };
  const samantha = { name: 'Samantha', lang: 'en-US', localService: true, voiceURI: 'test.silent.samantha' };
  assert.equal(pick([ava, samantha]), ava);
  markSilent(ava.voiceURI);
  assert.equal(pick([ava, samantha]), samantha);
  assert.equal(pick([ava, samantha], ava.voiceURI), ava, 'a voice the grown-up chose is used anyway');
  assert.equal(pick([ava]), ava, 'when every voice was silent once, they are tried again');
  assert.match(details(ava), /gave no sound here/);
});

test('say moves to the next best voice when the first one never starts', async () => {
  const { say, START_WAIT } = await import('../src/voice.js');
  const zoe = { name: 'Zoe (Enhanced)', lang: 'en-US', localService: true, voiceURI: 'test.mute.zoe' };
  const tom = { name: 'Tom', lang: 'en-US', localService: true, voiceURI: 'test.mute.tom' };
  const spoken = [];
  globalThis.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
  globalThis.window = { speechSynthesis: {
    speaking: false, pending: false,
    getVoices: () => [zoe, tom],
    cancel() {},
    speak(u) { spoken.push(u.voice.name); if (u.voice === tom) setTimeout(() => { u.onstart?.(); u.onend?.(); }, 5); },
  } };
  const started = Date.now();
  await say([{ text: 'Hi!', rate: 1 }]);
  assert.deepEqual(spoken, ['Zoe (Enhanced)', 'Tom']);
  assert.ok(Date.now() - started >= START_WAIT - 50);
  delete globalThis.window;
  delete globalThis.SpeechSynthesisUtterance;
});
