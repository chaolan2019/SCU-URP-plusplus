import { expect, test } from '@playwright/test';
import { loadUrpFixture } from './support/urp-fixture.js';

const BG = 'data:image/svg+xml;utf8,' + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="500"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8ec5ff"/><stop offset="1" stop-color="#f7b2d9"/></linearGradient></defs><rect width="800" height="500" fill="url(#g)"/></svg>'
);

async function applyBackgroundUrl(page) {
  await page.evaluate(() => document.getElementById('urppp-nav-settings').click());
  await page.waitForSelector('#urppp-settings-panel');
  await page.fill('#urppp-bg-url', BG);
  await page.click('#urppp-bg-apply-url');
  await page.waitForTimeout(250);
  await page.evaluate(() => document.getElementById('urppp-settings-mask')?.click());
}

test('自定义背景作用于页面与清爽模式根层', async ({ page }) => {
  await loadUrpFixture(page, { fixture: 'home' });
  await applyBackgroundUrl(page);

  await expect(page.locator('html')).toHaveClass(/urppp-custom-bg/);
  // 图片与遮罩画在 body::before 上
  const bodyBg = await page.evaluate(() => getComputedStyle(document.body, '::before').backgroundImage);
  expect(bodyBg).toContain('url(');
  // 内容容器让出底色，图片才透得出来
  const pageBg = await page.evaluate(() => getComputedStyle(document.querySelector('.page-content')).backgroundColor);
  expect(pageBg).toBe('rgba(0, 0, 0, 0)');

  await page.evaluate(() => document.getElementById('urppp-nav-clean')?.click());
  await page.waitForSelector('#urppp-clean-root.open', { timeout: 15000 });
  const rootBg = await page.evaluate(() => getComputedStyle(document.getElementById('urppp-clean-root'), '::before').backgroundImage);
  expect(rootBg).toContain('url(');
});

test('恢复纯色会移除背景类名与变量', async ({ page }) => {
  await loadUrpFixture(page, { fixture: 'home' });
  await applyBackgroundUrl(page);
  await page.evaluate(() => document.getElementById('urppp-nav-settings').click());
  await page.waitForSelector('#urppp-settings-panel');
  await page.click('#urppp-bg-clear');
  await page.waitForTimeout(200);
  await expect(page.locator('html')).not.toHaveClass(/urppp-custom-bg/);
  const bodyBg = await page.evaluate(() => getComputedStyle(document.body, '::before').backgroundImage);
  expect(bodyBg === 'none' || bodyBg === '').toBe(true);
});

test('本地图片先经过选区对话框再应用', async ({ page }) => {
  await loadUrpFixture(page, { fixture: 'home' });
  await page.evaluate(() => document.getElementById('urppp-nav-settings').click());
  await page.waitForSelector('#urppp-settings-panel');
  await page.setInputFiles('#urppp-bg-file', process.cwd() + '/docs/icon.png');
  await page.waitForSelector('#urppp-bg-crop.ready', { timeout: 15000 });

  // 选区对话框默认全图；切到 4:3 后确认
  await page.click('[data-aspect="4:3"]');
  await page.click('.urppp-crop-ok');
  await page.waitForTimeout(500);

  await expect(page.locator('html')).toHaveClass(/urppp-custom-bg/);
  await expect(page.locator('#urppp-bg-hint')).toContainText('本地图片');
});

test('暗色主题下内容容器同样让出底色', async ({ page }) => {
  await loadUrpFixture(page, { fixture: 'home', values: { urppp_theme_v3: 'dark' } });
  await applyBackgroundUrl(page);
  await expect(page.locator('html')).toHaveClass(/urppp-theme-dark/);
  const pageBg = await page.evaluate(() => getComputedStyle(document.querySelector('.page-content')).backgroundColor);
  expect(pageBg).toBe('rgba(0, 0, 0, 0)');
  const mainBg = await page.evaluate(() => getComputedStyle(document.querySelector('.main-content')).backgroundColor);
  expect(mainBg).toBe('rgba(0, 0, 0, 0)');
});
