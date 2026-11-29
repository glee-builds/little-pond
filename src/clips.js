// clips.js: lines read by Heart, a recorded voice.
//
// Every sentence the games say has its own short recording in
// audio/heart/, named by clipName (a code made from the sentence's words).
// audio/heart/index.json lists them. The recordings were made on a
// computer with Kokoro, a free open-source voice (tools/clips/), so the
// app plays plain sound files and sends nothing anywhere.
//
// A line is played from recordings only if every one of its sentences has
// one. Otherwise the device's own voice says it (src/voice.js). A grown-up
// can switch Heart off on the grown-up page.

import { audio } from './sounds.js';

export const CLIP_FOLDER = 'audio/heart/';
const OFF_KEY = 'little-pond.heartOff';
const GAP = 0.12; // seconds of quiet between two sentences

/** A line cut into sentences, each ending at . ! ? or : (no lookbehind: Safari 15.4 can't). */
export function sentences(text) {
  return String(text).replace(/([.!?:])\s+/g, '$1\n').split('\n').map((part) => part.trim()).filter(Boolean);
}

/** The file name for a sentence's clip: an FNV-1a code of its letters, 8 hex digits. tools/clips/make.py makes the same. */
export function clipName(sentence) {
  let hash = 0x811c9dc5;
  for (const letter of sentence) hash = Math.imul(hash ^ letter.codePointAt(0), 0x01000193) >>> 0;
  return hash.toString(16).padStart(8, '0');
}

/** The clip names for a line, in order, or null if any sentence has no clip (or none are known). */
export function clipsFor(text, known) {
  if (!known?.size) return null;
  const names = sentences(text).map(clipName);
  return names.length && names.every((name) => known.has(name)) ? names : null;
}

export function heartOn() {
  try { return localStorage.getItem(OFF_KEY) !== '1'; } catch { return true; }
}
export function setHeartOn(on) {
  try { if (on) localStorage.removeItem(OFF_KEY); else localStorage.setItem(OFF_KEY, '1'); } catch { /* storage is off */ }
}

// The list of clips, loaded once when the app starts. Until it arrives,
// lines use the device's voice.
let known = new Set();
if (typeof fetch === 'function' && typeof window !== 'undefined') {
  fetch(`${CLIP_FOLDER}index.json`).then((response) => (response.ok ? response.json() : []))
    .then((names) => { known = new Set(names); }, () => {});
}
export const knownClips = () => known;

const decoded = new Map(); // clip name -> its sound, ready to play
async function load(name) {
  if (!decoded.has(name)) {
    const response = await fetch(`${CLIP_FOLDER}${name}.mp3`);
    if (!response.ok) throw new Error(`no clip ${name}`);
    decoded.set(name, await audio().decodeAudioData(await response.arrayBuffer()));
  }
  return decoded.get(name);
}

let playing = null; // { source, stop } for the line being played
let turn = 0; // goes up with every new line, so an older line stops

/** Stop the line being played, if any. */
export function stopClips() {
  turn += 1;
  playing?.stop();
  playing = null;
}

/**
 * Play the clips one after another, stopping any line before. The promise
 * is done when the last clip ends, or the line is stopped. It gives false
 * if a clip won't load or play (nothing was heard yet), so the device's
 * voice can say the line instead.
 */
export async function playClips(names) {
  stopClips();
  const mine = turn;
  let sounds;
  try { sounds = await Promise.all(names.map(load)); } catch { return turn === mine ? false : true; }
  try {
    for (const [i, sound] of sounds.entries()) {
      if (turn !== mine) return true;
      await new Promise((resolve) => {
        const source = audio().createBufferSource();
        source.buffer = sound;
        source.connect(audio().destination);
        const done = () => { clearTimeout(backstop); resolve(); };
        // A page not touched yet plays nothing and never says "ended".
        const backstop = setTimeout(done, (sound.duration + (i < sounds.length - 1 ? GAP : 0)) * 1000 + 300);
        source.onended = () => setTimeout(done, i < sounds.length - 1 ? GAP * 1000 : 0);
        playing = { stop: () => { try { source.stop(); } catch { /* not started */ } done(); } };
        source.start();
      });
    }
  } catch { /* stopped partway by the device: carry on quietly */ }
  if (turn === mine) playing = null;
  return true;
}
