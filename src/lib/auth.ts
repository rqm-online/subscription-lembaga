import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { db } from "@/db";

function normalizeOrigin(raw?: string | null): string | null {
  if (!raw || !raw.trim()) return null;
  const trimmed = raw.trim();
  const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    return new URL(withProto).origin;
  } catch {
    return null;
  }
}

function isLocalOrigin(origin: string): boolean {
  return /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin);
}

function isValidHostHeader(host: string): boolean {
  return /^[a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(\.[a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*(:[0-9]{1,5})?$/.test(
    host
  );
}

function addHostSiblingVariants(origins: Set<string>, origin: string): void {
  origins.add(origin);
  try {
    const parsed = new URL(origin);
    if (isLocalOrigin(origin)) return;
    if (parsed.hostname.startsWith("www.")) {
      origins.add(`${parsed.protocol}//${parsed.host.slice(4)}`);
    } else if (parsed.hostname.includes(".")) {
      origins.add(`${parsed.protocol}//www.${parsed.host}`);
    }
  } catch {
    // Abaikan URL tidak valid
  }
}

export function buildStaticTrustedOrigins(): string[] {
  const origins = new Set<string>([
    "https://*.vercel.app",
    "http://localhost:*",
    "http://127.0.0.1:*",
  ]);

  const candidates = [
    process.env.BETTER_AUTH_URL,
    process.env.NEXT_PUBLIC_APP_URL,
    process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : undefined,
    process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : undefined,
    process.env.VERCEL_BRANCH_URL ? `https://${process.env.VERCEL_BRANCH_URL}` : undefined,
    ...(process.env.BETTER_AUTH_TRUSTED_ORIGINS?.split(",") ?? []),
  ];

  for (const item of candidates) {
    const normalized = normalizeOrigin(item);
    if (normalized) {
      addHostSiblingVariants(origins, normalized);
    }
  }

  return Array.from(origins);
}

export function resolveTrustedOriginsForRequest(request?: Request): string[] {
  const origins = new Set<string>(buildStaticTrustedOrigins());
  if (request) {
    const rawForwardedHost = request.headers.get("x-forwarded-host");
    const rawHost =
      rawForwardedHost?.split(",")[0]?.trim() || request.headers.get("host")?.trim();
    const rawProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();

    if (rawHost && isValidHostHeader(rawHost)) {
      const isLocal = isLocalOrigin(`http://${rawHost}`);
      const proto =
        rawProto === "http" || rawProto === "https"
          ? rawProto
          : isLocal
            ? "http"
            : "https";
      addHostSiblingVariants(origins, `${proto}://${rawHost}`);
      if (!isLocal) {
        addHostSiblingVariants(origins, `https://${rawHost}`);
      }
    }
  }
  return Array.from(origins);
}

export function resolveStaticBaseUrl(): string | undefined {
  const isVercel = process.env.VERCEL === "1";
  const candidates = [
    process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : undefined,
    process.env.BETTER_AUTH_URL,
    process.env.NEXT_PUBLIC_APP_URL,
    process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : undefined,
  ];

  for (const item of candidates) {
    const normalized = normalizeOrigin(item);
    if (!normalized) continue;
    if (isVercel && isLocalOrigin(normalized)) continue;
    return normalized;
  }
  return undefined;
}

const resolvedBaseUrl = resolveStaticBaseUrl();

export const auth = betterAuth({
  ...(resolvedBaseUrl ? { baseURL: resolvedBaseUrl } : {}),
  database: drizzleAdapter(db, {
    provider: "sqlite",
  }),
  trustedOrigins: (request) => resolveTrustedOriginsForRequest(request),
  advanced: {
    trustedProxyHeaders: true,
    ...(process.env.VERCEL === "1" ? { useSecureCookies: true } : {}),
  },
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 6,
  },
  user: {
    additionalFields: {
      role: {
        type: "string",
        required: false,
        defaultValue: "admin_cabang",
        input: false,
      },
      idCabang: {
        type: "string",
        required: false,
        input: false,
      },
    },
  },
});
