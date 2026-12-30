#!/usr/bin/env bash
# Makes the single sounds that score.py and kit.py put together. See README.md.
#
#   parts.sh FOLDER
set -euo pipefail
folder=${1:?which folder?}
mkdir -p "$folder"

make() { # name, words, design, more options
  earshot make "$2" --sound "$3" -o "$folder/$1.wav" "${@:4}"
}

# For the music of the opening. `darbuka/hit` and `frame_drum/deep` also become the dhol.
make crickets "crickets chirping, a cut of 5 seconds, no loop" night/crickets --dur 5
make morning "birds singing in a forest, 8 seconds, no loop" forest/morning --dur 8
make elephant "an elephant trumpeting" elephant/trumpet
make doum "a darbuka, a deep doum" darbuka/hit --n 6
make frame "a frame drum struck" frame_drum/deep --n 3
make floor "a deep floor tom hit" tom/floor --n 2
make kick "a big open bass drum" kick/deep
make clap1 "a group clap" clap/group --events 1
make shaker "a single shake of a shaker" shaker/tick --n 3
make whoosh "a deep low whoosh" whoosh/deep
make sweep "a whoosh of a broom" whoosh/sweep
for note in D4 A4 D5 A5; do
  make "harp$note" "a harp note" note/harp --pitch "$note"
done

# For taps and what comes of them. One call, so that they are as loud as each other.
list=$(mktemp)
trap 'rm -f "$list"' EXIT
cat > "$list" <<'JSON'
{"sounds": [
  {"name": "tap", "sound": "tick/wood", "want": "a small dry wooden tick"},
  {"name": "on", "sound": "toggle/key_down", "want": "toggle on"},
  {"name": "off", "sound": "toggle/key_up", "want": "toggle off"},
  {"name": "star", "sound": "success/rise", "want": "a bright small success on a kalimba", "voice": "kalimba"},
  {"name": "bad", "sound": "error/knock", "want": "error"},
  {"name": "notify", "sound": "notify/pair", "want": "a notification on a marimba", "voice": "marimba"},
  {"name": "lights", "sound": "switch/industrial", "want": "a huge industrial power switch"},
  {"name": "cheer", "sound": "crowd/cheer", "want": "a crowd cheering"},
  {"name": "stamp", "sound": "thump/door", "want": "thump"}
]}
JSON
earshot make --spec "$list" -o "$folder"
