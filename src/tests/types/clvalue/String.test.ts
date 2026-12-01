import { expect } from 'vitest';
import { CLValueString, CLValueParser, CLValue } from '../../../types';
import { fromBytesString } from '../../../types/ByteConverters';

describe('CLString', () => {
  it('CLString value() should return proper value', () => {
    const str = new CLValueString('ABC');
    expect(str.toString()).to.be.eq('ABC');
  });

  it('toBytes() / fromBytes()', () => {
    const str = CLValue.newCLString('ABC');
    const bytes = str.bytes();
    const parsed = CLValueParser.fromBytesByType(bytes, str.type);
    expect(parsed.result).to.be.deep.eq(str);
  });

  it('toJSON() / fromJSON()', () => {
    const str = CLValue.newCLString('ABC-DEF');
    const json = CLValueParser.toJSON(str);
    const fromJSON = CLValueParser.fromJSON(json);
    const expectedJson = JSON.parse(
      '{"bytes":"070000004142432d444546","cl_type":"String"}'
    );

    expect(json).to.be.deep.eq(expectedJson);
    expect(fromJSON).to.be.deep.eq(str);
  });

  it('rejects invalid UTF-8 in the payload', () => {
    const bytes = CLValueParser.toBytesWithType(CLValue.newCLString('a'));
    const idx = bytes.indexOf(0x61);
    const bad = Uint8Array.from(bytes);
    bad[idx] = 0xff;
    expect(() => CLValueParser.fromBytesWithType(bad)).toThrow(
      'Invalid UTF-8 string'
    );
  });

  it('fromBytesString keeps a leading BOM', () => {
    expect(fromBytesString(Uint8Array.of(0xef, 0xbb, 0xbf, 0x78))).toBe(
      '\uFEFFx'
    );
  });

  const hex = (b: Uint8Array) => Buffer.from(b).toString('hex');

  it.each([
    ['é', '02000000c3a9'],
    ['😀', '04000000f09f9880'],
    ['ABC-DEF', '070000004142432d444546'],
    ['', '00000000']
  ])('bytes() of %j prefixes the UTF-8 byte length', (value, expected) => {
    expect(hex(CLValue.newCLString(value).bytes())).toBe(expected);
  });

  it('round-trips a non-ASCII string', () => {
    const bytes = CLValueParser.toBytesWithType(CLValue.newCLString('é😀x'));
    const parsed = CLValueParser.fromBytesWithType(bytes);
    expect(parsed.result.toString()).toBe('é😀x');
    expect(parsed.bytes.length).toBe(0);
  });

  it('re-encodes a String-keyed Map to the bytes it was parsed from', () => {
    const bytes = '010000000c000000c3a9c3a9c3a9c3a9057f7f7f0105';
    const value = CLValueParser.fromJSON({
      cl_type: { Map: { key: 'String', value: 'U512' } },
      bytes
    } as any);
    expect(hex(value.bytes())).toBe(bytes);
  });
});
