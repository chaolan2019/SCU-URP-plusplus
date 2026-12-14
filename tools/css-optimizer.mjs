/**
 * @file CSS post-processing that preserves cascade order while merging adjacent equivalent rules.
 */

function findBlockEnd(source, openIndex) {
  let depth = 1;
  let parenDepth = 0;
  let quote = '';
  for (let index = openIndex + 1; index < source.length; index += 1) {
    const char = source[index];
    if (quote) {
      if (char === '\\') index += 1;
      else if (char === quote) quote = '';
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
      continue;
    }
    if (char === '(') parenDepth += 1;
    else if (char === ')') parenDepth = Math.max(0, parenDepth - 1);
    else if (parenDepth === 0 && char === '{') depth += 1;
    else if (parenDepth === 0 && char === '}') {
      depth -= 1;
      if (depth === 0) return index;
    }
  }
  return -1;
}

function findTopLevelDelimiter(source, start) {
  let parenDepth = 0;
  let bracketDepth = 0;
  let quote = '';
  for (let index = start; index < source.length; index += 1) {
    const char = source[index];
    if (quote) {
      if (char === '\\') index += 1;
      else if (char === quote) quote = '';
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
      continue;
    }
    if (char === '(') parenDepth += 1;
    else if (char === ')') parenDepth = Math.max(0, parenDepth - 1);
    else if (char === '[') bracketDepth += 1;
    else if (char === ']') bracketDepth = Math.max(0, bracketDepth - 1);
    else if (parenDepth === 0 && bracketDepth === 0 && (char === '{' || char === ';' || char === '}')) {
      return { index, char };
    }
  }
  return null;
}

function optimizeCssBlock(source) {
  let output = '';
  let cursor = 0;
  let pending = null;

  const flush = () => {
    if (!pending) return;
    output += `${pending.selector}{${pending.body}}`;
    pending = null;
  };

  while (cursor < source.length) {
    const delimiter = findTopLevelDelimiter(source, cursor);
    if (!delimiter) {
      flush();
      output += source.slice(cursor);
      break;
    }
    if (delimiter.char === ';' || delimiter.char === '}') {
      flush();
      output += source.slice(cursor, delimiter.index + 1);
      cursor = delimiter.index + 1;
      continue;
    }

    const selector = source.slice(cursor, delimiter.index).trim();
    const closeIndex = findBlockEnd(source, delimiter.index);
    if (closeIndex < 0) {
      flush();
      output += source.slice(cursor);
      break;
    }
    const body = source.slice(delimiter.index + 1, closeIndex);
    const isAtRule = selector.startsWith('@');
    const optimizedBody = isAtRule && !/^@(keyframes|-[\w-]+-keyframes)\b/i.test(selector)
      ? optimizeCssBlock(body)
      : body;

    // 未识别的厂商伪元素会使整个选择器列表失效，必须保留独立规则。
    if (isAtRule || /::?-(?:webkit|moz|ms|o)-/i.test(selector) || optimizedBody.includes('{')) {
      flush();
      output += `${selector}{${optimizedBody}}`;
    } else if (pending && pending.body === optimizedBody) {
      pending.selector += `,${selector}`;
    } else {
      flush();
      pending = { selector, body: optimizedBody };
    }
    cursor = closeIndex + 1;
  }
  flush();
  return output;
}

export function mergeAdjacentCssRules(css) {
  return optimizeCssBlock(String(css));
}
