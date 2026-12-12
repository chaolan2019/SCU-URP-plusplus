import { expect, test } from '@playwright/test';
import { loadUrpFixture } from './support/urp-fixture.js';

const STYLE_BUDGETS = {
  home: 200_000,
  schedule: 220_000,
  grades: 200_000,
  calendar: 220_000,
};

for (const fixture of Object.keys(STYLE_BUDGETS)) {
  test(`@perf injected styles stay within baseline budget on ${fixture}`, async ({ page }) => {
    await loadUrpFixture(page, {
      fixture,
      beforeUserscript: (currentPage) => currentPage.evaluate(() => {
        window.__urpPerfBaseline = { longTasks: [] };
        if (typeof PerformanceObserver !== 'function') return;
        try {
          const observer = new PerformanceObserver((list) => {
            window.__urpPerfBaseline.longTasks.push(...list.getEntries().map((entry) => entry.duration));
          });
          observer.observe({ type: 'longtask', buffered: true });
        } catch (_) { /* unsupported browser */ }
      }),
    });
    await page.waitForTimeout(2500);
    const result = await page.evaluate(() => {
      const styles = Array.from(document.querySelectorAll('style'));
      return {
        chars: styles.reduce((total, style) => total + (style.textContent || '').length, 0),
        ids: styles.map((style) => style.id),
        active: styles.map((style) => ({ id: style.id, chars: (style.textContent || '').length }))
          .filter((style) => style.chars > 0)
          .sort((a, b) => b.chars - a.chars),
        longTasks: window.__urpPerfBaseline?.longTasks || [],
      };
    });
    console.log(`[style-budget:${fixture}] ${JSON.stringify(result)}`);
    expect(result.chars).toBeLessThan(STYLE_BUDGETS[fixture]);
    expect(result.ids.includes('urppp-calendar-style')).toBe(['schedule', 'calendar'].includes(fixture));
  });
}
