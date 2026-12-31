"use client";

import { useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
import {
  Building2,
  CheckCircle2,
  Copy,
  CreditCard,
  Database,
  Edit,
  ExternalLink,
  Eye,
  EyeOff,
  GitBranch,
  Globe,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  Plus,
  RefreshCw,
  Rocket,
  ShieldCheck,
  Trash2,
  Unlock,
  UploadCloud,
  Users,
  Wallet,
  X,
} from "lucide-react";
import {
  createGithubRepoFromTemplateAction,
  createLembaga,
  createLembagaAdmin,
  deleteLembaga,
  deleteLembagaAdmin,
  pushLembagaSchemaAndSeed,
  pushProjectToGithubAction,
  resetLembagaAdminPassword,
  signOutSuperadmin,
  testLembagaDbConnection,
  triggerLembagaDeployHook,
  updateLembagaFitur,
  updateLembagaInfo,
  updateLembagaInfra,
  updateLembagaLisensi,
  type AdminUserItem,
  type LembagaOverviewItem,
  type RiwayatLanggananItem,
} from "./actions";
import {
  FEATURE_REGISTRY,
  PACKAGE_PRESETS,
  type FeatureGroup,
  type FeatureKey,
} from "@/lib/features";
import { formatDateID, formatTimeID } from "@/lib/date";
import { formatNominal, formatRibuanInput, formatRp, parseNominal } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { showConfirm } from "@/lib/sweetalert";

interface SuperadminStats {
  totalLembaga: number;
  totalRq: number;
  totalMdt: number;
  aktifCount: number;
  expiredCount: number;
  lifetimeCount: number;
  subscriptionCount: number;
  totalOmzet: number;
  totalSantri: number;
}

interface Props {
  gateToken: string;
  adminName: string;
  initialData: {
    lembagaList: LembagaOverviewItem[];
    adminList: AdminUserItem[];
    riwayatList: RiwayatLanggananItem[];
    stats: SuperadminStats;
    githubEnv: {
      hasEnvToken: boolean;
      defaultMasterRepo: string;
      canUseLocalSource: boolean;
    };
  };
}

function getTodayWibDateInput(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function formatYmdToId(ymd: string): string {
  const parts = ymd.split("-");
  if (parts.length !== 3) return ymd;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

const FEATURE_GROUPS_ORDER: FeatureGroup[] = [
  "KIOSK",
  "Database",
  "Halaqah",
  "Laporan",
  "Mutabaah",
  "Keuangan",
  "System",
  "Portal",
];

function slugifyClient(val: string): string {
  return val
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 50);
}

export function SuperadminConsoleClient({ gateToken, adminName, initialData }: Props) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<"lembaga" | "admin" | "riwayat">("lembaga");
  const [searchTerm, setSearchTerm] = useState("");
  const [jenisFilter, setJenisFilter] = useState<"ALL" | "RQ" | "MDT">("ALL");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "AKTIF" | "EXPIRED" | "NONAKTIF">("ALL");
  const [busy, setBusy] = useState(false);

  // Modals
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingLembaga, setEditingLembaga] = useState<LembagaOverviewItem | null>(null);
  const [lockingLembaga, setLockingLembaga] = useState<LembagaOverviewItem | null>(null);
  const [licenseLembaga, setLicenseLembaga] = useState<LembagaOverviewItem | null>(null);
  const [showAddAdminModal, setShowAddAdminModal] = useState(false);
  const [resetAdminTarget, setResetAdminTarget] = useState<AdminUserItem | null>(null);
  const [linksModalLembaga, setLinksModalLembaga] = useState<LembagaOverviewItem | null>(null);
  const [infraLembaga, setInfraLembaga] = useState<LembagaOverviewItem | null>(null);
  const [deleteLembagaTarget, setDeleteLembagaTarget] = useState<LembagaOverviewItem | null>(null);
  const [deleteConfirmSlug, setDeleteConfirmSlug] = useState("");

  // Infra / Database / GitHub Modal State
  const [infraDbUrl, setInfraDbUrl] = useState("");
  const [infraDbToken, setInfraDbToken] = useState("");
  const [clearDbToken, setClearDbToken] = useState(false);
  const [showInfraToken, setShowInfraToken] = useState(false);
  const [infraGithubUrl, setInfraGithubUrl] = useState("");
  const [infraDeploymentUrl, setInfraDeploymentUrl] = useState("");
  const [infraDeployHookUrl, setInfraDeployHookUrl] = useState("");
  const [clearDeployHook, setClearDeployHook] = useState(false);
  const [showDeployHook, setShowDeployHook] = useState(false);
  const [infraCatatan, setInfraCatatan] = useState("");
  const [testingDb, setTestingDb] = useState(false);
  const [pushingDb, setPushingDb] = useState(false);
  const [triggeringDeploy, setTriggeringDeploy] = useState(false);
  const [pushingGithub, setPushingGithub] = useState(false);
  const [creatingGithubTemplate, setCreatingGithubTemplate] = useState(false);
  const [ghSourceMode, setGhSourceMode] = useState<"local" | "github_master">(
    initialData.githubEnv.canUseLocalSource ? "local" : "github_master"
  );
  const [ghMasterRepo, setGhMasterRepo] = useState(initialData.githubEnv.defaultMasterRepo);
  const [ghMasterBranch, setGhMasterBranch] = useState("main");
  const [ghTargetBranch, setGhTargetBranch] = useState("main");
  const [ghPrivateRepo, setGhPrivateRepo] = useState(true);
  const [ghTokenOverride, setGhTokenOverride] = useState("");
  const [showGhToken, setShowGhToken] = useState(false);
  const [githubResult, setGithubResult] = useState<{
    success: boolean;
    message: string;
    htmlUrl?: string;
  } | null>(null);
  const [dbTestResult, setDbTestResult] = useState<{
    success: boolean;
    latencyMs?: number;
    tableCount?: number;
    santriCount?: number | null;
    guruCount?: number | null;
    error?: string;
  } | null>(null);
  const [dbPushResult, setDbPushResult] = useState<{
    success: boolean;
    tablesChecked?: number;
    columnsAdded?: number;
    indexesApplied?: number;
    adminsSynced?: number;
    durationMs?: number;
    error?: string;
  } | null>(null);
  const [deployResult, setDeployResult] = useState<{
    success: boolean;
    statusCode?: number;
    jobId?: string | null;
    jobState?: string | null;
    error?: string;
  } | null>(null);

  // Create Lembaga Form
  const [newNama, setNewNama] = useState("");
  const [newSlug, setNewSlug] = useState("");
  const [newSlugTouched, setNewSlugTouched] = useState(false);
  const [newJenis, setNewJenis] = useState<"RQ" | "MDT">("RQ");
  const [newAlamat, setNewAlamat] = useState("");
  const [newTipeLisensi, setNewTipeLisensi] = useState<"lifetime" | "subscription">("subscription");
  const [newPaketNama, setNewPaketNama] = useState("Full Paket");
  const [newHargaStr, setNewHargaStr] = useState("");
  const [newSubMode, setNewSubMode] = useState<"template" | "custom">("template");
  const [newDurasiBulan, setNewDurasiBulan] = useState(1);
  const [newSubStartDate, setNewSubStartDate] = useState(() => getTodayWibDateInput());
  const [newSubEndDate, setNewSubEndDate] = useState(() => getTodayWibDateInput());
  const [newLockedFeatures, setNewLockedFeatures] = useState<FeatureKey[]>([]);
  const [newAdminName, setNewAdminName] = useState("");
  const [newAdminUsername, setNewAdminUsername] = useState("");
  const [newAdminPassword, setNewAdminPassword] = useState("");

  // Edit Info Form
  const [editNama, setEditNama] = useState("");
  const [editSlug, setEditSlug] = useState("");
  const [editJenis, setEditJenis] = useState<"RQ" | "MDT">("RQ");
  const [editAlamat, setEditAlamat] = useState("");
  const [editAktif, setEditAktif] = useState(true);

  // Feature Lock Modal State
  const [selectedLocked, setSelectedLocked] = useState<FeatureKey[]>([]);
  const [lockPaketNama, setLockPaketNama] = useState("");

  // License Modal State
  const [licTipe, setLicTipe] = useState<"lifetime" | "subscription">("subscription");
  const [licPaket, setLicPaket] = useState("");
  const [licNominalStr, setLicNominalStr] = useState("");
  const [licMode, setLicMode] = useState<"template" | "custom">("template");
  const [licTambahBulan, setLicTambahBulan] = useState(1);
  const [licStartDate, setLicStartDate] = useState(() => getTodayWibDateInput());
  const [licEndDate, setLicEndDate] = useState(() => getTodayWibDateInput());
  const [licCatatan, setLicCatatan] = useState("");
  const [licAktifkanLembaga, setLicAktifkanLembaga] = useState(true);

  // Admin Modal State
  const [admLembagaId, setAdmLembagaId] = useState("");
  const [admName, setAdmName] = useState("");
  const [admUsername, setAdmUsername] = useState("");
  const [admPassword, setAdmPassword] = useState("");
  const [resetNewPass, setResetNewPass] = useState("");

  const filteredLembaga = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return initialData.lembagaList.filter((item) => {
      if (jenisFilter !== "ALL" && item.jenisLembaga !== jenisFilter) return false;
      if (statusFilter === "AKTIF" && !item.licenseValid) return false;
      if (statusFilter === "NONAKTIF" && item.isAktif) return false;
      if (statusFilter === "EXPIRED" && !(item.isAktif && !item.licenseValid)) return false;
      if (!q) return true;
      return (
        item.namaCabang.toLowerCase().includes(q) ||
        item.slug.toLowerCase().includes(q) ||
        (item.alamat || "").toLowerCase().includes(q)
      );
    });
  }, [initialData.lembagaList, searchTerm, jenisFilter, statusFilter]);

  const handleRefresh = () => {
    router.refresh();
  };

  const handleSignOut = async () => {
    await signOutSuperadmin();
    router.refresh();
  };

  const handleCreateLembaga = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const useCustomRange = newTipeLisensi === "subscription" && newSubMode === "custom";
      const res = await createLembaga(gateToken, {
        namaCabang: newNama,
        slug: newSlug || slugifyClient(newNama),
        jenisLembaga: newJenis,
        alamat: newAlamat,
        tipeLisensi: newTipeLisensi,
        paketNama: newPaketNama,
        hargaLisensi: parseNominal(newHargaStr),
        durasiBulan:
          newTipeLisensi === "subscription" && !useCustomRange ? newDurasiBulan : undefined,
        tanggalMulaiCustom: useCustomRange ? newSubStartDate : undefined,
        tanggalBerakhirCustom: useCustomRange ? newSubEndDate : undefined,
        fiturTerkunci: newLockedFeatures,
        adminName: newAdminName,
        adminUsername: newAdminUsername,
        adminPassword: newAdminPassword,
      });
      if (res.success) {
        toast.success("Lembaga berhasil didaftarkan!");
        setShowCreateModal(false);
        setNewNama("");
        setNewSlug("");
        setNewSlugTouched(false);
        setNewAlamat("");
        setNewHargaStr("");
        setNewSubMode("template");
        setNewDurasiBulan(1);
        setNewLockedFeatures([]);
        setNewAdminName("");
        setNewAdminUsername("");
        setNewAdminPassword("");
        router.refresh();
      } else {
        toast.error(res.error || "Gagal mendaftarkan lembaga.");
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Terjadi kesalahan.");
    } finally {
      setBusy(false);
    }
  };

  const openEditModal = (item: LembagaOverviewItem) => {
    setEditingLembaga(item);
    setEditNama(item.namaCabang);
    setEditSlug(item.slug);
    setEditJenis(item.jenisLembaga === "MDT" ? "MDT" : "RQ");
    setEditAlamat(item.alamat || "");
    setEditAktif(item.isAktif);
  };

  const handleSaveEditInfo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingLembaga) return;
    setBusy(true);
    try {
      const res = await updateLembagaInfo(gateToken, editingLembaga.id, {
        namaCabang: editNama,
        slug: editSlug,
        jenisLembaga: editJenis,
        alamat: editAlamat,
        isAktif: editAktif,
      });
      if (res.success) {
        if (res.remoteWarning) {
          toast.success("Data lembaga DB Pusat diperbarui.");
          toast.error(res.remoteWarning);
        } else if (res.remoteSynced) {
          toast.success("Data lembaga diperbarui di DB Pusat & Turso lembaga!");
        } else {
          toast.success("Data lembaga diperbarui!");
        }
        setEditingLembaga(null);
        router.refresh();
      } else {
        toast.error(res.error || "Gagal memperbarui.");
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Terjadi kesalahan.");
    } finally {
      setBusy(false);
    }
  };

  const openLockModal = (item: LembagaOverviewItem) => {
    setLockingLembaga(item);
    setSelectedLocked([...item.fiturTerkunci]);
    setLockPaketNama(item.paketNama || "");
  };

  const toggleFeatureLock = (key: FeatureKey) => {
    setSelectedLocked((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const handleSaveFitur = async () => {
    if (!lockingLembaga) return;
    setBusy(true);
    try {
      const res = await updateLembagaFitur(
        gateToken,
        lockingLembaga.id,
        selectedLocked,
        lockPaketNama
      );
      if (res.success) {
        if (res.remoteWarning) {
          toast.success("Kunci fitur DB Pusat diperbarui (cek peringatan sync).");
          toast.error(res.remoteWarning);
        } else if (res.remoteSynced) {
          toast.success("Kunci fitur diperbarui di DB Pusat & Turso lembaga!");
        } else {
          toast.success("Kunci fitur berhasil diperbarui!");
        }
        setLockingLembaga(null);
        router.refresh();
      } else {
        toast.error(res.error || "Gagal menyimpan kunci fitur.");
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Terjadi kesalahan.");
    } finally {
      setBusy(false);
    }
  };

  const openLicenseModal = (item: LembagaOverviewItem) => {
    setLicenseLembaga(item);
    setLicTipe(item.tipeLisensi);
    setLicPaket(item.paketNama || (item.tipeLisensi === "lifetime" ? "Jual Putus" : "Berlangganan Bulanan"));
    setLicNominalStr(item.hargaLisensi > 0 ? formatNominal(item.hargaLisensi) : "");
    setLicMode("template");
    setLicTambahBulan(1);
    setLicAktifkanLembaga(item.isAktif);
    const todayWib = getTodayWibDateInput();
    const startWib = item.tanggalMulaiLangganan
      ? new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(
          new Date(item.tanggalMulaiLangganan)
        )
      : todayWib;
    const endWib = item.tanggalBerakhirLangganan
      ? new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(
          new Date(item.tanggalBerakhirLangganan)
        )
      : todayWib;
    setLicStartDate(startWib);
    setLicEndDate(endWib);
    setLicCatatan("");
  };

  const handleSaveLisensi = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!licenseLembaga) return;
    setBusy(true);
    try {
      const useCustomRange = licTipe === "subscription" && licMode === "custom";
      const res = await updateLembagaLisensi(gateToken, {
        idCabang: licenseLembaga.id,
        tipeLisensi: licTipe,
        paketNama: licPaket,
        nominal: parseNominal(licNominalStr),
        tambahBulan: licTipe === "subscription" && !useCustomRange ? licTambahBulan : undefined,
        tanggalMulaiCustom: useCustomRange ? licStartDate : undefined,
        tanggalBerakhirCustom: useCustomRange ? licEndDate : undefined,
        catatan: licCatatan,
        aktifkanLembaga: licAktifkanLembaga,
      });
      if (res.success) {
        if (res.remoteWarning) {
          toast.success("Lisensi DB Pusat diperbarui.");
          toast.error(res.remoteWarning);
        } else if (res.remoteSynced) {
          toast.success("Lisensi diperbarui di DB Pusat & Turso lembaga!");
        } else {
          toast.success("Lisensi lembaga berhasil diperbarui!");
        }
        setLicenseLembaga(null);
        router.refresh();
      } else {
        toast.error(res.error || "Gagal memperbarui lisensi.");
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Terjadi kesalahan.");
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteLembaga = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deleteLembagaTarget) return;
    setBusy(true);
    try {
      const res = await deleteLembaga(gateToken, deleteLembagaTarget.id, deleteConfirmSlug);
      if (res.success) {
        toast.success(`Lembaga "${deleteLembagaTarget.namaCabang}" berhasil dihapus.`);
        setDeleteLembagaTarget(null);
        setDeleteConfirmSlug("");
        router.refresh();
      } else {
        toast.error(res.error || "Gagal menghapus lembaga.");
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Terjadi kesalahan.");
    } finally {
      setBusy(false);
    }
  };

  const handleAddAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await createLembagaAdmin(gateToken, {
        idCabang: admLembagaId,
        name: admName,
        usernameOrEmail: admUsername,
        password: admPassword,
      });
      if (res.success) {
        toast.success("Akun admin berhasil dibuat!");
        setShowAddAdminModal(false);
        setAdmName("");
        setAdmUsername("");
        setAdmPassword("");
        router.refresh();
      } else {
        toast.error(res.error || "Gagal membuat admin.");
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Terjadi kesalahan.");
    } finally {
      setBusy(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetAdminTarget) return;
    setBusy(true);
    try {
      const res = await resetLembagaAdminPassword(gateToken, resetAdminTarget.id, resetNewPass);
      if (res.success) {
        if (res.remoteWarning) {
          toast.success("Password di DB Pusat direset.");
          toast.error(res.remoteWarning);
        } else if (res.remoteSynced) {
          toast.success("Password direset di DB Pusat & Turso lembaga!");
        } else {
          toast.success("Password admin berhasil direset!");
        }
        setResetAdminTarget(null);
        setResetNewPass("");
      } else {
        toast.error(res.error || "Gagal mereset password.");
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Terjadi kesalahan.");
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteAdmin = async (admin: AdminUserItem) => {
    const ok = await showConfirm(
      "Hapus Akun Admin?",
      `Akun "${admin.name}" (${admin.email}) akan dihapus permanen.`
    );
    if (!ok) return;
    setBusy(true);
    try {
      const res = await deleteLembagaAdmin(gateToken, admin.id);
      if (res.success) {
        toast.success("Akun admin dihapus.");
        router.refresh();
      } else {
        toast.error(res.error || "Gagal menghapus admin.");
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Terjadi kesalahan.");
    } finally {
      setBusy(false);
    }
  };

  const copyToClipboard = (text: string, label: string) => {
    const fullUrl = typeof window !== "undefined" ? `${window.location.origin}${text}` : text;
    navigator.clipboard?.writeText(fullUrl);
    toast.success(`Link ${label} disalin!`);
  };

  const copyRawText = (text: string, label: string) => {
    if (!text.trim()) {
      toast.error(`${label} masih kosong.`);
      return;
    }
    navigator.clipboard?.writeText(text.trim());
    toast.success(`${label} disalin!`);
  };

  const openInfraModal = (item: LembagaOverviewItem) => {
    setInfraLembaga(item);
    setInfraDbUrl(item.dbUrl || "");
    setInfraDbToken("");
    setClearDbToken(false);
    setShowInfraToken(false);
    setInfraGithubUrl(item.githubUrl || "");
    setInfraDeploymentUrl(item.deploymentUrl || "");
    setInfraDeployHookUrl("");
    setClearDeployHook(false);
    setShowDeployHook(false);
    setInfraCatatan(item.catatanInfra || "");
    setDbTestResult(null);
    setDbPushResult(null);
    setDeployResult(null);
    setGithubResult(null);
  };

  const handleCreateGithubFromTemplate = async () => {
    if (!infraLembaga) return;
    if (!ghMasterRepo.trim() || !infraGithubUrl.trim()) {
      toast.error("Isi Repo Master Template dan Link/Nama Repo GitHub Target.");
      return;
    }
    const ok = await showConfirm(
      "Buat Repo GitHub dari Template?",
      `Repository baru akan dibuat dari template "${ghMasterRepo}" menuju "${infraGithubUrl}".`
    );
    if (!ok) return;

    setCreatingGithubTemplate(true);
    setGithubResult(null);
    try {
      const res = await createGithubRepoFromTemplateAction(gateToken, {
        idCabang: infraLembaga.id,
        templateRepoInput: ghMasterRepo,
        targetRepoInput: infraGithubUrl,
        isPrivate: ghPrivateRepo,
        tokenOverride: ghTokenOverride,
      });
      if (res.success && res.htmlUrl) {
        setInfraGithubUrl(res.htmlUrl);
        setGithubResult({
          success: true,
          htmlUrl: res.htmlUrl,
          message: `Repository ${res.fullName || res.htmlUrl} berhasil dibuat dari template!`,
        });
        toast.success("Repo GitHub berhasil dibuat dari template!");
        router.refresh();
      } else {
        setGithubResult({
          success: false,
          message: res.error || "Gagal membuat repo dari template.",
        });
        toast.error(res.error || "Gagal membuat repo dari template.");
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Gagal membuat repo dari template.";
      setGithubResult({ success: false, message: msg });
      toast.error(msg);
    } finally {
      setCreatingGithubTemplate(false);
    }
  };

  const handlePushCodeToGithub = async () => {
    if (!infraLembaga) return;
    if (!infraGithubUrl.trim()) {
      toast.error("Isi Link Repository GitHub target terlebih dahulu.");
      return;
    }
    const ok = await showConfirm(
      "Push Kode Aplikasi ke Repo GitHub?",
      `Seluruh source code (tanpa .env dan sqlite.db) akan di-push ke branch "${ghTargetBranch}" pada "${infraGithubUrl}". Jika Vercel terhubung ke repo ini, deploy otomatis berjalan.`
    );
    if (!ok) return;

    setPushingGithub(true);
    setGithubResult(null);
    try {
      const res = await pushProjectToGithubAction(gateToken, {
        idCabang: infraLembaga.id,
        targetRepoInput: infraGithubUrl,
        branch: ghTargetBranch,
        sourceMode: ghSourceMode,
        masterRepoInput: ghMasterRepo,
        masterBranch: ghMasterBranch,
        tokenOverride: ghTokenOverride,
      });
      if (res.success) {
        if (res.htmlUrl) setInfraGithubUrl(res.htmlUrl);
        setGithubResult({
          success: true,
          htmlUrl: res.htmlUrl,
          message: `Berhasil push ${res.filesPushed} file ke branch ${res.branch} (${res.durationMs} ms). Commit: ${res.commitSha?.slice(0, 7)}`,
        });
        toast.success(`Berhasil push ${res.filesPushed} file ke GitHub!`);
        router.refresh();
      } else {
        setGithubResult({
          success: false,
          message: res.error || "Gagal push kode ke GitHub.",
        });
        toast.error(res.error || "Gagal push kode ke GitHub.");
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Gagal push kode ke GitHub.";
      setGithubResult({ success: false, message: msg });
      toast.error(msg);
    } finally {
      setPushingGithub(false);
    }
  };

  const handleSaveInfra = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!infraLembaga) return;
    setBusy(true);
    try {
      const res = await updateLembagaInfra(gateToken, infraLembaga.id, {
        dbUrl: infraDbUrl,
        dbToken: infraDbToken,
        clearDbToken,
        githubUrl: infraGithubUrl,
        deploymentUrl: infraDeploymentUrl,
        deployHookUrl: infraDeployHookUrl,
        clearDeployHook,
        catatanInfra: infraCatatan,
      });
      if (res.success) {
        toast.success("Pengaturan database & infrastruktur tersimpan!");
        setInfraLembaga(null);
        router.refresh();
      } else {
        toast.error(res.error || "Gagal menyimpan infrastruktur.");
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Gagal menyimpan infrastruktur.");
    } finally {
      setBusy(false);
    }
  };

  const handleTestDbConnection = async () => {
    setTestingDb(true);
    setDbTestResult(null);
    try {
      const res = await testLembagaDbConnection(
        gateToken,
        infraDbUrl,
        infraDbToken,
        infraLembaga?.id
      );
      setDbTestResult(res);
      if (res.success) {
        toast.success(`Koneksi DB berhasil (${res.latencyMs} ms)!`);
      } else {
        toast.error(res.error || "Koneksi DB gagal.");
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Koneksi DB gagal.";
      setDbTestResult({ success: false, error: msg });
      toast.error(msg);
    } finally {
      setTestingDb(false);
    }
  };

  const handlePushSchemaAndSeed = async () => {
    if (!infraLembaga) return;
    const ok = await showConfirm(
      "Push Skema & Seed ke Turso?",
      `Seluruh tabel, index, data awal (${infraLembaga.namaCabang}), dan akun admin lembaga akan didorong ke database Turso tujuan. Proses ini aman dijalankan ulang (idempoten).`
    );
    if (!ok) return;

    setPushingDb(true);
    setDbPushResult(null);
    try {
      const res = await pushLembagaSchemaAndSeed(
        gateToken,
        infraLembaga.id,
        infraDbUrl,
        infraDbToken
      );
      setDbPushResult(res);
      if (res.success) {
        toast.success("Skema & seed awal berhasil didorong ke Turso!");
      } else {
        toast.error(res.error || "Gagal push skema ke Turso.");
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Gagal push skema ke Turso.";
      setDbPushResult({ success: false, error: msg });
      toast.error(msg);
    } finally {
      setPushingDb(false);
    }
  };

  const handleTriggerDeployHook = async () => {
    const canUseSaved = Boolean(infraLembaga?.hasDeployHook && !clearDeployHook);
    if (!infraDeployHookUrl.trim() && !canUseSaved) {
      toast.error("Masukkan Vercel Deploy Hook URL terlebih dahulu.");
      return;
    }
    const ok = await showConfirm(
      "Trigger Deploy Vercel?",
      "Aplikasi pada project Vercel lembaga ini akan di-rebuild & re-deploy sekarang."
    );
    if (!ok) return;

    setTriggeringDeploy(true);
    setDeployResult(null);
    try {
      const res = await triggerLembagaDeployHook(
        gateToken,
        infraDeployHookUrl,
        infraLembaga?.id
      );
      setDeployResult(res);
      if (res.success) {
        toast.success("Deploy Vercel berhasil dipicu!");
      } else {
        toast.error(res.error || "Gagal memicu deploy hook.");
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Gagal memicu deploy hook.";
      setDeployResult({ success: false, error: msg });
      toast.error(msg);
    } finally {
      setTriggeringDeploy(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {/* Header */}
      <header className="border-b border-slate-800 bg-slate-900/80 backdrop-blur sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-white">Konsol Pemilik SaaS (Tersembunyi)</h1>
              <p className="text-xs text-slate-400">Login sebagai {adminName} • Manajemen RQ &amp; MDT</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={handleRefresh}
              className="border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800"
            >
              <RefreshCw className="w-4 h-4 mr-1.5" /> Refresh
            </Button>
            <Button
              variant="destructive"
              size="sm"
              onClick={handleSignOut}
              className="bg-rose-600/90 hover:bg-rose-600 text-white"
            >
              <LogOut className="w-4 h-4 mr-1.5" /> Keluar
            </Button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* Summary Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <Card className="bg-slate-900 border-slate-800">
            <CardContent className="p-4">
              <p className="text-xs text-slate-400">Total Lembaga</p>
              <p className="text-2xl font-bold text-white mt-1">{initialData.stats.totalLembaga}</p>
              <p className="text-xs text-emerald-400 mt-1">
                {initialData.stats.totalRq} RQ • {initialData.stats.totalMdt} MDT
              </p>
            </CardContent>
          </Card>
          <Card className="bg-slate-900 border-slate-800">
            <CardContent className="p-4">
              <p className="text-xs text-slate-400">Status Lisensi</p>
              <p className="text-2xl font-bold text-emerald-400 mt-1">{initialData.stats.aktifCount} Aktif</p>
              <p className="text-xs text-rose-400 mt-1">
                {initialData.stats.expiredCount} Kedaluwarsa
              </p>
            </CardContent>
          </Card>
          <Card className="bg-slate-900 border-slate-800">
            <CardContent className="p-4">
              <p className="text-xs text-slate-400">Model Pembelian</p>
              <p className="text-2xl font-bold text-white mt-1">
                {initialData.stats.lifetimeCount} / {initialData.stats.subscriptionCount}
              </p>
              <p className="text-xs text-slate-400 mt-1">Jual Putus / Bulanan</p>
            </CardContent>
          </Card>
          <Card className="bg-slate-900 border-slate-800">
            <CardContent className="p-4">
              <p className="text-xs text-slate-400">Total Omzet Lisensi</p>
              <p className="text-2xl font-bold text-amber-400 mt-1">
                {formatRp(initialData.stats.totalOmzet)}
              </p>
              <p className="text-xs text-slate-400 mt-1">
                {formatNominal(initialData.stats.totalSantri)} total santri
              </p>
            </CardContent>
          </Card>
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap gap-2 border-b border-slate-800 pb-3">
          <button
            onClick={() => setActiveTab("lembaga")}
            className={`px-4 py-2 rounded-lg text-sm font-medium flex items-center gap-2 transition-colors ${
              activeTab === "lembaga"
                ? "bg-emerald-600 text-white"
                : "bg-slate-900 text-slate-300 hover:bg-slate-800"
            }`}
          >
            <Building2 className="w-4 h-4" /> Daftar Lembaga &amp; Kunci Fitur
          </button>
          <button
            onClick={() => setActiveTab("admin")}
            className={`px-4 py-2 rounded-lg text-sm font-medium flex items-center gap-2 transition-colors ${
              activeTab === "admin"
                ? "bg-emerald-600 text-white"
                : "bg-slate-900 text-slate-300 hover:bg-slate-800"
            }`}
          >
            <Users className="w-4 h-4" /> Akun Admin ({initialData.adminList.length})
          </button>
          <button
            onClick={() => setActiveTab("riwayat")}
            className={`px-4 py-2 rounded-lg text-sm font-medium flex items-center gap-2 transition-colors ${
              activeTab === "riwayat"
                ? "bg-emerald-600 text-white"
                : "bg-slate-900 text-slate-300 hover:bg-slate-800"
            }`}
          >
            <Wallet className="w-4 h-4" /> Riwayat Langganan
          </button>
        </div>

        {/* TAB 1: LEMBAGA */}
        {activeTab === "lembaga" && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <Input
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Cari nama lembaga atau slug..."
                  className="w-64 bg-slate-900 border-slate-700 text-white"
                />
                <div className="flex rounded-lg overflow-hidden border border-slate-700">
                  {(["ALL", "RQ", "MDT"] as const).map((j) => (
                    <button
                      key={j}
                      onClick={() => setJenisFilter(j)}
                      className={`px-3 py-2 text-xs font-semibold ${
                        jenisFilter === j
                          ? "bg-emerald-600 text-white"
                          : "bg-slate-900 text-slate-300 hover:bg-slate-800"
                      }`}
                    >
                      {j === "ALL" ? "Semua" : j}
                    </button>
                  ))}
                </div>
                <select
                  value={statusFilter}
                  onChange={(e) =>
                    setStatusFilter(
                      e.target.value as "ALL" | "AKTIF" | "EXPIRED" | "NONAKTIF"
                    )
                  }
                  aria-label="Filter status lembaga"
                  className="h-9 px-3 rounded-lg bg-slate-900 border border-slate-700 text-xs font-semibold text-slate-200"
                >
                  <option value="ALL">Status: Semua</option>
                  <option value="AKTIF">Aktif</option>
                  <option value="EXPIRED">Kedaluwarsa</option>
                  <option value="NONAKTIF">Dinonaktifkan</option>
                </select>
              </div>
              <Button
                onClick={() => setShowCreateModal(true)}
                className="bg-emerald-600 hover:bg-emerald-500 text-white"
              >
                <Plus className="w-4 h-4 mr-1.5" /> Daftarkan Lembaga Baru
              </Button>
            </div>

            <div className="grid grid-cols-1 gap-4">
              {filteredLembaga.length === 0 ? (
                <Card className="bg-slate-900 border-slate-800">
                  <CardContent className="p-8 text-center text-slate-400">
                    Belum ada lembaga yang sesuai filter.
                  </CardContent>
                </Card>
              ) : (
                filteredLembaga.map((item) => (
                  <Card key={item.id} className="bg-slate-900 border-slate-800">
                    <CardContent className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="px-2 py-0.5 text-[11px] font-bold rounded bg-slate-800 text-emerald-400 border border-slate-700">
                            {item.jenisLembaga}
                          </span>
                          <h3 className="text-lg font-bold text-white">{item.namaCabang}</h3>
                          <span className="text-xs text-slate-400 font-mono">/l/{item.slug}</span>
                          {item.licenseValid ? (
                            <span className="px-2 py-0.5 text-[11px] font-semibold rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                              Aktif
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 text-[11px] font-semibold rounded-full bg-rose-500/20 text-rose-300 border border-rose-500/30">
                              {item.licenseReason === "inactive" ? "Dinonaktifkan" : "Kedaluwarsa"}
                            </span>
                          )}
                          <span className="px-2 py-0.5 text-[11px] font-semibold rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                            {item.tipeLisensi === "lifetime" ? "Jual Putus" : "Bulanan"}
                          </span>
                        </div>
                        <p className="text-xs text-slate-400">
                          {item.alamat || "Alamat belum diisi"} • {item.jumlahAdmin} Admin • {item.jumlahSantri} Santri • {item.jumlahGuru} Guru
                        </p>
                        <p className="text-xs text-slate-300">
                          Paket: <span className="font-semibold text-white">{item.paketNama || "-"}</span>
                          {item.tipeLisensi === "subscription" && (
                            <>
                              {" "}
                              • Berakhir:{" "}
                              <span className="font-semibold text-amber-300">
                                {item.tanggalBerakhirLangganan
                                  ? `${formatDateID(item.tanggalBerakhirLangganan)} ${formatTimeID(item.tanggalBerakhirLangganan)} WIB`
                                  : "-"}
                              </span>
                            </>
                          )}
                          {" "}
                          • Fitur Terkunci:{" "}
                          <span className={item.fiturTerkunci.length > 0 ? "text-amber-400 font-semibold" : "text-emerald-400 font-semibold"}>
                            {item.fiturTerkunci.length} fitur
                          </span>
                        </p>
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          {item.tipeLisensi === "subscription" && !item.dbUrl && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] rounded border bg-emerald-500/10 text-emerald-300 border-emerald-500/30">
                              <Globe className="w-3 h-3" /> SaaS Pusat (/l/{item.slug})
                            </span>
                          )}
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] rounded border ${
                              item.dbUrl
                                ? "bg-cyan-500/10 text-cyan-300 border-cyan-500/30"
                                : "bg-slate-800/80 text-slate-400 border-slate-700"
                            }`}
                          >
                            <Database className="w-3 h-3" />
                            {item.dbUrl ? "DB Turso Tersimpan" : "DB Pusat"}
                            {item.hasDbToken ? " + Token" : ""}
                          </span>
                          {item.githubUrl && /^https?:\/\//i.test(item.githubUrl) && (
                            <a
                              href={item.githubUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] rounded border bg-slate-800 text-slate-200 border-slate-700 hover:border-slate-500 hover:text-white transition-colors"
                            >
                              <GitBranch className="w-3 h-3" /> GitHub <ExternalLink className="w-2.5 h-2.5" />
                            </a>
                          )}
                          {item.deploymentUrl && /^https?:\/\//i.test(item.deploymentUrl) && (
                            <a
                              href={item.deploymentUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] rounded border bg-emerald-500/10 text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/20 transition-colors"
                            >
                              <Globe className="w-3 h-3" /> Web / Deploy <ExternalLink className="w-2.5 h-2.5" />
                            </a>
                          )}
                          {item.hasDeployHook && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] rounded border bg-violet-500/10 text-violet-300 border-violet-500/30">
                              <Rocket className="w-3 h-3" /> Deploy Hook Siap
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => openInfraModal(item)}
                          className="border-cyan-500/40 bg-cyan-500/10 text-cyan-300 hover:bg-cyan-500/20"
                        >
                          <Database className="w-3.5 h-3.5 mr-1.5" /> DB &amp; Infra
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => openLockModal(item)}
                          className="border-amber-500/40 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20"
                        >
                          <Lock className="w-3.5 h-3.5 mr-1.5" /> Kunci Fitur ({item.fiturTerkunci.length})
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => openLicenseModal(item)}
                          className="border-indigo-500/40 bg-indigo-500/10 text-indigo-300 hover:bg-indigo-500/20"
                        >
                          <CreditCard className="w-3.5 h-3.5 mr-1.5" /> Lisensi
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setLinksModalLembaga(item)}
                          className="border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700"
                        >
                          <Copy className="w-3.5 h-3.5 mr-1.5" /> Link Portal
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => openEditModal(item)}
                          className="border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700"
                        >
                          <Edit className="w-3.5 h-3.5 mr-1.5" /> Edit
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setDeleteLembagaTarget(item);
                            setDeleteConfirmSlug("");
                          }}
                          title="Hapus lembaga dummy / kosong"
                          className="border-rose-500/40 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                ))
              )}
            </div>
          </div>
        )}

        {/* TAB 2: ADMIN USERS */}
        {activeTab === "admin" && (
          <div className="space-y-4">
            <div className="flex justify-between items-center">
              <h2 className="text-base font-semibold text-white">Daftar Akun Admin Lembaga</h2>
              <Button
                onClick={() => {
                  setAdmLembagaId(initialData.lembagaList[0]?.id || "");
                  setShowAddAdminModal(true);
                }}
                className="bg-emerald-600 hover:bg-emerald-500 text-white"
              >
                <Plus className="w-4 h-4 mr-1.5" /> Tambah Admin
              </Button>
            </div>
            <Card className="bg-slate-900 border-slate-800 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-slate-800/70 text-slate-300 text-xs uppercase">
                    <tr>
                      <th className="px-4 py-3">Nama Admin</th>
                      <th className="px-4 py-3">Email / Login</th>
                      <th className="px-4 py-3">Lembaga</th>
                      <th className="px-4 py-3">Dibuat</th>
                      <th className="px-4 py-3 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800">
                    {initialData.adminList.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                          Belum ada akun admin lembaga.
                        </td>
                      </tr>
                    ) : (
                      initialData.adminList.map((adm) => (
                        <tr key={adm.id} className="hover:bg-slate-800/40">
                          <td className="px-4 py-3 font-medium text-white">{adm.name}</td>
                          <td className="px-4 py-3 font-mono text-xs text-slate-300">{adm.email}</td>
                          <td className="px-4 py-3 text-emerald-300">{adm.namaLembaga || "-"}</td>
                          <td className="px-4 py-3 text-slate-400 text-xs">
                            {formatDateID(adm.createdAt)} {formatTimeID(adm.createdAt)} WIB
                          </td>
                          <td className="px-4 py-3 text-right space-x-2">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setResetAdminTarget(adm);
                                setResetNewPass("");
                              }}
                              className="border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700"
                            >
                              <KeyRound className="w-3.5 h-3.5 mr-1" /> Reset Password
                            </Button>
                            <Button
                              size="sm"
                              variant="destructive"
                              onClick={() => handleDeleteAdmin(adm)}
                              disabled={busy}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </Button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </Card>
          </div>
        )}

        {/* TAB 3: RIWAYAT LANGGANAN */}
        {activeTab === "riwayat" && (
          <Card className="bg-slate-900 border-slate-800 overflow-hidden">
            <CardHeader>
              <CardTitle className="text-white text-base">Riwayat Pembelian &amp; Perpanjangan</CardTitle>
              <CardDescription className="text-slate-400">
                Rekap transaksi jual putus (lifetime) dan perpanjangan bulanan.
              </CardDescription>
            </CardHeader>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-800/70 text-slate-300 text-xs uppercase">
                  <tr>
                    <th className="px-4 py-3">Tanggal</th>
                    <th className="px-4 py-3">Lembaga</th>
                    <th className="px-4 py-3">Tipe</th>
                    <th className="px-4 py-3">Paket</th>
                    <th className="px-4 py-3">Periode</th>
                    <th className="px-4 py-3 text-right">Nominal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {initialData.riwayatList.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                        Belum ada riwayat transaksi.
                      </td>
                    </tr>
                  ) : (
                    initialData.riwayatList.map((r) => (
                      <tr key={r.id} className="hover:bg-slate-800/40">
                        <td className="px-4 py-3 text-xs text-slate-300">
                          {formatDateID(r.createdAt)} {formatTimeID(r.createdAt)} WIB
                        </td>
                        <td className="px-4 py-3 font-medium text-white">{r.namaLembaga || r.idCabang}</td>
                        <td className="px-4 py-3">
                          <span className="px-2 py-0.5 text-[11px] rounded bg-slate-800 text-indigo-300 border border-slate-700">
                            {r.tipeLisensi === "lifetime" ? "Jual Putus" : "Bulanan"}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-slate-300">{r.paketNama || "-"}</td>
                        <td className="px-4 py-3 text-xs text-slate-400">
                          {r.tipeLisensi === "lifetime"
                            ? "Selamanya"
                            : `${formatDateID(r.periodeMulai)} - ${formatDateID(r.periodeSelesai)}`}
                        </td>
                        <td className="px-4 py-3 text-right font-semibold text-emerald-400">
                          {formatRp(r.nominal)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        )}
      </main>

      {/* MODAL: DAFTARKAN LEMBAGA BARU */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <Card className="w-full max-w-2xl bg-slate-900 border-slate-700 text-slate-100 my-8">
            <CardHeader className="flex flex-row items-center justify-between border-b border-slate-800">
              <div>
                <CardTitle className="text-white">Daftarkan Lembaga Baru (RQ / MDT)</CardTitle>
                <CardDescription className="text-slate-400">
                  Isi identitas lembaga, paket lisensi, fitur terkunci, dan akun admin awal.
                </CardDescription>
              </div>
              <button onClick={() => setShowCreateModal(false)} className="text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </CardHeader>
            <CardContent className="pt-5">
              <form onSubmit={handleCreateLembaga} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label>Nama Lembaga</Label>
                    <Input
                      value={newNama}
                      onChange={(e) => {
                        const v = e.target.value;
                        setNewNama(v);
                        if (!newSlugTouched) setNewSlug(slugifyClient(v));
                      }}
                      placeholder="Contoh: MDT Al-Ikhlas"
                      className="bg-slate-950 border-slate-700 text-white"
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Slug URL Portal (/l/slug)</Label>
                    <Input
                      value={newSlug}
                      onChange={(e) => {
                        setNewSlugTouched(true);
                        setNewSlug(slugifyClient(e.target.value));
                      }}
                      placeholder="mdt-al-ikhlas"
                      className="bg-slate-950 border-slate-700 text-white font-mono"
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Jenis Lembaga</Label>
                    <select
                      value={newJenis}
                      onChange={(e) => setNewJenis(e.target.value === "MDT" ? "MDT" : "RQ")}
                      className="w-full h-10 px-3 rounded-md bg-slate-950 border border-slate-700 text-white text-sm"
                    >
                      <option value="RQ">Rumah Qur&apos;an (RQ)</option>
                      <option value="MDT">Madrasah Diniyah Takmiliyah (MDT)</option>
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Alamat</Label>
                    <Input
                      value={newAlamat}
                      onChange={(e) => setNewAlamat(e.target.value)}
                      placeholder="Kota / Alamat lengkap"
                      className="bg-slate-950 border-slate-700 text-white"
                    />
                  </div>
                </div>

                <div className="border-t border-slate-800 pt-4 grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="space-y-1.5">
                    <Label>Model Pembelian</Label>
                    <select
                      value={newTipeLisensi}
                      onChange={(e) =>
                        setNewTipeLisensi(e.target.value === "lifetime" ? "lifetime" : "subscription")
                      }
                      className="w-full h-10 px-3 rounded-md bg-slate-950 border border-slate-700 text-white text-sm"
                    >
                      <option value="subscription">Berlangganan Bulanan</option>
                      <option value="lifetime">Jual Putus (1x Beli / Lifetime)</option>
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Nama Paket</Label>
                    <Input
                      value={newPaketNama}
                      onChange={(e) => setNewPaketNama(e.target.value)}
                      className="bg-slate-950 border-slate-700 text-white"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Nominal Bayar (Rp)</Label>
                    <Input
                      value={newHargaStr}
                      onChange={(e) => setNewHargaStr(formatRibuanInput(e.target.value))}
                      placeholder="500.000"
                      className="bg-slate-950 border-slate-700 text-white"
                    />
                  </div>
                  {newTipeLisensi === "subscription" && (
                    <div className="sm:col-span-3 space-y-3 p-3.5 rounded-xl bg-slate-950/70 border border-slate-800">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <Label className="text-xs text-slate-300">Pengaturan Masa Langganan</Label>
                        <div className="inline-flex rounded-lg border border-slate-700 overflow-hidden text-xs">
                          <button
                            type="button"
                            onClick={() => setNewSubMode("template")}
                            className={`px-3 py-1 font-medium ${
                              newSubMode === "template"
                                ? "bg-emerald-600 text-white"
                                : "bg-slate-900 text-slate-300 hover:bg-slate-800"
                            }`}
                          >
                            Template Durasi
                          </button>
                          <button
                            type="button"
                            onClick={() => setNewSubMode("custom")}
                            className={`px-3 py-1 font-medium ${
                              newSubMode === "custom"
                                ? "bg-emerald-600 text-white"
                                : "bg-slate-900 text-slate-300 hover:bg-slate-800"
                            }`}
                          >
                            Dari Tanggal s/d Tanggal
                          </button>
                        </div>
                      </div>

                      {newSubMode === "template" ? (
                        <div className="flex flex-wrap items-center gap-2">
                          {[1, 2, 3, 6, 12].map((m) => (
                            <Button
                              key={m}
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => setNewDurasiBulan(m)}
                              className={`text-xs ${
                                newDurasiBulan === m
                                  ? "border-emerald-500 bg-emerald-500/20 text-emerald-300"
                                  : "border-slate-700 bg-slate-900 text-slate-300"
                              }`}
                            >
                              {m} Bulan
                            </Button>
                          ))}
                          <div className="flex items-center gap-1.5 ml-auto">
                            <span className="text-xs text-slate-400">Custom:</span>
                            <Input
                              type="number"
                              min={1}
                              max={60}
                              value={newDurasiBulan}
                              onChange={(e) => setNewDurasiBulan(Math.max(1, Number(e.target.value) || 1))}
                              className="w-20 h-8 bg-slate-900 border-slate-700 text-white text-xs"
                            />
                            <span className="text-xs text-slate-400">bln</span>
                          </div>
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div className="space-y-1">
                            <Label className="text-xs text-slate-400">Dari Tanggal</Label>
                            <Input
                              type="date"
                              value={newSubStartDate}
                              onChange={(e) => setNewSubStartDate(e.target.value)}
                              className="bg-slate-900 border-slate-700 text-white text-xs"
                              required
                            />
                          </div>
                          <div className="space-y-1">
                            <Label className="text-xs text-slate-400">Sampai Tanggal</Label>
                            <Input
                              type="date"
                              value={newSubEndDate}
                              onChange={(e) => setNewSubEndDate(e.target.value)}
                              className="bg-slate-900 border-slate-700 text-white text-xs"
                              required
                            />
                          </div>
                          <p className="sm:col-span-2 text-[11px] text-emerald-300">
                            Periode aktif (WIB): {formatYmdToId(newSubStartDate)} s/d {formatYmdToId(newSubEndDate)} (23:59 WIB)
                          </p>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <div className="border-t border-slate-800 pt-4 space-y-2">
                  <Label>Preset Kunci Fitur Awal</Label>
                  <div className="flex flex-wrap gap-2">
                    {PACKAGE_PRESETS.map((preset) => (
                      <Button
                        key={preset.id}
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setNewLockedFeatures([...preset.lockedFeatures]);
                          setNewPaketNama(preset.label);
                        }}
                        className="border-slate-700 bg-slate-950 text-slate-200 hover:bg-slate-800 text-xs"
                      >
                        {preset.label} ({preset.lockedFeatures.length} terkunci)
                      </Button>
                    ))}
                  </div>
                </div>

                <div className="border-t border-slate-800 pt-4 grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="space-y-1.5">
                    <Label>Nama Admin Awal (Opsional)</Label>
                    <Input
                      value={newAdminName}
                      onChange={(e) => setNewAdminName(e.target.value)}
                      placeholder="Admin MDT"
                      className="bg-slate-950 border-slate-700 text-white"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Username / Email Login</Label>
                    <Input
                      value={newAdminUsername}
                      onChange={(e) => setNewAdminUsername(e.target.value)}
                      placeholder="admin_mdt"
                      className="bg-slate-950 border-slate-700 text-white"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Password Admin (Min 6)</Label>
                    <Input
                      type="password"
                      value={newAdminPassword}
                      onChange={(e) => setNewAdminPassword(e.target.value)}
                      className="bg-slate-950 border-slate-700 text-white"
                    />
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <Button type="button" variant="ghost" onClick={() => setShowCreateModal(false)}>
                    Batal
                  </Button>
                  <Button type="submit" disabled={busy} className="bg-emerald-600 hover:bg-emerald-500">
                    Simpan &amp; Aktifkan
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      )}

      {/* MODAL: KUNCI FITUR CHECKLIST */}
      {lockingLembaga && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <Card className="w-full max-w-4xl bg-slate-900 border-slate-700 text-slate-100 my-8 max-h-[90vh] flex flex-col">
            <CardHeader className="flex flex-row items-center justify-between border-b border-slate-800 shrink-0">
              <div>
                <CardTitle className="text-white">
                  Kunci Akses Fitur — {lockingLembaga.namaCabang}
                </CardTitle>
                <CardDescription className="text-slate-400">
                  Centang fitur yang ingin DIKUNCI (akan bergembok 🔒 di Sidebar dan diblokir aksesnya).
                </CardDescription>
              </div>
              <button onClick={() => setLockingLembaga(null)} className="text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </CardHeader>
            <CardContent className="p-5 overflow-y-auto space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-950 p-3 rounded-lg border border-slate-800">
                <div className="flex flex-wrap gap-2">
                  {PACKAGE_PRESETS.map((p) => (
                    <Button
                      key={p.id}
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setSelectedLocked([...p.lockedFeatures]);
                        setLockPaketNama(p.label);
                      }}
                      className="border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800 text-xs"
                    >
                      {p.label}
                    </Button>
                  ))}
                </div>
                <div className="text-xs text-amber-300 font-semibold">
                  {selectedLocked.length} / {FEATURE_REGISTRY.length} fitur dikunci
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {FEATURE_GROUPS_ORDER.map((groupName) => {
                  const items = FEATURE_REGISTRY.filter((f) => f.group === groupName);
                  return (
                    <div key={groupName} className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                        {groupName}
                      </h4>
                      <div className="space-y-2">
                        {items.map((feat) => {
                          const isLocked = selectedLocked.includes(feat.key);
                          return (
                            <label
                              key={feat.key}
                              className={`flex items-start gap-2.5 p-2 rounded-lg border cursor-pointer transition-colors ${
                                isLocked
                                  ? "bg-rose-500/10 border-rose-500/30"
                                  : "bg-slate-900/60 border-slate-800 hover:border-slate-700"
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={isLocked}
                                onChange={() => toggleFeatureLock(feat.key)}
                                className="mt-1 rounded border-slate-600"
                              />
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-1.5 text-sm font-medium text-white">
                                  {isLocked ? (
                                    <Lock className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                                  ) : (
                                    <Unlock className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                                  )}
                                  <span>{feat.label}</span>
                                </div>
                                <p className="text-[11px] text-slate-400">{feat.description}</p>
                              </div>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </CardContent>
            <div className="p-4 border-t border-slate-800 flex justify-end gap-2 shrink-0">
              <Button variant="ghost" onClick={() => setLockingLembaga(null)}>
                Batal
              </Button>
              <Button onClick={handleSaveFitur} disabled={busy} className="bg-emerald-600 hover:bg-emerald-500">
                <CheckCircle2 className="w-4 h-4 mr-1.5" /> Simpan Kunci Fitur
              </Button>
            </div>
          </Card>
        </div>
      )}

      {/* MODAL: LISENSI & PERPANJANGAN */}
      {licenseLembaga && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <Card className="w-full max-w-md bg-slate-900 border-slate-700 text-slate-100">
            <CardHeader className="flex flex-row items-center justify-between border-b border-slate-800">
              <CardTitle className="text-white text-base">
                Lisensi — {licenseLembaga.namaCabang}
              </CardTitle>
              <button onClick={() => setLicenseLembaga(null)} className="text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </CardHeader>
            <CardContent className="pt-4">
              <form onSubmit={handleSaveLisensi} className="space-y-4">
                <div className="space-y-1.5">
                  <Label>Tipe Pembelian</Label>
                  <select
                    value={licTipe}
                    onChange={(e) =>
                      setLicTipe(e.target.value === "lifetime" ? "lifetime" : "subscription")
                    }
                    className="w-full h-10 px-3 rounded-md bg-slate-950 border border-slate-700 text-white text-sm"
                  >
                    <option value="subscription">Berlangganan Bulanan</option>
                    <option value="lifetime">Jual Putus (Lifetime)</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label>Nama Paket</Label>
                  <Input
                    value={licPaket}
                    onChange={(e) => setLicPaket(e.target.value)}
                    className="bg-slate-950 border-slate-700 text-white"
                  />
                </div>
                {licTipe === "subscription" && (
                  <div className="space-y-3 p-3 rounded-xl bg-slate-950/70 border border-slate-800">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Label className="text-xs text-slate-300">Periode Perpanjangan</Label>
                      <div className="inline-flex rounded-lg border border-slate-700 overflow-hidden text-[11px]">
                        <button
                          type="button"
                          onClick={() => setLicMode("template")}
                          className={`px-2.5 py-1 font-medium ${
                            licMode === "template"
                              ? "bg-indigo-600 text-white"
                              : "bg-slate-900 text-slate-300 hover:bg-slate-800"
                          }`}
                        >
                          Template Durasi
                        </button>
                        <button
                          type="button"
                          onClick={() => setLicMode("custom")}
                          className={`px-2.5 py-1 font-medium ${
                            licMode === "custom"
                              ? "bg-indigo-600 text-white"
                              : "bg-slate-900 text-slate-300 hover:bg-slate-800"
                          }`}
                        >
                          Dari Tanggal s/d Tanggal
                        </button>
                      </div>
                    </div>

                    {licMode === "template" ? (
                      <div className="space-y-2">
                        <div className="flex flex-wrap gap-1.5">
                          {[1, 2, 3, 6, 12].map((m) => (
                            <Button
                              key={m}
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => setLicTambahBulan(m)}
                              className={`h-7 px-2.5 text-xs ${
                                licTambahBulan === m
                                  ? "border-indigo-500 bg-indigo-500/20 text-indigo-300"
                                  : "border-slate-700 bg-slate-900 text-slate-300"
                              }`}
                            >
                              +{m} Bulan
                            </Button>
                          ))}
                        </div>
                        <div className="flex items-center gap-2">
                          <Label className="text-xs text-slate-400 shrink-0">Tambah (Bulan):</Label>
                          <Input
                            type="number"
                            min={1}
                            max={60}
                            value={licTambahBulan}
                            onChange={(e) => setLicTambahBulan(Math.max(1, Number(e.target.value) || 1))}
                            className="bg-slate-900 border-slate-700 text-white h-8 text-xs"
                          />
                        </div>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div className="space-y-1">
                          <Label className="text-[11px] text-slate-400">Dari Tanggal</Label>
                          <Input
                            type="date"
                            value={licStartDate}
                            onChange={(e) => setLicStartDate(e.target.value)}
                            className="bg-slate-900 border-slate-700 text-white h-8 text-xs"
                            required
                          />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-[11px] text-slate-400">Sampai Tanggal</Label>
                          <Input
                            type="date"
                            value={licEndDate}
                            onChange={(e) => setLicEndDate(e.target.value)}
                            className="bg-slate-900 border-slate-700 text-white h-8 text-xs"
                            required
                          />
                        </div>
                        <p className="sm:col-span-2 text-[11px] text-indigo-300">
                          Berlaku (WIB): {formatYmdToId(licStartDate)} s/d {formatYmdToId(licEndDate)} (23:59 WIB)
                        </p>
                      </div>
                    )}
                  </div>
                )}
                <div className="space-y-1.5">
                  <Label>Nominal Pembayaran (Rp)</Label>
                  <Input
                    value={licNominalStr}
                    onChange={(e) => setLicNominalStr(formatRibuanInput(e.target.value))}
                    placeholder="250.000"
                    className="bg-slate-950 border-slate-700 text-white"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Catatan Transaksi</Label>
                  <Input
                    value={licCatatan}
                    onChange={(e) => setLicCatatan(e.target.value)}
                    placeholder="Transfer BSI / Cash"
                    className="bg-slate-950 border-slate-700 text-white"
                  />
                </div>
                {!licenseLembaga.isAktif && (
                  <label className="flex items-center gap-2 text-xs text-amber-300 cursor-pointer p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/30">
                    <input
                      type="checkbox"
                      checked={licAktifkanLembaga}
                      onChange={(e) => setLicAktifkanLembaga(e.target.checked)}
                    />
                    <span>Aktifkan kembali lembaga (lepas status suspend)</span>
                  </label>
                )}
                <div className="flex justify-end gap-2 pt-2">
                  <Button type="button" variant="ghost" onClick={() => setLicenseLembaga(null)}>
                    Batal
                  </Button>
                  <Button type="submit" disabled={busy} className="bg-emerald-600 hover:bg-emerald-500">
                    Simpan &amp; Catat Transaksi
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      )}

      {/* MODAL: EDIT LEMBAGA */}
      {editingLembaga && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <Card className="w-full max-w-md bg-slate-900 border-slate-700 text-slate-100">
            <CardHeader className="flex flex-row items-center justify-between border-b border-slate-800">
              <CardTitle className="text-white text-base">Edit Lembaga</CardTitle>
              <button onClick={() => setEditingLembaga(null)} className="text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </CardHeader>
            <CardContent className="pt-4">
              <form onSubmit={handleSaveEditInfo} className="space-y-4">
                <div className="space-y-1.5">
                  <Label>Nama Lembaga</Label>
                  <Input
                    value={editNama}
                    onChange={(e) => setEditNama(e.target.value)}
                    className="bg-slate-950 border-slate-700 text-white"
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Slug URL</Label>
                  <Input
                    value={editSlug}
                    onChange={(e) => setEditSlug(slugifyClient(e.target.value))}
                    className="bg-slate-950 border-slate-700 text-white font-mono"
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Jenis Lembaga</Label>
                  <select
                    value={editJenis}
                    onChange={(e) => setEditJenis(e.target.value === "MDT" ? "MDT" : "RQ")}
                    className="w-full h-10 px-3 rounded-md bg-slate-950 border border-slate-700 text-white text-sm"
                  >
                    <option value="RQ">Rumah Qur&apos;an (RQ)</option>
                    <option value="MDT">MDT</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label>Alamat</Label>
                  <Input
                    value={editAlamat}
                    onChange={(e) => setEditAlamat(e.target.value)}
                    className="bg-slate-950 border-slate-700 text-white"
                  />
                </div>
                <label className="flex items-center gap-2 text-sm text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editAktif}
                    onChange={(e) => setEditAktif(e.target.checked)}
                  />
                  <span>Lembaga Aktif (tidak di-suspend)</span>
                </label>
                <div className="flex justify-end gap-2 pt-2">
                  <Button type="button" variant="ghost" onClick={() => setEditingLembaga(null)}>
                    Batal
                  </Button>
                  <Button type="submit" disabled={busy} className="bg-emerald-600 hover:bg-emerald-500">
                    Simpan Perubahan
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      )}

      {/* MODAL: LINK PORTAL LEMBAGA */}
      {linksModalLembaga && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <Card className="w-full max-w-lg bg-slate-900 border-slate-700 text-slate-100">
            <CardHeader className="flex flex-row items-center justify-between border-b border-slate-800">
              <CardTitle className="text-white text-base">
                Tautan Portal — {linksModalLembaga.namaCabang}
              </CardTitle>
              <button onClick={() => setLinksModalLembaga(null)} className="text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </CardHeader>
            <CardContent className="pt-4 space-y-2.5">
              {[
                { label: "Halaman Depan", path: `/l/${linksModalLembaga.slug}` },
                { label: "Login Pengurus / Admin", path: `/l/${linksModalLembaga.slug}/login` },
                { label: "Form PSB", path: `/l/${linksModalLembaga.slug}/psb` },
                { label: "Portal Orang Tua", path: `/l/${linksModalLembaga.slug}/portal-ortu` },
                { label: "Portal Guru", path: `/l/${linksModalLembaga.slug}/portal-guru` },
                { label: "Portal Privat", path: `/l/${linksModalLembaga.slug}/portal-privat` },
                { label: "Akses Mesin Kiosk", path: `/l/${linksModalLembaga.slug}/akses-absen` },
              ].map((link) => (
                <div
                  key={link.path}
                  className="flex items-center justify-between p-2.5 rounded-lg bg-slate-950 border border-slate-800"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-white">{link.label}</p>
                    <p className="text-xs font-mono text-emerald-400 truncate">{link.path}</p>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => copyToClipboard(link.path, link.label)}
                    className="border-slate-700 bg-slate-900 text-slate-200 shrink-0"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </Button>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}

      {/* MODAL: TAMBAH ADMIN */}
      {showAddAdminModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <Card className="w-full max-w-md bg-slate-900 border-slate-700 text-slate-100">
            <CardHeader className="flex flex-row items-center justify-between border-b border-slate-800">
              <CardTitle className="text-white text-base">Tambah Akun Admin Lembaga</CardTitle>
              <button onClick={() => setShowAddAdminModal(false)} className="text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </CardHeader>
            <CardContent className="pt-4">
              <form onSubmit={handleAddAdmin} className="space-y-4">
                <div className="space-y-1.5">
                  <Label>Pilih Lembaga</Label>
                  <select
                    value={admLembagaId}
                    onChange={(e) => setAdmLembagaId(e.target.value)}
                    className="w-full h-10 px-3 rounded-md bg-slate-950 border border-slate-700 text-white text-sm"
                    required
                  >
                    {initialData.lembagaList.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.namaCabang} ({l.jenisLembaga})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label>Nama Lengkap Admin</Label>
                  <Input
                    value={admName}
                    onChange={(e) => setAdmName(e.target.value)}
                    placeholder="Admin Utama"
                    className="bg-slate-950 border-slate-700 text-white"
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Username / Email</Label>
                  <Input
                    value={admUsername}
                    onChange={(e) => setAdmUsername(e.target.value)}
                    placeholder="admin_ikhlas"
                    className="bg-slate-950 border-slate-700 text-white"
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Password (Min 6 Karakter)</Label>
                  <Input
                    type="password"
                    value={admPassword}
                    onChange={(e) => setAdmPassword(e.target.value)}
                    className="bg-slate-950 border-slate-700 text-white"
                    required
                  />
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <Button type="button" variant="ghost" onClick={() => setShowAddAdminModal(false)}>
                    Batal
                  </Button>
                  <Button type="submit" disabled={busy} className="bg-emerald-600 hover:bg-emerald-500">
                    Buat Akun
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      )}

      {/* MODAL: RESET PASSWORD ADMIN */}
      {resetAdminTarget && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <Card className="w-full max-w-sm bg-slate-900 border-slate-700 text-slate-100">
            <CardHeader className="flex flex-row items-center justify-between border-b border-slate-800">
              <CardTitle className="text-white text-base">Reset Password Admin</CardTitle>
              <button onClick={() => setResetAdminTarget(null)} className="text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </CardHeader>
            <CardContent className="pt-4">
              <form onSubmit={handleResetPassword} className="space-y-4">
                <p className="text-xs text-slate-400">
                  Target: <span className="text-white font-semibold">{resetAdminTarget.email}</span>
                </p>
                <div className="space-y-1.5">
                  <Label>Password Baru (Min 6 Karakter)</Label>
                  <Input
                    type="password"
                    value={resetNewPass}
                    onChange={(e) => setResetNewPass(e.target.value)}
                    className="bg-slate-950 border-slate-700 text-white"
                    required
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <Button type="button" variant="ghost" onClick={() => setResetAdminTarget(null)}>
                    Batal
                  </Button>
                  <Button type="submit" disabled={busy} className="bg-emerald-600 hover:bg-emerald-500">
                    Reset Password
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      )}

      {/* MODAL: DB, TOKEN, GITHUB & INFRASTRUKTUR PER LEMBAGA */}
      {infraLembaga && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <Card className="w-full max-w-2xl bg-slate-900 border-slate-700 text-slate-100 my-8">
            <CardHeader className="flex flex-row items-center justify-between border-b border-slate-800">
              <div>
                <CardTitle className="text-white text-base flex items-center gap-2">
                  <Database className="w-4 h-4 text-cyan-400" />
                  Database, GitHub &amp; Infrastruktur — {infraLembaga.namaCabang}
                </CardTitle>
                <CardDescription className="text-slate-400">
                  Simpan kredensial database (Turso/LibSQL), link repository GitHub, dan kebutuhan teknis per akun lembaga. Token DB dienkripsi AES-256-GCM.
                </CardDescription>
              </div>
              <button onClick={() => setInfraLembaga(null)} className="text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </CardHeader>
            <CardContent className="pt-5">
              <form onSubmit={handleSaveInfra} className="space-y-4">
                <div
                  className={`p-3 rounded-xl border text-xs ${
                    infraLembaga.tipeLisensi === "subscription"
                      ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-200"
                      : "bg-indigo-500/10 border-indigo-500/30 text-indigo-200"
                  }`}
                >
                  {infraLembaga.tipeLisensi === "subscription" ? (
                    <>
                      <strong>Mode Berlangganan (SaaS Pusat):</strong> Lembaga ini memakai server &amp; database utama di{" "}
                      <span className="font-mono">/l/{infraLembaga.slug}</span>. Anda <strong>tidak wajib</strong> mengatur Turso atau Repo GitHub terpisah kecuali ingin memindahkannya ke server mandiri.
                    </>
                  ) : (
                    <>
                      <strong>Mode Jual Putus (Dedicated):</strong> Urutan setup mandiri: (1) Isi Link &amp; Token Turso lalu klik <em>Push Skema &amp; Seed Turso</em>, (2) Isi Link/Nama Repo GitHub lalu klik <em>Push Kode</em> atau <em>Buat dari Template</em>, (3) Hubungkan repo di Vercel beserta Env &amp; Deploy Hook.
                    </>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label>Link Database Lengkap (Turso / LibSQL URL)</Label>
                  <div className="flex gap-2">
                    <Input
                      value={infraDbUrl}
                      onChange={(e) => setInfraDbUrl(e.target.value)}
                      placeholder="libsql://nama-database-user.turso.io"
                      className="bg-slate-950 border-slate-700 text-white font-mono text-xs"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => copyRawText(infraDbUrl, "Link Database")}
                      className="border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700 shrink-0"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Label>Token Database (Auth Token)</Label>
                    {infraLembaga.hasDbToken && (
                      <span
                        className={`text-[11px] font-medium ${
                          infraLembaga.dbTokenDecryptError ? "text-rose-400" : "text-emerald-400"
                        }`}
                      >
                        {infraLembaga.dbTokenDecryptError
                          ? "Gagal dekripsi — masukkan token baru"
                          : "Token tersimpan terenkripsi"}
                      </span>
                    )}
                  </div>
                  <div className="flex gap-2">
                    <div className="relative flex-1">
                      <Input
                        type={showInfraToken ? "text" : "password"}
                        value={infraDbToken}
                        disabled={clearDbToken}
                        onChange={(e) => setInfraDbToken(e.target.value)}
                        placeholder={
                          infraLembaga.hasDbToken
                            ? "Kosongkan untuk tetap pakai token tersimpan"
                            : "eyJhbGciOiJFZERTQSIsInR5cCI6IkpXVCJ9..."
                        }
                        className="bg-slate-950 border-slate-700 text-white font-mono text-xs pr-10 disabled:opacity-50"
                      />
                      <button
                        type="button"
                        onClick={() => setShowInfraToken((prev) => !prev)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                        title={showInfraToken ? "Sembunyikan token" : "Lihat token"}
                      >
                        {showInfraToken ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                  {infraLembaga.hasDbToken && (
                    <label className="inline-flex items-center gap-1.5 text-[11px] text-rose-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={clearDbToken}
                        onChange={(e) => {
                          setClearDbToken(e.target.checked);
                          if (e.target.checked) setInfraDbToken("");
                        }}
                      />
                      Hapus token DB tersimpan saat menyimpan
                    </label>
                  )}
                </div>

                {/* Test Connection & Push Schema Panel */}
                <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-semibold text-slate-200">Koneksi &amp; Provisioning Database Turso</p>
                      <p className="text-[11px] text-slate-400">
                        Uji koneksi langsung, atau dorong seluruh skema tabel + seed awal &amp; admin lembaga ke Turso.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={testingDb || pushingDb || !infraDbUrl.trim()}
                        onClick={handleTestDbConnection}
                        className="border-cyan-500/40 bg-cyan-500/10 text-cyan-300 hover:bg-cyan-500/20"
                      >
                        {testingDb ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" /> Menguji...
                          </>
                        ) : (
                          <>
                            <RefreshCw className="w-3.5 h-3.5 mr-1.5" /> Uji Koneksi DB
                          </>
                        )}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={pushingDb || testingDb || !infraDbUrl.trim()}
                        onClick={handlePushSchemaAndSeed}
                        className="border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20"
                      >
                        {pushingDb ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" /> Pushing...
                          </>
                        ) : (
                          <>
                            <UploadCloud className="w-3.5 h-3.5 mr-1.5" /> Push Skema &amp; Seed Turso
                          </>
                        )}
                      </Button>
                    </div>
                  </div>
                  {dbTestResult && (
                    <div
                      className={`p-2.5 rounded-lg text-xs border ${
                        dbTestResult.success
                          ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
                          : "bg-rose-500/10 border-rose-500/30 text-rose-300"
                      }`}
                    >
                      {dbTestResult.success ? (
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                          <span className="font-semibold">
                            Terhubung ({dbTestResult.latencyMs} ms)
                          </span>
                          <span>Total Tabel: {dbTestResult.tableCount ?? 0}</span>
                          <span>
                            Santri: {dbTestResult.santriCount === null ? "Belum ada tabel" : dbTestResult.santriCount}
                          </span>
                          <span>
                            Guru: {dbTestResult.guruCount === null ? "Belum ada tabel" : dbTestResult.guruCount}
                          </span>
                        </div>
                      ) : (
                        <span>Gagal terhubung: {dbTestResult.error}</span>
                      )}
                    </div>
                  )}
                  {dbPushResult && (
                    <div
                      className={`p-2.5 rounded-lg text-xs border ${
                        dbPushResult.success
                          ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
                          : "bg-rose-500/10 border-rose-500/30 text-rose-300"
                      }`}
                    >
                      {dbPushResult.success ? (
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                          <span className="font-semibold">
                            Push Berhasil ({dbPushResult.durationMs} ms)
                          </span>
                          <span>Tabel Dicek: {dbPushResult.tablesChecked ?? 0}</span>
                          <span>Kolom Baru: {dbPushResult.columnsAdded ?? 0}</span>
                          <span>Index: {dbPushResult.indexesApplied ?? 0}</span>
                          <span>Admin Disinkron: {dbPushResult.adminsSynced ?? 0}</span>
                        </div>
                      ) : (
                        <span>Gagal push skema: {dbPushResult.error}</span>
                      )}
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label>Link Repository GitHub</Label>
                    <div className="flex gap-2">
                      <Input
                        value={infraGithubUrl}
                        onChange={(e) => setInfraGithubUrl(e.target.value)}
                        placeholder="https://github.com/username/repo-lembaga"
                        className="bg-slate-950 border-slate-700 text-white text-xs"
                      />
                      {/^https?:\/\//i.test(infraGithubUrl.trim()) && (
                        <a
                          href={infraGithubUrl.trim()}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center justify-center px-2.5 rounded-md border border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700 shrink-0"
                          title="Buka Repository GitHub"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label>Link Deployment / Vercel / Domain</Label>
                    <div className="flex gap-2">
                      <Input
                        value={infraDeploymentUrl}
                        onChange={(e) => setInfraDeploymentUrl(e.target.value)}
                        placeholder="https://rq-alhidayah.vercel.app"
                        className="bg-slate-950 border-slate-700 text-white text-xs"
                      />
                      {/^https?:\/\//i.test(infraDeploymentUrl.trim()) && (
                        <a
                          href={infraDeploymentUrl.trim()}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center justify-center px-2.5 rounded-md border border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700 shrink-0"
                          title="Buka Link Deployment"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </div>
                  </div>
                </div>

                {/* GitHub Provisioning Panel */}
                <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                        <GitBranch className="w-3.5 h-3.5 text-slate-300" /> Provisioning &amp; Push Repository GitHub
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {initialData.githubEnv.hasEnvToken
                          ? "GITHUB_TOKEN di .env terdeteksi. Siap push ke repo kosong atau buat dari template."
                          : "GITHUB_TOKEN belum ada di .env — masukkan token sementara di bawah atau setel di .env."}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={pushingGithub || creatingGithubTemplate || !infraGithubUrl.trim()}
                        onClick={handlePushCodeToGithub}
                        className="border-sky-500/40 bg-sky-500/10 text-sky-300 hover:bg-sky-500/20"
                      >
                        {pushingGithub ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" /> Pushing...
                          </>
                        ) : (
                          <>
                            <UploadCloud className="w-3.5 h-3.5 mr-1.5" /> Push Kode ke Repo Ini
                          </>
                        )}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={
                          creatingGithubTemplate ||
                          pushingGithub ||
                          !infraGithubUrl.trim() ||
                          !ghMasterRepo.trim()
                        }
                        onClick={handleCreateGithubFromTemplate}
                        className="border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20"
                      >
                        {creatingGithubTemplate ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" /> Membuat...
                          </>
                        ) : (
                          <>
                            <Plus className="w-3.5 h-3.5 mr-1.5" /> Buat dari Template
                          </>
                        )}
                      </Button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <div className="space-y-1">
                      <Label className="text-[11px] text-slate-400">Sumber Kode Push</Label>
                      <select
                        value={ghSourceMode}
                        onChange={(e) =>
                          setGhSourceMode(e.target.value === "github_master" ? "github_master" : "local")
                        }
                        className="w-full h-8 px-2.5 rounded-md bg-slate-900 border border-slate-700 text-white text-xs"
                      >
                        {initialData.githubEnv.canUseLocalSource && (
                          <option value="local">Proyek Lokal (Server Ini)</option>
                        )}
                        <option value="github_master">Repo Master GitHub (owner/repo)</option>
                      </select>
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[11px] text-slate-400">Branch Tujuan Push</Label>
                      <Input
                        value={ghTargetBranch}
                        onChange={(e) => setGhTargetBranch(e.target.value)}
                        placeholder="main"
                        className="h-8 bg-slate-900 border-slate-700 text-white text-xs font-mono"
                      />
                    </div>
                    <div className="sm:col-span-2 space-y-1">
                      <Label className="text-[11px] text-slate-400">
                        {ghSourceMode === "github_master"
                          ? "Repo Master Sumber & Template (wajib format owner/repo — BUKAN repo tujuan)"
                          : "Repo Master Template (opsional — HANYA diisi jika memakai tombol \"Buat dari Template\")"}
                      </Label>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <Input
                          value={ghMasterRepo}
                          onChange={(e) => setGhMasterRepo(e.target.value)}
                          placeholder="Kosongkan jika Push dari Proyek Lokal"
                          className="h-8 bg-slate-900 border-slate-700 text-white text-xs font-mono"
                        />
                        {ghSourceMode === "github_master" && (
                          <Input
                            value={ghMasterBranch}
                            onChange={(e) => setGhMasterBranch(e.target.value)}
                            placeholder="Branch master (main)"
                            className="h-8 bg-slate-900 border-slate-700 text-white text-xs font-mono"
                          />
                        )}
                      </div>
                    </div>
                    <div className="sm:col-span-2 flex flex-wrap items-center gap-3">
                      <div className="relative flex-1 min-w-[200px]">
                        <Input
                          type={showGhToken ? "text" : "password"}
                          value={ghTokenOverride}
                          onChange={(e) => setGhTokenOverride(e.target.value)}
                          placeholder={
                            initialData.githubEnv.hasEnvToken
                              ? "Token GitHub (opsional, sudah ada di .env)"
                              : "Paste GitHub PAT (ghp_... / github_pat_...)"
                          }
                          className="h-8 bg-slate-900 border-slate-700 text-white text-xs font-mono pr-9"
                        />
                        <button
                          type="button"
                          onClick={() => setShowGhToken((prev) => !prev)}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                          title={showGhToken ? "Sembunyikan token" : "Lihat token"}
                        >
                          {showGhToken ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                      <label className="inline-flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={ghPrivateRepo}
                          onChange={(e) => setGhPrivateRepo(e.target.checked)}
                          className="rounded border-slate-600 bg-slate-900"
                        />
                        Repo Private
                      </label>
                    </div>
                  </div>

                  {githubResult && (
                    <div
                      className={`p-2.5 rounded-lg text-xs border ${
                        githubResult.success
                          ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
                          : "bg-rose-500/10 border-rose-500/30 text-rose-300"
                      }`}
                    >
                      {githubResult.message}
                    </div>
                  )}
                </div>

                {/* Vercel Deploy Hook */}
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Label>Vercel Deploy Hook URL (Trigger Rebuild / Re-deploy Langsung)</Label>
                    {infraLembaga.hasDeployHook && (
                      <span
                        className={`text-[11px] font-medium ${
                          infraLembaga.deployHookDecryptError ? "text-rose-400" : "text-violet-300"
                        }`}
                      >
                        {infraLembaga.deployHookDecryptError
                          ? "Gagal dekripsi — masukkan URL baru"
                          : "Deploy Hook tersimpan terenkripsi"}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap sm:flex-nowrap gap-2">
                    <div className="relative flex-1 min-w-[200px]">
                      <Input
                        type={showDeployHook ? "text" : "password"}
                        value={infraDeployHookUrl}
                        disabled={clearDeployHook}
                        onChange={(e) => setInfraDeployHookUrl(e.target.value)}
                        placeholder={
                          infraLembaga.hasDeployHook
                            ? "Kosongkan untuk tetap pakai URL tersimpan"
                            : "https://api.vercel.com/v1/integrations/deploy/prj_.../..."
                        }
                        className="bg-slate-950 border-slate-700 text-white font-mono text-xs pr-10 disabled:opacity-50"
                      />
                      <button
                        type="button"
                        onClick={() => setShowDeployHook((prev) => !prev)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                        title={showDeployHook ? "Sembunyikan URL" : "Lihat URL"}
                      >
                        {showDeployHook ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      disabled={
                        triggeringDeploy ||
                        (!infraDeployHookUrl.trim() &&
                          !(infraLembaga.hasDeployHook && !clearDeployHook))
                      }
                      onClick={handleTriggerDeployHook}
                      className="border-violet-500/40 bg-violet-500/10 text-violet-300 hover:bg-violet-500/20 shrink-0"
                    >
                      {triggeringDeploy ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" /> Memicu...
                        </>
                      ) : (
                        <>
                          <Rocket className="w-3.5 h-3.5 mr-1.5" /> Trigger Deploy
                        </>
                      )}
                    </Button>
                  </div>
                  {infraLembaga.hasDeployHook && (
                    <label className="inline-flex items-center gap-1.5 text-[11px] text-rose-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={clearDeployHook}
                        onChange={(e) => {
                          setClearDeployHook(e.target.checked);
                          if (e.target.checked) setInfraDeployHookUrl("");
                        }}
                      />
                      Hapus Deploy Hook tersimpan saat menyimpan
                    </label>
                  )}
                  {deployResult && (
                    <div
                      className={`p-2.5 rounded-lg text-xs border ${
                        deployResult.success
                          ? "bg-violet-500/10 border-violet-500/30 text-violet-200"
                          : "bg-rose-500/10 border-rose-500/30 text-rose-300"
                      }`}
                    >
                      {deployResult.success
                        ? `Deploy dipicu (HTTP ${deployResult.statusCode}) • Status: ${deployResult.jobState || "PENDING"}${deployResult.jobId ? ` • Job ID: ${deployResult.jobId}` : ""}`
                        : `Gagal trigger deploy: ${deployResult.error}`}
                    </div>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label>Kebutuhan Lainnya &amp; Catatan Teknis (Env, Akun Hosting, Cloudinary, Fonnte, PIC)</Label>
                  <textarea
                    rows={4}
                    value={infraCatatan}
                    onChange={(e) => setInfraCatatan(e.target.value)}
                    placeholder={"Contoh:\n- Akun Vercel: email@gmail.com\n- Cloudinary Cloud: rq-alhidayah\n- Fonnte Device: 0812xxxx\n- PIC Lembaga: Ust. Ahmad (0813xxxx)"}
                    className="w-full rounded-md bg-slate-950 border border-slate-700 text-white text-xs p-3 focus:outline-none focus:ring-2 focus:ring-cyan-500/40"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <Button type="button" variant="ghost" onClick={() => setInfraLembaga(null)}>
                    Batal
                  </Button>
                  <Button type="submit" disabled={busy} className="bg-cyan-600 hover:bg-cyan-500 text-white">
                    {busy ? "Menyimpan..." : "Simpan Pengaturan Infra"}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      )}
      {/* MODAL: HAPUS LEMBAGA (KHUSUS KOSONG / DUMMY) */}
      {deleteLembagaTarget && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <Card className="w-full max-w-md bg-slate-900 border-rose-500/40 text-slate-100">
            <CardHeader className="flex flex-row items-center justify-between border-b border-slate-800">
              <CardTitle className="text-rose-400 text-base">Hapus Lembaga</CardTitle>
              <button
                onClick={() => setDeleteLembagaTarget(null)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </CardHeader>
            <CardContent className="pt-4">
              <form onSubmit={handleDeleteLembaga} className="space-y-4">
                <p className="text-xs text-slate-300 leading-relaxed">
                  Lembaga <strong className="text-white">{deleteLembagaTarget.namaCabang}</strong>{" "}
                  beserta akun admin &amp; riwayat langganannya akan dihapus permanen. Hanya berlaku
                  untuk lembaga tanpa data santri/guru.
                </p>
                <div className="space-y-1.5">
                  <Label className="text-xs">
                    Ketik slug{" "}
                    <span className="font-mono text-rose-300">{deleteLembagaTarget.slug}</span>{" "}
                    untuk konfirmasi:
                  </Label>
                  <Input
                    value={deleteConfirmSlug}
                    onChange={(e) => setDeleteConfirmSlug(e.target.value)}
                    placeholder={deleteLembagaTarget.slug}
                    className="bg-slate-950 border-slate-700 text-white font-mono text-xs"
                    required
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => setDeleteLembagaTarget(null)}
                  >
                    Batal
                  </Button>
                  <Button
                    type="submit"
                    variant="destructive"
                    disabled={busy || deleteConfirmSlug.trim() !== deleteLembagaTarget.slug}
                  >
                    {busy ? "Menghapus..." : "Hapus Permanen"}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
