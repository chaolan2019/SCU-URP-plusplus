import { expect, test } from '@playwright/test';
import { BACKGROUND_KEY } from '../../src/features/settings/background.js';
import { loadUrpFixture } from './support/urp-fixture.js';

const origin = 'http://zhjw.scu.edu.cn:8080';
const preset = { kind: 'preset', value: 'golden-gate' };
const layers = '.urppp-bg-svg-layer, .urppp-bg-video-layer';

async function loadPage(page, path, { markup, background = preset, clean = false } = {}) {
  const { pageErrors } = await loadUrpFixture(page, {
    fixture: 'home', url: origin + path,
    values: { [BACKGROUND_KEY]: JSON.stringify(background), urppp_clean_default_v1: clean },
    beforeUserscript: (target) => target.evaluate(({ markup, layers }) => {
      if (markup) document.body.innerHTML = markup;
      window.wallpaperMounts = 0;
      new MutationObserver((records) => {
        for (const record of records) {
          for (const node of record.addedNodes) if (node.matches?.(layers)) window.wallpaperMounts++;
        }
      }).observe(document.body, { childList: true, subtree: true });
    }, { markup, layers }),
  });
  await expect(page.locator('#urppp-boot-loader')).toHaveCount(0);
  expect(pageErrors).toEqual([]);
}

for (const background of [preset, { kind: 'video-url', value: 'https://example.invalid/wall.mp4' }]) {
  test(`login never inserts unstyled ${background.kind} layers ahead of the form`, async ({ page }) => {
    await page.route('https://example.invalid/**', (route) => route.abort());
    await loadPage(page, '/login', {
      markup: '<div id="formContent"><form class="form-signin"></form></div>', background,
    });
    await expect(page.locator('#urppp-root')).toBeInViewport();
    await expect(page.locator('html')).not.toHaveClass(/urppp-custom-bg/);
    await expect(page.locator(layers)).toHaveCount(0);
    expect(await page.evaluate(() => window.wallpaperMounts)).toBe(0);
  });
}

test('a blank redirect never shows the wallpaper alone, late content mounts it once', async ({ page }) => {
  await loadPage(page, '/jump', { markup: '<form hidden></form><main class="page-content" hidden>跳转中</main>' });
  expect(await page.evaluate(() => window.wallpaperMounts)).toBe(0);
  await expect(page.locator(layers)).toHaveCount(0);
  await page.evaluate(() => document.body.insertAdjacentHTML('beforeend', '<main class="page-content">首页</main>'));
  await expect(page.locator('.urppp-bg-svg-layer.is-ready')).toHaveCount(1);
  expect(await page.evaluate(() => window.wallpaperMounts)).toBe(1);
});

test('a login form at the root URL takes precedence over default clean mode', async ({ page }) => {
  await loadPage(page, '/', { markup: '<div id="formContent"><form class="form-signin"></form></div>', clean: true });
  await expect(page.locator('#urppp-root')).toBeInViewport();
  await expect(page.locator('#urppp-clean-root, ' + layers)).toHaveCount(0);
  expect(await page.evaluate(() => !!window.__urpppCleanBootPending)).toBe(false);
});

for (const clean of [false, true]) {
  test(`the home page retains its animated preset (clean=${clean})`, async ({ page }) => {
    await loadPage(page, '/index', { clean });
    const host = clean ? '#urppp-clean-root.open' : 'body';
    await expect(page.locator(`${host} > .urppp-bg-svg-layer.is-ready`)).toHaveCount(1);
    await expect(page.locator(layers)).toHaveCount(1);
    await expect(page.locator('.urppp-bg-svg-img.is-motion').first()).toBeVisible();
  });
}
