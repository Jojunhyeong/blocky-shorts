# 렌더된 mp4 에서 "한 프레임만 튀는" 깨진 프레임을 찾는다.
#   python3 -B tools/find-glitches.py out/ep01-block-dog.mp4
# 앞뒤 프레임끼리는 비슷한데 가운데 프레임만 둘 다와 크게 다르면 깨진 프레임으로 본다(컷 전환은 제외됨).
import subprocess, sys

path = sys.argv[1]
W, H = 54, 96
raw = subprocess.run(
    ['ffmpeg', '-loglevel', 'error', '-i', path, '-vf', f'scale={W}:{H},format=gray', '-f', 'rawvideo', '-'],
    capture_output=True, check=True).stdout
n = len(raw) // (W * H)
frames = [raw[i * W * H:(i + 1) * W * H] for i in range(n)]

def diff(a, b):
    return sum(abs(x - y) for x, y in zip(a, b)) / len(a)

bad = []
for i in range(1, n - 1):
    dp, dn, dpn = diff(frames[i], frames[i - 1]), diff(frames[i], frames[i + 1]), diff(frames[i - 1], frames[i + 1])
    if dp > 12 and dn > 12 and dpn < dp / 3:
        bad.append(i)
print(f'프레임 {n}개 중 깨진 프레임 {len(bad)}개', bad[:40])
