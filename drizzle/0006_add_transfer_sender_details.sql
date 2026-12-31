-- Migrasi: Detail pengirim & jam transfer (HH:mm:ss WIB) untuk pembayaran QRIS/Transfer tanpa angka unik

ALTER TABLE `keuangan_topup` ADD COLUMN `atas_nama_pengirim` text;
ALTER TABLE `keuangan_topup` ADD COLUMN `jam_transfer` text;

ALTER TABLE `transaksi_donasi` ADD COLUMN `atas_nama_pengirim` text;
ALTER TABLE `transaksi_donasi` ADD COLUMN `jam_transfer` text;
ALTER TABLE `transaksi_donasi` ADD COLUMN `bukti_url` text;
