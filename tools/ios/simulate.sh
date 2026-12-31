#!/bin/bash
# Installs a simulator build, lets it play itself, relaunches it, and collects screenshots and the app log.
#   tools/ios/simulate.sh path/to/App.app out-dir
set -euo pipefail
APP=$1; OUT=$2; ID=com.stevepursell.dimwit
mkdir -p "$OUT"
command -v ffmpeg > /dev/null || brew install --quiet ffmpeg
cp tools/ios/smoke.js "$APP/public/smoke.js"
# a plain script in <head> runs before the game's module
perl -0pi -e 's#<head>#<head><script src="/smoke.js"></script>#' "$APP/public/index.html"
grep -q smoke.js "$APP/public/index.html"
codesign --force --sign - "$APP" # the bundle changed, so refresh the simulator's ad-hoc signature

UDID=$(xcrun simctl list devices available -j | python3 -c '
import json, re, sys
found = []
for runtime, devices in json.load(sys.stdin)["devices"].items():
    v = re.search(r"iOS-(\d+)-(\d+)", runtime)
    for d in devices:
        m = re.fullmatch(r"iPhone (\d+) Pro", d["name"])
        if v and m: found.append((int(v[1]), int(v[2]), int(m[1]), d["udid"], d["name"]))
best = max(found)
print(best[3]); print("Simulator: %s, iOS %d.%d" % (best[4], best[0], best[1]), file=sys.stderr)')
xcrun simctl boot "$UDID" || true
xcrun simctl bootstatus "$UDID" -b > /dev/null
xcrun simctl install "$UDID" "$APP"
# the first captures on a fresh simulator can take minutes; get that over with before anything is timed
for _ in 1 2 3; do
  t=$SECONDS; xcrun simctl io "$UDID" screenshot "$OUT/0-home.png" > /dev/null 2>&1 || true
  echo "screenshot took $((SECONDS - t)) s"; [ $((SECONDS - t)) -le 2 ] && break
done

run() { # $1: the word that ends this launch
  local log="$OUT/$1.log" seen=0 line film="$OUT/$1.mp4"
  : > "$log"
  xcrun simctl io "$UDID" recordVideo --codec h264 --force "$film" 2> "$OUT/film.log" &
  local filming=$!
  for _ in $(seq 60); do grep -q "Recording started" "$OUT/film.log" && break; sleep 0.5; done
  xcrun simctl launch --console-pty --terminate-running-process "$UDID" $ID > "$log" 2>&1 &
  local pid=$! end=$((SECONDS + 240))
  while [ $SECONDS -lt $end ]; do
    while line=$(grep -a SMOKE "$log" | sed -n "$((seen + 1))p") && [ -n "$line" ]; do
      seen=$((seen + 1)); line=${line//$'\r'/}; echo "${line#*SMOKE }"
      if [ -n "$filming" ]; then case "$line" in *'SMOKE shot '*) # the title is up, so the launch is over
        kill -INT "$filming"; wait "$filming" || true; filming= ;; esac; fi
      case "$line" in
        *'SMOKE shot '*) t=$SECONDS; xcrun simctl io "$UDID" screenshot "$OUT/${line##*SMOKE shot }.png" > /dev/null 2>&1
          # the game only holds still for 4 s, so a slower picture may show a later moment
          if [ $((SECONDS - t)) -gt 3 ]; then echo "warning: that screenshot took $((SECONDS - t)) s and may be late"; fi ;;
        *'SMOKE FAIL'*) return 1 ;;
        *"SMOKE done $1"*) xcrun simctl terminate "$UDID" $ID || true; wait $pid || true; return 0 ;;
      esac
    done
    sleep 0.3
  done
  echo "FAIL: no result after 240 s; last log lines:"; tail -n 40 "$log"; return 1
}
echo "== first launch"; run first
echo "== relaunch"; run resume
for name in first resume; do
  echo "== launch, frame by frame: $name"
  python3 tools/ios/launch.py "$OUT/$name.mp4" ios/App/App/Assets.xcassets/Splash.imageset/splash.png "$OUT/launch-$name.png"
done
echo "SIMULATOR OK"
