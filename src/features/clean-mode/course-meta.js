/**
 * @file 从教务课表 JSON 的原始课程对象里提取「课程详情」字段。
 * 站点字段名在不同模块/学期会漂移，这里按优先级逐个取，取到即止；
 * 纯函数，不依赖 DOM，便于单测与缓存。
 */

function pick(...values) {
  for (let i = 0; i < values.length; i += 1) {
    // 只接受字符串：站点把枚举值给成数字时宁可空着，也不要把「42」当考试类型展示
    if (typeof values[i] !== 'string') continue;
    const value = values[i].trim();
    if (value) return value;
  }
  return '';
}

function pickByPattern(source, pattern) {
  if (!source || typeof source !== 'object') return '';
  for (const key of Object.keys(source)) {
    if (!pattern.test(key)) continue;
    const value = source[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  return '';
}

/**
 * @param {object} course 站点 xkxx 包里的课程对象
 * @returns {{code:string,sequence:string,credit:number,attribute:string,category:string,examType:string}}
 */
export function courseMetaFromRaw(course) {
  const c = course || {};
  const id = (c.id && typeof c.id === 'object') ? c.id : {};
  const creditValue = c.unit != null ? c.unit : (c.credit != null ? c.credit : c.xf);
  const credit = Number(creditValue) || 0;
  return {
    code: pick(id.coureNumber, id.courseNumber, c.zkch, c.courseNumber, c.kch),
    sequence: pick(id.coureSequenceNumber, id.courseSequenceNumber, c.zkxh, c.courseSequenceNumber, c.kxh),
    credit: credit > 0 ? credit : 0,
    attribute: pick(c.coursePropertiesName, c.coursePropertyName, c.courseAttribute, c.kcsxmc),
    category: pick(c.courseCategoryName, c.courseCategory, c.kclbmc),
    examType: pick(c.examTypeName, c.examType, c.examMethodName, c.kslxmc) || pickByPattern(c, /^exam/i),
    status: pick(c.selectCourseStatusName, c.studyModeName, c.xkztmc),
    studyMode: pick(c.studyModeName, c.studyMode, c.xdfs),
    restriction: pick(c.restrictedCondition, c.selectRestriction, c.xkxzsm),
    college: pick(c.kkxsjc, c.collegeName, c.courseCollegeName, c.departmentName),
  };
}

/** 详情面板要展示的字段（顺序固定，空值自动省略） */
export function courseMetaRows(meta) {
  const m = meta || {};
  const credit = Number(m.credit) || 0;
  const rows = [
    ['课程号', m.code],
    ['课序号', m.sequence],
    ['学分', credit > 0 ? credit + ' 分' : ''],
    ['课程属性', m.attribute],
    ['课程类别', m.category],
    ['考试类型', m.examType],
  ];
  return rows.filter((row) => !!row[1]);
}
