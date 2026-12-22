import { RANKS, MAX_MINUTES, colorClass, rankFor, nextRankInfo, formatDuration, rangeText } from './ranks.js?v=3';
import {
  BREAK_MINUTES_MAX,
  CATEGORY_MAX,
  DAY_SECONDS,
  DEFAULT_MOTTO,
  MOTTO_MAX,
  applyOp,
  breakSettings,
  cleanCategoryName,
  dayKey,
  emptyState,
  latestRankUp,
  minutesOf,
  newId,
  noteRankUp,
  parseKey,
  partSeconds,
  rankUp,
  restSeconds,
  splitByDay,
} from './core.js?v=3';
import { Store, isStorageBlocked, loadDevice, loadLastUser, saveDevice, saveLastUser, watchDevice } from './store.js?v=3';
import { firebaseConfig, APPLE_LOGIN_ENABLED } from './firebase-config.js?v=3';
import * as sound from './sound.js?v=3';
import * as notify from './notify.js?v=3';
import { StudyClock } from './timer.js?v=3';
import { playRankUp } from './rankup.js?v=3';
import {
  $,
  IS_INSTALLED,
  IS_IOS,
  IS_PHONE,
  WEEK,
  formatClock,
  formatLongDate,
  formatShortClock,
  formatShortDate,
  formatTimeOfDay,
  h,
  prefersReducedMotion,
  svgIcon,
  wait,
} from './util.js?v=3';

/* ───────────────────────── 기본 설정 ───────────────────────── */

const els = {
  auth: $('#auth'),
  board: $('#board'),
  grid: $('#insigniaGrid'),
  gridNote: $('#gridNote'),
  motto: $('#motto'),
  mottoText: $('#mottoText'),
  editMotto: $('#editMotto'),
  todayActions: $('#todayActions'),
  todayInfo: $('#todayInfo'),
  studyBtn: $('#studyBtn'),
  todayBtn: $('#todayBtn'),
  todaySummary: $('#todaySummary'),
  breakBtn: $('#breakBtn'),
  breakText: $('#breakText'),
  syncNote: $('#syncNote'),
  statDays: $('#statDays'),
  statTotal: $('#statTotal'),
  statAvg: $('#statAvg'),
  statStreak: $('#statStreak'),
  statBest: $('#statBest'),
  rankList: $('#rankList'),
  history: $('#historyList'),
  historyEmpty: $('#historyEmpty'),
  historyMore: $('#historyMore'),
  notices: $('#notices'),
  promo: {
    box: $('#promo'),
    play: $('#promoPlay'),
    img: $('#promoImg'),
    rank: $('#promoRank'),
    close: $('#promoClose'),
  },
  tooltip: $('#tooltip'),
  toast: $('#toast'),
  timer: {
    box: $('#timer'),
    cat: $('#timerCat'),
    catTime: $('#timerCatTime'),
    digits: $('#timerDigits'),
    rest: $('#timerBreak'),
    restLabel: $('#timerBreakLabel'),
    restLeft: $('#timerBreakLeft'),
    progress: $('#timerProgress'),
    hint: $('#timerHint'),
    stop: $('#stopBtn'),
  },
  pick: {
    dialog: $('#pickDialog'),
    sub: $('#pickSub'),
    list: $('#pickList'),
    form: $('#pickAdd'),
    input: $('#pickInput'),
    error: $('#pickError'),
    plain: $('#pickPlain'),
    cancel: $('#pickCancel'),
  },
  day: {
    dialog: $('#dayDialog'),
    img: $('#dayImg'),
    rank: $('#dayRank'),
    date: $('#dayDate'),
    total: $('#dayTotal'),
    parts: $('#dayParts'),
    note: $('#dayNote'),
    edit: $('#dayEdit'),
    close: $('#dayClose'),
  },
  br: {
    dialog: $('#breakDialog'),
    on: $('#brOn'),
    group: $('#brGroup'),
    hours: $('#brHours'),
    minutes: $('#brMinutes'),
    error: $('#brError'),
    volume: $('#brVolume'),
    test: $('#brTest'),
    backgroundRow: $('#brBackgroundRow'),
    background: $('#brBackground'),
    notify: $('#brNotify'),
    notifyNote: $('#brNotifyNote'),
    awakeRow: $('#brAwakeRow'),
    awake: $('#brAwake'),
    install: $('#installBtn'),
    close: $('#brClose'),
  },
  long: {
    dialog: $('#longDialog'),
    form: $('#longForm'),
    sub: $('#longSub'),
    hours: $('#longHours'),
    minutes: $('#longMinutes'),
    error: $('#longError'),
    cancel: $('#longCancel'),
  },
  rules: {
    dialog: $('#rulesDialog'),
    copy: $('#rulesCopy'),
    open: $('#rulesOpen'),
    close: $('#rulesClose'),
  },
  rd: {
    dialog: $('#recordDialog'),
    form: $('#recordForm'),
    title: $('#rdTitle'),
    date: $('#rdDate'),
    cats: $('#rdCats'),
    img: $('#rdImg'),
    rank: $('#rdRank'),
    range: $('#rdRange'),
    total: $('#rdTotal'),
    next: $('#rdNext'),
    hours: $('#rdHours'),
    minutes: $('#rdMinutes'),
    slider: $('#rdSlider'),
    error: $('#rdError'),
    submit: $('#rdSubmit'),
    cancel: $('#rdCancel'),
  },
  md: {
    dialog: $('#mottoDialog'),
    form: $('#mottoForm'),
    input: $('#mottoInput'),
    count: $('#mottoCount'),
    reset: $('#mottoReset'),
    error: $('#mottoError'),
    submit: $('#mottoSubmit'),
    cancel: $('#mottoCancel'),
  },
  inapp: {
    dialog: $('#inappDialog'),
    open: $('#inappOpen'),
    copy: $('#inappCopy'),
    close: $('#inappClose'),
  },
};

const ICONS = {
  google:
    '<svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>',
  apple:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M16.4 12.6c0-2.3 1.9-3.4 2-3.5-1.1-1.6-2.8-1.8-3.4-1.8-1.4-.1-2.8.9-3.5.9-.7 0-1.8-.8-3-.8-1.5 0-3 .9-3.8 2.3-1.6 2.8-.4 7 1.2 9.3.8 1.1 1.7 2.4 2.9 2.3 1.2 0 1.6-.7 3-.7s1.8.7 3 .7c1.3 0 2.1-1.1 2.8-2.3.9-1.3 1.3-2.6 1.3-2.6s-2.5-1-2.5-3.8zM14.1 5.8c.6-.8 1.1-1.8 1-2.8-.9 0-2 .6-2.6 1.4-.6.7-1.1 1.7-1 2.7 1 .1 2-.5 2.6-1.3z"/></svg>',
  trash:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.2v13.6a.8.8 0 0 0 1.2.7l11-6.8a.8.8 0 0 0 0-1.4l-11-6.8a.8.8 0 0 0-1.2.7z" fill="currentColor"/></svg>',
  note: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.5 18.2V6.4l9-2v11.3" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><ellipse cx="7" cy="18.2" rx="2.7" ry="2.1" fill="currentColor"/><ellipse cx="16" cy="15.7" rx="2.7" ry="2.1" fill="currentColor"/></svg>',
  close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
};

/** 사이트의 버전. index.html의 data-app, 파일 주소 끝의 ?v= 와 같은 숫자여야 해요. */
const VERSION = '3';
const TITLE = document.title;
const HISTORY_PAGE = 10;
const SLIDER_MAX = 480;
/** 계급이 하나도 없을 때 판 가운데에 연하게 보이는 문구 */
const EMPTY_BOARD_TEXT = '목표에 다가가는 명예의 벽';
/** 이보다 오래(초) 켜 둔 타이머는 멈출 때 공부 시간을 한 번 확인합니다. */
const LONG_SESSION = 6 * 3600;
/** 쉬는 시간이 이만큼(초) 지나 버렸으면 소리 없이 안내 카드만 보여 줍니다. */
const LATE_BREAK = 120;
/** 이만큼(ms) 아무 조작이 없으면 자리를 비운 것으로 보고 소리를 내지 않습니다. (밤새 켜 둔 경우) */
const AWAY = 6 * 3600_000;

const params = new URLSearchParams(location.search);
const IS_LOCAL = ['localhost', '127.0.0.1'].includes(location.hostname);
// 로컬에서 Firebase 에뮬레이터로 테스트할 때: http://localhost:5000/?emulator
const USE_EMULATOR = IS_LOCAL && params.has('emulator');
const EMULATOR_CONFIG = {
  apiKey: 'demo-api-key',
  authDomain: 'demo-studystar.firebaseapp.com',
  projectId: 'demo-studystar',
  appId: 'demo-app',
};

const EMPTY = emptyState();

const state = {
  authPhase: 'loading', // loading | ready | unavailable
  fbLoadFailed: false,
  user: null, // { uid, name, email, photo }
  store: null, // 지금 쓰는 저장소 (계정 또는 이 브라우저)
  fb: null,
  fbm: null,
  projectId: '',
  today: dayKey(),
  historyExpanded: false,
  leaving: false, // 로그아웃하는 중 (다 저장됐으면 이 기기의 사본을 지움)
  record: null, // 직접 입력 창 { date, selected, minutes: { 이름: 분 }, changed: Set }
  openDay: null, // 상세 창에 열린 날짜
  held: null, // 계급 상승 장면이 끝날 때까지 계급판에 예전 계급으로 둘 날짜 { date, day }
  newCategory: '', // 방금 추가한 카테고리
};

