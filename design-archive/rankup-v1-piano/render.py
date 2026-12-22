#!/usr/bin/env python3
"""Study Star 피아노 소리 만들기.

사이트에서 쓰는 두 소리(public/assets/sound/*.mp3)를 실제 그랜드 피아노 녹음으로 만듭니다.
곡은 이 사이트를 위해 새로 쓴 것이고, 아래 SCORE 부분의 음과 세기를 고쳐서 다시 만들 수 있어요.

  준비물: python3 + numpy, ffmpeg
  1) 빈 폴더에서 피아노 녹음 받기
       npm i --ignore-scripts @audio-samples/piano-velocity3 @audio-samples/piano-velocity5 \
             @audio-samples/piano-velocity7 @audio-samples/piano-velocity9 @audio-samples/piano-velocity11
  2) 소리 만들기
       python3 tools/piano/render.py <그 폴더>/node_modules/@audio-samples public/assets/sound

피아노 녹음: Salamander Grand Piano V3 — Alexander Holm, CC BY 3.0
"""
import pathlib
import subprocess
import sys

import numpy as np

SR = 48_000
LAYERS = (3, 5, 7, 9, 11)          # 받아 둔 세기 단계 (1 아주 여리게 ~ 16 아주 세게)
PITCH = {'C': 0, 'C#': 1, 'Db': 1, 'D': 2, 'D#': 3, 'Eb': 3, 'E': 4, 'F': 5, 'F#': 6, 'Gb': 6,
         'G': 7, 'G#': 8, 'Ab': 8, 'A': 9, 'A#': 10, 'Bb': 10, 'B': 11}
SAMPLED = {0: 'C', 3: 'D#', 6: 'F#', 9: 'A'}   # 녹음이 있는 음

# ───────────────────────── SCORE ─────────────────────────
# (시작 초, 음, 세기 1~11, [울리는 초])  ·  ('pedal', 초) 는 페달을 떼고 다시 밟는 순간
# 계급 상승: 아주 여리게 올라가다가 정확히 2.4초에 넓은 D장조 화음이 열립니다.
RANK_UP = [
    # 모여드는 부분 (G → A)
    (0.00, 'G2', 1.0), (0.02, 'D3', 1.0), (0.30, 'G3', 1.5), (0.60, 'B3', 2.1), (0.90, 'D4', 2.8),
    ('pedal', 1.20),
    (1.20, 'A2', 2.8), (1.22, 'E3', 2.8), (1.50, 'C#4', 4.2), (1.80, 'E4', 5.4), (2.10, 'A4', 6.6),
    ('pedal', 2.38),
    # 2.4초: 낮은 음부터 부드럽게 굴려 여는 화음
    (2.34, 'D1', 7.0), (2.355, 'D2', 7.0), (2.37, 'A2', 6.4), (2.385, 'D3', 6.6), (2.40, 'F#3', 6.2),
    (2.415, 'A3', 6.6), (2.43, 'D4', 7.0), (2.445, 'F#4', 7.4), (2.46, 'A4', 7.8), (2.48, 'D5', 9.4),
    (3.00, 'A3', 4.4), (3.30, 'D4', 4.8), (3.60, 'F#4', 4.8), (3.90, 'A4', 5.0),
    (3.62, 'E5', 7.2), (3.92, 'F#5', 7.8), (4.24, 'A5', 9.0),
    ('pedal', 4.80),
    # 답하는 부분 (G → A)
    (4.80, 'G1', 5.4), (4.82, 'G2', 5.4), (4.84, 'D3', 4.8), (5.10, 'G3', 4.4), (5.12, 'B3', 4.4), (5.40, 'D4', 4.6),
    (5.42, 'G5', 7.4), (5.72, 'F#5', 7.0),
    ('pedal', 6.02),
    (6.02, 'A1', 5.0), (6.04, 'A2', 5.0), (6.06, 'E3', 4.6), (6.32, 'A3', 4.2), (6.34, 'D4', 4.4, 0.34),
    (6.05, 'E5', 7.4), (6.68, 'C#4', 4.4), (6.98, 'E4', 4.2),
    ('pedal', 7.32),
    # 마무리: 여리게 굴린 D장조, 높은 곳에서 두 음
    (7.32, 'D2', 4.8), (7.37, 'A2', 4.2), (7.42, 'D3', 4.2), (7.47, 'F#3', 4.2), (7.52, 'A3', 4.2),
    (7.57, 'D4', 4.4), (7.62, 'F#4', 4.8), (7.67, 'A4', 5.0), (7.74, 'D5', 6.4),
    (8.36, 'A5', 4.4), (8.84, 'D6', 3.6),
]

