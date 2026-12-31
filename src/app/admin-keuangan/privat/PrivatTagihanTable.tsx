"use client";

import { useMemo } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { DataTable } from "@/components/ui/data-table/data-table";
import { DataTableColumnHeader } from "@/components/ui/data-table/data-table-column-header";
import { Badge } from "@/components/ui/badge";
import BayarButton from "./BayarButton";

export interface PrivatTagihanRow {
  id: string;
  bulan: number;
  tahun: number;
  nominalTagihan: number;
  status: string;
  tanggalLunas: Date | null;
  santri: {
    namaLengkap: string;
    nomorInduk: string | null;
  };
}

export function PrivatTagihanTable({ data }: { data: PrivatTagihanRow[] }) {
  const columns = useMemo<ColumnDef<PrivatTagihanRow>[]>(() => [
    {
      id: "namaLengkap",
      accessorFn: (row) => row.santri.namaLengkap,
      header: ({ column }) => <DataTableColumnHeader column={column} label="Nama Santri" />,
      cell: ({ row }) => (
        <span className="font-medium text-slate-800">{row.original.santri.namaLengkap}</span>
      ),
    },
    {
      id: "nomorInduk",
      accessorFn: (row) => row.santri.nomorInduk || "-",
      header: "No. Induk",
      cell: ({ row }) => <span>{row.original.santri.nomorInduk || "-"}</span>,
    },
    {
      accessorKey: "nominalTagihan",
      header: ({ column }) => <DataTableColumnHeader column={column} label="Nominal" />,
      cell: ({ row }) => (
        <span>Rp {row.original.nominalTagihan.toLocaleString("id-ID")}</span>
      ),
    },
    {
      accessorKey: "status",
      header: ({ column }) => <DataTableColumnHeader column={column} label="Status" />,
      cell: ({ row }) => (
        <Badge variant={row.original.status === "lunas" ? "default" : "destructive"}>
          {row.original.status === "lunas" ? "Lunas" : "Belum Lunas"}
        </Badge>
      ),
    },
    {
      id: "actions",
      header: "Aksi",
      cell: ({ row }) => (
        <BayarButton idTagihan={row.original.id} status={row.original.status} />
      ),
    },
  ], []);

  return (
    <DataTable
      columns={columns}
      data={data}
      globalSearch
      searchPlaceholder="Cari nama santri atau No. Induk..."
      getRowId={(row) => row.id}
      emptyMessage='Belum ada tagihan untuk bulan ini. Klik "Generate Tagihan" untuk membuat otomatis.'
    />
  );
}