/** 기기마다 다르게 두는 설정. rankUp: 마지막 계급 상승 (core.js의 noteRankUp) */
const DEVICE = { volume: 80, background: true, notify: true, awake: false, lastCategory: '', asked: 0, sawIosTip: false, declined: '', rankUp: {} };
const device = loadDevice(DEVICE);

const clock = new StudyClock({ onTick: tick, onBreak });

const drawn = new Map();
let tooltipTarget = null;
let toastTimer = 0;
let hiddenTimer = 0;
let soundFor = ''; // 소리를 켜 둔 타이머 번호
let lastTouch = Date.now();
let installPrompt = null;
let rulesText = '';

const data = () => state.store?.state ?? EMPTY;

/** loading | ready | error */
function phase() {
  if (!state.store) return 'loading';
  if (state.store.loaded) return 'ready';
  return ['denied', 'offline', 'error'].includes(state.store.sync) ? 'error' : 'loading';
}

/* ───────────────────────── 시작 ───────────────────────── */

async function init() {
  // 새 버전으로 바뀐 직후, 브라우저에 남아 있던 예전 화면이 열렸다면 한 번 새로 받습니다.
  if (document.documentElement.dataset.app !== VERSION) {
    if (sessionStorage.getItem('studystar.reloaded') !== VERSION) {
      sessionStorage.setItem('studystar.reloaded', VERSION);
      location.reload();
    }
    return;
  }

  sound.setVolume(device.volume);
  buildRankList();
  bindEvents();

  // 로그인 확인을 기다리지 않고, 이 기기에 저장해 둔 내용부터 바로 보여 줍니다.
  const last = loadLastUser();
  const store = last ? Store.user(last.uid) : Store.guest();
  if (store.loaded && (last || store.state.timer || Object.keys(store.state.days).length)) {
    state.user = last;
    useStore(store);
  } else {
    store.close();
    setTimeout(() => state.store || enterGuest(), 3000); // 로그인 확인이 너무 오래 걸릴 때
  }
  renderAll();
  notify.setup(onNotificationAction, [...sound.soundFiles, new URL('assets/fonts/cinzel-capitals.woff2', document.baseURI).href]);
  if (params.get('do') === 'stop') stopWhenReady();
  await connectLogin();
}

async function connectLogin() {
  const config = await resolveFirebaseConfig();
  if (!config) {
    state.authPhase = 'unavailable';
    enterGuest();
    return;
  }
  state.projectId = config.projectId;

  try {
    const fbm = await import('./firebase.js?v=3');
    const fb = await fbm.loadFirebase({ config, emulator: USE_EMULATOR });
    state.fbm = fbm;
    state.fb = fb;
    state.fbLoadFailed = false;
    fbm.consumeRedirectResult(fb).catch(handleAuthError);
    fbm.watchAuth(fb, (user) => {
      state.authPhase = 'ready';
      if (user) enterUser(user);
      else enterGuest();
    });
  } catch (err) {
    console.error('Firebase를 불러오지 못했어요.', err);
    state.authPhase = 'unavailable';
    state.fbLoadFailed = true;
    if (state.store) renderAll(); // 저장해 둔 계정 내용으로 계속 쓸 수 있어요
    else enterGuest();
    window.addEventListener('online', connectLogin, { once: true });
    toast('로그인 기능을 불러오지 못했어요. 인터넷 연결을 확인하고 새로고침 해 주세요.', 'error');
  }
}

/** firebase-config.js → (없으면) Firebase Hosting이 제공하는 설정 순서로 찾습니다. */
async function resolveFirebaseConfig() {
  if (USE_EMULATOR) return EMULATOR_CONFIG;
  if (firebaseConfig?.apiKey && firebaseConfig?.projectId) return firebaseConfig;
  try {
    const res = await fetch('/__/firebase/init.json', { cache: 'no-store' });
    const type = res.headers.get('content-type') || '';
    if (res.ok && type.includes('json')) {
      const cfg = await res.json();
      if (cfg?.apiKey && cfg?.projectId) return cfg;
    }
  } catch {
    /* Firebase Hosting이 아닌 곳에서는 없을 수 있어요. */
  }
  return null;
}

function useStore(store) {
  state.store?.close({ forget: state.leaving });
  state.leaving = false;
  state.store = store;
  store.subscribe(onStoreChange);
  onStoreChange();
}

/** 저장된 내용이 바뀔 때마다 (내가 바꿨든, 다른 탭·다른 기기에서 바꿨든) */
function onStoreChange() {
  followTimer();
  renderAll();
}

function enterGuest() {
  state.user = null;
  saveLastUser(null);
  if (state.store?.isGuest) renderAll();
  else useStore(Store.guest());
}

function enterUser(user) {
  const known = state.user?.uid === user.uid && state.store && !state.store.isGuest;
  state.user = { uid: user.uid, name: user.displayName || '', email: user.email || '', photo: user.photoURL || '' };
  saveLastUser({ uid: user.uid, name: state.user.name, photo: state.user.photo });
  if (!known) useStore(Store.user(user.uid));
  else renderAll();
  const { store } = state;
  store.connect(state.fbm.connectCloud(state.fb, user.uid));
  whenLoaded(store, () => offerGuestData(store));
}

function whenLoaded(store, run) {
  const ready = () => store.loaded && store.sync !== 'connecting';
  if (ready()) {
    run();
    return;
  }
  const stop = store.subscribe(() => {
    if (!ready()) return;
    stop();
    setTimeout(run);
  });
}

/** 로그인 전에 이 브라우저에 남긴 기록을 계정으로 옮깁니다. */
function offerGuestData(store) {
  if (state.store !== store) return;
  const guest = Store.guest();
  const local = guest.state;
  const dates = Object.keys(local.days);
  const moveMotto = Boolean(local.motto) && local.motto !== DEFAULT_MOTTO && !store.state.motto;
  const what = [
    dates.length && `공부 기록 ${dates.length}일`,
    local.timer && '재고 있는 타이머',
    moveMotto && '좌우명',
  ].filter(Boolean);
  const summary = what.join(', ');
  if (summary) {
    // 한 번 거절하면, 로그인 전 기록이 달라질 때까지 다시 묻지 않습니다.
    const declined = device.declined === summary || !confirm(`로그인하기 전에 이 브라우저에 저장한 내용이 있어요.\n(${summary})\n\n내 계정으로 옮길까요?`);
    updateDevice({ declined: declined ? summary : '' });
    if (declined) {
      guest.close();
      return;
    }
  }

  const ops = local.categories.map((name) => ({ t: 'catAdd', name }));
  if (local.settings && !store.state.settings) ops.push({ t: 'settings', v: local.settings });
  if (moveMotto) ops.push({ t: 'motto', v: local.motto });
  for (let i = 0; i < dates.length; i += 150) {
    ops.push({ t: 'merge', id: newId(), days: Object.fromEntries(dates.slice(i, i + 150).map((date) => [date, local.days[date]])) });
  }
  if (local.timer) ops.push({ t: 'start', ...local.timer });
  if (ops.length) store.dispatch(...ops);
  guest.close({ forget: true });
  if (what.length) toast('로그인 전 기록을 계정으로 옮겼어요.');
}

/* ───────────────────────── 화면 그리기 ───────────────────────── */

/** 내용이 그대로면 다시 그리지 않습니다. (움직임이나 말풍선이 끊기지 않게) */
function draw(name, content, render) {
  const key = JSON.stringify(content);
  if (drawn.get(name) === key) return;
  drawn.set(name, key);
  render();
}

function renderAll() {
  draw('auth', [state.authPhase, state.fbLoadFailed, state.user], renderAuth);
  renderMotto();
  renderGrid();
  renderToday();
  renderStats();
  renderRanks();
  renderHistory();
  renderPromo();
  renderTimer();
  if (els.pick.dialog.open) renderPick();
  if (els.day.dialog.open) renderDay();
}

