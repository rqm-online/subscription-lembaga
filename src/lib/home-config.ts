export type HomeTemplateId =
  | "labschool"
  | "pradita"
  | "teladan"
  | "silaturahim"
  | "klasik";

export type HomeSectionKey =
  | "hero"
  | "aksesCepat"
  | "sambutan"
  | "visiPilar"
  | "jadwalKbm"
  | "materi"
  | "alurKbm"
  | "footer";

export interface HeroStatItem {
  angka: string;
  label: string;
}

export interface PilarItem {
  judul: string;
  deskripsi: string;
  kutipan: string;
  warna: "blue" | "amber" | "emerald" | "purple";
}

export interface KelasScheduleItem {
  nama: string;
  jam: string;
  tema: "amber" | "teal" | "indigo" | "emerald";
  perlengkapan: string;
  seragamSeninRabuPutra: string;
  seragamSeninRabuPutri: string;
  seragamKamisJumatPutra: string;
  seragamKamisJumatPutri: string;
}

export interface MateriClassItem {
  namaKelas: string;
  aksenWarna: "amber" | "teal" | "indigo" | "emerald";
  poin: string[];
}

export interface AlurStepItem {
  judul: string;
  deskripsi: string;
}

export interface VisiGridItem {
  judul: string;
  deskripsi: string;
}

export interface HomePageConfig {
  templateId: HomeTemplateId;
  sectionsVisible: Record<HomeSectionKey, boolean>;
  sectionOrder: HomeSectionKey[];
  hero: {
    lokasiBadge: string;
    judulUtama: string;
    judulAksen: string;
    tagline: string;
    deskripsi: string;
    bannerImageUrl: string;
    ctaUtamaLabel: string;
    ctaSekunderLabel: string;
    ctaSekunderHref: string;
    tampilkanStatistik: boolean;
    statistik: HeroStatItem[];
    highlights: string[];
    tickerItems: string[];
  };
  sambutan: {
    eyebrow: string;
    judul: string;
    deskripsi: string;
    namaPimpinan: string;
    jabatanPimpinan: string;
    fotoUrl: string;
    poinVisi: VisiGridItem[];
  };
  visiPilar: {
    judul: string;
    subjudul: string;
    items: PilarItem[];
  };
  jadwalKbm: {
    judul: string;
    subjudul: string;
    kelas: KelasScheduleItem[];
  };
  materi: {
    judul: string;
    subjudul: string;
    items: MateriClassItem[];
  };
  alurKbm: {
    judul: string;
    subjudul: string;
    steps: AlurStepItem[];
  };
  kontakFooter: {
    deskripsiLembaga: string;
    kotaLokasi: string;
    nomorWhatsapp: string;
    email: string;
    instagramUrl: string;
    tiktokUrl: string;
    catatanTutupPsb: string;
  };
}

export interface HomeTemplateMeta {
  id: HomeTemplateId;
  name: string;
  reference: string;
  description: string;
}

export const HOME_TEMPLATES: HomeTemplateMeta[] = [
  {
    id: "labschool",
    name: "Labschool Modern",
    reference: "Inspirasi SMP Labschool Jakarta",
    description:
      "Hero split modern dengan foto memudar di kanan, statistik angka lembaga, marquee berjalan, & sambutan pimpinan.",
  },
  {
    id: "pradita",
    name: "Pradita Banner",
    reference: "Inspirasi SMA Pradita Dirgantara",
    description:
      "Top-bar kontak WA/email, navbar tegas, hero banner penuh berfokus CTA PSB & kartu akses unggulan.",
  },
  {
    id: "teladan",
    name: "Teladan Full-Hero",
    reference: "Inspirasi SMAN 1 Yogyakarta",
    description:
      "Navbar transparan di atas foto full-screen dengan bar pencarian & akses layanan cepat di tengah hero.",
  },
  {
    id: "silaturahim",
    name: "Silaturahim Editorial",
    reference: "Inspirasi Silaturahim Islamic School",
    description:
      "Navbar overlay dengan panel judul, narasi singkat, & tombol selengkapnya di bagian bawah foto banner.",
  },
  {
    id: "klasik",
    name: "Klasik Rumah Qur'an",
    reference: "Tata Letak Bawaan Sistem",
    description:
      "Tata letak asli Rumah Qur'an yang bersih dengan hero radial, tiga pilar, jadwal, materi, dan timeline KBM.",
  },
];

