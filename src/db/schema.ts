import { sqliteTable, text, integer, real, index, uniqueIndex } from 'drizzle-orm/sqlite-core';

export const pengurus = sqliteTable('pengurus', {
  id: text('id').primaryKey(),
  nama: text('nama').notNull(),
  email: text('email').notNull().unique(),
  kataSandi: text('kata_sandi').notNull(),
  peran: text('peran').notNull()
});

export const pengaturanProfil = sqliteTable('pengaturan_profil', {
  id: text('id').primaryKey(),
  idCabang: text('id_cabang'),
  namaRumahQuran: text('nama_rumah_quran').notNull().default('Rumah Qur\'an'),
  urlLogo: text('url_logo'),
  warnaTema: text('warna_tema'),
  passwordAbsensi: text('password_absensi'),
  isPsbAktif: integer('is_psb_aktif', { mode: 'boolean' }).default(true),
  isCountdownAktif: integer('is_countdown_aktif', { mode: 'boolean' }).default(false),
  batasWaktuPsb: integer('batas_waktu_psb', { mode: 'timestamp' })
}, (t) => [
  index('idx_pengaturan_profil_cabang').on(t.idCabang),
]);

export const halaqoh = sqliteTable('halaqoh', {
  id: text('id').primaryKey(),
  idCabang: text('id_cabang'),
  namaHalaqoh: text('nama_halaqoh').notNull(),
  namaPengajar: text('nama_pengajar').notNull(),
  kontakPengajar: text('kontak_pengajar'), // Nomor WA Guru (legacy)
  idGuru: text('id_guru'), // Foreign key to guru.id (new, optional for backward compatibility)
  idSesiAbsensi: text('id_sesi_absensi').references(() => sesiAbsensi.id),
}, (t) => [
  index('idx_halaqoh_id_guru').on(t.idGuru),
  index('idx_halaqoh_id_sesi').on(t.idSesiAbsensi),
  index('idx_halaqoh_cabang').on(t.idCabang),
]);

// ==========================================
// MODUL GURU & PENGURUS (HRIS)
// ==========================================

export const guru = sqliteTable('guru', {
  id: text('id').primaryKey(),
  idCabang: text('id_cabang'),
  nip: text('nip').notNull().unique(), // Nomor Induk Pengurus
  namaLengkap: text('nama_lengkap').notNull(),
  jenisKelamin: text('jenis_kelamin'),
  tempatLahir: text('tempat_lahir'),
  tanggalLahir: text('tanggal_lahir'),
  tanggalAktif: text('tanggal_aktif'),
  alamat: text('alamat'),
  kontakWa: text('kontak_wa').notNull(),
  urlFotoWajah: text('url_foto_wajah'),
  dataVektorWajah: text('data_vektor_wajah'),
  kodeQr: text('kode_qr').unique(),
  statusAktif: integer('status_aktif', { mode: 'boolean' }).default(true),
  isGuruPrivat: integer('is_guru_privat', { mode: 'boolean' }).default(false),
  tanggalMasuk: integer('tanggal_masuk', { mode: 'timestamp' }),
}, (t) => [
  index('idx_guru_cabang').on(t.idCabang),
]);

export const kontrakGuru = sqliteTable('kontrak_guru', {
  id: text('id').primaryKey(),
  idGuru: text('id_guru').references(() => guru.id).notNull(),
  jabatan: text('jabatan').notNull(),
  jenisKontrak: text('jenis_kontrak').notNull().default('temporer'), // permanen, temporer
  tanggalMulai: integer('tanggal_mulai', { mode: 'timestamp' }),
  tanggalSelesai: integer('tanggal_selesai', { mode: 'timestamp' }),
  satuanKafalah: real('satuan_kafalah').notNull().default(0), // Gaji/Fee per kehadiran
  statusKontrak: text('status_kontrak').notNull().default('menunggu_ttd'), // menunggu_ttd, aktif, selesai
  eSignUrl: text('e_sign_url'), // TTD Digital dari Cloudinary
  dokumenUrl: text('dokumen_url'), // PDF Kontrak
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull()
}, (t) => [
  index('idx_kontrak_guru_id_guru').on(t.idGuru, t.statusKontrak),
]);

export const absensiGuru = sqliteTable('absensi_guru', {
  id: text('id').primaryKey(),
  idGuru: text('id_guru').references(() => guru.id).notNull(),
  waktuScan: integer('waktu_scan', { mode: 'timestamp' }).notNull(),
  metodeScan: text('metode_scan').notNull(), // wajah, qr, manual
  statusKehadiran: text('status_kehadiran').notNull(), // hadir, terlambat, dll
  jenisAbsen: text('jenis_absen').notNull(), // masuk / pulang
  isArchived: integer('is_archived').notNull().default(0),
}, (t) => [
  index('idx_absensi_guru_lookup').on(t.idGuru, t.isArchived, t.waktuScan),
  index('idx_absensi_guru_waktu_archived').on(t.isArchived, t.waktuScan),
]);

export const kafalahBonus = sqliteTable('kafalah_bonus', {
  id: text('id').primaryKey(),
  idGuru: text('id_guru').references(() => guru.id).notNull(),
  jenis: text('jenis').notNull(), // bonus / potongan
  nominal: real('nominal').notNull(),
  keterangan: text('keterangan').notNull(),
  tanggalDiberikan: integer('tanggal_diberikan', { mode: 'timestamp' }).notNull()
}, (t) => [
  index('idx_kafalah_bonus_guru_tgl').on(t.idGuru, t.tanggalDiberikan),
]);


