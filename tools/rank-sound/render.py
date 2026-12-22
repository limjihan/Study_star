#!/usr/bin/env python3
"""Study Star 계급 상승 소리 만들기 (public/assets/sound/promotion.mp3)

계급장에 금이 가고 → 부서지고 → 조각이 맞물려 새 계급장이 되는 장면에 맞춘 소리예요.
장면(public/js/forge.js)과 같은 박자(0.7초)를 쓰니, 아래 시각을 바꾸면 양쪽을 함께 바꿔 주세요.

  준비물: python3 + numpy, ffmpeg, fluidsynth, musescore-general-soundfont (우분투: apt install 로 설치)
  1) 빈 폴더에서 녹음 받기
       npm i --ignore-scripts supersonic-scsynth-samples tonejs-instrument-french-horn-mp3 \
             tonejs-instrument-trombone-mp3 tonejs-instrument-trumpet-mp3 tonejs-instrument-tuba-mp3
  2) 소리 만들기
       python3 tools/rank-sound/render.py <그 폴더>/node_modules public/assets/sound/promotion.mp3

녹음 출처
  - 관악기: tonejs-instruments (nbrosowsky · Makefully Studios, CC BY 3.0) · 원본 Versilian Studios VSCO 2 CE (CC0)
  - 현악·합창·타악: MuseScore General SoundFont (MIT, S. Christian Collins · Frank Wen 외)
  - 낮은 폭발음·금속음: Sonic Pi 녹음 모음 (CC0, freesound.org)
  - 금 가는 소리, 조각·칼날 소리, 소용돌이, 저음: 이 프로그램이 직접 계산해서 만듭니다.
"""
import pathlib
import struct
import subprocess
import sys
import tempfile

import numpy as np

SR = 48_000
LENGTH = 11.4
N = int(LENGTH * SR)
FONT = '/usr/share/sounds/sf3/MuseScore_General_Full.sf3'
RNG = np.random.default_rng(20261222)

# ───────────────────────── 장면의 시각(초) — public/js/forge.js 의 TIMES 와 같아야 해요 ─────────────────────────
CRACKS = (0.35, 0.70, 1.05, 1.225)
BURST = 1.40
DOCKS = (2.80, 3.15, 3.50, 3.675, 3.85, 4.025)
IGNITE = 4.20
WINGS = 4.90
TITLE = 5.60

NAMES = {'C': 0, 'C#': 1, 'D': 2, 'Eb': 3, 'E': 4, 'F': 5, 'F#': 6, 'G': 7, 'G#': 8, 'A': 9, 'Bb': 10, 'B': 11}


def key(name):
    return NAMES[name[:-1]] + 12 * (int(name[-1]) + 1)


# ───────────────────────── 도구 ─────────────────────────

def silence():
    return np.zeros((N, 2))


def seconds(length):
    return np.arange(int(length * SR)) / SR


def stereo(x, pan=0.0):
    """pan: -1(왼쪽) ~ 1(오른쪽)"""
    a = (pan + 1) * np.pi / 4
    if x.ndim == 2:
        return x * np.array([np.cos(a), np.sin(a)]) * np.sqrt(2)
    return np.stack([x * np.cos(a), x * np.sin(a)], 1) * np.sqrt(2)


def put(bus, x, at, gain=1.0, pan=0.0):
    x = stereo(x, pan) * gain
    i = int(round(at * SR))
    if i < 0:
        x, i = x[-i:], 0
    n = min(len(x), N - i)
    if n > 0:
        bus[i:i + n] += x[:n]


