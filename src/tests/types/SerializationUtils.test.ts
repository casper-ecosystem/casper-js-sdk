import { describe, it, expect } from 'vitest';

import {
  CLValueUInt512,
  Duration,
  dehumanizerTTL,
  humanizerTTL
} from '../../types';
import { deserializeRewards } from '../../types/SerializationUtils';

describe('deserializeRewards', () => {
  const v1 =
    '01197f6b23e16c8532c6abc838facd5ea789be0c76b2920334039bfa8b3d368d61';
  const v2 =
    '01d829cbfb66b2b11ef8d8feb6d3f2155789fc22f407bb57f89b05f6ba4b9ae070';
  const asStrings = (m: Map<string, CLValueUInt512[]>, k: string) =>
    m.get(k)?.map(r => r.toString());

  it('reads the node object form', () => {
    const m = deserializeRewards({
      [v1]: ['45900966383797', '39983420194'],
      [v2]: ['1']
    });
    expect(m.size).to.equal(2);
    expect(asStrings(m, v1)).to.deep.equal(['45900966383797', '39983420194']);
  });

  it('reads the array-of-pairs form', () => {
    const m = deserializeRewards([[v1, ['1000000000', '2000000000']]]);
    expect(m.size).to.equal(1);
    expect(asStrings(m, v1)).to.deep.equal(['1000000000', '2000000000']);
  });

  it('reads empty object and empty array as an empty map', () => {
    expect(deserializeRewards({}).size).to.equal(0);
    expect(deserializeRewards([]).size).to.equal(0);
  });

  it.each([['abc'], [null], [[[v1]]], [{ [v1]: '100' }], [{ zz: ['1'] }]])(
    'rejects %j',
    input => {
      expect(() => deserializeRewards(input)).to.throw(/Invalid rewards/);
    }
  );

  it('rejects a duplicate key in the array form', () => {
    expect(() =>
      deserializeRewards([
        [v1, ['1']],
        [v1, ['2']]
      ])
    ).to.throw('Duplicate key exists.');
  });

  it('rejects the same key written in a different hex case', () => {
    expect(() =>
      deserializeRewards({ [v1]: ['1'], [v1.toUpperCase()]: ['2'] })
    ).to.throw('Duplicate key exists.');
  });
});

describe('humanizerTTL', () => {
  it('keeps the existing formats', () => {
    expect(humanizerTTL(1800000)).to.equal('30m');
    expect(humanizerTTL(2700000)).to.equal('45m');
    expect(humanizerTTL(3600000)).to.equal('1h');
    expect(humanizerTTL(5400000)).to.equal('1h 30m');
    expect(humanizerTTL(86400000)).to.equal('1day');
    expect(humanizerTTL(86103000)).to.equal('23h 55m 3s');
  });

  it('formats zero', () => {
    expect(humanizerTTL(0)).to.equal('0s');
  });

  it('keeps the milliseconds remainder', () => {
    expect(humanizerTTL(1001)).to.equal('1s 1ms');
  });

  it('pluralises days', () => {
    expect(humanizerTTL(172800000)).to.equal('2days');
    expect(humanizerTTL(691200000)).to.equal('8days');
  });

  it('splits months and years', () => {
    expect(humanizerTTL(2678400000)).to.equal('1month 13h 26m 24s');
    expect(humanizerTTL(31557600000)).to.equal('1year');
  });

  it('rejects invalid numbers', () => {
    for (const v of [1.5, -1, NaN]) {
      expect(() => humanizerTTL(v)).to.throw('Invalid TTL');
    }
  });
});

