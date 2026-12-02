import { expect } from 'vitest';

import { FutureEraScheduling, TransactionScheduling } from '../../types';

describe('TransactionScheduling', () => {
  it('round-trips Standard JSON', () => {
    expect(TransactionScheduling.fromJSON('Standard').toJSON()).toBe(
      'Standard'
    );
  });

  it('round-trips FutureEra through bytes', () => {
    const s = TransactionScheduling.fromJSON({ FutureEra: 5 });
    expect(TransactionScheduling.fromBytes(s.toBytes()).futureEra!.eraID).toBe(
      5
    );
  });

  it('round-trips FutureTimestamp through JSON and bytes', () => {
    const input = { FutureTimestamp: '2026-01-01T00:00:00.000Z' };
    const s = TransactionScheduling.fromJSON(input);
    expect(s.toJSON()).toEqual(input);
    expect(
      TransactionScheduling.fromBytes(
        s.toBytes()
      ).futureTimestamp!.timestamp.date.toISOString()
    ).toBe(input.FutureTimestamp);
  });

  it('rejects two scheduling keys', () => {
    expect(() =>
      TransactionScheduling.fromJSON({
        FutureEra: 5,
        FutureTimestamp: '2026-01-01T00:00:00.000Z'
      })
    ).toThrow(/exactly one variant/);
  });

  it.each([[{}], ['Foo']])('rejects %j', json => {
    expect(() => TransactionScheduling.fromJSON(json)).toThrow(
      /exactly one variant/
    );
  });

  it('rejects a null FutureEra', () => {
    expect(() => TransactionScheduling.fromJSON({ FutureEra: null })).toThrow(
      /exactly one variant/
    );
  });

  it.each([['5'], [-1], [1.5], [2 ** 53]])('rejects FutureEra %j', value => {
    expect(() => TransactionScheduling.fromJSON({ FutureEra: value })).toThrow(
      /FutureEra must be a non-negative safe integer/
    );
  });

  it.each([
    [null],
    [123],
    ['garbage'],
    [{}],
    ['1'],
    ['2026-02-30T00:00:00.000Z'],
    ['2026-01-01'],
    ['2026-01-01T00:00:00.000+01:00'],
    ['Thu, 01 Jan 2026 00:00:00 GMT']
  ])('rejects FutureTimestamp %j', value => {
    expect(() =>
      TransactionScheduling.fromJSON({ FutureTimestamp: value })
    ).toThrow(/FutureTimestamp must be an ISO 8601 string/);
  });

  it('toBytes throws when two are set in code', () => {
    const s = new TransactionScheduling({}, new FutureEraScheduling(1));
    expect(() => s.toBytes()).toThrow(/exactly one variant/);
  });
});