# 쉬는 시간: 전화기 스피커에서도 들리는 음역(C5~C6)에서 종소리처럼 두 번 부드럽게 부릅니다.
BREAK = [
    (0.00, 'F2', 1.4), (0.02, 'C3', 1.4), (0.33, 'A3', 2.2), (0.66, 'C4', 3.0),
    (0.99, 'C5', 4.8), (1.32, 'F5', 6.0), (1.65, 'A5', 7.4),
    ('pedal', 2.64),
    (2.64, 'Bb2', 2.6), (2.67, 'F3', 2.6), (2.97, 'A3', 3.0), (3.30, 'D4', 3.4),
    (3.30, 'G5', 6.8), (3.96, 'F5', 6.2), (4.29, 'D5', 5.6),
    ('pedal', 5.28),
    (5.28, 'C2', 2.0), (5.31, 'G2', 2.2), (5.34, 'F3', 2.6), (5.61, 'Bb3', 3.2), (5.94, 'D4', 3.4),
    (5.63, 'C5', 5.4), (5.96, 'F5', 6.2), (6.29, 'G5', 7.0),
    ('pedal', 7.30),
    (7.30, 'F2', 2.6), (7.36, 'C3', 2.6), (7.42, 'A3', 3.0), (7.48, 'E4', 3.4), (7.54, 'G4', 3.8),
    (7.60, 'C5', 5.0), (7.68, 'A5', 6.8), (8.30, 'C6', 5.0),
]

PIECES = {
    'rank-up': dict(score=RANK_UP, length=12.2, fade=3.0, lufs=-17.5, wet=0.30),
    'break': dict(score=BREAK, length=11.8, fade=3.0, lufs=-18.5, wet=0.26),
}
# ─────────────────────────────────────────────────────────


def midi(name):
    return PITCH[name[:-1]] + 12 * (int(name[-1]) + 1)


class Piano:
    def __init__(self, folder):
        self.folder = pathlib.Path(folder)
        self.cache = {}

    def sample(self, note, layer):
        """가장 가까운 녹음을 골라 반음 이내로 음높이를 맞춥니다."""
        key = (note, layer)
        if key in self.cache:
            return self.cache[key]
        shift = min((-1, 0, 1), key=lambda d: (((note + d) % 12) not in SAMPLED, abs(d)))
        src = note + shift
        name = f'{SAMPLED[src % 12]}{src // 12 - 1}v{layer}.ogg'
        path = self.folder / f'piano-velocity{layer}' / 'audio' / name
        rate = SR * 2 ** (-shift / 12)
        raw = subprocess.run(
            ['ffmpeg', '-v', 'error', '-i', str(path), '-af', f'aresample={SR},asetrate={rate:.4f},aresample={SR}',
             '-f', 'f32le', '-ac', '2', '-'], check=True, capture_output=True).stdout
        wave = np.frombuffer(raw, dtype='<f4').reshape(-1, 2).astype(np.float64)
        level = np.abs(wave).max(axis=1)
        start = max(0, int(np.argmax(level > level.max() * 0.03)) - int(0.004 * SR))   # 앞 무음 정리
        self.cache[key] = wave[start:]
        return self.cache[key]

    def note(self, name, dyn, hold):
        """세기 dyn, hold초 동안 울리고 댐퍼로 잦아드는 한 음"""
        layer = min(LAYERS, key=lambda v: (abs(v - dyn), v))
        step = 3.2 if dyn < layer == LAYERS[0] else 1.35                                # 가장 여린 녹음보다 더 여리게
        gain = 10 ** ((dyn - layer) * step / 20)
        wave = self.sample(midi(name), layer)
        tau = 0.10 + max(0, 60 - midi(name)) * 0.006                                    # 낮은 줄일수록 늦게 멎음
        size = min(len(wave), int((hold + tau * 7) * SR))
        env = np.ones(size)
        off = int(hold * SR)
        if off < size:
            env[off:] = np.exp(-np.arange(size - off) / (tau * SR))
        fade_in = int(0.003 * SR)
        env[:fade_in] *= np.linspace(0, 1, fade_in)
        return wave[:size] * env[:, None] * gain


