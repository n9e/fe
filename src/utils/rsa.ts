import JSEncrypt from 'jsencrypt';
import { gcm } from '@noble/ciphers/aes';
/**
 * rsa加密
 * @author: talon
 * @Date: 2023-07-05 15:06:44
 */
export function RsaEncry(data: any, publicKey: string) {
  // 使用 RSA 公钥加密 请求响应解密的key
  const myEncrypt = new JSEncrypt();
  myEncrypt.setPublicKey(atob(publicKey));
  const cryptRespKeyStr = myEncrypt.encrypt(data);
  return cryptRespKeyStr;
}

const passwordEnvelope = 'rsa-oaep-aes-gcm-v3:';
const passwordEnvelopeVersion = 3;

interface PasswordRSAConfig {
  RSAPublicKey: string;
  PasswordEnvelopeVersion?: number;
  PasswordEnvelopePublicKey?: string;
  PasswordChallenge?: string;
}

function encodeBase64(bytes: Uint8Array) {
  return btoa(Array.from(bytes, (value) => String.fromCharCode(value)).join(''));
}

export function rsaEncryptPassword(password: string, config: PasswordRSAConfig): string | false {
  try {
    if (config.PasswordEnvelopeVersion === passwordEnvelopeVersion) {
      if (!config.PasswordEnvelopePublicKey || !config.PasswordChallenge || !window.isSecureContext) return false;
      return encryptPasswordEnvelope(password, config.PasswordEnvelopePublicKey, config.PasswordChallenge);
    }
    const legacy = new JSEncrypt();
    legacy.setPublicKey(atob(config.RSAPublicKey));
    // JSEncrypt's legacy padding encodes each UTF-16 code unit separately.
    // Earlier previews advertised v2 without a challenge. A short password
    // can still use legacy login while those backends are being replaced.
    const modulus = legacy.getKey() as unknown as { n?: { bitLength(): number } };
    const legacyLimit = Math.ceil((modulus.n?.bitLength() ?? 0) / 8) - 11;
    let legacyLength = 0;
    for (let i = 0; i < password.length; i++) {
      const code = password.charCodeAt(i);
      legacyLength += code < 0x80 ? 1 : code < 0x800 ? 2 : 3;
    }
    if (legacyLength <= legacyLimit) {
      return legacy.encrypt(password);
    }
  } catch {
    return false;
  }
  return false;
}

function encryptPasswordEnvelope(password: string, publicKey: string, challenge: string) {
  const encoder = new TextEncoder();
  // RSA wraps 32 ASCII bytes, which are also the AES key on both sides.
  const key = encodeBase64(crypto.getRandomValues(new Uint8Array(24)));
  const envelope = new JSEncrypt();
  envelope.setPublicKey(atob(publicKey));
  const wrappedKey = envelope.encryptOAEP(key);
  if (!wrappedKey) return false;

  const nonce = crypto.getRandomValues(new Uint8Array(12));
  const aad = encoder.encode(passwordEnvelope + challenge);
  const ciphertext = gcm(encoder.encode(key), nonce, aad).encrypt(encoder.encode(password));
  const sealed = new Uint8Array(nonce.length + ciphertext.length);
  sealed.set(nonce);
  sealed.set(ciphertext, nonce.length);
  return `${passwordEnvelope}${challenge}~${wrappedKey}.${encodeBase64(sealed)}`;
}
