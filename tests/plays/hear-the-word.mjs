// How tests/screens.mjs plays Hear the Word (see tests/plays/how-many.mjs
// for what each piece is). It needs no recordings: the voice says the word.

export const ready = `G.querySelectorAll('.htw-cards .choice').length === 3`;

const card = (right) => `[...G.querySelectorAll('.htw-cards .choice')].find((card) => (card.getAttribute('aria-label') === G.round.word) === ${right}).click();`;

export const right = card(true);
export const wrong = card(false);

export const extra = `
  const words = [...G.querySelectorAll('.htw-word')].map((word) => word.textContent);
  return words.includes(G.round.word) ? '' : 'the word said is not one of the cards';`;
