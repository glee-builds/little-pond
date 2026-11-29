// The setup the sound games share in tests/screens.mjs (not a game itself:
// screens.mjs plays only the games in NAMES).

// Headless Chrome has no microphone, so put a short silent recording for
// every letter straight onto the "phone" before the game is opened.
export const setup = `
  const { save } = await import('./src/sounds.js');
  const wav = new Uint8Array(44 + 800); // 0.1 seconds of silence: a WAV header, then zeros
  const view = new DataView(wav.buffer);
  [['RIFF', 0], ['WAVE', 8], ['fmt ', 12], ['data', 36]].forEach(([text, at]) => [...text].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0))));
  [[4, 836, 4], [16, 16, 4], [20, 1, 2], [22, 1, 2], [24, 8000, 4], [28, 8000, 4], [32, 1, 2], [34, 8, 2], [40, 800, 4]]
    .forEach(([at, value, size]) => (size === 4 ? view.setUint32(at, value, true) : view.setUint16(at, value, true)));
  wav.fill(128, 44); // silence, for 8-bit sound
  for (const letter of 'abcdefghijklmnopqrstuvwxyz') await save(letter, new Blob([wav], { type: 'audio/wav' }));`;