export const sesiAbsensi = sqliteTable('sesi_absensi', {
  id: text('id').primaryKey(),
  idCabang: text('id_cabang'),
  namaSesi: text('nama_sesi').notNull(),
  waktuMulaiMasuk: text('waktu_mulai_masuk').notNull(), // Format HH:mm
  waktuBatasMasuk: text('waktu_batas_masuk').notNull(), // Lewat dari ini jadi Terlambat
  waktuMulaiPulang: text('waktu_mulai_pulang').notNull(),
  waktuNormalPulang: text('waktu_normal_pulang').notNull(), // Sebelum ini jadi Pulang Cepat
  waktuTutup: text('waktu_tutup').notNull() // Mesin absen tidak bisa digunakan setelah ini
}, (t) => [
  index('idx_sesi_absensi_cabang').on(t.idCabang),
]);

export const santri = sqliteTable('santri', {
  id: text('id').primaryKey(),
  nomorInduk: text('nomor_induk').notNull().unique(),
  namaLengkap: text('nama_lengkap').notNull(),
  idHalaqoh: text('id_halaqoh').references(() => halaqoh.id),
  idSesiAbsensi: text('id_sesi_absensi').references(() => sesiAbsensi.id),
  kontakOrtu: text('kontak_ortu').notNull(),
  urlFotoWajah: text('url_foto_wajah'),
  dataVektorWajah: text('data_vektor_wajah'),
  kodeQr: text('kode_qr').unique(),
  statusSantri: text('status_santri').notNull().default('aktif'),
  idCabang: text('id_cabang'), // Fase 4: Referensi cabang

  
  // --- Extended fields from PSB ---
  tempatLahir: text('tempat_lahir'),
  tanggalLahir: text('tanggal_lahir'),
  tanggalAktif: text('tanggal_aktif'), // ISO Date String format YYYY-MM-DD
  jenisKelamin: text('jenis_kelamin'), // Laki-laki / Perempuan
  alamatLengkap: text('alamat_lengkap'),
  isAlamatDomisiliSama: integer('is_alamat_domisili_sama', { mode: 'boolean' }).default(true),
  alamatDomisili: text('alamat_domisili'),
  jenjangSekolah: text('jenjang_sekolah'),
  jenjangSekolahLainnya: text('jenjang_sekolah_lainnya'),
  namaSekolah: text('nama_sekolah'),
  kelasSekolah: text('kelas_sekolah'),
  ikutLes: integer('ikut_les', { mode: 'boolean' }).default(false),
  hariLes: text('hari_les'),
  jamLesMulai: text('jam_les_mulai'),
  jamLesSelesai: text('jam_les_selesai'),
  namaAyah: text('nama_ayah'),
  pekerjaanAyah: text('pekerjaan_ayah'),
  pekerjaanAyahLainnya: text('pekerjaan_ayah_lainnya'),
  instansiAyah: text('instansi_ayah'),
  namaIbu: text('nama_ibu'),
  pekerjaanIbu: text('pekerjaan_ibu'),
  pekerjaanIbuLainnya: text('pekerjaan_ibu_lainnya'),
  instansiIbu: text('instansi_ibu'),
  idKeluarga: text('id_keluarga').references(() => keluarga.id),
  adaSaudara: integer('ada_saudara', { mode: 'boolean' }).default(false),
  saldoTabungan: integer('saldo_tabungan').default(0),
}, (t) => [
  index('idx_santri_status').on(t.statusSantri),
  index('idx_santri_halaqoh').on(t.idHalaqoh),
  index('idx_santri_sesi').on(t.idSesiAbsensi),
  index('idx_santri_keluarga').on(t.idKeluarga),
  index('idx_santri_cabang').on(t.idCabang),
]);

export const fonnteTokens = sqliteTable('fonnte_tokens', {
  id: text('id').primaryKey(),
  idCabang: text('id_cabang'),
  name: text('name').notNull(),
  token: text('token').notNull(),
  isActive: integer('is_active', { mode: 'boolean' }).default(false).notNull(),
  isExhausted: integer('is_exhausted', { mode: 'boolean' }).default(false).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp' })
}, (t) => [
  index('idx_fonnte_tokens_cabang').on(t.idCabang),
]);

export const absensi = sqliteTable('absensi', {
  id: text('id').primaryKey(),
  idSantri: text('id_santri').references(() => santri.id).notNull(),
  waktuScan: integer('waktu_scan', { mode: 'timestamp' }).notNull(),
  metodeScan: text('metode_scan').notNull(),
  statusKehadiran: text('status_kehadiran').notNull(),
  jenisAbsen: text('jenis_absen').notNull(), // 'masuk' or 'pulang'
  isArchived: integer('is_archived').notNull().default(0), // 0: active, 1: archived (soft deleted)
}, (t) => [
  index('idx_absensi_santri_lookup').on(t.idSantri, t.isArchived, t.jenisAbsen, t.waktuScan),
  index('idx_absensi_waktu_archived').on(t.isArchived, t.jenisAbsen, t.waktuScan),
  index('idx_absensi_status_waktu').on(t.statusKehadiran, t.isArchived, t.waktuScan),
]);

export const poinSantri = sqliteTable('poin_santri', {
  id: text('id').primaryKey(),
  idSantri: text('id_santri').references(() => santri.id).notNull(),
  jenisCatatan: text('jenis_catatan').notNull(), // 'reward' or 'punishment'
  deskripsi: text('deskripsi').notNull(),
  poinDiberikan: integer('poin_diberikan').notNull(),
  tanggalKejadian: integer('tanggal_kejadian', { mode: 'timestamp' }).notNull()
}, (t) => [
  index('idx_poin_santri_id').on(t.idSantri),
]);

