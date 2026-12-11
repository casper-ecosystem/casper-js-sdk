import { expect } from 'vitest';

import * as sdk from '../../../index';
import { decodeHexExact, stripPrefix } from '../../../types/key/strict';

describe('decodeHexExact', () => {
  it('decodes exact hex of either case', () => {
    expect(decodeHexExact('0aFf', 2, 'X')).toEqual(
      Uint8Array.from([0x0a, 0xff])
    );
  });

  it('rejects a bad character', () => {
    expect(() => decodeHexExact('0z', 1, 'X')).toThrow(/^X:/);
  });

  it('rejects short and long input', () => {
    expect(() => decodeHexExact('0a', 2, 'X')).toThrow(/^X:/);
    expect(() => decodeHexExact('0a0b0c', 2, 'X')).toThrow(/^X:/);
  });

  it('rejects odd length', () => {
    expect(() => decodeHexExact('0a0', 2, 'X')).toThrow(/^X:/);
  });

  it('rejects whitespace and sign characters of matching length', () => {
    expect(() => decodeHexExact(' 0a0', 2, 'X')).toThrow(/^X:/);
    expect(() => decodeHexExact(' 0', 1, 'X')).toThrow(/^X:/);
    expect(() => decodeHexExact('+0a0', 2, 'X')).toThrow(/^X:/);
    expect(() => decodeHexExact('+a', 1, 'X')).toThrow(/^X:/);
  });
});

describe('stripPrefix', () => {
  it('removes a prefix at the start', () => {
    expect(stripPrefix('hash-ab', 'hash-')).toBe('ab');
  });

  it('leaves a prefix found elsewhere', () => {
    expect(stripPrefix('abhash-cd', 'hash-')).toBe('abhash-cd');
  });

  it('leaves input without the prefix', () => {
    expect(stripPrefix('ab', 'hash-')).toBe('ab');
  });
});

describe('strict helpers visibility', () => {
  it('are not exported from the public entry point', () => {
    expect(Object.keys(sdk)).not.toContain('decodeHexExact');
    expect(Object.keys(sdk)).not.toContain('stripPrefix');
  });
});
