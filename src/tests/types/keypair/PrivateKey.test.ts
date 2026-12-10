import * as Crypto from 'crypto';
import { expect } from 'vitest';

import {
  Conversions,
  KeyAlgorithm,
  PrivateKey,
  PublicKey
} from '../../../types';

// The node run sets `environment: 'node'`, so `window` exists only under
// `--browser`.
const isBrowser = typeof window !== 'undefined';

describe('PrivateKey', () => {
  it('should generate PEM file for Secp256K1 correctly', () => {
    const signKeyPair = PrivateKey.generate(KeyAlgorithm.SECP256K1);

    const publicKeyInPem = signKeyPair.publicKey.toPem();
    const privateKeyInPem = signKeyPair.toPem();

    expect(
      PublicKey.fromPem(publicKeyInPem, KeyAlgorithm.SECP256K1).toHex()
    ).to.deep.eq(signKeyPair.publicKey.toHex());
    expect(
      PublicKey.fromPem(publicKeyInPem, KeyAlgorithm.SECP256K1).bytes()
    ).to.deep.eq(signKeyPair.publicKey.bytes());
    expect(
      PrivateKey.fromPem(privateKeyInPem, KeyAlgorithm.SECP256K1).toBytes()
    ).to.deep.eq(signKeyPair.toBytes());
    expect(
      PrivateKey.fromPem(
        privateKeyInPem,
        KeyAlgorithm.SECP256K1
      ).publicKey.toHex()
    ).to.deep.eq(signKeyPair.publicKey.toHex());
  });

  it('should generate correct account from Secp256K1 PEM file', () => {
    const privateKeyInPem = PrivateKey.fromPem(
      `-----BEGIN EC PRIVATE KEY-----
MHQCAQEEIBxq/oiMjAURmCRMhOP/5g7WF33rIKaORGkRoc9wQgRGoAcGBSuBBAAK
oUQDQgAEe8qaKb3KxL2VXpkwrUlNBAHPQwQeU3unZLV8CdMLp2aGaoLUfprph8Yt
cs0BmUY0rz+KBwlNMWYL9fR/hoFl8Q==
-----END EC PRIVATE KEY-----`,
      KeyAlgorithm.SECP256K1
    );

    expect(privateKeyInPem.publicKey.toHex()).to.equal(
      '02037bca9a29bdcac4bd955e9930ad494d0401cf43041e537ba764b57c09d30ba766'
    );
  });

  it('should generate PEM file for Ed25519 correctly', () => {
    const naclKeyPair = PrivateKey.generate(KeyAlgorithm.ED25519);
    const publicKeyInPem = naclKeyPair.publicKey.toPem();
    const privateKeyInPem = naclKeyPair.toPem();

    const signPrivateKeyPair2 = PrivateKey.fromPem(
      privateKeyInPem,
      KeyAlgorithm.ED25519
    );
    const signPublicKeyPair2 = PublicKey.fromPem(
      publicKeyInPem,
      KeyAlgorithm.ED25519
    );

    expect(Conversions.encodeBase64(naclKeyPair.publicKey.bytes())).to.equal(
      Conversions.encodeBase64(signPublicKeyPair2.bytes())
    );
    expect(Conversions.encodeBase64(signPrivateKeyPair2.toBytes())).to.equal(
      Conversions.encodeBase64(signPrivateKeyPair2.toBytes())
    );
  });

  // Cross-checks the SDK's PEM/DER output against Node's own crypto. Node-only
  // by construction, so it is skipped rather than failed in the browser run.
  it.skipIf(isBrowser)(
    'should produce Ed25519 PEM that Node crypto reads back identically',
    () => {
      const naclKeyPair = PrivateKey.generate(KeyAlgorithm.ED25519);
      const publicKeyInPem = naclKeyPair.publicKey.toPem();
      const privateKeyInPem = naclKeyPair.toPem();

      // import pem file to nodejs std library
      const pubKeyImported = Crypto.createPublicKey(publicKeyInPem);
      const priKeyImported = Crypto.createPrivateKey(privateKeyInPem);
      expect(pubKeyImported.asymmetricKeyType).to.equal('ed25519');

      // expect nodejs std lib export the same pem.
      const publicKeyInPemFromNode = pubKeyImported.export({
        type: 'spki',
        format: 'pem'
      });
      const privateKeyInPemFromNode = priKeyImported.export({
        type: 'pkcs8',
        format: 'pem'
      });
      expect(publicKeyInPemFromNode).to.equal(publicKeyInPem);
      expect(privateKeyInPemFromNode).to.equal(privateKeyInPem);

      // expect both of they generate the same signature
      const message = Buffer.from('hello world');
      const signatureByNode = Crypto.sign(null, message, priKeyImported);
      const signatureByNacl = naclKeyPair.sign(message);
      expect(Conversions.encodeBase64(signatureByNode)).to.eq(
        Conversions.encodeBase64(signatureByNacl)
      );

      expect(Crypto.verify(null, message, pubKeyImported, signatureByNode)).to
        .true;
    }
  );

  describe('secrecy', () => {
    const algs = [KeyAlgorithm.ED25519, KeyAlgorithm.SECP256K1];

    it.each(algs)('JSON.stringify omits the key bytes (alg %i)', alg => {
      const k = PrivateKey.generate(alg);
      const seedHex = Conversions.encodeBase16(k.toBytes());
      const json = JSON.stringify(k);

      expect(json).toBe(JSON.stringify({ alg, pub: k.publicKey.toHex() }));
      expect(json).not.toContain(seedHex);
      expect(json).not.toContain('"0":');
    });

    it('JSON.stringify of a nested key omits the key bytes', () => {
      const k = PrivateKey.generate(KeyAlgorithm.ED25519);
      const json = JSON.stringify({ wallet: { key: k } });

      expect(json).not.toContain(Conversions.encodeBase16(k.toBytes()));
      expect(json).not.toContain('"0":');
    });

    it.skipIf(isBrowser).each(algs)(
      'util.inspect omits the key bytes (alg %i)',
      async alg => {
        const { inspect } = await import('util');
        const k = PrivateKey.generate(alg);
        const out = inspect(k, { depth: 10, showHidden: true });

        expect(out).toBe(
          `PrivateKey { alg: ${alg}, pub: '${k.publicKey.toHex()}' }`
        );
      }
    );

    it.each(algs)(
      'the inner key holds no enumerable key bytes (alg %i)',
      alg => {
        const k = PrivateKey.generate(alg);

        expect(JSON.stringify((k as any).priv)).toBe('{}');
        expect(JSON.stringify({ ...k })).not.toContain('"0":');
      }
    );

    it.each(algs)('toBytes returns a copy (alg %i)', alg => {
      const k = PrivateKey.generate(alg);
      const before = k.toBytes();
      const b = k.toBytes();
      b.fill(0);

      expect(k.toBytes()).toEqual(before);
      expect(k.toBytes()).not.toBe(k.toBytes());

      const msg = Uint8Array.from([1, 2, 3]);
      expect(() => k.sign(msg)).not.toThrow();
      expect(
        k.publicKey.verifySignature(msg, k.signAndAddAlgorithmBytes(msg))
      ).toBe(true);
    });

    it.each(algs)('fromHex round-trips toBytes (alg %i)', alg => {
      const k = PrivateKey.generate(alg);
      const hex = Conversions.encodeBase16(k.toBytes());

      expect(PrivateKey.fromHex(hex, alg).publicKey.toHex()).toBe(
        k.publicKey.toHex()
      );
    });
  });

  describe('fromHex', () => {
    const algs = [KeyAlgorithm.ED25519, KeyAlgorithm.SECP256K1];
    const msg = 'Invalid private key hex: expected 64 hex characters';

    it.each(algs)('rejects non-hex without echoing it (alg %i)', alg => {
      let thrown: Error | undefined;
      try {
        PrivateKey.fromHex('zz' + '1'.repeat(62), alg);
      } catch (e) {
        thrown = e as Error;
      }

      expect(thrown?.message).toBe(msg);
      expect(thrown?.message).not.toContain('zz');
      expect(thrown?.message).not.toContain('index');
    });

    it.each(algs)('rejects a wrong length (alg %i)', alg => {
      expect(() => PrivateKey.fromHex('ab'.repeat(31), alg)).toThrow(msg);
    });

    it.each(algs)('accepts uppercase hex (alg %i)', alg => {
      const k = PrivateKey.generate(alg);
      const hex = Conversions.encodeBase16(k.toBytes()).toUpperCase();

      expect(PrivateKey.fromHex(hex, alg).publicKey.toHex()).toBe(
        k.publicKey.toHex()
      );
    });
  });

  describe('fromPem line whitespace', () => {
    const original = PrivateKey.generate(KeyAlgorithm.ED25519);
    const pem = original.toPem();
    const lines = pem.trim().split(/\r?\n/);
    const header = lines[0];
    const footer = lines[lines.length - 1];
    const body = lines.slice(1, -1).join('');
    const wrapped = body.match(/.{1,32}/g) as string[];
    const load = (text: string) =>
      PrivateKey.fromPem(text, KeyAlgorithm.ED25519).toBytes();
    const build = (bodyLines: string[], eol = '\n') =>
      [header, ...bodyLines, footer].join(eol) + eol;

    it('loads the PEM written by toPem()', () => {
      expect(load(pem)).to.deep.equal(original.toBytes());
    });

    it('loads CRLF line endings', () => {
      expect(load(build(wrapped, '\r\n'))).to.deep.equal(original.toBytes());
    });

    it('loads trailing spaces on a middle body line', () => {
      const text = build([wrapped[0] + '  ', ...wrapped.slice(1)]);
      expect(load(text)).to.deep.equal(original.toBytes());
    });

    it('loads an indented PEM', () => {
      const indented = [header, ...wrapped, footer]
        .map(l => '    ' + l)
        .join('\n');
      expect(load(indented)).to.deep.equal(original.toBytes());
    });

    it('loads a tab after a body line', () => {
      const text = build([wrapped[0] + '\t', ...wrapped.slice(1)]);
      expect(load(text)).to.deep.equal(original.toBytes());
    });

    it('rejects a space inside a body line', () => {
      const text = build([
        wrapped[0].slice(0, 10) + ' ' + wrapped[0].slice(10),
        ...wrapped.slice(1)
      ]);
      expect(() => load(text)).to.throw('Invalid base64 string');
    });
  });
});
