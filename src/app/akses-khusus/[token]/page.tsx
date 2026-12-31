import { notFound } from "next/navigation";
import { getAdminSession, isHeadAdmin } from "@/lib/auth-guard";
import { validateSuperadminGateToken } from "@/lib/superadmin-gate";
import { ensureSuperadminFromEnv } from "@/lib/env-bootstrap";
import { getSuperadminConsoleData } from "./actions";
import { SuperadminConsoleClient } from "./SuperadminConsoleClient";
import { SuperadminLoginClient } from "./SuperadminLoginClient";

export const dynamic = "force-dynamic";

export default async function SecretSuperadminPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  if (!validateSuperadminGateToken(token)) {
    notFound();
  }

  await ensureSuperadminFromEnv();

  const session = await getAdminSession();
  if (!session || !isHeadAdmin(session)) {
    return <SuperadminLoginClient gateToken={token} />;
  }

  const data = await getSuperadminConsoleData(token);
  return (
    <SuperadminConsoleClient
      gateToken={token}
      adminName={session.user.name}
      initialData={data}
    />
  );
}
