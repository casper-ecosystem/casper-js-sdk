import { jsonObject, jsonMember } from 'typedjson';

import { PublicKey } from './keypair';
import { AccountHash } from './key';
import { CalltableSerialization } from './CalltableSerialization';
import { exactlyOne, singleVariantKey } from './variant';

/**
 * Represents an address for an initiator, which can either be a public key or an account hash.
 */
@jsonObject
export class InitiatorAddr {
  /**
   * The public key of the initiator, if available.
   */
  @jsonMember({
    name: 'PublicKey',
    constructor: PublicKey
  })
  public publicKey?: PublicKey;

  /**
   * The account hash of the initiator, if available.
   */
  @jsonMember({
    name: 'AccountHash',
    constructor: AccountHash
  })
  public accountHash?: AccountHash;

  /**
   * Creates an instance of `InitiatorAddr` with an optional public key and account hash.
   *
   * @param publicKey The public key of the initiator.
   * @param accountHash The account hash of the initiator.
   */
  constructor(publicKey?: PublicKey, accountHash?: AccountHash) {
    this.publicKey = publicKey;
    this.accountHash = accountHash;
  }

  /**
   * Converts the `InitiatorAddr` instance to a byte array representation.
   * The result depends on whether the address is a public key or an account hash.
   *
   * @returns A `Uint8Array` representing the initiator address.
   */
  public toBytes(): Uint8Array {
    exactlyOne([this.publicKey, this.accountHash], 'InitiatorAddr');

    if (this.accountHash) {
      const calltableSerialization = new CalltableSerialization();

      calltableSerialization.addField(0, Uint8Array.of(1));
      calltableSerialization.addField(1, this.accountHash.toBytes());

      return calltableSerialization.toBytes();
    } else if (this.publicKey) {
      const calltableSerialization = new CalltableSerialization();

      calltableSerialization.addField(0, Uint8Array.of(0));
      calltableSerialization.addField(1, this.publicKey.bytes());

      return calltableSerialization.toBytes();
    }

    throw new Error('Unable to serialize InitiatorAddr');
  }

  /**
   * Creates an `InitiatorAddr` instance from a JSON object.
   * The JSON object must hold exactly one of `PublicKey` or `AccountHash`.
   *
   * @param json The JSON object containing the address data.
   * @returns A new `InitiatorAddr` instance.
   * @throws Error unless the JSON holds exactly one of those keys.
   */
  static fromJSON(json: any): InitiatorAddr {
    const key = singleVariantKey(
      json,
      ['PublicKey', 'AccountHash'],
      'InitiatorAddr'
    );

    return key === 'PublicKey'
      ? new InitiatorAddr(PublicKey.fromJSON(json.PublicKey))
      : new InitiatorAddr(undefined, AccountHash.fromString(json.AccountHash));
  }

  /**
   * Converts the `InitiatorAddr` instance to a JSON object.
   * The JSON object will contain either a `publicKey` or an `accountHash` depending on which is available.
   *
   * @returns A JSON object representing the initiator address.
   */
  public toJSON(): unknown {
    if (this.accountHash) {
      return {
        AccountHash: this.accountHash.toPrefixedString()
      };
    } else if (this.publicKey) {
      return {
        PublicKey: this.publicKey.toHex()
      };
    }
    return undefined;
  }
}
