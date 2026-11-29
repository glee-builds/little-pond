// hear-the-word.js: Hear the Word.
//
// The voice says a word ("frog"), and three written words wait on cards.
// The player taps the one that says it. Level 1 uses three-letter words
// that each start with a different letter, so the first sound is enough.
// Level 2 mixes in four-letter words, and one wrong card starts with the
// same letter. Level 3 uses four- and five-letter words, two starting
// alike. It builds reading: matching the sounds heard to the letters seen.
// (Like the other sound games, it shows the player letters.)

import { createRandom } from '../seed.js';
import { make } from '../ui.js';
import { answerCards, playRounds } from '../scene.js';
import { loadWords, loadLongWords } from '../sounds.js';

export const meta = {
  title: 'Hear the Word', kind: 'sounds', levels: 3, css: true,
  art: `<svg viewBox="0 0 120 52" width="120" height="52" font-family="inherit" font-size="20" font-weight="700" text-anchor="middle">
    <text x="18" y="34" font-size="26">🔊</text>
    <rect x="38" y="6" width="78" height="20" rx="6" fill="var(--surface)" stroke="var(--words)" stroke-width="2"/><text x="77" y="22" fill="var(--words-ink)" font-size="16">frog</text>
    <rect x="38" y="28" width="78" height="20" rx="6" fill="var(--surface)" stroke="var(--border)" stroke-width="2"/><text x="77" y="44" fill="var(--words-ink)" font-size="16">crab</text></svg>`,
};

export const ROUNDS = 4;
// At each level: the word lengths asked, and how many wrong cards start with the same letter.
const LEVELS = [{ sizes: [3], alike: 0 }, { sizes: [3, 4], alike: 1 }, { sizes: [4, 5], alike: 2 }];
const CARDS = 3;
const rule = (level) => LEVELS[level - 1] ?? LEVELS.at(-1);

// The words, from both lists, as plain strings.
export const data = async () => [[...await loadWords(), ...await loadLongWords()].map(({ word }) => word)];

/** The day's rounds: each is { word, choices }, 3 written words, one of them right. */
export function generate(seed, level = 1, words = []) {
  const random = createRandom(seed);
  const { sizes, alike } = rule(level);
  const asked = random.shuffle(words.filter((word) => sizes.includes(word.length))).slice(0, ROUNDS);
  const rounds = asked.map((word) => {
    const others = random.shuffle(words.filter((other) => other !== word && sizes.includes(other.length)));
    const same = others.filter((other) => other[0] === word[0]).slice(0, alike);
    const wrong = [...same];
    // The rest start with a letter no other card starts with.
    for (const other of others) {
      if (wrong.length >= CARDS - 1) break;
      if (!wrong.includes(other) && ![word, ...wrong].some((taken) => taken[0] === other[0])) wrong.push(other);
    }
    return { word, choices: random.shuffle([word, ...wrong]) };
  });
  return { level, rounds };
}

export const check = (round, answer) => answer === round.word;

/** Confirm every round can be answered: 3 different words of the level's sizes, one right. */
export function verify(puzzle) {
  const problems = [];
  const { sizes, alike } = rule(puzzle.level);
  if (puzzle.rounds.length !== ROUNDS) problems.push(`${puzzle.rounds.length} rounds, not ${ROUNDS}`);
  puzzle.rounds.forEach(({ word, choices }, i) => {
    const say = (problem) => problems.push(`round ${i + 1}: ${problem}`);
    if (puzzle.rounds.slice(0, i).some((before) => before.word === word)) say(`"${word}" comes twice`);
    if (choices.length !== CARDS || new Set(choices).size !== CARDS) say(`not ${CARDS} different words`);
    if (choices.filter((choice) => choice === word).length !== 1) say('not exactly one right word');
    if (choices.some((choice) => !sizes.includes(choice.length))) say(`a word that is not ${sizes.join(' or ')} letters`);
    const starting = choices.filter((choice) => choice !== word && choice[0] === word[0]).length;
    if (starting > alike) say(`${starting} wrong words start like "${word}"`);
  });
  return { ok: problems.length === 0, problems };
}

const LINE = ({ word }) => `Find the word ${word}.`;

export function render(container, puzzle, onDone, session) {
  playRounds(container, puzzle, onDone, session, {
    prompt: LINE,
    check,
    draw(stage, round, answer) {
      const cards = answerCards(round.choices, (card, word) => card.append(make('span', 'htw-word', word)), answer);
      cards.node.classList.add('htw-cards');
      stage.append(cards.node);
      return () => {
        cards.markRight(round.word);
        return round.word;
      };
    },
  });
}
