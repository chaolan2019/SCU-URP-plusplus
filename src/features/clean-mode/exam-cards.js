/** 将时间轴按考试日期分组，导出与屏幕使用同一份数据。 */
import { escapeHtml as esc } from '../../core/html.js';
import { examIcs, examSvg } from './exam-export.js';

const cardsCss = /* @urppp-css */ `
#uc-modal[data-mode=exam] .uc-exams{height:100%;overflow:auto;overscroll-behavior:contain;padding:18px clamp(14px,3vw,34px) 26px;color:var(--text);font-variant-numeric:tabular-nums}
.uc-exams .ue-bar,.uc-exams .ue-buttons,.uc-exams .ue-day,.uc-exams .ue-info{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.uc-exams .ue-bar{justify-content:space-between;font-size:14px;font-weight:600}
.uc-exams .ue-buttons{gap:8px}
.uc-exams .ue-buttons .uc-btn{justify-content:center;font-weight:600}
.uc-exams .ue-buttons svg{width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}
.uc-exams .ue-day{font-size:15px;font-weight:700;margin:22px 0 10px;line-height:1.45;color:var(--text)}
.uc-exams .ue-day::after{content:'';height:1px;background:var(--border);flex:1}
.uc-exams .ue-day small,.uc-exams .ue-time span,.uc-exams .ue-code,.uc-exams .ue-bar small{color:var(--text-secondary);font-size:12px;font-weight:400}
.uc-exams .ue-exam{display:grid;grid-template-columns:104px minmax(0,1fr) auto;gap:18px;align-items:center;background:color-mix(in srgb,var(--surface) 83%,var(--input-bg));border:1px solid var(--border);border-radius:var(--radius,14px);padding:17px 20px;margin-top:8px}
.uc-exams .ue-time{display:grid;gap:4px;border-right:1px solid var(--border)}
.uc-exams .ue-time b{font-size:23px;line-height:1.15;letter-spacing:-.5px;color:var(--primary)}
.uc-exams .ue-details{overflow-wrap:anywhere;font-size:16px;line-height:1.45}
.uc-exams .ue-info{font-size:13px;gap:6px 14px;margin-top:6px;color:var(--text-secondary)}
.uc-exams .ue-seat{min-width:60px;max-width:110px;overflow-wrap:anywhere;text-align:center;padding:7px 10px;border-radius:var(--radius-sm,9px);background:color-mix(in srgb,var(--primary) 8%,transparent);color:var(--primary);font-size:12px}
.uc-exams .ue-seat b{display:block;font-size:20px;line-height:1.2;margin-top:2px}
.uc-exams .ue-note{margin-top:7px;font-size:13px;border-left:2px solid var(--primary);padding-left:8px}
@media(max-width:600px){
  .uc-exams .ue-buttons{width:100%}
  .uc-exams .ue-buttons .uc-btn{flex:1;padding:0 5px}
  .uc-exams .ue-exam{grid-template-columns:minmax(0,1fr) auto;gap:8px;padding:14px}
  .uc-exams .ue-time{display:flex;gap:6px;align-items:baseline;border:0}
  .uc-exams .ue-time b{font-size:19px}
  .uc-exams .ue-details{grid-column:1/-1;font-size:15px}
  .uc-exams .ue-seat{grid-area:1/2;display:flex;gap:5px;align-items:center;min-width:0;padding:4px 8px}
  .uc-exams .ue-seat b{font-size:15px;margin:0}
}
`;

function card(e) {
  const info = [e.location || '地点待定', e.type].filter(Boolean).map(v => `<span>${esc(v)}</span>`).join('');
  return `<article class="ue-exam">
    <div class="ue-time"><b>${e.start}</b><span>至 ${e.end}</span></div>
    <div class="ue-details"><strong>${esc(e.title)}</strong>
      ${e.code ? `<div class="ue-code">${esc(e.code)}</div>` : ''}
      <div class="ue-info">${info}</div>
      ${e.note ? `<div class="ue-note">${esc(e.note)}</div>` : ''}
    </div>
    ${e.seat ? `<div class="ue-seat">座位<b>${esc(e.seat)}</b></div>` : ''}
  </article>`;
}

function listHtml({ term, exams }) {
  const rows = exams.map((e, i) => {
    if (exams[i - 1]?.date === e.date) return card(e);
    const [year, month, day] = e.date.split('-');
    return `<div class="ue-day">${year}年${+month}月${+day}日 ${e.weekday}
      ${e.week ? `<small>第 ${e.week} 周</small>` : ''}</div>${card(e)}`;
  });
  return `<div class="ue-bar"><div>${esc(term)}${term ? ' · ' : ''}共 ${exams.length} 场 <small>北京时间</small></div>
    <div class="ue-buttons">
      <button class="uc-btn" type="button" data-export="png"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="4"/><circle cx="9" cy="9" r="2"/><path d="m4 18 5-5 3 3 4-5 5 6"/></svg>导出图片</button>
      <button class="uc-btn" type="button" data-export="ics"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18m-9 3v5m-2.5-2.5h5"/></svg>导出日历</button>
    </div></div>${rows.join('')}`;
}

export function showExamCards(container, plan, { downloadBlob, svgToPngBlob, showFeatureToast }) {
  container.innerHTML = `<style>${cardsCss}</style>${listHtml(plan)}`;
  container.onclick = async event => {
    const button = event.target.closest('button[data-export]');
    if (!button || button.disabled) return;
    const format = button.dataset.export;
    button.disabled = true;
    try {
      const blob = format === 'ics'
        ? new Blob([examIcs(plan)], { type: 'text/calendar;charset=utf-8' })
        : await svgToPngBlob(examSvg(plan));
      if (button.isConnected) downloadBlob(blob, `考试安排-${plan.exams[0].date}.${format}`);
    } catch (_) {
      if (button.isConnected) showFeatureToast('考表导出失败，请重试', true);
    } finally { button.disabled = false; }
  };
}