export const HOME_SECTION_LABELS: Record<HomeSectionKey, { label: string; desc: string }> = {
  hero: {
    label: "Hero Banner Utama",
    desc: "Bagian pembuka teratas berisi judul besar, foto banner, status PSB, & tombol aksi.",
  },
  aksesCepat: {
    label: "Portal Akses Cepat",
    desc: "Kartu jalan pintas ke Daftar PSB, Portal Orang Tua, Portal Guru, Portal Privat, & Kiosk.",
  },
  sambutan: {
    label: "Visi & Sambutan Pimpinan",
    desc: "Profil singkat kepala/mudir lembaga beserta 4 poin visi unggulan.",
  },
  visiPilar: {
    label: "Tiga Pilar Utama",
    desc: "Kartu pilar karakter santri (Adab, Disiplin, Kognitif) dilengkapi kutipan hikmah.",
  },
  jadwalKbm: {
    label: "Jadwal & Seragam KBM",
    desc: "Rincian jadwal kelas, perlengkapan belajar, dan ketentuan seragam harian.",
  },
  materi: {
    label: "Materi Pembelajaran",
    desc: "Daftar kurikulum dan fokus capaian materi untuk setiap jenjang/kelas.",
  },
  alurKbm: {
    label: "Alur Proses KBM",
    desc: "Timeline kegiatan harian santri dari kedatangan hingga evaluasi bersama orang tua.",
  },
  footer: {
    label: "Footer & Kontak Sosial Media",
    desc: "Ringkasan lembaga, link WhatsApp, Instagram, TikTok, serta tombol login & PSB.",
  },
};

export const DEFAULT_SECTION_ORDER: HomeSectionKey[] = [
  "hero",
  "aksesCepat",
  "sambutan",
  "visiPilar",
  "jadwalKbm",
  "materi",
  "alurKbm",
  "footer",
];

