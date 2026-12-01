import * as Crypto from 'crypto';
import { expect } from 'vitest';

import { KeyAlgorithm, PrivateKey, PublicKey } from '../../../types';

const isBrowser = typeof window !== 'undefined';

const ED = KeyAlgorithm.ED25519;
const SECP = KeyAlgorithm.SECP256K1;

const body = (pem: string) =>
  pem
    .split('\n')
    .filter(line => !line.startsWith('---'))
    .join('');
const b64 = (bytes: Uint8Array) => Buffer.from(bytes).toString('base64');
const wrap = (label: string, base64: string) =>
  `-----BEGIN ${label}-----\n${base64}\n-----END ${label}-----\n`;
const seedOf = (k: PrivateKey) => k.toBytes();
const pubOf = (k: PrivateKey) => k.publicKey.bytes().slice(1);

const UNCOMPRESSED_SPKI =
  'MFYwEAYHKoZIzj0CAQYFK4EEAAoDQgAEj1fgdbpNbt06EY/8C+wbBXq6VvG+vCVDNl74LvVAmXfpdzCWFKbdrnIlX3EFDxkd9qpk35F/kLcqV3rDn/u3dg==';
const UNCOMPRESSED_SPKI_OFF_CURVE =
  'MFYwEAYHKoZIzj0CAQYFK4EEAAoDQgAEj1fgdbpNbt06EY/8C+wbBXq6VvG+vCVDNl74LvVAmXfpdzCWFKbdrnIlX3EFDxkd9qpk35F/kLcqV3rDn/u3dw==';

