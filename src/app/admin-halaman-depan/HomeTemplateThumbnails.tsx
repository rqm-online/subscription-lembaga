"use client";

import type { HomeTemplateId } from "@/lib/home-config";

export function HomeTemplateThumbnail({ templateId }: { templateId: HomeTemplateId }) {
  if (templateId === "labschool") {
    return (
      <div className="h-28 rounded-lg border border-slate-200 bg-white overflow-hidden flex flex-col">
        <div className="h-4 border-b border-slate-200 px-2 flex items-center justify-between bg-white">
          <div className="w-8 h-1.5 rounded bg-slate-800" />
          <div className="flex gap-1">
            <div className="w-3 h-1 rounded bg-slate-300" />
            <div className="w-4 h-2 rounded bg-emerald-600" />
          </div>
        </div>
        <div className="flex-1 bg-[#071126] p-2.5 flex flex-col justify-between relative overflow-hidden">
          <div className="w-1/2 h-full absolute right-0 top-0 bg-gradient-to-l from-emerald-500/30 to-transparent" />
          <div className="space-y-1 relative z-10 w-3/5">
            <div className="w-16 h-2 rounded bg-white" />
            <div className="w-12 h-2 rounded bg-emerald-400" />
            <div className="w-20 h-1 rounded bg-slate-400" />
          </div>
          <div className="flex gap-2 relative z-10">
            <div className="w-5 h-2 rounded bg-white/80" />
            <div className="w-5 h-2 rounded bg-white/40" />
          </div>
        </div>
        <div className="h-2.5 bg-emerald-950 px-2 flex items-center gap-2">
          <div className="w-6 h-1 rounded bg-amber-400/80" />
          <div className="w-6 h-1 rounded bg-emerald-300/60" />
        </div>
      </div>
    );
  }

  if (templateId === "pradita") {
    return (
      <div className="h-28 rounded-lg border border-slate-200 bg-white overflow-hidden flex flex-col">
        <div className="h-2.5 bg-slate-950 px-2 flex items-center justify-between">
          <div className="w-10 h-1 rounded bg-slate-400" />
          <div className="w-5 h-1.5 rounded bg-amber-400" />
        </div>
        <div className="h-4 border-b border-slate-200 px-2 flex items-center justify-between bg-white">
          <div className="w-4 h-4 rounded-full bg-slate-800 scale-50" />
          <div className="flex gap-1">
            <div className="w-4 h-1 rounded bg-slate-300" />
            <div className="w-4 h-1 rounded bg-slate-300" />
          </div>
        </div>
        <div className="flex-1 bg-gradient-to-br from-sky-900 to-slate-900 p-3 flex flex-col justify-center gap-1.5">
          <div className="w-20 h-2.5 rounded bg-white" />
          <div className="w-14 h-2.5 rounded bg-amber-400" />
          <div className="w-10 h-3 rounded bg-amber-400 mt-1" />
        </div>
      </div>
    );
  }

  if (templateId === "teladan") {
    return (
      <div className="h-28 rounded-lg border border-slate-200 bg-slate-900 overflow-hidden flex flex-col justify-between p-2 relative">
        <div className="flex items-center justify-between">
          <div className="w-8 h-1.5 rounded bg-white/90" />
          <div className="flex gap-1">
            <div className="w-3 h-1 rounded bg-white/60" />
            <div className="w-3 h-1 rounded bg-white/60" />
          </div>
        </div>
        <div className="flex flex-col items-center gap-1.5 my-auto">
          <div className="w-24 h-2 rounded bg-white" />
          <div className="w-32 h-4 rounded-full bg-white flex items-center justify-end p-0.5">
            <div className="w-6 h-3 rounded-full bg-amber-400" />
          </div>
        </div>
        <div className="flex justify-end">
          <div className="w-3.5 h-3.5 rounded-full bg-emerald-500" />
        </div>
      </div>
    );
  }

  if (templateId === "silaturahim") {
    return (
      <div className="h-28 rounded-lg border border-slate-200 bg-gradient-to-b from-teal-900 to-slate-950 overflow-hidden flex flex-col justify-between p-2">
        <div className="flex items-center justify-between border-b border-white/15 pb-1">
          <div className="w-6 h-2 rounded bg-white/80" />
          <div className="flex gap-1">
            <div className="w-3 h-1 rounded bg-amber-400" />
            <div className="w-3 h-1 rounded bg-white/60" />
          </div>
        </div>
        <div className="border-t border-white/25 pt-2 grid grid-cols-3 gap-2 items-end">
          <div className="space-y-1">
            <div className="w-full h-2 rounded bg-white" />
            <div className="w-6 h-1 rounded bg-amber-300" />
          </div>
          <div className="space-y-1">
            <div className="w-full h-1 rounded bg-slate-300" />
            <div className="w-4/5 h-1 rounded bg-slate-300" />
          </div>
          <div className="flex justify-end">
            <div className="w-8 h-1.5 rounded bg-white/90" />
          </div>
        </div>
      </div>
    );
  }

  // Klasik
  return (
    <div className="h-28 rounded-lg border border-slate-200 bg-white overflow-hidden flex flex-col">
      <div className="h-4 border-b border-slate-200 px-2 flex items-center justify-between">
        <div className="w-8 h-1.5 rounded bg-emerald-600" />
        <div className="w-5 h-2 rounded bg-emerald-50" />
      </div>
      <div className="flex-1 bg-emerald-50/50 p-2.5 flex flex-col items-center justify-center gap-1.5">
        <div className="w-12 h-2 rounded-full bg-emerald-100" />
        <div className="w-24 h-2.5 rounded bg-slate-800" />
        <div className="flex gap-1.5 mt-1">
          <div className="w-9 h-3 rounded bg-emerald-600" />
          <div className="w-9 h-3 rounded border border-slate-200 bg-white" />
        </div>
      </div>
    </div>
  );
}
