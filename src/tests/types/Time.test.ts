import { expect } from 'vitest';

import { Duration } from '../../types';

describe('Duration.parseDurationString', () => {
  it('sums every unit-suffixed component', () => {
    expect(Duration.parseDurationString('1d 2h 3m 4s')).toBe(
      86400000 + 2 * 3600000 + 3 * 60000 + 4 * 1000
    );
    expect(Duration.parseDurationString('30m')).toBe(30 * 60000);
  });

  it('skips digit runs without a unit', () => {
    expect(Duration.parseDurationString('123x 5m')).toBe(5 * 60000);
  });

  it('throws when no component has a unit', () => {
    expect(() => Duration.parseDurationString('12345')).toThrow(
      'Invalid duration format'
    );
  });

  it('rejects a long unit-less digit run in linear time', () => {
    const start = Date.now();
    expect(() => Duration.parseDurationString('9'.repeat(50_000))).toThrow(
      'Invalid duration format'
    );
    expect(Date.now() - start).toBeLessThan(1000);
  });

  it('reads the ms unit as milliseconds', () => {
    expect(Duration.parseDurationString('500ms')).toBe(500);
    expect(Duration.parseDurationString('1s 250ms')).toBe(1250);
  });

  it('rejects a fractional number that has a unit', () => {
    expect(() => Duration.parseDurationString('1.5h')).toThrow(
      'Invalid duration format'
    );
  });

  it('rejects a fraction without an integer part', () => {
    for (const input of ['.5h', 'x.5h', '1h .5m']) {
      expect(() => Duration.parseDurationString(input)).toThrow(
        'Invalid duration format'
      );
    }
  });

  it('still skips a fractional run without a known unit', () => {
    expect(Duration.parseDurationString('1.5x 5m')).toBe(5 * 60000);
  });

  it('matches dotted digit runs in linear time', () => {
    const start = Date.now();
    expect(Duration.parseDurationString('1.'.repeat(50_000) + '5m')).toBe(
      300000
    );
    expect(Date.now() - start).toBeLessThan(1000);
  });

  it('matches a long digit run before ms in linear time', () => {
    const start = Date.now();
    expect(Duration.parseDurationString('1' + '0'.repeat(50_000) + 'ms')).toBe(
      Infinity
    );
    expect(Date.now() - start).toBeLessThan(1000);
  });
});

describe('Duration.toDurationString', () => {
  it('formats a duration under a day', () => {
    expect(new Duration(3723000).toDurationString()).toBe('01:02:03');
  });

  it('does not wrap at 24 hours', () => {
    expect(new Duration(86400000).toDurationString()).toBe('24:00:00');
    expect(new Duration(90000000).toDurationString()).toBe('25:00:00');
    expect(new Duration(360000000).toDurationString()).toBe('100:00:00');
  });

  it('drops the sub-second remainder', () => {
    expect(new Duration(1999).toDurationString()).toBe('00:00:01');
  });
});
