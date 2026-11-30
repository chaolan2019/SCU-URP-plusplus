import { expect, test } from '@playwright/test';
import { loadUrpFixture } from './support/urp-fixture.js';

// 站点的真实菜单结构（一级带图标、二级多为纯文字），用于验证自绘图标与快捷区入口
const MENU_HTML = `
<li><a href="#"><i class="menu-icon fa fa-cloud"></i><span class="menu-text">线上服务</span></a>
  <ul class="submenu"><li><a href="/student/teachingResources/freeClassroom/index"><span class="menu-text">空闲教室</span></a></li></ul>
</li>
<li><a href="#"><i class="menu-icon fa fa-user"></i><span class="menu-text">个人管理</span></a></li>
<li><a href="#"><i class="menu-icon fa fa-list"></i><span class="menu-text">选课管理</span></a></li>
<li><a href="#"><i class="menu-icon fa fa-star"></i><span class="menu-text">教师课堂评价</span></a></li>
<li><a href="#"><i class="menu-icon fa fa-book"></i><span class="menu-text">教学资源</span></a></li>
<li><a href="#"><i class="menu-icon fa fa-search"></i><span class="menu-text">综合查询</span></a></li>
<li><a href="#"><i class="menu-icon fa fa-check-square-o"></i><span class="menu-text">考务管理</span></a></li>
`;

// 站点把「应用推荐」升级成了「智能服务」：同一个 dropdown-toggle 类，onclick 换成了 openIntelligentService
const INTELLIGENT_SERVICE_HTML = '<li class="green menu-recommend-entry"><a data-toggle="dropdown" class="dropdown-toggle" href="#" onclick="openIntelligentService();return false;" title="智能服务"><span class="span_bbzx">智能服务</span></a></li>';

async function seedSiteMenu(page) {
  await page.evaluate(({ menu, service }) => {
    document.getElementById('menus').insertAdjacentHTML('beforeend', menu);
    const nav = document.querySelector('.ace-nav');
    const userItem = nav.querySelector('.light-blue');
    nav.insertAdjacentHTML('afterbegin', service);
    if (userItem) nav.appendChild(userItem);
    window.openIntelligentService = () => { window.__intServiceCalls = (window.__intServiceCalls || 0) + 1; };
    // 真实站点把快捷入口包在 .navbar-buttons 里，移端快捷区靠这个选择器定位
    if (!nav.closest('.navbar-buttons')) {
      const wrap = document.createElement('div');
      wrap.className = 'navbar-buttons';
      nav.parentNode.insertBefore(wrap, nav);
      wrap.appendChild(nav);
    }
  }, { menu: MENU_HTML, service: INTELLIGENT_SERVICE_HTML });
}

test('侧边栏一级菜单改用自绘 SVG 图标', async ({ page }) => {
  await loadUrpFixture(page, { fixture: 'home', beforeUserscript: seedSiteMenu });

  const icons = page.locator('#urppp-menus > .urppp-nav-item > .urppp-nav-link > .urppp-nav-icon svg');
  // fixture 自带的「首页」+ 注入的 7 项
  await expect(icons).toHaveCount(8);
  // 站点原字体图标不再留在链接里
  await expect(page.locator('#urppp-menus > .urppp-nav-item > .urppp-nav-link > .fa')).toHaveCount(0);
  // 二级菜单默认不画图标，保持缩进列表干净
  await expect(page.locator('#urppp-menus .urppp-nav-submenu .urppp-nav-icon')).toHaveCount(0);
  // 同一批菜单里图标不能全都一样（兜底图标不该吃掉全部分类）
  const paths = await icons.evaluateAll((nodes) => nodes.map((node) => node.innerHTML));
  expect(new Set(paths).size).toBeGreaterThanOrEqual(6);
});

