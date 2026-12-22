// 소리. rankUp: 계급이 오를 때 (부서지고 맞물리는 소리와 웅장한 관현악), rest: 쉬는 시간 (피아노)
//   play('rankUp' | 'rest')  화면을 보고 있을 때 들려주는 소리 (Web Audio)
//   background               휴대폰에서 화면이 꺼져도 쉬는 소리를 들려주기 위한 재생기 (<audio>)
// 만드는 법: tools/rank-sound/render.py, tools/piano/render.py · 녹음의 출처: README

const FILES = {
  rankUp: new URL('../assets/sound/promotion.mp3', import.meta.url).href,
  rest: new URL('../assets/sound/break.mp3', import.meta.url).href,
};
export const soundFiles = Object.values(FILES);
const RATE = 48_000;

let ctx = null;
let unlocked = false;
let level = 0.7; // 0 ~ 1
let playing = null;
let turn = 0; // 마지막으로 부탁받은 소리의 번호 (그만두면, 늦게 켜지려던 소리도 나지 않게)
let idleTimer = 0;
let refreshTimer = 0;
const buffers = new Map();

/** 소리 크기 0~100 */
export function setVolume(percent) {
  level = (Math.min(100, Math.max(0, percent)) / 100) ** 1.5;
  if (playing) playing.gain.gain.setTargetAtTime(level, ctx.currentTime, 0.05);
  clearTimeout(refreshTimer);
  refreshTimer = setTimeout(() => background.refresh(), 300);
}

/** 브라우저는 화면을 한 번 누른 뒤에만 소리를 허락해요. 클릭할 때마다 불러 주세요. */
export function unlock() {
  try {
    ctx ??= new AudioContext({ latencyHint: 'playback' });
    if (ctx.state !== 'running') {
      ctx.resume().then(() => {
        unlocked = true;
        rest();
      }, () => {});
    } else {
      unlocked = true;
    }
  } catch {
    /* 소리를 쓸 수 없는 브라우저 */
  }
}

export const isUnlocked = () => unlocked;

/** 쓸 때 바로 나오도록 미리 받아 둡니다. */
export function preload(...names) {
  for (const name of names) load(name).catch(() => {});
}

function load(name) {
  if (!buffers.has(name)) {
    const job = (async () => {
      const res = await fetch(FILES[name]);
      if (!res.ok) throw new Error(`소리 파일을 받지 못했어요 (${res.status})`);
      return new OfflineAudioContext(2, 1, RATE).decodeAudioData(await res.arrayBuffer());
    })();
    buffers.set(name, job);
    job.catch(() => buffers.delete(name)); // 다음에 다시 시도
  }
  return buffers.get(name);
}

/**
 * 소리를 냅니다. 냈으면 { delay: 실제로 들리기까지 걸리는 초 }, 못 냈으면 null
 * passed(): 함께 보이는 장면이 이미 지나온 시간(초). 블루투스 이어폰처럼 켜지는 데
 * 오래 걸리는 기기에서는 장면이 먼저 시작되고, 소리는 장면의 그 자리부터 이어서 냅니다.
 */
export async function play(name, passed = () => 0) {
  if (!ctx) return null;
  const mine = ++turn;
  clearTimeout(idleTimer);
  const buffer = (await Promise.race([load(name).catch(() => null), wait(2500)])) ?? (await synth(name));
  await Promise.race([ctx.resume().catch(() => {}), wait(6000)]);
  const late = passed();
  if (ctx.state !== 'running' || mine !== turn || late > buffer.duration - 1) {
    rest();
    return null;
  }
  unlocked = true;
  fade(0.7);
  const delay = (ctx.baseLatency || 0) + (ctx.outputLatency || 0);
  const gain = new GainNode(ctx, { gain: late ? 0 : level });
  if (late) gain.gain.setTargetAtTime(level, ctx.currentTime, 0.2);
  const source = new AudioBufferSourceNode(ctx, { buffer });
  source.connect(gain).connect(ctx.destination);
  source.start(0, late ? late + delay : 0);
  const now = { source, gain };
  playing = now;
  source.onended = () => {
    if (playing === now) playing = null;
    rest();
  };
  return { delay };
}

