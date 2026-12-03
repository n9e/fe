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

const passwordEnvelope = 'rsa-oaep-aes-gcm:';
const passwordEnvelopeVersion = 2;

interface PasswordRSAConfig {
  RSAPublicKey: string;
  PasswordEnvelopeVersion?: number;
  PasswordEnvelopePublicKey?: string;
}

function encodeBase64(bytes: Uint8Array) {
  return btoa(Array.from(bytes, (value) => String.fromCharCode(value)).join(''));
}

export function rsaEncryptPassword(password: string, config: PasswordRSAConfig): string | false {
  try {
    const legacy = new JSEncrypt();
    legacy.setPublicKey(atob(config.RSAPublicKey));
    // JSEncrypt's legacy padding encodes each UTF-16 code unit separately.
    // Keep that format whenever it fits, including during mixed-version rolls.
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
    if (config.PasswordEnvelopeVersion !== passwordEnvelopeVersion || !config.PasswordEnvelopePublicKey) {
      return false;
    }
    const encoder = new TextEncoder();
    // Base64 gives JSEncrypt 32 ASCII bytes from 24 random bytes. Go uses the
    // same 32 bytes directly as the GCM key.
    const key = encodeBase64(crypto.getRandomValues(new Uint8Array(24)));
    const envelope = new JSEncrypt();
    envelope.setPublicKey(atob(config.PasswordEnvelopePublicKey));
    const wrappedKey = envelope.encryptOAEP(key);
    if (!wrappedKey) return false;

    const nonce = crypto.getRandomValues(new Uint8Array(12));
    const ciphertext = gcm(encoder.encode(key), nonce, encoder.encode(passwordEnvelope)).encrypt(encoder.encode(password));
    const sealed = new Uint8Array(nonce.length + ciphertext.length);
    sealed.set(nonce);
    sealed.set(ciphertext, nonce.length);
    return `${passwordEnvelope}${wrappedKey}.${encodeBase64(sealed)}`;
  } catch {
    return false;
  }
}
