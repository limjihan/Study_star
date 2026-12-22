// 실행: node --test
import test from 'node:test';
import assert from 'node:assert/strict';
import * as core from '../public/js/core.js';

const { applyOp, applyOps, emptyState, splitByDay, rankUp } = core;
const at = (text) => new Date(text).getTime();
const day = (s, p = {}) => ({ s, p });
const base = (extra = {}) => ({ ...emptyState(), categories: ['수학', '영어'], ...extra });
const start = (id, time, cat = '수학') => ({ t: 'start', id, cat, at: at(time) });
const stop = (id, from, to, cat = '수학') => ({ t: 'stop', id, cat, adds: splitByDay(at(from), at(to)) });

test('타이머를 멈추면 전체 시간과 카테고리 시간이 함께 늘어난다', () => {
  const s = applyOps(base({ days: { '2026-12-22': day(1800, { 영어: 600 }) } }), [
    start('a', '2026-12-22T14:00:00'),
    stop('a', '2026-12-22T14:00:00', '2026-12-22T15:30:20'),
  ]);
  assert.equal(s.timer, null);
  assert.deepEqual(s.days['2026-12-22'], day(1800 + 5420, { 영어: 600, 수학: 5420 }));
});

test('타이머가 도는 동안에는 기록(계급)이 바뀌지 않는다', () => {
  const s = applyOp(base(), start('a', '2026-12-22T01:00:00'));
  assert.deepEqual(s.days, {});
  assert.equal(s.timer.cat, '수학');
});

test('자정을 넘기면 날짜별로 나뉘고 합계가 맞는다', () => {
  const adds = splitByDay(at('2026-12-22T23:10:00.700'), at('2026-12-23T00:40:00.300'));
  assert.deepEqual(adds.map((a) => a.date), ['2026-12-22', '2026-12-23']);
  assert.equal(adds[0].s + adds[1].s, 5399);
  assert.equal(adds[0].s, 2999);
});

test('같은 작업을 다시 적용해도 시간이 두 번 더해지지 않는다', () => {
  const ops = [start('a', '2026-12-22T10:00:00'), stop('a', '2026-12-22T10:00:00', '2026-12-22T11:00:00')];
  const once = applyOps(base(), ops);
  assert.deepEqual(applyOps(once, ops), once);
  assert.deepEqual(applyOps(once, [ops[1]]), once);
});

test('다른 기기에서 먼저 멈춘 타이머는 무시한다', () => {
  const s = applyOps(base({ timer: { id: 'a', cat: '수학', at: at('2026-12-22T10:00:00') } }), [
    stop('a', '2026-12-22T10:00:00', '2026-12-22T11:00:00'),
    stop('a', '2026-12-22T10:00:00', '2026-12-22T12:00:00'),
  ]);
  assert.equal(s.days['2026-12-22'].s, 3600);
});

test('두 기기에서 겹쳐 시작하면 겹친 시간은 한 번만 센다 (어느 쪽이 먼저 저장되든)', () => {
  const phone = start('phone', '2026-12-22T14:00:00', '영어');
  const pc = start('pc', '2026-12-22T14:30:00', '수학');
  for (const order of [[phone, pc], [pc, phone]]) {
    const s = applyOps(base(), order);
    assert.equal(s.timer.id, 'pc');
    assert.deepEqual(s.days['2026-12-22'], day(1800, { 영어: 1800 }));
    // 오프라인이던 휴대폰의 '멈춤'이 뒤늦게 와도 더해지지 않는다
    assert.deepEqual(applyOp(s, stop('phone', '2026-12-22T14:00:00', '2026-12-22T15:00:00', '영어')), s);
  }
});

test('카테고리를 지우면 전체 시간은 그대로이고 카테고리만 사라진다', () => {
  const s = applyOp(base({ days: { '2026-12-22': day(7200, { 수학: 3600, 영어: 1800 }) } }), { t: 'catDel', name: '수학' });
  assert.deepEqual(s.categories, ['영어']);
  assert.equal(s.days['2026-12-22'].s, 7200);
  assert.equal(core.restSeconds(s.days['2026-12-22'], s.categories), 5400);
});

test('재는 중인 카테고리를 지우면 전체 시간으로만 더해진다', () => {
  const s = applyOps(base(), [
    start('a', '2026-12-22T10:00:00'),
    { t: 'catDel', name: '수학' },
    stop('a', '2026-12-22T10:00:00', '2026-12-22T11:00:00'),
  ]);
  assert.deepEqual(s.days['2026-12-22'], day(3600));
});

test('직접 입력은 바꾼 항목만 고치고 나머지는 지킨다', () => {
  const s0 = base({ days: { '2026-12-22': day(6000, { 수학: 3000, 영어: 1000 }) } });
  const s1 = applyOp(s0, { t: 'set', date: '2026-12-22', p: { 수학: 3600 } });
  assert.deepEqual(s1.days['2026-12-22'], day(6600, { 수학: 3600, 영어: 1000 }));
  const s2 = applyOp(s1, { t: 'set', date: '2026-12-22', p: { '': 0 } });
  assert.deepEqual(s2.days['2026-12-22'], day(4600, { 수학: 3600, 영어: 1000 }));
  const s3 = applyOp(emptyState(), { t: 'set', date: '2026-12-22', p: { '': 5400 } });
  assert.deepEqual(s3.days['2026-12-22'], day(5400));
});