/** 지금 나는 소리를 서서히 멈추고, 막 켜지려던 소리도 그만둡니다. */
export function stop(seconds = 1.2) {
  turn += 1;
  fade(seconds);
}

function fade(seconds) {
  background.quiet();
  if (!playing) return;
  const { source, gain } = playing;
  playing = null;
  gain.gain.cancelScheduledValues(ctx.currentTime);
  gain.gain.setTargetAtTime(0, ctx.currentTime, seconds / 4);
  source.stop(ctx.currentTime + seconds);
}

// 소리를 안 낼 때는 재생 장치를 쉬게 해서 배터리를 아낍니다.
function rest() {
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => {
    if (!playing && ctx.state === 'running') ctx.suspend().catch(() => {});
  }, 3000);
}

const wait = (ms) => new Promise((done) => setTimeout(done, ms));

/** 인터넷이 끊겨 소리 파일을 못 받았을 때 대신 쓰는 간단한 소리 */
function synth(name) {
  const out = new OfflineAudioContext(2, RATE * 9, RATE);
  const tone = (at, hertz, strength, fall, attack = 0.012) => {
    const osc = new OscillatorNode(out, { frequency: hertz });
    const env = new GainNode(out, { gain: 0 });
    env.gain.setValueAtTime(0, at);
    env.gain.linearRampToValueAtTime(strength, at + attack);
    env.gain.setTargetAtTime(0, at + attack, fall);
    osc.connect(env).connect(out.destination);
    osc.start(at);
    osc.stop(9);
  };
  const hertz = (midi) => 440 * 2 ** ((midi - 69) / 12);

  if (name === 'rest') {
    const notes = [[0, 72, 0.5], [0.35, 77, 0.6], [0.7, 81, 0.75], [1.9, 79, 0.6], [2.6, 77, 0.55], [3.6, 72, 0.5], [3.7, 81, 0.6]];
    for (const [at, midi, strength] of notes) {
      for (const n of [1, 2, 3, 4]) tone(at, hertz(midi) * n, (strength * 0.16) / n ** 1.8, 1.1 / n);
    }
  } else {
    // 장면(forge.js의 TIMES)에 맞춘 북과 쇳소리: 금이 가고, 부서지고, 맞물리고, 완성되고, 이름이 나타날 때
    const hits = [[0.35, 0.12], [0.7, 0.15], [1.05, 0.18], [1.4, 0.4], [2.8, 0.16], [3.15, 0.18], [3.5, 0.2], [3.675, 0.22], [3.85, 0.24], [4.2, 0.45], [5.6, 0.3]];
    for (const [at, strength] of hits) {
      for (const [pitch, share, fall] of [[58, 1, 0.32], [87, 0.6, 0.18], [640, 0.14, 0.09], [1730, 0.1, 0.06], [2890, 0.06, 0.04]]) tone(at, pitch, strength * share, fall, 0.004);
    }
    // 그 밑에서 점점 넓어지는 금관풍 화음
    const chords = [[1.4, 0.5, [34, 46, 53, 58]], [2.8, 0.55, [36, 48, 55, 60, 64]], [4.2, 1.7, [38, 50, 57, 62, 66, 69]]];
    for (const [at, fall, chord] of chords) {
      for (const midi of chord) for (const n of [1, 2, 3, 4, 5]) tone(at, hertz(midi) * n, 0.05 / n, fall / n ** 0.5, 0.05 * n);
    }
  }
  return out.startRendering();
}

/* ───────────────────────── 화면이 꺼져 있을 때 (휴대폰) ─────────────────────────
   휴대폰은 화면이 꺼진 사이트를 곧 재워 버려요. 그래서 거의 들리지 않는 소리를 계속 틀어
   사이트를 깨워 두고, 쉬는 시간이 되면 같은 재생기로 피아노 소리를 들려줍니다.
   잠금 화면에는 '공부 시간이 흐르고 있어요'가 함께 표시돼요. */

