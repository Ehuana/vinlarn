/* ═══════════════════════════════════════════
   server/ids.js — Cryptographic IDs & tokens
   ═══════════════════════════════════════════ */

const BASE32_ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

function randomBase32(length) {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let out = "";
  for (let i = 0; i < length; i++) {
    out += BASE32_ALPHABET[bytes[i] & 31];
  }
  return out;
}

export function generateOrderId() {
  return "ord_" + randomBase32(26);
}

export function generateOrderRef() {
  return "VL-" + randomBase32(6);
}

/** 32 random bytes encoded as unpadded base64url (256-bit entropy). */
export function generateAccessToken() {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}