export const DEFAULT_HOME_CONFIG: HomePageConfig = {
  templateId: "klasik",
  sectionsVisible: {
    hero: true,
    aksesCepat: true,
    sambutan: true,
    visiPilar: true,
    jadwalKbm: true,
    materi: true,
    alurKbm: true,
    footer: true,
  },
  sectionOrder: [...DEFAULT_SECTION_ORDER],
  hero: {
    lokasiBadge: "Pusat Pendidikan Al-Qur'an",
    judulUtama: "Membentuk Generasi",
    judulAksen: "Qur'ani & Berakhlak.",
    tagline: "Beradab, Berdisiplin, dan Cinta Al-Qur'an.",
    deskripsi:
      "Tempat belajar menjadi santri yang Berakhlak, Berdisiplin serta bisa membaca & menghafal Al-Qur'an secara terstruktur.",
    bannerImageUrl: "",
    ctaUtamaLabel: "Daftar Sekarang",
    ctaSekunderLabel: "Kiosk Absensi",
    ctaSekunderHref: "/akses-absen",
    tampilkanStatistik: true,
    statistik: [
      { angka: "350+", label: "Santri Aktif" },
      { angka: "15+", label: "Halaqoh Binaan" },
      { angka: "3", label: "Sesi Kelas Harian" },
    ],
    highlights: ["Adab & Akhlaq", "Tahsin & Tahfidz", "Mutaba'ah Harian", "Pantauan Ortu Online"],
    tickerItems: [
      "ADAB SEBELUM ILMU",
      "TAHSIN & TAHFIDZ TERSTRUKTUR",
      "PEMBIASAAN SHALAT BERJAMAAH",
      "ABSENSI QR & LAPORAN ORANG TUA REAL-TIME",
    ],
  },
  sambutan: {
    eyebrow: "01 — Visi & Sambutan",
    judul: "Menciptakan lingkungan belajar Al-Qur'an yang positif, hangat, serta menginspirasi.",
    deskripsi:
      "Kami memadukan pembinaan adab harian, kedisiplinan terstruktur, dan pemantauan digital bersama orang tua.",
    namaPimpinan: "Pengurus Rumah Qur'an",
    jabatanPimpinan: "Mudir / Kepala Lembaga",
    fotoUrl: "",
    poinVisi: [
      { judul: "Adab & Akhlakul Karimah", deskripsi: "Menanamkan sopan santun dan akhlak islami sebelum ilmu." },
      { judul: "Hafalan & Tajwid Terukur", deskripsi: "Bimbingan talaqqi dan murojaah rutin setiap sesi halaqoh." },
      { judul: "Iklim Belajar Kondusif", deskripsi: "Kelas tertib, hangat, dan menyenangkan bagi seluruh santri." },
      { judul: "Sinergi Orang Tua", deskripsi: "Pantauan kehadiran, mutaba'ah, dan keuangan langsung dari HP." },
    ],
  },
  visiPilar: {
    judul: "Tiga Pilar Utama",
    subjudul: "Kami berkomitmen membangun karakter santri melalui pendekatan yang komprehensif.",
    items: [
      {
        judul: "Adab & Akhlaq",
        deskripsi:
          "Komitmen menerapkan adab & akhlakul karimah sebelum ilmu. Setiap guru pembimbing menjadi teladan, disertai program poin pembinaan akhlak.",
        kutipan: '"Sesungguhnya aku hanyalah diutus untuk menyempurnakan akhlak yang baik." (HR. Bukhari)',
        warna: "blue",
      },
      {
        judul: "Kedisiplinan",
        deskripsi:
          "Kami menerapkan sistem kedisiplinan yang terstruktur bagi para santri agar terbiasa dengan keteraturan dalam menjalani kegiatan sehari-hari.",
        kutipan: '"Kebenaran yang tidak terorganisir dapat dikalahkan oleh kebatilan yang terorganisir." (Ali bin Abi Thalib)',
        warna: "amber",
      },
      {
        judul: "Kognitif Qur'ani",
        deskripsi:
          "Penerapan kemampuan membaca dan menghafal bagi para santri secara terstruktur dan sistematis, mencetak generasi Qur'ani yang cerdas.",
        kutipan: '"Sebaik-baik kalian adalah yang mempelajari Al-Qur\'an dan mengajarkannya." (HR. Bukhari)',
        warna: "emerald",
      },
    ],
  },
  jadwalKbm: {
    judul: "Kegiatan Belajar Mengajar",
    subjudul: "Informasi jadwal kelas, perlengkapan belajar, dan ketentuan seragam santri.",
    kelas: [
      {
        nama: "Kelas Siang",
        jam: "Pukul 12:30 - 14:30",
        tema: "amber",
        perlengkapan: "Iqra'/Qur'an, Buku Mutaba'ah, Kartu Absen, Tumbler Minum, Bekal Makan.",
        seragamSeninRabuPutra: "Berkopyah Hitam Polos, Seragam RQM, Celana Hitam",
        seragamSeninRabuPutri: "Kerudung Hitam Panjang, Seragam RQM, Rok Hitam",
        seragamKamisJumatPutra: "Kopyah Hitam, Baju Muslim Bebas, Celana Panjang",
        seragamKamisJumatPutri: "Baju Muslim Panjang (tidak mencolok), Kerudung Panjang",
      },
      {
        nama: "Kelas Sore",
        jam: "Pukul 14:30 - 18:30",
        tema: "teal",
        perlengkapan: "Iqra'/Qur'an, Buku Mutaba'ah, Buku Dzikir/Al-ma'tsurat, Kartu Absen, Tumbler, Bekal Makan.",
        seragamSeninRabuPutra: "Berkopyah Hitam Polos, Seragam RQM, Celana Hitam",
        seragamSeninRabuPutri: "Kerudung Hitam Panjang, Seragam RQM, Rok Hitam",
        seragamKamisJumatPutra: "Kopyah Hitam, Baju Muslim Bebas, Celana Panjang",
        seragamKamisJumatPutri: "Baju Muslim Panjang (tidak mencolok), Kerudung Panjang",
      },
      {
        nama: "Kelas Malam",
        jam: "Pukul 18:00 - 20:30 WIB",
        tema: "indigo",
        perlengkapan: "Iqra'/Qur'an, Buku Mutaba'ah, Buku Dzikir/Al-ma'tsurat, Kartu Absen, Tumbler, Bekal Makan.",
        seragamSeninRabuPutra: "Berkopyah Hitam Polos, Seragam RQM, Celana Hitam",
        seragamSeninRabuPutri: "Kerudung Hitam Panjang, Seragam RQM, Rok Hitam",
        seragamKamisJumatPutra: "Kopyah Hitam, Baju Muslim Bebas, Celana Panjang",
        seragamKamisJumatPutri: "Baju Muslim Panjang (tidak mencolok), Kerudung Panjang",
      },
    ],
  },
  materi: {
    judul: "Materi Pembelajaran",
    subjudul: "Kurikulum dan fokus materi yang diajarkan pada setiap kelas.",
    items: [
      {
        namaKelas: "Kelas Siang",
        aksenWarna: "amber",
        poin: [
          "Tahsin Dasar Mengaji Iqra dan Hafalan",
          "Kaidah Tajwid Dasar: Makhroj Huruf, Sifatul Huruf, Panjang Pendek",
        ],
      },
      {
        namaKelas: "Kelas Sore",
        aksenWarna: "teal",
        poin: [
          "Mengaji Iqra/Qur'an dan Hafalan",
          "Materi Tajwid Dasar dan Menengah",
          "Pembiasaan Shalat Berjamaah dan Dzikir Sore Bersama",
        ],
      },
      {
        namaKelas: "Kelas Malam",
        aksenWarna: "indigo",
        poin: [
          "Bacaan dan Hafalan Qur'an dengan Materi Tajwid Tingkat Atas",
          "Materi Fiqih Terapan & Fiqih Kontemporer",
          "Pembiasaan Akhlak & Adab Harian",
          "Pembiasaan Memimpin Sholat Berjamaah & Dzikir Setelah Sholat",
          "Latihan Kedisiplinan dan Kepemimpinan",
        ],
      },
    ],
  },
  alurKbm: {
    judul: "Alur Proses KBM",
    subjudul: "Kegiatan harian santri dari kedatangan hingga kepulangan.",
    steps: [
      {
        judul: "Kedatangan & Persiapan",
        deskripsi:
          "Maksimal 10 menit sebelum jadwal, meletakkan alas kaki dengan rapi, mengucapkan salam, menyiapkan perlengkapan KBM (Murojaah Mandiri).",
      },
      {
        judul: "Absensi Kehadiran",
        deskripsi:
          "Menyiapkan kartu absensi, mengantri dengan tertib, dan memastikan absen terekap dengan baik di sistem Kiosk.",
      },
      {
        judul: "Pembiasaan Shalat Berjamaah",
        deskripsi:
          "Muroja'ah sebelum shalat, Berjamaah Shalat Ashar, Dzikir Setelah Sholat, dan membaca Dzikir Sore Bersama.",
      },
      {
        judul: "KBM (Kegiatan Inti)",
        deskripsi:
          "Muroja'ah & Ziyadah Hafalan, Tilawah Qur'an, disertai Ilmu Tajwid (Dasar, Menengah & Atas), Pembiasaan Akhlak, dan Ilmu Fikih Dasar.",
      },
      {
        judul: "Istirahat",
        deskripsi: "5-10 menit sebelum pulang untuk saling berbagi bekal dengan sesama santri.",
      },
      {
        judul: "Pembiasaan Shalat Maghrib",
        deskripsi:
          "Persiapan & Berjamaah Shalat Maghrib, Latihan Memimpin Shalat Maghrib (untuk Santri Kelas Malam), Dzikir Ba'da shalat.",
      },
      {
        judul: "Kepulangan",
        deskripsi:
          "Merapihkan diri dengan shaf yang rapi dan tertib, dilanjutkan dengan melakukan Absensi Kepulangan.",
      },
      {
        judul: "Evaluasi di Rumah",
        deskripsi: "Muroja'ah capaian dengan Orang Tua di rumah (terpantau melalui portal mutaba'ah).",
      },
    ],
  },
  kontakFooter: {
    deskripsiLembaga:
      "Mencetak generasi yang Berakhlak, Berdisiplin, serta mahir dalam membaca & menghafal Al-Qur'an.",
    kotaLokasi: "Garut",
    nomorWhatsapp: "6281394940401",
    email: "",
    instagramUrl: "https://instagram.com/rumahquranmuharrik",
    tiktokUrl: "https://tiktok.com/@rumahquranmuharrik",
    catatanTutupPsb: "Untuk ikut waiting list (daftar tunggu) silakan menghubungi WhatsApp admin.",
  },
};

