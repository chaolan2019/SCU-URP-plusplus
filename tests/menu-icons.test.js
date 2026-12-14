import test from 'node:test';
import assert from 'node:assert/strict';
import { menuIconSvg, resolveMenuIconKey } from '../src/features/navigation/menu-icons.js';

test('menu icons resolve by menu text', () => {
  assert.equal(resolveMenuIconKey('首页'), 'home');
  assert.equal(resolveMenuIconKey('个人管理'), 'user');
  assert.equal(resolveMenuIconKey('选课管理'), 'course');
  assert.equal(resolveMenuIconKey('教师课堂评价'), 'star');
  assert.equal(resolveMenuIconKey('综合查询'), 'search');
  assert.equal(resolveMenuIconKey('搜索'), 'search');
  assert.equal(resolveMenuIconKey('考务管理'), 'clipboard');
  assert.equal(resolveMenuIconKey('可信证明'), 'shield');
  assert.equal(resolveMenuIconKey('结业管理'), 'graduation');
  assert.equal(resolveMenuIconKey('线上服务'), 'cloud');
  assert.equal(resolveMenuIconKey('智能服务'), 'sparkle');
});

test('top bar and user menu entries resolve to distinct icons', () => {
  assert.equal(resolveMenuIconKey('学校校历'), 'calendar');
  assert.equal(resolveMenuIconKey('2026-2027 秋 第14周 星期一'), 'calendar');
  assert.equal(resolveMenuIconKey('作息时间表'), 'clock');
  assert.equal(resolveMenuIconKey('帮助'), 'headset');
  assert.equal(resolveMenuIconKey('在线反馈'), 'chat');
  assert.equal(resolveMenuIconKey('修改密码'), 'key');
  assert.equal(resolveMenuIconKey('注销'), 'power');
  assert.equal(resolveMenuIconKey('假期'), 'flag');
});

test('menu icons fall back to the site icon class', () => {
  assert.equal(resolveMenuIconKey('某个站点新入口', 'ace-icon fa fa-graduation-cap'), 'graduation');
  assert.equal(resolveMenuIconKey('', 'fa fa-search'), 'search');
});

test('unknown entries get the neutral fallback instead of an empty icon', () => {
  assert.equal(resolveMenuIconKey('站点新模块', ''), 'more');
  assert.equal(resolveMenuIconKey('', ''), 'more');
  assert.match(menuIconSvg({ text: '站点新模块' }), /<svg [^>]*viewBox="0 0 24 24"/);
});

test('service entries in clean mode map to distinct icons', () => {
  const labels = ['空闲教室', '考表', '教学评估', '培养方案', '转专业申请', '补办火车票优惠卡', '补办学生证', '期末成绩缓考申请', '替代课申请', '创新/创业'];
  const keys = labels.map((label) => resolveMenuIconKey(label, ''));
  assert.deepEqual(keys, ['room', 'clipboard', 'star', 'plan', 'swap', 'ticket', 'idcard', 'clipboard', 'swap', 'bulb']);
});

test('menuIconSvg emits a self-contained svg using currentColor', () => {
  const svg = menuIconSvg({ text: '个人管理', size: 16 });
  assert.match(svg, /width="16" height="16"/);
  assert.match(svg, /stroke="currentColor"/);
  assert.match(svg, /aria-hidden="true"/);
  assert.match(svg, /<\/svg>$/);
});
