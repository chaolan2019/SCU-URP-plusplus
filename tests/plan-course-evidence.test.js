import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCourseUniverse,
  isActiveCourseStatus,
  isBlankRestriction,
  normalizeCollegeName,
  parseSchoolCatalog,
  parseStudentCollege,
  parseTermOptions,
  parseTermSchedule,
} from '../src/features/plan-enhance/plan-course-evidence.js';

test('parseTermOptions reads unique semester values from the history selector', () => {
  const html = '<option value="2026-2027-2-1">春</option><option value="2025-2026-1-1">秋</option><option value="no">x</option><option value="2026-2027-2-1">dup</option>';
  assert.deepEqual(parseTermOptions(html), ['2026-2027-2-1', '2025-2026-1-1']);
});

test('parseTermSchedule keeps only the main plan and preserves category and restriction', () => {
  const raw = {
    xkxx: [{
      a: {
        id: { coureNumber: '101954020', coureSequenceNumber: '01' },
        courseName: '百年设计经典作品赏析', unit: 2, courseCategoryName: '通识模块-人文与艺术', coursePropertiesName: '任选',
        restrictedCondition: '允许修读类型 主修', selectCourseStatusName: '选中', programPlanNumber: '202503250927',
      },
      b: {
        id: { coureNumber: '303603020', coureSequenceNumber: '01' },
        courseName: '微专业课程', unit: 2, programPlanNumber: '202503250746',
      },
    }],
  };
  const rows = parseTermSchedule(raw, '202503250927');
  assert.deepEqual(rows, [{
    code: '101954020', sequence: '01', name: '百年设计经典作品赏析', credit: 2,
    category: '通识模块-人文与艺术', attribute: '任选', restriction: '允许修读类型 主修', status: '选中', college: '',
    term: '202503250927', planNumber: '202503250927',
  }]);
});

test('parseSchoolCatalog exposes opening college, restriction and category', () => {
  const raw = JSON.stringify([{ kch: '106788020', kxh: '01', kcm: '世界民族问题研究', xf: 2, kkxsjc: '计算机学院', kkxsh: '304', xkxzsm: ';', kclbmc2: '跨学科交叉课程' }]);
  assert.deepEqual(parseSchoolCatalog(raw), [{
    code: '106788020', sequence: '01', name: '世界民族问题研究', credit: 2,
    college: '计算机学院', collegeCode: '304', restriction: ';', category: '', category2: '跨学科交叉课程', term: '',
  }]);
  assert.deepEqual(parseSchoolCatalog('[]'), []);
});

test('student college and blank restrictions support the actual page values', () => {
  assert.deepEqual(parseStudentCollege('var a=[{"xsh":"303","xsm":"电气工程学院"}];'), { code: '303', name: '电气工程学院' });
  assert.equal(normalizeCollegeName('电气工程学院'), normalizeCollegeName('电气学院'));
  assert.equal(normalizeCollegeName('计算机学院（软件学院）'), '计算机');
  assert.equal(isBlankRestriction(''), true);
  assert.equal(isBlankRestriction(' ; \r\n'), true);
  assert.equal(isBlankRestriction('允许修读类型 主修'), false);
  assert.equal(isActiveCourseStatus('抽中'), true);
  assert.equal(isActiveCourseStatus('置入'), true);
  assert.equal(isActiveCourseStatus('未抽中'), false);
});

test('buildCourseUniverse merges passed, current and historical metadata by course code', () => {
  const courses = buildCourseUniverse({
    passedCourses: [{ code: '101954020', name: '百年设计经典作品赏析', credit: 2, attr: '任选' }],
    currentCourses: [{ code: '305818020', name: '创造美好生活', credit: 2, category: '通识模块-人文与艺术', status: '抽中' }],
    termCourses: [
      { code: '101954020', name: '', credit: 2, category: '通识模块-人文与艺术', restriction: '允许修读类型 主修', planNumber: '202503250927' },
      { code: '999005020', name: '中华文化（历史篇）', credit: 2, category: '通识教育先导课程', planNumber: '202503250927' },
      { code: '888888888', name: '别的方案课程', credit: 2, planNumber: 'other' },
    ],
    catalog: [{ code: '305818020', sequence: '01', college: '艺术学院', restriction: '', category2: '美育课程' }],
    planCode: '202503250927',
  });
  const byCode = Object.fromEntries(courses.map((course) => [course.code, course]));
  assert.equal(byCode['101954020'].passed, true);
  assert.equal(byCode['101954020'].category, '通识模块-人文与艺术');
  assert.equal(byCode['101954020'].attribute, '任选');
  assert.equal(byCode['305818020'].inProgress, true);
  assert.equal(byCode['305818020'].college, '艺术学院');
  assert.equal(byCode['888888888'], undefined);
});
