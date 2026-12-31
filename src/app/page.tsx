import Link from "next/link";
import {
  BookOpen,
  CheckCircle2,
  CreditCard,
  LogIn,
  QrCode,
  ShieldCheck,
  Smartphone,
  Users,
} from "lucide-react";

export const dynamic = "force-dynamic";

export default function SaaSLandingPage() {
  const features = [
    {
      icon: QrCode,
      title: "Absensi Kiosk QR & Wajah",
      desc: "Pencatatan kehadiran santri & guru real-time dilengkapi deteksi jadwal sesi dan notifikasi WhatsApp otomatis.",
    },
    {
      icon: BookOpen,
      title: "Mutabaah & Tahfidz",
      desc: "Pantau setoran mengaji dan hafalan harian antara guru pembimbing dan orang tua secara transparan.",
    },
    {
      icon: CreditCard,
      title: "Keuangan & QRIS Dinamis",
      desc: "Kelola iuran kas/infaq, tabungan santri, buku kas umum, katalog kebutuhan, dan program wakaf lembaga.",
    },
    {
      icon: Smartphone,
      title: "Portal Lengkap Terintegrasi",
      desc: "Portal khusus Orang Tua, Portal Guru & Kafalah, Portal Kelas Privat, serta formulir PSB online.",
    },
    {
      icon: Users,
      title: "Cocok untuk Rumah Qur'an & MDT",
      desc: "Fleksibel untuk manajemen halaqoh, kelas reguler maupun kelas privat, lengkap dengan cetak ID Card.",
    },
    {
      icon: ShieldCheck,
      title: "Data Lembaga Terisolasi",
      desc: "Setiap lembaga memiliki ruang data, pengaturan, QRIS Master, dan tautan portal mandiri yang aman.",
    },
  ];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Navbar */}
      <header className="sticky top-0 z-30 bg-white/90 backdrop-blur border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-sm">
              <BookOpen className="w-5 h-5" />
            </div>
            <span className="font-bold text-lg tracking-tight text-slate-900">
              Sistem Manajemen RQ &amp; MDT
            </span>
          </div>
          <Link
            href="/login"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition-colors shadow-sm"
          >
            <LogIn className="w-4 h-4" /> Masuk Pengurus
          </Link>
        </div>
      </header>

      {/* Hero */}
      <main className="flex-1">
        <section className="max-w-6xl mx-auto px-4 sm:px-6 py-16 md:py-24 text-center space-y-6">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-semibold">
            <CheckCircle2 className="w-3.5 h-3.5" />
            Platform Terpadu Rumah Qur&apos;an &amp; Madrasah Diniyah Takmiliyah
          </div>
          <h1 className="text-4xl md:text-5xl font-extrabold tracking-tight text-slate-900 max-w-3xl mx-auto leading-tight">
            Kelola Absensi, Mutabaah, dan Keuangan Lembaga dalam{" "}
            <span className="text-emerald-600">Satu Sistem Terpadu</span>
          </h1>
          <p className="text-base md:text-lg text-slate-600 max-w-2xl mx-auto">
            Dirancang khusus untuk memudahkan pengurus, asatidz, dan wali santri dalam memantau
            kehadiran, hafalan Al-Qur&apos;an, serta administrasi keuangan lembaga secara modern.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <Link
              href="/login"
              className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold shadow-md transition-all"
            >
              <LogIn className="w-5 h-5" /> Login Admin Lembaga
            </Link>
          </div>
          <p className="text-xs text-slate-500 pt-2">
            Wali Santri &amp; Guru dapat mengakses portal melalui tautan resmi lembaga masing-masing.
          </p>
        </section>

        {/* Features Grid */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 pb-20">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {features.map((f) => {
              const Icon = f.icon;
              return (
                <div
                  key={f.title}
                  className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-3"
                >
                  <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                    <Icon className="w-5 h-5" />
                  </div>
                  <h2 className="text-lg font-bold text-slate-900">{f.title}</h2>
                  <p className="text-sm text-slate-600 leading-relaxed">{f.desc}</p>
                </div>
              );
            })}
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-white py-6 text-center text-xs text-slate-500">
        Sistem Manajemen Rumah Qur&apos;an &amp; MDT • All-in-One Platform
      </footer>
    </div>
  );
}
