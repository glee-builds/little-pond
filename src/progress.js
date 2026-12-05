// progress.js: the streak and which games are finished, saved on the phone.
//
// Everything is stored in the browser's localStorage on this phone only.
// Nothing is sent anywhere, and there are no accounts.
//
// Rules:
//   - A day counts toward the streak when at least one game is finished.
//   - Finishing again on the same day does not count twice.
//   - Playing on the very next day adds one. Missing a day starts over at 1.
//   - Catching up: yesterday's games can be played the next day. Finishing
//     one fills in the missed day, so the days in a row join back up.
//   - Finishing counts whether the word was found or shown: no penalties.
//   - totalDays counts every day with a finished game, ever. It never goes
//     down, so the frog on the lily pads never hops backward.
//   - results keeps how the last 10 days of each game went: easy (no
//     misses, no help), ok, or hard (needed help, or 4 or more misses).
//   - levels holds each leveled game's level. It goes up after 3 easy
//     days in a row and down after 2 hard days in a row, starting the next
//     day, so a game never changes partway through a day.
//   - stickers lists the stickers collected, oldest first (src/stickers.js).
//   - shiny lists the stickers won a second time, after the book was full;
//     rainbow lists the ones won a third time, after every one was shiny.
//   - plays counts how many days each game has been finished, ever (for
//     the grown-up page). The day-by-day history keeps the last 4 weeks.

export const STORAGE_KEY = 'little-pond.progress';
export const KEEP_DAYS = 28; // how many days of "finished" history to keep (4 weeks)

export function emptyProgress() {
  // previous: the last day and streak before lastDay, so a caught-up day
  // can join the two runs back together.
  return { streak: 0, totalDays: 0, lastDay: null, previous: null, finished: {}, plays: {}, stickers: [], shiny: [], rainbow: [], results: {}, levels: {} };
}

/** Whole days from one "YYYY-MM-DD" to another (b minus a). */
export function daysBetween(a, b) {
  const [ay, am, ad] = a.split('-').map(Number);
  const [by, bm, bd] = b.split('-').map(Number);
  return Math.round((Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)) / 86400000);
}

/** Record that `game` was finished on `day`. Returns new progress. */
export function recordFinish(progress, day, game) {
  let { streak, totalDays, lastDay, previous = null } = progress;
  if (day !== lastDay && !(progress.finished[day] || []).length) {
    // A new game day: the frog hops.
    totalDays += 1;
    if (!lastDay || day > lastDay) {
      // The usual case: a day after the last one.
      previous = lastDay ? { day: lastDay, streak } : null;
      streak = lastDay && daysBetween(lastDay, day) === 1 ? streak + 1 : 1;
      lastDay = day;
    } else if (daysBetween(day, lastDay) === 1) {
      // Catching up on the day just before the last one. It joins the last
      // day (2 days in a row), plus the run before it if that ended the day
      // before.
      const joins = previous && daysBetween(previous.day, day) === 1;
      streak = joins ? previous.streak + 2 : 2;
    }
  }

  const finished = {};
  for (const [d, games] of Object.entries(progress.finished)) {
    if (daysBetween(d, lastDay) < KEEP_DAYS) finished[d] = games;
  }
  const dayGames = finished[day] || [];
  const isNew = !dayGames.includes(game);
  finished[day] = isNew ? [...dayGames, game] : dayGames;
  const plays = { ...progress.plays };
  if (isNew) plays[game] = (plays[game] || 0) + 1;

  return { ...progress, streak, totalDays, lastDay, previous, finished, plays };
}

/**
 * The streak to show today. It still counts if the last finished day was
 * today or yesterday (today's game isn't done yet). Otherwise it's 0.
 */
export function currentStreak(progress, today) {
  if (!progress.lastDay) return 0;
  const gap = daysBetween(progress.lastDay, today);
  return gap === 0 || gap === 1 ? progress.streak : 0;
}

export const RESULTS_KEPT = 10;
export const EASY_DAYS_TO_GO_UP = 3;
export const HARD_DAYS_TO_GO_DOWN = 2;

/** How a game went: 'easy', 'ok', or 'hard'. */
export function rate({ misses = 0, helped = 0 } = {}) {
  if (helped > 0 || misses >= 4) return 'hard';
  return misses === 0 ? 'easy' : 'ok';
}

/**
 * A game's level on `day`. A level that changed on `day` itself doesn't
 * count until the next day. `startLevel` is used until the game has a
 * saved level.
 */
