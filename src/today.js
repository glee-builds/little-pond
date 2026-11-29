// today.js: which games make up "Today's set".
//
// A day's set is 2 number games and 2 sound games (3 and 1 if only one
// sound game can be played; all number games until one can), then a story
// to end on. With fewer games than that, the set is every game there is.
// Each group comes around in a fixed shuffled order, so no game is left out.

import { dealForDay } from './seed.js';

export const SET_SIZE = 4; // number and sound games a day; the story comes after them
const SOUNDS = 2; // sound games a day, when there are that many

/**
 * Today's games, in playing order. `groups` has the names of the games
 * that can be played in each group: { numbers, sounds, stories }.
 * `dayNumber` counts days from a fixed start date.
 */
export function todaysSet({ numbers, sounds = [], stories = [] }, dayNumber) {
  const sound = sounds.length ? dealForDay(sounds, Math.min(SOUNDS, sounds.length), dayNumber, 'sounds') : [];
  const count = Math.min(SET_SIZE - sound.length, numbers.length);
  const story = stories.length ? dealForDay(stories, 1, dayNumber, 'stories') : [];
  return [...dealForDay(numbers, count, dayNumber, 'numbers'), ...sound, ...story];
}
