"use server";

import { db } from "@/db";
import { pengaturanHalamanDepan, pengaturanProfil } from "@/db/schema";
import { enforceCabangFilter, requireAdminAction } from "@/lib/auth-guard";
import {
  DEFAULT_HOME_CONFIG,
  normalizeHomeConfig,
  type HomePageConfig,
} from "@/lib/home-config";
import { eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { v4 as uuidv4 } from "uuid";

let tableEnsuredPromise: Promise<void> | null = null;

async function ensureHomeConfigTable(): Promise<void> {
  if (!tableEnsuredPromise) {
    tableEnsuredPromise = db
      .run(
        sql`CREATE TABLE IF NOT EXISTS pengaturan_halaman_depan (
          id text PRIMARY KEY NOT NULL,
          id_cabang text,
          template_id text DEFAULT 'klasik' NOT NULL,
          config_json text NOT NULL,
          updated_at integer NOT NULL
        )`
      )
      .then(() => undefined)
      .catch((err) => {
        tableEnsuredPromise = null;
        throw err;
      });
  }
  await tableEnsuredPromise;
}

function buildPersonalizedDefaultConfig(namaLembaga?: string): HomePageConfig {
  const base = structuredClone(DEFAULT_HOME_CONFIG);
  if (!namaLembaga || !namaLembaga.trim()) return base;
  const cleanName = namaLembaga.trim();
  const replaceDefaultName = (txt: string) =>
    txt.replace(/Rumah Qur['’]an Mujaddid|Rumah Qur['’]an/gi, cleanName);

  base.hero.judulUtama = replaceDefaultName(base.hero.judulUtama);
  base.hero.tagline = replaceDefaultName(base.hero.tagline);
  base.hero.deskripsi = replaceDefaultName(base.hero.deskripsi);
  base.sambutan.judul = replaceDefaultName(base.sambutan.judul);
  base.sambutan.deskripsi = replaceDefaultName(base.sambutan.deskripsi);
  base.sambutan.namaPimpinan = `Pimpinan ${cleanName}`;
  base.kontakFooter.deskripsiLembaga = replaceDefaultName(base.kontakFooter.deskripsiLembaga);
  return base;
}

export async function getHomePageConfig(
  idCabang?: string | null,
  fallbackNamaLembaga?: string
): Promise<HomePageConfig> {
  try {
    await ensureHomeConfigTable();
    const query = idCabang
      ? db
          .select()
          .from(pengaturanHalamanDepan)
          .where(eq(pengaturanHalamanDepan.idCabang, idCabang))
          .limit(1)
      : db.select().from(pengaturanHalamanDepan).limit(1);

    const [row] = await query;
    if (!row?.configJson) {
      return buildPersonalizedDefaultConfig(fallbackNamaLembaga);
    }
    const parsed = JSON.parse(row.configJson) as unknown;
    return normalizeHomeConfig(parsed);
  } catch {
    return buildPersonalizedDefaultConfig(fallbackNamaLembaga);
  }
}

export async function getAdminHomePageData() {
  const session = await requireAdminAction({ feature: "system.halaman_depan" });
  const idCabang = enforceCabangFilter(session);

  const profilQuery = idCabang
    ? db.select().from(pengaturanProfil).where(eq(pengaturanProfil.idCabang, idCabang)).limit(1)
    : db.select().from(pengaturanProfil).limit(1);

  const profilRows = await profilQuery;
  const profil = profilRows[0] ?? null;
  const homeConfig = await getHomePageConfig(idCabang, profil?.namaRumahQuran);

  return {
    homeConfig,
    profil: {
      namaRumahQuran: profil?.namaRumahQuran || "Rumah Qur'an",
      urlLogo: profil?.urlLogo || "",
      isPsbAktif: profil?.isPsbAktif ?? true,
      isCountdownAktif: profil?.isCountdownAktif ?? false,
      batasWaktuPsb: profil?.batasWaktuPsb ? profil.batasWaktuPsb.toISOString() : null,
    },
  };
}

export async function saveHomePageConfig(config: HomePageConfig): Promise<{
  success: boolean;
  config?: HomePageConfig;
  message?: string;
}> {
  try {
    const session = await requireAdminAction({ feature: "system.halaman_depan" });
    const idCabang = enforceCabangFilter(session);
    await ensureHomeConfigTable();

    const normalized = normalizeHomeConfig(config);
    const serialized = JSON.stringify(normalized);
    const [existing] = idCabang
      ? await db
          .select()
          .from(pengaturanHalamanDepan)
          .where(eq(pengaturanHalamanDepan.idCabang, idCabang))
          .limit(1)
      : await db.select().from(pengaturanHalamanDepan).limit(1);

    const now = new Date();

    if (existing) {
      await db
        .update(pengaturanHalamanDepan)
        .set({
          templateId: normalized.templateId,
          configJson: serialized,
          updatedAt: now,
        })
        .where(eq(pengaturanHalamanDepan.id, existing.id));
    } else {
      await db.insert(pengaturanHalamanDepan).values({
        id: idCabang ? uuidv4() : "default",
        idCabang: idCabang || null,
        templateId: normalized.templateId,
        configJson: serialized,
        updatedAt: now,
      });
    }

    revalidatePath("/", "layout");
    revalidatePath("/admin-halaman-depan");
    return { success: true, config: normalized };
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Gagal menyimpan pengaturan halaman depan.";
    return { success: false, message };
  }
}
