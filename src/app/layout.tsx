import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { AppLayout } from "@/components/AppLayout";
import { Toaster } from "react-hot-toast";
import { db } from "@/db";
import { pengaturanProfil } from "@/db/schema";
import { eq } from "drizzle-orm";
import {
  DEFAULT_THEME_CONFIG,
  THEME_STYLE_ELEMENT_ID,
  buildThemeCssText,
  parseThemeConfig,
} from "@/lib/theme";
import { getRequestTenantSlug } from "@/lib/tenant-context";
import { getTenantBySlug } from "@/lib/tenant";
import { getAdminSession, isHeadAdmin } from "@/lib/auth-guard";

export const dynamic = "force-dynamic";

const inter = Inter({ subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Sistem Manajemen Rumah Qur'an & MDT",
  description: "Manajemen satu pintu (All-in-One) bagi Rumah Qur'an dan MDT",
};

async function getGlobalThemeConfig() {
  try {
    const slug = await getRequestTenantSlug();
    let targetCabangId: string | null = null;

    if (slug) {
      const tenant = await getTenantBySlug(slug);
      targetCabangId = tenant?.id || null;
    } else {
      const session = await getAdminSession();
      if (session && !isHeadAdmin(session)) {
        targetCabangId = session.user.idCabang;
      }
    }

    if (!targetCabangId) {
      return DEFAULT_THEME_CONFIG;
    }

    const [profil] = await db
      .select({ warnaTema: pengaturanProfil.warnaTema })
      .from(pengaturanProfil)
      .where(eq(pengaturanProfil.idCabang, targetCabangId))
      .limit(1);
    return parseThemeConfig(profil?.warnaTema);
  } catch {
    return DEFAULT_THEME_CONFIG;
  }
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const themeConfig = await getGlobalThemeConfig();
  const themeCss = buildThemeCssText(themeConfig);

  return (
    <html
      lang="id"
      className="antialiased"
      data-app-themed="true"
      data-theme-mode={themeConfig.mode}
      suppressHydrationWarning
    >
      <head>
        <style
          id={THEME_STYLE_ELEMENT_ID}
          dangerouslySetInnerHTML={{ __html: themeCss }}
        />
      </head>
      <body className={inter.className}>
        <Toaster position="top-center" toastOptions={{ duration: 3000, style: { background: '#334155', color: '#fff' } }} />
        <AppLayout>{children}</AppLayout>
      </body>
    </html>
  );
}
