"use client";

import { useState } from "react";
import { Sidebar } from "./Sidebar";
import { Menu } from "lucide-react";
import { usePathname } from "next/navigation";

export function AppLayout({ children }: { children: React.ReactNode }) {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const pathname = usePathname();

  // Jangan tampilkan sidebar di rute publik seperti PSB, Login, Mode Kiosk, Portal Lembaga, atau Pintu Khusus
  const isKioskRoute = pathname === "/pindai-wajah" || pathname === "/pindai-qr" || pathname === "/absensi/manual" || pathname === "/akses-absen";
  const isPublicRoute =
    pathname === "/" ||
    pathname.startsWith("/psb") ||
    pathname.startsWith("/admin-psb/cetak") ||
    pathname.startsWith("/santri/cetak") ||
    pathname.startsWith("/login") ||
    pathname.startsWith("/izin") ||
    pathname.startsWith("/portal-guru") ||
    pathname.startsWith("/portal-ortu") ||
    pathname.startsWith("/mutabaah") ||
    pathname.startsWith("/portal-privat") ||
    pathname.startsWith("/l/") ||
    pathname.startsWith("/akses-khusus") ||
    pathname === "/langganan-berakhir" ||
    isKioskRoute;

  if (isPublicRoute) {
    return (
      <div className={`min-h-screen ${pathname === "/pindai-qr" ? "bg-slate-900" : "bg-background text-foreground"}`}>
        {children}
      </div>
    );
  }

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-background text-foreground">
      {/* Mobile Sidebar Overlay */}
      {isSidebarOpen && (
        <div 
          className="fixed inset-0 bg-slate-950/50 backdrop-blur-sm z-40 md:hidden" 
          onClick={() => setIsSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <div className={`fixed inset-y-0 left-0 z-50 transform transition-transform duration-300 md:relative md:translate-x-0 ${isSidebarOpen ? "translate-x-0" : "-translate-x-full"}`}>
        <Sidebar onClose={() => setIsSidebarOpen(false)} />
      </div>

      <div className="flex-1 flex flex-col min-w-0">
        {/* Mobile Header */}
        <header className="md:hidden flex items-center justify-between bg-sidebar text-sidebar-foreground border-b border-sidebar-border p-4 h-16 flex-shrink-0 shadow-xs">
          <div className="flex items-center gap-3">
            <button onClick={() => setIsSidebarOpen(true)} className="p-1 -ml-1 text-muted-foreground hover:text-foreground transition-colors">
              <Menu className="w-6 h-6" />
            </button>
            <span className="font-bold text-lg">Admin</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="font-semibold text-sm text-muted-foreground">Menu</span>
          </div>
        </header>

        {/* Main Content */}
        <main className="flex-1 overflow-y-auto relative">
          {children}
        </main>
      </div>
    </div>
  );
}
