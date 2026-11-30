// story-time.js: Story Time.
//
// The voice reads a picture book, one page at a time: the book's own
// picture on each page, and the words underneath for a grown-up. The
// player taps the arrow to turn the page. Then come three rounds about the
// story, all answered by tapping the book's pictures: putting some of its
// pages in order, and two questions ("Which picture shows ...?"). Level 1
// asks which of 3 pictures came first; level 2 puts 3 pictures in order;
// level 3 puts 4 in order. It builds listening: remembering what happened,
// and in what order.
//
// The books are in data/stories.json: real picture books with an open
// license (Book Dash and African Storybook), credited on the grown-up page,
// and 18 books written and drawn for Little Pond (ids starting pb-).
// Their pictures are in assets/books/. Each day gets the next book from a
// fixed shuffled order (dealForDay), so no book comes back until every
// other book has been read.

import { createRandom, dealForDay } from '../seed.js';
import { make, button, progressDots, range } from '../ui.js';
import { answerCards, playRounds } from '../scene.js';
import { speak } from '../voice.js';

export const meta = {
  title: 'Story Time', kind: 'stories', levels: 3, css: true,
  art: `<svg viewBox="0 0 120 52" width="120" height="52" font-size="30" text-anchor="middle">
    <path d="M60 10 C44 4 26 4 12 8 V46 C26 42 44 42 60 48 C76 42 94 42 108 46 V8 C94 4 76 4 60 10 Z" fill="var(--surface)" stroke="var(--stories)" stroke-width="3"/>
    <path d="M60 10 V48" stroke="var(--stories)" stroke-width="3"/>
    <text x="36" y="36" font-size="24">🐻</text><text x="84" y="36" font-size="24">🍯</text></svg>`,
};

export const MIN_PAGES = 5; // fewer, and the order round has too little to choose from
const CHOICES = 3; // pictures in a question round
const AHEAD = 3; // days of books whose pictures are fetched ahead, for playing offline
// At each level: how many of the book's pictures go in the order round, and whether only the first is asked.
const LEVELS = [{ cards: 3, firstOnly: true }, { cards: 3, firstOnly: false }, { cards: 4, firstOnly: false }];
const rule = (level) => LEVELS[level - 1] ?? LEVELS.at(-1);

let books;
const loadBooks = () => (books ??= fetch('data/stories.json').then((response) => response.json())
  .catch((error) => { books = undefined; throw error; }));

// What the app hands to generate: the books, and which day it is (so each day gets the next book).
export async function data({ day = 0 } = {}) {
  const all = await loadBooks();
  fetchAhead(all, day);
  return [all, day];
}

/** Ask for the pictures of today's book and the next few days' books, so they are saved for playing offline (sw.js). */
function fetchAhead(all, day) {
  if (typeof fetch !== 'function' || typeof window === 'undefined') return;
  const pictures = range(0, AHEAD - 1).flatMap((ahead) => bookFor(all, day + ahead)?.pages.map(({ picture }) => picture) ?? []);
  (async () => {
    for (const picture of pictures) await fetch(picture).catch(() => {}); // one at a time: never in the way
  })();
}

/** The book for `day`: the next one in a fixed shuffled order, so none comes back until all have been read. */
export const bookFor = (all, day) => dealForDay(all, 1, day, 'story-time')[0];

/**
 * The day's book and rounds. The first round puts some of the book's
 * pictures in order: { kind: 'first' | 'order', cards } where each card is
 * { page, picture }. Then two question rounds: { kind: 'question', ask,
 * say, right, choices } where choices are cards too, `right` is the page
 * whose picture answers the question, and `say` is the answer in words
 * ("Mouse tried to sleep next to the fish").
 */
export function generate(seed, level = 1, all = [], day = 0) {
  const random = createRandom(seed);
  const { cards, firstOnly } = rule(level);
  const book = bookFor(all, day);
  if (!book) return { level, book: null, rounds: [] };
  const card = (page) => ({ page, picture: book.pages[page].picture });
  // One page from each part of the book (beginning, middle, end ...), so
  // the pictures are far enough apart to tell which came first. Level 1
  // always has the first page.
  // A page marked `repeat` shows an earlier page's picture again, so it is never one to choose.
  const parts = range(0, cards - 1).map((part) => range(0, book.pages.length - 1)
    .filter((page) => !book.pages[page].repeat && Math.floor((page * cards) / book.pages.length) === part));
  const picked = parts.map((pages, part) => (firstOnly && part === 0 ? 0 : random.pick(pages)));
  const order = { kind: firstOnly ? 'first' : 'order', cards: random.shuffle(picked.map(card)) };
  const questions = book.questions.map(({ ask, right, wrong, say }) => ({
    kind: 'question', ask, say, right, choices: random.shuffle([right, ...wrong].map(card)),
  }));
  return { level, book: { id: book.id, title: book.title, pages: book.pages }, rounds: [order, ...questions] };
}

/** The pages of an order round, in the order they happened. */
const storyOrder = (round) => round.cards.map(({ page }) => page).sort((a, b) => a - b);

/**
 * Right when: for 'first', the answer is the earliest page; for 'order',
 * the answer lists the pages in story order; for a question, the answer is
 * the page whose picture answers it.
 */
export function check(round, answer) {
  if (round.kind === 'first') return answer === storyOrder(round)[0];
  if (round.kind === 'order') return Array.isArray(answer) && answer.join() === storyOrder(round).join();
  return answer === round.right;
}

