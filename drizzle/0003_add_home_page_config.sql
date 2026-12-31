CREATE TABLE IF NOT EXISTS `pengaturan_halaman_depan` (
  `id` text PRIMARY KEY NOT NULL,
  `template_id` text DEFAULT 'klasik' NOT NULL,
  `config_json` text NOT NULL,
  `updated_at` integer NOT NULL
);