export const pengaturanHumas = sqliteTable('pengaturan_humas', {
  id: text('id').primaryKey(),
  idCabang: text('id_cabang'),
  tokenFonnte: text('token_fonnte'),
  nomorAdmin: text('nomor_admin'), // WhatsApp Admin penerima notif
  isAktif: integer('is_aktif', { mode: 'boolean' }).default(false),
  nomorReminder: text('nomor_reminder'),
  isReminderAktif: integer('is_reminder_aktif', { mode: 'boolean' }).default(false),
  waktuKirimWaAlpa: text('waktu_kirim_wa_alpa').default('08:00') // Format HH:mm
}, (t) => [
  index('idx_pengaturan_humas_cabang').on(t.idCabang),
]);

export const logReminder = sqliteTable('log_reminder', {
  id: text('id').primaryKey(),
  idSantri: text('id_santri').references(() => santri.id).notNull(),
  tanggal: text('tanggal').notNull(), // Format YYYY-MM-DD
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull()
}, (t) => [
  index('idx_log_reminder_tgl_santri').on(t.tanggal, t.idSantri),
]);

export const logPesanOtomatis = sqliteTable('log_pesan_otomatis', {
  id: text('id').primaryKey(),
  idSantri: text('id_santri').references(() => santri.id).notNull(),
  jenisPesan: text('jenis_pesan').notNull(), // e.g. 'alpa_ortu'
  tanggal: text('tanggal').notNull(), // Format YYYY-MM-DD
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull()
}, (t) => [
  index('idx_log_pesan_otomatis_lookup').on(t.tanggal, t.jenisPesan, t.idSantri),
]);

export const logPesanManual = sqliteTable('log_pesan_manual', {
  id: text('id').primaryKey(),
  fonnteId: text('fonnte_id'),
  idSantri: text('id_santri').references(() => santri.id).notNull(),
  jenis: text('jenis').notNull().default('belum_hadir'),
  tanggal: text('tanggal').notNull(), // Format YYYY-MM-DD
  status: text('status').notNull().default('pending'), // 'pending', 'sent', 'read', 'failed'
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull()
}, (t) => [
  index('idx_log_pesan_manual_lookup').on(t.tanggal, t.jenis, t.idSantri),
  index('idx_log_pesan_manual_fonnte').on(t.fonnteId),
]);

export const templatePesan = sqliteTable('template_pesan', {
  id: text('id').primaryKey(),
  idCabang: text('id_cabang'),
  jenisPesan: text('jenis_pesan').notNull(), // e.g. 'absen_masuk', 'absen_pulang'
  isiPesan: text('isi_pesan').notNull(),
  isAktif: integer('is_aktif', { mode: 'boolean' }).default(true)
}, (t) => [
  index('idx_template_pesan_cabang').on(t.idCabang),
]);

export const pendaftar = sqliteTable('pendaftar', {
  id: text('id').primaryKey(),
  idCabang: text('id_cabang'),
  // A. Identitas Calon Santri
  namaLengkap: text('nama_lengkap').notNull(),
  tempatLahir: text('tempat_lahir').notNull().default('Garut'),
  tanggalLahir: text('tanggal_lahir').notNull(), // ISO Date String format YYYY-MM-DD
  jenisKelamin: text('jenis_kelamin').notNull(), // Laki-laki / Perempuan
  alamatLengkap: text('alamat_lengkap').notNull(),
  isAlamatDomisiliSama: integer('is_alamat_domisili_sama', { mode: 'boolean' }).default(true),
  alamatDomisili: text('alamat_domisili'),
  jenjangSekolah: text('jenjang_sekolah').notNull(), // TK, SD/MI, SMP/MTs, SMA/MA, Lainnya
  jenjangSekolahLainnya: text('jenjang_sekolah_lainnya'),
  namaSekolah: text('nama_sekolah'),
  kelasSekolah: text('kelas_sekolah'),
  ikutLes: integer('ikut_les', { mode: 'boolean' }).default(false),
  hariLes: text('hari_les'),
  jamLesMulai: text('jam_les_mulai'), // format HH:mm
  jamLesSelesai: text('jam_les_selesai'), // format HH:mm

  // B. Identitas Orang Tua/Wali
  namaAyah: text('nama_ayah').notNull(),
  pekerjaanAyah: text('pekerjaan_ayah').notNull(),
  pekerjaanAyahLainnya: text('pekerjaan_ayah_lainnya'),
  instansiAyah: text('instansi_ayah'),
  namaIbu: text('nama_ibu').notNull(),
  pekerjaanIbu: text('pekerjaan_ibu').notNull(),
  pekerjaanIbuLainnya: text('pekerjaan_ibu_lainnya'),
  instansiIbu: text('instansi_ibu'),
  kontakOrtu: text('kontak_ortu').notNull(),

  // C. Capaian Mengaji
  sudahMengaji: integer('sudah_mengaji', { mode: 'boolean' }).default(false),
  bukuMengaji: text('buku_mengaji'), // Iqro atau Qur'an
  capaianMengaji: text('capaian_mengaji'),

  // D. Capaian Hafalan
  sudahMenghafal: integer('sudah_menghafal', { mode: 'boolean' }).default(false),
  capaianHafalan: text('capaian_hafalan'),

  // E. Sumber Informasi
  sumberInfo: text('sumber_info'),

  // Status & Metadata
  status: text('status').notNull().default('menunggu'), // 'menunggu', 'diterima', 'ditolak'
  isRead: integer('is_read', { mode: 'boolean' }).default(false),
  tanggalDaftar: integer('tanggal_daftar', { mode: 'timestamp' }).notNull()
}, (t) => [
  index('idx_pendaftar_status').on(t.status, t.isRead),
  index('idx_pendaftar_cabang').on(t.idCabang),
]);

