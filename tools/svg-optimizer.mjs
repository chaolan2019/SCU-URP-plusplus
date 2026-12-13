/**
 * @file Minify static SVG template whitespace while preserving quoted attributes.
 */
export function minifySvgTemplate(source) {
  const input = String(source);
  let output = '';
  let quote = '';
  let pendingSpace = false;

  for (let index = 0; index < input.length; index += 1) {
    const char = input[index];
    if (quote) {
      output += char;
      if (char === '\\' && index + 1 < input.length) output += input[++index];
      else if (char === quote) quote = '';
      continue;
    }
    if (char === '"' || char === "'") {
      if (pendingSpace && output && !output.endsWith('>')) output += ' ';
      pendingSpace = false;
      quote = char;
      output += char;
      continue;
    }
    if (/\s/.test(char)) {
      pendingSpace = true;
      continue;
    }
    if (pendingSpace && output && char !== '>' && !output.endsWith('>')) output += ' ';
    pendingSpace = false;
    output += char;
  }
  return output.trim();
}
