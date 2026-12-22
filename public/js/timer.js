// 타이머가 흐르는 동안의 일: 1초마다 알려 주기 · 쉬는 시간 계산 · 화면 켜 두기.
// 공부 시간은 초를 하나씩 세는 게 아니라 항상 '지금 시각 − 시작 시각'으로 계산해요.
// 그래서 창을 내리거나, 화면이 꺼지거나, 창을 닫았다 다시 열어도 시간이 그대로 이어집니다.

/** 쉬는 시간이 몇 번 지났고, 다음까지 몇 초 남았는지 */
export function breakStatus(elapsed, breakMin) {
  const every = breakMin * 60;
  const count = Math.floor(Math.max(0, elapsed) / every);
  return { count, left: (count + 1) * every - elapsed, late: elapsed - count * every, every };
}

export class StudyClock {
  #timer = null;
  #settings = null;
  #rung = 0; // 이미 알려 준 쉬는 시간 횟수
  #worker = null;
  #fallback = 0;
  #screen = null;
  #wantsAwake = false;
  #asking = false; // 화면 켜 두기를 부탁하고 답을 기다리는 중
  #onTick;
  #onBreak;

  constructor({ onTick, onBreak }) {
    this.#onTick = onTick;
    this.#onBreak = onBreak;
  }

  /** 타이머를 맡깁니다. 타이머나 쉬는 시간 설정이 바뀔 때마다 불러도 괜찮아요. */
  run(timer, settings) {
    const isNew = this.#timer?.id !== timer.id || this.#timer.at !== timer.at;
    const isChanged = this.#settings?.breakMin !== settings.breakMin || this.#settings?.breakOn !== settings.breakOn;
    this.#timer = timer;
    this.#settings = { ...settings };
    if (isNew || isChanged) this.#rung = breakStatus(this.elapsed(), settings.breakMin).count; // 이미 지난 것은 울리지 않음
    if (isNew) this.#beat(timer.at);
  }

  stop() {
    this.#timer = null;
    this.#settings = null;
    this.#worker?.postMessage(null);
    clearTimeout(this.#fallback);
    this.keepAwake(false);
  }

  elapsed(now = Date.now()) {
    return this.#timer ? Math.max(0, (now - this.#timer.at) / 1000) : 0;
  }

  /** 다음 쉬는 시간까지. 쉬는 타이머가 꺼져 있으면 null */
  nextBreak() {
    return this.#settings?.breakOn ? breakStatus(this.elapsed(), this.#settings.breakMin) : null;
  }

  /** 지금 바로 한 번 확인 (다시 화면을 열었을 때) */
  check = () => {
    if (!this.#timer) return;
    const next = this.nextBreak();
    this.#onTick();
    if (next && next.count > this.#rung) {
      this.#rung = next.count;
      this.#onBreak({ minutes: next.count * this.#settings.breakMin, late: next.late });
    }
  };

  /** 화면이 저절로 꺼지지 않게 합니다. (화면이 보일 때만 가능해서, 다시 보이면 또 불러 주세요) */
  async keepAwake(on) {
    this.#wantsAwake = on;
    if (!on) {
      this.#screen?.release().catch(() => {});
      this.#screen = null;
      return;
    }
    if (this.#screen || this.#asking || document.hidden || !navigator.wakeLock) return;
    this.#asking = true;
    try {
      const lock = await navigator.wakeLock.request('screen');
      lock.addEventListener('release', () => {
        if (this.#screen === lock) this.#screen = null;
      });
      this.#screen = lock;
      if (!this.#wantsAwake) this.keepAwake(false); // 답을 기다리는 사이에 멈췄으면
    } catch {
      /* 배터리 절약 모드 등 */
    } finally {
      this.#asking = false;
    }
  }

  // 창을 내리면 브라우저가 화면 쪽 타이머를 늦춰요. 그래서 1초 신호는 따로 도는 워커가 보냅니다.
  #beat(anchor) {
    clearTimeout(this.#fallback);
    try {
      if (!this.#worker) {
        this.#worker = new Worker(new URL('./tick-worker.js?v=3', import.meta.url));
        this.#worker.onmessage = this.check;
        this.#worker.onerror = () => this.#beatHere();
      }
      this.#worker.postMessage(anchor);
    } catch {
      this.#beatHere();
    }
    this.check();
  }

  #beatHere() {
    clearTimeout(this.#fallback);
    if (!this.#timer) return;
    this.#fallback = setTimeout(() => {
      this.check();
      this.#beatHere();
    }, 1000 - ((Date.now() - this.#timer.at) % 1000));
  }
}
