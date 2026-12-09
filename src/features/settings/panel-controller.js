// Settings panel shell lifecycle independent of settings content.
import { attachTravelingTabs } from '../ui-motion/index.js';
import { warmThemeTransition } from './theme-transition.js';

export function bindSettingsTabs(panel) {
  const order = ['theme', 'skin', 'system', 'about'];
  let activeTab = 'theme';
  const tabsHost = panel.querySelector('.urppp-set-tabs');
  const travel = tabsHost ? attachTravelingTabs(tabsHost, {
    itemSelector: '.urppp-set-tab',
    activeClass: 'ac',
    variant: 'underline',
    clipLabels: true,
  }) : null;

  const switchTab = (tab) => {
    const prevIdx = order.indexOf(activeTab);
    const nextIdx = order.indexOf(tab);
    const dirClass = (prevIdx >= 0 && nextIdx >= 0 && prevIdx !== nextIdx)
      ? (nextIdx > prevIdx ? 'urppp-pane-next' : 'urppp-pane-prev')
      : '';
    activeTab = tab;
    panel.querySelectorAll('.urppp-set-tab').forEach((button) => {
      const active = button.dataset.tab === tab;
      button.classList.toggle('ac', active);
      button.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    panel.querySelectorAll('.urppp-set-pane').forEach((pane) => {
      const active = pane.dataset.pane === tab;
      pane.classList.toggle('ac', active);
      pane.classList.toggle('urppp-pane-next', active && dirClass === 'urppp-pane-next');
      pane.classList.toggle('urppp-pane-prev', active && dirClass === 'urppp-pane-prev');
    });
    if (travel) travel.sync(false);
    if (tab === 'skin') {
      try { warmThemeTransition(); } catch (_) {}
    }
    try {
      const body = panel.querySelector('.urppp-set-body');
      if (body) body.scrollTop = 0;
    } catch (_) {}
  };
  panel.querySelectorAll('.urppp-set-tab').forEach((button) => {
    button.addEventListener('click', () => switchTab(button.dataset.tab));
  });
  panel.__urpppSwitchTab = switchTab;
  panel.__urpppSyncTabTravel = () => { if (travel) travel.sync(true); };
  return switchTab;
}

export function createSettingsPanelController(options) {
  const {
    document,
    ensurePanel,
    syncPanel,
    refreshUpdateStatus,
    defaultTab = 'theme',
  } = options;

  function open() {
    ensurePanel();
    const panel = document.getElementById('urppp-settings-panel');
    const mask = document.getElementById('urppp-settings-mask');
    if (!panel || !mask) return false;
    syncPanel();
    try { refreshUpdateStatus(); } catch (_) {}
    try { if (panel.__urpppSwitchTab) panel.__urpppSwitchTab(defaultTab); } catch (_) {}
    mask.classList.remove('open');
    panel.classList.remove('open');
    void panel.offsetWidth;
    mask.classList.add('open');
    panel.classList.add('open');
    if (document.documentElement && document.documentElement.classList) {
      document.documentElement.classList.add('urppp-settings-open');
    }
    try { if (panel.__urpppSyncTabTravel) panel.__urpppSyncTabTravel(); } catch (_) {}
    try { warmThemeTransition(document); } catch (_) {}
    try {
      const body = panel.querySelector('.urppp-set-body');
      if (body) body.scrollTop = 0;
    } catch (_) {}
    return true;
  }

  function close() {
    const panel = document.getElementById('urppp-settings-panel');
    const mask = document.getElementById('urppp-settings-mask');
    if (panel) panel.classList.remove('open');
    if (mask) mask.classList.remove('open');
    if (document.documentElement && document.documentElement.classList) {
      document.documentElement.classList.remove('urppp-settings-open');
    }
    // 面板收起时同步隐藏/清理由面板内操作触发的浮窗（toast/确认条/下载进度），避免残留
    try {
      const dl = document.getElementById('urppp-dl-progress');
      if (dl) dl.style.display = 'none';
    } catch (_) {}
    try {
      const toast = document.getElementById('urppp-toast');
      if (toast) toast.style.display = 'none';
    } catch (_) {}
    try {
      const confirm = document.getElementById('urppp-confirm');
      if (confirm) confirm.style.display = 'none';
    } catch (_) {}
  }

  return { close, open };
}
