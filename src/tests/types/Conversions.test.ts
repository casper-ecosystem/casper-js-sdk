import { expect } from 'vitest';

import { Conversions } from '../../types';

describe('Conversions', () => {
  it('should convert CSPR to motes correctly', function () {
    const bal1 = Conversions.csprToMotes(1).toString();
    const bal2 = Conversions.csprToMotes('123400047000').toString();
    const bal3 = Conversions.csprToMotes(
      '1000000040234023040234023040234023042040230420402000000.4022'
    ).toString();
    const bal4 = Conversions.csprToMotes('0').toString();
    const bal5 = Conversions.csprToMotes('0.111').toString();
    const bal6 = Conversions.csprToMotes('0.000000001').toString();

    expect(bal1).to.deep.equal('1000000000');
    expect(bal2).to.deep.equal('123400047000000000000');
    expect(bal3).to.deep.equal(
      '1000000040234023040234023040234023042040230420402000000402200000'
    );
    expect(bal4).to.deep.equal('0');
    expect(bal5).to.deep.equal('111000000');
    expect(bal6).to.deep.equal('1');
    expect(() => Conversions.csprToMotes('-100')).to.throw(
      'Invalid input: cspr must be a string representing a valid positive number.'
    );
    expect(() => Conversions.csprToMotes('100,3')).to.throw(
      'Invalid input: cspr must be a string representing a valid positive number.'
    );
    expect(() => Conversions.csprToMotes('abc')).to.throw(
      'Invalid input: cspr must be a string representing a valid positive number.'
    );
    expect(() => Conversions.csprToMotes('34.34.34')).to.throw(
      'Invalid input: cspr must be a string representing a valid positive number.'
    );
  });

  it('should convert motes to CSPR correctly', function () {
    const bal1 = Conversions.motesToCSPR('1');
    const bal2 = Conversions.motesToCSPR('123400047000');
    const bal3 = Conversions.motesToCSPR(
      '1000000040234023040234023040234023042040230420402000000'
    );
    const bal4 = Conversions.motesToCSPR('0');
    const bal5 = Conversions.motesToCSPR('100000000000');

    expect(bal1).to.deep.equal('0.000000001');
    expect(bal2).to.deep.equal('123.400047');
    expect(bal3).to.deep.equal(
      '1000000040234023040234023040234023042040230420.402'
    );
    expect(bal4).to.deep.equal('0');
    expect(bal5).to.deep.equal('100');
    expect(() => Conversions.motesToCSPR('-100')).to.throw(
      'Motes cannot be negative number'
    );
  });
});

describe('Conversions CSPR/motes edge cases', () => {
  const invalid =
    'Invalid input: cspr must be a string representing a valid positive number.';

  it('converts exactly 1 CSPR and trims fraction zeros', () => {
    expect(Conversions.motesToCSPR('1000000000')).toBe('1');
    expect(Conversions.motesToCSPR('1500000000')).toBe('1.5');
  });

  it('trims a long run of zeros in linear time', () => {
    const start = Date.now();
    const result = Conversions.motesToCSPR('1' + '0'.repeat(40_000));
    expect(Date.now() - start).toBeLessThan(1000);
    expect(result).toBe('1' + '0'.repeat(39_991));
  });

  it('rejects precision below one mote', () => {
    expect(() => Conversions.csprToMotes('0.000000000001')).toThrow(
      'more than 9 decimal places'
    );
  });

  it('accepts trailing zeros past 9 decimals', () => {
    expect(Conversions.csprToMotes('1.0000000010').toString()).toBe(
      '1000000001'
    );
  });

  it('rejects number input with an exponent', () => {
    expect(() => Conversions.csprToMotes(1e-7)).toThrow(invalid);
    expect(() => Conversions.csprToMotes(1e21)).toThrow(invalid);
  });

  it('rejects non-finite and negative numbers', () => {
    expect(() => Conversions.csprToMotes(NaN)).toThrow(invalid);
    expect(() => Conversions.csprToMotes(Infinity)).toThrow(invalid);
    expect(() => Conversions.csprToMotes(-1)).toThrow(invalid);
  });

  it('rejects float noise', () => {
    expect(() => Conversions.csprToMotes(0.1 + 0.2)).toThrow(
      'more than 9 decimal places'
    );
  });

  it('converts a plain number', () => {
    expect(Conversions.csprToMotes(2.5).toString()).toBe('2500000000');
  });
});

describe('Conversions.decodeBase16', () => {
  it('decodes lowercase, uppercase and empty hex', () => {
    expect(Array.from(Conversions.decodeBase16('48656c6c6f'))).toEqual([
      72, 101, 108, 108, 111
    ]);
    expect(Array.from(Conversions.decodeBase16('48656C6c6F'))).toEqual([
      72, 101, 108, 108, 111
    ]);
    expect(Conversions.decodeBase16('')).toHaveLength(0);
  });

  it.each(['05zz', '1g', 'abc', '0x12', 'ab cd', 'ab cd ', 'abcd\n\n'])(
    'rejects %j',
    input => {
      expect(() => Conversions.decodeBase16(input)).toThrow(
        'Invalid hex string'
      );
    }
  );

  // Both parities: odd length stops at the length check, even length reaches the regex.
  it.each([
    ['odd', 'a'.repeat(1_000_001)],
    ['even', 'a'.repeat(1_000_000) + 'g!']
  ])('rejects a long %s-length string in linear time', (_, input) => {
    const start = Date.now();
    expect(() => Conversions.decodeBase16(input)).toThrow('Invalid hex string');
    expect(Date.now() - start).toBeLessThan(1000);
  });
});

describe('Conversions.decodeBase64', () => {
  it('decodes canonical padded base64 and the empty string', () => {
    expect(Array.from(Conversions.decodeBase64('SGVsbG8='))).toEqual([
      72, 101, 108, 108, 111
    ]);
    expect(Conversions.decodeBase64('')).toHaveLength(0);
  });

  it.each(['SGV*bG8=', 'SGVsbG8', '-_8=', 'SGVsbG9=', 'SGVs\nbG8='])(
    'rejects %j',
    input => {
      expect(() => Conversions.decodeBase64(input)).toThrow(
        'Invalid base64 string'
      );
    }
  );

  it('rejects a long malformed string in linear time', () => {
    const start = Date.now();
    expect(() => Conversions.decodeBase64('A'.repeat(1_000_001))).toThrow(
      'Invalid base64 string'
    );
    expect(Date.now() - start).toBeLessThan(1000);
  });
});
