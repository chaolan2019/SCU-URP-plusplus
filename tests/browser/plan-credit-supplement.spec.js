import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { loadUrpFixture } from './support/urp-fixture.js';

const meiyuJson = readFileSync(new URL('../../data/meiyu-courses.json', import.meta.url), 'utf8');

const origin = 'http://zhjw.scu.edu.cn:8080';
const planPath = '/student/integratedQuery/planCompletion/getPyfaIndex/202503250927';
const planCode = '202503250927';

const currentSchedule = {
  jcsjbs: [],
  xkxx: [{
    current: {
      id: { coureNumber: '305818020', coureSequenceNumber: '01' },
      courseName: '创造美好生活：人类艺术与设计纵览', unit: 2, coursePropertiesName: '任选',
      courseCategoryName: '通识模块-人文与艺术', selectCourseStatusName: '抽中',
      programPlanNumber: planCode,
      timeAndPlaceList: [{
        classDay: 1, classSessions: 3, continuingSession: 2, weekDescription: '1-8周',
        classWeek: '111111110000000000000000', campusName: '江安', teachingBuildingName: '综合楼', classroomName: '101',
      }],
    },
  }],
};
const historySchedule = {
  jcsjbs: [],
  xkxx: [{
    history: {
      id: { coureNumber: '101954020', coureSequenceNumber: '01' },
      courseName: '百年设计经典作品赏析', unit: 2, coursePropertiesName: '任选',
      courseCategoryName: '通识模块-人文与艺术', restrictedCondition: '允许修读类型 主修',
      selectCourseStatusName: '选中', programPlanNumber: planCode,
    },
    general: {
      id: { coureNumber: '106000000', coureSequenceNumber: '01' },
      courseName: '通识自然课', unit: 2, coursePropertiesName: '任选',
      courseCategoryName: '通识模块-自然与科技', restrictedCondition: '',
      selectCourseStatusName: '选中', programPlanNumber: planCode,
    },
    cross: {
      id: { coureNumber: '106788020', coureSequenceNumber: '01' },
      courseName: '世界民族问题研究', unit: 2, coursePropertiesName: '任选',
      courseCategoryName: '', restrictedCondition: '',
      selectCourseStatusName: '选中', programPlanNumber: planCode,
    },
    leaf: {
      id: { coureNumber: '999005020', coureSequenceNumber: '01' },
      courseName: '中华文化（历史篇）', unit: 2, coursePropertiesName: '必修',
      courseCategoryName: '通识教育先导课程', restrictedCondition: '允许修读类型 主修',
      selectCourseStatusName: '选中', programPlanNumber: planCode,
    },
  }],
};
const passingScores = {
  lnList: [{
    cjlx: '2025-2026学年春',
    cjList: [
      { id: { courseNumber: '101954020', coureSequenceNumber: '01' }, courseName: '百年设计经典作品赏析', credit: 2, cj: '94', courseAttributeName: '任选', gradePointScore: 4.0 },
      { id: { courseNumber: '999005020', coureSequenceNumber: '01' }, courseName: '中华文化（历史篇）', credit: 2, cj: '94', courseAttributeName: '必修', gradePointScore: 4.0 },
      { id: { courseNumber: '106000000', coureSequenceNumber: '01' }, courseName: '通识自然课', credit: 2, cj: '90', courseAttributeName: '任选', gradePointScore: 4.0 },
      { id: { courseNumber: '106788020', coureSequenceNumber: '01' }, courseName: '世界民族问题研究', credit: 2, cj: '91', courseAttributeName: '任选', gradePointScore: 4.0 },
      { id: { courseNumber: '910006010', coureSequenceNumber: '01' }, courseName: '职业生涯导航', credit: 1, cj: '88', courseAttributeName: '必修', gradePointScore: 3.7 },
    ],
  }],
};
const catalog = {
  rwXarxkZlList: [
    { kch: '106788020', kxh: '01', kcm: '世界民族问题研究', xf: 2, kkxsjc: '计算机学院', kkxsh: '304', xkxzsm: ';', kclbmc: '', kclbmc2: '' },
    { kch: '101954020', kxh: '01', kcm: '百年设计经典作品赏析', xf: 2, kkxsjc: '艺术学院', kkxsh: '101', xkxzsm: ';', kclbmc: '', kclbmc2: '美育课程' },
  ],
};

