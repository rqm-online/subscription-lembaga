-- Superadmin per-tenant infrastructure & repository vault
ALTER TABLE `cabang` ADD COLUMN `db_url` text;
ALTER TABLE `cabang` ADD COLUMN `db_token_encrypted` text;
ALTER TABLE `cabang` ADD COLUMN `github_url` text;
ALTER TABLE `cabang` ADD COLUMN `deployment_url` text;
ALTER TABLE `cabang` ADD COLUMN `catatan_infra` text;
