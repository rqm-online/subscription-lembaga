"use client";

import { useState } from "react";
import { Loader2, Plus, Trash2, Upload } from "lucide-react";
import toast from "react-hot-toast";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { HomePageConfig, KelasScheduleItem, MateriClassItem, PilarItem } from "@/lib/home-config";

interface EditorProps {
  config: HomePageConfig;
  onChange: (updater: (prev: HomePageConfig) => HomePageConfig) => void;
}

function ImageUploadField({
  label,
  value,
  onUrlChange,
  placeholder,
  helperText,
}: {
  label: string;
  value: string;
  onUrlChange: (url: string) => void;
  placeholder: string;
  helperText: string;
}) {
  const [uploading, setUploading] = useState(false);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const inputEl = e.currentTarget;
    const file = inputEl.files?.[0];
    if (!file) return;

    if (file.size > 4 * 1024 * 1024) {
      toast.error("Ukuran gambar maksimal 4 MB.");
      inputEl.value = "";
      return;
    }

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const { uploadLogoProfil } = await import("@/app/pengaturan/actions");
      const res = await uploadLogoProfil(formData, "pengaturan_home");
      if (res.success && res.url) {
        onUrlChange(res.url);
        toast.success("Gambar berhasil diunggah!");
      } else {
        toast.error(res.message || "Gagal mengunggah gambar.");
      }
    } catch {
      toast.error("Gagal mengunggah gambar.");
    } finally {
      setUploading(false);
      inputEl.value = "";
    }
  };

  return (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      <div className="flex gap-2">
        <Input
          value={value}
          onChange={(e) => onUrlChange(e.target.value)}
          placeholder={placeholder}
        />
        <div className="relative shrink-0">
          <input
            type="file"
            accept="image/*"
            onChange={handleUpload}
            disabled={uploading}
            className="absolute inset-0 z-10 opacity-0 cursor-pointer w-full h-full"
          />
          <button
            type="button"
            disabled={uploading}
            className="h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5"
          >
            {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
            <span>{uploading ? "Mengunggah..." : "Upload"}</span>
          </button>
        </div>
      </div>
      <p className="text-xs text-slate-500">{helperText}</p>
    </div>
  );
}

