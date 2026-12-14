import assert from 'node:assert/strict';
import test from 'node:test';
import { hexToRgb, isNightTime } from '../src/utils/color.js';

test('颜色与夜间模式按本地分钟判断，起止边界、当日和跨午夜一致', () => {
  assert.equal(hexToRgb('#00aBff'), '0, 171, 255');
  const times = ['00:00', '06:59', '07:00', '21:59', '22:00', '23:59'];
  assert.deepEqual(times.map((time) => isNightTime(time, '22:00', '07:00')), [true, true, false, false, true, true]);
  assert.deepEqual(times.map((time) => isNightTime(time, '07:00', '22:00')), [false, false, true, true, false, false]);
});
