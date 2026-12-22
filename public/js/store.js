// 저장소: 무엇을 하든 이 기기에 먼저 저장하고(바로 반영), 로그인했으면 계정(Firestore)에 이어서 저장합니다.
//
//   base  서버(또는 이 기기)에 저장된 마지막 상태
//   ops   아직 계정에 저장하지 못한 작업들 — 인터넷이 끊기거나 창을 닫아도 남아 있다가 다시 저장돼요.
//   화면에 보이는 state = base + ops

import { applyOps, emptyState, newId, normalizeState } from './core.js?v=3';

const GUEST_KEY = 'studystar.guest.v2';
const GUEST_KEY_V1 = 'studystar.guest.v1';
const LAST_USER_KEY = 'studystar.last-user';
const DEVICE_KEY = 'studystar.device';
const userKey = (uid) => `studystar.user.${uid}.v2`;

const RETRY_SECONDS = [5, 15, 60, 300];
const COMMIT_TIMEOUT = 25_000;

/* ───────────────────────── 이 기기의 저장 공간 ───────────────────────── */

// 브라우저가 저장을 막아 둔 경우에는 창이 열려 있는 동안만 기억합니다.
const memory = new Map();

function read(key) {
  if (memory.has(key)) return structuredClone(memory.get(key));
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {
    return null;
  }
}

function write(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    memory.delete(key);
  } catch {
    memory.set(key, structuredClone(value));
  }
}

function remove(key) {
  memory.delete(key);
  try {
    localStorage.removeItem(key);
  } catch {
    /* 무시 */
  }
}

export const isStorageBlocked = () => memory.size > 0;

/** 소리 크기처럼 기기마다 다르게 두는 설정 */
export function loadDevice(defaults) {
  const saved = read(DEVICE_KEY) ?? {};
  const out = { ...defaults };
  for (const key of Object.keys(defaults)) if (typeof saved[key] === typeof defaults[key]) out[key] = saved[key];
  return out;
}
export const saveDevice = (device) => write(DEVICE_KEY, device);

/** 다른 탭에서 설정을 바꿨을 때 */
export const watchDevice = (run) => window.addEventListener('storage', (event) => event.key === DEVICE_KEY && run());

/** 마지막으로 로그인한 사람 — 다시 열었을 때 로그인 확인을 기다리지 않고 바로 보여 주려고 기억합니다. */
export const loadLastUser = () => {
  const user = read(LAST_USER_KEY);
  return typeof user?.uid === 'string' ? user : null;
};
export const saveLastUser = (user) => (user ? write(LAST_USER_KEY, user) : remove(LAST_USER_KEY));

function readFile(key) {
  const raw = read(key);
  if (!raw?.base) return null;
  const ops = Array.isArray(raw.ops) ? raw.ops.filter((op) => typeof op?.t === 'string' && typeof op?.k === 'string') : [];
  return { base: normalizeState(raw.base), ops };
}

/** 예전 버전(날짜 → 분)으로 저장된 기록을 새 모양으로 바꿉니다. */
function upgradeGuest() {
  const old = read(GUEST_KEY_V1);
  if (!old) return;
  if (!read(GUEST_KEY)) {
    const days = Object.fromEntries(Object.entries(old.records ?? {}).map(([date, minutes]) => [date, { s: minutes * 60, p: {} }]));
    write(GUEST_KEY, { base: normalizeState({ motto: old.motto, days }), ops: [] });
  }
  remove(GUEST_KEY_V1);
}

/* ───────────────────────── 저장소 ───────────────────────── */

export class Store {
  #key;
  #file;
  #cloud = null;
  #unlisten = null;
  #listenerDead = false;
  #flushing = null;
  #again = false;
  #fails = 0;
  #retry = 0;
  #listeners = new Set();

  static guest() {
    upgradeGuest();
    return new Store(GUEST_KEY, true);
  }

  static user(uid) {
    return new Store(userKey(uid), false);
  }

  constructor(key, isGuest) {
    this.#key = key;
    const file = readFile(key);
    this.isGuest = isGuest;
    this.loaded = isGuest || Boolean(file); // 화면에 보여 줄 데이터가 준비됐는지
    this.sync = isGuest ? 'local' : 'connecting'; // local | connecting | saving | synced | offline | denied | error
    this.error = null;
    this.#use(file ?? { base: emptyState(), ops: [] });
    window.addEventListener('storage', this.#onStorage);
  }

  /** 바뀔 때마다 부를 함수를 등록합니다. */
  subscribe(listener) {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  get pending() {
    return this.#file.ops.length;
  }

  /** 작업을 적용합니다. 화면에는 바로 반영되고, 계정에는 뒤이어 저장돼요. */
  dispatch(...ops) {
    const stamped = ops.map((op) => ({ ...op, k: newId() }));
    this.#edit((file) => {
      if (this.isGuest) file.base = applyOps(file.base, stamped);
      else file.ops.push(...stamped);
    });
    if (!this.isGuest) this.flush();
  }

