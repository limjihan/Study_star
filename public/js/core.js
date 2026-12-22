// 저장되는 데이터의 모양과, 그 데이터를 바꾸는 규칙.
// 화면·인터넷과 상관없는 순수한 계산만 모아 두었어요. (검사: node --test)
//
//   motto       좌우명 (없으면 null)
//   categories  공부 카테고리 이름 목록 ['수학', '영어']
//   settings    쉬는 타이머 { breakOn, breakMin } (한 번도 안 바꿨으면 null)
//   timer       지금 재고 있는 타이머 { id, cat, at: 시작 시각(ms) } 또는 null
//   done        이미 더한 타이머 번호들 — 같은 시간을 두 번 더하지 않기 위한 표시
//   days        날짜별 기록 { '2026-12-22': { s: 전체 초, p: { 수학: 초 } } }

import { MAX_MINUTES, RANKS, rankFor } from './ranks.js?v=3';

export const DEFAULT_MOTTO = '배움은 자신을 위한 것이지만, 위대한 실천은 세상을 위한 것이다.';
export const MOTTO_MAX = 120;
export const CATEGORY_MAX = 30; // 카테고리 개수
export const CATEGORY_NAME_MAX = 20; // 카테고리 이름 길이
export const BREAK_MINUTES_MAX = 600;
export const DEFAULT_SETTINGS = Object.freeze({ breakOn: true, breakMin: 60 });
export const MIN_SECONDS = 60; // 하루 기록은 1분부터
export const DAY_SECONDS = MAX_MINUTES * 60;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const DONE_KEEP = 40;

/* ───────────────────────── 날짜 ───────────────────────── */

export function dayKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseKey(key) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

/** 시작~끝 시각(ms)을 날짜별 초로 나눕니다. 자정을 넘긴 시간은 다음 날 몫이 돼요. */
export function splitByDay(start, end) {
  const out = [];
  let from = start;
  let counted = 0;
  while (from < end) {
    const day = new Date(from);
    const midnight = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1).getTime();
    const to = Math.min(end, midnight);
    const upTo = Math.floor((to - start) / 1000); // 날짜별로 반올림해도 합계가 어긋나지 않게 누적으로 계산
    if (upTo > counted) out.push({ date: dayKey(day), s: upTo - counted });
    counted = upTo;
    from = to;
  }
  return out;
}

/* ───────────────────────── 데이터 정리 ───────────────────────── */

export function emptyState() {
  return { motto: null, categories: [], settings: null, timer: null, done: [], days: {} };
}

/** 이름표처럼 쓰는 객체에서 안전하게 꺼내기 ('constructor' 같은 이름도 문제없게) */
const own = (map, key) => (map && Object.hasOwn(map, key) ? map[key] : undefined);
const isInt = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;

export function newId() {
  const bytes = crypto.getRandomValues(new Uint8Array(9));
  return Array.from(bytes, (b) => (b % 36).toString(36)).join('');
}

export function cleanCategoryName(text) {
  // 앞뒤의 밑줄(_)은 Firestore가 예약한 이름과 겹칠 수 있어 뺍니다.
  const name = String(text ?? '').normalize('NFC').replace(/\s+/g, ' ').replace(/^[\s_]+|[\s_]+$/g, '');
  return [...name].slice(0, CATEGORY_NAME_MAX).join('').replace(/[\s_]+$/, '');
}

function normalizeCategories(raw) {
  if (!Array.isArray(raw)) return [];
  const names = raw.map((name) => (typeof name === 'string' ? cleanCategoryName(name) : '')).filter(Boolean);
  return [...new Set(names)].slice(0, CATEGORY_MAX);
}

function normalizeSettings(raw) {
  if (!raw || typeof raw !== 'object') return null;
  return {
    breakOn: typeof raw.breakOn === 'boolean' ? raw.breakOn : DEFAULT_SETTINGS.breakOn,
    breakMin: isInt(raw.breakMin, 1, BREAK_MINUTES_MAX) ? raw.breakMin : DEFAULT_SETTINGS.breakMin,
  };
}

function normalizeTimer(raw) {
  if (!raw || typeof raw.id !== 'string' || !raw.id || !(raw.at > 0) || !Number.isFinite(raw.at)) return null;
  return { id: raw.id, cat: typeof raw.cat === 'string' && raw.cat ? raw.cat : null, at: Math.floor(raw.at) };
}

function normalizeParts(raw, total) {
  const parts = {};
  let left = total;
  for (const [name, seconds] of Object.entries(raw && typeof raw === 'object' ? raw : {})) {
    if (!name || !isInt(seconds, 1, DAY_SECONDS)) continue;
    const s = Math.min(seconds, left);
    if (s > 0) parts[name] = s;
    left -= s;
  }
  return parts;
}

