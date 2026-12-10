import { AuctionManagerContractHashMap } from './constants';

/** Resolves the auction contract hash; throws for a chain with no known hash. */
export function resolveAuctionContractHash(
  chainName: string,
  contractHash?: string
): string {
  if (contractHash) return contractHash;
  const known = Object.prototype.hasOwnProperty.call(
    AuctionManagerContractHashMap,
    chainName
  )
    ? (AuctionManagerContractHashMap as Record<string, string>)[chainName]
    : '';
  if (!known) {
    throw new Error(
      `No auction contract hash is known for chain "${chainName}"; pass contractHash`
    );
  }
  return known;
}