  /** 계정(Firestore)에 연결합니다. */
  connect(cloud) {
    this.#cloud = cloud;
    this.#listen();
    window.addEventListener('online', this.#wake);
    document.addEventListener('visibilitychange', this.#wake);
    if (this.pending) this.flush();
  }

  /** 아직 저장하지 못한 작업을 계정에 저장합니다. 한 번에 하나씩만 실행돼요. */
  flush() {
    if (!this.#cloud) return Promise.resolve();
    this.#again = true;
    this.#flushing ??= (async () => {
      while (this.#again) {
        this.#again = false;
        await this.#exclusive(() => this.#commitPending());
      }
      this.#flushing = null;
    })();
    return this.#flushing;
  }

  /** 남은 저장을 잠시 기다립니다. 모두 저장됐으면 true */
  async settle(ms = 4000) {
    if (this.pending) await Promise.race([this.flush(), new Promise((done) => setTimeout(done, ms))]);
    return this.pending === 0;
  }

  close({ forget = false } = {}) {
    this.#unlisten?.();
    this.#unlisten = null;
    this.#cloud = null;
    this.#listeners.clear();
    clearTimeout(this.#retry);
    window.removeEventListener('storage', this.#onStorage);
    window.removeEventListener('online', this.#wake);
    document.removeEventListener('visibilitychange', this.#wake);
    if (forget) remove(this.#key);
  }

  /* ── 내부 ── */

  #use(file) {
    this.#file = file;
    this.state = applyOps(file.base, file.ops);
  }

  #emit() {
    for (const listener of [...this.#listeners]) listener(this);
  }

  // 다른 탭에서 바꾼 내용과 섞이도록 항상 저장된 것을 다시 읽고 고칩니다.
  #edit(change) {
    const before = JSON.stringify(this.state);
    const file = readFile(this.#key) ?? { base: emptyState(), ops: [] };
    change(file);
    write(this.#key, file);
    this.#use(file);
    if (JSON.stringify(this.state) !== before) this.#emit();
  }

  #setSync(sync, error = null) {
    if (this.sync === sync && this.error?.code === error?.code) return;
    this.sync = sync;
    this.error = error;
    this.#emit();
  }

  #onStorage = (event) => {
    if (event.key !== this.#key && event.key !== null) return;
    const file = readFile(this.#key);
    if (!file) return;
    this.#use(file);
    this.#emit();
  };

  #wake = () => {
    if (document.hidden || !this.#cloud) return;
    if (this.#listenerDead) this.#listen();
    if (this.pending) this.flush();
  };

  #listen() {
    this.#unlisten?.();
    this.#listenerDead = false;
    const first = {};
    let ready = false;
    const receive = (part) => {
      let incoming = part;
      if (!ready) {
        Object.assign(first, part);
        if (!('categories' in first) || !('days' in first)) return; // 처음에는 두 가지를 다 받은 뒤에 보여 줍니다.
        ready = true;
        incoming = first;
      }
      const wasLoaded = this.loaded;
      this.loaded = true;
      this.#edit((file) => Object.assign(file.base, incoming));
      if (!this.pending) this.#setSync('synced');
      if (!wasLoaded) this.#emit();
    };
    this.#unlisten = this.#cloud.listen({
      user: receive,
      days: (days) => receive({ days }),
      error: (err) => {
        this.#listenerDead = true;
        this.#failed(err);
      },
    });
  }

  // 탭을 여러 개 열어도 한 탭씩 차례로 저장합니다.
  #exclusive(work) {
    return navigator.locks ? navigator.locks.request(`${this.#key}.sync`, work) : work();
  }

  async #commitPending() {
    for (;;) {
      const batch = nextBatch(readFile(this.#key)?.ops ?? []);
      if (!batch.length || !this.#cloud) break;
      if (this.sync === 'synced') this.#setSync('saving');
      let result;
      try {
        result = await withTimeout(this.#cloud.commit(batch), COMMIT_TIMEOUT);
      } catch (err) {
        this.#failed(err);
        return;
      }
      const sent = new Set(batch.map((op) => op.k));
      this.#edit((file) => {
        const { days, ...user } = result;
        Object.assign(file.base, user);
        for (const [date, day] of Object.entries(days)) {
          if (day) file.base.days[date] = day;
          else delete file.base.days[date];
        }
        file.ops = file.ops.filter((op) => !sent.has(op.k));
      });
      this.#fails = 0;
    }
    if (this.#cloud && !this.#listenerDead && this.loaded) this.#setSync('synced');
  }

  #failed(err) {
    if (!this.#cloud) return;
    console.warn('계정에 저장하지 못했어요.', err);
    const code = err?.code ?? '';
    const denied = code === 'permission-denied' || code === 'unauthenticated';
    const offline = !navigator.onLine || ['unavailable', 'deadline-exceeded', 'aborted', 'cancelled'].includes(code);
    this.#setSync(denied ? 'denied' : offline ? 'offline' : 'error', err);
    const wait = RETRY_SECONDS[Math.min(this.#fails, RETRY_SECONDS.length - 1)];
    this.#fails += 1;
    clearTimeout(this.#retry);
    this.#retry = setTimeout(this.#wake, wait * 1000);
  }
}

/** 한 번에 저장할 만큼만 앞에서부터 꺼냅니다. (Firestore는 한 번에 500개까지) */
function nextBatch(ops) {
  const batch = [];
  let weight = 0;
  for (const op of ops) {
    weight += op.t === 'merge' ? Object.keys(op.days).length : 1;
    if (batch.length && (weight > 200 || batch.length >= 60)) break;
    batch.push(op);
  }
  return batch;
}

function withTimeout(promise, ms) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(Object.assign(new Error('시간 초과'), { code: 'deadline-exceeded' })), ms);
    promise.then(resolve, reject).finally(() => clearTimeout(timer));
  });
}
