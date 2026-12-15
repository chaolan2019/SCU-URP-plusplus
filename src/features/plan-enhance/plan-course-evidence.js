/**
 * @file 培养方案学分补充的数据解析：学期课表、校任选课程目录、学生学院。
 * 只做纯数据整理，网络请求和本地覆盖留在上层模块。
 */

export function parseTermOptions(html) {
  const terms = [];
  const source = String(html || '');
  for (const match of source.matchAll(/<option[^>]*value=["']([^"']+)["']/gi)) {
    const value = String(match[1] || '').trim();
    if (/^\d{4}-\d{4}-\d-\d+$/.test(value) && !terms.includes(value)) terms.push(value);
  }
  return terms;
}

function readId(course) {
  const id = course && course.id && typeof course.id === 'object' ? course.id : (course || {});
  return {
    code: String(id.coureNumber || id.courseNumber || id.kch || id.zkch || '').trim(),
    sequence: String(id.coureSequenceNumber || id.courseSequenceNumber || id.kxh || id.zkxh || '').trim(),
  };
}

function cleanText(value) {
  return String(value == null ? '' : value).replace(/\s+/g, ' ').trim();
}

function parseJson(raw) {
  if (raw && typeof raw === 'object') return raw;
  try { return JSON.parse(String(raw || '')); } catch (_) { return null; }
}

export function parseTermSchedule(raw, planCode = '') {
  const data = parseJson(raw);
  const result = [];
  const seen = new Set();
  if (!data || !Array.isArray(data.xkxx)) return result;
  data.xkxx.forEach((pack) => {
    Object.keys(pack || {}).forEach((key) => {
      const course = pack[key];
      if (!course) return;
      const id = readId(course);
      if (!id.code) return;
      if (planCode && course.programPlanNumber && String(course.programPlanNumber) !== String(planCode)) return;
      const dedupe = id.code + '|' + id.sequence;
      if (seen.has(dedupe)) return;
      seen.add(dedupe);
      const credit = Number(course.unit != null ? course.unit : (course.credit != null ? course.credit : course.xf)) || 0;
      result.push({
        code: id.code,
        sequence: id.sequence,
        name: cleanText(course.courseName || key),
        credit: credit > 0 ? credit : 0,
        category: cleanText(course.courseCategoryName || course.courseCategory || course.kclbmc),
        attribute: cleanText(course.coursePropertiesName || course.courseAttributeName || course.courseAttribute || ''),
        restriction: cleanText(course.restrictedCondition || course.xkxzsm || course.selectRestriction),
        status: cleanText(course.selectCourseStatusName || course.studyModeName),
        college: cleanText(course.collegeName || course.kkxsjc || ''),
        term: cleanText((course.id && course.id.executiveEducationPlanNumber) || planCode),
        planNumber: cleanText(course.programPlanNumber || ''),
      });
    });
  });
  return result;
}

export function parseSchoolCatalog(raw) {
  const data = parseJson(raw);
  const rows = Array.isArray(data) ? data : (data && (data.rwXarxkZlList || data.rwRxkZlList || data.xarxkList || data.xkList));
  const result = [];
  const seen = new Set();
  (Array.isArray(rows) ? rows : []).forEach((row) => {
    const code = cleanText(row.kch || row.courseNumber);
    if (!code) return;
    const sequence = cleanText(row.kxh || row.courseSequenceNumber || row.kxh1);
    const dedupe = code + '|' + sequence;
    if (seen.has(dedupe)) return;
    seen.add(dedupe);
    result.push({
      code,
      sequence,
      name: cleanText(row.kcm || row.courseName),
      credit: Number(row.xf) || 0,
      college: cleanText(row.kkxsjc || row.collegeName || row.departmentName),
      collegeCode: cleanText(row.kkxsh || row.collegeCode),
      restriction: cleanText(row.xkxzsm || row.restriction || row.restrictedCondition),
      category: cleanText(row.kclbmc || row.courseCategoryName),
      category2: cleanText(row.kclbmc2 || ''),
      term: cleanText(row.zxjxjhh || ''),
    });
  });
  return result;
}

