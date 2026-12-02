import { describe, it, expect } from 'vitest';
import { parseJsonLossless } from '../../utils/json';

describe('parseJsonLossless', () => {
  it('keeps a safe int as a number', () => {
    expect(parseJsonLossless('{"a":9007199254740991}')).toEqual({
      a: 9007199254740991
    });
  });

  it('quotes an unsafe int', () => {
    expect(parseJsonLossless('{"a":9007199254740993}')).toEqual({
      a: '9007199254740993'
    });
  });

  it('quotes a negative unsafe int', () => {
    expect(parseJsonLossless('[-9007199254740993]')).toEqual([
      '-9007199254740993'
    ]);
  });

  it('quotes u64 max', () => {
    expect(parseJsonLossless('{"id":18446744073709551615}')).toEqual({
      id: '18446744073709551615'
    });
  });

  it('leaves decimals and exponents to JSON.parse', () => {
    const text = '[1.5, 1e300, 12345678901234567890.0]';
    expect(parseJsonLossless(text)).toEqual(JSON.parse(text));
  });

  it('leaves digits inside strings unchanged', () => {
    const text = '{"k":"9007199254740993","s":"a\\"9007199254740993"}';
    expect(parseJsonLossless(text)).toEqual({
      k: '9007199254740993',
      s: 'a"9007199254740993'
    });
  });

  it('leaves digits in keys unchanged', () => {
    expect(parseJsonLossless('{"9007199254740993":1}')).toEqual({
      '9007199254740993': 1
    });
  });

  it('quotes nested values in arrays', () => {
    expect(parseJsonLossless('{"a":[{"b":9007199254740993}]}')).toEqual({
      a: [{ b: '9007199254740993' }]
    });
  });

  it('handles whitespace', () => {
    expect(parseJsonLossless('{ "a" : 9007199254740993 }')).toEqual({
      a: '9007199254740993'
    });
  });

  it('throws SyntaxError on invalid JSON', () => {
    expect(() => parseJsonLossless('{"a":}')).toThrow(SyntaxError);
  });

  it('does not repair leading-zero integer literals', () => {
    expect(() => parseJsonLossless('{"a":012345678901234567890}')).toThrow(
      SyntaxError
    );
    expect(() => parseJsonLossless('{"a":-012345678901234567890}')).toThrow(
      SyntaxError
    );
  });

  it('deep-equals JSON.parse when there are no unsafe ints', () => {
    const text =
      '{"a":[1,-2,3.5,1e5,"x\\\\",true,null,{"b":9007199254740991}],"c":"\\\\\\"1"}';
    expect(parseJsonLossless(text)).toEqual(JSON.parse(text));
  });

  it('parses 5 MB of honest JSON in linear time', () => {
    const items: unknown[] = [];
    let size = 0;
    let seed = 1;
    const rnd = () => {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      return seed;
    };
    while (size < 5 * 1024 * 1024) {
      const item = {
        n: rnd(),
        f: rnd() / 7,
        s: 'str"\\' + rnd(),
        a: [rnd(), -rnd(), true, null]
      };
      size += JSON.stringify(item).length + 1;
      items.push(item);
    }
    const text = JSON.stringify(items);
    const start = Date.now();
    const parsed = parseJsonLossless(text);
    expect(Date.now() - start).toBeLessThan(1000);
    expect(parsed).toEqual(JSON.parse(text));
  });
});