describe('legacy key forms', () => {
  const k = PrivateKey.generate(ED);
  const s = PrivateKey.generate(SECP);

  const expectSameEd = (imported: PrivateKey) => {
    expect(imported.publicKey.toHex()).toBe(k.publicKey.toHex());
    expect(Buffer.from(imported.toBytes()).toString('hex')).toBe(
      Buffer.from(k.toBytes()).toString('hex')
    );
  };

  it('imports Ed25519 PKCS#8 PEM', () => {
    expectSameEd(PrivateKey.fromPem(k.toPem(), ED));
  });

  it('imports Ed25519 headerless PKCS#8', () => {
    expectSameEd(PrivateKey.fromPem(body(k.toPem()), ED));
  });

  it('imports Ed25519 raw 32-byte seed', () => {
    expectSameEd(PrivateKey.fromPem(b64(seedOf(k)), ED));
  });

  it('imports Ed25519 seed||pub headerless', () => {
    const both = Buffer.concat([seedOf(k), pubOf(k)]);
    expectSameEd(PrivateKey.fromPem(b64(both), ED));
  });

  it('imports Ed25519 seed||pub under PRIVATE KEY', () => {
    const both = Buffer.concat([seedOf(k), pubOf(k)]);
    expectSameEd(PrivateKey.fromPem(wrap('PRIVATE KEY', b64(both)), ED));
  });

  it('imports Ed25519 SPKI PEM', () => {
    expect(PublicKey.fromPem(k.publicKey.toPem(), ED).toHex()).toBe(
      k.publicKey.toHex()
    );
  });

  it('imports Ed25519 headerless SPKI', () => {
    expect(PublicKey.fromPem(body(k.publicKey.toPem()), ED).toHex()).toBe(
      k.publicKey.toHex()
    );
  });

  it('imports Ed25519 raw 32-byte public', () => {
    expect(PublicKey.fromPem(b64(pubOf(k)), ED).toHex()).toBe(
      k.publicKey.toHex()
    );
  });

  it('imports Ed25519 seed||pub as public', () => {
    const both = Buffer.concat([seedOf(k), pubOf(k)]);
    expect(PublicKey.fromPem(b64(both), ED).toHex()).toBe(k.publicKey.toHex());
  });

  it.skipIf(isBrowser)('imports a Node Ed25519 PKCS#8 key', () => {
    const { privateKey, publicKey } = Crypto.generateKeyPairSync('ed25519');
    const pem = privateKey.export({ type: 'pkcs8', format: 'pem' }) as string;
    const spki = publicKey.export({ type: 'spki', format: 'der' });
    expect(PrivateKey.fromPem(pem, ED).publicKey.toHex()).toBe(
      '01' + spki.subarray(12).toString('hex')
    );
  });

  it('imports secp256k1 SEC1 PEM', () => {
    const imported = PrivateKey.fromPem(s.toPem(), SECP);
    expect(imported.publicKey.toHex()).toBe(s.publicKey.toHex());
    expect(Buffer.from(imported.toBytes()).toString('hex')).toBe(
      Buffer.from(s.toBytes()).toString('hex')
    );
  });

  it('imports secp256k1 headerless SEC1 and SPKI', () => {
    expect(PrivateKey.fromPem(body(s.toPem()), SECP).publicKey.toHex()).toBe(
      s.publicKey.toHex()
    );
    expect(PublicKey.fromPem(body(s.publicKey.toPem()), SECP).toHex()).toBe(
      s.publicKey.toHex()
    );
  });

  it.skipIf(isBrowser)('imports a Node secp256k1 SEC1 key', () => {
    const { privateKey, publicKey } = Crypto.generateKeyPairSync('ec', {
      namedCurve: 'secp256k1'
    });
    const pem = privateKey.export({ type: 'sec1', format: 'pem' }) as string;
    const spki = publicKey.export({ type: 'spki', format: 'der' });
    const uncompressed = spki.subarray(spki.length - 65);
    const compressed = Buffer.concat([
      Buffer.from([uncompressed[64] % 2 === 0 ? 2 : 3]),
      uncompressed.subarray(1, 33)
    ]);
    expect(PrivateKey.fromPem(pem, SECP).publicKey.toHex()).toBe(
      '02' + compressed.toString('hex')
    );
  });

  it('imports CRLF line endings', () => {
    expectSameEd(PrivateKey.fromPem(k.toPem().replace(/\n/g, '\r\n'), ED));
    expect(
      PrivateKey.fromPem(
        s.toPem().replace(/\n/g, '\r\n'),
        SECP
      ).publicKey.toHex()
    ).toBe(s.publicKey.toHex());
  });

  it('imports Ed25519 PKCS#8 with NULL algorithm parameters', () => {
    const prefix = Buffer.from('3030020100300706032b6570050004220420', 'hex');
    const der = Buffer.concat([prefix, seedOf(k)]);
    expectSameEd(PrivateKey.fromPem(wrap('PRIVATE KEY', b64(der)), ED));
  });

  it('imports a bare Ed25519 CurvePrivateKey OCTET STRING', () => {
    const der = Buffer.concat([Buffer.from([0x04, 0x20]), seedOf(k)]);
    expectSameEd(PrivateKey.fromPem(b64(der), ED));
  });

  it('imports Ed25519 SPKI with NULL algorithm parameters', () => {
    const prefix = Buffer.from('302c300706032b65700500032100', 'hex');
    const der = Buffer.concat([prefix, pubOf(k)]);
    expect(PublicKey.fromPem(wrap('PUBLIC KEY', b64(der)), ED).toHex()).toBe(
      k.publicKey.toHex()
    );
  });
});

