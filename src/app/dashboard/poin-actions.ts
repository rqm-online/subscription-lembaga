"use server";

import { and, eq, desc } from "drizzle-orm";
import { db } from "@/db";
import { riwayatPoinSantri, santri } from "@/db/schema";
import { POIN_AWAL } from "@/lib/constants";
import { enforceCabangFilter, requireAdminAction } from "@/lib/auth-guard";

export async function getDashboardPoin() {
  const session = await requireAdminAction({ feature: "laporan.poin" });
  const enforcedCabang = enforceCabangFilter(session);

  const [semuaSantri, riwayat] = await Promise.all([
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
  ]);

  const tally = new Map<string, { reward: number; punishment: number; count: number }>();
  for (const r of riwayat) {
    const cur = tally.get(r.idSantri) ?? { reward: 0, punishment: 0, count: 0 };
    if (r.jenis === "reward") cur.reward += r.nilaiPoin;
    else if (r.jenis === "punishment") cur.punishment += r.nilaiPoin;
    cur.count += 1;
    tally.set(r.idSantri, cur);
  }

  const rekap = semuaSantri
    .map((s) => {
      const t = tally.get(s.id);
      const totalReward = t?.reward ?? 0;
      const totalPunishment = t?.punishment ?? 0;
      return {
        santri: s,
        totalPoin: POIN_AWAL + totalReward - totalPunishment,
        totalReward,
        totalPunishment,
        jumlahRiwayat: t?.count ?? 0,
      };
    })
    .sort((a, b) => b.totalPoin - a.totalPoin);

  const top3 = rekap.slice(0, 3);
  const bottom3 = [...rekap].sort((a, b) => a.totalPoin - b.totalPoin).slice(0, 3);

  return { top3, bottom3 };
}
