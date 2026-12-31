import { createClient, type Client } from "@libsql/client";
import { v4 as uuidv4 } from "uuid";
import { FULL_TURSO_SCHEMA_SQL } from "@/lib/turso-full-schema";
import { validateRemoteDbUrl, validateVercelDeployHookUrl } from "@/lib/infra-crypto";

export interface ParsedTableColumn {
  name: string;
  alterDef: string;
  isPrimaryKey: boolean;
}

export interface ParsedTableDdl {
  tableName: string;
  createSql: string;
  columns: ParsedTableColumn[];
}

export interface TenantSeedPayload {
  cabang: {
    id: string;
    namaCabang: string;
    slug: string | null;
    jenisLembaga: string;
    alamat: string | null;
    isAktif: boolean;
    fiturTerkunci: string;
    tipeLisensi: string;
    paketNama: string | null;
    hargaLisensi: number;
    tanggalMulaiLangganan: Date | null;
    tanggalBerakhirLangganan: Date | null;
    qrisStaticPayload: string | null;
    namaBank: string | null;
    nomorRekening: string | null;
    atasNamaRekening: string | null;
    createdAt: Date | null;
  };
  profil: {
    namaRumahQuran: string;
    urlLogo: string | null;
    warnaTema: string | null;
    passwordAbsensi: string | null;
    isPsbAktif: boolean | null;
    isCountdownAktif: boolean | null;
    batasWaktuPsb: Date | null;
  } | null;
  admins: Array<{
    user: {
      id: string;
      name: string;
      email: string;
      emailVerified: boolean;
      image: string | null;
      role: string | null;
      idCabang: string | null;
      createdAt: Date;
      updatedAt: Date;
    };
    account: {
      id: string;
      accountId: string;
      providerId: string;
      userId: string;
      password: string | null;
      createdAt: Date;
      updatedAt: Date;
    } | null;
  }>;
}

export interface PushTursoResult {
  success: boolean;
  tablesChecked?: number;
  columnsAdded?: number;
  indexesApplied?: number;
  adminsSynced?: number;
  durationMs?: number;
  error?: string;
}

export interface DeployHookResult {
  success: boolean;
  statusCode?: number;
  jobId?: string | null;
  jobState?: string | null;
  error?: string;
}

function toUnixSeconds(val: Date | null | undefined): number | null {
  if (!val) return null;
  const ms = new Date(val).getTime();
  if (Number.isNaN(ms)) return null;
  return Math.floor(ms / 1000);
}

function makeAlterSafeColumnDef(rawDef: string): string {
  // SQLite ALTER TABLE ADD COLUMN forbids NOT NULL unless a non-null DEFAULT is provided
  if (/\bNOT\s+NULL\b/i.test(rawDef) && !/\bDEFAULT\b/i.test(rawDef)) {
    return rawDef.replace(/\s*\bNOT\s+NULL\b/gi, "").trim();
  }
  return rawDef.trim();
}

export function parseFullSchemaDdl(ddlSql: string = FULL_TURSO_SCHEMA_SQL): {
  tables: ParsedTableDdl[];
  indexes: string[];
} {
  const normalized = ddlSql.replace(/\r\n/g, "\n");
  const tables: ParsedTableDdl[] = [];
  const indexes: string[] = [];

  const tableRegex = /CREATE TABLE `([^`]+)`\s*\(([\s\S]*?)\n\);/g;
  let match: RegExpExecArray | null;
  while ((match = tableRegex.exec(normalized)) !== null) {
    const tableName = match[1];
    const body = match[2];
    const createSql = `CREATE TABLE IF NOT EXISTS \`${tableName}\` (${body}\n);`;

    const columns: ParsedTableColumn[] = [];
    for (const rawLine of body.split("\n")) {
      const line = rawLine.trim().replace(/,$/, "");
      if (!line.startsWith("`")) continue;
      const colMatch = line.match(/^`([^`]+)`\s+([\s\S]+)$/);
      if (!colMatch) continue;
      const colName = colMatch[1];
      const colRest = colMatch[2];
      const isPrimaryKey = /\bPRIMARY\s+KEY\b/i.test(colRest);
      columns.push({
        name: colName,
        alterDef: makeAlterSafeColumnDef(colRest),
        isPrimaryKey,
      });
    }

    tables.push({ tableName, createSql, columns });
  }

  const indexRegex = /^(CREATE\s+(?:UNIQUE\s+)?INDEX\s+`[^`]+`\s+ON\s+`[^`]+`\s*\([^)]+\)\s*;)/gm;
  let idxMatch: RegExpExecArray | null;
  while ((idxMatch = indexRegex.exec(normalized)) !== null) {
    const stmt = idxMatch[1]
      .replace(/^CREATE UNIQUE INDEX\s+`/i, "CREATE UNIQUE INDEX IF NOT EXISTS `")
      .replace(/^CREATE INDEX\s+`/i, "CREATE INDEX IF NOT EXISTS `");
    indexes.push(stmt);
  }

  return { tables, indexes };
}

