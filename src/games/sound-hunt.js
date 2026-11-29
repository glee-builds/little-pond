// sound-hunt.js: Sound Hunt.
//
// A picture is shown and the voice says its word ("sun"). The player taps
// the letter the word starts with. Tapping a letter first plays its sound
// (a grown-up's recording, src/sounds.js), so the player hears "sss" and
// "mmm" and matches the sound, not the letter's name. At the top level
// some rounds ask for the last sound instead ("sun" ends with n).
// It builds hearing the separate sounds in a word, the step before
// spelling. (Like the other sound games, it shows the player letters.)
//
// The word is always said aloud, so the player never has to name the
// picture: a dog the player calls "puppy" is still heard as "dog".

import { createRandom } from '../seed.js';
import { make, button } from '../ui.js';
import { answerCards, playRounds } from '../scene.js';
import { speak } from '../voice.js';
import { ENOUGH, loadWords, recorded, play } from '../sounds.js';

export const meta = {
  title: 'Sound Hunt', kind: 'sounds', levels: 3, css: true,
  art: `<svg viewBox="0 0 120 52" width="120" height="52" font-family="inherit" font-size="30" font-weight="700" text-anchor="middle">
    <text x="26" y="36" font-size="32">☀️</text>
    <rect x="58" y="8" width="26" height="36" rx="8" fill="var(--surface)" stroke="var(--words)" stroke-width="3"/><text x="71" y="36" fill="var(--words-ink)">s</text>
    <rect x="90" y="8" width="26" height="36" rx="8" fill="var(--surface)" stroke="var(--border)" stroke-width="3"/><text x="103" y="36" fill="var(--words-ink)">m</text></svg>`,
};

export const ROUNDS = 4;
// At each level: how many letters to choose from, and whether some rounds ask for the last sound.
const LEVELS = [{ letters: 2, last: false }, { letters: 3, last: false }, { letters: 3, last: true }];
const rule = (level) => LEVELS[level - 1] ?? LEVELS.at(-1);

// Sounds a young ear can mix up: a wrong letter never sits beside one from its own group.
// (c and k and q are the same sound; x is two sounds; vowels never start or end these words.)
const CLOSE = ['bp', 'dt', 'mn', 'ckqg', 'fv', 'szx', 'jg', 'lr', 'wr'];
const close = (a, b) => a === b || CLOSE.some((group) => group.includes(a) && group.includes(b));
const CONSONANTS = [...'bcdfghjklmnprstvwz']; // no q, x, or y: not one plain sound

/** The letter a round asks for. */
export const target = ({ word, ask }) => (ask === 'last' ? word.at(-1) : word[0]);

/** The letters that can be wrong choices for `letter` in `word`: recorded, not in the word, and not close to the answer. */
export const decoys = (word, letter, letters) => CONSONANTS.filter((other) => letters.includes(other)
  && !word.includes(other) && !close(other, letter));

/** The words that can be asked: the asked letter is recorded, with enough wrong letters to go with it. */
export function usable(words, letters, level = 1) {
  const need = rule(level).letters - 1;
  const has = new Set(letters);
  return words.filter(({ word }) => [word[0], word.at(-1)].every((letter) => has.has(letter)
    && decoys(word, letter, letters).length >= need));
}

// What the app hands to generate (after the seed and level), and whether there is enough to play.
export const data = async () => [await loadWords(), [...await recorded()]];
export const available = async () => usable(...await data()).length >= ENOUGH;

/**
 * The day's rounds: each is { word, picture, ask, choices }. `ask` is
 * 'first' or 'last' (the top level takes turns); `choices` are 2 or 3
 * letters, one of them right.
 */
export function generate(seed, level = 1, words = [], letters = []) {
  const random = createRandom(seed);
  const { letters: count, last } = rule(level);
  const rounds = random.shuffle(usable(words, letters, level)).slice(0, ROUNDS).map(({ word, picture }, i) => {
    const ask = last && i % 2 === 1 ? 'last' : 'first';
    const right = target({ word, ask });
    // Wrong letters are also never close to each other, so each sounds clearly different.
    const wrong = [];
    for (const letter of random.shuffle(decoys(word, right, letters))) {
      if (wrong.length < count - 1 && !wrong.some((other) => close(other, letter))) wrong.push(letter);
    }
    return { word, picture, ask, choices: random.shuffle([right, ...wrong]) };
  });
  return { level, rounds };
}

export const check = (round, answer) => answer === target(round);

/** Confirm every round can be answered: one right letter, and wrong ones that sound different from it and from each other. */
export function verify(puzzle) {
  const problems = [];
  const { letters: count, last } = rule(puzzle.level);
  if (puzzle.rounds.length !== ROUNDS) problems.push(`${puzzle.rounds.length} rounds, not ${ROUNDS}`);
  puzzle.rounds.forEach((round, i) => {
    const say = (problem) => problems.push(`round ${i + 1}: ${problem}`);
    const { word, ask, choices } = round;
    if (!/^[a-z]{3}$/.test(word)) say(`"${word}" is not three letters`);
    if (puzzle.rounds.slice(0, i).some((before) => before.word === word)) say(`"${word}" comes twice`);
    if (ask !== 'first' && !(last && ask === 'last')) say(`asks for the ${ask} sound at level ${puzzle.level}`);
    if (choices.length !== count || new Set(choices).size !== count) say(`not ${count} different letters`);
    if (choices.filter((letter) => check(round, letter)).length !== 1) say('not exactly one right letter');
    choices.forEach((a, x) => choices.forEach((b, y) => { if (x < y && close(a, b)) say(`${a} and ${b} sound too alike`); }));
    if (choices.some((letter) => !check(round, letter) && word.includes(letter))) say('a wrong letter is in the word');
  });
  return { ok: problems.length === 0, problems };
}

const line = ({ word, ask }) => `${word[0].toUpperCase()}${word.slice(1)}. Which letter does ${word} ${ask === 'last' ? 'end' : 'start'} with?`;

export function render(container, puzzle, onDone, session) {
  playRounds(container, puzzle, onDone, session, {
    prompt: line,
    check,
    draw(stage, round, answer) {
      // The picture: tap it to hear the word again.
      const picture = button('sh-picture', round.picture, () => speak(round.word));
      picture.setAttribute('aria-label', `Hear ${round.word}`);
      // A letter plays its sound, then counts as the answer.
      let hearing = false;
      const cards = answerCards(round.choices, (card, letter) => card.append(make('span', 'sh-letter', letter)), async (letter, card) => {
        if (hearing) return;
        hearing = true;
        card.classList.add('sh-hearing');
        await play(letter);
        card.classList.remove('sh-hearing');
        hearing = false;
        answer(letter, card);
      });
      cards.node.classList.add('sh-letters');
      stage.append(picture, cards.node);
      return () => {
        cards.markRight(target(round));
        return `${round.word} ${round.ask === 'last' ? 'ends' : 'starts'} with ${target(round)}`;
      };
    },
  });
}
