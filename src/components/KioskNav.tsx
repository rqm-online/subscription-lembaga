"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { UserCheck, QrCode, Keyboard, ArrowLeft, Camera } from "lucide-react";
import { useTenantBasePath } from "@/lib/tenant-path";
import { isFeatureLocked, type FeatureKey } from "@/lib/features";
import { useKioskLockedFeatures } from "./KioskContext";

interface KioskNavProps {
  onRekamWajah?: () => void;
  lockedFeatures?: FeatureKey[];
}

export function KioskNav({ onRekamWajah, lockedFeatures: propLocked }: KioskNavProps = {}) {
  const pathname = usePathname();
  const basePath = useTenantBasePath();
  const ctxLocked = useKioskLockedFeatures();
  const lockedFeatures = propLocked ?? ctxLocked;

  const allNavItems: {
    name: string;
    href: string;
    icon: typeof QrCode;
    feature: FeatureKey;
  }[] = [
    // { name: "Wajah", href: "/pindai-wajah", icon: UserCheck, feature: "kiosk.wajah" }, // Sementara dinonaktifkan
    { name: "QR Code", href: "/pindai-qr", icon: QrCode, feature: "kiosk.qr" },
    { name: "Manual", href: "/absensi/manual", icon: Keyboard, feature: "kiosk.manual" },
  ];
  const navItems = allNavItems.filter((item) => !isFeatureLocked(lockedFeatures, item.feature));

  return (
    <div className="fixed top-0 left-0 w-full p-4 z-50 flex items-start justify-between pointer-events-none">
      <div className="flex gap-2 pointer-events-auto">
        <Link href={basePath || "/"} className="flex items-center justify-center p-3 bg-slate-800 text-white rounded-full md:rounded-lg md:px-4 md:py-2 hover:bg-slate-700 font-semibold shadow-md transition-colors" title="Tutup Kiosk">
          <ArrowLeft className="w-5 h-5 md:mr-2" />
          <span className="hidden md:inline">Tutup Kiosk</span>
        </Link>
        
        {onRekamWajah && (
          <button
            onClick={onRekamWajah}
            className="flex items-center justify-center p-3 md:px-4 md:py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-full md:rounded-lg font-semibold shadow-md transition-all"
            title="Rekam Wajah Baru"
          >
            <Camera className="w-5 h-5 md:mr-1" />
            <span className="hidden md:inline">Rekam Wajah</span>
          </button>
        )}
      </div>

      <div className="pointer-events-auto bg-slate-800 p-1 rounded-full shadow-lg flex gap-1">
        {navItems.map((item) => {
          const fullHref = `${basePath}${item.href}`;
          const isActive = pathname === fullHref || pathname === item.href;
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={fullHref}
              className={`flex items-center justify-center p-3 rounded-full transition-colors ${isActive ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white hover:bg-slate-700'}`}
              title={item.name}
            >
              <Icon className="w-5 h-5 md:mr-2" />
              <span className="hidden md:inline text-sm font-medium pr-2">{item.name}</span>
            </Link>
          )
        })}
      </div>
    </div>
  );
}