// Fase 4: Autentikasi (Better Auth)
export const user = sqliteTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: integer("emailVerified", { mode: "boolean" }).notNull(),
  image: text("image"),
  role: text("role").default("admin_cabang"),
  idCabang: text("idCabang"),
  createdAt: integer("createdAt", { mode: "timestamp" }).notNull(),
  updatedAt: integer("updatedAt", { mode: "timestamp" }).notNull()
});

export const session = sqliteTable("session", {
  id: text("id").primaryKey(),
  expiresAt: integer("expiresAt", { mode: "timestamp" }).notNull(),
  token: text("token").notNull().unique(),
  createdAt: integer("createdAt", { mode: "timestamp" }).notNull(),
  updatedAt: integer("updatedAt", { mode: "timestamp" }).notNull(),
  ipAddress: text("ipAddress"),
  userAgent: text("userAgent"),
  userId: text("userId").notNull().references(() => user.id)
}, (t) => [
  index('idx_session_user_id').on(t.userId),
]);

export const account = sqliteTable("account", {
  id: text("id").primaryKey(),
  accountId: text("accountId").notNull(),
  providerId: text("providerId").notNull(),
  userId: text("userId").notNull().references(() => user.id),
  accessToken: text("accessToken"),
  refreshToken: text("refreshToken"),
  idToken: text("idToken"),
  accessTokenExpiresAt: integer("accessTokenExpiresAt", { mode: "timestamp" }),
  refreshTokenExpiresAt: integer("refreshTokenExpiresAt", { mode: "timestamp" }),
  scope: text("scope"),
  password: text("password"),
  createdAt: integer("createdAt", { mode: "timestamp" }).notNull(),
  updatedAt: integer("updatedAt", { mode: "timestamp" }).notNull()
}, (t) => [
  index('idx_account_user_id').on(t.userId),
]);

export const verification = sqliteTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: integer("expiresAt", { mode: "timestamp" }).notNull(),
  createdAt: integer("createdAt", { mode: "timestamp" }),
  updatedAt: integer("updatedAt", { mode: "timestamp" })
});


// Fase 4 -> Multi-Tenant Lembaga (RQ / MDT)
export const cabang = sqliteTable('cabang', {
  id: text('id').primaryKey(),
  namaCabang: text('nama_cabang').notNull(),
  slug: text('slug'),
  jenisLembaga: text('jenis_lembaga').notNull().default('RQ'), // 'RQ' | 'MDT'
  alamat: text('alamat'),
  isAktif: integer('is_aktif', { mode: 'boolean' }).notNull().default(true),
  fiturTerkunci: text('fitur_terkunci').notNull().default('[]'), // JSON array of FeatureKey
  tipeLisensi: text('tipe_lisensi').notNull().default('lifetime'), // 'lifetime' | 'subscription'
  paketNama: text('paket_nama'),
  hargaLisensi: integer('harga_lisensi').notNull().default(0),
  tanggalMulaiLangganan: integer('tanggal_mulai_langganan', { mode: 'timestamp' }),
  tanggalBerakhirLangganan: integer('tanggal_berakhir_langganan', { mode: 'timestamp' }),
  qrisStaticPayload: text('qris_static_payload'),
  namaBank: text('nama_bank'),
  nomorRekening: text('nomor_rekening'),
  atasNamaRekening: text('atas_nama_rekening'),
  dbUrl: text('db_url'),
  dbTokenEncrypted: text('db_token_encrypted'),
  githubUrl: text('github_url'),
  deploymentUrl: text('deployment_url'),
  deployHookEncrypted: text('deploy_hook_encrypted'),
  catatanInfra: text('catatan_infra'),
  createdAt: integer('created_at', { mode: 'timestamp' }),
}, (t) => [
  uniqueIndex('idx_cabang_slug').on(t.slug),
  index('idx_cabang_aktif_lisensi').on(t.isAktif, t.tipeLisensi),
]);

export const riwayatLangganan = sqliteTable('riwayat_langganan', {
  id: text('id').primaryKey(),
  idCabang: text('id_cabang').references(() => cabang.id).notNull(),
  tipeLisensi: text('tipe_lisensi').notNull(), // 'lifetime' | 'subscription'
  paketNama: text('paket_nama'),
  nominal: integer('nominal').notNull().default(0),
  periodeMulai: integer('periode_mulai', { mode: 'timestamp' }),
  periodeSelesai: integer('periode_selesai', { mode: 'timestamp' }),
  catatan: text('catatan'),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
}, (t) => [
  index('idx_riwayat_langganan_cabang').on(t.idCabang, t.createdAt),
]);

export const sesi = sqliteTable('sesi', {
  id: text('id').primaryKey(),
  idCabang: text('id_cabang'),
  namaSesi: text('nama_sesi').notNull(), // Siang, Sore
  jamMulai: text('jam_mulai'),
  jamSelesai: text('jam_selesai')
}, (t) => [
  index('idx_sesi_cabang').on(t.idCabang),
]);

// Fase 2: Pengaturan Hari Aktif & Auto-Alpa
export const pengaturanHariAktif = sqliteTable('pengaturan_hari_aktif', {
  id: text('id').primaryKey(), // akan menggunakan id 'senin' atau '<idCabang>_senin'
  idCabang: text('id_cabang'),
  hari: text('hari').notNull(), // Senin, Selasa, Rabu, Kamis, Jumat, Sabtu, Minggu
  isAktif: integer('is_aktif', { mode: 'boolean' }).default(true)
}, (t) => [
  index('idx_hari_aktif_cabang').on(t.idCabang),
]);

