// build-a-word.js: Build a Word.
//
// A picture is shown and the voice says its word ("sun"). Under it are
// three boxes, one for each sound, and letter tiles below. The player
// drags each tile to its box (or taps the tile, then the box). Picking a
// tile up plays its sound (a grown-up's recording, src/sounds.js), and a
// tile that lands in its box plays it again. Once every box is full, the
// word is said. At level 1 the middle vowel is already in place (short
// vowels are the hardest sounds to hear); at level 3 two extra tiles
// don't belong.
// It builds spelling: hearing each sound in a word and finding its letter.

import { createRandom } from '../seed.js';
import { make, button } from '../ui.js';
import { draggable, playRounds } from '../scene.js';
import { speak } from '../voice.js';
import { ENOUGH, loadWords, recorded, play } from '../sounds.js';

export const meta = {
  title: 'Build a Word', kind: 'sounds', levels: 3, css: true,
  art: `<svg viewBox="0 0 120 52" width="120" height="52" font-family="inherit" font-size="26" font-weight="700" text-anchor="middle">
    ${['c', 'a', ''].map((letter, i) => `<rect x="${8 + i * 38}" y="6" width="32" height="40" rx="8" fill="var(--surface)" stroke="var(--words)" stroke-width="3" stroke-dasharray="${letter ? '0' : '5 4'}"/><text x="${24 + i * 38}" y="35" fill="var(--words-ink)">${letter}</text>`).join('')}</svg>`,
};

export const ROUNDS = 4;
// At each level: whether the middle vowel is given, and how many tiles that don't belong.
const LEVELS = [{ vowel: true, extra: 0 }, { vowel: false, extra: 0 }, { vowel: false, extra: 2 }];
const rule = (level) => LEVELS[level - 1] ?? LEVELS.at(-1);

// Sounds a young ear can mix up: a tile that doesn't belong never sounds like one that does.
const CLOSE = ['bp', 'dt', 'mn', 'ckqg', 'fv', 'szx', 'jg', 'lr', 'wr', 'ae', 'ei', 'ou'];
const close = (a, b) => a === b || CLOSE.some((group) => group.includes(a) && group.includes(b));
const PLAIN = [...'abcdefghijklmnoprstuvwz']; // no q, x, or y: not one plain sound

/** Tiles that could be extras for `word`: recorded, and sounding unlike every letter in it. */
const extras = (word, letters) => PLAIN.filter((letter) => letters.includes(letter) && ![...word].some((own) => close(own, letter)));

/** The words that can be built: three different letters, every one recorded, with enough extra tiles for the level. */
export function usable(words, letters, level = 1) {
  const has = new Set(letters);
  // Left out: a word with a letter twice (mom), whose two tiles could go either way
  // round, and a word with x (box), which is two sounds in one letter.
  return words.filter(({ word }) => new Set(word).size === 3 && !word.includes('x') && [...word].every((letter) => has.has(letter)) && extras(word, letters).length >= rule(level).extra);
}

// What the app hands to generate (after the seed and level), and whether there is enough to play.
export const data = async () => [await loadWords(), [...await recorded()]];
export const available = async () => usable(...await data()).length >= ENOUGH;

/**
 * The day's rounds: each is { word, picture, given, tiles }. `given` lists
 * the boxes already filled (the middle one at level 1); `tiles` are the
 * letters to place, mixed up, with any extras.
 */
export function generate(seed, level = 1, words = [], letters = []) {
  const random = createRandom(seed);
  const { vowel, extra } = rule(level);
  const rounds = random.shuffle(usable(words, letters, level)).slice(0, ROUNDS).map(({ word, picture }) => {
    const given = vowel ? [1] : [];
    const needed = [...word].filter((_, i) => !given.includes(i));
    const more = [];
    for (const letter of random.shuffle(extras(word, letters))) {
      if (more.length < extra && !more.some((other) => close(other, letter))) more.push(letter);
    }
    return { word, picture, given, tiles: random.shuffle([...needed, ...more]) };
  });
  return { level, rounds };
}

