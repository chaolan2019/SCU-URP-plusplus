/** 仅解析教务页面已展示的考试安排。任何一场无法完整识别时保留原页。 */
import { parseLocalIsoDate } from '../schedule-export/ics.js';

const clean = value => String(value ?? '').replace(/[\s\u200b]+/g, ' ').trim();
const pad = n => String(n).padStart(2, '0');
const datePattern = /\b(20\d{2})\s*[-./年]\s*(\d{1,2})\s*[-./月]\s*(\d{1,2})日?(?!\d)/;
const rangePattern = /(?:^|[^\d])(\d{1,2})\s*[:：]\s*(\d\d)\s*(?:[-~～—–－至]+)\s*(\d{1,2})\s*[:：]\s*(\d\d)(?!\d)/;
const coursePattern = /^[（(]\s*([\w.\-]+)\s*[)）]\s*(.+)$/;
const labels = /(?:考试名称|考试类型|考试时间|考试日期|考试地点|地点|考场|座位号?|准考证号?|姓名|学号|考试提示信息|考试提示|备注)\s*[:：]/g;

function normalizeExam({ title, time, type, location, seat, note }) {
  const date = time.match(datePattern);
  const range = time.match(rangePattern);
  if (!title || !date || !range) return null;
  const iso = `${date[1]}-${pad(date[2])}-${pad(date[3])}`;
  const day = parseLocalIsoDate(iso);
  const start = `${pad(range[1])}:${range[2]}`;
  const end = `${pad(range[3])}:${range[4]}`;
  if (!day || +range[3] > 23 || +range[2] > 59 || +range[4] > 59 || end <= start) return null;
  const course = title.match(coursePattern);
  return {
    title: clean(course?.[2] || title), code: course?.[1] || '', date: iso,
    weekday: '周' + '日一二三四五六'[day.getDay()], start, end,
    week: time.match(/(?:第\s*)?(\d{1,2})\s*周/)?.[1] || '',
    type: clean(type), location: clean(location), seat: clean(seat),
    note: /^(无|暂无|[-—]+)$/.test(clean(note)) ? '' : clean(note),
  };
}

export function parseExamText(text, heading = '') {
  const source = clean(text);
  const matches = [...source.matchAll(labels)];
  if (!matches.length || matches.filter(m => m[0].startsWith('考试时间')).length !== 1) return null;
  const fields = {};
  matches.forEach((match, i) => {
    const key = match[0].replace(/\s*[:：]$/, '');
    fields[key] = source.slice(match.index + match[0].length, matches[i + 1]?.index).trim();
  });
  const prefix = source.slice(0, matches[0].index).trim();
  const title = clean(prefix.match(/[（(]\s*[\w.\-]+\s*[)）]\s*.+$/)?.[0] || heading || prefix);
  return normalizeExam({ title, time: `${fields.考试日期 || ''} ${fields.考试时间 || ''}`,
    type: fields.考试名称 || fields.考试类型, location: fields.考试地点 || fields.地点 || fields.考场,
    seat: fields.座位号 || fields.座位, note: fields.考试提示信息 || fields.考试提示 || fields.备注 });
}

function nodeText(node) {
  if (!node) return '';
  if (!node.childElementCount) return clean(node.textContent);
  const copy = node.cloneNode(true);
  copy.querySelectorAll('script,style,noscript,svg,.mask_div,[class*="watermark" i],[class*="water-mark" i],[id^="watermark" i]').forEach(el => el.remove());
  copy.querySelectorAll('br,div,p,li,h4,td').forEach(el => el.after(' '));
  return clean(copy.textContent);
}

function timelineRows(root, source) {
  const expected = source.match(/考试时间\s*[:：]/g)?.length || 0;
  // 部分场次尚未排定时，保留整张原表，避免只导出已排定的部分。
  if ((source.match(/考试名称\s*[:：]/g)?.length || 0) > expected) return [null];
  if (!expected) return [];
  const blocks = [...root.querySelectorAll('.timeline-item, .widget-box, .timeline-panel, .panel')]
    .filter(el => /考试时间\s*[:：]/.test(el.textContent));
  const entries = blocks.filter(el => !blocks.some(other => other !== el && el.contains(other)));
  if (entries.length === expected) return entries.map(el => {
    const heading = nodeText(el.querySelector('.widget-title, .panel-title, .timeline-title, h4'));
    return parseExamText(nodeText(el), heading);
  });
  // 兼容没有 ACE 容器类名的页面。每段必须有课程号和完整日期时间。
  const chunks = source.split(/(?=[（(][\w.]+[-_][\w.\-]+[）)])/).filter(part => coursePattern.test(part));
  if (chunks.length !== expected) return [null];
  // 时间轴左侧的日期在下一场标题之前，切段后会落到上一场备注末尾。
  return chunks.map((part, index) => parseExamText(index === chunks.length - 1
    ? part : part.replace(/\s+20\d{6}\s*$/, '')));
}

function tableRows(root) {
  const results = [];
  for (const table of root.querySelectorAll('table')) {
    const [header, ...rows] = table.rows;
    if (!header) continue;
    const names = [...header.cells].map(nodeText);
    if (!names.some(n => /考试时间|起止时间/.test(n)) || !names.some(n => /课程|科目/.test(n))) continue;
    for (const row of rows) {
      if (row.cells.length !== header.cells.length) return [null];
      const value = pattern => nodeText(row.cells[names.findIndex(n => pattern.test(n))]);
      results.push(normalizeExam({ title: value(/课程名称|^课程$|科目/), type: value(/考试名称|考试类型/),
        time: value(/日期/) + ' ' + value(/考试时间|起止时间/), location: value(/地点|考场|教室/),
        seat: value(/座位/), note: value(/提示|备注/) }));
    }
  }
  return results;
}

export function readExamPlan(doc) {
  const root = doc.querySelector('.page-content') || doc.body;
  if (!root || root.querySelector('.form-signin')) return null;
  if (root.querySelector('input[type="radio"],input[type="checkbox"]') &&
      /考风考纪|单选题|多选题|提交试卷|提交答案/.test(root.textContent)) return null;
  const source = nodeText(root);
  const timeline = timelineRows(root, source);
  const rows = timeline.length ? timeline : tableRows(root);
  if (!rows.length || rows.some(row => !row)) return null;
  const unique = new Map(rows.map(row => [JSON.stringify(row), row]));
  const exams = [...unique.values()].sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
  const term = source.match(/20\d{2}\s*[-—]\s*20\d{2}\s*学年\s*(?:秋|春|夏|冬|第[一二三12])(?:季)?(?:学期)?/)?.[0] || '';
  return { term, exams };
}
