import { expect, test } from '@playwright/test';
import { loadUrpFixture } from './support/urp-fixture.js';

const fixtureUrl = 'http://zhjw.scu.edu.cn:8080/student/courseSelect/freeCourse/index?fajhh=202503250927';

async function loadCourseSelect(page, values, beforeUserscript) {
  const fixture = await loadUrpFixture(page, {
    fixture: 'course-select',
    url: fixtureUrl,
    values,
    beforeUserscript,
  });
  await expect(page.locator('#urppp-cs-toolbar')).toBeVisible({ timeout: 15000 });
  return fixture;
}

function cell(page, id) {
  return page.locator(`#courseTable td[id="${id}"]`);
}

test('选课时间筛选器显示已选课程，勾选新课程后同步显示', async ({ page }) => {
  await loadCourseSelect(page);
  const selected = cell(page, '1_1');
  await expect(selected).toHaveAttribute('data-urppp-slot', 'selected');
  await expect(selected).toHaveAttribute('data-urppp-label', '世界民族问题研究');
  await expect(cell(page, '1_2')).toHaveAttribute('data-urppp-label', '世界民族问题研究');
  await expect(cell(page, '2_1')).toHaveAttribute('data-urppp-slot', 'free');
  const panelOverflow = await page.locator('#div_kbt').evaluate((el) => getComputedStyle(el).overflow);
  expect(panelOverflow).not.toBe('hidden');
  await expect(page.locator('#lal-sxl')).toBeVisible();

  await page.locator('[id="106000000_01_2025-2026-2-1"]').check();
  await expect(cell(page, '2_3')).toHaveAttribute('data-urppp-slot', 'pending');
  await expect(cell(page, '2_3')).toHaveAttribute('data-urppp-label', '通识自然课');
  await expect(cell(page, '2_4')).toHaveAttribute('data-urppp-label', '通识自然课');
});

test('选课时间筛选器使用主题配色并保持可读', async ({ page }) => {
  await loadCourseSelect(page, { urppp_theme_v3: 'dark', urppp_skin_v1: 'editorial' });
  const selected = cell(page, '1_1');
  await expect(selected).toHaveAttribute('data-urppp-slot', 'selected');
  const style = await selected.evaluate((el) => {
    const computed = getComputedStyle(el);
    const after = getComputedStyle(el, '::after');
    return { background: computed.backgroundColor, color: computed.color, content: after.content };
  });
  expect(style.background).not.toBe('rgb(142, 189, 221)');
  expect(style.content).toContain('世界民族问题研究');
});

test('已选人数默认自动显示，可刷新，也可关闭开关', async ({ page }) => {
  await loadCourseSelect(page);
  const first = page.locator('a[onclick*="101023020"]');
  const second = page.locator('a[onclick*="106000002"]');
  const third = page.locator('a[onclick*="106000003"]');
  await expect(first).toHaveText('433');
  await expect(second).toHaveText('87');
  await expect(third).toHaveText('12');
  await expect(page.locator('#urppp-cs-auto-seat')).toBeChecked();
  await expect(page.locator('#urppp-cs-status')).toHaveText('');
  expect(await page.evaluate(() => window.__seatRequests.length)).toBe(3);
  const toolbarBackground = await page.locator('#urppp-cs-toolbar').evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(toolbarBackground).toBe('rgba(0, 0, 0, 0)');
  const chipBackground = await page.locator('#div-timetj > span').first().evaluate((el) => getComputedStyle(el).backgroundColor);
  const switchBackground = await page.locator('#urppp-cs-toolbar .urppp-cs-switch').first().evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(chipBackground).toBe(switchBackground);

  await page.evaluate(() => { window.__seatCounts['2025-2026-2-1_101023020_01'] = 999; });
  await page.locator('#urppp-cs-refresh').click();
  await expect(first).toHaveText('999');
  expect(await page.evaluate(() => window.__seatRequests.length)).toBeGreaterThan(3);

  await page.locator('#urppp-cs-auto-seat').uncheck();
  await expect(first).toHaveText('点击查看');
  await expect(second).toHaveText('点击查看');
  await expect(page.locator('#urppp-cs-refresh')).toBeDisabled();

  await page.locator('#urppp-cs-auto-seat').check();
  await expect(first).toHaveText('999');
  await expect(page.locator('#urppp-cs-refresh')).toBeEnabled();
});

test('课程类别增加通识模块汇总选项', async ({ page }) => {
  await loadCourseSelect(page);
  const labels = await page.locator('#kclbdm option').allTextContents();
  expect(labels).toContain('通识模块');
  const generalIndex = labels.indexOf('通识模块');
  expect(generalIndex).toBeGreaterThan(0);
  expect(labels[generalIndex - 1]).toBe('通识教育先导课程');
  expect(labels[generalIndex + 1]).toBe('通识模块-人文与艺术');
  const values = await page.locator('#kclbdm option').evaluateAll((options) => options.map((option) => option.value));
  expect(values[generalIndex]).toBe('__urppp_general_modules__');
});

