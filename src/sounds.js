// sounds.js: the letter sounds and the word list the sound games share.
//
// A voice can say whole words well, but not one letter's sound ("mmm").
// So each letter's sound is a recording of a real voice, in audio/letters/:
// the US English letter sounds from Curious Learning's Feed the Monster
// (open source, BSD license: audio/letters/LICENSE.txt).

// Every letter, with a word for its sound: "m as in map". These are the
// common short sounds (a as in apple, hard c and g; x is "ks").
export const LETTERS = {
  a: 'apple', b: 'bat', c: 'cat', d: 'dog', e: 'egg', f: 'fox', g: 'goat', h: 'hat', i: 'igloo',
  j: 'jet', k: 'kite', l: 'leg', m: 'map', n: 'nut', o: 'octopus', p: 'pig', q: 'queen', r: 'run',
  s: 'sun', t: 'ten', u: 'up', v: 'van', w: 'web', x: 'box', y: 'yes', z: 'zip',
};

// A sound game can be played once it has this many words (or sounds) to choose from.
export const ENOUGH = 8;

// ---------- The word list ----------

// data/words.json: three-letter words (consonant, short vowel, consonant),
// each with a picture: { word, picture, stretchy, also }. `stretchy` says
// whether all its sounds can be stretched; `also` lists other names a young
// player might give the picture.
let words = null;
export const loadWords = () => (words ??= fetch('data/words.json').then((response) => response.json())
  .catch((error) => { words = null; throw error; }));

// data/long-words.json: four- and five-letter words that can be read sound
// by sound (no sh, th, or silent e), each with a picture: { word, picture }.
let longWords = null;
export const loadLongWords = () => (longWords ??= fetch('data/long-words.json').then((response) => response.json())
  .catch((error) => { longWords = null; throw error; }));

/** Every name a picture might be called: its word first. */
export const names = ({ word, also = [] }) => [word, ...also];

// ---------- Playing ----------

// Sounds play through one AudioContext: once a touch has woken it, it can
// play at any moment, which an <audio> tag can't
// do on an iPhone.
let context = null;
// iPhones mute a page's sounds when the ring switch is on silent. Safari 17
// and later let a page say it plays media, as a video does, so its sounds
// play on silent too. Older Safari has no audioSession and skips this.
// Before Safari 17, a page's own <audio> playing does the same: so from the
// first touch, a tenth of a second of silence plays on a loop while the app
// is showing.
if (typeof navigator !== 'undefined' && navigator.audioSession) {
  try { navigator.audioSession.type = 'playback'; } catch { /* not allowed here */ }
} else if (typeof document !== 'undefined' && typeof Audio === 'function') {
  const SILENCE = 'data:audio/wav;base64,UklGRkQDAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YSADAACAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgA==';
  let quiet = null;
  const keep = () => {
    if (document.hidden) return quiet?.pause();
    quiet ??= Object.assign(new Audio(SILENCE), { loop: true });
    quiet.setAttribute('x-webkit-airplay', 'deny');
    quiet.play().catch(() => {});
  };
  for (const type of ['pointerup', 'touchend', 'click']) document.addEventListener(type, () => { if (!quiet || quiet.paused) keep(); }, true);
  document.addEventListener('visibilitychange', () => { if (quiet) keep(); });
}
export const audio = () => (context ??= new (window.AudioContext ?? window.webkitAudioContext)());

if (typeof document !== 'undefined') {
  const wake = () => {
    try { if (audio().state !== 'running') audio().resume().catch(() => {}); } catch { /* this browser can't play sounds */ }
  };
  for (const type of ['pointerup', 'touchend', 'click']) document.addEventListener(type, wake, true);
}

const LETTER_FOLDER = 'audio/letters/';
const decoded = new Map(); // letter -> its sound, ready to play
let playing = null;

/**
 * Play a letter's sound, cutting off the one before it. The promise is
 * done when the sound ends. If it can't load, or the phone won't play it,
 * it is done right away, so a game never waits forever.
 */
export async function play(letter) {
  try {
    if (!decoded.has(letter)) {
      const response = await fetch(`${LETTER_FOLDER}${letter}.mp3`);
      if (!response.ok) return;
      decoded.set(letter, await audio().decodeAudioData(await response.arrayBuffer()));
    }
    playing?.stop();
    const source = audio().createBufferSource();
    playing = source;
    source.buffer = decoded.get(letter);
    source.connect(audio().destination);
    await new Promise((resolve) => {
      source.onended = resolve;
      setTimeout(resolve, source.buffer.duration * 1000 + 300); // a page not touched yet plays nothing and never says "ended"
      source.start();
    });
  } catch { /* nothing to play, or it can't be played: carry on quietly */ }
}