export interface HomeContentPreset {
  id: string;
  label: string;
  description: string;
  build: (current: HomePageConfig) => HomePageConfig;
}

export const HOME_CONTENT_PRESETS: HomeContentPreset[] = [
  {
    id: "reguler",
    label: "Rumah Qur'an Reguler (Lengkap)",
    description: "Semua bagian aktif: Hero, Akses Cepat, Sambutan, Tiga Pilar, Jadwal, Materi, & Alur KBM.",
    build: () => structuredClone(DEFAULT_HOME_CONFIG),
  },
  {
    id: "tahfidz",
    label: "Program Tahfidz Modern (Gaya Labschool)",
    description: "Mengaktifkan tata letak Labschool dengan fokus target hafalan, statistik lembaga, dan sambutan mudir.",
    build: (current) => ({
      ...structuredClone(DEFAULT_HOME_CONFIG),
      templateId: "labschool",
      hero: {
        ...DEFAULT_HOME_CONFIG.hero,
        judulUtama: "Lembaga Pendidikan",
        judulAksen: "Tahfidz & Adab Qur'ani.",
        tagline: "Beradab, Hafizh, Berprestasi.",
        deskripsi:
          "Membina santri menghafal Al-Qur'an secara mutqin dengan bimbingan sanad, adab harian, dan laporan digital bagi orang tua.",
        bannerImageUrl: current.hero.bannerImageUrl,
        statistik: [
          { angka: "30 Juz", label: "Target Tahfidz Bertahap" },
          { angka: "1:10", label: "Rasio Pembimbing Santri" },
          { angka: "100%", label: "Mutaba'ah Digital" },
        ],
        highlights: ["Program Tahfidz", "Talaqqi Bersanad", "Pembinaan Adab", "Portal Wali Santri"],
      },
      sambutan: {
        ...DEFAULT_HOME_CONFIG.sambutan,
        fotoUrl: current.sambutan.fotoUrl,
        namaPimpinan: current.sambutan.namaPimpinan,
        jabatanPimpinan: current.sambutan.jabatanPimpinan,
      },
      kontakFooter: { ...current.kontakFooter },
    }),
  },
  {
    id: "portal_simpel",
    label: "Portal Sekolah Simpel (Fokus Akses Tanpa Teks Panjang)",
    description: "Tata letak Pradita ringkas: Hero + Portal Cepat + Kontak/Footer saja (materi/alur disembunyikan).",
    build: (current) => ({
      ...structuredClone(DEFAULT_HOME_CONFIG),
      templateId: "pradita",
      sectionsVisible: {
        hero: true,
        aksesCepat: true,
        sambutan: true,
        visiPilar: false,
        jadwalKbm: false,
        materi: false,
        alurKbm: false,
        footer: true,
      },
      hero: {
        ...DEFAULT_HOME_CONFIG.hero,
        bannerImageUrl: current.hero.bannerImageUrl,
        judulUtama: "Portal Terpadu",
        judulAksen: "Santri, Guru & Orang Tua.",
        deskripsi:
          "Akses pendaftaran santri baru, absensi harian, mutaba'ah hafalan, serta informasi keuangan dalam satu pintu.",
      },
      sambutan: {
        ...DEFAULT_HOME_CONFIG.sambutan,
        fotoUrl: current.sambutan.fotoUrl,
      },
      kontakFooter: { ...current.kontakFooter },
    }),
  },
  {
    id: "no_hero",
    label: "Fokus Layanan (Tanpa Hero Banner)",
    description: "Menyembunyikan Hero banner besar agar pengunjung langsung melihat Portal Akses Cepat & Jadwal.",
    build: (current) => ({
      ...structuredClone(DEFAULT_HOME_CONFIG),
      templateId: "klasik",
      sectionsVisible: {
        hero: false,
        aksesCepat: true,
        sambutan: false,
        visiPilar: true,
        jadwalKbm: true,
        materi: false,
        alurKbm: false,
        footer: true,
      },
      kontakFooter: { ...current.kontakFooter },
    }),
  },
];

