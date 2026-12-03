import { expect } from 'vitest';

import {
  CLTypeKey,
  CLTypeList,
  CLValueParser,
  EntityAddr,
  Hash,
  Key,
  KeyTypeID,
  MessageAddr
} from '../../../types';

const hashHex = 'ab'.repeat(32);
const topicHex = 'cd'.repeat(32);
const entityAddr = EntityAddr.fromPrefixedString(`entity-account-${hashHex}`);
const topicNameHash = Hash.fromHex(topicHex);

describe('MessageAddr', () => {
  it('with a message index: fromString() / toPrefixedString() round-trips', () => {
    const addr = new MessageAddr(entityAddr, topicNameHash, 7);
    const str = addr.toPrefixedString();

    expect(str).to.equal(
      `message-${entityAddr.toPrefixedString()}-${topicHex}-7`
    );
    expect(MessageAddr.fromString(str).toPrefixedString()).to.equal(str);
  });

  it('topic-only (no index): fromString() / toPrefixedString() round-trips', () => {
    const addr = new MessageAddr(entityAddr, topicNameHash, undefined);
    const str = addr.toPrefixedString();

    expect(str).to.equal(
      `message-topic-${entityAddr.toPrefixedString()}-${topicHex}`
    );
    expect(MessageAddr.fromString(str).toPrefixedString()).to.equal(str);
  });

  it('fromString() requires the message- prefix', () => {
    expect(() => MessageAddr.fromString('bogus-')).to.throw(
      "Key not valid. It should start with 'message-'."
    );
  });

  it('toJSON() / fromString() round-trips', () => {
    // MessageAddr has no static fromJSON(); toJSON() is just an alias for
    // toPrefixedString(), so fromString() is its inverse.
    const addr = new MessageAddr(entityAddr, topicNameHash, 3);
    const json = addr.toJSON();

    expect(MessageAddr.fromString(json).toPrefixedString()).to.equal(json);
  });

  it('round-trips through toBytes()/fromBytes()', () => {
    const addr = new MessageAddr(entityAddr, topicNameHash, 3);
    const { result } = MessageAddr.fromBytes(addr.toBytes());

    expect(result.topicNameHash?.toHex()).to.equal(topicHex);
    expect(result.entityAddr.toPrefixedString()).to.equal(
      entityAddr.toPrefixedString()
    );
    expect(result.messageIndex).to.equal(3);
  });

  describe('node layout', () => {
    const fromHex = (hex: string) => Uint8Array.from(Buffer.from(hex, 'hex'));
    const toHex = (bytes: Uint8Array) => Buffer.from(bytes).toString('hex');
    const E = '02' + 'dd'.repeat(32);
    const T = 'ab'.repeat(32);
    const HK = '01' + 'cc'.repeat(32);
    const ES = 'entity-contract-' + 'dd'.repeat(32);
    const entity = EntityAddr.fromPrefixedString(ES);
    const topic = Hash.fromHex(T);

    it.each([
      ['topic', '00', undefined],
      ['index', '010f000000', 15],
      ['index 0', '0100000000', 0]
    ])('Key bytes: %s round-trips', (_l, suffix, index) => {
      const hex = '13' + E + T + suffix;
      const { result, bytes } = Key.fromBytes(fromHex(hex));

      expect(bytes.length).to.equal(0);
      expect(result.message?.messageIndex).to.equal(index);
      expect(toHex(result.bytes())).to.equal(hex);
    });

    it('decodes a message key inside a List<Key>', () => {
      const [message, hash] = CLValueParser.fromBytesByType(
        fromHex('02000000' + '13' + E + T + '00' + HK),
        new CLTypeList(CLTypeKey)
      ).result.list!.elements.map(e => e.key!);

      expect(message.type).to.equal(KeyTypeID.Message);
      expect(message.message?.messageIndex).to.equal(undefined);
      expect(hash.type).to.equal(KeyTypeID.Hash);
    });

    it.each([
      ['bad option tag', '13' + E + T + '02'],
      ['short index', '13' + E + T + '01' + '0f0000'],
      ['missing option tag', '13' + E + T]
    ])('rejects %s', (_l, hex) => {
      expect(() => MessageAddr.fromBytes(fromHex(hex.slice(2)))).to.throw(
        'MessageAddr.fromBytes:'
      );
    });

    it('encodes with the option tag', () => {
      expect(toHex(new MessageAddr(entity, topic, 15).toBytes())).to.equal(
        E + T + '01' + '0f000000'
      );
      expect(toHex(new MessageAddr(entity, topic).toBytes())).to.equal(
        E + T + '00'
      );
    });

    it('prints the index in hex and index 0 as -0', () => {
      expect(new MessageAddr(entity, topic, 10).toPrefixedString()).to.equal(
        `message-${ES}-${T}-a`
      );
      const zero = new MessageAddr(entity, topic, 0);
      expect(zero.toPrefixedString()).to.equal(`message-${ES}-${T}-0`);
      expect(
        MessageAddr.fromString(zero.toPrefixedString()).messageIndex
      ).to.equal(0);
    });

    it('parses hex indexes of either case', () => {
      expect(
        MessageAddr.fromString(`message-${ES}-${T}-10`).messageIndex
      ).to.equal(16);
      expect(
        MessageAddr.fromString(`message-${ES}-${T}-FF`).messageIndex
      ).to.equal(255);
    });

    it.each(['7zz', ' 7', '+7', '0x7', '100000000'])(
      'rejects index %j',
      idx => {
        expect(() =>
          MessageAddr.fromString(`message-${ES}-${T}-${idx}`)
        ).to.throw('MessageAddr.fromString:');
      }
    );

    it('parses the topic string', () => {
      const str = `message-topic-${ES}-${T}`;
      const addr = MessageAddr.fromString(str);
      expect(addr.messageIndex).to.equal(undefined);
      expect(addr.toPrefixedString()).to.equal(str);
    });
  });
});
