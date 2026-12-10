import { concat } from '@ethersproject/bytes';
import { TypedJSON } from 'typedjson';

import {
  byteHash,
  toBytesArrayU8,
  toBytesString,
  toBytesU32
} from './ByteConverters';
import { CLTypeParser } from './clvalue';
import { Conversions } from './Conversions';
import { Deploy } from './Deploy';
import { ExecutableDeployItem } from './ExecutableDeployItem';
import { Hash } from './key';
import { readLeniently } from './lenientRead';

// In wire-tag order: the index is the variant's tag byte.
const VARIANTS = [
  ['ModuleBytes', 'moduleBytes'],
  ['StoredContractByHash', 'storedContractByHash'],
  ['StoredContractByName', 'storedContractByName'],
  ['StoredVersionedContractByHash', 'storedVersionedContractByHash'],
  ['StoredVersionedContractByName', 'storedVersionedContractByName'],
  ['Transfer', 'transfer']
] as const;

const rawArgsBytes = (args: unknown): Uint8Array => {
  const list = Array.isArray(args)
    ? args
    : (args as { Named?: unknown })?.Named;
  if (!Array.isArray(list)) throw new Error('args are not a list');
  return concat([
    toBytesU32(list.length),
    ...list.map(([name, value]) =>
      concat([
        toBytesString(name),
        toBytesArrayU8(Conversions.decodeBase16(value.bytes)),
        CLTypeParser.fromInterface(value.cl_type).toBytes()
      ])
    )
  ]);
};

const rawItemBytes = (item: ExecutableDeployItem, json: any): Uint8Array => {
  const tag = VARIANTS.findIndex(([name]) => json && name in json);
  if (tag < 0) throw new Error('unknown executable item');
  const [name, property] = VARIANTS[tag];
  const variant = item[property];
  if (!variant) throw new Error('executable item was not parsed');
  // The variant serializes its own fields; only its args come from the JSON.
  const view = Object.create(variant, {
    args: { value: { toBytes: () => rawArgsBytes(json[name].args) } }
  });
  return concat([Uint8Array.of(tag), view.bytes()]);
};

/**
 * Reads a deploy a node sent. One whose argument bytes are not canonical is returned once its
 * hashes verify over the bytes in the JSON; its decoded argument values are best effort.
 * @throws Error when the deploy hash, the body hash or an approval does not verify.
 */
export function readNodeDeploy(json: unknown): Deploy {
  let strictError: unknown;
  try {
    return Deploy.fromJSON(json);
  } catch (error) {
    strictError = error;
  }

  // Only argument decoding is lenient (readLeniently); any other malformed member still throws.
  let deploy: Deploy | undefined;
  try {
    deploy = readLeniently(() =>
      new TypedJSON(Deploy, {
        errorHandler: error => {
          throw error;
        }
      }).parse(json)
    );
  } catch {
    throw strictError;
  }
  if (!deploy) throw strictError;

  let bodyHash: Hash;
  try {
    const source = json as { payment: unknown; session: unknown };
    bodyHash = new Hash(
      byteHash(
        concat([
          rawItemBytes(deploy.payment, source.payment),
          rawItemBytes(deploy.session, source.session)
        ])
      )
    );
  } catch {
    throw strictError;
  }

  if (
    !deploy.header.bodyHash?.equals(bodyHash) ||
    !deploy.hash.equals(new Hash(byteHash(deploy.header.toBytes())))
  ) {
    throw new Error('Invalid deploy hash or body hash');
  }

  for (const approval of deploy.approvals) {
    let verified: boolean;
    try {
      verified = approval.signer.verifySignature(
        deploy.hash.toBytes(),
        approval.signature.bytes
      );
    } catch {
      verified = false;
    }
    if (!verified) throw new Error('Invalid approval signature');
  }

  return deploy;
}
