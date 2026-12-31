"use client";

import { useEffect, useState } from "react";
import jsQR from "jsqr";
import { Building, CheckCircle2, Loader2, Lock, QrCode, Save, Trash2, Upload } from "lucide-react";
import { getPaymentChannelSettings, savePaymentChannelSettings } from "./actions_keuangan";
import { validateAndExtractQrisInfo } from "@/lib/qris";
import { showError, showSuccess } from "@/lib/sweetalert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export function QrisBankManager() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [decoding, setDecoding] = useState(false);
  const [isLocked, setIsLocked] = useState(false);

  const [qrisPayload, setQrisPayload] = useState("");
  const [namaBank, setNamaBank] = useState("");
  const [nomorRekening, setNomorRekening] = useState("");
  const [atasNamaRekening, setAtasNamaRekening] = useState("");

  useEffect(() => {
    getPaymentChannelSettings()
      .then((res) => {
        setQrisPayload(res.qrisStaticPayload);
        setNamaBank(res.namaBank);
        setNomorRekening(res.nomorRekening);
        setAtasNamaRekening(res.atasNamaRekening);
        setIsLocked(res.isLocked);
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  const qrisInfo = qrisPayload.trim() ? validateAndExtractQrisInfo(qrisPayload) : null;

  const handleUploadQrisImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setDecoding(true);
    try {
      const bitmap = await createImageBitmap(file);
      const maxDim = 1200;
      const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
      const width = Math.max(1, Math.round(bitmap.width * scale));
      const height = Math.max(1, Math.round(bitmap.height * scale));

      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas tidak didukung browser.");

      ctx.drawImage(bitmap, 0, 0, width, height);
      const imageData = ctx.getImageData(0, 0, width, height);
      const decoded = jsQR(imageData.data, width, height, {
        inversionAttempts: "attemptBoth",
      });

      if (!decoded || !decoded.data) {
        showError("QR Tidak Terbaca", "Pastikan gambar QRIS jelas dan tidak terpotong, atau tempel string QRIS secara manual.");
        return;
      }

      const check = validateAndExtractQrisInfo(decoded.data);
      if (!check.valid) {
        showError("QRIS Tidak Valid", check.error || "Gambar bukan QRIS standar.");
        return;
      }

      setQrisPayload(decoded.data.trim());
      showSuccess(
        "QRIS Master Terbaca",
        check.merchantName
          ? `Terdeteksi merchant: ${check.merchantName}${check.merchantCity ? ` (${check.merchantCity})` : ""}`
          : "Payload QRIS valid berhasil diekstrak."
      );
    } catch (err: unknown) {
      showError("Gagal Membaca Gambar", err instanceof Error ? err.message : "Terjadi kesalahan saat memproses gambar.");
    } finally {
      setDecoding(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const res = await savePaymentChannelSettings({
      qrisStaticPayload: qrisPayload,
      namaBank,
      nomorRekening,
      atasNamaRekening,
    });
    setSaving(false);

    if (res.success) {
      showSuccess("Tersimpan", res.message || "Pengaturan QRIS & Rekening berhasil disimpan.");
    } else {
      showError("Gagal", res.message || "Gagal menyimpan pengaturan.");
    }
  };

  if (loading) {
    return (
      <div className="bg-white rounded-xl border p-8 flex justify-center">
        <Loader2 className="w-6 h-6 animate-spin text-emerald-600" />
      </div>
    );
  }

  if (isLocked) {
    return (
      <div className="bg-amber-50 border border-amber-200 rounded-xl p-6 flex items-start gap-4">
        <div className="p-2.5 bg-amber-100 text-amber-700 rounded-lg shrink-0">
          <Lock className="w-5 h-5" />
        </div>
        <div>
          <h3 className="font-bold text-amber-900">QRIS Master &amp; Rekening Terkunci</h3>
          <p className="text-sm text-amber-800 mt-1">
            Pengaturan saluran pembayaran online hanya tersedia apabila fitur Keuangan (Top-Up atau Wakaf) aktif pada paket layanan lembaga Anda.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-xl border shadow-xs p-6 space-y-6">
      <div>
        <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
          <QrCode className="w-5 h-5 text-emerald-600" />
          QRIS Master &amp; Rekening Transfer Lembaga
        </h3>
        <p className="text-sm text-slate-500 mt-1">
          Unggah gambar QRIS statis milik lembaga Anda agar Portal Orang Tua otomatis menghasilkan QRIS Dinamis sesuai nominal tagihan.
        </p>
      </div>

      <form onSubmit={handleSave} className="space-y-6">
        <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <Label className="text-sm font-bold text-slate-800">Upload Gambar QRIS Statis Lembaga</Label>
              <p className="text-xs text-slate-500 mt-0.5">
                Sistem otomatis membaca kode QRIS dari file PNG/JPG tanpa perlu mengetik manual.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <label className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold cursor-pointer transition-colors">
                {decoding ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                <span>{decoding ? "Membaca..." : "Pilih Gambar QRIS"}</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleUploadQrisImage}
                  className="hidden"
                  disabled={decoding}
                />
              </label>
              {qrisPayload && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setQrisPayload("")}
                  className="text-rose-600 hover:text-rose-700"
                >
                  <Trash2 className="w-4 h-4 mr-1" /> Hapus QRIS
                </Button>
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs text-slate-600">Payload QRIS Master (EMVCo)</Label>
            <Textarea
              rows={3}
              value={qrisPayload}
              onChange={(e) => setQrisPayload(e.target.value)}
              placeholder="000201010211..."
              className="font-mono text-xs bg-white"
            />
          </div>

          {qrisInfo && (
            <div
              className={`p-3 rounded-lg text-xs flex items-center gap-2 border ${
                qrisInfo.valid
                  ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                  : "bg-rose-50 border-rose-200 text-rose-700"
              }`}
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              {qrisInfo.valid ? (
                <span>
                  QRIS Valid • Merchant:{" "}
                  <strong>{qrisInfo.merchantName || "Terdeteksi"}</strong>
                  {qrisInfo.merchantCity ? ` (${qrisInfo.merchantCity})` : ""}
                </span>
              ) : (
                <span>{qrisInfo.error}</span>
              )}
            </div>
          )}
        </div>

        <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-4">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-800">
            <Building className="w-4 h-4 text-emerald-600" />
            Rekening Transfer Bank Lembaga
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <Label>Nama Bank</Label>
              <Input
                value={namaBank}
                onChange={(e) => setNamaBank(e.target.value)}
                placeholder="Contoh: Bank Syariah Indonesia (BSI)"
                className="bg-white"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Nomor Rekening</Label>
              <Input
                value={nomorRekening}
                onChange={(e) => setNomorRekening(e.target.value)}
                placeholder="Contoh: 7123456789"
                className="bg-white"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Atas Nama Rekening</Label>
              <Input
                value={atasNamaRekening}
                onChange={(e) => setAtasNamaRekening(e.target.value)}
                placeholder="Contoh: Yayasan Rumah Qur'an ..."
                className="bg-white"
              />
            </div>
          </div>
        </div>

        <Button type="submit" disabled={saving} className="bg-emerald-600 hover:bg-emerald-700 text-white">
          {saving ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Save className="w-4 h-4 mr-2" />}
          Simpan QRIS &amp; Rekening
        </Button>
      </form>
    </div>
  );
}
