#!/bin/sh
# Cuts marketing/images/gameplay.mp4 and gameplay.gif from one filmed descent. Hard cuts only; nothing is sped up.
#   npm run build
#   node tools/marketing/capture.mjs --seed=212 --explorer=forager --from=4 --video=78
#   sh tools/marketing/cut.sh marketing/raw/clip-s212.mp4
# The times below fit that descent. If the game's balance or the bot changes, pick new ones from the printed scenes.
set -e
src=$1; out=${2:-marketing/images}
sel() { e=; for r in "$@"; do e="$e${e:++}gte(t,${r%-*})*lt(t,${r#*-})"; done; echo "select='$e',setpts=N/30/TB"; }
# a fight, a card that pairs up, the fusion, the fused card in use, a warden
ffmpeg -v error -y -i "$src" -an -vf "$(sel 17.0-26.0 34.9-36.9 39.9-44.9 47.9-54.4 76.9-78.8),format=yuv420p" -r 30 \
  -c:v libx264 -crf 21 -preset slow -movflags +faststart "$out/gameplay.mp4"
# the fusion and its first use
ffmpeg -v error -y -i "$src" -an -filter_complex "$(sel 39.9-44.9 49.4-54.4),fps=12,scale=360:-2:flags=lanczos,split[a][b];[a]palettegen=max_colors=128:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle" -loop 0 "$out/gameplay.gif"