export const background = {
  audio: null,
  active: false,
  starting: false,
  hush: null,
  chimeUrl: null,

  /** 화면을 누른 순간에만 시작할 수 있어요. */
  start() {
    if (this.active || this.starting) return;
    this.starting = true;
    this.hush ??= URL.createObjectURL(quietWav());
    const audio = (this.audio ??= new Audio());
    audio.loop = true;
    audio.src = this.hush;
    audio.onended = null;
    audio.onplaying = () => {
      this.active = true;
      if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'playing';
    };
    // 다른 앱의 음악이 시작되면 우리 소리가 멈춰요. 음악을 방해하지 않도록 다시 켜지 않습니다.
    audio.onpause = () => {
      if (!audio.ended) this.active = false;
    };
    audio.play().catch(() => {
      this.active = false;
    }).finally(() => {
      this.starting = false;
    });
    this.refresh();
  },

  /** 소리 크기가 바뀌면 다시 만듭니다. (iPhone은 재생기의 소리 크기를 바꿀 수 없어서) */
  async refresh() {
    if (!this.audio) return;
    const volume = level;
    try {
      const url = URL.createObjectURL(toWav(await load('rest'), volume));
      if (volume !== level) return URL.revokeObjectURL(url);
      if (this.chimeUrl && this.audio.src !== this.chimeUrl) URL.revokeObjectURL(this.chimeUrl);
      this.chimeUrl = url;
    } catch {
      /* 다음에 다시 */
    }
  },

  /** 쉬는 소리를 냅니다. 냈으면 true */
  async chime() {
    if (!this.active || !this.chimeUrl) return false;
    const { audio } = this;
    audio.loop = false;
    audio.src = this.chimeUrl;
    audio.onended = () => this.quiet();
    try {
      await audio.play();
      return true;
    } catch {
      this.active = false;
      return false;
    }
  },

  /** 쉬는 소리를 그치고 다시 조용히 깨워 두기만 합니다. */
  quiet() {
    const { audio } = this;
    if (!audio?.onended) return;
    audio.onended = null;
    audio.loop = true;
    audio.src = this.hush;
    audio.play().catch(() => {
      this.active = false;
    });
  },

  /** 잠금 화면·알림창의 재생 정보. 진행 막대는 다음 쉬는 시간까지예요. */
  describe({ title, artist, artwork, duration, position }) {
    if (!('mediaSession' in navigator) || !this.audio) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({ title, artist, album: 'Study Star', artwork });
      navigator.mediaSession.setPositionState?.({ duration, position: Math.min(position, duration), playbackRate: 1 });
    } catch {
      /* 지원하지 않는 브라우저 */
    }
  },

  stop() {
    if (!this.audio) return;
    this.active = false;
    this.starting = false;
    this.audio.onended = null;
    this.audio.pause();
    this.audio.removeAttribute('src');
    this.audio.load();
    this.audio = null;
    if ('mediaSession' in navigator) {
      navigator.mediaSession.metadata = null;
      navigator.mediaSession.playbackState = 'none';
    }
  },
};

/** 20초짜리 아주 여린 바람 소리 (약 -68dB: 사람 귀에는 거의 안 들려요) */
function quietWav() {
  const rate = 8000;
  const samples = new Int16Array(rate * 20);
  let smooth = 0;
  for (let i = 0; i < samples.length; i += 1) {
    smooth += 0.35 * (Math.random() * 2 - 1 - smooth);
    samples[i] = Math.round(smooth * 52);
  }
  return wav([samples], rate);
}

function toWav(buffer, volume) {
  const channels = Array.from({ length: buffer.numberOfChannels }, (_, c) =>
    Int16Array.from(buffer.getChannelData(c), (v) => Math.max(-1, Math.min(1, v * volume)) * 32767));
  return wav(channels, buffer.sampleRate);
}

function wav(channels, rate) {
  const count = channels[0].length;
  const block = channels.length * 2;
  const view = new DataView(new ArrayBuffer(44 + count * block));
  const text = (at, value) => [...value].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  text(0, 'RIFF');
  view.setUint32(4, 36 + count * block, true);
  text(8, 'WAVEfmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels.length, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * block, true);
  view.setUint16(32, block, true);
  view.setUint16(34, 16, true);
  text(36, 'data');
  view.setUint32(40, count * block, true);
  let at = 44;
  for (let i = 0; i < count; i += 1) {
    for (const samples of channels) {
      view.setInt16(at, samples[i], true);
      at += 2;
    }
  }
  return new Blob([view], { type: 'audio/wav' });
}
