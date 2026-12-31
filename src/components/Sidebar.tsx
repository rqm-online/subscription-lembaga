"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import type { LucideIcon } from "lucide-react";
import {
  Home, Users, UserCheck, AlertTriangle, Wallet, Settings,
  X, BookOpen, LogOut, GraduationCap, ClipboardList, FileText, Briefcase,
  Coins, ChevronDown, ChevronRight, UserMinus, CheckCircle2, RefreshCw, Heart, Calendar, LayoutTemplate, Lock
} from "lucide-react";
import { authClient } from "@/lib/auth-client";
import { getSidebarContextData } from "@/app/dashboard/sidebar-actions";
import { getFeatureForRoutePath, type FeatureKey } from "@/lib/features";

interface NavItem {
  name: string;
  href: string;
  icon: LucideIcon;
  exact?: boolean;
  featureKey?: FeatureKey;
}

interface NavGroup {
  title: string;
  icon?: LucideIcon;
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    title: "Main",
    items: [
      { name: "Dashboard", href: "/dashboard", icon: Home },
    ]
  },
  {
    title: "KIOSK",
    icon: UserCheck,
    items: [
      // { name: "Pindai Wajah", href: "/pindai-wajah", icon: UserCheck, featureKey: "kiosk.wajah" }, // Sementara dinonaktifkan
      { name: "Pindai QR", href: "/pindai-qr", icon: UserCheck, featureKey: "kiosk.qr" },
      { name: "Absensi Manual", href: "/absensi/manual", icon: UserCheck, featureKey: "kiosk.manual" },
    ]
  },
  {
    title: "Database",
    icon: Users,
    items: [
      { name: "Hasil PSB", href: "/admin-psb", icon: Users, featureKey: "db.psb" },
      { name: "Database Santri", href: "/santri", icon: Users, featureKey: "db.santri" },
      { name: "Santri Privat", href: "/admin/santri-privat", icon: Users, featureKey: "db.santri_privat" },
      { name: "Database Alumni", href: "/alumni", icon: GraduationCap, featureKey: "db.alumni" },
      { name: "Data Pengurus/Guru", href: "/admin-guru", icon: Briefcase, featureKey: "db.guru" },
    ]
  },
  {
    title: "Halaqah",
    items: [
      { name: "Board Halaqah", href: "/halaqoh", icon: BookOpen, featureKey: "halaqoh" },
    ]
  },
  {
    title: "Laporan",
    icon: ClipboardList,
    items: [
      { name: "Laporan Hadir", href: "/laporan-absensi", icon: ClipboardList, exact: true, featureKey: "laporan.hadir" },
      { name: "History Belum Hadir", href: "/laporan-absensi/belum-hadir", icon: UserMinus, featureKey: "laporan.belum_hadir" },
      { name: "Laporan Perizinan", href: "/laporan-absensi/perizinan", icon: FileText, exact: true, featureKey: "laporan.perizinan" },
      { name: "Rekap Bulanan", href: "/laporan-absensi/rekap-bulanan", icon: Calendar, exact: true, featureKey: "laporan.rekap_bulanan" },
      { name: "Laporan Alpa", href: "/laporan-absensi/alpa", icon: FileText, exact: true, featureKey: "laporan.alpa" },
      { name: "Laporan Kafalah", href: "/admin-penggajian", icon: Coins, featureKey: "laporan.kafalah" },
      { name: "Poin Santri", href: "/poin", icon: AlertTriangle, featureKey: "laporan.poin" },
    ]
  },
  {
    title: "Mutabaah",
    icon: BookOpen,
    items: [
      { name: "Riwayat Mutabaah", href: "/dashboard/mutabaah", icon: BookOpen, featureKey: "mutabaah.riwayat" },
      { name: "Progress Mutabaah", href: "/dashboard/mutabaah-progress", icon: CheckCircle2, featureKey: "mutabaah.progress" },
    ]
  },
  {
    title: "Keuangan",
    icon: Wallet,
    items: [
      { name: "Monitoring Pembayaran", href: "/admin-keuangan/monitoring", icon: ClipboardList, featureKey: "keuangan.monitoring" },
      { name: "Pembayaran (Kas/Iuran)", href: "/admin-keuangan/pembayaran", icon: Coins, featureKey: "keuangan.pembayaran" },
      { name: "Tagihan Privat", href: "/admin-keuangan/privat", icon: Coins, featureKey: "keuangan.privat" },
      { name: "Buku Kas Umum", href: "/admin-keuangan/buku-kas", icon: FileText, featureKey: "keuangan.buku_kas" },
      { name: "Top-Up Saldo", href: "/admin-keuangan/top-up", icon: CheckCircle2, featureKey: "keuangan.topup" },
      { name: "Tabungan Santri", href: "/admin-keuangan/tabungan", icon: UserCheck, featureKey: "keuangan.tabungan" },
      { name: "Kebutuhan Santri", href: "/admin-keuangan/katalog", icon: BookOpen, featureKey: "keuangan.katalog" },
      { name: "Wakaf", href: "/admin-keuangan/donasi", icon: Heart, featureKey: "keuangan.wakaf" },
    ]
  },
  {
    title: "System",
    items: [
      { name: "Halaman Depan", href: "/admin-halaman-depan", icon: LayoutTemplate, featureKey: "system.halaman_depan" },
      { name: "Pengaturan", href: "/pengaturan", icon: Settings, featureKey: "system.pengaturan" },
    ]
  }
];