describe('rejected bodies', () => {
  it('rejects a public PEM as a private key', () => {
    expect(() =>
      PrivateKey.fromPem(PrivateKey.generate(ED).publicKey.toPem(), ED)
    ).toThrow('Not an Ed25519 private key');
  });

  it('rejects a private PEM as a public key', () => {
    expect(() =>
      PublicKey.fromPem(PrivateKey.generate(ED).toPem(), ED)
    ).toThrow('Not an Ed25519 public key');
  });

  it('rejects secp SEC1 as Ed25519 private', () => {
    expect(() =>
      PrivateKey.fromPem(PrivateKey.generate(SECP).toPem(), ED)
    ).toThrow('Not an Ed25519 private key');
  });

  it('rejects secp SPKI as Ed25519 public', () => {
    expect(() =>
      PublicKey.fromPem(PrivateKey.generate(SECP).publicKey.toPem(), ED)
    ).toThrow('Not an Ed25519 public key');
  });

  it.skipIf(isBrowser)('rejects secp PKCS#8 as Ed25519 private', () => {
    const { privateKey } = Crypto.generateKeyPairSync('ec', {
      namedCurve: 'secp256k1'
    });
    const pem = privateKey.export({ type: 'pkcs8', format: 'pem' }) as string;
    expect(() => PrivateKey.fromPem(pem, ED)).toThrow(
      'Not an Ed25519 private key'
    );
  });

  it('rejects a 64-byte body that is not seed||pub', () => {
    const k = PrivateKey.generate(ED);
    const bad = b64(Buffer.concat([seedOf(k), pubOf(PrivateKey.generate(ED))]));
    expect(() => PrivateKey.fromPem(bad, ED)).toThrow(
      'Not an Ed25519 private key'
    );
    expect(() => PublicKey.fromPem(bad, ED)).toThrow(
      'Not an Ed25519 public key'
    );
  });

  it('rejects a PKCS#8 body cut to 32 bytes', () => {
    const der = Buffer.from(body(PrivateKey.generate(ED).toPem()), 'base64');
    const cut = b64(der.subarray(0, 32));
    expect(() => PrivateKey.fromPem(cut, ED)).toThrow(
      'Not an Ed25519 private key'
    );
    expect(() => PublicKey.fromPem(cut, ED)).toThrow(
      'Not an Ed25519 public key'
    );
  });

  it('rejects an SPKI body cut to 32 bytes', () => {
    const der = Buffer.from(
      body(PrivateKey.generate(ED).publicKey.toPem()),
      'base64'
    );
    const cut = b64(der.subarray(0, 32));
    expect(() => PrivateKey.fromPem(cut, ED)).toThrow(
      'Not an Ed25519 private key'
    );
    expect(() => PublicKey.fromPem(cut, ED)).toThrow(
      'Not an Ed25519 public key'
    );
  });

  it('rejects an X25519 OID of the same length', () => {
    const der = Buffer.from(body(PrivateKey.generate(ED).toPem()), 'base64');
    der[11] = 0x6e;
    expect(() => PrivateKey.fromPem(wrap('PRIVATE KEY', b64(der)), ED)).toThrow(
      'Not an Ed25519 private key'
    );
  });

  it('rejects an X25519 SPKI as an Ed25519 public key', () => {
    const der = Buffer.from(
      body(PrivateKey.generate(ED).publicKey.toPem()),
      'base64'
    );
    der[8] = 0x6e;
    expect(() => PublicKey.fromPem(wrap('PUBLIC KEY', b64(der)), ED)).toThrow(
      'Not an Ed25519 public key'
    );
  });

  it('rejects a truncated PKCS#8 body', () => {
    const der = Buffer.from(body(PrivateKey.generate(ED).toPem()), 'base64');
    expect(() =>
      PrivateKey.fromPem(wrap('PRIVATE KEY', b64(der.subarray(0, 40))), ED)
    ).toThrow('Not an Ed25519 private key');
  });

  it('rejects an off-curve raw public key', () => {
    expect(() =>
      PublicKey.fromPem(b64(Buffer.from('f'.repeat(64), 'hex')), ED)
    ).toThrow('Invalid Ed25519 public key');
  });

  it('rejects an Ed25519 SPKI as secp256k1', () => {
    expect(() =>
      PublicKey.fromPem(PrivateKey.generate(ED).publicKey.toPem(), SECP)
    ).toThrow();
  });
});

describe('secp256k1 points', () => {
  it('normalises an uncompressed SPKI to a compressed key', () => {
    const key = PublicKey.fromPem(wrap('PUBLIC KEY', UNCOMPRESSED_SPKI), SECP);
    expect(key.bytes().length).toBe(34);
    expect(key.toHex()).toBe(
      '02028f57e075ba4d6edd3a118ffc0bec1b057aba56f1bebc2543365ef82ef5409977'
    );
    expect(key.accountHash().toPrefixedString()).toBe(
      'account-hash-5b379681e6e18e5ca4bad4c792c656fe68c55239d980dc0c50f3f8ff0acebedd'
    );
    expect(PublicKey.fromHex(key.toHex()).toHex()).toBe(key.toHex());
  });

  it('rejects an off-curve uncompressed SPKI', () => {
    expect(() =>
      PublicKey.fromPem(wrap('PUBLIC KEY', UNCOMPRESSED_SPKI_OFF_CURVE), SECP)
    ).toThrow('Invalid secp256k1 public key');
  });

  it('skips an EC PARAMETERS block before the key', () => {
    const s = PrivateKey.generate(SECP);
    const pem =
      '-----BEGIN EC PARAMETERS-----\nBgUrgQQACg==\n-----END EC PARAMETERS-----\n' +
      s.toPem();
    expect(PrivateKey.fromPem(pem, SECP).publicKey.toHex()).toBe(
      s.publicKey.toHex()
    );
  });
});
