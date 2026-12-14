/** 考表和考风考纪测试共用教务原页。出题、提交、判分及通过后的跳转均由原页处理。 */
const EXAM_PLAN_PATH = '/student/examinationManagement/examPlan/index';

const modalCss = /* @urppp-css */ `
/* 考表内页独立滚动，刷新和原页入口固定在底部。 */
#urppp-clean-root .uc-modal[data-mode="exam"]{height:min(80dvh,760px)}
#urppp-clean-root .uc-modal[data-mode="exam"] .uc-modal-bd{position:relative;padding:0;overflow:hidden}
#urppp-clean-root .uc-modal[data-mode="exam"] [role="status"]{position:absolute;inset:0;align-content:center;padding:20px;text-align:center}
#urppp-clean-root .uc-modal[data-mode="exam"] [role="status"][hidden]{display:none}
#urppp-clean-root .uc-exam-frame{width:100%;height:100%;border:0;vertical-align:top}
#urppp-clean-root .uc-modal[data-mode="exam"] .uc-btn{min-height:44px;min-width:44px;text-decoration:none}
@media (min-width:901px) and (prefers-reduced-motion:reduce){
  #urppp-clean-root .uc-modal[data-mode="exam"].open{transform:translate(-50%,-50%)!important}
}
`;

export const examPlanFooter = `
  <a class="uc-btn" href="${EXAM_PLAN_PATH}" target="_blank" rel="noopener noreferrer">打开教务原页 ↗</a>
  <button type="button" class="uc-btn" data-exam-refresh title="刷新会清空未提交的选择">刷新考表</button>`;

// 仅收起内页重复的站点导航，保留题目、表单、脚本、确认弹窗及表格原有结构。
const frameCss = /* @urppp-css */ `
  html, body { margin:0!important; padding:0!important; background:var(--exam-bg,#fff)!important; color:var(--exam-fg,#222); }
  body .page-content, body .main-container::before { background:var(--exam-bg,#fff)!important; }
  .page-content h4.header, .page-content label { color:var(--exam-fg,#222)!important; }
  .page-content input { accent-color:var(--exam-accent); }
  .page-content table { border-collapse:collapse; }
  .page-content table :is(td, th) { padding:8px; background:var(--exam-bg,#fff)!important; color:var(--exam-fg,#222)!important; border:1px solid var(--exam-border,#ddd); }
  #navbar, #sidebar, #breadcrumbs, .breadcrumbs, .ace-settings-container { display:none!important; }
  .main-container, .main-content, .main-content-inner { margin:0!important; padding:0!important; width:auto!important; min-width:0!important; }
  .page-content { padding:12px!important; min-width:0!important; overflow-wrap:anywhere; }
  .page-content label { white-space:normal; line-height:1.6; cursor:pointer; }
  @media(max-width:600px) {
    .page-content label { display:inline-block; padding:10px 6px; }
    .page-content table { width:max-content; min-width:100%; }
  }
`;

function prepareExamPage(frame) {
  const doc = frame.contentDocument;
  if (!doc?.body || doc.URL === 'about:blank') return '无法在卡片内显示，请打开教务原页。';
  if (doc.querySelector('.form-signin') || /^\/login(?:En)?\/?$/i.test(doc.location.pathname)) {
    return '登录已失效，请打开教务原页重新登录后刷新考表。';
  }
  const theme = getComputedStyle(frame);
  for (const [key, token] of [['bg', 'surface'], ['fg', 'text'], ['accent', 'primary'], ['border', 'border']]) {
    doc.documentElement.style.setProperty('--exam-' + key, theme.getPropertyValue('--' + token));
  }
  const style = doc.createElement('style');
  style.textContent = frameCss;
  doc.head.appendChild(style);
  return '';
}

export function mountExamPlan(modal, trigger) {
  const body = modal.querySelector('#uc-modal-body');
  const refresh = modal.querySelector('[data-exam-refresh]');
  const status = body.querySelector('[role="status"]');
  const style = document.createElement('style');
  style.textContent = modalCss;
  body.appendChild(style);
  let frame;
  let timer;

  function report(message) {
    clearTimeout(timer);
    status.textContent = message;
    status.hidden = !message;
    frame.style.visibility = message ? 'hidden' : 'visible';
    body.setAttribute('aria-busy', 'false');
  }

  function unload() {
    clearTimeout(timer);
    if (!frame) return;
    frame.onload = frame.onerror = null;
    frame.remove();
  }

  function load() {
    unload();
    status.hidden = false;
    status.textContent = '正在加载考试安排…';
    body.setAttribute('aria-busy', 'true');
    frame = document.createElement('iframe');
    frame.title = '考试安排与考风考纪测试';
    frame.className = 'uc-exam-frame';
    // 保持真实视口尺寸，教务页初始化时会测量表格宽度。
    frame.style.visibility = 'hidden';
    frame.onload = () => {
      try { report(prepareExamPage(frame)); }
      catch (_) { report('无法在卡片内显示，请打开教务原页。'); }
    };
    frame.onerror = () => report('加载失败，请刷新或打开教务原页。');
    timer = setTimeout(() => report('加载时间较长，请刷新或打开教务原页。'), 15000);
    // 总是从原始 GET 入口打开，避免刷新时重复提交上次的表单。
    frame.src = EXAM_PLAN_PATH;
    body.appendChild(frame);
  }

  refresh.addEventListener('click', load);
  modal.querySelector('#uc-modal-close').focus({ preventScroll: true });
  load();
  return () => {
    unload();
    refresh.removeEventListener('click', load);
    // 关闭动画期间保留弹窗尺寸，下次打开时 openModal 会替换正文及样式。
    body.removeAttribute('aria-busy');
    if (trigger.isConnected) trigger.focus({ preventScroll: true });
  };
}
