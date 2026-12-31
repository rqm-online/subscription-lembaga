import { auth } from "@/lib/auth";
import { toNextJsHandler } from "better-auth/next-js";
import { NextResponse } from "next/server";
import { ensureAdminPengurusFromEnv, ensureSuperadminFromEnv } from "@/lib/env-bootstrap";

const handler = toNextJsHandler(auth);

export const GET = handler.GET;

export async function POST(request: Request) {
  try {
    const pathname = new URL(request.url).pathname;
    if (pathname.includes("/sign-in")) {
      await Promise.all([
        ensureAdminPengurusFromEnv(),
        ensureSuperadminFromEnv(),
      ]);
    }
    if (pathname.includes("/sign-up")) {
      const session = await auth.api.getSession({ headers: request.headers });
      const user = session?.user as { role?: string | null; idCabang?: string | null } | undefined;
      const isHead = Boolean(session && user?.role === "superadmin");
      if (!isHead) {
        return NextResponse.json(
          { error: "Registrasi akun publik dinonaktifkan. Hubungi Administrator." },
          { status: 403 }
        );
      }
    }
  } catch {
    return NextResponse.json({ error: "Permintaan tidak valid." }, { status: 400 });
  }

  return handler.POST(request);
}
