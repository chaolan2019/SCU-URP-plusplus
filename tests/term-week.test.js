import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceWeek,
  isWithinTerm,
  mondayOf,
  parseIsoDate,
  toIsoDate,
  weekFromTermStart,
} from '../src/core/term-week.js';

// 2026-2027 秋季学期：2026-08-31 为第一教学周周一，共 20 周（calendar/calendar.json）
const AUTUMN_START = '2026-08-31';

test('weekFromTermStart counts the start week as week 1', () => {
  assert.equal(weekFromTermStart(AUTUMN_START, '2026-08-31'), 1);
  assert.equal(weekFromTermStart(AUTUMN_START, '2026-09-06'), 1);
  assert.equal(weekFromTermStart(AUTUMN_START, '2026-09-07'), 2);
});

test('weekFromTermStart matches the calendar timeline for the reported date', () => {
  // 用户报告：校历时间线显示第 14 周，清爽模式显示第 11 周
  assert.equal(weekFromTermStart(AUTUMN_START, '2026-11-30'), 14);
  assert.equal(weekFromTermStart(AUTUMN_START, '2026-11-09'), 11);
});

test('weekFromTermStart returns 0 before the term starts', () => {
  assert.equal(weekFromTermStart(AUTUMN_START, '2026-08-24'), 0);
  assert.equal(weekFromTermStart('', '2026-11-30'), 0);
});

test('advanceWeek moves a stale cached week forward by elapsed weeks', () => {
  // 11 月 9 日观测到第 11 周，11 月 30 日应推进到第 14 周
  assert.equal(advanceWeek(11, '2026-11-09', '2026-11-30'), 14);
  // 同周内不变
  assert.equal(advanceWeek(11, '2026-11-09', '2026-11-11'), 11);
  // 跨到下一周
  assert.equal(advanceWeek(11, '2026-11-09', '2026-11-16'), 12);
});

test('advanceWeek never returns less than week 1 and rejects invalid input', () => {
  assert.equal(advanceWeek(0, '2026-11-09', '2026-11-30'), 0);
  assert.equal(advanceWeek(3, '2026-11-30', '2026-11-02'), 1);
  assert.equal(advanceWeek(3, '', '2026-11-30'), 0);
});

test('mondayOf and toIsoDate work on week boundaries', () => {
  assert.equal(toIsoDate(mondayOf('2026-11-30')), '2026-11-30');
  assert.equal(toIsoDate(mondayOf('2026-12-06')), '2026-11-30');
  assert.equal(toIsoDate(mondayOf('2026-08-31')), '2026-08-31');
});

test('parseIsoDate accepts date objects and rejects garbage', () => {
  const date = new Date(2026, 10, 30);
  assert.equal(toIsoDate(parseIsoDate(date)), '2026-11-30');
  assert.equal(parseIsoDate('not-a-date'), null);
  assert.equal(parseIsoDate(''), null);
});

test('isWithinTerm covers the configured week range only', () => {
  assert.equal(isWithinTerm(AUTUMN_START, 20, '2026-11-30'), true);
  assert.equal(isWithinTerm(AUTUMN_START, 20, '2026-08-30'), false);
  assert.equal(isWithinTerm(AUTUMN_START, 20, '2027-01-18'), false);
});
