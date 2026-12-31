-- Migrasi Multi-Tenant SaaS (Lembaga RQ/MDT, Kunci Fitur, Lisensi Jual Putus & Bulanan, QRIS/Rekening Lembaga)

-- 1. Perluasan tabel cabang menjadi tabel Lembaga (Tenant)
ALTER TABLE `cabang` ADD COLUMN `slug` text;
ALTER TABLE `cabang` ADD COLUMN `jenis_lembaga` text NOT NULL DEFAULT 'RQ';
ALTER TABLE `cabang` ADD COLUMN `is_aktif` integer NOT NULL DEFAULT 1;
ALTER TABLE `cabang` ADD COLUMN `fitur_terkunci` text NOT NULL DEFAULT '[]';
ALTER TABLE `cabang` ADD COLUMN `tipe_lisensi` text NOT NULL DEFAULT 'lifetime';
ALTER TABLE `cabang` ADD COLUMN `paket_nama` text;
ALTER TABLE `cabang` ADD COLUMN `harga_lisensi` integer NOT NULL DEFAULT 0;
ALTER TABLE `cabang` ADD COLUMN `tanggal_mulai_langganan` integer;
ALTER TABLE `cabang` ADD COLUMN `tanggal_berakhir_langganan` integer;
ALTER TABLE `cabang` ADD COLUMN `qris_static_payload` text;
ALTER TABLE `cabang` ADD COLUMN `nama_bank` text;
ALTER TABLE `cabang` ADD COLUMN `nomor_rekening` text;
ALTER TABLE `cabang` ADD COLUMN `atas_nama_rekening` text;
ALTER TABLE `cabang` ADD COLUMN `created_at` integer;

CREATE UNIQUE INDEX IF NOT EXISTS `idx_cabang_slug` ON `cabang` (`slug`);
CREATE INDEX IF NOT EXISTS `idx_cabang_aktif_lisensi` ON `cabang` (`is_aktif`, `tipe_lisensi`);

-- 2. Tabel Riwayat Transaksi Lisensi / Langganan Lembaga
CREATE TABLE IF NOT EXISTS `riwayat_langganan` (
  `id` text PRIMARY KEY NOT NULL,
  `id_cabang` text NOT NULL REFERENCES `cabang`(`id`),
  `tipe_lisensi` text NOT NULL,
  `paket_nama` text,
  `nominal` integer NOT NULL DEFAULT 0,
  `periode_mulai` integer,
  `periode_selesai` integer,
  `catatan` text,
  `created_at` integer NOT NULL
);
CREATE INDEX IF NOT EXISTS `idx_riwayat_langganan_cabang` ON `riwayat_langganan` (`id_cabang`, `created_at`);

-- 3. Tambahkan kolom id_cabang + index ke seluruh tabel akar
ALTER TABLE `pengaturan_profil` ADD COLUMN `id_cabang` text;
CREATE INDEX IF NOT EXISTS `idx_pengaturan_profil_cabang` ON `pengaturan_profil` (`id_cabang`);

ALTER TABLE `halaqoh` ADD COLUMN `id_cabang` text;
CREATE INDEX IF NOT EXISTS `idx_halaqoh_cabang` ON `halaqoh` (`id_cabang`);

ALTER TABLE `guru` ADD COLUMN `id_cabang` text;
CREATE INDEX IF NOT EXISTS `idx_guru_cabang` ON `guru` (`id_cabang`);

ALTER TABLE `sesi_absensi` ADD COLUMN `id_cabang` text;
CREATE INDEX IF NOT EXISTS `idx_sesi_absensi_cabang` ON `sesi_absensi` (`id_cabang`);

ALTER TABLE `fonnte_tokens` ADD COLUMN `id_cabang` text;
CREATE INDEX IF NOT EXISTS `idx_fonnte_tokens_cabang` ON `fonnte_tokens` (`id_cabang`);

ALTER TABLE `pengaturan_humas` ADD COLUMN `id_cabang` text;
CREATE INDEX IF NOT EXISTS `idx_pengaturan_humas_cabang` ON `pengaturan_humas` (`id_cabang`);

