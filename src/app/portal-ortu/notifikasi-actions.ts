"use server";

import { db } from "@/db";
import { notifikasiPortal } from "@/db/schema";
import { eq, and } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getOrtuSession } from "./actions";

export async function markNotifikasiRead(id: string) {
  const session = await getOrtuSession();
  if (!session) return;

  await db
    .update(notifikasiPortal)
    .set({ isRead: true })
    .where(and(eq(notifikasiPortal.id, id), eq(notifikasiPortal.idSantri, session.id)));
  revalidatePath("/portal-ortu");
}
