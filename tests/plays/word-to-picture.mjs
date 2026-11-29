// How tests/screens.mjs plays Word to Picture (see tests/plays/how-many.mjs
// for what each piece is). Letter sounds are put on the "phone" the same
// way for every sound game, so tapping a letter plays something.

export { setup } from './sounds-setup.mjs';

export const ready = `Boolean(G.querySelector('.wtp-letter')) && G.querySelectorAll('.choice').length > 2`;

const card = (right) => `[...G.querySelectorAll('.choice')].find((card) => (card.getAttribute('aria-label') === G.round.word) === ${right}).click();`;

export const right = card(true);
export const wrong = card(false);

export const extra = `
  const letters = [...G.querySelectorAll('.wtp-letter')].map((letter) => letter.textContent).join('');
  if (letters !== G.round.word) return 'the letters do not spell the word';
  G.querySelector('.wtp-letter').click();
  return '';`;