function isNavItemActive(pathname: string, item: NavItem): boolean {
  const isExactMatch = pathname === item.href;
  const isPrefixMatch = item.href !== "/" && pathname.startsWith(item.href + "/");
  return item.exact ? isExactMatch : (isExactMatch || isPrefixMatch);
}

export function Sidebar({ onClose }: { onClose?: () => void }) {
  const pathname = usePathname();
  const router = useRouter();
  const { data: session } = authClient.useSession();

  const [profil, setProfil] = useState({ namaRumahQuran: "Rumah Qur'an", urlLogo: "" });
  const [psbCounts, setPsbCounts] = useState({ unread: 0, read: 0 });
  const [pendingTopup, setPendingTopup] = useState(0);
  const [lockedFeatures, setLockedFeatures] = useState<FeatureKey[]>([]);
  const [tenantSlug, setTenantSlug] = useState<string | null>(null);

  const activeGroupTitle = useMemo(() => {
    for (const group of NAV_GROUPS) {
      if (group.items.length > 1 && group.items.some((item) => isNavItemActive(pathname, item))) {
        return group.title;
      }
    }
    return null;
  }, [pathname]);

  const [manualToggle, setManualToggle] = useState<{ path: string; title: string | null } | null>(null);
  const expandedGroupTitle = manualToggle?.path === pathname ? manualToggle.title : activeGroupTitle;

  const toggleGroup = (title: string) => {
    setManualToggle({
      path: pathname,
      title: expandedGroupTitle === title ? null : title,
    });
  };

  const inFlightRef = useRef(false);
  const lastFetchedAtRef = useRef(0);
  const prevLockedSignatureRef = useRef<string | null>(null);

  const refreshSidebarContext = useCallback(
    async (force = false) => {
      const now = Date.now();
      if (inFlightRef.current) return;
      if (!force && now - lastFetchedAtRef.current < 1200) return;
      inFlightRef.current = true;
      try {
        const ctx = await getSidebarContextData();
        lastFetchedAtRef.current = Date.now();
        setProfil(ctx.profil);
        setPsbCounts(ctx.psbCounts);
        setPendingTopup(ctx.pendingTopup);
        setLockedFeatures(ctx.lockedFeatures);
        setTenantSlug(ctx.tenantSlug);

        const nextSig = [...ctx.lockedFeatures].sort().join(",");
        const changed =
          prevLockedSignatureRef.current !== null &&
          prevLockedSignatureRef.current !== nextSig;
        prevLockedSignatureRef.current = nextSig;

        const activeFeature = getFeatureForRoutePath(pathname);
        if (activeFeature && ctx.lockedFeatures.includes(activeFeature)) {
          router.replace(`/fitur-terkunci?feature=${encodeURIComponent(activeFeature)}`);
        } else if (changed) {
          router.refresh();
        }
      } catch (err) {
        console.error(err);
      } finally {
        inFlightRef.current = false;
      }
    },
    [pathname, router]
  );

  // Refresh konteks sidebar setiap kali navigasi halaman berubah agar status kunci fitur selalu akurat
  useEffect(() => {
    void refreshSidebarContext(true);
  }, [refreshSidebarContext]);

  // Refresh juga saat tab kembali fokus agar perubahan kunci fitur dari Superadmin langsung terbaca
  useEffect(() => {
    const onFocus = () => {
      void refreshSidebarContext(false);
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        void refreshSidebarContext(false);
      }
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [refreshSidebarContext]);

  const lockedSet = useMemo(() => new Set<FeatureKey>(lockedFeatures), [lockedFeatures]);
  const adminName = session?.user?.name || `Admin ${profil.namaRumahQuran}`;
  const adminEmail = session?.user?.email || "Pengurus Sistem";

  const renderSingleItem = (item: NavItem, nested: boolean) => {
    const Icon = item.icon;
    const isLocked = Boolean(item.featureKey && lockedSet.has(item.featureKey));

    if (isLocked) {
      return (
        <div
          key={item.name}
          aria-disabled="true"
          title="Fitur terkunci — hubungi penyedia layanan"
          className={`flex items-center justify-between rounded-lg px-3 ${
            nested ? "py-2 text-sm" : "py-3 md:py-2"
          } text-muted-foreground/50 cursor-not-allowed select-none opacity-65`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <Icon className={nested ? "h-4 w-4 opacity-60 shrink-0" : "h-5 w-5 opacity-60 shrink-0"} />
            <span className="truncate">{item.name}</span>
          </div>
          <Lock className="w-3.5 h-3.5 text-amber-500/80 shrink-0" />
        </div>
      );
    }

    const isActive = isNavItemActive(pathname, item);
    const activeClasses = nested
      ? "bg-sidebar-accent text-sidebar-accent-foreground font-semibold relative after:absolute after:left-[-16px] after:top-1/2 after:-translate-y-1/2 after:w-1.5 after:h-1.5 after:rounded-full after:bg-sidebar-primary"
      : "bg-primary text-primary-foreground font-semibold shadow-sm";
    const idleClasses = nested
      ? "text-muted-foreground hover:text-foreground hover:bg-muted relative after:absolute after:left-[-16px] after:top-1/2 after:-translate-y-1/2 after:w-1 after:h-1 after:rounded-full after:bg-border"
      : "text-muted-foreground hover:bg-muted hover:text-foreground";

    return (
      <Link
        key={item.name}
        href={item.href}
        onClick={onClose}
        className={`flex items-center justify-between rounded-lg px-3 ${
          nested ? "py-2 text-sm" : "py-3 md:py-2"
        } transition-colors ${isActive ? activeClasses : idleClasses}`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <Icon className={nested ? "h-4 w-4 opacity-70 shrink-0" : "h-5 w-5 shrink-0"} />
          <span className={nested ? "truncate" : "font-medium md:font-normal truncate"}>{item.name}</span>
        </div>

        {item.name === "Hasil PSB" && (psbCounts.unread > 0 || psbCounts.read > 0) && (
          <div className="flex items-center gap-1 text-[10px] font-bold">
            {psbCounts.unread > 0 && (
              <span className="bg-primary text-primary-foreground px-1.5 py-0.5 rounded-full">{psbCounts.unread}</span>
            )}
            {psbCounts.read > 0 && (
              <span className="bg-muted text-muted-foreground px-1.5 py-0.5 rounded-full">{psbCounts.read}</span>
            )}
          </div>
        )}
        {item.name === "Top-Up Saldo" && pendingTopup > 0 && (
          <div className="flex items-center gap-1 text-[10px] font-bold">
            <span className="bg-primary text-primary-foreground px-1.5 py-0.5 rounded-full">{pendingTopup}</span>
          </div>
        )}
      </Link>
    );
  };

  return (
    <div className="flex h-full w-64 sm:w-72 md:w-64 flex-col bg-sidebar text-sidebar-foreground border-r border-sidebar-border shadow-xl md:shadow-none flex-shrink-0">
      <div className="flex h-16 items-center justify-between px-6 border-b border-sidebar-border flex-shrink-0">
        <div className="flex items-center gap-2">
          {profil.urlLogo && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={profil.urlLogo} alt="Logo" className="w-8 h-8 rounded-full object-cover" />
          )}
          <span className="text-xl font-bold truncate max-w-[150px]">{profil.namaRumahQuran}</span>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => window.location.reload()}
            className="p-1 text-muted-foreground hover:text-foreground hover:bg-muted rounded-md transition-colors"
            title="Refresh Aplikasi"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
          {onClose && (
            <button onClick={onClose} className="md:hidden p-1 -mr-2 text-muted-foreground hover:text-foreground transition-colors">
              <X className="w-6 h-6" />
            </button>
          )}
        </div>
      </div>
      <nav className="flex-1 space-y-2 p-4 overflow-y-auto">
        {NAV_GROUPS.map((group) => {
          const isExpandable = group.items.length > 1 && group.title !== "Main" && group.title !== "Halaqah" && group.title !== "System";

          if (!isExpandable) {
            return (
              <div key={group.title} className="space-y-1.5">
                {group.items.map((item) => renderSingleItem(item, false))}
              </div>
            );
          }

          const isExpanded = expandedGroupTitle === group.title;
          const GroupIcon = group.icon || Home;
          const allGroupItemsLocked = group.items.every((item) =>
            Boolean(item.featureKey && lockedSet.has(item.featureKey))
          );

          return (
            <div key={group.title} className="space-y-1">
              <button
                onClick={() => toggleGroup(group.title)}
                className={`w-full flex items-center justify-between rounded-lg px-3 py-2 transition-colors ${
                  allGroupItemsLocked
                    ? "text-muted-foreground/60 hover:bg-muted/60"
                    : "text-sidebar-foreground hover:bg-muted"
                }`}
              >
                <div className="flex items-center gap-3">
                  <GroupIcon className={`h-5 w-5 ${allGroupItemsLocked ? "text-muted-foreground/60" : "text-muted-foreground"}`} />
                  <span className="font-medium text-sm">{group.title}</span>
                </div>
                <div className="flex items-center gap-2">
                  {allGroupItemsLocked && <Lock className="w-3.5 h-3.5 text-amber-500/80" />}
                  {group.title === "Keuangan" && pendingTopup > 0 && !lockedSet.has("keuangan.topup") && (
                    <span className="bg-primary text-primary-foreground text-[10px] font-bold px-1.5 py-0.5 rounded-full">
                      {pendingTopup}
                    </span>
                  )}
                  {isExpanded ? <ChevronDown className="w-4 h-4 text-muted-foreground" /> : <ChevronRight className="w-4 h-4 text-muted-foreground" />}
                </div>
              </button>

              {isExpanded && (
                <div className="pl-9 space-y-1 relative">
                  <div className="absolute left-5 top-0 bottom-2 w-px bg-sidebar-border" />
                  {group.items.map((item) => renderSingleItem(item, true))}
                </div>
              )}
            </div>
          );
        })}
      </nav>
      <div className="p-4 border-t border-sidebar-border flex-shrink-0">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-full bg-muted text-foreground flex items-center justify-center font-bold flex-shrink-0">
            {adminName.charAt(0).toUpperCase()}
          </div>
          <div className="flex flex-col overflow-hidden">
            <span className="text-sm font-semibold truncate">{adminName}</span>
            <span className="text-xs text-muted-foreground truncate">{adminEmail}</span>
          </div>
          <button
            onClick={async () => {
              await authClient.signOut();
              window.location.href = tenantSlug ? `/l/${tenantSlug}/login` : "/login";
            }}
            className="ml-auto p-2 text-muted-foreground hover:text-rose-500 hover:bg-muted rounded-lg transition-colors"
            title="Keluar"
          >
            <LogOut className="w-5 h-5" />
          </button>
        </div>
      </div>
    </div>
  );
}
