"use server";

import { db } from "@/db";
import { kategoriPoin, riwayatPoinSantri, santri } from "@/db/schema";
import { and, eq, desc } from "drizzle-orm";
import { v4 as uuidv4 } from "uuid";
import { revalidatePath } from "next/cache";
import { POIN_AWAL } from "@/lib/constants";
import { enforceCabangFilter, requireAdminAction } from "@/lib/auth-guard";

// --- PENGATURAN KATEGORI POIN ---

export async function getKategoriPoin() {
  const session = await requireAdminAction();
  const enforcedCabang = enforceCabangFilter(session);
  const data = await db
    .select()
    .from(kategoriPoin)
    .where(enforcedCabang ? eq(kategoriPoin.idCabang, enforcedCabang) : undefined)
    .orderBy(kategoriPoin.jenis, desc(kategoriPoin.nilaiPoin));
  return data;
}

export async function createKategoriPoin(data: { nama: string; jenis: 'reward' | 'punishment'; nilaiPoin: number }) {
  const session = await requireAdminAction({ feature: "system.pengaturan" });
  const enforcedCabang = enforceCabangFilter(session);
  await db.insert(kategoriPoin).values({
    id: uuidv4(),
    idCabang: enforcedCabang || null,
    nama: data.nama,
    jenis: data.jenis,
    nilaiPoin: Math.abs(data.nilaiPoin) // pastikan selalu absolut positif
  });
  revalidatePath("/pengaturan");
  return { success: true };
}

export async function deleteKategoriPoin(id: string) {
  const session = await requireAdminAction({ feature: "system.pengaturan" });
  const enforcedCabang = enforceCabangFilter(session);
  await db
    .delete(kategoriPoin)
    .where(
      enforcedCabang
        ? and(eq(kategoriPoin.id, id), eq(kategoriPoin.idCabang, enforcedCabang))
        : eq(kategoriPoin.id, id)
    );
  revalidatePath("/pengaturan");
  return { success: true };
}

// --- MANAJEMEN POIN SANTRI ---

function isTransientDbError(error: unknown): boolean {
  const parts: string[] = [];
  let cur: unknown = error;
  while (cur && typeof cur === "object") {
    const rec = cur as { message?: unknown; code?: unknown; cause?: unknown };
    if (typeof rec.message === "string") parts.push(rec.message);
    if (typeof rec.code === "string") parts.push(rec.code);
    cur = rec.cause;
  }
  const text = parts.join(" ").toLowerCase();
  return /fetch failed|econnreset|etimedout|enotfound|eai_again|socket|network|timeout|stream_expired|hrana|502|503|504|bad gateway|service unavailable/.test(
    text
  );
}

async function withTransientRetry<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    if (!isTransientDbError(err)) throw err;
    await new Promise((resolve) => setTimeout(resolve, 250));
    return await fn();
  }
}

export async function getRekapPoinSantri() {
  const session = await requireAdminAction({ feature: "laporan.poin" });
  const enforcedCabang = enforceCabangFilter(session);
  const [semuaSantri, riwayat] = await withTransientRetry(() =>
    Promise.all([
      db
        .select({
          id: santri.id,
          namaLengkap: santri.namaLengkap,
          nomorInduk: santri.nomorInduk,
        })
        .from(santri)
        .where(
          enforcedCabang
            ? and(eq(santri.statusSantri, "aktif"), eq(santri.idCabang, enforcedCabang))
            : eq(santri.statusSantri, "aktif")
        ),
      enforcedCabang
        ? db
            .select({
              idSantri: riwayatPoinSantri.idSantri,
              jenis: riwayatPoinSantri.jenis,
              nilaiPoin: riwayatPoinSantri.nilaiPoin,
            })
            .from(riwayatPoinSantri)
            .innerJoin(santri, eq(riwayatPoinSantri.idSantri, santri.id))
            .where(eq(santri.idCabang, enforcedCabang))
        : db
            .select({
              idSantri: riwayatPoinSantri.idSantri,
              jenis: riwayatPoinSantri.jenis,
              nilaiPoin: riwayatPoinSantri.nilaiPoin,
            })
            .from(riwayatPoinSantri),
    ])
  );

  const tallyBySantri = new Map<string, { reward: number; punishment: number; count: number }>();
  for (const p of riwayat) {
    const entry = tallyBySantri.get(p.idSantri) ?? { reward: 0, punishment: 0, count: 0 };
    if (p.jenis === "reward") {
      entry.reward += p.nilaiPoin;
    } else if (p.jenis === "punishment") {
      entry.punishment += p.nilaiPoin;
    }
    entry.count += 1;
    tallyBySantri.set(p.idSantri, entry);
  }

  const rekap = semuaSantri.map((s) => {
    const entry = tallyBySantri.get(s.id);
    const totalReward = entry?.reward ?? 0;
    const totalPunishment = entry?.punishment ?? 0;
    const totalPoin = POIN_AWAL + totalReward - totalPunishment;

    return {
      santri: {
        id: s.id,
        namaLengkap: s.namaLengkap,
        nomorInduk: s.nomorInduk,
      },
      totalPoin,
      totalReward,
      totalPunishment,
      jumlahRiwayat: entry?.count ?? 0,
    };
  });

  // Urutkan default berdasarkan Poin Tertinggi
  rekap.sort((a, b) => b.totalPoin - a.totalPoin);
  return rekap;
}