/** `answer` is the letter in each box (null while empty): right when they spell the word. */
export const check = (round, answer) => answer.join('') === round.word;

/** Confirm every round can be built, and extra tiles never fit or sound like a letter that does. */
export function verify(puzzle) {
  const problems = [];
  const { vowel, extra } = rule(puzzle.level);
  if (puzzle.rounds.length !== ROUNDS) problems.push(`${puzzle.rounds.length} rounds, not ${ROUNDS}`);
  puzzle.rounds.forEach((round, i) => {
    const say = (problem) => problems.push(`round ${i + 1}: ${problem}`);
    const { word, given, tiles } = round;
    if (!/^[a-z]{3}$/.test(word)) say(`"${word}" is not three letters`);
    if (puzzle.rounds.slice(0, i).some((before) => before.word === word)) say(`"${word}" comes twice`);
    if (given.join() !== (vowel ? '1' : '')) say(`the wrong boxes are filled in at level ${puzzle.level}`);
    const needed = [...word].filter((_, at) => !given.includes(at));
    const left = [...tiles];
    for (const letter of needed) {
      const at = left.indexOf(letter);
      if (at === -1) say(`no tile for ${letter}`);
      else left.splice(at, 1);
    }
    if (left.length !== extra) say(`${left.length} extra tiles, not ${extra}`);
    for (const letter of left) if ([...word].some((own) => close(own, letter))) say(`the extra ${letter} sounds like a letter in ${word}`);
    if (!check(round, [...word])) say('the right spelling is not accepted');
  });
  return { ok: problems.length === 0, problems };
}

const LINE = ({ word }) => `${word[0].toUpperCase()}${word.slice(1)}. Put the letters in the boxes to make ${word}.`;
const BEAT = 500; // after the last tile, time for its sound before the word is said

export function render(container, puzzle, onDone, session) {
  playRounds(container, puzzle, onDone, session, {
    prompt: LINE,
    check,
    draw(stage, round, answer) {
      const letters = [...round.word];
      const picture = button('baw-picture', round.picture, () => speak(round.word));
      picture.setAttribute('aria-label', `Hear ${round.word}`);

      // The boxes, one for each sound. A filled box plays its sound when tapped.
      const placed = letters.map((letter, i) => (round.given.includes(i) ? letter : null));
      const row = make('div', 'baw-boxes');
      const boxes = letters.map((_, i) => {
        const box = row.appendChild(button('baw-box'));
        box.setAttribute('aria-label', `Box ${i + 1}`);
        if (placed[i]) {
          box.append(make('span', 'baw-letter', placed[i]));
          box.classList.add('baw-given');
        }
        box.addEventListener('click', () => { if (placed[i]) play(placed[i]); });
        return box;
      });

      let over = false;
      const tray = make('div', 'baw-tray');
      const tiles = round.tiles.map((letter) => {
        const tile = tray.appendChild(make('span', 'baw-tile', letter));
        tile.dataset.letter = letter;
        tile.setAttribute('role', 'button');
        tile.setAttribute('aria-label', letter);
        tile.addEventListener('pointerdown', () => { if (!over) play(letter); });
        draggable(tile, {
          targets: () => boxes,
          canMove: () => !over && tile.parentNode === tray,
          onDrop(i) {
            if (placed[i]) return; // already full: nothing happens
            const tried = placed.map((at, j) => (j === i ? letter : at));
            // The wrong box is a miss, and the tile goes back to the tray.
            if (letters[i] !== letter) return answer(tried, boxes[i]);
            placed[i] = letter;
            boxes[i].append(tile);
            play(letter);
            if (!placed.includes(null)) {
              over = true;
              setTimeout(() => answer([...placed], row), BEAT);
            }
          },
        });
        return tile;
      });

      stage.append(picture, row, tray);
      return () => {
        over = true;
        letters.forEach((letter, i) => {
          if (placed[i]) return;
          const tile = tiles.find((one) => one.dataset.letter === letter && one.parentNode === tray);
          placed[i] = letter;
          boxes[i].append(tile ?? make('span', 'baw-tile', letter));
        });
        row.classList.add('right');
        return round.word;
      };
    },
  });
}
