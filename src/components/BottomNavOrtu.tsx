"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, Wallet, FileText, User, BookOpen, ShoppingBag, HeartHandshake, ChevronLeft, ChevronRight } from "lucide-react";
import { useState, useRef, useEffect } from "react";
import { useTenantBasePath } from "@/lib/tenant-path";
import {
  areAllFeaturesLocked,
  isFeatureLocked,
  PORTAL_ORTU_KEUANGAN_FEATURES,
  type FeatureKey,
} from "@/lib/features";

export function BottomNavOrtu({ lockedFeatures = [] }: { lockedFeatures?: FeatureKey[] }) {
  const pathname = usePathname();
  const basePath = useTenantBasePath();
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(true);

  const isKeuanganLocked = areAllFeaturesLocked(lockedFeatures, PORTAL_ORTU_KEUANGAN_FEATURES);
  const isIzinLocked = isFeatureLocked(lockedFeatures, "laporan.perizinan");
  const isMutabaahLocked = isFeatureLocked(lockedFeatures, "mutabaah.riwayat");
  const isKatalogLocked = isFeatureLocked(lockedFeatures, "keuangan.katalog");
  const isWakafLocked = isFeatureLocked(lockedFeatures, "keuangan.wakaf");

  const navItems = [
    { name: "Beranda", href: "/portal-ortu", icon: Home, exact: true, hidden: false },
    { name: "Keuangan", href: "/portal-ortu/keuangan", icon: Wallet, exact: false, hidden: isKeuanganLocked },
    { name: "Perizinan", href: "/portal-ortu/izin", icon: FileText, exact: false, hidden: isIzinLocked },
    { name: "Mutaba'ah", href: "/portal-ortu/mutabaah", icon: BookOpen, exact: false, hidden: isMutabaahLocked },
    { name: "Kebutuhan", href: "/portal-ortu/kebutuhan", icon: ShoppingBag, exact: false, hidden: isKatalogLocked },
    { name: "Wakaf", href: "/portal-ortu/donasi", icon: HeartHandshake, exact: false, hidden: isWakafLocked },
    { name: "Profil", href: "/portal-ortu/profil", icon: User, exact: false, hidden: false },
  ].filter((item) => !item.hidden);

  const checkScroll = () => {
    if (scrollContainerRef.current) {
      const { scrollLeft, scrollWidth, clientWidth } = scrollContainerRef.current;
      setCanScrollLeft(scrollLeft > 5);
      setCanScrollRight(scrollLeft < scrollWidth - clientWidth - 5);
    }
  };

  useEffect(() => {
    checkScroll();
    window.addEventListener('resize', checkScroll);
    return () => window.removeEventListener('resize', checkScroll);
  }, []);

  return (
    <div className="fixed bottom-0 left-0 right-0 z-50 bg-[var(--bg-surface)] border-t border-[var(--border-line)]">
      <div className="max-w-md mx-auto relative">
        
        {/* Visual cue that it's scrollable */}
        {canScrollLeft && (
          <div className="absolute left-0 top-0 bottom-0 w-8 flex items-center justify-start bg-gradient-to-r from-[var(--bg-surface)] to-transparent pointer-events-none z-10 pl-1">
            <ChevronLeft className="w-4 h-4 text-[var(--primary-accent)] opacity-60 animate-pulse" />
          </div>
        )}
        
        {canScrollRight && (
          <div className="absolute right-0 top-0 bottom-0 w-8 flex items-center justify-end bg-gradient-to-l from-[var(--bg-surface)] to-transparent pointer-events-none z-10 pr-1">
            <ChevronRight className="w-4 h-4 text-[var(--primary-accent)] opacity-60 animate-pulse" />
          </div>
        )}
        
        <div 
          ref={scrollContainerRef}
          onScroll={checkScroll}
          className="flex items-center h-16 overflow-x-auto no-scrollbar snap-x snap-mandatory relative px-2"
        >
          {navItems.map((item) => {
            const fullHref = `${basePath}${item.href}`;
            const isActive = item.exact 
              ? pathname === fullHref || pathname === item.href
              : pathname?.startsWith(fullHref) || pathname?.startsWith(item.href);

            return (
              <Link 
                key={item.name} 
                href={fullHref}
                className={`flex-shrink-0 flex flex-col items-center justify-center w-[72px] h-full space-y-1 transition-colors snap-center ${
                  isActive ? "text-[var(--primary-accent)]" : "text-[var(--text-ash)] hover:text-[var(--text-mute)]"
                }`}
              >
                <div className={`p-1.5 rounded-full ${isActive ? "bg-[var(--primary-accent)]/10" : ""}`}>
                  <item.icon className={`w-5 h-5 ${isActive ? "stroke-[2.5px]" : "stroke-2"}`} />
                </div>
                <span className={`text-[10px] font-medium ${isActive ? "font-semibold" : ""}`}>
                  {item.name}
                </span>
              </Link>
            );
          })}
        </div>
      </div>
      
      {/* Hide scrollbar CSS */}
      <style jsx global>{`
        .no-scrollbar::-webkit-scrollbar {
          display: none;
        }
        .no-scrollbar {
          -ms-overflow-style: none;
          scrollbar-width: none;
        }
      `}</style>
    </div>
  );
}
