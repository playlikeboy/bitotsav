# Where the sounds come from

The site plays two files from `src/sound`. `opening.mp3` is the music of the opening film. `kit.mp3` holds the eleven small sounds one after the other, and `kit.json` says where each one starts.

Both are put together from single sounds made with [earshot](https://github.com/Leonxlnx/earshot) (MIT), at commit `613c867`. It works out each sound from measurements of recordings in the public domain, and what it makes is free to use, without credit. No recording of anyone else is in this folder or on the site. The drone, the strings, the low boom and the echo of the music are computed in `score.py`.

## Make them again

You need Python 3.12 with `numpy`, `scipy` and `soundfile`, the `earshot` command from the link above, and ffmpeg. From this folder:

```sh
./parts.sh /tmp/parts
python score.py /tmp/parts /tmp/opening.wav
python kit.py /tmp/parts /tmp/kit.wav ../src/sound/kit.json
ffmpeg -i /tmp/opening.wav -c:a libmp3lame -b:a 96k -map_metadata -1 ../src/sound/opening.mp3
ffmpeg -i /tmp/kit.wav -ac 1 -c:a libmp3lame -b:a 56k -map_metadata -1 ../src/sound/kit.mp3
```

## When you change something

- The hits of the music sit on the cues of the film. When a time in `src/film/timeline.ts` changes, change `LANDS`, `NAME` and `LEAVES` in `score.py` too.
- A new small sound needs a line in `KIT` in `kit.py`, and a volume and a buzz in `src/lib/feel.ts`.
- Only what someone does, and what comes of it, makes a sound. Scrolling and pages that open by themselves stay quiet.
- The two tones at the gate are not in these files. `src/lib/sound.ts` makes them on the spot, and the sound switch does not silence them.
