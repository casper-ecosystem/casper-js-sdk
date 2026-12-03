import type { Args } from './Args';
import type { CLValue } from './clvalue';
import { PublicKey } from './keypair';

function forEachPublicKey(value: CLValue, visit: (key: PublicKey) => void) {
  const walk = (v: CLValue | null | undefined) => {
    if (v) forEachPublicKey(v, visit);
  };

  if (value.publicKey) visit(value.publicKey);
  walk(value.option?.inner);
  walk(value.result?.inner);
  value.list?.elements.forEach(walk);
  value.map?.getData().forEach(entry => {
    walk(entry.inner1);
    walk(entry.inner2);
  });
  walk(value.tuple1?.value());
  walk(value.tuple2?.inner1);
  walk(value.tuple2?.inner2);
  walk(value.tuple3?.inner1);
  walk(value.tuple3?.inner2);
  walk(value.tuple3?.inner3);
}

/**
 * Throws unless every public key in the args, nested ones included, is a curve point.
 * Keys read from JSON or CLValue bytes skip that check, so signing is where it runs.
 */
export function assertArgsSignable(...argsList: Args[]): void {
  argsList.forEach(args =>
    args.args.forEach((value, name) =>
      forEachPublicKey(value, key => {
        try {
          PublicKey.fromBuffer(key.bytes());
        } catch (error) {
          throw new Error(
            `Cannot sign: argument "${name}" holds a public key that is not a valid curve point`,
            { cause: error }
          );
        }
      })
    )
  );
}
