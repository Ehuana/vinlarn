/* ═══════════════════════════════════════════
   server/payments/khqr.js
   EMVCo Merchant-Presented Mode / NBC Bakong KHQR
   TLV builder + CRC16-CCITT-FALSE + MD5 lookup key
   ═══════════════════════════════════════════ */

import { md5Hex } from "../crypto.js";

const encoder = new TextEncoder();

/**
 * Encodes a single EMVCo TLV element: 2-digit tag + 2-digit byte length + value.
 * @param {string} tag
 * @param {string} value
 */
export function tlv(tag, value) {
  const str = String(value);
  const byteLen = encoder.encode(str).length;
  if (byteLen > 99) {
    throw new Error(`KHQR TLV tag ${tag} exceeds 99 bytes (${byteLen})`);
  }
  return `${tag}${String(byteLen).padStart(2, "0")}${str}`;
}

/**
 * CRC16-CCITT-FALSE (poly 0x1021, init 0xFFFF, no reflection, no final XOR).
 * @param {string} payload
 */
export function crc16Ccitt(payload) {
  const bytes = encoder.encode(String(payload));
  let crc = 0xffff;
  for (let i = 0; i < bytes.length; i++) {
    crc ^= bytes[i] << 8;
    for (let bit = 0; bit < 8; bit++) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

/**
 * Formats transaction amount per EMVCo/KHQR rules (no thousands separators).
 * @param {number} amountMinor  USD cents (if USD) or whole Riel (if KHR)
 * @param {"USD"|"KHR"} currency
 */
export function formatKhqrAmount(amountMinor, currency) {
  if (currency === "KHR") {
    return String(Math.round(amountMinor));
  }
  // USD cents -> decimal string (e.g. 399 -> "3.99")
  return (amountMinor / 100).toFixed(2);
}

/**
 * Builds an EMVCo/KHQR dynamic (or static) payload string and its MD5 hash.
 *
 * Field layout (NBC Bakong KHQR Specification / EMVCo MPM v1.0):
 *  00: Payload Format Indicator ("01")
 *  01: Point of Initiation Method ("12" dynamic, "11" static)
 *  29 (individual) or 30 (merchant): Bakong Account Information
 *      00: Bakong Account ID (e.g. "name@bank")
 *      01: Merchant ID / Account Info (optional)
 *      02: Acquiring Bank (optional)
 *  52: Merchant Category Code (default "5999")
 *  53: Transaction Currency ("840" USD, "116" KHR)
 *  54: Transaction Amount (omitted if static with no amount)
 *  58: Country Code ("KH")
 *  59: Merchant Name (<=25 chars)
 *  60: Merchant City (<=15 chars)
 *  62: Additional Data Field Template (optional)
 *      01: Bill Number (order ref)
 *  99: Bakong Timestamp Template (dynamic QR)
 *      00: Creation timestamp (Unix ms, 13 digits)
 *      01: Expiration timestamp (Unix ms, 13 digits, optional)
 *  63: CRC16-CCITT-FALSE over everything up to and including "6304"
 *
 * @param {{
 *   accountId: string,
 *   accountType?: "individual" | "merchant",
 *   merchantId?: string | null,
 *   acquiringBank?: string | null,
 *   mcc?: string,
 *   currency: "USD" | "KHR",
 *   amountMinor?: number | null,
 *   merchantName: string,
 *   merchantCity: string,
 *   billNumber?: string | null,
 *   createdAtMs?: number | null,
 *   expiresAtMs?: number | null,
 *   dynamic?: boolean
 * }} opts
 */
export function buildKhqrPayload(opts) {
  const {
    accountId,
    accountType = "individual",
    merchantId = null,
    acquiringBank = null,
    mcc = "5999",
    currency = "USD",
    amountMinor = null,
    merchantName = "VinLarn",
    merchantCity = "Phnom Penh",
    billNumber = null,
    createdAtMs = null,
    expiresAtMs = null,
    dynamic = true
  } = opts;

  if (!accountId) {
    throw new Error("KHQR accountId is required");
  }
  const currencyCode = currency === "KHR" ? "116" : currency === "USD" ? "840" : null;
  if (!currencyCode) {
    throw new Error(`Unsupported KHQR currency: ${currency}`);
  }

  let accountBlock = tlv("00", accountId);
  if (merchantId) accountBlock += tlv("01", merchantId);
  if (acquiringBank) accountBlock += tlv("02", acquiringBank);

  const accountTag = accountType === "merchant" ? "30" : "29";

  const parts = [
    tlv("00", "01"),
    tlv("01", dynamic ? "12" : "11"),
    tlv(accountTag, accountBlock),
    tlv("52", String(mcc || "5999")),
    tlv("53", currencyCode)
  ];

  if (amountMinor !== null && amountMinor !== undefined) {
    parts.push(tlv("54", formatKhqrAmount(amountMinor, currency)));
  }

  parts.push(tlv("58", "KH"));
  parts.push(tlv("59", String(merchantName).slice(0, 25)));
  parts.push(tlv("60", String(merchantCity).slice(0, 15)));

  if (billNumber) {
    const addData = tlv("01", String(billNumber).slice(0, 25));
    parts.push(tlv("62", addData));
  }

  if (createdAtMs !== null && createdAtMs !== undefined) {
    let tsBlock = tlv("00", String(createdAtMs));
    if (expiresAtMs !== null && expiresAtMs !== undefined) {
      tsBlock += tlv("01", String(expiresAtMs));
    }
    parts.push(tlv("99", tsBlock));
  }

  const bodyWithCrcPrefix = parts.join("") + "6304";
  const crc = crc16Ccitt(bodyWithCrcPrefix);
  const payload = bodyWithCrcPrefix + crc;
  const md5 = md5Hex(payload);

  return { payload, md5, crc };
}
