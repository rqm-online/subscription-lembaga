import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { cabang, logPesanManual, keluarga, pengaturanProfil } from "@/db/schema";
import { eq, like } from "drizzle-orm";
import { sendFonnteMessage } from "@/lib/fonnte";
import { timingSafeEqualStrings } from "@/lib/auth-guard";
import { consumeRateLimit, getRequestIp } from "@/lib/rate-limit";
import { getTenantBySlug } from "@/lib/tenant";

function buildSystemPrompt(opts: {
  namaLembaga: string;
  portalBaseUrl: string;
  kontakAdmin?: string | null;
}) {
  const adminContact = opts.kontakAdmin ? `Admin di WA ${opts.kontakAdmin}` : "Admin lembaga";
  return `Nama kamu adalah Asisten ${opts.namaLembaga}, Customer Service resmi dari ${opts.namaLembaga}. Gaya bahasamu santun, Islami (awali sapaan dengan Assalamualaikum), profesional, ramah, dan selalu menggunakan sapaan Bapak/Ibu.
Jika kamu tidak tahu jawabannya, arahkan mereka untuk menghubungi ${adminContact}.

[Pendaftaran Santri Baru (PSB)]
- Cara Daftar: Silakan mengisi biodata calon santri secara lengkap di: ${opts.portalBaseUrl}/psb

[Wali Santri Aktif]
- Portal Orang Tua (izin, mutabaah, & keuangan): ${opts.portalBaseUrl}/portal-ortu
`;
}