export const hariLibur = sqliteTable('hari_libur', {
  id: text('id').primaryKey(),
  idCabang: text('id_cabang'),
  tanggal: text('tanggal').notNull(), // Format YYYY-MM-DD (tanggal mulai)
  tanggalSelesai: text('tanggal_selesai'), // Format YYYY-MM-DD (opsional, null = 1 hari)
  idHalaqoh: text('id_halaqoh').references(() => halaqoh.id), // null = semua halaqah (global), terisi = libur parsial khusus halaqah
  keterangan: text('keterangan').notNull(),
  isAktif: integer('is_aktif', { mode: 'boolean' }).default(true)
}, (t) => [
  index('idx_hari_libur_tanggal').on(t.tanggal, t.isAktif),
  index('idx_hari_libur_halaqoh').on(t.idHalaqoh, t.isAktif),
  index('idx_hari_libur_cabang').on(t.idCabang, t.isAktif),
]);

export const pengaturanAbsensiGlobal = sqliteTable('pengaturan_absensi_global', {
  id: text('id').primaryKey(),
  idCabang: text('id_cabang'),
  isAutoAlpaAktif: integer('is_auto_alpa_aktif', { mode: 'boolean' }).default(false),
  urlAudioMasuk: text('url_audio_masuk'),
  isAudioMasukAktif: integer('is_audio_masuk_aktif', { mode: 'boolean' }).default(true),
  urlAudioPulang: text('url_audio_pulang'),
  isAudioPulangAktif: integer('is_audio_pulang_aktif', { mode: 'boolean' }).default(true),
  urlAudioGagal: text('url_audio_gagal'),
  isAudioGagalAktif: integer('is_audio_gagal_aktif', { mode: 'boolean' }).default(true),
  isSleepAktif: integer('is_sleep_aktif', { mode: 'boolean' }).notNull().default(false),
  sleepMulai: integer('sleep_mulai', { mode: 'timestamp' }),
  sleepSelesai: integer('sleep_selesai', { mode: 'timestamp' }),
  sleepKeterangan: text('sleep_keterangan'),
  sleepTermasukGuru: integer('sleep_termasuk_guru', { mode: 'boolean' }).notNull().default(true),
}, (t) => [
  index('idx_absensi_global_cabang').on(t.idCabang),
]);

// Fitur Izin/Sakit Orang Tua
export const perizinanSantri = sqliteTable('perizinan_santri', {
  id: text('id').primaryKey(),
  idSantri: text('id_santri').references(() => santri.id).notNull(),
  kategori: text('kategori').notNull(), // 'Sakit', 'Izin'
  tanggalMulai: integer('tanggal_mulai', { mode: 'timestamp' }).notNull(),
  tanggalSelesai: integer('tanggal_selesai', { mode: 'timestamp' }).notNull(),
  keterangan: text('keterangan').notNull(),
  buktiUrl: text('bukti_url'), // Opsional
  waktuPengajuan: integer('waktu_pengajuan', { mode: 'timestamp' }).notNull()
}, (t) => [
  index('idx_perizinan_santri_range').on(t.idSantri, t.tanggalMulai, t.tanggalSelesai),
  index('idx_perizinan_range').on(t.tanggalMulai, t.tanggalSelesai),
]);

export const pengaturanHalamanSukses = sqliteTable('pengaturan_halaman_sukses', {
  id: text('id').primaryKey(),
  idCabang: text('id_cabang'),
  urlLogo: text('url_logo'),
  pesanHtml: text('pesan_html').notNull().default('<h2 style="text-align:center;">Terima Kasih!</h2><p style="text-align:center;">Pengajuan izin/sakit santri telah berhasil dikirimkan dan tercatat di sistem kami.</p>'),
  diperbaruiPada: integer('diperbarui_pada', { mode: 'timestamp' }).notNull()
}, (t) => [
  index('idx_halaman_sukses_cabang').on(t.idCabang),
]);

// Fitur Poin Santri (Reward & Punishment)
export const kategoriPoin = sqliteTable('kategori_poin', {
  id: text('id').primaryKey(),
  idCabang: text('id_cabang'),
  nama: text('nama').notNull(),
  jenis: text('jenis').notNull(), // 'reward' atau 'punishment'
  nilaiPoin: integer('nilai_poin').notNull(), // absolut positif
}, (t) => [
  index('idx_kategori_poin_cabang').on(t.idCabang),
]);

export const riwayatPoinSantri = sqliteTable('riwayat_poin_santri', {
  id: text('id').primaryKey(),
  idSantri: text('id_santri').references(() => santri.id).notNull(),
  idKategoriPoin: text('id_kategori_poin').references(() => kategoriPoin.id), // bisa null jika input kustom tanpa master
  jenis: text('jenis').notNull(), // 'reward' atau 'punishment'
  nilaiPoin: integer('nilai_poin').notNull(),
  keterangan: text('keterangan').notNull(),
  waktuDitambahkan: integer('waktu_ditambahkan', { mode: 'timestamp' }).notNull()
}, (t) => [
  index('idx_riwayat_poin_santri_waktu').on(t.idSantri, t.waktuDitambahkan),
]);

// ==========================================
// MODUL MUTABAAH (CAPAIAN MENGAJI & HAFALAN)
// ==========================================
export const mutabaahSetoran = sqliteTable('mutabaah_setoran', {
  id: text('id').primaryKey(),
  idSantri: text('id_santri').references(() => santri.id).notNull(),
  inputOleh: text('input_oleh').notNull().default('guru'), // 'guru' atau 'ortu'
  idGuru: text('id_guru').references(() => guru.id), // Opsional, hanya jika diinput guru
  jenis: text('jenis').notNull(), // 'mengaji' atau 'hafalan'
  capaian: text('capaian').notNull(), // Keterangan capaian, misal "Surah Al-Baqarah 1-5" atau "Iqro 3 Hal 14"
  tanggal: text('tanggal').notNull(), // Format YYYY-MM-DD
  isSeenByOrtu: integer('is_seen_by_ortu', { mode: 'boolean' }).default(false), // true jika ortu sudah mengecek
  catatanOrtu: text('catatan_ortu'), // Komentar dari orang tua saat mengecek
  catatanGuru: text('catatan_guru'), // Komentar/pesan dari guru
  waktuDibuat: integer('waktu_dibuat', { mode: 'timestamp' }).notNull()
}, (t) => [
  index('idx_mutabaah_santri_tgl').on(t.idSantri, t.tanggal),
  index('idx_mutabaah_guru_tgl').on(t.idGuru, t.tanggal),
]);