function renderAuth() {
  const nodes = [];
  if (state.user) {
    const { name, email, photo } = state.user;
    const label = name || email || '나';
    const avatar = photo
      ? h('img', { class: 'avatar', src: photo, alt: '', referrerpolicy: 'no-referrer' })
      : h('span', { class: 'avatar', 'aria-hidden': 'true' }, label.slice(0, 1));
    nodes.push(
      h(
        'div',
        { class: 'user-box' },
        avatar,
        h('span', { class: 'user-name', title: email }, label),
        state.fb ? h('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: logout }, '로그아웃') : null,
      ),
    );
  } else if (state.authPhase === 'loading') {
    nodes.push(h('span', { class: 'auth-skeleton', role: 'status', 'aria-label': '로그인 상태 확인 중' }));
  } else if (state.authPhase === 'unavailable') {
    nodes.push(
      h(
        'span',
        {
          class: 'auth-chip',
          title: state.fbLoadFailed
            ? '로그인 기능을 불러오지 못했어요.'
            : '관리자: public/js/firebase-config.js 에 Firebase 설정을 넣어 주세요. (README 참고)',
        },
        state.fbLoadFailed ? '로그인 불러오기 실패' : '로그인 준비 중',
      ),
    );
  } else {
    nodes.push(
      h('button', { type: 'button', class: 'btn btn-google', onclick: () => login('google') }, svgIcon(ICONS.google), h('span', {}, 'Google로 로그인')),
    );
    if (APPLE_LOGIN_ENABLED) {
      nodes.push(
        h('button', { type: 'button', class: 'btn btn-apple', onclick: () => login('apple') }, svgIcon(ICONS.apple), h('span', {}, 'Apple로 로그인')),
      );
    }
  }
  els.auth.replaceChildren(...nodes);
}

function renderMotto() {
  els.mottoText.textContent = data().motto ?? DEFAULT_MOTTO;
  els.editMotto.disabled = phase() !== 'ready';
}

/** 계급 상승 장면이 끝날 때까지는 예전 계급으로 보여 줍니다. */
function shownDays() {
  const { held } = state;
  return held ? { ...data().days, [held.date]: held.day } : data().days;
}

/** highlight: 새겨지는 움직임을 보여 줄 날짜 */
function renderGrid(highlight) {
  const now = phase();
  const { today } = state;
  const entries = now === 'ready' ? sortDays(shownDays()).map(([date, day]) => [date, minutesOf(day)]) : [];
  if (highlight) drawn.delete('grid');

  draw('grid', [now, today, entries], () => {
    hideTooltip();
    els.board.classList.toggle('is-loading', now === 'loading');
    els.grid.replaceChildren(...entries.map(([date, minutes]) => insigniaNode(date, minutes, date === highlight)));
    if (now === 'loading') setGridNote('계급을 불러오는 중…');
    else if (now === 'error') setGridNote('기록을 불러오지 못했어요.');
    else setGridNote(entries.length ? '' : EMPTY_BOARD_TEXT, true);
  });

  if (highlight) {
    const node = els.grid.querySelector(`[data-date="${highlight}"]`);
    node?.scrollIntoView({ behavior: prefersReducedMotion.matches ? 'auto' : 'smooth', block: 'nearest' });
  }
}

function setGridNote(text, placeholder = false) {
  els.gridNote.textContent = text;
  els.gridNote.hidden = !text;
  els.gridNote.classList.toggle('is-placeholder', placeholder);
  // 판이 비어 있으면 안내 문구를 판 가운데로
  els.board.classList.toggle('is-empty', !els.grid.childElementCount);
}

function insigniaNode(date, minutes, isNew) {
  const rank = rankFor(minutes);
  const classes = ['insignia', `rank-${rank.id}`];
  if (rank.wide) classes.push('is-wide');
  if (date === state.today) classes.push('is-today');
  if (isNew) classes.push('is-new');
  return h(
    'li',
    { class: classes.join(' '), dataset: { date, tip: `${formatShortDate(date)} · ${formatDuration(minutes)} · ${rank.name}` } },
    h(
      'button',
      {
        type: 'button',
        class: 'insignia-btn',
        'aria-label': `${formatLongDate(date)}, ${formatDuration(minutes)}, ${rank.name}. 눌러서 자세히 보기`,
        onclick: () => openDayDialog(date),
      },
      h('img', { src: rank.img, alt: '', decoding: 'async', draggable: 'false' }),
    ),
  );
}

function renderToday() {
  const ready = phase() === 'ready';
  const minutes = minutesOf(data().days[state.today]);
  const { breakOn, breakMin } = breakSettings(data());
  els.studyBtn.disabled = !ready;
  els.todayBtn.disabled = !ready;
  els.breakBtn.disabled = !ready;
  els.breakText.textContent = `쉬는 타이머 · ${breakOn ? `${formatDuration(breakMin)}마다` : '꺼짐'}`;
  els.todaySummary.hidden = !ready || !minutes;

  draw('today', [ready, minutes], () => {
    if (!minutes) return;
    const rank = rankFor(minutes);
    els.todaySummary.replaceChildren(chipNode(rank, 'chip-round'), h('span', {}, '오늘 ', h('b', {}, formatDuration(minutes)), ` · ${rank.name}`));
  });
  const { store, user, authPhase, fbLoadFailed } = state;
  const offline = fbLoadFailed || (store?.sync === 'connecting' && !navigator.onLine);
  const sync = offline && !store?.isGuest ? 'offline' : store?.sync;
  draw('sync', [ready, authPhase, user?.name, sync, store?.error?.code, isStorageBlocked()], () => renderSyncNote(sync));
}

function renderSyncNote(sync) {
  const { store, user } = state;
  const link = (label, onclick) => h('button', { type: 'button', class: 'link-btn', onclick }, label);
  let note = [];
  if (!store) {
    /* 불러오는 중에는 비워 둡니다 */
  } else if (!store.isGuest) {
    const kept = store.loaded ? '지금까지의 기록은 이 기기에 보관하고 있어요. ' : '';
    if (sync === 'denied') note = [`계정에 저장할 권한이 아직 없어요. ${kept}`, link('해결 방법', openRulesDialog)];
    else if (sync === 'offline') note = [`인터넷에 다시 연결되면 계정에 저장돼요. ${kept}`];
    else if (sync === 'error') note = [`${storeErrorMessage(store.error)} ${kept}`];
    else note = [user?.name ? `${user.name}님의 모든 기록은 계정에 자동으로 저장돼요.` : '모든 기록은 계정에 자동으로 저장돼요.'];
  } else if (isStorageBlocked()) {
    note = ['이 브라우저가 저장을 막아 두어서, 창을 닫으면 기록이 사라질 수 있어요.'];
  } else if (state.authPhase === 'ready') {
    note = ['지금은 이 브라우저에만 저장돼요. ', link('Google로 로그인', () => login('google')), '하면 어느 기기에서든 내 계급을 볼 수 있어요.'];
  } else if (state.authPhase === 'unavailable') {
    note = ['지금은 이 브라우저에만 저장돼요.'];
  }
  els.syncNote.replaceChildren(...note);
}

function renderStats() {
  const values = Object.values(data().days).map(minutesOf);
  const total = Object.values(data().days).reduce((sum, day) => sum + day.s, 0);
  const days = values.length;
  els.statDays.textContent = `${days}일`;
  els.statTotal.textContent = formatDuration(Math.floor(total / 60));
  els.statAvg.textContent = days ? formatDuration(Math.round(total / 60 / days)) : '—';
  els.statStreak.textContent = `${currentStreak()}일`;
  els.statBest.textContent = days ? rankFor(Math.max(...values)).name : '—';
}

function buildRankList() {
  els.rankList.replaceChildren(
    ...RANKS.map((rank) =>
      h(
        'li',
        { class: `rank-item${rank.wide ? ' is-wide' : ''}`, dataset: { rank: rank.id } },
        chipNode(rank),
        h('span', { class: 'rank-group' }, rank.group),
        h('span', { class: 'rank-name' }, rank.name, h('span', { class: 'rank-count' }, '0회')),
        h('span', { class: 'rank-range' }, rangeText(rank)),
      ),
    ),
  );
}

function renderRanks() {
  const { days } = data();
  const counts = new Map();
  for (const day of Object.values(days)) {
    const { id } = rankFor(minutesOf(day));
    counts.set(id, (counts.get(id) || 0) + 1);
  }
  const today = days[state.today] && rankFor(minutesOf(days[state.today])).id;
  for (const item of els.rankList.children) {
    item.querySelector('.rank-count').textContent = `${counts.get(item.dataset.rank) || 0}회`;
    item.classList.toggle('is-today', item.dataset.rank === today);
  }
}

function renderHistory() {
  const ready = phase() === 'ready';
  const entries = ready ? sortDays(data().days).reverse().map(([date, day]) => [date, minutesOf(day)]) : [];
  const visible = state.historyExpanded ? entries : entries.slice(0, HISTORY_PAGE);
  draw('history', [visible, state.today], () => {
    els.history.replaceChildren(...visible.map(([date, minutes]) => historyItem(date, minutes)));
  });
  els.historyEmpty.hidden = entries.length > 0;
  els.historyEmpty.textContent = { ready: '아직 기록이 없어요.', loading: '불러오는 중…', error: '기록을 불러오지 못했어요.' }[phase()];
  els.historyMore.hidden = entries.length <= HISTORY_PAGE;
  els.historyMore.textContent = state.historyExpanded ? '접기' : `더 보기 (${entries.length - HISTORY_PAGE}개)`;
}

function historyItem(date, minutes) {
  const rank = rankFor(minutes);
  const d = parseKey(date);
  const otherYear = d.getFullYear() !== new Date().getFullYear();
  return h(
    'li',
    { class: `history-item${date === state.today ? ' is-today' : ''}` },
    h(
      'button',
      { type: 'button', class: 'h-open', title: '눌러서 자세히 보기', onclick: () => openDayDialog(date) },
      h('span', { class: 'h-date' }, `${d.getMonth() + 1}월 ${d.getDate()}일 (${WEEK[d.getDay()]})`, otherYear ? h('small', {}, `${d.getFullYear()}년`) : null),
      chipNode(rank, 'chip-sm'),
      h('span', { class: 'h-info' }, h('b', {}, rank.name), h('span', {}, formatDuration(minutes))),
    ),
    h(
      'button',
      { type: 'button', class: 'icon-btn', title: '삭제', 'aria-label': `${formatLongDate(date)} 기록 삭제`, onclick: () => deleteRecord(date) },
      svgIcon(ICONS.trash),
    ),
  );
}

function chipNode(rank, extra = '') {
  return h('span', { class: ['chip', extra, rank.wide ? 'chip-wide' : ''].filter(Boolean).join(' ') }, h('img', { src: rank.img, alt: '', decoding: 'async' }));
}

/* ───────────────────────── 공부 타이머 ───────────────────────── */

function openPickDialog() {
  if (phase() !== 'ready' || data().timer || els.pick.dialog.open) return;
  state.newCategory = '';
  els.pick.input.value = '';
  els.pick.error.textContent = '';
  drawn.delete('pick');
  renderPick();
  els.pick.dialog.showModal();
}

function renderPick() {
  const { newCategory } = state;
  const { categories, days } = data();
  const today = days[state.today];
  els.pick.sub.textContent = categories.length
    ? '누르면 바로 공부 시간이 흘러요.'
    : '공부할 것을 적어 두면 골라서 시작할 수 있어요. 카테고리 없이 바로 시작해도 돼요.';
  draw('pick', [categories, categories.map((name) => partSeconds(today, name)), newCategory], () => {
    els.pick.list.replaceChildren(
      ...categories.map((name) => {
        const minutes = Math.floor(partSeconds(today, name) / 60);
        return h(
          'li',
          { class: `pick-item${name === newCategory ? ' is-added' : ''}` },
          h(
            'button',
            { type: 'button', class: 'pick-start', 'aria-label': `${name} 공부 시작`, onclick: () => startStudy(name) },
            h('span', { class: 'pick-play' }, svgIcon(ICONS.play)),
            h('span', { class: 'pick-name' }, name),
            h('span', { class: 'pick-time' }, minutes ? `오늘 ${formatDuration(minutes)}` : name === device.lastCategory ? '최근' : ''),
          ),
          h(
            'button',
            { type: 'button', class: 'icon-btn', title: '카테고리 지우기', 'aria-label': `${name} 카테고리 지우기`, onclick: () => removeCategory(name) },
            svgIcon(ICONS.trash),
          ),
        );
      }),
    );
  });
}

function addCategory(event) {
  event.preventDefault();
  const { categories } = data();
  const name = cleanCategoryName(els.pick.input.value);
  if (!name) {
    els.pick.error.textContent = '카테고리 이름을 적어 주세요.';
    return;
  }
  if (categories.includes(name)) {
    els.pick.error.textContent = `‘${name}’ 카테고리는 이미 있어요.`;
    return;
  }
  if (categories.length >= CATEGORY_MAX) {
    els.pick.error.textContent = `카테고리는 ${CATEGORY_MAX}개까지 만들 수 있어요.`;
    return;
  }
  els.pick.error.textContent = '';
  els.pick.input.value = '';
  state.newCategory = name;
  state.store.dispatch({ t: 'catAdd', name });
  els.pick.list.lastElementChild?.scrollIntoView({ block: 'nearest' });
}

function removeCategory(name) {
  if (!confirm(`‘${name}’ 카테고리를 지울까요?\n지금까지 공부한 시간은 전체 공부 시간에 그대로 남아요.`)) return;
  if (device.lastCategory === name) updateDevice({ lastCategory: '' });
  state.store.dispatch({ t: 'catDel', name });
}

function startStudy(category = null) {
  if (phase() !== 'ready' || data().timer) return;
  // 소리와 알림은 화면을 누른 이 순간에만 허락받을 수 있어요.
  const id = newId();
  sound.unlock();
  sound.preload('rest', 'rankUp');
  startBackground();
  soundFor = id;
  askNotifications();
  if (category) updateDevice({ lastCategory: category });
  els.pick.dialog.close();
  state.store.dispatch({ t: 'start', id, cat: category, at: Date.now() });
  els.timer.box.focus({ preventScroll: true }); // 멈추기 버튼에 두면 스페이스바로 실수로 멈출 수 있어요
}

/** 저장된 타이머에 맞춰 시계·소리·알림을 켜고 끕니다. (다른 기기에서 시작하거나 멈춰도 따라가요) */
function followTimer() {
  const { timer } = data();
  if (timer) {
    clock.run(timer, breakSettings(data()));
    clock.keepAwake(device.awake);
    describeBackground();
    if (els.pick.dialog.open) els.pick.dialog.close();
    return;
  }
  clock.stop();
  sound.background.stop();
  closeNotice('rest');
  if (els.long.dialog.open) els.long.dialog.close();
  notify.clear('running', 'rest');
  if (document.title !== TITLE) document.title = TITLE;
}

function renderTimer() {
  const { timer } = data();
  const running = phase() === 'ready' && Boolean(timer);
  els.timer.box.hidden = !running;
  els.todayActions.hidden = running;
  els.todayInfo.hidden = running;
  document.body.classList.toggle('is-studying', running);
  if (!running) return;
  els.timer.cat.textContent = timer.cat ?? '카테고리 없음';
  els.timer.cat.classList.toggle('is-plain', !timer.cat);
  tick();
}

/** 1초마다 */
function tick() {
  const { timer, days } = data();
  if (!timer || phase() !== 'ready') return;
  checkDayChange();
  const now = Date.now();
  const midnight = parseKey(state.today).getTime();
  const session = Math.max(0, (now - Math.max(timer.at, midnight)) / 1000); // 이번 공부 중 오늘 몫
  const saved = days[state.today];
  const total = formatClock(Math.min((saved?.s ?? 0) + session, DAY_SECONDS));
  els.timer.digits.textContent = total;
  els.timer.catTime.textContent = timer.cat
    ? `오늘 ${formatShortClock(partSeconds(saved, timer.cat) + session)}`
    : `${formatTimeOfDay(timer.at)}부터`;
  document.title = `${total} · ${timer.cat ?? '공부 중'} — ${TITLE}`;

  const next = clock.nextBreak();
  els.timer.restLabel.textContent = next ? '쉬는 시간까지' : '쉬는 타이머';
  els.timer.restLeft.textContent = next ? formatShortClock(Math.ceil(next.left)) : '꺼짐';
  els.timer.progress.style.transform = `scaleX(${next ? 1 - next.left / next.every : 0})`;

  const beforeMidnight = Math.floor((midnight - timer.at) / 60_000);
  let hint = '';
  if (beforeMidnight > 0) hint = `자정 전까지 공부한 ${formatDuration(beforeMidnight)}은 그날 기록에 더해져요.`;
  else if (next && device.volume > 0 && !sound.isUnlocked()) hint = '화면을 한 번 누르면 쉬는 알림 소리가 켜져요.';
  els.timer.hint.textContent = hint;
  els.timer.hint.hidden = !hint;
}

/** clicked: 화면의 버튼을 눌러 멈췄는지 (기기 알림에서 멈췄으면 false) */
function stopStudy(clicked = true) {
  const { timer } = data();
  if (!timer) return;
  const now = Date.now();
  if ((now - timer.at) / 1000 >= LONG_SESSION) openLongDialog(timer, now);
  else finishStudy(timer, now, clicked);
}

/** 타이머를 멈추고 end 시각까지의 시간을 더합니다. 계급이 올랐으면 바로 이 순간에 보여 줘요. */
function finishStudy(timer, end, clicked = true) {
  const op = { t: 'stop', id: timer.id, cat: timer.cat, adds: splitByDay(timer.at, end) };
  const before = data();
  const after = applyOp(before, op);
  const dates = op.adds.map((add) => add.date).filter((date) => after.days[date]);
  const up = bestRankUp(before.days, after.days, dates);
  if (up) state.held = { date: up.date, day: before.days[up.date] };
  sound.stop();
  state.store.dispatch(op);
  els.studyBtn.focus({ preventScroll: true });

  if (up) {
    if (clicked) celebrate(up);
    else announceRankUp(up);
    return;
  }
  const date = dates.at(-1);
  if (!date) {
    toast(op.adds.length ? '1분이 안 되어 기록하지 않았어요.' : '기록하지 않고 타이머를 멈췄어요.');
    return;
  }
  const added = dates.reduce((sum, key) => sum + after.days[key].s - (before.days[key]?.s ?? 0), 0);
  const minutes = minutesOf(after.days[date]);
  if (!before.days[date]) renderGrid(date);
  toast(`${added < 60 ? `${added}초` : formatDuration(Math.floor(added / 60))} 더했어요 · ${date === state.today ? '오늘' : formatShortDate(date)} ${formatDuration(minutes)} ${rankFor(minutes).name}`);
}

function openLongDialog(timer, now) {
  if (els.long.dialog.open) return;
  const minutes = Math.floor((now - timer.at) / 60_000);
  els.long.sub.textContent = `타이머가 ${formatDuration(minutes)} 동안 켜져 있었어요. 멈추는 걸 잊었다면 실제로 공부한 시간으로 고쳐 주세요.`;
  const shown = Math.min(minutes, MAX_MINUTES);
  els.long.hours.value = String(Math.floor(shown / 60));
  els.long.minutes.value = String(shown % 60);
  els.long.error.textContent = '';
  els.long.dialog.showModal();
}

function submitLong(event) {
  event.preventDefault();
  const { timer } = data();
  if (!timer) return;
  const minutes = readFields(els.long.hours, els.long.minutes);
  const passed = Math.floor((Date.now() - timer.at) / 60_000);
  if (!(minutes >= 0) || minutes > MAX_MINUTES) {
    els.long.error.textContent = '0분부터 24시간까지 입력해 주세요.';
    return;
  }
  if (minutes > passed) {
    els.long.error.textContent = `타이머가 켜져 있던 시간(${formatDuration(passed)})보다 길 수 없어요.`;
    return;
  }
  els.long.dialog.close();
  finishStudy(timer, minutes === passed ? Date.now() : timer.at + minutes * 60_000);
}

/** ?do=stop 으로 열렸을 때 (창이 닫힌 상태에서 알림의 ‘멈추기’를 누른 경우) */
function stopWhenReady() {
  history.replaceState(null, '', location.pathname);
  const openedAt = Date.now();
  const check = setInterval(() => {
    const waited = Date.now() - openedAt;
    // 다른 기기에서 이미 멈췄을 수 있어 계정을 먼저 확인하고, 인터넷이 없으면 이 기기의 내용으로 멈춥니다.
    const ready = phase() === 'ready' && (state.store.sync !== 'connecting' || waited > 5000);
    if (!ready && waited < 20_000) return;
    clearInterval(check);
    if (ready) stopStudy(false);
  }, 200);
}

/* ───────────────────────── 쉬는 타이머 ───────────────────────── */

/** 정한 시간이 될 때마다 clock이 부릅니다. minutes: 이어서 공부한 시간(분), late: 지나 버린 시간(초) */
function onBreak({ minutes, late }) {
  const isLate = late > LATE_BREAK;
  const studied = `${formatDuration(minutes)} 동안 공부했어요.`;
  showNotice('rest', {
    icon: svgIcon(ICONS.note),
    title: isLate ? '쉬는 시간이 지났어요' : '쉬는 시간이에요',
    text: `${studied} 잠깐 쉬어 볼까요?`,
    actions: [
      ['멈추고 쉬기', 'btn-primary', () => stopStudy()],
      ['계속하기', 'btn-ghost', () => sound.stop()],
    ],
  });
  describeBackground();
  if (isLate || Date.now() - lastTouch > AWAY) return;
  onceAcrossTabs('studystar.chime', async () => {
    const sounding = device.volume > 0 && sound.background.chime().then((ok) => ok || sound.play('rest'));
    const heard = Boolean(await Promise.race([sounding, wait(1500)])); // 늦게 켜지는 소리를 기다리느라 알림이 늦지 않게
    if (!document.hidden || !data().timer) return;
    notify.show('rest', {
      title: '쉬는 시간이에요',
      body: `${studied} 잠깐 쉬어 볼까요?`,
      buttons: [
        { action: 'stop', title: '멈추고 쉬기' },
        { action: 'close', title: '계속하기' },
      ],
      loud: !heard && device.volume > 0, // 피아노 소리를 못 냈으면 기기의 알림 소리로
      stay: true,
    });
  });
}

/** 탭을 여러 개 열어 두었을 때 한 탭에서만 실행합니다. */
function onceAcrossTabs(name, work) {
  if (!navigator.locks) {
    work();
    return;
  }
  navigator.locks.request(name, { ifAvailable: true }, async (lock) => {
    if (!lock) return;
    await work();
    await wait(10_000);
  });
}

/** 휴대폰: 화면이 꺼져도 쉬는 소리가 들리도록 사이트를 깨워 둡니다. */
function startBackground() {
  if (!IS_PHONE || !device.background || !device.volume || !breakSettings(data()).breakOn) return;
  sound.background.start();
  describeBackground();
}

/** 휴대폰 잠금 화면에 보이는 내용 */
function describeBackground() {
  const { timer } = data();
  const next = clock.nextBreak();
  if (!timer || !next) return;
  sound.background.describe({
    title: '공부 시간이 흐르고 있어요',
    artist: timer.cat ?? `${formatTimeOfDay(timer.at)}부터 공부 중`,
    artwork: [{ src: new URL('assets/icons/icon-512.png', document.baseURI).href, sizes: '512x512', type: 'image/png' }],
    duration: next.every,
    position: next.late,
  });
}

function openBreakDialog() {
  if (phase() !== 'ready' || els.br.dialog.open) return;
  const { breakOn, breakMin } = breakSettings(data());
  els.br.on.checked = breakOn;
  els.br.hours.value = String(Math.floor(breakMin / 60));
  els.br.minutes.value = String(breakMin % 60);
  els.br.volume.value = String(device.volume);
  els.br.background.checked = device.background;
  els.br.backgroundRow.hidden = !IS_PHONE;
  els.br.awake.checked = device.awake;
  els.br.awakeRow.hidden = !('wakeLock' in navigator);
  els.br.error.textContent = '';
  els.br.install.hidden = !installPrompt;
  renderBreakDialog();
  sound.preload('rest');
  els.br.dialog.showModal();
}

function renderBreakDialog() {
  const allowed = notify.permission();
  els.br.group.classList.toggle('is-off', !els.br.on.checked);
  els.br.group.inert = !els.br.on.checked;
  els.br.notify.checked = device.notify && allowed === 'granted';
  els.br.notify.disabled = allowed === 'denied' || allowed === 'unsupported';
  els.br.notifyNote.textContent = {
    granted: '타이머가 흐르는 동안 창을 내리면 ‘공부 시간이 흐르고 있어요’라고 알려 드려요.',
    default: '켜면 브라우저가 알림을 허용할지 물어봐요.',
    denied: '브라우저가 이 사이트의 알림을 막아 두었어요. 주소창 왼쪽의 사이트 설정에서 알림을 ‘허용’으로 바꿔 주세요.',
    unsupported: IS_IOS
      ? 'iPhone·iPad에서는 Safari의 공유 버튼 → ‘홈 화면에 추가’로 설치한 앱에서만 알림을 받을 수 있어요.'
      : '이 브라우저는 알림을 지원하지 않아요.',
  }[allowed];
}

function saveBreak() {
  const breakMin = readFields(els.br.hours, els.br.minutes);
  const breakOn = els.br.on.checked;
  renderBreakDialog();
  if (!(breakMin >= 1 && breakMin <= BREAK_MINUTES_MAX)) {
    els.br.error.textContent = '1분부터 10시간까지 정할 수 있어요.';
    return;
  }
  els.br.error.textContent = '';
  const now = breakSettings(data());
  if (now.breakMin !== breakMin || now.breakOn !== breakOn) state.store.dispatch({ t: 'settings', v: { breakOn, breakMin } });
  if (data().timer) {
    if (breakOn) startBackground();
    else sound.background.stop();
  }
}

function updateDevice(change) {
  Object.assign(device, change);
  saveDevice(device);
}

/* ───────────────────────── 알림 ───────────────────────── */

/** 공부를 시작할 때 물어봅니다. 두 번 넘게 조르지 않아요. (그 뒤에는 쉬는 타이머 설정에서 켤 수 있어요) */
async function askNotifications() {
  if (!device.notify) return;
  if (notify.permission() === 'default') {
    if (device.asked >= 2) return;
    updateDevice({ asked: device.asked + 1 });
    if ((await notify.ask()) === 'granted') toast('창을 내려도 알림으로 알려 드릴게요.');
  } else if (IS_IOS && !IS_INSTALLED && !device.sawIosTip) {
    updateDevice({ sawIosTip: true });
    showNotice('tip', {
      title: '창을 내려도 타이머는 계속 흘러요',
      text: 'iPhone·iPad에서 알림까지 받으려면 Safari의 공유 버튼 → ‘홈 화면에 추가’로 설치한 앱에서 열어 주세요. (설치한 앱에서는 한 번 더 로그인해야 해요)',
      actions: [['알겠어요', 'btn-ghost', () => {}]],
    });
  }
}

function runningNotification() {
  const { timer } = data();
  return {
    title: '공부 시간이 흐르고 있어요',
    body: `${timer.cat ? `${timer.cat} · ` : ''}${formatTimeOfDay(timer.at)}부터 공부하는 중이에요.`,
    buttons: [{ action: 'stop', title: '멈추기' }],
    time: timer.at,
  };
}

/** 창을 내리거나 다른 화면으로 갔을 때 */
function onHide() {
  if (!data().timer || !device.notify) return;
  const send = async () => {
    if (!document.hidden || !data().timer) return;
    await notify.show('running', runningNotification());
    if (!document.hidden) notify.clear('running');
  };
  // 휴대폰은 금방 멈출 수 있어 바로, 컴퓨터는 탭을 잠깐 오가는 경우를 빼려고 조금 기다렸다가
  if (IS_PHONE) send();
  else hiddenTimer = setTimeout(send, 800);
}

/** 다시 화면을 열었을 때 */
function onShow() {
  clearTimeout(hiddenTimer);
  lastTouch = Date.now();
  notify.clear('running', 'rest', 'rankUp');
  checkDayChange();
  clock.check();
  if (data().timer) clock.keepAwake(device.awake);
}

/** 기기 알림을 눌렀을 때 */
function onNotificationAction(action) {
  if (action === 'stop') stopStudy(false);
  else if (action === 'rankUp') watchRankUp();
}

/* 오른쪽 위의 안내 카드 (쉬는 시간 등) */

const notices = new Map();

/** actions: [[이름, 버튼 모양, 할 일], …]  onclick: 카드 전체를 눌렀을 때 */
function showNotice(kind, { icon, title, text, actions = [], onclick }) {
  closeNotice(kind);
  const run = (work) => () => {
    closeNotice(kind);
    work();
  };
  const body = [
    icon ? h('span', { class: 'notice-icon' }, icon) : null,
    h('span', { class: 'notice-text' }, h('b', {}, title), h('span', {}, text)),
  ];
  const node = h(
    'div',
    { class: `notice notice-${kind}` },
    onclick ? h('button', { type: 'button', class: 'notice-main', onclick: run(onclick) }, ...body) : h('div', { class: 'notice-main' }, ...body),
    h('button', { type: 'button', class: 'notice-close', 'aria-label': '닫기', onclick: run(() => {}) }, svgIcon(ICONS.close)),
    actions.length
      ? h('div', { class: 'notice-actions' }, ...actions.map(([label, look, work]) => h('button', { type: 'button', class: `btn btn-sm ${look}`, onclick: run(work) }, label)))
      : null,
  );
  notices.set(kind, node);
  els.notices.prepend(node); // ‘계급 오르기 보기’ 창은 늘 맨 아래
}

function closeNotice(kind) {
  notices.get(kind)?.remove();
  notices.delete(kind);
}

/* ───────────────────────── 계급 상승 ───────────────────────── */

function bestRankUp(before, after, dates) {
  let best = null;
  for (const date of dates) {
    const up = rankUp(before[date], after[date]);
    if (up && (!best || RANKS.indexOf(up.to) >= RANKS.indexOf(best.to))) best = { ...up, date };
  }
  return best;
}

/** 기기 알림에서 멈췄을 때: 화면이 열리고 소리를 낼 수 있으면 바로, 아니면 눌러서 볼 수 있게 창만 띄웁니다. */
async function announceRankUp(up) {
  for (let i = 0; i < 15 && document.hidden; i += 1) await wait(100); // 알림을 눌러 돌아오는 중일 수 있어요
  if (!document.hidden && sound.isUnlocked()) {
    celebrate(up);
    return;
  }
  releaseHeld();
  offerRankUp(up);
}

/** 장면은 바로 틀지 않고, 오른쪽의 ‘계급 오르기 보기’ 창을 새 계급으로 바꿉니다. */
function offerRankUp(up) {
  updateDevice({ rankUp: noteRankUp(device.rankUp, up, state.today) });
  renderPromo();
  if (document.hidden) {
    notify.show('rankUp', { title: '계급 상승', body: `${up.to.en} · 눌러서 계급 오르기 보기`, action: 'rankUp', stay: true });
  }
}

/** 오른쪽에 계속 떠 있는 ‘계급 오르기 보기’ 창. 저장된 기록으로 정하므로 언제나 하나이고, 가장 높은 계급이에요. */
function renderPromo() {
  const up = phase() === 'ready' ? latestRankUp(shownDays(), state.today, device.rankUp) : null;
  const { box, img, rank } = els.promo;
  draw('promo', up && [up.to.id, up.seen, up.closed], () => {
    box.hidden = !up || up.closed;
    if (box.hidden) return;
    box.className = `promo ${colorClass(up.to)}`;
    box.classList.toggle('is-wide', Boolean(up.to.wide));
    box.classList.toggle('is-new', !up.seen);
    if (img.getAttribute('src') !== up.to.img) img.src = up.to.img;
    rank.textContent = up.to.en;
    sound.preload('rankUp');
  });
}

function watchRankUp() {
  const up = phase() === 'ready' ? latestRankUp(shownDays(), state.today, device.rankUp) : null;
  if (up) celebrate(up);
}

function closePromo() {
  const up = latestRankUp(shownDays(), state.today, device.rankUp);
  if (up) updateDevice({ rankUp: { ...noteRankUp(null, up, state.today), seen: up.seen, closed: true } }); // 더 높은 계급이 되면 다시 떠요
  renderPromo();
}

async function celebrate(up) {
  if (document.querySelector('dialog.rankup')) return; // 장면을 보는 중에 또 오르면, 끝난 뒤 창이 새 계급으로 바뀌어요
  const first = Boolean(state.held) || !up.seen;
  updateDevice({ rankUp: { ...noteRankUp(null, up, state.today), seen: true } });
  notify.clear('rankUp');
  sound.unlock();
  try {
    await playRankUp({
      ...up,
      label: up.date === state.today ? '오늘 공부 시간' : `${formatShortDate(up.date)} 공부 시간`,
      time: formatDuration(up.minutes),
      startSound: (passed) => sound.play('rankUp', passed),
      stopSound: () => sound.stop(1.6),
    });
  } finally {
    state.held = null;
    if (first) renderGrid(up.date); // 처음 본 계급은 계급판에 새겨지는 모습까지
    renderPromo();
  }
}

function releaseHeld() {
  if (!state.held) return;
  const { date } = state.held;
  state.held = null;
  renderGrid(date);
}

/* ───────────────────────── 계급을 눌렀을 때 ───────────────────────── */

function openDayDialog(date) {
  if (els.day.dialog.open || !data().days[date]) return;
  hideTooltip();
  state.openDay = date;
  drawn.delete('day');
  renderDay();
  els.day.dialog.showModal();
}

/** 전체 공부 시간과, 지금 있는 카테고리의 시간 */
function renderDay() {
  const { categories, days, timer } = data();
  const date = state.openDay;
  const day = days[date];
  if (!day) {
    els.day.dialog.close();
    return;
  }
  const isToday = date === state.today;
  draw('day', [date, day, categories, isToday, Boolean(timer)], () => {
    const minutes = minutesOf(day);
    const rank = rankFor(minutes);
    els.day.img.src = rank.img;
    els.day.img.classList.toggle('is-wide', Boolean(rank.wide));
    els.day.rank.textContent = rank.name;
    els.day.date.textContent = formatLongDate(date);
    els.day.total.textContent = formatDuration(minutes);
    const parts = categories
      .map((name) => [name, partSeconds(day, name)])
      .filter(([, seconds]) => seconds > 0)
      .sort(([, a], [, b]) => b - a);
    els.day.parts.hidden = !parts.length;
    els.day.parts.replaceChildren(
      ...parts.map(([name, seconds]) =>
        h(
          'li',
          {},
          h('span', { class: 'part-name' }, name),
          h('b', { class: 'part-time' }, seconds < 60 ? `${seconds}초` : formatDuration(Math.floor(seconds / 60))),
          h('span', { class: 'part-bar', 'aria-hidden': 'true' }, h('i', { style: `width:${Math.max(1.5, (seconds / day.s) * 100).toFixed(1)}%` })),
        ),
      ),
    );
    els.day.note.hidden = !(isToday && timer);
    els.day.note.textContent = '타이머가 흐르는 중이에요. 멈추면 여기에 더해져요.';
    els.day.edit.hidden = !isToday || Boolean(timer);
  });
}

/* ───────────────────────── 직접 입력 ───────────────────────── */

function openRecordDialog() {
  if (phase() !== 'ready' || data().timer || els.rd.dialog.open) return;
  checkDayChange();
  const { categories, days } = data();
  const day = days[state.today];
  const minutes = { '': Math.floor(restSeconds(day, categories) / 60) };
  for (const name of categories) minutes[name] = Math.floor(partSeconds(day, name) / 60);
  state.record = { date: state.today, selected: '', minutes, changed: new Set(), day };

  els.rd.title.textContent = day ? '오늘 공부 시간 고치기' : '오늘의 공부 시간';
  els.rd.date.textContent = formatLongDate(state.today);
  els.rd.submit.textContent = day ? '저장하기' : '계급 새기기';
  els.rd.cats.hidden = !categories.length;
  els.rd.total.hidden = !categories.length;
  selectRecordCategory('');
  updatePreview(false);
  els.rd.dialog.showModal();
  if (matchMedia('(hover: hover)').matches) {
    els.rd.hours.focus();
    els.rd.hours.select();
  }
}

function selectRecordCategory(name) {
  state.record.selected = name;
  els.rd.error.textContent = '';
  setTimeInputs(state.record.minutes[name]);
  renderRecordCategories();
}

function renderRecordCategories() {
  const { selected, minutes } = state.record;
  if (els.rd.cats.hidden) return;
  const focused = els.rd.cats.contains(document.activeElement);
  els.rd.cats.replaceChildren(
    ...['', ...data().categories].map((name) =>
      h(
        'button',
        { type: 'button', class: 'cat-chip', role: 'radio', 'aria-checked': name === selected ? 'true' : 'false', onclick: () => selectRecordCategory(name) },
        name || '카테고리 없음',
        minutes[name] ? h('small', {}, formatDuration(minutes[name])) : null,
      ),
    ),
  );
  if (focused) els.rd.cats.querySelector('[aria-checked="true"]').focus();
}

/** 창에 적힌 대로라면 하루가 몇 초가 되는지. 고치지 않은 항목은 초 단위까지 그대로예요. */
function recordSeconds() {
  const { minutes, changed, day } = state.record;
  const { categories } = data();
  return ['', ...categories].reduce((sum, name) => {
    const old = name ? partSeconds(day, name) : restSeconds(day, categories);
    return sum + (changed.has(name) ? minutes[name] * 60 : old);
  }, 0);
}

function readFields(hoursInput, minutesInput) {
  const hours = Number(hoursInput.value.trim() || 0);
  const minutes = Number(minutesInput.value.trim() || 0);
  if (!Number.isFinite(hours) || !Number.isFinite(minutes) || hours < 0 || minutes < 0) return NaN;
  return Math.round(hours * 60 + minutes);
}

const readTimeInputs = () => readFields(els.rd.hours, els.rd.minutes);

function setTimeInputs(total) {
  els.rd.hours.value = String(Math.floor(total / 60));
  els.rd.minutes.value = String(total % 60);
  els.rd.slider.value = String(Math.min(total, SLIDER_MAX));
}

function changeRecord(total) {
  const { record } = state;
  record.minutes[record.selected] = Number.isFinite(total) ? total : 0;
  record.changed.add(record.selected);
  els.rd.error.textContent = '';
  renderRecordCategories();
  updatePreview();
}

function onTimeInput() {
  const total = readTimeInputs();
  els.rd.slider.value = String(Number.isFinite(total) ? Math.min(total, SLIDER_MAX) : 0);
  changeRecord(total);
}

/** 입력을 마치면 90분 → 1시간 30분, 1.5시간 → 1시간 30분 처럼 정리합니다. */
function normalizeTimeInputs() {
  const total = readTimeInputs();
  if (Number.isFinite(total) && total <= MAX_MINUTES) setTimeInputs(total);
}

function onSliderInput() {
  const total = Number(els.rd.slider.value);
  els.rd.hours.value = String(Math.floor(total / 60));
  els.rd.minutes.value = String(total % 60);
  changeRecord(total);
}

function updatePreview(animate = true) {
  const value = Math.max(0, Math.min(Math.floor(recordSeconds() / 60), MAX_MINUTES));
  const rank = rankFor(value);
  const { img } = els.rd;
  if (img.dataset.rank !== rank.id) {
    img.src = rank.img;
    img.dataset.rank = rank.id;
    img.classList.toggle('is-wide', Boolean(rank.wide));
    if (animate) {
      img.classList.remove('pop');
      void img.offsetWidth;
      img.classList.add('pop');
    }
  }
  els.rd.rank.textContent = rank.name;
  els.rd.range.textContent = rangeText(rank);
  els.rd.total.textContent = `오늘 전체 ${formatDuration(value)}`;
  const next = nextRankInfo(value);
  if (value === 0) els.rd.next.textContent = '오늘 공부한 시간을 입력해 주세요';
  else if (next) els.rd.next.textContent = `${formatDuration(next.remaining)} 더 하면 ${next.rank.name}!`;
  else els.rd.next.textContent = '최고 계급이에요. 대단해요!';
}

function submitRecord(event) {
  event.preventDefault();
  const { date, minutes, changed } = state.record;
  if (!Number.isFinite(readTimeInputs())) {
    els.rd.error.textContent = '시간을 숫자로 입력해 주세요.';
    return;
  }
  const seconds = recordSeconds();
  if (seconds < 60) {
    els.rd.error.textContent = data().days[date]
      ? '1분 이상 입력해 주세요. 기록을 없애려면 아래 ‘공부 기록’에서 삭제할 수 있어요.'
      : '공부한 시간을 1분 이상 입력해 주세요.';
    return;
  }
  if (seconds > DAY_SECONDS) {
    els.rd.error.textContent = '하루는 24시간이에요. 시간을 다시 확인해 주세요.';
    return;
  }
  els.rd.dialog.close();
  if (!changed.size) return;

  const op = { t: 'set', date, p: Object.fromEntries([...changed].map((name) => [name, minutes[name] * 60])) };
  const before = data();
  const after = applyOp(before, op);
  state.store.dispatch(op);
  renderGrid(date);
  const rank = rankFor(minutesOf(after.days[date]));
  toast(before.days[date] ? `오늘 기록을 고쳤어요 · ${rank.name}` : `오늘의 계급이 새겨졌어요 · ${rank.name}`);
  const up = bestRankUp(before.days, after.days, [date]);
  if (up) offerRankUp(up);
}

function deleteRecord(date) {
  const day = data().days[date];
  if (!day) return;
  const minutes = minutesOf(day);
  const ok = confirm(`${formatLongDate(date)} 기록(${formatDuration(minutes)} · ${rankFor(minutes).name})을 삭제할까요?\n계급판의 계급장도 함께 지워져요.`);
  if (!ok) return;
  state.store.dispatch({ t: 'del', date });
  toast('기록을 삭제했어요.');
}

/* ───────────────────────── 좌우명 ───────────────────────── */

function openMottoDialog() {
  if (phase() !== 'ready' || els.md.dialog.open) return;
  els.md.input.value = data().motto ?? DEFAULT_MOTTO;
  els.md.error.textContent = '';
  updateMottoCount();
  els.md.dialog.showModal();
}

function cleanMotto(text) {
  return text
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function updateMottoCount() {
  els.md.count.textContent = `${els.md.input.value.length} / ${MOTTO_MAX}`;
}

function submitMotto(event) {
  event.preventDefault();
  const text = cleanMotto(els.md.input.value) || DEFAULT_MOTTO;
  if (text.length > MOTTO_MAX) {
    els.md.error.textContent = `문구는 ${MOTTO_MAX}자 이내로 적어 주세요.`;
    return;
  }
  els.md.dialog.close();
  if (text === (data().motto ?? DEFAULT_MOTTO)) return;
  state.store.dispatch({ t: 'motto', v: text });
  toast('새 좌우명을 새겼어요.');
}

/* ───────────────────────── 로그인 ───────────────────────── */

async function login(providerName) {
  if (!state.fb) return;
  if (isInAppBrowser()) {
    openInAppDialog();
    return;
  }
  try {
    await state.fbm.signIn(state.fb, providerName);
  } catch (err) {
    handleAuthError(err);
  }
}

async function logout() {
  if (!state.fb || !state.store) return;
  if (data().timer && !confirm('공부 타이머가 흐르고 있어요. 로그아웃해도 타이머는 계정에서 계속 흘러요.\n로그아웃할까요?')) return;
  const saved = await state.store.settle();
  if (!saved && !confirm('아직 계정에 저장하지 못한 기록이 있어요. 이 기기에 보관해 두었다가, 다시 로그인하면 저장돼요.\n로그아웃할까요?')) return;
  state.leaving = saved;
  try {
    await state.fbm.signOut(state.fb);
    toast('로그아웃했어요.');
  } catch (err) {
    state.leaving = false;
    console.error(err);
    toast('로그아웃하지 못했어요. 다시 시도해 주세요.', 'error');
  }
}

function handleAuthError(err) {
  const message = authErrorMessage(err);
  if (!message) return;
  console.warn(err);
  toast(message, 'error');
}

function authErrorMessage(err) {
  switch (err?.code) {
    case undefined:
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
    case 'auth/user-cancelled':
      return IS_IOS && IS_INSTALLED && err ? 'iPhone 홈 화면 앱에서는 Google 로그인이 안 될 수 있어요. 그럴 땐 Safari에서 사이트를 열어 로그인해 주세요.' : '';
    case 'auth/unauthorized-domain':
      return `이 주소(${location.hostname})는 아직 로그인이 허용되지 않았어요. Firebase 콘솔 → Authentication → 설정 → 승인된 도메인에 추가해 주세요.`;
    case 'auth/operation-not-allowed':
    case 'auth/configuration-not-found':
      return '로그인 제공업체가 꺼져 있어요. Firebase 콘솔 → Authentication → 로그인 방법에서 Google을 사용 설정해 주세요.';
    case 'auth/network-request-failed':
    case 'auth/internal-error':
      return '로그인 창을 열지 못했어요. 인터넷 연결을 확인하거나, 광고 차단 기능을 잠시 끄고 다시 시도해 주세요.';
    case 'auth/popup-blocked':
      return '브라우저가 로그인 창(팝업)을 막았어요. 주소창 옆의 팝업 차단 표시를 눌러 허용한 뒤 다시 시도해 주세요.';
    case 'auth/operation-not-supported-in-this-environment':
      return '이 브라우저에서는 로그인 창을 열 수 없어요. Chrome이나 Safari 같은 기본 브라우저에서 열어 주세요.';
    case 'auth/invalid-api-key':
    case 'auth/api-key-not-valid.-please-pass-a-valid-api-key.':
      return 'Firebase 설정값(apiKey)을 다시 확인해 주세요.';
    case 'auth/web-storage-unsupported':
      return '브라우저 설정에서 쿠키와 사이트 데이터 저장을 허용해 주세요.';
    default:
      return `로그인하지 못했어요. 다시 시도해 주세요. (${err.code})`;
  }
}

function storeErrorMessage(err) {
  switch (err?.code) {
    case 'not-found':
    case 'failed-precondition':
      return '데이터베이스를 찾을 수 없어요. (관리자: Firebase 콘솔에서 Firestore를 먼저 만들어 주세요)';
    case 'resource-exhausted':
      return '오늘 저장할 수 있는 양을 다 썼어요. 내일 자동으로 다시 저장돼요.';
    default:
      return `계정에 저장하지 못했어요. 잠시 후 자동으로 다시 시도해요. (${err?.code || err?.message || '알 수 없는 오류'})`;
  }
}

/* 관리자 안내: Firestore 규칙이 예전 버전일 때 */

function openRulesDialog() {
  els.rules.open.href = `https://console.firebase.google.com/project/${state.projectId}/firestore/databases/-default-/rules`;
  els.rules.dialog.showModal();
  if (rulesText) return;
  fetch('../firestore.rules')
    .then((res) => (res.ok ? res.text() : ''))
    .then((text) => {
      rulesText = text.includes('rules_version') ? text : '';
    })
    .catch(() => {});
}

async function copyRules() {
  if (!rulesText) {
    toast('규칙 파일을 찾지 못했어요. 저장소의 firestore.rules 파일 내용을 복사해 주세요.', 'error');
    return;
  }
  try {
    await navigator.clipboard.writeText(rulesText);
    toast('새 규칙을 복사했어요. 규칙 페이지에 붙여넣어 주세요.');
  } catch {
    prompt('아래 내용을 모두 복사해 주세요.', rulesText);
  }
}

/* 카카오톡·인스타그램 등 앱 안 브라우저에서는 Google 로그인이 막혀 있어요. */
function isInAppBrowser() {
  return /KAKAOTALK|NAVER\(inapp|Instagram|FBAN|FBAV|FB_IAB|Line\/|everytimeApp|DaumApps|; wv\)/i.test(navigator.userAgent || '');
}

function openInAppDialog() {
  const ua = navigator.userAgent || '';
  els.inapp.open.hidden = !(/KAKAOTALK/i.test(ua) || /Android/i.test(ua));
  els.inapp.dialog.showModal();
}

function openInExternalBrowser() {
  const ua = navigator.userAgent || '';
  if (/KAKAOTALK/i.test(ua)) {
    location.href = `kakaotalk://web/openExternal?url=${encodeURIComponent(location.href)}`;
  } else if (/Android/i.test(ua)) {
    location.href = `intent://${location.host}${location.pathname}${location.search}#Intent;scheme=https;package=com.android.chrome;end`;
  }
}

async function copyLink() {
  try {
    await navigator.clipboard.writeText(location.href);
    els.inapp.dialog.close();
    toast('링크를 복사했어요. Safari나 Chrome 주소창에 붙여넣어 주세요.');
  } catch {
    prompt('아래 링크를 복사해 주세요.', location.href);
  }
}

/* ───────────────────────── 이벤트 ───────────────────────── */

function bindEvents() {
  els.studyBtn.addEventListener('click', openPickDialog);
  els.todayBtn.addEventListener('click', openRecordDialog);
  els.todaySummary.addEventListener('click', () => openDayDialog(state.today));
  els.breakBtn.addEventListener('click', openBreakDialog);
  els.timer.rest.addEventListener('click', openBreakDialog);
  els.timer.stop.addEventListener('click', () => stopStudy());
  els.promo.play.addEventListener('click', watchRankUp);
  els.promo.close.addEventListener('click', closePromo);
  els.motto.addEventListener('click', openMottoDialog); // 연필 버튼의 클릭도 여기로 전달돼요
  els.historyMore.addEventListener('click', () => {
    state.historyExpanded = !state.historyExpanded;
    renderHistory();
  });

  els.pick.form.addEventListener('submit', addCategory);
  els.pick.plain.addEventListener('click', () => startStudy());
  els.day.edit.addEventListener('click', () => {
    els.day.dialog.close();
    openRecordDialog();
  });
  els.long.form.addEventListener('submit', submitLong);

  els.br.on.addEventListener('change', saveBreak);
  for (const input of [els.br.hours, els.br.minutes]) {
    input.addEventListener('change', saveBreak);
    input.addEventListener('focus', () => input.select());
  }
  els.br.volume.addEventListener('input', () => {
    updateDevice({ volume: Number(els.br.volume.value) });
    sound.setVolume(device.volume);
  });
  els.br.volume.addEventListener('change', () => {
    if (data().timer) startBackground();
  });
  els.br.test.addEventListener('click', () => {
    sound.unlock();
    sound.play('rest');
  });
  els.br.background.addEventListener('change', () => {
    updateDevice({ background: els.br.background.checked });
    if (!device.background) sound.background.stop();
    else if (data().timer) startBackground();
  });
  els.br.awake.addEventListener('change', () => {
    updateDevice({ awake: els.br.awake.checked });
    clock.keepAwake(device.awake && Boolean(data().timer));
  });
  els.br.notify.addEventListener('change', async () => {
    updateDevice({ notify: els.br.notify.checked });
    if (device.notify) await notify.ask();
    renderBreakDialog();
  });
  els.br.install.addEventListener('click', () => {
    installPrompt?.prompt();
    installPrompt = null;
    els.br.install.hidden = true;
  });
  els.br.dialog.addEventListener('close', () => {
    if (!notices.has('rest')) sound.stop();
  });
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    installPrompt = event;
  });

  els.rules.copy.addEventListener('click', copyRules);

  els.rd.form.addEventListener('submit', submitRecord);
  for (const input of [els.rd.hours, els.rd.minutes]) {
    input.addEventListener('input', onTimeInput);
    input.addEventListener('change', normalizeTimeInputs);
    input.addEventListener('focus', () => input.select());
  }
  els.rd.slider.addEventListener('input', onSliderInput);

  els.md.form.addEventListener('submit', submitMotto);
  els.md.input.addEventListener('input', updateMottoCount);
  els.md.reset.addEventListener('click', () => {
    els.md.input.value = DEFAULT_MOTTO;
    updateMottoCount();
    els.md.input.focus();
  });

  els.inapp.open.addEventListener('click', openInExternalBrowser);
  els.inapp.copy.addEventListener('click', copyLink);

  // 닫기 버튼, 그리고 바깥(어두운 배경)을 누르면 닫기
  for (const { dialog, close, cancel } of [els.pick, els.day, els.br, els.long, els.rules, els.rd, els.md, els.inapp]) {
    (close ?? cancel).addEventListener('click', () => dialog.close());
    let downOnBackdrop = false;
    dialog.addEventListener('pointerdown', (e) => {
      downOnBackdrop = e.target === dialog;
    });
    dialog.addEventListener('click', (e) => {
      if (e.target === dialog && downOnBackdrop) dialog.close();
    });
  }

  bindGridTooltip();

  // 브라우저는 화면을 누른 뒤에만 소리를 허락해요. 새로고침한 뒤에도 첫 번째 누름에서 다시 켭니다.
  // (iPhone은 손가락을 뗄 때(touchend)부터 '누름'으로 쳐 줘요)
  for (const type of ['pointerdown', 'touchend', 'click', 'keydown']) {
    document.addEventListener(type, onTouch, { capture: true, passive: true });
  }

  document.addEventListener('visibilitychange', () => (document.hidden ? onHide() : onShow()));
  window.addEventListener('pagehide', () => {
    if (data().timer && device.notify) notify.showAfterClosing('running', runningNotification());
  });

  for (const type of ['online', 'offline']) window.addEventListener(type, renderToday);
  watchDevice(() => {
    Object.assign(device, loadDevice(DEVICE));
    sound.setVolume(device.volume);
    renderPromo();
  });

  // 자정이 지나면 '오늘'을 새로 계산
  setInterval(checkDayChange, 30_000);
}

