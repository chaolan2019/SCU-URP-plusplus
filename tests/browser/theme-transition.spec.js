import { expect, test } from '@playwright/test';
import { Jimp } from 'jimp';
import { loadUrpFixture } from './support/urp-fixture.js';

test.use({
  userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/144.0.0.0 Safari/537.36 Edg/144.0.0.0',
  viewport: { width: 1280, height: 800 },
  deviceScaleFactor: 2,
  reducedMotion: 'no-preference',
});

// Freeze both snapshots, so screenshot latency cannot move the wave past the sample points.
function freezeReveal() {
  const start = document.startViewTransition.bind(document);
  document.startViewTransition = (...args) => {
    document.startViewTransition = start;
    const transition = start(...args);
    window.revealPaused = transition.ready.then(() => {
      for (const animation of document.getAnimations()) {
        if (!animation.animationName?.startsWith('urppp-vt-')) continue;
        animation.pause();
        animation.currentTime = 100;
      }
    });
    return transition;
  };
}

test('macOS theme reveal keeps the previous snapshot outside the wave', async ({ page }) => {
  // A non-default HTTP port prevents Edge HTTPS upgrades before the fixture intercepts navigation.
  const { pageErrors } = await loadUrpFixture(page, { fixture: 'home', url: 'http://zhjw.scu.edu.cn:8080/index' });
  await page.locator('#urppp-nav-settings').click();
  await page.locator('.urppp-set-tab[data-tab="skin"]').click();
  await page.addStyleTag({ content: `
    #reveal-probe { position:fixed; inset:0; pointer-events:none; z-index:2147483644; background:#e01010 }
    html[data-urppp-skin="editorial"] #reveal-probe { background:#1020f0 }
  ` });
  await page.evaluate(() => {
    const probe = document.createElement('div');
    probe.id = 'reveal-probe';
    document.documentElement.append(probe);
  });
  await page.evaluate(freezeReveal);
  await page.locator('.urppp-skin-card[data-skin="editorial"] .urppp-skin-apply').click();
  await page.evaluate(() => window.revealPaused);
  const { clipPct, refract } = await page.evaluate(() => window.__urpppLastTransition);
  const frame = await Jimp.read(await page.screenshot({ scale: 'css', animations: 'allow' }));
  const x = Math.round(frame.width * parseFloat(clipPct.oxPct) / 100);
  const y = Math.round(frame.height * parseFloat(clipPct.oyPct) / 100);
  const farX = x < frame.width / 2 ? frame.width - 30 : 30;
  const farY = y < frame.height / 2 ? frame.height - 30 : 30;
  expect(frame.getPixelColor(x, y)).toBe(0x1020f0ff);
  expect(frame.getPixelColor(farX, farY)).toBe(0xe01010ff);
  expect(refract).toBe(false);
  await page.evaluate(() => {
    for (const a of document.getAnimations()) if (a.animationName?.startsWith('urppp-vt-')) a.finish();
  });
  await expect(page.locator('#urppp-theme-fx-canvas')).toHaveCount(0);
  await expect(page.locator('html')).toHaveAttribute('data-urppp-skin', 'editorial');
  expect(pageErrors).toEqual([]);
});
