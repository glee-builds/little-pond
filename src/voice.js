// voice.js: saying things aloud with the device's own built-in voice.
//
// Every instruction in this app is spoken, so nothing has to be read.
//
// Devices come with several voices, and the first one offered is often a
// flat, robotic one. pickVoice chooses the most natural English voice the
// device has. Only voices that live on the device are used, so nothing is
// sent over the internet.

import { clipsFor, heartOn, knownClips, playClips, stopClips } from './clips.js';

// Higher-quality voices say so in their name: "Ava (Premium)", "Samantha (Enhanced)".
const QUALITY = [[/premium/i, 40], [/enhanced/i, 30], [/natural/i, 30], [/siri/i, 20]];
// Clear, friendly voices found on phones, tablets, and computers.
const GOOD_NAMES = /^(ava|samantha|allison|zoe|evan|susan|nicky|joelle|noelle|nathan|tom|karen|moira|tessa|daniel|serena|aria|jenny|michelle)\b/i;
// Novelty and old-style synthetic voices: never pick these.
// Voices that are novelty or old-style by their identifier, whatever their name.
const SKIP_URIS = /eloquence|novelty/i;
const SKIP_NAMES = /^(albert|bad news|bahh|bells|boing|bubbles|cellos|wobble|fred|good news|jester|junior|kathy|organ|ralph|superstar|trinoids|whisper|zarvox|eddy|flo|grandma|grandpa|reed|rocko|sandy|shelley|eloquence)\b/i;

/** How good a voice is for reading to a child. Higher is better; below 0 means don't use it. */
export function scoreVoice(voice) {
  const name = voice.name || '';
  const lang = (voice.lang || '').replace('_', '-').toLowerCase();
  if (!lang.startsWith('en')) return -1;
  if (voice.localService === false) return -1; // an online voice: would send the words away
  if (SKIP_NAMES.test(name) || SKIP_URIS.test(voice.voiceURI || '')) return -1;
  let score = lang === 'en-us' ? 10 : 5;
  // Only the best quality word counts ("Premium" and "Siri" in one name is a Premium voice, not more).
  score += Math.max(0, ...QUALITY.filter(([pattern]) => pattern.test(name) || pattern.test(voice.voiceURI || '')).map(([, points]) => points));
  if (GOOD_NAMES.test(name)) score += 15;
  if (/compact/i.test(voice.voiceURI || '') || /compact/i.test(name)) score -= 5; // the small, flatter version of a voice
  return score;
}

/** True if a voice is one of the better, more natural ones ("Ava (Premium)", "Samantha (Enhanced)"). */
export const isBetter = (voice) => QUALITY.slice(0, 3).some(([pattern]) => pattern.test(voice.name || '') || pattern.test(voice.voiceURI || ''));

/** What kind of voice this is, from its name and voiceURI: Premium, Enhanced, Siri, Compact, or ''. */
export function voiceKind(voice) {
  const text = `${voice.name || ''} ${voice.voiceURI || ''}`;
  return /premium/i.test(text) ? 'Premium' : /enhanced/i.test(text) ? 'Enhanced' : /siri/i.test(text) ? 'Siri'
    : /compact/i.test(text) ? 'Compact' : '';
}

/** One line about a voice for the grown-up page's full list: language, kind, and why it is never used (if it isn't). */
export function voiceDetails(voice) {
  const parts = [voice.lang || '?'];
  const kind = voiceKind(voice);
  if (kind) parts.push(kind);
  if (voice.default) parts.push('device default');
  if (voice.localService === false) parts.push('online: never used');
  else if (!(voice.lang || '').toLowerCase().startsWith('en')) parts.push('not English');
  else if (scoreVoice(voice) < 0) parts.push('a novelty voice: never used');
  return parts.join(' · ');
}

// A grown-up can choose a voice on the grown-up page; it is kept here, by its voiceURI.
const CHOSEN_KEY = 'little-pond.voice';
export function chosenVoice() {
  try { return localStorage.getItem(CHOSEN_KEY); } catch { return null; }
}
export function chooseVoice(uri) {
  try { if (uri) localStorage.setItem(CHOSEN_KEY, uri); else localStorage.removeItem(CHOSEN_KEY); } catch { /* storage is off */ }
}

/**
 * The best voice in a list (from speechSynthesis.getVoices()), or null to
 * use the device's default. A voice a grown-up chose (`chosen`, its
 * voiceURI) wins, as long as it is still on the device and usable.
 */