async function installPlanMocks(page) {
  await page.evaluate(({ currentSchedule, historySchedule, passingScores, catalog, planCode, meiyuJson }) => {
    window.GM_xmlhttpRequest = (options) => {
      const url = String(options && options.url || '');
      const data = String(options && options.data || '');
      const respond = (status, responseText) => {
        if (typeof options.onload === 'function') options.onload({ status, responseText });
      };
      if (/meiyu-courses\.json/.test(url)) {
        respond(200, meiyuJson);
        return;
      }
      if (/courseSelect\/thisSemesterCurriculum\/ajaxStudentSchedule\/callback/.test(url)) {
        const isHistory = /POST/i.test(String(options.method || 'GET')) && /planCode=/.test(data);
        respond(200, JSON.stringify(isHistory ? historySchedule : currentSchedule));
        return;
      }
      if (/scoreQuery\/[^/]+\/allPassingScores\/callback/.test(url) || /scoreQuery\/allPassingScores\/callback/.test(url)) {
        respond(200, JSON.stringify(passingScores));
        return;
      }
      if (/scoreQuery\/[^/]+\/allPassingScores\/index/.test(url) || /scoreQuery\/allPassingScores\/index/.test(url)) {
        respond(200, '<html><body><script>var url="/student/integratedQuery/scoreQuery/mock/allPassingScores/callback";</script></body></html>');
        return;
      }
      if (/scoreQuery\/[^/]+\/schemeScores\/callback/.test(url) || /scoreQuery\/schemeScores\/callback/.test(url)) {
        respond(200, JSON.stringify({ lnList: [] }));
        return;
      }
      if (/scoreQuery\/[^/]+\/schemeScores\/index/.test(url) || /scoreQuery\/schemeScores\/index/.test(url)) {
        respond(200, '<html><body><script>var url="/student/integratedQuery/scoreQuery/mock/schemeScores/callback";</script></body></html>');
        return;
      }
      if (/calendarSemesterCurriculum\/index/.test(url)) {
        respond(200, '<select id="planCode"><option value="2025-2026-2-1">春</option></select>');
        return;
      }
      if (/schoolCourse\/courseList/.test(url)) {
        respond(200, JSON.stringify(catalog));
        return;
      }
      if (/courseSelect\/courseSelect\/index/.test(url)) {
        respond(200, `<script>var pyfaList=[{"xsh":"303","xsm":"电气工程学院"}];</script>`);
        return;
      }
      respond(404, '');
    };
  }, { currentSchedule, historySchedule, passingScores, catalog, planCode, meiyuJson });
}

test('plan credit board shows local courses in plan groups and routes meiyu overflow to general', async ({ page }) => {
  const fixture = await loadUrpFixture(page, {
    fixture: 'plan-credit',
    url: origin + planPath,
    beforeUserscript: installPlanMocks,
  });
  const board = page.locator('#urppp-plan-credit-board');
  await expect(board).toBeVisible({ timeout: 15000 });
  const card = (name) => page.locator('.urppp-pb-card').filter({ has: page.locator('[data-pb-group-name="' + name + '"]') });
  const meiyu = card('美育');
  const general = card('通识教育核心课程');
  const cross = card('跨学科专业教育');
  const innovation = card('创新创业教育');
  const intro = card('通识先导课（5选1）');
  const tree = page.locator('#treeDemo');

  await expect(board.locator('.urppp-pb-local')).toHaveCount(0);
  await expect(board.locator('.urppp-pb-add')).toHaveCount(0);
  await expect(meiyu).toContainText('已通过 2 / 2');
  await expect(meiyu).toContainText('本地识别 +2');
  await expect(general).toContainText('已通过 4 / 9');
  await expect(general).toContainText('在修 +2');
  await expect(cross).toContainText('缺 2 学分');
  await expect(intro).toContainText('已达标');
  await expect(intro).not.toContainText('必修未修');

  await expect(tree.locator('[data-pb-local-course="101954020"]')).toHaveCount(1);
  await expect(tree.locator('#treeDemo_9 [data-pb-local-course="101954020"]')).toHaveCount(1);
  await expect(tree.locator('#treeDemo_9 [data-pb-local-course="305818020"]')).toHaveCount(0);
  await expect(tree.locator('#treeDemo_7 [data-pb-local-course="305818020"]')).toHaveCount(1);
  await expect(tree.locator('#treeDemo_7 [data-pb-local-course="106000000"]')).toHaveCount(1);
  await expect(tree.locator('#treeDemo_11 [data-pb-local-course="106788020"]')).toHaveCount(1);
  await expect(tree.locator('li[data-urppp-local="1"]')).toHaveCount(5);

  const unplaced = page.locator('#urppp-plan-unplaced-group');
  await expect(unplaced).toContainText('未在培养方案内的课程');
  await expect(unplaced).toContainText('1 门');
  await expect(unplaced.locator('[data-pb-local-course="910006010"]')).toContainText('必修');
  await expect(unplaced.locator('[data-pb-local-course="910006010"]')).toContainText('未归类');
  await expect(unplaced.locator('[data-pb-classify="910006010"]')).toBeVisible();

  await unplaced.locator('[data-pb-classify="910006010"]').selectOption('innovation');
  await expect(innovation).toContainText('已通过 1 / 4');
  await expect(innovation).toContainText('本地识别 +1');
  await expect(tree.locator('#treeDemo_10 [data-pb-local-course="910006010"]')).toHaveCount(1);
  await expect(page.locator('#urppp-plan-unplaced-group')).toContainText('暂无未在培养方案内的课程');

  await board.locator('[data-pb-reset]').click();
  await expect(page.locator('#urppp-plan-unplaced-group [data-pb-local-course="910006010"]')).toHaveCount(1);

  await tree.locator('[data-pb-local-course="101954020"] .urppp-local-remove').click();
  await expect(meiyu).toContainText('缺 2 学分');
  await expect(tree.locator('#treeDemo_9 [data-pb-local-course="305818020"]')).toHaveCount(1);
  await expect(tree.locator('#treeDemo_7 [data-pb-local-course="305818020"]')).toHaveCount(0);
  await expect(page.locator('#urppp-plan-unplaced-group [data-pb-local-course="101954020"]')).toHaveCount(1);
  await expect(page.locator('#urppp-plan-unplaced-group [data-pb-classify="101954020"]')).toHaveValue('none');

  await board.locator('[data-pb-reset]').click();
  await expect(meiyu).toContainText('已通过 2 / 2');
  await expect(page.locator('#urppp-plan-unplaced-group [data-pb-local-course="101954020"]')).toHaveCount(0);

  expect(fixture.pageErrors).toEqual([]);
});