/** Confirm the book has enough different pictures, and every round can be answered. */
export function verify(puzzle) {
  const problems = [];
  const { cards, firstOnly } = rule(puzzle.level);
  const { book, rounds } = puzzle;
  if (!book) return { ok: false, problems: ['no book'] };
  if (book.pages.length < MIN_PAGES) problems.push(`${book.pages.length} pages, fewer than ${MIN_PAGES}`);
  if (new Set(book.pages.map(({ picture }) => picture)).size !== book.pages.length) problems.push('two pages have the same picture');
  if (rounds.length !== 3) problems.push(`${rounds.length} rounds, not 3`);
  const [order, ...questions] = rounds;
  const own = (round) => round?.cards ?? round?.choices ?? [];
  if (rounds.some((round) => own(round).some(({ page, picture }) => book.pages[page]?.picture !== picture))) problems.push('a picture is not its page\'s');
  if (order?.kind !== (firstOnly ? 'first' : 'order')) problems.push(`the first round is not ${firstOnly ? 'first' : 'order'}`);
  if (order?.cards.length !== cards) problems.push(`${order?.cards.length} pictures to order, not ${cards}`);
  if (new Set(order?.cards.map(({ page }) => page)).size !== cards) problems.push('a page comes twice in the order round');
  if (firstOnly && !order?.cards.some(({ page }) => page === 0)) problems.push('the first page is not among the pictures');
  if (order && !check(order, order.kind === 'first' ? storyOrder(order)[0] : storyOrder(order))) problems.push('the story order is not accepted');
  questions.forEach(({ ask, right, choices }, i) => {
    const say = (problem) => problems.push(`question ${i + 1}: ${problem}`);
    if (!ask) say('no question');
    if (!questions[i].say) say('no answer to say');
    if (choices.length !== CHOICES) say(`${choices.length} choices, not ${CHOICES}`);
    if (new Set(choices.map(({ page }) => page)).size !== choices.length) say('a page comes twice');
    if (choices.filter(({ page }) => page === right).length !== 1) say('not exactly one right answer');
  });
  return { ok: problems.length === 0, problems };
}

// ---------- On the screen ----------

const LINES = {
  first: () => 'What happened first in the story? Tap the picture.',
  order: () => 'Tap the pictures in the order they happened.',
  question: (round) => round.ask,
};

/** A page's picture, in a card or on a page. */
function picture(src, className = 'st-pic') {
  const img = make('img', className);
  img.src = src;
  img.alt = '';
  img.draggable = false;
  return img;
}

/** The book, one page at a time. `onEnd` is called after the last page. */
function readBook(container, book, onEnd) {
  let at = 0;
  const dots = progressDots(book.pages.length);
  const again = button('speaker', '🔊', () => speak(book.pages[at].text));
  again.setAttribute('aria-label', 'Read this page again');
  const top = make('div', 'scene-top');
  top.append(again, dots.node);
  const page = make('div', 'st-page');
  const next = button('round-button st-next', '➜', () => {
    if (at === book.pages.length - 1) return onEnd();
    at += 1;
    show();
  });
  next.setAttribute('aria-label', 'Turn the page');
  container.classList.add('scene', 'st-reading');
  container.replaceChildren(top, page, next);

  function show() {
    dots.update(at);
    const { picture: src, text } = book.pages[at];
    page.replaceChildren(picture(src, 'st-scene'), make('p', 'st-text', text));
    if (book.pages[at + 1]) new Image().src = book.pages[at + 1].picture; // ready before the page turns
    next.classList.remove('st-ready');
    const words = at === 0 ? `${book.title}. ${text}`.trim() : text;
    // The arrow glows once the page has been read, to say "turn the page".
    const shown = at;
    // A page with only a picture has nothing to say: the arrow glows right away.
    (words ? speak(words) : Promise.resolve()).then(() => { if (at === shown) next.classList.add('st-ready'); });
  }
  show();
}

export function render(container, puzzle, onDone, session) {
  const play = () => {
    container.classList.remove('st-reading');
    playRounds(container, puzzle, onDone, session, {
      prompt: (round) => LINES[round.kind](round),
      check,
      draw(stage, round, answer) {
        if (round.kind === 'question') {
          const cards = answerCards(round.choices.map(({ page }) => page),
            (card, page, i) => card.append(picture(round.choices[i].picture)), answer);
          cards.node.classList.add('st-cards');
          stage.append(cards.node);
          return () => {
            cards.markRight(round.right);
            return round.say;
          };
        }
        const pages = round.cards.map(({ page }) => page);
        const right = storyOrder(round);
        if (round.kind === 'first') {
          const cards = answerCards(pages, (card, page, i) => card.append(picture(round.cards[i].picture)), answer);
          cards.node.classList.add('st-cards');
          stage.append(cards.node);
          return () => {
            cards.markRight(right[0]);
            return 'That came first';
          };
        }
        // In order: tapping the next picture pins its number on it. A picture
        // out of order is a miss, and the ones already tapped stay.
        const tapped = [];
        const cards = answerCards(pages, (card, page, i) => card.append(picture(round.cards[i].picture)), (page, card) => {
          if (tapped.includes(page)) return;
          const tried = [...tapped, page];
          if (page !== right[tapped.length]) return answer(tried, card);
          tapped.push(page);
          card.append(make('span', 'count-badge', String(tapped.length)));
          card.classList.add('st-placed');
          if (tapped.length === right.length) answer([...tapped], card);
        });
        cards.node.classList.add('st-cards', `st-cards-${pages.length}`);
        stage.append(cards.node);
        return () => {
          for (const page of right) cards.markRight(page);
          return 'That is how the story went';
        };
      },
    });
  };
  // Picking up partway through: the story has been heard already.
  if (session.saved) play();
  else readBook(container, puzzle.book, play);
}
