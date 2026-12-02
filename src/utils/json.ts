const NUMBER_TOKEN = /^-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?$/;

function isNumberChar(c: number): boolean {
  return (
    (c >= 0x30 && c <= 0x39) ||
    c === 0x2e ||
    c === 0x65 ||
    c === 0x45 ||
    c === 0x2b ||
    c === 0x2d
  );
}

/**
 * `JSON.parse` that never rounds an integer: any number literal whose value is an
 * integer outside the safe range (`9007199254740993`, `1e300`, `1.0e19`) or overflows
 * to `Infinity` becomes its raw token text. Uses no reviver `context.source`, which Hermes and older Safari lack.
 */
export function parseJsonLossless(text: string): any {
  let out = '';
  let last = 0;
  let inString = false;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (inString) {
      if (c === 0x5c) i++;
      else if (c === 0x22) inString = false;
      continue;
    }
    if (c === 0x22) {
      inString = true;
      continue;
    }
    if (c === 0x2d || (c >= 0x30 && c <= 0x39)) {
      let j = i + 1;
      while (j < text.length && isNumberChar(text.charCodeAt(j))) j++;
      const token = text.slice(i, j);
      const value = Number(token);
      if (
        !Number.isSafeInteger(value) &&
        (Number.isInteger(value) || !Number.isFinite(value)) &&
        NUMBER_TOKEN.test(token)
      ) {
        out += text.slice(last, i) + '"' + token + '"';
        last = j;
      }
      i = j - 1;
    }
  }
  return JSON.parse(last === 0 ? text : out + text.slice(last));
}
