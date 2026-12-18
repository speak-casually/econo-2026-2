#!/usr/bin/env bash
# Downloads the background carols from Wikimedia Commons into public/carols/, re-encoded to 128 kbps MP3
# with even loudness and no embedded cover art (-vn), which the page never shows. Every recording here is in the public domain (U.S. Air Force Band, official duties);
# each file's Commons page is the source listed in public/carols/CREDITS.md.
# Needs curl and ffmpeg. Run from frontend/: bash scripts/fetch-carols.sh
set -euo pipefail
cd "$(dirname "$0")/../public/carols"

ALBUM="(2020) - Starlifter and Roots in Blue - United States Air Force Band of Mid-America.mp3"
declare -A FILES=(
  [jingle-bells]="Jingle Bells $ALBUM"
  [we-wish-you-a-merry-christmas]="We Wish You a Merry Christmas $ALBUM"
  [joy-to-the-world]="Joy to the World $ALBUM"
  [silent-night]="Silent Night $ALBUM"
  [o-holy-night]="O Holy Night $ALBUM"
)

tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
for name in "${!FILES[@]}"; do
  title="${FILES[$name]}"
  url="https://commons.wikimedia.org/wiki/Special:FilePath/$(python3 -c 'import sys,urllib.parse;print(urllib.parse.quote(sys.argv[1].replace(" ","_")))' "$title")"
  echo "↓ $title"
  curl -fsSL -A "eveday-carols/1.0 (https://eveday.space)" -o "$tmp/$name.src" "$url"
  ffmpeg -loglevel error -y -i "$tmp/$name.src" -vn -af loudnorm=I=-18:TP=-1.5:LRA=11 -ar 44100 -ac 2 -b:a 128k -map_metadata -1 "$name.mp3"
done
ls -la *.mp3
