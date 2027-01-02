import { jsonObject, jsonMember, TypedJSON } from 'typedjson';
import { Hash } from './key';
import { CLValue } from './clvalue';
import { CalltableSerialization } from './CalltableSerialization';
import { exactlyOne, singleVariantKey } from './variant';

const rethrow = (error: Error): never => {
  throw error;
};

/**
 * Represents the payment limited ( classic before ) pricing mode, including parameters for gas price tolerance,
 * payment amount, and standard payment.
 */
@jsonObject
export class PaymentLimitedMode {
  /**
   * The tolerance for gas price fluctuations in classic pricing mode.
   */
  @jsonMember({ name: 'gas_price_tolerance', constructor: Number })
  gasPriceTolerance: number;

  /**
   * The payment amount associated with classic pricing mode.
   * On a Transaction built from a Deploy it is 0 when the payment `amount` arg is not an integer
   * a JS number holds exactly; read that arg from `getDeploy()` for the exact value.
   */
  @jsonMember({ name: 'payment_amount', constructor: Number })
  paymentAmount: number;

  /**
   * `true` when the network's standard payment pays the fee. `false` means code carried by the
   * transaction pays it, with the sender's full authority: a Deploy's payment item, or a
   * TransactionV1's session code. See `Transaction.hasCustomPayment()`.
   */
  @jsonMember({
    name: 'standard_payment',
    constructor: Boolean,
    deserializer: (json: unknown) => {
      if (typeof json !== 'boolean') {
        throw new Error('PaymentLimited.standard_payment must be a boolean');
      }
      return json;
    }
  })
  standardPayment: boolean;

  public toBytes(): Uint8Array {
    const calltableSerializer = new CalltableSerialization();
    calltableSerializer.addField(0, CLValue.newCLUint8(0).bytes());
    calltableSerializer.addField(
      1,
      // A string, because ethers rejects the number Number.MAX_SAFE_INTEGER.
      CLValue.newCLUint64(String(this.paymentAmount)).bytes()
    );
    calltableSerializer.addField(
      2,
      CLValue.newCLUint8(this.gasPriceTolerance).bytes()
    );
    calltableSerializer.addField(
      3,
      CLValue.newCLValueBool(this.standardPayment).bytes()
    );

    return calltableSerializer.toBytes();
  }
}

/**
 * Represents the fixed pricing mode, including a parameter for gas price tolerance.
 */
@jsonObject
export class FixedMode {
  /**
   * The tolerance for gas price fluctuations in fixed pricing mode.
   */
  @jsonMember({ name: 'gas_price_tolerance', constructor: Number })
  gasPriceTolerance: number;

  /**
   * User-specified additional computation factor (minimum 0).
   *
   * - If `0` is provided, no additional logic is applied to the computation limit.
   * - Each value above `0` tells the node that it needs to treat the transaction
   *   as if it uses more gas than its serialized size indicates.
   * - Each increment of `1` increases the "wasm lane" size bucket for this transaction by `1`.
   *
   * For example:
   * - If the transaction's size indicates bucket `0` and `additionalComputationFactor = 2`,
   *   the transaction will be treated as if it belongs to bucket `2`.
   */
  @jsonMember({ name: 'additional_computation_factor', constructor: Number })
  additionalComputationFactor!: number;

  public toBytes(): Uint8Array {
    const calltableSerializer = new CalltableSerialization();
    calltableSerializer.addField(0, CLValue.newCLUint8(1).bytes());
    calltableSerializer.addField(
      1,
      CLValue.newCLUint8(this.gasPriceTolerance).bytes()
    );
    calltableSerializer.addField(
      2,
      CLValue.newCLUint8(this.additionalComputationFactor).bytes()
    );

    return calltableSerializer.toBytes();
  }
}

/**
 * Represents the prepair ( reserved before ) pricing mode, which includes a receipt hash.
 */
@jsonObject
export class PrepaidMode {
  /**
   * The receipt associated with the reserved pricing mode.
   */
  @jsonMember({
    name: 'receipt',
    constructor: Hash,
    deserializer: json => Hash.fromJSON(json),
    serializer: value => value.toJSON()
  })
  receipt: Hash;

  public toBytes(): Uint8Array {
    const calltableSerializer = new CalltableSerialization();
    calltableSerializer.addField(0, CLValue.newCLUint8(2).bytes());
    calltableSerializer.addField(1, this.receipt.toBytes());

    return calltableSerializer.toBytes();
  }
}

/**
 * Represents the pricing mode, which can be one of the following: PaymentLimited, Fixed, or Prepaid.
 */
@jsonObject
export class PricingMode {
  /**
   * The PaymentLimited pricing mode, if applicable.
   */
  @jsonMember({ name: 'PaymentLimited', constructor: PaymentLimitedMode })
  paymentLimited?: PaymentLimitedMode;

  /**
   * The fixed pricing mode, if applicable.
   */
  @jsonMember({ name: 'Fixed', constructor: FixedMode })
  fixed?: FixedMode;

  /**
   * The Prepaid pricing mode, if applicable.
   */
  @jsonMember({ name: 'Prepaid', constructor: PrepaidMode })
  prepaid?: PrepaidMode;

  /**
   * Converts the pricing mode instance into a byte array representation.
   * This method serializes the current pricing mode into bytes that can be used for transactions.
   *
   * @returns A `Uint8Array` representing the serialized pricing mode.
   */
  toBytes(): Uint8Array {
    const variants = [this.paymentLimited, this.fixed, this.prepaid];
    if (!variants.some(Boolean)) {
      throw new Error(
        'Unable to serialize PricingMode: it must hold exactly one variant, got 0'
      );
    }

    return exactlyOne<{ toBytes(): Uint8Array }>(
      variants,
      'PricingMode'
    ).toBytes();
  }

  /**
   * Parses the node's JSON form, which must hold exactly one of `PaymentLimited`, `Fixed` or `Prepaid`.
   *
   * @throws Error if the JSON holds zero or several variants, or a variant fails to parse.
   */
  static fromJSON(json: unknown): PricingMode {
    singleVariantKey(
      json,
      ['PaymentLimited', 'Fixed', 'Prepaid'],
      'PricingMode'
    );

    const mode = new TypedJSON(PricingMode, { errorHandler: rethrow }).parse(
      json as object
    );
    if (!mode) {
      throw new Error('Failed to parse PricingMode JSON');
    }
    exactlyOne([mode.paymentLimited, mode.fixed, mode.prepaid], 'PricingMode');

    return mode;
  }
}