function onTouch() {
  lastTouch = Date.now();
  const { timer } = data();
  if (!timer || soundFor === timer.id) return;
  sound.unlock();
  sound.preload('rest', 'rankUp');
  startBackground();
  if (sound.isUnlocked()) soundFor = timer.id;
}

function checkDayChange() {
  const key = dayKey();
  if (key === state.today) return;
  state.today = key;
  renderAll();
}

/* 계급장에 마우스를 올리거나 키보드로 옮겨 가면 날짜·시간·계급을 보여 줍니다. */

function bindGridTooltip() {
  let lastPointerDown = 0;
  const target = (e) => e.target.closest?.('.insignia');

  els.grid.addEventListener('pointerdown', () => {
    lastPointerDown = performance.now();
  });
  els.grid.addEventListener('pointerover', (e) => {
    const li = target(e);
    if (li && e.pointerType === 'mouse') showTooltip(li);
  });
  els.grid.addEventListener('pointerout', (e) => {
    const li = target(e);
    if (li && e.pointerType === 'mouse' && !li.contains(e.relatedTarget)) hideTooltip();
  });
  els.grid.addEventListener('focusin', (e) => {
    const li = target(e);
    if (li && performance.now() - lastPointerDown > 600 && e.target.matches(':focus-visible')) showTooltip(li);
  });
  els.grid.addEventListener('focusout', hideTooltip);
  window.addEventListener('scroll', hideTooltip, { passive: true });
  window.addEventListener('resize', hideTooltip);
}