export function HeroEditorTab({ config, onChange }: EditorProps) {
  const { hero } = config;

  const updateHero = <K extends keyof HomePageConfig["hero"]>(
    key: K,
    value: HomePageConfig["hero"][K]
  ) => {
    onChange((prev) => ({
      ...prev,
      hero: { ...prev.hero, [key]: value },
    }));
  };

  return (
    <div className="space-y-6">
      <div className="grid md:grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <Label>Judul Hero Baris 1</Label>
          <Input
            value={hero.judulUtama}
            onChange={(e) => updateHero("judulUtama", e.target.value)}
          />
        </div>
        <div className="space-y-1.5">
          <Label>Judul Hero Aksen (Berwarna)</Label>
          <Input
            value={hero.judulAksen}
            onChange={(e) => updateHero("judulAksen", e.target.value)}
          />
        </div>
        <div className="space-y-1.5">
          <Label>Tagline / Motto Singkat</Label>
          <Input
            value={hero.tagline}
            onChange={(e) => updateHero("tagline", e.target.value)}
          />
        </div>
        <div className="space-y-1.5">
          <Label>Badge Lokasi</Label>
          <Input
            value={hero.lokasiBadge}
            onChange={(e) => updateHero("lokasiBadge", e.target.value)}
            placeholder="Contoh: Tarogong Kidul • Garut"
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <Label>Deskripsi Hero</Label>
        <Textarea
          rows={3}
          value={hero.deskripsi}
          onChange={(e) => updateHero("deskripsi", e.target.value)}
        />
      </div>

      <ImageUploadField
        label="Foto Banner Hero (Opsional, disarankan untuk template Labschool / Pradita / Teladan / Silaturahim)"
        value={hero.bannerImageUrl}
        onUrlChange={(url) => updateHero("bannerImageUrl", url)}
        placeholder="https://... (kosongkan untuk memakai latar gradien otomatis)"
        helperText="Masukkan URL foto atau klik Upload (membutuhkan konfigurasi Cloudinary di server/production)."
      />

      <div className="grid md:grid-cols-3 gap-4">
        <div className="space-y-1.5">
          <Label>Label Tombol Utama (PSB)</Label>
          <Input
            value={hero.ctaUtamaLabel}
            onChange={(e) => updateHero("ctaUtamaLabel", e.target.value)}
          />
        </div>
        <div className="space-y-1.5">
          <Label>Label Tombol Sekunder</Label>
          <Input
            value={hero.ctaSekunderLabel}
            onChange={(e) => updateHero("ctaSekunderLabel", e.target.value)}
          />
        </div>
        <div className="space-y-1.5">
          <Label>Tujuan Tombol Sekunder</Label>
          <select
            value={hero.ctaSekunderHref}
            onChange={(e) => updateHero("ctaSekunderHref", e.target.value)}
            className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm"
          >
            <option value="/akses-absen">Kiosk Absensi (/akses-absen)</option>
            <option value="/portal-ortu">Portal Orang Tua (/portal-ortu)</option>
            <option value="/portal-guru">Portal Guru (/portal-guru)</option>
            <option value="/login">Login Pengurus (/login)</option>
          </select>
        </div>
      </div>

      {/* Statistik Angka */}
      <div className="rounded-xl border border-slate-200 p-4 space-y-3 bg-slate-50/50">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-bold text-slate-900">Angka Statistik Hero</p>
            <p className="text-xs text-slate-500">
              Ditampilkan pada template Labschool dan Pradita.
            </p>
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
            <input
              type="checkbox"
              checked={hero.tampilkanStatistik}
              onChange={(e) => updateHero("tampilkanStatistik", e.target.checked)}
              className="rounded"
            />
            <span>Tampilkan</span>
          </label>
        </div>

        <div className="grid sm:grid-cols-3 gap-3">
          {hero.statistik.map((stat, idx) => (
            <div key={idx} className="p-3 rounded-lg bg-white border border-slate-200 space-y-2">
              <Input
                value={stat.angka}
                onChange={(e) => {
                  const next = [...hero.statistik];
                  next[idx] = { ...stat, angka: e.target.value };
                  updateHero("statistik", next);
                }}
                placeholder="350+"
              />
              <Input
                value={stat.label}
                onChange={(e) => {
                  const next = [...hero.statistik];
                  next[idx] = { ...stat, label: e.target.value };
                  updateHero("statistik", next);
                }}
                placeholder="Santri Aktif"
              />
            </div>
          ))}
        </div>
      </div>

      {/* Highlights & Ticker */}
      <div className="grid md:grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <Label>Pill Keunggulan (pisahkan per baris)</Label>
          <Textarea
            rows={4}
            value={hero.highlights.join("\n")}
            onChange={(e) =>
              updateHero(
                "highlights",
                e.target.value.split("\n").map((s) => s.trim()).filter(Boolean)
              )
            }
          />
        </div>
        <div className="space-y-1.5">
          <Label>Teks Strip Bawah Hero / Ticker (pisahkan per baris)</Label>
          <Textarea
            rows={4}
            value={hero.tickerItems.join("\n")}
            onChange={(e) =>
              updateHero(
                "tickerItems",
                e.target.value.split("\n").map((s) => s.trim()).filter(Boolean)
              )
            }
          />
        </div>
      </div>
    </div>
  );
}