test('考试类型和学分筛选可组合过滤课程', async ({ page }) => {
  await loadCourseSelect(page);
  const rows = page.locator('#rxk_tab tbody tr');
  const exam = page.locator('#urppp-exam-type');
  const credit = page.locator('#urppp-credit-filter');
  await expect(exam).toBeVisible();
  await expect(page.locator('#urppp-course-filter-row')).toHaveCount(0);
  await expect(exam.locator('option')).toHaveText(['不限定', '考试', '考查']);
  const integrated = await exam.evaluate((el) => {
    const row = el.closest('.profile-info-row');
    const last = document.querySelector('#kclbdm2')?.closest('.profile-info-row');
    return !!row && row === last && !!row.closest('.profile-user-info');
  });
  expect(integrated).toBe(true);

  await exam.selectOption('考试');
  await expect(rows.nth(0)).toBeVisible();
  await expect(rows.nth(1)).toBeHidden();
  await expect(rows.nth(2)).toBeVisible();

  await exam.selectOption('');
  await credit.fill('2');
  await expect(rows.nth(0)).toBeHidden();
  await expect(rows.nth(1)).toBeVisible();
  await expect(rows.nth(2)).toBeHidden();

  await credit.fill('1.5');
  await exam.selectOption('考试');
  await expect(rows.nth(0)).toBeHidden();
  await expect(rows.nth(1)).toBeHidden();
  await expect(rows.nth(2)).toBeVisible();

  await credit.fill('');
  await exam.selectOption('');
  await expect(rows.nth(0)).toBeVisible();
  await expect(rows.nth(1)).toBeVisible();
  await expect(rows.nth(2)).toBeVisible();
});

test('自动排除课余量/已选人数小于 1 的课程，并可关闭', async ({ page }) => {
  await loadCourseSelect(page, undefined, async (p) => {
    const row = p.locator('#rxk_tab tbody tr').nth(2);
    await row.locator('td').nth(4).evaluate((td) => {
      for (const node of td.childNodes) {
        if (node.nodeType === 3) {
          node.nodeValue = '10/';
          break;
        }
      }
    });
  });
  const rows = page.locator('#rxk_tab tbody tr');
  const toggle = page.locator('#urppp-cs-exclude-empty');
  await expect(toggle).not.toBeChecked();
  await expect(toggle.locator('xpath=..')).toContainText('自动排除余量/已选<1');
  await expect(rows.nth(2)).toBeVisible();
  await expect(rows.nth(0)).toBeVisible();

  await toggle.check();
  await expect(rows.nth(2)).toBeHidden();
  await expect(rows.nth(0)).toBeVisible();

  await toggle.uncheck();
  await expect(rows.nth(2)).toBeVisible();
});

test('时间筛选器支持多选并按选中时段过滤课程', async ({ page }) => {
  await loadCourseSelect(page);
  const rows = page.locator('#rxk_tab tbody tr');
  await expect(rows).toHaveCount(3);

  await page.locator('#courseTable td[id="1_5"]').click();
  await expect(page.locator('#courseTable td[id="1_5"]')).toHaveAttribute('data-urppp-filter', '1');
  await expect(page.locator('.urppp-slot-chip')).toHaveCount(1);
  await expect(page.locator('.urppp-slot-chip')).toContainText('星期一第5节');
  await expect(rows.nth(0)).toBeHidden();
  await expect(rows.nth(1)).toBeVisible();
  await expect(rows.nth(2)).toBeHidden();

  await page.locator('#courseTable td[id="3_7"]').click();
  await expect(page.locator('.urppp-slot-chip')).toHaveCount(2);
  await expect(rows.nth(1)).toBeVisible();
  await expect(rows.nth(2)).toBeVisible();

  await page.locator('.urppp-slot-chip').filter({ hasText: '星期一第5节' }).locator('button').click();
  await expect(page.locator('.urppp-slot-chip')).toHaveCount(1);
  await expect(rows.nth(1)).toBeHidden();
  await expect(rows.nth(2)).toBeVisible();
});


test('站点原有的单选入口也会被接管为多选', async ({ page }) => {
  await loadCourseSelect(page);
  await page.evaluate(() => {
    window.addSjpix('1_5');
    window.guolv(2);
  });
  await expect(page.locator('.urppp-slot-chip')).toHaveCount(1);
  await expect(page.locator('.urppp-slot-chip')).toContainText('星期一第5节');
  expect(await page.evaluate(() => window.__siteGuolvCalls)).toBe(0);
});
