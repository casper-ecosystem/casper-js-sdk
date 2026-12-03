import { jsonMember, jsonObject } from 'typedjson';
import { IResultWithBytes } from '../clvalue';
import { stripPrefix } from './strict';

/**
 * Enum representing the types of block global addresses.
 */
export enum BlockGlobalAddrTag {
  BlockTime = 0,
  MessageCount = 1,
  ProtocolVersion = 2,
  AddressableEntity = 3
}

/**
 * Custom error class for errors related to BlockGlobalAddrTag.
 */
export class BlockGlobalAddrTagError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BlockGlobalAddrTagError';
  }
}

/**
 * Validates and returns the BlockGlobalAddrTag for a given tag number.
 * @param tag - The tag number to validate.
 * @returns The corresponding BlockGlobalAddrTag.
 * @throws BlockGlobalAddrTagError if the tag is invalid.
 */
export function getBlockGlobalAddrTag(tag: number): BlockGlobalAddrTag {
  if ((Object.values(BlockGlobalAddrTag) as unknown[]).includes(tag)) {
    return tag as BlockGlobalAddrTag;
  }
  throw new BlockGlobalAddrTagError('Invalid BlockGlobalAddrTag');
}

const BlockTimePrefix = 'time-';
const MessageCountPrefix = 'message-count-';
const ProtocolVersionPrefix = 'protocol-version-';
const AddressableEntityPrefix = 'addressable-entity-';
const LegacyPrefixNameBlockGlobal = 'block-global-';
const PrefixNameBlockGlobal = 'block-';

const tagPrefixes: Array<[BlockGlobalAddrTag, string]> = [
  [BlockGlobalAddrTag.BlockTime, BlockTimePrefix],
  [BlockGlobalAddrTag.MessageCount, MessageCountPrefix],
  [BlockGlobalAddrTag.ProtocolVersion, ProtocolVersionPrefix],
  [BlockGlobalAddrTag.AddressableEntity, AddressableEntityPrefix]
];

/**
 * Represents a block global address within the system: block time, message count, protocol version or addressable entity.
 */
@jsonObject
export class BlockGlobalAddr {
  /**
   * The block time object, if this is a block time address.
   */
  @jsonMember({ name: 'BlockTime', constructor: Object })
  blockTime?: object;

  /**
   * The message count object, if this is a message count address.
   */
  @jsonMember({ name: 'MessageCount', constructor: Object })
  messageCount?: object;

  /**
   * The protocol version object, if this is a protocol version address.
   */
  @jsonMember({ name: 'ProtocolVersion', constructor: Object })
  protocolVersion?: object;

  /**
   * The addressable entity object, if this is an addressable entity address.
   */
  @jsonMember({ name: 'AddressableEntity', constructor: Object })
  addressableEntity?: object;

  /**
   * Constructs a new BlockGlobalAddr instance.
   * @param blockTime - Optional parameter for the block time object.
   * @param messageCount - Optional parameter for the message count object.
   * @param protocolVersion - Optional parameter for the protocol version object.
   * @param addressableEntity - Optional parameter for the addressable entity object.
   */
  constructor(
    blockTime?: object,
    messageCount?: object,
    protocolVersion?: object,
    addressableEntity?: object
  ) {
    this.blockTime = blockTime;
    this.messageCount = messageCount;
    this.protocolVersion = protocolVersion;
    this.addressableEntity = addressableEntity;
  }

  private static fromTag(tag: BlockGlobalAddrTag): BlockGlobalAddr {
    return new BlockGlobalAddr(
      tag === BlockGlobalAddrTag.BlockTime ? {} : undefined,
      tag === BlockGlobalAddrTag.MessageCount ? {} : undefined,
      tag === BlockGlobalAddrTag.ProtocolVersion ? {} : undefined,
      tag === BlockGlobalAddrTag.AddressableEntity ? {} : undefined
    );
  }

  private tag(): BlockGlobalAddrTag {
    const set = [
      [BlockGlobalAddrTag.BlockTime, this.blockTime],
      [BlockGlobalAddrTag.MessageCount, this.messageCount],
      [BlockGlobalAddrTag.ProtocolVersion, this.protocolVersion],
      [BlockGlobalAddrTag.AddressableEntity, this.addressableEntity]
    ].filter(([, value]) => value !== undefined);
    if (set.length !== 1) {
      throw new Error(
        `BlockGlobalAddr: exactly one variant must be set, got ${set.length}`
      );
    }
    return set[0][0] as BlockGlobalAddrTag;
  }

  /**
   * Creates a BlockGlobalAddr from a string representation.
   * @param source - The string representation of the block global address.
   * @returns A new BlockGlobalAddr instance.
   * @throws Error if the format does not match known block global address types.
   */
  static fromString(source: string): BlockGlobalAddr {
    const body = source.startsWith(LegacyPrefixNameBlockGlobal)
      ? stripPrefix(source, LegacyPrefixNameBlockGlobal)
      : stripPrefix(source, PrefixNameBlockGlobal);
    const match = tagPrefixes.find(([, prefix]) => body.startsWith(prefix));
    const padding = match ? body.slice(match[1].length) : '';

    // The node ignores the padding value, so any hex of either width is read.
    if (!match || !/^([0-9a-fA-F]{62}|[0-9a-fA-F]{64})$/.test(padding)) {
      throw new Error('Invalid BlockGlobalAddr format');
    }
    return BlockGlobalAddr.fromTag(match[0]);
  }

  /**
   * Returns the node's string form, `block-` plus the kind (`time-`, `message-count-`, `protocol-version-` or `addressable-entity-`) and 62 zero hex characters.
   * @returns The prefixed string of the block global address.
   */
  toPrefixedString(): string {
    const tag = this.tag();
    const kind = tagPrefixes.find(([t]) => t === tag)![1];
    return `${PrefixNameBlockGlobal}${kind}${'0'.repeat(62)}`;
  }

  /**
   * Creates a BlockGlobalAddr from a byte array representation.
   * @param bytes - The byte array containing the tag for the block global address type.
   * @returns An instance of BlockGlobalAddr representing the given type.
   * @throws Error if the byte array tag does not match any known BlockGlobalAddr type.
   */
  static fromBytes(bytes: Uint8Array): IResultWithBytes<BlockGlobalAddr> {
    const tagByte = bytes[0];
    const tag = getBlockGlobalAddrTag(tagByte);

    return {
      result: BlockGlobalAddr.fromTag(tag),
      bytes: bytes.subarray(1)
    };
  }

  /**
   * Converts the BlockGlobalAddr to a byte array representation.
   * @returns A Uint8Array containing the byte tag representing the block global address type.
   */
  toBytes(): Uint8Array {
    return Uint8Array.of(this.tag());
  }

  /**
   * Creates a BlockGlobalAddr from a JSON string representation.
   * @param json - The JSON string representation.
   * @returns A new BlockGlobalAddr instance.
   */
  public static fromJSON(json: string): BlockGlobalAddr {
    return this.fromString(json);
  }

  /**
   * Converts the BlockGlobalAddr to its JSON string representation.
   * @returns The JSON string that represents this BlockGlobalAddr.
   */
  public toJSON(): string {
    return this.toPrefixedString();
  }
}
