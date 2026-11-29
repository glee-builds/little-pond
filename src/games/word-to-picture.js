// word-to-picture.js: Word to Picture.
//
// A written word is shown in big letters, with pictures below. The player
// reads the word and taps its picture. Tapping a letter plays its sound (a
// grown-up's recording, src/sounds.js), so the word can be sounded out one
// letter at a time; the word itself is never said until it is answered.
// Level 1 uses three-letter words, level 2 four-letter words, and level 3
// four- and five-letter words with 4 pictures. The longer words can all be
// read sound by sound (data/long-words.json: no sh, th, or silent e).
// It builds reading a word on its own, the next step after Slide.

import { createRandom } from '../seed.js';
import { make, button } from '../ui.js';
import { pictureCards, playRounds } from '../scene.js';
import { loadWords, loadLongWords, names, play } from '../sounds.js';

export const meta = {
  title: 'Word to Picture', kind: 'sounds', levels: 3, css: true,
  art: `<svg viewBox="0 0 120 52" width="120" height="52" font-family="inherit" font-size="22" font-weight="700" text-anchor="middle">
    <text x="34" y="32" fill="var(--words-ink)">frog</text><text x="94" y="36" font-size="30">🐸</text></svg>`,
};

export const ROUNDS = 4;
// At each level: the word lengths asked, and how many pictures to choose from.
const LEVELS = [{ sizes: [3], pictures: 3 }, { sizes: [4], pictures: 3 }, { sizes: [4, 5], pictures: 4 }];
const rule = (level) => LEVELS[level - 1] ?? LEVELS.at(-1);

// Both word lists: { word, picture, also }.
export const data = async () => [[...await loadWords(), ...await loadLongWords()]];

/** The day's rounds: each is { word, choices }, where choices are pictures ({ word, picture }), one of them the word's. */
export function generate(seed, level = 1, words = []) {
  const random = createRandom(seed);
  const { sizes, pictures } = rule(level);
  const asked = random.shuffle(words.filter(({ word }) => sizes.includes(word.length))).slice(0, ROUNDS);
  const rounds = asked.map((right) => {
    // A wrong picture is never one the player might call by the right word (a runner is not a "man").
    const wrong = random.shuffle(words.filter((other) => !names(other).some((name) => names(right).includes(name)))).slice(0, pictures - 1);
    return { word: right.word, choices: random.shuffle([right, ...wrong]).map(({ word, picture }) => ({ word, picture })) };
  });
  return { level, rounds };
}

export const check = (round, answer) => answer === round.word;

/** Confirm every round can be answered: a word of the level's size, and different pictures, one of them right. */
export function verify(puzzle) {
  const problems = [];
  const { sizes, pictures } = rule(puzzle.level);
  if (puzzle.rounds.length !== ROUNDS) problems.push(`${puzzle.rounds.length} rounds, not ${ROUNDS}`);
  puzzle.rounds.forEach(({ word, choices }, i) => {
    const say = (problem) => problems.push(`round ${i + 1}: ${problem}`);
    if (!sizes.includes(word.length)) say(`"${word}" is not ${sizes.join(' or ')} letters`);
    if (puzzle.rounds.slice(0, i).some((before) => before.word === word)) say(`"${word}" comes twice`);
    if (choices.length !== pictures || new Set(choices.map((choice) => choice.picture)).size !== pictures) say(`not ${pictures} different pictures`);
    if (choices.filter((choice) => choice.word === word).length !== 1) say('not exactly one right picture');
  });
  return { ok: problems.length === 0, problems };
}

const LINE = 'Read the word. Which picture is it?';

export function render(container, puzzle, onDone, session) {
  playRounds(container, puzzle, onDone, session, {
    prompt: () => LINE,
    check,
    draw(stage, round, answer) {
      const word = make('div', 'wtp-word');
      for (const letter of round.word) word.append(button('wtp-letter', letter, () => play(letter)));
      const cards = pictureCards(round.choices, answer);
      stage.append(word, cards.node);
      return () => {
        cards.markRight(round.word);
        return round.word;
      };
    },
  });
}