function normalizeDay(raw) {
  const s = Math.floor(Number(raw?.s));
  if (!isInt(s, MIN_SECONDS, DAY_SECONDS)) return null;
  return { s, p: normalizeParts(raw.p, s) };
}

export function normalizeState(raw) {
  const state = { ...emptyState(), ...normalizeUser(raw) };
  for (const [date, value] of Object.entries(raw?.days ?? {})) {
    const day = normalizeDay(value);
    if (day && DATE_RE.test(date)) state.days[date] = day;
  }
  return state;
}

/** 날짜별 기록을 뺀 나머지 (Firestore의 users/{uid} 문서와 같은 모양) */
export function normalizeUser(raw) {
  return {
    motto: typeof raw?.motto === 'string' && raw.motto.trim() ? raw.motto.slice(0, 200) : null,
    categories: normalizeCategories(raw?.categories),
    settings: normalizeSettings(raw?.settings),
    timer: normalizeTimer(raw?.timer),
    done: Array.isArray(raw?.done) ? raw.done.filter((id) => typeof id === 'string').slice(-DONE_KEEP) : [],
  };
}

/* ───────────────────────── 데이터 바꾸기 ─────────────────────────
   화면에서 하는 모든 일은 작은 '작업(op)' 하나로 표현됩니다.
   같은 작업을 내 기기와 서버에 똑같이 적용하기 때문에, 인터넷이 끊겨도
   작업만 모아 두었다가 나중에 서버에 이어서 적용할 수 있어요. */

/** touched(Set)를 넘기면 어느 날짜를 건드렸는지 적어 줍니다. */
export function applyOp(state, op, touched) {
  switch (op.t) {
    case 'motto':
      return { ...state, motto: op.v };

    case 'settings':
      return { ...state, settings: { ...breakSettings(state), ...op.v } };

    case 'catAdd':
      if (state.categories.includes(op.name) || state.categories.length >= CATEGORY_MAX) return state;
      return { ...state, categories: [...state.categories, op.name] };

    // 지운 카테고리의 시간은 하루 전체 시간(s)에 그대로 남고, 카테고리로만 안 보이게 돼요.
    case 'catDel':
      return {
        ...state,
        categories: state.categories.filter((name) => name !== op.name),
        timer: state.timer?.cat === op.name ? { ...state.timer, cat: null } : state.timer,
      };

    case 'start': {
      const timer = { id: op.id, cat: op.cat ?? null, at: op.at };
      const running = state.timer;
      if (state.done.includes(op.id) || running?.id === op.id) return state;
      if (!running) return { ...state, timer };
      // 다른 기기에서도 재고 있었다면, 먼저 시작한 쪽을 나중에 시작한 시각에서 끝내고 이어 갑니다.
      const [first, second] = running.at <= timer.at ? [running, timer] : [timer, running];
      return finish({ ...state, timer: second }, first, splitByDay(first.at, second.at), touched);
    }

    case 'stop':
      if (state.done.includes(op.id)) return state; // 다른 기기에서 이미 멈춘 타이머
      return finish({ ...state, timer: state.timer?.id === op.id ? null : state.timer }, op, op.adds, touched);

    // 직접 입력: op.p 에 있는 항목만 새 값으로 바꿉니다. ('' 는 카테고리 없는 시간)
    case 'set': {
      const old = state.days[op.date] ?? { s: 0, p: {} };
      const parts = {};
      let total = own(op.p, '') ?? restSeconds(old, state.categories);
      for (const name of state.categories) {
        const s = own(op.p, name) ?? own(old.p, name) ?? 0;
        if (s > 0) parts[name] = s;
        total += s;
      }
      return putDay(state, op.date, { s: Math.min(total, DAY_SECONDS), p: parts }, touched);
    }

    case 'del':
      return putDay(state, op.date, null, touched);

    // 로그인 전 기록을 계정에 더하기
    case 'merge': {
      if (state.done.includes(op.id)) return state;
      let next = { ...state, done: [...state.done, op.id].slice(-DONE_KEEP) };
      for (const [date, day] of Object.entries(op.days)) {
        for (const [name, s] of Object.entries(day.p)) next = addTime(next, date, s, name, touched);
        next = addTime(next, date, day.s - sum(Object.values(day.p)), null, touched);
      }
      return next;
    }

    default:
      return state;
  }
}

export function applyOps(state, ops, touched) {
  return ops.reduce((current, op) => applyOp(current, op, touched), state);
}

function finish(state, timer, adds, touched) {
  let next = { ...state, done: [...state.done, timer.id].slice(-DONE_KEEP) };
  for (const { date, s } of adds) next = addTime(next, date, s, timer.cat, touched);
  return next;
}

function addTime(state, date, seconds, category, touched) {
  if (!(seconds > 0)) return state;
  const old = state.days[date] ?? { s: 0, p: {} };
  const s = Math.min(seconds, DAY_SECONDS - old.s);
  const parts = { ...old.p };
  if (category && s > 0 && state.categories.includes(category)) parts[category] = (own(parts, category) ?? 0) + s;
  return putDay(state, date, { s: old.s + s, p: parts }, touched);
}