export function pickVoice(voices, chosen = null) {
  const picked = chosen && voices.find((voice) => voice.voiceURI === chosen);
  if (picked && scoreVoice(picked) >= 0) return picked;
  let best = null;
  let bestScore = 0;
  for (const voice of voices) {
    const score = scoreVoice(voice);
    if (score > bestScore) [best, bestScore] = [voice, score];
  }
  return best;
}

/** The usable voices in a list, best first: the choices offered on the grown-up page. */
export const goodVoices = (voices) => voices.filter((voice) => scoreVoice(voice) >= 0)
  .sort((a, b) => scoreVoice(b) - scoreVoice(a));

/** The voices on this device, once the list has loaded (it can take a moment). */
export async function deviceVoices() {
  if (!canSpeak()) return [];
  const synth = window.speechSynthesis;
  if (!synth.getVoices().length) {
    await new Promise((resolve) => {
      synth.addEventListener?.('voiceschanged', resolve, { once: true });
      setTimeout(resolve, 2000);
    });
  }
  return synth.getVoices();
}

/** True if this device can read aloud. */
export const canSpeak = () => typeof window !== 'undefined' && 'speechSynthesis' in window;

// Lines being spoken. Safari can forget a line it is still saying (and stop
// it partway) unless the page keeps hold of it, so they are kept here.
const talking = new Set();

/** About how long `parts` take to say, in milliseconds: a backstop in case the device never says it has finished. */
export const sayTime = (parts) => 1500 + parts.reduce((ms, { text, rate }) => ms + (String(text).length * 80) / rate, 0);

/**
 * Read `parts` aloud one after another, with a short pause between them.
 * Each part is { text, rate }: rate 1 is normal speed, lower is slower.
 * Whatever was still being said stops first. Returns a promise that
 * settles when the last part has been said (or stopped), so a game can
 * wait for a line to finish before moving on.
 */
export function say(parts) {
  stopClips();
  return new Promise((resolve) => {
    try {
      const synth = window.speechSynthesis;
      // Only stop what is playing: on some iPhones, stopping when nothing
      // plays can swallow the next line too.
      if (synth.speaking || synth.pending) synth.cancel();
      const voice = pickVoice(synth.getVoices(), chosenVoice());
      const backstop = setTimeout(resolve, sayTime(parts));
      parts.forEach(({ text, rate }, i) => {
        const speech = new SpeechSynthesisUtterance(text);
        speech.lang = voice ? voice.lang : 'en-US';
        if (voice) speech.voice = voice;
        speech.rate = rate;
        talking.add(speech);
        speech.onend = speech.onerror = () => {
          talking.delete(speech);
          if (i === parts.length - 1) { clearTimeout(backstop); resolve(); }
        };
        synth.speak(speech); // they queue up and play in order
      });
    } catch { resolve(); /* no voice on this device: the home screen says so (voiceMissing) */ }
  });
}

// Some browsers load their list of voices a moment after the page opens.
// Asking early means the list is ready by the first game.
if (canSpeak()) window.speechSynthesis.getVoices();

/**
 * Say one line. Heart (a recorded voice, src/clips.js) says it if every
 * sentence has a recording; otherwise the device's voice says it, a little
 * slower than normal speech. The promise settles when it has been said.
 */
export function speak(text) {
  const device = () => (canSpeak() ? say([{ text, rate: 0.9 }]) : Promise.resolve());
  const names = heartOn() ? clipsFor(text, knownClips()) : null;
  if (!names) return device();
  if (canSpeak()) {
    const synth = window.speechSynthesis;
    if (synth.speaking || synth.pending) synth.cancel(); // stop a line the device was still saying
  }
  return playClips(names).then((played) => (played ? undefined : device()));
}

/**
 * Phones only let a page talk after the player has touched it. The first
 * touch says nothing, out loud, which opens the way for every line after.
 */
export function unlockVoice() {
  if (!canSpeak()) return;
  document.addEventListener('pointerdown', () => {
    try { window.speechSynthesis.speak(new SpeechSynthesisUtterance('')); } catch { /* nothing to unlock */ }
  }, { once: true });
}

/**
 * True if this device has no English voice stored on it, so the app would
 * be silent. Voices can take a moment to load, so this waits up to 2 seconds.
 */
export async function voiceMissing() {
  if (!canSpeak()) return true;
  const synth = window.speechSynthesis;
  const found = () => pickVoice(synth.getVoices()) !== null;
  if (found()) return false;
  await new Promise((resolve) => {
    synth.addEventListener?.('voiceschanged', resolve, { once: true });
    setTimeout(resolve, 2000);
  });
  return !found();
}