ALTER TABLE `template_pesan` ADD COLUMN `id_cabang` text;
CREATE INDEX IF NOT EXISTS `idx_template_pesan_cabang` ON `template_pesan` (`id_cabang`);

ALTER TABLE `pendaftar` ADD COLUMN `id_cabang` text;
CREATE INDEX IF NOT EXISTS `idx_pendaftar_cabang` ON `pendaftar` (`id_cabang`);

ALTER TABLE `sesi` ADD COLUMN `id_cabang` text;
CREATE INDEX IF NOT EXISTS `idx_sesi_cabang` ON `sesi` (`id_cabang`);

ALTER TABLE `pengaturan_hari_aktif` ADD COLUMN `id_cabang` text;
CREATE INDEX IF NOT EXISTS `idx_hari_aktif_cabang` ON `pengaturan_hari_aktif` (`id_cabang`);

ALTER TABLE `hari_libur` ADD COLUMN `id_cabang` text;
CREATE INDEX IF NOT EXISTS `idx_hari_libur_cabang` ON `hari_libur` (`id_cabang`, `is_aktif`);

ALTER TABLE `pengaturan_absensi_global` ADD COLUMN `id_cabang` text;
CREATE INDEX IF NOT EXISTS `idx_absensi_global_cabang` ON `pengaturan_absensi_global` (`id_cabang`);

ALTER TABLE `pengaturan_halaman_sukses` ADD COLUMN `id_cabang` text;
CREATE INDEX IF NOT EXISTS `idx_halaman_sukses_cabang` ON `pengaturan_halaman_sukses` (`id_cabang`);

ALTER TABLE `kategori_poin` ADD COLUMN `id_cabang` text;
CREATE INDEX IF NOT EXISTS `idx_kategori_poin_cabang` ON `kategori_poin` (`id_cabang`);

ALTER TABLE `keluarga` ADD COLUMN `id_cabang` text;
CREATE INDEX IF NOT EXISTS `idx_keluarga_cabang` ON `keluarga` (`id_cabang`);

ALTER TABLE `pengaturan_keuangan` ADD COLUMN `id_cabang` text;
CREATE INDEX IF NOT EXISTS `idx_pengaturan_keuangan_cabang` ON `pengaturan_keuangan` (`id_cabang`);

ALTER TABLE `keuangan_buku_kas` ADD COLUMN `id_cabang` text;
CREATE INDEX IF NOT EXISTS `idx_keuangan_buku_kas_cabang` ON `keuangan_buku_kas` (`id_cabang`, `tanggal`);

ALTER TABLE `pengumuman_portal` ADD COLUMN `id_cabang` text;
CREATE INDEX IF NOT EXISTS `idx_pengumuman_portal_cabang` ON `pengumuman_portal` (`id_cabang`);

ALTER TABLE `katalog_kebutuhan` ADD COLUMN `id_cabang` text;
CREATE INDEX IF NOT EXISTS `idx_katalog_kebutuhan_cabang` ON `katalog_kebutuhan` (`id_cabang`);

ALTER TABLE `program_donasi` ADD COLUMN `id_cabang` text;
CREATE INDEX IF NOT EXISTS `idx_program_donasi_cabang` ON `program_donasi` (`id_cabang`);

ALTER TABLE `pengumuman_guru` ADD COLUMN `id_cabang` text;
CREATE INDEX IF NOT EXISTS `idx_pengumuman_guru_cabang` ON `pengumuman_guru` (`id_cabang`);

ALTER TABLE `id_card_templates` ADD COLUMN `id_cabang` text;
CREATE INDEX IF NOT EXISTS `idx_id_card_templates_cabang` ON `id_card_templates` (`id_cabang`);

ALTER TABLE `santri_privat` ADD COLUMN `id_cabang` text;
CREATE INDEX IF NOT EXISTS `idx_santri_privat_cabang` ON `santri_privat` (`id_cabang`);

ALTER TABLE `pengaturan_halaman_depan` ADD COLUMN `id_cabang` text;
CREATE INDEX IF NOT EXISTS `idx_halaman_depan_cabang` ON `pengaturan_halaman_depan` (`id_cabang`);