test('移动端快捷区保留智能服务入口并换成自绘图标', async ({ page }) => {
  await loadUrpFixture(page, { fixture: 'home', viewport: { width: 390, height: 844 }, beforeUserscript: seedSiteMenu });

  const quick = page.locator('#urppp-mobile-quick .urppp-mobile-quick-links');
  await expect(quick).toHaveCount(1);
  const service = quick.locator('.urppp-mobile-quick-link', { hasText: '智能服务' });
  await expect(service).toHaveCount(1);
  await expect(service.locator('svg')).toHaveCount(1);

  // 点击仍然走站点自己的 openIntelligentService
  await expect(service).toHaveAttribute('onclick', /openIntelligentService/);
  await service.evaluate((el) => el.click());
  const calls = await page.evaluate(() => window.__intServiceCalls || 0);
  expect(calls).toBeGreaterThan(0);
});

test('顶栏与用户菜单图标也换成自绘 SVG', async ({ page }) => {
  await loadUrpFixture(page, {
    fixture: 'home',
    viewport: { width: 390, height: 844 },
    beforeUserscript: (page) => page.evaluate((service) => {
      const nav = document.querySelector('.ace-nav');
      const wrap = document.createElement('div');
      wrap.className = 'navbar-buttons';
      nav.parentNode.insertBefore(wrap, nav);
      wrap.appendChild(nav);
      nav.insertAdjacentHTML('afterbegin', '<li><a href="/calendar" title="学校校历"><i class="ace-icon fa fa-calendar"></i><span>学校校历</span></a></li>'
        + '<li><a href="#" onclick="openWorkRestSchedule();return false;" title="作息时间表"><i class="ace-icon fa fa-clock-o"></i><span>作息时间表</span></a></li>'
        + service);
      window.openIntelligentService = () => {};
      window.openWorkRestSchedule = () => {};
    }, INTELLIGENT_SERVICE_HTML),
  });

  // 顶栏菜单不再保留站点字体图标（下拉箭头除外）
  await expect(page.locator('#navbar .ace-nav .urppp-navbar-icon')).not.toHaveCount(0);
  await expect(page.locator('#navbar .ace-nav > li > a > .ace-icon')).toHaveCount(0);
  // 用户菜单四个默认入口也是自绘图标
  await expect(page.locator('#urppp-mobile-user .urppp-mobile-user-action .urppp-nav-icon svg')).toHaveCount(4);
});

test('搜索区只留一个放大镜（按钮图标替换、输入框图标隐藏）', async ({ page }) => {
  await loadUrpFixture(page, { fixture: 'home' });
  await expect(page.locator('#clickdiv svg')).toHaveCount(1);
  await expect(page.locator('#clickdiv .fa, #clickdiv .ace-icon')).toHaveCount(0);
  const inputIcon = await page.evaluate(() => {
    const icon = document.querySelector('#form-search .input-icon i');
    return icon ? getComputedStyle(icon).display : 'missing';
  });
  expect(inputIcon).toBe('none');
});

test('可申请业务方块按钮换成自绘图标', async ({ page }) => {
  await loadUrpFixture(page, {
    fixture: 'home',
    beforeUserscript: (page) => page.evaluate(() => {
      document.getElementById('page-content-template').insertAdjacentHTML('beforeend', `
        <div id="urppp-dashboard" class="urppp-dashboard">
          <a class="btn btn-app btn-info" href="/a" title="补办火车票优惠卡"><i class="iconfont icon-ticket"></i>补办火车票优惠卡</a>
          <a class="btn btn-app btn-info" href="/b" title="补办学生证"><img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" width="16" height="16">补办学生证</a>
          <a class="btn btn-app btn-info" href="/c" title="免修申请"><i class="ace-icon fa fa-file-text-o"></i>免修申请</a>
        </div>`);
    }),
  });
  await page.waitForTimeout(900);
  const tiles = page.locator('#urppp-dashboard .btn-app');
  await expect(tiles.locator('.urppp-app-tile-icon svg')).toHaveCount(3);
  await expect(page.locator('#urppp-dashboard .btn-app i.iconfont, #urppp-dashboard .btn-app img, #urppp-dashboard .btn-app .ace-icon')).toHaveCount(0);
});
