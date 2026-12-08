/**
 * @file 作息时间表弹窗美化（pages/work-rest-schedule）
 * 仅在弹窗打开时按需注入专用样式并规范化单元格排版。
 */

export function beautifyWorkRestSchedule({ ensureStyles, doc = document } = {}) {
  try {
    const modal = doc.getElementById('work_rest_schedule_modal');
    if (!modal) return;
    if (typeof ensureStyles === 'function') ensureStyles();
    if (modal.classList.contains('in') || modal.classList.contains('show')) {
      modal.style.setProperty('display', 'block', 'important');
    }
    const body = modal.querySelector('.modal-body') || modal;
    const tables = Array.from(body.querySelectorAll('table'));
    if (!tables.length || body.dataset.urpppWrsDone === '1') return;
    body.dataset.urpppWrsDone = '1';

    const norm = (s) => (s || '').replace(/\s+/g, ' ').trim();
    const esc = (s) => String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

    tables.forEach((table) => {
      const wrap = table.closest('.urppp-table-wrap');
      if (wrap && modal.contains(wrap) && wrap.parentElement) {
        wrap.parentElement.insertBefore(table, wrap);
        wrap.remove();
      }
      table.classList.add('urppp-wrs-table');
      table.style.setProperty('width', '100%', 'important');
      const rows = Array.from(table.rows || []);
      if (!rows.length) return;

      let colCount = 0;
      rows.forEach((tr) => {
        if (!/\d{1,2}:\d{2}/.test(norm(tr.textContent))) return;
        let n = 0;
        Array.from(tr.cells || []).forEach((c) => { n += (c.colSpan || 1); });
        if (n > colCount) colCount = n;
      });
      if (colCount < 4) {
        rows.forEach((tr) => {
          let n = 0;
          Array.from(tr.cells || []).forEach((c) => { n += (c.colSpan || 1); });
          if (n > colCount) colCount = n;
        });
      }
      if (colCount < 1) colCount = 1;

      rows.forEach((tr) => {
        const cells = Array.from(tr.cells || []);
        if (!cells.length) return;
        const rowText = norm(tr.textContent);
        const hasTime = /\d{1,2}:\d{2}/.test(rowText);
        const isTitleRow = !hasTime && (
          /作息时间|学年/.test(rowText) ||
          (/(望江|华西|江安)/.test(rowText) && /校区|时间|安排|作息/.test(rowText))
        );
        if (isTitleRow) {
          tr.className = 'urppp-wrs-title-row';
          tr.innerHTML = `<td class="urppp-wrs-title" colspan="${colCount}" align="center">${esc(rowText)}</td>`;
          return;
        }
        cells.forEach((cell) => {
          ['border', 'borderTop', 'borderRight', 'borderBottom', 'borderLeft', 'textAlign', 'verticalAlign', 'width']
            .forEach((k) => { try { cell.style[k] = ''; } catch (_) {} });
          cell.classList.remove('urppp-wrs-title', 'urppp-wrs-period', 'urppp-wrs-time', 'urppp-wrs-head');
          const t = norm(cell.textContent);
          if (!t) return;
          if (/^(上午|下午|晚上|中午)$/.test(t) || ((cell.rowSpan || 1) > 1 && /上午|下午|晚上|中午/.test(t))) {
            cell.classList.add('urppp-wrs-period');
          } else if (/节次|大节|时间|校区/.test(t) && !/\d{1,2}:\d{2}/.test(t) && !/第\d/.test(t)) {
            if (/节次|时间|大节|校区/.test(rowText) && !/\d{1,2}:\d{2}/.test(rowText)) {
              cell.classList.add('urppp-wrs-head');
            }
          } else if (/\d{1,2}:\d{2}/.test(t)) {
            cell.classList.add('urppp-wrs-time');
          }
          cell.style.setProperty('text-align', 'center', 'important');
          cell.style.setProperty('vertical-align', 'middle', 'important');
        });
      });
    });

    const mt = modal.querySelector('.modal-title');
    if (mt) {
      mt.style.setProperty('text-align', 'center', 'important');
      mt.style.setProperty('width', '100%', 'important');
    }
  } catch (_) {}
}
