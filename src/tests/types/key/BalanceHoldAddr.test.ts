import { expect } from 'vitest';

import { TypedJSON } from 'typedjson';

import { BalanceHoldAddr, Hold, Key } from '../../../types';

const purseAddr = Uint8Array.from(Array(32).fill(0xab));
const blockTime = new Date(1700000000000);

describe('BalanceHoldAddr', () => {
  it('Gas: toBytes() / fromBytes() round-trips', () => {
    const addr = new BalanceHoldAddr(new Hold(purseAddr, blockTime), undefined);
    const { result } = BalanceHoldAddr.fromBytes(addr.toBytes());

    expect(result.gas).to.not.be.undefined;
    expect(result.processing).to.be.undefined;
    expect(result.gas?.purseAddr).to.deep.equal(purseAddr);
    expect(result.gas?.blockTime.getTime()).to.equal(blockTime.getTime());
  });

  it('Processing: toBytes() / fromBytes() round-trips', () => {
    const addr = new BalanceHoldAddr(undefined, new Hold(purseAddr, blockTime));
    const { result } = BalanceHoldAddr.fromBytes(addr.toBytes());

    expect(result.processing).to.not.be.undefined;
    expect(result.gas).to.be.undefined;
    expect(result.processing?.purseAddr).to.deep.equal(purseAddr);
  });

  it('rejects an unrecognized tag byte', () => {
    const bytes = new Uint8Array(32 + 8 + 1);
    bytes[0] = 9;

    expect(() => BalanceHoldAddr.fromBytes(bytes)).to.throw(
      'Invalid BalanceHoldAddrTag'
    );
  });

  it('rejects a byte array that is too short', () => {
    expect(() => BalanceHoldAddr.fromBytes(Uint8Array.from([0]))).to.throw(
      'Invalid BalanceHoldAddr format'
    );
  });

  it('round-trips through toJSON()/fromJSON()', () => {
    const addr = new BalanceHoldAddr(new Hold(purseAddr, blockTime), undefined);

    const parsed = BalanceHoldAddr.fromJSON(addr.toJSON());
    expect(parsed.toJSON()).to.equal(addr.toJSON());
  });

  // Reached through Key, `bytes` is a subarray with a non-zero byteOffset —
  // the case a DataView built on the raw `.buffer` decodes at the wrong place.
  it('survives Key.fromBytes(key.bytes()) with its blockTime intact', () => {
    const addr = new BalanceHoldAddr(new Hold(purseAddr, blockTime), undefined);
    const key = Key.newKey(addr.toPrefixedString());

    const { result: parsedKey } = Key.fromBytes(key.bytes());

    expect(parsedKey.balanceHold?.gas?.blockTime.getTime()).to.equal(
      blockTime.getTime()
    );
  });
});

describe('BalanceHoldAddr strict strings', () => {
  const H = 'cc'.repeat(32);
  const BH = '00' + H + '0100000000000000';

  it('parses the canonical string and prints it back', () => {
    const key = Key.newKey('balance-hold-' + BH);
    expect(key.balanceHold?.gas?.blockTime.getTime()).to.equal(1);
    expect(key.toPrefixedString()).to.equal('balance-hold-' + BH);
  });

  it('rejects non-hex digits', () => {
    expect(() => Key.newKey('balance-hold-' + BH.slice(0, -2) + 'zz')).to.throw(
      'BalanceHoldAddr.fromString:'
    );
  });

  it('rejects an odd or long string', () => {
    expect(() => Key.newKey('balance-hold-' + BH + '0')).to.throw(
      'BalanceHoldAddr.fromString:'
    );
    expect(() => Key.newKey('balance-hold-' + BH + '00')).to.throw(
      'BalanceHoldAddr.fromString:'
    );
  });

  it('rejects a block time beyond the Date range', () => {
    const bytes = Uint8Array.from(
      Buffer.from('00' + H + 'ffffffffffffff7f', 'hex')
    );
    expect(() => BalanceHoldAddr.fromBytes(bytes)).to.throw(
      'BalanceHoldAddr.fromBytes:'
    );
  });

  it('accepts the largest Date and round-trips it', () => {
    const hex = '00' + H + '0000dcc208b21e00';
    const addr = BalanceHoldAddr.fromString(hex);
    expect(addr.gas?.blockTime.getTime()).to.equal(8.64e15);
    expect(addr.toPrefixedString()).to.equal('balance-hold-' + hex);
  });

  it('Hold JSON block time is a Date', () => {
    const hold = new TypedJSON(Hold).parse({
      PurseAddr: Array(32).fill(1),
      BlockTime: '2024-01-01T00:00:00.000Z'
    });
    expect(hold?.blockTime).to.be.instanceOf(Date);
    expect(hold?.blockTime.getTime()).to.equal(1704067200000);
  });

  it('Hold JSON reports an unparseable block time to the error handler', () => {
    const errors: Error[] = [];
    const hold = new TypedJSON(Hold, {
      errorHandler: e => errors.push(e)
    }).parse({ PurseAddr: Array(32).fill(1), BlockTime: 'not a date' });

    expect(errors.map(e => e.message).join('\n')).to.contain(
      'Hold: invalid BlockTime'
    );
    expect(hold?.blockTime).to.be.undefined;
  });
});