def decode(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(path), '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).reshape(-1, 2).astype(float)


def repitch(x, semitones):
    if not semitones:
        return x
    step = 2 ** (semitones / 12)
    pos = np.arange(0, len(x) - 1, step)
    i = pos.astype(int)
    f = (pos - i)[:, None]
    return x[i] * (1 - f) + x[i + 1] * f


def band(x, low=None, high=None, slope=2):
    """부드러운 주파수 걸러내기 (low 이상, high 이하만)"""
    f = np.fft.rfftfreq(len(x), 1 / SR)
    g = np.ones_like(f)
    if low:
        g *= 1 / np.sqrt(1 + (low / np.maximum(f, 1e-3)) ** (2 * slope))
    if high:
        g *= 1 / np.sqrt(1 + (f / high) ** (2 * slope))
    X = np.fft.rfft(x, axis=0)
    return np.fft.irfft(X * (g if x.ndim == 1 else g[:, None]), len(x), axis=0)


def curve(t, *points):
    return np.interp(t, [p[0] for p in points], [p[1] for p in points])


def drive(x, amount):
    """부드럽게 눌러 배음을 더합니다. 작은 스피커에서도 저음이 느껴지게 해요."""
    return np.tanh(x * amount) / np.tanh(amount)


# ───────────────────────── 악기 (fluidsynth) ─────────────────────────

class Score:
    def __init__(self):
        self.events = []

    def use(self, ch, bank, program, volume=100, pan=64):
        self.events += [(0, 0, bytes([0xB0 | ch, 0, bank & 127])), (0, 1, bytes([0xC0 | ch, program])), (0, 2, bytes([0xB0 | ch, 7, volume])), (0, 2, bytes([0xB0 | ch, 10, pan]))]

    def note(self, ch, name, at, length, velocity):
        k = key(name) if isinstance(name, str) else name
        self.events += [(at, 5, bytes([0x90 | ch, k, int(velocity)])), (at + length, 4, bytes([0x80 | ch, k, 0]))]

    def chord(self, ch, names, at, length, velocity, spread=0.012):
        for name in names.split():
            self.note(ch, name, at + RNG.uniform(0, spread), length, np.clip(velocity + RNG.integers(-5, 6), 1, 127))

    def swell(self, ch, *points, controls=(2, 11)):
        """points: (초, 0~127) — 소리를 서서히 키우거나 줄입니다."""
        for t in np.arange(points[0][0], points[-1][0] + 1e-6, 0.02):
            for control in controls:
                self.events.append((t, 3, bytes([0xB0 | ch, control, int(curve(t, *points))])))

    def render(self, folder, name):
        body, last = b'', 0
        for t, _, message in sorted(self.events, key=lambda e: (e[0], e[1])):
            tick = int(round(max(0, t) * 1000))
            delta, last = tick - last, tick
            out = [delta & 127]
            while delta := delta >> 7:
                out.append(delta & 127 | 128)
            body += bytes(reversed(out)) + message
        body += b'\x00\xff\x2f\x00'
        mid, wav = folder / f'{name}.mid', folder / f'{name}.wav'
        mid.write_bytes(b'MThd' + struct.pack('>IHHH', 6, 0, 1, 500) + b'MTrk' + struct.pack('>I', len(body)) + body)
        return wav, subprocess.Popen(['fluidsynth', '-ni', '-g', '0.5', '-r', str(SR), '-R', '0', '-C', '0', '-o', 'synth.polyphony=512', '-o', 'synth.dynamic-sample-loading=1', '-F', str(wav), FONT, str(mid)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def orchestra(folder):
    strings, choir, brass, drums = Score(), Score(), Score(), Score()

    # 현악: 낮게 깔리다가 → 떨면서 커지고 → 마지막 화음을 길게
    strings.use(0, 50, 44, 110)            # 콘트라베이스 트레몰로
    strings.use(1, 40, 44, 104, 74)        # 첼로 트레몰로
    strings.use(2, 30, 44, 96, 80)         # 비올라 트레몰로
    strings.use(3, 20, 44, 92, 44)         # 바이올린 트레몰로
    strings.use(4, 17, 49, 110)            # 현악 합주
    for ch in range(4):
        strings.swell(ch, (0.0, 46), (1.35, 84), (1.45, 52), (2.8, 72), (4.12, 124), (4.2, 0), (4.9, 0), (5.55, 70), (5.6, 112), (8.0, 70), (9.4, 0))
    strings.chord(0, 'D1 D2', 0.0, 2.78, 90)
    strings.chord(1, 'D2 A2', 0.02, 2.76, 80)
    strings.chord(2, 'D3 A3', 1.40, 1.38, 80)
    strings.chord(3, 'D4 G4', 1.40, 1.38, 80)
    strings.chord(0, 'A1 A2', 2.8, 1.36, 104)
    strings.chord(1, 'E3 A3', 2.8, 1.36, 104)
    strings.chord(2, 'A3', 2.8, 1.36, 104)
    strings.note(2, 'D4', 2.8, 0.7, 104)
    strings.note(2, 'C#4', 3.5, 0.66, 108)
    strings.chord(3, 'E4 A4', 2.8, 0.7, 104)
    strings.chord(3, 'E5 A4 C#5', 3.5, 0.66, 112)
    strings.swell(4, (4.1, 100), (4.2, 122), (5.4, 116), (5.6, 126), (7.2, 104), (9.4, 0))
    strings.chord(4, 'Bb2 F3 Bb3 D4 F4 Bb4', IGNITE, 0.71, 112)
    strings.chord(4, 'C3 G3 C4 E4 G4 C5', WINGS, 0.71, 116)
    strings.chord(4, 'D2 D3 A3 D4 F#4 A4 D5 F#5', TITLE, 3.6, 124)
    strings.chord(3, 'D6 A5 F#5', TITLE, 3.6, 104)

    # 합창
    choir.use(0, 17, 52, 118, 50)
    choir.use(1, 17, 52, 112, 78)
    choir.swell(0, (1.4, 0), (2.8, 46), (4.12, 104), (4.2, 122), (5.55, 118), (5.6, 127), (7.4, 104), (9.6, 0))
    choir.swell(1, (1.4, 0), (2.8, 40), (4.12, 98), (4.2, 122), (5.55, 118), (5.6, 127), (7.4, 104), (9.6, 0))
    choir.chord(0, 'D3 A3', 1.5, 1.28, 70)
    choir.chord(1, 'D4', 1.5, 1.28, 70)
    choir.chord(0, 'A2 E3 A3', 2.8, 1.36, 96)
    choir.chord(1, 'C#4 E4', 3.5, 0.66, 96)
    for at, low, high, length in ((IGNITE, 'Bb2 F3 Bb3', 'D4 F4 Bb4', 0.72), (WINGS, 'C3 G3 C4', 'E4 G4 C5', 0.72), (TITLE, 'D3 A3 D4', 'F#4 A4 D5', 3.9)):
        choir.chord(0, low, at - 0.03, length, 118)
        choir.chord(1, high, at - 0.03, length, 118)

    # 금관: 무게를 실어 주는 합주
    brass.use(0, 17, 60, 118, 46)          # 호른
    brass.use(1, 17, 57, 116, 82)          # 트롬본
    brass.use(2, 17, 58, 118, 70)          # 튜바
    brass.use(3, 17, 61, 96, 60)           # 금관 합주
    brass.use(4, 17, 56, 92, 74)           # 트럼펫
    hold = ((4.15, 126), (4.5, 98), (4.86, 116), (4.9, 126), (5.2, 100), (5.56, 120), (5.6, 127), (6.2, 104), (6.9, 100), (7.6, 84), (9.0, 0))
    for ch in range(5):
        brass.swell(ch, (2.8, 20), (4.1, 112), *hold)
    brass.chord(1, 'A2 E3', 2.8, 1.33, 96)
    brass.chord(2, 'A1', 2.8, 1.33, 96)
    brass.chord(0, 'A3 E4', 3.5, 0.63, 98)
    for at, tuba, bones, horns, tutti, trumpets, length in (
        (IGNITE, 'Bb1', 'Bb2 F3 Bb3', 'D4 F4 Bb3', 'Bb2 F3 D4', 'Bb4', 0.70),
        (WINGS, 'C2', 'C3 G3 C4', 'E4 G4 C4', 'C3 G3 E4', 'C5 G4', 0.70),
        (TITLE, 'D2', 'D3 A3 D4', 'F#4 A4 D4', 'D3 A3 F#4', 'D5 A4 F#5', 3.1),
    ):
        brass.chord(2, tuba, at, length, 124)
        brass.chord(1, bones, at, length, 122)
        brass.chord(0, horns, at, length, 122)
        brass.chord(3, tutti, at, length, 112)
        brass.chord(4, trumpets, at, length, 112)

    # 타악: 팀파니, 큰북, 심벌
    drums.use(0, 0, 47, 120)               # 팀파니
    drums.use(1, 8, 116, 124)              # 콘서트 큰북
    drums.use(2, 0, 116, 110)              # 타이코
    drums.use(3, 0, 119, 104)              # 거꾸로 심벌
    drums.use(4, 0, 14, 70, 84)            # 튜뷸러 벨
    drums.events += [(0, 1, bytes([0xC9, 58])), (0, 2, bytes([0xB9, 7, 110]))]
    for i, t in enumerate(np.arange(3.5, 4.12, 0.7 / 12)):
        drums.note(0, 'A2', t, 0.2, 38 + i * 7)
    for i, at in enumerate(DOCKS):
        drums.note(1, 36 + (i % 2), at, 1.0, 74 + i * 6)
        drums.note(2, 38, at, 1.0, 62 + i * 6)
    drums.note(1, 38, BURST, 1.6, 104)
    drums.note(3, 60, IGNITE - 1.52, 1.5, 104)
    for at, tone, power in ((IGNITE, 'Bb2', 118), (WINGS, 'C3', 112), (TITLE, 'D3', 124)):
        drums.note(0, tone, at, 1.4, power)
        drums.note(1, 36, at, 2.0, power)
        drums.note(1, 41, at + 0.004, 2.0, power - 10)
        drums.note(2, 36, at, 1.6, power)
        drums.note(2, 43, at + 0.006, 1.6, power - 14)
    drums.note(0, 'D2', TITLE + 0.01, 1.6, 118)
    for at, power in ((IGNITE, 122), (WINGS, 84), (TITLE, 116)):
        drums.note(9, 49, at, 3.0, power)
    for i, tone in enumerate(('D5', 'A5', 'D6')):
        drums.note(4, tone, TITLE + 0.02 + i * 0.012, 3.5, 74 - i * 8)

    jobs = [part.render(folder, name) for part, name in ((strings, 'strings'), (choir, 'choir'), (brass, 'brass'), (drums, 'drums'))]
    out = []
    for wav, job in jobs:
        job.wait()
        x = decode(wav)[:N]
        out.append(np.vstack([x, np.zeros((N - len(x), 2))]))
    return out


# ───────────────────────── 녹음된 관악기 한 명씩 ─────────────────────────

# 이름과 실제 음높이가 한 옥타브 넘게 다른 녹음은 쓰지 않아요. (직접 재어 확인)
MISLABELED = {'french-horn': {'A1'}, 'trombone': {'As1'}, 'trumpet': {'As3', 'C3'}, 'tuba': {'D3', 'D4', 'F3'}}


class Player:
    def __init__(self, source, name):
        self.notes = {}
        for f in sorted((source / f'tonejs-instrument-{name}-mp3').glob('*.mp3')):
            if f.stem in MISLABELED[name]:
                continue
            self.notes[key(f.stem.replace('As', 'Bb').replace('Ds', 'Eb').replace('Gs', 'G#').replace('Cs', 'C#').replace('Fs', 'F#'))] = f
        self.cache = {}

    def play(self, bus, name, at, length, gain, pan, players=2, attack=0.03, release=0.35):
        k = key(name)
        for who in range(players):
            near = sorted(self.notes, key=lambda n: abs(n - k))[min(who, 1)]
            if near not in self.cache:
                x = decode(self.notes[near])
                start = np.argmax(np.abs(x).max(1) > 0.12 * np.abs(x).max())
                self.cache[near] = x[max(0, start - 240):]
            x = repitch(self.cache[near], k - near + RNG.uniform(-0.07, 0.07))
            total = length + release
            x = x[:int(total * SR)].copy()
            t = np.arange(len(x)) / SR
            x *= (np.minimum(1, t / attack) * np.clip((total - t) / release, 0, 1) ** 1.5)[:, None]
            x *= curve(t, (0, 1.15), (0.12, 1.1), (0.5, 0.86), (total, 0.72))[:, None]  # 강하게 불고 살짝 거두기
            put(bus, x, at + RNG.uniform(0, 0.014), gain / np.sqrt(players), pan + RNG.uniform(-0.15, 0.15))


# ───────────────────────── 계산으로 만드는 소리 ─────────────────────────

def ring(freqs, amps, t60, length, attack=0.0008):
    """여러 떨림을 더한 금속·유리 소리. 왼쪽과 오른쪽을 조금 다르게 해서 넓게 들려요."""
    t = seconds(length)
    out = np.zeros((len(t), 2))
    for f, a, d in zip(freqs, amps, t60):
        if f > SR * 0.45:
            continue
        for side in range(2):
            out[:, side] += a * np.exp(-6.91 * t / d) * np.sin(2 * np.pi * f * (1 + RNG.uniform(-0.0012, 0.0012)) * t + RNG.uniform(0, 6.28))
    return out * np.minimum(1, t / attack)[:, None]


def hiss(length, low, high, shape):
    t = seconds(length)
    return band(RNG.standard_normal((len(t), 2)), low, high) * curve(t, *shape)[:, None]


def thud(start, end, length, fall=0.05, bend=0.06):
    """낮게 떨어지는 북 같은 소리"""
    t = seconds(length)
    f = end + (start - end) * np.exp(-t / bend)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-6.91 * t / length) * np.minimum(1, t / 0.002) * (1 + 0 * fall)


def crack(power):
    """단단한 것에 금이 가는 소리: 짧은 '딱' 여러 개 + 낮은 울림"""
    out = np.zeros((int(0.9 * SR), 2))
    count = int(9 + 16 * power)
    times = np.sort(RNG.exponential(0.035 + 0.03 * power, count))
    times[0] = 0
    for i, at in enumerate(times):
        size = 0.7 * np.exp(-at * 7) * RNG.uniform(0.35, 1) if i else 1
        base = np.exp(RNG.uniform(np.log(900), np.log(3400)))
        k = 7
        x = ring(base * np.array([1, 1.47, 2.09, 2.56, 3.39, 4.08, 5.2]) * RNG.uniform(0.97, 1.03, k), RNG.uniform(0.3, 1, k) / np.arange(1, k + 1) ** 0.5, np.geomspace(0.14, 0.03, k), 0.16, 0.0003)
        x += hiss(0.16, 1500, 9000, ((0, 1.6), (0.004, 0.5), (0.02, 0.06), (0.16, 0)))
        j = int(at * SR)
        n = min(len(x), len(out) - j)
        if n > 0:
            out[j:j + n] += stereo(x[:n], RNG.uniform(-0.6, 0.6)) * size * 0.3
    low = thud(150, 62, 0.42)
    out[:len(low)] += stereo(low) * (0.35 + 0.5 * power)
    return out


def shatter():
    """부서져 흩어지는 조각들"""
    out = np.zeros((int(2.6 * SR), 2))
    for at in np.concatenate([[0, 0.004, 0.011], RNG.exponential(0.16, 150)]):
        if at > 1.5:
            continue
        base = np.exp(RNG.uniform(np.log(1100), np.log(6200)))
        ratios = np.array([1, 1.51, 2.32, 2.74, 3.76])
        x = ring(base * ratios * RNG.uniform(0.985, 1.015, 5), [1, 0.6, 0.42, 0.3, 0.2], np.geomspace(1, 0.35, 5) * RNG.uniform(0.09, 0.55), 0.6, 0.0004)
        j = int(at * SR)
        out[j:j + len(x)] += stereo(x, RNG.uniform(-0.95, 0.95)) * np.exp(-at * 3.1) * RNG.uniform(0.15, 1) * 0.16
    x = hiss(0.7, 700, 7500, ((0, 1), (0.02, 0.62), (0.1, 0.2), (0.4, 0.03), (0.7, 0)))
    out[:len(x)] += x * 0.42
    return out


def plate(tone, weight):
    """두꺼운 금속판이 맞물리는 소리. 판의 떨림 공식(가로·세로)으로 배음을 정합니다."""
    base = 440 * 2 ** ((key(tone) - 69) / 12)
    modes = sorted((m * m + (n / 0.63) ** 2) for m in range(1, 8) for n in range(1, 6))
    ratios = np.array(modes[:30]) / modes[0]
    freqs = base * ratios * RNG.uniform(0.994, 1.006, len(ratios))
    amps = 1 / ratios ** 0.42 * RNG.uniform(0.45, 1, len(ratios))
    x = ring(freqs, amps, np.clip(1.5 * weight / ratios ** 0.62, 0.05, 2), 1.5, 0.0006) * 0.2
    x += hiss(1.5, 900, 6500, ((0, 0.8), (0.003, 0.75), (0.016, 0.1), (0.05, 0), (1.5, 0)))
    low = thud(170, 58, 0.34)
    x[:len(low)] += stereo(low) * 0.75
    return x


def blade(pitch, length=1.25):
    """칼날이 펼쳐지는 '스릉'"""
    count = 26
    freqs = np.sort(np.exp(RNG.uniform(np.log(2300), np.log(11500), count))) * pitch
    t = seconds(length)
    x = ring(freqs, RNG.uniform(0.3, 1, count) / np.linspace(1, 2.6, count), RNG.uniform(0.35, 1.1, count), length, 0.014) * 0.055
    return x + hiss(length, 3200, 11000, ((0, 0), (0.03, 0.34), (0.09, 0.12), (0.2, 0.02), (length, 0))) * np.exp(-t * 2)[:, None]


def moving_noise(length, center, width, level, turn):
    """가운데 음높이가 움직이는 바람 소리. turn(t): 좌우 위치(-1~1)"""
    t = seconds(length)
    white = np.fft.rfft(RNG.standard_normal((len(t), 2)), axis=0)
    f = np.fft.rfftfreq(len(t), 1 / SR)
    log_f = np.log2(np.maximum(f, 10))
    out = np.zeros((len(t), 2))
    for middle in np.arange(np.log2(70), np.log2(12000), 0.34):
        part = np.fft.irfft(white * np.exp(-(((log_f - middle) / 0.2) ** 2))[:, None], len(t), axis=0)
        out += part / (np.std(part) + 1e-9) * np.exp(-(((np.log2(center(t)) - middle) / width) ** 2))[:, None]
    a = (np.clip(turn(t), -1, 1) + 1) * np.pi / 4
    return out * level(t)[:, None] * np.stack([np.cos(a), np.sin(a)], 1) * 0.35


def riser(start, end):
    """점점 높아지고 밝아지는 긴장음"""
    t = seconds(end - start)
    k = t / t[-1]
    out = np.zeros((len(t), 2))
    for base, detune in ((55, 0.0), (55, 0.05), (82.4, -0.04), (110, 0.03), (164.8, -0.05)):
        f = base * 2 ** (detune / 12) * 2 ** (k ** 2.1)
        phase = 2 * np.pi * np.cumsum(f) / SR
        for h in range(1, 14):
            bright = np.exp(-((h - 1) / (1.2 + 9 * k ** 2)))
            out[:, 0] += np.sin(h * phase + h * 1.3) / h * bright
            out[:, 1] += np.sin(h * phase * 1.0007 + h * 2.1) / h * bright
    pulse = 1 - 0.32 * (0.5 + 0.5 * np.cos(2 * np.pi * np.cumsum(5 + 11 * k ** 1.6) / SR))
    return out * (k ** 1.9 * pulse)[:, None] * 0.12


def drop(start, end, length):
    """맞부딪친 뒤 깊게 가라앉는 저음"""
    t = seconds(length)
    f = end + (start - end) * np.exp(-t / 0.16)
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-3.4 * t / length) * np.minimum(1, t / 0.004) * np.clip((length - t) / 0.3, 0, 1)
    return drive(x, 2.1)


def hall(length=3.6, bright=1.0):
    """넓은 공연장의 울림"""
    t = seconds(length)
    noise = np.fft.rfft(RNG.standard_normal((len(t), 2)), axis=0)
    f = np.fft.rfftfreq(len(t), 1 / SR)
    log_f = np.log2(np.maximum(f, 10))
    out = np.zeros((len(t), 2))
    for middle in np.arange(np.log2(60), np.log2(14000), 0.7):
        hz = 2 ** middle
        t60 = np.interp(hz, [60, 250, 1000, 3500, 9000, 14000], [3.4, 3.3, 2.9, 2.1 * bright, 1.2 * bright, 0.8 * bright])
        out += np.fft.irfft(noise * np.exp(-(((log_f - middle) / 0.42) ** 2))[:, None], len(t), axis=0) * np.exp(-6.91 * t / t60)[:, None]
    out *= np.minimum(1, t / 0.03)[:, None]
    for _ in range(26):  # 벽에 처음 부딪혀 돌아오는 소리들
        out[int(RNG.uniform(0.008, 0.08) * SR), RNG.integers(0, 2)] += RNG.uniform(-1, 1) * 9 * np.std(out[:4000])
    return out / np.sqrt((out ** 2).sum(0))


def reverb(x, space, delay=0.02):
    n = len(x) + len(space)
    size = 1 << (n - 1).bit_length()
    y = np.fft.irfft(np.fft.rfft(x, size, axis=0) * np.fft.rfft(space, size, axis=0), size, axis=0)
    d = int(delay * SR)
    return np.vstack([np.zeros((d, 2)), y])[:len(x)]


def limit(x, ceiling):
    """튀는 순간만 미리 부드럽게 낮춥니다. (1ms 단위)"""
    step = SR // 1000
    blocks = -(-len(x) // step)
    peak = np.zeros(blocks * step)
    peak[:len(x)] = np.abs(x).max(1)
    need = np.minimum(1, ceiling / np.maximum(peak.reshape(blocks, step).max(1), 1e-9))
    ahead = np.pad(need, 4, constant_values=1)
    ahead = np.lib.stride_tricks.sliding_window_view(ahead, 9).min(1)  # 앞뒤 4ms 안의 가장 큰 소리를 미리 봅니다
    g, back, gain = 1.0, 1 - np.exp(-1 / 120), []
    for want in ahead:
        g = want if want < g else g + (want - g) * back
        gain.append(g)
    smooth = np.convolve(np.pad(gain, 2, mode='edge'), np.ones(5) / 5, 'valid')
    smooth = np.minimum(smooth, need)
    return x * np.interp(np.arange(len(x)), (np.arange(blocks) + 0.5) * step, smooth)[:, None]


def level(x, target):
    """RMS를 맞춰 악기 사이의 크기를 정합니다. (가장 큰 0.4초 기준)"""
    n = int(0.4 * SR)
    total = np.concatenate([[0], np.cumsum((x ** 2).mean(1))])
    power = (total[n:] - total[:-n]).max() / n
    return x * 10 ** (target / 20) / np.sqrt(power + 1e-12)


# ───────────────────────── 섞기 ─────────────────────────

def main(source, target):
    pi = source / 'supersonic-scsynth-samples' / 'samples'
    take = lambda name: decode(pi / f'{name}.flac')
    with tempfile.TemporaryDirectory() as folder:
        strings, choir, brass, drums = orchestra(pathlib.Path(folder))

    # 녹음된 호른·트롬본·트럼펫·튜바를 얹어 진짜 숨결을 더합니다.
    solo = silence()
    horn, bone, trumpet, tuba = (Player(source, name) for name in ('french-horn', 'trombone', 'trumpet', 'tuba'))
    for at, length, low, bones, horns, tops in (
        (IGNITE, 0.68, 'Bb1', 'Bb2 F3', 'Bb3 D4 F4', 'Bb4'),
        (WINGS, 0.68, 'C2', 'C3 G3', 'C4 E4 G4', 'C5'),
        (TITLE, 2.7, 'D2', 'D3 A3', 'D4 F#4 A4', 'D5 F#5'),
    ):
        tuba.play(solo, low, at, length, 1.0, 0.1, 2)
        for name in bones.split():
            bone.play(solo, name, at, length, 0.95, 0.35, 2)
        for name in horns.split():
            horn.play(solo, name, at, length, 1.0, -0.35, 3)
        for name in tops.split():
            trumpet.play(solo, name, at, length, 0.5, 0.15, 2)
    solo = drive(level(solo, -14) * 1.0, 1.5)

    fx = silence()       # 움직임에 붙는 소리
    deep = silence()     # 낮은 울림
    clang = silence()    # 조각이 맞물리는 금속
    for i, at in enumerate(CRACKS):
        put(fx, crack(i / 3), at, 0.55 + 0.17 * i, (-0.35, 0.4, -0.2, 0.1)[i])
    put(fx, shatter(), BURST, 1.0)
    put(fx, take('perc_impact2'), BURST, 0.5)
    put(deep, stereo(drop(84, 38, 1.3)), BURST, 0.6)

    # 처음의 낮은 떨림: 땅이 울리듯 천천히 커집니다.
    t = seconds(BURST + 0.1)
    rumble = band(RNG.standard_normal((len(t), 2)), 34, 105, 3)
    rumble = drive(rumble / np.std(rumble) * 0.5, 2.6) * (0.75 + 0.25 * np.sin(2 * np.pi * np.cumsum(5 + 5 * t) / SR))[:, None]
    put(deep, rumble * curve(t, (0, 0), (0.25, 0.3), (BURST, 1), (BURST + 0.1, 0))[:, None], 0, 0.42)
    # 금 사이로 새어 나오는 빛
    t = seconds(BURST + 0.25)
    glow = sum(np.stack([np.sin(2 * np.pi * f * (1 + d) * t + p) for d, p in ((-0.0011, 0), (0.0013, 2))], 1) * a for f, a in ((587.33, 0.5), (880.0, 0.7), (1174.66, 1), (1760.0, 0.7), (2349.3, 0.45), (3520.0, 0.2)))
    put(fx, glow * (curve(t, (0, 0), (0.35, 0.03), (BURST, 1), (BURST + 0.25, 0)) * (0.72 + 0.28 * np.sin(2 * np.pi * 7.3 * t)))[:, None], 0, 0.05)

    # 조각이 도는 바람: 좌우로 점점 빨리
    span = IGNITE - BURST - 0.06
    turn = lambda t: 0.85 * np.sin(2 * np.pi * (0.75 * t + 0.42 * t ** 2 / 2 * 1.6))
    wind = moving_noise(span, lambda t: 260 * 2 ** (3.6 * (t / span) ** 1.7), 0.85, lambda t: curve(t, (0, 0.55), (0.25, 0.5), (0.9, 0.34), (span * 0.8, 0.8), (span - 0.05, 1.25), (span, 0.0)), turn)
    put(fx, wind, BURST + 0.02, 0.5)
    put(fx, take('ambi_dark_woosh'), BURST - 0.1, 0.4)
    put(fx, riser(BURST + 0.5, IGNITE - 0.06), BURST + 0.5, 0.55)

    # 맞물리는 금속판: 점점 높고 크게
    for i, (at, tone) in enumerate(zip(DOCKS, ('A2', 'D3', 'E3', 'A3', 'C#4', 'E4'))):
        side = (-0.55, 0.55, -0.4, 0.4, -0.2, 0.0)[i]
        size = 0.62 + 0.085 * i
        put(clang, plate(tone, 1.0 - 0.09 * i), at, 0.62 * size, side)
        put(clang, repitch(take('perc_impact1'), i * 1.4 - 1), at, 0.42 * size, side)
        put(clang, repitch(take('perc_impact2'), i * 1.4 - 3), at, 0.26 * size, side * 0.6)

    # 새 계급장이 완성되는 순간
    boom = take('misc_cineboom')
    put(deep, boom, IGNITE - 1.665, 0.95)
    put(deep, stereo(drop(108, 33, 2.4)), IGNITE, 0.95)
    put(deep, stereo(drop(92, 37, 1.5)), WINGS, 0.5)
    put(deep, stereo(drop(104, 36.7, 2.8)), TITLE, 0.9)
    put(clang, plate('Bb2', 1.3), IGNITE, 0.85)
    put(clang, repitch(take('perc_impact1'), -4), IGNITE, 0.6)
    put(clang, take('drum_splash_hard'), IGNITE, 0.42)
    put(fx, take('perc_bell2'), IGNITE, 0.42)
    put(fx, hiss(1.8, 500, 9000, ((0, 1), (0.02, 0.8), (0.12, 0.3), (0.7, 0.06), (1.8, 0))), IGNITE, 0.55)

    # 날개가 펼쳐지는 칼날들: 안쪽에서 바깥쪽으로
    for i in range(5):
        for side in (-1, 1):
            put(fx, blade(0.8 + 0.11 * i + 0.02 * side), WINGS + 0.01 + i * 0.052 + 0.011 * (side > 0), 1.0 - 0.07 * i, side * (0.25 + 0.16 * i))
    put(fx, plate('C3', 1.0), WINGS, 0.4)
    put(fx, plate('D3', 1.3), TITLE, 0.42)

    # 마지막에 내려앉는 반짝임
    for at in TITLE + 0.05 + np.sort(RNG.exponential(0.85, 46)):
        if at < LENGTH - 1.5:
            tone = RNG.choice(['D6', 'F#6', 'A6', 'D7', 'E7', 'F#7', 'A7'])
            f = 440 * 2 ** ((key(tone) - 69) / 12)
            put(fx, ring([f, f * 2.76, f * 5.4], [1, 0.3, 0.1], [1.1, 0.5, 0.2], 1.2, 0.002), at, 0.05 * np.exp(-(at - TITLE) * 0.5) * RNG.uniform(0.4, 1), RNG.uniform(-0.9, 0.9))

    big, near = hall(), hall(1.9, 1.35)
    parts = {
        'strings': (level(strings, -21), 0.55, big),
        'choir': (level(band(choir, 130), -18.5), 0.7, big),
        'brass': (level(drive(level(brass, -14), 1.7), -17.5), 0.42, big),
        'solo': (level(solo, -16.5), 0.42, big),
        'drums': (level(drums, -17), 0.34, big),
        'fx': (level(fx, -16), 0.30, near),
        'clang': (level(clang, -14), 0.32, near),
        'deep': (level(deep, -14.5), 0.10, big),
    }

    # 중요한 순간마다 뒤에 깔린 소리를 잠깐 눌러, 부딪치는 소리가 또렷하게 들리게 합니다.
    t = np.arange(N) / SR
    duck = np.ones(N)
    for at, depth, back in [(at, 0.55, 0.26) for at in DOCKS] + [(BURST, 0.4, 0.5), (WINGS - 0.06, 0.62, 0.075), (TITLE - 0.07, 0.62, 0.09)]:
        duck = np.minimum(duck, 1 - depth * np.where(t < at, np.clip(1 - (at - t) / 0.02, 0, 1), np.exp(-np.maximum(t - at, 0) / back)))
    mix = silence()
    for name, (x, wet, space) in parts.items():
        x = x + reverb(x, space) * wet
        mix += x if name in ('clang', 'deep', 'drums') else x * duck[:, None]

    # 숨을 들이쉬듯, 완성되기 직전에 아주 잠깐 비웁니다. (그래서 커져도 덜 놀라고 더 웅장해요)
    breath = curve(t, (0, 1), (IGNITE - 0.10, 1), (IGNITE - 0.045, 0.16), (IGNITE - 0.006, 0.16), (IGNITE - 0.001, 1), (LENGTH, 1))
    mix *= breath[:, None]
    mix = band(mix, 28)
    mix *= curve(t, (0, 0.0), (0.02, 1), (LENGTH - 2.6, 1), (LENGTH - 0.02, 0), (LENGTH, 0))[:, None]
    for _ in range(3):  # 크기 맞추기 ↔ 튀는 곳 누르기
        mix *= 10 ** ((-15.5 - loudness(mix)) / 20)
        mix = limit(mix, 10 ** (-1.6 / 20))
    print(f'크기 {loudness(mix):.1f} LUFS, 최고점 {20 * np.log10(np.abs(mix).max()):.1f} dBFS')

    target.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '160k', str(target)], input=mix.astype(np.float32).tobytes(), check=True)
    return mix, parts


def loudness(x):
    """ITU-R BS.1770 방식의 통합 크기(LUFS)"""
    f = np.fft.rfftfreq(len(x), 1 / SR)
    z = np.exp(2j * np.pi * f / SR)
    shelf = (1.53512485958697 - 2.69169618940638 / z + 1.19839281085285 / z ** 2) / (1 - 1.69065929318241 / z + 0.73248077421585 / z ** 2)
    high = (1 - 2 / z + 1 / z ** 2) / (1 - 1.99004745483398 / z + 0.99007225036621 / z ** 2)
    y = np.fft.irfft(np.fft.rfft(x, axis=0) * (shelf * high)[:, None], len(x), axis=0)
    n, hop = int(0.4 * SR), int(0.1 * SR)
    power = np.array([(y[i:i + n] ** 2).mean(0).sum() for i in range(0, len(y) - n, hop)])
    keep = power[power > 10 ** ((-70 + 0.691) / 10)]
    keep = keep[keep > keep.mean() * 0.1]
    return -0.691 + 10 * np.log10(keep.mean())


if __name__ == '__main__':
    main(pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2]))