function showTooltip(li) {
  if (tooltipTarget && tooltipTarget !== li) tooltipTarget.classList.remove('is-active');
  tooltipTarget = li;
  li.classList.add('is-active');
  const tip = els.tooltip;
  tip.textContent = li.dataset.tip;
  tip.hidden = false;
  const box = (li.querySelector('img') || li).getBoundingClientRect();
  const tipBox = tip.getBoundingClientRect();
  const viewport = document.documentElement.clientWidth;
  let x = box.left + box.width / 2 - tipBox.width / 2;
  x = Math.max(8, Math.min(x, viewport - tipBox.width - 8));
  let y = box.top - tipBox.height - 10;
  if (y < 8) y = box.bottom + 10;
  tip.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
}

function hideTooltip() {
  if (tooltipTarget) tooltipTarget.classList.remove('is-active');
  tooltipTarget = null;
  els.tooltip.hidden = true;
}

/* ───────────────────────── 도우미 ───────────────────────── */

/** 날짜 순서대로 [[날짜, 기록], …]. 비어 있는 날은 뺍니다. */
function sortDays(days) {
  return Object.entries(days)
    .filter(([, day]) => day)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
}

function currentStreak() {
  const { days } = data();
  const day = parseKey(state.today);
  if (!days[state.today]) day.setDate(day.getDate() - 1);
  let count = 0;
  while (days[dayKey(day)]) {
    count += 1;
    day.setDate(day.getDate() - 1);
  }
  return count;
}

function toast(message, type = 'info') {
  const { classList } = els.toast;
  els.toast.textContent = message;
  classList.toggle('is-error', type === 'error');
  // 창(dialog)이 열려 있어도 그 위에 보이도록 매번 맨 위로 올립니다.
  if (els.toast.showPopover) {
    if (els.toast.matches(':popover-open')) els.toast.hidePopover();
    els.toast.showPopover();
    void els.toast.offsetWidth;
  }
  classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    classList.remove('is-visible');
    toastTimer = setTimeout(() => els.toast.showPopover && els.toast.hidePopover(), 400);
  }, type === 'error' ? 7000 : 3600);
}

init();
