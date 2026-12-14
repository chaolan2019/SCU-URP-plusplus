import { readFile } from 'node:fs/promises';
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
function entry(code, title, day, time, seat) {
  return `<div class="timeline-item"><span>202701${day}</span><div class="widget-box">
    <h4 class="widget-title">（${code}） ${title}</h4><div>考试名称: 期末考试<br>
    考试时间: 19周 2027-01-${day} 星期一 ${time}<br>地点: 江安 综合楼C座 C104<br>
    座位号: ${seat}<br>准考证号: PRIVATE-ID<br>考试提示信息： 无</div>
    <span class="watermark">PRIVATE-MARK</span></div></div>`;
}
const timeline = `<main class="page-content">2026-2027学年秋
  ${entry('203-01', '大学物理（理工）II-2', '06', '10:30–12:30', '08')}
  ${entry('201-01', '自动控制原理', '04', '16:30–18:00', '23')}
  ${entry('202-01', '概率统计（理工）与随机过程基础及应用', '04', '9:00-11:00', '01')}</main>`;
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

for (const mobile of [false, true]) {
  test(`published timeline becomes sorted cards with PNG and ICS downloads (mobile=${mobile})`, async ({ page }) => {
    const { inner, calls, errors } = await setup(page, method => ({ body: mobile || method === 'POST' ? timeline : quiz }), mobile);
    if (!mobile) {
      await expect(page.locator('.uc-exams')).toHaveCount(0);
      await inner.getByLabel('甲').check();
      await inner.getByRole('button', { name: '提交' }).click();
    }
    const list = page.locator('.uc-exams');
    await expect(list).toBeVisible();
    await expect(page.locator(frame)).toBeHidden();
    await expect(list.locator('.ue-day')).toHaveCount(2);
    await expect(list.locator('.ue-time b')).toHaveText(['09:00', '16:30', '10:30']);
    await expect(list.locator('.ue-seat b')).toHaveText(['01', '23', '08']);
    await expect(list).not.toContainText('PRIVATE');
    expect(await list.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    for (const format of ['ics', 'png']) {
      const button = list.locator(`[data-export="${format}"]`);
      await expect(button).toBeInViewport();
      const [file] = await Promise.all([page.waitForEvent('download', { timeout: 5000 }), button.click()]);
      expect(file.suggestedFilename()).toBe(`考试安排-2027-01-04.${format}`);
      const data = await readFile(await file.path());
      if (format === 'png') {
        expect(data.subarray(1, 4).toString()).toBe('PNG');
        expect(data.readUInt32BE(16)).toBe(1560);
        expect(data.readUInt32BE(20)).toBeGreaterThan(1200);
      } else {
        const ics = data.toString().replace(/\r\n /g, '');
        expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(3);
        expect(ics).toContain('DTSTART;TZID=Asia/Shanghai:20270104T090000');
        expect(ics).toContain('DTEND;TZID=Asia/Shanghai:20270106T123000');
        expect(ics).toContain('LOCATION:江安 综合楼C座 C104');
        expect(ics).toContain('座位号 23');
        expect(ics).not.toContain('PRIVATE');
      }
    }
    expect(calls).toEqual(mobile ? ['GET'] : ['GET', 'POST']);
    await page.locator('#uc-modal-close').click();
    await expect(list).toHaveCount(0);
    expect(errors).toEqual([]);
  });
}

test('in-place results update cards and an incomplete plan restores the full original', async ({ page }) => {
  const { inner } = await setup(page, () => ({ body: quiz }));
  await inner.locator('main').evaluate((el, html) => { el.outerHTML = html; }, timeline);
  await expect(page.locator('.ue-exam')).toHaveCount(3);
  await inner.locator('main').evaluate(el => { el.lastElementChild.innerHTML = '考试时间：待定'; });
  await expect(page.locator('.uc-exams')).toHaveCount(0);
  await expect(inner.getByText('考试时间：待定')).toBeVisible();
});

test('a quiz takes priority and an unscheduled exam prevents partial exports', async ({ page }) => {
  const body = quiz.replace('</main>', `<div hidden>${timeline}</div></main>`);
  const partial = timeline.replace('考试时间: 19周 2027-01-06 星期一 10:30–12:30', '尚未排定');
  const { inner } = await setup(page, (_, count) => ({ body: count === 1 ? body : partial }));
  await expect(inner.getByText('考风考纪测试')).toBeVisible();
  await expect(page.locator('.uc-exams')).toHaveCount(0);
  await page.locator('[data-exam-refresh]').click();
  await expect(inner.getByText(/尚未排定/).last()).toBeVisible();
  await expect(page.locator('.uc-exams')).toHaveCount(0);
});

test('course codes delimit a timeline without theme-specific class names', async ({ page }) => {
  const plain = timeline.replaceAll('timeline-item', 'row').replaceAll('widget-box', 'box').replaceAll('watermark', 'mask_div');
  await setup(page, () => ({ body: plain }));
  await expect(page.locator('.ue-exam')).toHaveCount(3);
  await expect(page.locator('.ue-note')).toHaveCount(0);
  await expect(page.locator('.uc-exams')).not.toContainText('PRIVATE');
});

test('tabular plan supports separate date and time and clears exports on refresh', async ({ page }) => {
  const table = `<table><tr><th>课程名称</th><th>考试日期</th><th>考试时间</th><th>考场</th><th>座位</th></tr>
    <tr><td>模拟课程</td><td>2027年1月6日</td><td>9:00至11:00</td><td>教学楼 201</td><td>03</td></tr></table>`;
  const { inner } = await setup(page, (_, n) => ({ body: n === 1 ? table : quiz }));
  await expect(page.locator('.ue-exam')).toContainText('教学楼 201');
  await page.locator('[data-exam-refresh]').click();
  await expect(inner.getByText('考风考纪测试')).toBeVisible();
  await expect(page.locator('.uc-exams')).toHaveCount(0);
});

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
