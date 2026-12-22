#!/bin/bash
# Installs a simulator build, lets it play itself, relaunches it, and collects screenshots and the app log.
#   tools/ios/simulate.sh path/to/App.app out-dir
set -euo pipefail
APP=$1; OUT=$2; ID=com.dimwit.game
mkdir -p "$OUT"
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

run() { # $1: the word that ends this launch
  local log="$OUT/$1.log" seen=0 line
  : > "$log"
  xcrun simctl launch --console-pty --terminate-running-process "$UDID" $ID > "$log" 2>&1 &
  local pid=$! end=$((SECONDS + 240))
  if [ "$1" = first ]; then sleep 1; xcrun simctl io "$UDID" screenshot "$OUT/0-launch.png" > /dev/null 2>&1 || true; fi
  while [ $SECONDS -lt $end ]; do
    while line=$(grep -a SMOKE "$log" | sed -n "$((seen + 1))p") && [ -n "$line" ]; do
      seen=$((seen + 1)); line=${line//$'\r'/}; echo "${line#*SMOKE }"
      case "$line" in
        *'SMOKE shot '*) xcrun simctl io "$UDID" screenshot "$OUT/${line##*SMOKE shot }.png" > /dev/null 2>&1 ;;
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
echo "SIMULATOR OK"
