import "dotenv/config";
import { createClient, type Client } from "@libsql/client";
import { v4 as uuidv4 } from "uuid";

async function ensureColumn(
  client: Client,
  table: string,
  column: string,
  ddlTypeAndDefault: string
): Promise<void> {
  const info = await client.execute(`PRAGMA table_info(\`${table}\`)`);
  const exists = info.rows.some(
    (row) => String(row.name).toLowerCase() === column.toLowerCase()
  );
  if (!exists) {
    await client.execute(`ALTER TABLE \`${table}\` ADD COLUMN \`${column}\` ${ddlTypeAndDefault}`);
    console.log(`[ADD COLUMN] ${table}.${column}`);
  }
}

async function run() {
  const client = createClient({
    url: process.env.DATABASE_URL || "file:./sqlite.db",
    authToken: process.env.DATABASE_AUTH_TOKEN,
  });

  console.log("Memulai migrasi Multi-Tenant SaaS (0008)...");

  // 1. Perluasan tabel cabang
  await ensureColumn(client, "cabang", "slug", "text");
  await ensureColumn(client, "cabang", "jenis_lembaga", "text NOT NULL DEFAULT 'RQ'");
  await ensureColumn(client, "cabang", "is_aktif", "integer NOT NULL DEFAULT 1");
  await ensureColumn(client, "cabang", "fitur_terkunci", "text NOT NULL DEFAULT '[]'");
  await ensureColumn(client, "cabang", "tipe_lisensi", "text NOT NULL DEFAULT 'lifetime'");
  await ensureColumn(client, "cabang", "paket_nama", "text");
  await ensureColumn(client, "cabang", "harga_lisensi", "integer NOT NULL DEFAULT 0");
  await ensureColumn(client, "cabang", "tanggal_mulai_langganan", "integer");
  await ensureColumn(client, "cabang", "tanggal_berakhir_langganan", "integer");
  await ensureColumn(client, "cabang", "qris_static_payload", "text");
  await ensureColumn(client, "cabang", "nama_bank", "text");
  await ensureColumn(client, "cabang", "nomor_rekening", "text");
  await ensureColumn(client, "cabang", "atas_nama_rekening", "text");
  await ensureColumn(client, "cabang", "created_at", "integer");

  await client.execute("CREATE UNIQUE INDEX IF NOT EXISTS `idx_cabang_slug` ON `cabang` (`slug`)");
  await client.execute("CREATE INDEX IF NOT EXISTS `idx_cabang_aktif_lisensi` ON `cabang` (`is_aktif`, `tipe_lisensi`)");

  // 2. Tabel riwayat_langganan
  await client.execute(`
    CREATE TABLE IF NOT EXISTS \`riwayat_langganan\` (
      \`id\` text PRIMARY KEY NOT NULL,
      \`id_cabang\` text NOT NULL REFERENCES \`cabang\`(\`id\`),
      \`tipe_lisensi\` text NOT NULL,
      \`paket_nama\` text,
      \`nominal\` integer NOT NULL DEFAULT 0,
      \`periode_mulai\` integer,
      \`periode_selesai\` integer,
      \`catatan\` text,
      \`created_at\` integer NOT NULL
    )
  `);
  await client.execute("CREATE INDEX IF NOT EXISTS `idx_riwayat_langganan_cabang` ON `riwayat_langganan` (`id_cabang`, `created_at`)");

  // 3. Tambahkan kolom id_cabang ke semua tabel akar
  const tenantTables: Array<{ table: string; indexName: string; indexCols: string }> = [
    { table: "pengaturan_profil", indexName: "idx_pengaturan_profil_cabang", indexCols: "`id_cabang`" },
    { table: "halaqoh", indexName: "idx_halaqoh_cabang", indexCols: "`id_cabang`" },
    { table: "guru", indexName: "idx_guru_cabang", indexCols: "`id_cabang`" },
    { table: "sesi_absensi", indexName: "idx_sesi_absensi_cabang", indexCols: "`id_cabang`" },
    { table: "fonnte_tokens", indexName: "idx_fonnte_tokens_cabang", indexCols: "`id_cabang`" },
    { table: "pengaturan_humas", indexName: "idx_pengaturan_humas_cabang", indexCols: "`id_cabang`" },
    { table: "template_pesan", indexName: "idx_template_pesan_cabang", indexCols: "`id_cabang`" },
    { table: "pendaftar", indexName: "idx_pendaftar_cabang", indexCols: "`id_cabang`" },
    { table: "sesi", indexName: "idx_sesi_cabang", indexCols: "`id_cabang`" },
    { table: "pengaturan_hari_aktif", indexName: "idx_hari_aktif_cabang", indexCols: "`id_cabang`" },
    { table: "hari_libur", indexName: "idx_hari_libur_cabang", indexCols: "`id_cabang`, `is_aktif`" },
    { table: "pengaturan_absensi_global", indexName: "idx_absensi_global_cabang", indexCols: "`id_cabang`" },
    { table: "pengaturan_halaman_sukses", indexName: "idx_halaman_sukses_cabang", indexCols: "`id_cabang`" },
    { table: "kategori_poin", indexName: "idx_kategori_poin_cabang", indexCols: "`id_cabang`" },
    { table: "keluarga", indexName: "idx_keluarga_cabang", indexCols: "`id_cabang`" },
    { table: "pengaturan_keuangan", indexName: "idx_pengaturan_keuangan_cabang", indexCols: "`id_cabang`" },
    { table: "keuangan_buku_kas", indexName: "idx_keuangan_buku_kas_cabang", indexCols: "`id_cabang`, `tanggal`" },
    { table: "pengumuman_portal", indexName: "idx_pengumuman_portal_cabang", indexCols: "`id_cabang`" },
    { table: "katalog_kebutuhan", indexName: "idx_katalog_kebutuhan_cabang", indexCols: "`id_cabang`" },
    { table: "program_donasi", indexName: "idx_program_donasi_cabang", indexCols: "`id_cabang`" },
    { table: "pengumuman_guru", indexName: "idx_pengumuman_guru_cabang", indexCols: "`id_cabang`" },
    { table: "id_card_templates", indexName: "idx_id_card_templates_cabang", indexCols: "`id_cabang`" },
    { table: "santri_privat", indexName: "idx_santri_privat_cabang", indexCols: "`id_cabang`" },
    { table: "pengaturan_halaman_depan", indexName: "idx_halaman_depan_cabang", indexCols: "`id_cabang`" },
  ];

  for (const item of tenantTables) {
    await ensureColumn(client, item.table, "id_cabang", "text");
    await client.execute(`CREATE INDEX IF NOT EXISTS \`${item.indexName}\` ON \`${item.table}\` (${item.indexCols})`);
  }

  // 4. Pastikan ada lembaga default & backfill data lama yang id_cabang-nya masih NULL
  const existingCabang = await client.execute("SELECT id, nama_cabang, slug FROM cabang ORDER BY rowid ASC");
  let defaultCabangId: string;

  if (existingCabang.rows.length === 0) {
    const profilRes = await client.execute("SELECT nama_rumah_quran FROM pengaturan_profil LIMIT 1");
    const namaDefault = profilRes.rows[0]?.nama_rumah_quran
      ? String(profilRes.rows[0].nama_rumah_quran)
      : "Rumah Qur'an Mujaddid";
    defaultCabangId = uuidv4();
    await client.execute({
      sql: `INSERT INTO cabang (id, nama_cabang, slug, jenis_lembaga, is_aktif, fitur_terkunci, tipe_lisensi, paket_nama, harga_lisensi, created_at)
            VALUES (?, ?, ?, 'RQ', 1, '[]', 'lifetime', 'Jual Putus (Default)', 0, ?)`,
      args: [defaultCabangId, namaDefault, "rq-mujaddid", Math.floor(Date.now() / 1000)],
    });
    console.log(`[SEED] Membuat lembaga default: ${namaDefault} (${defaultCabangId})`);
  } else {
    defaultCabangId = String(existingCabang.rows[0].id);
    // Pastikan setiap cabang yang sudah ada memiliki slug unik
    for (let i = 0; i < existingCabang.rows.length; i++) {
      const row = existingCabang.rows[i];
      if (!row.slug) {
        const baseSlug = String(row.nama_cabang || `lembaga-${i + 1}`)
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-+|-+$/g, "") || `lembaga-${i + 1}`;
        const finalSlug = i === 0 ? baseSlug : `${baseSlug}-${i + 1}`;
        await client.execute({
          sql: "UPDATE cabang SET slug = ?, is_aktif = 1, tipe_lisensi = 'lifetime', fitur_terkunci = COALESCE(fitur_terkunci, '[]') WHERE id = ?",
          args: [finalSlug, String(row.id)],
        });
        console.log(`[SLUG] Set slug cabang ${row.id} -> ${finalSlug}`);
      }
    }
  }

  // Backfill id_cabang pada seluruh tabel akar + santri jika masih NULL
  const tablesToBackfill = ["santri", ...tenantTables.map((t) => t.table)];
  for (const tbl of tablesToBackfill) {
    const res = await client.execute({
      sql: `UPDATE \`${tbl}\` SET \`id_cabang\` = ? WHERE \`id_cabang\` IS NULL`,
      args: [defaultCabangId],
    });
    if (res.rowsAffected > 0) {
      console.log(`[BACKFILL] ${tbl}: ${res.rowsAffected} baris dihubungkan ke lembaga default`);
    }
  }

  console.log("Migrasi Multi-Tenant SaaS selesai dengan sukses!");
}

run().catch((err) => {
  console.error("Migrasi gagal:", err);
  process.exit(1);
});
