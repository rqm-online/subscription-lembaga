import { db } from "@/db";
import { pengaturanHumas, templatePesan, fonnteTokens } from "@/db/schema";
import { eq, and } from "drizzle-orm";
import { logAdminNotification } from "@/lib/admin-notifications";

export interface FonnteSendResult {
  success: boolean;
  message: string;
  fonnteId?: string | null;
}

export async function sendFonnteMessage(
  phone: string,
  message: string,
  idCabang?: string | null
): Promise<FonnteSendResult> {
  try {
    const humasQuery = idCabang
      ? db.select().from(pengaturanHumas).where(eq(pengaturanHumas.idCabang, idCabang)).limit(1)
      : db.select().from(pengaturanHumas).limit(1);
    const [config] = await humasQuery;
    
    if (!config || !config.isAktif) {
      console.log("[FONNTE] Messaging is disabled globally.");
      return { success: false, message: "Pengiriman pesan tidak aktif" };
    }

    // Ambil token utama yang aktif dan belum habis (scoped per lembaga jika idCabang diisi)
    const tokenScope = idCabang ? eq(fonnteTokens.idCabang, idCabang) : undefined;
    let activeTokenRow = await db.select().from(fonnteTokens).where(
      tokenScope
        ? and(tokenScope, eq(fonnteTokens.isActive, true), eq(fonnteTokens.isExhausted, false))
        : and(eq(fonnteTokens.isActive, true), eq(fonnteTokens.isExhausted, false))
    ).limit(1).then(res => res[0]);

    if (!activeTokenRow) {
      // Coba cari token lain yang belum habis
      activeTokenRow = await db.select().from(fonnteTokens).where(
        tokenScope
          ? and(tokenScope, eq(fonnteTokens.isExhausted, false))
          : eq(fonnteTokens.isExhausted, false)
      ).limit(1).then(res => res[0]);

      if (!activeTokenRow) {
        console.log("[FONNTE] No usable token found (all exhausted or none exists).");
        await logAdminNotification({
          kategori: "sistem",
          judul: "Token Fonnte Habis / Belum Aktif",
          pesan: `Gagal mengirim WA ke ${phone} karena semua kuota token Fonnte habis atau belum diatur.`,
          tautan: "/pengaturan",
          idCabang: idCabang ?? null,
        });
        return { success: false, message: "Semua kuota token Fonnte habis atau belum disetting." };
      }

      // Jadikan ini sebagai active token dalam scope lembaga
      if (tokenScope) {
        await db.update(fonnteTokens).set({ isActive: false }).where(tokenScope);
      } else {
        await db.update(fonnteTokens).set({ isActive: false });
      }
      await db.update(fonnteTokens).set({ isActive: true }).where(eq(fonnteTokens.id, activeTokenRow.id));
    }

    let currentTokenRow = activeTokenRow;
    let attempts = 0;
    const maxAttempts = 3; // Coba maksimal 3 token berbeda

    while (attempts < maxAttempts && currentTokenRow) {
      console.log(`[FONNTE] Sending message to ${phone} using token ${currentTokenRow.name}`);
      
      const response = await fetch("https://api.fonnte.com/send", {
        method: "POST",
        headers: {
          "Authorization": currentTokenRow.token
        },
        body: new URLSearchParams({
          target: phone,
          message: message,
          countryCode: "62",
        })
      });

      const result = await response.json();
      console.log("[FONNTE] Response:", result);
      
      if (result.status === true) {
        return { success: true, message: result.detail || "Berhasil dikirim", fonnteId: result.id && result.id[0] ? result.id[0].toString() : null };
      } else {
        // Gagal, periksa apakah karena limit/kuota
        const reason = (result.reason || result.detail || "").toLowerCase();
        if (reason.includes("quota") || reason.includes("limit") || reason.includes("package") || reason.includes("empty")) {
          console.log(`[FONNTE] Token ${currentTokenRow.name} exhausted. Marking as exhausted and switching...`);
          // Tandai token ini habis
          await db.update(fonnteTokens).set({ isExhausted: true, isActive: false }).where(eq(fonnteTokens.id, currentTokenRow.id));
          await logAdminNotification({
            kategori: "sistem",
            judul: `Token Fonnte Habis (${currentTokenRow.name})`,
            pesan: `Token WhatsApp "${currentTokenRow.name}" kehabisan kuota saat mengirim pesan.`,
            tautan: "/pengaturan",
            idCabang: idCabang ?? null,
          });
          
          // Cari token berikutnya
          const nextTokenRow = await db.select().from(fonnteTokens).where(
            tokenScope
              ? and(tokenScope, eq(fonnteTokens.isExhausted, false))
              : eq(fonnteTokens.isExhausted, false)
          ).limit(1).then(res => res[0]);

          if (nextTokenRow) {
            await db.update(fonnteTokens).set({ isActive: true }).where(eq(fonnteTokens.id, nextTokenRow.id));
            currentTokenRow = nextTokenRow;
            attempts++;
            continue; // Ulangi loop dengan token baru
          } else {
            await logAdminNotification({
              kategori: "sistem",
              judul: "Semua Token Fonnte Habis",
              pesan: "Tidak ada token cadangan yang tersisa. Pengiriman pesan otomatis berhenti sementara.",
              tautan: "/pengaturan",
              idCabang: idCabang ?? null,
            });
            return { success: false, message: "Semua kuota token Fonnte habis saat mencoba mengirim pesan." };
          }
        } else {
          // Gagal karena alasan lain (misal: nomor tidak valid, device disconnect)
          return { success: false, message: result.reason || result.detail || "Gagal mengirim pesan" };
        }
      }
    }

    return { success: false, message: "Gagal mengirim pesan setelah beberapa percobaan." };
  } catch (error) {
    console.error("[FONNTE ERROR]", error);
    return { success: false, message: "Terjadi kesalahan internal saat mengirim pesan" };
  }
}

