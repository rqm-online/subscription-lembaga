import { cookies } from "next/headers";
import { signToken, verifyToken } from "@/lib/jwt";
import { db } from "@/db";
import { santriPrivat } from "@/db/schema";
import { eq } from "drizzle-orm";
import { getTenantById, getTenantBySlug } from "@/lib/tenant";
import { checkPublicTenantAvailability, getRequestTenantSlug } from "@/lib/tenant-context";

const COOKIE_NAME = "session_privat";

export async function getSantriPrivatSession() {
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;

  if (!token) return null;

  const payload = await verifyToken(token);
  if (!payload || !payload.id || payload.role !== "santri_privat") return null;

  const [user] = await db
    .select({
      id: santriPrivat.id,
      idCabang: santriPrivat.idCabang,
      namaLengkap: santriPrivat.namaLengkap,
      kontakOrtu: santriPrivat.kontakOrtu,
      statusSantri: santriPrivat.statusSantri,
    })
    .from(santriPrivat)
    .where(eq(santriPrivat.id, payload.id as string));

  if (!user || user.statusSantri !== "aktif") return null;

  const requestSlug = await getRequestTenantSlug();
  if (requestSlug) {
    const tenant = await getTenantBySlug(requestSlug);
    if (!tenant || user.idCabang !== tenant.id) return null;
    if (payload.idCabang && payload.idCabang !== tenant.id) return null;
    if (!checkPublicTenantAvailability(tenant, "portal.privat").allowed) return null;
  } else if (user.idCabang) {
    const tenant = await getTenantById(user.idCabang);
    if (!tenant || !checkPublicTenantAvailability(tenant, "portal.privat").allowed) return null;
  }

  return user;
}

export async function setSantriPrivatSession(id: string, idCabang?: string | null) {
  const token = await signToken({ id, role: "santri_privat", idCabang: idCabang ?? null });
  (await cookies()).set(COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 30 * 24 * 60 * 60, // 30 days
  });
}

export async function clearSantriPrivatSession() {
  (await cookies()).delete(COOKIE_NAME);
}
