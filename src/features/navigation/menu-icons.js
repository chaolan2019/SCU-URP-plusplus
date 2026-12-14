/**
 * @file 侧边栏与快捷区的矢量图标集。
 *
 * 统一规格：24×24 viewBox、stroke=currentColor、1.7 线宽、圆头圆角，
 * 与清爽模式已有的 ICO 保持同一套视觉语言，深浅主题都靠 currentColor 自动跟随。
 *
 * 站点菜单文案会随学校改版变化（「应用推荐」→「智能服务」就是例子），
 * 所以匹配顺序是：文案关键词 → 站点图标类名 → 兜底图标。
 */

const SVG_ATTRS = 'viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"';

const ICONS = {
  home: '<path d="M4 10.8 12 4l8 6.8"/><path d="M6.5 9.8V20h11V9.8"/><path d="M10 20v-5.5h4V20"/>',
  cloud: '<path d="M7.2 18.5h9.6a4.1 4.1 0 0 0 .5-8.16A5.6 5.6 0 0 0 6.7 9.6 4.6 4.6 0 0 0 7.2 18.5z"/>',
  sparkle: '<path d="M10.5 4.2 12 8.3l4.1 1.5L12 11.3 10.5 15.4 9 11.3 4.9 9.8 9 8.3z"/><path d="M17.8 14.6l.8 2.1 2.1.8-2.1.8-.8 2.1-.8-2.1-2.1-.8 2.1-.8z"/>',
  user: '<circle cx="12" cy="8.6" r="3.6"/><path d="M5 20c0-3.6 3.1-6 7-6s7 2.4 7 6"/>',
  course: '<path d="M4.4 6.6l1.7 1.7 2.9-3"/><path d="M4.4 12.7l1.7 1.7 2.9-3"/><path d="M4.4 18.8l1.7 1.7 2.9-3"/><path d="M12 7.4h7.6M12 13.4h7.6M12 19.4h7.6"/>',
  star: '<path d="m12 4 2.5 5 5.5.8-4 3.9.95 5.5L12 16.6 7.05 19.2 8 13.7 4 9.8l5.5-.8z"/>',
  book: '<path d="M6.5 4h11v16h-11a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z"/><path d="M6.5 17.2h11"/><path d="M8.8 8h6M8.8 11.5h4"/>',
  search: '<circle cx="10.8" cy="10.8" r="5.8"/><path d="m15.2 15.2 4.6 4.6"/>',
  clipboard: '<rect x="5" y="4.6" width="14" height="15.6" rx="2.2"/><path d="M9.2 4.6V3.5h5.6v1.1"/><path d="m8.8 12.4 2.1 2.1 3.9-4.2"/>',
  shield: '<path d="M12 3.6 5.6 6.1v6c0 4 2.8 7.2 6.4 8.3 3.6-1.1 6.4-4.3 6.4-8.3v-6z"/><path d="m9 12.1 2.1 2.1 4-4.3"/>',
  graduation: '<path d="M3.6 9.6 12 5.2l8.4 4.4L12 14z"/><path d="M7.2 11.6V16c0 1.4 2.1 2.5 4.8 2.5s4.8-1.1 4.8-2.5v-4.4"/>',
  plan: '<rect x="4" y="4" width="6.4" height="4.8" rx="1.2"/><rect x="13.6" y="4" width="6.4" height="4.8" rx="1.2"/><rect x="8.8" y="15.2" width="6.4" height="4.8" rx="1.2"/><path d="M7.2 8.8v3.4h9.6V8.8"/><path d="M12 12.2v3"/>',
  form: '<path d="M6.6 3.8h6.8l4 4v12.4H6.6z"/><path d="M13.4 3.8v4h4"/><path d="M12 12.2v4.6M9.7 14.5h4.6"/>',
  ticket: '<path d="M4 8.4a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v1.1a2.3 2.3 0 0 0 0 4.6v1.5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-1.5a2.3 2.3 0 0 0 0-4.6z"/><path d="M12 7.8v1.6M12 11.2v1.6M12 14.6V16"/>',
  idcard: '<rect x="3.4" y="5.4" width="17.2" height="13.2" rx="2.2"/><circle cx="9" cy="10.4" r="2"/><path d="M6 15.4c.6-1.4 1.7-2 3-2s2.4.6 3 2"/><path d="M15 10h3M15 13h3"/>',
  clock: '<circle cx="12" cy="12" r="7.8"/><path d="M12 7.6V12l3 2"/>',
  swap: '<path d="M4.4 8.8h12"/><path d="m13.6 5.8 3 3-3 3"/><path d="M19.6 15.4H7.6"/><path d="m10.4 12.4-3 3 3 3"/>',
  bulb: '<path d="M9.2 17.2h5.6"/><path d="M10.2 20h3.6"/><path d="M12 3.8a5.4 5.4 0 0 0-3.2 9.8c.5.4.7 1 .7 1.6v.2h5v-.2c0-.6.2-1.2.7-1.6A5.4 5.4 0 0 0 12 3.8z"/>',
  room: '<rect x="4.4" y="4.2" width="15.2" height="15.6" rx="2"/><path d="M4.4 10.4h15.2M12 4.2v15.6"/>',
  calendar: '<rect x="3.8" y="5.2" width="16.4" height="15" rx="2.2"/><path d="M3.8 10h16.4M8.4 3.4v3.6M15.6 3.4v3.6"/>',
  flag: '<path d="M6 3.6v16.8"/><path d="M6 4.8h10.6l-2 3.6 2 3.6H6"/>',
  chat: '<path d="M20 12.3c0 3.4-3.6 6.2-8 6.2-.95 0-1.86-.13-2.7-.37L4.6 19.6l1.1-3.2A5.9 5.9 0 0 1 4 12.3C4 8.9 7.6 6 12 6s8 2.9 8 6.3z"/>',
  headset: '<path d="M5.2 15.4v-3a6.8 6.8 0 0 1 13.6 0v3"/><rect x="3.2" y="14" width="3.8" height="6.4" rx="1.7"/><rect x="17" y="14" width="3.8" height="6.4" rx="1.7"/>',
  key: '<circle cx="8.6" cy="15.4" r="3.4"/><path d="m11 13 7.4-7.4"/><path d="m14.6 6.4 2.6 2.6"/><path d="m16.8 4.2 2.6 2.6"/>',
  power: '<path d="M12 3.8v7.2"/><path d="M7.3 6.4a7 7 0 1 0 9.4 0"/>',
  bell: '<path d="M6.8 16.4V11a5.2 5.2 0 0 1 10.4 0v5.4"/><path d="M4.8 16.4h14.4"/><path d="M10 19.2a2.3 2.3 0 0 0 4 0"/>',
  gear: '<circle cx="12" cy="12" r="2.8"/><path d="M12 3.6v2.2M12 18.2v2.2M4.9 7.8l1.9 1.1M17.2 15.1l1.9 1.1M4.9 16.2l1.9-1.1M17.2 8.9l1.9-1.1"/>',
  more: '<circle cx="6" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="18" cy="12" r="1.5"/>',
};

