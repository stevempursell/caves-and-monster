"""Checks a screen recording of the app starting: the launch art must appear, and nothing blank may come between
it and the title screen. Needs ffmpeg. Prints a timeline and saves a contact sheet of each frame that changed.
    python3 tools/ios/launch.py recording.mp4 splash.png sheet.png
"""
import subprocess, sys

W, H, FPS = 60, 130, 20
N = W * H * 3
film, art, sheet = sys.argv[1:4]


def frames(path, *filters):
    # aspect fill, like the launch screen
    vf = ','.join([*filters, f'scale={W}:{H}:force_original_aspect_ratio=increase:flags=area', f'crop={W}:{H}'])
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-vf', vf, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'],
                         check=True, stdout=subprocess.PIPE).stdout
    return [raw[i:i + N] for i in range(0, len(raw) - N + 1, N)]


area = range(12 * W * 3, (H - 6) * W * 3)  # not the clock and battery, nor the home bar
diff = lambda a, b: sum(abs(a[i] - b[i]) for i in area) / len(area)
lit = lambda a: 100 * sum(a[i] > 50 for i in area) / len(area)

ref = frames(art)[0]
limit = diff(ref, bytes([8]) * N) * 0.4  # far closer to the art than an empty screen is
last, kinds, changed = None, [], []
for n, f in enumerate(frames(film, f'fps={FPS}')):
    if last is not None and f == last:
        kinds.append(kinds[-1])
        continue
    d, l = diff(f, ref), lit(f)
    kind = 'launch art' if d < limit else 'BLANK' if l < 0.5 else 'other'
    kinds.append(kind)
    if last is None or diff(f, last) > 1.5 or kind != kinds[-2]:
        print(f'  {n / FPS:6.2f} s  {kind}  (off the art by {d:.1f}, lit {l:.1f}%)')
        changed.append(n)
    last = f
pick = '+'.join(f'eq(n,{n})' for n in changed[:40])
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', film, '-vf',
                f"fps={FPS},select='{pick}',scale=220:-2,tile={min(10, len(changed))}x{-(-min(40, len(changed)) // 10)}",
                '-frames:v', '1', sheet], check=True)
if 'launch art' not in kinds:
    sys.exit('FAIL: the launch art never appeared')
first = kinds.index('launch art')
before = 0  # empty time leading up to the art, looking past the fade between them
for k in range(first - 1, -1, -1):
    if kinds[k] == 'BLANK':
        before += 1
    elif before or first - k > FPS // 2:
        break
after = kinds[first:]
# the title is up once something else stays on screen for a second (a fade to black is shorter, and the script
# holds the title for six); later screen changes are not the launch
title = next((i for i in range(len(after)) if after[i:i + FPS] == ['other'] * FPS), len(after))
blank = after[:title].count('BLANK')
print(f"  art on screen {after[:title].count('launch art') / FPS:.2f} s, blank before it "
      f"{before / FPS:.2f} s, blank after it {blank / FPS:.2f} s")
if blank > 1:
    sys.exit('FAIL: an empty screen follows the launch art')
