// 로그인하지 않았을 때 쓰는 임시 저장소 (이 브라우저의 localStorage).
// 로그인하면 Firebase(Firestore)에 저장되고, 여기 있던 기록은 계정으로 옮길 수 있어요.

import { MAX_MINUTES } from './ranks.js';

export const DEFAULT_MOTTO = '배움은 자신을 위한 것이지만, 위대한 실천은 세상을 위한 것이다.';
export const MOTTO_MAX = 120;

const GUEST_KEY = 'studystar.guest.v1';
export const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isValidMinutes(value) {
  return Number.isInteger(value) && value >= 1 && value <= MAX_MINUTES;
}

function emptyGuest() {
  return { motto: null, records: {} };
}

function readGuest() {
  try {
    const raw = localStorage.getItem(GUEST_KEY);
    if (!raw) return emptyGuest();
    const data = JSON.parse(raw);
    const records = {};
    for (const [date, minutes] of Object.entries(data?.records ?? {})) {
      if (DATE_RE.test(date) && isValidMinutes(minutes)) records[date] = minutes;
    }
    return { motto: typeof data?.motto === 'string' ? data.motto : null, records };
  } catch {
    return emptyGuest();
  }
}

function writeGuest(data) {
  try {
    localStorage.setItem(GUEST_KEY, JSON.stringify(data));
  } catch (cause) {
    const err = new Error('브라우저 저장소를 사용할 수 없어요.');
    err.code = 'local/storage-unavailable';
    err.cause = cause;
    throw err;
  }
}

export class GuestStore {
  kind = 'guest';

  async load() {
    const data = readGuest();
    return { motto: data.motto, records: new Map(Object.entries(data.records)) };
  }

  async saveRecord(date, minutes) {
    const data = readGuest();
    data.records[date] = minutes;
    writeGuest(data);
  }

  async deleteRecord(date) {
    const data = readGuest();
    delete data.records[date];
    writeGuest(data);
  }

  async saveMotto(motto) {
    const data = readGuest();
    data.motto = motto;
    writeGuest(data);
  }

  /** 저장된 내용을 동기적으로 확인 (계정으로 옮길 때 사용) */
  peek() {
    return readGuest();
  }

  clear() {
    try {
      localStorage.removeItem(GUEST_KEY);
    } catch {
      /* 무시 */
    }
  }
}
