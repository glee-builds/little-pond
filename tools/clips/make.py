# make.py: record Heart's clips, one per sentence in tools/clips/sentences.json.
#
# Heart is the af_heart voice of Kokoro-82M (Apache-2.0), which runs on this
# computer: nothing is sent anywhere. Each clip goes to
# audio/heart/<name>.mp3, where <name> is clipName in src/clips.js (the
# same FNV-1a code). Clips that exist are kept, so only new sentences are
# recorded. Then audio/heart/index.json is written: every clip still
# needed. Clips no longer needed are listed, for deleting by hand.
#
# Needs: pip install kokoro-onnx soundfile, ffmpeg, and the model files
# kokoro-v1.0.onnx and voices-v1.0.bin (from the kokoro-onnx releases) in
# the folder given as the first argument.
#   python3 tools/clips/make.py ~/kokoro

import json, os, subprocess, sys, tempfile
import numpy as np, soundfile as sf
from kokoro_onnx import Kokoro

ROOT = os.path.join(os.path.dirname(__file__), '..', '..')
OUT = os.path.join(ROOT, 'audio', 'heart')
SPEED = 0.92  # a little slower than normal, like the device voice's 0.9


def clip_name(sentence):
    code = 0x811c9dc5
    for letter in sentence:
        code = ((code ^ ord(letter)) * 0x01000193) & 0xffffffff
    return f'{code:08x}'


def main(models):
    kokoro = Kokoro(os.path.join(models, 'kokoro-v1.0.onnx'), os.path.join(models, 'voices-v1.0.bin'))
    sentences = json.load(open(os.path.join(os.path.dirname(__file__), 'sentences.json')))
    os.makedirs(OUT, exist_ok=True)
    wav = os.path.join(tempfile.mkdtemp(), 'clip.wav')
    made = 0
    for sentence in sentences:
        path = os.path.join(OUT, clip_name(sentence) + '.mp3')
        if os.path.exists(path):
            continue
        sound, rate = kokoro.create(sentence, voice='af_heart', speed=SPEED, lang='en-us')
        quiet = lambda seconds: np.zeros(int(rate * seconds), dtype=sound.dtype)
        sf.write(wav, np.concatenate([quiet(0.05), sound, quiet(0.1)]), rate)
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', wav, '-ac', '1', '-b:a', '32k', path], check=True)
        made += 1
    names = sorted({clip_name(sentence) for sentence in sentences})
    with open(os.path.join(OUT, 'index.json'), 'w') as index:
        index.write(json.dumps(names) + '\n')
    extra = sorted(set(f[:-4] for f in os.listdir(OUT) if f.endswith('.mp3')) - set(names))
    print(f'{made} new clips, {len(names)} in all')
    if extra:
        print('no longer needed (delete these):', ' '.join(f'audio/heart/{name}.mp3' for name in extra))


if __name__ == '__main__':
    main(os.path.expanduser(sys.argv[1] if len(sys.argv) > 1 else '~/kokoro'))
