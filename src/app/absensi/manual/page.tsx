import { getSantriForManualAbsen } from "../actions";
import { ManualAbsenClient } from "./ManualAbsenClient";
import { requireKioskOrAdminPage } from "@/lib/auth-guard";

export const dynamic = "force-dynamic";

export default async function AbsensiManualPage() {
  await requireKioskOrAdminPage();
  const data = await getSantriForManualAbsen();
  
  return <ManualAbsenClient initialData={data} />;
}
