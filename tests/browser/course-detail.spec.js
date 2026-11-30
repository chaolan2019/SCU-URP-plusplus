import { expect, test } from '@playwright/test';
import { loadUrpFixture } from './support/urp-fixture.js';

// 清爽模式课程详情：学分/课程号/课序号/课程属性/课程类别/考试类型/修读方式/选课状态
const schedulePayload = {
  xkxx: [
    {
      k1: {
        id: { coureNumber: '106788020', coureSequenceNumber: '01' },
        courseName: '世界民族问题研究',
        unit: '2',
        coursePropertiesName: '任选',
        courseCategoryName: '通识选修',
        examTypeName: '考查',
        studyModeName: '正常',
        selectCourseStatusName: '选中',
        attendClassTeacher: '励轩',
        timeAndPlaceList: [
          {
            classDay: '1',
            classSessions: '3',
            continuingSession: '2',
            weekDescription: '1-8周',
            classWeek: '111111110000000000000000',
            campusName: '江安',
            teachingBuildingName: '综合楼C座',
            classroomName: 'C207',
          },
        ],
      },
    },
  ],
  jcsjbs: [],
};

// 旧版本缓存：有数据但课程对象没有详情字段，且不带数据结构版本号
const staleCache = {
  v: '2.0.10',
  ts: Date.now(),
  data: {
    courses: [{
      name: '旧缓存课程', teacher: '旧教师', place: '旧地点', week: '1-8周',
      classWeek: '111111110000000000000000', day: 1, section: 1, span: 1, thisWeek: true, color: '#3B82F6',
    }],
    rawOk: true,
    error: '',
  },
};

async function installScheduleMock(page, payload) {
  await page.evaluate(({ data }) => {
    window.GM_xmlhttpRequest = (options) => {
      const url = String((options && options.url) || '');
      if (typeof options.onload !== 'function') return;
      if (/ajaxStudentSchedule\/callback/.test(url)) {
        options.onload({ status: 200, responseText: JSON.stringify(data) });
        return;
      }
      options.onload({ status: 200, responseText: '{}' });
    };
  }, { data: payload });
}

async function openFirstCourseDetail(page) {
  await page.evaluate(() => document.getElementById('urppp-nav-clean').click());
  await page.waitForSelector('#urppp-clean-root .uc-lesson', { timeout: 20_000 });
  await page.evaluate(() => document.querySelector('#urppp-clean-root .uc-lesson').click());
  await expect(page.locator('.uc-cd-fields')).toHaveCount(1);
}

test('course detail shows credit, course code and exam type', async ({ page }) => {
  await loadUrpFixture(page, { fixture: 'home' });
  await installScheduleMock(page, schedulePayload);
  await openFirstCourseDetail(page);

  const fields = page.locator('.uc-cd-fields');
  await expect(fields).toContainText('106788020');
  await expect(fields).toContainText('2 分');
  await expect(fields).toContainText('任选');
  await expect(fields).toContainText('通识选修');
  await expect(fields).toContainText('考查');
  await expect(fields).toContainText('正常');
  await expect(fields).toContainText('选中');
});

test('stale clean cache without schema version is discarded so new fields appear', async ({ page }) => {
  await loadUrpFixture(page, {
    fixture: 'home',
    values: { urppp_clean_cache_schedule: staleCache },
  });
  await installScheduleMock(page, schedulePayload);
  await openFirstCourseDetail(page);

  // 旧缓存课程没有详情字段；能看到课程号说明缓存已作废、用的是新拉到的数据
  await expect(page.locator('.uc-cd-fields')).toContainText('106788020');
  await expect(page.locator('.uc-cd-name').first()).not.toHaveText('旧缓存课程');
});
