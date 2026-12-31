import { createCipheriv, createDecipheriv, createHash, randomBytes } from "crypto";

const ENC_PREFIX = "enc:v1:";

function deriveInfraKey(): Buffer {
  const secret = process.env.BETTER_AUTH_SECRET?.trim();
  if (!secret || secret.length < 16) {
    throw new Error("BETTER_AUTH_SECRET belum disetel untuk enkripsi kredensial infrastruktur.");
  }
  return createHash("sha256")
    .update(`superadmin-infra-v1:${secret}`)
    .digest();
}

export function encryptInfraSecret(plaintext: string): string {
  const trimmed = plaintext.trim();
  if (!trimmed) return "";
  const key = deriveInfraKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = Buffer.concat([cipher.update(trimmed, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${ENC_PREFIX}${iv.toString("base64")}:${tag.toString("base64")}:${ciphertext.toString("base64")}`;
}

export function tryDecryptInfraSecret(stored?: string | null): {
  ok: boolean;
  value: string;
  failed: boolean;
} {
  if (!stored) return { ok: true, value: "", failed: false };
  if (!stored.startsWith(ENC_PREFIX)) {
    return { ok: true, value: stored, failed: false };
  }
  try {
    const rest = stored.slice(ENC_PREFIX.length);
    const parts = rest.split(":");
    if (parts.length !== 3) return { ok: false, value: "", failed: true };
    const [ivB64, tagB64, dataB64] = parts;
    const key = deriveInfraKey();
    const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(ivB64, "base64"));
    decipher.setAuthTag(Buffer.from(tagB64, "base64"));
    const plain = Buffer.concat([
      decipher.update(Buffer.from(dataB64, "base64")),
      decipher.final(),
    ]);
    return { ok: true, value: plain.toString("utf8"), failed: false };
  } catch {
    return { ok: false, value: "", failed: true };
  }
}

export function decryptInfraSecret(stored?: string | null): string {
  return tryDecryptInfraSecret(stored).value;
}

export function validateRemoteDbUrl(raw?: string | null): {
  ok: boolean;
  value: string | null;
  error?: string;
} {
  const trimmed = (raw || "").trim();
  if (!trimmed) {
    return { ok: true, value: null };
  }
  try {
    const parsed = new URL(trimmed);
    const proto = parsed.protocol.toLowerCase();
    if (proto !== "libsql:" && proto !== "https:") {
      return {
        ok: false,
        value: null,
        error: "Link Database wajib terenkripsi dan diawali libsql:// atau https:// (tidak boleh http:// atau file:).",
      };
    }
    return { ok: true, value: trimmed };
  } catch {
    return {
      ok: false,
      value: null,
      error: "Format Link Database tidak valid (contoh: libsql://nama-db.turso.io).",
    };
  }
}

export function validateWebUrl(
  raw?: string | null,
  label: string = "URL"
): {
  ok: boolean;
  value: string | null;
  error?: string;
} {
  const trimmed = (raw || "").trim();
  if (!trimmed) {
    return { ok: true, value: null };
  }
  try {
    const parsed = new URL(trimmed);
    const proto = parsed.protocol.toLowerCase();
    if (proto !== "https:" && proto !== "http:") {
      return {
        ok: false,
        value: null,
        error: `${label} harus diawali https:// atau http://.`,
      };
    }
    return { ok: true, value: trimmed };
  } catch {
    return {
      ok: false,
      value: null,
      error: `Format ${label} tidak valid.`,
    };
  }
}

export function validateVercelDeployHookUrl(raw?: string | null): {
  ok: boolean;
  value: string | null;
  error?: string;
} {
  const trimmed = (raw || "").trim();
  if (!trimmed) {
    return { ok: true, value: null };
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol.toLowerCase() !== "https:") {
      return {
        ok: false,
        value: null,
        error: "Vercel Deploy Hook URL wajib menggunakan https://.",
      };
    }
    if (
      parsed.hostname.toLowerCase() !== "api.vercel.com" ||
      !parsed.pathname.startsWith("/v1/integrations/deploy/")
    ) {
      return {
        ok: false,
        value: null,
        error: "Deploy Hook URL harus berupa URL resmi https://api.vercel.com/v1/integrations/deploy/...",
      };
    }
    return { ok: true, value: trimmed };
  } catch {
    return {
      ok: false,
      value: null,
      error: "Format Vercel Deploy Hook URL tidak valid.",
    };
  }
}
