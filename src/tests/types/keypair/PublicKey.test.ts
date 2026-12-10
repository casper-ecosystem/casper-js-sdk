import * as secp256k1 from '@noble/secp256k1';
import { sha256 } from '@noble/hashes/sha2';
import { expect } from 'vitest';

import {
  CLValueParser,
  KeyAlgorithm,
  PrivateKey,
  PublicKey
} from '../../../types';

describe('PublicKey', () => {
  it('should work PublicKey fromHex and toHex', () => {
    const newKeySecp = PrivateKey.generate(KeyAlgorithm.SECP256K1);
    const hashSecp = newKeySecp.publicKey.toHex();
    const publicKeySecp = PublicKey.fromHex(hashSecp);
    expect(hashSecp).to.deep.equal(publicKeySecp.toHex());

    const newKeyEd = PrivateKey.generate(KeyAlgorithm.ED25519);
    const hashEd = newKeyEd.publicKey.toHex();
    const publicKeyEd = PublicKey.fromHex(hashEd);
    expect(hashEd).to.deep.equal(publicKeyEd.toHex());
  });

  it('should work PublicKey fromHex and toHex with exact hash', () => {
    const hash =
      '02037bca9a29bdcac4bd955e9930ad494d0401cf43041e537ba764b57c09d30ba766';

    const publicKey = PublicKey.fromHex(hash);
    expect(hash).to.deep.equal(publicKey.toHex());
  });

  it('should produce checksummed public key hex', () => {
    const hash =
      '0203E0fb0E4c25be97F2fE87b3067984D28ee7e32b400ce240e52DEd452c49a79567';

    const publicKey = PublicKey.fromHex(hash.toLowerCase(), true);
    expect(hash).to.deep.equal(publicKey.toHex(true));
  });

  describe('construction checks', () => {
    const hexToBytes = (h: string) => Uint8Array.from(Buffer.from(h, 'hex'));
    const validEdHex = PrivateKey.generate(
      KeyAlgorithm.ED25519
    ).publicKey.toHex();
    const validSecpHex = PrivateKey.generate(
      KeyAlgorithm.SECP256K1
    ).publicKey.toHex();

    it('round-trips valid keys of both algorithms', () => {
      for (const alg of [KeyAlgorithm.ED25519, KeyAlgorithm.SECP256K1]) {
        const hex = PrivateKey.generate(alg).publicKey.toHex();
        expect(PublicKey.fromHex(hex).toHex()).toBe(hex);
      }
    });

    it('rejects a secp256k1 off-curve point with a valid prefix', () => {
      expect(() =>
        PublicKey.fromHex(
          '0203b9b4cd6085590b68bfccaf7ea1744766e5225928beba99155a1bd79870f7a986'
        )
      ).toThrow('Invalid secp256k1 public key');
    });

    it('rejects a secp256k1 key with a bad prefix byte', () => {
      expect(() => PublicKey.fromHex('0205' + 'a'.repeat(64))).toThrow(
        'Invalid secp256k1 public key'
      );
    });

    it('rejects an all-zero secp256k1 key', () => {
      expect(() => PublicKey.fromHex('02' + '0'.repeat(66))).toThrow(
        'Invalid secp256k1 public key'
      );
    });

    it('rejects an Ed25519 key with y >= p', () => {
      expect(() => PublicKey.fromHex('01' + 'f'.repeat(64))).toThrow(
        'Invalid Ed25519 public key'
      );
    });

    it('fromBytes rejects a truncated key', () => {
      expect(() =>
        PublicKey.fromBytes(hexToBytes('01' + 'ab'.repeat(10)))
      ).toThrow('Invalid public key length: expected 32 bytes, got 10');
    });

    it('fromBytes keeps the remainder', () => {
      const out = PublicKey.fromBytes(hexToBytes(validEdHex + 'ff'));
      expect(out.result.toHex()).toBe(validEdHex);
      expect(Buffer.from(out.bytes).toString('hex')).toBe('ff');
    });

    it('fromBuffer requires the exact length', () => {
      expect(() =>
        PublicKey.fromBuffer(hexToBytes(validSecpHex + '00'))
      ).toThrow('Invalid public key length: expected 33 bytes, got 34');
    });

    it('fromBuffer rejects a short key', () => {
      expect(() => PublicKey.fromBuffer(Uint8Array.from([2, 1, 2, 3]))).toThrow(
        'Invalid public key length: expected 33 bytes, got 3'
      );
    });

    it('fromBuffer rejects an unknown tag', () => {
      expect(() =>
        PublicKey.fromBuffer(Uint8Array.from([3, ...new Array(32).fill(1)]))
      ).toThrow('invalid public key algorithm');
    });

    it('fromBytes rejects empty input', () => {
      expect(() => PublicKey.fromBytes(new Uint8Array())).toThrow(
        'invalid public key algorithm'
      );
    });

    it('newPublicKey rejects a short key', () => {
      expect(() => PublicKey.newPublicKey('01abcd')).toThrow(
        'Invalid public key'
      );
    });

    it('newPublicKey rejects a wrong-length key for the curve', () => {
      expect(() => PublicKey.newPublicKey('01' + 'ab'.repeat(33))).toThrow(
        'Invalid public key'
      );
    });

    it('newPublicKey rejects non-hex input', () => {
      expect(() => PublicKey.newPublicKey('01zz' + 'ab'.repeat(31))).toThrow(
        'Invalid public key'
      );
    });

    it('newPublicKey accepts a valid key', () => {
      expect(PublicKey.newPublicKey(validSecpHex).toHex()).toBe(validSecpHex);
    });

    it('rejects a truncated key through the CLValue path', () => {
      expect(() =>
        CLValueParser.fromJSON({
          cl_type: 'PublicKey',
          bytes: '01' + 'ab'.repeat(10)
        })
      ).toThrow();
    });

    it('does not alias the caller buffer', () => {
      const buf = hexToBytes(validEdHex);
      const key = PublicKey.fromBuffer(buf);
      buf.fill(0);
      expect(key.toHex()).toBe(validEdHex);
    });
  });

  describe('node data paths skip the curve-point check', () => {
    const hexToBytes = (h: string) => Uint8Array.from(Buffer.from(h, 'hex'));
    const offCurveEd = '01' + 'f'.repeat(64);
    const offCurveSecp =
      '0203b9b4cd6085590b68bfccaf7ea1744766e5225928beba99155a1bd79870f7a986';
    const msg = Uint8Array.from(Buffer.from('message to sign'));

    it.each([offCurveEd, offCurveSecp])('fromJSON accepts %s', hex => {
      expect(PublicKey.fromJSON(hex).toHex()).toBe(hex);
    });

    it.each([offCurveEd, offCurveSecp])('fromBytes accepts %s', hex => {
      expect(PublicKey.fromBytes(hexToBytes(hex)).result.toHex()).toBe(hex);
    });

    it('CLValue bytes accept an off-curve key of the right length', () => {
      const v = CLValueParser.fromJSON({
        cl_type: 'PublicKey',
        bytes: offCurveEd
      });
      expect(v.publicKey!.toHex()).toBe(offCurveEd);
    });

    it('fromJSON still rejects wrong length and non-hex', () => {
      expect(() => PublicKey.fromJSON('01abcd')).toThrow('Invalid public key');
      expect(() => PublicKey.fromJSON('01zz' + 'ab'.repeat(31))).toThrow(
        'Invalid public key'
      );
    });

    it('rejects a secp256k1 key whose prefix byte is not 02 or 03', () => {
      expect(() => PublicKey.fromJSON('0205' + 'a'.repeat(64))).toThrow(
        'Invalid secp256k1 public key'
      );
      expect(() =>
        PublicKey.fromBytes(hexToBytes('0204' + 'a'.repeat(64)))
      ).toThrow('Invalid secp256k1 public key');
    });

    it.each([offCurveEd, offCurveSecp])(
      'an off-curve key fails signature verification with invalid signature (%s)',
      hex => {
        const key = PublicKey.fromJSON(hex);
        const sig = new Uint8Array(65);
        sig[0] = key.cryptoAlg;
        sig.fill(1, 1);
        expect(() => key.verifySignature(msg, sig)).toThrow(
          'invalid signature'
        );
      }
    );
  });

  describe('verifySignature', () => {
    const msg = Uint8Array.from(Buffer.from('message to sign'));
    const algs = [KeyAlgorithm.ED25519, KeyAlgorithm.SECP256K1];

    const setup = (alg: KeyAlgorithm) => {
      const k = PrivateKey.generate(alg);
      return { k, sig: k.signAndAddAlgorithmBytes(msg) };
    };
    const withTag = (sig: Uint8Array, tag: number) => {
      const out = Uint8Array.from(sig);
      out[0] = tag;
      return out;
    };

    it.each(algs)('accepts a valid signature (alg %i)', alg => {
      const { k, sig } = setup(alg);
      expect(k.publicKey.verifySignature(msg, sig)).toBe(true);
    });

    it('rejects a secp256k1 signature re-tagged ff', () => {
      const { k, sig } = setup(KeyAlgorithm.SECP256K1);
      expect(() =>
        k.publicKey.verifySignature(msg, withTag(sig, 0xff))
      ).toThrow('invalid signature');
    });

    it('rejects a secp256k1 signature re-tagged 01', () => {
      const { k, sig } = setup(KeyAlgorithm.SECP256K1);
      expect(() =>
        k.publicKey.verifySignature(msg, withTag(sig, 0x01))
      ).toThrow('invalid signature');
    });

    it('rejects an Ed25519 signature re-tagged 02', () => {
      const { k, sig } = setup(KeyAlgorithm.ED25519);
      expect(() =>
        k.publicKey.verifySignature(msg, withTag(sig, 0x02))
      ).toThrow('invalid signature');
    });

    it('rejects a DER secp256k1 body without console output', () => {
      const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
      try {
        const { k, sig } = setup(KeyAlgorithm.SECP256K1);
        const der = secp256k1.Signature.fromCompact(
          sig.slice(1)
        ).toDERRawBytes();
        expect(() =>
          k.publicKey.verifySignature(
            msg,
            Buffer.concat([Uint8Array.of(0x02), der])
          )
        ).toThrow('invalid signature');
        expect(spy).not.toHaveBeenCalled();
      } finally {
        spy.mockRestore();
      }
    });

    it('rejects a 64-byte DER secp256k1 body that is valid as DER', () => {
      // Two 29-byte integers make the DER exactly 64 bytes; the key is solved
      // from (r, s) so the signature verifies when read as DER.
      const { n } = secp256k1.CURVE;
      const { mod, invert } = secp256k1.utils;
      const hash = BigInt(
        '0x' + Buffer.from(sha256(msg)).toString('hex')
      ) % n;
      const s = BigInt('0x' + '11'.repeat(29));
      let r = BigInt('0x' + '22'.repeat(29));
      let R: secp256k1.Point | undefined;
      while (!R) {
        try {
          R = secp256k1.Point.fromHex('02' + r.toString(16).padStart(64, '0'));
        } catch {
          r += BigInt(1);
        }
      }
      const P = R.multiply(s)
        .subtract(secp256k1.Point.BASE.multiply(hash))
        .multiply(mod(invert(r, n), n));
      const der = new secp256k1.Signature(r, s).toDERRawBytes();
      expect(der.length).toBe(64);
      expect(secp256k1.verify(der, sha256(msg), P)).toBe(true);

      const key = PublicKey.fromHex('02' + P.toHex(true));
      expect(() =>
        key.verifySignature(msg, Buffer.concat([Uint8Array.of(0x02), der]))
      ).toThrow('invalid signature');
    });

    it.each(algs)(
      'rejects a short body without console output (alg %i)',
      alg => {
        const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
        try {
          const { k, sig } = setup(alg);
          expect(() =>
            k.publicKey.verifySignature(msg, sig.slice(0, sig.length - 1))
          ).toThrow('invalid signature');
          expect(spy).not.toHaveBeenCalled();
        } finally {
          spy.mockRestore();
        }
      }
    );

    it.each(algs)('rejects a long body (alg %i)', alg => {
      const { k, sig } = setup(alg);
      expect(() =>
        k.publicKey.verifySignature(msg, Buffer.concat([sig, Uint8Array.of(0)]))
      ).toThrow('invalid signature');
    });

    it.each(algs)('rejects an empty or tag-only signature (alg %i)', alg => {
      const { k } = setup(alg);
      expect(() => k.publicKey.verifySignature(msg, new Uint8Array())).toThrow(
        'empty signature'
      );
      expect(() => k.publicKey.verifySignature(msg, Uint8Array.of(1))).toThrow(
        'empty signature'
      );
    });
  });
});
