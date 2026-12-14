import { expect, test } from '@playwright/test';
import { loadUrpFixture, USERSCRIPT_PATH } from './support/urp-fixture.js';

const origin = 'http://zhjw.scu.edu.cn:8080';
const path = '/student/examinationManagement/examPlan/index';
const quiz = `<nav id="navbar">站点导航</nav><main class="page-content">
  <h2>考风考纪测试</h2><form method="post" action="${path}">
    <p>模拟单选</p><label><input type="radio" name="one" value="a">甲</label>
    <label><input type="radio" name="one" value="b">乙</label>
    <p>模拟多选</p><label><input type="checkbox" name="two" value="c">丙</label>
    <label><input type="checkbox" name="two" value="d">丁</label>
    <button>提交</button></form></main>`;
const schedule = '<main class="page-content"><table><tr><th>课程</th><th>考场</th></tr><tr><td>模拟课程</td><td>教学楼 201</td></tr></table></main>';
const frame = '.uc-exam-frame';
const card = '[data-action="exam-plan"]';

async function setup(page, respond, mobile = false) {
  const fixture = await loadUrpFixture(page, {
    fixture: 'home', url: origin + '/index', values: { urppp_clean_default_v1: true, urppp_theme_v3: mobile ? 'dark' : 'default' },
    viewport: mobile ? { width: 375, height: 812 } : { width: 1280, height: 800 },
  });
  const calls = [];
  await page.route(origin + path, (route) => {
    const method = route.request().method();
    calls.push(method);
    return route.fulfill({ contentType: 'text/html; charset=utf-8', ...respond(method, calls.length) });
  });
  if (mobile) await page.locator('#uc-tabbar [data-tab="more"]').click();
  await expect(page.locator(card)).toBeVisible();
  expect(calls).toEqual([]);
  await page.locator(card).click();
  await expect(page.locator('#uc-modal-title')).toHaveText('考试安排');
  return { calls, inner: page.frameLocator(frame), errors: fixture.pageErrors };
}

for (const mobile of [false, true]) {
  test(`exam plan keeps the native quiz and follows a successful submission (mobile=${mobile})`, async ({ page }) => {
    const { calls, inner, errors } = await setup(page, method => ({ body: method === 'POST' ? schedule : quiz }), mobile);
    await expect(inner.getByText('考风考纪测试')).toBeVisible();
    await expect(inner.locator('#navbar')).toBeHidden();
    await expect(page.locator(frame)).toBeInViewport({ ratio: 0.98 });
    await expect(page.locator('#uc-modal-body [role="status"]')).toBeHidden();
    await expect(inner.locator('input:checked')).toHaveCount(0);
    await expect(inner.getByText('模拟课程')).toHaveCount(0);
    await expect(page.locator('#uc-modal')).toBeInViewport({ ratio: 0.98 });
    await expect(page.getByRole('link', { name: /打开教务原页/ })).toHaveAttribute('href', path);
    await inner.getByLabel('甲').check();
    await inner.getByLabel('丙').check();
    await inner.getByLabel('丁').check();
    expect(calls).toEqual(['GET']);
    await inner.getByRole('button', { name: '提交' }).click();
    await expect(inner.getByText('教学楼 201')).toBeVisible();
    expect(calls).toEqual(['GET', 'POST']);
    expect(page.url()).toBe(origin + '/index');
    await page.locator('#uc-modal-close').click();
    await expect(page.locator(frame)).toHaveCount(0);
    expect(errors).toEqual([]);
  });
}

test('an in-page result remains in the original frame until a manual refresh', async ({ page }) => {
  const { inner, calls } = await setup(page, (_, count) => ({
    body: count === 1 ? quiz + `<script>document.querySelector('form').onsubmit = event => {
      event.preventDefault(); document.querySelector('main').textContent = '测试已通过';
    }</script>` : schedule,
  }));
  await inner.getByRole('button', { name: '提交' }).click();
  await expect(inner.getByText('测试已通过')).toBeVisible();
  expect(calls).toEqual(['GET']);
  await page.locator('[data-exam-refresh]').click();
  await expect(inner.getByText('模拟课程')).toBeVisible();
  expect(calls).toEqual(['GET', 'GET']);
});

test('closing while the exam page is pending removes the frame and ignores late results', async ({ page }) => {
  await loadUrpFixture(page, { fixture: 'home', url: origin + '/index', values: { urppp_clean_default_v1: true } });
  let resume;
  const pending = new Promise(resolve => { resume = resolve; });
  await page.route(origin + path, async route => {
    await pending;
    await route.fulfill({ contentType: 'text/html; charset=utf-8', body: quiz });
  });
  await page.locator(card).click();
  await expect(page.locator('#uc-modal-body [role="status"]')).toContainText('正在加载');
  await page.locator('#uc-modal-close').click();
  resume();
  await expect(page.locator(frame)).toHaveCount(0);
  await expect(page.locator('#uc-modal')).toBeHidden();
});

test('a failed quiz stays in the card and a retry never replays the POST', async ({ page }) => {
  const { calls, inner } = await setup(page, method => ({ body: method === 'POST' ? '<p>未通过</p>' + quiz : quiz }));
  await inner.getByRole('button', { name: '提交' }).click();
  await expect(inner.getByText('未通过')).toBeVisible();
  await expect(inner.getByText('模拟课程')).toHaveCount(0);
  await page.locator('[data-exam-refresh]').click();
  await expect(inner.getByText('考风考纪测试')).toBeVisible();
  expect(calls).toEqual(['GET', 'POST', 'GET']);
});

test('a published exam plan opens directly and releases its frame on close', async ({ page }) => {
  const { calls, inner } = await setup(page, () => ({ body: schedule }));
  await expect(inner.getByText('模拟课程')).toBeVisible();
  const child = page.frames().find(f => f.url() === origin + path);
  await child.addScriptTag({ path: USERSCRIPT_PATH });
  await expect(inner.locator('#urppp-boot-loader, #urppp-clean-root, #urppp-internal-style')).toHaveCount(0);
  await page.locator('#uc-mask').click({ position: { x: 12, y: 280 } });
  await expect(page.locator(frame)).toHaveCount(0);
  await page.locator(card).click();
  await expect(inner.getByText('模拟课程')).toBeVisible();
  expect(calls).toEqual(['GET', 'GET']);
});

test('a login redirect or refused frame offers a way back to the official page', async ({ page }) => {
  const { inner } = await setup(page, (_, n) => {
    if (n === 1) return { body: '<form class="form-signin"></form>' };
    if (n === 2) return { body: '拒绝嵌入', headers: { 'X-Frame-Options': 'DENY' } };
    return { body: '<p>暂无考试安排</p>' };
  });
  const status = page.locator('#uc-modal-body [role="status"]');
  await expect(status).toContainText('登录已失效');
  await page.locator('[data-exam-refresh]').click();
  await expect(status).toContainText('无法在卡片内显示');
  await expect(page.getByRole('link', { name: /打开教务原页/ })).toBeVisible();
  await page.locator('[data-exam-refresh]').click();
  await expect(inner.getByText('暂无考试安排')).toBeVisible();
});
