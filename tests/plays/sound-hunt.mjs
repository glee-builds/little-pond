// How tests/screens.mjs plays Sound Hunt (see tests/plays/how-many.mjs for
// what each piece is). Letter sounds are put on the "phone" the same way for
// every sound game.

export { setup } from './sounds-setup.mjs';

export const ready = `Boolean(G.querySelector('.sh-picture')) && G.querySelectorAll('.sh-letters .choice').length > 1`;

const want = `(G.round.ask === 'last' ? G.round.word.at(-1) : G.round.word[0])`;
const card = (right) => `[...G.querySelectorAll('.sh-letters .choice')].find((card) => (card.getAttribute('aria-label') === ${want}) === ${right}).click(); await wait(900);`; // time for the letter's sound to load and play first

export const right = card(true);
export const wrong = card(false);

export const extra = `
  const letters = [...G.querySelectorAll('.sh-letter')].map((letter) => letter.textContent);
  if (!letters.includes(${want})) return 'the right letter is not one of the choices';
  return letters.every((letter) => /^[a-z]$/.test(letter)) ? '' : 'a choice is not one letter';`;