def hall(seconds=3.6, seed=7):
    """홀 울림(스테레오 임펄스 응답). 높은 소리일수록 빨리 사라집니다."""
    rng = np.random.default_rng(seed)
    size = int(seconds * SR)
    t = np.arange(size) / SR
    freq = np.fft.rfftfreq(size, 1 / SR)
    out = np.zeros((size, 2))
    for low, high, rt60, gain in ((40, 350, 2.7, 0.9), (350, 1800, 2.3, 1.0), (1800, 5200, 1.5, 0.55), (5200, 14000, 0.8, 0.2)):
        band = 1 / (1 + (low / np.maximum(freq, 1)) ** 6) / (1 + (freq / high) ** 6)
        noise = np.fft.irfft(np.fft.rfft(rng.standard_normal((size, 2)), axis=0) * band[:, None], size, axis=0)
        noise /= np.sqrt((noise ** 2).mean())
        out += noise * (10 ** (-3 * t / rt60))[:, None] * gain
    out *= (1 - np.exp(-t / 0.018))[:, None]                                            # 부드럽게 시작
    return out / np.sqrt((out ** 2).sum(axis=0).mean())


def convolve(x, ir):
    size = len(x) + len(ir)
    n = 1 << (size - 1).bit_length()
    return np.fft.irfft(np.fft.rfft(x, n, axis=0) * np.fft.rfft(ir, n, axis=0), n, axis=0)[:size]


def soften(x):
    """바닥 울림은 걷어 내고, 높은 소리는 살짝 눌러 둥글게"""
    freq = np.fft.rfftfreq(len(x), 1 / SR)
    curve = 1 / (1 + (32 / np.maximum(freq, 1)) ** 4)
    curve *= 10 ** (-3.2 / 20 * (1 / (1 + (4200 / np.maximum(freq, 1)) ** 2)))
    return np.fft.irfft(np.fft.rfft(x, axis=0) * curve[:, None], len(x), axis=0)


def render(piano, score, length, fade, lufs, wet):
    del lufs
    total = int((length + 1) * SR)
    pedals = sorted(event[1] for event in score if event[0] == 'pedal') + [length + 5]
    dry = np.zeros((total, 2))
    rng = np.random.default_rng(3)
    for event in score:
        if event[0] == 'pedal':
            continue
        start, name, dyn = event[:3]
        lift = start + event[3] if len(event) > 3 else next(p for p in pedals if p > start + 0.05)
        wave = piano.note(name, dyn + rng.uniform(-0.12, 0.12), lift - start + 0.04)
        at = max(0, int((start + rng.uniform(-0.003, 0.003)) * SR))
        stop = min(total, at + len(wave))
        dry[at:stop] += wave[:stop - at]
    delay = int(0.022 * SR)
    room = convolve(dry, hall())[:total - delay]
    mix = dry.copy()
    mix[delay:] += room * wet
    mix = soften(mix)[:int(length * SR)]
    middle = mix.mean(axis=1, keepdims=True)
    mix = middle + (mix - middle) * 0.8                                                 # 좌우 폭을 살짝 좁히고
    mix *= np.sqrt((mix ** 2).mean() / (mix ** 2).mean(axis=0))                         # 양쪽 크기를 맞춤
    ramp = int(fade * SR)
    mix[-ramp:] *= (0.5 + 0.5 * np.cos(np.linspace(0, np.pi, ramp)))[:, None]
    return mix


def loudness(path):
    text = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', str(path), '-af', 'ebur128=peak=true', '-f', 'null', '-'],
                          capture_output=True, text=True, check=True).stderr
    tail = text[text.rindex('Summary:'):]
    get = lambda label: float(tail.split(label)[1].split()[0])
    return get('I:'), get('Peak:')


def main():
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    piano, out = Piano(sys.argv[1]), pathlib.Path(sys.argv[2])
    out.mkdir(parents=True, exist_ok=True)
    for name, piece in PIECES.items():
        wave = render(piano, **piece)
        tmp = out / f'.{name}.wav'

        def save(data):
            subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-',
                            '-c:a', 'pcm_f32le', str(tmp)], input=data.astype('<f4').tobytes(), check=True)

        save(wave)
        level, peak = loudness(tmp)
        gain = min(piece['lufs'] - level, -2.0 - peak)       # 목표 크기, 단 최고점은 -2dB 아래
        save(wave * 10 ** (gain / 20))
        target = out / f'{name}.mp3'
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', str(tmp), '-c:a', 'libmp3lame', '-b:a', '128k',
                        '-map_metadata', '-1', str(target)], check=True)
        tmp.unlink()
        print(f'{target}  {len(wave) / SR:.1f}초  {loudness(target)[0]:.1f} LUFS  최고점 {loudness(target)[1]:.1f} dB  {target.stat().st_size // 1024} KB')


if __name__ == '__main__':
    main()