// ==========================================
// MODUL KEUANGAN
// ==========================================

export const keluarga = sqliteTable('keluarga', {
  id: text('id').primaryKey(),
  idCabang: text('id_cabang'),
  namaWali: text('nama_wali').notNull(),
  nomorWhatsapp: text('nomor_whatsapp'),
  alamat: text('alamat')
}, (t) => [
  index('idx_keluarga_cabang').on(t.idCabang),
]);

export const pengaturanKeuangan = sqliteTable('pengaturan_keuangan', {
  id: text('id').primaryKey(),
  idCabang: text('id_cabang'),
  kode: text('kode').unique(), 
  namaPembayaran: text('nama_pembayaran').notNull(),
  nominalDefault: integer('nominal_default').notNull(),
  nominalSaudara: integer('nominal_saudara').notNull().default(0),
  mulaiBulan: integer('mulai_bulan'), // 1-12, mulai tagihan di Portal Ortu
  mulaiTahun: integer('mulai_tahun'), // YYYY, mulai tagihan di Portal Ortu
  diperbaruiPada: integer('diperbarui_pada', { mode: 'timestamp' }).notNull()
}, (t) => [
  index('idx_pengaturan_keuangan_cabang').on(t.idCabang),
]);

export const keuanganKas = sqliteTable('keuangan_kas', {
  id: text('id').primaryKey(),
  idSantri: text('id_santri').notNull().references(() => santri.id),
  jenis: text('jenis').notNull().default('kas'),
  bulan: integer('bulan').notNull(), // 1-12
  tahun: integer('tahun').notNull(),
  nominal: integer('nominal').notNull(),
  tanggalBayar: integer('tanggal_bayar', { mode: 'timestamp' }),
  status: text('status').notNull().default('belum_lunas'), // belum_lunas, lunas
  idPenerima: text('id_penerima').references(() => user.id), // Admin yang menerima pembayaran
  idTagihan: text('id_tagihan').references(() => pengaturanKeuangan.id),
  metodeBayar: text('metode_bayar'), // tunai, potong_saldo, transfer, qris
  idTopup: text('id_topup') // referensi history topup jika bayar via topup
}, (t) => [
  index('idx_keuangan_kas_santri_periode').on(t.idSantri, t.tahun, t.bulan),
  index('idx_keuangan_kas_periode_status').on(t.tahun, t.bulan, t.status),
]);

export const keuanganInfaq = sqliteTable('keuangan_infaq', {
  id: text('id').primaryKey(),
  idSantri: text('id_santri').notNull().references(() => santri.id),
  jenis: text('jenis').notNull().default('infaq'),
  bulan: integer('bulan').notNull(), // 1-12
  tahun: integer('tahun').notNull(),
  nominal: integer('nominal').notNull(),
  tanggalBayar: integer('tanggal_bayar', { mode: 'timestamp' }),
  status: text('status').notNull().default('belum_lunas'),
  idPenerima: text('id_penerima').references(() => user.id),
  idTagihan: text('id_tagihan').references(() => pengaturanKeuangan.id),
  metodeBayar: text('metode_bayar'),
  idTopup: text('id_topup')
}, (t) => [
  index('idx_keuangan_infaq_santri_periode').on(t.idSantri, t.tahun, t.bulan),
  index('idx_keuangan_infaq_periode_status').on(t.tahun, t.bulan, t.status),
]);

export const keuanganTabungan = sqliteTable('keuangan_tabungan', {
  id: text('id').primaryKey(),
  idSantri: text('id_santri').references(() => santri.id).notNull(),
  jenis: text('jenis').notNull(), // setor, tarik, topup, belanja
  nominal: integer('nominal').notNull(),
  keterangan: text('keterangan').notNull(),
  tanggal: integer('tanggal', { mode: 'timestamp' }).notNull(),
  idAdmin: text('id_admin').references(() => user.id), // Null jika topup/belanja via portal
  idTopup: text('id_topup') // referensi history topup jika bayar via topup
}, (t) => [
  index('idx_keuangan_tabungan_santri_tgl').on(t.idSantri, t.tanggal),
]);

export const keuanganBukuKas = sqliteTable('keuangan_buku_kas', {
  id: text('id').primaryKey(),
  idCabang: text('id_cabang'),
  jenis: text('jenis').notNull(), // pemasukan, pengeluaran
  kategori: text('kategori').notNull(),
  nominal: integer('nominal').notNull(),
  keterangan: text('keterangan'),
  tanggal: integer('tanggal', { mode: 'timestamp' }).notNull(),
  idAdmin: text('id_admin').references(() => user.id)
}, (t) => [
  index('idx_keuangan_buku_kas_tgl').on(t.tanggal),
  index('idx_keuangan_buku_kas_cabang').on(t.idCabang, t.tanggal),
]);

