import test from 'node:test';
import assert from 'node:assert/strict';
import { breakStatus } from '../public/js/timer.js';

test('쉬는 시간은 정한 시간마다 한 번씩 온다', () => {
  assert.equal(breakStatus(0, 60).count, 0);
  assert.equal(breakStatus(3599.9, 60).count, 0);
  assert.equal(breakStatus(3600, 60).count, 1);
  assert.equal(breakStatus(7199, 60).count, 1);
  assert.equal(breakStatus(7200, 60).count, 2);
  assert.equal(breakStatus(3000, 25).count, 2);
});

test('다음 쉬는 시간까지 남은 시간', () => {
  assert.equal(breakStatus(0, 60).left, 3600);
  assert.equal(breakStatus(753, 60).left, 2847);
  assert.equal(breakStatus(3600, 60).left, 3600);
  assert.equal(breakStatus(3660, 60).late, 60);
  assert.equal(breakStatus(-5, 60).count, 0); // 기기 시계가 조금 달라도 문제없게
});
