/** @jest-environment jsdom */

import { constants, createDecipheriv, generateKeyPairSync, privateDecrypt } from 'node:crypto';
import { TextEncoder } from 'node:util';
import JSEncrypt from 'jsencrypt';
import { rsaEncryptPassword } from './rsa';

test('the RSA envelope preserves a Unicode password longer than one RSA block', () => {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const publicKeyBase64 = Buffer.from(publicKey.export({ type: 'spki', format: 'pem' })).toString('base64');
  const legacy = generateKeyPairSync('rsa', { modulusLength: 1024 });
  const config = {
    RSAPublicKey: Buffer.from(legacy.publicKey.export({ type: 'spki', format: 'pem' })).toString('base64'),
    PasswordEnvelopeVersion: 2,
    PasswordEnvelopePublicKey: publicKeyBase64,
  };
  const clear = 'T' + '🦉'.repeat(63);
  const originalTextEncoder = globalThis.TextEncoder;
  globalThis.TextEncoder = TextEncoder;
  try {
    expect(rsaEncryptPassword(clear, { RSAPublicKey: config.RSAPublicKey })).toBe(false);
    const encrypted = rsaEncryptPassword(clear, config);
    const prefix = 'rsa-oaep-aes-gcm:';
    expect(encrypted).not.toBe(false);
    expect((encrypted as string).startsWith(prefix)).toBe(true);
    const [wrappedKey, payload] = (encrypted as string).slice(prefix.length).split('.');

    const key = privateDecrypt({ key: privateKey, padding: constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' }, Buffer.from(wrappedKey, 'base64'));
    const sealed = Buffer.from(payload, 'base64');
    const decipher = createDecipheriv('aes-256-gcm', key, sealed.subarray(0, 12));
    decipher.setAAD(Buffer.from(prefix));
    decipher.setAuthTag(sealed.subarray(-16));
    const decoded = Buffer.concat([decipher.update(sealed.subarray(12, -16)), decipher.final()]);
    expect(decoded.toString('utf8')).toBe(clear);
  } finally {
    globalThis.TextEncoder = originalTextEncoder;
  }
});

test('legacy backends can still decrypt short Unicode passwords during a roll', () => {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 1024 });
  const RSAPublicKey = Buffer.from(publicKey.export({ type: 'spki', format: 'pem' })).toString('base64');
  const legacy = new JSEncrypt();
  legacy.setPrivateKey(privateKey.export({ type: 'pkcs1', format: 'pem' }).toString());
  const password = '渔舟 Éclang9';
  for (const config of [{ RSAPublicKey }, { RSAPublicKey, PasswordEnvelopeVersion: 2, PasswordEnvelopePublicKey: RSAPublicKey }]) {
    const encrypted = rsaEncryptPassword(password, config);
    expect(encrypted).not.toBe(false);
    expect(legacy.decrypt(encrypted as string)).toBe(password);
  }
});
