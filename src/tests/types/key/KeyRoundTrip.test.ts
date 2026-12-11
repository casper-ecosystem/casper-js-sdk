import { expect } from 'vitest';

import { Key, KeyTypeID } from '../../../types';

const fromHex = (hex: string) => Uint8Array.from(Buffer.from(hex, 'hex'));
const toHex = (bytes: Uint8Array) => Buffer.from(bytes).toString('hex');

const H = 'cc'.repeat(32);
const SYSTEM = `00${'dd'.repeat(32)}`;
const ACCOUNT = `01${'dd'.repeat(32)}`;
const CONTRACT = `02${'dd'.repeat(32)}`;
const bidAddr = (tag: number, bodyLength: number) =>
  `0f${tag.toString(16).padStart(2, '0')}${'ab'.repeat(bodyLength)}`;
const zeros = (n: number) => '00'.repeat(n);

// Node-layout key bytes, one per supported variant. Append new variants here.
const nodeBytes: Array<[label: string, hex: string]> = [
  ['Account', `00${H}`],
  ['Hash', `01${H}`],
  ['URef', `02${H}07`],
  ['Transfer', `03${H}`],
  ['DeployInfo', `04${H}`],
  ['EraId', `050700000000000000`],
  ['Balance', `06${H}`],
  ['Bid', `07${H}`],
  ['Withdraw', `08${H}`],
  ['Dictionary', `09${H}`],
  ['SystemContractRegistry', `0a${zeros(32)}`],
  ['EraSummary', `0b${zeros(32)}`],
  ['Unbond', `0c${H}`],
  ['ChainspecRegistry', `0d${zeros(32)}`],
  ['ChecksumRegistry', `0e${zeros(32)}`],
  ['BidAddr Unified', bidAddr(0, 32)],
  ['BidAddr Validator', bidAddr(1, 32)],
  ['BidAddr DelegatedAccount', bidAddr(2, 64)],
  ['BidAddr DelegatedPurse', bidAddr(3, 64)],
  ['BidAddr Credit', `${bidAddr(4, 32)}0700000000000000`],
  ['BidAddr ReservedDelegationAccount', bidAddr(5, 64)],
  ['BidAddr ReservedDelegationPurse', bidAddr(6, 64)],
  ['BidAddr UnbondAccount', bidAddr(7, 64)],
  ['BidAddr UnbondPurse', bidAddr(8, 64)],
  ['BidAddr ValidatorRev', bidAddr(9, 32)],
  ['Package', `10${H}`],
  ['AddressableEntity system', `11${SYSTEM}`],
  ['AddressableEntity account', `11${ACCOUNT}`],
  ['AddressableEntity contract', `11${CONTRACT}`],
  ['ByteCode Empty', '1200'],
  ['ByteCode V1', `1201${'65'.repeat(32)}`],
  ['ByteCode V2', `1202${'65'.repeat(32)}`],
  ['NamedKey', `14${CONTRACT}${'ee'.repeat(32)}`],
  ['BlockGlobal BlockTime', `1500${zeros(31)}`],
  ['BlockGlobal MessageCount', `1501${zeros(31)}`],
  ['BlockGlobal ProtocolVersion', `1502${zeros(31)}`],
  ['BlockGlobal AddressableEntity', `1503${zeros(31)}`],
  ['BalanceHold Gas', `1600${H}0100000000000000`],
  ['BalanceHold Processing', `1601${H}0100000000000000`],
  ['EntryPoint V1', `1700${CONTRACT}${'ee'.repeat(32)}`],
  ['EntryPoint V2', `1701${CONTRACT}01020304`],
  ['State', `18${CONTRACT}`],
  ['Message topic', `13${CONTRACT}${'ab'.repeat(32)}00`],
  ['Message index 0', `13${CONTRACT}${'ab'.repeat(32)}0100000000`],
  ['Message index 15', `13${CONTRACT}${'ab'.repeat(32)}010f000000`],
  ['RewardsHandling', `19${zeros(32)}`]
];

const samples: Array<[label: string, key: Key]> = nodeBytes.map(
  ([label, hex]) => [label, Key.fromBytes(fromHex(hex)).result]
);

describe('Key byte round trip', () => {
  it.each(samples)(
    '%s: bytes() followed by a tail decodes back with the tail left',
    (_label, key) => {
      const encoded = key.bytes();
      const input = new Uint8Array(encoded.length + 1);
      input.set(encoded);
      input[encoded.length] = 0xab;

      const { result, bytes } = Key.fromBytes(input);

      expect(Array.from(result.bytes())).to.deep.equal(Array.from(encoded));
      expect(Array.from(bytes)).to.deep.equal([0xab]);
    }
  );

  it.each(nodeBytes.filter(([label]) => !label.startsWith('RewardsHandling')))(
    '%s: node bytes survive decoding unchanged',
    (_label, hex) => {
      const { result } = Key.fromBytes(fromHex(hex));
      expect(toHex(result.bytes())).to.equal(hex);
    }
  );
});

describe('Key.toJSON() keeps the 5.x payload for BlockGlobal and Message keys', () => {
  const E = `entity-contract-${'dd'.repeat(32)}`;
  const T = 'ab'.repeat(32);

  it.each([
    ['BlockTime', `block-time-${'0'.repeat(62)}`, '00'],
    ['MessageCount', `block-message-count-${'0'.repeat(62)}`, '01'],
    ['Message topic', `message-topic-${E}-${T}`, `${CONTRACT}${T}`],
    ['Message index 15', `message-${E}-${T}-f`, `${CONTRACT}${T}0f000000`]
  ])('%s', (_, source, json) => {
    expect(Key.newKey(source).toJSON()).to.equal(json);
  });

  it('does not let BlockGlobal JSON read back as a Hash key', () => {
    const json = Key.newKey(`block-time-${'0'.repeat(62)}`).toJSON();
    let parsed: Key | undefined;
    try {
      parsed = Key.newKey(json);
    } catch {
      parsed = undefined;
    }
    expect(parsed?.type).not.to.equal(KeyTypeID.Hash);
  });
});
