import {
  alpha,
  darken,
  mixHex,
  normalizeHexColor,
  rgbToHex,
} from '../core/color.js';
import { createFeatureRuntime, defineFeature } from '../core/feature-runtime.js';
import { escapeHtml } from '../core/html.js';
import { mondayOf, toIsoDate } from '../core/term-week.js';
import { normalizeSignaturePayload as normalizeEntry } from '../core/signature.js';
import { gmGet, gmSet, gmGetJson, gmSetJson } from '../core/gm.js';
import { createApplySkinAttr } from '../styles/skins.js';
import { httpText, httpTextSoft } from '../core/http.js';
import {
  DEFAULT_SCHEDULE_JSON_MAPPING,
  buildCustomScheduleJson,
  buildScheduleJsonSource,
  buildXiaoAiScheduleJson,
  validateScheduleJsonMapping,
} from '../features/schedule-export/json-format.js';
import {
  buildScheduleIcs,
  defaultSemesterMonday,
  localDateIso,
  mondayOfDate,
  parseLocalIsoDate,
  scheduleIcsOmissionStats,
} from '../features/schedule-export/ics.js';
import {
  normalizeScheduleExportData,
  schedulePlanCodeFromData,
} from '../features/schedule-export/data-normalize.js';
import { buildScheduleSvg as renderScheduleSvg } from '../features/schedule-export/schedule-image.js';
import { createScheduleExportUi } from '../features/schedule-export/ui.js';
import {
  bindSettingsTabs,
  createSettingsPanelController,
} from '../features/settings/panel-controller.js';
import { buildSettingsPanelHtml } from '../features/settings/panel-template.js';
import { createPluginManager } from '../features/plugin-manager/index.js';
import { createOnboardingController } from '../features/onboarding/index.js';
import { createDataApi } from '../features/plugin-manager/data-api.js';
import { createActionApi } from '../features/plugin-manager/action-api.js';
import { createJsonSettingsController } from '../features/settings/json-settings.js';
import { createConfigBackupController } from '../features/settings/config-backup.js';
import {
  normalizeCustomIdentity,
  normalizePrivacySettings,
} from '../features/settings/privacy-model.js';
import { createPrivacySettingsController } from '../features/settings/privacy-settings.js';
import { createThemeSettingsController } from '../features/settings/theme-controller.js';
import {
  BACKGROUND_KEY,
  applyBackground,
  createBackgroundController,
  isVideoBackground,
  normalizeBackground,
  prewarmBackground,
  refreshBackgroundContrast,
  syncBackgroundVideoForCleanMode,
  waitBackgroundReady,
} from '../features/settings/background.js';
import { syncThemeSettingsControls } from '../features/settings/theme-settings.js';
import {
  isBusinessDataTable as classifyBusinessDataTable,
  isNoticeBulletText,
  isNoticeListTable as classifyNoticeListTable,
  isNoticePageContext as detectNoticePageContext,
} from '../features/table-beautify/table-classification.js';
import { createTableWrapper } from '../features/table-beautify/table-wrapper.js';
import { createTableInlineStyleScrubber } from '../features/table-beautify/inline-style-scrub.js';
import { createNoticeTableLifecycle } from '../features/table-beautify/notice-lifecycle.js';
import { createNoticeTableSurface } from '../features/table-beautify/notice-surface.js';
import { createNoticeTableBeautifier } from '../features/table-beautify/notice-tables.js';
import {
  cloneNativePdfStage,
  exportNativePdfIsolated,
  isNativePdfIsolationActive,
} from '../features/schedule-export/native-pdf.js';
import { createPlanTreeEnhance } from '../features/plan-enhance/plan-tree-enhance.js';
import { parseSchoolCatalog, parseStudentCollege, parseTermOptions, parseTermSchedule } from '../features/plan-enhance/plan-course-evidence.js';
import { loadMeiyuCodes } from '../features/plan-enhance/meiyu-courses.js';
import { loadPlanCreditProgress } from '../features/plan-enhance/plan-credit-reader.js';
import { startCourseSelectEnhance } from '../features/course-select/index.js';
import featureStyles from '../styles/features.css';
import internalStyles from '../styles/internal.css';
import calendarStyles from '../styles/calendar.css';
import planTreeStyles from '../styles/pages/plan-tree.css';
import curriculumDrawerStyles from '../styles/pages/curriculum-drawer.css';
import weekScheduleStyles from '../styles/pages/week-schedule.css';
import workRestScheduleStyles from '../styles/pages/work-rest-schedule.css';
import roomSelectorStyles from '../styles/pages/room-selector.css';
import scheduleCardStyles from '../styles/schedule-cards.css';
import { startNativeLoaderWatcher } from '../features/boot/native-loaders.js';
import {
  buildMaterialSchemeVars,
  buildSchemePreview,
  listSchemePreviews as listMaterialSchemePreviews,
} from '../core/material-scheme.js';
import { createLoginFeature } from '../features/login/index.js';
import { createPlanTreeBeautifier } from '../features/pages/plan-tree.js';
import { createWeekScheduleFixer } from '../features/pages/week-schedule.js';
import { createCurriculumDrawerBeautifier } from '../features/pages/curriculum-drawer.js';
import { createUpdateFeature } from '../features/updater/index.js';
import { createQueryFormsBeautifier } from '../features/pages/query-forms.js';
import { createPersonalDisplayController } from '../features/privacy/display.js';
import { createCleanModeLoaders } from '../features/clean-mode/loaders.js';
import { createStoreFeature } from '../features/store/index.js';
import scheduleExportStyles from '../styles/schedule-export.css';
import settingsStyles from '../styles/settings.css';
import tableBeautifyStyles from '../styles/table-beautify.css';
import planEnhanceStyles from '../styles/plan-enhance.css';
import courseSelectStyles from '../styles/pages/course-select.css';
import navigationStyles from '../styles/navigation.css';
import cleanModeStyles from '../styles/clean-mode.css';
import dashboardStyles from '../styles/dashboard.css';
import scoreAnalysisStyles from '../styles/score-analysis.css';
import mobileStyles from '../styles/mobile.css';
import menuRecommendStyles from '../styles/menu-recommend.css';
import uiMotionStyles from '../styles/ui-motion.css';
import {
  enhanceClearableInputs,
  enhanceSwitchesAndSliders,
  syncClearableInputs,
} from '../features/ui-motion/index.js';
import { createToastStack } from '../features/ui-motion/toast-stack.js';
import { startLayerGuard } from '../features/layer-guard/index.js';
import { startDrawerOffsetSync } from '../features/drawer-offset-sync/index.js';
import { installConfirmDialog } from '../features/confirm-dialog/index.js';
import { createCleanModeState } from '../features/clean-mode/state.js';
import { createCleanModeDataLoader } from '../features/clean-mode/data.js';
import { createCleanModeRenderer } from '../features/clean-mode/render.js';
import { createCleanModeUI } from '../features/clean-mode/ui.js';
import { createCleanModeController } from '../features/clean-mode/controller.js';
import { CLEAN_SIZE_KEY, createCleanSizeController } from '../features/clean-mode/layout-size.js';
import { ensureCalendarData } from '../features/interactive-calendar/index.js';
import { createDashboardController } from '../features/dashboard/dashboard.js';
import { createScoreAnalysisController } from '../features/score-analysis/controller.js';
import { createScoreAnalysisData } from '../features/score-analysis/data.js';
import {
  SCORE_SNAPSHOT_KEY,
  commitScoreSnapshot,
  detectNewScores,
  scoreItemKey,
} from '../features/score-analysis/sandbox.js';
import { bandsChartSvg as renderScoreBandsChart, trendChartSvg as renderScoreTrendChart } from '../features/score-analysis/charts.js';
import { createBreadcrumbController } from '../features/navigation/breadcrumb.js';
import { createSidebarController } from '../features/navigation/sidebar.js';
import { createNavbarController } from '../features/navigation/navbar.js';
import { menuIconSvg } from '../features/navigation/menu-icons.js';

// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2026 Chao_Lan