function putDay(state, date, day, touched) {
  touched?.add(date);
  const days = { ...state.days };
  if (day && day.s >= MIN_SECONDS) days[date] = day;
  else delete days[date];
  return { ...state, days };
}

/* ───────────────────────── 읽기 도우미 ───────────────────────── */

const sum = (values) => values.reduce((total, value) => total + value, 0);

export const minutesOf = (day) => Math.floor((day?.s ?? 0) / 60);

export function breakSettings(state) {
  return state.settings ?? { ...DEFAULT_SETTINGS };
}

export function partSeconds(day, name) {
  return own(day?.p, name) ?? 0;
}

/** 지금 있는 카테고리에 속하지 않는 시간 (카테고리 없이 잰 시간 + 지운 카테고리의 시간) */
export function restSeconds(day, categories) {
  return Math.max(0, (day?.s ?? 0) - sum(categories.map((name) => partSeconds(day, name))));
}

/** 하루 기록이 before → after 로 바뀌었을 때 계급이 올랐는지. 오르지 않았으면 null */
export function rankUp(before, after) {
  if (!after) return null;
  const from = rankFor(minutesOf(before));
  const to = rankFor(minutesOf(after));
  return RANKS.indexOf(to) > RANKS.indexOf(from) ? { from, to, minutes: minutesOf(after) } : null;
}

/* 오른쪽에 떠 있는 ‘계급 오르기 보기’ 창
   언제나 하나이고, 오늘 기록의 가장 높은 계급을 보여 줍니다.
   note: 이 기기에 적어 두는 마지막 계급 상승 { date: 기록의 날짜, on: 오른 날, from, to, seen: 봤는지, closed: 창을 닫았는지 } */

const rankOrder = (id) => RANKS.findIndex((rank) => rank.id === id);

/** 창에 보여 줄 계급 상승. 오늘 오른 계급이 없으면 null */
export function latestRankUp(days, today, note) {
  // 자정을 넘겨 공부하다 멈추면 어제 기록의 계급이 오르기도 해요. 그날은 그 계급을 보여 줍니다.
  for (const date of [today, note?.on === today ? note.date : null]) {
    const up = date && rankUp(null, days[date]);
    if (!up) continue;
    const top = RANKS.indexOf(up.to);
    const known = note?.date === date ? note : null;
    const start = rankOrder(known?.from);
    const reached = rankOrder(known?.to) >= top;
    return {
      date,
      from: RANKS[start >= 0 && start < top ? start : top - 1],
      to: up.to,
      minutes: up.minutes,
      seen: reached && known.seen === true,
      closed: reached && known.closed === true,
    };
  }
  return null;
}

/** 계급이 올랐을 때 새로 적을 note. 아직 못 본 계급 상승이 있으면 그 처음 계급부터 한 번에 이어서 보여 줍니다. */
export function noteRankUp(note, { date, from, to }, today) {
  const waiting = note?.date === date && note.seen !== true ? rankOrder(note.from) : -1;
  const start = waiting >= 0 && waiting < rankOrder(from.id) ? RANKS[waiting] : from;
  return { date, on: today, from: start.id, to: to.id, seen: false, closed: false };
}

/* ───────────────────────── Firestore 문서로 바꾸기 ───────────────────────── */

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** 작업들이 건드리는 날짜 (서버에서 어떤 기록을 먼저 읽어야 하는지 알기 위해) */
export function datesTouched(user, ops) {
  const touched = new Set();
  applyOps({ ...user, days: {} }, ops, touched);
  return [...touched];
}

/** users/{uid} 문서에서 바뀐 항목만. 바뀐 것이 없으면 null */
export function userPatch(before, after) {
  const patch = {};
  for (const key of ['motto', 'categories', 'settings', 'timer', 'done']) {
    if (!same(before[key], after[key])) patch[key] = after[key];
  }
  return Object.keys(patch).length ? patch : null;
}

/** users/{uid}/records/{날짜} 문서. 분 단위로 떨어지고 카테고리가 없으면 예전과 똑같은 모양이에요. */
export function encodeDay(date, day) {
  const doc = { date, minutes: minutesOf(day) };
  if (day.s % 60) doc.seconds = day.s;
  if (Object.keys(day.p).length) doc.parts = { ...day.p };
  return doc;
}

export function decodeDay(doc) {
  if (!isInt(doc?.minutes, 1, MAX_MINUTES)) return null;
  const exact = isInt(doc.seconds, MIN_SECONDS, DAY_SECONDS) && Math.floor(doc.seconds / 60) === doc.minutes;
  const s = exact ? doc.seconds : doc.minutes * 60;
  return { s, p: normalizeParts(doc.parts, s) };
}