export const keuanganTopup = sqliteTable('keuangan_topup', {
  id: text('id').primaryKey(),
  idSantri: text('id_santri').references(() => santri.id).notNull(),
  nominal: integer('nominal').notNull(),
  metode: text('metode').notNull(), // transfer, qris, tunai
  status: text('status').notNull().default('pending'), // pending, success, failed
  buktiUrl: text('bukti_url'),
  tanggalAjuan: integer('tanggal_ajuan', { mode: 'timestamp' }).notNull(),
  idAdmin: text('id_admin').references(() => user.id),
  jenisPembayaran: text('jenis_pembayaran'), // topup_tabungan, kas, infaq, kas_infaq
  bulanTarget: integer('bulan_target'),
  tahunTarget: integer('tahun_target'),
  angkaUnik: integer('angka_unik'),
  atasNamaPengirim: text('atas_nama_pengirim'),
  jamTransfer: text('jam_transfer'), // Format HH:mm:ss WIB
  batasWaktu: integer('batas_waktu', { mode: 'timestamp' })
}, (t) => [
  index('idx_keuangan_topup_santri_status').on(t.idSantri, t.status),
  index('idx_keuangan_topup_status_tgl').on(t.status, t.tanggalAjuan),
]);

export const pengumumanPortal = sqliteTable('pengumuman_portal', {
  id: text('id').primaryKey(),
  idCabang: text('id_cabang'),
  judul: text('judul').notNull(),
  isi: text('isi').notNull(),
  isAktif: integer('is_aktif', { mode: 'boolean' }).notNull().default(true),
  tanggal: integer('tanggal', { mode: 'timestamp' }).notNull(),
  idAdmin: text('id_admin').references(() => user.id)
}, (t) => [
  index('idx_pengumuman_portal_cabang').on(t.idCabang),
]);

export const notifikasiPortal = sqliteTable('notifikasi_portal', {
  id: text('id').primaryKey(),
  idSantri: text('id_santri').references(() => santri.id).notNull(),
  judul: text('judul').notNull(),
  isi: text('isi').notNull(),
  jenis: text('jenis').notNull(), // 'pengumuman', 'pembayaran'
  isRead: integer('is_read', { mode: 'boolean' }).default(false),
  tanggal: integer('tanggal', { mode: 'timestamp' }).notNull()
}, (t) => [
  index('idx_notifikasi_portal_santri_tgl').on(t.idSantri, t.tanggal),
]);


// ==========================================
// MODUL KEBUTUHAN SANTRI
// ==========================================

export const katalogKebutuhan = sqliteTable('katalog_kebutuhan', {
  id: text('id').primaryKey(),
  idCabang: text('id_cabang'),
  nama: text('nama').notNull(),
  deskripsi: text('deskripsi').notNull().default(''),
  kategori: text('kategori').notNull(), // 'gratis', 'berbayar'
  harga: integer('harga').notNull().default(0),
  stok: integer('stok').notNull().default(0),
  urlGambar: text('url_gambar'),
  isAktif: integer('is_aktif', { mode: 'boolean' }).notNull().default(true),
  waktuDibuat: integer('waktu_dibuat', { mode: 'timestamp' }).notNull()
}, (t) => [
  index('idx_katalog_kebutuhan_cabang').on(t.idCabang),
]);

export const pesananKebutuhan = sqliteTable('pesanan_kebutuhan', {
  id: text('id').primaryKey(),
  idSantri: text('id_santri').references(() => santri.id).notNull(),
  idKatalog: text('id_katalog').references(() => katalogKebutuhan.id).notNull(),
  status: text('status').notNull().default('menunggu'), // 'menunggu', 'selesai', 'dibatalkan'
  hargaSaatPesan: integer('harga_saat_pesan').notNull().default(0),
  waktuPesan: integer('waktu_pesan', { mode: 'timestamp' }).notNull(),
  waktuSelesai: integer('waktu_selesai', { mode: 'timestamp' }),
  keterangan: text('keterangan'),
  idTransaksiTabungan: text('id_transaksi_tabungan') // untuk refund jika batal
}, (t) => [
  index('idx_pesanan_kebutuhan_santri_status').on(t.idSantri, t.status),
]);


export const programDonasi = sqliteTable('program_donasi', {
  id: text('id').primaryKey(),
  idCabang: text('id_cabang'),
  judul: text('judul').notNull(),
  deskripsi: text('deskripsi'),
  targetNominal: integer('target_nominal').notNull().default(0),
  terkumpul: integer('terkumpul').notNull().default(0),
  urlGambar: text('url_gambar'),
  isAktif: integer('is_aktif', { mode: 'boolean' }).notNull().default(true),
  waktuDibuat: integer('waktu_dibuat', { mode: 'timestamp' }).notNull()
}, (t) => [
  index('idx_program_donasi_cabang').on(t.idCabang),
]);

export const transaksiDonasi = sqliteTable('transaksi_donasi', {
  id: text('id').primaryKey(),
  idProgram: text('id_program').references(() => programDonasi.id).notNull(),
  idSantri: text('id_santri').references(() => santri.id).notNull(),
  nominal: integer('nominal').notNull(),
  metode: text('metode').notNull().default('QRIS'),
  status: text('status').notNull().default('menunggu'), // menunggu, terverifikasi, dibatalkan
  isAnonim: integer('is_anonim', { mode: 'boolean' }).notNull().default(false),
  doa: text('doa'),
  atasNamaPengirim: text('atas_nama_pengirim'),
  jamTransfer: text('jam_transfer'), // Format HH:mm:ss WIB
  buktiUrl: text('bukti_url'),
  waktuDibuat: integer('waktu_dibuat', { mode: 'timestamp' }).notNull(),
  waktuVerifikasi: integer('waktu_verifikasi', { mode: 'timestamp' })
}, (t) => [
  index('idx_transaksi_donasi_program_status').on(t.idProgram, t.status, t.waktuVerifikasi),
]);