describe('dehumanizerTTL', () => {
  it('parses the existing formats', () => {
    expect(dehumanizerTTL('30m')).to.equal(1800000);
    expect(dehumanizerTTL('45m')).to.equal(2700000);
    expect(dehumanizerTTL('1h')).to.equal(3600000);
    expect(dehumanizerTTL('1h 30m')).to.equal(5400000);
    expect(dehumanizerTTL('1day')).to.equal(86400000);
    expect(dehumanizerTTL('23h 55m 3s')).to.equal(86103000);
  });

  it('parses the plural form the node prints', () => {
    expect(dehumanizerTTL('2days')).to.equal(172800000);
  });

  it('parses items without a separator', () => {
    expect(dehumanizerTTL('1h30m')).to.equal(5400000);
  });

  it('allows whitespace before the unit and around the string', () => {
    expect(dehumanizerTTL(' 20 min 5s ')).to.equal(1205000);
  });

  it('allows whitespace inside a number, as the node does', () => {
    expect(dehumanizerTTL('1 2s')).to.equal(12000);
    expect(dehumanizerTTL('1 000ms')).to.equal(1000);
    expect(dehumanizerTTL('1 0 m 5s')).to.equal(605000);
  });

  it('accepts long unit names', () => {
    expect(dehumanizerTTL('1hour')).to.equal(3600000);
    expect(dehumanizerTTL('7hrs')).to.equal(25200000);
    expect(dehumanizerTTL('12mins')).to.equal(720000);
    expect(dehumanizerTTL('50seconds')).to.equal(50000);
    expect(dehumanizerTTL('31msec')).to.equal(31);
    expect(dehumanizerTTL('31millis')).to.equal(31);
  });

  it('accepts weeks, months and years', () => {
    expect(dehumanizerTTL('1week')).to.equal(604800000);
    expect(dehumanizerTTL('1month')).to.equal(2630016000);
    expect(dehumanizerTTL('12M')).to.equal(31560192000);
    expect(dehumanizerTTL('1year')).to.equal(31557600000);
    expect(dehumanizerTTL('17y')).to.equal(536479200000);
  });

  it('is case sensitive', () => {
    expect(dehumanizerTTL('1M')).to.equal(2630016000);
    expect(dehumanizerTTL('1m')).to.equal(60000);
  });

  it('round-trips with humanizerTTL', () => {
    for (const x of [
      0,
      1,
      999,
      1001,
      60001,
      86103000,
      172800000,
      2678400000,
      31557600000 + 1
    ]) {
      expect(dehumanizerTTL(humanizerTTL(x))).to.equal(x);
    }
  });

  it('round-trips through Duration JSON', () => {
    expect(Duration.fromJSON(new Duration(1001).toJSON()).duration).to.equal(
      1001
    );
  });

  it('rejects empty and blank input', () => {
    for (const v of ['', '   ']) {
      expect(() => dehumanizerTTL(v)).to.throw('Invalid TTL');
    }
  });

  it('rejects a number without a unit', () => {
    for (const v of ['123', '10m 1']) {
      expect(() => dehumanizerTTL(v)).to.throw('Invalid TTL');
    }
  });

  it('rejects unknown and sub-millisecond units', () => {
    for (const v of ['10nights', '5us', '5ns', '1constructor', '1toString']) {
      expect(() => dehumanizerTTL(v)).to.throw('Invalid TTL');
    }
  });

  it('rejects signs, hex and exponents', () => {
    for (const v of ['-30m', '0x10s', '1e9s']) {
      expect(() => dehumanizerTTL(v)).to.throw('Invalid TTL');
    }
  });

  it('reads the fractional seconds 5.x wrote', () => {
    expect(dehumanizerTTL('1.5s')).to.equal(1500);
    expect(dehumanizerTTL('30m 0.001s')).to.equal(1800001);
    expect(dehumanizerTTL('2h 30m 15.25s')).to.equal(9015250);
    expect(dehumanizerTTL('0.5s')).to.equal(500);
  });

  it('resolves a fraction exactly', () => {
    expect(dehumanizerTTL('1.001s')).to.equal(1001);
  });

  it('reads a fraction on any unit', () => {
    expect(dehumanizerTTL('1.5h')).to.equal(5400000);
    expect(dehumanizerTTL('1.5m')).to.equal(90000);
  });

  it('resolves a long fraction on a large unit exactly', () => {
    expect(dehumanizerTTL('1.75825125y')).to.equal(55486189647);
  });

  it('rejects a long fraction on a large unit that is not whole milliseconds', () => {
    expect(() => dehumanizerTTL('1.000000001y')).to.throw(
      'Invalid TTL: "1.000000001y"'
    );
  });

  it('rejects a fraction that is not a whole number of milliseconds', () => {
    for (const v of ['1.0005s', '1.5ms', '1.0000000000s']) {
      expect(() => dehumanizerTTL(v)).to.throw(
        `Invalid TTL: ${JSON.stringify(v)}`
      );
    }
  });

  it('rejects a malformed fraction', () => {
    for (const v of ['.5s', '1.s', '1.5', '1 .5s', '1. 5s', '1.5.5s']) {
      expect(() => dehumanizerTTL(v)).to.throw(
        `Invalid TTL: ${JSON.stringify(v)}`
      );
    }
  });

  it('reads a fractional TTL through Duration', () => {
    expect(Duration.fromJSON('1.5s').toMilliseconds()).to.equal(1500);
  });

  it('rejects values beyond the safe integer range', () => {
    expect(() => dehumanizerTTL('9007199254740992ms')).to.throw('Invalid TTL');
  });

  it('runs in linear time on hostile input', () => {
    for (const v of ['1'.repeat(200_000), '1s '.repeat(100_000) + 'x']) {
      const start = Date.now();
      expect(() => dehumanizerTTL(v)).to.throw();
      expect(Date.now() - start).to.be.lessThan(1000);
    }
  });
});
