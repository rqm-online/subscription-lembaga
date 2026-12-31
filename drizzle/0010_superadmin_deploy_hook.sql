-- Deploy hook terenkripsi per lembaga untuk trigger re-deploy dari Superadmin
ALTER TABLE `cabang` ADD COLUMN `deploy_hook_encrypted` text;
