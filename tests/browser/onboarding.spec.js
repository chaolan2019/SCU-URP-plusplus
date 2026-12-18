import { expect, test } from '@playwright/test';
import { loadUrpFixture } from './support/urp-fixture.js';

test('新手引导：首次进入首页自动显示并完成交互式流程', async ({ page }) => {
  await loadUrpFixture(page, {
    fixture: 'home',
    values: { urppp_onboarding_seen_v1: false },
  });
  const guide = page.locator('#urppp-guide');
  await expect(guide).toBeVisible({ timeout: 6000 });
  await expect(page.locator('#urppp-guide-title')).toHaveText('主题配置与切换');
  await expect(guide.locator('.urppp-guide-spot.on')).toHaveCount(1);

  await guide.locator('[data-guide-next]').click();
  await expect(page.locator('#urppp-guide-title')).toHaveText('一键进入清爽工作台');
  await expect(guide).toContainText('默认进入清爽模式');

  await guide.locator('[data-guide-next]').click();
  await expect(page.locator('#urppp-guide-title')).toHaveText('其他功能都在设置里');

  await guide.locator('[data-guide-next]').click();
  await expect(page.locator('#urppp-guide-title')).toHaveText('按需安装辅助插件');
  await expect(guide).toContainText('__urpppGuide()');
  await expect(guide).toContainText('urpppp.user.js');

  await guide.locator('[data-guide-next]').click();
  await expect(guide).toHaveCount(0);
  const seen = await page.evaluate(() => window.__urpFixtureStore.get('urppp_onboarding_seen_v1'));
  expect(seen).toBe(true);
});

test('新手引导：遮罩全覆盖，点击遮罩与 Esc 不关闭，只有跳过或完成才消失', async ({ page }) => {
  await loadUrpFixture(page, {
    fixture: 'home',
    values: { urppp_onboarding_seen_v1: false },
  });
  const guide = page.locator('#urppp-guide');
  await expect(guide).toBeVisible({ timeout: 6000 });

  const maskBox = await guide.locator('.urppp-guide-mask').boundingBox();
  expect(maskBox.width).toBeGreaterThanOrEqual(1200);
  expect(maskBox.height).toBeGreaterThanOrEqual(850);

  await page.mouse.click(30, 30);
  await expect(guide).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(guide).toBeVisible();

  await guide.locator('[data-guide-close]').click();
  await expect(guide).toHaveCount(0);
});

test('新手引导：已读后不自动弹出，控制台入口可随时重开并逐步浏览', async ({ page }) => {
  await loadUrpFixture(page, { fixture: 'home' });
  await page.waitForTimeout(2200);
  await expect(page.locator('#urppp-guide')).toHaveCount(0);

  const opened = await page.evaluate(() => window.__urpppGuide());
  expect(opened).toBe(true);
  await expect(page.locator('#urppp-guide')).toBeVisible();
  await expect(page.locator('#urppp-guide-title')).toHaveText('主题配置与切换');

  await page.keyboard.press('ArrowRight');
  await expect(page.locator('#urppp-guide-title')).toHaveText('一键进入清爽工作台');

  await page.keyboard.press('Escape');
  await expect(page.locator('#urppp-guide')).toBeVisible();

  await page.evaluate(() => window.__urpppGuide.close());
  await expect(page.locator('#urppp-guide')).toHaveCount(0);

  const reset = await page.evaluate(() => window.__urpppGuide.reset());
  expect(reset).toBe(true);
  const seen = await page.evaluate(() => window.__urpFixtureStore.get('urppp_onboarding_seen_v1'));
  expect(seen).toBe(false);
});

test('新手引导：辅助插件步骤会打开对应设置位置，引导保持打开直到确认', async ({ page }) => {
  await loadUrpFixture(page, {
    fixture: 'home',
    values: { urppp_onboarding_seen_v1: false },
  });
  const guide = page.locator('#urppp-guide');
  await expect(guide).toBeVisible({ timeout: 6000 });
  await guide.locator('[data-guide-dot="3"]').click();
  await expect(page.locator('#urppp-guide-title')).toHaveText('按需安装辅助插件');

  await guide.locator('[data-guide-action="system"]').click();
  await expect(guide).toBeVisible();
  await expect(page.locator('#urppp-settings-panel')).toBeVisible();
  await expect(page.locator('#urppp-settings-panel .urppp-set-tab[data-tab="system"]')).toHaveClass(/ac/);
  await expect(page.locator('#urppp-set-assist-slot')).toBeVisible();

  await guide.locator('[data-guide-next]').click();
  await expect(guide).toHaveCount(0);
});
