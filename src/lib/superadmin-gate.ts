import { timingSafeEqualStrings, getAdminSession, isHeadAdmin, type AdminSession } from "@/lib/auth-guard";

/**
 * Validasi token pintu rahasia Superadmin dari environment server.
 * Fail-closed: jika env belum diisi atau token tidak cocok, selalu mengembalikan false (404).
 */
export function validateSuperadminGateToken(token: string | undefined | null): boolean {
  const expected = process.env.SUPERADMIN_ENTRY_TOKEN;
  if (!expected || !expected.trim() || !token) {
    return false;
  }
  return timingSafeEqualStrings(token.trim(), expected.trim());
}

export async function requireSuperadminGateSession(token: string): Promise<AdminSession | null> {
  if (!validateSuperadminGateToken(token)) {
    return null;
  }
  const session = await getAdminSession();
  if (!session || !isHeadAdmin(session)) {
    return null;
  }
  return session;
}