export function parseStudentCollege(html) {
  const source = String(html || '');
  const name = source.match(/"xsm"\s*:\s*"([^"]+)"/);
  const code = source.match(/"xsh"\s*:\s*"(\d+)"/);
  return {
    code: code ? code[1] : '',
    name: name ? cleanText(name[1]) : '',
  };
}

export function normalizeCollegeName(name) {
  return String(name || '')
    .replace(/[（(][^）)]*[）)]/g, '')
    .replace(/\s+/g, '')
    .replace(/大学|学院|工程|系/g, '')
    .trim();
}

export function isBlankRestriction(value) {
  const normalized = String(value || '')
    .replace(/[\s;；,，。.、:：]/g, '')
    .trim();
  return normalized === '' || /^(?:无|无限制|暂无|不限|—|-)$/.test(normalized);
}

export function isActiveCourseStatus(status) {
  const text = cleanText(status);
  if (!text) return true;
  if (/退选|退课|未选|未抽中|落选|取消|作废/.test(text)) return false;
  return /置入|选中|抽中|正常|已选|修读|在修/.test(text);
}

function mergeMetadata(target, source) {
  if (!source) return;
  if (!target.name && source.name) target.name = source.name;
  if (!target.sequence && (source.sequence || source.seq)) target.sequence = source.sequence || source.seq;
  if (!target.credit && source.credit) target.credit = source.credit;
  if (!target.category && source.category) target.category = source.category;
  const attribute = source.attribute || source.attr;
  if (!target.attribute && attribute) target.attribute = attribute;
  if (!target.restriction && source.restriction) target.restriction = source.restriction;
  if (!target.college && source.college) target.college = source.college;
  if (!target.collegeCode && source.collegeCode) target.collegeCode = source.collegeCode;
  if (!target.term && source.term) target.term = source.term;
}

export function buildCourseUniverse({
  passedCourses = [],
  currentCourses = [],
  termCourses = [],
  catalog = [],
  planCode = '',
} = {}) {
  const byCode = new Map();
  const ensure = (code) => {
    if (!byCode.has(code)) {
      byCode.set(code, {
        code, sequence: '', name: '', credit: 0, passed: false, inProgress: false,
        category: '', attribute: '', restriction: '', college: '', collegeCode: '', term: '',
      });
    }
    return byCode.get(code);
  };

  termCourses.forEach((course) => {
    if (!course || !course.code) return;
    if (planCode && course.planNumber && String(course.planNumber) !== String(planCode)) return;
    mergeMetadata(ensure(course.code), course);
  });

  currentCourses.forEach((course) => {
    if (!course || !course.code) return;
    const record = ensure(course.code);
    mergeMetadata(record, course);
    if (isActiveCourseStatus(course.status) && !record.passed) record.inProgress = true;
  });

  passedCourses.forEach((course) => {
    if (!course || !course.code) return;
    const record = ensure(course.code);
    mergeMetadata(record, course);
    record.passed = true;
    record.inProgress = false;
  });

  const catalogByCodeSeq = new Map();
  const catalogByCode = new Map();
  (Array.isArray(catalog) ? catalog : []).forEach((entry) => {
    if (!entry || !entry.code) return;
    const key = entry.code + '|' + (entry.sequence || '');
    if (!catalogByCodeSeq.has(key)) catalogByCodeSeq.set(key, entry);
    if (!catalogByCode.has(entry.code)) catalogByCode.set(entry.code, entry);
  });
  byCode.forEach((record) => {
    const entry = catalogByCodeSeq.get(record.code + '|' + (record.sequence || '')) || catalogByCode.get(record.code);
    if (!entry) return;
    if (!record.college) {
      record.college = entry.college || '';
      record.collegeCode = entry.collegeCode || '';
    }
    if (!record.category2) record.category2 = entry.category2 || '';
  });

  return Array.from(byCode.values())
    .filter((course) => course.credit > 0)
    .sort((left, right) => (left.code || '').localeCompare(right.code || ''));
}