// 文案优先：站点改版时文案比图标类名稳定
const TEXT_RULES = [
  [/首页|主页/, 'home'],
  [/智能服务|应用推荐|菜单推荐|推荐/, 'sparkle'],
  [/线上服务|服务大厅/, 'cloud'],
  [/个人管理|个人信息|个人中心|学籍|我的/, 'user'],
  [/选课|退课|课程/, 'course'],
  [/评价|评教|评估/, 'star'],
  [/教学资源|资源|教材/, 'book'],
  // 考务要排在「查询/成绩」之前：「期末成绩缓考申请」同时命中两边，缓考才是这张卡的主体
  [/考务|考试|考表|缓考|补考|等级考试/, 'clipboard'],
  [/综合查询|查询|搜索|成绩/, 'search'],
  [/可信证明|证明|证书/, 'shield'],
  [/结业|毕业|学位/, 'graduation'],
  [/培养方案|方案/, 'plan'],
  [/火车票|优惠卡/, 'ticket'],
  [/学生证|证件|一卡通/, 'idcard'],
  [/转专业|替代|调课|换课/, 'swap'],
  [/创新|创业|竞赛|大创/, 'bulb'],
  [/申请|业务/, 'form'],
  [/通知|公告|消息/, 'bell'],
  [/反馈|意见/, 'chat'],
  [/帮助|客服/, 'headset'],
  [/密码/, 'key'],
  [/注销|退出登录|退出/, 'power'],
  [/校历|日历/, 'calendar'],
  [/第\s*\d+\s*周|学年/, 'calendar'],
  [/假期|放假|节假日/, 'flag'],
  [/设置|配置/, 'gear'],
  [/教室/, 'room'],
  [/作息|时间表/, 'clock'],
];

// 站点图标类名兜底：ACE/FA 的类名相对固定
const CLASS_RULES = [
  [/fa-home|icon-home/, 'home'],
  [/fa-user|fa-male|fa-female|icon-user/, 'user'],
  [/fa-list|fa-th-list|fa-check-square/, 'course'],
  [/fa-star|fa-thumbs/, 'star'],
  [/fa-book|fa-file-text-o|fa-archive/, 'book'],
  [/fa-search/, 'search'],
  [/fa-check-square-o|fa-clipboard|fa-pencil-square/, 'clipboard'],
  [/fa-shield|fa-certificate|fa-verified/, 'shield'],
  [/fa-graduation-cap|fa-university/, 'graduation'],
  [/fa-sitemap|fa-diagram/, 'plan'],
  [/fa-clock-o|fa-hourglass/, 'clock'],
  [/fa-exchange|fa-retweet|fa-random/, 'swap'],
  [/fa-lightbulb|fa-rocket|fa-flask/, 'bulb'],
  [/fa-file|fa-edit|fa-pencil|fa-wpforms/, 'form'],
  [/fa-bell|fa-bullhorn/, 'bell'],
  [/fa-cog|fa-gear/, 'gear'],
  [/fa-building|fa-door|fa-home/, 'room'],
  [/fa-calendar/, 'calendar'],
  [/fa-flag/, 'flag'],
  [/fa-question|fa-comment/, 'chat'],
  [/headphones|fa-headset/, 'headset'],
  [/fa-power-off|fa-sign-out/, 'power'],
  [/fa-key|fa-lock/, 'key'],
];

export const MENU_ICON_KEYS = Object.keys(ICONS);

/** 解析某个菜单项该用哪个图标 */
export function resolveMenuIconKey(text, iconClass) {
  const label = String(text || '');
  for (const [pattern, key] of TEXT_RULES) {
    if (pattern.test(label)) return key;
  }
  const classes = String(iconClass || '');
  for (const [pattern, key] of CLASS_RULES) {
    if (pattern.test(classes)) return key;
  }
  return 'more';
}

/** 生成图标 SVG；size 为 CSS 像素边长，strokeWidth 默认略粗一档（菜单图标观感更重） */
export function menuIconSvg({ text, iconClass, size = 18, strokeWidth = 1.9 } = {}) {
  const key = resolveMenuIconKey(text, iconClass);
  const body = ICONS[key] || ICONS.more;
  return `<svg ${SVG_ATTRS} stroke-width="${strokeWidth}" width="${size}" height="${size}" aria-hidden="true" focusable="false">${body}</svg>`;
}