export function SambutanPilarKontakTab({ config, onChange }: EditorProps) {
  const { sambutan, visiPilar, kontakFooter } = config;

  return (
    <div className="space-y-8">
      {/* Sambutan Pimpinan */}
      <div className="rounded-xl border border-slate-200 p-4 sm:p-5 space-y-4">
        <h3 className="font-bold text-base text-slate-900">Visi &amp; Sambutan Pimpinan</h3>
        <div className="grid md:grid-cols-3 gap-4">
          <div className="space-y-1.5">
            <Label>Label Kecil (Eyebrow)</Label>
            <Input
              value={sambutan.eyebrow}
              onChange={(e) =>
                onChange((p) => ({ ...p, sambutan: { ...p.sambutan, eyebrow: e.target.value } }))
              }
            />
          </div>
          <div className="space-y-1.5">
            <Label>Nama Pimpinan / Mudir</Label>
            <Input
              value={sambutan.namaPimpinan}
              onChange={(e) =>
                onChange((p) => ({
                  ...p,
                  sambutan: { ...p.sambutan, namaPimpinan: e.target.value },
                }))
              }
            />
          </div>
          <div className="space-y-1.5">
            <Label>Jabatan</Label>
            <Input
              value={sambutan.jabatanPimpinan}
              onChange={(e) =>
                onChange((p) => ({
                  ...p,
                  sambutan: { ...p.sambutan, jabatanPimpinan: e.target.value },
                }))
              }
            />
          </div>
        </div>

        <ImageUploadField
          label="Foto Pimpinan (Opsional)"
          value={sambutan.fotoUrl}
          onUrlChange={(url) =>
            onChange((p) => ({ ...p, sambutan: { ...p.sambutan, fotoUrl: url } }))
          }
          placeholder="https://... (kosongkan untuk memakai bingkai logo lembaga)"
          helperText="Ditampilkan pada kolom kiri section Sambutan."
        />

        <div className="space-y-1.5">
          <Label>Judul Visi Besar</Label>
          <Input
            value={sambutan.judul}
            onChange={(e) =>
              onChange((p) => ({ ...p, sambutan: { ...p.sambutan, judul: e.target.value } }))
            }
          />
        </div>
        <div className="space-y-1.5">
          <Label>Deskripsi Visi</Label>
          <Textarea
            rows={2}
            value={sambutan.deskripsi}
            onChange={(e) =>
              onChange((p) => ({ ...p, sambutan: { ...p.sambutan, deskripsi: e.target.value } }))
            }
          />
        </div>

        <div className="grid sm:grid-cols-2 gap-3">
          {sambutan.poinVisi.map((pt, idx) => (
            <div key={idx} className="p-3 rounded-lg border border-slate-200 bg-slate-50/50 space-y-2">
              <Input
                value={pt.judul}
                onChange={(e) => {
                  const next = [...sambutan.poinVisi];
                  next[idx] = { ...pt, judul: e.target.value };
                  onChange((p) => ({ ...p, sambutan: { ...p.sambutan, poinVisi: next } }));
                }}
                placeholder={`Judul poin ${idx + 1}`}
              />
              <Textarea
                rows={2}
                value={pt.deskripsi}
                onChange={(e) => {
                  const next = [...sambutan.poinVisi];
                  next[idx] = { ...pt, deskripsi: e.target.value };
                  onChange((p) => ({ ...p, sambutan: { ...p.sambutan, poinVisi: next } }));
                }}
              />
            </div>
          ))}
        </div>
      </div>

      {/* Tiga Pilar */}
      <div className="rounded-xl border border-slate-200 p-4 sm:p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-bold text-base text-slate-900">Kartu Pilar Utama</h3>
          <button
            type="button"
            onClick={() =>
              onChange((p) => ({
                ...p,
                visiPilar: {
                  ...p.visiPilar,
                  items: [
                    ...p.visiPilar.items,
                    { judul: "Pilar Baru", deskripsi: "", kutipan: "", warna: "emerald" },
                  ],
                },
              }))
            }
            className="px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 text-xs font-semibold inline-flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" /> Tambah Pilar
          </button>
        </div>

        <div className="grid md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <Label>Judul Section Pilar</Label>
            <Input
              value={visiPilar.judul}
              onChange={(e) =>
                onChange((p) => ({ ...p, visiPilar: { ...p.visiPilar, judul: e.target.value } }))
              }
            />
          </div>
          <div className="space-y-1.5">
            <Label>Subjudul Section Pilar</Label>
            <Input
              value={visiPilar.subjudul}
              onChange={(e) =>
                onChange((p) => ({ ...p, visiPilar: { ...p.visiPilar, subjudul: e.target.value } }))
              }
            />
          </div>
        </div>

        <div className="space-y-3">
          {visiPilar.items.map((item, idx) => (
            <div key={idx} className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/50 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <Input
                  value={item.judul}
                  onChange={(e) => {
                    const next = [...visiPilar.items];
                    next[idx] = { ...item, judul: e.target.value };
                    onChange((p) => ({ ...p, visiPilar: { ...p.visiPilar, items: next } }));
                  }}
                  className="font-semibold"
                />
                <select
                  value={item.warna}
                  onChange={(e) => {
                    const next = [...visiPilar.items];
                    next[idx] = { ...item, warna: e.target.value as PilarItem["warna"] };
                    onChange((p) => ({ ...p, visiPilar: { ...p.visiPilar, items: next } }));
                  }}
                  className="h-9 rounded-lg border border-input bg-background px-2 text-xs"
                >
                  <option value="blue">Biru</option>
                  <option value="amber">Amber</option>
                  <option value="emerald">Aksen Utama</option>
                  <option value="purple">Ungu</option>
                </select>
                {visiPilar.items.length > 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      const next = visiPilar.items.filter((_, i) => i !== idx);
                      onChange((p) => ({ ...p, visiPilar: { ...p.visiPilar, items: next } }));
                    }}
                    className="p-2 text-rose-500 hover:bg-rose-50 rounded-lg"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
              <Textarea
                rows={2}
                value={item.deskripsi}
                onChange={(e) => {
                  const next = [...visiPilar.items];
                  next[idx] = { ...item, deskripsi: e.target.value };
                  onChange((p) => ({ ...p, visiPilar: { ...p.visiPilar, items: next } }));
                }}
              />
              <Input
                value={item.kutipan}
                onChange={(e) => {
                  const next = [...visiPilar.items];
                  next[idx] = { ...item, kutipan: e.target.value };
                  onChange((p) => ({ ...p, visiPilar: { ...p.visiPilar, items: next } }));
                }}
                placeholder="Kutipan hadits / hikmah (opsional)"
              />
            </div>
          ))}
        </div>
      </div>

      {/* Kontak & Footer */}
      <div className="rounded-xl border border-slate-200 p-4 sm:p-5 space-y-4">
        <h3 className="font-bold text-base text-slate-900">Kontak, Sosial Media &amp; Footer</h3>
        <div className="grid md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <Label>Nomor WhatsApp Admin (contoh: 62813...)</Label>
            <Input
              value={kontakFooter.nomorWhatsapp}
              onChange={(e) =>
                onChange((p) => ({
                  ...p,
                  kontakFooter: { ...p.kontakFooter, nomorWhatsapp: e.target.value },
                }))
              }
            />
          </div>
          <div className="space-y-1.5">
            <Label>Email Lembaga (Opsional)</Label>
            <Input
              value={kontakFooter.email}
              onChange={(e) =>
                onChange((p) => ({
                  ...p,
                  kontakFooter: { ...p.kontakFooter, email: e.target.value },
                }))
              }
              placeholder="humas@rumahquran.id"
            />
          </div>
          <div className="space-y-1.5">
            <Label>Kota / Lokasi Footer</Label>
            <Input
              value={kontakFooter.kotaLokasi}
              onChange={(e) =>
                onChange((p) => ({
                  ...p,
                  kontakFooter: { ...p.kontakFooter, kotaLokasi: e.target.value },
                }))
              }
            />
          </div>
          <div className="space-y-1.5">
            <Label>URL Instagram</Label>
            <Input
              value={kontakFooter.instagramUrl}
              onChange={(e) =>
                onChange((p) => ({
                  ...p,
                  kontakFooter: { ...p.kontakFooter, instagramUrl: e.target.value },
                }))
              }
            />
          </div>
          <div className="space-y-1.5">
            <Label>URL TikTok</Label>
            <Input
              value={kontakFooter.tiktokUrl}
              onChange={(e) =>
                onChange((p) => ({
                  ...p,
                  kontakFooter: { ...p.kontakFooter, tiktokUrl: e.target.value },
                }))
              }
            />
          </div>
          <div className="space-y-1.5">
            <Label>Catatan Saat PSB Ditutup</Label>
            <Input
              value={kontakFooter.catatanTutupPsb}
              onChange={(e) =>
                onChange((p) => ({
                  ...p,
                  kontakFooter: { ...p.kontakFooter, catatanTutupPsb: e.target.value },
                }))
              }
            />
          </div>
        </div>
        <div className="space-y-1.5">
          <Label>Deskripsi Singkat di Footer</Label>
          <Textarea
            rows={2}
            value={kontakFooter.deskripsiLembaga}
            onChange={(e) =>
              onChange((p) => ({
                ...p,
                kontakFooter: { ...p.kontakFooter, deskripsiLembaga: e.target.value },
              }))
            }
          />
        </div>
      </div>
    </div>
  );
}