export function levelOf(progress, game, day, startLevel = 1) {
  const saved = progress.levels?.[game];
  if (!saved) return startLevel;
  return saved.since === day ? saved.was : saved.now;
}

/**
 * Save how `game` went on `day` ({ misses, helped }), and move its level
 * if it has more than one (`maxLevel`). Returns new progress.
 */
export function recordResult(progress, day, game, result, { maxLevel = 1, startLevel = 1 } = {}) {
  const level = progress.levels?.[game]?.now ?? startLevel;
  const entry = { day, score: rate(result), level };
  const history = [...(progress.results?.[game] || []), entry].slice(-RESULTS_KEPT);
  const results = { ...progress.results, [game]: history };

  // The days in a row at this level, newest last.
  const here = [];
  for (let i = history.length - 1; i >= 0 && history[i].level === level; i--) here.unshift(history[i].score);
  const lastAre = (count, score) => here.length >= count && here.slice(-count).every((s) => s === score);
  let now = level;
  if (lastAre(EASY_DAYS_TO_GO_UP, 'easy') && level < maxLevel) now = level + 1;
  else if (lastAre(HARD_DAYS_TO_GO_DOWN, 'hard') && level > 1) now = level - 1;

  const levels = now === level && progress.levels?.[game]
    ? progress.levels
    : { ...progress.levels, [game]: now === level ? { now, was: level, since: null } : { now, was: level, since: day } };
  return { ...progress, results, levels };
}

/**
 * How a game has gone lately, from its last 3 days: 'well' (no hard
 * days, and at least 2 easy), 'practice' (2 or more hard days), or null
 * (in between, or fewer than 2 days played).
 */
export function trend(progress, game) {
  const recent = (progress.results?.[game] || []).slice(-3).map((r) => r.score);
  if (recent.length < 2) return null;
  const count = (score) => recent.filter((s) => s === score).length;
  if (count('hard') >= 2) return 'practice';
  if (count('hard') === 0 && count('easy') >= 2) return 'well';
  return null;
}

/** Add a sticker (by id) to the collection, or to its 'shiny' or 'rainbow' copies (`tier`). Returns new progress. */
export function addSticker(progress, id, tier) {
  const list = tier || 'stickers';
  const have = progress[list] || [];
  return have.includes(id) ? progress : { ...progress, [list]: [...have, id] };
}

/** Whether `game` was finished on `day`. Without a game: whether any was. */
export function isFinished(progress, day, game) {
  const games = progress.finished[day] || [];
  return game ? games.includes(game) : games.length > 0;
}

/** How many days each game appears in a day-by-day history. */
function countPlays(finished) {
  const plays = {};
  for (const games of Object.values(finished)) for (const game of games) plays[game] = (plays[game] || 0) + 1;
  return plays;
}

/** Read saved progress. Anything missing or damaged starts fresh. */
export function load(storage = globalThis.localStorage) {
  try {
    const saved = JSON.parse(storage.getItem(STORAGE_KEY));
    if (saved && typeof saved.streak === 'number' && typeof saved.finished === 'object') {
      // Saved before totalDays existed: start from the days in the history.
      const totalDays = typeof saved.totalDays === 'number' ? saved.totalDays : Object.keys(saved.finished).length;
      // Saved before plays existed: count them from the days in the history.
      const plays = saved.plays && typeof saved.plays === 'object' ? saved.plays : countPlays(saved.finished);
      return { ...emptyProgress(), ...saved, totalDays, plays };
    }
  } catch {
    // Private browsing or damaged data: start fresh.
  }
  return emptyProgress();
}

export function save(progress, storage = globalThis.localStorage) {
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Storage can be unavailable (for example in private browsing). The
    // game still works; progress just isn't kept.
  }
}

// ---------- Putting two devices' progress together (sync, src/sync.js) ----------
//
// Each device keeps playing on its own copy, so two copies can each hold days,
// stickers and levels the other doesn't. mergeProgress puts them together so
// nothing either one has is lost, and doing it again changes nothing:
//   - finished: every day either one finished, with every game finished that day.
//   - streak: the days in a row ending on the later lastDay, counted from the
//     joined history (a copy whose run reaches further back carries its count on).
//   - totalDays and plays: never less than either copy, plus the days only the
//     other copy has.
//   - stickers, shiny, rainbow: every sticker either one has.
//   - results: each game's days from both, newest 10. levels: from the copy that
//     played that game last (the higher level if they played it on the same day).