export async function getRiwayatPoin(idSantri: string) {
  const session = await requireAdminAction({ feature: "laporan.poin" });
  const enforcedCabang = enforceCabangFilter(session);
  const detailSantri = await db
    .select()
    .from(santri)
    .where(
      enforcedCabang
        ? and(eq(santri.id, idSantri), eq(santri.idCabang, enforcedCabang))
        : eq(santri.id, idSantri)
    )
    .limit(1);
  if (!detailSantri[0]) return null;

  const riwayat = await db
    .select({
      id: riwayatPoinSantri.id,
      jenis: riwayatPoinSantri.jenis,
      nilaiPoin: riwayatPoinSantri.nilaiPoin,
      keterangan: riwayatPoinSantri.keterangan,
      waktuDitambahkan: riwayatPoinSantri.waktuDitambahkan,
      kategori: kategoriPoin.nama
    })
    .from(riwayatPoinSantri)
    .leftJoin(kategoriPoin, eq(riwayatPoinSantri.idKategoriPoin, kategoriPoin.id))
    .where(eq(riwayatPoinSantri.idSantri, idSantri))
    .orderBy(desc(riwayatPoinSantri.waktuDitambahkan));

  // Hitung akumulasi saat ini
  let totalPoin = POIN_AWAL;
  riwayat.forEach(r => {
    if (r.jenis === 'reward') totalPoin += r.nilaiPoin;
    if (r.jenis === 'punishment') totalPoin -= r.nilaiPoin;
  });

  return {
    santri: detailSantri[0],
    totalPoin,
    riwayat
  };
}

export async function tambahPoinSantri(data: {
  idSantri: string;
  idKategoriPoin?: string;
  jenis: 'reward' | 'punishment';
  nilaiPoin: number;
  keterangan: string;
}) {
  const session = await requireAdminAction({ feature: "laporan.poin" });
  const enforcedCabang = enforceCabangFilter(session);
  const [targetSantri] = await db
    .select({ id: santri.id, idCabang: santri.idCabang })
    .from(santri)
    .where(
      enforcedCabang
        ? and(eq(santri.id, data.idSantri), eq(santri.idCabang, enforcedCabang))
        : eq(santri.id, data.idSantri)
    )
    .limit(1);

  if (!targetSantri) {
    return { success: false, message: "Santri tidak ditemukan" };
  }

  await db.insert(riwayatPoinSantri).values({
    id: uuidv4(),
    idSantri: data.idSantri,
    idKategoriPoin: data.idKategoriPoin || null,
    jenis: data.jenis,
    nilaiPoin: Math.abs(data.nilaiPoin),
    keterangan: data.keterangan,
    waktuDitambahkan: new Date()
  });

  revalidatePath(`/poin/${data.idSantri}`);
  revalidatePath("/poin");
  revalidatePath("/dashboard");
  return { success: true };
}