export async function applySchemaAndSeedToClient(
  client: Client,
  seed: TenantSeedPayload
): Promise<PushTursoResult> {
  const start = Date.now();
  const { tables, indexes } = parseFullSchemaDdl();

  await client.execute("PRAGMA foreign_keys = OFF");

  let columnsAdded = 0;
  for (const tbl of tables) {
    await client.execute(tbl.createSql);

    const infoRes = await client.execute(`PRAGMA table_info(\`${tbl.tableName}\`)`);
    const existingCols = new Set(
      infoRes.rows.map((r) => String(r.name ?? "").toLowerCase())
    );

    for (const col of tbl.columns) {
      if (col.isPrimaryKey) continue;
      if (existingCols.has(col.name.toLowerCase())) continue;
      await client.execute(
        `ALTER TABLE \`${tbl.tableName}\` ADD COLUMN \`${col.name}\` ${col.alterDef}`
      );
      columnsAdded++;
    }
  }

  for (const idxSql of indexes) {
    await client.execute(idxSql);
  }

  // Seed data awal lembaga (tanpa menyalin kredensial infra/deploy/token vendor)
  const c = seed.cabang;
  const nowSec = Math.floor(Date.now() / 1000);
  await client.execute({
    sql: `INSERT INTO cabang (
      id, nama_cabang, slug, jenis_lembaga, alamat, is_aktif, fitur_terkunci,
      tipe_lisensi, paket_nama, harga_lisensi, tanggal_mulai_langganan, tanggal_berakhir_langganan,
      qris_static_payload, nama_bank, nomor_rekening, atas_nama_rekening, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      nama_cabang = excluded.nama_cabang,
      slug = excluded.slug,
      jenis_lembaga = excluded.jenis_lembaga,
      alamat = excluded.alamat,
      is_aktif = excluded.is_aktif,
      fitur_terkunci = excluded.fitur_terkunci,
      tipe_lisensi = excluded.tipe_lisensi,
      paket_nama = excluded.paket_nama,
      harga_lisensi = excluded.harga_lisensi,
      tanggal_mulai_langganan = excluded.tanggal_mulai_langganan,
      tanggal_berakhir_langganan = excluded.tanggal_berakhir_langganan,
      qris_static_payload = excluded.qris_static_payload,
      nama_bank = excluded.nama_bank,
      nomor_rekening = excluded.nomor_rekening,
      atas_nama_rekening = excluded.atas_nama_rekening`,
    args: [
      c.id,
      c.namaCabang,
      c.slug,
      c.jenisLembaga,
      c.alamat,
      c.isAktif ? 1 : 0,
      c.fiturTerkunci,
      c.tipeLisensi,
      c.paketNama,
      c.hargaLisensi,
      toUnixSeconds(c.tanggalMulaiLangganan),
      toUnixSeconds(c.tanggalBerakhirLangganan),
      c.qrisStaticPayload,
      c.namaBank,
      c.nomorRekening,
      c.atasNamaRekening,
      toUnixSeconds(c.createdAt) ?? nowSec,
    ],
  });

  // Seed pengaturan_profil jika belum ada
  const existingProfil = await client.execute({
    sql: "SELECT id FROM pengaturan_profil WHERE id_cabang = ? LIMIT 1",
    args: [c.id],
  });
  if (existingProfil.rows.length === 0) {
    const p = seed.profil;
    await client.execute({
      sql: `INSERT INTO pengaturan_profil (
        id, id_cabang, nama_rumah_quran, url_logo, warna_tema, password_absensi,
        is_psb_aktif, is_countdown_aktif, batas_waktu_psb
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        uuidv4(),
        c.id,
        p?.namaRumahQuran || c.namaCabang,
        p?.urlLogo || null,
        p?.warnaTema || null,
        p?.passwordAbsensi || null,
        p?.isPsbAktif === false ? 0 : 1,
        p?.isCountdownAktif ? 1 : 0,
        toUnixSeconds(p?.batasWaktuPsb),
      ],
    });
  }

  // Seed 7 hari aktif jika belum ada
  const existingDays = await client.execute({
    sql: "SELECT id FROM pengaturan_hari_aktif WHERE id_cabang = ? LIMIT 1",
    args: [c.id],
  });
  if (existingDays.rows.length === 0) {
    const days = [
      { key: "senin", label: "Senin", aktif: 1 },
      { key: "selasa", label: "Selasa", aktif: 1 },
      { key: "rabu", label: "Rabu", aktif: 1 },
      { key: "kamis", label: "Kamis", aktif: 1 },
      { key: "jumat", label: "Jumat", aktif: 1 },
      { key: "sabtu", label: "Sabtu", aktif: 1 },
      { key: "minggu", label: "Minggu", aktif: 0 },
    ];
    for (const d of days) {
      await client.execute({
        sql: "INSERT OR IGNORE INTO pengaturan_hari_aktif (id, id_cabang, hari, is_aktif) VALUES (?, ?, ?, ?)",
        args: [`${c.id}_${d.key}`, c.id, d.label, d.aktif],
      });
    }
  }

  // Seed pengaturan_absensi_global jika belum ada
  const existingGlobal = await client.execute({
    sql: "SELECT id FROM pengaturan_absensi_global WHERE id_cabang = ? LIMIT 1",
    args: [c.id],
  });
  if (existingGlobal.rows.length === 0) {
    await client.execute({
      sql: `INSERT INTO pengaturan_absensi_global (
        id, id_cabang, is_auto_alpa_aktif, is_audio_masuk_aktif,
        is_audio_pulang_aktif, is_audio_gagal_aktif, is_sleep_aktif, sleep_termasuk_guru
      ) VALUES (?, ?, 0, 1, 1, 1, 0, 1)`,
      args: [uuidv4(), c.id],
    });
  }

  // Sync admin users & credential accounts milik lembaga ini
  let adminsSynced = 0;
  for (const adm of seed.admins) {
    const u = adm.user;
    await client.execute({
      sql: `INSERT OR IGNORE INTO user (
        id, name, email, emailVerified, image, role, idCabang, createdAt, updatedAt
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        u.id,
        u.name,
        u.email,
        u.emailVerified ? 1 : 0,
        u.image,
        u.role || "admin_cabang",
        c.id,
        toUnixSeconds(u.createdAt) ?? nowSec,
        toUnixSeconds(u.updatedAt) ?? nowSec,
      ],
    });

    if (adm.account) {
      const a = adm.account;
      await client.execute({
        sql: `INSERT INTO account (
          id, accountId, providerId, userId, password, createdAt, updatedAt
        ) VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          password = excluded.password,
          updatedAt = excluded.updatedAt`,
        args: [
          a.id,
          a.accountId,
          a.providerId,
          a.userId,
          a.password,
          toUnixSeconds(a.createdAt) ?? nowSec,
          toUnixSeconds(a.updatedAt) ?? nowSec,
        ],
      });
    }
    adminsSynced++;
  }

  await client.execute("PRAGMA foreign_keys = ON");

  return {
    success: true,
    tablesChecked: tables.length,
    columnsAdded,
    indexesApplied: indexes.length,
    adminsSynced,
    durationMs: Date.now() - start,
  };
}

