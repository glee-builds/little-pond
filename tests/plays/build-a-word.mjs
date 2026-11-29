// How tests/screens.mjs plays Build a Word (see tests/plays/how-many.mjs for
// what each piece is). Tiles are moved the tap-tap way: tap a tile, tap a box.
// Letter sounds are put on the "phone" the same way for every sound game.

export { setup } from './sounds-setup.mjs';

export const ready = `Boolean(G.querySelector('.baw-box')) && G.querySelectorAll('.baw-tray .baw-tile').length > 1`;

// Put each letter the word needs in its box, then wait for the word to be said.
export const right = `{
  const boxes = [...G.querySelectorAll('.baw-box')];
  [...G.round.word].forEach((letter, i) => {
    if (boxes[i].querySelector('.baw-letter, .baw-tile')) return;
    const tile = [...G.querySelectorAll('.baw-tray .baw-tile')].find((one) => one.dataset.letter === letter);
    tile.click(); boxes[i].click();
  });
  await wait(700);
}`;

// A tile in a box it doesn't belong in: one miss.
export const wrong = `{
  const boxes = [...G.querySelectorAll('.baw-box')];
  const at = boxes.findIndex((box) => !box.querySelector('.baw-letter, .baw-tile'));
  const tile = [...G.querySelectorAll('.baw-tray .baw-tile')].find((one) => one.dataset.letter !== G.round.word[at]);
  tile.click(); boxes[at].click();
}`;

export const extra = `
  const boxes = [...G.querySelectorAll('.baw-box')];
  if (boxes.length !== 3) return 'not 3 boxes';
  const at = boxes.findIndex((box) => !box.querySelector('.baw-letter, .baw-tile'));
  const tile = [...G.querySelectorAll('.baw-tray .baw-tile')].find((one) => one.dataset.letter === G.round.word[at]);
  tile.click(); boxes[at].click();
  return boxes[at].querySelector('.baw-tile') ? '' : 'tapping a tile and then its box did not put it there';`;