/** The days in `finished` (a day-by-day history) on which `game` (or any game) was finished. */
const daysOf = (finished = {}, game) =>
  Object.keys(finished).filter((day) => (game ? (finished[day] || []).includes(game) : (finished[day] || []).length));

/** Days in `all` that `copy` hasn't counted: missing from its history, and not older than the history it keeps. */
function uncounted(copy, all, game) {
  const mine = new Set(daysOf(copy.finished, game));
  return all.filter((day) => !mine.has(day) && (!copy.lastDay || daysBetween(day, copy.lastDay) < KEEP_DAYS)).length;
}

/** The lists joined, each item once, in the order first seen. */
const union = (...lists) => [...new Set(lists.flatMap((list) => list || []))];

/** The last day `game` was played in `copy`'s results, or ''. */
const lastPlayed = (copy, game) => (copy.results?.[game] || []).reduce((last, r) => (r.day > last ? r.day : last), '');

/** Two copies of progress put together (see above). Either may be empty. Returns new progress. */
export function mergeProgress(a = emptyProgress(), b = emptyProgress()) {
  const copies = [{ ...emptyProgress(), ...a }, { ...emptyProgress(), ...b }];
  const lastDay = copies.map((c) => c.lastDay).filter(Boolean).sort().pop() || null;

  // Every finished day, kept for KEEP_DAYS like recordFinish does.
  const finished = {};
  for (const copy of copies) {
    for (const [day, games] of Object.entries(copy.finished || {})) {
      if (!games?.length || (lastDay && daysBetween(day, lastDay) >= KEEP_DAYS)) continue;
      finished[day] = union(finished[day], games);
    }
  }
  const days = daysOf(finished);

  // The days in a row ending on lastDay.
  let streak = 0;
  let previous = null;
  if (lastDay) {
    const have = new Set(days);
    let run = 0;
    while (run < KEEP_DAYS && have.has(addDays(lastDay, -run))) run += 1;
    streak = run;
    for (const copy of copies) {
      // A copy whose last day is inside this run carries its own count on from there.
      const gap = copy.lastDay ? daysBetween(copy.lastDay, lastDay) : -1;
      if (gap >= 0 && gap < run) streak = Math.max(streak, copy.streak + gap);
    }
    // previous: the latest day (and its streak) before lastDay, for catching up.
    const before = copies.flatMap((c) => [c.previous, c.lastDay && c.lastDay < lastDay ? { day: c.lastDay, streak: c.streak } : null])
      .filter((p) => p && p.day < lastDay)
      .sort((x, y) => (x.day < y.day ? -1 : x.day > y.day ? 1 : x.streak - y.streak));
    previous = before.pop() || null;
  }

  const totalDays = Math.max(...copies.map((c) => (c.totalDays || 0) + uncounted(c, days)));
  const plays = {};
  for (const game of union(...copies.map((c) => Object.keys(c.plays || {})).concat([Object.values(finished).flat()]))) {
    const all = daysOf(finished, game);
    plays[game] = Math.max(...copies.map((c) => (c.plays?.[game] || 0) + uncounted(c, all, game)));
  }

  const results = {};
  const levels = {};
  for (const game of union(...copies.map((c) => [...Object.keys(c.results || {}), ...Object.keys(c.levels || {})]))) {
    const byDay = new Map();
    for (const copy of copies) for (const r of copy.results?.[game] || []) if (!byDay.has(r.day)) byDay.set(r.day, r);
    if (byDay.size) results[game] = [...byDay.values()].sort((x, y) => (x.day < y.day ? -1 : x.day > y.day ? 1 : 0)).slice(-RESULTS_KEPT);
    const withLevel = copies.filter((c) => c.levels?.[game]);
    if (withLevel.length) {
      const pick = withLevel.reduce((best, c) => {
        const [mine, theirs] = [lastPlayed(c, game), lastPlayed(best, game)];
        return mine > theirs || (mine === theirs && c.levels[game].now > best.levels[game].now) ? c : best;
      });
      levels[game] = pick.levels[game];
    }
  }

  const [first, second] = copies;
  return {
    ...second,
    ...first,
    streak,
    totalDays,
    lastDay,
    previous,
    finished,
    plays,
    stickers: union(first.stickers, second.stickers),
    shiny: union(first.shiny, second.shiny),
    rainbow: union(first.rainbow, second.rainbow),
    results,
    levels,
  };
}

/** The day `count` days after "YYYY-MM-DD" `day` (before, if count is below 0). */
export function addDays(day, count) {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + count)).toISOString().slice(0, 10);
}
