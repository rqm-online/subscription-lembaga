/**
 * Calculates the CRC16-CCITT (0xFFFF) for a given string.
 * Polygon: 0x1021, Initial: 0xFFFF.
 */
function crc16(data: string): string {
  let crc = 0xffff;
  for (let i = 0; i < data.length; i++) {
    crc ^= data.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) {
      if ((crc & 0x8000) > 0) {
        crc = (crc << 1) ^ 0x1021;
      } else {
        crc = crc << 1;
      }
    }
  }
  const hex = (crc & 0xffff).toString(16).toUpperCase();
  return hex.padStart(4, "0");
}

interface EmvTag {
  tag: string;
  value: string;
}

/**
 * Parses root-level EMVCo QRIS TLV tags cleanly without string-matching ambiguity.
 */
function parseEmvTlv(payload: string): EmvTag[] | null {
  const tags: EmvTag[] = [];
  let cursor = 0;

  while (cursor + 4 <= payload.length) {
    const tag = payload.slice(cursor, cursor + 2);
    const lenStr = payload.slice(cursor + 2, cursor + 4);
    if (!/^\d{2}$/.test(tag) || !/^\d{2}$/.test(lenStr)) {
      return null;
    }
    const len = Number(lenStr);
    const valueStart = cursor + 4;
    const valueEnd = valueStart + len;
    if (valueEnd > payload.length) {
      return null;
    }
    tags.push({ tag, value: payload.slice(valueStart, valueEnd) });
    cursor = valueEnd;
  }

  return cursor === payload.length ? tags : null;
}

function encodeEmvTag(tag: string, value: string): string {
  const len = value.length.toString().padStart(2, "0");
  return `${tag}${len}${value}`;
}

/**
 * Converts a Static QRIS string to a Dynamic QRIS string with a validated positive integer amount.
 */
export function generateDynamicQRIS(staticQRIS: string, nominal: number): string {
  const trimmed = staticQRIS?.trim();
  if (!trimmed) return "";

  const cleanNominal = Math.floor(nominal);
  if (!Number.isFinite(nominal) || cleanNominal <= 0) {
    return trimmed;
  }

  try {
    const parsed = parseEmvTlv(trimmed);
    if (!parsed) {
      return trimmed;
    }

    const withoutCrc = parsed.filter((entry) => entry.tag !== "63");
    const updatedTags: EmvTag[] = [];
    let inserted54 = false;
    const amountStr = cleanNominal.toString();

    for (const entry of withoutCrc) {
      if (entry.tag === "01") {
        updatedTags.push({ tag: "01", value: "12" });
      } else if (entry.tag === "54") {
        updatedTags.push({ tag: "54", value: amountStr });
        inserted54 = true;
      } else if (entry.tag === "58") {
        if (!inserted54) {
          updatedTags.push({ tag: "54", value: amountStr });
          inserted54 = true;
        }
        updatedTags.push(entry);
      } else {
        updatedTags.push(entry);
      }
    }

    if (!inserted54) {
      updatedTags.push({ tag: "54", value: amountStr });
    }

    const bodyWithCrcPrefix =
      updatedTags.map((t) => encodeEmvTag(t.tag, t.value)).join("") + "6304";
    return bodyWithCrcPrefix + crc16(bodyWithCrcPrefix);
  } catch (error) {
    console.error("Error generating dynamic QRIS:", error);
    return trimmed;
  }
}

export function validateAndExtractQrisInfo(payload: string): {
  valid: boolean;
  merchantName?: string;
  merchantCity?: string;
  error?: string;
} {
  const trimmed = payload?.trim();
  if (!trimmed) {
    return { valid: false, error: "String QRIS kosong." };
  }
  const parsed = parseEmvTlv(trimmed);
  if (!parsed) {
    return { valid: false, error: "Format payload QRIS tidak valid (bukan standar EMVCo TLV)." };
  }

  const tag00 = parsed.find((t) => t.tag === "00")?.value;
  if (tag00 !== "01") {
    return { valid: false, error: "Header payload QRIS tidak valid (Tag 00 harus 01)." };
  }

  const hasQrisDomain = parsed.some(
    (t) =>
      Number(t.tag) >= 26 &&
      Number(t.tag) <= 51 &&
      t.value.toUpperCase().includes("QRIS")
  );
  if (!hasQrisDomain) {
    return { valid: false, error: "QR Code bukan merupakan QRIS standar Indonesia." };
  }

  const crcTag = parsed.find((t) => t.tag === "63");
  if (crcTag && trimmed.length > 4) {
    const bodyWithoutCrc = trimmed.slice(0, -4);
    const computed = crc16(bodyWithoutCrc);
    if (computed !== crcTag.value.toUpperCase()) {
      return { valid: false, error: "Checksum CRC16 QRIS tidak cocok." };
    }
  }

  const merchantName = parsed.find((t) => t.tag === "59")?.value?.trim();
  const merchantCity = parsed.find((t) => t.tag === "60")?.value?.trim();
  return { valid: true, merchantName, merchantCity };
}

export const STATIC_QRIS = "00020101021126610014COM.GO-JEK.WWW01189360091435157603750210G5157603750303UMI51440014ID.CO.QRIS.WWW0215ID10265724678210303UMI5204839853033605802ID5925Rumah Quran Muharrik, TRG6005GARUT61054415162140703A0111036216304F3E0";
