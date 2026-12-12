/**
 * @file 隐私遮蔽与自定义身份前端渲染及内联直编控制器
 */
import { escapeHtml } from '../../core/html.js';
import { PRIVACY_MASK_TEXT, validCustomAvatar } from '../settings/privacy-model.js';

export function mergePersonalDisplayRoot(roots, candidate) {
  if (!candidate || typeof candidate.querySelectorAll !== 'function') return roots;
  if (roots.some((root) => root === candidate || root.contains?.(candidate))) return roots;
  return [...roots.filter((root) => !candidate.contains?.(root)), candidate];
}

export function createPersonalDisplayController({
  DIRECT_EDIT_LABELS,
  getPrivacySettings,
  setPrivacySettings,
  getCustomIdentity,
  ensureFeatureStyles,
  showFeatureToast,
  getCleanState,
  renderCleanMode,
}) {
  function ensureNavNameTarget(root) {
    const scope = root && root.querySelector ? root : document;
    const user = scope.querySelector('#navbar .user-info, .ace-nav .user-info, .user-info');
    if (!user) return null;
    const existing = user.querySelector('.urppp-user-name-value');
    if (existing) return existing;
    const clone = user.cloneNode(true);
    clone.querySelectorAll('small, i, img, b, .badge').forEach((node) => node.remove());
    const original = (clone.textContent || '').replace(/^\s*欢迎您[，,]?\s*/g, '').replace(/\s+/g, ' ').trim();
    Array.from(user.childNodes).forEach((node) => {
      if (node.nodeType === Node.TEXT_NODE && node.textContent.trim()) node.remove();
    });
    const target = document.createElement('span');
    target.className = 'urppp-user-name-value';
    target.textContent = original || '同学';
    target.__urpppOriginalText = target.textContent;
    user.appendChild(target);
    return target;
  }

  function classifyPrivacyLabel(label) {
    const text = String(label || '').replace(/[\s:：]/g, '');
    if (!text) return '';
    if (/姓名|英文姓名|姓名拼音/.test(text)) return 'name';
    if (/学号|证件|身份证|护照|证书编号|考生号|录取号|学籍号/.test(text)) return 'identity';
    if (/学院|院系|专业|班级|年级|主修方案|培养方案|专业方向|分流方向|毕业中学/.test(text)) return 'organization';
    if (/电话|手机|电子邮件|邮箱|QQ|地址|家长|个人主页|出生日期|入学日期|乘车区间|性别|籍贯|民族|政治面貌|国籍|户口|户籍|生源|出生地|健康|宗教|血型|婚姻|联系人|家庭/.test(text)) return 'contact';
    if (/绩点|GPA/.test(text)) return 'gpa';
    if (/学分/.test(text)) return 'credit';
    if (/成绩|分数|高考总分|均分|平均分|必修平均|课程门数|及格课程|不及格课程|待修读课程|已修读课程/.test(text)) return 'grade';
    if (/课表|日程安排/.test(text)) return 'schedule';
    return '';
  }

  function classifyHomeDataKey(value, label) {
    const text = String(value || '') + ' ' + String(label || '');
    if (/绩点|GPA/.test(text)) return 'majorGpa';
    if (/主修为|培养方案|方案/.test(text)) return 'majorPlan';
    if (/尚不及格|未及格/.test(text)) return 'failedCourses';
    if (/待修读课程/.test(text)) return 'remainingCourses';
    if (/已修读课程/.test(text)) return 'completedCourses';
    return '';
  }

  function homePrivateValueSpan(field, homeKey, content) {
    const editAttr = homeKey ? ` data-urppp-edit-key="${homeKey}"` : '';
    return `<span class="urppp-private-value" data-urppp-private="${field}"${editAttr}>${content}</span>`;
  }

  function statCardPrivacyMarkup(value, label) {
    const safeValue = escapeHtml(value);
    const safeLabel = escapeHtml(label);
    const homeKey = classifyHomeDataKey(value, label);
    const homeField = {
      completedCourses: 'other',
      failedCourses: 'other',
      majorGpa: 'gpa',
      majorPlan: 'organization',
      remainingCourses: 'other'
    }[homeKey];
    const field = homeField || classifyPrivacyLabel(String(value || '') + ' ' + String(label || ''));
    if (field === 'organization') {
      return label
        ? { valueHtml: safeValue, labelHtml: homePrivateValueSpan('organization', homeKey, safeLabel) }
        : { valueHtml: homePrivateValueSpan('organization', homeKey, safeValue), labelHtml: safeLabel };
    }
    if (!['grade', 'gpa', 'credit', 'other'].includes(field)) return { valueHtml: safeValue, labelHtml: safeLabel };
    const numericLabel = String(label || '').match(/-?\d+(?:\.\d+)?/);
    const valueIsDirect = /^-?\d+(?:\.\d+)?$/.test(String(value || '').trim()) || /^(优秀|良好|中等|及格|不及格|合格|不合格)$/.test(String(value || '').trim());
    if (!valueIsDirect && numericLabel) {
      const index = numericLabel.index || 0;
      const before = String(label).slice(0, index);
      const after = String(label).slice(index + numericLabel[0].length);
      return {
        valueHtml: safeValue,
        labelHtml: `${escapeHtml(before)}${homePrivateValueSpan(field, homeKey, escapeHtml(numericLabel[0]))}${escapeHtml(after)}`
      };
    }
    return { valueHtml: homePrivateValueSpan(field, homeKey, safeValue), labelHtml: safeLabel };
  }

  function privacyReplacement(config, field) {
    if (!config || config.mode === 'off') return '';
    if (config.mode === 'one') return config.mask || PRIVACY_MASK_TEXT;
    if (field === 'name') return '';
    const item = config.fields && config.fields[field];
    if (!item || !item.enabled) return '';
    return String(item.replacement || config.mask || PRIVACY_MASK_TEXT);
  }

  function markPrivateText(element, replacement) {
    if (!element || !replacement) return;
    if (element.querySelector && element.querySelector('input,select,textarea,button')) return;
    if (!element.classList.contains('urppp-private-text')) {
      const fontSize = getComputedStyle(element).fontSize;
      if (fontSize && fontSize !== '0px') element.style.setProperty('--urppp-private-font-size', fontSize);
    }
    element.classList.add('urppp-private-text');
    element.setAttribute('data-urppp-private-mask', replacement);
  }

  function markPrivateAvatar(image, replacement) {
    if (!image || !image.parentElement) return;
    const host = image.parentElement;
    image.classList.add('urppp-private-avatar');
    host.classList.add('urppp-private-avatar-host');
    host.setAttribute('data-urppp-private-mask', replacement || PRIVACY_MASK_TEXT);
    const rect = image.getBoundingClientRect();
    host.style.setProperty('--urppp-avatar-left', image.offsetLeft + 'px');
    host.style.setProperty('--urppp-avatar-top', image.offsetTop + 'px');
    host.style.setProperty('--urppp-avatar-width', Math.max(1, rect.width) + 'px');
    host.style.setProperty('--urppp-avatar-height', Math.max(1, rect.height) + 'px');
    host.style.setProperty('--urppp-avatar-radius', getComputedStyle(image).borderRadius || '50%');
  }

  function markPrivateBlock(element, replacement) {
    if (!element || !replacement) return;
    const host = element.matches('table') ? (element.closest('.table-responsive, .urppp-table-wrap') || element) : element;
    host.classList.add('urppp-private-block');
    host.setAttribute('data-urppp-private-mask', replacement);
  }

  function markDirectEditable(element, key) {
    if (!element || !DIRECT_EDIT_LABELS[key]) return;
    if (!element.hasAttribute('data-urppp-direct-tabindex')) {
      const tabindex = element.getAttribute('tabindex');
      element.setAttribute('data-urppp-direct-tabindex', tabindex == null ? '__none__' : tabindex);
      element.__urpppDirectTitle = element.getAttribute('title');
      element.__urpppDirectAriaLabel = element.getAttribute('aria-label');
    }
    element.classList.add('urppp-direct-editable');
    element.setAttribute('tabindex', '0');
    element.setAttribute('data-urppp-edit-key', key);
    element.setAttribute('aria-label', '修改' + DIRECT_EDIT_LABELS[key] + '显示值');
    element.title = '点击修改显示值';
  }

  let activeDirectEditInput = null;

  function openDirectEditInput(target) {
    const key = target && target.getAttribute('data-urppp-edit-key');
    if (!key || !DIRECT_EDIT_LABELS[key]) return;
    if (activeDirectEditInput && activeDirectEditInput.__finish) activeDirectEditInput.__finish(false);
    const config = getPrivacySettings();
    if (config.mode !== 'custom' || !config.directEdit.enabled) return;
    const directValue = String(config.directEdit.values[key] || '');
    const visibleValue = directValue || target.getAttribute('data-urppp-private-mask') || String(target.textContent || '').trim();
    const ownRect = target.getBoundingClientRect();
    const parentRect = target.parentElement?.getBoundingClientRect();
    const rect = ownRect.height >= 8 || !parentRect ? ownRect : {
      left: ownRect.left,
      top: parentRect.top,
      width: Math.max(ownRect.width, 40),
      height: parentRect.height
    };
    const input = document.createElement('input');
    const computed = getComputedStyle(target);
    const width = Math.min(Math.max(rect.width + 64, 140), Math.max(140, window.innerWidth - 24));
    const left = Math.min(Math.max(12, rect.left), Math.max(12, window.innerWidth - width - 12));
    const top = Math.min(Math.max(12, rect.top + (rect.height - 36) / 2), Math.max(12, window.innerHeight - 48));
    input.type = 'text';
    input.maxLength = 80;
    input.className = 'urppp-direct-edit-input';
    input.value = visibleValue;
    input.setAttribute('aria-label', '修改' + DIRECT_EDIT_LABELS[key] + '显示值');
    input.style.left = left + 'px';
    input.style.top = top + 'px';
    input.style.setProperty('--urppp-direct-edit-width', width + 'px');
    input.style.fontFamily = computed.fontFamily;
    input.style.fontSize = (window.innerWidth <= 520 ? 16 : Math.min(18, Math.max(13, parseFloat(computed.fontSize) || 14))) + 'px';
    let finished = false;
    const finish = (cancel) => {
      if (finished) return;
      finished = true;
      input.remove();
      if (activeDirectEditInput === input) activeDirectEditInput = null;
      if (cancel) return;
      const next = getPrivacySettings();
      if (next.mode !== 'custom' || !next.directEdit.enabled) return;
      next.directEdit.values[key] = String(input.value || '').trim().slice(0, 80);
      setPrivacySettings(next);
      applyPersonalDisplay(document);
      showFeatureToast(next.directEdit.values[key] ? '显示值已更新' : '已恢复分类设置');
    };
    input.__finish = finish;
    input.addEventListener('click', (event) => event.stopPropagation());
    input.addEventListener('blur', () => finish(false));
    input.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') { event.preventDefault(); finish(false); }
      if (event.key === 'Escape') { event.preventDefault(); finish(true); }
    });
    document.documentElement.appendChild(input);
    activeDirectEditInput = input;
    input.focus();
    input.select();
  }

  function bindDirectEditInteraction() {
    if (document.__urpppDirectEditBound) return;
    document.__urpppDirectEditBound = true;
    document.addEventListener('click', (event) => {
      const target = event.target?.closest?.('.urppp-direct-editable');
      if (!target) return;
      event.preventDefault();
      event.stopPropagation();
      openDirectEditInput(target);
    }, true);
    document.addEventListener('keydown', (event) => {
      if (!['Enter', ' '].includes(event.key)) return;
      const target = event.target?.closest?.('.urppp-direct-editable');
      if (!target) return;
      event.preventDefault();
      event.stopPropagation();
      openDirectEditInput(target);
    }, true);
  }

  function clearPrivacyDisplay(root) {
    const scope = root && root.querySelectorAll ? root : document;
    scope.querySelectorAll('.urppp-direct-editable').forEach((el) => {
      const tabindex = el.getAttribute('data-urppp-direct-tabindex');
      el.classList.remove('urppp-direct-editable');
      el.removeAttribute('data-urppp-direct-tabindex');
      if (tabindex === '__none__') el.removeAttribute('tabindex');
      else if (tabindex != null) el.setAttribute('tabindex', tabindex);
      if (el.__urpppDirectTitle == null) el.removeAttribute('title');
      else el.setAttribute('title', el.__urpppDirectTitle);
      if (el.__urpppDirectAriaLabel == null) el.removeAttribute('aria-label');
      else el.setAttribute('aria-label', el.__urpppDirectAriaLabel);
      delete el.__urpppDirectTitle;
      delete el.__urpppDirectAriaLabel;
    });
    scope.querySelectorAll('.urppp-private-text').forEach((el) => {
      el.classList.remove('urppp-private-text');
      el.removeAttribute('data-urppp-private-mask');
      el.style.removeProperty('--urppp-private-font-size');
    });
    scope.querySelectorAll('.urppp-private-avatar').forEach((el) => el.classList.remove('urppp-private-avatar'));
    scope.querySelectorAll('.urppp-private-avatar-host').forEach((el) => {
      el.classList.remove('urppp-private-avatar-host');
      el.removeAttribute('data-urppp-private-mask');
      ['--urppp-avatar-left', '--urppp-avatar-top', '--urppp-avatar-width', '--urppp-avatar-height', '--urppp-avatar-radius'].forEach((name) => el.style.removeProperty(name));
    });
    scope.querySelectorAll('.urppp-private-avatar-block').forEach((el) => {
      el.classList.remove('urppp-private-avatar-block');
      el.removeAttribute('data-urppp-private-mask');
    });
    scope.querySelectorAll('.urppp-private-block').forEach((el) => {
      el.classList.remove('urppp-private-block');
      el.removeAttribute('data-urppp-private-mask');
    });
  }

  function applyCustomText(element, enabled, value) {
    if (!element || element.matches?.('input,select,textarea,button') || element.querySelector?.('input,select,textarea,button')) return;
    if (element.__urpppOriginalText == null) {
      if (!enabled) return;
      element.__urpppOriginalText = element.textContent || '';
    }
    const next = enabled && value ? value : element.__urpppOriginalText;
    if (element.textContent !== next) element.textContent = next;
  }

  function applyCustomIdentityDisplay(root) {
    const scope = root && root.querySelectorAll ? root : document;
    const custom = getCustomIdentity();
    const existingNavName = scope.querySelector?.('.urppp-user-name-value');
    const navName = existingNavName || (custom.nameEnabled ? ensureNavNameTarget(scope) : null);
    applyCustomText(navName, custom.nameEnabled, custom.name);
    scope.querySelectorAll('.profile-info-row').forEach((row) => {
      const label = row.querySelector('.profile-info-name');
      const value = row.querySelector('.profile-info-value');
      if (!label || !value || String(label.textContent || '').replace(/[\s:：]/g, '') !== '姓名') return;
      applyCustomText(value, custom.nameEnabled, custom.name);
    });
    const avatar = validCustomAvatar(custom.avatar);
    const avatarActive = custom.avatarEnabled && !!avatar;
    scope.querySelectorAll('#navbar img.nav-user-photo, #urppp-mobile-user img.nav-user-photo, img#avatar, .profile-picture img').forEach((img) => {
      const current = img.getAttribute('src') || '';
      if (current && current !== img.__urpppAppliedCustomSrc) img.__urpppOriginalSrc = current;
      if (avatarActive) {
        if (img.__urpppOriginalSrc == null) img.__urpppOriginalSrc = current;
        if (current !== avatar) img.setAttribute('src', avatar);
        img.__urpppAppliedCustomSrc = avatar;
      } else if (img.__urpppAppliedCustomSrc != null) {
        if (img.__urpppOriginalSrc) img.setAttribute('src', img.__urpppOriginalSrc);
        delete img.__urpppAppliedCustomSrc;
      }
    });
  }

  function applyProfilePrivacy(root, config) {
    root.querySelectorAll('.profile-info-row').forEach((row) => {
      const label = row.querySelector('.profile-info-name, th, label');
      const value = row.querySelector('.profile-info-value, td:last-child');
      if (!label || !value || label === value) return;
      const field = classifyPrivacyLabel(label.textContent);
      const replacement = privacyReplacement(config, field);
      if (replacement) markPrivateText(value, replacement);
    });
  }

  function applyScoreTablePrivacy(root, config) {
    root.querySelectorAll('table').forEach((table) => {
      const headers = Array.from(table.querySelectorAll('thead th, thead td, tr:first-child th, tr:first-child td'));
      if (!headers.length) return;
      const fields = headers.map((header) => {
        const field = classifyPrivacyLabel(header.textContent);
        return ['grade', 'gpa', 'credit'].includes(field) ? field : '';
      });
      if (!fields.some(Boolean)) return;
      table.querySelectorAll('tbody tr').forEach((row) => {
        const cells = row.querySelectorAll('td');
        fields.forEach((field, index) => {
          const replacement = privacyReplacement(config, field);
          if (field && replacement) markPrivateText(cells[index], replacement);
        });
      });
    });
  }

  function applyPrivacyDisplay(root) {
    const scope = root && root.querySelectorAll ? root : document;
    const config = getPrivacySettings();
    if (config.mode === 'off') return;
    const nameMask = privacyReplacement(config, 'name');
    const avatarMask = privacyReplacement(config, 'avatar');
    const scheduleMask = privacyReplacement(config, 'schedule');
    const navName = nameMask ? ensureNavNameTarget(scope) : scope.querySelector?.('.urppp-user-name-value');
    if (nameMask) markPrivateText(navName, nameMask);
    const directAcademicTargets = [
      ['#courseNum, #coursePas, #xy_kcms', 'other'],
      ['#gpa', 'gpa'],
      ['#bottom', 'organization']
    ];
    directAcademicTargets.forEach(([selector, field]) => {
      const replacement = privacyReplacement(config, field);
      if (replacement) scope.querySelectorAll(selector).forEach((el) => markPrivateText(el, replacement));
    });
    applyScoreTablePrivacy(scope, config);
    const directEditEnabled = config.mode === 'custom' && config.directEdit.enabled;
    scope.querySelectorAll('[data-urppp-private]').forEach((el) => {
      const field = el.getAttribute('data-urppp-private');
      const editKey = el.getAttribute('data-urppp-edit-key');
      const directValue = directEditEnabled && editKey ? String(config.directEdit.values[editKey] || '').trim() : '';
      const replacement = directValue || privacyReplacement(config, field);
      if (!['avatar', 'schedule'].includes(field) && replacement) markPrivateText(el, replacement);
      if (directEditEnabled && editKey) markDirectEditable(el, editKey);
    });
    if (directEditEnabled) bindDirectEditInteraction();
    applyProfilePrivacy(scope, config);
    if (avatarMask) {
      scope.querySelectorAll('[data-urppp-private="avatar"]').forEach((el) => {
        const image = el.matches('img') ? el : el.querySelector('img');
        if (image) markPrivateAvatar(image, avatarMask);
        else {
          el.classList.add('urppp-private-avatar-block');
          el.setAttribute('data-urppp-private-mask', avatarMask);
        }
      });
      scope.querySelectorAll('#navbar img.nav-user-photo, img#avatar, .profile-picture img, .uc-avatar img').forEach((img) => markPrivateAvatar(img, avatarMask));
    }
    if (scheduleMask) {
      const targets = Array.from(scope.querySelectorAll('[data-urppp-private="schedule"], #main-calendar, #courseTable'));
      targets.filter((target) => !targets.some((other) => other !== target && other.contains(target))).forEach((target) => markPrivateBlock(target, scheduleMask));
    }
  }

  let personalDisplayTimer = 0;
  let personalDisplayRoots = [];
  let personalObserverEntries = [];
  let personalDisplayApplied = false;

  function personalDisplayIsEnabled() {
    const privacy = getPrivacySettings();
    const custom = getCustomIdentity();
    return privacy.mode !== 'off' || custom.nameEnabled || custom.avatarEnabled;
  }

  function resumePersonalDisplayObservers() {
    personalObserverEntries = personalObserverEntries.filter(({ root }) => root && root.isConnected);
    personalObserverEntries.forEach(({ root, observer }) => observer.observe(root, { childList: true, subtree: true }));
  }

  function applyPersonalDisplayScopes(scopes) {
    const enabled = personalDisplayIsEnabled();
    if (!enabled && !personalDisplayApplied) {
      clearTimeout(personalDisplayTimer);
      personalDisplayRoots = [];
      personalObserverEntries.forEach(({ observer }) => observer.disconnect());
      personalObserverEntries = [];
      return;
    }

    const targets = scopes.length ? scopes : [document];
    personalObserverEntries.forEach(({ observer }) => observer.disconnect());
    try { ensureFeatureStyles(); } catch (_) {}
    targets.forEach((scope) => {
      try { clearPrivacyDisplay(scope); } catch (_) {}
      try { applyCustomIdentityDisplay(scope); } catch (e) { console.warn('[URP++] custom identity', e); }
      try { applyPrivacyDisplay(scope); } catch (e) { console.warn('[URP++] privacy', e); }
    });
    personalDisplayApplied = enabled;
    if (enabled) {
      resumePersonalDisplayObservers();
      bindPersonalDisplayObservers();
    } else {
      clearTimeout(personalDisplayTimer);
      personalDisplayRoots = [];
      personalObserverEntries = [];
    }
  }

  function applyPersonalDisplay(root) {
    applyPersonalDisplayScopes([root || document]);
  }

  function schedulePersonalDisplay(root) {
    const scope = root && root.querySelectorAll ? root : document;
    personalDisplayRoots = mergePersonalDisplayRoot(personalDisplayRoots, scope);
    clearTimeout(personalDisplayTimer);
    personalDisplayTimer = setTimeout(() => {
      const roots = personalDisplayRoots.filter((target) => target === document || target.isConnected);
      personalDisplayRoots = [];
      applyPersonalDisplayScopes(roots);
    }, 140);
  }

  function refreshCleanPersonalDisplay() {
    try { if (getCleanState() && getCleanState().open) renderCleanMode(); } catch (_) {}
  }

  function bindPersonalDisplayObservers() {
    if (!personalDisplayIsEnabled()) {
      personalObserverEntries.forEach(({ observer }) => observer.disconnect());
      personalObserverEntries = [];
      return;
    }
    [document.getElementById('navbar'), document.getElementById('page-content-template'), document.getElementById('urppp-clean-root')]
      .filter(Boolean)
      .forEach((root) => {
        if (personalObserverEntries.some((entry) => entry.root === root)) return;
        const observer = new MutationObserver(() => schedulePersonalDisplay(root));
        personalObserverEntries.push({ root, observer });
        observer.observe(root, { childList: true, subtree: true });
      });
  }

  function personalizedProfile(profile) {
    const result = Object.assign({}, profile || {});
    const custom = getCustomIdentity();
    if (custom.nameEnabled && custom.name) result.name = custom.name;
    const avatar = validCustomAvatar(custom.avatar);
    if (custom.avatarEnabled && avatar) result.avatar = avatar;
    return result;
  }

  function finishDirectEdit(cancel) {
    if (activeDirectEditInput && activeDirectEditInput.__finish) {
      activeDirectEditInput.__finish(cancel);
    }
  }

  return {
    classifyPrivacyLabel,
    statCardPrivacyMarkup,
    finishDirectEdit,
    personalDisplayIsEnabled,
    applyPersonalDisplay,
    refreshCleanPersonalDisplay,
    personalizedProfile,
  };
}