(function () {
  'use strict';

  // 与脚本头 @version 保持同步
  const URPPP_VERSION = '2.4.2';

  // @match 需要覆盖 SCU 子域名以兼容脚本运行环境，但主站美化严格限定在两个旧版 URP 入口。
  // 其他 SCU 站点在任何 DOM/CSS/viewport 副作用发生前退出，避免被误套用整套教务美化。
  const MAIN_BEAUTIFY_HOSTS = new Set(['zhjw.scu.edu.cn', '202.115.47.141']);
  const isMainBeautifyTarget = location.protocol === 'http:'
    && MAIN_BEAUTIFY_HOSTS.has(String(location.hostname || '').toLowerCase());

  // 非教务站点只做清理，不注入任何东西：如果页面里残留品牌 favicon（旧版本、
  // 重复安装的脚本或同源缓存注入），把它移除，避免标签页图标被带过去。
  function cleanupForeignBrandFavicon() {
    try {
      const head = document.head || document.documentElement;
      if (!head) return;
      const remove = () => {
        head.querySelectorAll('link[rel]').forEach((link) => {
          const rel = (link.getAttribute('rel') || '').toLowerCase();
          if (!rel.includes('icon') || rel.includes('apple-touch')) return;
          const href = link.getAttribute('href') || '';
          if (href.startsWith('data:image/png;base64,')) link.remove();
        });
      };
      remove();
      if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', remove, { once: true });
      }
      if (typeof MutationObserver === 'function') {
        const observer = new MutationObserver(remove);
        observer.observe(head, { childList: true, subtree: true });
        setTimeout(() => observer.disconnect(), 4000);
      }
    } catch (_) { /* ignore */ }
  }

  if (!isMainBeautifyTarget) cleanupForeignBrandFavicon();

  // 统一认证页(id.scu)：主插件不做任何美化，仅作为宿主注入辅助插件(登录助手/2FA/会话保持)
  // 避免主插件的样式/布局污染统一认证网站界面，同时保留辅助插件的登录相关功能
  if (/^id\./i.test(String(location.hostname || ''))) {
    try {
      const authPlugin = createPluginManager({
        GM: {
          getValue: typeof GM_getValue === 'function' ? GM_getValue : null,
          setValue: typeof GM_setValue === 'function' ? GM_setValue : null,
          xmlHttp: typeof GM_xmlhttpRequest === 'function' ? GM_xmlhttpRequest : null,
          addStyle: typeof GM_addStyle === 'function' ? GM_addStyle : null,
        },
        doc: document,
        hostInfo: { version: URPPP_VERSION },
        uiDeps: { openSubpanel: () => {} },
      });
      const boot = () => { try { authPlugin.bootFromCache('assist'); } catch (_) { /* ignore */ } };
      if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
      else boot();
    } catch (_) { /* ignore */ }
    return;
  }
  // 保留宽泛 @match，但非两个主站入口不执行主插件，避免 HTTPS/其他 SCU 子站被误美化。
  if (!isMainBeautifyTarget) return;
  // 考表使用教务原页，避免在内层重复启动壁纸、导航及插件宿主。
  if (window.frameElement?.classList.contains('uc-exam-frame')) return;

  // ===== 移动端早期适配（UA 检测，document-start 阶段执行） =====
  // 教务系统部分页面无 viewport meta：手机浏览器默认按 980px 布局渲染再整体缩放，
  // 叠加插件媒体查询后布局错乱。UA 命中移动端时注入 viewport 让视口等于真实设备宽度，
  // 并给 <html> 打 urppp-mobile 标记供后续功能（如移动端清爽模式）引用。
  try {
    const UA = (typeof navigator !== 'undefined' && navigator.userAgent) || '';
    if (/Android|iPhone|iPad|iPod|Mobile/i.test(UA)) {
      if (document.documentElement) {
        document.documentElement.classList.add('urppp-mobile');
      }
      let viewportMeta = document.querySelector('meta[name="viewport"]');
      if (!viewportMeta) {
        viewportMeta = document.createElement('meta');
        viewportMeta.name = 'viewport';
        viewportMeta.content = 'width=device-width, initial-scale=1';
        (document.head || document.documentElement || document).appendChild(viewportMeta);
      }
    }
  } catch (_) { /* viewport 注入失败不影响插件其余功能 */ }

  const URPPP_UPDATE = {
    mainRaw: 'https://raw.githubusercontent.com/chaolan2019/SCU-URP-plusplus/main/urppp.user.js',
    assistRaw: 'https://raw.githubusercontent.com/chaolan2019/SCU-URP-plusplus/main/urpppp.user.js',
    repo: 'https://github.com/chaolan2019/SCU-URP-plusplus',
    changelogPage: 'https://github.com/chaolan2019/SCU-URP-plusplus/blob/main/CHANGELOG.md',
    greasySearch: 'https://greasyfork.org/zh-CN/scripts?q=SCU+URP%2B%2B',
    // 多源探测：GitHub（权威）优先，Gitee 次之（国内直连），jsDelivr 兑底
    versionJson: 'version.json',
    sourceUrls: (file) => [
      `https://raw.githubusercontent.com/chaolan2019/SCU-URP-plusplus/main/${file}`,
      `https://gitee.com/chaolan2026/SCU-URP-plusplus/raw/main/${file}`,
      `https://cdn.jsdelivr.net/gh/chaolan2019/SCU-URP-plusplus@main/${file}`,
    ],
  };
  const AUTO_UPDATE_KEY = 'urppp_auto_update_check_v1';
  const PRELOAD_KEY = 'urppp_global_preload_v1';
  const SCORE_ALERT_KEY = 'urppp_score_alert_enabled_v1';
  const SKIN_TRANSITION_KEY = 'urppp_skin_transition_v1';
  const SKIN_KEY = 'urppp_skin_v1';
  const SKIN_CATALOG = [
    { id: 'apple', name: '类Apple风格', desc: '系统灰底、链接蓝、大圆角与轻阴影，默认精修方向。', ready: true, dark: true, dynamic: true, installed: true, builtin: true, version: '1.0.0', author: 'Chao_Lan', repo: 'https://github.com/chaolan2019/SCU-URP-plusplus', caps: { scope: 'app', allowJS: false } },
    { id: 'editorial', name: '编辑杂志', desc: '衬线标题、无框版面与淡分割线。支持暗色，不支持动态配色。', ready: true, dark: true, dynamic: false, installed: true, builtin: true, version: '1.0.1', author: 'Chao_Lan', repo: 'https://github.com/chaolan2019/SCU-URP-plusplus', caps: { scope: 'app', allowJS: false } },
    { id: 'flat', name: '极简扁平', desc: '无阴影、硬边与纯色层次，冷硬清晰。', ready: true, dark: true, dynamic: true, installed: false, version: '1.0.0', author: 'Chao_Lan', repo: 'https://github.com/chaolan2019/SCU-URP-plusplus', caps: { scope: 'app', allowJS: false } },
    { id: 'organic', name: '自然有机', desc: '奶油底与大地色，温暖圆角。不支持动态配色。', ready: true, dark: true, dynamic: false, installed: false, version: '1.0.0', author: 'Chao_Lan', repo: 'https://github.com/chaolan2019/SCU-URP-plusplus', caps: { scope: 'app', allowJS: false } },
    { id: 'brutal', name: '新野兽派', desc: '高对比画布、粗边框与硬阴影。支持暗色，不支持动态配色。', ready: true, dark: true, dynamic: false, palettes: true, installed: false, version: '1.0.0', author: 'Chao_Lan', repo: 'https://github.com/chaolan2019/SCU-URP-plusplus', caps: { scope: 'app', allowJS: false } },
    { id: 'neu', name: '新拟物', desc: '同色双阴影凸起/内凹，立体柔和。支持暗色，不支持动态配色。', ready: true, dark: true, dynamic: false, installed: false, version: '1.0.0', author: 'Chao_Lan', repo: 'https://github.com/chaolan2019/SCU-URP-plusplus', caps: { scope: 'app', allowJS: false } },
  ];

  // 最早阶段：最高优先级遮罩盖住未美化界面，完成后淡入。
  // 智能应用推荐页例外：它作为弹窗内层文档时，宿主已用主题底色打好底，
  // 这层自遮只会慢一拍，还会把加载遮罩露出来，因此整段跳过。
  const hostedInLayer = isMenuRecommendPage();
  const bodyVeil = hostedInLayer ? '' : [
    'html:not(.urppp-ready) body {',
    '  opacity: 0 !important;',
    '  pointer-events: none !important;',
    '}',
  ].join('\n');
  const bootLoaderVeil = hostedInLayer ? 'display: none !important;' : '';
  const earlyStyle = GM_addStyle(`
    html, body { background: var(--bg, #F5F5F7) !important; color: var(--text, #1D1D1F) !important; }
    /* 未就绪时隐藏页面主体，避免 ACE 原样式闪现 */
    ${bodyVeil}
    html.urppp-ready body,
    body.urppp-ready {
      opacity: 1 !important;
      pointer-events: auto !important;
      transition: opacity .2s ease !important;
    }
    #urppp-boot-loader {
      position: fixed !important;
      inset: 0 !important;
      z-index: 2147483647 !important;
      display: flex !important;
      align-items: center !important;
      justify-content: center !important;
      flex-direction: column !important;
      gap: 14px !important;
      margin: 0 !important;
      padding: 0 !important;
      background: var(--bg, #F5F5F7) !important;
      color: var(--text, #0F172A) !important;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif !important;
      transition: opacity .28s cubic-bezier(0.16, 1, 0.3, 1), visibility .28s ease, background-color .2s ease !important;
      pointer-events: all !important;
      ${bootLoaderVeil}
    }
    #urppp-boot-loader.urppp-boot-hide {
      opacity: 0 !important;
      visibility: hidden !important;
      pointer-events: none !important;
    }
    #urppp-boot-loader.urppp-boot-hide .urppp-cube {
      animation: none !important;
    }
    #urppp-boot-loader .urppp-boot-text {
      font-size: 13px !important;
      color: var(--text-secondary, #64748B) !important;
      letter-spacing: 0.4px !important;
    }
    /* 立方体旋转 loading：浅色、扁平 */
    .urppp-cube-scene {
      width: 48px;
      height: 48px;
      perspective: 220px;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .urppp-cube {
      width: 26px;
      height: 26px;
      position: relative;
      transform-style: preserve-3d;
      animation: urppp-cube-spin 1.35s linear infinite;
    }
    .urppp-cube-face {
      position: absolute;
      inset: 0;
      border: 1.5px solid var(--border, #E2E8F0);
      background: var(--surface, #FFFFFF);
      border-radius: 2px;
      box-sizing: border-box;
      box-shadow: none;
      opacity: 0.95;
    }
    .urppp-cube-face.front  { transform: translateZ(13px); background: var(--input-bg, #F8FAFC); border-color: var(--text-muted, #94A3B8); }
    .urppp-cube-face.back   { transform: rotateY(180deg) translateZ(13px); background: var(--surface, #FFFFFF); border-color: var(--border, #E2E8F0); }
    .urppp-cube-face.right  { transform: rotateY(90deg) translateZ(13px); background: var(--input-bg, #F8FAFC); border-color: var(--border, #E2E8F0); }
    .urppp-cube-face.left   { transform: rotateY(-90deg) translateZ(13px); background: var(--input-bg, #F8FAFC); border-color: var(--border, #E2E8F0); }
    .urppp-cube-face.top    { transform: rotateX(90deg) translateZ(13px); background: var(--surface, #FFFFFF); border-color: var(--text-muted, #94A3B8); }
    .urppp-cube-face.bottom { transform: rotateX(-90deg) translateZ(13px); background: var(--bg, #F5F5F7); border-color: var(--border, #E2E8F0); }
    #urppp-boot-loader .urppp-cube-scene { width: 64px; height: 64px; perspective: 280px; }
    #urppp-boot-loader .urppp-cube { width: 34px; height: 34px; }
    #urppp-boot-loader .urppp-cube-face {
      border-width: 1.5px;
      border-color: var(--border, #E2E8F0);
    }
    #urppp-boot-loader .urppp-cube-face.front  { transform: translateZ(17px); background: var(--input-bg, #F8FAFC); border-color: var(--text-muted, #94A3B8); }
    #urppp-boot-loader .urppp-cube-face.back   { transform: rotateY(180deg) translateZ(17px); background: var(--surface, #FFFFFF); }
    #urppp-boot-loader .urppp-cube-face.right  { transform: rotateY(90deg) translateZ(17px); background: var(--input-bg, #F8FAFC); }
    #urppp-boot-loader .urppp-cube-face.left   { transform: rotateY(-90deg) translateZ(17px); background: var(--input-bg, #F8FAFC); }
    #urppp-boot-loader .urppp-cube-face.top    { transform: rotateX(90deg) translateZ(17px); background: var(--surface, #FFFFFF); border-color: var(--text-muted, #94A3B8); }
    #urppp-boot-loader .urppp-cube-face.bottom { transform: rotateX(-90deg) translateZ(17px); background: var(--bg, #F5F5F7); }
    @keyframes urppp-cube-spin {
      0%   { transform: rotateX(-12deg) rotateY(0deg); }
      100% { transform: rotateX(-12deg) rotateY(360deg); }
    }
    @keyframes urppp-spin {
      to { transform: rotate(360deg); }
    }
    /* 原生 loading 图：先藏起来，JS 会替换成 SVG */
    img[src*="pageloading" i],
    img[src*="page-loading" i],
    img[src*="/loading" i],
    img[src*="Loading.gif"],
    .view-pre-loading,
    .pageloading,
    .pre-loading {
      opacity: 0 !important;
      width: 0 !important;
      height: 0 !important;
      position: absolute !important;
      pointer-events: none !important;
    }
    .urppp-inline-loader {
      display: inline-flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 10px;
      padding: 12px;
      min-height: 64px;
      color: #64748B !important;
      font-size: 13px !important;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif !important;
      box-sizing: border-box !important;
    }
    /* 分页/表格遮罩：绝不注入 DOM；只在可见时用 CSS 转圈，站点 display:none 即可彻底消失 */
    [id^="div_page_loading"],
    [id*="page_loading"],
    [id$="_loading"],
    div[id*="page_loading"] {
      background: transparent !important;
      background-image: none !important;
    }
    [id^="div_page_loading"] img,
    [id*="page_loading"] img {
      display: none !important;
      opacity: 0 !important;
      width: 0 !important;
      height: 0 !important;
    }
    /* 清掉我们误注入的节点视觉 */
    [id^="div_page_loading"] .urppp-inline-loader,
    [id*="page_loading"] .urppp-inline-loader,
    [id^="div_page_loading"] svg,
    [id*="page_loading"] svg {
      display: none !important;
      visibility: hidden !important;
      width: 0 !important;
      height: 0 !important;
      opacity: 0 !important;
    }
    /* 分页遮罩：不注入、不伪元素转圈，只藏原生 gif，避免卡住/卡死 */
    [id^="div_page_loading"]::before,
    [id*="page_loading"]::before {
      content: none !important;
      display: none !important;
    }
    .urppp-inline-loader .urppp-cube-scene {
      width: 40px !important;
      height: 40px !important;
      perspective: 200px !important;
    }
    .urppp-inline-loader .urppp-cube {
      width: 20px !important;
      height: 20px !important;
    }
    .urppp-inline-loader .urppp-cube-face {
      border-color: var(--border, #E2E8F0) !important;
      border-width: 1.5px !important;
      background: var(--surface, #FFFFFF) !important;
    }
    .urppp-inline-loader .urppp-cube-face.front  { transform: translateZ(10px) !important; background: var(--input-bg, #F8FAFC) !important; border-color: var(--text-muted, #94A3B8) !important; }
    .urppp-inline-loader .urppp-cube-face.back   { transform: rotateY(180deg) translateZ(10px) !important; background: var(--surface, #FFFFFF) !important; }
    .urppp-inline-loader .urppp-cube-face.right  { transform: rotateY(90deg) translateZ(10px) !important; background: var(--input-bg, #F8FAFC) !important; }
    .urppp-inline-loader .urppp-cube-face.left   { transform: rotateY(-90deg) translateZ(10px) !important; background: var(--input-bg, #F8FAFC) !important; }
    .urppp-inline-loader .urppp-cube-face.top    { transform: rotateX(90deg) translateZ(10px) !important; background: var(--surface, #FFFFFF) !important; border-color: var(--text-muted, #94A3B8) !important; }
    .urppp-inline-loader .urppp-cube-face.bottom { transform: rotateX(-90deg) translateZ(10px) !important; background: var(--bg, #F5F5F7) !important; }
    .center:has(> img[src*="pageloading" i]),
    .center:has(> .urppp-inline-loader),
    .modal-content .center {
      min-height: 80px !important;
      display: flex !important;
      flex-direction: column !important;
      align-items: center !important;
      justify-content: center !important;
    }
    /* layui-layer 原生 loading（背景图 loading-0.gif） */
    .layui-layer-loading,
    .layui-layer-loading0,
    .layui-layer-loading1,
    .layui-layer-loading2,
    .layui-layer-dialog.layui-layer-loading,
    .layui-layer-content.layui-layer-loading0,
    .layui-layer-content.layui-layer-loading1,
    .layui-layer-content.layui-layer-loading2 {
      background: transparent !important;
      background-image: none !important;
      background-color: transparent !important;
      box-shadow: none !important;
      border: none !important;
    }
    .layui-layer-dialog.layui-layer-loading,
    .layui-layer.layui-layer-loading {
      background: transparent !important;
      background-image: none !important;
      box-shadow: none !important;
      border: none !important;
    }
    .layui-layer-loading .layui-layer-content,
    .layui-layer-content.layui-layer-loading0,
    .layui-layer-content.layui-layer-loading1,
    .layui-layer-content.layui-layer-loading2 {
      width: 72px !important;
      height: 72px !important;
      background: transparent !important;
      background-image: none !important;
      position: relative !important;
    }
    /* 未注入时，伪元素兜底：旋转方块 */
    .layui-layer-content.layui-layer-loading0:not(:has(.urppp-inline-loader))::before,
    .layui-layer-content.layui-layer-loading1:not(:has(.urppp-inline-loader))::before,
    .layui-layer-content.layui-layer-loading2:not(:has(.urppp-inline-loader))::before,
    .layui-layer-loading .layui-layer-content:not(:has(.urppp-inline-loader))::before {
      content: '' !important;
      position: absolute !important;
      left: 50% !important;
      top: 50% !important;
      width: 20px !important;
      height: 20px !important;
      margin: -10px 0 0 -10px !important;
      border: 1.5px solid var(--border, #E2E8F0) !important;
      border-radius: 2px !important;
      background: var(--input-bg, #F8FAFC) !important;
      box-sizing: border-box !important;
      animation: urppp-cube-spin 1.15s linear infinite !important;
      transform-style: preserve-3d !important;
    }
    .layui-layer-loading .urppp-inline-loader,
    .layui-layer-content .urppp-inline-loader {
      width: 100% !important;
      height: 100% !important;
      min-height: 0 !important;
      padding: 0 !important;
      gap: 0 !important;
    }
  `);
  if (earlyStyle) earlyStyle.id = 'urppp-early-style';

  startNativeLoaderWatcher(window, document);

  const THEME_KEY = 'urppp_theme_v3';
  const ACCENT_KEY = 'urppp_accent_v1';
  const ACCENT_PRESETS_KEY = 'urppp_accent_presets_v1';
  const SCHEME_KEY = 'urppp_scheme_v1';
  const THEME_FOLLOW_KEY = 'urppp_theme_follow_system_v1';
  const CLEAN_DEFAULT_KEY = 'urppp_clean_default_v1';
  const CLEAN_ANALYSIS_KEY = 'urppp_clean_analysis_v1'; // tab | direct
  const APPLE_EDGE_KEY = 'urppp_apple_edge_line_v1';
  const FOLLOW_DYNAMIC_KEY = 'urppp_follow_use_dynamic_v1';
  const BRUTAL_PALETTE_KEY = 'urppp_brutal_palette_v1';
  const BRUTAL_ACTIVE_PALETTE_KEY = 'urppp_brutal_active_palette_v1';
  const PRIVACY_SETTINGS_KEY = 'urppp_privacy_v1';
  const CUSTOM_IDENTITY_KEY = 'urppp_custom_identity_v1';
  const SCHEDULE_FIRST_MONDAY_KEY = 'urppp_schedule_first_monday_v1';
  const SCHEDULE_JSON_FORMAT_KEY = 'urppp_schedule_json_format_v1';
  const DIRECT_EDIT_LABELS = {
    completedCourses: '已修课程', failedCourses: '未及格课程', majorGpa: '主修绩点',
    majorPlan: '主修方案', remainingCourses: '待修课程',
    passingTotalCredit: '全部及格总学分', passingAvgScore: '全部及格平均成绩', passingAvgGpa: '全部及格平均绩点',
    passingRequiredCredit: '全部及格必修学分', passingRequiredAvg: '全部及格必修平均', passingRequiredGpa: '全部及格必修绩点',
    schemeTotalCredit: '方案总学分', schemeAvgScore: '方案平均成绩', schemeAvgGpa: '方案平均绩点',
    schemeRequiredCredit: '方案必修学分', schemeRequiredAvg: '方案必修平均', schemeRequiredGpa: '方案必修绩点'
  };
  let scheduleJsonFormatRecoveryMessage = '';
  const DEFAULT_ACCENT_PRESETS = ['#1E3A5F', '#B53434', '#0F766E', '#7C3AED', '#C2410C', '#0369A1', '#BE185D', '#365314'];
  const DEFAULT_SEED = '#B53434';
  const BRUTAL_DEFAULT_PALETTE = 'pink';
  const BRUTAL_PALETTES = [
    { id: 'pink', name: '高能粉', desc: '默认配色，热粉强调与酸性绿辅助', accent: '#FF006E', secondary: '#CCFF00', info: '#00D9FF', warning: '#FF9500' },
    { id: 'acid', name: '酸性绿', desc: '酸性绿强调与热粉辅助', accent: '#CCFF00', secondary: '#FF006E', info: '#00D9FF', warning: '#FF9500' },
    { id: 'cyan', name: '电子蓝', desc: '电子蓝强调与亮橙辅助', accent: '#00D9FF', secondary: '#FF9500', info: '#CCFF00', warning: '#FF006E' },
    { id: 'orange', name: '亮橙', desc: '亮橙强调与电子蓝辅助', accent: '#FF9500', secondary: '#00D9FF', info: '#CCFF00', warning: '#FF006E' },
  ];
  const DEFAULT_SCHEME = 'tonal'; // 默认就有可见卡片染色；要白卡选 paper

  // Material You 风格方案：同一 seed 派生多套角色色
  // 约定：仅「纯白卡片」接近白卡；其余方案卡片必须可见染色
  const SCHEME_DEFS = [
    { id: 'paper', name: '纯白卡片', desc: '卡片保持白，仅强调色跟种子' },
    { id: 'tonal', name: '色调点缀', desc: '背景轻染，卡片带同色相浅底' },
    { id: 'soft', name: '柔和粉彩', desc: '卡片明显粉彩/浅色，低对比' },
    { id: 'vibrant', name: '鲜艳', desc: '背景与卡片都更有色，主色更饱和' },
    { id: 'expressive', name: '表现力', desc: '双色拼色：卡片跟主色，背景走协调次色' }
  ];

  // 顶栏导航：主题圆点、设置入口、搜索对齐与用户项（navigation/navbar.js）
  const {
    handleThemeDotClick,
    injectNavbarThemeSwitch,
    rebuildNavbar,
    syncNavbarThemeUI,
    syncThemeDotGroup,
  } = createNavbarController({
    theme: {
      BRUTAL_DEFAULT_PALETTE,
      DEFAULT_SEED,
      applyTheme,
      buildSchemePreview,
      getAccent,
      getBrutalActivePalette,
      getBrutalPaletteById,
      getBrutalSelectedPalette,
      getCurrent,
      getScheme,
      getSkin,
      isThemeModeAvailable,
      setBrutalPalette,
      skinSupportsDark,
      skinSupportsDynamic,
      skinSupportsFixedPalettes,
    },
    settings: {
      ensureSettingsPanel,
      openSettingsPanel,
      syncSettingsPanelUI,
    },
  });

  function bindDesktopNavbarSearch() {
    try {
      const narrow = !!(window.matchMedia && window.matchMedia('(max-width: 640px)').matches);
      if (narrow) return;
      const navbar = document.getElementById('navbar');
      const aceNav = navbar?.querySelector('.ace-nav');
      if (!navbar || !aceNav) return;

      let host = document.getElementById('intellegenceUDiv');
      let button = document.getElementById('clickdiv');
      let formSearch = document.getElementById('form-search');
      if (!host) {
        const item = document.createElement('li');
        item.className = 'green urppp-search-item';
        host = document.createElement('div');
        host.id = 'intellegenceUDiv';
        item.appendChild(host);
        aceNav.appendChild(item);
      }
      // 无论新建还是已有，搜索项都紧贴“帮助/客服”按钮左边；找不到则放到用户项前靠右
      const searchItem = host.closest('li') || host.parentElement;
      const helpItem = Array.from(aceNav.children).find((li) => {
        const a = li.querySelector(':scope > a');
        if (!a) return false;
        const href = a.getAttribute('href') || '';
        const title = (a.getAttribute('title') || '') + ' ' + (a.textContent || '');
        return href.includes('customerServiceCenter')
          || /help|service|support/i.test(href)
          || !!a.querySelector('.glyphicon-headphones, .fa-headphones, .fa-question-circle, .fa-life-ring')
          || /帮助|客服|服务|帮助中心/i.test(title);
      });
      const userItem = Array.from(aceNav.children).find((li) => li.classList.contains('light-blue'));
      const anchor = helpItem || userItem || null;
      if (anchor && searchItem && anchor !== searchItem) {
        const isBefore = (searchItem.compareDocumentPosition(anchor) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
        if (!isBefore) {
          aceNav.insertBefore(searchItem, anchor);
        }
      }
      if (searchItem && !searchItem.classList.contains('urppp-search-item')) searchItem.classList.add('urppp-search-item');
      const hostItem = searchItem;
      if (!button) {
        button = document.createElement('button');
        button.type = 'button';
        button.id = 'clickdiv';
        button.setAttribute('aria-label', '搜索功能');
        button.innerHTML = '<i class="fa fa-search" id="clicki" aria-hidden="true"></i>';
        host.appendChild(button);
      } else {
        button.removeAttribute('onclick');
        button.setAttribute('role', 'button');
        button.setAttribute('aria-label', '搜索功能');
      }
      // 按钮水平位置：原生 left:-32px 会重叠进输入框区域，调到 8px 靠右贴帮助按钮
      button.style.setProperty('left', '8px', 'important');
      button.style.setProperty('position', 'relative', 'important');
      button.style.setProperty('z-index', '31', 'important');
      if (!formSearch) {
        formSearch = document.createElement('div');
        formSearch.id = 'form-search';
        formSearch.className = 'nav-search';
        formSearch.innerHTML = '<form class="form-search"><span class="input-icon"><input type="text" placeholder="查找功能..." class="nav-search-input" id="search-input" autocomplete="off"><i class="ace-icon fa fa-search" aria-hidden="true"></i></span></form>';
      }
      // 保持 form-search 在按钮所在 li 内，随按钮定位；不拖到 navbar 右侧
      if (hostItem && formSearch.parentElement !== hostItem) hostItem.appendChild(formSearch);
      if (hostItem) hostItem.style.setProperty('position', 'relative', 'important');
      formSearch.classList.add('urppp-desktop-search');
      formSearch.style.setProperty('position', 'absolute', 'important');
      formSearch.style.setProperty('top', '50%', 'important');
      formSearch.style.setProperty('right', '24px', 'important');
      formSearch.style.setProperty('left', 'auto', 'important');
      formSearch.style.setProperty('transform', 'translateY(-50%)', 'important');
      formSearch.style.setProperty('width', formSearch.dataset.open === '1' ? 'min(240px, calc(100vw - 24px))' : '0px', 'important');
      formSearch.style.setProperty('max-width', 'calc(100vw - 24px)', 'important');
      formSearch.style.setProperty('opacity', formSearch.dataset.open === '1' ? '1' : '0', 'important');
      formSearch.style.setProperty('pointer-events', formSearch.dataset.open === '1' ? 'auto' : 'none', 'important');
      formSearch.style.setProperty('z-index', '1200', 'important');
      formSearch.style.setProperty('margin', '0', 'important');
      // 只保留原生搜索框本身，外围不再包面板背景
      formSearch.style.setProperty('background', 'transparent', 'important');
      formSearch.style.setProperty('border', '0 solid transparent', 'important');
      formSearch.style.setProperty('box-shadow', 'none', 'important');
      formSearch.style.setProperty('overflow', 'visible', 'important');
      formSearch.style.setProperty('transition', 'width .2s ease, opacity .2s ease', 'important');

      const input = formSearch.querySelector('#search-input');
      const innerForm = formSearch.querySelector('form');
      if (!input || !innerForm) return;
      innerForm.style.setProperty('display', 'block', 'important');
      innerForm.style.setProperty('margin', '0', 'important');
      innerForm.style.setProperty('padding', '10px', 'important');
      const icon = formSearch.querySelector('.input-icon');
      if (icon) {
        icon.style.setProperty('display', 'block', 'important');
        icon.style.setProperty('position', 'relative', 'important');
      }
      input.style.setProperty('display', 'block', 'important');
      input.style.setProperty('width', '100%', 'important');
      input.style.setProperty('height', '36px', 'important');
      input.style.setProperty('box-sizing', 'border-box', 'important');
      input.style.setProperty('padding', '0 12px', 'important');
      input.style.setProperty('border', '1px solid var(--border)', 'important');
      input.style.setProperty('border-radius', 'var(--radius-sm)', 'important');
      input.style.setProperty('background', 'var(--input-bg)', 'important');
      input.style.setProperty('color', 'var(--text)', 'important');

      const setOpen = (open) => {
        formSearch.dataset.open = open ? '1' : '0';
        formSearch.style.setProperty('width', open ? 'min(240px, calc(100vw - 24px))' : '0px', 'important');
        formSearch.style.setProperty('opacity', open ? '1' : '0', 'important');
        formSearch.style.setProperty('pointer-events', open ? 'auto' : 'none', 'important');
        button.setAttribute('aria-expanded', open ? 'true' : 'false');
        if (open) {
          setTimeout(() => input.focus(), 30);
        }
      };
      if (!button.__urpppSearchBound) {
        button.__urpppSearchBound = true;
        button.addEventListener('click', (event) => {
          event.preventDefault();
          event.stopImmediatePropagation();
          setOpen(formSearch.dataset.open !== '1');
        }, true);
      }
      if (!document.__urpppDesktopSearchOutsideBound) {
        document.__urpppDesktopSearchOutsideBound = true;
        document.addEventListener('click', (event) => {
          const panel = document.getElementById('form-search');
          const searchButton = document.getElementById('clickdiv');
          if (!panel || panel.dataset.open !== '1') return;
          // 同一 form-search 会临时移入移动/清爽侧边栏；此时状态归搜索面板所有。
          if (panel.classList.contains('urppp-mobile-form-search') || panel.closest('#urppp-mobile-search-panel')) return;
          if (panel.contains(event.target) || searchButton?.contains(event.target)) return;
          setOpen(false);
        }, true);
      }
    } catch (error) {
      console.warn('[URP++] desktop search bind failed', error);
    }
  }

  function ensureBootLoader() {
    if (document.getElementById('urppp-boot-loader')) return;
    const el = document.createElement('div');
    el.id = 'urppp-boot-loader';
    el.setAttribute('aria-busy', 'true');
    el.innerHTML = `
      <div class="urppp-cube-scene" aria-hidden="true">
        <div class="urppp-cube">
          <div class="urppp-cube-face front"></div>
          <div class="urppp-cube-face back"></div>
          <div class="urppp-cube-face right"></div>
          <div class="urppp-cube-face left"></div>
          <div class="urppp-cube-face top"></div>
          <div class="urppp-cube-face bottom"></div>
        </div>
      </div>
      <div class="urppp-boot-text">URP++ 加载中</div>
    `;
    const host = document.documentElement || document.body;
    if (host) host.appendChild(el);
  }
  function hideBootLoader() {
    // 默认进入清爽模式时，遮罩只能由完整就绪状态机解除，避免局部渲染完成就露出半成品。
    if (window.__urpppCleanBootPending && !window.__urpppCleanBootDone) return;
    // 启动轨迹：一行，够定位「遮罩这次是怎么撤的、花了多久」
    try {
      if (!window.__urpppVeilLogged) {
        window.__urpppVeilLogged = true;
        console.log('[URP++] 遮罩撤除 @' + Math.round(performance.now()) + 'ms'
          + ' (armed@' + (window.__urpppVeilArmedAt == null ? '-' : window.__urpppVeilArmedAt) + 'ms'
          + ', deadline=' + (window.__urpppVeilDeadlineFired ? 'yes' : 'no')
          + ', late=' + (window.__urpppVeilDeadlineLate == null ? '-' : window.__urpppVeilDeadlineLate + 'ms')
          + ', vis=' + document.visibilityState + ', focused=' + (document.hasFocus() ? 'yes' : 'no')
          + ', rs=' + document.readyState
          + ', bootAt=' + (window.__urpppVeilBootAt == null ? '-' : window.__urpppVeilBootAt)
          + ', stableStart=' + (window.__urpppVeilStartAt == null ? '-' : window.__urpppVeilStartAt)
          + ', stableEnd=' + (window.__urpppVeilFinishAt == null ? '-' : window.__urpppVeilFinishAt)
          + ', why=' + (window.__urpppVeilFinishReason || '-') + ')');
      }
    } catch (_) {}
    try {
      document.documentElement.classList.add('urppp-ready');
      if (document.body) {
        document.body.classList.add('urppp-ready');
        document.body.style.removeProperty('opacity');
      }
      // 作为弹窗内层文档时向宿主报到：这是「内容已是最终形态」的可靠信号，
      // 宿主的 layer-guard 据此放行 iframe（消息名与 features/layer-guard 保持一致）
      if (!window.__urpppLayerReadyNotified) {
        window.__urpppLayerReadyNotified = true;
        const notifyHost = () => {
          try {
            if (window.parent && window.parent !== window) {
              window.parent.postMessage({ urppp: 'urppp-layer-styled' }, '*');
            }
          } catch (_) {}
        };
        // 报到前再等两件事，否则宿主放行时画面还会再动一下：
        // 一是字体就绪（webfont 迟到会先用替代字体渲染，到位后重排），
        // 二是两个渲染帧（避开当前帧尚未落定的布局）。
        const notifyAfterPaint = () => {
          const raf = typeof requestAnimationFrame === 'function'
            ? requestAnimationFrame
            : (cb) => setTimeout(cb, 16);
          raf(() => raf(notifyHost));
        };
        try {
          const fonts = document.fonts;
          if (fonts && fonts.ready && typeof fonts.ready.then === 'function') {
            fonts.ready.then(notifyAfterPaint, notifyAfterPaint);
          } else {
            notifyAfterPaint();
          }
        } catch (_) {
          notifyAfterPaint();
        }
      }
      const el = document.getElementById('urppp-boot-loader');
      if (!el) return;
      let removed = false;
      const remove = () => {
        if (removed) return;
        removed = true;
        try { el.remove(); } catch (_) {}
      };
      el.classList.add('urppp-boot-hide');
      if (typeof el.addEventListener === 'function') {
        const onTransitionEnd = (event) => {
          if (event.propertyName !== 'opacity') return;
          el.removeEventListener('transitionend', onTransitionEnd);
          remove();
        };
        el.addEventListener('transitionend', onTransitionEnd);
        if (typeof setTimeout === 'function') setTimeout(remove, 420);
        if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => {
          try {
            const opacity = Number.parseFloat(getComputedStyle(el).opacity);
            if (!Number.isFinite(opacity) || opacity <= 0) remove();
          } catch (_) { remove(); }
        });
      } else remove();
    } catch (_) {}
  }
  // 立刻挂遮罩（document-start 阶段 html 已存在）
  try { ensureBootLoader(); } catch (_) {}
  // 站点的 fullCalendars 初始化会对没有实例的元素调 fullCalendar('...')，FullCalendar 的
  // jQuery 包装就会打印 “Attempting to call a FullCalendar method on an element with no calendar.”。
  // 那是无害空操作，但会刷控制台。
  //
  // 双保险：
  // 1) 拦 $.fn.fullCalendar 的无实例调用（只拦方法名参数，配置对象照旧透传）；
  // 2) 再对**这条确切文案**做一次 console.warn 过滤——
  //    因为站点可能在插件装补丁前就调过，或者它用的 jQuery 实例与页面全局不是同一个。
  (function quietFullCalendarNoopWarning() {
    const NO_CAL_MESSAGE = 'Attempting to call a FullCalendar method on an element with no calendar.';
    try {
      const pageWindow = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
      [console, (pageWindow && pageWindow.console) || null].forEach((target) => {
        if (!target || typeof target.warn !== 'function' || target.warn.__urpppQuiet) return;
        const originalWarn = target.warn.bind(target);
        const filtered = function (...args) {
          try {
            if (args.length && typeof args[0] === 'string' && args[0].includes(NO_CAL_MESSAGE)) return;
          } catch (_) { /* 判定失败就照旧输出 */ }
          return originalWarn(...args);
        };
        filtered.__urpppQuiet = true;
        target.warn = filtered;
      });
      window.__urpppFullCalendarQuiet = true;
    } catch (_) {}
    const install = () => {
      try {
        const g = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
        const jq = g && (g.jQuery || g.$);
        const fc = jq && jq.fn && jq.fn.fullCalendar;
        if (typeof fc !== 'function') return false;
        if (fc.__urpppQuiet) return true;
        const patched = function (...args) {
          try {
            if (typeof args[0] === 'string') {
              const first = this && this.first ? this.first() : this;
              if (first && first.length && !first.data('fullCalendar')) return this;
            }
          } catch (_) { /* 判定失败就走原函数 */ }
          return fc.apply(this, args);
        };
        patched.__urpppQuiet = true;
        jq.fn.fullCalendar = patched;
        console.log('[URP++] FullCalendar 空操作警告已静默');
        return true;
      } catch (_) { return false; }
    };
    if (install()) return;
    // jQuery 通常晚于插件出现，而站点的调用可能很早。先密后疏：前 500ms 每 25ms 试一次，
    // 之后改 250ms。原先固定 250ms 会赶不上站点 ~300ms 的那次调用（警告依旧打印）。
    let tries = 0;
    const tick = () => {
      tries += 1;
      if (install()) return;
      if (tries > 80) return;
      setTimeout(tick, tries < 20 ? 25 : 250);
    };
    tick();
  })();

  // 遮罩的兜底时限：正常路径要等「首屏几何稳定 + load」，而这两条都可能被外部因素拖住
  //（实测线上出现过 11.5 秒才撤：首屏几何从 1.1 秒起就没动过，但遮罩一直挂着）。
  // 所以计时从遮罩挂上那一刻开始，不依赖 load；判据与 hideBootLoader 一致（默认进清爽时仍交给它的状态机）。
  const URPPP_VEIL_DEADLINE_MS = 1500;
  try {
    window.__urpppVeilArmedAt = Math.round(performance.now());
    const dueAt = window.__urpppVeilArmedAt + URPPP_VEIL_DEADLINE_MS;
    setTimeout(() => {
      try {
        window.__urpppVeilDeadlineFired = true;
        // 实际比预期晚多少：这个数字能直接看出运行环境的定时器是否被节流
        window.__urpppVeilDeadlineLate = Math.round(performance.now()) - dueAt;
        hideBootLoader();
      } catch (_) {}
    }, URPPP_VEIL_DEADLINE_MS);
  } catch (_) {}
  // 用户一有交互就说明他在看——此时直接交界面，不再等定时器或 rAF。
  // 用户脚本沙箱位于隐藏 frame、或标签页在后台时，前两者都会被浏览器大幅推迟，
  // 于是“按时间兜底”会跟着一起晚。交互事件不受这个节流影响。
  try {
    const revealOnUserIntent = () => {
      try {
        // 清爽待启动期间 hideBootLoader 会拒绝放行，先把它的状态推进放行
        if (typeof window.__urpppForceCleanReveal === 'function') window.__urpppForceCleanReveal();
      } catch (_) {}
      try { hideBootLoader(); } catch (_) {}
    };
    // 只要**用户真的动手**的事件。刻意不含 focus 与 visibilitychange：
    // 两者在页面加载时浏览器都会自己发一次，那不是用户意图（线上就是它们一直在顶着撤遮罩，
    // 把真问题掩盖了）。
    ['pointerdown', 'keydown', 'wheel', 'scroll'].forEach((type) => {
      window.addEventListener(type, revealOnUserIntent, { once: true, passive: true, capture: true });
    });
  } catch (_) {}
  // 清爽启动进度通知：各阶段完成时主动触发同一判定，不用轮询或固定延时猜测。
  const notifyCleanBootProgress = () => {
    try { if (typeof window.__urpppCleanBootReady === 'function') window.__urpppCleanBootReady(); } catch (_) {}
  };
  // 清爽启动的兜底：数据阶段依赖网络，慢或卡住时遮罩会一直挂着。
  // 注意 hideBootLoader 在「清爽待启动」期间是被拒绝放行的（那条守卫防的是露出半成品），
  // 所以定时器、交互这些兜底手段在那段时间里全是空转——必须在这里把状态推进放行。
  // 计时偏短是有意的：首屏缓存已经渲染过（日志里“命中缓存，先渲染旧数据”），
  // 界面并非半成品，没必要为了等接口把遮罩挂着。
  const CLEAN_BOOT_DEADLINE_MS = 1000;
  let cleanBootDeadlineTimer = 0;
  const forceCleanBootReveal = () => {
    try {
      if (!window.__urpppCleanBootPending || window.__urpppCleanBootDone) return false;
      window.__urpppCleanBootTimedOut = true;
      notifyCleanBootProgress();
      return true;
    } catch (_) { return false; }
  };
  const armCleanBootDeadline = () => {
    if (cleanBootDeadlineTimer) clearTimeout(cleanBootDeadlineTimer);
    cleanBootDeadlineTimer = setTimeout(forceCleanBootReveal, CLEAN_BOOT_DEADLINE_MS);
  };
  window.__urpppForceCleanReveal = forceCleanBootReveal;
  window.__urpppCleanBootReady = () => {
    if (!window.__urpppCleanBootPending || window.__urpppCleanBootDone) return;
    try {
      const mobile = !!(window.matchMedia && window.matchMedia('(max-width: 991px)').matches);
      const timedOut = !!window.__urpppCleanBootTimedOut;
      // 只等清爽外壳自己的完成信号：渲染就绪（缓存即可视为就绪）+ 入场动画落定。
      // 不再绑 PageLayoutReady 与 readyState：那两项量的是**站点页面**的首屏布局，
      // 而清爽外壳是插件自己的版面，等站点 load 与几何稳定只会白等一秒钟。
      const ready = timedOut || (!!window.__urpppCleanRenderReady
        && (!mobile || !!window.__urpppMobileNavReady));
      if (!ready || window.__urpppCleanBootRevealQueued) return;
      window.__urpppCleanBootRevealQueued = true;
      const reveal = () => {
        if (!window.__urpppCleanBootPending || window.__urpppCleanBootDone) return;
        window.__urpppCleanBootDone = true;
        window.__urpppCleanBootPending = false;
        window.__urpppCleanBootRevealQueued = false;
        hideBootLoader();
      };
      const scheduleReveal = () => {
        // 等待数据完成后的 DOM 更新进入渲染帧；帧边界不是加载等待时间。
        if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => requestAnimationFrame(reveal));
        else reveal();
      };
      if (timedOut) {
        scheduleReveal();
      } else {
        waitBackgroundReady(document, 480).then(scheduleReveal, scheduleReveal);
      }
    } catch (_) {}
  };
  // 页面资源加载完成是普通页面与默认清爽共同需要的启动事件。
  if (document.readyState === 'complete') notifyCleanBootProgress();
  else window.addEventListener('load', notifyCleanBootProgress, { once: true });
  // 等待首屏关键几何连续稳定；DOM/尺寸变化会重新开始观察，不使用固定等待时长。
  function waitForInitialLayoutStable(done) {
    const targets = () => [
      document.querySelector('#navbar'),
      document.querySelector('#breadcrumbs, .breadcrumbs, .breadcrumb'),
      document.querySelector('.main-content'),
      document.querySelector('#page-content-template, .page-content'),
      document.querySelector('#sidebar'),
    ].filter(Boolean);
    const geometry = () => targets().map((element) => {
      const rect = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      return [element.id || element.className || element.tagName, rect.left, rect.top, rect.width, rect.height, style.display, style.position].join(':');
    }).join('|');
    // 这个判定**不能靠 requestAnimationFrame**：用户脚本的沙箱位于隐藏 iframe，
    // 隐藏 iframe 拿不到渲染帧，rAF 永不触发——线上实测 stableStart 有值、stableEnd 永远没有，
    // 即这条判定一直是死的（夹具里插件跑在页面上下文，所以从未暴露）。
    // 定时器在沙箱里正常（实测 late=2ms），而它要判的是「布局静下来了吗」，不需要帧级精度。
    const STABLE_TICK_MS = 50;
    let tickTimer = 0;
    let previous = '';
    let stableFrames = 0;
    let finished = false;
    let observer = null;
    let resizeObserver = null;
    const finish = (reason) => {
      if (finished) return;
      finished = true;
      window.__urpppVeilFinishAt = Math.round(performance.now());
      window.__urpppVeilFinishReason = reason || '-';
      if (tickTimer) clearTimeout(tickTimer);
      tickTimer = 0;
      if (deadline) clearTimeout(deadline);
      if (observer) observer.disconnect();
      if (resizeObserver) resizeObserver.disconnect();
      done();
    };
    // 上限：站点持续重排时也要把首屏交出去，不留无限期遮罩。
    //
    // 这里已经是当前的主要机制，不再是「兜底」：线上实测「几何连续两帧完全不变」
    // 在活跃页面上不可达（日历、公告、插件自身重渲染一直在改几何，stableEnd 永远为空），
    // 而稳定判定的本意只是「等插件自己的首页渲染做完再掀遮罩」——
    // 那个时刻就是 bootAt（它在首页重构之后才被调用）。
    // 所以保留很短的 settle（帧级抖动不可见），比等一个永远不会到来的静止可靠。
    const LAYOUT_STABLE_CEILING_MS = 150;
    let deadline = 0;
    const check = () => {
      tickTimer = 0;
      // 保持续跑，直到几何稳定或到上限；用定时器而非 rAF（原因见上方注释）。
      const current = geometry();
      stableFrames = current === previous ? stableFrames + 1 : 0;
      previous = current;
      if (stableFrames >= 2) finish('stable');
      else scheduleTick();
    };
    const scheduleTick = () => { if (!tickTimer) tickTimer = setTimeout(check, STABLE_TICK_MS); };
    const schedule = () => {
      // 不在这里清零：几何有没有变，交给 check 里的比较判定。
      // 旧写法是任何 class/style 变更都清零，而达标条件是「几何两帧不变」——
      // 两件事不是一回事：站点只要持续切类名（几何其实没动），计数就永远回零，遮罩永不撤。
      scheduleTick();
    };
    const start = () => {
      if (finished) return;
      window.__urpppVeilStartAt = Math.round(performance.now());
      try {
        observer = new MutationObserver(schedule);
        if (document.body) observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style'] });
        if (typeof ResizeObserver === 'function') {
          resizeObserver = new ResizeObserver(schedule);
          targets().forEach((element) => resizeObserver.observe(element));
        }
      } catch (_) { /* geometry frames remain sufficient */ }
      deadline = setTimeout(() => { if (!finished) finish('ceiling'); }, LAYOUT_STABLE_CEILING_MS);
      schedule();
    };
    // 从「文档解析完、外部资源还在加载」就开始观察，而不是等 load。
    // load 要等完站点的图片/字体（线上实测 domInteractive 296ms 而 loadEnd 987ms），
    // 那段时间遮罩白挂着；而几何稳定判定本身是采样式、会自我修正的：
    // 后续资源引起布局变化时判定不会通过，所以提前开始不会露出半成品。
    if (document.readyState !== 'loading') start();
    else document.addEventListener('DOMContentLoaded', start, { once: true });
  }

  const THEMES = {
    'default': {
      name: '简约白',
      vars: {
        /* Apple-leaning Soft Utility：#f5f5f7 底 + 链接蓝 + 轻阴影 + 大圆角 */
        '--bg': '#F5F5F7', '--surface': '#FFFFFF',
        '--text': '#1D1D1F', '--text-secondary': '#6E6E73', '--text-muted': '#86868B',
        '--border': '#D2D2D7', '--border-focus': '#0071E3',
        '--input-bg': '#F5F5F7', '--primary': '#0071E3', '--primary-hover': '#0077ED',
        '--ring': 'rgba(0,113,227,0.28)',
        '--success': '#15803D', '--danger': '#B53434', '--warning': '#B45309', '--info': '#0A84FF',
        '--shadow': '0 4px 16px rgba(0,0,0,0.08), 0 1px 3px rgba(0,0,0,0.04)',
        '--radius': '18px', '--radius-sm': '12px',
        '--border-w': '0px',
      },
      font: '-apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Pro Display", "Segoe UI", "PingFang SC", "Helvetica Neue", "Microsoft YaHei", sans-serif',
    },
    'dark': {
      name: '深邃暗',
      vars: {
        /* Apple Dark 向：近黑底 + 系统蓝 */
        '--bg': '#000000', '--surface': '#1C1C1E',
        '--text': '#F5F5F7', '--text-secondary': '#A1A1A6', '--text-muted': '#8E8E93',
        '--border': '#38383A', '--border-focus': '#0A84FF',
        '--input-bg': '#2C2C2E', '--primary': '#0A84FF', '--primary-hover': '#409CFF',
        '--ring': 'rgba(10,132,255,0.32)',
        '--success': '#4ADE80', '--danger': '#F87171', '--warning': '#FBBF24', '--info': '#60A5FA',
        '--shadow': '0 8px 24px rgba(0,0,0,0.45), 0 0 0 1px rgba(255,255,255,0.06)',
        '--radius': '18px', '--radius-sm': '12px',
      },
      font: '-apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Pro Display", "Segoe UI", "PingFang SC", "Helvetica Neue", "Microsoft YaHei", sans-serif',
    },
    'scu-red': {
      name: '动态配色',
      vars: {
        '--bg': '#F5F5F7', '--surface': '#FFFFFF',
        '--text': '#1D1D1F', '--text-secondary': '#6E6E73', '--text-muted': '#86868B',
        '--border': '#D2D2D7', '--border-focus': 'var(--urppp-accent, #B53434)',
        '--input-bg': '#F5F5F7',
        '--primary': 'var(--urppp-accent, #B53434)',
        '--primary-hover': 'var(--urppp-accent-hover, #962929)',
        '--ring': 'var(--urppp-accent-ring, rgba(181,52,52,0.18))',
        '--success': '#15803D', '--danger': 'var(--urppp-accent, #B53434)', '--warning': '#B45309', '--info': '#0A84FF',
        '--shadow': '0 4px 12px rgba(0,0,0,0.08), 0 1px 2px rgba(0,0,0,0.04)',
        '--radius': '18px', '--radius-sm': '12px',
      },
      font: '-apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Pro Display", "Segoe UI", "PingFang SC", "Helvetica Neue", "Microsoft YaHei", sans-serif',
    },
  };

  // ============================================================
  // 颜色工具 + Material You 风格动态配色
  // 说明：完整 HCT 在浏览器内过重；这里用 HSL 近似 MD3 角色映射
  // seed → primary/secondary/neutral tonal steps → scheme roles
  // ============================================================


  function listSchemePreviews(seedHex) {
    return listMaterialSchemePreviews(seedHex, SCHEME_DEFS, getAccent() || DEFAULT_SEED);
  }
  // ============================================================
  // 主题管理
  // ============================================================

  function clearInlinePrimaryOverrides() {
    const root = document.documentElement;
    ;[
      '--primary', '--primary-hover', '--border-focus', '--ring',
      '--bg', '--surface', '--text', '--text-secondary', '--text-muted',
      '--border', '--input-bg', '--shadow', '--primary-container', '--secondary'
    ].forEach((k) => root.style.removeProperty(k));
  }

  function getAccent() {
    return normalizeHexColor(gmGet(ACCENT_KEY, '')) || '';
  }

  function getScheme() {
    const s = String(gmGet(SCHEME_KEY, DEFAULT_SCHEME) || DEFAULT_SCHEME);
    return SCHEME_DEFS.some((d) => d.id === s) ? s : DEFAULT_SCHEME;
  }

  function setScheme(id) {
    const sid = SCHEME_DEFS.some((d) => d.id === id) ? id : DEFAULT_SCHEME;
    gmSet(SCHEME_KEY, sid);
    return sid;
  }

  function applyAccent(hex, opts) {
    if (!hex) return;
    const h = normalizeHexColor(hex);
    if (!h) return;
    gmSet(ACCENT_KEY, h);
    if (opts && opts.scheme) setScheme(opts.scheme);
    if (opts && opts.skipTheme) {
      const hover = darken(h, 0.15);
      const ring = alpha(h, 0.15);
      document.documentElement.style.setProperty('--urppp-accent', h);
      document.documentElement.style.setProperty('--urppp-accent-hover', hover);
      document.documentElement.style.setProperty('--urppp-accent-ring', ring);
      try { syncNavbarThemeUI(); } catch (_) {}
      try { syncSettingsPanelUI(); } catch (_) {}
      return;
    }
    applyTheme('scu-red');
    try { syncNavbarThemeUI(); } catch (_) {}
    try { syncSettingsPanelUI(); } catch (_) {}
  }

  function getAccentPresets() {
    try {
      const raw = GM_getValue(ACCENT_PRESETS_KEY, '');
      if (!raw) return DEFAULT_ACCENT_PRESETS.slice();
      const arr = JSON.parse(raw);
      if (!Array.isArray(arr)) return DEFAULT_ACCENT_PRESETS.slice();
      return arr.filter((x) => typeof x === 'string' && /^#?[0-9a-fA-F]{6}$/i.test(x.replace('#','')) )
        .map((x) => x.startsWith('#') ? x.toUpperCase() : ('#' + x.toUpperCase()));
    } catch (_) {
      return DEFAULT_ACCENT_PRESETS.slice();
    }
  }

  function saveAccentPreset(hex) {
    const h = normalizeHexColor(hex || getAccent() || DEFAULT_SEED);
    if (!h) return getAccentPresets();
    let list = getAccentPresets();
    list = [h].concat(list.filter((x) => x.toLowerCase() !== h.toLowerCase()));
    list = list.slice(0, 12);
    gmSet(ACCENT_PRESETS_KEY, JSON.stringify(list));
    return list;
  }

  function isThemeFollowSystem() {
    try { return !!GM_getValue(THEME_FOLLOW_KEY, false); } catch (_) { return false; }
  }

  function setThemeFollowSystem(on) {
    gmSet(THEME_FOLLOW_KEY, !!on);
    return !!on;
  }

  function isCleanDefault() {
    try { return !!GM_getValue(CLEAN_DEFAULT_KEY, false); } catch (_) { return false; }
  }
  function setCleanDefault(on) {
    gmSet(CLEAN_DEFAULT_KEY, !!on);
    return !!on;
  }
  /** 清爽模式成绩分析展示方式：tab（选项卡）| direct（直接显示） */
  function isCleanAnalysisDirect() {
    try { return GM_getValue(CLEAN_ANALYSIS_KEY, 'tab') === 'direct'; } catch (_) { return false; }
  }
  function setCleanAnalysis(mode) {
    gmSet(CLEAN_ANALYSIS_KEY, mode === 'direct' ? 'direct' : 'tab');
    return mode === 'direct' ? 'direct' : 'tab';
  }
  /** 类Apple 卡片淡边线：默认开 */
  function isAppleEdgeLine() {
    try {
      const v = GM_getValue(APPLE_EDGE_KEY, true);
      return v !== false && v !== 0 && v !== '0';
    } catch (_) { return true; }
  }
  function setAppleEdgeLine(on) {
    gmSet(APPLE_EDGE_KEY, !!on);
    return !!on;
  }
  /** 主题切换水波动画：默认开 */
  function isSkinTransitionEnabled() {
    try {
      const v = GM_getValue(SKIN_TRANSITION_KEY, true);
      return v !== false && v !== 0 && v !== '0';
    } catch (_) { return true; }
  }
  function setSkinTransitionEnabled(on) {
    gmSet(SKIN_TRANSITION_KEY, !!on);
    return !!on;
  }
  function isAutoUpdateCheck() {
    try { return !!GM_getValue(AUTO_UPDATE_KEY, false); } catch (_) { return false; }
  }
  function setAutoUpdateCheck(on) {
    gmSet(AUTO_UPDATE_KEY, !!on);
    return !!on;
  }
  function isGlobalPreload() { try { return !!GM_getValue(PRELOAD_KEY, false); } catch (_) { return false; } }
  function setGlobalPreload(on) { gmSet(PRELOAD_KEY, !!on); return !!on; }
  function isScoreAlertEnabled() { try { return !!GM_getValue(SCORE_ALERT_KEY, false); } catch (_) { return false; } }
  function setScoreAlertEnabled(on) {
    const next = !!on;
    gmSet(SCORE_ALERT_KEY, next);
    try {
      if (!next && typeof state === 'object' && state) {
        state.newScores = null;
      } else if (next && typeof state === 'object' && state && state.scores) {
        const list = (state.scores.passing && state.scores.passing[0] && state.scores.passing[0].courses) || [];
        if (list.length) state.newScores = detectNewScores(list, { gmGet, gmSet });
      }
    } catch (_) { /* ignore */ }
    return next;
  }

  // ---- 自定义背景 ----
  function readCustomBackground() {
    try { return normalizeBackground(gmGetJson(BACKGROUND_KEY, null)); } catch (_) { return { kind: 'none', value: '' }; }
  }
  function applyCustomBackground(bg, options) {
    const merged = Object.assign(
      { gmXmlHttp: typeof GM_xmlhttpRequest === 'function' ? GM_xmlhttpRequest : null },
      options || {}
    );
    try { return applyBackground(document, bg || readCustomBackground(), merged); } catch (_) { return false; }
  }

  function hasLoginForm() {
    return !!document.getElementById('formContent') && !!document.querySelector('.form-signin');
  }

  function applyInitialBackground(isLoginPage) {
    const bg = readCustomBackground();
    if (bg.kind !== 'preset' && !isVideoBackground(bg)) return applyCustomBackground(bg);
    // 登录页没有 internal.css，直接插入动图会挤走表单。空白跳转页也不该只露出壁纸。
    if (isLoginPage) return;
    const hasContent = () => document.getElementById('navbar') || document.getElementById('sidebar')
      || Array.from(document.body.children).some(el => !el.id.startsWith('urppp-') && el.offsetHeight > 0);
    if (hasContent()) return applyCustomBackground(bg);

    // 部分页面异步填充内容。只在空壳页等待，首次有内容后立即解绑。
    const observer = new MutationObserver(() => {
      if (!hasContent()) return;
      stop();
      if (!hasLoginForm()) applyCustomBackground();
    });
    function stop() {
      observer.disconnect();
      window.removeEventListener('pagehide', stop);
    }
    observer.observe(document.body, { childList: true, subtree: true });
    window.addEventListener('pagehide', stop, { once: true });
  }

  const backgroundController = createBackgroundController({
    doc: document,
    read: readCustomBackground,
    write: (bg) => gmSetJson(BACKGROUND_KEY, bg),
    apply: (bg, options) => applyCustomBackground(bg, options),
    onApplied: () => {
      // 清爽模式开着时立即重绘，背景变量由样式表直接生效
      try { if (window.__urpppCleanMode && window.__urpppCleanMode.refreshRender) window.__urpppCleanMode.refreshRender(); } catch (_) { /* ignore */ }
    },
  });

  const cleanSizeController = createCleanSizeController({
    doc: document,
    win: window,
    read: () => gmGetJson(CLEAN_SIZE_KEY, null),
    write: (cfg) => gmSetJson(CLEAN_SIZE_KEY, cfg),
    getRoot: () => document.getElementById('urppp-clean-root'),
    onSidebarSync: () => {
      const root = document.getElementById('urppp-clean-root');
      if (root && typeof root.__syncCleanSidebarZ === 'function') root.__syncCleanSidebarZ();
    },
  });

  function readJsonSetting(key, fallback) {
    try {
      const raw = GM_getValue(key, '');
      if (raw && typeof raw === 'object') return raw;
      if (typeof raw === 'string' && raw.trim()) return JSON.parse(raw);
    } catch (_) {}
    return fallback;
  }

  function writeJsonSetting(key, value) {
    gmSet(key, JSON.stringify(value));
    return value;
  }

  function getPrivacySettings() {
    return normalizePrivacySettings(readJsonSetting(PRIVACY_SETTINGS_KEY, null));
  }

  function setPrivacySettings(value) {
    return writeJsonSetting(PRIVACY_SETTINGS_KEY, normalizePrivacySettings(value));
  }

  function getCustomIdentity() {
    return normalizeCustomIdentity(readJsonSetting(CUSTOM_IDENTITY_KEY, null));
  }

  function setCustomIdentity(value) {
    return writeJsonSetting(CUSTOM_IDENTITY_KEY, normalizeCustomIdentity(value));
  }

  function getScheduleFirstMondayMap() {
    const raw = readJsonSetting(SCHEDULE_FIRST_MONDAY_KEY, {});
    return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  }

  function rememberScheduleFirstMonday(planCode, isoDate) {
    if (!planCode || !/^\d{4}-\d{2}-\d{2}$/.test(String(isoDate || ''))) return;
    const map = getScheduleFirstMondayMap();
    map[String(planCode)] = String(isoDate);
    writeJsonSetting(SCHEDULE_FIRST_MONDAY_KEY, map);
  }

  function getScheduleJsonFormatSettings() {
    let stored = '';
    try { stored = GM_getValue(SCHEDULE_JSON_FORMAT_KEY, ''); } catch (_) {}
    const hasStored = !!(stored && (typeof stored !== 'string' || stored.trim()));
    const raw = readJsonSetting(SCHEDULE_JSON_FORMAT_KEY, null);
    try {
      if (hasStored && (!raw || typeof raw !== 'object' || Array.isArray(raw))) throw new Error('配置不是 JSON 对象');
      const input = raw && typeof raw === 'object' ? raw : {};
      const settings = { enabled: !!input.enabled, mapping: validateScheduleJsonMapping(input.mapping || DEFAULT_SCHEDULE_JSON_MAPPING) };
      scheduleJsonFormatRecoveryMessage = '';
      return settings;
    } catch (_) {
      scheduleJsonFormatRecoveryMessage = hasStored ? 'JSON 映射配置损坏，已回退小爱课程兼容格式' : '';
      return { enabled: false, mapping: validateScheduleJsonMapping(DEFAULT_SCHEDULE_JSON_MAPPING) };
    }
  }

  function setScheduleJsonFormatSettings(value) {
    const input = value && typeof value === 'object' ? value : {};
    const normalized = { enabled: !!input.enabled, mapping: validateScheduleJsonMapping(input.mapping || DEFAULT_SCHEDULE_JSON_MAPPING) };
    scheduleJsonFormatRecoveryMessage = '';
    return writeJsonSetting(SCHEDULE_JSON_FORMAT_KEY, normalized);
  }

  // 清爽模式自动进入仅首页；其它业务页不自动弹出（兼容 /index.jsp）
  function isHomePage() {
    try {
      const p = String(location.pathname || '').replace(/\/+$/, '') || '/';
      return p === '/' || /^\/index(?:\.(?:html?|jsp))?$/i.test(p);
    } catch (_) {
      return false;
    }
  }

  // 智能应用推荐页：路径为主，DOM 为兜底（该页可能在 iframe 内独立加载或直访）
  function isMenuRecommendPage() {
    try {
      if (/\/menu-recommend/i.test(String(location.pathname || ''))) return true;
      return !!document.querySelector('.chat-container');
    } catch (_) {
      return false;
    }
  }

  // 弹窗内层：宿主用 layui iframe 装的智能应用推荐页。它只是弹窗里的一页，只需要主题变量
  // 与专属样式。实测里层会被注入 311KB CSS（含清爽模式/表格/导航/仪表盘）并发起 6 次
  // 校历与商店目录请求，这些都在和它自己的首屏抢同一条主线程。
  function isEmbeddedRecommendPage() {
    try {
      if (window.self === window.top) return false; // 直访保持原有完整路径
    } catch (_) { /* 比较失败说明已身处子文档 */ }
    return isMenuRecommendPage();
  }

  function isFollowUseDynamic() {
    try { return !!GM_getValue(FOLLOW_DYNAMIC_KEY, false); } catch (_) { return false; }
  }

  function setFollowUseDynamic(on) {
    gmSet(FOLLOW_DYNAMIC_KEY, !!on);
    return !!on;
  }

  function systemPrefersDark() {
    try {
      return !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
    } catch (_) {
      return false;
    }
  }

  // 跟随系统时的实际主题：仅在当前风格支持对应模式时启用。
  function resolveFollowThemeName() {
    if (systemPrefersDark() && skinSupportsDark()) return 'dark';
    if (isFollowUseDynamic() && skinSupportsDynamic()) return 'scu-red';
    return 'default';
  }

  function isThemeModeAvailable(name, skinId) {
    if (name === 'dark') return skinSupportsDark(skinId);
    if (name === 'scu-red') return skinSupportsDynamic(skinId);
    return name === 'default';
  }

  function applyTheme(name, opts) {
    opts = opts || {};
    if (!skinSupportsDark() && isThemeFollowSystem()) setThemeFollowSystem(false);
    if (!skinSupportsDynamic() && isFollowUseDynamic()) setFollowUseDynamic(false);
    // manual: 用户点击主题模式 → 关闭跟随并应用所选
    // system: 跟随系统刷新
    if (opts.manual) setThemeFollowSystem(false);
    let finalName;
    if (opts.system || (isThemeFollowSystem() && !opts.manual)) {
      finalName = resolveFollowThemeName();
    } else {
      finalName = THEMES[name] ? name : (getCurrent() || 'default');
      if (!THEMES[finalName]) finalName = 'default';
    }
    if (!isThemeModeAvailable(finalName)) finalName = 'default';
    const t = THEMES[finalName] || THEMES['default'];
    if (!opts.skipPersist) gmSet(THEME_KEY, finalName);
    clearInlinePrimaryOverrides();
    const el = document.getElementById('urppp-theme-vars') || (() => {
      const e = document.createElement('style'); e.id = 'urppp-theme-vars';
      const host = document.head || document.documentElement;
      host.appendChild(e); return e;
    })();

    const acc = getAccent();
    let vars = Object.assign({}, t.vars);
    // 只有动态配色 (scu-red) 吃 seed + scheme 算法
    if (finalName === 'scu-red') {
      const color = acc || DEFAULT_SEED;
      const scheme = getScheme();
      vars = Object.assign(vars, buildMaterialSchemeVars(color, scheme));
      const primary = vars['--primary'] || color;
      const hover = vars['--primary-hover'] || darken(primary, 0.12);
      document.documentElement.style.setProperty('--urppp-accent', primary);
      document.documentElement.style.setProperty('--urppp-accent-hover', hover);
      document.documentElement.style.setProperty('--urppp-accent-ring', vars['--ring'] || alpha(primary, 0.15));
      document.documentElement.style.setProperty('--urppp-seed', color);
      document.documentElement.style.setProperty('--urppp-scheme', scheme);
    } else if (finalName === 'default') {
      document.documentElement.style.setProperty('--urppp-accent', '#0071E3');
      document.documentElement.style.setProperty('--urppp-accent-hover', '#0077ED');
      document.documentElement.style.setProperty('--urppp-accent-ring', 'rgba(0,113,227,0.28)');
      document.documentElement.style.removeProperty('--urppp-seed');
      document.documentElement.style.removeProperty('--urppp-scheme');
    } else {
      document.documentElement.style.removeProperty('--urppp-accent');
      document.documentElement.style.removeProperty('--urppp-accent-hover');
      document.documentElement.style.removeProperty('--urppp-accent-ring');
      document.documentElement.style.removeProperty('--urppp-seed');
      document.documentElement.style.removeProperty('--urppp-scheme');
    }

    let css = ':root {';
    for (const [k, v] of Object.entries(vars)) css += `${k}:${v};`;
    css += '}';
    el.textContent = css;
    if (document.body) document.body.style.fontFamily = t.font;
    try {
      const root = document.documentElement;
      root.dataset.urpppTheme = finalName;
      root.classList.remove('urppp-theme-default', 'urppp-theme-dark', 'urppp-theme-scu-red');
      root.classList.add('urppp-theme-' + finalName);
      root.classList.toggle('urppp-theme-follow', isThemeFollowSystem());
      if (document.body) {
        document.body.dataset.urpppTheme = finalName;
        document.body.classList.toggle('urppp-dark', finalName === 'dark');
        document.body.classList.toggle('urppp-theme-follow', isThemeFollowSystem());
      }
    } catch (_) {}
    try { applySkinAttr(); } catch (_) {}
    try { refreshBackgroundContrast(document, readCustomBackground()); } catch (_) {}
    // 暗色是插件挂上 urppp-theme-dark 才生效的，那次重排可能晚于站点量高度，
    // 这里再校正一次抽屉的收起位移
    try { startDrawerOffsetSync(); } catch (_) {}
    try { syncNavbarThemeUI(); } catch (_) {}
    try { syncSettingsPanelUI(); } catch (_) {}
    try { scrubNoticeInlineBg(); } catch (_) {}
    try { scrubTableHeaderInlineBg(); } catch (_) {}
    try { scheduleScrubTableInlineBg(); } catch (_) {}
    const boot = document.getElementById('urppp-boot-loader');
    if (boot) boot.style.fontFamily = t.font;
  }

  function getCurrent() { return gmGet(THEME_KEY, 'default'); }

  // 主题是否已下载（商店下载后存在 css 缓存即视为已装）
  function themeDownloaded(id) {
    try { return !!GM_getValue('urppp_theme_css_' + id, ''); } catch (_) { return false; }
  }

  // 本地主题（开发者调试 / 本地导入）：存于 GM，可加入主题管理/选择并应用
  function localThemes() {
    try {
      const raw = GM_getValue('urppp_local_themes', '');
      return raw ? (JSON.parse(raw) || {}) : {};
    } catch (_) { return {}; }
  }
  function saveLocalTheme(id, meta) {
    try {
      const all = localThemes();
      all[id] = meta;
      GM_setValue('urppp_local_themes', JSON.stringify(all));
    } catch (_) {}
  }
  function removeLocalTheme(id) {
    try {
      const all = localThemes();
      delete all[id];
      GM_setValue('urppp_local_themes', JSON.stringify(all));
    } catch (_) {}
  }
  // 迁移：扫描所有已下载主题（urppp_theme_css_<id> 存在），对不在 SKIN_CATALOG 且无 meta 的补登记，
  // 否则旧版下载的主题（只写 css 未登记 meta）在主题管理/皮肤选择里会消失、卡无样式
  function migrateDownloadedThemes() {
    try {
      if (typeof GM_listValues !== 'function') return;
      const locals = localThemes();
      let changed = false;
      GM_listValues().forEach((key) => {
        const m = /^urppp_theme_css_(.+)$/.exec(key);
        if (!m) return;
        const id = m[1];
        // 只有 css 非空才算已下载（删除只是清成空串，键仍在——空串不能触发补登记）
        let css = ''; try { css = GM_getValue(key, '') || ''; } catch (_) {}
        if (!css) return;
        if (SKIN_CATALOG.some((s) => s.id === id)) return;
        const caps = themeCapabilitiesFromCss(css);
        if (locals[id]) {
          // 已登记但缺能力字段（旧版导入）：补上，否则暗色开关一直是灰的
          let dirty = false;
          Object.keys(caps).forEach((k) => {
            if (typeof locals[id][k] !== 'boolean') { locals[id][k] = caps[k]; dirty = true; }
          });
          if (dirty) changed = true;
          return;
        }
        locals[id] = Object.assign({ name: id, desc: '下载主题', author: '', version: '1.0.0' }, caps);
        changed = true;
      });
      if (changed) GM_setValue('urppp_local_themes', JSON.stringify(locals));
    } catch (_) {}
  }

  // 2.0.0 存储清理迁移：删除主题时旧版只清空值不清键，长期累积无限残留；
  // 启动时扫一次，把空值主题键真正删除（一次性，带迁移标记）
  function migrateStorageCleanup() {
    try {
      if (typeof GM_listValues !== 'function') return;
      if (GM_getValue('urppp_storage_cleanup_v1', false)) return;
      let removed = 0;
      const keys = GM_listValues();
      keys.forEach((key) => {
        if (!/^urppp_(theme_css|card_css)_.+/.test(key)) return;
        let val = '';
        try { val = GM_getValue(key, ''); } catch (_) { return; }
        if (val === '' || val == null) {
          try { GM_deleteValue(key); removed += 1; } catch (_) {}
        }
      });
      GM_setValue('urppp_storage_cleanup_v1', true);
      if (removed) console.log('[URP++] 存储清理：移除空值主题键 ' + removed + ' 个');
    } catch (_) {}
  }

  // 下载主题 CSS 存储（带 id 的 style，便于刷新重注入 / 删除清理）
  function storeThemeStyleEl(id) {
    let el = document.getElementById('urppp-store-theme-' + id);
    if (!el) {
      el = document.createElement('style');
      el.id = 'urppp-store-theme-' + id;
      el.dataset.urpppStoreTheme = id;
      (document.head || document.documentElement).appendChild(el);
    }
    return el;
  }

  function removeStoreThemeStyle(id) {
    const el = document.getElementById('urppp-store-theme-' + id);
    if (el) el.remove();
  }

  // 按需单活注入当前皮肤的商店主题 CSS（卸载其余未启用商店主题 <style>，避免每个主题白占 40-60KB CSSOM）
  function syncActiveStoreThemeStyle(targetId) {
    const activeId = targetId || getSkin();
    try {
      document.querySelectorAll('style[data-urppp-store-theme]').forEach((node) => {
        if (node.dataset.urpppStoreTheme !== activeId) node.remove();
      });
    } catch (_) {}
    let css = '';
    try { css = GM_getValue('urppp_theme_css_' + activeId, '') || ''; } catch (_) {}
    if (css) {
      const el = storeThemeStyleEl(activeId);
      if (el.textContent !== css) el.textContent = css;
    }
  }

  function injectAllStoreThemeStyles() {
    migrateDownloadedThemes();
    migrateStorageCleanup();
    syncActiveStoreThemeStyle(getSkin());
    try { applySkinAttr(); } catch (_) {}
  }

  function getSkin() {
    const id = gmGet(SKIN_KEY, 'apple');
    const hit = SKIN_CATALOG.find((s) => s.id === id);
    const ok = hit && hit.ready && (hit.installed !== false || themeDownloaded(hit.id));
    if (ok) return id;
    // 本地主题（开发者调试）也可作为当前皮肤
    if (localThemes()[id] && themeDownloaded(id)) return id;
    return 'apple';
  }
  // 主题能力（暗色/动态配色/固定调色板）：
  // 内置主题写在 SKIN_CATALOG 里；下载与本地导入的主题不在其中，
  // 此前一律返回 false，导致「支持暗色的第三方主题装上也切不了暗色」。
  // 这里的口径是：内置表优先，其次看本地主题登记的能力，最后按 CSS 兜底推断。
  function themeCapabilitiesFromCss(css) {
    const text = String(css || '');
    return {
      dark: /\.urppp-theme-dark/.test(text),
      dynamic: /--urppp-accent/.test(text),
      palettes: false,
    };
  }
  function getSkinCapability(skinId, key) {
    const id = skinId || getSkin();
    const hit = SKIN_CATALOG.find((s) => s.id === id);
    if (hit && typeof hit[key] === 'boolean') return hit[key];
    const local = localThemes()[id];
    if (local && typeof local[key] === 'boolean') return local[key];
    return false;
  }
  function skinSupportsDark(skinId) {
    return getSkinCapability(skinId, 'dark');
  }
  function skinSupportsDynamic(skinId) {
    return getSkinCapability(skinId, 'dynamic');
  }
  function skinSupportsFixedPalettes(skinId) {
    return getSkinCapability(skinId, 'palettes');
  }
  function getBrutalPaletteById(id) {
    return BRUTAL_PALETTES.find((item) => item.id === id) || BRUTAL_PALETTES[0];
  }
  function getBrutalSelectedPalette() {
    const raw = String(gmGet(BRUTAL_PALETTE_KEY, 'acid') || 'acid');
    const palette = getBrutalPaletteById(raw);
    return palette.id === BRUTAL_DEFAULT_PALETTE ? getBrutalPaletteById('acid') : palette;
  }
  function getBrutalActivePalette() {
    const raw = String(gmGet(BRUTAL_ACTIVE_PALETTE_KEY, BRUTAL_DEFAULT_PALETTE) || BRUTAL_DEFAULT_PALETTE);
    return getBrutalPaletteById(raw);
  }
  function setBrutalPalette(paletteId, options) {
    const opts = options || {};
    const palette = getBrutalPaletteById(paletteId);
    if (opts.select && palette.id !== BRUTAL_DEFAULT_PALETTE) gmSet(BRUTAL_PALETTE_KEY, palette.id);
    gmSet(BRUTAL_ACTIVE_PALETTE_KEY, palette.id);
    try { applySkinAttr(); } catch (_) {}
    try { syncNavbarThemeUI(); } catch (_) {}
    try { syncSettingsPanelUI(); } catch (_) {}
    try {
      const clean = document.getElementById('urppp-clean-root');
      if (clean && typeof clean.__syncCleanThemeDots === 'function') clean.__syncCleanThemeDots();
    } catch (_) {}
  }

  /** 界面风格对形状/边框/阴影等 token 的覆盖（不改配色主题本身） */
  function getSkinShapeOverrides(skinId) {
    const id = skinId || getSkin();
    if (id === 'flat') {
      return {
        '--radius': '0px',
        '--radius-sm': '0px',
        '--shadow': 'none',
        '--border-w': '2px',
        '--urppp-card-border': '2px solid var(--text)',
        '--urppp-input-border': '2px solid var(--text)',
        '--urppp-action-radius': '0px',
        '--urppp-action-border': '2px solid var(--text)',
        '--urppp-action-shadow': 'none',
        '--urppp-action-bg': 'var(--surface)',
        '--urppp-action-color': 'var(--text)',
        '--urppp-menu-radius': '0px',
        '--urppp-menu-border': '2px solid var(--text)',
        '--urppp-menu-shadow': 'none',
        '--urppp-menu-bg': 'var(--surface)',
        '--urppp-menu-color': 'var(--text)',
      };
    }
    if (id === 'organic') {
      return {
        '--radius': '22px',
        '--radius-sm': '14px',
        '--shadow': '0 2px 10px rgba(92,64,51,0.06)',
        '--border-w': '1px',
        '--urppp-card-border': '1px solid #E7E0D6',
        '--urppp-input-border': '1px solid var(--border)',
        '--urppp-action-radius': '999px',
        '--urppp-action-border': '1px solid var(--border)',
        '--urppp-action-shadow': 'none',
        '--urppp-action-bg': 'var(--input-bg)',
        '--urppp-action-color': 'var(--primary)',
        '--urppp-menu-radius': '14px',
        '--urppp-menu-border': '1px solid var(--border)',
        '--urppp-menu-shadow': 'none',
        '--urppp-menu-bg': 'var(--input-bg)',
        '--urppp-menu-color': 'var(--text)',
      };
    }
    if (id === 'editorial') {
      return {
        '--radius': '0px',
        '--radius-sm': '0px',
        '--shadow': 'none',
        '--border-w': '0px',
        '--urppp-card-border': 'none',
        '--urppp-input-border': 'none',
        '--urppp-action-radius': '0px',
        '--urppp-action-border': 'none',
        '--urppp-action-shadow': 'none',
        '--urppp-action-bg': 'transparent',
        '--urppp-action-color': 'var(--text)',
        '--urppp-menu-radius': '0px',
        '--urppp-menu-border': '1px solid var(--text)',
        '--urppp-menu-shadow': 'none',
        '--urppp-menu-bg': 'transparent',
        '--urppp-menu-color': 'var(--text)',
      };
    }
    if (id === 'brutal') {
      return {
        '--radius': '0px',
        '--radius-sm': '0px',
        '--shadow': '6px 6px 0 #000',
        '--border-w': '3px',
        '--urppp-card-border': '3px solid #000',
        '--urppp-input-border': '2px solid #000',
        '--urppp-action-radius': '0px',
        '--urppp-action-border': '2px solid var(--text)',
        '--urppp-action-shadow': '3px 3px 0 var(--text)',
        '--urppp-action-bg': 'var(--surface)',
        '--urppp-action-color': 'var(--text)',
        '--urppp-menu-radius': '0px',
        '--urppp-menu-border': '2px solid var(--text)',
        '--urppp-menu-shadow': '3px 3px 0 var(--text)',
        '--urppp-menu-bg': 'var(--surface)',
        '--urppp-menu-color': 'var(--text)',
      };
    }
    if (id === 'neu') {
      return {
        '--radius': '16px',
        '--radius-sm': '12px',
        '--shadow': '5px 5px 10px #BEC3CA, -5px -5px 10px #F7F9FC',
        '--border-w': '0px',
        '--urppp-card-border': 'none',
        '--urppp-input-border': '1px solid rgba(38,49,66,.16)',
        '--urppp-input-shadow': 'inset 2px 2px 4px rgba(38,49,66,.16), inset -2px -2px 4px rgba(255,255,255,.72)',
        '--urppp-action-radius': '12px',
        '--urppp-action-border': 'none',
        '--urppp-action-shadow': 'var(--shadow)',
        '--urppp-action-bg': 'var(--bg)',
        '--urppp-action-color': 'var(--text)',
        '--urppp-menu-radius': '12px',
        '--urppp-menu-border': 'none',
        '--urppp-menu-shadow': 'var(--shadow)',
        '--urppp-menu-bg': 'var(--bg)',
        '--urppp-menu-color': 'var(--text)',
      };
    }
    // apple / default：胶囊主按钮，菜单按钮为轻灰圆角面板
    return {
      '--radius': '18px',
      '--radius-sm': '12px',
      '--shadow': '0 4px 16px rgba(0,0,0,0.08), 0 1px 3px rgba(0,0,0,0.04)',
      '--border-w': '0px',
      '--urppp-card-border': id === 'apple' && isAppleEdgeLine() ? '1px solid rgba(0,0,0,0.08)' : 'none',
      '--urppp-input-border': '1px solid var(--border)',
      '--urppp-action-radius': '999px',
      '--urppp-action-border': 'none',
      '--urppp-action-shadow': '0 2px 6px var(--ring)',
      '--urppp-action-bg': 'var(--primary)',
      '--urppp-action-color': 'var(--surface)',
      '--urppp-menu-radius': '12px',
      '--urppp-menu-border': id === 'apple' && isAppleEdgeLine() ? '1px solid var(--border)' : 'none',
      '--urppp-menu-shadow': '0 1px 3px rgba(0,0,0,.08)',
      '--urppp-menu-bg': 'var(--input-bg)',
      '--urppp-menu-color': 'var(--text)',
    };
  }


  function urpppCardBorderValue() {
    // 类Apple：可选淡边线；极简扁平：硬边；其它默认浅边
    try {
      const skin = getSkin();
      if (skin === 'apple') {
        return isAppleEdgeLine()
          ? '1px solid rgba(0,0,0,0.08)'
          : 'none';
      }
      if (skin === 'flat') return '2px solid var(--text)';
      if (skin === 'organic') return '1px solid #E7E0D6';
      if (skin === 'brutal') return '3px solid var(--text)';
      if (skin === 'editorial' || skin === 'neu') return 'none';
    } catch (_) {}
    return '1px solid var(--border)';
  }

  // 皮肤 override 样式引擎已拆至 styles/skins.js（P1-12）：行为不变，依赖注入
  const applySkinAttr = createApplySkinAttr({
    getSkin,
    getSkinShapeOverrides,
    isAppleEdgeLine,
    getBrutalActivePalette,
    applyPersonalDisplay: (...args) => {
      try { return applyPersonalDisplay(...args); } catch (_) { return undefined; }
    },
    shouldApplyPersonalDisplay: () => {
      try { return personalDisplayIsEnabled(); } catch (_) { return false; }
    },
  });

  function setSkin(id) {
    const hit = SKIN_CATALOG.find((s) => s.id === id && s.ready && (s.installed !== false || themeDownloaded(s.id)));
    const localHit = (!hit && localThemes()[id] && themeDownloaded(id)) ? { id, ready: true, installed: false } : null;
    const skin = hit || localHit;
    if (!skin) return false;
    gmSet(SKIN_KEY, skin.id);
    try { syncActiveStoreThemeStyle(skin.id); } catch (_) {}
    try {
      if (!skin.dynamic) setFollowUseDynamic(false);
      if (!skin.dark && isThemeFollowSystem()) setThemeFollowSystem(false);
      const following = isThemeFollowSystem();
      const requested = following ? resolveFollowThemeName() : getCurrent();
      const theme = isThemeModeAvailable(requested, skin.id) ? requested : 'default';
      applySkinAttr();
      applyTheme(theme, { system: following });
    } catch (_) {
      try { applySkinAttr(); } catch (__) {}
    }
    try { syncSettingsPanelUI(); } catch (_) {}
    try { syncNavbarThemeUI(); } catch (_) {}
    try {
      const clean = document.getElementById('urppp-clean-root');
      if (clean && typeof clean.__syncCleanThemeDots === 'function') clean.__syncCleanThemeDots();
    } catch (_) {}
    return true;
  }

  function bindSystemThemeListener() {
    if (window.__urpppSystemThemeBound) return;
    if (!window.matchMedia) return;
    window.__urpppSystemThemeBound = true;
    try {
      const mq = window.matchMedia('(prefers-color-scheme: dark)');
      const onChange = () => {
        if (!isThemeFollowSystem()) return;
        try { applyTheme(resolveFollowThemeName(), { system: true }); } catch (_) {}
      };
      if (mq.addEventListener) mq.addEventListener('change', onChange);
      else if (mq.addListener) mq.addListener(onChange);
    } catch (_) {}
  }

  // 尽早应用主题，让启动遮罩/立方体颜色跟主题一致
  // 先补主题能力登记：下载/本地导入的主题此前没有 dark/dynamic 字段，
  // 首次 applyTheme 会把用户选的暗色判成不可用并改存成 default。
  try { migrateDownloadedThemes(); } catch (_) {}
  try {
    if (isThemeFollowSystem()) applyTheme(resolveFollowThemeName(), { system: true });
    else applyTheme(getCurrent());
  } catch (_) {}
  try { applySkinAttr(); } catch (_) {}
  try { bindSystemThemeListener(); } catch (_) {}

  // ============================================================
  // 登录页重建
  // ============================================================

  const { extractLoginErrorMessage, rebuild } = createLoginFeature({
    DEFAULT_SEED,
    getCurrent,
    getAccent,
    getScheme,
    buildSchemePreview,
    applyTheme,
    hideBootLoader,
  });
  const { beautifyBreadcrumbs } = createBreadcrumbController({});

  // 学籍页：不改 DOM 结构。仅清理列 gutter，让「基本信息」与上方全宽标题同左缘

  // 个人信息修改等单对表单：若被误标查询表单，清掉并恢复横排
  const {
    fixSinglePairProfileForms,
    alignRollInfoLayout,
    pageJQuery,
    bindAllChosenNoPierce,
    ensureQueryChosen,
    scheduleEnsureQueryChosen,
    beautifyPagebar,
    scheduleBeautifyPagebar,
    beautifyFreeClassroomList,
    beautifyQueryForms,
    patchChosenDropdownAlign,
    beautifyApplicationTiles,
    beautifyWorkRestSchedule,
    patchSchoolCalendarLink,
    patchAceTabNavbars,
    restyleInfoboxPercentages,
  } = createQueryFormsBeautifier({
    urpppCardBorderValue,
    ensureWorkRestScheduleStyles,
    ensureRoomSelectorStyles,
  });
  // 培养方案展示：zTree 安静可读版（防闪 + 分片美化 + 全开不卡）
  const { beautifyPlanTree } = createPlanTreeBeautifier({ ensurePlanTreeStyles });
  // 培养方案学分补充：当前课表、历年课表、校任选目录和学生学院只在进入培养方案页时读取。
  let planEvidenceCache = null;
  function planCodeFromLocation() {
    try {
      const match = location.pathname.match(/\/planCompletion\/getPyfaIndex\/([^/?#]+)/);
      return match ? decodeURIComponent(match[1]) : '';
    } catch (_) { return ''; }
  }
  function fetchPlanEvidence(planCode) {
    const key = planCode || 'main';
    if (planEvidenceCache && planEvidenceCache.key === key) return planEvidenceCache.promise;
    const promise = (async () => {
      const currentPromise = (async () => {
        try {
          const pack = await loadScheduleCached(false);
          return pack && Array.isArray(pack.courses) ? pack.courses : [];
        } catch (_) { return []; }
      })();
      const passedPromise = (async () => {
        try {
          const pack = await loadScoresCached(false);
          const list = pack && pack.passing && pack.passing[0] && pack.passing[0].courses;
          return Array.isArray(list) ? list : [];
        } catch (_) { return []; }
      })();
      const historyPromise = (async () => {
        try {
          const html = await fetchText('/student/courseSelect/calendarSemesterCurriculum/index');
          const terms = parseTermOptions(html);
          const groups = await Promise.all(terms.map(async (term) => {
            try {
              const raw = await fetchText('/student/courseSelect/thisSemesterCurriculum/ajaxStudentSchedule/callback', {
                method: 'POST',
                data: 'planCode=' + encodeURIComponent(term),
              });
              return parseTermSchedule(raw, planCode);
            } catch (_) { return []; }
          }));
          return [].concat(...groups);
        } catch (_) { return []; }
      })();
      const catalogPromise = (async () => {
        try {
          const raw = await fetchText('/student/courseSelect/schoolCourse/courseList', {
            method: 'POST',
            data: 'fajhh=' + encodeURIComponent(planCode) + '&searchtj=&xq=0&jc=0&kclbdm=&kclbdm2=&kzmc=',
          });
          return parseSchoolCatalog(raw);
        } catch (_) { return []; }
      })();
      const collegePromise = (async () => {
        try {
          const html = await fetchText('/student/courseSelect/courseSelect/index');
          return parseStudentCollege(html).name;
        } catch (_) { return ''; }
      })();
      const meiyuPromise = loadMeiyuCodes().catch(() => new Set());
      const [currentCourses, passedCourses, termCourses, catalog, studentCollege, meiyuCodes] = await Promise.all([
        currentPromise, passedPromise, historyPromise, catalogPromise, collegePromise, meiyuPromise,
      ]);
      return { currentCourses, passedCourses, termCourses, catalog, studentCollege, meiyuCodes, planCode };
    })();
    planEvidenceCache = { key, promise };
    promise.catch(() => {
      if (planEvidenceCache && planEvidenceCache.key === key) planEvidenceCache = null;
    });
    return promise;
  }
  // 培养方案查增强：点课程复制课程号 + header 搜索 + header 常驻
  let planEnhanceTree = null;
  let planEnhanceHeader = null;
  function initPlanEnhance() {
    try {
      const tree = document.getElementById('treeDemo');
      if (!tree) return;
      const header = document.querySelector('#two h4.header, #two .header');
      if (!header) return;
      if (planEnhanceTree === tree && planEnhanceHeader === header) return;
      planEnhanceTree = tree;
      planEnhanceHeader = header;
      // 先注入本模块样式（必须在使用前，否则 sticky/搜索框样式不生效）
      ensurePlanEnhanceStyles();
      const scrollCtx = header.closest('.scrollspy-example') || header.closest('[class*="scroll"]') || document.getElementById('page-content-template');
      createPlanTreeEnhance({
        tree,
        header,
        scrollCtx,
        deps: {
          toast,
          getInProgressCourses: async () => {
            try {
              if (typeof loadScheduleCached !== 'function') return [];
              const pack = await loadScheduleCached(false);
              return (pack && Array.isArray(pack.courses)) ? pack.courses : [];
            } catch (_) {
              return [];
            }
          },
          getCreditEvidence: () => fetchPlanEvidence(planCodeFromLocation()),
        },
      });
    } catch (_) { /* 非目标页面忽略 */ }
  }
  // 表格外框 wrapper：圆角 + 完整四边线

  // 评估公告 / 通知列表：
  // 真实结构多为 3 列 tr: 圆点 | 标题链接 | 日期（也可能单 td 多 span）

  // 本学期周课表：收束周次滑条；课程块相对父 td（拦截站点 divBuild，避免右闪）
  const { fixWeekScheduleLayout, patchSiteDivBuild, scheduleWeekScheduleFix } = createWeekScheduleFixer({
    ensureWeekScheduleStyles,
    isNativePdfIsolationActive,
  });
  // 学籍页培养方案抽屉：强制左树 / 右详情，每次打开都归位，禁止交错
  const { beautifyCurriculumDrawer, scheduleCurriculumDrawerBeautify } = createCurriculumDrawerBeautifier({
    ensureCurriculumDrawerStyles,
    urpppCardBorderValue,
  });
  // 撤销误套在业务表上的公告样式（如空闲教室）

  const { scheduleScrubTableInlineBg, scrubTableHeaderInlineBg } = createTableInlineStyleScrubber({
    isNativePdfIsolationActive,
  });
  const {
    disarmNoticeTableHover,
    pinNoticeRowSurface,
    scrubNoticeInlineBg,
    stripMistakenNoticeTable,
  } = createNoticeTableSurface({ getCurrentTheme: getCurrent });

  function isNoticePageContext() {
    try {
      const heading = document.querySelector('h4.header, h3.header, h4, h3, .breadcrumb, .page-header');
      return detectNoticePageContext({
        pathname: location.pathname,
        href: location.href,
        title: document.title,
        headingText: heading?.textContent || '',
      });
    } catch (_) {
      return false;
    }
  }

  function isNoticeListTable(table) {
    return classifyNoticeListTable(table, { noticePage: isNoticePageContext() });
  }

  function isBusinessDataTable(table) {
    return classifyBusinessDataTable(table, { noticePage: isNoticePageContext() });
  }

  // 公告渲染：渲染器与生命周期互相引用，先建生命周期（延迟回调），再建渲染器
  let beautifyNoticeTables;
  const { bindNoticeHoverScrub, scheduleBeautifyNoticeTables } = createNoticeTableLifecycle({
    beautifyNoticeTables: (root) => beautifyNoticeTables(root),
    pinNoticeRowSurface,
  });
  ({ beautifyNoticeTables } = createNoticeTableBeautifier({
    isNativePdfIsolationActive,
    bindNoticeHoverScrub,
    scrubNoticeInlineBg,
    stripMistakenNoticeTable,
    disarmNoticeTableHover,
    pinNoticeRowSurface,
    isBusinessDataTable,
    isNoticeListTable,
    isNoticePageContext,
    isNoticeBulletText,
  }));

  const { wrapTables, bindTableWrapObserver } = createTableWrapper({
    isNativePdfIsolationActive,
    isBusinessDataTable,
  });


  // 清理被错误强制显示的空白 modal（无 .in/.show 却 display:block）
  function cleanupStuckModals() {
    try {
      // 1) 清掉我们写在 .modal 上的 display:!important 残留
      // 2) 无 .in/.show 的 modal 一律隐藏
      // 3) 无打开 modal 时清 backdrop / modal-open
      // 不要改抽屉 width/right
      document.querySelectorAll('.modal').forEach((m) => {
        if (!m || !m.style) return;
        if (m.style.getPropertyPriority('display') === 'important') {
          m.style.removeProperty('display');
        }
        const open = m.classList.contains('in') || m.classList.contains('show');
        if (!open) {
          // 站点偶发留下 display:block 且无 in/show → 关不掉的假弹窗
          if (m.style.display === 'block' || getComputedStyle(m).display !== 'none') {
            m.style.setProperty('display', 'none', 'important');
            // 下一帧再去掉 important，避免长期锁死；CSS 关闭态选择器继续兜底
            setTimeout(() => {
              try {
                if (!m.classList.contains('in') && !m.classList.contains('show')) {
                  if (m.style.getPropertyPriority('display') === 'important') m.style.removeProperty('display');
                  m.style.display = 'none';
                }
              } catch (_) {}
            }, 0);
          }
        } else {
          // 打开态：清掉可能错误的 display:none
          if (m.style.display === 'none') m.style.removeProperty('display');
        }
      });
      const anyOpen = !!document.querySelector('.modal.in, .modal.show');
      if (!anyOpen) {
        document.querySelectorAll('.modal-backdrop').forEach((b) => {
          try { if (b.parentElement) b.parentElement.removeChild(b); } catch (_) {}
        });
        if (document.body) {
          document.body.classList.remove('modal-open');
          document.body.style.removeProperty('padding-right');
        }
      }
    } catch (_) { /* ignore */ }
  }
  function patchModalOpenPath() {
    if (window.__urpppModalOpenPatched) return;
    window.__urpppModalOpenPatched = true;
    const unlock = (el) => {
      if (!el || !el.style) return;
      if (el.style.getPropertyPriority('display') === 'important') el.style.removeProperty('display');
      if (el.style.getPropertyPriority('opacity') === 'important') el.style.removeProperty('opacity');
      if (el.style.getPropertyPriority('pointer-events') === 'important') el.style.removeProperty('pointer-events');
      if (el.style.getPropertyPriority('visibility') === 'important') el.style.removeProperty('visibility');
    };
    const forceHide = (m) => {
      if (!m || !m.classList) return;
      try {
        m.classList.remove('in', 'show');
        m.setAttribute('aria-hidden', 'true');
        // 先清再写，确保能压过任何残留
        m.style.removeProperty('display');
        m.style.setProperty('display', 'none', 'important');
        // 下一帧降级为普通 none，避免长期 important 锁死后续打开
        setTimeout(() => {
          try {
            if (!m.classList.contains('in') && !m.classList.contains('show')) {
              if (m.style.getPropertyPriority('display') === 'important') m.style.removeProperty('display');
              m.style.display = 'none';
            }
          } catch (_) {}
        }, 30);
      } catch (_) {}
    };
    const clearBackdrops = () => {
      document.querySelectorAll('.modal-backdrop').forEach((b) => {
        try { if (b.parentElement) b.parentElement.removeChild(b); } catch (_) {}
      });
      if (document.body) {
        document.body.classList.remove('modal-open');
        document.body.style.removeProperty('padding-right');
        document.body.style.removeProperty('overflow');
      }
    };
    const hideModalEl = (m) => {
      if (!m) return;
      // 允许传入 backdrop：找到当前打开 modal
      if (m.classList && m.classList.contains('modal-backdrop')) {
        m = document.querySelector('.modal.in, .modal.show') || m;
      }
      if (!m || !m.classList || !m.classList.contains('modal')) {
        clearBackdrops();
        return;
      }
      unlock(m);
      // 空白关闭要“一定关得掉”：先硬关，再尝试触发站点回调
      forceHide(m);
      clearBackdrops();
      try {
        const $ = (typeof pageJQuery === 'function' && pageJQuery())
          || (typeof unsafeWindow !== 'undefined' && (unsafeWindow.jQuery || unsafeWindow.$))
          || window.jQuery || window.$;
        if ($ && $.fn && typeof $.fn.modal === 'function') {
          try { $(m).trigger('hide.bs.modal'); } catch (_) {}
          try { $(m).modal('hide'); } catch (_) {}
          try { $(m).trigger('hidden.bs.modal'); } catch (_) {}
        }
      } catch (_) {}
      // 双保险
      setTimeout(() => {
        forceHide(m);
        if (!document.querySelector('.modal.in, .modal.show')) clearBackdrops();
        try { cleanupStuckModals(); } catch (_) {}
      }, 0);
    };
    document.addEventListener('show.bs.modal', (e) => {
      const m = e.target;
      if (!m || !m.classList || !m.classList.contains('modal')) return;
      unlock(m);
      // 打开前清掉关闭态 display:none，交给 Bootstrap
      if (m.style.display === 'none') m.style.removeProperty('display');
      // 允许点遮罩关闭（站点有时写 data-backdrop=static 导致空白处关不掉）
      try {
        if (m.getAttribute('data-backdrop') === 'static') m.setAttribute('data-backdrop', 'true');
        if (m.dataset) m.dataset.backdrop = 'true';
      } catch (_) {}
    }, true);
    document.addEventListener('hide.bs.modal', (e) => {
      const m = e.target;
      if (!m || !m.classList || !m.classList.contains('modal')) return;
      // 关闭过程中必须解锁 display:!important，否则永远关不掉
      unlock(m);
    }, true);
    document.addEventListener('hidden.bs.modal', (e) => {
      const m = e.target;
      if (!m || !m.classList || !m.classList.contains('modal')) return;
      forceHide(m);
      // 若已无打开弹窗，清 backdrop
      if (!document.querySelector('.modal.in, .modal.show')) {
        document.querySelectorAll('.modal-backdrop').forEach((b) => {
          try { if (b.parentElement) b.parentElement.removeChild(b); } catch (_) {}
        });
        if (document.body) {
          document.body.classList.remove('modal-open');
          document.body.style.removeProperty('padding-right');
        }
      }
    }, true);
    // 点击遮罩 / 弹窗空白关闭（硬关，不依赖 Bootstrap 是否吃到事件）
    const onBlankClose = (e) => {
      const t = e.target;
      if (!t || !t.closest) return;
      // 点在内容区内部：不关
      if (t.closest('.modal-dialog, .modal-content, .modal-header, .modal-body, .modal-footer')) {
        // 但关闭按钮继续走下面逻辑
        if (!t.closest('[data-dismiss="modal"], .modal .close, .modal [aria-label="Close"]')) return;
      }
      // backdrop
      if (t.classList && t.classList.contains('modal-backdrop')) {
        const open = document.querySelector('.modal.in, .modal.show') || document.querySelector('.modal[style*="display: block"], .modal[style*="display:block"]');
        if (open) {
          e.preventDefault();
          e.stopPropagation();
          hideModalEl(open);
        } else {
          // 没有 open class 也清掉残留遮罩
          e.preventDefault();
          clearBackdrops();
          cleanupStuckModals();
        }
        return;
      }
      // modal shell / outside dialog by geometry
      let shell = null;
      if (t.classList && t.classList.contains('modal')) shell = t;
      else shell = t.closest('.modal.in, .modal.show, .modal');
      if (!shell || !shell.classList.contains('modal')) return;
      const openLike = shell.classList.contains('in') || shell.classList.contains('show') || getComputedStyle(shell).display !== 'none';
      if (!openLike) return;
      const dialog = shell.querySelector('.modal-dialog');
      if (dialog) {
        const r = dialog.getBoundingClientRect();
        const x = e.clientX, y = e.clientY;
        const inside = x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
        if (inside && !t.closest('[data-dismiss="modal"], .modal .close, .modal [aria-label="Close"]')) return;
      } else if (t.closest('.modal-content')) {
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      hideModalEl(shell);
    };
    document.addEventListener('pointerdown', onBlankClose, true);
    document.addEventListener('mousedown', onBlankClose, true);
    document.addEventListener('click', onBlankClose, true);
    // 关闭按钮：立即硬关，避免只靠 Bootstrap
    document.addEventListener('click', (e) => {
      const t = e.target && e.target.closest ? e.target.closest('[data-dismiss="modal"], .modal .close, .modal [aria-label="Close"]') : null;
      if (!t) return;
      const m = t.closest('.modal');
      if (m) {
        e.preventDefault();
        e.stopPropagation();
        hideModalEl(m);
      }
      setTimeout(() => { try { cleanupStuckModals(); } catch (_) {} }, 50);
      setTimeout(() => { try { cleanupStuckModals(); } catch (_) {} }, 220);
    }, true);
    // 侧栏抽屉打开：站点 animate width，清理我们可能写过的锁
    document.addEventListener('click', (e) => {
      const t = e.target && e.target.closest ? e.target.closest('a,button,td,span,div,i') : null;
      if (!t) return;
      // 解锁所有侧栏/modal，避免历史 !important 残留
      ;['curriculumInfo-divcon', 'curriculumInfo-divcon1', 'curriculumInfo-divcon2', 'calssInfo-divcon', 'classroomInfo-divcon', 'billContainer'].forEach((id) => {
        const el = document.getElementById(id);
        if (!el) return;
        unlock(el);
        // 清掉我们可能写过的 opacity/pointer-events 普通属性
        if (el.style.opacity === '0') el.style.removeProperty('opacity');
        if (el.style.pointerEvents === 'none') el.style.removeProperty('pointer-events');
      });
      document.querySelectorAll('.modal').forEach((m) => unlock(m));
      const sel = t.getAttribute && (t.getAttribute('data-target') || t.getAttribute('href') || '');
      // 单独的 '#' 不是合法选择器。站内大量入口写成 <a href="#" onclick="...">（顶栏菜单推荐就是），
      // hash 路由（#/x）与非法 id 同理：都当作没有锚点目标，不能让选择器语法错误打断整个点击处理。
      if (sel && sel.length > 1 && sel.charAt(0) === '#') {
        let m = null;
        try { m = document.querySelector(sel); } catch (_) { /* 非法选择器：无目标 */ }
        if (m) unlock(m);
      }
    }, true);
  }

  let courseOpacityObserverEntry = null;
  let courseOpacityTimer = 0;

  function applyCourseTableOpacity() {
    if (isNativePdfIsolationActive()) return;
    // 只针对周课表：这套改写处理的是周课表卡片的 rgba 底色，
    // 别处叫 #courseTable 的表（如选课页的时间筛选器）不归它管
    const table = document.querySelector('#mycoursetable #courseTable');
    if (!table) return;
    table.querySelectorAll('td').forEach((cell) => {
      const background = cell.style.backgroundColor;
      if (!background || !background.includes('rgba')) return;
      const match = background.match(/rgba\((\d+),\s*(\d+),\s*(\d+),\s*[\d.]+\)/);
      if (match) cell.style.backgroundColor = `rgba(${match[1]},${match[2]},${match[3]},0.5)`;
    });
  }

  function bindCourseTableOpacityObserver() {
    const host = document.getElementById('mycoursetable');
    if (courseOpacityObserverEntry && courseOpacityObserverEntry.root === host && host?.isConnected) {
      applyCourseTableOpacity();
      return;
    }
    clearTimeout(courseOpacityTimer);
    if (courseOpacityObserverEntry) courseOpacityObserverEntry.observer.disconnect();
    courseOpacityObserverEntry = null;
    if (!host) return;
    const observer = new MutationObserver(() => {
      clearTimeout(courseOpacityTimer);
      courseOpacityTimer = setTimeout(applyCourseTableOpacity, 60);
    });
    observer.observe(host, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['style'],
    });
    courseOpacityObserverEntry = { root: host, observer };
    applyCourseTableOpacity();
  }

  // layui iframe 弹窗的首帧守卫已拆到 features/layer-guard：那里主动把主题底色写进内层文档，
  // 因此不必再等内层脚本报到，等待也被压到只剩文档创建到一次轮询。
  // 遮蔽规则仍在 internal.css（属性选择器，第一帧即生效）。

  function beautifyInternal() {
    // body 晚于首屏 applyTheme 时补挂暗色 class
    try {
      const n = getCurrent();
      document.documentElement.dataset.urpppTheme = n;
      document.documentElement.classList.remove('urppp-theme-default', 'urppp-theme-dark', 'urppp-theme-scu-red');
      document.documentElement.classList.add('urppp-theme-' + n);
      if (document.body) {
        document.body.dataset.urpppTheme = n;
        document.body.classList.toggle('urppp-dark', n === 'dark');
      }
    } catch (_) {}
    let styleEl = document.getElementById('urppp-internal-style');
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = 'urppp-internal-style';
      document.head.appendChild(styleEl);
    }
    if (styleEl.textContent !== internalStyles) {
      styleEl.textContent = internalStyles;
    }
    // 页面专属样式仅在目标 DOM 出现时注入，避免把日历 / 普通表格规则送进无关页面。
    if (document.querySelector('#main-calendar, #mycoursetable, #courseTable')) ensureCalendarStyles();
    // 表格美化样式：按需注入（非首页 或 页面命中表格/分页时注入，首页无表省 36KB CSSOM）
    if (!isHomePage() || document.querySelector('table.table, table.table-bordered, table.dataTable, #urppagebar')) {
      ensureTableBeautifyStyles();
    }
    // 导航样式紧随其后：与 internal 的覆盖关系保持不变
    let navigationStyle = document.getElementById('urppp-navigation-style');
    if (!navigationStyle) {
      navigationStyle = document.createElement('style');
      navigationStyle.id = 'urppp-navigation-style';
      document.head.appendChild(navigationStyle);
    }
    if (navigationStyle.textContent !== navigationStyles) {
      navigationStyle.textContent = navigationStyles;
    }
    // 首页仪表板样式：仅首页需要（路由切换到首页时 ensureRouteStyles 立即补注；空闲预载兜底）
    if (isHomePage()) ensureDashboardStyles();
    let scheduleCardStyle = document.getElementById('urppp-schedule-card-style');
    if (!scheduleCardStyle) {
      if (isPersonalSchedulePage(location)) ensureScheduleCardStyles();
    }
    // 智能应用推荐页：仅该页需要（iframe 弹窗内容与直访共用同一套样式）
    if (isMenuRecommendPage()) ensureMenuRecommendStyles();
    // 移动端兑底样式：裸规则桌面也生效，不能按视口省略——移动 UA 启动即注，桌面空闲预载（零行为变化，仅错峰解析）
    try { if (window.__urpppIsMobileUA) ensureMobileStyles(); } catch (_) {}
    try { applySkinAttr(); } catch (_) {}

    // 给表格包一层 wrapper：圆角 + 完整外框，绕过 Bootstrap thead border-top:0 和 overflow 裁剪
    cleanupStuckModals();
    patchModalOpenPath();
    // 启动时清掉侧栏/modal 上可能残留的锁定样式
    ;['curriculumInfo-divcon','curriculumInfo-divcon1','curriculumInfo-divcon2','calssInfo-divcon','classroomInfo-divcon'].forEach((id) => {
      const el = document.getElementById(id);
      if (!el || !el.style) return;
      ['display','opacity','pointer-events','visibility'].forEach((p) => {
        if (el.style.getPropertyPriority(p) === 'important') el.style.removeProperty(p);
      });
      if (el.style.opacity === '0') el.style.removeProperty('opacity');
      if (el.style.pointerEvents === 'none') el.style.removeProperty('pointer-events');
    });
    document.querySelectorAll('.modal').forEach((m) => {
      if (m.style && m.style.getPropertyPriority('display') === 'important') m.style.removeProperty('display');
    });
    wrapTables();
    scheduleBeautifyNoticeTables();
    scheduleScrubTableInlineBg();
setTimeout(() => document.querySelectorAll('table').forEach((tb) => { if (isBusinessDataTable(tb)) stripMistakenNoticeTable(tb); }), 500);
    scheduleWeekScheduleFix();
    fixWeekScheduleLayout();
    scheduleCurriculumDrawerBeautify();
    beautifyCurriculumDrawer();
    bindTableWrapObserver();
    startLayerGuard();
    startDrawerOffsetSync();
    try { startCourseSelectEnhance({ ensureStyles: ensureCourseSelectStyles }); } catch (_) { /* ignore */ }
    installConfirmDialogWhenReady();
    // 首页进行组件级重构
    const pageContent = document.querySelector('.page-content');
    const hasWidgets = pageContent && pageContent.querySelectorAll('.widget-box').length >= 4;
    if (hasWidgets) rebuildDashboard();
    // 可申请业务方块：首页 dashboard 里的那批由 dashboard 渲染。
    // 等遮罩撤掉再处理：这批图标会改变方块几何，赶在首屏稳定性判定前插入会把遮罩拖长
    let tilePassWaited = 0;
    const scheduleTilePass = () => {
      const loader = document.getElementById('urppp-boot-loader');
      if (loader && tilePassWaited < 20) {
        tilePassWaited += 1;
        setTimeout(scheduleTilePass, 150);
        return;
      }
      if (typeof requestIdleCallback === 'function') requestIdleCallback(() => beautifyApplicationTiles(), { timeout: 1200 });
      else setTimeout(beautifyApplicationTiles, 120);
    };
    scheduleTilePass();

    // 完全重构侧边栏为 Hanako 风格
    rebuildSidebarCompletely();
    syncSidebarUnderNavbar();
    setupMobileNavbar();
    // 移动端导航转换会改变 navbar 实际高度，必须在转换完成后立刻重算内容起点，避免首屏 breadcrumb 被推远。
    syncSidebarUnderNavbar();
    observeNavbarGeometry();

    function setupMobileNavbar() {
      const mobileQuery = '(max-width: 640px)';
      const isNarrow = () => !!(window.matchMedia && window.matchMedia(mobileQuery).matches);

      const syncMobileSidebarMode = (sidebar, narrow) => {
        if (!sidebar || !document.body) return;
        if (narrow) {
          if (!Object.hasOwn(sidebar.dataset, 'urpppDesktopSidebarMin')) {
            sidebar.dataset.urpppDesktopSidebarMin = sidebar.classList.contains('menu-min') ? '1' : '0';
            sidebar.dataset.urpppDesktopBodyMin = document.body.classList.contains('menu-min') ? '1' : '0';
          }
          sidebar.classList.remove('menu-min');
          document.body.classList.remove('menu-min');
          return;
        }
        if (Object.hasOwn(sidebar.dataset, 'urpppDesktopSidebarMin')) {
          sidebar.classList.toggle('menu-min', sidebar.dataset.urpppDesktopSidebarMin === '1');
          document.body.classList.toggle('menu-min', sidebar.dataset.urpppDesktopBodyMin === '1');
          delete sidebar.dataset.urpppDesktopSidebarMin;
          delete sidebar.dataset.urpppDesktopBodyMin;
        }
      };

      const drawerAnimations = new WeakMap();
      const stopDrawerAnimation = (sidebar) => {
        const state = drawerAnimations.get(sidebar);
        if (state) {
          if (state.raf) cancelAnimationFrame(state.raf);
          if (state.timer) clearTimeout(state.timer);
        }
        drawerAnimations.delete(sidebar);
      };
      const animateDrawer = (sidebar, open) => {
        stopDrawerAnimation(sidebar);
        const rect = sidebar.getBoundingClientRect();
        const width = Math.max(rect.width, sidebar.offsetWidth || 0, 260);
        const startX = Math.max(-width, Math.min(0, rect.left));
        const endX = open ? 0 : -width;
        const distance = Math.abs(endX - startX);
        const duration = Math.max(140, Math.round(260 * distance / width));
        const startAt = performance.now();
        const cleanMode = sidebar.classList.contains('urppp-clean-sidebar');
        const activeZ = cleanMode ? '12030' : '1200';
        const hiddenZ = cleanMode ? '12030' : '1030';

        sidebar.style.setProperty('display', 'block', 'important');
        sidebar.style.setProperty('transition', 'none', 'important');
        sidebar.style.setProperty('visibility', 'visible', 'important');
        sidebar.style.setProperty('pointer-events', open ? 'auto' : 'none', 'important');
        sidebar.style.setProperty('z-index', activeZ, 'important');
        sidebar.style.setProperty('transform', `translate3d(${startX}px, 0, 0)`, 'important');
        sidebar.classList.toggle('urppp-drawer-closing', !open);
        sidebar.classList.add('display');
        if (open) document.documentElement.classList.add('urppp-drawer-open');

        const settle = () => {
          sidebar.style.setProperty('transform', `translate3d(${endX}px, 0, 0)`, 'important');
          if (open) {
            sidebar.classList.remove('urppp-drawer-closing');
            sidebar.style.setProperty('pointer-events', 'auto', 'important');
          } else {
            sidebar.classList.remove('display', 'urppp-drawer-closing');
            document.documentElement.classList.remove('urppp-drawer-open');
            sidebar.style.setProperty('visibility', 'hidden', 'important');
            sidebar.style.setProperty('z-index', hiddenZ, 'important');
          }
        };
        const finish = () => {
          const state = drawerAnimations.get(sidebar);
          if (!state || state.done) return;
          state.done = true;
          if (state.raf) cancelAnimationFrame(state.raf);
          if (state.timer) clearTimeout(state.timer);
          drawerAnimations.delete(sidebar);
          settle();
        };
        if (distance < 1) {
          settle();
          return;
        }

        const state = { done: false, raf: 0, timer: 0 };
        drawerAnimations.set(sidebar, state);
        const step = (now) => {
          const current = drawerAnimations.get(sidebar);
          if (!current || current.done) return;
          if (!sidebar.isConnected) {
            stopDrawerAnimation(sidebar);
            return;
          }
          const progress = Math.min(1, (now - startAt) / duration);
          // Apple Expo-Out 物理阻尼：首帧即刻响应，收尾丝滑无拖滞
          const inv = 1 - progress;
          const eased = open ? (1 - inv * inv * inv * inv) : (1 - inv * inv * inv);
          const x = startX + (endX - startX) * eased;
          sidebar.style.setProperty('transform', `translate3d(${x}px, 0, 0)`, 'important');
          if (progress >= 1) {
            finish();
            return;
          }
          current.raf = requestAnimationFrame(step);
        };
        state.raf = requestAnimationFrame(step);
        // 兜底：rAF 在无头/后台标签可能被节流或暂停（CI 偶发卡动画中间态），
        // 用墙钟定时器保证动画必然在 duration 后收尾，与 rAF 到达终点互斥。
        state.timer = setTimeout(finish, duration + 80);
      };
      const setDrawerOpen = (sidebar, toggler, open) => {
        if (!sidebar) return;
        animateDrawer(sidebar, open);
        if (toggler) {
          toggler.setAttribute('aria-expanded', open ? 'true' : 'false');
          toggler.setAttribute('aria-label', open ? '关闭菜单' : '打开菜单');
        }
        try { syncMobileContentOffset(); } catch (_) { /* ignore */ }
      };

      const closeDrawer = () => {
        setDrawerOpen(
          document.getElementById('sidebar'),
          document.getElementById('urppp-mobile-menu-button'),
          false,
        );
      };

      const syncMobileSearchLayout = () => {
        const panel = document.getElementById('urppp-mobile-search-panel');
        const formSearch = panel?.querySelector('#form-search');
        if (!formSearch) return;
        Object.entries({
          position: 'relative', right: 'auto', top: 'auto', left: 'auto',
          transform: 'none', width: '100%', 'min-width': '0', 'max-width': 'none',
          height: '36px', opacity: '1', margin: '0', overflow: 'visible', 'z-index': '1',
        }).forEach(([key, value]) => formSearch.style.setProperty(key, value, 'important'));
        [formSearch.querySelector('form'), formSearch.querySelector('.input-icon')].forEach((element) => {
          if (!element) return;
          Object.entries({
            display: 'block', position: 'relative', width: '100%', 'min-width': '0', 'max-width': 'none',
            height: '36px', margin: '0', padding: '0', 'box-sizing': 'border-box',
          }).forEach(([key, value]) => element.style.setProperty(key, value, 'important'));
        });
        const input = formSearch.querySelector('#search-input');
        if (input) {
          input.style.setProperty('display', 'block', 'important');
          input.style.setProperty('width', '100%', 'important');
          input.style.setProperty('min-width', '0', 'important');
          input.style.setProperty('max-width', 'none', 'important');
          input.style.setProperty('height', '36px', 'important');
          input.style.setProperty('box-sizing', 'border-box', 'important');
        }
      };

      const restoreMobileSearch = () => {
        const formSearch = document.getElementById('form-search');
        if (!formSearch || !formSearch.__urpppMobileParent) return;
        const parent = formSearch.__urpppMobileParent;
        const next = formSearch.__urpppMobileNext;
        if (parent.isConnected) {
          if (next && next.parentElement === parent) parent.insertBefore(formSearch, next);
          else parent.appendChild(formSearch);
        }
        formSearch.classList.remove('urppp-mobile-form-search');
        formSearch.dataset.open = '0';
        // 清除移动端残留内联，避免桌面搜索框/结果被 width:0/opacity:0/z-index:10/overflow:hidden 污染
        formSearch.removeAttribute('style');
        delete formSearch.__urpppMobileParent;
        delete formSearch.__urpppMobileNext;
        // 重新初始化桌面搜索（恢复 urppp-desktop-search 样式与点击行为）
        try { bindDesktopNavbarSearch(); } catch (_) { /* ignore */ }
      };

      const restoreNativeMenuToggler = () => {
        const nativeToggler = document.querySelector('#navbar .menu-toggler');
        if (!nativeToggler || nativeToggler.dataset.urpppMobileHidden !== '1') return;
        nativeToggler.style.removeProperty('display');
        nativeToggler.removeAttribute('aria-hidden');
        if (nativeToggler.dataset.urpppPreviousTabindex) {
          nativeToggler.setAttribute('tabindex', nativeToggler.dataset.urpppPreviousTabindex);
        } else {
          nativeToggler.removeAttribute('tabindex');
        }
        delete nativeToggler.dataset.urpppPreviousTabindex;
        delete nativeToggler.dataset.urpppMobileHidden;
      };

      const ensureMenuToggler = () => {
        const existing = document.getElementById('urppp-mobile-menu-button');
        if (!isNarrow()) {
          existing?.remove();
          restoreNativeMenuToggler();
          return null;
        }
        if (existing) return existing;
        const navbar = document.getElementById('navbar');
        const sidebar = document.getElementById('sidebar');
        if (!navbar || !sidebar) return null;

        const nativeToggler = navbar.querySelector('.menu-toggler');
        if (nativeToggler) {
          nativeToggler.dataset.urpppMobileHidden = '1';
          nativeToggler.dataset.urpppPreviousTabindex = nativeToggler.getAttribute('tabindex') || '';
          nativeToggler.style.setProperty('display', 'none', 'important');
          nativeToggler.setAttribute('aria-hidden', 'true');
          nativeToggler.setAttribute('tabindex', '-1');
        }

        const toggler = document.createElement('button');
        toggler.type = 'button';
        toggler.id = 'urppp-mobile-menu-button';
        toggler.className = 'urppp-mobile-menu-button';
        toggler.setAttribute('aria-label', '打开菜单');
        toggler.setAttribute('aria-expanded', 'false');
        const host = navbar.querySelector('.navbar-container') || navbar;
        host.insertBefore(toggler, host.firstChild);
        return toggler;
      };

      const ensureMenuButtonIcon = (toggler) => {
        if (!toggler || toggler.dataset.urpppIconReady) return;
        toggler.dataset.urpppIconReady = '1';
        toggler.innerHTML = [
          '<span class="urppp-menu-icon" aria-hidden="true">',
          '<svg class="urppp-menu-icon-open" viewBox="0 0 24 24" focusable="false">',
          '<path d="M5 8h14"></path><path d="M5 16h10"></path>',
          '</svg>',
          '<svg class="urppp-menu-icon-close" viewBox="0 0 24 24" focusable="false">',
          '<path d="M7 7l10 10"></path><path d="M17 7 7 17"></path>',
          '</svg>',
          '</span>',
        ].join('');
      };

      const bindDrawerControls = () => {
        const toggler = ensureMenuToggler();
        const sidebar = document.getElementById('sidebar');
        if (toggler) ensureMenuButtonIcon(toggler);
        if (toggler && sidebar && !toggler.__urpppToggleHandler) {
          toggler.setAttribute('aria-label', '打开菜单');
          toggler.setAttribute('aria-expanded', sidebar.classList.contains('display') ? 'true' : 'false');
          toggler.__urpppToggleHandler = (event) => {
            event.preventDefault();
            event.stopImmediatePropagation();
            // PJAX 可能替换 sidebar；点击时动态取当前节点，避免按钮继续操作已脱离 DOM 的旧 sidebar。
            const currentSidebar = document.getElementById('sidebar');
            if (!currentSidebar) return;
            if (isNarrow()) syncMobileSidebarMode(currentSidebar, true);
            // 以 sidebar 的真实 class 为状态源；路由重建期间 aria-expanded 可能暂时落后于动画状态。
            const open = !currentSidebar.classList.contains('display');
            setDrawerOpen(currentSidebar, toggler, open);
          };
          toggler.addEventListener('click', toggler.__urpppToggleHandler, true);
        }
        if (!document.__urpppMobileDrawerOutsideBound) {
          document.__urpppMobileDrawerOutsideBound = true;
          document.addEventListener('click', (event) => {
            // 仅移动端视口生效：桌面端 ACE 自身管理 sidebar 折叠，插件不介入
            if (!isNarrow() || !event.target.closest) return;
            const activeSidebar = document.getElementById('sidebar');
            if (!activeSidebar || !activeSidebar.classList.contains('display')) return;
            // 清爽模式自管侧边栏开合（含汉堡），避免捕获阶段先收回再展开
            const cleanRoot = document.getElementById('urppp-clean-root');
            if (cleanRoot && cleanRoot.classList.contains('open')) return;
            if (event.target.closest('#sidebar, #urppp-mobile-menu-button')) return;
            closeDrawer();
          }, true);
        }
        if (!document.__urpppMobileRouteCloseBound) {
          document.__urpppMobileRouteCloseBound = true;
          document.addEventListener('click', (event) => {
            if (!isNarrow() || !event.target.closest) return;
            // 清爽模式自管侧边栏开合（含点击快捷区），避免 animateDrawer 残留内联样式
            const cleanRoot = document.getElementById('urppp-clean-root');
            if (cleanRoot && cleanRoot.classList.contains('open')) return;
            const link = event.target.closest('#sidebar a[href]');
            if (!link) return;
            const href = String(link.getAttribute('href') || '').trim();
            if (!href || href === '#' || href.startsWith('javascript')) return;
            closeDrawer();
          });
        }
      };

      // 用户菜单按钮：图标改成自绘 SVG，文案决定图形
      const swapActionIcon = (link, label) => {
        const icon = link.querySelector('i');
        if (!icon) return;
        const holder = document.createElement('i');
        holder.className = 'urppp-nav-icon';
        holder.innerHTML = menuIconSvg({ text: label, size: 16 });
        icon.replaceWith(holder);
      };

      const createActionLink = (source, fallback) => {
        const link = source ? source.cloneNode(true) : document.createElement('a');
        link.className = 'urppp-mobile-user-action';
        link.removeAttribute('style');
        link.removeAttribute('id');
        if (!source && fallback) {
          link.href = fallback.href;
          if (fallback.onclick) link.setAttribute('onclick', fallback.onclick);
          link.innerHTML = '<i class="urppp-nav-icon" aria-hidden="true">' + menuIconSvg({ text: fallback.label, size: 16 }) + '</i><span>' + fallback.label + '</span>';
        } else if (source) {
          swapActionIcon(link, String(link.textContent || '').trim());
        }
        return link;
      };

      const ensureMobileUser = (btns, sidebar) => {
        if (document.getElementById('urppp-mobile-user')) return;
        const userLi = btns.querySelector(':scope > li.light-blue')
          || Array.from(btns.children).find((li) => li.querySelector && li.querySelector('.nav-user-photo, .user-menu, .dropdown-menu'));
        const area = document.createElement('section');
        area.id = 'urppp-mobile-user';
        area.className = 'urppp-mobile-user';

        const identity = document.createElement('div');
        identity.className = 'urppp-mobile-user-identity';
        const sourcePhoto = userLi?.querySelector('.nav-user-photo') || document.querySelector('#navbar .nav-user-photo');
        const photo = sourcePhoto ? sourcePhoto.cloneNode(true) : document.createElement('img');
        photo.className = 'nav-user-photo';
        photo.removeAttribute('style');
        if (!photo.getAttribute('src')) photo.setAttribute('src', '/main/queryStudent/img');
        photo.setAttribute('data-urppp-private', 'avatar');
        photo.alt = sourcePhoto?.alt?.replace(/\s+/g, ' ').trim() || '用户头像';

        const sourceInfo = userLi?.querySelector('.user-info') || document.querySelector('#navbar .user-info');
        const copy = document.createElement('span');
        copy.className = 'urppp-mobile-user-copy';
        const welcome = document.createElement('small');
        welcome.className = 'urppp-mobile-user-welcome';
        welcome.textContent = '欢迎您，';
        const name = document.createElement('span');
        name.className = 'user-info urppp-user-name-value';
        name.setAttribute('data-urppp-private', 'name');
        name.textContent = sourceInfo?.textContent?.replace(/^\s*欢迎您[，,]?\s*/g, '').replace(/\s+/g, ' ').trim()
          || sourcePhoto?.alt?.replace(/\s+/g, ' ').trim()
          || '我的账户';
        copy.append(welcome, name);
        identity.append(photo, copy);
        area.appendChild(identity);

        const actions = document.createElement('div');
        actions.className = 'urppp-mobile-user-actions';
        const sourceActions = userLi ? Array.from(userLi.querySelectorAll('.user-menu a, .dropdown-menu a')) : [];
        const fallbacks = [
          { label: '首页', href: '/', icon: 'fa-home' },
          { label: '在线反馈', href: '/main/systemQuestion/index', icon: 'fa-question-circle' },
          { label: '修改密码', href: "javascript:changePassword('/student/rollManagement/personalInfoUpdate/updatePassword')", icon: 'fa-user' },
          { label: '注销', href: '/logout', icon: 'fa-power-off' },
        ];
        if (sourceActions.length) sourceActions.forEach((link) => actions.appendChild(createActionLink(link)));
        else fallbacks.forEach((item) => actions.appendChild(createActionLink(null, item)));
        area.appendChild(actions);

        const header = sidebar.querySelector('.urppp-sidebar-header');
        if (header && header.nextSibling) sidebar.insertBefore(area, header.nextSibling);
        else if (header) sidebar.appendChild(area);
        else sidebar.insertBefore(area, sidebar.firstChild);
        try { applyPersonalDisplay(area); } catch (_) { /* ignore */ }
      };

      const ensureMobileQuick = (btns, sidebar, menus, opts = {}) => {
        if (!menus || document.getElementById('urppp-mobile-quick')) return;
        const quick = document.createElement('section');
        quick.id = 'urppp-mobile-quick';
        quick.className = 'urppp-mobile-quick';
        quick.innerHTML = '<div class="urppp-mobile-quick-title">快捷功能</div>';

        const toolRow = document.createElement('div');
        toolRow.className = 'urppp-mobile-tool-row';
        const helpSource = btns.querySelector(':scope > li > a[href*="customerServiceCenter"]');
        const help = helpSource ? helpSource.cloneNode(true) : document.createElement('a');
        help.className = 'urppp-mobile-tool-button urppp-mobile-help-button';
        help.removeAttribute('style');
        help.removeAttribute('onclick');
        help.removeAttribute('data-toggle');
        help.removeAttribute('target');
        help.querySelectorAll('[style]').forEach((element) => element.removeAttribute('style'));
        const helpHref = String(help.getAttribute('href') || '').trim();
        if (!helpHref || helpHref === '#' || helpHref.startsWith('javascript')) help.href = '/main/customerServiceCenter';
        {
          const helpIcon = help.querySelector('i');
          const holder = document.createElement('i');
          holder.className = 'urppp-nav-icon';
          holder.innerHTML = menuIconSvg({ text: '帮助', size: 17 });
          if (helpIcon) helpIcon.replaceWith(holder);
          else help.insertBefore(holder, help.firstChild);
        }
        help.querySelectorAll('span').forEach((span) => span.remove());
        help.insertAdjacentHTML('beforeend', '<span>帮助</span>');
        toolRow.appendChild(help);

        const searchButton = document.createElement('button');
        searchButton.type = 'button';
        searchButton.id = 'urppp-mobile-search-button';
        searchButton.className = 'urppp-mobile-tool-button';
        searchButton.setAttribute('aria-expanded', 'false');
        searchButton.innerHTML = '<i class="urppp-nav-icon" aria-hidden="true">' + menuIconSvg({ text: '搜索', size: 17 }) + '</i><span>搜索</span>';
        toolRow.appendChild(searchButton);
        quick.appendChild(toolRow);

        const links = document.createElement('div');
        links.className = 'urppp-mobile-quick-links';
        Array.from(btns.querySelectorAll(':scope > li > a')).forEach((anchor) => {
          const owner = anchor.closest('li');
          if (owner?.classList.contains('light-blue')) return;
          if (owner?.querySelector('#intellegenceUDiv, #form-search')) return;
          // 站点有些入口把行为挂在内联 onclick 上（作息时间表、菜单推荐），这类要连行为一起保留。
          // 白名单先算出来，因为它是“是否算下拉”的判据之一。
          const rawOnclick = String(anchor.getAttribute('onclick') || '');
          // 站点把「应用推荐」升级成了「智能服务」，onclick 由 openMenuRecommend 换成 openIntelligentService；
          // 两者都是内联行为 + dropdown-toggle 类，白名单要同时认，否则侧边栏快捷区会直接丢掉这个入口
          const keepOnclick = /openWorkRestSchedule|openMenuRecommend|openIntelligentService|open\w*Schedule/i.test(rawOnclick);
          if (anchor === helpSource) return;
          // dropdown-toggle 一律跳过是为了不把顶栏下拉菜单搬进快捷区；
          // 但带白名单 onclick 的入口不是下拉，它只是站点给加了同一个 class。
          if (anchor.classList.contains('dropdown-toggle') && !keepOnclick) return;
          if (!anchor.getAttribute('href') && !anchor.getAttribute('onclick')) return;
          const clone = anchor.cloneNode(true);
          clone.className = 'urppp-mobile-quick-link';
          clone.removeAttribute('style');
          // 克隆上不保留下拉语义（class 已被替换，data-toggle 也去掉），只留站点的 onclick
          clone.removeAttribute('data-toggle');
          if (!keepOnclick) clone.removeAttribute('onclick');
          // 快捷区图标与前边栏同源：把克隆过来的字体图标换成自绘 SVG
          {
            const label = String(clone.textContent || '').trim();
            const originalIcon = clone.querySelector('i');
            const originalIconClass = originalIcon ? Array.from(originalIcon.classList).join(' ') : '';
            const icon = document.createElement('i');
            icon.className = 'urppp-quick-icon';
            icon.innerHTML = menuIconSvg({ text: label, iconClass: originalIconClass, size: 17 });
            if (originalIcon) originalIcon.replaceWith(icon);
            else clone.insertBefore(icon, clone.firstChild);
          }
          // 假期状态等静态项：清爽模式下完全不可点（删 href 变纯文本）
          if (opts.cleanMode) {
            const href = String(anchor.getAttribute('href') || '');
            const isStatic = href === '/holiday' || /holiday/i.test(href) || /假期/.test(anchor.textContent || '');
            if (isStatic) {
              clone.removeAttribute('href');
              clone.removeAttribute('target');
              clone.style.cursor = 'default';
              clone.style.pointerEvents = 'none';
            }
          }
          links.appendChild(clone);
        });
        const searchPanel = document.createElement('div');
        searchPanel.id = 'urppp-mobile-search-panel';
        searchPanel.className = 'urppp-mobile-search-panel';
        searchPanel.hidden = true;
        // 复用站点 form-search（含 Bootstrap typeahead 关键词检索）：清爽模式同样走移动端面板逻辑，
        // 输入关键词弹出原生搜索结果框；退出时 restoreMobileSearch 移回 navbar 并重建桌面搜索
        {
          const formSearch = document.getElementById('form-search');
          if (formSearch) {
            if (!formSearch.__urpppMobileParent) {
              formSearch.__urpppMobileParent = formSearch.parentElement;
              formSearch.__urpppMobileNext = formSearch.nextSibling;
            }
            formSearch.classList.add('urppp-mobile-form-search');
            formSearch.dataset.open = '0';
            searchPanel.appendChild(formSearch);
            syncMobileSearchLayout();
          }
        }
        quick.appendChild(searchPanel);
        if (links.children.length) quick.appendChild(links);
        searchButton.addEventListener('click', (event) => {
          event.preventDefault();
          event.stopPropagation();
          const open = searchPanel.hidden;
          if (open) {
            // 自愈：form-search 不在面板内（被外部逻辑移走/重建）时找回并重新移入
            let fs = searchPanel.querySelector('#form-search');
            if (!fs) {
              fs = document.getElementById('form-search');
              if (fs) {
                if (!fs.__urpppMobileParent) {
                  fs.__urpppMobileParent = fs.parentElement;
                  fs.__urpppMobileNext = fs.nextSibling;
                }
                fs.classList.add('urppp-mobile-form-search');
                fs.dataset.open = '0';
                searchPanel.appendChild(fs);
              }
            }
            // 每次打开都重置 form-search 布局并聚焦，确保 typeahead 输入态稳定
            syncMobileSearchLayout();
            if (fs) {
              // data-open 只属于桌面顶栏搜索；移动面板以 hidden/aria-expanded 管理开合。
              fs.dataset.open = '0';
              fs.style.setProperty('pointer-events', 'auto', 'important');
              fs.style.setProperty('opacity', '1', 'important');
              // 站点桌面搜索可能残留 width:0（关闭态），面板内强制全宽
              fs.style.setProperty('width', '100%', 'important');
              fs.style.setProperty('min-width', '0', 'important');
            }
            searchPanel.hidden = false;
            searchPanel.classList.add('open');
            setTimeout(() => searchPanel.querySelector('#search-input')?.focus(), 30);
            searchButton.setAttribute('aria-expanded', 'true');
          } else {
            searchPanel.hidden = true;
            searchPanel.classList.remove('open');
            searchButton.setAttribute('aria-expanded', 'false');
          }
        });
        sidebar.insertBefore(quick, menus);
      };

      const apply = () => {
        const narrow = isNarrow();
        const btns = document.querySelector('#navbar .navbar-buttons .ace-nav');
        const sidebar = document.getElementById('sidebar');
        const menus = document.getElementById('urppp-menus');
        if (sidebar) syncMobileSidebarMode(sidebar, narrow);
        bindDrawerControls();
        if (!narrow) {
          // 清爽模式打开期间不恢复移动端搜索（form-search 留在侧边栏面板供 typeahead 使用）
          const cleanOpen = document.documentElement.classList.contains('urppp-clean-open');
          if (!cleanOpen) restoreMobileSearch();
          if (!cleanOpen) {
            document.getElementById('urppp-mobile-quick')?.remove();
            document.getElementById('urppp-mobile-user')?.remove();
          }
          const cleanBtn = document.getElementById('urppp-nav-clean');
          const desktopHost = document.getElementById('urppp-nav-theme');
          if (cleanBtn && desktopHost && cleanBtn.parentElement !== desktopHost) desktopHost.appendChild(cleanBtn);
          if (desktopHost) desktopHost.style.setProperty('display', 'inline-flex', 'important');
          return;
        }
        if (!btns || !sidebar) return;
        try {
          const cleanBtn = document.getElementById('urppp-nav-clean');
          const brandHost = document.querySelector('#navbar .navbar-header');
          const themeHost = document.getElementById('urppp-nav-theme');
          if (cleanBtn && brandHost && cleanBtn.parentElement !== brandHost) brandHost.appendChild(cleanBtn);
          if (themeHost) themeHost.style.setProperty('display', 'inline-flex', 'important');
          // 移动端只保留清爽入口，移除校历按钮（inline important 无法被 CSS @media 覆盖）
          document.getElementById('urppp-nav-cal')?.remove();
        } catch (_) { /* ignore */ }
        ensureMobileUser(btns, sidebar);
        ensureMobileQuick(btns, sidebar, menus);
        syncMobileSearchLayout();
      };

      window.__urpppRefreshMobileNavbar = apply;
      window.__urpppCloseMobileDrawer = closeDrawer;
      // 清爽模式复用移动端首页同一套动画，并在接管/退出时显式停止旧帧循环。
      window.__urpppSetDrawerOpen = (sidebar, toggler, open) => { setDrawerOpen(sidebar, toggler, open); };
      window.__urpppStopDrawerAnimation = (sidebar) => { if (sidebar) stopDrawerAnimation(sidebar); };
      // 清爽模式打开时按需注入移动端侧边栏区块（用户卡/快捷区），桌面清爽模式也用移动端样式
      window.__urpppInjectCleanSidebarSections = (sidebar) => {
        const btns = document.querySelector('#navbar .navbar-buttons .ace-nav') || document.querySelector('#navbar .ace-nav');
        const menus = document.getElementById('urppp-menus');
        if (!btns || !sidebar) return;
        try { ensureMobileUser(btns, sidebar); } catch (_) { /* ignore */ }
        // 清爽模式强制使用独立搜索框版本：移除站点版 quick（含被移动的 form-search），重建 cleanMode 版
        const existing = document.getElementById('urppp-mobile-quick');
        if (existing) {
          const panel = existing.querySelector('#urppp-mobile-search-panel');
          if (panel && panel.querySelector('#form-search')) {
            try { restoreMobileSearch(); } catch (_) { /* ignore */ }
          }
          existing.remove();
        }
        try { ensureMobileQuick(btns, sidebar, menus, { cleanMode: true }); } catch (_) { /* ignore */ }
      };
      try { apply(); } catch (_) { /* ignore */ }
      if (window.matchMedia) {
        const mq = window.matchMedia(mobileQuery);
        const onChange = () => apply();
        if (typeof mq.addEventListener === 'function') mq.addEventListener('change', onChange);
        else if (typeof mq.addListener === 'function') mq.addListener(onChange);
      }
      try {
        if (window.__urpppMobileNavbarObserver) window.__urpppMobileNavbarObserver.disconnect();
        let timer = 0;
        const observer = new MutationObserver(() => {
          clearTimeout(timer);
          timer = setTimeout(() => { try { apply(); } catch (_) { /* ignore */ } }, 40);
        });
        const navbar = document.getElementById('navbar');
        const sidebar = document.getElementById('sidebar');
        if (navbar) observer.observe(navbar, { childList: true, subtree: true });
        if (sidebar) observer.observe(sidebar, { childList: true });
        window.__urpppMobileNavbarObserver = observer;
      } catch (_) { /* ignore */ }
    }
    // 强制内容区内边距（ACE 偶发内联样式覆盖）；移动端用紧凑内距
    const urpppMobileLayout = !!(window.matchMedia && window.matchMedia('(max-width: 991px)').matches);
    const urpppContentPadding = urpppMobileLayout ? '20px 8px 24px' : '16px 64px 40px';
    document.querySelectorAll('.page-content, #page-content-template').forEach((el) => {
      el.style.setProperty('padding', urpppContentPadding, 'important');
      el.style.setProperty('box-sizing', 'border-box', 'important');
    });
    alignRollInfoLayout();
    fixSinglePairProfileForms();
    patchAceTabNavbars();
    restyleInfoboxPercentages();
    beautifyFreeClassroomList();
    if (document.querySelector('.infobox-progress, .urppp-free-room-host, #classroomInfo-divcon')) {
      setTimeout(() => { restyleInfoboxPercentages(); beautifyFreeClassroomList(); }, 300);
      setTimeout(() => { restyleInfoboxPercentages(); beautifyFreeClassroomList(); }, 1000);
    }
    if (!isHomePage() || document.getElementById('urppagebar')) {
      ensureTableBeautifyStyles();
      scheduleBeautifyPagebar();
      beautifyPagebar();
    }
    const hasQueryForm = !isHomePage() || !!document.querySelector('form, .chosen-select, .profile-user-info');
    if (hasQueryForm) {
      scheduleEnsureQueryChosen();
      ensureQueryChosen();
      bindAllChosenNoPierce();
      beautifyQueryForms();
      patchChosenDropdownAlign();
      if (!isHomePage()) {
        setTimeout(() => { ensureQueryChosen(); beautifyQueryForms(); }, 250);
        setTimeout(fixSinglePairProfileForms, 400);
      }
    }
    const treeHost = document.getElementById('tree_div') || document.getElementById('treeDemo');
    if (treeHost) {
      ensurePlanTreeStyles();
      beautifyPlanTree();
      initPlanEnhance();
      setTimeout(() => { beautifyPlanTree(); initPlanEnhance(); }, 400);
      if (!window.__urpppPlanTreeObs) {
        let planTimer = 0;
        window.__urpppPlanTreeObs = new MutationObserver(() => {
          const t = document.getElementById('treeDemo');
          if (!t || t.dataset.urpppBusy === '1') return;
          if (!t.querySelector('li > a:not([data-urppp-node-done="1"])')) return;
          clearTimeout(planTimer);
          planTimer = setTimeout(() => beautifyPlanTree(), 220);
        });
        window.__urpppPlanTreeObs.observe(treeHost, { childList: true, subtree: true });
      }
    }
    // 作息时间表：仅轻量样式，不改内容
    if (!window.__urpppWrsBound) {
      window.__urpppWrsBound = true;
      document.addEventListener('shown.bs.modal', (e) => {
        if (e.target && (e.target.id === 'work_rest_schedule_modal' || e.target.querySelector?.('#work_rest_schedule_modal'))) {
          setTimeout(beautifyWorkRestSchedule, 30);
        }
      }, true);
      document.addEventListener('click', (e) => {
        const a = e.target && e.target.closest ? e.target.closest('a,button') : null;
        if (!a) return;
        const onclick = a.getAttribute('onclick') || '';
        const txt = (a.textContent || '').trim();
        if (onclick.includes('openWorkRestSchedule') || txt.includes('作息时间表')) {
          setTimeout(beautifyWorkRestSchedule, 80);
          setTimeout(beautifyWorkRestSchedule, 300);
        }
      }, true);
    }
    beautifyBreadcrumbs();
    rebuildNavbar();
    beautifyApplicationTiles();
    bindDesktopNavbarSearch();
    patchSchoolCalendarLink();

    // 首屏布局在当前页面内容到位后同步完成，避免遮罩撤除后再用延迟波重写面包屑位置。
    alignRollInfoLayout();
    patchAceTabNavbars();
    beautifyBreadcrumbs();

    if (!window.__urpppLoadBound) {
      window.__urpppLoadBound = true;
      window.addEventListener('load', () => {
        rebuildNavbar();
        beautifyApplicationTiles();
        bindDesktopNavbarSearch();
        injectNavbarThemeSwitch();
        patchSchoolCalendarLink();
        beautifyBreadcrumbs();
        alignRollInfoLayout();
        patchAceTabNavbars();
        // 移动端存在额外的导航转换层，等 load 后完成一次转换再报告移动端就绪。
        try {
          if (window.matchMedia && window.matchMedia('(max-width: 991px)').matches) {
            if (typeof window.__urpppRefreshMobileNavbar === 'function') window.__urpppRefreshMobileNavbar();
            window.__urpppMobileNavReady = true;
            notifyCleanBootProgress();
          }
        } catch (_) {}
      });
    }
    if (document.readyState === 'complete') {
      try {
        if (window.matchMedia && window.matchMedia('(max-width: 991px)').matches) {
          if (typeof window.__urpppRefreshMobileNavbar === 'function') window.__urpppRefreshMobileNavbar();
          window.__urpppMobileNavReady = true;
          notifyCleanBootProgress();
        }
      } catch (_) {}
    }

    // 正式首页美化批次完成后撤遮罩（事件驱动，不写死固定延时）；非默认进清爽时 `urppp-ready` 由这里标记
    const markReadyAndHide = () => {
      if (window.__urpppReadyHidden) return;
      // 默认进清爽时：遮罩撤除交给 __urpppCleanBootReady（等清爽首帧/移动端导航就绪），这里不提前撤
      if (window.__urpppCleanBootPending && !window.__urpppCleanBootDone) return;
      window.__urpppReadyHidden = true;
      try { document.body.classList.add('urppp-ready'); hideBootLoader(); } catch (_) {}
    };
    // load 后等待实际首屏几何稳定，且同步等待自定义背景首帧解码/烘焙到位（最多 480ms），避免撤罩后背景缩跳。
    const hideAfterLayoutStable = () => {
      window.__urpppVeilBootAt = Math.round(performance.now());
      return waitForInitialLayoutStable(() => {
        window.__urpppPageLayoutReady = true;
        notifyCleanBootProgress();
        waitBackgroundReady(document, 480).then(markReadyAndHide, markReadyAndHide);
      });
    };
    hideAfterLayoutStable();

    console.log('[URP++] style applied apple-leaning');

    // 课表背景段落不透明度 50%（卡片用 CSS opacity 处理）
    bindCourseTableOpacityObserver();

    // 课表背景卡片高度对齐（CSS translateY 处理）
  }

  // ============================================================
  // 顶栏重建（JS 强制对齐）
  // ============================================================


  function renderBrutalPaletteCards(panel) {
    if (!panel) return;
    const list = panel.querySelector('#urppp-set-brutal-palettes');
    if (!list) return;
    const selected = getBrutalSelectedPalette();
    list.innerHTML = '';
    BRUTAL_PALETTES.filter((palette) => palette.id !== BRUTAL_DEFAULT_PALETTE).forEach((palette) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'urppp-set-scheme' + (palette.id === selected.id ? ' ac' : '');
      card.dataset.palette = palette.id;
      card.innerHTML = [
        '<div class="urppp-set-scheme-preview">',
        '  <span style="background:#000"></span>',
        '  <span style="background:' + palette.accent + '"></span>',
        '  <span style="background:' + palette.secondary + '"></span>',
        '</div>',
        '<div class="urppp-set-scheme-meta">',
        '  <strong>' + palette.name + '</strong>',
        '  <em>' + palette.desc + '</em>',
        '</div>'
      ].join('');
      card.addEventListener('click', () => setBrutalPalette(palette.id, { select: true }));
      list.appendChild(card);
    });
  }

  const privacySettingsController = createPrivacySettingsController({
    getPrivacySettings,
    setPrivacySettings,
    getCustomIdentity,
    setCustomIdentity,
    applyDisplay: () => applyPersonalDisplay(document),
    refreshCleanDisplay: (...args) => refreshCleanPersonalDisplay(...args),
    finishActiveDirectEdit: (cancel) => {
      finishDirectEdit(cancel);
    },
  });

  const syncPrivacySettingsUI = privacySettingsController.sync;
  const collectPrivacySettings = privacySettingsController.collect;
  const setPrivacySettingsStatus = privacySettingsController.setStatus;
  const bindPrivacySettingsUI = privacySettingsController.bind;

  const jsonSettingsController = createJsonSettingsController({
    document,
    getSettings: getScheduleJsonFormatSettings,
    setSettings: setScheduleJsonFormatSettings,
    validateMapping: validateScheduleJsonMapping,
    defaultMapping: DEFAULT_SCHEDULE_JSON_MAPPING,
    getRecoveryMessage: () => scheduleJsonFormatRecoveryMessage,
  });

  const setScheduleJsonSettingsStatus = jsonSettingsController.setStatus;
  const syncScheduleJsonSettingsUI = jsonSettingsController.sync;
  const bindScheduleJsonSettingsUI = jsonSettingsController.bind;

  function syncSettingsPanelUI() {
    const panel = document.getElementById('urppp-settings-panel');
    if (!panel) return;
    const seed = getAccent() || DEFAULT_SEED;
    const scheme = getScheme();
    const currentTheme = getCurrent();
    const followSystem = isThemeFollowSystem();
    const skinId = getSkin();
    const darkSupported = skinSupportsDark(skinId);
    const dynamicSupported = skinSupportsDynamic(skinId);
    const fixedPalettes = skinSupportsFixedPalettes(skinId);
    const modeAvailability = {};
    panel.querySelectorAll('.urppp-set-mode').forEach((button) => {
      modeAvailability[button.dataset.theme] = isThemeModeAvailable(button.dataset.theme, skinId);
    });
    syncThemeSettingsControls(panel, {
      seed,
      currentTheme,
      followSystem,
      skinId,
      darkSupported,
      dynamicSupported,
      fixedPalettes,
      followUseDynamic: isFollowUseDynamic(),
      cleanDefault: isCleanDefault(),
      cleanAnalysis: isCleanAnalysisDirect() ? 'direct' : 'tab',
      appleEdge: isAppleEdgeLine(),
      autoUpdate: isAutoUpdateCheck(),
      globalPreload: isGlobalPreload(),
      scoreAlert: isScoreAlertEnabled(),
      skinTransition: isSkinTransitionEnabled(),
      modeAvailability,
    });
    if (fixedPalettes) renderBrutalPaletteCards(panel);
    try { backgroundController.sync(panel); } catch (_) { /* ignore */ }
    try { syncPrivacySettingsUI(panel); } catch (_) {}
    try { syncScheduleJsonSettingsUI(panel); } catch (_) {}

    // 设置变更后即时刷新清爽模式（成绩分析展示方式等）
    try {
      if (window.__urpppCleanMode && typeof window.__urpppCleanMode.refreshRender === 'function') {
        window.__urpppCleanMode.refreshRender();
      }
    } catch (_) { /* ignore */ }

    // 预设种子
    const presets = panel.querySelector('#urppp-set-presets');
    if (presets) {
      presets.innerHTML = '';
      getAccentPresets().forEach((hex) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'urppp-set-swatch' + (hex.toLowerCase() === seed.toLowerCase() ? ' ac' : '');
        b.title = hex;
        b.style.background = hex;
        b.addEventListener('click', () => {
          gmSet(ACCENT_KEY, hex);
          if (isThemeFollowSystem()) applyTheme(resolveFollowThemeName(), { system: true });
          else applyTheme('scu-red', { manual: true });
          syncSettingsPanelUI();
        });
        presets.appendChild(b);
      });
    }

    // 方案卡
    const schemes = panel.querySelector('#urppp-set-schemes');
    if (schemes) {
      schemes.innerHTML = '';
      listSchemePreviews(seed).forEach((item) => {
        const card = document.createElement('button');
        card.type = 'button';
        card.className = 'urppp-set-scheme' + (item.id === scheme ? ' ac' : '');
        card.dataset.scheme = item.id;
        card.innerHTML = [
          '<div class="urppp-set-scheme-preview">',
          '  <span style="background:' + item.bg + '"></span>',
          '  <span style="background:' + item.surface + ';border-color:' + item.border + '"></span>',
          '  <span style="background:' + item.primary + '"></span>',
          '</div>',
          '<div class="urppp-set-scheme-meta">',
          '  <strong>' + item.name + '</strong>',
          '  <em>' + item.desc + '</em>',
          '</div>'
        ].join('');
        card.addEventListener('click', () => {
          setScheme(item.id);
          gmSet(ACCENT_KEY, seed);
          if (isThemeFollowSystem()) applyTheme(resolveFollowThemeName(), { system: true });
          else applyTheme('scu-red', { manual: true });
          syncSettingsPanelUI();
        });
        schemes.appendChild(card);
      });
    }

    try { renderSkinCards(panel); } catch (e) { try { console.warn('[URP++] renderSkinCards', e); } catch (_) {} }
    try { cleanSizeController.syncPanel(panel); } catch (_) {}
    try { syncClearableInputs(panel); } catch (_) {}
    try {
      const ver = panel.querySelector('.urppp-about-ver, #urppp-about-ver');
      if (ver) {
        ver.textContent = 'SCU URP++ v' + URPPP_VERSION;
        if (ver.tagName === 'A') {
          ver.setAttribute('href', URPPP_UPDATE.repo);
          ver.setAttribute('target', '_blank');
          ver.setAttribute('rel', 'noopener noreferrer');
        }
      }
    } catch (_) {}
    try { ensureAboutLogo(panel); } catch (_) {}
  }

  const settingsPanelController = createSettingsPanelController({
    document,
    ensurePanel: ensureSettingsPanel,
    syncPanel: syncSettingsPanelUI,
    refreshUpdateStatus: (...args) => refreshUpdateStatusHint(...args),
  });

  const themeSettingsController = createThemeSettingsController({
    document,
    theme: {
      isModeAvailable: isThemeModeAvailable,
      apply: applyTheme,
      supportsDark: skinSupportsDark,
      supportsDynamic: skinSupportsDynamic,
      getFollowSystem: isThemeFollowSystem,
      setFollowSystem: setThemeFollowSystem,
      resolveFollowTheme: resolveFollowThemeName,
      getCurrent,
      getFollowDynamic: isFollowUseDynamic,
      setFollowDynamic: setFollowUseDynamic,
      syncNavbar: syncNavbarThemeUI,
    },
    preferences: {
      getCleanDefault: isCleanDefault,
      setCleanDefault,
      getCleanAnalysis: () => (isCleanAnalysisDirect() ? 'direct' : 'tab'),
      setCleanAnalysis,
      getAppleEdge: isAppleEdgeLine,
      setAppleEdge: setAppleEdgeLine,
      applySkin: applySkinAttr,
      getAutoUpdate: isAutoUpdateCheck,
      setAutoUpdate: setAutoUpdateCheck,
      getGlobalPreload: isGlobalPreload,
      setGlobalPreload,
      getScoreAlert: isScoreAlertEnabled,
      setScoreAlert: setScoreAlertEnabled,
      getSkinTransition: isSkinTransitionEnabled,
      setSkinTransition: setSkinTransitionEnabled,
      checkUpdates: (...args) => checkForUpdates(...args),
    },
    accent: {
      normalize: normalizeHexColor,
      setAccent: (color) => gmSet(ACCENT_KEY, color),
      savePreset: saveAccentPreset,
      getScheme,
      setScheme,
      listSchemePreviews,
    },
    syncPanel: syncSettingsPanelUI,
  });

  const pluginManager = createPluginManager({
    GM: {
      getValue: typeof GM_getValue === 'function' ? GM_getValue : null,
      setValue: typeof GM_setValue === 'function' ? GM_setValue : null,
      listValues: typeof GM_listValues === 'function' ? GM_listValues : null,
      xmlHttp: typeof GM_xmlhttpRequest === 'function' ? GM_xmlhttpRequest : null,
      addStyle: typeof GM_addStyle === 'function' ? GM_addStyle : null,
    },
    doc: document,
    hostInfo: { version: URPPP_VERSION },
    // 只读数据接口：插件读课表/周次走这里，不另写一份解析（见 plugin-manager/data-api.js）。
    // 依赖一律包成箭头函数：这些函数/const 在本文件里定义得更晚，直接引用会撞暂时性死区。
    data: createDataApi({
      loadSchedule: (...args) => loadScheduleCached(...args),
      loadScores: (...args) => loadScoresCached(...args),
      normalizeScheduleDataForPage: (...args) => normalizeScheduleDataForPage(...args),
      schedulePlanCodeFromData: (...args) => schedulePlanCodeFromData(...args),
      ensureTermWeekResolved: (...args) => ensureTermWeekResolved(...args),
      getCurrentWeekNumber: (...args) => getCurrentWeekNumber(...args),
      readRememberedTermWeek: (...args) => readRememberedTermWeek(...args),
    }),
    // 动作：会产生副作用，插件必须自己先向用户确认
    actions: createActionApi({
      loadSchedule: (...args) => loadScheduleCached(...args),
      exportIcs: (...args) => exportScheduleIcs(...args),
      exportJson: (...args) => exportScheduleJson(...args),
      exportPng: (...args) => exportSchedulePng(...args),
    }),
    uiDeps: { openSubpanel: (kind) => { if (kind === 'plugin-store') openStoreSubPanel('plugin'); } },
  });

  // 启动时自动装载已缓存插件（含登录页：让辅助登录/2FA 在 id.scu 也生效）
  // 必须在 DOM 就绪后注入，避免辅助脚本在 body 未生成时读 DOM 报错
  (function bootstrapPlugins() {
    const run = () => {
      // 弹窗内层不装载辅助插件：那一帧只需渲染自己，登录/评教流程不可能在其中发生
      if (isEmbeddedRecommendPage()) return;
      // 装载所有已缓存代码的插件：本地导入与商店安装的都会自动回来。
      // 此前写死 bootFromCache('assist')，其它插件刷新后就消失了。
      try { pluginManager.bootAllCached(); } catch (_) { /* ignore */ }
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run);
    else run();
  })();

  function openSettingsPanel() {
    return settingsPanelController.open();
  }

  function closeSettingsPanel() {
    settingsPanelController.close();
  }


  const URPPP_ABOUT_LOGO_DATA = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAACSQAAAC0CAYAAACHK7BeAAAIfklEQVR42u3c0Y2DMBBAwecTJbkL6qUL98RVcD/RRXLITAWIrBcFPTHazDXnHbzoXGu4C9g/2D847+bZ/JgfsH/sH8yP+TE/OF/YP9g/7gJ8x3523sF5Z08/bgEAAAAAAAAAAJAgCQAAAAAAAAAASJAEAAAAAAAAAAAkSAIAAAAAAAAAAEiQBAAAAAAAAAAAJEgCAAAAAAAAAAASJAEAAAAAAAAAAAmSAAAAAAAAAAAAEiQBAAAAAAAAAAAJkgAAAAAAAAAAgARJAAAAAAAAAAAACZIAAAAAAAAAAIAESQAAAAAAAAAAQIIkAAAAAAAAAAAgQRIAAAAAAAAAAECCJAAAAAAAAAAAIEESAAAAAAAAAACQIAkAAAAAAAAAACBBEgAAAAAAAAAAkCAJAAAAAAAAAABIkAQAAAAAAAAAACRIAgAAAAAAAAAASJAEAAAAAAAAAAAkSAIAAAAAAAAAABIkAQAAAAAAAAAACZIAAAAAAAAAAAASJAEAAAAAAAAAAAmSAAAAAAAAAACABEkAAAAAAAAAAAAJkgAAAAAAAAAAgARJAAAAAAAAAABAgiQAAAAAAAAAACBBEgAAAAAAAAAAQIIkAAAAAAAAAAAgQRIAAAAAAAAAAPAMxzXn7Tb87VxruAvwHvaP/QMAAAD+v+f9j/kB82P/mB8AIF9IAgAAAAAAAAAASJAEAAAAAAAAAAAkSAIAAAAAAAAAABIkAQAAAAAAAAAACZIAAAAAAAAAAAASJAEAAAAAAAAAAAmSAAAAAAAAAACABEkAAAAAAAAAAAAJkgAAAAAAAAAAgARJAAAAAAAAAABAgiQAAAAAAAAAACBBEgAAAAAAAAAAQIIkAAAAAAAAAAAgQRIAAAAAAAAAAJAgCQAAAAAAAAAASJAEAAAAAAAAAACQIAkAAAAAAAAAAEiQBAAAAAAAAAAAJEgCAAAAAAAAAABIkAQAAAAAAAAAACRIAgAAAAAAAAAAEiQBAAAAAAAAAAAJkgAAAAAAAAAAABIkAQAAAAAAAAAACZIAAAAAAAAAAIAESQAAAAAAAAAAAAmSAAAAAAAAAACABEkAAAAAAAAAAECCJAAAAAAAAAAAIEESAAAAAAAAAABAgiQAAAAAAAAAACBBEgAAAAAAAAAAkCAJAAAAAAAAAACgEiQBAAAAAAAAAAAJkgAAAAAAAAAAgA0d51pjpwu65rxdD6/abZ4BAAAAeDbvD/O+Duwf+wfnC7+XfWh+8Hs57/lCEgAAAAAAAAAAkCAJAAAAAAAAAABIkAQAAAAAAAAAACRIAgAAAAAAAAAASJAEAAAAAAAAAAAkSAIAAAAAAAAAABIkAQAAAAAAAAAAVIIkAAAAAAAAAAAgQRIAAAAAAAAAAJAgCQAAAAAAAAAASJAEAAAAAAAAAACQIAkAAAAAAAAAAEiQBAAAAAAAAAAAJEgCAAAAAAAAAAASJAEAAAAAAAAAACRIAgAAAAAAAAAAEiQBAAAAAAAAAAAJkgAAAAAAAAAAABIkAQAAAAAAAAAACZIAAAAAAAAAAIAESQAAAAAAAAAAQIIkAAAAAAAAAACABEkAAAAAAAAAAECCJAAAAAAAAAAAIEESAAAAAAAAAABAgiQAAAAAAAAAACBBEgAAAAAAAAAAkCAJAAAAAAAAAABIkAQAAAAAAAAAAJAgCQAAAAAAAAAASJAEAAAAAAAAAAAkSAIAAAAAAAAAABIkAQAAAAAAAAAAJEgCAAAAAAAAAAASJAEAAAAAAAAAAI907HZB51rDz/I5rjlv12OeAQAAAL7Vbu9/vK/zvg77B3C+PN/B/Djv5AtJAAAAAAAAAABAgiQAAAAAAAAAAIAESQAAAAAAAAAAQIIkAAAAAAAAAAAgQRIAAAAAAAAAAJAgCQAAAAAAAAAAIEESAAAAAAAAAACQIAkAAAAAAAAAAEiQBAAAAAAAAAAAkCAJAAAAAAAAAABIkAQAAAAAAAAAACRIAgAAAAAAAAAAEiQBAAAAAAAAAAAkSAIAAAAAAAAAABIkAQAAAAAAAAAACZIAAAAAAAAAAIAESQAAAAAAAAAAAAmSAAAAAAAAAACABEkAAAAAAAAAAECCJAAAAAAAAAAAgARJAAAAAAAAAABAgiQAAAAAAAAAACBBEgAAAAAAAAAAkCAJAAAAAAAAAAAgQRIAAAAAAAAAAJAgCQAAAAAAAAAASJAEAAAAAAAAAACQIAkAAAAAAAAAAEiQBAAAAAAAAAAAJEgCAAAAAAAAAAASJAEAAAAAAAAAACRIAgAAAAAAAAAAEiQBAAAAAAAAAAAJkgAAAAAAAAAAAARJAAAAAAAAAADAvxnXnLfbwFOcaw13gVfZh9g/2D/YPwCeX3h+4bybZ/NjfsyP+QH4rP1sH4LzTr6QBAAAAAAAAAAAJEgCAAAAAAAAAABIkAQAAAAAAAAAACRIAgAAAAAAAAAAEiQBAAAAAAAAAAAJkgAAAAAAAAAAABIkAQAAAAAAAAAACZIAAAAAAAAAAIAESQAAAAAAAAAAAAmSAAAAAAAAAACABEkAAAAAAAAAAECCJAAAAAAAAAAAIEESAAAAAAAAAABAgiQAAAAAAAAAACBBEgAAAAAAAAAAkCAJAAAAAAAAAAAgQRIAAAAAAAAAAJAgCQAAAAAAAAAASJAEAAAAAAAAAAAkSAIAAAAAAAAAAEiQBAAAAAAAAAAAJEgCAAAAAAAAAAASJAEAAAAAAAAAAAiSAAAAAAAAAACABEkAAAAAAAAAAECCJAAAAAAAAAAAIEESAAAAAAAAAABAgiQAAAAAAAAAACBBEgAAAAAAAAAAkCAJAAAAAAAAAABIkAQAAAAAAAAAAJAgCQAAAAAAAAAASJAEAAAAAAAAAAAkSAIAAAAAAAAAAEiQBAAAAAAAAAAAvNEvT/CbGdNA7ngAAAAASUVORK5CYII=';
  // 品牌 favicon：标签页图标换为 URP++ CLI icon（64px，透明底，约 1KB data URI）
  const URPPP_FAVICON_DATA = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAYAAACqaXHeAAABKklEQVR4nOyYUQ6CMBBEB8JZ9A7+e2r/PUQvg8aEZDFo24UC7cxLTFa2y8ckO122Bzk9yJEAIEcCgBwJAHIkAMiRACBnmILxfhvN89A9nld7MDf//l3+nf9mbb0XtQDIGUwcImdz87HzW9fPiLXshBVg1nMLZ7PyuR6yQb0LtQDaJamFSnrArvnYNfqrhYp5wAF5F/IAtEPI/P+hGQ/wXpvyAJCjOSCj4Oz5GamjcjEPcMzua+tdaB8AcprdB6RSzT6gFPIAkFPTHFCEmr4FitDsKJw6SMkDTCwPMHELHpD9NVg13q2wPMDE8gAT1+gBq7fCVePdCssDTCwPMHGIXSsL79IccCZSFyryABO7rpEd80XoQI52giBHAoAcCQByJADIkQAgh16AFwAAAP//5SaXsAAAAAZJREFUAwAjLss3poWr3gAAAABJRU5ErkJggg==';
  function applyBrandFavicon() {
    // 品牌 favicon 与主站美化同一片辖域：@match 为了兼容脚本运行环境覆盖了
    // https://*.scu.edu.cn/*，但标签页图标只该出现在教务系统，其他 SCU 站点保持站方图标。
    // 判据内置在函数里，不依赖调用点位于隔离之后——否则以后在别处再调一次就漏出去了。
    if (!isMainBeautifyTarget) return;
    try {
      // 移除站方 icon link 后注入品牌 favicon（浏览器 data URI 支持良好）
      const head = document.head || document.documentElement;
      head.querySelectorAll('link[rel]').forEach((link) => {
        const rel = (link.getAttribute('rel') || '').toLowerCase();
        if (rel.includes('icon') && !rel.includes('apple-touch')) link.remove();
      });
      const link = document.createElement('link');
      link.rel = 'shortcut icon';
      link.href = URPPP_FAVICON_DATA;
      link.dataset.urpppFavicon = '1';
      head.appendChild(link);
    } catch (_) {}
  }

  function ensureAboutLogo(panel) {
    const img = panel && panel.querySelector ? panel.querySelector('#urppp-about-logo') : document.getElementById('urppp-about-logo');
    if (!img) return;
    // 教务页常拦外链图：直接用内嵌 data URI，不依赖 GitHub/CDN
    if (img.getAttribute('src') !== URPPP_ABOUT_LOGO_DATA) {
      img.setAttribute('src', URPPP_ABOUT_LOGO_DATA);
    }
    img.removeAttribute('referrerpolicy');
    img.alt = 'SCU URP++';
    img.style.maxWidth = '100%';
    img.style.height = 'auto';
    img.style.display = 'block';
  }

  function ensureSettingsPanel() {
    if (document.getElementById('urppp-settings-panel')) return;
    ensureSettingsStyles();
    try { applySkinAttr(); } catch (_) {}
    // 打开设置前先注入已缓存的 catalog cardCss，避免下载主题皮肤卡先残缺再变正常
    try { if (__catalogCache && __catalogCache.length) ensureStoreCardStyles(__catalogCache); } catch (_) {}
    const mask = document.createElement('div');
    mask.id = 'urppp-settings-mask';
    mask.addEventListener('click', closeSettingsPanel);
    const panel = document.createElement('div');
    panel.id = 'urppp-settings-panel';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', 'URP++ 设置');
    const logoCdn = URPPP_ABOUT_LOGO_DATA;
    panel.innerHTML = buildSettingsPanelHtml({
      logoData: URPPP_ABOUT_LOGO_DATA,
      repositoryUrl: URPPP_UPDATE.repo,
      version: URPPP_VERSION,
    });
    document.documentElement.appendChild(mask);
    document.documentElement.appendChild(panel);

    bindSettingsTabs(panel);

    panel.querySelector('#urppp-set-close').addEventListener('click', closeSettingsPanel);
    try { bindPrivacySettingsUI(panel); } catch (e) { console.warn('[URP++] privacy settings', e); }
    try { backgroundController.bind(panel); } catch (e) { console.warn('[URP++] background settings', e); }
    try { cleanSizeController.bind(panel); } catch (e) { console.warn('[URP++] clean size settings', e); }
    try { bindScheduleJsonSettingsUI(panel); } catch (e) { console.warn('[URP++] JSON settings', e); }
    try {
      const backupController = createConfigBackupController({
        gmGet,
        gmSet,
        gmList: typeof GM_listValues === 'function' ? GM_listValues : () => [],
        appVersion: URPPP_VERSION,
        downloadBlob,
        showToast: showFeatureToast,
        onAfterImport: (res) => {
          try { applySkinAttr(); } catch (_) {}
          try { syncActiveStoreThemeStyle(); } catch (_) {}
          try { applyTheme(getCurrent()); } catch (_) {}
          if (res && res.appliedBackground) {
            try { applyBackground(document, gmGet); } catch (_) {}
          }
          if (res && res.appliedPrivacy) {
            try { applyPersonalDisplay(document); } catch (_) {}
          }
          try { cleanSizeController.syncLayout({ force: true }); } catch (_) {}
          try { syncSettingsPanelUI(); } catch (_) {}
        },
      });
      backupController.bind(panel);
    } catch (e) { console.warn('[URP++] config backup settings', e); }
    try { ensureAboutLogo(panel); } catch (_) {}
    const aboutLogo = panel.querySelector('#urppp-about-logo');
    if (aboutLogo && !aboutLogo.__urpppFallback) {
      aboutLogo.__urpppFallback = true;
      aboutLogo.addEventListener('error', () => {
        if (aboutLogo.dataset.fallback === '1') return;
        aboutLogo.dataset.fallback = '1';
        aboutLogo.src = logoCdn;
      });
    }
    themeSettingsController.bind(panel);
    try { enhanceSwitchesAndSliders(panel); } catch (_) {}
    try {
      enhanceClearableInputs(panel, [
        '#urppp-bg-url',
        '#urppp-set-custom-name',
        '#urppp-set-custom-avatar-url',
      ]);
    } catch (_) {}

    // P0：辅助插件装载区（在系统设置→辅助插件位置渲染装载/商店入口）
    try { pluginManager.renderAssistUi(panel.querySelector('#urppp-set-assist-slot')); } catch (e) { console.warn('[URP++] plugin manager', e); }
  }

  // 主题商店 / 插件商店：二级页（铺满设置面板，带返回按钮）
  const {
    openStoreSubPanel,
    closeStoreSubPanel,
    ensureStoreCardStyles,
    fetchCatalogThemes,
    fetchCatalogList,
    clearCatalogCache,
    toast,
    confirmBottom,
    showDownloadProgress,
    fetchCatalogPlugins,
    renderSkinCards,
  } = createStoreFeature({
    normalizeEntry,
    gmGet,
    gmSet,
    gmGetJson,
    gmSetJson,
    httpTextSoft,
    SKIN_KEY,
    SKIN_CATALOG,
    isThemeFollowSystem,
    resolveFollowThemeName,
    applyTheme,
    getCurrent,
    themeDownloaded,
    localThemes,
    saveLocalTheme,
    removeLocalTheme,
    storeThemeStyleEl,
    removeStoreThemeStyle,
    syncActiveStoreThemeStyle,
    getSkin,
    themeCapabilitiesFromCss,
    applySkinAttr,
    setSkin,
    isSkinTransitionEnabled,
    showToast: showFeatureToast,
    syncSettingsPanelUI,
    pluginManager,
  });
  // ===================== 检查更新（主插件 + 可扩展） =====================
  const {
    fetchFirstAvailable,
    setUpdateStatus,
    checkMainUpdate,
    openChangelogModal,
    showUpdateToast,
    maybeAutoCheckUpdate,
    hotUpdateAssist,
    checkForUpdates,
    refreshUpdateStatusHint,
    registerUpdateChecker,
    publishUpdateApi,
  } = createUpdateFeature({
    URPPP_VERSION,
    URPPP_UPDATE,
    httpText,
    isAutoUpdateCheck,
    pluginManager,
    toast,
  });
  const { rebuildSidebarCompletely, syncMobileContentOffset, syncSidebarUnderNavbar } = createSidebarController({});
  function observeNavbarGeometry() {
    try {
      const navbar = document.getElementById('navbar');
      if (!navbar || typeof ResizeObserver !== 'function') return;
      window.__urpppNavbarGeometryObserver?.disconnect();
      window.__urpppNavbarGeometryObserver = new ResizeObserver(() => syncSidebarUnderNavbar());
      window.__urpppNavbarGeometryObserver.observe(navbar);
    } catch (_) { /* ignore */ }
  }

  const { rebuildDashboard } = createDashboardController({
    deps: {
      ensureDashboardStyles,
      statCardPrivacyMarkup: (...args) => statCardPrivacyMarkup(...args),
    },
  });

  // ============================================================
  // 清爽模式 Clean Mode v1.0.0
  // 桌面居中一页 1:1；手机底栏；数据按真实 URP DOM/路径解析
  // 绩点：川大现行百分制对照表；教室：classroomUseStatus 网格
  // ============================================================
  const CLEAN_FLAG = 'urppp-clean-open';

  // 川大 2017-2018 秋季学期起现行百分制/等级制绩点对照表（官方成绩单标准）
  const SCU_GPA_THRESHOLDS = [
    [90, 4.0],
    [85, 3.7],
    [80, 3.3],
    [76, 3.0],
    [73, 2.7],
    [70, 2.3],
    [66, 2.0],
    [63, 1.7],
    [61, 1.3],
    [60, 1.0],
  ];


  function isUnevaluatedScore(raw) {
    if (raw == null || raw === '') return false;
    const s = String(raw).trim();
    if (!s) return false;
    if (/未评估|未评教|待评估|待评教/.test(s)) return true;
    const n = Number(s);
    if (!Number.isNaN(n) && n < 0) return true;
    return false;
  }

  function isValidOfficialGpa(v) {
    if (v == null || v === '') return false;
    const n = Number(v);
    return !Number.isNaN(n) && n >= 0 && n <= 5;
  }

  function firstContentChar(text) {
    const s = String(text || '').trim();
    if (!s) return '';
    const m = s.match(/[\u4e00-\u9fffA-Za-z0-9]/);
    return m ? m[0] : s.charAt(0);
  }

  function weekBitmapActive(bitmap, week) {
    const s = String(bitmap || '');
    const w = Number(week) || 0;
    if (!s || w <= 0 || w > s.length) return false;
    return s.charAt(w - 1) === '1';
  }

  function scoreToGpa(raw) {
    if (raw == null || raw === '') return null;
    const s = String(raw).trim();
    if (!s) return null;
    if (isUnevaluatedScore(s)) return null;
    if (/^免修$|^通过$|^取消$|^缓考$|^旷考$|^缺考$/.test(s)) return null;
    if (/^A\+$/i.test(s) || /^A$/i.test(s)) return 4.0;
    if (/^A-$/i.test(s)) return 3.7;
    if (/^B\+$/i.test(s)) return 3.3;
    if (/^B$/i.test(s)) return 3.0;
    if (/^B-$/i.test(s)) return 2.7;
    if (/^C\+$/i.test(s)) return 2.3;
    if (/^C$/i.test(s)) return 2.0;
    if (/^C-$/i.test(s)) return 1.7;
    if (/^D\+$/i.test(s)) return 1.3;
    if (/^D$/i.test(s)) return 1.0;
    if (/^F$/i.test(s)) return 0;
    if (/优秀/.test(s)) return 4.0;
    if (/良好/.test(s)) return 3.3;
    if (/中等/.test(s)) return 2.7;
    if (/不及格|不合格|不通过/.test(s)) return 0;
    if (/及格|合格/.test(s)) return 1.7;
    const n = parseFloat(s.replace(/[^\d.]/g, ''));
    if (Number.isNaN(n) || n < 0) return null;
    const score = Math.round(n);
    if (score < 60) return 0;
    for (let i = 0; i < SCU_GPA_THRESHOLDS.length; i += 1) {
      if (score >= SCU_GPA_THRESHOLDS[i][0]) return SCU_GPA_THRESHOLDS[i][1];
    }
    return 0;
  }

  function scoreToNumber(raw) {
    const s = String(raw || '').trim();
    if (!s || isUnevaluatedScore(s)) return null;
    if (/优秀/.test(s)) return 95;
    if (/良好/.test(s)) return 85;
    if (/中等/.test(s)) return 75;
    if (/及格/.test(s) && !/不及格/.test(s)) return 65;
    if (/不及格|不合格|不通过/.test(s)) return 0;
    if (/合格/.test(s)) return 70;
    if (/^A/i.test(s)) return 95;
    if (/^B/i.test(s)) return 85;
    if (/^C/i.test(s)) return 75;
    if (/^D/i.test(s)) return 65;
    if (/^F/i.test(s)) return 0;
    const n = parseFloat(s.replace(/[^\d.]/g, ''));
    if (Number.isNaN(n) || n < 0) return null;
    return n;
  }

  function round2(n) { return Math.round((Number(n) || 0) * 100) / 100; }
  function isRequiredAttr(attr) { return /必修/.test(String(attr || '')); }

  function summarizeCourses(list) {
    let creditSum = 0, scoreW = 0, gpaW = 0, gpaCredit = 0;
    let reqCredit = 0, reqScoreW = 0, reqGpaW = 0, reqGpaCredit = 0;
    (list || []).forEach((c) => {
      if (c && (c.unevaluated || isUnevaluatedScore(c.score))) return;
      const cr = Number(c.credit) || 0;
      const sc = scoreToNumber(c.score);
      const gp = (isValidOfficialGpa(c.officialGpa) ? Number(c.officialGpa) : scoreToGpa(c.score));
      if (sc == null || cr <= 0) return;
      creditSum += cr;
      scoreW += sc * cr;
      if (gp != null) { gpaW += gp * cr; gpaCredit += cr; }
      if (c.required) {
        reqCredit += cr;
        reqScoreW += sc * cr;
        if (gp != null) { reqGpaW += gp * cr; reqGpaCredit += cr; }
      }
    });
    return {
      totalCredit: round2(creditSum),
      avgScore: round2(creditSum ? scoreW / creditSum : 0),
      avgGpa: round2(gpaCredit ? gpaW / gpaCredit : 0),
      requiredCredit: round2(reqCredit),
      requiredGpa: round2(reqGpaCredit ? reqGpaW / reqGpaCredit : 0),
      requiredAvg: round2(reqCredit ? reqScoreW / reqCredit : 0),
      count: (list || []).length
    };
  }

  function absUrl(url) {
    const u = String(url || '');
    if (/^https?:\/\//i.test(u)) return u;
    if (u.startsWith('//')) return location.protocol + u;
    if (u.startsWith('/')) return location.origin + u;
    return location.origin + '/' + u.replace(/^\.\//, '');
  }

  // 注意：不要带 X-Requested-With，否则部分 URP 页只回片段、没有完整 table
  function fetchText(url, opts) {
    // 统一网络层：站点会话版（同源相对路径 + withCredentials + POST 支持），失败抛错
    return httpText(absUrl(url), {
      method: (opts && opts.method) || 'GET',
      data: (opts && opts.data) || null,
      headers: (opts && opts.headers) || {},
      withCredentials: true,
    });
  }

  function parseHtml(html) {
    return new DOMParser().parseFromString(String(html || ''), 'text/html');
  }

  // 样式注入工厂：同构 ensure*Style 的统一实现（id 幂等，已注入则跳过）
  // 始终插在所有商店主题 <style data-urppp-store-theme> 之前，保证商店/第三方主题 CSS 在层叠顺序上永远高于主插件默认样式
  function ensureStyleOnce(id, css) {
    if (document.getElementById(id)) return;
    const style = document.createElement('style');
    style.id = id;
    style.textContent = css;
    const head = document.head || document.documentElement;
    const firstStoreTheme = head.querySelector('style[data-urppp-store-theme]');
    if (firstStoreTheme) head.insertBefore(style, firstStoreTheme);
    else head.appendChild(style);
  }

  function ensureFeatureStyles() { ensureStyleOnce('urppp-feature-style', featureStyles); }

  function ensureCalendarStyles() { ensureStyleOnce('urppp-calendar-style', calendarStyles); }

  function ensureScheduleExportStyles() { ensureStyleOnce('urppp-schedule-export-style', scheduleExportStyles); }

  function ensureSettingsStyles() {
    ensureStyleOnce('urppp-settings-style', settingsStyles);
    ensureStyleOnce('urppp-ui-motion-style', uiMotionStyles);
  }
  function ensureUiMotionStyles() { ensureStyleOnce('urppp-ui-motion-style', uiMotionStyles); }

  // ---- 条件性样式分组：命中即注 + 空闲预载（最终与全量注入等价，仅首屏解析错峰）----
  function ensureDashboardStyles() { ensureStyleOnce('urppp-dashboard-style', dashboardStyles); }

  function ensureScheduleCardStyles() { ensureStyleOnce('urppp-schedule-card-style', scheduleCardStyles); }

  function ensurePlanEnhanceStyles() { ensureStyleOnce('urppp-plan-enhance-style', planEnhanceStyles); }

  function ensurePlanTreeStyles() { ensureStyleOnce('urppp-plan-tree-style', planTreeStyles); }

  function ensureCurriculumDrawerStyles() { ensureStyleOnce('urppp-curriculum-drawer-style', curriculumDrawerStyles); }

  function ensureWeekScheduleStyles() { ensureStyleOnce('urppp-week-schedule-style', weekScheduleStyles); }

  function ensureWorkRestScheduleStyles() { ensureStyleOnce('urppp-work-rest-schedule-style', workRestScheduleStyles); }

  function ensureRoomSelectorStyles() { ensureStyleOnce('urppp-room-selector-style', roomSelectorStyles); }

  function ensureCourseSelectStyles() { ensureStyleOnce('urppp-course-select-style', courseSelectStyles); }

  function ensureTableBeautifyStyles() { ensureStyleOnce('urppp-table-beautify-style', tableBeautifyStyles); }

  function ensureMobileStyles() { ensureStyleOnce('urppp-mobile-style', mobileStyles); }

  function ensureMenuRecommendStyles() { ensureStyleOnce('urppp-menu-recommend-style', menuRecommendStyles); }

  // 退课确认框由页面自己的 layui 渲染（其 dialog 样式已在 internal.css 接管），
  // 但提示语只有「是否确定要删除此门课程？」，不说退的是哪一门。
  // 这里包装 urp.confirm 补上课程信息；页面脚本可能晚于插件执行，所以带几次重试。
  function installConfirmDialogWhenReady(attempt = 0) {
    try {
      if (installConfirmDialog()) return;
    } catch (_) {}
    if (attempt < 10) setTimeout(() => installConfirmDialogWhenReady(attempt + 1), 300);
  }

  function ensureRouteStyles() { // 路由切换到目标页时立即补注，零首屏浪费
    try { if (isHomePage()) ensureDashboardStyles(); else ensureTableBeautifyStyles(); } catch (_) {}
    try {
      if (document.querySelector('#main-calendar, #mycoursetable, #courseTable')) ensureCalendarStyles();
      if (isPersonalSchedulePage(location)) { ensureScheduleCardStyles(); ensureWeekScheduleStyles(); }
    } catch (_) {}
    try { if (isMenuRecommendPage()) ensureMenuRecommendStyles(); } catch (_) {}
    try { if (document.getElementById('treeDemo') || document.getElementById('tree_div')) ensurePlanTreeStyles(); } catch (_) {}
    try { if (document.getElementById('curriculumInfo-divcon') || document.getElementById('curriculumInfo-divcon2')) ensureCurriculumDrawerStyles(); } catch (_) {}
    try { if (document.getElementById('work_rest_schedule_modal')) ensureWorkRestScheduleStyles(); } catch (_) {}
    try { if (document.querySelector('#drag-ul, #drag-ol, #test-drag, #xq-section, #queryFreeClassRoom')) ensureRoomSelectorStyles(); } catch (_) {}
  }

  function scheduleDeferredStyles() { // 仅按环境补载必要分组，不向首页塞入无关重样式
    if (window.__urpppDeferredStylesDone) return;
    window.__urpppDeferredStylesDone = true;
    const runAll = () => {
      try {
        if (document.documentElement.classList.contains('urppp-mobile') || window.innerWidth <= 960) {
          ensureMobileStyles();
        }
      } catch (_) {}
      try { if (isHomePage()) ensureDashboardStyles(); } catch (_) {}
      try { if (isPersonalSchedulePage(location)) ensureScheduleCardStyles(); } catch (_) {}
    };
    try {
      if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(runAll, { timeout: 4000 });
      else setTimeout(runAll, 2200);
    } catch (_) { setTimeout(runAll, 2200); }
  }

  const {
    classifyPrivacyLabel,
    statCardPrivacyMarkup,
    finishDirectEdit,
    personalDisplayIsEnabled,
    applyPersonalDisplay,
    refreshCleanPersonalDisplay,
    personalizedProfile,
  } = createPersonalDisplayController({
    DIRECT_EDIT_LABELS,
    getPrivacySettings,
    setPrivacySettings,
    getCustomIdentity,
    ensureFeatureStyles,
    showFeatureToast,
    getCleanState: () => state,
    renderCleanMode: () => render(),
  });

  const SCHEDULE_EXPORT_API = '/student/courseSelect/thisSemesterCurriculum/ajaxStudentSchedule/callback';
  const SCHEDULE_RESULT_API = '/student/courseSelect/thisSemesterCurriculum/callback';
  const SCHEDULE_PAGE_URL = '/student/courseSelect/thisSemesterCurriculum/index';

  async function resolveSchedulePlanCode() {
    const select = document.querySelector('#planCode, #zxjxjhh');
    if (select && select.value && select.value !== 'no') return String(select.value);
    try {
      const params = new URLSearchParams(location.search);
      const queryPlan = params.get('planCode') || params.get('zxjxjhh');
      if (queryPlan) return queryPlan;
    } catch (_) {}
    if (state && state.schedule && state.schedule.exportData) {
      const cached = state.schedule.exportData.semester && state.schedule.exportData.semester.planCode;
      if (cached) return cached;
    }
    if (/\/student\/courseSelect\/courseSelectResult\//.test(location.pathname)) {
      try {
        const resultRaw = await fetchText(SCHEDULE_RESULT_API);
        const resultData = JSON.parse(resultRaw);
        const resultPlan = schedulePlanCodeFromData(resultData);
        if (resultPlan) return resultPlan;
      } catch (_) {}
    }
    return '';
  }

  async function loadScheduleExportData(source) {
    let planCode = await resolveSchedulePlanCode();
    const options = planCode ? {
      method: 'POST',
      data: 'planCode=' + encodeURIComponent(planCode),
      headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8' }
    } : null;
    const raw = await fetchText(SCHEDULE_EXPORT_API, options);
    let data;
    try { data = JSON.parse(raw); }
    catch (_) { throw new Error('课表接口返回了非 JSON 内容，请刷新教务页面后重试'); }
    if (!planCode) planCode = schedulePlanCodeFromData(data);
    if ((!data.jcsjbs || !data.jcsjbs.length) && planCode) {
      data = JSON.parse(await fetchText(SCHEDULE_EXPORT_API, {
        method: 'POST',
        data: 'planCode=' + encodeURIComponent(planCode),
        headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8' }
      }));
    }
    const normalized = normalizeScheduleDataForPage(data, planCode, source);
    if (!normalized.courses.length) throw new Error('没有读取到可导出的课表数据');
    return normalized;
  }

  function safeScheduleFilename(value) {
    return String(value || '学生课表').replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, '').slice(0, 80) || '学生课表';
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1200);
  }

  function exportScheduleJson(data) {
    const source = buildScheduleJsonSource(data);
    const settings = getScheduleJsonFormatSettings();
    const payload = settings.enabled ? buildCustomScheduleJson(source, settings.mapping) : buildXiaoAiScheduleJson(source);
    const text = JSON.stringify(payload, null, 2) + '\n';
    downloadBlob(new Blob([text], { type: 'application/json;charset=utf-8' }), safeScheduleFilename(data.semester.label) + '.json');
    return Object.assign({ customFormat: settings.enabled }, source.stats);
  }


  function deriveCurrentSemesterMonday(planCode) {
    // 优先校历：学期起点是官方静态数据，不受顶栏文案与周次选择器影响
    const calInfo = calendarTermInfo();
    if (calInfo.start && calInfo.week >= 1) {
      const startYear = Number(String(calInfo.start).slice(0, 4)) || 0;
      const range = calInfo.termId === 'autumn' ? startYear + '-' + (startYear + 1) : (startYear - 1) + '-' + startYear;
      const termNo = calInfo.termId === 'autumn' ? '1' : '2';
      if (startYear && (!planCode || String(planCode).startsWith(range + '-' + termNo))) {
        const monday = toIsoDate(mondayOf(calInfo.start));
        if (monday) return monday;
      }
    }
    const text = (Array.from(document.querySelectorAll('.span_bbzx')).map((el) => el.textContent || '').join(' ') + ' ' + (document.querySelector('#navbar')?.textContent || '')).replace(/\s+/g, ' ');
    const match = text.match(/(\d{4})-(\d{4})\s*(春|秋).*?第\s*(\d{1,2})\s*周/);
    if (!match) return '';
    const expectedTerm = match[3] === '秋' ? '1' : '2';
    if (planCode && !String(planCode).startsWith(match[1] + '-' + match[2] + '-' + expectedTerm)) return '';
    const currentWeek = Number(match[4]);
    if (currentWeek < 1 || currentWeek > 30) return '';
    const monday = mondayOfDate(new Date());
    monday.setDate(monday.getDate() - (currentWeek - 1) * 7);
    return localDateIso(monday);
  }


  function normalizeScheduleDataForPage(data, requestedPlanCode, source) {
    const planCode = requestedPlanCode || schedulePlanCodeFromData(data);
    const firstMonday = deriveCurrentSemesterMonday(planCode) || getScheduleFirstMondayMap()[planCode] || '';
    return normalizeScheduleExportData(data, planCode, source, { firstMonday });
  }

  function requestScheduleFirstMonday(data) {
    const planCode = data.semester.planCode;
    const stored = getScheduleFirstMondayMap()[planCode];
    const derived = deriveCurrentSemesterMonday(planCode);
    if (derived) {
      rememberScheduleFirstMonday(planCode, derived);
      return Promise.resolve(derived);
    }
    if (parseLocalIsoDate(stored)) return Promise.resolve(stored);
    return new Promise((resolve, reject) => {
      document.querySelector('.urppp-dialog-mask[data-dialog="schedule-date"]')?.remove();
      const mask = document.createElement('div');
      mask.className = 'urppp-dialog-mask';
      mask.dataset.dialog = 'schedule-date';
      mask.innerHTML = `<div class="urppp-dialog" role="dialog" aria-modal="true"><h3>确认第一教学周周一</h3><p>${escapeHtml(data.semester.label)}没有可可靠推导的起始日期。该日期决定 ICS 中每节课的实际日历时间；预填值仅为估算，请对照校历核对。</p><input type="date" value="${escapeHtml(stored || defaultSemesterMonday(planCode))}"><div class="urppp-dialog-actions"><button type="button" class="urppp-set-btn ghost" data-action="cancel">取消</button><button type="button" class="urppp-set-btn" data-action="ok">确认并导出</button></div></div>`;
      document.documentElement.appendChild(mask);
      const close = (error, value) => { mask.remove(); error ? reject(error) : resolve(value); };
      mask.querySelector('[data-action="cancel"]').addEventListener('click', () => close(new Error('已取消导出')));
      mask.querySelector('[data-action="ok"]').addEventListener('click', () => {
        const value = mask.querySelector('input').value;
        if (!parseLocalIsoDate(value)) return;
        rememberScheduleFirstMonday(planCode, value);
        close(null, value);
      });
      mask.addEventListener('click', (event) => { if (event.target === mask) close(new Error('已取消导出')); });
    });
  }

  async function exportScheduleIcs(data) {
    const firstMonday = await requestScheduleFirstMonday(data);
    const ics = buildScheduleIcs(data, firstMonday);
    downloadBlob(new Blob([ics], { type: 'text/calendar;charset=utf-8' }), safeScheduleFilename(data.semester.label) + '.ics');
    return scheduleIcsOmissionStats(data);
  }

  const SCHEDULE_IMAGE_SKIN_NAMES = {
    apple: '类 Apple',
    flat: '极简扁平',
    organic: '自然有机',
    brutal: '新野兽派',
    editorial: '编辑杂志',
    neu: '新拟物',
  };

  function resolvedScheduleImageColor(property, fallback, background) {
    if (typeof document === 'undefined') return normalizeHexColor(fallback) || '#000000';
    const probe = document.createElement('span');
    probe.style.cssText = 'position:fixed;left:-9999px;visibility:hidden;color:var(' + property + ',' + fallback + ')';
    (document.body || document.documentElement).appendChild(probe);
    const value = getComputedStyle(probe).color;
    probe.remove();
    const components = String(value || '').match(/[\d.]+/g)?.map(Number) || [];
    if (components.length >= 3) {
      const color = rgbToHex(components[0], components[1], components[2]);
      const opacity = components.length > 3 ? Math.max(0, Math.min(1, components[3])) : 1;
      return opacity < 1 ? mixHex(background || fallback, color, opacity) : color;
    }
    return normalizeHexColor(value) || normalizeHexColor(fallback) || '#000000';
  }

  function currentScheduleImageTheme() {
    const themeId = getCurrent();
    const skinId = getSkin();
    const dark = themeId === 'dark';
    const fallback = dark
      ? { bg: '#000000', surface: '#1C1C1E', input: '#2C2C2E', text: '#F5F5F7', secondary: '#A1A1A6', muted: '#8E8E93', border: '#38383A', primary: '#0A84FF' }
      : { bg: '#F5F5F7', surface: '#FFFFFF', input: '#F5F5F7', text: '#1D1D1F', secondary: '#6E6E73', muted: '#86868B', border: '#D2D2D7', primary: '#0071E3' };
    const colors = {
      bg: resolvedScheduleImageColor('--bg', fallback.bg),
      surface: resolvedScheduleImageColor(skinId === 'neu' ? '--neu-base' : '--surface', fallback.surface),
      input: resolvedScheduleImageColor('--input-bg', fallback.input),
      text: resolvedScheduleImageColor('--text', fallback.text),
      secondary: resolvedScheduleImageColor('--text-secondary', fallback.secondary),
      muted: resolvedScheduleImageColor('--text-muted', fallback.muted),
      border: resolvedScheduleImageColor('--border', fallback.border, resolvedScheduleImageColor(skinId === 'neu' ? '--neu-base' : '--surface', fallback.surface)),
      primary: resolvedScheduleImageColor('--primary', fallback.primary),
    };
    const shapes = {
      apple: { frameRadius: 24, headerRadius: 13, gridRadius: 10, cardRadius: 12, frameStroke: 1, cardStroke: 1, shadow: 'soft' },
      flat: { frameRadius: 0, headerRadius: 0, gridRadius: 0, cardRadius: 0, frameStroke: 2, cardStroke: 2, shadow: 'none' },
      organic: { frameRadius: 30, headerRadius: 18, gridRadius: 14, cardRadius: 18, frameStroke: 1, cardStroke: 1, shadow: 'warm' },
      brutal: { frameRadius: 0, headerRadius: 0, gridRadius: 0, cardRadius: 0, frameStroke: 3, cardStroke: 3, shadow: 'hard' },
      editorial: { frameRadius: 0, headerRadius: 0, gridRadius: 0, cardRadius: 0, frameStroke: 1, cardStroke: 1, shadow: 'none', serif: true },
      neu: { frameRadius: 22, headerRadius: 14, gridRadius: 10, cardRadius: 14, frameStroke: 0, cardStroke: 0, shadow: 'neu' },
    };
    return {
      id: themeId,
      skin: skinId,
      dark,
      label: (SCHEDULE_IMAGE_SKIN_NAMES[skinId] || skinId) + ' · ' + ((THEMES[themeId] && THEMES[themeId].name) || themeId),
      colors,
      shape: shapes[skinId] || shapes.apple,
    };
  }

  function buildScheduleSvg(data, themeOverride, options) {
    return renderScheduleSvg(data, themeOverride || currentScheduleImageTheme(), options);
  }

  function svgToPngBlob(svgInfo) {
    return new Promise((resolve, reject) => {
      const source = new Blob([svgInfo.svg], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(source);
      const image = new Image();
      image.onload = () => {
        try {
          const maxPixels = 15 * 1000 * 1000;
          const scale = Math.min(2, Math.sqrt(maxPixels / (svgInfo.width * svgInfo.height)));
          const canvas = document.createElement('canvas');
          canvas.width = Math.floor(svgInfo.width * scale);
          canvas.height = Math.floor(svgInfo.height * scale);
          const context = canvas.getContext('2d');
          context.scale(canvas.width / svgInfo.width, canvas.height / svgInfo.height);
          context.fillStyle = svgInfo.background || '#F8FAFC';
          context.fillRect(0, 0, svgInfo.width, svgInfo.height);
          context.drawImage(image, 0, 0, svgInfo.width, svgInfo.height);
          canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('无法生成课表图片')), 'image/png');
        } catch (e) {
          reject(e);
        } finally {
          URL.revokeObjectURL(url);
        }
      };
      image.onerror = () => { URL.revokeObjectURL(url); reject(new Error('课表图片渲染失败')); };
      image.src = url;
    });
  }

  async function exportSchedulePng(data, options) {
    const week = options && Number.isInteger(options.week) && options.week > 0 ? options.week : 0;
    const blob = await svgToPngBlob(buildScheduleSvg(data, null, week ? { week } : undefined));
    downloadBlob(blob, safeScheduleFilename(data.semester.label) + (week ? ('-第' + week + '周') : '') + '.png');
  }

  const toastStack = createToastStack({ doc: document, win: window });
  function showFeatureToast(message, error) {
    ensureUiMotionStyles();
    toastStack.push(message, error ? 'error' : 'info');
  }

  const scheduleExportUi = createScheduleExportUi({
    document,
    window,
    ensureStyles: ensureScheduleExportStyles,
    loadData: loadScheduleExportData,
    exportJson: exportScheduleJson,
    exportIcs: exportScheduleIcs,
    exportPng: exportSchedulePng,
    getCurrentWeek: (source) => {
      if (source === 'clean' && typeof getViewWeekNumber === 'function') {
        const v = Number(getViewWeekNumber()) || 0;
        if (v > 0) return v;
      }
      return (typeof getCurrentWeekNumber === 'function' ? Number(getCurrentWeekNumber()) : 0)
        || (typeof readRememberedTermWeek === 'function' ? Number(readRememberedTermWeek()) : 0)
        || 0;
    },
    showToast: showFeatureToast,
    nativePageUrl: SCHEDULE_PAGE_URL,
    navigate: (url) => { location.href = url; },
    logger: console,
  });

  function runScheduleExport(type, source, pdfHandler, trigger) {
    return scheduleExportUi.run(type, source, pdfHandler, trigger);
  }

  function createScheduleExportMenu(options) {
    return scheduleExportUi.createMenu(options);
  }

  function disposeNativePdfCapture(entry) {
    if (!entry) return;
    try { entry.stage.remove(); } catch (_) {}
    try { document.getElementById('urppp-pdf-reset-style')?.remove(); } catch (_) {}
  }

  function bindNativePdfDiagnose() {
    if (window.__urpppPdfDiagnose) return;
    window.__urpppPdfDiagnose = async () => {
      const result = { time: new Date().toISOString() };
      const host = document.getElementById('mycoursetable');
      const pageSource = document.getElementById('page-content-template');
      result.host = !!host;
      result.pageSource = !!pageSource;
      result.hostCards = host ? host.querySelectorAll('div.class_div').length : -1;
      result.hostHasCourseTable = host ? !!host.querySelector('#courseTable') : false;
      result.hostHasCourseTableBody = host ? !!host.querySelector('#courseTableBody') : false;
      result.hostTableId = host && host.querySelector('table') ? host.querySelector('table').id : 'none';
      try {
        const context = cloneNativePdfStage(host);
        result.stage = 'ok';
        result.stageCards = context.target.querySelectorAll('.urppp-pdf-card').length;
        result.stageTableId = context.target.querySelector('table') ? context.target.querySelector('table').id : 'none';
        disposeNativePdfCapture(context);
      } catch (error) {
        result.stage = 'failed';
        result.stageError = error && error.message || String(error);
      }
      const page = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
      result.deps = {
        dollar: typeof page.$,
        loadFileList: typeof (page.Import && page.Import.LoadFileList),
        back: typeof page.back,
        html2canvas: typeof page.html2canvas,
        originalDivBuild: typeof page.__urpppOriginalDivBuild,
      };
      return result;
    };
  }

  function pagePdfExportHandler(button) {
    if (!button) return null;
    bindNativePdfDiagnose();
    return async () => {
      const panel = document.getElementById('urppp-settings-panel');
      const mask = document.getElementById('urppp-settings-mask');
      if (panel && panel.classList.contains('open')) panel.classList.remove('open');
      if (mask && mask.classList.contains('open')) mask.classList.remove('open');
      try {
        const page = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
        await exportNativePdfIsolated(button, {
          document,
          page,
          onAfterRestore: fixWeekScheduleLayout,
        });
      } catch (error) {
        console.warn('[URP++] isolated native PDF export failed', error);
        showFeatureToast('原生 PDF 隔离导出失败：' + (error && error.message || String(error)) + '，请重试', true);
      }
    };
  }

  function isPersonalSchedulePage(targetLocation = location) {
    return /\/(?:student\/courseSelect\/(?:thisSemesterCurriculum|courseSelectResult|calendarSemesterCurriculum)|student\/personalSenate\/giveLessonInfo\/thisSemesterSchedule)\//.test(targetLocation.pathname);
  }

  function isScoreQueryPage(targetLocation = location) {
    // 成绩查询模块内页面均挂分析面板：全部及格 / 方案成绩 / 历年成绩
    return /\/student\/integratedQuery\/scoreQuery\/[^/]+\/index$/.test(targetLocation.pathname);
  }

  function patchNativeScheduleExport() {
    if (!isPersonalSchedulePage()) return;
    const heading = document.querySelector('#h4_id1')?.closest('h4') || document.querySelector('h4.header');
    const actionHost = heading?.querySelector('.right_top_oper') || document.querySelector('#mainDIV .right_top_oper, .page-content .right_top_oper');
    const buttons = Array.from((actionHost || document).querySelectorAll('button, a'));
    const signatureOf = (button) => (
      [button.textContent, button.getAttribute('title'), button.getAttribute('onclick')]
        .filter(Boolean)
        .join(' ')
        .replace(/\s+/g, ' ')
    );
    buttons.forEach((button) => {
      if (/打印.*课表|\bdy\s*\(/i.test(signatureOf(button))) {
        button.setAttribute('data-urppp-native-print-source', '1');
      }
    });
    if (document.getElementById('urppp-native-schedule-export')) return;
    const original = buttons.find((button) => (
      /导出.*(?:课表|PDF)|exportTableToPdf|\bdc\s*\(/i.test(signatureOf(button))
    ));
    const menu = createScheduleExportMenu({ source: 'native', pdfHandler: pagePdfExportHandler(original) });
    menu.id = 'urppp-native-schedule-export';
    if (original && original.parentElement) {
      if (!original.__urpppNativeExportState) {
        original.__urpppNativeExportState = {
          display: original.style.getPropertyValue('display'),
          displayPriority: original.style.getPropertyPriority('display'),
          ariaHidden: original.getAttribute('aria-hidden'),
          tabIndex: original.getAttribute('tabindex'),
        };
      }
      original.setAttribute('data-urppp-native-export-source', '1');
      original.style.setProperty('display', 'none', 'important');
      original.setAttribute('aria-hidden', 'true');
      original.setAttribute('tabindex', '-1');
      original.parentElement.insertBefore(menu, original.nextSibling);
      return;
    }
    if (actionHost) actionHost.appendChild(menu);
    else if (heading) heading.appendChild(menu);
    else {
      const content = document.getElementById('page-content-template') || document.querySelector('.page-content');
      if (content) {
        const fallback = document.createElement('div');
        fallback.className = 'urppp-export-fallback';
        fallback.appendChild(menu);
        content.prepend(fallback);
      }
    }
  }

  let nativeScheduleObserverEntry = null;
  let nativeSchedulePatchTimer = 0;

  function disconnectNativeScheduleExportObserver() {
    clearTimeout(nativeSchedulePatchTimer);
    nativeSchedulePatchTimer = 0;
    if (nativeScheduleObserverEntry) nativeScheduleObserverEntry.observer.disconnect();
    nativeScheduleObserverEntry = null;
  }

  function bindNativeScheduleExportObserver() {
    if (!isPersonalSchedulePage()) {
      disconnectNativeScheduleExportObserver();
      return;
    }
    const root = document.getElementById('page-content-template') || document.querySelector('.page-content') || document.body;
    if (!root) return;
    if (nativeScheduleObserverEntry && nativeScheduleObserverEntry.root === root && root.isConnected) return;
    disconnectNativeScheduleExportObserver();
    const observer = new MutationObserver(() => {
      clearTimeout(nativeSchedulePatchTimer);
      nativeSchedulePatchTimer = setTimeout(() => patchNativeScheduleExport(), 80);
    });
    observer.observe(root, { childList: true, subtree: true });
    nativeScheduleObserverEntry = { root, observer };
  }

  function restoreOptionalAttribute(element, name, value) {
    if (value === null) element.removeAttribute(name);
    else element.setAttribute(name, value);
  }

  function removeNativeScheduleExport(scope = document) {
    const root = scope && scope.querySelectorAll ? scope : document;
    const menu = root.matches?.('#urppp-native-schedule-export')
      ? root
      : root.querySelector('#urppp-native-schedule-export');
    if (menu) {
      const fallback = menu.closest('.urppp-export-fallback');
      menu.remove();
      if (fallback && !fallback.children.length) fallback.remove();
    }
    root.querySelectorAll('[data-urppp-native-export-source]').forEach((original) => {
      const state = original.__urpppNativeExportState;
      if (state) {
        if (state.display) original.style.setProperty('display', state.display, state.displayPriority);
        else original.style.removeProperty('display');
        restoreOptionalAttribute(original, 'aria-hidden', state.ariaHidden);
        restoreOptionalAttribute(original, 'tabindex', state.tabIndex);
      }
      original.removeAttribute('data-urppp-native-export-source');
      try { delete original.__urpppNativeExportState; } catch (_) {}
    });
    root.querySelectorAll('[data-urppp-native-print-source]').forEach((button) => {
      button.removeAttribute('data-urppp-native-print-source');
    });
  }

  async function loadPlanCreditsForTarget(force) {
    let planCode = '';
    let majorPlan = '';
    try {
      const pack = await loadScheduleCached(false);
      planCode = (pack && pack.planCode) || '';
    } catch (_) { /* fall through to plan index */ }
    if (!planCode) {
      try {
        const profile = await loadProfileCached(false);
        majorPlan = (profile && profile.majorPlan) || '';
      } catch (_) { /* ignore */ }
    }
    return loadPlanCreditProgress({ fetchText, parseHtml, planCode, majorPlan, force });
  }

  const scoreAnalysisApi = createScoreAnalysisController({
    deps: {
      styles: scoreAnalysisStyles,
      loadScores: (...args) => loadScores(...args),
      loadProfile: (...args) => loadProfile(...args),
      loadPlanCredits: (force) => loadPlanCreditsForTarget(force),
      scoreToNumber,
      scoreToGpa,
      getInsertHost: () => document.querySelector('.page-content')
        || document.getElementById('page-content-template')
        || null,
      shouldAutoExpand: () => {
        // 清爽模式「详细分析」跳转携带 ?urppp=sa，展开后清除标记避免刷新重复展开
        const match = /[?&]urppp=sa(?:&|$)/.test(window.location.search);
        if (match) {
          try { history.replaceState(null, '', window.location.pathname + window.location.hash); } catch (_) { /* ignore */ }
        }
        return match;
      },
    },
  });

  const routeFeatureRuntime = createFeatureRuntime([
    defineFeature({
      id: 'schedule-export',
      matches: (context) => isPersonalSchedulePage(context.location),
      mount: () => {
        patchNativeScheduleExport();
        bindNativeScheduleExportObserver();
      },
      unmount: (context) => {
        disconnectNativeScheduleExportObserver();
        removeNativeScheduleExport(context?.lifecycleKey);
      },
    }),
    defineFeature({
      id: 'score-analysis',
      matches: (context) => isScoreQueryPage(context.location),
      mount: () => {
        try { scoreAnalysisApi.mount(); } catch (error) { console.warn('[URP++] score analysis mount', error); }
      },
      unmount: () => {
        try { scoreAnalysisApi.unmount(); } catch (_) { /* ignore */ }
      },
    }),
  ]);

  function refreshRouteFeatures() {
    const lifecycleKey = document.getElementById('page-content-template') || document.querySelector('.page-content') || document.body;
    return routeFeatureRuntime.refresh({
      document,
      location,
      window,
      lifecycleKey,
    });
  }

  function bindScheduleExportHosts(scope) {
    scheduleExportUi.bindHosts(scope);
  }

  // ---- profile ----
  const {
    loadProfile,
    DAY_NAMES,
    calendarTermInfo,
    rememberTermWeek,
    readRememberedTermWeek,
    getCurrentWeekNumber,
    calVacation,
    syncFestiveDecor,
    setCalendarPhase,
    getCalendarPhase,
    getViewWeekNumber,
    ensureTermWeekResolved,
    inferMaxWeek,
    weekBitActive,
    courseColor,
    loadScheduleCached,
    loadScoresCached,
    loadProfileCached,
    loadRoomCatCached,
    loadApplicationsCached,
    loadSchedule,
    enrichScoresWithEvaluation,
    reconcileProfileAndScores,
    loadScores,
    loadClassroomCatalog,
    occupancyTypeLabel,
    enrichOccupancyWithCurriculum,
    occupancyKindClass,
    loadBuildingOccupancy,
  } = createCleanModeLoaders({
    URPPP_VERSION,
    gmGetJson,
    gmSetJson,
    isUnevaluatedScore,
    isValidOfficialGpa,
    firstContentChar,
    weekBitmapActive,
    scoreToGpa,
    scoreToNumber,
    round2,
    isRequiredAttr,
    summarizeCourses,
    absUrl,
    fetchText,
    parseHtml,
    normalizeScheduleDataForPage,
    getCleanState: () => state,
    scheduleCleanRender: () => scheduleRender(),
  });
  // ---- icons ----
  const ICO = {
    clean: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 7h16M4 12h11M4 17h14"/></svg>',
    exit: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M9 6H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h3"/><path d="M14 12H8"/><path d="m14 8 4 4-4 4"/></svg>',
    refresh: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M20 12a8 8 0 1 1-2.2-5.5"/><path d="M20 4v5h-5"/></svg>',
    schedule: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M3.5 10h17M8 3.5v4M16 3.5v4"/></svg>',
    score: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="3.5" width="17" height="17" rx="4.2"/><path d="M8.5 16v-3.5M12 16V8.5M15.5 16v-5.5"/></svg>',
    room: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 20.5h17"/><path d="M5.5 20.5V6.2A1.7 1.7 0 0 1 7.2 4.5h6.6a1.7 1.7 0 0 1 1.7 1.7v14.3"/><path d="M15.5 10.5h2.3a1.2 1.2 0 0 1 1.2 1.2v8.8"/><path d="M9 8.5h3M9 12h3M10.5 20.5v-4.2"/></svg>',
    home: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 10.6 11.1 4.2a1.4 1.4 0 0 1 1.8 0l7.6 6.4"/><path d="M5.5 9.2V19a1.8 1.8 0 0 0 1.8 1.8h9.4a1.8 1.8 0 0 0 1.8-1.8V9.2"/><path d="M9.8 20.8v-5.2a2.2 2.2 0 0 1 4.4 0v5.2"/></svg>',
    more: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="6.5" height="6.5" rx="2"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="2"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="2"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="2"/></svg>',
    close: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>'
  };
  function ico(n) { return ICO[n] || ICO.more; }

  const state = createCleanModeState();

  function ensureCleanModeStyles() {
    ensureStyleOnce('urppp-clean-style', cleanModeStyles);
  }

  function ensureStyle() {
    ensureCleanModeStyles();
    ensureUiMotionStyles();
  }

  function scheduleCleanModeStylePreload() {
    const preload = () => {
      try { ensureCleanModeStyles(); } catch (_) { /* clean mode can still inject on demand */ }
    };
    try {
      if (typeof window.requestIdleCallback === 'function') {
        window.requestIdleCallback(preload, { timeout: 3000 });
      } else {
        setTimeout(preload, 1800);
      }
    } catch (_) { setTimeout(preload, 1800); }
  }

  function scheduleStoreCardStylePreload() {
    const preload = () => {
      try { fetchCatalogList().then((items) => ensureStoreCardStyles(items)); } catch (_) { /* settings can retry */ }
    };
    try {
      if (typeof window.requestIdleCallback === 'function') {
        window.requestIdleCallback(preload, { timeout: 2000 });
      } else {
        setTimeout(preload, 1200);
      }
    } catch (_) { setTimeout(preload, 1200); }
  }

  const cleanAnalysisData = createScoreAnalysisData({
    deps: { scoreToNumber, scoreToGpa },
  });

  const { metricHtml, occupancyHtml, refreshScheduleSection, render, renderScheduleBoard, roomFinderResultHtml, roomPickerHtml, scheduleRender } = createCleanModeRenderer({
    state,
    deps: {
      DIRECT_EDIT_LABELS,
      DAY_NAMES,
      analyzeScores: (payload) => cleanAnalysisData.analyzeScores(payload),
      applyPersonalDisplay,
      bandsChartSvg: renderScoreBandsChart,
      bindUI: (scope) => bindUI(scope),
      classifyPrivacyLabel,
      courseColor,
      ensureRoot: () => ensureRoot(),
      escapeHtml,
      firstContentChar,
      getCurrentWeekNumber,
      getViewWeekNumber,
      ico,
      serviceIcon: (text) => menuIconSvg({ text, size: 26, strokeWidth: 1.7 }),
      isCleanAnalysisDirect,
      isScoreAlertEnabled,
      occupancyKindClass,
      occupancyTypeLabel,
      personalizedProfile,
      scoreChartLayout: () => {
        try {
          return window.matchMedia && window.matchMedia('(max-width: 900px)').matches ? { variant: 'mobile' } : null;
        } catch (_) { return null; }
      },
      scoreToNumber,
      summarizeCourses,
      trendChartSvg: renderScoreTrendChart,
      weekBitActive,
      calVacation,
      setCalendarPhase,
    },
  });

  const { ensureRoomCatalogLoaded, loadAll } = createCleanModeDataLoader({
    state,
    deps: {
      ensureTermWeekResolved,
      enrichScoresWithEvaluation,
      getCurrentWeekNumber,
      loadClassroomCatalog: loadRoomCatCached,
      loadApplications: loadApplicationsCached,
      loadProfile: loadProfileCached,
      loadSchedule: loadScheduleCached,
      loadScores: loadScoresCached,
      isScoreAlertEnabled,
      detectNewScores: (courses) => detectNewScores(courses, { gmGet, gmSet }),
      readRememberedTermWeek,
      reconcileProfileAndScores,
      render,
      scheduleRender,
    },
  });

  const {
    bindUI,
    closeModal,
    getRoomHost,
    openModal,
    openRoomModal,
    openScoreModal,
    showBuilding,
  } = createCleanModeUI({
    state,
    deps: {
      DAY_NAMES,
      applyPersonalDisplay,
      bindScheduleExportHosts,
      downloadBlob,
      svgToPngBlob,
      showFeatureToast,
      closeCleanMode: () => closeCleanMode(),
      commitScoreSnapshot: (courses) => commitScoreSnapshot(courses, { gmSet }),
      isScoreAlertEnabled,
      ensureRoomCatalogLoaded,
      enrichOccupancyWithCurriculum,
      ensureRoot: () => ensureRoot(),
      escapeHtml,
      fetchText,
      getCurrentWeekNumber,
      getViewWeekNumber,
      inferMaxWeek,
      isUnevaluatedScore,
      isValidOfficialGpa,
      loadBuildingOccupancy,
      metricHtml,
      occupancyHtml,
      refreshScheduleSection,
      render,
      renderScheduleBoard,
      rootEl: () => rootEl(),
      roomFinderResultHtml,
      roomPickerHtml,
      scoreToGpa,
      scoreToNumber,
      summarizeCourses,
      summarizeCoursesPreferOfficial: summarizeCourses,
      weekBitActive,
    },
  });

  const {
    cleanModeApi,
    closeCleanMode,
    ensureRoot,
    injectCleanEntry,
    openCleanMode,
    rootEl,
  } = createCleanModeController({
    state,
    deps: {
      CLEAN_FLAG,
      applySkinAttr,
      closeModal,
      ensureRoomCatalogLoaded,
      ensureStyle,
      getCurrentWeekNumber,
      getSkin,
      handleThemeDotClick,
      ico,
      injectCleanSidebarSections: (sidebar) => { try { window.__urpppInjectCleanSidebarSections?.(sidebar); } catch (_) { /* ignore */ } },
      refreshMobileNavbar: () => { try { window.__urpppRefreshMobileNavbar?.(); } catch (_) { /* ignore */ } },
      setDrawerOpen: (sidebar, toggler, open) => { try { window.__urpppSetDrawerOpen?.(sidebar, toggler, open); } catch (_) { /* ignore */ } },
      stopDrawerAnimation: (sidebar) => { try { window.__urpppStopDrawerAnimation?.(sidebar); } catch (_) { /* ignore */ } },
      isHomePage,
      loadAll,
      openSettingsPanel,
      readRememberedTermWeek,
      refreshCleanPersonalDisplay,
      render,
      scoreToGpa,
      summarizeCourses,
      syncCleanBackgroundVideo: (phase) => { try { syncBackgroundVideoForCleanMode(document, phase); } catch (_) { /* ignore */ } },
      syncCleanLayoutSize: (opts) => { try { cleanSizeController.syncLayout(opts); } catch (_) { /* ignore */ } },
      ensureCleanSizeResizeBound: () => { try { cleanSizeController.ensureResizeBound(); } catch (_) { /* ignore */ } },
      syncNavbarThemeUI,
      syncSidebarUnderNavbar: () => { try { syncSidebarUnderNavbar(); } catch (_) { /* ignore */ } },
      syncSettingsPanelUI,
      syncThemeDotGroup,
    },
  });

  window.__urpppCleanMode = cleanModeApi;

  const onboarding = createOnboardingController({
    doc: document,
    win: window,
    gmGet,
    gmSet,
    onOpenSettings: (tab, selector) => {
      try {
        const activePanel = document.getElementById('urppp-settings-panel');
        const alreadyOpen = !!(activePanel && activePanel.classList && activePanel.classList.contains('open'));
        if (!alreadyOpen) openSettingsPanel();
        window.setTimeout(() => {
          try {
            const panel = document.getElementById('urppp-settings-panel');
            const target = panel && panel.querySelector(`.urppp-set-tab[data-tab="${tab || 'theme'}"]`);
            if (target && !target.classList.contains('ac')) target.click();
            if (selector) {
              window.setTimeout(() => {
                try {
                  const el = panel && panel.querySelector(selector);
                  if (el && typeof el.scrollIntoView === 'function') el.scrollIntoView({ block: 'start' });
                } catch (_) {}
              }, 140);
            }
          } catch (_) {}
        }, 40);
      } catch (_) {}
    },
    onCloseSettings: () => {
      try { closeSettingsPanel(); } catch (_) {}
    },
  });

  let onboardingTimer = 0;
  function scheduleOnboardingFirstRun() {
    if (onboarding.hasSeen()) return;
    if (isEmbeddedRecommendPage() || hasLoginForm() || !isHomePage()) return;
    clearTimeout(onboardingTimer);
    onboardingTimer = window.setTimeout(() => {
      try {
        if (onboarding.hasSeen() || onboarding.isOpen()) return;
        if (isEmbeddedRecommendPage() || hasLoginForm() || !isHomePage()) return;
        onboarding.open();
      } catch (_) {}
    }, 1600);
  }

  // 新手引导控制台入口：随时重新打开；reset() 仅清除已读标记，不主动弹窗。
  const guideEntry = function (step) {
    onboarding.open(step);
    return onboarding.isOpen();
  };
  guideEntry.open = (step) => { onboarding.open(step); return onboarding.isOpen(); };
  guideEntry.close = () => { onboarding.close(); };
  guideEntry.reset = () => onboarding.reset();
  guideEntry.hasSeen = () => onboarding.hasSeen();
  window.__urpppGuide = guideEntry;
  try {
    if (typeof unsafeWindow !== 'undefined' && unsafeWindow) unsafeWindow.__urpppGuide = guideEntry;
  } catch (_) {}

  // 成绩变动提醒控制台调试入口（同时挂到 window 与 unsafeWindow，F12 默认上下文可直接调用）
  const scoreDebugApi = (() => {
    const getPassCourses = () => (state.scores && state.scores.passing && state.scores.passing[0] && state.scores.passing[0].courses) || [];
    const repaint = () => {
      if (state.open) render();
    };
    return {
      mockNew(count = 2) {
        const list = getPassCourses();
        const n = Math.max(1, parseInt(count, 10) || 2);
        if (list.length) {
          const keepCount = Math.max(0, list.length - Math.min(n, list.length));
          const trimmed = list.slice(0, keepCount);
          if (trimmed.length) {
            commitScoreSnapshot(trimmed, { gmSet });
          } else {
            gmSet(SCORE_SNAPSHOT_KEY, JSON.stringify({ version: 1, updatedAt: new Date().toISOString(), items: { __debug_seed__: { name: '__seed__', score: '0', credit: 0, attr: '' } } }));
          }
          state.newScores = Object.assign(detectNewScores(list, { gmGet, gmSet }), { forced: true });
        } else {
          const fake = [
            { key: '__mock_1', name: '自动控制原理', score: '93', credit: 3.5, attr: '必修', kind: 'added' },
            { key: '__mock_2', name: '信号与系统', score: '89', credit: 3, attr: '必修', kind: 'added' },
          ].slice(0, n);
          state.newScores = { isBaseline: false, forced: true, added: fake, changed: [], all: fake, keys: new Set(fake.map((i) => i.key)) };
        }
        repaint();
        return { count: state.newScores ? state.newScores.all.length : 0, items: state.newScores ? state.newScores.all : [], cleanOpen: !!state.open, settingEnabled: isScoreAlertEnabled() };
      },
      mockChange(delta = 5) {
        const list = getPassCourses();
        const target = list.find((c) => c && !c.unevaluated && scoreToNumber(c.score) != null);
        if (!target) {
          const fake = [{ key: '__mock_chg', name: '高等数学', prevScore: '85', score: '90', credit: 5, attr: '必修', kind: 'changed' }];
          state.newScores = { isBaseline: false, forced: true, added: [], changed: fake, all: fake, keys: new Set(['__mock_chg']) };
          repaint();
          return { count: 1, items: fake, cleanOpen: !!state.open, settingEnabled: isScoreAlertEnabled() };
        }
        const snap = commitScoreSnapshot(list, { gmSet });
        const key = scoreItemKey(target);
        if (snap && snap.items && snap.items[key]) {
          const curNum = scoreToNumber(target.score);
          snap.items[key].score = String(Math.max(0, Math.round((curNum - (Number(delta) || 5)) * 10) / 10));
          gmSet(SCORE_SNAPSHOT_KEY, JSON.stringify(snap));
        }
        state.newScores = Object.assign(detectNewScores(list, { gmGet, gmSet }), { forced: true });
        repaint();
        return { count: state.newScores ? state.newScores.all.length : 0, items: state.newScores ? state.newScores.all : [], cleanOpen: !!state.open, settingEnabled: isScoreAlertEnabled() };
      },
      reset() {
        const list = getPassCourses();
        if (list.length) commitScoreSnapshot(list, { gmSet });
        state.newScores = null;
        repaint();
        return { ok: true, baselineCount: list.length };
      },
      status() {
        let snapCount = 0;
        try {
          const raw = gmGet(SCORE_SNAPSHOT_KEY, '');
          const parsed = raw ? (typeof raw === 'string' ? JSON.parse(raw) : raw) : null;
          snapCount = parsed && parsed.items ? Object.keys(parsed.items).length : 0;
        } catch (_) {}
        return {
          cleanOpen: !!state.open,
          loadedScores: getPassCourses().length,
          snapshotCount: snapCount,
          pendingDiff: state.newScores ? state.newScores.all : [],
        };
      },
    };
  })();
  window.__urpppScoreDebug = scoreDebugApi;
  try {
    if (typeof unsafeWindow !== 'undefined' && unsafeWindow) unsafeWindow.__urpppScoreDebug = scoreDebugApi;
  } catch (_) {}

  // 校历时间线：异步加载远程 JSON（多源回退 + GM 缓存 + 内置兜底），完成后刷新清爽模式渲染。
  // 弹窗内层没有清爽模式，拉这一份数据只是白花三次请求。
  if (!isEmbeddedRecommendPage()) {
    try {
      ensureCalendarData(() => {
        // 校历数据到位后校准教学周：冷缓存首次进页可能先落到站点文本或旧缓存
        try {
          const calInfo = calendarTermInfo();
          if (calInfo.week >= 1 && state._termWeekSource !== 'site-api' && state._termWeek !== calInfo.week) {
            rememberTermWeek(calInfo.week, 'calendar');
            if (!state.weekLocked) state.viewWeek = calInfo.week;
          }
        } catch (_) {}
        try { if (window.__urpppCleanMode && window.__urpppCleanMode.refreshRender) window.__urpppCleanMode.refreshRender(); } catch (_) {}
        try { if (window.__urpppCleanMode && window.__urpppCleanMode.refresh) window.__urpppCleanMode.refresh(); } catch (_) {}
      });
    } catch (_) {}
  }

  // ============================================================
  // 初始化
  // ============================================================

  // 弹窗内层的轻量启动。主题变量与专属样式在 DOMContentLoaded 之前已由入口尾部落好（防闪），
  // 这里只补幂等项，然后立刻报到，让宿主的 layer-guard 尽早放行 iframe。
  function initEmbeddedRecommend() {
    try { applyTheme(getCurrent()); } catch (_) {}
    try { applyCustomBackground(); } catch (_) {}
    try { applySkinAttr(); } catch (_) {}
    try { ensureMenuRecommendStyles(); } catch (_) {}
    try { document.body.classList.add('urppp-ready'); hideBootLoader(); } catch (_) {}
  }

  function init() {
    if (!document.body) { setTimeout(init, 10); return; }
    // 弹窗内层只走轻量路径：整套美化、特性路由与联网预加载在这里都是纯开销
    if (isEmbeddedRecommendPage()) { initEmbeddedRecommend(); return; }
    const isLoginPage = hasLoginForm();
    const cleanBootRequired = !isLoginPage && isCleanDefault() && isHomePage() && !!window.__urpppCleanMode;
    if (cleanBootRequired) {
      // 在首屏美化开始前建立默认清爽启动状态，防止普通页面路径抢先解除遮罩。
      window.__urpppCleanBootPending = true;
      window.__urpppCleanBootDone = false;
      window.__urpppCleanBootRevealQueued = false;
      window.__urpppCleanRenderReady = false;
      window.__urpppCleanAnimationReady = false;
      window.__urpppCleanDataReady = false;
      window.__urpppPageLayoutReady = false;
      window.__urpppMobileNavReady = false;
      armCleanBootDeadline();
    }
    injectAllStoreThemeStyles();
    applyTheme(getCurrent());
    try { applyInitialBackground(isLoginPage); } catch (error) { console.warn('[URP++] background init', error); }

    // 商店主题卡片样式不阻塞首屏；设置面板打开时仍会先注入缓存，随后按需补齐。
    scheduleStoreCardStylePreload();

    // 阻止 Chosen 搜索框聚焦时自动滚动页面/容器，避免下拉展开后内容被抬高
    document.addEventListener('focusin', (e) => {
      const t = e.target;
      if (!t || !t.matches || !t.matches('.chosen-search input')) return;
      const scrollers = [];
      let p = t.parentElement;
      while (p) {
        const st = p.scrollTop;
        const sl = p.scrollLeft;
        if (st || sl || p.scrollHeight > p.clientHeight || p.scrollWidth > p.clientWidth) {
          scrollers.push({ el: p, top: st, left: sl });
        }
        p = p.parentElement;
      }
      requestAnimationFrame(() => {
        scrollers.forEach(s => { s.el.scrollTop = s.top; s.el.scrollLeft = s.left; });
      });
    }, true);

    if (isLoginPage) {
      rebuild();
      try { applyBrandFavicon(); } catch (_) {}
      try { scheduleGlobalPreload(); } catch (_) {}
    } else {
      if (!cleanBootRequired) scheduleCleanModeStylePreload();
      try { applyBrandFavicon(); } catch (_) {}
      try { scheduleGlobalPreload(); } catch (_) {}
      beautifyInternal();
      try { ensureFeatureStyles(); } catch (_) {}
      try { refreshRouteFeatures(); } catch (e) { console.warn('[URP++] route feature refresh', e); }
      try { scheduleDeferredStyles(); } catch (_) {}
      try { applyPersonalDisplay(document); } catch (_) {}
      try { syncFestiveDecor(); } catch (_) {}
      ;[350, 900, 1800].forEach((ms) => setTimeout(() => {
        try { refreshRouteFeatures(); } catch (_) {}
      }, ms));
      try { if (window.__urpppCleanMode) window.__urpppCleanMode.inject(); } catch (_) {}
      // 默认进入清爽模式：状态已在初始化最前面建立，遮罩由完整就绪事件解除。
      try {
        if (cleanBootRequired && window.__urpppCleanMode) window.__urpppCleanMode.open(false);
      } catch (_) {}
      try { scheduleOnboardingFirstRun(); } catch (_) {}
    }
  }

  // 监听 PJAX/AJAX 路由变化，重新执行美化

  if (!window.__urpppSidebarSyncBound) {
    window.__urpppSidebarSyncBound = true;
    window.addEventListener('resize', () => {
      clearTimeout(window.__urpppSidebarSyncTimer);
      window.__urpppSidebarSyncTimer = setTimeout(syncSidebarUnderNavbar, 50);
    });
    window.addEventListener('load', () => {
      syncSidebarUnderNavbar();
      syncMobileContentOffset();
    });
    document.addEventListener('click', (e) => {
      const t = e.target && e.target.closest
        ? e.target.closest('#menu-toggler, .menu-toggler, .navbar-toggle, .urppp-sidebar-toggle, .sidebar-collapse, #sidebar-collapse')
        : null;
      if (!t) return;
      // 等 ACE / 我们自己的 class 切换完成后再同步
      setTimeout(syncMobileContentOffset, 0);
      setTimeout(syncMobileContentOffset, 50);
      setTimeout(syncMobileContentOffset, 200);
    }, true);
    // 侧栏 class（menu-min / display）变化时同步内容边距
    const side = document.getElementById('sidebar');
    if (side && !side.__urpppMarginObs) {
      side.__urpppMarginObs = new MutationObserver(() => {
        clearTimeout(window.__urpppMarginObsTimer);
        window.__urpppMarginObsTimer = setTimeout(syncMobileContentOffset, 30);
      });
      // 只观察 class（menu-min / display）；animateDrawer 每帧写 transform style 不应触发 37 次冗余重算
      side.__urpppMarginObs.observe(side, { attributes: true, attributeFilter: ['class'] });
    }
  }
  function watchRouteChanges() {
    if (window.__urpppRouteWatchBound) return;
    window.__urpppRouteWatchBound = true;
    let routeRefreshTimer = 0;
    const run = () => {
      // 仅移动端视口且非清爽模式时关闭抽屉；桌面端 hashchange（如点击 href=# 链接）不应触发 animateDrawer
      try {
        const narrow = !!(window.matchMedia && window.matchMedia('(max-width: 640px)').matches);
        const cleanOpen = !!(document.getElementById('urppp-clean-root') && document.getElementById('urppp-clean-root').classList.contains('open'));
        if (narrow && !cleanOpen && window.__urpppCloseMobileDrawer) window.__urpppCloseMobileDrawer();
      } catch (_) { /* ignore */ }
      clearTimeout(routeRefreshTimer);
      routeRefreshTimer = setTimeout(() => {
        state._termWeekResolved = false;
        state._siteWeekScanned = false;
        state._siteWeekCached = 0;
        const sidebar = document.getElementById('sidebar');
        if (!sidebar) return;
        syncSidebarUnderNavbar();
        rebuildSidebarCompletely();
        rebuildNavbar();
        beautifyApplicationTiles();
        observeNavbarGeometry();
        syncSidebarUnderNavbar();
        try { if (window.__urpppRefreshMobileNavbar) window.__urpppRefreshMobileNavbar(); } catch (_) { /* ignore */ }
        // 路由替换可能保留旧抽屉的动画帧；重新绑定后显式收拢当前 sidebar，避免旧帧在后续覆盖菜单状态。
        try {
          if (window.matchMedia && window.matchMedia('(max-width: 640px)').matches && window.__urpppCloseMobileDrawer) {
            window.__urpppCloseMobileDrawer();
          }
        } catch (_) { /* ignore */ }
        bindDesktopNavbarSearch();
        [250, 700].forEach((delay) => setTimeout(() => {
          try { if (window.__urpppRefreshMobileNavbar) window.__urpppRefreshMobileNavbar(); } catch (_) { /* ignore */ }
        }, delay));
        patchSchoolCalendarLink();
        wrapTables();
        bindTableWrapObserver();
        scheduleWeekScheduleFix();
        bindCourseTableOpacityObserver();
        scheduleBeautifyNoticeTables();
        scheduleScrubTableInlineBg();
        document.querySelectorAll('.page-content, #page-content-template').forEach((el) => {
          const urpppMobileLayout = !!(window.matchMedia && window.matchMedia('(max-width: 991px)').matches);
          el.style.setProperty('padding', urpppMobileLayout ? '20px 8px 24px' : '16px 64px 40px', 'important');
          el.style.setProperty('box-sizing', 'border-box', 'important');
        });
        alignRollInfoLayout();
        patchAceTabNavbars();
        restyleInfoboxPercentages();
        setTimeout(restyleInfoboxPercentages, 300);
        setTimeout(restyleInfoboxPercentages, 1000);
        scheduleEnsureQueryChosen();
        ensureQueryChosen();
        beautifyQueryForms();
        patchChosenDropdownAlign();
        setTimeout(beautifyQueryForms, 300);
        scheduleCurriculumDrawerBeautify();
        startDrawerOffsetSync();
        try { startCourseSelectEnhance({ ensureStyles: ensureCourseSelectStyles }); } catch (_) { /* ignore */ }
        beautifyPlanTree();
        initPlanEnhance();
        setTimeout(() => beautifyPlanTree(), 500);
        beautifyBreadcrumbs();
        scheduleBeautifyPagebar();
        try { ensureRouteStyles(); } catch (_) {}
        try { refreshRouteFeatures(); } catch (_) {}
        try { applyPersonalDisplay(document); } catch (_) {}
        setTimeout(() => {
          try { refreshRouteFeatures(); } catch (_) {}
          try { applyPersonalDisplay(document); } catch (_) {}
        }, 500);
      }, 100);
    };
    window.addEventListener('popstate', run);
    window.addEventListener('hashchange', run);
    const origPush = history.pushState;
    const origReplace = history.replaceState;
    history.pushState = function (...args) {
      const result = origPush.apply(this, args);
      run();
      return result;
    };
    history.replaceState = function (...args) {
      const result = origReplace.apply(this, args);
      run();
      return result;
    };
  }

  // 全局 API
  const global = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
  // 控制台调试接口：切换课表时间相位（寒暑假/春节/学期中）
  global.__urpppDebug = global.__urpppDebug || {};
  global.__urpppDebug.setCalendarPhase = (p) => setCalendarPhase(p);
  global.__urpppDebug.getCalendarPhase = () => getCalendarPhase();
  global.__urpppDebug.calVacation = (d) => calVacation(d);
  global.urppp = {
    version: URPPP_VERSION,
    guide: {
      open: (step) => { onboarding.open(step); },
      close: () => { onboarding.close(); },
      reset: () => onboarding.reset(),
      hasSeen: () => onboarding.hasSeen(),
    },
    showLogo(show) {
      const el = document.querySelector('#urppp-brand .ub-logo');
      if (el) el.classList.toggle('show', show);
    },
    theme: {
      apply: (n) => { applyTheme(n); },
      setAccent: applyAccent,
      getAccent,
      getCurrent,
      list: () => Object.entries(THEMES).map(([k, v]) => ({ name: k, displayName: v.name, current: k === getCurrent() })),
    },
    update: {
      check: checkForUpdates,
      auto: maybeAutoCheckUpdate,
      showToast: showUpdateToast
    },
    privacy: {
      get: getPrivacySettings,
      set(value) { setPrivacySettings(value); applyPersonalDisplay(document); return getPrivacySettings(); },
      apply: () => applyPersonalDisplay(document),
      identity: { get: getCustomIdentity, set(value) { setCustomIdentity(value); applyPersonalDisplay(document); refreshCleanPersonalDisplay(); return getCustomIdentity(); } }
    },
    scheduleExport: {
      load: () => loadScheduleExportData('api'),
      run: (format) => runScheduleExport(format, 'api', null, null),
      patch: patchNativeScheduleExport,
      image: {
        theme: currentScheduleImageTheme,
        build: (data, theme) => buildScheduleSvg(data, theme),
      },
      jsonFormat: {
        get: getScheduleJsonFormatSettings,
        set: setScheduleJsonFormatSettings,
        validate: validateScheduleJsonMapping,
        build(data, mapping) {
          const source = buildScheduleJsonSource(data);
          if (mapping) return buildCustomScheduleJson(source, validateScheduleJsonMapping(mapping));
          const settings = getScheduleJsonFormatSettings();
          return settings.enabled ? buildCustomScheduleJson(source, settings.mapping) : buildXiaoAiScheduleJson(source);
        },
        buildDefault(data) {
          return buildXiaoAiScheduleJson(buildScheduleJsonSource(data));
        }
      }
    }
  };

  // 自动检测更新：进入页面后延迟触发，避免抢首屏
  function scheduleAutoUpdateCheck() {
    if (isEmbeddedRecommendPage()) return; // 弹窗内层不做联网检查
    setTimeout(() => { try { maybeAutoCheckUpdate(); } catch (_) {} }, 1800);
  }

  // 全局预加载：预拉取"用户暂未看到但会用到"的联网内容。
  // 原则：不抢关键加载——清爽模式数据（课表/成绩/教室列表）由清爽模式自身 open 时加载，此处不预拉；
  // 预加载只做"进页面即可见的视觉内容"与"商店等次要内容"，且全部错峰延后，避免与首屏/清爽模式抢带宽。
  function scheduleGlobalPreload() {
    try {
      if (!isGlobalPreload()) return;
      // P0（0ms）：当前主题样式 + catalog（进页面即可见的视觉内容）。
      // 用缓存优先：内存/GM 有缓存就直接用，避免进页面为预加载发起额外网络请求抢带宽；仅缓存缺失才拉取。
      try {
        fetchCatalogList().then((items) => { try { ensureStoreCardStyles(items); } catch (_) {} });
      } catch (_) {}
      // P1（3s）：主题/插件商店列表（等首屏与清爽模式加载完成后，错峰预拉）
      setTimeout(() => {
        try {
          const inline = document.querySelector('.urppp-store-inline');
          if (inline) { try { fetchCatalogThemes(inline); } catch (_) {} }
          const pluginPane = document.querySelector('[data-pane="download"]');
          if (pluginPane) { try { fetchCatalogPlugins(pluginPane); } catch (_) {} }
        } catch (_) {}
      }, 3000);
      // P2（4s/5s）：更新检查 + 下载计数（非关键路径，最后）
      setTimeout(() => { try { maybeAutoCheckUpdate(); } catch (_) {} }, 4000);
      } catch (_) {}
  }



  // 尽早注入已下载主题CSS并应用皮肤（刷新时 body 构建前即设 data-urppp-skin，避免先白后暖黄/主题色迟载）
  try { injectAllStoreThemeStyles(); } catch (_) {}
  // document-start 阶段提前预热自定义背景变量与图像/预设解码，避免撤遮罩时背景尚未就绪
  try { prewarmBackground(document, readCustomBackground()); } catch (_) {}

  // 首帧防闪：智能应用推荐页常作为 iframe 弹窗内容加载，趁最早时机把变量与专属样式落好。
  // 内层脚本注入之前的空窗由宿主侧的 layer-guard 填上（它会把主题底色写进本页）；
  // 本页就绪后由 hideBootLoader 向宿主报到，宿主才放行 iframe。
  // applyTheme 与 ensureMenuRecommendStyles 均为幂等，init() 中会再跑一次，不会重复建节点。
  try {
    if (document.documentElement && isMenuRecommendPage()) {
      applyTheme(getCurrent());
      ensureMenuRecommendStyles();
    }
  } catch (_) {}

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      init();
      watchRouteChanges();
      scheduleAutoUpdateCheck();
    });
  } else {
    init();
    watchRouteChanges();
    scheduleAutoUpdateCheck();
  }
})();