test('하루는 24시간을 넘지 않고, 1분이 안 되면 기록을 만들지 않는다', () => {
  const full = applyOps(base({ days: { '2026-12-22': day(86000) } }), [{ t: 'stop', id: 'a', cat: '수학', adds: [{ date: '2026-12-22', s: 4000 }] }]);
  assert.deepEqual(full.days['2026-12-22'], day(86400, { 수학: 400 }));
  const tiny = applyOps(base(), [{ t: 'stop', id: 'b', cat: '수학', adds: [{ date: '2026-12-22', s: 40 }] }]);
  assert.deepEqual(tiny.days, {});
});

test('계급 상승 판정: 경계는 이상~미만, 병장은 상승이 아니다', () => {
  assert.equal(rankUp(undefined, day(59 * 60 + 59)), null);
  assert.deepEqual([rankUp(undefined, day(3600)).from.name, rankUp(undefined, day(3600)).to.name], ['병장', '하사']);
  assert.equal(rankUp(day(3600), day(5399)), null);
  assert.equal(rankUp(day(3600), day(5400)).to.name, '중사');
  assert.equal(rankUp(day(5400), day(21600)).to.name, '대장');
  assert.equal(rankUp(day(21600), day(3600)), null);
  assert.equal(rankUp(day(3600), undefined), null);
});

test('로그인 전 기록은 계정 기록에 더해지고, 두 번 더해지지 않는다', () => {
  const account = base({ days: { '2026-12-21': day(3600), '2026-12-22': day(600, { 영어: 600 }) } });
  const op = { t: 'merge', id: 'm1', days: { '2026-12-20': day(1200), '2026-12-22': day(900, { 수학: 300 }) } };
  const s = applyOp(account, op);
  assert.deepEqual(s.days, { '2026-12-20': day(1200), '2026-12-21': day(3600), '2026-12-22': day(1500, { 영어: 600, 수학: 300 }) });
  assert.deepEqual(applyOp(s, op), s);
});

test('Firestore 문서로 바꿨다가 되돌려도 같고, 예전 문서도 읽힌다', () => {
  for (const d of [day(3600), day(3725), day(7265, { 수학: 65, 영어: 3600 })]) {
    assert.deepEqual(core.decodeDay(core.encodeDay('2026-12-22', d)), d);
  }
  assert.deepEqual(core.encodeDay('2026-12-22', day(5400)), { date: '2026-12-22', minutes: 90 });
  assert.deepEqual(core.decodeDay({ date: '2026-12-22', minutes: 95 }), day(5700));
  assert.deepEqual(core.decodeDay({ minutes: 95, seconds: 60 }), day(5700)); // 서로 안 맞으면 분을 믿는다
  assert.equal(core.decodeDay({ minutes: 0 }), null);
  assert.equal(core.decodeDay({}), null);
});

test('서버에서 먼저 읽어야 할 날짜를 정확히 알려 준다', () => {
  const user = base({ timer: { id: 'old', cat: null, at: at('2026-12-21T23:30:00') } });
  const dates = core.datesTouched(user, [start('new', '2026-12-22T00:10:00'), { t: 'del', date: '2026-12-01' }]);
  assert.deepEqual(dates.sort(), ['2026-12-01', '2026-12-21', '2026-12-22']);
});

test('망가진 데이터나 이상한 이름도 안전하게 정리한다', () => {
  assert.deepEqual(core.normalizeState(null), emptyState());
  assert.deepEqual(core.normalizeState({ days: { x: {}, '2026-12-22': { s: 'a' } }, timer: { id: 3 }, categories: 'no', done: {} }), emptyState());
  assert.equal(core.cleanCategoryName('  __수학   1__ '), '수학 1');
  assert.equal(core.cleanCategoryName('가'.repeat(50)).length, 20);
  assert.equal(core.cleanCategoryName('   '), '');
  let s = applyOps(emptyState(), [{ t: 'catAdd', name: 'constructor' }, { t: 'set', date: '2026-12-22', p: { '': 600 } }]);
  assert.deepEqual(s.days['2026-12-22'], day(600));
  s = applyOp(s, { t: 'stop', id: 'z', cat: 'constructor', adds: [{ date: '2026-12-22', s: 60 }] });
  assert.deepEqual(s.days['2026-12-22'], day(660, { constructor: 60 }));
});

test('적용한 뒤에도 원래 상태는 바뀌지 않는다', () => {
  const s = base({ days: { '2026-12-22': day(600, { 수학: 600 }) } });
  const copy = structuredClone(s);
  applyOps(s, [start('a', '2026-12-22T10:00:00'), stop('a', '2026-12-22T10:00:00', '2026-12-22T11:00:00'), { t: 'catDel', name: '수학' }, { t: 'del', date: '2026-12-22' }]);
  assert.deepEqual(s, copy);
});
