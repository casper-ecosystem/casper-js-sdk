import { expect } from 'vitest';

import { HexBytes } from '../../types';

describe('HexBytes', () => {
  it('fromHex() round-trips valid hex', () => {
    const hb = HexBytes.fromHex('00ff');

    expect(Array.from(hb.bytes)).to.deep.equal([0, 255]);
    expect(hb.toHex()).to.equal('00ff');
  });

  it('fromHex() accepts the empty string', () => {
    expect(HexBytes.fromHex('').bytes).to.have.length(0);
  });

  it.each(['zz11', 'abc'])('fromHex() and fromJSON() reject %j', input => {
    expect(() => HexBytes.fromHex(input)).to.throw('Invalid hex string');
    expect(() => HexBytes.fromJSON(input)).to.throw('Invalid hex string');
  });
});
