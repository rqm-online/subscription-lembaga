"use server";

import { db } from "@/db";
import { keuanganTopup, pendaftar, pengaturanProfil, santri } from "@/db/schema";
import { and, eq, sql } from "drizzle-orm";
import { getAdminSession, isHeadAdmin } from "@/lib/auth-guard";
import { isFeatureLocked, type FeatureKey } from "@/lib/features";
import { getTenantById, getTenantLockedFeatures } from "@/lib/tenant";

export interface SidebarContextData {
  profil: { namaRumahQuran: string; urlLogo: string };
  psbCounts: { unread: number; read: number };
  pendingTopup: number;
  lockedFeatures: FeatureKey[];
  tenantSlug: string | null;
}

export async function getSidebarContextData(): Promise<SidebarContextData> {
  const session = await getAdminSession();
  if (!session) {
    return {
      profil: { namaRumahQuran: "Rumah Qur'an", urlLogo: "" },
      psbCounts: { unread: 0, read: 0 },
      pendingTopup: 0,
      lockedFeatures: [],
      tenantSlug: null,
    };
  }

  const idCabang = isHeadAdmin(session) ? null : session.user.idCabang;
  const tenant = idCabang ? await getTenantById(idCabang) : null;
  const lockedFeatures = getTenantLockedFeatures(tenant);

  const profilQuery = idCabang
    ? db.select().from(pengaturanProfil).where(eq(pengaturanProfil.idCabang, idCabang)).limit(1)
    : db.select().from(pengaturanProfil).limit(1);

  const [profilRow] = await profilQuery;
  const namaDefault = tenant?.namaCabang || "Rumah Qur'an";

  let psbCounts = { unread: 0, read: 0 };
  if (!isFeatureLocked(lockedFeatures, "db.psb")) {
    const psbCond = idCabang
      ? and(eq(pendaftar.status, "menunggu"), eq(pendaftar.idCabang, idCabang))
      : eq(pendaftar.status, "menunggu");
    const rows = await db
      .select({
        isRead: pendaftar.isRead,
        cnt: sql<number>`count(*)`,
      })
      .from(pendaftar)
      .where(psbCond)
      .groupBy(pendaftar.isRead);
    for (const r of rows) {
      if (r.isRead) psbCounts.read += Number(r.cnt) || 0;
      else psbCounts.unread += Number(r.cnt) || 0;
    }
  }

  let pendingTopup = 0;
  if (!isFeatureLocked(lockedFeatures, "keuangan.topup")) {
    const topupRows = idCabang
      ? await db
          .select({ cnt: sql<number>`count(*)` })
          .from(keuanganTopup)
          .innerJoin(santri, eq(keuanganTopup.idSantri, santri.id))
          .where(and(eq(keuanganTopup.status, "pending"), eq(santri.idCabang, idCabang)))
      : await db
          .select({ cnt: sql<number>`count(*)` })
          .from(keuanganTopup)
          .where(eq(keuanganTopup.status, "pending"));
    pendingTopup = Number(topupRows[0]?.cnt) || 0;
  }

  return {
    profil: {
      namaRumahQuran: profilRow?.namaRumahQuran || namaDefault,
      urlLogo: profilRow?.urlLogo || "",
    },
    psbCounts,
    pendingTopup,
    lockedFeatures,
    tenantSlug: tenant?.slug || null,
  };
}
