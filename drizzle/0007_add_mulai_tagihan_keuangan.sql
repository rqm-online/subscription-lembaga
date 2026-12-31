-- Migrasi: Pengaturan bulan & tahun mulai tagihan di Portal Ortu (per jenis tagihan)

ALTER TABLE `pengaturan_keuangan` ADD COLUMN `mulai_bulan` integer;
ALTER TABLE `pengaturan_keuangan` ADD COLUMN `mulai_tahun` integer;
