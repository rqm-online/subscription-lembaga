# Desain Arsitektur Multi-Tenant SaaS, Kunci Fitur, & Pintu Rahasia Superadmin

**Tanggal:** 31/12/2026  
**Status:** Disetujui — Tahap 1 (Fondasi & Panel Rahasia Superadmin)

---

## 1. Tujuan & Keputusan Produk
1. **Model Bisnis**: Multi-Tenant SaaS (1 aplikasi & 1 database Turso/LibSQL untuk banyak lembaga **Rumah Qur'an [RQ]** dan **MDT**).
2. **Posisi Superadmin Tersembunyi**:
   - Akun `role === "superadmin"` tidak memiliki tautan atau petunjuk apa pun di halaman `/`, `/login`, maupun `Sidebar.tsx` admin lembaga.
   - Diakses melalui **1 pintu rahasia** (`/akses-khusus/[token]`) yang divalidasi oleh `SUPERADMIN_ENTRY_TOKEN` di environment server (`notFound()` 404 jika salah/tidak diatur).
   - Superadmin tidak masuk/memantau ke dalam dashboard operasional lembaga agar lembaga pembeli merasa privat dan nyaman.
3. **Penguncian Fitur 3 Lapis**:
   - **UI Sidebar**: Menu yang dikunci oleh Superadmin tetap tampil di Sidebar Admin Lembaga dengan ikon **gembok 🔒** dan tidak dapat diklik.
   - **Page Guard**: Akses URL langsung dialihkan ke `/fitur-terkunci`.
   - **Action Guard**: Eksekusi Server Action terkait ditolak di server.
4. **Model Pembelian / Lisensi**:
   - **Jual Putus (`lifetime`)**: 1 kali pembelian, tanpa tanggal kedaluwarsa selama status lembaga aktif.
   - **Berlangganan Bulanan (`subscription`)**: Memiliki tanggal mulai dan tanggal berakhir (`tanggalBerakhirLangganan`). Jika kedaluwarsa, akses admin & portal lembaga otomatis tertahan di `/langganan-berakhir` hingga diperpanjang Superadmin.
   - **QRIS Master & Rekening Bank Lembaga**: Diatur masing-masing oleh admin lembaga (jika fitur keuangannya tidak dikunci) dengan auto-decode gambar QRIS statis via `jsqr`—tanpa fallback ke QRIS/rekening default.
5. **Routing Portal Publik**:
   - Lembaga memiliki `slug` unik dengan portal di `/l/[slug]/...` (`psb`, `portal-ortu`, `portal-guru`, `portal-privat`, `akses-absen`, `pindai-qr`, `pindai-wajah`, `absensi/manual`), sementara `/` adalah halaman depan SaaS.

---

## 2. Tahapan Implementasi
- **Tahap 1 (Fondasi — Dikerjakan Sekarang)**:
  1. Perluasan schema `cabang` sebagai tabel Lembaga (Tenant), penambahan tabel `riwayat_langganan`, penambahan kolom `idCabang` di seluruh tabel akar, dan migrasi `drizzle/0008_multi_tenant_saas.sql`.
  2. Pembuatan `src/lib/features.ts` (*Feature Registry* & Preset Paket) dan `src/lib/tenant.ts` (validasi lisensi, feature lock, dan fallback lembaga default).
  3. Pengetatan `src/lib/auth-guard.ts` & `src/app/api/auth/[...all]/route.ts` (hapus celah `!user.idCabang`), pembuatan `src/lib/superadmin-gate.ts`, pembaruan `src/proxy.ts` & `src/components/AppLayout.tsx`.
  4. Pembangunan **Panel Rahasia Superadmin** di `src/app/akses-khusus/[token]/` (CRUD Lembaga RQ/MDT, Checklist Kunci Fitur 🔒, Manajemen Akun Admin Lembaga, Aktivasi Jual Putus & Perpanjangan Bulanan, Riwayat Transaksi Lisensi).
  5. Pembaruan `src/components/Sidebar.tsx` (tampilan gembok 🔒 & penyembunyian menu Cabang dari admin lembaga), serta halaman `/fitur-terkunci` & `/langganan-berakhir`.
- **Tahap 2 (Isolasi Penuh Modul Operasional, QRIS Master, `/l/[slug]`, & Cron)**:
  1. Memperbarui seluruh Server Actions & halaman Admin (Santri, Guru, Halaqoh, Keuangan, Buku Kas, Katalog, Donasi, PSB, Mutabaah, Poin, Laporan, Pengaturan, Santri Privat) agar memfilter dan menyimpan `idCabang` secara ketat + memasang `{ feature: ... }` di setiap `requireAdminPage` / `requireAdminAction`.
  2. Menambahkan UI Upload **QRIS Master (`jsqr`) & Rekening Bank Lembaga** di Pengaturan Keuangan dan menghubungkannya ke Portal Ortu.
  3. Membangun route dinamis `/l/[slug]/...` untuk halaman depan lembaga, PSB, Kiosk, Portal Ortu, Portal Guru, dan Portal Privat.
  4. Mengisolasi seluruh `/api/cron/*` dan `/api/fonnte-webhook` per lembaga aktif & berlisensi valid.