async function getAIResponse(
  userMessage: string,
  senderContext: string,
  promptOpts: { namaLembaga: string; portalBaseUrl: string; kontakAdmin?: string | null }
): Promise<string> {
  const apiKey = process.env.AI_API_KEY;
  const baseUrl = process.env.AI_BASE_URL || "https://api.openai.com/v1";
  const model = process.env.AI_MODEL || "gpt-4o-mini";

  if (!apiKey) {
    return "Mohon maaf, sistem AI Customer Service saat ini sedang dalam pemeliharaan (Token belum di-set). Silakan hubungi Admin lembaga.";
  }

  try {
    const systemPrompt = buildSystemPrompt(promptOpts);
    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${apiKey}`,
        "X-Title": promptOpts.namaLembaga
      },
      body: JSON.stringify({
        model: model,
        messages: [
          { role: "system", content: systemPrompt + "\n\nKonteks Pengirim Saat Ini:\n" + senderContext },
          { role: "user", content: userMessage }
        ],
        max_tokens: 500,
        temperature: 0.7
      })
    });

    if (!res.ok) {
      const err = await res.text();
      console.error("[AI ERROR]", err);
      return "Maaf, sistem sedang sibuk. Mohon tunggu beberapa saat lagi atau hubungi Admin.";
    }

    const data = await res.json();
    return data.choices[0].message.content;
  } catch (error) {
    console.error("[AI FETCH ERROR]", error);
    return "Terjadi kendala jaringan pada server AI. Silakan hubungi Admin.";
  }
}

export async function POST(req: NextRequest) {
  const expectedSecret = process.env.FONNTE_WEBHOOK_SECRET;
  if (expectedSecret && expectedSecret.trim()) {
    const querySecret = req.nextUrl.searchParams.get("secret") || "";
    const headerSecret = req.headers.get("x-webhook-secret") || "";
    const authHeader = req.headers.get("authorization") || "";
    const bearerSecret = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : authHeader;

    const isAuthorized =
      (querySecret && timingSafeEqualStrings(querySecret, expectedSecret)) ||
      (headerSecret && timingSafeEqualStrings(headerSecret, expectedSecret)) ||
      (bearerSecret && timingSafeEqualStrings(bearerSecret, expectedSecret));

    if (!isAuthorized) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  }

  const ip = await getRequestIp();
  const limit = consumeRateLimit(`fonnte_webhook:${ip}`, 60, 60 * 1000);
  if (!limit.allowed) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }

  try {
    const textData = await req.text();
    let body: any = {};
    
    try {
      body = JSON.parse(textData);
    } catch {
      return NextResponse.json({ success: true, reason: "ignoring non-json" });
    }

    const sender = typeof body.sender === "string" ? body.sender : "";
    const message = typeof (body.message || body.text) === "string" ? (body.message || body.text) : "";

    // Pastikan ini adalah chat masuk dari personal (bukan group dan bukan status update)
    if (sender && message && !sender.includes("-") && !body.status) {
      const senderDigits = sender.replace(/\D/g, "");
      if (senderDigits.length < 9) {
        return NextResponse.json({ success: true, reason: "invalid sender" });
      }

      const senderLimit = consumeRateLimit(`fonnte_sender:${senderDigits}`, 5, 5 * 60 * 1000);
      if (!senderLimit.allowed) {
        return NextResponse.json({ success: true, reason: "rate limited sender" });
      }

      const cabangSlugParam = req.nextUrl.searchParams.get("cabang")?.trim().toLowerCase() || "";
      const explicitTenant = cabangSlugParam ? await getTenantBySlug(cabangSlugParam) : null;

      let senderContext = "Pengirim ini belum terdaftar di database (Kemungkinan Calon Wali Santri). Arahkan mereka untuk mendaftar jika bertanya tentang pendaftaran.";
      
      const searchDigits = senderDigits.slice(-9);
      const parentMatch = await db.select().from(keluarga)
        .where(like(keluarga.nomorWhatsapp, `%${searchDigits}%`))
        .limit(1).then(res => res[0]);
      
      if (parentMatch) {
        senderContext = `Pengirim ini adalah Orang Tua/Wali Santri aktif bernama "${parentMatch.namaWali}". Layani mereka sebagai wali santri. Jangan suruh mendaftar lagi kecuali mereka bertanya untuk mendaftarkan anak lain.`;
      }

      const targetIdCabang = explicitTenant?.id ?? parentMatch?.idCabang ?? null;
      let namaLembaga = explicitTenant?.namaCabang || "Lembaga Rumah Qur'an";
      let targetSlug = explicitTenant?.slug || "";
      if (targetIdCabang) {
        const [[profil], [tenantRow]] = await Promise.all([
          db
            .select({ namaRumahQuran: pengaturanProfil.namaRumahQuran })
            .from(pengaturanProfil)
            .where(eq(pengaturanProfil.idCabang, targetIdCabang))
            .limit(1),
          explicitTenant
            ? Promise.resolve([explicitTenant])
            : db.select().from(cabang).where(eq(cabang.id, targetIdCabang)).limit(1),
        ]);
        if (profil?.namaRumahQuran) namaLembaga = profil.namaRumahQuran;
        if (tenantRow?.slug) targetSlug = tenantRow.slug;
      }

      const origin = process.env.NEXT_PUBLIC_APP_URL || req.nextUrl.origin;
      const portalBaseUrl = targetSlug ? `${origin}/l/${targetSlug}` : origin;

      console.log(`[AI CS] Processing message from ${senderDigits.slice(-4)}...`);
      const aiReply = await getAIResponse(message, senderContext, {
        namaLembaga,
        portalBaseUrl,
      });

      // Gunakan fungsi Fonnte bawaan sistem yang otomatis pakai token aktif lembaga dari DB
      await sendFonnteMessage(sender, aiReply, targetIdCabang);

      return NextResponse.json({ success: true });
    }

    // Jika ini adalah Fonnte Status Update (Message Delivered/Read)
    if (body.id && typeof body.status === "string") {
       await db.update(logPesanManual)
         .set({ status: body.status })
         .where(eq(logPesanManual.fonnteId, body.id.toString()));
    }
    
    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("[WEBHOOK ERROR]", err);
    return NextResponse.json({ success: true }); // Fonnte butuh respon cepat 200 OK
  }
}
