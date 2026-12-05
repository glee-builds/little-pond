// sw.js: the service worker. It lets Duck Pond open without internet, and
// keeps the phone from mixing old and new files after an update.
//
// A service worker is a small script the phone keeps between the app and
// the internet. This one works like this:
//   - Online: always ask for the newest copy of each file (so an update
//     shows up right away, all at once), and save that copy.
//   - Offline: use the saved copy.
//   - When it's first installed, it saves every file in FILES, so every
//     game works offline even before it has been opened.
//
// When you add a file the app needs (a new game, a data file, an image),
// add it to FILES. tests/offline.test.js fails if one is missing.

// The owner's other apps share this web address, so their caches live alongside ours.
const PREFIX = 'little-pond-';
const CACHE = PREFIX + 'v1';
// Heart's recordings (audio/heart/, listed in its index.json) live in their
// own cache. A clip's name comes from its words, so a saved clip never goes
// out of date: it is played from the cache without asking the internet.
const CLIPS = PREFIX + 'heart';
const CLIP_FOLDER = 'audio/heart/';
// Story Time's book pictures (assets/books/) live in their own cache too,
// saved as they are first shown (Story Time also fetches the next few
// days' books ahead). A picture never changes, so it is used from the cache.
const BOOKS = PREFIX + 'books';
const BOOK_FOLDER = 'assets/books/';

// Every file the app needs, relative to this file. './' is the app itself.
const FILES = [
  './',
  'index.html',
  'styles.css',
  'manifest.webmanifest',
  'src/app.js',
  'src/clips.js',
  'src/pond.js',
  'src/mix.js',
  'src/progress.js',
  'src/sync.js',
  'src/rounds.js',
  'src/scene.js',
  'src/seed.js',
  'src/sounds.js',
  'src/stickers.js',
  'src/today.js',
  'src/ui.js',
  'src/voice.js',
  'src/games/add-take.js',
  'src/games/build-a-word.css',
  'src/games/build-a-word.js',
  'src/games/compare.js',
  'src/games/counting.js',
  'src/games/groups.css',
  'src/games/groups.js',
  'src/games/hear-the-word.css',
  'src/games/hear-the-word.js',
  'src/games/hop-away.css',
  'src/games/hop-away.js',
  'src/games/how-many.js',
  'src/games/index.js',
  'src/games/join.css',
  'src/games/join.js',
  'src/games/match-the-number.css',
  'src/games/match-the-number.js',
  'src/games/more-or-fewer.css',
  'src/games/more-or-fewer.js',
  'src/games/one-more.css',
  'src/games/one-more.js',
  'src/games/order.css',
  'src/games/order.js',
  'src/games/patterns.css',
  'src/games/patterns.js',
  'src/games/shapes-patterns.js',
  'src/games/shapes.css',
  'src/games/shapes.js',
  'src/games/share-sort.js',
  'src/games/sort.css',
  'src/games/sort.js',
  'src/games/sound-hunt.css',
  'src/games/sound-hunt.js',
  'src/games/story-time.css',
  'src/games/story-time.js',
  'src/games/word-to-picture.css',
  'src/games/word-to-picture.js',
  'audio/heart/index.json',
  'audio/letters/a.mp3',
  'audio/letters/b.mp3',
  'audio/letters/c.mp3',
  'audio/letters/d.mp3',
  'audio/letters/e.mp3',
  'audio/letters/f.mp3',
  'audio/letters/g.mp3',
  'audio/letters/h.mp3',
  'audio/letters/i.mp3',
  'audio/letters/j.mp3',
  'audio/letters/k.mp3',
  'audio/letters/l.mp3',
  'audio/letters/m.mp3',
  'audio/letters/n.mp3',
  'audio/letters/o.mp3',
  'audio/letters/p.mp3',
  'audio/letters/q.mp3',
  'audio/letters/r.mp3',
  'audio/letters/s.mp3',
  'audio/letters/t.mp3',
  'audio/letters/u.mp3',
  'audio/letters/v.mp3',
  'audio/letters/w.mp3',
  'audio/letters/x.mp3',
  'audio/letters/y.mp3',
  'audio/letters/z.mp3',
  'data/long-words.json',
  'data/stories.json',
  'data/words.json',
  'assets/apple-touch-icon.png',
  'assets/duck.svg',
  'assets/icon-192.png',
  'assets/icon-512.png',
  'assets/icon.svg',
  'assets/fonts/andika-latin-400-normal.woff2',
  'assets/fonts/andika-latin-700-normal.woff2',
];

// First install: save every file. `cache: 'reload'` skips the browser's own
// short-term copies, so the saved set is all from the same version.
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(FILES.map((file) => new Request(file, { cache: 'reload' }))))
      .then(saveClips)
      .then(() => self.skipWaiting()),
  );
});

/** Save every clip in Heart's list that isn't saved yet. A clip that fails is skipped: it is saved the first time it plays. */
async function saveClips() {
  try {
    const cache = await caches.open(CLIPS);
    const names = await (await fetch(`${CLIP_FOLDER}index.json`, { cache: 'reload' })).json();
    const saved = new Set((await cache.keys()).map((request) => request.url));
    const missing = names.map((name) => new URL(`${CLIP_FOLDER}${name}.mp3`, self.location).href).filter((url) => !saved.has(url));
    for (let i = 0; i < missing.length; i += 20) {
      await Promise.all(missing.slice(i, i + 20).map((url) => cache.add(url).catch(() => {})));
    }
  } catch { /* offline or no list: the clips are saved as they play */ }
}

// Clear out saved files from any older version of this worker, and start
// looking after the app right away.
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((names) => Promise.all(names.filter((name) => name.startsWith(PREFIX) && name !== CACHE && name !== CLIPS && name !== BOOKS).map((name) => caches.delete(name))))
      .then(() => self.clients.claim()),
  );
});

/** Ask the internet for the newest copy and save it; if that fails, use the saved copy. */
async function newestOrSaved(request) {
  const cache = await caches.open(CACHE);
  try {
    // `no-cache` checks with GitHub every time (a quick "has this changed?"),
    // instead of using a copy the browser kept for up to 10 minutes.
    const response = await fetch(request, { cache: 'no-cache' });
    if (response.ok) cache.put(request, response.clone());
    return response;
  } catch (error) {
    const saved = await cache.match(request, { ignoreSearch: true })
      // Opening the app itself (any address) offline: show the saved app.
      ?? (request.mode === 'navigate' ? await cache.match('index.html') : undefined);
    if (saved) return saved;
    throw error;
  }
}

/** A clip or a book picture: the saved copy if there is one; otherwise fetch it and save it. */
async function savedOrNew(request, name) {
  const cache = await caches.open(name);
  const saved = await cache.match(request);
  if (saved) return saved;
  const response = await fetch(request);
  if (response.ok) cache.put(request, response.clone());
  return response;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  // Only this app's own files. (The app makes no other requests anyway.)
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  const path = new URL(request.url).pathname;
  if (path.includes(`/${CLIP_FOLDER}`) && path.endsWith('.mp3')) event.respondWith(savedOrNew(request, CLIPS));
  else if (path.includes(`/${BOOK_FOLDER}`)) event.respondWith(savedOrNew(request, BOOKS));
  else event.respondWith(newestOrSaved(request));
});
