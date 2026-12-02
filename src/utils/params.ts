import { BigNumber } from '@ethersproject/bignumber';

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

/** True when a Casper API version's major is 2 or above; throws on an unparseable version. */
export function isCasper2OrLater(apiVersion: string): boolean {
  const match = API_MAJOR.exec(apiVersion);
  if (!match) {
    throw new Error(`Unrecognised Casper API version "${apiVersion}"`);
  }
  return Number(match[1]) >= 2;
}