export async function pushSchemaAndSeedToRemoteTurso(
  dbUrl: string,
  dbToken: string | null | undefined,
  seed: TenantSeedPayload
): Promise<PushTursoResult> {
  const check = validateRemoteDbUrl(dbUrl);
  if (!check.ok || !check.value) {
    return {
      success: false,
      error: check.error || "Link Database Turso wajib diisi.",
    };
  }

  const client = createClient({
    url: check.value,
    authToken: dbToken?.trim() || undefined,
  });

  try {
    return await applySchemaAndSeedToClient(client, seed);
  } catch (error: unknown) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Gagal push skema ke database Turso.",
    };
  } finally {
    client.close();
  }
}

export async function triggerDeployHookWebhook(hookUrl: string): Promise<DeployHookResult> {
  const check = validateVercelDeployHookUrl(hookUrl);
  if (!check.ok || !check.value) {
    return {
      success: false,
      error: check.error || "Deploy Hook URL wajib diisi.",
    };
  }

  try {
    const res = await fetch(check.value, {
      method: "POST",
      signal: AbortSignal.timeout(10000),
    });
    const text = await res.text();
    let parsed: { job?: { id?: string; state?: string } } | null = null;
    try {
      parsed = JSON.parse(text) as { job?: { id?: string; state?: string } };
    } catch {
      parsed = null;
    }

    if (!res.ok) {
      return {
        success: false,
        statusCode: res.status,
        error: `Deploy Hook mengembalikan HTTP ${res.status}: ${text.slice(0, 200)}`,
      };
    }

    return {
      success: true,
      statusCode: res.status,
      jobId: parsed?.job?.id ?? null,
      jobState: parsed?.job?.state ?? "PENDING",
    };
  } catch (error: unknown) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Gagal memanggil Deploy Hook.",
    };
  }
}