export function KbmMateriAlurTab({ config, onChange }: EditorProps) {
  const { jadwalKbm, materi, alurKbm } = config;

  return (
    <div className="space-y-8">
      {/* Jadwal KBM */}
      <div className="rounded-xl border border-slate-200 p-4 sm:p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-bold text-base text-slate-900">Jadwal &amp; Seragam Kelas</h3>
          <button
            type="button"
            onClick={() =>
              onChange((p) => ({
                ...p,
                jadwalKbm: {
                  ...p.jadwalKbm,
                  kelas: [
                    ...p.jadwalKbm.kelas,
                    {
                      nama: "Kelas Baru",
                      jam: "Pukul 08:00 - 10:00 WIB",
                      tema: "emerald",
                      perlengkapan: "Qur'an, Buku Mutaba'ah, Alat Tulis.",
                      seragamSeninRabuPutra: "Seragam lembaga",
                      seragamSeninRabuPutri: "Seragam lembaga",
                      seragamKamisJumatPutra: "Baju muslim bebas rapi",
                      seragamKamisJumatPutri: "Gamis/baju muslim panjang rapi",
                    },
                  ],
                },
              }))
            }
            className="px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 text-xs font-semibold inline-flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" /> Tambah Kelas
          </button>
        </div>

        <div className="space-y-4">
          {jadwalKbm.kelas.map((kls, idx) => (
            <div key={idx} className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-3">
              <div className="flex flex-wrap items-center gap-2 justify-between">
                <div className="flex flex-wrap gap-2 flex-1">
                  <Input
                    value={kls.nama}
                    onChange={(e) => {
                      const next = [...jadwalKbm.kelas];
                      next[idx] = { ...kls, nama: e.target.value };
                      onChange((p) => ({ ...p, jadwalKbm: { ...p.jadwalKbm, kelas: next } }));
                    }}
                    className="w-40 font-semibold"
                  />
                  <Input
                    value={kls.jam}
                    onChange={(e) => {
                      const next = [...jadwalKbm.kelas];
                      next[idx] = { ...kls, jam: e.target.value };
                      onChange((p) => ({ ...p, jadwalKbm: { ...p.jadwalKbm, kelas: next } }));
                    }}
                    className="flex-1 min-w-44"
                  />
                  <select
                    value={kls.tema}
                    onChange={(e) => {
                      const next = [...jadwalKbm.kelas];
                      next[idx] = { ...kls, tema: e.target.value as KelasScheduleItem["tema"] };
                      onChange((p) => ({ ...p, jadwalKbm: { ...p.jadwalKbm, kelas: next } }));
                    }}
                    className="h-9 rounded-lg border border-input bg-background px-2 text-xs"
                  >
                    <option value="amber">Amber / Kuning</option>
                    <option value="teal">Teal</option>
                    <option value="indigo">Indigo</option>
                    <option value="emerald">Aksen Utama</option>
                  </select>
                </div>
                {jadwalKbm.kelas.length > 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      const next = jadwalKbm.kelas.filter((_, i) => i !== idx);
                      onChange((p) => ({ ...p, jadwalKbm: { ...p.jadwalKbm, kelas: next } }));
                    }}
                    className="p-2 text-rose-500 hover:bg-rose-50 rounded-lg"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>

              <div className="space-y-1">
                <Label className="text-xs">Perlengkapan</Label>
                <Input
                  value={kls.perlengkapan}
                  onChange={(e) => {
                    const next = [...jadwalKbm.kelas];
                    next[idx] = { ...kls, perlengkapan: e.target.value };
                    onChange((p) => ({ ...p, jadwalKbm: { ...p.jadwalKbm, kelas: next } }));
                  }}
                />
              </div>

              <div className="grid sm:grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label className="text-xs">Seragam Senin-Rabu (Putra)</Label>
                  <Input
                    value={kls.seragamSeninRabuPutra}
                    onChange={(e) => {
                      const next = [...jadwalKbm.kelas];
                      next[idx] = { ...kls, seragamSeninRabuPutra: e.target.value };
                      onChange((p) => ({ ...p, jadwalKbm: { ...p.jadwalKbm, kelas: next } }));
                    }}
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Seragam Senin-Rabu (Putri)</Label>
                  <Input
                    value={kls.seragamSeninRabuPutri}
                    onChange={(e) => {
                      const next = [...jadwalKbm.kelas];
                      next[idx] = { ...kls, seragamSeninRabuPutri: e.target.value };
                      onChange((p) => ({ ...p, jadwalKbm: { ...p.jadwalKbm, kelas: next } }));
                    }}
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Seragam Kamis-Jum&apos;at (Putra)</Label>
                  <Input
                    value={kls.seragamKamisJumatPutra}
                    onChange={(e) => {
                      const next = [...jadwalKbm.kelas];
                      next[idx] = { ...kls, seragamKamisJumatPutra: e.target.value };
                      onChange((p) => ({ ...p, jadwalKbm: { ...p.jadwalKbm, kelas: next } }));
                    }}
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Seragam Kamis-Jum&apos;at (Putri)</Label>
                  <Input
                    value={kls.seragamKamisJumatPutri}
                    onChange={(e) => {
                      const next = [...jadwalKbm.kelas];
                      next[idx] = { ...kls, seragamKamisJumatPutri: e.target.value };
                      onChange((p) => ({ ...p, jadwalKbm: { ...p.jadwalKbm, kelas: next } }));
                    }}
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Materi Pembelajaran */}
      <div className="rounded-xl border border-slate-200 p-4 sm:p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-bold text-base text-slate-900">Materi Pembelajaran</h3>
          <button
            type="button"
            onClick={() =>
              onChange((p) => ({
                ...p,
                materi: {
                  ...p.materi,
                  items: [
                    ...p.materi.items,
                    { namaKelas: "Kelas Baru", aksenWarna: "emerald", poin: ["Tahsin & Tahfidz"] },
                  ],
                },
              }))
            }
            className="px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 text-xs font-semibold inline-flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" /> Tambah Materi Kelas
          </button>
        </div>

        <div className="grid md:grid-cols-3 gap-4">
          {materi.items.map((item, idx) => (
            <div key={idx} className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2.5">
              <div className="flex items-center gap-2">
                <Input
                  value={item.namaKelas}
                  onChange={(e) => {
                    const next = [...materi.items];
                    next[idx] = { ...item, namaKelas: e.target.value };
                    onChange((p) => ({ ...p, materi: { ...p.materi, items: next } }));
                  }}
                  className="font-semibold"
                />
                <select
                  value={item.aksenWarna}
                  onChange={(e) => {
                    const next = [...materi.items];
                    next[idx] = {
                      ...item,
                      aksenWarna: e.target.value as MateriClassItem["aksenWarna"],
                    };
                    onChange((p) => ({ ...p, materi: { ...p.materi, items: next } }));
                  }}
                  className="h-9 rounded-lg border border-input bg-background px-2 text-xs"
                >
                  <option value="amber">Amber</option>
                  <option value="teal">Teal</option>
                  <option value="indigo">Indigo</option>
                  <option value="emerald">Emerald</option>
                </select>
                {materi.items.length > 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      const next = materi.items.filter((_, i) => i !== idx);
                      onChange((p) => ({ ...p, materi: { ...p.materi, items: next } }));
                    }}
                    className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
              <Textarea
                rows={5}
                value={item.poin.join("\n")}
                onChange={(e) => {
                  const next = [...materi.items];
                  next[idx] = {
                    ...item,
                    poin: e.target.value.split("\n").map((s) => s.trim()).filter(Boolean),
                  };
                  onChange((p) => ({ ...p, materi: { ...p.materi, items: next } }));
                }}
                placeholder="Satu poin materi per baris..."
              />
            </div>
          ))}
        </div>
      </div>

      {/* Alur Proses KBM */}
      <div className="rounded-xl border border-slate-200 p-4 sm:p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-bold text-base text-slate-900">Langkah Alur Proses KBM</h3>
          <button
            type="button"
            onClick={() =>
              onChange((p) => ({
                ...p,
                alurKbm: {
                  ...p.alurKbm,
                  steps: [...p.alurKbm.steps, { judul: "Langkah Baru", deskripsi: "" }],
                },
              }))
            }
            className="px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 text-xs font-semibold inline-flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" /> Tambah Langkah
          </button>
        </div>

        <div className="grid md:grid-cols-2 gap-3">
          {alurKbm.steps.map((step, idx) => (
            <div key={idx} className="p-3 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-emerald-600">#{idx + 1}</span>
                <Input
                  value={step.judul}
                  onChange={(e) => {
                    const next = [...alurKbm.steps];
                    next[idx] = { ...step, judul: e.target.value };
                    onChange((p) => ({ ...p, alurKbm: { ...p.alurKbm, steps: next } }));
                  }}
                />
                {alurKbm.steps.length > 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      const next = alurKbm.steps.filter((_, i) => i !== idx);
                      onChange((p) => ({ ...p, alurKbm: { ...p.alurKbm, steps: next } }));
                    }}
                    className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
              <Textarea
                rows={2}
                value={step.deskripsi}
                onChange={(e) => {
                  const next = [...alurKbm.steps];
                  next[idx] = { ...step, deskripsi: e.target.value };
                  onChange((p) => ({ ...p, alurKbm: { ...p.alurKbm, steps: next } }));
                }}
              />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