export async function sendTemplatedMessage(
  phone: string | null | undefined, 
  jenisPesan: string, 
  payload: {
    namaSantri?: string;
    waktu?: string;
    tanggal?: string;
    halaqah?: string;
    keterangan?: string;
    nis?: string;
    namaLembaga?: string;
    idCabang?: string | null;
  }
): Promise<FonnteSendResult> {
  if (!phone) {
    console.log("[FONNTE] No phone number provided, skipping.");
    return { success: false, message: "Nomor WhatsApp tidak tersedia" };
  }

  try {
    // 1. Fetch active templates for this event type (scoped by idCabang if provided)
    const templates = await db.select().from(templatePesan).where(
      payload.idCabang
        ? and(
            eq(templatePesan.idCabang, payload.idCabang),
            eq(templatePesan.jenisPesan, jenisPesan),
            eq(templatePesan.isAktif, true)
          )
        : and(
            eq(templatePesan.jenisPesan, jenisPesan),
            eq(templatePesan.isAktif, true)
          )
    );

    if (templates.length === 0) {
      console.log(`[FONNTE] No active template found for ${jenisPesan}`);
      return { success: false, message: "Template pesan tidak ditemukan" };
    }

    // 2. Randomize: pick one template randomly
    const randomIndex = Math.floor(Math.random() * templates.length);
    const selectedTemplate = templates[randomIndex];
    
    // 3. Process variables
    let finalMessage = selectedTemplate.isiPesan;
    finalMessage = finalMessage.replace(/\[NAMA_SANTRI\]/g, payload.namaSantri || "-");
    finalMessage = finalMessage.replace(/\[WAKTU\]/g, payload.waktu || "-");
    finalMessage = finalMessage.replace(/\[TANGGAL\]/g, payload.tanggal || "-");
    finalMessage = finalMessage.replace(/\[HALAQAH\]/g, payload.halaqah || "-");
    finalMessage = finalMessage.replace(/\[KETERANGAN\]/g, payload.keterangan || "-");
    finalMessage = finalMessage.replace(/\[NIS\]/g, payload.nis || "-");
    finalMessage = finalMessage.replace(/\[NAMA_LEMBAGA\]/g, payload.namaLembaga || "Rumah Qur'an");

    // 4. Send message
    return await sendFonnteMessage(phone, finalMessage, payload.idCabang);
    
  } catch (error) {
    console.error("[FONNTE TEMPLATE ERROR]", error);
    return { success: false, message: "Terjadi kesalahan internal" };
  }
}

