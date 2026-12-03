import { jsonMember, jsonObject } from 'typedjson';
import { IResultWithBytes } from '../clvalue';
import { stripPrefix } from './strict';

/**
 * Enum representing the types of block global addresses.
 */
export enum BlockGlobalAddrTag {
  BlockTime = 0,
  MessageCount = 1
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
const LegacyPrefixNameBlockGlobal = 'block-global-';
const PrefixNameBlockGlobal = 'block-';

/**
 * Represents a block global address within the system, supporting both block time and message count addresses.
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
   * Constructs a new BlockGlobalAddr instance.
   * @param blockTime - Optional parameter for the block time object.
   * @param messageCount - Optional parameter for the message count object.
   */
  constructor(blockTime?: object, messageCount?: object) {
    this.blockTime = blockTime;
    this.messageCount = messageCount;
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
    const isTime = body.startsWith(BlockTimePrefix);
    const isCount = body.startsWith(MessageCountPrefix);
    const padding = body.slice(
      (isTime ? BlockTimePrefix : MessageCountPrefix).length
    );

    // The node ignores the padding value, so any hex of either width is read.
    if (
      !(isTime || isCount) ||
      !/^([0-9a-fA-F]{62}|[0-9a-fA-F]{64})$/.test(padding)
    ) {
      throw new Error('Invalid BlockGlobalAddr format');
    }
    return isTime
      ? new BlockGlobalAddr({}, undefined)
      : new BlockGlobalAddr(undefined, {});
  }

  /**
   * Returns the node's string form, `block-time-` or `block-message-count-` followed by 62 zero hex characters.
   * @returns The prefixed string of the block global address.
   */
  toPrefixedString(): string {
    const kind = this.blockTime ? BlockTimePrefix : MessageCountPrefix;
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

    if (tag === BlockGlobalAddrTag.BlockTime) {
      return {
        result: new BlockGlobalAddr({}, undefined),
        bytes: bytes.subarray(1)
      };
    } else if (tag === BlockGlobalAddrTag.MessageCount) {
      return {
        result: new BlockGlobalAddr(undefined, {}),
        bytes: bytes.subarray(1)
      };
    }

    throw new Error('Unexpected BlockGlobalAddr type');
  }

  /**
   * Converts the BlockGlobalAddr to a byte array representation.
   * @returns A Uint8Array containing the byte tag representing the block global address type.
   */
  toBytes(): Uint8Array {
    const tag = this.messageCount
      ? BlockGlobalAddrTag.MessageCount
      : BlockGlobalAddrTag.BlockTime;
    return Uint8Array.of(tag);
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
