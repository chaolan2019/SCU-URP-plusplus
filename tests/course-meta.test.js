import test from 'node:test';
import assert from 'node:assert/strict';
import { courseMetaFromRaw, courseMetaRows } from '../src/features/clean-mode/course-meta.js';

// 站点 ajaxStudentSchedule/callback 里 xkxx 包的课程对象形态
const RAW = {
  id: { coureNumber: '106788020', coureSequenceNumber: '01' },
  courseName: '世界民族问题研究',
  unit: '2',
  coursePropertiesName: '任选',
  courseCategoryName: '通识选修',
  examTypeName: '考查',
  studyModeName: '正常',
  selectCourseStatusName: '选中',
  attendClassTeacher: '励轩',
};

test('courseMetaFromRaw reads the standard site field names', () => {
  const meta = courseMetaFromRaw(RAW);
  assert.equal(meta.code, '106788020');
  assert.equal(meta.sequence, '01');
  assert.equal(meta.credit, 2);
  assert.equal(meta.attribute, '任选');
  assert.equal(meta.category, '通识选修');
  assert.equal(meta.examType, '考查');
  assert.equal(meta.studyMode, '正常');
  assert.equal(meta.status, '选中');
});

test('courseMetaFromRaw falls back to legacy short keys', () => {
  const meta = courseMetaFromRaw({ zkch: '202042010', zkxh: '55', xf: 1, kcsxmc: '必修', kclbmc: '专业必修' });
  assert.equal(meta.code, '202042010');
  assert.equal(meta.sequence, '55');
  assert.equal(meta.credit, 1);
  assert.equal(meta.attribute, '必修');
  assert.equal(meta.category, '专业必修');
});

test('courseMetaFromRaw finds exam type by key pattern when the name drifts', () => {
  const meta = courseMetaFromRaw({ courseName: '大学物理', examModeName: '考试' });
  assert.equal(meta.examType, '考试');
});

test('courseMetaFromRaw tolerates missing and malformed input', () => {
  const meta = courseMetaFromRaw(null);
  assert.equal(meta.code, '');
  assert.equal(meta.credit, 0);
  assert.equal(meta.examType, '');
  const odd = courseMetaFromRaw({ id: 'not-an-object', unit: 'n/a', examType: 42 });
  assert.equal(odd.code, '');
  assert.equal(odd.credit, 0);
  assert.equal(odd.examType, '');
});

test('courseMetaRows keeps fixed order and drops empty values', () => {
  const rows = courseMetaRows(courseMetaFromRaw(RAW));
  assert.deepEqual(rows.map((row) => row[0]), ['学分', '课程号', '课序号', '课程属性', '课程类别', '考试类型', '修读方式', '选课状态']);
  assert.equal(rows[0][1], '2 分');
});

test('courseMetaRows omits credit when it is zero or unknown', () => {
  const rows = courseMetaRows({ code: 'X', credit: 0 });
  assert.deepEqual(rows, [['课程号', 'X']]);
  assert.deepEqual(courseMetaRows(null), []);
});