export const pengumumanGuru = sqliteTable('pengumuman_guru', {
  id: text('id').primaryKey(),
  idCabang: text('id_cabang'),
  judul: text('judul').notNull(),
  isi: text('isi').notNull(),
  isAktif: integer('is_aktif', { mode: 'boolean' }).notNull().default(true),
  tanggal: integer('tanggal', { mode: 'timestamp' }).notNull(),
  idAdmin: text('id_admin').references(() => user.id)
}, (t) => [
  index('idx_pengumuman_guru_cabang').on(t.idCabang),
]);

export const notifikasiGuru = sqliteTable('notifikasi_guru', {
  id: text('id').primaryKey(),
  idGuru: text('id_guru').references(() => guru.id).notNull(),
  judul: text('judul').notNull(),
  isi: text('isi').notNull(),
  jenis: text('jenis').notNull(), // 'pengumuman'
  isRead: integer('is_read', { mode: 'boolean' }).default(false),
  tanggal: integer('tanggal', { mode: 'timestamp' }).notNull()
}, (t) => [
  index('idx_notifikasi_guru_id').on(t.idGuru, t.tanggal),
]);

export const idCardTemplates = sqliteTable('id_card_templates', {
  id: text('id').primaryKey(),
  idCabang: text('id_cabang'),
  tipe: text('tipe').notNull(), // 'santri' | 'guru'
  nama: text('nama').notNull(),
  backgroundUrl: text('background_url').notNull(),
  isActive: integer('is_active', { mode: 'boolean' }).default(false),
  layout: text('layout'),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull()
}, (t) => [
  index('idx_id_card_templates_cabang').on(t.idCabang),
]);

// ==========================================
// FITUR SANTRI PRIVAT
// ==========================================

export const santriPrivat = sqliteTable('santri_privat', {
  id: text('id').primaryKey(),
  idCabang: text('id_cabang'),
  namaLengkap: text('nama_lengkap').notNull(),
  nomorInduk: text('nomor_induk'),
  tanggalAktif: text('tanggal_aktif'),
  kontakOrtu: text('kontak_ortu').notNull(),
  password: text('password'), // Untuk login portal client
  statusSantri: text('status_santri').notNull().default('aktif'), // aktif, nonaktif
  jenisTagihan: text('jenis_tagihan').notNull().default('bulanan'), // bulanan, per_pertemuan
  nominalTagihanBulanan: integer('nominal_tagihan_bulanan').notNull().default(0),
  tarifPerPertemuan: integer('tarif_per_pertemuan').notNull().default(0),
  createdAt: integer('created_at', { mode: 'timestamp' })
}, (t) => [
  index('idx_santri_privat_cabang').on(t.idCabang),
]);

export const jadwalPrivat = sqliteTable('jadwal_privat', {
  id: text('id').primaryKey(),
  idSantriPrivat: text('id_santri_privat').references(() => santriPrivat.id),
  idGuru: text('id_guru').references(() => guru.id),
  hari: text('hari').notNull(), // Senin, Selasa, dll
  jamMulai: text('jam_mulai').notNull(), // format HH:mm
  jamSelesai: text('jam_selesai').notNull(), // format HH:mm
}, (t) => [
  index('idx_jadwal_privat_guru_santri').on(t.idGuru, t.idSantriPrivat),
]);

export const absensiPrivat = sqliteTable('absensi_privat', {
  id: text('id').primaryKey(),
  idSantriPrivat: text('id_santri_privat').references(() => santriPrivat.id),
  idGuru: text('id_guru').references(() => guru.id),
  waktuSesi: integer('waktu_sesi', { mode: 'timestamp' }).notNull(),
  statusKehadiran: text('status_kehadiran').notNull(), // hadir, izin, alpa
  capaianHafalan: text('capaian_hafalan'),
  createdAt: integer('created_at', { mode: 'timestamp' })
}, (t) => [
  index('idx_absensi_privat_santri_waktu').on(t.idSantriPrivat, t.waktuSesi),
  index('idx_absensi_privat_guru_waktu').on(t.idGuru, t.waktuSesi),
]);

export const keuanganPrivat = sqliteTable('keuangan_privat', {
  id: text('id').primaryKey(),
  idSantriPrivat: text('id_santri_privat').references(() => santriPrivat.id),
  bulan: integer('bulan').notNull(),
  tahun: integer('tahun').notNull(),
  nominalTagihan: integer('nominal_tagihan').notNull(),
  status: text('status').notNull().default('belum_lunas'), // belum_lunas, lunas
  tanggalLunas: integer('tanggal_lunas', { mode: 'timestamp' })
}, (t) => [
  index('idx_keuangan_privat_periode').on(t.tahun, t.bulan, t.idSantriPrivat),
]);

// ==========================================
// KONFIGURASI HALAMAN DEPAN (LANDING CMS)
// ==========================================

export const pengaturanHalamanDepan = sqliteTable('pengaturan_halaman_depan', {
  id: text('id').primaryKey(),
  idCabang: text('id_cabang'),
  templateId: text('template_id').notNull().default('klasik'),
  configJson: text('config_json').notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull(),
}, (t) => [
  index('idx_halaman_depan_cabang').on(t.idCabang),
]);

// ==========================================
// NOTIFIKASI BERANDA ADMIN
// ==========================================

export const notifikasiAdmin = sqliteTable('notifikasi_admin', {
  id: text('id').primaryKey(),
  kategori: text('kategori').notNull(), // 'keuangan' | 'santri_psb' | 'perizinan' | 'guru' | 'sistem'
  judul: text('judul').notNull(),
  pesan: text('pesan').notNull(),
  tautan: text('tautan'),
  isRead: integer('is_read', { mode: 'boolean' }).notNull().default(false),
  idCabang: text('id_cabang'),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
}, (t) => [
  index('idx_notifikasi_admin_created').on(t.createdAt),
  index('idx_notifikasi_admin_read_created').on(t.isRead, t.createdAt),
]);



