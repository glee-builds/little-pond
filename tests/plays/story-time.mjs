// How tests/screens.mjs plays Story Time (see tests/plays/how-many.mjs for
// what each piece is). The book is read first: `start` turns its pages until
// the rounds begin.

export const start = `G.querySelector('.st-next')?.click();`;

export const ready = `G.querySelectorAll('.choice').length > 2`;

// The pages in the order they happened, for an order round.
const order = `G.round.cards.map(({ page }) => page).sort((a, b) => a - b)`;
const tap = (value) => `[...G.querySelectorAll('.choice')].find((card) => card.getAttribute('aria-label') === String(${value})).click();`;

export const right = `{
  const round = G.round;
  if (round.kind === 'question') ${tap('round.word')}
  else if (round.kind === 'first') ${tap(`${order}[0]`)}
  else for (const page of ${order}) ${tap('page')}
}`;

// A wrong answer: another picture or word, or the last picture first.
export const wrong = `{
  const round = G.round;
  if (round.kind === 'question') ${tap('round.choices.find(({ word }) => word !== round.word).word')}
  else ${tap(`${order}.at(-1)`)}
}`;

export const extra = `
  if (G.querySelector('.st-page')) return 'the book is still showing';
  const round = G.round;
  if (round.kind !== 'order') return '';
  const pages = ${order};
  ${tap('pages[0]')}
  return G.querySelector('.count-badge')?.textContent === '1' ? '' : 'the first picture tapped did not get its number';`;
