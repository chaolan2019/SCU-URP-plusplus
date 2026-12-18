import { expect, test } from '@playwright/test';
import { loadUrpFixture } from './support/urp-fixture.js';

test('新手引导：首次进入自动显示，逐步进入设置并完成引导', async ({ page }) => {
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

  await guide.locator('[data-guide-next]').click();
  await expect(page.locator('#urppp-guide-title')).toHaveText('在设置里调整主题');
  await expect(page.locator('#urppp-settings-panel')).toBeVisible();
  await expect(page.locator('#urppp-settings-panel .urppp-set-tab[data-tab="theme"]')).toHaveClass(/ac/);

  await guide.locator('[data-guide-next]').click();
  await expect(page.locator('#urppp-guide-title')).toHaveText('开启默认进入清爽模式');
  await expect(page.locator('#urppp-set-clean-default')).toBeVisible();

  await guide.locator('[data-guide-next]').click();
  await expect(page.locator('#urppp-guide-title')).toHaveText('图片、视频与动态壁纸');
  await expect(page.locator('.urppp-bg-actions')).toBeVisible();

  await guide.locator('[data-guide-next]').click();
  await expect(page.locator('#urppp-guide-title')).toHaveText('切换整套风格与主题商店');
  await expect(page.locator('#urppp-settings-panel .urppp-set-tab[data-tab="skin"]')).toHaveClass(/ac/);
  await expect(page.locator('#urppp-theme-store')).toBeVisible();

  await guide.locator('[data-guide-next]').click();
  await expect(page.locator('#urppp-guide-title')).toHaveText('功能开关与清爽模式尺寸');
  await expect(page.locator('#urppp-settings-panel .urppp-set-tab[data-tab="system"]')).toHaveClass(/ac/);
  await expect(page.locator('#urppp-set-prefs')).toBeVisible();

  await guide.locator('[data-guide-next]').click();
  await expect(page.locator('#urppp-guide-title')).toHaveText('隐私遮罩与自定义身份');
  await expect(page.locator('#urppp-set-privacy')).toBeVisible();

  await guide.locator('[data-guide-next]').click();
  await expect(page.locator('#urppp-guide-title')).toHaveText('JSON 导出与配置备份');
  await expect(page.locator('#urppp-set-backup')).toBeVisible();

  await guide.locator('[data-guide-next]').click();
  await expect(page.locator('#urppp-guide-title')).toHaveText('按需装载辅助插件');
  await expect(page.locator('#urppp-plugin-install')).toBeVisible();
  await expect(guide).toContainText('__urpppGuide()');

  await guide.locator('[data-guide-next]').click();
  await expect(guide).toHaveCount(0);
  const seen = await page.evaluate(() => window.__urpFixtureStore.get('urppp_onboarding_seen_v1'));
  expect(seen).toBe(true);
});

test('新手引导：遮罩覆盖全屏且洞口可点击，点击遮罩与 Esc 不关闭', async ({ page }) => {
  await loadUrpFixture(page, {
    fixture: 'home',
    values: { urppp_onboarding_seen_v1: false },
  });
  const guide = page.locator('#urppp-guide');
  await expect(guide).toBeVisible({ timeout: 6000 });

  const maskBox = await guide.locator('.urppp-guide-mask').boundingBox();
  expect(maskBox.width).toBeGreaterThanOrEqual(1200);
  expect(maskBox.height).toBeGreaterThanOrEqual(850);

  await page.keyboard.press('Escape');
  await expect(guide).toBeVisible();

  await guide.locator('[data-guide-dot="3"]').click();
  await expect(page.locator('#urppp-guide-title')).toHaveText('开启默认进入清爽模式');
  const switchBtn = page.locator('#urppp-set-clean-default');
  await expect(switchBtn).toBeVisible();
  const before = await switchBtn.getAttribute('aria-pressed');
  const box = await switchBtn.boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(guide).toBeVisible();
  await expect(switchBtn).not.toHaveAttribute('aria-pressed', before);

  await page.mouse.click(20, 20);
  await expect(guide).toBeVisible();
  await expect(page.locator('#urppp-settings-panel')).toBeVisible();

  await guide.locator('[data-guide-close]').click();
  await expect(guide).toHaveCount(0);
});

test('新手引导：点击高亮的设置齿轮会进入设置步骤并保持引导', async ({ page }) => {
  await loadUrpFixture(page, {
    fixture: 'home',
    values: { urppp_onboarding_seen_v1: false },
  });
  const guide = page.locator('#urppp-guide');
  await expect(guide).toBeVisible({ timeout: 6000 });
  const gear = page.locator('#urppp-nav-settings');
  const box = await gear.boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(page.locator('#urppp-settings-panel')).toBeVisible();
  await expect(page.locator('#urppp-guide-title')).toHaveText('在设置里调整主题');
  await expect(guide).toBeVisible();
});

test('新手引导：已读后不自动弹出，控制台入口可随时重开', async ({ page }) => {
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
