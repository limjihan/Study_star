import { RANKS, MAX_MINUTES, rankFor, nextRankInfo, formatDuration, rangeText } from './ranks.js';
import { GuestStore, DEFAULT_MOTTO, MOTTO_MAX } from './store.js';
import { firebaseConfig, APPLE_LOGIN_ENABLED } from './firebase-config.js';

/* ───────────────────────── 기본 설정 ───────────────────────── */

const $ = (selector) => document.querySelector(selector);

const els = {
  auth: $('#auth'),
  board: $('#board'),
  grid: $('#insigniaGrid'),
  gridNote: $('#gridNote'),
  motto: $('#motto'),
  motto: $('#mottoText'),
  editMotto: $('#editMotto'),
  todayBtn: $('#todayBtn'),
  todaySummary: $('#todaySummary'),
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
  tooltip: $('#tooltip'),
  toast: $('#toast'),
  rd: {
    dialog: $('#recordDialog'),
    form: $('#recordForm'),
    title: $('#rdTitle'),
    date: $('#rdDate'),
    img: $('#rdImg'),
    rank: $('#rdRank'),
    range: $('#rdRange'),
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
};

const WEEK = ['일', '월', '화', '수', '목', '금', '토'];
const HISTORY_PAGE = 10;
const SLIDER_MAX = 480;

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
const prefersReducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

const guest = new GuestStore();

const state = {
  authPhase: 'loading', // loading | ready | unavailable
  dataPhase: 'loading', // loading | ready | error
  fbLoadFailed: false,
  user: null,
  store: null,
  motto: DEFAULT_MOTTO,
  records: new Map(), // 'YYYY-MM-DD' → 분
  fb: null,
  fbm: null,
  today: todayKey(),
  historyExpanded: false,
  dialogDate: null,
  migrationDeclined: false,
};

let loadSeq = 0;
let tooltipTarget = null;
let toastTimer = 0;

/* ───────────────────────── 시작 ───────────────────────── */

async function init() {
  buildRankList();
  bindEvents();
  renderAll();

  const config = await resolveFirebaseConfig();
  if (!config) {
    state.authPhase = 'unavailable';
    await enterGuest();
    return;
  }

  try {
    const fbm = await import('./firebase.js');
    const fb = await fbm.loadFirebase({ config, emulator: USE_EMULATOR });
    state.fbm = fbm;
    state.fb = fb;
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
    await enterGuest();
    toast('로그인 기능을 불러오지 못했어요. 인터넷 연결을 확인하고 새로고침 해 주세요.', 'error');
  }
}

/** firebase-config.js → (없으면) Firebase Hosting이 제공하는 설정 순서로 찾습니다. */
async function resolveFirebaseConfig() {
  if (firebaseConfig?.apiKey && firebaseConfig?.projectId) return firebaseConfig;
  if (USE_EMULATOR) return EMULATOR_CONFIG;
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

async function enterGuest() {
  const seq = ++loadSeq;
  state.user = null;
  state.dataPhase = 'loading';
  renderAll();
  const data = await guest.load();
  if (seq !== loadSeq) return;
  applyData(guest, data);
}

async function enterUser(user) {
  const seq = ++loadSeq;
  state.user = user;
  state.dataPhase = 'loading';
  renderAll();

  const store = state.fbm.createCloudStore(state.fb, user.uid);
  let data;
  try {
    data = await store.load();
  } catch (err) {
    if (seq !== loadSeq) return;
    console.error(err);
    state.store = store;
    state.records = new Map();
    state.dataPhase = 'error';
    renderAll();
    toast(dataErrorMessage(err, '불러오지'), 'error');
    return;
  }
  if (seq !== loadSeq) return;

  try {
    await migrateGuestData(store, data);
  } catch (err) {
    console.error(err);
    toast(`임시 기록을 계정으로 옮기지 못했어요. ${dataErrorMessage(err, '옮기지')}`, 'error');
  }
  if (seq !== loadSeq) return;
  applyData(store, data);
}

function applyData(store, data) {
  state.store = store;
  state.motto = data.motto ?? DEFAULT_MOTTO;
  state.records = data.records;
  state.dataPhase = 'ready';
  renderAll();
}

/** 로그인 전에 이 브라우저에 남긴 기록을 계정으로 옮깁니다. */
async function migrateGuestData(store, data) {
  const local = guest.peek();
  const localEntries = Object.entries(local.records);
  const hasLocalMotto = Boolean(local.motto) && local.motto !== DEFAULT_MOTTO;
  if (!localEntries.length && !hasLocalMotto) return;

  const pending = localEntries.filter(([date]) => !data.records.has(date));
  const moveMotto = hasLocalMotto && data.motto == null;
  if (!pending.length && !moveMotto) {
    guest.clear();
    return;
  }
  if (state.migrationDeclined) return;

  const what = [pending.length ? `공부 기록 ${pending.length}개` : '', moveMotto ? '좌우명' : '']
    .filter(Boolean)
    .join('와 ');
  if (!confirm(`이 브라우저에 임시로 저장된 ${what}를 내 계정으로 옮길까요?`)) {
    state.migrationDeclined = true;
    return;
  }

  if (pending.length) await store.importRecords(pending);
  if (moveMotto) await store.saveMotto(local.motto);
  for (const [date, minutes] of pending) data.records.set(date, minutes);
  if (moveMotto) data.motto = local.motto;
  guest.clear();
  toast(`${what}를 계정으로 옮겼어요.`);
}

/* ───────────────────────── 화면 그리기 ───────────────────────── */

function renderAll(options = {}) {
  renderAuth();
  renderMotto();
  renderGrid(options.highlight);
  renderToday();
  renderStats();
  renderRanks();
  renderHistory();
}

function renderAuth() {
  const nodes = [];
  if (state.authPhase === 'loading') {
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
  } else if (state.user) {
    const user = state.user;
    const name = user.displayName || user.email || '나';
    const avatar = user.photoURL
      ? h('img', { class: 'avatar', src: user.photoURL, alt: '', referrerpolicy: 'no-referrer' })
      : h('span', { class: 'avatar', 'aria-hidden': 'true' }, name.slice(0, 1));
    nodes.push(
      h(
        'div',
        { class: 'user-box' },
        avatar,
        h('span', { class: 'user-name', title: user.email || '' }, name),
        h('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: logout }, '로그아웃'),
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
  els.motto.textContent = state.motto;
  els.editMotto.disabled = state.dataPhase !== 'ready';
}

function renderGrid(highlight) {
  const loading = state.dataPhase === 'loading';
  els.board.classList.toggle('is-loading', loading);
  hideTooltip();

  if (loading) {
    els.grid.replaceChildren();
    setGridNote('계급을 불러오는 중…');
    return;
  }
  if (state.dataPhase === 'error') {
    els.grid.replaceChildren();
    setGridNote('기록을 불러오지 못했어요. 잠시 후 새로고침 해 주세요.');
    return;
  }

  const entries = sortedEntries();
  els.grid.replaceChildren(...entries.map(([date, minutes]) => insigniaNode(date, minutes, date === highlight)));

  if (entries.length) setGridNote('');
  else setGridNote(EMPTY_BOARD_TEXT, true);

  if (highlight) {
    const node = els.grid.querySelector(`[data-date="${highlight}"]`);
    node?.scrollIntoView({ behavior: prefersReducedMotion.matches ? 'auto' : 'smooth', block: 'nearest' });
  }
}

/** 계급이 하나도 없을 때 판 가운데에 연하게 보이는 문구 */
const EMPTY_BOARD_TEXT = '목표에 다가가는 명예의 벽';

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
    {
      class: classes.join(' '),
      tabindex: '0',
      dataset: { date, tip: `${formatShortDate(date)} · ${formatDuration(minutes)} · ${rank.name}` },
      'aria-label': `${formatLongDate(date)}, ${formatDuration(minutes)}, ${rank.name}`,
    },
    h('img', { src: rank.img, alt: '', decoding: 'async', draggable: 'false' }),
  );
}

function renderToday() {
  const ready = state.dataPhase === 'ready';
  const minutes = state.records.get(state.today);
  els.todayBtn.disabled = !ready;
  els.todayBtn.querySelector('span').textContent = minutes ? '오늘 기록 수정하기' : '오늘의 계급 새기기';

  if (ready && minutes) {
    const rank = rankFor(minutes);
    els.todaySummary.replaceChildren(
      chipNode(rank, 'chip-round'),
      h('span', {}, '오늘 ', h('b', {}, formatDuration(minutes)), ` · ${rank.name}`),
    );
    els.todaySummary.hidden = false;
  } else {
    els.todaySummary.hidden = true;
  }

  const note = [];
  if (!ready) {
    /* 불러오는 중에는 비워 둡니다 */
  } else if (state.user) {
    const name = state.user.displayName;
    note.push(name ? `${name}님의 계급은 계정에 안전하게 저장돼요.` : '내 계급은 계정에 안전하게 저장돼요.');
  } else if (state.authPhase === 'ready') {
    note.push(
      '지금은 이 브라우저에만 임시로 저장돼요. ',
      h('button', { type: 'button', class: 'link-btn', onclick: () => login('google') }, 'Google로 로그인'),
      '하면 어느 기기에서든 내 계급을 볼 수 있어요.',
    );
  } else {
    note.push('로그인이 아직 설정되지 않아 이 브라우저에만 저장돼요.');
  }
  els.syncNote.replaceChildren(...note);
}

function renderStats() {
  const values = [...state.records.values()];
  const days = values.length;
  const total = values.reduce((sum, m) => sum + m, 0);
  els.statDays.textContent = `${days}일`;
  els.statTotal.textContent = formatDuration(total);
  els.statAvg.textContent = days ? formatDuration(Math.round(total / days)) : '—';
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
  const counts = new Map();
  for (const minutes of state.records.values()) {
    const id = rankFor(minutes).id;
    counts.set(id, (counts.get(id) || 0) + 1);
  }
  const todayMinutes = state.records.get(state.today);
  const todayRank = todayMinutes ? rankFor(todayMinutes).id : null;
  for (const item of els.rankList.children) {
    item.querySelector('.rank-count').textContent = `${counts.get(item.dataset.rank) || 0}회`;
    item.classList.toggle('is-today', item.dataset.rank === todayRank);
  }
}

function renderHistory() {
  const ready = state.dataPhase === 'ready';
  const entries = ready ? sortedEntries().reverse() : [];
  const visible = state.historyExpanded ? entries : entries.slice(0, HISTORY_PAGE);
  els.history.replaceChildren(...visible.map(([date, minutes]) => historyItem(date, minutes)));
  els.historyEmpty.hidden = entries.length > 0;
  els.historyEmpty.textContent = ready ? '아직 기록이 없어요.' : '불러오는 중…';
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
    h('span', { class: 'h-date' }, `${d.getMonth() + 1}월 ${d.getDate()}일 (${WEEK[d.getDay()]})`, otherYear ? h('small', {}, `${d.getFullYear()}년`) : null),
    chipNode(rank, 'chip-sm'),
    h('span', { class: 'h-info' }, h('b', {}, rank.name), h('span', {}, formatDuration(minutes))),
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

/* ───────────────────────── 오늘의 공부 기록 ───────────────────────── */

function openRecordDialog() {
  if (state.dataPhase !== 'ready' || els.rd.dialog.open) return;
  state.today = todayKey();
  state.dialogDate = state.today;
  const existing = state.records.get(state.dialogDate);
  els.rd.title.textContent = existing ? '오늘 기록 수정' : '오늘의 공부 시간';
  els.rd.date.textContent = formatLongDate(state.dialogDate);
  els.rd.submit.textContent = existing ? '수정하기' : '계급 새기기';
  els.rd.error.textContent = '';
  setTimeInputs(existing ?? 0);
  updatePreview(existing ?? 0, false);
  els.rd.dialog.showModal();
  if (matchMedia('(hover: hover)').matches) {
    els.rd.hours.focus();
    els.rd.hours.select();
  }
}

function readTimeInputs() {
  const hoursRaw = els.rd.hours.value.trim();
  const minutesRaw = els.rd.minutes.value.trim();
  const hours = hoursRaw === '' ? 0 : Number(hoursRaw);
  const minutes = minutesRaw === '' ? 0 : Number(minutesRaw);
  if (!Number.isFinite(hours) || !Number.isFinite(minutes) || hours < 0 || minutes < 0) return NaN;
  return Math.round(hours * 60 + minutes);
}

function setTimeInputs(total) {
  els.rd.hours.value = String(Math.floor(total / 60));
  els.rd.minutes.value = String(total % 60);
  els.rd.slider.value = String(Math.min(total, SLIDER_MAX));
}

function onTimeInput() {
  const total = readTimeInputs();
  els.rd.slider.value = String(Number.isFinite(total) ? Math.min(total, SLIDER_MAX) : 0);
  els.rd.error.textContent = '';
  updatePreview(total);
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
  els.rd.error.textContent = '';
  updatePreview(total);
}

function updatePreview(total, animate = true) {
  const value = Number.isFinite(total) ? Math.max(0, Math.min(total, MAX_MINUTES)) : 0;
  const rank = rankFor(value);
  const img = els.rd.img;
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
  const next = nextRankInfo(value);
  if (value === 0) els.rd.next.textContent = '오늘 공부한 시간을 입력해 주세요';
  else if (next) els.rd.next.textContent = `${formatDuration(next.remaining)} 더 하면 ${next.rank.name}!`;
  else els.rd.next.textContent = '최고 계급이에요. 대단해요!';
}

async function submitRecord(event) {
  event.preventDefault();
  const total = readTimeInputs();
  if (!Number.isFinite(total) || total < 1) {
    els.rd.error.textContent = '공부한 시간을 1분 이상 입력해 주세요.';
    return;
  }
  if (total > MAX_MINUTES) {
    els.rd.error.textContent = '하루는 24시간이에요. 시간을 다시 확인해 주세요.';
    return;
  }

  const date = state.dialogDate;
  const isNew = !state.records.has(date);
  const done = setBusy(els.rd.submit, '새기는 중…');
  const slow = setTimeout(() => {
    els.rd.error.textContent = '연결이 느려요. 저장하는 중이에요…';
  }, 6000);
  try {
    await state.store.saveRecord(date, total, isNew);
    state.records.set(date, total);
    els.rd.dialog.close();
    renderAll({ highlight: date });
    const rank = rankFor(total);
    toast(isNew ? `오늘의 계급이 새겨졌어요 · ${rank.name}` : `오늘 기록을 고쳤어요 · ${rank.name}`);
  } catch (err) {
    console.error(err);
    els.rd.error.textContent = dataErrorMessage(err, '저장하지');
  } finally {
    clearTimeout(slow);
    done();
  }
}

async function deleteRecord(date) {
  const minutes = state.records.get(date);
  if (minutes == null || !state.store) return;
  const ok = confirm(`${formatLongDate(date)} 기록(${formatDuration(minutes)} · ${rankFor(minutes).name})을 삭제할까요?\n계급판의 계급장도 함께 지워져요.`);
  if (!ok) return;
  try {
    await state.store.deleteRecord(date);
    state.records.delete(date);
    renderAll();
    toast('기록을 삭제했어요.');
  } catch (err) {
    console.error(err);
    toast(dataErrorMessage(err, '삭제하지'), 'error');
  }
}

/* ───────────────────────── 좌우명 ───────────────────────── */

function openMottoDialog() {
  if (state.dataPhase !== 'ready' || els.md.dialog.open) return;
  els.md.input.value = state.motto;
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

async function submitMotto(event) {
  event.preventDefault();
  const text = cleanMotto(els.md.input.value) || DEFAULT_MOTTO;
  if (text.length > MOTTO_MAX) {
    els.md.error.textContent = `문구는 ${MOTTO_MAX}자 이내로 적어 주세요.`;
    return;
  }
  if (text === state.motto) {
    els.md.dialog.close();
    return;
  }
  const done = setBusy(els.md.submit, '새기는 중…');
  try {
    await state.store.saveMotto(text);
    state.motto = text;
    els.md.dialog.close();
    renderMotto();
    toast('새 좌우명을 새겼어요.');
  } catch (err) {
    console.error(err);
    els.md.error.textContent = dataErrorMessage(err, '저장하지');
  } finally {
    done();
  }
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
  if (!state.fb) return;
  try {
    await state.fbm.signOut(state.fb);
    toast('로그아웃했어요.');
  } catch (err) {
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
      return '';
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

function dataErrorMessage(err, verb = '처리하지') {
  switch (err?.code) {
    case 'local/storage-unavailable':
      return '이 브라우저에서는 저장소를 쓸 수 없어요. 로그인하거나 다른 브라우저를 이용해 주세요.';
    case 'permission-denied':
      return `권한이 없어 ${verb} 못했어요. 다시 로그인해 보세요. (관리자: firestore.rules 배포 확인)`;
    case 'unauthenticated':
      return '로그인이 만료되었어요. 다시 로그인해 주세요.';
    case 'unavailable':
    case 'deadline-exceeded':
      return `서버에 연결할 수 없어 ${verb} 못했어요. 인터넷 연결을 확인해 주세요.`;
    case 'not-found':
    case 'failed-precondition':
      return `데이터베이스를 찾을 수 없어 ${verb} 못했어요. (관리자: Firebase 콘솔에서 Firestore를 먼저 만들어 주세요)`;
    default:
      return `${verb} 못했어요. 잠시 후 다시 시도해 주세요. (${err?.code || err?.message || '알 수 없는 오류'})`;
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
  els.todayBtn.addEventListener('click', openRecordDialog);
  // 좌우명을 누르면 바로 수정 — 연필 버튼의 클릭도 여기로 전달돼요.
  els.motto.addEventListener('click', openMottoDialog);
  els.historyMore.addEventListener('click', () => {
    state.historyExpanded = !state.historyExpanded;
    renderHistory();
  });

  els.rd.form.addEventListener('submit', submitRecord);
  els.rd.cancel.addEventListener('click', () => els.rd.dialog.close());
  for (const input of [els.rd.hours, els.rd.minutes]) {
    input.addEventListener('input', onTimeInput);
    input.addEventListener('change', normalizeTimeInputs);
    input.addEventListener('focus', () => input.select());
  }
  els.rd.slider.addEventListener('input', onSliderInput);

  els.md.form.addEventListener('submit', submitMotto);
  els.md.cancel.addEventListener('click', () => els.md.dialog.close());
  els.md.input.addEventListener('input', updateMottoCount);
  els.md.reset.addEventListener('click', () => {
    els.md.input.value = DEFAULT_MOTTO;
    updateMottoCount();
    els.md.input.focus();
  });

  els.inapp.open.addEventListener('click', openInExternalBrowser);
  els.inapp.copy.addEventListener('click', copyLink);
  els.inapp.close.addEventListener('click', () => els.inapp.dialog.close());

  // 바깥(어두운 배경)을 누르면 닫기
  for (const dialog of [els.rd.dialog, els.md.dialog, els.inapp.dialog]) {
    let downOnBackdrop = false;
    dialog.addEventListener('pointerdown', (e) => {
      downOnBackdrop = e.target === dialog;
    });
    dialog.addEventListener('click', (e) => {
      if (e.target === dialog && downOnBackdrop) dialog.close();
    });
  }

  bindGridTooltip();

  // 자정이 지나면 '오늘'을 새로 계산
  setInterval(checkDayChange, 30_000);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) checkDayChange();
  });
}

function checkDayChange() {
  const key = todayKey();
  if (key !== state.today) {
    state.today = key;
    renderAll();
  }
}

/* 계급장에 마우스를 올리거나 탭하면 날짜·시간·계급을 보여 줍니다. */

function bindGridTooltip() {
  let lastPointerType = 'mouse';
  let lastPointerDown = 0;
  const target = (e) => e.target.closest?.('.insignia');

  els.grid.addEventListener('pointerdown', (e) => {
    lastPointerType = e.pointerType;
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
    if (performance.now() - lastPointerDown < 600) return;
    const li = target(e);
    if (li) showTooltip(li);
  });
  els.grid.addEventListener('focusout', () => {
    if (lastPointerType !== 'mouse' && performance.now() - lastPointerDown < 600) return;
    hideTooltip();
  });
  els.grid.addEventListener('click', (e) => {
    const li = target(e);
    if (!li || lastPointerType === 'mouse') return;
    if (tooltipTarget === li) hideTooltip();
    else showTooltip(li);
  });
  document.addEventListener('pointerdown', (e) => {
    if (!e.target.closest?.('.insignia')) hideTooltip();
  });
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

function sortedEntries() {
  return [...state.records.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
}

function currentStreak() {
  const day = parseKey(state.today);
  if (!state.records.has(state.today)) day.setDate(day.getDate() - 1);
  let count = 0;
  while (state.records.has(todayKey(day))) {
    count += 1;
    day.setDate(day.getDate() - 1);
  }
  return count;
}

function todayKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseKey(key) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function formatLongDate(key) {
  const d = parseKey(key);
  return `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일 ${WEEK[d.getDay()]}요일`;
}

function formatShortDate(key) {
  const d = parseKey(key);
  const year = d.getFullYear() !== new Date().getFullYear() ? `${d.getFullYear()}년 ` : '';
  return `${year}${d.getMonth() + 1}월 ${d.getDate()}일 (${WEEK[d.getDay()]})`;
}

/** 버튼을 '처리 중' 상태로 바꾸고, 원래대로 되돌리는 함수를 돌려줍니다. */
function setBusy(button, label) {
  const original = button.textContent;
  button.disabled = true;
  button.textContent = label;
  return () => {
    button.disabled = false;
    button.textContent = original;
  };
}

function toast(message, type = 'info') {
  els.toast.textContent = message;
  els.toast.classList.toggle('is-error', type === 'error');
  els.toast.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => els.toast.classList.remove('is-visible'), type === 'error' ? 7000 : 3200);
}

function svgIcon(markup) {
  const template = document.createElement('template');
  template.innerHTML = markup;
  return template.content.firstElementChild;
}

/** 작은 DOM 생성 도우미. 문자열 자식은 텍스트로만 들어갑니다(XSS 안전). */
function h(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value == null || value === false) continue;
    if (key === 'class') node.className = value;
    else if (key === 'dataset') Object.assign(node.dataset, value);
    else if (key.startsWith('on') && typeof value === 'function') node.addEventListener(key.slice(2), value);
    else node.setAttribute(key, value === true ? '' : String(value));
  }
  node.append(...children.flat().filter((child) => child != null && child !== false));
  return node;
}

init();
