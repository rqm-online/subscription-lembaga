export interface PendaftarPrintData {
  id: string;
  namaLengkap: string;
  tempatLahir: string;
  tanggalLahir: string;
  jenisKelamin: string;
  alamatLengkap: string;
  isAlamatDomisiliSama: boolean | null;
  alamatDomisili: string | null;
  jenjangSekolah: string;
  jenjangSekolahLainnya: string | null;
  namaSekolah: string | null;
  kelasSekolah: string | null;
  ikutLes: boolean | null;
  hariLes: string | null;
  jamLesMulai: string | null;
  jamLesSelesai: string | null;
  namaAyah: string;
  pekerjaanAyah: string;
  pekerjaanAyahLainnya: string | null;
  instansiAyah: string | null;
  namaIbu: string;
  pekerjaanIbu: string;
  pekerjaanIbuLainnya: string | null;
  instansiIbu: string | null;
  kontakOrtu: string;
  sudahMengaji: boolean | null;
  bukuMengaji: string | null;
  capaianMengaji: string | null;
  sudahMenghafal: boolean | null;
  capaianHafalan: string | null;
  sumberInfo: string | null;
}

export interface ProfilPrintData {
  namaRumahQuran: string;
  urlLogo: string | null;
}

export function getDisplayBrandName(profil?: ProfilPrintData | null): string {
  const raw = profil?.namaRumahQuran?.trim();
  if (!raw) return "Rumah Qur'an Mujaddid";
  if (/rumah\s*qur'?an/i.test(raw)) return raw;
  return `Rumah Qur'an ${raw}`;
}

export function getFormattedLongDateWib(): string {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date());
}

export function getShortInvoiceNo(id: string): string {
  return id.split("-")[0].toUpperCase();
}

export function calculateAgeYears(tanggalLahir: string): string {
  if (!tanggalLahir) return "-";
  const birth = new Date(tanggalLahir);
  if (Number.isNaN(birth.getTime())) return "-";
  const nowYear = Number(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Jakarta",
      year: "numeric",
    }).format(new Date())
  );
  return String(Math.max(0, nowYear - birth.getFullYear()));
}
