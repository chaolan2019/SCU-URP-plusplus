import { expect, test } from '@playwright/test';
import { loadUrpFixture } from './support/urp-fixture.js';

async function installRoomApiMock(page) {
  await page.evaluate(() => {
    window.GM_xmlhttpRequest = (options) => {
      const url = String((options && options.url) || '');
      if (typeof options.onload !== 'function') return;
      if (/classroomUseStatus\/index/.test(url)) {
        options.onload({
          status: 200,
          responseText: `<html><body><script>
            var xqList = [{"campusNumber":"03","campusName":"江安"}];
            var jxlList = [{"id":{"campusNumber":"03","teachingBuildingNumber":"01"},"teachingBuildingName":"一教"}];
          </script></body></html>`,
        });
        return;
      }
      if (/classroomUseStatus\/jasInfo/.test(url)) {
        options.onload({
          status: 200,
          responseText: JSON.stringify({
            classrooms: [
              { classroomName: 'A101', placeNum: '60', remark: '普通教室' },
              { classroomName: 'A102', placeNum: '120', remark: '普通教室' },
            ],
            classroomTime: [
              { id: { classroomNumber: 'A101', sessionstart: 1, continuingsession: 2 }, occupancymoduleId: '06', contentName: '高等数学' },
            ],
          }),
        });
        return;
      }
      if (typeof options.onerror === 'function') options.onerror(new Error('network disabled in fixture'));
    };
  });
}

test('clean mode room finder scans free rooms and keeps favorites', async ({ page }) => {
  const { pageErrors } = await loadUrpFixture(page, { fixture: 'home' });
  await installRoomApiMock(page);
  await page.evaluate(() => document.getElementById('urppp-nav-clean').click());
  await expect(page.locator('#urppp-clean-root')).toHaveClass(/open/);
  await page.locator('#urppp-clean-root [data-action="room"]').first().click();
  await expect(page.locator('#uc-modal')).toHaveClass(/open/);
  await expect(page.locator('#uc-room-finder-result')).toHaveCount(1);
  await expect(page.locator('#uc-rf-campus option')).toHaveCount(1);
  await expect(page.locator('#uc-rf-mode')).toHaveValue('now');

  await page.locator('#uc-rf-mode').selectOption('section');
  await page.locator('#uc-rf-section').selectOption('1');
  await page.locator('#uc-rf-scan').click();
  const items = page.locator('#uc-room-finder-result .uc-rf-item');
  await expect(items).toHaveCount(1);
  await expect(items.first()).toContainText('一教 · A102');
  await expect(items.first()).toContainText('120 座');

  await page.locator('#uc-room-finder-result .uc-rf-fav').first().click();
  await expect(items.first()).toHaveClass(/is-fav/);
  const favorites = await page.evaluate(() => window.localStorage.getItem('urppp_classroom_favorites_v1'));
  expect(favorites).toContain('03|01|A102');
  expect(pageErrors).toEqual([]);
});
