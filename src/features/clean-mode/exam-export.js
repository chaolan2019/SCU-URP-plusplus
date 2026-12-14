/** 考试导出只使用已识别字段，不截取教务页面和个人信息。 */
import { calendarHeader, escapeIcsText, foldIcsLine, formatTimestamp, scheduleUid } from '../schedule-export/ics.js';
import { escapeHtml } from '../../core/html.js';

export function examIcs({ term, exams }, now = new Date()) {
  const lines = calendarHeader(`${term}考试安排`);
  const stamp = formatTimestamp(now);
  for (const e of exams) {
    const time = clock => e.date.replaceAll('-', '') + 'T' + clock.replace(':', '') + '00';
    const details = [e.type, e.code, e.seat && `座位号 ${e.seat}`, e.note].filter(Boolean).join('\n');
    lines.push('BEGIN:VEVENT', 'UID:' + scheduleUid(['exam', e.code, e.title, e.date, e.start, e.type].join('|')),
      'DTSTAMP:' + stamp, 'SUMMARY:' + escapeIcsText('考试 · ' + e.title),
      'DTSTART;TZID=Asia/Shanghai:' + time(e.start), 'DTEND;TZID=Asia/Shanghai:' + time(e.end),
      'LOCATION:' + escapeIcsText(e.location), 'DESCRIPTION:' + escapeIcsText(details), 'END:VEVENT');
  }
  return [...lines, 'END:VCALENDAR'].map(foldIcsLine).join('\r\n') + '\r\n';
}

function wrap(text, width) {
  const lines = [];
  let current = '', length = 0;
  for (const char of text) {
    const size = /[\x00-\x7f]/.test(char) ? 0.75 : 1.05;
    if (length + size > width) {
      lines.push(current);
      current = '';
      length = 0;
    }
    current += char;
    length += size;
  }
  if (current) lines.push(current);
  return lines;
}

export function examSvg({ term, exams }) {
  const width = 780;
  let y = 124;
  const parts = [];
  const text = (x, top, value, size, color = '#17273c', weight = 500) =>
    parts.push(`<text x="${x}" y="${top}" font-size="${size}" font-weight="${weight}" fill="${color}">${escapeHtml(value)}</text>`);
  text(32, 54, '考试安排', 32, '#142844', 750);
  text(32, 91, [term, `共 ${exams.length} 场`, '北京时间'].filter(Boolean).join('   ·   '), 19, '#4d627a');
  text(638, 54, 'URP++', 26, '#2762ba', 700);
  for (const e of exams) {
    const title = wrap(e.title, 20);
    const details = [e.location || '地点待定', [e.type, e.seat && `座位号 ${e.seat}`].filter(Boolean).join('   ·   '), e.note]
      .filter(Boolean).flatMap(line => wrap(line, 25));
    const height = Math.max(140, 41 + title.length * 34 + details.length * 29);
    parts.push(`<rect x="24" y="${y}" width="732" height="${height}" rx="18" fill="#fff"/>`,
      `<path d="M212 ${y+22}v${height-44}" stroke="#dbe4ef"/>`);
    text(46, y + 42, e.date, 22, '#1c3657', 650);
    text(46, y + 73, e.weekday + (e.week ? ` · 第${e.week}周` : ''), 18, '#556d87');
    text(46, y + 111, `${e.start}–${e.end}`, 22, '#225cb3', 700);
    let lineY = y + 42;
    for (const line of title) { text(236, lineY, line, 24, '#152840', 700); lineY += 34; }
    for (const line of details) { text(236, lineY, line, 19, '#455e78'); lineY += 29; }
    y += height + 14;
  }
  text(34, y + 23, '如有变动，请以教务系统最新安排为准。', 16, '#526981');
  const height = y + 50;
  return { width, height, svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="100%" height="100%" fill="#eef3fa"/><g font-family="PingFang SC,Microsoft YaHei,sans-serif">${parts.join('')}</g></svg>` };
}