const VALID_TEMPLATES: HomeTemplateId[] = [
  "labschool",
  "pradita",
  "teladan",
  "silaturahim",
  "klasik",
];

export function normalizeHomeConfig(raw?: unknown): HomePageConfig {
  const base = structuredClone(DEFAULT_HOME_CONFIG);
  if (!raw || typeof raw !== "object") {
    return base;
  }

  const input = raw as Partial<HomePageConfig>;

  const templateId: HomeTemplateId = VALID_TEMPLATES.includes(input.templateId as HomeTemplateId)
    ? (input.templateId as HomeTemplateId)
    : base.templateId;

  const sectionsVisible = {
    ...base.sectionsVisible,
    ...(input.sectionsVisible && typeof input.sectionsVisible === "object"
      ? input.sectionsVisible
      : {}),
  };

  const rawOrder = Array.isArray(input.sectionOrder) ? input.sectionOrder : [];
  const filteredOrder = rawOrder.filter((key): key is HomeSectionKey =>
    DEFAULT_SECTION_ORDER.includes(key as HomeSectionKey)
  );
  const missingKeys = DEFAULT_SECTION_ORDER.filter((key) => !filteredOrder.includes(key));
  const sectionOrder = [...filteredOrder, ...missingKeys];

  return {
    templateId,
    sectionsVisible,
    sectionOrder,
    hero: {
      ...base.hero,
      ...(input.hero ?? {}),
      statistik: Array.isArray(input.hero?.statistik) ? input.hero.statistik : base.hero.statistik,
      highlights: Array.isArray(input.hero?.highlights) ? input.hero.highlights : base.hero.highlights,
      tickerItems: Array.isArray(input.hero?.tickerItems)
        ? input.hero.tickerItems
        : base.hero.tickerItems,
    },
    sambutan: {
      ...base.sambutan,
      ...(input.sambutan ?? {}),
      poinVisi: Array.isArray(input.sambutan?.poinVisi)
        ? input.sambutan.poinVisi
        : base.sambutan.poinVisi,
    },
    visiPilar: {
      ...base.visiPilar,
      ...(input.visiPilar ?? {}),
      items: Array.isArray(input.visiPilar?.items)
        ? input.visiPilar.items
        : base.visiPilar.items,
    },
    jadwalKbm: {
      ...base.jadwalKbm,
      ...(input.jadwalKbm ?? {}),
      kelas: Array.isArray(input.jadwalKbm?.kelas)
        ? input.jadwalKbm.kelas
        : base.jadwalKbm.kelas,
    },
    materi: {
      ...base.materi,
      ...(input.materi ?? {}),
      items: Array.isArray(input.materi?.items) ? input.materi.items : base.materi.items,
    },
    alurKbm: {
      ...base.alurKbm,
      ...(input.alurKbm ?? {}),
      steps: Array.isArray(input.alurKbm?.steps) ? input.alurKbm.steps : base.alurKbm.steps,
    },
    kontakFooter: {
      ...base.kontakFooter,
      ...(input.kontakFooter ?? {}),
    },
  };
}
