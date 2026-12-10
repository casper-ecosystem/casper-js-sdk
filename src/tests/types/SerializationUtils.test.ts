import { describe, it, expect } from 'vitest';

import { CLValueUInt512 } from '../../types';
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
