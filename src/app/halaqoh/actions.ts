"use server";

import { db } from "@/db";
import { santri, halaqoh, guru } from "@/db/schema";
import { eq, and } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { enforceCabangFilter, requireAdminAction } from "@/lib/auth-guard";
import { deleteHalaqohCascade } from "@/lib/cascade-delete";

// Generate nano-like ID manually for simplicity if no specific generator exists
const generateId = () => Math.random().toString(36).substring(2, 10) + Math.random().toString(36).substring(2, 10);

export async function getGuruList() {
  const session = await requireAdminAction({ feature: "halaqoh" });
  const enforcedCabang = enforceCabangFilter(session);
  try {
    const gurus = await db.select({
      id: guru.id,
      namaLengkap: guru.namaLengkap,
      kontakWa: guru.kontakWa
    }).from(guru).where(
      enforcedCabang ? and(eq(guru.statusAktif, true), eq(guru.idCabang, enforcedCabang)) : eq(guru.statusAktif, true)
    );
    return { success: true, data: gurus };
  } catch (error: any) {
    return { success: false, message: error.message };
  }
}

export async function getHalaqahBoardData() {
  const session = await requireAdminAction({ feature: "halaqoh" });
  const enforcedCabang = enforceCabangFilter(session);
  try {
    // 1. Fetch all halaqoh lembaga
    const allHalaqoh = enforcedCabang
      ? await db.select().from(halaqoh).where(eq(halaqoh.idCabang, enforcedCabang))
      : await db.select().from(halaqoh);
    
    // 2. Fetch active santri lembaga
    const allSantri = await db.select().from(santri).where(
      enforcedCabang ? and(eq(santri.statusSantri, 'aktif'), eq(santri.idCabang, enforcedCabang)) : eq(santri.statusSantri, 'aktif')
    );

    // 3. Format into Columns structure expected by the board
    const unassignedItems = allSantri
      .filter(s => !s.idHalaqoh)
      .map(s => ({ id: s.id, content: s.namaLengkap, nis: s.nomorInduk }));

    type BoardColumn = {
      id: string;
      title: string;
      namaPengajar?: string | null;
      kontakPengajar?: string | null;
      idGuru?: string | null;
      isProtected: boolean;
      items: typeof unassignedItems;
    };

    const columns: BoardColumn[] = [
      { 
        id: 'unassigned', 
        title: 'Belum ada halaqah', 
        isProtected: true, 
        items: unassignedItems 
      }
    ];

    for (const h of allHalaqoh) {
      const items = allSantri
        .filter(s => s.idHalaqoh === h.id)
        .map(s => ({ id: s.id, content: s.namaLengkap, nis: s.nomorInduk }));
      
      columns.push({
        id: h.id,
        title: h.namaHalaqoh,
        namaPengajar: h.namaPengajar,
        kontakPengajar: h.kontakPengajar,
        idGuru: h.idGuru,
        isProtected: false,
        items
      });
    }

    return { success: true, columns };
  } catch (error: any) {
    console.error("Error fetching board data:", error);
    return { success: false, message: error.message };
  }
}

export async function updateSantriHalaqoh(santriId: string, destHalaqohId: string | null) {
  const session = await requireAdminAction({ feature: "halaqoh" });
  const enforcedCabang = enforceCabangFilter(session);
  try {
    const targetHalaqohId = destHalaqohId === 'unassigned' ? null : destHalaqohId;
    await db.update(santri)
      .set({ idHalaqoh: targetHalaqohId })
      .where(enforcedCabang ? and(eq(santri.id, santriId), eq(santri.idCabang, enforcedCabang)) : eq(santri.id, santriId));
      
    revalidatePath("/halaqoh");
    revalidatePath("/santri");
    return { success: true };
  } catch (error: any) {
    console.error("Error updating santri:", error);
    return { success: false, message: error.message };
  }
}

export async function createHalaqoh(title: string) {
  const session = await requireAdminAction({ feature: "halaqoh" });
  const enforcedCabang = enforceCabangFilter(session);
  try {
    const newId = generateId();
    await db.insert(halaqoh).values({
      id: newId,
      idCabang: enforcedCabang || null,
      namaHalaqoh: title,
      namaPengajar: "-", // Default value since it's required
    });
    
    revalidatePath("/halaqoh");
    return { success: true, id: newId };
  } catch (error: any) {
    console.error("Error creating halaqoh:", error);
    return { success: false, message: error.message };
  }
}

export async function renameHalaqoh(id: string, newTitle: string) {
  const session = await requireAdminAction({ feature: "halaqoh" });
  const enforcedCabang = enforceCabangFilter(session);
  if (id === 'unassigned') return { success: false, message: "Kolom ini dilindungi" };
  
  try {
    await db.update(halaqoh)
      .set({ namaHalaqoh: newTitle })
      .where(enforcedCabang ? and(eq(halaqoh.id, id), eq(halaqoh.idCabang, enforcedCabang)) : eq(halaqoh.id, id));
      
    revalidatePath("/halaqoh");
    return { success: true };
  } catch (error: any) {
    console.error("Error renaming halaqoh:", error);
    return { success: false, message: error.message };
  }
}

export async function updateHalaqohDetails(id: string, namaHalaqoh: string, namaPengajar: string, kontakPengajar: string, idGuru?: string) {
  const session = await requireAdminAction({ feature: "halaqoh" });
  const enforcedCabang = enforceCabangFilter(session);
  if (id === 'unassigned') return { success: false, message: "Kolom ini dilindungi" };
  
  try {
    await db.update(halaqoh)
      .set({ 
        namaHalaqoh,
        namaPengajar,
        kontakPengajar,
        idGuru: idGuru || null
      })
      .where(enforcedCabang ? and(eq(halaqoh.id, id), eq(halaqoh.idCabang, enforcedCabang)) : eq(halaqoh.id, id));
      
    revalidatePath("/halaqoh");
    return { success: true };
  } catch (error: any) {
    console.error("Error updating halaqoh details:", error);
    return { success: false, message: error.message };
  }
}

export async function deleteHalaqoh(id: string) {
  const session = await requireAdminAction({ feature: "halaqoh" });
  const enforcedCabang = enforceCabangFilter(session);
  if (id === 'unassigned') return { success: false, message: "Kolom ini dilindungi" };

  try {
    if (enforcedCabang) {
      const [own] = await db
        .select({ id: halaqoh.id })
        .from(halaqoh)
        .where(and(eq(halaqoh.id, id), eq(halaqoh.idCabang, enforcedCabang)))
        .limit(1);
      if (!own) return { success: false, message: "Halaqoh tidak ditemukan di lembaga Anda" };
    }
    await deleteHalaqohCascade(id);

    revalidatePath("/halaqoh");
    return { success: true };
  } catch (error: any) {
    console.error("Error deleting halaqoh:", error);
    return { success: false, message: error.message };
  }
}
