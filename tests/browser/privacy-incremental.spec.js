import { expect, test } from '@playwright/test';
import { loadUrpFixture } from './support/urp-fixture.js';

test('privacy mutations process the observed content root without full-document privacy queries', async ({ page }) => {
  const privacySettings = JSON.stringify({ mode: 'one' });
  await loadUrpFixture(page, {
    fixture: 'schedule',
    values: { urppp_privacy_v1: privacySettings },
    beforeUserscript: async (currentPage) => {
      await currentPage.evaluate(() => {
        const original = Document.prototype.querySelectorAll;
        window.__privacyDocumentSelectors = [];
        Document.prototype.querySelectorAll = function (selector) {
          if (this === document && /urppp-private|data-urppp-private/.test(String(selector))) {
            window.__privacyDocumentSelectors.push(String(selector));
          }
          return original.call(this, selector);
        };
      });
    },
  });

  await page.waitForTimeout(6500);
  await page.evaluate(() => { window.__privacyDocumentSelectors = []; });
  await page.evaluate(() => {
    const node = document.createElement('span');
    node.dataset.urpppPrivate = 'identity';
    node.textContent = 'fixture-private-value';
    document.querySelector('#page-content-template').appendChild(node);
  });

  const value = page.locator('#page-content-template [data-urppp-private="identity"]')
    .filter({ hasText: 'fixture-private-value' });
  await expect(value).toHaveAttribute('data-urppp-private-mask', '••••');
  expect(await page.evaluate(() => window.__privacyDocumentSelectors)).toEqual([]);
});
