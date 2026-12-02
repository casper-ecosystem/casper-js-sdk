import { BigNumber, BigNumberish } from '@ethersproject/bignumber';

const DECIMAL = /^\d+$/;
const API_MAJOR = /^(\d+)(?:\.|$)/;
const U64_MAX = BigNumber.from('18446744073709551615');

/** Validates a transfer memo as a decimal u64; `''` and `undefined` mean no memo. */
export function parseTransferId(memo: string | undefined): string | undefined {
  if (memo === undefined || memo === '') return undefined;
  if (!DECIMAL.test(memo) || BigNumber.from(memo).gt(U64_MAX)) {
    throw new Error(
      `Invalid memo "${memo}": expected a decimal integer from 0 to 18446744073709551615`
    );
  }
  return BigNumber.from(memo).toString();
}

/** Normalises a u64 to a decimal string; throws a RangeError naming `name`. */
export function toU64String(value: BigNumberish, name: string): string {
  let parsed: BigNumber | undefined;
  try {
    parsed = BigNumber.from(value);
  } catch {
    parsed = undefined;
  }
  if (!parsed || parsed.isNegative() || parsed.gt(U64_MAX)) {
    throw new RangeError(
      `Invalid ${name}: expected an integer from 0 to 18446744073709551615`
    );
  }
  return parsed.toString();
}

/** Parses a payment amount in motes; must be decimal and a safe integer. */
export function parsePaymentAmount(paymentAmount: string): number {
  const value = Number(paymentAmount);
  if (!DECIMAL.test(paymentAmount) || !Number.isSafeInteger(value)) {
    throw new Error(
      `Invalid paymentAmount "${paymentAmount}": expected a decimal integer of motes up to ${Number.MAX_SAFE_INTEGER}`
    );
  }
  return value;
}

/** Validates a gas price, which Casper 2.x carries as a u8 tolerance. */
export function parseGasPrice(gasPrice: number): number {
  if (!Number.isInteger(gasPrice) || gasPrice < 1 || gasPrice > 255) {
    throw new Error(
      `Invalid gasPrice ${gasPrice}: expected an integer from 1 to 255`
    );
  }
  return gasPrice;
}

/** True when a Casper API version's major is 2 or above; throws on an unparseable version. */
export function isCasper2OrLater(apiVersion: string): boolean {
  const match = API_MAJOR.exec(apiVersion);
  if (!match) {
    throw new Error(`Unrecognised Casper API version "${apiVersion}"`);
  }
  return Number(match[1]) >= 2;
}
