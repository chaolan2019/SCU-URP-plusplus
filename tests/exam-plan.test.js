import test from 'node:test';
import assert from 'node:assert/strict';
import { parseExamText } from '../src/features/clean-mode/exam-data.js';
import { examIcs, examSvg } from '../src/features/clean-mode/exam-export.js';

const raw = '20270104 （201-01） 控制理论（双语） 考试名称: 期末考试 考试时间: 19周 2027-01-04 星期一 16:30–18:00 地点: 江安 综合楼 C104 座位号: 03 准考证号: PRIVATE 考试提示信息：无';
const exam = parseExamText(raw);

test('exam data separates codes, start, end, seat and notes from ID labels', () => {
  assert.deepEqual(exam, { code: '201-01', title: '控制理论（双语）', type: '期末考试',
    date: '2027-01-04', week: '19', weekday: '周一', start: '16:30', end: '18:00',
    location: '江安 综合楼 C104', seat: '03', note: '' });
  const other = parseExamText('考试日期：2028年2月29日 考试时间：8：30 至 10：00 考场：一教 座位：09 备注：带铅笔 姓名：PRIVATE', '课程');
  assert.equal(other.start, '08:30');
  assert.equal(other.note, '带铅笔');
});

test('incomplete or malformed time and invalid dates leave the native page intact', () => {
  for (const bad of ['待定', '11:00', '9:60-12:30', '116:30–18:00', '18:00–18:00', '12:00-11:30', '23:00-25:00']) {
    assert.equal(parseExamText(raw.replace('16:30–18:00', bad)), null, bad);
  }
  assert.equal(parseExamText(raw.replace('01-04', '02-29')), null);
  assert.equal(parseExamText(raw + raw), null);
  assert.equal(parseExamText('考试时间: 2027-01-01 10:00–12:00'), null);
});

test('calendar has stable IDs, Shanghai local times and escaped folded UTF-8 lines', () => {
  const plan = { term: '秋', exams: [{ ...exam, title: '复杂,课程;'.repeat(10), note: '第一行\n第二行' }, { ...exam, start: '09:00' }] };
  const output = examIcs(plan, new Date('2026-11-01T12:00:00Z'));
  const ids = output.match(/^UID:.+$/gm);
  assert.equal(new Set(ids).size, 2);
  assert.deepEqual(ids, examIcs(plan).match(/^UID:.+$/gm));
  assert.ok(output.split('\r\n').every(line => Buffer.byteLength(line) <= 75));
  assert.ok(output.endsWith('END:VCALENDAR\r\n'));
  assert.match(output, /DTSTAMP:20261101T120000Z/);
  assert.match(output, /DTSTART;TZID=Asia\/Shanghai:20270104T163000/);
  assert.ok(output.replaceAll('\r\n ', '').includes('复杂\\,课程\\;'.repeat(10)));
  assert.ok(output.includes('第一行\\n第二行'));
  assert.doesNotMatch(output, /PRIVATE/);
});

test('image grows for long content, escapes markup and includes every date and seat', () => {
  const small = examSvg({ term: '', exams: [exam] });
  const large = examSvg({ term: '', exams: [exam, { ...exam, title: '<a> & ' + '中文'.repeat(40), seat: '08' }] });
  assert.ok(large.height > small.height + 200);
  assert.match(large.svg, /&lt;a&gt; &amp;/);
  assert.match(large.svg, /座位号 08/);
  assert.equal(large.svg.match(/2027-01-04/g).length, 2);
  assert.doesNotMatch(large.svg, /PRIVATE/);
});
