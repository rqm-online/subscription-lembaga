-- Migrasi: Libur Parsial (per halaqah / rentang tanggal) & Mode Sleep / Libur Semester

ALTER TABLE `hari_libur` ADD COLUMN `tanggal_selesai` text;
ALTER TABLE `hari_libur` ADD COLUMN `id_halaqoh` text REFERENCES `halaqoh`(`id`);
CREATE INDEX IF NOT EXISTS `idx_hari_libur_halaqoh` ON `hari_libur` (`id_halaqoh`, `is_aktif`);

ALTER TABLE `pengaturan_absensi_global` ADD COLUMN `is_sleep_aktif` integer DEFAULT 0 NOT NULL;
ALTER TABLE `pengaturan_absensi_global` ADD COLUMN `sleep_mulai` integer;
ALTER TABLE `pengaturan_absensi_global` ADD COLUMN `sleep_selesai` integer;
ALTER TABLE `pengaturan_absensi_global` ADD COLUMN `sleep_keterangan` text;
ALTER TABLE `pengaturan_absensi_global` ADD COLUMN `sleep_termasuk_guru` integer DEFAULT 1 NOT NULL;
