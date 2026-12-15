import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSeatUrl,
  buildTimeFilterSlots,
  collectWhenResponses,
  mergeCourseListResponses,
  normalizeSeatValue,
  parseViewXkCountArgs,
} from '../src/features/course-select/index.js';

test('buildTimeFilterSlots maps selected and pending courses to day_period cells', () => {
  const slots = buildTimeFilterSlots({
    yxkc: [{
      courseName: '世界民族问题研究',
      id: { coureSequenceNumber: '01' },
      timeAndPlaceList: [{ classDay: 1, classSessions: 1, continuingSession: 2 }],
    }],
    bxkc: [JSON.stringify({
      kcm: '通识自然课',
      kxh: '02',
      sjdd: [{ skxq: 2, skjc: 3, cxjc: 2 }],
    })],
  });
  assert.deepEqual(slots.get('1_1'), { selected: ['世界民族问题研究'], pending: [] });
  assert.deepEqual(slots.get('1_2'), { selected: ['世界民族问题研究'], pending: [] });
  assert.deepEqual(slots.get('2_3'), { selected: [], pending: ['通识自然课'] });
  assert.deepEqual(slots.get('2_4'), { selected: [], pending: ['通识自然课'] });
  assert.equal(slots.has('3_1'), false);

  const planSlots = buildTimeFilterSlots({
    bxkc: [JSON.stringify({
      courseNum: '106000000',
      classNum: '01',
      termCode: '2025-2026-2-1',
      kcm: '通识自然课',
      kcsjddlist: [{ skxq: 4, skjc: 5, cxjc: 2 }],
    })],
  });
  assert.deepEqual(planSlots.get('4_5'), { selected: [], pending: ['通识自然课'] });
  assert.deepEqual(planSlots.get('4_6'), { selected: [], pending: ['通识自然课'] });
});

test('buildTimeFilterSlots tolerates missing or malformed records', () => {
  const slots = buildTimeFilterSlots({
    yxkc: 'not-an-array',
    bxkc: ['not-json', null, { kcm: '无时间课程' }],
  });
  assert.equal(slots.size, 0);
});

test('viewXkCount arguments produce the site endpoint URL', () => {
  const onclick = 'viewXkCount("2025-2026-2-1","101023020","01", this);';
  assert.deepEqual(parseViewXkCountArgs(onclick), {
    zxjxjhh: '2025-2026-2-1', kch: '101023020', kxh: '01',
  });
  assert.equal(parseViewXkCountArgs('void(0)'), null);
  assert.equal(
    buildSeatUrl({ zxjxjhh: '2025-2026-2-1', kch: '101023020', kxh: '01' }),
    '/student/courseSelect/selectCourse/viewXkCount/2025-2026-2-1/101023020/01',
  );
});

test('seat response is normalized to a plain selected count', () => {
  assert.equal(normalizeSeatValue('433'), '433');
  assert.equal(normalizeSeatValue(' 0 '), '0');
  assert.equal(normalizeSeatValue('"87"'), '87');
  assert.equal(normalizeSeatValue('<html>error</html>'), '');
  assert.equal(normalizeSeatValue(''), '');
});

test('mergeCourseListResponses combines modules without duplicates', () => {
  const merged = mergeCourseListResponses([
    {
      rwfalist: [
        { courseNum: 'A', classNum: '01', termCode: '2025-2026-2-1', kcm: '人文课' },
        { courseNum: 'B', classNum: '01', termCode: '2025-2026-2-1', kcm: '自然课' },
      ],
      kylMap: { A_01_2025: 1 },
      yxkclist: '[{"courseName":"已选课"}]',
      kchlist: ['A'],
    },
    {
      rwfalist: [
        { courseNum: 'B', classNum: '01', termCode: '2025-2026-2-1', kcm: '自然课' },
        { courseNum: 'C', classNum: '02', termCode: '2025-2026-2-1', kcm: '生命课' },
      ],
      kylMap: { C_02_2025: 2 },
      yxkclist: '[{"courseName":"已选课"}]',
      kchlist: ['A'],
    },
  ]);
  assert.deepEqual(merged.rwfalist.map((item) => item.courseNum), ['A', 'B', 'C']);
  assert.deepEqual(merged.kylMap, { A_01_2025: 1, C_02_2025: 2 });
  assert.equal(merged.yxkclist, '[{"courseName":"已选课"}]');
  assert.deepEqual(merged.kchlist, ['A']);

  const free = mergeCourseListResponses([
    { rwRxkZlList: [{ kch: 'X', kxh: '01', zxjxjhh: 'T', kcm: '课X' }], kchlist: [], yxkclist: '' },
    { rwRxkZlList: [{ kch: 'X', kxh: '01', zxjxjhh: 'T', kcm: '课X' }, { kch: 'Y', kxh: '02', zxjxjhh: 'T', kcm: '课Y' }], kchlist: ['X'], yxkclist: '[{"courseName":"课X"}]' },
  ]);
  assert.deepEqual(free.rwRxkZlList.map((item) => item.kch), ['X', 'Y']);
  assert.deepEqual(free.kchlist, ['X']);
  assert.equal(free.yxkclist, '[{"courseName":"课X"}]');
});

test('collectWhenResponses supports both jQuery.when argument shapes', () => {
  const first = { rwfalist: [{ courseNum: 'A' }] };
  const second = { rwfalist: [{ courseNum: 'B' }] };
  assert.deepEqual(
    collectWhenResponses([[first, 'success', {}], [second, 'success', {}]], 2),
    [first, second],
  );
  assert.deepEqual(
    collectWhenResponses([first, 'success', {}, second, 'success', {}], 2),
    [first, second],
  );
});
