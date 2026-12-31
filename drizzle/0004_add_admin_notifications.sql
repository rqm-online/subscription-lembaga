CREATE TABLE IF NOT EXISTS `notifikasi_admin` (
  `id` text PRIMARY KEY NOT NULL,
  `kategori` text NOT NULL,
  `judul` text NOT NULL,
  `pesan` text NOT NULL,
  `tautan` text,
  `is_read` integer DEFAULT false NOT NULL,
  `id_cabang` text,
  `created_at` integer NOT NULL
);

CREATE INDEX IF NOT EXISTS `idx_notifikasi_admin_created` ON `notifikasi_admin` (`created_at`);
CREATE INDEX IF NOT EXISTS `idx_notifikasi_admin_read_created` ON `notifikasi_admin` (`is_read`, `created_at`);
